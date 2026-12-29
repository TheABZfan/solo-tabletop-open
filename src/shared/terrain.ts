import { parseCell } from './grid'
import { fillName } from './mapStuff'
import type { Shape } from './scene'

/**
 * Kinds of ground the player must be able to tell apart at a glance: each has its own drawing (terrainPaint.ts)
 * and plain words they see when they point at a square. The GM names one with `terrain` (and `depth` for
 * water, mud and pits); older maps, where the GM only wrote it in a private note, are read by their words.
 * Only the name of the kind ever reaches the player, never the note itself.
 */
export interface TerrainDef {
  name: string
  /** What it means, in a few plain words. */
  says: string
  /** The fill it is painted on. */
  fill: string
}

export const TERRAIN = {
  'shallow-water': { name: 'Shallow water', says: 'you can wade, slow going', fill: 'water' },
  water: { name: 'Water', says: 'slow going', fill: 'water' },
  'deep-water': { name: 'Deep water', says: 'too deep to wade easily', fill: 'water' },
  mud: { name: 'Mud', says: 'slow going', fill: 'mud' },
  marsh: { name: 'Marsh', says: 'wet, slow going', fill: 'marsh' },
  reeds: { name: 'Reeds', says: 'tall and thick, slow going', fill: 'marsh' },
  brambles: { name: 'Brambles', says: 'thorny, slow going', fill: 'moss' },
  undergrowth: { name: 'Undergrowth', says: 'slow going', fill: 'leaves' },
  rubble: { name: 'Rubble', says: 'broken stone, slow going', fill: 'gravel' },
  gravel: { name: 'Loose gravel', says: 'slow going', fill: 'gravel' },
  ice: { name: 'Ice', says: 'slippery', fill: 'ice' },
  'deep-snow': { name: 'Deep snow', says: 'slow going', fill: 'snow' },
  'soft-sand': { name: 'Soft sand', says: 'slow going', fill: 'sand' },
  salt: { name: 'Salt crust', says: 'breaks underfoot, slow going', fill: 'sand' },
  stakes: { name: 'Sharpened stakes', says: 'slow going', fill: 'dirt' },
  ditch: { name: 'Ditch', says: 'you must climb out', fill: 'earth' },
  pit: { name: 'Pit', says: 'a drop', fill: 'earth' },
  lava: { name: 'Lava', says: 'burning hot', fill: 'lava' },
  rapids: { name: 'Rapids', says: 'fast water, it can sweep you away', fill: 'water' },
  'thin-ice': { name: 'Thin ice', says: 'it may break under you', fill: 'ice' },
  quicksand: { name: 'Quicksand', says: 'it pulls you down', fill: 'sand' },
  tar: { name: 'Tar', says: 'thick and sticky, and it burns', fill: 'mud' },
  slime: { name: 'Slime', says: 'slippery and foul', fill: 'mud' },
  acid: { name: 'Acid', says: 'it burns whatever it touches', fill: 'mud' },
  embers: { name: 'Hot embers', says: 'burning underfoot', fill: 'ash' },
  ash: { name: 'Deep ash', says: 'soft and choking, slow going', fill: 'ash' },
  'tall-grass': { name: 'Tall grass', says: 'waist-high, you could hide in it', fill: 'grass' },
  crops: { name: 'Standing crops', says: 'chest-high rows, slow going', fill: 'dirt' },
  vines: { name: 'Vines', says: 'tangled, slow going', fill: 'moss' },
  roots: { name: 'Roots', says: 'uneven, slow going', fill: 'earth' },
  fungus: { name: 'Fungus', says: 'soft and slippery, slow going', fill: 'earth' },
  bones: { name: 'Bone heap', says: 'it shifts and cracks underfoot', fill: 'earth' },
  coral: { name: 'Coral', says: 'sharp and uneven, slow going', fill: 'sand' },
  caltrops: { name: 'Caltrops', says: 'sharp iron spikes', fill: 'stone' },
  webs: { name: 'Webs', says: 'sticky, slow going', fill: 'rock' },
  scree: { name: 'Scree', says: 'loose stones on a slope, slow going', fill: 'gravel' },
  'steep-slope': { name: 'Steep slope', says: 'you must climb, slow going', fill: 'grass' },
  burning: { name: 'Burning ground', says: 'on fire', fill: 'ash' },
  chasm: { name: 'Chasm', says: 'a long drop', fill: 'rock' },
  clouds: { name: 'Clouds', says: 'nothing under them but air', fill: 'ice' },
  wreckage: { name: 'Wreckage', says: 'broken timber, slow going', fill: 'earth' },
  rough: { name: 'Rough ground', says: 'slow going', fill: 'dirt' }
} satisfies Record<string, TerrainDef>

export type TerrainName = keyof typeof TERRAIN
export const TERRAIN_NAMES = Object.keys(TERRAIN) as [TerrainName, ...TerrainName[]]

/** Words in a GM note, most telling first. */
const WORDS: [RegExp, TerrainName][] = [
  [/\b(bramble|briar|thorn)/, 'brambles'],
  [/\b(stake|caltrop|abatis)/, 'stakes'],
  [/\breed/, 'reeds'],
  [/\b(web|cobweb)s?\b/, 'webs'],
  [/\b(dunes?|(soft|loose) sand)\b/, 'soft-sand'],
  [/\bsalt crust\b/, 'salt'],
  [/\b(rubble|scree|debris|collapsed shelves|knee-high stone)/, 'rubble'],
  [/\b(ditch|trench)/, 'ditch'],
  [/\b(undergrowth|thicket|bracken|scrub)/, 'undergrowth'],
  [/\b(silt|mud|bog|clay)/, 'mud'],
  [/\b(marsh|swamp|fen)\b/, 'marsh'],
  [/\b(snowdrift|deep snow|drifts?)\b/, 'deep-snow'],
  [/\b(ice|icy|frozen)\b/, 'ice'],
  [/\bpit\b/, 'pit']
]
const SHALLOW = /\b(shallows?|ankle|knee|wade|brook|stream|puddle|ford)\b/
const DEEP = /\b(deep|swim|waist|chest|river|harbour|sea)\b/

/** A note that marks something the player hasn't found. */
const HIDDEN = /\b(secret|hidden|trap|illusion|unseen)/

type Area = Extract<Shape, { type: 'rect' | 'circle' | 'polygon' }>

/** Depth in feet from which a person must swim. */
export const SWIM_DEPTH = 5

/** What kind of ground an area is, if it is one worth telling apart (null: ordinary floor, or something the GM keeps secret). */
export function terrainOf(sh: Area): TerrainName | null {
  const wet = (feet: number): TerrainName => (feet >= SWIM_DEPTH ? 'deep-water' : 'shallow-water')
  if (sh.terrain) return sh.terrain === 'water' && sh.depth !== undefined ? wet(sh.depth) : sh.terrain
  const kind = sh.kind ?? 'floor'
  if (kind === 'wall' || kind === 'void' || kind === 'prop') return null
  const note = (sh.note ?? '').toLowerCase()
  // Something the GM hides stays hidden: it is drawn as whatever it pretends to be.
  if (HIDDEN.test(note)) return null
  const fill = fillName(sh.fill)
  if (kind === 'water' || fill === 'water') {
    if (sh.depth !== undefined) return wet(sh.depth)
    if (/\bdeep (channel|pool|water)/.test(note)) return 'deep-water'
    // "Knee-deep shallows": the shallow word wins over the "deep" in it.
    if (SHALLOW.test(note)) return 'shallow-water'
    return DEEP.test(note) ? 'deep-water' : kind === 'difficult' ? 'shallow-water' : 'water'
  }
  if (kind === 'floor') return fill === 'lava' ? 'lava' : null
  if (/\b(shallows|brine)\b/.test(note)) return 'shallow-water'
  for (const [re, t] of WORDS) if (re.test(note)) return t
  const byFill: Record<string, TerrainName> = { mud: 'mud', marsh: 'marsh', gravel: 'gravel', rock: 'rubble', stone: 'rubble', ice: 'ice', snow: 'deep-snow', leaves: 'undergrowth', lava: 'lava' }
  return byFill[fill] ?? (kind === 'hazard' ? null : 'rough')
}

/** Do two areas touch or overlap (by the box round each)? */
export function touching(a: Area, b: Area): boolean {
  const box = (s: Area): number[] => {
    if (s.type === 'circle') {
      const c = parseCell(s.center)
      return [c.col + 0.5 - s.radius, c.row + 0.5 - s.radius, c.col + 0.5 + s.radius, c.row + 0.5 + s.radius]
    }
    if (s.type === 'rect') {
      const p = parseCell(s.from)
      const q = parseCell(s.to)
      return [Math.min(p.col, q.col), Math.min(p.row, q.row), Math.max(p.col, q.col) + 1, Math.max(p.row, q.row) + 1]
    }
    const pts = s.points.map((p) => (Array.isArray(p) ? { col: p[0], row: p[1] } : parseCell(p)))
    return [Math.min(...pts.map((p) => p.col)), Math.min(...pts.map((p) => p.row)), Math.max(...pts.map((p) => p.col)), Math.max(...pts.map((p) => p.row))]
  }
  try {
    const p = box(a)
    const q = box(b)
    return p[0] <= q[2] && p[2] >= q[0] && p[1] <= q[3] && p[3] >= q[1]
  } catch {
    return false
  }
}

/** The ground of every area of a map. Water nobody gave a depth takes that of the first water it touches: one river, one depth. */
export function terrainsOf(areas: Area[]): (TerrainName | null)[] {
  const own = areas.map(terrainOf)
  return own.map((t, i) => {
    if (t !== 'water') return t
    const j = areas.findIndex((b, k) => k !== i && (own[k] === 'deep-water' || own[k] === 'shallow-water') && touching(areas[i], b))
    return j < 0 ? t : own[j]
  })
}

/**
 * The map with its ground named: every area worth telling apart gets its `terrain`, worked out here from the GM's
 * private words where they named none. Done before the map leaves the main process, so the words themselves stay there.
 */
export function nameGround(map: Shape[]): Shape[] {
  const areas = map.filter((s): s is Area => s.type === 'rect' || s.type === 'circle' || s.type === 'polygon')
  const named = new Map<Shape, TerrainName | null>()
  terrainsOf(areas).forEach((t, i) => named.set(areas[i], t))
  return map.map((s) => {
    const t = named.get(s)
    if (t) return { ...s, terrain: t } as Shape
    if (!named.has(s) || s.elevation === undefined || !HIDDEN.test((s.note ?? '').toLowerCase())) return s
    // A pit they haven't found gives nothing away: tokens' heights are worked out before this.
    const { elevation: _e, depth: _d, ...rest } = s
    return rest as Shape
  })
}
