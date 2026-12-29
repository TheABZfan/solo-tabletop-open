import type { SpellEntry } from './spellBook'
import { ARCANE, HEAL, MOTIF, NATURE, STORM, arc, blaze, boon, fx, group, mend, self, shell, sigil, type C, type Feat } from './featureKit'

/**
 * Class features, batch 4: the Summoner (the app's own class, CC BY 4.0) with its five bonds (dndFeatures.ts explains
 * the book). A token called "<name> the Eidolon" wears the class-companion sprite (creatures/artifice.ts).
 */

const EIDOLON: C = ['#c48aff', '#f0e0ff']

// ===================================================================== Summoner

/** A bond's level 20 transformation: a tall pillar as the eidolon pours into the summoner, then the form's look. */
const transform = (id: string, name: string, c: C, sound: string, effect: string, look: 'astral' | 'warded' | 'aura' | 'empowered' | 'fly' = 'astral'): Feat => ({
  id, name, level: 20, aim: 'self',
  parts: [self({ recipe: 'pillar', color: c[0], color2: c[1], radius: 6, glow: 2, particles: 'motes', particleCount: 160, shake: 0.4, power: 'epic', duration: 1500, label: name.toLowerCase(), sound })],
  look: { look, name, self: true, rounds: 10, color: c[0], effect },
  gm: 'Play with Avatar of the Beyond (or right after it): the fused summoner is the caster.'
})

const SUMMONER = group('Summoner', undefined, [
  { id: 'summon-eidolon', name: 'Summon Eidolon', aliases: ['Dismiss Eidolon'], level: 1, aim: 'point', parts: [arc('summon', EIDOLON, 'the eidolon is called', { at: 'point', sound: 'magic-cast' }), { recipe: 'pillar', at: 'point', color: EIDOLON[0], color2: EIDOLON[1], radius: 3, glow: 2, particles: 'motes', particleCount: 80, power: 'big', duration: 1100, sound: 'force-swell' }], gm: 'Place the eidolon\'s token on the square (a name with "Eidolon" wears the spirit sprite unless the GM made it its own).' },
  { id: 'desperate-recall', name: 'Desperate Recall', level: 1, aim: 'point', parts: [arc('summon', EIDOLON, 'desperate recall', { at: 'point', sound: 'magic-cast' }), { recipe: 'pillar', at: 'point', color: EIDOLON[0], color2: EIDOLON[1], radius: 2, glow: 2, particles: 'motes', particleCount: 60, shake: 0.2, duration: 900, sound: 'force-swell' }], gm: 'Put the fallen eidolon back on the square with 5 x the slot level HP.' },
  { id: 'command-eidolon', name: 'Command Eidolon', aliases: ['Eidolon Onslaught'], level: 1, aim: 'creature', parts: [{ recipe: 'bardic', form: 'command', color: EIDOLON[0], color2: EIDOLON[1], label: 'a command', sound: 'bell' }], gm: 'target: the eidolon; then play its attacks.' },
  { id: 'bond-dice', name: 'Bond Dice', aliases: ['Heal Eidolon'], level: 2, aim: 'creature', parts: [arc('tether', EIDOLON, 'the bond', { sound: 'magic-cast', hitSound: 'heal-chime' })], gm: 'caster: the Summoner. target: the Eidolon (a cord of light ties them and the dice run down it), or the Summoner when the dice heal them (it winds round them alone). Bond of the Ward: the Eidolon first in targets, then the others healed.' },
  { id: 'unbound-focus', name: 'Unbound Focus', aliases: ['Channel the Bond'], level: 2, aim: 'creature', parts: [mend(EIDOLON, 'unbound focus')] },
  { id: 'reclaimed-vitality', name: 'Reclaimed Vitality', level: 2, aim: 'self', parts: [self(shell(EIDOLON, 'hex', 'reclaimed vitality', { sound: 'force-swell' }))] },
  { id: 'bond-step', name: 'Bond Step', level: 6, aim: 'point', teleport: { feet: 60, style: 'flash' }, parts: [], gm: 'Swap with the eidolon: the point is its square; move it to where the summoner stood.' },
  { id: 'shield-of-the-bond', name: 'Shield of the Bond', level: 9, aim: 'creature', parts: [shell(EIDOLON, 'hex', 'shield of the bond', { sound: 'shield-block' })] },
  { id: 'unbroken-bond', name: 'Unbroken Bond', level: 14, aim: 'creature', parts: [{ recipe: 'pillar', color: EIDOLON[0], color2: EIDOLON[1], radius: 3, glow: 2, particles: 'motes', particleCount: 80, duration: 1100, label: 'unbroken bond', sound: 'force-swell' }, mend(EIDOLON, 'it holds on')] },
  { id: 'perfect-symbiosis', name: 'Perfect Symbiosis', level: 18, aim: 'creature', parts: [{ recipe: 'chain', color: EIDOLON[0], color2: EIDOLON[1], glow: 1.8, particles: 'motes', particleCount: 40, duration: 1000, label: 'perfect symbiosis', sound: 'magic-cast' }] },
  { id: 'avatar-of-the-beyond', name: 'Avatar of the Beyond', level: 20, aim: 'self', parts: [self({ recipe: 'pillar', color: EIDOLON[0], color2: EIDOLON[1], radius: 8, glow: 2, particles: 'motes', particleCount: 200, shake: 0.5, power: 'epic', duration: 1800, label: 'avatar of the beyond', sound: 'force-swell' }), self(fx('grow', EIDOLON, 'merged with the eidolon'))], look: { look: 'astral', name: 'Avatar of the Beyond', self: true, rounds: 10, color: EIDOLON[0], effect: "Merged with the eidolon: its hit points as temporary hit points, its speeds, aspects, attacks and resistances." } }
])

const BULWARK = group('Summoner', 'Bond of the Bulwark', [
  { id: 'aegis-form', name: 'Aegis Form', aliases: ['Deflect'], level: 3, aim: 'creature', parts: [shell(EIDOLON, 'plates', 'deflect', { sound: 'shield-block' })], gm: 'caster: the eidolon; target: the creature next to it it guards.' },
  { id: 'eidolon-challenge', name: 'Challenge', aliases: ['Aegis Challenge'], level: 3, aim: 'creature', parts: [{ recipe: 'martial', form: 'demoralize', color: EIDOLON[0], color2: EIDOLON[1], label: 'challenge', sound: 'shield-block' }], look: { look: 'challenged', name: 'Challenged', until: 'start_of_caster_turn', color: EIDOLON[0], effect: 'Disadvantage on attacks against anyone but the eidolon.' }, gm: 'caster: the eidolon; target: the creature it just hit. Every hit does this: with an Eidolon sheet the app plays it by itself.' },
  { id: 'intercept', name: 'Intercept', level: 3, aim: 'creature', parts: [{ recipe: 'chain', color: EIDOLON[0], color2: EIDOLON[1], glow: 1.4, particles: 'motes', particleCount: 30, duration: 600, label: 'intercept', sound: 'mist-step' }, shell(EIDOLON, 'plates', 'it takes the hit', { sound: 'shield-block' })], gm: 'caster: the eidolon, moved next to the creature it saves first; target: that creature. Then the hit lands on the eidolon.' },
  { id: 'face-me', name: 'Face Me', level: 7, aim: 'creature', parts: [{ recipe: 'martial', form: 'demoralize', color: EIDOLON[0], color2: EIDOLON[1], label: 'face me', sound: 'roar' }], gm: 'The app plays it by itself in attack steps and attack spells: the eidolon strikes a challenged creature that attacks someone else, and a hit turns that attack on the eidolon.' },
  { id: 'immovable', name: 'Immovable', level: 15, aim: 'self', parts: [self(fx('roots', EIDOLON, 'immovable', { sound: 'creak' }))] },
  transform('the-eternal-bastion', 'The Eternal Bastion', ['#b9a6ff', '#fff4d0'], 'shield-block', 'Fused: resistance to all but psychic, can\'t be moved, allies within 15 ft have three-quarters cover; intercept within 15 ft.', 'warded')
])

const COURSER = group('Summoner', 'Bond of the Courser', [
  { id: 'warbound', name: 'Warbound', level: 3, aim: 'self', parts: [self(fx('grow', EIDOLON, 'warbound'))] },
  { id: 'coordinated-charge', name: 'Coordinated Charge', level: 7, aim: 'creature', parts: [blaze(EIDOLON, 'coordinated charge', 'motes', { shake: 0.4 })] },
  { id: 'rider-of-the-outer-roads', name: 'Rider of the Outer Roads', level: 15, aim: 'point', teleport: { feet: 500, style: 'door', carry: true }, parts: [] },
  transform('the-astral-vanguard', 'The Astral Vanguard', ['#9ad0ff', '#f4f8ff'], 'rift', 'Fused rider: fly 90 ft, no opportunity attacks, devastating charge, short teleports.', 'fly')
])

const SNARE = group('Summoner', 'Bond of the Snare', [
  { id: 'ensnaring-form', name: 'Ensnaring Form', level: 3, aim: 'creature', parts: [{ recipe: 'bind', color: EIDOLON[0], color2: EIDOLON[1], radius: 3, glow: 1.2, particles: 'motes', particleCount: 20, duration: 900, label: 'ensnaring form', sound: 'creak' }], look: { look: 'slowed', name: 'Ensnared', until: 'start_of_caster_turn', effect: 'Speed -10 ft and no reactions.' } },
  { id: 'snarl-of-thorns', name: 'Snarl of Thorns', level: 7, aim: 'point', save: 'str', parts: [{ recipe: 'burst', travel: true, color: NATURE[0], color2: EIDOLON[1], radius: 8, glow: 1.2, particles: 'leaves', particleCount: 100, duration: 1100, label: 'snarl of thorns', sound: 'creak' }], look: { look: 'held', name: 'Snarl of Thorns', onFail: true, rounds: 10, conditions: ['Restrained'], color: NATURE[0] }, aura: { preset: 'spike-growth', on: 'point' } },
  { id: 'binding-gaze', name: 'Binding Gaze', level: 11, aim: 'creature', save: 'wis', parts: [{ recipe: 'beam', color: EIDOLON[0], color2: EIDOLON[1], width: 2, glow: 1.6, particles: 'motes', particleCount: 30, duration: 700, label: 'binding gaze', sound: 'magic-cast' }], look: { look: 'stunned', name: 'Binding Gaze', onFail: true, until: 'end_of_caster_turn', conditions: ['Incapacitated'], color: EIDOLON[0] } },
  { id: 'nothing-escapes', name: 'Nothing Escapes', level: 15, aim: 'creature', save: 'str', pull: 30, parts: [{ recipe: 'bind', chains: true, color: EIDOLON[0], color2: EIDOLON[1], glow: 1.4, particles: 'motes', particleCount: 30, duration: 1300, label: 'nothing escapes', sound: 'shield-block' }] },
  transform('the-worldbinder', 'The Worldbinder', ['#3a2a55', '#9ab8ff'], 'creak', 'Fused: 30-ft domain of chains (difficult terrain, no teleporting out), grapples three at once, crushing prison.', 'aura')
])

const TALON = group('Summoner', 'Bond of the Talon', [
  { id: 'savage-strikes', name: 'Savage Strikes', level: 3, aim: 'creature', parts: [{ recipe: 'martial', form: 'fury', color: EIDOLON[0], color2: EIDOLON[1], label: 'savage strikes', sound: 'growl' }] },
  { id: 'hunting-leap', name: 'Hunting Leap', level: 7, aim: 'point', teleport: { feet: 30, style: 'leap' }, parts: [] },
  { id: 'rending-fangs', name: 'Rending Fangs', aliases: ['Frenzy (Talon)'], level: 11, aim: 'creature', parts: [fx('flurry', EIDOLON, 'rending fangs', { sound: 'growl' })] },
  transform('the-apex-predator', 'The Apex Predator', ['#ff5a7a', '#ffe0e6'], 'growl', 'Fused: +1d12 force per natural weapon hit, crits on 18-20, +30 ft speed, a free attack after each kill.', 'empowered')
])

const WARD = group('Summoner', 'Bond of the Ward', [
  { id: 'mending-aura', name: 'Mending Aura', level: 3, aim: 'self', parts: [self(arc('aegis', EIDOLON, 'mending aura', { variant: 'heart', radius: 10, sound: 'heal-chime' }))] },
  { id: 'soul-tether', name: 'Soul Tether', level: 7, aim: 'creature', parts: [{ recipe: 'chain', color: EIDOLON[0], color2: EIDOLON[1], glow: 1.4, particles: 'motes', particleCount: 30, duration: 900, label: 'soul tether', sound: 'heal-chime' }], look: { look: 'warded', name: 'Soul Tether', rounds: 100, color: EIDOLON[0], effect: 'Resistance to all damage; the eidolon takes the same damage.' } },
  { id: 'aura-of-the-beyond', name: 'Aura of the Beyond', level: 11, aim: 'self', parts: [self(arc('aegis', EIDOLON, 'aura of the beyond', { variant: 'door', radius: 10, sound: 'heal-chime' }))], look: { look: 'aura', name: 'Aura of the Beyond', self: true, rounds: 6000, count: MOTIF.holy, color: EIDOLON[0], effect: 'Allies within 10 ft: the eidolon can add 1d6 to a failed save (its reaction); advantage on death saves.' } },
  transform('the-divine-vessel', 'The Divine Vessel', ['#ffd86a', '#fffbe8'], 'heal-chime', 'Fused: heals chosen creatures within 30 ft each turn, max Bond Dice healing, turns death aside.', 'aura'),
  { id: 'called-back', name: 'Called Back', level: 15, aim: 'creature', parts: [{ recipe: 'pillar', color: EIDOLON[0], color2: EIDOLON[1], radius: 3, glow: 2, particles: 'motes', particleCount: 100, duration: 1200, label: 'called back', sound: 'heal-chime' }, mend(HEAL, 'back from the brink')] }
])

export const ARTIFICE_RIDES_HIT = ['savage-strikes', 'ensnaring-form', 'eidolon-challenge']
export const ARTIFICE_RIDES_MISS: string[] = []

export const ARTIFICE_FEATURES: SpellEntry[] = [
  ...SUMMONER, ...BULWARK, ...COURSER, ...SNARE, ...TALON, ...WARD
]
