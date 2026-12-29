/**
 * Plants that walk, seen from above: blights of twigs, needles or vines, a shambling mound, fungi (a cluster of caps,
 * a mushroom person), snapping flytraps. All original.
 */

import { grow } from './volume'
import { OUT, TAU, both, dark, f, light, line, path, radial, shaggy, taper, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { rng, smooth } from './furKit'
import { bruteArms, fist } from './brute'

const twig = (p: [Pt, Pt, Pt, Pt], a: number, b: number, fill: string): string => path(taper(p, a, b), fill, OUT, 1.1)
const leaf = (x: number, y: number, a: number, r: number, col: string): string => `<path d="M0 0 Q${f(r * 0.5)} ${f(-r * 0.55)} ${f(r * 1.7)} 0 Q${f(r * 0.5)} ${f(r * 0.55)} 0 0 Z M0 0 L${f(r * 1.3)} 0" transform="translate(${f(x)} ${f(y)}) rotate(${f(a)})" fill="${col}" stroke="${OUT}" stroke-width="0.8" stroke-linejoin="round"/>`
const spark = (x: number, y: number, r: number, col: string): string => `<circle cx="${x}" cy="${y}" r="${f(r * 2.4)}" fill="${col}" opacity="0.3"/><circle cx="${x}" cy="${y}" r="${r}" fill="${col}" stroke="${OUT}" stroke-width="0.7"/>`

/** A blight: a bundle of living sticks with a knot for a head. */
function blight(c: Colors, o: Opts, ph: number): Drawn {
  const sw = 3 * wave(ph)
  const g = 'url(#pmb)'
  const r = rng(6)
  const claw = (x: number, y: number): string => [-0.8, -0.25, 0.3, 0.8].map((a, i) => twig([[x, y], [x + a * 9, y - 7], [x + a * 13, y - 13], [x + a * 12, y - 21 - (i % 2) * 5]], 4, 0.9, c.wood)).join('')
  const arm = twig([[80, 98], [56, 98], [42, 84], [50, 56 + sw]], 13, 7, g) + twig([[58, 92], [48, 96], [38, 96], [28, 90 + sw]], 5, 1, c.wood) + twig([[46, 78], [40, 74], [36, 68], [36, 60 + sw]], 4, 1, c.wood) + claw(50, 56 + sw)
  let roots = ''
  for (const [x, y] of [[70, 156], [86, 166], [102, 160], [116, 167], [131, 154]] as Pt[]) roots += twig([[100 + (x - 100) * 0.3, 116], [100 + (x - 100) * 0.7, 132], [x, 144], [x + sw * 0.5, y]], 10, 1.4, c.wood)
  let torso = path('M76 92 Q82 80 100 78 Q118 80 124 92 Q124 112 112 126 Q100 132 88 126 Q76 112 76 92 Z', g, OUT, 1.5)
  for (let i = 0; i < 7; i++) torso += twig([[82 + i * 6, 84], [78 + i * 7, 98], [84 + i * 5.4, 112], [90 + i * 3.6, 128]], 5, 2.4, i % 2 ? c.wood : light(c.wood, 0.12))
  let dress = ''
  const kind = String(o.foliage ?? 'twig')
  if (kind === 'needle') {
    for (let i = 0; i < 90; i++) {
      const a = r() * Math.PI
      const d = 14 + r() * 24
      const x = 100 + Math.cos(a) * d
      const y = 100 + Math.sin(a) * d * 0.9
      dress += `M${f(x)} ${f(y)} l${f(Math.cos(a) * 13)} ${f(Math.sin(a) * 13)}`
    }
    dress = line(dress, OUT, 3.4) + line(dress, c.leaf, 2)
  } else if (kind === 'vine') {
    const v = (d: string): string => line(d, OUT, 6) + line(d, c.leaf, 4)
    dress = v('M72 90 Q100 108 130 92') + v('M78 118 Q100 100 126 116') + v('M90 78 Q80 110 104 134')
    for (let i = 0; i < 18; i++) {
      const a = r() * TAU
      const d = 14 + r() * 26
      dress += leaf(100 + Math.cos(a) * d, 104 + Math.sin(a) * d * 0.9, (a * 180) / Math.PI, 6.5, i % 2 ? c.leaf : dark(c.leaf, 0.2))
    }
  } else for (let i = 0; i < 9; i++) dress += leaf(78 + r() * 44, 92 + r() * 38, 20 + r() * 140, 4.6, i % 2 ? c.leaf : dark(c.leaf, 0.25))
  const horns = both(twig([[92, 74], [82, 66], [78, 58], [70, 50 + sw * 0.4]], 5, 1, c.wood) + twig([[84, 66], [80, 60], [82, 54], [80, 46]], 3.4, 0.8, c.wood))
  const head = horns + path('M84 78 Q82 62 92 56 L97 47 L101 56 L107 50 L109 58 Q118 64 116 78 Q108 90 100 90 Q90 90 84 78 Z', 'url(#pmh)', OUT, 1.4) + line('M90 74 Q94 84 92 88 M100 66 L100 88 M110 74 Q107 84 109 87', dark(c.wood, 0.5), 1.3, 'opacity="0.6"') + path('M92 60 Q100 54 109 60 L105 63 L101 60 L97 63 Z', '#1a0f0a', OUT, 0.7) + spark(92.5, 68, 2.5, c.eye) + spark(107.5, 68, 2.5, c.eye)
  return { defs: radial('pmb', c.wood, { lift: 0.25 }) + radial('pmh', light(c.wood, 0.1), { lift: 0.25 }), body: roots + both(arm) + torso + dress + head, shadow: roots + both(arm) + torso + head }
}

/** A shambling mound: a heap of rotting leaves and vines with two great arms. */
function mound(c: Colors, ph: number): Drawn {
  const r = rng(21)
  const sw = 3 * wave(ph)
  const vine = (d: string, w = 7): string => line(d, OUT, w + 2.4) + line(d, dark(c.leaf, 0.15), w) + line(d, light(c.leaf, 0.3), w * 0.25, 'opacity="0.6"')
  const arm = path(taper([[70, 96], [38, 100], [26, 74], [42, 46 + sw]], 34, 24), 'url(#pmb)', OUT, 1.6) + vine(`M60 84 Q38 82 34 60`) + [0, 1, 2, 3].map((i) => twig([[34 + i * 5, 48 + sw], [28 + i * 7, 38 + sw], [27 + i * 9, 30 + sw], [33 + i * 7, 20 + sw + (i % 2) * 5]], 9, 2.4, i % 2 ? c.leaf : dark(c.leaf, 0.2))).join('') + Array.from({ length: 12 }, (_, i) => leaf(34 + r() * 28, 56 + r() * 40, 40 + r() * 120, 6.4, i % 2 ? c.leaf : dark(c.leaf, 0.22))).join('')
  const trail = [70, 86, 104, 122, 134].map((x, i) => twig([[x, 134], [x - 4, 150], [x + 6 + sw, 160], [x + (i % 2 ? 5 : -5), 180]], 9, 1.6, dark(c.leaf, 0.3))).join('')
  const heap = path(shaggy(100, 108, 47, 43, 17, 0.12, 3), 'url(#pmb)', OUT, 1.7)
  let cover = ''
  for (let ring = 3; ring >= 0; ring--)
    for (let i = 0; i < 9 + ring * 4; i++) {
      const a = (i / (9 + ring * 4)) * TAU + ring * 0.4
      const d = 8 + ring * 11
      cover += leaf(100 + Math.cos(a) * d, 109 + Math.sin(a) * d * 0.92, (a * 180) / Math.PI + (r() - 0.5) * 40, 8, [c.leaf, dark(c.leaf, 0.2), light(c.leaf, 0.14), c.wood][Math.floor(r() * 3.35)])
    }
  const face = path('M78 76 Q82 56 100 52 Q118 56 122 76 Q112 88 100 88 Q88 88 78 76 Z', '#17130c', OUT, 1.3) + spark(91, 66, 3.4, c.eye) + spark(109, 66, 3.4, c.eye) + [82, 90, 98, 106, 115].map((x, i) => twig([[x, 88], [x - 2, 78], [x + 2, 70], [x + (i - 2) * 1.4, 60 + sw * 0.5]], 5, 1.4, dark(c.leaf, 0.1))).join('')
  return { defs: radial('pmb', dark(c.leaf, 0.12), { lift: 0.2 }), body: trail + both(arm) + heap + vine('M62 112 Q100 146 140 108') + cover + vine('M70 128 Q98 104 132 130', 5) + face, shadow: trail + both(arm) + heap }
}

/** One mushroom cap from above. */
function cap(x: number, y: number, rx: number, c: Colors, seed: number, ry = rx): string {
  const r = rng(seed)
  let s = `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="url(#pmc)" stroke="${OUT}" stroke-width="1.5"/><ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx * 0.9)}" ry="${f(ry * 0.9)}" fill="none" stroke="${light(c.cap, 0.4)}" stroke-width="1.2" opacity="0.5"/>`
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU
    const d = Math.sqrt(r()) * 0.74
    const q = rx * (0.06 + r() * 0.09)
    s += `<ellipse cx="${f(x + Math.cos(a) * rx * d)}" cy="${f(y + Math.sin(a) * ry * d)}" rx="${f(q * 1.15)}" ry="${f(q)}" fill="${c.spot}" stroke="${dark(c.cap, 0.4)}" stroke-width="0.7"/>`
  }
  return s + `<ellipse cx="${f(x - rx * 0.32)}" cy="${f(y - ry * 0.4)}" rx="${f(rx * 0.32)}" ry="${f(ry * 0.18)}" fill="#fff" opacity="0.28" transform="rotate(-30 ${f(x - rx * 0.32)} ${f(y - ry * 0.4)})"/>`
}
const capDef = (c: Colors): string => `<radialGradient id="pmc" cx="38%" cy="32%" r="72%"><stop offset="0" stop-color="${light(c.cap, 0.38)}"/><stop offset="0.55" stop-color="${c.cap}"/><stop offset="1" stop-color="${dark(c.cap, 0.5)}"/></radialGradient>`

/** Fungus: a clump of caps on a rotting log's worth of roots, with four slow tendrils. */
function fungus(c: Colors, ph: number): Drawn {
  const w = 7 * wave(ph)
  const t = (p: [Pt, Pt, Pt, Pt]): string => path(taper(p, 12, 4), light(c.cap, 0.1), OUT, 1.2) + `<circle cx="${f(p[3][0])}" cy="${f(p[3][1])}" r="5" fill="${c.spot}" stroke="${OUT}" stroke-width="1"/>`
  const tend = t([[74, 84], [52, 64], [58 + w, 40], [38 + w, 22]]) + t([[124, 82], [146, 66], [140 - w, 44], [162 - w, 26]]) + t([[66, 116], [40, 120], [32, 138 + w], [14, 128 + w]]) + t([[134, 116], [160, 120], [168, 138 - w], [186, 126 - w]])
  const soil = path(shaggy(100, 116, 45, 38, 15, 0.14, 5), '#4a3a2a', OUT, 1.5)
  const caps = cap(70, 128, 17, c, 3) + cap(130, 128, 18, c, 4) + cap(100, 142, 17, c, 5) + cap(72, 94, 21, c, 6) + cap(130, 96, 20, c, 7) + cap(101, 106 + wave(ph) * 0.6, 30, c, 8)
  return { defs: capDef(c), body: tend + soil + caps, shadow: tend + soil + `<circle cx="101" cy="106" r="30"/>` + '<circle cx="72" cy="94" r="21"/><circle cx="130" cy="96" r="20"/>' }
}

/** A mushroom person on its feet: a broad cap over sloping shoulders, thick arms, small eyes shining under the rim. */
function myconid(c: Colors, ph: number): Drawn {
  const flesh = light(c.spot, 0.06)
  const shade = dark(c.spot, 0.45)
  const r = rng(12)
  const sway = 1.6 * wave(ph)
  const mitt = `<g transform="rotate(8)">${fist('url(#pms)', flesh, 11.6, { n: 3 })}</g>`
  const arms = bruteArms({ fill: 'url(#pms)', skin: flesh, claw: flesh, sh: [62, 100], elbow: [40, 86], hand: [50, 56], w: [27, 21, 16], end: mitt, over: true, ahead: 7, on: (e) => line(`M${f(e[0] - 7)} ${f(e[1] - 8)} q8 4 15 1 M${f(e[0] - 6)} ${f(e[1] - 3)} q8 4 15 1`, shade, 1.2, 'opacity="0.5"') }, ph)
  // the ragged veil that hangs from the shoulders, then the stalk's shoulders themselves
  const veil = (rx: number, ry: number, n: number, y: number, col: string): string => path(smooth(Array.from({ length: n * 2 }, (_, i): Pt => { const a = (i / (n * 2)) * TAU; const k = i % 2 ? 1.05 : 0.95; return [100 + sway * 0.6 + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k] })), col, OUT, 1.4) + line(Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * TAU; return `M${f(100 + Math.cos(a) * rx * 0.6)} ${f(y + Math.sin(a) * ry * 0.6)} L${f(100 + sway * 0.6 + Math.cos(a) * rx * 0.94)} ${f(y + Math.sin(a) * ry * 0.94)}` }).join(''), shade, 1.2, 'opacity="0.55"')
  const body = veil(50, 40, 15, 116, dark(c.spot, 0.24)) + veil(43, 31, 13, 110, dark(c.spot, 0.08))
  const small = (x: number, y: number, q: number, k: number): string => `<ellipse cx="${x + 2}" cy="${y + 3}" rx="${q}" ry="${q * 0.9}" fill="#0b0806" opacity="0.3"/>` + cap(x, y, q, c, k, q * 0.92)
  const buds = small(58, 116, 8, 3) + small(67, 126, 5.6, 5) + small(143, 112, 6.4, 8) + small(136, 124, 8.6, 4) + small(52, 105, 4.6, 9)
  // under the front of the rim: gills, then the brow and two small lights
  const face = path('M78 78 Q78 53 100 49 Q122 53 122 78 Z', 'url(#pms)', OUT, 1.4) + both(spark(90, 58, 2.9, c.eye)) + line('M84.6 55 Q89 51.6 95 53.6 M105 53.6 Q111 51.6 115.4 55', shade, 1.6)
  const rim = (k: number, y: number): string => smooth(Array.from({ length: 18 }, (_, i): Pt => { const a = (i / 18) * TAU; const q = k * (1 + 0.035 * Math.sin(i * 2.6) + 0.025 * Math.sin(i * 1.3 + 1)); return [100 + Math.cos(a) * 40 * q, y + Math.sin(a) * 34 * q] }))
  let top = `<ellipse cx="102" cy="108" rx="40" ry="32" fill="#0b0806" opacity="0.36"/>` + path(rim(1.03, 98), dark(c.spot, 0.35), OUT, 1.6) + line(Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * TAU; return `M${f(100 + Math.cos(a) * 34)} ${f(98 + Math.sin(a) * 28)} L${f(100 + Math.cos(a) * 40)} ${f(98 + Math.sin(a) * 34)}` }).join(''), dark(c.spot, 0.65), 1.2) + path(rim(0.97, 101), 'url(#pmc)', OUT, 1.6)
  // streaks running down from the crown, and warts that shrink towards the rim
  top += line(Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * TAU + r() * 0.1; const [p, q] = [0.3 + r() * 0.2, 0.8 + r() * 0.12]; return `M${f(98 + Math.cos(a) * 38 * p)} ${f(98 + Math.sin(a) * 32 * p)} L${f(100 + Math.cos(a) * 38 * q)} ${f(101 + Math.sin(a) * 32 * q)}` }).join(''), dark(c.cap, 0.4), 1.3, 'opacity="0.45"')
  for (let i = 0; i < 17; i++) { const a = i * 2.4 + 0.4; const d = 0.9 * Math.sqrt((i + 0.4) / 17); const q = (1 - d * 0.62) * (4.6 + r() * 2.6); const [x, y] = [99 + Math.cos(a) * 37 * d, 99.4 + Math.sin(a) * 31 * d]; top += `<ellipse cx="${f(x + 0.8)}" cy="${f(y + 1.4)}" rx="${f(q * 1.1)}" ry="${f(q * 0.9)}" fill="${dark(c.cap, 0.6)}" opacity="0.6"/>` + path(smooth(Array.from({ length: 7 }, (_, k): Pt => { const b = (k / 7) * TAU; const w = q * (0.85 + r() * 0.3); return [x + Math.cos(b) * w * 1.1, y + Math.sin(b) * w * 0.9] })), c.spot, dark(c.cap, 0.55), 0.9) + `<ellipse cx="${f(x - q * 0.3)}" cy="${f(y - q * 0.26)}" rx="${f(q * 0.36)}" ry="${f(q * 0.26)}" fill="#fff" opacity="0.6"/>` }
  top += `<ellipse cx="84" cy="85" rx="13" ry="6" fill="#fff" opacity="0.2" transform="rotate(-32 84 85)"/>`
  const spores = [[34, 40, 2.4], [160, 44, 2], [100, 30, 2.2], [26, 116, 1.8], [174, 120, 2.2], [122, 24, 1.5], [70, 28, 1.6], [150, 150, 1.8], [46, 148, 2]].map(([x, y, q], i) => { const v = 4 * wave(ph, i * 0.17); return `<circle cx="${x}" cy="${f(y - v)}" r="${f(q * 2.4)}" fill="${c.eye}" opacity="0.2"/><circle cx="${x}" cy="${f(y - v)}" r="${q}" fill="${c.eye}" opacity="0.75"/>` }).join('')
  return { defs: capDef(c) + radial('pms', flesh, { lift: 0.25 }), under: spores, body: arms + body + buds + face + top, shadow: arms + body + face + path(rim(1.03, 98), OUT) }
}

/** Flytraps: a rosette of leaves, three jaws on stalks lunging forward. */
function flytrap(c: Colors, ph: number): Drawn {
  let ros = ''
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.02 + (i / 8) * 0.96)
    const e: Pt = [100 + Math.cos(a) * 66, 116 + Math.sin(a) * 56 + 2 * wave(ph, i * 0.2)]
    const n: Pt = [-Math.sin(a) * 13, Math.cos(a) * 13]
    const m: Pt = [100 + Math.cos(a) * 34, 116 + Math.sin(a) * 30]
    ros += path(`M100 116 Q${f(m[0] + n[0])} ${f(m[1] + n[1])} ${f(e[0])} ${f(e[1])} Q${f(m[0] - n[0])} ${f(m[1] - n[1])} 100 116 Z`, i % 2 ? c.leaf : dark(c.leaf, 0.18), OUT, 1.3) + line(`M100 116 L${f(e[0] * 0.85 + 15)} ${f(e[1] * 0.85 + 17.4)}`, light(c.leaf, 0.35), 1.2, 'opacity="0.7"')
  }
  const jaw = (x: number, y: number, s: number, a: number, off: number): string => {
    const open = 0.36 + 0.1 * wave(ph, off)
    const lobe = (m: number): string => {
      let t = ''
      for (let i = 0; i < 6; i++) { const u = 0.14 + i * 0.15; const p: Pt = [m * Math.sin(open) * 44 * u + m * 3, -44 * u]; t += `<path d="M${f(p[0])} ${f(p[1] + 2.6)} L${f(p[0] - m * 10)} ${f(p[1] - 3)} L${f(p[0])} ${f(p[1] - 2.6)} Z" fill="#f4ecd0" stroke="${OUT}" stroke-width="0.6"/>` }
      return `<path d="M0 4 Q${f(m * 34)} -6 ${f(m * (14 + 44 * Math.sin(open) * 0.8))} -48 Q${f(m * 10)} -30 0 4 Z" fill="url(#pmb)" stroke="${OUT}" stroke-width="1.4"/><path d="M0 2 Q${f(m * 20)} -10 ${f(m * (12 + 40 * Math.sin(open) * 0.8))} -42 Q${f(m * 6)} -24 0 2 Z" fill="${c.cap}"/>` + t
    }
    return `<g transform="translate(${x} ${y}) rotate(${f(a + 3 * wave(ph, off))}) scale(${s})">${lobe(-1)}${lobe(1)}<circle cx="0" cy="4" r="5" fill="${c.leaf}" stroke="${OUT}" stroke-width="1.2"/></g>`
  }
  const stalk = twig([[96, 112], [70, 106], [54, 96], [50, 78]], 13, 8, 'url(#pmb)') + twig([[104, 112], [130, 106], [146, 96], [150, 78]], 13, 8, 'url(#pmb)') + twig([[100, 116], [104, 100], [97, 88], [100, 72]], 16, 9, 'url(#pmb)')
  const jaws = jaw(50, 78, 0.8, -20, 0.3) + jaw(150, 78, 0.8, 20, 0.6) + jaw(100, 70, 1.1, 0, 0)
  return { defs: radial('pmb', c.leaf, { lift: 0.3 }), body: ros + stalk + jaws, shadow: ros + stalk + jaws }
}

export const PLANT_KINDS = ['blight', 'mound', 'fungus', 'myconid', 'flytrap'] as const
export const PLANT_SLOTS = { leaf: 'Leaves', wood: 'Wood', cap: 'Mushroom cap (the inside of a flytrap)', spot: 'Spots and stalk', eye: 'Eyes and spores' }
export const PLANT_PRESETS: Record<string, Colors> = {
  blight: { leaf: '#5a6a2e', wood: '#6a5038', cap: '#8a3a5a', spot: '#e8dcc0', eye: '#ffb02a' },
  mound: { leaf: '#4a6a30', wood: '#5a4028', cap: '#8a3a5a', spot: '#e8dcc0', eye: '#e8ff5a' },
  fungus: { leaf: '#4a6a30', wood: '#5a4028', cap: '#7a3e8e', spot: '#d8c0e4', eye: '#e8b0ff' },
  myconid: { leaf: '#4a6a30', wood: '#5a4028', cap: '#a8482e', spot: '#ecdcc0', eye: '#7ae8ff' },
  flytrap: { leaf: '#5a8a34', wood: '#5a4028', cap: '#b8304a', spot: '#e8dcc0', eye: '#e8ff5a' },
  sick: { leaf: '#7a7a3a', wood: '#6a5a48', cap: '#8a8a4a', spot: '#d8d8a0', eye: '#d8ff3a' },
  frost: { leaf: '#8ab0b0', wood: '#7a8088', cap: '#6a9ac0', spot: '#eef6fa', eye: '#8ae8ff' },
  red: { leaf: '#8a3a24', wood: '#4a2a20', cap: '#c02a24', spot: '#f4ecd8', eye: '#ffd23a' }
}
export const plantPreset = (o: Opts): string => String(o.kind)
export function drawPlant(c: Colors, o: Opts, phase: number): Drawn {
  if (o.kind === 'mound') return mound(c, phase)
  if (o.kind === 'fungus') return fungus(c, phase)
  if (o.kind === 'myconid') return grow(myconid(c, phase), 1.08)
  if (o.kind === 'flytrap') return flytrap(c, phase)
  return grow(blight(c, o, phase), 1.16)
}
