/**
 * Furniture and dressing for battlemaps (the `object` map shape). Each entry gives the default
 * footprint in squares and what it does to sight: `box` blocks along its footprint, `round` blocks
 * a smaller circle in the middle (a tree trunk, a pillar), `none` doesn't block. All drawings are the
 * app's own (src/renderer/src/mapObjects.ts).
 */

export interface ObjectDef {
  w: number
  h: number
  blocks: 'none' | 'box' | 'round'
  /** For round blockers: the blocking radius as a share of the footprint's half-size. */
  core?: number
  /** Counts as difficult terrain (shown in the GM's room key). */
  difficult?: boolean
  /** Can carry a link to another scene (stairs and the like). */
  link?: boolean
  /** Stands against a wall: when its footprint is smaller than its squares, it sits at the back. */
  back?: boolean
  /** Short words for the GM. */
  about: string
  /** Height in feet for cover and sight, when it isn't the usual. */
  tall?: number
  /** low: it lies on the floor and other things may stand on it. fixed: it goes exactly where it is put. */
  lies?: 'low' | 'fixed'
  /** At home in deep water. */
  wet?: boolean
  /** Only found under the open sky. */
  outdoors?: boolean
  /** How it stands on the raised map (raise.ts); left out: it lies flat. */
  stand?: Stand
  /** It shines by itself: colour (0 to 1), reach in squares, strength. */
  shines?: { color: [number, number, number]; r: number; power: number; flame?: boolean }
}

export interface Stand {
  /** Top and bottom, in squares. */
  z: number
  from?: number
  /**
   * solid: the same all the way up. dome: rounded over the top. ridge: to a ridge along its length. cone: to a point.
   * crown: a tree's leaves, on a trunk. sail: only its top, on a pole.
   */
  form: 'solid' | 'dome' | 'ridge' | 'cone' | 'crown' | 'sail'
  /** Thickness of the trunk or pole, in squares. */
  trunk?: number
}
export const stands = (z: number, form: Stand['form'] = 'solid', more: Partial<Stand> = {}): Stand => ({ z, form, ...more })
const FLAME: [number, number, number] = [1, 0.62, 0.3]

export const OBJECT_DEFS = {
  // Indoors: furniture
  table: { w: 2, h: 1, blocks: 'none', about: 'a long table' },
  'round-table': { w: 1, h: 1, blocks: 'none', about: 'a round table' },
  chair: { w: 0.5, h: 0.5, blocks: 'none', about: 'a chair' },
  bench: { w: 2, h: 0.5, blocks: 'none', about: 'a bench' },
  bed: { back: true, w: 1, h: 2, blocks: 'none', about: 'a bed' },
  chest: { back: true, w: 1, h: 0.6, blocks: 'none', about: 'a chest' },
  barrel: { w: 0.8, h: 0.8, blocks: 'none', about: 'a barrel' },
  crate: { w: 0.8, h: 0.8, blocks: 'none', about: 'a crate' },
  shelf: { back: true, w: 2, h: 0.5, blocks: 'none', about: 'shelves' },
  bookcase: { back: true, w: 2, h: 0.5, blocks: 'box', about: 'a tall bookcase' },
  counter: { w: 3, h: 1, blocks: 'none', about: 'a bar counter' },
  hearth: { back: true, w: 2, h: 1, blocks: 'none', about: 'a hearth' },
  brazier: { w: 0.8, h: 0.8, blocks: 'none', about: 'a brazier' },
  altar: { back: true, w: 2, h: 1, blocks: 'none', about: 'an altar' },
  statue: { back: true, w: 1, h: 1, blocks: 'round', core: 0.7, about: 'a statue' },
  pillar: { w: 1, h: 1, blocks: 'round', core: 0.8, about: 'a pillar' },
  sarcophagus: { back: true, w: 1, h: 2, blocks: 'none', about: 'a stone sarcophagus' },
  coffin: { back: true, w: 0.8, h: 2, blocks: 'none', about: 'a coffin' },
  well: { w: 1, h: 1, blocks: 'none', about: 'a well' },
  rug: { w: 2, h: 3, blocks: 'none', about: 'a rug' },
  'weapon-rack': { back: true, w: 2, h: 0.5, blocks: 'none', about: 'a weapon rack' },
  cage: { w: 1, h: 1, blocks: 'none', about: 'an iron cage' },
  anvil: { back: true, w: 1, h: 0.6, blocks: 'none', about: 'an anvil' },
  // Ways up and down
  'stairs-down': { back: true, w: 1, h: 2, blocks: 'none', link: true, about: 'stairs going down' },
  'stairs-up': { back: true, w: 1, h: 2, blocks: 'none', link: true, about: 'stairs going up' },
  ladder: { w: 1, h: 1, blocks: 'none', link: true, about: 'a ladder' },
  trapdoor: { w: 1, h: 1, blocks: 'none', link: true, about: 'a trapdoor' },
  // Dungeon and cave clutter
  rubble: { w: 1, h: 1, blocks: 'none', difficult: true, about: 'rubble' },
  bones: { w: 1, h: 1, blocks: 'none', about: 'scattered bones' },
  cobwebs: { w: 1, h: 1, blocks: 'none', about: 'cobwebs' },
  stalagmite: { w: 1, h: 1, blocks: 'round', core: 0.6, about: 'a stalagmite' },
  mushrooms: { w: 1, h: 1, blocks: 'none', about: 'a patch of cave mushrooms' },
  crystals: { w: 1, h: 1, blocks: 'none', about: 'glowing crystals' },
  campfire: { w: 1, h: 1, blocks: 'none', about: 'a campfire' },
  // Outdoors
  tree: { w: 2, h: 2, blocks: 'round', core: 0.28, about: 'a broadleaf tree' },
  pine: { w: 2, h: 2, blocks: 'round', core: 0.24, about: 'a pine tree' },
  'dead-tree': { w: 2, h: 2, blocks: 'round', core: 0.22, about: 'a dead tree' },
  bush: { w: 1, h: 1, blocks: 'none', difficult: true, about: 'a bush' },
  boulder: { w: 1, h: 1, blocks: 'round', core: 0.85, about: 'a boulder' },
  stone: { w: 0.5, h: 0.5, blocks: 'none', about: 'a stone' },
  log: { w: 2, h: 0.6, blocks: 'none', difficult: true, about: 'a fallen log' },
  stump: { w: 0.7, h: 0.7, blocks: 'none', about: 'a stump' },
  reeds: { w: 1, h: 1, blocks: 'none', difficult: true, about: 'reeds' },
  flowers: { w: 1, h: 1, blocks: 'none', about: 'wild flowers' },
  tent: { w: 2, h: 2, blocks: 'box', about: 'a tent' },
  cart: { w: 1, h: 2, blocks: 'none', about: 'a cart' },
  stall: { w: 2, h: 1, blocks: 'none', about: 'a market stall' },
  haystack: { w: 1, h: 1, blocks: 'round', core: 0.8, about: 'a haystack' },
  grave: { w: 0.8, h: 1.6, blocks: 'none', about: 'a grave' },
  signpost: { w: 0.5, h: 0.5, blocks: 'none', about: 'a signpost' },
  woodpile: { back: true, w: 1, h: 0.6, blocks: 'none', about: 'a woodpile' },
  // Streets, water and yards (2026-12-22)
  fountain: { w: 2, h: 2, blocks: 'none', about: 'a fountain' },
  throne: { back: true, w: 1, h: 1, blocks: 'none', about: 'a high seat' },
  desk: { w: 2, h: 1, blocks: 'none', about: 'a writing desk' },
  rowboat: { w: 1, h: 3, blocks: 'none', about: 'a rowing boat' },
  mast: { w: 1, h: 1, blocks: 'round', core: 0.4, about: 'a mast' },
  'ship-wheel': { w: 1, h: 1, blocks: 'none', about: "the ship's wheel" },
  hatch: { w: 1, h: 1, blocks: 'none', link: true, about: 'a deck hatch' },
  crane: { w: 1, h: 2, blocks: 'none', about: 'a loading crane' },
  'rope-coil': { w: 0.6, h: 0.6, blocks: 'none', about: 'a coil of rope' },
  post: { w: 0.4, h: 0.4, blocks: 'none', about: 'a mooring post' },
  'lamp-post': { w: 0.5, h: 0.5, blocks: 'none', about: 'a street lamp' },
  grate: { w: 1, h: 1, blocks: 'none', link: true, about: 'a drain with an iron grate' },
  cactus: { w: 1, h: 1, blocks: 'none', difficult: true, about: 'a cactus' },
  dummy: { w: 0.8, h: 0.8, blocks: 'none', about: 'a training dummy' },
  // Rooms (2026-12-29)
  wardrobe: { back: true, w: 1.5, h: 0.7, blocks: 'none', tall: 6, stand: stands(1), about: 'a wardrobe' },
  cupboard: { back: true, w: 1, h: 0.6, blocks: 'none', stand: stands(0.55), about: 'a cupboard' },
  'bunk-bed': { back: true, w: 1, h: 2, blocks: 'none', stand: stands(0.75), about: 'a bunk bed' },
  bathtub: { w: 1, h: 1.8, blocks: 'none', stand: stands(0.34), about: 'a bathtub' },
  stove: { back: true, w: 1, h: 0.9, blocks: 'none', stand: stands(0.6), shines: { color: FLAME, r: 2.5, power: 0.5, flame: true }, about: 'an iron stove' },
  cauldron: { w: 0.9, h: 0.9, blocks: 'none', stand: stands(0.42), shines: { color: FLAME, r: 2.6, power: 0.55, flame: true }, about: 'a cauldron over a fire' },
  candelabra: { w: 0.6, h: 0.6, blocks: 'none', stand: stands(0.85), shines: { color: [1, 0.78, 0.46], r: 3.4, power: 0.7, flame: true }, about: 'a candelabra' },
  screen: { w: 2, h: 0.3, blocks: 'box', tall: 6, stand: stands(0.85), about: 'a folding screen' },
  mirror: { back: true, w: 1, h: 0.35, blocks: 'none', stand: stands(0.9), about: 'a tall mirror' },
  harp: { w: 0.8, h: 0.8, blocks: 'none', stand: stands(0.8), about: 'a harp' },
  organ: { back: true, w: 3, h: 1, blocks: 'box', tall: 12, stand: stands(1.2), about: 'a pipe organ' },
  'keg-rack': { back: true, w: 2, h: 0.8, blocks: 'none', stand: stands(0.7), about: 'a rack of kegs' },
  sacks: { w: 1, h: 0.8, blocks: 'none', stand: stands(0.28), about: 'a heap of sacks' },
  baskets: { w: 0.9, h: 0.8, blocks: 'none', stand: stands(0.24), about: 'baskets of goods' },
  pots: { w: 0.9, h: 0.8, blocks: 'none', stand: stands(0.34), about: 'clay pots' },
  'potted-plant': { w: 0.7, h: 0.7, blocks: 'none', stand: stands(0.6, 'dome'), about: 'a plant in a pot' },
  banner: { back: true, w: 0.9, h: 0.25, blocks: 'none', lies: 'low', stand: stands(1.15, 'sail', { from: 1.0, trunk: 0.03 }), about: 'a hanging banner' },
  lectern: { w: 0.7, h: 0.6, blocks: 'none', stand: stands(0.5), about: 'a lectern with an open book' },
  pew: { w: 3, h: 0.6, blocks: 'none', stand: stands(0.38), about: 'a pew' },
  gong: { back: true, w: 1, h: 0.4, blocks: 'none', stand: stands(0.85), about: 'a gong' },
  bell: { w: 1, h: 1, blocks: 'none', stand: stands(0.8, 'dome'), about: 'a great bell' },
  // Work
  workbench: { back: true, w: 2, h: 0.8, blocks: 'none', stand: stands(0.42), about: 'a workbench with tools' },
  forge: { back: true, w: 2, h: 1.2, blocks: 'none', stand: stands(0.5), shines: { color: [1, 0.52, 0.2], r: 5, power: 0.95, flame: true }, about: 'a forge with bellows' },
  kiln: { w: 1.6, h: 1.6, blocks: 'box', tall: 6, stand: stands(0.9, 'dome'), shines: { color: FLAME, r: 2.5, power: 0.6, flame: true }, about: 'a kiln' },
  grindstone: { w: 0.9, h: 0.6, blocks: 'none', stand: stands(0.42), about: 'a grindstone' },
  loom: { w: 1.4, h: 1, blocks: 'none', stand: stands(0.75), about: 'a loom' },
  'alchemy-table': { w: 2, h: 0.9, blocks: 'none', stand: stands(0.42), about: 'a table of flasks and burners' },
  gears: { w: 1.6, h: 1.6, blocks: 'none', stand: stands(0.35), about: 'great gears' },
  lever: { w: 0.5, h: 0.5, blocks: 'none', stand: stands(0.35), about: 'a lever' },
  // War and justice
  ballista: { w: 2, h: 2, blocks: 'none', stand: stands(0.5), about: 'a ballista' },
  catapult: { w: 2, h: 3, blocks: 'none', stand: stands(0.6), about: 'a catapult' },
  cannon: { w: 1, h: 2, blocks: 'none', stand: stands(0.42), about: 'a cannon' },
  ram: { w: 1.6, h: 3, blocks: 'none', stand: stands(0.55), about: 'a battering ram' },
  barricade: { w: 2, h: 0.8, blocks: 'none', difficult: true, stand: stands(0.45), about: 'a barricade' },
  sandbags: { w: 2, h: 0.6, blocks: 'none', difficult: true, stand: stands(0.36), about: 'a wall of sandbags' },
  spikes: { w: 2, h: 0.8, blocks: 'none', difficult: true, stand: stands(0.35), about: 'a row of sharpened stakes' },
  target: { w: 0.9, h: 0.5, blocks: 'none', stand: stands(0.7), about: 'an archery target' },
  gallows: { w: 2, h: 1.6, blocks: 'none', stand: stands(0.3), about: 'a gallows' },
  stocks: { w: 1.2, h: 0.5, blocks: 'none', stand: stands(0.55), about: 'stocks' },
  rack: { w: 1, h: 2, blocks: 'none', stand: stands(0.36), about: 'a torture rack' },
  // Holy, magic and old stones
  obelisk: { w: 1, h: 1, blocks: 'round', core: 0.7, tall: 20, stand: stands(1.6, 'cone'), about: 'an obelisk' },
  'standing-stone': { w: 1, h: 0.7, blocks: 'box', tall: 9, stand: stands(1.05), about: 'a standing stone' },
  shrine: { back: true, w: 1, h: 0.8, blocks: 'none', stand: stands(0.7), about: 'a small shrine' },
  pedestal: { w: 0.7, h: 0.7, blocks: 'none', stand: stands(0.45), about: 'a pedestal' },
  orb: { w: 0.8, h: 0.8, blocks: 'none', stand: stands(0.6, 'dome'), shines: { color: [0.55, 0.6, 1], r: 3.2, power: 0.65 }, about: 'a glowing orb on a stand' },
  'magic-circle': { w: 3, h: 3, blocks: 'none', lies: 'low', shines: { color: [0.5, 0.65, 1], r: 3, power: 0.45 }, about: 'a magic circle' },
  portal: { w: 2, h: 0.8, blocks: 'none', link: true, stand: stands(1.2), shines: { color: [0.62, 0.45, 1], r: 4.5, power: 0.8 }, about: 'a portal' },
  pyre: { w: 2, h: 2, blocks: 'none', stand: stands(0.4), shines: { color: [1, 0.55, 0.22], r: 7, power: 1, flame: true }, about: 'a burning pyre' },
  'broken-pillar': { w: 1, h: 1, blocks: 'none', difficult: true, stand: stands(0.42), about: 'the stump of a pillar' },
  'fallen-pillar': { w: 1, h: 3, blocks: 'none', difficult: true, stand: stands(0.4), about: 'a fallen pillar' },
  // Farms, roads and yards
  wagon: { w: 2, h: 3, blocks: 'none', stand: stands(0.5), about: 'a wagon' },
  carriage: { w: 2, h: 3, blocks: 'box', tall: 8, stand: stands(0.95), about: 'a carriage' },
  wheelbarrow: { w: 0.7, h: 1.2, blocks: 'none', stand: stands(0.28), about: 'a wheelbarrow' },
  trough: { w: 2, h: 0.7, blocks: 'none', stand: stands(0.24), about: 'a water trough' },
  'hay-bale': { w: 1, h: 0.7, blocks: 'none', stand: stands(0.36), about: 'a hay bale' },
  scarecrow: { w: 1, h: 0.7, blocks: 'none', outdoors: true, stand: stands(0.85, 'sail', { from: 0.75, trunk: 0.05 }), about: 'a scarecrow' },
  beehive: { w: 0.7, h: 0.7, blocks: 'none', outdoors: true, stand: stands(0.45, 'dome'), about: 'a beehive' },
  'hitching-post': { w: 2, h: 0.4, blocks: 'none', stand: stands(0.42), about: 'a hitching post' },
  planter: { w: 2, h: 0.8, blocks: 'none', stand: stands(0.28), about: 'a bed of herbs' },
  // Plants
  palm: { w: 2, h: 2, blocks: 'round', core: 0.16, tall: 30, outdoors: true, stand: stands(1.9, 'sail', { from: 1.7, trunk: 0.11 }), about: 'a palm tree' },
  willow: { w: 3, h: 3, blocks: 'round', core: 0.2, tall: 30, outdoors: true, stand: stands(1.9, 'crown', { from: 0.6, trunk: 0.18 }), about: 'a willow' },
  birch: { w: 2, h: 2, blocks: 'round', core: 0.18, tall: 35, outdoors: true, stand: stands(2.2, 'crown', { from: 0.9, trunk: 0.1 }), about: 'a birch' },
  'autumn-tree': { w: 2, h: 2, blocks: 'round', core: 0.28, tall: 30, outdoors: true, stand: stands(2.1, 'crown', { from: 0.8, trunk: 0.17 }), about: 'a tree in autumn colours' },
  'blossom-tree': { w: 2, h: 2, blocks: 'round', core: 0.24, tall: 20, outdoors: true, stand: stands(1.8, 'crown', { from: 0.7, trunk: 0.14 }), about: 'a tree in blossom' },
  'fallen-tree': { w: 4, h: 1.4, blocks: 'none', difficult: true, stand: stands(0.38), about: 'a fallen tree' },
  ferns: { w: 1, h: 1, blocks: 'none', difficult: true, lies: 'low', stand: stands(0.2), about: 'ferns' },
  bamboo: { w: 1, h: 1, blocks: 'none', difficult: true, outdoors: true, stand: stands(1.2), about: 'bamboo' },
  'giant-mushroom': { w: 2, h: 2, blocks: 'round', core: 0.24, tall: 12, stand: stands(1.35, 'crown', { from: 0.9, trunk: 0.2 }), about: 'a giant mushroom' },
  'lily-pads': { w: 1, h: 1, blocks: 'none', lies: 'low', wet: true, about: 'lily pads' },
  seaweed: { w: 1, h: 1, blocks: 'none', lies: 'low', wet: true, about: 'seaweed' },
  // Rocks
  rocks: { w: 1.6, h: 1.2, blocks: 'none', difficult: true, wet: true, stand: stands(0.3, 'dome'), about: 'a cluster of rocks' },
  'rock-spire': { w: 1.4, h: 1.4, blocks: 'round', core: 0.75, tall: 20, wet: true, stand: stands(1.5, 'cone'), about: 'a spire of rock' },
  'ore-vein': { back: true, w: 1.4, h: 0.7, blocks: 'none', stand: stands(0.5), about: 'a vein of ore' },
  vent: { w: 1, h: 1, blocks: 'none', lies: 'fixed', about: 'a steaming crack' },
  // Lairs and mines
  nest: { w: 2, h: 2, blocks: 'none', difficult: true, stand: stands(0.24), about: 'a great nest' },
  eggs: { w: 1, h: 1, blocks: 'none', stand: stands(0.3, 'dome'), about: 'a clutch of eggs' },
  cocoon: { w: 0.8, h: 1.6, blocks: 'none', stand: stands(0.34, 'dome'), about: 'a webbed cocoon' },
  skull: { w: 1.5, h: 1.8, blocks: 'none', stand: stands(0.5, 'dome'), about: 'the skull of a huge beast' },
  ribcage: { w: 2, h: 3, blocks: 'none', difficult: true, stand: stands(0.4), about: 'the ribs of a huge beast' },
  rails: { w: 1, h: 3, blocks: 'none', lies: 'fixed', about: 'a mine track' },
  minecart: { w: 0.9, h: 1.3, blocks: 'none', stand: stands(0.45), about: 'a mine cart' },
  // The waterside
  raft: { w: 2, h: 3, blocks: 'none', wet: true, stand: stands(0.1), about: 'a raft' },
  'fishing-net': { w: 1.5, h: 1.5, blocks: 'none', lies: 'low', about: 'a net spread to dry' },
  anchor: { w: 1, h: 1.2, blocks: 'none', stand: stands(0.14), about: 'an anchor' },
  wreck: { w: 2, h: 4, blocks: 'none', difficult: true, wet: true, stand: stands(0.35), about: 'the ribs of a wrecked boat' },
  'rock-pool': { w: 2, h: 2, blocks: 'none', difficult: true, stand: stands(0.12), about: 'a rock pool' },
  chariot: { w: 1.4, h: 2, blocks: 'none', stand: stands(0.45), about: 'a chariot' },
  sleigh: { w: 1.4, h: 2.6, blocks: 'none', stand: stands(0.4), about: 'a sleigh' },
  // Traps somebody has found
  'pressure-plate': { w: 1, h: 1, blocks: 'none', lies: 'fixed', about: 'a pressure plate' },
  'spike-pit': { w: 2, h: 2, blocks: 'none', lies: 'fixed', about: 'an open pit with spikes' },
  'dart-trap': { back: true, w: 1, h: 0.6, blocks: 'none', lies: 'fixed', about: 'dart holes in the wall' },
  'blade-trap': { w: 1, h: 1, blocks: 'none', lies: 'fixed', about: 'a swinging blade' },
  // What a fight leaves, and what it was about
  corpse: { w: 1, h: 1.4, blocks: 'none', lies: 'low', about: 'a dead body' },
  blood: { w: 1, h: 1, blocks: 'none', lies: 'low', about: 'a pool of blood' },
  scorch: { w: 1.5, h: 1.5, blocks: 'none', lies: 'low', about: 'a scorch mark' },
  fire: { w: 1, h: 1, blocks: 'none', lies: 'fixed', shines: { color: [1, 0.52, 0.2], r: 4.5, power: 0.95, flame: true }, about: 'flames' },
  treasure: { w: 2, h: 2, blocks: 'none', difficult: true, stand: stands(0.3, 'dome'), about: 'a heap of treasure' },
  chandelier: { w: 2, h: 2, blocks: 'none', difficult: true, stand: stands(0.16), about: 'a fallen chandelier' },
  idol: { w: 1, h: 1, blocks: 'round', core: 0.8, tall: 9, stand: stands(1), about: 'an idol' },
  hammock: { w: 1, h: 2, blocks: 'none', stand: stands(0.3), about: 'a hammock' },
  // Siege works
  'siege-tower': { w: 3, h: 3, blocks: 'box', tall: 30, stand: stands(1.6), about: 'a siege tower' },
  'siege-ladder': { w: 1, h: 3, blocks: 'none', lies: 'fixed', stand: stands(0.2), about: 'a scaling ladder' },
  mantlet: { w: 2, h: 1, blocks: 'none', stand: stands(0.75), about: 'a wooden shield on wheels' },
  // Reefs
  'coral-head': { w: 1.4, h: 1.4, blocks: 'none', difficult: true, wet: true, stand: stands(0.55, 'dome'), about: 'a head of coral' },
  'giant-clam': { w: 1.5, h: 1.2, blocks: 'none', difficult: true, wet: true, stand: stands(0.35, 'dome'), about: 'a giant clam' },
  starfish: { w: 1, h: 1, blocks: 'none', lies: 'low', wet: true, about: 'starfish' },
  // Small animals that only stand about (a creature in a fight is a token)
  hens: { w: 1.4, h: 1.4, blocks: 'none', lies: 'low', about: 'a few hens' },
  sheep: { w: 0.8, h: 1.3, blocks: 'none', lies: 'low', about: 'a sheep' },
  cow: { w: 1.2, h: 2, blocks: 'none', stand: stands(0.5, 'dome'), about: 'a cow' },
  horse: { w: 1.1, h: 2, blocks: 'none', stand: stands(0.6, 'dome'), about: 'a horse' },
  gulls: { w: 1.6, h: 1.6, blocks: 'none', lies: 'low', wet: true, about: 'gulls' },
  crows: { w: 1.6, h: 1.6, blocks: 'none', lies: 'low', about: 'crows' },
  bats: { w: 1.8, h: 1.8, blocks: 'none', lies: 'low', about: 'bats' },
  rats: { w: 1.2, h: 1.2, blocks: 'none', lies: 'low', about: 'rats' },
  fish: { w: 2, h: 2, blocks: 'none', lies: 'low', wet: true, about: 'a shoal of fish' },
  butterflies: { w: 1.6, h: 1.6, blocks: 'none', lies: 'low', about: 'butterflies' },
  fireflies: { w: 2, h: 2, blocks: 'none', lies: 'low', shines: { color: [0.8, 0.95, 0.4], r: 2, power: 0.4 }, about: 'fireflies' }
} satisfies Record<string, ObjectDef>

export type ObjectName = keyof typeof OBJECT_DEFS
export const OBJECT_NAMES = Object.keys(OBJECT_DEFS) as [ObjectName, ...ObjectName[]]

export function objectDef(what: string): ObjectDef {
  return (OBJECT_DEFS as Record<string, ObjectDef>)[what] ?? { w: 1, h: 1, blocks: 'none', about: what }
}

/** Line styles: how a wall or boundary line is drawn (sight still follows its kind). */
export const LINE_STYLES = ['wall', 'rough', 'timber', 'fence', 'palisade', 'hedge', 'cliff', 'rope', 'railing', 'drystone', 'ruined', 'logs', 'battlement', 'iron-fence', 'chain', 'canvas'] as const
