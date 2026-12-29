/** Oozes seen from above: a wobbling puddle that creeps forward with things caught in it, and a mass of mouths and eyes. All original. */

import { OUT, TAU, dark, eye, f, glow, light, line, path, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { rng, smooth } from './furKit'

/** The puddle's outline at a scale: lumpy, with two long feelers creeping ahead. */
function puddle(k: number, ph: number, seed: number): string {
  const n = 26
  const pts: Pt[] = []
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU - Math.PI / 2
    const ahead = Math.max(0, Math.cos((a + Math.PI / 2 + 0.5) * 1)) ** 14 + Math.max(0, Math.cos(a + Math.PI / 2 - 0.62)) ** 18 * 0.8
    const r = 63 + 7 * Math.sin(3 * a + seed) + 5 * Math.sin(5 * a + seed * 2) + ahead * 22 + 2.4 * wave(ph, (i * 5) / n)
    pts.push([100 + Math.cos(a) * r * k, 106 + Math.sin(a) * r * k * 0.98])
  }
  return smooth(pts)
}

const BITS = [
  // a long bone, a coin, a dagger, a skull: half sunk
  `<g fill="#e8dec4" stroke="${OUT}" stroke-width="0.9"><path d="M-14 -2 Q-19 -7 -20 -1 Q-22 4 -14 3 L13 3 Q20 6 20 0 Q21 -6 13 -2 Z"/></g>`,
  `<circle r="5.6" fill="#d9a93a" stroke="${OUT}" stroke-width="0.9"/><circle r="3.4" fill="none" stroke="#8a6420" stroke-width="0.9"/>`,
  `<path d="M0 -20 L3.4 4 L-3.4 4 Z" fill="#c8ccd0" stroke="${OUT}" stroke-width="0.9"/><path d="M-8 4 H8 V7 H-8 Z M-2 7 H2 V16 H-2 Z" fill="#6a4426" stroke="${OUT}" stroke-width="0.8"/>`,
  `<path d="M-9 0 Q-9 -11 0 -11 Q9 -11 9 0 Q9 5 5 6 L5 10 L-5 10 L-5 6 Q-9 5 -9 0 Z" fill="#e8dec4" stroke="${OUT}" stroke-width="0.9"/><circle cx="-3.6" cy="1" r="2.4" fill="#1a1410"/><circle cx="3.6" cy="1" r="2.4" fill="#1a1410"/>`
]

function ooze(c: Colors, o: Opts, ph: number): Drawn {
  const seed = String(o.preset ?? '').length * 0.9 + 1
  const r = rng(Math.round(seed * 10))
  const defs =
    `<radialGradient id="oza" cx="42%" cy="36%" r="68%"><stop offset="0" stop-color="${light(c.slime, 0.4)}"/><stop offset="0.5" stop-color="${c.slime}"/><stop offset="1" stop-color="${dark(c.slime, 0.5)}"/></radialGradient>` +
    `<clipPath id="ozc"><path d="${puddle(0.97, ph, seed)}"/></clipPath>` + glow('ozg', c.core)
  const body = path(puddle(1, ph, seed), 'url(#oza)', OUT, 1.8)
  // depth: a thick darker rim, folds, and a paler skin pulled tight over the top
  let inner = `<path d="${puddle(0.95, ph, seed)}" fill="none" stroke="${light(c.slime, 0.5)}" stroke-width="2.4" opacity="0.55"/>` + `<path d="${puddle(0.72, ph, seed + 0.4)}" fill="${light(c.slime, 0.2)}" opacity="0.3"/><path d="${puddle(0.7, ph, seed + 0.4)}" fill="none" stroke="${dark(c.slime, 0.45)}" stroke-width="2" opacity="0.4"/>`
  if (o.bits !== false) {
    const spots: [Pt, number][] = [[[74, 122], 24], [[128, 88], -38], [[122, 136], 70], [[88, 82], -12]]
    spots.forEach(([p, a], i) => (inner += `<g transform="translate(${f(p[0] + wave(ph, i * 0.2))} ${f(p[1])}) rotate(${a})" opacity="0.75">${BITS[i]}</g><circle cx="${p[0]}" cy="${p[1]}" r="17" fill="${c.slime}" opacity="0.34"/>`))
  }
  if (o.core !== false) inner += `<circle cx="104" cy="106" r="${f(22 + 1.5 * wave(ph, 0.3))}" fill="url(#ozg)" opacity="0.8"/>`
  for (let i = 0; i < 17; i++) {
    const a = r() * TAU
    const d = 12 + r() * 42
    const q = 2 + r() * 4.4
    const x = 100 + Math.cos(a) * d
    const y = 106 + Math.sin(a) * d + 2 * wave(ph, r())
    inner += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(q)}" fill="${light(c.slime, 0.35)}" fill-opacity="0.35" stroke="${dark(c.slime, 0.5)}" stroke-width="0.8" stroke-opacity="0.7"/><circle cx="${f(x - q * 0.35)}" cy="${f(y - q * 0.4)}" r="${f(q * 0.28)}" fill="#fff" opacity="0.8"/>`
  }
  inner += line('M58 92 Q62 64 88 54', '#ffffff', 5, 'opacity="0.4"') + line('M53 104 L54 99', '#ffffff', 4.4, 'opacity="0.4"')
  // drops flung off behind
  const drops = [[42, 168, 6], [154, 172, 5], [166, 158, 3.4], [58, 182, 3.6]].map(([x, y, q]) => `<ellipse cx="${x}" cy="${y}" rx="${q}" ry="${q * 0.9}" fill="${c.slime}" stroke="${OUT}" stroke-width="1.1"/><circle cx="${x - q * 0.3}" cy="${y - q * 0.35}" r="${f(q * 0.28)}" fill="#fff" opacity="0.7"/>`).join('')
  return { defs, body: drops + body + `<g clip-path="url(#ozc)">${inner}</g>`, shadow: body }
}

/** Flesh run like wax, full of eyes and gnashing mouths. */
function mouths(c: Colors, ph: number): Drawn {
  const defs = `<radialGradient id="oza" cx="40%" cy="34%" r="70%"><stop offset="0" stop-color="${light(c.slime, 0.35)}"/><stop offset="0.55" stop-color="${c.slime}"/><stop offset="1" stop-color="${dark(c.slime, 0.5)}"/></radialGradient>`
  const body = path(puddle(1.02, ph, 2.2), 'url(#oza)', OUT, 1.8)
  let s = `<path d="${puddle(0.8, ph, 2.9)}" fill="none" stroke="${dark(c.slime, 0.4)}" stroke-width="2.4" opacity="0.45"/><path d="${puddle(0.5, ph, 1.4)}" fill="none" stroke="${dark(c.slime, 0.4)}" stroke-width="2" opacity="0.4"/>`
  const maw = (x: number, y: number, w: number, a: number, off: number): string => {
    const h = w * (0.42 + 0.16 * wave(ph, off))
    let t = ''
    for (let i = 0; i < 6; i++) {
      const u = -0.78 + (i * 1.56) / 5
      const e = h * Math.sqrt(1 - u * u)
      t += `<path d="M${f(u * w - w * 0.12)} ${f(-e)} L${f(u * w)} ${f(-e + h * 0.6)} L${f(u * w + w * 0.12)} ${f(-e)} Z M${f(u * w - w * 0.12)} ${f(e)} L${f(u * w)} ${f(e - h * 0.6)} L${f(u * w + w * 0.12)} ${f(e)} Z" fill="#f4ecd4" stroke="${OUT}" stroke-width="0.5"/>`
    }
    return `<g transform="translate(${x} ${y}) rotate(${a})"><ellipse rx="${f(w * 1.18)}" ry="${f(h * 1.35)}" fill="${light(c.core, 0.12)}" stroke="${OUT}" stroke-width="1"/><ellipse rx="${f(w)}" ry="${f(h)}" fill="#3a0c10"/>${t}</g>`
  }
  s += maw(96, 62, 19, 4, 0) + maw(60, 104, 13, -62, 0.3) + maw(128, 112, 16, 38, 0.6) + maw(92, 142, 14, -14, 0.45) + maw(142, 78, 9, 70, 0.8) + maw(66, 142, 8, 30, 0.15)
  for (const [x, y, q, k] of [[74, 76, 6.6, 0], [124, 86, 7.4, 1], [94, 92, 8.6, 2], [104, 118, 5.6, 0], [76, 122, 6, 1], [120, 138, 7, 2], [150, 104, 5, 1], [48, 84, 4.6, 2], [112, 44, 4.4, 1], [82, 44, 4, 0]]) s += `<circle cx="${x}" cy="${y}" r="${f(q * 1.25)}" fill="${dark(c.slime, 0.3)}"/><circle cx="${x}" cy="${y}" r="${q}" fill="#f6eed8" stroke="${OUT}" stroke-width="0.9"/>` + eye(x + wave(ph, k * 0.3), y - q * 0.25, q * 0.52, q * 0.52, ['#7ab04a', '#c88a2a', '#5a8ac8'][k], false)
  return { defs, body: body + s, shadow: body }
}

export const OOZE_KINDS = ['ooze', 'mouths'] as const
export const OOZE_SLOTS = { slime: 'Slime (or flesh)', core: 'Heart, glow (gums)' }
export const OOZE_PRESETS: Record<string, Colors> = {
  ooze: { slime: '#6a9a3a', core: '#c8ff6a' },
  black: { slime: '#2a2830', core: '#6a5a8a' },
  grey: { slime: '#7e8286', core: '#c8d4dc' },
  ochre: { slime: '#c8942a', core: '#ffe07a' },
  blood: { slime: '#7a1a20', core: '#ff5a4a' },
  sewer: { slime: '#5a5a30', core: '#a8b04a' },
  frost: { slime: '#7ab4d0', core: '#e8faff' },
  psychic: { slime: '#7a5a9a', core: '#f09aff' },
  mouths: { slime: '#b88a78', core: '#a84a4e' }
}
export const oozePreset = (o: Opts): string => String(o.kind)
export const drawOoze = (c: Colors, o: Opts, phase: number): Drawn => (o.kind === 'mouths' ? mouths(c, phase) : ooze(c, o, phase))
