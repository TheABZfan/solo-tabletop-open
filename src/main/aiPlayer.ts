import { EventEmitter } from 'node:events'
import path from 'node:path'
import { promises as fs } from 'node:fs'
import { atomicWriteJson, atomicWriteText, readText } from './fileStore'
import { GM_FILE, OLD_GM_FILE, POINTER, ensureInstructionsLoad } from './gmFile'
import { MCP_SERVER_NAME } from './mcpServer'
import { TOKEN_ENV, mcpJson, rulePath } from './launchConfig'
import { TableError } from './jsonStore'
import type { Table } from './table'
import { isShown } from '../shared/sheet'
import {
  EMPTY_SETUP,
  AUTO_LIMIT,
  FROM_PLAYER_MARK,
  WAIT_FOR_PLAYER_MARK,
  aiMembers,
  cleanSetup,
  composeForGm,
  composeForPlayer,
  gmNoteAboutPlayer,
  isPlayersOwn,
  isWhisper,
  gmNoteAboutWhisper,
  WHISPER_MARK,
  WHISPER_MAX,
  tidy,
  partyOf,
  type AiPlayerSetup,
  type PartyMember,
  type RelayPhase,
  type RelayView,
  type WhoPlays
} from '../shared/aiPlayer'

// The AI player in the main process: the "Who plays" choices kept in the campaign folder, the Player
// console's own folder, instructions and settings, and the relay that carries words between the consoles.

export const SETUP_FILE = 'ai-player.json'

export async function readSetup(campaignDir: string): Promise<AiPlayerSetup> {
  try {
    return cleanSetup(JSON.parse(await readText(path.join(campaignDir, SETUP_FILE))))
  } catch {
    return { ...EMPTY_SETUP, who: {}, notes: {} }
  }
}

export async function writeSetup(campaignDir: string, setup: AiPlayerSetup): Promise<void> {
  await atomicWriteJson(path.join(campaignDir, SETUP_FILE), cleanSetup(setup))
}

/** The party with who plays each, from the open table. */
export function partyFor(t: Table, setup: AiPlayerSetup): PartyMember[] {
  return partyOf(
    setup,
    t.sheets.list().map((s) => ({ id: s.id, name: s.name, kind: s.kind, shown: isShown(s) }))
  )
}

/** The player changes who plays a character, or its personality note. */
export async function changeSetup(t: Table, change: { sheet: string; who?: WhoPlays; note?: string }): Promise<AiPlayerSetup> {
  const setup = await readSetup(t.dir)
  const member = partyFor(t, setup).find((m) => m.sheet.toLowerCase() === change.sheet.toLowerCase())
  if (!member) throw new TableError('That character is not in the party.')
  const key = member.sheet.toLowerCase()
  if (change.who) setup.who[key] = change.who
  if (change.note !== undefined) {
    if (change.note.trim()) setup.notes[key] = change.note
    else delete setup.notes[key]
  }
  await writeSetup(t.dir, setup)
  return readSetup(t.dir)
}

// ---------------------------------------------------------------- the Player's notebooks

/** In the campaign folder (so they are backed up and travel with it): one notebook per character, and the Player's own. */
export const NOTEBOOK_DIR = 'ai-player-notes'
export const NOTEBOOK_MAX = 12000
export const NOTEBOOK_LINE_MAX = 1000
/** The Player's own notebook (not any one character's). */
export const OWN_NOTEBOOK = '_player'

const notebookFile = (campaignDir: string, key: string): string =>
  path.join(campaignDir, NOTEBOOK_DIR, `${key === OWN_NOTEBOOK ? OWN_NOTEBOOK : key.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^_+/, '') || 'character'}.md`)

export async function readNotebook(campaignDir: string, key: string): Promise<string> {
  try {
    return (await readText(notebookFile(campaignDir, key))).trim()
  } catch {
    return ''
  }
}

/** Replace a whole notebook (the Player tidying it up). Empty text clears it. */
export async function writeNotebook(campaignDir: string, key: string, text: string): Promise<string> {
  const clean = text.replace(/\r\n?/g, '\n').trim()
  if (clean.length > NOTEBOOK_MAX) throw new TableError(`A notebook holds ${NOTEBOOK_MAX} characters; this is ${clean.length}. Keep what still matters and cut the rest.`)
  await atomicWriteText(notebookFile(campaignDir, key), clean ? clean + '\n' : '')
  return clean
}

/** Add one entry to a notebook, marked with the campaign day. */
export async function addToNotebook(campaignDir: string, key: string, entry: string, day: number | null): Promise<string> {
  const line = entry.replace(/\s*\n\s*/g, ' ').trim()
  if (!line) throw new TableError('Say what to write down.')
  if (line.length > NOTEBOOK_LINE_MAX) throw new TableError(`Keep one entry under ${NOTEBOOK_LINE_MAX} characters; write several short ones.`)
  const old = await readNotebook(campaignDir, key)
  const next = `${old ? old + '\n' : ''}- ${day !== null ? `Day ${day}: ` : ''}${line}`
  if (next.length > NOTEBOOK_MAX) throw new TableError('This notebook is full. Read it, then rewrite it shorter (keep what still matters), and add the entry again.')
  await atomicWriteText(notebookFile(campaignDir, key), next + '\n')
  return next
}

// ---------------------------------------------------------------- the Player console's folder and instructions

/**
 * The Player console runs in a folder of its own in the app's data, never inside the campaign: Claude Code
 * reads freely under the folder it starts in, and the campaign holds the GM's secrets.
 */
export function playerDir(userData: string, campaignDir: string): string {
  const name = path.basename(campaignDir).replace(/[^A-Za-z0-9 _-]/g, '_').slice(0, 60) || 'campaign'
  return path.join(userData, 'player-console', name)
}

/** The Player's instructions (AGENTS.md), from systems/shared/player/brief.md and the campaign's characters. */
export function composePlayerBrief(template: string, o: { system: string; campaign: string; party: PartyMember[]; limits?: string[] }): string {
  const ai = aiMembers(o.party)
  const characters = ai.length
    ? ai
        .map(
          (m) =>
            `### ${m.name}\n\n${m.note.trim() || '(the player has not written a note for this character yet. Build them from their sheet and the story so far, and keep them clearly different from the others you play.)'}`
        )
        .join('\n\n')
    : '(No character is set to the AI player at the moment.)'
  const others = o.party.filter((m) => m.who !== 'ai')
  const othersText = others.length
    ? `Others in the party, who are not yours: ${others.map((m) => `${m.name} (played by ${m.who === 'player' ? 'The player' : 'the GM'})`).join(', ')}. Talk with them in character, but never speak or decide for them.`
    : 'You play the whole party.'
  // What the player ruled out at session zero binds the players too.
  const limits = o.limits?.length ? `\n\n## What this table leaves out\n\nPlayer set these limits. They come before any character's wishes. Keep to them without mentioning them.\n\n${o.limits.join('\n')}\n` : ''
  return (template.trimEnd() + (limits || '\n'))
    .replace(/\r\n/g, '\n')
    .replace('{{system}}', o.system)
    .replace('{{campaign}}', o.campaign)
    .replace('{{characters}}', characters)
    .replace('{{others}}', othersText)
}

/** A Stop hook entry: Claude Code posts the reply it just finished to the app. */
export function stopHook(url: string): object {
  return { hooks: [{ type: 'http', url, timeout: 10, headers: { Authorization: `Bearer $${TOKEN_ENV}` }, allowedEnvVars: [TOKEN_ENV] }] }
}

/**
 * Settings for the Player console (`claude --settings <file>`): only the app's player tools, no shell, no file
 * changes, no web, and every folder that holds campaign or world files denied outright (a deny rule wins over
 * any allow, and Claude Code doesn't even ask).
 */
export function playerSettings(stopUrl: string, fenced: (string | null | undefined)[]): object {
  const dirs = [...new Set(fenced.filter((d): d is string => !!d).map((d) => path.resolve(d)))].sort()
  return {
    enabledMcpjsonServers: [MCP_SERVER_NAME],
    permissions: {
      allow: [`mcp__${MCP_SERVER_NAME}__*`],
      deny: ['Bash', 'PowerShell', 'Edit', 'Write', 'NotebookEdit', 'WebFetch', 'WebSearch', ...dirs.flatMap((d) => [`Read(${rulePath(d)}/**)`, `Edit(${rulePath(d)}/**)`])]
    },
    hooks: { Stop: [stopHook(stopUrl)] }
  }
}

/** Write the Player console's folder: its instructions, its table server entry and its settings file. Returns the settings path. */
export async function preparePlayerFolder(o: {
  dir: string
  brief: string
  stopUrl: string
  fenced: (string | null | undefined)[]
  /** The installed Claude Code's version, when known. */
  agentVersion?: [number, number, number] | null
}): Promise<string> {
  await fs.mkdir(o.dir, { recursive: true })
  await atomicWriteText(path.join(o.dir, GM_FILE), o.brief)
  // A folder from before AGENTS.md: its CLAUDE.md goes (or becomes the one-line pointer an older Claude Code needs).
  const old = path.join(o.dir, OLD_GM_FILE)
  if ((await readText(old).catch(() => POINTER)) !== POINTER) await fs.rm(old, { force: true })
  await ensureInstructionsLoad(o.dir, o.agentVersion ?? null)
  await atomicWriteJson(path.join(o.dir, '.mcp.json'), mcpJson())
  const settings = path.join(o.dir, 'player-settings.json')
  await atomicWriteJson(settings, playerSettings(o.stopUrl, o.fenced))
  return settings
}

// ---------------------------------------------------------------- what a Stop hook tells the app

/** Typed into the GM console after a reply that mixed play with the answer to a whisper. */
const RECAP_MARK = "((From the app: the player's whisper"
export const RECAP_AFTER_WHISPER =
  `${RECAP_MARK} is answered, and the AI player saw none of your last reply. ` +
  'For the players now: say again, briefly, what they see and hear at this moment, with nothing from the whisper, and end where they can act.))'

export interface StopInput {
  message: string | null
  sessionId: string
}

/** The parts of Claude Code's Stop hook input the relay uses. */
export function stopInput(body: string): StopInput {
  try {
    const j = JSON.parse(body) as { last_assistant_message?: unknown; session_id?: unknown }
    return {
      message: typeof j.last_assistant_message === 'string' && j.last_assistant_message.trim() ? j.last_assistant_message.slice(0, 40000) : null,
      sessionId: typeof j.session_id === 'string' ? j.session_id.slice(0, 200) : ''
    }
  } catch {
    return { message: null, sessionId: '' }
  }
}

// ---------------------------------------------------------------- the relay

/** Text typed into a console as one paste (so line breaks stay inside the message), then Enter. */
export function typed(text: string): string {
  return `\x1b[200~${text}\x1b[201~`
}

/** The longest message the table types to the GM. */
export const TABLE_MESSAGE_MAX = 2000

/** How much of an unsent line is in the console after these keystrokes (a count, good enough to know "is there one"). */
export function draftLength(was: number, data: string): number {
  // Pasted text counts as typed; the up arrow brings back an earlier message, which is a line of its own.
  if (data.includes('\x1b[200~')) return was + data.replace(/\x1b\[20[01]~/g, '').length
  if (data === '\x1b[A' || data === '\x1bOA') return Math.max(1, was)
  if (data.startsWith('\x1b')) return was
  let n = was
  for (const ch of data) {
    if (ch === '\r' || ch === '\x03' || ch === '\x15') n = 0
    else if (ch === '\x7f' || ch === '\b') n = Math.max(0, n - 1)
    else if (ch >= ' ' || ch === '\n') n++
  }
  return n
}

export interface RelayDeps {
  gmRunning(): boolean
  playerRunning(): boolean
  gmWrite(data: string): void
  playerWrite(data: string): void
  /** The party right now (read fresh for every step). */
  party(): Promise<PartyMember[]>
  /** Table log lines after this seq (what the player could see happen). */
  logSince(seq: number): { seq: number; text: string }[]
  /** The newest table log seq. */
  logSeq(): number
  /** A line for the table log. */
  log?(text: string): void
  /** Table log lines that answered a whisper, to be kept from the Player's tools for good. */
  hide?(lines: { seq: number; text: string }[]): void
  /** Between typing a message and pressing Enter. */
  typeDelayMs?: number
  /** The GM's steps (moves, dice, narration and its voice) are still playing in the window. */
  tableBusy?(): boolean
  /** Auto: the pause between the GM finishing and the AI player being handed the table. */
  autoDelayMs?: number
  /** Auto: how often to look again while the table is still playing or the player is typing. */
  autoPollMs?: number
  /** The sheet check: what is newly wrong on the AI player's sheets, in words, or null. */
  sheetCheck?(): Promise<string | null>
  /** Who is here and where the AI player's characters stand with them, for a hand-over showing this text. */
  standing?(text: string): Promise<string | null>
  /** Before an answer goes to the GM: a note to hand back to the Player first (the tone check), or null. */
  answerCheck?(answer: string): Promise<string | null>
}

/**
 * Carries one exchange at a time between the GM console and the Player console (Step mode).
 * The app learns that a console finished its reply from Claude Code's Stop hook.
 */
export class PlayerRelay extends EventEmitter {
  private phase: RelayPhase = 'idle'
  private gmBusy = false
  private note: string | null = null
  private exchanges = 0
  private gmWords: string | null = null
  /** What the player typed to the GM since the Player was last handed the table. */
  private playerWords: string[] = []
  /** The last table log line the Player was shown. */
  private shownSeq: number | null = null
  private characters: string[] = []
  private timers = new Set<NodeJS.Timeout>()
  /** GM conversations already told how the AI player works. */
  private told = new Set<string>()
  private auto = false
  /** Auto exchanges in a row since the player last spoke or switched Auto on. */
  private autoRun = 0
  private autoTimer: NodeJS.Timeout | null = null
  /** When the player last typed something into the GM console that they have not sent yet. */
  private typedAt = 0
  /** The Player's answer, kept back while the player is typing to the GM or the GM is answering them. */
  private held: string | null = null
  /**
   * The GM's prompts not yet answered, oldest first (true = a whisper). Claude Code answers queued prompts in order,
   * one Stop each, so each Stop is matched to its prompt and a whisper's answer never reaches the Player.
   */
  private pending: boolean[] = []
  /**
   * Stretches of the table log written while the GM was answering a whisper (narration, moves, rolls):
   * never handed to the Player. `to` is null while the whisper is still being answered.
   */
  private hidden: { from: number; to: number | null }[] = []
  /** A whisper reached the GM in the middle of a reply: that whole reply is the player's, and the GM is asked again for the players' view. */
  private tainted = false
  /** This exchange's answer has already been handed back once for the tone check. */
  private answerChecked = false
  /** Messages from the table (End my turn, a roll the GM asked for) waiting until the GM is free and the player isn't typing. */
  private outbox: { text: string; known: boolean }[] = []
  private outTimer: NodeJS.Timeout | null = null
  /** A table message was just typed and the GM has not reported taking it yet. */
  private outSentAt = 0
  /** The player pressed Esc or Ctrl+C while the GM was answering: Claude Code sends no Stop for that reply. */
  private interrupted = false
  /** How many characters the player has typed to the GM without sending them. */
  private draft = 0
  private draftAt = 0
  /** When the player last sent a line of their own that the GM has not reported taking yet. */
  private enteredAt = 0

  constructor(private deps: RelayDeps) {
    super()
  }

  view(): RelayView {
    return {
      phase: this.phase,
      gmBusy: this.gmBusy,
      note: this.note,
      exchanges: this.exchanges,
      auto: this.auto,
      thinking: this.gmBusy && !this.interrupted,
      waiting: this.outbox.length ? { count: this.outbox.length, for: this.drafting() ? 'typing' : 'gm' } : null
    }
  }

  private set(phase: RelayPhase, note: string | null): void {
    this.phase = phase
    this.note = note
    this.emit('change', this.view())
  }

  private send(write: (d: string) => void, text: string): void {
    write(typed(text))
    const t = setTimeout(() => {
      this.timers.delete(t)
      write('\r')
    }, this.deps.typeDelayMs ?? 500)
    this.timers.add(t)
  }

  private clearTimers(): void {
    for (const t of this.timers) clearTimeout(t)
    this.timers.clear()
    if (this.autoTimer) clearTimeout(this.autoTimer)
    this.autoTimer = null
  }

  /** The player typed in the GM console (not the relay). Auto never types over a line they have started. */
  playerTyped(data: string): void {
    if (data.includes('\r')) this.typedAt = 0
    else if (data && !data.startsWith('\x1b')) this.typedAt = Date.now()
    if (this.draft > 0 && data === '\r') this.enteredAt = Date.now()
    this.draft = draftLength(this.draft, data)
    this.draftAt = Date.now()
    if ((data === '\x1b' || data === '\x03') && this.gmBusy && !this.interrupted) {
      this.interrupted = true
      this.emit('change', this.view())
      this.pumpOutbox()
    }
  }

  /** The player has a line half written to the GM. A key or two and then nothing was an answer to a menu, not a message. */
  private drafting(): boolean {
    return this.draft > 2 || (this.draft > 0 && Date.now() - this.draftAt < 5000)
  }

  // ------------------------------------------------ messages from the table to the GM

  /**
   * Something the player did at the table that the GM should answer (End my turn, a roll it asked for). Typed into the GM
   * console as their own words, but only when the GM is free and they have no half-written message of their own there.
   * `known`: the table events already tell the GM this, so the message is dropped if they write to the GM first.
   */
  tableSend(text: string, opts: { known?: boolean } = {}): 'sent' | 'waiting' | 'off' {
    const words = tidy(text, TABLE_MESSAGE_MAX)
    if (!words || !this.deps.gmRunning()) return 'off'
    this.outbox.push({ text: words, known: !!opts.known })
    this.pumpOutbox()
    return this.outbox.length ? 'waiting' : 'sent'
  }

  /** The player changed their mind about the waiting table messages, or wants them typed now, whatever is in the console. */
  tableWaiting(what: 'drop' | 'send'): void {
    if (what === 'drop') this.outbox = []
    else this.typeOutbox()
    this.emit('change', this.view())
  }

  private typeOutbox(): void {
    if (!this.outbox.length || !this.deps.gmRunning()) return
    const text = this.outbox.map((o) => o.text).join('\n')
    this.outbox = []
    this.draft = 0
    this.outSentAt = Date.now()
    this.send(this.deps.gmWrite, text)
  }

  /** A table message is on its way into the console: nothing else may be typed until the GM has it. */
  private outSending(): boolean {
    return this.outSentAt > 0 && Date.now() - this.outSentAt < 5000
  }

  /** The player's own line is on its way: the table messages wait to see if the GM takes it first. */
  private justEntered(): boolean {
    return this.enteredAt > 0 && Date.now() - this.enteredAt < 3000
  }

  private pumpOutbox(): void {
    if (this.outTimer) clearTimeout(this.outTimer)
    this.outTimer = null
    if (this.outbox.length && (!this.gmBusy || this.interrupted) && !this.drafting() && !this.outSending() && !this.justEntered()) this.typeOutbox()
    if (this.outbox.length)
      this.outTimer = setTimeout(() => {
        this.outTimer = null
        this.pumpOutbox()
      }, this.deps.autoPollMs ?? 500)
    this.emit('change', this.view())
  }

  private playerTyping(): boolean {
    return this.typedAt > 0 && Date.now() - this.typedAt < 60_000
  }

  /** The player switched Auto on or off. */
  setAuto(on: boolean): RelayView {
    this.auto = on
    this.autoRun = 0
    if (!on) {
      if (this.autoTimer) clearTimeout(this.autoTimer)
      this.autoTimer = null
      if (this.phase === 'idle') this.note = 'Auto is off. Press Step for one exchange.'
    } else {
      if (this.phase === 'idle') this.note = 'Auto is on: the AI player answers when the GM has finished.'
      this.queueAuto()
    }
    this.emit('change', this.view())
    return this.view()
  }

  /** Auto: once the GM has finished and its steps have played out, hand the table to the Player. */
  private queueAuto(): void {
    if (!this.auto || this.autoTimer) return
    const tick = (): void => {
      this.autoTimer = null
      // While the GM is writing, its Stop brings us back here.
      if (!this.auto || this.phase !== 'idle' || this.gmBusy) return
      if (this.deps.tableBusy?.() || this.playerTyping()) {
        this.autoTimer = setTimeout(tick, this.deps.autoPollMs ?? 500)
        return
      }
      void this.autoStep()
    }
    this.autoTimer = setTimeout(tick, this.deps.autoDelayMs ?? 1500)
  }

  private async autoStep(): Promise<void> {
    if (this.autoRun >= AUTO_LIMIT) {
      this.auto = false
      this.set('idle', `Auto paused after ${AUTO_LIMIT} exchanges in a row. Switch it on again to carry on.`)
      return
    }
    this.autoRun++
    await this.step()
    // The step could not start (no Player console, no AI characters): Auto goes off, and the note says why.
    if (this.phase === 'idle') {
      this.auto = false
      this.emit('change', this.view())
    }
  }

  private sendToGm(text: string): void {
    this.held = null
    this.send(this.deps.gmWrite, text)
    this.deps.log?.(`The AI player answered for ${this.characters.join(', ')}.`)
    this.set('gm', 'The GM is answering the AI player…')
  }

  /** The player pressed Step: hand the Player what the table has shown, and carry its answer back to the GM. */
  async step(): Promise<RelayView> {
    if (this.phase !== 'idle') return this.view()
    const party = await this.deps.party()
    const ai = aiMembers(party)
    if (!ai.length) {
      this.set('idle', 'No character is set to the AI player. Open "Who plays" to choose.')
      return this.view()
    }
    if (!this.deps.playerRunning()) {
      this.set('idle', 'The Player console is not running. Open the Player tab to start it.')
      return this.view()
    }
    this.characters = ai.map((m) => m.name)
    // The first hand-over shows the last stretch of the log, so the Player knows where things stand.
    const from = this.shownSeq ?? Math.max(0, this.deps.logSeq() - 25)
    const log = this.deps.logSince(from).filter((l) => !this.isHidden(l.seq))
    this.shownSeq = this.deps.logSeq()
    this.hidden = this.hidden.filter((h) => h.to === null)
    const sheetCheck = await (this.deps.sheetCheck?.() ?? Promise.resolve(null)).catch(() => null)
    const seen = [...log.map((l) => l.text), this.gmWords ?? '', ...this.playerWords].join('\n')
    const standing = await (this.deps.standing?.(seen) ?? Promise.resolve(null)).catch((err) => {
      console.error('[ai player] briefing failed', err)
      return null
    })
    this.answerChecked = false
    const text = composeForPlayer({
      characters: this.characters,
      gmWords: this.gmWords,
      log,
      playerPlays: party.filter((m) => m.who === 'player').map((m) => m.name),
      playerWords: this.playerWords,
      sheetCheck,
      standing
    })
    this.gmWords = null
    this.playerWords = []
    this.send(this.deps.playerWrite, text)
    this.set('player', `${this.characters.join(', ')}: the AI player is answering…`)
    return this.view()
  }

  private isHidden(seq: number): boolean {
    return this.hidden.some((h) => seq > h.from && (h.to === null || seq <= h.to))
  }

  /** From now on, what the table log shows is part of a whisper's answer, until the GM finishes it. */
  private hideFromNow(): void {
    if (!this.hidden.some((h) => h.to === null)) this.hidden.push({ from: this.deps.logSeq(), to: null })
  }

  private showFromNow(): void {
    for (const h of this.hidden) {
      if (h.to !== null) continue
      h.to = this.deps.logSeq()
      const to = h.to
      const lines = this.deps.logSince(h.from).filter((l) => l.seq <= to)
      if (lines.length) this.deps.hide?.(lines.map((l) => ({ seq: l.seq, text: l.text })))
    }
  }

  /** A whisper is being answered right now and this table log line belongs to its answer (not yet remembered by hide). */
  hidesNow(seq: number): boolean {
    return this.hidden.some((h) => h.to === null && seq > h.from)
  }

  /** The player's Whisper box: a private word typed into the GM console, marked so it never reaches the Player. */
  whisper(text: string): { ok: boolean; error?: string } {
    const words = tidy(text, WHISPER_MAX)
    if (!words) return { ok: false, error: 'Write something to whisper first.' }
    if (!this.deps.gmRunning()) return { ok: false, error: 'The GM console is not running.' }
    this.send(this.deps.gmWrite, `${WHISPER_MARK} ${words}`)
    return { ok: true }
  }

  /** The player pressed Stop waiting (a console never reported back, or they want to type themselves). */
  cancel(): RelayView {
    const wasAuto = this.auto
    this.auto = false
    this.held = null
    this.clearTimers()
    if (this.phase !== 'idle' || wasAuto) this.set('idle', wasAuto ? 'Stopped, and Auto is off. Press Step when you want the next exchange.' : 'Stopped waiting. Press Step when you want the next exchange.')
    return this.view()
  }

  /** The GM console took a message (from the player or from the relay). Returns a note for the GM about the AI player, if it needs one. */
  async gmPrompt(prompt: string, sessionId: string): Promise<string | null> {
    const wasBusy = this.gmBusy
    this.gmBusy = true
    this.interrupted = false
    this.draft = 0
    // The player wrote to the GM themselves while a table message waited: what happened at the table goes along with their words.
    if (!this.outSending() && isPlayersOwn(prompt)) this.outbox = this.outbox.filter((o) => !o.known)
    this.outSentAt = 0
    this.enteredAt = 0
    this.emit('change', this.view())
    // A whisper: the GM is told to keep it, and its answer is held back from the Player (see gmStopped).
    if (prompt.trimStart().startsWith(RECAP_MARK)) {
      // Claude Code answers in order, so a whisper still waiting for its Stop by now was folded into an earlier reply.
      this.pending = this.pending.filter((w) => !w)
      this.showFromNow()
    }
    this.pending = [...this.pending, isWhisper(prompt)].slice(-8)
    if (isWhisper(prompt)) {
      this.hideFromNow()
      // Handed to the GM in the middle of a reply (Claude Code can slip a queued message into a running turn):
      // the rest of that reply may answer the player, so none of it goes to the Player.
      if (wasBusy) this.tainted = true
      this.typedAt = 0
      const party = await this.deps.party().catch(() => [])
      return gmNoteAboutWhisper(aiMembers(party).map((m) => m.name))
    }
    // The player's own words to the GM are kept for the Player's next turn, so its characters can answer them.
    if (isPlayersOwn(prompt)) {
      this.playerWords = [...this.playerWords, prompt].slice(-6)
      this.autoRun = 0
      this.typedAt = 0
    }
    if (!prompt.includes(FROM_PLAYER_MARK)) return null
    const party = await this.deps.party()
    const ai = aiMembers(party).map((m) => m.name)
    if (!ai.length) return null
    const first = !this.told.has(sessionId)
    this.told.add(sessionId)
    return gmNoteAboutPlayer({
      ai,
      player: party.filter((m) => m.who === 'player').map((m) => m.name),
      gm: party.filter((m) => m.who === 'gm').map((m) => m.name),
      first
    })
  }

  /** The GM console finished a reply. */
  gmStopped(input: StopInput): void {
    this.gmBusy = false
    this.interrupted = false
    if (this.tainted) {
      // The reply mixed the game with the answer to a whisper. Keep all of it from the Player, and ask the GM
      // for the players' view again; that answer is the one handed on (and ends the exchange, if one was waiting).
      this.tainted = false
      // This Stop ends the reply that was running. A whisper slipped into it gets no Stop of its own, but one that was
      // only queued behind it does: that entry stays, and the recap's prompt clears whatever is left (see gmPrompt).
      this.pending.shift()
      if (!this.pending.includes(true)) this.showFromNow()
      if (this.deps.gmRunning()) {
        this.send(this.deps.gmWrite, RECAP_AFTER_WHISPER)
        this.gmBusy = true
      }
      this.emit('change', this.view())
      return
    }
    if (this.pending.shift() === true) {
      // The GM answered a whisper: that answer is for the player alone, and the exchange in progress carries on as it was.
      if (!this.pending.includes(true)) this.showFromNow()
      this.emit('change', this.view())
      if (this.gmWords !== null) this.queueAuto()
      return
    }
    if (input.message) this.gmWords = input.message
    if (this.phase === 'gm' && this.held === null) {
      this.exchanges++
      this.set('idle', this.auto ? 'The GM has answered. Auto: the AI player goes next…' : 'The GM has answered. Press Step for the next exchange.')
    } else this.emit('change', this.view())
    this.queueAuto()
  }

  /** The Player console finished a reply. */
  playerStopped(input: StopInput): void {
    if (this.phase !== 'player') return
    if (input.message && !this.answerChecked && this.deps.answerCheck && !input.message.trim().startsWith(WAIT_FOR_PLAYER_MARK)) {
      // Once per exchange the answer may be handed back first (a warm line toward someone the party has wronged).
      this.answerChecked = true
      const msg = input.message
      void this.deps
        .answerCheck(msg)
        .catch(() => null)
        .then((note) => {
          if (this.phase !== 'player') return
          if (note && this.deps.playerRunning()) {
            this.send(this.deps.playerWrite, note)
            this.set('player', 'Tone check: the AI player is looking at its answer again…')
          } else this.passOn({ ...input, message: msg })
        })
      return
    }
    this.passOn(input)
  }

  private passOn(input: StopInput): void {
    if (!input.message) {
      this.auto = false
      this.set('idle', 'The AI player finished without saying anything. Look at the Player tab, then press Step again.')
      return
    }
    const said = input.message.trim()
    if (said.startsWith(WAIT_FOR_PLAYER_MARK)) {
      // The moment is the player's: nothing goes to the GM. Auto carries on once they have spoken and the GM has answered them.
      const why = said.slice(WAIT_FOR_PLAYER_MARK.length).replace(/^[\s):.,-]+/, '').replace(/\s+/g, ' ').slice(0, 160)
      this.set('idle', `The AI player is waiting for you${why ? `: ${why}` : '.'}`)
      return
    }
    if (!this.deps.gmRunning()) {
      this.auto = false
      this.set('idle', 'The GM console is not running, so the answer was not passed on.')
      return
    }
    const text = composeForGm({ characters: this.characters, playerWords: input.message })
    if (!this.gmBusy && !this.playerTyping() && !this.outSending()) {
      this.sendToGm(text)
      return
    }
    // The player is in the middle of their own message to the GM: their goes first, then the Player's answer.
    this.held = text
    this.set('gm', "The AI player's answer is waiting until you and the GM have finished.")
    const wait = (): void => {
      if (this.held === null) return
      if (this.gmBusy || this.playerTyping() || this.outSending()) {
        const t = setTimeout(() => {
          this.timers.delete(t)
          wait()
        }, this.deps.autoPollMs ?? 500)
        this.timers.add(t)
      } else this.sendToGm(this.held)
    }
    wait()
  }

  /** A console restarted: forget what was in flight. */
  reset(which: 'gm' | 'player'): void {
    this.clearTimers()
    this.auto = false
    this.autoRun = 0
    this.held = null
    this.typedAt = 0
    if (which === 'gm') {
      this.outbox = []
      this.outSentAt = 0
      this.interrupted = false
      this.draft = 0
      this.gmBusy = false
      this.pending = []
      this.hidden = []
      this.tainted = false
      this.gmWords = null
      this.playerWords = []
    } else {
      this.shownSeq = null
      this.exchanges = 0
    }
    this.set('idle', null)
  }

  dispose(): void {
    this.clearTimers()
    if (this.outTimer) clearTimeout(this.outTimer)
    this.outTimer = null
  }
}
