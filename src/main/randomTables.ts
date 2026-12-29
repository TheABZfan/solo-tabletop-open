import { promises as fs } from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { readText, atomicWriteText } from './fileStore'
import { appendJsonl } from './eventLog'
import { TableError } from './jsonStore'
import type { Table } from './table'
import type { RollRecord } from '../shared/ipc'
import {
  LIKELIHOODS,
  LIKELIHOOD_LABEL,
  ORACLE_MEANING,
  TWIST_TABLE,
  findRow,
  inSeason,
  inlineDice,
  isSecretTablePath,
  isTablesPath,
  oracleAnswer,
  parseTablesFile,
  stricter,
  tableLinks,
  tableSlug,
  LINK,
  INLINE_DICE,
  type Likelihood,
  type OracleResult,
  type RandomTable,
  type Reveal,
  type TableRow,
  type TableSource
} from '../shared/randomTables'

/**
 * Random tables from three places (the campaign's own, the world's, the app's) and rolling on them with the
 * physics dice, one throw at a time through the stage (GM) or straight away (the player). Also the yes/no oracle.
 */

const TABLE_EXTS = new Set(['.md', '.markdown', '.txt'])
const MAX_FILES = 300
const MAX_BYTES = 2 * 1024 * 1024
const MAX_DEPTH = 3

interface FileEntry {
  mtimeMs: number
  size: number
  tables: RandomTable[]
}

interface Folder {
  source: TableSource
  dir: string
  /** Only files under a "Tables" folder (the world folder holds lore too). */
  tablesOnly: boolean
}

async function walk(root: string, tablesOnly: boolean): Promise<{ rel: string; full: string; mtimeMs: number; size: number }[]> {
  const out: { rel: string; full: string; mtimeMs: number; size: number }[] = []
  const go = async (dir: string, rel: string, depth: number): Promise<void> => {
    if (depth > 6 || out.length >= MAX_FILES) return
    let entries: import('node:fs').Dirent[]
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    entries.sort((a, b) => a.name.localeCompare(b.name))
    for (const e of entries) {
      if (e.name.startsWith('.') || e.name.startsWith('~$') || e.isSymbolicLink()) continue
      const full = path.join(dir, e.name)
      const r = rel ? `${rel}/${e.name}` : e.name
      if (e.isDirectory()) {
        // In a world folder, only look inside "Tables" folders (and the folders that can hold one).
        if (tablesOnly && depth >= 2 && !isTablesPath(`${r}/x`)) continue
        await go(full, r, depth + 1)
      } else if (e.isFile() && TABLE_EXTS.has(path.extname(e.name).toLowerCase())) {
        if (tablesOnly && !isTablesPath(r)) continue
        try {
          const st = await fs.stat(full)
          if (st.size <= MAX_BYTES) out.push({ rel: r, full, mtimeMs: st.mtimeMs, size: st.size })
        } catch {
          // gone
        }
      }
    }
  }
  await go(root, '', 0)
  return out
}

export class TableLibrary {
  private files = new Map<string, FileEntry>()
  private list: RandomTable[] = []
  private lastScan = 0
  private scanning: Promise<void> | null = null
  /** Milliseconds between checks for changed files (0: every call). */
  scanEvery = 1000

  constructor(private readonly folders: () => Folder[]) {}

  async refresh(force = false): Promise<void> {
    if (!force && Date.now() - this.lastScan < this.scanEvery) return
    if (this.scanning) return this.scanning
    this.scanning = this.scan().finally(() => {
      this.scanning = null
      this.lastScan = Date.now()
    })
    return this.scanning
  }

  private async scan(): Promise<void> {
    const seen = new Set<string>()
    const tables: RandomTable[] = []
    // Campaign first: its tables win over the world's, and the world's over the app's.
    for (const f of this.folders()) {
      for (const file of await walk(f.dir, f.tablesOnly)) {
        const key = `${f.source}:${file.full}`
        seen.add(key)
        let entry = this.files.get(key)
        if (!entry || entry.mtimeMs !== file.mtimeMs || entry.size !== file.size) {
          let parsed: RandomTable[] = []
          try {
            parsed = parseTablesFile(await readText(file.full), { file: file.rel, source: f.source, secret: isSecretTablePath(file.rel) })
          } catch {
            parsed = []
          }
          entry = { mtimeMs: file.mtimeMs, size: file.size, tables: parsed }
          this.files.set(key, entry)
        }
        tables.push(...entry.tables)
      }
    }
    for (const k of [...this.files.keys()]) if (!seen.has(k)) this.files.delete(k)
    this.list = tables
  }

  /** Every table, campaign ones first. With publicOnly, secret ones are left out. */
  all(publicOnly = false): RandomTable[] {
    return publicOnly ? this.list.filter((t) => !t.secret) : this.list
  }

  /** Find a table by id or title (the first match wins: campaign, then world, then app). */
  find(ref: string, opts: { publicOnly?: boolean } = {}): RandomTable {
    const pool = this.all(opts.publicOnly)
    const r = ref.trim()
    const lr = r.toLowerCase()
    const slug = tableSlug(r)
    const [src, rest] = /^(app|world|campaign):(.+)$/i.exec(r)?.slice(1) ?? []
    const hit =
      (src ? pool.find((t) => t.source === src.toLowerCase() && (t.id === tableSlug(rest) || t.title.toLowerCase() === rest.toLowerCase())) : undefined) ??
      pool.find((t) => t.id === lr) ??
      pool.find((t) => t.title.toLowerCase() === lr) ??
      pool.find((t) => t.id === slug)
    if (hit) return hit
    const words = slug.split('-').filter((w) => w.length > 2)
    const close = pool
      .map((t) => ({ t, n: words.filter((w) => t.id.includes(w)).length }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n)
      .slice(0, 6)
      .map((x) => x.t.id)
    throw new TableError(`There is no random table "${ref}".${close.length ? ` Closest: ${close.join(', ')}.` : ' See list_tables.'}`)
  }

  problems(): string[] {
    return this.list.flatMap((t) => t.problems.map((p) => `${t.source}:${t.file}: ${p}`))
  }
}

/** Where a campaign's tables come from. */
export function tableFolders(opts: { campaignDir: string; systemsDir?: string; system?: string; worldRoot: string | null }): Folder[] {
  const out: Folder[] = [{ source: 'campaign', dir: path.join(opts.campaignDir, 'tables'), tablesOnly: false }]
  if (opts.worldRoot) out.push({ source: 'world', dir: opts.worldRoot, tablesOnly: true })
  if (opts.systemsDir && opts.system) out.push({ source: 'app', dir: path.join(opts.systemsDir, opts.system, 'tables'), tablesOnly: false })
  return out
}

// ------------------------------------------------------------------ rolling

/** Throw one formula. secret: nobody but the GM sees it. */
export type Thrower = (formula: string, reason: string, secret: boolean, log: (r: RollRecord) => string | null) => Promise<RollRecord>

export interface TableRollResult {
  table: RandomTable
  reveal: Reveal
  roll: RollRecord
  total: number
  row: TableRow
  /** The result as the player may read it (inline dice filled in, linked tables' results added). */
  text: string
  /** GM notes from this row and the rows of linked tables. */
  gm: string[]
  /** Linked tables' results, in order. */
  children: TableRollResult[]
  /** Links to tables that don't exist, or too deep. */
  notes: string[]
}

const range = (r: TableRow): string => (r.lo === r.hi ? String(r.lo) : `${r.lo}-${r.hi}`)

const noSeason = (t: RandomTable, season?: string): string =>
  `"${t.title}" changes with the season (${t.seasons?.names.join(', ')}), and ${season ? `it has none called "${season}"` : "the calendar doesn't say which one it is"}.`

/**
 * Roll on a table: throw its die, then any dice in the result, then any linked tables (up to 3 deep).
 * reveal: how much the player sees ("roll": the first throw and the table's name only; everything after is secret).
 */
export async function rollOnTable(
  lib: TableLibrary,
  source: RandomTable,
  throwDice: Thrower,
  opts: { reveal?: Reveal; override?: Reveal; modifier?: number; depth?: number; publicOnly?: boolean; label?: string; season?: string } = {}
): Promise<TableRollResult> {
  const table = inSeason(source, opts.season)
  if (!table) throw new TableError(noSeason(source, opts.season))
  const depth = opts.depth ?? 0
  // The GM's override wins over the table's own setting (never over a GM-only table); a linked table is never
  // shown more than the table that rolled it.
  const own: Reveal = table.secret ? 'secret' : (opts.override ?? table.reveal)
  const reveal = stricter(own, opts.reveal ?? 'full')
  const mod = opts.modifier ?? 0
  const label = opts.label ?? table.title
  let row: TableRow | null = null
  const formula = mod ? `${table.die}${mod > 0 ? '+' : ''}${mod}` : table.die
  const roll = await throwDice(formula, label, reveal === 'secret', (r) => {
    row = findRow(table, r.total)
    if (!row) return null
    return reveal === 'full' ? `${label}: ${r.total} → ${row.text}` : `${label}: rolled ${r.total} (the GM keeps the result)`
  })
  row = row ?? findRow(table, roll.total)
  if (!row) throw new TableError(`The table "${table.title}" has no rows.`)
  // After the first throw of a "roll" table everything is secret.
  const inner: Reveal = reveal === 'full' ? 'full' : 'secret'
  let text = row.text
  const gm = row.gm ? [row.gm] : []
  const notes: string[] = []
  // Dice inside the result, left to right.
  for (const f of inlineDice(text)) {
    const r = await throwDice(f, `${table.title}: ${f}`, inner === 'secret', (x) => `↳ ${f} = ${x.total}`)
    let done = false
    text = text.replace(INLINE_DICE, (m) => {
      if (done || m.replace(/\s+/g, '') !== f) return m
      done = true
      return `${r.total} (${f})`
    })
  }
  const children: TableRollResult[] = []
  for (const ref of tableLinks(text)) {
    if (depth >= MAX_DEPTH) {
      notes.push(`[[${ref}]] not rolled: tables link too deep`)
      continue
    }
    let sub: RandomTable
    try {
      sub = lib.find(ref, { publicOnly: opts.publicOnly })
    } catch {
      notes.push(`[[${ref}]]: there is no such table`)
      continue
    }
    if (!inSeason(sub, opts.season)) {
      notes.push(`[[${ref}]] not rolled: ${noSeason(sub, opts.season)}`)
      continue
    }
    const child = await rollOnTable(lib, sub, throwDice, { reveal: inner, depth: depth + 1, publicOnly: opts.publicOnly, label: `↳ ${sub.title}`, season: opts.season })
    children.push(child)
    gm.push(...child.gm)
  }
  text = text.replace(LINK, (_m, name: string) => name.trim())
  const full = [text, ...children.map((c) => `${c.table.title}: ${c.text}`)].join(' ')
  return { table, reveal, roll, total: roll.total, row, text: full, gm, children, notes }
}

/** What the GM is told about a table roll. */
export function describeTableRoll(r: TableRollResult): string {
  const who = r.reveal === 'full' ? 'Shown to the player.' : r.reveal === 'roll' ? 'The player saw the dice and the table name only; reveal it by playing it.' : 'Secret: the player saw nothing.'
  const lines = [`${r.table.title} (${r.roll.formula}): ${r.total} → [${range(r.row)}] ${r.text}`]
  if (r.gm.length) lines.push(`GM notes: ${r.gm.join(' / ')}`)
  if (r.notes.length) lines.push(`Note: ${r.notes.join('; ')}`)
  lines.push(who)
  return lines.join('\n')
}

// ------------------------------------------------------------------ throwers

/** A GM throw as one stage step: the dice land, then the line goes in the table log. */
export function gmThrower(t: Table): Thrower {
  return (formula, reason, secret, log) =>
    t.stage.step(async (cueId) => {
      const [r] = await t.roll([{ formula, reason }], 'gm', secret, { cueId })
      const line = log(r)
      if (r.secret || !line) return { result: r, secret: true }
      t.annotateRoll(r.id, { result: line.replace(/^[^:]*:\s*/, ''), tag: 'table' })
      return { result: r, log: { kind: 'roll', text: line }, awaitsAck: true, logAfterAck: true, banner: `${reason}: rolling ${r.formula}…` }
    }, { map: false })
}

/** The player's throws: straight away (the window queues them). */
export function playerThrower(t: Table): Thrower {
  return async (formula, reason, _secret, log) => {
    const [r] = await t.roll([{ formula, reason }], 'player')
    const line = log(r)
    if (line) t.annotateRoll(r.id, { result: line.replace(/^[^:]*:\s*/, ''), tag: 'table' })
    return r
  }
}

async function logTableRoll(t: Table, entry: Record<string, unknown>, secret: boolean): Promise<void> {
  const file = secret ? path.join(t.dir, 'gm-secrets', 'tables.jsonl') : path.join(t.dir, 'logs', 'tables.jsonl')
  await appendJsonl(file, { time: new Date().toISOString(), ...entry }).catch(() => undefined)
}

/** The GM rolls on a table (inside a stage section). Returns the text for the GM. */
export async function gmRollTable(t: Table, ref: string, opts: { reveal?: Reveal; modifier?: number; times?: number; season?: string }): Promise<string> {
  await t.randomTables.refresh()
  const table = t.randomTables.find(ref)
  const out: string[] = []
  const times = opts.times ?? 1
  for (let i = 0; i < times; i++) {
    const r = await rollOnTable(t.randomTables, table, gmThrower(t), { override: opts.reveal, modifier: opts.modifier, season: opts.season ?? t.wearSeason() })
    // The table's first roll carries the result in the roll list (or a note that the GM keeps it).
    if (!r.roll.secret) t.annotateRoll(r.roll.id, { result: r.reveal === 'full' ? r.text : 'the GM keeps the result', tag: 'table' })
    await logTableRoll(t, { who: 'gm', table: table.id, source: table.source, total: r.total, text: r.text, gm: r.gm, reveal: r.reveal }, r.reveal !== 'full')
    out.push(times > 1 ? `${i + 1}. ${describeTableRoll(r)}` : describeTableRoll(r))
  }
  return out.join('\n')
}

/** The player rolls on one of the public tables themselves. */
export async function playerRollTable(t: Table, ref: string): Promise<string> {
  await t.randomTables.refresh()
  const table = t.randomTables.find(ref, { publicOnly: true })
  const r = await rollOnTable(t.randomTables, table, playerThrower(t), { override: 'full', publicOnly: true, season: t.wearSeason() })
  t.annotateRoll(r.roll.id, { result: r.text, tag: 'table' })
  await logTableRoll(t, { who: 'player', table: table.id, source: table.source, total: r.total, text: r.text }, false)
  const gmNotes = r.gm.length ? ` (GM notes on that row: ${r.gm.join(' / ')})` : ''
  await t.events.append('roll', `${t.playerName} rolled on the table "${r.table.title}": ${r.total} → ${r.text}${gmNotes}`)
  return r.text
}

// ------------------------------------------------------------------ the oracle

export interface OracleOutcome {
  question: string
  likelihood: Likelihood
  result: OracleResult
  twist: TableRollResult | null
  roll: RollRecord
}

export function oracleLine(o: OracleOutcome): string {
  const twist = o.twist ? ` Twist: ${o.twist.text.replace(/[.!…]+$/, '')}` : o.result.twist ? ' Twist!' : ''
  return `${o.result.answer} (${o.result.roll} on d100, yes on 1-${o.result.yesOn})${twist}`
}

async function askOracle(t: Table, question: string, likelihood: Likelihood, throwDice: Thrower, secret: boolean, publicOnly: boolean): Promise<OracleOutcome> {
  const q = question.trim().replace(/\s+/g, ' ')
  const reason = `Oracle: ${q.length > 90 ? `${q.slice(0, 89)}…` : q} (${LIKELIHOOD_LABEL[likelihood]})`
  let result: OracleResult | null = null
  const roll = await throwDice('d%', reason, secret, (r) => {
    result = oracleAnswer(r.total, likelihood)
    return `${reason}: ${result.answer}`
  })
  result = result ?? oracleAnswer(roll.total, likelihood)
  if (!roll.secret) t.annotateRoll(roll.id, { result: result.answer + (result.twist ? ' Twist!' : ''), tag: 'oracle' })
  let twist: TableRollResult | null = null
  if (result.twist) {
    await t.randomTables.refresh()
    let table: RandomTable | null = null
    try {
      table = t.randomTables.find(TWIST_TABLE, { publicOnly })
    } catch {
      table = null
    }
    if (table) {
      twist = await rollOnTable(t.randomTables, table, throwDice, { override: secret ? 'secret' : 'full', publicOnly, label: 'Twist' })
      if (!roll.secret) t.annotateRoll(roll.id, { result: `${result.answer} Twist: ${twist.text}`, tag: 'oracle' })
    }
  }
  const out: OracleOutcome = { question: q, likelihood, result, twist, roll }
  await logTableRoll(t, { oracle: q, likelihood, roll: result.roll, answer: result.answer, twist: twist?.text ?? (result.twist || undefined) }, secret)
  return out
}

/** The GM asks the oracle (inside a stage section). */
export async function gmAskOracle(t: Table, question: string, likelihood: Likelihood, opts: { secret?: boolean; forPlayer?: boolean } = {}): Promise<string> {
  const wait = t.oracleWait
  const o = await askOracle(t, question, likelihood, gmThrower(t), !!opts.secret && !opts.forPlayer, false)
  if (opts.forPlayer) t.setOracleWait(null)
  const meaning = ORACLE_MEANING[o.result.answer]
  return [
    `Oracle${opts.forPlayer && wait ? ` (the player's question, odds judged by you)` : ''}: "${o.question}" at ${LIKELIHOOD_LABEL[likelihood]}: ${oracleLine(o)}.`,
    `It means: ${meaning}. This is binding: play it as true${o.result.answer.includes('…') ? ', and make the "and" or "but" show' : ''}.`,
    o.result.twist ? `Doubles, so a twist${o.twist ? '' : ' (no twist table: invent one that fits)'}: something unexpected changes the scene soon.` : '',
    o.roll.secret ? 'Secret: the player saw nothing.' : 'Shown to the player.'
  ]
    .filter(Boolean)
    .join('\n')
}

/** The player asks the oracle. "gm": the GM judges the odds first (the question waits for the GM). */
export async function playerAskOracle(t: Table, question: string, likelihood: Likelihood | 'gm'): Promise<string> {
  const q = question.trim().replace(/\s+/g, ' ')
  if (!q) throw new TableError('Type a yes/no question first.')
  if (likelihood === 'gm') {
    t.setOracleWait(q)
    await t.events.append(
      'roll',
      `${t.playerName} asks the oracle: "${q}" and wants you to judge the odds. Decide how likely it is from everything you know (secrets too), then call ask_oracle {question, likelihood, for_player: true} and play the answer.`
    )
    await t.logLine('player', 'roll', `${t.playerName} asks the oracle: "${q}" (the GM judges the odds)`)
    return 'The GM will judge the odds and roll.'
  }
  const o = await askOracle(t, q, likelihood, playerThrower(t), false, true)
  const meaning = ORACLE_MEANING[o.result.answer]
  await t.events.append(
    'roll',
    `${t.playerName} asked the oracle: "${o.question}" (${LIKELIHOOD_LABEL[likelihood]}): ${oracleLine(o)}. It means ${meaning}. This is binding: play it as true.`
  )
  return oracleLine(o)
}

// ------------------------------------------------------------------ steps and checks

export const TableStepShape = z.object({
  type: z.literal('random_table'),
  table: z.string().min(1).max(120).describe('Table id or title (see list_tables)'),
  reveal: z.enum(['full', 'roll', 'secret']).optional().describe("Override the table's own reveal for this roll"),
  modifier: z.number().int().min(-20).max(20).optional(),
  times: z.number().int().min(1).max(6).optional(),
  season: z.string().max(30).optional().describe('For a table with a column per season: another season than the calendar\'s')
})

export const OracleStepShape = z.object({
  type: z.literal('oracle'),
  question: z.string().min(3).max(200),
  likelihood: z.enum(LIKELIHOODS as unknown as [Likelihood, ...Likelihood[]]),
  secret: z.boolean().optional(),
  for_player: z.boolean().optional().describe("Answering the player's question that waits for you to judge the odds")
})

export type TableStep = z.infer<typeof TableStepShape>
export type OracleStep = z.infer<typeof OracleStepShape>

export async function checkTableStep(t: Table, step: TableStep): Promise<void> {
  await t.randomTables.refresh()
  const season = step.season ?? t.wearSeason()
  const table = t.randomTables.find(step.table)
  if (!inSeason(table, season)) throw new TableError(noSeason(table, season))
}

/** Write (or replace) one of the campaign's own tables: tables/<file>.md. */
export async function writeCampaignTable(t: Table, a: { file: string; markdown: string }): Promise<{ file: string; tables: RandomTable[] }> {
  const name = a.file
    .replace(/\.(md|markdown|txt)$/i, '')
    .replace(/[^A-Za-z0-9 _-]+/g, '')
    .trim()
    .slice(0, 60)
  if (!name) throw new TableError('Give the file a name, e.g. "millbrook-rumours".')
  const parsed = parseTablesFile(a.markdown, { file: `${name}.md`, source: 'campaign' })
  if (!parsed.length) throw new TableError('No table found. Each table needs a heading and a pipe table: | d6 | Result | then rows like | 1-2 | … |.')
  const file = path.join(t.dir, 'tables', `${name}.md`)
  await fs.mkdir(path.dirname(file), { recursive: true })
  await atomicWriteText(file, a.markdown.endsWith('\n') ? a.markdown : `${a.markdown}\n`)
  await t.randomTables.refresh(true)
  return { file: `tables/${name}.md`, tables: parsed }
}

export function listTablesText(lib: TableLibrary, filter?: string): string {
  const f = filter?.trim().toLowerCase()
  const all = lib.all().filter((t) => !f || t.id.includes(tableSlug(f)) || t.title.toLowerCase().includes(f) || t.group.toLowerCase().includes(f) || t.tags.some((x) => x.includes(f)))
  if (!all.length) return f ? `No tables match "${filter}".` : 'There are no random tables.'
  const groups = new Map<string, RandomTable[]>()
  for (const t of all) {
    const k = `${t.source}: ${t.group}`
    groups.set(k, [...(groups.get(k) ?? []), t])
  }
  const lines: string[] = []
  for (const [k, ts] of groups) {
    lines.push(k)
    for (const t of ts) lines.push(`  - ${t.id} · ${t.title} · ${t.die}${t.reveal !== 'full' ? ` · reveal ${t.reveal}` : ''}${t.secret ? ' · GM ONLY' : ''}${t.problems.length ? ' · has problems' : ''}`)
  }
  const shadow = all.filter((t, i) => all.findIndex((x) => x.id === t.id) !== i)
  if (shadow.length) lines.push(`(Same id in two places: ${[...new Set(shadow.map((t) => t.id))].join(', ')}. A plain id finds the campaign's first, then the world's; use "app:<id>" or "world:<id>" for the other.)`)
  return lines.join('\n')
}
