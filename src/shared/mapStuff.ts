import type { SideName } from './raise'

/**
 * What floors, walls, rocks and bridges on a battlemap are made of. The first twenty-one fills each have a drawing of
 * their own; the ones here are a drawing in a colour. Any fill also takes a colour after its name ("rock#a4553a"), so
 * nothing the GM can think of has to be painted as one flat colour.
 */
export interface Stuff {
  /** What the player reads when they point at a floor of it. */
  name: string
  /** Which texture it is painted with (groundPaint.ts). */
  as: string
  color: string
  /** What its upright sides look like on a wall. */
  side: SideName
  /** Under the open sky (ground), laid by hands (a floor), or bare rock. */
  is: 'ground' | 'laid' | 'rock'
  /** How a step on it sounds. */
  step: 'stone' | 'wood' | 'dirt'
}

const stone = (name: string, color: string, as = 'flagstone'): Stuff => ({ name, as, color, side: 'stone', is: 'laid', step: 'stone' })
const rock = (name: string, color: string): Stuff => ({ name, as: 'rock', color, side: 'rock', is: 'rock', step: 'stone' })
const wood = (name: string, color: string, as = 'wood'): Stuff => ({ name, as, color, side: 'boards', is: 'laid', step: 'wood' })
const laid = (name: string, color: string, as: string, side: SideName = 'stone', step: Stuff['step'] = 'stone'): Stuff => ({ name, as, color, side, is: 'laid', step })
const ground = (name: string, color: string, as: string): Stuff => ({ name, as, color, side: 'rock', is: 'ground', step: 'dirt' })

export const STUFFS = {
  // Dressed stone
  limestone: stone('Limestone floor', '#c2b99f'),
  sandstone: stone('Sandstone floor', '#bd9863'),
  'red-sandstone': stone('Red sandstone floor', '#a35a3d'),
  granite: stone('Granite floor', '#8d817d'),
  slate: stone('Slate floor', '#4c5967'),
  basalt: stone('Basalt floor', '#363840'),
  marble: stone('Marble floor', '#d3d0c8', 'marble'),
  'black-marble': stone('Black marble floor', '#2c2c34', 'marble'),
  obsidian: stone('Obsidian floor', '#231f2e', 'obsidian'),
  'mossy-stone': stone('Mossy flagstones', '#62675c', 'mossy'),
  // Bare rock, as a cave is cut from
  'red-rock': rock('Red rock', '#8a4a34'),
  'pale-rock': rock('Pale rock', '#a39c8c'),
  'yellow-rock': rock('Yellow rock', '#a5834e'),
  'black-rock': rock('Black rock', '#232329'),
  // Floors and walls
  tiles: laid('Tiled floor', '#a5634a', 'tiles', 'brick'),
  checkered: laid('Checkered floor', '#d2ccbd', 'checkered'),
  mosaic: laid('Mosaic floor', '#4a7b8c', 'mosaic'),
  parquet: wood('Parquet floor', '#8d6038', 'parquet'),
  'dark-wood': wood('Dark wooden floor', '#46301f'),
  'pale-wood': wood('Pale wooden floor', '#ae8a5a'),
  metal: laid('Metal floor', '#5c646e', 'metal', 'iron'),
  carpet: laid('Carpet', '#6c2632', 'carpet', 'canvas', 'dirt'),
  straw: laid('Straw', '#b3954a', 'straw', 'thatch', 'dirt'),
  bone: laid('Bones', '#c8bd9d', 'bones'),
  crystal: laid('Crystal', '#6fa8c8', 'obsidian', 'rock'),
  plaster: laid('Plaster floor', '#c4b596', 'plaster', 'plaster'),
  adobe: laid('Clay floor', '#b5875b', 'plaster', 'plaster', 'dirt'),
  // Open ground
  ash: ground('Ash', '#6d6a68', 'dirt'),
  clay: ground('Cracked clay', '#a8704e', 'cracked'),
  'red-earth': ground('Red earth', '#8b4d32', 'dirt'),
  'dry-grass': ground('Dry grass', '#91823f', 'grass'),
  meadow: ground('Meadow', '#51713a', 'meadow'),
  'black-sand': ground('Black sand', '#434147', 'sand')
} satisfies Record<string, Stuff>

export type StuffName = keyof typeof STUFFS
export const STUFF_NAMES = Object.keys(STUFFS) as StuffName[]

/** Stones a dungeon or a cave can be made of (generate_map `stone`): walls and floors, and the bare rock that goes with them. */
export const BUILDING_STONES: Record<string, { rock: string }> = {
  limestone: { rock: 'pale-rock' },
  sandstone: { rock: 'yellow-rock' },
  'red-sandstone': { rock: 'red-rock' },
  granite: { rock: 'rock#4a4442' },
  slate: { rock: 'rock#2c353f' },
  basalt: { rock: 'black-rock' },
  marble: { rock: 'pale-rock' },
  'black-marble': { rock: 'black-rock' },
  obsidian: { rock: 'black-rock' },
  'mossy-stone': { rock: 'rock#363c33' },
  brick: { rock: 'rock' }
}
export const STONE_NAMES = Object.keys(BUILDING_STONES) as [string, ...string[]]

const HEX = /#[0-9a-fA-F]{6}$/

/** "rock#a4553a" is rock in that colour; "#a4553a" is only the colour. */
export function fillParts(fill: string): { name: string; color?: string } {
  const m = HEX.exec(fill)
  return m ? { name: fill.slice(0, m.index), color: m[0] } : { name: fill }
}

/** The name of a fill without its colour; a plain colour stays as it is. */
export function fillName(fill: string | undefined): string {
  if (!fill) return ''
  return fillParts(fill).name || fill
}

export const stuffOf = (fill: string | undefined): Stuff | undefined => (STUFFS as Record<string, Stuff>)[fillName(fill)]

/** The colour a fill was given, or that its material has; undefined for a plain old one. */
export const fillColor = (fill: string | undefined): string | undefined => (fill ? (fillParts(fill).color ?? stuffOf(fill)?.color) : undefined)

/** What the old fills are, for a thing made of them. */
const OLD_SIDES: Record<string, SideName> = {
  stone: 'stone', flagstone: 'stone', cobble: 'stone', brick: 'brick', wood: 'boards', planks: 'boards', rock: 'rock', ice: 'rock'
}
export const sideOfFill = (fill: string | undefined): SideName | undefined => stuffOf(fill)?.side ?? OLD_SIDES[fillName(fill)]
