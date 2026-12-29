import { z } from 'zod'
import { OUT, TAU, dark, f, glow, light, line, mirror, path, radial, scales, taperPts, type Drawn, type Pt } from './creatures/kit'
import { smooth } from './creatures/furKit'

/**
 * Shapes the GM draws itself: for a sprite (parts laid over or under a template, or a whole creature) and for the
 * pictures of a signature move (signatureMoves.ts). Data only, never code or SVG text: every part is a path, an oval, a blob
 * or a limb with a colour, a finish and a few simple motions. Drawn like every creature: seen from above in a 200 × 200 box,
 * facing up, centred on 100,100.
 */

const N = z.number().min(-100).max(300)
const Point = z.tuple([N, N])

export const PART_FINISHES = ['round', 'flat', 'metal', 'glow'] as const
export const PART_MOTIONS = ['sway', 'spin', 'breathe', 'bob', 'flap', 'orbit', 'flicker', 'wave'] as const

const MotionSchema = z.object({
  kind: z.enum(PART_MOTIONS),
  amount: z.number().min(-180).max(180).optional().describe('sway degrees; breathe, flap, flicker percent; bob, orbit, wave units'),
  times: z.number().int().min(1).max(6).optional().describe('Times per 2-second loop (default 1)'),
  delay: z.number().min(0).max(1).optional().describe('Where in the loop it starts'),
  at: Point.optional().describe('Pivot (default the centre, 100,100)'),
  way: z.number().min(-360).max(360).optional().describe('bob: direction in degrees, 0 is forward')
})

export const DrawnPartSchema = z.object({
  path: z
    .string()
    .min(4)
    .max(1500)
    .regex(/^\s*[Mm][MmLlHhVvCcSsQqTtAaZz0-9eE+\-.,\s]+$/, 'An SVG path: letters M L H V C S Q T A Z and numbers.')
    .optional(),
  oval: z.array(N).min(3).max(4).optional().describe('[x, y, radius] or [x, y, rx, ry]'),
  blob: z.array(Point).min(3).max(40).optional().describe('Points of a smooth closed outline'),
  limb: z
    .object({ through: z.array(Point).min(2).max(12), from: z.number().min(0.2).max(80), to: z.number().min(0.2).max(80) })
    .optional()
    .describe('A tapering limb, horn, tail or tentacle: a smooth line through points, wide `from` to wide `to`'),
  fill: z.string().max(20).optional().describe('"#rrggbb", a colour name, a colour slot of the template, or "none"'),
  edge: z.string().max(20).optional().describe('Outline colour (default near black), or "none"'),
  width: z.number().min(0).max(30).optional().describe('Outline width (default 1.3)'),
  opacity: z.number().min(0.05).max(1).optional(),
  finish: z.enum(PART_FINISHES).optional().describe('round (lit, default), flat, metal, or glow (soft light, no outline)'),
  scales: z.boolean().optional().describe('A scale pattern over it'),
  both: z.boolean().optional().describe('And its mirror image on the other side'),
  under: z.boolean().optional().describe('Under the template’s own drawing instead of over it'),
  move: z.union([MotionSchema, z.array(MotionSchema).min(1).max(3)]).optional()
})
export type DrawnPart = z.infer<typeof DrawnPartSchema>

/** One picture: at most this much, so that it stays quick to draw. */
export const DrawnPartsSchema = z.array(DrawnPartSchema).min(1).max(60)

/** What is wrong with a drawing that the schema can't say, or null. `known`: is this a colour it may use? */
export function checkParts(parts: DrawnPart[], known: (c: string) => boolean): string | null {
  for (const [i, p] of parts.entries()) {
    const shapes = [p.path, p.oval, p.blob, p.limb].filter(Boolean).length
    if (shapes !== 1) return `part ${i + 1}: give one shape: path, oval, blob or limb.`
    for (const c of [p.fill, p.edge]) if (c && c !== 'none' && !known(c)) return `part ${i + 1}: "${c}" is not a colour. Use "#rrggbb", a colour name or one of the template's colour slots.`
    if (!p.limb && p.move && [p.move].flat().some((m) => m.kind === 'wave')) return `part ${i + 1}: only a limb can wave.`
  }
  return null
}

/** Points along a smooth open line through the given ones. */
function through(pts: Pt[], per = 8): Pt[] {
  if (pts.length === 2) return pts
  const out: Pt[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]]
    for (let k = 0; k < per; k++) {
      const t = k / per
      const q = (n: 0 | 1): number => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t)
      out.push([q(0), q(1)])
    }
  }
  return [...out, pts[pts.length - 1]]
}

/** A limb with a wave running down it: still at its root, freest at its tip. */
function waved(pts: Pt[], amount: number, turn: number): Pt[] {
  const n = pts.length - 1
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(n, i + 1)]
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const w = amount * (i / n) * Math.sin(TAU * (turn - (i / n) * 0.8))
    return [p[0] - ((b[1] - a[1]) / d) * w, p[1] + ((b[0] - a[0]) / d) * w]
  })
}

export interface DrawnLayers {
  defs: string
  /** Solid parts under and over the template's body, and the light under and over everything. */
  below: string
  above: string
  lightBelow: string
  lightAbove: string
}

/** The parts at one moment of their loop (phase 0 to 1). `colour` turns a name or a slot into "#rrggbb". */
export function drawParts(parts: DrawnPart[], phase: number, colour: (c: string) => string, id = 'dp'): DrawnLayers {
  const out: DrawnLayers = { defs: '', below: '', above: '', lightBelow: '', lightAbove: '' }
  parts.forEach((p, i) => {
    const moves = p.move ? [p.move].flat() : []
    const turnOf = (m: (typeof moves)[number]): number => phase * (m.times ?? 1) + (m.delay ?? 0)
    const key = `${id}${i}`
    const lit = p.finish === 'glow'
    const base = p.fill === 'none' ? 'none' : colour(p.fill ?? '#6a6a6a')
    let fill = base
    if (base !== 'none') {
      if (lit) {
        out.defs += glow(key, base)
        fill = `url(#${key})`
      } else if (p.finish === 'metal') {
        out.defs += `<linearGradient id="${key}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light(base, 0.45)}"/><stop offset="0.35" stop-color="${base}"/><stop offset="0.5" stop-color="${light(base, 0.6)}"/><stop offset="0.62" stop-color="${dark(base, 0.2)}"/><stop offset="1" stop-color="${dark(base, 0.5)}"/></linearGradient>`
        fill = `url(#${key})`
      } else if (p.finish !== 'flat') {
        out.defs += radial(key, base)
        fill = `url(#${key})`
      }
    }
    let d = p.path?.trim() ?? ''
    if (p.oval) {
      const [x, y, rx, ry = rx] = p.oval
      const [a, b] = [Math.abs(rx), Math.abs(ry)]
      d = `M${f(x - a)} ${f(y)} a${f(a)} ${f(b)} 0 1 0 ${f(2 * a)} 0 a${f(a)} ${f(b)} 0 1 0 ${f(-2 * a)} 0 Z`
    } else if (p.blob) d = smooth(p.blob as Pt[])
    else if (p.limb) {
      let pts = through(p.limb.through as Pt[])
      for (const m of moves) if (m.kind === 'wave') pts = waved(pts, m.amount ?? 6, turnOf(m))
      d = taperPts(pts, p.limb.from, p.limb.to)
    }
    const edge = p.edge ? (p.edge === 'none' ? 'none' : colour(p.edge)) : lit ? 'none' : OUT
    const width = edge === 'none' ? 0 : (p.width ?? 1.3)
    let s = base === 'none' ? line(d, edge, width) : path(d, fill, edge, width)
    if (p.scales && base !== 'none' && !lit) {
      out.defs += scales(`${key}s`, dark(base, 0.5))
      s += `<path d="${d}" fill="url(#${key}s)"/>`
    }
    let alpha = p.opacity ?? 1
    for (const m of moves) {
      const [x, y] = m.at ?? [100, 100]
      const w = Math.sin(TAU * turnOf(m))
      const about = (t: string): string => `translate(${f(x)} ${f(y)}) ${t} translate(${f(-x)} ${f(-y)})`
      let t = ''
      if (m.kind === 'sway') t = about(`rotate(${((m.amount ?? 6) * w).toFixed(2)})`)
      else if (m.kind === 'spin') t = about(`rotate(${(360 * (turnOf(m) % 1) * ((m.amount ?? 1) < 0 ? -1 : 1)).toFixed(1)})`)
      else if (m.kind === 'breathe') t = about(`scale(${(1 + ((m.amount ?? 4) / 100) * w).toFixed(4)})`)
      else if (m.kind === 'flap') t = about(`scale(${(1 - ((m.amount ?? 30) / 100) * (0.5 + 0.5 * w)).toFixed(4)} 1)`)
      else if (m.kind === 'bob') {
        const a = ((m.way ?? 0) * Math.PI) / 180
        t = `translate(${f(Math.sin(a) * (m.amount ?? 3) * w)} ${f(-Math.cos(a) * (m.amount ?? 3) * w)})`
      } else if (m.kind === 'orbit') {
        const a = TAU * turnOf(m)
        t = `translate(${f(Math.sin(a) * (m.amount ?? 10))} ${f(-Math.cos(a) * (m.amount ?? 10))})`
      } else if (m.kind === 'flicker') alpha *= 1 - (Math.abs(m.amount ?? 40) / 100) * (0.5 + 0.3 * w + 0.2 * Math.sin(TAU * turnOf(m) * 3 + 1))
      if (t) s = `<g transform="${t}">${s}</g>`
    }
    if (alpha < 0.999) s = `<g opacity="${Math.max(0, alpha).toFixed(3)}">${s}</g>`
    if (p.both) s += mirror(s)
    if (lit) out[p.under ? 'lightBelow' : 'lightAbove'] += s
    else out[p.under ? 'below' : 'above'] += s
  })
  return out
}

/** A template's own drawing with the GM's parts round it. `top` is light that lies over everything. */
export function withParts(d: Drawn, l: DrawnLayers): Drawn & { top?: string } {
  return {
    defs: d.defs + l.defs,
    body: l.below + d.body + l.above,
    under: (d.under ?? '') + l.lightBelow,
    ...(d.shadow !== undefined ? { shadow: d.shadow + l.below + l.above } : {}),
    ...(l.lightAbove ? { top: l.lightAbove } : {})
  }
}

/** A picture on its own (a signature move's), as one SVG. */
export function pictureSvg(parts: DrawnPart[], phase: number, colour: (c: string) => string, px: number): string {
  const l = drawParts(parts, phase, colour)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 200 200"><defs>${l.defs}</defs>${l.lightBelow}${l.below}${l.above}${l.lightAbove}</svg>`
}
