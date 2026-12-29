/**
 * What the members of a numbered group carry and wear, so six bandits look like six people. Each kind
 * of group (bandits, guards, cultists...) has six looks that suit it; the number in the name picks one,
 * so Bandit 3 always looks like Bandit 3, and Bandit 9 shares Bandit 3's picture.
 *
 * A look only fills in what nothing else says: the sprite rules let the token's name ("Spearman"), its
 * description, its card and its sheet win over it, and a company's colours go on top.
 */

import type { Opts } from './creatures/kit'
import { twoHanded } from './creatures/gear'

/** How many different looks a group has (each is one more picture to draw). */
export const LOOKS = 6

/** Which of the looks the nth of a group has, from 0; undefined for someone without a number. */
export const lookOf = (n: number | undefined): number | undefined => (n ? (n - 1) % LOOKS : undefined)

export interface Kit {
  /** Weapon, second weapon and shield. */
  hands: Opts
  /** Armour or clothes, headgear, cloak, build, hair. */
  dress: Opts
  colors?: Record<string, string>
}

const kit = (weapon: string, more: { offhand?: string; shield?: string }, armour: string, dress: Opts = {}, colors?: Record<string, string>): Kit => ({
  hands: { weapon, offhand: 'none', shield: 'none', ...more },
  dress: { armour, helm: 'none', cloak: 'none', ...dress },
  ...(colors ? { colors } : {})
})

const GUARDS: Kit[] = [
  kit('halberd', {}, 'mail', { helm: 'kettle' }),
  kit('longsword', { shield: 'heater' }, 'mail', { helm: 'nasal' }),
  kit('crossbow', {}, 'mail', { back: 'quiver' }),
  kit('mace', { shield: 'round' }, 'brigandine', { helm: 'cap', cloak: 'short' }),
  kit('spear', { shield: 'kite' }, 'mail', { helm: 'coif' })
]

/** The looks of each kind of group. A null first look is the group's usual one, from the sprite rules. */
const KITS: Record<string, (Kit | null)[]> = {
  guard: [null, ...GUARDS],
  // an army on the march (hobgoblins)
  legion: [kit('spear', { shield: 'round' }, 'mail', { helm: 'cap' }), ...GUARDS],
  // the same soldiers in different states of their kit
  legionary: [
    null,
    kit('pilum', { shield: 'scutum' }, 'segmented-broad', { helm: 'legion-helm' }),
    kit('gladius', { shield: 'scutum' }, 'mail', { helm: 'legion-helm', crest: 'brush' }, { armour: '#7e858d' }),
    kit('gladius', { shield: 'scutum' }, 'segmented-scaled', { helm: 'legion-helm' }),
    kit('pilum', { shield: 'scutum' }, 'mail', { helm: 'legion-helm' }, { armour: '#7e858d' }),
    kit('gladius', { shield: 'scutum' }, 'segmented-leather', { helm: 'legion-helm' })
  ],
  knight: [
    null,
    kit('greatsword', {}, 'plate', { helm: 'great', cloak: 'plain', build: 'built' }),
    kit('warhammer', { shield: 'kite' }, 'plate', { helm: 'visor-down', crest: 'ridge', cloak: 'none', build: 'built' }),
    kit('battleaxe', { shield: 'heater' }, 'half-plate', { helm: 'open', cloak: 'fur', build: 'stout' }),
    kit('morningstar', { shield: 'round' }, 'plate', { helm: 'sallet', cloak: 'short', build: 'built' }),
    kit('halberd', {}, 'half-plate', { helm: 'bascinet', cloak: 'plain', build: 'average' })
  ],
  archer: [
    null,
    kit('longbow', {}, 'padded', {}, { armour: '#8a7a52' }),
    kit('crossbow', {}, 'studded', { helm: 'kettle' }, { armour: '#5a4636' }),
    kit('bow', {}, 'hide', { helm: 'fur-hat' }, { armour: '#7a5a3a', hat: '#5a4634' }),
    kit('longbow', {}, 'leather', { helm: 'hunter-cap', feather: 'single', cloak: 'short' }, { armour: '#6a4a30', cloak: '#4a5a44', hat: '#4a5a44', feather: '#c8a24a' }),
    kit('bow', {}, 'clothes', { helm: 'kerchief' }, { armour: '#4a5a74', cloak: '#7a3a2a' })
  ],
  bandit: [
    null,
    kit('club', { shield: 'round' }, 'padded', { helm: 'cap', build: 'stout' }, { armour: '#8a7a52' }),
    kit('bow', {}, 'leather', { helm: 'hood', cloak: 'plain', build: 'skinny' }, { armour: '#4e3a2a', cloak: '#6a2e28' }),
    kit('handaxe', { offhand: 'handaxe' }, 'hide', { hair: 'topknot', beard: 'full', build: 'built' }, { armour: '#7a5a3a' }),
    kit('spear', {}, 'clothes', { helm: 'kettle' }, { armour: '#4a5a74' }),
    kit('crossbow', {}, 'coat', { helm: 'hat' }, { armour: '#54463c', cloak: '#3a3028' })
  ],
  thug: [
    null,
    kit('cleaver', {}, 'vest', { build: 'built' }, { armour: '#5a3a34' }),
    kit('maul', {}, 'leather', { build: 'huge' }, { armour: '#5a4636' }),
    kit('none', {}, 'shirt', { helm: 'flat-cap', build: 'stout' }, { armour: '#b8a888', hat: '#4a4a50' }),
    kit('club', { offhand: 'dagger' }, 'coat', { helm: 'kerchief' }, { armour: '#4a5058', cloak: '#7a3a2a' }),
    kit('handaxe', {}, 'hide', { build: 'built' }, { armour: '#7a5a3a' })
  ],
  berserker: [
    null,
    kit('battleaxe', { offhand: 'handaxe' }, 'hide', { cloak: 'fur', build: 'huge' }, { armour: '#5a4634' }),
    kit('greatsword', {}, 'leather', { build: 'huge' }, { armour: '#5a3a2a' }),
    kit('warhammer', { shield: 'round' }, 'hide', { helm: 'nasal', build: 'stout' }, { armour: '#8a7458' }),
    kit('spear', { shield: 'round' }, 'hide', { helm: 'fur-hat', build: 'built' }, { armour: '#6a5038', hat: '#4a3a2c' }),
    kit('handaxe', { offhand: 'handaxe' }, 'studded', { build: 'built' }, { armour: '#4a3a30' })
  ],
  veteran: [
    null,
    kit('greatsword', {}, 'breastplate', { helm: 'kettle', build: 'built' }, { armour: '#7a3a2e' }),
    kit('battleaxe', { shield: 'round' }, 'mail', { helm: 'nasal', cloak: 'fur', build: 'built' }),
    kit('halberd', {}, 'splint', { helm: 'sallet', build: 'average' }, { armour: '#3e4e62' }),
    kit('rapier', { offhand: 'dagger' }, 'coat', { helm: 'cavalier', feather: 'ostrich', cloak: 'short' }, { armour: '#5a4636', cloak: '#3a2c3e', hat: '#3a2c3e', feather: '#d8d0bc' }),
    kit('crossbow', {}, 'scale', { helm: 'cap' }, { armour: '#5a5a44' })
  ],
  assassin: [
    null,
    kit('shortsword', { offhand: 'dagger' }, 'leather', { cloak: 'hooded', build: 'skinny' }, { armour: '#3e3a44', cloak: '#4a4654' }),
    kit('hand-crossbow', { offhand: 'dagger' }, 'coat', { helm: 'hood', cloak: 'short', build: 'skinny' }, { armour: '#4a3a30', cloak: '#5a3230' }),
    kit('rapier', {}, 'coat', { helm: 'hat', build: 'skinny' }, { armour: '#3a4a5a', cloak: '#2e2a30' }),
    kit('club', { offhand: 'lantern' }, 'clothes', { helm: 'kerchief' }, { armour: '#6a5a44', cloak: '#4a5a44' }),
    kit('kukri', { offhand: 'kukri' }, 'studded', { helm: 'hood', cloak: 'torn', build: 'skinny' }, { armour: '#4a4238', cloak: '#38402e' })
  ],
  // one order, one robe: only what they hold and the hood change
  cultist: [
    null,
    kit('dagger', {}, 'robe', { helm: 'hood' }),
    kit('staff', {}, 'robe', { helm: 'hood', cloak: 'plain' }),
    kit('mace', {}, 'robe', { hair: 'bald', cloak: 'hooded' }),
    kit('sickle', { offhand: 'torch' }, 'robe', { helm: 'hood', cloak: 'torn' }),
    kit('book', {}, 'robe', { cloak: 'plain' })
  ],
  priest: [
    null,
    kit('staff', {}, 'robe', { helm: 'hood', cloak: 'plain' }),
    kit('book', {}, 'robe', { hair: 'bald' }),
    kit('flail', { shield: 'round' }, 'robe', { helm: 'coif' }),
    kit('lantern', {}, 'robe', { cloak: 'hooded' }),
    kit('mace', {}, 'robe', { cloak: 'short' })
  ],
  mage: [
    null,
    kit('wand', {}, 'robe', { cloak: 'hooded' }, { armour: '#5a2a3a', cloak: '#3e2030' }),
    kit('book', {}, 'robe', { helm: 'hat' }, { armour: '#3a5a4a', cloak: '#2c4438' }),
    kit('staff', {}, 'robe', { cloak: 'fur', beard: 'full' }, { armour: '#6a6256', cloak: '#4e483e' }),
    kit('wand', { offhand: 'dagger' }, 'coat', { helm: 'hood', cloak: 'short' }, { armour: '#4a3a62', cloak: '#362a4a' }),
    kit('staff', {}, 'robe', { helm: 'hood', cloak: 'torn' }, { armour: '#7a5a34', cloak: '#5a4228' })
  ],
  // small, quick raiders: goblins, kobolds and the like; mostly bareheaded, so what they are shows
  skirmisher: [
    kit('shortsword', { shield: 'round' }, 'leather', {}, { armour: '#6a4a30' }),
    kit('bow', {}, 'hide', {}, { armour: '#7a6a4a' }),
    kit('spear', {}, 'padded', { helm: 'cap' }, { armour: '#7a3a2a' }),
    kit('club', {}, 'clothes', { cloak: 'torn' }, { armour: '#5a5a34', cloak: '#4a4636' }),
    kit('handaxe', { shield: 'targe' }, 'studded', {}, { armour: '#4a4038' }),
    kit('dagger', { offhand: 'dagger' }, 'leather', { helm: 'hood', cloak: 'plain' }, { armour: '#4a3a2a', cloak: '#3c4a36' })
  ],
  // big raiders: orcs, bugbears, gnolls, lizardfolk
  raider: [
    kit('battleaxe', { shield: 'round' }, 'hide', {}, { armour: '#6a5038' }),
    kit('spear', {}, 'leather', {}, { armour: '#5a4030' }),
    kit('greataxe', {}, 'studded', {}, { armour: '#4a3a30' }),
    kit('bow', {}, 'hide', { cloak: 'fur' }, { armour: '#7a6648', cloak: '#4a4034' }),
    kit('morningstar', { shield: 'targe' }, 'mail', { helm: 'nasal' }),
    kit('handaxe', { offhand: 'handaxe' }, 'padded', { cloak: 'torn' }, { armour: '#6a3a2c', cloak: '#3a342c' })
  ],
  // the walking dead in what they were buried with
  skeleton: [
    null,
    kit('spear', {}, 'clothes', {}, { armour: '#5a4a44' }),
    kit('bow', {}, 'leather', {}, { armour: '#54483a' }),
    kit('battleaxe', { shield: 'heater' }, 'mail', { helm: 'nasal' }),
    kit('scimitar', {}, 'clothes', { cloak: 'torn' }, { armour: '#4a4e54', cloak: '#4a2c2a' }),
    kit('longsword', { shield: 'kite' }, 'breastplate', { helm: 'open', cloak: 'torn' })
  ]
}

/** The look the nth of a kind of group wears; undefined for a named one, or when it is the group's usual look. */
export function groupKit(group: string | undefined, n: number | undefined): Kit | undefined {
  const i = lookOf(n)
  return (group && i !== undefined && KITS[group]?.[i]) || undefined
}

/** Kinds of people named for their weapon: all of them carry one. */
const NAMED_FOR: [RegExp, string[]][] = [
  [/\b(crossbow(wo)?m[ae]n|arbal[ae]st(er|ier)s?)\b/, ['crossbow']],
  [/\blongbow(wo)?m[ae]n\b/, ['longbow']],
  [/\b(archers?|bow(wo)?m[ae]n)\b/, ['bow', 'longbow']],
  [/\b(spear|pike|lance)(wo)?m[ae]n\b/, ['spear']],
  [/\bhalberdiers?\b/, ['halberd']],
  [/\bsword(s?m[ae]n|swom[ae]n)\b/, ['longsword', 'shortsword', 'bastard-sword', 'greatsword']],
  [/\baxe(wo)?m[ae]n\b/, ['battleaxe', 'handaxe', 'greataxe']]
]

/** The weapons a name allows ("Crossbowman": a crossbow), the usual one first. */
export function weaponsInName(name: string): string[] | undefined {
  return NAMED_FOR.find(([re]) => re.test(name.toLowerCase()))?.[1]
}

/**
 * What goes in the hands when the weapon is already settled (by the name, the description or the sheet):
 * the group's own shields still differ from one member to the next, but never with a two-handed weapon.
 */
export function handsWith(weapon: string, usual: Opts, k: Kit | undefined): Opts {
  const shield = twoHanded(weapon) ? 'none' : ((k ?? { hands: usual }).hands.shield ?? 'none')
  return { weapon, shield, offhand: 'none' }
}
