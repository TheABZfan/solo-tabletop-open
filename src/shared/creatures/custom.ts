/**
 * The creature builder: a sprite put together from parts (body, head, legs, arms, wings, tail,
 * horns, eyes, tentacles, pattern, glow), so the GM can draw its own monsters in the same style.
 */
import { OUT, TAU, batWing, both, dark, emberEye, eye, f, glow, light, line, path, radial, sample, taper, wave, wingGrad, type Colors, type Ctrl, type Drawn, type Opts, type Pt } from './kit'
import { featherWing } from './celestials'
import { at, furPoints, furStrokes, rng, tube, type Station } from './furKit'
import { foot, walking, type LegAt, type LegLook } from './gait'
import { held } from './rig'
import { closedFist } from './upright'
import { blot, soft, vol } from './volume'
import { backPlates, scaleRows } from './wyrms'

export const BUILDER_BODIES = ['round', 'long', 'serpent', 'upright', 'insect', 'blob'] as const
export const BUILDER_HEADS = ['reptile', 'beast', 'bird', 'insect', 'skull', 'eye', 'hooded', 'none'] as const
export const BUILDER_ARMS = ['none', 'claws', 'weapon', 'staff'] as const
export const BUILDER_WINGS = ['none', 'bat', 'feathered', 'insect'] as const
export const BUILDER_TAILS = ['none', 'long', 'spiked', 'stinger', 'club', 'tentacle', 'fan'] as const
export const BUILDER_HORNS = ['none', 'swept', 'ram', 'antlers', 'single', 'crown'] as const
export const BUILDER_PATTERNS = ['plain', 'scales', 'spots', 'stripes', 'plates', 'fur', 'feathers', 'cracks'] as const

export const BUILDER_PRESETS: Record<string, Colors> = {
  swamp: { body: '#4e6a3a', accent: '#c8b04a', wing: '#36502a', eye: '#ffe03a', glow: '#9aff5a', claw: '#e0d8c0' },
  cave: { body: '#5e5a62', accent: '#a8a0b8', wing: '#3a3640', eye: '#ff6a3a', glow: '#ff8a3a', claw: '#d8d0c8' },
  fire: { body: '#9a2e1a', accent: '#ffb03a', wing: '#5a140c', eye: '#fff0a0', glow: '#ff6a1a', claw: '#2a1a12' },
  ice: { body: '#b8d4e4', accent: '#4a7aa8', wing: '#8ab0cc', eye: '#2a5aa0', glow: '#7ae0ff', claw: '#ffffff' },
  shadow: { body: '#2a2436', accent: '#7a5aa8', wing: '#16121e', eye: '#d04aff', glow: '#9a4aff', claw: '#a8a0c0' },
  bone: { body: '#d4c8aa', accent: '#5a4e3a', wing: '#4a4236', eye: '#5aff8a', glow: '#5aff8a', claw: '#efe6cf' },
  fey: { body: '#5aa880', accent: '#f0a8d8', wing: '#c8e8ff', eye: '#ffffff', glow: '#ffb8f0', claw: '#f0e8c8' },
  sand: { body: '#c0985a', accent: '#6a4a24', wing: '#8a6a3a', eye: '#3ad0c0', glow: '#ffd27a', claw: '#3a2a1a' },
  blood: { body: '#6e1a22', accent: '#1e0a0c', wing: '#3e0c12', eye: '#ffe03a', glow: '#ff2a3a', claw: '#e8d8c0' }
}

export const BUILDER_SLOTS = {
  body: 'Body',
  accent: 'Pattern, spines and horns',
  wing: 'Wings',
  eye: 'Eyes',
  glow: 'Glow',
  claw: 'Claws, teeth and beak'
}

type Trio = [number, number, number]
interface Plan {
  /** The body from neck to tail, and any more pieces of it (a thorax ahead of an abdomen), front ones last. */
  st: Station[]
  more?: Station[]
  /** Where the head sits, and its size. */
  head: Pt
  headR: number
  /** Where the tail leaves the body, heading back, and how thick it is there. */
  tail: [number, number, number]
  /** Wing shoulders and arm shoulders (left side). */
  wing: Pt
  arm: Pt
  /** Four walking legs: the fore and hind ones. */
  legs?: [LegAt, LegAt]
  /** The half-width of the shading across the body. */
  half: number
}

const S = (p: Trio[]): Station[] => p

function plan(body: string, ph: number): Plan {
  const br = wave(ph)
  switch (body) {
    case 'long':
      return { st: S([[100, 40, 9], [100, 52, 10.5], [100, 64, 13], [100, 76, 22], [100, 90, 28 + br], [100, 106, 25 + br], [100, 122, 21], [100, 136, 21], [100, 148, 13], [100, 155, 3]]), head: [100, 38], headR: 15, tail: [100, 146, 21], wing: [84, 88], arm: [82, 80], half: 29, legs: [{ root: [80, 88], foot: [70, 65], w: [24, 14.5] }, { root: [82, 132], foot: [73, 150], w: [28, 14.5] }] }
    case 'serpent': {
      const sw = 6 * wave(ph)
      const c = sample([[100, 42], [24 + sw, 80], [176 - sw, 128], [100 + sw, 188]], 14)
      return { st: c.map(([x, y], i): Trio => { const u = i / 14; return [x, y, u < 0.3 ? 12 + u * 30 : 21 * Math.pow(1 - (u - 0.3) / 0.7, 0.75) + 1.4] }), head: [100, 36], headR: 16, tail: [100, 180, 6], wing: [84, 66], arm: [88, 62], half: 42 }
    }
    case 'upright':
      return { st: S([[100, 82, 24], [100, 90, 41], [100, 101, 46 + br * 0.6], [100, 114, 41 + br * 0.6], [100, 126, 31], [100, 135, 16], [100, 139, 4]]), head: [100, 96], headR: 19, tail: [100, 128, 17], wing: [82, 110], arm: [64, 100], half: 46 }
    case 'insect':
      return { st: S([[100, 98, 8], [100, 108, 20], [100, 126, 28 + br], [100, 146, 25 + br], [100, 164, 14], [100, 174, 4]]), more: S([[100, 58, 8], [100, 66, 17], [100, 80, 21], [100, 94, 17], [100, 104, 7]]), head: [100, 54], headR: 14, tail: [100, 168, 11], wing: [90, 84], arm: [86, 74], half: 29 }
    case 'blob':
      return { st: S([[100, 56, 14], [100 + br, 66, 34], [99, 84, 46 - br], [101 - br, 104, 50 + br], [100, 124, 45 + br], [100 + br, 142, 32], [100, 152, 12]]), head: [100, 60], headR: 16, tail: [100, 144, 20], wing: [76, 90], arm: [62, 88], half: 50 }
    default:
      return { st: S([[100, 56, 16], [100, 68, 31], [100, 84, 40 + br], [100, 100, 37 + br], [100, 116, 32], [100, 132, 34], [100, 146, 26], [100, 156, 12], [100, 160, 3]]), head: [100, 52], headR: 18, tail: [100, 150, 22], wing: [78, 88], arm: [72, 84], half: 41, legs: [{ root: [70, 86], foot: [61, 66], w: [28, 17] }, { root: [73, 136], foot: [64, 153], w: [32, 17] }] }
  }
}

/** What the skin is like, following the body: scales, spots, bands, plates, fur, feathers or cracks. */
function skinMarks(kind: string, st: Station[], c: Colors, o: Opts, fill: string, seed = 3): string {
  const d = dark(c.body, 0.5)
  const L = at(st, 1)[1] - at(st, 0)[1]
  const W = Math.max(...st.map((p) => p[2]))
  const r = rng(seed)
  switch (kind) {
    case 'scales':
      return scaleRows(st, c.body, { rows: Math.round(L / 6), n: Math.max(4, Math.round(W / 5)), w: 1.2 })
    case 'spots': {
      let s = ''
      for (let i = 0; i < 26; i++) {
        const p = at(st, 0.08 + (i / 26) * 0.84, ((i * 0.618) % 1) * 1.5 - 0.75)
        const k = 2.2 + r() * 2.6
        s += `<ellipse cx="${f(p[0])}" cy="${f(p[1])}" rx="${f(k * 1.2)}" ry="${f(k)}" fill="${dark(c.accent, 0.1)}" stroke="${d}" stroke-width="0.8" opacity="0.8"/><ellipse cx="${f(p[0] - k * 0.3)}" cy="${f(p[1] - k * 0.3)}" rx="${f(k * 0.5)}" ry="${f(k * 0.36)}" fill="${light(c.accent, 0.4)}" opacity="0.5"/>`
      }
      return s
    }
    case 'stripes': {
      let s = ''
      for (let i = 0; i < 9; i++) for (const v of [-1, 1]) { const u = 0.1 + i * 0.095; s += path(taper([at(st, u, v * 0.96), at(st, u + 0.02, v * 0.6), at(st, u + 0.05, v * 0.4), at(st, u + 0.07, v * 0.1)], 6, 0.8), dark(c.accent, 0.35), 'none', 0, 'opacity="0.8"') }
      return s
    }
    case 'plates': {
      let s = ''
      const n = Math.max(5, Math.round(L / 15))
      for (let i = n - 1; i >= 0; i--) {
        const u = 0.12 + (i / n) * 0.84
        const [a, m, b] = [at(st, u, -1), at(st, u), at(st, u, 1)]
        const e = at(st, Math.min(1, u + 0.08))
        const [dx, dy] = [e[0] - m[0], e[1] - m[1]]
        const q = 1.1
        s += path(`M${f(a[0])} ${f(a[1])} Q${f(m[0] - dx * 1.3)} ${f(m[1] - dy * 1.3)} ${f(b[0])} ${f(b[1])} L${f(b[0] + dx * q)} ${f(b[1] + dy * q)} Q${f(m[0] + dx * 1.7)} ${f(m[1] + dy * 1.7)} ${f(a[0] + dx * q)} ${f(a[1] + dy * q)} Z`, fill, OUT, 1.3) + line(`M${f(a[0] * 0.75 + m[0] * 0.25)} ${f(a[1] * 0.75 + m[1] * 0.25 - dy * 0.3)} Q${f(m[0] * 0.9 + a[0] * 0.1 - dx * 0.5)} ${f(m[1] - dy * 0.62)} ${f(m[0])} ${f(m[1] - dy * 0.5)}`, light(c.body, 0.55), 1.8, 'opacity="0.55"')
      }
      return s
    }
    case 'fur':
      return furStrokes(furPoints(st, 120, 5, { fan: 1 }), 8, d, 1.3, 0.65) + furStrokes(furPoints(st, 50, 9, { fan: 1 }).filter((p) => p.v < 0.15), 7, light(c.body, 0.45), 1.1, 0.55)
    case 'feathers': {
      let s = ''
      const rows = Math.round(L / 9)
      for (let i = rows - 1; i >= 0; i--) {
        const n = Math.max(3, Math.round(W / 6)) - (i % 2)
        for (let k = 0; k < n; k++) {
          const v = n === 1 ? 0 : (-1 + (2 * k) / (n - 1)) * 0.82
          const u = 0.04 + (i / rows) * 0.88
          const p = at(st, u, v)
          const e = at(st, Math.min(1, u + 0.05), v)
          const a = (Math.atan2(e[1] - p[1], e[0] - p[0]) * 180) / Math.PI - 90
          s += `<g transform="translate(${f(p[0])} ${f(p[1])}) rotate(${f(a - v * 14)})">` + path('M-4.6 -2 Q-5.4 8 0 13 Q5.4 8 4.6 -2 Z', (i + k) % 3 ? c.body : light(c.body, 0.18), dark(c.body, 0.62), 0.9) + line('M0 0 L0 10', dark(c.body, 0.4), 0.9, 'opacity="0.7"') + '</g>'
        }
      }
      return s
    }
    case 'cracks': {
      const lit = o.glow ? c.glow : light(c.body, 0.35)
      let a = ''
      for (let i = 0; i < 8; i++) for (const v of [-1, 1]) { const u = 0.12 + i * 0.1; const p = [at(st, u, v * 0.06), at(st, u + 0.05, v * 0.3), at(st, u + 0.01, v * 0.52), at(st, u + 0.06, v * (0.72 + 0.16 * r()))]; a += 'M' + p.map((q) => `${f(q[0])} ${f(q[1])}`).join(' L') + `M${f(p[1][0])} ${f(p[1][1])} L${f(at(st, u + 0.1, v * 0.42)[0])} ${f(at(st, u + 0.1, v * 0.42)[1])}` }
      return line(a, dark(c.body, 0.7), 3.4, 'opacity="0.8"') + line(a, lit, 1.5)
    }
    default:
      return line(`M${[0.1, 0.3, 0.5, 0.7, 0.9].map((u) => at(st, u).map(f).join(' ')).join(' L')}`, d, 2, 'opacity="0.3"')
  }
}

/** The head seen from above, looking north, with its middle at 0,0 and about 16 to each side. */
function headShape(kind: string, c: Colors, o: Opts, ph: number, eyes: number): string {
  const fill = 'url(#cbh)'
  const two = (g: string): string => g + `<g transform="scale(-1 1)">${g}</g>`
  const lit = Boolean(o.glow)
  // a pair of eyes under a brow, or a bank of them
  const look = (x: number, y: number, r: number, slit: boolean): string => {
    if (!eyes) return ''
    const one = (ex: number, ey: number, er: number): string => (lit ? emberEye(ex, ey, er * 0.75, c.eye) : eye(ex, ey, er, er * 0.92, c.eye, slit))
    if (eyes === 1) return `<ellipse cx="0" cy="${y}" rx="${f(r * 2.1)}" ry="${f(r * 1.5)}" fill="${dark(c.body, 0.45)}"/>` + one(0, y - 0.6, r * 1.5)
    let s = ''
    if (eyes % 2) s += one(0, y - r * 1.6, r * 0.8)
    for (let i = 0; i < Math.floor(eyes / 2); i++) {
      const k = i ? 0.66 : 1
      const [ex, ey] = [[x, y], [x * 1.22, y + r * 2], [x * 0.52, y - r * 1.1], [x * 0.86, y + r * 3.4]][i]
      s += two(one(-ex, ey, r * k))
    }
    return s + two(line(`M${f(-x - r * 1.5)} ${f(y - r * 0.5)} L${f(-x + r * 1.5)} ${f(y + r * 0.1 - r)}`, OUT, 3.4) + line(`M${f(-x - r * 1.5)} ${f(y - r * 0.5)} L${f(-x + r * 1.5)} ${f(y + r * 0.1 - r)}`, light(c.body, 0.12), 1.8))
  }
  switch (kind) {
    case 'beast':
      return (
        two(path('M-6 0 Q-17 -4 -21 6 Q-15 13 -7 9 Z', fill, OUT, 1.2) + path('M-9 2 Q-15 0 -18 6 Q-13 9 -9 7 Z', dark(c.accent, 0.2), 'none', 0)) +
        path(tube(S([[0, -26, 4.5], [0, -23, 7], [0, -14, 8.4], [0, -6, 12.6], [0, 3, 16], [0, 11, 14.6], [0, 18, 8]]), { jag: 1.3, seed: 4, from: 0.4 }), fill, OUT, 1.6) +
        furStrokes(furPoints(S([[0, -8, 9], [0, 4, 13], [0, 15, 10]]), 26, 6, { fan: 1 }), 5, dark(c.body, 0.5), 1.1, 0.6) +
        path('M-4 -25 Q0 -28 4 -25 Q3 -20 0 -20 Q-3 -20 -4 -25 Z', '#1a1210', OUT, 0.8) + line('M0 -19 V8', dark(c.body, 0.45), 1.3, 'opacity="0.5"') + two(path('M-6.8 -20 L-11 -21 L-7.4 -16.4 Z', c.claw, OUT, 0.6)) + look(7.6, -9, 3, false)
      )
    case 'bird':
      return (
        path(tube(S([[0, -14, 7], [0, -8, 12], [0, 2, 15], [0, 11, 15], [0, 20, 9]]), { jag: 2.4, seed: 6, from: 0.4 }), fill, OUT, 1.6) + furStrokes(furPoints(S([[0, -2, 10], [0, 8, 13], [0, 16, 9]]), 30, 8, { fan: 1 }), 6, dark(c.body, 0.45), 1.2, 0.6) +
        path('M-7.4 -10 Q-7 -20 -2.6 -26 Q0 -31 1.6 -27 Q6.6 -20 7.4 -10 Q0 -6 -7.4 -10 Z', c.claw, OUT, 1.3) + line('M-0.6 -26 Q-2.4 -18 -2 -11', light(c.claw, 0.55), 1.6, 'opacity="0.8"') + two(`<ellipse cx="-3" cy="-13" rx="0.9" ry="1.5" fill="${OUT}"/>`) + look(9, -7, 3.2, false)
      )
    case 'insect': {
      const p = 2.4 * wave(ph, 0.4)
      return (
        two(line('M-5 -8 Q-12 -22 -24 -26', OUT, 3.4) + line('M-5 -8 Q-12 -22 -24 -26', c.accent, 1.8) + path(`M-9 -7 Q${f(-19 - p)} -20 ${f(-4 - p * 0.6)} -31 Q-8 -20 -2 -10 Z`, c.claw, OUT, 1.2) + line(`M-10 -11 Q${f(-14 - p)} -19 ${f(-7 - p)} -27`, light(c.claw, 0.5), 1.3, 'opacity="0.7"')) +
        path(tube(S([[0, -13, 6], [0, -8, 13], [0, 1, 17], [0, 9, 14], [0, 15, 6]])), fill, OUT, 1.6) + line('M0 -8 V12 M-9 6 Q0 10 9 6', dark(c.body, 0.5), 1.3, 'opacity="0.6"') + `<ellipse cx="-4" cy="0" rx="5" ry="3" fill="#fff4d8" opacity="0.25"/>` +
        (eyes > 1 ? two(`<ellipse cx="-12" cy="-4" rx="4.6" ry="6.4" fill="${dark(c.eye, 0.15)}" stroke="${OUT}" stroke-width="1.1" transform="rotate(20 -12 -4)"/><ellipse cx="-13" cy="-6" rx="1.6" ry="2.4" fill="${light(c.eye, 0.7)}" opacity="0.8"/>`) + Array.from({ length: eyes - 2 }, (_, i) => `<circle cx="${f((i - (eyes - 3) / 2) * 4)}" cy="${f(-7 + Math.abs(i - (eyes - 3) / 2))}" r="1.8" fill="${c.eye}" stroke="${OUT}" stroke-width="0.7"/>`).join('') : look(0, -5, 3, false))
      )
    }
    case 'skull': {
      const b = light(c.claw, 0.05)
      return (
        path(tube(S([[0, -25, 5], [0, -21, 7.6], [0, -12, 8], [0, -5, 13], [0, 4, 15.6], [0, 13, 12], [0, 18, 5]])), b, OUT, 1.6) + `<ellipse cx="-5" cy="4" rx="6" ry="8" fill="#fff" opacity="0.35"/>` + line('M-5 -25.6 V-21 M-1.7 -27 V-22 M1.7 -27 V-22 M5 -25.6 V-21', OUT, 1.2) + two(`<ellipse cx="-2.2" cy="-17" rx="1.1" ry="2.6" fill="${OUT}"/>`) +
        two(path('M-3.4 -9 Q-10 -12 -11.6 -4 Q-8 1 -3.6 -3 Z', '#120c08', OUT, 0.9)) + line('M0 -8 L1 2 L-3 8 L0 14', dark(b, 0.45), 1.1) +
        (eyes ? two(emberEye(-7.4, -5.4, 2, c.eye)) + Array.from({ length: Math.max(0, eyes - 2) }, (_, i) => emberEye((i - (eyes - 3) / 2) * 4.6, 2, 1.3, c.eye)).join('') : '')
      )
    }
    case 'eye': {
      const g = 2 * wave(ph, 0.6)
      return `<circle cx="0" cy="0" r="17" fill="${fill}" stroke="${OUT}" stroke-width="1.6"/><ellipse cx="-5" cy="4" rx="7" ry="6" fill="#fff4d8" opacity="0.22"/><ellipse cx="0" cy="-9" rx="13" ry="7" fill="#f4ecd6" stroke="${OUT}" stroke-width="1.3"/>` + line('M-11 -9 l4 1 M11 -9 l-4 1 M-9 -12 l3 2 M9 -12 l-3 2', '#c0503a', 0.8, 'opacity="0.7"') + `<ellipse cx="${f(g)}" cy="-11" rx="6.4" ry="4.8" fill="${c.eye}" stroke="${OUT}" stroke-width="0.9"/><ellipse cx="${f(g)}" cy="-11.6" rx="2.2" ry="3.6" fill="${OUT}"/><circle cx="${f(g - 2.4)}" cy="-13.4" r="1.2" fill="#fff"/>` + path('M-14 -8 Q0 6 14 -8 Q10 0 0 1 Q-10 0 -14 -8 Z', dark(c.body, 0.15), OUT, 1.1)
    }
    case 'hooded': {
      const h = dark(c.accent, 0.35)
      return path('M-15 -14 Q-20 6 -11 15 Q0 24 11 15 Q20 6 15 -14 Q8 -21 0 -21 Q-8 -21 -15 -14 Z', h, OUT, 1.6) + line('M-6 -12 Q-10 4 -5 16 M6 -12 Q10 4 5 16', dark(h, 0.45), 1.6, 'opacity="0.7"') + line('M-10 -10 Q-13 2 -9 11', light(h, 0.35), 1.8, 'opacity="0.6"') + path('M-11.4 -16 Q0 -23 11.4 -16 Q9 -8 0 -7.6 Q-9 -8 -11.4 -16 Z', '#0a0808', OUT, 1) + (eyes ? two(emberEye(-4.4, -14, 1.8, c.eye)) : '')
    }
    default:
      return (
        path(tube(S([[0, -27, 4], [0, -23.6, 7], [0, -16, 8], [0, -8, 9.6], [0, -1, 14.6], [0, 7, 15], [0, 14, 10.6], [0, 19, 5]])), fill, OUT, 1.6) + two([0, 1, 2].map((i) => path(`M${f(-7.6 - i * 0.6)} ${-21 + i * 5} l-3.4 1.4 l3.4 2.6 Z`, c.claw, OUT, 0.6)).join('') + `<ellipse cx="-3" cy="-23" rx="1.1" ry="1.7" fill="${OUT}"/>` + line('M-3 -19 Q-4 -10 -9 -5', light(c.body, 0.5), 1.4, 'opacity="0.5"')) +
        line('M0 -20 V12', dark(c.body, 0.45), 1.4, 'opacity="0.55"') + [[-4, 3], [4, 3], [0, 9], [-7, 10], [7, 10], [0, -3]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7" fill="${light(c.body, 0.28)}" stroke="${dark(c.body, 0.5)}" stroke-width="0.6"/>`).join('') + look(9, -4, 3.3, true)
      )
  }
}

/** Horns on a head of that size: from the back of the skull, ringed. */
function hornsOf(kind: string, k: number, col: string): string {
  const C: Record<string, [Ctrl, number][]> = {
    swept: [[[[-8, 2], [-19, 3], [-24, 16], [-20, 32]], 8.4]],
    ram: [[[[-8, 2], [-26, -8], [-32, 14], [-17, 13]], 9.4]],
    single: [[[[0, -8], [0, -18], [0, -28], [0, -40]], 8]],
    crown: [[[[-6, 2], [-9, -6], [-13, -14], [-14, -24]], 6], [[[-10, 5], [-18, 0], [-23, -6], [-25, -15]], 5.6], [[[-12, 9], [-20, 10], [-27, 7], [-32, 1]], 5]],
    antlers: [[[[-7, 2], [-20, -2], [-26, -20], [-23, -36]], 6], [[[-17, -4], [-26, -4], [-33, -10], [-37, -17]], 4.4], [[[-23, -16], [-18, -20], [-14, -26], [-13, -33]], 4]]
  }
  const one = (C[kind] ?? []).map(([c, w]) => {
    const p = c.map(([x, y]) => [x * k, y * k] as Pt) as Ctrl
    const pts = sample(p, 20)
    const rings = [3, 5, 7, 9, 11].map((i) => { const [a, b] = [pts[i], pts[i + 1]]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const q = w * k * 0.4 * (1 - i / 22); return `M${f(a[0] - ((b[1] - a[1]) / l) * q)} ${f(a[1] + ((b[0] - a[0]) / l) * q)} L${f(a[0] + ((b[1] - a[1]) / l) * q)} ${f(a[1] - ((b[0] - a[0]) / l) * q)}` }).join('')
    return path(taper(p, w * k, 1.2), col, OUT, 1.3) + (kind === 'antlers' ? '' : line(rings, dark(col, 0.5), 1.1, 'opacity="0.6"'))
  }).join('')
  return kind === 'single' ? one : one + `<g transform="scale(-1 1)">${one}</g>`
}

export function drawCustom(c: Colors, o: Opts, phase: number): Drawn {
  const body = String(o.body ?? 'round')
  const headKind = String(o.head ?? 'reptile')
  const legs = Math.round(Number(o.legs ?? 4))
  const P = plan(body, phase)
  const pat = String(o.pattern ?? 'plain')
  const soften = pat === 'fur' ? { jag: 2.6, seed: 5 } : pat === 'feathers' ? { jag: 1.8, seed: 5 } : {}
  const whole = tube(P.st, { ...soften, per: 5 })
  const front = P.more ? tube(P.more, soften) : ''
  const defs = vol('cbb', c.body, 100 - P.half, 100 + P.half) + radial('cbl', c.body, { lift: 0.24, drop: 0.45 }) + radial('cbh', c.body, { cx: '40%', cy: '30%', lift: 0.34, drop: 0.42 }) + wingGrad('cbw', c.wing) + glow('cbg', c.glow) + soft('cbs')
  const s: string[] = []
  const u: string[] = []
  if (o.glow) u.push(`<circle cx="100" cy="102" r="${f(88 + 4 * wave(phase))}" fill="url(#cbg)" opacity="${f(0.55 + 0.15 * wave(phase, 0.2))}"/>`)
  const fur = pat === 'fur' ? dark(c.body, 0.5) : undefined
  // ---------------- tail
  const tail = String(o.tail ?? 'none')
  if (tail !== 'none' && body !== 'serpent') {
    const sway = 7 * wave(phase, 0.25)
    const [rx, ry, rw] = P.tail
    const end = Math.min(192, ry + 50)
    const dy = (end - ry) / 4
    if (tail === 'tentacle') {
      for (const k of [-1, 1, 0]) {
        const t: Ctrl = [[rx + k * 5, ry], [rx + k * 18, ry + dy * 1.6], [rx + k * 20 + sway, ry + dy * 3], [rx + k * 34 - sway, end]]
        s.push(path(taper(t, 12, 2.4), 'url(#cbl)', OUT, 1.3) + sample(t, 9).slice(3, 9).map((q, i) => `<circle cx="${f(q[0])}" cy="${f(q[1])}" r="${f(2 - i * 0.22)}" fill="${c.accent}" stroke="${dark(c.body, 0.5)}" stroke-width="0.6"/>`).join(''))
      }
    } else if (tail === 'fan') {
      for (const i of [-3, 3, -2, 2, -1, 1, 0]) { const a = i * 0.24; const q: Pt = [rx + Math.sin(a) * 50 + sway * 0.4, ry - 4 + Math.cos(a) * 46]; s.push(path(`M${f(rx)} ${f(ry - 6)} Q${f((rx + q[0]) / 2 - 8)} ${f(q[1] - 14)} ${f(q[0])} ${f(q[1])} Q${f((rx + q[0]) / 2 + 9)} ${f(q[1] - 12)} ${f(rx)} ${f(ry - 6)} Z`, i % 2 ? c.accent : light(c.accent, 0.2), OUT, 1.1) + line(`M${f(rx)} ${f(ry)} L${f(q[0] * 0.92 + rx * 0.08)} ${f(q[1] * 0.92 + ry * 0.08)}`, dark(c.accent, 0.45), 1.1, 'opacity="0.7"')) }
    } else {
      const st = S([[rx, ry - 8, rw * 0.9], [rx + sway * 0.1, ry + dy * 0.6, rw * 0.62], [rx + 4 + sway * 0.5, ry + dy * 1.7, rw * 0.42], [rx + 12 + sway, ry + dy * 2.9, rw * 0.28], [rx + 14 + sway * 1.3, end, tail === 'club' ? 5 : 2]])
      s.push(path(tube(st, soften), 'url(#cbb)', OUT, 1.5))
      if (pat === 'scales' || pat === 'plates') s.push(scaleRows(st, c.body, { rows: 9, n: 3, w: 1.1, from: 0.2 }))
      if (pat === 'fur') s.push(furStrokes(furPoints(st, 26, 7, { from: 0.2 }), 6, dark(c.body, 0.5), 1.1, 0.6))
      const tip = at(st, 1)
      if (tail === 'spiked') s.push(backPlates(st, c.accent, { from: 0.25, n: 7, size: 1.5, wide: 0.55 }) + [-1, 1].map((k) => [0.86, 0.96].map((q) => { const p = at(st, q); return path(taper([p, [p[0] + k * 6, p[1] + 2], [p[0] + k * 11, p[1] + 5], [p[0] + k * 15, p[1] + 10]], 5, 0.8), c.accent, OUT, 0.9) }).join('')).join(''))
      if (tail === 'stinger') s.push(`<ellipse cx="${f(tip[0])}" cy="${f(tip[1] - 6)}" rx="6.4" ry="7.6" fill="url(#cbl)" stroke="${OUT}" stroke-width="1.3"/>` + path(`M${f(tip[0] - 4)} ${f(tip[1] - 1)} Q${f(tip[0] - 1)} ${f(tip[1] + 11)} ${f(tip[0] + 12)} ${f(tip[1] + 5)} Q${f(tip[0] + 5)} ${f(tip[1] + 4)} ${f(tip[0] + 4)} ${f(tip[1] - 3)} Z`, c.claw, OUT, 1.1))
      if (tail === 'club') s.push([20, 90, 160, 230, 300].map((a) => `<path d="M-3.4 -7 L0 -15 L3.4 -7 Z" transform="translate(${f(tip[0])} ${f(tip[1] - 6)}) rotate(${a})" fill="${c.claw}" stroke="${OUT}" stroke-width="0.9"/>`).join('') + `<circle cx="${f(tip[0])}" cy="${f(tip[1] - 6)}" r="9.4" fill="${c.accent}" stroke="${OUT}" stroke-width="1.4"/><ellipse cx="${f(tip[0] - 3)}" cy="${f(tip[1] - 9)}" rx="4" ry="2.8" fill="#fff4d8" opacity="0.4"/>`)
    }
  }
  // ---------------- legs: four walk under the body, more of them (or an insect's) are jointed; an upright body stands on them, out of sight
  if (legs > 0 && body !== 'upright') {
    const pairs = Math.max(1, Math.round(legs / 2))
    if (P.legs && legs <= 4) {
      const [fore, hind] = P.legs
      s.push(walking(pairs > 1 ? fore : null, hind, { fill: 'url(#cbl)', skin: c.body, claw: c.claw, nail: 8.5, fur }, phase))
    } else if (body === 'insect' || legs >= 6) {
      const on = P.more ?? P.st
      const [u0, u1] = body === 'insect' ? [0.28, 0.82] : [0.2, 0.78]
      for (let i = pairs - 1; i >= 0; i--) {
        const t = pairs === 1 ? 0.5 : i / (pairs - 1)
        const root = at(on, u0 + (u1 - u0) * t)
        const spread = -0.75 + 1.5 * t
        for (const side of [-1, 1]) {
          const w = 3 * wave(phase, i * 0.3 + (side > 0 ? 0.5 : 0))
          const wide = Math.abs(at(on, u0 + (u1 - u0) * t, 1)[0] - root[0])
          const hip: Pt = [root[0] + side * wide * 0.7, root[1]]
          const knee: Pt = [hip[0] + side * 27, hip[1] + spread * 26 - 7 + w * 0.5]
          const foot: Pt = [hip[0] + side * (47 - Math.abs(spread) * 7), hip[1] + spread * 60 - 6 + w]
          s.push(path(taper([knee, [knee[0] + side * 5, knee[1] + (foot[1] - knee[1]) * 0.2], [foot[0], foot[1] - (foot[1] - knee[1]) * 0.4], foot], 6.6, 1.4), dark(c.body, 0.22), OUT, 1.2) + path(taper([hip, [hip[0] + side * 9, hip[1] + spread * 6 - 5], [knee[0] - side * 6, knee[1] - 2], knee], 11, 7), 'url(#cbl)', OUT, 1.3) + `<circle cx="${f(knee[0])}" cy="${f(knee[1])}" r="3.6" fill="${light(c.body, 0.1)}" stroke="${OUT}" stroke-width="1"/>`)
        }
      }
    } else {
      // a serpent or a blob on a few stubby feet
      for (let i = pairs - 1; i >= 0; i--) for (const v of [-1, 1]) {
        const q = at(P.st, 0.22 + (pairs === 1 ? 0.2 : (i / (pairs - 1)) * 0.5), v * 0.96)
        const g = foot([v < 0 ? q[0] : 200 - q[0], q[1] - 2 + 2 * wave(phase, i * 0.3 + (v > 0 ? 0.5 : 0))], 8.5, { fill: 'url(#cbl)', skin: c.body, claw: c.claw, nail: 7, fur }, 24)
        s.push(v < 0 ? g : `<g transform="translate(200 0) scale(-1 1)">${g}</g>`)
      }
    }
  }
  // ---------------- wings
  const wings = String(o.wings ?? 'none')
  const sh = P.wing
  let wing = ''
  if (wings === 'bat') {
    const fl = 4 * wave(phase, 0.1)
    const wr: Pt = [41, sh[1] - 40 + fl * 0.5]
    const tips: Pt[] = [[5, sh[1] - 22 + fl], [6, sh[1] + 10 + fl], [20, sh[1] + 38 + fl * 0.6], [50, sh[1] + 50]]
    const root: Pt = [sh[0] + 4, sh[1] + 30]
    wing = batWing({ shoulder: sh, wrist: wr, tips, root, membrane: c.wing, bone: dark(c.body, 0.15), claw: c.claw, id: 'cbw' })
    tips.forEach((t, i) => { const n = tips[i + 1] ?? root; const m: Pt = [(t[0] + n[0]) * 0.37 + wr[0] * 0.26, (t[1] + n[1]) * 0.37 + wr[1] * 0.26]; wing += line(`M${f(wr[0])} ${f(wr[1])} L${f(m[0])} ${f(m[1])}`, dark(c.wing, 0.5), 4.4, 'opacity="0.3"') + line(`M${f(wr[0])} ${f(wr[1])} L${f(t[0])} ${f(t[1])}`, OUT, 3.6) + line(`M${f(wr[0])} ${f(wr[1])} L${f(t[0])} ${f(t[1])}`, light(c.body, 0.05), 2) })
    wing += path(taper([sh, [sh[0] - 12, sh[1] - 14], [wr[0] + 12, wr[1] + 12], wr], 12, 5.4), 'url(#cbl)', OUT, 1.3)
  } else if (wings === 'feathered') wing = featherWing({ sh, ang: Math.PI + 0.5 + 0.05 * wave(phase), len: 60, fill: c.wing, shade: dark(c.wing, 0.16), edge: light(c.wing, 0.2), n: 12 })
  else if (wings === 'insect') {
    const fl = 0.07 * wave(phase * 2)
    for (const [a, len, w] of [[Math.PI - 0.62 - fl, 66, 15], [Math.PI + 0.3 + fl, 84, 17]] as Trio[]) {
      let g = path(`M0 -2 C20 ${-w} ${len * 0.7} ${-w * 1.15} ${len} -2 C${len * 0.92} ${w * 0.8} ${len * 0.4} ${w * 0.9} 0 3 Z`, light(c.wing, 0.35), dark(c.wing, 0.45), 1.3, 'fill-opacity="0.62"') + line(`M2 0 Q${len * 0.5} ${-w * 0.5} ${len * 0.94} -2 M8 1 Q${len * 0.45} ${w * 0.2} ${len * 0.82} ${w * 0.34} M6 2 Q${len * 0.3} ${w * 0.6} ${len * 0.6} ${w * 0.6}`, dark(c.wing, 0.4), 1, 'opacity="0.7"')
      for (let i = 1; i < 7; i++) g += line(`M${f(len * i * 0.13)} ${f(-w * 0.62)} L${f(len * (i * 0.13 + 0.03))} ${f(w * 0.5)}`, dark(c.wing, 0.4), 0.7, 'opacity="0.45"')
      wing += `<g transform="translate(${sh[0]} ${sh[1]}) rotate(${f((a * 180) / Math.PI)}) scale(1 -1)">${g}</g>`
    }
  }
  if (wing && wings !== 'insect') s.push(both(wing))
  // ---------------- tentacles round a round body or a blob (the others have them at the face, below)
  const tent = Math.round(Number(o.tentacles ?? 0))
  const faceTentacles = tent > 0 && ['upright', 'long', 'serpent', 'insect'].includes(body)
  const arm = (t: Ctrl, w0: number): string => path(taper(t, w0, 2.4), 'url(#cbl)', OUT, 1.4) + sample(t, 12).slice(5, 12).map((q, i) => `<circle cx="${f(q[0])}" cy="${f(q[1])}" r="${f(w0 * 0.19 - i * 0.2)}" fill="${light(c.accent, 0.15)}" stroke="${dark(c.body, 0.5)}" stroke-width="0.6"/>`).join('')
  if (tent > 0 && !faceTentacles) {
    for (let i = 0; i < tent; i++) {
      const a = Math.PI / 2 + ((i + 0.5) / tent - 0.5) * TAU * 0.82
      const w = 0.35 * wave(phase, i * 0.23)
      const bend = i % 2 ? 0.34 : -0.34
      const q = (r: number, d: number): Pt => [100 + Math.cos(a + d) * r, 104 + Math.sin(a + d) * r * 0.96]
      s.push(arm([q(28, 0), q(56, bend * 0.6 + w * 0.4), q(74, -bend * 0.7 - w * 0.5), q(88, bend * 0.9 + w)], 15))
    }
  }
  // ---------------- arms: they reach ahead from the shoulders
  const arms = String(o.arms ?? 'none')
  if (arms !== 'none') {
    const [ax, ay] = P.arm
    const reach = 3 * wave(phase, 0.3)
    const out = body === 'upright' ? 9 : 12
    const hand: Pt = [ax - out + 4, ay - 37 - reach]
    const limbOf = (h: Pt): string => path(taper([[ax + 4, ay], [ax - out - 4, ay - 2], [h[0] - 5, h[1] + 20], [h[0], h[1] + 3]], body === 'upright' ? 23 : 19, 12), 'url(#cbl)', OUT, 1.5) + (fur ? furStrokes(furPoints(S([[ax - 4, ay - 4, 8], [ax - out, ay - 14, 7], [h[0], h[1] + 8, 5]]), 18, 4), 6, fur, 1.1, 0.6) : line(`M${f(ax - 3)} ${f(ay - 8)} Q${f(ax - out - 4)} ${f(ay - 10)} ${f(h[0] - 3)} ${f(h[1] + 14)}`, light(c.body, 0.5), 2, 'opacity="0.35"'))
    const look: LegLook = { fill: 'url(#cbl)', skin: c.body, claw: c.claw, nail: 10, fur }
    const open = limbOf(hand) + foot(hand, 8.4, look, 4)
    if (arms === 'claws') s.push(both(open))
    else {
      const h: Pt = [200 - hand[0], hand[1]]
      const thing = arms === 'weapon' ? held('sword', h, { metal: '#c4c8ce', wood: '#4a3222', trim: c.accent }, 6, 0.9) : `<g transform="translate(${f(h[0])} ${f(h[1])}) rotate(5)">` + line('M0 46 V-40', OUT, 7) + line('M0 46 V-40', '#5a3a1e', 4.4) + line('M-1 44 V-38', '#9a724a', 1.2) + `<circle cx="0" cy="-46" r="${f(13 + wave(phase))}" fill="url(#cbg)"/><circle cx="0" cy="-46" r="7" fill="${c.glow}" stroke="${OUT}" stroke-width="1.2"/><circle cx="-2" cy="-48" r="2.2" fill="#fff" opacity="0.8"/>` + line('M-5 -38 Q-11 -46 -6 -53 M5 -38 Q11 -46 6 -53', '#5a3a1e', 2.6) + '</g>'
      s.push(open + `<g transform="translate(200 0) scale(-1 1)">${limbOf(hand)}</g>` + thing + `<g transform="translate(${f(h[0])} ${f(h[1])})">${closedFist(light(c.body, 0.08), 8)}</g>`)
    }
  }
  // ---------------- the body, what is on its skin, and the light over it
  const skin = (st: Station[], d: string, id: string, seed: number): string =>
    path(d, 'url(#cbb)', OUT, 1.8) + `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${skinMarks(pat, st, c, o, 'url(#cbb)', seed)}</g>`
  s.push(skin(P.st, whole, 'cbc', 3))
  if (body === 'insect' && pat === 'plain') s.push([0.24, 0.4, 0.56, 0.72, 0.86].map((q) => { const [a, m, b] = [at(P.st, q, -0.97), at(P.st, q + 0.09), at(P.st, q, 0.97)]; return line(`M${f(a[0])} ${f(a[1])} Q${f(m[0])} ${f(m[1] + 4)} ${f(b[0])} ${f(b[1])}`, dark(c.body, 0.6), 1.8, 'opacity="0.75"') }).join(''))
  if (P.more) s.push(skin(P.more, front, 'cbe', 5))
  const [lx, ly] = at(P.more ?? P.st, 0.32, body === 'serpent' ? 0 : 0.42)
  s.push(blot('cbs', 'l', body === 'serpent' ? lx : 200 - lx, ly, P.half * 0.42, P.half * 0.5))
  if (body === 'round' || body === 'long') s.push(both(line(`M${f(100 - P.half * 0.7)} 78 Q${f(100 - P.half * 0.3)} 88 ${f(100 - P.half * 0.42)} 102 M${f(100 - P.half * 0.62)} 126 Q${f(100 - P.half * 0.32)} 132 ${f(100 - P.half * 0.42)} 144`, dark(c.body, 0.6), 2, 'opacity="0.4"')))
  if (body === 'upright') s.push(line('M100 100 V132', dark(c.body, 0.6), 2.4, 'opacity="0.4"') + both(line('M94 112 Q80 108 72 118', dark(c.body, 0.6), 2, 'opacity="0.4"')))
  if (o.spikes) s.push(backPlates(P.st, c.accent, { from: body === 'upright' ? 0.5 : 0.16, to: 0.94, n: body === 'upright' ? 4 : body === 'serpent' ? 15 : 9, size: 1.7, wide: 0.5 }))
  if (wing && wings === 'insect') s.push(both(wing))
  // ---------------- the head
  if (headKind !== 'none') {
    const [hx, hy] = P.head
    const k = P.headR / 16
    if (faceTentacles) {
      for (const i of Array.from({ length: tent }, (_, n) => n).sort((a, b) => Math.abs(b - (tent - 1) / 2) - Math.abs(a - (tent - 1) / 2))) {
        const q = i - (tent - 1) / 2
        const w = 5 * wave(phase, i * 0.27)
        s.push(arm([[hx + q * 4, hy - 6], [hx + q * 9 + w, hy - 18 * k], [hx + q * 10 - w, hy - 28 * k], [hx + q * 13 + w, hy - 42 * k + Math.abs(q) * 5]], 9))
      }
    }
    if (body === 'upright' || body === 'round' || body === 'blob') s.push(`<ellipse cx="${hx + 2}" cy="${f(hy + 8 * k)}" rx="${f(17 * k)}" ry="${f(15 * k)}" fill="#0b0806" opacity="0.32"/>`)
    const eyes = Math.max(0, Math.min(8, Math.round(Number(o.eyes ?? 2))))
    s.push(`<g transform="translate(${hx} ${hy}) rotate(${f(3 * wave(phase, 0.2))})">${hornsOf(String(o.horns ?? 'none') === 'single' ? 'none' : String(o.horns ?? 'none'), k, c.accent)}<g transform="scale(${k.toFixed(3)})">${headShape(headKind, c, o, phase, eyes)}</g>${o.horns === 'single' ? hornsOf('single', k, c.accent) : ''}</g>`)
  }
  return { defs, body: s.join(''), under: u.join('') }
}

export const BUILDER_OPTIONS = {
  body: { values: BUILDER_BODIES, default: 'round', help: 'Body shape: round, long (dragon-like), serpent, upright (person-like), insect, blob' },
  head: { values: BUILDER_HEADS, default: 'reptile', help: 'Head' },
  legs: { min: 0, max: 8, default: 4, help: 'Number of legs (0 to 8; 6+ are drawn insect-style)' },
  arms: { values: BUILDER_ARMS, default: 'none', help: 'Arms: claws, or one holding a weapon or a staff' },
  wings: { values: BUILDER_WINGS, default: 'none', help: 'Wings' },
  tail: { values: BUILDER_TAILS, default: 'none', help: 'Tail' },
  horns: { values: BUILDER_HORNS, default: 'none', help: 'Horns' },
  eyes: { min: 0, max: 8, default: 2, help: 'Number of eyes on the head' },
  tentacles: { min: 0, max: 10, default: 0, help: 'Tentacles (round bodies and blobs: around the body; others: from the face)' },
  spikes: { default: false, help: 'A ridge of spikes down the back' },
  pattern: { values: BUILDER_PATTERNS, default: 'plain', help: 'Skin pattern' },
  glow: { default: false, help: 'A glow round it (and glowing eyes)' }
}

