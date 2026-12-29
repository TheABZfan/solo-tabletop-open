import { promises as fs } from 'node:fs'
import path from 'node:path'
import { houseRule } from './houseRules'
import { kindHpRoll } from '../shared/houseRules'
import type { Table } from './table'
import type { RulesLibrary } from './rules'
import { TableError } from './jsonStore'
import { atomicWriteJson } from './fileStore'
import { ClassFileSchema, featAbilities, classesSummary } from '../shared/classes'
import {
  LevelUpError,
  applyLevelUp,
  classLibrary,
  levelUpOptions,
  levelUpSummary,
  type ClassLibrary,
  type LevelUpOptions,
  type LevelUpPreview,
  type LevelUpView,
  type LevelUpRequest,
  type LevelUpResult,
  type Lookups,
  type Pick
} from '../shared/levelUp'
import type { Sheet } from '../shared/sheet'
import { eidolonClassOf, eidolonView, type EidolonView } from '../shared/eidolon'
import { EidolonPackSchema } from '../shared/eidolonRules'
import { levelledEidolon, writeEidolonLevel, type EidolonLevel } from './eidolonService'

// Levelling up on the main side: the class files (system, world, campaign), the rules lookups
// for feats, options and spells, the HP die thrown with the physics dice, and the change itself.

const systemCache = new Map<string, { file: string; json: unknown }[]>()

async function readFolder(dir: string, label: string, depth = 0): Promise<{ file: string; json: unknown }[]> {
  let names: import('node:fs').Dirent[]
  try {
    names = await fs.readdir(dir, { withFileTypes: true })
  } catch {
    return []
  }
  const out: { file: string; json: unknown }[] = []
  for (const n of names.sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, n.name)
    if (n.isDirectory() && depth < 2) out.push(...(await readFolder(full, `${label}/${n.name}`, depth + 1)))
    else if (n.isFile() && n.name.toLowerCase().endsWith('.json')) {
      const file = `${label}/${n.name}`
      try {
        out.push({ file, json: JSON.parse(await fs.readFile(full, 'utf8')) })
      } catch (err) {
        out.push({ file, json: { broken: (err as Error).message } })
      }
    }
  }
  return out
}

/** Every class file the campaign can use. The system's own files are read once; the world's and campaign's each time. */
export async function loadClasses(t: Table): Promise<ClassLibrary> {
  const files: { file: string; json: unknown }[] = []
  for (const f of t.classFolders()) {
    if (f.scope === 'system') {
      let got = systemCache.get(f.dir)
      if (!got) {
        got = await readFolder(f.dir, 'system')
        systemCache.set(f.dir, got)
      }
      files.push(...got)
    } else files.push(...(await readFolder(f.dir, f.scope)))
  }
  t.sheets.classes = classLibrary(files)
  return t.sheets.classes
}

/** For tests: forget the cached system class files. */
export function forgetClassCache(): void {
  systemCache.clear()
}

const short = (s: string | undefined, n = 1500): string | undefined => (s ? (s.length > n ? `${s.slice(0, n)}…` : s) : undefined)

/** Read what the picks name from the rules library, so the engine can add their text. */
export async function lookupsFor(rules: RulesLibrary | null, opts: LevelUpOptions, picks: Record<string, Pick>): Promise<Lookups> {
  const feats = new Map<string, { text?: string; page?: string; abilities?: ReturnType<typeof featAbilities> }>()
  const options = new Map<string, { text?: string; page?: string }>()
  const spells = new Map<string, Record<string, unknown>>()
  if (rules) {
    for (const c of opts.choices ?? []) {
      const p = picks[c.key]
      if (!p) continue
      if (!Array.isArray(p) && 'feat' in p && p.feat) {
        const hit = await rules.lookup(p.feat, 'feat')
        if (hit && hit.name.toLowerCase() === p.feat.toLowerCase()) {
          const body = hit.text ?? hit.summary
          feats.set(p.feat.toLowerCase(), { text: short(hit.summary ?? hit.text), page: hit.page, abilities: featAbilities(body) })
        }
      }
      if (!Array.isArray(p)) continue
      if (c.kind === 'option' && c.tag) {
        for (const n of p) {
          if (c.options?.some((o) => o.name.toLowerCase() === n.toLowerCase())) continue
          const hit = await rules.lookup(n, 'class-feature-option')
          if (hit && hit.name.toLowerCase() === n.toLowerCase()) options.set(n.toLowerCase(), { text: short(hit.summary ?? hit.text), page: hit.page })
        }
      }
      if (c.kind === 'spell' || c.kind === 'cantrip') {
        for (const n of p) {
          const info = await rules.spellInfo(n)
          if (info && info.name.toLowerCase() === n.toLowerCase()) {
            const { book: _book, ...rest } = info
            spells.set(n.toLowerCase(), rest)
          }
        }
      }
    }
  }
  return {
    feat: (n) => feats.get(n.toLowerCase()) ?? null,
    option: (n) => options.get(n.toLowerCase()) ?? null,
    spell: (n) => (spells.get(n.toLowerCase()) as never) ?? null
  }
}

// ---------------------------------------------------------------- the HP die

interface HpRoll {
  classId: string
  /** The total level it was thrown for. */
  level: number
  roll: number
}

/** Thrown HP dice, kept until the level is taken (so closing and reopening the wizard can't throw again). */
const hpRolls = new WeakMap<Table, Map<string, HpRoll>>()

function rollsOf(t: Table): Map<string, HpRoll> {
  let m = hpRolls.get(t)
  if (!m) hpRolls.set(t, (m = new Map()))
  return m
}

const totalLevel = (s: Sheet): number => Number(s.values.level ?? 0) || 0

/** The HP die already thrown for this sheet's next level, if any. */
export function pendingHpRoll(t: Table, sheetId: string): HpRoll | null {
  const s = t.sheets.find(sheetId)
  const r = rollsOf(t).get(sheetId)
  if (!s || !r || r.level !== totalLevel(s) + 1) return null
  return r
}

function sheetFor(t: Table, sheetId: string): Sheet {
  const s = t.sheets.find(sheetId)
  if (!s) throw new TableError(`There is no sheet "${sheetId}".`)
  if (!t.sheets.system) throw new TableError('This campaign has no sheet layout.')
  return s
}

/** What the wizard shows: the classes on offer, and for a class what its next level brings. */
export async function levelUpView(t: Table, sheetId: string, req: { classId?: string; picks?: Record<string, Pick>; classes?: LevelUpRequest['classes'] }): Promise<LevelUpView> {
  const s = sheetFor(t, sheetId)
  const lib = await loadClasses(t)
  const o: LevelUpView = levelUpOptions(s, t.sheets.system!, lib, req)
  const r = pendingHpRoll(t, sheetId)
  if (r && o.classId && r.classId === o.classId) o.hpRoll = r.roll
  if (lib.problems.length) o.problems = lib.problems
  return o
}

/** Throw the HP die with the physics dice, once per level. */
export async function rollLevelUpHp(t: Table, sheetId: string, classId: string): Promise<number> {
  const s = sheetFor(t, sheetId)
  if (s.kind !== 'pc') throw new TableError(`${s.name}'s sheet is run by the GM, so the GM levels it up.`)
  const old = pendingHpRoll(t, sheetId)
  if (old && old.classId === classId) return old.roll
  const lib = await loadClasses(t)
  const cls = lib.get(classId) ?? lib.find(classId, 'class')
  if (!cls) throw new TableError(`There is no class file for "${classId}".`)
  const die = cls.hitDie ?? 'd8'
  const [rec] = await t.roll([{ formula: `1${die}`, reason: `${s.name}: hit points for level ${totalLevel(s) + 1} (${cls.name})` }], 'player')
  // House rule: a poor roll counts as one below average.
  const roll = houseRule(t, 'levelHp') ? kindHpRoll(rec.total, Number(die.slice(1))) : rec.total
  rollsOf(t).set(sheetId, { classId: cls.id, level: totalLevel(s) + 1, roll })
  return roll
}

function niceErr(err: unknown): never {
  if (err instanceof LevelUpError) throw new TableError(err.message)
  throw err
}

/** Work out the level without changing anything (the review page). */
export async function previewLevelUp(t: Table, rules: RulesLibrary | null, sheetId: string, req: LevelUpRequest): Promise<LevelUpPreview> {
  const s = sheetFor(t, sheetId)
  const lib = await loadClasses(t)
  const fixed = withThrownHp(t, lib, sheetId, req)
  const opts = levelUpOptions(s, t.sheets.system!, lib, fixed)
  const look = await lookupsFor(rules, opts, fixed.picks ?? {})
  try {
    const r = applyLevelUp(s, t.sheets.system!, lib, fixed, look)
    const e = levelledEidolon(t, lib, s, r.sheet, req.eidolon, { strict: true })
    return { lines: r.lines, kept: r.kept, hpGain: r.hpGain, summary: classesSummary(r.sheet.classes ?? []), ...(e ? { eidolon: e.lines } : {}) }
  } catch (err) {
    niceErr(err)
  }
}

/** The wizard's Eidolon page: the Eidolon before and after this level, with what its new points can buy. Null: no Eidolon, or nothing changes. */
export async function levelUpEidolon(t: Table, rules: RulesLibrary | null, sheetId: string, req: LevelUpRequest): Promise<EidolonView | null> {
  const s = sheetFor(t, sheetId)
  const lib = await loadClasses(t)
  const fixed = withThrownHp(t, lib, sheetId, req)
  const opts = levelUpOptions(s, t.sheets.system!, lib, fixed)
  if (!lib.get(opts.classId!)?.eidolon && !eidolonClassOf(s, lib)) return null
  const look = await lookupsFor(rules, opts, fixed.picks ?? {})
  try {
    const e = levelledEidolon(t, lib, s, applyLevelUp(s, t.sheets.system!, lib, fixed, look).sheet, req.eidolon, { strict: false })
    return e && eidolonView(e.sheet, e.record, e.ctx, e.was)
  } catch (err) {
    niceErr(err)
  }
}

/** The player can't choose their own number: a "roll" uses the die thrown on the table for this level and class. */
function withThrownHp(t: Table, lib: ClassLibrary, sheetId: string, req: LevelUpRequest): LevelUpRequest {
  if (req.hp.mode !== 'roll') return req
  const r = pendingHpRoll(t, sheetId)
  const cls = lib.get(req.classId) ?? lib.find(req.classId, 'class')
  if (!r || r.classId !== cls?.id) throw new TableError('Throw the hit point die first (or take the fixed amount).')
  return { ...req, hp: { mode: 'roll', roll: r.roll } }
}

/** The player takes the level: one change on their sheet, one Undo, one event for the GM. */
export async function playerLevelUp(t: Table, rules: RulesLibrary | null, sheetId: string, req: LevelUpRequest): Promise<{ lines: string[]; kept: string[]; hpGain: number }> {
  const s = sheetFor(t, sheetId)
  if (s.kind !== 'pc') throw new TableError(`${s.name}'s sheet is run by the GM, so the GM levels it up.`)
  const lib = await loadClasses(t)
  const fixed = withThrownHp(t, lib, sheetId, req)
  const opts = levelUpOptions(s, t.sheets.system!, lib, fixed)
  const look = await lookupsFor(rules, opts, fixed.picks ?? {})
  let result: LevelUpResult | null = null
  // The Eidolon's new aspects are checked before anything is written.
  let eid: EidolonLevel | null = null
  try {
    eid = levelledEidolon(t, lib, s, applyLevelUp(s, t.sheets.system!, lib, fixed, look).sheet, req.eidolon, { strict: true })
  } catch (err) {
    niceErr(err)
  }
  const ch = await t.sheets.update(s.id, (cur) => {
    try {
      result = applyLevelUp(cur, t.sheets.system!, lib, fixed, look)
    } catch (err) {
      niceErr(err)
    }
    return result!.sheet
  })
  const r = result as unknown as LevelUpResult
  rollsOf(t).delete(s.id)
  const more = eid ? [await writeEidolonLevel(t, eid)] : []
  const bond = eid?.lines.length ? ` ${eid.lines.join('; ')}.` : ''
  const classes = ch.after.classes ?? []
  const mc = opts.multiclass ? opts.classChoices.find((c) => c.id === opts.classId) : undefined
  const warn = mc && !mc.ok ? ` (multiclass requirement not met: ${mc.why}; the player went ahead anyway, check it's allowed)` : ''
  const how = fixed.hp.mode === 'roll' ? ` HP die thrown: ${fixed.hp.roll}.` : ' Took the fixed HP.'
  const event = `${t.playerName} used the Level up button. ${levelUpSummary(s.name, r, classes)}${bond}${warn}${how}`
  const label = `level up to ${classesSummary(classes)}`
  await t.sheetDone(ch, event, label, `${s.name} levelled up: ${classesSummary(classes)} (+${r.hpGain} HP).${eid ? ` ${eid.sheet.name} grew with ${s.name}.` : ''}`, undefined, more)
  return { lines: [...r.lines, ...(eid?.lines ?? [])], kept: r.kept, hpGain: r.hpGain }
}

// ---------------------------------------------------------------- the GM's class files

/** Write (or replace) a class or subclass file in the campaign's or world's classes folder, after checking it. */
export async function writeClassFile(t: Table, scope: 'campaign' | 'world', json: unknown): Promise<{ file: string; cls: { id: string; name: string; kind: string }; problems: string[] }> {
  // A campaign's own Eidolon aspects and forms, laid over a class's.
  if ((json as { kind?: unknown } | null)?.kind === 'eidolon') {
    const p = EidolonPackSchema.safeParse(json)
    if (!p.success) throw new TableError(`Those Eidolon rules don't fit the format: ${p.error.issues.slice(0, 6).map((i) => `${i.path.join('.') || '(top)'}: ${i.message}`).join('; ')}`)
    const lib0 = await loadClasses(t)
    if (!lib0.get(p.data.parent)?.eidolon) throw new TableError(`"${p.data.parent}" isn't a class with an Eidolon here.`)
    if (lib0.get(p.data.id)) throw new TableError(`"${p.data.id}" is a class already. Give these rules an id of their own.`)
    return writeInto(t, scope, p.data)
  }
  const parsed = ClassFileSchema.safeParse(json)
  if (!parsed.success) throw new TableError(`That class file doesn't fit the format: ${parsed.error.issues.slice(0, 6).map((i) => `${i.path.join('.') || '(top)'}: ${i.message}`).join('; ')}`)
  const cls = parsed.data
  const lib0 = await loadClasses(t)
  if (cls.kind === 'subclass') {
    const parent = cls.parent ? lib0.get(cls.parent) : undefined
    if (!parent || parent.kind !== 'class') throw new TableError(`A subclass needs "parent": the id of its class (for example "fighter"). "${cls.parent ?? ''}" isn't a class here.`)
  }
  return writeInto(t, scope, cls)
}

async function writeInto<T extends { id: string; name: string; kind: string }>(t: Table, scope: 'campaign' | 'world', cls: T): Promise<{ file: string; cls: T; problems: string[] }> {
  const folder = t.classFolders().find((f) => f.scope === scope)
  if (!folder) throw new TableError(scope === 'world' ? "This campaign isn't linked to a world." : 'No campaign folder.')
  await fs.mkdir(folder.dir, { recursive: true })
  await atomicWriteJson(path.join(folder.dir, `${cls.id}.json`), cls)
  const lib = await loadClasses(t)
  // Eidolons in play follow the new rules at once.
  await t.sheets.followRules()
  return { file: `${scope}/classes/${cls.id}.json`, cls, problems: lib.problems.filter((p) => p.includes(cls.id) || p.includes(cls.name)) }
}
