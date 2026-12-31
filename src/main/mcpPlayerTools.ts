import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { houseRuleLines } from '../shared/houseRules'
import type { Table } from './table'
import { TableError } from './jsonStore'
import { fail, guard, text, type ToolDeps, type ToolResult } from './mcpToolKit'
import { describeSheet } from './mcpSheetTools'
import { playerSheetAction } from './sheetActions'
import { SlotTurns, checkSheets, describeChecked } from './sheetCheckService'
import { findIn } from '../shared/sheet'
import { playerBuy } from './places'
import { handoutsView } from './handouts'
import { readWords } from '../shared/handwriting'
import { drawnWords } from '../shared/handouts'
import { NOTEBOOK_MAX, OWN_NOTEBOOK, addToNotebook, readNotebook, writeNotebook } from './aiPlayer'
import { INJURY_LABELS, type Token } from '../shared/scene'
import type { Sheet } from '../shared/sheet'
import { floorCell, floorName, levelsOf } from '../shared/floors'
import { formatCell } from '../shared/grid'
import { aiMembers, type PartyMember } from '../shared/aiPlayer'
import { calendarFor, describeCalendarFor } from './calendar'
import { stripHiddenBullets, type HiddenFilter } from './playerHidden'
import type { WorldLibrary } from './world'
import type { JournalTab } from '../shared/notes'
import { addRecord, bondsText, readRelations, setBond, strikeRecord } from './relations'
import { listRecord } from './mcpRelationTools'
import { BOND_MAX, RECORD_KINDS, RECORD_TEXT_MAX, recordAbout, recordLine, sameName, type RecordKind } from '../shared/bonds'

// The AI player's table tools. They are served on their own address with their own per-launch token, and they
// show only what the player's window shows: the map through fog, revealed cards, the table log and the Player's own sheets.

export interface PlayerToolDeps {
  table: () => Table | null
  /** The party with who plays each, read fresh on every call. */
  party: (t: Table) => Promise<PartyMember[]>
  /** The open campaign's own world (the Lore tab's), if it is linked to one. */
  world?: () => WorldLibrary | null
  /** Table log lines that answered one of the player's whispers: never shown to the Player. */
  hidden?: (t: Table) => Promise<HiddenFilter>
}

const NOTHING_HIDDEN: HiddenFilter = { seq: () => false, text: () => false }
/** How much of a long journal page or the log one call returns. */
export const RECORDS_PART = 12000

/** A long text in parts, cut at line ends: part 1, 2, ... */
export function textPart(body: string, part: number, size = RECORDS_PART): { text: string; parts: number } {
  const parts: string[] = []
  let rest = body
  while (rest.length > size) {
    const cut = rest.lastIndexOf('\n', size)
    const at = cut > size / 2 ? cut : size
    parts.push(rest.slice(0, at))
    rest = rest.slice(at).replace(/^\n/, '')
  }
  parts.push(rest)
  return { text: parts[Math.min(Math.max(1, part), parts.length) - 1], parts: parts.length }
}

/** The words of a search, lower case, without the little ones. */
function searchWords(q: string): string[] {
  return q
    .toLowerCase()
    .split(/[^\p{L}\p{N}']+/u)
    .filter((w) => w.length > 1)
}
/** A long book is too much at once: the start, and where to find more. */
const firstOf = (words: string): string => (words.length > 6000 ? `${words.slice(0, 6000)}\n(It goes on. Ask the GM to look something up in it.)` : words)

const matchesAll = (line: string, words: string[]): boolean => {
  const l = line.toLowerCase()
  return words.every((w) => l.includes(w))
}

/** A journal page as the Player may read it: a session log without the lines that answered the player's whispers. */
function playerTabBody(tab: JournalTab, hidden: HiddenFilter): string {
  return tab.sessionLog ? stripHiddenBullets(tab.body, hidden) : tab.body
}

/**
 * The campaign's records as the player's tabs show them: the Journal, the Log, the Calendar and the Lore of the campaign's own
 * world. GM-only things never appear: no gm-secrets, no "GM only" lore, no secret calendar entries, no whisper answers.
 */
export async function playerRecords(
  t: Table,
  a: { what: 'journal' | 'log' | 'calendar' | 'lore'; id?: string; search?: string; part?: number; last?: number; from?: number; to?: number; closed?: boolean },
  world: WorldLibrary | null,
  hidden: HiddenFilter
): Promise<ToolResult> {
  const words = a.search ? searchWords(a.search) : []
  if (a.search && !words.length) return fail('Give some words to search for.')
  if (a.what === 'journal') {
    const tabs = t.notes.tabs()
    if (a.id) {
      const tab = t.notes.findTab(a.id)
      if (!tab) return fail(`There is no journal page "${a.id}". Pages: ${tabs.map((x) => x.id).join(', ') || 'none'}.`)
      const p = textPart(playerTabBody(tab, hidden), a.part ?? 1)
      const more = p.parts > 1 ? ` (part ${Math.min(Math.max(1, a.part ?? 1), p.parts)} of ${p.parts}; ask for another with part)` : ''
      return text(`# ${tab.title} (journal page ${tab.id}, ${tab.group})${more}\n\n${p.text || '(empty)'}`)
    }
    if (words.length) {
      const hits: string[] = []
      for (const tab of tabs) {
        for (const line of playerTabBody(tab, hidden).split('\n')) {
          if (line.trim() && matchesAll(line, words)) hits.push(`- [${tab.id}] ${line.trim().slice(0, 300)}`)
          if (hits.length >= 40) break
        }
        if (hits.length >= 40) break
      }
      return text(hits.length ? `Journal lines with "${a.search}":\n${hits.join('\n')}` : `Nothing in the journal mentions "${a.search}".`)
    }
    if (!tabs.length) return text('The journal is empty.')
    return text(
      `The journal (read a page with id; session logs are written by the app from the table, one a day):\n${tabs
        .map((x) => `- ${x.id}: "${x.title}" (${x.group}${x.pinned ? ', pinned' : ''}, ${x.body.split('\n').length} lines)`)
        .join('\n')}`
    )
  }
  if (a.what === 'log') {
    let lines = t.log.recent().filter((l) => !hidden.seq(l.seq))
    if (words.length) lines = lines.filter((l) => matchesAll(l.text, words))
    lines = lines.slice(-(a.last ?? 60))
    if (!lines.length) return text(words.length ? `No recent log line mentions "${a.search}".` : 'The log is empty.')
    return text(
      `${words.length ? `Log lines with "${a.search}"` : 'The log'}, oldest first (the app keeps the latest ${t.log.recent().length} lines here; older days are in the journal's session logs):\n${lines.map((l) => `- ${l.text}`).join('\n')}`
    )
  }
  if (a.what === 'calendar') {
    const cal = await calendarFor(t)
    return text(describeCalendarFor(t, cal, { from: a.from, to: a.to, closed: a.closed, player: true }))
  }
  // lore
  if (!world) return text("This campaign isn't set in one of the player's worlds, so there is no lore to read.")
  await world.refresh().catch(() => undefined)
  if (a.id) {
    const r = world.read(a.id, { secret: false })
    if (!r || r.secret) {
      const hits = world.search(a.id, { limit: 5, secret: false })
      return fail(`No lore section "${a.id}".${hits.length ? ` Close matches: ${hits.map((h) => `${h.title} (id ${h.id})`).join(', ')}.` : ''}`)
    }
    const inside = r.children.length ? `\n\nSections inside${r.cut ? ' (the text above was cut short; read these one by one)' : ''}: ${r.children.map((c) => `${c.title} (id ${c.id})`).join(', ')}` : ''
    return text(`# ${[...r.trail.slice(1), r.title].join(' › ')} (id ${r.id})\n\n${r.text}${inside}`)
  }
  if (a.search) {
    const hits = world.search(a.search, { limit: 10, secret: false })
    if (!hits.length) return text(`Nothing in ${world.name}'s lore matches "${a.search}".`)
    return text(hits.map((h) => `- [${h.id}] ${[...h.trail.slice(1), h.title].join(' › ')}\n  ${h.excerpt}`).join('\n'))
  }
  const docs = world.docList({ secret: false })
  if (!docs.length) return text(`${world.name} has no lore documents yet.`)
  return text(
    `The lore of ${world.name} (read a section with its id, or search):\n${docs
      .map((d) => `- ${d.title} (id ${d.id}, ${d.words} words)${d.toc.filter((x) => x.level === 2).length ? `: ${d.toc.filter((x) => x.level === 2).slice(0, 30).map((x) => `${x.title} [${x.id}]`).join('; ')}` : ''}`)
      .join('\n')}`
  )
}

/** A sheet as its player sees it: the GM's notes and tactics are never included. */
export function playerSheetText(t: Table, s: Sheet): string {
  const { gmNotes: _g, tactics: _t, ...mine } = s
  const head = describeSheet(t, s).split('\n\nFull sheet')[0].split('\n').slice(1)
  const live = JSON.stringify(mine).includes('{') ? ['In the text below, a name in braces stands for the sheet\'s current number ({spell_dc}, {passive_perception}, {cantrip_dice}d8): the window shows it worked out.'] : []
  return [`${s.name} (sheet ${s.id}, ${s.kind === 'pc' ? 'player character' : 'companion'})`, ...head, ...live, '', 'Full sheet:', '```json', JSON.stringify(mine, null, 1), '```'].join('\n')
}

/** What the party can see right now, in words: the same view the player's window draws. */
export function describeForPlayer(t: Table, mine: PartyMember[]): string {
  const v = t.view()
  const lines: string[] = []
  const own = new Set(mine.map((m) => m.sheet.toLowerCase()))
  const place = v.places
  if (place.card) {
    const c = place.card
    lines.push(`On show: the scene card "${c.name}"${c.subtitle ? ` (${c.subtitle})` : ''}${c.mood ? `, mood: ${c.mood}` : ''}.`)
    if (c.npcs.length) lines.push(`People here: ${c.npcs.map((n) => `${n.name}${n.attitude ? ` (${n.attitude})` : ''}`).join(', ')}.`)
    if (c.things.length) lines.push(`Things of note: ${c.things.join('; ')}.`)
    if (c.shop) {
      lines.push(`A shop${c.shop.name ? `, ${c.shop.name}` : ''}${c.shop.note ? ` (${c.shop.note})` : ''}. For sale (buy with the buy tool):`)
      for (const w of c.shop.wares) {
        const bits = [w.price]
        if (w.bundle > 1) bits.push(`for ${w.bundle}`)
        if (w.stock !== null) bits.push(w.stock === 0 ? 'sold out' : `${w.stock} left`)
        lines.push(`- ${w.name} (id ${w.id}): ${bits.join(', ')}${w.description ? `. ${w.description}` : ''}`)
      }
      if (!c.shop.wares.length) lines.push('- nothing on the shelves')
    }
  } else if (place.region && place.view.kind !== 'battlemap') {
    lines.push(`On show: the ${place.region.kind} map "${place.region.name}". Known places: ${place.region.places.map((p) => p.name).join(', ') || 'none yet'}.`)
  }
  // Letters and papers the GM has put in the party's hands: the open ones in full, the kept ones by name.
  const papers = handoutsView(t)
  for (const p of papers.open.slice(-3)) lines.push(`A paper in the party's hands, "${p.name}":\n${[p.heading, p.book ? firstOf(p.text) : readWords(p.text), p.sign, drawnWords(p)].filter(Boolean).join('\n\n')}`)
  if (papers.kept.length) lines.push(`Papers the party keeps: ${papers.kept.map((p) => `${p.name}${p.gone ? ` (gone: ${p.gone})` : ''}`).join('; ')}.`)
  const s = v.scene
  if (s) {
    lines.push(`Battlemap "${s.name}": ${s.grid.cols} × ${s.grid.rows} squares of ${s.grid.feet} ft, A1 to ${formatCell({ col: s.grid.cols - 1, row: s.grid.rows - 1 })}.${s.fog ? ' Fog of war is on: you see only what the party sees.' : ''}`)
    if (s.floors?.length) lines.push(`It has several floors: ${levelsOf(s).map((l) => `${l} ${floorName(s, l)}`).join(', ')}. "C4@1" is square C4 on floor 1. To take the stairs, move next to them and tell the GM.`)
    lines.push('Who and what you can see:')
    for (const tok of s.tokens) {
      const bits: string[] = []
      if (tok.sheet && own.has(tok.sheet.toLowerCase())) bits.push('YOURS')
      else if (tok.owner === 'player') bits.push("The player's character")
      else if (tok.companion) bits.push('a companion')
      if (tok.size !== 'medium') bits.push(tok.size)
      if (tok.hp) bits.push(`HP ${tok.hp.current}/${tok.hp.max}${tok.hp.temp ? ` (+${tok.hp.temp} temp)` : ''}`)
      else if (tok.injury) bits.push(INJURY_LABELS[tok.injury].toLowerCase())
      if (tok.conditions.length) bits.push(tok.conditions.join(', '))
      if (tok.aboard) bits.push(`aboard ${s.tokens.find((x) => x.id === tok.aboard)?.name ?? 'a vehicle'}`)
      if (tok.description) bits.push(tok.description)
      lines.push(`- ${tok.name} (id ${tok.id}) at ${floorCell(tok.cell, tok.floor)}${tok.floor ? ` (${floorName(s, tok.floor)})` : ''}${bits.length ? `: ${bits.join('; ')}` : ''}`)
    }
    if (!s.tokens.length) lines.push('- nobody in sight')
    if (s.auras?.length) lines.push(`Effects on the map: ${s.auras.map((a) => a.name).join(', ')}.`)
  } else if (!lines.length) lines.push('Nothing is on the table yet.')
  if (v.combat.active && v.combat.entries.length) {
    lines.push(`Initiative (round ${v.combat.round}):`)
    for (const e of v.combat.entries) lines.push(`${e.id === v.combat.currentId ? '> ' : '  '}${e.init} ${e.name}`)
  } else lines.push('No fight is running.')
  const rolls = v.rolls.slice(-5)
  if (rolls.length) lines.push('Latest rolls:', ...rolls.map((r) => `- ${r.reason ? `${r.reason}: ` : ''}${r.breakdown}`))
  lines.push(`Day ${place.calendar.day}${place.calendar.time ? `, ${place.calendar.time}` : ''}.`)
  return lines.join('\n')
}

/** The token on this map for one of the Player's characters. */
function tokenOf(t: Table, m: PartyMember): Token | undefined {
  return (t.scene?.tokens ?? []).find((x) => !x.hidden && x.sheet?.toLowerCase() === m.sheet.toLowerCase())
}

export function registerPlayerTools(server: McpServer, deps: PlayerToolDeps): void {
  const slotTurns = new SlotTurns()
  const base: ToolDeps = { table: deps.table }
  /** A handler that knows the Player's characters. With none, every tool says so. */
  const g = <A,>(fn: (t: Table, a: A, mine: PartyMember[]) => Promise<ToolResult>) =>
    guard<A>(base, async (t, a) => {
      const mine = aiMembers(await deps.party(t))
      if (!mine.length) return fail('No character is set to the AI player at the moment. Tell the player, and wait.')
      return fn(t, a, mine)
    })
  const pick = (mine: PartyMember[], ref: string | undefined): PartyMember => {
    if (!ref && mine.length === 1) return mine[0]
    const key = (ref ?? '').trim().toLowerCase()
    const m = mine.find((x) => x.sheet.toLowerCase() === key || x.name.toLowerCase() === key) ?? mine.find((x) => key && x.name.toLowerCase().startsWith(key))
    if (!m) throw new TableError(`Say which of your characters: ${mine.map((x) => x.name).join(', ')}.`)
    return m
  }

  server.registerTool(
    'my_characters',
    {
      title: 'My characters',
      description:
        'The characters you play. With no character: a short line for each (HP, conditions, resources). With a character: their full sheet ' +
        '(numbers, attacks, spells, features, inventory, notes).',
      inputSchema: { character: z.string().max(80).optional().describe('Name or sheet id of one of your characters') }
    },
    g(async (t, a: { character?: string }, mine) => {
      if (a.character) return text(playerSheetText(t, t.sheets.require(pick(mine, a.character).sheet)))
      const out = mine.map((m) => {
        const s = t.sheets.require(m.sheet)
        const res = s.resources.map((r) => `${r.name} ${r.current}/${r.max}`).join(', ')
        const tok = tokenOf(t, m)
        return `- ${s.name}${s.subtitle ? ` (${s.subtitle})` : ''}: HP ${s.hp.current}/${s.hp.max}${s.hp.temp ? ` +${s.hp.temp} temp` : ''}${s.conditions.length ? `; ${s.conditions.join(', ')}` : ''}${s.concentration ? `; concentrating on ${s.concentration}` : ''}${res ? `; ${res}` : ''}${tok ? `; on the map at ${floorCell(tok.cell, tok.floor)}` : ''}`
      })
      const house = houseRuleLines(t.campaign.current?.houseRules, t.family())
      return text(`You play:\n${out.join('\n')}${house.length ? `\n\nHouse rules in this campaign (they are written for the GM: where one names a tool or a card, tell the GM what you want instead):\n${house.join('\n')}` : ''}`)
    })
  )

  server.registerTool(
    'look',
    {
      title: 'Look around',
      description:
        'What the party can see right now: the scene card or map on show, every token in sight with its square, how hurt it looks and ' +
        'its conditions, the initiative order and the latest rolls. Hidden things and squares in fog are not listed.',
      inputSchema: {}
    },
    g(async (t, _a: Record<string, never>, mine) => text(describeForPlayer(t, mine)))
  )

  server.registerTool(
    'story',
    {
      title: 'What has happened',
      description: 'The latest lines of the table log, oldest first: narration, moves, rolls and everything else the table has shown.',
      inputSchema: { last: z.number().int().min(1).max(120).optional().describe('How many lines (default 40)') }
    },
    g(async (t, a: { last?: number }) => {
      const hidden = (await deps.hidden?.(t)) ?? NOTHING_HIDDEN
      const lines = t.log.recent().filter((l) => !hidden.seq(l.seq)).slice(-(a.last ?? 40))
      return text(lines.length ? lines.map((l) => `- ${l.text}`).join('\n') : 'The table log is empty.')
    })
  )

  server.registerTool(
    'move',
    {
      title: 'Move my character',
      description:
        "Move one of your characters' tokens on the battlemap: path is the squares it walks through, ending where it stops (e.g. [\"D5\"] or " +
        '["C4", "C7"]). Walls and closed doors block; the app finds the way round and reports the distance. You judge whether the ' +
        'character has the movement for it.',
      inputSchema: {
        character: z.string().max(80).optional().describe('Which of your characters (not needed when you play one)'),
        path: z.array(z.string().min(2).max(6)).min(1).max(20),
        past_foes: z.enum(['go', 'safe']).optional().describe('Only when told that foes may strike on the way: "go" risks it, "safe" when the character has Disengaged')
      }
    },
    g(async (t, a: { character?: string; path: string[]; past_foes?: 'go' | 'safe' }, mine) => {
      const m = pick(mine, a.character)
      const tok = tokenOf(t, m)
      if (!tok) return fail(`${m.name} has no token on this map.`)
      const yours = new Set(mine.map((x) => x.sheet.toLowerCase()))
      const did = await t.playerMove(
        tok.id,
        a.path.map((c) => c.trim().toUpperCase()),
        { name: `${m.name} (AI player)`, allow: (x) => !!x.sheet && yours.has(x.sheet.toLowerCase()) },
        a.past_foes
      )
      if (did.provokes) return text(`Not moved yet: on that way ${m.name} leaves the reach of ${did.provokes.join(' and ')}, who may make an opportunity attack. Send it again with past_foes "go" to risk it, "safe" if ${m.name} has Disengaged, or take another way.`)
      if (did.stopped) return text(`${m.name} is at ${floorCell(tokenOf(t, m)?.cell ?? tok.cell, tok.floor)}, where ${did.stopped.by} may strike. The GM plays that first and then finishes the walk to ${did.stopped.to}: end your message now.`)
      const now = tokenOf(t, m)
      return text(`${m.name} is now at ${now ? floorCell(now.cell, now.floor) : '?'}.`)
    })
  )

  server.registerTool(
    'edit_sheet',
    {
      title: 'Change my sheet',
      description:
        "Change the sheet of one of your characters, as a player does at the table. The GM and the player see every change. action is one of:\n" +
        '- {type: "resource", id: "<resource id or name>", delta: -1} spend (or +1 regain) a slot, charge, arrow, use; or current/max to set it\n' +
        '- {type: "cast", spell: "<name>", using: "<slot resource id>" or null} cast a spell: spends the slot and starts concentration if it needs it\n' +
        '- {type: "hp", change: -7} lose (or +5 regain) hit points yourself, e.g. a potion you drank or a cost you paid\n' +
        '- {type: "condition", name: "prone", on: true} put a condition on or take it off\n' +
        '- {type: "concentration", spell: "<name>" or null} start or drop concentration\n' +
        '- {type: "rest", rest: "short" | "long", hitDice: {"<hit die resource id>": 2}} take a rest the GM has allowed (hit dice are rolled for real)\n' +
        '- {type: "list", list: "inventory" | "spells" | "actions" | "features" | "resources", op: "add" | "update" | "remove", id: "<id or name>", item: {name, qty, ...}} add, change or remove an item, spell, attack, feature or resource\n' +
        '- {type: "set", key: "notes" | "subtitle" | "hp.temp" | "hp.max" | "values.<field>", value: ...} set a field; {type: "override", key: "<computed field>", value: number or null} type over a worked-out number\n' +
        'Read the sheet with my_characters first for the ids. Only change what has really happened in play or what the GM has agreed (level-ups, new gear, gold). ' +
        "Damage, healing and conditions that come from the GM's side are applied by the GM: do not apply them a second time.",
      inputSchema: {
        character: z.string().max(80).optional().describe('Which of your characters (not needed when you play one)'),
        action: z.record(z.string(), z.unknown())
      }
    },
    g(async (t, a: { character?: string; action: Record<string, unknown> }, mine) => {
      const m = pick(mine, a.character)
      const yours = new Set(mine.map((x) => x.sheet.toLowerCase()))
      const r = await playerSheetAction(t, m.sheet, a.action, { name: `${m.name} (AI player)`, allow: (s) => yours.has(s.id.toLowerCase()) })
      if (!r.ok) return fail(r.error ?? 'That did not work.')
      const s = t.sheets.require(m.sheet)
      let warn = ''
      if (a.action.type === 'cast' && typeof a.action.using === 'string') {
        const slot = findIn(s.resources, a.action.using)
        if (slot && (slot.kind === 'slot' || slot.kind === 'pact')) warn = slotTurns.spend(t, s.id, s.name, String(a.action.spell ?? 'a spell')) ?? ''
      }
      const res = s.resources.map((x) => `${x.name} ${x.current}/${x.max}`).join(', ')
      return text(`Done. ${s.name}: HP ${s.hp.current}/${s.hp.max}${s.hp.temp ? ` +${s.hp.temp} temp` : ''}${s.conditions.length ? `; ${s.conditions.join(', ')}` : ''}${s.concentration ? `; concentrating on ${s.concentration}` : ''}${res ? `; ${res}` : ''}${warn ? `\n${warn}` : ''}`)
    })
  )

  server.registerTool(
    'check_sheets',
    {
      title: 'Check my sheets',
      description:
        "Hold your characters' sheets up against the rules the app knows: class levels, counters and how they come back on rests, spell slots, " +
        'cantrip and prepared spell counts, features earned (and any from a level not reached yet), cantrip damage, uses that follow the ' +
        'Proficiency Bonus, numbers typed into text that are out of date, numbers typed over worked-out ones, and entries with no rules text. ' +
        'Each finding says how to fix it. Fix yours with edit_sheet; ask the GM about anything marked for the GM.',
      inputSchema: { character: z.string().max(80).optional().describe('One of your characters (leave out for all of them)') }
    },
    g(async (t, a: { character?: string }, mine) => {
      const list = a.character ? [pick(mine, a.character)] : mine
      return text(describeChecked(await checkSheets(t, list.map((m) => m.sheet))))
    })
  )

  server.registerTool(
    'notebook',
    {
      title: 'My notebooks',
      description:
        'Your memory between sessions: one notebook for each character you play, and one of your own as the player. They are kept with the campaign and are ' +
        'still there after the console restarts. whose: a character\'s name, or "me" for your own notebook (how the player likes the game played, what they have asked of you, ' +
        'how this GM runs things, your plans as a player). action "read" (with no whose: every notebook), "add" (one dated entry) or "rewrite" (replace the whole ' +
        `notebook with text, to tidy it when it grows long; each holds ${NOTEBOOK_MAX} characters). A character's notebook holds only what that character knows, ` +
        'thinks and intends: never write into one what only another of your characters learned. The player can read all of them.',
      inputSchema: {
        action: z.enum(['read', 'add', 'rewrite']),
        whose: z.string().max(80).optional().describe('A character you play, or "me" for your own notebook'),
        text: z.string().max(NOTEBOOK_MAX + 2000).optional().describe('The entry to add, or the whole new text for rewrite')
      }
    },
    g(async (t, a: { action: 'read' | 'add' | 'rewrite'; whose?: string; text?: string }, mine) => {
      const own = ['me', 'mine', 'player', 'myself'].includes((a.whose ?? '').trim().toLowerCase())
      const show = (title: string, body: string): string => `## ${title}\n${body || '(nothing written yet)'}`
      if (a.action === 'read') {
        if (own) return text(show('Your own notebook', await readNotebook(t.dir, OWN_NOTEBOOK)))
        if (a.whose) {
          const m = pick(mine, a.whose)
          return text(show(`${m.name}'s notebook`, await readNotebook(t.dir, m.sheet)))
        }
        const all = [show('Your own notebook', await readNotebook(t.dir, OWN_NOTEBOOK))]
        for (const m of mine) all.push(show(`${m.name}'s notebook`, await readNotebook(t.dir, m.sheet)))
        return text(all.join('\n\n'))
      }
      if (!own && !a.whose && mine.length > 1) return fail(`Say whose notebook: ${mine.map((x) => x.name).join(', ')}, or "me" for your own.`)
      const m = own ? null : pick(mine, a.whose)
      const key = m ? m.sheet : OWN_NOTEBOOK
      const title = m ? `${m.name}'s notebook` : 'your own notebook'
      if (a.action === 'add') {
        const day = t.campaign.current?.day ?? 1
        const now = await addToNotebook(t.dir, key, a.text ?? '', typeof day === 'number' ? day : null)
        return text(`Written in ${title} (${now.length} of ${NOTEBOOK_MAX} characters used).`)
      }
      const now = await writeNotebook(t.dir, key, a.text ?? '')
      return text(now ? `Rewrote ${title} (${now.length} of ${NOTEBOOK_MAX} characters used).` : `Cleared ${title}.`)
    })
  )

  server.registerTool(
    'records',
    {
      title: "The campaign's records",
      description:
        "Read the campaign's records, the same ones the player has on their tabs (everything here is what the party could know; the GM's secrets are never in it). what:\n" +
        '- "journal": the journal pages (quests, notes, people, the session logs the app writes each day). No id: the list of pages. id: read one page ' +
        '(long pages come in parts: part 2, 3...). search: lines that mention some words, across every page.\n' +
        '- "log": the table log, oldest first: narration, speech, moves, rolls. last: how many lines (default 60, up to 300). search: only lines with those words. ' +
        'Older days are in the journal\'s session logs.\n' +
        '- "calendar": today\'s date in the world, what is overdue, due today and coming, feasts, and entries without a date. from/to (campaign day numbers): ' +
        'the entries on those days. closed: also list finished ones.\n' +
        '- "lore": the public lore of the world this campaign is set in. No id: the documents and their sections. search: sections about a place, person, ' +
        'faction, god or event. id: read a section.\n' +
        "Use it to remember names, promises and leads, to check the date, and to know the world as your characters would. A character knows only what they " +
        'were there for or could have learned; the records do not change that.',
      inputSchema: {
        what: z.enum(['journal', 'log', 'calendar', 'lore']),
        id: z.string().max(200).optional().describe('journal: a page id or title; lore: a section id or title'),
        search: z.string().max(200).optional().describe('journal, log or lore: words to look for'),
        part: z.number().int().min(1).max(200).optional().describe('journal: which part of a long page (default 1)'),
        last: z.number().int().min(1).max(300).optional().describe('log: how many lines (default 60)'),
        from: z.number().int().min(-100000).max(1000000).optional().describe('calendar: first campaign day'),
        to: z.number().int().min(-100000).max(1000000).optional().describe('calendar: last campaign day'),
        closed: z.boolean().optional().describe('calendar: include finished entries')
      }
    },
    g(async (t, a: Parameters<typeof playerRecords>[1]) => playerRecords(t, a, deps.world?.() ?? null, (await deps.hidden?.(t)) ?? NOTHING_HIDDEN))
  )

  server.registerTool(
    'bond',
    {
      title: "My characters' bonds",
      description:
        'How each of your characters feels about a person or a faction, and why, in their own voice: one bond per character per person or faction. ' +
        'Bonds are how your characters remember whom they have wronged, who has wronged them, whom they owe and whom they trust; the app shows them to you ' +
        'whenever those people are in play, and the GM sees them too. They are never trimmed like notebooks. Keeping them true is your job: write one when ' +
        "your characters meet someone who matters, and change it when something happens between them (a death, a betrayal, a debt paid). " +
        'action "list" (all your characters\' bonds, or one character\'s), "set" (character, about, text; it replaces the old bond toward the same person), ' +
        `"clear" (character, about). Keep each under ${BOND_MAX} characters. The player can read and change them.`,
      inputSchema: {
        action: z.enum(['list', 'set', 'clear']),
        character: z.string().max(80).optional().describe('One of your characters (not needed when you play one)'),
        about: z.string().max(80).optional().describe('The person or faction, as named at the table'),
        text: z.string().max(BOND_MAX + 100).optional().describe("In the character's voice: what they feel and why")
      }
    },
    g(async (t, a: { action: 'list' | 'set' | 'clear'; character?: string; about?: string; text?: string }, mine) => {
      if (a.action === 'list') {
        const rel = await readRelations(t, (await deps.hidden?.(t)) ?? null)
        const list = a.character ? [pick(mine, a.character)] : mine
        return text(list.map((m) => `${m.name}:\n${bondsText(rel.bonds, m.sheet) || '(no bonds yet)'}`).join('\n\n'))
      }
      const m = pick(mine, a.character)
      if (!a.about) return fail('Say whom the bond is about.')
      if (a.action === 'set' && !a.text?.trim()) return fail('Write the bond: what they feel and why.')
      const b = await setBond(t, m.sheet, a.about, a.action === 'clear' ? '' : (a.text ?? ''))
      return text(b ? `${m.name}'s bond toward ${b.about}: ${b.text}` : `Cleared ${m.name}'s bond toward ${a.about}.`)
    })
  )

  server.registerTool(
    'record',
    {
      title: 'The party record',
      description:
        'What has happened between the party and other people: who they killed, downed, captured, robbed, betrayed, insulted or fought, and whom they spared, ' +
        'freed, helped, promised or owe. The app writes a line by itself when the table shows a named person Dead or Unconscious; the GM adds others. Only what ' +
        'the party could know is here. action "list" (with about: only what touches one person or faction), "add" (something your characters did that the log ' +
        `cannot show: kind (${RECORD_KINDS.join(', ')}), text (one line, under ${RECORD_TEXT_MAX} characters), whom and/or factions, by (which of your characters)), ` +
        '"strike" (id: take back a line you added that was wrong; for the app\'s or the GM\'s lines, ask the GM (Out of character)).',
      inputSchema: {
        action: z.enum(['list', 'add', 'strike']),
        about: z.string().max(80).optional(),
        kind: z.enum(RECORD_KINDS).optional(),
        text: z.string().max(RECORD_TEXT_MAX + 100).optional(),
        whom: z.array(z.string().max(80)).max(12).optional(),
        factions: z.array(z.string().max(80)).max(6).optional(),
        by: z.array(z.string().max(80)).max(8).optional(),
        id: z.string().max(40).optional()
      }
    },
    g(async (t, a: { action: 'list' | 'add' | 'strike'; about?: string; kind?: RecordKind; text?: string; whom?: string[]; factions?: string[]; by?: string[]; id?: string }, mine) => {
      const hidden = (await deps.hidden?.(t)) ?? NOTHING_HIDDEN
      if (a.action === 'list') {
        const rel = await readRelations(t, hidden)
        const visible = rel.record.filter((e) => !e.struck && !(e.seq !== undefined && hidden.seq(e.seq)))
        const entries = a.about ? recordAbout(visible, { name: a.about, faction: a.about }) : visible
        return text(`The record${a.about ? ` touching ${a.about}` : ''}:\n${listRecord(entries)}`)
      }
      if (a.action === 'add') {
        if (!a.kind || !a.text) return fail('Give kind and text (and whom and/or factions).')
        const by = (a.by ?? []).map((b) => mine.find((m) => sameName(m.name, b) || sameName(m.sheet, b))?.name ?? null)
        if (by.some((b) => b === null)) return fail(`by names only your own characters: ${mine.map((m) => m.name).join(', ')}. What others did is the GM's to record.`)
        const e = await addRecord(t, { kind: a.kind, text: a.text, whom: a.whom, factions: a.factions, by: by as string[] }, 'player')
        return text(`On the record [${e.id}]: ${recordLine(e)}`)
      }
      if (!a.id) return fail('Give the id of the line (list shows them).')
      const e = await strikeRecord(t, a.id, true, (x) => x.source === 'player')
      return text(`Struck: ${recordLine(e)}`)
    })
  )

  server.registerTool(
    'buy',
    {
      title: 'Buy from the shop',
      description:
        "Buy from the shop on the scene card on show, for one of your characters, with that character's own coin. look lists the wares with their ids, " +
        'prices and stock. The coin comes off the sheet and the goods go onto it (inventory, or ammunition), and the GM and the player see the purchase. ' +
        'Haggling, special orders and anything not on the list go through the GM in play.',
      inputSchema: {
        character: z.string().max(80).optional().describe('Which of your characters pays and receives (not needed when you play one)'),
        ware: z.string().min(1).max(80).describe('The ware id from look, or its name'),
        count: z.number().int().min(1).max(1000).optional().describe('How many purchases (default 1)')
      }
    },
    g(async (t, a: { character?: string; ware: string; count?: number }, mine) => {
      const m = pick(mine, a.character)
      const card = t.view().places.card
      if (!card?.shop) return fail('There is no shop on the table right now.')
      const want = a.ware.trim().toLowerCase()
      const w = card.shop.wares.find((x) => x.id.toLowerCase() === want) ?? card.shop.wares.find((x) => x.name.toLowerCase() === want)
      if (!w) return fail(`"${a.ware}" is not for sale here. For sale: ${card.shop.wares.map((x) => `${x.name} (id ${x.id})`).join(', ') || 'nothing'}.`)
      const r = await playerBuy(t, card.id, w.id, a.count ?? 1, { sheet: m.sheet, name: `${m.name} (AI player)` })
      return text(r.text)
    })
  )

  server.registerTool(
    'roll',
    {
      title: 'Roll my dice',
      description:
        'Roll dice for one of your characters, in the open on the table (the dice are thrown for real and the player and the GM see the result): ' +
        'formula like "1d20+5", "2d6+3" or "2d20kh1+4" (advantage), and what the roll is for. Roll only when the GM asks or the rules call for it.',
      inputSchema: {
        character: z.string().max(80).optional().describe('Which of your characters (not needed when you play one)'),
        formula: z.string().min(1).max(100),
        reason: z.string().min(1).max(60).describe('What the roll is for, e.g. "Stealth" or "longsword attack"')
      }
    },
    g(async (t, a: { character?: string; formula: string; reason: string }, mine) => {
      const m = pick(mine, a.character)
      const [r] = await t.roll([{ formula: a.formula, reason: `${m.name}, ${a.reason}`.slice(0, 80) }], 'player', false, { as: `${m.name} (AI player)` })
      return text(`${m.name} rolled ${r.formula} for ${a.reason}: ${r.breakdown}`)
    })
  )
}
