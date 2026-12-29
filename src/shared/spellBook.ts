import { PF2E_MOVES } from './pf2eMoves'
import { PF2E_ACTIONS } from './pf2eActions'
import { pfSpells } from './pf2eSpells'
import { DND_FEATURES } from './dndFeatures'
import { CANTRIPS, GREAT_SPELLS } from './greatSpells'
import { LIBRARY_SPELLS } from './spellLibrary'
import type { EffectParams } from './effects'
import type { LookId } from './looks'

/**
 * The spell book: how each spell looks on the battlemap. One entry per spell (SRD 5.2 names, with
 * aliases for renamed spells such as Mage's Misty Step). cast_spell plays the
 * parts in order, then moves tokens (teleports, pulls), puts on lasting looks, auras and creations.
 * It never rolls damage or decides rulings; attack spells wait for the attack roll, so a miss
 * looks like a miss.
 */

/** One animation of a spell. Points are roles: the caster, the target, or each target in turn. */
export interface SpellPart extends EffectParams {
  /** A built-in effect preset to start from. */
  preset?: string
  /** Where it starts (projectile, beam, cone, strike, chain): default the caster. */
  from?: 'caster' | 'target'
  /** Where it goes or plays: default the target (the caster for self spells). */
  at?: 'caster' | 'target' | 'point'
  /** Play once for every target (Bless, Magic Missile's darts, Prayer of Healing). */
  each?: boolean
  /** Only when the attack hits / misses (attack spells), or the save fails / succeeds. */
  when?: 'hit' | 'miss' | 'failed' | 'saved'
  /** Sound as it starts (a sound effect name). */
  sound?: string
  /** Sound when a projectile lands. */
  hitSound?: string
  /** burst: a mote flies from the caster first (default the preset's). */
  travel?: boolean
  /** Log line words, e.g. "fire bolt". */
  label?: string
}

export const TELEPORT_STYLES = ['ghost', 'door', 'smoke', 'mist', 'flash', 'shadow', 'leap', 'roots'] as const
/** jet: not a teleport but a straight-line rush (Burning Jet): the token is dragged there on two jets of flame. */
export type TeleportStyle = (typeof TELEPORT_STYLES)[number] | 'jet'

export const CREATION_KINDS = ['arcane-hand', 'mage-hand', 'arcane-eye'] as const
export type CreationKind = (typeof CREATION_KINDS)[number]

export interface SpellLook {
  look: LookId
  /** A status preset to start from (STATUS_PRESETS id). */
  status?: string
  name?: string
  concentration?: boolean
  rounds?: number
  until?: 'start_of_caster_turn' | 'end_of_caster_turn' | 'start_of_target_turn' | 'end_of_target_turn'
  /** What it does, for the player's tooltip. */
  effect?: string
  /** Only on the caster (Shield, Mirror Image), not the targets. */
  self?: boolean
  /** On the caster too when it is among the targets (Courageous Anthem: the bard is inspired as well). */
  withCaster?: boolean
  /** Conditions it puts on the targets (Hold Person: Paralyzed). */
  conditions?: string[]
  /** Only when the save fails (Hold Person, Command). */
  onFail?: boolean
  /** Only when the attack hits (True Strike). */
  onHit?: boolean
  /** A count after the look id (Mirror Image: 3). */
  count?: number
  /** Conditions instead on a critical hit or critical success (2e: Frightened 2). */
  critConditions?: string[]
  /** A colour for the look (Winter Sleet's icy aura). */
  color?: string
  /** A critical hit or critical success: its own name (Bon Mot: -3) and length (Goblin Song: 1 minute). */
  critName?: string
  critRounds?: number
  /**
   * 2e saves: what each degree leaves on the target (Fear: frightened 1, 2 or 3; Laughing Fit: no reactions,
   * slowed, prone). A degree that is left out leaves nothing.
   */
  degrees?: Partial<Record<'critical failure' | 'failure' | 'success' | 'critical success', { conditions?: string[]; look?: LookId; name?: string; effect?: string; rounds?: number }>>
  /** Repeating save at the end of each of the target's turns (Hold Person). */
  repeatSave?: 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'
}

export interface SpellEntry {
  id: string
  name: string
  aliases?: string[]
  level: number
  /** What the player clicks when they cast it from their sheet: nothing (self), a creature, or a square. */
  aim: 'self' | 'creature' | 'point'
  /** Needs an attack roll first: a spell attack, or a weapon attack (True Strike). */
  attack?: 'spell' | 'weapon' | 'skill'
  /** Each target is a separate attack (Scorching Ray). */
  rays?: number
  /** Ability for the target's saving throw, when it has one. */
  save?: 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'
  /** An area spell: the area animation plays once for everyone, so the saves are not rolled per target first. */
  areaSave?: boolean
  /** The cast animation, in order. */
  parts: SpellPart[]
  /** A later use on another turn (cast_spell with again: true): a hand moving. */
  again?: SpellPart[]
  teleport?: { feet: number; style: TeleportStyle; carry?: boolean }
  look?: SpellLook
  /**
   * An aura preset (auras.ts) it puts on the map: on the caster (emanation) or at the point. name, size (feet) and note
   * replace the preset's (2e's own rules on a zone both games have).
   */
  aura?: { preset: string; on: 'caster' | 'point'; name?: string; size?: number; note?: string; color?: string; color2?: string }
  creation?: CreationKind
  /** The caster picks an element, which colours it (Chromatic Orb). */
  elements?: readonly string[]
  /** Pulls the target this many feet toward the caster on a failed save. */
  pull?: number
  /** Magic Missile: darts at 1st level (one more per slot level above). */
  darts?: number
  /** Banishment: a failed save hides the creature (it is gone); cast again (again: true) when it returns. */
  banish?: boolean
  /** Delayed Blast Fireball: again plays at its aura's square and ends that aura. */
  detonate?: boolean
  /** A short note for the GM about what the app does and doesn't do. */
  gm?: string
  // ---- 2e moves (pf2eMoves.ts) ----
  /** Only in this game system (left out of the spell list a 5e GM sees). */
  system?: 'pf2e'
  /** "uses" (an impulse or an action) instead of "casts". */
  verb?: string
  /** The weapon attack on the sheet whose name has all these words (Elemental Blast's ranged or melee attack). */
  weaponMatch?: string[]
  /** attack 'skill': the sheet skill rolled against the target's DC (Athletics to Trip). */
  skill?: string
  /** A 2e save (basic save or not): degrees of success, critical failures pushed. */
  pfSave?: 'Fortitude' | 'Reflex' | 'Will'
  /** Pushed straight away from the user: on a hit (critFeet on a critical hit), a failed save (critFeet on a critical failure), a critical failure only, or always. */
  push?: { feet: number; critFeet?: number; on: 'hit' | 'failed' | 'critfail' | 'always' }
  /** Runs to `at` first (Sudden Charge), dust trailing, then the Strike. */
  dash?: boolean
  /**
   * Burning Jet: rushes in a straight line toward `at`, up to this many feet (stops at a wall or a creature),
   * dragged by two jets of flame and leaving a thin trail of fire. `feet` in cast_spell can lengthen it (60 at 6th).
   */
  jet?: { feet: number }
  /** An overflow impulse: ends the kineticist's aura (Channel Elements). */
  overflow?: boolean
  /** actions: 2 makes the water gather in the hand first (a two-action Elemental Blast). */
  gatherable?: boolean
  /** 2e Elemental Blast: Weapon Infusion can shape it (melee: blade, maul, whip; ranged: bow, sling, javelin). */
  infusable?: 'melee' | 'ranged'
  /**
   * 2e save spells aimed at creatures: each save is rolled first and then the animation plays for that
   * creature, showing the outcome (unaffected: it shakes it off; a critical failure: bigger).
   */
  saveFirst?: boolean
  /**
   * A 5e feature that catches many at once (Turn Undead): every save is rolled first, then the animation plays once
   * and shows those who failed caught in it, or all of them when a save only halves the harm.
   */
  rollFirst?: 'failed' | 'all'
  /** saveFirst: the degree from which the creature is unaffected (Command: success; Fear: only a critical success). */
  unaffectedOn?: 'success' | 'critical success'
  /** Plays before the attack roll (Reactive Strike's glint). */
  preRoll?: SpellPart[]
  /** A 5e class feature (dndFeatures.ts): its class and subclass, for the GM's list; rider: used on a weapon hit (or miss). */
  feature?: { class: string; subclass?: string; rider?: 'hit' | 'miss' }
}

const FIRE: [string, string] = ['#ff6a1a', '#ffd24a']
const ARCANE: [string, string] = ['#a46cff', '#f0e2ff']
const HOLY: [string, string] = ['#ffe27a', '#fffbe8']
const HEAL: [string, string] = ['#7ee0a1', '#e8fff0']

/** Colours for spells that take an element (Protection from Energy, Chromatic Orb). */
export const ELEMENT_COLORS: Record<string, [string, string]> = {
  water: ['#2f8fd8', '#d8f3ff'],
  fire: ['#ff6a1a', '#ffd24a'],
  cold: ['#8fd8ff', '#f0fdff'],
  lightning: ['#9fd4ff', '#ffffff'],
  thunder: ['#b9c6ff', '#ffffff'],
  acid: ['#9bd13a', '#e5ff8a'],
  poison: ['#7bbf3a', '#d6f59a']
}

/** Particles for a spell that takes an element (Chromatic Orb). */
export const ELEMENT_PARTICLES: Record<string, 'embers' | 'frost' | 'sparks' | 'smoke' | 'drops'> = {
  fire: 'embers',
  cold: 'frost',
  lightning: 'sparks',
  thunder: 'smoke',
  acid: 'drops',
  poison: 'smoke'
}

const WARD_ELEMENTS = ['acid', 'cold', 'fire', 'lightning', 'thunder'] as const
const ORB_ELEMENTS = ['acid', 'cold', 'fire', 'lightning', 'poison', 'thunder'] as const

export const SPELLS: SpellEntry[] = [
  // ------------------------------------------------------------------ weapons and wards
  {
    id: 'prestidigitation',
    name: 'Prestidigitation',
    level: 0,
    aim: 'point',
    parts: [{ recipe: 'arcane', form: 'boon', variant: 'star', color: '#ffcf7a', color2: '#fff6e0', particles: 'motes', label: 'a small trick of magic', sound: 'magic-cast' }]
  },
  {
    id: 'shield',
    name: 'Shield',
    level: 1,
    aim: 'self',
    parts: [{ recipe: 'ward', shape: 'hex', at: 'caster', color: '#8fc4ff', color2: '#e8f4ff', glow: 1.6, particles: 'sparks', particleCount: 30, duration: 800, label: 'shield', sound: 'shield-block' }],
    look: { look: 'shield', name: 'Shield', until: 'start_of_caster_turn', self: true, effect: '+5 AC' },
    gm: 'Renn\'s Cover Drill: give target to put it on an ally instead.'
  },
  {
    id: 'expeditious-retreat',
    name: 'Expeditious Retreat',
    level: 1,
    aim: 'self',
    parts: [{ recipe: 'nova', at: 'caster', color: '#cfe8ff', color2: '#ffffff', radius: 5, ring: true, glow: 0.8, particles: 'smoke', particleCount: 30, duration: 700, label: 'a rush of wind', sound: 'sword-miss' }],
    look: { look: 'retreat', name: 'Expeditious Retreat', concentration: true, rounds: 100, self: true, effect: 'Dash as a bonus action' }
  },
  {
    id: 'magic-missile',
    name: 'Magic Missile',
    level: 1,
    aim: 'creature',
    darts: 3,
    parts: [{ preset: 'darts', label: 'glowing darts', sound: 'magic-cast', hitSound: 'arrow-hit' }],
    gm: 'targets: one entry per dart (repeat a name for more darts at it). They always hit.'
  },
  {
    id: 'alarm',
    name: 'Alarm',
    level: 1,
    aim: 'point',
    parts: [{ recipe: 'glyph', color: '#bcd6ff', color2: '#ffffff', radius: 10, particles: 'runes', particleCount: 30, glow: 0.8, duration: 1600, label: 'a ward of warning', sound: 'heal-chime' }]
  },
  {
    id: 'burning-hands',
    name: 'Burning Hands',
    level: 1,
    aim: 'point',
    save: 'dex',
    parts: [{ preset: 'cone-fire', length: 15, label: 'sheet of flame', sound: 'fire-whoosh' }]
  },
  {
    id: 'misty-step',
    name: 'Misty Step',
    level: 2,
    aim: 'point',
    teleport: { feet: 30, style: 'mist' },
    parts: []
  },
  {
    id: 'shatter',
    name: 'Shatter',
    aliases: ["Hartwell's Shatter", 'Hartwells Shatter'],
    level: 2,
    aim: 'point',
    save: 'con',
    parts: [{ preset: 'shatter', radius: 10, shake: 1, scorch: true, label: 'shatter', sound: 'thunder' }]
  },
  {
    id: 'mirror-image',
    name: 'Mirror Image',
    level: 2,
    aim: 'self',
    parts: [{ recipe: 'glyph', at: 'caster', color: '#b9d4ff', color2: '#ffffff', radius: 5, particles: 'motes', particleCount: 40, glow: 1.2, duration: 900, label: 'images split away', sound: 'magic-cast' }],
    look: { look: 'mirror', name: 'Mirror Image', rounds: 10, self: true, count: 3, effect: 'three illusory duplicates' },
    gm: 'When a duplicate takes a hit, spell_action {action: "pop_image", token: the caster} removes one.'
  },
  {
    id: 'haste',
    name: 'Haste',
    level: 3,
    aim: 'creature',
    parts: [
      { recipe: 'projectile', head: 'none', color: '#ffd24a', color2: '#fff6c8', size: 0.6, trail: true, glow: 1.2, particles: 'motes', particleCount: 16, duration: 420, label: 'haste' },
      { recipe: 'glyph', color: '#ffd24a', color2: '#fff6c8', radius: 3, particles: 'sparks', particleCount: 30, glow: 1.4, duration: 900, sound: 'magic-cast' }
    ],
    look: { look: 'haste', status: 'haste', concentration: true, rounds: 10 }
  },
  {
    id: 'protection-from-energy',
    elements: WARD_ELEMENTS,
    name: 'Protection from Energy',
    level: 3,
    aim: 'creature',
    parts: [{ recipe: 'ward', shape: 'bubble', color: '#ff9a4a', color2: '#ffe0b0', glow: 1.2, particles: 'motes', particleCount: 30, duration: 1000, label: 'energy ward', sound: 'magic-cast' }],
    look: { look: 'protected', name: 'Protection from Energy', concentration: true, rounds: 600, effect: 'resistance to one damage type' },
    gm: 'element: fire, cold, lightning, thunder or acid (colours the ward).'
  },
  {
    id: 'dimension-door',
    name: 'Dimension Door',
    level: 4,
    aim: 'point',
    teleport: { feet: 500, style: 'door', carry: true },
    parts: [],
    gm: 'with: a willing creature within 5 ft that comes along (it lands next to the caster).'
  },
  {
    id: 'cape-of-the-mountebank',
    name: 'Dimension Door (Cape of the Mountebank)',
    aliases: ['Cape of the Mountebank', 'Mountebank Cape'],
    level: 4,
    aim: 'point',
    teleport: { feet: 500, style: 'smoke', carry: true },
    parts: [],
    gm: 'Vanishes in a cloud of smoke and appears in another.'
  },

  {
    id: 'fire-shield',
    name: 'Fire Shield',
    aliases: ['Warm Shield', 'Chill Shield'],
    level: 4,
    aim: 'self',
    elements: ['fire', 'cold'],
    parts: [
      // A ring of fire (or frost) flares round the caster...
      { recipe: 'nova', at: 'caster', color: FIRE[0], color2: FIRE[1], radius: 10, ring: true, glow: 1.6, particles: 'embers', particleCount: 90, shake: 0.2, duration: 900, label: 'a ring of flame flares', sound: 'fire-whoosh' },
      // ...then tongues of flame whirl up round the body and settle into a cloak.
      { recipe: 'ward', shape: 'flames', at: 'caster', color: FIRE[0], color2: FIRE[1], size: 1.5, glow: 1.6, particles: 'embers', particleCount: 60, duration: 1500, label: 'wreathed in flame', sound: 'magic-cast' }
    ],
    again: [
      // A creature hits the caster in melee: the flames lash back at it.
      { recipe: 'beam', color: FIRE[0], color2: FIRE[1], width: 6, wobble: 0.6, glow: 2, particles: 'embers', particleCount: 90, shake: 0.3, duration: 700, label: 'the fire shield lashes back', sound: 'fire-whoosh' },
      { recipe: 'burst', color: FIRE[0], color2: FIRE[1], radius: 6, glow: 1.8, particles: 'embers', particleCount: 90, shake: 0.3, duration: 900 }
    ],
    look: { look: 'fire-shield', name: 'Fire Shield', self: true, rounds: 100, effect: 'warm (fire): resist cold; chill (cold): resist fire. A creature within 5 ft that hits them in melee takes 2d8 of that damage. Bright light 10 ft, dim 10 ft more' },
    gm: 'element: "fire" for the warm shield, "cold" for the chill shield (it colours the flames blue-white). When a creature within 5 ft hits them in melee: cast again with target = the attacker and the same element (roll the 2d8 yourself).'
  },

  // ------------------------------------------------------------------ arcane
  {
    id: 'fire-bolt',
    name: 'Fire Bolt',
    level: 0,
    aim: 'creature',
    attack: 'spell',
    parts: [{ preset: 'bolt-fire', label: 'fire bolt', sound: 'fire-whoosh', hitSound: 'explosion' }]
  },
  {
    id: 'mage-hand',
    name: 'Mage Hand',
    level: 0,
    aim: 'point',
    creation: 'mage-hand',
    parts: [{ recipe: 'glyph', at: 'point', color: '#bfffe0', color2: '#ffffff', radius: 2.5, particles: 'motes', particleCount: 20, glow: 1, duration: 800, label: 'a spectral hand', sound: 'magic-cast' }]
  },
  {
    id: 'message',
    name: 'Message',
    level: 0,
    aim: 'creature',
    parts: [{ recipe: 'projectile', head: 'none', color: '#dfe6ff', color2: '#ffffff', size: 0.45, arc: 0.4, trail: true, glow: 0.8, particles: 'motes', particleCount: 18, impact: false, duration: 900, label: 'a whisper', sound: 'magic-cast' }]
  },
  {
    id: 'mage-armor',
    name: 'Mage Armor',
    level: 1,
    aim: 'creature',
    parts: [{ recipe: 'ward', shape: 'plates', color: ARCANE[0], color2: ARCANE[1], glow: 1.2, particles: 'motes', particleCount: 24, duration: 1000, label: 'armour of force', sound: 'magic-cast' }],
    look: { look: 'mage-armor', status: 'mage-armor', rounds: 4800 }
  },
  {
    id: 'feather-fall',
    name: 'Feather Fall',
    level: 1,
    aim: 'creature',
    parts: [{ recipe: 'burst', each: true, color: '#f2efe6', color2: '#ffffff', radius: 4, ring: true, glow: 0.6, particles: 'feathers', particleCount: 30, duration: 1200, label: 'feathers', sound: 'heal-chime' }],
    look: { look: 'feather', name: 'Feather Fall', rounds: 10, effect: 'falls 60 ft a round, no falling damage' }
  },
  {
    id: 'detect-magic',
    name: 'Detect Magic',
    level: 1,
    aim: 'self',
    parts: [{ recipe: 'nova', at: 'caster', color: ARCANE[0], color2: ARCANE[1], radius: 30, ring: true, glow: 0.9, particles: 'runes', particleCount: 60, duration: 1500, label: 'a ripple of magic sight', sound: 'magic-cast' }],
    look: { look: 'detect', name: 'Detect Magic', concentration: true, rounds: 100, self: true, effect: 'senses magic within 30 ft' }
  },
  {
    id: 'identify',
    name: 'Identify',
    level: 1,
    aim: 'point',
    parts: [{ recipe: 'arcane', form: 'boon', variant: 'book', color: '#ffe27a', color2: '#fffbe8', particles: 'runes', label: 'runes of reading', sound: 'heal-chime' }]
  },
  {
    id: 'comprehend-languages',
    name: 'Comprehend Languages',
    level: 1,
    aim: 'self',
    parts: [{ recipe: 'arcane', form: 'boon', variant: 'speech', at: 'caster', color: '#9fd8c8', color2: '#f0fff8', particles: 'runes', label: 'understanding', sound: 'magic-cast' }]
  },
  {
    id: 'find-familiar',
    name: 'Find Familiar',
    level: 1,
    aim: 'point',
    parts: [{ recipe: 'glyph', at: 'point', color: '#d9a2ff', color2: '#fff0ff', radius: 5, particles: 'smoke', particleCount: 60, glow: 1.2, duration: 1800, label: 'a summoning circle and incense smoke', sound: 'heal-chime' }],
    gm: 'summon: the familiar\'s token (e.g. Ledger); it appears on the circle.'
  },
  {
    id: 'scorching-ray',
    name: 'Scorching Ray',
    level: 2,
    aim: 'creature',
    attack: 'spell',
    rays: 3,
    // Each ray: fire gathers at the caster's hand for a moment, then a thin laser of flame lances out.
    parts: [{ recipe: 'beam', charge: true, color: '#ff6a1a', color2: '#ffe08a', width: 1, wobble: 0.04, size: 1.1, glow: 1.8, particles: 'embers', particleCount: 40, shake: 0.2, duration: 1100, label: 'scorching ray', sound: 'force-swell', hitSound: 'fire-whoosh' }],
    gm: 'targets: one entry per ray (3, +1 per slot level above 2nd); each ray is its own attack roll.'
  },
  {
    id: 'greater-invisibility',
    name: 'Greater Invisibility',
    level: 4,
    aim: 'creature',
    parts: [
      { recipe: 'projectile', head: 'none', color: '#c9d8ff', color2: '#ffffff', size: 0.5, trail: true, glow: 0.8, particles: 'motes', particleCount: 12, duration: 400, label: 'a touch of fading light', sound: 'magic-cast' },
      { recipe: 'nova', at: 'point', color: '#c9d8ff', color2: '#ffffff', radius: 3, glow: 0.6, particles: 'motes', particleCount: 40, duration: 1100, label: 'fades from sight', sound: 'mist-step' }
    ],
    look: { look: 'unseen', status: 'greater-invisibility', concentration: true, rounds: 10, conditions: ['Invisible'] },
    gm: 'Shows a faint shimmer only to the party; hide the token from enemies\' view as you usually would.'
  },
  {
    id: 'hold-person',
    name: 'Hold Person',
    level: 2,
    aim: 'creature',
    save: 'wis',
    parts: [
      { recipe: 'projectile', head: 'none', color: '#f2c94c', color2: '#fff3c0', size: 0.6, trail: true, glow: 1, particles: 'motes', particleCount: 14, duration: 450, label: 'binding light', sound: 'magic-cast' },
      { recipe: 'bind', color: '#f2c94c', color2: '#fff3c0', radius: 3, glow: 1.2, particles: 'sparks', particleCount: 24, duration: 1100, when: 'failed', sound: 'shield-block' },
      { recipe: 'bind', color: '#f2c94c', color2: '#fff3c0', radius: 3, glow: 0.6, particles: 'motes', particleCount: 10, duration: 600, when: 'saved' }
    ],
    look: { look: 'held', status: 'hold-person', concentration: true, rounds: 10, onFail: true, conditions: ['Paralyzed'], repeatSave: 'wis' }
  },
  {
    id: 'levitate',
    name: 'Levitate',
    level: 2,
    aim: 'creature',
    save: 'con',
    parts: [{ recipe: 'arcane', form: 'boon', variant: 'chevrons', color: '#a8e0ff', color2: '#ffffff', particles: 'motes', label: 'lifting magic', sound: 'magic-cast' }],
    look: { look: 'levitate', name: 'Levitate', concentration: true, rounds: 100, effect: 'floats up to 20 ft; moves only by pushing or pulling' },
    gm: 'An unwilling creature makes a Con save first (give save_dc).'
  },
  {
    id: 'dispel-magic',
    name: 'Dispel Magic',
    level: 3,
    aim: 'creature',
    parts: [
      { recipe: 'projectile', head: 'none', color: '#cfe6ff', color2: '#ffffff', size: 0.7, trail: true, glow: 1, particles: 'motes', particleCount: 16, duration: 450, label: 'dispel magic', sound: 'magic-cast' },
      { recipe: 'glyph', color: '#cfe6ff', color2: '#ffffff', radius: 5, particles: 'runes', particleCount: 50, glow: 1.4, duration: 1100 }
    ],
    gm: 'It only animates: end the dispelled statuses and auras yourself (end_status, end_aura).'
  },
  {
    id: 'fireball',
    name: 'Fireball',
    level: 3,
    aim: 'point',
    save: 'dex',
    parts: [{ preset: 'fireball', label: 'fireball', sound: 'fire-whoosh' }]
  },
  {
    id: 'counterspell',
    name: 'Counterspell',
    level: 3,
    aim: 'creature',
    parts: [
      { recipe: 'projectile', head: 'shard', color: '#7fe0ff', color2: '#ffffff', size: 0.9, trail: true, glow: 1.6, particles: 'runes', particleCount: 24, duration: 350, label: 'counterspell', sound: 'magic-cast' },
      { recipe: 'glyph', color: '#ff5a6a', color2: '#ffffff', radius: 4, particles: 'sparks', particleCount: 60, glow: 1.4, shake: 0.2, duration: 800, sound: 'shield-block' }
    ],
    gm: 'Aim it at the enemy caster: its spell is snuffed in a burst of broken runes.'
  },
  {
    id: 'sending',
    name: 'Sending',
    level: 3,
    aim: 'self',
    parts: [{ recipe: 'arcane', form: 'boon', variant: 'speech', at: 'caster', color: '#cfe6ff', color2: '#ffffff', particles: 'runes', label: 'a message sent far away', sound: 'heal-chime' }]
  },
  {
    id: 'wall-of-fire',
    name: 'Wall of Fire',
    level: 4,
    aim: 'point',
    save: 'dex',
    aura: { preset: 'wall-of-fire', on: 'point' },
    parts: [{ recipe: 'pillar', at: 'point', color: '#ff5a14', color2: '#ffd24a', radius: 5, glow: 1.6, particles: 'embers', particleCount: 120, shake: 0.4, power: 'big', duration: 1100, label: 'a wall of fire roars up', sound: 'fire-whoosh' }],
    gm: 'toward or facing aims the wall; ring: true makes a ring 20 ft across instead.'
  },
  {
    id: 'arcane-eye',
    name: 'Arcane Eye',
    level: 4,
    aim: 'point',
    creation: 'arcane-eye',
    parts: [{ recipe: 'glyph', at: 'point', color: '#7fe0ff', color2: '#e8fbff', radius: 2.5, particles: 'motes', particleCount: 20, glow: 1, duration: 900, label: 'an invisible eye', sound: 'magic-cast' }]
  },
  {
    id: 'chromatic-orb',
    elements: ORB_ELEMENTS,
    name: 'Chromatic Orb',
    level: 1,
    aim: 'creature',
    attack: 'spell',
    rays: 6,
    parts: [{ recipe: 'projectile', head: 'orb', color: '#c9a2ff', color2: '#ffffff', size: 1.1, arc: 0.35, trail: true, glow: 1.7, particles: 'sparks', particleCount: 45, shake: 0.2, label: 'chromatic orb', sound: 'magic-cast', hitSound: 'force-hit' }],
    gm: 'element: acid, cold, fire, lightning, poison or thunder (colours the orb). Leaps: targets in order, the first is the main target and each next one a leap; each is its own attack roll and flies on from the one before. Give a leap target only when two d8s matched.'
  },
  {
    id: 'see-invisibility',
    name: 'See Invisibility',
    level: 2,
    aim: 'self',
    parts: [{ recipe: 'ward', shape: 'eye', at: 'caster', color: '#d8d0ff', color2: '#ffffff', glow: 1.2, particles: 'motes', particleCount: 30, duration: 1200, label: 'eyes that catch the unseen', sound: 'mist-step' }],
    look: { look: 'see-invisible', name: 'See Invisibility', rounds: 600, self: true, effect: 'sees invisible creatures and objects, and into the Ethereal Plane' }
  },
  {
    id: 'scrying',
    name: 'Scrying',
    level: 5,
    aim: 'self',
    parts: [{ recipe: 'ward', shape: 'eye', at: 'caster', color: '#7fe0ff', color2: '#e8fbff', glow: 1.3, particles: 'runes', particleCount: 30, duration: 1500, label: 'a scrying eye opens', sound: 'magic-cast' }],
    look: { look: 'scrying', name: 'Scrying', concentration: true, rounds: 100, self: true, effect: 'sees and hears through a distant sensor' }
  },
  {
    id: 'arcane-hand',
    name: "Arcane Hand",
    aliases: ['Mage\'s Hand of Force'],
    level: 5,
    aim: 'point',
    creation: 'arcane-hand',
    parts: [{ recipe: 'glyph', at: 'point', color: '#8f7bff', color2: '#e6dcff', radius: 6, particles: 'runes', particleCount: 50, glow: 1.6, power: 'big', duration: 1100, label: 'a great hand of force', sound: 'magic-cast' }],
    gm: 'Then spell_action with the hand: move, fist (attack), shove, grasp, crush, interpose, release.'
  },
  {
    id: 'chain-lightning',
    name: 'Chain Lightning',
    level: 6,
    aim: 'creature',
    save: 'dex',
    parts: [{ preset: 'chain-lightning', label: 'chain lightning', sound: 'lightning' }],
    gm: 'target: the first creature; targets: the next ones it leaps to.'
  },
  {
    id: 'tiny-hut',
    name: "Tiny Hut",
    aliases: ['Tiny Hut'],
    level: 3,
    aim: 'self',
    aura: { preset: 'tiny-hut', on: 'point' },
    parts: [{ recipe: 'glyph', at: 'caster', color: '#a46cff', color2: '#f0e2ff', radius: 10, particles: 'motes', particleCount: 60, glow: 1, duration: 1400, label: 'a dome of force', sound: 'heal-chime' }]
  },
  {
    id: 'glyph-of-warding',
    name: 'Glyph of Warding',
    level: 3,
    aim: 'point',
    parts: [{ recipe: 'glyph', at: 'point', color: '#9fd0ff', color2: '#ffffff', radius: 3, particles: 'runes', particleCount: 40, glow: 1.2, duration: 1800, label: 'a glyph is inscribed', sound: 'heal-chime' }],
    again: [{ preset: 'fireball', travel: false, radius: 20, label: 'the glyph explodes', sound: 'explosion' }],
    gm: 'again: true when it is triggered (an Explosive Rune) plays the blast at the glyph.'
  },
  {
    id: 'private-sanctum',
    name: 'Private Sanctum',
    aliases: ["Private Sanctum"],
    level: 4,
    aim: 'point',
    parts: [
      { recipe: 'glyph', at: 'point', color: '#a46cff', color2: '#f0e2ff', radius: 15, particles: 'runes', particleCount: 80, glow: 1, duration: 1800, label: 'wards settle on the room', sound: 'heal-chime' }
    ]
  },
  {
    id: 'fly',
    name: 'Fly',
    level: 3,
    aim: 'creature',
    parts: [{ recipe: 'arcane', form: 'boon', variant: 'feather', color: '#cfe6ff', color2: '#ffffff', particles: 'feathers', label: 'flight', sound: 'heal-chime' }],
    look: { look: 'fly', name: 'Fly', concentration: true, rounds: 100, effect: 'fly speed 60 ft' }
  },

  {
    id: 'ice-storm',
    name: 'Ice Storm',
    level: 4,
    aim: 'point',
    save: 'dex',
    aura: { preset: 'ice-storm', on: 'point' },
    parts: [
      // Dark cloud gathers, then hail hammers down across the whole cylinder.
      { recipe: 'burst', at: 'point', color: '#3e4a5c', color2: '#8fa4bc', radius: 20, glow: 0.2, particles: 'smoke', particleCount: 90, duration: 1000, label: 'a storm cloud gathers', sound: 'thunder-far' },
      { preset: 'ice-storm', at: 'point', strikes: 18, duration: 2600, label: 'hail hammers down', sound: 'frost' }
    ],
    gm: 'Leaves the ground icy (difficult terrain) until the end of her next turn; the app ends it.'
  },
  {
    id: 'cone-of-cold',
    name: 'Cone of Cold',
    level: 5,
    aim: 'point',
    save: 'con',
    parts: [
      // Frost gathers in her hands for a breath...
      { recipe: 'glyph', at: 'caster', color: '#8fd8ff', color2: '#ffffff', radius: 2, particles: 'frost', particleCount: 40, glow: 1.6, duration: 500, label: 'frost gathers', sound: 'force-swell' },
      // ...then a roaring blast of cold, leaving the ground rimed white.
      { preset: 'cone-of-cold', length: 60, particleCount: 300, shake: 0.6, duration: 1700, label: 'a blast of killing cold', sound: 'frost' }
    ]
  },
  {
    id: 'wall-of-force',
    name: 'Wall of Force',
    level: 5,
    aim: 'point',
    aura: { preset: 'wall-of-force', on: 'point' },
    parts: [
      { recipe: 'glyph', at: 'point', color: '#b8a8ff', color2: '#f4f0ff', radius: 5, particles: 'runes', particleCount: 40, glow: 1.4, duration: 700, label: 'a wall of force', sound: 'force-swell' },
      { recipe: 'nova', at: 'point', color: '#b8a8ff', color2: '#f4f0ff', radius: 15, ring: true, glow: 1.6, particles: 'sparks', particleCount: 80, shake: 0.4, power: 'big', duration: 900, sound: 'shield-block' }
    ],
    gm: 'A 100-ft wall: toward aims it. ring: true makes a 10-ft-radius dome or sphere instead. Tokens are not stopped by it: move them yourself.'
  },
  {
    id: 'delayed-blast-fireball',
    name: 'Delayed Blast Fireball',
    level: 7,
    aim: 'point',
    save: 'dex',
    detonate: true,
    aura: { preset: 'delayed-blast-fireball', on: 'point' },
    parts: [
      // A bead of fire, brighter than a fireball's, floats slowly to the square and hangs there glowing.
      { recipe: 'projectile', head: 'orb', color: '#ff7a1a', color2: '#fff0b0', size: 1.3, arc: 0.4, trail: true, glow: 2, particles: 'embers', particleCount: 60, easing: 'ease-in-out', duration: 1600, impact: false, label: 'a glowing bead of fire', sound: 'force-swell' },
      { recipe: 'glyph', at: 'point', color: '#ff7a1a', color2: '#ffe08a', radius: 4, particles: 'embers', particleCount: 30, glow: 1.6, duration: 900 }
    ],
    again: [
      // It goes off: bigger than a fireball.
      { preset: 'fireball', at: 'point', travel: false, power: 'epic', radius: 20, particleCount: 300, shake: 1, duration: 2000, label: 'the bead detonates', sound: 'explosion' }
    ],
    gm: 'The bead hangs (+1d6 fire each turn it waits). When it goes off (concentration ends, or something touches it): cast again (again: true); the blast plays on the bead and the bead goes.'
  },

  // ------------------------------------------------------------------ Berno
  {
    id: 'divine-smite',
    name: 'Divine Smite',
    level: 1,
    aim: 'creature',
    parts: [
      { recipe: 'pillar', color: HOLY[0], color2: HOLY[1], radius: 3, glow: 2, particles: 'motes', particleCount: 80, shake: 0.5, power: 'big', duration: 900, label: 'divine smite', sound: 'heal-chime' },
      { recipe: 'strike', color: HOLY[0], color2: HOLY[1], particles: 'sparks', particleCount: 30, glow: 1.6, sound: 'sword-hit' }
    ],
    gm: 'Cast after the hit is known, so it always plays as a hit.'
  },
  {
    id: 'bless',
    name: 'Bless',
    level: 1,
    aim: 'creature',
    parts: [{ recipe: 'arcane', form: 'boon', variant: 'sun', each: true, color: HOLY[0], color2: HOLY[1], particles: 'motes', label: 'blessing', sound: 'heal-chime' }],
    look: { look: 'bless', status: 'bless', concentration: true, rounds: 10 }
  },
  {
    id: 'healing-word',
    name: 'Healing Word',
    level: 1,
    aim: 'creature',
    parts: [
      { recipe: 'projectile', head: 'none', color: '#ffe9a8', color2: '#ffffff', size: 0.7, arc: 0.6, trail: true, glow: 1.2, particles: 'motes', particleCount: 18, impact: false, duration: 520, label: 'a word of healing', sound: 'heal-chime' },
      { preset: 'healing-glow' }
    ]
  },
  {
    id: 'lesser-restoration',
    name: 'Lesser Restoration',
    level: 2,
    aim: 'creature',
    parts: [
      { recipe: 'arcane', form: 'boon', variant: 'heart', color: HEAL[0], color2: HEAL[1], particles: 'motes', label: 'restoring light', sound: 'heal-chime' },
      { preset: 'healing-glow' }
    ]
  },
  {
    id: 'prayer-of-healing',
    name: 'Prayer of Healing',
    level: 2,
    aim: 'creature',
    parts: [{ preset: 'healing-glow', each: true, radius: 4, particleCount: 40, duration: 1400, label: 'a prayer of healing', sound: 'heal-chime' }]
  },
  {
    id: 'aid',
    name: 'Aid',
    level: 2,
    aim: 'creature',
    parts: [{ recipe: 'arcane', form: 'boon', variant: 'heart', each: true, color: '#ffe9a8', color2: '#ffffff', particles: 'motes', label: 'aid', sound: 'heal-chime' }],
    look: { look: 'aid', name: 'Aid', rounds: 4800, effect: '+5 HP maximum and current HP' }
  },
  {
    id: 'protection-from-evil-and-good',
    name: 'Protection from Evil and Good',
    level: 1,
    aim: 'creature',
    parts: [{ recipe: 'ward', shape: 'bubble', color: '#f6f0d8', color2: '#ffffff', glow: 1.2, particles: 'motes', particleCount: 24, duration: 1000, label: 'a holy ward', sound: 'heal-chime' }],
    look: { look: 'warded', status: 'protection-from-evil-and-good', concentration: true, rounds: 100 }
  },
  {
    id: 'command',
    name: 'Command',
    level: 1,
    aim: 'creature',
    save: 'wis',
    parts: [
      { recipe: 'arcane', form: 'boon', variant: 'crown', color: '#e8b23a', color2: '#fff0c0', particles: 'sparks', shake: 0.15, label: 'a word of command', sound: 'thunder-far' }
    ],
    look: { look: 'commanded', status: 'command', onFail: true },
    gm: 'Grovel: add Prone yourself.'
  },
  {
    id: 'banishment',
    name: 'Banishment',
    level: 4,
    aim: 'creature',
    save: 'cha',
    banish: true,
    parts: [
      { recipe: 'glyph', color: '#ffe27a', color2: '#fffbe8', radius: 4, particles: 'runes', particleCount: 40, glow: 1.4, duration: 900, label: 'a circle of banishment', sound: 'magic-cast' },
      { recipe: 'glyph', rift: true, color: '#7a4cff', color2: '#ffe9a8', radius: 6, glow: 1.6, particles: 'motes', particleCount: 80, shake: 0.4, power: 'big', duration: 2000, when: 'failed', label: 'a rift swallows it', sound: 'force-swell' },
      { recipe: 'glyph', rift: true, miss: true, color: '#7a4cff', color2: '#ffe9a8', radius: 5, glow: 1, particles: 'motes', particleCount: 40, duration: 1600, when: 'saved', label: 'the rift gutters shut', sound: 'sword-miss' }
    ],
    again: [{ recipe: 'glyph', rift: true, color: '#7a4cff', color2: '#ffe9a8', radius: 5, glow: 1.4, particles: 'motes', particleCount: 50, duration: 1600, label: 'a rift opens and it returns', sound: 'force-swell' }],
    look: { look: 'warded', name: 'Banishment', concentration: true, rounds: 10, onFail: true, effect: 'banished to a harmless demiplane' },
    gm: 'Give save_dc. A failed save takes it off the map (hidden). When it comes back (concentration broken early), cast again with target = it: the rift plays and it reappears. After a full minute a native of another plane stays gone.'
  },
  {
    id: 'death-ward',
    name: 'Death Ward',
    level: 4,
    aim: 'creature',
    parts: [{ recipe: 'ward', shape: 'sigil', color: '#ffe9a8', color2: '#ffffff', size: 1.5, glow: 1.6, particles: 'motes', particleCount: 50, duration: 1800, label: 'a ward against death', sound: 'heal-chime' }],
    again: [
      // The ward is spent: the creature drops to 1 HP instead of 0.
      { recipe: 'nova', at: 'target', color: '#ffe9a8', color2: '#ffffff', radius: 10, ring: true, glow: 2, particles: 'motes', particleCount: 90, shake: 0.3, duration: 1000, label: 'the death ward holds', sound: 'heal-chime' }
    ],
    look: { look: 'death-ward', name: 'Death Ward', rounds: 4800, effect: 'the first time it would drop to 0 HP it drops to 1 instead, and the spell ends' },
    gm: 'When it saves the creature: cast again with target, then end_status "Death Ward".'
  },
  {
    id: 'aura-of-life',
    name: 'Aura of Life',
    level: 4,
    aim: 'self',
    aura: { preset: 'aura-of-life', on: 'caster' },
    parts: [
      { recipe: 'pillar', at: 'caster', color: '#c8f59a', color2: '#fbfff0', radius: 3, glow: 1.6, particles: 'motes', particleCount: 60, duration: 900, label: 'a column of living light', sound: 'heal-chime' },
      { recipe: 'nova', at: 'caster', color: '#c8f59a', color2: '#fbfff0', radius: 30, ring: true, glow: 1.4, particles: 'leaves', particleCount: 70, duration: 1300, label: 'an aura of life spreads' }
    ],
    again: [{ preset: 'healing-glow', color: '#c8f59a', color2: '#fbfff0', label: 'it rises with 1 hit point', sound: 'heal-chime' }],
    gm: 'again: true with target when a fallen ally in it regains 1 HP at the start of its turn (apply the HP yourself).'
  },
  // Magic items with an activation (not spells, but cast the same way).
]

const norm = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const indexOf = (list: SpellEntry[]): Map<string, SpellEntry> => {
  const m = new Map<string, SpellEntry>()
  for (const s of list) for (const n of [s.id.replace(/-/g, ' '), s.name, ...(s.aliases ?? [])]) m.set(norm(n), s)
  return m
}
/** Every other spell in the rules library, cantrips to 9th level (greatSpells.ts, spellLibrary.ts). */
export const RULES_SPELLS: SpellEntry[] = [...CANTRIPS, ...LIBRARY_SPELLS, ...GREAT_SPELLS]
// They come after the party's own entries.
for (const s of RULES_SPELLS) SPELLS.push(s)

// Class features first, so a spell of the same name wins.
const DND_INDEX = indexOf([...DND_FEATURES, ...SPELLS])
/** The spells of Player Core and Player Core 2 (pf2eSpells.ts). */
export const PF2E_SPELLS: SpellEntry[] = pfSpells((name) => DND_INDEX.get(norm(name)))
// The moves win where both have a name.
const PF_INDEX = indexOf([...PF2E_SPELLS, ...PF2E_ACTIONS, ...PF2E_MOVES])

/**
 * Find a spell by its id, name or an alias ("arcane-hand" → Arcane Hand). Both games have spells of the same
 * name (Bless, Command, Fear): a 2e campaign gets its own first, any other the 5e one first.
 */
export function findSpellEntry(ref: string | undefined | null, system?: 'pf2e' | 'dnd5e'): SpellEntry | null {
  if (!ref) return null
  const k = norm(ref)
  return system === 'pf2e' ? (PF_INDEX.get(k) ?? DND_INDEX.get(k) ?? null) : (DND_INDEX.get(k) ?? PF_INDEX.get(k) ?? null)
}

/**
 * Spell names for messages (the 2e moves for a 2e campaign). core: leave out the rules-library
 * spells, which the cast_spell description names as a group, not one by one.
 */
export function spellNames(system?: 'pf2e' | 'dnd5e', opts: { core?: boolean } = {}): string[] {
  if (system === 'pf2e') return [...PF2E_MOVES, ...PF2E_ACTIONS].map((s) => s.name)
  const lib = new Set(RULES_SPELLS)
  return SPELLS.filter((s) => !opts.core || !lib.has(s)).map((s) => s.name)
}

/** The move a sheet weapon attack plays ("Demoralize"), when one matches it. */
export function moveForAction(name: string): SpellEntry | null {
  const n = name.toLowerCase()
  const direct = findSpellEntry(name, 'pf2e')
  if (direct?.system) return direct
  return PF2E_MOVES.find((m) => m.weaponMatch && m.weaponMatch.every((w) => n.includes(w))) ?? null
}
