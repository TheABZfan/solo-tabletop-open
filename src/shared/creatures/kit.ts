/**
 * Drawing kit for creature sprites: small helpers that build SVG pieces. Every creature is drawn
 * top-down in a 200 × 200 box, facing up (north), centred on 100,100. All shapes are original.
 */

export type Pt = [number, number]
export type Ctrl = [Pt, Pt, Pt, Pt]

/** Colours a creature is drawn with (slot → "#rrggbb"), and its options. */
export type Colors = Record<string, string>
export type Opts = Record<string, string | number | boolean>

/** What one drawing gives back: gradient/pattern definitions and the body itself. */
export interface Drawn {
  defs: string
  body: string
  /** Glows and auras: drawn under the body, casting no shadow. */
  under?: string
  /** A cheaper silhouette for the drop shadow (else the body itself casts it). */
  shadow?: string
}

export const OUT = '#140d08'
export const TAU = Math.PI * 2

export const f = (n: number): number => Math.round(n * 10) / 10

export function rgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function mix(a: string, b: string, t: number): string {
  const A = rgb(a)
  const B = rgb(b)
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
export const dark = (c: string, t = 0.45): string => mix(c, '#0b0806', t)
export const light = (c: string, t = 0.35): string => mix(c, '#fff8e8', t)

export function cubic(c: Ctrl, t: number): Pt {
  const u = 1 - t
  const [p0, p1, p2, p3] = c
  return [0, 1].map((i) => u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i]) as Pt
}

export function sample(c: Ctrl, n = 24): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i <= n; i++) out.push(cubic(c, i / n))
  return out
}

/** A closed path through points. */
export function poly(pts: Pt[]): string {
  return 'M' + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join(' L') + ' Z'
}

/** A tapering limb along a curve: width w0 at the start, w1 at the end. */
export function taper(c: Ctrl, w0: number, w1: number, n = 24): string {
  return taperPts(sample(c, n), w0, w1)
}

/** A tapering band along a polyline of points. */
export function taperPts(pts: Pt[], w0: number, w1: number): string {
  const L: Pt[] = []
  const R: Pt[] = []
  const m = pts.length - 1
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(m, i + 1)]
    let dx = b[0] - a[0]
    let dy = b[1] - a[1]
    const len = Math.hypot(dx, dy) || 1
    dx /= len
    dy /= len
    const w = (w0 + (w1 - w0) * (i / m)) / 2
    L.push([p[0] - dy * w, p[1] + dx * w])
    R.push([p[0] + dy * w, p[1] - dx * w])
  })
  return poly([...L, ...R.reverse()])
}

export function circle(cx: number, cy: number, r: number): string {
  return `M${f(cx - r)} ${f(cy)} a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0 a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0 Z`
}

/** A wobbly blob outline: n bumps, jag how far they stick out. */
export function shaggy(cx: number, cy: number, rx: number, ry: number, n: number, jag: number, seed = 0): string {
  const pts: Pt[] = []
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * TAU
    const k = i % 2 ? 1 : 1 + jag * (0.6 + 0.4 * Math.sin(i * 7.3 + seed))
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k])
  }
  return poly(pts)
}

/** Mirror a piece left to right across x = 100. */
export const mirror = (svg: string): string => `<g transform="translate(200 0) scale(-1 1)">${svg}</g>`
/** The piece and its mirror image. */
export const both = (svg: string): string => svg + mirror(svg)

export const path = (d: string, fill: string, stroke = OUT, w = 1.2, extra = ''): string =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round"${extra ? ' ' + extra : ''}/>`

/** Round ends unless extra says otherwise (an attribute written twice makes the browser refuse the whole picture). */
export const line = (d: string, stroke: string, w: number, extra = ''): string =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}"${extra.includes('stroke-linecap') ? '' : ' stroke-linecap="round"'} stroke-linejoin="round"${extra ? ' ' + extra : ''}/>`

export const rot = (svg: string, deg: number, cx: number, cy: number): string => `<g transform="rotate(${f(deg)} ${f(cx)} ${f(cy)})">${svg}</g>`

/** A rounded body gradient: lit from the upper left. */
export function radial(id: string, c: string, o: { cx?: string; cy?: string; r?: string; lift?: number; drop?: number } = {}): string {
  return (
    `<radialGradient id="${id}" cx="${o.cx ?? '40%'}" cy="${o.cy ?? '35%'}" r="${o.r ?? '70%'}">` +
    `<stop offset="0" stop-color="${light(c, o.lift ?? 0.3)}"/><stop offset="0.6" stop-color="${c}"/><stop offset="1" stop-color="${dark(c, o.drop ?? 0.35)}"/></radialGradient>`
  )
}

/** A soft glow (fades to nothing at the edge). */
export function glow(id: string, c: string, core?: string): string {
  return `<radialGradient id="${id}"><stop offset="0" stop-color="${core ?? light(c, 0.5)}"/><stop offset="0.45" stop-color="${c}" stop-opacity="0.75"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`
}

/** Scales: a small pattern of arcs. */
export function scales(id: string, c: string, w = 6, h = 5, alpha = 0.55): string {
  return `<pattern id="${id}" width="${w}" height="${h}" patternUnits="userSpaceOnUse"><path d="M0 ${h} Q${w / 2} 0 ${w} ${h}" fill="none" stroke="${c}" stroke-width="0.6" opacity="${alpha}"/></pattern>`
}

/** Claws (or talons) at the end of a limb, pointing along dir (radians). */
export function claws(at: Pt, dir: number, color: string, n = 3, len = 6, spread = 0.6, w = 1.6): string {
  let s = ''
  for (let i = 0; i < n; i++) {
    const a = dir + (n === 1 ? 0 : -spread + (2 * spread * i) / (n - 1))
    const x = at[0] + Math.cos(a) * len
    const y = at[1] + Math.sin(a) * len
    s += `<path d="M${f(at[0] + Math.cos(a + 1.5) * w)} ${f(at[1] + Math.sin(a + 1.5) * w)} L${f(x)} ${f(y)} L${f(at[0] + Math.cos(a - 1.5) * w)} ${f(at[1] + Math.sin(a - 1.5) * w)} Z" fill="${color}" stroke="${OUT}" stroke-width="0.5"/>`
  }
  return s
}

/** A limb along a curve with claws at its end. */
export function limb(c: Ctrl, w0: number, w1: number, fill: string, claw: string, n = 3, len = 6): string {
  const end = c[3]
  const dir = Math.atan2(end[1] - c[2][1], end[0] - c[2][0])
  return path(taper(c, w0, w1), fill, OUT, 1.1) + claws(end, dir, claw, n, len, 0.6, Math.max(1.1, w1 * 0.2))
}

/** A row of little spikes along points (pointing "up" relative to the path direction). */
export function spikes(pts: Pt[], size: (i: number) => number, fill: string): string {
  let s = ''
  pts.forEach((q, i) => {
    const sz = size(i)
    if (sz <= 0.6) return
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0])
    // tip points back along the body (toward the tail), like a ridge seen from above
    const tx = q[0] - Math.cos(ang) * sz * 1.6
    const ty = q[1] - Math.sin(ang) * sz * 1.6
    const nx = -Math.sin(ang) * sz * 0.8
    const ny = Math.cos(ang) * sz * 0.8
    s += `<path d="M${f(q[0] + nx)} ${f(q[1] + ny)} L${f(tx)} ${f(ty)} L${f(q[0] - nx)} ${f(q[1] - ny)} Z" fill="${fill}" stroke="${OUT}" stroke-width="0.5"/>`
  })
  return s
}

/** An eye seen from above: almond with a slit or round pupil. */
export function eye(cx: number, cy: number, rx: number, ry: number, color: string, slit = true, rotDeg = 0): string {
  const e =
    `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="${color}" stroke="${OUT}" stroke-width="0.6"/>` +
    (slit
      ? `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx * 0.28)}" ry="${f(ry * 0.78)}" fill="${OUT}"/>`
      : `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(Math.min(rx, ry) * 0.45)}" fill="${OUT}"/>`)
  return rotDeg ? rot(e, rotDeg, cx, cy) : e
}

/** A burning eye: a glow with a bright core. */
export function emberEye(cx: number, cy: number, r: number, color: string): string {
  return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * 2.4)}" fill="${color}" opacity="0.28"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${light(color, 0.6)}"/>`
}

/** A bat-like wing (left side): shoulder, wrist, finger tips, membrane scalloped between them. */
export function batWing(o: {
  shoulder: Pt
  wrist: Pt
  tips: Pt[]
  root: Pt
  membrane: string
  bone: string
  claw: string
  id: string
  scallop?: number
}): string {
  const { shoulder: sh, wrist: wr, tips, root } = o
  const sc = o.scallop ?? 0.28
  let mem = `M${f(sh[0])} ${f(sh[1])} L${f(wr[0])} ${f(wr[1])} L${f(tips[0][0])} ${f(tips[0][1])}`
  const chain = [...tips, root]
  for (let i = 1; i < chain.length; i++) {
    const a = chain[i - 1]
    const b = chain[i]
    const cx = (a[0] + b[0]) / 2 + (wr[0] - (a[0] + b[0]) / 2) * sc
    const cy = (a[1] + b[1]) / 2 + (wr[1] - (a[1] + b[1]) / 2) * sc
    mem += ` Q${f(cx)} ${f(cy)} ${f(b[0])} ${f(b[1])}`
  }
  mem += ' Z'
  let s = path(mem, `url(#${o.id})`, OUT, 1.3)
  s += path(taper([sh, [sh[0] + (wr[0] - sh[0]) * 0.3, sh[1] + (wr[1] - sh[1]) * 0.5 - 4], [wr[0] + (sh[0] - wr[0]) * 0.25, wr[1] + 2], wr], 6, 4), o.bone, OUT, 1)
  for (const t of tips) s += line(`M${f(wr[0])} ${f(wr[1])} L${f(t[0])} ${f(t[1])}`, o.bone, 2)
  s += `<path d="M${f(wr[0])} ${f(wr[1])} l-3 -7 l5 4 Z" fill="${o.claw}" stroke="${OUT}" stroke-width="0.6"/>`
  return s
}

/** A wing-membrane gradient. */
export function wingGrad(id: string, c: string): string {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light(c, 0.15)}"/><stop offset="1" stop-color="${dark(c, 0.3)}"/></linearGradient>`
}

/** Sine of the idle phase (0..1 → one full loop), with an offset in turns. */
export const wave = (phase: number, off = 0): number => Math.sin((phase + off) * TAU)
