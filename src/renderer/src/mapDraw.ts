import { Container, FillPattern, Graphics, Sprite, Text, Texture } from 'pixi.js'
import type { MapPoint, SceneView, Shape } from '../../shared/scene'
import { parseCell } from '../../shared/grid'
import { build, isOpening, type Mark } from '../../shared/openings'
import { corner as gridCorner, objectBox, seenOver, segDistance, sightBlockers, visibilityPolygon } from '../../shared/sight'
import { bridgeOf } from '../../shared/bridges'
import { objectDef } from '../../shared/mapObjects'
import { fillColor, fillParts, sideOfFill, stuffOf } from '../../shared/mapStuff'
import { dugOut, merlons, stumps } from '../../shared/raise'
import { drawObject } from './mapObjects'
import { isArea, paintGround, texture, type AreaShape } from './groundPaint'
import { CELL, MARGIN } from './mapSize'

export { CELL, MARGIN }

/** Default look for each kind of shape, when no fill is given. */
const KIND_FILL: Record<string, string> = {
  floor: 'flagstone',
  wall: 'rock',
  water: 'water',
  difficult: 'dirt',
  hazard: 'lava',
  prop: 'wood',
  void: '#050506'
}

function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number): number => Math.max(0, Math.min(255, Math.round(v * k)))
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`
}

/** Draw a 128 px tile (two squares) for a built-in fill. Patterns tile seamlessly. */
function paintTile(name: string, ctx: CanvasRenderingContext2D, S: number, color?: string): void {
  const r = seeded(name.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7))
  const base: Record<string, string> = {
    stone: '#5b5e66',
    flagstone: '#4f5058',
    wood: '#6e4b2c',
    dirt: '#5d4632',
    grass: '#3f5f2c',
    sand: '#b79a64',
    water: '#28557a',
    lava: '#8a2a0c',
    snow: '#d9e2ea',
    rock: '#34353b',
    cobble: '#5a5650',
    brick: '#6e3f2e',
    planks: '#5e3f26',
    earth: '#4e3c2c',
    ice: '#9cc4d8',
    moss: '#3e5236',
    leaves: '#4a4426',
    mud: '#3e3222',
    gravel: '#6a645a',
    road: '#7a6448',
    marsh: '#3c4a30',
    wallstone: '#46464c',
    timber: '#4a3220',
    cliffrock: '#3e3a36'
  }
  const b = color ?? base[name] ?? '#444'
  ctx.fillStyle = b
  ctx.fillRect(0, 0, S, S)
  const speckle = (n: number, size: number, lo: number, hi: number): void => {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = shade(b, lo + r() * (hi - lo))
      const x = r() * S
      const y = r() * S
      const s = size * (0.5 + r())
      ctx.fillRect(x, y, s, s)
    }
  }
  switch (name) {
    case 'stone':
    case 'flagstone': {
      // Irregular slabs: a jittered grid of stones with mortar lines.
      const n = name === 'stone' ? 4 : 2
      const w = S / n
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const off = name === 'stone' && j % 2 ? w / 2 : 0
          ctx.fillStyle = shade(b, 0.85 + r() * 0.3)
          const x = (i * w + off) % S
          ctx.fillRect(x + 2, j * w + 2, w - 4, w - 4)
          if (x + w > S) ctx.fillRect(x - S + 2, j * w + 2, w - 4, w - 4)
        }
      speckle(260, 1.5, 0.75, 1.2)
      break
    }
    case 'rock':
      speckle(500, 3, 0.7, 1.35)
      break
    case 'wood': {
      const planks = 4
      const h = S / planks
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = shade(b, 0.85 + r() * 0.3)
        ctx.fillRect(0, i * h + 1, S, h - 2)
        ctx.strokeStyle = shade(b, 0.7)
        ctx.lineWidth = 1
        for (let g = 0; g < 4; g++) {
          const y = i * h + 4 + r() * (h - 8)
          ctx.beginPath()
          ctx.moveTo(0, y)
          ctx.bezierCurveTo(S / 3, y + (r() - 0.5) * 4, (2 * S) / 3, y + (r() - 0.5) * 4, S, y)
          ctx.stroke()
        }
        const seam = r() * S
        ctx.fillStyle = shade(b, 0.55)
        ctx.fillRect(seam, i * h, 2, h)
      }
      break
    }
    case 'dirt':
      speckle(700, 2, 0.7, 1.3)
      break
    case 'sand':
      speckle(900, 1.2, 0.85, 1.15)
      break
    case 'snow':
      speckle(400, 2, 0.92, 1.05)
      break
    case 'grass':
      ctx.lineWidth = 1.2
      for (let i = 0; i < 520; i++) {
        ctx.strokeStyle = shade(b, 0.7 + r() * 0.7)
        const x = r() * S
        const y = r() * S
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + (r() - 0.5) * 4, y - 3 - r() * 5)
        ctx.stroke()
      }
      break
    case 'water':
      ctx.lineWidth = 1.5
      for (let i = 0; i < 14; i++) {
        ctx.strokeStyle = shade(b, 1.15 + r() * 0.35)
        const y = r() * S
        const x = r() * S
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.quadraticCurveTo(x + 8, y - 4, x + 16, y)
        ctx.quadraticCurveTo(x + 24, y + 4, x + 32, y)
        ctx.stroke()
      }
      break
    case 'cobble': {
      // Rounded cobbles in staggered rows.
      const n = 8
      const w = S / n
      for (let j = 0; j < n; j++)
        for (let i = 0; i <= n; i++) {
          const x = i * w + (j % 2 ? w / 2 : 0) + (r() - 0.5) * 3
          const y = j * w + w / 2 + (r() - 0.5) * 3
          ctx.fillStyle = shade(b, 0.8 + r() * 0.45)
          ctx.beginPath()
          ctx.ellipse(x % S, y, w * 0.44, w * 0.4, r(), 0, Math.PI * 2)
          ctx.fill()
          ctx.strokeStyle = 'rgba(0,0,0,0.45)'
          ctx.lineWidth = 1.2
          ctx.stroke()
        }
      break
    }
    case 'brick':
    case 'wallstone': {
      const rowsN = name === 'brick' ? 8 : 4
      const h = S / rowsN
      const bw = name === 'brick' ? S / 4 : S / 2
      ctx.fillStyle = shade(b, 0.55)
      ctx.fillRect(0, 0, S, S)
      for (let j = 0; j < rowsN; j++)
        for (let i = -1; i <= S / bw; i++) {
          const x = i * bw + (j % 2 ? bw / 2 : 0)
          ctx.fillStyle = shade(b, 0.85 + r() * 0.35)
          ctx.fillRect(x + 1.5, j * h + 1.5, bw - 3, h - 3)
          ctx.fillStyle = 'rgba(255,255,255,0.08)'
          ctx.fillRect(x + 1.5, j * h + 1.5, bw - 3, 2)
        }
      speckle(200, 1.2, 0.7, 1.2)
      break
    }
    case 'planks':
    case 'timber': {
      const planks = name === 'timber' ? 6 : 5
      const h = S / planks
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = shade(b, 0.8 + r() * 0.35)
        ctx.fillRect(0, i * h, S, h - 1.5)
        ctx.fillStyle = shade(b, 0.45)
        ctx.fillRect(0, i * h + h - 1.5, S, 1.5)
        ctx.strokeStyle = shade(b, 0.65)
        ctx.lineWidth = 0.8
        for (let k = 0; k < 3; k++) {
          const y = i * h + 3 + r() * (h - 6)
          ctx.beginPath()
          ctx.moveTo(0, y)
          ctx.bezierCurveTo(S / 3, y + (r() - 0.5) * 3, (2 * S) / 3, y + (r() - 0.5) * 3, S, y)
          ctx.stroke()
        }
        const seam = r() * S
        ctx.fillStyle = shade(b, 0.4)
        ctx.fillRect(seam, i * h, 1.5, h)
        ctx.fillStyle = shade(b, 0.3)
        ctx.fillRect(seam - 5, i * h + h / 2 - 1, 2, 2)
        ctx.fillRect(seam + 4, i * h + h / 2 - 1, 2, 2)
      }
      break
    }
    case 'earth':
    case 'mud':
      speckle(900, 2.2, 0.72, 1.3)
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = `rgba(0,0,0,${0.08 + r() * 0.08})`
        ctx.beginPath()
        ctx.ellipse(r() * S, r() * S, 6 + r() * 14, 4 + r() * 8, r() * 3, 0, Math.PI * 2)
        ctx.fill()
      }
      if (name === 'mud')
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = 'rgba(120,140,150,0.18)'
          ctx.beginPath()
          ctx.ellipse(r() * S, r() * S, 4 + r() * 8, 2 + r() * 4, 0, 0, Math.PI * 2)
          ctx.fill()
        }
      break
    case 'gravel':
      speckle(1400, 2.2, 0.6, 1.45)
      break
    case 'road':
      speckle(1000, 1.8, 0.75, 1.25)
      ctx.strokeStyle = shade(b, 0.7)
      ctx.lineWidth = 3
      for (const y of [S * 0.3, S * 0.7]) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.bezierCurveTo(S / 3, y + 2, (2 * S) / 3, y - 2, S, y)
        ctx.stroke()
      }
      break
    case 'ice':
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'
      ctx.lineWidth = 1
      for (let i = 0; i < 14; i++) {
        const x = r() * S
        const y = r() * S
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + (r() - 0.5) * 40, y + (r() - 0.5) * 40)
        ctx.stroke()
      }
      speckle(200, 2, 0.95, 1.12)
      break
    case 'moss':
    case 'marsh':
    case 'leaves': {
      speckle(500, 2.5, 0.7, 1.3)
      const cols = name === 'leaves' ? ['#6b5a2a', '#7a4a22', '#4e5a28', '#8a6a30'] : name === 'marsh' ? ['#4a5a34', '#2f3e2a', '#5a5a3a'] : ['#4e6a3a', '#5e7a44', '#3a4e2e']
      for (let i = 0; i < (name === 'leaves' ? 90 : 160); i++) {
        ctx.fillStyle = cols[Math.floor(r() * cols.length)]
        ctx.beginPath()
        const x = r() * S
        const y = r() * S
        if (name === 'leaves') ctx.ellipse(x, y, 2.5 + r() * 2, 1.4 + r(), r() * 3, 0, Math.PI * 2)
        else ctx.arc(x, y, 1 + r() * 2.2, 0, Math.PI * 2)
        ctx.fill()
      }
      if (name === 'marsh')
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = 'rgba(40,70,80,0.35)'
          ctx.beginPath()
          ctx.ellipse(r() * S, r() * S, 6 + r() * 10, 3 + r() * 5, 0, 0, Math.PI * 2)
          ctx.fill()
        }
      break
    }
    case 'cliffrock':
      speckle(600, 3, 0.65, 1.35)
      break
    case 'lava':
      for (let i = 0; i < 26; i++) {
        const x = r() * S
        const y = r() * S
        const g = ctx.createRadialGradient(x, y, 0, x, y, 6 + r() * 14)
        g.addColorStop(0, '#ffcf4a')
        g.addColorStop(0.4, '#ff7a1a')
        g.addColorStop(1, 'rgba(138,42,12,0)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, S, S)
      }
      break
  }
}

const SOLID: Record<string, number> = {
  stone: 0x5b5e66,
  flagstone: 0x4f5058,
  wood: 0x6e4b2c,
  dirt: 0x5d4632,
  grass: 0x3f5f2c,
  sand: 0xb79a64,
  water: 0x28557a,
  lava: 0xc0441a,
  snow: 0xd9e2ea,
  rock: 0x2a2b30,
  cobble: 0x5a5650,
  brick: 0x6e3f2e,
  planks: 0x5e3f26,
  earth: 0x4e3c2c,
  ice: 0x9cc4d8,
  moss: 0x3e5236,
  leaves: 0x4a4426,
  mud: 0x3e3222,
  gravel: 0x6a645a,
  road: 0x7a6448,
  marsh: 0x3c4a30
}

/** A plain colour for a fill (for strokes such as walls). */
export function solidColor(fill: string): number {
  if (/^#[0-9a-f]{6}$/i.test(fill)) return parseInt(fill.slice(1), 16)
  const c = fillColor(fill)
  return c ? parseInt(c.slice(1), 16) : (SOLID[fill] ?? 0x444444)
}

const patterns = new Map<string, FillPattern | number>()

/** How the top of a wall of a newer material is drawn. */
const WALL_TILE: Partial<Record<string, string>> = { stone: 'wallstone', brick: 'brick', boards: 'timber', rock: 'rock' }

/** A fill for a name or colour: a repeating pattern, or a plain colour number. `wall`: laid as a wall, not as a floor. */
export function fillFor(fill: string, wall = false): FillPattern | number {
  const own = stuffOf(fill) || (fillParts(fill).color && fillParts(fill).name)
  const key = own && wall ? `wall:${fill}` : fill
  const hit = patterns.get(key)
  if (hit !== undefined) return hit
  let out: FillPattern | number
  if (/^#[0-9a-f]{6}$/i.test(fill)) {
    out = parseInt(fill.slice(1), 16)
  } else if (own && !(wall && WALL_TILE[sideOfFill(fill) ?? ''])) {
    const tex = Texture.from(texture(fill))
    tex.source.addressMode = 'repeat'
    out = new FillPattern({ texture: tex, repetition: 'repeat', textureSpace: 'global' })
  } else {
    const S = 128
    const canvas = document.createElement('canvas')
    canvas.width = S
    canvas.height = S
    if (own) paintTile(WALL_TILE[sideOfFill(fill)!]!, canvas.getContext('2d')!, S, fillColor(fill))
    else paintTile(fill, canvas.getContext('2d')!, S)
    const tex = Texture.from(canvas)
    tex.source.addressMode = 'repeat'
    out = new FillPattern({ texture: tex, repetition: 'repeat', textureSpace: 'global' })
  }
  patterns.set(key, out)
  return out
}

const corner = (ref: MapPoint): { x: number; y: number } => {
  const c = gridCorner(ref)
  return { x: MARGIN + c.x * CELL, y: MARGIN + c.y * CELL }
}
const center = (ref: string): { x: number; y: number } => {
  const p = corner(ref)
  return { x: p.x + CELL / 2, y: p.y + CELL / 2 }
}

type LineSh = Extract<Shape, { type: 'line' }>

/** Walls and other lines, drawn by style: dressed stone, rough rock, timber, fence, palisade, hedge, cliff, rope. */
function drawLine(sh: LineSh, kind: string, layer: Container, bg?: string): void {
  const pts = sh.points.map(corner)
  if (pts.length < 2) return
  const style = sh.style ?? (kind === 'wall' ? 'wall' : 'rope')
  const W = (sh.width ?? 0.2) * CELL
  const g = new Graphics()
  g.alpha = sh.opacity ?? 1
  const path = (gr: Graphics, dx = 0, dy = 0): Graphics => {
    gr.moveTo(pts[0].x + dx, pts[0].y + dy)
    for (const p of pts.slice(1)) gr.lineTo(p.x + dx, p.y + dy)
    return gr
  }
  const custom = sh.fill && sh.fill !== 'rock' ? fillFor(sh.fill, style !== 'rough' && style !== 'cliff') : null
  const own = fillColor(sh.fill) ? parseInt(fillColor(sh.fill)!.slice(1), 16) : undefined
  if (kind === 'wall' && seenOver(sh) && (style === 'wall' || style === 'rough' || style === 'timber' || style === 'cliff')) {
    drawLowWall(g, pts, path, style === 'timber', own)
    layer.addChild(g)
    return
  }
  switch (style) {
    case 'rough':
    case 'cliff': {
      // Natural rock: the edge of the solid rock round the floor, with a shadow falling onto the floor.
      // The band is the same rock as the ground beyond, so the floor simply ends in a rough edge.
      const rock = custom ?? fillFor(bg && dugOut(bg) ? bg : 'rock')
      path(g).stroke({ width: W * 1.6, fill: rock as FillPattern, color: typeof rock === 'number' ? rock : 0xffffff, cap: 'round', join: 'round' })
      path(g, 2.5, 3).stroke({ width: 6, color: 0x000000, alpha: 0.22, cap: 'round', join: 'round' })
      path(g).stroke({ width: 2.5, color: 0x0c0b0a, alpha: 0.85, cap: 'round', join: 'round' })
      path(g, -1.5, -1.5).stroke({ width: 1.2, color: style === 'cliff' ? 0x8a8478 : 0x6a6660, alpha: 0.45, cap: 'round', join: 'round' })
      break
    }
    case 'wall':
    case 'timber': {
      // A soft shadow cast onto the floor, the wall body, then a lit top edge.
      path(g, 3, 4).stroke({ width: W * 1.9, color: 0x000000, alpha: 0.22, cap: 'round', join: 'round' })
      path(g, 2, 2).stroke({ width: W * 1.35, color: 0x000000, alpha: 0.3, cap: 'round', join: 'round' })
      const body = custom ?? fillFor(style === 'wall' ? 'wallstone' : 'timber')
      const width = W
      path(g).stroke({ width, fill: body as FillPattern, color: typeof body === 'number' ? body : 0xffffff, cap: style === 'wall' || style === 'timber' ? 'square' : 'round', join: style === 'wall' || style === 'timber' ? 'miter' : 'round' })
      path(g).stroke({ width: width + 2, color: 0x0c0b0a, alpha: 0.55, alignment: 0.5, cap: 'square', join: 'miter' })
      path(g).stroke({ width, fill: body as FillPattern, color: typeof body === 'number' ? body : 0xffffff, cap: style === 'wall' || style === 'timber' ? 'square' : 'round', join: style === 'wall' || style === 'timber' ? 'miter' : 'round' })
      path(g, -W * 0.12, -W * 0.14).stroke({ width: Math.max(1.5, W * 0.16), color: style === 'timber' ? 0x8a6040 : 0xb8b4aa, alpha: 0.35, cap: 'round', join: 'round' })
      if (style === 'timber') {
        // Posts at the corners.
        for (const p of pts) g.rect(p.x - W * 0.6, p.y - W * 0.6, W * 1.2, W * 1.2).fill(0x3a2414).stroke({ color: 0x120c08, width: 1.5 })
      }
      break
    }
    case 'fence': {
      path(g, 1.5, 2).stroke({ width: 3, color: 0x000000, alpha: 0.3 })
      path(g).stroke({ width: 3, color: 0x7a5232 })
      path(g, 0, -3).stroke({ width: 2, color: 0x9a6c44 })
      postsAlong(g, pts, CELL * 0.5, 3.5, 0x4a3020)
      break
    }
    case 'railing': {
      // A ship's rail or a bridge's: a round top rail on turned posts.
      path(g, 2, 3).stroke({ width: 5, color: 0x000000, alpha: 0.32, cap: 'round', join: 'round' })
      if (sh.width && sh.width >= 0.3) {
        // A bulwark: a broad cap over solid sides.
        path(g).stroke({ width: W, color: 0x1a0f08, cap: 'round', join: 'round' })
        path(g).stroke({ width: W - 4, color: 0x8a5c34, cap: 'round', join: 'round' })
        path(g, -1.5, -2).stroke({ width: W * 0.34, color: 0xd6a873, alpha: 0.85, cap: 'round', join: 'round' })
        break
      }
      postsAlong(g, pts, CELL * 0.33, 4, 0x4a3020)
      path(g).stroke({ width: 5, color: 0x2a1a0e, cap: 'round', join: 'round' })
      path(g).stroke({ width: 3, color: 0x9a6c44, cap: 'round', join: 'round' })
      break
    }
    case 'palisade': {
      path(g, 3, 4).stroke({ width: W * 1.4, color: 0x000000, alpha: 0.3, cap: 'round', join: 'round' })
      postsAlong(g, pts, W * 0.95, W * 0.55, own ?? 0x6a4a2c, true)
      break
    }
    case 'hedge': {
      path(g, 3, 4).stroke({ width: W * 1.5, color: 0x000000, alpha: 0.3, cap: 'round', join: 'round' })
      path(g).stroke({ width: W * 1.2, color: own === undefined ? 0x2f4a24 : mix(own, 0.7), cap: 'round', join: 'round' })
      postsAlong(g, pts, W * 0.55, W * 0.45, own ?? 0x3e5e2c, true, true)
      break
    }
    case 'drystone': {
      // Loose field stones, nothing between them.
      path(g, 3, 4).stroke({ width: W * 1.3, color: 0x000000, alpha: 0.3, cap: 'round', join: 'round' })
      path(g).stroke({ width: W * 1.05, color: 0x17130f, cap: 'round', join: 'round' })
      eachAlong(pts, Math.max(7, W * 0.62), (x, y, i, t) => {
        for (const q of [-0.26, 0.26]) {
          const k = 0.75 + spin(i * 3.1 + q * 40) * 0.5
          const [px, py] = [x - Math.sin(t) * W * q, y + Math.cos(t) * W * q]
          const rr = W * (0.27 + spin(i * 7.7 + q) * 0.09)
          g.ellipse(px, py, rr * 1.15, rr).fill(mix(own ?? 0x8f897c, k)).stroke({ color: 0x17130f, width: 1.2 })
          g.circle(px - rr * 0.3, py - rr * 0.3, rr * 0.36).fill({ color: mix(own ?? 0x8f897c, k * 1.4), alpha: 0.8 })
        }
      })
      break
    }
    case 'ruined': {
      // What is left of a wall: broken lengths, and stones that fell from it.
      const body = custom ?? fillFor('wallstone')
      for (const [p, h] of stumps(pts.map((q) => [(q.x - MARGIN) / CELL, (q.y - MARGIN) / CELL]), Math.max(sh.width ?? 0.2, 0.24))) {
        const xy = p.flatMap(([x, y]) => [MARGIN + x * CELL, MARGIN + y * CELL])
        g.poly(xy.map((v, i) => v + (i % 2 ? 4 : 3))).fill({ color: 0x000000, alpha: 0.28 })
        g.poly(xy).fill(body).stroke({ color: 0x0c0b0a, width: 1.8, alpha: 0.85 })
        g.poly(xy).fill({ color: 0xffffff, alpha: h * 0.22 })
      }
      eachAlong(pts, CELL * 0.34, (x, y, i) => {
        const [px, py] = [x + (spin(i * 5.3) - 0.5) * CELL * 0.75, y + (spin(i * 9.1) - 0.5) * CELL * 0.75]
        const rr = CELL * (0.03 + spin(i * 2.7) * 0.055)
        g.poly([px - rr, py, px - rr * 0.2, py - rr, px + rr, py - rr * 0.3, px + rr * 0.5, py + rr * 0.9]).fill(mix(own ?? 0x6a6a70, 0.8 + spin(i) * 0.5)).stroke({ color: 0x17130f, width: 1 })
      })
      break
    }
    case 'logs': {
      path(g, 3, 4).stroke({ width: W * 1.7, color: 0x000000, alpha: 0.25, cap: 'square', join: 'miter' })
      const wide = Math.max(W, CELL * 0.26)
      const c = own ?? 0x7a5836
      path(g).stroke({ width: wide + 2, color: 0x140c06, cap: 'square', join: 'miter' })
      path(g).stroke({ width: wide, color: mix(c, 0.7), cap: 'square', join: 'miter' })
      path(g, -wide * 0.08, -wide * 0.08).stroke({ width: wide * 0.5, color: c, cap: 'square', join: 'miter' })
      path(g, -wide * 0.16, -wide * 0.16).stroke({ width: wide * 0.16, color: mix(c, 1.4), cap: 'square', join: 'miter' })
      // The logs cross at the corners.
      for (const p of pts) for (const s of [-1, 1]) {
        g.circle(p.x + s * wide * 0.62, p.y, wide * 0.3).fill(mix(c, 1.35)).stroke({ color: 0x140c06, width: 1.5 })
        g.circle(p.x, p.y + s * wide * 0.62, wide * 0.3).fill(mix(c, 1.35)).stroke({ color: 0x140c06, width: 1.5 })
      }
      break
    }
    case 'battlement': {
      const wide = Math.max(W, CELL * 0.3)
      const body = custom ?? fillFor('wallstone')
      path(g, 4, 5).stroke({ width: wide * 1.4, color: 0x000000, alpha: 0.3, cap: 'square', join: 'miter' })
      path(g).stroke({ width: wide + 3, color: 0x0c0b0a, cap: 'square', join: 'miter' })
      path(g).stroke({ width: wide, fill: body as FillPattern, color: typeof body === 'number' ? body : 0xffffff, cap: 'square', join: 'miter' })
      for (const p of merlons(pts.map((q) => [(q.x - MARGIN) / CELL, (q.y - MARGIN) / CELL])))
        g.poly(p.flatMap(([x, y]) => [MARGIN + x * CELL, MARGIN + y * CELL])).fill(mix(own ?? 0x85858c, 1.12)).stroke({ color: 0x0c0b0a, width: 1.8, alpha: 0.9 })
      break
    }
    case 'iron-fence':
      path(g, 2, 3).stroke({ width: 3, color: 0x000000, alpha: 0.35 })
      path(g).stroke({ width: 4.4, color: 0x0d0d10 })
      path(g).stroke({ width: 2, color: own ?? 0x6a707a })
      postsAlong(g, pts, CELL * 0.2, 2.6, own ?? 0x3a3f47)
      postsAlong(g, pts, CELL * 2, 5, own ?? 0x3a3f47)
      break
    case 'chain':
      path(g, 1.5, 2.5).stroke({ width: 3, color: 0x000000, alpha: 0.3 })
      eachAlong(pts, 9, (x, y, i, t) => {
        const L = i % 2 ? 5.4 : 4.6
        const [cx, cy] = [Math.cos(t) * L, Math.sin(t) * L]
        g.moveTo(x - cx, y - cy).lineTo(x + cx, y + cy).stroke({ color: 0x15161a, width: i % 2 ? 5.4 : 3.6, cap: 'round' })
        g.moveTo(x - cx * 0.7, y - cy * 0.7).lineTo(x + cx * 0.7, y + cy * 0.7).stroke({ color: own ?? 0x8f97a3, width: i % 2 ? 2.6 : 1.6, cap: 'round' })
      })
      postsAlong(g, pts, CELL * 1.5, 4.4, 0x3a3f47)
      break
    case 'canvas': {
      const c = own ?? 0xcdbd98
      path(g, 3, 4).stroke({ width: 9, color: 0x000000, alpha: 0.26, cap: 'round', join: 'round' })
      path(g).stroke({ width: 8.4, color: 0x241a10, cap: 'round', join: 'round' })
      path(g).stroke({ width: 5.6, color: c, cap: 'round', join: 'round' })
      eachAlong(pts, CELL * 0.17, (x, y, i, t) => {
        if (i % 2) g.moveTo(x - Math.sin(t) * 3, y + Math.cos(t) * 3).lineTo(x + Math.sin(t) * 3, y - Math.cos(t) * 3).stroke({ color: mix(c, 0.66), width: 2 })
      })
      postsAlong(g, pts, CELL * 1.5, 5, 0x6a4a2c)
      break
    }
    default: {
      path(g).stroke({ width: Math.max(2, W * 0.4), color: solidColor(sh.fill ?? 'wood'), alpha: 0.9, cap: 'round' })
    }
  }
  layer.addChild(g)
}

/**
 * A wall you can see over: a thin row of pale capstones (or a rail on posts) with gaps between them and hardly any
 * shadow, so it can't be taken for the thick dark walls that stop sight.
 */
function drawLowWall(g: Graphics, pts: { x: number; y: number }[], path: (gr: Graphics, dx?: number, dy?: number) => Graphics, timber: boolean, own?: number): void {
  const w = CELL * 0.17
  path(g, 2, 3).stroke({ width: w + 2, color: 0x000000, alpha: 0.28, cap: 'round', join: 'round' })
  path(g).stroke({ width: w + 3, color: 0x15110c, cap: 'round', join: 'round' })
  let n = 0
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    const count = Math.max(1, Math.round(len / (CELL * (timber ? 0.5 : 0.27))))
    for (let j = 0; j < count; j++) {
      const at = (t: number): [number, number] => [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t]
      const k = 0.86 + ((Math.sin(n++ * 91.7) + 1) / 2) * 0.26
      const c = own !== undefined ? [own >> 16, (own >> 8) & 255, own & 255] : timber ? [0xc0, 0x92, 0x5c] : [0xd2, 0xcc, 0xba]
      const col = c.reduce((v, q) => (v << 8) | Math.min(255, Math.round(q * k)), 0)
      g.moveTo(...at((j + 0.1) / count)).lineTo(...at((j + 0.9) / count)).stroke({ width: w, color: col, cap: 'butt' })
    }
  }
}

const spin = (n: number): number => ((Math.sin(n * 12.9898) * 43758.5453) % 1 + 1) % 1
const mix = (c: number, k: number): number => [16, 8, 0].reduce((v, q) => (v << 8) | Math.min(255, Math.round(((c >> q) & 255) * k)), 0)

/** Something at even steps along a path: where, which one, and which way the path runs there. */
function eachAlong(pts: { x: number; y: number }[], step: number, draw: (x: number, y: number, i: number, turn: number) => void): void {
  let n = 0
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]]
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    const k = Math.max(1, Math.round(len / step))
    for (let j = 0; j < k; j++) draw(a.x + ((b.x - a.x) * (j + 0.5)) / k, a.y + ((b.y - a.y) * (j + 0.5)) / k, n++, Math.atan2(b.y - a.y, b.x - a.x))
  }
}

/** Round posts (logs, bushes) spaced along a path. */
function postsAlong(g: Graphics, pts: { x: number; y: number }[], step: number, r: number, col: number, logs = false, leafy = false): void {
  let carry = 0
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    for (let d = carry; d <= len; d += step) {
      const t = len ? d / len : 0
      const x = a.x + (b.x - a.x) * t
      const y = a.y + (b.y - a.y) * t
      const k = 0.85 + ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1 * 0.3
      g.circle(x, y, r * k).fill(col).stroke({ color: leafy ? 0x1e3018 : 0x2a1a0e, width: 1.5 })
      if (logs) g.circle(x - r * 0.25, y - r * 0.25, r * 0.4 * k).fill({ color: leafy ? 0x5a7a3c : 0xa07a50, alpha: 0.8 })
    }
    carry = step - ((len - carry) % step)
  }
}

/** `feet`: only what lies on the floor, for doors and windows the raised map stands up itself. */
function drawShape(sh: Shape, layer: Container, background?: string, feet = false): void {
  const kind = sh.kind ?? (sh.type === 'line' ? 'wall' : isOpening(sh) ? 'prop' : 'floor')
  const fill = fillFor(sh.fill ?? KIND_FILL[kind] ?? 'stone', kind === 'wall')
  const alpha = sh.opacity ?? 1
  const g = new Graphics()
  g.alpha = alpha
  switch (sh.type) {
    case 'rect': {
      const a = parseCell(sh.from)
      const b = parseCell(sh.to)
      const x0 = Math.min(a.col, b.col)
      const y0 = Math.min(a.row, b.row)
      const w = (Math.abs(a.col - b.col) + 1) * CELL
      const h = (Math.abs(a.row - b.row) + 1) * CELL
      if (kind === 'wall') g.rect(MARGIN + x0 * CELL + 4, MARGIN + y0 * CELL + 5, w, h).fill({ color: 0x000000, alpha: 0.3 })
      g.rect(MARGIN + x0 * CELL, MARGIN + y0 * CELL, w, h).fill(kind === 'wall' && !sh.fill ? fillFor('wallstone') : fill)
      if (kind === 'prop') g.stroke({ color: 0x1a120b, width: 2, alpha: 0.8 })
      if (kind === 'wall') g.stroke({ color: 0x111114, width: 2 })
      break
    }
    case 'circle': {
      const c = center(sh.center)
      g.circle(c.x, c.y, sh.radius * CELL).fill(fill)
      if (kind === 'prop') g.stroke({ color: 0x1a120b, width: 2, alpha: 0.8 })
      break
    }
    case 'polygon': {
      const pts = sh.points.flatMap((p) => {
        const c = corner(p)
        return [c.x, c.y]
      })
      g.poly(pts).fill(fill)
      if (kind === 'wall' || kind === 'prop') g.stroke({ color: 0x111114, width: 2 })
      break
    }
    case 'line': {
      drawLine(sh, kind, layer, background)
      return
    }
    case 'object': {
      const b = objectBox(sh)
      const cell = parseCell(sh.cell)
      drawObject(
        layer,
        sh.what,
        { cx: MARGIN + b.cx * CELL, cy: MARGIN + b.cy * CELL, w: b.w * CELL, h: b.h * CELL, rot: b.rot },
        { color: sh.color, fill: sh.fill, style: sh.style, open: sh.open, broken: sh.broken, seed: cell.col * 7919 + cell.row * 104729 + sh.what.length, cell: CELL, alpha }
      )
      return
    }
    case 'door':
    case 'window': {
      const { ground, parts, marks } = build(sh)
      const xy = (p: [number, number][]): number[] => p.flatMap(([x, y]) => [MARGIN + x * CELL, MARGIN + y * CELL])
      const paint = (list: Mark[]): void => {
        for (const m of list) {
          if (m.width) g.poly(xy(m.p), false).stroke({ color: m.color, width: m.width * CELL, alpha: m.alpha ?? 1 })
          else g.poly(xy(m.p)).fill({ color: m.color, alpha: m.alpha ?? 1 })
        }
      }
      paint(ground)
      if (feet) break
      for (const q of [...parts].sort((a, b) => a.z[1] - b.z[1])) g.poly(xy(q.p)).fill(q.color).stroke({ color: q.ink ?? 0x15110d, width: 1.5 })
      paint(marks)
      break
    }
    case 'light': {
      // A small flame with a warm glow; the light itself is drawn by the fog.
      const c = center(sh.cell)
      const col = sh.color ? parseInt(sh.color.slice(1), 16) : 0xffb347
      g.blendMode = 'add'
      for (let i = 5; i >= 1; i--) g.circle(c.x, c.y, CELL * 0.12 * i).fill({ color: col, alpha: 0.05 })
      g.circle(c.x, c.y, CELL * 0.12).fill({ color: 0xffe2a0, alpha: 0.95 })
      break
    }
    case 'label': {
      const c = center(sh.cell)
      const tx = new Text({
        text: sh.text,
        style: {
          fill: sh.color ?? '#efe6d2',
          fontSize: sh.size ?? 18,
          fontFamily: 'Georgia, serif',
          fontStyle: 'italic',
          stroke: { color: '#000000', width: 3 }
        }
      })
      tx.anchor.set(0.5)
      tx.position.set(c.x, c.y)
      tx.alpha = alpha
      layer.addChild(tx)
      return
    }
  }
  layer.addChild(g)
  // Kind markers on top of the fill.
  if ((kind === 'difficult' || kind === 'hazard') && (sh.type === 'rect' || sh.type === 'circle' || sh.type === 'polygon')) {
    const m = new Graphics()
    const b = g.getLocalBounds()
    const mask = g.clone()
    for (let x = b.minX - b.height; x < b.maxX; x += 16) {
      m.moveTo(x, b.maxY).lineTo(x + b.height, b.minY)
    }
    m.stroke({ color: kind === 'hazard' ? 0xffb020 : 0x000000, width: 2, alpha: kind === 'hazard' ? 0.35 : 0.3 })
    m.mask = mask
    layer.addChild(mask, m)
  }
}

/** Things that burn or glow, and the light they throw: colour, reach in squares, strength. */
const GLOWS: Record<string, [number, number, number]> = {
  hearth: [0xff9a3c, 3.6, 0.55],
  campfire: [0xff9236, 4.2, 0.6],
  brazier: [0xffa048, 3.4, 0.55],
  crystals: [0x5fd0ff, 2.2, 0.4],
  mushrooms: [0x7fe0c0, 1.3, 0.22]
}

/** Warm pools of light round fires and lamps, stopped by walls. Laid over the map's furniture. */
function drawGlows(scene: Pick<SceneView, 'grid' | 'map'>): Sprite | null {
  const lit: { x: number; y: number; r: number; c: number; a: number }[] = []
  for (const sh of scene.map) {
    try {
      const own = sh.type === 'object' && !sh.broken ? objectDef(sh.what).shines : undefined
      if (sh.type === 'object' && (GLOWS[sh.what] || own)) {
        const [c, r, a] = GLOWS[sh.what] ?? [sh.color && !own!.flame ? parseInt(sh.color.slice(1), 16) : own!.color.reduce((v, q) => (v << 8) | Math.round(q * 255), 0), own!.r * 0.75, own!.power * 0.6]
        const b = objectBox(sh)
        // A hearth glows out of its mouth, not into the wall behind it.
        const out = sh.what === 'hearth' ? b.h * 0.3 : 0
        lit.push({ x: b.cx - Math.sin(b.rot) * out, y: b.cy + Math.cos(b.rot) * out, r, c, a })
      } else if (sh.type === 'light') {
        const c = parseCell(sh.cell)
        lit.push({ x: c.col + 0.5, y: c.row + 0.5, r: Math.min(7, 1.5 + sh.bright / (scene.grid.feet || 5)), c: sh.color ? parseInt(sh.color.slice(1), 16) : 0xffb060, a: 0.4 })
      }
    } catch {
      // skip a bad one
    }
  }
  if (!lit.length) return null
  const K = Math.max(4, Math.min(16, Math.floor(2048 / Math.max(scene.grid.cols, scene.grid.rows))))
  const cv = document.createElement('canvas')
  cv.width = scene.grid.cols * K
  cv.height = scene.grid.rows * K
  const ctx = cv.getContext('2d')!
  ctx.globalCompositeOperation = 'lighter'
  const walls = sightBlockers({ grid: scene.grid, map: scene.map.filter((s) => s.type !== 'object') }, 'light')
  for (const l of lit) {
    const near = walls.filter((s) => segDistance(l, s) <= l.r)
    const poly = visibilityPolygon(l, near, scene.grid)
    ctx.save()
    ctx.beginPath()
    poly.forEach((p, i) => (i ? ctx.lineTo(p.x * K, p.y * K) : ctx.moveTo(p.x * K, p.y * K)))
    ctx.closePath()
    ctx.clip()
    const g = ctx.createRadialGradient(l.x * K, l.y * K, 0, l.x * K, l.y * K, l.r * K)
    const rgb = `${(l.c >> 16) & 255},${(l.c >> 8) & 255},${l.c & 255}`
    g.addColorStop(0, `rgba(${rgb},${l.a})`)
    g.addColorStop(0.35, `rgba(${rgb},${l.a * 0.45})`)
    g.addColorStop(1, `rgba(${rgb},0)`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, cv.width, cv.height)
    ctx.restore()
  }
  const sp = new Sprite(Texture.from(cv))
  sp.position.set(MARGIN, MARGIN)
  sp.scale.set(CELL / K)
  sp.blendMode = 'add'
  sp.alpha = 0.6
  sp.label = 'glow'
  return sp
}

/** Rough box round a shape, in squares. */
function shapeBox(sh: Shape): [number, number, number, number] {
  if (sh.type === 'rect') {
    const a = parseCell(sh.from)
    const b = parseCell(sh.to)
    return [Math.min(a.col, b.col), Math.min(a.row, b.row), Math.max(a.col, b.col) + 1, Math.max(a.row, b.row) + 1]
  }
  if (sh.type === 'circle') {
    const c = parseCell(sh.center)
    return [c.col + 0.5 - sh.radius, c.row + 0.5 - sh.radius, c.col + 0.5 + sh.radius, c.row + 0.5 + sh.radius]
  }
  if (sh.type === 'polygon' || sh.type === 'line') {
    const p = sh.points.map(gridCorner)
    return [Math.min(...p.map((q) => q.x)), Math.min(...p.map((q) => q.y)), Math.max(...p.map((q) => q.x)), Math.max(...p.map((q) => q.y))]
  }
  if (sh.type === 'object') {
    const b = objectBox(sh)
    const r = Math.max(b.w, b.h) / 2
    return [b.cx - r, b.cy - r, b.cx + r, b.cy + r]
  }
  const c = parseCell(sh.cell)
  return [c.col, c.row, c.col + 1, c.row + 1]
}

/**
 * Draw the whole map recipe. Areas are painted into one ground picture; walls, doors and objects go on top in
 * their order. An area the recipe draws over something (a roof over a room, a floor laid on a wall) stays on top.
 * `upper`: this is a floor above another one, so voids and undrawn squares are left open to look down through.
 * `without`: shapes drawn elsewhere (a tree's crown on the raised map). `glow: false`: the light layer does the lamps.
 */
export function drawMap(scene: Pick<SceneView, 'grid' | 'map' | 'background'>, layer: Container, opts: { upper?: boolean; without?: (sh: Shape) => boolean; glow?: boolean; feet?: boolean } = {}): void {
  // Each map's painted pictures are its own: free them with it.
  for (const c of layer.removeChildren()) {
    if (c instanceof Sprite) c.destroy({ texture: true, textureSource: true })
    else {
      for (const s of c.children) if (s instanceof Sprite && s.label === 'ground') s.texture.destroy(true)
      c.destroy({ children: true })
    }
  }
  const { cols, rows } = scene.grid
  const base: AreaShape[] = []
  const rest: Shape[] = []
  const boxes: [number, number, number, number][] = []
  for (const sh of scene.map) {
    try {
      if (opts.without?.(sh)) continue
      const b = shapeBox(sh)
      const over = boxes.some((o) => b[0] < o[2] - 0.05 && b[2] > o[0] + 0.05 && b[1] < o[3] - 0.05 && b[3] > o[1] + 0.05)
      if (isArea(sh) && (!over || bridgeOf(sh) || (opts.upper && sh.kind === 'void'))) base.push(sh)
      else {
        rest.push(sh)
        boxes.push(b)
      }
    } catch (err) {
      console.warn('Could not draw shape', sh, err)
    }
  }
  const ground = new Sprite(
    Texture.from(
      paintGround({ grid: scene.grid, background: scene.background ?? (opts.upper ? null : '#1c1f25'), areas: base, walls: scene.map.filter((s) => s.type === 'line' || isOpening(s)), holes: !!opts.upper })
    )
  )
  ground.position.set(MARGIN, MARGIN)
  ground.setSize(cols * CELL, rows * CELL)
  layer.addChild(ground)
  const shapes = new Container()
  shapes.mask = new Graphics().rect(MARGIN, MARGIN, cols * CELL, rows * CELL).fill(0xffffff)
  layer.addChild(shapes.mask as Graphics, shapes)
  for (const sh of rest) {
    try {
      drawShape(sh, shapes, scene.background, opts.feet)
    } catch (err) {
      console.warn('Could not draw shape', sh, err)
    }
  }
  const glow = opts.glow === false ? null : drawGlows(scene)
  if (glow) layer.addChild(glow)
}

/** Only these shapes, on nothing: the pictures the raised map takes the tops of things from (raisedLayer.ts). */
export function drawShapes(shapes: Shape[], layer: Container, background?: string): void {
  for (const sh of shapes) {
    try {
      drawShape(sh, layer, background)
    } catch (err) {
      console.warn('Could not draw shape', sh, err)
    }
  }
}
