import { cityStyle } from './cardCity'
import { landOf } from './cardEast'
import type { Item, Setting, Site } from './cardTypes'
import { GATE, ROOM, type Guard } from './cardWatch'
import type { CardPart } from './places'

/**
 * Where the watch goes at a gate (2026-12-25), so that no guard house stands in the gateway: at the end of a street, in a
 * fort's wall or by a gatehouse of its own, against the wall beside the arch, in a corner of it or on top.
 */

const Q = Math.PI / 2
const ON_TOP = /\b(?:on top|top|over|above|upper|atop|upstairs)\b/i
/** On the gatehouse rather than beside it: by its `at`, or by its style. */
const onTop = (it: Item): boolean => (it.tie?.how === 'on' && AT_GATE.has(it.tie.to)) || ON_TOP.test(it.p.style ?? '')
const AT_GATE = new Set<CardPart['part']>(['gatehouse', 'arch', 'door', 'wall', 'building', 'tower'])
/** Half as wide as the gateway in a town's wall, and where its front stands. */
const ARCH = 1.6

const kindOf = (it: Item): Guard['kind'] => {
  const style = cityStyle(it.p)?.style
  return style === 'box' ? 'box' : style === 'turret' ? 'turret' : 'room'
}
/** The side it was asked for, or its own choice; the other one when that is taken. */
function sideOf(it: Item, taken: Set<number>): -1 | 1 | null {
  const wish = it.side === 'left' ? -1 : it.side === 'right' ? 1 : (it.spin?.[0] ?? 0) < 0 ? -1 : 1
  const at = taken.has(wish) ? (-wish as -1 | 1) : wish
  if (taken.has(at)) return null
  taken.add(at)
  return at
}

/** Gives every guard house by a gate its place there, and says where for the GM. */
export function postTheWatch(set: Setting, items: Item[], site: Site): string[] {
  const moved: string[] = []
  const guards = items.filter((i) => i.p.part === 'guard-house' && !i.fort && cityStyle(i.p)?.style !== 'lookout' && !i.group)
  const own = items.find((i) => i.p.part === 'gatehouse' && !i.fort)
  if (set.kind === 'room' || set.docks || set.deck) return moved
  // Only what they did not ask for in so many words.
  const say = (it: Item, where: string, at = 0): void => {
    if (it.own >= 0 && !it.tie && !ON_TOP.test(it.p.style ?? '') && !(it.depth === 'back' && it.side === (at < 0 ? 'left' : at ? 'right' : ''))) moved.push(`The guard house (${it.side} ${it.depth}) is ${where}.`)
  }
  const beside = (at: number): string => `built against the gate, on its ${at < 0 ? 'left' : 'right'}`

  if (set.kind === 'street') {
    if (own) {
      // A gatehouse in a street or a yard closes its far end.
      own.fort = true
      set.end = 'gate'
      const guarded = cityStyle(own.p)?.style === 'guarded'
      set.gate = { ...set.gate, p: own.p, ...(guarded ? { top: { part: 'guard-house', style: own.p.style, color2: own.p.color2 } as CardPart } : {}) }
    }
    if (set.end !== 'gate') return moved
    const taken = new Set<number>()
    for (const it of guards) {
      if (onTop(it)) {
        if (set.gate?.top) continue
        it.fort = true
        set.gate = { ...set.gate, top: it.p }
        say(it, 'on top of the gate')
        continue
      }
      // One near us at the side of the road was put there on purpose.
      if (it.depth === 'front' && it.side !== 'centre' && !it.tie) continue
      const at = sideOf(it, taken)
      if (at === null) continue
      const kind = kindOf(it)
      // The gate comes nearer, to be seen.
      if (!set.yard) set.deep = Math.min(set.deep, 20)
      const front = set.deep - 0.5
      // Room for it between the gateway and the houses.
      set.half = Math.max(set.half, ARCH + { room: 0.2 + 2 * ROOM.w + 1, turret: 3.2, box: 2 }[kind])
      const facing = it.p.facing ?? ''
      const along = kind === 'room' && (/left|right/i.test(facing) || (!facing && !set.yard && (it.spin?.[1] ?? 0) > 0.6))
      it.built = kind
      it.p = { ...it.p, style: kind }
      if (kind === 'room' && along) {
        // Its back to the houses, its end to us, its long side to the way in.
        ;[it.X, it.z, it.turn, it.door] = [at * (set.half - ROOM.d - 0.12), front - ROOM.w - 0.05, -at * Q, at < 0 ? 'left' : 'right']
      } else if (kind === 'room') [it.X, it.z, it.turn] = [at * (ARCH + 0.2 + ROOM.w), front - ROOM.d - 0.02, 0]
      else [it.X, it.z, it.turn] = [at * (ARCH + (kind === 'box' ? 0.95 : 1.55)), front - (kind === 'box' ? 0.75 : 0.95), 0]
      say(it, kind === 'box' ? `by the gate, on its ${at < 0 ? 'left' : 'right'}` : beside(at), at)
    }
    return moved
  }

  const fort = site.fort
  if (fort && !fort.ruined) {
    const wall = items.find((i) => i.p.part === 'wall')!
    const taken = new Set<number>()
    for (const it of guards) {
      const there = it.tie ? AT_GATE.has(it.tie.to) : it.depth === wall.depth && it.side === wall.side
      if (!there) continue
      if (onTop(it)) {
        if (fort.top) continue
        ;[it.fort, fort.gatehouse, fort.top] = [true, true, it.p]
        say(it, 'on top of the gatehouse')
        continue
      }
      const at = sideOf(it, taken)
      if (at === null) continue
      it.fort = true
      const kind = kindOf(it)
      if (kind === 'turret') fort.gatehouse = true
      fort.guards = [...(fort.guards ?? []), { at, kind, p: it.p }]
      // The towers of a long wall make room for it.
      const least = kind === 'room' ? 11.4 : 8.6
      fort.towerAt = fort.towerAt.map((u) => (Math.sign(u) === at && Math.abs(u) < least ? at * least : u))
      say(it, kind === 'box' ? `by the gate, on its ${at < 0 ? 'left' : 'right'}` : beside(at), at)
    }
    return moved
  }

  // A gateway stands over the road too.
  for (const it of items) if (it.p.part === 'gateway' && it.side === 'centre' && !it.tie && !it.group && items.some((i) => i.p.part === 'road') && !site.knoll) [it.tie, it.group] = [{ how: 'across', to: 'road' }, 'row']
  if (!own) return moved
  // Over the road, when there is one.
  if (!own.tie && !own.group && items.some((i) => i.p.part === 'road') && !site.knoll) [own.tie, own.group] = [{ how: 'across', to: 'road' }, 'row']
  const taken = new Set<number>()
  for (const it of guards) {
    if (!(it.tie ? it.tie.to === 'gatehouse' : it.side === own.side && (it.depth === own.depth || it.p.depth === own.p.depth))) continue
    if (onTop(it)) {
      if (own.top) continue
      ;[it.fort, own.top] = [true, it.p]
      say(it, 'on top of the gatehouse')
      continue
    }
    const at = sideOf(it, taken)
    if (at === null) continue
    it.fort = true
    own.guards = [...(own.guards ?? []), { at, kind: kindOf(it), p: it.p }]
    say(it, beside(at), at)
  }
  return moved
}

/** The ground a gatehouse takes with what is built against it: [left, right, near, far], and its height. */
export function gateFoot(it: Item): [number, number, number, number, number] {
  const { half, deep, high } = GATE
  const more = (at: number): number => Math.max(0, ...(it.guards ?? []).filter((g) => g.at === at).map((g) => ({ room: 2 * ROOM.d + 0.4, turret: 1.3, box: 0 })[g.kind]))
  const reach = Math.max(more(-1), more(1))
  const tall = landOf(it.p.style) ? 9.6 : it.top || cityStyle(it.p)?.style === 'guarded' ? high + 4.5 : high + 0.8
  return [-half - (more(-1) ? reach : 0), half + (more(1) ? reach : 0), 0, 2 * deep, tall]
}
