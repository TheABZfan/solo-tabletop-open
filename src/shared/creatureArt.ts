/**
 * Creature sprites: top-down drawings of big monsters that fill their squares and stand on a square
 * base. Each kind is a template the GM can recolour (presets or its own colours) and adjust with a few
 * options. The app draws them from these recipes; every drawing here is original.
 *
 * Some templates are types the free rules don't have (the eye tyrant, the tentacled psion): our own names
 * and our own designs.
 */

import { ANIMAL_MATCH, suggestAnimal } from './creatures/animalNames'
import { ANIMAL_DEFAULT_PRESET, ANIMAL_OPTIONS, ANIMAL_PRESETS, ANIMAL_SLOTS, animalDefaults, drawAnimal, type AnimalKind } from './creatures/animals'
import { fallenOf, type FallenPose } from './creatures/fallen'
import type { Bleed } from './bleed'
import { DRAGON_PRESETS, DRAGON_SLOTS, WYVERN_PRESETS, dragonPresetFor } from './creatures/dragons'
import {
  BURROWER_PRESETS,
  CUBE_PRESETS,
  EYE_TYRANT_PRESETS,
  GIANT_PRESETS,
  HYDRA_PRESETS,
  OWLBEAR_PRESETS,
  SPIDER_PRESETS,
  TENTACLE_PRESETS,
  TROLL_PRESETS,
  WORM_PRESETS,
  YETI_PRESETS
} from './creatures/beasts'
import {
  BALOR_PRESETS,
  DEATH_KNIGHT_PRESETS,
  LICH_PRESETS,
  MUMMY_PRESETS,
  PSION_PRESETS,
  TARRASQUE_PRESETS
} from './creatures/fiends'
import { drawDragon, drawGreatWorm, drawHydra, drawTarrasque, drawWyvern } from './creatures/wyrms'
import { drawCube, drawEyeTyrant, drawFrostBurrower, drawOwlbear, drawSpider, drawTentacles } from './creatures/oldOnes'
import { drawAngel, drawDeathKnight, drawFlameskull, drawGenie, drawLich, drawPsion, drawSpirit } from './creatures/robed'
import { drawNaga, drawSalamander, drawXorn } from './creatures/elementKin'
import { drawBalor, drawDemon, drawDevil, drawImp, drawMercenary } from './creatures/fiendKin'
import { drawGiant, drawMummy, drawTroll, drawYeti } from './creatures/bigFolk'
import { drawCustom, BUILDER_OPTIONS, BUILDER_PRESETS, BUILDER_SLOTS } from './creatures/custom'
import { isLegion } from './creatures/legion'
import { drawPerson, PEOPLE_OPTIONS, PEOPLE_PRESETS, PEOPLE_SLOTS } from './creatures/people'
import { ARTIFICE_OPTIONS, ARTIFICE_PRESETS, ARTIFICE_SLOTS, drawArtifice, suggestArtifice } from './creatures/artifice'
import { namedLook } from './monsterNames'
import { drawParts, withParts, type DrawnPart } from './drawnShape'
import { mix, type Colors, type Drawn, type Opts } from './creatures/kit'
import { drawMounted, fallenMounted, type MountRecipe } from './creatures/mounted'
import { VEHICLE_MATCH, VEHICLE_OPTIONS, VEHICLE_PRESETS, VEHICLE_SLOTS, drawVehicle, suggestVehicle } from './creatures/vehicles'
import { BOAT_OPTIONS, BOAT_PRESETS, BOAT_SLOTS, drawBoat, suggestBoat } from './creatures/boats'
import { AIRSHIP, BOAT_MATCH } from './vehicleRides'
import { DEMON_DEFAULT_PRESET, DEMON_KINDS, DEMON_PRESETS, DEMON_SLOTS, DEVIL_DEFAULT_PRESET, DEVIL_KINDS, DEVIL_PRESETS, DEVIL_SLOTS, IMP_DEFAULT_PRESET, IMP_KINDS, IMP_PRESETS, IMP_SLOTS, type DemonKind, type DevilKind, type ImpKind } from './creatures/demons'
import { ELEMENTAL_DEFAULT_PRESET, ELEMENTAL_PRESETS, ELEMENTAL_SLOTS, ELEMENT_KINDS, GENIE_DEFAULT_PRESET, GENIE_KINDS, GENIE_PRESETS, GENIE_SLOTS, SALAMANDER_PRESETS, SALAMANDER_SLOTS, XORN_PRESETS, XORN_SLOTS, drawElemental, type ElementKind, type GenieKind } from './creatures/elementals'
import { FLAMESKULL_PRESETS, FLAMESKULL_SLOTS, NAGA_PRESETS, NAGA_SLOTS, SPIRIT_DEFAULT_PRESET, SPIRIT_KINDS, SPIRIT_PRESETS, SPIRIT_SLOTS, WISP_PRESETS, WISP_SLOTS, drawWisp, type SpiritKind } from './creatures/undead'
import { MERC_DEFAULT_PRESET, MERC_KINDS, MERC_PRESETS, MERC_SLOTS, type MercKind } from './creatures/abyss'
import { WINGED_LION_PRESETS, WINGED_LION_SLOTS, drawWingedLion } from './creatures/wingedLion'
import { ANGEL_PRESETS, ANGEL_SLOTS, COUATL_PRESETS, COUATL_SLOTS, drawCouatl } from './creatures/celestials'
import { LEGEND_KINDS, LEGEND_PRESETS, LEGEND_SLOTS, drawLegend, legendPreset, type LegendKind } from './creatures/legends'
import { GREAT_BEAST_KINDS, GREAT_BEAST_PRESETS, GREAT_BEAST_SLOTS, drawGreatBeast, greatBeastPreset } from './creatures/greatBeasts'
import { SEA_KINDS, SEA_PRESETS, SEA_SLOTS, drawSeaBeast, seaPreset } from './creatures/seaBeasts'
import { DINO_KINDS, DINO_PRESETS, DINO_SLOTS, dinoPreset, drawDinosaur } from './creatures/dinosaurs'
import { TREANT_PRESETS, TREANT_SLOTS, drawTreant } from './creatures/treant'
import { WERE_KINDS, WERE_PRESETS, WERE_SLOTS, drawWerebeast, werePreset } from './creatures/werebeasts'
import { WILD_KINDS, WILD_PRESETS, WILD_SLOTS, drawWildfolk, wildPreset } from './creatures/wildfolk'
import { OOZE_KINDS, OOZE_PRESETS, OOZE_SLOTS, drawOoze, oozePreset } from './creatures/oozes'
import { PLANT_KINDS, PLANT_PRESETS, PLANT_SLOTS, drawPlant, plantPreset } from './creatures/plantMonsters'
import { INSECT_KINDS, INSECT_PRESETS, INSECT_SLOTS, drawInsect, insectPreset } from './creatures/insects'
import { SWARM_KINDS, SWARM_PRESETS, SWARM_SLOTS, drawSwarm, swarmPreset } from './creatures/swarms'
import { CONSTRUCT_KINDS, CONSTRUCT_PRESETS, CONSTRUCT_SLOTS, constructPreset, drawConstruct } from './creatures/constructs'
import { ODDITY_KINDS, ODDITY_PRESETS, ODDITY_SLOTS, drawOddity, oddityPreset } from './creatures/oddities'
import { MAGIC_BEAST_KINDS, MAGIC_BEAST_PRESETS, MAGIC_BEAST_SLOTS, drawMagicBeast, magicBeastPreset } from './creatures/magicBeasts'
import { HORROR_KINDS, HORROR_PRESETS, HORROR_SLOTS, drawHorror, horrorPreset } from './creatures/horrors'
import { CORPSE_KINDS, CORPSE_PRESETS, CORPSE_SLOTS, corpsePreset, drawCorpse } from './creatures/corpses'

export type { Colors, Opts }

export interface OptionDef {
  /** Choices (a word), or a number range, or on/off. */
  values?: readonly string[]
  min?: number
  max?: number
  default: string | number | boolean
  help: string
}

export interface CreatureTemplate {
  id: string
  name: string
  /** One line for the GM: what it is. */
  blurb: string
  /** Its usual size (the token's own size wins). */
  size: 'medium' | 'large' | 'huge' | 'gargantuan'
  slots: Record<string, string>
  presets: Record<string, Colors>
  defaultPreset: string
  /** A preset that suits the chosen options better than defaultPreset (a bear is brown, not grey). */
  presetFor?: (o: Opts) => string | undefined
  /** Defaults that depend on what was chosen (legion armour goes without a cloak unless one is given). */
  defaultsFor?: (asked: Opts) => Opts
  options: Record<string, OptionDef>
  /** Monster names (from the rules library or the GM) this template suits. */
  match: Pick<RegExp, 'test'>
  /** The preset and options a monster's name suggests (e.g. "Mummy Lord" → lord). */
  suggest?: (name: string) => { preset?: string; options?: Opts }
  draw: (c: Colors, o: Opts, phase: number) => Drawn
}

const onOff = (d: boolean, help: string): OptionDef => ({ values: undefined, default: d, help })

const T: CreatureTemplate[] = [
  {
    id: 'dragon',
    name: 'Dragon',
    blurb: 'Four legs, two great wings, a long neck and tail. Any colour, any age (the size comes from the token).',
    size: 'huge',
    slots: DRAGON_SLOTS,
    presets: DRAGON_PRESETS,
    defaultPreset: 'red',
    options: {
      horns: { values: ['swept', 'ram', 'crown', 'straight', 'none'], default: 'swept', help: 'Horn shape' },
      frill: onOff(false, 'A frill behind the jaw'),
      wings: { values: ['bat', 'none'], default: 'bat', help: '"none" for a wingless wyrm' },
      ridge: { values: ['spines', 'plates', 'none'], default: 'spines', help: 'Along the back' },
      tail: { values: ['spade', 'club', 'stinger', 'plain'], default: 'spade', help: 'Tail tip' },
      whiskers: onOff(false, 'Long whiskers (barbels)')
    },
    match: /\bdragon\b|wyrmling|dracolich|\bwyrm\b|\bdrake\b/i,
    suggest: (n) => {
      const preset = dragonPresetFor(n)
      const o: Opts = {}
      if (/gold|silver|bronze|brass|copper/i.test(n)) o.frill = true
      if (/gold/i.test(n)) o.horns = 'crown'
      if (/brass|bronze/i.test(n)) o.whiskers = true
      if (/copper|black/i.test(n)) o.horns = 'ram'
      if (/blue/i.test(n)) o.horns = 'straight'
      if (/dracolich/i.test(n)) o.ridge = 'plates'
      return { preset, options: o }
    },
    draw: (c, o, p) => drawDragon(c, o, p)
  },
  {
    id: 'wyvern',
    name: 'Wyvern',
    blurb: 'A two-legged dragon kin with wings for arms and a stinging tail.',
    size: 'large',
    slots: DRAGON_SLOTS,
    presets: WYVERN_PRESETS,
    defaultPreset: 'forest',
    options: {
      horns: { values: ['straight', 'swept', 'ram', 'none'], default: 'straight', help: 'Horn shape' },
      stinger: onOff(true, 'A stinger on the tail'),
      ridge: { values: ['spines', 'plates', 'none'], default: 'spines', help: 'Along the back' }
    },
    match: /wyvern/i,
    draw: drawWyvern
  },
  {
    id: 'eye-tyrant',
    name: 'Eye tyrant',
    blurb: 'A floating orb with one great eye, a toothy maw and a crown of eyestalks (the classic many-eyed horror, our own design).',
    size: 'large',
    slots: { body: 'Hide', hide: 'Plates and stalk tips', sclera: 'Whites of the eyes', iris: 'Irises', mouth: 'Inside the maw' },
    presets: EYE_TYRANT_PRESETS,
    defaultPreset: 'flesh',
    options: {
      stalks: { min: 4, max: 12, default: 10, help: 'Number of eyestalks' },
      hide: { values: ['plated', 'spiked', 'warty', 'smooth'], default: 'plated', help: 'Hide' },
      maw: onOff(true, 'A toothy maw')
    },
    match: /eye tyrant|\bgazer\b/i,
    suggest: (n) => (/\bgazer\b/i.test(n) ? { options: { stalks: 6 } } : {}),
    draw: drawEyeTyrant
  },
  {
    id: 'frost-burrower',
    name: 'Frost burrower',
    blurb: 'A huge many-legged burrowing insect with a white-hot back (a remorhaz-type).',
    size: 'huge',
    slots: { shell: 'Shell', plate: 'Plates and pincers', heat: 'Glow', core: 'Hottest glow and eyes', leg: 'Legs' },
    presets: BURROWER_PRESETS,
    defaultPreset: 'frost',
    options: {
      segments: { min: 5, max: 12, default: 9, help: 'Body segments' },
      heat: onOff(true, 'A glowing back')
    },
    match: /remorhaz|frost burrower/i,
    suggest: (n) => (/young/i.test(n) ? { options: { segments: 7 } } : {}),
    draw: drawFrostBurrower
  },
  {
    id: 'yeti',
    name: 'Yeti',
    blurb: 'A big shaggy mountain ape with long clawed arms.',
    size: 'large',
    slots: { fur: 'Fur', shade: 'Fur shading', skin: 'Face and hands', claw: 'Claws', horn: 'Horns and tusks', eye: 'Eyes' },
    presets: YETI_PRESETS,
    defaultPreset: 'snow',
    options: { horns: onOff(false, 'Small horns'), tusks: onOff(false, 'Tusks') },
    match: /\byeti\b|sasquatch|abominable/i,
    suggest: (n) => (/abominable/i.test(n) ? { preset: 'glacier', options: { horns: true, tusks: true } } : {}),
    draw: drawYeti
  },
  {
    id: 'owlbear',
    name: 'Owlbear',
    blurb: 'A bear with an owl’s face, beak and feathered shoulders.',
    size: 'large',
    slots: { fur: 'Fur', feather: 'Feathers', face: 'Face disc', beak: 'Beak', claw: 'Claws', eye: 'Eyes' },
    presets: OWLBEAR_PRESETS,
    defaultPreset: 'brown',
    options: { tufts: onOff(true, 'Ear tufts') },
    match: /owlbear/i,
    draw: drawOwlbear
  },
  {
    id: 'giant-spider',
    name: 'Giant spider',
    blurb: 'Eight long legs, a swollen abdomen with a marking, fangs and a cluster of eyes.',
    size: 'large',
    slots: { body: 'Body', mark: 'Marking', fang: 'Fangs', eye: 'Eyes' },
    presets: SPIDER_PRESETS,
    defaultPreset: 'black',
    options: {
      marking: { values: ['hourglass', 'skull', 'stripes', 'spots', 'none'], default: 'hourglass', help: 'On the abdomen' },
      hairy: onOff(true, 'Bristly legs')
    },
    match: /spider|tarantula/i,
    suggest: (n) => (/phase/i.test(n) ? { preset: 'phase', options: { marking: 'spots' } } : {}),
    draw: drawSpider
  },
  {
    id: 'hydra',
    name: 'Hydra',
    blurb: 'A many-headed serpent beast. Set how many heads it has now: change it as heads are cut off or grow back.',
    size: 'huge',
    slots: { body: 'Scales', frill: 'Frills and back spines', eye: 'Eyes', claw: 'Claws' },
    presets: HYDRA_PRESETS,
    defaultPreset: 'green',
    options: { heads: { min: 2, max: 9, default: 5, help: 'Number of heads' }, frills: onOff(true, 'Head frills') },
    match: /hydra/i,
    draw: drawHydra
  },
  {
    id: 'great-worm',
    name: 'Great worm',
    blurb: 'A vast segmented burrowing worm with a ringed maw of teeth and a stinging tail (a purple worm).',
    size: 'gargantuan',
    slots: { body: 'Body', plate: 'Back plates and stinger', mouth: 'Throat', teeth: 'Teeth' },
    presets: WORM_PRESETS,
    defaultPreset: 'purple',
    options: {
      maw: { values: ['open', 'closed'], default: 'open', help: 'Maw' },
      stinger: onOff(true, 'Tail stinger'),
      plates: onOff(true, 'Armour plates on the back')
    },
    match: /purple worm|great worm|sand ?worm|frost worm|\bworm\b/i,
    suggest: (n) => (/frost/i.test(n) ? { preset: 'frost' } : /sand/i.test(n) ? { preset: 'sand' } : {}),
    draw: drawGreatWorm
  },
  {
    id: 'gelatinous-cube',
    name: 'Gelatinous cube',
    blurb: 'A wobbling see-through cube filling its squares, with things caught inside.',
    size: 'large',
    slots: { jelly: 'Jelly' },
    presets: CUBE_PRESETS,
    defaultPreset: 'green',
    options: { contents: { values: ['bones', 'treasure', 'weapons', 'adventurer', 'mixed', 'empty'], default: 'bones', help: 'What is caught inside' } },
    match: /gelatinous cube/i,
    draw: drawCube
  },
  {
    id: 'troll',
    name: 'Troll',
    blurb: 'A hunched, warty giant-kin with long clawed arms and a big hooked nose.',
    size: 'large',
    slots: { skin: 'Skin', wart: 'Warts', hair: 'Hair', claw: 'Claws', cloth: 'Loincloth', eye: 'Eyes' },
    presets: TROLL_PRESETS,
    defaultPreset: 'green',
    options: { hair: onOff(true, 'A wild mane'), cloth: onOff(true, 'A loincloth') },
    match: /\btroll\b/i,
    suggest: (n) => (/ice|frost/i.test(n) ? { preset: 'ice' } : /rot/i.test(n) ? { preset: 'rot' } : /stone|rock/i.test(n) ? { preset: 'rock' } : /sea|scrag/i.test(n) ? { preset: 'sea' } : {}),
    draw: drawTroll
  },
  {
    id: 'giant',
    name: 'Giant',
    blurb: 'A huge person seen from above, weapon in hand. Presets for hill, stone, frost, fire, cloud and storm giants, and ogres.',
    size: 'huge',
    slots: { skin: 'Skin', clothes: 'Clothes', hair: 'Hair and beard', weapon: 'Weapon and armour' },
    presets: GIANT_PRESETS,
    defaultPreset: 'hill',
    options: {
      weapon: { values: ['club', 'axe', 'sword', 'hammer', 'boulder', 'none'], default: 'club', help: 'In the right hand' },
      beard: onOff(true, 'A beard'),
      helm: onOff(false, 'A helm'),
      armour: onOff(false, 'Shoulder armour'),
      cloak: onOff(false, 'A cloak'),
      flame: onOff(false, 'Hair of fire'),
      heads: { values: ['one', 'two'], default: 'one', help: 'How many heads (an ettin has two)' },
      eye: onOff(false, 'A single great eye (a cyclops)')
    },
    match: /\b(hill|stone|frost|fire|cloud|storm|mountain) giant\b|^giant$|\bogre\b|\bettin\b|cyclops|fomorian|empyrean|\btitans?\b/i,
    suggest: (n): { preset?: string; options?: Opts } => {
      const k = /hill|stone|frost|fire|cloud|storm/i.exec(n)?.[0].toLowerCase()
      if (k === 'fire') return { preset: 'fire', options: { weapon: 'sword', armour: true, beard: true, flame: true } }
      if (k === 'frost') return { preset: 'frost', options: { weapon: 'axe', helm: true } }
      if (k === 'stone') return { preset: 'stone', options: { weapon: 'boulder', beard: false } }
      if (k === 'cloud') return { preset: 'cloud', options: { weapon: 'sword', cloak: true } }
      if (k === 'storm') return { preset: 'storm', options: { weapon: 'sword', armour: true } }
      if (/ogre/i.test(n)) return { preset: 'ogre', options: { beard: false } }
      if (/ettin/i.test(n)) return { preset: 'hill', options: { heads: 'two' } }
      if (/cyclops/i.test(n)) return { preset: 'hill', options: { eye: true, beard: false } }
      if (/empyrean|titan/i.test(n)) return { preset: 'empyrean', options: { weapon: 'hammer', armour: true, flame: true, beard: false } }
      return k ? { preset: k } : {}
    },
    draw: drawGiant
  },
  {
    id: 'tentacle-horror',
    name: 'Tentacle horror',
    blurb: 'A great sea beast: a mantle with two big eyes and a ring of writhing tentacles (a kraken or giant octopus).',
    size: 'gargantuan',
    slots: { body: 'Skin', sucker: 'Suckers', spots: 'Spots', eye: 'Eyes' },
    presets: TENTACLE_PRESETS,
    defaultPreset: 'deep',
    options: { tentacles: { min: 4, max: 12, default: 8, help: 'Number of tentacles' }, beak: onOff(true, 'A beak') },
    match: /kraken|octopus|squid|tentacle/i,
    draw: drawTentacles
  },
  {
    id: 'tentacled-psion',
    name: 'Tentacled psion',
    blurb: 'A robed brain-eater with a tentacled face and psychic glow, our own design.',
    size: 'medium',
    slots: { skin: 'Skin', robe: 'Robe', eye: 'Eyes', psi: 'Psychic glow' },
    presets: PSION_PRESETS,
    defaultPreset: 'mauve',
    options: { collar: onOff(true, 'A high collar'), aura: onOff(true, 'Psychic glow') },
    match: /brain[- ]?eater|tentacled psion/i,
    draw: drawPsion
  },
  {
    id: 'mummy',
    name: 'Mummy',
    blurb: 'A shambling wrapped corpse with burning eyes. "lord" adds a royal headcloth.',
    size: 'medium',
    slots: { wraps: 'Wrappings', cloth: 'Headcloth stripes', gold: 'Gold', eye: 'Eyes' },
    presets: MUMMY_PRESETS,
    defaultPreset: 'linen',
    options: { lord: onOff(false, 'A mummy lord’s headcloth'), loose: onOff(true, 'Trailing wraps'), amulet: onOff(false, 'An amulet') },
    match: /mummy/i,
    suggest: (n) => (/lord|king|queen|pharaoh/i.test(n) ? { preset: 'gilded', options: { lord: true, amulet: true } } : {}),
    draw: drawMummy
  },
  {
    id: 'lich',
    name: 'Lich',
    blurb: 'A robed skeleton crowned in spikes, staff in hand, wrapped in necromantic light.',
    size: 'medium',
    slots: { robe: 'Robe', bone: 'Bone', magic: 'Magic glow', crown: 'Crown and phylactery', staff: 'Staff' },
    presets: LICH_PRESETS,
    defaultPreset: 'necrotic',
    options: {
      crown: onOff(true, 'A crown'),
      hood: onOff(false, 'A hood'),
      staff: onOff(true, 'A staff'),
      aura: onOff(true, 'A glow'),
      phylactery: onOff(false, 'Its phylactery floats beside it')
    },
    match: /\blich\b|demilich|archlich/i,
    draw: drawLich
  },
  {
    id: 'death-knight',
    name: 'Death knight',
    blurb: 'A cursed knight in dark plate with a torn cape and fire in the helm.',
    size: 'medium',
    slots: { armour: 'Armour', trim: 'Trim and spikes', cape: 'Cape', blade: 'Weapon', fire: 'Eyes and fire' },
    presets: DEATH_KNIGHT_PRESETS,
    defaultPreset: 'ember',
    options: {
      weapon: { values: ['greatsword', 'axe', 'mace'], default: 'greatsword', help: 'Weapon' },
      cape: onOff(true, 'A torn cape'),
      spikes: onOff(true, 'Spiked pauldrons'),
      horns: onOff(false, 'A horned helm'),
      fireBlade: onOff(false, 'A burning blade'),
      aura: onOff(false, 'A dark glow')
    },
    match: /death knight|dread knight|blackguard|grave knight/i,
    draw: drawDeathKnight
  },
  {
    id: 'balor',
    name: 'Balor',
    blurb: 'A towering winged fire demon with a flaming whip and a lightning sword.',
    size: 'huge',
    slots: { skin: 'Skin', wing: 'Wings', horn: 'Horns and claws', fire: 'Flames', core: 'Hottest flame and eyes', blade: 'Sword' },
    presets: BALOR_PRESETS,
    defaultPreset: 'fire',
    options: { flames: onOff(true, 'Wreathed in flame'), weapons: onOff(true, 'Whip and sword') },
    match: /balor|demon lord/i,
    draw: drawBalor
  },
  {
    id: 'tarrasque',
    name: 'Tarrasque',
    blurb: 'A colossal armoured reptile: a spiked shell, huge horns and jaws, a club of a tail.',
    size: 'gargantuan',
    slots: { skin: 'Skin', shell: 'Shell', horn: 'Horns and spikes', eye: 'Eyes' },
    presets: TARRASQUE_PRESETS,
    defaultPreset: 'classic',
    options: { spikes: onOff(true, 'Spikes on the shell and tail'), horns: { min: 2, max: 4, default: 2, help: 'Number of horns (2 or 4)' } },
    match: /tarrasque/i,
    draw: drawTarrasque
  }
]

/** The creature builder: the GM's own monster, put together from parts. */
T.push({
  id: 'custom',
  name: 'Built creature',
  blurb: 'Your own monster from parts: body, head, legs, arms, wings, tail, horns, eyes, tentacles, pattern, glow.',
  size: 'large',
  slots: BUILDER_SLOTS,
  presets: BUILDER_PRESETS,
  defaultPreset: 'swamp',
  options: BUILDER_OPTIONS as unknown as Record<string, OptionDef>,
  match: /^$/,
  draw: drawCustom
})

/** Ordinary animals: wolves, bears, cats, dogs, horses, cattle, sheep, poultry, birds, snakes and so on. */
T.push({
  id: 'animal',
  name: 'Animal',
  blurb: 'An ordinary beast, wild, farm or pet: see option kind. Markings, mane, horns, saddle, pack, dire.',
  size: 'medium',
  slots: ANIMAL_SLOTS,
  presets: ANIMAL_PRESETS,
  defaultPreset: 'grey',
  presetFor: (o) => ANIMAL_DEFAULT_PRESET[String(o.kind) as AnimalKind],
  options: ANIMAL_OPTIONS as unknown as Record<string, OptionDef>,
  match: ANIMAL_MATCH,
  suggest: (name) => suggestAnimal(name) ?? {},
  defaultsFor: animalDefaults,
  draw: drawAnimal
})

/** People: the PC, companions, NPCs (and iron constructs), dressed from parts. Never picked by a monster's name. */
T.push({
  id: 'person',
  name: 'Person',
  blurb: 'A person (PC, companion, NPC) or an iron construct, dressed from parts: armour, helm, hair, beard, tusks, weapon, shield, cloak, marks.',
  size: 'medium',
  slots: PEOPLE_SLOTS,
  presets: PEOPLE_PRESETS,
  defaultPreset: 'steel',
  options: PEOPLE_OPTIONS as unknown as Record<string, OptionDef>,
  defaultsFor: (asked): Opts => (isLegion(String(asked.armour)) ? { cloak: 'none' } : {}),
  match: /^$/,
  draw: drawPerson
})

/** Class companions: a Brass Hound, the three little cannons, a Flame Spirit, a summoned spirit or eidolon. */
T.push({
  id: 'artifice',
  name: 'Class companion',
  blurb: "An artificer's Brass Hound or Little Cannon (flame cannon, bolt cannon, protector), a druid's Flame Spirit, or a pale summoned spirit (eidolons, guardian spirits), seen from above.",
  size: 'medium',
  slots: ARTIFICE_SLOTS,
  presets: ARTIFICE_PRESETS,
  defaultPreset: 'brass',
  options: ARTIFICE_OPTIONS as unknown as Record<string, OptionDef>,
  match: /\b(brass hound|little cannon|flame cannon cannon|bolt cannon|ward cannon|flame spirit|eidolon)\b/i,
  suggest: suggestArtifice,
  draw: drawArtifice
})

/** Carts, wagons, covered wagons and carriages, with a team and a driver if wanted. */
T.push({
  id: 'vehicle',
  name: 'Vehicle',
  blurb: 'A handcart, cart, wagon, covered wagon, carriage, chariot, sleigh or siege tower seen from above, with an optional team (one, two or four horses, mules or oxen), cargo and driver. Sizes: handcart Medium, cart Large, wagon Large or Huge, with a team Huge, four in hand Gargantuan.',
  size: 'huge',
  slots: VEHICLE_SLOTS,
  presets: VEHICLE_PRESETS,
  defaultPreset: 'oak',
  options: VEHICLE_OPTIONS as unknown as Record<string, OptionDef>,
  match: VEHICLE_MATCH,
  suggest: (name) => suggestVehicle(name) ?? {},
  draw: drawVehicle
})

/** Boats that carry tokens: rafts, punts, skiffs, rowing boats, barges, sailing boats and longships. */
T.push({
  id: 'boat',
  name: 'Boat',
  blurb: 'A raft, punt, skiff, rowing boat, barge, sailing boat, longship, galleon (a great three-masted ship; caravel, carrack) or airship seen from above, bow first, with ripples round the hull, oars, a sail (set or furled, plain or striped), cargo and a boatman if wanted. Sizes: raft, punt and skiff Large; rowing boat and barge Huge; the rest Gargantuan.',
  size: 'huge',
  slots: BOAT_SLOTS,
  presets: BOAT_PRESETS,
  defaultPreset: 'oak',
  options: BOAT_OPTIONS as unknown as Record<string, OptionDef>,
  match: { test: (n: string) => BOAT_MATCH.test(n) || AIRSHIP.test(n) },
  suggest: (name) => suggestBoat(name) ?? {},
  draw: drawBoat
})

/** Celestials. */
T.push(
  {
    id: 'angel',
    name: 'Angel',
    blurb: 'A winged angel seen from above: feathered wings (1 to 3 pairs), halo, armour or robe, sword, mace or bow. Presets deva, planetar, solar, dawn, fallen.',
    size: 'large',
    slots: ANGEL_SLOTS,
    presets: ANGEL_PRESETS,
    defaultPreset: 'deva',
    options: {
      form: { values: ['warrior', 'seraph', 'wheel', 'herald', 'hound'], default: 'warrior', help: 'warrior (wings spread), seraph (six wings, two folded over its face), wheel (turning rims full of eyes, no body), herald (wings folded, a long trumpet), hound (a dog-headed warden, no wings)' },
      wings: { min: 1, max: 3, default: 1, help: 'Pairs of wings (warrior)' },
      eyes: onOff(true, 'Eyes on wings and rims (seraph, wheel)'),
      weapon: { values: ['sword', 'mace', 'bow', 'none'], default: 'sword', help: 'In hand' },
      armour: onOff(true, 'A breastplate (else a plain robe)'),
      halo: onOff(true, 'A halo'),
      glow: onOff(true, 'A holy glow'),
      fallen: onOff(false, 'Ragged, broken wings')
    },
    match: /\b(angels?|archangels?|devas?|planetars?|solars?|seraph(im|s)?|cherub(im|s)?|erinyes|ophan(im)?|hound archons?|archons?|celestial heralds?)\b/i,
    suggest: (n): { preset?: string; options?: Opts } => {
      if (/ophan|thron(e|es)\b|wheel/i.test(n)) return { preset: 'solar', options: { form: 'wheel' } }
      if (/seraph/i.test(n)) return { preset: 'seraph', options: { form: 'seraph', weapon: 'none' } }
      if (/herald|trumpet/i.test(n)) return { preset: 'dawn', options: { form: 'herald', armour: false } }
      if (/hound archon|warden/i.test(n)) return { preset: 'warden', options: { form: 'hound', halo: true } }
      if (/erinyes/i.test(n)) return { preset: 'fallen', options: { weapon: 'bow', fallen: true, halo: false } }
      if (/fallen/i.test(n)) return { preset: 'fallen', options: { fallen: true, halo: false } }
      if (/solar/i.test(n)) return { preset: 'solar', options: { wings: 3 } }
      if (/planetar|archangel/i.test(n)) return { preset: 'planetar', options: { wings: 2 } }
      if (/deva/i.test(n)) return { preset: 'deva', options: { weapon: 'mace' } }
      return {}
    },
    draw: drawAngel
  },
  {
    id: 'couatl',
    name: 'Feathered serpent',
    blurb: 'A couatl: a long jewel-scaled serpent with feathered wings behind its head, a feathered crest and tail fan.',
    size: 'medium',
    slots: COUATL_SLOTS,
    presets: COUATL_PRESETS,
    defaultPreset: 'jade',
    options: { wings: onOff(true, 'Feathered wings'), crest: onOff(true, 'A crest of feathers') },
    match: /couatl|feathered serpent/i,
    draw: drawCouatl
  },
  {
    id: 'winged-lion',
    name: 'Winged lion',
    blurb: 'A lion with great feathered wings seen from above; head lion (maned) or man (crowned and bearded, the lammasu and shedu type).',
    size: 'large',
    slots: WINGED_LION_SLOTS,
    presets: WINGED_LION_PRESETS,
    defaultPreset: 'gold',
    options: { head: { values: ['lion', 'man'], default: 'lion', help: "A lion's head, or a crowned and bearded man's head" } },
    match: /\b(lammasu|shedu|winged lions?|sphinx(es)?)\b/i,
    suggest: (n) => (/lammasu|shedu|sphinx/i.test(n) ? { options: { head: 'man' } } : {}),
    draw: drawWingedLion
  }
)

/** Fiends: demons, devils and the little ones. */
T.push(
  {
    id: 'demon',
    name: 'Demon',
    blurb: 'A demon of the Abyss seen from above. kind: marilith (six sword arms on a serpent coil), glabrezu (two great pincers, dog-like horned head), vrock (vulture with ragged wings), hezrou (squat warty toad), nalfeshnee (boar-headed glutton, tiny wings), dretch (small pot-bellied wretch), succubus (bat-winged tempter, also incubi), fly (a great fly), ape (tusked ape), brute (horned bull-headed brute).',
    size: 'large',
    slots: DEMON_SLOTS,
    presets: DEMON_PRESETS,
    defaultPreset: 'abyssal',
    presetFor: (o) => DEMON_DEFAULT_PRESET[String(o.kind) as DemonKind],
    options: {
      kind: { values: DEMON_KINDS, default: 'glabrezu', help: 'Which demon' },
      aura: onOff(true, 'A baleful glow'),
      weapons: onOff(true, 'Blades in hand (marilith)'),
      armour: onOff(true, 'A gold breastplate (marilith)'),
      crown: onOff(true, 'A crown (marilith)'),
      smallArms: onOff(true, 'Small arms under the pincers (glabrezu)'),
      spines: onOff(true, 'Spines down the back (hezrou)')
    },
    match: /\b(mariliths?|glabrez(u|us|ui)|vrocks?|hezrous?|nalfeshnees?|dretch(es)?|manes|succub(us|i)|incub(us|i)|chasmes?|barlguras?|goristros?|demons?)\b/i,
    suggest: (n) => {
      const k: DemonKind = /marilith/i.test(n) ? 'marilith' : /vrock/i.test(n) ? 'vrock' : /hezrou/i.test(n) ? 'hezrou' : /nalfeshnee/i.test(n) ? 'nalfeshnee' : /dretch|manes/i.test(n) ? 'dretch' : /succub|incub/i.test(n) ? 'succubus' : /chasme|\bfly\b/i.test(n) ? 'fly' : /barlgura|\bape\b/i.test(n) ? 'ape' : /goristro/i.test(n) ? 'brute' : 'glabrezu'
      return { options: { kind: k } }
    },
    draw: drawDemon
  },
  {
    id: 'devil',
    name: 'Devil',
    blurb: 'A devil of the Hells seen from above. kind: horned (bat wings, long horns, a fork), barbed (covered in barbs), bone (gaunt, torn wings, scorpion tail over its back), bearded (tendril beard, glaive), chain (wrapped in whirling chains), ice (insect-like, mandibles, spear), spined (small wings, quills), legion (faceless black armour, glaive), courtier (long coat, high collar, scepter), lemure (a slumping mound of flesh), pit (a pit fiend: wings wrapped like a cloak, a mace; crown for an archdevil).',
    size: 'large',
    slots: DEVIL_SLOTS,
    presets: DEVIL_PRESETS,
    defaultPreset: 'infernal',
    presetFor: (o) => DEVIL_DEFAULT_PRESET[String(o.kind) as DevilKind],
    options: {
      kind: { values: DEVIL_KINDS, default: 'horned', help: 'Which devil' },
      weapon: { values: ['fork', 'glaive', 'spear', 'chains', 'scepter', 'mace', 'claws'], default: 'fork', help: 'In hand (the kind picks one if left alone)' },
      crown: onOff(false, 'A crown (an archdevil)'),
      wings: onOff(true, 'Bat wings (horned and bone devils have them)'),
      torn: onOff(false, 'Holes in the wings'),
      tail: onOff(true, 'A tail'),
      aura: onOff(false, 'A hellish glow')
    },
    match: /\b(horned|barbed|bone|bearded|chain|ice|spined|legion|lesser|greater) devils?\b|\bdevils?\b|\bpit fiends?\b|archdevils?|cornugon|hamatula|osyluth|kyton|gelugon|barbazu|lemures?|merregons?|amnizus?|nupperibos?/i,
    suggest: (n) => {
      const k: DevilKind = /pit fiend|archdevil/i.test(n) ? 'pit' : /barbed|hamatula/i.test(n) ? 'barbed' : /bone|osyluth/i.test(n) ? 'bone' : /bearded|barbazu/i.test(n) ? 'bearded' : /chain|kyton/i.test(n) ? 'chain' : /ice|gelugon/i.test(n) ? 'ice' : /spined/i.test(n) ? 'spined' : /legion|merregon/i.test(n) ? 'legion' : /amnizu|courtier/i.test(n) ? 'courtier' : /lemure|nupperibo/i.test(n) ? 'lemure' : 'horned'
      const weapon = ({ horned: 'fork', barbed: 'claws', bone: 'claws', bearded: 'glaive', chain: 'chains', ice: 'spear', spined: 'claws', legion: 'glaive', courtier: 'scepter', lemure: 'claws', pit: 'mace' } as Record<DevilKind, string>)[k]
      return { options: { kind: k, weapon, wings: k === 'horned' || k === 'bone' || k === 'spined' || k === 'pit', ...(/archdevil/i.test(n) ? { crown: true } : {}) } }
    },
    draw: drawDevil
  },
  {
    id: 'imp',
    name: 'Imp',
    blurb: 'A little fiend or mephit seen from above, big-headed and pot-bellied. kind: imp (bat wings, horns, stinging tail), quasit (no wings, long ears, warts, long claws), mephit (small wings, wrapped in its element: presets fire, ice, mud, smoke, steam, magma, dust).',
    size: 'medium',
    slots: IMP_SLOTS,
    presets: IMP_PRESETS,
    defaultPreset: 'imp',
    presetFor: (o) => IMP_DEFAULT_PRESET[String(o.kind) as ImpKind],
    options: { kind: { values: IMP_KINDS, default: 'imp', help: 'Which little one' }, wings: onOff(true, 'Wings (quasits have none)') },
    match: /\b(imps?|quasits?|mephits?)\b/i,
    suggest: (n) => {
      if (/quasit/i.test(n)) return { options: { kind: 'quasit' } }
      if (/mephit/i.test(n)) {
        const el = /ice|frost/i.exec(n) ? 'ice' : /mud/i.test(n) ? 'mud' : /smoke/i.test(n) ? 'smoke' : /steam/i.test(n) ? 'steam' : /magma/i.test(n) ? 'magma' : /dust/i.test(n) ? 'dust' : 'fire'
        return { preset: el, options: { kind: 'mephit' } }
      }
      return { options: { kind: 'imp' } }
    },
    draw: drawImp
  }
)

/** Mercenary fiends of the grey wastes (yugoloth types, our own designs). */
T.push({
  id: 'mercenary-fiend',
  name: 'Mercenary fiend',
  blurb: 'A neutral sell-sword fiend seen from above (the yugoloth types, our own designs). kind: mantis (insect soldier, four arms, trident), winged (bat-winged gargoyle brute with a great axe), jackal (jackal-headed mage in rich robes), grey (tall hooded grey figure, great glowing eyes, hypnotic colours).',
  size: 'large',
  slots: MERC_SLOTS,
  presets: MERC_PRESETS,
  defaultPreset: 'mantis',
  presetFor: (o) => MERC_DEFAULT_PRESET[String(o.kind) as MercKind],
  options: {
    kind: { values: MERC_KINDS, default: 'mantis', help: 'Which one' },
    weapon: onOff(true, 'A weapon (mantis trident, winged axe)'),
    spell: onOff(true, 'Magic in hand (jackal, grey)'),
    aura: onOff(true, 'A faint glow')
  },
  match: /\b(yugoloths?|mezzoloths?|nycaloths?|arcanaloths?|ultroloths?|merrenoloths?|canoloths?|daeleths?|\w+oloth)\b/i,
  suggest: (n) => {
    const kind: MercKind = /nycaloth/i.test(n) ? 'winged' : /arcanaloth/i.test(n) ? 'jackal' : /ultroloth|oinoloth|altraloth/i.test(n) ? 'grey' : 'mantis'
    return { options: { kind } }
  },
  draw: drawMercenary
})

/** Elementals and their kin. */
T.push(
  {
    id: 'elemental',
    name: 'Elemental',
    blurb: 'Living fire (spinning flame with flame arms), water (a rearing wave with a foam crest), air (a whirlwind full of debris) or earth (a hulk of boulders with great stone fists). Presets: fire, magma, blue-fire, water, ice, swamp, air, smoke, storm, earth, stone, mud.',
    size: 'large',
    slots: ELEMENTAL_SLOTS,
    presets: ELEMENTAL_PRESETS,
    defaultPreset: 'fire',
    presetFor: (o) => ELEMENTAL_DEFAULT_PRESET[String(o.kind) as ElementKind],
    options: {
      kind: { values: ELEMENT_KINDS, default: 'fire', help: 'Which element' },
      arms: onOff(true, 'Arms reaching ahead (fire, water)'),
      debris: onOff(true, 'Debris in the wind (air)'),
      crystals: onOff(true, 'Crystals on its back (earth)')
    },
    match: /\b(fire|water|air|earth|magma|ice|mud|smoke|steam|stone|storm|lightning|sand) elementals?\b|\belementals?\b|\b(living|elemental) (flame|fire)\b/i,
    suggest: (n) => {
      const kind: ElementKind = /water|ice|tide|wave|sea/i.test(n) ? 'water' : /air|wind|smoke|storm|cloud|lightning/i.test(n) ? 'air' : /earth|stone|rock|mud|sand|mountain/i.test(n) ? 'earth' : 'fire'
      const preset = /magma/i.test(n) ? 'magma' : /\bice\b|frost/i.test(n) ? 'ice' : /smoke/i.test(n) ? 'smoke' : /storm|lightning/i.test(n) ? 'storm' : /mud/i.test(n) ? 'mud' : /stone/i.test(n) ? 'stone' : undefined
      return { preset, options: { kind } }
    },
    draw: drawElemental
  },
  {
    id: 'genie',
    name: 'Genie',
    blurb: 'A genie seen from above: broad bare shoulders, turban and sash, arms folded or a scimitar raised, its lower body a whirl of its element. kind: djinni (air), efreeti (fire, horns), dao (earth), marid (water).',
    size: 'large',
    slots: GENIE_SLOTS,
    presets: GENIE_PRESETS,
    defaultPreset: 'djinni',
    presetFor: (o) => GENIE_DEFAULT_PRESET[String(o.kind) as GenieKind],
    options: {
      kind: { values: GENIE_KINDS, default: 'djinni', help: 'Which genie' },
      weapon: onOff(false, 'A raised scimitar (else arms folded; efreet, dao and marids raise one unless told)'),
      turban: onOff(true, 'A turban (else a bald head with a topknot)')
    },
    match: /\b(djinn(i|s)?|efreet(i|s)?|ifrit|daos?|marids?|genies?|jinn)\b/i,
    suggest: (n) => {
      const kind: GenieKind = /efreet|ifrit/i.test(n) ? 'efreeti' : /\bdao/i.test(n) ? 'dao' : /marid/i.test(n) ? 'marid' : 'djinni'
      return { options: { kind, weapon: kind !== 'djinni' } }
    },
    draw: drawGenie
  },
  {
    id: 'salamander',
    name: 'Salamander',
    blurb: 'A fire salamander: a lizard-headed upper body with a spear, a long serpent tail, flames along its spine.',
    size: 'large',
    slots: SALAMANDER_SLOTS,
    presets: SALAMANDER_PRESETS,
    defaultPreset: 'fire',
    options: { spear: onOff(true, 'A spear'), flames: onOff(true, 'Flames along the back') },
    match: /\bsalamanders?\b|fire snakes?/i,
    suggest: (n) => (/fire snake/i.test(n) ? { options: { spear: false } } : {}),
    draw: drawSalamander
  },
  {
    id: 'xorn',
    name: 'Xorn',
    blurb: 'A barrel of living stone seen from above: its toothed mouth on top, three eyes round the rim, three clawed arms and three legs.',
    size: 'medium',
    slots: XORN_SLOTS,
    presets: XORN_PRESETS,
    defaultPreset: 'granite',
    options: { gems: onOff(true, 'Gems in its mouth') },
    match: /\bxorns?\b/i,
    draw: drawXorn
  }
)

/** Undead with no proper body, and nagas. */
T.push(
  {
    id: 'spirit',
    name: 'Spirit',
    blurb: 'A bodiless undead seen from above: clawed hands reaching ahead, a shroud trailing into nothing, see-through. kind: ghost (bare head, hair), wraith (deep black hood, red eyes), specter (grey-green hood), banshee (wild streaming hair, a wail spreading ahead), shadow (a smudge of darkness).',
    size: 'medium',
    slots: SPIRIT_SLOTS,
    presets: SPIRIT_PRESETS,
    defaultPreset: 'ghost',
    presetFor: (o) => SPIRIT_DEFAULT_PRESET[String(o.kind) as SpiritKind],
    options: {
      kind: { values: SPIRIT_KINDS, default: 'ghost', help: 'Which spirit' },
      chains: onOff(false, 'Chains hanging from its wrists'),
      crown: onOff(false, 'An iron crown (a wraith lord)'),
      wail: onOff(true, 'The wail spreading ahead (banshee)'),
      glow: onOff(true, 'A cold glow')
    },
    match: /\b(ghosts?|wraiths?|spect(re|er)s?|banshees?|poltergeists?|phantoms?|apparitions?|haunts?|shades?)\b|^shadows?$/i,
    suggest: (n) => {
      const kind: SpiritKind = /wraith/i.test(n) ? 'wraith' : /spect|poltergeist|apparition/i.test(n) ? 'specter' : /banshee/i.test(n) ? 'banshee' : /^shadows?$|shade/i.test(n) ? 'shadow' : 'ghost'
      return { options: { kind, ...(/lord|king|queen/i.test(n) ? { crown: true } : {}) } }
    },
    draw: drawSpirit
  },
  {
    id: 'flameskull',
    name: 'Flameskull',
    blurb: 'A floating skull seen from above, burning eye sockets at the front, wreathed in flame streaming back.',
    size: 'medium',
    slots: FLAMESKULL_SLOTS,
    presets: FLAMESKULL_PRESETS,
    defaultPreset: 'green',
    options: { flames: onOff(true, 'Flames'), cracks: onOff(false, 'A cracked dome') },
    match: /flame ?skulls?|flaming skulls?|burning skulls?/i,
    draw: drawFlameskull
  },
  {
    id: 'wisp',
    name: "Will-o'-wisp",
    blurb: 'A floating ball of ghostly light with a fading trail of motes (casts no shadow).',
    size: 'medium',
    slots: WISP_SLOTS,
    presets: WISP_PRESETS,
    defaultPreset: 'pale',
    options: { trail: onOff(true, 'A trail of motes'), face: onOff(false, 'The faintest face in the light') },
    match: /will-?o['’]?-?(the-)?wisps?|\bwisps?\b/i,
    suggest: (n) => (/fire|flame/i.test(n) ? { preset: 'amber' } : /earth|marsh|bog/i.test(n) ? { preset: 'marsh' } : /shadow|soul/i.test(n) ? { preset: 'violet' } : {}),
    draw: drawWisp
  },
  {
    id: 'naga',
    name: 'Naga',
    blurb: 'A great serpent coiled on its squares with a human-featured head raised at the front, a hood behind it. kind living, or bone (a skeleton of vertebrae and ribs with a skull).',
    size: 'large',
    slots: NAGA_SLOTS,
    presets: NAGA_PRESETS,
    defaultPreset: 'guardian',
    presetFor: (o) => (o.kind === 'bone' ? 'bone' : undefined),
    options: {
      kind: { values: ['living', 'bone'], default: 'living', help: 'Living or bone' },
      hood: onOff(true, 'A hood behind the head'),
      crown: onOff(false, 'A crown'),
      glow: onOff(true, 'A glow')
    },
    match: /\bnagas?\b/i,
    suggest: (n): { preset?: string; options?: Opts } => (/bone/i.test(n) ? { options: { kind: 'bone' } } : /spirit/i.test(n) ? { preset: 'spirit' } : /water/i.test(n) ? { preset: 'water' } : /guardian/i.test(n) ? { preset: 'guardian', options: { crown: true } } : {}),
    draw: drawNaga
  }
)

/** The first kind whose words are in the name, else the fallback. */
const kindOf = <K extends string>(n: string, rules: [RegExp, K][], fallback: K): K => rules.find(([re]) => re.test(n))?.[1] ?? fallback

/** A plain colour word in a monster's name ("Black Scorpion", "Snow Ape") as a preset of its template. */
const shade = (n: string, black: string, white: string): { preset?: string } => (/\b(black|shadow|dark|night)\b/i.test(n) ? { preset: black } : /\b(white|snow|ice|frost|albino|pale|winter|polar)\b/i.test(n) ? { preset: white } : {})

/** Beasts of legend, great and extinct animals, sea creatures. */
T.push(
  {
    id: 'legendary-beast',
    name: 'Beast of legend',
    blurb: 'The heraldic monsters seen from above. kind: griffon (eagle and lion), hippogriff (eagle and horse), manticore (maned man-faced lion, bat wings, tail of spikes), chimera (lion, goat and dragon heads), peryton (antlered stag with wings), cockatrice (cockerel with a lizard’s tail), basilisk (six- or eight-legged stone-gazing lizard).',
    size: 'large',
    slots: LEGEND_SLOTS,
    presets: LEGEND_PRESETS,
    defaultPreset: 'griffon',
    presetFor: legendPreset,
    options: { kind: { values: LEGEND_KINDS, default: 'griffon', help: 'Which beast' } },
    match: /\b(gr[iy](ff|ph)[oi]ns?|hippogri(ff|ph)s?|manticores?|chima?eras?|perytons?|cockatrices?|basilisks?)\b/i,
    suggest: (n) => ({ ...shade(n, 'ash', 'snowy'), options: { kind: kindOf<LegendKind>(n, [[/hippogr/i, 'hippogriff'], [/manticore/i, 'manticore'], [/chim/i, 'chimera'], [/peryton/i, 'peryton'], [/cockatrice/i, 'cockatrice'], [/basilisk/i, 'basilisk']], 'griffon') } }),
    draw: drawLegend
  },
  {
    id: 'great-beast',
    name: 'Great beast',
    blurb: 'Apes and the great thick-skinned animals seen from above. kind: ape (gorilla), baboon, elephant, mammoth (shaggy, great curling tusks), rhino, hippo.',
    size: 'large',
    slots: GREAT_BEAST_SLOTS,
    presets: GREAT_BEAST_PRESETS,
    defaultPreset: 'ape',
    presetFor: greatBeastPreset,
    options: { kind: { values: GREAT_BEAST_KINDS, default: 'ape', help: 'Which animal' }, woolly: onOff(false, 'A shaggy coat (a woolly rhinoceros)') },
    match: /\b(apes?|gorillas?|megaprimatus|girallons?|baboons?|mandrills?|monkeys?|chimpanzees?|orangutans?|elephants?|oliphaunts?|mammoths?|mastodons?|rhinoceros(es)?|rhinos?|hippopotam(us|uses|i)|hippos?|behemoth hippo\w*)\b/i,
    suggest: (n) => ({ ...shade(n, 'dusk', 'white'), ...(/girallon/i.test(n) ? { preset: 'white' } : {}), options: { kind: kindOf(n, [[/baboon|mandrill|monkey/i, 'baboon'], [/mammoth|mastodon/i, 'mammoth'], [/elephant|oliphaunt/i, 'elephant'], [/rhino/i, 'rhino'], [/hippo/i, 'hippo']], 'ape'), ...(/woolly.*rhino/i.test(n) ? { woolly: true } : {}) } }),
    draw: drawGreatBeast
  },
  {
    id: 'sea-beast',
    name: 'Sea beast',
    blurb: 'Swimmers and shelled things seen from above. kind: shark, whale (an orca), dolphin, sea-reptile (long-necked plesiosaur), sea-horse (hippocampus), eel, fish (piranha and other big fish), turtle, dragon-turtle (horned, spiked shell), crab, scorpion.',
    size: 'large',
    slots: SEA_SLOTS,
    presets: SEA_PRESETS,
    defaultPreset: 'shark',
    presetFor: seaPreset,
    options: { kind: { values: SEA_KINDS, default: 'shark', help: 'Which creature' } },
    match: /\b((?<!loan )sharks?|megalodons?|orcas?|whales?|narwhals?|dolphins?|porpoises?|plesiosaur(us|s)?|elasmosaur(us|s)?|(mosa|tylo)saur(us|s)?|platecarpus|sea ?horses?|hippocamp(us|i)?|eels?|morays?|quippers?|piranhas?|barracudas?|gars?|pikefish|(giant|angler|cave|reef|gulper) ?fish|turtles?|tortoises?|crabs?|lobsters?|scorpions?)\b/i,
    suggest: (n) => ({
      ...shade(n.replace(/great white/i, ''), 'black', 'pale'),
      options: {
        kind: kindOf(n, [[/dragon ?turtle/i, 'dragon-turtle'], [/turtle|tortoise/i, 'turtle'], [/dolphin|porpoise/i, 'dolphin'], [/whale|orca/i, 'whale'], [/plesio|elasmo|mosa|tylo|platecarpus/i, 'sea-reptile'], [/horse|hippocamp/i, 'sea-horse'], [/\beels?|moray/i, 'eel'], [/crab|lobster/i, 'crab'], [/scorpion/i, 'scorpion'], [/fish|quipper|piranha|barracuda|\bgar/i, 'fish']], 'shark')
      }
    }),
    draw: drawSeaBeast
  },
  {
    id: 'dinosaur',
    name: 'Dinosaur',
    blurb: 'Great reptiles of a lost age seen from above. kind: tyrant (tyrannosaur, allosaur), spinosaur (a tall sail), sailback (dimetrodon: a sail on a low four-legged lizard), raptor (feathered, sickle claws), horned (triceratops), armoured (ankylosaur, club tail), plated (stegosaur), longneck (brontosaur), pteranodon (leather wings).',
    size: 'huge',
    slots: DINO_SLOTS,
    presets: DINO_PRESETS,
    defaultPreset: 'tyrant',
    presetFor: dinoPreset,
    options: { kind: { values: DINO_KINDS, default: 'tyrant', help: 'Which dinosaur' } },
    match: /\b(?!dinosaur (?:fossil|bone))(\w*(?:saurus|saurs?|ceratops|saurids?|raptors?|nychus)|t-?rex|dinosaurs?|dimetrodons?|edaphosaur\w*|pteranodons?|pterodactyls?|quetzalcoatlus|iguanodons?)\b/i,
    suggest: (n) => ({
      ...(/hadro|iguano|parasauro|jungle|green/i.test(n) ? { preset: 'jungle' } : /bone|fossil|skelet/i.test(n) ? { preset: 'bone' } : {}),
      options: { kind: kindOf(n, [[/dimetro|edapho/i, 'sailback'], [/spino|sucho/i, 'spinosaur'], [/raptor|nychus|compso/i, 'raptor'], [/ceratops|styraco/i, 'horned'], [/ankylo|nodosaur/i, 'armoured'], [/stego|kentro/i, 'plated'], [/bronto|brachio|apato|titano|diplo|sauropod/i, 'longneck'], [/ptera|ptero|quetzal/i, 'pteranodon']], 'tyrant') }
    }),
    draw: drawDinosaur
  }
)

/** Treants, werebeasts, the wild folk and walking corpses. */
T.push(
  {
    id: 'treant',
    name: 'Treant',
    blurb: 'A walking tree seen from above: root feet, great branch arms, a face in the bark, a crown of leaves. Presets oak, pine, autumn, blossom, holly, winter, dead (bare).',
    size: 'huge',
    slots: TREANT_SLOTS,
    presets: TREANT_PRESETS,
    defaultPreset: 'oak',
    options: { leaves: onOff(true, 'Leaves (none on a dead tree)'), blossom: onOff(false, 'Blossom, berries or cones among the leaves') },
    match: /\b(treants?|tree ?folk|ents?|arboreals?|(awakened|walking|evil|living|animated) trees?)\b/i,
    suggest: (n) => {
      const preset = kindOf(n, [[/pine|fir\b|spruce|taiga/i, 'pine'], [/autumn|fall\b|maple/i, 'autumn'], [/cherry|blossom|spring/i, 'blossom'], [/holly|yew/i, 'holly'], [/winter|snow|frost|ice/i, 'winter'], [/dead|blight|rot|evil|wither/i, 'dead']], 'oak')
      return preset === 'oak' ? {} : { preset }
    },
    draw: drawTreant
  },
  {
    id: 'werebeast',
    name: 'Werebeast',
    blurb: 'A lycanthrope in its half-beast shape seen from above: a hulking upright body, a beast’s head, long claws, torn clothes. kind: wolf, bear, boar, rat, tiger.',
    size: 'medium',
    slots: WERE_SLOTS,
    presets: WERE_PRESETS,
    defaultPreset: 'wolf',
    presetFor: werePreset,
    options: { kind: { values: WERE_KINDS, default: 'wolf', help: 'Which beast' } },
    match: /\b(were-?(wol(f|ves)|bears?|boars?|rats?|tigers?|cats?|creatures?|beasts?|hyenas?|ravens?|crocodiles?)|jackalweres?|wolfweres?|lycanthropes?|loup[- ]garous?)\b/i,
    suggest: (n) => ({ ...shade(n, 'black', 'white'), options: { kind: kindOf(n, [[/bear/i, 'bear'], [/boar/i, 'boar'], [/rat/i, 'rat'], [/tiger|cat/i, 'tiger']], 'wolf') } }),
    draw: drawWerebeast
  },
  {
    id: 'wildfolk',
    name: 'Wild folk',
    blurb: 'Fey and accursed folk seen from above. kind: medusa (snakes for hair, a bow), harpy (woman’s head, great wings, talons), hag (bent, ragged shawl, wild hair, long claws; presets sea-hag, night-hag, winter-hag), dryad (hair of leaves and flowers), naiad (hair of water: nymphs), satyr (ram’s horns, shaggy flanks, pipes).',
    size: 'medium',
    slots: WILD_SLOTS,
    presets: WILD_PRESETS,
    defaultPreset: 'medusa',
    presetFor: wildPreset,
    options: { kind: { values: WILD_KINDS, default: 'medusa', help: 'Which one' }, weapon: onOff(true, 'Something in hand (a medusa’s bow, a satyr’s pipes)') },
    match: /\b(medusas?|harp(y|ies)|hags?|dryads?|hamadryads?|naiads?|(?<!fly )nymphs?|nereids?|rusalkas?|satyrs?|fauns?)\b/i,
    suggest: (n) => {
      const kind = kindOf(n, [[/harp/i, 'harpy'], [/\bhags?\b/i, 'hag'], [/dryad/i, 'dryad'], [/naiad|nymph|nereid|rusalka/i, 'naiad'], [/satyr|faun/i, 'satyr']], 'medusa')
      const preset = kind === 'hag' ? (/sea|moon|bog|marsh/i.test(n) ? 'sea-hag' : /night|dream|sweet/i.test(n) ? 'night-hag' : /winter|bheur|ice|frost|snow|cold/i.test(n) ? 'winter-hag' : undefined) : kind === 'harpy' ? shade(n, 'crow', 'snowy').preset : undefined
      return { ...(preset ? { preset } : {}), options: { kind } }
    },
    draw: drawWildfolk
  },
  {
    id: 'corpse',
    name: 'Walking corpse',
    blurb: 'The mindless and the ravenous dead seen from above. kind: zombie (one arm reaching, rags, open wounds), ghoul (hunched, long clawed arms, lolling tongue; also ghasts). Presets drowned, frozen, burnt, plague. For an armed or armoured corpse use person with dead skin.',
    size: 'medium',
    slots: CORPSE_SLOTS,
    presets: CORPSE_PRESETS,
    defaultPreset: 'zombie',
    presetFor: corpsePreset,
    options: { kind: { values: CORPSE_KINDS, default: 'zombie', help: 'Which one' } },
    match: /^$/,
    draw: drawCorpse
  }
)

/** Slimes, plants, insects, swarms, made things and horrors. */
T.push(
  {
    id: 'ooze',
    name: 'Ooze',
    blurb: 'A living slime seen from above: glossy, see-through, bones and coins inside, creeping feet of jelly. kind: ooze, or mouths (a heap of flesh, all eyes and babbling mouths). Presets black, grey, ochre, blood, sewer, frost, psychic.',
    size: 'large',
    slots: OOZE_SLOTS,
    presets: OOZE_PRESETS,
    defaultPreset: 'ooze',
    presetFor: oozePreset,
    options: { kind: { values: OOZE_KINDS, default: 'ooze', help: 'A slime, or a heap of mouths' }, bits: onOff(true, 'Bones and coins caught inside'), core: onOff(true, 'A darker heart') },
    match: /^$/,
    draw: drawOoze
  },
  {
    id: 'plant-monster',
    name: 'Plant monster',
    blurb: 'A walking plant or fungus seen from above. kind: blight (a twig-limbed thing), mound (a shambling heap of vines and rot), fungus (a big toadstool), myconid (a mushroom person), flytrap (toothed trap heads on stems). Presets sick, frost, red.',
    size: 'medium',
    slots: PLANT_SLOTS,
    presets: PLANT_PRESETS,
    defaultPreset: 'blight',
    presetFor: plantPreset,
    options: { kind: { values: PLANT_KINDS, default: 'blight', help: 'Which plant' }, foliage: { values: ['twig', 'needle', 'vine'], default: 'twig', help: 'What a blight is made of' } },
    match: /^$/,
    draw: drawPlant
  },
  {
    id: 'insect',
    name: 'Giant insect',
    blurb: 'A giant crawling or flying thing seen from above. kind: ant, wasp, fly (bite: a mosquito’s or stirge’s needle), dragonfly, mantis, centipede, grub (maggots, slugs, worms), leech, ankheg (plated burrower), rust-monster (feathery feelers, paddle tail). Presets black, venom. Beetles are an animal.',
    size: 'medium',
    slots: INSECT_SLOTS,
    presets: INSECT_PRESETS,
    defaultPreset: 'ant',
    presetFor: insectPreset,
    options: { kind: { values: INSECT_KINDS, default: 'ant', help: 'Which creature' }, bite: onOff(false, 'A long needle for a mouth (mosquito, stirge)') },
    match: /^$/,
    draw: drawInsect
  },
  {
    id: 'swarm',
    name: 'Swarm',
    blurb: 'Dozens of small creatures moving as one, seen from above. kind: insects, wasps, rats, bats, birds, snakes, spiders, fish, crabs, hands (crawling claws). Presets pale, fire.',
    size: 'medium',
    slots: SWARM_SLOTS,
    presets: SWARM_PRESETS,
    defaultPreset: 'insects',
    presetFor: swarmPreset,
    options: { kind: { values: SWARM_KINDS, default: 'insects', help: 'Of what' } },
    match: /^$/,
    draw: drawSwarm
  },
  {
    id: 'construct',
    name: 'Made thing',
    blurb: 'A golem or a thing come alive, seen from above. kind: golems of stone, iron, clay, flesh or wood; gargoyle; scarecrow; cube or sphere (clockwork soldiers); sword, broom, rug; chest (a mimic). Presets obsidian, marble, bone, frost.',
    size: 'large',
    slots: CONSTRUCT_SLOTS,
    presets: CONSTRUCT_PRESETS,
    defaultPreset: 'stone',
    presetFor: constructPreset,
    options: { kind: { values: CONSTRUCT_KINDS, default: 'stone', help: 'Which one' } },
    match: /^$/,
    draw: drawConstruct
  },
  {
    id: 'horror',
    name: 'Horror',
    blurb: 'A thing from below or beyond, seen from above. kind: fish-mind (aboleth), lobster (chuul), heap-maw (otyugh), tentacle-worm (grick), crawler (a giant grub), roper, cloaker, beaked-brain (floating, ten tentacles), jellyfish, eyed-jelly, one-eye (hunched, spined, long arms). Presets blue, green, grey, black, violet, pale.',
    size: 'large',
    slots: HORROR_SLOTS,
    presets: HORROR_PRESETS,
    defaultPreset: 'fish-mind',
    presetFor: horrorPreset,
    options: { kind: { values: HORROR_KINDS, default: 'fish-mind', help: 'Which one' } },
    match: /^$/,
    draw: drawHorror
  },
  {
    id: 'magic-beast',
    name: 'Magic beast',
    blurb: 'Beasts that magic made, seen from above. kind: burrower (bulette: plates and a dorsal fin), storm-serpent (behir: horned, twelve legs, lightning), firebird (phoenix), iron-bull (gorgon: plates, poison breath), prowler (quills) and plated-prowler (for a four-legged monster nothing else suits). Presets rust, slate, moss, dusk, pale, frost.',
    size: 'large',
    slots: MAGIC_BEAST_SLOTS,
    presets: MAGIC_BEAST_PRESETS,
    defaultPreset: 'burrower',
    presetFor: magicBeastPreset,
    options: { kind: { values: MAGIC_BEAST_KINDS, default: 'burrower', help: 'Which beast' } },
    match: /^$/,
    draw: drawMagicBeast
  },
  {
    id: 'oddity',
    name: 'Oddity',
    blurb: 'Monsters like no other, seen from above. kind: frog-maw (a frog as big as a barn: three eyes on a stalk, four tentacles), hammer-snail (five spiked maces for feelers), snail (a plain giant snail), scorpion-folk, mocker (a stag-bodied hyena with jaws of bone), sky-beast (ki-rin: golden, hooved, walking on cloud). Presets jade, frost, ash.',
    size: 'large',
    slots: ODDITY_SLOTS,
    presets: ODDITY_PRESETS,
    defaultPreset: 'frog-maw',
    presetFor: oddityPreset,
    options: { kind: { values: ODDITY_KINDS, default: 'frog-maw', help: 'Which one' } },
    match: /^$/,
    draw: drawOddity
  }
)

T.push({
  id: 'drawn',
  name: 'Drawn by hand',
  blurb: 'Nothing of its own: the whole creature is the parts you draw (gm_guide boss-visuals). Never picked by name.',
  size: 'large',
  slots: { main: 'Main colour', dark: 'Darker parts', light: 'Lighter parts', glow: 'Glow and eyes' },
  presets: { plain: { main: '#5a4a48', dark: '#2a2224', light: '#a89a88', glow: '#ff8a3a' } },
  defaultPreset: 'plain',
  options: { ending: { values: ['slump', 'puddle', 'wisp', 'embers', 'rubble'], default: 'slump', help: 'What is left of it when it dies' } },
  match: /^$/,
  draw: () => ({ defs: '', body: '' })
})

export const CREATURES: Record<string, CreatureTemplate> = Object.fromEntries(T.map((t) => [t.id, t]))
export const CREATURE_IDS = T.map((t) => t.id)

/** Frames drawn for the idle loop, and how fast they play. */
export const CREATURE_FRAMES = 12
export const CREATURE_FPS = 6

/** The picture's box is this much bigger than the squares it stands on (wings and tails spill over a little). */
export const CREATURE_SPREAD = 1.1

/** Is a value right for an option? Returns the reason it isn't, or null. */
export function checkOption(t: CreatureTemplate, key: string, v: unknown): string | null {
  const d = t.options[key]
  if (!d) return `${t.name} has no option "${key}". Options: ${Object.keys(t.options).join(', ') || 'none'}.`
  if (typeof d.default === 'boolean') return typeof v === 'boolean' ? null : `${key} is on/off (true or false).`
  if (typeof d.default === 'number') {
    if (typeof v !== 'number' || !Number.isFinite(v)) return `${key} is a number from ${d.min} to ${d.max}.`
    if (v < (d.min ?? -Infinity) || v > (d.max ?? Infinity)) return `${key} goes from ${d.min} to ${d.max}.`
    return null
  }
  return d.values?.includes(String(v)) ? null : `${key} is one of: ${d.values?.join(', ')}.`
}

/** The colours and options a recipe ends up with: template defaults, then the preset, then the GM's own. */
export function resolveCreature(r: { template: string; preset?: string; colors?: Record<string, string>; options?: Opts }): { t: CreatureTemplate; c: Colors; o: Opts } {
  const t = CREATURES[r.template]
  const o: Opts = Object.fromEntries(Object.entries(t.options).map(([k, d]) => [k, d.default]))
  Object.assign(o, t.defaultsFor?.(r.options ?? {}), r.options ?? {})
  const id = r.preset ?? t.presetFor?.(o) ?? t.defaultPreset
  const preset = t.presets[id] ?? t.presets[t.defaultPreset]
  o.preset = id
  return { t, c: { ...preset, ...(r.colors ?? {}) }, o }
}

/** Which template (and preset/options) suits a monster's name, if any. */
export function matchCreature(name: string): { template: string; preset?: string; options?: Opts } | null {
  // monsters whose names don't say what they look like; the ones drawn as people are the automatic sprite's business
  const own = namedLook(name)
  if (own) return own.template === 'person' ? null : own
  // more specific templates first (a "Giant Spider" is a spider, not a giant)
  const order = ['artifice', 'boat', 'vehicle', 'wyvern', 'giant-spider', 'eye-tyrant', 'tentacled-psion', 'frost-burrower', 'gelatinous-cube', 'owlbear', 'death-knight', 'mummy', 'lich', 'balor', 'tarrasque', 'flameskull', 'wisp', 'spirit', 'winged-lion', 'angel', 'mercenary-fiend', 'couatl', 'imp', 'devil', 'demon', 'genie', 'salamander', 'xorn', 'elemental', 'naga', 'hydra', 'yeti', 'troll', 'tentacle-horror', 'great-worm', 'werebeast', 'wildfolk', 'treant', 'legendary-beast', 'sea-beast', 'dinosaur', 'dragon', 'giant', 'great-beast', 'animal']
  for (const id of order) {
    const t = CREATURES[id]
    if (!t.match.test(name)) continue
    if (id === 'dragon' && /dragon ?(turtle|fly|born)/i.test(name)) continue
    const s = t.suggest?.(name) ?? {}
    return { template: id, ...(s.preset ? { preset: s.preset } : {}), ...(s.options && Object.keys(s.options).length ? { options: s.options } : {}) }
  }
  return null
}

/** The side colours of a base's rim (kept in step with SIDE_COLORS in tokenArt). */
const RIM: Record<string, string> = { party: '#d9a93a', ally: '#4f9a5a', neutral: '#8c8a82', enemy: '#b23a32' }

export const BASE_SHAPES = ['square', 'disc'] as const
export type BaseShape = (typeof BASE_SHAPES)[number]

/** Templates that stand, walk and fall as people do. */
export const isPerson = (template: string): boolean => template === 'person'

/** The base a sprite stands on: people stand on a round disc, monsters on a square (unless told otherwise). */
export function baseShapeOf(r: { template: string; baseShape?: string }): BaseShape {
  if (r.baseShape === 'disc' || r.baseShape === 'square') return r.baseShape
  return isPerson(r.template) || r.template === 'corpse' ? 'disc' : 'square'
}

/** A base's fill when the sprite has no base colour of its own: its rim's colour, muted, so its side shows and dark clothes stand out. */
export const softBase = (rim: string): string => mix(rim, '#6b6656', 0.55)
export const SOFT_BASE_ALPHA = 0.82

/** Templates drawn small inside their box, and how much to enlarge them. */
const FIGURE: Record<string, number> = { person: 1.3, mummy: 1.2, 'death-knight': 1.2, spirit: 1.15 }

/**
 * How much bigger than its template's own drawing a sprite stands on its base. People are drawn small inside their
 * box, so they are enlarged to read at table size; small folk stay smaller than humans. Riders already fill the box.
 */
export function figureScale(r: { template: string; mount?: unknown }, size?: string): number {
  const k = r.mount ? 1 : (FIGURE[r.template] ?? 1)
  return size === 'small' ? k * (isPerson(r.template) ? 0.78 : 0.85) : k
}

/** Where the badge sits on a base (in the 200 box): the lower right. */
export const BADGE_AT: Record<BaseShape, { x: number; y: number; r: number }> = {
  disc: { x: 158, y: 158, r: 14 },
  square: { x: 166, y: 166, r: 14 }
}

/**
 * A creature as one SVG. Colours must already be "#rrggbb". The picture is 200 × 200; with base the
 * base (a rounded square, or a disc for people) fills the middle (1 / CREATURE_SPREAD of it), as it
 * stands on the map. badge draws a symbol (in a 100 box) for the small disc at the base's lower right.
 * The map lays the picture down in parts: the figure turns, but its shadow always falls the same way and the
 * badge stays put. only: 'figure' (no shadow), 'shadow' or 'badge'.
 */
export function creatureSvg(
  r: { template: string; preset?: string; colors?: Record<string, string>; options?: Opts; side?: string; borderColor?: string; baseShape?: string; baseColor?: string; mount?: MountRecipe; parts?: DrawnPart[] },
  o: { phase?: number; base?: boolean; px?: number; badge?: (transform: string) => string; only?: 'figure' | 'shadow' | 'badge'; fallen?: FallenPose; bleed?: Bleed } = {}
): string {
  const { t, c, o: opts } = resolveCreature(r)
  const ph = ((o.phase ?? 0) % 1 + 1) % 1
  // The GM's own parts go round the template's drawing. A person falls without them: they are drawn for someone standing.
  const own = (phase: number, fallen = false): Drawn & { top?: string } => {
    const whole = t.draw(c, opts, phase)
    return r.parts && !(fallen && isPerson(t.id)) ? withParts(whole, drawParts(r.parts, phase, (s) => c[s] ?? (s.startsWith('#') ? s : '#7f7f7f'))) : whole
  }
  const drawn: Drawn & { top?: string } =
    o.only === 'badge' ? { defs: '', body: '', under: '' } : o.fallen ? fallenOf(r.parts && !isPerson(t.id) ? 'drawn' : t.id, c, opts, o.fallen, () => own(0, true), o.bleed) : own(ph)
  // A rider: its own drawing sits on a horse.
  const d = r.mount && o.only !== 'badge' ? (o.fallen ? fallenMounted(drawn, r.mount, o.fallen) : drawMounted(drawn, c, r.mount, ph)) : drawn
  const px = o.px ?? 200
  const svg = (inner: string): string => `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 200 200">${inner}</svg>`
  const shadow = `<filter id="cs-shadow" x="-20%" y="-20%" width="140%" height="140%"><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.55 0"/><feGaussianBlur stdDeviation="2.6"/></filter>`
  // A thin pale edge outside the solid parts (never under see-through ones), so dark figures stand out on any ground.
  const edge =
    `<filter id="cs-edge" x="-10%" y="-10%" width="120%" height="120%"><feComponentTransfer in="SourceAlpha" result="solid"><feFuncA type="linear" slope="5" intercept="-2"/></feComponentTransfer>` +
    `<feMorphology in="solid" operator="dilate" radius="1.5" result="wide"/><feFlood flood-color="#f4e7c4" flood-opacity="0.85"/><feComposite in2="wide" operator="in"/><feComposite in2="solid" operator="out" result="rim"/>` +
    `<feMerge><feMergeNode in="rim"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
  const figure = `<g filter="url(#cs-edge)">${d.body}</g>${drawn.top ?? ''}`
  const cast = `<g filter="url(#cs-shadow)">${d.shadow ?? d.body}</g>`
  if (o.only === 'figure') return svg(`<defs>${edge}${d.defs}</defs>${d.under ?? ''}${figure}`)
  if (o.only === 'shadow') return svg(`<defs>${shadow}${d.defs}</defs>${cast}`)
  let base = ''
  let badge = ''
  if (o.base || o.only) {
    const b = 200 / CREATURE_SPREAD
    const off = (200 - b) / 2
    const rim = r.borderColor ?? RIM[r.side ?? 'enemy'] ?? RIM.enemy
    const fill = r.baseColor ? `fill="${r.baseColor}" fill-opacity="0.6"` : `fill="${softBase(rim)}" fill-opacity="${SOFT_BASE_ALPHA}"`
    const shape = baseShapeOf(r)
    base =
      shape === 'disc'
        ? `<circle cx="100" cy="100" r="${b / 2 - 1}" ${fill} stroke="${rim}" stroke-width="${Math.max(2, b * 0.022)}"/>` +
          `<circle cx="100" cy="100" r="${b / 2 - 6}" fill="none" stroke="${rim}" stroke-width="0.8" stroke-opacity="0.6"/>`
        : `<rect x="${off + 1}" y="${off + 1}" width="${b - 2}" height="${b - 2}" rx="${b * 0.07}" ${fill} stroke="${rim}" stroke-width="${Math.max(2, b * 0.022)}"/>` +
          `<rect x="${off + 5}" y="${off + 5}" width="${b - 10}" height="${b - 10}" rx="${b * 0.05}" fill="none" stroke="${rim}" stroke-width="0.8" stroke-opacity="0.6"/>`
    if (o.badge) {
      const at = BADGE_AT[shape]
      // The badge sits over the drawing (a wing or a cloak may reach the corner).
      badge =
        `<circle cx="${at.x}" cy="${at.y}" r="${at.r}" fill="${r.baseColor ?? '#1a120b'}" stroke="${rim}" stroke-width="2.2"/>` +
        o.badge(`translate(${at.x} ${at.y}) scale(${(at.r * 1.3) / 100}) translate(-50 -50)`)
    }
  }
  // Only the badge (the map draws the base itself, and the badge must not turn with the creature).
  if (o.only === 'badge') return svg(badge)
  // The drawing fills the picture; where the map enlarges the figure, the base is smaller to match.
  const k = 1 / figureScale(r)
  const onBase = (s: string): string => (k === 1 || !s ? s : `<g transform="translate(100 100) scale(${k.toFixed(3)}) translate(-100 -100)">${s}</g>`)
  return svg(`<defs>${shadow}${edge}${d.defs}</defs>${onBase(base)}${d.under ?? ''}<g transform="translate(3 5)">${cast}</g>${figure}${onBase(badge)}`)
}
