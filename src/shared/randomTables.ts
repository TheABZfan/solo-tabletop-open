import { parseFormula, DiceError, type ParsedFormula } from './dice'
import { seasonOfWords } from './folk'

/**
 * Random tables and the yes/no oracle. Tables are Markdown: a heading, a few "key: value" lines, then a pipe table
 * whose first column is the roll (1-6, 7, 91-00) and whose second column is the result.
 *
 *   ## Weather: Marrowen highlands
 *   die: d20
 *   reveal: full
 *
 *   | d20  | Weather |
 *   |------|---------|
 *   | 1-6  | Clear and cool. |
 *   | 7-20 | Rain. Roll on [[Storm troubles]]. (GM: the river floods tonight) |
 *
 * A table whose odds change with the season has the result first and a roll column per season ("—": never):
 *
 *   | Weather | Spring | Summer | Autumn | Winter |
 *   | Clear.  | 01-20  | 01-40  | 01-15  | 01-10  |
 *
 * Inside a result, "2d4" style dice (with a count) are thrown too, and [[Other table]] rolls on another table.
 * "(GM: …)" is a note only the GM sees. Pure functions: the main process does the throwing.
 */

export type Reveal = 'full' | 'roll' | 'secret'
export const REVEALS: readonly Reveal[] = ['full', 'roll', 'secret']

export type TableSource = 'app' | 'world' | 'campaign'

export interface TableRow {
  lo: number
  hi: number
  /** What the player may see (GM notes taken out). */
  text: string
  /** "(GM: …)" notes, for the GM only. */
  gm?: string
}

/** The odds of a table that changes with the season: every result with its roll in each season (null: never). */
export interface SeasonOdds {
  /** As the header has them: "Spring", "Summer"… */
  names: string[]
  rows: { text: string; gm?: string; rolls: ({ lo: number; hi: number } | null)[] }[]
}

export interface RandomTable {
  /** Unique within its source: a slug of the title. */
  id: string
  title: string
  /** The file's own top heading, if any (a group name for lists). */
  group: string
  die: string
  reveal: Reveal
  tags: string[]
  /** Lines of text between the heading and the table (shown with it). */
  note: string
  /** With seasons: the rows of the first one, until inSeason picks another. */
  rows: TableRow[]
  seasons?: SeasonOdds
  source: TableSource
  /** Path of the file inside its folder, forward slashes. */
  file: string
  /** In a "GM only" file or folder: the GM may roll on it (always in secret); the window never sees it. */
  secret: boolean
  /** What is wrong with it (gaps, overlaps, unreadable lines). A table with problems can still be rolled. */
  problems: string[]
}

/** A table as the window sees it (never a secret one, never GM notes). */
export interface TableInfo {
  id: string
  title: string
  group: string
  die: string
  reveal: Reveal
  tags: string[]
  source: TableSource
}

export interface TableView extends TableInfo {
  note: string
  rows: { lo: number; hi: number; text: string }[]
  /** Every result with its roll in each season (null: it can't come up then), and which season it is now. */
  seasons?: { names: string[]; now: string | null; rows: { text: string; rolls: ({ lo: number; hi: number } | null)[] }[] }
}

const SECRET_PART = /^gm[\s_-]*only\b/i

/** A file or folder whose name starts with "GM only" is secret (as for world lore). */
export function isSecretTablePath(rel: string): boolean {
  return rel
    .replace(/\\/g, '/')
    .split('/')
    .some((p) => SECRET_PART.test(p))
}

/** Files under a folder named "Tables" (any level) are random tables, not lore. */
export function isTablesPath(rel: string): boolean {
  const parts = rel.replace(/\\/g, '/').split('/')
  return parts.slice(0, -1).some((p) => p.toLowerCase() === 'tables')
}

export function tableSlug(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 70)
      .replace(/-+$/, '') || 'table'
  )
}

/** Lowest and highest total a formula can roll. */
export function formulaRange(f: ParsedFormula): { min: number; max: number } {
  let min = 0
  let max = 0
  for (const t of f.terms) {
    if (t.type === 'const') {
      min += t.sign * t.value
      max += t.sign * t.value
      continue
    }
    let n = t.count
    if (t.keep) n = t.keep.kind.startsWith('k') ? t.keep.n : t.count - t.keep.n
    const lo = n
    const hi = n * t.sides
    if (t.sign > 0) {
      min += lo
      max += hi
    } else {
      min -= hi
      max -= lo
    }
  }
  return { min, max }
}

const DICE_HEAD = /^\s*(\d*d(?:\d+|%))\s*$/i

/** "1-6", "7", "91–00", "00", "11+" (up to the top), "-1" is not a range. Returns null if it isn't one. */
export function parseRange(cell: string, top: number): { lo: number; hi: number } | null {
  const s = cell.replace(/\*\*/g, '').trim()
  const num = (x: string): number => (x === '00' ? 100 : Number(x))
  let m = /^(\d{1,3})\s*(?:-|–|—|to)\s*(\d{1,3})$/i.exec(s)
  if (m) {
    const lo = num(m[1])
    let hi = num(m[2])
    // "91-00" on a d100
    if (m[2] === '00') hi = 100
    return lo <= hi ? { lo, hi } : null
  }
  m = /^(\d{1,3})\s*\+$/.exec(s)
  if (m) return { lo: num(m[1]), hi: Math.max(num(m[1]), top) }
  m = /^(\d{1,3})$/.exec(s)
  if (m) return { lo: num(m[1]), hi: num(m[1]) }
  return null
}

function splitRow(line: string): string[] | null {
  const t = line.trim()
  if (!t.startsWith('|')) return null
  // Cells split on | not preceded by a backslash.
  const cells = t
    .replace(/^\|/, '')
    .replace(/\|\s*$/, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, '|'))
  return cells
}

const isRule = (cells: string[]): boolean => cells.every((c) => /^:?-+:?$/.test(c.replace(/\s/g, '')) || c === '')

/** Take "(GM: …)" notes out of a result. */
export function splitGmNotes(text: string): { text: string; gm?: string } {
  const notes: string[] = []
  const out = text.replace(/\s*\(\s*GM\s*:\s*([^)]*)\)/gi, (_m, n: string) => {
    notes.push(n.trim())
    return ''
  })
  return { text: out.trim(), gm: notes.length ? notes.join(' ') : undefined }
}

interface Block {
  title: string
  level: number
  lineNo: number
  settings: Record<string, string>
  note: string[]
  table: { cells: string[]; lineNo: number }[]
}

/**
 * Read every table in one Markdown file. Each table belongs to the nearest heading above it; the file's top
 * heading (if it has no table of its own) is the group name.
 */
export function parseTablesFile(md: string, opts: { file: string; source: TableSource; secret?: boolean }): RandomTable[] {
  const lines = md.replace(/^﻿/, '').split(/\r?\n/)
  const blocks: Block[] = []
  let group = ''
  let cur: Block | null = null
  let tableDone = false
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const h = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line)
    if (h) {
      cur = { title: h[2].replace(/\*\*/g, '').trim(), level: h[1].length, lineNo: i + 1, settings: {}, note: [], table: [] }
      blocks.push(cur)
      tableDone = false
      continue
    }
    if (!cur) continue
    const cells = splitRow(line)
    if (cells) {
      if (tableDone) continue
      cur.table.push({ cells, lineNo: i + 1 })
      continue
    }
    if (cur.table.length) {
      // A table ends at the first line that isn't a row; anything after it is ignored until the next heading.
      if (line.trim()) tableDone = true
      continue
    }
    const kv = /^\s*(die|dice|reveal|tags?)\s*:\s*(.+?)\s*$/i.exec(line)
    if (kv) cur.settings[kv[1].toLowerCase().replace(/^dice$/, 'die').replace(/^tag$/, 'tags')] = kv[2]
    else if (line.trim()) cur.note.push(line.trim())
  }
  const first = blocks[0]
  if (first && first.table.length === 0 && first.level === 1) group = first.title
  if (!group) group = opts.file.replace(/^.*\//, '').replace(/\.(md|markdown|txt)$/i, '')

  const out: RandomTable[] = []
  for (const b of blocks) {
    if (!b.table.length) continue
    out.push(buildTable(b, group, opts))
  }
  return out
}

function buildTable(b: Block, group: string, opts: { file: string; source: TableSource; secret?: boolean }): RandomTable {
  const problems: string[] = []
  const rowsIn = b.table.filter((r) => !isRule(r.cells))
  let header: string[] | null = null
  // The first row is a header unless its first cell is already a range.
  if (rowsIn.length && !parseRange(rowsIn[0].cells[0] ?? '', 100)) header = rowsIn.shift()!.cells
  let die = b.settings.die?.trim()
  if (!die && header && DICE_HEAD.test(header[0])) die = header[0].trim()
  let parsed: ParsedFormula | null = null
  if (die) {
    try {
      parsed = parseFormula(die.replace(/^d100$/i, 'd%'))
    } catch (err) {
      problems.push(`line ${b.lineNo}: can't read the die "${die}" (${(err as DiceError).message})`)
    }
  }
  const rows: TableRow[] = []
  const topGuess = parsed ? formulaRange(parsed).max : 100
  const seasonNames = header && header.length > 2 && header.slice(1).every((c) => seasonOfWords(c)) ? header.slice(1) : null
  if (seasonNames) return seasonTable(b, group, opts, rowsIn, seasonNames, die, parsed, problems)
  for (const r of rowsIn) {
    const range = parseRange(r.cells[0] ?? '', topGuess)
    if (!range) {
      problems.push(`line ${r.lineNo}: "${r.cells[0]}" is not a roll like 1-6 or 7`)
      continue
    }
    const raw = r.cells.slice(1).filter((c) => c !== '').join(' — ')
    if (!raw) {
      problems.push(`line ${r.lineNo}: ${r.cells[0]} has no result`)
      continue
    }
    const { text, gm } = splitGmNotes(raw)
    rows.push({ ...range, text, gm })
  }
  rows.sort((a, b2) => a.lo - b2.lo)
  if (!parsed && rows.length) {
    // No die given: guess it from the highest number.
    const top = Math.max(...rows.map((r) => r.hi))
    const lo = Math.min(...rows.map((r) => r.lo))
    const sides = [4, 6, 8, 10, 12, 20, 100].find((s) => s === top)
    if (sides && lo === 1) {
      die = sides === 100 ? 'd%' : `d${sides}`
      parsed = parseFormula(die)
    } else {
      problems.push(`line ${b.lineNo}: say which die to roll, e.g. "die: 2d6"`)
    }
  }
  if (!rows.length) problems.push(`line ${b.lineNo}: the table has no rows`)
  if (parsed && rows.length) problems.push(...coverage(rows, parsed))
  return finishTable(b, group, opts, { rows, die, parsed, problems })
}

/** Gaps, overlaps and rows past what the die can roll. */
function coverage(rows: TableRow[], parsed: ParsedFormula): string[] {
  const problems: string[] = []
  const { min, max } = formulaRange(parsed)
  let next = min
  for (const r of rows) {
    if (r.lo > next) problems.push(r.lo - 1 === next ? `nothing on ${next}` : `nothing on ${next}-${r.lo - 1}`)
    else if (r.lo < next) problems.push(`${r.lo === r.hi ? r.lo : `${r.lo}-${r.hi}`} overlaps the row before it`)
    next = Math.max(next, r.hi + 1)
  }
  if (next <= max) problems.push(next === max ? `nothing on ${max}` : `nothing on ${next}-${max}`)
  if (rows[rows.length - 1].hi > max) problems.push(`rows go past ${max}, the most ${parsed.text} can roll`)
  return problems
}

/** A table with the result first and a roll column per season. */
function seasonTable(
  b: Block,
  group: string,
  opts: { file: string; source: TableSource; secret?: boolean },
  rowsIn: { cells: string[]; lineNo: number }[],
  names: string[],
  die: string | undefined,
  parsed: ParsedFormula | null,
  problems: string[]
): RandomTable {
  if (!die) {
    die = 'd%'
    parsed = parseFormula(die)
  }
  const top = parsed ? formulaRange(parsed).max : 100
  const seasons: SeasonOdds = { names, rows: [] }
  for (const r of rowsIn) {
    const { text, gm } = splitGmNotes(r.cells[0] ?? '')
    if (!text) {
      problems.push(`line ${r.lineNo}: this row has no result`)
      continue
    }
    const rolls = names.map((name, i) => {
      const cell = (r.cells[i + 1] ?? '').trim()
      if (/^[-–—]*$/.test(cell)) return null
      const range = parseRange(cell, top)
      if (!range) problems.push(`line ${r.lineNo}: "${cell}" (${name}) is not a roll like 1-6 or 7`)
      return range
    })
    seasons.rows.push({ text, gm, rolls })
  }
  names.forEach((name, i) => {
    const rows = seasonRows(seasons, i)
    if (!rows.length) problems.push(`line ${b.lineNo}: ${name} has no rows`)
    else if (parsed) problems.push(...coverage(rows, parsed).map((p) => `${name}: ${p}`))
  })
  return { ...finishTable(b, group, opts, { rows: seasonRows(seasons, 0), die, parsed, problems }), seasons }
}

function finishTable(
  b: Block,
  group: string,
  opts: { file: string; source: TableSource; secret?: boolean },
  t: { rows: TableRow[]; die: string | undefined; parsed: ParsedFormula | null; problems: string[] }
): RandomTable {
  const { rows, die, parsed, problems } = t
  const revealRaw = (b.settings.reveal ?? '').toLowerCase().trim()
  let reveal: Reveal = 'full'
  if (revealRaw) {
    if ((REVEALS as readonly string[]).includes(revealRaw)) reveal = revealRaw as Reveal
    else problems.push(`line ${b.lineNo}: reveal must be full, roll or secret`)
  }
  const secret = !!opts.secret
  return {
    id: tableSlug(b.title),
    title: b.title,
    group,
    die: parsed ? parsed.text.replace(/^1d%$/, 'd%') : die || 'd20',
    reveal: secret ? 'secret' : reveal,
    tags: (b.settings.tags ?? '')
      .split(/[,;]/)
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean),
    note: b.note.join('\n'),
    rows,
    source: opts.source,
    file: opts.file,
    secret,
    problems: problems.map((p) => (p.startsWith('line ') ? p : `${b.title}: ${p}`))
  }
}

/** The season column that fits a season's name ("winter", "Deepwinter"), or -1. */
function seasonColumn(s: SeasonOdds, season: string | undefined): number {
  const want = season ? seasonOfWords(season) : undefined
  return want ? s.names.findIndex((n) => seasonOfWords(n) === want) : -1
}

function seasonRows(s: SeasonOdds, column: number): TableRow[] {
  return s.rows.flatMap((r) => (r.rolls[column] ? [{ ...r.rolls[column]!, text: r.text, gm: r.gm }] : [])).sort((a, b) => a.lo - b.lo)
}

/** The table with the odds of one season, named after it. A table without seasons stays as it is; null: no such season. */
export function inSeason(t: RandomTable, season: string | undefined): RandomTable | null {
  if (!t.seasons) return t
  const i = seasonColumn(t.seasons, season)
  return i < 0 ? null : { ...t, title: `${t.title} (${t.seasons.names[i].toLowerCase()})`, rows: seasonRows(t.seasons, i), seasons: undefined }
}

export function findRow(t: RandomTable, total: number): TableRow | null {
  const rows = t.rows
  if (!rows.length) return null
  const hit = rows.find((r) => total >= r.lo && total <= r.hi)
  if (hit) return hit
  // Past either end (a modifier): the nearest end.
  if (total < rows[0].lo) return rows[0]
  if (total > rows[rows.length - 1].hi) return rows[rows.length - 1]
  // A gap: the row just below.
  return [...rows].reverse().find((r) => r.lo <= total) ?? rows[0]
}

/** "2d4", "1d6+2", "3d8-1" inside a result (a count is needed, so "roll a d20" is left alone). */
export const INLINE_DICE = /\b(\d{1,2}d(?:4|6|8|10|12|20|100|%)(?:\s*[+-]\s*\d{1,3})?)\b/gi
export const LINK = /\[\[([^\]|]{1,100})(?:\|[^\]]*)?\]\]/g

export function inlineDice(text: string): string[] {
  return [...text.matchAll(INLINE_DICE)].map((m) => m[1].replace(/\s+/g, ''))
}

export function tableLinks(text: string): string[] {
  return [...text.matchAll(LINK)].map((m) => m[1].trim())
}

/** The more secret of two reveal levels. */
export function stricter(a: Reveal, b: Reveal): Reveal {
  const rank = { full: 0, roll: 1, secret: 2 } as const
  return rank[a] >= rank[b] ? a : b
}

export function tableInfo(t: RandomTable): TableInfo {
  return { id: t.id, title: t.title, group: t.group, die: t.die, reveal: t.reveal, tags: t.tags, source: t.source }
}

/** season: the season it is now (its column is marked). */
export function tableView(t: RandomTable, season?: string): TableView {
  const view: TableView = { ...tableInfo(t), note: t.note, rows: t.rows.map((r) => ({ lo: r.lo, hi: r.hi, text: r.text })) }
  if (t.seasons)
    view.seasons = {
      names: t.seasons.names,
      now: t.seasons.names[seasonColumn(t.seasons, season)] ?? null,
      rows: t.seasons.rows.map((r) => ({ text: r.text, rolls: r.rolls }))
    }
  return view
}

/** The table as text for the GM (with GM notes). */
export function tableText(t: RandomTable): string {
  const head = `${t.title} [${t.id}] · ${t.die} · reveal ${t.reveal}${t.secret ? ' · GM ONLY' : ''} · from ${t.source} (${t.file})`
  const span = (r: { lo: number; hi: number }): string => (r.lo === r.hi ? String(r.lo) : `${r.lo}-${r.hi}`)
  const note = (r: { gm?: string }): string => (r.gm ? ` (GM: ${r.gm})` : '')
  const rows = t.seasons
    ? [`Rolls by season: ${t.seasons.names.join(' / ')}`, ...t.seasons.rows.map((r) => `${r.rolls.map((x) => (x ? span(x) : '—')).join(' / ')}: ${r.text}${note(r)}`)]
    : t.rows.map((r) => `${span(r)}: ${r.text}${note(r)}`)
  const probs = t.problems.length ? `\nProblems: ${t.problems.join('; ')}` : ''
  return `${head}${t.note ? `\n${t.note}` : ''}\n${rows.join('\n')}${probs}`
}

// ------------------------------------------------------------------ the oracle

export type Likelihood = 'certain' | 'likely' | 'even' | 'unlikely' | 'impossible'
export const LIKELIHOODS: readonly Likelihood[] = ['certain', 'likely', 'even', 'unlikely', 'impossible']

export const LIKELIHOOD_LABEL: Record<Likelihood, string> = {
  certain: 'Almost certain',
  likely: 'Likely',
  even: 'Even odds',
  unlikely: 'Unlikely',
  impossible: 'Almost impossible'
}

/** A d100 at or under this is a yes. */
export const YES_ON: Record<Likelihood, number> = { certain: 90, likely: 70, even: 50, unlikely: 30, impossible: 10 }

export type OracleAnswer = 'Yes, and…' | 'Yes' | 'Yes, but…' | 'No, but…' | 'No' | 'No, and…'

export interface OracleResult {
  roll: number
  yesOn: number
  answer: OracleAnswer
  yes: boolean
  /** Doubles (11, 22 … 99, 100): something unexpected happens too. */
  twist: boolean
}

/**
 * Read a d100 for the oracle. Lowest fifth of the yes range: "Yes, and"; top fifth of the no range: "No, and";
 * within 5 of the line: "but". Doubles add a twist.
 */
export function oracleAnswer(roll: number, likelihood: Likelihood): OracleResult {
  const T = YES_ON[likelihood]
  const yes = roll <= T
  let answer: OracleAnswer
  if (yes) {
    if (roll <= Math.ceil(T / 5)) answer = 'Yes, and…'
    else if (roll > T - 5) answer = 'Yes, but…'
    else answer = 'Yes'
  } else {
    if (roll > 100 - Math.floor((100 - T) / 5)) answer = 'No, and…'
    else if (roll <= T + 5) answer = 'No, but…'
    else answer = 'No'
  }
  const twist = roll === 100 || (roll >= 11 && roll % 11 === 0)
  return { roll, yesOn: T, answer, yes, twist }
}

export const ORACLE_MEANING: Record<OracleAnswer, string> = {
  'Yes, and…': 'yes, and something more in the same direction',
  Yes: 'yes',
  'Yes, but…': 'yes, but with a cost or a catch',
  'No, but…': 'no, but something softens it',
  No: 'no',
  'No, and…': 'no, and something makes it worse'
}

/** The table the oracle rolls a twist on: the world's own if it has one. */
export const TWIST_TABLE = 'oracle-twists'
