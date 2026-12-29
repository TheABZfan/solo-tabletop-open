import type { Bleed } from './bleed'
import type { DrawnMotion, DrawnPicture } from './signatureMoves'
import { z } from 'zod'

/** Spell and attack animations, from recipes with parameters (never code). */

export const RECIPES = ['projectile', 'beam', 'cone', 'burst', 'pillar', 'storm', 'nova', 'chain', 'glyph', 'ward', 'strike', 'bind', 'hit', 'kinetic', 'martial', 'bardic', 'feature', 'arcane'] as const
export type Recipe = (typeof RECIPES)[number]
/** drawn: a picture the GM drew, only in a signature move (signatureMoves.ts). */
export type AnyRecipe = Recipe | 'drawn'
/** Everything resolveEffect needs. */
export type EffectSpec = Omit<EffectParams, 'recipe'> & { recipe: AnyRecipe; drawn?: DrawnPicture }
export const PARTICLES = ['none', 'sparks', 'embers', 'frost', 'smoke', 'motes', 'drops', 'leaves', 'feathers', 'runes'] as const
/** ward: the shape of the shell round the creature. */
export const WARD_SHAPES = ['hex', 'bubble', 'plates', 'eye', 'flames', 'sigil'] as const
export const EASINGS = ['linear', 'ease-in', 'ease-out', 'ease-in-out'] as const
export const HEADS = ['orb', 'arrow', 'shard', 'spear', 'none'] as const
/**
 * kinetic: what the water (or ice, or acid) does. jet: a writhing stream that bursts on the target (a ranged blast);
 * lash: a whip of water from the hand that crashes on a creature beside it (a melee blast); tide: hand-shaped waves
 * rolling out in a cone (Tidal Hands); wall: a wall of water rises between the creature and the blow and breaks
 * (Deflecting Wave); spiral: water spirals up out of the ground round the creature (Channel Elements); collapse: the
 * water round it falls and splashes away (the aura closing); balm: ribbons of seawater wrap a creature and heal;
 * surge: a surge of water shoves a creature (an impulse junction push); splash: a small burst of water (Base Kinesis);
 * snow: snow and sleet fall over an area and frost the ground (Winter's Clutch); rain: heavy rain hammers an area;
 * hurricane: great waves spiral round the creature. Weapon Infusion: infuse: water coils into the hand and takes a
 * weapon's shape (set infusion); blade: a sword of water slashes the creature beside it; maul: a hammer of water smashes
 * down on it; arrow: a bow of water looses an arrow of water; bullet: a sling of water whirls and flings a hard bead;
 * spear: a javelin of water is thrown in an arc and bursts. extract: threads of water are drawn out of a creature
 * and back into the kineticist (Extract Element). snuff: a flame (or a puddle) shrinks and is gone in a curl of
 * smoke or steam (Base Kinesis, suppress).
 * Fire (particles embers) is its own material: every form burns instead of splashing (a fire bolt with a burning
 * tail, a whip of flame, a sword of fire, embers and scorch marks), and spiral with twin mixes flames into the water.
 */
export const KINETIC_FORMS = ['jet', 'lash', 'tide', 'wall', 'spiral', 'collapse', 'balm', 'surge', 'splash', 'snow', 'rain', 'hurricane', 'infuse', 'blade', 'maul', 'arrow', 'bullet', 'spear', 'extract', 'snuff'] as const
/** Weapon Infusion: the weapon shapes a blast can take (melee: blade, maul, whip; ranged: bow, sling, javelin). */
export const INFUSION_SHAPES = ['blade', 'maul', 'whip', 'bow', 'sling', 'javelin'] as const
/**
 * martial: a fighter's moves. reactive: a red flash on the fighter as it seizes an opening (then play the hit);
 * dash: a dust trail along a sprint from `from` to `to` (Sudden Charge); trip: a low sweep at the legs and a thud of
 * dust as it falls; shove: a heavy impact that drives it back; grapple: hands of dust closing round it; demoralize: a
 * roar in rings of red; fury: a burst of red rage rising (Orc Ferocity); swipe: one wide arc through two creatures;
 * block: a shield snaps up and takes the blow. rage: a barbarian's rage boils over (a roar, a red blast, cracks);
 * glare: a hard stare that pins a creature (Intimidating Glare); sneak: a precise strike at a weak spot (Sneak Attack,
 * after the hit); feint: a false lunge that wrongfoots it; dodge: a quick sidestep with a blur of after-images (Nimble
 * Dodge); luck: a lucky coin spins up and glints (Halfling Luck); medicine: bandages wind round a creature, a soft glow;
 * stance: feet set, a ring of arrowheads wheels round it and settles (Mobile Shot Stance). cleave: the axe's
 * critical blow carries on into the creature beside the first (axe critical specialization); defy: a dying fighter's
 * heart thuds back in red pulses and they refuse to go (Defy Death); distract: a feint that keeps its eyes darting
 * (Distracting Feint); pin: an arrow nails it to the ground or the wall behind (bow critical specialization);
 * shadow: she slips into the shadow of a bigger creature and fades into it (Distracting Shadows); twist: the blade
 * twists in the wound and it reels, open (sword critical specialization).
 */
/**
 * bardic: a bard's songs, words and occult tricks. anthem: a ring of song rolls out over an emanation and lights
 * each ally (Courageous Anthem); linger: a stave winds round the singer (Lingering Composition); rally: a rousing
 * call streaks to an ally (Courageous Advance); counter: notes ring an ally and break a wave of sound (Counter
 * Performance); hurl: a loose object is lifted and flung (Telekinetic Projectile); inspire: a ribbon of song streams to an ally and wraps round them (Bardic Inspiration); daze: stars spin round its head;
 * command: shouted arcs and a gold sign slammed down; fear: shadow tendrils close round it; invective: a torrent of
 * curses catches fire on it; laugh: "ha"s bubble up as it shakes; soothe: a lullaby of soft notes and a calm glow;
 * bless: a ring of golden runes spreads to the edge of the emanation; goblin: off-key notes hop at it (Goblin Song);
 * quip: a barbed remark pops on it (Bon Mot); figment: a see-through figure flickers into being; bullhorn: the
 * voice carries in widening rings.
 */
export const MARTIAL_FORMS = ['reactive', 'dash', 'trip', 'shove', 'grapple', 'demoralize', 'fury', 'swipe', 'block', 'rage', 'glare', 'sneak', 'feint', 'dodge', 'luck', 'medicine', 'stance', 'cleave', 'defy', 'distract', 'pin', 'shadow', 'twist'] as const
/** bardic, more: quicken: a racing allegro whirls round an ally in golden speed lines (Haste); slow: heavy, dragging
 * notes sink onto it and a ghostly clock hand crawls round it (Slow). */
export const BARDIC_FORMS = ['anthem', 'linger', 'rally', 'counter', 'hurl', 'daze', 'command', 'fear', 'invective', 'laugh', 'soothe', 'bless', 'goblin', 'quip', 'figment', 'bullhorn', 'quicken', 'slow', 'inspire'] as const
/**
 * feature: 5e class features (dndFeatures.ts), drawn by featureFx.ts. onslaught: brass rings spin up and golden
 * after-images burst out (Action Surge); breath: wind spirals in and a bright breath rises (Second Wind); flurry: a
 * rapid string of blows landing round the target; ripple: a palm strike sends rings of force through it (Stunning
 * Strike, Quivering Palm); catch: a missile is caught out of the air and hurled back (Deflect Attacks);
 * gust: a rush of wind along the way from `from` to `to` (Step of the Wind, Cunning Action); crit: a champion's
 * critical blow, a gold starburst; brutal: a crushing overhead blow that splits the ground (Brutal Strike); poison:
 * venom drips and bubbles on it; blind: grit and smoke flung in its eyes (Obscure); knockout: a dull thud and it
 * reels, dark rings closing; disarm: the weapon spins out of its grip and clatters down; aim: a sight closes on a
 * weak spot (Steady Aim); brand: a glowing sign is stamped on it (Vex); psi: a
 * violet crumple of telekinetic force; lift: unseen force lifts it, its shadow
 * shrinking below; grow: runes rise, the ground cracks and the creature swells; spirit: ghostly
 * warriors wheel round it; chaos: a wild surge of colours and sparks (Wild Magic); roots:
 * spectral roots and branches burst from the ground round it (World Tree); wings: spectral wings unfold; totem: a
 * spirit animal shows round it (variant bear, eagle, wolf, elk, tiger, falcon, lion, ram, owl, panther, salmon);
 * wail: a ghostly wail flies from `from` to `to`.
 */
export const FEATURE_FORMS = ['onslaught', 'breath', 'flurry', 'ripple', 'catch', 'gust', 'crit', 'brutal', 'poison', 'blind', 'knockout', 'disarm', 'aim', 'brand', 'psi', 'lift', 'grow', 'spirit', 'chaos', 'roots', 'wings', 'totem', 'wail'] as const
/** feature totem (and some others): which spirit or kind. */
/** arcane boon: the sign that draws itself over the creature (boonFx.ts). */
export const BOON_SIGNS = ['fist', 'shield', 'heart', 'speech', 'key', 'mask', 'book', 'boot', 'crown', 'quill', 'drop', 'hand', 'star', 'sun', 'cog', 'leaf', 'flame', 'horn', 'feather', 'door', 'coin', 'skull', 'paw', 'mind', 'chevrons', 'moon', 'scales', 'knot'] as const
export type BoonSign = (typeof BOON_SIGNS)[number]
/** arcane wrath: whose Rage it is (rageFx.ts); a wild heart's may also be the bear, eagle or wolf alone. */
export const RAGE_PATHS = ['tree', 'gods', 'storm', 'ancestors', 'fangs', 'wildmagic', 'wilds', 'frenzy'] as const
export const FEATURE_VARIANTS = ['bear', 'eagle', 'wolf', 'elk', 'tiger', 'falcon', 'lion', 'ram', 'owl', 'panther', 'salmon', 'unicorn', 'heal', 'harm', 'archer', 'chalice', 'dragon', ...RAGE_PATHS, ...BOON_SIGNS] as const
/**
 * arcane: the great spells. summon: a summoning circle burns into the floor and a creature (count:
 * several) steps out of the light; portal: a rift yawns open and snaps shut; vines: thorned roots tear up and coil
 * round each creature; tentacles: black tentacles rise from a pool of night and lash out; barrier: a wall heaves up
 * block by block across the line (length, width); sphere: a sphere snaps shut round a creature (radius); charm:
 * ribbons wind into its eyes and a heart (twin: a crown) pulses over it; curse: a black sigil brands itself under it
 * and throbs; drain: life is pulled out of it into the caster (twin: the caster pours life into it); revive: a soul
 * spirals down and its heart starts again; orbit: spirits (head shard: daggers; embers: meteors) wheel round it;
 * cloud: a cloud billows over the area (dark colours swallow light); swarm: a buzzing swarm pours out and falls on
 * those in it (head shard: daggers); quake: the ground splits and rocks heave up; whirl: a vortex spins up and
 * flings out; wave: a wave rolls along the line (length, width) over everyone in it; weapon: a ghostly weapon forms
 * over a creature (twin: it swings down on the target); transform: bands wrap a creature and it changes (twin:
 * shrinks; size 1.4+: grows); scry: a great eye opens over the place and sweeps its sight round; sleep: sleepy sand
 * falls and z's rise; pattern: a cube of shifting rainbow ribbons; smite: the weapon carves a crescent and a sigil
 * slams down on the creature; prism: seven coloured rays fan out in a cone (length; twin: a wall of seven sheets);
 * word: a spoken word flies out, and one great sign stamps itself on the creature (Power Words); cage: bars of force
 * slam down round a square (radius; twin: a labyrinth); clock: a clock face, its hands race and stop dead (twin: they
 * run backward); gravity: everything loose floats up off the ground (radius); dust: a creature crumbles to ash;
 * toll: a ghostly bell tolls over a creature; whip: a thorny vine lashes out and wraps it; boon: a sign of light (variant) draws itself over it and sinks in.
 * Those from turning on are class features with a picture of their own (signatureFx.ts, callingFx.ts);
 * wrath: a barbarian path's own Rage (variant, rageFx.ts);
 * tether: the cord between a Summoner and the Eidolon, or round the Summoner alone (tetherFx.ts).
 * particles is the material (embers fire, frost ice, drops water, leaves plants, smoke
 * stone/fumes, motes light/spirits, sparks lightning, runes magic, feathers wind); miss: resisted.
 */
export const ARCANE_FORMS = ['summon', 'portal', 'vines', 'tentacles', 'barrier', 'sphere', 'charm', 'curse', 'drain', 'revive', 'orbit', 'cloud', 'swarm', 'quake', 'whirl', 'wave', 'weapon', 'transform', 'scry', 'sleep', 'pattern', 'smite', 'prism', 'word', 'cage', 'clock', 'gravity', 'dust', 'toll', 'whip', 'boon', 'turning', 'aegis', 'sense', 'menace', 'unbowed', 'reckless', 'hands', 'meta', 'dawn', 'dusk', 'outpour', 'fate', 'double', 'beast', 'stars', 'wrath', 'tether'] as const
/** arcane forms played on their user that look out at the creatures they reach (the turned dead, the shielded friends). */
export const ARCANE_OUTWARD_FORMS: readonly string[] = ['turning', 'aegis', 'sense', 'menace', 'reckless', 'dawn', 'dusk']
/** arcane forms that cover an area round `to` (radius). */
export const ARCANE_AREA_FORMS: readonly string[] = ['vines', 'tentacles', 'cloud', 'swarm', 'quake', 'whirl', 'sleep', 'pattern', 'orbit', 'sphere', 'cage', 'gravity']
/** hit: what kind of weapon blow it is. */
export const DAMAGE_KINDS = ['slashing', 'piercing', 'bludgeoning'] as const
export const POWERS = ['normal', 'big', 'epic'] as const
/** How much bigger and louder each power level plays. */
export const POWER_SCALE: Record<(typeof POWERS)[number], number> = { normal: 1, big: 1.6, epic: 2.4 }

const Color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a colour like "#ff7a1a".')

/** The knobs. Distances are in feet, like spell descriptions. */
export const EffectParamsSchema = z.object({
  recipe: z
    .enum(RECIPES)
    .optional()
    .describe(
      'projectile, beam, cone, burst, pillar (a column slams down), storm (many strikes over an area), nova (a blast outward from the caster), chain (a bolt jumping target to target), ' +
        'glyph (a rune circle that turns and flares on a creature or square), ward (a shell forms round a creature: hex, bubble, plates or eye), ' +
        'strike (a lit weapon arc from the caster across the target, then a flash), bind (bands or chains close round the target) or ' +
        'hit (a mundane weapon blow on the target by damage: slashing, piercing or bludgeoning), kinetic (water or fire shaped by ' +
        'elemental magic: give form), martial (a fighter\'s move: give form), bardic (a bard\'s song or words: give form), ' +
        'feature (a 5e class feature: give form) or ' +
        'arcane (a great spell: summon, portal, vines, tentacles, barrier, sphere, charm, curse, drain, revive, orbit, cloud, swarm, quake, whirl, wave, weapon, transform, scry, sleep, pattern, smite, prism, word, cage, clock, gravity, dust: give form)'
    ),
  power: z.enum(POWERS).optional().describe('normal, big or epic: wind-up glow, screen flash, stronger shake, shockwave and a scorch mark that fades. Use big/epic for big spells, not cantrips'),
  color: Color.optional().describe('Main colour'),
  color2: Color.optional().describe('Second colour (core, sparks)'),
  size: z.number().min(0.2).max(5).optional().describe('Scale of the shot, particles and glow (default 1)'),
  duration: z.number().int().min(150).max(6000).optional().describe('Milliseconds at normal speed'),
  particles: z.enum(PARTICLES).optional(),
  particleCount: z.number().int().min(0).max(300).optional(),
  easing: z.enum(EASINGS).optional(),
  glow: z.number().min(0).max(2).optional().describe('0 = none, 1 = normal, 2 = strong'),
  shake: z.number().min(0).max(1).optional().describe('Map shake on impact, 0 to 1'),
  head: z.enum(HEADS).optional().describe('projectile: orb, arrow, shard, spear (a thrown javelin or spear) or none'),
  count: z.number().int().min(1).max(10).optional().describe('projectile: several shots, e.g. 3 darts'),
  arc: z.number().min(0).max(3).optional().describe('projectile: how high it arcs, in squares'),
  trail: z.boolean().optional().describe('projectile: leave a trail'),
  impact: z.boolean().optional().describe('projectile/beam: flash where it hits (default true)'),
  width: z.number().min(1).max(100).optional().describe('beam: width in feet (5 for a 5-ft line)'),
  wobble: z.number().min(0).max(1).optional().describe('beam: crackle, 0 to 1'),
  length: z.number().min(5).max(500).optional().describe('cone or beam: length in feet (beam default: to the target)'),
  radius: z.number().min(1).max(500).optional().describe('burst: radius in feet'),
  ring: z.boolean().optional().describe('burst: an expanding ring only, no filled bloom'),
  rise: z.boolean().optional().describe('burst: particles drift upward (healing, a mark)'),
  strikes: z.number().int().min(1).max(40).optional().describe('storm: how many strikes (default 8)'),
  scorch: z.boolean().optional().describe('Leave a scorch, frost or blight mark that fades over a few seconds (default on for big and epic)'),
  shape: z.enum(WARD_SHAPES).optional().describe('ward: hex (a shield of force), bubble, plates (armour of force), eye, flames (a cloak of fire spiralling up) or sigil (a holy sign settling on the head)'),
  miss: z.boolean().optional().describe('projectile, beam, strike: it misses (flies past or glances off). The app sets this from the attack roll. bind: the bonds break (a save)'),
  charge: z.boolean().optional().describe('beam: charges up at the caster for a moment, then fires like a laser'),
  chains: z.boolean().optional().describe('bind: chain links that whip round the target instead of bands of light'),
  rift: z.boolean().optional().describe('glyph: a swirling rift opens, drags inward and collapses (Banishment). With miss: it sputters shut'),
  damage: z.enum(DAMAGE_KINDS).optional().describe('hit: slashing (a white arc swung across the target), piercing (a thrust that punches in) or bludgeoning (a heavy blow that cracks the ground)'),
  crit: z.boolean().optional().describe('hit, kinetic, martial, bardic: a critical hit, bigger (slashing and piercing spill what it bleeds, bludgeoning quakes the map). Set it only when the attack roll was a critical hit'),
  form: z.enum([...KINETIC_FORMS, ...MARTIAL_FORMS, ...BARDIC_FORMS, ...FEATURE_FORMS, ...ARCANE_FORMS]).optional().describe('arcane: summon, portal, vines, tentacles, barrier, sphere, charm, curse, drain, revive, orbit, cloud, swarm, quake, whirl, wave, weapon, transform, scry, sleep, pattern, smite, prism (a cone of 7 coloured rays, length), word (a spoken word stamps itself on it), cage, clock (time stops), gravity (all floats up), dust (it crumbles to ash), toll (a ghostly bell), whip (a thorny vine lashes out), boon (a sign of light, variant, sinks into a creature: strength, speech, luck) (particles is the material; radius the area). feature: onslaught, breath, flurry, ripple, catch, gust, crit, brutal, poison, blind, knockout, disarm, aim, brand, psi, lift, grow, spirit, chaos, roots, wings, totem, wail. kinetic: jet, lash, tide, wall, spiral, collapse, balm, surge, splash, snow, rain, hurricane, infuse, blade, maul, arrow, bullet, spear, extract, snuff (particles embers: fire). martial: reactive, dash, trip, shove, grapple, demoralize, fury, swipe, block, rage, glare, sneak, feint, dodge, luck, medicine, stance, cleave, defy, distract, pin, shadow, twist. bardic: anthem, linger, rally, counter, hurl, daze, command, fear, invective, laugh, soothe, bless, goblin, quip, figment, bullhorn, quicken, slow, inspire (anthem and bless: radius is the emanation)'),
  infusion: z.enum(INFUSION_SHAPES).optional().describe('kinetic infuse: the weapon shape the water takes (blade, maul, whip, bow, sling, javelin)'),
  twin: z.boolean().optional().describe('arcane charm: a crown of command instead of a heart; drain: the caster gives life instead of taking it; weapon: it swings down on the target; transform: it shrinks; prism: a wall across the way (length); cage: a labyrinth; clock: it runs backward. kinetic tide: two 15-ft hands side by side instead of one cone; kinetic spiral: flames mixed in with the water (a water and fire aura)'),
  gather: z.boolean().optional().describe('kinetic: water gathers into the hand first (a 2-action blast), and it lands harder'),
  variant: z.enum(FEATURE_VARIANTS).optional().describe('feature totem: the spirit animal (bear, eagle, wolf, elk, tiger, falcon, lion, ram, owl, panther, salmon, unicorn); feature ripple: heal or harm; arcane boon: its sign, ' + BOON_SIGNS.join(', '))
})
export type EffectParams = z.infer<typeof EffectParamsSchema>

/** A saved recipe (effects/<name>.json). */
export const SavedEffectSchema = EffectParamsSchema.extend({
  schemaVersion: z.literal(1),
  name: z.string().min(1).max(60),
  label: z.string().max(40).optional().describe('What it is called in the log, e.g. "fire bolt"')
})

export interface Preset extends EffectParams {
  recipe: Recipe
  label: string
  /** burst: a glowing seed flies from the caster first. */
  travel?: boolean
}

export const PRESETS: Record<string, Preset> = {
  arrow: { recipe: 'projectile', label: 'arrow', head: 'arrow', color: '#d8c49a', color2: '#f4ead2', size: 0.8, trail: true, glow: 0, particles: 'none', impact: true },
  bolt: { recipe: 'projectile', label: 'crossbow bolt', head: 'arrow', color: '#9a8b78', color2: '#e0d6c4', size: 0.7, trail: true, glow: 0, particles: 'none' },
  stone: { recipe: 'projectile', label: 'sling stone', head: 'orb', color: '#8b8478', color2: '#bdb5a7', size: 0.45, arc: 0.4, glow: 0, particles: 'none' },
  'bolt-fire': { recipe: 'projectile', label: 'fire bolt', head: 'orb', color: '#ff7a1a', color2: '#ffd24a', size: 1, trail: true, glow: 1.2, particles: 'embers', particleCount: 40 },
  'bolt-frost': { recipe: 'projectile', label: 'frost shard', head: 'shard', color: '#8fd8ff', color2: '#effcff', size: 1, trail: true, glow: 1, particles: 'frost', particleCount: 30 },
  'bolt-acid': { recipe: 'projectile', label: 'acid splash', head: 'orb', color: '#9bd13a', color2: '#e5ff8a', size: 0.9, arc: 0.5, glow: 0.8, particles: 'drops', particleCount: 30 },
  darts: { recipe: 'projectile', label: 'glowing darts', head: 'orb', color: '#b58cff', color2: '#efe2ff', size: 0.6, count: 3, arc: 0.8, trail: true, glow: 1.3, particles: 'motes', particleCount: 18 },
  'ray-lightning': { recipe: 'beam', label: 'lightning', color: '#9fd4ff', color2: '#ffffff', width: 5, wobble: 0.85, glow: 1.6, particles: 'sparks', particleCount: 50, shake: 0.35, duration: 900 },
  'ray-frost': { recipe: 'beam', label: 'freezing ray', color: '#9be3ff', color2: '#ffffff', width: 3, wobble: 0.1, glow: 1.2, particles: 'frost', particleCount: 40, duration: 900 },
  'ray-radiant': { recipe: 'beam', label: 'radiant beam', color: '#ffe58a', color2: '#ffffff', width: 3, wobble: 0.05, glow: 1.6, particles: 'motes', particleCount: 30, duration: 900 },
  'cone-fire': { recipe: 'cone', label: 'cone of flame', color: '#ff6a00', color2: '#ffd24a', length: 15, glow: 1.2, particles: 'embers', particleCount: 90, duration: 1100 },
  'cone-frost': { recipe: 'cone', label: 'cone of frost', color: '#9be3ff', color2: '#ffffff', length: 15, glow: 1, particles: 'frost', particleCount: 90, duration: 1100 },
  'cone-poison': { recipe: 'cone', label: 'poison spray', color: '#7bbf3a', color2: '#d6f59a', length: 15, glow: 0.5, particles: 'smoke', particleCount: 60, duration: 1200 },
  'burst-fire': { recipe: 'burst', label: 'fire burst', color: '#ff5a00', color2: '#ffd24a', radius: 20, glow: 1.5, particles: 'embers', particleCount: 140, shake: 0.6, duration: 1300 },
  'burst-thunder': { recipe: 'burst', label: 'thunderclap', color: '#b9c6ff', color2: '#ffffff', radius: 15, ring: true, glow: 0.8, particles: 'smoke', particleCount: 40, shake: 0.8, duration: 900 },
  'burst-holy': { recipe: 'burst', label: 'holy light', color: '#fff3b0', color2: '#ffffff', radius: 10, glow: 1.6, particles: 'motes', particleCount: 60, duration: 1200 },
  'burst-shadow': { recipe: 'burst', label: 'shadow burst', color: '#5b3a8c', color2: '#1a0f2b', radius: 10, glow: 0.6, particles: 'smoke', particleCount: 70, duration: 1200 },
  'healing-glow': { recipe: 'burst', label: 'healing glow', color: '#7ee0a1', color2: '#e8fff0', radius: 3, glow: 1.2, particles: 'motes', particleCount: 30, rise: true, duration: 1200 },
  mark: { recipe: 'burst', label: 'mark', color: '#6fdc6f', color2: '#d9ffd0', radius: 3, ring: true, glow: 1, particles: 'leaves', particleCount: 16, rise: true, duration: 1000 },
  'poison-cloud': { recipe: 'burst', label: 'poison cloud', color: '#7bbf3a', color2: '#c4e37a', radius: 20, glow: 0.3, particles: 'smoke', particleCount: 120, duration: 1900 },
  // Weapon hits by damage type (miss and crit come from the attack roll).
  slash: { recipe: 'hit', label: 'slash', damage: 'slashing', color: '#f4f1e8', color2: '#ffffff', glow: 0.6, particles: 'sparks', particleCount: 10 },
  pierce: { recipe: 'hit', label: 'thrust', damage: 'piercing', color: '#f4f1e8', color2: '#ffffff', glow: 0.6, particles: 'sparks', particleCount: 10 },
  bludgeon: { recipe: 'hit', label: 'blow', damage: 'bludgeoning', color: '#f4f1e8', color2: '#ffe9b8', glow: 0.6, particles: 'sparks', particleCount: 10 },
  javelin: { recipe: 'projectile', label: 'javelin', head: 'spear', color: '#a88a62', color2: '#e8e2d4', size: 1, arc: 0.5, trail: false, glow: 0, particles: 'none', impact: true },
  'water-blast': { recipe: 'kinetic', form: 'jet', label: 'blast of water', color: '#2f8fd8', color2: '#d8f3ff', particles: 'drops', particleCount: 60, glow: 0.9 },
  'water-lash': { recipe: 'kinetic', form: 'lash', label: 'lash of water', color: '#2f8fd8', color2: '#d8f3ff', particles: 'drops', particleCount: 50, glow: 0.9 },
  bite: { recipe: 'burst', label: 'bite', color: '#d14a4a', color2: '#ffb0a0', radius: 2.5, ring: true, glow: 0.4, particles: 'drops', particleCount: 12, duration: 450 },
  // Big spells: bigger, louder, with a wind-up, a flash and a mark left behind.
  fireball: { recipe: 'burst', label: 'fireball', power: 'big', travel: true, color: '#ff5a00', color2: '#ffd24a', radius: 20, glow: 2, particles: 'embers', particleCount: 260, shake: 0.9, duration: 1700 },
  'meteor-swarm': { recipe: 'storm', label: 'meteor swarm', power: 'epic', color: '#ff4a10', color2: '#ffe08a', radius: 40, strikes: 4, glow: 2, particles: 'embers', particleCount: 300, shake: 1, duration: 3200 },
  'flame-strike': { recipe: 'pillar', label: 'flame strike', power: 'big', color: '#ff6a1a', color2: '#fff0b0', radius: 10, glow: 2, particles: 'embers', particleCount: 160, shake: 0.7, duration: 1500 },
  sunbeam: { recipe: 'beam', label: 'sunbeam', power: 'big', color: '#ffe27a', color2: '#ffffff', width: 5, length: 60, wobble: 0.05, glow: 2, particles: 'motes', particleCount: 120, shake: 0.4, duration: 1400 },
  'lightning-bolt': { recipe: 'beam', label: 'lightning bolt', power: 'big', color: '#8fc8ff', color2: '#ffffff', width: 5, length: 100, wobble: 1, glow: 2, particles: 'sparks', particleCount: 160, shake: 0.8, duration: 1100 },
  'chain-lightning': { recipe: 'chain', label: 'chain lightning', power: 'big', color: '#8fc8ff', color2: '#ffffff', width: 3, wobble: 1, glow: 2, particles: 'sparks', particleCount: 120, shake: 0.7, duration: 1300 },
  'ice-storm': { recipe: 'storm', label: 'ice storm', power: 'big', color: '#8fd8ff', color2: '#ffffff', radius: 20, strikes: 14, glow: 1.2, particles: 'frost', particleCount: 200, shake: 0.6, duration: 2200 },
  'call-lightning': { recipe: 'pillar', label: 'lightning from the storm', power: 'big', color: '#9fd0ff', color2: '#ffffff', radius: 5, glow: 2, particles: 'sparks', particleCount: 120, shake: 0.7, duration: 1000 },
  'cone-of-cold': { recipe: 'cone', label: 'cone of cold', power: 'big', color: '#9be3ff', color2: '#ffffff', length: 60, glow: 1.6, particles: 'frost', particleCount: 260, shake: 0.5, duration: 1500 },
  'dragon-fire': { recipe: 'cone', label: 'dragon fire', power: 'epic', color: '#ff4a00', color2: '#ffe08a', length: 60, glow: 2, particles: 'embers', particleCount: 300, shake: 0.9, duration: 1800 },
  thunderwave: { recipe: 'nova', label: 'thunderwave', power: 'big', color: '#b9c6ff', color2: '#ffffff', radius: 15, ring: true, glow: 1, particles: 'smoke', particleCount: 80, shake: 1, duration: 1000 },
  'ruinous-wave': { recipe: 'nova', label: 'ruinous wave', power: 'epic', color: '#ffe27a', color2: '#ffffff', radius: 30, glow: 2, particles: 'motes', particleCount: 220, shake: 1, duration: 1600 },
  shatter: { recipe: 'burst', label: 'shatter', power: 'big', color: '#c9d2ff', color2: '#ffffff', radius: 10, ring: true, glow: 1.2, particles: 'sparks', particleCount: 140, shake: 0.9, duration: 1100 },
  disintegrate: { recipe: 'beam', label: 'disintegrate', power: 'big', color: '#7dff6a', color2: '#f0fff0', width: 2, wobble: 0.15, glow: 2, particles: 'sparks', particleCount: 100, shake: 0.6, duration: 1200 },
  'eldritch-blast': { recipe: 'projectile', label: 'eldritch blast', head: 'orb', color: '#b04aff', color2: '#ffd8ff', size: 1.2, trail: true, glow: 1.8, particles: 'motes', particleCount: 50, shake: 0.25 },
  'scorching-ray': { recipe: 'projectile', label: 'scorching rays', head: 'orb', count: 3, arc: 0.6, color: '#ff6a1a', color2: '#ffe08a', size: 0.8, trail: true, glow: 1.6, particles: 'embers', particleCount: 60, shake: 0.2 },
  blight: { recipe: 'burst', label: 'blight', power: 'big', color: '#4a3a1a', color2: '#9bd13a', radius: 3, glow: 0.6, particles: 'leaves', particleCount: 60, duration: 1400 },
  'circle-of-death': { recipe: 'burst', label: 'circle of death', power: 'epic', travel: true, color: '#3a1a5a', color2: '#c06aff', radius: 60, ring: true, glow: 1.4, particles: 'smoke', particleCount: 220, shake: 0.8, duration: 2000 },
  sunburst: { recipe: 'nova', label: 'sunburst', power: 'epic', color: '#ffe27a', color2: '#ffffff', radius: 60, glow: 2, particles: 'motes', particleCount: 260, shake: 0.7, duration: 1700 }
}

/** Everything filled in, distances in squares, ready to draw. */
export interface ResolvedEffect {
  recipe: AnyRecipe
  /** Points in squares (A1's top-left corner is 0, 0). */
  from: { x: number; y: number }
  to: { x: number; y: number }
  color: string
  color2: string
  size: number
  /** ms at normal speed. */
  duration: number
  particles: (typeof PARTICLES)[number]
  particleCount: number
  easing: (typeof EASINGS)[number]
  glow: number
  shake: number
  head: (typeof HEADS)[number]
  count: number
  arc: number
  trail: boolean
  impact: boolean
  /** beam width, cone/beam length, burst radius: squares. */
  width: number
  wobble: number
  length: number
  radius: number
  ring: boolean
  rise: boolean
  /** drawn: the GM's picture and how it moves; wide: it was given a radius, so it catches everyone inside. */
  drawn?: DrawnPicture
  wide?: boolean
  /** burst: a mote flies from `from` to `to` first. */
  travel?: boolean
  /** Squares to shade briefly ("C4"...), when the GM asked to show the area. */
  area?: string[]
  /** What walls leave of an area effect: the picture is drawn only inside these outlines (squares). */
  clip?: { x: number; y: number }[][]
  /** 1 normal, 1.6 big, 2.4 epic. */
  power: number
  /** storm: strikes; chain: hops after the first target. */
  strikes: number
  scorch: boolean
  /** chain: every target after the first (squares); storm: given strike centres; strike: a leap to these. */
  points?: { x: number; y: number }[]
  /** ward: the shell's shape. */
  shape?: (typeof WARD_SHAPES)[number]
  /** projectile, beam, strike: it missed (`to` is where it ends up). bind: the bonds break. */
  miss?: boolean
  /** beam: a charge-up, then a laser shot. */
  charge?: boolean
  /** bind: chains instead of bands. */
  chains?: boolean
  /** glyph: a swirling rift instead of a rune circle. */
  rift?: boolean
  /** hit: the kind of blow. */
  damage?: (typeof DAMAGE_KINDS)[number]
  /** hit, kinetic, martial: a critical hit. */
  crit?: boolean
  /** hit, martial: what the struck creature bleeds (left out: red blood). */
  bleeds?: Bleed
  /** kinetic and martial: what it does. */
  form?: (typeof KINETIC_FORMS)[number] | (typeof MARTIAL_FORMS)[number] | (typeof BARDIC_FORMS)[number] | (typeof FEATURE_FORMS)[number] | (typeof ARCANE_FORMS)[number]
  /** feature: which spirit or kind (totem). */
  variant?: (typeof FEATURE_VARIANTS)[number]
  /** kinetic tide: two hands. */
  twin?: boolean
  /** kinetic: gathers first (2 actions). */
  gather?: boolean
  /** kinetic infuse: the weapon shape. */
  infusion?: (typeof INFUSION_SHAPES)[number]
}

/** kinetic and martial: how long each form takes at normal speed. */
export function formMs(form: string | undefined, o: { crit?: boolean; gather?: boolean } = {}): number {
  const BASE: Record<string, number> = {
    jet: 1100, lash: 1250, tide: 1700, wall: 1300, spiral: 1700, collapse: 900, balm: 1600, surge: 800, splash: 900, snow: 2200, rain: 2200, hurricane: 2400,
    infuse: 1500, blade: 1100, maul: 1350, arrow: 1250, bullet: 1150, spear: 1400,
    reactive: 650, dash: 900, trip: 1100, shove: 1000, grapple: 1200, demoralize: 1200, fury: 1500, swipe: 1100, block: 800,
    rage: 2300, glare: 1400, sneak: 900, feint: 1100, dodge: 900, luck: 1500, medicine: 1900, stance: 1400, extract: 1700, snuff: 1300,
    cleave: 1000, defy: 2000, distract: 1500, pin: 1300, shadow: 1500, twist: 1000,
    anthem: 2300, linger: 1600, rally: 1300, counter: 1700, hurl: 1700, inspire: 2100, daze: 1500, command: 1400, fear: 2000, invective: 2000, laugh: 2000, soothe: 2000, bless: 1700, goblin: 1700, quip: 1100, figment: 1800, bullhorn: 900,
    quicken: 1800, slow: 2000,
    onslaught: 1700, breath: 1700, flurry: 1400, ripple: 1400, catch: 1500, gust: 900, crit: 1200, brutal: 1300, poison: 1500, blind: 1300, knockout: 1500, disarm: 1400,
    aim: 1100, brand: 1300, psi: 1200, lift: 1600, grow: 2000, spirit: 2000, chaos: 1800, roots: 1800, wings: 1800, totem: 2100, wail: 1300,
    summon: 2800, portal: 2400, vines: 2500, tentacles: 2600, barrier: 2300, sphere: 1900, charm: 2100, curse: 2300, drain: 2300, revive: 3000, orbit: 2400,
    cloud: 2600, swarm: 2600, quake: 2300, whirl: 2700, wave: 2000, weapon: 2000, transform: 2300, scry: 2400, sleep: 2300, pattern: 2500, smite: 1900, prism: 1900, word: 1900, cage: 2300, clock: 2800, gravity: 2600, dust: 2000, toll: 1700, whip: 1300, boon: 1700, turning: 2300, aegis: 2100, sense: 2500, menace: 2200, unbowed: 1700, reckless: 1300, hands: 1900, meta: 1500,
    dawn: 2400, dusk: 2500, outpour: 2200, fate: 2200, double: 1900, beast: 2300, stars: 2700, wrath: 2900, tether: 2600
  }
  const base = BASE[form ?? ''] ?? 1000
  return Math.round(base * (o.crit ? 1.35 : 1) + (o.gather ? 650 : 0))
}

/** hit: how long each kind of blow takes at normal speed (a crit plays longer). */
export function hitMs(damage: string | undefined, crit: boolean | undefined): number {
  const base = damage === 'piercing' ? 750 : damage === 'bludgeoning' ? 1050 : 900
  return Math.round(base * (crit ? 1.45 : 1))
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(b.x - a.x, b.y - a.y)

/** drawn: how long each motion takes at normal speed. */
const DRAWN_MS: Record<DrawnMotion, number> = { fly: 700, rush: 1100, drop: 1500, rise: 1900, sweep: 950, close: 1200, bloom: 1500, ripple: 1300, stamp: 2100, circle: 2400, reach: 1100 }

export function resolveEffect(p: EffectSpec, from: { x: number; y: number }, to: { x: number; y: number }, feetPerSquare = 5): ResolvedEffect {
  const sq = (ft: number): number => ft / (feetPerSquare || 5)
  const d = dist(from, to)
  const recipe = p.recipe
  const BASE: Record<AnyRecipe, number> = { projectile: Math.round(250 + Math.min(d, 30) * 55), beam: 800, cone: 1000, burst: 1000, pillar: 1400, storm: 2200, nova: 1300, chain: 1200, glyph: 1300, ward: 1000, strike: 650, bind: 1200, hit: hitMs(p.damage, p.crit && !p.miss), kinetic: formMs(p.form, { crit: p.crit && !p.miss, gather: p.gather }), martial: formMs(p.form, { crit: p.crit && !p.miss }), bardic: formMs(p.form ?? 'anthem', { crit: p.crit && !p.miss }), feature: formMs(p.form ?? 'onslaught', { crit: p.crit && !p.miss }), arcane: formMs(p.form ?? 'summon'), drawn: DRAWN_MS[p.drawn?.motion ?? 'bloom'] + (p.drawn?.motion === 'fly' ? Math.min(d, 20) * 40 : 0) }
  const baseDuration = BASE[recipe]
  const power = POWER_SCALE[p.power ?? 'normal']
  return {
    recipe,
    from,
    to,
    color: p.color ?? '#ffb347',
    color2: p.color2 ?? '#fff2c4',
    size: p.size ?? 1,
    duration: p.duration ?? baseDuration,
    particles: p.particles ?? 'sparks',
    particleCount: p.particleCount ?? (recipe === 'projectile' ? 20 : 60),
    easing: p.easing ?? (recipe === 'projectile' ? 'ease-in' : 'ease-out'),
    glow: p.glow ?? 1,
    shake: p.shake ?? 0,
    head: p.head ?? 'orb',
    count: p.count ?? 1,
    arc: p.arc ?? 0,
    trail: p.trail ?? true,
    impact: p.impact ?? true,
    width: sq(p.width ?? 5),
    wobble: p.wobble ?? 0.2,
    length: p.length !== undefined ? sq(p.length) : recipe === 'cone' ? sq(15) : d,
    radius: sq(p.radius ?? 10),
    ring: p.ring ?? false,
    rise: p.rise ?? false,
    power,
    strikes: p.strikes ?? (recipe === 'storm' ? 8 : 1),
    scorch: p.scorch ?? power > 1,
    ...(recipe === 'ward' ? { shape: p.shape ?? 'bubble' } : {}),
    ...(p.drawn ? { drawn: p.drawn, ...(p.radius ? { wide: true } : {}) } : {}),
    ...(p.miss ? { miss: true } : {}),
    ...(p.charge ? { charge: true } : {}),
    ...(p.chains ? { chains: true } : {}),
    ...(p.rift ? { rift: true } : {}),
    ...(recipe === 'hit' ? { damage: p.damage ?? 'slashing', ...(p.crit && !p.miss ? { crit: true } : {}) } : {}),
    ...(recipe === 'kinetic' || recipe === 'martial' || recipe === 'bardic' || recipe === 'feature' || recipe === 'arcane'
      ? {
          form: p.form ?? (recipe === 'kinetic' ? 'jet' : recipe === 'bardic' ? 'anthem' : recipe === 'feature' ? 'onslaught' : recipe === 'arcane' ? 'summon' : 'reactive'),
          ...(p.variant ? { variant: p.variant } : {}),
          ...(p.crit && !p.miss ? { crit: true } : {}),
          ...(p.twin ? { twin: true } : {}),
          ...(p.gather ? { gather: true } : {}),
          ...(p.infusion ? { infusion: p.infusion } : {})
        }
      : {})
  }
}

/** strike: how long each leap to the next creature takes, in ms. */
export const STRIKE_HOP_MS = 1700

/** How long an effect cue takes at normal speed (the stage's time limit is based on this). */
export function effectDuration(e: ResolvedEffect): number {
  const travel = e.travel ? Math.round(250 + Math.min(30, Math.hypot(e.to.x - e.from.x, e.to.y - e.from.y)) * 45) : 0
  const extra = travel + (e.recipe === 'projectile' ? (e.count - 1) * 140 + (e.impact ? 350 : 0) : e.impact && e.recipe === 'beam' ? 200 : 0)
  const hops = e.recipe === 'chain' ? (e.points?.length ?? 0) * 260 : e.recipe === 'strike' ? (e.points?.length ?? 0) * STRIKE_HOP_MS : 0
  return e.duration + extra + windupMs(e) + hops
}

/** The end of an effect, when it only fades: the next part of the same spell may start then (ms at normal speed). */
export function tailMs(e: ResolvedEffect): number {
  // A shot that lands: whatever follows starts as it hits, not after its little ring has gone.
  if (e.recipe === 'projectile') return e.impact ? 330 : 60
  return Math.round(Math.min(450, e.duration * 0.3))
}

/** Big and epic spells gather on the caster for a moment first. */
export function windupMs(e: Pick<ResolvedEffect, 'power'>): number {
  return e.power > 1 ? Math.round(250 + 250 * (e.power - 1)) : 0
}

/**
 * Squares inside a cone, line (beam) or burst. A square counts when its centre is inside the area.
 * Cones and lines start at the edge of the caster's space (`startOffset` squares from `from`).
 */
export function effectSquares(e: ResolvedEffect, grid: { cols: number; rows: number }, startOffset = 0.5): { col: number; row: number }[] {
  const out: { col: number; row: number }[] = []
  const push = (c: number, r: number): void => {
    if (c >= 0 && r >= 0 && c < grid.cols && r < grid.rows) out.push({ col: c, row: r })
  }
  const round = (at: { x: number; y: number }, R: number): void => {
    for (let r = Math.floor(at.y - R - 1); r <= Math.ceil(at.y + R); r++)
      for (let c = Math.floor(at.x - R - 1); c <= Math.ceil(at.x + R); c++) if (Math.hypot(c + 0.5 - at.x, r + 0.5 - at.y) <= R + 1e-6) push(c, r)
  }
  if (e.recipe === 'burst' || e.recipe === 'pillar' || e.wide) {
    round(e.to, e.radius)
    return out
  }
  if (e.recipe === 'nova') {
    round(e.from, e.radius)
    return out
  }
  if (e.recipe === 'kinetic' || e.recipe === 'martial' || e.recipe === 'bardic' || e.recipe === 'feature' || e.recipe === 'arcane') return formSquares(e, grid, startOffset, push, round)
  if (e.recipe === 'storm') {
    const centres = e.points?.length ? e.points : [e.to]
    for (const c of centres) round(c, e.radius)
    const seen = new Set<string>()
    return out.filter((c) => !seen.has(`${c.col},${c.row}`) && !!seen.add(`${c.col},${c.row}`))
  }
  if (e.recipe === 'chain') {
    for (const p of [e.to, ...(e.points ?? [])]) push(Math.floor(p.x), Math.floor(p.y))
    return out
  }
  if (e.recipe === 'drawn' || e.recipe === 'projectile' || e.recipe === 'glyph' || e.recipe === 'ward' || e.recipe === 'bind') {
    if (e.miss) return out
    push(Math.floor(e.to.x), Math.floor(e.to.y))
    return out
  }
  if (e.recipe === 'strike' || e.recipe === 'hit') {
    if (e.miss) return out
    for (const p of [e.to, ...(e.points ?? [])]) push(Math.floor(p.x), Math.floor(p.y))
    return out
  }
  const d = dist(e.from, e.to)
  if (d < 1e-6) return out
  const ux = (e.to.x - e.from.x) / d
  const uy = (e.to.y - e.from.y) / d
  const ox = e.from.x + ux * startOffset
  const oy = e.from.y + uy * startOffset
  const L = e.length
  const bound = L + 2
  for (let r = Math.floor(oy - bound); r <= Math.ceil(oy + bound); r++)
    for (let c = Math.floor(ox - bound); c <= Math.ceil(ox + bound); c++) {
      const px = c + 0.5 - ox
      const py = r + 0.5 - oy
      const along = px * ux + py * uy
      const across = Math.abs(-px * uy + py * ux)
      if (along <= 1e-6 || along > L + 1e-6) continue
      if (e.recipe === 'cone' ? across <= along / 2 + 1e-6 : across <= e.width / 2 + 1e-6) push(c, r)
    }
  return out
}

/** The squares a kinetic or martial form covers. */
function formSquares(
  e: ResolvedEffect,
  grid: { cols: number; rows: number },
  startOffset: number,
  push: (c: number, r: number) => void,
  round: (at: { x: number; y: number }, R: number) => void
): { col: number; row: number }[] {
  const out: { col: number; row: number }[] = []
  const add = (c: number, r: number): void => {
    if (c >= 0 && r >= 0 && c < grid.cols && r < grid.rows && !out.some((o) => o.col === c && o.row === r)) out.push({ col: c, row: r })
  }
  void push
  void round
  const f = e.form
  if (e.recipe === 'arcane') {
    if (e.miss && f !== 'prism' && f !== 'cloud' && f !== 'barrier' && f !== 'quake' && f !== 'whirl' && f !== 'wave') return out
    if (f && ARCANE_AREA_FORMS.includes(f)) {
      for (const c of effectSquares({ ...e, recipe: 'burst' }, grid, startOffset)) add(c.col, c.row)
      return out
    }
    if (f === 'wave') {
      for (const c of effectSquares({ ...e, recipe: 'beam', length: e.length || Math.hypot(e.to.x - e.from.x, e.to.y - e.from.y) }, grid, startOffset)) add(c.col, c.row)
      return out
    }
    if (f === 'prism' && !e.twin) {
      for (const c of effectSquares({ ...e, recipe: 'cone' }, grid, startOffset)) add(c.col, c.row)
      return out
    }
    if (f === 'barrier' || f === 'summon' || f === 'portal' || f === 'scry' || f === 'prism' || f === 'clock') return out
    for (const p of [e.to, ...(e.points ?? [])]) add(Math.floor(p.x), Math.floor(p.y))
    return out
  }
  if (f === 'tide') {
    // One cone, or two narrower hands side by side that don't overlap.
    const base = Math.atan2(e.to.y - e.from.y, e.to.x - e.from.x)
    const cones = e.twin ? [base - 0.5, base + 0.5] : [base]
    for (const a of cones) {
      const fake: ResolvedEffect = { ...e, recipe: 'cone', to: { x: e.from.x + Math.cos(a), y: e.from.y + Math.sin(a) } }
      for (const c of effectSquares(fake, grid, startOffset)) add(c.col, c.row)
    }
    return out
  }
  if (f === 'snow' || f === 'rain') {
    for (const c of effectSquares({ ...e, recipe: 'burst' }, grid, startOffset)) add(c.col, c.row)
    return out
  }
  if (f === 'hurricane') {
    for (const c of effectSquares({ ...e, recipe: 'nova' }, grid, startOffset)) add(c.col, c.row)
    return out
  }
  if (f === 'anthem' || f === 'bless') {
    for (const c of effectSquares({ ...e, recipe: 'nova' }, grid, startOffset)) add(c.col, c.row)
    return out
  }
  if (f === 'goblin') {
    if (e.miss) return out
    for (const p of [e.to, ...(e.points ?? [])]) add(Math.floor(p.x), Math.floor(p.y))
    return out
  }
  if (f === 'catch') {
    if (e.miss) return out
    add(Math.floor(e.to.x), Math.floor(e.to.y))
    return out
  }
  if (f === 'onslaught' || f === 'breath' || f === 'gust' || f === 'grow' || f === 'chaos' || f === 'wings' || f === 'totem') return out
  if (f === 'linger' || f === 'bullhorn' || f === 'stance' || f === 'spiral' || f === 'collapse' || f === 'wall' || f === 'reactive' || f === 'fury' || f === 'dash' || f === 'block' || f === 'defy' || f === 'shadow' || e.miss) return out
  if (f === 'swipe') {
    for (const p of [e.to, ...(e.points ?? [])]) add(Math.floor(p.x), Math.floor(p.y))
    return out
  }
  add(Math.floor(e.to.x), Math.floor(e.to.y))
  return out
}

/**
 * The animation a weapon attack on a sheet plays when it has no `effect` of its own: bows, crossbows and slings
 * shoot (arrow, bolt, stone); everything else (melee and thrown weapons) plays the hit for its damage type.
 * Undefined for anything that is not slashing, piercing or bludgeoning.
 */
export function weaponEffectFor(a: { name: string; kind?: string; damageType?: string; ammo?: string }): string | undefined {
  const type = (a.damageType ?? '').trim().toLowerCase()
  const name = a.name.toLowerCase()
  if (/crossbow/.test(name)) return 'bolt'
  if (/\bsling\b/.test(name)) return 'stone'
  if (/\bbow\b|longbow|shortbow/.test(name)) return 'arrow'
  if (a.ammo && (a.kind ?? '').toLowerCase() === 'ranged') return type === 'bludgeoning' ? 'stone' : type === 'piercing' ? 'arrow' : undefined
  if (/javelin|\bspear\b|trident|harpoon/.test(name) && (a.kind ?? '').toLowerCase() === 'ranged') return 'javelin'
  if (type === 'slashing') return 'slash'
  if (type === 'piercing') return 'pierce'
  if (type === 'bludgeoning') return 'bludgeon'
  return undefined
}
