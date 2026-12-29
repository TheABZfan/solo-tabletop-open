/**
 * the player's sound effects library (the TomMusic "Fantasy SFX" pack they bought): a catalogue of
 * short names for its files. The files stay where the player put them (the pack may not be copied
 * or shared), so nothing here ships with the app: the main process finds the pack's folder,
 * keeps the entries whose files are there, and plays them by URL.
 *
 * A library name that is also a built-in name (sword-hit, door-open, forest-night...) replaces
 * the built-in while the library is on; "synth:<name>" still plays the built-in.
 */
import { fillName, stuffOf } from './mapStuff'

export type LibraryGroup = 'weapons' | 'spells' | 'doors' | 'torch' | 'work' | 'horse' | 'footsteps' | 'menu' | 'ambience'

export interface LibraryEntry {
  /** Paths inside the pack's "OGG Files" folder (forward slashes). One is picked at random each time. */
  files: string[]
  kind: 'sfx' | 'ambience'
  group: LibraryGroup
  label: string
  /** Loops: a fixed level, measured (mean level brought to about -31 dBFS, peaks kept under -4). */
  gain?: number
  /** Built-in to use when the library is off or missing (library-only names). */
  fallback?: string
}

const A = 'SFX/Attacks/'
const BOW = `${A}Bow Attacks Hits and Blocks/`
const SW = `${A}Sword Attacks Hits and Blocks/`
const SP = 'SFX/Spells/'
const DO = 'SFX/Doors Gates and Chests/'
const TO = 'SFX/Torch/'
const CM = 'SFX/Chopping and Mining/'
const MENU = 'SFX/Inventory and System Sounds/'
const LOOP = 'BGS Loops/'
const WATER = 'SFX/Waterfalls Rivers and Streams/'

const n = (prefix: string, name: string, count: number, from = 1): string[] =>
  Array.from({ length: count }, (_, i) => `${prefix}${name} ${i + from}.ogg`)

const sfx = (group: LibraryGroup, label: string, files: string[], fallback?: string): LibraryEntry => ({
  files,
  kind: 'sfx',
  group,
  label,
  ...(fallback ? { fallback } : {})
})
const loop = (label: string, file: string, gain: number, fallback?: string): LibraryEntry => ({
  files: [file],
  kind: 'ambience',
  group: 'ambience',
  label,
  gain,
  ...(fallback ? { fallback } : {})
})

const SURFACES = ['dirt', 'stone', 'wood', 'water'] as const
export type Surface = (typeof SURFACES)[number]
const SURFACE_DIR: Record<Surface, string> = { dirt: 'Dirt', stone: 'Stone', wood: 'Wood', water: 'Water' }

function footstepEntries(): Record<string, LibraryEntry> {
  const out: Record<string, LibraryEntry> = {}
  for (const s of SURFACES) {
    const d = SURFACE_DIR[s]
    const dir = `SFX/Footsteps/${d}/`
    out[`step-${s}-walk`] = sfx('footsteps', `Footstep on ${s}`, n(dir, `${d} Walk`, 5))
    out[`step-${s}-run`] = sfx('footsteps', `Running step on ${s}`, n(dir, `${d} Run`, 5))
    out[`step-${s}-mail-walk`] = sfx('footsteps', `Footstep in mail on ${s}`, n(dir, `${d} Chain Walk`, 5))
    out[`step-${s}-mail-run`] = sfx('footsteps', `Running step in mail on ${s}`, n(dir, `${d} Chain Run`, 5))
    out[`jump-${s}`] = sfx('footsteps', `Jump on ${s}`, [`${dir}${d} Jump.ogg`, `${dir}${d} Chain Jump.ogg`])
    out[`land-${s}`] = sfx('footsteps', `Landing on ${s}`, [`${dir}${d} Land.ogg`, `${dir}${d} Chain Land.ogg`])
  }
  // Horses: no wood folder in the pack, so wood uses stone.
  for (const s of ['dirt', 'stone', 'water'] as const) {
    const d = SURFACE_DIR[s]
    const dir = `SFX/Horse/${d}/`
    out[`hoof-${s}-trot`] = sfx('horse', `Hooves trotting on ${s}`, [...n(dir, `${d} Trot Front Foot`, 4), ...n(dir, `${d} Trot Back Foot`, 4)])
    out[`hoof-${s}-gallop`] = sfx('horse', `Hooves galloping on ${s}`, n(dir, `${d} Gallop`, 8))
    out[`horse-jump-${s}`] = sfx('horse', `A horse jumps on ${s}`, [`${dir}${d} ${s === 'stone' ? 'Jump 1' : 'Jump'}.ogg`])
    out[`horse-land-${s}`] = sfx('horse', `A horse lands on ${s}`, [`${dir}${d} Land.ogg`])
  }
  return out
}

export const LIBRARY: Record<string, LibraryEntry> = {
  // ------------------------------------------------ weapons
  bow: sfx('weapons', 'Bow shot', n(BOW, 'Bow Attack', 2)),
  'arrow-hit': sfx('weapons', 'Arrow hits', n(BOW, 'Bow Impact Hit', 3)),
  'arrow-blocked': sfx('weapons', 'Arrow glances off', n(BOW, 'Bow Blocked', 3), 'shield-block'),
  'bow-draw': sfx('weapons', 'Bow taken out', [`${BOW}Bow Take Out 1.ogg`], 'creak'),
  'bow-stow': sfx('weapons', 'Bow put away', [`${BOW}Bow Put Away 1.ogg`], 'creak'),
  'sword-miss': sfx('weapons', 'Sword swing', n(SW, 'Sword Attack', 3)),
  'sword-hit': sfx('weapons', 'Sword hits', n(SW, 'Sword Impact Hit', 3)),
  'shield-block': sfx('weapons', 'Blade blocked', n(SW, 'Sword Blocked', 3)),
  'sword-parry': sfx('weapons', 'Blades parry', n(SW, 'Sword Parry', 3), 'shield-block'),
  'sword-draw': sfx('weapons', 'Sword drawn', n(SW, 'Sword Unsheath', 2), 'sword-miss'),
  'sword-sheathe': sfx('weapons', 'Sword sheathed', n(SW, 'Sword Sheath', 2), 'sword-miss'),
  // ------------------------------------------------ spells
  'fire-whoosh': sfx('spells', 'Spray of fire', n(SP, 'Firespray', 2)),
  fireball: sfx('spells', 'Fireball', n(SP, 'Fireball', 3), 'explosion'),
  'fire-buff': sfx('spells', 'Flames flare up', n(SP, 'Firebuff', 2), 'fire-whoosh'),
  frost: sfx('spells', 'Ice thrown', n(SP, 'Ice Throw', 2)),
  'ice-barrage': sfx('spells', 'Barrage of ice', n(SP, 'Ice Barrage', 2), 'frost'),
  'ice-freeze': sfx('spells', 'Freezing ice', n(SP, 'Ice Freeze', 2), 'frost'),
  'ice-wall': sfx('spells', 'Wall of ice', n(SP, 'Ice Wall', 2), 'frost'),
  'rock-throw': sfx('spells', 'Hurled rock', n(SP, 'Rock Meteor Throw', 2), 'explosion'),
  'meteor-swarm': sfx('spells', 'Meteor swarm', n(SP, 'Rock Meteor Swarm', 2), 'explosion'),
  'rock-wall': sfx('spells', 'Wall of stone', n(SP, 'Rock Wall', 2), 'thunder'),
  'water-spray': sfx('spells', 'Spray of water', n(SP, 'Waterspray', 2), 'wave'),
  'wave-attack': sfx('spells', 'Crashing wave', n(SP, 'Wave Attack', 2), 'wave'),
  'spell-impact': sfx('spells', 'Spell impact', n(SP, 'Spell Impact', 3), 'force-hit'),
  // ------------------------------------------------ doors, gates and chests
  'door-open': sfx('doors', 'Door opens', n(DO, 'Door Open', 2)),
  'door-close': sfx('doors', 'Door closes', n(DO, 'Door Close', 2)),
  unlock: sfx('doors', 'Lock turns', [`${DO}Lock Unlock.ogg`], 'clink'),
  'gate-open': sfx('doors', 'Gate opens', [`${DO}Gate Open.ogg`], 'door-open'),
  'gate-close': sfx('doors', 'Gate closes', [`${DO}Gate Close.ogg`], 'door-close'),
  portcullis: sfx('doors', 'Portcullis', [`${DO}Portcullis Gate.ogg`], 'chain'),
  'chest-open': sfx('doors', 'Chest opens', n(DO, 'Chest Open', 2), 'creak'),
  'chest-close': sfx('doors', 'Chest closes', n(DO, 'Chest Close', 2), 'creak'),
  // ------------------------------------------------ torches
  'torch-light': sfx('torch', 'Torch lit', n(TO, 'Light Torch', 2), 'fire-whoosh'),
  'torch-swing': sfx('torch', 'Torch swung', n(TO, 'Torch Attack Strike', 2), 'sword-miss'),
  'torch-hit': sfx('torch', 'Torch strikes', n(TO, 'Torch Impact', 2), 'fire-whoosh'),
  // ------------------------------------------------ work
  chop: sfx('work', 'Axe chopping wood', n(CM, 'chop', 4), 'hammer'),
  mine: sfx('work', 'Pick on rock', n(CM, 'mine', 5), 'hammer'),
  // ------------------------------------------------ horses (idle)
  'horse-snort': sfx('horse', 'Horse snorts', n('SFX/Horse/Idle/', 'Idle Horse', 4)),
  // ------------------------------------------------ menu sounds (the Menu sounds slider)
  'ui-click': sfx('menu', 'Menu click', n(MENU, 'System tick', 4)),
  'ui-select': sfx('menu', 'Menu select', n(MENU, 'System Select', 3)),
  'ui-tab': sfx('menu', 'Tab', n(MENU, 'System Lesser Sound', 5, 6)),
  'ui-chime': sfx('menu', 'Chime', n(MENU, 'System Sound', 5)),
  'ui-open': sfx('menu', 'Panel opens', [`${MENU}Inventory Open.ogg`]),
  'ui-close': sfx('menu', 'Panel closes', [`${MENU}Inventory Close.ogg`]),
  // ------------------------------------------------ footsteps and hooves
  ...footstepEntries(),
  footsteps: sfx('footsteps', 'Footsteps', n('SFX/Footsteps/Stone/', 'Stone Walk', 5)),
  // ------------------------------------------------ ambience loops (replace built-ins of the same name)
  'forest-day': loop('Forest by day', `${LOOP}Forest Day/Forest Day.ogg`, 1.6),
  'forest-day-rain': loop('Forest by day, rain', `${LOOP}Forest Day/Forest Day Rain.ogg`, 1.19, 'rain'),
  'forest-day-storm': loop('Forest by day, storm', `${LOOP}Forest Day/Forest Day Storm.ogg`, 1.2, 'storm'),
  'forest-night': loop('Forest at night', `${LOOP}Forest Night/Forest Night.ogg`, 1.95),
  'forest-night-rain': loop('Forest at night, rain', `${LOOP}Forest Night/Forest Night Rain.ogg`, 2.51, 'rain'),
  'forest-night-storm': loop('Forest at night, storm', `${LOOP}Forest Night/Forest Night Storm.ogg`, 1.66, 'storm'),
  rain: loop('Rain', `${LOOP}Forest Day/Forest Day Rain.ogg`, 1.19),
  storm: loop('Storm', `${LOOP}Forest Day/Forest Day Storm.ogg`, 1.2),
  'cave-drips': loop('Cave', `${LOOP}Cave/Cave.ogg`, 1.05),
  cave: loop('Cave', `${LOOP}Cave/Cave.ogg`, 1.05, 'cave-drips'),
  'cave-rain': loop('Cave, rain outside', `${LOOP}Cave/Cave Rain.ogg`, 1.02, 'cave-drips'),
  'cave-storm': loop('Cave, storm outside', `${LOOP}Cave/Cave Storm.ogg`, 0.87, 'cave-drips'),
  'inside-day': loop('Indoors by day', `${LOOP}Interior Day/Inside Day.ogg`, 2.14, 'hearth'),
  'inside-day-rain': loop('Indoors by day, rain outside', `${LOOP}Interior Day/Inside Day Rain.ogg`, 2.07, 'rain'),
  'inside-day-storm': loop('Indoors by day, storm outside', `${LOOP}Interior Day/Inside Day Storm.ogg`, 1.4, 'storm'),
  'inside-night': loop('Indoors at night', `${LOOP}Interior Night/Inside Night.ogg`, 2.14, 'hearth'),
  'inside-night-rain': loop('Indoors at night, rain outside', `${LOOP}Interior Night/Inside Night Rain.ogg`, 2.02, 'rain'),
  'inside-night-storm': loop('Indoors at night, storm outside', `${LOOP}Interior Night/Inside Night Storm.ogg`, 1.62, 'storm'),
  'sea-shore': loop('Beach', `${LOOP}Beach/Beach.ogg`, 0.95),
  beach: loop('Beach', `${LOOP}Beach/Beach.ogg`, 0.95, 'sea-shore'),
  'beach-rain': loop('Beach, rain', `${LOOP}Beach/Beach Rain.ogg`, 1.16, 'sea-shore'),
  'beach-storm': loop('Beach, storm', `${LOOP}Beach/Beach Storm.ogg`, 0.92, 'storm'),
  sea: loop('Open sea', `${LOOP}Sea/Sea.ogg`, 1.06, 'sea-shore'),
  'sea-rain': loop('Open sea, rain', `${LOOP}Sea/Sea Rain.ogg`, 1.5, 'rain'),
  'sea-storm': loop('Open sea, storm', `${LOOP}Sea/Sea Storm.ogg`, 1.01, 'storm'),
  river: loop('River', `${WATER}River Loop.ogg`, 0.72, 'swamp'),
  stream: loop('Stream', `${WATER}River Stream Loop.ogg`, 0.8, 'swamp'),
  waterfall: loop('Waterfall', `${WATER}Waterfall Loop.ogg`, 0.48, 'swamp'),
  'torch-burning': loop('Torch burning', `${TO}Torch Loop.ogg`, 0.97, 'campfire')
}

export const LIBRARY_GROUPS: Record<LibraryGroup, string> = {
  weapons: 'Weapons',
  spells: 'Spells',
  doors: 'Doors, gates and chests',
  torch: 'Torches',
  work: 'Chopping and mining',
  horse: 'Horses',
  footsteps: 'Footsteps',
  menu: 'Menu sounds',
  ambience: 'Ambience loops'
}

/** How loud a one-shot is brought to (dBFS of its loudest 100 ms), by group; measured, not by ear. */
export const LIBRARY_TARGET_DB: Record<LibraryGroup, number> = {
  weapons: -20,
  spells: -20,
  doors: -21,
  torch: -21,
  work: -22,
  horse: -26,
  footsteps: -28,
  menu: -24,
  ambience: -31
}

/** What the window gets: the library entries whose files were found, with their URLs. */
export interface LibraryView {
  /** Library name -> playable URLs (one picked at random) and the group (for the level). */
  [name: string]: { urls: string[]; group: LibraryGroup; gain?: number }
}

// ---------------------------------------------------------------- footsteps

/** Map fills by what a step on them sounds like. */
const FILL_SURFACE: Record<string, Surface> = {
  stone: 'stone',
  flagstone: 'stone',
  rock: 'stone',
  cobble: 'stone',
  brick: 'stone',
  ice: 'stone',
  lava: 'stone',
  road: 'stone',
  wood: 'wood',
  planks: 'wood',
  dirt: 'dirt',
  grass: 'dirt',
  sand: 'dirt',
  earth: 'dirt',
  moss: 'dirt',
  leaves: 'dirt',
  mud: 'dirt',
  gravel: 'dirt',
  snow: 'dirt',
  water: 'water',
  marsh: 'water'
}

export function surfaceOfFill(fill: string | undefined): Surface | null {
  if (!fill) return null
  return stuffOf(fill)?.step ?? FILL_SURFACE[fillName(fill)] ?? null
}

/** The part of a scene this needs (works with the scene file and the window's view of it). */
export interface SurfaceScene {
  background?: string
  shapes?: readonly unknown[]
}

type Pt = { x: number; y: number }

function cellOf(ref: string): { col: number; row: number } | null {
  const m = /^([A-Z]+)(\d+)$/i.exec(ref.trim())
  if (!m) return null
  let col = 0
  for (const ch of m[1].toUpperCase()) col = col * 26 + (ch.charCodeAt(0) - 64)
  return { col: col - 1, row: Number(m[2]) - 1 }
}

function pointOf(p: unknown): Pt | null {
  if (Array.isArray(p) && p.length === 2 && typeof p[0] === 'number' && typeof p[1] === 'number') return { x: p[0], y: p[1] }
  if (typeof p === 'string') {
    const c = cellOf(p)
    return c ? { x: c.col, y: c.row } : null
  }
  return null
}

function inPolygon(pt: Pt, poly: Pt[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** Does an area shape cover the centre of this square? */
function covers(shape: Record<string, unknown>, col: number, row: number): boolean {
  const pt = { x: col + 0.5, y: row + 0.5 }
  if (shape.type === 'rect') {
    const a = typeof shape.from === 'string' ? cellOf(shape.from) : null
    const b = typeof shape.to === 'string' ? cellOf(shape.to) : null
    if (!a || !b) return false
    return col >= Math.min(a.col, b.col) && col <= Math.max(a.col, b.col) && row >= Math.min(a.row, b.row) && row <= Math.max(a.row, b.row)
  }
  if (shape.type === 'circle') {
    const c = typeof shape.center === 'string' ? cellOf(shape.center) : null
    if (!c || typeof shape.radius !== 'number') return false
    return Math.hypot(col - c.col, row - c.row) <= shape.radius
  }
  if (shape.type === 'polygon' && Array.isArray(shape.points)) {
    const pts = shape.points.map(pointOf).filter((p): p is Pt => !!p)
    return pts.length >= 3 && inPolygon(pt, pts)
  }
  return false
}

/** What the ground at a square sounds like: the topmost floor or water area there, else the map's background. */
export function surfaceAt(scene: SurfaceScene, cell: string): Surface {
  const c = cellOf(cell)
  const shapes = (scene.shapes ?? []) as Record<string, unknown>[]
  if (c) {
    for (let i = shapes.length - 1; i >= 0; i--) {
      const s = shapes[i]
      if (!s || typeof s !== 'object') continue
      if (s.type !== 'rect' && s.type !== 'circle' && s.type !== 'polygon') continue
      const kind = (s.kind as string | undefined) ?? 'floor'
      if (kind === 'wall' || kind === 'void' || kind === 'prop') continue
      if (!covers(s, c.col, c.row)) continue
      if (kind === 'water') return 'water'
      const surf = surfaceOfFill(s.fill as string | undefined)
      if (surf) return surf
    }
  }
  return surfaceOfFill(scene.background) ?? 'stone'
}

/** The library sound for one step: hooves for riders, mail for the heavily armoured, running on long moves. */
export function stepSound(surface: Surface, opts: { mounted?: boolean; mail?: boolean; running?: boolean }): string {
  if (opts.mounted) return `hoof-${surface === 'wood' ? 'stone' : surface}-${opts.running ? 'gallop' : 'trot'}`
  return `step-${surface}${opts.mail ? '-mail' : ''}-${opts.running ? 'run' : 'walk'}`
}

/** One-shot gain that brings a sound's loudest 100 ms to the group's level, peaks kept under -1 dBFS. */
export function normaliseGain(loudDb: number, peakDb: number, group: LibraryGroup): number {
  const want = LIBRARY_TARGET_DB[group] - loudDb
  const room = -1 - peakDb
  const db = Math.max(-18, Math.min(want, room, 18))
  return Math.round(10 ** (db / 20) * 1000) / 1000
}
