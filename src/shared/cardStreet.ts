import { greatOf, isEast } from './cardEast'
import { PLAIN_FRONT, groundWindows, houseColours, houseKind, holyRoom, isHoly } from './cardHouses'
import type { CardHouses, CardPart, Works } from './places'
import { ravage, type Ravage } from './cardDamage'
import { rng } from './cardDraw'
import { wallHeight, wallSpan, type Box } from './cardSpace'
import type { Item, Setting } from './cardTypes'
import { stageOf } from './cardWorks'

/**
 * The houses of a street, the walls of a courtyard, and what is on their ground floors: planned before anything is drawn,
 * so that nothing stands in a doorway and no window hangs over a door.
 */

/** One house of a street, as fixed as if it were built: nothing here depends on the hour, the weather or the crowd. */
export interface HousePlan {
  sign: -1 | 1
  z0: number
  z1: number
  h: number
  wall: string
  roof: string
  /** Seeds its windows, beams and doors. */
  seed: number
  /** Where its front door begins (1.1 m wide), if there is room for one. */
  door?: number
  /** Where its ground-floor window begins (0.95 m wide), and whether its shutters have room to open. */
  window?: { at: number; shutters: boolean }
  /** Built another way than the rest of the street: the GM's own building. */
  kind?: CardHouses
  /** A courtyard: a plain wall round it, with no house behind. */
  yardWall?: boolean
  /** It burns, or has fallen in. */
  harm?: Ravage
  /** It is going up, or being mended. */
  work?: Works
}
export interface EndHousePlan {
  x0: number
  x1: number
  h: number
  wall: string
  roof: string
  style: string
  /** The GM's own building, when it is one. */
  own?: CardPart
  kind?: CardHouses
  seed: number
  door: boolean
  /** Its ground-floor windows, the GM's among them. None planned: a tower, a church or a ruin, where the GM's are hung up as they are. */
  windows?: FarWindow[]
  /** What hangs in front of its upper windows. */
  busy: Span[]
  harm?: Ravage
  work?: Works
}
/** A window by its middle; one the GM asked for is lit as they said, or whenever the house has lamps. */
export interface FarWindow {
  u: number
  asked?: boolean
  lit?: boolean
}

type Span = [number, number]
/** What the GM hung on a house needs a wall to hang on: that house is further along than its footings. */
const hangs = (items: Item[], on: Item['on'], [a, b]: Span, work: Works | undefined): Works | undefined =>
  (work === 'foundations' || work === 'half-built') && items.some((i) => i.own >= 0 && i.on === on && !i.gone && i.span[1] > a && i.span[0] < b) ? 'roofing' : work
export const DOOR_W = 1.1
export const WINDOW_W = 0.95
/** A shutter's width, and the frame round a door. */
const SHUTTER = WINDOW_W * 0.42 + 0.05
const FRAME = 0.14

const apart = (a: Span, b: Span, gap = 0): boolean => a[1] + gap <= b[0] || b[1] + gap <= a[0]
/** The start nearest the wish where a stretch this long fits, clear of what is there. */
function fit(wish: number, long: number, [lo, hi]: Span, busy: Span[], gap: number): number | undefined {
  const free = (a: number): boolean => a >= lo - 1e-6 && a + long <= hi + 1e-6 && busy.every((b) => apart([a, a + long], b, gap))
  if (free(wish)) return wish
  return [lo, hi - long, ...busy.flatMap((b) => [b[0] - gap - long, b[1] + gap])].filter(free).sort((a, b) => Math.abs(a - wish) - Math.abs(b - wish))[0]
}

/** What the GM has hung on this wall no higher than a door. */
const hungLow = (s: Setting, items: Item[], on: Item['on']): Item[] => items.filter((i) => i.on === on && !i.gone && wallHeight(s, i.p)[0] < 2.3)

/** Whether a window is one of the house's own row: a tall arched one is not. */
export const ofTheRow = (i: Item): boolean => i.p.part === 'window' && i.p.style !== 'arched'
/**
 * The ground-floor windows of a house across the far end. A window the GM asked for is the nearest of the house's own, not one
 * more on top of it; where the house has none, it gets one there.
 */
function farWindows(kind: CardHouses, h: Omit<EndHousePlan, 'busy'>, hung: Item[]): FarWindow[] {
  const mid = (h.x0 + h.x1) / 2
  const half = WINDOW_W / 2 + 0.12
  const solid = hung.filter((i) => !ofTheRow(i)).map(wallSpan)
  if (h.door) solid.push([mid - DOOR_W / 2 - FRAME, mid + DOOR_W / 2 + FRAME])
  const clear = (u: number): boolean => u - half > h.x0 && u + half < h.x1 && solid.every((b) => apart([u - half, u + half], b))
  const out: FarWindow[] = groundWindows(kind, h.x0, h.x1, h.door).filter(clear).map((u) => ({ u }))
  for (const i of hung.filter(ofTheRow)) {
    const [a, b] = wallSpan(i)
    const u = (a + b) / 2
    if (u < h.x0 || u >= h.x1) continue
    const free = out.filter((w) => !w.asked).sort((p, q) => Math.abs(p.u - u) - Math.abs(q.u - u))[0]
    let mine = free
    if ((!free || Math.abs(free.u - u) > 2) && clear(u) && out.every((w) => Math.abs(w.u - u) > 2)) out.push((mine = { u }))
    if (mine) Object.assign(mine, { asked: true }, i.p.lit === undefined ? {} : { lit: i.p.lit })
  }
  return out.sort((p, q) => p.u - q.u)
}
/** Whether this window on the far wall is drawn with its house. */
export const inItsHouse = (end: EndHousePlan[], i: Item): boolean => ofTheRow(i) && end.some((h) => h.windows && (i.span[0] + i.span[1]) / 2 >= h.x0 && (i.span[0] + i.span[1]) / 2 < h.x1)

/** Which houses stand along a street and across its far end. */
export function planStreet(s: Setting, items: Item[], wallCol?: string): { sides: HousePlan[]; end: EndHousePlan[] } {
  const { look } = s
  const pick = (list: string[], v: number): string => list[Math.floor(v * list.length)]
  const buildings = items.filter((i) => i.p.part === 'building' || i.p.part === 'tower')
  const sides: HousePlan[] = []
  // One side of a courtyard may be no more than its wall, when nothing hangs there.
  const bare = s.yard ? ([-1, 1] as const).filter((sign) => !buildings.some((b) => b.side !== 'centre' && b.X * sign > 0) && !items.some((i) => i.on === (sign < 0 ? 'left' : 'right') && !i.gone)) : []
  const walled = bare.length && look.pick < 0.75 ? bare[Math.floor(look.pick * 97) % bare.length] : 0
  for (const sign of [-1, 1] as const) {
    if (s.docks && sign === -1) continue
    const r = rng(look.seed ^ (sign === 1 ? 0x51ed270b : 0x2c1b3c6d))
    const low = hungLow(s, items, sign === -1 ? 'left' : 'right')
    let z = 2.2
    let wing: { wall: string; roof: string; h: number } | undefined
    while (z < s.deep) {
      const roll = { d: r(), h: r(), wall: r(), roof: r(), seed: Math.floor(r() * 0xffffffff) }
      let z1 = Math.min(z + (s.docks ? 7 : s.yard ? 6 : look.wealth === 'poor' ? 3.8 : 4.5) + roll.d * 3, s.deep)
      if (s.yard && s.deep - z1 < 4) z1 = s.deep
      const own = buildings.find((b) => b.side !== 'centre' && (b.X < 0 ? -1 : 1) === sign && b.z >= z && b.z < z1)
      const h = s.docks ? 7.5 + roll.h * 2 : s.yard ? 5.6 + roll.h * 1.2 : look.wealth === 'poor' ? 5.2 + roll.h * 2 : 6.5 + roll.h * 4
      const like = { wall: wallCol ?? pick(look.fronts, roll.wall), roof: pick(look.roofs, roll.roof), h }
      // Round a courtyard each side is one long building.
      const main = s.yard ? (wing ??= like) : like
      // Along a side only a church's long stone wall is seen.
      const kind = own && (isHoly(own.p) ? (greatOf(own.p.style)?.kind ?? 'stone') : houseKind(own.p.style))
      const [walls, tops] = kind ? houseColours(kind) : [null, null]
      const house: HousePlan = { sign, z0: z, z1, h: own?.p.part === 'tower' ? 14 : main.h, wall: own?.p.color ?? (walls ? pick(walls, roll.wall) : main.wall), roof: own?.p.color2 ?? (tops ? pick(tops, roll.roof) : main.roof), seed: roll.seed, ...(kind ? { kind } : {}) }
      const work = own ? own.work : hangs(items, sign < 0 ? 'left' : 'right', [z, z1], stageOf(s.works, false, roll.seed))
      if (work) house.work = work
      const is = own?.harm ?? s.damage
      if (is && !work) house.harm = ravage(is, roll.seed, own?.p.damage !== undefined)
      if (walled === sign) house.yardWall = true
      else {
        const q = rng(roll.seed ^ 0x1b873593)
        const long = z1 - z
        const busy = low.map(wallSpan).filter((b) => !apart(b, [z, z1]))
        // No door or window behind a guard house by the gate.
        for (const i of items) if (i.built && Math.sign(i.X) === sign) busy.push([i.z - 1.6, s.deep])
        const inside: Span = [z + 0.3, z1 - 0.3]
        // The GM's own door is this house's door.
        const taken = low.some((i) => (i.p.part === 'door' || i.p.part === 'arch') && !apart(wallSpan(i), [z, z1]))
        const frame = taken ? undefined : fit(z + long * (0.3 + q() * 0.3) - FRAME, DOOR_W + 2 * FRAME, inside, busy, 0.15)
        if (frame !== undefined) {
          house.door = frame + FRAME
          busy.push([frame, frame + DOOR_W + 2 * FRAME])
        }
        const late = (house.door ?? z) > (z + z1) / 2
        const wish = late ? z + 0.7 : z1 - 1.8
        // The GM's own window is this house's window, unless there is wall enough for two well apart.
        const theirs = low.filter((i) => i.p.part === 'window' && !apart(wallSpan(i), [z, z1])).map(wallSpan)
        const room = long > (theirs.length ? 6 : 3.4)
        for (const [a, b] of theirs) busy.push([a - 1, b + 1])
        const wide = room ? fit(wish - SHUTTER, WINDOW_W + 2 * SHUTTER, [z + 0.15, z1 - 0.15], busy, 0.17) : undefined
        const slim = room && wide === undefined ? fit(wish, WINDOW_W, inside, busy, 0.25) : undefined
        if (wide !== undefined) house.window = { at: wide + SHUTTER, shutters: true }
        else if (slim !== undefined) house.window = { at: slim, shutters: false }
      }
      sides.push(house)
      z = z1
    }
  }
  const end: EndHousePlan[] = []
  if (s.end === 'row') {
    const r = rng(look.seed ^ 0x7f4a7c15)
    const hung = hungLow(s, items, 'back')
    const low = hung.map(wallSpan)
    const high = items.filter((i) => i.on === 'back' && !i.gone && wallHeight(s, i.p)[1] > 3.2).map(wallSpan)
    // A window makes way for the door, not the door for a window.
    const firm = hung.filter((i) => !ofTheRow(i)).map(wallSpan)
    const holy = s.yard ? undefined : buildings.find((b) => b.side === 'centre' && isHoly(b.p))
    const church: Span | undefined = holy && [holy.X - holyRoom(holy.p.style)![0], holy.X + holyRoom(holy.p.style)![0]]
    let x = s.yard ? -s.half - 1.5 : -s.half - 10
    const last = s.yard ? s.half + 1.5 : s.half + 10
    while (x < last) {
      const roll = { w: r(), tall: r(), h: r(), wall: r(), roof: r(), turned: r(), seed: Math.floor(r() * 0xffffffff) }
      let w = s.yard ? last - x : 3 + roll.w * 2.5
      const own = church && x < church[1] ? (x > church[0] - 0.01 ? holy : undefined) : buildings.find((b) => b.side === 'centre' && b !== holy && b.X >= x && b.X < x + w)
      // A church takes the room it needs, and the houses make way.
      if (church && x < church[0] - 0.01 && x + w > church[0] - 2) w = church[0] - x
      else if (church && own === holy) w = church[1] - x
      const kind = houseKind(own?.p.style)
      const [walls, tops] = kind ? houseColours(kind) : [look.fronts, look.roofs]
      const tall = own ? own.p.part === 'tower' : !s.yard && Math.abs(x + w / 2) < 2.5 && roll.tall < 0.6 && !(look.houses !== 'timber' && end.some((h) => h.h === 13))
      const mid = x + w / 2
      const work = own ? own.work : hangs(items, 'back', [x, x + w], stageOf(s.works, false, roll.seed))
      const harm = ravage(work ? undefined : (own?.harm ?? s.damage), roll.seed, own?.p.damage !== undefined, !!own && isHoly(own.p))
      const style = harm?.fate.shell ? 'ruined' : ((kind ? undefined : own?.p.style) ?? (tall ? 'cone' : s.yard || roll.turned < 0.4 ? 'turned' : 'gable'))
      const plain = tall || PLAIN_FRONT.has(style) || (!!own && isHoly(own.p))
      const house: Omit<EndHousePlan, 'busy'> = {
        x0: x,
        x1: x + w,
        h: s.yard ? 6.6 + roll.h * 1.6 : tall ? 13 : 6.5 + roll.h * 3,
        // A tower is of stone, whatever the houses are built of.
        wall: own?.p.color ?? (tall && look.houses !== 'timber' && !isEast(kind ?? look.houses) ? pick(houseColours('stone')[0], roll.wall) : (wallCol ?? pick(walls, roll.wall))),
        roof: own?.p.color2 ?? pick(tops, roll.roof),
        ...(kind ? { kind } : {}),
        style,
        ...(own ? { own: own.p } : {}),
        ...(harm ? { harm } : {}),
        ...(work ? { work } : {}),
        seed: roll.seed,
        door: Math.abs(mid) < s.half && (plain ? low : firm).every((b) => apart(b, [mid - 0.7, mid + 0.7], 0.1))
      }
      end.push({ ...house, busy: high, ...(plain ? {} : { windows: farWindows(kind ?? look.houses, house, hung) }) })
      x += w
    }
  }
  return { sides, end }
}

/** The ground in front of every door, which stays clear: a street's own doors and those the GM hangs. */
export function doorways(s: Setting, items: Item[]): Box[] {
  const out: Box[] = []
  const deep = 1.3
  const side = (sign: number, a: number, b: number): Box => ({ x0: sign < 0 ? -s.half : s.half - deep, x1: sign < 0 ? -s.half + deep : s.half, z0: a, z1: b, h: 2.15 })
  const back = (a: number, b: number): Box => ({ x0: a, x1: b, z0: s.deep - deep, z1: s.deep, h: 2.15 })
  for (const i of items) {
    if (i.gone || i.on === 'none' || (i.p.part !== 'door' && i.p.part !== 'arch')) continue
    out.push(i.on === 'back' ? back(i.span[0], i.span[1]) : side(i.on === 'left' ? -1 : 1, i.span[0], i.span[1]))
  }
  if (s.kind !== 'street' || s.deck || s.ruined) return out
  const { sides, end } = planStreet(s, items)
  for (const h of sides) if (h.door !== undefined) out.push(side(h.sign, h.door - 0.1, h.door + DOOR_W + 0.1))
  for (const h of end) if (h.door) out.push(back((h.x0 + h.x1) / 2 - 0.65, (h.x0 + h.x1) / 2 + 0.65))
  if (s.end === 'gate') out.push(back(-1.6, 1.6))
  return out
}
