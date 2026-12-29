/**
 * Finds room for the names on a map: each keeps its usual spot when that is free, else it moves to the nearest place
 * round it that touches no other name, mark, title, compass or scale. No name is ever dropped: with no free place at
 * all it takes the least crowded one.
 */

export interface Spot {
  /** The middle of the text's baseline (or its start or end, by `anchor`). */
  x: number
  y: number
  anchor?: 'start' | 'middle' | 'end'
  /** Turned, in radians, about that point. */
  turn?: number
}
type Pt = [number, number]

const NARROW = /[iljtfrI.,:;'’!| ()-]/
const BROAD = /[mwMWQO@&]/
/** About how wide a text is in the maps' serif face. */
export function textWidth(text: string, size: number, spacing = 0): number {
  let w = 0
  for (const ch of text) w += (NARROW.test(ch) ? 0.31 : BROAD.test(ch) ? 0.82 : /[A-Z0-9]/.test(ch) ? 0.67 : 0.51) * size + spacing
  return w
}

export const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]

/** The box a text fills at a spot. */
export function textBox(s: Spot, width: number, size: number): Pt[] {
  const pad = size * 0.12
  const x0 = (s.anchor === 'start' ? 0 : s.anchor === 'end' ? -width : -width / 2) - pad
  const [c, d] = [Math.cos(s.turn ?? 0), Math.sin(s.turn ?? 0)]
  return rect(x0, -size * 0.78, x0 + width + pad * 2, size * 0.26).map(([x, y]) => [s.x + x * c - y * d, s.y + x * d + y * c])
}

/** Do two convex shapes overlap? */
export function overlap(a: Pt[], b: Pt[]): boolean {
  for (const [p, q] of [[a, b], [b, a]])
    for (let i = 0; i < p.length; i++) {
      const [x0, y0] = p[i]
      const [x1, y1] = p[(i + 1) % p.length]
      const [nx, ny] = [y1 - y0, x0 - x1]
      const [pd, qd] = [p, q].map((s) => s.map(([x, y]) => x * nx + y * ny))
      if (Math.max(...pd) <= Math.min(...qd) + 1e-6 || Math.max(...qd) <= Math.min(...pd) + 1e-6) return false
    }
  return true
}

export class LabelRoom {
  private readonly hard: Pt[][] = []
  private readonly soft: Pt[][] = []
  constructor(
    private readonly w: number,
    private readonly h: number,
    private readonly margin: number
  ) {}
  /** Nothing is written over this. */
  block(shape: Pt[]): void {
    this.hard.push(shape)
  }
  /** Better not written over, if there is room elsewhere. */
  avoid(shape: Pt[]): void {
    this.soft.push(shape)
  }
  /** Take the first free spot for a text, or the one with least in its way. */
  take(spots: Spot[], width: number, size: number): Spot {
    let best = spots[0]
    let least = Infinity
    for (const s of spots) {
      const b = textBox(s, width, size)
      const out = b.some(([x, y]) => x < this.margin || y < this.margin || x > this.w - this.margin || y > this.h - this.margin)
      const cost = (out ? 25 : 0) + this.hard.filter((q) => overlap(b, q)).length * 10 + this.soft.filter((q) => overlap(b, q)).length
      if (cost < least) {
        least = cost
        best = s
      }
      if (cost === 0) break
    }
    this.hard.push(textBox(best, width, size))
    return best
  }
}

/** Spots round a mark: under it as usual, then over, beside and at the corners, then further out. */
export function roundMark(x: number, y: number, rx: number, up: number, down: number, size: number): Spot[] {
  const out: Spot[] = []
  for (const far of [0, size * 0.9, size * 2]) {
    const [t, b] = [y - up - far - size * 0.3, y + down + far + size * 0.8]
    out.push({ x, y: b }, { x, y: t })
    for (const [s, anchor] of [[1, 'start'], [-1, 'end']] as const) out.push({ x: x + s * (rx + far + size * 0.25), y: y + size * 0.3, anchor })
    for (const s of [1, -1]) for (const v of [b, t]) out.push({ x: x + s * (rx + far + size), y: v })
    for (const [s, anchor] of [[1, 'start'], [-1, 'end']] as const) for (const v of [b, t]) out.push({ x: x + s * (rx * 0.4 + far * 0.5), y: v, anchor })
  }
  return out
}

/** Spots for the name of an area: its middle, then rings round that. */
export function roundMiddle(x: number, y: number, size: number, reach: number): Spot[] {
  const out: Spot[] = [{ x, y }]
  for (let r = size; r <= Math.max(size * 3, reach); r += size * 0.9)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.PI / 2
      out.push({ x: x + Math.cos(a) * r * 1.5, y: y + Math.sin(a) * r })
    }
  return out
}
