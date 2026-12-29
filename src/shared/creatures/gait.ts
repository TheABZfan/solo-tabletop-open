/**
 * Legs of a beast that is walking, seen from above: they stand under the body, so what shows is the bulge of the
 * shoulder or the haunch and a foot planted beside it. Every foot points the way the beast goes, the hind ones too
 * (a hind foot pointing backward is a beast lying flat on its belly), and diagonal pairs step together.
 */

import { OUT, dark, f, light, line, path, taper, wave, type Pt } from './kit'
import { at as along, furPoints, furStrokes, smooth, type Station } from './furKit'

export interface LegLook {
  /** What fills the limb (a gradient's url, or a colour), and the plain colour it is made from. */
  fill: string
  skin: string
  claw: string
  toes?: number
  /** How long the claws are. */
  nail?: number
  /** A round pillar of a foot with blunt nails along the front, like an elephant's. */
  pillar?: boolean
  /** Fur strokes in this colour. */
  fur?: string
}
export interface LegAt {
  /** Where the limb leaves the body and where the foot stands, on the left side, legs together. */
  root: Pt
  foot: Pt
  /** How thick it is at the top and at the ankle. */
  w: [number, number]
}

/** A foot flat on the ground, seen from above: the back of the foot, knuckled toes along its front, claws ahead; turned out by `out` degrees. */
export function foot(at: Pt, r: number, l: LegLook, out = 8): string {
  const n = l.toes ?? 4
  const nail = l.nail ?? r * 0.9
  const col = dark(l.skin, 0.16)
  if (l.pillar) {
    const nails = Array.from({ length: n }, (_, i) => { const a = n === 1 ? 0 : -0.62 + (1.24 * i) / (n - 1); return `<ellipse cx="${f(Math.sin(a) * r * 0.98)}" cy="${f(-Math.cos(a) * r * 0.98)}" rx="${f(r * 0.2)}" ry="${f(r * 0.24)}" fill="${l.claw}" stroke="${OUT}" stroke-width="0.9"/>` }).join('')
    return `<g transform="translate(${f(at[0])} ${f(at[1])}) rotate(${f(-out)})">${nails}<ellipse cx="0" cy="0" rx="${f(r)}" ry="${f(r)}" fill="${col}" stroke="${OUT}" stroke-width="1.3"/>${line(`M${f(-r * 0.6)} ${f(-r * 0.3)} Q0 ${f(-r * 0.72)} ${f(r * 0.6)} ${f(-r * 0.3)}`, light(l.skin, 0.35), 1.3, 'opacity="0.5"')}</g>`
  }
  if (!l.fur && nail) {
    // hide or scales: long knuckled toes spread ahead of a short foot
    let g = ''
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (n === 1 ? 0 : -0.62 + (1.24 * i) / (n - 1))
      const [c0, s0] = [Math.cos(a), Math.sin(a)]
      const R = r * (1.32 - Math.abs(c0) * 0.2)
      const w = (r * 2.1) / n
      const tip: Pt = [c0 * R, s0 * R]
      g += path(taper([tip, [c0 * (R + nail * 0.4), s0 * (R + nail * 0.45)], [c0 * (R + nail * 0.6), s0 * (R + nail * 0.8)], [c0 * (R + nail * 0.6), s0 * R - nail]], w * 0.72, 0.8), l.claw, OUT, 0.8)
      g += path(taper([[c0 * r * 0.2, s0 * r * 0.2], [c0 * r * 0.6, s0 * r * 0.6], [c0 * r, s0 * r], [c0 * (R + 1), s0 * (R + 1)]], w * 1.12, w * 0.86), col, OUT, 1.1) + line(`M${f(c0 * r * 0.75 - 1)} ${f(s0 * r * 0.75)} L${f(c0 * R - 1)} ${f(s0 * R + 1)}`, light(l.skin, 0.45), 1.4, 'opacity="0.55"')
    }
    return `<g transform="translate(${f(at[0])} ${f(at[1])}) rotate(${f(-out)})">${g}${path(smooth([[-r * 0.86, -r * 0.2], [0, -r * 0.62], [r * 0.86, -r * 0.2], [r * 0.66, r * 0.66], [0, r * 1.12], [-r * 0.66, r * 0.66]]), dark(l.skin, 0.06), OUT, 1.2)}${line(`M${f(-r * 0.44)} ${f(-r * 0.2)} Q${f(-r * 0.5)} ${f(r * 0.3)} ${f(-r * 0.2)} ${f(r * 0.7)}`, light(l.skin, 0.4), 1.8, 'opacity="0.45"')}</g>`
  }
  let nails = ''
  let toes = ''
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0 : -1 + (2 * i) / (n - 1)
    const [x, y] = [k * r * 0.74, -r * (0.74 - Math.abs(k) * 0.34)]
    if (nail) nails += path(taper([[x, y], [x + k * nail * 0.2, y - nail * 0.5], [x + k * nail * 0.24, y - nail * 0.8], [x + k * nail * 0.14, y - nail * 1.2]], r * 0.42, 0.8), l.claw, OUT, 0.8)
    toes += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f((r * 1.15) / n + 0.6)}" ry="${f(r * 0.42)}" fill="${light(l.skin, 0.06)}" stroke="${OUT}" stroke-width="0.9"/>`
  }
  const pad = `<ellipse cx="0" cy="${f(r * 0.12)}" rx="${f(r)}" ry="${f(r * 1.04)}" fill="${col}" stroke="${OUT}" stroke-width="1.3"/><ellipse cx="${f(-r * 0.24)}" cy="${f(r * 0.14)}" rx="${f(r * 0.44)}" ry="${f(r * 0.5)}" fill="${light(l.skin, 0.35)}" opacity="0.35"/>`
  return `<g transform="translate(${f(at[0])} ${f(at[1])}) rotate(${f(-out)})">${nails}${pad}${toes}</g>`
}

/** A foreleg (left): the forearm comes out from under the shoulder and reaches ahead to the foot. */
export function foreleg(a: LegAt, l: LegLook, step: number): string {
  const [rx, ry] = a.root
  const [fx, fy] = [a.foot[0], a.foot[1] - step]
  const [w0, w1] = a.w
  const elbow: Pt = [Math.min(rx, fx) - w1 * 0.12, ry * 0.62 + fy * 0.38]
  return (
    foot([fx, fy], w1 * 0.66, l) +
    path(taper([[rx, ry], [rx - w0 * 0.1, ry - w0 * 0.1], elbow, [fx, fy + w1 * 0.45]], w0, w1 * 0.86), l.fill, OUT, 1.5) +
    (l.fur ? furStrokes(furPoints([[rx, ry, w0 * 0.4], [elbow[0], elbow[1], w0 * 0.34], [fx, fy, w1 * 0.4]], 16, 3), 6, l.fur, 1.1, 0.6) : line(`M${f(elbow[0] - w1 * 0.16)} ${f(elbow[1] + 3)} L${f(fx - w1 * 0.22)} ${f(fy + w1 * 0.5)}`, light(l.skin, 0.55), 1.8, 'opacity="0.35"'))
  )
}

/** A hind leg (left): the swell of the haunch at the body's edge, and the foot flat under it, toes ahead. */
export function hindleg(a: LegAt, l: LegLook, step: number): string {
  const [rx, ry] = a.root
  const [fx, fy] = [a.foot[0], a.foot[1] - step]
  const [w0, w1] = a.w
  return (
    foot([fx, fy], w1 * 0.66, l, 12) +
    `<ellipse cx="${f(rx)}" cy="${f(ry - step * 0.4)}" rx="${f(w0 * 0.42)}" ry="${f(w0 * 0.62)}" fill="${l.fill}" stroke="${OUT}" stroke-width="1.5" transform="rotate(14 ${f(rx)} ${f(ry)})"/>` +
    (l.fur ? furStrokes(furPoints([[rx - w0 * 0.05, ry - w0 * 0.4, w0 * 0.24], [rx - w0 * 0.1, ry, w0 * 0.34], [rx, ry + w0 * 0.4, w0 * 0.2]], 18, 5), 6, l.fur, 1.1, 0.6) : line(`M${f(rx - w0 * 0.22)} ${f(ry - w0 * 0.3)} Q${f(rx - w0 * 0.34)} ${f(ry)} ${f(rx - w0 * 0.22)} ${f(ry + w0 * 0.26)}`, light(l.skin, 0.55), 2, 'opacity="0.38"'))
  )
}

/** Four legs in mid-stride: the left fore and right hind ahead, the others behind, shifting a little as it breathes. */
export function walking(fore: LegAt | null, hind: LegAt | null, l: LegLook, ph: number, stride = 5): string {
  const s = stride + 2.4 * wave(ph, 0.1)
  const side = (dir: number): string => (hind ? hindleg(hind, l, -s * dir * 0.8) : '') + (fore ? foreleg(fore, l, s * dir) : '')
  return side(1) + `<g transform="translate(200 0) scale(-1 1)">${side(-1)}</g>`
}

/** Many pairs of legs down a long body, a wave of steps running along it: a short limb out from the flank and the foot ahead of it. */
export function manyLegs(st: Station[], us: number[], l: LegLook, ph: number, o: { w?: number; out?: number; reach?: number } = {}): string {
  const { w = 14, out = 9, reach = 12 } = o
  let s = ''
  for (let i = us.length - 1; i >= 0; i--) for (const v of [-1, 1]) {
    const q = 3.6 * Math.sin((ph + i * 0.3 + (v > 0 ? 0.5 : 0)) * Math.PI * 2)
    const e = along(st, us[i], v * 0.8)
    const mid = along(st, us[i])
    // which way is out: a body that winds turns its legs with it a little
    const side = e[0] < mid[0] ? -1 : 1
    const [x, y] = side < 0 ? e : [200 - e[0], e[1]]
    const at: Pt = [x - out, y - reach + q]
    const g = foot(at, w * 0.6, l, 16) + path(taper([[x + 5, y + 4], [x - out * 0.4, y + 1], [x - out * 0.85, y - reach * 0.3 + q * 0.5], [at[0], at[1] + w * 0.3]], w * 1.2, w * 0.8, 12), l.fill, OUT, 1.4) + line(`M${f(x - out * 0.7)} ${f(y - 1)} L${f(at[0] - w * 0.16)} ${f(at[1] + w * 0.5)}`, light(l.skin, 0.55), 1.6, 'opacity="0.38"')
    s += side < 0 ? g : `<g transform="translate(200 0) scale(-1 1)">${g}</g>`
  }
  return s
}
