/**
 * Animals: one template for the ordinary beasts that fill most encounters (wolves, bears, boars,
 * big cats, horses, rats, bats, birds, snakes, crocodiles, beetles) and the common ones about a farm, a house or a
 * wood (animalNames.ts knows them all by name), so every beast on the map gets a
 * sprite. Same style as the monsters: top-down, facing up (north), eyes and nose only at the front
 * edge, foreshortened. Every drawing here is original.
 */

import { both, light, wave, type Colors, type Drawn, type Opts } from './kit'
import { featherWing } from './celestials'
import { FOWL_KINDS, drawFowl, type FowlKind } from './fowl'
import { drawBat, drawBeetle, drawBird, drawFrog, drawHedgehog, drawSeal, drawSnake } from './smallBeasts'
import { LITTLE_KINDS, drawLittle, type LittleKind } from './littleLives'
import { QUAD_KINDS, drawQuadruped, horseFrame, type QuadKind } from './quadrupeds'

export { horseFrame }

export const ANIMAL_KINDS = [...QUAD_KINDS, 'bat', 'bird', 'snake', 'beetle', 'frog', 'hedgehog', 'seal', ...FOWL_KINDS, ...LITTLE_KINDS] as const
export type AnimalKind = (typeof ANIMAL_KINDS)[number]

export const ANIMAL_SLOTS: Record<string, string> = {
  body: 'Coat, hide or feathers (the main colour)',
  back: 'Darker back, saddle or wing tips',
  belly: 'Paler muzzle, chest or underside',
  mark: 'Stripes, spots, patches or bands; a sheep’s face and legs; a duck’s, goose’s or hen’s head and neck',
  claw: 'Claws, hooves, beak, tusks, horns',
  eye: 'Eyes',
  nose: 'Nose; a hen’s comb, a duck’s wing flash, a peacock’s train'
}

export const ANIMAL_PRESETS: Record<string, Colors> = {
  grey: { body: '#7a7670', back: '#4a4642', belly: '#c8c2b4', mark: '#2e2a26', claw: '#2a2420', eye: '#f0c040', nose: '#1a1614' },
  brown: { body: '#7a5232', back: '#4a301c', belly: '#c09a6c', mark: '#2e1e12', claw: '#2a2218', eye: '#e0a030', nose: '#1a1210' },
  black: { body: '#2e2a28', back: '#1c1a18', belly: '#5a524a', mark: '#121010', claw: '#c8c0b0', eye: '#ffcc3a', nose: '#0e0c0c' },
  white: { body: '#e4e0d8', back: '#c4beb2', belly: '#f8f6f0', mark: '#8a867e', claw: '#3a3430', eye: '#5aa8ff', nose: '#2a2624' },
  tawny: { body: '#c08a44', back: '#9a6a30', belly: '#ecd4a4', mark: '#2a1a10', claw: '#2a2218', eye: '#e8c040', nose: '#3a2218' },
  green: { body: '#4e6a3a', back: '#34482a', belly: '#a4b07a', mark: '#22301a', claw: '#d8d0b0', eye: '#e8d040', nose: '#1a2214' },
  bay: { body: '#7a3e1e', back: '#2a1a12', belly: '#a8643a', mark: '#1a1210', claw: '#2a2420', eye: '#3a2214', nose: '#2a1814' },
  sable: { body: '#3a3036', back: '#221c20', belly: '#6a5a62', mark: '#141012', claw: '#b8a898', eye: '#ff5a3a', nose: '#121010' },
  // horse coats (any animal may wear them)
  chestnut: { body: '#9a4a22', back: '#7a3818', belly: '#b8683a', mark: '#3a1a0e', claw: '#3a2a20', eye: '#2a1810', nose: '#3a2018' },
  dun: { body: '#b8996a', back: '#3a2a1c', belly: '#d4bc90', mark: '#2a1e14', claw: '#2a2420', eye: '#2a1c12', nose: '#2a1e18' },
  palomino: { body: '#d4a650', back: '#f0e6c8', belly: '#e8d0a0', mark: '#8a6a30', claw: '#4a3a2a', eye: '#2a1c10', nose: '#5a4030' },
  buckskin: { body: '#c89a5a', back: '#1e1814', belly: '#dcc090', mark: '#1a1410', claw: '#2a2420', eye: '#2a1c12', nose: '#2a1e18' },
  roan: { body: '#8a6a64', back: '#3a2a26', belly: '#b8a8a0', mark: '#4a3430', claw: '#2a2420', eye: '#2a1c12', nose: '#2a1e1c' },
  // farm and house
  holstein: { body: '#ece8de', back: '#d8d2c6', belly: '#f6f2ea', mark: '#26201e', claw: '#3a3028', eye: '#2a1c12', nose: '#b88a82' },
  'red-cow': { body: '#8a4424', back: '#6a3018', belly: '#e8dccb', mark: '#f0e8dc', claw: '#3a2c20', eye: '#2a1810', nose: '#a87a6c' },
  fawn: { body: '#b98a58', back: '#8a6038', belly: '#ecd8b4', mark: '#f4ecdc', claw: '#3a2c20', eye: '#2a1810', nose: '#3a2a24' },
  fleece: { body: '#e6dfcd', back: '#c8bea6', belly: '#f2ecdf', mark: '#3e342e', claw: '#2a2420', eye: '#d8a840', nose: '#1e1816' },
  'white-fleece': { body: '#ece6d8', back: '#cfc6b2', belly: '#f6f2e8', mark: '#dcd2c0', claw: '#4a4036', eye: '#c89a3a', nose: '#8a6a62' },
  'dark-fleece': { body: '#54483e', back: '#3a322c', belly: '#7a6c5e', mark: '#241e1a', claw: '#1e1a16', eye: '#d8a840', nose: '#141010' },
  pink: { body: '#e0a896', back: '#c88a7a', belly: '#f0c8b8', mark: '#4a3834', claw: '#6a4a40', eye: '#2a1c18', nose: '#d08478' },
  donkey: { body: '#8c847c', back: '#38302a', belly: '#dcd4c6', mark: '#38302a', claw: '#2a2420', eye: '#1e1612', nose: '#4a423c' },
  mule: { body: '#5a4032', back: '#2a1e18', belly: '#b89a7a', mark: '#2a1e18', claw: '#2a2420', eye: '#1e1410', nose: '#3a2a22' },
  sandy: { body: '#c49c66', back: '#8a6438', belly: '#e4cca0', mark: '#7a5630', claw: '#5a4632', eye: '#2a1a10', nose: '#5a4030' },
  ginger: { body: '#cc7c3a', back: '#a85c24', belly: '#f4e2c6', mark: '#94481a', claw: '#e8dccb', eye: '#7ac05a', nose: '#d08a7a' },
  tabby: { body: '#8a7a68', back: '#5a4c3e', belly: '#dcd0bc', mark: '#362c24', claw: '#e0d8c8', eye: '#a8c84a', nose: '#b87a6c' },
  calico: { body: '#eee8dc', back: '#d08038', belly: '#faf6ee', mark: '#2e2622', claw: '#e8dccb', eye: '#c8a83a', nose: '#d8948a' },
  collie: { body: '#2a2524', back: '#161312', belly: '#f0ebe0', mark: '#b0703a', claw: '#2a2420', eye: '#a8703a', nose: '#0e0c0c' },
  // woods and fields
  red: { body: '#c4622a', back: '#9a4618', belly: '#f6ecdc', mark: '#2a1a14', claw: '#1e1612', eye: '#e8b040', nose: '#14100e' },
  russet: { body: '#a4663a', back: '#7a4524', belly: '#f0e6d2', mark: '#f0e6d2', claw: '#241c16', eye: '#2a1a10', nose: '#1e1612' },
  hare: { body: '#9c7e5a', back: '#6a4e34', belly: '#f2eadc', mark: '#5a4430', claw: '#3a2e24', eye: '#4a2c18', nose: '#b87a70' },
  hedgehog: { body: '#5a4636', back: '#3a2c22', belly: '#c0a47e', mark: '#2a201a', claw: '#2a2018', eye: '#1c1410', nose: '#14100e' },
  raccoon: { body: '#8a847c', back: '#5a544e', belly: '#e4ded2', mark: '#1e1a18', claw: '#2a2420', eye: '#2a1c14', nose: '#14100e' },
  skunk: { body: '#2a2626', back: '#161414', belly: '#4a4442', mark: '#f0ece2', claw: '#c8beae', eye: '#3a2418', nose: '#0e0c0c' },
  seal: { body: '#8a9096', back: '#5e646a', belly: '#c8ccce', mark: '#4a5056', claw: '#2a2a2a', eye: '#241a16', nose: '#1a1818' },
  // ducks, geese, hens and other birds on the ground
  mallard: { body: '#b4aca0', back: '#7e6a56', belly: '#6e3e28', mark: '#1f6a44', claw: '#d8b43a', eye: '#2a1c10', nose: '#2c5aa8' },
  speckled: { body: '#a08058', back: '#6e5236', belly: '#c4a478', mark: '#94754e', claw: '#c88a3a', eye: '#2a1c10', nose: '#b8342a' },
  'farm-white': { body: '#efebe0', back: '#dcd6c8', belly: '#f8f5ec', mark: '#f2eee4', claw: '#e8902e', eye: '#3a78b8', nose: '#c8342a' },
  greylag: { body: '#978c7e', back: '#6e6458', belly: '#bcb2a2', mark: '#8c8072', claw: '#e08e42', eye: '#3a2416', nose: '#5a5248' },
  'red-hen': { body: '#a8562e', back: '#84401e', belly: '#c47c48', mark: '#b8662e', claw: '#d8a840', eye: '#e08a2a', nose: '#cc2a20' },
  'black-hen': { body: '#2e2c30', back: '#1e1e24', belly: '#3e3a3e', mark: '#2a282c', claw: '#8a7a5a', eye: '#d87a2a', nose: '#cc2a20' },
  cockerel: { body: '#7a2c16', back: '#a8481c', belly: '#1f4a42', mark: '#e09c34', claw: '#d8a840', eye: '#e0782a', nose: '#d4261c' },
  turkey: { body: '#5a3e28', back: '#33251a', belly: '#7a5636', mark: '#7c9cb8', claw: '#d0b888', eye: '#2a1c10', nose: '#c8322a' },
  peacock: { body: '#1e5c9c', back: '#a89468', belly: '#2a78bc', mark: '#1c4e96', claw: '#b8b098', eye: '#2a1c10', nose: '#2c7a4e' },
  pigeon: { body: '#8f99a6', back: '#a8b0ba', belly: '#7c7488', mark: '#5e6a7a', claw: '#6a6058', eye: '#e07a2a', nose: '#4a9272' },
  gull: { body: '#f0eee6', back: '#98a4ae', belly: '#f8f6f0', mark: '#f2f0ea', claw: '#e0b034', eye: '#d8b83a', nose: '#e0b034' },
  sparrow: { body: '#a07a52', back: '#74502f', belly: '#cbb593', mark: '#8a5c36', claw: '#4a3c30', eye: '#1e1410', nose: '#4a3c30' },
  robin: { body: '#8a7658', back: '#6c5a40', belly: '#d4602a', mark: '#bc6430', claw: '#3e342a', eye: '#1e1410', nose: '#3e342a' },
  // from far lands
  giraffe: { body: '#e4c48a', back: '#c89a58', belly: '#f2e4c4', mark: '#94562a', claw: '#3a2c20', eye: '#2a1a10', nose: '#4a3626' },
  zebra: { body: '#eeeae0', back: '#2a2624', belly: '#f8f5ee', mark: '#1e1a1a', claw: '#2a2420', eye: '#1e1410', nose: '#2a2422' },
  panda: { body: '#eeebe2', back: '#d8d4c8', belly: '#f8f6f0', mark: '#24211f', claw: '#1c1816', eye: '#1a1210', nose: '#141010' },
  lemur: { body: '#94908a', back: '#6e6a66', belly: '#ece8de', mark: '#24201e', claw: '#2a2420', eye: '#e89a2a', nose: '#141010' },
  anteater: { body: '#6e6258', back: '#38302a', belly: '#d8cebc', mark: '#1e1a18', claw: '#d0c4aa', eye: '#1c1410', nose: '#1a1614' },
  mole: { body: '#46403e', back: '#2e2a28', belly: '#6a605a', mark: '#1e1a18', claw: '#ecd8c8', eye: '#0e0c0c', nose: '#d89a90' },
  newt: { body: '#3e4a34', back: '#26301f', belly: '#e0822e', mark: '#1c2416', claw: '#c8a05a', eye: '#e8c040', nose: '#1a2214' },
  ostrich: { body: '#2c2828', back: '#1e1a1a', belly: '#4a4242', mark: '#d8a898', claw: '#d0a890', eye: '#2a1a10', nose: '#b87a6a' },
  emu: { body: '#6e5a46', back: '#4a3a2c', belly: '#8a7458', mark: '#5a7484', claw: '#3e3630', eye: '#c86a2a', nose: '#3a3430' },
  'axe-beak': { body: '#8a5a34', back: '#5e3a20', belly: '#b08050', mark: '#a86a3a', claw: '#d8a848', eye: '#e8a02a', nose: '#8a3a22' },
  heron: { body: '#8494a4', back: '#66788a', belly: '#dfe2e2', mark: '#e4e6e6', claw: '#dca43e', eye: '#e8c840', nose: '#26262e' },
  crane: { body: '#b4b8bc', back: '#8e949a', belly: '#d8dadc', mark: '#3a3c42', claw: '#6e6a56', eye: '#d8822a', nose: '#c8322a' },
  stork: { body: '#f0ede4', back: '#2a2a30', belly: '#f8f6ee', mark: '#f2efe6', claw: '#d8442a', eye: '#1e1410', nose: '#1e1410' },
  flamingo: { body: '#f0a09c', back: '#e47c7c', belly: '#f8c0b8', mark: '#f0a8a2', claw: '#3a2a2c', eye: '#e8d060', nose: '#3a2a2c' },
  pelican: { body: '#f0ede2', back: '#d8d6cc', belly: '#f8f6ec', mark: '#f4eed8', claw: '#e8a83e', eye: '#2a1c10', nose: '#e88a3a' },
  penguin: { body: '#2a2e38', back: '#22262e', belly: '#ece8dc', mark: '#1e2028', claw: '#e08a3a', eye: '#8a4a2a', nose: '#e8b03a' },
  macaw: { body: '#c8322a', back: '#2a5ca8', belly: '#f0e8d8', mark: '#cc3428', claw: '#2e2a28', eye: '#e8d8a0', nose: '#e8b83a' },
  'green-parrot': { body: '#4a9a3a', back: '#2e7a34', belly: '#d8d850', mark: '#52a43e', claw: '#d8c8a0', eye: '#e08a2a', nose: '#c8322a' },
  cockatoo: { body: '#f0eee6', back: '#dcdad0', belly: '#f0dc78', mark: '#f4f2ea', claw: '#3e3a38', eye: '#1e1410', nose: '#f0d050' },
  // little lives: wings are the body colour, their borders the marking
  monarch: { body: '#e08a2a', back: '#2a1a14', belly: '#f4c860', mark: '#1e1614', claw: '#1e1614', eye: '#1e1614', nose: '#f4f0e4' },
  'blue-butterfly': { body: '#4a90d8', back: '#2a2a3a', belly: '#a8d8f4', mark: '#1c2444', claw: '#1c1c2a', eye: '#1c1c2a', nose: '#f0f4f8' },
  'white-butterfly': { body: '#f0ece0', back: '#4a443c', belly: '#fbf9f2', mark: '#6a645a', claw: '#3a342e', eye: '#2a2420', nose: '#5a544a' },
  moth: { body: '#a48c6c', back: '#7a644a', belly: '#d4c2a0', mark: '#5a4632', claw: '#4a3a2a', eye: '#1e1410', nose: '#2e241c' },
  firefly: { body: '#3a2e24', back: '#c8452e', belly: '#f0ff78', mark: '#221a14', claw: '#221a14', eye: '#120e0c', nose: '#f4ffa0' },
  locust: { body: '#9a9a44', back: '#74702e', belly: '#c8c078', mark: '#4a4a20', claw: '#6a5a2a', eye: '#4a2a1a', nose: '#d8d0a0' },
  ray: { body: '#5e6a72', back: '#46525a', belly: '#a8b4b8', mark: '#34404a', claw: '#d8d0b8', eye: '#e8c850', nose: '#7ab0c8' },
  starfish: { body: '#d8643a', back: '#a84424', belly: '#f0a878', mark: '#f4c8a0', claw: '#8a3418', eye: '#8a3418', nose: '#f4c8a0' },
  clam: { body: '#b8a888', back: '#8a7a60', belly: '#e0d4b8', mark: '#4a3ea0', claw: '#6a5c46', eye: '#3ac0c0', nose: '#7a5ad0' }
}

/** Which preset each kind starts with. */
export const ANIMAL_DEFAULT_PRESET: Record<AnimalKind, string> = {
  wolf: 'grey', dog: 'brown', bear: 'brown', boar: 'brown', cat: 'tawny', horse: 'bay', rat: 'grey',
  bat: 'sable', bird: 'brown', snake: 'green', crocodile: 'green', beetle: 'black', badger: 'grey', weasel: 'brown', frog: 'green',
  sheepdog: 'collie', terrier: 'sandy', 'house-cat': 'tabby', cow: 'red-cow', sheep: 'fleece', goat: 'white-fleece', pig: 'pink', donkey: 'donkey',
  deer: 'russet', camel: 'sandy', fox: 'red', rabbit: 'hare', squirrel: 'red', raccoon: 'raccoon', skunk: 'skunk', beaver: 'bay',
  hedgehog: 'hedgehog', seal: 'seal', duck: 'mallard', goose: 'farm-white', swan: 'farm-white', hen: 'red-hen', rooster: 'cockerel',
  turkey: 'turkey', peacock: 'peacock', pigeon: 'pigeon', songbird: 'sparrow',
  giraffe: 'giraffe', kangaroo: 'sandy', panda: 'panda', lemur: 'lemur', sloth: 'hare', anteater: 'anteater', armadillo: 'sandy', mole: 'mole',
  ostrich: 'ostrich', heron: 'heron', pelican: 'pelican', penguin: 'penguin', parrot: 'macaw',
  butterfly: 'monarch', moth: 'moth', firefly: 'firefly', locust: 'locust', ray: 'ray', starfish: 'starfish', clam: 'clam'
}

/** What a kind has unless told otherwise: a cow's and a goat's horns, a tabby's stripes. */
export function animalDefaults(o: Opts): Opts {
  if (o.kind === 'cow') return { horns: 'horns' }
  if (o.kind === 'goat') return { horns: 'swept' }
  if (o.kind === 'house-cat' && (!o.preset || o.preset === 'tabby')) return { markings: 'stripes' }
  return {}
}

export const ANIMAL_OPTIONS = {
  kind: { values: ANIMAL_KINDS, default: 'wolf', help: 'What animal. The less obvious: cat (lion, panther, tiger) or house-cat; dog (hound), sheepdog, terrier; cow (ox, bull); donkey (mule too); deer (elk); bird (flying: hawk, raven, owl) or pigeon (gull too), songbird, duck, goose, swan, hen, rooster on the ground; weasel (stoat, otter, meerkat); frog (toad); ostrich (emu, axe beak), heron (crane, stork, flamingo)' },
  markings: {
    values: ['none', 'stripes', 'spots', 'saddle', 'blaze', 'socks', 'pinto', 'piebald', 'dapple', 'appaloosa', 'patches', 'dots'],
    default: 'none',
    help: 'Coat markings: tiger stripes, leopard spots, a dark saddle; horses: blaze (white face stripe), socks (white legs), pinto (white patches), piebald (white patches on a black coat), dapple (pale rings), appaloosa (spotted white rump); patches (a dairy cow, a spotted pig, a calico cat); dots (a fawn)'
  },
  mane: { values: undefined, default: false, help: 'A mane (lion, horse); horses always show one' },
  horns: { values: ['none', 'antlers', 'horns', 'curled', 'swept', 'unicorn'], default: 'none', help: 'Antlers (elk, deer), horns (a bull), curled (a ram), swept (a goat) or one long unicorn horn on a hoofed animal' },
  wings: { values: undefined, default: false, help: 'Great feathered wings on a horse (a pegasus)' },
  saddle: { values: undefined, default: false, help: 'A riding saddle and harness (a warhorse, a mount)' },
  pack: { values: undefined, default: false, help: 'Loaded for a journey: a blanket, baskets and a bedroll (a pack mule)' },
  dire: { values: undefined, default: false, help: 'Dire: shaggier, spikier, scarred' },
  glow: { values: undefined, default: false, help: 'Glowing eyes (a hell hound, a fey beast)' }
}

const QUADS = new Set<string>(QUAD_KINDS)
const FOWL = new Set<string>(FOWL_KINDS)
const LITTLE = new Set<string>(LITTLE_KINDS)

export function drawAnimal(c: Colors, o: Opts, phase: number): Drawn {
  const kind = String(o.kind ?? 'wolf') as AnimalKind
  if (kind === 'bat') return drawBat(c, o, phase)
  if (kind === 'bird') return drawBird(c, o, phase)
  if (kind === 'snake') return drawSnake(c, o, phase)
  if (kind === 'beetle') return drawBeetle(c, o, phase)
  if (kind === 'frog') return drawFrog(c, o, phase)
  if (kind === 'hedgehog') return drawHedgehog(c, o, phase)
  if (kind === 'seal') return drawSeal(c, o, phase)
  if (LITTLE.has(kind)) return drawLittle(kind as LittleKind, c, o, phase)
  if (FOWL.has(kind)) return drawFowl(kind as FowlKind, c, o, phase)
  const d = drawQuadruped((QUADS.has(kind) ? kind : 'wolf') as QuadKind, c, o, phase)
  // a pegasus: great feathered wings spread from the withers
  if (kind === 'horse' && o.wings === true) {
    const k = 0.06 * wave(phase)
    const wings = both(featherWing({ sh: [93, WITHERS_Y], ang: Math.PI + 0.25 + k, len: 40, fill: light(c.body, 0.1), shade: c.body, edge: light(c.body, 0.3) }))
    return { ...d, body: d.body + wings, shadow: (d.shadow ?? d.body) + wings }
  }
  return d
}

/** Where a horse's withers sit (in the 200 box), for a pegasus's wings. */
const WITHERS_Y = 80
