/**
 * More of the legion's body armour (legion.ts has the usual two). Hoops over a tunic: broad (few wide
 * hoops under great back plates), scaled (scales on the shoulders), leather, parade (brass and steel by
 * turns, white strips at shoulder and hip). Moulded cuirasses: field (plain, a belt and leather strips),
 * leather, eagle (a gilt eagle spread across the back), lion (lion masks on the shoulders, plated strips).
 * Same box and colours as legion.ts; the leather ones take the grip colour. All shapes are original.
 */

import { OUT, both, dark, f, light, line, mix, path, wave } from './kit'
import type { Body } from './bodies'
import type { Colors } from './kit'

export const SEGMENTED = ['segmented', 'segmented-broad', 'segmented-scaled', 'segmented-leather', 'segmented-parade'] as const
export const CUIRASSES = ['muscle-cuirass', 'cuirass-field', 'cuirass-leather', 'cuirass-eagle', 'cuirass-lion'] as const
export const LEATHER_LORICAS = ['segmented-leather', 'cuirass-leather']
export const isSegmented = (armour: string): boolean => (SEGMENTED as readonly string[]).includes(armour)

type AtX = (dx: number) => number

const BRASS = '#c8a048'
export const IVORY = '#e8dcc0'
export const BRASSY = (c: Colors): string => (c.trim ? mix(c.trim, BRASS, 0.35) : BRASS)
export const rivet = (x: number, y: number, fill: string, r = 0.8): string => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="${fill}" stroke="${OUT}" stroke-width="0.3"/>`

// ---------------------------------------------------------------- strips at hip and shoulder

/** Strips fanning out over the upper arm from under the left shoulder piece. */
export function armStrips(c: Colors, X: AtX, strip: string, plated = false): string {
  let s = ''
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * (0.74 + i * 0.112)
    const [cx, cy] = [X(-27), 99]
    const p = (r: number, off: number): string => `${f(cx + Math.cos(a) * r - Math.sin(a) * off)} ${f(cy + Math.sin(a) * r * 1.02 + Math.cos(a) * off)}`
    s += path(`M${p(8, -2.4)} L${p(18.4, -2.9)} L${p(18.4, 2.9)} L${p(8, 2.4)} Z`, i % 2 ? strip : dark(strip, 0.08), OUT, 0.7)
    s += plated ? path(`M${p(14.6, -1.9)} L${p(17.4, -2)} L${p(17.4, 2)} L${p(14.6, 1.9)} Z`, i % 2 ? c.metal : BRASSY(c), OUT, 0.4) : line(`M${p(18.4, -1.8)} L${p(20.6, -1.8)} M${p(18.4, 0)} L${p(20.8, 0)} M${p(18.4, 1.8)} L${p(20.6, 1.8)}`, c.trim, 0.9)
  }
  return s
}

// ---------------------------------------------------------------- behind the body

/**
 * Standing: the tunic and the strips seen from above. They hang down, away from the eye, so only their ends
 * show, a short way out from under the armour, fanned all round the hips and in its shadow.
 */
export function loricaSkirt(armour: string, c: Colors, b: Body, phase: number, id: string): string {
  const cy = b.hy - 6
  const rx = b.hw * 1.12 - 1.5
  const ry = b.y1 - cy - 0.5
  const sw = 0.8 * wave(phase)
  /** A point past the armour's edge: t round the hips (0 right, half a turn left), d how far out. */
  const [t0, t1] = [-0.12, Math.PI + 0.12]
  const at = (t: number, out: number): string => {
    const [ux, uy] = [Math.cos(t), Math.sin(t)]
    // it narrows to nothing at the sides, under the arms
    const d = out > 0 ? out * Math.min(1, Math.max(0, Math.min(t - t0, t1 - t) / 0.6)) : out
    return `${f(100 + ux * (rx + d * 0.8) + (d > 0 ? sw * uy : 0))} ${f(cy + uy * (ry + d))}`
  }
  const rim = (d: number, back = false): string => {
    const pts: string[] = []
    for (let i = 0; i <= 28; i++) pts.push(at(back ? t1 - ((t1 - t0) * i) / 28 : t0 + ((t1 - t0) * i) / 28, d))
    return pts.join(' L')
  }
  const shade = `<path d="M${rim(-1)} L${rim(3.6, true)} Z" fill="#0b0806" opacity="0.38"/>`
  const tunic = (d: number, trimmed: boolean): string => {
    let folds = ''
    for (let i = 1; i < 12; i++) folds += `M${at(t0 + ((t1 - t0) * i) / 12, 2)} L${at(t0 + ((t1 - t0) * (i + (i % 2 ? 0.12 : -0.12))) / 12, d - (trimmed ? 2.6 : 0.8))} `
    return path(`M${rim(d)} L${rim(-6, true)} Z`, `url(#${id}a)`, OUT, 1.2) + line(folds, dark(c.armour, 0.45), 1, 'opacity="0.6"') + (trimmed ? line(`M${rim(d - 1.7)}`, c.trim, 1.2, 'opacity="0.85"') : '')
  }
  const n = 2 * Math.round((rx + ry) / 5) + 1
  /** One row of strips; half: set between those of the row beneath. */
  const row = (d: number, strip: string, half: boolean, plated: boolean): string => {
    let out = ''
    const w = (t1 - t0) / n
    for (let i = half ? 1 : 0; i < n; i++) {
      const t = t0 + w * (i + (half ? 0 : 0.5))
      const col = i % 2 ? strip : dark(strip, 0.1)
      out += path(`M${at(t - w * 0.46, -6)} L${at(t - w * 0.46, d - 0.7)} Q${at(t - w * 0.45, d)} ${at(t - w * 0.34, d)} L${at(t + w * 0.34, d)} Q${at(t + w * 0.45, d)} ${at(t + w * 0.46, d - 0.7)} L${at(t + w * 0.46, -6)} Z`, col, OUT, 0.7)
      out += plated
        ? path(`M${at(t - w * 0.28, d - 3.4)} L${at(t - w * 0.28, d - 1)} L${at(t + w * 0.28, d - 1)} L${at(t + w * 0.28, d - 3.4)} Z`, i % 2 ? c.metal : BRASSY(c), OUT, 0.4)
        : line(`M${at(t - w * 0.34, d - 1.5)} L${at(t + w * 0.34, d - 1.5)}`, c.trim, 1.1)
    }
    return out
  }
  const pale = c.shirt ?? IVORY
  const leather = dark(c.grip, 0.08)
  if (armour === 'segmented-leather' || armour === 'cuirass-field' || armour === 'cuirass-leather') return tunic(9.6, false) + row(7.4, leather, false, false) + shade
  if (armour === 'segmented-parade') return tunic(9.6, false) + row(7.4, pale, false, false) + shade
  if (isSegmented(armour)) return tunic(8.6, true) + shade
  if (armour === 'cuirass-lion') return row(10.4, leather, false, true) + row(5.6, leather, true, true) + shade
  return row(10.4, pale, false, false) + row(5.6, pale, true, false) + shade
}

/** Lying down, the tunic and the strips lie spread over the thighs, their full length to the knee. */
export function loricaSkirtLaid(armour: string, c: Colors, b: Body, id: string): string {
  const k = Math.min(1.25, Math.max(0.8, b.hw / 24))
  const top = b.y1 - 13
  const hem = Math.max(150, b.y1 + 14)
  /** u: across, -1 to 1; v: down, 0 the waist, 1 the hem (d further). The right knee is drawn up, so that side is wider. */
  const at = (u: number, v: number, d = 0): string => {
    const x0 = b.hw * 0.98 * u
    const x1 = (u > 0 ? 39.5 : 33) * k * u
    const bow = Math.sqrt(Math.max(0, 1 - u * u * 0.96))
    return `${f(100 + x0 + (x1 - x0) * Math.pow(v, u > 0 ? 0.62 : 0.8))} ${f(top + (hem - 2 + 5 * bow - top) * v + d)}`
  }
  const across = (v: number, d = 0, back = false): string => {
    const pts: string[] = []
    for (let i = 0; i <= 16; i++) pts.push(at((back ? -1 : 1) * (-1 + i / 8), v, d))
    return pts.join(' L')
  }
  const tunic = (d: number, trimmed: boolean): string => {
    let folds = ''
    for (const u of [-0.72, -0.44, -0.16, 0.14, 0.42, 0.72]) folds += `M${at(u, 0.42)} Q${at(u * 1.06, 0.7)} ${at(u, 0.93)} `
    return path(`M${across(0)} L${across(1, d, true)} Z`, `url(#${id}a)`, OUT, 1.3) + (trimmed ? line(folds, dark(c.armour, 0.45), 1.2, 'opacity="0.6"') + line(`M${across(1, d - 2.2)}`, c.trim, 1.5, 'opacity="0.85"') : '')
  }
  const n = 2 * Math.round(b.hw / 4.6) + 1
  /** One row of strips down to v; half: set between those of the row beneath. */
  const row = (v: number, strip: string, half: boolean, plated: boolean): string => {
    let out = ''
    const w = 2 / n
    for (let i = half ? 1 : 0; i < n; i++) {
      const u = -1 + w * (i + (half ? 0 : 0.5))
      const col = i % 2 ? strip : dark(strip, 0.09)
      out += path(`M${at(u - w * 0.46, 0)} L${at(u - w * 0.46, v * 0.5)} L${at(u - w * 0.45, v)} L${at(u + w * 0.45, v)} L${at(u + w * 0.46, v * 0.5)} L${at(u + w * 0.46, 0)} Z`, col, OUT, 0.8)
      if (plated) for (const q of [0.95, 0.8, 0.65]) out += path(`M${at(u - w * 0.27, v * q - 0.09)} L${at(u + w * 0.27, v * q - 0.09)} L${at(u + w * 0.27, v * q)} L${at(u - w * 0.27, v * q)} Z`, i % 2 ? c.metal : BRASSY(c), OUT, 0.4)
      else {
        out += line(`M${at(u - w * 0.28, v)} L${at(u - w * 0.28, v, 2.4)} M${at(u, v)} L${at(u, v, 2.6)} M${at(u + w * 0.28, v)} L${at(u + w * 0.28, v, 2.4)}`, c.trim, 0.9)
        out += line(`M${at(u, 0.3)} L${at(u, v - 0.16)}`, light(strip, 0.35), 0.8, 'opacity="0.5"') + line(`M${at(u - w * 0.4, v - 0.07)} L${at(u + w * 0.4, v - 0.07)}`, c.trim, 1.2)
      }
    }
    return out
  }
  const pale = c.shirt ?? IVORY
  const leather = dark(c.grip, 0.08)
  if (armour === 'segmented-leather' || armour === 'cuirass-field' || armour === 'cuirass-leather') return tunic(2.6, false) + row(0.92, leather, false, false)
  if (armour === 'segmented-parade') return tunic(2.6, false) + row(0.92, pale, false, false)
  if (isSegmented(armour)) return tunic(0, true)
  if (armour === 'cuirass-lion') return tunic(1.6, false) + row(0.97, leather, false, true) + row(0.72, leather, true, true)
  return tunic(1.6, false) + row(0.95, pale, false, false) + row(0.68, pale, true, false)
}

// ---------------------------------------------------------------- over the back (clipped to the body)

export function loricaTorso(armour: string, c: Colors, X: AtX, id: string): string {
  const M = `url(#${id}m)`
  const L = `url(#${id}lo)`
  const brass = BRASSY(c)
  /** One hoop round the ribs: top edge y, height h. */
  const hoop = (y: number, h: number, fill: string, lit: string): string =>
    path(`M${f(X(-42))} ${f(y - 3)} Q100 ${f(y + 3.4)} ${f(X(42))} ${f(y - 3)} L${f(X(42))} ${f(y + h - 3)} Q100 ${f(y + h + 3.4)} ${f(X(-42))} ${f(y + h - 3)} Z`, fill, OUT, 0.9) +
    line(`M${f(X(-40))} ${f(y - 1.6)} Q100 ${f(y + 4.7)} ${f(X(40))} ${f(y - 1.6)}`, lit, 0.8, 'opacity="0.75"')
  const backed = (fill: string): string => `<rect x="40" y="80" width="120" height="60" fill="${fill}"/>`

  if (armour === 'segmented-broad') {
    // three deep hoops with brass edges, under two great plates that meet at the spine
    let s = backed(dark(c.metal, 0.45))
    for (let i = 2; i >= 0; i--) {
      const y = 109 + i * 7
      s += hoop(y, 7.6, M, light(c.metal, 0.5)) + line(`M${f(X(-42))} ${f(y + 3.2)} Q100 ${f(y + 9.6)} ${f(X(42))} ${f(y + 3.2)}`, brass, 1.1)
      s += both(rivet(X(-20), y + 2.8, brass, 1.4) + rivet(X(-11), y + 3.6, brass, 1.4))
    }
    for (const side of [-1, 1]) {
      const x = (dx: number): number => X(dx * side)
      const d = `M${f(x(0.6))} 84 L${f(x(31))} 82 Q${f(x(33))} 98 ${f(x(28))} 108 Q${f(x(20))} 113.6 ${f(x(12))} 109.6 Q${f(x(6))} 114.6 ${f(x(0.6))} 112 Z`
      s += path(d, M, OUT, 1.1) + line(`M${f(x(28))} 106.4 Q${f(x(20))} 111.6 ${f(x(12))} 107.6 Q${f(x(6))} 112.4 ${f(x(1.4))} 110`, brass, 1.5)
      s += line(`M${f(x(26))} 88 Q${f(x(27.4))} 97 ${f(x(24.4))} 104`, light(c.metal, 0.6), 1.2, 'opacity="0.7"') + rivet(x(22), 106, brass, 1.5) + rivet(x(5), 107, brass, 1.5)
    }
    return s
  }
  if (armour === 'segmented-scaled') {
    // rows of small scales over the shoulder blades, a square embossed plate, hoops below
    let s = backed(dark(c.metal, 0.45))
    for (let i = 3; i >= 0; i--) {
      const y = 109.4 + i * 5
      s += hoop(y, 6, i % 2 ? M : light(c.metal, 0.08), light(c.metal, 0.5)) + both(rivet(X(-6), y + 3.2, brass, 1) + rivet(X(-19), y + 2, brass, 0.8))
    }
    for (let r = 5; r >= 0; r--) {
      const y = 86 + r * 4.2
      for (let i = -8; i <= 8; i++) {
        const x = X(i * 4.4 + (r % 2 ? 2.2 : 0))
        s += path(`M${f(x - 2.4)} ${f(y)} H${f(x + 2.4)} V${f(y + 3)} Q${f(x)} ${f(y + 7)} ${f(x - 2.4)} ${f(y + 3)} Z`, (i + r) % 3 ? light(c.metal, 0.1) : brass, OUT, 0.5)
      }
    }
    return s
  }
  if (armour === 'segmented-leather') {
    // hoops of hardened leather, stitched along the edge and riveted to straps
    let s = backed(dark(c.grip, 0.5))
    for (let i = 5; i >= 0; i--) {
      const y = 100 + i * 5.2
      s += hoop(y, 6.2, i % 2 ? L : light(c.grip, 0.07), light(c.grip, 0.4))
      s += line(`M${f(X(-41))} ${f(y + 1.7)} Q100 ${f(y + 8)} ${f(X(41))} ${f(y + 1.7)}`, light(c.grip, 0.5), 0.6, 'stroke-dasharray="1.6 1.4" opacity="0.85"')
    }
    s += both(line(`M${f(X(-15))} 98 L${f(X(-14))} 132`, OUT, 4.2) + line(`M${f(X(-15))} 98 L${f(X(-14))} 132`, dark(c.grip, 0.3), 3))
    for (let i = 0; i < 6; i++) s += both(rivet(X(-14.6), 103.6 + i * 5.2, brass, 1.2))
    for (const side of [-1, 1]) {
      const x = (dx: number): number => X(dx * side)
      s += path(`M${f(x(1))} 85 L${f(x(29))} 83 Q${f(x(31))} 94 ${f(x(27))} 102 Q${f(x(12))} 105 ${f(x(1))} 104.6 Z`, L, OUT, 1) + line(`M${f(x(2.6))} 102.6 Q${f(x(13))} 103 ${f(x(25.4))} 100.4`, light(c.grip, 0.5), 0.7, 'stroke-dasharray="1.6 1.4" opacity="0.85"')
    }
    return s
  }
  if (armour === 'segmented-parade') {
    // brass and steel by turns, a wreath chased on the back plates
    let s = backed(dark(c.metal, 0.45))
    for (let i = 4; i >= 0; i--) {
      const y = 103.4 + i * 5.2
      s += hoop(y, 6.2, i % 2 ? M : mix(brass, '#ffffff', 0.06), light(i % 2 ? c.metal : brass, 0.55))
      s += both(rivet(X(-9), y + 3, i % 2 ? brass : light(c.metal, 0.3), 1.1) + rivet(X(-23), y + 1.8, i % 2 ? brass : light(c.metal, 0.3), 1.1))
    }
    for (const side of [-1, 1]) {
      const x = (dx: number): number => X(dx * side)
      s += path(`M${f(x(1))} 85 L${f(x(29))} 83 Q${f(x(31))} 94 ${f(x(27))} 103 Q${f(x(12))} 106 ${f(x(1))} 105.6 Z`, M, OUT, 1) + line(`M${f(x(2))} 103.6 Q${f(x(13))} 104 ${f(x(25.6))} 101.4`, brass, 1.6)
      for (let i = 0; i < 4; i++) s += `<ellipse cx="${f(x(16 + i * 2.8))}" cy="${f(99 - i * 2.4)}" rx="2.4" ry="1.1" fill="${brass}" stroke="${OUT}" stroke-width="0.35" transform="rotate(${side * (i % 2 ? -75 : -10)} ${f(x(16 + i * 2.8))} ${f(99 - i * 2.4)})"/>`
    }
    return s
  }

  // ---- moulded cuirasses
  const hide = armour === 'cuirass-leather'
  if (!hide && !(CUIRASSES as readonly string[]).includes(armour)) return ''
  const base = hide ? c.grip : c.metal
  const ink = dark(base, 0.42)
  const lit = light(base, 0.5)
  let s = backed(hide ? L : M)
  s += line('M100 90 Q99.4 104 100 122', ink, 1.5, 'opacity="0.75"') + line('M101.4 91 Q100.8 104 101.4 121', lit, 0.8, 'opacity="0.6"')
  if (armour !== 'cuirass-eagle')
    s += both(line(`M${f(X(-5))} 95 Q${f(X(-18))} 93 ${f(X(-24))} 100 Q${f(X(-20))} 109 ${f(X(-7))} 106`, ink, 1.1, 'opacity="0.7"') + line(`M${f(X(-7))} 96.4 Q${f(X(-17))} 94.8 ${f(X(-22))} 100`, lit, 0.9, 'opacity="0.6"') + line(`M${f(X(-24))} 106 Q${f(X(-20))} 114 ${f(X(-8))} 116`, ink, 0.9, 'opacity="0.5"'))
  const belt = (y: number, h: number, fill: string): string => path(`M${f(X(-40))} ${y} Q100 ${y + 7} ${f(X(40))} ${y} L${f(X(40))} ${y + h} Q100 ${y + h + 7} ${f(X(-40))} ${y + h} Z`, fill, OUT, 0.8)
  if (armour === 'cuirass-field') {
    // buckled at the sides, a plain broad belt with a brass plate
    s += belt(114, 5.4, dark(c.grip, 0.1)) + line(`M${f(X(-40))} 115.4 Q100 122.4 ${f(X(40))} 115.4`, light(c.grip, 0.35), 0.7, 'opacity="0.7"')
    s += path('M95.6 117 H104.4 V123.6 H95.6 Z', brass, OUT, 0.7) + both(rivet(X(-12), 119.6, brass, 1.1) + rivet(X(-20), 118.6, brass, 1.1))
    s += both(path(`M${f(X(-31))} 104 h9 v3 h-9 Z`, dark(c.grip, 0.1), OUT, 0.6) + path(`M${f(X(-24.4))} 103.4 h3 v4.2 h-3 Z`, brass, OUT, 0.4))
    return s + line(`M${f(X(-32))} 125.4 Q100 131.6 ${f(X(32))} 125.4`, light(c.metal, 0.35), 1.6)
  }
  if (hide) {
    // laced down the spine, studs along the hem
    for (let i = 0; i < 5; i++) s += line(`M97 ${f(107 + i * 3.6)} L103 ${f(109.6 + i * 3.6)} M103 ${f(107 + i * 3.6)} L97 ${f(109.6 + i * 3.6)}`, light(c.grip, 0.6), 0.9)
    s += belt(119, 5, dark(c.grip, 0.35))
    for (let i = -4; i <= 4; i++) if (i) s += rivet(X(i * 6.6), 125 - Math.abs(i) * 0.75, brass, 1.4)
    return s
  }
  if (armour === 'cuirass-eagle') {
    // the wings sweep out from the spine to either side, clear of the helmet; the tail falls to the hem
    const wing = path(`M100 110 Q${f(X(-10))} 111 ${f(X(-17))} 103 Q${f(X(-23))} 96 ${f(X(-32))} 95 Q${f(X(-30))} 100 ${f(X(-31))} 104 L${f(X(-27))} 104.6 L${f(X(-28))} 109.6 L${f(X(-23))} 109 L${f(X(-22.6))} 114 L${f(X(-17))} 112.6 L${f(X(-15))} 117 L${f(X(-9.6))} 114.6 L100 119 Z`, light(c.trim, 0.1), OUT, 0.8) + line(`M${f(X(-29))} 98 Q${f(X(-20))} 101 ${f(X(-13))} 110 M${f(X(-26.4))} 103 Q${f(X(-20))} 105 ${f(X(-16))} 111`, dark(c.trim, 0.4), 0.8)
    s += both(wing) + path('M96.4 108 Q100 104 103.6 108 L103 118 L106 125 H94 L97 118 Z', light(c.trim, 0.18), OUT, 0.8) + line('M97.6 119 L96.6 124.4 M100 118 V124.6 M102.4 119 L103.4 124.4', dark(c.trim, 0.4), 0.7)
    return s + line(`M${f(X(-32))} 124.6 Q100 131 ${f(X(32))} 124.6`, c.trim, 2)
  }
  // lion: a harness of straps with medals where they cross
  const strap = (d: string): string => line(d, OUT, 4) + line(d, dark(c.grip, 0.1), 2.8)
  s += both(strap(`M${f(X(-24))} 88 L${f(X(-13))} 122`)) + strap(`M${f(X(-34))} 107 Q100 114.6 ${f(X(34))} 107`)
  for (const [x, y] of [[-18.6, 109], [18.6, 109], [-14, 119], [14, 119]]) s += `<circle cx="${f(X(x))}" cy="${y}" r="3.7" fill="${light(c.trim, 0.1)}" stroke="${OUT}" stroke-width="0.8"/><circle cx="${f(X(x))}" cy="${y}" r="1.7" fill="${dark(c.trim, 0.15)}" stroke="${OUT}" stroke-width="0.4"/>`
  return s + line(`M${f(X(-32))} 124.6 Q100 131 ${f(X(32))} 124.6`, c.trim, 1.8)
}

// ---------------------------------------------------------------- the left shoulder (mirrored by the caller)

export function loricaShoulder(armour: string, c: Colors, X: AtX, pd: string, id: string): string {
  const M = `url(#${id}m)`
  const L = `url(#${id}lo)`
  const brass = BRASSY(c)
  /** Curved strips lying over the shoulder from front to back, the inner ones on top. */
  const lames = (n: number, step: number, w: number, fill: (i: number) => string, tone: (i: number) => string, edge: string, dots: number): string => {
    let s = ''
    for (let i = 0; i < n; i++) {
      const x = -48 + i * step
      const y0 = 91.6 - i * step * 0.36
      const y1 = 112 + i * step * 0.28
      s += path(`M${f(X(x + 1.6))} ${f(y0)} Q${f(X(x - 2.4))} ${f((y0 + y1) / 2)} ${f(X(x + 1.6))} ${f(y1)} L${f(X(x + w))} ${f(y1 + 1.2)} Q${f(X(x + w - 3.4))} ${f((y0 + y1) / 2)} ${f(X(x + w))} ${f(y0 - 1.2)} Z`, fill(i), OUT, 0.9)
      s += line(`M${f(X(x + 2.6))} ${f(y0 + 1.6)} Q${f(X(x - 0.9))} ${f((y0 + y1) / 2)} ${f(X(x + 2.6))} ${f(y1 - 1.6)}`, edge || light(tone(i), 0.6), edge ? 1.4 : 0.8, 'opacity="0.85"')
      if (dots) s += rivet(X(x + 4.6), y0 + 2.4, brass, dots) + rivet(X(x + 4.6), y1 - 2.2, brass, dots)
    }
    return s
  }
  const steel = (): string => c.metal
  const cloth = path(pd, `url(#${id}a)`, OUT, 1.1)
  if (armour === 'segmented-broad') return cloth + lames(3, 10, 12.6, () => M, steel, brass, 1.4)
  if (armour === 'segmented-leather') return cloth + lames(4, 7.6, 10, (i) => (i % 2 ? L : light(c.grip, 0.08)), () => c.grip, '', 1.2)
  if (armour === 'segmented-parade') return armStrips(c, X, c.shirt ?? IVORY) + `<g transform="translate(${f(X(-24))} 101) scale(0.86 0.92) translate(${f(-X(-24))} -101)">${lames(4, 7, 9.4, (i) => (i % 2 ? M : mix(brass, '#ffffff', 0.06)), (i) => (i % 2 ? c.metal : brass), '', 0)}</g>`
  if (armour === 'segmented-scaled') {
    // scales from the neck down to the arm, the outer rows first
    const cid = `${id}ls`
    let s = `<clipPath id="${cid}"><path d="${pd}"/></clipPath>` + path(pd, dark(c.metal, 0.4), OUT, 1.2)
    let rows = ''
    for (let r = 0; r < 7; r++)
      for (let i = 0; i < 9; i++) {
        const x = X(-49 + r * 5)
        const y = 79 + i * 5 + (r % 2 ? 2.5 : 0)
        rows += path(`M${f(x + 6)} ${f(y - 2.6)} V${f(y + 2.6)} H${f(x + 2.6)} Q${f(x - 2)} ${f(y)} ${f(x + 2.6)} ${f(y - 2.6)} Z`, (i + r) % 3 ? light(c.metal, 0.1) : brass, OUT, 0.5)
      }
    s += `<g clip-path="url(#${cid})">${rows}</g>` + path(pd, 'none', OUT, 1.2)
    return s + `<ellipse cx="${f(X(-34))}" cy="93" rx="5" ry="2.8" fill="#ffffff" opacity="0.2" transform="rotate(-40 ${f(X(-34))} 93)"/>`
  }

  const cap = `M${f(X(-39))} 105 Q${f(X(-41))} 90 ${f(X(-27))} 85 Q${f(X(-16))} 90 ${f(X(-17))} 110 Q${f(X(-28))} 116 ${f(X(-39))} 105 Z`
  const shine = `<ellipse cx="${f(X(-30))}" cy="94" rx="4.4" ry="2.6" fill="#ffffff" opacity="0.28" transform="rotate(-35 ${f(X(-30))} 94)"/>`
  const leather = dark(c.grip, 0.08)
  if (armour === 'cuirass-field') {
    // a strap over the shoulder, hinged at the back and tied down with a cord
    return armStrips(c, X, leather) + path(cap, M, OUT, 1.2) + path(`M${f(X(-32))} 87.6 Q${f(X(-27))} 85.4 ${f(X(-22))} 87.4 L${f(X(-22.6))} 111 Q${f(X(-27))} 113.4 ${f(X(-32))} 110.6 Z`, light(c.metal, 0.14), OUT, 0.8) + path(`M${f(X(-33))} 102.6 h${f(X(11) - X(0))} v3 h${f(X(0) - X(11))} Z`, brass, OUT, 0.5) + rivet(X(-27.4), 92, brass, 1.5) + shine
  }
  if (armour === 'cuirass-leather') {
    let s = armStrips(c, X, dark(c.grip, 0.2)) + path(cap, L, OUT, 1.2) + line(`M${f(X(-37))} 104 Q${f(X(-38.6))} 91.6 ${f(X(-27))} 87.4`, dark(c.grip, 0.35), 2.6)
    for (const [x, y] of [[-37, 102], [-37, 96.4], [-34, 91.4], [-29.4, 88.4]]) s += rivet(X(x), y, brass, 1.3)
    return s + line(`M${f(X(-22))} 92 Q${f(X(-27))} 100 ${f(X(-24))} 110`, light(c.grip, 0.5), 0.8, 'stroke-dasharray="1.6 1.4" opacity="0.85"') + shine
  }
  if (armour === 'cuirass-eagle') {
    // a gilt wing folded over the shoulder, its long feathers pointing out and back
    const g = light(c.trim, 0.1)
    let s = armStrips(c, X, c.shirt ?? IVORY) + path(cap, M, OUT, 1.2)
    const feather = (a: number, r0: number, r1: number, w: number, fill: string): string => {
      const [cx, cy] = [X(-20), 92]
      const p = (r: number, off: number): string => `${f(cx + Math.cos(a) * r - Math.sin(a) * off)} ${f(cy + Math.sin(a) * r + Math.cos(a) * off)}`
      return path(`M${p(r0, -w * 0.7)} L${p(r1 - 3, -w)} Q${p(r1 + 1.4, 0)} ${p(r1 - 3, w)} L${p(r0, w * 0.7)} Z`, fill, OUT, 0.7) + line(`M${p(r0, 0)} L${p(r1 - 2, 0)}`, dark(c.trim, 0.4), 0.6)
    }
    for (let i = 0; i < 6; i++) s += feather(Math.PI * (0.58 + i * 0.09), 6, 24.4 - Math.abs(i - 2.6) * 0.9, 2.9, i % 2 ? g : dark(c.trim, 0.06))
    for (let i = 0; i < 5; i++) s += feather(Math.PI * (0.61 + i * 0.1), 3, 14.6, 2.6, light(c.trim, 0.24))
    return s + path(`M${f(X(-38))} 89 Q${f(X(-28))} 82.4 ${f(X(-16))} 88 Q${f(X(-15))} 93 ${f(X(-19))} 95 Q${f(X(-28))} 88.6 ${f(X(-38))} 89 Z`, light(c.trim, 0.18), OUT, 0.9)
  }
  if (armour === 'cuirass-lion') {
    // a lion's mask: a ragged mane, round ears, heavy brows, a broad nose and muzzle
    const [x, y] = [X(-29), 99]
    const g = light(c.trim, 0.12)
    let mane = ''
    for (let i = 0; i < 26; i++) {
      const r = i % 2 ? 10.6 : 13.4
      mane += `${i ? 'L' : 'M'}${f(x + Math.cos((i * Math.PI) / 13) * r)} ${f(y + Math.sin((i * Math.PI) / 13) * r * 1.06)} `
    }
    const pair = (d: (m: number) => string): string => d(-1) + d(1)
    return (
      armStrips(c, X, leather, true) + path(`${mane}Z`, dark(c.trim, 0.3), OUT, 1.1) +
      pair((m) => `<circle cx="${f(x + m * 6.4)}" cy="${y - 6.6}" r="2.6" fill="${g}" stroke="${OUT}" stroke-width="0.8"/>`) +
      path(`M${f(x - 7.4)} ${y - 4} Q${f(x)} ${y - 10.4} ${f(x + 7.4)} ${y - 4} Q${f(x + 8)} ${y + 3} ${f(x + 4.4)} ${y + 7.4} Q${f(x)} ${y + 10.6} ${f(x - 4.4)} ${y + 7.4} Q${f(x - 8)} ${y + 3} ${f(x - 7.4)} ${y - 4} Z`, g, OUT, 0.9) +
      `<ellipse cx="${f(x)}" cy="${y + 5}" rx="4.6" ry="3.6" fill="${light(c.trim, 0.35)}" stroke="${OUT}" stroke-width="0.6"/>` +
      path(`M${f(x - 2.4)} ${y + 1.6} H${f(x + 2.4)} L${f(x)} ${y + 4.6} Z`, dark(c.trim, 0.7), OUT, 0.4) + line(`M${f(x)} ${y + 4.6} V${y + 6.6} M${f(x - 2.8)} ${y + 7} Q${f(x)} ${y + 5.6} ${f(x + 2.8)} ${y + 7}`, OUT, 0.8) +
      pair((m) => line(`M${f(x + m * 1.6)} ${y - 2} L${f(x + m * 5.8)} ${y - 3.8}`, OUT, 1.4) + `<circle cx="${f(x + m * 3.8)}" cy="${y - 0.8}" r="1.1" fill="${OUT}"/>`)
    )
  }
  return ''
}
