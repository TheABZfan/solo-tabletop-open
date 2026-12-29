import { CARD_W, clamp, rng } from './cardDraw'
import { boxOf, halfView, nearRoad, standing, worldOf, type Box } from './cardSpace'
import type { Course, Item, Setting, Site } from './cardTypes'

/**
 * Where a road in open land goes once it has left us (2026-12-27). It used to stop dead in the grass at forty metres; now it
 * lies on the ground all the way: it bends off to one side, winds to the horizon, goes into the woods, forks, or climbs the
 * hills behind. The things in the picture have their places first, and the road finds a way that suits them.
 */

/** A hill far behind the scene: [X, z, half its width, half its depth, height]. The road runs over it. */
export type Swell = [number, number, number, number, number]
export interface Way {
  /** the main road first, then what leaves it or crosses it */
  ways: Course[]
  swells: Swell[]
  /** which way it took, and to which side */
  kind?: string
}
type Spot = [number, number]

export const ROAD_HALF = 1.5
/** From here on the land may rise. */
const RISES = 34
const smooth = (t: number): number => t * t * (3 - 2 * t)

/** How high the far land is. */
export function landHeight(swells: Swell[], X: number, z: number): number {
  if (z <= RISES) return 0
  let h = 0
  for (const [x, zz, rx, rz, H] of swells) {
    const rho = Math.hypot((X - x) / rx, (z - zz) / rz)
    if (rho < 1) h += (H * (Math.cos(rho * Math.PI) + 1)) / 2
  }
  return h * smooth(clamp((z - RISES) / 16, 0, 1))
}

/** A smooth line through these spots, in steps that are short near us and longer far off. */
function through(spots: Spot[]): Spot[] {
  const out: Spot[] = []
  for (let i = 0; i + 1 < spots.length; i++) {
    const [b, c] = [spots[i], spots[i + 1]]
    const a = spots[i - 1] ?? [2 * b[0] - c[0], 2 * b[1] - c[1]]
    const d = spots[i + 2] ?? [2 * c[0] - b[0], 2 * c[1] - b[1]]
    const gap = (p: Spot, q: Spot): number => Math.max(0.01, Math.hypot(p[0] - q[0], p[1] - q[1])) ** 0.5
    const [ab, bc, cd] = [gap(a, b), gap(b, c), gap(c, d)]
    // The slopes at both ends (centripetal, so that it never loops).
    const lean = (n: 0 | 1): [number, number] => [
      ((b[n] - a[n]) / ab - (c[n] - a[n]) / (ab + bc) + (c[n] - b[n]) / bc) * bc,
      ((c[n] - b[n]) / bc - (d[n] - b[n]) / (bc + cd) + (d[n] - c[n]) / cd) * bc
    ]
    const [mx, mz] = [lean(0), lean(1)]
    const n = Math.max(1, Math.ceil(bc ** 2 / clamp(Math.min(b[1], c[1]) / 30, 0.7, 3.5)))
    for (let k = 0; k < n; k++) {
      const t = k / n
      const [h1, h2, h3, h4] = [2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, 3 * t ** 2 - 2 * t ** 3, t ** 3 - t ** 2]
      const on = (m: 0 | 1): number => h1 * b[m] + h2 * (m ? mz : mx)[0] + h3 * c[m] + h4 * (m ? mz : mx)[1]
      out.push([on(0), on(1)])
    }
  }
  out.push(spots[spots.length - 1])
  return out
}

/** Each way on from the turn, as steps from it: to the side (its own side is plus) and further off; and the hills it needs. */
interface Kind {
  on: Spot[]
  /** a second road from the same spot */
  more?: Spot[]
  swells?: Swell[]
  /** it stays this near: it can be squeezed in before water or a wall */
  near?: boolean
}
const KINDS = {
  turn: { on: [[1.4, 5], [7, 10.5], [20, 15.5], [46, 20], [92, 24]], near: true },
  sweep: { on: [[1, 8], [6, 18], [17, 29], [38, 40], [80, 52], [130, 60]] },
  winding: { on: [[4.5, 10], [-8, 30], [5, 78], [1, 170], [2, 330]] },
  straight: { on: [[0.8, 18], [4, 55], [12, 150], [16, 330]] },
  fork: { on: [[1.4, 5], [8, 13], [22, 21], [50, 29], [100, 35]], more: [[-1.2, 6], [-7, 17], [-16, 32], [-34, 52], [-70, 75]] },
  over: {
    on: [[3.5, 16], [-3, 38], [4, 58], [2, 78], [-9, 105], [-16, 135], [-10, 165], [-14, 200]],
    swells: [[2, 92, 88, 44, 9], [-34, 176, 120, 60, 19], [70, 190, 90, 60, 14]]
  },
  climb: {
    on: [[2, 13], [12, 28], [27, 44], [27, 56], [10, 66], [5, 77], [22, 88], [34, 98], [27, 112], [22, 135]],
    swells: [[24, 122, 96, 72, 21], [-70, 150, 80, 60, 13]]
  },
  round: {
    on: [[3, 14], [15, 30], [27, 50], [27, 70], [10, 96], [-24, 112]],
    swells: [[-13, 88, 48, 38, 10.5], [66, 150, 90, 70, 15]]
  },
  pass: {
    on: [[4, 13], [3, 28], [-6, 48], [7, 72], [-5, 96], [5, 118], [0, 142], [0, 190]],
    swells: [[-52, 146, 66, 78, 27], [56, 150, 66, 78, 24], [0, 156, 70, 74, 12]]
  }
} satisfies Record<string, Kind>
type Name = keyof typeof KINDS

/** What suits the land behind: the likelier, the higher. */
const SUITS: Record<'plain' | 'hills' | 'mountains' | 'forest' | 'cliffs', Partial<Record<Name, number>>> = {
  plain: { turn: 1, sweep: 1, winding: 1.1, straight: 0.4, over: 0.8, round: 0.8 },
  hills: { over: 1.2, climb: 1.2, round: 1.2, winding: 0.5, sweep: 0.4 },
  mountains: { pass: 1.3, climb: 1, winding: 0.7, over: 0.5, sweep: 0.5, turn: 0.3 },
  forest: { turn: 0.7, sweep: 1.2, winding: 1, straight: 0.3 },
  cliffs: { pass: 1, winding: 0.9, over: 0.6, climb: 0.5, sweep: 0.5 }
}

/** What the GM asked for: which ways, and to which side. */
function wishOf(it: Item): { names?: Name[]; side?: -1 | 1; cross?: boolean } {
  const say = it.p.style ?? ''
  const side = /\bleft/.test(say) || it.p.facing === 'left' ? -1 : /\bright/.test(say) || it.p.facing === 'right' ? 1 : undefined
  const names: Name[] | undefined = /fork|junction/.test(say) ? ['fork']
    : /cross/.test(say) ? ['winding', 'straight', 'sweep', 'over']
    : /pass|mountain/.test(say) ? ['pass']
    : /round|around/.test(say) ? ['round']
    : /climb|up|switchback|zigzag|steep/.test(say) ? ['climb']
    : /over|hill/.test(say) ? ['over']
    : /wind|bend|curv|twist|snak/.test(say) ? ['winding']
    : /straight/.test(say) ? ['straight']
    : side ? ['turn', 'sweep'] : undefined
  return { names, side, cross: /cross/.test(say) }
}

/** Find the road's way on, among things that already have their places. */
export function layRoad(set: Setting, items: Item[], site: Site, seed: number): void {
  const it = items.find((i) => i.p.part === 'road' && !i.gone)
  if (!it || set.kind !== 'open' || site.knoll) return
  const r = rng(seed)
  const wish = wishOf(it)
  const w = worldOf(set, items, site)
  const about = items.filter((i) => standing(i) && !i.long && i !== it && !['gatehouse', 'gateway', 'farm-gate', 'overpass', 'bridge'].includes(i.p.part))
  const boxes: Box[] = about.filter((i) => i.p.part !== 'fence').map((i) => boxOf(set, i))
  for (const s of w.solid) boxes.push(s.box)
  // Water it can't cross: it turns away along the shore. A wall: it goes to the gate, or along the foot of it.
  const shore = w.waters.filter((q) => ['sea', 'lake', 'pool'].includes(q.kind)).map((q) => q.z0 - 2)
  const wall = site.fort
  const gateAt: Spot | undefined = wall && (wall.gate || wall.gatehouse) ? (wall.ring ? [wall.X - (wall.D / 2) * Math.sin(wall.th), wall.z - (wall.D / 2) * Math.cos(wall.th)] : [wall.X, wall.z]) : undefined
  const limit = Math.min(...shore, wall ? wall.z - (wall.ring ? wall.D / 2 + 5 : 2.6) : Infinity, ...w.solid.map((s) => (s.what === 'the wall' ? Infinity : s.box.z0 - 2)))

  // A road that goes over a bridge: only its far end is still to be drawn on.
  if (it.course) {
    const pts = it.course.pts
    const [end, back] = [pts[pts.length - 1], pts[Math.max(0, pts.length - 9)]]
    const seen = (p: Spot): boolean => Math.abs(p[0]) < halfView(set, p[1])
    if (end[1] < 30 || !seen(end) || limit < 60) return void (it.way = { ways: [it.course], swells: [] })
    const s = Math.sign(end[0] - back[0]) || 1
    const lean = clamp(Math.abs(end[0] - back[0]) / Math.max(1, end[1] - back[1]), 0, 1.6)
    const on: Spot[] = [[lean * 8, 8], [lean * 16 + 3, 22], [lean * 20 + 16, 44], [lean * 20 + 44, 66], [lean * 20 + 100, 84]]
    it.way = { ways: [{ half: it.course.half, pts: [...pts.slice(0, -1), ...through([end, ...on.map(([x, z]): Spot => [end[0] + s * x, end[1] + z])])] }], swells: [] }
    return
  }

  const near = nearRoad(it)
  const start = (to: number): Spot[] => {
    const n = Math.max(1, Math.ceil((to - 2.4) / 0.8))
    return Array.from({ length: n + 1 }, (_, i): Spot => {
      const z = 2.4 + ((to - 2.4) * i) / n
      return [near(z), z]
    })
  }
  const course = (spots: Spot[]): Course => ({ half: ROAD_HALF, pts: spots })
  if (gateAt) {
    // Straight in at the gate.
    const t = Math.min(12, gateAt[1] * 0.4)
    const [dx, dz] = [gateAt[0] - near(t), gateAt[1] - t]
    const sin = wall!.ring ? Math.sin(wall!.th) : 0
    it.way = { ways: [course([...start(t).slice(0, -1), ...through([[near(t), t], [near(t) + dx * 0.3 - sin * 2, t + dz * 0.4], [gateAt[0] - sin * 5, gateAt[1] - 5], gateAt])])], swells: [] }
    return
  }

  // It goes on as it is as far as anything that stands on it or across it.
  const tied = Math.max(0, ...items.filter((i) => !i.gone && !i.host && ((i.tie?.to === 'road' && i.on === 'none') || ['gatehouse', 'gateway', 'farm-gate', 'overpass'].includes(i.p.part)) && Math.abs(i.X - near(i.z)) < 4).map((i) => i.z + 2))
  const land = w.cliffs.length ? 'cliffs' : set.backdrop === 'mountains' || items.some((i) => i.p.part === 'mountains') ? 'mountains' : set.backdrop === 'forest' ? 'forest' : items.some((i) => i.p.part === 'hills') ? 'hills' : 'plain'
  const squeezed = limit < 60
  const asked = wish.names?.filter((n) => !squeezed || 'near' in KINDS[n] || n === 'fork')
  const names = asked?.length ? asked : squeezed ? (['turn'] as Name[]) : (Object.keys(SUITS[land]) as Name[])
  // A signpost points somewhere: often the road forks there.
  if (!wish.names && !squeezed && items.some((i) => i.p.part === 'signpost' && !i.gone)) names.push('fork')
  // Too tall or too wide to see past, in the picture.
  const px = (X: number, z: number): number => CARD_W / 2 + (X * set.cam.F) / z
  const tall = about.filter((i) => i.z > 5).map((i) => boxOf(set, i)).filter((b) => b.h > 2)
  let best: { cost: number; way: Way } | undefined
  for (const name of new Set(names)) {
    // Drawn by lot, each as likely as it suits the land; what is in the way counts for more.
    const lot = Math.log(SUITS[land][name] ?? 1) - Math.log(-Math.log(0.02 + r() * 0.96))
    for (const s of [-1, 1] as const) {
      for (const from of [11, 14, 18]) {
        const luck = r()
        if (wish.side && s !== wish.side && name !== 'fork') continue
        const kind: Kind = KINDS[name]
        const reach = kind.on[kind.on.length - 1][1]
        const t = squeezed ? Math.max(4, Math.min(from, limit - 7)) : Math.max(from, tied)
        const deep = squeezed ? Math.min(1, Math.max(0.12, (limit - t) / reach)) : 1
        const at: Spot = [near(t), t]
        const line = (on: Spot[]): Spot[] => through([[near(t - 2), t - 2], at, ...on.map(([x, z]): Spot => [at[0] + s * x, t + z * deep])]).filter(([, z]) => z > t - 0.01)
        const ways = [course([...start(t).slice(0, -1), ...line(kind.on)])]
        if (kind.more) ways.push(course(line(kind.more)))
        const swells = (kind.swells ?? []).map(([x, z, rx, rz, h]): Swell => [at[0] + s * x, t - 14 + z, rx, rz, h])
        // What stands in its way, and what hides it.
        let [hit, hid, all] = [0, 0, 0]
        for (const { pts } of ways)
          for (const [X, z] of pts) {
            if (z < t - 1 || Math.abs(X) > halfView(set, z)) continue
            if (boxes.some((b) => X > b.x0 - 1.8 && X < b.x1 + 1.8 && z > b.z0 - 1.8 && z < b.z1 + 1.8)) hit++
            if (z > 70) continue
            all++
            if (tall.some((b) => b.z0 < z && px(X, z) > px(b.x0, b.z0) && px(X, z) < px(b.x1, b.z0))) hid++
          }
        const cost = Math.min(12, hit) * 1.2 + Math.max(0, hid / Math.max(1, all) - 0.15) * 3 - luck * 0.8 - lot * 1.3
        if (!best || cost < best.cost) best = { cost, way: { ways, swells, kind: `${name} ${s < 0 ? 'left' : 'right'}` } }
      }
    }
  }
  if (!best) return
  if (wish.cross) {
    // The other road comes from nearer us on one side and goes off further away on the other.
    const lean = r() < 0.5 ? -1 : 1
    const free = (q: number): boolean => !boxes.some((b) => b.z0 < q + 3 && b.z1 > q - 3 && b.x1 > -halfView(set, q) && b.x0 < halfView(set, q))
    const z = Math.min(limit - 1, [11, 12.5, 10, 14, 17].find(free) ?? 11)
    best.way.ways.push(course(through([[-24, z - 5.2], [-10, z - 1.8], [0, z], [9, z + 1.2], [22, z + 6], [44, z + 11]].map(([x, zz]): Spot => [lean * x + near(z), Math.max(3, zz)]))))
  }
  it.way = best.way
}
