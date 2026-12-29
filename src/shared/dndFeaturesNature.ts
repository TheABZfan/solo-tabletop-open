import type { SpellEntry } from './spellBook'
import { ARCANE, DRAGON, FEY, FIRE, FROST, GOLD, HEAL, MOON, MOTIF, NATURE, NECRO, SEA, SHADOW, SPIRIT, SPORE, STARS, STORM, arc, blaze, boon, fx, group, mend, mv, self, shell, wave, type C } from './featureKit'

/**
 * Class features, batch 2b: the Ranger and the Druid (dndFeatures.ts explains the
 * book). Wild Shape swaps the druid's token for the beast's sprite (give cast_spell beast). Hunter's Mark, Misty
 * Step and Moonbeam are spells and play from the spell book.
 */

const HUNT: C = ['#6ab04a', '#f0ffd8']
const SWARM: C = ['#9ac85a', '#f8ffd0']
const PLANAR: C = ['#7a8cff', '#eef0ff']
const SLAYER: C = ['#c0c8d8', '#ffffff']
const DREAM: C = ['#9ad8ff', '#fff0fa']

/** A beast or spirit called up on a square: a circle of leaves, then a spirit sign. */
const calling = (c: C, label: string, variant: 'wolf' | 'bear' | 'eagle' | 'owl' = 'wolf', sound = 'growl') => [
  arc('summon', c, label, { at: 'point', particles: 'leaves', sound: 'magic-cast' }),
  { recipe: 'feature' as const, form: 'totem' as const, variant, at: 'point' as const, color: c[0], color2: c[1], label, sound }
]

// ===================================================================== Ranger

const RANGER = group('Ranger', undefined, [
  { id: 'tireless', name: 'Tireless', level: 10, aim: 'self', parts: [self(mend(HUNT, 'tireless'))] },
  { id: 'natures-veil', name: "Nature's Veil", level: 14, aim: 'self', parts: [self(boon('leaf', NATURE, "nature's veil", { particles: 'leaves', sound: 'mist-step' }))], look: { look: 'unseen', name: "Nature's Veil", self: true, until: 'end_of_caster_turn', conditions: ['Invisible'], effect: 'Invisible until the end of your next turn.' } },
  { id: 'foe-slayer', name: 'Foe Slayer', level: 20, aim: 'creature', parts: [blaze(HUNT, 'foe slayer', 'leaves', { power: 'big', shake: 0.5 })] }
])

const HUNTER = group('Ranger', 'Hunter', [
  { id: 'hunters-lore', name: "Hunter's Lore", level: 3, aim: 'creature', parts: [fx('aim', HUNT, "hunter's lore")] },
  { id: 'colossus-slayer', name: 'Colossus Slayer', aliases: ["Hunter's Prey: Colossus Slayer", "Hunter's Prey"], level: 3, aim: 'creature', parts: [blaze(HUNT, 'colossus slayer', 'sparks', { shake: 0.45 })] },
  { id: 'horde-breaker', name: 'Horde Breaker', aliases: ["Hunter's Prey: Horde Breaker"], level: 3, aim: 'creature', parts: [mv('cleave', HUNT, 'horde breaker', { sound: 'sword-hit' })], gm: 'target: the second creature, within 5 ft of the first.' },
  { id: 'escape-the-horde', name: 'Escape the Horde', aliases: ['Defensive Tactics: Escape the Horde', 'Defensive Tactics'], level: 7, aim: 'self', parts: [self(mv('dodge', HUNT, 'escape the horde'))] },
  { id: 'multiattack-defense', name: 'Multiattack Defense', aliases: ['Defensive Tactics: Multiattack Defense'], level: 7, aim: 'self', parts: [self(mv('block', HUNT, 'multiattack defense', { sound: 'shield-block' }))] },
  { id: 'superior-hunters-prey', name: "Superior Hunter's Prey", level: 11, aim: 'creature', parts: [{ recipe: 'projectile', head: 'none', color: HUNT[0], color2: HUNT[1], size: 0.6, trail: true, glow: 1.4, particles: 'leaves', particleCount: 20, duration: 400, label: "superior hunter's prey", sound: 'force-hit' }], gm: "from: the creature marked; target: the second creature within 30 ft (Hunter's Mark damage)." },
  { id: 'superior-hunters-defense', name: "Superior Hunter's Defense", level: 15, aim: 'self', parts: [self(shell(HUNT, 'hex', "superior hunter's defense", { sound: 'shield-block' }))] }
])

// ===================================================================== Druid

const WILD_SHAPE_LOOK = { look: 'wildshape' as const, self: true, rounds: 6000, effect: 'In beast form: the beast\'s game statistics, your own mind. Temporary hit points as the form allows.' }

const DRUID = group('Druid', undefined, [
  { id: 'wild-shape', name: 'Wild Shape', aliases: ['Wild Shape (Druid)'], level: 2, aim: 'self', parts: [self(arc('beast', NATURE, 'the beast takes shape', { particles: 'leaves', sound: 'growl' }))], look: WILD_SHAPE_LOOK, gm: 'Give beast: the form (Wolf, Brown Bear...). The token wears its sprite and size; end_status "Wild Shape (<beast>)" when the druid changes back.' },
  { id: 'wild-companion', name: 'Wild Companion', level: 2, aim: 'point', parts: calling(NATURE, 'wild companion', 'owl', 'owl'), gm: 'Or cast Find Familiar itself.' },
  { id: 'wild-resurgence', name: 'Wild Resurgence', level: 5, aim: 'self', parts: [self(mend(NATURE, 'wild resurgence'))] },
  { id: 'primal-strike', name: 'Primal Strike', aliases: ['Elemental Fury: Primal Strike', 'Improved Elemental Fury'], level: 7, aim: 'creature', elements: ['cold', 'fire', 'lightning', 'thunder'], parts: [blaze(STORM, 'primal strike', 'sparks', { shake: 0.4 })] },
  { id: 'archdruid', name: 'Archdruid', aliases: ['Evergreen Wild Shape', 'Nature Magician'], level: 20, aim: 'self', parts: [self({ recipe: 'pillar', color: NATURE[0], color2: NATURE[1], radius: 10, glow: 2, particles: 'leaves', particleCount: 200, shake: 0.4, power: 'big', duration: 1800, label: 'archdruid', sound: 'creak' })] }
])

const LAND = group('Druid', 'Circle of the Land', [
  { id: 'lands-aid', name: "Land's Aid", level: 3, aim: 'point', save: 'con', parts: [{ recipe: 'burst', travel: true, color: NATURE[0], color2: NATURE[1], radius: 10, glow: 1.6, particles: 'leaves', particleCount: 140, shake: 0.3, duration: 1200, label: "land's aid", sound: 'creak' }, mend(HEAL, 'a bloom of healing', { at: 'point' })], gm: 'A 10-ft sphere of thorny flowers: necrotic to creatures of your choice (Con save), and one creature in it healed.' },
  { id: 'natural-recovery', name: 'Natural Recovery', level: 6, aim: 'self', parts: [self(mend(NATURE, 'natural recovery'))] },
  { id: 'natures-ward', name: "Nature's Ward", level: 10, aim: 'self', parts: [self(shell(NATURE, 'bubble', "nature's ward"))] },
  { id: 'natures-sanctuary', name: "Nature's Sanctuary", level: 14, aim: 'point', parts: [{ recipe: 'nova', at: 'point', color: NATURE[0], color2: NATURE[1], radius: 15, glow: 1.6, particles: 'leaves', particleCount: 160, duration: 1400, label: "spectral trees spring up", sound: 'creak' }], aura: { preset: 'natures-sanctuary', on: 'point' } }
])

const STAR_FORM = (id: string, name: string, figure: 'archer' | 'chalice' | 'dragon', more: Partial<SpellEntry>) => ({ id, name, aliases: [`Starry Form: ${name.replace(/^Starry Form \((.+)\)$/, '$1')}`], level: 2, aim: 'self' as const, parts: [self(arc('stars', STARS, name.toLowerCase(), { variant: figure, sound: 'magic-cast' }))], ...more })
/** Nature features that ride on a weapon hit. */
export const NATURE_RIDES_HIT = ['foe-slayer', 'colossus-slayer', 'horde-breaker', 'primal-strike']
export const NATURE_RIDES_MISS = []

export const NATURE_FEATURES: SpellEntry[] = [
  ...RANGER, ...HUNTER, 
  ...DRUID, ...LAND, 
]
