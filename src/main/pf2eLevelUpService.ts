import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { Table } from './table'
import type { RulesEntry, RulesLibrary } from './rules'
import { TableError } from './jsonStore'
import { AncestriesFileSchema, BackgroundsFileSchema, Pf2eClassSchema, type Pf2eClass, type Pf2eData } from '../shared/pf2eClasses'
import {
  Pf2eBuildError,
  applyBuild,
  applyLevelUp,
  buildRecord,
  classFor,
  fillOptions,
  levelSummary,
  planBuild,
  planLevelUp,
  type LibraryPick,
  type Pf2eWizardView,
  type Pf2eLookups,
  type Picks,
  type Slot
} from '../shared/pf2eBuild'
import type { Sheet } from '../shared/sheet'

// 2e levelling on the main side: class and origin files, the library's feats and spells for the lists,
// and the change on the sheet (one Undo for the player, one event for the GM).

let cache: { dir: string; data: Pf2eData; problems: string[] } | null = null

async function readJson(file: string): Promise<unknown> {
  return JSON.parse(await fs.readFile(file, 'utf8'))
}

/** The class files (system, world and campaign classes folders that hold 2e files) and origins. */
export async function loadPf2eData(t: Table): Promise<{ data: Pf2eData; problems: string[] }> {
  const folders = t.classFolders()
  const sys = folders.find((f) => f.scope === 'system')
  if (!sys) throw new TableError('This campaign has no game system.')
  const sysRoot = path.dirname(sys.dir)
  if (!cache || cache.dir !== sysRoot) {
    const problems: string[] = []
    const classes: Pf2eClass[] = []
    for (const n of (await fs.readdir(sys.dir).catch(() => [] as string[])).filter((f) => f.endsWith('.json')).sort()) {
      try {
        const r = Pf2eClassSchema.safeParse(await readJson(path.join(sys.dir, n)))
        if (r.success) classes.push(r.data)
        else problems.push(`classes/${n}: ${r.error.issues[0]?.path.join('.')}: ${r.error.issues[0]?.message}`)
      } catch (err) {
        problems.push(`classes/${n}: ${(err as Error).message}`)
      }
    }
    let ancestries: Pf2eData['ancestries'] = []
    let versatile: Pf2eData['versatile'] = []
    let backgrounds: Pf2eData['backgrounds'] = []
    try {
      const a = AncestriesFileSchema.parse(await readJson(path.join(sysRoot, 'origins', 'ancestries.json')))
      ancestries = a.ancestries
      versatile = a.versatileHeritages
      backgrounds = BackgroundsFileSchema.parse(await readJson(path.join(sysRoot, 'origins', 'backgrounds.json'))).backgrounds
    } catch (err) {
      problems.push(`origins: ${(err as Error).message.slice(0, 200)}`)
    }
    cache = { dir: sysRoot, data: { classes, ancestries, versatile, backgrounds }, problems }
  }
  // Homebrew 2e classes the GM wrote for this world or campaign.
  const extra: Pf2eClass[] = []
  const problems = [...cache.problems]
  for (const f of folders.filter((x) => x.scope !== 'system')) {
    for (const n of (await fs.readdir(f.dir).catch(() => [] as string[])).filter((x) => x.endsWith('.json'))) {
      try {
        const j = (await readJson(path.join(f.dir, n))) as { system?: unknown }
        if (j?.system !== 'pf2e') continue
        const r = Pf2eClassSchema.safeParse(j)
        if (r.success) extra.push(r.data)
        else problems.push(`${f.scope} classes/${n}: ${r.error.issues[0]?.message}`)
      } catch {
        // not a class file
      }
    }
  }
  const ids = new Set(extra.map((c) => c.id))
  return { data: { ...cache.data, classes: [...cache.data.classes.filter((c) => !ids.has(c.id)), ...extra] }, problems }
}

/** For tests. */
export function forgetPf2eCache(): void {
  cache = null
  pool = null
}

// ---------------------------------------------------------------- the library's feats and spells

let pool: { lib: RulesLibrary; feats: LibraryPick[]; spells: LibraryPick[] } | null = null

const lvl = (v: unknown): number => {
  const n = parseInt(String(v ?? '').replace('–', '-'), 10)
  return Number.isFinite(n) ? n : 0
}

/** Feats and spells, one per name (Remaster books over legacy ones). */
async function libraryPools(lib: RulesLibrary | null): Promise<{ feats: LibraryPick[]; spells: LibraryPick[] }> {
  if (!lib || lib.family !== 'pf2e') return { feats: [], spells: [] }
  if (pool && pool.lib === lib) return pool
  const all = await lib.all()
  const pick = (kind: string): LibraryPick[] => {
    const by = new Map<string, RulesEntry>()
    for (const e of all) {
      if (e.kind !== kind || e.legacy) continue
      const k = e.name.toLowerCase()
      const old = by.get(k)
      // A pre-Remaster copy loses to a Remaster one.
      if (!old || ((old as { preRemaster?: boolean }).preRemaster && !(e as { preRemaster?: boolean }).preRemaster)) by.set(k, e)
    }
    return [...by.values()].map((e) => ({
      name: e.name,
      level: lvl(e.level),
      book: e.book,
      summary: e.summary,
      traits: e.traits,
      featType: Array.isArray(e.featType) ? (e.featType as unknown as string[]) : e.featType ? [String(e.featType)] : undefined,
      actions: e.actions,
      traditions: e.traditions,
      rarity: e.rarity
    }))
  }
  pool = { lib, feats: pick('feat'), spells: pick('spell') }
  return pool
}

const ACTIONS: Record<string, string> = { 'one-action': '1', 'two-actions': '2', 'three-actions': '3', reaction: 'reaction', 'free-action': 'free' }
const actionText = (a?: string): string | undefined =>
  a ? a.replace(/\[([a-z-]+)\]/g, (_m, x: string) => ACTIONS[x] ?? x).replace(/\bTO\b/g, 'to').replace(/\s+/g, ' ').trim().slice(0, 30) : undefined

/** Full text of the feats and spells the picks name, read before the change. */
async function lookupsFor(lib: RulesLibrary | null, names: string[]): Promise<Pf2eLookups> {
  const feats = new Map<string, { text: string; ref?: string }>()
  const spells = new Map<string, { level: number; actions?: string; traits?: string[]; text?: string }>()
  if (lib && lib.family === 'pf2e') {
    const { feats: fp, spells: sp } = await libraryPools(lib)
    const all = await lib.all()
    for (const n of new Set(names.map((x) => x.trim()).filter(Boolean))) {
      const k = n.toLowerCase()
      const e = all.find((x) => !x.legacy && x.name.toLowerCase() === k && (x.kind === 'feat' || x.kind === 'spell'))
      if (!e) continue
      let text = e.summary ?? ''
      if (e.path) {
        const md = await lib.readSrd(e.path)
        if (md) text = md.split(/\r?\n/).filter((l) => !l.startsWith('# ') && !l.startsWith('Source:')).join('\n').trim()
      }
      const page = e.locator === 'line' ? (e as { printedPage?: number }).printedPage : e.pdfPage
      const ref = `${e.book}${page ? ` p. ${page}` : ''}`
      if (e.kind === 'feat' && fp.some((f) => f.name.toLowerCase() === k)) feats.set(k, { text: text.slice(0, 3500), ref })
      const s = sp.find((x) => x.name.toLowerCase() === k)
      if (e.kind === 'spell' && s) spells.set(k, { level: s.level, actions: actionText(s.actions), traits: s.traits, text: text.slice(0, 1900) })
    }
  }
  return { feat: (n) => feats.get(n.toLowerCase()), spell: (n) => spells.get(n.toLowerCase()) }
}

function pickedNames(slots: Slot[], picks: Picks): string[] {
  const out: string[] = []
  for (const s of slots) {
    if (s.kind !== 'feat' && s.kind !== 'spells' && !s.feat) continue
    const v = picks[s.key]
    out.push(...(Array.isArray(v) ? v : typeof v === 'string' ? [v] : []))
  }
  return out
}

function sheetOf(t: Table, id: string): Sheet {
  const s = t.sheets.find(id)
  if (!s) throw new TableError(`There is no sheet "${id}".`)
  return s
}

const nice = (err: unknown): never => {
  if (err instanceof Pf2eBuildError) throw new TableError(err.message)
  throw err
}

// ---------------------------------------------------------------- views for the window and the GM


/** Does this sheet have a 2e build the wizard can level? */
export function pf2eMode(s: Sheet, data: Pf2eData): 'build' | 'level' {
  return buildRecord(s) || classFor(s, data) ? 'level' : 'build'
}

/** What the wizard shows now: a level-up plan, or the builder's pages. `mode` forces the builder for a rebuild. */
export async function pf2eView(t: Table, rules: RulesLibrary | null, sheetId: string, picks: Picks, mode?: 'build' | 'level'): Promise<Pf2eWizardView> {
  const s = sheetOf(t, sheetId)
  const { data, problems } = await loadPf2eData(t)
  const { feats, spells } = await libraryPools(rules)
  const m = mode ?? pf2eMode(s, data)
  try {
    if (m === 'build') {
      const b = planBuild(data, picks)
      return { mode: 'build', sheetName: s.name, level: 1, build: { ...b, slots: fillOptions(b.slots, feats, spells) }, ...(problems.length ? { problems } : {}) }
    }
    const cls = classFor(s, data)
    if (!cls) throw new TableError(`No 2e class file matches "${String(s.values.class_name ?? '')}". Build the character with the wizard first.`)
    const plan = planLevelUp(s, cls, data, picks)
    const taken = [...s.features.map((f) => f.name), ...s.spells.map((x) => x.name)]
    return { mode: 'level', sheetName: s.name, level: plan.level, plan: { ...plan, slots: fillOptions(plan.slots, feats, spells, taken) }, ...(problems.length ? { problems } : {}) }
  } catch (err) {
    return nice(err)
  }
}

/** Work out the change (shared by preview and apply). */
async function compute(t: Table, rules: RulesLibrary | null, s: Sheet, picks: Picks, mode: 'build' | 'level', strict: boolean) {
  const { data } = await loadPf2eData(t)
  const { feats, spells } = await libraryPools(rules)
  try {
    if (mode === 'build') {
      const slots = fillOptions(planBuild(data, picks).slots, feats, spells)
      const look = await lookupsFor(rules, pickedNames(slots, picks))
      return applyBuild(s, data, slots, picks, look, strict)
    }
    const cls = classFor(s, data)
    if (!cls) throw new TableError('No 2e class file for this sheet.')
    const taken = [...s.features.map((f) => f.name), ...s.spells.map((x) => x.name)]
    const slots = fillOptions(planLevelUp(s, cls, data, picks).slots, feats, spells, taken)
    const look = await lookupsFor(rules, pickedNames(slots, picks))
    return applyLevelUp(s, cls, data, slots, picks, look, strict)
  } catch (err) {
    return nice(err)
  }
}

export async function pf2ePreview(t: Table, rules: RulesLibrary | null, sheetId: string, picks: Picks, mode: 'build' | 'level'): Promise<{ lines: string[]; hpGain: number }> {
  const r = await compute(t, rules, sheetOf(t, sheetId), picks, mode, true)
  return { lines: r.lines, hpGain: r.hpGain }
}

/** The player's button: one change, one Undo, one event for the GM. */
export async function pf2ePlayerApply(t: Table, rules: RulesLibrary | null, sheetId: string, picks: Picks, mode: 'build' | 'level'): Promise<{ lines: string[]; hpGain: number }> {
  const s = sheetOf(t, sheetId)
  if (s.kind !== 'pc') throw new TableError(`${s.name}'s sheet is run by the GM, so the GM levels it up.`)
  return applyTo(t, rules, s, picks, mode, true, 'player')
}

/** The GM's tool: the same, for any sheet; feats outside the lists are allowed (homebrew, archetypes the lists miss). */
export async function pf2eGmApply(t: Table, rules: RulesLibrary | null, sheetId: string, picks: Picks, mode: 'build' | 'level'): Promise<{ lines: string[]; hpGain: number; name: string }> {
  const s = sheetOf(t, sheetId)
  const r = await applyTo(t, rules, s, picks, mode, false, 'gm')
  return { ...r, name: t.sheets.find(sheetId)?.name ?? s.name }
}

async function applyTo(t: Table, rules: RulesLibrary | null, s: Sheet, picks: Picks, mode: 'build' | 'level', strict: boolean, who: 'player' | 'gm') {
  // Work it out first (it reads the library), then change the sheet with the result.
  const r = await compute(t, rules, s, picks, mode, strict)
  const ch = await t.sheets.update(s.id, (cur) => {
    if (JSON.stringify(cur.values) !== JSON.stringify(s.values)) throw new TableError('The sheet changed meanwhile; open the wizard again.')
    return r.sheet
  })
  const what = mode === 'build' ? 'built a level 1 character' : `levelled up to ${r.sheet.values.level}`
  if (who === 'player') {
    const event = `${t.playerName} used the 2e ${mode === 'build' ? 'character builder' : 'Level up button'}. ${levelSummary(ch.after.name, r.lines)}`
    await t.sheetDone(ch, event, mode === 'build' ? 'build character' : `level up to ${r.sheet.values.level}`, `${ch.after.name} ${what}.`)
  }
  return { lines: r.lines, hpGain: r.hpGain }
}

/** For the GM's get_class: a class file in short. */
export function describeClass(cls: Pf2eClass): string {
  const lines = [`${cls.name} (${cls.book ?? ''}${cls.page ? ` p. ${cls.page}` : ''})${cls.preRemaster ? ' — pre-Remaster' : ''}`, `HP ${cls.hp} + Con per level. Key attribute: ${cls.keyAttribute.join(' or ')}.`]
  if (cls.choice) lines.push(`${cls.choice.name}: ${cls.choice.options.map((o) => o.name).join(', ')}.`)
  for (const l of cls.levels) {
    const f = l.features.map((x) => x.name).join(', ')
    const r = Object.entries(l.ranks ?? {})
      .map(([k, v]) => `${k} ${['U', 'T', 'E', 'M', 'L'][v ?? 0]}`)
      .join(', ')
    if (f || r) lines.push(`${l.level}: ${[f, r ? `(${r})` : ''].filter(Boolean).join(' ')}`)
  }
  return lines.join('\n')
}
