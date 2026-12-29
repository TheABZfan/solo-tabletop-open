/**
 * Arms for hulking two-legged monsters seen from above: a heavy round shoulder, an upper arm that swings out to the
 * elbow and a forearm that comes in ahead of the chest, ending in a fist (or in whatever the monster has there).
 */

import { OUT, dark, f, light, line, path, taper, wave, type Pt } from './kit'
import { furPoints, furStrokes, smooth } from './furKit'

export interface BruteArm {
  fill: string
  skin: string
  claw: string
  /** Shoulder, elbow and hand on the left. */
  sh: Pt
  elbow: Pt
  hand: Pt
  /** How thick the arm is at the shoulder, the elbow and the wrist. */
  w: [number, number, number]
  nails?: number
  fingers?: number
  fur?: string
  /** How much further ahead the left hand is held than the right. */
  ahead?: number
  /** Drawn in place of a hand, about 0,0 with the wrist below it. */
  end?: string
  /** The hand lies over the end of the forearm (a fist does) rather than under it. */
  over?: boolean
  /** Something on the forearm or the shoulder (a plate, stripes), given the elbow and the hand. */
  on?: (elbow: Pt, hand: Pt, sh: Pt) => string
}

/**
 * A left hand closed into a fist, seen from above with the knuckles ahead, about 0,0 with the wrist below: the back of
 * the hand, four knuckles in a row, the fingers bent down out of sight past them, the thumb folded in on the inner side.
 * An open hand from above looks like a foot, so hands that hold nothing are closed. `nail` lets claw tips show, hooked in under the knuckles.
 */
export function fist(fill: string, skin: string, k: number, o: { claw?: string; nail?: number; n?: number } = {}): string {
  const n = o.n ?? 4
  const w = (k * 1.9) / n
  let s = ''
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0 : -1 + (2 * i) / (n - 1)
    const [x, y] = [u * (k - w * 0.5) * 1.02, -k * (0.74 - 0.2 * u * u)]
    if (o.nail) s += path(taper([[x, y - k * 0.4], [x + k * 0.04, y - k * 0.62 - o.nail * 0.3], [x + k * 0.16, y - k * 0.6 - o.nail * 0.7], [x + k * 0.42, y - k * 0.55 - o.nail * 0.8]], w * 0.56, 0.8), o.claw ?? '#efe6cf', OUT, 0.8)
    // the finger past the knuckle, bent down and so in shade
    s += `<rect x="${f(x - w * 0.47)}" y="${f(y - k * 0.5)}" width="${f(w * 0.94)}" height="${f(k * 0.8)}" rx="${f(w * 0.4)}" fill="${dark(skin, 0.3)}" stroke="${OUT}" stroke-width="1.1"/>`
  }
  s += path(smooth([[-k * 0.98, -k * 0.5], [-k * 0.5, -k * 0.84], [k * 0.5, -k * 0.84], [k * 0.98, -k * 0.5], [k * 0.94, k * 0.3], [k * 0.56, k * 0.94], [-k * 0.56, k * 0.94], [-k * 0.94, k * 0.3]]), fill, OUT, 1.4)
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0 : -1 + (2 * i) / (n - 1)
    const [x, y] = [u * (k - w * 0.5) * 0.92, -k * (0.56 - 0.18 * u * u)]
    s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(w * 0.4)}" ry="${f(k * 0.2)}" fill="${light(skin, 0.24)}" opacity="0.75"/>` + (i ? line(`M${f(x - (k - w * 0.5) * 0.92 / (n - 1))} ${f(y - k * 0.22)} l0 ${f(k * 0.46)}`, dark(skin, 0.6), 1.1, 'opacity="0.7"') : '')
  }
  return s + path(taper([[k * 0.72, k * 0.62], [k * 1.22, k * 0.2], [k * 1.16, -k * 0.34], [k * 0.62, -k * 0.62]], k * 0.6, k * 0.44), fill, OUT, 1.2)
}

const half = (a: Pt, b: Pt, k = 0.5): Pt => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]

export function bruteArms(b: BruteArm, ph: number): string {
  const [w0, w1, w2] = b.w
  const over = b.over ?? !b.end
  const one = (s: number): string => {
    const hand: Pt = [b.hand[0], b.hand[1] - s]
    const elbow: Pt = [b.elbow[0], b.elbow[1] - s * 0.4]
    const m = half(elbow, hand)
    const fore = path(taper([elbow, [m[0] - w1 * 0.16, m[1] + w1 * 0.1], [m[0], m[1]], hand], w1 * 1.12, w2), b.fill, OUT, 1.6)
    const upper = path(taper([b.sh, [(b.sh[0] + elbow[0]) / 2, b.sh[1] - w0 * 0.06], [elbow[0] - w1 * 0.1, elbow[1] + w1 * 0.36], [elbow[0], elbow[1] - w1 * 0.08]], w0, w1), b.fill, OUT, 1.6)
    const cap = `<ellipse cx="${f(b.sh[0] - w0 * 0.08)}" cy="${f(b.sh[1])}" rx="${f(w0 * 0.56)}" ry="${f(w0 * 0.6)}" fill="${b.fill}" stroke="${OUT}" stroke-width="1.6"/>`
    const strokes = b.fur
      ? furStrokes(furPoints([[elbow[0], elbow[1], w1 * 0.42], [m[0], m[1], w1 * 0.42], [hand[0], hand[1] + 4, w2 * 0.4]], 18, 3), 7, b.fur, 1.2, 0.6)
      : line(`M${f(elbow[0] - w1 * 0.24)} ${f(elbow[1] - 3)} L${f(hand[0] - w2 * 0.24)} ${f(hand[1] + w2 * 0.7)}`, light(b.skin, 0.55), 2.2, 'opacity="0.38"')
    const furry = b.fur ? furStrokes(furPoints([[b.sh[0], b.sh[1] - w0 * 0.4, w0 * 0.34], [b.sh[0] - 2, b.sh[1], w0 * 0.46], [b.sh[0], b.sh[1] + w0 * 0.4, w0 * 0.3]], 20, 6, { fan: 1 }), 7, b.fur, 1.2, 0.6) : `<ellipse cx="${f(b.sh[0] - w0 * 0.2)}" cy="${f(b.sh[1] - w0 * 0.2)}" rx="${f(w0 * 0.24)}" ry="${f(w0 * 0.2)}" fill="${light(b.skin, 0.6)}" opacity="0.3"/>` + line(`M${f(b.sh[0] + w0 * 0.2)} ${f(b.sh[1] + w0 * 0.42)} Q${f(b.sh[0] - w0 * 0.3)} ${f(b.sh[1] + w0 * 0.46)} ${f(b.sh[0] - w0 * 0.46)} ${f(b.sh[1] + w0 * 0.1)}`, dark(b.skin, 0.55), 1.6, 'opacity="0.5"')
    const end = b.end ? `<g transform="translate(${f(hand[0])} ${f(hand[1])})">${b.end}</g>` : `<g transform="translate(${f(hand[0])} ${f(hand[1])}) rotate(8)">${fist(b.fill, b.skin, w2 * 0.8, { claw: b.claw, nail: (b.nails ?? 12) * 0.44, n: b.fingers ?? 4 })}</g>`
    // the two halves of the arm run into each other at the elbow
    const joint = `<circle cx="${f(elbow[0])}" cy="${f(elbow[1] - w1 * 0.04)}" r="${f(w1 * 0.5)}" fill="${b.fill}"/>`
    return (over ? '' : end) + fore + upper + joint + strokes + (over ? end : '') + (b.on ? b.on(elbow, hand, b.sh) : '') + cap + furry
  }
  const s = 2.6 * wave(ph)
  const a = (b.ahead ?? 6) / 2
  return one(a + s) + `<g transform="translate(200 0) scale(-1 1)">${one(-a - s)}</g>`
}
