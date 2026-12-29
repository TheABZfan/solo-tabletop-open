/**
 * The body shared by the big two-legged monsters seen from above: a lit, muscled back, arms reaching ahead, legs
 * behind. Trolls, demons, devils and the like put their own head, hide, wings and weapons on it.
 */

import { OUT, both, cubic, dark, f, light, line, path, radial, taper, wave, type Pt } from './kit'
import { furPoints, furStrokes, tube, type Station } from './furKit'
import { isLying } from './pose'
import { blot, soft, vol } from './volume'

export const st3 = (p: [number, number, number][]): Station[] => p

/** Curved claws (or talons, or nails) fanned out from a hand or foot. */
export const talons = (x: number, y: number, L: number, col = '#e8dcc0', dir = -1, n = 3, w = 5): string =>
  Array.from({ length: n }, (_, i) => (n === 1 ? 0 : -0.85 + (1.7 * i) / (n - 1)))
    .map((a) => path(taper([[x + a * 7, y], [x + a * 11, y + dir * L * 0.4], [x + a * 12, y + dir * L * 0.7], [x + a * 9, y + dir * L]], w, 0.9), col, OUT, 0.8))
    .join('')

/** A pair of horns from the head: how they start, bend and end (left side), thick to thin, with rings. */
export const hornPair = (c: [Pt, Pt, Pt, Pt], w: number, col: string): string => {
  const p = (t: number): Pt => { const u = 1 - t; return [0, 1].map((i) => u * u * u * c[0][i] + 3 * u * u * t * c[1][i] + 3 * u * t * t * c[2][i] + t * t * t * c[3][i]) as Pt }
  return both(path(taper(c, w, 1.4), col, OUT, 1.2) + [0.2, 0.34, 0.48, 0.62].map((t) => { const a = p(t); const b = p(t + 0.05); const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const k = (w * (1 - t) + 1) * 0.42; return line(`M${f(a[0] - ((b[1] - a[1]) / l) * k)} ${f(a[1] + ((b[0] - a[0]) / l) * k)} L${f(a[0] + ((b[1] - a[1]) / l) * k)} ${f(a[1] - ((b[0] - a[0]) / l) * k)}`, dark(col, 0.45), 1, 'opacity="0.7"') }).join(''))
}

export interface RigIn {
  id: string
  skin: string
  ph: number
  /** Half the width of the shoulders, of the hips, and where the body ends. */
  w?: number
  hip?: number
  end?: number
  /** The left hand, how far the elbow stands out, and how thick the arm is at the shoulder and the wrist. */
  hand?: Pt
  elbow?: number
  arm?: [number, number]
  grip?: 'claw' | 'fist' | 'paw'
  legs?: 'claw' | 'foot' | 'hoof' | 'none'
  leg?: number
  claw?: string
  nails?: number
  /** Fur strokes in this colour, tufts at the edges. */
  fur?: string
  /** How marked the muscles are (0 to 1). */
  muscle?: number
}
export interface RigOut {
  defs: string
  /** Fill for the torso and for round parts (a head, a hand). */
  fill: string
  round: string
  legs: string
  arms: string
  torso: string
  st: Station[]
  /** Where the hands are now: on the ground the right one lies back beside the hip, its weapon dropped. */
  L: Pt
  R: Pt
  lying: boolean
  /** A point on the left (-1) or right (1) arm, t from shoulder (0) to hand (1): which way the arm runs, half its width. */
  arm: (side: number, t: number) => { p: Pt; dir: Pt; half: number }
  /** Shade and light over the torso. */
  shine: string
}

export function rig(r: RigIn): RigOut {
  const { id, skin, ph } = r
  const w = r.w ?? 38
  const hip = r.hip ?? w * 0.52
  const end = r.end ?? 136
  // on the ground: one arm flung out ahead, the other back beside the body, the legs trailing
  const lying = isLying()
  const sw = lying ? 0 : 3 * wave(ph)
  const [hx, hy] = r.hand ?? [47, 52]
  const [a0, a1] = r.arm ?? [w * 0.56, w * 0.36]
  const claw = r.claw ?? '#e8dcc0'
  const sx = 100 - w * 0.8
  const el = r.elbow ?? 12
  const fill = `url(#${id}V)`
  const round = `url(#${id}R)`
  const st = st3([[100, 72, w * 0.62], [100, 81, w * 0.95], [100, 92, w], [100, 107, w * 0.8], [100, 121, (w * 0.62 + hip) / 2], [100, end - 6, hip], [100, end, hip * 0.5]])
  // the arms' curves, as on the left side
  const ahead = (s: number): [Pt, Pt, Pt, Pt] => [[sx, 88], [hx - el * 0.5, 96], [hx - el, 76], [hx, hy + s]]
  const flung: [Pt, Pt, Pt, Pt] = [[sx, 90], [sx - 16, 92], [sx - 24, 112], [sx - 15, 134]]
  const arm = (side: number, t: number): { p: Pt; dir: Pt; half: number } => {
    const c = side < 0 ? ahead(sw) : lying ? flung : ahead(-sw)
    const [a, b] = [cubic(c, Math.max(0, t - 0.02)), cubic(c, Math.min(1, t + 0.02))]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const p = cubic(c, t)
    const m = side < 0 ? 1 : -1
    return { p: [side < 0 ? p[0] : 200 - p[0], p[1]], dir: [(m * (b[0] - a[0])) / l, (b[1] - a[1]) / l], half: (a0 + (a1 - a0) * t) / 2 }
  }
  const armOne = (s: number, back = false): string => {
    const y = hy + s
    const top = ahead(s)
    if (back) return path(taper(flung, a0, a1), round, OUT, 1.5) + `<g transform="translate(${f(sx - 15)} 136) rotate(190)"><ellipse rx="${f(a1 * 0.72)}" ry="${f(a1 * 0.62)}" fill="${round}" stroke="${OUT}" stroke-width="1.2"/>${r.grip === 'fist' ? '' : talons(0, -4, r.nails ?? 17, claw, -1, 4, a1 * 0.36)}</g>`
    let g = path(taper(top, a0, a1), round, OUT, 1.5)
    if (r.fur) g += furStrokes(furPoints(st3([[sx - 4, 90, a0 * 0.4], [hx - el * 0.4, 84, a0 * 0.4], [hx - el * 0.4, 68, a1 * 0.5], [hx, y, a1 * 0.4]]), 20, 3), 7, r.fur, 1.1, 0.65)
    else g += line(`M${f(hx - el * 0.5 - 1)} ${f(86)} Q${f(hx - el - 1)} 76 ${f(hx - 4)} ${f(y + 12)}`, light(skin, 0.5), 2, 'opacity="0.4"')
    if (r.grip === 'fist') g += `<ellipse cx="${hx}" cy="${f(y - 2)}" rx="${f(a1 * 0.72)}" ry="${f(a1 * 0.66)}" fill="${round}" stroke="${OUT}" stroke-width="1.3"/>` + line(`M${f(hx - a1 * 0.36)} ${f(y - a1 * 0.5)} l0.6 5 M${hx} ${f(y - a1 * 0.62)} l0 5 M${f(hx + a1 * 0.36)} ${f(y - a1 * 0.5)} l-0.6 5`, dark(skin, 0.5), 1.4)
    else g += `<ellipse cx="${hx}" cy="${f(y - 2)}" rx="${f(a1 * 0.72)}" ry="${f(a1 * 0.62)}" fill="${round}" stroke="${OUT}" stroke-width="1.2"/>` + talons(hx, y - 6, r.nails ?? 17, claw, -1, r.grip === 'paw' ? 4 : 4, a1 * 0.36)
    return g
  }
  const legK = r.legs ?? 'claw'
  const lw = r.leg ?? w * 0.52
  const legOne = (s: number, bent = false): string =>
    legK === 'none'
      ? ''
      : lying
        ? path(taper([[92, end - 14], [100 - hip * 1.2, end + 4], [100 - hip * (bent ? 2.1 : 1.3), end + 14], [100 - hip * (bent ? 1.2 : 1.5), end + 38]], lw, lw * 0.5), round, OUT, 1.4) +
          (legK === 'claw' ? talons(100 - hip * (bent ? 1.2 : 1.5), end + 38, 12, claw, 1) : `<ellipse cx="${f(100 - hip * (bent ? 1.2 : 1.5))}" cy="${f(end + 41)}" rx="${f(lw * 0.32)}" ry="${f(lw * 0.45)}" fill="${legK === 'hoof' ? claw : round}" stroke="${OUT}" stroke-width="1.2"/>`)
      : path(taper([[90, end - 12], [100 - hip * 1.5, end - 10], [100 - hip * 1.6, end + 8], [100 - hip * 1.05, end + 15 + s]], lw, lw * 0.52), round, OUT, 1.4) +
        (legK === 'claw' ? talons(100 - hip * 1.05, end + 15 + s, 12, claw, 1) : legK === 'hoof' ? path(`M${f(100 - hip * 1.05 - 6)} ${f(end + 13 + s)} h12 l2 9 h-16 Z`, claw, OUT, 1.1) : `<ellipse cx="${f(100 - hip * 1.1)}" cy="${f(end + 17 + s)}" rx="${f(lw * 0.4)}" ry="${f(lw * 0.3)}" fill="${round}" stroke="${OUT}" stroke-width="1.2"/>`)
  const mir = (g: string): string => `<g transform="translate(200 0) scale(-1 1)">${g}</g>`
  const m = r.muscle ?? 0.6
  const torso = path(tube(st, r.fur ? { jag: 3, seed: 6, from: 0.08, to: 0.96, per: 6 } : {}), fill, OUT, 1.7)
  const blades = r.fur
    ? furStrokes(furPoints(st, 80, 5, { fan: 1 }), 8, r.fur, 1.2, 0.6) + furStrokes(furPoints(st, 28, 9, { fan: 1 }).filter((p) => p.v < 0.1), 7, light(skin, 0.45), 1, 0.6)
    : both(line(`M${f(100 - w * 0.16)} 84 Q${f(100 - w * 0.62)} 86 ${f(100 - w * 0.5)} 106 M${f(100 - w * 0.1)} 110 Q${f(100 - w * 0.42)} 112 ${f(100 - w * 0.34)} 126`, dark(skin, 0.5), 1.8, `opacity="${f(m)}"`) + line(`M${f(100 - w * 0.2)} 86 Q${f(100 - w * 0.56)} 89 ${f(100 - w * 0.46)} 104`, light(skin, 0.45), 1.2, `opacity="${f(m * 0.8)}"`)) + line(`M100 82 L100 ${end - 8}`, dark(skin, 0.5), 2.2, `opacity="${f(m * 0.9)}"`)
  const shine = blot(id, 'l', 100 - w * 0.42, 89, w * 0.5, 13) + blot(id, 'd', 100 + w * 0.6, 100, w * 0.5, 22) + blades
  return {
    defs: vol(`${id}V`, skin, 100 - w, 100 + w) + radial(`${id}R`, skin, { lift: 0.32 }) + soft(id),
    fill,
    round,
    legs: legOne(-sw * 0.5) + mir(legOne(sw * 0.5, true)),
    arms: armOne(sw) + mir(armOne(-sw, lying)),
    torso: torso + shine,
    st,
    L: [hx, hy + sw - 2],
    R: lying ? [200 - sx + 15, 136] : [200 - hx, hy - sw - 2],
    lying,
    arm,
    shine
  }
}

/** A band round both arms (a bracer, a cuff, a wrapping) from t0 to t1 along them, square to the arm wherever it lies. */
export function armBands(r: RigOut, t0: number, t1: number, fill: string, w = 1.2, sides: number[] = [-1, 1]): string {
  return sides.map((side) => {
    const steps = [0, 0.25, 0.5, 0.75, 1].map((k) => r.arm(side, t0 + (t1 - t0) * k))
    const edge = (q: (typeof steps)[number], s: number): string => `${f(q.p[0] - q.dir[1] * (q.half + 1) * s)} ${f(q.p[1] + q.dir[0] * (q.half + 1) * s)}`
    const round = (q: (typeof steps)[number]): string => `${f(q.p[0] + q.dir[0] * 4)} ${f(q.p[1] + q.dir[1] * 4)}`
    const end = steps[steps.length - 1]
    return path(`M${steps.map((q) => edge(q, 1)).join(' L')} Q${round(end)} ${edge(end, -1)} L${steps.slice(0, -1).reverse().map((q) => edge(q, -1)).join(' L')} Q${round(steps[0])} ${edge(steps[0], 1)} Z`, fill, OUT, w)
  }).join('')
}

/** What belongs to a hand (a palm, a pincer), drawn for the standing left hand at `from`, put on both hands. */
export function onHands(r: RigOut, from: Pt, g: string): string {
  if (!r.lying) return both(g)
  return g + `<g transform="translate(${f(r.R[0])} ${f(r.R[1])}) rotate(170) scale(-1 1) translate(${f(-from[0])} ${f(-from[1])})">${g}</g>`
}

/** Something of its own drawn upright from the hand at 0,0: held ahead, or dropped beside the body. */
export function gripped(r: RigOut, lean: number, size: number, g: string): string {
  const [x, y, a] = r.lying ? [166, 118, 158] : [...r.R, lean]
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(a)}) scale(${size})">${g}</g>`
}

/** Big weapons and tools held out ahead in a fist at p: drawn upright, turned a little by lean degrees. */
export function held(kind: string, p: Pt, c: { metal: string; wood?: string; trim?: string; glow?: string }, lean = 6, size = 1): string {
  // dropped: it lies along the body on the side of the hand that held it
  const lying = isLying()
  const [x, y] = lying ? ([p[0] < 100 ? 34 : kind === 'axe' ? 156 : 166, 118] as Pt) : p
  if (lying) lean = p[0] < 100 ? -16 : 158
  const wood = c.wood ?? '#5a3a22'
  const m = c.metal
  const haft = (up: number, down: number, w = 5): string => line(`M0 ${down} L0 ${-up}`, OUT, w + 2.6) + line(`M0 ${down} L0 ${-up}`, wood, w) + line(`M-1 ${down} L-1 ${-up}`, light(wood, 0.4), w * 0.22)
  let g = ''
  if (kind === 'fork') g = haft(30, 52) + path('M-2.6 -30 L-2.6 -38 L-13 -38 Q-15 -50 -13 -62 L-9 -45 L-3 -45 L0 -68 L3 -45 L9 -45 L13 -62 Q15 -50 13 -38 L2.6 -38 L2.6 -30 Z', m, OUT, 1.2)
  else if (kind === 'spear') g = haft(36, 54) + path('M-7 -36 Q-8 -50 0 -68 Q8 -50 7 -36 L0 -31 Z', m, OUT, 1.2) + line('M0 -34 L0 -62', light(m, 0.5), 1.4)
  else if (kind === 'glaive') g = haft(30, 54) + path('M-4 -28 L4 -28 L6 -40 Q17 -52 8 -74 Q8 -58 -3 -50 L-8 -44 L-4 -40 Z', m, OUT, 1.3) + line('M7 -42 Q14 -54 9 -68', light(m, 0.6), 1.4)
  else if (kind === 'mace') g = haft(26, 24, 6) + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path d="M-4 -9 L0 -19 L4 -9 Z" transform="translate(0 -36) rotate(${a})" fill="${m}" stroke="${OUT}" stroke-width="0.9"/>`).join('') + `<circle cx="0" cy="-36" r="11" fill="${m}" stroke="${OUT}" stroke-width="1.4"/><circle cx="-3" cy="-40" r="4" fill="${light(m, 0.5)}" opacity="0.6"/>`
  else if (kind === 'axe') g = haft(46, 34, 6) + path('M4 -24 L4 -48 Q18 -56 28 -50 Q36 -36 28 -20 Q18 -18 4 -24 Z', m, OUT, 1.4) + path('M-4 -26 L-4 -46 Q-18 -54 -28 -48 Q-36 -36 -28 -22 Q-18 -18 -4 -26 Z', m, OUT, 1.4) + line('M27 -47 Q33 -36 27 -23 M-27 -45 Q-33 -36 -27 -25', light(m, 0.6), 1.8)
  else if (kind === 'sword') g = path('M-7 -12 L-6 -60 L0 -76 L6 -60 L7 -12 Z', m, OUT, 1.4) + line('M0 -16 L0 -62', light(m, 0.55), 2.4) + path('M-17 -14 Q0 -19 17 -14 L18 -7 Q0 -12 -18 -7 Z', c.trim ?? '#a8823a', OUT, 1.2) + line('M0 -6 L0 12', OUT, 7) + line('M0 -6 L0 12', wood, 4.6) + `<circle cx="0" cy="15" r="4.4" fill="${c.trim ?? '#a8823a'}" stroke="${OUT}" stroke-width="1"/>`
  else if (kind === 'club') g = path('M-4 22 L-4.6 -6 Q-12 -34 -9 -58 Q0 -70 9 -58 Q12 -34 4.6 -6 L4 22 Q0 26 -4 22 Z', wood, OUT, 1.5) + line('M-4 -20 Q-6 -36 -3 -52 M3 -10 Q5 -26 3 -40', dark(wood, 0.45), 1.4) + [[-7, -46], [6, -52], [1, -34], [-5, -30]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="2.4" fill="${m}" stroke="${OUT}" stroke-width="0.8"/>`).join('')
  else if (kind === 'scepter') g = haft(28, 34, 4.6) + `<circle cx="0" cy="-36" r="8.6" fill="${c.glow ?? m}" stroke="${OUT}" stroke-width="1.2"/><circle cx="-2.6" cy="-39" r="2.8" fill="#fff" opacity="0.7"/>` + path('M-8 -26 Q0 -32 8 -26 L6 -20 Q0 -24 -6 -20 Z', c.trim ?? m, OUT, 1)
  return g ? `<g transform="translate(${f(x)} ${f(y)}) rotate(${lean}) scale(${size})">${g}</g>` : ''
}
