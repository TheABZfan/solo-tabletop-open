import { z } from 'zod'
import type { Table } from './table'
import { TableError } from './jsonStore'
import { currentView, nameAt, npcFor, travelMap, writeMap, type MapInput } from './places'
import { MARKS, PLACE_ID_RE, type MapPlace, type PlaceNoteEdit, type PlacePage, type RegionMap } from '../shared/places'
import { slug } from '../shared/town/words'

// One place on a region or city map: the GM marks it, the player opens it and writes notes about it.

// ---------------------------------------------------------------- the GM

const DIRECTIONS = {
  north: [0, -1],
  'north-east': [1, -1],
  east: [1, 0],
  'south-east': [1, 1],
  south: [0, 1],
  'south-west': [-1, 1],
  west: [-1, 0],
  'north-west': [-1, -1]
} as const
type Direction = keyof typeof DIRECTIONS

export const MarkPlaceShape = {
  map: z.string().max(64).optional().describe('Map id or name. Default: the map on show, or the only map'),
  id: z.string().max(64).optional().describe('The place to change, or an id for a new one (default: from the name)'),
  name: z.string().min(1).max(60).optional(),
  x: z.number().optional().describe('Miles from the left edge'),
  y: z.number().optional().describe('Miles from the top edge'),
  near: z.string().max(60).optional().describe('A place on the map, instead of x and y (with direction and miles); on a town map also a district or side'),
  direction: z.enum(Object.keys(DIRECTIONS) as [Direction, ...Direction[]]).optional(),
  miles: z.number().min(0).max(5000).optional(),
  mark: z.enum(MARKS).optional(),
  note: z.string().max(300).nullable().optional().describe('One line the player reads'),
  about: z.string().max(3000).nullable().optional().describe('What the player knows about it: a few short paragraphs, a blank line between them'),
  card: z.string().max(64).nullable().optional().describe('Scene card id; its picture shows once the player has been there'),
  scene: z.string().max(64).nullable().optional().describe('Battlemap scene id'),
  lore: z.string().max(200).nullable().optional().describe('read_lore id'),
  hidden: z.boolean().optional(),
  remove: z.boolean().optional()
}
const MarkPlaceSchema = z.object(MarkPlaceShape)
export type MarkPlaceInput = z.infer<typeof MarkPlaceSchema>

const round = (n: number): number => Math.round(n * 100) / 100

function findPlace(m: RegionMap, ref: string): MapPlace | undefined {
  const key = ref.trim().toLowerCase()
  return m.places.find((p) => p.id === key) ?? m.places.find((p) => p.name.toLowerCase() === key)
}

function requirePlace(m: RegionMap, ref: string): MapPlace {
  const p = findPlace(m, ref)
  if (!p) throw new TableError(`There is no place "${ref}" on ${m.name}. Places: ${m.places.map((x) => x.id).join(', ') || 'none yet'}.`)
  return p
}

/** Where the GM wants it: x and y, or so many miles from another place. Null: a town finds a house near something. */
function spotFor(m: RegionMap, a: MarkPlaceInput): { x: number; y: number } | null {
  if (a.near === undefined) {
    if (a.direction || a.miles !== undefined) throw new TableError('direction and miles need near: the place to measure from.')
    if (a.x === undefined || a.y === undefined) throw new TableError('Give both x and y (miles from the top-left), or near with direction and miles.')
    return { x: a.x, y: a.y }
  }
  if (a.x !== undefined || a.y !== undefined) throw new TableError('Give x and y, or near; not both.')
  if (!a.direction || a.miles === undefined) {
    if (m.town && !m.image && !a.direction && a.miles === undefined) return null
    throw new TableError(`near "${a.near}" needs a direction (${Object.keys(DIRECTIONS).join(', ')}) and miles.`)
  }
  const from = requirePlace(m, a.near)
  const [dx, dy] = DIRECTIONS[a.direction]
  const k = a.miles / Math.hypot(dx, dy)
  return { x: round(from.x + dx * k), y: round(from.y + dy * k) }
}

/** Add, change, move or remove one place; the rest of the map is left alone. */
export async function markPlace(table: Table, a: MarkPlaceInput): Promise<{ id: string; map: RegionMap; text: string }> {
  const { id: mapId, item: m } = travelMap(table, a.map)
  const ref = a.id ?? a.name
  if (!ref) throw new TableError('Give the name of the place (or its id).')
  const old = findPlace(m, ref)
  const placed = a.x !== undefined || a.y !== undefined || a.near !== undefined || a.direction !== undefined || a.miles !== undefined
  if (old?.drawn && (a.remove || placed)) throw new TableError(`${old.name} is drawn on the map itself, so it can't be ${a.remove ? 'removed' : 'moved'}.`)

  if (a.remove) {
    const gone = old ?? requirePlace(m, ref)
    const r = await writeMap(table, { id: mapId, places: m.places.filter((p) => p !== gone) })
    return { id: mapId, map: r.map, text: `Removed ${gone.name} from ${m.name}.` }
  }

  const id = old?.id ?? slug(a.id ?? a.name!)
  if (!old && !a.name) throw new TableError(`There is no place "${ref}" on ${m.name}. Give a name and a spot to add it. Places: ${m.places.map((x) => x.id).join(', ') || 'none yet'}.`)
  if (!PLACE_ID_RE.test(id)) throw new TableError(`"${ref}" makes no usable id; give one in plain letters.`)
  if (!old && m.places.some((p) => p.id === id)) throw new TableError(`There is already a place with the id "${id}"; give another id.`)
  if (a.card) table.cards.find(a.card)

  const spot = old && !placed ? { x: old.x, y: old.y } : spotFor(m, a)
  if (spot && !(spot.x >= 0 && spot.y >= 0 && spot.x <= m.width && spot.y <= m.height))
    throw new TableError(`${round(spot.x)}, ${round(spot.y)} is off the map, which is ${m.width} by ${m.height} miles.`)
  const pick = <T>(given: T | null | undefined, was: T | undefined): T | undefined => (given === undefined ? was : (given ?? undefined))
  const next = {
    ...old,
    id,
    name: a.name ?? old!.name,
    x: spot?.x,
    y: spot?.y,
    ...(spot ? {} : { near: a.near }),
    mark: a.mark ?? old?.mark ?? ('landmark' as const),
    note: pick(a.note, old?.note),
    about: pick(a.about, old?.about),
    card: pick(a.card ? table.cards.find(a.card).id : a.card, old?.card),
    scene: pick(a.scene, old?.scene),
    lore: pick(a.lore, old?.lore),
    hidden: a.hidden ?? old?.hidden
  }
  const places: MapInput['places'] = old ? m.places.map((p) => (p === old ? next : p)) : [...m.places, next]
  const r = await writeMap(table, { id: mapId, places })
  const now = r.map.places.find((p) => p.id === id)!
  const near = r.map.places
    .filter((p) => p.id !== id)
    .map((p) => ({ name: p.name, d: Math.hypot(p.x - now.x, p.y - now.y) }))
    .sort((p, q) => p.d - q.d)
    .slice(0, 3)
    .map((p) => `${p.name} ${p.d < 10 ? Math.round(p.d * 10) / 10 : Math.round(p.d)} miles`)
  const seen = now.hidden ? 'Hidden from the player until reveal_map.' : r.map.revealed ? 'The player can open it in their Maps tab.' : 'The map itself is not in their Maps tab yet (reveal_map).'
  return {
    id: mapId,
    map: r.map,
    text: `${old ? 'Changed' : 'Marked'} ${now.name} (id ${id}) on ${m.name} at ${round(now.x)}, ${round(now.y)}.${near.length ? ` Nearest: ${near.join(', ')}.` : ''} ${seen}`
  }
}

// ---------------------------------------------------------------- the player

function partyAt(m: RegionMap, p: MapPlace): boolean {
  return !!m.party && nameAt(m, m.party) === p.name
}

/** The last day the travel log has the party at a place. */
function lastOnRoad(m: RegionMap, p: MapPlace): number | undefined {
  let last: number | undefined
  for (const l of m.log) {
    const day = l.to === p.name ? l.day + Math.ceil(l.days) : l.from === p.name ? l.day : undefined
    if (day !== undefined) last = Math.max(last ?? 0, day)
  }
  return last
}

/** Has the player been to this place: seen its scene, or travelled there? */
export function beenTo(t: Table, m: RegionMap, p: MapPlace): boolean {
  return (!!p.card && !!t.visits.get(p.card)) || partyAt(m, p) || lastOnRoad(m, p) !== undefined
}

/** A place on a map the player has (or is looking at), unless it is hidden from them. */
function playersPlace(t: Table, mapId: string, placeId: string): { m: RegionMap; p: MapPlace } | null {
  const m = t.maps.get(mapId)
  const v = currentView(t)
  if (!m || (!m.revealed && !(v.kind === 'region' && v.id === mapId.toLowerCase()))) return null
  const p = m.places.find((x) => x.id === placeId && !x.hidden)
  return p ? { m, p } : null
}

/** What the player saw there: the scene as it was when they last looked, never the card as it stands now. */
export function placePage(t: Table, mapId: string, placeId: string): PlacePage | null {
  const hit = playersPlace(t, mapId, placeId)
  if (!hit) return null
  const { m, p } = hit
  const seen = p.card ? t.visits.get(p.card) : undefined
  const days = [seen?.last, lastOnRoad(m, p)].filter((d): d is number => d !== undefined)
  const npc = npcFor(t)
  return {
    here: partyAt(m, p),
    visited: beenTo(t, m, p),
    ...(days.length ? { last: Math.max(...days) } : {}),
    ...(seen ? { scene: { id: p.card!.toLowerCase(), art: seen.art } } : {}),
    people: (seen?.people ?? []).map(npc).filter((n) => n !== null)
  }
}

/** The player writes a note about a place, or takes one away. The GM hears of it, as with their pins. */
export async function playerPlaceNote(t: Table, mapId: string, placeId: string, e: PlaceNoteEdit): Promise<void> {
  const hit = playersPlace(t, mapId, placeId)
  if (!hit) throw new TableError('That place is not on your map any more.')
  const { m, p } = hit
  const change = (fn: (notes: NonNullable<MapPlace['notes']>) => MapPlace['notes']): Promise<RegionMap> =>
    t.maps.update(mapId, (x) => ({ ...x, places: x.places.map((q) => (q.id === p.id ? { ...q, notes: fn(q.notes ?? []) } : q)) }))
  if (e.action === 'add') {
    const text = e.text.trim()
    if (!text) throw new TableError('Write something first.')
    if ((p.notes?.length ?? 0) >= 50) throw new TableError('That place is full of notes; remove one first.')
    await change((n) => [...n, { text, day: t.campaign.current?.day ?? 1 }])
    await t.events.append('map', `${t.playerName} wrote a note about ${p.name} on ${m.name}: "${text}"`)
    return
  }
  if (p.notes?.[e.index]?.text !== e.was) throw new TableError('That note has changed; try again.')
  await change((n) => n.filter((_, i) => i !== e.index))
  await t.events.append('map', `${t.playerName} removed the note "${e.was}" about ${p.name} on ${m.name}.`)
}
