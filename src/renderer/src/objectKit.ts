import type { Graphics } from 'pixi.js'
import { fillColor, sideOfFill } from '../../shared/mapStuff'

/**
 * What the drawings of battlemap objects share: the colours of wood, stone, rock and iron, and small shapes with an ink
 * outline. An object may be made of any material (`fill`): `madeOf` sets the colours for as long as it is drawn, so
 * every drawing that uses them comes in that material without knowing it.
 */
const PLAIN = { wood: 0x7a5232, woodD: 0x5a3a20, woodL: 0x9a6c44, iron: 0x4a4a52, stone: 0x8a8a90, stoneD: 0x5e5e66, stoneL: 0xb0b0b6, rock: 0x6e6a64, rockD: 0x4a4642, rockL: 0x9a958c }
export const pal = { ...PLAIN }
export const INK = 0x1a120b

const FILLS: Record<string, string> = { stone: '#8a8a90', flagstone: '#8a8a90', rock: '#6e6a64', cobble: '#85807a', brick: '#8a4e3a', wood: '#7a5232', planks: '#7a5232', ice: '#a4c6d6' }

/** The colour of a fill as a number, or undefined. */
export function colourOf(fill: string | undefined): number | undefined {
  const c = fillColor(fill) ?? (fill ? FILLS[fill] : undefined)
  return c ? parseInt(c.slice(1), 16) : undefined
}

export function madeOf(fill: string | undefined, draw: () => void): void {
  const c = colourOf(fill)
  if (c !== undefined) {
    const side = sideOfFill(fill)
    const all = side === undefined
    if (all || side === 'boards') Object.assign(pal, { wood: c, woodD: shade(c, 0.72), woodL: shade(c, 1.28) })
    if (all || side === 'iron') pal.iron = c
    if (side !== 'boards' && side !== 'iron') Object.assign(pal, { stone: c, stoneD: shade(c, 0.68), stoneL: shade(c, 1.28), rock: c, rockD: shade(c, 0.66), rockL: shade(c, 1.36) })
  }
  try {
    draw()
  } finally {
    Object.assign(pal, PLAIN)
  }
}

export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shade(c: number, k: number): number {
  const r = Math.min(255, Math.max(0, Math.round(((c >> 16) & 255) * k)))
  const g = Math.min(255, Math.max(0, Math.round(((c >> 8) & 255) * k)))
  const b = Math.min(255, Math.max(0, Math.round((c & 255) * k)))
  return (r << 16) | (g << 8) | b
}

export type Draw = (g: Graphics, w: number, h: number, o: { color?: number; style?: string; open?: boolean; broken?: boolean; r: () => number; cell: number; rot: number }) => void

/** A soft shadow under a footprint. */
export function shadow(g: Graphics, w: number, h: number, round = false, k = 1): void {
  const dx = 3 * k
  const dy = 4 * k
  if (round) g.ellipse(dx, dy, w / 2, h / 2).fill({ color: 0x000000, alpha: 0.28 })
  else g.roundRect(-w / 2 + dx, -h / 2 + dy, w, h, 4).fill({ color: 0x000000, alpha: 0.28 })
}

export function box(g: Graphics, w: number, h: number, c: number, rad = 3): void {
  g.roundRect(-w / 2, -h / 2, w, h, rad).fill(c).stroke({ color: INK, width: 2, alpha: 0.85 })
  g.moveTo(-w / 2 + 3, -h / 2 + 2).lineTo(w / 2 - 3, -h / 2 + 2).stroke({ color: shade(c, 1.35), width: 2, alpha: 0.7 })
}

export function planks(g: Graphics, x0: number, y0: number, w: number, h: number, c: number, n: number, along: 'x' | 'y'): void {
  for (let i = 1; i < n; i++) {
    if (along === 'x') g.moveTo(x0, y0 + (h * i) / n).lineTo(x0 + w, y0 + (h * i) / n)
    else g.moveTo(x0 + (w * i) / n, y0).lineTo(x0 + (w * i) / n, y0 + h)
  }
  g.stroke({ color: shade(c, 0.7), width: 1.2, alpha: 0.9 })
}


/** A box, its middle at (x, y). */
export function slab(g: Graphics, x: number, y: number, w: number, h: number, c: number, rad = 2): void {
  g.roundRect(x - w / 2, y - h / 2, w, h, rad).fill(c).stroke({ color: INK, width: 1.6, alpha: 0.85 })
  g.moveTo(x - w / 2 + 2, y - h / 2 + 1.6).lineTo(x + w / 2 - 2, y - h / 2 + 1.6).stroke({ color: shade(c, 1.35), width: 1.4, alpha: 0.6 })
}
export function disc(g: Graphics, x: number, y: number, r: number, c: number, ink = 1.6): void {
  g.circle(x, y, r).fill(c).stroke({ color: INK, width: ink, alpha: 0.9 })
}
/** A bar or a stick with an ink outline. */
export function bar(g: Graphics, x0: number, y0: number, x1: number, y1: number, c: number, width: number): void {
  g.moveTo(x0, y0).lineTo(x1, y1).stroke({ color: INK, width: width + 2.4, cap: 'round' })
  g.moveTo(x0, y0).lineTo(x1, y1).stroke({ color: c, width, cap: 'round' })
}
/** A lump of stone, lit from the top left: facets round a high point. */
export function lump(g: Graphics, x: number, y: number, rx: number, ry: number, c: number, r: () => number): void {
  const n = 7 + Math.floor(r() * 3)
  const p: [number, number][] = Array.from({ length: n }, (_, i) => {
    const t = ((i + (r() - 0.5) * 0.5) / n) * Math.PI * 2
    const k = 0.8 + r() * 0.22
    return [x + Math.cos(t) * rx * k, y + Math.sin(t) * ry * k]
  })
  g.poly(p.flatMap(([a, b]) => [a + rx * 0.16, b + ry * 0.24])).fill({ color: 0x000000, alpha: 0.32 })
  g.poly(p.flat()).fill(c).stroke({ color: INK, width: 2.4, alpha: 0.9 })
  const [hx, hy] = [x - rx * 0.14, y - ry * 0.18]
  p.forEach((a, i) => {
    const b = p[(i + 1) % n]
    const t = Math.atan2((a[1] + b[1]) / 2 - y, (a[0] + b[0]) / 2 - x)
    g.poly([hx, hy, ...a, ...b]).fill(shade(c, 0.98 - 0.34 * Math.cos(t - 0.9) + (r() - 0.5) * 0.08))
  })
  g.poly(p.flatMap(([a, b]) => [hx + (a - hx) * 0.45, hy + (b - hy) * 0.45])).fill({ color: shade(c, 1.24), alpha: 0.75 })
}
export function flame(g: Graphics, x: number, y: number, r: number): void {
  g.circle(x, y, r).fill(0xff6a1a)
  g.circle(x, y - r * 0.12, r * 0.62).fill(0xffa63a)
  g.circle(x, y - r * 0.18, r * 0.3).fill(0xffe6a0)
}
