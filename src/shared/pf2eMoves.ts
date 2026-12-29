import type { SpellEntry, SpellPart } from './spellBook'

/**
 * 2e moves with animations: everyone's basic actions, and the moves of fighters, rogues, bards and more. They play through cast_spell like spells, with the same order: an attack or a check is rolled
 * first, then the animation shows the hit, the miss or the critical hit; then pushes, conditions and lasting looks.
 * Rules text is the GM's (the app settles only the damage it is given).
 */

const WATER: [string, string] = ['#2f8fd8', '#d8f3ff']
const RAGE: [string, string] = ['#d8261c', '#ffb0a0']
const STEEL: [string, string] = ['#f4f1e8', '#ffffff']
const DUST: [string, string] = ['#9a8c74', '#e8dcc0']
const HEAL: [string, string] = ['#3fb6c8', '#d8fff4']
const GLARE: [string, string] = ['#d8261c', '#ffe0d0']
const ROGUE: [string, string] = ['#e8dcb8', '#ffd86a']
const LUCK: [string, string] = ['#f2c94c', '#fff3c0']
const MEDIC: [string, string] = ['#7fd8a0', '#eafff0']
const FEINT: [string, string] = ['#c9b27a', '#fff4d0']
const SONG: [string, string] = ['#f2c94c', '#fff3c0']
const OCCULT: [string, string] = ['#a46cff', '#f0e2ff']
const DREAD: [string, string] = ['#8a5ad0', '#e8d8ff']
const CURSE: [string, string] = ['#ff3a1a', '#ffd24a']
const GIGGLE: [string, string] = ['#ff8ac8', '#fff0a0']
const LULL: [string, string] = ['#8fb8ff', '#e8f0ff']
const GOBLIN: [string, string] = ['#9fd83a', '#f0ff9a']
const HOLY_PF: [string, string] = ['#ffe27a', '#fffbe8']
const ARROWS: [string, string] = ['#d8c49a', '#fff4d0']
const song = (form: string, c: [string, string], more: Record<string, unknown> = {}): SpellPart => ({ recipe: 'bardic', form: form as SpellPart['form'], color: c[0], color2: c[1], ...more })

/** The elements a move that shapes water can take (cold: ice). */
export const KINETIC_ELEMENTS = ['water', 'cold', 'acid'] as const
/** The same with fire. */
export const BLAST_ELEMENTS = [...KINETIC_ELEMENTS, 'fire'] as const

const FIRE: [string, string] = ['#ff6a1a', '#ffd25a']

/** Colours and particles of each kinetic element: water drops, ice shards (frost), hissing acid (smoke) or fire (embers). */
export const KINETIC_LOOK: Record<string, { colors: [string, string]; particles: 'drops' | 'frost' | 'smoke' | 'embers' }> = {
  water: { colors: WATER, particles: 'drops' },
  cold: { colors: ['#8fd8ff', '#f4fdff'], particles: 'frost' },
  acid: { colors: ['#7fcf3a', '#eaff9a'], particles: 'smoke' },
  fire: { colors: FIRE, particles: 'embers' }
}

export const PF2E_MOVES: SpellEntry[] = [
  // ------------------------------------------------------------ fighter (and anyone's basic actions)
  {
    id: 'strike',
    name: 'Strike',
    aliases: ['Melee Strike', 'Ranged Strike'],
    system: 'pf2e',
    verb: 'uses',
    level: 0,
    aim: 'creature',
    attack: 'weapon',
    parts: [{ preset: 'weapon' }],
    gm: 'A plain Strike with the weapon (weapon: its name on the sheet). The app rolls it and works out a critical hit by the degree of success.'
  },
  {
    id: 'reactive-strike',
    name: 'Reactive Strike',
    aliases: ['Attack of Opportunity'],
    system: 'pf2e',
    verb: 'uses',
    level: 1,
    aim: 'creature',
    attack: 'weapon',
    preRoll: [{ recipe: 'martial', form: 'reactive', label: 'reactive strike', color: RAGE[0], color2: RAGE[1], at: 'caster' }],
    parts: [{ preset: 'weapon' }],
    gm: 'Reaction: a glint as the fighter seizes the opening, then the Strike is rolled and shown.'
  },
  {
    id: 'sudden-charge',
    name: 'Sudden Charge',
    system: 'pf2e',
    verb: 'uses',
    level: 1,
    aim: 'creature',
    attack: 'weapon',
    dash: true,
    parts: [{ preset: 'weapon' }],
    gm: 'at: the square the fighter charges to (two Strides), target: the foe. The token runs there (round walls), dust trails behind, then the Strike is rolled and shown.'
  },
  {
    id: 'barreling-charge',
    name: 'Barreling Charge',
    system: 'pf2e',
    verb: 'uses',
    level: 4,
    aim: 'creature',
    attack: 'weapon',
    dash: true,
    parts: [{ preset: 'weapon' }],
    gm: 'Like Sudden Charge (one Stride); the Athletics checks to barrel through are yours.'
  },
  {
    id: 'vicious-swing',
    name: 'Vicious Swing',
    aliases: ['Power Attack'],
    system: 'pf2e',
    verb: 'uses',
    level: 1,
    aim: 'creature',
    attack: 'weapon',
    preRoll: [{ recipe: 'martial', form: 'fury', label: 'vicious swing', color: RAGE[0], color2: RAGE[1], at: 'caster', size: 0.7 }],
    parts: [{ preset: 'weapon', power: 'big' }],
    gm: 'A heavy two-action swing: a flare of effort, then a bigger blow.'
  },
  {
    id: 'intimidating-strike',
    name: 'Intimidating Strike',
    system: 'pf2e',
    verb: 'uses',
    level: 2,
    aim: 'creature',
    attack: 'weapon',
    parts: [{ preset: 'weapon' }, { recipe: 'martial', form: 'demoralize', label: 'snarl', color: RAGE[0], color2: RAGE[1], when: 'hit' }],
    look: { look: 'frightened', onHit: true, conditions: ['Frightened 1'], critConditions: ['Frightened 2'], name: 'Frightened', effect: 'Frightened: a status penalty to checks and DCs equal to its value; drops by 1 at the end of each of its turns.' },
    gm: 'On a hit the target is frightened 1 (2 on a critical hit).'
  },
  {
    id: 'snagging-strike',
    name: 'Snagging Strike',
    system: 'pf2e',
    verb: 'uses',
    level: 1,
    aim: 'creature',
    attack: 'weapon',
    parts: [{ preset: 'weapon' }, { recipe: 'martial', form: 'grapple', label: 'snagging hand', color: DUST[0], color2: DUST[1], when: 'hit', size: 0.8 }],
    look: { look: 'grabbed', onHit: true, conditions: ['Off-Guard'], name: 'Snagged', until: 'start_of_caster_turn', effect: 'Off-guard until the start of the fighter\'s next turn (or out of its reach).' },
    gm: 'On a hit the target is off-guard until the start of the fighter\'s next turn.'
  },
  {
    id: 'swipe',
    name: 'Swipe',
    system: 'pf2e',
    verb: 'uses',
    level: 4,
    aim: 'creature',
    attack: 'weapon',
    parts: [{ recipe: 'martial', form: 'swipe', label: 'swipe', color: STEEL[0], color2: STEEL[1] }],
    gm: 'targets: the two adjacent foes. One roll compared to each one\'s AC (give hit as a list when you rolled); the arc sweeps through both.'
  },
  {
    id: 'brutish-shove',
    name: 'Brutish Shove',
    system: 'pf2e',
    verb: 'uses',
    level: 2,
    aim: 'creature',
    attack: 'weapon',
    push: { feet: 5, critFeet: 10, on: 'hit' },
    parts: [{ preset: 'weapon' }, { recipe: 'martial', form: 'shove', label: 'shove', color: STEEL[0], color2: STEEL[1], when: 'hit' }],
    gm: 'A Strike that, on a hit, shoves the target 5 ft (10 on a critical hit).'
  },
  {
    id: 'slam-down',
    name: 'Slam Down',
    system: 'pf2e',
    verb: 'uses',
    level: 4,
    aim: 'creature',
    attack: 'weapon',
    parts: [{ preset: 'weapon' }],
    gm: 'The Strike; then, on a hit, use Trip for the follow-up.'
  },
  {
    id: 'trip',
    name: 'Trip',
    system: 'pf2e',
    verb: 'uses',
    level: 0,
    aim: 'creature',
    attack: 'skill',
    skill: 'Athletics',
    parts: [{ recipe: 'martial', form: 'trip', label: 'trip', color: STEEL[0], color2: STEEL[1] }],
    look: { look: 'prone', onHit: true, conditions: ['Prone'], name: 'Prone', effect: 'Prone: off-guard, -2 to attack rolls; Stand to get up.' },
    gm: 'Athletics against the target\'s Reflex DC (give dc, or hit/crit when you rolled). A success knocks it prone.'
  },
  {
    id: 'shove',
    name: 'Shove',
    system: 'pf2e',
    verb: 'uses',
    level: 0,
    aim: 'creature',
    attack: 'skill',
    skill: 'Athletics',
    push: { feet: 5, critFeet: 10, on: 'hit' },
    parts: [{ recipe: 'martial', form: 'shove', label: 'shove', color: STEEL[0], color2: STEEL[1] }],
    gm: 'Athletics against the target\'s Fortitude DC (give dc). Success: pushed 5 ft; critical success: 10 ft.'
  },
  {
    id: 'grapple',
    name: 'Grapple',
    system: 'pf2e',
    verb: 'uses',
    level: 0,
    aim: 'creature',
    attack: 'skill',
    skill: 'Athletics',
    parts: [{ recipe: 'martial', form: 'grapple', label: 'grapple', color: DUST[0], color2: DUST[1] }],
    look: { look: 'grabbed', onHit: true, conditions: ['Grabbed'], critConditions: ['Restrained'], name: 'Grabbed', until: 'end_of_caster_turn', effect: 'Grabbed (restrained on a critical success) until the end of the grappler\'s next turn.' },
    gm: 'Athletics against the target\'s Fortitude DC (give dc). Success: grabbed; critical success: restrained.'
  },
  {
    id: 'demoralize',
    name: 'Demoralize',
    system: 'pf2e',
    verb: 'uses',
    level: 0,
    aim: 'creature',
    attack: 'skill',
    skill: 'Intimidation',
    parts: [{ recipe: 'martial', form: 'demoralize', label: 'roar', color: RAGE[0], color2: RAGE[1] }],
    look: { look: 'frightened', onHit: true, conditions: ['Frightened 1'], critConditions: ['Frightened 2'], name: 'Frightened', effect: 'Frightened: a status penalty to checks and DCs equal to its value; drops by 1 at the end of each of its turns.' },
    gm: 'Intimidation against the target\'s Will DC (give dc). Success: frightened 1; critical success: frightened 2.'
  },
  {
    id: 'intimidating-glare',
    name: 'Intimidating Glare',
    aliases: ['Demoralize (glare)', 'Glare'],
    system: 'pf2e',
    verb: 'uses',
    level: 1,
    aim: 'creature',
    attack: 'skill',
    skill: 'Intimidation',
    parts: [{ recipe: 'martial', form: 'glare', label: 'glare', color: GLARE[0], color2: GLARE[1] }],
    look: { look: 'frightened', onHit: true, conditions: ['Frightened 1'], critConditions: ['Frightened 2'], name: 'Frightened', effect: 'Frightened: a status penalty to checks and DCs equal to its value; drops by 1 at the end of each of its turns.' },
    gm: 'Demoralize with a glare (no words needed): Intimidation against the target\'s Will DC (give dc). Success: frightened 1; critical success: frightened 2.'
  },
  {
    id: 'group-coercion',
    name: 'Group Coercion',
    aliases: ['Coerce'],
    system: 'pf2e',
    verb: 'uses',
    level: 1,
    aim: 'creature',
    parts: [{ recipe: 'martial', form: 'glare', label: 'cold stare', color: GLARE[0], color2: GLARE[1], each: true }],
    gm: 'targets: up to five creatures; the stare goes round each in turn. The Coerce check and its outcomes are yours.'
  },
  {
    id: 'rage',
    name: 'Rage',
    aliases: ['Barbarian Rage', 'Fury'],
    system: 'pf2e',
    verb: 'flies into a',
    level: 1,
    aim: 'self',
    parts: [{ recipe: 'martial', form: 'rage', label: 'rage', color: RAGE[0], color2: RAGE[1], at: 'caster', sound: 'fire-buff' }],
    look: { look: 'raging', name: 'Rage', self: true, effect: 'Raging: +2 damage on melee Strikes (+1 agile), -1 AC, no concentrate actions except rage ones. Lasts 1 minute or until the encounter ends.' },
    gm: 'A roar, a red blast and cracks in the ground, then a lasting red look. Temporary HP is yours to set. end_status "Rage" when the fight ends (or after 10 rounds).'
  },
  {
    id: 'sneak-attack',
    name: 'Sneak Attack',
    aliases: ['Sneak Attack Strike', 'Precision Strike'],
    system: 'pf2e',
    verb: 'uses',
    level: 1,
    aim: 'creature',
    attack: 'weapon',
    parts: [{ preset: 'weapon' }, { recipe: 'martial', form: 'sneak', label: 'sneak attack', color: ROGUE[0], color2: ROGUE[1], when: 'hit' }],
    gm: 'A Strike on an off-guard creature: on a hit a sight closes on a weak spot and it is pierced (the extra precision damage is yours).'
  },
  {
    id: 'feint',
    name: 'Feint',
    system: 'pf2e',
    verb: 'uses',
    level: 0,
    aim: 'creature',
    attack: 'skill',
    skill: 'Deception',
    parts: [{ recipe: 'martial', form: 'feint', label: 'feint', color: FEINT[0], color2: FEINT[1], sound: 'sword-miss' }],
    look: { look: 'off-guard', onHit: true, conditions: ['Off-Guard'], name: 'Off-Guard (feint)', until: 'end_of_caster_turn', effect: 'Off-guard against the feinter\'s next melee attack this turn (critical success: all their melee attacks until the end of their next turn).' },
    gm: 'Deception against the target\'s Perception DC (give dc). Success: off-guard against the next melee attack until the end of this turn.'
  },
  {
    id: 'nimble-dodge',
    name: 'Nimble Dodge',
    aliases: ['Dodge'],
    system: 'pf2e',
    verb: 'uses',
    level: 1,
    aim: 'self',
    parts: [{ recipe: 'martial', form: 'dodge', label: 'nimble dodge', color: ROGUE[0], color2: '#ffffff', sound: 'sword-miss' }],
    gm: 'Reaction, before the attack is rolled: give target (the attacker) so the blow streaks past on that side. +2 AC is yours to add.'
  },
  {
    id: 'halfling-luck',
    name: 'Halfling Luck',
    aliases: ['Luck'],
    system: 'pf2e',
    verb: 'uses',
    level: 1,
    aim: 'self',
    parts: [{ recipe: 'martial', form: 'luck', label: 'halfling luck', color: LUCK[0], color2: LUCK[1] }],
    gm: 'Free action after a failed skill check or save: the lucky coin flips; then reroll.'
  },
  {
    id: 'battle-medicine',
    name: 'Battle Medicine',
    aliases: ['Treat Wounds (battle)'],
    system: 'pf2e',
    verb: 'uses',
    level: 1,
    aim: 'creature',
    attack: 'skill',
    skill: 'Medicine',
    parts: [{ recipe: 'martial', form: 'medicine', label: 'bandages', color: MEDIC[0], color2: MEDIC[1] }],
    gm: 'Medicine against DC 15 (or 20 for more healing; give dc). The bandage winds round it and it glows on a success; a failure slips. The HP healed is yours to roll and apply.'
  },
  {
    id: 'orc-ferocity',
    name: 'Orc Ferocity',
    aliases: ['Ferocity'],
    system: 'pf2e',
    verb: 'uses',
    level: 1,
    aim: 'self',
    parts: [{ recipe: 'martial', form: 'fury', label: 'orc ferocity', color: RAGE[0], color2: RAGE[1], at: 'caster' }],
    gm: 'Reaction: stays at 1 HP and wounded goes up by 1 (yours to set).'
  },
  // ------------------------------------------------------------ level 3-4
  {
    id: 'bon-mot',
    name: 'Bon Mot',
    aliases: ['Quip'],
    system: 'pf2e',
    verb: 'uses',
    level: 1,
    aim: 'creature',
    attack: 'skill',
    skill: 'Diplomacy',
    parts: [song('quip', ['#f2c94c', '#ffffff'], { label: 'bon mot', sound: 'sword-miss' })],
    look: { look: 'distracted', onHit: true, name: 'Bon Mot (-2 Perception and Will)', critName: 'Bon Mot (-3 Perception and Will)', rounds: 10, effect: 'A status penalty to Perception and Will saves for 1 minute; a retort (one concentrate action) ends it.' },
    gm: 'Diplomacy against the target\'s Will DC (give dc). A critical failure puts the penalty on the speaker instead: yours to add.'
  },
  {
    id: 'youre-next',
    name: "You're Next",
    aliases: ['Youre Next', 'You Are Next'],
    system: 'pf2e',
    verb: 'uses',
    level: 1,
    aim: 'creature',
    attack: 'skill',
    skill: 'Intimidation',
    parts: [{ recipe: 'martial', form: 'glare', label: 'a promise', color: GLARE[0], color2: GLARE[1], sound: 'growl' }],
    look: { look: 'frightened', onHit: true, conditions: ['Frightened 1'], critConditions: ['Frightened 2'], name: 'Frightened', effect: 'Frightened: a status penalty to checks and DCs equal to its value; drops by 1 at the end of each of its turns.' },
    gm: 'Reaction after dropping a foe: Demoralize one within 60 ft with +2 (give attack_bonus with the +2, or roll and give hit), against its Will DC (dc).'
  },
  {
    id: 'mobile-shot-stance',
    name: 'Mobile Shot Stance',
    system: 'pf2e',
    verb: 'takes up',
    level: 4,
    aim: 'self',
    parts: [{ recipe: 'martial', form: 'stance', label: 'mobile shot stance', at: 'caster', color: ARROWS[0], color2: ARROWS[1] }],
    look: { look: 'stance', name: 'Mobile Shot Stance', self: true, effect: 'Stance: ranged Strikes don\'t trigger Reactive Strike or other reactions to ranged attacks.' },
    gm: 'A stance: end_status "Mobile Shot Stance" when it ends (another stance, or the encounter).'
  },
  {
    id: 'doctors-visitation',
    name: "Doctor's Visitation",
    aliases: ['Doctors Visitation'],
    system: 'pf2e',
    verb: 'uses',
    level: 4,
    aim: 'creature',
    attack: 'skill',
    skill: 'Medicine',
    dash: true,
    parts: [{ recipe: 'martial', form: 'medicine', label: 'bandages', color: MEDIC[0], color2: MEDIC[1] }],
    gm: 'at: the square beside the patient she strides to; target: the patient. Medicine against DC 15 or 20 (give dc). Healing is yours.'
  },
  // ------------------------------------------------------------ bard
  {
    id: 'courageous-anthem',
    name: 'Courageous Anthem',
    aliases: ['Inspire Courage', 'Anthem'],
    system: 'pf2e',
    level: 0,
    aim: 'self',
    parts: [song('anthem', SONG, { at: 'caster', radius: 60, label: 'courageous anthem', sound: 'heal-chime' })],
    look: { look: 'inspired', name: 'Courageous Anthem', withCaster: true, rounds: 1, effect: '+1 status bonus to attack rolls, damage rolls and saves against fear.' },
    gm: 'targets: the bard and each ally in the 60-ft emanation (the ring lights each one). Lasts 1 round; after Lingering Composition give rounds 3 (success) or 4 (critical success).'
  },
  {
    id: 'lingering-composition',
    name: 'Lingering Composition',
    system: 'pf2e',
    level: 1,
    aim: 'self',
    parts: [song('linger', SONG, { at: 'caster', label: 'lingering composition', sound: 'magic-cast' })],
    gm: 'Free action before the anthem; the Performance check is yours. Then cast Courageous Anthem with rounds 3 or 4 (on a failure: 1, and no Focus Point spent).'
  },
  {
    id: 'courageous-advance',
    name: 'Courageous Advance',
    system: 'pf2e',
    verb: 'uses',
    level: 4,
    aim: 'creature',
    parts: [song('rally', SONG, { label: 'a rousing call' })],
    gm: 'target: the ally who Strides; then move them (their reaction). Cast Courageous Anthem straight after.'
  },
  {
    id: 'counter-performance',
    name: 'Counter Performance',
    system: 'pf2e',
    level: 1,
    aim: 'creature',
    parts: [song('counter', SONG, { label: 'counter performance', sound: 'heal-chime' })],
    gm: 'Reaction: target the ally (or the bard) saving against a sound or sight effect. The Performance roll is yours.'
  },
  {
    id: 'pf-bless',
    name: 'Bless',
    system: 'pf2e',
    level: 1,
    aim: 'self',
    parts: [song('bless', HOLY_PF, { at: 'caster', radius: 15, label: 'bless', sound: 'heal-chime' })],
    again: [song('bless', HOLY_PF, { at: 'caster', radius: 25, label: 'bless widens' })],
    aura: { preset: 'bless-pf2e', on: 'caster' },
    gm: 'A 15-ft emanation (+1 status to attack rolls for allies inside), 1 minute. Sustain to widen it by 10 ft: cast again: true, then update the aura\'s size (25, 35...).'
  },
  {
    id: 'soothe',
    name: 'Soothe',
    system: 'pf2e',
    level: 1,
    aim: 'creature',
    parts: [song('soothe', LULL, { label: 'a lullaby', sound: 'heal-chime' })],
    look: { look: 'soothed', name: 'Soothe', rounds: 10, effect: '+2 status bonus to saves against mental effects for 1 minute.' },
    gm: 'The healing (1d10+4 per rank) is yours to roll and apply.'
  },
  {
    id: 'goblin-song',
    name: 'Goblin Song',
    system: 'pf2e',
    verb: 'sings',
    level: 1,
    aim: 'creature',
    attack: 'skill',
    skill: 'Performance',
    rays: 8,
    preRoll: [song('bullhorn', GOBLIN, { label: 'a deafening goblin song', at: 'caster', size: 1.4 })],
    parts: [song('goblin', GOBLIN, { label: 'goblin song' })],
    look: { look: 'distracted', onHit: true, color: GOBLIN[0], name: 'Goblin Song (-1 Perception and Will)', rounds: 1, critRounds: 10, effect: '-1 status penalty to Perception and Will saves.' },
    gm: 'targets: within 60 ft with Loud Singer: two foes (three if expert in Performance); Performance against each one\'s Will DC (give dc). Critical success: 1 minute.'
  },
  {
    id: 'telekinetic-projectile',
    name: 'Telekinetic Projectile',
    aliases: ['Telekinetic Throw'],
    system: 'pf2e',
    level: 0,
    aim: 'creature',
    attack: 'spell',
    parts: [song('hurl', OCCULT, { label: 'hurled crate', sound: 'magic-cast', hitSound: 'shield-block' })],
    gm: 'The app rolls the spell attack (or give hit and crit), then the object smashes into it or sails past. Damage is yours.'
  },
  {
    id: 'daze',
    name: 'Daze',
    system: 'pf2e',
    level: 0,
    aim: 'creature',
    pfSave: 'Will',
    saveFirst: true,
    unaffectedOn: 'critical success',
    parts: [song('daze', OCCULT, { label: 'daze', sound: 'magic-cast' })],
    look: { look: 'staggered', name: 'Stunned 1', until: 'end_of_target_turn', degrees: { 'critical failure': { conditions: ['Stunned 1'] } } },
    gm: 'Basic Will save (save_dc: the spell DC). Damage is yours; a critical failure is stunned 1.'
  },
  {
    id: 'pf-command',
    name: 'Command',
    system: 'pf2e',
    level: 1,
    aim: 'creature',
    pfSave: 'Will',
    saveFirst: true,
    parts: [song('command', ['#e8b23a', '#fff0c0'], { label: 'a word of command', sound: 'thunder-far' })],
    look: {
      look: 'commanded',
      until: 'end_of_target_turn',
      effect: 'Must obey the command (approach, run, release, drop prone or stand still); no reactions until it obeys.',
      degrees: { failure: { name: 'Commanded (first action)' }, 'critical failure': { name: 'Commanded (all its actions)' } }
    },
    gm: 'save_dc: the spell DC. Say the command in the narration.'
  },
  {
    id: 'pf-fear',
    name: 'Fear',
    system: 'pf2e',
    level: 1,
    aim: 'creature',
    pfSave: 'Will',
    saveFirst: true,
    unaffectedOn: 'critical success',
    parts: [song('fear', DREAD, { label: 'fear', sound: 'growl' })],
    look: {
      look: 'frightened',
      name: 'Frightened',
      effect: 'Frightened: a status penalty to checks and DCs equal to its value; drops by 1 at the end of each of its turns.',
      degrees: { success: { conditions: ['Frightened 1'] }, failure: { conditions: ['Frightened 2'] }, 'critical failure': { conditions: ['Frightened 3', 'Fleeing'], name: 'Frightened and fleeing', effect: 'Frightened 3, and fleeing for 1 round.' } }
    },
    gm: 'save_dc: the spell DC. Rank 3+: up to five targets.'
  },
  {
    id: 'blistering-invective',
    name: 'Blistering Invective',
    system: 'pf2e',
    level: 2,
    aim: 'creature',
    pfSave: 'Will',
    saveFirst: true,
    unaffectedOn: 'critical success',
    parts: [song('invective', CURSE, { label: 'blistering invective', sound: 'fire-whoosh' })],
    look: {
      look: 'burning',
      name: 'Blistering Invective',
      effect: 'Persistent fire damage (and frightened on a failure).',
      degrees: { success: { name: 'Persistent fire (half)' }, failure: { conditions: ['Frightened 1'], name: 'Persistent fire, frightened 1' }, 'critical failure': { conditions: ['Frightened 2'], name: 'Persistent fire (double), frightened 2' } }
    },
    gm: 'save_dc: the spell DC (+4 to the save if it can\'t understand them). The persistent damage rolls are yours; end_status when it stops burning.'
  },
  {
    id: 'laughing-fit',
    name: 'Laughing Fit',
    aliases: ['Hideous Laughter'],
    system: 'pf2e',
    level: 2,
    aim: 'creature',
    pfSave: 'Will',
    saveFirst: true,
    unaffectedOn: 'critical success',
    parts: [song('laugh', GIGGLE, { label: 'laughing fit', sound: 'magic-cast' })],
    look: {
      look: 'laughing',
      name: 'Laughing Fit',
      concentration: true,
      effect: 'Sustained. Can\'t use reactions.',
      degrees: { success: { name: 'Laughing Fit (no reactions)' }, failure: { conditions: ['Slowed 1'], name: 'Laughing Fit (slowed 1, no reactions)' }, 'critical failure': { conditions: ['Prone', 'Slowed 1'], name: 'Laughing Fit (helpless 1 round, then slowed 1)' } }
    },
    gm: 'save_dc: the spell DC. Sustained: end_status when they stop sustaining it.'
  },
  {
    id: 'figment',
    name: 'Figment',
    system: 'pf2e',
    level: 0,
    aim: 'point',
    parts: [song('figment', OCCULT, { at: 'point', label: 'figment' })],
    gm: 'at: the square the illusion appears on. What it shows is yours to narrate (a token for it, if it matters).'
  },
  {
    id: 'bullhorn',
    name: 'Bullhorn',
    system: 'pf2e',
    level: 0,
    aim: 'self',
    parts: [song('bullhorn', SONG, { label: 'a carrying voice' })],
    gm: 'toward: whoever they call to.'
  },
  {
    id: 'pf-message',
    name: 'Message',
    system: 'pf2e',
    level: 0,
    aim: 'creature',
    parts: [{ recipe: 'glyph', color: '#cfe6ff', color2: '#ffffff', radius: 2, particles: 'runes', particleCount: 12, rise: true, glow: 0.8, duration: 900, label: 'a whispered message' }],
    gm: 'Subtle: only for the table to see that it was sent; hide the caster\'s words in narration as you like.'
  },
  {
    id: 'pf-detect-magic',
    name: 'Detect Magic',
    system: 'pf2e',
    level: 0,
    aim: 'self',
    parts: [{ recipe: 'nova', at: 'caster', color: '#b48cff', color2: '#f0e2ff', radius: 30, glow: 0.6, particles: 'motes', particleCount: 30, duration: 1300, label: 'a pulse of detect magic' }],
    gm: 'A 30-ft pulse; what it finds is yours.'
  },
  {
    id: 'pf-prestidigitation',
    name: 'Prestidigitation',
    system: 'pf2e',
    level: 0,
    aim: 'point',
    parts: [{ recipe: 'glyph', at: 'point', color: '#a46cff', color2: '#f0e2ff', radius: 1.5, particles: 'motes', particleCount: 14, glow: 0.8, duration: 900, label: 'a little magic' }]
  },
  // ------------------------------------------------------------ level 5
  {
    id: 'axe-critical',
    name: 'Axe Critical Specialization',
    aliases: ['Axe Critical', 'Axe Crit', 'Cleave', 'Greataxe Critical'],
    system: 'pf2e',
    verb: 'uses',
    level: 5,
    aim: 'creature',
    parts: [{ recipe: 'martial', form: 'cleave', label: 'the axe carries on', color: '#b3161c', color2: STEEL[1], sound: 'sword-hit' }],
    gm: 'Fighter weapon mastery (axes): after a critical hit with the greataxe, target: one other creature beside the first and within reach, when its AC is below the attack roll. The blow carries on into it; its damage (the weapon damage dice rolled) is yours.'
  },
  {
    id: 'defy-death',
    name: 'Defy Death',
    system: 'pf2e',
    verb: 'uses',
    level: 5,
    aim: 'self',
    parts: [{ recipe: 'martial', form: 'defy', label: 'defy death', at: 'caster', color: RAGE[0], color2: RAGE[1], sound: 'growl' }],
    gm: 'For a dying character: after a successful recovery check (DC 9 + dying; 8 + dying with Toughness), their heart thuds back in red pulses and they refuse to go. The dying value is yours to set.'
  },
  {
    id: 'distracting-feint',
    name: 'Distracting Feint',
    system: 'pf2e',
    verb: 'uses',
    level: 2,
    aim: 'creature',
    attack: 'skill',
    skill: 'Deception',
    parts: [{ recipe: 'martial', form: 'distract', label: 'distracting feint', color: FEINT[0], color2: FEINT[1], sound: 'sword-miss' }],
    look: {
      look: 'off-guard',
      onHit: true,
      conditions: ['Off-Guard'],
      name: 'Off-Guard (distracting feint)',
      until: 'end_of_caster_turn',
      effect: 'Off-guard to her next melee attack this turn (critical success: all of them until her next turn ends); -2 to Perception and Reflex while off-guard.'
    },
    gm: 'A sharper Feint: Deception against the target\'s Perception DC (give dc). Success: off-guard against the feinter\'s next melee attack, and -2 to its Perception and Reflex while it is.'
  },
  {
    id: 'sword-critical',
    name: 'Sword Critical Specialization',
    aliases: ['Rapier Critical', 'Weapon Tricks (rapier)', 'Sword Critical'],
    system: 'pf2e',
    verb: 'uses',
    level: 5,
    aim: 'creature',
    parts: [{ recipe: 'martial', form: 'twist', label: 'a twist of the blade', color: '#b3161c', color2: STEEL[1] }],
    look: { look: 'off-guard', conditions: ['Off-Guard'], name: 'Off-Guard (reeling)', until: 'start_of_caster_turn', effect: 'Off-guard until the start of the attacker\'s next turn.' },
    gm: 'After a critical hit with a sword: the blade twists and it reels, off-guard until the start of the attacker\'s next turn.'
  },
  {
    id: 'bow-critical',
    name: 'Bow Critical Specialization',
    aliases: ['Shortbow Critical', 'Bow Critical', 'Weapon Tricks (bow)', 'Pinning Shot'],
    system: 'pf2e',
    verb: 'uses',
    level: 5,
    aim: 'creature',
    parts: [{ recipe: 'martial', form: 'pin', label: 'pinned by the arrow', color: ARROWS[0], color2: ARROWS[1], sound: 'shield-block' }],
    look: { look: 'pinned', conditions: ['Immobilized'], name: 'Pinned (immobilized)', effect: 'Stuck to the surface beside it by the arrow: immobilized until it pulls free (an Interact action and a DC 10 Athletics check).' },
    gm: 'After a critical hit with a bow, only when the target is beside a surface (a wall, a tree, the floor it lies on). end_status when it pulls free.'
  },
  {
    id: 'sling-critical',
    name: 'Sling Critical Specialization',
    aliases: ['Sling Critical', 'Weapon Tricks (sling)'],
    system: 'pf2e',
    verb: 'uses',
    level: 5,
    aim: 'creature',
    pfSave: 'Fortitude',
    saveFirst: true,
    parts: [song('daze', ['#cfc6b0', '#ffffff'], { label: 'a ringing blow', sound: 'shield-block' })],
    look: { look: 'staggered', name: 'Stunned 1', until: 'end_of_target_turn', degrees: { failure: { conditions: ['Stunned 1'] }, 'critical failure': { conditions: ['Stunned 1'] } } },
    gm: 'After a critical hit with a sling (on an off-guard foe with weapon tricks): save_dc the class DC, Fortitude; a failure is stunned 1 (stars spin round its head).'
  },
  {
    id: 'distracting-shadows',
    name: 'Distracting Shadows',
    aliases: ['Hide', 'Hide (Distracting Shadows)', 'Sneak (Distracting Shadows)', 'Hide behind'],
    system: 'pf2e',
    verb: 'uses',
    level: 5,
    aim: 'creature',
    parts: [{ recipe: 'martial', form: 'shadow', label: 'slips into its shadow', color: '#2a2438', color2: '#8a80a8', sound: 'mist-step' }],
    look: { look: 'hidden', self: true, conditions: ['Hidden'], name: 'Hidden', effect: 'Hidden: foes know roughly where she is but not exactly (DC 11 flat check to target her). Ends when she is found or does something that gives her away.' },
    gm: 'Hide (or Sneak) using a creature at least one size bigger as cover: target: that creature (an ally or a foe). Her Stealth check against each foe\'s Perception DC is yours; end_status "Hidden" when she is found or attacks.'
  },
  {
    id: 'treat-wounds',
    name: 'Treat Wounds',
    aliases: ['Ward Medic', 'Treat Wounds (Ward Medic)', 'Treat Disease'],
    system: 'pf2e',
    verb: 'uses',
    level: 1,
    aim: 'creature',
    parts: [{ recipe: 'martial', form: 'medicine', label: 'bandages', color: MEDIC[0], color2: MEDIC[1], each: true }],
    gm: 'targets: the patients, up to two at once with Ward Medic (each in turn is bandaged). Ten minutes of care; the Medicine check and the healing are yours.'
  },
  {
    id: 'pf-haste',
    name: 'Haste',
    system: 'pf2e',
    level: 3,
    aim: 'creature',
    parts: [song('quicken', ['#ffd24a', '#fff6c8'], { label: 'a racing allegro', sound: 'magic-cast' })],
    look: { look: 'haste', name: 'Haste', conditions: ['Quickened'], rounds: 10, effect: 'Quickened for 1 minute: one extra action each turn, only to Stride or Strike.' },
    gm: 'One creature (up to six at rank 7: targets). 1 minute; nothing to sustain.'
  },
  {
    id: 'pf-slow',
    name: 'Slow',
    system: 'pf2e',
    level: 3,
    aim: 'creature',
    pfSave: 'Fortitude',
    saveFirst: true,
    unaffectedOn: 'critical success',
    parts: [song('slow', ['#6f86b8', '#d8e4ff'], { label: 'a dragging dirge', sound: 'magic-cast' })],
    look: {
      look: 'slowed',
      name: 'Slowed',
      effect: 'Slowed: loses actions at the start of each turn.',
      degrees: {
        success: { conditions: ['Slowed 1'], name: 'Slowed 1 (1 round)', rounds: 1 },
        failure: { conditions: ['Slowed 1'], name: 'Slowed 1 (1 minute)', rounds: 10 },
        'critical failure': { conditions: ['Slowed 2'], name: 'Slowed 2 (1 minute)', rounds: 10 }
      }
    },
    gm: 'save_dc: the spell DC, Fortitude. Success: slowed 1 for 1 round; failure: slowed 1 for 1 minute; critical failure: slowed 2 for 1 minute. Rank 6: up to ten targets.'
  },
  {
    id: 'pf-invisibility',
    name: 'Invisibility',
    system: 'pf2e',
    level: 2,
    aim: 'creature',
    parts: [
      { recipe: 'projectile', head: 'none', color: '#c9d8ff', color2: '#ffffff', size: 0.5, trail: true, glow: 0.8, particles: 'motes', particleCount: 12, duration: 400, label: 'a touch of fading light', sound: 'magic-cast' },
      { recipe: 'nova', at: 'point', color: '#c9d8ff', color2: '#ffffff', radius: 3, glow: 0.6, particles: 'motes', particleCount: 40, duration: 1100, label: 'fades from sight', sound: 'mist-step' }
    ],
    look: { look: 'unseen', name: 'Invisible', conditions: ['Invisible'], rounds: 100, effect: 'Invisible for 10 minutes, until it uses a hostile action.' },
    gm: 'Touch. Ends when it uses a hostile action: end_status then. The party sees a faint shimmer; hide the token from foes as you usually would.'
  },
  {
    id: 'shield-block',
    name: 'Shield Block',
    aliases: ['Raise a Shield'],
    system: 'pf2e',
    verb: 'uses',
    level: 0,
    aim: 'self',
    parts: [{ recipe: 'martial', form: 'block', label: 'shield block', color: '#b08850', color2: '#fff0c0', sound: 'shield-block' }],
    gm: 'Give target (the attacker) so the shield comes up on that side. Hardness and shield damage are yours.'
  }
]
