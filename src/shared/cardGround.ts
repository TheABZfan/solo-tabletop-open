import { CARD_W, INK, K, P, clamp, f, inkC, inkW, mix, poly, raw, rng, shade, tint, type Ctx, type Pt } from './cardDraw'
import { snowCap, sunSide } from './cardRich'
import { boxOf, cornersOf, halfView, inTheRow, midOf, standing } from './cardSpace'
import type { Sky } from './cardSky'
import { stoneSize, type Item, type Setting } from './cardTypes'
import type { CardPart } from './places'

/**
 * The ground of a scene card (2026-12-23, the GM's own wish list): patches of frost, snow, grass, mud, leaves and sand with
 * a neat or a soft edge, plants that grow where they are asked for, single stones, and the shadows things throw.
 */

const path = (pts: Pt[]): string => `M${pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' L')} Z`

// ---------------------------------------------------------------- patches of ground

export type GroundKind = 'frost' | 'snow' | 'grass' | 'mud' | 'leaves' | 'sand' | 'ash' | 'scorched' | 'embers'
const GROUNDS: Record<GroundKind, string> = { frost: '#d3e0e8', snow: '#eef1f6', grass: '#6c8f3a', mud: '#6a5038', leaves: '#9a6632', sand: '#d8c596', ash: '#8f8a83', scorched: '#3b322a', embers: '#2c2320' }

/** A piece of ground of its own kind, in metres. */
export interface Patch {
  kind: GroundKind
  col: string
  x0: number
  x1: number
  z0: number
  z1: number
  sharp: boolean
}

/** The patches the GM asked for. With no side one goes right across, with no depth from the front to the back. */
export function patchesOf(set: Setting, items: Item[]): Patch[] {
  const list = items.filter((i) => i.p.part === 'ground')
  const centre = list.some((i) => i.p.side === 'centre')
  const [a, b, end] = set.kind === 'open' ? [9.75, 17.5, 26] : set.kind === 'street' ? [9.25, 16.25, set.deep] : [set.deep / 3 + 2, (set.deep / 3) * 2 + 0.8, set.deep]
  const [lo, hi] = set.kind === 'open' ? [-60, 60] : [set.docks ? -1.5 : -set.half, set.half]
  // Left and right meet in the middle, unless something else lies there.
  const mid = centre ? Math.min(3.4, set.half * 0.4) : 0
  return list.map(({ p }) => {
    const kind = (Object.keys(GROUNDS) as GroundKind[]).find((k) => (p.style ?? '').toLowerCase().startsWith(k.replace('leaves', 'lea'))) ?? (/ic[ey]|rime/.test(p.style ?? '') ? 'frost' : /burn|char|scorch|soot/i.test(p.style ?? '') ? 'scorched' : 'grass')
    const [z0, z1] = p.depth === 'front' ? [1.5, a] : p.depth === 'middle' ? [a, b] : p.depth === 'back' ? [b, end] : [1.5, end]
    const [x0, x1] = p.side === 'left' ? [lo, -mid] : p.side === 'right' ? [mid, hi] : p.side === 'centre' ? [-mid, mid] : [lo, hi]
    return { kind, col: p.color ?? GROUNDS[kind], x0, x1, z0, z1, sharp: p.edge === 'sharp' }
  })
}

/** The last patch laid at a spot, or none. */
export const patchAt = (patches: Patch[], X: number, z: number): Patch | undefined => patches.filter((p) => X >= p.x0 && X <= p.x1 && z >= p.z0 && z <= p.z1).pop()

/** An uneven line: the same for both patches that share it. */
const uneven = (u: number, line: number): number => Math.sin(u * 0.9 + line * 1.7) * 0.5 + Math.sin(u * 2.3 + line * 3.1) * 0.3 + Math.sin(u * 5.3 + line) * 0.2

/** The outline of a patch in the picture, `grow` metres larger all round. */
function outline(c: Ctx, set: Setting, q: Patch, grow = 0): Pt[] {
  const amount = q.sharp ? 0.1 : 0.55
  const open = set.kind === 'open'
  // The sides of the picture, of a street and of a room are no edges of its own.
  const wall = (x: number): boolean => Math.abs(x) >= (open ? 50 : set.half - 0.01)
  const pts: Pt[] = []
  const along = (z: number, from: number, to: number, out: number): void => {
    const lim = open ? halfView(set, z) * 1.1 + 1 : 99
    const [a, b] = [clamp(from, -lim, lim), clamp(to, -lim, lim)]
    const loose = z > 1.6 && z < (open ? 25.9 : set.deep - 0.1)
    for (let i = 0; i <= 44; i++) {
      const X = a + ((b - a) * i) / 44
      pts.push(P(c, X, 0.004, Math.max(1.5, z + (loose ? uneven(X, z) * amount * (z / 10) + out * grow : 0))))
    }
  }
  const up = (x: number, from: number, to: number, out: number): void => {
    for (let i = 0; i <= 26; i++) {
      // Close together in front, where a metre is wide.
      const t = i / 26
      const z = from * (to / from) ** t
      const lim = open ? halfView(set, z) * 1.1 + 1 : 99
      pts.push(P(c, clamp(x + (wall(x) ? 0 : uneven(z, x + 9) * amount + out * grow), -lim, lim), 0.004, z))
    }
  }
  along(q.z0, q.x0, q.x1, -1)
  up(q.x1, q.z0, q.z1, 1)
  along(q.z1, q.x1, q.x0, 1)
  up(q.x0, q.z1, q.z0, -1)
  return pts
}

const blades = (c: Ctx, X: number, z: number, l: number, col: string): string => {
  const [x, y] = P(c, X, 0, z)
  const h = l * K(c, z)
  return `<path d="M${f(x)},${f(y)} q${f(-h * 0.1)},${f(-h * 0.6)} ${f(-h * 0.45)},${f(-h)} M${f(x)},${f(y)} q${f(h * 0.02)},${f(-h * 0.7)} ${f(h * 0.08)},${f(-h * 1.25)} M${f(x)},${f(y)} q${f(h * 0.15)},${f(-h * 0.5)} ${f(h * 0.5)},${f(-h * 0.85)}" stroke="${col}" stroke-width="${f(clamp(0.022 * K(c, z), 0.6, 2.4))}" fill="none" stroke-linecap="round"/>`
}

/** What lies on the patch and gives it away: ripples, puddles, fallen leaves, rimed grass. */
function strewn(c: Ctx, set: Setting, q: Patch, r: () => number): string {
  const out: string[] = []
  const lie = (z: number, w: number, X: number, col: string, o: number, flat = 0.1): void => {
    const [x, y] = P(c, X, 0, z)
    const k = K(c, z)
    out.push(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(w * k)}" ry="${f(Math.max(0.5, w * k * flat))}" fill="${col}" opacity="${o}"/>`)
  }
  const [z0, z1] = [Math.max(q.z0, set.kind === 'room' ? 2.6 : 4.4), q.z1]
  // As many to the picture's height everywhere: most of what is seen lies near.
  const spot = (): [number, number] => {
    const z = 1 / (1 / z1 + r() * (1 / z0 - 1 / z1))
    const lim = set.kind === 'open' ? halfView(set, z) * 1.05 : set.half
    const [a, b] = [Math.max(q.x0, -lim), Math.min(q.x1, lim)]
    return [a + r() * Math.max(0, b - a), z]
  }
  const share = clamp((1 / z0 - 1 / z1) * 8 * (Math.min(q.x1, 8) - Math.max(q.x0, -8)) / 16, 0.12, 1.2)
  const many = (n: number, run: (X: number, z: number) => void): void => {
    const at = Array.from({ length: Math.round(n * share) }, spot).filter(([X, z]) => X > q.x0 && X < q.x1 && z < q.z1).sort((a, b) => b[1] - a[1])
    for (const [X, z] of at) run(X, z)
  }
  const pale = mix(q.col, '#ffffff', 0.55)
  /** A crumb of burnt wood, or one that still glows. */
  const cinder = (X: number, z: number, col: string, size = 1): void => {
    const [x, y] = P(c, X, 0, z)
    const l = clamp((0.03 + r() * 0.06) * size * K(c, z), 0.7, 9)
    out.push(`<path d="M${f(x - l)},${f(y)} l${f(l * 0.8)},${f(-l * 0.6)} l${f(l * 1.1)},${f(l * 0.4)} l${f(-l * 0.7)},${f(l * 0.6)} Z" fill="${col}"/>`)
  }
  switch (q.kind) {
    case 'frost':
      many(34, (X, z) => lie(z, 0.6 + r() * 1.6, X, r() < 0.5 ? pale : shade(q.col, 0.86), 0.4))
      many(330, (X, z) => out.push(blades(c, X, z, 0.08 + r() * 0.13, r() < 0.6 ? mix(q.col, '#ffffff', 0.7) : shade(q.col, 0.68))))
      many(60, (X, z) => {
        const [x, y] = P(c, X, 0, z)
        const l = 0.045 * K(c, z)
        out.push(`<path d="M${f(x - l)},${f(y)} h${f(l * 2)} M${f(x)},${f(y - l)} v${f(l * 2)}" stroke="#ffffff" stroke-width="0.9" opacity="0.85"/>`)
      })
      break
    case 'snow':
      many(46, (X, z) => {
        const w = 0.7 + r() * 1.8
        lie(z - 0.12, w, X, shade(q.col, 0.84), 0.45, 0.12)
        lie(z, w * 0.95, X - 0.05 * sunSide(c), pale, 0.8, 0.12)
      })
      many(26, (X, z) => out.push(blades(c, X, z, 0.1 + r() * 0.1, '#a89c78')))
      break
    case 'grass':
      many(30, (X, z) => lie(z, 0.8 + r() * 2, X, r() < 0.5 ? shade(q.col, 0.82) : mix(q.col, '#e0e070', 0.3), 0.32))
      many(430, (X, z) => out.push(blades(c, X, z, 0.12 + r() * 0.17, r() < 0.5 ? shade(q.col, 0.66) : mix(q.col, '#e8e88a', 0.35))))
      break
    case 'mud':
      many(40, (X, z) => lie(z, 0.5 + r() * 1.6, X, r() < 0.5 ? shade(q.col, 0.74) : mix(q.col, '#b09070', 0.35), 0.4))
      // Standing water that takes the sky, and prints of boots and hooves.
      many(13, (X, z) => {
        const w = 0.4 + r() * 0.9
        lie(z, w * 1.12, X, shade(q.col, 0.6), 0.9, 0.13)
        lie(z, w, X, mix(c.haze, q.col, 0.3), 0.85, 0.12)
      })
      many(90, (X, z) => lie(z, 0.09, X, shade(q.col, 0.55), 0.7, 0.35))
      break
    case 'leaves':
      many(26, (X, z) => lie(z, 0.7 + r() * 1.6, X, shade(q.col, 0.76), 0.4))
      many(620, (X, z) => {
        const [x, y] = P(c, X, 0, z)
        const l = (0.075 + r() * 0.05) * K(c, z)
        const col = ['#b8452a', '#d07a2c', '#d8a63a', '#8a5a2c', '#a8662e', '#c89a4a'][Math.floor(r() * 6)]
        out.push(`<path d="M${f(x - l)},${f(y)} q${f(l * 0.8)},${f(-l * 0.75)} ${f(l * 2)},${f(-l * 0.1)} q${f(-l * 0.9)},${f(l * 0.65)} ${f(-l * 2)},${f(l * 0.1)} Z" fill="${mix(col, q.col, 0.2)}" stroke="${INK}" stroke-width="${f(clamp(l * 0.07, 0.25, 0.7))}" transform="rotate(${f((r() - 0.5) * 70)} ${f(x)} ${f(y)})"/>`)
      })
      break
    case 'sand':
      many(34, (X, z) => lie(z, 0.8 + r() * 2, X, r() < 0.5 ? shade(q.col, 0.86) : pale, 0.35))
      many(80, (X, z) => {
        const [x, y] = P(c, X, 0, z)
        const l = (0.4 + r() * 0.7) * K(c, z)
        out.push(`<path d="M${f(x - l)},${f(y)} q${f(l * 0.5)},${f(-l * 0.07)} ${f(l)},0 t${f(l)},0" fill="none" stroke="${shade(q.col, 0.74)}" stroke-width="${f(clamp(0.02 * K(c, z), 0.6, 1.8))}" opacity="0.55" stroke-linecap="round"/>`)
      })
      many(30, (X, z) => lie(z, 0.05, X, shade(q.col, 0.6), 0.8, 0.5))
      break
    case 'ash':
      many(44, (X, z) => lie(z, 0.6 + r() * 1.7, X, r() < 0.5 ? shade(q.col, 0.76) : pale, 0.35))
      many(90, (X, z) => cinder(X, z, r() < 0.7 ? '#2a2420' : '#57504a'))
      break
    case 'scorched':
    case 'embers':
      many(44, (X, z) => lie(z, 0.6 + r() * 1.8, X, r() < 0.6 ? '#17120f' : '#6a6058', 0.36))
      many(q.kind === 'scorched' ? 170 : 50, (X, z) => out.push(blades(c, X, z, 0.05 + r() * 0.09, r() < 0.6 ? '#1c1613' : '#5a4a38')))
      many(70, (X, z) => cinder(X, z, '#17120f'))
      many(q.kind === 'embers' ? 170 : 14, (X, z) => cinder(X, z, r() < 0.6 ? '#ff6a22' : '#ffc05a', 0.6))
  }
  return out.join('')
}

/** Lay the patches down, in the order given. */
export function drawPatches(c: Ctx, set: Setting, patches: Patch[], seed: number): void {
  patches.forEach((q, i) => {
    const r = rng(seed ^ (0x2f6e2b1 + i * 7919))
    const col = set.kind === 'open' ? q.col : tint(c, q.col, (Math.max(3, q.z0) + q.z1) / 2)
    const id = `gp${i}${c.id}`
    // Over cobbles or boards it lies thin.
    const o = set.kind === 'open' ? 1 : q.kind === 'frost' ? 0.6 : 0.88
    // Stops where the houses, the walls and the picture stop.
    const soft = !q.sharp
    const shape = path(outline(c, set, q))
    raw(c, `<clipPath id="${id}"><path d="${soft ? path(outline(c, set, q, -0.12)) : shape}"/></clipPath>`)
    raw(
      c,
      (soft ? `<path d="${path(outline(c, set, q, 0.4))}" fill="${col}" opacity="${f(o * 0.4)}" filter="url(#blur1${c.id})"/>` : '') +
        `<path d="${shape}" fill="${col}" opacity="${o}"${soft ? ` filter="url(#blur1${c.id})"` : ''}/>` +
        (set.kind === 'open' ? `<g clip-path="url(#${id})"><rect x="0" y="${f(P(c, 0, 0, 26)[1])}" width="${CARD_W}" height="400" fill="url(#near${c.id})" opacity="0.8"/></g>` : '')
    )
    raw(c, `<g${q.sharp ? ` clip-path="url(#${id})"` : ''}>${strewn(c, set, { ...q, col }, r)}</g>`)
  })
}

/** Frost, snow and leaves lie on a road too, thinner: `road` is its outline. */
export function onTheRoad(c: Ctx, set: Setting, patches: Patch[], road: Pt[][], seed: number): void {
  patches.forEach((q, i) => {
    if (!['frost', 'snow', 'leaves'].includes(q.kind)) return
    const id = `gr${i}${c.id}`
    const marks = q.kind === 'leaves' ? strewn(c, set, q, rng(seed ^ (0x7a3d11 + i))) : ''
    raw(
      c,
      `<clipPath id="${id}">${road.map((q) => `<path d="${path(q)}"/>`).join('')}</clipPath><g clip-path="url(#${id})"><path d="${path(outline(c, set, q))}" fill="${q.col}" opacity="${q.kind === 'snow' ? 0.78 : q.kind === 'frost' ? 0.5 : 0.25}"${q.sharp ? '' : ` filter="url(#blur1${c.id})"`}/>${marks ? `<g opacity="0.8">${marks}</g>` : ''}</g>`
    )
  })
}

// ---------------------------------------------------------------- plants

const PETALS = ['#f2ead0', '#e8c84a', '#c88ab0', '#b8a0e0', '#e08a6a']

/** One clump of flowers, tall grass, mushrooms, ferns or a bush. */
export function plant(c: Ctx, p: CardPart, X: number, z: number): void {
  const r = c.r
  const [x, y] = P(c, X, 0, z)
  const k = K(c, z)
  const ink = inkC(c, z)
  const own = (d: string): string => {
    const col = mix(d, c.haze, clamp((z - 8) / 60, 0, 0.45))
    return c.snow ? mix(col, '#eef2f8', 0.45) : col
  }
  const out: string[] = []
  const stroke = (d: string, col: string, w: number): void => void out.push(`<path d="${d}" fill="none" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round"/>`)
  switch (p.part) {
    case 'flowers': {
      const green = own('#56722f')
      const petal = own(p.color ?? PETALS[Math.floor(r() * PETALS.length)])
      const n = 3 + Math.floor(r() * 3)
      for (let i = 0; i < n; i++) {
        const [dx, h] = [(i - (n - 1) / 2) * 0.09 * k + (r() - 0.5) * 0.05 * k, (0.2 + r() * 0.16) * k]
        const lean = (r() - 0.5) * 0.08 * k
        stroke(`M${f(x + dx * 0.5)},${f(y)} Q${f(x + dx * 0.6)},${f(y - h * 0.6)} ${f(x + dx + lean)},${f(y - h)}`, green, clamp(0.02 * k, 0.6, 2))
        stroke(`M${f(x + dx * 0.5)},${f(y)} q${f(dx * 0.8 + 0.03 * k)},${f(-h * 0.35)} ${f(dx + 0.05 * k)},${f(-h * 0.42)}`, green, clamp(0.025 * k, 0.6, 2.4))
        const s = Math.max(1.1, 0.045 * k)
        const [fx, fy] = [x + dx + lean, y - h]
        if (s < 1.8) out.push(`<circle cx="${f(fx)}" cy="${f(fy)}" r="${f(s)}" fill="${petal}"/>`)
        else {
          for (let j = 0; j < 5; j++) {
            const a = (j / 5) * 6.283 + r()
            out.push(`<ellipse cx="${f(fx + Math.cos(a) * s * 0.75)}" cy="${f(fy + Math.sin(a) * s * 0.6)}" rx="${f(s * 0.6)}" ry="${f(s * 0.5)}" fill="${petal}" stroke="${shade(petal, 0.6)}" stroke-width="0.5"/>`)
          }
          out.push(`<circle cx="${f(fx)}" cy="${f(fy)}" r="${f(s * 0.42)}" fill="${mix(petal, p.color === '#e8c84a' ? '#7a4a20' : '#e0a828', 0.8)}"/>`)
        }
      }
      break
    }
    case 'tall-grass': {
      const col = own(p.color ?? '#7d8f3e')
      for (let i = 0; i < 13; i++) {
        const dx = (r() - 0.5) * 0.4 * k
        const h = (0.45 + r() * 0.45) * k
        const lean = (r() - 0.35) * 0.3 * k
        const shadeOf = r()
        stroke(`M${f(x + dx)},${f(y)} Q${f(x + dx + lean * 0.15)},${f(y - h * 0.65)} ${f(x + dx + lean)},${f(y - h)}`, shadeOf < 0.45 ? shade(col, 0.66) : shadeOf < 0.8 ? col : mix(col, '#f0e8a0', 0.45), clamp(0.026 * k, 0.6, 2.6))
        if (r() < 0.3) stroke(`M${f(x + dx + lean * 0.8)},${f(y - h * 0.88)} L${f(x + dx + lean)},${f(y - h)}`, mix(col, '#d8b878', 0.7), clamp(0.05 * k, 1, 4.5))
      }
      break
    }
    case 'mushrooms': {
      const cap = own(p.color ?? '#a8543a')
      const single = p.arrange !== undefined || p.count !== undefined
      const n = single ? 1 : 2 + Math.floor(r() * 3)
      for (let i = 0; i < n; i++) {
        const s = (single ? 1.15 : 0.7 + r() * 0.6) * 0.13 * k
        const [mx, my] = [x + (single ? 0 : (i - (n - 1) / 2) * 0.2 * k), y + (single ? 0 : r() * 0.04 * k)]
        const w = Math.max(0.7, inkW(c, z) * 0.6)
        out.push(`<path d="M${f(mx - s * 0.24)},${f(my)} L${f(mx - s * 0.17)},${f(my - s * 0.9)} L${f(mx + s * 0.17)},${f(my - s * 0.9)} L${f(mx + s * 0.24)},${f(my)} Z" fill="${own('#e6dcc4')}" stroke="${ink}" stroke-width="${f(w)}"/>`)
        out.push(`<path d="M${f(mx - s * 0.8)},${f(my - s * 0.75)} Q${f(mx - s * 0.72)},${f(my - s * 1.65)} ${f(mx)},${f(my - s * 1.7)} Q${f(mx + s * 0.72)},${f(my - s * 1.65)} ${f(mx + s * 0.8)},${f(my - s * 0.75)} Q${f(mx)},${f(my - s * 0.55)} ${f(mx - s * 0.8)},${f(my - s * 0.75)} Z" fill="${cap}" stroke="${ink}" stroke-width="${f(w)}"/>`)
        if (s > 4) for (const [u, v] of [[-0.35, 1.1], [0.1, 1.4], [0.4, 1.02]]) out.push(`<ellipse cx="${f(mx + u * s)}" cy="${f(my - v * s)}" rx="${f(s * 0.12)}" ry="${f(s * 0.09)}" fill="${mix(cap, '#fff6e4', 0.75)}"/>`)
      }
      break
    }
    case 'ferns': {
      const col = own(p.color ?? '#4f7a35')
      const n = 7
      for (let i = 0; i < n; i++) {
        const a = -0.98 + (1.96 * i) / (n - 1) + (r() - 0.5) * 0.15
        const l = (0.5 + r() * 0.2) * k
        // An arching frond: its rib, and leaflets that shorten to the tip.
        const at = (t: number): Pt => [x + Math.sin(a) * l * t, y - (Math.cos(a) * 0.55 + 0.45) * l * (t * 1.35 - t * t * 0.75) * 1.25]
        const c1 = i % 2 ? shade(col, 0.72) : mix(col, '#d8e080', 0.2)
        let d = `M${f(x)},${f(y)}`
        for (let t = 0.2; t <= 1.001; t += 0.2) d += ` L${f(at(t)[0])},${f(at(t)[1])}`
        stroke(d, c1, clamp(0.018 * k, 0.6, 1.8))
        let leaf = ''
        for (let t = 0.22; t < 1; t += 0.11) {
          const [fx, fy] = at(t)
          const s = (1.08 - t) * 0.15 * k
          leaf += `M${f(fx)},${f(fy)} l${f(s * 0.8)},${f(s * 0.45)} M${f(fx)},${f(fy)} l${f(-s * 0.8)},${f(s * 0.4)} `
        }
        stroke(leaf, c1, clamp(0.036 * k, 0.7, 3))
      }
      break
    }
    default: {
      // A bush: a low heap of leaves, lit from the sun's side.
      const col = own(p.color ?? '#54702f')
      const s = sunSide(c)
      const big = 0.85 + r() * 0.35
      const heap = Array.from({ length: 9 }, (_, i): [number, number, number] => {
        const u = -1 + (2 * i) / 8
        return [x + u * 0.5 * big * k, y - (0.24 + (1 - u * u) * 0.38 + (r() - 0.5) * 0.1) * big * k, (0.24 + r() * 0.08) * big * k]
      })
      // Lower leaves in front, down to the ground.
      for (const u of [-0.32, 0.04, 0.36]) heap.push([x + u * big * k, y - (0.27 + r() * 0.06) * big * k, (0.24 + r() * 0.05) * big * k])
      const rough = ([bx, by, br]: [number, number, number]): string => {
        const pts = Array.from({ length: 11 }, (_, j): Pt => [bx + Math.cos((j / 11) * 6.283) * br * (0.88 + r() * 0.22), by + Math.sin((j / 11) * 6.283) * br * (0.88 + r() * 0.22)])
        return path(pts)
      }
      const foot = `M${f(x - 0.62 * big * k)},${f(y - 0.2 * big * k)} L${f(x - 0.5 * big * k)},${f(y)} L${f(x + 0.5 * big * k)},${f(y)} L${f(x + 0.62 * big * k)},${f(y - 0.2 * big * k)} Z`
      const shapes = heap.map(rough)
      out.push(`<g fill="${ink}" stroke="${ink}" stroke-width="${f(inkW(c, z) * 1.7)}" stroke-linejoin="round"><path d="${foot}"/>${shapes.map((d) => `<path d="${d}"/>`).join('')}</g><path d="${foot}" fill="${shade(col, 0.55)}"/>`)
      heap.forEach(([bx, by, br], i) => {
        const t = clamp(0.5 + (((bx - x) * s) / k) * 0.6 + (y - by) / k - 0.55, 0, 1)
        const base = mix(shade(col, 0.66), mix(col, '#f0e27a', 0.28), t)
        out.push(`<path d="${shapes[i]}" fill="${base}"/>`)
        for (let j = 0; j < 7; j++) {
          const [lx, ly, l] = [bx + (r() - 0.5) * br * 1.5, by + (r() - 0.5) * br * 1.4, br * 0.24]
          out.push(`<path d="M${f(lx - l)},${f(ly)} q${f(l * 0.6)},${f(-l * 0.9)} ${f(l * 1.6)},${f(-l * 0.1)}" fill="none" stroke="${r() < 0.5 ? mix(base, '#f0e88a', 0.35) : shade(base, 0.68)}" stroke-width="${f(clamp(br * 0.06, 0.6, 2))}" stroke-linecap="round"/>`)
        }
        if (c.snow && by < y - 0.45 * big * k) out.push(`<ellipse cx="${f(bx)}" cy="${f(by - br * 0.6)}" rx="${f(br * 0.8)}" ry="${f(br * 0.32)}" fill="#f2f5fb"/>`)
      })
    }
  }
  raw(c, out.join(''))
}

// ---------------------------------------------------------------- a stone

/** One stone, the size of a loaf, knee-high or a boulder: no two alike. */
export function drawStone(c: Ctx, it: Item): void {
  const { X, z, p } = it
  const [w, h] = stoneSize(p)
  const r = c.r
  const col = tint(c, shade(p.color ?? '#8d877b', 0.94 + r() * 0.12), z)
  const s = sunSide(c)
  const [x, y] = P(c, X, 0, z)
  const k = K(c, z)
  const m = (u: number, v: number): Pt => [x + u * w * k, y - v * h * k]
  // Round the top from left to right, uneven, with a flat foot that sits in the grass.
  const top = [[-0.5, 0.02], [-0.47, 0.38], [-0.3, 0.76], [-0.05, 0.97], [0.22, 0.9], [0.42, 0.55], [0.5, 0.04]].map(([u, v]): Pt => m(u + (r() - 0.5) * 0.09, Math.max(0, v + (r() - 0.5) * 0.12)))
  poly(c, [...top, m(0.2, -0.04), m(-0.24, -0.04)], col, z)
  // The top takes the light; the side away from the sun lies in shade.
  const ridge = [m(-0.34, 0.6), m(-0.04, 0.66 + r() * 0.08), m(0.3, 0.56)]
  raw(c, `<path d="${path([top[1], top[2], top[3], top[4], top[5], ridge[2], ridge[1], ridge[0]])}" fill="${mix(col, '#fffbe8', 0.32)}" opacity="0.75"/>`)
  const dark = s > 0 ? [top[0], top[1], ridge[0], m(-0.12, 0.3), m(-0.16, 0)] : [top[6], top[5], ridge[2], m(0.14, 0.3), m(0.18, 0)]
  raw(c, `<path d="${path(dark)}" fill="${shade(col, 0.62)}" opacity="0.6"/>`)
  const u = (r() - 0.5) * 0.3
  raw(c, `<path d="M${m(u, 0.62).map(f).join(',')} L${m(u + 0.05, 0.4).map(f).join(',')} L${m(u - 0.02, 0.22).map(f).join(',')}" fill="none" stroke="${shade(col, 0.55)}" stroke-width="${f(Math.max(0.6, inkW(c, z) * 0.5))}" stroke-linecap="round"/>`)
  if (c.snow) snowCap(c, top[1], top[5], h * 0.4 * k)
  if (it.tie?.to !== 'road') raw(c, [-0.46, 0.12, 0.42].map((q) => blades(c, X + q * w, z - 0.03, Math.min(0.1, h * 0.28) + r() * 0.05, tint(c, c.snow ? '#a89c78' : '#55652f', z))).join(''))
}

// ---------------------------------------------------------------- shadows

/** How the light falls: metres of shadow for a metre of height, across and away from the eye. Null when nothing throws one. */
export interface Rays {
  dx: number
  dz: number
  o: number
}

/** Where the sun (or the moon) stands says where the shadows fall; the GM can turn them round, as a clue. */
export function raysOf(c: Ctx, set: Setting, items: Item[], sky: Sky, mode: 'away' | 'toward' | 'none' | undefined): Rays | null {
  if (set.kind === 'room' || mode === 'none') return null
  const lamp = items.find((i) => i.p.part === (c.time === 'night' ? 'moon' : 'sun'))
  // Under cloud there is no light to throw them, unless the picture shows it or the GM asks for them.
  if (!sky.lamp && !lamp && !mode) return null
  const x = sky.lamp?.x ?? (c.time === 'dawn' ? 220 : 780)
  const across = (x - 500) / set.cam.F
  const long = { dawn: 1.2, day: 0.6, dusk: 1.2, night: 0.8 }[c.time] / Math.hypot(across, 1)
  const turn = mode === 'toward' ? 1 : -1
  return { dx: across * long * turn, dz: long * turn, o: { dawn: 0.36, day: 0.31, dusk: 0.42, night: 0.42 }[c.time] * (sky.base === 'clear' ? { smoky: 0.5, dusty: 0.6, city: 0.85 }[sky.air as string] ?? 1 : 0.65) }
}

/** Longest shadow there is, in metres: beyond this it only darkens the whole ground. */
const LONGEST = 11
const SLIM: Partial<Record<CardPart['part'], number>> = { signpost: 0.12, lantern: 0.12, banner: 0.3, gallows: 0.5, statue: 0.45, windmill: 1.9, well: 0.9, rack: 0.7 }

/** The pieces of a thing's shadow on the ground, as outlines. `limbs` are a bare tree's branches as they are drawn. */
export function shadowOf(c: Ctx, set: Setting, it: Item, rays: Rays, form: { height: number; kind: string; limbs: [number, number, number, number, number][] } | null): string[] {
  const h = form ? form.height : boxOf(set, it).h
  const cut = Math.min(1, LONGEST / Math.max(0.1, h * Math.hypot(rays.dx, rays.dz)))
  const [dx, dz] = [rays.dx * cut, rays.dz * cut]
  const lim = set.kind === 'street' ? set.half : 200
  /** A point of the thing, u to the right and v up, where its shadow falls; `d` metres further off. */
  const g = (u: number, v: number, d = 0): Pt => P(c, clamp(it.X + u + dx * v, set.docks ? -1.5 : -lim, lim), 0, clamp(it.z + d + dz * v, 1.7, 40))
  const blob = (v: number, ru: number, rv: number): string => path(Array.from({ length: 18 }, (_, i) => g(Math.cos((i / 18) * 6.283) * ru * (i % 2 ? 1 : 0.9), v + Math.sin((i / 18) * 6.283) * rv * (i % 2 ? 1 : 0.92))))
  if (form) {
    const H = form.height
    const trunk = path([g(-0.034 * H, 0), g(0.034 * H, 0), g(0.026 * H, H * 0.6), g(-0.026 * H, H * 0.6)])
    if (form.kind === 'bare') return form.limbs.map(([u, v, u1, v1, w]) => path([g(u - w, v), g(u + w, v), g(u1 + w * 0.6, v1), g(u1 - w * 0.6, v1)]))
    if (form.kind === 'pine') return [trunk, path([...[0.1, 0.3, 0.5, 0.7].flatMap((t): Pt[] => [g(-(0.25 - t * 0.24) * H, t * H), g(-(0.15 - t * 0.15) * H, (t + 0.17) * H)]), g(0, H), ...[0.7, 0.5, 0.3, 0.1].flatMap((t): Pt[] => [g((0.15 - t * 0.15) * H, (t + 0.17) * H), g((0.25 - t * 0.24) * H, t * H)])])]
    return [trunk, blob(H * 0.7, H * 0.36, H * 0.3), blob(H * 0.6, H * 0.3, H * 0.2)]
  }
  // Anything else: its foot and its top, and the ground between them.
  const slim = SLIM[it.p.part]
  const mid = midOf(set, it)
  const foot: [number, number][] = slim ? [-slim, slim].flatMap((u): [number, number][] => [[u, mid - 0.1], [u, mid + 0.1]]) : cornersOf(set, it)
  const top = ['building', 'tent', 'haystack', 'stone', 'barricade'].includes(it.p.part) ? 0.35 : 0.9
  const cu = foot.reduce((n, [u]) => n + u, 0) / 4
  const corners = foot.flatMap(([u, d]): Pt[] => [g(u, 0, d), g(cu + (u - cu) * top, h, d), g(u, h * 0.62, d)])
  return [path(hull(corners))]
}

/** The outline round a set of points. */
export function hull(pts: Pt[]): Pt[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const turn = (o: Pt, a: Pt, b: Pt): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: Pt[]): Pt[] => {
    const out: Pt[] = []
    for (const q of list) {
      while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop()
      out.push(q)
    }
    return out.slice(0, -1)
  }
  return [...half(p), ...half(p.reverse())]
}

/** Does a thing throw a long shadow on the ground? (Not on a hill, on the water or on a table.) */
export const throwsShadow = (set: Setting, it: Item): boolean => standing(it) && !inTheRow(set, it) && !it.host && !it.afloat && !((it.e ?? 0) > 0) && !['crops', 'fence', 'boat', 'flowers', 'tall-grass', 'campfire', 'steps'].includes(it.p.part)
