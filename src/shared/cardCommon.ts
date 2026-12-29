import { CARD_H, CARD_W, K, P, clamp, flat, flatQuad, light, line, mix, poly, rng, shade, tint, type Ctx, type Pt } from './cardDraw'
import { arc, planks } from './cardCityDraw'
import { kit, kitOn } from './cardKit'
import { blob, sunSide } from './cardRich'

/**
 * Fields, bare trees, hedges, clouds, mountains, loose stones and towers (2026-12-23). They were plain shapes from the first
 * picture engine. What stands on its own is built in the round (cardBuilds.ts).
 */

const PI = Math.PI
const IRON = '#3c3a3e'

/**
 * A bare tree, limb by limb: every branch curves and thins to its twigs, with one outline round the whole. Returns the
 * limbs for its shadow, [from u, v, to u, v, half its thickness].
 */
export function bareTree(c: Ctx, X: number, z: number, H: number, bark: string, dress: 'snow' | 'frost' | undefined): [number, number, number, number, number][] {
  const q = kit(c, X, 0, z)
  const limbs: [number, number, number, number, number][] = []
  type Limb = { pts: Pt[]; w0: number; w1: number; ang: number; depth: number }
  const all: Limb[] = []
  const grow = (u: number, v: number, ang: number, len: number, w: number, depth: number): void => {
    // It bends a little as it goes, up toward the light.
    const bend = (c.r() - 0.5) * 0.5 + (PI / 2 - ang) * 0.14
    const pts: Pt[] = [[u, v]]
    const n = 4
    for (let i = 1; i <= n; i++) {
      const a = ang + bend * (i / n)
      const [pu, pv] = pts[i - 1]
      pts.push([pu + (Math.cos(a) * len) / n, pv + (Math.sin(a) * len) / n])
    }
    const w1 = w * (depth ? 0.66 : 0.3)
    const [eu, ev] = pts[n]
    all.push({ pts, w0: w, w1, ang, depth })
    limbs.push([u, v, eu, ev, w])
    if (!depth) return
    const end = ang + bend
    grow(eu, ev, end + 0.24 + c.r() * 0.36, len * (0.66 + c.r() * 0.18), w1, depth - 1)
    grow(eu, ev, end - 0.24 - c.r() * 0.36, len * (0.66 + c.r() * 0.18), w1, depth - 1)
    // A side shoot part of the way along.
    const [su, sv] = pts[2]
    if (depth < 5) grow(su, sv, ang + (c.r() < 0.5 ? 1 : -1) * (0.7 + c.r() * 0.4), len * 0.5, w * 0.42, Math.min(1, depth - 1))
  }
  const w0 = H * 0.026
  grow(0, H * 0.02, PI / 2 + (c.r() - 0.5) * 0.14, H * 0.3, w0, 5)
  const outline = ({ pts, w0: a, w1: b }: Limb, more: number): Pt[] => {
    const side = (e: number): Pt[] =>
      pts.map(([u, v], i): Pt => {
        const [pu, pv] = pts[Math.max(0, i - 1)]
        const [nu, nv] = pts[Math.min(pts.length - 1, i + 1)]
        const l = Math.hypot(nu - pu, nv - pv) || 1
        const w = a + ((b - a) * i) / (pts.length - 1) + more
        return [u - ((nv - pv) / l) * w * e, v + ((nu - pu) / l) * w * e]
      })
    return [...side(1), ...side(-1).reverse()]
  }
  const d = (pts: Pt[]): string => `M${pts.map(([u, v]) => q.m(u, v).map((n) => n.toFixed(1)).join(',')).join(' L')} Z`
  const ink = mix(shade(q.t(bark), 0.35), c.haze, 0.08)
  const edge = clamp(0.022 * H * 0.12, 1 / q.k, 2 / q.k)
  const roots: Pt[] = [[-w0 * 2.6, 0], [-w0 * 1.5, H * 0.015], [-w0, H * 0.07], [w0, H * 0.07], [w0 * 1.6, H * 0.015], [w0 * 2.8, 0], [w0 * 0.8, H * 0.012], [-w0 * 0.7, H * 0.01]]
  const paint = (path: string, fill: string, more = ''): void => void c.out.push(`<path d="${path}" fill="${fill}"${more}/>`)
  paint([...all.map((l) => d(outline(l, edge))), d(roots)].join(' '), ink, ` stroke="${ink}" stroke-width="1" stroke-linejoin="round"`)
  const body = q.t(bark)
  paint([...all.map((l) => d(outline(l, 0))), d(roots)].join(' '), body, ' stroke-linejoin="round"')
  const thick = all.filter((l) => l.w0 * q.k > 1.6)
  // The side away from the sun, and the grain of the bark.
  const e = sunSide(c)
  for (const l of thick) {
    const line = l.pts.map(([u, v], i): Pt => [u - e * Math.sin(l.ang) * (l.w0 + ((l.w1 - l.w0) * i) / 4) * 0.45, v])
    q.ln(line, shade(bark, 0.66), l.w0 * 0.7)
  }
  for (let i = 0; i < 10; i++) {
    const v = H * (0.04 + c.r() * 0.24)
    const u = (c.r() - 0.5) * w0 * 1.2
    q.ln([[u, v], [u + (c.r() - 0.5) * w0 * 0.3, v + H * 0.035]], shade(bark, i % 2 ? 0.55 : 1.3), w0 * 0.12)
  }
  if (dress)
    for (const l of all) {
      const flatness = Math.abs(Math.cos(l.ang))
      const up = Math.cos(l.ang) >= 0 ? 1 : -1
      const rim = outline(l, 0).slice(up > 0 ? 0 : l.pts.length, up > 0 ? l.pts.length : undefined)
      // Snow lies along the top of a branch; rime furs it all round, down to the last twig.
      if (dress === 'snow' && flatness > 0.15) q.ln(rim, '#f2f5fb', clamp(l.w0 * 1.1, 1.3 / q.k, 0.14))
      if (dress === 'frost') {
        q.ln(rim, '#f4f9fc', clamp(l.w0 * 0.6, 0.9 / q.k, 0.05))
        for (const [i, [u, v]] of l.pts.slice(1).entries()) {
          const a = l.ang + (i % 2 ? 0.8 : -0.8)
          const long = Math.min(0.3, H * 0.03)
          if (l.depth < 4) q.ln([[u, v], [u + Math.cos(a) * long, v + Math.sin(a) * long]], '#e6f0f6', clamp(0.02, 0.8 / q.k, 0.05))
        }
      }
    }
  return limbs
}
/** The stones, slits, door and corners of a tower's front, from x0 to x1 and h high. */
export function towerFront(c: Ctx, x0: number, x1: number, z: number, h: number, wall: string, o: { lit?: boolean; door?: boolean }): void {
  const q = kitOn(c, (x0 + x1) / 2, z)
  const w = (x1 - x0) / 2
  const line = shade(wall, 0.76)
  const row = clamp(0.5, 3.4 / q.k, 1.2)
  // Far off only some of the joints show.
  for (let v = row, i = 0; v < h; v += row, i++) {
    if (q.k > 9 || i % 2) q.ln([[-w, v], [w, v]], line, 0.02)
    if (q.k > 12) for (let u = -w + (i % 2 ? 0.45 : 0.9); u < w - 0.1; u += 0.95) q.ln([[u, v], [u, v - row]], line, 0.018)
  }
  for (let i = 0; i < h * 1.6; i++) {
    const v = Math.floor((c.r() * (h - row)) / row) * row
    const u = -w + c.r() * (2 * w - 0.9)
    q.dark([[u, v], [u + 0.85, v], [u + 0.85, v + row], [u, v + row]], 0.07, c.r() < 0.5 ? '#000' : '#fff2dc')
  }
  if (q.k > 7) for (const e of [-1, 1]) for (let v = 0, i = 0; v < h - row; v += row * 1.5, i++) q.rect(e < 0 ? -w : w - (i % 2 ? 0.5 : 0.75), e < 0 ? -w + (i % 2 ? 0.5 : 0.75) : w, v, v + row * 1.1, shade(wall, 1.1), 0.35)
  const slits = Math.max(1, Math.round(h / 4.5))
  for (let i = 0; i < slits; i++) {
    const on = c.r() < 0.6 && o.lit
    const v = 3 + (i * (h - 3.5)) / slits
    const arch = (r: number, top: number): Pt[] => [[-r, v - (r - 0.26)], [r, v - (r - 0.26)], [r, v + 0.95], ...arc(0, v + 0.95, r, top, 0, PI, 7), [-r, v + 0.95]]
    q.shape(arch(0.42, 0.52), shade(wall, 0.84), 0.7)
    q.shape(arch(0.26, 0.38), on ? '#ffcf6a' : c.time === 'night' ? '#20283c' : '#343c4a', 0.7)
    if (on) {
      q.ln([[0, v], [0, v + 1.25]], '#5a3a22', 0.05)
      light(c, ...q.m(0, v + 0.6), 1.4 * q.k, 0.45)
    }
    c.wreck?.openings.push({ q: [q.m(-0.26, v), q.m(0.26, v), q.m(0.26, v + 1.25), q.m(-0.26, v + 1.25)], door: false, z })
  }
  c.wreck?.faces.push({ at: (u, v) => q.m(u - w, v), long: 2 * w, high: h, z, stone: wall })
  if (!o.door) return
  const door = (r: number, base: number, top: number): Pt[] => [[-r, 0], [r, 0], [r, base], ...arc(0, base, r, top, 0, PI, 9), [-r, base]]
  q.shape(door(0.8, 1.7, 0.68), shade(wall, 0.8))
  q.shape(door(0.6, 1.65, 0.5), '#5e3c22')
  planks(q, -0.6, 0.6, 0, 1.8, '#5e3c22', 0.24)
  for (const v of [0.45, 1.5]) q.ln([[-0.56, v], [0.36, v]], IRON, 0.06)
  c.wreck?.openings.push({ q: [q.m(-0.6, 0), q.m(0.6, 0), q.m(0.6, 2.1), q.m(-0.6, 2.1)], door: true, z })
}

/** A range of far mountains: jagged peaks, one side in shade, with snow on the high ones. */
export function peaks(c: Ctx, base: number, amp: number, col: string, seed: number): void {
  const r = rng(seed)
  const lit = sunSide(c)
  const list: { x: number; w: number; h: number }[] = []
  for (let x = -60; x < CARD_W + 80; x += amp * (0.7 + r() * 0.6)) {
    const h = amp * (0.55 + 0.35 * (0.5 + 0.5 * Math.sin(x / 150 + seed)) + r() * 0.35)
    list.push({ x, h, w: h * (1.05 + r() * 0.5) })
  }
  const out: string[] = []
  const d = (pts: Pt[]): string => `M${pts.map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' L')} Z`
  // The low ones stand in front.
  for (const { x, w, h } of list.sort((a, b) => b.h - a.h)) {
    const top = base - h
    const slope = (e: number): Pt[] => Array.from({ length: 6 }, (_, i): Pt => {
      const t = i / 5
      return [x + e * w * t + (i && i < 5 ? (r() - 0.5) * w * 0.12 : 0), top + h * t ** 1.12 + (i && i < 5 ? (r() - 0.5) * h * 0.09 : 0)]
    })
    const [a, b] = [slope(-lit), slope(lit)]
    // The ridge between light and shade wanders down from the top.
    const spine: Pt[] = [0.25, 0.5, 0.75, 1].map((t, i): Pt => [x + w * (i % 2 ? 0.1 : -0.09) * lit + (r() - 0.5) * w * 0.12 - w * 0.12 * t * lit, top + h * t])
    const foot = CARD_H
    out.push(`<path d="${d([...[...a].reverse(), ...b, [b[5][0], foot], [a[5][0], foot]])}" fill="${mix(col, '#ffffff', 0.08)}"/>`)
    out.push(`<path d="${d([...[...a].reverse(), ...spine])}" fill="${shade(col, 0.86)}"/>`)
    if (h > amp * 0.72 || c.snow) {
      const cap = (side: Pt[], n: number): Pt => [side[0][0] + (side[n][0] - side[0][0]) * 0.8, side[0][1] + (side[n][1] - side[0][1]) * 0.8]
      const [l, m] = [cap(a, 2), cap(b, 2)]
      const mid = (l[1] + m[1]) / 2
      out.push(`<path d="${d([l, a[1], a[0], b[1], m, [x + (m[0] - x) * 0.6, mid - h * 0.07], [x + (m[0] - x) * 0.25, mid + h * 0.05], [x + (l[0] - x) * 0.3, mid - h * 0.06], [x + (l[0] - x) * 0.65, mid + h * 0.03]])}" fill="${mix(col, '#f4f7fd', 0.62)}"/>`)
    }
  }
  c.out.push(out.join(''))
}

/** A loose stone, w wide and h high to each side of its middle, with a face in the light and one in shade. */
export function scree(c: Ctx, x: number, y: number, w: number, h: number, col: string, z: number): void {
  const j = (n: number): number => n * (0.85 + c.r() * 0.3)
  const pts: Pt[] = [[x - w, y + h * 0.7], [x - j(w * 0.8), y - j(h * 0.3)], [x - j(w * 0.25), y - j(h)], [x + j(w * 0.45), y - j(h * 0.85)], [x + w, y + j(h * 0.1)], [x + j(w * 0.8), y + h * 0.7]]
  poly(c, pts, col, z)
  const mid: Pt = [x + w * 0.12, y - h * 0.1]
  flat(c, sunSide(c) > 0 ? [pts[0], pts[1], pts[2], mid] : [pts[3], pts[4], pts[5], mid], '#000', ' opacity="0.16"')
  flat(c, [pts[1], pts[2], pts[3], mid], '#fff', ' opacity="0.14"')
}

/** A clipped hedge from x0 to x1: bunches of leaves with a shaded foot. */
export function hedge(c: Ctx, x0: number, x1: number, z: number, col: string): void {
  const q = kitOn(c, 0, z)
  const green = q.t(col)
  const step = Math.max(0.42, 7 / q.k)
  const at = (u: number, v: number, rx: number, ry: number): string => {
    const [x, y] = q.m(u, v)
    return blob(c, x, y, rx * q.k, ry * q.k, 8)
  }
  const rows: string[][] = [1.12, 0.72, 0.34].map((v) => {
    const row: string[] = []
    for (let u = x0 + step * 0.4; u <= x1 - step * 0.3; u += step) row.push(at(u + (c.r() - 0.5) * 0.1, v + (c.r() - 0.5) * 0.06, step * 0.72, 0.3))
    return row
  })
  const ink = mix(shade(green, 0.4), c.haze, 0.15)
  const foot = q.m(x0 + 0.1, 0.4)
  const end = q.m(x1 - 0.1, 0)
  const base = `M${[foot, q.m(x1 - 0.1, 0.4), end, q.m(x0 + 0.1, 0)].map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L')} Z`
  c.out.push(`<path d="${base} ${rows.flat().join(' ')}" fill="${ink}" stroke="${ink}" stroke-width="${(q.sw(1) * 2).toFixed(1)}" stroke-linejoin="round"/><path d="${base}" fill="${shade(green, 0.6)}"/>`)
  for (const [i, tone] of [1.12, 0.9, 0.74].entries()) c.out.push(`<path d="${rows[i].join(' ')}" fill="${shade(green, tone)}"/>`)
  for (let i = 0; i < Math.min(160, (x1 - x0) * 9); i++) {
    const [u, v] = [x0 + 0.2 + c.r() * (x1 - x0 - 0.4), 0.15 + c.r() * 1.1]
    q.ln([[u - 0.05, v], [u, v + 0.05], [u + 0.06, v + 0.01]], shade(col, v > 0.7 ? 1.35 : i % 2 ? 0.6 : 1.1), 0.022)
  }
  if (c.snow) c.out.push(`<path d="${Array.from({ length: Math.floor((x1 - x0) / step) }, (_, i) => at(x0 + step * (i + 0.5), 1.34, step * 0.66, 0.14)).join(' ')}" fill="#f2f5fb"/>`)
}
