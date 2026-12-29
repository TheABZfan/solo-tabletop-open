/**
 * Wild and fey folk seen from above: medusas, harpies, hags, dryads, water nymphs and satyrs. All original.
 */

import { isLying } from './pose'
import { bruteArms, fist } from './brute'
import { OUT, TAU, both, dark, f, light, line, mirror, mix, path, radial, taper, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { at, furPoints, furStrokes, smooth, tube, type Station } from './furKit'
import { featherWing } from './celestials'
import { drawPerson, PEOPLE_PRESETS } from './people'
import { vol } from './volume'

const S = (p: [number, number, number][]): Station[] => p
/** The people drawing is small in its box; these fill theirs. */
const big = (x: string): string => `<g transform="translate(100 104) scale(1.36) translate(-100 -98)">${x}</g>`

/** Shoulders and back of someone slight, from straight above, about 0.62 as deep as they are wide. */
const shoulders = (w: number, y = 100): Station[] => S([[100, y - 15, w * 0.42], [100, y - 11, w * 0.84], [100, y - 2, w], [100, y + 8, w * 0.86], [100, y + 16, w * 0.55], [100, y + 20, w * 0.16]])

/** What shows of a face from above, ahead of the hair at y: brow, nose, lashes, a gleam of eyes under them. */
const brow = (c: Colors, y: number, iris: string, o: { nose?: number; w?: number } = {}): string => {
  const { nose = 5, w = 14 } = o
  return (
    path(`M${100 - w} ${y + 8} Q${100 - w} ${y - 4} 100 ${y - 6} Q${100 + w} ${y - 4} ${100 + w} ${y + 8} Z`, c.skin, OUT, 1.3) +
    path(`M96.6 ${y - 4} Q96.4 ${f(y - 5 - nose)} 100 ${f(y - 6 - nose)} Q103.6 ${f(y - 5 - nose)} 103.4 ${y - 4} Z`, light(c.skin, 0.1), OUT, 1.1) +
    both(`<ellipse cx="${f(100 - w * 0.55)}" cy="${f(y - 3)}" rx="3.4" ry="1.9" fill="${iris}" stroke="${OUT}" stroke-width="0.9"/>` + line(`M${f(100 - w * 0.86)} ${y - 1} Q${f(100 - w * 0.55)} ${f(y - 3.4)} ${f(100 - w * 0.2)} ${f(y - 1)}`, dark(c.hair, 0.3), 2))
  )
}

/** Hair seen from above: locks fanning from the crown at (100, y), sweeping back over the neck. */
function locks(c: Colors, y: number, ph: number, o: { n?: number; long: number; r?: number; wild?: number; w?: number; seed?: number }): string {
  const { n = 15, long, r = 17, wild = 0.2, w = 9, seed = 3 } = o
  let s = ''
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(a - (n - 1) / 2) - Math.abs(b - (n - 1) / 2))
  for (const i of order) {
    const u = i / (n - 1)
    const a = Math.PI * (-0.06 + 1.12 * u)
    const k = 0.5 + 0.5 * Math.sin(seed + i * 2.7)
    const L = r + (long - r) * Math.pow(Math.max(0, Math.sin(Math.PI * (0.04 + 0.92 * u))), 0.8) * (0.76 + 0.24 * k)
    const q = 3 * wave(ph, i * 0.13) + (k - 0.5) * wild * 40
    const at0 = (t: number, side: number): Pt => [100 + Math.cos(a) * (t < 0.5 ? r * 2 * t : r + (L * 0.62 - r) * (t - 0.5) * 2) - Math.sin(a) * side, y + Math.sin(a) * L * t + Math.cos(a) * side]
    s += path(taper([at0(0.1, 0), at0(0.45, 2 + q * 0.3), at0(0.75, -3 + q), at0(1, q * 0.8)], w, 1.4), i % 3 === 0 ? dark(c.hair, 0.22) : i % 3 === 1 ? c.hair : light(c.hair, 0.12), OUT, 1)
  }
  const cap = path(`M${100 - r} ${y + 1} Q${100 - r} ${y - r + 1} 100 ${y - r + 1} Q${100 + r} ${y - r + 1} ${100 + r} ${y + 1} Q${100 + r * 0.86} ${y + r * 0.9} 100 ${y + r * 0.96} Q${100 - r * 0.86} ${y + r * 0.9} ${100 - r} ${y + 1} Z`, 'url(#nh)', 'none', 0)
  let comb = ''
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + 0.2; comb += `M${f(100 + Math.cos(a) * 3)} ${f(y + Math.sin(a) * 3)} Q${f(100 + Math.cos(a + 0.25) * r * 0.6)} ${f(y + Math.sin(a + 0.25) * r * 0.6)} ${f(100 + Math.cos(a) * r * 0.94)} ${f(y + Math.sin(a) * r * 0.92)}` }
  return s + cap + line(comb, dark(c.hair, 0.45), 1.2, 'opacity="0.6"') + `<ellipse cx="94" cy="${y - 6}" rx="6" ry="4" fill="${light(c.hair, 0.6)}" opacity="0.35"/>` + line(`M${100 - r} ${y + 1} Q${100 - r} ${y - r + 1} 100 ${y - r + 1} Q${100 + r} ${y - r + 1} ${100 + r} ${y + 1}`, OUT, 1.3)
}
const headShade = (y: number, r = 18): string => `<ellipse cx="102" cy="${y + 6}" rx="${r}" ry="${r}" fill="#0b0806" opacity="0.32"/>`
const skins = (c: Colors): string => radial('nk', c.skin, { lift: 0.3, drop: 0.42 }) + radial('ng', c.cloth, { lift: 0.25 }) + radial('nh', c.hair, { lift: 0.32, drop: 0.45 })
/** Slender arms reaching ahead, with bare hands, closed. */
const slimArms = (c: Colors, ph: number, o: { sh: Pt; elbow: Pt; hand: Pt; k?: number; fill?: string; skin?: string; end?: string; on?: (e: Pt, h: Pt, s: Pt) => string }): string => bruteArms({ fill: o.fill ?? 'url(#nk)', skin: o.skin ?? c.skin, claw: '#efe6cf', sh: o.sh, elbow: o.elbow, hand: o.hand, w: [17 * (o.k ?? 1), 12 * (o.k ?? 1), 8.6 * (o.k ?? 1)], end: o.end ?? `<g transform="rotate(8)">${fist(o.fill ?? 'url(#nk)', c.skin, 6.6 * (o.k ?? 1))}</g>`, over: true, ahead: 6, on: o.on }, ph)

/** A harpy on the wing: a woman's bare shoulders and streaming hair, wings for arms, feathered hips and raking talons. */
function harpy(c: Colors, ph: number): Drawn {
  const k = 0.08 * wave(ph)
  const wings = both(featherWing({ sh: [84, 88], ang: Math.PI + 0.5 + k, len: 54, fill: c.wing, shade: dark(c.wing, 0.24), edge: c.skin, n: 13 }) + path(taper([[90, 92], [80, 86], [72, 78], [62, 70 - k * 30]], 17, 8), 'url(#nk)', OUT, 1.4) + [0, 1, 2, 3].map((i) => path(taper([[80 - i * 6, 84 - i * 4.4], [76 - i * 6, 90 - i * 4], [73 - i * 6, 94 - i * 4], [71 - i * 6, 99 - i * 4]], 7, 1.6), i % 2 ? c.wing : light(c.wing, 0.18), OUT, 0.8)).join(''))
  let tail = ''
  for (const a of [-0.62, 0.62, -0.36, 0.36, -0.12, 0.12]) tail += path(taper([[100 + a * 8, 126], [100 + a * 20, 144], [100 + a * 34, 160], [100 + a * 46, 178 - Math.abs(a) * 16]], 14, 6), Math.abs(a) < 0.2 ? c.wing : dark(c.wing, 0.18), OUT, 1) + line(`M${f(100 + a * 14)} 138 L${f(100 + a * 42)} ${f(172 - Math.abs(a) * 16)}`, dark(c.wing, 0.5), 1, 'opacity="0.6"')
  // legs drawn up behind, talons spread
  const leg = path(taper([[91, 122], [78, 128], [72, 136], [72, 146]], 17, 8), c.wing, OUT, 1.3) + path(taper([[72, 143], [71, 149], [70, 153], [70, 157]], 6, 4.6), '#d8a63a', OUT, 1.1) + [-0.8, 0, 0.8].map((a) => path(taper([[70 + a * 3, 156], [70 + a * 7, 161], [70 + a * 9, 165], [70 + a * 8, 171]], 4.4, 0.8), '#2a221a', OUT, 0.8)).join('')
  const body = path(tube(S([[100, 80, 12], [100, 87, 22], [100, 97, 20], [100, 108, 16], [100, 118, 18], [100, 128, 15], [100, 138, 6]])), 'url(#hb)', OUT, 1.6) + line('M100 88 V110 M90 90 Q86 98 91 104 M110 90 Q114 98 109 104', dark(c.skin, 0.4), 1.5, 'opacity="0.5"')
  let down = ''
  for (let r = 3; r >= 0; r--) for (let i = 0; i < 6 - (r % 2); i++) { const v = -1 + (2 * i) / (5 - (r % 2)); down += path(`M${f(96 + v * 14)} ${109 + r * 7} Q${f(95 + v * 16)} ${121 + r * 7} ${f(100 + v * 16)} ${124 + r * 6.4} Q${f(105 + v * 16)} ${121 + r * 7} ${f(104 + v * 14)} ${109 + r * 7} Z`, (i + r) % 2 ? c.wing : light(c.wing, 0.16), dark(c.wing, 0.6), 0.9) }
  const crest = [-2, -1, 0, 1, 2].map((q) => path(taper([[100 + q * 4, 74], [100 + q * 9, 78], [100 + q * 13, 84], [100 + q * 16 + 3 * wave(ph, q * 0.2), 94 - Math.abs(q) * 3]], 6, 1.4), q % 2 ? c.wing : light(c.wing, 0.25), OUT, 0.9)).join('')
  const head = headShade(74) + brow(c, 64, '#ffd84a', { nose: 6.4 }) + locks(c, 74, ph, { long: 50, wild: 0.5, n: 17 }) + crest
  return { defs: vol('hb', c.skin, 78, 122) + skins(c), body: tail + both(leg) + wings + body + down + head, shadow: tail + both(leg) + wings + body + locks(c, 74, ph, { long: 50, wild: 0.5, n: 17 }) }
}

/** A medusa: a gowned archer from above, her whole head a nest of snakes. */
function medusa(c: Colors, o: Opts, ph: number): Drawn {
  const p = { ...PEOPLE_PRESETS.leather, armour: c.cloth, trim: c.wing, skin: c.skin, cloak: dark(c.cloth, 0.3), hair: c.hair }
  const b = drawPerson(p, { armour: 'dress', weapon: o.weapon === false ? 'none' : 'bow', cloak: 'none', helm: 'none', hair: 'bald', build: 'skinny', figure: 'woman', beard: 'none' }, ph)
  const snake = (i: number, n: number, L: number, w: number, a: number): string => {
    const q = 4 * wave(ph, i * 0.23)
    const s = i % 2 ? 1 : -1
    const at0 = (t: number, side: number): Pt => [100 + Math.cos(a) * (3 + L * t) - Math.sin(a) * side, 99 + Math.sin(a) * (3 + L * t) * 0.96 + Math.cos(a) * side]
    const st: Station[] = [[...at0(0, 0), w * 0.42], [...at0(0.24, s * 2.6 + q * 0.3), w * 0.52], [...at0(0.48, -s * 3.4 - q * 0.5), w * 0.52], [...at0(0.72, s * 3.6 + q * 0.7), w * 0.46], [...at0(0.88, s * 1.4 + q), w * 0.36]]
    const e = at0(1, -s * 1.6 + q)
    const z = st[4]
    const d = Math.atan2(e[1] - z[1], e[0] - z[0])
    const g = i % 3 === 0 ? dark(c.hair, 0.16) : i % 3 === 1 ? c.hair : light(c.hair, 0.2)
    const spots = [0.2, 0.36, 0.52, 0.68, 0.84].map((t) => { const [x, y] = at(st, t); return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(w * 0.13)}" fill="${c.wing}" opacity="0.5"/>` }).join('')
    return path(tube(st), g, OUT, 1.1) + spots + `<g transform="translate(${f(e[0])} ${f(e[1])}) rotate(${f((d * 180) / Math.PI)})">` + (wave(ph, i * 0.31) > 0.3 ? line('M4 0 L8 0 L10 -1.6 M8 0 L10 1.6', '#d8344a', 0.9) : '') + path('M-4 -2 Q-1 -4.4 2.4 -2.8 Q5.4 -1 5.4 0 Q5.4 1 2.4 2.8 Q-1 4.4 -4 2 Z', light(g, 0.12), OUT, 1) + `<circle cx="1" cy="-2" r="0.95" fill="#ffe04a"/><circle cx="1" cy="2" r="0.95" fill="#ffe04a"/></g>`
  }
  const crown = headShade(99, 14) + `<ellipse cx="100" cy="99" rx="13" ry="13.4" fill="${dark(c.hair, 0.35)}" stroke="${OUT}" stroke-width="1.2"/>`
  const face = path('M89 92 Q89 83.4 100 82 Q111 83.4 111 92 Z', c.skin, OUT, 1.1) + path('M97.4 84 Q97.4 78.4 100 77.6 Q102.6 78.4 102.6 84 Z', light(c.skin, 0.1), OUT, 0.9) + both(`<ellipse cx="94" cy="86.4" rx="4.4" ry="2.8" fill="#ffe04a" opacity="0.4"/><ellipse cx="94" cy="86" rx="2.8" ry="1.7" fill="#ffe04a" stroke="${OUT}" stroke-width="0.8"/>`)
  let nest = ''
  for (let i = 0; i < 13; i++) nest += snake(i, 13, 20 + 3 * Math.sin(i * 2.3) + (i > 2 && i < 10 ? 4 : 0), 5.2, -0.18 * Math.PI + (i / 12) * Math.PI * 1.36)
  for (let i = 0; i < 6; i++) nest += snake(i + 20, 6, 9, 4.8, 0.05 * Math.PI + (i / 5) * Math.PI * 0.9 + 0.1)
  nest += snake(31, 2, 8, 4.8, -Math.PI * 0.86) + snake(32, 2, 8, 4.8, -Math.PI * 0.14)
  // on the ground she is a person at full length, her head ahead of her shoulders
  if (isLying()) { const h = `<g transform="translate(0 -39) rotate(-14 100 98)">${crown + face + nest}</g>`; return { defs: b.defs, body: big(b.body + h), shadow: big(b.body + h) } }
  // a pleated gown spreading behind her, bare shoulders, a gold collar and arm rings
  const sw = 1.6 * wave(ph)
  const pleats = Array.from({ length: 13 }, (_, i): Pt => { const t = i / 12; return [138 - 76 * t + sw, 124 + 17 * Math.sin(t * Math.PI) + (i % 2 ? 3 : -1.5)] })
  const gown = path(`M131 100 Q138 112 ${f(pleats[0][0])} ${f(pleats[0][1])} ${pleats.slice(1).map((p) => `L${f(p[0])} ${f(p[1])}`).join(' ')} Q62 112 69 100 Z`, 'url(#ng)', OUT, 1.4) + line(pleats.slice(1, -1).map((p) => `M${f(100 + (p[0] - 100) * 0.62)} 112 L${f(p[0])} ${f(p[1])}`).join(''), dark(c.cloth, 0.5), 1.3, 'opacity="0.6"') + line(`M${pleats.map((p) => `${f(100 + (p[0] - 100) * 0.95)} ${f(p[1] - 5)}`).join(' L')}`, c.wing, 1.8)
  const chest = path(tube(shoulders(32, 101)), 'url(#nk)', OUT, 1.5) + path('M70 104 Q100 98 130 104 Q124 121 100 123 Q76 121 70 104 Z', 'url(#ng)', OUT, 1.3) + line('M71 105 Q100 99 129 105', c.wing, 2) + both(line('M75 92 Q70 98 72 104', c.wing, 2.4))
  return { defs: b.defs + skins(c), body: big(gown + b.body + chest + crown + face + nest), shadow: big(gown + b.body + chest + crown + nest) }
}

/** A hag: a humped back under a frayed shawl, long thin arms and claws, lank hair hung with bones, a hooked nose. */
function hag(c: Colors, ph: number): Drawn {
  const sw = 3 * wave(ph)
  const r = (i: number): number => ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1
  let hem = ''
  for (let i = 0; i <= 18; i++) { const t = i / 18; hem += ` L${f(140 - 80 * t + sw * 0.4)} ${f(128 + 19 * Math.sin(t * Math.PI) + (i % 2 ? 7 : -3) + r(i) * 5)}` }
  const skirt = path(`M138 98 Q146 112 140 128${hem} Q54 112 62 98 Z`, 'url(#ng)', OUT, 1.6) + line(`M78 112 Q74 128 ${f(76 + sw)} 142 M92 116 L${f(91 + sw)} 150 M109 116 L${f(110 + sw)} 150 M123 112 Q127 126 ${f(125 + sw)} 142`, dark(c.cloth, 0.5), 1.8, 'opacity="0.6"') + path('M108 128 l12 -2 l1 12 l-11 2 Z', light(c.cloth, 0.2), dark(c.cloth, 0.5), 1.1, 'stroke-dasharray="2 1.6"')
  const sleeve = (e: Pt, _h: Pt, s: Pt): string => path(taper([[s[0] + 3, s[1]], [s[0] - 6, s[1] - 2], [e[0] + 2, e[1] + 8], [e[0] + 0.6, e[1] - 6]], 22, 15), 'url(#ng)', OUT, 1.4) + path(`M${f(e[0] - 8)} ${f(e[1] - 3)} l2 -7 l4 5 l3 -7 l3 7 l4 -4 l1 7 Z`, 'url(#ng)', OUT, 1)
  const claw = `<g transform="rotate(10)">${fist('url(#nk)', c.skin, 8, { claw: '#2a2218', nail: 8 })}</g>`
  const arms = slimArms(c, ph, { sh: [68, 98], elbow: [46, 88], hand: [52, 62], end: claw, on: sleeve })
  // the shawl over the hump: folds, a frayed fringe, a clasp of bone
  let fringe = ''
  for (let i = 0; i <= 22; i++) { const t = i / 22; const a = Math.PI * (0.02 + 0.96 * t); const [x, y] = [100 + Math.cos(a) * 45, 100 + Math.sin(a) * 27]; fringe += `M${f(x)} ${f(y)} l${f(Math.cos(a) * 5 + sw * 0.3)} ${f(Math.sin(a) * 5 + 7 + r(i) * 4)}` }
  const shawl = line(fringe, OUT, 3.4) + line(fringe, light(c.wing, 0.1), 1.8) + path(tube(S([[100, 80, 24], [100, 87, 42], [100, 98, 47], [100, 111, 42], [100, 122, 28], [100, 129, 9]])), 'url(#ns)', OUT, 1.7) + line('M64 100 Q80 114 100 116 Q120 114 136 100 M72 110 Q86 121 100 122 Q114 121 128 110', dark(c.wing, 0.45), 1.8, 'opacity="0.6"') + line('M60 94 Q80 107 100 108 Q112 108 122 105', light(c.wing, 0.4), 1.5, 'opacity="0.45"') + `<ellipse cx="88" cy="104" rx="20" ry="11" fill="#fff4d8" opacity="0.12"/>`
  const bones = [[84, 110], [117, 113], [103, 122]].map(([x, y], i) => `<g transform="translate(${x} ${y}) rotate(${[24, -30, 5][i]})">` + line('M0 -6 V6', OUT, 4.4) + line('M0 -6 V6', '#efe6cf', 2.6) + `<circle cx="-1.6" cy="-6.6" r="1.8" fill="#efe6cf" stroke="${OUT}" stroke-width="0.6"/><circle cx="1.6" cy="-6.6" r="1.8" fill="#efe6cf" stroke="${OUT}" stroke-width="0.6"/><circle cx="-1.6" cy="6.6" r="1.8" fill="#efe6cf" stroke="${OUT}" stroke-width="0.6"/><circle cx="1.6" cy="6.6" r="1.8" fill="#efe6cf" stroke="${OUT}" stroke-width="0.6"/></g>`).join('')
  const nose = path('M95.6 74 Q95.4 67 97.4 62 Q99.4 57 102 58.4 Q103.4 60.4 101.8 62 Q104.4 67 104.4 74 Z', light(c.skin, 0.08), OUT, 1.3) + line('M98.4 72 Q97.8 67 99.4 62.4', light(c.skin, 0.5), 1.4, 'opacity="0.6"') + `<circle cx="103" cy="66" r="1.8" fill="${dark(c.skin, 0.35)}" stroke="${OUT}" stroke-width="0.5"/>`
  const ears = both(path('M86 84 Q74 78 70 70 Q80 72 88 78 Z', c.skin, OUT, 1.2))
  const head = headShade(88) + ears + brow(c, 78, '#d8f03a', { nose: 0 }) + nose + locks(c, 88, ph, { long: 44, wild: 0.7, n: 19, w: 7, seed: 5 }) + bones
  return { defs: skins(c) + radial('ns', c.wing, { lift: 0.24, drop: 0.45 }), body: skirt + arms + shawl + head, shadow: skirt + arms + shawl }
}

/** A dryad (hair and gown of leaves, twigs growing from her brow) or a water nymph (hair and gown of running water). */
function nymph(c: Colors, water: boolean, ph: number): Drawn {
  const leafAt = (x: number, y: number, a: number, r: number, col: string): string => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(a)})">` + path(`M0 0 C${f(r * 0.3)} ${f(-r * 0.7)} ${f(r * 1.1)} ${f(-r * 0.6)} ${f(r * 1.8)} 0 C${f(r * 1.1)} ${f(r * 0.6)} ${f(r * 0.3)} ${f(r * 0.7)} 0 0 Z`, col, OUT, 1) + line(`M0 0 L${f(r * 1.5)} 0 M${f(r * 0.5)} 0 l${f(r * 0.3)} ${f(-r * 0.3)} M${f(r * 0.5)} 0 l${f(r * 0.3)} ${f(r * 0.3)} M${f(r * 0.9)} 0 l${f(r * 0.3)} ${f(-r * 0.24)} M${f(r * 0.9)} 0 l${f(r * 0.3)} ${f(r * 0.24)}`, dark(col, 0.45), 0.8, 'opacity="0.7"') + '</g>'
  let gown = ''
  let under = ''
  if (water) {
    // three skirts of water, one over the other, running out from her
    const ring = (rx: number, ry: number, n: number, amp: number, off: number): string => smooth(Array.from({ length: n * 2 }, (_, i): Pt => { const a = (i / (n * 2)) * TAU + 0.1; const k = 1 + (i % 2 ? amp : -amp) + 0.03 * wave(ph, off + i * 0.11); return [100 + Math.cos(a) * rx * k, 110 + Math.sin(a) * ry * k] }))
    gown = [[52, 45, 13, 0.06, 0, 0], [41, 35, 11, 0.06, 0.3, 0.16], [30, 25, 9, 0.05, 0.6, 0.32]].map(([rx, ry, n, amp, off, l]) => path(ring(rx, ry, n, amp, off), l ? light(c.cloth, l) : 'url(#ng)', OUT, 1.5, 'fill-opacity="0.94"') + line(Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * TAU + 0.4; const [p, q] = [0.66, 0.92]; return `M${f(100 + Math.cos(a) * rx * p)} ${f(110 + Math.sin(a) * ry * p)} Q${f(100 + Math.cos(a + 0.1) * rx * 0.8)} ${f(110 + Math.sin(a + 0.1) * ry * 0.8)} ${f(100 + Math.cos(a) * rx * q)} ${f(110 + Math.sin(a) * ry * q)}` }).join(''), light(c.cloth, 0.7), 1.6, 'opacity="0.7"')).join('')
    under = `<ellipse cx="100" cy="112" rx="${f(74 + 3 * wave(ph))}" ry="${f(64 + 3 * wave(ph))}" fill="${c.hair}" opacity="0.26"/>` + [58, 68].map((q, i) => `<ellipse cx="100" cy="112" rx="${f(q + 3 * wave(ph, i * 0.3))}" ry="${f(q * 0.87 + 3 * wave(ph, i * 0.3))}" fill="none" stroke="${light(c.hair, 0.6)}" stroke-width="2" opacity="0.45"/>`).join('')
  } else {
    // a gown of broad leaves all round her, the longest at the hem
    for (let row = 3; row >= 0; row--) { const n = 11 + row * 3; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + row * 0.35; const R = 12 + row * 8.6; gown += leafAt(100 + Math.cos(a) * R, 113 + Math.sin(a) * R * 0.88, (a * 180) / Math.PI + 4 * wave(ph, i * 0.17) + (i % 2 ? 9 : -9), 10.6 + row * 0.8, [dark(c.cloth, 0.22), c.cloth, light(c.cloth, 0.16), mix(c.cloth, c.hair, 0.5)][(i * 3 + row) % 4]) } }
  }
  const st = shoulders(33, 101)
  const back = path(tube(st), 'url(#nk)', OUT, 1.6) + (water ? line('M100 98 V116', dark(c.skin, 0.35), 1.4, 'opacity="0.5"') : line('M82 94 Q86 104 80 112 M90 100 Q93 108 89 117 M112 98 Q108 107 113 116 M120 94 Q116 103 121 110', dark(c.skin, 0.5), 1.6, 'opacity="0.6"') + `<ellipse cx="116" cy="107" rx="3.4" ry="2.4" fill="none" stroke="${dark(c.skin, 0.5)}" stroke-width="1.2" opacity="0.6"/>`) + path(tube(S([[100, 106, 21], [100, 113, 22], [100, 121, 13]])), water ? light(c.cloth, 0.4) : c.cloth, OUT, 1.2)
  // bark fists, sprouting at the wrist
  const twigs = `<g transform="rotate(8)">${fist('url(#nk)', c.skin, 7.4)}</g>` + leafAt(-5, 5, -160, 4, c.hair) + leafAt(5, 6, 20, 4, light(c.hair, 0.2))
  const vine = (e: Pt, h: Pt): string => (water ? '' : [0.2, 0.5, 0.8].map((t, i) => leafAt(e[0] + (h[0] - e[0]) * t - 3, e[1] + (h[1] - e[1]) * t, i % 2 ? -150 : -30, 4.6, i % 2 ? c.hair : light(c.hair, 0.2))).join(''))
  const arms = slimArms(c, ph, { sh: [76, 100], elbow: [58, 91], hand: [63, 65], on: vine, ...(water ? {} : { end: twigs }) })
  let head = headShade(90) + brow(c, 80, water ? '#e8fbff' : '#e6ff8a')
  if (water) {
    head += locks(c, 90, ph, { long: 52, wild: 0.25, n: 15, w: 11 })
    head += line([0.2, 0.35, 0.5, 0.65, 0.8].map((t, i) => { const a = Math.PI * t; const q = 3 * wave(ph, i * 0.2); return `M${f(100 + Math.cos(a) * 14)} ${f(90 + Math.sin(a) * 14)} Q${f(100 + Math.cos(a) * 22 + q)} ${f(90 + Math.sin(a) * 26)} ${f(100 + Math.cos(a) * 26 - q)} ${f(90 + Math.sin(a) * 40)}` }).join(''), light(c.hair, 0.65), 1.7, 'opacity="0.85"')
    head += [0, 1, 2, 3, 4, 5, 6].map((i) => { const a = -Math.PI * (0.04 + i * 0.153); return `<circle cx="${f(100 + Math.cos(a) * 17)}" cy="${f(90 + Math.sin(a) * 15.6)}" r="${i === 3 ? 3.6 : 2.5}" fill="#f4faf4" stroke="${OUT}" stroke-width="0.8"/><circle cx="${f(99 + Math.cos(a) * 17)}" cy="${f(89 + Math.sin(a) * 15.6)}" r="0.9" fill="#fff"/>` }).join('')
  } else {
    const twig = both(path(taper([[90, 82], [78, 76], [70, 66], [72, 48]], 6, 1.2), dark(c.skin, 0.2), OUT, 1.2) + path(taper([[77, 73], [68, 72], [61, 68], [58, 60]], 4, 1), dark(c.skin, 0.2), OUT, 1) + path(taper([[72, 62], [77, 58], [80, 52], [80, 46]], 3.6, 0.9), dark(c.skin, 0.2), OUT, 1) + leafAt(72, 49, -110, 4.6, light(c.hair, 0.15)) + leafAt(58, 61, -140, 4.6, c.hair) + leafAt(80, 47, -60, 4, c.hair))
    let hair = ''
    for (let ring = 2; ring >= 0; ring--) { const n = [6, 10, 13][ring]; for (let i = 0; i < n; i++) { const a = ring === 2 ? Math.PI * (-0.04 + (1.08 * i) / (n - 1)) : (i / n) * TAU + ring * 0.3; const R = [2, 8, 13][ring]; const back = Math.max(0, Math.sin(a)); hair += leafAt(100 + Math.cos(a) * R, 91 + Math.sin(a) * R, (a * 180) / Math.PI + 5 * wave(ph, i * 0.21), ring === 2 ? 7 + back * 4 : ring === 1 ? 6.4 : 5.6, [c.hair, light(c.hair, 0.2), dark(c.hair, 0.18)][(i + ring) % 3]) } }
    const flower = (x: number, y: number, q: number): string => [0, 1, 2, 3, 4].map((k) => `<circle cx="${f(x + Math.cos((k / 5) * TAU) * q)}" cy="${f(y + Math.sin((k / 5) * TAU) * q)}" r="${f(q * 0.8)}" fill="${c.wing}" stroke="${dark(c.wing, 0.5)}" stroke-width="0.6"/>`).join('') + `<circle cx="${f(x)}" cy="${f(y)}" r="${f(q * 0.62)}" fill="#ffe07a" stroke="${dark(c.wing, 0.5)}" stroke-width="0.5"/>`
    head += twig + hair + [0, 1, 2, 3, 4].map((i) => { const a = -Math.PI * (0.08 + i * 0.21); return flower(100 + Math.cos(a) * 16.5, 91 + Math.sin(a) * 14, i === 2 ? 3.6 : 2.9) }).join('') + flower(82, 122, 2.8) + flower(121, 128, 2.6)
  }
  return { defs: skins(c), ...(under ? { under } : {}), body: gown + arms + back + head, shadow: gown + arms + back }
}

/** A satyr: bare shoulders, great curling horns, a goat's shaggy haunches and cloven hooves, pipes at the lips. */
function satyr(c: Colors, o: Opts, ph: number): Drawn {
  const sw = 2.4 * wave(ph)
  const hoof = (x: number, y: number): string => path(`M${f(x - 7)} ${f(y + 7)} Q${f(x - 8)} ${f(y - 4)} ${f(x - 1)} ${f(y - 8)} L${f(x)} ${f(y + 3)} L${f(x + 1)} ${f(y - 8)} Q${f(x + 8)} ${f(y - 4)} ${f(x + 7)} ${f(y + 7)} Q${f(x)} ${f(y + 10)} ${f(x - 7)} ${f(y + 7)} Z`, '#2e241c', OUT, 1.2) + line(`M${f(x - 5)} ${f(y + 3)} Q${f(x - 5.4)} ${f(y - 3)} ${f(x - 2.6)} ${f(y - 5)}`, '#8a7a68', 1.3)
  // a dancer's stride: one hoof ahead, one behind, the shaggy thighs over them
  const leg = (s: number): string => { const st = S([[84, 108, 10], [74, 117, 15], [70, 130 - s * 0.5, 14], [72, 141 - s, 8]]); return hoof(71, 143 - s) + path(tube(st, { jag: 3, seed: 5 }), 'url(#nh)', OUT, 1.5) + furStrokes(furPoints(st, 34, 4, { fan: 1 }), 8, dark(c.hair, 0.5), 1.3, 0.65) + furStrokes(furPoints(st, 14, 7, { fan: 1 }), 7, light(c.hair, 0.4), 1.1, 0.55) }
  const hipSt = S([[100, 106, 18], [100, 116, 27], [100, 128, 25], [100, 138, 14], [100, 143, 4]])
  const hips = path(taper([[100, 136], [101 + sw, 143], [103 + sw * 2, 149], [100 + sw * 2, 158]], 11, 2), c.hair, OUT, 1.2) + path(tube(hipSt, { jag: 3, seed: 5, from: 0.1, to: 1 }), 'url(#nh)', OUT, 1.5) + furStrokes(furPoints(hipSt, 50, 5, { fan: 1 }), 8, dark(c.hair, 0.5), 1.3, 0.65) + furStrokes(furPoints(hipSt, 20, 8, { fan: 1 }), 7, light(c.hair, 0.4), 1.1, 0.55)
  const pipes = o.weapon !== false
  const arms = slimArms(c, ph, { sh: [66, 101], elbow: pipes ? [50, 82] : [46, 88], hand: pipes ? [80, 56] : [57, 58], k: 1.36 })
  const st = shoulders(41, 103)
  const back = path(tube(st), 'url(#nb)', OUT, 1.7) + line('M100 98 V119', dark(c.skin, 0.45), 1.9, 'opacity="0.5"') + both(line('M94 100 Q80 98 76 108 M92 112 Q84 114 82 118', dark(c.skin, 0.45), 1.6, 'opacity="0.45"')) + path('M66 92 Q92 104 120 120 L127 113 Q104 94 76 87 Z', c.cloth, OUT, 1.3) + line('M70 91 Q96 101 122 117', c.wing, 1.8)
  const y = 88
  const horn = (() => { const p: Station[] = [[92, 80, 5], [83, 74, 5.2], [73, 78, 4.8], [69, 88, 4.2], [71, 99, 3.4], [78, 105, 2.4], [84, 102, 0.8]]; const pts = Array.from({ length: 11 }, (_, i) => [at(p, 0.05 + i * 0.08, 1), at(p, 0.05 + i * 0.08, -1)]); return path(tube(p), '#d6c49a', OUT, 1.5) + line(pts.map(([a, b]) => `M${f(a[0])} ${f(a[1])} L${f(b[0])} ${f(b[1])}`).join(''), dark('#d6c49a', 0.5), 1.2, 'opacity="0.7"') })()
  const ears = path('M88 82 Q70 70 58 72 Q64 84 86 90 Z', c.skin, OUT, 1.2)
  const goatee = path('M95 73 L100 60 L105 73 Z', c.hair, OUT, 1.1)
  const curls = Array.from({ length: 22 }, (_, i) => { const a = i * 2.4; const R = 3 * Math.sqrt(i); return `<circle cx="${f(100 + Math.cos(a) * R)}" cy="${f(y + 1 + Math.sin(a) * R)}" r="5" fill="${i % 3 ? c.hair : light(c.hair, 0.14)}" stroke="${dark(c.hair, 0.6)}" stroke-width="1.1"/>` + line(`M${f(98 + Math.cos(a) * R)} ${f(y + 1 + Math.sin(a) * R)} q2 -3 4 0 q-1 2 -2 1`, light(c.hair, 0.4), 0.9, 'opacity="0.7"') }).reverse().join('')
  const head = headShade(y) + goatee + brow(c, 78, '#ffc84a', { nose: 4.4 }) + both(ears) + curls + both(horn)
  const reeds = pipes ? `<g transform="translate(0 -4) rotate(${f(3 * wave(ph))} 100 52)">` + Array.from({ length: 8 }, (_, i) => `<rect x="${f(82 + i * 4.6)}" y="${f(38 + i * 2)}" width="4.6" height="${f(25 - i * 2)}" rx="1.6" fill="${i % 2 ? '#d8b066' : '#b88e4a'}" stroke="${OUT}" stroke-width="1"/><ellipse cx="${f(84.3 + i * 4.6)}" cy="${f(39.4 + i * 2)}" rx="1.3" ry="0.9" fill="${OUT}"/>`).join('') + line('M81 55 H119.6', '#7a2a22', 3.4) + line('M81 60 H119.6', '#7a2a22', 2.2) + '</g>' : ''
  const legs = leg(8 + sw) + mirror(leg(-3 - sw))
  return { defs: skins(c) + vol('nb', c.skin, 64, 136), body: legs + hips + reeds + arms + back + head, shadow: legs + hips + arms + back + both(horn) }
}

export const WILD_KINDS = ['medusa', 'harpy', 'hag', 'dryad', 'naiad', 'satyr'] as const
export const WILD_SLOTS = { skin: 'Skin', hair: 'Hair, snakes, leaves, water', cloth: 'Clothes', wing: 'Wings, shawl, flowers, trim' }
export const WILD_PRESETS: Record<string, Colors> = {
  medusa: { skin: '#8fae7a', hair: '#3f7a34', cloth: '#2f6a5a', wing: '#d8b048' },
  harpy: { skin: '#c89a78', hair: '#4a2e22', cloth: '#5a4030', wing: '#7a5a3a' },
  hag: { skin: '#8a9a72', hair: '#c4c0b4', cloth: '#4a4238', wing: '#6a3a4a' },
  dryad: { skin: '#a8845a', hair: '#5a8a3a', cloth: '#4a6a34', wing: '#e88ab0' },
  naiad: { skin: '#a8d0cc', hair: '#3a8ab0', cloth: '#5ab0b8', wing: '#e8f0e0' },
  satyr: { skin: '#c08a60', hair: '#6a4426', cloth: '#6a2e5a', wing: '#d8b048' },
  'sea-hag': { skin: '#6a9a8a', hair: '#3a5a42', cloth: '#2e4a4a', wing: '#4a6a5a' },
  'night-hag': { skin: '#6a5a8a', hair: '#1e1a24', cloth: '#2a2430', wing: '#4a2a4a' },
  'winter-hag': { skin: '#a8c4d4', hair: '#f0f4f6', cloth: '#5a7084', wing: '#8aa8bc' },
  crow: { skin: '#b0a090', hair: '#1a181c', cloth: '#2a2628', wing: '#26242c' },
  snowy: { skin: '#d0c0b4', hair: '#8a8890', cloth: '#6a6a74', wing: '#e4e6ea' }
}
export const wildPreset = (o: Opts): string => String(o.kind)

export function drawWildfolk(c: Colors, o: Opts, phase: number): Drawn {
  switch (o.kind) {
    case 'harpy':
      return harpy(c, phase)
    case 'hag':
      return hag(c, phase)
    case 'dryad':
      return nymph(c, false, phase)
    case 'naiad':
      return nymph(c, true, phase)
    case 'satyr':
      return satyr(c, o, phase)
    default:
      return medusa(c, o, phase)
  }
}
