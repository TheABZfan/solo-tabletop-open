/** Journal tabs and NPC cards: shared types and plain-text helpers (no Node, no DOM). */

export const NOTE_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/

export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'page'
  )
}

/** A journal tab as the window sees it. */
export interface JournalTab {
  id: string
  title: string
  group: string
  order: number
  pinned: boolean
  body: string
  /** Changes whenever the file changes; used for the "this page changed" check. */
  version: string
  /** Written by the app from the table log (the player can still add notes). */
  sessionLog?: boolean
}

export const ATTITUDES = ['friendly', 'neutral', 'hostile'] as const
export const NPC_STATUSES = ['alive', 'dead', 'missing'] as const
export type Attitude = (typeof ATTITUDES)[number]
export type NpcStatus = (typeof NPC_STATUSES)[number]

/** An NPC card. Cards with revealed false never reach the window. */
export interface NpcCard {
  id: string
  name: string
  portrait?: string
  tags: string[]
  faction?: string
  location?: string
  attitude?: Attitude
  status?: NpcStatus
  revealed: boolean
  /** The campaign day the player first saw this card (cards from before this was kept have none). */
  met?: number
  /** Other names the card answers to (front matter `aliases`), for the GM's fact hints. */
  aliases?: string[]
  /** The card's text, without its Notes section. */
  body: string
  /** Short notes from the GM and the player (the card's Notes tab). */
  notes: NpcNote[]
  version: string
}

/** One short note on an NPC card. */
export interface NpcNote {
  by: 'gm' | 'player'
  text: string
}

/** A change to the short notes on an NPC card. Notes are found by position and checked by text. */
export type NpcNoteEdit =
  | { action: 'add'; text: string }
  | { action: 'edit'; index: number; text: string; was?: string }
  | { action: 'delete'; index: number; was?: string }

export interface NotesState {
  journal: JournalTab[]
  /** Revealed cards only. */
  npcs: NpcCard[]
  problems: string[]
  /** The sprite each revealed card shows, by card id (none when it has a portrait). */
  faces?: Record<string, import('./tokenArt').ArtRecipe>
  /** Cards of the party's companions. */
  companions?: string[]
}

export type NotesResult = { ok: true; version: string } | { ok: false; error: string; conflict?: { body: string; version: string } }

export const PLAYER_NOTES_HEADING = 'Player notes'
/** The section of an NPC card that holds the short notes both sides edit. */
export const NPC_NOTES_HEADING = 'Notes'
export const NPC_NOTE_MAX = 300

const NOTE_LINE_RE = /^\s*[-*+]\s+(?:\*\*([^*]{1,40}):\*\*\s*)?(.*)$/

/** The notes on a card: its "Notes" section, plus the older "Player notes" section (as the player's). */
export function parseNpcNotes(body: string): NpcNote[] {
  const out: NpcNote[] = []
  const read = (text: string, fallback: NpcNote['by']): void => {
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim()
      if (!line || /^_\(none yet\)_$/.test(line)) continue
      const m = NOTE_LINE_RE.exec(line)
      if (m) {
        const who = (m[1] ?? '').trim().toLowerCase()
        const by: NpcNote['by'] = who === 'gm' ? 'gm' : who ? 'player' : fallback
        if (m[2].trim()) out.push({ by, text: m[2].trim() })
      } else out.push({ by: fallback, text: line })
    }
  }
  read(getSection(body, NPC_NOTES_HEADING), 'gm')
  read(getSection(body, PLAYER_NOTES_HEADING), 'player')
  return out
}

/** Remove one section (heading and text) from a body. */
export function removeSection(body: string, heading: string): string {
  const want = heading.toLowerCase()
  const lines = body.split(/\r?\n/)
  const start = lines.findIndex((l) => headingOf(l)?.text.toLowerCase() === want)
  if (start < 0) return body
  const lv = headingOf(lines[start])!.level
  let end = start + 1
  while (end < lines.length) {
    const h = headingOf(lines[end])
    if (h && h.level <= lv) break
    end++
  }
  return [...lines.slice(0, start), ...lines.slice(end)].join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n'
}

/** The card text without the notes sections. */
export function cardBodyWithoutNotes(body: string): string {
  return removeSection(removeSection(body, NPC_NOTES_HEADING), PLAYER_NOTES_HEADING)
}

/** Write the notes into the card's Notes section (and drop the older Player notes section). */
export function setNpcNotes(body: string, notes: NpcNote[], playerName: string): string {
  const base = removeSection(body, PLAYER_NOTES_HEADING)
  const lines = notes.map((n) => `- **${n.by === 'gm' ? 'GM' : playerName}:** ${n.text.replace(/\s+/g, ' ').trim()}`)
  return replaceSection(base, `## ${NPC_NOTES_HEADING}`, lines.length ? lines.join('\n') : '_(none yet)_')
}

const TASK_RE = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\]\s?)(.*)$/

export interface TaskLine {
  line: number
  checked: boolean
  text: string
}

/** Checkbox items ("- [ ] Do it") in a Markdown body, by line number (0-based). */
export function taskLines(body: string): TaskLine[] {
  const out: TaskLine[] = []
  let fence = false
  body.split(/\r?\n/).forEach((l, i) => {
    if (/^\s*(```|~~~)/.test(l)) fence = !fence
    if (fence) return
    const m = TASK_RE.exec(l)
    if (m) out.push({ line: i, checked: m[2] !== ' ', text: m[4].trim() })
  })
  return out
}

/** Tick or untick the checkbox on one line. Throws if that line is not a checkbox. */
export function setTask(body: string, line: number, checked: boolean): { body: string; text: string } {
  const nl = body.includes('\r\n') ? '\r\n' : '\n'
  const lines = body.split(/\r?\n/)
  const m = TASK_RE.exec(lines[line] ?? '')
  if (!m) throw new Error('That line is not a checkbox any more.')
  lines[line] = `${m[1]}${checked ? 'x' : ' '}${m[3]}${m[4]}`
  return { body: lines.join(nl), text: m[4].trim() }
}

function headingOf(line: string): { level: number; text: string } | null {
  const m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line)
  return m ? { level: m[1].length, text: m[2] } : null
}

/**
 * Replace the text under a heading (up to the next heading of the same or a higher level).
 * If the heading isn't there, the section is added at the end.
 */
export function replaceSection(body: string, heading: string, content: string): string {
  const want = heading.replace(/^#+\s*/, '').trim().toLowerCase()
  const level = /^(#+)/.exec(heading.trim())?.[1].length ?? 2
  const lines = body.replace(/\s+$/, '').split(/\r?\n/)
  const start = lines.findIndex((l) => headingOf(l)?.text.toLowerCase() === want)
  const block = content.replace(/\s+$/, '')
  if (start < 0) {
    const title = heading.trim().startsWith('#') ? heading.trim() : `${'#'.repeat(level)} ${heading.trim()}`
    return `${lines.join('\n')}${lines.join('').trim() ? '\n\n' : ''}${title}\n\n${block}\n`
  }
  const lv = headingOf(lines[start])!.level
  let end = start + 1
  while (end < lines.length) {
    const h = headingOf(lines[end])
    if (h && h.level <= lv) break
    end++
  }
  const after = lines.slice(end)
  return [...lines.slice(0, start + 1), '', block, ...(after.length ? ['', ...after] : [])].join('\n') + '\n'
}

/** The text under a heading, or '' if there is none. */
export function getSection(body: string, heading: string): string {
  const want = heading.toLowerCase()
  const lines = body.split(/\r?\n/)
  const start = lines.findIndex((l) => headingOf(l)?.text.toLowerCase() === want)
  if (start < 0) return ''
  const lv = headingOf(lines[start])!.level
  let end = start + 1
  while (end < lines.length) {
    const h = headingOf(lines[end])
    if (h && h.level <= lv) break
    end++
  }
  return lines.slice(start + 1, end).join('\n').trim()
}

function shorten(s: string, n = 60): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s
}

/** A one-line description of what changed between two versions of a page, for the GM. */
export function summariseEdit(before: string, after: string): string {
  const parts: string[] = []
  const a = taskLines(before)
  const b = taskLines(after)
  const ticked: string[] = []
  const unticked: string[] = []
  for (const t of b) {
    const was = a.find((x) => x.text === t.text)
    if (was && was.checked !== t.checked) (t.checked ? ticked : unticked).push(t.text)
  }
  if (ticked.length) parts.push(`ticked ${ticked.map((t) => `"${shorten(t)}"`).join(', ')}`)
  if (unticked.length) parts.push(`unticked ${unticked.map((t) => `"${shorten(t)}"`).join(', ')}`)
  // Count changed lines, ignoring the checkbox changes already described.
  const norm = (s: string): string[] =>
    s
      .split(/\r?\n/)
      .map((l) => l.replace(TASK_RE, (_m, p1, _x, p3, p4) => `${p1} ${p3}${p4}`).trimEnd())
      .filter((l) => l.trim())
  const left = norm(before)
  const right = norm(after)
  const counts = new Map<string, number>()
  for (const l of left) counts.set(l, (counts.get(l) ?? 0) + 1)
  const added: string[] = []
  for (const l of right) {
    const n = counts.get(l) ?? 0
    if (n > 0) counts.set(l, n - 1)
    else added.push(l)
  }
  const removed = [...counts.values()].reduce((s, n) => s + n, 0)
  if (added.length === 1 && removed === 0) parts.push(`added "${shorten(added[0].replace(/^\s*[-*+]\s+/, ''), 120)}"`)
  else if (added.length) parts.push(`added ${added.length} line${added.length === 1 ? '' : 's'}`)
  if (removed) parts.push(`removed ${removed} line${removed === 1 ? '' : 's'}`)
  return parts.length ? parts.join('; ') : 'no visible change'
}

/** The first paragraph of a card, as plain text, for the pop-up on the map. */
export function cardSummary(body: string, max = 220): string {
  const withoutNotes = cardBodyWithoutNotes(body)
  const para = withoutNotes
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .find((p) => p && !/^(#|\||```|>|[-*+]\s|!\[)/.test(p))
  if (!para) return ''
  const text = para
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, a, b) => b ?? a)
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return text.length > max ? `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : text
}

/** Initials for a name, used when a card has no portrait. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

/** A path inside the campaign that the window may load as an image. */
export function isSafeAssetPath(rel: string): boolean {
  if (!rel || rel.length > 300) return false
  if (/^[a-z][a-z0-9+.-]*:/i.test(rel) || rel.startsWith('/') || rel.startsWith('\\')) return false
  const parts = rel.replace(/\\/g, '/').split('/')
  if (parts.some((p) => p === '..' || p === '' || p === '.')) return false
  if (parts[0].toLowerCase() === 'gm-secrets') return false
  return /\.(png|jpe?g|gif|webp|svg)$/i.test(rel)
}
