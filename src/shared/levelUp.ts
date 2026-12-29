/**
 * The level-up engine: what a new level brings (from the class files) and the sheet after it.
 * It knows no class by itself. No Node, no DOM: the window, the main process and the GM's
 * level_up tool all use it.
 */
import { evalFormula, findIn, followFormulas, makeCalc, slugId, type Feature, type Resource, type Sheet, type SheetClass, type Spell, type SystemSheet, type Tweaks } from './sheet'
import {
  ABILITIES,
  ABILITY_NAMES,
  ClassFileSchema,
  castingOf,
  classesSummary,
  columnAt,
  columnNumber,
  fixedHp,
  guessClasses,
  maxSpellLevel,
  skillKey,
  skillName,
  slotsFor,
  type Ability,
  type ChoiceKind,
  type ClassAtLevel,
  type ClassChoice,
  type ClassFile,
  type ClassResource
} from './classes'
import { EidolonPackSchema, mergePack, type EidolonPack, type EidolonRecord } from './eidolonRules'
import { cantripDice, cantripTemplate, leadingDice, scalesByDice, usesFollowProficiency } from './dndScaling'

export class LevelUpError extends Error {}

// ---------------------------------------------------------------- the class library

export interface ClassLibrary {
  all: ClassFile[]
  get(id: string): ClassFile | undefined
  /** Find a class or subclass by id or name. */
  find(ref: string, kind?: 'class' | 'subclass'): ClassFile | undefined
  subclassesOf(classId: string): ClassFile[]
  problems: string[]
}

export function classLibrary(files: { file: string; json: unknown }[]): ClassLibrary {
  const byId = new Map<string, ClassFile>()
  const packs: EidolonPack[] = []
  const problems: string[] = []
  for (const f of files) {
    if ((f.json as { kind?: unknown } | null)?.kind === 'eidolon') {
      const p = EidolonPackSchema.safeParse(f.json)
      if (p.success) packs.push(p.data)
      else problems.push(`${f.file}: ${p.error.issues.slice(0, 3).map((i) => `${i.path.join('.') || 'file'}: ${i.message}`).join('; ')}`)
      continue
    }
    const r = ClassFileSchema.safeParse(f.json)
    if (!r.success) {
      problems.push(`${f.file}: ${r.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join('.') || 'file'}: ${i.message}`)
        .join('; ')}`)
      continue
    }
    // Later files win (campaign over world over built-in).
    byId.set(r.data.id, r.data)
  }
  // A campaign's own aspects and forms go over the class's Eidolon rules.
  for (const p of packs) {
    const cls = byId.get(p.parent)
    if (!cls?.eidolon) {
      problems.push(`${p.name}: there is no class "${p.parent}" with an Eidolon to change.`)
      continue
    }
    const m = mergePack(cls.eidolon, p)
    problems.push(...m.problems)
    byId.set(cls.id, { ...cls, eidolon: m.rules })
  }
  const all = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name))
  const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  return {
    all,
    problems,
    get: (id) => byId.get(id),
    find: (ref, kind) => {
      const k = norm(ref)
      const pool = all.filter((c) => !kind || c.kind === kind)
      return byId.get(ref) && (!kind || byId.get(ref)!.kind === kind) ? byId.get(ref) : (pool.find((c) => norm(c.name) === k) ?? pool.find((c) => norm(c.id) === k))
    },
    subclassesOf: (classId) => all.filter((c) => c.kind === 'subclass' && c.parent === classId)
  }
}

// ---------------------------------------------------------------- what the wizard shows

export interface ChoiceView extends ClassChoice {
  /** Key for the pick: "<class or subclass id>:<level>:<feature #>:<choice #>". */
  key: string
  /** The feature it belongs to. */
  feature: string
  /** Spell choices: the class whose list it is, and the highest level allowed. */
  list?: string
  maxSpellLevel?: number
  /** Subclass choices: the subclasses to pick from. */
  subclasses?: { id: string; name: string; source: string; summary?: string }[]
  /** Options the class file itself lists (Invocations with text). */
  options?: { name: string; text?: string; page?: string; level?: number }[]
  /** Skill and expertise choices: the skills you can pick. */
  skills?: string[]
}

export interface FeatureView {
  name: string
  text?: string
  page?: string
  /** "Fighter 14" or "Champion 3". */
  source: string
  marker?: boolean
  /** Already on the sheet (it won't be added twice). */
  have?: boolean
}

export type Pick = string[] | { asi: Partial<Record<Ability, number>> } | { feat: string; ability?: Ability | null }

export interface LevelUpRequest {
  /** The class to gain a level in (id or name). */
  classId: string
  hp: { mode: 'fixed' } | { mode: 'roll'; roll: number }
  picks?: Record<string, Pick>
  /** The classes the player confirmed for an old sheet (written to the sheet with this level). */
  classes?: SheetClass[]
  /** A Summoner's Eidolon with this level's new aspects. */
  eidolon?: EidolonRecord
}

export interface LevelUpOptions {
  sheetName: string
  /** The classes as they stand (guessed for an old sheet). */
  classes: SheetClass[]
  /** The classes were guessed from the subtitle: ask the player to confirm them. */
  guessed: boolean
  /** Classes on offer: the current ones, then the rest (multiclassing), with whether the requirement is met. */
  classChoices: { id: string; name: string; source: string; current: boolean; level: number; ok: boolean; why?: string }[]
  /** Everything below is for `classId`, when given. */
  classId?: string
  className?: string
  newClassLevel?: number
  newTotalLevel?: number
  multiclass?: boolean
  hitDie?: string
  fixedHp?: number
  conMod?: number
  hpBonus?: number
  features?: FeatureView[]
  choices?: ChoiceView[]
  /** Things to tell the player (requirements, house rules, unfinished class files). */
  notes?: string[]
}


function classesOf(sheet: Sheet, lib: ClassLibrary, given?: SheetClass[]): { classes: SheetClass[]; guessed: boolean } {
  if (given?.length) return { classes: given, guessed: false }
  if (sheet.classes?.length) return { classes: sheet.classes, guessed: false }
  return { classes: guessClasses(sheet, lib.all), guessed: true }
}

function atLevel(c: SheetClass, lib: ClassLibrary, level = c.level): ClassAtLevel | null {
  const cls = lib.get(c.id)
  if (!cls) return null
  const sub = c.subclass ? lib.get(c.subclass) : undefined
  return { cls, sub, level }
}

/** The spell list a class file carries for `list` ("Summoner"), if any. */
function ownSpellList(lib: ClassLibrary, list: string | undefined): Record<string, string[]> | undefined {
  if (!list) return undefined
  const f = lib.all.find((x) => x.spellList && (x.spellcasting?.list ?? x.name).toLowerCase() === list.toLowerCase())
  return f?.spellList
}

/** The level of `name` on a class file's own list. */
function ownSpellLevel(own: Record<string, string[]> | undefined, name: string): number | undefined {
  for (const [l, names] of Object.entries(own ?? {})) if (names.some((n) => n.toLowerCase() === name.toLowerCase())) return Number(l)
  return undefined
}

/** Multiclass requirement: 13 in the primary abilities of the new class (and, by the rules, of the current ones). */
function meetsPrimary(cls: ClassFile, score: (a: Ability) => number): { ok: boolean; why?: string } {
  const prim = cls.primary ?? []
  if (!prim.length) return { ok: true }
  const good = prim.filter((a) => score(a) >= 13)
  const ok = cls.primaryMode === 'any' ? good.length > 0 : good.length === prim.length
  if (ok) return { ok: true }
  const names = prim.map((a) => `${ABILITY_NAMES[a]} 13`)
  return { ok: false, why: `${cls.name} needs ${cls.primaryMode === 'any' ? names.join(' or ') : names.join(' and ')}` }
}

/** The features (with their choices) a class level brings: the class's and, if chosen, the subclass's. */
function levelFeatures(cls: ClassFile, sub: ClassFile | undefined, level: number, picks: Record<string, Pick>, lib: ClassLibrary): { features: FeatureView[]; choices: ChoiceView[]; sub?: ClassFile } {
  const features: FeatureView[] = []
  const choices: ChoiceView[] = []
  let chosenSub = sub
  const add = (file: ClassFile) => {
    const list = file.levels[String(level)] ?? []
    list.forEach((f, fi) => {
      features.push({ name: f.name, text: f.text, page: f.page, source: `${file.name} ${level}`, marker: f.marker })
      ;(f.choices ?? []).forEach((c, ci) => {
        const key = `${file.id}:${level}:${fi}:${ci}`
        const v: ChoiceView = { ...c, key, feature: f.name }
        if (c.kind === 'subclass') {
          v.subclasses = lib.subclassesOf(cls.id).map((s) => ({ id: s.id, name: s.name, source: s.source, summary: s.summary }))
          const p = picks[key]
          if (Array.isArray(p) && p[0]) chosenSub = lib.get(p[0]) ?? lib.find(p[0], 'subclass')
        }
        if (c.kind === 'option' && c.tag) v.options = (file.options?.[c.tag] ?? cls.options?.[c.tag] ?? []).filter((o) => !o.level || o.level <= level)
        choices.push(v)
      })
    })
  }
  add(cls)
  // A subclass picked at this very level brings its features of this level too.
  if (chosenSub && chosenSub.parent === cls.id) add(chosenSub)
  return { features, choices, sub: chosenSub }
}

export function levelUpOptions(sheet: Sheet, sys: SystemSheet, lib: ClassLibrary, req: { classId?: string; picks?: Record<string, Pick>; classes?: SheetClass[] } = {}): LevelUpOptions {
  const { classes, guessed } = classesOf(sheet, lib, req.classes)
  const calc = makeCalc(sheet, sys)
  const score = (a: Ability): number => calc.num(a)
  const currentOk = classes.every((c) => {
    const f = lib.get(c.id)
    return !f || meetsPrimary(f, score).ok
  })
  const classChoices = lib.all
    .filter((c) => c.kind === 'class')
    .map((c) => {
      const cur = classes.find((x) => x.id === c.id)
      const m = cur ? { ok: true } : meetsPrimary(c, score)
      const why = cur ? undefined : !m.ok ? m.why : !currentOk ? 'your current classes need 13 in their primary abilities to multiclass' : undefined
      return { id: c.id, name: c.name, source: c.source, current: !!cur, level: cur?.level ?? 0, ok: !!cur || (m.ok && currentOk), ...(why ? { why } : {}) }
    })
    .sort((a, b) => Number(b.current) - Number(a.current) || a.name.localeCompare(b.name))
  const out: LevelUpOptions = { sheetName: sheet.name, classes, guessed, classChoices }
  if (!req.classId) return out
  const cls = lib.get(req.classId) ?? lib.find(req.classId, 'class')
  if (!cls || cls.kind !== 'class') throw new LevelUpError(`There is no class file for "${req.classId}".`)
  const cur = classes.find((c) => c.id === cls.id)
  const newClassLevel = (cur?.level ?? 0) + 1
  if (newClassLevel > 20) throw new LevelUpError(`${sheet.name} is already a level 20 ${cls.name}.`)
  const total = classes.reduce((n, c) => n + c.level, 0)
  if (!classes.length) throw new LevelUpError('The wizard levels up a character who has a class already. Choose the first class with the GM (session zero), or write it on the sheet.')
  const sub = cur?.subclass ? lib.get(cur.subclass) : undefined
  const picks = req.picks ?? {}
  const lf = levelFeatures(cls, sub, newClassLevel, picks, lib)
  const notes: string[] = []
  const multiclass = !cur
  if (multiclass) {
    const ch = classChoices.find((c) => c.id === cls.id)
    if (ch && !ch.ok) notes.push(`Multiclassing: ${ch.why}. You can still go ahead if the GM allows it.`)
    if (cls.multiclass?.training) notes.push(`As a multiclass ${cls.name} you gain: ${cls.multiclass.training}`)
    if (cls.multiclass?.note) notes.push(cls.multiclass.note)
  }
  if (cls.notes) notes.push(cls.notes)
  if (lf.sub?.notes && lf.sub !== sub) notes.push(lf.sub.notes)
  else if (sub?.notes) notes.push(sub.notes)
  const tweaks = sheet.tweaks
  if (tweaks?.note) notes.push(`House rules: ${tweaks.note}`)
  // Multiclass skill choice.
  if (multiclass && cls.multiclass?.skills?.choose) {
    lf.choices.unshift({
      kind: 'skill',
      count: cls.multiclass.skills.choose,
      label: `Choose ${cls.multiclass.skills.choose === 1 ? 'a skill' : `${cls.multiclass.skills.choose} skills`} (multiclassing into ${cls.name})`,
      from: cls.multiclass.skills.from,
      key: `${cls.id}:mc:0:0`,
      feature: `Multiclass ${cls.name}`
    })
  }
  // Fill in what each choice can pick from.
  const after: ClassAtLevel = { cls, sub: lf.sub, level: newClassLevel }
  for (const c of lf.choices) {
    if (c.kind === 'skill') c.skills = (c.from?.length ? c.from : undefined)?.map((n) => skillKey(n)).filter((k): k is string => !!k) ?? allSkills()
    if (c.kind === 'skill') c.skills = c.skills!.filter((k) => !(Number(sheet.values[`prof_${k}`] ?? 0) >= 1))
    if (c.kind === 'expertise') {
      const base = (c.from?.length ? c.from.map((n) => skillKey(n)).filter((k): k is string => !!k) : allSkills()) as string[]
      // Skills you have (or pick this level) without Expertise yet.
      const picked = lf.choices.filter((x) => x.kind === 'skill').flatMap((x) => (Array.isArray(picks[x.key]) ? (picks[x.key] as string[]) : []))
      c.skills = base.filter((k) => (Number(sheet.values[`prof_${k}`] ?? 0) === 1 || picked.includes(k)) && Number(sheet.values[`prof_${k}`] ?? 0) < 2)
    }
    if (c.kind === 'spell' || c.kind === 'cantrip') {
      const cast = castingOf(after, tweaks)
      c.list = c.list ?? cast?.sc.list ?? cast?.owner.name ?? cls.name
      if (c.kind === 'cantrip') c.maxSpellLevel = 0
      else c.maxSpellLevel = c.maxSpellLevel ?? Math.max(1, maxSpellLevel(after, tweaks))
      // A class file that carries its own list (homebrew): offer exactly those spells, minus the ones on the sheet.
      const own = ownSpellList(lib, c.list)
      if (own && !c.from?.length) {
        const lo = c.kind === 'cantrip' ? 0 : 1
        c.from = Object.entries(own)
          .filter(([l]) => Number(l) >= lo && Number(l) <= c.maxSpellLevel!)
          .flatMap(([, names]) => names)
          .filter((n) => !findIn(sheet.spells, n))
      }
    }
  }
  const have = (name: string): boolean => {
    const base = name.replace(/\s*\(.*\)$/, '').toLowerCase()
    return sheet.features.some((f) => f.name.replace(/\s*\(.*\)$/, '').toLowerCase() === base)
  }
  for (const f of lf.features) if (!f.marker && have(f.name)) f.have = true
  if (!lf.features.length) notes.push(`The ${cls.name} class file has nothing for level ${newClassLevel}.`)
  const conMod = calc.num('con_mod')
  return {
    ...out,
    classes,
    classId: cls.id,
    className: cls.name,
    newClassLevel,
    newTotalLevel: total + 1,
    multiclass,
    hitDie: cls.hitDie ?? 'd8',
    fixedHp: fixedHp(cls.hitDie ?? 'd8'),
    conMod,
    hpBonus: tweaks?.hpPerLevel ?? 0,
    features: lf.features,
    choices: lf.choices,
    notes
  }
}

function allSkills(): string[] {
  return ['acrobatics', 'animal_handling', 'arcana', 'athletics', 'deception', 'history', 'insight', 'intimidation', 'investigation', 'medicine', 'nature', 'perception', 'performance', 'persuasion', 'religion', 'sleight_of_hand', 'stealth', 'survival']
}

// ---------------------------------------------------------------- doing it

/** Texts the engine can't know by itself: feats, options and spells from the rules library. */
export interface Lookups {
  feat?: (name: string) => { text?: string; page?: string; abilities?: Ability[] } | null
  option?: (name: string, tag?: string) => { text?: string; page?: string } | null
  spell?: (name: string) => Partial<Spell> | null
}

export interface LevelUpResult {
  sheet: Sheet
  /** The changes in words (review page, GM event). */
  lines: string[]
  /** Things kept as they were, and why. */
  kept: string[]
  hpGain: number
}

const keepOf = (t: Tweaks | undefined): Set<string> => new Set((t?.keep ?? []).map((k) => k.toLowerCase()))

export function resourceMax(r: ClassResource, cls: ClassFile, level: number, sheet: Sheet, sys: SystemSheet): number {
  if ((r.from ?? 1) > level) return 0
  if (Array.isArray(r.max)) return columnNumber(r.max[level - 1])
  if (cls.columns && columnAt(cls, r.max, level) !== null) return columnNumber(columnAt(cls, r.max, level))
  const calc = makeCalc(sheet, sys)
  try {
    return Math.max(0, evalFormula(r.max.replace(/\{\s*class_level\s*\}/g, String(level)), calc))
  } catch {
    return 0
  }
}

export function resetFor(r: ClassResource, level: number): Resource['reset'] {
  let reset = r.reset
  for (const x of r.resetAt ?? []) if (level >= x.from) reset = x.reset
  return reset
}

function newId(list: { id: string }[], name: string): string {
  const base = slugId(name)
  let id = base
  for (let n = 2; list.some((x) => x.id.toLowerCase() === id); n++) id = `${base}-${n}`
  return id
}

function pickList(p: Pick | undefined): string[] {
  return Array.isArray(p) ? p.map((x) => String(x).trim()).filter(Boolean) : []
}

/**
 * The sheet after one level, with every change in words. Throws LevelUpError when a pick is
 * missing or doesn't fit. The level-1 hit points of a new class are never given (multiclassing
 * uses the later-level amount).
 */
export function applyLevelUp(sheet: Sheet, sys: SystemSheet, lib: ClassLibrary, req: LevelUpRequest, look: Lookups = {}): LevelUpResult {
  const opts = levelUpOptions(sheet, sys, lib, { classId: req.classId, picks: req.picks, classes: req.classes })
  const cls = lib.get(opts.classId!)!
  const picks = req.picks ?? {}
  const s: Sheet = structuredClone(sheet)
  const lines: string[] = []
  const kept: string[] = []
  const keep = keepOf(s.tweaks)
  const calc0 = makeCalc(sheet, sys)
  const newLevel = opts.newClassLevel!
  const tweaks = s.tweaks

  // ---- classes and level
  const classes = opts.classes.map((c) => ({ ...c }))
  let mine = classes.find((c) => c.id === cls.id)
  if (!mine) {
    mine = { id: cls.id, name: cls.name, level: 0 }
    classes.push(mine)
  }
  mine.level = newLevel
  const subChoice = opts.choices!.find((c) => c.kind === 'subclass')
  if (subChoice) {
    const id = pickList(picks[subChoice.key])[0]
    const sub = id ? (lib.get(id) ?? lib.find(id, 'subclass')) : undefined
    if (!sub || sub.parent !== cls.id) throw new LevelUpError(`Choose your ${cls.name} subclass.`)
    mine.subclass = sub.id
    mine.subclassName = sub.name
    lines.push(`Subclass: ${sub.name}`)
  }
  s.classes = classes
  const total = classes.reduce((n, c) => n + c.level, 0)
  const oldTotal = total - 1
  s.values = { ...s.values, level: total }
  lines.push(`${cls.name} level ${newLevel} (character level ${total})`)
  if (s.subtitle && /Level\s+\d+/i.test(s.subtitle)) s.subtitle = s.subtitle.replace(/Level\s+\d+/i, `Level ${total}`)
  if (opts.multiclass && cls.multiclass?.training) {
    const tr = typeof s.values.training === 'string' ? s.values.training : ''
    s.values.training = `${tr}${tr ? ' ' : ''}(${cls.name}: ${cls.multiclass.training})`.slice(0, 2000)
  }

  // ---- choices
  const cap20 = tweaks?.abilityMax ?? 20
  const raise = (a: Ability, n: number, max: number, why: string) => {
    const before = Number(s.values[a] ?? 10)
    const after = Math.min(max, before + n)
    if (after === before) throw new LevelUpError(`${ABILITY_NAMES[a]} is already ${before}, the most it can be.`)
    s.values[a] = after
    lines.push(`${ABILITY_NAMES[a]} ${before} → ${after} (${why})`)
  }
  const addFeature = (f: Omit<Feature, 'id'>) => {
    const base = f.name.replace(/\s*\(.*\)$/, '').toLowerCase()
    if (s.features.some((x) => x.name.replace(/\s*\(.*\)$/, '').toLowerCase() === base)) {
      kept.push(`${f.name} is already on the sheet.`)
      return
    }
    if (keep.has(f.name.toLowerCase())) {
      kept.push(`${f.name}: kept as it is (house rule).`)
      return
    }
    s.features.push({ ...f, text: f.text?.slice(0, 4000), id: newId(s.features, f.name) } as Feature)
    lines.push(`New feature: ${f.name}`)
  }
  const appendTo = (featureName: string, text: string) => {
    const f = findIn(s.features, featureName)
    if (f) f.text = `${f.text ?? ''}${f.text ? '\n' : ''}${text}`.slice(0, 4000)
    else s.features.push({ id: newId(s.features, featureName), name: featureName, source: `${cls.name} ${newLevel}`, text } as Feature)
  }
  const featFeature = (name: string, source: string): { abilities?: Ability[] } => {
    const info = look.feat?.(name) ?? null
    addFeature({ name, source, kind: 'trait', text: [info?.text, info?.page ? `(${info.page})` : ''].filter(Boolean).join(' ') || undefined } as Feature)
    return { abilities: info?.abilities }
  }

  for (const c of opts.choices!) {
    const p = picks[c.key]
    const list = pickList(p)
    const need = c.count ?? 1
    const what = `${c.feature}: ${c.label}`
    if (c.kind === 'subclass') continue
    if (c.kind === 'asi' || c.kind === 'feat') {
      if (!p || Array.isArray(p)) {
        if (c.optional) continue
        throw new LevelUpError(`${what}: choose ${c.kind === 'asi' ? 'ability increases or a feat' : 'a feat'}.`)
      }
      if ('asi' in p) {
        if (c.kind !== 'asi') throw new LevelUpError(`${what}: choose a feat.`)
        const ups = Object.entries(p.asi).filter(([, n]) => n) as [Ability, number][]
        const sum = ups.reduce((n, [, v]) => n + v, 0)
        if (sum !== 2 || ups.some(([a, n]) => !ABILITIES.includes(a) || n < 1 || n > 2)) throw new LevelUpError('Ability Score Improvement: +2 to one ability, or +1 to two.')
        for (const [a, n] of ups) raise(a, n, cap20, 'Ability Score Improvement')
        appendTo('Ability Score Improvement', `Level ${total}: ${ups.map(([a, n]) => `${ABILITY_NAMES[a]} +${n}`).join(', ')}`)
      } else {
        const name = p.feat.trim()
        if (!name) throw new LevelUpError(`${what}: choose a feat.`)
        const boon = c.featCategory === 'Epic Boon'
        const info = featFeature(name, `Feat (${cls.name} ${newLevel})`)
        if (p.ability) {
          if (info.abilities?.length && !info.abilities.includes(p.ability)) throw new LevelUpError(`${name} raises ${info.abilities.map((a) => ABILITY_NAMES[a]).join(' or ')}.`)
          raise(p.ability, 1, boon ? 30 : cap20, name)
        }
      }
      continue
    }
    if (!list.length && c.optional) continue
    // When fewer skills can be picked than the feature grants (all already chosen), take what there is.
    const avail = (c.kind === 'skill' || c.kind === 'expertise') && c.skills ? Math.min(need, c.skills.length) : need
    if (list.length !== avail) throw new LevelUpError(`${what}: choose ${avail}.`)
    if (new Set(list.map((x) => x.toLowerCase())).size !== list.length) throw new LevelUpError(`${what}: choose ${need} different ones.`)
    switch (c.kind as ChoiceKind) {
      case 'skill':
      case 'expertise': {
        for (const k of list) {
          const key = skillKey(k) ?? k
          if (!c.skills?.includes(key)) throw new LevelUpError(`${what}: ${skillName(key)} can't be picked here.`)
          const v = c.kind === 'skill' ? 1 : 2
          s.values[`prof_${key}`] = Math.max(Number(s.values[`prof_${key}`] ?? 0), v)
          lines.push(`${skillName(key)}: ${c.kind === 'skill' ? 'proficient' : 'Expertise'}`)
        }
        break
      }
      case 'option': {
        if (c.tag) {
          for (const n of list) {
            const own = c.options?.find((o) => o.name.toLowerCase() === n.toLowerCase())
            const info = own ?? look.option?.(n, c.tag) ?? null
            addFeature({ name: n, source: `${cls.name} ${newLevel} (${c.tag})`, text: [info?.text, info?.page ? `(${info.page})` : ''].filter(Boolean).join(' ') || undefined } as Feature)
          }
        } else {
          if (c.from?.length && list.some((n) => !c.from!.some((f) => f.toLowerCase() === n.toLowerCase()))) throw new LevelUpError(`${what}: pick from ${c.from.join(', ')}.`)
          appendTo(c.feature, `Chosen: ${list.join(', ')}.`)
          lines.push(`${c.feature}: ${list.join(', ')}`)
        }
        break
      }
      case 'cantrip':
      case 'spell': {
        for (const n of list) {
          if (findIn(s.spells, n)) {
            kept.push(`${n} is already on the sheet.`)
            continue
          }
          if (c.from?.length && !c.from.some((f) => f.toLowerCase() === n.toLowerCase())) throw new LevelUpError(`${n} isn't on the ${c.list ?? cls.name} list for this choice.`)
          const info = look.spell?.(n) ?? null
          const level = c.kind === 'cantrip' ? 0 : Math.min(9, Math.max(0, Number(info?.level ?? ownSpellLevel(ownSpellList(lib, c.list), n) ?? 1)))
          if (c.kind === 'spell' && c.maxSpellLevel !== undefined && level > c.maxSpellLevel) throw new LevelUpError(`${n} is a level ${level} spell; you can choose up to level ${c.maxSpellLevel}.`)
          const sp = {
            name: n,
            level,
            concentration: !!info?.concentration,
            ritual: !!info?.ritual,
            prepared: true,
            ...(info?.school ? { school: info.school } : {}),
            ...(info?.castingTime ? { castingTime: info.castingTime } : {}),
            ...(info?.range ? { range: info.range } : {}),
            ...(info?.components ? { components: info.components } : {}),
            ...(info?.duration ? { duration: info.duration } : {}),
            notes: `${c.list ?? cls.name} spell, from ${c.feature} (${cls.name} ${newLevel}).`
          }
          s.spells.push({ ...sp, id: newId(s.spells, n) } as Spell)
          lines.push(`New ${c.kind === 'cantrip' ? 'cantrip' : 'spell'}: ${n}`)
        }
        break
      }
      case 'text': {
        appendTo(c.feature, `Level ${total}: ${list.join(', ')}`)
        lines.push(`${c.feature}: ${list.join(', ')}`)
        break
      }
    }
  }

  // ---- features
  for (const f of opts.features!) {
    if (f.marker) continue
    if (f.have) {
      kept.push(`${f.name} is already on the sheet.`)
      continue
    }
    // Features that are only a choice host (ASI) are recorded by their choice.
    if (/^Ability Score Improvement$|^Epic Boon$/i.test(f.name)) continue
    const text = [f.text, f.page ? `(${f.page})` : ''].filter(Boolean).join(' ')
    addFeature({ name: f.name, source: f.source, text: text || undefined } as Feature)
  }

  // ---- hit points (after ability changes: a higher Con raises every level)
  const calc1 = makeCalc(s, sys)
  const die = cls.hitDie ?? 'd8'
  const dieSize = Number(die.slice(1))
  let base: number
  if (req.hp.mode === 'roll') {
    if (!Number.isInteger(req.hp.roll) || req.hp.roll < 1 || req.hp.roll > dieSize) throw new LevelUpError(`A ${die} can't roll ${req.hp.roll}.`)
    base = req.hp.roll
  } else base = fixedHp(die)
  const con1 = calc1.num('con_mod')
  const con0 = calc0.num('con_mod')
  const bonus = tweaks?.hpPerLevel ?? 0
  const levelHp = Math.max(1, base + con1) + bonus
  const retro = (con1 - con0) * oldTotal
  const gain = levelHp + retro
  s.hp = { ...s.hp, max: Math.max(0, s.hp.max + gain), current: Math.max(0, s.hp.current + gain) }
  lines.push(
    `Max HP ${sheet.hp.max} → ${s.hp.max} (+${gain}: ${req.hp.mode === 'roll' ? `rolled ${base}` : `${base} fixed`} ${con1 >= 0 ? '+' : '−'} ${Math.abs(con1)} Con${bonus ? ` + ${bonus} house rule` : ''}${retro ? `, ${retro > 0 ? '+' : '−'}${Math.abs(retro)} for the new Con modifier on earlier levels` : ''})`
  )

  // ---- hit dice
  if (!keep.has('hit dice')) {
    const hd = s.resources.find((r) => r.kind === 'hitdie' && r.die === die) ?? (s.resources.filter((r) => r.kind === 'hitdie').length === 1 && !s.resources.find((r) => r.kind === 'hitdie')!.die ? s.resources.find((r) => r.kind === 'hitdie') : undefined)
    if (hd) {
      lines.push(`${hd.name} ${hd.max} → ${hd.max + 1}`)
      hd.max += 1
      hd.current += 1
      hd.die = die
    } else {
      const first = !s.resources.some((r) => r.kind === 'hitdie')
      const name = first ? 'Hit dice' : `Hit dice (${die})`
      // A sheet with no hit dice at all gets one per level of this class.
      const n = first ? newLevel : 1
      s.resources.push({ id: newId(s.resources, name), name, kind: 'hitdie', die, current: n, max: n, reset: 'long' })
      lines.push(`New: ${name} 1`)
    }
  } else kept.push('Hit dice: kept as they are (house rule).')

  // ---- counters of every class (a new level, or new ability scores, can change them)
  const ats = classes.map((c) => atLevel(c, lib)).filter((x): x is ClassAtLevel => !!x)
  for (const a of ats) {
    for (const file of [a.cls, a.sub].filter((x): x is ClassFile => !!x)) {
      for (const r of file.resources ?? []) {
        const max = resourceMax(r, file, a.level, s, sys)
        if (max <= 0) continue
        const ex = findIn(s.resources, r.name)
        if (keep.has(r.name.toLowerCase())) {
          if (!ex || ex.max !== max) kept.push(`${r.name}: kept as it is (house rule).`)
          continue
        }
        const reset = resetFor(r, a.level)
        if (!ex) {
          s.resources.push({ id: newId(s.resources, r.name), name: r.name, kind: r.kind, current: max, max, reset, ...(r.die ? { die: r.die } : {}), ...(r.shortRegain ? { shortRegain: r.shortRegain } : {}), ...(r.notes ? { notes: r.notes } : {}) } as Resource)
          lines.push(`New: ${r.name} ${max} (${reset === 'none' ? 'never resets' : `back on a ${reset === 'short' ? 'Short or Long Rest' : reset === 'long' ? 'Long Rest' : reset}`})`)
          continue
        }
        if (r.shortRegain && !ex.shortRegain) {
          ex.shortRegain = r.shortRegain
          lines.push(`${ex.name}: ${r.shortRegain === 'half' ? 'half (rounded up) comes' : r.shortRegain === 1 ? 'one use comes' : `${r.shortRegain} uses come`} back on a Short Rest`)
        }
        if (max < ex.max) {
          kept.push(`${r.name}: your sheet has ${ex.max}, the class table says ${max}. Kept at ${ex.max}.`)
          continue
        }
        if (max > ex.max) {
          lines.push(`${ex.name} ${ex.max} → ${max}`)
          ex.current = Math.max(0, ex.current + (max - ex.max))
          ex.max = max
        }
        if (ex.reset !== reset && (r.resetAt ?? []).some((x) => x.from === a.level)) {
          lines.push(`${ex.name} now comes back on a ${reset === 'short' ? 'Short Rest' : 'Long Rest'}`)
          ex.reset = reset
        }
      }
    }
  }

  // ---- spell slots (never lowered: a lower table number is reported, not applied)
  if (!keep.has('slots')) {
    const { slots, pact } = slotsFor(ats, tweaks)
    slots.forEach((n, i) => {
      const lvl = i + 1
      const ex = s.resources.find((r) => r.kind === 'slot' && r.level === lvl)
      if (!ex) {
        s.resources.push({ id: newId(s.resources, `slots-${lvl}`), name: `Level ${lvl} slots`, kind: 'slot', level: lvl, current: n, max: n, reset: 'long' })
        lines.push(`New: level ${lvl} spell slots ${n}`)
      } else if (n > ex.max) {
        lines.push(`Level ${lvl} spell slots ${ex.max} → ${n}`)
        ex.current += n - ex.max
        ex.max = n
      } else if (n < ex.max) kept.push(`Level ${lvl} slots: your sheet has ${ex.max}, the table says ${n}. Kept at ${ex.max}.`)
    })
    if (pact) {
      const ex = s.resources.find((r) => r.kind === 'pact')
      if (!ex) {
        s.resources.push({ id: newId(s.resources, 'pact-slots'), name: 'Pact slots', kind: 'pact', level: pact.level, current: pact.count, max: pact.count, reset: 'short' })
        lines.push(`New: ${pact.count} pact slot${pact.count > 1 ? 's' : ''} (level ${pact.level})`)
      } else {
        if (pact.count > ex.max || pact.level > (ex.level ?? 0)) lines.push(`Pact slots ${ex.max} × level ${ex.level ?? '?'} → ${Math.max(pact.count, ex.max)} × level ${Math.max(pact.level, ex.level ?? 0)}`)
        if (pact.count > ex.max) {
          ex.current += pact.count - ex.max
          ex.max = pact.count
        }
        if (pact.level > (ex.level ?? 0)) ex.level = pact.level
      }
    }
    // A first casting class sets the spellcasting ability if the sheet has none.
    const cast = castingOf({ cls, sub: lib.get(mine.subclass ?? '') ?? undefined, level: newLevel }, tweaks)
    if (cast && !s.values.spell_ability && sys.fields.spell_ability) {
      s.values.spell_ability = cast.sc.ability
      lines.push(`Spellcasting ability: ${ABILITY_NAMES[cast.sc.ability]}`)
    }
  } else kept.push('Spell slots: kept as they are (house rule).')

  // ---- what grows with the character, whatever the class: cantrip dice and Proficiency Bonus counters
  if (sys.computed.cantrip_dice) {
    const was = cantripDice(oldTotal)
    const cantrips = new Set(s.spells.filter((x) => x.level === 0).map((x) => x.name.toLowerCase()))
    const follow = (name: string, damage: string | undefined): string | null =>
      damage && scalesByDice(name) && leadingDice(damage) === was ? cantripTemplate(damage) : null
    for (const sp of s.spells) {
      if (sp.level !== 0) continue
      const d = follow(sp.name, sp.damage)
      if (!d) continue
      sp.damage = d
      lines.push(`${sp.name} damage now follows your level (${cantripDice(total)} dice)`)
    }
    for (const a of s.actions) {
      if (!cantrips.has(a.name.toLowerCase())) continue
      const d = follow(a.name, a.damage)
      if (d) a.damage = d
    }
  }
  for (const r of s.resources) {
    if (r.maxFrom || r.kind === 'slot' || r.kind === 'pact' || r.kind === 'hitdie' || !usesFollowProficiency(r.name) || keep.has(r.name.toLowerCase())) continue
    r.maxFrom = 'prof'
    lines.push(`${r.name} uses now follow your Proficiency Bonus`)
  }
  followFormulas(s, sys)

  const prof0 = calc0.num('prof')
  const prof1 = makeCalc(s, sys).num('prof')
  if (prof1 !== prof0) lines.push(`Proficiency bonus +${prof0} → +${prof1}`)
  return { sheet: s, lines, kept, hpGain: gain }
}

/** One line for the GM and the table log. */
export function levelUpSummary(sheetName: string, r: LevelUpResult, classes: SheetClass[]): string {
  return `${sheetName} levelled up: ${classesSummary(classes)}. ${r.lines.join('; ')}.${r.kept.length ? ` Kept as they were: ${r.kept.join(' ')}` : ''}`
}

// ---------------------------------------------------------------- for the window

/** What the wizard shows (LevelUpOptions plus what the app knows). */
export interface LevelUpView extends LevelUpOptions {
  /** The HP die already thrown for this level. */
  hpRoll?: number
  /** Class files that couldn't be read. */
  problems?: string[]
}

/** The review page: the changes in words. */
export interface LevelUpPreview {
  lines: string[]
  kept: string[]
  hpGain: number
  /** "Fighter 14 (Champion)". */
  summary: string
  /** What the level does to the Summoner's Eidolon. */
  eidolon?: string[]
}

export type LevelUpReply<T> = { ok: true; value: T } | { ok: false; error: string }
