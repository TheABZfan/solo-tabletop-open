/**
 * What a weapon is (heavy, finesse, sweep, volley 30 ft...), read from the words on its line of the sheet; an ordinary
 * 5e weapon whose line says little is known by its name. Pure logic.
 */

export interface WeaponWords {
  name: string
  range?: string
  notes?: string
}

/** The ordinary 5e weapons: range, properties, mastery. The longer names stand before the names inside them. */
const DND_WEAPONS: [string, string, string, string][] = [
  ['light crossbow', '80/320', 'loading, two-handed', 'slow'],
  ['hand crossbow', '30/120', 'light, loading', 'vex'],
  ['heavy crossbow', '100/400', 'heavy, loading, two-handed', 'push'],
  ['longbow', '150/600', 'heavy, two-handed', 'slow'],
  ['shortbow', '80/320', 'two-handed', 'vex'],
  ['blowgun', '25/100', 'loading', 'vex'],
  ['sling', '30/120', '', 'slow'],
  ['dart', '20/60', 'finesse, thrown', 'vex'],
  ['greatsword', '', 'heavy, two-handed', 'graze'],
  ['greataxe', '', 'heavy, two-handed', 'cleave'],
  ['greatclub', '', 'two-handed', 'push'],
  ['handaxe', '20/60', 'light, thrown', 'vex'],
  ['battleaxe', '', 'versatile', 'topple'],
  ['light hammer', '20/60', 'light, thrown', 'nick'],
  ['warhammer', '', 'versatile', 'push'],
  ['war pick', '', 'versatile', 'sap'],
  ['halberd', '', 'heavy, reach, two-handed', 'cleave'],
  ['glaive', '', 'heavy, reach, two-handed', 'graze'],
  ['lance', '', 'heavy, reach, two-handed', 'topple'],
  ['pike', '', 'heavy, reach, two-handed', 'push'],
  ['maul', '', 'heavy, two-handed', 'topple'],
  ['whip', '', 'finesse, reach', 'slow'],
  ['rapier', '', 'finesse', 'vex'],
  ['scimitar', '', 'finesse, light', 'nick'],
  ['shortsword', '', 'finesse, light', 'vex'],
  ['longsword', '', 'versatile', 'sap'],
  ['trident', '20/60', 'thrown, versatile', 'topple'],
  ['quarterstaff', '', 'versatile', 'topple'],
  ['spear', '20/60', 'thrown, versatile', 'sap'],
  ['javelin', '30/120', 'thrown', 'slow'],
  ['dagger', '20/60', 'finesse, light, thrown', 'nick'],
  ['morningstar', '', '', 'sap'],
  ['mace', '', '', 'sap'],
  ['flail', '', '', 'sap'],
  ['sickle', '', 'light', 'nick'],
  ['club', '', 'light', 'slow']
]
const SHOOTS = ['light crossbow', 'hand crossbow', 'heavy crossbow', 'longbow', 'shortbow', 'blowgun', 'sling', 'dart']

export interface KnownWeapon {
  name: string
  range: string
  props: string
  mastery: string
  /** A bow, a crossbow, a sling: never swung. */
  shoots: boolean
}

/** The ordinary 5e weapon a name speaks of ("Longbow +1", "Halberd *Mam*"). */
export function knownWeapon(name: string): KnownWeapon | undefined {
  // What stands in brackets may name another weapon: "Sword-cane (rapier)" is one, "Bolt (from the longbow)" is not.
  const w = DND_WEAPONS.find(([n]) => new RegExp(`\\b${n}\\b`, 'i').test(name))
  return w && { name: w[0], range: w[1], props: w[2], mastery: w[3], shoots: SHOOTS.includes(w[0]) }
}

/** "Claw (agile, reach 10 ft)": the words in brackets, which say what the weapon is. */
const inBrackets = (name: string): string => [...name.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]).join('. ')

/** Everything its line says about it. */
export const weaponText = (w: WeaponWords): string => [inBrackets(w.name), w.range ?? '', w.notes ?? ''].filter(Boolean).join('. ')

/** The traits as they are listed. A sentence on what it may be given ("Weapon Infusion: add agile, sweep") lists none of its own. */
function listed(text: string): string[] {
  return text
    .replace(/\([^)]*\)/g, ' ')
    .split(/[.;\n]+(?!\d)/)
    .filter((s) => !/\b(?:infusion|add|gains?|may|can|could|choose|either|when|while|if|or increment)\b/i.test(s))
    .flatMap((s) => s.split(/[,;·:]+|\band\b/i))
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
}

const isTrait = (item: string, trait: string): boolean => item === trait || (item.startsWith(trait) && /^(?:s\b|\s|-|$)/.test(item.slice(trait.length)))

/** Has the weapon this trait or property? `dnd`: an ordinary weapon's own properties count too. */
export function hasTrait(w: WeaponWords, trait: string, dnd = false): boolean {
  if (listed(weaponText(w)).some((x) => isTrait(x, trait))) return true
  return dnd && !!knownWeapon(w.name)?.props.split(', ').some((x) => isTrait(x, trait))
}

/** The number with a trait: "volley 30 feet" is 30. */
export function traitNumber(w: WeaponWords, trait: string): number | null {
  const item = listed(weaponText(w)).find((x) => isTrait(x, trait) && /\d/.test(x))
  return item ? Number(/\d+/.exec(item)![0]) : null
}

/** How many weapon dice it rolls ("2d12+4" is 2). */
export const diceCount = (dice: string): number => {
  const m = /(\d*)d\d+/i.exec(dice)
  return m ? Number(m[1] || 1) : 0
}

/** The lowest number each die of this damage counts as. */
export const withFloor = (dice: string, min: number): string => dice.replace(/(\d*d(\d+)(?:k[hl]\d+)?)(?![\d]|min)/gi, (m, d: string, sides: string) => (Number(sides) > min ? `${d}min${min}` : m))

const MASTERIES = 'cleave|graze|nick|push|sap|slow|topple|vex'

/** The mastery its user has with it: named with the weapon, or in what the Weapon Mastery feature says of it. */
export function masteryWith(w: WeaponWords, feature: string | undefined): string | null {
  const own = new RegExp(`\\bmastery:?\\s*(${MASTERIES})\\b`, 'i').exec(w.notes ?? '')
  if (own) return own[1].toLowerCase()
  if (feature === undefined) return null
  const known = knownWeapon(w.name)
  const word = known?.name ?? w.name.toLowerCase().replace(/\([^)]*\)|[^a-z ]/g, '').trim().split(' ').pop()
  if (!word) return null
  const said = new RegExp(`\\b${word}s?\\b([^.;]{0,40}?\\b(${MASTERIES})\\b)?`, 'i').exec(feature.replace(/\bsuch as\b[^.;\n]*/gi, ''))
  return said ? (said[2]?.toLowerCase() ?? known?.mastery ?? null) : null
}
