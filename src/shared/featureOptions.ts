import { DND_FEATURES } from './dndFeatures'
import { findSpellEntry, type SpellEntry } from './spellBook'

/**
 * Which class-feature animations a sheet feature plays. A feature that is one thing (Action Surge,
 * Stunning Strike) plays its own entry; one that is a set of choices (Brutal Strike, Cunning Strike,
 * Metamagic) offers its options. When the feature's text names some
 * of the options (the ones the player picked), only those are offered.
 */

const ids = (...list: string[]): string[] => list
const byClass = (cls: string, sub?: string): string[] => DND_FEATURES.filter((e) => e.feature?.class === cls && (sub === undefined || e.feature?.subclass === sub)).map((e) => e.id)

const MASTERIES = byClass('Fighter', 'Weapon Mastery')
const BRUTAL = ids('forceful-blow', 'hamstring-blow', 'staggering-blow', 'sundering-blow')
const CUNNING = ids('cunning-strike-poison', 'cunning-strike-trip', 'cunning-strike-withdraw')
const DEVIOUS = ids('cunning-strike-daze', 'cunning-strike-knock-out', 'cunning-strike-obscure')

/** Sheet feature names (as the class files and the level-up wizard write them) that are sets of options. */
export const FEATURE_OPTIONS: Record<string, string[]> = {
  'brutal strike': ids('forceful-blow', 'hamstring-blow'),
  'improved brutal strike': BRUTAL,
  'cunning strike': CUNNING,
  'improved cunning strike': CUNNING,
  'devious strikes': DEVIOUS,
  'weapon mastery': MASTERIES,
  'open hand technique': ids('open-hand-addle', 'open-hand-push', 'open-hand-topple'),
  "monk's focus": ids('flurry-of-blows', 'patient-defense', 'step-of-the-wind'),
  'cunning action': ids('cunning-action', 'cunning-hide'),
  // Cleric, Paladin
  'channel divinity': ids('divine-spark', 'divine-spark-harm', 'turn-undead', 'divine-sense', 'preserve-life', 'sacred-weapon'),
  'divine spark': ids('divine-spark', 'divine-spark-harm'),
  'blessed strikes': ids('divine-strike'),
  'improved blessed strikes': ids('divine-strike'),
  // Ranger, Druid
  "hunter's prey": ids('colossus-slayer', 'horde-breaker'),
  "superior hunter's prey": ids('superior-hunters-prey'),
  'defensive tactics': ids('escape-the-horde', 'multiattack-defense'),
  'elemental fury': ids('primal-strike'),
  'improved elemental fury': ids('primal-strike'),
  // Wizard, Sorcerer, Warlock, Bard
  'metamagic': ids('careful-spell', 'distant-spell', 'empowered-spell', 'extended-spell', 'heightened-spell', 'quickened-spell', 'seeking-spell', 'subtle-spell', 'transmuted-spell', 'twinned-spell'),
  'metamagic options': ids('careful-spell', 'distant-spell', 'empowered-spell', 'extended-spell', 'heightened-spell', 'quickened-spell', 'seeking-spell', 'subtle-spell', 'transmuted-spell', 'twinned-spell'),
  'eldritch invocations': ids('eldritch-smite', 'lifedrinker', 'repelling-blast', 'pact-of-the-blade', 'pact-of-the-tome', 'one-with-shadows', 'otherworldly-leap', 'fiendish-vigor', 'gift-of-the-protectors', 'devouring-blade', 'gaze-of-two-minds', 'witch-sight'),
  'font of magic': ids('font-of-magic'),
  // Summoner
  'summon eidolon': ids('summon-eidolon', 'command-eidolon'),
  'bond dice': ids('bond-dice')
}

const norm = (s: string): string => s.toLowerCase().replace(/[’]/g, "'").replace(/\s*\(.*\)\s*$/, '').trim()
const entryById = (id: string): SpellEntry | undefined => DND_FEATURES.find((e) => e.id === id)

/** What a sheet feature plays: its own entry, or its options (only those its text names, when it names some). */
export function featurePlays(f: { name: string; text?: string }): SpellEntry[] {
  const opts = FEATURE_OPTIONS[norm(f.name)]
  if (opts) {
    const list = opts.map(entryById).filter((e): e is SpellEntry => !!e)
    const text = (f.text ?? '').toLowerCase()
    const named = list.filter((e) => [e.name, ...(e.aliases ?? [])].some((n) => n.length > 4 && text.includes(n.toLowerCase().replace(/ mastery$/, ''))))
    // A list that names a few of many (two Metamagic options of ten) offers only those.
    return named.length && named.length < list.length && list.length > 3 ? named : list
  }
  const e = findSpellEntry(f.name, 'dnd5e')
  return e?.feature ? [e] : []
}

/** The weapon mastery a sheet attack names in its notes ("Mastery: Vex"). */
export function masteryOf(a: { notes?: string } | undefined): SpellEntry | undefined {
  const m = /mastery:\s*([a-z]+)/i.exec(a?.notes ?? '')
  return m ? entryById(`mastery-${m[1].toLowerCase()}`) : undefined
}

/**
 * The features the player can add once their attack has hit (or missed): Sneak Attack, a Cunning Strike,
 * Stunning Strike, their weapon's mastery (Graze after a miss). Weapon masteries come only from the weapon used.
 */
export function ridersFor(features: { name: string; text?: string }[], attack: { notes?: string } | undefined, outcome: 'hit' | 'miss'): SpellEntry[] {
  const out: SpellEntry[] = []
  const add = (e: SpellEntry | undefined): void => {
    if (e && e.feature?.rider === outcome && !out.includes(e)) out.push(e)
  }
  const hasMastery = features.some((f) => norm(f.name) === 'weapon mastery')
  if (hasMastery) add(masteryOf(attack))
  for (const f of features) {
    if (norm(f.name) === 'weapon mastery') continue
    for (const e of featurePlays(f)) add(e)
  }
  // Sneak Attack first: it is the one used most.
  return out.sort((a, b) => (a.id === 'dnd-sneak-attack' ? -1 : b.id === 'dnd-sneak-attack' ? 1 : 0))
}
