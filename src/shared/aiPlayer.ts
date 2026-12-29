import type { ConsoleInfo } from './ipc'

// The AI player: a second Claude console that plays some of the party's characters, so the player can watch
// (or direct) the GM and the player. Who plays each character is a per-campaign choice (ai-player.json).

/** Who speaks and acts for a party member. */
export type WhoPlays = 'player' | 'ai' | 'gm'
export const WHO_PLAYS: readonly WhoPlays[] = ['player', 'ai', 'gm']
export const WHO_LABEL: Record<WhoPlays, string> = { player: 'Me', ai: 'AI player', gm: 'GM' }

/** ai-player.json in the campaign folder. A sheet that isn't listed keeps the default (the player their PC, the GM the companions). */
export interface AiPlayerSetup {
  schemaVersion: 1
  /** By sheet id (lower case). */
  who: Record<string, WhoPlays>
  /** What makes each character their own person, by sheet id: voice, wants, habits, how they differ from the others. */
  notes: Record<string, string>
}

export const NOTE_MAX = 1500

export const EMPTY_SETUP: AiPlayerSetup = { schemaVersion: 1, who: {}, notes: {} }

/** A party member in the "Who plays" panel. */
export interface PartyMember {
  sheet: string
  name: string
  kind: 'pc' | 'companion'
  who: WhoPlays
  note: string
}

export function defaultWho(kind: 'pc' | 'companion'): WhoPlays {
  return kind === 'pc' ? 'player' : 'gm'
}

/** Tidy a setup read from disk or sent by the window: known choices only, notes trimmed. */
export function cleanSetup(raw: unknown): AiPlayerSetup {
  const o = (raw && typeof raw === 'object' ? raw : {}) as { who?: unknown; notes?: unknown }
  const who: Record<string, WhoPlays> = {}
  const notes: Record<string, string> = {}
  if (o.who && typeof o.who === 'object') {
    for (const [k, v] of Object.entries(o.who as Record<string, unknown>)) {
      if (typeof v === 'string' && (WHO_PLAYS as readonly string[]).includes(v) && k.length <= 80) who[k.toLowerCase()] = v as WhoPlays
    }
  }
  if (o.notes && typeof o.notes === 'object') {
    for (const [k, v] of Object.entries(o.notes as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim() && k.length <= 80) notes[k.toLowerCase()] = v.trim().slice(0, NOTE_MAX)
    }
  }
  return { schemaVersion: 1, who, notes }
}

/** The party (PC and companion sheets the player can see) with who plays each. */
export function partyOf(setup: AiPlayerSetup, sheets: { id: string; name: string; kind: string; shown?: boolean }[]): PartyMember[] {
  return sheets
    .filter((s) => (s.kind === 'pc' || s.kind === 'companion') && s.shown !== false)
    .map((s) => {
      const kind = s.kind as 'pc' | 'companion'
      const key = s.id.toLowerCase()
      return { sheet: s.id, name: s.name, kind, who: setup.who[key] ?? defaultWho(kind), note: setup.notes[key] ?? '' }
    })
}

export const aiMembers = (party: PartyMember[]): PartyMember[] => party.filter((m) => m.who === 'ai')

// ---------------------------------------------------------------- the relay between the two consoles

/**
 * Step mode: one press of Step is one exchange.
 * idle → (Step) → player (the Player has the GM's words and is answering) → gm (the GM has the answer and is replying) → idle.
 */
export type RelayPhase = 'idle' | 'player' | 'gm'

export interface RelayView {
  phase: RelayPhase
  /** The GM console is in the middle of a reply (as far as the app can tell). */
  gmBusy: boolean
  /** A short line for the player on what is happening or why a step could not start. */
  note: string | null
  /** Exchanges completed since the Player console started. */
  exchanges: number
  /** Auto is on: the AI player answers by itself each time the GM has finished. */
  auto: boolean
  /** The GM is working on an answer (false once the player has stopped it with Esc). */
  thinking: boolean
  /** Messages from the table (End my turn, a roll, a point on the map) not yet typed to the GM, and what they wait for. */
  waiting: { count: number; for: 'gm' | 'typing' } | null
}

export interface AiPlayerView {
  party: PartyMember[]
  /** At least one character is set to the AI player. */
  active: boolean
  console: ConsoleInfo
  relay: RelayView
  /** "Who plays" or a note changed since the Player console started: it needs a restart to learn of it. */
  stale: boolean
}

/** Marks a message the app typed into the GM console on the AI player's behalf. */
export const FROM_PLAYER_MARK = '((AI player'
/** The AI player's whole answer when the moment belongs to a character the player plays: nothing is passed to the GM. */
export const WAIT_FOR_PLAYER_MARK = '((Wait for the player'
/** Marks the player's private word to the GM (the Whisper button types it): the AI player never sees it or the GM's answer. */
export const WHISPER_MARK = '((Whisper from the player))'
/** The longest whisper the Whisper box sends. */
export const WHISPER_MAX = 4000

/** A whisper: from the Whisper button, or a console message the player starts with "((secret))" or "((whisper))". */
export const isWhisper = (prompt: string): boolean => /^\(\((?:whisper|secret)\b/i.test(prompt.trimStart())

/** Told to the GM (through the prompt hook) with a whisper. */
export function gmNoteAboutWhisper(aiPlaying: string[]): string {
  return (
    'The message above is a WHISPER: the player speaking to you in private. ' +
    (aiPlaying.length
      ? `The AI player (who plays ${nameList(aiPlaying)}) never sees it, and the app does not pass your answer to this message on to it. `
      : 'Nobody else at the table sees it. ') +
    'Keep it secret: take it in as a GM note (a secret note if it should last), and let it shape the story from now on only as the world would, without hinting at it. ' +
    'Answer the player in a line or two out of character. Do not narrate, move tokens, roll, show anything or write to the table log in this reply unless the player asks you to, ' +
    'because whatever the table shows reaches the AI player. Then wait: the game carries on from where it was.'
  )
}

/** Auto pauses after this many exchanges in a row without a word from the player. */
export const AUTO_LIMIT = 25
/** Marks a message the app typed into the Player console. */
export const FROM_TABLE_MARK = '((From the table'

const MAX_GM_WORDS = 6000
const MAX_LOG_CHARS = 5000
const MAX_PLAYER_WORDS = 4000
const MAX_TOLD_WORDS = 1500

/** A message the player typed themselves (not one the app typed for them, which all start with "(("). */
export const isPlayersOwn = (prompt: string): boolean => !!prompt.trim() && !prompt.trimStart().startsWith('((') && !prompt.trimStart().startsWith('/')

/** Console text as one tidy block: no control characters, no runs of blank lines. */
export function tidy(text: string, max: number): string {
  const clean = text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return clean.length > max ? clean.slice(0, max - 1).trimEnd() + '…' : clean
}

export const nameList = (list: string[]): string => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`)

/** What the Player is handed: the GM's latest words and what the table showed since the Player last acted. */
export function composeForPlayer(o: {
  characters: string[]
  gmWords: string | null
  log: { text: string }[]
  playerPlays: string[]
  playerWords?: string[]
  sheetCheck?: string | null
  /** Who is here and where the characters stand with them (the record and their bonds). */
  standing?: string | null
}): string {
  const parts: string[] = [`${FROM_TABLE_MARK}. You play ${nameList(o.characters)}.))`]
  const lines = o.log.map((l) => `- ${l.text}`)
  let skipped = 0
  while (lines.length > 1 && lines.join('\n').length > MAX_LOG_CHARS) {
    lines.shift()
    skipped++
  }
  if (lines.length) parts.push(`What happened at the table since your last turn${skipped ? ` (${skipped} older lines left out; use the story tool)` : ''}:\n${lines.join('\n')}`)
  // What the player typed to the GM since the Player's last turn: their character's words and actions, in order.
  const player = (o.playerWords ?? []).map((w) => tidy(w, MAX_TOLD_WORDS)).filter(Boolean).slice(-6)
  if (player.length) {
    const who = o.playerPlays.length ? `The player (who plays ${nameList(o.playerPlays)})` : 'The player'
    parts.push(`${who} said to the GM, before the GM's reply below:\n${player.map((w) => `- ${w}`).join('\n')}`)
  }
  const gm = o.gmWords ? tidy(o.gmWords, MAX_GM_WORDS) : ''
  if (gm) parts.push(`The GM says:\n${gm}`)
  if (!lines.length && !gm && !player.length) parts.push('Nothing new has been shown. Use look and story to see where things stand.')
  if (o.standing) parts.push(`${o.standing}\n(Keeping your characters true to this history is your job: their past with someone sets the tone, their personality colours it.)`)
  if (o.sheetCheck)
    parts.push(
      `The app checked your characters' sheets against the rules and found something new:\n${o.sheetCheck}\n` +
        'Keeping these sheets right is your job. Before you answer, fix what you can with edit_sheet, and ask the GM (Out of character) about anything only the GM can change or anything you think the check has wrong.'
    )
  parts.push(
    (o.characters.length > 1
      ? `((Answer as ${nameList(o.characters)}: what each says and does now, in character, each in their own voice. ` +
        'They do not share a mind: what the GM told or showed one of them, the others know only once it is said aloud or plainly shown. '
      : `((Answer as ${nameList(o.characters)}: what ${nameList(o.characters)} says and does now, in character. `) +
      (o.playerPlays.length ? `${nameList(o.playerPlays)} ${o.playerPlays.length > 1 ? 'are' : 'is'} played by the player: never speak or decide for them. ` : '') +
      'Make any moves and rolls with your tools first, then give your answer in plain prose.))'
  )
  return parts.join('\n\n')
}

/** What the GM is handed: the Player's words, marked so the GM knows who is speaking. */
export function composeForGm(o: { characters: string[]; playerWords: string }): string {
  return `${FROM_PLAYER_MARK}, speaking for ${nameList(o.characters)})) ${tidy(o.playerWords, MAX_PLAYER_WORDS)}`
}

/** Told to the GM (through the prompt hook) with a message from the AI player. */
export function gmNoteAboutPlayer(o: { ai: string[]; player: string[]; gm: string[]; first: boolean }): string {
  const who =
    `Who plays whom in this campaign (the player's choice): the AI player plays ${nameList(o.ai)}` +
    (o.player.length ? `; the player plays ${nameList(o.player)}` : '') +
    (o.gm.length ? `; you still run ${nameList(o.gm)}` : '') +
    '.'
  if (!o.first) return `The message above is from the AI player. ${who}`
  return (
    'The message above was typed by the app for the AI player: a second Claude that sits at the table as a player, while the player watches and directs. ' +
    `${who} ` +
    "Treat its words exactly as a player's: what its characters say and try to do. You stay the GM: you judge what happens, call for rolls and set DCs. " +
    'Do not decide, speak or roll for the characters it plays, in or out of combat; on their turns, say whose turn it is and stop so it can answer. ' +
    'It sees only what a player would (the narration, the table log, the map through fog, its own sheets), so never rely on it knowing secrets and never tell it any. ' +
    "It can move its own tokens, roll its own dice, keep its own sheets (what its characters spend, use, pick up and learn) and buy from a shop card on show with its characters' own coin; each of those reaches you as a table event. " +
    'You still apply what comes from your side to their sheets (damage you deal, healing and conditions from NPCs, traps and the world), and it has been told not to apply those a second time. ' +
    'It may ask you a question out of character, on a line starting "(Out of character)": answer it plainly and briefly as you would any player at the table, without giving away secrets, then carry on. ' +
    'It keeps its characters\' relationships and tone itself (bonds, and the record of what the party has done to people, both shown to you as well). A line starting "(Out of character) Check:" means it thinks something you showed goes against that record: answer it, with a correction or "intended" (no secrets). ' +
    'End each reply at a point where the players can answer. The player may type to you themselves at any time; a message without the AI player mark is from the player.'
  )
}
