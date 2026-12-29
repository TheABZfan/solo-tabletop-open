import { promises as fs } from 'node:fs'
import path from 'node:path'
import { TableError } from './jsonStore'
import type { Table } from './table'
import { calendarFor } from './calendar'
import { worldDate } from '../shared/calendar'
import type { Downtime } from './downtime'
import { switchesOf } from './downtime'
import { currencyOf } from './places'
import { CoinError, describePurse, formatCoins, pay, type Purse } from '../shared/places'
import { highlightKeys } from '../shared/sheetOps'
import { slugId, type Sheet } from '../shared/sheet'
import {
  PresetError,
  ProjectSchema,
  advanceClock,
  dateInfo,
  presetNumbers,
  type DowntimeView,
  type Project,
  type ProjectView,
  type TimeOfDay
} from '../shared/downtime'

/** Rules and money for downtime projects, and the calendar. */

const round2 = (n: number): number => Math.round(n * 100) / 100
const gpText = (n: number): string => `${round2(n).toLocaleString('en-GB')} gp`

export function pcId(table: Table): string | null {
  return table.sheets.list().find((s) => s.kind === 'pc')?.id ?? null
}

function sheetOrNull(table: Table, id: string | undefined): Sheet | null {
  if (!id) return null
  try {
    return table.sheets.require(id)
  } catch {
    return null
  }
}

function gpUnit(table: Table): number {
  return currencyOf(table).find((c) => c.key === 'gp')?.value ?? 100
}

function addItem(s: Sheet, name: string, qty: number, notes?: string): Sheet {
  const same = s.inventory.find((it) => it.name.toLowerCase() === name.toLowerCase())
  if (same) return { ...s, inventory: s.inventory.map((it) => (it === same ? { ...it, qty: it.qty + qty } : it)) }
  const ids = new Set(s.inventory.map((it) => it.id))
  let id = slugId(name)
  for (let k = 2; ids.has(id); k++) id = `${slugId(name)}-${k}`
  return { ...s, inventory: [...s.inventory, { id, name, qty, ...(notes ? { notes } : {}) }] }
}

function addFeature(s: Sheet, name: string, text?: string): Sheet {
  if (s.features.some((f) => f.name.toLowerCase() === name.toLowerCase())) return s
  const ids = new Set(s.features.map((f) => f.id))
  let id = slugId(name)
  for (let k = 2; ids.has(id); k++) id = `${slugId(name)}-${k}`
  return { ...s, features: [...s.features, { id, name, source: 'Downtime', ...(text ? { text } : {}) }] }
}

function uniqueId(base: string, taken: Iterable<string>): string {
  const set = new Set([...taken].map((x) => x.toLowerCase()))
  const b = slugId(base).slice(0, 56) || 'project'
  let id = b
  for (let k = 2; set.has(id); k++) id = `${b}-${k}`
  return id
}

/**
 * One change to the downtime world: copies of the files, edited in memory, then written together and shown at the
 * table step by step (commit). Used by pass_time, the project tool, and the player's actions.
 */
export class Batch {
  projects: Project[]
  private purses = new Map<string, Purse | null>()
  private sheetEdits = new Map<string, { fns: ((s: Sheet) => Sheet)[]; texts: string[] }>()
  private touched = { projects: false }
  /** For the GM's answer. */
  gm: string[] = []
  /** Table log lines (the player sees them). */
  log: string[] = []
  clock: { day: number; time?: TimeOfDay } | null = null
  readonly gp: number

  constructor(
    readonly table: Table,
    readonly dt: Downtime
  ) {
    this.projects = structuredClone(dt.projects.current?.projects ?? [])
    this.gp = gpUnit(table)
  }

  get today(): number {
    return this.clock?.day ?? this.table.campaign.current?.day ?? 1
  }

  touchProjects(): void {
    this.touched.projects = true
  }

  project(ref: string): Project {
    const k = ref.trim().toLowerCase()
    const p = this.projects.find((x) => x.id === k) ?? this.projects.find((x) => x.title.toLowerCase() === k)
    if (!p) throw new TableError(`There is no downtime project "${ref}". Projects: ${this.projects.map((x) => `${x.title} (${x.id})`).join(', ') || 'none yet'}.`)
    return p
  }

  private purse(sheetId: string): Purse | null {
    if (!this.purses.has(sheetId)) {
      const s = sheetOrNull(this.table, sheetId)
      if (!s) this.purses.set(sheetId, null)
      else {
        const p: Purse = {}
        for (const c of currencyOf(this.table)) p[c.key] = Number(s.values[c.key] ?? 0) || 0
        this.purses.set(sheetId, p)
      }
    }
    return this.purses.get(sheetId) ?? null
  }

  editSheet(sheetId: string, fn: (s: Sheet) => Sheet, text: string): void {
    const e = this.sheetEdits.get(sheetId) ?? { fns: [], texts: [] }
    e.fns.push(fn)
    e.texts.push(text)
    this.sheetEdits.set(sheetId, e)
  }

  /** Take gp from a sheet's coins. Returns a reason when it can't. */
  paySheet(sheetId: string, gp: number): string | null {
    const purse = this.purse(sheetId)
    if (!purse) return `there is no sheet "${sheetId}" to pay from`
    try {
      this.purses.set(sheetId, pay(purse, Math.round(gp * this.gp), currencyOf(this.table)))
      return null
    } catch (err) {
      if (err instanceof CoinError) return `${sheetOrNull(this.table, sheetId)?.name ?? sheetId} has run out of coin (${describePurse(purse, currencyOf(this.table))} left)`
      throw err
    }
  }

  giveGold(sheetId: string, gp: number): boolean {
    const purse = this.purse(sheetId)
    if (!purse) return false
    purse.gp = (purse.gp ?? 0) + Math.floor(gp)
    const rest = Math.round((gp - Math.floor(gp)) * this.gp)
    if (rest > 0) {
      const small = [...currencyOf(this.table)].sort((a, b) => a.value - b.value)[0]
      purse[small.key] = (purse[small.key] ?? 0) + Math.round(rest / small.value)
    }
    return true
  }

  /** One day of work on an active project. */
  private workDay(p: Project, day: number): void {
    const target = round2((p.cost * (p.daysDone + 1)) / p.daysNeeded)
    const due = Math.max(0, round2(target - p.spent))
    if (due > 0 && p.pay !== 'none') {
      const why = this.paySheet(p.who, due)
      if (why) {
        p.status = 'paused'
        p.pausedReason = `Stopped on day ${day}: ${why}.`
        const t = `"${p.title}" stops on day ${day}: ${why}.`
        this.gm.push(t)
        this.log.push(t)
        return
      }
    }
    p.spent = round2(p.spent + due)
    p.daysDone++
    if (p.daysDone >= p.daysNeeded) this.finish(p, day + 1)
  }

  /** A project is done: its result goes where it belongs. */
  finish(p: Project, day = this.today): void {
    p.status = 'done'
    p.daysDone = Math.max(p.daysDone, p.daysNeeded)
    p.finishedDay = day
    delete p.pausedReason
    this.touchProjects()
    const who = sheetOrNull(this.table, p.who)
    const whoName = who?.name ?? p.who
    const r = p.result
    const name = r.name ?? p.title
    let what = ''
    switch (r.type) {
      case 'item': {
        const qty = r.qty ?? 1
        if (!who) what = `${name}${qty > 1 ? ` ×${qty}` : ''} (no sheet "${p.who}" to put it on: GM, place it)`
        else {
          this.editSheet(p.who, (s) => addItem(s, name, qty, r.text), `${name}${qty > 1 ? ` ×${qty}` : ''} added to the inventory`)
          what = `${name}${qty > 1 ? ` ×${qty}` : ''} goes into ${whoName}'s inventory`
        }
        break
      }
      case 'proficiency':
      case 'language':
      case 'feature': {
        const label = r.type === 'proficiency' ? `Proficiency: ${name}` : r.type === 'language' ? `Language: ${name}` : name
        if (who) this.editSheet(p.who, (s) => addFeature(s, label, r.text), `${label} added`)
        what = who ? `${whoName} gains ${label.toLowerCase().startsWith('proficiency') || label.startsWith('Language') ? label : `the feature ${label}`}` : `${label} (no sheet to add it to)`
        break
      }
      case 'gold': {
        const g = r.gold ?? 0
        if (g > 0 && this.giveGold(p.who, g)) {
          this.editSheet(p.who, (s) => s, `+${gpText(g)}`)
          what = `${whoName} earns ${gpText(g)}`
        } else what = `${gpText(g)} earned`
        break
      }
      default:
        what = r.text ? r.text : 'GM: tell the player what came of it'
    }
    const t = `Downtime: ${whoName} finishes "${p.title}" on day ${day}${what ? `; ${what}` : ''}.`
    this.gm.push(t)
    this.log.push(t)
  }

  /** Days go by: projects move on. */
  passDays(days: number, fromDay: number): void {
    for (let k = 1; k <= days; k++) {
      const day = fromDay + k - 1
      for (const p of this.projects) {
        if (p.status !== 'active' || p.daysDone >= p.daysNeeded) continue
        this.touchProjects()
        this.workDay(p, day)
      }
    }
  }

  /** Write everything that changed, then show it at the table, one step at a time. */
  async commit(header?: string, opts: { player?: boolean } = {}): Promise<void> {
    const t = this.table
    const dt = this.dt
    // The player's own actions are logged as their and don't take the GM's stage.
    const show = (line: string, kind: 'note' | 'sheet', cue?: { sheetId: string; keys: string[] }): Promise<unknown> =>
      opts.player
        ? t.logLine('player', kind, line)
        : t.stage.step(async () => ({ result: null, log: { kind, text: line }, ...(cue ? { cue: { kind: 'sheet' as const, ...cue, text: line } } : {}) }), { map: false })
    const run = async (): Promise<void> => {
      if (this.clock) {
        const c = this.clock
        await t.campaign.update((cur) => ({ next: { ...cur, day: c.day, ...(c.time ? { time: c.time } : {}) }, result: null }))
      }
      if (this.touched.projects) await dt.projects.update(() => ({ next: { schemaVersion: 1, projects: this.projects }, result: null }))
      if (header) await show(header, 'note')
      const sheetIds = new Set([...this.sheetEdits.keys(), ...[...this.purses.entries()].filter(([, p]) => p).map(([id]) => id)])
      for (const id of sheetIds) {
        const purse = this.purses.get(id)
        const edits = this.sheetEdits.get(id)
        const ch = await t.sheets.update(id, (s) => {
          let out: Sheet = s
          if (purse) {
            const values = { ...out.values }
            for (const c of currencyOf(t)) if (purse[c.key] !== undefined && (values[c.key] !== undefined || purse[c.key] !== 0)) values[c.key] = purse[c.key]
            out = { ...out, values }
          }
          for (const fn of edits?.fns ?? []) out = fn(out)
          return out
        })
        if (!ch.patches.length) continue
        const coins = purse ? `coins now ${describePurse(purse, currencyOf(t))}` : ''
        const line = `${ch.after.name}'s sheet: ${[...(edits?.texts ?? []), coins].filter(Boolean).join('; ')}.`
        await show(line, 'sheet', { sheetId: id, keys: highlightKeys(ch.patches) })
      }
      for (const l of this.log) await show(l, 'note')
    }
    if (opts.player) await run()
    else await t.stage.section(run, 0, { anyTab: true })
  }
}

// ---------------------------------------------------------------- pass_time

export interface PassTimeArgs {
  days?: number
  hours?: number
  time?: TimeOfDay
  reason?: string
}

export async function passTime(table: Table, dt: Downtime, a: PassTimeArgs, batch?: Batch): Promise<string> {
  const days = a.days ?? 0
  const hours = a.hours ?? 0
  if (!(days >= 0 && days <= 3650 && hours >= 0 && hours <= 24 * 30)) throw new TableError('Pass between 0 and 3650 days (or up to 720 hours).')
  if (!days && !hours && !a.time) throw new TableError('Say how many days or hours pass (or the time of day it becomes).')
  const b = batch ?? new Batch(table, dt)
  const c = table.campaign.current
  const from = { day: b.clock?.day ?? c?.day ?? 1, ...((b.clock?.time ?? c?.time) ? { time: (b.clock?.time ?? c?.time) as TimeOfDay } : {}) }
  const to = advanceClock(from, { days, hours, time: a.time })
  b.clock = { day: to.day, ...(to.time ? { time: to.time } : {}) }
  const before = b.gm.length
  b.passDays(to.daysPassed, from.day)
  const date = worldDate(to.day, (await calendarFor(table)).calendar)
  const span = to.daysPassed ? `${to.daysPassed} day${to.daysPassed === 1 ? '' : 's'} pass` : `${hours} hour${hours === 1 ? '' : 's'} pass`
  const header = `${span}${a.reason ? ` (${a.reason})` : ''}. It is now ${date.label} (day ${to.day})${to.time ? `, ${to.time}` : ''}.`
  const active = b.projects.filter((p) => p.status === 'active')
  const gm = [header, ...b.gm.slice(before)]
  if (active.length) gm.push(`Still under way: ${active.map((p) => `"${p.title}" ${p.daysDone}/${p.daysNeeded} days`).join('; ')}.`)
  if (!batch) await b.commit(header)
  else b.log.unshift(header)
  return gm.join('\n')
}

// ---------------------------------------------------------------- projects

export interface ProjectArgs {
  action: 'start' | 'update' | 'finish' | 'cancel' | 'pause' | 'resume' | 'fail'
  id?: string
  title?: string
  who?: string
  kind?: Project['kind']
  preset?: string
  input?: string
  days?: number
  daysDone?: number
  cost?: number
  pay?: Project['pay']
  tools?: string
  where?: string
  rules?: string
  result?: Partial<Project['result']>
  status?: 'planned' | 'active'
  notes?: string
  gmNotes?: string
}

/** Make a project from a preset or the GM's own numbers (not saved yet). */
export function newProject(table: Table, dt: Downtime, taken: string[], a: Omit<ProjectArgs, 'action'>, by: 'gm' | 'player'): Project {
  const preset = a.preset ? dt.presets?.presets.find((p) => p.id === a.preset!.toLowerCase() || p.name.toLowerCase() === a.preset!.toLowerCase()) : undefined
  if (a.preset && !preset) throw new TableError(`There is no downtime preset "${a.preset}". Presets: ${(dt.presets?.presets ?? []).map((p) => p.id).join(', ') || 'none'}.`)
  let days = a.days
  let cost = a.cost
  let choiceLabel: string | undefined
  if (preset && (days === undefined || cost === undefined)) {
    try {
      const n = presetNumbers(preset, a.input)
      days ??= n.days
      cost ??= n.cost
      choiceLabel = n.label
    } catch (err) {
      if (err instanceof PresetError) throw new TableError(`${err.message} Or give days and cost yourself.`)
      throw err
    }
  }
  if (days === undefined) throw new TableError('Say how many days the project takes (days).')
  const who = a.who ?? pcId(table)
  if (!who) throw new TableError('Say whose project it is (who: a sheet id).')
  const sheet = table.sheets.require(who)
  const title = (a.title ?? (preset ? `${preset.name}${choiceLabel ? ` (${choiceLabel})` : ''}` : '')).trim()
  if (!title) throw new TableError('Give the project a title.')
  const resultType = a.result?.type ?? preset?.result ?? 'none'
  const resultName = a.result?.name ?? (preset?.resultName ? `${preset.resultName}${preset.id === 'scribe-scroll' && choiceLabel ? ` (${choiceLabel})` : ''}` : undefined)
  const raw = {
    id: a.id?.toLowerCase() ?? uniqueId(title, taken),
    title,
    who: sheet.id,
    kind: a.kind ?? preset?.kind ?? 'other',
    ...(preset ? { preset: preset.id } : {}),
    status: a.status ?? 'active',
    daysNeeded: Math.max(1, Math.round(days)),
    daysDone: Math.max(0, Math.round(a.daysDone ?? 0)),
    cost: Math.max(0, cost ?? 0),
    spent: 0,
    pay: a.pay ?? 'sheet',
    ...(a.tools ? { tools: a.tools } : {}),
    ...(a.where ? { where: a.where } : {}),
    ...((a.rules ?? preset?.rules) ? { rules: a.rules ?? preset?.rules } : {}),
    result: { ...a.result, type: resultType, ...(resultName ? { name: resultName } : {}) },
    startedDay: table.campaign.current?.day ?? 1,
    ...(a.notes ? { notes: a.notes } : {}),
    ...(a.gmNotes ? { gmNotes: a.gmNotes } : {}),
    by
  }
  if (taken.includes(raw.id)) throw new TableError(`There is already a project "${raw.id}".`)
  const parsed = ProjectSchema.safeParse(raw)
  if (!parsed.success) throw new TableError(`That project has problems: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`)
  return parsed.data
}

function projectLine(table: Table, p: Project): string {
  const who = sheetOrNull(table, p.who)?.name ?? p.who
  return `"${p.title}" (${p.id}, ${p.kind}, ${who}): ${p.status}, ${p.daysDone}/${p.daysNeeded} days, ${gpText(p.spent)} of ${gpText(p.cost)} paid from ${p.pay === 'none' ? 'nobody' : 'the sheet'}${p.result.type !== 'none' ? `; gives ${p.result.type}${p.result.name ? ` "${p.result.name}"` : ''}` : ''}${p.rules ? `; rules: ${p.rules}` : ''}${p.pausedReason ? `; ${p.pausedReason}` : ''}`
}

export async function projectAction(table: Table, dt: Downtime, a: ProjectArgs): Promise<string> {
  const b = new Batch(table, dt)
  let out: string
  if (a.action === 'start') {
    const p = newProject(table, dt, b.projects.map((x) => x.id), a, 'gm')
    b.projects.push(p)
    b.touchProjects()
    out = `Started ${projectLine(table, p)}. Pass time with pass_time to work on it.`
    b.log.push(`Downtime: ${sheetOrNull(table, p.who)?.name ?? p.who} starts "${p.title}" (${p.daysNeeded} day${p.daysNeeded === 1 ? '' : 's'}${p.cost ? `, ${gpText(p.cost)}` : ''}).`)
  } else {
    if (!a.id) throw new TableError('Say which project (id).')
    const p = b.project(a.id)
    b.touchProjects()
    switch (a.action) {
      case 'update': {
        const next = {
          ...p,
          ...(a.title ? { title: a.title } : {}),
          ...(a.who ? { who: table.sheets.require(a.who).id } : {}),
          ...(a.kind ? { kind: a.kind } : {}),
          ...(a.days !== undefined ? { daysNeeded: Math.max(1, Math.round(a.days)) } : {}),
          ...(a.daysDone !== undefined ? { daysDone: Math.max(0, Math.round(a.daysDone)) } : {}),
          ...(a.cost !== undefined ? { cost: a.cost } : {}),
          ...(a.pay ? { pay: a.pay } : {}),
          ...(a.tools !== undefined ? { tools: a.tools } : {}),
          ...(a.where !== undefined ? { where: a.where } : {}),
          ...(a.rules !== undefined ? { rules: a.rules } : {}),
          ...(a.result ? { result: { ...p.result, ...a.result } } : {}),
          ...(a.status ? { status: a.status } : {}),
          ...(a.notes !== undefined ? { notes: a.notes } : {}),
          ...(a.gmNotes !== undefined ? { gmNotes: a.gmNotes } : {})
        }
        const parsed = ProjectSchema.safeParse(next)
        if (!parsed.success) throw new TableError(`That change has problems: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`)
        Object.assign(p, parsed.data)
        out = `Updated ${projectLine(table, p)}.`
        break
      }
      case 'finish':
        if (p.status === 'done') throw new TableError(`"${p.title}" is already done.`)
        b.finish(p)
        out = b.gm.join('\n')
        break
      case 'fail':
        p.status = 'failed'
        p.finishedDay = b.today
        out = `"${p.title}" failed.`
        b.log.push(`Downtime: "${p.title}" fails.`)
        break
      case 'cancel':
        p.status = 'cancelled'
        out = `"${p.title}" cancelled (${gpText(p.spent)} already spent is gone).`
        b.log.push(`Downtime: "${p.title}" is called off.`)
        break
      case 'pause':
        p.status = 'paused'
        out = `"${p.title}" paused.`
        b.log.push(`Downtime: "${p.title}" is put aside for now.`)
        break
      case 'resume':
        p.status = 'active'
        delete p.pausedReason
        out = `"${p.title}" is under way again.`
        b.log.push(`Downtime: work on "${p.title}" starts again.`)
        break
    }
  }
  await b.commit()
  return out
}

// ---------------------------------------------------------------- for the GM

/** Downtime projects and presets, for the calendar tool when Downtime is on. */
export function describeProjects(table: Table, dt: Downtime): string {
  const lines: string[] = []
  const ps = dt.projects.current?.projects ?? []
  const open = ps.filter((p) => p.status === 'active' || p.status === 'paused' || p.status === 'planned')
  lines.push(open.length ? `Projects:\n${open.map((p) => `- ${projectLine(table, p)}`).join('\n')}` : 'No downtime projects under way.')
  const done = ps.filter((p) => p.status === 'done').slice(-5)
  if (done.length) lines.push(`Recently finished: ${done.map((p) => `"${p.title}" (day ${p.finishedDay})`).join(', ')}.`)
  lines.push(`Presets (downtime_project start preset=…): ${(dt.presets?.presets ?? []).map((p) => `${p.id} [${p.rules}]`).join(', ')}.`)
  const probs = dt.problems()
  if (probs.length) lines.push(...probs.map((p) => `WARNING: ${p}`))
  return lines.join('\n')
}

// ---------------------------------------------------------------- the window's view

export function downtimeView(table: Table, dt: Downtime): DowntimeView {
  const c = table.campaign.current
  const cal = dt.calendar.current ?? undefined
  const day = c?.day ?? 1
  const pc = pcId(table)
  const nameOf = (id?: string): string | undefined => (id ? (sheetOrNull(table, id)?.name ?? id) : undefined)
  const projects: ProjectView[] = (dt.projects.current?.projects ?? []).map((p) => ({
    id: p.id,
    title: p.title,
    who: p.who,
    whoName: nameOf(p.who) ?? p.who,
    kind: p.kind,
    status: p.status,
    daysNeeded: p.daysNeeded,
    daysDone: p.daysDone,
    cost: p.cost,
    spent: p.spent,
    ...(p.tools ? { tools: p.tools } : {}),
    ...(p.where ? { where: p.where } : {}),
    ...(p.rules ? { rules: p.rules } : {}),
    result: p.result,
    ...(p.startedDay ? { startedDay: p.startedDay } : {}),
    ...(p.finishedDay ? { finishedDay: p.finishedDay } : {}),
    ...(p.pausedReason ? { pausedReason: p.pausedReason } : {}),
    ...(p.notes ? { notes: p.notes } : {}),
    mine: !!pc && p.who === pc
  }))
  return {
    switches: switchesOf(table),
    day,
    ...(c?.time ? { time: c.time } : {}),
    date: dateInfo(day, cal),
    marks: (cal?.marks ?? []).filter((m) => !m.hidden && m.day >= day - 14).sort((a, b) => a.day - b.day).slice(0, 40),
    calendar: {
      ...(cal?.seasonNames ? { seasonNames: cal.seasonNames } : {}),
      ...(cal?.monthNames ? { monthNames: cal.monthNames } : {}),
      ...(cal?.weekdayNames ? { weekdayNames: cal.weekdayNames } : {}),
      ...(cal?.startYear !== undefined ? { startYear: cal.startYear } : {}),
      ...(cal?.yearSuffix ? { yearSuffix: cal.yearSuffix } : {})
    },
    projects,
    presets: (dt.presets?.presets ?? []).map((p) => ({ id: p.id, name: p.name, kind: p.kind, summary: p.summary, rules: p.rules, ...(p.needs ? { needs: p.needs } : {}), ...(p.input ? { input: { key: p.input.key, label: p.input.label, ...(p.input.choices ? { choices: p.input.choices.map((x) => ({ value: x.value, label: x.label })) } : {}) } } : {}) })),
    workweek: dt.presets?.workweek ?? 5,
    pc,
    problems: dt.problems()
  }
}

export { gpText, formatCoins }
