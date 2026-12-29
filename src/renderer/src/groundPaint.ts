import { paintHeights, type RaisedArea } from './heightPaint'
import type { MapPoint, Shape } from '../../shared/scene'
import { parseCell } from '../../shared/grid'
import { corner, seenOver } from '../../shared/sight'
import { TERRAIN, touching } from '../../shared/terrain'
import { fillColor, fillName, fillParts, stuffOf } from '../../shared/mapStuff'
import { bridgeOf } from '../../shared/bridges'
import { edge, seeded, tone, type Pt } from './groundKit'
import { blotches, boards, crack, pebbles, slab, specks, tufts, wrap } from './textureKit'
import { paintStuff } from './stuffPaint'
import { paintBridge } from './bridgePaint'
import { paintTerrain, paintWater } from './terrainPaint'

/**
 * The ground of a battlemap, painted once into one picture: floors, water, earth, roads and the shade
 * under the walls. Big textures (eight squares before they repeat, with slow light and dark patches laid
 * over), soft ragged edges where natural ground meets, and a hole (kind "void" on an upper floor) left
 * clear so the floor below shows through. Walls, doors and furniture are drawn on top by mapDraw.
 */

/** Texture size in squares. */
const TEX = 8
const PX = 64

type Ctx = CanvasRenderingContext2D

const hash = (s: string): number => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

const BASE: Record<string, string> = {
  stone: '#65666b',
  flagstone: '#585a62',
  wood: '#7a5636',
  planks: '#6d4c30',
  dirt: '#665039',
  earth: '#57442f',
  mud: '#463a28',
  road: '#7d6a4e',
  gravel: '#726c62',
  sand: '#b99f6e',
  grass: '#496632',
  moss: '#46583a',
  leaves: '#544c2c',
  marsh: '#46523a',
  snow: '#dbe3ea',
  ice: '#a4c6d6',
  water: '#2f6079',
  lava: '#8f2f10',
  rock: '#303238',
  cobble: '#625e57',
  brick: '#6f4636'
}

/** Ground that has no straight edge in nature: its borders are softened and broken up. */
const NATURAL = new Set(['dirt', 'earth', 'mud', 'road', 'gravel', 'sand', 'grass', 'moss', 'leaves', 'marsh', 'snow', 'ice', 'water', 'lava', 'cobble'])

/** The colour of a fill, for what is painted by hand rather than with its texture. */
export const fillBase = (fill: string): string => fillColor(fill) ?? BASE[fillName(fill)] ?? '#6c6862'

function paint(fill: string, ctx: Ctx, S: number): void {
  const name = stuffOf(fill)?.as ?? fillName(fill)
  const r = seeded(hash(fill))
  const b = fillBase(fill)
  ctx.fillStyle = b
  ctx.fillRect(0, 0, S, S)
  const dark = 'rgba(0,0,0,0.14)'
  const light = 'rgba(255,245,220,0.07)'
  if (paintStuff(name, ctx, S, b, r)) return
  switch (name) {
    case 'flagstone':
    case 'stone': {
      // Slabs of mixed sizes: blocks of 2 x 2 split different ways.
      const n = name === 'stone' ? 16 : 8
      const u = S / n
      ctx.fillStyle = tone(b, 0.5)
      ctx.fillRect(0, 0, S, S)
      for (let i = 0; i < n; i += 2)
        for (let j = 0; j < n; j += 2) {
          const x = i * u
          const y = j * u
          const k = r()
          const spread = 0.22
          if (k < 0.2) slab(ctx, x, y, u * 2, u * 2, b, r, spread)
          else if (k < 0.45) {
            slab(ctx, x, y, u * 2, u, b, r, spread)
            slab(ctx, x, y + u, u, u, b, r, spread)
            slab(ctx, x + u, y + u, u, u, b, r, spread)
          } else if (k < 0.7) {
            slab(ctx, x, y, u, u * 2, b, r, spread)
            slab(ctx, x + u, y, u, u, b, r, spread)
            slab(ctx, x + u, y + u, u, u, b, r, spread)
          } else for (const [p, q] of [[0, 0], [1, 0], [0, 1], [1, 1]]) slab(ctx, x + p * u, y + q * u, u, u, b, r, spread)
        }
      specks(ctx, S, r, b, 2600, 1.4, 0.72, 1.22)
      for (let i = 0; i < 16; i++) crack(ctx, 40 + r() * (S - 80), 40 + r() * (S - 80), 18 + r() * 24, r)
      blotches(ctx, S, r, 14, 30, 90, dark)
      break
    }
    case 'wood':
    case 'planks':
      boards(ctx, S, r, b, name === 'wood' ? 16 : 20)
      blotches(ctx, S, r, 10, 40, 100, 'rgba(0,0,0,0.1)')
      break
    case 'grass':
    case 'moss':
    case 'marsh':
      blotches(ctx, S, r, 20, 30, 100, dark)
      blotches(ctx, S, r, 16, 30, 90, 'rgba(190,200,90,0.09)')
      specks(ctx, S, r, b, 2600, 2, 0.75, 1.2)
      tufts(ctx, S, r, b, name === 'grass' ? 2600 : 1500, name === 'grass' ? 7 : 4)
      if (name === 'marsh')
        for (let i = 0; i < 16; i++) {
          const R = 8 + r() * 22
          wrap(S, r() * S, r() * S, R, (x, y) => {
            ctx.fillStyle = 'rgba(38,66,74,0.5)'
            ctx.beginPath()
            ctx.ellipse(x, y, R, R * 0.5, 0, 0, 7)
            ctx.fill()
            ctx.strokeStyle = 'rgba(190,215,215,0.18)'
            ctx.lineWidth = 1
            ctx.stroke()
          })
        }
      break
    case 'leaves': {
      blotches(ctx, S, r, 20, 30, 90, dark)
      specks(ctx, S, r, b, 3000, 2.2, 0.7, 1.25)
      const cols = ['#6f5d30', '#7a5030', '#59612f', '#86693a', '#4b4226']
      for (let i = 0; i < 1100; i++) {
        const c = cols[Math.floor(r() * cols.length)]
        const t = r() * 7
        const L = 2.6 + r() * 2.4
        wrap(S, r() * S, r() * S, 6, (x, y) => {
          ctx.fillStyle = c
          ctx.beginPath()
          ctx.ellipse(x, y, L, L * 0.5, t, 0, 7)
          ctx.fill()
        })
      }
      tufts(ctx, S, r, '#55602f', 260, 6)
      break
    }
    case 'dirt':
    case 'earth':
    case 'road':
    case 'mud':
    case 'sand':
      blotches(ctx, S, r, 26, 20, 90, dark)
      blotches(ctx, S, r, 18, 20, 80, light)
      specks(ctx, S, r, b, name === 'sand' ? 9000 : 7000, name === 'sand' ? 1.2 : 1.9, 0.8, 1.2)
      pebbles(ctx, S, r, b, name === 'road' ? 170 : name === 'sand' ? 30 : 110, 1.5, name === 'road' ? 4 : 3.4)
      if (name === 'mud') blotches(ctx, S, r, 14, 10, 34, 'rgba(150,170,175,0.16)')
      break
    case 'gravel':
      specks(ctx, S, r, b, 7000, 2, 0.65, 1.35)
      pebbles(ctx, S, r, b, 1100, 1.6, 4)
      blotches(ctx, S, r, 18, 30, 90, dark)
      break
    case 'snow':
      blotches(ctx, S, r, 30, 30, 110, 'rgba(120,150,190,0.13)')
      specks(ctx, S, r, b, 1500, 1.6, 0.94, 1.08)
      break
    case 'ice':
      blotches(ctx, S, r, 26, 30, 100, 'rgba(255,255,255,0.16)')
      blotches(ctx, S, r, 18, 30, 100, 'rgba(40,90,130,0.16)')
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'
      ctx.lineWidth = 1
      for (let i = 0; i < 60; i++) {
        const t = r() * 7
        const L = 14 + r() * 50
        wrap(S, r() * S, r() * S, 60, (x, y) => {
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x + Math.cos(t) * L, y + Math.sin(t) * L)
          ctx.stroke()
        })
      }
      break
    case 'water':
      blotches(ctx, S, r, 26, 40, 110, 'rgba(8,30,48,0.2)')
      blotches(ctx, S, r, 18, 30, 90, 'rgba(120,190,200,0.12)')
      ctx.lineCap = 'round'
      for (let i = 0; i < 170; i++) {
        const L = 8 + r() * 18
        const a = 0.07 + r() * 0.14
        wrap(S, r() * S, r() * S, 40, (x, y) => {
          ctx.strokeStyle = `rgba(200,232,238,${a})`
          ctx.lineWidth = 1.3
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.quadraticCurveTo(x + L / 2, y - 4, x + L, y)
          ctx.stroke()
        })
      }
      break
    case 'lava':
      // Glowing cracks between plates of dark crust.
      ctx.fillStyle = '#ff8a24'
      ctx.fillRect(0, 0, S, S)
      blotches(ctx, S, r, 24, 20, 80, 'rgba(255,226,110,0.6)')
      for (let i = 0; i < 230; i++) {
        const R = 10 + r() * 22
        const n = 6 + Math.floor(r() * 3)
        const rr = Array.from({ length: n }, () => 0.72 + r() * 0.4)
        const k = 0.35 + r() * 0.4
        wrap(S, r() * S, r() * S, R * 1.2, (x, y) => {
          ctx.beginPath()
          rr.forEach((q, j) => {
            const t = (j / n) * Math.PI * 2
            ctx.lineTo(x + Math.cos(t) * R * q, y + Math.sin(t) * R * q)
          })
          ctx.closePath()
          ctx.fillStyle = tone('#6a2412', k)
          ctx.fill()
          ctx.strokeStyle = 'rgba(255,120,30,0.5)'
          ctx.lineWidth = 1.6
          ctx.stroke()
        })
      }
      break
    case 'cobble': {
      ctx.fillStyle = tone(b, 0.48)
      ctx.fillRect(0, 0, S, S)
      const n = 28
      const w = S / n
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const k = 0.82 + r() * 0.34
          const rx = w * (0.44 + r() * 0.05)
          const t = (r() - 0.5) * 0.6
          const c = (r() - 0.5) * 8
          wrap(S, i * w + (j % 2 ? w / 2 : 0) + (r() - 0.5) * 2, j * w + w / 2 + (r() - 0.5) * 2, w, (x, y) => {
            ctx.fillStyle = tone(b, k, c)
            ctx.beginPath()
            ctx.ellipse(x, y, rx, w * 0.42, t, 0, 7)
            ctx.fill()
            ctx.fillStyle = 'rgba(255,255,255,0.09)'
            ctx.beginPath()
            ctx.ellipse(x - rx * 0.25, y - w * 0.13, rx * 0.5, w * 0.17, t, 0, 7)
            ctx.fill()
          })
        }
      blotches(ctx, S, r, 18, 30, 90, dark)
      break
    }
    case 'brick': {
      const rows = 32
      const h = S / rows
      const bw = S / 16
      ctx.fillStyle = tone(b, 0.5)
      ctx.fillRect(0, 0, S, S)
      for (let j = 0; j < rows; j++)
        for (let i = -1; i < 16; i++) {
          const k = i < 0 ? 1 : 0.84 + r() * 0.3
          ctx.fillStyle = tone(b, k)
          ctx.fillRect(i * bw + (j % 2 ? bw / 2 : 0) + 1, j * h + 1, bw - 2, h - 2)
        }
      specks(ctx, S, r, b, 2600, 1.3, 0.75, 1.2)
      break
    }
    default:
      // Rock: solid stone the map is cut out of. Quiet, so the rooms stand out.
      blotches(ctx, S, r, 30, 30, 110, 'rgba(0,0,0,0.2)')
      blotches(ctx, S, r, 22, 20, 80, 'rgba(190,190,205,0.05)')
      specks(ctx, S, r, b, 3600, 2.2, 0.8, 1.2)
      for (let i = 0; i < 26; i++) crack(ctx, 40 + r() * (S - 80), 40 + r() * (S - 80), 30 + r() * 40, r)
  }
}

const canvas = (w: number, h: number): HTMLCanvasElement => {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

const textures = new Map<string, HTMLCanvasElement>()
/** The texture of a fill: eight squares a side, and it repeats. */
export function texture(name: string): HTMLCanvasElement {
  const hit = textures.get(name)
  if (hit) return hit
  const c = canvas(TEX * PX, TEX * PX)
  paint(name, c.getContext('2d')!, TEX * PX)
  textures.set(name, c)
  return c
}

let cloud: HTMLCanvasElement | null = null
/** Slow light and dark patches, far bigger than a texture, so nothing looks tiled. */
function clouds(): HTMLCanvasElement {
  if (cloud) return cloud
  const n = 64
  const c = canvas(n, n)
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(n, n)
  const r = seeded(4242)
  const grids = [5, 11, 23].map((k) => ({ k, v: Array.from({ length: k * k }, () => r()) }))
  const s = (t: number): number => t * t * (3 - 2 * t)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let v = 0
      grids.forEach(({ k, v: g }, i) => {
        const fx = (x / n) * k
        const fy = (y / n) * k
        const x0 = Math.floor(fx)
        const y0 = Math.floor(fy)
        const at = (a: number, b: number): number => g[(b % k) * k + (a % k)]
        const u = s(fx - x0)
        const w = s(fy - y0)
        v += (at(x0, y0) * (1 - u) * (1 - w) + at(x0 + 1, y0) * u * (1 - w) + at(x0, y0 + 1) * (1 - u) * w + at(x0 + 1, y0 + 1) * u * w) * [0.5, 0.32, 0.18][i]
      })
      const q = Math.round(Math.max(0, Math.min(1, (v - 0.5) * 1.7 + 0.5)) * 255)
      img.data.set([q, q, q, 255], (y * n + x) * 4)
    }
  ctx.putImageData(img, 0, 0)
  return (cloud = c)
}

export type AreaShape = Extract<Shape, { type: 'rect' | 'circle' | 'polygon' }>
export const isArea = (s: Shape): s is AreaShape => s.type === 'rect' || s.type === 'circle' || s.type === 'polygon'

const KIND_FILL: Record<string, string> = { floor: 'flagstone', wall: 'wallstone', water: 'water', difficult: 'dirt', hazard: 'lava', prop: 'wood', void: '#050506' }

/** An area's outline in squares, and whether it may be softened. */
function outline(sh: AreaShape): Pt[] {
  if (sh.type === 'rect') {
    const a = parseCell(sh.from)
    const b = parseCell(sh.to)
    const x0 = Math.min(a.col, b.col)
    const y0 = Math.min(a.row, b.row)
    const x1 = Math.max(a.col, b.col) + 1
    const y1 = Math.max(a.row, b.row) + 1
    return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]
  }
  if (sh.type === 'circle') {
    const c = parseCell(sh.center)
    return Array.from({ length: 48 }, (_, i) => {
      const t = (i / 48) * Math.PI * 2
      return { x: c.col + 0.5 + Math.cos(t) * sh.radius, y: c.row + 0.5 + Math.sin(t) * sh.radius }
    })
  }
  return sh.points.map(corner)
}

/** A rounded, slightly wandering version of an outline (corners at the map's edge stay put). */
function soften(pts: Pt[], grid: { cols: number; rows: number }, seed: number, curved: boolean): Pt[] {
  const r = seeded(seed)
  const edge = (p: Pt): boolean => p.x <= 0.01 || p.y <= 0.01 || p.x >= grid.cols - 0.01 || p.y >= grid.rows - 0.01
  const n = pts.length
  const out: Pt[] = []
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [pts[(i + n - 1) % n], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]]
    const len = Math.hypot(p2.x - p1.x, p2.y - p1.y)
    const straight = !curved || (edge(p1) && edge(p2))
    const steps = Math.max(1, Math.min(24, Math.round(len / 0.35)))
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      const cr = (a: number, b: number, c: number, d: number): number =>
        0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
      const p = straight ? { x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t } : { x: cr(p0.x, p1.x, p2.x, p3.x), y: cr(p0.y, p1.y, p2.y, p3.y) }
      if (!edge(p)) {
        p.x += (r() - 0.5) * 0.16
        p.y += (r() - 0.5) * 0.16
      }
      out.push(p)
    }
  }
  return out
}

/** Named water keeps the colour the GM gave it. */
const watered = (own: string, asked: string | undefined): string => (own === 'water' && asked && fillName(asked) === 'water' ? asked : own)

const key = (p: Pt): string => `${p.x.toFixed(2)},${p.y.toFixed(2)}`

export interface GroundInput {
  grid: { cols: number; rows: number }
  /** What lies behind everything. Null: nothing (an upper floor: you look down where nothing is drawn). */
  background: string | null
  areas: AreaShape[]
  /** All lines and doors of the map, for the shade along walls and to know which edges are walls. */
  walls: Shape[]
  /** Void areas cut a hole to the floor below instead of being painted black. */
  holes: boolean
}

/** Pixels per square of the painted picture: sharp for ordinary maps, less for giant ones. */
export function groundRes(grid: { cols: number; rows: number }): number {
  return Math.max(8, Math.min(PX, Math.floor(4096 / Math.max(grid.cols, grid.rows))))
}

export function paintGround(input: GroundInput): HTMLCanvasElement {
  const { grid } = input
  const R = groundRes(grid)
  const out = canvas(grid.cols * R, grid.rows * R)
  const ctx = out.getContext('2d')!
  const k = R / PX

  const fillStyle = (fill: string, turn = false, shift = 0): string | CanvasPattern => {
    if (fill.startsWith('#')) return fill
    // Water keeps its own colour here: a coloured one is stained afterwards, so its depth still shows.
    const p = ctx.createPattern(texture(fill === 'wallstone' ? 'brick' : fillName(fill) === 'water' ? 'water' : fill), 'repeat')!
    const m = new DOMMatrix().scale(k)
    if (shift) m.translateSelf(shift * 37, shift * 53)
    if (turn) m.rotateSelf(90)
    p.setTransform(m)
    return p
  }
  const trace = (c: Ctx, pts: Pt[]): void => {
    c.beginPath()
    pts.forEach((p, i) => (i ? c.lineTo(p.x * R, p.y * R) : c.moveTo(p.x * R, p.y * R)))
    c.closePath()
  }

  if (input.background !== null) {
    ctx.fillStyle = fillStyle(input.background)
    ctx.fillRect(0, 0, out.width, out.height)
  }
  // Corners that walls run through: an area bounded by them keeps its exact edge.
  const walled = new Set<string>()
  for (const w of input.walls) if (w.type === 'line') w.points.forEach((p) => walled.add(key(corner(p))))

  const painted: RaisedArea[] = []
  /** Edges of the holes: the floor's thickness shows there. */
  const rims: Pt[][] = []
  /** Water has been drawn already: more water on top is part of the same river. */
  let wet = false
  // The ground was named before the map got here (terrain.ts nameGround).
  const terrains = input.areas.map((a) => a.terrain ?? null)
  /** Other water of the same depth that touches this area: one body of water, so no bank between them. */
  const sameWater = (i: number): Pt[][] =>
    input.areas.flatMap((b, j) => (j !== i && b.kind !== 'void' && (fillName(b.fill) === 'water' || b.kind === 'water') && terrains[j] === terrains[i] && touching(input.areas[i], b) ? [outline(b)] : []))
  input.areas.forEach((sh, index) => {
    try {
      paintArea(sh, index)
    } catch (err) {
      console.warn('Could not draw shape', sh, err)
    }
  })

  function paintArea(sh: AreaShape, index: number): void {
    const kind = sh.kind ?? 'floor'
    const terrain = terrains[index]
    // A plain colour on named ground gives way to that ground's own drawing.
    const own = terrain && terrain !== 'rough' && (!sh.fill || sh.fill.startsWith('#') || terrain.endsWith('water') || terrain === 'rapids') ? watered(TERRAIN[terrain].fill, sh.fill) : null
    const fill = own ?? sh.fill ?? KIND_FILL[kind] ?? 'stone'
    let pts = outline(sh)
    const bridge = bridgeOf(sh)
    if (bridge) {
      painted.push({ sh, pts })
      ctx.save()
      ctx.globalAlpha = sh.opacity ?? 1
      paintBridge(ctx, pts, R, bridge, fill, fillBase(fill), index * 389 + 11, (f, shift) => fillStyle(f, false, shift))
      ctx.restore()
      return
    }
    const name = fillName(fill)
    if (kind === 'void' && input.holes) {
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillStyle = '#000'
      trace(ctx, pts)
      ctx.fill()
      ctx.globalCompositeOperation = 'source-over'
      rims.push(pts)
      return
    }
    // Outdoors, a rectangle of rough ground or a channel in a river wanders at the edges too; a quay stays straight.
    const wild = sh.type !== 'rect' || (!!terrain && terrain !== 'pit' && terrain !== 'ditch' && (name !== 'water' || wet))
    if (name === 'water') wet = true
    const natural = (NATURAL.has(name) || stuffOf(fill)?.is === 'ground') && wild
    const bounded = sh.type === 'polygon' && pts.filter((p) => walled.has(key(p))).length > pts.length / 2
    const soft = natural && !bounded
    if (soft) pts = soften(pts, grid, hash(fill) + index * 97, sh.type !== 'rect')
    painted.push({ sh, pts })
    ctx.save()
    ctx.globalAlpha = sh.opacity ?? 1
    const beside = name === 'water' ? sameWater(index) : []
    const wide = sh.type === 'rect' && Math.abs(pts[1].x - pts[0].x) < Math.abs(pts[2].y - pts[1].y)
    const wooden = name === 'planks' || name === 'wood' || stuffOf(fill)?.step === 'wood'
    const style = fillStyle(fill, wooden && wide, wooden ? index + 1 : 0)
    if ((name === 'water' && !(sh.type === 'rect' && soft)) || name === 'lava') {
      // A bank: wet, darker ground round it.
      edge(ctx, beside, R, (c) => {
        c.filter = `blur(${R * 0.12}px)`
        trace(c, pts)
        c.strokeStyle = name === 'water' ? 'rgba(30,24,14,0.6)' : 'rgba(20,6,2,0.75)'
        c.lineWidth = R * 0.45
        c.stroke()
      })
    }
    trace(ctx, pts)
    ctx.fillStyle = style
    ctx.fill()
    if (soft && name !== 'water' && name !== 'lava') {
      // The edge breaks up into patches of the same ground.
      const r = seeded(hash(fill) * 3 + index)
      ctx.beginPath()
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i]
        for (let q = 0; q < 5; q++) {
          const x = p.x + (r() - 0.5) * 0.7
          const y = p.y + (r() - 0.5) * 0.7
          const s = 0.03 + r() * 0.13
          ctx.moveTo((x + s) * R, y * R)
          ctx.ellipse(x * R, y * R, s * R, s * R * (0.5 + r() * 0.5), 0, 0, 7)
        }
      }
      ctx.fill()
    }
    if (name === 'water') {
      paintWater(ctx, pts, R, terrain, index * 131 + 7, beside)
      const stain = fillParts(fill).color
      if (stain) {
        ctx.save()
        ctx.globalCompositeOperation = 'color'
        ctx.globalAlpha *= 0.7
        trace(ctx, pts)
        ctx.fillStyle = stain
        ctx.fill()
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha *= 0.5
        ctx.fill()
        ctx.restore()
      }
    }
    else if (terrain) paintTerrain(ctx, pts, R, terrain, index * 977 + hash(terrain))
    if (kind === 'wall') {
      trace(ctx, pts)
      ctx.strokeStyle = '#111114'
      ctx.lineWidth = 2 * k
      ctx.stroke()
    }
    if (kind === 'prop') {
      trace(ctx, pts)
      ctx.strokeStyle = 'rgba(26,18,11,0.8)'
      ctx.lineWidth = 2 * k
      ctx.stroke()
    }
    if (kind === 'hazard' && name !== 'lava') {
      // Danger: a warning rim, whatever the ground.
      trace(ctx, pts)
      ctx.strokeStyle = 'rgba(255,150,40,0.75)'
      ctx.setLineDash([10 * k, 7 * k])
      ctx.lineWidth = 3 * k
      ctx.stroke()
    }
    ctx.restore()
  }

  // Everything below only touches what is already painted, so holes stay clear.
  ctx.globalCompositeOperation = 'source-atop'
  ctx.save()
  ctx.globalCompositeOperation = 'source-atop'
  // Slow patches of light and dark over the whole map.
  const span = 26 * R
  const shade = canvas(out.width / 8, out.height / 8)
  const sc = shade.getContext('2d')!
  sc.imageSmoothingQuality = 'high'
  // Two layers of different size, so even a very large map shows no repeat.
  for (const [size, alpha] of [[span / 8, 1], [(span / 8) * 2.7, 0.5]]) {
    sc.globalAlpha = alpha
    for (let y = 0; y < shade.height; y += size) for (let x = 0; x < shade.width; x += size) sc.drawImage(clouds(), x, y, size + 1, size + 1)
  }
  // Grey clouds become see-through black and white.
  const px = sc.getImageData(0, 0, shade.width, shade.height)
  for (let i = 0; i < px.data.length; i += 4) {
    const v = px.data[i] - 128
    const c = v > 0 ? 255 : 0
    px.data[i] = c
    px.data[i + 1] = v > 0 ? 240 : 0
    px.data[i + 2] = v > 0 ? 205 : 0
    px.data[i + 3] = Math.abs(v) * (v > 0 ? 0.12 : 0.27)
  }
  sc.putImageData(px, 0, 0)
  ctx.drawImage(shade, 0, 0, out.width, out.height)
  // Shade along the foot of every wall, longer on the side away from the light (down and right).
  const wallPath = (c: Ctx, K: number): void => {
    c.beginPath()
    for (const w of input.walls) {
      if (w.type !== 'line' || (w.kind ?? 'wall') !== 'wall' || w.style === 'fence' || w.style === 'rope' || seenOver(w)) continue
      try {
        w.points.map(corner).forEach((p, i) => (i ? c.lineTo(p.x * K, p.y * K) : c.moveTo(p.x * K, p.y * K)))
      } catch {
        // a bad point: no shade
      }
    }
  }
  const q = Math.max(4, Math.round(R / 4))
  const ao = canvas(grid.cols * q, grid.rows * q)
  const ac = ao.getContext('2d')!
  ac.lineJoin = 'round'
  ac.lineCap = 'round'
  ac.filter = `blur(${q * 0.22}px)`
  ac.strokeStyle = 'rgba(8,5,3,0.62)'
  ac.lineWidth = q * 0.62
  wallPath(ac, q)
  ac.stroke()
  ac.translate(q * 0.2, q * 0.26)
  ac.filter = `blur(${q * 0.12}px)`
  ac.strokeStyle = 'rgba(8,5,3,0.42)'
  ac.lineWidth = q * 0.42
  wallPath(ac, q)
  ac.stroke()
  ctx.drawImage(ao, 0, 0, out.width, out.height)
  ctx.restore()
  ctx.globalCompositeOperation = 'source-atop'
  for (const pts of rims) {
    // The cut edge of the floor: a bright lip, so the drop is plain to see.
    trace(ctx, pts)
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'
    ctx.lineWidth = R * 0.34
    ctx.stroke()
    ctx.strokeStyle = 'rgba(214,176,118,0.95)'
    ctx.lineWidth = R * 0.18
    ctx.stroke()
  }
  ctx.globalCompositeOperation = 'source-over'
  paintHeights(out, { grid, background: input.background, areas: painted, R, holes: input.holes })
  return out
}
