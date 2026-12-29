import { K, P, inkC, inkW, light, line, moves, poly, raw, f, mix, shade, tilted, tint, type Ctx, type Pt } from './cardDraw'
import { snowCap, sunSide } from './cardRich'

/**
 * A drawing kit for things seen flat-on (2026-12-23): everything in metres from the thing's own foot (u to the right, v
 * up), hazed and inked for its distance. Used for the things of a city (cardCityDraw.ts), wares and shop signs.
 */
export interface Kit {
  c: Ctx
  z: number
  /** Pixels in a metre. */
  k: number
  m: (u: number, v: number) => Pt
  /** How thick an ink line is here, for so thin a thing (1 is the full line). */
  sw: (thin: number) => number
  /** A colour as it looks at this distance. */
  t: (col: string) => string
  shape: (pts: Pt[], col: string, thin?: number) => void
  rect: (u0: number, u1: number, v0: number, v1: number, col: string, thin?: number) => void
  oval: (u: number, v: number, ru: number, rv: number, col: string, thin?: number) => void
  /** A post, a plank or a pole from a to b, so many metres thick. */
  beam: (a: Pt, b: Pt, thick: number, col: string, thin?: number) => void
  /** Something round and upright, dark on the side away from the sun. */
  round: (u0: number, u1: number, v0: number, v1: number, col: string, thin?: number) => void
  /** A plain stroke with no ink round it, so many metres thick. */
  ln: (pts: Pt[], col: string, thick: number) => void
  /** A see-through dark (or pale) patch. */
  dark: (pts: Pt[], o: number, col?: string) => void
  /** Snow along the top of something, when it snows. */
  snow: (u0: number, u1: number, v: number, thick?: number) => void
  /** The same kit with its foot somewhere else, larger or smaller; `turn` leans it (radians). */
  sub: (u: number, v: number, size?: number, turn?: number) => Kit
}

export function kit(c: Ctx, X: number, Y: number, z: number): Kit {
  const [x, y] = P(c, X, Y, z)
  return kitAt(c, z, K(c, z), (u, v) => [x + u * K(c, z), y - v * K(c, z)])
}

/** A kit on an upright face at distance z, from X on: flat-on to us, or whichever way the metres of a turned piece run. */
export const kitOn = (c: Ctx, X: number, z: number): Kit => (c.on ? kitAt(c, z, K(c, z), (u, v) => P(c, X + u, v, z), 1, true) : kit(c, X, 0, z))

/**
 * A kit on any surface: `m` puts its metres on the picture. `lit` darkens or lightens every colour (the way the surface
 * faces); on a surface that is `turned` away from us round things are drawn as they look from here.
 */
export function kitAt(c: Ctx, z: number, k: number, m: Kit['m'], lit = 1, turned = false): Kit {
  const t = (col: string): string => tint(c, lit === 1 ? col : shade(col, lit), z)
  const width = (thin: number): number => Math.min(inkW(c, z) * thin, Math.max(0.5, k * 0.035))
  const ink = (thin: number): { sw: number; wobble: number } => {
    const sw = width(thin)
    return { sw, wobble: Math.min(1.2, sw * 0.6, k * 0.02) }
  }
  const shape: Kit['shape'] = (pts, col, thin = 0.8) => poly(c, pts.map(([u, v]) => m(u, v)), t(col), z, ink(thin))
  const rect: Kit['rect'] = (u0, u1, v0, v1, col, thin) => shape([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], col, thin)
  const dark: Kit['dark'] = (pts, o, col = '#000') => raw(c, `<path d="M${pts.map(([u, v]) => m(u, v).map(f).join(',')).join(' L')} Z" fill="${col}" opacity="${o.toFixed(2)}"/>`)
  const oval: Kit['oval'] = (u, v, ru, rv, col, thin = 0.8) => {
    if (turned) {
      const pts = Array.from({ length: 18 }, (_, i): Pt => m(u + Math.cos((i / 18) * 2 * Math.PI) * ru, v + Math.sin((i / 18) * 2 * Math.PI) * rv))
      return raw(c, `<path d="M${pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' L')} Z" fill="${col === 'none' ? col : t(col)}" stroke="${inkC(c, z)}" stroke-width="${f(ink(thin).sw)}" stroke-linejoin="round"/>`)
    }
    const [x, y] = m(u, v)
    // An oval leans with the kit it is in.
    const [x1, y1] = m(u + 1, v)
    const a = (Math.atan2(y1 - y, x1 - x) * 180) / Math.PI
    raw(c, `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(Math.max(0.4, ru * k))}" ry="${f(Math.max(0.4, rv * k))}" fill="${col === 'none' ? col : t(col)}" stroke="${inkC(c, z)}" stroke-width="${f(ink(thin).sw)}"${Math.abs(a) > 1 ? ` transform="rotate(${f(a)} ${f(x)} ${f(y)})"` : ''}/>`)
  }
  return {
    c,
    z,
    k,
    m,
    sw: width,
    t,
    shape,
    rect,
    oval,
    dark,
    beam: (a, b, thick, col, thin) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const [nx, ny] = [((a[1] - b[1]) / l) * (thick / 2), ((b[0] - a[0]) / l) * (thick / 2)]
      shape([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], col, thin)
    },
    round: (u0, u1, v0, v1, col, thin) => {
      rect(u0, u1, v0, v1, col, thin)
      const s = sunSide(c) > 0
      const w = u1 - u0
      const [a, b] = s ? [u0, u0 + w * 0.34] : [u1 - w * 0.34, u1]
      dark([[a, v0], [b, v0], [b, v1], [a, v1]], 0.2)
      const [p, q] = s ? [u1 - w * 0.3, u1 - w * 0.14] : [u0 + w * 0.14, u0 + w * 0.3]
      dark([[p, v0], [q, v0], [q, v1], [p, v1]], 0.18, '#fff')
    },
    ln: (pts, col, thick) => line(c, pts.map(([u, v]) => m(u, v)), z, { sw: Math.max(0.6, thick * k), ink: t(col) }),
    snow: (u0, u1, v, thick = 0.07) => {
      if (c.snow) snowCap(c, m(u0, v), m(u1, v), thick * k)
    },
    sub: (u, v, size = 1, turn = 0) => {
      const [cs, sn] = [Math.cos(turn) * size, Math.sin(turn) * size]
      return kitAt(c, z, k * size, (a, b) => m(u + a * cs - b * sn, v + a * sn + b * cs), lit, turned)
    }
  }
}

/** A flame's colour from the GM's words ("blue", "#40a0ff"); none is an ordinary fire. */
export const FLAMES: Record<string, string> = { blue: '#3f8ef0', green: '#46c86a', purple: '#a05cf0', violet: '#a05cf0', red: '#f04a3a', white: '#dfe9ff', pink: '#f070b8', cold: '#8fd8f8' }

/** Fire standing on (u, v), w wide and h high, with its light. */
export function flame(q: Kit, u: number, v: number, w: number, h: number, col?: string, glow = 1): void {
  const [x, y] = q.m(u, v)
  // In something that is turned from us it has less room to be wide, and its foot runs along with the opening.
  const [[xa, ya], [xb, yb]] = [q.m(u - w / 2, v), q.m(u + w / 2, v)]
  const tilt = Math.abs(yb - ya) < 0.3 ? 0 : Math.max(-0.7, Math.min(0.7, (yb - ya) / (xb - xa || 1)))
  const [W, H] = [Math.min(w * q.k, Math.max(Math.abs(xb - xa), w * q.k * 0.45)), h * q.k]
  const [outer, inner, edge] = col ? [col, mix(col, '#ffffff', 0.62), shade(col, 0.45)] : ['#ffa040', '#ffe08a', '#8a3a10']
  moves(
    q.c,
    { kind: 'flame', x, y, w: W, h: H, ...(col ? { col } : {}), ...(tilt ? { tilt } : {}) },
    tilted(x, tilt, `<path d="M${f(x - W * 0.5)},${f(y)} Q${f(x - W * 0.46)},${f(y - H * 0.55)} ${f(x)},${f(y - H)} Q${f(x + W * 0.08)},${f(y - H * 0.5)} ${f(x + W * 0.36)},${f(y - H * 0.72)} Q${f(x + W * 0.52)},${f(y - H * 0.3)} ${f(x + W * 0.45)},${f(y)} Z" fill="${outer}" stroke="${edge}" stroke-width="${f(Math.min(1, W * 0.06))}"/>` +
      `<path d="M${f(x - W * 0.22)},${f(y)} Q${f(x - W * 0.15)},${f(y - H * 0.36)} ${f(x + W * 0.03)},${f(y - H * 0.58)} Q${f(x + W * 0.22)},${f(y - H * 0.2)} ${f(x + W * 0.18)},${f(y)} Z" fill="${inner}"/>`)
  )
  if (glow) light(q.c, x, y - H * 0.4, Math.max(3, glow * 3.4) * q.k, 0.6 + 0.4 * Math.min(1, glow), col ?? '#ffd27a')
}

/** Glowing coals across the top of a fire basket. */
export function coals(q: Kit, u: number, v: number, w: number, col?: string): void {
  q.oval(u, v, w / 2, w * 0.13, col ?? '#ff7a2a', 0.6)
  for (let i = 0; i < 5; i++) q.oval(u + (i / 4 - 0.5) * w * 0.72, v + (i % 2) * 0.025, w * 0.08, w * 0.055, i % 2 ? '#3a2a26' : col ? mix(col, '#ffffff', 0.5) : '#ffd070', 0.4)
}

/** A little candle flame. */
export function wick(q: Kit, u: number, v: number, glow = 0.35): void {
  const [x, y] = q.m(u, v)
  raw(q.c, `<ellipse cx="${f(x)}" cy="${f(y - 0.05 * q.k)}" rx="${f(Math.max(1, 0.028 * q.k))}" ry="${f(Math.max(2, 0.065 * q.k))}" fill="#ffd27a"/>`)
  if (glow) light(q.c, x, y, glow * 3 * q.k, 0.5)
}
