import type { SpellEntry } from './spellBook'
import { ARCANE, BLOOD, FIRE, GOLD, GRAVE, HEAL, HOLY, MOTIF, NATURE, RADIANT, SHADOW, STONE, STORM, SUN, TWILIGHT, arc, blaze, boon, fx, group, mend, mv, self, shell, wave, type C } from './featureKit'

/**
 * Class features, batch 2a: the Cleric and the Paladin with every domain and oath (dndFeatures.ts explains the
 * book). Paladin's Smite is the Divine Smite spell; a Channel Divinity that casts a spell plays that spell.
 */

const DARK: C = ['#4a2a6a', '#c8a0ff']
const ORDER: C = ['#e8e0ff', '#a0b8ff']
const PEACE: C = ['#a8e8ff', '#ffffff']
const TRICK: C = ['#c48aff', '#ffffff']
const FORGE: C = ['#ff8a2a', '#ffe0a0']
const KNOW: C = ['#7fb8ff', '#f0f8ff']
const WAR: C = ['#d8a040', '#fff0c8']
const GENIE: C = ['#4ad0c8', '#e8fffa']

// ===================================================================== Cleric

const CLERIC = group('Cleric', undefined, [
  { id: 'divine-spark', name: 'Divine Spark', aliases: ['Channel Divinity: Divine Spark', 'Divine Spark (Heal)'], level: 2, aim: 'creature', parts: [{ recipe: 'projectile', head: 'none', color: HOLY[0], color2: HOLY[1], size: 0.7, trail: true, glow: 1.6, particles: 'motes', particleCount: 24, duration: 450, label: 'divine spark', sound: 'magic-cast' }, mend(HEAL, 'a spark of healing')], gm: 'Healing. For the harmful spark use "Divine Spark (Harm)" with save_dc.' },
  { id: 'divine-spark-harm', name: 'Divine Spark (Harm)', level: 2, aim: 'creature', save: 'con', parts: [{ recipe: 'projectile', head: 'none', color: HOLY[0], color2: HOLY[1], size: 0.8, trail: true, glow: 1.8, particles: 'sparks', particleCount: 30, duration: 420, label: 'divine spark', sound: 'magic-cast' }, { preset: 'burst-holy', radius: 4, label: 'radiant fire' }], elements: ['radiant', 'necrotic'] },
  { id: 'turn-undead', name: 'Turn Undead', aliases: ['Channel Divinity: Turn Undead'], level: 2, aim: 'self', save: 'wis', rollFirst: 'failed', parts: [self(arc('turning', HOLY, 'turn undead', { radius: 30, power: 'big', sound: 'bell' }))], look: { look: 'frightened', name: 'Turned', onFail: true, rounds: 10, conditions: ['Frightened', 'Incapacitated'], effect: 'Must move away from the cleric; no reactions; ends if it takes damage.' }, gm: 'targets: the undead within 30 ft; give save_dc.' },
  { id: 'sear-undead', name: 'Sear Undead', level: 5, aim: 'creature', parts: [{ preset: 'burst-holy', each: true, radius: 4, label: 'searing light', sound: 'fire-whoosh' }], gm: 'After Turn Undead: each undead that failed burns with radiant light.' },
  { id: 'divine-strike', name: 'Divine Strike', aliases: ['Blessed Strikes: Divine Strike', 'Blessed Strikes', 'Improved Blessed Strikes'], level: 7, aim: 'creature', elements: ['radiant', 'necrotic'], parts: [blaze(HOLY, 'divine strike')] },
  { id: 'divine-intervention', name: 'Divine Intervention', level: 10, aim: 'self', parts: [self({ recipe: 'pillar', color: HOLY[0], color2: HOLY[1], radius: 10, glow: 2, particles: 'motes', particleCount: 160, shake: 0.4, power: 'big', duration: 1800, label: 'divine intervention', sound: 'bell' })], gm: 'Then cast the chosen spell (5th level or lower) for its own animation.' },
  { id: 'greater-divine-intervention', name: 'Greater Divine Intervention', level: 20, aim: 'self', parts: [self({ recipe: 'pillar', color: RADIANT[0], color2: RADIANT[1], radius: 20, glow: 2, particles: 'motes', particleCount: 220, shake: 0.7, power: 'epic', duration: 2400, label: 'the god answers', sound: 'thunder' })] }
])

const LIFE = group('Cleric', 'Life Domain', [
  { id: 'preserve-life', name: 'Preserve Life', aliases: ['Channel Divinity: Preserve Life'], level: 3, aim: 'self', parts: [arc('drain', HEAL, 'preserve life', { twin: true, sound: 'heal-chime' })], gm: 'targets: the wounded allies healed (each glows).' },
  { id: 'blessed-healer', name: 'Blessed Healer', level: 6, aim: 'self', parts: [self(mend(HEAL, 'blessed healer'))] },
  { id: 'supreme-healing', name: 'Supreme Healing', level: 17, aim: 'creature', parts: [{ recipe: 'pillar', color: HEAL[0], color2: HEAL[1], radius: 4, glow: 1.8, particles: 'motes', particleCount: 80, duration: 1200, label: 'supreme healing', sound: 'heal-chime' }] }
])

// ===================================================================== Paladin

const PALADIN = group('Paladin', undefined, [
  { id: 'lay-on-hands', name: 'Lay On Hands', aliases: ['Lay on Hands'], level: 1, aim: 'creature', parts: [arc('hands', ['#ffd98a', '#fffbe8'], 'lay on hands', { sound: 'heal-chime' })] },
  { id: 'divine-sense', name: 'Divine Sense', aliases: ['Channel Divinity: Divine Sense'], level: 3, aim: 'self', parts: [self(arc('sense', HOLY, 'divine sense', { radius: 60, sound: 'bell' }))], gm: 'targets: the celestials, fiends and undead it finds, if the player can see where they are (each rings back).' },
  { id: 'aura-of-protection-feature', name: 'Aura of Protection', level: 6, aim: 'self', parts: [self(arc('aegis', GOLD, 'aura of protection', { radius: 10, sound: 'heal-chime' }))], aura: { preset: 'aura-of-protection', on: 'caster' }, gm: 'targets: the allies in the aura now (a shield of light flies to each).' },
  { id: 'abjure-foes', name: 'Abjure Foes', aliases: ['Channel Divinity: Abjure Foes'], level: 9, aim: 'creature', save: 'wis', rollFirst: 'failed', parts: [self(arc('turning', HOLY, 'a holy symbol raised', { radius: 60, sound: 'bell' }))], look: { look: 'frightened', name: 'Abjured', onFail: true, rounds: 10, conditions: ['Frightened'], effect: 'Frightened and dazed: it can move, act or take a bonus action, only one. Ends if it takes damage.' } },
  { id: 'aura-of-courage', name: 'Aura of Courage', level: 10, aim: 'self', parts: [self(arc('aegis', ['#ffb36b', '#fff4e0'], 'aura of courage', { variant: 'flame', radius: 10, sound: 'horn' }))], aura: { preset: 'aura-of-courage', on: 'caster' } },
  { id: 'radiant-strikes', name: 'Radiant Strikes', aliases: ['Improved Divine Smite'], level: 11, aim: 'creature', parts: [blaze(HOLY, 'radiant strike')] },
  { id: 'restoring-touch', name: 'Restoring Touch', aliases: ['Cleansing Touch'], level: 14, aim: 'creature', parts: [arc('hands', HEAL, 'restoring touch', { sound: 'heal-chime' })] }
])

const DEVOTION = group('Paladin', 'Oath of Devotion', [
  { id: 'sacred-weapon', name: 'Sacred Weapon', aliases: ['Channel Divinity: Sacred Weapon'], level: 3, aim: 'self', parts: [self({ recipe: 'ward', shape: 'flames', color: HOLY[0], color2: HOLY[1], glow: 1.8, particles: 'motes', particleCount: 50, duration: 1100, label: 'sacred weapon', sound: 'magic-cast' })], look: { look: 'glow', name: 'Sacred Weapon', self: true, rounds: 100, color: HOLY[0], effect: '+Cha to attack rolls with the weapon; it sheds bright light 20 ft; radiant or its normal damage.' } },
  { id: 'aura-of-devotion', name: 'Aura of Devotion', level: 7, aim: 'self', parts: [self(arc('aegis', HOLY, 'aura of devotion', { variant: 'sun', radius: 10, sound: 'heal-chime' }))], aura: { preset: 'aura-of-devotion', on: 'caster' } },
  { id: 'smite-of-protection', name: 'Smite of Protection', level: 15, aim: 'self', parts: [self(shell(HOLY, 'hex', 'smite of protection', { sound: 'shield-block' }))] },
  { id: 'holy-nimbus', name: 'Holy Nimbus', level: 20, aim: 'self', parts: [self({ recipe: 'pillar', color: SUN[0], color2: SUN[1], radius: 10, glow: 2, particles: 'motes', particleCount: 160, shake: 0.4, power: 'big', duration: 1600, label: 'holy nimbus', sound: 'bell' })], aura: { preset: 'holy-nimbus', on: 'caster' } }
])

/** Divine features that ride on a weapon hit (offered after the player's hit). */
export const DIVINE_RIDES_HIT = ['divine-strike', 'radiant-strikes']
export const DIVINE_RIDES_MISS = []

export const DIVINE_FEATURES: SpellEntry[] = [
  ...CLERIC, ...LIFE, 
  ...PALADIN, ...DEVOTION, 
]
