import { z } from 'zod'
import { slugId, type Action, type Feature, type Item, type Resource, type Sheet, type Spell } from './sheet'
import {
  PF2E_ATTRS,
  PF2E_ATTR_NAMES,
  PF2E_SKILLS,
  RANK_KEYS,
  RANK_KEY_NAMES,
  blastDice,
  cantripCount,
  ordinal,
  skillCap,
  skillLabel,
  spellSlots,
  type KineticData,
  type Pf2eAncestry,
  type Pf2eAttr,
  type Pf2eBackground,
  type Pf2eClass,
  type Pf2eData,
  type Pf2eVersatile,
  type RankKey,
  type Ranks
} from './pf2eClasses'
import { RANK_NAMES } from './gameSystems'

// The 2e level-up wizard and level 1 builder. Pure: the main process supplies the class files, feat and spell
// lists from the rules library, and writes the sheet. One "plan" says what a level (or a new character) asks for; the
// window and the GM answer it with picks; "apply" checks the picks and gives the new sheet.

export class Pf2eBuildError extends Error {}

export type Picks = Record<string, string | string[]>

export interface SlotOption {
  value: string
  label: string
  note?: string
}

/** One question the wizard asks. */
export interface Slot {
  key: string
  kind: 'option' | 'multi' | 'feat' | 'text' | 'spells'
  label: string
  help?: string
  /** For multi, feat lists and spells: how many. */
  count?: number
  optional?: boolean
  /** Page of the builder this belongs to. */
  page?: 'origins' | 'class' | 'attributes' | 'skills' | 'feats' | 'finish'
  /** Choices must all differ (boost sets). */
  distinct?: boolean
  options?: SlotOption[]
  /** Feat slot filter (the main process lists the library's feats that fit into `options`). */
  feat?: FeatFilter
  /** Spell slot filter. */
  spells?: { tradition?: string; maxRank: number; cantrips?: boolean }
}

export interface FeatFilter {
  /** Feat types (library featType), any of. */
  types: string[]
  /** And it must have one of these traits. */
  traits?: string[]
  maxLevel: number
  /** Archetype feats count too (class feat slots from 2nd level). */
  archetype?: boolean
  /** Kineticist: impulse feats only for these kinetic elements (a composite impulse needs all of its elements). */
  elements?: string[]
}

const KINETIC_ELEMENTS = ['air', 'earth', 'fire', 'metal', 'water', 'wood']

/** A feat or spell as the library lists it. */
export interface LibraryPick {
  name: string
  level: number
  book: string
  summary?: string
  traits?: string[]
  featType?: string[]
  actions?: string
  traditions?: string[]
  rarity?: string
}

/** Full text for feats and spells picked, from the library (main process). */
export interface Pf2eLookups {
  feat?: (name: string) => { text: string; ref?: string } | undefined
  spell?: (name: string) => { level: number; actions?: string; traits?: string[]; text?: string } | undefined
}

/** What the wizard keeps on the sheet (sheet.pf2e) so later levels know the build. */
export const BuildRecordSchema = z.object({
  classId: z.string().min(1).max(64),
  option: z.string().max(80).optional(),
  ancestry: z.string().max(64).optional(),
  heritage: z.string().max(80).optional(),
  background: z.string().max(80).optional(),
  ancestryHp: z.number().int().min(0).max(30).optional(),
  /** Extra HP per level (Toughness and the like; the GM sets it). */
  hpPerLevel: z.number().int().min(0).max(10).optional(),
  tradition: z.string().max(20).optional(),
  elements: z.array(z.string().max(20)).max(6).optional(),
  junctions: z.array(z.string().max(60)).max(30).optional(),
  /** Attributes holding half a boost (at +4 or more, two boosts make +1). */
  partial: z.array(z.enum(PF2E_ATTRS)).max(6).optional(),
  armor: z.enum(['none', 'light', 'medium', 'heavy']).optional(),
  levels: z.array(z.object({ level: z.number().int().min(1).max(20), picks: z.record(z.string().max(60), z.union([z.string().max(200), z.array(z.string().max(200)).max(20)])) })).max(20).optional()
})
export type BuildRecord = z.infer<typeof BuildRecordSchema>

export function buildRecord(s: Sheet): BuildRecord | null {
  const r = BuildRecordSchema.safeParse((s as { pf2e?: unknown }).pf2e)
  return r.success ? r.data : null
}

const num = (v: unknown): number => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : 0)
const one = (p: Picks, k: string): string => {
  const v = p[k]
  return typeof v === 'string' ? v.trim() : Array.isArray(v) ? (v[0] ?? '').trim() : ''
}
const many = (p: Picks, k: string): string[] => {
  const v = p[k]
  return (Array.isArray(v) ? v : typeof v === 'string' && v ? [v] : []).map((x) => x.trim()).filter(Boolean)
}
/** Picks as kept on the sheet: only answered ones, trimmed. */
function cleanPicks(p: Picks): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {}
  for (const [k, v] of Object.entries(p)) {
    if (typeof v === 'string' && v.trim()) out[k.slice(0, 60)] = v.trim().slice(0, 200)
    else if (Array.isArray(v)) {
      const l = v.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, 200)).slice(0, 20)
      if (l.length) out[k.slice(0, 60)] = l
    }
  }
  return out
}
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
const attrOpts = (skip: string[] = []): SlotOption[] => PF2E_ATTRS.filter((a) => !skip.includes(a)).map((a) => ({ value: a, label: PF2E_ATTR_NAMES[a] }))

// ---------------------------------------------------------------- ranks

/** Rank changes a class (and its option) bring at a level. */
export function ranksAt(cls: Pf2eClass, level: number, option?: string): Ranks {
  const out: Ranks = { ...(level === 1 ? cls.initial.ranks : {}), ...(cls.levels.find((l) => l.level === level)?.ranks ?? {}) }
  const opt = cls.choice?.options.find((o) => o.name === option)
  const extra = opt?.ranks?.[String(level)]
  if (extra) for (const [k, v] of Object.entries(extra)) out[k as RankKey] = Math.max(out[k as RankKey] ?? 0, v ?? 0)
  return out
}

function applyRanks(values: Sheet['values'], ranks: Ranks, lines: string[]): void {
  for (const k of RANK_KEYS) {
    const want = ranks[k]
    if (want === undefined) continue
    const f = `${k}_rank`
    const cur = num(values[f])
    if (want > cur) {
      values[f] = want
      lines.push(`${cap(RANK_KEY_NAMES[k])}: ${RANK_NAMES[cur]} → ${RANK_NAMES[want]}`)
    }
  }
}

/** AC uses one rank: the one for the armor worn. */
function syncArmorRank(values: Sheet['values'], armor: BuildRecord['armor']): void {
  const key = armor === 'light' || armor === 'medium' || armor === 'heavy' ? armor : 'unarmored'
  values.armor_rank = num(values[`${key}_rank`])
}

// ---------------------------------------------------------------- feats

/** Slots for the feats a class level brings. */
function featSlots(cls: Pf2eClass, level: number, ancestryTraits: string[], page?: Slot['page'], elements?: string[]): Slot[] {
  const out: Slot[] = []
  const s = cls.schedule
  if (s.ancestryFeat.includes(level)) out.push({ key: 'ancestryFeat', kind: 'feat', label: `Ancestry feat (${ordinal(level)} level or lower)`, page, feat: { types: ancestryTraits, maxLevel: level } })
  if (s.classFeat.includes(level)) out.push({ key: 'classFeat', kind: 'feat', label: `${cls.name} feat (${ordinal(level)} level or lower)`, page, feat: { types: [cls.id], maxLevel: level, archetype: level >= 2, ...(cls.kinetic ? { elements: elements ?? [] } : {}) } })
  if (s.skillFeat.includes(level)) out.push({ key: 'skillFeat', kind: 'feat', label: `Skill feat (${ordinal(level)} level or lower)`, help: 'You must be trained in its skill.', page, feat: { types: ['skill'], maxLevel: level } })
  if (s.generalFeat.includes(level)) out.push({ key: 'generalFeat', kind: 'feat', label: `General feat (${ordinal(level)} level or lower)`, help: 'Skill feats count as general feats.', page, feat: { types: ['general'], maxLevel: level } })
  for (const [i, x] of (s.extra ?? []).filter((e) => e.level === level).entries()) {
    const types = x.kind === 'class' ? [cls.id] : [x.kind]
    out.push({ key: `extraFeat${i}`, kind: 'feat', label: x.name, help: x.note, page, feat: { types, traits: x.traits, maxLevel: level } })
  }
  return out
}

/** Does a library feat fit a slot? */
export function featFits(f: LibraryPick, filter: FeatFilter): boolean {
  if (f.level > filter.maxLevel) return false
  const types = (f.featType ?? []).map((t) => t.toLowerCase())
  const okType = filter.types.some((t) => types.includes(t.toLowerCase())) || (!!filter.archetype && types.includes('archetype'))
  if (!okType) return false
  const tr = (f.traits ?? []).map((t) => t.toLowerCase())
  if (filter.traits?.length && !filter.traits.some((t) => tr.includes(t.toLowerCase()))) return false
  if (filter.elements && tr.includes('impulse')) {
    const els = tr.filter((t) => KINETIC_ELEMENTS.includes(t))
    if (!els.length || !els.every((e) => filter.elements!.includes(e))) return false
  }
  return true
}

/** Fill feat and spell slots' options from the library lists. */
export function fillOptions(slots: Slot[], feats: LibraryPick[], spells: LibraryPick[], taken: string[] = []): Slot[] {
  const have = new Set(taken.map((t) => t.toLowerCase()))
  return slots.map((s) => {
    if (s.feat) {
      const opts = feats
        .filter((f) => featFits(f, s.feat!) && (!have.has(f.name.toLowerCase()) || /special|more than once/i.test(f.summary ?? '')))
        .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name))
        .map((f) => ({ value: f.name, label: `${f.name} (${f.level})`, note: f.summary ? f.summary.replace(/^Feat \d+;[^.]*\.\s*/, '').slice(0, 220) : undefined }))
      return { ...s, options: opts }
    }
    if (s.kind === 'spells' && s.spells) {
      const sp = s.spells
      const opts = spells
        .filter((x) => (sp.cantrips ? x.level === 0 || (x.traits ?? []).includes('cantrip') : x.level >= 1 && x.level <= sp.maxRank && !(x.traits ?? []).includes('cantrip')))
        .filter((x) => !sp.tradition || (x.traditions ?? []).includes(sp.tradition))
        .filter((x) => (x.rarity ?? 'common') === 'common')
        .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
        .map((x) => ({ value: x.name, label: sp.cantrips ? x.name : `${x.name} (${x.level})`, note: x.summary?.slice(0, 200) }))
      return { ...s, options: opts }
    }
    return s
  })
}

// ---------------------------------------------------------------- skills

interface SkillRow {
  key: string
  label: string
  rank: number
}
function skillRows(values: Sheet['values']): SkillRow[] {
  const out: SkillRow[] = PF2E_SKILLS.map((k) => ({ key: k, label: skillLabel(k), rank: num(values[`prof_${k}`]) }))
  for (const l of ['lore1', 'lore2']) {
    const name = String(values[`${l}_name`] ?? '').trim()
    if (name) out.push({ key: l, label: name, rank: num(values[`prof_${l}`]) })
  }
  return out
}

// ---------------------------------------------------------------- level-up plan

export interface Pf2eLevelPlan {
  classId: string
  className: string
  level: number
  hpGain: number
  /** Rank changes this level brings, as lines. */
  ranks: string[]
  features: { name: string; text?: string; ref?: string }[]
  slots: Slot[]
  notes: string[]
}

function sheetLevel(s: Sheet): number {
  return Math.max(1, Math.min(20, num(s.values.level) || 1))
}

function ancestryTraitsOf(rec: BuildRecord | null, data: Pf2eData, s: Sheet): string[] {
  const out = new Set<string>()
  const anc = data.ancestries.find((a) => a.id === rec?.ancestry || a.name.toLowerCase() === String(s.values.ancestry ?? '').toLowerCase())
  if (anc) out.add(anc.id)
  const her = String(rec?.heritage ?? s.values.heritage ?? '').toLowerCase()
  const v = data.versatile.find((x) => her.startsWith(x.name.toLowerCase()))
  if (v) {
    out.add(v.trait)
    if (v.id === 'aiuvarin') out.add('elf')
    if (v.id === 'dromaar') out.add('orc')
  }
  if (!out.size && s.values.ancestry) out.add(String(s.values.ancestry).toLowerCase())
  return [...out]
}

export function classFor(s: Sheet, data: Pf2eData): Pf2eClass | null {
  const rec = buildRecord(s)
  const want = (rec?.classId ?? String(s.values.class_name ?? '')).toLowerCase().trim()
  return data.classes.find((c) => c.id === want || c.name.toLowerCase() === want) ?? null
}

/** What the next level asks for. Picks matter for the kineticist's gate's threshold. */
export function planLevelUp(s: Sheet, cls: Pf2eClass, data: Pf2eData, picks: Picks = {}): Pf2eLevelPlan {
  const rec = buildRecord(s)
  const from = sheetLevel(s)
  if (from >= 20) throw new Pf2eBuildError(`${s.name} is already 20th level.`)
  const level = from + 1
  const option = rec?.option
  const rk = ranksAt(cls, level, option)
  const ranks = RANK_KEYS.filter((k) => rk[k] !== undefined && rk[k]! > num(s.values[`${k}_rank`])).map((k) => `${cap(RANK_KEY_NAMES[k])} → ${RANK_NAMES[rk[k]!]}`)
  const slots: Slot[] = []
  const notes: string[] = []
  if (cls.schedule.boosts.includes(level)) {
    slots.push({ key: 'boosts', kind: 'multi', count: 4, distinct: true, label: 'Attribute boosts: four different attributes', help: 'Each gives +1, or half of +1 if the attribute is already +4 or more (two halves make +1).', options: attrOpts() })
  }
  if (cls.schedule.skillIncrease.includes(level)) {
    const top = skillCap(level)
    const opts = skillRows(s.values)
      .filter((r) => r.rank < 4 && (r.rank === 0 || r.rank + 1 <= top))
      .map((r) => ({ value: r.key, label: `${r.label}: ${RANK_NAMES[r.rank]} → ${RANK_NAMES[r.rank + 1]}` }))
    slots.push({ key: 'skill', kind: 'option', label: 'Skill increase', help: top === 2 ? 'Become trained in a skill, or expert in one you are trained in.' : top === 3 ? 'Master needs expert first; you can reach master from 7th level.' : 'Legendary needs master first.', options: opts })
  }
  slots.push(...featSlots(cls, level, ancestryTraitsOf(rec, data, s), undefined, [...(rec?.elements ?? []), ...(one(picks, 'threshold') === 'fork' && one(picks, 'element') ? [one(picks, 'element')] : [])]))
  for (const [i, lc] of (cls.levelChoices ?? []).filter((x) => x.level === level).entries()) {
    const opts = lc.pickRank.keys
      .filter((k) => {
        const cur = num(s.values[`${k}_rank`])
        if (lc.pickRank.onlyAt !== undefined) return cur === lc.pickRank.onlyAt
        return cur < lc.pickRank.rank
      })
      .map((k) => ({ value: k, label: `${cap(RANK_KEY_NAMES[k])} → ${RANK_NAMES[lc.pickRank.rank]}` }))
    slots.push({ key: `rank${i}`, kind: 'option', label: lc.name, options: opts })
  }
  // Kineticist: gate's threshold.
  const k = cls.kinetic
  if (k && k.thresholds.includes(level)) kineticThreshold(k, rec, level, picks, slots)
  // Spells.
  const sc = cls.spellcasting
  if (sc && sc.table !== 'none') {
    const before = spellSlots(sc.table, from)
    const after = spellSlots(sc.table, level)
    const top = after.length
    const tradition = rec?.tradition ?? (sc.tradition === 'choice' ? undefined : sc.tradition)
    if (after.length > before.length) notes.push(`New spell rank: ${ordinal(after.length)}-rank spells.`)
    const added = after.reduce((n, x) => n + x, 0) - before.reduce((n, x) => n + x, 0)
    const newCantrips = cantripCount(cls, level) - cantripCount(cls, from)
    if (sc.repertoire && added > 0) slots.push({ key: 'spells', kind: 'spells', count: added, optional: true, label: `Add ${added} spell${added > 1 ? 's' : ''} to your repertoire`, help: `Rank ${top} or lower. You can also swap one old spell for another (tell the GM).`, spells: { tradition, maxRank: top } })
    if (sc.spellbook) slots.push({ key: 'spells', kind: 'spells', count: 2, optional: true, label: 'Add 2 spells to your spellbook', help: `Rank ${top} or lower.`, spells: { tradition, maxRank: top } })
    if (newCantrips > 0) slots.push({ key: 'cantrips', kind: 'spells', count: newCantrips, optional: true, label: `Learn ${newCantrips} more cantrip${newCantrips > 1 ? 's' : ''}`, spells: { tradition, maxRank: 0, cantrips: true } })
    if (sc.kind === 'prepared' && !sc.spellbook) notes.push('You prepare spells each day from your whole list; change the prepared spells on your sheet.')
  }
  if (cls.rankNote && RANK_KEYS.some((x) => rk[x] && ['simple', 'martial', 'advanced'].includes(x))) notes.push(cls.rankNote)
  const con = num(s.values.con) + (many(picks, 'boosts').includes('con') && num(s.values.con) < 4 ? 1 : 0)
  const hpGain = Math.max(1, cls.hp + con + (rec?.hpPerLevel ?? 0))
  const lv = cls.levels.find((l) => l.level === level)
  return { classId: cls.id, className: cls.name, level, hpGain, ranks, features: (lv?.features ?? []).map((f) => ({ name: f.name, text: f.text, ref: f.ref })), slots, notes }
}

const JUNCTIONS = ['critical', 'resistance', 'aura', 'skill', 'impulse'] as const
const JUNCTION_NAMES: Record<(typeof JUNCTIONS)[number], string> = { critical: 'Critical blast', resistance: 'Elemental resistance', aura: 'Aura junction', skill: 'Skill junction', impulse: 'Impulse junction' }

function kineticThreshold(k: KineticData, rec: BuildRecord | null, level: number, picks: Picks, slots: Slot[]): void {
  const els = rec?.elements ?? []
  slots.push({
    key: 'threshold',
    kind: 'option',
    label: "Gate's threshold",
    options: [
      { value: 'expand', label: 'Expand the portal', note: k.threshold.expand },
      { value: 'fork', label: 'Fork the path', note: k.threshold.fork }
    ]
  })
  const how = one(picks, 'threshold')
  if (how === 'fork') {
    const opts = Object.keys(k.elements).filter((e) => !els.includes(e))
    slots.push({ key: 'element', kind: 'option', label: 'New kinetic element', options: opts.map((e) => ({ value: e, label: cap(e) })) })
    const e = one(picks, 'element')
    slots.push({ key: 'thresholdFeat', kind: 'feat', label: `Impulse feat${e ? ` (${e})` : ''}, ${ordinal(level)} level or lower`, feat: { types: ['impulse'], traits: e ? [e] : els, elements: e ? [e] : els, maxLevel: level } })
  } else if (how === 'expand') {
    slots.push({ key: 'junctionElement', kind: 'option', label: 'Gate junction for which element', options: els.map((e) => ({ value: e, label: cap(e) })) })
    const e = one(picks, 'junctionElement') || els[0]
    const taken = new Set(rec?.junctions ?? [])
    const opts = JUNCTIONS.filter((j) => !taken.has(`${e}:${j}`)).map((j) => {
      const g = e ? k.elements[e]?.gate : undefined
      const note = !g ? undefined : j === 'critical' ? g.critical : j === 'resistance' ? `Resistance ${g.resistance} equal to your level while your aura is on (immunity at 17th).` : j === 'aura' ? g.aura : j === 'skill' ? `Trained in ${g.skill}, the ${g.skillFeat} feat, and a status bonus to ${g.skill} while your aura is on.` : k.elements[e]?.impulse
      return { value: j, label: JUNCTION_NAMES[j], note }
    })
    slots.push({ key: 'junction', kind: 'option', label: 'Gate junction', options: opts })
    slots.push({ key: 'thresholdFeat', kind: 'feat', label: `Impulse feat, ${ordinal(level)} level or lower`, help: els.length > 1 ? 'A composite impulse is allowed.' : 'If no impulse fits, any kineticist feat of your level or lower.', feat: { types: ['impulse', 'kineticist'], elements: els, maxLevel: level } })
  }
}

// ---------------------------------------------------------------- checking picks

/** Only the picks the plan asked for (a stale pick from an earlier page or level is ignored). */
function onlyAsked(slots: Slot[], p: Picks): Picks {
  const keys = new Set(slots.map((x) => x.key))
  return Object.fromEntries(Object.entries(p).filter(([k]) => keys.has(k)))
}

function checkSlots(slots: Slot[], picks: Picks, strict: boolean): string[] {
  const problems: string[] = []
  for (const s of slots) {
    if (s.kind === 'multi' || s.kind === 'spells') {
      const got = many(picks, s.key)
      if (s.kind === 'multi' && got.length !== (s.count ?? 1) && !s.optional) problems.push(`${s.label}: pick ${s.count}.`)
      if (s.kind === 'spells' && got.length > (s.count ?? 1)) problems.push(`${s.label}: at most ${s.count}.`)
      if (s.distinct && new Set(got).size !== got.length) problems.push(`${s.label}: each must be different.`)
      if (s.kind === 'multi' && s.options && got.some((g) => !s.options!.some((o) => o.value === g))) problems.push(`${s.label}: that isn't one of the choices.`)
      continue
    }
    const v = one(picks, s.key)
    if (!v) {
      if (!s.optional) problems.push(`${s.label}: not chosen yet.`)
      continue
    }
    if (s.kind === 'option' && s.options && !s.options.some((o) => o.value === v)) problems.push(`${s.label}: "${v}" isn't one of the choices.`)
    if (s.kind === 'feat' && strict && s.options && !s.options.some((o) => o.value.toLowerCase() === v.toLowerCase())) problems.push(`${s.label}: "${v}" isn't a feat that fits here.`)
  }
  return problems
}

// ---------------------------------------------------------------- applying a level

export interface Pf2eResult {
  sheet: Sheet
  lines: string[]
  hpGain: number
}

function addFeature(list: Feature[], f: { name: string; source: string; text?: string; kind?: string }): void {
  const base = slugId(f.name) || 'feature'
  let id = base
  for (let i = 2; list.some((x) => x.id === id); i++) id = `${base}-${i}`
  list.push({ id, name: f.name.slice(0, 80), source: f.source.slice(0, 60), ...(f.kind ? { kind: f.kind } : {}), ...(f.text ? { text: f.text.slice(0, 4000) } : {}) } as Feature)
}

function featFeature(list: Feature[], name: string, source: string, look: Pf2eLookups): void {
  const hit = look.feat?.(name)
  addFeature(list, { name, source, text: hit ? `${hit.text}${hit.ref ? ` (${hit.ref})` : ''}` : 'Not found in the library: check it with the GM.' })
}

function addSpells(list: Spell[], names: string[], look: Pf2eLookups, cantrip: boolean): string[] {
  const added: string[] = []
  for (const n of names) {
    if (list.some((x) => x.name.toLowerCase() === n.toLowerCase())) continue
    const m = look.spell?.(n)
    const base = slugId(n) || 'spell'
    let id = base
    for (let i = 2; list.some((x) => x.id === id); i++) id = `${base}-${i}`
    list.push({
      id,
      name: n.slice(0, 80),
      level: cantrip ? 0 : Math.max(1, Math.min(10, m?.level ?? 1)),
      ...(m?.actions ? { actions: m.actions.slice(0, 30) } : {}),
      ...(m?.traits?.length ? { traits: m.traits.slice(0, 20).map((t) => t.slice(0, 30)) } : {}),
      concentration: false,
      ritual: false,
      prepared: true,
      ...(m?.text ? { notes: m.text.slice(0, 2000) } : {})
    } as Spell)
    added.push(n)
  }
  return added
}

/** Spell slot counters for a level (one per rank), keeping what's been spent where it can. */
function syncSlots(res: Resource[], cls: Pf2eClass, level: number, lines: string[]): Resource[] {
  const sc = cls.spellcasting
  if (!sc || sc.table === 'none') return res
  const slots = spellSlots(sc.table, level)
  const out = res.filter((r) => r.kind !== 'slot')
  slots.forEach((n, i) => {
    if (n <= 0) return
    const rank = i + 1
    const old = res.find((r) => r.kind === 'slot' && r.level === rank)
    if (!old || old.max !== n) lines.push(`${ordinal(rank)}-rank spell slots: ${old?.max ?? 0} → ${n}`)
    const spent = old ? Math.max(0, old.max - old.current) : 0
    out.push({ id: old?.id ?? `slot-${rank}`, name: `${ordinal(rank)}-rank slots`, kind: 'slot', level: rank, max: n, current: Math.max(0, n - spent), reset: 'long' } as Resource)
  })
  return out
}

/** Elemental Blast actions for each kinetic element, with dice for the level. */
function syncBlasts(actions: Action[], k: KineticData, elements: string[], level: number): Action[] {
  const out = actions.filter((a) => !a.id.startsWith('blast-'))
  const n = blastDice(level)
  for (const e of elements) {
    const el = k.elements[e]
    if (!el) continue
    const other = el.types.slice(1)
    const notes = `Impulse attack (uses your class DC proficiency). 2 actions: add your Constitution modifier as a status bonus to damage. ${other.length ? `Or deal ${other.join(' or ')} damage. ` : ''}Multiple attack penalty applies.`
    out.push({ id: `blast-${e}-melee`, name: `Elemental Blast (${cap(e)}, melee)`, kind: 'melee', attack: 'class_dc - 10', damage: `${n}${el.die}+{str}`, damageType: el.types[0], range: 'reach 5 feet', notes } as Action)
    out.push({ id: `blast-${e}-ranged`, name: `Elemental Blast (${cap(e)}, ranged)`, kind: 'ranged', attack: 'class_dc - 10', damage: `${n}${el.die}`, damageType: el.types[0], range: `${el.range} feet`, notes } as Action)
  }
  return out
}

function boost(values: Sheet['values'], partial: Pf2eAttr[], a: Pf2eAttr): { partial: Pf2eAttr[]; line: string } {
  const cur = num(values[a])
  if (cur < 4) {
    values[a] = cur + 1
    return { partial, line: `${PF2E_ATTR_NAMES[a]} +${cur} → +${cur + 1}` }
  }
  if (partial.includes(a)) {
    values[a] = cur + 1
    return { partial: partial.filter((x) => x !== a), line: `${PF2E_ATTR_NAMES[a]} +${cur} → +${cur + 1} (second half-boost)` }
  }
  return { partial: [...partial, a], line: `${PF2E_ATTR_NAMES[a]} stays +${cur} (half a boost; the next one raises it)` }
}

/**
 * Take the next level. `slots` must be the plan's slots with options filled (fillOptions); `strict` (the player's window)
 * only allows feats from the lists, the GM may name others.
 */
export function applyLevelUp(s: Sheet, cls: Pf2eClass, data: Pf2eData, slots: Slot[], allPicks: Picks, look: Pf2eLookups, strict = true): Pf2eResult {
  const picks = onlyAsked(slots, allPicks)
  const plan = planLevelUp(s, cls, data, picks)
  const problems = checkSlots(slots, picks, strict)
  if (problems.length) throw new Pf2eBuildError(problems.join(' '))
  const rec: BuildRecord = buildRecord(s) ?? { classId: cls.id }
  const level = plan.level
  const values = { ...s.values }
  const lines: string[] = [`${cls.name} ${level}`]
  values.level = level
  let partial = [...(rec.partial ?? [])]
  const con0 = num(values.con)
  for (const a of many(picks, 'boosts') as Pf2eAttr[]) {
    const r = boost(values, partial, a)
    partial = r.partial
    lines.push(r.line)
  }
  // Ranks from the class, its option and level choices.
  applyRanks(values, ranksAt(cls, level, rec.option), lines)
  for (const [i, lc] of (cls.levelChoices ?? []).filter((x) => x.level === level).entries()) {
    const k = one(picks, `rank${i}`) as RankKey
    if (k) applyRanks(values, { [k]: lc.pickRank.rank }, lines)
  }
  syncArmorRank(values, rec.armor)
  const sk = one(picks, 'skill')
  if (sk) {
    const f = `prof_${sk}`
    const cur = num(values[f])
    values[f] = cur + 1
    const name = sk.startsWith('lore') ? String(values[`${sk}_name`] ?? sk) : skillLabel(sk)
    lines.push(`${name}: ${RANK_NAMES[cur]} → ${RANK_NAMES[cur + 1]}`)
  }
  // HP: class HP + Con each level; a higher Con also adds 1 HP for each earlier level.
  const conUp = num(values.con) - con0
  const hpGain = Math.max(1, cls.hp + num(values.con) + (rec.hpPerLevel ?? 0)) + conUp * (level - 1)
  const hp = { ...s.hp, max: s.hp.max + hpGain, current: s.hp.current + hpGain }
  lines.push(`Hit points +${hpGain} (max ${hp.max})`)
  const features = [...s.features]
  for (const f of plan.features) {
    if (/an improvement of a feature you already have/.test(f.text ?? '') && features.some((x) => x.name.toLowerCase() === f.name.toLowerCase())) continue
    addFeature(features, { name: f.name, source: `${cls.name} ${level}`, text: f.text ? `${f.text}${f.ref ? ` (${f.ref})` : ''}` : f.ref })
    lines.push(`New: ${f.name}`)
  }
  for (const sl of slots.filter((x) => x.kind === 'feat')) {
    const v = one(picks, sl.key)
    if (!v) continue
    featFeature(features, v, `${sl.label.replace(/ \(.*$/, '').replace(/, \d.*$/, '')} ${level}`, look)
    lines.push(`${sl.label.replace(/ \(.*$/, '')}: ${v}`)
  }
  let actions = [...s.actions]
  const next: BuildRecord = { ...rec, partial, levels: [...(rec.levels ?? []).filter((l) => l.level !== level), { level, picks: cleanPicks(picks) }] }
  // Kineticist threshold.
  if (cls.kinetic && one(picks, 'threshold')) {
    const k = cls.kinetic
    if (one(picks, 'threshold') === 'fork') {
      const e = one(picks, 'element')
      next.elements = [...(rec.elements ?? []), e]
      addFeature(features, { name: `Kinetic element: ${cap(e)}`, source: `Gate's threshold ${level}`, text: `${cap(e)} joins your kinetic elements. Elemental Blast: ${k.elements[e]?.die} ${k.elements[e]?.types.join(' or ')}, ${k.elements[e]?.range} feet.` })
      lines.push(`Fork the path: ${cap(e)}`)
    } else {
      const e = one(picks, 'junctionElement') || (rec.elements ?? [])[0]
      const j = one(picks, 'junction') as (typeof JUNCTIONS)[number]
      const g = k.elements[e]?.gate
      next.junctions = [...(rec.junctions ?? []), `${e}:${j}`]
      const text = !g ? '' : j === 'critical' ? `When you critically succeed with a ${e} Elemental Blast: ${g.critical}` : j === 'resistance' ? `While your kinetic aura is active, resistance equal to your level to ${g.resistance} (immunity to effects with those traits at 17th).` : j === 'aura' ? `When you Channel Elements: ${g.aura}` : j === 'skill' ? `Trained in ${g.skill} (or another skill if you already are) and the ${g.skillFeat} skill feat; +1 status bonus to ${g.skill} while your aura is active (+2 at 10th, +3 at 17th).` : `When you use a ${e} impulse of 2 actions or more: ${k.elements[e]?.impulse}`
      addFeature(features, { name: `${JUNCTION_NAMES[j]} (${e})`, source: `Gate's threshold ${level}`, text })
      if (j === 'skill' && g) {
        const key = g.skill.toLowerCase()
        if (num(values[`prof_${key}`]) < 1) values[`prof_${key}`] = 1
        featFeature(features, g.skillFeat, `Skill junction ${level}`, look)
      }
      lines.push(`Expand the portal: ${JUNCTION_NAMES[j]} (${e})`)
    }
  }
  if (cls.kinetic) actions = syncBlasts(actions, cls.kinetic, next.elements ?? [], level)
  let spells = [...s.spells]
  const newSpells = addSpells(spells, many(picks, 'spells'), look, false)
  const newCantrips = addSpells(spells, many(picks, 'cantrips'), look, true)
  if (newSpells.length) lines.push(`Spells: ${newSpells.join(', ')}`)
  if (newCantrips.length) lines.push(`Cantrips: ${newCantrips.join(', ')}`)
  spells = spells.slice(0, 400)
  const resources = syncSlots([...s.resources], cls, level, lines)
  const sheet: Sheet = { ...s, values, hp, features, actions, spells, resources, subtitle: subtitleFor(values) } as Sheet
  ;(sheet as { pf2e?: unknown }).pf2e = next
  return { sheet, lines, hpGain }
}

function subtitleFor(values: Sheet['values']): string {
  const parts = [`Level ${values.level}`, values.ancestry, values.class_name].filter(Boolean).join(' ')
  const extra = [values.heritage, values.background ? `${values.background} background` : ''].filter(Boolean).join(', ')
  return `${parts}${extra ? ` (${extra})` : ''}`.slice(0, 120)
}

// ---------------------------------------------------------------- level 1 builder

export interface Pf2eBuildPlan {
  slots: Slot[]
  /** Attributes as the picks so far give them. */
  attributes: Record<Pf2eAttr, number>
  /** Skills trained so far (fixed ones), and how many more to pick. */
  fixedSkills: string[]
  hp: number
  notes: string[]
}

function heritageOptions(anc: Pf2eAncestry | undefined, data: Pf2eData): SlotOption[] {
  if (!anc) return []
  const own = anc.heritages.map((h) => ({ value: h.name, label: h.name, note: h.text.slice(0, 220) }))
  const vers = data.versatile
    .filter((v: Pf2eVersatile) => !v.ancestries || v.ancestries.includes(anc.id))
    .map((v) => ({ value: v.name, label: `${v.name}${v.rarity && v.rarity !== 'common' ? ` (${v.rarity})` : ''}`, note: v.text.slice(0, 220) }))
  return [...own, ...vers]
}

/** Attribute modifiers from the builder's picks. */
function buildAttributes(p: Picks, anc: Pf2eAncestry | undefined, cls: Pf2eClass | undefined, bg: Pf2eBackground | undefined): Record<Pf2eAttr, number> {
  const a: Record<Pf2eAttr, number> = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }
  const up = (x: string): void => {
    if ((PF2E_ATTRS as readonly string[]).includes(x)) a[x as Pf2eAttr] = Math.min(a[x as Pf2eAttr] + 1, 4)
  }
  if (anc) {
    if (one(p, 'ancestryBoostMode') === 'free') many(p, 'ancestryFree2').forEach(up)
    else {
      anc.boosts.filter((b) => b !== 'free').forEach(up)
      many(p, 'ancestryFree').forEach(up)
      anc.flaws.forEach((f) => (a[f] -= 1))
    }
  }
  if (bg) {
    up(one(p, 'backgroundBoost'))
    up(one(p, 'backgroundFree'))
  }
  if (cls) up(cls.keyAttribute.length === 1 ? cls.keyAttribute[0] : one(p, 'keyAttribute'))
  many(p, 'freeBoosts').forEach(up)
  return a
}

/** Everything a new level 1 character needs, given the picks so far (pages fill in as earlier picks are made). */
export function planBuild(data: Pf2eData, p: Picks): Pf2eBuildPlan {
  const slots: Slot[] = []
  const notes: string[] = []
  const anc = data.ancestries.find((a) => a.id === one(p, 'ancestry'))
  const cls = data.classes.find((c) => c.id === one(p, 'class'))
  const bg = data.backgrounds.find((b) => b.id === one(p, 'background'))
  // Origins.
  slots.push({ key: 'ancestry', kind: 'option', page: 'origins', label: 'Ancestry', options: data.ancestries.map((a) => ({ value: a.id, label: a.name, note: `${a.hp} HP, ${a.size}, Speed ${a.speed} feet. Boosts: ${a.boosts.map((b) => (b === 'free' ? 'free' : PF2E_ATTR_NAMES[b])).join(', ')}${a.flaws.length ? `; flaw: ${a.flaws.map((f) => PF2E_ATTR_NAMES[f]).join(', ')}` : ''}.${a.senses ? ` ${cap(a.senses)}.` : ''}` })) })
  if (anc) slots.push({ key: 'heritage', kind: 'option', page: 'origins', label: 'Heritage', options: heritageOptions(anc, data) })
  slots.push({
    key: 'background',
    kind: 'option',
    page: 'origins',
    label: 'Background',
    options: data.backgrounds.map((b) => ({ value: b.id, label: `${b.name}${b.rarity ? ` (${b.rarity})` : ''}${b.preRemaster ? ' (pre-Remaster)' : ''}`, note: b.boosts ? `${PF2E_ATTR_NAMES[b.boosts[0]]} or ${PF2E_ATTR_NAMES[b.boosts[1]]}; ${[...b.skills, ...(b.skillChoice ? [b.skillChoice.join(' or ')] : [])].join(', ')}${b.lore ? `, ${b.lore}` : ''}${b.feat ? `; ${b.feat}` : ''}` : b.text.slice(0, 200) }))
  })
  // Class.
  slots.push({ key: 'class', kind: 'option', page: 'class', label: 'Class', options: data.classes.map((c) => ({ value: c.id, label: `${c.name}${c.preRemaster ? ' (pre-Remaster)' : ''}${c.rarity ? ` (${c.rarity})` : ''}`, note: `${c.hp} HP + Con per level; key ${c.keyAttribute.map((a) => PF2E_ATTR_NAMES[a]).join(' or ')}.${c.spellcasting && c.spellcasting.table !== 'none' ? ` ${cap(c.spellcasting.kind)} ${c.spellcasting.tradition === 'choice' ? '' : `${c.spellcasting.tradition} `}spellcaster.` : ''}` })) })
  if (cls?.choice) slots.push({ key: 'option', kind: 'option', page: 'class', label: cls.choice.name, options: cls.choice.options.map((o) => ({ value: o.name, label: o.name, note: o.text?.slice(0, 300) })) })
  for (const [i, x] of (cls?.extraChoices ?? []).entries()) {
    slots.push(x.options ? { key: `extra${i}`, kind: 'option', page: 'class', label: x.name, help: x.note, options: x.options.map((o) => ({ value: o, label: o })) } : { key: `extra${i}`, kind: 'text', page: 'class', label: x.name, help: x.note, optional: true })
  }
  if (cls?.kinetic) {
    const k = cls.kinetic
    slots.push({ key: 'gate', kind: 'option', page: 'class', label: 'Kinetic gate', options: [{ value: 'single', label: 'Single gate', note: k.gate.single }, { value: 'dual', label: 'Dual gate', note: k.gate.dual }] })
    const dual = one(p, 'gate') === 'dual'
    slots.push({ key: 'elements', kind: 'multi', page: 'class', count: dual ? 2 : 1, distinct: true, label: dual ? 'Your two kinetic elements' : 'Your kinetic element', options: Object.entries(k.elements).map(([e, v]) => ({ value: e, label: cap(e), note: `Blast ${v.die} ${v.types.join(' or ')}, ${v.range} feet. Impulse junction: ${v.impulse}` })) })
  }
  // Attributes.
  if (anc) {
    slots.push({ key: 'ancestryBoostMode', kind: 'option', page: 'attributes', label: 'Ancestry boosts', options: [{ value: 'standard', label: `As listed (${anc.boosts.map((b) => (b === 'free' ? 'free' : PF2E_ATTR_NAMES[b])).join(', ')}${anc.flaws.length ? `, flaw ${anc.flaws.map((f) => PF2E_ATTR_NAMES[f]).join(', ')}` : ''})` }, { value: 'free', label: 'Two free boosts instead (no flaw)' }] })
    if (one(p, 'ancestryBoostMode') === 'free') slots.push({ key: 'ancestryFree2', kind: 'multi', page: 'attributes', count: 2, distinct: true, label: 'Two free ancestry boosts', options: attrOpts() })
    else {
      const free = anc.boosts.filter((b) => b === 'free').length
      const fixed = anc.boosts.filter((b) => b !== 'free') as string[]
      if (free) slots.push({ key: 'ancestryFree', kind: 'multi', page: 'attributes', count: free, distinct: true, label: `Free ancestry boost${free > 1 ? 's' : ''}`, help: 'Not one your ancestry already boosts.', options: attrOpts(fixed) })
    }
  }
  if (bg) {
    if (bg.boosts) {
      slots.push({ key: 'backgroundBoost', kind: 'option', page: 'attributes', label: 'Background boost', options: bg.boosts.map((b) => ({ value: b, label: PF2E_ATTR_NAMES[b] })) })
      slots.push({ key: 'backgroundFree', kind: 'option', page: 'attributes', label: 'Background free boost', help: 'A different attribute from the one above.', options: attrOpts([one(p, 'backgroundBoost')]) })
    } else {
      slots.push({ key: 'backgroundBoost', kind: 'option', page: 'attributes', label: 'Background boost', help: 'This background has its own rules (read it); pick its boosts here.', options: attrOpts() })
      slots.push({ key: 'backgroundFree', kind: 'option', page: 'attributes', label: 'Background free boost', options: attrOpts([one(p, 'backgroundBoost')]) })
    }
  }
  if (cls && cls.keyAttribute.length > 1) slots.push({ key: 'keyAttribute', kind: 'option', page: 'attributes', label: 'Key attribute', help: cls.keyNote, options: cls.keyAttribute.map((a) => ({ value: a, label: PF2E_ATTR_NAMES[a] })) })
  slots.push({ key: 'freeBoosts', kind: 'multi', page: 'attributes', count: 4, distinct: true, label: 'Four free boosts', options: attrOpts() })
  const attributes = buildAttributes(p, anc, cls, bg)
  // Skills.
  const opt = cls?.choice?.options.find((o) => o.name === one(p, 'option'))
  const fixed = new Set<string>()
  const add = (s: string): boolean => {
    const k = s.toLowerCase()
    if (!(PF2E_SKILLS as readonly string[]).includes(k)) return false
    if (fixed.has(k)) return true
    fixed.add(k)
    return false
  }
  let dupes = 0
  for (const s of cls?.initial.skills ?? []) if (add(s)) dupes++
  for (const s of opt?.skills ?? []) if (add(s)) dupes++
  for (const s of bg?.skills ?? []) if (add(s)) dupes++
  if (bg?.skillChoice?.length) slots.push({ key: 'backgroundSkill', kind: 'option', page: 'skills', label: 'Background skill', options: bg.skillChoice.map((s) => ({ value: s.toLowerCase(), label: s })) })
  const bgPick = one(p, 'backgroundSkill')
  if (bgPick && add(bgPick)) dupes++
  const elements = many(p, 'elements')
  const extra = (cls?.initial.extraSkills ?? 0) + (opt?.extraSkills ?? 0) + Math.max(0, attributes.int) + dupes
  if (cls) {
    const choices = PF2E_SKILLS.filter((s) => !fixed.has(s))
    slots.push({ key: 'skills', kind: 'multi', page: 'skills', count: Math.min(extra, choices.length), distinct: true, label: `Trained skills of your choice (${extra})`, help: [cls.initial.skillNote, dupes ? `${dupes} extra because a skill was granted twice.` : ''].filter(Boolean).join(' ') || undefined, options: choices.map((s) => ({ value: s, label: skillLabel(s) })) })
  }
  if (bg?.lore) {
    if (/your choice|see text/i.test(bg.lore)) slots.push({ key: 'lore', kind: 'text', page: 'skills', label: 'Lore skill', help: 'Name the Lore skill your background trains (for example Sailing Lore).' })
  }
  // Feats and spells.
  if (cls && anc) {
    const tr = ancestryTraitsOf({ classId: cls.id, ancestry: anc.id, heritage: one(p, 'heritage') }, data, { values: {} } as unknown as Sheet)
    slots.push(...featSlots(cls, 1, tr, 'feats', many(p, 'elements')))
  }
  if (cls?.kinetic) {
    const dual = one(p, 'gate') === 'dual'
    if (dual) elements.slice(0, 2).forEach((e, i) => slots.push({ key: `gateFeat${i}`, kind: 'feat', page: 'feats', label: `Kinetic gate: 1st-level ${e} impulse`, feat: { types: ['impulse'], traits: [e], elements: [e], maxLevel: 1 } }))
    else if (elements[0]) slots.push({ key: 'gateFeats', kind: 'multi', page: 'feats', count: 2, distinct: true, label: `Kinetic gate: two 1st-level ${elements[0]} impulses`, feat: { types: ['impulse'], traits: [elements[0]], elements: [elements[0]], maxLevel: 1 } } as Slot)
  }
  const sc = cls?.spellcasting
  const tradition = sc ? (sc.tradition === 'choice' ? opt?.tradition : sc.tradition) : undefined
  if (sc && sc.table !== 'none') {
    const n1 = spellSlots(sc.table, 1)[0] ?? 0
    slots.push({ key: 'cantrips', kind: 'spells', page: 'feats', count: cantripCount(cls!, 1), optional: true, label: `Cantrips (${cantripCount(cls!, 1)})`, spells: { tradition, maxRank: 0, cantrips: true } })
    const label = sc.spellbook ? 'Spells in your spellbook (and prepared today)' : sc.repertoire ? '1st-rank spells in your repertoire' : '1st-rank spells you prepare today'
    const count = sc.spellbook ? Math.max(n1, 5) : sc.repertoire ? n1 : n1
    slots.push({ key: 'spells', kind: 'spells', page: 'feats', count, optional: true, label: `${label} (${count})`, spells: { tradition, maxRank: 1 } })
  }
  // Finish.
  slots.push({ key: 'name', kind: 'text', page: 'finish', label: 'Name', optional: true })
  slots.push({
    key: 'armor',
    kind: 'option',
    page: 'finish',
    label: 'Armor you start in',
    options: [
      { value: 'none', label: 'No armor (explorer\'s clothing)' },
      ...(cls && num(cls.initial.ranks.light) > 0 ? [{ value: 'light', label: 'Leather armor (light: +1 AC, Dex cap +4, check penalty -1)' }] : []),
      ...(cls && num(cls.initial.ranks.medium) > 0 ? [{ value: 'medium', label: 'Scale mail (medium: +3 AC, Dex cap +2, check penalty -2, Speed -5)' }] : []),
      ...(cls && num(cls.initial.ranks.heavy) > 0 ? [{ value: 'heavy', label: 'Splint mail (heavy: +5 AC, Dex cap +1, check penalty -3, Speed -10)' }] : [])
    ]
  })
  slots.push({ key: 'languages', kind: 'text', page: 'finish', label: 'Languages', optional: true, help: anc ? `${anc.languages.join(', ')}${attributes.int > 0 ? `, plus ${attributes.int} more (Intelligence)` : ''}. ${anc.moreLanguages ?? ''}`.slice(0, 400) : undefined })
  if (cls?.preRemaster) notes.push(`${cls.name} comes from a book written before the Remaster; check anything odd with the GM.`)
  const hp = (anc?.hp ?? 0) + (cls?.hp ?? 0) + attributes.con
  return { slots, attributes, fixedSkills: [...fixed], hp, notes }
}

const ARMOR: Record<'none' | 'light' | 'medium' | 'heavy', { name: string; item: number; cap: number; check: number; speed: number; bulk: number }> = {
  none: { name: "Explorer's clothing", item: 0, cap: 5, check: 0, speed: 0, bulk: 0 },
  light: { name: 'Leather armor', item: 1, cap: 4, check: -1, speed: 0, bulk: 1 },
  medium: { name: 'Scale mail', item: 3, cap: 2, check: -2, speed: -5, bulk: 2 },
  heavy: { name: 'Splint mail', item: 5, cap: 1, check: -3, speed: -10, bulk: 3 }
}

/** Make the level 1 character on a sheet: everything but its id, name, look, notes and inventory is replaced. */
export function applyBuild(base: Sheet, data: Pf2eData, slots: Slot[], allPicks: Picks, look: Pf2eLookups, strict = true): Pf2eResult {
  const p = onlyAsked(slots, allPicks)
  const plan = planBuild(data, p)
  const problems = checkSlots(slots, p, strict)
  if (problems.length) throw new Pf2eBuildError(problems.join(' '))
  const anc = data.ancestries.find((a) => a.id === one(p, 'ancestry'))!
  const cls = data.classes.find((c) => c.id === one(p, 'class'))!
  const bg = data.backgrounds.find((b) => b.id === one(p, 'background'))!
  const heritage = one(p, 'heritage')
  const opt = cls.choice?.options.find((o) => o.name === one(p, 'option'))
  const a = plan.attributes
  const armor = (one(p, 'armor') || 'none') as keyof typeof ARMOR
  const arm = ARMOR[armor]
  const values: Sheet['values'] = {
    level: 1,
    ancestry: anc.name,
    heritage,
    background: bg.name,
    class_name: cls.name,
    key_attribute: cls.keyAttribute.length === 1 ? cls.keyAttribute[0] : one(p, 'keyAttribute'),
    size: cap(anc.size),
    speed: `${anc.speed + (armor === 'none' ? 0 : arm.speed)} feet`,
    senses: anc.senses ?? '',
    languages: one(p, 'languages') || anc.languages.join(', '),
    creature_traits: anc.traits.join(', '),
    ...a,
    hero_points: 1,
    armor_item: arm.item,
    dex_cap: arm.cap,
    check_penalty: arm.check,
    gp: 15
  }
  for (const k of RANK_KEYS) values[`${k}_rank`] = 0
  const lines: string[] = [`Level 1 ${anc.name} ${cls.name}`]
  applyRanks(values, ranksAt(cls, 1, opt?.name), [])
  const deity = cls.extraChoices?.findIndex((x) => x.name === 'Deity') ?? -1
  if (deity >= 0 && one(p, `extra${deity}`)) values.deity = one(p, `extra${deity}`)
  syncArmorRank(values, armor)
  const sc = cls.spellcasting
  const tradition = sc ? (sc.tradition === 'choice' ? opt?.tradition : sc.tradition) : undefined
  if (sc) {
    values.spell_attribute = sc.attribute
    if (tradition) values.tradition = cap(tradition)
  }
  // Skills.
  const trained = new Set<string>([...plan.fixedSkills, ...many(p, 'skills')])
  for (const s of PF2E_SKILLS) values[`prof_${s}`] = trained.has(s) ? 1 : 0
  const lore = one(p, 'lore') || (bg.lore && !/your choice|see text/i.test(bg.lore) ? bg.lore : '')
  values.lore1_name = lore
  values.prof_lore1 = lore ? 1 : 0
  values.lore2_name = ''
  values.prof_lore2 = 0
  values.training = trainingText(values)
  lines.push(`Trained: ${[...trained].map(skillLabel).join(', ')}${lore ? `, ${lore}` : ''}`)
  lines.push(`Attributes: ${PF2E_ATTRS.map((x) => `${x.toUpperCase()} ${a[x] >= 0 ? '+' : ''}${a[x]}`).join(', ')}`)
  const hpMax = anc.hp + cls.hp + a.con
  lines.push(`Hit points ${hpMax} (${anc.name} ${anc.hp} + ${cls.name} ${cls.hp} + Con ${a.con})`)
  // Features.
  const features: Feature[] = []
  for (const ab of anc.abilities) addFeature(features, { name: ab.name, source: `${anc.name} ancestry`, text: ab.text })
  const her = anc.heritages.find((h) => h.name === heritage) ?? data.versatile.find((v) => v.name === heritage)
  if (her) addFeature(features, { name: her.name, source: 'Heritage', text: `${her.text}${her.ref ? ` (${her.ref})` : ''}` })
  addFeature(features, { name: `${bg.name} background`, source: 'Background', text: bg.text })
  if (bg.feat) {
    const featName = bg.feat.replace(/\s+if you chose.*$/i, '')
    featFeature(features, featName, 'Background (skill feat)', look)
  }
  const lv1 = cls.levels.find((l) => l.level === 1)
  for (const f of lv1?.features ?? []) addFeature(features, { name: f.name, source: `${cls.name} 1`, kind: f.kind, text: f.text ? `${f.text}${f.ref ? ` (${f.ref})` : ''}` : f.ref })
  if (opt) addFeature(features, { name: `${cls.choice!.name}: ${opt.name}`, source: `${cls.name} 1`, text: `${opt.text ?? ''}${opt.ref ? ` (${opt.ref})` : ''}`.trim() || undefined })
  for (const [i, x] of (cls.extraChoices ?? []).entries()) {
    const v = one(p, `extra${i}`)
    if (v && x.name !== 'Deity') addFeature(features, { name: `${x.name}: ${v}`, source: `${cls.name} 1`, text: x.note })
  }
  const rec: BuildRecord = { classId: cls.id, option: opt?.name, ancestry: anc.id, heritage, background: bg.name, ancestryHp: anc.hp, armor, ...(tradition ? { tradition } : {}), levels: [{ level: 1, picks: cleanPicks(p) }] }
  let actions: Action[] = [{ id: 'fist', name: 'Fist', kind: 'melee', attack: 'str + unarmed', damage: '1d4+{str}', damageType: 'bludgeoning', range: 'reach 5 feet', notes: 'Agile, finesse, nonlethal, unarmed.' } as Action]
  if (cls.kinetic) {
    const els = many(p, 'elements')
    rec.elements = els
    const k = cls.kinetic
    if (one(p, 'gate') !== 'dual' && els[0]) addFeature(features, { name: `Impulse junction (${els[0]})`, source: 'Kinetic gate', text: `When you use a ${els[0]} impulse of 2 actions or more: ${k.elements[els[0]]?.impulse}` })
    addFeature(features, { name: `Kinetic element${els.length > 1 ? 's' : ''}: ${els.map(cap).join(' and ')}`, source: 'Kinetic gate', text: one(p, 'gate') === 'dual' ? k.gate.dual : k.gate.single })
    actions = syncBlasts(actions, k, els, 1)
    for (const f of [...many(p, 'gateFeats'), one(p, 'gateFeat0'), one(p, 'gateFeat1')].filter(Boolean)) {
      featFeature(features, f, 'Kinetic gate (impulse)', look)
      lines.push(`Impulse: ${f}`)
    }
  }
  for (const sl of slots.filter((x) => x.kind === 'feat' && !x.key.startsWith('gateFeat'))) {
    const v = one(p, sl.key)
    if (!v) continue
    featFeature(features, v, sl.label.replace(/ \(.*$/, ''), look)
    lines.push(`${sl.label.replace(/ \(.*$/, '')}: ${v}`)
  }
  // Spells and focus.
  const spells: Spell[] = []
  const cn = addSpells(spells, many(p, 'cantrips'), look, true)
  const sp = addSpells(spells, many(p, 'spells'), look, false)
  if (cn.length) lines.push(`Cantrips: ${cn.join(', ')}`)
  if (sp.length) lines.push(`Spells: ${sp.join(', ')}`)
  let resources: Resource[] = base.resources.filter((r) => r.kind === 'ammo')
  resources = syncSlots(resources, cls, 1, [])
  if (cls.focus?.start) resources.push({ id: 'focus', name: 'Focus Points', kind: 'focus', max: cls.focus.start, current: cls.focus.start, reset: 'refocus' } as Resource)
  const inventory: Item[] = [...base.inventory.filter((i) => !['leather-armor', 'scale-mail', 'splint-mail'].includes(i.id))]
  if (armor !== 'none') inventory.unshift({ id: slugId(arm.name), name: arm.name, qty: 1, equipped: true, weight: arm.bulk, notes: `+${arm.item} AC, Dex cap +${arm.cap}, check penalty ${arm.check}${arm.speed ? `, Speed ${arm.speed} feet` : ''}.` } as Item)
  const name = one(p, 'name') || base.name
  const sheet: Sheet = {
    ...base,
    name,
    values,
    overrides: {},
    hp: { current: hpMax, max: hpMax, temp: 0 },
    conditions: [],
    resources,
    actions,
    spells,
    features,
    inventory,
    subtitle: subtitleFor(values)
  } as Sheet
  ;(sheet as { pf2e?: unknown }).pf2e = rec
  return { sheet, lines, hpGain: hpMax }
}

function trainingText(values: Sheet['values']): string {
  const list = (keys: RankKey[]): string => keys.filter((k) => num(values[`${k}_rank`]) > 0).map((k) => RANK_KEY_NAMES[k]).join(', ')
  const def = list(['unarmored', 'light', 'medium', 'heavy'])
  const att = list(['unarmed', 'simple', 'martial', 'advanced'])
  return `Defense: ${def || 'none'}. Attacks: ${att || 'none'}.`
}

/** What the wizard window gets. */
export interface Pf2eWizardView {
  mode: 'build' | 'level'
  sheetName: string
  level: number
  plan?: Pf2eLevelPlan
  build?: Pf2eBuildPlan
  problems?: string[]
}

/** A short line for the GM's event log. */
export function levelSummary(name: string, lines: string[]): string {
  return `${name}: ${lines.join('; ')}.`
}
