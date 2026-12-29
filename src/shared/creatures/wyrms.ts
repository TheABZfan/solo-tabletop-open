/**
 * Dragons, wyverns, hydras, great worms and the great armoured beast seen from above: one lit body from neck to tail,
 * scales following it, muscled legs, and wings with folds. Original designs.
 */

import { OUT, batWing, both, cubic, dark, emberEye, eye, f, light, line, mix, path, poly, radial, shaggy, taper, wave, wingGrad, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { at, spine as thick, tube, type Station } from './furKit'
import { walking } from './gait'
import { st3, talons } from './rig'
import { blot, soft, vol } from './volume'

/** Rows of overlapping scales along a body: a dark edge with a light one inside it. */
export function scaleRows(st: Station[], col: string, o: { from?: number; to?: number; rows?: number; n?: number; w?: number } = {}): string {
  const { from = 0.05, to = 0.92, rows = 18, n = 5, w = 1.1 } = o
  let a = ''
  let b = ''
  for (let i = 0; i < rows; i++) {
    const u = from + ((to - from) * i) / (rows - 1)
    const du = (to - from) / rows
    for (let k = 0; k < n; k++) {
      const v0 = -0.9 + ((k + (i % 2) * 0.5) * 1.8) / n
      const v1 = Math.min(0.92, v0 + 1.8 / n)
      const p = at(st, u, v0)
      const q = at(st, Math.min(0.99, u + du * 0.95), (v0 + v1) / 2)
      const r = at(st, u, v1)
      a += `M${f(p[0])} ${f(p[1])} Q${f(q[0])} ${f(q[1])} ${f(r[0])} ${f(r[1])}`
      if (v0 < 0.2) b += `M${f(p[0] * 0.85 + q[0] * 0.15)} ${f(p[1] * 0.85 + q[1] * 0.15 - 1.2)} Q${f(q[0])} ${f(q[1] - 1.6)} ${f(r[0] * 0.7 + q[0] * 0.3)} ${f(r[1] * 0.7 + q[1] * 0.3 - 1.2)}`
    }
  }
  return line(a, dark(col, 0.5), w, 'opacity="0.55"') + line(b, light(col, 0.5), w * 0.7, 'opacity="0.4"')
}

/** Plates standing along the back, tips toward the tail, lit on one side. */
export function backPlates(st: Station[], col: string, o: { from?: number; to?: number; n?: number; size?: number; wide?: number } = {}): string {
  const { from = 0.04, to = 0.95, n = 15, size = 1, wide = 0.42 } = o
  let s = ''
  for (let i = n - 1; i >= 0; i--) {
    const u = from + ((to - from) * i) / (n - 1)
    const p = at(st, u)
    const q = at(st, Math.min(1, u + 0.02))
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    const d: Pt = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]
    const e = at(st, u, 1)
    const k = Math.min(9, Math.hypot(e[0] - p[0], e[1] - p[1])) * size
    const W = k * wide
    const tip: Pt = [p[0] + d[0] * k * 1.25, p[1] + d[1] * k * 1.25]
    const L: Pt = [p[0] - d[1] * W, p[1] + d[0] * W]
    const R: Pt = [p[0] + d[1] * W, p[1] - d[0] * W]
    const B: Pt = [p[0] - d[0] * k * 0.4, p[1] - d[1] * k * 0.4]
    s += path(poly([B, R, tip, L]), col, OUT, 0.9) + path(poly([B, d[1] > 0 ? R : L, tip]), light(col, 0.3), 'none', 0, 'opacity="0.55"')
  }
  return s
}

/** One great leathery wing (left): arm muscle, long fingers, folds and veins in the membrane. */
function greatWing(id: string, c: { membrane: string; arm: string; claw: string }, ph: number, reach = 1, torn = false): string {
  const fl = 5 * wave(ph, 0.1)
  const X = (x: number): number => 100 - x * reach
  const wr: Pt = [X(57), 46 + fl * 0.6]
  const tips: Pt[] = [[X(97), 62 + fl], [X(96), 98 + fl], [X(82), 130 + fl * 0.6], [X(54), 146]]
  let s = batWing({ shoulder: [84, 88], wrist: wr, tips, root: [88, 122], membrane: c.membrane, bone: c.arm, claw: c.claw, id, scallop: torn ? 0.48 : 0.3 })
  tips.forEach((t, i) => {
    const n = tips[i + 1] ?? ([88, 122] as Pt)
    const m: Pt = [(t[0] + n[0]) * 0.37 + wr[0] * 0.26, (t[1] + n[1]) * 0.37 + wr[1] * 0.26]
    s += line(`M${f(wr[0])} ${f(wr[1])} Q${f((wr[0] + m[0]) / 2 + 3)} ${f((wr[1] + m[1]) / 2)} ${f(m[0])} ${f(m[1])}`, dark(c.membrane, 0.5), 4.4, 'opacity="0.32"')
    s += line(`M${f(wr[0] * 0.6 + t[0] * 0.4 + 2)} ${f(wr[1] * 0.6 + t[1] * 0.4 + 2)} L${f(t[0] * 0.8 + m[0] * 0.2)} ${f(t[1] * 0.8 + m[1] * 0.2)}`, light(c.membrane, 0.4), 1.4, 'opacity="0.4"')
    s += line(`M${f(wr[0])} ${f(wr[1])} L${f(t[0])} ${f(t[1])}`, OUT, 3.6) + line(`M${f(wr[0])} ${f(wr[1])} L${f(t[0])} ${f(t[1])}`, c.arm, 2.2)
    s += path(`M${f(t[0] - 1.6)} ${f(t[1] - 1)} L${f(t[0] + (t[0] - wr[0]) * 0.07)} ${f(t[1] + (t[1] - wr[1]) * 0.07 + 2)} L${f(t[0] + 1.8)} ${f(t[1] + 1)} Z`, c.claw, OUT, 0.6)
  })
  if (torn) s += [[X(76), 84, 6.4], [X(62), 116, 7], [X(84), 112, 4.4], [X(40), 128, 4.4], [X(66), 74, 3.4]].map(([x, y, r]) => path(shaggy(x, y + fl * 0.6, r, r * 0.8, 5, 0.45, x), '#17110c', OUT, 0.8, 'opacity="0.88"')).join('')
  s += path(taper([[86, 90], [76, 74], [66, 56], wr], 12, 5.4), c.arm, OUT, 1.3) + line(`M80 80 Q70 64 ${f(wr[0] + 3)} ${f(wr[1] + 1)}`, light(c.arm, 0.45), 1.6, 'opacity="0.6"')
  return s + talons(wr[0], wr[1], 10, c.claw, -1, 2, 3.4)
}

export interface DragonShape {
  forelegs: boolean
  wingReach: number
  tail: string
}

/** The dragon: head and neck facing up, wings spread, tail curling behind. */
export function drawDragon(c: Colors, o: Opts, ph: number, shape: DragonShape = { forelegs: true, wingReach: 1, tail: String(o.tail ?? 'spade') }): Drawn {
  const id = 'dg'
  const bone = o.preset === 'bone'
  const s = 7 * wave(ph, 0.25)
  const n = 2.4 * wave(ph, 0.1)
  const br = 0.8 * wave(ph)
  const st = st3([[100, 40, 8], [100 + n * 0.6, 52, 9.6], [100 + n, 64, 11.4], [100, 76, 17], [100, 88, 25 + br], [100, 100, 26 + br], [100, 114, 21], [100, 126, 18.6], [100, 138, 15], [104 + s * 0.3, 152, 10.6], [114 + s * 0.8, 164, 7.6], [122 + s, 176, 5], [122 + s, 188, 2]])
  const fill = `url(#${id}V)`
  const round = `url(#${id}R)`
  const end = at(st, 1)
  let tip = ''
  if (shape.tail === 'spade') tip = path(`M${f(end[0])} ${f(end[1] - 9)} Q${f(end[0] + 12)} ${f(end[1] - 6)} ${f(end[0])} ${f(end[1] + 9)} Q${f(end[0] - 12)} ${f(end[1] - 6)} ${f(end[0])} ${f(end[1] - 9)} Z`, c.spine, OUT, 1.1) + line(`M${f(end[0] - 3)} ${f(end[1] - 4)} L${f(end[0] - 1)} ${f(end[1] + 3)}`, light(c.spine, 0.4), 1.2)
  else if (shape.tail === 'stinger') tip = `<ellipse cx="${f(end[0])}" cy="${f(end[1] - 5)}" rx="6" ry="7" fill="${round}" stroke="${OUT}" stroke-width="1.2"/>` + path(`M${f(end[0] - 4)} ${f(end[1] - 1)} Q${f(end[0] - 1)} ${f(end[1] + 12)} ${f(end[0] + 11)} ${f(end[1] + 6)} Q${f(end[0] + 4)} ${f(end[1] + 5)} ${f(end[0] + 4)} ${f(end[1] - 3)} Z`, c.horn, OUT, 1)
  else if (shape.tail === 'club') tip = [0, 60, 120, 180, 240, 300].map((a) => `<path d="M-3 -6 L0 -14 L3 -6 Z" transform="translate(${f(end[0])} ${f(end[1] - 4)}) rotate(${a})" fill="${c.horn}" stroke="${OUT}" stroke-width="0.8"/>`).join('') + `<circle cx="${f(end[0])}" cy="${f(end[1] - 4)}" r="8" fill="${round}" stroke="${OUT}" stroke-width="1.2"/>`
  const legs = walking(shape.forelegs ? { root: [84, 90], foot: [72, 66], w: [18, 12.5] } : null, { root: [79, 128], foot: [70, 147], w: [27, 14.5] }, { fill: round, skin: c.body, claw: c.horn, nail: 9 }, ph)
  const wings = o.wings === 'none' ? '' : both(greatWing(`${id}w`, { membrane: c.wing, arm: mix(c.body, c.wing, 0.35), claw: c.horn }, ph, shape.wingReach, bone))
  // the back
  let hide = ''
  if (bone) {
    hide = path(tube(st3([[100, 82, 14], [100, 96, 20], [100, 112, 15], [100, 122, 6]])), '#231c16', OUT, 0.8, 'opacity="0.85"')
    for (let i = 0; i < 5; i++) { const y = 84 + i * 8.4; const w = [21, 24, 24, 21, 17][i]; hide += both(line(`M98 ${y} Q${f(100 - w * 0.7)} ${f(y - 4)} ${f(100 - w)} ${f(y + 7)}`, OUT, 6) + line(`M98 ${y} Q${f(100 - w * 0.7)} ${f(y - 4)} ${f(100 - w)} ${f(y + 7)}`, light(c.body, 0.3), 3.8)) }
    for (let i = 0; i < 22; i++) { const p = at(st, 0.06 + i * 0.041); const e = at(st, 0.06 + i * 0.041, 1); const w = Math.min(6.4, Math.hypot(e[0] - p[0], e[1] - p[1]) * 0.62); hide += `<ellipse cx="${f(p[0])}" cy="${f(p[1])}" rx="${f(w)}" ry="3.2" fill="${light(c.body, 0.25)}" stroke="${OUT}" stroke-width="0.9"/>` }
  } else {
    hide = scaleRows(st, c.body, { rows: 24, n: 6 }) + blot(id, 'l', 90, 90, 14, 14) + blot(id, 'd', 114, 104, 13, 22) + both(line('M82 84 Q72 92 78 106 M84 120 Q76 126 82 136', dark(c.body, 0.55), 1.8, 'opacity="0.5"'))
    if (o.ridge !== 'none') hide += backPlates(st, c.spine, o.ridge === 'plates' ? { n: 13, size: 1.35, wide: 0.62 } : { n: 17, size: 1.05 })
  }
  // the head
  const HX = 100
  const horns: Record<string, [Pt, Pt, Pt, Pt][]> = {
    swept: [[[92, 38], [82, 42], [76, 54], [74, 70]], [[90, 34], [82, 36], [78, 42], [76, 50]]],
    ram: [[[91, 36], [72, 30], [66, 52], [82, 54]]],
    crown: [[[93, 38], [86, 40], [80, 34], [77, 22]], [[90, 40], [80, 46], [72, 42], [66, 34]], [[92, 42], [86, 52], [80, 56], [74, 58]]],
    straight: [[[92, 38], [86, 46], [82, 56], [79, 68]]]
  }
  const set = horns[String(o.horns ?? 'swept')] ?? []
  let head = ''
  if (o.frill) head += both(path('M88 38 L66 32 L73 40 L62 46 L73 50 L68 60 L84 54 L92 48 Z', `url(#${id}w)`, OUT, 1.1) + line('M88 40 L68 34 M87 43 L66 46 M88 47 L71 57', mix(c.body, c.wing, 0.3), 1.8))
  head += both(set.map((h, i) => path(taper(h, i ? 5 : 8, 1), c.horn, OUT, 1.1) + [0.2, 0.35, 0.5].map((t) => { const p = cubic(h, t); return line(`M${f(p[0] - 2.4)} ${f(p[1] - 1)} l4 2.4`, dark(c.horn, 0.45), 0.9, 'opacity="0.7"') }).join('')).join('') + path('M88 34 L77 33 L87 41 Z', round, OUT, 0.9))
  const hs = st3([[HX, 6, 4], [HX, 9.6, 7], [HX, 17, 7.4], [HX, 24, 8.4], [HX, 31, 13], [HX, 39, 13.6], [HX, 47, 9], [HX, 52, 4]])
  head += path(tube(hs), bone ? light(c.body, 0.2) : round, OUT, 1.6)
  head += line('M100 11 L100 42', dark(c.body, 0.45), 1.6, 'opacity="0.6"') + line('M96.4 12 Q95.4 22 91.4 29', light(c.body, 0.55), 1.6, 'opacity="0.7"')
  if (bone) head += both(`<ellipse cx="91.6" cy="31" rx="4.8" ry="5.6" fill="#120c08" transform="rotate(16 91.6 31)"/>` + emberEye(91.6, 31, 2, c.eye) + `<ellipse cx="96.6" cy="11.4" rx="1.6" ry="2.6" fill="#120c08"/>`) + line('M94 16 h-2 M93.6 19 h-2 M93 22 h-2 M106 16 h2 M106.4 19 h2 M107 22 h2', '#120c08', 1.1)
  else head += both(path('M94 27 Q85 25 85 35 Q90 40 96 36 Z', dark(c.body, 0.25), OUT, 0.8) + eye(90.6, 31.4, 3, 4.2, c.eye, true, 14) + line('M85.6 27 Q91 24 96.6 29.6', OUT, 3.6) + line('M85.6 27 Q91 24 96.6 29.6', light(c.body, 0.12), 2) + `<ellipse cx="96.6" cy="10.6" rx="1.3" ry="2" fill="${OUT}"/>` + path('M93 13 L89.6 15.4 L93 17 Z', '#f4ead0', OUT, 0.5) + path('M92.6 19 L89.4 21 L92.4 22.6 Z', '#f4ead0', OUT, 0.5)) + [[100, 20], [100, 26], [96, 40], [104, 40], [100, 34]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.5" fill="${light(c.body, 0.35)}" stroke="${dark(c.body, 0.5)}" stroke-width="0.6"/>`).join('')
  if (o.whiskers) head += both(line('M94 12 Q80 12 76 24 Q74 34 79 42', OUT, 2.6) + line('M94 12 Q80 12 76 24 Q74 34 79 42', light(c.horn, 0.1), 1.4))
  const b = legs + path(tube(st), fill, OUT, 1.8)
  const H = `<g transform="translate(${f(n * 0.4)} 4) translate(100 40) scale(1.14) translate(-100 -40)">${head}</g>`
  return { defs: vol(`${id}V`, c.body, 72, 128) + radial(`${id}R`, c.body, { lift: 0.32, drop: 0.45 }) + wingGrad(`${id}w`, c.wing) + soft(id), body: wings + b + hide + tip + H, shadow: wings + b + tip + H }
}

/** A wyvern: two legs, wings for arms, a long tail with a stinger. */
export function drawWyvern(c: Colors, o: Opts, ph: number): Drawn {
  return drawDragon(c, { ...o, ridge: o.ridge ?? 'spines', horns: o.horns ?? 'straight' }, ph, { forelegs: false, wingReach: 1.02, tail: o.stinger === false ? 'spade' : 'stinger' })
}

// ------------------------------------------------------------------ hydra

export function drawHydra(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'hy'
  const n = Math.max(2, Math.min(9, Math.round(Number(o.heads ?? 5))))
  const s = 6 * wave(ph, 0.25)
  const st = st3([[100, 78, 18], [100, 88, 30], [100, 102, 36], [100, 118, 34], [100, 134, 26], [100, 148, 16], [106 + s * 0.4, 160, 11], [118 + s, 172, 7.4], [126 + s, 188, 2.4]])
  const fill = `url(#${id}V)`
  const round = `url(#${id}R)`
  const legs = walking({ root: [74, 96], foot: [59, 84], w: [24, 16] }, { root: [74, 136], foot: [64, 157], w: [34, 17] }, { fill: round, skin: c.body, claw: c.claw, nail: 10 }, ph)
  const body = path(tube(st), fill, OUT, 1.8) + scaleRows(st, c.body, { rows: 15, n: 8, from: 0.12, w: 1.3 }) + blot(id, 'l', 86, 100, 18, 18) + blot(id, 'd', 122, 116, 16, 24) + backPlates(st, c.frill, { from: 0.2, n: 9, size: 1.1, wide: 0.5 })
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2))
  let necks = ''
  for (const i of order) {
    const t = n === 1 ? 0.5 : i / (n - 1)
    const a = -Math.PI / 2 + (t - 0.5) * Math.min(2.7, 0.42 * n + 0.55)
    const w = 0.13 * wave(ph, i * 0.29)
    const len = 68 + (i % 2) * 11 - Math.abs(t - 0.5) * 10
    const P = (r: number, d: number): Pt => [100 + Math.cos(a + d) * r, 100 + Math.sin(a + d) * r]
    const e = P(len, w)
    const nk: Station[] = [[...P(10, 0), 12], [...P(len * 0.35, -w * 1.4 + 0.06 * (i % 2 ? 1 : -1)), 9.6], [...P(len * 0.65, w * 1.2 - 0.05 * (i % 2 ? 1 : -1)), 7.8], [...e, 7]]
    const bk: Station[] = [...nk].reverse()
    const sc = n > 6 ? 0.82 : 1
    const g = nk.map((q) => [q[0], q[1], q[2] * sc] as Station)
    necks += path(tube(g), round, OUT, 1.5) + scaleRows(bk.map((q) => [q[0], q[1], q[2] * sc] as Station), c.body, { rows: 10, n: 3, w: 1 }) + backPlates(bk.map((q) => [q[0], q[1], q[2] * sc] as Station), c.frill, { n: 7, size: 0.8, to: 0.86 })
    const m = P(len * 0.65, w * 1.2)
    const dir = (Math.atan2(e[1] - m[1], e[0] - m[0]) * 180) / Math.PI + 90
    let h = ''
    if (o.frills !== false) h += [-1, 1].map((q) => `<g transform="scale(${q} 1)">${path('M-7 -2 L-20 -9 L-16 0 L-23 5 L-15 7 L-15 15 L-6 9 Z', c.frill, OUT, 1) + line('M-8 1 L-18 -6 M-8 4 L-20 5', dark(c.frill, 0.45), 1.2)}</g>`).join('')
    h += path(tube(st3([[0, -22, 3], [0, -19, 5.6], [0, -12, 6.2], [0, -4, 10], [0, 3, 10], [0, 10, 5]])), round, OUT, 1.4)
    h += [-1, 1].map((q) => `<g transform="scale(${q} 1)">` + eye(-6.6, -4, 2.6, 3.4, c.eye) + line('M-10.6 -7 L-3.6 -6', dark(c.body, 0.6), 2) + `<ellipse cx="-2.4" cy="-19" rx="0.9" ry="1.4" fill="${OUT}"/>` + path('M-6 -15 L-9 -13.4 L-6 -11.6 Z', '#f6ecd2', OUT, 0.5) + '</g>').join('') + line('M0 -16 L0 4', dark(c.body, 0.45), 1.2, 'opacity="0.6"')
    if (wave(ph, i * 0.31) > 0.55) h = line('M0 -20 L0 -28 L-3 -33 M0 -28 L3 -33', '#c83a4a', 1.6) + h
    necks += `<g transform="translate(${f(e[0])} ${f(e[1])}) rotate(${f(dir)}) scale(${sc})">${h}</g>`
  }
  const b = legs + body + necks
  return { defs: vol(`${id}V`, c.body, 64, 136) + radial(`${id}R`, c.body, { lift: 0.32, drop: 0.45 }) + soft(id), body: b }
}

// ------------------------------------------------------------------ great worm

export function drawGreatWorm(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'gw'
  const s = 5 * wave(ph)
  const open = o.maw === 'closed' ? 0.2 : 0.86 + 0.14 * wave(ph, 0.3)
  const way = thick(st3([[100, 62, 31], [92, 84, 31], [76, 106, 30], [70, 130, 28], [84, 152, 26], [110 + s, 162, 23], [136 + s, 152, 20], [150 + s, 128, 16], [146 + s, 104, 12], [132 + s * 0.6, 90, 8]]), 4)
  const n = 26
  let body = ''
  const tip = at(way, 1)
  const pre = at(way, 0.94)
  const ta = (Math.atan2(tip[1] - pre[1], tip[0] - pre[0]) * 180) / Math.PI
  if (o.stinger !== false) body += `<g transform="translate(${f(tip[0])} ${f(tip[1])}) rotate(${f(ta)})">` + path('M-4 -7 Q14 -7 24 3 Q10 5 -4 7 Z', c.plate, OUT, 1.2) + line('M0 -3 Q12 -3 19 2', light(c.plate, 0.45), 1.4) + '</g>'
  for (let i = n - 1; i >= 0; i--) {
    const u = 0.02 + (i / (n - 1)) * 0.96
    const p = at(way, u)
    const q = at(way, Math.min(1, u + 0.02))
    const w = Math.hypot(at(way, u, 1)[0] - p[0], at(way, u, 1)[1] - p[1])
    const a = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI - 90
    const d = w * 0.4 + 3
    let g = path(`M${f(-w)} ${f(-d * 0.3)} Q${f(-w * 1.04)} ${f(d * 0.6)} ${f(-w * 0.7)} ${f(d * 0.8)} Q0 ${f(d * 1.5)} ${f(w * 0.7)} ${f(d * 0.8)} Q${f(w * 1.04)} ${f(d * 0.6)} ${f(w)} ${f(-d * 0.3)} Q0 ${f(-d)} ${f(-w)} ${f(-d * 0.3)} Z`, `url(#${id}V)`, OUT, 1.4) + line(`M${f(-w * 0.72)} ${f(d * 0.36)} Q0 ${f(d * 1.02)} ${f(w * 0.72)} ${f(d * 0.36)}`, dark(c.body, 0.45), 1.6, 'opacity="0.55"')
    if (o.plates !== false) g += path(`M${f(-w * 0.34)} ${f(-d * 0.3)} L0 ${f(d * 1.7)} L${f(w * 0.34)} ${f(-d * 0.3)} Q0 ${f(-d * 0.7)} ${f(-w * 0.34)} ${f(-d * 0.3)} Z`, c.plate, OUT, 1.1) + line(`M${f(-w * 0.2)} ${f(-d * 0.1)} L${f(-w * 0.03)} ${f(d * 1.1)}`, light(c.plate, 0.45), 1.3, 'opacity="0.7"')
    body += `<g transform="translate(${f(p[0])} ${f(p[1])}) rotate(${f(a)}) scale(${f(Math.cos(((a > 90 || a < -90 ? 1 : 0) * Math.PI)))} 1)">${g}</g>`
  }
  // the head: a ring of flesh, then three jaws opening forward round a maw of teeth
  const O = 9 + 13 * open
  const cy = 38 - 3 * open
  const jaw = (side: number): string => {
    const X = (x: number): number => 100 + side * x
    let d = path(`M${X(29)} 62 C${f(X(40 + O * 0.5))} 40 ${f(X(18 + O))} 14 ${f(X(O * 0.5 + 2))} ${f(8 - open)} C${f(X(O + 5))} 24 ${f(X(O))} 40 ${X(6)} 52 Z`, `url(#${id}R)`, OUT, 1.7) + line(`M${X(27)} 52 C${f(X(33 + O * 0.4))} 38 ${f(X(17 + O))} 22 ${f(X(O * 0.6 + 6))} 15`, dark(c.body, 0.45), 1.8, 'opacity="0.6"') + line(`M${X(22)} 48 C${f(X(26 + O * 0.4))} 36 ${f(X(13 + O))} 24 ${f(X(O * 0.6 + 6))} 19`, light(c.body, 0.5), 1.4, 'opacity="0.45"')
    for (let i = 0; i < 7; i++) { const t = i / 6; const e = cubic([[X(6), 52], [X(O), 40], [X(O + 5), 24], [X(O * 0.5 + 2), 8 - open]], 0.12 + t * 0.78); d += path(`M${f(e[0])} ${f(e[1] - 2.6)} L${f(e[0] - side * (8 - t * 2))} ${f(e[1] - 2)} L${f(e[0])} ${f(e[1] + 2.4)} Z`, c.teeth, OUT, 0.7) }
    return d
  }
  let head = `<ellipse cx="100" cy="66" rx="34" ry="21" fill="url(#${id}V)" stroke="${OUT}" stroke-width="1.8"/>` + line('M70 72 Q100 88 130 72', dark(c.body, 0.45), 2, 'opacity="0.6"')
  head += `<ellipse cx="100" cy="${f(cy)}" rx="${f(O + 5)}" ry="${f(8 + 13 * open)}" fill="url(#${id}m)" stroke="${OUT}" stroke-width="1.4"/>`
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const r = O * 0.62; head += path(`M${f(100 + Math.cos(a - 0.2) * r)} ${f(cy + Math.sin(a - 0.2) * r * 0.9)} L${f(100 + Math.cos(a) * r * 0.5)} ${f(cy + Math.sin(a) * r * 0.45)} L${f(100 + Math.cos(a + 0.2) * r)} ${f(cy + Math.sin(a + 0.2) * r * 0.9)} Z`, dark(c.teeth, 0.2), OUT, 0.5) }
  head += jaw(-1) + jaw(1)
  head += path(`M74 60 Q80 ${f(38 + 6 * (1 - open))} 100 ${f(37 + 3 * (1 - open))} Q120 ${f(38 + 6 * (1 - open))} 126 60 Q100 78 74 60 Z`, `url(#${id}R)`, OUT, 1.7) + [85, 92.5, 100, 107.5, 115].map((x) => path(`M${x - 2.8} ${f(41 + Math.abs(x - 100) * 0.36)} L${x} ${f(31 + Math.abs(x - 100) * 0.36)} L${x + 2.8} ${f(41 + Math.abs(x - 100) * 0.36)} Z`, c.teeth, OUT, 0.7)).join('') + (o.plates !== false ? path('M88 52 L100 76 L112 52 Q100 45 88 52 Z', c.plate, OUT, 1.2) + line('M93 53 L99 67', light(c.plate, 0.45), 1.5) : '')
  return { defs: vol(`${id}V`, c.body, -32, 32).replace('<linearGradient', '<linearGradient') + radial(`${id}R`, c.body, { lift: 0.3 }) + `<radialGradient id="${id}m"><stop offset="0" stop-color="#0a0404"/><stop offset="0.55" stop-color="${dark(c.mouth, 0.4)}"/><stop offset="1" stop-color="${light(c.mouth, 0.15)}"/></radialGradient>`, body: body + `<g>${head.replace(new RegExp(`url\\(#${id}V\\)`, 'g'), `url(#${id}R)`)}</g>` }
}

// ------------------------------------------------------------------ the great armoured beast

export function drawTarrasque(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'tq'
  const s = 6 * wave(ph, 0.25)
  const skin = st3([[100, 60, 20], [100, 74, 34], [100, 96, 42], [100, 120, 38], [100, 138, 26], [104 + s * 0.3, 152, 18], [116 + s * 0.8, 168, 12], [128 + s, 180, 7], [136 + s, 192, 2]])
  const shell = st3([[100, 66, 22], [100, 76, 35], [100, 94, 42], [100, 114, 39], [100, 130, 28], [100, 142, 12]])
  const round = `url(#${id}R)`
  const legs = walking({ root: [66, 86], foot: [52, 66], w: [34, 23] }, { root: [68, 134], foot: [57, 157], w: [42, 23] }, { fill: round, skin: c.skin, claw: c.horn, nail: 13 }, ph)
  const edge = o.spikes === false ? '' : [0.12, 0.26, 0.4, 0.54, 0.68, 0.82].map((u, i) => [-1, 1].map((v) => { const p = at(shell, u, v * 0.94); const a = Math.atan2(p[1] - 104, p[0] - 100); const L = 13 + (i % 2) * 4; return path(`M${f(p[0] - Math.sin(a) * 5)} ${f(p[1] + Math.cos(a) * 5)} L${f(p[0] + Math.cos(a) * L)} ${f(p[1] + Math.sin(a) * L + 3)} L${f(p[0] + Math.sin(a) * 5)} ${f(p[1] - Math.cos(a) * 5)} Z`, c.horn, OUT, 1.1) }).join('')).join('')
  // plates in rows, each overlapping the one behind it
  let plates = ''
  for (let r = 6; r >= 0; r--) for (const q of r % 2 ? [-1.5, 1.5, -0.5, 0.5] : [-2, 2, -1, 1, 0]) {
    const u = 0.13 + r * 0.118
    const v = q * 0.4
    if (Math.abs(v) > 0.84) continue
    const p = at(shell, u, v)
    const w = 9.4 - Math.abs(r - 3) * 0.7
    const col = mix(c.shell, v < 0 ? '#fff0d0' : '#0b0806', Math.abs(v) * 0.3 + 0.04)
    plates += path(`M${f(p[0] - w)} ${f(p[1] - w * 0.5)} L${f(p[0] - w * 0.4)} ${f(p[1] - w)} L${f(p[0] + w * 0.4)} ${f(p[1] - w)} L${f(p[0] + w)} ${f(p[1] - w * 0.5)} L${f(p[0] + w * 0.8)} ${f(p[1] + w * 0.7)} L${f(p[0])} ${f(p[1] + w * 1.2)} L${f(p[0] - w * 0.8)} ${f(p[1] + w * 0.7)} Z`, col, OUT, 1.2) + line(`M${f(p[0] - w * 0.74)} ${f(p[1] - w * 0.36)} L${f(p[0] - w * 0.3)} ${f(p[1] - w * 0.74)} L${f(p[0] + w * 0.3)} ${f(p[1] - w * 0.74)}`, light(c.shell, 0.55), 1.3, 'opacity="0.6"')
    if (o.spikes !== false) plates += path(`M${f(p[0] - 3.4)} ${f(p[1] - 1)} L${f(p[0])} ${f(p[1] + 8.4)} L${f(p[0] + 3.4)} ${f(p[1] - 1)} Q${f(p[0])} ${f(p[1] - 4)} ${f(p[0] - 3.4)} ${f(p[1] - 1)} Z`, c.horn, OUT, 0.9)
  }
  const tail = scaleRows(skin, c.skin, { from: 0.62, to: 0.97, rows: 9, n: 4, w: 1.3 }) + (o.spikes === false ? '' : backPlates(skin, c.horn, { from: 0.66, to: 0.95, n: 7, size: 1.1, wide: 0.5 }))
  // the head
  const hs = st3([[100, 8, 10], [100, 13, 15], [100, 26, 17], [100, 38, 23], [100, 52, 26], [100, 66, 20], [100, 74, 9]])
  const hc = Math.round(Number(o.horns ?? 2))
  const hr = both(path(taper([[84, 48], [58, 52], [50, 30], [68, 4]], 14, 1.6), c.horn, OUT, 1.4) + line('M74 47 l3 8 M64 42 l7 6 M58 33 l8 3', dark(c.horn, 0.45), 1.3, 'opacity="0.7"') + (hc > 2 ? path(taper([[82, 58], [62, 66], [48, 58], [44, 42]], 9, 1.2), c.horn, OUT, 1.2) : ''))
  let jaw = path('M85 20 Q84 4 100 2 Q116 4 115 20 Z', '#4a1014', OUT, 1.3)
  for (let i = 0; i < 6; i++) { const x = 87.5 + i * 5; jaw += path(`M${x - 2.4} ${f(11 + Math.abs(i - 2.5) * 1.2)} L${x} ${f(1 + Math.abs(i - 2.5) * 1.6)} L${x + 2.4} ${f(11 + Math.abs(i - 2.5) * 1.2)} Z`, '#f4ecd4', OUT, 0.7) }
  const head = hr + jaw + path(tube(hs), round, OUT, 1.8) + scaleRows(hs, c.skin, { rows: 8, n: 4, from: 0.42, to: 0.95, w: 1.2 }) + both(eye(85.6, 36, 3.6, 4.8, c.eye, true, 20) + line('M79 30 L93 33', OUT, 5) + line('M79 30 L93 33', light(c.skin, 0.12), 3) + `<ellipse cx="94.6" cy="13" rx="2" ry="2.6" fill="${OUT}"/>` + path('M85 18 L79.6 20 L84.6 23 Z', '#f4ecd4', OUT, 0.7) + path('M83.6 25 L78.6 27 L83 29.6 Z', '#f4ecd4', OUT, 0.7)) + path('M95 24 L100 40 L105 24 Q100 20 95 24 Z', c.horn, OUT, 1) + line('M92 46 Q100 50 108 46 M90 54 Q100 59 110 54', dark(c.skin, 0.45), 1.6, 'opacity="0.6"')
  const b = legs + path(tube(skin), `url(#${id}V)`, OUT, 1.8) + tail + edge + path(tube(shell), `url(#${id}S)`, OUT, 1.8)
  return { defs: vol(`${id}V`, c.skin, 58, 142) + vol(`${id}S`, c.shell, 58, 142) + radial(`${id}R`, c.skin, { lift: 0.32, drop: 0.45 }) + soft(id), body: b + plates + blot(id, 'l', 82, 92, 20, 20) + blot(id, 'd', 124, 114, 18, 28) + head, shadow: b + head }
}
