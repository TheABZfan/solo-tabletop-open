/**
 * Celestials seen from above: winged angels (devas, planetars, solars, and fallen ones) and the
 * feathered serpent. Faces only at the front (north) edge. All drawings are original.
 */

import { OUT, TAU, dark, f, glow, light, line, path, sample, taperPts, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'

/** One feather from its root p to its tip q: a long leaf, widest past the middle, rounded at the tip. */
function feather(p: Pt, q: Pt, w: number, fill: string, sharp = false): string {
  const dx = q[0] - p[0]
  const dy = q[1] - p[1]
  const L = Math.hypot(dx, dy) || 1
  const nx = (-dy / L) * (w / 2)
  const ny = (dx / L) * (w / 2)
  const at = (t: number, k: number): string => `${f(p[0] + dx * t + nx * k)} ${f(p[1] + dy * t + ny * k)}`
  const tip = sharp ? `L${at(1, 0)} L` : `Q${at(1.04, 0.9)} ${at(1, 0)} Q${at(1.04, -0.9)} `
  return path(`M${at(0, 0.45)} Q${at(0.5, 1.15)} ${at(0.9, 0.85)} ${tip}${at(0.9, -0.85)} Q${at(0.5, -1.15)} ${at(0, -0.45)} Z`, fill, OUT, 0.8)
}

/**
 * A feathered wing (the left one) seen from above: a leading edge from the shoulder out to the tip,
 * long flight feathers raking back from it, and rows of small covert feathers along the edge.
 * ang is the way the wing points (π = straight out west), len how long it is.
 */
export function featherWing(o: { sh: Pt; ang: number; len: number; fill: string; shade: string; edge: string; n?: number; back?: number; ragged?: boolean }): string {
  const n = o.n ?? 11
  const back = o.back ?? 1.7
  const tip: Pt = [o.sh[0] + Math.cos(o.ang) * o.len, o.sh[1] + Math.sin(o.ang) * o.len]
  // the leading edge bows forward a little
  const mid: Pt = [(o.sh[0] + tip[0]) / 2 + Math.sin(o.ang) * o.len * 0.12, (o.sh[1] + tip[1]) / 2 - Math.abs(Math.cos(o.ang)) * o.len * 0.12]
  const bone = sample([o.sh, mid, mid, tip], 20)
  const at = (u: number): Pt => bone[Math.round(u * (bone.length - 1))]
  const dir = (u: number): number => o.ang - back * (1 - 0.55 * u)
  let s = ''
  const tips: Pt[] = []
  const feathers: string[] = []
  // flight feathers, outermost first so the inner ones lie over them
  for (let i = n - 1; i >= 0; i--) {
    const u = 0.06 + (0.94 * i) / (n - 1)
    const p = at(u)
    const d = dir(u)
    const L = o.len * (0.78 + 0.3 * Math.pow(u, 1.5)) * (o.ragged && i % 3 === 1 ? 0.74 : 1)
    const q: Pt = [p[0] + Math.cos(d) * L, p[1] + Math.sin(d) * L]
        tips.push(q)
    const w = o.len * 0.3
    feathers.push(feather(p, q, w, i % 2 ? o.fill : o.shade, o.ragged))
    feathers.push(line(`M${f(p[0])} ${f(p[1])} L${f(q[0] - Math.cos(d) * 3)} ${f(q[1] - Math.sin(d) * 3)}`, dark(o.fill, 0.25), 0.6, 'opacity="0.5"'))
  }
  // an underlay so no gaps show between the feathers
  s += path('M' + [...bone, ...tips].map((p) => `${f(p[0])} ${f(p[1])}`).join(' L') + ' Z', dark(o.shade, 0.2), OUT, 0.8)
  s += feathers.join('')
  // two rows of coverts along the leading edge
  for (const [k, row] of [[0.46, 0], [0.26, 1]] as [number, number][]) {
    for (let i = 0; i < 8; i++) {
      const u = 0.02 + (0.8 * (i + row * 0.5)) / 8
      const p = at(u)
      const d = dir(u) + 0.2
      const L = o.len * k
      const q: Pt = [p[0] + Math.cos(d) * L, p[1] + Math.sin(d) * L]
      s += feather(p, q, o.len * 0.24, row ? light(o.fill, 0.18) : light(o.fill, 0.06))
    }
  }
  s += path(taperPts(bone, o.len * 0.14, o.len * 0.05), o.edge, OUT, 0.9)
  return s
}

// ------------------------------------------------------------------ angel

/** A wheel within a wheel: two great turning rims set crosswise, studded with eyes, fire between them. */
export function drawWheel(c: Colors, o: Opts, phase: number, defs: string, u: string[]): Drawn {
  const s: string[] = []
  const spin = phase * 360 * 0.25
  // fire in the hub
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + phase * TAU * 0.5
    const r = 20 + 4 * wave(phase, i * 0.2)
    s.push(`<path d="M${f(100 + Math.cos(a - 0.25) * 8)} ${f(100 + Math.sin(a - 0.25) * 8)} Q${f(100 + Math.cos(a) * r * 1.2)} ${f(100 + Math.sin(a) * r * 1.2)} ${f(100 + Math.cos(a + 0.25) * 8)} ${f(100 + Math.sin(a + 0.25) * 8)} Z" fill="${i % 2 ? c.glow : light(c.glow, 0.4)}" opacity="0.85"/>`)
  }
  s.push(`<circle cx="100" cy="100" r="12" fill="${light(c.glow, 0.7)}"/>`)
  // two rims: one seen flat, one tilted, each turning
  const rim = (rx: number, ry: number, tilt: number, turn: number): string => {
    let r = `<g transform="rotate(${f(tilt)} 100 100)"><ellipse cx="100" cy="100" rx="${rx}" ry="${ry}" fill="none" stroke="${OUT}" stroke-width="11"/><ellipse cx="100" cy="100" rx="${rx}" ry="${ry}" fill="none" stroke="${c.armour}" stroke-width="8"/><ellipse cx="100" cy="100" rx="${rx}" ry="${ry}" fill="none" stroke="${light(c.armour, 0.4)}" stroke-width="1.6"/>`
    if (o.eyes !== false) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + (turn * Math.PI) / 180
        const x = 100 + Math.cos(a) * rx
        const y = 100 + Math.sin(a) * ry
        r += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="3.2" ry="2.3" fill="#ffffff" stroke="${OUT}" stroke-width="0.6"/><circle cx="${f(x)}" cy="${f(y)}" r="1.3" fill="${dark(c.glow, 0.6)}"/>`
      }
    }
    return r + '</g>'
  }
  s.push(rim(74, 74, 0, spin))
  s.push(rim(74, 30, 35 + spin * 0.5, -spin))
  s.push(rim(74, 30, -55 + spin * 0.5, spin * 0.7))
  return { defs, body: s.join(''), under: u.join(''), shadow: '' }
}

export const ANGEL_SLOTS = { wing: 'Wings', robe: 'Robe', armour: 'Armour', trim: 'Gold trim', skin: 'Skin', hair: 'Hair', blade: 'Weapon', glow: 'Halo and glow' }

export const ANGEL_PRESETS: Record<string, Colors> = {
  deva: { wing: '#e8ecf4', robe: '#c8d4e8', armour: '#b8c4d4', trim: '#d8b048', skin: '#a8b4c8', hair: '#e8e4d8', blade: '#f0f4ff', glow: '#ffe8a0' },
  planetar: { wing: '#f4f0e0', robe: '#2e6a4a', armour: '#c0a050', trim: '#f0d070', skin: '#4a9a6a', hair: '#e8e0c8', blade: '#f4fff0', glow: '#c8ffb0' },
  solar: { wing: '#fff4d0', robe: '#e8d8a0', armour: '#d8a838', trim: '#fff0a0', skin: '#c89848', hair: '#f8e8a8', blade: '#fffce8', glow: '#ffd860' },
  dawn: { wing: '#fff0e8', robe: '#e8a8a0', armour: '#e8d8c8', trim: '#e8b860', skin: '#e0b8a0', hair: '#a86a3a', blade: '#fff8f0', glow: '#ffb890' },
  seraph: { wing: '#fff0d8', robe: '#e86a2a', armour: '#f0c040', trim: '#fff0a0', skin: '#f0c8a0', hair: '#ff9a3a', blade: '#fff8e8', glow: '#ff9a2a' },
  warden: { wing: '#e8ecf4', robe: '#3a4a7a', armour: '#c8ccd8', trim: '#d8b048', skin: '#b89a6a', hair: '#6a5038', blade: '#f0f4ff', glow: '#ffe8a0' },
  fallen: { wing: '#2a2430', robe: '#3a1e28', armour: '#4a4450', trim: '#8a6a3a', skin: '#b8a8a8', hair: '#141014', blade: '#d8c8e8', glow: '#a04aff' }
}

// ------------------------------------------------------------------ feathered serpent (couatl)

export function drawCouatl(c: Colors, o: Opts, phase: number): Drawn {
  const id = 'co'
  const defs = glow(`${id}g`, c.glow)
  const s: string[] = []
  const u: string[] = []
  u.push(`<circle cx="100" cy="90" r="${f(70 + 3 * wave(phase))}" fill="url(#${id}g)" opacity="0.4"/>`)
  // the body: an S-curve from the head (north) coiling back and round
  const pts: Pt[] = []
  const N = 60
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const sw = Math.sin(t * TAU * 1.25 - phase * TAU) * (8 + 30 * t)
    pts.push([100 + sw, 40 + t * 128])
  }
  const W = (i: number): number => 30 - 20 * Math.pow(i / N, 1.3)
  // tail feather fan
  const tail = pts[N]
  for (let k = -2; k <= 2; k++) {
    const a = Math.PI / 2 + k * 0.32
    s.push(path(taperPts([tail, [tail[0] + Math.cos(a) * 9, tail[1] + Math.sin(a) * 9], [tail[0] + Math.cos(a) * 18, tail[1] + Math.sin(a) * 18]], 6, 2.5), k % 2 ? c.feather : c.feather2, OUT, 0.7))
  }
  // the body drawn in bands so it reads as scales of two colours
  for (let i = N - 1; i >= 0; i--) {
    const a = pts[i]
    const b = pts[i + 1]
    const w = W(i)
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const L = Math.hypot(dx, dy) || 1
    const nx = (-dy / L) * w * 0.5
    const ny = (dx / L) * w * 0.5
    const band = Math.floor(i / 3) % 2 ? c.body : c.belly
    s.push(`<path d="M${f(a[0] + nx)} ${f(a[1] + ny)} L${f(b[0] + nx * 0.96)} ${f(b[1] + ny * 0.96)} L${f(b[0] - nx * 0.96)} ${f(b[1] - ny * 0.96)} L${f(a[0] - nx)} ${f(a[1] - ny)} Z" fill="${band}" stroke="${band}" stroke-width="0.6"/>`)
  }
  s.push(path(taperPts(pts, 30, 10), 'none', OUT, 1.4))
  // a ridge of feathers down the spine
  for (let i = 4; i < N - 4; i += 4) {
    const a = pts[i]
    const b = pts[i + 2]
    s.push(path(taperPts([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b], 5, 1), i % 8 ? c.feather : c.feather2, OUT, 0.5))
  }
  // the wings, just behind the head
  if (o.wings !== false) {
    const k = 0.06 * wave(phase, 0.2)
    const neck = pts[8]
    const wk = (fill: string, shade: string) => featherWing({ sh: [neck[0] - 12, neck[1]], ang: Math.PI + 0.25 + k, len: 42, fill, shade, edge: light(fill, 0.3), n: 9 })
    s.push(wk(c.feather, c.feather2) + `<g transform="translate(${f(2 * neck[0])} 0) scale(-1 1)">${wk(c.feather, c.feather2)}</g>`)
  }
  // the head: a feathered crest behind a long snout pointing ahead
  const h = pts[0]
  if (o.crest !== false) {
    for (let k = -3; k <= 3; k++) {
      const a = Math.PI / 2 + k * 0.42
      s.push(path(taperPts([[h[0], h[1] + 4], [h[0] + Math.cos(a) * 10, h[1] + 4 + Math.sin(a) * 10], [h[0] + Math.cos(a) * 20, h[1] + 4 + Math.sin(a) * 20]], 6, 2), Math.abs(k) % 2 ? c.feather2 : c.feather, OUT, 0.6))
    }
  }
  s.push(path(`M${f(h[0] - 15)} ${f(h[1] + 6)} Q${f(h[0] - 14)} ${f(h[1] - 10)} ${f(h[0])} ${f(h[1] - 22)} Q${f(h[0] + 14)} ${f(h[1] - 10)} ${f(h[0] + 15)} ${f(h[1] + 6)} Q${f(h[0])} ${f(h[1] + 12)} ${f(h[0] - 15)} ${f(h[1] + 6)} Z`, c.body, OUT, 1.2))
  s.push(line(`M${f(h[0])} ${f(h[1] - 18)} L${f(h[0])} ${f(h[1] + 6)}`, c.belly, 2.4, 'opacity="0.8"'))
  s.push(`<circle cx="${f(h[0] - 8)}" cy="${f(h[1] - 4)}" r="2.6" fill="${c.eye}" stroke="${OUT}" stroke-width="0.5"/><circle cx="${f(h[0] + 8)}" cy="${f(h[1] - 4)}" r="2.6" fill="${c.eye}" stroke="${OUT}" stroke-width="0.5"/>`)
  return { defs, body: s.join(''), under: u.join('') }
}

export const COUATL_SLOTS = { body: 'Scales', belly: 'Scale bands', feather: 'Feathers', feather2: 'Second feathers', eye: 'Eyes', glow: 'Glow' }

export const COUATL_PRESETS: Record<string, Colors> = {
  jade: { body: '#2a8a6a', belly: '#e0c050', feather: '#3ac0a0', feather2: '#e85a3a', eye: '#fff0a0', glow: '#a0ffd8' },
  sun: { body: '#d8a030', belly: '#f8e8a0', feather: '#f0c040', feather2: '#e8603a', eye: '#ffffff', glow: '#ffe890' },
  sky: { body: '#3a6ab8', belly: '#e8f0ff', feather: '#5ab8f0', feather2: '#f0e060', eye: '#ffffff', glow: '#b8e0ff' },
  rainbow: { body: '#7a3ab8', belly: '#3ac0a0', feather: '#f0c040', feather2: '#e83a6a', eye: '#ffffff', glow: '#ffd8ff' }
}
