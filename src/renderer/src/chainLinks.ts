import type { Graphics } from 'pixi.js'

/**
 * Chains drawn link by link round a creature (ghostly chains, as they wrap and while
 * they hold). A band is a tilted loop round the token; links alternate face-on (an open oval) and
 * edge-on (a short bar), so it reads as a chain. The far side of the loop is drawn fainter.
 */
export interface ChainBand {
  /** Centre of the loop. */
  x: number
  y: number
  /** Half-width and half-height of the loop. */
  rx: number
  ry: number
  /** Slant of the loop: how far its right side drops (in units of ry). */
  tilt: number
}

/** A point on the loop at angle t, and the direction the chain runs there. */
export function bandPoint(b: ChainBand, t: number): { x: number; y: number; ang: number } {
  const x = b.x + Math.cos(t) * b.rx
  const y = b.y + Math.sin(t) * b.ry + Math.cos(t) * b.tilt * b.ry
  const dx = -Math.sin(t) * b.rx
  const dy = Math.cos(t) * b.ry - Math.sin(t) * b.tilt * b.ry
  return { x, y, ang: Math.atan2(dy, dx) }
}

/** Draw the links of one band from angle a0 to a1 (radians, a1 > a0). */
export function drawChain(
  g: Graphics,
  b: ChainBand,
  a0: number,
  a1: number,
  o: { link: number; color: number; color2: number; alpha: number; width?: number }
): void {
  const w = o.width ?? 1.6
  const r = (b.rx + b.ry) / 2
  const step = (o.link * 0.78) / Math.max(4, r)
  let i = 0
  for (let t = a0; t <= a1 + 1e-6; t += step, i++) {
    const p = bandPoint(b, t)
    // The near side of the loop (lower half on screen) is in front of the creature.
    const near = Math.sin(t) > -0.15
    const alpha = o.alpha * (near ? 1 : 0.4)
    const ca = Math.cos(p.ang)
    const sa = Math.sin(p.ang)
    if (i % 2 === 0) {
      const pts: number[] = []
      for (let j = 0; j < 12; j++) {
        const u = (j / 12) * Math.PI * 2
        const lx = Math.cos(u) * o.link * 0.5
        const ly = Math.sin(u) * o.link * 0.28
        pts.push(p.x + lx * ca - ly * sa, p.y + lx * sa + ly * ca)
      }
      g.poly(pts).stroke({ color: o.color, width: w * 1.6, alpha: alpha * 0.55 })
      g.poly(pts).stroke({ color: o.color2, width: w * 0.7, alpha })
    } else {
      const hx = ca * o.link * 0.42
      const hy = sa * o.link * 0.42
      g.moveTo(p.x - hx, p.y - hy).lineTo(p.x + hx, p.y + hy).stroke({ color: o.color, width: w * 2.4, alpha: alpha * 0.55, cap: 'round' })
      g.moveTo(p.x - hx, p.y - hy).lineTo(p.x + hx, p.y + hy).stroke({ color: o.color2, width: w * 0.9, alpha, cap: 'round' })
    }
  }
}

/** The three loops that bind a creature of radius r: one level, two slanted across each other. */
export function bindBands(x: number, y: number, r: number, scale = 1): ChainBand[] {
  return [
    { x, y: y - r * 0.05, rx: r * 1.08 * scale, ry: r * 0.34 * scale, tilt: 0 },
    { x, y: y - r * 0.3, rx: r * 1.0 * scale, ry: r * 0.26 * scale, tilt: 0.9 },
    { x, y: y + r * 0.3, rx: r * 1.0 * scale, ry: r * 0.26 * scale, tilt: -0.9 }
  ]
}

/** A point on a gentle curve from a to b (bend: sideways bulge as a share of the distance) at s in 0..1. */
export function curvePoint(a: { x: number; y: number }, b: { x: number; y: number }, bend: number, s: number): { x: number; y: number; ang: number } {
  const mx = (a.x + b.x) / 2 - (b.y - a.y) * bend
  const my = (a.y + b.y) / 2 + (b.x - a.x) * bend
  const u = 1 - s
  const x = u * u * a.x + 2 * u * s * mx + s * s * b.x
  const y = u * u * a.y + 2 * u * s * my + s * s * b.y
  const dx = 2 * u * (mx - a.x) + 2 * s * (b.x - mx)
  const dy = 2 * u * (my - a.y) + 2 * s * (b.y - my)
  return { x, y, ang: Math.atan2(dy, dx) }
}

/** Draw the links of a chain along that curve, from s0 to s1 (a chain lashing out from the caster). */
export function drawChainCurve(
  g: Graphics,
  a: { x: number; y: number },
  b: { x: number; y: number },
  bend: number,
  s0: number,
  s1: number,
  o: { link: number; color: number; color2: number; alpha: number; width?: number }
): void {
  const w = o.width ?? 1.6
  const len = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y) * (1 + Math.abs(bend)))
  const step = (o.link * 0.78) / len
  // Count links from the caster end so they don't crawl as the chain grows.
  let i = Math.ceil(s0 / step)
  for (let s = i * step; s <= s1 + 1e-6; s += step, i++) {
    const p = curvePoint(a, b, bend, s)
    const ca = Math.cos(p.ang)
    const sa = Math.sin(p.ang)
    if (i % 2 === 0) {
      const pts: number[] = []
      for (let j = 0; j < 12; j++) {
        const u = (j / 12) * Math.PI * 2
        const lx = Math.cos(u) * o.link * 0.5
        const ly = Math.sin(u) * o.link * 0.28
        pts.push(p.x + lx * ca - ly * sa, p.y + lx * sa + ly * ca)
      }
      g.poly(pts).stroke({ color: o.color, width: w * 1.6, alpha: o.alpha * 0.55 })
      g.poly(pts).stroke({ color: o.color2, width: w * 0.7, alpha: o.alpha })
    } else {
      const hx = ca * o.link * 0.42
      const hy = sa * o.link * 0.42
      g.moveTo(p.x - hx, p.y - hy).lineTo(p.x + hx, p.y + hy).stroke({ color: o.color, width: w * 2.4, alpha: o.alpha * 0.55, cap: 'round' })
      g.moveTo(p.x - hx, p.y - hy).lineTo(p.x + hx, p.y + hy).stroke({ color: o.color2, width: w * 0.9, alpha: o.alpha, cap: 'round' })
    }
  }
}
