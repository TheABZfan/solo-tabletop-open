import { z } from 'zod'

/**
 * Drawings made with a pen on a letter or paper: a child's dog, a map to a cave, a lock taken apart. The GM gives strokes on a sheet 100
 * wide; the app draws them as a hand would, with the pen swelling and thinning, lines that miss their corners, and circles that don't
 * quite close. How good the hand is, is `skill`.
 */

/** Numbers from 0 to 1 that are always the same for the same words. */
export function seeded(s: string | number): () => number {
  let h = 2166136261
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A smooth line that wanders between -1 and 1. */
export function wander(seed: string | number): (x: number) => number {
  const r = seeded(seed)
  const v: number[] = []
  return (x) => {
    const i = Math.max(0, Math.floor(x))
    const f = x - i
    const u = f * f * (3 - 2 * f)
    while (v.length <= i + 1) v.push(r() * 2 - 1)
    return v[i] * (1 - u) + v[i + 1] * u
  }
}

type P = [number, number]
const Coord = z.number().min(-20).max(320)
const PointSchema = z.tuple([Coord, Coord])
const points = (min: number) => z.array(PointSchema).min(min).max(80)

export const StrokeSchema = z
  .object({
    /** Straight from point to point. */
    line: points(2).optional(),
    /** A smooth line through the points. */
    curve: points(2).optional(),
    /** A smooth line that comes back to where it began. */
    closed: points(3).optional(),
    /** [x, y, radius] or [x, y, across, up, turn in degrees]. */
    round: z.array(z.number().min(-180).max(320)).min(3).max(5).optional(),
    /** [x, y, width, height] from the top left corner. */
    box: z.tuple([Coord, Coord, z.number().positive().max(300), z.number().positive().max(300)]).optional(),
    /** A smooth line with an arrow head at its end. */
    arrow: points(2).optional(),
    dots: points(1).optional(),
    /** Slanting lines that fill the shape with these corners. */
    shade: points(3).optional(),
    gap: z.number().min(0.6).max(12).optional(),
    say: z.string().min(1).max(60).optional(),
    at: PointSchema.optional(),
    size: z.number().min(2).max(24).optional(),
    pen: z.number().min(0.1).max(5).optional()
  })
  .strict()
  .refine((s) => !!(s.line || s.curve || s.closed || s.round || s.box || s.arrow || s.dots || s.shade || (s.say && s.at)), {
    message: 'a stroke needs one of line, curve, closed, round, box, arrow, dots, shade, or say with at'
  })
export type Stroke = z.infer<typeof StrokeSchema>

export const SKILLS = ['crude', 'plain', 'careful'] as const
export const DRAWING_SPOTS = ['top', 'left', 'right', 'bottom', 'over'] as const

export const DrawingSchema = z
  .object({
    where: z.enum(DRAWING_SPOTS).optional(),
    /** Over the paper: its top left corner, in hundredths of the paper across and down. */
    at: z.tuple([z.number().min(0).max(100), z.number().min(0).max(100)]).optional(),
    /** Hundredths of the paper's width. */
    width: z.number().min(8).max(100).optional(),
    /** How high the drawing's own sheet is (it is 100 wide). */
    high: z.number().min(5).max(300),
    skill: z.enum(SKILLS).optional(),
    pen: z.number().min(0.1).max(5).optional(),
    ink: z.string().max(12).optional(),
    strokes: z.array(StrokeSchema).min(1).max(160)
  })
  .strict()
export type Drawing = z.infer<typeof DrawingSchema>

const n2 = (n: number): string => String(Math.round(n * 100) / 100)

/** Points close together along a smooth line through these. */
function smooth(p: P[], closed: boolean): P[] {
  const q = closed ? [p[p.length - 1], ...p, p[0], p[1]] : [p[0], ...p, p[p.length - 1]]
  const out: P[] = []
  for (let i = 1; i < q.length - 2; i++) {
    const steps = Math.max(4, Math.min(40, Math.ceil(Math.hypot(q[i + 1][0] - q[i][0], q[i + 1][1] - q[i][1]) / 1.1)))
    for (let s = 0; s < steps; s++) {
      const t = s / steps
      const on = (j: 0 | 1): number =>
        0.5 * (2 * q[i][j] + (q[i + 1][j] - q[i - 1][j]) * t + (2 * q[i - 1][j] - 5 * q[i][j] + 4 * q[i + 1][j] - q[i + 2][j]) * t * t + (3 * q[i][j] - q[i - 1][j] - 3 * q[i + 1][j] + q[i + 2][j]) * t * t * t)
      out.push([on(0), on(1)])
    }
  }
  out.push(q[q.length - 2])
  return out
}

function straight(p: P[]): P[] {
  const out: P[] = []
  for (let i = 1; i < p.length; i++) {
    const [[x0, y0], [x1, y1]] = [p[i - 1], p[i]]
    const steps = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1.2))
    for (let s = 0; s < steps; s++) out.push([x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps])
  }
  out.push(p[p.length - 1])
  return out
}

/** The drawing as the shapes and words inside an <svg> 100 wide and `high` high. */
export function drawStrokes(d: Pick<Drawing, 'strokes' | 'skill' | 'pen'>, seed: string, escape: (s: string) => string): string {
  const r = seeded(seed)
  const loose = { crude: 1.5, plain: 0.6, careful: 0.18 }[d.skill ?? 'plain']
  const usual = d.pen ?? 0.7
  const out: string[] = []

  /** One pull of the pen: it wanders, starts and ends thin, and swells on the way. */
  const pull = (pts: P[], w: number): void => {
    const [nx, ny, nw] = [wander(r()), wander(r()), wander(r())]
    let len = 0
    const way = pts.map(([x, y], i): [number, number, number] => {
      if (i) len += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1])
      const off = (n: (x: number) => number): number => loose * (n(len / 9) * 0.8 + n(len / 3 + 40) * 0.18)
      return [x + off(nx), y + off(ny), len]
    })
    const [one, other]: [P[], P[]] = [[], []]
    way.forEach(([x, y, l], i) => {
      const [a, b] = [way[Math.max(i - 1, 0)], way[Math.min(i + 1, way.length - 1)]]
      const m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const [tx, ty] = [(b[0] - a[0]) / m, (b[1] - a[1]) / m]
      const t = w * 0.5 * Math.min(1, 0.35 + l / 3, 0.25 + (len - l) / 4) * (1 + nw(l / 7) * 0.45)
      one.push([x - ty * t, y + tx * t])
      other.unshift([x + ty * t, y - tx * t])
    })
    out.push(`<path d="M${[...one, ...other].map(([x, y]) => `${n2(x)} ${n2(y)}`).join('L')}Z"/>`)
  }
  const round = (x: number, y: number, a: number, b: number, turn: number): P[] => {
    const from = r() * Math.PI * 2
    const past = loose > 1 ? 0.5 : 0.15
    const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)]
    return Array.from({ length: 45 }, (_, k): P => {
      const g = from + (k / 44) * (Math.PI * 2 + past)
      const grow = 1 + (k / 44 - 0.5) * loose * 0.05
      const [u, v] = [Math.cos(g) * a * grow, Math.sin(g) * b * grow]
      return [x + u * c - v * s, y + u * s + v * c]
    })
  }
  const shade = (p: P[], gap: number, w: number): void => {
    const turn = 0.9 + (r() - 0.5) * 0.2
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    const laid = p.map(([x, y]): P => [x * c + y * s, -x * s + y * c])
    const ys = laid.map((q) => q[1])
    for (let y = Math.min(...ys) + gap / 2; y < Math.max(...ys); y += gap * (0.8 + r() * 0.4)) {
      const cuts: number[] = []
      laid.forEach((q, i) => {
        const o = laid[(i + 1) % laid.length]
        if (q[1] > y !== o[1] > y) cuts.push(q[0] + ((y - q[1]) / (o[1] - q[1])) * (o[0] - q[0]))
      })
      cuts.sort((a, b) => a - b)
      for (let i = 0; i + 1 < cuts.length; i += 2) pull(straight([cuts[i], cuts[i + 1]].map((x): P => [x * c - y * s, x * s + y * c])), w * 0.6)
    }
  }

  for (const s of d.strokes) {
    const w = s.pen ?? usual
    if (s.line) pull(straight(s.line), w)
    if (s.curve) pull(smooth(s.curve, false), w)
    if (s.closed) pull(smooth(s.closed, true), w)
    if (s.round) {
      const [x, y, a, b = a, turn = 0] = s.round
      pull(round(x, y, Math.abs(a), Math.abs(b), turn), w)
    }
    if (s.box) {
      const [x, y, a, b] = s.box
      const j = (): number => (r() - 0.5) * loose * 1.4
      const sides: P[][] = [
        [[x + j(), y], [x + a + j(), y + j()]],
        [[x + a, y + j()], [x + a + j(), y + b + j()]],
        [[x + a + j(), y + b], [x + j(), y + b + j()]],
        [[x, y + b + j()], [x + j(), y + j()]]
      ]
      for (const side of sides) pull(straight(side), w)
    }
    if (s.arrow) {
      const way = smooth(s.arrow, false)
      pull(way, w)
      const [x, y] = way[way.length - 1]
      const [u, v] = way[Math.max(0, way.length - 4)]
      const g = Math.atan2(y - v, x - u)
      for (const e of [2.6, -2.6]) pull(straight([[x, y], [x + Math.cos(g + e) * 3.6, y + Math.sin(g + e) * 3.6]]), w)
    }
    for (const [x, y] of s.dots ?? []) out.push(`<ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(w * (0.8 + r() * 0.4))}" ry="${n2(w * (0.7 + r() * 0.4))}"/>`)
    if (s.shade) shade(s.shade, s.gap ?? 2.2, w)
    if (s.say && s.at) out.push(`<text x="${n2(s.at[0])}" y="${n2(s.at[1])}" font-size="${s.size ?? 5.5}" text-anchor="middle" transform="rotate(${n2((r() - 0.5) * loose * 6)} ${n2(s.at[0])} ${n2(s.at[1])})">${escape(s.say)}</text>`)
  }
  return out.join('')
}
