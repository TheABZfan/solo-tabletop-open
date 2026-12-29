import { moonWords } from '../shared/calendar'
import { landmarkHint } from '../shared/cardLandmark'
import { z } from 'zod'
import { cardMusic, musicForMoment, travelMusic } from './autoMusic'
import type { Table } from './table'
import type { StepOutcome } from './stage'
import { TableError } from './jsonStore'
import { growTown, houseNear, sideSpot } from '../shared/town/grow'
import { SITE_NAME, slug, readTown, TOWN_MILES, TownInputSchema, type Town, type TownSiteKind } from '../shared/town/words'
import { noteVisit } from './album'
import { beenTo } from './mapPlaces'
import {
  BuysSchema,
  CardArtSchema,
  CoinError,
  DEFAULT_CURRENCY,
  DEFAULT_PACE,
  FeatureSchema,
  INDOOR_LAYOUTS,
  MapPlaceSchema,
  PACES,
  TIMES,
  WEATHER,
  WareSchema,
  SceneCardSchema,
  artNow,
  cardView,
  clockOf,
  daysText,
  describePurse,
  formatCoins,
  mapView,
  parsePrice,
  pay,
  purseValue,
  routeMiles,
  travelDays,
  wareId,
  weatherOf,
  type CardArt,
  type CardNpcView,
  type Coin,
  type MapPlace,
  type Pace,
  type RegionMap,
  type RegionMapView,
  type SceneCard,
  type SceneCardView,
  type TravelEntry,
  type ViewRef
} from '../shared/places'
import { cardPicture } from '../shared/cardArt'
import { lookFromWords } from '../shared/cardLook'
import type { Sheet } from '../shared/sheet'

// ---------------------------------------------------------------- helpers

export function currencyOf(table: Table): Coin[] {
  return table.sheets.system?.currency ?? DEFAULT_CURRENCY
}

export function paceOf(table: Table): Record<Pace, number> {
  return table.sheets.system?.travel ?? DEFAULT_PACE
}

export function currentView(table: Table): ViewRef {
  const v = table.campaign.current?.view
  if (!v || v.kind === 'battlemap') return { kind: 'battlemap' }
  if (v.kind === 'card' && table.cards.get(v.id)) return v
  if (v.kind === 'region' && table.maps.get(v.id)) return v
  return { kind: 'battlemap' }
}

export function npcFor(table: Table): (id: string) => CardNpcView | null {
  const cards = table.notes.cards()
  return (id: string) => {
    const c = cards.find((x) => x.id.toLowerCase() === id.toLowerCase() || x.name.toLowerCase() === id.toLowerCase())
    if (!c || !c.revealed) return null
    return { id: c.id, name: c.name, ...(c.attitude ? { attitude: c.attitude } : {}), ...(c.portrait ? { portrait: c.portrait } : {}) }
  }
}

/** The world this campaign is set in, by name. */
export const worldOf = (table: Table): string | null => (table.campaign.current as { world?: string | null } | null)?.world ?? null

/** A card's picture as it looks now: at the campaign's hour, in today's weather, dressed for the sort of place its name says. */
export function cardArtNow(table: Table, card: SceneCard): CardArt {
  return lookFromWords(artNow(card, { ...clockOf(table.campaign.current), moon: table.moon() }), `${card.name} ${card.subtitle ?? ''}`)
}

export function cardViewFor(table: Table, id: string): SceneCardView | null {
  const c = table.cards.get(id)
  return c ? cardView(id.toLowerCase(), c, currencyOf(table), npcFor(table), cardArtNow(table, c)) : null
}

/** What the window gets about places: the current card or map, and every unlocked map. */
export function placesView(table: Table): {
  view: ViewRef & { name?: string }
  card: SceneCardView | null
  region: RegionMapView | null
  maps: RegionMapView[]
  calendar: { day: number; time?: (typeof TIMES)[number] }
  currency: Coin[]
} {
  const v = currentView(table)
  const card = v.kind === 'card' ? cardViewFor(table, v.id) : null
  const regionMap = v.kind === 'region' ? table.maps.get(v.id) : undefined
  const region = regionMap ? mapView(v.kind === 'region' ? v.id : '', regionMap, (p) => beenTo(table, regionMap, p)) : null
  const maps = table.maps
    .entries()
    .filter(([, m]) => m.revealed)
    .map(([id, m]) => mapView(id, m, (p) => beenTo(table, m, p)))
  const c = table.campaign.current
  return {
    view: { ...v, ...(card ? { name: card.name } : region ? { name: region.name } : {}) },
    card,
    region,
    maps,
    calendar: { day: c?.day ?? 1, ...(c?.time ? { time: c.time } : {}) },
    currency: currencyOf(table)
  }
}

export function describePlaces(table: Table): string[] {
  const lines: string[] = []
  const v = currentView(table)
  const c = table.campaign.current
  lines.push(
    `Showing: ${v.kind === 'battlemap' ? 'the battlemap' : v.kind === 'card' ? `scene card "${table.cards.get(v.id)?.name}" (${v.id})` : `region map "${table.maps.get(v.id)?.name}" (${v.id})`}. Day ${c?.day ?? 1}${c?.time ? `, ${c.time}` : ''}${clockOf(c).weather ? `, ${clockOf(c).weather}` : ''}.`
  )
  const cards = table.cards.entries()
  if (cards.length) lines.push(`Scene cards: ${cards.map(([id, x]) => `${id} (${x.name}${x.shop ? ', shop' : ''})`).join(', ')}.`)
  const maps = table.maps.entries()
  if (maps.length) {
    lines.push(
      `Maps: ${maps
        .map(([id, m]) => {
          const hidden = m.places.filter((p) => p.hidden).length
          return `${id} (${m.name}, ${m.kind}, ${m.width}×${m.height} miles, ${m.revealed ? 'unlocked for the player' : 'not unlocked'}${m.party ? `, party at ${round(m.party.x)},${round(m.party.y)}` : ''}${hidden ? `, ${hidden} hidden place${hidden === 1 ? '' : 's'}` : ''})`
        })
        .join('; ')}.`
    )
  }
  return lines
}

const round = (n: number): number => Math.round(n * 10) / 10

// ---------------------------------------------------------------- the GM writes cards and maps

export const CardInputShape = {
  id: z.string().max(64).optional().describe('Card id (cards/<id>.json). Default: from the name'),
  name: z.string().max(80).optional(),
  subtitle: z.string().max(120).optional(),
  mood: z.string().max(1200).optional().describe('Two or three sentences of description'),
  art: CardArtSchema.optional(),
  npcs: z.array(z.string().max(64)).max(16).optional(),
  things: z.array(z.string().max(160)).max(16).optional(),
  ambience: z.string().max(400).nullable().optional(),
  music: z.string().max(400).nullable().optional(),
  shop: z.object({ name: z.string().max(80).optional(), note: z.string().max(300).optional(), wares: z.array(WareSchema).max(80), buys: BuysSchema.optional() }).nullable().optional(),
  gmNotes: z.string().max(20000).optional()
}
export const CardInputSchema = z.object(CardInputShape)
export type CardInput = z.infer<typeof CardInputSchema>

export function slugId(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'place'
  )
}

function checkPrices(table: Table, card: SceneCard): void {
  for (const w of card.shop?.wares ?? []) {
    try {
      parsePrice(w.price, currencyOf(table))
    } catch (err) {
      throw new TableError(`Ware "${w.name}": ${(err as Error).message}`)
    }
  }
}

/** Make or change a scene card. Fields given replace the card's; the rest are kept. */
export async function writeCard(table: Table, a: CardInput): Promise<{ id: string; card: SceneCard; created: boolean }> {
  const id = (a.id ?? (a.name ? slugId(a.name) : '')).toLowerCase()
  if (!id) throw new TableError('Give an id or a name.')
  const cur = table.cards.get(id)
  if (!cur && !a.name) throw new TableError(`There is no card "${id}" yet; give a name to make it.`)
  for (const ref of [a.ambience, a.music]) if (ref) await table.audio.resolve(ref)
  const { id: _id, shop, ...fields } = a
  const next: Record<string, unknown> = { schemaVersion: 1, ...(cur ?? {}) }
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) next[k] = v
  if (shop === null) delete next.shop
  else if (shop !== undefined) next.shop = shop
  if (a.art) next.drawnAt = clockOf(table.campaign.current)
  const parsed = SceneCardSchema.safeParse(next)
  if (parsed.success) checkPrices(table, parsed.data)
  const card = await table.cards.save(id, next)
  // The player is looking at it: the album keeps what they see now.
  const on = currentView(table)
  if (on.kind === 'card' && on.id === id) await noteVisit(table, id, true)
  return { id, card, created: !cur }
}

/** On a town map a place may say what it is near instead of where it is. */
const PlaceInputSchema = MapPlaceSchema.omit({ notes: true }).partial({ x: true, y: true }).extend({
  near: z.string().max(60).optional().describe('Town maps, instead of x and y: a house near this place, district or side ("market-square", "Docks", "north")')
})

export const MapInputShape = {
  id: z.string().max(64).optional().describe('Map id (maps/<id>.json). Default: from the name'),
  name: z.string().max(80).optional(),
  kind: z.enum(['region', 'city']).optional(),
  width: z.number().min(0.1).max(5000).optional().describe('Miles across'),
  height: z.number().min(0.1).max(5000).optional().describe('Miles down'),
  features: z.array(FeatureSchema).max(400).optional(),
  places: z.array(PlaceInputSchema).max(200).optional(),
  town: TownInputSchema.nullable().optional().describe('Grow a whole town from a few words, e.g. "walled river town, castle in the north, temple, market" (null removes it)'),
  party: z.object({ x: z.number(), y: z.number() }).nullable().optional(),
  revealed: z.boolean().optional(),
  ambience: z.string().max(400).nullable().optional(),
  music: z.string().max(400).nullable().optional(),
  seed: z.number().int().min(0).max(1e9).optional(),
  image: z
    .string()
    .max(300)
    .nullable()
    .optional()
    .describe('Draw the map on a picture: "world:<file in the world folder>" or a picture file in the campaign folder (null removes it)'),
  gmNotes: z.string().max(20000).optional()
}
export const MapInputSchema = z.object(MapInputShape)
export type MapInput = z.infer<typeof MapInputSchema>

export async function writeMap(table: Table, a: MapInput): Promise<{ id: string; map: RegionMap; created: boolean; dropped: string[] }> {
  const id = (a.id ?? (a.name ? slugId(a.name) : '')).toLowerCase()
  if (!id) throw new TableError('Give an id or a name.')
  const cur = table.maps.get(id)
  if (!cur && (!a.name || (!a.town && (!a.width || !a.height)))) throw new TableError(`There is no map "${id}" yet; give name, width and height (miles) to make it (a grown town needs only name and town).`)
  for (const ref of [a.ambience, a.music]) if (ref) await table.audio.resolve(ref)
  const { id: _id, town, ...fields } = a
  if (a.image) await table.checkMapImage(a.image)
  const next: Record<string, unknown> = { schemaVersion: 1, ...(cur ?? {}) }
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) next[k] = v
  if (next.image === null) delete next.image
  if (town) {
    next.town = readTown(town, cur?.town)
    const size = (next.town as Town).size
    if (!cur?.town || cur.town.size !== size) [next.width, next.height] = [a.width ?? TOWN_MILES[size][0], a.height ?? TOWN_MILES[size][1]]
    if (!cur && !a.kind) next.kind = 'city'
  } else if (town === null) delete next.town
  // The player's notes stay with their place, and what they have read about it stays until the GM writes it anew.
  const given = a.places?.map((p) => {
    const was = cur?.places.find((q) => q.id === p.id)
    return { ...(was?.notes ? { notes: was.notes } : {}), ...(was?.about ? { about: was.about } : {}), ...p }
  })
  next.places = townPlaces(id, next, cur, given)
  const map = await table.maps.save(id, next)
  const dropped = (cur?.places ?? []).filter((p) => !map.places.some((q) => q.id === p.id)).map((p) => p.name)
  return { id, map, created: !cur, dropped }
}

/**
 * The places of a map as they will be saved. A grown town brings its own (gates, castle, market...), which keep the
 * GM's names, notes and links when the town is grown again; the GM's other places may ask for a house near something.
 */
function townPlaces(id: string, next: Record<string, unknown>, cur: RegionMap | undefined, given: z.infer<typeof PlaceInputSchema>[] | undefined): MapPlace[] {
  const list: z.infer<typeof PlaceInputSchema>[] = given ?? cur?.places ?? []
  const town = next.town as Town | undefined
  if (!town || next.image) {
    const lost = list.find((p) => p.x === undefined || p.y === undefined)
    if (lost) throw new TableError(`Place "${lost.id}" needs x and y ("near" works only on a map with a town).`)
    // A town taken off the map takes the places painted with it along.
    const painted = cur?.town && !cur.image ? new Set(cur.places.filter((p) => p.drawn).map((p) => p.id)) : null
    return list.filter((p) => !(painted?.has(p.id) && p.drawn)).map(({ near: _near, ...p }) => p as MapPlace)
  }
  const [w, h] = [next.width as number, next.height as number]
  const plan = growTown(town, id, w, h)
  const per = w / plan.w
  const made: MapPlace[] = [
    ...plan.sites.map((s) => ({ id: s.id, name: s.name, x: s.at[0] * per, y: s.at[1] * per, mark: SITE_MARK[s.what] ?? 'landmark', drawn: true })),
    ...plan.gates.map((g) => ({ id: g.id, name: g.name, x: g.at[0] * per, y: g.at[1] * per, mark: 'gate' as const, drawn: true }))
  ].map((p) => ({ ...p, x: Math.round(p.x * 1e4) / 1e4, y: Math.round(p.y * 1e4) / 1e4 }))
  const was = new Map<string, z.infer<typeof PlaceInputSchema>>()
  for (const p of [...(cur?.places ?? []), ...(given ?? [])]) was.set(p.id, { ...was.get(p.id), ...p })
  const ids = new Set(made.map((p) => p.id))
  const out: MapPlace[] = made.map((p) => {
    const { near: _near, ...kept }: Partial<z.infer<typeof PlaceInputSchema>> = was.get(p.id) ?? {}
    // A new name in the recipe wins over the old recipe's; a name the GM gave the place itself stays.
    const before = cur?.town?.sites.some((s) => (s.name ?? SITE_NAME[s.what]) === kept.name) && !given?.some((g) => g.id === p.id)
    return { ...p, ...kept, ...(before ? { name: p.name } : {}), x: p.x, y: p.y, mark: p.mark, drawn: true }
  })
  const spots: Record<string, [number, number]> = {}
  for (const d of plan.districts) for (const k of [d.name.toLowerCase(), slug(d.name)]) spots[k] = d.at
  const know = (p: MapPlace): void => {
    for (const k of [p.name.toLowerCase(), p.id]) spots[k] = [p.x / per, p.y / per]
  }
  out.forEach(know)
  const taken = plan.sites.map((s) => s.at)
  for (const { near, ...p } of list) {
    if (ids.has(p.id) || (p.drawn && p.x !== undefined && cur?.places.some((q) => q.id === p.id && q.drawn))) continue
    let at: [number, number] | null = p.x !== undefined && p.y !== undefined ? [p.x / per, p.y / per] : null
    if (near || !at) {
      const key = (near ?? '').trim().toLowerCase()
      if (!key) throw new TableError(`Place "${p.id}" needs x and y, or near.`)
      const from = spots[key] ?? spots[slug(key)] ?? sideSpot(plan, key)
      if (!from) throw new TableError(`"${near}" is not on the map of ${String(next.name)}. Near can be: ${[...new Set([...out.map((q) => q.id), ...plan.districts.map((d) => d.name)])].join(', ')}, or a side (north, south-east, centre).`)
      at = houseNear(plan, from, taken) ?? from
    }
    taken.push(at)
    const { drawn: _drawn, ...rest } = p
    const placed: MapPlace = { ...rest, x: Math.round(at[0] * per * 1e4) / 1e4, y: Math.round(at[1] * per * 1e4) / 1e4 }
    out.push(placed)
    know(placed)
  }
  return out
}
const SITE_MARK: Partial<Record<TownSiteKind, MapPlace['mark']>> = { market: 'market', castle: 'castle', palace: 'castle', temple: 'temple', tower: 'tower', docks: 'port' }

/** Unlock or lock a map for the Maps tab; reveal or hide places and named features. */
export async function revealMap(table: Table, ref: string, a: { revealed?: boolean; show?: string[]; hide?: string[] }): Promise<string> {
  const { id, item } = table.maps.find(ref)
  const missing: string[] = []
  const shown: string[] = []
  const hidden: string[] = []
  const next = structuredClone(item)
  const mark = (names: string[] | undefined, hide: boolean): void => {
    for (const n of names ?? []) {
      const key = n.trim().toLowerCase()
      const places = next.places.filter((p) => p.id === key || p.name.toLowerCase() === key)
      const feats = next.features.filter((f) => f.name?.toLowerCase() === key || f.text?.toLowerCase() === key)
      if (!places.length && !feats.length) missing.push(n)
      for (const p of places) p.hidden = hide
      for (const f of feats) f.hidden = hide
      if (places.length || feats.length) (hide ? hidden : shown).push(places[0]?.name ?? n)
    }
  }
  mark(a.show, false)
  mark(a.hide, true)
  if (missing.length) throw new TableError(`"${missing.join('", "')}" is not a place or named feature on ${item.name}. Places: ${item.places.map((p) => p.id).join(', ')}.`)
  const wasRevealed = !!item.revealed
  if (a.revealed !== undefined) next.revealed = a.revealed
  else if (!a.show && !a.hide) next.revealed = true
  await table.maps.save(id, next)
  const bits: string[] = []
  if (a.revealed !== undefined || (!a.show && !a.hide)) bits.push(`${item.name} is ${next.revealed ? 'unlocked in the Maps tab' : 'no longer in the Maps tab'}.`)
  if (shown.length) bits.push(`Revealed: ${shown.join(', ')}.`)
  if (hidden.length) bits.push(`Hidden: ${hidden.join(', ')}.`)
  if (next.revealed && !wasRevealed) {
    await table.logLine('gm', 'view', `New map: ${item.name} (see the Maps tab).`)
    table.emit('maps-unlocked', [id])
  } else if (shown.length && next.revealed) await table.logLine('gm', 'view', `${item.name}: ${shown.join(', ')} marked on the map.`)
  return bits.join(' ')
}

// ---------------------------------------------------------------- switching views (a step)

export const ViewStepShape = z.object({
  type: z.literal('view'),
  view: z.enum(['battlemap', 'card', 'region']),
  id: z.string().max(64).optional().describe('The card or map id (or a battlemap scene id, which also switches scene)'),
  keep_sound: z.boolean().optional().describe("Don't change ambience or music to the view's own")
})
export type ViewStep = z.infer<typeof ViewStepShape>

export function checkViewStep(table: Table, s: ViewStep): void {
  if (s.view === 'card') {
    if (!s.id) throw new TableError('Give the card id.')
    table.cards.find(s.id)
  } else if (s.view === 'region') {
    if (!s.id) throw new TableError('Give the map id.')
    table.maps.find(s.id)
  }
}

async function followSound(table: Table, a: { ambience?: string | null; music?: string | null }): Promise<string[]> {
  const said: string[] = []
  for (const ch of ['ambience', 'music'] as const) {
    const ref = a[ch]
    if (ref === undefined) continue
    try {
      const r = await table.audio.set(ch, ref)
      if (r.changed) said.push(r.now ? `${ch} "${r.now.label}"` : `${ch} off`)
    } catch (err) {
      said.push(`(${ch} not changed: ${(err as Error).message})`)
    }
  }
  return said
}

/**
 * What the GM hears about the picture's hour and weather when a card comes up. A card just written with weather of its
 * own sets the day's weather when nothing else has, so the next place outdoors is under the same sky.
 */
async function skyOverCard(table: Table, id: string, card: SceneCard): Promise<string> {
  const now = clockOf(table.campaign.current)
  const own = card.art ?? {}
  const fresh = card.drawnAt?.day === now.day && card.drawnAt.time === now.time
  const outdoors = !INDOOR_LAYOUTS.includes(own.layout ?? 'blank')
  if (fresh && outdoors && own.weather && !own.hold && !now.weather)
    await table.campaign.update((c) => ({ next: { ...c, weather: { day: now.day, is: weatherOf(own.weather!) } }, result: null }))
  const art = cardArtNow(table, card)
  // The moon only where it can be seen and the recipe leaves it to the calendar.
  const seen = outdoors && art.time === 'night' && art.moon !== undefined && !art.parts?.some((p) => p.part === 'moon') && ['clear', 'wind', 'heat'].includes(art.weather ?? 'clear')
  const moon = seen ? `, ${moonWords(art.moon!)}` : ''
  const bits = [` The picture shows ${art.time ?? 'day'}${outdoors && art.weather ? `, ${art.weather}` : ''}${moon}${own.hold ? ' (held)' : ''}.`]
  if (fresh && !own.hold && own.time && now.time && own.time !== now.time)
    bits.push(` The clock says ${now.time}: set it with pass_time time: "${own.time}", or the next place will be drawn at ${now.time}.`)
  const famous = landmarkHint(worldOf(table), { ...card, art })
  if (famous) bits.push(` ${famous}`)
  const { faults } = cardPicture(art, id)
  if (faults.length) bits.push(` PICTURE FAULT: ${faults.join('; ')}. Mend it with write_scene_card.`)
  return bits.join('')
}

export async function runViewStep(table: Table, s: ViewStep): Promise<StepOutcome<string>> {
  let ref: ViewRef
  let name: string
  let sound: { ambience?: string | null; music?: string | null } = {}
  let sky = ''
  if (s.view === 'battlemap') {
    if (s.id) await table.setScene(s.id)
    ref = { kind: 'battlemap' }
    name = table.scene?.name ?? 'the battlemap'
    sound = { ambience: table.scene?.ambience, music: table.scene?.music }
  } else if (s.view === 'card') {
    const { id, item } = table.cards.find(s.id!)
    ref = { kind: 'card', id }
    name = item.name
    sound = { ambience: item.ambience, music: item.music }
    sky = await skyOverCard(table, id, item)
  } else {
    const { id, item } = table.maps.find(s.id!)
    ref = { kind: 'region', id }
    name = item.name
    sound = { ambience: item.ambience, music: item.music }
  }
  const before = currentView(table)
  const same = JSON.stringify(before) === JSON.stringify(ref)
  await table.campaign.update((c) => ({ next: { ...c, view: ref }, result: null }))
  if (ref.kind === 'card' && !same) await noteVisit(table, ref.id)
  const said = s.keep_sound ? [] : await followSound(table, sound)
  // A new place whose card names no music gets the music of its kind of place.
  if (!same && !s.keep_sound && sound.music === undefined && ref.kind === 'card') {
    const fits = cardMusic(table.cards.get(ref.id) ?? {}, table.campaign.current?.time)
    const now = fits && (await musicForMoment(table, fits))
    if (now) said.push(now)
  }
  table.emit('change')
  const gm = `${same ? 'Still showing' : 'Now showing'} ${s.view === 'battlemap' ? `the battlemap (${name})` : s.view === 'card' ? `the scene card "${name}"` : `the map "${name}"`}.${said.length ? ` Sound: ${said.join(', ')}.` : ''}${sky}`
  if (same && !said.length) return { result: gm, secret: true }
  const text = s.view === 'region' ? `The map: ${name}.` : `The scene: ${name}.`
  return { result: gm, log: { kind: 'view', text }, cue: { kind: 'view', view: ref, text: name } }
}

// ---------------------------------------------------------------- travel (a step)

const Where = z.union([z.string().min(1).max(64), z.tuple([z.number(), z.number()])]).describe('A place id or name, or [x, y] in miles')

export const TravelStepShape = z.object({
  type: z.literal('travel'),
  map: z.string().max(64).optional().describe('Default: the map on show, or the only map'),
  to: Where.optional().describe('Where the party ends up; left out: a day without moving (camp, rest)'),
  via: z.array(Where).max(30).optional().describe('Places or points on the way (follow the road)'),
  pace: z.enum(PACES).optional(),
  days: z.number().min(0).max(365).optional().describe('Override the days worked out from the miles'),
  weather: z.enum(WEATHER).optional(),
  time: z.enum(TIMES).optional().describe('Time of day on arrival'),
  note: z.string().max(300).optional()
})
export type TravelStep = z.infer<typeof TravelStepShape>

export function travelMap(table: Table, ref?: string): { id: string; item: RegionMap } {
  if (ref) return table.maps.find(ref)
  const v = currentView(table)
  if (v.kind === 'region') return table.maps.find(v.id)
  const withParty = table.maps.entries().filter(([, m]) => m.party)
  if (withParty.length === 1) return { id: withParty[0][0], item: withParty[0][1] }
  const all = table.maps.entries()
  if (all.length === 1) return { id: all[0][0], item: all[0][1] }
  throw new TableError(`Say which map: ${all.map(([id]) => id).join(', ') || 'there are none yet (make one with write_map)'}.`)
}

function pointOf(m: RegionMap, w: string | [number, number]): { x: number; y: number; name: string; placeId?: string } {
  if (Array.isArray(w)) return { x: w[0], y: w[1], name: `${round(w[0])}, ${round(w[1])}` }
  const key = w.trim().toLowerCase()
  const p = m.places.find((x) => x.id === key || x.name.toLowerCase() === key)
  if (!p) throw new TableError(`There is no place "${w}" on ${m.name}. Places: ${m.places.map((x) => x.id).join(', ')}.`)
  return { x: p.x, y: p.y, name: p.name, placeId: p.id }
}

export function nameAt(m: RegionMap, pt: { x: number; y: number }): string {
  const near = m.places.filter((p) => !p.hidden).find((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < Math.max(0.3, m.width / 200))
  return near?.name ?? 'the wilds'
}

export function checkTravelStep(table: Table, s: TravelStep): void {
  const { item } = travelMap(table, s.map)
  if (s.to !== undefined) pointOf(item, s.to)
  for (const v of s.via ?? []) pointOf(item, v)
  if (s.to !== undefined && !item.party) {
    // Fine: the party starts at the first point.
  }
}

export async function runTravelStep(table: Table, s: TravelStep): Promise<StepOutcome<string>> {
  const { id, item } = travelMap(table, s.map)
  const pace = s.pace ?? 'normal'
  const startDay = table.campaign.current?.day ?? 1
  const from = item.party ?? (s.to !== undefined ? pointOf(item, s.to) : { x: item.width / 2, y: item.height / 2 })
  const fromName = nameAt(item, from)
  const route = [{ x: from.x, y: from.y }, ...(s.via ?? []).map((v) => pointOf(item, v)), ...(s.to !== undefined ? [pointOf(item, s.to)] : [])]
  const miles = s.to !== undefined ? routeMiles(route) : 0
  const days = s.days ?? (s.to !== undefined ? travelDays(miles, pace, paceOf(table)) : 1)
  const end = route[route.length - 1]
  const toName = s.to !== undefined ? nameAt(item, end) : fromName
  const entry: TravelEntry = {
    day: startDay,
    days,
    from: fromName,
    to: toName,
    miles,
    ...(s.to !== undefined ? { pace } : {}),
    ...(s.weather ? { weather: s.weather } : {}),
    ...(s.time ? { time: s.time } : {}),
    ...(s.note ? { note: s.note } : {})
  }
  await table.maps.update(id, (m) => ({ ...m, party: { x: end.x, y: end.y }, log: [...m.log, entry].slice(-2000) }))
  const advance = Math.ceil(days)
  await table.campaign.update((c) => ({ next: { ...c, day: (c.day ?? 1) + advance, ...(s.time ? { time: s.time } : {}), ...(s.weather ? { weather: { day: (c.day ?? 1) + advance, is: s.weather } } : {}) }, result: null }))
  // Travel happens on the map: bring it up.
  if (JSON.stringify(currentView(table)) !== JSON.stringify({ kind: 'region', id })) {
    await table.campaign.update((c) => ({ next: { ...c, view: { kind: 'region', id } }, result: null }))
  }
  const now = await musicForMoment(table, item.music ?? travelMusic(s.to !== undefined, s.weather))
  table.emit('change')
  const dayText = advance > 1 ? `Days ${startDay}–${startDay + advance - 1}` : `Day ${startDay}`
  const weather = s.weather ? ` Weather: ${s.weather}.` : ''
  const text =
    s.to !== undefined
      ? `${dayText}: ${fromName} → ${toName}, ${miles} miles at a ${pace} pace (${daysText(days)}).${weather}${s.note ? ` ${s.note}` : ''}`
      : `${dayText}: ${s.note ?? `the party stays at ${fromName}`}.${weather}`
  const gm = `${text} The party marker is at ${round(end.x)}, ${round(end.y)} on ${item.name}; it is now day ${startDay + advance}.${now ? ` Sound: ${now}.` : ''}`
  const path = route.map((p) => [p.x, p.y] as [number, number])
  return {
    result: gm,
    log: { kind: 'travel', text },
    cue: { kind: 'travel', mapId: id, path, ms: s.to !== undefined ? Math.min(6000, 1200 + path.length * 400 + miles * 20) : 600 }
  }
}

// ---------------------------------------------------------------- the player's actions

function playerSheet(table: Table): Sheet {
  const pc = table.sheets.list().find((s) => s.kind === 'pc')
  if (!pc) throw new TableError("There's no character sheet to buy for.")
  return pc
}

/** The player buys from the shop on the scene card on show; with `as`, the AI player buys for one of its own characters. */
export async function playerBuy(table: Table, cardId: string, ware: string, count: number, as?: { sheet: string; name: string }): Promise<{ text: string }> {
  if (table.stage.busy) throw new TableError("The GM's turn is playing. Wait until it's done (or press Skip).")
  const v = currentView(table)
  if (v.kind !== 'card' || v.id !== cardId.toLowerCase()) throw new TableError('That shop is not on the table any more.')
  const card = table.cards.get(cardId)
  if (!card?.shop) throw new TableError('There is nothing for sale here.')
  const index = card.shop.wares.findIndex((w, i) => !w.hidden && wareId(w, i) === ware)
  if (index < 0) throw new TableError("That isn't for sale any more.")
  const w = card.shop.wares[index]
  const n = Math.floor(count)
  if (!(n >= 1 && n <= 1000)) throw new TableError('Buy at least one.')
  if (w.stock !== undefined && w.stock !== null && w.stock < n) throw new TableError(w.stock === 0 ? `${w.name} is sold out.` : `Only ${w.stock} left.`)
  const currency = currencyOf(table)
  let cost: number
  try {
    cost = parsePrice(w.price, currency) * n
  } catch (err) {
    throw new TableError(`${w.name} has no proper price; ask the GM. (${(err as Error).message})`)
  }
  const sheet = as ? table.sheets.require(as.sheet) : playerSheet(table)
  const purse: Record<string, number> = {}
  for (const c of currency) purse[c.key] = Number(sheet.values[c.key] ?? 0) || 0
  let after: Record<string, number>
  try {
    after = pay(purse, cost, currency)
  } catch (err) {
    if (err instanceof CoinError) throw new TableError(err.message)
    throw err
  }
  const units = n * (w.bundle ?? 1)
  let where = ''
  const ch = await table.sheets.update(sheet.id, (s) => {
    const values = { ...s.values }
    for (const c of currency) if (after[c.key] !== purse[c.key] || values[c.key] !== undefined) values[c.key] = after[c.key]
    const out = { ...s, values }
    const ammo = w.ammo?.toLowerCase()
    const res = ammo ? s.resources.find((r) => r.id.toLowerCase() === ammo || r.name.toLowerCase() === ammo) : undefined
    if (res) {
      out.resources = s.resources.map((r) => (r === res ? { ...r, current: r.current + units, max: Math.max(r.max, r.current + units) } : r))
      where = `${res.name}: ${res.current + units}`
      return out
    }
    const same = s.inventory.find((it) => it.name.toLowerCase() === w.name.toLowerCase())
    if (same) {
      out.inventory = s.inventory.map((it) => (it === same ? { ...it, qty: it.qty + units } : it))
      where = `${same.name} ×${same.qty + units}`
    } else {
      const ids = new Set(s.inventory.map((it) => it.id))
      let id = slugId(w.name)
      for (let k = 2; ids.has(id); k++) id = `${slugId(w.name)}-${k}`
      out.inventory = [
        ...s.inventory,
        { id, name: w.name, qty: units, ...(w.weight !== undefined ? { weight: Math.round((w.weight / (w.bundle ?? 1)) * 100) / 100 } : {}), ...(w.description ? { notes: w.description } : {}) }
      ]
      where = `${w.name} ×${units}`
    }
    return out
  })
  const oldStock = w.stock ?? null
  if (oldStock !== null) {
    await table.cards.update(cardId, (c) => {
      const wares = [...c.shop!.wares]
      wares[index] = { ...wares[index], stock: Math.max(0, (wares[index].stock ?? 0) - n) }
      return { ...c, shop: { ...c.shop!, wares } }
    })
  }
  const what = `${n > 1 && (w.bundle ?? 1) === 1 ? `${n} × ` : n > 1 ? `${n} × ` : ''}${w.name}`
  const paid = formatCoins(cost, currency)
  const shopName = card.shop.name ?? card.name
  const coinsNow = describePurse(after, currency)
  await table.sheetDone(
    ch,
    `${as?.name ?? table.playerName} buys ${what} for ${paid} at ${shopName} (${describePurse(purse, currency)} → ${coinsNow}; ${where}).${oldStock !== null ? ` Stock left: ${oldStock - n}.` : ''}`,
    `buying ${what}`,
    `${sheet.name} buys ${what} for ${paid} at ${shopName}.`,
    oldStock !== null ? { cardId: cardId.toLowerCase(), wareIndex: index, stock: oldStock } : undefined
  )
  return { text: `Bought ${what} for ${paid}. ${as ? sheet.name + ' has' : 'You have'} ${coinsNow} left.` }
}

/** Put the stock back after Undo of a purchase. */
export async function restoreStock(table: Table, r: { cardId: string; wareIndex: number; stock: number | null }): Promise<void> {
  const card = table.cards.get(r.cardId)
  if (!card?.shop?.wares[r.wareIndex]) return
  await table.cards.update(r.cardId, (c) => {
    const wares = [...c.shop!.wares]
    wares[r.wareIndex] = { ...wares[r.wareIndex], stock: r.stock }
    return { ...c, shop: { ...c.shop!, wares } }
  })
}

export type PinEdit = { action: 'add'; x: number; y: number; text: string } | { action: 'delete'; index: number; was?: string }

/** The player adds or removes one of their notes pinned on a map. */
export async function playerPin(table: Table, mapId: string, e: PinEdit): Promise<void> {
  const m = table.maps.get(mapId)
  if (!m?.revealed && currentView(table).kind !== 'region') throw new TableError('That map is not unlocked.')
  if (!m) throw new TableError('That map is gone.')
  const mapName = m.name
  if (e.action === 'add') {
    const text = e.text.trim().slice(0, 200)
    if (!text) throw new TableError('Write something for the pin.')
    if (!(e.x >= 0 && e.y >= 0 && e.x <= m.width && e.y <= m.height)) throw new TableError('That spot is off the map.')
    await table.maps.update(mapId, (x) => ({ ...x, pins: [...x.pins, { x: round(e.x), y: round(e.y), text, by: 'player' as const }].slice(-200) }))
    const near = nameNear(m, e)
    await table.events.append('map', `${table.playerName} pinned a note on ${mapName}${near}: "${text}"`)
    return
  }
  const pin = m.pins[e.index]
  if (!pin || pin.by !== 'player' || (e.was !== undefined && pin.text !== e.was)) throw new TableError('That pin has changed; try again.')
  await table.maps.update(mapId, (x) => ({ ...x, pins: x.pins.filter((_, i) => i !== e.index) }))
  await table.events.append('map', `${table.playerName} removed the pin "${pin.text}" from ${mapName}.`)
}

function nameNear(m: RegionMap, pt: { x: number; y: number }): string {
  let best: { name: string; d: number } | null = null
  for (const p of m.places) {
    if (p.hidden) continue
    const d = Math.hypot(p.x - pt.x, p.y - pt.y)
    if (!best || d < best.d) best = { name: p.name, d }
  }
  if (!best) return ` at ${round(pt.x)}, ${round(pt.y)}`
  return best.d < m.width / 40 ? ` at ${best.name}` : ` about ${Math.round(best.d)} mile${Math.round(best.d) === 1 ? '' : 's'} from ${best.name}`
}

/** The player sends the GM a route they planned on a map. */
export async function playerRoute(table: Table, mapId: string, points: { x: number; y: number }[]): Promise<string> {
  const m = table.maps.get(mapId)
  if (!m) throw new TableError('That map is gone.')
  if (points.length < 2 || points.length > 40) throw new TableError('Click at least two spots for a route.')
  const miles = routeMiles(points)
  const per = paceOf(table)
  const names = points.map((p) => {
    const near = m.places.filter((x) => !x.hidden).find((x) => Math.hypot(x.x - p.x, x.y - p.y) < m.width / 40)
    return near?.name ?? `(${round(p.x)}, ${round(p.y)})`
  })
  const text = `${table.playerName} plans a route on ${m.name}: ${names.join(' → ')}, ${miles} miles (about ${daysText(travelDays(miles, 'normal', per))} at a normal pace, ${daysText(travelDays(miles, 'fast', per))} fast, ${daysText(travelDays(miles, 'slow', per))} slow).`
  await table.events.append('map', text)
  return text
}

export { purseValue, mapView }
