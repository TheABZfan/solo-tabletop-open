/**
 * Dinosaurs and their kin seen from above: tyrants (a sail for a spinosaur), a sail-backed lizard, raptors, horned, armoured and plated
 * plant-eaters, long-necks, and pteranodons. All original.
 */

import { OUT, both, dark, eye, f, light, line, path, radial, taper, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { at, furPoints, furStrokes, smooth, tube, type Station } from './furKit'
import { walking } from './gait'
import { blot, mid, soft, vol } from './volume'
import { backPlates, scaleRows } from './wyrms'

const S = (p: [number, number, number][]): Station[] => p

/** Dark bands over the flanks. */
function bands(st: Station[], n: number, from: number, step: number, w: number, color: string): string {
  let s = ''
  for (let i = 0; i < n; i++) {
    const u = from + i * step
    for (const side of [-1, 1]) {
      const m = at(st, u + 0.015, side * 0.5)
      s += path(taper([at(st, u, 0), m, m, at(st, u + 0.03, side * 0.92)], w * (1 - (i / n) * 0.5), 1), color, 'none', 0, 'opacity="0.55"')
    }
  }
  return s
}

/** A hide seen close: scales, darker along the spine, bands over the flanks, folds behind the limbs. */
const hide = (st: Station[], c: Colors, o: { rows?: number; n?: number; bands?: number; from?: number } = {}): string =>
  scaleRows(st, c.skin, { rows: o.rows ?? 30, n: o.n ?? 6, from: o.from ?? 0.06, to: 0.95, w: 1 }) + bands(st, o.bands ?? 9, 0.14, 0.08, 6, c.mark)

/** A sail seen from above: it leans to one side, so its spines and the skin between them show. */
function sail(st: Station[], from: number, to: number, h: number, c: Colors, ph: number): string {
  const n = 13
  const lean = 1 + 0.04 * wave(ph, 0.2)
  const pts = Array.from({ length: n }, (_, i) => { const t = i / (n - 1); const b = at(st, from + (to - from) * t); const L = h * Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * t)), 0.7) * lean; return [b, [b[0] + L, b[1] + 3 + 5 * t] as Pt] as const })
  // the skin sags a little between one spine and the next
  let edge = `M${f(pts[0][0][0])} ${f(pts[0][0][1])} L${f(pts[0][1][0])} ${f(pts[0][1][1])}`
  for (let i = 1; i < n; i++) { const [a, b] = [pts[i - 1][1], pts[i][1]]; edge += ` Q${f((a[0] + b[0]) / 2 - 2.4)} ${f((a[1] + b[1]) / 2)} ${f(b[0])} ${f(b[1])}` }
  const skin = edge + ' ' + pts.slice().reverse().map(([b]) => `L${f(b[0])} ${f(b[1])}`).join(' ') + ' Z'
  return (
    `<path d="${skin}" transform="translate(5 6)" fill="#0b0806" opacity="0.3"/>` + path(skin, 'url(#ds)', OUT, 1.5) +
    pts.map(([b, e], i) => line(`M${f(b[0])} ${f(b[1])} Q${f((b[0] + e[0]) / 2)} ${f((b[1] + e[1]) / 2 - 1.5)} ${f(e[0])} ${f(e[1])}`, dark(c.frill, 0.5), 2.2, 'opacity="0.8"') + (i % 2 ? '' : `<ellipse cx="${f(b[0] + (e[0] - b[0]) * 0.72)}" cy="${f(b[1] + (e[1] - b[1]) * 0.72 + 3)}" rx="${f(h * 0.1)}" ry="2.6" fill="${c.mark}" opacity="0.45"/>`)).join('') +
    line('M' + pts.map(([b]) => `${f(b[0])} ${f(b[1])}`).join(' L'), OUT, 3.4) + line('M' + pts.map(([b]) => `${f(b[0] - 0.6)} ${f(b[1])}`).join(' L'), light(c.skin, 0.2), 1.6)
  )
}
const toothRow = (n: number, x: (i: number) => number, y0: number, dy: number, L = 5): string => both(Array.from({ length: n }, (_, i) => path(`M${f(x(i) + 1.6)} ${f(y0 + i * dy - 2)} L${f(x(i) - L * (i % 2 ? 0.7 : 1) + 1)} ${f(y0 + i * dy + 1)} L${f(x(i) + 1.6)} ${f(y0 + i * dy + 2.6)} Z`, '#f6efdc', OUT, 0.7)).join(''))
const headShade = (y: number, rx: number, ry: number): string => `<ellipse cx="103" cy="${y}" rx="${rx}" ry="${ry}" fill="#0b0806" opacity="0.34"/>`

/** A tyrant on two legs: great haunches with a foot striding ahead, a deep chest, tiny arms, a skull like an anvil. */
function rex(c: Colors, o: Opts, ph: number): Drawn {
  const spino = o.kind === 'spinosaur'
  const tw = 6 * wave(ph, 0.2)
  const nod = 1.6 * wave(ph, 0.3)
  const st = S([[100, 54, 12], [100, 64, 16], [100, 76, 21], [100, 90, 22], [100, 104, 21], [100, 118, 23], [100, 132, 18], [100 + tw * 0.2 - 2, 146, 12], [100 + tw * 0.6 - 1, 160, 8.4], [100 + tw * 1.1 + 5, 174, 5.4], [100 + tw * 1.7 + 13, 192, 1.6]])
  const look = { fill: 'url(#dh)', skin: c.skin, claw: '#2a221a', nail: 9, toes: 3 }
  const legs = walking(null, { root: [76, 116], foot: [66, 100], w: [41, 21] }, look, ph, 13)
  const arm = both(path(taper([[84, 76], [74, 74], [71, 67], [76, 61]], 8.4, 4.4), 'url(#dh)', OUT, 1.2) + path(taper([[75, 62], [73, 58], [73, 55], [75, 52]], 3, 0.8), '#2a221a', OUT, 0.7) + path(taper([[77, 61], [78, 57], [79, 55], [81, 53]], 3, 0.8), '#2a221a', OUT, 0.7))
  const haunch = both(line('M79 98 Q70 110 74 128', dark(c.skin, 0.5), 1.8, 'opacity="0.55"'))
  const body = path(tube(st), 'url(#dg)', OUT, 1.8) + blot('d', 'l', 90, 86, 13, 22) + hide(st, c) + blot('d', 'd', 114, 112, 12, 24) + line('M82 66 Q86 74 82 82 M118 66 Q114 74 118 82', dark(c.skin, 0.5), 1.6, 'opacity="0.5"')
  // the skull: square cheeks, a narrower snout, ridges from the nose to horned brows
  const hs = spino ? S([[100, 2, 5], [100, 7, 8], [100, 14, 6.6], [100, 24, 7.6], [100, 34, 10], [100, 43, 15], [100, 52, 15.4], [100, 61, 11], [100, 67, 5]]) : S([[100, 8, 7.4], [100, 13, 11], [100, 22, 12.4], [100, 32, 13.4], [100, 41, 19.4], [100, 51, 21.4], [100, 60, 17], [100, 67, 7]])
  const teeth = spino ? toothRow(6, (i) => 92.4 - Math.max(0, i - 2) * 0.8 + (i === 1 ? -1 : 0), 7, 4.6, 5) : toothRow(6, (i) => [91, 88.4, 87.6, 87.2, 86.6, 84.6][i], 12, 4.8, 6)
  const brow = spino ? [88, 38] : [85, 38]
  const head = headShade(48, 22, 24) + `<g transform="rotate(${f(nod)} 100 66)">` + teeth + path(tube(hs), 'url(#dh)', OUT, 1.8) + scaleRows(hs, c.skin, { rows: 9, n: 5, from: 0.36, to: 0.95, w: 1 }) + blot('d', 'l', 94, 30, 7, 16) +
    both(line(`M${spino ? 97 : 95} 14 Q${spino ? 95 : 92} 28 ${brow[0] + 4} ${brow[1]}`, dark(c.skin, 0.5), 2, 'opacity="0.7"') + eye(brow[0] - 0.6, brow[1] + 5, 2.8, 3.2, '#ffb52a', true, 20) + path(`M${brow[0] - 5} ${brow[1] + 5} Q${brow[0] - 1} ${brow[1] - 5} ${brow[0] + 7} ${brow[1]} Q${brow[0] + 4} ${brow[1] + 3} ${brow[0] - 5} ${brow[1] + 5} Z`, dark(c.skin, 0.2), OUT, 1.1) + `<ellipse cx="96" cy="${spino ? 9 : 13}" rx="1.4" ry="2.1" fill="#15100c"/>`) +
    [0, 1, 2, 3].map((i) => `<ellipse cx="100" cy="${20 + i * 6}" rx="${f(2.8 - i * 0.2)}" ry="2.4" fill="${light(c.skin, 0.14)}" stroke="${dark(c.skin, 0.5)}" stroke-width="0.9"/>`).join('') + '</g>'
  const back = spino ? backPlates(st, dark(c.skin, 0.1), { from: 0.66, to: 0.96, n: 10, size: 0.7 }) + sail(st, 0.12, 0.68, 34, c, ph) : backPlates(st, dark(c.skin, 0.12), { from: 0.1, to: 0.96, n: 24, size: 0.72 })
  return { defs: dinoDefs(c, 74, 126), body: legs + arm + body + haunch + back + head, shadow: legs + arm + path(tube(st), OUT) + (spino ? sail(st, 0.12, 0.68, 34, c, ph) : '') + head }
}
const dinoDefs = (c: Colors, x0: number, x1: number): string => vol('dg', c.skin, x0, x1) + radial('dh', c.skin, { lift: 0.32, drop: 0.45 }) + radial('ds', c.frill, { cx: '20%', cy: '40%', r: '95%', lift: 0.22, drop: 0.35 }) + soft('d')

/** A sail-backed lizard, low to the ground on four bent legs: no dinosaur, though it is always counted among them. */
function sailback(c: Colors, ph: number): Drawn {
  const tw = 6 * wave(ph, 0.2)
  const st = S([[100, 46, 13], [100, 56, 17], [100, 70, 22], [100, 90, 24], [100, 110, 22], [100, 126, 17], [98 + tw * 0.2, 140, 10], [97 + tw * 0.6, 156, 7], [101 + tw * 1.1, 172, 4.6], [109 + tw * 1.7, 190, 1.4]])
  const look = { fill: 'url(#dh)', skin: c.skin, claw: '#2a221a', nail: 6, toes: 4 }
  const legs = walking(null, { root: [81, 121], foot: [66, 126], w: [28, 15] }, look, ph, 6) + walking(null, { root: [79, 76], foot: [63, 72], w: [25, 14.5] }, look, ph + 0.5, -6)
  const body = path(tube(st), 'url(#dg)', OUT, 1.8) + blot('d', 'l', 88, 84, 12, 26) + hide(st, c, { rows: 28 })
  const hs = S([[100, 14, 6], [100, 19, 9.4], [100, 28, 11], [100, 37, 15], [100, 46, 16], [100, 54, 12], [100, 60, 5]])
  const head = headShade(44, 18, 18) + toothRow(5, (i) => [92.6, 90.6, 89.6, 88.4, 86.4][i], 18, 4.4, 5) + path(tube(hs), 'url(#dh)', OUT, 1.7) + scaleRows(hs, c.skin, { rows: 7, n: 5, from: 0.3, to: 0.95, w: 1 }) + both(eye(89, 36, 2.8, 3.2, '#ffb52a', true, 20) + line('M84.6 37 Q88 30 94.6 32.4', dark(c.skin, 0.4), 2.4) + `<ellipse cx="96.6" cy="18" rx="1.2" ry="1.7" fill="#15100c"/>`) + blot('d', 'l', 95, 28, 6, 11)
  const fin = sail(st, 0.1, 0.62, 42, c, ph)
  return { defs: dinoDefs(c, 76, 124), body: legs + body + backPlates(st, dark(c.skin, 0.1), { from: 0.64, to: 0.96, n: 11, size: 0.7 }) + head + fin, shadow: legs + path(tube(st), OUT) + head + fin }
}

/** A lean feathered hunter in mid-stride: folded wing-arms, a stiff tail with a fan, a sickle claw on each foot. */
function raptor(c: Colors, _o: Opts, ph: number): Drawn {
  const sw = 5 * wave(ph, 0.2)
  const st = mid([[48, 8], [57, 10], [68, 15], [80, 18.6], [92, 17], [104, 17.6], [116, 13], [128, 8, 0.1], [144, 5.6, 0.5], [164, 4, 1], [186, 2.4, 1.6]], sw)
  const look = { fill: 'url(#dh)', skin: c.skin, claw: '#2a221a', nail: 7, toes: 3 }
  const legs = walking(null, { root: [82, 104], foot: [71, 92], w: [30, 15] }, look, ph, 13)
  const plume = (x: number, y: number, a: number, L: number, w: number, col: string): string => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(a)})">` + path(taper([[0, 0], [1.5, L * 0.35], [1, L * 0.7], [-1, L]], w, w * 0.12), col, OUT, 0.9) + line(`M0 1 Q1.5 ${f(L * 0.5)} -0.6 ${f(L * 0.92)}`, light(col, 0.4), 0.8, 'opacity="0.7"') + '</g>'
  const wing = both(
    [5, 4, 3, 2, 1, 0].map((i) => plume(67 + i * 2.4, 61 + i * 3.4, 26 - i * 6 + 2 * wave(ph, i * 0.12), 40 - i * 2.6, 9, i % 2 ? c.frill : dark(c.frill, 0.22))).join('') +
      path(taper([[88, 72], [74, 76], [66, 70], [70, 54]], 12, 5), 'url(#dh)', OUT, 1.3) + [0, 1, 2, 3].map((i) => plume(72 + i * 3.6, 62 + i * 3.4, 18 - i * 6, 17, 7, i % 2 ? light(c.frill, 0.16) : c.frill)).join('') +
      [-3, 0.4, 3.6].map((a) => path(taper([[70 + a * 0.6, 55], [69.6 + a, 51], [70 + a * 1.2, 48], [71.6 + a * 1.3, 45]], 3.4, 0.8), '#2a221a', OUT, 0.7)).join('')
  )
  let fan = ''
  for (const a of [-3, 3, -2, 2, -1, 1, 0]) fan += plume(100 + sw * 1.4, 168 - Math.abs(a) * 5, -a * 13, 30 - Math.abs(a) * 2, 9, a % 2 ? dark(c.frill, 0.22) : c.frill)
  const body = path(tube(st, { jag: 1.6, seed: 4, from: 0.05, to: 0.7 }), 'url(#dg)', OUT, 1.6) + furStrokes(furPoints(st, 110, 5, { to: 0.75, fan: 1 }), 8, dark(c.skin, 0.5), 1.2, 0.6) + furStrokes(furPoints(st, 40, 8, { to: 0.7, fan: 1 }).filter((q) => q.v < 0.1), 7, light(c.skin, 0.45), 1, 0.5) + bands(st, 8, 0.18, 0.09, 5.4, c.mark) + blot('d', 'l', 93, 78, 8, 14)
  const nod = 1.4 * wave(ph, 0.3)
  const hs = S([[100 + nod, 10, 3.4], [100 + nod, 15, 5.8], [100 + nod, 24, 6.4], [100 + nod, 32, 9.6], [100, 41, 11.6], [100, 49, 10], [100, 57, 5]])
  const crest = [-2, 2, -1, 1, 0].map((k) => plume(100 + k * 2.6 + nod, 38, -k * 13, 27 - Math.abs(k) * 3, 7, k % 2 ? dark(c.frill, 0.2) : light(c.frill, 0.1))).join('')
  const head = headShade(42, 12, 16) + toothRow(5, (i) => [95.4, 94, 93.6, 93, 91.4][i] + nod, 14, 3.2, 3) + path(tube(hs), 'url(#dh)', OUT, 1.5) + crest + both(eye(92.4 + nod, 32.6, 2.6, 3, '#ffb52a', true, 18) + line(`M${f(88.8 + nod)} 33 Q${f(91 + nod)} 28 ${f(96.6 + nod)} 29.4`, dark(c.skin, 0.5), 2) + `<ellipse cx="${f(97.6 + nod)}" cy="14" rx="0.9" ry="1.5" fill="#15100c"/>`)
  return { defs: dinoDefs(c, 80, 120), body: fan + legs + wing + body + head, shadow: fan + legs + wing + body + head }
}

/** The four-footed plant-eaters: horned (three horns and a frill), armoured (a club tail), plated (a row of plates). */
function planteater(c: Colors, o: Opts, ph: number): Drawn {
  const sw = 6 * wave(ph, 0.2)
  const armoured = o.kind === 'armoured'
  const plated = o.kind === 'plated'
  const st = armoured
    ? mid([[54, 20], [64, 31], [80, 40], [98, 43], [116, 40], [130, 28], [142, 15, 0.2], [156, 9.4, 0.7], [170, 7, 1.2], [184, 5, 1.7]], sw)
    : plated
      ? mid([[44, 7], [54, 12], [68, 22], [84, 27], [102, 32], [118, 31], [132, 21], [146, 12.6, 0.2], [160, 8.4, 0.7], [174, 5.4, 1.2], [190, 2.4, 1.7]], sw)
      : mid([[58, 18], [68, 28], [82, 30], [98, 31], [114, 35], [128, 30], [140, 19, 0.1], [152, 11.4, 0.5], [168, 6.4, 1.1], [186, 1.8, 1.7]], sw)
  const look = { fill: 'url(#dh)', skin: c.skin, claw: '#d8cdb8', pillar: true, toes: 3 }
  const legs = armoured
    ? walking({ root: [72, 74], foot: [60, 62], w: [24, 18] }, { root: [68, 118], foot: [58, 122], w: [30, 18] }, look, ph, 4)
    : plated
      ? walking({ root: [84, 78], foot: [74, 64], w: [20, 15] }, { root: [77, 116], foot: [66, 113], w: [34, 18] }, look, ph, 5)
      : walking({ root: [79, 90], foot: [66, 82], w: [24, 18] }, { root: [75, 120], foot: [64, 118], w: [34, 19] }, look, ph, 5)
  const body = path(tube(st), 'url(#dg)', OUT, 1.8) + blot('d', 'l', 88, 90, 15, 26) + (armoured ? scaleRows(st, c.skin, { rows: 26, n: 7, to: 0.95, w: 1 }) : hide(st, c, { rows: 30, n: 7, bands: 8 })) + blot('d', 'd', 122, 106, 12, 28)
  let on = ''
  let head = ''
  if (armoured) {
    // rings of bony plates, a rim of flat spikes that lengthen at the shoulders, a tail stiff as a club's handle
    const us = [0.1, 0.19, 0.28, 0.37, 0.46, 0.55]
    on += us.map((u) => line(`M${[-0.95, -0.5, 0, 0.5, 0.95].map((v) => at(st, u, v).map(f).join(' ')).join(' L')}`, dark(c.skin, 0.6), 7.6, 'opacity="0.35"')).join('')
    for (const [i, u] of us.entries()) {
      const L = [21, 19, 16, 14, 13, 11][i]
      for (const s of [-1, 1]) { const [x, y] = at(st, u + 0.01, s * 0.9); on += path(`M${f(x)} ${f(y - 7)} Q${f(x + s * L * 0.7)} ${f(y - 5)} ${f(x + s * L)} ${f(y + 5)} Q${f(x + s * L * 0.4)} ${f(y + 7)} ${f(x)} ${f(y + 6)} Z`, c.horn, OUT, 1.2) + line(`M${f(x + s * 2)} ${f(y - 2)} L${f(x + s * L * 0.8)} ${f(y + 3)}`, dark(c.horn, 0.4), 1, 'opacity="0.6"') }
      for (const v of [-0.7, -0.36, 0, 0.36, 0.7]) { const [x, y] = at(st, u, v); const r = 6.4 - Math.abs(v) * 1.6; on += path(`M${f(x - r)} ${f(y)} Q${f(x - r * 0.8)} ${f(y - r * 0.8)} ${f(x)} ${f(y - r * 0.8)} Q${f(x + r * 0.8)} ${f(y - r * 0.8)} ${f(x + r)} ${f(y)} Q${f(x + r * 0.5)} ${f(y + r * 0.8)} ${f(x)} ${f(y + r)} Q${f(x - r * 0.5)} ${f(y + r * 0.8)} ${f(x - r)} ${f(y)} Z`, light(c.frill, 0.1), dark(c.frill, 0.6), 1) + line(`M${f(x)} ${f(y - r * 0.6)} V${f(y + r * 0.7)}`, light(c.frill, 0.55), 1.5, 'opacity="0.8"') }
    }
    on += backPlates(st, c.frill, { from: 0.64, to: 0.92, n: 7, size: 1, wide: 0.7 })
    const e = at(st, 0.99)
    on += path(smooth([[e[0], e[1] - 10], [e[0] + 9, e[1] - 9], [e[0] + 17, e[1] - 1], [e[0] + 11, e[1] + 7], [e[0], e[1] + 9], [e[0] - 11, e[1] + 7], [e[0] - 17, e[1] - 1], [e[0] - 9, e[1] - 9]]), 'url(#ds)', OUT, 1.7) + line(`M${f(e[0])} ${f(e[1] - 8)} V${f(e[1] + 7)}`, dark(c.frill, 0.5), 1.5, 'opacity="0.7"') + `<ellipse cx="${f(e[0] - 7)}" cy="${f(e[1] - 3)}" rx="5" ry="2.8" fill="${light(c.frill, 0.5)}" opacity="0.6"/>`
    const hs = S([[100, 24, 8], [100, 29, 12], [100, 38, 15.4], [100, 47, 20], [100, 56, 19], [100, 63, 9]])
    head = headShade(50, 22, 14) + both(path('M83 54 Q74 54 66 62 Q74 66 86 62 Z', c.horn, OUT, 1.2) + path('M82 46 Q74 42 67 45 Q74 52 82 52 Z', c.horn, OUT, 1.2)) + path(tube(hs), 'url(#dh)', OUT, 1.6) + [[100, 34, 4], [93, 41, 4], [107, 41, 4], [100, 46, 5], [90, 50, 4], [110, 50, 4], [100, 56, 4]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${f(r * 0.86)}" fill="${light(c.frill, 0.12)}" stroke="${dark(c.frill, 0.6)}" stroke-width="1"/><ellipse cx="${f(x - r * 0.3)}" cy="${f(y - r * 0.3)}" rx="${f(r * 0.36)}" ry="${f(r * 0.26)}" fill="#fff" opacity="0.4"/>`).join('') + both(`<ellipse cx="85" cy="42" rx="2.4" ry="2.8" fill="#120d08"/><circle cx="84.4" cy="41" r="0.8" fill="#fff"/><ellipse cx="95.6" cy="27" rx="1.4" ry="1.7" fill="#120d08"/>`)
  } else if (plated) {
    const hs = S([[100, 15, 4], [100, 19, 6], [100, 27, 7], [100, 35, 9.4], [100, 43, 9], [100, 51, 7]])
    head = headShade(36, 10, 14) + path(tube(hs), 'url(#dh)', OUT, 1.5) + scaleRows(hs, c.skin, { rows: 6, n: 4, from: 0.35, to: 0.95, w: 0.9 }) + both(`<ellipse cx="92.6" cy="32" rx="2" ry="2.4" fill="#120d08"/><circle cx="92" cy="31.2" r="0.7" fill="#fff"/><ellipse cx="97.4" cy="17.4" rx="0.9" ry="1.3" fill="#120d08"/>`) + line('M95.4 21.4 Q100 23.6 104.6 21.4', dark(c.skin, 0.5), 1.2)
    // two rows of kite plates leaning out in turn, biggest over the hips, then four long tail spikes
    const n = 15
    for (let i = n - 1; i >= 0; i--) {
      const u = 0.08 + i * 0.049
      const [x, y] = at(st, u)
      const r = 5 + 14 * Math.pow(Math.sin(Math.PI * Math.min(1, (i + 1) / (n + 0.6))), 1.3)
      const k = i % 2 ? 1 : -1
      const [bx, ax] = [x + k * 1.6, x + k * r * 1.32]
      const plate = `M${f(bx)} ${f(y - r * 0.56)} L${f(x + k * r * 0.6)} ${f(y - r * 0.62)} L${f(ax)} ${f(y + r * 0.28)} L${f(x + k * r * 0.56)} ${f(y + r * 0.66)} L${f(bx)} ${f(y + r * 0.5)} Z`
      on += `<path d="${plate}" transform="translate(3 4)" fill="#0b0806" opacity="0.28"/>` + path(plate, c.frill, OUT, 1.4) + path(`M${f(bx)} ${f(y - r * 0.56)} L${f(x + k * r * 0.6)} ${f(y - r * 0.62)} L${f(ax)} ${f(y + r * 0.28)} L${f(bx)} ${f(y)} Z`, light(c.frill, 0.32), 'none', 0, 'opacity="0.6"') + line(`M${f(bx)} ${f(y)} L${f(ax - k * 2)} ${f(y + r * 0.24)} M${f(x + k * r * 0.35)} ${f(y + 0.6)} l${f(k * r * 0.3)} ${f(-r * 0.32)} M${f(x + k * r * 0.35)} ${f(y + 0.6)} l${f(k * r * 0.24)} ${f(r * 0.34)}`, dark(c.frill, 0.5), 1.1, 'opacity="0.7"')
    }
    for (const u of [0.96, 0.89]) for (const k of [-1, 1]) { const [x, y] = at(st, u); on += path(taper([[x, y], [x + k * 9, y - 1], [x + k * 17, y + 3], [x + k * 25, y + 10]], 6, 0.8), c.horn, OUT, 1.1) }
  } else {
    // a shield of a frill with bosses round its rim, two long brow horns and a short one over the beak
    const rim = Array.from({ length: 19 }, (_, i): Pt => { const a = Math.PI * (-0.02 + (1.04 * i) / 18); return [100 + Math.cos(a) * 40, 50 + Math.sin(a) * 33] })
    const boss = rim.map(([x, y], i) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="4.6" ry="4" fill="${i % 2 ? c.horn : dark(c.horn, 0.12)}" stroke="${OUT}" stroke-width="1.1"/>`).join('')
    const shield = path(`M88 32 L${rim.slice().reverse().map((p) => p.map(f).join(' ')).join(' L')} L112 32 Z`, 'url(#ds)', OUT, 1.7)
    const rays = both(line('M92 60 Q84 72 82 78 M88 56 Q76 64 70 70 M86 50 Q74 54 64 56', dark(c.frill, 0.5), 2, 'opacity="0.55"') + `<ellipse cx="78" cy="66" rx="7" ry="8.6" fill="${c.mark}" opacity="0.5" transform="rotate(36 78 66)"/><ellipse cx="78" cy="66" rx="3.6" ry="4.6" fill="${light(c.frill, 0.35)}" opacity="0.8" transform="rotate(36 78 66)"/>`) + line('M100 60 V80', dark(c.frill, 0.5), 2, 'opacity="0.55"')
    const hs = S([[100, 9, 3.4], [100, 14, 6.6], [100, 22, 9.4], [100, 31, 12], [100, 41, 16.4], [100, 51, 15], [100, 60, 7]])
    const horn = both(path(taper([[90, 44], [83, 34], [80, 20], [85, 3]], 10, 1.2), c.horn, OUT, 1.3) + line('M85.6 40 l6.4 -3.4 M83 34 l6.4 -2.6 M81.4 28 l5.6 -1.8', dark(c.horn, 0.45), 1.1, 'opacity="0.7"') + line('M83.6 32 Q80.6 20 84 8', '#fff', 1.4, 'opacity="0.5"'))
    head = `<ellipse cx="104" cy="60" rx="42" ry="28" fill="#0b0806" opacity="0.32"/>` + boss + shield + rays + path('M93.4 22 Q94 10 100 4 Q106 10 106.6 22 Z', dark(c.horn, 0.25), OUT, 1.3) + path(tube(hs), 'url(#dh)', OUT, 1.7) + scaleRows(hs, c.skin, { rows: 7, n: 5, from: 0.35, to: 0.95, w: 1 }) + path('M94.6 18 Q95 9 100 4 Q105 9 105.4 18 Q100 22 94.6 18 Z', dark(c.horn, 0.25), OUT, 1.2) + both(`<ellipse cx="86" cy="38" rx="2.6" ry="3" fill="#120d08"/><circle cx="85.4" cy="37" r="0.9" fill="#fff"/><ellipse cx="95.4" cy="21" rx="1.2" ry="1.8" fill="#120d08"/>`) + horn + path(taper([[100, 32], [100, 27], [100, 21], [100, 13]], 8, 1.2), c.horn, OUT, 1.2)
  }
  const spine = !armoured && !plated ? backPlates(st, dark(c.skin, 0.14), { from: 0.12, to: 0.96, n: 18, size: 0.6 }) : ''
  return { defs: dinoDefs(c, 64, 136), body: legs + body + spine + (plated ? head + on : on + head), shadow: legs + path(tube(st), OUT) + on + head }
}

/** A long-neck: a huge barrel of a body on pillar legs between a swaying neck and a whip of a tail. */
function longneck(c: Colors, _o: Opts, ph: number): Drawn {
  const sw = 6 * wave(ph, 0.2)
  const nk = 5 * wave(ph)
  const st: Station[] = [[108 + nk, 17, 5], [107 + nk, 24, 6], [103 + nk * 0.9, 34, 7], [98 + nk * 0.6, 47, 8.6], [97 + nk * 0.3, 60, 12], [100, 72, 21], [100, 86, 30], [100, 102, 33], [100, 118, 31], [100, 132, 21], [99 + sw * 0.2, 144, 12.6], [95 + sw * 0.6, 158, 7.4], [95 + sw * 1.2, 174, 4], [103 + sw * 2, 194, 1.2]]
  const legs = walking({ root: [80, 84], foot: [69, 71], w: [26, 20] }, { root: [77, 121], foot: [66, 119], w: [34, 21] }, { fill: 'url(#dh)', skin: c.skin, claw: '#d8cdb8', pillar: true, toes: 3 }, ph, 6)
  const body = path(tube(st), 'url(#dg)', OUT, 1.8) + blot('d', 'l', 88, 92, 15, 26) + scaleRows(st, c.skin, { rows: 42, n: 7, from: 0.08, to: 0.95, w: 1 }) + bands(st, 10, 0.36, 0.052, 6.4, c.mark) + blot('d', 'd', 122, 108, 12, 26) + backPlates(st, c.frill, { from: 0.1, to: 0.96, n: 34, size: 0.74 })
  const X = 108 + nk
  const hs: Station[] = [[X + 1, 3, 4.4], [X + 1, 7, 7], [X + 0.6, 13, 7.4], [X, 20, 8.4], [X - 0.6, 26, 6], [X - 1, 31, 3]]
  const head = `<ellipse cx="${f(X + 2)}" cy="20" rx="8" ry="11" fill="#0b0806" opacity="0.3"/>` + path(tube(hs), 'url(#dh)', OUT, 1.5) + [-1, 1].map((s) => `<ellipse cx="${f(X + s * 6.8)}" cy="17" rx="1.9" ry="2.4" fill="#120d08"/><circle cx="${f(X + s * 6.8 - 0.5)}" cy="16.2" r="0.7" fill="#fff"/><ellipse cx="${f(X + 0.6 + s * 2.4)}" cy="11.4" rx="1" ry="1.5" fill="#120d08"/>`).join('') + line(`M${f(X - 4.6)} 7.6 Q${f(X + 1)} 10 ${f(X + 6.6)} 7.6`, dark(c.skin, 0.5), 1.1)
  return { defs: dinoDefs(c, 68, 132), body: legs + body + head, shadow: legs + path(tube(st), OUT) + head }
}

/** A pteranodon gliding: leather wings on one long finger each, a furred body, a long beak and a crest sweeping back. */
function pteranodon(c: Colors, _o: Opts, ph: number): Drawn {
  const fl = 5 * wave(ph)
  const tip: Pt = [2, 96 + fl]
  const wrist: Pt = [50, 56 + fl]
  const skin = `M92 78 Q72 ${f(66 + fl * 0.6)} ${wrist.map(f).join(' ')} Q20 ${f(68 + fl)} ${tip.map(f).join(' ')} Q30 ${f(92 + fl)} 46 ${f(108 + fl * 0.7)} Q64 ${f(110 + fl * 0.4)} 74 126 Q84 126 94 134 Z`
  const wing =
    path(skin, 'url(#ds)', OUT, 1.6) +
    line(`M${wrist.map(f).join(' ')} Q44 ${f(82 + fl)} 47 ${f(106 + fl * 0.7)} M58 ${f(60 + fl)} Q64 ${f(92 + fl * 0.5)} 75 124 M74 ${f(68 + fl * 0.6)} Q82 98 90 128 M${f(wrist[0] - 8)} ${f(61 + fl)} Q28 ${f(80 + fl)} 28 ${f(92 + fl)}`, dark(c.frill, 0.42), 1.5, 'opacity="0.6"') +
    line(`M70 ${f(76 + fl * 0.5)} Q58 ${f(70 + fl)} 44 ${f(70 + fl)}`, light(c.frill, 0.5), 5, 'opacity="0.3"') +
    path(taper([[94, 84], [80, 72], [66, 64 + fl * 0.7], wrist], 13, 7), 'url(#dh)', OUT, 1.4) + path(taper([wrist, [32, 58 + fl], [16, 72 + fl], tip], 7, 1.2), 'url(#dh)', OUT, 1.3) +
    [[-7, -8], [-1, -11], [5, -9]].map(([x, y]) => path(taper([[wrist[0], wrist[1]], [wrist[0] + x * 0.5, wrist[1] + y * 0.5], [wrist[0] + x * 0.9, wrist[1] + y * 0.8], [wrist[0] + x * 0.8, wrist[1] + y * 1.3]], 4, 0.8), '#2a221a', OUT, 0.7)).join('') + `<circle cx="${f(wrist[0])}" cy="${f(wrist[1])}" r="4.6" fill="url(#dh)" stroke="${OUT}" stroke-width="1.1"/>`
  const legs = both(path(taper([[95, 124], [88, 134], [86, 142], [88, 152]], 8, 3), 'url(#dh)', OUT, 1.1) + [-0.7, 0, 0.7].map((a) => line(`M88 151 l${f(a * 5)} 7`, '#2a221a', 1.8)).join(''))
  const st = S([[100, 60, 8], [100, 70, 14], [100, 84, 17], [100, 100, 14], [100, 118, 10], [100, 132, 6], [100, 142, 1.6]])
  const body = path(tube(st, { jag: 1.6, seed: 3 }), 'url(#dg)', OUT, 1.6) + furStrokes(furPoints(st, 80, 5, { fan: 1 }), 7, dark(c.skin, 0.5), 1.1, 0.6) + furStrokes(furPoints(st, 30, 8, { fan: 1 }).filter((q) => q.v < 0.1), 6, light(c.skin, 0.5), 1, 0.55)
  const hs = S([[100, 2, 1.2], [100, 14, 3.2], [100, 28, 5.4], [100, 38, 8], [100, 48, 9.4], [100, 57, 7], [100, 64, 4]])
  const head = headShade(52, 11, 14) + path(tube(hs), 'url(#dh)', OUT, 1.5) + path(tube(S([[100, 2, 1], [100, 14, 2.6], [100, 28, 4], [100, 36, 3]])), light(c.horn, 0.05), 'none', 0, 'opacity="0.55"') + line('M100 6 V36', dark(c.skin, 0.5), 1.2, 'opacity="0.7"') + path('M95.6 38 Q100 33 104.4 38 Q106 52 109 66 Q111 78 116 90 Q104 82 99.6 68 Q96 54 95.6 38 Z', c.mark, OUT, 1.5) + line('M100 40 Q102 60 111 82', light(c.mark, 0.4), 1.8, 'opacity="0.7"') + both(eye(92.4, 44, 2.2, 2.6, '#ffb52a', true, 12))
  return { defs: dinoDefs(c, 83, 117), body: legs + both(wing) + body + head, shadow: legs + both(wing) + body + head }
}

export const DINO_KINDS = ['tyrant', 'spinosaur', 'sailback', 'raptor', 'horned', 'armoured', 'plated', 'longneck', 'pteranodon'] as const
export const DINO_SLOTS = { skin: 'Hide', mark: 'Bands and crest', frill: 'Frill, sail, plates, feathers or wing skin', horn: 'Horns and spikes' }
export const DINO_PRESETS: Record<string, Colors> = {
  tyrant: { skin: '#7a6a3a', mark: '#33291a', frill: '#a8462a', horn: '#e8dcc0' },
  sailback: { skin: '#7a5a3a', mark: '#3a2418', frill: '#c0562e', horn: '#e8dcc0' },
  raptor: { skin: '#8a6a44', mark: '#2e241a', frill: '#3a7a8a', horn: '#e8dcc0' },
  horned: { skin: '#7e8462', mark: '#4a3a2a', frill: '#b0744a', horn: '#eee4cc' },
  armoured: { skin: '#7a6248', mark: '#3a2c20', frill: '#8e7858', horn: '#e0d2b0' },
  plated: { skin: '#5e7448', mark: '#33402a', frill: '#c0703a', horn: '#e8dcc0' },
  longneck: { skin: '#6e7f86', mark: '#46545a', frill: '#8a9aa0', horn: '#e8dcc0' },
  pteranodon: { skin: '#a88a62', mark: '#c04a2a', frill: '#c8a87a', horn: '#e8dcc0' },
  jungle: { skin: '#4a7a3e', mark: '#1e3a1e', frill: '#c8b03a', horn: '#e8dcc0' },
  bone: { skin: '#dcd2b8', mark: '#8a7f68', frill: '#b8ac90', horn: '#f4eedc' }
}
export const dinoPreset = (o: Opts): string => (o.kind === 'spinosaur' ? 'tyrant' : o.kind === 'sailback' ? 'sailback' : String(o.kind))

export function drawDinosaur(c: Colors, o: Opts, phase: number): Drawn {
  if (o.kind === 'sailback') return sailback(c, phase)
  if (o.kind === 'raptor') return raptor(c, o, phase)
  if (o.kind === 'horned' || o.kind === 'armoured' || o.kind === 'plated') return planteater(c, o, phase)
  if (o.kind === 'longneck') return longneck(c, o, phase)
  if (o.kind === 'pteranodon') return pteranodon(c, o, phase)
  return rex(c, o, phase)
}
