import type { Action, Feature, Sheet } from '../shared/sheet'
import type { Token } from '../shared/scene'
import { findSpellEntry } from '../shared/spellBook'
import type { Table } from './table'
import type { SightLine } from './tableCover'

// Who shoots past cover: Sharpshooter, Spell Sniper, and anything on a sheet that says it ignores cover. 5e only:
// in 2e these are things a creature does for one shot, not something it always has.

/** A feature's name: without "Feat:" before it, or what it took the place of ("Mage Slayer (replaces Defensive Duelist)"). */
export const plainName = (name: string): string =>
  name
    .replace(/\([^)]*\b(?:replac\w+|retrain\w+|instead of|formerly|was)\b[^)]*\)/gi, '')
    .replace(/^\s*(?:[a-z]+ )?(?:feats?|fighting styles?)\s*[:–-]\s*(?=\S)/i, '')
    .trim()

/** A line that lists feats rather than being one: "Feats", "Origin feat", "Fighting Style". */
const LISTS = /^(?:[a-z]+ )*(?:feats?|fighting styles?)$/i

/** The feature that is this feat, by a line of its own or in a list of feats. */
export function knows(sheet: Sheet | undefined, re: RegExp): Feature | undefined {
  return sheet?.features.find((f) => {
    const name = plainName(f.name)
    return re.test(name) || (LISTS.test(name.replace(/\([^)]*\)/g, '').trim()) && (f.text ?? '').split(/[,;.:\n•]+|\band\b/i).some((x) => re.test(x.trim())))
  })
}

export interface CoverSkill {
  /** The feature or weapon it comes from. */
  name: string
  kind: 'weapon' | 'spell' | 'any'
  /** Only shots and throws. */
  ranged: boolean
  /** The most cover it ignores. Total cover always counts. */
  upTo: 'half' | 'three-quarters'
}

export interface Shot {
  kind: 'weapon' | 'spell'
  ranged: boolean
  /** The weapon's own notes ("Ignores half cover"). */
  name?: string
  notes?: string
}

const FEATS: [RegExp, Omit<CoverSkill, 'name'>, string][] = [
  [/\bsharpshooter\b/i, { kind: 'weapon', ranged: true, upTo: 'three-quarters' }, 'Sharpshooter'],
  [/\bspell sniper\b/i, { kind: 'spell', ranged: false, upTo: 'three-quarters' }, 'Spell Sniper']
]

/** What a text says about ignoring cover. A thing that lasts one shot or has to be paid for isn't always on, so it doesn't count. */
function fromText(name: string, text: string): CoverSkill[] {
  return text.split(/[.;\n]+/).flatMap((s) => {
    const m = /\b(?:ignor\w+|bypass\w*)\b(.{0,60}?)\bcover\b/i.exec(s)
    if (!m || /\b(?:not|never|can't|don't|doesn't) (?:ignore|bypass)|\b(?:bonus action|reaction|until|next|once|spend|expend|charges?)\b/i.test(s)) return []
    const kind = /\bspells?\b/i.test(s) ? (/\bweapons?\b/i.test(s) ? 'any' : 'spell') : /\bweapons?\b/i.test(s) ? 'weapon' : 'any'
    return [{ name, kind, ranged: /\branged\b/i.test(s), upTo: /\bhalf\b/i.test(m[1]) && !/three|3\/4|¾/i.test(m[1]) ? 'half' : 'three-quarters' } as CoverSkill]
  })
}

/** Everything on a sheet that always lets its attacks ignore cover. */
export function coverSkills(t: Table, sheet: Sheet | undefined): CoverSkill[] {
  if (!sheet || t.family() === 'pf2e') return []
  const known = FEATS.flatMap(([re, skill, name]) => {
    const f = knows(sheet, re)
    return f ? [{ f, skill: { ...skill, name } }] : []
  })
  return [...known.map((k) => k.skill), ...sheet.features.filter((f) => !known.some((k) => k.f === f)).flatMap((f) => fromText(f.name, f.text ?? ''))]
}

/** What lets this shot ignore the cover on this line, if anything does. */
export function pastCover(t: Table, sheet: Sheet | undefined, shot: Shot, line: SightLine | null): string | null {
  if (!line || line.cover === 'none' || line.cover === 'total' || t.family() === 'pf2e') return null
  const own = shot.notes ? fromText(shot.name ?? 'the weapon', shot.notes).map((s) => ({ ...s, kind: 'any' as const, ranged: false })) : []
  const s = [...coverSkills(t, sheet), ...own].find((x) => (x.kind === 'any' || x.kind === shot.kind) && (!x.ranged || shot.ranged) && (x.upTo === 'three-quarters' || line.cover === 'half'))
  return s?.name ?? null
}

/** Is an attack on a sheet a spell (Eldritch Blast among the actions)? */
export function shotKind(sheet: Sheet | undefined, a: Pick<Action, 'name' | 'kind'> | undefined): Shot['kind'] {
  if (!a) return 'weapon'
  if (a.kind?.toLowerCase() === 'spell') return 'spell'
  if (sheet?.spells.some((s) => s.name.toLowerCase() === a.name.toLowerCase())) return 'spell'
  const e = findSpellEntry(a.name, 'dnd5e')
  return e && !e.feature && e.attack && e.attack !== 'weapon' ? 'spell' : 'weapon'
}

/** Spell attacks made in melee, whatever range the sheet gives them. */
export const MELEE_SPELL = /^(shocking grasp|chill touch|inflict wounds|vampiric touch|thorn whip|flame blade|spiritual weapon|contagion|primal savagery|harm|gouging claw|tangle vine|steel wind strike|arcane hand|blade of disaster)/i

/** For the GM, beside a report of cover: whose attacks don't mind it. '' when there is nothing to say. */
export function coverSkillNote(t: Table, tok: Token | null | undefined): string {
  if (!tok) return ''
  const said = coverSkills(t, t.linkedSheet(tok)).map(
    (s) => `${s.ranged ? 'ranged ' : ''}${s.kind === 'any' ? '' : `${s.kind} `}attacks ignore ${s.upTo === 'half' ? 'half' : 'half and three-quarters'} cover (${s.name})`
  )
  return said.length ? `${tok.name}'s ${[...new Set(said)].join('; ')}: don't add it to the AC.` : ''
}

/** "Being within 5 feet of an enemy doesn't impose Disadvantage on your attack rolls with ..." (Gunner and its like). */
const closeByText = (sheet: Sheet | undefined, shot: Shot): boolean =>
  !!sheet?.features.some((f) =>
    !/\b(?:sharpshooter|spell sniper|crossbow expert)\b/i.test(f.name) &&
    (f.text ?? '').replace(/\bft\./gi, 'ft').split(/[.;\n]+/).some((s) => {
      if (!/\bwithin (?:5|five)[- ](?:feet|ft|foot)\b.*\b(?:doesn['’]t|does not|don['’]t|do not|no|never|without)\b.*\bdisadvantage\b/i.test(s)) return false
      if (/\bcrossbows?\b/i.test(s)) return /\bcrossbow\b/i.test(shot.name ?? '')
      if (/\bfirearms?\b/i.test(s)) return /\b(?:pistol|musket|rifle|revolver|shotgun|gun|blunderbuss)\b/i.test(shot.name ?? '')
      return /\bspells?\b/i.test(s) ? shot.kind === 'spell' || /\bweapons?\b/i.test(s) : shot.kind === 'weapon' || !/\bweapons?\b/i.test(s)
    })
  )

/** Sharpshooter, Spell Sniper, Crossbow Expert and whatever says so on the sheet: a foe right beside the shooter is no disadvantage. */
export function shootsUpClose(t: Table, sheet: Sheet | undefined, shot: Shot): boolean {
  if (closeByText(sheet, shot)) return true
  const names = coverSkills(t, sheet).map((s) => s.name)
  if (shot.kind === 'spell') return names.includes('Spell Sniper')
  const expert = /\bcrossbow\b/i.test(shot.name ?? '') && !!knows(sheet, /\bcrossbow expert\b/i)
  return expert || (names.includes('Sharpshooter') && !/\bthrown\b/i.test(shot.notes ?? ''))
}

/** Sharpshooter: long range is no disadvantage. */
export const shootsFar = (t: Table, sheet: Sheet | undefined, shot: Shot): boolean => shot.kind === 'weapon' && coverSkills(t, sheet).some((s) => s.name === 'Sharpshooter')
