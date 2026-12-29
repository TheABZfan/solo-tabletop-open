import { RAGE_LOOKS, type RagePath } from './looks'
import type { SheetClass } from './sheet'
import type { SpellEntry, SpellPart } from './spellBook'
import { ARCANE, BLOOD, BRASS, CHAOS, DRAGON, DUST, FIRE, FROST, GOLD, HEAL, KI, MOTIF, NATURE, NECRO, PSI, RAGE, ROGUE, SHADOW, SPIRIT, STEEL, STONE, STORM, SUN, VENOM, arc, bd, boon, fx, group, mv, self, type C, type Feat } from './featureKit'
import { DIVINE_FEATURES, DIVINE_RIDES_HIT, DIVINE_RIDES_MISS } from './dndFeaturesDivine'
import { ARTIFICE_FEATURES, ARTIFICE_RIDES_HIT, ARTIFICE_RIDES_MISS } from './dndFeaturesArtifice'
import { ARCANE_FEATURES, ARCANE_RIDES_HIT, ARCANE_RIDES_MISS } from './dndFeaturesArcane'
import { NATURE_FEATURES, NATURE_RIDES_HIT, NATURE_RIDES_MISS } from './dndFeaturesNature'

/**
 * 5e class features on the battlemap: Rage, Action Surge, Flurry of Blows, Sneak Attack and every subclass's showy powers, levels 1 to 20. They play through cast_spell like
 * spells ("Berno uses Action Surge.") and never roll damage. Features that ride on a blow (Sneak Attack, a
 * Cunning Strike, Stunning Strike) are used after the hit is known, so they always land; a save
 * they force is rolled with save_dc and a failed one leaves its look (Stunned, Poisoned, Prone).
 *
 * Bookkeeping features (proficiencies, Ability Score Improvements, Extra Attack, passive bonuses) have no
 * animation. A feature that casts a spell (Divine Intervention, say) plays
 * that spell. The spell book wins when a feature and a spell share a name.
 */

// ===================================================================== Barbarian

/** A path's own Rage (rageFx.ts), and the lasting look that goes with it. */
const wrath = (path: RagePath, label: string, more: Partial<SpellPart> = {}): SpellPart => {
  const c = RAGE_LOOKS.find((r) => r.id === path)!
  return self(arc('wrath', [c.color, c.color2], label, { variant: path, power: 'big', sound: 'roar', ...more }))
}
const raging = (path: RagePath, effect: string): NonNullable<Feat['look']> => {
  const n = RAGE_LOOKS.findIndex((r) => r.id === path)
  return { look: 'raging', name: 'Rage', self: true, count: n + 1, color: RAGE_LOOKS[n].color, effect }
}
const RAGE_EFFECT = 'Resistance to bludgeoning, piercing and slashing; Rage Damage on Strength attacks; advantage on Strength checks and saves; no spells or concentration.'
/** Each path's Rage: its id, what the class files call the path (part of the id or name), and what it shows. */
const PATH_RAGES: { path: RagePath; id: string; words: string[]; name: string; subclass: string; label: string; more?: Partial<SpellPart>; gm: string }[] = [
  { path: 'frenzy', id: 'rage-berserker', words: ['berserker'], name: 'Berserker Rage', subclass: 'Path of the Berserker', label: 'a berserk fury', more: { particles: 'embers' }, gm: 'Two great axes of red light wheel round them and crash together.' }
]
const RAGES = PATH_RAGES.flatMap((r) =>
  group('Barbarian', r.subclass, [{ id: r.id, name: r.name, aliases: [`Rage (${r.subclass.replace(/^Path of (the )?/, '')})`, `${r.subclass} Rage`], aim: 'self', parts: [wrath(r.path, r.label, r.more)], look: raging(r.path, RAGE_EFFECT), gm: r.gm }]))

/** What plays when this creature uses `e`: a barbarian's Rage is their path's own, once their sheet has one. */
export function ownFeature(e: SpellEntry, classes: readonly SheetClass[] | undefined): SpellEntry {
  if (e.id !== 'dnd-rage') return e
  const barbarian = classes?.find((c) => /barbarian/i.test(`${c.id} ${c.name}`))
  const path = `${barbarian?.subclass ?? ''} ${barbarian?.subclassName ?? ''}`.toLowerCase().replace(/[^a-z]+/g, '-')
  const own = PATH_RAGES.find((r) => r.words.some((w) => path.includes(w)))
  return (own && RAGES.find((x) => x.id === own.id)) ?? e
}

const BARBARIAN = group('Barbarian', undefined, [
  {
    id: 'dnd-rage',
    name: 'Rage',
    aliases: ['Barbarian Rage', 'Enter Rage', 'Rage (Barbarian)'],
    aim: 'self',
    parts: [self(mv('rage', RAGE, 'rage', { sound: 'roar', shake: 0.4 }))],
    look: { look: 'raging', name: 'Rage', self: true, effect: RAGE_EFFECT },
    gm: 'A roar and a lasting look. A barbarian whose sheet has a path gets that path\'s own Rage by itself; for a creature without a sheet, cast it by name (World Tree Rage, Zealot Rage, Berserker Rage and so on). end_status "Rage" when it ends.'
  },
  {
    id: 'reckless-attack',
    name: 'Reckless Attack',
    level: 2,
    aim: 'self',
    parts: [self(arc('reckless', RAGE, 'a reckless snarl', { particles: 'sparks', sound: 'growl' }))],
    look: { look: 'marked', name: 'Reckless Attack', self: true, until: 'start_of_caster_turn', color: RAGE[0], effect: 'Advantage on Strength attacks this turn; attacks against you have advantage until your next turn.' }
  },
  {
    id: 'instinctive-pounce',
    name: 'Instinctive Pounce',
    level: 7,
    aim: 'point',
    teleport: { feet: 30, style: 'leap' },
    parts: [],
    gm: 'As Rage starts: a bound of up to half Speed to the square.'
  },
  {
    id: 'brutal-strike',
    name: 'Brutal Strike',
    aliases: ['Improved Brutal Strike'],
    level: 9,
    aim: 'creature',
    parts: [fx('brutal', RAGE, 'brutal strike', { sound: 'sword-hit', shake: 0.5 })],
    gm: 'After a Reckless hit (no advantage on it). Forceful Blow, Hamstring Blow, Staggering Blow and Sundering Blow have their own entries.'
  },
  {
    id: 'forceful-blow',
    name: 'Forceful Blow',
    aliases: ['Brutal Strike: Forceful Blow'],
    level: 9,
    aim: 'creature',
    push: { feet: 15, on: 'always' },
    parts: [fx('brutal', RAGE, 'forceful blow', { sound: 'sword-hit', shake: 0.6 })]
  },
  {
    id: 'hamstring-blow',
    name: 'Hamstring Blow',
    aliases: ['Brutal Strike: Hamstring Blow'],
    level: 9,
    aim: 'creature',
    parts: [fx('brutal', RAGE, 'hamstring blow', { sound: 'sword-hit', shake: 0.3 }), mv('trip', RAGE, 'hamstrung')],
    look: { look: 'slowed', name: 'Hamstring Blow', until: 'start_of_caster_turn', effect: 'Speed -15 ft.' }
  },
  {
    id: 'staggering-blow',
    name: 'Staggering Blow',
    aliases: ['Brutal Strike: Staggering Blow'],
    level: 13,
    aim: 'creature',
    parts: [fx('brutal', RAGE, 'staggering blow', { sound: 'sword-hit', shake: 0.5 }), fx('knockout', RAGE, 'it reels', { duration: 900 })],
    look: { look: 'staggered', name: 'Staggering Blow', until: 'start_of_caster_turn', effect: 'Disadvantage on its next save; no opportunity attacks.' }
  },
  {
    id: 'sundering-blow',
    name: 'Sundering Blow',
    aliases: ['Brutal Strike: Sundering Blow'],
    level: 13,
    aim: 'creature',
    parts: [fx('brutal', RAGE, 'sundering blow', { sound: 'sword-hit', shake: 0.5 }), fx('brand', RAGE, 'an opening', { duration: 900 })],
    look: { look: 'marked', name: 'Sundering Blow', until: 'start_of_caster_turn', color: RAGE[0], effect: 'The next attack roll against it by another creature gets +5.' }
  },
  {
    id: 'relentless-rage',
    name: 'Relentless Rage',
    level: 11,
    aim: 'self',
    parts: [self(mv('defy', RAGE, 'relentless rage', { sound: 'roar' }))],
    gm: 'Dropped to 0 while raging and the Con save succeeds: it refuses to fall.'
  }
])

const BERSERKER = group('Barbarian', 'Path of the Berserker', [
  { id: 'frenzy', name: 'Frenzy', level: 3, aim: 'creature', parts: [mv('fury', RAGE, 'frenzy', { sound: 'sword-hit' }), fx('flurry', RAGE, 'frenzied blows', { duration: 900 })], gm: 'After the first Reckless hit of the turn: the extra Rage Damage dice.' },
  { id: 'retaliation', name: 'Retaliation', level: 10, aim: 'creature', parts: [mv('reactive', RAGE, 'retaliation', { sound: 'sword-hit' })] },
  {
    id: 'intimidating-presence',
    name: 'Intimidating Presence',
    level: 14,
    aim: 'self',
    save: 'wis',
    rollFirst: 'failed',
    parts: [self(arc('menace', RAGE, 'a terrifying roar', { radius: 30, power: 'big', particles: 'smoke', sound: 'roar' }))],
    look: { look: 'frightened', name: 'Intimidating Presence', onFail: true, rounds: 10, conditions: ['Frightened'], repeatSave: 'wis' },
    gm: 'targets: the creatures of your choice in 30 ft; give save_dc and the app rolls each Wis save.'
  }
])

const COAT: Record<'bear' | 'eagle' | 'wolf', C> = { bear: ['#a8682c', '#ffd8a0'], eagle: ['#c89838', '#fff0c0'], wolf: ['#8aa4c4', '#f0f8ff'] }
const ZEALOT_PARTS = (label: string): SpellPart[] => [{ recipe: 'strike', color: GOLD[0], color2: GOLD[1], particles: 'motes', particleCount: 40, glow: 1.6, shake: 0.3, label, sound: 'sword-hit' }]
// ===================================================================== Fighter

const FIGHTER = group('Fighter', undefined, [
  { id: 'second-wind', name: 'Second Wind', aim: 'self', parts: [self(fx('breath', HEAL, 'second wind', { sound: 'heal-chime' }))] },
  { id: 'action-surge', name: 'Action Surge', level: 2, aim: 'self', parts: [self(fx('onslaught', BRASS, 'action surge', { sound: 'horn', shake: 0.3 }))] },
  { id: 'tactical-mind', name: 'Tactical Mind', level: 2, aim: 'self', parts: [self(boon('mind', BRASS, 'a quick plan', { particles: 'runes', sound: 'magic-cast' }))] },
  { id: 'tactical-shift', name: 'Tactical Shift', level: 5, aim: 'point', parts: [fx('gust', DUST, 'a tactical shift', { at: 'point' })], gm: 'The dust of a quick withdrawal; then move the fighter (no opportunity attacks).' },
  { id: 'indomitable', name: 'Indomitable', level: 9, aim: 'self', parts: [self(arc('unbowed', BRASS, 'indomitable', { particles: 'sparks', sound: 'shield-block' }))] },
  { id: 'studied-attacks', name: 'Studied Attacks', level: 13, aim: 'creature', parts: [fx('aim', BRASS, 'studied', { sound: 'magic-cast' })], look: { look: 'marked', name: 'Studied Attacks', until: 'end_of_caster_turn', color: BRASS[0], effect: 'Advantage on your next attack roll against it.' } }
])

// The eight weapon masteries (every martial class), used after the hit (Graze after a miss).
const MASTERY = group('Fighter', 'Weapon Mastery', [
  { id: 'mastery-cleave', name: 'Cleave Mastery', aliases: ['Cleave'], aim: 'creature', parts: [mv('cleave', STEEL, 'cleave', { sound: 'sword-hit' })], gm: 'target: the second creature within 5 ft of the first.' },
  { id: 'mastery-graze', name: 'Graze Mastery', aliases: ['Graze'], aim: 'creature', parts: [{ recipe: 'hit', damage: 'slashing', color: STEEL[0], color2: STEEL[1], glow: 0.4, particles: 'sparks', particleCount: 6, label: 'a grazing cut', sound: 'sword-hit' }], gm: 'After a miss: the ability modifier still lands.' },
  { id: 'mastery-nick', name: 'Nick Mastery', aliases: ['Nick'], aim: 'creature', parts: [fx('flurry', STEEL, 'a quick nick', { duration: 700, sound: 'sword-hit' })] },
  { id: 'mastery-push', name: 'Push Mastery', aliases: ['Push'], aim: 'creature', push: { feet: 10, on: 'always' }, parts: [mv('shove', STEEL, 'push', { sound: 'punch' })] },
  { id: 'mastery-sap', name: 'Sap Mastery', aliases: ['Sap'], aim: 'creature', parts: [fx('knockout', STEEL, 'sapped', { duration: 900, sound: 'punch' })], look: { look: 'staggered', name: 'Sapped', until: 'start_of_caster_turn', effect: 'Disadvantage on its next attack roll.' } },
  { id: 'mastery-slow', name: 'Slow Mastery', aliases: ['Slow (mastery)'], aim: 'creature', parts: [mv('trip', STEEL, 'slowed', { sound: 'sword-hit' })], look: { look: 'slowed', name: 'Slowed (mastery)', until: 'start_of_caster_turn', effect: 'Speed -10 ft.' } },
  { id: 'mastery-topple', name: 'Topple Mastery', aliases: ['Topple'], aim: 'creature', save: 'con', parts: [mv('trip', STEEL, 'topple', { sound: 'punch' })], look: { look: 'prone', name: 'Prone', onFail: true, conditions: ['Prone'] } },
  { id: 'mastery-vex', name: 'Vex Mastery', aliases: ['Vex'], aim: 'creature', parts: [fx('aim', STEEL, 'vexed')], look: { look: 'marked', name: 'Vexed', until: 'end_of_caster_turn', color: '#e8ecf2', effect: 'Advantage on your next attack roll against it.' } }
])

const CHAMPION = group('Fighter', 'Champion', [
  { id: 'improved-critical', name: 'Improved Critical', aliases: ['Superior Critical', 'Champion Critical'], level: 3, aim: 'creature', parts: [fx('crit', GOLD, 'a champion\'s critical', { sound: 'critical', shake: 0.5 })], gm: 'After a critical hit on 19 (18 from 15th level).' },
  { id: 'heroic-warrior', name: 'Heroic Warrior', level: 10, aim: 'self', parts: [self(mv('luck', GOLD, 'heroic inspiration', { sound: 'coin' }))] },
  { id: 'survivor', name: 'Survivor', aliases: ['Heroic Rally'], level: 18, aim: 'self', parts: [self(fx('breath', HEAL, 'heroic rally', { sound: 'heal-chime', duration: 1200 }))] }
])

// ===================================================================== Monk

const MONK = group('Monk', undefined, [
  { id: 'flurry-of-blows', name: 'Flurry of Blows', level: 2, aim: 'creature', parts: [fx('flurry', KI, 'flurry of blows', { sound: 'punch' })] },
  { id: 'patient-defense', name: 'Patient Defense', level: 2, aim: 'self', parts: [self(mv('dodge', KI, 'patient defense'))], look: { look: 'aura', name: 'Patient Defense', self: true, until: 'start_of_caster_turn', count: MOTIF.wind, color: KI[0], effect: 'Dodging (attacks against you have disadvantage); with Focus also temporary hit points.' } },
  { id: 'step-of-the-wind', name: 'Step of the Wind', aliases: ['Fleet Step'], level: 2, aim: 'point', teleport: { feet: 60, style: 'leap' }, parts: [self(fx('gust', KI, 'step of the wind', { at: 'caster', duration: 500 }))], gm: 'A great bound to the square (Dash or Disengage; double jump distance).' },
  { id: 'uncanny-metabolism', name: 'Uncanny Metabolism', level: 2, aim: 'self', parts: [self(fx('breath', KI, 'uncanny metabolism', { sound: 'heal-chime' }))] },
  { id: 'deflect-attacks', name: 'Deflect Attacks', aliases: ['Deflect Missiles'], level: 3, aim: 'creature', parts: [fx('catch', KI, 'deflect attacks', { sound: 'shield-block' })], gm: 'target: the attacker (the missile is hurled back at it); give miss: true when it is only caught.' },
  { id: 'deflect-energy', name: 'Deflect Energy', level: 13, aim: 'creature', elements: ['fire', 'cold', 'lightning', 'thunder', 'acid'], parts: [fx('catch', KI, 'deflect energy', { sound: 'magic-cast', glow: 1.6 })] },
  { id: 'slow-fall', name: 'Slow Fall', level: 4, aim: 'self', parts: [self(fx('lift', KI, 'slow fall', { duration: 1400 }))] },
  { id: 'stunning-strike', name: 'Stunning Strike', level: 5, aim: 'creature', save: 'con', parts: [fx('ripple', KI, 'stunning strike', { sound: 'punch', shake: 0.3 })], look: { look: 'stunned', name: 'Stunning Strike', onFail: true, until: 'start_of_caster_turn', conditions: ['Stunned'] }, gm: 'After the hit; give save_dc and the app rolls the Con save. On a success it is slowed (half Speed, next attack against it has advantage).' },
  { id: 'evasion', name: 'Evasion', aliases: ['Evasion (Rogue)', 'Evasion (Monk)'], level: 7, aim: 'self', parts: [self(mv('dodge', KI, 'evasion'))] },
  { id: 'self-restoration', name: 'Self-Restoration', level: 10, aim: 'self', parts: [self(fx('breath', KI, 'self-restoration', { sound: 'heal-chime' }))] },
  { id: 'superior-defense', name: 'Superior Defense', level: 18, aim: 'self', parts: [self({ recipe: 'ward', shape: 'bubble', color: KI[0], color2: KI[1], glow: 1.6, particles: 'motes', particleCount: 30, duration: 900, label: 'superior defense', sound: 'force-swell' })], look: { look: 'aura', name: 'Superior Defense', self: true, rounds: 10, count: MOTIF.psychic, color: KI[0], effect: 'Resistance to every damage type but force.' } }
])

const OPEN_HAND = group('Monk', 'Warrior of the Open Hand', [
  { id: 'open-hand-addle', name: 'Addle', aliases: ['Open Hand Technique: Addle', 'Open Hand Technique'], level: 3, aim: 'creature', parts: [fx('ripple', KI, 'addled', { sound: 'punch' })], look: { look: 'staggered', name: 'Addle', until: 'start_of_target_turn', effect: 'No opportunity attacks.' } },
  { id: 'open-hand-push', name: 'Open Hand Push', aliases: ['Open Hand Technique: Push'], level: 3, aim: 'creature', save: 'str', push: { feet: 15, on: 'failed' }, parts: [fx('ripple', KI, 'a palm strike', { sound: 'punch' })] },
  { id: 'open-hand-topple', name: 'Open Hand Topple', aliases: ['Open Hand Technique: Topple'], level: 3, aim: 'creature', save: 'dex', parts: [fx('ripple', KI, 'a sweeping palm', { sound: 'punch' }), mv('trip', KI, 'topple', { when: 'failed' })], look: { look: 'prone', name: 'Prone', onFail: true, conditions: ['Prone'] } },
  { id: 'wholeness-of-body', name: 'Wholeness of Body', level: 6, aim: 'self', parts: [self(fx('ripple', HEAL, 'wholeness of body', { variant: 'heal', sound: 'heal-chime' }))] },
  { id: 'quivering-palm', name: 'Quivering Palm', level: 17, aim: 'creature', save: 'con', parts: [fx('ripple', ['#5ad0ff', '#ffffff'], 'quivering palm', { variant: 'harm', sound: 'punch' })], again: [fx('ripple', ['#5ad0ff', '#ffffff'], 'the vibrations tear through it', { variant: 'harm', size: 1.6, shake: 0.8, power: 'big', sound: 'thunder' })], look: { look: 'haunted', name: 'Quivering Palm', color: '#5ad0ff', effect: 'Lethal vibrations: the monk can end them (an action) for 10d12 force, half on a Con save.' }, gm: 'Cast again: true to set the vibrations off; then end_status "Quivering Palm".' }
])

const ELEMENTS = ['acid', 'cold', 'fire', 'lightning', 'thunder'] as const
// ===================================================================== Rogue

const ROGUE_FEATS = group('Rogue', undefined, [
  { id: 'dnd-sneak-attack', name: 'Sneak Attack', aliases: ['Sneak Attack (Rogue)'], aim: 'creature', parts: [mv('sneak', ROGUE, 'sneak attack', { sound: 'sword-hit' })], gm: 'After the hit: a sight on a weak spot and a pinpoint strike (the dice are yours).' },
  { id: 'cunning-action', name: 'Cunning Action', aliases: ['Cunning Action: Dash', 'Cunning Action: Disengage'], level: 2, aim: 'point', parts: [fx('gust', ROGUE, 'cunning action', { at: 'point' })], gm: 'The dust of a quick move; then move the token. Cunning Action: Hide has its own entry.' },
  { id: 'cunning-hide', name: 'Cunning Action: Hide', aliases: ['Hide'], level: 2, aim: 'self', parts: [self(mv('shadow', ROGUE, 'slips out of sight'))], look: { look: 'hidden', name: 'Hidden', self: true, effect: 'Invisible until it makes a sound, attacks or is found.' } },
  { id: 'steady-aim', name: 'Steady Aim', level: 3, aim: 'creature', parts: [fx('aim', ROGUE, 'steady aim')] },
  { id: 'cunning-strike-poison', name: 'Poison', aliases: ['Cunning Strike: Poison', 'Poison Cunning Strike'], level: 5, aim: 'creature', save: 'con', parts: [fx('poison', VENOM, 'poison', { sound: 'poison-hiss' })], look: { look: 'poisoned', name: 'Poisoned (Cunning Strike)', onFail: true, rounds: 10, conditions: ['Poisoned'], repeatSave: 'con' } },
  { id: 'cunning-strike-trip', name: 'Trip', aliases: ['Cunning Strike: Trip'], level: 5, aim: 'creature', save: 'dex', parts: [mv('trip', ROGUE, 'trip', { sound: 'punch' })], look: { look: 'prone', name: 'Prone', onFail: true, conditions: ['Prone'] } },
  { id: 'cunning-strike-withdraw', name: 'Withdraw', aliases: ['Cunning Strike: Withdraw'], level: 5, aim: 'point', parts: [fx('gust', ROGUE, 'withdraw', { at: 'point' })], gm: 'Then move up to half Speed (no opportunity attacks).' },
  { id: 'cunning-strike-daze', name: 'Daze', aliases: ['Cunning Strike: Daze'], level: 14, aim: 'creature', save: 'con', parts: [fx('knockout', ROGUE, 'dazed', { duration: 1000, sound: 'punch' })], look: { look: 'staggered', name: 'Dazed', onFail: true, until: 'end_of_target_turn', effect: 'Only one of a move, an action or a bonus action on its next turn.' } },
  { id: 'cunning-strike-knock-out', name: 'Knock Out', aliases: ['Cunning Strike: Knock Out'], level: 14, aim: 'creature', save: 'con', parts: [fx('knockout', ROGUE, 'knock out', { sound: 'punch' })], look: { look: 'unconscious', name: 'Knocked Out', onFail: true, rounds: 10, conditions: ['Unconscious'], repeatSave: 'con', effect: 'Wakes when it takes damage or someone shakes it awake.' } },
  { id: 'cunning-strike-obscure', name: 'Obscure', aliases: ['Cunning Strike: Obscure'], level: 14, aim: 'creature', save: 'dex', parts: [fx('blind', ROGUE, 'obscure')], look: { look: 'blinded', name: 'Obscured', onFail: true, until: 'end_of_target_turn', conditions: ['Blinded'] } },
  { id: 'uncanny-dodge', name: 'Uncanny Dodge', level: 5, aim: 'self', parts: [self(mv('dodge', ROGUE, 'uncanny dodge'))] },
  { id: 'stroke-of-luck', name: 'Stroke of Luck', level: 20, aim: 'self', parts: [self(mv('luck', GOLD, 'stroke of luck', { sound: 'coin' }))] }
])


/** Features used on a weapon hit (offered to the player after their hit lands); a few after a miss. */
const RIDES_HIT = [
  'brutal-strike', 'forceful-blow', 'hamstring-blow', 'staggering-blow', 'sundering-blow', 'frenzy',
  'mastery-cleave', 'mastery-nick', 'mastery-push', 'mastery-sap', 'mastery-slow', 'mastery-topple', 'mastery-vex',
  'improved-critical',
  'stunning-strike', 'open-hand-addle', 'open-hand-push', 'open-hand-topple', 'quivering-palm',
  'dnd-sneak-attack', 'cunning-strike-poison', 'cunning-strike-trip',
  'cunning-strike-withdraw', 'cunning-strike-daze', 'cunning-strike-knock-out', 'cunning-strike-obscure',
  ...DIVINE_RIDES_HIT, ...NATURE_RIDES_HIT, ...ARCANE_RIDES_HIT, ...ARTIFICE_RIDES_HIT
]
const RIDES_MISS = ['mastery-graze', 'studied-attacks', ...DIVINE_RIDES_MISS, ...NATURE_RIDES_MISS, ...ARCANE_RIDES_MISS, ...ARTIFICE_RIDES_MISS]

/** Every class feature with an animation. */
export const DND_FEATURES: SpellEntry[] = [
  ...BARBARIAN,
  ...RAGES,
  ...BERSERKER,
  ...FIGHTER,
  ...MASTERY,
  ...CHAMPION,
  ...MONK,
  ...OPEN_HAND,
  ...ROGUE_FEATS,
  ...DIVINE_FEATURES,
  ...NATURE_FEATURES,
  ...ARCANE_FEATURES,
  ...ARTIFICE_FEATURES
].map((e) => (RIDES_HIT.includes(e.id) ? { ...e, feature: { ...e.feature!, rider: 'hit' as const } } : RIDES_MISS.includes(e.id) ? { ...e, feature: { ...e.feature!, rider: 'miss' as const } } : e))
