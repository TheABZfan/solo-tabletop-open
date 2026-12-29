import type { SpellEntry, SpellPart } from './spellBook'
import { ARCANE, CHAOS, DRAGON, FIRE, HEAL, HOLY, MOTIF, NECRO, PSI, SEA, SHADOW, STORM, SUN, arc, bd, blaze, boon, fx, group, mend, self, shell, sigil, wave, type C, type Feat } from './featureKit'

/**
 * Class features, batch 3: the Wizard, Sorcerer, Warlock and Bard with every school, origin, patron and
 * college (dndFeatures.ts explains the book). Metamagic plays a flourish on the caster before the spell; an
 * invocation that is a spell (Armor of Shadows' Mage Armor) plays that spell. Bardic Inspiration leaves the
 * inspired look until it is spent.
 */

const SONG: C = ['#ffb347', '#fff2c4']
const MOONB: C = ['#cfe0ff', '#ffffff']
const FEYC: C = ['#ff8ac8', '#f0f8ff']
const HEX: C = ['#4a2a6a', '#9aff8a']
const FIEND: C = ['#c0301a', '#ffb070']
const COGS: C = ['#d9a441', '#fff0c0']
const CELESTIAL: C = ['#ffe9a0', '#ffffff']
const ELDRITCH: C = ['#8a3aff', '#e0c8ff']
const NECROM: C = ['#4a7a4a', '#c8ffb8']
const ALCHEMY: C = ['#c8a040', '#a0fff0']

// ===================================================================== Bard

const BARD = group('Bard', undefined, [
  { id: 'bardic-inspiration', name: 'Bardic Inspiration', aliases: ['Give Bardic Inspiration', 'Inspire'], level: 1, aim: 'creature', parts: [bd('inspire', SONG, 'bardic inspiration', { sound: 'songbird' })], look: { look: 'inspired', name: 'Bardic Inspiration', rounds: 600, effect: 'Add the Bardic Inspiration die to one failed D20 Test within the hour (then end_status).' } },
  { id: 'font-of-inspiration', name: 'Font of Inspiration', level: 5, aim: 'self', parts: [self(boon('feather', SONG, 'font of inspiration', { sound: 'songbird' }))] },
  { id: 'countercharm', name: 'Countercharm', level: 7, aim: 'creature', parts: [bd('counter', SONG, 'countercharm', { sound: 'bell' })], gm: 'target: the creature who rerolls its save with advantage.' },
  { id: 'superior-inspiration', name: 'Superior Inspiration', level: 18, aim: 'self', parts: [self(bd('anthem', SONG, 'superior inspiration', { radius: 10 }))] }
])

const LORE = group('Bard', 'College of Lore', [
  { id: 'cutting-words', name: 'Cutting Words', level: 3, aim: 'creature', parts: [bd('invective', SONG, 'cutting words', { sound: 'pop' })], gm: 'Subtract the Bardic Inspiration die from its roll (after it rolls, before the result is known).' },
  { id: 'peerless-skill', name: 'Peerless Skill', level: 14, aim: 'self', parts: [self(bd('rally', SONG, 'peerless skill'))] }
])

// ===================================================================== Sorcerer

const META = (id: string, name: string, c: C, label: string, more: Partial<SpellPart> = {}, feat: Partial<Feat> = {}): Feat => ({
  id,
  name,
  aliases: [`Metamagic: ${name}`],
  level: 2,
  aim: 'self',
  parts: [self(arc('meta', c, label, { particles: 'runes', sound: 'force-swell', ...more }))],
  gm: 'Use it just before the spell it changes, then cast that spell.',
  ...feat
})

const SORCERER = group('Sorcerer', undefined, [
  { id: 'innate-sorcery', name: 'Innate Sorcery', aliases: ['Sorcery Incarnate'], level: 1, aim: 'self', parts: [self(arc('outpour', ARCANE, 'innate sorcery', { radius: 10, power: 'big', particles: 'runes', sound: 'force-swell' }))], look: { look: 'aura', name: 'Innate Sorcery', self: true, rounds: 10, count: MOTIF.runes, color: ARCANE[0], effect: 'Spell save DC +1; advantage on Sorcerer spell attack rolls.' } },
  { id: 'font-of-magic', name: 'Font of Magic', aliases: ['Converting Spell Slots', 'Create Spell Slot'], level: 2, aim: 'self', parts: [self(boon('drop', ARCANE, 'font of magic', { particles: 'runes', sound: 'magic-cast' }))] },
  { id: 'sorcerous-restoration', name: 'Sorcerous Restoration', level: 5, aim: 'self', parts: [self(boon('star', ARCANE, 'sorcerous restoration', { sound: 'magic-cast' }))] },
  { id: 'arcane-apotheosis', name: 'Arcane Apotheosis', level: 20, aim: 'self', parts: [self({ recipe: 'pillar', color: ARCANE[0], color2: ARCANE[1], radius: 8, glow: 2, particles: 'runes', particleCount: 180, shake: 0.4, power: 'big', duration: 1600, label: 'arcane apotheosis', sound: 'force-swell' })] },
  META('careful-spell', 'Careful Spell', ['#a8e8ff', '#ffffff'], 'careful spell', { count: 3, particles: 'motes' }),
  META('distant-spell', 'Distant Spell', ARCANE, 'distant spell', { count: 8 }),
  META('empowered-spell', 'Empowered Spell', FIRE, 'empowered spell', { count: 6, particles: 'embers' }),
  META('extended-spell', 'Extended Spell', ['#7fd6ff', '#f0fbff'], 'extended spell', { count: 5 }),
  META('heightened-spell', 'Heightened Spell', ['#ff5ab4', '#ffffff'], 'heightened spell', { count: 7, size: 1.2 }),
  META('quickened-spell', 'Quickened Spell', ['#ffd24a', '#fff6c8'], 'quickened spell', { count: 3, duration: 900, particles: 'sparks' }),
  META('seeking-spell', 'Seeking Spell', ['#9aff8a', '#ffffff'], 'seeking spell', { count: 6 }),
  META('subtle-spell', 'Subtle Spell', SHADOW, 'subtle spell', { count: 3, size: 0.75, particles: 'smoke' }),
  META('transmuted-spell', 'Transmuted Spell', CHAOS, 'transmuted spell', { count: 5, particles: 'sparks' }),
  META('twinned-spell', 'Twinned Spell', ARCANE, 'twinned spell', { count: 2, size: 1.1 })
])

const DRACONIC = group('Sorcerer', 'Draconic Sorcery', [
  { id: 'elemental-affinity', name: 'Elemental Affinity', level: 6, aim: 'self', elements: ['acid', 'cold', 'fire', 'lightning', 'poison'], parts: [self(shell(DRAGON, 'plates', 'elemental affinity', { sound: 'roar' }))] },
  { id: 'dragon-wings', name: 'Dragon Wings', level: 14, aim: 'self', parts: [self(fx('wings', DRAGON, 'dragon wings', { sound: 'roar', shake: 0.3 }))], look: { look: 'wings', name: 'Dragon Wings', self: true, rounds: 600, color: DRAGON[0], effect: 'Fly Speed 60 ft for 1 hour.' } },
  { id: 'draconic-resilience', name: 'Draconic Resilience', level: 3, aim: 'self', parts: [self(shell(DRAGON, 'plates', 'draconic resilience'))] }
])

// ===================================================================== Warlock

const WARLOCK = group('Warlock', undefined, [
  { id: 'magical-cunning', name: 'Magical Cunning', aliases: ['Eldritch Master'], level: 2, aim: 'self', parts: [self(boon('key', ELDRITCH, 'magical cunning', { particles: 'runes', sound: 'magic-cast' }))] },
  { id: 'contact-patron', name: 'Contact Patron', level: 9, aim: 'self', parts: [self({ recipe: 'pillar', color: ELDRITCH[0], color2: ELDRITCH[1], radius: 4, glow: 1.8, particles: 'runes', particleCount: 80, duration: 1400, label: 'contact patron', sound: 'rift' })] },
  // Eldritch Invocations that show
  { id: 'eldritch-smite', name: 'Eldritch Smite', level: 5, aim: 'creature', parts: [blaze(ELDRITCH, 'eldritch smite', 'runes', { power: 'big', shake: 0.5, hitSound: 'force-hit' }), fx('brutal', ELDRITCH, 'driven to the ground', { duration: 700 })], look: { look: 'prone', name: 'Prone', conditions: ['Prone'] }, gm: 'After a pact weapon hit; a Huge or smaller creature can be knocked Prone (end_status if not).' },
  { id: 'lifedrinker', name: 'Lifedrinker', level: 9, aim: 'creature', parts: [blaze(NECRO, 'lifedrinker', 'smoke'), { recipe: 'projectile', head: 'none', color: HEAL[0], color2: HEAL[1], size: 0.5, trail: true, glow: 1, particles: 'motes', particleCount: 14, duration: 600, from: 'target', at: 'caster', label: 'life drawn back' }] },
  { id: 'repelling-blast', name: 'Repelling Blast', level: 2, aim: 'creature', push: { feet: 10, on: 'always' }, parts: [fx('ripple', ELDRITCH, 'repelling blast', { sound: 'force-hit' })], gm: 'After an Eldritch Blast beam hits a Large or smaller creature.' },
  { id: 'pact-of-the-blade', name: 'Pact of the Blade', aliases: ['Summon Pact Weapon'], level: 1, aim: 'self', parts: [self({ recipe: 'ward', shape: 'flames', color: ELDRITCH[0], color2: ELDRITCH[1], glow: 1.8, particles: 'runes', particleCount: 40, duration: 900, label: 'a pact weapon forms', sound: 'magic-cast' })] },
  { id: 'pact-of-the-tome', name: 'Pact of the Tome', aliases: ['Book of Shadows'], level: 1, aim: 'self', parts: [self(boon('book', ELDRITCH, 'the book of shadows', { particles: 'runes', sound: 'magic-cast' }))] },
  { id: 'one-with-shadows', name: 'One with Shadows', level: 5, aim: 'self', parts: [self({ preset: 'burst-shadow', radius: 3, label: 'one with shadows', sound: 'rift' })], look: { look: 'unseen', name: 'One with Shadows', self: true, rounds: 100, conditions: ['Invisible'], effect: 'Invisible until you move or act.' } },
  { id: 'otherworldly-leap', name: 'Otherworldly Leap', level: 2, aim: 'point', teleport: { feet: 30, style: 'leap' }, parts: [] },
  { id: 'fiendish-vigor', name: 'Fiendish Vigor', level: 2, aim: 'self', parts: [self(mend(FIEND, 'fiendish vigor'))] },
  { id: 'gift-of-the-protectors', name: 'Gift of the Protectors', level: 9, aim: 'creature', parts: [mend(HOLY, 'gift of the protectors')] },
  { id: 'devouring-blade', name: 'Devouring Blade', aliases: ['Thirsting Blade'], level: 5, aim: 'creature', parts: [blaze(ELDRITCH, 'devouring blade', 'runes'), blaze(ELDRITCH, 'and again', 'runes', { duration: 500 })] },
  { id: 'gaze-of-two-minds', name: 'Gaze of Two Minds', level: 5, aim: 'creature', parts: [{ recipe: 'chain', color: PSI[0], color2: PSI[1], glow: 1.2, particles: 'motes', particleCount: 20, duration: 800, label: 'gaze of two minds', sound: 'magic-cast' }] },
  { id: 'witch-sight', name: 'Witch Sight', aliases: ["Devil's Sight"], level: 2, aim: 'self', parts: [self(arc('sense', ELDRITCH, 'witch sight', { radius: 30, particles: 'runes', sound: 'magic-cast' }))] }
])

const FIEND_P = group('Warlock', 'Fiend Patron', [
  { id: 'dark-ones-blessing', name: "Dark One's Blessing", level: 3, aim: 'self', parts: [self(boon('skull', FIEND, "dark one's blessing", { particles: 'embers', sound: 'fire-whoosh' })), self(mend(FIEND, 'temporary hit points'))] },
  { id: 'dark-ones-own-luck', name: "Dark One's Own Luck", level: 6, aim: 'self', parts: [self({ recipe: 'martial', form: 'luck', color: FIEND[0], color2: FIEND[1], label: "dark one's own luck", sound: 'coin' })] },
  { id: 'fiendish-resilience', name: 'Fiendish Resilience', level: 10, aim: 'self', parts: [self(shell(FIEND, 'flames', 'fiendish resilience', { sound: 'fire-whoosh' }))] },
  { id: 'hurl-through-hell', name: 'Hurl Through Hell', level: 14, aim: 'creature', save: 'cha', banish: true, parts: [arc('portal', FIEND, 'hurled through hell', { radius: 10, power: 'big', particles: 'embers', sound: 'rift' })], again: [arc('portal', FIEND, 'returns, screaming', { radius: 10, particles: 'embers', sound: 'scream-distant' })], gm: 'After a hit; a failed Cha save hides it until the end of your next turn (8d10 psychic), then cast again: true to bring it back.' }
])

// ===================================================================== Wizard

const WIZARD = group('Wizard', undefined, [
  { id: 'arcane-recovery', name: 'Arcane Recovery', aliases: ['Memorize Spell'], level: 1, aim: 'self', parts: [self(boon('book', ARCANE, 'arcane recovery', { particles: 'runes', sound: 'magic-cast' }))] },
  { id: 'spell-mastery', name: 'Spell Mastery', aliases: ['Signature Spells'], level: 18, aim: 'self', parts: [self(boon('crown', ARCANE, 'spell mastery', { particles: 'runes', sound: 'magic-cast' }))] }
])

const EVOKER = group('Wizard', 'Evoker', [
  { id: 'potent-cantrip', name: 'Potent Cantrip', level: 3, aim: 'creature', parts: [fx('ripple', FIRE, 'potent cantrip', { sound: 'force-hit' })], gm: 'A missed or saved cantrip still deals half damage.' },
  { id: 'sculpt-spells', name: 'Sculpt Spells', level: 6, aim: 'creature', parts: [shell(['#ffd24a', '#fff6c8'], 'bubble', 'sculpted out', { each: true })], gm: 'targets: the allies spared (use before the evocation).' },
  { id: 'empowered-evocation', name: 'Empowered Evocation', level: 10, aim: 'self', parts: [self(boon('flame', FIRE, 'empowered evocation', { particles: 'embers', sound: 'magic-cast' }))] },
  { id: 'overchannel', name: 'Overchannel', level: 14, aim: 'self', parts: [self(arc('outpour', FIRE, 'overchannel', { radius: 10, power: 'big', particles: 'embers', sound: 'force-swell' }))], gm: 'Then cast the spell (maximum damage).' }
])

function mv_dodge(c: C, label: string): SpellPart {
  return { recipe: 'martial', form: 'dodge', color: c[0], color2: c[1], label }
}

/** Arcane features that ride on a hit (or a miss). */
export const ARCANE_RIDES_HIT = ['eldritch-smite', 'lifedrinker', 'repelling-blast', 'devouring-blade', 'hurl-through-hell']
export const ARCANE_RIDES_MISS = ['potent-cantrip']

export const ARCANE_FEATURES: SpellEntry[] = [
  ...BARD, ...LORE, 
  ...SORCERER, ...DRACONIC, 
  ...WARLOCK, ...FIEND_P, 
  ...WIZARD, ...EVOKER, 
]
