import type { CardArt, CardHouses, CardPart } from './places'
import { hashSeed } from './places'
import {
  billboard,
  box,
  CARD_H,
  CARD_W,
  clamp,
  CLOTHS,
  CROWD,
  ellipse,
  esc,
  f,
  flat,
  flatQuad,
  frontQuad,
  groundShadow,
  INK,
  inkC,
  inkW,
  K,
  light,
  line,
  mix,
  moves,
  onto,
  P,
  poly,
  raw,
  rng,
  ROOFS,
  shade,
  sideQuad,
  tilted,
  tint,
  type Camera,
  type Ctx,
  type Light,
  type Move,
  type Pt
} from './cardDraw'
import { belongsOutdoors, boxOf, boxed, canStand, cardFaults, lampDrop, roomNear, fenceLine, inTheRow, lampRect, onWallRect, onLane, overlap, rectOf, roadLine, say, size, standing, midOf, footOf, wallHeight, wallRect, wallSpan, stripOf, worldOf, type Rect } from './cardSpace'
import { colonnade, cutaway, drawBays, fitting, roomAir, sized, trusses } from './cardSize'
import { grow, settle } from './cardSettle'
import { inItsHouse, ofTheRow, planStreet, type FarWindow, type HousePlan } from './cardStreet'
import { atHome, eastern, greatOf, isEast, landOf, type EastKind } from './cardEast'
import { eastGreat } from './cardEastGreat'
import { eastFront, eastSide } from './cardEastHomes'
import { eastDoor, eastFloor, eastWalls, eastWindow, roomFloor, roomWall } from './cardEastRoom'
import { eastGate, eastHanging, eastWall } from './cardEastYard'
import { kitAt } from './cardKit'
import { holyRoom, houseColours, houseKind, hungWindow, isHoly, regionalFront, regionalSide } from './cardHouses'
import { STRUNG, cityParts, cityStyle } from './cardCity'
import { drawRiver } from './cardBridge'
import { layRoad } from './cardRoads'
import { NEAR_TO, drawNearRoad, earthAt, farHills, farRoad, nearShapes, openings, softEdge } from './cardLand'
import { bridgeOver, pastBridge, riverAlone, viewOf } from './cardWays'
import { breakOff, charOf, drawHarmed, flamesOn, harmFor, isLow } from './cardBroken'
import { BUILDS, NEARS } from './cardBuilds'
import { atWork, awaits, bareSpire, canBuild, readWorks, stageOf, workParts, workRoom } from './cardWorks'
import { holyHouse } from './cardHoly'
import { drawHome, type Home } from './cardHome'
import { grazer } from './cardFigures'
import { solid, under, type Solid } from './cardSolid'
import { fallAt, giveSpins, turnOf, turnedFoot } from './cardTurn'
import { cityWall, drawCity, tradeSign } from './cardCityDraw'
import { cropOf, fieldDraws, longRows } from './cardField'
import { bareTree, peaks, scree, towerFront } from './cardCommon'
import { tradeOf } from './cardWares'
import { drawPatches, drawStone, onTheRoad, patchAt, patchesOf, plant, raysOf, shadowOf, throwsShadow } from './cardGround'
import { RAIN, drawSky, glints, skyFor, waterCol } from './cardSky'
import { fenceBit, rockFace, ruinWall, surf } from './cardScenery'
import { damageOf, debris, fallen, ravage, ravaged, readDamage, smokeOf, wreckSlope, type Ravage } from './cardDamage'
import { burntDefs, burntWood, harmedOnWall, leavesWith, litter, scorched, wreckedMast, wreckedRoom, wreckParts } from './cardWreck'
import { burn, charFilter, groundFire, type Char } from './cardFire'
import { dressParts } from './cardDress'
import { postTheWatch } from './cardGate'
import { atTheTop, drawHallway } from './cardHallway'
import { GROWING, plantOrchard } from './cardFarm'
import { plantedTree } from './cardOrchard'
import { planted } from './cardTrees'
import { fitsView, landmarkFor, paintFront, paintLandmark } from './cardLandmark'
import { cardLook, presetParts, type CardLook } from './cardLook'
import { farTree, doorstep, dressFront, hanging, puddles, richCobbles, richFloor, richGround, richHouse, richPine, richRound, richWalls, roofSlope, shaft, shaftBack, snowCap, sunSide, wallDecor, wet } from './cardRich'
import { PLANTS, WALLISH, tieOf, treeStyle, type Body, type Course, type Depth, type FortPlan, type Item, type Kind, type Setting, type Side, type Site, type Tie } from './cardTypes'
import { roomOnTop } from './cardWatch'
import { fortDraws, knollHeight, knollOutline, knollSlices, raised, smoke, type Knoll } from './cardFort'

export { CARD_H, CARD_W, esc } from './cardDraw'

/**
 * Scene card pictures (refined engine, 2026-12-21). The GM names the parts and says where they are in words (side:
 * left, centre, right; depth: front, middle, back). Each layout has a camera: a street seen down the road with houses
 * on both sides, a room seen from its doorway as a box (back wall, side walls, floor, beamed ceiling), or open land
 * in layers. Every part has its real size in metres, so the camera makes far things small; far things fade into the
 * haze; dusk and night darken everything but the pools around lamps, fires and lit windows. Individual people are
 * never drawn (the player's choice): a vague, faceless crowd is, when asked for.
 *
 * Old recipes gave every part a box in percent (x the centre, y the bottom). Those numbers are read as a side and a
 * depth, so old cards draw with the new engine.
 */

const STREET_CAM: Camera = { kind: 'street', F: 420, HZ: 218, CH: 1.7 }
const ROOM_CAM: Camera = { kind: 'room', F: 420, HZ: 232, CH: 1.7 }
const OPEN_CAM: Camera = { kind: 'open', F: 420, HZ: 250, CH: 1.7 }

/** The layout's camera and sizes, made this place's own: a dive is lower and narrower than a guild's dining room. */
function setting(layout: string, look: CardLook, art: CardArt): Setting {
  const s = layoutSetting(layout, look)
  const view = layout === 'landmark' && landmarkFor(art)
  if (view) {
    return { ...s, cam: view.cam, ground: view.crest?.ground ?? s.ground, view }
  }
  if (s.kind === 'room' && s.wallStyle !== 'rock') {
    s.half *= look.wide
    s.deep *= look.deep
    if (look.wealth === 'poor') s.ceil *= 0.92
    if (look.wallKind && (s.wallStyle === 'plaster' || s.wallStyle === 'planks')) s.wallStyle = look.wallKind
  }
  if (s.kind === 'street' && !s.deck && !s.docks) s.half = Math.max(s.market || s.yard ? 7 : 3.4, s.half * look.wide)
  return { ...sized(s, art.size), ...(art.roof ? { roof: art.roof } : {}) }
}

function layoutSetting(layout: string, look: CardLook): Setting {
  const base: Setting = { kind: 'open', cam: OPEN_CAM, half: 4.6, deep: 34, ceil: 4.4, end: 'row', wallStyle: 'plaster', floorStyle: 'grass', ceiling: 'beams', backdrop: 'hills', docks: false, market: false, look }
  switch (layout) {
    case 'street':
      return { ...base, kind: 'street', cam: STREET_CAM, floorStyle: 'cobbles' }
    case 'market':
      return { ...base, kind: 'street', cam: STREET_CAM, half: 7.5, deep: 32, floorStyle: 'cobbles', market: true }
    case 'gate':
      return { ...base, kind: 'street', cam: STREET_CAM, deep: 24, end: 'gate', floorStyle: 'cobbles' }
    case 'courtyard':
      return { ...base, kind: 'street', cam: STREET_CAM, half: 7.5, deep: 22, floorStyle: 'cobbles', yard: true }
    case 'docks':
      return { ...base, kind: 'street', cam: STREET_CAM, half: 5, deep: 40, end: 'water', floorStyle: 'planks', docks: true }
    case 'tavern-inside':
      return { ...base, tavern: true, kind: 'room', cam: ROOM_CAM, half: 7, deep: 11, ceil: 4.4, wallStyle: 'plaster', floorStyle: 'planks', ceiling: 'beams' }
    case 'shop-inside':
      return { ...base, kind: 'room', cam: ROOM_CAM, half: 5.5, deep: 8.5, ceil: 3.7, wallStyle: 'planks', floorStyle: 'planks', ceiling: 'beams' }
    case 'temple-inside':
      return { ...base, kind: 'room', cam: ROOM_CAM, half: 8, deep: 16, ceil: 8, wallStyle: 'stone', floorStyle: 'flags', ceiling: 'vault' }
    case 'hall':
      return { ...base, kind: 'room', cam: ROOM_CAM, half: 9, deep: 15, ceil: 6.5, wallStyle: 'stone', floorStyle: 'flags', ceiling: 'beams' }
    case 'forest-clearing':
      return { ...base, backdrop: 'forest' }
    case 'camp':
      return { ...base, backdrop: 'forest' }
    case 'cave-mouth':
      return { ...base, backdrop: 'mountains' }
    case 'house-inside':
      return { ...base, kind: 'room', cam: ROOM_CAM, half: 4.6, deep: 7.5, ceil: 3.2, wallStyle: 'plaster', floorStyle: 'planks', ceiling: 'beams' }
    case 'cellar':
      return { ...base, kind: 'room', cam: ROOM_CAM, half: 4.6, deep: 9, ceil: 2.7, wallStyle: 'stone', floorStyle: 'flags', ceiling: 'barrel', gloom: 0.22 }
    case 'cave-inside':
      return { ...base, kind: 'room', cam: ROOM_CAM, half: 6.5, deep: 14, ceil: 5.2, wallStyle: 'rock', floorStyle: 'flags', ceiling: 'rock', gloom: 0.28 }
    case 'pass':
      return { ...base, backdrop: 'mountains', ground: '#8a8670' }
    case 'shore':
      return { ...base, ground: '#d6c69c' }
    case 'marsh':
      return { ...base, backdrop: 'forest', ground: '#66703e' }
    case 'fields':
      return { ...base, ground: '#8a9a4e' }
    case 'graveyard':
      return { ...base, ground: '#6e7a4a' }
    case 'deck':
      return { ...base, kind: 'street', cam: STREET_CAM, half: 3.4, deep: 30, floorStyle: 'planks', deck: true }
    default:
      return base
  }
}

/** Real sizes in metres: width, height (and depth for boxes). */
const SIZE: Partial<Record<CardPart['part'], [number, number, number?]>> = {
  barrel: [0.7, 1.0],
  crate: [0.85, 0.8],
  sacks: [0.9, 0.6],
  statue: [1.1, 2.8],
  well: [1.9, 2.7],
  fountain: [3.4, 2.6],
  campfire: [1.1, 0.9],
  rocks: [1.4, 0.7],
  tree: [6, 9],
  tent: [2.6, 1.9, 3],
  cart: [3.2, 1.9],
  rack: [1.6, 1.9],
  pillar: [0.7, 6],
  steps: [3.2, 0.8],
  boat: [6, 7],
  altar: [2.8, 1.2, 1.2],
  counter: [4.5, 1.1, 0.8],
  table: [2.2, 0.8, 1.0],
  bench: [2.0, 0.45, 0.4],
  stall: [3.0, 2.6, 1.6],
  lantern: [0.35, 0.5],
  candle: [0.07, 0.26],
  banner: [0.9, 2.2],
  shelf: [3.0, 1.9],
  window: [1.0, 1.4],
  door: [1.1, 2.1],
  arch: [2.4, 3.2],
  sign: [1.3, 0.65],
  awning: [2.8, 0.9],
  hearth: [2.4, 1.8],
  building: [7, 8],
  tower: [4, 16],
  fence: [8, 1.2],
  wall: [20, 5],
  cave: [4, 3.5],
  water: [10, 0],
  road: [3, 0],
  rug: [2.6, 0, 1.6],
  smoke: [0.6, 4],
  crowd: [6, 1.8],
  knoll: [90, 8],
  kiln: [4.6, 3.9],
  ditch: [30, 0],
  cliff: [10, 22],
  bridge: [18, 3],
  grave: [0.6, 0.9],
  crops: [9, 1],
  bed: [1.0, 0.6, 2.0],
  chest: [0.9, 0.6],
  desk: [1.4, 0.8, 0.7],
  throne: [2.8, 2.9],
  anvil: [1.0, 0.8],
  forge: [2.0, 4.2],
  cage: [1.4, 1.9],
  stairs: [1.1, 3],
  gallows: [3.2, 4.6],
  haystack: [3, 2.5],
  signpost: [1.7, 2.4],
  dummy: [1.3, 1.95],
  windmill: [12, 15],
  herd: [8, 1.4],
  // The city's things (cardCity.ts), as wide and high as they stand.
  ...(Object.fromEntries(
    cityParts(() => true).map((k) => {
      const [a, b, , , h] = cityStyle({ part: k })!.foot
      return [k, [b - a, h]]
    })
  ) as Partial<Record<CardPart['part'], [number, number]>>),
  torch: [0.5, 1],
  hallway: [2.1, 2.5],
  shopfront: [2.6, 2.6]
}

const SKYISH = new Set<CardPart['part']>(['sun', 'moon', 'stars', 'clouds'])
const COUNTABLE = new Set<CardPart['part']>([
  'grave',
  'barrel',
  'crate',
  'rocks',
  'sacks',
  'tree',
  'window',
  'arch',
  'lantern',
  'banner',
  'candle',
  'pillar',
  'tent',
  'boat',
  'stall',
  'table',
  'bench',
  'statue',
  'cart',
  'door',
  'shelf',
  'rack',
  'dummy',
  'sign',
  'torch',
  'hallway',
  'shopfront',
  'bunting',
  'washing-line',
  ...cityParts((q) => q.many)
])

// ---------------------------------------------------------------- reading the recipe

/** Side and depth of a part, from its words or (old recipes) its x and y. */
export function sideDepth(p: CardPart, kind: Kind, horizon = 70): { side: Side; depth: Depth } {
  const x = p.x ?? 50
  const side: Side = p.side ?? (x < 36 ? 'left' : x > 64 ? 'right' : 'centre')
  if (p.depth) return { side, depth: p.depth }
  if (p.y === undefined) return { side, depth: 'middle' }
  if (kind === 'room') {
    // Old interiors: things on the back wall sat above the floor line; the floor ran from about 78 to 100.
    if (WALLISH.has(p.part) && p.y < horizon + 2) return { side, depth: 'back' }
    return { side, depth: p.y >= 94 ? 'front' : p.y >= 86 ? 'middle' : 'back' }
  }
  const t = (p.y - horizon) / Math.max(5, 100 - horizon)
  return { side, depth: t > 0.62 ? 'front' : t > 0.25 ? 'middle' : 'back' }
}

/** The z range (metres) of a depth band. */
function band(s: Setting, d: Depth): [number, number] {
  if (s.kind === 'room') {
    const a = roomNear(s)
    const b = s.deep - 0.8
    const t = (b - a) / 3
    return d === 'front' ? [a, a + t] : d === 'middle' ? [a + t, a + 2 * t] : [a + 2 * t, b]
  }
  if (s.kind === 'street') {
    const b = s.deep - 2
    return d === 'front' ? [5, 9] : d === 'middle' ? [9.5, Math.min(16, b)] : [Math.min(16.5, b - 1), b]
  }
  if (s.view) return stripOf(s, d)
  return d === 'front' ? [5.5, 9] : d === 'middle' ? [10, 17] : [18, 28]
}

const MAX_PER_SLOT = 6

const INDOOR = new Set<CardPart['part']>(['bed', 'desk', 'throne', 'stairs', 'chest', 'floor', 'rug', 'candle', 'table', 'shelf', 'hearth', 'counter', 'bench', 'altar', 'rack', 'pillar'])
const OUTDOOR = new Set<CardPart['part']>(['hills', 'mountains', 'tree', 'building', 'tent', 'road', 'water', 'boat', 'cave', 'knoll', 'kiln', 'stall', 'cart', 'well', 'fountain', 'windmill', 'haystack', 'gallows', 'cliff', 'bridge', 'grave', 'crops'])

/**
 * Old cards drew rooms with no layout: a wall across the back, a floor and the furniture. Those are rooms, so they get
 * a room again (picked from what is in it), the wall and floor becoming its colours. Nothing in the card file changes.
 */
export function oldRoom(art: CardArt): CardArt {
  if (art.layout && art.layout !== 'blank') return art
  const parts = art.parts ?? []
  const kinds = new Set(parts.map((p) => p.part))
  if (!kinds.has('wall') && !kinds.has('floor')) return art
  if ([...kinds].some((k) => OUTDOOR.has(k))) return art
  if ([...kinds].filter((k) => INDOOR.has(k)).length < 2) return art
  const layout: CardArt['layout'] = kinds.has('altar') ? 'temple-inside' : kinds.has('pillar') ? 'hall' : kinds.has('counter') ? 'shop-inside' : 'tavern-inside'
  const wall = parts.find((p) => p.part === 'wall')
  const floor = parts.find((p) => p.part === 'floor')
  return {
    ...art,
    layout,
    palette: { ...art.palette, wall: art.palette?.wall ?? wall?.color, ground: art.palette?.ground ?? floor?.color },
    parts: parts.filter((p) => p.part !== 'wall' && p.part !== 'floor' && !SKYISH.has(p.part)),
    noPreset: true
  } as CardArt
}

/** What stands along the walls of a yard. */
const GOODS = new Set<CardPart['part']>(['barrel', 'crate', 'sacks', 'rack', 'bench', 'chest', 'lantern', 'stall', 'haystack', ...cityParts((q) => q.wall)])

/** Any of these from the GM, and a home's own furniture stays away: they are saying what the room is. */
const FURNITURE = new Set<string>(['bed', 'table', 'desk', 'hearth', 'counter', 'shelf', 'chest', 'bench', 'forge', 'anvil', 'throne', 'cage', 'rack', 'altar', 'barrel', 'crate', 'seating', 'chair', 'workbench', 'loom', 'oven', 'cauldron', 'kegs'])

/** Lay every part out in the world. */
export function placeScene(art: CardArt, seedText = 'card'): { set: Setting; items: Item[]; notes: string[]; moved: string[]; site: Site } {
  art = oldRoom(art)
  const seed = art.seed ?? hashSeed(seedText)
  const look = cardLook(art, seed)
  const set = setting(art.layout ?? 'blank', look, art)
  const r = rng(seed ^ 0x2545f491)
  const [own, unfit] = [(art.parts ?? []).map((p) => eastern(readWorks(readDamage(p)), art.houses)), new Set<string>()]
  if (set.view) for (let i = own.length - 1; i >= 0; i--) if (!fitsView(own[i]) || (set.view.indoors && belongsOutdoors(set, own[i].part, false))) unfit.add(own.splice(i, 1)[0].part)
  const preset = (set.view || (art as CardArt & { noPreset?: boolean }).noPreset ? [] : fitting(presetParts(art.layout ?? 'blank', look, !own.some((p) => FURNITURE.has(p.part))), set.size)).filter((p) => !(art.roof === 'gone' && p.part === 'lantern') && !leavesWith(p.part, damageOf(art)) && !awaits(p.part, art.works, set.kind === 'room')).map((p, i) => atHome(p, i, art.houses))
  // On a farm "crops: bare vines" with no place of its own says what the layout's fields are.
  const dyed = GROWING.has(art.layout ?? '') && preset.some((q) => q.part === 'crops') ? own.findIndex((q) => q.part === 'crops' && !q.side && !q.depth && !q.at) : -1
  const mine = new Set<string>(own.filter((_, i) => i !== dyed).map((p) => p.part).filter((k) => k !== 'building' && k !== 'tree'))
  // A hallway of the GM's is the way out of the room, in place of the layout's arch.
  if (own.some((p) => p.part === 'hallway' && !atTheTop(p))) mine.add('arch')
  // A few things of the town's own, last, so they take only the room that is left.
  const dress = preset.length ? [...workParts(art, set.kind === 'room', seed), ...wreckParts(damageOf(art), art.layout ?? 'blank', set.kind === 'room', seed), ...dressParts(art, look, (set.size === 'tiny' ? 0 : set.size === 'small' ? 1 : 4) - Math.floor(own.length / 2), [...preset, ...own]).filter((p) => !awaits(p.part, art.works, set.kind === 'room'))].filter((p) => !mine.has(p.part)).map((p) => eastern(p, art.houses)) : []
  // Trees of the GM's take the place of the layout's on their side.
  const same = (a: CardPart, b: CardPart): boolean => sideDepth(a, set.kind).side === sideDepth(b, set.kind).side
  // The layout's own trees keep off a knoll's slopes (the GM's things go there).
  const knollAt = own.find((p) => p.part === 'knoll')
  const knollDepth = knollAt ? sideDepth(knollAt, set.kind).depth : undefined
  if (dyed >= 0) for (const q of preset) if (q.part === 'crops') Object.assign(q, { style: own[dyed].style ?? q.style, color: own[dyed].color })
  const all: { p: CardPart; own: number }[] = [...preset.filter((p) => !mine.has(p.part) && !(p.part === 'tree' && own.some((q) => q.part === 'tree' && same(q, p))) && (!knollDepth || p.depth !== knollDepth)).map((p) => ({ p, own: -1 })), ...own.map((p, i) => ({ p, own: i })).filter((q) => q.own !== dyed), ...dress.map((p) => ({ p, own: -1 }))]
  for (const q of all) if (q.p.part === 'hallway' && set.kind !== 'room') q.p = { ...q.p, part: 'arch', style: undefined }
  // What is at the top of stairs has stairs to it.
  const top = set.kind === 'room' && !all.some((q) => q.p.part === 'stairs') && own.find(atTheTop)
  if (top) all.push({ p: { part: 'stairs', side: top.side ?? 'right', depth: 'back' }, own: -1 })
  const notes: string[] = []
  if (unfit.size) notes.push(`The picture of ${set.view!.name} is whole already: ${[...unfit].reverse().join(', ')} left out. Only small things (a cart, a bench, a lantern, a banner, flowers) stand on the ground in front.`)
  const horizon = art.horizon ?? (set.kind === 'room' ? 78 : 70)
  // Group by surface and slot, then spread each group out.
  const groups = new Map<string, Item[]>()
  const items: Item[] = []
  // Along a street or in a room there is no room for an orchard: a few of its trees will do.
  if (set.kind !== 'open') for (const q of all) if (q.p.part === 'orchard') q.p = { ...q.p, part: 'tree', style: `${planted(q.p)!.kind} ${q.p.style ?? ''}`, count: Math.min(4, q.p.count ?? 3) }
  for (const { p, own: o } of all) {
    if (SKYISH.has(p.part) || p.part === 'hills' || p.part === 'mountains' || p.part === 'floor' || p.part === 'smoke') {
      // Sky and backdrop things are drawn with the sky; smoke rises from the nearest chimney or fire.
      const sd = sideDepth(p, set.kind, horizon)
      groups.set(`sky-${groups.size}`, [{ p, own: o, side: sd.side, depth: sd.depth, X: 0, z: 0, on: 'none', span: [0, 0] }])
      continue
    }
    if (p.part === 'figure') continue
    let { side, depth } = sideDepth(p, set.kind, horizon)
    // A church stands far enough off for its spire to be in the picture.
    const great = p.part === 'building' ? greatOf(p.style) : undefined
    if (great && set.kind === 'open') depth = great.high > 12.5 ? 'back' : depth === 'front' ? 'middle' : depth
    else if ((isHoly(p) || p.part === 'gatehouse') && set.kind === 'open') depth = 'back'
    const tie = tieOf(p)
    if (tie === 'unclear') notes.push(`"${p.at}" is not clear for the ${p.part}: say on, beside, behind or in front of, and another part in this picture.`)
    else if (tie && !p.side && !p.depth) {
      // With no side of its own it is where the thing it goes with is.
      const to = all.filter((a) => a.p.part === tie.to && a.p !== p).sort((a, b) => Number(a.own < 0) - Number(b.own < 0))[0]
      if (to) ({ side, depth } = sideDepth(to.p, set.kind, horizon))
    }
    if (p.part === 'ground' || (PLANTS.has(p.part) && !p.arrange && !p.count)) {
      items.push({ p, own: o, side, depth, X: 0, z: 0, on: 'none', span: [0, 0], ...(tie && tie !== 'unclear' ? { tie } : {}), ...(p.part === 'ground' ? {} : { spots: [] }) })
      continue
    }
    if (p.part === 'orchard' && set.kind === 'open') {
      items.push(...plantOrchard(set, p, o, side, depth, rng(seed ^ hashSeed(`orchard ${side} ${depth}`))))
      continue
    }
    if (p.part === 'crops' && p.arrange && set.kind === 'open') {
      items.push({ p, own: o, side, depth, X: 0, z: 12, on: 'none', span: [0, 0], long: true })
      continue
    }
    const group = groupOf(p, tie === 'unclear' ? null : tie)
    if (group) {
      const [z0, z1] = band(set, depth)
      const z = (z0 + z1) / 2
      const e = Math.min(set.kind === 'open' ? 99 : set.half - 0.9, (CARD_W / 2 / set.cam.F) * z * 0.85)
      const n = clamp(p.count ?? (p.part === 'stone' || !p.arrange ? 1 : { row: 5, ring: 8, scattered: 6 }[p.arrange]), 1, 24)
      for (let i = 0; i < n; i++) items.push({ p, own: o, side, depth, ...(p.part === 'sacks' && p.count ? { pile: 1 as const } : {}), X: { left: -0.68, centre: 0, right: 0.68 }[side] * e, z, on: 'none', span: [0, 0], group, ...(tie && tie !== 'unclear' ? { tie } : {}) })
      continue
    }
    // Sacks lie three to a pile; the count is of sacks.
    const sacks = p.part === 'sacks' && p.count ? clamp(p.count, 1, 18) : 0
    const n = sacks ? Math.ceil(sacks / 3) : COUNTABLE.has(p.part) ? clamp(p.count ?? 1, 1, 12) : 1
    const wall = WALLISH.has(p.part) || (set.kind === 'room' && (p.part === 'hearth' || (p.part === 'rack' && side !== 'centre')))
    const on: Item['on'] = wall ? (set.kind === 'open' ? 'none' : side === 'centre' ? 'back' : side) : 'none'
    // What is strung over people's heads takes no ground.
    const strung = set.kind !== 'open' && STRUNG.has(p.part)
    // What goes on or by another thing doesn't push that thing aside.
    const key = `${wall ? on : strung ? 'strung' : tie && tie !== 'unclear' ? 'tied' : 'floor'}-${side}-${depth}`
    const list = groups.get(key) ?? []
    for (let i = 0; i < n; i++) list.push({ p, own: o, side, depth, X: 0, z: 0, on, span: [0, 0], ...(strung ? { strung } : {}), ...(sacks ? { pile: Math.min(3, sacks - 3 * i) as 1 | 2 | 3 } : {}), ...(tie && tie !== 'unclear' ? { tie } : {}) })
    groups.set(key, list)
  }
  for (const [key, list] of groups) {
    if (key.startsWith('sky-')) {
      items.push(...list)
      continue
    }
    const { side, depth, on } = list[0]
    const shown = list.slice(0, MAX_PER_SLOT * 2)
    if (list.length > MAX_PER_SLOT) {
      const who = list.find((x) => x.own >= 0)
      if (who) notes.push(`The ${side} ${depth} spot holds ${list.length} things, so it's crowded${list.length > MAX_PER_SLOT * 2 ? ` and only ${MAX_PER_SLOT * 2} are drawn` : ''}. Move some to another side or depth.`)
    }
    const [z0, z1] = band(set, depth)
    const n = shown.length
    shown.forEach((it, i) => {
      const t = (i + 0.5) / n
      const jit = (r() - 0.5) * 0.15
      const sz = SIZE[it.p.part] ?? [1, 1]
      if (on === 'left' || on === 'right') {
        // Along a side wall or a row of houses.
        it.z = z0 + (z1 - z0) * clamp(t + jit / n, 0.05, 0.95)
        const room = (z1 - z0) / n
        it.span = [it.z - Math.min(sz[0], room * 0.85) / 2, it.z + Math.min(sz[0], room * 0.85) / 2]
        it.X = (on === 'left' ? -1 : 1) * set.half
      } else if (on === 'back') {
        // On the back wall of a room, or the far row of a street, spread across.
        const w = set.kind === 'room' ? set.half * 1.7 : set.half * 1.6
        it.X = -w / 2 + w * t + (n === 1 ? 0 : jit)
        const room = w / n
        it.span = [it.X - Math.min(sz[0], room * 0.85) / 2, it.X + Math.min(sz[0], room * 0.85) / 2]
        it.z = set.kind === 'room' ? set.deep : set.deep
      } else if (it.strung) {
        // Far enough off to be in the picture, and short of the houses at the end.
        it.X = 0
        it.z = clamp(z0 + (z1 - z0) * t, set.kind === 'room' ? 4 : it.p.part === 'overpass' ? 11 : 7, set.deep - (it.p.part === 'overpass' ? 3 : 1.5))
      } else {
        // Standing on the ground.
        const zMid = (z0 + z1) / 2
        const halfView = (CARD_W / 2 / set.cam.F) * zMid
        const lateral: Record<Side, [number, number]> =
          set.kind === 'room'
            ? (() => {
                const e = Math.min(set.half - 0.9, halfView * 0.72)
                return { left: [-e, -e * 0.6], centre: [-e * 0.45, e * 0.45], right: [e * 0.6, e] } as Record<Side, [number, number]>
              })()
            : set.kind === 'street'
              ? { left: [-set.half + 1.0, -set.half + 1.0], centre: [-set.half * 0.5, set.half * 0.5], right: [set.half - 1.0, set.half - 1.0] }
              : { left: [-halfView * 0.85, -halfView * 0.35], centre: [-halfView * 0.3, halfView * 0.3], right: [halfView * 0.35, halfView * 0.85] }
        // In a courtyard only goods stand along the walls: the rest is out in the yard.
        const inYard = set.yard && side !== 'centre' && !GOODS.has(it.p.part)
        const [xa, xb] = lateral[side].map((x) => (inYard ? x * 0.62 : x))
        const alongZ = set.kind === 'street' && side !== 'centre' && !inYard
        if (alongZ) {
          it.z = z0 + (z1 - z0) * t
          it.X = xa + (r() - 0.5) * 0.3
        } else {
          it.X = n === 1 ? (xa + xb) / 2 : xa + (xb - xa) * t
          it.z = zMid + (r() - 0.5) * (z1 - z0) * (n > 1 ? 0.5 : 0.15)
        }
        // Long things against a side wall in a room run along it.
        if (set.kind === 'room' && side !== 'centre' && (it.p.part === 'counter' || it.p.part === 'bench' || it.p.part === 'bed')) {
          it.X = (side === 'left' ? -1 : 1) * (set.half - (it.p.part === 'bed' ? 0.55 : 0.9))
          it.z = z0 + (z1 - z0) * t
        }
        if (set.kind === 'street' && side !== 'centre' && ['stall', 'cart', 'boat'].includes(it.p.part) && !inYard) {
          it.X = (side === 'left' ? -1 : 1) * (set.half - (it.p.part === 'stall' ? 1.6 : 1.8))
        }
        if (set.docks && it.p.part === 'boat') {
          // Moored on the water side, far enough out to be seen.
          it.z = Math.max(it.z, 11 + r() * 3)
          it.X = -set.half - 4 - r() * 3
        }
      }
      items.push(it)
    })
  }
  if (set.kind === 'room') onTheSteps(set, items)
  set.damage = damageOf(art)
  set.ruined = set.damage === 'ruined' || set.damage === 'destroyed'
  set.works = art.works
  // No fire in the hearth of a house without a roof.
  if (set.kind === 'room' && awaits('table', set.works, true)) for (const it of items) if (it.own < 0 && it.p.part === 'hearth') it.p = { ...it.p, lit: false }
  for (const it of items) {
    // What is being built is not lying in pieces: the works come after the fire.
    if (canBuild(it.p.part) && !greatOf(it.p.style)?.floats) it.work = growsOf(it.p, stageOf(it.p.works ?? (it.p.damage ? undefined : art.works), it.p.works !== undefined || it.p.part === 'wall' || it.p.part === 'bridge', hashSeed(`${seed} ${it.p.part} ${it.X.toFixed(1)} ${it.z.toFixed(1)}`)))
    if (it.work) continue
    const harm = readDamage(set.damage && !it.p.damage ? { ...it.p, damage: set.damage } : it.p).damage
    if (harm) it.harm = harm
    if (harm && harm !== 'burning') it.ruined = true
  }
  // Somebody is at work somewhere, however few houses there are.
  if (set.works && set.kind === 'open' && !items.some((i) => i.work)) {
    const it = items.filter((i) => canBuild(i.p.part) && !i.harm && !greatOf(i.p.style)?.floats).sort((p, q) => q.own - p.own)[0]
    if (it) it.work = growsOf(it.p, set.works)
  }
  // A bridge always has water to go over, and a road to go over it.
  const over = items.find((i) => i.p.part === 'bridge')
  if (over && !set.docks && !set.deck) {
    const { side, depth, X, z } = over
    const more = (part: 'water' | 'road'): number => items.unshift({ p: { part, side, depth }, own: -1, side, depth, X, z, on: 'none', span: [0, 0] })
    if (!items.some((i) => i.p.part === 'water') && !items.some((i) => i.p.part === 'cliff' || i.p.part === 'ditch')) more('water')
    if (set.kind === 'open' && !items.some((i) => i.p.part === 'road')) more('road')
  }
  if (set.bay && items.some((i) => i.p.part === 'pillar')) {
    const like = items.find((i) => i.p.part === 'pillar' && i.own >= 0) ?? items.find((i) => i.p.part === 'pillar')!
    for (let i = items.length - 1; i >= 0; i--) if (items[i].p.part === 'pillar') items.splice(i, 1)
    // Where the GM has furnished a hall, its own pillars leave the view to that.
    if (like.own >= 0 || art.layout === 'temple-inside' || own.length < 3) for (const q of colonnade(set)) items.push({ ...like, ...q, side: q.X < 0 ? 'left' : 'right', depth: 'middle', on: 'none', span: [0, 0] })
  }
  giveSpins(items, seed)
  const site = set.kind === 'open' ? siteScene(set, items, r, art.palette?.wall) : {}
  if (set.kind === 'open') waterScene(set, items, r, site)
  if (over && !over.bridge) alone(set, over, items.find((i) => i.p.part === 'water'))
  const watch = postTheWatch(set, items, site)
  // The road winds as it is drawn: by its own random numbers.
  for (const it of items) if (it.p.part === 'road') it.bend = (rng(seed ^ hashSeed(`${drawName(it)}#0`))() - 0.5) * 1.6
  // Olives, almonds and lemons grow in dry earth.
  if (set.kind === 'open' && items.some((i) => i.planted && planted(i.p)?.q.dry)) set.ground = '#a89a5c'
  const settled = settle(set, items, site, rng(seed ^ 0x3c6ef372))
  layRoad(set, items, site, seed ^ 0x2f6b81)
  grow(set, items.filter((i) => !i.gone), site, rng(seed ^ 0x51ed270b))
  notes.push(...settled.notes)
  if (own.some((p) => p.part === 'figure'))
    notes.push('Individual people are not drawn on scene cards (the player\'s choice); list them as npcs instead. For a crowd use "crowd": thin, busy or packed.')
  return { set, items: items.filter((i) => !i.gone), notes, moved: [...watch, ...settled.moved], site }
}

/** What a thing's picture is called: its random numbers come from it. */
const drawName = (it: Item): string => `${it.p.part} (${it.side} ${it.depth})`

/** Things on their own that can also stand as a row, a ring or scattered; stones always stand where they are counted out. */
function groupOf(p: CardPart, tie: Tie | null): Item['group'] | null {
  if (WALLISH.has(p.part) || !boxed(p.part)) return null
  const road = tie?.to === 'road' && (tie.how === 'on' || tie.how === 'across')
  if (p.arrange) return p.arrange
  if (tie?.how === 'around') return 'ring'
  if (road) return tie.how === 'across' || (p.count ?? 1) < 2 ? 'row' : 'scattered'
  return p.part === 'stone' || PLANTS.has(p.part) ? 'scattered' : null
}

/** An altar, a throne or a statue that shares its spot with steps stands on top of them, not beside them. */
function onTheSteps(set: Setting, items: Item[]): void {
  for (const steps of items.filter((i) => i.p.part === 'steps')) {
    const top = items.find((i) => ['altar', 'statue'].includes(i.p.part) && i.side === steps.side && i.depth === steps.depth)
    if (!top) continue
    const spot = items.filter((i) => i.on === 'none' && i.side === steps.side && i.depth === steps.depth && i !== steps && i !== top && i.p.part !== 'candle')
    if (!spot.length && steps.side === 'centre') top.X = 0
    top.z = Math.min(Math.max(top.z, set.deep - 2), set.deep - 1.4)
    steps.X = top.X
    steps.z = top.z - 0.7
    top.host = steps
    top.e = 0.66
  }
}

const SITE_Z: Record<Depth, number> = { front: 36, middle: 50, back: 66 }
const CURTAIN_Z: Record<Depth, number> = { front: 16, middle: 26, back: 38 }
const FLAT = new Set<CardPart['part']>(['water', 'road', 'rug', 'ditch'])

/**
 * Open land: a knoll lifts everything standing on it; a wall becomes a fort (a ring of walls with corner towers and
 * a gatehouse, on the knoll when it is at the knoll's depth) or a long curtain across with towers along it. Towers,
 * buildings, doors, arches and banners at the wall's spot join it.
 */
function siteScene(set: Setting, items: Item[], r: () => number, wallCol?: string): Site {
  const halfView = (z: number): number => (CARD_W / 2 / set.cam.F) * z
  const kn = items.find((i) => i.p.part === 'knoll')
  let knoll: Knoll | undefined
  if (kn) {
    const kz = SITE_Z[kn.depth]
    const tall = /low/i.test(kn.p.style ?? '') ? 0.1 : /high|steep|tall/i.test(kn.p.style ?? '') ? 0.24 : 0.16
    const [style, step] = [kn.p.style ?? '', /terrace|step/i.test(kn.p.style ?? '')]
    const vines = step && /vine|grape/i.test(style) ? cropOf(style) : undefined
    knoll = { X: { left: -0.42, centre: 0, right: 0.42 }[kn.side] * halfView(kz), z: kz, rx: kz, rz: Math.min(34, kz * 0.64), H: kz * tall, col: kn.p.color, ...(step ? { steps: 5 } : {}), ...(kn.harm ? { harm: kn.harm } : {}), ...(vines ? { vines: { bare: vines.bare, one: vines.one } } : {}) }
  }
  for (const it of items) if (it.p.part === 'knoll') it.fort = true
  const wall = items.find((i) => i.p.part === 'wall')
  let fort: FortPlan | undefined
  if (wall) {
    const onKnoll = !!knoll && !!kn && wall.depth === kn.depth
    const ring = onKnoll || ['ring', 'fort', 'round', 'enclosure', 'square'].includes(wall.p.style ?? '')
    const slot = (i: Item): boolean => i.side === wall.side && i.depth === wall.depth
    const members = items.filter((i) => (['building', 'door', 'arch', 'banner'].includes(i.p.part) && slot(i)) || i.p.part === 'gatehouse' || (i.p.part === 'tower' && i.depth === wall.depth) || i.p.part === 'wall' || i.p.part === 'ditch')
    const buildings = [...members.filter((i) => i.p.part === 'gatehouse').slice(0, 1), ...members.filter((i) => i.p.part === 'building')]
    const towers = members.filter((i) => i.p.part === 'tower')
    const seen = new Set<string>()
    const banners: FortPlan['banners'] = []
    for (const b of members.filter((i) => i.p.part === 'banner')) {
      const col = b.p.color ?? '#7a2a22'
      const col2 = b.p.color2 ?? '#d8b04a'
      if (seen.has(col + col2)) continue
      seen.add(col + col2)
      banners.push({ col, col2 })
    }
    const col = wall.p.color ?? wallCol ?? '#a49a88'
    const towerPart = towers[0]?.p
    const rising = wall.work === 'foundations' || wall.work === 'half-built' || wall.work === 'abandoned'
    const base = {
      e: 0,
      Hw: wall.p.style === 'low' ? 3.5 : 6,
      col,
      towerStyle: towerPart?.style,
      towerCol: towerPart?.color,
      gatehouse: buildings.length > 0,
      gateCol: buildings[0]?.p.color,
      gate: members.some((i) => i.p.part === 'door' || i.p.part === 'arch'),
      banners,
      ...(isEast(set.look.houses) ? { land: set.look.houses } : {}),
      ditch: members.some((i) => i.p.part === 'ditch'),
      inner: [] as FortPlan['inner'],
      // A wall that was only damaged still stands, but for a tower or two.
      ruined: (!!wall.ruined && wall.harm !== 'damaged' && wall.harm !== 'burnt') || rising,
      ...(wall.harm ? { harm: wall.harm } : {}),
      ...(wall.work ? { work: wall.work } : {})
    }
    if (wall.ruined || (wall.work && wall.work !== 'repairs')) base.banners = []
    if (wall.work === 'foundations') Object.assign(base, { Hw: 1.8, gatehouse: false, gate: false })
    if (ring) {
      const z = knoll && onKnoll ? knoll.z : CURTAIN_Z[wall.depth] + 18
      const X = knoll && onKnoll ? knoll.X : { left: -0.4, centre: 0, right: 0.4 }[wall.side] * halfView(z)
      const sign = X < -1 ? -1 : X > 1 ? 1 : r() < 0.5 ? -1 : 1
      fort = {
        ...base,
        X,
        z,
        ring: true,
        W: knoll && onKnoll ? knoll.rx * 0.8 : 34,
        D: knoll && onKnoll ? knoll.rz * 0.62 : 22,
        u0: 0,
        u1: 0,
        th: sign * (0.3 + r() * 0.12),
        towers: towers.length ? towers.reduce((n, t) => n + (t.p.count ?? 1), 0) : 4,
        towerAt: [],
        inner: wall.ruined || rising ? [] : buildings.slice(1).map((b) => ({ col: b.p.color, roof: b.p.color2, style: b.p.style }))
      }
      fort.e = knoll && onKnoll ? knoll.H : 0
      for (const m of members) m.fort = true
    } else {
      const z = CURTAIN_Z[wall.depth]
      const hv = halfView(z) * 1.15
      const [u0, u1] = wall.side === 'left' ? [-hv, hv * 0.12] : wall.side === 'right' ? [-hv * 0.12, hv] : [-hv, hv]
      const towerAt: number[] = []
      const thirds: Record<Side, [number, number]> = { left: [u0 + 3, u0 + (u1 - u0) * 0.33], centre: [u0 + (u1 - u0) * 0.38, u0 + (u1 - u0) * 0.62], right: [u0 + (u1 - u0) * 0.67, u1 - 3] }
      for (const t of towers) {
        const n = towers.filter((x) => x.side === t.side).length
        const i = towers.filter((x) => x.side === t.side).indexOf(t)
        const [a, b] = thirds[t.side]
        let u = n === 1 ? (a + b) / 2 : a + ((b - a) * i) / (n - 1)
        if (base.gatehouse || base.gate) if (Math.abs(u) < 7) u = u < 0 ? -7 : 7
        towerAt.push(u)
      }
      // A wall that stops on screen ends in a tower.
      if (wall.side === 'left') towerAt.push(u1)
      if (wall.side === 'right') towerAt.push(u0)
      const gx = wall.side === 'left' ? u0 + (u1 - u0) * 0.55 : wall.side === 'right' ? u0 + (u1 - u0) * 0.45 : 0
      fort = { ...base, X: gx, z, ring: false, W: 0, D: 0, u0: u0 - gx, u1: u1 - gx, th: 0, towers: towerAt.length, towerAt: towerAt.map((u) => u - gx) }
      for (const m of members) if (m.p.part !== 'building' || m === buildings[0]) m.fort = true
      // Other buildings at the wall's spot stand behind it.
      for (const b of buildings.slice(1)) b.z = z + 6 + r() * 4
    }
  }
  if (knoll && kn) {
    // Things at the knoll's depth stand on it: on its flanks at the sides, on its front slope (or its top) in the middle.
    const at = items.filter((i) => !i.fort && !i.long && !i.planted && i.depth === kn.depth && i.on === 'none' && !FLAT.has(i.p.part) && !SKYISH.has(i.p.part) && !['hills', 'mountains', 'floor', 'smoke', 'crowd'].includes(i.p.part))
    for (const side of ['left', 'centre', 'right'] as Side[]) {
      const list = at.filter((i) => i.side === side)
      list.forEach((it, i) => {
        const t = list.length === 1 ? 0.5 : i / (list.length - 1)
        if (side === kn.side) {
          const top = !fort
          it.X = knoll.X + (t - 0.5) * (top ? knoll.rx * 0.5 : knoll.rx * 0.45) + (r() - 0.5)
          it.z = knoll.z - knoll.rz * (top ? 0.3 : 0.66) + (r() - 0.5) * 2
        } else {
          const dir = side === 'left' ? -1 : side === 'right' ? 1 : kn.side === 'left' ? 1 : -1
          it.X = knoll.X + dir * knoll.rx * (0.48 + t * 0.16) + (r() - 0.5)
          it.z = knoll.z - knoll.rz * (0.35 + (1 - t) * 0.12) + (r() - 0.5) * 2
        }
      })
    }
    for (const it of items) if (!it.fort && it.on === 'none' && !FLAT.has(it.p.part)) it.e = knollHeight(knoll, it.X, it.z)
  }
  return { knoll, fort }
}

const WATER_Z: Record<Depth, [number, number]> = { front: [5.5, 9.5], middle: [11, 16.5], back: [19, 26] }

function waterScene(set: Setting, items: Item[], r: () => number, site: Site): void {
  const waters = items.filter((i) => i.p.part === 'water')
  for (const w of waters) {
    const st = w.p.style
    const kind: Body['kind'] = st === 'sea' || st === 'lake' || st === 'marsh' || st === 'pond' ? st : 'river'
    const [a, b] = WATER_Z[w.depth]
    const body: Body = { kind, z0: a, z1: kind === 'sea' ? 900 : kind === 'lake' ? 40 : b, ph: r() * 6 }
    w.body = body
    if (kind === 'marsh') {
      const pr = rng(Math.floor(body.ph * 1e6))
      body.pools = Array.from({ length: 6 }, () => {
        const z = a + pr() * (b - a)
        return { X: (pr() - 0.5) * ((CARD_W / 2 / set.cam.F) * z * 1.3 + 4) * 1.4, z, r: 2 + pr() * 4 }
      })
    }
  }
  // Boats float on the water (the first body), at a size that fits open land.
  const first = waters[0] ? waters[0].body : undefined
  if (!first) return
  // A bridge goes over the first river, or into a lake; a river without one is never quite level, but where a castle stands.
  const [br] = items.filter((i) => i.p.part === 'bridge')
  const hill = site.knoll || site.fort
  if (br) {
    const road = items.find((i) => i.p.part === 'road')
    const up = road && site.knoll ? roadLine(set, items, site)?.at : undefined
    const wide = first.kind === 'sea' || first.kind === 'lake'
    const ways = bridgeOver(set, br, wide ? 'middle' : waters[0].depth, hill || wide ? 'road' : viewOf(br, !!road), { at: up })
    if (first.kind === 'river') first.course = ways.water
    // From the shore out over a lake.
    if (wide) br.z = Math.max(br.z, first.z0 + br.bridge!.long - 2)
    if (road && !site.knoll && !wide) road.course = ways.road
  } else if (first.kind === 'river' && !hill) first.course = riverAlone(set, waters[0], first.z0, first.z1)
  const boats = items.filter((i) => i.p.part === 'boat' && !i.fort)
  boats.forEach((bt, i) => {
    bt.e = 0
    bt.afloat = true
    if (first.course) return onRiver(set, bt, first.course, boats.filter((o, j) => j < i), br)
    const span = first.kind === 'river' || first.kind === 'pond' || first.kind === 'marsh' ? [first.z0 + 1.5, first.z1 - 1.5] : [first.z0 + 3, first.z0 + 16]
    bt.z = span[0] + (span[1] - span[0]) * (boats.length === 1 ? 0.5 : (i % 3) / 2) + (r() - 0.5)
    const hv = (CARD_W / 2 / set.cam.F) * bt.z
    const lat: Record<Side, [number, number]> = { left: [-0.85, -0.35], centre: [-0.3, 0.3], right: [0.35, 0.85] }
    const [la, lb] = lat[bt.side]
    bt.X = hv * (la + (lb - la) * r())
  })
}

/** A bridge in a street goes over a canal, along the street; over a gap in dry land it is seen as any other. */
function alone(set: Setting, br: Item, water?: Item): void {
  if (set.kind === 'open') {
    bridgeOver(set, br, br.depth, viewOf(br, false))
    return
  }
  br.bridge = { long: 5.4, water: 2.8, low: true }
  if (set.docks) [br.X, br.turn] = [-set.half - 5, 0]
  else [br.X, br.z, br.turn] = [0, Math.max(8.6, (water ?? br).z + 1), Math.PI / 2]
}

/** A boat on a river that runs its own way: near the side asked for, clear of the bridge, pointing up or down the stream. */
function onRiver(set: Setting, bt: Item, { pts, half }: Course, others: Item[], br?: Item): void {
  const wish = { left: -0.5, centre: 0, right: 0.5 }[bt.side]
  const cost = ([X, z]: [number, number]): number =>
    Math.abs(X / ((CARD_W / 2 / set.cam.F) * z) - wish) * 3 + Math.abs(z - 9) * 0.06 + (z < 5.5 || z > 24 ? 9 : 0) + (br && Math.hypot(X - br.X, z - br.z) < 5 ? 6 : 0) + others.filter((o) => Math.hypot(o.X - X, o.z - z) < 4.5).length * 8
  const i = pts.reduce((best, p, n) => (cost(p) < cost(pts[best]) ? n : best), 0)
  const [a, b] = [pts[Math.max(0, i - 2)], pts[Math.min(pts.length - 1, i + 2)]]
  const [s, t] = bt.spin ?? [0, 0]
  ;[bt.X, bt.z] = [pts[i][0], pts[i][1] + s * half * 0.2]
  bt.turn ??= Math.atan2(b[1] - a[1], b[0] - a[0]) + (t > 0 ? Math.PI : 0) + s * 0.2
}

// ---------------------------------------------------------------- drawing

interface Draw {
  key: number
  run: () => void
  /** What it is, for its own run of random numbers and for the GM when it can't be drawn. */
  what: string
  /** The thing it draws, when that throws a shadow. */
  shade?: Item
  /** The other half of a thing drawn in two: it takes the same random numbers. */
  half?: Draw
  own?: () => () => number
}
type Add = (key: number, run: () => void, what?: string, shade?: Item) => Draw

const isLit = (c: Ctx, p: CardPart, byDefault = c.time === 'night' || c.time === 'dusk'): boolean => p.lit ?? byDefault

/** A row of far hills or mountains, with haze. */
function ridge(c: Ctx, baseY: number, amp: number, col: string, jag: number, seed: number, ink = false): void {
  const r = rng(seed)
  const pts: Pt[] = [[-10, CARD_H]]
  const step = jag > 0.4 ? 45 : 60
  for (let x = -10; x <= CARD_W + 50; x += step) pts.push([x, baseY - amp * (0.5 + 0.5 * Math.sin(x / 160 + seed)) - r() * amp * jag])
  pts.push([CARD_W + 10, CARD_H])
  if (ink) poly(c, pts, col, 40, { sw: 0.8, ink: mix(INK, c.haze, 0.6), wobble: 0.6 })
  else flat(c, pts, col)
}

/** A band of trees standing at distance z. */
function treeline(c: Ctx, z: number, hMin: number, hMax: number, kind: 'pine' | 'mixed', seed: number, gaps: [number, number][] = []): void {
  const r = rng(seed)
  const k = K(c, z)
  const base = P(c, 0, 0, z)[1]
  // No far tree behind one the GM asked for: that one is to stand out.
  const wood: { x: number; h: number; pine: boolean; lift: number }[] = []
  for (let x = -30; x < CARD_W + 30; ) {
    const h = (hMin + r() * (hMax - hMin)) * k
    if (!gaps.some(([a, b]) => x > a && x < b)) wood.push({ x, h, pine: kind === 'pine' || r() < 0.5, lift: r() })
    x += h * (0.2 + r() * 0.2)
  }
  // Some stand a little further back: smaller, paler and behind the rest.
  for (const { x, h, pine, lift } of wood.sort((a, b) => b.lift - a.lift)) {
    const green = pine ? (lift > 0.5 ? '#3e5a44' : '#3a5636') : lift > 0.5 ? '#5e7444' : '#56703a'
    const col = mix(tint(c, c.snow ? mix(green, '#c8d2d8', 0.25) : green, z), c.haze, lift * 0.24)
    farTree(c, pine ? 'pine' : 'round', x, base - lift * k * 0.5, h * (1 - lift * 0.18), shade(col, 0.92 + r() * 0.16), z, r)
  }
}

// ---------------------------------------------------------------- houses

/** Where the rubble of a house at the side of a street lies: along its foot. */
const footOfHouse = (s: Setting, hs: HousePlan, r: () => number, n = 3): [number, number][] =>
  Array.from({ length: n }, (_, i) => [hs.sign * (s.half - (0.35 + r() * 0.5)), Math.max(hs.z0 + 0.3, hs.z0 + ((i + 0.1 + r() * 0.8) / n) * (hs.z1 - hs.z0))])

/** How high the scaffolding of a great building goes: to its eaves, not to the tip of its spires. */
const heightOf = (style?: string): { high: number; cut?: number } => {
  const high = greatOf(style)?.high
  return high ? { high: high * 0.6, cut: Math.min(high * 0.44, 7) } : { high: 9 }
}
/** An old tree is not built: what men have hung in it can only be mended. */
const growsOf = (p: CardPart, work: Item['work']): Item['work'] => (work && greatOf(p.style)?.name === 'spirit tree' ? 'repairs' : work)
const inEast = (kind?: string): { land?: EastKind } => (isEast(kind) ? { land: kind } : {})

/** Its wall does not stand to its full height yet: nothing hangs on it, and the next house can be seen past it. */
const unwalled = (work: Item['work']): boolean => work === 'foundations' || work === 'half-built' || work === 'abandoned'
/** A side of a ruined street: a roofless shell with a ragged top, gaping holes and rubble at its foot. */
function ruinedHouse(c: Ctx, s: Setting, hs: HousePlan, g: Ravage): void {
  const X = hs.sign * s.half
  const { z0, z1, h } = hs
  const z = (z0 + z1) / 2
  const low = g.fate.shell![1] < 0.8
  fallen(c, g, (q, look) => ruinWall(q, { at: (u, v, back) => P(q, back ? X + hs.sign * 0.5 : X, v, z0 + u), long: z1 - z0, high: h, z, wall: hs.wall, whole: z <= 9 && !low, brick: (hs.kind ?? s.look.houses) === 'brick', stone: hs.kind === 'stone' || s.look.houses === 'stone', ...inEast(hs.kind ?? s.look.houses), ...look }), {
    foot: footOfHouse(s, hs, g.r, low ? 5 : 3),
    stone: hs.wall,
    top: [X + hs.sign * 1.5, low ? 1.5 : h * 0.6, z],
    ...(low && z > 7 ? { chimney: [X + hs.sign * 3, z, h * 0.95] } : {})
  })
}

/** The wall round a courtyard: dressed stone under a coping, a pillar here and there. */
function yardWall(c: Ctx, X: number, { sign, z0, z1 }: HousePlan): void {
  const top = 2.7
  const stone = '#a49a88'
  const [Xi, sw] = [X - sign * 0.14, inkW(c, (z0 + z1) / 2)]
  // In short lengths, so that the far end fades and the near end doesn't.
  for (let z = z1; z > z0 + 0.01; z -= 1.1) {
    const [a, b] = [Math.max(z0, z - 1.1), z]
    const face = tint(c, stone, a)
    flat(c, [P(c, X, 0, a), P(c, X, 0, b), P(c, X, top, b), P(c, X, top, a)], face)
    for (let y = 0, row = 0; y < top - 0.05; y += 0.45, row++)
      for (const [u, v] of row % 2 ? [[a, a + 0.55], [a + 0.55, b]] : [[a, a + 0.25], [a + 0.25, a + 0.85], [a + 0.85, b]])
        if (v <= b && c.r() < 0.8) flat(c, [P(c, X, y + 0.03, u + 0.03), P(c, X, y + 0.03, v - 0.03), P(c, X, Math.min(top, y + 0.42), v - 0.03), P(c, X, Math.min(top, y + 0.42), u + 0.03)], c.r() < 0.5 ? '#000' : '#fff', ` opacity="${(0.05 + c.r() * 0.1).toFixed(2)}"`)
  }
  line(c, [P(c, X, 0, z0), P(c, X, 0, z1)], z0, { sw })
  sideQuad(c, Xi, z0, z1, top, top + 0.22, tint(c, shade(stone, 1.12), (z0 + z1) / 2))
  // From below the coping only its underside shows.
  flat(c, [P(c, X, top, z0), P(c, Xi, top, z0), P(c, Xi, top, z1), P(c, X, top, z1)], tint(c, shade(stone, 0.55), (z0 + z1) / 2))
  if (c.snow) snowCap(c, P(c, Xi, top + 0.22, z0), P(c, Xi, top + 0.22, z1), 4)
  const zp = z1 - 0.5
  box(c, Math.min(X, X - sign * 0.3), Math.max(X, X - sign * 0.3), 0, top + 0.45, zp - 0.25, zp + 0.25, shade(stone, 1.05))
}

interface FrontOpts {
  lit: boolean
  door: boolean
  /** gable (the default), turned (the roof slope toward us), flat, battlement, cone, dome, ruined */
  roof?: string
  deep?: number
  /** Told where the chimney's top is; it gets one for certain. */
  flue?: (x: number, y: number, z: number) => void
  wealth?: CardLook['wealth']
  kind?: CardHouses
  windows?: FarWindow[]
  /** What hangs in front of its upper windows. */
  busy?: [number, number][]
}

/** A house at the far end of a street that burns, has burnt or lies in pieces. */
function harmedFront(c: Ctx, g: Ravage, x0: number, x1: number, z: number, h: number, wallCol: string, roofCol: string, opts: FrontOpts): void {
  const w = x1 - x0
  const foot = Array.from({ length: Math.max(2, Math.round(w / 1.6)) }, (): [number, number] => [x0 + g.r() * w, z - 0.4 - g.r() * 0.9]).filter(([X]) => !opts.door || Math.abs(X - (x0 + x1) / 2) > 1.1)
  const top: [number, number, number] = [(x0 + x1) / 2, g.fate.shell ? h * 0.6 : h + 1, z + 1]
  if (g.fate.shell) {
    const stone = h > 9 || opts.kind === 'stone'
    const xa = x1 < -0.3 ? x1 : x0 > 0.3 ? x0 : undefined
    const common = { z, stone, brick: opts.kind === 'brick', ...inEast(opts.kind) }
    fallen(c, g, (q, look) => {
      if (xa !== undefined) ruinWall(q, { ...common, ...look, at: (u, v, back) => P(q, back ? xa - Math.sign(xa) * 0.4 : xa, v, z + u), long: (opts.deep ?? 5) * 0.8, high: h * 0.7, wall: shade(wallCol, 0.8) })
      ruinWall(q, { ...common, ...look, at: (u, v, back) => P(q, x0 + u, v, back ? z + 0.6 : z), long: w, high: h, wall: wallCol, ...(opts.door && g.fate.shell![1] > 0.6 ? { door: w / 2 } : {}) })
    }, { foot, stone: wallCol, top, ...(g.fate.shell[1] < 0.8 && h < 10 ? { chimney: [(x0 + x1) / 2, z + 2, h * 0.95] } : {}) })
  } else ravaged(c, g, (q) => frontHouse(q, x0, x1, z, h, wallCol, roofCol, { ...opts, lit: false }), { foot, stone: wallCol, top })
}

/** Front-facing house (the far end of a street, or a cottage in the open). */
function frontHouse(c: Ctx, x0: number, x1: number, z: number, h: number, wallCol: string, roofCol: string, opts: FrontOpts): void {
  const d = opts.deep ?? 5
  const w = x1 - x0
  const wall = tint(c, wallCol, z)
  const roof = tint(c, c.snow ? mix(roofCol, '#f4f4f8', 0.78) : roofCol, z)
  const xm = (x0 + x1) / 2
  const style = opts.roof ?? 'gable'
  if (isEast(opts.kind)) return eastFront(c, x0, x1, z, h, opts.kind, wallCol, roofCol, { lit: opts.lit, door: opts.door, deep: d, wealth: opts.wealth ?? 'plain', windows: opts.windows, busy: opts.busy, flue: opts.flue, tower: ['flat', 'battlement', 'cone', 'dome'].includes(style) })
  const xs = x1 < -0.3 ? x1 : x0 > 0.3 ? x0 : undefined
  if (style === 'flat' || style === 'battlement' || style === 'cone' || style === 'dome') {
    if (xs !== undefined) sideQuad(c, xs, z, z + d, 0, h, shade(wall, 0.8))
    frontQuad(c, z, x0, x1, 0, h, wall)
    towerFront(c, x0, x1, z, h, wallCol, opts)
    if (style === 'battlement') {
      const n = Math.max(3, Math.round(w / 0.9))
      for (let i = 0; i < n; i += 2) {
        if (c.wreck && c.wreck.r() < 0.45) continue
        frontQuad(c, z, x0 + (w * i) / n, x0 + (w * (i + 1)) / n, h, h + 0.7, wall)
        if (c.snow) snowCap(c, P(c, x0 + (w * i) / n, h + 0.7, z), P(c, x0 + (w * (i + 1)) / n, h + 0.7, z), 0.12 * K(c, z))
      }
    } else if (style !== 'flat') {
      const tip = h + w * (style === 'cone' ? 1.1 : 0.5)
      if (c.wreck?.work === 'roofing') return bareSpire(c, c.wreck.timber, [[P(c, x0 - 0.3, h, z), P(c, x1 + 0.3, h, z)]], P(c, xm, tip, z), z)
      poly(
        c,
        style === 'cone'
          ? [P(c, x0 - 0.3, h, z), P(c, xm, tip, z), P(c, x1 + 0.3, h, z)]
          : [P(c, x0, h, z), P(c, x0 + w * 0.1, h + (tip - h) * 0.7, z), P(c, xm, tip, z), P(c, x1 - w * 0.1, h + (tip - h) * 0.7, z), P(c, x1, h, z)],
        roof,
        z
      )
      if (style === 'cone') flat(c, [P(c, xm + w * 0.05 * sunSide(c), h, z), P(c, xm, tip, z), P(c, xm - (w / 2 + 0.3) * sunSide(c), h, z)], '#000', ' opacity="0.16"')
    }
    return
  }
  if (opts.kind && opts.kind !== 'timber') return regionalFront(c, x0, x1, z, h, opts.kind, wallCol, roofCol, { lit: opts.lit, door: opts.door, turned: style === 'turned', deep: d, flue: opts.flue, q: opts.wealth ?? 'plain', windows: opts.windows, busy: opts.busy })
  const poor = opts.wealth === 'poor'
  // A house with smoke always has a chimney for it to rise from.
  const chimney = c.r() * (opts.flue ? 0.6 : 1)
  const stack = (x: number, y: number, zz: number): void => {
    opts.flue?.(x, y + 0.6, zz + 0.3)
    box(c, x - 0.35, x + 0.35, y - 1.2, y + 0.7, zz, zz + 0.6, '#8a7468')
    if (c.snow) snowCap(c, P(c, x - 0.35, y + 0.7, zz), P(c, x + 0.35, y + 0.7, zz), 0.14 * K(c, zz))
  }
  if (style === 'turned') {
    // The long side toward us: the whole roof slope shows, with its rows of tiles.
    const ridge = h + Math.min(3, w * 0.42)
    if (xs !== undefined) {
      const side = xs === x1 ? x1 : x0
      poly(c, [P(c, side, 0, z), P(c, side, 0, z + d), P(c, side, h, z + d), P(c, side, ridge, z + d / 2), P(c, side, h, z)], shade(wall, 0.8), z)
    }
    frontQuad(c, z, x0, x1, 0, h, wall)
    dressFront(c, z, x0, x1, h, opts.wealth ?? 'plain', { lit: opts.lit, door: opts.door, timber: true, windows: opts.windows, busy: opts.busy })
    if (chimney < 0.7) stack(x0 + w * (0.2 + chimney * 0.8), ridge, z + d / 2)
    const slope: [Pt, Pt, Pt, Pt] = [P(c, x0 - 0.35, h - 0.2, z - 0.4), P(c, x1 + 0.35, h - 0.2, z - 0.4), P(c, x1 + 0.3, ridge, z + d / 2), P(c, x0 - 0.3, ridge, z + d / 2)]
    if (c.wreck?.roof === 'bare') wreckSlope(c, { ...c.wreck, vents: [] }, [P(c, x0, h, z + d), P(c, x1, h, z + d), slope[2], slope[3]], roof, z, () => undefined)
    roofSlope(c, slope, roof, z, { wobble: poor ? 2.5 : undefined })
    if (c.snow) snowCap(c, slope[0], slope[1], 0.16 * K(c, z))
    return
  }
  // The gable end toward us, the roof slope running back beside it.
  const ridge = h + w * 0.45
  if (xs === undefined) opts.flue?.(xm, ridge - 0.2, z + d * 0.6)
  else {
    sideQuad(c, xs, z, z + d, 0, h, shade(wall, 0.8))
    const s = Math.sign(xs === x1 ? 1 : -1)
    const slope: [Pt, Pt, Pt, Pt] = [P(c, xs + s * 0.3, h - 0.2, z - 0.2), P(c, xs + s * 0.3, h - 0.2, z + d), P(c, xm, ridge + 0.1, z + d), P(c, xm, ridge + 0.1, z - 0.2)]
    if (chimney < 0.6) stack(xm + (xs - xm) * 0.25, ridge, z + d * 0.6)
    roofSlope(c, slope, shade(roof, 0.92), z)
  }
  poly(c, [P(c, x0, 0, z), P(c, x1, 0, z), P(c, x1, h, z), P(c, xm, ridge, z), P(c, x0, h, z)], wall, z)
  dressFront(c, z, x0, x1, h, opts.wealth ?? 'plain', { lit: opts.lit, door: opts.door, timber: true, ridge, windows: opts.windows, busy: opts.busy })
  line(c, [P(c, x0 - 0.35, h - 0.25, z), P(c, xm, ridge + 0.15, z), P(c, x1 + 0.35, h - 0.25, z)], z, { sw: inkW(c, z) * 3.4, ink: tint(c, '#3e2a1a', z) })
  if (c.wreck?.roof !== 'bare') line(c, [P(c, x0 - 0.35, h - 0.1, z), P(c, xm, ridge + 0.32, z), P(c, x1 + 0.35, h - 0.1, z)], z, { sw: Math.max(2, 0.2 * K(c, z)), ink: roof })
  // Seen square on its roof is behind the gable: fire stands over it.
  if (xs === undefined) c.wreck?.vents.push({ a: P(c, x0 + w * 0.2, h + w * 0.16, z), b: P(c, x1 - w * 0.2, h + w * 0.16, z), k: K(c, z) })
}

// ---------------------------------------------------------------- the parts

function drawShelf(c: Ctx, it: Item, s: Setting): void {
  const style = it.p.style ?? 'goods'
  const wood = it.p.color ?? '#5a3820'
  const goods = style === 'bottles' ? ['#3a6a4a', '#7a2a2a', '#6a5a2a', '#2a4a6a', '#8a6a3a'] : style === 'books' ? ['#7a2a2a', '#2a4a6a', '#3a5a3a', '#6a4a2a', '#8a7a4a'] : ['#a8683a', '#c8a060', '#7a5a3a', '#6a7a4a', '#b0905a']
  const levels = [1.3, 2.0, 2.7].filter((y) => y < s.ceil - 0.6)
  const [a, b] = it.span
  for (const y of levels) {
    if (it.on === 'back') {
      frontQuad(c, s.deep - 0.02, a, b, y - 0.08, y, wood, { sw: 1 })
      let u = a + 0.08
      while (u < b - 0.2) {
        const w = style === 'weapons' ? 0.06 : style === 'bottles' ? 0.1 + c.r() * 0.05 : 0.14 + c.r() * 0.1
        const hh = style === 'bottles' ? 0.3 + c.r() * 0.15 : style === 'books' ? 0.32 + c.r() * 0.12 : 0.22 + c.r() * 0.15
        const g = goods[Math.floor(c.r() * goods.length)]
        if (style === 'bottles') {
          frontQuad(c, s.deep - 0.04, u, u + w, y, y + hh * 0.65, g, { sw: 0.8 })
          frontQuad(c, s.deep - 0.04, u + w * 0.35, u + w * 0.65, y + hh * 0.65, y + hh, g, { sw: 0.8 })
        } else frontQuad(c, s.deep - 0.04, u, u + w, y, y + (style === 'weapons' ? 0.6 : hh), g, { sw: 0.8 })
        u += w + (style === 'weapons' ? 0.18 : 0.04 + c.r() * 0.06)
      }
    } else {
      const X = it.X
      sideQuad(c, X, a, b, y - 0.08, y, wood, { sw: 1 })
      let u = a + 0.08
      while (u < b - 0.2) {
        const w = 0.14 + c.r() * 0.1
        const hh = style === 'bottles' ? 0.3 + c.r() * 0.15 : 0.22 + c.r() * 0.15
        const g = goods[Math.floor(c.r() * goods.length)]
        if (style === 'bottles') {
          sideQuad(c, X, u, u + w, y, y + hh * 0.65, g, { sw: 0.8 })
          sideQuad(c, X, u + w * 0.35, u + w * 0.65, y + hh * 0.65, y + hh, g, { sw: 0.8 })
        } else sideQuad(c, X, u, u + w, y, y + hh, g, { sw: 0.8 })
        u += w + 0.04 + c.r() * 0.06
      }
    }
  }
}

/** A tall window with a rounded head; in a temple by day the glass is coloured. */
function archedWindow(c: Ctx, at: (u: number, y: number) => Pt, a: number, b: number, y0: number, y1: number, glass: string, z: number, stained: boolean): void {
  const m = (a + b) / 2
  const w = (b - a) / 2
  const spring = Math.max(y0 + 0.4, y1 - w * 1.2)
  const outline = (grow: number): Pt[] => {
    const pts: Pt[] = [at(a - grow, y0), at(b + grow, y0)]
    for (let i = 0; i <= 10; i++) {
      const t = (i / 10) * Math.PI
      pts.push(at(m + Math.cos(t) * (w + grow), spring + Math.sin(t) * (y1 - spring + grow)))
    }
    return pts
  }
  poly(c, outline(0.16), tint(c, '#a89e8a', z), z)
  poly(c, outline(0), glass, z, { sw: inkW(c, z) * 0.8 })
  const cols = ['#c84a3a', '#3a6aa8', '#e0b040', '#4a8a5a', '#8a4a8a']
  const from = Math.floor(c.r() * cols.length)
  const rows = Math.max(3, Math.round((spring - y0) / 0.55))
  if (stained)
    for (let i = 0; i < rows; i++)
      for (const [j, u] of [-0.5, 0.5].entries()) {
        const y = y0 + ((i + 0.5) * (spring - y0)) / rows
        const hh = ((spring - y0) / rows) * 0.42
        flat(c, [at(m + u * w, y - hh), at(m + u * w + w * 0.4, y), at(m + u * w, y + hh), at(m + u * w - w * 0.4, y)], cols[(from + i * 2 + j) % cols.length], ' opacity="0.75"')
      }
  const lead = { sw: inkW(c, z) * 0.8 }
  line(c, [at(m, y0), at(m, y1)], z, lead)
  for (let i = 1; i <= rows; i++) line(c, [at(a, y0 + (i * (spring - y0)) / rows), at(b, y0 + (i * (spring - y0)) / rows)], z, lead)
}

/** What is broken or burnt gives no light any more, unless the GM says it does. */
/** Fires people keep going in a place that is only knocked about; its lamps are out. */
const KEPT = new Set<CardPart['part']>(['forge', 'hearth', 'campfire', 'brazier', 'oven'])
const goneOut = (it: Item): Item => (it.harm && it.harm !== 'burning' ? { ...it, p: { ...it.p, lit: it.own < 0 ? false : (it.p.lit ?? (it.harm === 'damaged' && KEPT.has(it.p.part))) } } : it)

function wallThing(c: Ctx, it: Item, s: Setting): void {
  if (!it.harm) return wallThingWhole(c, it, s)
  const q = goneOut(it)
  harmedOnWall(c, s, q, () => wallThingWhole(c, q, s))
}
/** A sign or a door fares as its house does, and is gone where the wall it hung on has come down. */
function onHurtHouse(c: Ctx, it: Item, s: Setting, g: Ravage | undefined, high: number): void {
  if (!g || it.harm) return wallThing(c, it, s)
  const top = (g.fate.shell?.[0] ?? 1) * high
  if (wallHeight(s, it.p)[0] + 0.5 > top) return
  wallThing(c, { ...it, harm: g.is }, s)
}
/** A door or a window as its land makes them. */
function eastOpening(c: Ctx, it: Item, s: Setting, land: EastKind): void {
  const { p } = it
  const [[a, b], back, room] = [it.span, it.on === 'back', s.kind === 'room']
  const mid = (a + b) / 2
  const z = back ? s.deep : mid
  const k = kitAt(c, z, K(c, z), (u, v) => (back ? P(c, mid + u, v, s.deep - 0.03) : P(c, it.X, v, Math.max(1.2, mid - Math.sign(it.X) * -u))), back ? 1 : 0.92, !back)
  if (p.part === 'door') return eastDoor(k, land, (b - a) / 2, room ? 0 : 0.17, 2.1, p.color)
  const lit = isLit(c, p, !room && (c.time === 'night' || c.time === 'dusk'))
  const [y0, y1] = room ? [1.1, Math.min(s.ceil - 0.5, 2.7)] : [1.1, 2.4]
  eastWindow(k, land, back ? 0.62 : (b - a) / 2, y0, y1, lit, c.time === 'night' ? '#202a50' : c.time === 'dusk' ? '#8a6a8a' : '#a8c4dc')
  const [x, y] = k.m(0, (y0 + y1) / 2)
  if (lit) light(c, x, y, 2 * k.k, 0.5)
  else if (room && c.time === 'day') light(c, x, y, 2.6 * k.k, 0.55, '#e8f0ff')
}
function wallThingWhole(c: Ctx, it: Item, s: Setting): void {
  const p = it.p
  const [a, b] = it.span
  const back = it.on === 'back'
  const z = back ? s.deep - (s.kind === 'room' ? 0.03 : 0) : (a + b) / 2
  const q = (y0: number, y1: number, fill: string, aa = a, bb = b): void => (back ? frontQuad(c, s.deep - 0.03, aa, bb, y0, y1, fill) : sideQuad(c, it.X, aa, bb, y0, y1, fill))
  const at = (u: number, y: number): Pt => (back ? P(c, u, y, s.deep - 0.03) : P(c, it.X, y, u))
  if (cityWall(c, it, s)) return
  const land = landOf(p.style) ?? (isEast(s.look.houses) && s.wallStyle !== 'rock' ? s.look.houses : undefined)
  if (land && (p.part === 'door' || p.part === 'window')) return eastOpening(c, it, s, land)
  switch (p.part) {
    case 'door':
      if (s.kind === 'street' && !back) {
        q(0, 2.3, tint(c, s.look.wealth === 'poor' ? '#4e4234' : '#4a3020', z), a - 0.14, b + 0.14)
        doorstep(c, it.X, Math.sign(it.X), a, s.look.wealth)
      }
      q(0.17 * Number(s.kind === 'street' && !back), 2.1, tint(c, p.color ?? '#6a4428', z))
      line(c, [at((a + b) / 2, 0), at((a + b) / 2, 2.1)], z, { sw: inkW(c, z) * 0.6 })
      break
    case 'window': {
      const lit = isLit(c, p, s.kind !== 'room' && (c.time === 'night' || c.time === 'dusk'))
      const y0 = s.kind === 'room' ? 1.4 : 1.1
      const y1 = s.kind === 'room' ? Math.min(s.ceil - 0.5, p.style === 'arched' ? y0 + 4.2 : y0 + 1.6) : 2.4
      const glass = s.kind === 'room' ? (lit ? '#ffcf6a' : c.time === 'night' ? '#202a50' : c.time === 'dusk' ? '#8a6a8a' : '#a8c4dc') : lit ? '#ffcf6a' : '#3a4258'
      const half = p.style === 'arched' ? 0.9 : 0.55
      const wa = back ? (a + b) / 2 - half : a
      const wb = back ? (a + b) / 2 + half : b
      const wm = (wa + wb) / 2
      if (p.style === 'arched') archedWindow(c, at, wa, wb, y0, y1, tint(c, glass, z), z, s.wallStyle === 'stone' && !lit && c.time !== 'night')
      else {
        q(y0 - 0.1, y1 + 0.1, tint(c, '#4a3020', z), wa - 0.1, wb + 0.1)
        q(y0, y1, tint(c, glass, z), wa, wb)
        line(c, [at(wm, y0), at(wm, y1)], z, { sw: inkW(c, z) * 1.2 })
        for (const t of [0.36, 0.7]) line(c, [at(wa, y0 + (y1 - y0) * t), at(wb, y0 + (y1 - y0) * t)], z, { sw: inkW(c, z) * 0.9 })
      }
      q(y0 - 0.14, y0, tint(c, s.wallStyle === 'stone' ? '#8a8274' : '#5a3820', z), wa - 0.16, wb + 0.16)
      if (s.kind === 'room' && c.time === 'day' && !lit) {
        const [x, y] = at((wa + wb) / 2, (y0 + y1) / 2)
        light(c, x, y, 2.6 * K(c, z), 0.55, '#e8f0ff')
      }
      if (lit) {
        const [x, y] = at((wa + wb) / 2, (y0 + y1) / 2)
        light(c, x, y, 2 * K(c, z), 0.5)
      }
      break
    }
    case 'arch': {
      const pts: Pt[] = []
      const n = 10
      for (let i = 0; i <= n; i++) {
        const t = Math.PI - (i / n) * Math.PI
        pts.push(at((a + b) / 2 + (Math.cos(t) * (b - a)) / 2, 2.2 + Math.sin(t) * 1.0))
      }
      poly(c, [at(a, 0), ...pts, at(b, 0)], tint(c, '#1e1610', z), z)
      break
    }
    case 'banner': {
      const col = tint(c, p.color ?? CLOTHS[Math.floor(c.r() * CLOTHS.length)], z)
      const top = s.kind === 'room' ? s.ceil - 0.5 : 5
      const m = (a + b) / 2
      const w = Math.min(0.45, (b - a) / 2)
      poly(c, [at(m - w, top), at(m + w, top), at(m + w, top - 2.1), at(m, top - 1.7), at(m - w, top - 2.1)], col, z)
      const [cx, cy] = at(m, top - 0.8)
      raw(c, `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(0.16 * K(c, z))}" fill="${tint(c, p.color2 ?? '#d8b04a', z)}" stroke="${inkC(c, z)}" stroke-width="${f(inkW(c, z) * 0.6)}"/>`)
      line(c, [at(m - w - 0.1, top + 0.05), at(m + w + 0.1, top + 0.05)], z, { sw: inkW(c, z) * 1.6, ink: tint(c, '#4a3020', z) })
      break
    }
    case 'shelf':
      drawShelf(c, it, s)
      break
    case 'awning': {
      const col = tint(c, p.color ?? CLOTHS[Math.floor(c.r() * CLOTHS.length)], z)
      const out = back ? 0 : -Math.sign(it.X) * 1.2
      const n = 6
      for (let i = 0; i < n; i++) {
        const ua = a + ((b - a) * i) / n
        const ub = a + ((b - a) * (i + 1)) / n
        const fill = i % 2 ? '#efe2c4' : col
        if (back) poly(c, [P(c, ua, 3.0, s.deep), P(c, ub, 3.0, s.deep), P(c, ub, 2.5, s.deep - 1.2), P(c, ua, 2.5, s.deep - 1.2)], tint(c, fill, z), z)
        else poly(c, [P(c, it.X, 3.0, ua), P(c, it.X, 3.0, ub), P(c, it.X + out, 2.5, ub), P(c, it.X + out, 2.5, ua)], tint(c, fill, z), z)
      }
      break
    }
    case 'sign': {
      const trade = tradeOf(p.style)
      if (trade) return tradeSign(c, it, s, trade)
      // A sign on a bracket, turned to face down the street (or flat on a back wall).
      const text = (p.text ?? '').slice(0, 24)
      const [sw, sh] = [Math.max(1.3, 0.16 * text.length + 0.4), 0.65]
      const Xs = back ? (a + b) / 2 : it.X - Math.sign(it.X) * (s.kind === 'room' ? 0.05 : 0.9)
      const zz = back ? s.deep - 0.05 : (a + b) / 2
      const y = s.kind === 'room' ? 2.6 : s.kind === 'open' ? 1.85 : 3.4
      if (!back && s.kind !== 'room') line(c, [P(c, it.X, y + 0.75, zz), P(c, Xs - Math.sign(it.X) * 0.2, y + 0.75, zz)], zz, { sw: inkW(c, zz) * 1.6 })
      billboard(c, Xs, y, zz, (m, k) => {
        poly(c, [m(-sw / 2, 0), m(sw / 2, 0), m(sw / 2, sh), m(-sw / 2, sh)], tint(c, p.color ?? '#7a5434', zz), zz)
        if (text) {
          const [tx, ty] = m(0, sh * 0.32)
          const size = Math.min(sh * 0.62 * k, ((sw * k) / Math.max(1, text.length)) * 1.6)
          raw(c, `<text x="${f(tx)}" y="${f(ty)}" font-family="Georgia, serif" font-style="italic" font-size="${f(size)}" text-anchor="middle" fill="${tint(c, p.color2 ?? '#f0e2bf', zz)}">${esc(text)}</text>`)
        }
      })
      break
    }
  }
}

/** Rough stones over a chimney breast, each a little lighter or darker. */
function stones(c: Ctx, at: (u: number, y: number) => Pt, a: number, b: number, top: number, z: number): void {
  for (let y = 0, row = 0; y < top; y += 0.38, row++)
    for (let u = a - (row % 2) * 0.3; u < b; u += 0.62) {
      const [u0, u1, y1] = [Math.max(a, u) + 0.03, Math.min(b, u + 0.62) - 0.03, Math.min(top, y + 0.38) - 0.03]
      if (u1 - u0 < 0.08) continue
      flat(c, [at(u0, y + 0.03), at(u1, y + 0.03), at(u1, y1), at(u0, y1)], c.r() < 0.5 ? '#000' : '#f0e0c8', ` opacity="${(0.05 + c.r() * 0.13).toFixed(2)}" stroke="${inkC(c, z)}" stroke-width="0.7" stroke-opacity="0.5"`)
    }
}

function drawHearth(c: Ctx, it: Item, s: Setting): void {
  const own = it.p.color ?? '#756c60'
  const stone = tint(c, own, it.z)
  const lit = isLit(c, it.p, true)
  /**
   * The hearth inside its opening, and the fire on it. `at` puts metres along the wall, up it and into it on the picture;
   * the opening runs from u0 to u1, left to right as we see it, and z says how far off a spot along it is.
   */
  const firebox = (at: (u: number, v: number, d: number) => Pt, u0: number, u1: number, z: (u: number) => number): void => {
    const [h, deep] = [1.3, 0.55]
    const id = `hearth${c.id}${it.on[0]}${Math.round(it.X * 10) + 200}-${Math.round(it.z * 10)}`
    const hole = [at(u0, 0, 0), at(u1, 0, 0), at(u1, h, 0), at(u0, h, 0)]
    const glow = (dark: string, warm: string): string => tint(c, lit ? warm : dark, it.z)
    raw(c, `<clipPath id="${id}"><path d="M${hole.map(([x, y]) => `${f(x)},${f(y)}`).join(' L')} Z"/></clipPath><g clip-path="url(#${id})">`)
    flat(c, hole, '#1a0e08')
    const face = (pts: Pt[], col: string): void => poly(c, pts, col, it.z, { sw: inkW(c, it.z) * 0.5, wobble: 0.4 })
    face([at(u0, 0, deep), at(u1, 0, deep), at(u1, h, deep), at(u0, h, deep)], glow('#1c1512', '#3a1f12'))
    face([at(u0, 0, 0), at(u1, 0, 0), at(u1, 0, deep), at(u0, 0, deep)], glow('#2c2622', '#5a3420'))
    // Whichever of its sides turns to us.
    for (const [u, e] of [[u0, 1], [u1, -1]] as const) if ((at(u, 0, deep)[0] - at(u, 0, 0)[0]) * e > 0.5) face([at(u, 0, 0), at(u, 0, deep), at(u, h, deep), at(u, h, 0)], glow('#2a221e', '#6e4024'))
    // Logs across it, along the hearth.
    const [mid, wide] = [deep * 0.5, Math.abs(u1 - u0) * 0.33]
    const way = Math.sign(u1 - u0)
    // It lies further in than the opening, so for us to see it in the middle it is a little further along.
    const middle = (at(u0, 0, 0)[0] + at(u1, 0, 0)[0]) / 2
    const m = Array.from({ length: 41 }, (_, i) => u0 + ((u1 - u0) * i) / 40).reduce((p, q) => (Math.abs(at(q, 0, mid)[0] - middle) < Math.abs(at(p, 0, mid)[0] - middle) ? q : p))
    const log = (a: number, b: number, v0: number, v1: number, d: number): void => {
      const [p, q] = [at(m + way * a, v0, d), at(m + way * b, v1, d)]
      const [ra, rb] = [0.075 * K(c, z(m + way * a)), 0.075 * K(c, z(m + way * b))]
      poly(c, [[p[0], p[1] - ra], [q[0], q[1] - rb], [q[0], q[1] + rb], [p[0], p[1] + ra]], tint(c, '#4e2f1c', it.z), it.z, { sw: inkW(c, it.z) * 0.7, wobble: 0.6 })
      ellipse(c, p[0], p[1], ra * 0.6, ra, tint(c, '#a8744a', it.z), it.z, { sw: inkW(c, it.z) * 0.5 })
    }
    log(-wide, wide, 0.09, 0.09, mid + 0.12)
    if (lit) {
      const [p, q] = [at(m - way * wide, 0.12, mid), at(m + way * wide, 0.12, mid)]
      const [x, y] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
      const k = K(c, z(m))
      const tilt = clamp((q[1] - p[1]) / (q[0] - p[0] || 1), -0.8, 0.8)
      const [w, t] = [Math.max(Math.abs(q[0] - p[0]), 0.4 * k) * 1.05, 0.88 * k]
      moves(
        c,
        { kind: 'flame', x, y, w, h: t, ...(Math.abs(tilt) > 0.01 ? { tilt } : {}) },
        tilted(x, Math.abs(tilt) > 0.01 ? tilt : 0,
          `<path d="M${f(x - 0.5 * w)},${f(y)} Q${f(x - 0.52 * w)},${f(y - 0.34 * t)} ${f(x - 0.3 * w)},${f(y - 0.62 * t)} Q${f(x - 0.24 * w)},${f(y - 0.4 * t)} ${f(x - 0.14 * w)},${f(y - 0.5 * t)} Q${f(x - 0.12 * w)},${f(y - 0.8 * t)} ${f(x + 0.03 * w)},${f(y - t)} Q${f(x + 0.06 * w)},${f(y - 0.6 * t)} ${f(x + 0.18 * w)},${f(y - 0.48 * t)} Q${f(x + 0.25 * w)},${f(y - 0.6 * t)} ${f(x + 0.33 * w)},${f(y - 0.72 * t)} Q${f(x + 0.54 * w)},${f(y - 0.35 * t)} ${f(x + 0.5 * w)},${f(y)} Z" fill="#ffa040" stroke="#8a3a10" stroke-width="1"/>` +
            `<path d="M${f(x - 0.3 * w)},${f(y)} Q${f(x - 0.3 * w)},${f(y - 0.2 * t)} ${f(x - 0.2 * w)},${f(y - 0.32 * t)} Q${f(x - 0.1 * w)},${f(y - 0.24 * t)} ${f(x + 0.01 * w)},${f(y - 0.58 * t)} Q${f(x + 0.08 * w)},${f(y - 0.26 * t)} ${f(x + 0.22 * w)},${f(y - 0.36 * t)} Q${f(x + 0.32 * w)},${f(y - 0.18 * t)} ${f(x + 0.3 * w)},${f(y)} Z" fill="#ffe08a"/>`)
      )
      light(c, x, y - 0.4 * k, 4.5 * k, 1)
    }
    log(-wide * 0.9, wide * 0.95, 0.07, 0.08, mid - 0.14)
    raw(c, '</g>')
    poly(c, hole, 'none', it.z)
  }
  if (it.on === 'back') {
    const X = it.X
    const z = s.deep - 0.6
    box(c, X - 1.4, X + 1.4, 0, s.ceil, z, s.deep, own)
    stones(c, (u, y) => P(c, X + u, y, z), -1.4, 1.4, s.ceil, z)
    firebox((u, v, d) => P(c, u, v, z + d), X - 0.85, X + 0.85, () => z)
    frontQuad(c, z - 0.1, X - 1.6, X + 1.6, 1.7, 1.95, tint(c, '#5a3820', z))
    return
  }
  const sign = it.on === 'left' ? -1 : 1
  const Xw = sign * s.half
  const Xf = Xw - sign * 0.6
  const [a, b] = [it.z - 1.2, it.z + 1.2]
  // Chimney breast: its inner face, the front edge facing us, and the firebox.
  sideQuad(c, Xf, a, b, 0, s.ceil, stone)
  frontQuad(c, a, Math.min(Xw, Xf), Math.max(Xw, Xf), 0, s.ceil, shade(stone, 0.85))
  stones(c, (u, y) => P(c, Xf, y, u), a, b, s.ceil, it.z)
  firebox((u, v, d) => P(c, Xf + sign * d, v, u), ...(sign < 0 ? [a + 0.5, b - 0.5] : [b - 0.5, a + 0.5]) as [number, number], (u) => u)
  sideQuad(c, Xf - sign * 0.15, a - 0.15, b + 0.15, 1.6, 1.85, tint(c, '#5a3820', it.z))
}

/** Draws a tree and says what it came out as: its shadow is made of that. */
function drawTree(c: Ctx, it: Item, weather: string): { height: number; kind: string; limbs: [number, number, number, number, number][] } {
  const { kind, dress } = treeStyle(it.p)
  if (planted(it.p)) return plantedTree(c, it.p, it.X, it.z, it.scale ?? 1, weather === 'snow' || dress === 'snow', dress === 'frost')
  const style = kind ?? (c.r() < 0.5 ? 'pine' : 'round')
  const limbs: [number, number, number, number, number][] = []
  const z = it.z
  const scale = (0.8 + c.r() * 0.45) * (it.scale ?? 1)
  const snow = weather === 'snow' || dress === 'snow'
  const frost = dress === 'frost'
  const H = (style === 'pine' ? 10 : style === 'bare' ? 7 : 8) * scale
  billboard(c, it.X, 0, z, (m, k) => {
    // A bare tree is all trunk, so its colour is that of the trunk.
    const bark = it.p.color2 ?? (style === 'bare' ? it.p.color : undefined)
    groundShadow(c, it.X, z, H * 0.5)
    if (style === 'pine') {
      const [x, y] = m(0, 0)
      richPine(c, x, y, H * 0.5 * k, H * k, tint(c, it.p.color ?? (snow ? '#4a6a5a' : '#3e5e3a'), z), z, snow, bark, frost)
    } else if (style === 'bare') {
      limbs.push(...bareTree(c, it.X, z, H, mix(bark ?? '#5a3a22', '#dfe8ee', frost ? 0.3 : 0), snow ? 'snow' : frost ? 'frost' : undefined))
    } else {
      const [x, y] = m(0, 0)
      richRound(c, x, y, H * 1.05 * k, tint(c, it.p.color ?? (snow ? '#7a8a7a' : '#5e7e38'), z), z, k, snow, bark, frost)
    }
  })
  return { height: style === 'round' ? H * 1.05 : H, kind: style, limbs }
}

/** A thing in the round, turned as it stands here. */
function builtAt(c: Ctx, it: Item, s: Setting): Solid {
  const X = it.p.part === 'stairs' && s.kind === 'room' && it.side !== 'centre' ? (it.side === 'left' ? -1 : 1) * (s.half - 0.6) : it.X
  const turn = turnOf(s, it)
  const fall = fallAt(it, turn)
  const S = solid(c, X, it.z + midOf(s, it), turn, fall ? { fall } : {})
  S.harm = harmFor(it, c.r) ?? (c.wreck?.work ? { r: c.wreck.r, much: 0, stone: true, soft: true, roof: c.wreck.roof, wood: c.wreck.timber, dark: '#241c16', burnt: false, empty: true, work: c.wreck.work } : undefined)
  return S
}

/** Everything with a real shape is built, then seen from whichever side it shows (cardBuilds.ts). */
function drawBuilt(c: Ctx, it: Item, s: Setting): boolean {
  const { part, style } = it.p
  const build = BUILDS[part]
  // In a room a lamp hangs, steps go right up to the wall and a long rug runs the length of the floor.
  if (!build || (s.kind === 'room' && (part === 'lantern' || part === 'steps' || (part === 'rug' && longRug(s, it))))) return false
  const S = builtAt(c, it, s)
  if (!it.afloat && part !== 'bridge' && part !== 'rug' && part !== 'grate') {
    const [a, b, n, d, h] = footOf(s, it)
    const turn = turnOf(s, it)
    under(c, S.foot[0], S.foot[2], turn, turnedFoot([a, b, (n - d) / 2, (d - n) / 2, h], 0, fallAt(it, turn)))
  }
  // What is knocked over has gone out.
  build(S, it.fall ? { ...it, p: { ...it.p, lit: false } } : it, s, cityStyle(it.p)?.style ?? style ?? '')
  S.done()
  // On its side it holds nothing: its near half is drawn with the rest.
  const near = it.fall && NEARS[part]
  if (near) {
    near(S, it, s, style ?? '')
    S.done()
  }
  return true
}
/** Plants, fences and rows of a field, burnt or gone wild. */
function charred(c: Ctx, harm: Item['harm'], draw: () => void): void {
  const from = c.out.length
  draw()
  const char = charOf(harm)
  if (char) burn(c, from, char)
}
/** The same metres, turned about a spot. */
const spun = (c: Ctx, X: number, z: number, turn: number): Ctx => (turn ? { ...c, on: { x0: X, z0: z, X, z, cs: Math.cos(turn), sn: Math.sin(turn) } } : c)
const longRug = (s: Setting, it: Item): boolean => s.kind === 'room' && it.side === 'centre' && it.depth === 'middle'

function drawStanding(c: Ctx, it: Item, s: Setting, weather: string): void {
  const p = it.p
  const z = it.z
  const X = it.X
  const col = (d: string): string => tint(c, p.color ?? d, z)
  if (it.work && p.part !== 'bridge' && BUILDS[p.part]) {
    const solidWalls = ['gatehouse', 'guard-house', 'watermill', 'windmill', 'kiln'].includes(p.part)
    const as = { ...it, work: undefined, p: { ...it.p, lit: false } }
    const [a, b, n, d, h] = footOf(s, as)
    const turn = turnOf(s, it)
    const off = (a + b) / 2
    return atWork(c, { is: it.work, seed: Math.floor(c.r() * 0xffffffff), X: X + off * Math.cos(turn), z: z + (n + d) / 2 + off * Math.sin(turn), turn, wide: b - a, deep: d - n, high: p.part === 'barn' || p.part === 'watermill' ? h * 0.64 : p.part === 'windmill' ? 10 : h, wall: p.color ?? '#a89e8c', kind: p.part === 'barn' && !/hut|stone/.test(p.style ?? '') ? 'timber' : landOf(p.style) ?? 'stone', ...(solidWalls ? {} : { open: true }), ...(p.part === 'well' ? { cut: 0.95 } : {}), ...(p.part === 'windmill' ? { lean: 0.13 } : p.part === 'kiln' ? { lean: 0.1 } : {}) }, (q) => void drawBuilt(q, as, s), p.part !== 'barn')
  }
  if (drawBuilt(c, it, s) || drawCity(c, it, s)) return
  switch (p.part) {
    case 'tree':
      it.grown = drawTree(c, it, weather)
      return
    case 'stone':
      groundShadow(c, X, z, boxOf(s, it).x1 - boxOf(s, it).x0)
      return drawStone(c, it)
    case 'flowers':
    case 'tall-grass':
    case 'mushrooms':
    case 'ferns':
    case 'bushes':
      if (p.part === 'bushes') groundShadow(c, X, z, 1.5)
      return plant(c, p, X, z)
    case 'ditch': {
      // On open ground with no wall: a dark hollow across the view.
      const half = (CARD_W / 2 / s.cam.F) * z * (it.side === 'centre' ? 1.2 : 0.6)
      const xc = it.side === 'left' ? -half * 0.8 : it.side === 'right' ? half * 0.8 : 0
      c = spun(c, xc, z, turnOf(s, it))
      flatQuad(c, 0.01, xc - half, xc + half, z - 1.5, z + 1.5, tint(c, p.color ?? '#3e5226', z), { sw: inkW(c, z) * 0.6 })
      return
    }
    case 'steps':
      for (let i = 0; i < 3; i++) box(c, X - 1.8 + i * 0.25, X + 1.8 - i * 0.25, i * 0.22, (i + 1) * 0.22, z - 1 + i * 0.4, s.kind === 'room' ? s.deep - 0.1 : z + 1, p.color ?? '#a8a090')
      return
    case 'wall': {
      const half = Math.min(30, (CARD_W / 2 / s.cam.F) * z + 2)
      box(c, -half, half, 0, 5, z, z + 1.5, p.color ?? '#a49a88')
      for (let y = 0.6; y < 5; y += 0.6) line(c, [P(c, -half, y, z), P(c, half, y, z)], z, { sw: 0.6, ink: mix(INK, '#a49a88', 0.5) })
      const n = Math.round(half * 2 / 1.2)
      for (let i = 0; i < n; i += 2) frontQuad(c, z, -half + i * 1.2, -half + (i + 1) * 1.2, 5, 5.7, col('#a49a88'))
      return
    }
    case 'building':
    case 'tower': {
      const tower = p.part === 'tower'
      const w = tower ? 4 : 7
      // The steep roofs of other parts leave less room for wall.
      const h = tower ? 15 : (houseKind(p.style) ?? s.look.houses) === 'timber' ? 6.5 + c.r() * 2 : 5.7 + c.r() * 0.8
      const g = it.harm && ravage(it.harm, Math.floor(c.r() * 0xffffffff), it.p.damage !== undefined, isHoly(p))
      const turn = turnOf(s, it)
      // Its rubble lies along the sides toward us.
      const foot = (wide: number, deep: number): [number, number][] =>
        Array.from({ length: Math.round((wide + deep) / 1.7) }, (_, i): [number, number] => {
          const [t, a] = [g!.r(), i % 3]
          const [u, w2] = a === 0 && X < -2 ? [wide / 2 + 0.5, (t - 0.5) * deep] : a === 0 && X > 2 ? [-wide / 2 - 0.5, (t - 0.5) * deep] : [(t - 0.5) * wide, -deep / 2 - 0.4 - g!.r() * 0.7]
          return [X + u * Math.cos(turn) - w2 * Math.sin(turn), z + deep / 2 + u * Math.sin(turn) + w2 * Math.cos(turn)]
        }).filter(([a, b]) => Math.hypot(a - X - Math.sin(turn) * (deep / 2 + 0.6), b - z - deep / 2 + Math.cos(turn) * (deep / 2 + 0.6)) > 1.1)
      if (isHoly(p)) {
        const [wide, deep] = [holyRoom(p.style)![0] * 2, holyRoom(p.style)![1]]
        const draw = (q: Ctx): void => (greatOf(p.style) ? eastGreat : holyHouse)(q, p, X, z, !g && isLit(c, p), turn, midOf(s, it))
        if (it.work) return atWork(c, { is: it.work, seed: Math.floor(c.r() * 0xffffffff), X, z: z + deep / 2, turn, wide, deep, ...heightOf(p.style), wall: p.color ?? '#d2ccbe', kind: landOf(p.style) ?? 'stone' }, draw, true)
        if (!g) return draw(c)
        if (!g.fate.shell) return ravaged(c, g, draw, { foot: foot(wide, deep), stone: p.color ?? '#d2ccbe', top: [X, 6, z + deep * 0.6] })
      }
      const own = tower && !isEast(p.style) ? undefined : houseKind(p.style)
      const [fronts, roofs] = own ? houseColours(own) : [s.look.fronts, s.look.roofs]
      const roll = { wall: c.r(), roof: c.r(), turned: c.r() }
      const deep = tower ? 4 : 6
      const home: Home = {
        X,
        z: z + deep / 2,
        wide: w,
        deep,
        high: h,
        turn,
        wall: p.color ?? fronts[Math.floor(roll.wall * fronts.length)],
        roof: p.color2 ?? roofs[Math.floor(roll.roof * roofs.length)],
        lit: !g && isLit(c, p),
        style: g?.fate.shell ? 'ruined' : ((own || isHoly(p) ? undefined : p.style) ?? (tower ? 'cone' : roll.turned < 0.5 ? 'turned' : 'gable')),
        wealth: s.look.wealth,
        kind: own ?? s.look.houses,
        flue: it.smoke && !tower ? (...at) => (it.flue = at) : undefined
      }
      if (it.work) return atWork(c, { is: it.work, seed: Math.floor(c.r() * 0xffffffff), X, z: home.z, turn, wide: w, deep, high: h, wall: home.wall, kind: tower ? 'stone' : home.kind!, along: home.style === 'turned' }, (q) => drawHome(q, { ...home, lit: home.lit && it.work === 'repairs' }))
      if (!g) return drawHome(c, home)
      const where = { foot: foot(w, deep), stone: home.wall, top: [X, g.fate.shell ? h * g.fate.shell[1] * 0.7 : h - (tower ? 1 : 0.6), z + deep / 2] as [number, number, number] }
      if (g.fate.shell) fallen(c, g, (q, look) => drawHome(q, { ...home, broken: { ...look, brick: home.kind === 'brick' && !tower, ...inEast(home.kind) } }), { ...where, ...(g.fate.shell[1] < 0.8 && !tower ? { chimney: [X, z + deep * 0.6, h] } : {}) })
      else ravaged(c, g, (q) => drawHome(q, home), where)
      return
    }
    case 'cliff': {
      const r = rng(Math.floor((z + 7) * 131) ^ (it.side === 'left' ? 17 : 91))
      const rock = p.color ?? '#8a8070'
      if (it.side === 'centre') {
        // A rock face across the view, with a ragged top.
        const half = (CARD_W / 2 / s.cam.F) * z * 1.25 + 4
        rockFace(spun(c, 0, z, turnOf(s, it)), -half - 2, half + 2, z, (x) => 11 + Math.sin(x * 0.31 + z) * 2.6 + Math.sin(x * 0.83) * 1.2, rock, Math.floor(z * 31) + 5)
        return
      }
      // A cliff running away along one side: one rough face from near to far, jutting in and out, with ledges and cracks.
      const sign = it.side === 'left' ? -1 : 1
      const zs: number[] = []
      for (let zz = 1.2; zz < 60; zz *= 1.16 + r() * 0.1) zs.push(zz)
      const rows = 7
      // A net of points over the face, jutting in and out, and the facets between them lit by which way they turn.
      const net = zs.map((zz) => {
        const tall = 12 + r() * 8 + zz * 0.3
        return Array.from({ length: rows + 1 }, (_, i) => {
          const t = i / rows
          const out = (r() - 0.5) * (1.1 + zz * 0.03) + t * t * 1.6
          return { X: sign * (4.2 + zz * 0.32 + out), y: tall * t * (i ? 0.94 + r() * 0.12 : 1), z: zz * (1 + (r() - 0.5) * 0.06) }
        })
      })
      const Xat = (i: number): number => net[i][0].X
      type V = (typeof net)[number][number]
      const facet = (a: V, b: V, d: V): void => {
        const [u, v] = [
          [b.X - a.X, b.y - a.y, b.z - a.z],
          [d.X - a.X, d.y - a.y, d.z - a.z]
        ]
        const nrm = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
        const len = Math.hypot(...nrm) || 1
        const flip = nrm[0] * sign > 0 ? -1 : 1
        // Light from the sun's side, above and behind us.
        const lit = ((nrm[0] * sunSide(c) * 0.55 + nrm[1] * 0.65 - nrm[2] * 0.5) * flip) / len
        const zm = (a.z + b.z + d.z) / 3
        const fill = c.snow && (nrm[1] * flip) / len > 0.42 ? '#e2e6ef' : shade(rock, clamp(0.74 + lit * 0.42, 0.42, 1.12))
        const face = tint(c, fill, zm)
        flat(c, [P(c, a.X, a.y, a.z), P(c, b.X, b.y, b.z), P(c, d.X, d.y, d.z)], face, ` stroke="${mix(face, INK, 0.28)}" stroke-width="0.7" stroke-linejoin="round"`)
      }
      for (let i = zs.length - 2; i >= 0; i--)
        for (let k = 0; k < rows; k++) {
          const [a, b, d, e] = [net[i][k], net[i + 1][k], net[i + 1][k + 1], net[i][k + 1]]
          if (r() < 0.5) {
            facet(a, b, d)
            facet(a, d, e)
          } else {
            facet(a, b, e)
            facet(b, d, e)
          }
        }
      for (const edge of [net.map((n) => n[rows]), net.map((n) => n[0])]) line(c, edge.map((v) => P(c, v.X, v.y, v.z)), 10, { sw: 1.4 })
      // Scree at the foot.
      for (let i = 0; i < zs.length; i += 2) {
        const zz = zs[i]
        const [sx, sy] = P(c, Xat(i) - sign * (0.4 + r() * 1.2), 0, zz)
        const k = K(c, zz)
        scree(c, sx, sy - 0.15 * k, (0.28 + r() * 0.34) * k, (0.2 + r() * 0.2) * k, tint(c, shade(rock, 0.86 + r() * 0.2), zz), zz)
      }
      return
    }
    case 'cave': {
      // A cliff face across the back with a dark mouth in it.
      const zz = z
      const half = (CARD_W / 2 / s.cam.F) * zz * 1.2 + 4
      c = spun(c, 0, zz, turnOf(s, it))
      const cliff = tint(c, p.color ?? '#8a7e6c', zz)
      const r = rng(Math.floor(zz * 97))
      const cx = it.side === 'left' ? -half * 0.35 : it.side === 'right' ? half * 0.35 : 0
      rockFace(c, -half - 2, half + 2, zz, (x) => 7.5 + Math.sin(x * 0.4 + zz) * 1.6 + (Math.abs(x - cx) < 6 ? 2.6 : 0), p.color ?? '#8a7e6c', Math.floor(zz * 97))
      const mw = 3.4
      const mh = 5.2
      const mouth: Pt[] = [P(c, cx - mw, 0, zz)]
      for (let i = 0; i <= 12; i++) {
        const t = Math.PI - (i / 12) * Math.PI
        mouth.push(P(c, cx + Math.cos(t) * mw * (0.9 + r() * 0.15), mh * 0.45 + Math.sin(t) * mh * 0.55, zz))
      }
      mouth.push(P(c, cx + mw, 0, zz))
      poly(c, mouth, '#120c0a', zz, { sw: inkW(c, zz) * 1.6 })
      flat(c, [P(c, cx - mw * 0.7, 0, zz), P(c, cx - mw * 0.4, mh * 0.5, zz), P(c, cx + mw * 0.3, mh * 0.6, zz), P(c, cx + mw * 0.7, 0, zz)], '#000000', ' opacity="0.5"')
      for (let i = 0; i < 5; i++) {
        const [rx, ry] = P(c, cx - mw + r() * mw * 2, 0, zz - 1 - r() * 2)
        const k2 = K(c, zz - 2)
        scree(c, rx, ry - 0.2 * k2, (0.35 + r() * 0.4) * k2, (0.25 + r() * 0.3) * k2, shade(cliff, 0.92), zz)
      }
      return
    }
    case 'water': {
      const body = it.body
      if (s.kind === 'open' && body) {
        if (body.course) drawRiver(c, body.course, body.ph, p.color ?? waterCol(c))
        else drawWater(c, it, body, weather)
        return
      }
      const zz = z
      const half = (CARD_W / 2 / s.cam.F) * (zz + 4)
      const x0 = it.side === 'right' ? 0 : -half
      const x1 = it.side === 'left' ? 0 : half
      flatQuad(c, 0.01, x0, x1, zz - 2, zz + 4, tint(c, p.color ?? waterCol(c), zz), { sw: 1 })
      for (let i = 0; i < 14; i++) {
        const x = x0 + c.r() * (x1 - x0)
        const w = 0.6 + c.r()
        const zw = zz - 2 + c.r() * 6
        line(c, [P(c, x, 0.02, zw), P(c, x + w, 0.02, zw)], zw, { sw: 1, ink: '#d8e8f0' })
      }
      return
    }
    case 'rug': {
      const [w, , d] = SIZE.rug as [number, number, number]
      const long = s.kind === 'room' && it.side === 'centre' && it.depth === 'middle'
      const [x0, x1, z0, z1] = long ? [X - 1.1, X + 1.1, 3, s.deep - 1.5] : [X - w / 2, X + w / 2, z - d / 2, z + d / 2]
      flatQuad(c, 0.01, x0, x1, z0, z1, col('#7d2a1a'), { sw: 1 })
      flatQuad(c, 0.012, x0 + 0.15, x1 - 0.15, z0 + 0.15, z1 - 0.15, 'none', { sw: 1, ink: tint(c, p.color2 ?? '#d8b04a', z) })
      return
    }
    case 'lantern': {
      const lit = isLit(c, p, s.kind === 'room' || c.time !== 'day')
      const glass = lit ? '#ffd98a' : '#8a7a5a'
      const land = landOf(p.style)
      if (s.kind === 'room') {
        // Under a high roof it hangs down into view.
        const top = Math.min(s.ceil - 0.3, c.cam.CH + 1 + ((c.cam.HZ - 60) * z) / c.cam.F)
        // The chain reaches the ceiling above it, which curves up under a vault.
        const arch = (s.ceiling === 'barrel' ? 1.5 : s.ceiling === 'vault' ? 2 : 0) * Math.sqrt(Math.max(0, 1 - (X / s.half) ** 2))
        line(c, [P(c, X, s.ceil + arch, z), P(c, X, top - lampDrop(s) + 0.55, z)], z, { sw: 1 })
        if (land) {
          eastHanging(land, solid(c, X, z, 0, { Y: top - 1.25 }), lit, p.color)
          if (lit) light(c, ...P(c, X, top - 1, z), 3.2 * K(c, z), 0.9)
          return
        }
        // Four panes between iron corners, turned on its chain, under a little roof.
        const S = solid(c, X, z, (it.spin?.[0] ?? 0.3) * Math.PI, { Y: top - lampDrop(s) })
        S.boxNow(-0.15, 0.15, 0, 0.05, -0.15, 0.15, '#2a2422', { thin: 0.5 })
        S.boxNow(-0.12, 0.12, 0.05, 0.45, -0.12, 0.12, glass, { thin: 0.9 })
        S.gable(-0.17, 0.17, -0.17, 0.17, 0.45, 0.16, '#2a2422', { hip: 0.17, rows: 1 })
        S.done()
        if (lit) light(c, ...S.at([0, 0.25, 0]), 3.2 * K(c, z), 0.9)
      } else {
        // A lamp post at the roadside.
        billboard(c, X, 0, z, (m, k) => {
          poly(c, [m(-0.06, 0), m(0.06, 0), m(0.06, 3.1), m(-0.06, 3.1)], tint(c, '#2a2018', z), z, { sw: 1 })
          poly(c, [m(-0.2, 3.1), m(0.2, 3.1), m(0.15, 3.6), m(-0.15, 3.6)], glass, z, { sw: 1.2 })
          poly(c, [m(-0.24, 3.6), m(0.24, 3.6), m(0, 3.8)], tint(c, '#2a2018', z), z, { sw: 1 })
          if (lit) {
            const [x, y] = m(0, 3.35)
            light(c, x, y, 2.4 * k, 0.95)
            const [gx, gy] = m(0, 0)
            light(c, gx, gy, 2 * k, 0.6)
          }
        })
      }
      return
    }
    case 'candle': {
      const lit = isLit(c, p, true)
      const y = it.stand ? 1.35 : 0
      if (it.stand) {
        const iron = { sw: Math.max(1.5, 0.045 * K(c, z)), ink: tint(c, '#2a2422', z) }
        line(c, [P(c, X, 0, z), P(c, X, y, z)], z, iron)
        // On three feet, any way round.
        for (const i of [0, 1, 2]) {
          const t = (it.spin?.[0] ?? 0) * Math.PI + (i * 2 * Math.PI) / 3
          line(c, [P(c, X, 0.16, z), P(c, X + 0.24 * Math.cos(t), 0, z + 0.24 * Math.sin(t))], z, iron)
        }
        line(c, [P(c, X - 0.1, y, z), P(c, X + 0.1, y, z)], z, iron)
      }
      billboard(c, X, y, z, (m, k) => {
        poly(c, [m(-0.035, 0), m(0.035, 0), m(0.035, 0.24), m(-0.035, 0.24)], '#f3e0b0', z, { sw: 0.8 })
        if (lit) {
          const [x, yy] = m(0, 0.3)
          raw(c, `<ellipse cx="${f(x)}" cy="${f(yy)}" rx="${f(Math.max(1.2, 0.03 * k))}" ry="${f(Math.max(2.4, 0.07 * k))}" fill="#ffd27a"/>`)
          light(c, x, yy, 1.4 * k, 0.6)
        }
      })
      return
    }
    case 'crowd':
      return
  }
}

/** One vague, faceless person: a soft rounded shape and a head, no detail. */
function person(c: Ctx, X: number, z: number): string {
  const [x, y] = P(c, X, 0, z)
  const k = K(c, z)
  const h = (1.55 + c.r() * 0.3) * k
  const w = h * (0.26 + c.r() * 0.08)
  const fd = clamp(0.1 + z / 45, 0.1, 0.55)
  const col = mix(CROWD[Math.floor(c.r() * CROWD.length)], c.haze, fd)
  const head = c.r() < 0.6 ? mix('#5a4030', c.haze, fd) : col
  return (
    `<path d="M${f(x - w / 2)},${f(y)} Q${f(x - w * 0.55)},${f(y - h * 0.6)} ${f(x - w * 0.3)},${f(y - h * 0.8)} L${f(x + w * 0.3)},${f(y - h * 0.8)} Q${f(x + w * 0.55)},${f(y - h * 0.6)} ${f(x + w / 2)},${f(y)} Z" fill="${col}"/>` +
    `<ellipse cx="${f(x)}" cy="${f(y - h * 0.88)}" rx="${f(w * 0.24)}" ry="${f(h * 0.1)}" fill="${head}"/>`
  )
}

// ---------------------------------------------------------------- the whole picture

/** The glow of a light that isn't a flame: daylight, and things that shine in the dark. */
const GLOWS: Record<string, string> = { '#e8f0ff': 'pale', '#fff0c8': 'pale', '#8ad8c0': 'cool' }

/** Coloured fires and crystals glow in their own colour. */
const FIRELIGHT = new Set(['#ffd27a', '#ff9a4a'])
const glowName = (col: string): string => GLOWS[col] ?? (FIRELIGHT.has(col) ? 'glow' : `glow${col.slice(1)}`)

export interface CardPicture {
  svg: string
  /** What could not be drawn, in plain words for the GM (empty when all is well). */
  faults: string[]
}

export const cardSvg = (art: CardArt, seedText = 'card'): string => cardPicture(art, seedText).svg

/** What moves in a picture. Everything is in card pixels. */
export interface Motion {
  /** What falls or drifts out of doors. */
  weather: 'rain' | 'snow' | 'fog' | 'wind' | 'ash' | null
  /** How much of it there is (1 is usual), and how far the wind drives it sideways for each pixel it falls. */
  strength: number
  slant: number
  /** Where the ground meets the sky. */
  horizon: number
  /** The colour of the mist. */
  mist: string
  lights: (Light & { flame: boolean })[]
  /** `cover` is a picture of all that stands nearer, cut to `box`: it hides that part of what moves. */
  moves: (Move & { box: [number, number, number, number]; cover: string | null })[]
}

/** The same picture without its rain, fires and smoke, and what to move over it. Null motion: nothing here moves. */
export function movingCard(art: CardArt, seedText = 'card'): { svg: string; motion: Motion | null } {
  try {
    const { svg, motion } = render(art, seedText, true)
    return motion && (motion.weather || motion.moves.length || motion.lights.length) ? { svg, motion } : { svg, motion: null }
  } catch {
    return { svg: cardSvg(art, seedText), motion: null }
  }
}

/** Each thing that moves needs a picture of all that stands before it, so in a town on fire only the greatest flames and smoke move. */
const MOST_MOVES = 22
function whatMoves(c: Ctx): Set<number> {
  const size = (m: Move): number =>
    m.kind === 'blaze' ? m.licks.reduce((n, [, , w, h]) => n + w * h, 0) : m.kind === 'smoke' ? Math.max(...m.puffs.map((p) => p[2])) ** 2 * 0.4 : m.kind === 'flame' ? m.w * m.h * 1.5 : 0
  const all = (c.moves ?? []).map((m, i): [number, number] => [i, c.stills?.[i] === undefined ? Infinity : size(m)])
  return new Set(all.sort((a, b) => b[1] - a[1]).slice(0, MOST_MOVES).map(([i]) => i))
}

/** The room a moving thing needs, in whole pixels inside the card. */
function reach(m: Move): [number, number, number, number] {
  const [x0, y0, x1, y1] =
    m.kind === 'bolt'
      ? [m.x - 170, m.y0 - 60, m.x + 170, m.y1]
      : m.kind === 'blaze'
        ? [Math.min(...m.licks.map(([x, , w]) => x - w)), Math.min(...m.licks.map(([, y, , h]) => y - h * 1.7)), Math.max(...m.licks.map(([x, , w]) => x + w)), Math.max(...m.licks.map(([, y]) => y + 2))]
      : m.kind === 'smoke'
        ? [Math.min(...m.puffs.map((p) => p[0] - p[2])), Math.min(...m.puffs.map((p) => p[1] - p[2])), Math.max(...m.puffs.map((p) => p[0] + p[2])), Math.max(...m.puffs.map((p) => p[1] + p[2]))]
        : [m.x - m.w * 1.2, m.y - m.h * 2.6, m.x + m.w * 1.2, m.y + m.h * 0.15 + (m.kind === 'flame' ? Math.abs(m.tilt ?? 0) * m.w : 0)]
  const [a, b] = [clamp(Math.floor(x0) - 4, 0, CARD_W - 1), clamp(Math.floor(y0) - 4, 0, CARD_H - 1)]
  return [a, b, clamp(Math.ceil(x1) + 4, a + 1, CARD_W) - a, clamp(Math.ceil(y1) + 4, b + 1, CARD_H) - b]
}

/** The picture, and what went wrong with it. One bad part never costs the rest of the picture. */
export function cardPicture(art: CardArt, seedText = 'card'): CardPicture {
  try {
    return render(art, seedText)
  } catch {
    // Fall through: the place without the GM's parts, then a plain sky and ground.
  }
  const { parts: _parts, ...bare } = art
  try {
    return { svg: render(bare, seedText).svg, faults: ['the parts could not be drawn, so the player sees the bare layout: write simpler parts'] }
  } catch {
    // Fall through: open country at that hour.
  }
  try {
    return { svg: render({ layout: 'blank', time: art.time, weather: art.weather }, seedText).svg, faults: ['the place could not be drawn, so the player sees only open country: write the art again'] }
  } catch {
    const half = CARD_H * 0.6
    return {
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CARD_W} ${CARD_H}" width="${CARD_W}" height="${CARD_H}"><rect x="0" y="0" width="${CARD_W}" height="${half}" fill="#9fc2d6"/><rect x="0" y="${half}" width="${CARD_W}" height="${CARD_H - half}" fill="#8d8170"/></svg>`,
      faults: ['the picture could not be drawn at all, so the player sees only a plain sky and ground: write the art again']
    }
  }
}

/** Where the card's crowd, its crowd parts and its herds stand: on free floor and dry land, never in one another. */
export function crowds(art: CardArt, set: Setting, items: Item[], site: Site, r: () => number): { people: [number, number][]; beasts: { X: number; z: number; p: CardPart }[] } {
  const w = worldOf(set, items, site)
  const things = items.filter((i) => standing(i) && !inTheRow(set, i)).map((i) => boxOf(set, i))
  const taken: [number, number][] = []
  /** A free spot, looking a little wider each time; none when the place is full. */
  const step = (pick: (wide: number) => [number, number], radius: number, gap: number): [number, number] | null => {
    for (let i = 0; i < 60; i++) {
      const [X, z] = pick(1 + i * 0.03)
      if (!canStand(w, X, z, things, radius, taken, gap)) continue
      taken.push([X, z])
      return [X, z]
    }
    return null
  }
  const people: [number, number][] = []
  const person = (pick: (wide: number) => [number, number]): void => {
    const at = step(pick, 0.35, 0.45)
    if (at) people.push(at)
  }
  const room = set.kind === 'room'
  const strip = set.view && ([band(set, 'front')[0], band(set, 'back')[1]] as const)
  // Where a landmark has seats, its painter fills those instead.
  const lines = set.view?.queues ?? []
  const n = set.view?.seats ? 0 : { none: 0, thin: room ? 3 : 6, busy: room ? 8 : 18, packed: room ? 14 : 36 }[art.crowd ?? (set.market && set.works !== 'abandoned' ? 'busy' : 'none')] * (set.size ? { tiny: 0.25, small: 0.5, medium: 1, large: 2, huge: 3.5 }[set.size] : 1) * (lines.length ? 1.75 : 1)
  for (let i = 0; i < n; i++) {
    // Three in four wait their turn, each line filling from its head.
    const line = lines.length && i % 4 !== 3 ? lines[(i - Math.floor(i / 4)) % lines.length] : null
    if (line) {
      const [dx, dz] = [line.to[0] - line.from[0], line.to[1] - line.from[1]]
      const at = Math.floor((i - Math.floor(i / 4)) / lines.length) * 0.82 + r() * 0.12
      if (at <= Math.hypot(dx, dz)) {
        const t = at / Math.hypot(dx, dz)
        person((wide) => [line.from[0] + dx * t + (r() - 0.5) * 0.16 * wide, line.from[1] + dz * t + (r() - 0.5) * 0.16 * wide])
        continue
      }
    }
    person(() =>
      strip ? [(r() - 0.5) * 15, strip[0] + r() * (strip[1] - strip[0])] : room ? [(r() - 0.5) * set.half * 1.4, 5.5 + r() * (set.deep - 7)] : set.kind === 'street' ? [(r() - 0.5) * (set.half * 2 - (set.market ? 6 : 2.4)), 7 + r() * (set.deep - 11)] : [(r() - 0.5) * 12, 9 + r() * 14]
    )
  }
  const near = (it: Item, across: number, wide: number): [number, number] => {
    const [z0, z1] = band(set, it.depth)
    return [it.X + (r() - 0.5) * across * wide, z0 + r() * (z1 - z0) * Math.min(1.5, wide)]
  }
  for (const it of items.filter((i) => i.p.part === 'crowd')) for (let i = clamp(it.p.count ?? 8, 2, 30); i > 0; i--) person((wide) => near(it, room ? 3 : 5, wide))
  const beasts: { X: number; z: number; p: CardPart }[] = []
  for (const it of items.filter((i) => i.p.part === 'herd')) {
    const count = clamp(it.p.count ?? 8, 1, 30)
    for (let i = 0; i < count; i++) {
      const at = step((wide) => near(it, room ? 3 : 4 + count * 0.4, wide), 0.8, 1.2)
      if (at) beasts.push({ X: at[0], z: at[1], p: it.p })
    }
  }
  return { people, beasts }
}

/** Shadows lie on the ground, over roads and fields and under all that stands. */
const SHADOWS_KEY = 700

/** How far back a thing is drawn: larger numbers first, so what stands nearer covers them. */
function drawKey(set: Setting, it: Item): number {
  // On top of something: just after it.
  if (it.host && !WALLISH.has(it.p.part)) return drawKey(set, it.host) - 0.02 - (it.z - it.host.z) * 0.002
  switch (it.p.part) {
    case 'water':
      // Open water takes no shadows: it comes after them.
      return it.body ? SHADOWS_KEY - 10 + it.z / 100 : 1000 + it.z
    case 'road':
    case 'rug':
    case 'ditch':
      return 1000 + it.z
    case 'cliff':
      return it.side === 'centre' ? 500 - it.z : 499
    case 'cave':
    case 'wall':
      return 500 - it.z
    case 'building':
      // From its back wall: what stands beside it, nearer than that, is in front.
      return it.z + 6
    case 'steps':
      return it.z + 1.5
    default:
      // From the middle of its ground, about which it turns.
      return it.z + (BUILDS[it.p.part] ? midOf(set, it) : 0)
  }
}

function render(art: CardArt, seedText: string, moving = false): CardPicture & { motion?: Motion } {
  art = oldRoom(art)
  const time = art.time ?? 'day'
  const seed = art.seed ?? hashSeed(seedText)
  const { set, items, site } = placeScene(art, seedText)
  const sky = skyFor(art, set, items, seed)
  // For the land it only matters what falls and whether the sun is out.
  const weather = sky.base
  const id = `${(seed % 100000).toString(36)}${time}${weather}`
  const snowy = weather === 'snow' && set.kind !== 'room' && !set.view?.indoors
  // The sky has its own random numbers, and so has everything below it: only the light changes with the hour.
  const c: Ctx = { cam: set.cam, r: rng(seed ^ 0x5bd1e995), time, haze: mix(sky.low, sky.mid, 0.35), hazeFar: sky.far, sky, out: [], lights: [], id, snow: snowy, ...(moving ? { moves: [], stills: [] } : {}) }
  const draws: Draw[] = []
  const shades: { it: Item; r: () => () => number }[] = []
  const add: Add = (key, run, what = '', shade) => {
    const d: Draw = { key, run, what, ...(shade ? { shade } : {}) }
    draws.push(d)
    return d
  }
  const faults: string[] = []
  const wallCol = art.palette?.wall
  const woodCol = art.palette?.wood ?? '#5a3820'
  const groundCol = art.palette?.ground ?? items.find((i) => i.p.part === 'floor')?.p.color

  // Sky and far land (not for rooms).
  let landFrom = 0
  // A landmark: where its picture ends and the ground at our feet begins.
  let frontFrom = 0
  if (set.view) {
    drawSky(c, sky, items, set)
    landFrom = c.out.length
    const V = paintLandmark(c, set, art.crowd)
    frontFrom = c.out.length
    c.r = rng(seed ^ 0x1f3d5b79)
    paintFront(c, set, V)
  } else if (set.kind !== 'room') {
    drawSky(c, sky, items, set)
    landFrom = c.out.length
    const hills = items.find((i) => i.p.part === 'hills')
    const mountains = items.find((i) => i.p.part === 'mountains') ?? (set.backdrop === 'mountains' ? ({ p: { part: 'mountains' } } as Item) : undefined)
    if (mountains) {
      peaks(c, set.cam.HZ + 10, 150, mix(c.haze, tint(c, mountains.p.color ?? '#6a6a80', 60), 0.6), (seed % 997) + 1)
      peaks(c, set.cam.HZ + 10, 80, mix(c.haze, tint(c, shade(mountains.p.color ?? '#6a6a80', 0.85), 60), 0.75), (seed % 991) + 2)
    }
    ridge(c, set.cam.HZ + 6, hills ? 45 : 22, mix(c.haze, hills?.p.color ?? '#6a7a5a', hills ? 0.45 : 0.3), 0.25, (seed % 983) + 3, !!hills)
  }

  c.r = rng(seed ^ 0x77aa31)
  const patches = patchesOf(set, items)
  const rays = set.view?.indoors ? null : raysOf(c, set, items, sky, art.shadows)
  if (art.shadows === 'none') c.shadows = 'none'
  else if (rays) c.shadows = 'long'
  const gaps = items.filter((i) => i.own >= 0 && i.p.part === 'tree' && i.z > 15).map((i): [number, number] => [P(c, i.X - 3, 0, i.z)[0], P(c, i.X + 3, 0, i.z)[0]])
  if (set.kind === 'open' && !set.view) {
    const grass = scorched(set.damage, groundCol ?? (weather === 'snow' ? '#e6e8ec' : (set.ground ?? '#7d8a4e')))
    flat(
      c,
      [
        [-10, set.cam.HZ + 2],
        [CARD_W + 10, set.cam.HZ + 2],
        [CARD_W + 10, CARD_H + 5],
        [-10, CARD_H + 5]
      ],
      mix(grass, c.haze, 0.35)
    )
    const wood = c.out.length
    const road = items.find((i) => i.p.part === 'road' && i.way)
    const open = (z: number): [number, number][] => (road ? [...gaps, ...openings(c, road.way!, z)] : gaps)
    const seaside = items.some((i) => i.p.part === 'water' && i.p.style === 'sea')
    if (set.backdrop === 'forest') {
      if (road) farRoad(c, road, 45, 400, grass)
      treeline(c, 45, 9, 14, 'mixed', seed + 4, open(45))
      if (road) farRoad(c, road, 30, 47, grass)
      raw(c, `<rect x="0" y="${f(set.cam.HZ - 30)}" width="${CARD_W}" height="60" fill="url(#mist${id})"/>`)
      treeline(c, 30, 10, 15, 'pine', seed + 5, open(30))
      burntWood(c, set, wood)
    } else if (road?.way!.swells.length) farHills(c, road, grass, { seed: seed + 6, bare: set.backdrop === 'mountains', pines: false, gaps })
    else {
      if (road) farRoad(c, road, 50, 400, grass)
      if (set.backdrop === 'hills' && !seaside) treeline(c, 50, 7, 11, 'mixed', seed + 6, open(50))
      if (road) farRoad(c, road, NEAR_TO - 2, 52, grass)
    }
    // Ground in front, darker toward us, with tufts.
    flat(c, [P(c, -80, 0, 26), P(c, 80, 0, 26), [CARD_W + 10, CARD_H + 5], [-10, CARD_H + 5]], grass, ``)
    if (road) softEdge(c, grass, road.way!.swells.length ? 0.12 : 0.35, set.backdrop === 'forest' ? 28 : NEAR_TO)
    raw(c, `<rect x="0" y="${f(P(c, 0, 0, 26)[1])}" width="${CARD_W}" height="${f(CARD_H)}" fill="url(#near${id})"/>`)
    richGround(c, grass, weather, (X, z) => !!patchAt(patches, X, z), () => drawPatches(c, set, patches, seed))
    litter(c, set, grass)
  } else if (patches.length) add(1500, () => drawPatches(c, set, patches, seed), 'ground')

  if (set.deck) drawDeck(c, set, items, weather, woodCol, add)
  else if (set.kind === 'street') drawStreet(c, set, items, weather, add, wallCol, groundCol)
  if (set.kind === 'room') {
    drawRoom(c, set, items, wallCol, woodCol, groundCol)
    if (set.wallStyle !== 'rock') roomAir(c, set)
    if (set.open && !set.bay && set.wallStyle !== 'rock') add(-1, () => cutaway(c, set, wallCol ?? '#8a7e6c'))
  }

  // A knoll and a fort, in slices and pieces, so they sort in with everything else.
  const sunItem = items.find((i) => i.p.part === 'sun')
  const sunRight = sunItem ? sunItem.side !== 'left' : c.time !== 'dawn'
  const grassCol = groundCol ?? (weather === 'snow' ? '#e6e8ec' : (set.ground ?? '#7d8a4e'))
  if (site.knoll) {
    const k = site.knoll
    for (const d of knollSlices(c, k, k.col ?? grassCol)) add(d.key, d.run)
    add(k.z - k.rz * 0.6 - 0.05, () => knollOutline(c, k))
  }
  if (site.fort) {
    const k = site.knoll
    const ground = k && site.fort.e > 0 ? (X: number, z: number) => knollHeight(k, X, z) : undefined
    for (const d of fortDraws(c, { ...site.fort, sunRight, snow: weather === 'snow', roofCols: ROOFS, ground })) add(d.key, d.run)
  }

  // A bridge is long: what it hides is drawn before it, and what stands before it after, however far off its middle is.
  const span = items.find((i) => i.p.part === 'bridge')
  const by = (X: number, z: number, key: number): number => {
    const side = span ? pastBridge(span, X, z) : 0
    if (!side || !span) return key
    return side > 0 ? Math.max(key, span.z + 0.3 + key * 0.001) : Math.min(key, span.z - 0.3 + key * 0.001)
  }
  const keys = new Map<Item, number>()
  const lane = set.kind === 'open' ? roadLine(set, items, site) : null
  // What is planted in long rows leaves out the ground that is taken: by things, water, a road or a hill.
  const ground = worldOf(set, items, site)
  const taken = items.filter((i) => standing(i) && !i.long && !i.planted && i.p.part !== 'fence').map((i) => boxOf(set, i))
  // What is low is not to be hidden behind the rows before it either.
  const low = taken.filter((b) => b.h < 2.1 && b.z0 < 14)
  const hides = (X: number, z: number): boolean => [0.9, 1.8, 2.7].some((d) => low.some((b) => b.z0 > z && Math.abs(z + d - b.z0) < 0.6 && (X * (z + d)) / z > b.x0 - 0.35 && (X * (z + d)) / z < b.x1 + 0.35))
  const room = (X: number, z: number): boolean => canStand(ground, X, z, taken, 0.45) && !hides(X, z) && !(lane && onLane(lane, { x0: X, x1: X, z0: z, z1: z }, 0.3)) && knollHeight(site.knoll, X, z) < 0.05
  /** Lines of fire that run through a field. */
  const burningField = (it: Item): void => {
    if (it.harm !== 'burning') return
    const luck = rng(seed ^ hashSeed(`${drawName(it)} fire`))
    const [z0, z1] = band(set, it.depth)
    for (let i = 0; i < 3; i++) {
      const z = z0 + ((i + 0.3 + luck() * 0.4) / 3) * (z1 - z0)
      const half = (CARD_W / 2 / set.cam.F) * z
      const X = (it.side === 'left' ? -0.6 : it.side === 'right' ? 0.6 : (luck() - 0.5) * 0.6) * half + (luck() - 0.5) * half * 0.2
      add(by(X, z, z) - 0.04, () => {
        groundFire(c, X, z, half * (0.35 + luck() * 0.25), 1.5, { glow: 0.9 })
        if (i % 2) smoke(c, X, 1.6, z, smokeOf('burning', 1.1, c.r))
      }, `${drawName(it)} on fire`)
    }
  }
  // Everything standing, far to near.
  for (const it of items) {
    if (it.fort || it.on !== 'none' || SKYISH.has(it.p.part) || ['hills', 'mountains', 'floor', 'smoke', 'crowd', 'herd'].includes(it.p.part)) continue
    if (inTheRow(set, it) || (WALLISH.has(it.p.part) && !it.stand)) continue
    if (it.p.part === 'road' && site.knoll) {
      roadUp(c, it, site, add, span)
      continue
    }
    if (it.p.part === 'road' && set.kind === 'open') {
      const forest = set.backdrop === 'forest'
      add(drawKey(set, it), () => drawNearRoad(c, it, forest, scorched(set.damage, grassCol)), drawName(it))
      if (patches.length) add(drawKey(set, it) - 0.01, () => onTheRoad(c, set, patches, nearShapes(c, it.way!, forest), seed), 'ground on the road')
      continue
    }
    if (it.p.part === 'ground') continue
    if (it.spots) {
      for (const [n, [X, z]] of it.spots.entries()) {
        add(by(X, z, z), () => charred(c, it.harm, () => plant(c, it.p, X, z)), drawName(it))
        if (it.harm === 'burning' && n % 3 === 0) add(by(X, z, z) - 0.05, () => groundFire(c, X, z, 1.2, 0.8, { glow: 0.7 }), `${drawName(it)} on fire`)
      }
      continue
    }
    if (it.p.part === 'fence') {
      // In lengths, each as far off as it is; with a gap where a road goes through.
      const [a, b] = fenceLine(set, it)
      const long = Math.hypot(b[0] - a[0], b[1] - a[1])
      const n = a[1] === b[1] && !lane ? 1 : Math.max(1, Math.round(long / 2))
      const at = (i: number): [number, number] => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]
      const open = (i: number): boolean => {
        if (!lane || i < 0 || i >= n) return i < 0 || i >= n
        const [[x0, z0], [x1, z1]] = [at(i), at(i + 1)]
        // Along the road it stands; only where the road goes through is it open.
        return onLane(lane, { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) }, lane.course || lane.ways ? 0.2 : 0.9)
      }
      // Lengths of a broken fence are down.
      const luck = rng(seed ^ hashSeed(`${drawName(it)} down`))
      const down = Array.from({ length: n }, () => !!it.harm && it.harm !== 'burning' && luck() < (it.harm === 'destroyed' ? 0.6 : 0.3))
      const none = (i: number): boolean => open(i) || down[i]
      for (let i = 0; i < n; i++) {
        if (none(i)) continue
        const [p, q] = [at(i), at(i + 1)]
        const z = (p[1] + q[1]) / 2
        add(by((p[0] + q[0]) / 2, z, z), () => raised(c, it.e ?? 0, () => charred(c, it.harm, () => fenceBit(c, it.p.style ?? 'rail', p, q, it.p.color, none(i - 1), none(i + 1)))), drawName(it))
        if (it.harm === 'burning' && !/stone|wall/.test(it.p.style ?? '')) add(by((p[0] + q[0]) / 2, z, z) - 0.05, () => raised(c, it.e ?? 0, () => groundFire(c, (p[0] + q[0]) / 2, z, Math.min(1.8, long / n), 1.1, { Y: 0.3, glow: 0.7 })), `${drawName(it)} on fire`)
      }
      continue
    }
    if (it.long) {
      for (const d of longRows(c, it, set, room, art.palette?.ground)) add(d.key, d.run, drawName(it))
      burningField(it)
      continue
    }
    if (it.p.part === 'crops') {
      for (const d of fieldDraws(c, it, set, art.palette?.ground)) add(d.key, () => raised(c, it.e ?? 0, d.run), drawName(it))
      burningField(it)
      continue
    }
    const key = boxed(it.p.part) && !it.host ? by(it.X, it.z + midOf(set, it), drawKey(set, it)) : drawKey(set, it)
    keys.set(it, key)
    const hurt = goneOut(it)
    const stand = (): void => drawStanding(c, hurt, set, weather)
    const whole = add(key, () => raised(c, it.e ?? 0, () => (it.harm ? drawHarmed(c, set, hurt, stand) : stand())), drawName(it), throwsShadow(set, it) && !isLow(it) ? it : undefined)
    if (it.harm === 'burning') add(key - 0.07, () => raised(c, it.e ?? 0, () => flamesOn(c, set, it)), `${drawName(it)} on fire`)
    // Its load comes just after it, and its near side after that.
    const near = NEARS[it.p.part]
    if (near && !it.fall)
      add(key - (it.p.part === 'bridge' ? 0.15 : 0.05), () => raised(c, it.e ?? 0, () => {
        const draw = (): void => {
          const S = builtAt(c, hurt, set)
          near(S, hurt, set, it.p.style ?? '')
          S.done()
        }
        if (it.harm) drawHarmed(c, set, hurt, draw, true)
        else draw()
      }), drawName(it)).half = whole
  }
  // Smoke rises from the kiln, fire, chimney or tower nearest it (kilns smoke anyway), or from its own spot.
  const smokers = items.filter((i) => !i.fort && ['kiln', 'campfire', 'building', 'tower'].includes(i.p.part) && (set.kind !== 'room' || i.p.part === 'campfire'))
  const used = new Set<Item>()
  for (const sm of items.filter((i) => i.p.part === 'smoke')) {
    const host = smokers
      .filter((h) => !used.has(h))
      .sort((a, b) => (a.side === sm.side ? 0 : 50) + Math.abs(a.X) - ((b.side === sm.side ? 0 : 50) + Math.abs(b.X)))[0]
    if (host) {
      used.add(host)
      host.smoke = sm.p
    } else if (set.kind !== 'room') {
      // In open land it rises far off, from somewhere behind the hills.
      const [z0, z1] = band(set, sm.depth)
      const z = set.kind === 'open' ? 58 : (z0 + z1) / 2
      const X = { left: -0.55, centre: 0, right: 0.55 }[sm.side] * (CARD_W / 2 / set.cam.F) * z
      add(z, () => smoke(c, X, 0, z, { col: sm.p.color, size: set.kind === 'open' ? 4 : 1.4 }))
    }
  }
  for (const h of smokers) {
    const sp = h.smoke
    if (!sp && !(h.p.part === 'kiln' && h.p.lit !== false && !h.work)) continue
    const top = h.p.part === 'kiln' ? 3.8 : h.p.part === 'campfire' ? 1 : h.p.part === 'tower' ? 16 : 8.5
    const X = h.p.part === 'building' ? h.X + 1.6 : h.X
    add(h.z - 0.02, () => raised(c, h.e ?? 0, () => smoke(c, ...(h.flue ?? ([X, top, h.z] as const)), { col: sp?.color ?? (h.p.part === 'kiln' ? '#ece8e0' : '#cfcac2'), size: h.p.part === 'kiln' ? 1.15 : h.p.part === 'campfire' ? 0.6 : 0.8 })))
  }
  // Wall things in the open sit on the front of their house.
  for (const it of items) {
    const h = it.host
    if (it.fort || !h || !WALLISH.has(it.p.part)) continue
    const front: Item = { ...it, on: 'back', span: [h.X + it.span[0], h.X + it.span[1]] }
    // On the front as that is turned; from behind there is nothing of it to see.
    const [, , near, far] = footOf(set, h)
    const turn = turnOf(set, h)
    const [cs, sn] = [Math.cos(turn), Math.sin(turn)]
    const mid: [number, number] = [h.X + ((far - near) / 2) * sn, h.z + midOf(set, h) - ((far - near) / 2) * cs]
    if (mid[0] * sn - mid[1] * cs > 0) continue
    add((keys.get(h) ?? drawKey(set, h)) - 0.01, () => {
      const on = onto(c, [mid[0] - 5 * cs, mid[1] - 5 * sn], [mid[0] + 5 * cs, mid[1] + 5 * sn], h.X - 5)
      raised(on, h.e ?? 0, () => wallThing(on, front, { ...set, deep: on.on.z0 - 0.02, kind: 'street' }))
    })
  }
  // Crowds, and herds: soft, faceless shapes, on open ground.
  const { people, beasts } = crowds(art, set, items, site, c.r)
  for (const [X, z] of people) add(by(X, z, z + 0.05), () => raw(c, `<g filter="url(#soft${id})">${person(c, X, z)}</g>`))
  for (const { X, z, p } of beasts) {
    // Heads down every which way, seldom quite end-on.
    const turn = (c.r() < 0.5 ? 0 : Math.PI) + (c.r() - 0.5) * 2
    add(by(X, z, z + 0.05), () => {
      const S = solid(c, X, z, turn)
      under(c, X, z, turn, [-0.7, 0.7, -0.3, 0.3])
      grazer(S, p.style ?? 'sheep', p.color)
      S.done()
    })
  }

  // Light: darken everything except round each light, then a warm glow.
  const roomDark = { dawn: 0.34, day: 0.24, dusk: 0.5, night: 0.62 }[time]
  const roofed = set.kind === 'room' || !!set.view?.indoors
  const dark = set.view?.indoors ? { dawn: 0.14, day: 0.05, dusk: 0.24, night: 0.34 }[time] : set.kind === 'room' ? Math.min(0.78, roomDark * (set.roof && (time === 'day' || time === 'dawn') ? 0.6 : 1) + (set.look.wealth === 'poor' ? 0.06 : 0) + (set.gloom ?? 0)) : sky.dark
  const darkCol = roofed ? '#140a06' : sky.darkCol
  const glow = (l: Light, o: number): string =>
    l.s >= 0.5 && (dark > 0.05 || l.r > 60) ? `<circle cx="${f(l.x)}" cy="${f(l.y)}" r="${f(l.r * 0.7)}" fill="url(#${glowName(l.color)}${id})" opacity="${(o * l.s).toFixed(2)}" style="mix-blend-mode:screen"/>` : ''
  // Each light's glow goes in right after the thing that gives it, so what stands nearer covers it; a little spills over all.
  let glowed = 0
  const glowHere = (): void => {
    for (; glowed < c.lights.length; glowed++) raw(c, glow(c.lights[glowed], 0.36))
  }
  // Fog lies in the distance: what stands near is in front of it.
  if (weather === 'fog' && set.kind !== 'room' && !set.view)
    for (const [z, y, h, o] of [[22, -95, 190, 0.95], [11, -60, 170, 0.6]] as const) add(z, () => raw(c, `<rect x="0" y="${f(set.cam.HZ + y)}" width="${CARD_W}" height="${h}" fill="url(#mist${id})" opacity="${o}"/>`), 'fog')
  // Daylight through the windows lies on the floor.
  if (set.kind === 'room' && (time === 'day' || time === 'dawn') && set.wallStyle !== 'rock') {
    const sunlit = weather === 'clear' || weather === 'snow'
    const col = !sunlit ? '#b8c4d0' : time === 'dawn' ? '#ffd0a0' : '#fff0c8'
    for (const it of items.filter((i) => i.p.part === 'window' && i.p.lit !== true)) {
      const [a, b] = it.span
      if (it.on === 'back') shaftBack(c, (a + b) / 2 - 0.5, (a + b) / 2 + 0.5, 1.4, Math.min(set.ceil - 0.5, 3), set.deep, col)
      else if (it.on !== 'none') shaft(c, it.on === 'left' ? -1 : 1, set.half, a, b, 1.4, 3, col)
    }
  }
  glowHere()

  // The shadows things throw lie on the ground under everything, dark once where they cross.
  if (rays)
    add(SHADOWS_KEY, () => {
      const dark = c.time === 'day' ? '#141c10' : '#120e2c'
      const at = c.r
      const of = shades.flatMap(({ it, r }) => {
        c.r = r()
        const form = it.p.part === 'tree' ? drawTree({ ...c, out: [], r: c.r }, it, weather) : null
        return shadowOf(c, set, it, rays, form)
      })
      const folk = [...people, ...beasts.map((b): [number, number] => [b.X, b.z])].flatMap(([X, z]) => shadowOf(c, set, { p: { part: 'signpost' }, own: 0, side: 'centre', depth: 'middle', X, z, on: 'none', span: [0, 0], scale: 0.7 }, rays, null))
      c.r = at
      if (of.length + folk.length) raw(c, `<g fill="${dark}" opacity="${f(rays.o)}" filter="url(#soft${id})">${[...of, ...folk].map((d) => `<path d="${d}"/>`).join('')}</g>`)
    }, 'shadows')

  const seen = new Map<string, number>()
  for (const d of draws) {
    // Its own random numbers, named after what it is: adding or moving one thing never redraws the others.
    const n = seen.get(d.what) ?? 0
    if (!d.half) seen.set(d.what, n + 1)
    const run = d.run
    const own = d.half?.own ?? ((): (() => number) => rng(seed ^ hashSeed(`${d.what}#${n}`)))
    d.own = own
    if (d.shade) shades.push({ it: d.shade, r: own })
    d.run = () => {
      c.r = own()
      run()
    }
  }
  draws.sort((a, b) => b.key - a.key)
  // For a moving picture: each thing by itself, far to near, and how many of them lie behind each thing that moves.
  const layers: string[] = []
  const land = moving ? c.out.slice(landFrom).join('') : ''
  const behind: number[] = (c.moves ?? []).map(() => 0)
  for (const d of draws) {
    const [outs, lights, moved] = [c.out.length, c.lights.length, c.moves?.length ?? 0]
    try {
      d.run()
      if (c.out.slice(outs).some((x) => x.includes('NaN'))) throw new Error('not a number')
    } catch {
      c.out.length = outs
      c.lights.length = lights
      if (c.moves) c.moves.length = moved
      faults.push(`${d.what || 'something in the background'} could not be drawn and is missing from the picture`)
    }
    if (moving) {
      layers.push(c.out.slice(outs).join(''))
      for (let i = moved; i < c.moves!.length; i++) behind.push(layers.length)
    }
    glowHere()
  }

  const awake = whatMoves(c)
  if (moving)
    for (const list of [c.out, layers]) for (const [i, x] of list.entries()) if (x.includes('<!--moves')) list[i] = x.replace(/<!--moves (\d+)-->/g, (_, n: string) => (awake.has(+n) ? '' : c.stills![+n]))

  const holes = c.lights.map((l) => `<circle cx="${f(l.x)}" cy="${f(l.y)}" r="${f(l.r)}" fill="url(#hole${id})" opacity="${f(l.s)}"/>`).join('')
  // The night lies lighter on the sky than on the land, so that the stars and the moon stay bright.
  const upper = set.kind !== 'room' && time === 'night' ? `<rect x="0" y="0" width="${CARD_W}" height="${f(set.cam.HZ)}" fill="url(#upper${id})"/>` : ''
  const glows = c.lights.map((l) => glow(l, 0.2)).join('')
  c.r = rng(seed ^ 0x1b873593)
  const weatherFx: string[] = []
  if (roofed) {
    // Indoors the weather stays outside.
  } else if (weather === 'rain') {
    const { n, slant } = RAIN[sky.weather]!
    for (let i = 0; i < 520 * n; i++) {
      const x = c.r() * (CARD_W + 100) - 60
      const y = c.r() * CARD_H
      const l = 10 + c.r() * 16
      weatherFx.push(`<path d="M${f(x)},${f(y)} l${f(l * slant)},${f(l)}" stroke="#c8d2e0" stroke-width="1" opacity="${f(0.15 + c.r() * 0.3)}"/>`)
    }
  } else if (weather === 'snow') {
    for (let i = 0; i < 380; i++) weatherFx.push(`<circle cx="${f(c.r() * CARD_W)}" cy="${f(c.r() * CARD_H)}" r="${f(0.7 + c.r() * 1.8)}" fill="#fff" opacity="${f(0.45 + c.r() * 0.45)}"/>`)
  }
  const defs =
    `<defs>` +
    `<radialGradient id="halo${id}"><stop offset="0" stop-color="${sky.sun}" stop-opacity="0.8"/><stop offset="0.3" stop-color="${sky.sun}" stop-opacity="0.36"/><stop offset="0.65" stop-color="${sky.sun}" stop-opacity="0.1"/><stop offset="1" stop-color="${sky.sun}" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="mist${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky.low}" stop-opacity="0"/><stop offset="0.5" stop-color="${sky.low}" stop-opacity="0.55"/><stop offset="1" stop-color="${sky.low}" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="near${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.25"/></linearGradient>` +
    `<radialGradient id="hole${id}"><stop offset="0" stop-color="#000"/><stop offset="0.35" stop-color="#000" stop-opacity="0.8"/><stop offset="0.7" stop-color="#000" stop-opacity="0.28"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="down${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0c04" stop-opacity="0.75"/><stop offset="1" stop-color="#1a0c04" stop-opacity="0"/></linearGradient>` +
    (['singed', 'black', 'faded', 'aged'] as Char[]).filter((k) => c.out.some((x) => x.includes(`url(#${k}${id})`))).map((k) => charFilter(id, k)).join('') +
    `<filter id="blur1${id}"><feGaussianBlur stdDeviation="1.4"/></filter><filter id="blur6${id}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6"/></filter>` +
    `<filter id="wetb${id}" x="-60%" y="-20%" width="220%" height="140%"><feGaussianBlur stdDeviation="7 10"/></filter>` +
    `<linearGradient id="sun${id}" x1="${sunSide(c) > 0 ? 1 : 0}" y1="0" x2="${sunSide(c) > 0 ? 0 : 1}" y2="0.6"><stop offset="0" stop-color="${time === 'dusk' ? '#ff9a50' : '#ffe9a8'}" stop-opacity="0.38"/><stop offset="0.6" stop-color="#ffe9a8" stop-opacity="0"/><stop offset="1" stop-color="#203060" stop-opacity="0.16"/></linearGradient>` +
    // Uneven colour, like paint laid on with a broad brush.
    `<filter id="brush${id}"><feTurbulence type="fractalNoise" baseFrequency="0.018 0.026" numOctaves="4" seed="9"/><feColorMatrix values="0 0 0 0 0.12  0 0 0 0 0.07  0 0 0 0 0.03  1.6 0 0 0 -0.62"/></filter>` +
    `<radialGradient id="glow${id}"><stop offset="0" stop-color="#ffcf6a" stop-opacity="0.85"/><stop offset="1" stop-color="#ff9a3a" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="under${id}"><stop offset="0" stop-color="#0c0a10" stop-opacity="0.8"/><stop offset="0.5" stop-color="#0c0a10" stop-opacity="0.5"/><stop offset="1" stop-color="#0c0a10" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="pale${id}"><stop offset="0" stop-color="#fff4dc" stop-opacity="0.6"/><stop offset="1" stop-color="#ffeec8" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="cool${id}"><stop offset="0" stop-color="#8ad8c0" stop-opacity="0.8"/><stop offset="1" stop-color="#4a9a8a" stop-opacity="0"/></radialGradient>` +
    [...new Set(c.lights.map((l) => l.color))]
      .filter((col) => !GLOWS[col] && !FIRELIGHT.has(col))
      .map((col) => `<radialGradient id="${glowName(col)}${id}"><stop offset="0" stop-color="${mix(col, '#ffffff', 0.25)}" stop-opacity="0.8"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>`)
      .join('') +
    `<mask id="lit${id}"><rect x="0" y="0" width="${CARD_W}" height="${CARD_H}" fill="#fff"/>${holes}${upper}</mask>` +
    `<linearGradient id="upper${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0.4" stop-color="#000" stop-opacity="${set.kind === 'street' ? 0.2 : 0.42}"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>` +
    `<filter id="soft${id}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="0.9"/></filter>` +
    (set.damage === 'burning' ? burntDefs(id) : '') +
    `<radialGradient id="vig${id}" cx="0.5" cy="0.5" r="0.75"><stop offset="0.6" stop-color="#1a0e06" stop-opacity="0"/><stop offset="1" stop-color="#1a0e06" stop-opacity="0.5"/></radialGradient>` +
    `<filter id="paper${id}"><feTurbulence baseFrequency="0.8" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 0.45  0 0 0 0 0.35  0 0 0 0 0.25  0 0 0 0.08 0"/></filter></defs>`
  const over = (rest: string): string => `<rect x="0" y="0" width="${CARD_W}" height="${CARD_H}" ${rest}/>`
  // The sky darkens as everywhere; a city has the hour in its own colours, so its lights stay bright; the ground before it darkens by itself.
  const cityLayers = (): string => {
    const [skies, city, front] = [c.out.slice(0, landFrom), c.out.slice(landFrom, frontFrom), c.out.slice(frontFrom)].map((l) => l.join(''))
    if (!(dark > 0)) return skies + city + front
    const own = front.replace(/<(linearGradient|radialGradient|clipPath|filter|mask)\b.*?<\/\1>/g, '')
    return (
      `${skies}${over(`fill="${darkCol}" opacity="${f(dark)}" mask="url(#lit${id})"`)}${city}${front}` +
      `<filter id="hour${id}" x="0" y="0" width="100%" height="100%"><feFlood flood-color="${darkCol}" flood-opacity="${f(dark)}"/><feComposite in2="SourceAlpha" operator="in"/></filter><g mask="url(#lit${id})"><g filter="url(#hour${id})">${own}</g></g>`
    )
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CARD_W} ${CARD_H}" width="${CARD_W}" height="${CARD_H}">${defs}` +
    (set.view ? cityLayers() : c.out.join('') + (dark > 0 ? over(`fill="${darkCol}" opacity="${f(dark)}" mask="url(#lit${id})"`) : '')) +
    glows +
    (weather === 'rain' && set.kind === 'street' && !set.deck ? `<g filter="url(#wetb${id})" style="mix-blend-mode:screen">${wet(c, set.cam.HZ)}</g>` : '') +
    (moving ? '' : weatherFx.join('')) +
    (!roofed && (weather === 'clear' || weather === 'snow') && sky.air !== 'smoky' && time !== 'night' ? over(`fill="url(#sun${id})" style="mix-blend-mode:soft-light"`) : '') +
    over(`filter="url(#brush${id})" opacity="${0.16}"`) +
    over(`fill="url(#vig${id})"`) +
    over(`filter="url(#paper${id})"`) +
    `<rect x="3" y="3" width="${CARD_W - 6}" height="${CARD_H - 6}" fill="none" stroke="${INK}" stroke-width="5"/></svg>`
  if (!moving) return { svg, faults }
  const outside = !roofed
  const motion: Motion = {
    weather: !outside ? null : weather === 'rain' || weather === 'snow' || weather === 'fog' ? weather : sky.weather === 'wind' ? 'wind' : sky.air === 'smoky' ? 'ash' : null,
    strength: RAIN[sky.weather]?.n ?? 1,
    slant: RAIN[sky.weather]?.slant ?? 0.2,
    horizon: set.cam.HZ,
    mist: sky.low,
    // Daylight stands still; so does a light too small or too pale to see.
    lights: c.lights
      .filter((l) => l.s >= 0.45 && dark > 0.05 && !['#e8f0ff', '#fff0c8'].includes(l.color))
      .map((l) => ({ ...l, flame: l.s >= 0.6 })),
    moves: (c.moves ?? []).flatMap((m, i) => {
      if (!awake.has(i)) return []
      const box = reach(m)
      // Lightning is behind the far land too.
      const near = (m.kind === 'bolt' ? land : '') + layers.slice(behind[i]).join('')
      // Smoke is as dark as the hour.
      return { ...m, ...(m.kind === 'smoke' ? { col: mix(m.col, darkCol, dark * 0.9) } : {}), box, cover: near ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" width="${box[2]}" height="${box[3]}">${defs}${near}</svg>` : null }
    })
  }
  return { svg, faults, motion }
}

/** Open water: a winding river with banks and reeds, a lake to its far shore, the sea to the horizon, marsh pools. */
function drawWater(c: Ctx, it: Item, b: Body, weather: string): void {
  const col = it.p.color ?? waterCol(c)
  const { sky } = c
  const wide = (z: number): number => (CARD_W / 2 / c.cam.F) * z * 1.3 + 4
  const edge = (z: number, amp: number, f2: number): Pt[] => {
    const pts: Pt[] = []
    const w = wide(b.kind === 'sea' ? z : Math.min(z, 60))
    for (let X = -w; X <= w + 0.01; X += w / 24) pts.push(P(c, X, 0.02, Math.max(2, z + (amp ? Math.sin(X * f2 + b.ph) * amp : 0))))
    return pts
  }
  const reeds = (pts: Pt[], z: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      const [x, y] = pts[Math.floor(c.r() * pts.length)]
      const l = (0.6 + c.r() * 0.7) * K(c, z)
      const dx = (c.r() - 0.5) * l * 0.6
      raw(c, `<path d="M${f(x + dx)},${f(y + 1)} q${f(-l * 0.1)},${f(-l * 0.5)} ${f(-l * 0.18)},${f(-l)} M${f(x + dx)},${f(y + 1)} q${f(l * 0.05)},${f(-l * 0.6)} ${f(l * 0.2)},${f(-l * 0.9)}" stroke="${tint(c, '#4a5a2a', z)}" stroke-width="${f(Math.max(0.8, 0.05 * K(c, z)))}" fill="none"/>`)
    }
  }
  if (b.kind === 'marsh' || b.kind === 'pond') {
    for (const [i, { X, z, r: rx }] of (b.pools ?? [{ X: it.X, z: it.z, r: 4 }]).entries()) {
      const rz = rx * 0.45
      const pts: Pt[] = []
      for (let t = 0; t < Math.PI * 2; t += Math.PI / 12) pts.push(P(c, X + Math.cos(t) * rx * (1 + 0.12 * Math.sin(t * 3 + i)), 0.02, z + Math.sin(t) * rz))
      poly(c, pts, tint(c, col, z), z, { sw: inkW(c, z) * 0.7 })
      raw(c, `<path d="M${f(pts[3][0])},${f(pts[3][1])} L${f(pts[9][0])},${f(pts[9][1])}" stroke="${mix(sky.low, '#ffffff', 0.4)}" stroke-width="1" opacity="0.4"/>`)
      reeds(pts, z, 10)
    }
    return
  }
  const near = edge(b.z0, b.kind === 'sea' ? 0.4 : 1.1, 0.09)
  const far = b.kind === 'sea' ? edge(b.z1, 0, 0) : edge(b.z1, 1.4, 0.06)
  const zm = Math.min(b.z1, 30)
  // Water, lighter toward the far side where it takes the sky.
  flat(c, [...near, ...far.slice().reverse()], tint(c, col, (b.z0 + zm) / 2))
  flat(c, [...edge(b.z0 + (Math.min(b.z1, 60) - b.z0) * 0.5, 0.8, 0.07), ...far.slice().reverse()], mix(sky.low, '#ffffff', 0.15), ` opacity="0.25"`)
  if (b.kind !== 'river') glints(c, Math.min(...far.map((q) => q[1])) + 3, Math.min(...near.map((q) => q[1])) - 4)
  // Ripples.
  for (let i = 0; i < 26; i++) {
    const z = b.z0 + 0.6 + c.r() * (Math.min(b.z1, 40) - b.z0 - 1)
    const X = (c.r() - 0.5) * wide(z) * 1.4
    const w = (0.8 + c.r() * 1.6) * Math.min(3, z / 8)
    line(c, [P(c, X, 0.03, z), P(c, X + w, 0.03, z)], z, { sw: Math.max(0.6, inkW(c, z) * 0.5), ink: mix(sky.low, '#ffffff', 0.5) })
  }
  if (b.kind === 'sea') {
    surf(c, near, b.z0)
    line(c, [P(c, -400, 0, 900), P(c, 400, 0, 900)], 60, { sw: 0.8, ink: mix(INK, sky.low, 0.6) })
    return
  }
  // Banks: the far bank a dark line of earth, the near bank inked, reeds along both.
  line(c, far, b.z1, { sw: inkW(c, b.z1) * 0.9, ink: tint(c, '#3a3020', b.z1) })
  line(c, near, b.z0, { sw: inkW(c, b.z0) * 1.1 })
  reeds(near, b.z0, 22)
  reeds(far, b.z1, 16)
}

/** Beaten earth, or trodden snow. */

/** A road climbing the knoll to the gate (or to the top), drawn in pieces so the slope hides it properly. */
function roadUp(c: Ctx, it: Item, site: Site, add: Add, over?: Item): void {
  const k = site.knoll as Knoll
  const f = site.fort
  const startX = it.side === 'left' ? -3 : it.side === 'right' ? 3 : 0.4
  let endX = k.X
  let endZ = k.z - k.rz * 0.4
  if (f && f.ring) {
    const v = -f.D / 2 - 2.4
    endX = f.X + v * Math.sin(f.th)
    endZ = f.z + v * Math.cos(f.th)
  }
  const n = 26
  const pt = (t: number): [number, number] => {
    // Curve: straight toward the knoll's foot, then up to the gate.
    const s = t * t * (3 - 2 * t)
    return [startX + (endX - startX) * s + Math.sin(t * Math.PI * 1.6) * 2.2, 2.4 + (endZ - 2.4) * t]
  }
  for (let i = 0; i < n; i++) {
    const [x0, z0] = pt(i / n)
    const [x1, z1] = pt((i + 1) / n)
    // Over the river it is on the bridge.
    if (over && Math.abs((z0 + z1) / 2 - over.z) < over.bridge!.water + 0.3) continue
    const w0 = 1.3 - 0.3 * (i / n)
    const w1 = 1.3 - 0.3 * ((i + 1) / n)
    add(z0 - 0.3, () => {
      const e0 = knollHeight(k, x0, z0) + 0.03
      const e1 = knollHeight(k, x1, z1) + 0.03
      flat(c, [P(c, x0 - w0, e0, z0), P(c, x0 + w0, e0, z0), P(c, x1 + w1, e1, z1 + 0.05), P(c, x1 - w1, e1, z1 + 0.05)], earthAt(c, it.p.color, z0))
    })
  }
}

/** The town wall and the gate of an eastern town across the far end of a street. */
function townGate(c: Ctx, land: EastKind, s: Setting, zEnd: number, struck: (X: number, half: number, z: number, h: number, draw: () => void) => void): void {
  const stone = s.gate?.p?.color ?? { chinese: '#8f8d88', japanese: '#ece6d8', indian: '#c98a68' }[land]
  const wall = shade(stone, 0.95)
  for (const e of [-1, 1]) struck(e * 10.2, 7, zEnd, 4.9, () => {
    const S = solid(c, e * 14, zEnd + 1)
    eastWall(S, land, 10, 4.3, wall, s.look.roofs[0])
    S.done()
  })
  struck(0, 4.2, zEnd - 0.5, 8.5, () => {
    const S = solid(c, 0, zEnd + 1.6)
    eastGate(S, land, { half: 4.2, deep: 2.1, lit: !s.damage && isLit(c, s.gate?.p ?? { part: 'gatehouse' }), wall: s.gate?.p?.color, roof: s.gate?.p?.color2, arch: 1.6 })
    S.done()
  })
}

function drawStreet(c: Ctx, s: Setting, items: Item[], weather: string, add: Add, wallCol?: string, groundCol?: string): void {
  const H = s.half
  // Beyond the far end: the end row of houses, a town wall with a gate, or open water.
  const zEnd = s.deep
  const endThings = items.filter((i) => i.on === 'back')
  const plan = planStreet(s, items, wallCol)
  if (s.end === 'water') {
    flat(c, [[-10, s.cam.HZ + 1], [CARD_W + 10, s.cam.HZ + 1], [CARD_W + 10, CARD_H + 5], [-10, CARD_H + 5]], tint(c, waterCol(c), 20))
    glints(c, s.cam.HZ + 3, CARD_H * 0.92)
    for (let i = 0; i < 40; i++) {
      const z = 8 + c.r() * 60
      const X = -H - c.r() * z * 1.2
      line(c, [P(c, X, 0, z), P(c, X + 0.8 + c.r(), 0, z)], z, { sw: 1, ink: mix('#d8e8f0', c.haze, 0.3) })
    }
  } else if (s.end === 'gate') {
    // The town wall and its gate suffer with the town.
    const struck = (X: number, half: number, z: number, h: number, draw: () => void): void => {
      const from = c.out.length
      if (s.works && half < 6) return atWork(c, { is: s.works === 'foundations' ? 'half-built' : s.works, seed: s.look.seed, X, z: z + 1.5, turn: 0, wide: half * 2, deep: 3, high: Math.min(h, 9.5), wall: '#b0a694', kind: 'stone', row: true }, draw, true)
      draw()
      if (!s.damage) return
      const whole = s.damage === 'burning' || s.damage === 'burnt'
      if (!whole) breakOff(c, from, X, z, half, h * (s.damage === 'destroyed' ? 0.66 : 0.86), h * (s.damage === 'destroyed' ? 0.2 : 0.09), c.r, true)
      const char = charOf(s.damage)
      if (char) burn(c, from, char)
      if (!whole) debris(c, Array.from({ length: 5 }, () => [X + (c.r() * 2 - 1) * Math.min(half, 6), z - 0.5 - c.r()]), { col: '#a49a88', much: s.damage === 'destroyed' ? 1.6 : 0.8 })
    }
    const land = landOf(s.gate?.p?.style) ?? (isEast(s.look.houses) ? s.look.houses : undefined)
    if (land) townGate(c, land, s, zEnd, struck)
    else {
    for (const X of [-10.2, 10.2]) struck(X, 7, zEnd, 6, () => frontHouse(c, X < 0 ? -40 : 3.2, X < 0 ? -3.2 : 40, zEnd, 6, '#a49a88', '#a49a88', { lit: false, door: false, roof: 'battlement', deep: 2 }))
    // With a guard room on top the tower under it is lower, so that all of it is in the picture.
    const stone = s.gate?.p?.color ?? '#b0a694'
    const high = s.gate?.top ? 6.2 : 9.5
    /** The way through it, and its grating. */
    const way = (): void => {
      const mouth: Pt[] = [P(c, -1.6, 0, zEnd - 0.5)]
      for (let i = 0; i <= 10; i++) {
        const t = Math.PI - (i / 10) * Math.PI
        mouth.push(P(c, Math.cos(t) * 1.6, 3 + Math.sin(t) * 1.6, zEnd - 0.5))
      }
      mouth.push(P(c, 1.6, 0, zEnd - 0.5))
      poly(c, mouth, '#1e1610', zEnd)
      for (let x = -1.3; x <= 1.3; x += 0.43) line(c, [P(c, x, 0.6, zEnd - 0.5), P(c, x, 4.4, zEnd - 0.5)], zEnd, { sw: 1.2, ink: '#5a5a60' })
    }
    struck(0, 3.4, zEnd - 0.5, s.gate?.top ? 99 : high, () => {
      frontHouse(c, -3.4, 3.4, zEnd - 0.5, high, stone, '#a49a88', { lit: false, door: false, roof: s.gate?.top ? 'flat' : 'battlement', deep: 3 })
      if (s.works) way()
    })
    if (s.gate?.top) {
      const S = solid(c, 0, zEnd - 0.5)
      roomOnTop(S, { ...s.gate.top, color2: s.gate.top.color2 ?? s.look.roofs[0] }, stone, 3.4, 0, 3, high)
      S.done()
    }
    if (!s.works) way()
    }
  } else {
    if (s.yard) treeline(c, 34, 8, 12, 'mixed', s.look.seed % 9973)
    // A row across the far end, with a taller house or two.
    for (const h of plan.end) {
      c.r = rng(h.seed)
      const own = h.own
      if (own && isHoly(own) && !h.harm?.fate.shell) {
        const draw = (q: Ctx): void => (greatOf(own.style) ? eastGreat : holyHouse)(q, own, (h.x0 + h.x1) / 2, zEnd, !h.harm && isLit(c, own), 0, holyRoom(own.style)![1] / 2)
        if (h.work) atWork(c, { is: h.work, seed: h.seed, X: (h.x0 + h.x1) / 2, z: zEnd + holyRoom(own.style)![1] / 2, turn: 0, wide: h.x1 - h.x0, deep: holyRoom(own.style)![1], ...heightOf(own.style), wall: h.wall, kind: h.kind ?? 'stone' }, draw, true)
        else if (h.harm) ravaged(c, h.harm, draw, { foot: Array.from({ length: 4 }, () => [h.x0 + h.harm!.r() * (h.x1 - h.x0), zEnd - 0.6]), stone: own.color ?? '#d2ccbe', top: [(h.x0 + h.x1) / 2, 6, zEnd + 4] })
        else draw(c)
        continue
      }
      const opts: FrontOpts = {
        lit: (c.time === 'night' || c.time === 'dusk' || weather === 'rain') && (h.own ? isLit(c, h.own) : true),
        door: h.door,
        roof: h.style,
        deep: 4,
        wealth: s.look.wealth,
        kind: h.kind ?? s.look.houses,
        windows: h.windows,
        busy: h.busy
      }
      if (h.work) atWork(c, { is: h.work, seed: h.seed, X: (h.x0 + h.x1) / 2, z: zEnd + 2, turn: 0, wide: h.x1 - h.x0, deep: 4, high: h.h, wall: h.wall, kind: h.own?.part === 'tower' ? 'stone' : (opts.kind ?? 'timber'), row: true, along: h.style === 'turned' }, (q) => frontHouse(q, h.x0, h.x1, zEnd, h.h, h.wall, h.roof, { ...opts, lit: opts.lit && h.work === 'repairs' }))
      else if (h.harm) harmedFront(c, h.harm, h.x0, h.x1, zEnd, h.h, h.wall, h.roof, opts)
      else frontHouse(c, h.x0, h.x1, zEnd, h.h, h.wall, h.roof, opts)
    }
    c.r = rng(s.look.seed ^ 0x2f0b4c47)
  }
  for (const it of endThings) {
    if (inItsHouse(plan.end, it)) continue
    const at = plan.end.find((h) => it.X >= h.x0 && it.X < h.x1)
    if (unwalled(at?.work) && it.own < 0) continue
    onHurtHouse(c, { ...it }, { ...s, deep: zEnd - 0.05 }, at?.harm, at?.h ?? 6)
  }
  // The road and its cobbles.
  const ground = groundCol ?? (s.docks ? '#8a7258' : '#8a7a68')
  const roadW = s.docks ? H : H
  const x0 = s.docks ? -1.5 : -roadW
  const poor = s.look.wealth === 'poor'
  const bed = s.docks ? ground : poor ? mix(ground, '#6a5238', 0.45) : shade(ground, 0.62)
  flat(c, [P(c, x0, 0, 1.6), P(c, roadW, 0, 1.6), P(c, roadW, 0, zEnd), P(c, x0, 0, zEnd)], weather === 'snow' ? (s.docks || poor ? '#e2e5ec' : '#cfd2dc') : tint(c, bed, 12))
  if (s.docks) {
    if (weather !== 'snow') richFloor(c, x0, roadW, 1.8, 22, true)
    // The quay edge and its posts; planks run along it.
    line(c, [P(c, -1.5, 0, 1.6), P(c, -1.5, 0, zEnd)], 6, { sw: 2.2 })
    for (let z = 6.5; z < zEnd; z += 3.5) {
      billboard(c, -1.8, 0, z, (m) => poly(c, [m(-0.12, -0.2), m(0.12, -0.2), m(0.12, 0.8), m(-0.12, 0.8)], tint(c, '#4a3020', z), z, { sw: inkW(c, z) * 0.8 }))
    }
    for (let i = 0; i < 18; i++) {
      const X = -1.5 + (i / 18) * (roadW + 1.5)
      line(c, [P(c, X, 0, 1.6), P(c, X, 0, zEnd)], 10, { sw: 0.7, ink: mix(INK, ground, 0.6) })
    }
  } else {
    if (!poor && weather !== 'snow') flat(c, [P(c, -roadW, 0, 16.5), P(c, roadW, 0, 16.5), P(c, roadW, 0, zEnd), P(c, -roadW, 0, zEnd)], tint(c, shade(ground, 0.88), 20))
    richCobbles(c, roadW, zEnd, ground, weather, s.look.wealth)
  }
  litter(c, s, ground)
  if (weather === 'rain') puddles(c, roadW, mix(c.sky.low, '#ffffff', 0.2))
  // Houses down both sides (not on the water side of the docks).
  const lamps = weather === 'rain'
  for (const hs of plan.sides) {
    const wallItems = items.filter((i) => i.on === (hs.sign === -1 ? 'left' : 'right'))
    // What hangs above the doors, where the upper windows are.
    const kind = hs.kind ?? s.look.houses
    const busy = wallItems.filter((i) => wallHeight(s, i.p)[1] > 3.2).map((i) => i.span)
    add(
      hs.z1,
      () => {
        c.r = rng(hs.seed)
        const g = hs.harm
        const mine = wallItems.filter((i) => i.span[1] > hs.z0 && i.span[0] < hs.z1 && !(unwalled(hs.work) && i.own < 0))
        // The house before it is no more than a frame or a trench: its end wall shows.
        const before = plan.sides.find((q) => q.sign === hs.sign && Math.abs(q.z1 - hs.z0) < 0.01)
        const whole = (q: Ctx): void => rowHouse(before && unwalled(before.work) ? { ...q, endBare: true } : q)
        // Its own windows and the GM's burn with it.
        const inRow = (it: Item): boolean => kind !== 'timber' && !hs.yardWall && ofTheRow(it) && !g?.fate.shell
        const rowHouse = (q: Ctx): void => {
          if (hs.yardWall) yardWall(q, hs.sign * H, hs)
          else if (isEast(kind)) return eastSide(q, hs.sign * H, hs, kind, s.look.wealth, lamps, busy, mine.filter(inRow).map((it) => ({ u: (it.span[0] + it.span[1]) / 2, lit: it.p.lit })))
          else if (kind !== 'timber') regionalSide(q, hs.sign * H, hs, kind, s.look.wealth, lamps, busy)
          else richHouse(q, hs.sign * H, hs, s.look.wealth, !!c.snow, lamps, busy)
          for (const it of mine) if (kind !== 'timber' && !isEast(kind) && inRow(it)) hungWindow(q, kind, hs.sign * H, hs.sign, it.span, s.look.wealth, lamps, it.p.lit)
        }
        if (hs.work && !hs.yardWall) atWork(c, { is: hs.work, seed: hs.seed, X: hs.sign * (H + 2.5), z: (hs.z0 + hs.z1) / 2, turn: (-hs.sign * Math.PI) / 2, wide: hs.z1 - hs.z0, deep: 5, high: hs.h, wall: hs.wall, kind: hs.h === 14 ? 'stone' : kind, row: true, along: true }, whole)
        else if (!g) whole(c)
        else if (g.fate.shell) ruinedHouse(c, s, hs, g)
        else {
          const z = (hs.z0 + hs.z1) / 2
          // The fire of a roof we look up at stands above its eaves.
          const eaves = (q: Ctx): void => {
            whole(q)
            if (!hs.yardWall && q.wreck!.roof !== 'whole') q.wreck!.vents.push({ a: P(q, hs.sign * H, hs.h - 0.25, hs.z0 + 0.4), b: P(q, hs.sign * H, hs.h - 0.25, hs.z1 - 0.2), k: K(q, z) })
          }
          ravaged(c, g, eaves, { foot: footOfHouse(s, hs, g.r), stone: hs.wall, ...(z > 6 && !hs.yardWall ? { top: [hs.sign * (H + 1.5), hs.h, z] } : {}) })
        }
        for (const it of mine) if (!inRow(it)) onHurtHouse(c, it, s, g, hs.h)
      },
      `the house on the ${hs.sign < 0 ? 'left' : 'right'}`
    )
  }
  // Bunting over a market.
  if (s.market && s.works !== 'abandoned' && (!s.damage || s.damage === 'burning')) {
    for (const zz of [7, 14]) {
      add(zz - 0.5, () => {
        const a = P(c, -H, 7.5, zz)
        const b = P(c, H, 7.5, zz)
        const sag = 1.4 * K(c, zz)
        const mx = (a[0] + b[0]) / 2
        const my = (a[1] + b[1]) / 2 + sag
        raw(c, `<path d="M${f(a[0])},${f(a[1])} Q${f(mx)},${f(my + sag)} ${f(b[0])},${f(b[1])}" fill="none" stroke="${INK}" stroke-width="1"/>`)
        const k = K(c, zz)
        for (let i = 1; i < 18; i++) {
          const t = i / 18
          const x = (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * mx + t * t * b[0]
          const y = (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * (my + sag) + t * t * b[1]
          raw(c, `<path d="M${f(x - 0.2 * k)},${f(y)} L${f(x + 0.2 * k)},${f(y)} L${f(x)},${f(y + 0.45 * k)} Z" fill="${['#b83a2a', '#e8c860', '#2a5a8a', '#efe2c4'][i % 4]}" stroke="${INK}" stroke-width="0.6"/>`)
        }
      })
    }
  }
}

/** The inside of a cave: rough rock all round, hanging points, a dark passage on into the hill. */
function drawCaveInside(c: Ctx, s: Setting, items: Item[], rock: string, floor: string): void {
  const H = s.half
  const D = s.deep
  const C = s.ceil
  const zn = 1.2
  const r = rng(Math.floor(H * 1000 + D * 37))
  raw(c, `<rect x="0" y="0" width="${CARD_W}" height="${CARD_H}" fill="${shade(rock, 0.45)}"/>`)
  // The floor, uneven, then rings of rock closing in toward the back, like looking down a throat.
  poly(c, [P(c, -H * 1.3, 0, zn), P(c, H * 1.3, 0, zn), P(c, H, 0, D), P(c, -H, 0, D)], floor, 6)
  // The passage at the back.
  const mw = H * 0.32
  const mouth: Pt[] = [P(c, -mw, 0, D)]
  for (let i = 0; i <= 12; i++) {
    const t = Math.PI - (i / 12) * Math.PI
    mouth.push(P(c, Math.cos(t) * mw * (0.85 + r() * 0.3), C * 0.35 + Math.sin(t) * C * 0.35 * (0.85 + r() * 0.3), D))
  }
  mouth.push(P(c, mw, 0, D))
  // Back wall round the passage.
  frontQuad(c, D, -H, H, 0, C, shade(rock, 0.8))
  if (!items.some((i) => i.on === 'back' && !i.up && (i.p.part === 'hallway' || i.p.part === 'arch'))) poly(c, mouth, '#0a0806', D, { sw: inkW(c, D) * 1.4 })
  // Ribs of rock from far to near: each a ragged ring with a hole the shape of the cave.
  const rings: number[] = []
  for (let z = D - 1.5; z > zn; z -= 2 + r() * 1.2) rings.push(z)
  if (s.bay) for (let i = rings.length - 1; i > 0; i--) if (i % 3) rings.splice(i, 1)
  for (const z of rings) {
    const k = 1 + (D - z) * 0.015
    const hole: Pt[] = []
    const n = 22
    for (let i = 0; i <= n; i++) {
      const t = Math.PI - (i / n) * Math.PI
      const jag = 0.88 + r() * 0.2
      const X = Math.cos(t) * H * k * jag * (i === 0 || i === n ? 1.05 : 1)
      const Y = Math.max(0, Math.sin(t) * C * jag * (0.75 + 0.25 * Math.sin(t)))
      hole.push(P(c, X, Y, z))
    }
    const outer = `M-10,-10 L${CARD_W + 10},-10 L${CARD_W + 10},${CARD_H + 10} L-10,${CARD_H + 10} Z`
    const inner = 'M' + hole.map((p) => `${f(p[0])},${f(p[1])}`).join(' L') + ' Z'
    const lightness = 0.62 + 0.3 * (1 - (z - zn) / (D - zn))
    const face = tint(c, shade(rock, lightness), z)
    raw(c, `<path d="${outer} ${inner}" fill="${face}" fill-rule="evenodd" stroke="${inkC(c, z)}" stroke-width="${f(inkW(c, z))}"/>`)
    // Facets round the rim, catching the light or losing it, and cracks running away from it.
    const mid = P(c, 0, C * 0.4, z)
    const away = (p: Pt, k2: number): Pt => [mid[0] + (p[0] - mid[0]) * k2, mid[1] + (p[1] - mid[1]) * k2]
    for (let i = 0; i < n; i++) {
      const reach = 1.1 + r() * 0.22
      const tip = away([(hole[i][0] + hole[i + 1][0]) / 2, (hole[i][1] + hole[i + 1][1]) / 2], reach)
      flat(c, [hole[i], hole[i + 1], tip], r() < 0.55 ? '#000' : '#fff2dc', ` opacity="${f(0.06 + r() * 0.16)}"`)
      flat(c, [hole[i], tip, away(hole[i], reach + 0.12)], r() < 0.5 ? '#000' : '#fff2dc', ` opacity="${f(0.05 + r() * 0.12)}"`)
      if (r() < 0.25) line(c, [away(hole[i], 1.03), away(hole[i], 1.16 + r() * 0.2)], z, { sw: inkW(c, z) * 0.5 })
    }
    // Hanging points from the roof of this rib.
    for (let j = 0; j < 3; j++) {
      const i = 4 + Math.floor(r() * (n - 8))
      const [x, y] = hole[i]
      const kk = K(c, z)
      const w = (0.15 + r() * 0.25) * kk
      const l = (0.4 + r() * 1.2) * kk
      raw(
        c,
        `<path d="M${f(x - w)},${f(y - 2)} L${f(x + w)},${f(y - 2)} L${f(x + w * 0.1)},${f(y + l)} Z" fill="${tint(c, shade(rock, lightness * 0.95), z)}" stroke="${inkC(c, z)}" stroke-width="${f(inkW(c, z) * 0.7)}"/>`
      )
    }
  }
  // Pebbles and puddles on the floor.
  for (let i = 0; i < 60; i++) {
    const z = 2 + r() * (D - 3)
    const X = (r() - 0.5) * 1.6 * H
    const [x, y] = P(c, X, 0, z)
    const kk = K(c, z)
    raw(c, `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(0.12 * kk)}" ry="${f(0.05 * kk)}" fill="${shade(floor, 0.75)}" opacity="0.7"/>`)
  }
  // Pale glowing mushrooms in a damp corner, so there is something to see by.
  for (const [side, zz] of [[r() < 0.5 ? -1 : 1, D * 0.55], [r() < 0.5 ? -1 : 1, D * 0.35]] as const) {
    const X = side * H * (0.62 + r() * 0.12)
    for (let i = 0; i < 6; i++) {
      billboard(c, X + (r() - 0.5) * 1.1, 0, zz + (r() - 0.5) * 0.8, (m, k) => {
        const h = 0.12 + r() * 0.2
        poly(c, [m(-0.02, 0), m(0.02, 0), m(0.02, h), m(-0.02, h)], '#c8d8c8', zz, { sw: 0.7 })
        poly(c, [m(-0.11, h), m(-0.07, h + 0.09), m(0.07, h + 0.09), m(0.11, h)], '#8ad8c0', zz, { sw: 0.7 })
        if (i === 0) light(c, ...m(0, h), 2.4 * k, 0.55, '#8ad8c0')
      })
    }
  }
  for (const it of items.filter((i) => i.on !== 'none')) onTheWall(c, it, s, { wall: rock, floor, wood: '#5a3820' })
}

/** What is on a room's wall, on the floor or at the top of stairs; behind an opening is its passage. */
function onTheWall(c: Ctx, it: Item, s: Setting, col: { wall: string; floor: string; wood: string }): void {
  raised(c, it.up ?? 0, () => (it.p.part === 'hallway' || it.p.part === 'arch' ? drawHallway(c, it, s, col) : wallThing(c, it, s)))
}

function drawRoom(c: Ctx, s: Setting, items: Item[], wallCol?: string, woodCol = '#5a3820', groundCol?: string): void {
  const H = s.half
  const D = s.deep
  const C = s.ceil
  const zn = s.open ?? 1.4
  const land = isEast(s.look.houses) && s.wallStyle !== 'rock' && s.ceiling !== 'barrel' ? s.look.houses : undefined
  const grand = s.wallStyle === 'stone' || s.floorStyle === 'flags'
  if (land && woodCol === '#5a3820') woodCol = { chinese: '#8a2f26', japanese: '#5e4230', indian: '#8a5a38' }[land]
  const wall = wallCol ?? (land ? roomWall(land) : s.wallStyle === 'rock' ? '#7a7062' : s.wallStyle === 'stone' ? '#b8ae9a' : s.look.walls)
  const floor = groundCol ?? (land ? roomFloor(land, grand) : s.wallStyle === 'rock' ? '#6a6258' : s.floorStyle === 'flags' ? '#8a8478' : '#6e4a2c')
  if (s.wallStyle === 'rock') {
    drawCaveInside(c, s, items, wall, floor)
    return
  }
  // Floor, ceiling, back wall and both side walls.
  poly(c, [P(c, -H, 0, zn), P(c, H, 0, zn), P(c, H, 0, D), P(c, -H, 0, D)], floor, 6)
  poly(c, [P(c, -H, C, zn), P(c, H, C, zn), P(c, H, C, D), P(c, -H, C, D)], s.ceiling === 'vault' || s.ceiling === 'barrel' ? '#3a3430' : '#3a2616', 6)
  frontQuad(c, D, -H, H, 0, C, wall)
  if (s.ceiling === 'barrel') {
    // A low barrel vault: the curved ceiling in bands, the lunette of the back wall under it.
    const R = 1.5
    const arc = (z: number, n = 14): Pt[] => {
      const pts: Pt[] = []
      for (let i = 0; i <= n; i++) {
        const t = Math.PI - (i / n) * Math.PI
        pts.push(P(c, Math.cos(t) * H, C + Math.sin(t) * R, z))
      }
      return pts
    }
    for (let z = zn; z < D; z += 1) {
      const a = arc(z)
      const b = arc(Math.min(D, z + 1))
      for (let i = 0; i < a.length - 1; i++) {
        const lightness = 0.62 + 0.25 * Math.sin((i / (a.length - 1)) * Math.PI)
        flat(c, [a[i], a[i + 1], b[i + 1], b[i]], shade(wall, lightness))
      }
      line(c, a, z, { sw: 0.6, ink: mix(INK, wall, 0.5), extra: ' opacity="0.6"' })
    }
    poly(c, [P(c, -H, C, D), ...arc(D), P(c, H, C, D)], shade(wall, 0.95), D)
  }
  sideQuad(c, -H, zn, D, 0, C, shade(wall, 0.84))
  sideQuad(c, H, zn, D, 0, C, shade(wall, 0.9))
  // No bare brick shows through where something hangs.
  const hangsAt = (X: number, z: number): boolean => items.some((i) => i.on === (X < 0 ? 'left' : 'right') && z > wallSpan(i)[0] - 0.8 && z < wallSpan(i)[1] + 0.8)
  if (land) {
    // Panels and posts of the land, but behind what hangs or stands on the wall.
    const on = [...items.filter((q) => q.on !== 'none').map((q) => ({ on: q.on, span: wallSpan(q) })), ...items.filter((q) => q.flight && q.side !== 'centre').map((q) => ({ on: q.side, span: [q.z - q.flight!.run / 2, q.z + q.flight!.run / 2 + q.flight!.land] as [number, number] }))]
    eastWalls(c, land, { half: H, deep: D, ceil: C, grand }, wall, (w, a, b) => on.some((q) => q.on === w && q.span[0] - 0.15 < b && q.span[1] + 0.15 > a))
    eastFloor(c, land, { half: H, deep: D, ceil: C, grand }, floor, zn)
  } else {
    // Wall texture.
    const faint = mix(INK, wall, 0.55)
    if (s.wallStyle === 'planks') {
      for (let x = -H + 0.3; x < H; x += 0.3) line(c, [P(c, x, 0, D), P(c, x, C, D)], D, { sw: 0.6, ink: faint })
      for (let z = zn + 0.3; z < D; z += 0.35)
        for (const X of [-H, H]) line(c, [P(c, X, 0, z), P(c, X, C, z)], z, { sw: 0.6, ink: faint })
    } else {
      const step = s.wallStyle === 'stone' ? 0.6 : 0.9
      for (let y = step; y < C; y += step) {
        line(c, [P(c, -H, y, D), P(c, H, y, D)], D, { sw: 0.6, ink: faint, extra: ' opacity="0.6"' })
        for (const X of [-H, H]) line(c, [P(c, X, y, zn), P(c, X, y, D)], 6, { sw: 0.6, ink: faint, extra: ' opacity="0.6"' })
      }
      if (s.wallStyle === 'stone')
        for (let y = 0; y < C; y += step)
          for (let x = -H + ((y / step) % 2) * 0.6; x < H; x += 1.2) line(c, [P(c, x, y, D), P(c, x, y + step, D)], D, { sw: 0.5, ink: faint, extra: ' opacity="0.5"' })
    }
    // Floor boards or flagstones.
    const fl = mix(INK, floor, 0.45)
    if (s.floorStyle === 'planks') for (let x = -H + 0.35; x < H; x += 0.35) line(c, [P(c, x, 0, zn), P(c, x, 0, D)], 6, { sw: 0.7, ink: fl, extra: ' opacity="0.6"' })
    else {
      for (let x = -H + 1; x < H; x += 1) line(c, [P(c, x, 0, zn), P(c, x, 0, D)], 6, { sw: 0.7, ink: fl, extra: ' opacity="0.6"' })
      for (let z = zn + 1; z < D; z += 1) line(c, [P(c, -H, 0, z), P(c, H, 0, z)], z, { sw: 0.7, ink: fl, extra: ' opacity="0.6"' })
    }
    richWalls(c, H, D, C, wall, s.wallStyle, woodCol, s.look, hangsAt, zn)
    drawBays(c, s, wall, woodCol, hangsAt)
    richFloor(c, -H, H, zn, D, s.floorStyle === 'planks')
  }
  // Beams across the ceiling, or ribs of a vault.
  if (s.ceiling === 'beams' && s.bay) trusses(c, s, woodCol)
  else if (s.ceiling === 'beams') {
    for (let z = 3; z <= D; z += 2.5) {
      poly(c, [P(c, -H, C, z), P(c, H, C, z), P(c, H, C - 0.35, z), P(c, -H, C - 0.35, z)], tint(c, woodCol, z), z, { sw: 1.4 })
    }
    for (const sign of [-1, 1]) line(c, [P(c, sign * H, C - 0.3, zn), P(c, sign * H, C - 0.3, D)], 6, { sw: 3, ink: tint(c, woodCol, 6) })
  } else if (s.ceiling === 'vault') {
    for (let z = 3; z <= D; z += 3) {
      const pts: Pt[] = []
      for (let i = 0; i <= 12; i++) {
        const t = Math.PI - (i / 12) * Math.PI
        pts.push(P(c, Math.cos(t) * H, C + Math.sin(t) * 2, z))
      }
      line(c, pts, z, { sw: Math.max(2, 0.15 * K(c, z)), ink: '#6a6258' })
    }
  }
  workRoom(c, s, wall, items.filter((i) => i.p.part === 'lantern').map((i) => i.X))
  wreckedRoom(c, s, wall, woodCol, items.filter((i) => i.p.part === 'lantern').map((i) => i.X))
  litter(c, s, floor)
  const shown = s.damage || s.works ? [] : [...decorate(c, s, items), ...items.filter((i) => i.on !== 'none').map((i) => onWallRect(s, i)), ...items.filter((i) => i.p.part === 'lantern').map((i) => lampRect(s, i.X, i.z))]
  // Things on the walls (the hearth is drawn with the standing things on its wall).
  for (const it of items.filter((i) => i.on !== 'none')) {
    if (it.p.part === 'hearth') charred(c, it.harm === 'burning' ? undefined : it.harm, () => drawHearth(c, goneOut(it), s))
    else if (it.p.part === 'rack') drawStanding(c, it.on === 'back' ? { ...it, z: s.deep - 0.3 } : { ...it, X: it.X - Math.sign(it.X) * 0.95 }, s, 'clear')
    else onTheWall(c, it, s, { wall, floor, wood: woodCol })
  }
  if (s.ceiling === 'beams' && !s.damage && !(s.works && awaits('table', s.works, true))) hanging(c, H, C, C > 5 ? 8 : 5.5, s.look.hang, items.filter((i) => i.p.part === 'lantern').map((i) => P(c, i.X, C, i.z)[0]), shown)
}

const DECOR_WIDTH: Partial<Record<string, number>> = { painting: 0.5, chart: 0.5, pegs: 0.65, shields: 0.6, antlers: 0.6 }

/** Hang the place's own things (antlers, a chart, coats on pegs) on bare wall that can be seen; says where they show. */
function decorate(c: Ctx, s: Setting, items: Item[]): Rect[] {
  const r = rng(s.look.seed ^ 0x6a09e667)
  // What is taken; a chimney breast stands out into the room and hides the wall behind it.
  const taken = items.filter((i) => i.on !== 'none').map((i) => {
    const [a, b] = wallSpan(i)
    return { on: i.on, a: a - 0.2, b: b + (i.p.part === 'hearth' && i.on !== 'back' ? 1.2 + 0.14 * i.z : 0.2) }
  })
  for (const i of items) if (i.flight && i.side !== 'centre') taken.push({ on: i.side, a: i.z - i.flight.run / 2 - 0.4, b: i.z + i.flight.run / 2 + i.flight.land })
  /** The middles of the free stretches of a wall, widest first. */
  const free = (on: Item['on'], from: number, to: number): number[] => {
    const gaps: [number, number][] = []
    let at = from
    for (const t of [...taken.filter((t) => t.on === on), { a: to, b: to }].sort((x, y) => x.a - y.a)) {
      if (t.a - at > 1.5) gaps.push([at, t.a])
      at = Math.max(at, t.b)
    }
    return gaps.sort((x, y) => y[1] - y[0] - (x[1] - x[0])).flatMap(([a, b]) => (b - a > 4 ? [a + (b - a) * 0.3, a + (b - a) * 0.7] : [(a + b) / 2]))
  }
  const sides = (['left', 'right'] as const).flatMap((on) => free(on, roomNear(s) + 0.7, s.deep - 0.4).map((u) => ({ on, u })))
  // Between the piers of a big room.
  if (s.bay) for (const q of sides) q.u = s.deep - s.bay * (Math.max(0, Math.round((s.deep - q.u) / s.bay - 0.5)) + 0.5)
  const back = free('back', -s.half + 0.3, s.half - 0.3).map((u) => ({ on: 'back' as const, u }))
  const spots = r() < 0.5 ? [...back.slice(0, 1), ...sides, ...back.slice(1)] : [...sides.slice(0, 1), ...back, ...sides.slice(1)]
  const inFront = items.filter((i) => standing(i) && !['table', 'bench', 'lantern'].includes(i.p.part)).map((i) => rectOf(s, i, boxOf(s, i)))
  const out: Rect[] = []
  // Rooms of the east have pictures and panels of their own on every wall.
  if (!isEast(s.look.houses) || s.wallStyle === 'rock') s.look.decor.forEach((kind, i) => {
    const big = clamp(s.ceil / 4.2, 1, kind === 'tapestry' ? 1.9 : 1.6)
    const y = Math.min(s.ceil - 0.75 * big - 0.35, 2.3 * Math.min(big, 1.4))
    const half = (DECOR_WIDTH[kind] ?? 0.45) * big
    const at = (q: { on: Item['on']; u: number }): Rect => wallRect(s, q.on, [q.u - half, q.u + half], [y - 0.6 * big, y + 0.6 * big])
    const n = spots.findIndex((q) => !taken.some((t) => t.on === q.on && Math.min(t.b, q.u + half) > Math.max(t.a, q.u - half)) && !inFront.some((f) => overlap(f, at(q)) / size(at(q)) > 0.25))
    if (n < 0) return
    const [spot] = spots.splice(n, 1)
    out.push(at(spot))
    c.r = rng(s.look.seed ^ (0x1000 + i))
    wallDecor(c, kind, spot.on === 'back' ? (u, v) => P(c, spot.u + u * big, y + v * big, s.deep - 0.04) : (u, v) => P(c, (spot.on === 'left' ? -1 : 1) * (s.half - 0.04), y + v * big, spot.u + u * big), spot.on === 'back' ? s.deep : spot.u)
  })
  return out
}

// ---------------------------------------------------------------- checks for the GM

/** Plain-language notes about a recipe: things that can't be drawn, crowded spots. */
export function checkCardArt(art: CardArt, seedText = 'card'): string[] {
  const { set, items, site, notes } = placeScene(art, seedText)
  const wrong = cardFaults(set, items, site)
    .filter((x) => x.it.own >= 0 && x.kind !== 'nothing under it')
    .map((x) => `The ${say(x.it)} (${x.it.side} ${x.it.depth}) ${x.text}. Give it another side or depth.`)
  const out = [...cardPicture(art, seedText).faults.map((x) => `NOT DRAWN: ${x}.`), ...notes, ...new Set(wrong)]
  for (const [i, p] of (art.parts ?? []).entries()) {
    if (p.part === 'sign' && (p.text ?? '').length > 24) out.push(`sign ${i + 1}: the text is cut to 24 letters ("${(p.text ?? '').slice(0, 24)}").`)
  }
  return out
}

/** Where things stand when that is not where they were asked for, as a line for the GM's answer ('' when all is as asked). */
export function movedInCard(art: CardArt, seedText = 'card'): string {
  const moved = [...new Set(placeScene(art, seedText).moved)]
  return moved.length ? `\nMoved to a real spot (nothing to fix; describe them where they are):\n${moved.map((m) => `- ${m}`).join('\n')}` : ''
}

/** A ship's deck seen from the stern: open sea on both sides, planks narrowing to the bow, rails, a mast and sail. */
function drawDeck(c: Ctx, s: Setting, items: Item[], weather: string, woodCol: string, add: Add): void {
  const r = c.r
  const H = s.half
  const bow = s.deep
  const sea = tint(c, shade(waterCol(c), 0.92), 12)
  flat(
    c,
    [
      [-10, s.cam.HZ + 1],
      [CARD_W + 10, s.cam.HZ + 1],
      [CARD_W + 10, CARD_H + 5],
      [-10, CARD_H + 5]
    ],
    sea
  )
  glints(c, s.cam.HZ + 3, CARD_H * 0.92)
  for (let i = 0; i < 70; i++) {
    const z = 6 + r() * 120
    const X = (r() - 0.5) * z * 2.6
    const [x, y] = P(c, X, -2.5, z)
    const l = 0.9 * K(c, z)
    raw(c, `<path d="M${f(x - l)},${f(y)} q${f(l / 2)},${f(-l * 0.25)} ${f(l)},0 t${f(l)},0" fill="none" stroke="${mix('#d8e8f0', sea, 0.35)}" stroke-width="${f(Math.max(0.6, 0.05 * K(c, z)))}" opacity="0.6"/>`)
  }
  // Deck width along its length: full amidships, narrowing to a point at the bow.
  const wAt = (z: number): number => (z < bow - 7 ? H : H * Math.max(0.05, (bow - z) / 7) ** 0.7)
  const outline: Pt[] = []
  for (let z = 1.2; z <= bow; z += 0.5) outline.push(P(c, -wAt(z), 0, z))
  for (let z = bow; z >= 1.2; z -= 0.5) outline.push(P(c, wAt(z), 0, z))
  // The hull side below the rail shows past the deck edge.
  const hull: Pt[] = []
  for (let z = 1.2; z <= bow; z += 0.5) hull.push(P(c, -wAt(z) - 0.15, -2.4 + (z / bow) * 0.8, z))
  for (let z = bow; z >= 1.2; z -= 0.5) hull.push(P(c, wAt(z) + 0.15, -2.4 + (z / bow) * 0.8, z))
  poly(c, hull, tint(c, shade(woodCol, 0.7), 10), 10)
  const plank = tint(c, c.snow ? '#e4e7ee' : s.damage ? scorched(s.damage, '#a07848') : '#a07848', 8)
  poly(c, outline, plank, 8)
  if (!c.snow) richFloor(c, -H, H, 1.3, bow - 7, true)
  for (let i = 1; i < 12; i++) {
    const u = -1 + (2 * i) / 12
    const pts: Pt[] = []
    for (let z = 1.2; z <= bow; z += 1) pts.push(P(c, u * wAt(z), 0, z))
    line(c, pts, 8, { sw: 0.6, ink: mix(INK, plank, 0.5), extra: ' opacity="0.7"' })
  }
  // A hatch amidships.
  const hz = bow * 0.55
  box(c, -0.8, 0.8, 0, 0.35, hz, hz + 1.4, '#6a4a2a')
  for (const x of [-0.4, 0, 0.4]) line(c, [P(c, x, 0.35, hz), P(c, x, 0.35, hz + 1.4)], hz, { sw: 0.6 })
  // Rails on both sides, with posts.
  for (const sign of [-1, 1]) {
    const top: Pt[] = []
    for (let z = 1.2; z <= bow; z += 0.5) top.push(P(c, sign * wAt(z), 1.05, z))
    line(c, top, 8, { sw: 3, ink: tint(c, woodCol, 8) })
    for (let z = 1.6; z < bow - 0.5; z += 1.4) line(c, [P(c, sign * wAt(z), 0, z), P(c, sign * wAt(z), 1.05, z)], z, { sw: inkW(c, z) * 1.2, ink: tint(c, shade(woodCol, 0.8), z) })
  }
  // The bowsprit pointing ahead.
  line(c, [P(c, 0, 1.2, bow - 0.5), P(c, 0, 3.4, bow + 6)], bow, { sw: Math.max(2, 0.12 * K(c, bow)), ink: tint(c, woodCol, bow) })
  // The mast, its yard and a full sail, and rigging to the rails.
  const mz = bow * 0.55
  litter(c, s, plank)
  add(mz, () => (s.damage ? wreckedMast(c, s, mz, () => mast(mz)) : mast(mz)))
  void items
  function mast(mz: number): void {
    const mastTop = 11.5
    const sailCol = tint(c, '#efe2c4', mz)
    const yardY = 9.2
    const footY = 3.4
    const belly = 0.9 * K(c, mz)
    const [ax, ay] = P(c, -5, yardY, mz)
    const [bx] = P(c, 5, yardY, mz)
    const [cx, cy] = P(c, -4.4, footY, mz)
    const [dx] = P(c, 4.4, footY, mz)
    for (const sign of [-1, 1]) for (const zz of [mz - 1.6, mz + 0.4]) line(c, [P(c, 0, mastTop - 0.6, mz), P(c, sign * wAt(zz), 1.05, zz)], mz, { sw: 0.8, ink: tint(c, '#3a2a1a', mz) })
    frontQuad(c, mz, -0.18, 0.18, 0, mastTop, tint(c, woodCol, mz))
    raw(
      c,
      `<path d="M${f(ax)},${f(ay)} L${f(bx)},${f(ay)} Q${f(bx + belly * 0.3)},${f((ay + cy) / 2)} ${f(dx)},${f(cy)} Q${f((cx + dx) / 2)},${f(cy - belly * 0.6)} ${f(cx)},${f(cy)} Q${f(ax - belly * 0.3)},${f((ay + cy) / 2)} ${f(ax)},${f(ay)} Z" fill="${sailCol}" stroke="${inkC(c, mz)}" stroke-width="${f(inkW(c, mz))}"/>`
    )
    for (const u of [-2, 0, 2]) line(c, [P(c, u, yardY, mz), P(c, u * 0.9, footY + 0.3, mz)], mz, { sw: 0.6, ink: mix(INK, '#efe2c4', 0.6) })
    frontQuad(c, mz, -5.4, 5.4, yardY, yardY + 0.25, tint(c, woodCol, mz))
    // A crow's nest.
    frontQuad(c, mz, -0.7, 0.7, mastTop - 2.2, mastTop - 1.4, tint(c, shade(woodCol, 0.9), mz))
  }
}
