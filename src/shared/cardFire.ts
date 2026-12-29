import { K, P, clamp, f, inkC, light, mix, moves, raw, shade, tint, type Ctx, type Pt } from './cardDraw'

/**
 * Fire that has got out of its fireplace (2026-12-26): tongues of flame that run together along a roof, a sill or a heap,
 * embers in what has burnt down, and the soot it leaves. A whole blaze is one thing that moves in a living picture.
 */

/** One tongue: the middle of its foot, how wide and how high, in pixels. */
export type Lick = [x: number, y: number, w: number, h: number]

/** How far the round foot of a tongue hangs, against its width. */
export const FOOT = 0.36
const lick = ([x, y, w, h]: Lick, sway: number): string =>
  `M${f(x - w / 2)},${f(y)} C${f(x - w * 0.78)},${f(y - h * 0.38)} ${f(x - w * 0.02 - sway * 0.8)},${f(y - h * 0.6)} ${f(x + sway)},${f(y - h)} C${f(x + w * 0.12 + sway * 1.3)},${f(y - h * 0.66)} ${f(x + w * 0.8)},${f(y - h * 0.36)} ${f(x + w / 2)},${f(y)} Q${f(x + w * 0.1)},${f(y + w * FOOT)} ${f(x - w / 2)},${f(y)} Z`
/** The colours of a fire from its edge to its heart, how wide and how tall each is, for any colour of flame. */
export const fireLayers = (col?: string): [fill: string, wide: number, tall: number][] => [
  [col ?? '#e8641e', 1, 1],
  [col ? mix(col, '#ffffff', 0.3) : '#ff9d32', 0.7, 0.76],
  [col ? mix(col, '#ffffff', 0.68) : '#ffe491', 0.36, 0.46]
]
/** One tongue of a blaze seen a moment later is three: a tall one between two low ones. */
export const TONGUES: readonly (readonly [aside: number, wide: number, tall: number])[] = [[-0.27, 0.56, 0.58], [0.28, 0.54, 0.68], [0, 0.72, 1]]

/** Flames at all these places, burning as one, and their light. */
export function blaze(c: Ctx, licks: Lick[], o: { col?: string; glow?: number } = {}): void {
  const list = licks.filter(([x, y, w, h]) => w > 0.8 && h > 1 && x > -40 && x < 1040 && y > -20)
  if (!list.length) return
  const r = c.r
  const sways = list.map(([, , w]) => TONGUES.map(() => (r() - 0.45) * w * 0.34))
  const still = fireLayers(o.col)
    .map(([fill, wide, tall], i) => {
      const d = list.map(([x, y, w, h], n) => TONGUES.map(([u, b, t], j) => lick([x + u * w * wide, y, w * wide * b, h * tall * t], sways[n][j] * (1 - i * 0.2))).join(' ')).join(' ')
      return `<path d="${d}" fill="${fill}"${i ? '' : ` stroke="${o.col ? shade(o.col, 0.45) : '#8a2f10'}" stroke-width="1.8" stroke-linejoin="round" paint-order="stroke"`}/>`
    })
    .join('')
  // Far off it stands still: each one that moves needs a picture of all that is before it.
  if (Math.max(...list.map((l) => l[3])) < 15) raw(c, still)
  else moves(c, { kind: 'blaze', licks: list, ...(o.col ? { col: o.col } : {}) }, still)
  if (o.glow === 0) return
  const [xs, ys] = [list.map((l) => l[0]), list.map((l) => l[1] - l[3] * 0.35)]
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)]
  const big = Math.max(...list.map((l) => l[3]))
  light(c, (x0 + x1) / 2, ys.reduce((a, b) => a + b, 0) / ys.length, Math.min(330, ((x1 - x0) / 2 + big * 1.7) * (o.glow ?? 1)), 0.9, o.col ?? '#ff9a4a')
}

/** Tongues of fire along a line on the picture: `high` tall in the middle, lower at its ends, each its own size. */
export function along(c: Ctx, a: Pt, b: Pt, high: number, wide = high * 0.6): Lick[] {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1])
  const n = Math.max(1, Math.min(9, Math.round(l / (wide * 0.62))))
  return Array.from({ length: n }, (_, i): Lick => {
    const t = clamp((i + 0.5 + (c.r() - 0.5) * 0.5) / n, 0, 1)
    const h = high * (0.45 + 0.55 * Math.sin(Math.PI * (0.15 + 0.7 * t))) * (0.62 + c.r() * 0.55)
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, wide * (0.75 + c.r() * 0.5), h]
  })
}

/** Glowing bits among the ashes, in a patch round (x, y). */
export function embers(c: Ctx, x: number, y: number, rx: number, ry: number, n = 9, glow = 0.4): void {
  const dots: string[] = ['', '']
  for (let i = 0; i < n; i++) {
    const [a, q] = [c.r() * 2 * Math.PI, Math.sqrt(c.r())]
    const s = clamp(rx * (0.03 + c.r() * 0.05), 0.5, 3)
    dots[i % 2] += `M${f(x + Math.cos(a) * q * rx - s)},${f(y + Math.sin(a) * q * ry)} l${f(s)},${f(-s * 0.7)} l${f(s)},${f(s * 0.7)} l${f(-s)},${f(s * 0.7)} Z `
  }
  raw(c, `<path d="${dots[0]}" fill="#ff6a22"/><path d="${dots[1]}" fill="#ffc05a"/>`)
  if (glow) light(c, x, y, Math.max(8, rx * 2.2), glow, '#ff9a4a')
}

/** Soot in a soft smear on the picture, from the line a-b upward. */
export function soot(c: Ctx, a: Pt, b: Pt, high: number, o = 0.5): void {
  const m: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const w = Math.max(2, Math.hypot(b[0] - a[0], b[1] - a[1]))
  raw(c, `<path d="M${f(a[0])},${f(a[1])} L${f(b[0])},${f(b[1])} Q${f(m[0] + w * 0.75)},${f(m[1] - high * 0.5)} ${f(m[0] + w * 0.28)},${f(m[1] - high)} Q${f(m[0] + w * 0.02)},${f(m[1] - high * 0.72)} ${f(m[0] - w * 0.22)},${f(m[1] - high * 0.94)} Q${f(m[0] - w * 0.8)},${f(m[1] - high * 0.5)} ${f(a[0])},${f(a[1])} Z" fill="#120d0b" opacity="${o.toFixed(2)}"${high > 7 ? ` filter="url(#blur1${c.id})"` : ''}/>`)
}

/** Fire on the ground at X, z: `wide` and `high` in metres. */
export function groundFire(c: Ctx, X: number, z: number, wide: number, high: number, o: { col?: string; glow?: number; Y?: number } = {}): void {
  const k = K(c, z)
  const Y = o.Y ?? 0
  blaze(c, along(c, P(c, X - wide / 2, Y, z), P(c, X + wide / 2, Y, z), high * k, Math.min(wide * 0.8, high * 0.62) * k), o)
}

/** Burnt black in patches, as one filter for each way of being burnt; `none` of them is in a picture without fire. */
export type Char = 'singed' | 'black' | 'faded' | 'aged'
const CHARS: Record<Char, [tone: string, veil: string]> = {
  singed: ['0.76 0.08 0.04 0 -0.02  0.06 0.74 0.05 0 -0.02  0.06 0.08 0.68 0 -0.02', '2.1 0 0 0 -0.86'],
  black: ['0.44 0.14 0.06 0 0.02  0.14 0.38 0.06 0 0.012  0.14 0.16 0.28 0 0.01', '2 0 0 0 -0.62'],
  faded: ['0.5 0.26 0.08 0 0.03  0.21 0.54 0.08 0 0.035  0.21 0.27 0.36 0 0.04', '1.5 0 0 0 -0.62'],
  // Not burnt: years of rain and moss.
  aged: ['0.62 0.2 0.06 0 0.01  0.16 0.68 0.08 0 0.02  0.14 0.2 0.56 0 0.01', '1.3 0 0 0 -0.66']
}
export const charFilter = (id: string, kind: Char): string =>
  `<filter id="${kind}${id}" x="-2%" y="-2%" width="104%" height="104%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.05 0.013" numOctaves="4" seed="11" result="n"/>` +
  `<feColorMatrix in="n" values="${kind === 'aged' ? '0 0 0 0 0.2  0 0 0 0 0.27  0 0 0 0 0.12' : '0 0 0 0 0.06  0 0 0 0 0.05  0 0 0 0 0.05'}  ${CHARS[kind][1]}"/><feComposite in2="SourceAlpha" operator="in" result="k"/>` +
  `<feColorMatrix in="SourceGraphic" values="${CHARS[kind][0]}  0 0 0 1 0" result="d"/><feMerge><feMergeNode in="d"/><feMergeNode in="k"/></feMerge></filter>`

/** Everything drawn since `from`, burnt. */
export function burn(c: Ctx, from: number, kind: Char): void {
  const body = c.out.splice(from).join('')
  if (body) raw(c, `<g filter="url(#${kind}${c.id})">${body}</g>`)
}
export const ashen = (c: Ctx, z: number, k = 1): string => tint(c, shade('#2a2320', k), z)
export const burntInk = (c: Ctx, z: number): string => mix(inkC(c, z), '#0c0806', 0.5)
