/**
 * Things from below and beyond, seen from above: a three-eyed fish-mind, a lobster horror, a rubbish-heap maw, a
 * mandibled hulk, toad demons of chaos, tentacled worms and crawlers, a stalagmite with ropes, a living cloak, a
 * brain on legs, a floating beaked brain, a drifting jelly, a one-eyed hunched thing. Neutral names, original designs.
 */

import { backOf, centred, headOn, legsOf } from './upright'
import { isLying } from './pose'
import { OUT, TAU, both, dark, eye, f, glow, light, line, path, radial, shaggy, taper, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { at, rng, smooth, tube, type Station } from './furKit'
import { bruteArms } from './brute'
import { walking } from './gait'
import { blot, grow, soft, vol } from './volume'

const S = (p: [number, number, number][]): Station[] => p
const D = (c: Colors): string => vol('hob', c.skin, 60, 140) + radial('hoh', c.skin, { lift: 0.34 }) + soft('ho')
/** A tentacle with suckers along it. */
function tent(p: [Pt, Pt, Pt, Pt], a: number, b: number, c: Colors, suck = true): string {
  const pts = (t: number): Pt => { const u = 1 - t; return [0, 1].map((i) => u * u * u * p[0][i] + 3 * u * u * t * p[1][i] + 3 * u * t * t * p[2][i] + t * t * t * p[3][i]) as Pt }
  return path(taper(p, a, b), 'url(#hoh)', OUT, 1.2) + (suck ? [0.45, 0.58, 0.7, 0.81, 0.91].map((t) => { const q = pts(t); return `<circle cx="${f(q[0])}" cy="${f(q[1])}" r="${f((a + (b - a) * t) * 0.2)}" fill="${c.belly}" stroke="${dark(c.skin, 0.4)}" stroke-width="0.5"/>` }).join('') : '')
}
const claw3 = (x: number, y: number, L: number, col = '#e8dcc0', dir = -1): string => [-0.8, 0, 0.8].map((a) => path(taper([[x + a * 6, y], [x + a * 10, y + dir * L * 0.4], [x + a * 11, y + dir * L * 0.7], [x + a * 8, y + dir * L]], 5, 0.9), col, OUT, 0.8)).join('')

/** An ancient fish-mind: three eyes in a row, four long tentacles, a fluked tail. */
function fishMind(c: Colors, ph: number): Drawn {
  const sw = 7 * wave(ph, 0.2)
  const w = 7 * wave(ph)
  const st: Station[] = [[100, 24, 9], [100, 32, 20], [100, 48, 29], [100, 70, 33], [100, 94, 30], [100 + sw * 0.2, 118, 21], [100 + sw * 0.7, 142, 12], [100 + sw * 1.3, 162, 7]]
  const e = st[st.length - 1]
  const fluke = path(`M${f(e[0])} ${e[1] - 6} Q${f(e[0] - 26)} ${e[1] + 2} ${f(e[0] - 34)} ${e[1] + 28} Q${f(e[0] - 12)} ${e[1] + 14} ${f(e[0])} ${e[1] + 18} Q${f(e[0] + 12)} ${e[1] + 14} ${f(e[0] + 34)} ${e[1] + 28} Q${f(e[0] + 26)} ${e[1] + 2} ${f(e[0])} ${e[1] - 6} Z`, 'url(#hoh)', OUT, 1.4)
  const tn = tent([[74, 60], [44, 62], [32, 40 + w], [14, 26 + w]], 13, 4, c) + tent([[126, 60], [156, 62], [168, 40 - w], [186, 26 - w]], 13, 4, c) + tent([[72, 82], [44, 96], [38, 122 - w], [14, 128 - w]], 13, 4, c) + tent([[128, 82], [156, 96], [162, 122 + w], [186, 128 + w]], 13, 4, c)
  const body = path(tube(st), 'url(#hob)', OUT, 1.8) + blot('ho', 'l', 88, 66, 15, 28) + [0, 1, 2, 3, 4, 5].map((i) => line(`M${f(76 + i * 2)} ${84 + i * 10} Q100 ${92 + i * 10} ${f(124 - i * 2 + sw * i * 0.1)} ${84 + i * 10}`, dark(c.skin, 0.35), 1.4, 'opacity="0.45"')).join('') + both(line('M78 46 Q70 66 74 92', c.belly, 4, 'opacity="0.6"'))
  const eyes = [[32, 5], [45, 5.6], [59, 6]].map(([y, r]) => `<ellipse cx="100" cy="${y}" rx="${f(r * 2)}" ry="${f(r * 1.05)}" fill="${dark(c.skin, 0.45)}"/><ellipse cx="100" cy="${y}" rx="${f(r * 1.6)}" ry="${f(r * 0.75)}" fill="${c.eye}" stroke="${OUT}" stroke-width="0.9"/><ellipse cx="100" cy="${y}" rx="${f(r * 0.9)}" ry="${f(r * 0.22)}" fill="${OUT}"/>`).join('')
  const barbs = both(path(taper([[88, 26], [78, 18], [76 + w * 0.4, 10], [68 + w * 0.4, 6]], 5, 1.2), c.belly, OUT, 0.9))
  return { defs: D(c), body: fluke + tn + barbs + body + eyes, shadow: fluke + tn + body }
}

/** A lobster horror: a long shelled back, a fan tail, great pincers, feelers round the mouth. */
function lobster(c: Colors, ph: number): Drawn {
  const sn = 3 * wave(ph, 0.2)
  const s = (o: number): number => 3 * wave(ph, o)
  const legs = both([0, 1, 2, 3].map((i) => path(taper([[80, 84 + i * 10], [58, 78 + i * 12], [44, 86 + i * 14 + s(i * 0.25)], [34, 106 + i * 16 + s(i * 0.25)]], 8, 1.4), dark(c.skin, 0.12), OUT, 1)).join(''))
  const pin = path(taper([[80, 70], [56, 72], [40, 64], [42, 48]], 15, 14), 'url(#hoh)', OUT, 1.4) + path(`M32 52 Q16 30 ${f(36 - sn)} 6 Q42 18 43 30 Q48 20 ${f(54 + sn)} 12 Q68 32 54 52 Q44 60 32 52 Z`, 'url(#hoh)', OUT, 1.6) + line('M32 42 Q29 30 34 20', light(c.skin, 0.5), 2.2, 'opacity="0.6"') + [0, 1, 2].map((i) => `<circle cx="${40 + i * 4}" cy="${34 + i * 4}" r="1.6" fill="${c.belly}"/>`).join('')
  const fan = [-0.9, -0.45, 0.45, 0.9, 0].map((a) => path(`M100 160 Q${f(100 + a * 26 - 9)} 172 ${f(100 + a * 34 - 7)} ${f(190 - Math.abs(a) * 12)} L${f(100 + a * 34 + 7)} ${f(190 - Math.abs(a) * 12)} Q${f(100 + a * 26 + 9)} 172 100 160 Z`, a ? dark(c.skin, 0.1) : c.skin, OUT, 1.2)).join('')
  let shell = ''
  for (let i = 5; i >= 0; i--) { const y = 104 + i * 11; const w = 27 - i * 2.6; shell += path(`M${100 - w} ${y - 4} Q100 ${y - 13} ${100 + w} ${y - 4} L${100 + w - 1} ${y + 9} Q100 ${y + 17} ${100 - w + 1} ${y + 9} Z`, 'url(#hob)', OUT, 1.3) }
  shell += path(tube(S([[100, 46, 9], [100, 54, 18], [100, 70, 27], [100, 88, 30], [100, 104, 26], [100, 112, 12]])), 'url(#hob)', OUT, 1.7) + line('M100 56 L100 108 M84 70 Q92 88 86 106 M116 70 Q108 88 114 106', dark(c.skin, 0.45), 1.5, 'opacity="0.6"') + blot('ho', 'l', 88, 76, 12, 18) + [[80, 80], [120, 80], [78, 94], [122, 94], [91, 66], [109, 66]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.8" fill="${c.belly}" stroke="${dark(c.skin, 0.4)}" stroke-width="0.7"/>`).join('')
  const beard = [-3, -2, -1, 0, 1, 2, 3].map((i) => path(taper([[100 + i * 3.4, 52], [100 + i * 6 + s(i * 0.2), 40], [100 + i * 6 - s(i * 0.2), 30], [100 + i * 7 + s(i * 0.2), 20 + Math.abs(i) * 3]], 5, 1.2), c.belly, OUT, 0.9)).join('')
  const eyes = both(line('M90 54 L84 44', dark(c.skin, 0.2), 4.4) + `<circle cx="83" cy="42" r="4.4" fill="${c.eye}" stroke="${OUT}" stroke-width="1.1"/><circle cx="82.6" cy="41" r="1.7" fill="${OUT}"/>`)
  return { defs: D(c), body: legs + fan + both(pin) + beard + shell + eyes, shadow: legs + fan + both(pin) + shell }
}

/** A rubbish-heap maw: a boulder of warty hide split by a mouth, two spiked paddles and an eye on a stalk. */
function heapMaw(c: Colors, ph: number): Drawn {
  const w = 7 * wave(ph)
  const legs = both(path(taper([[72, 88], [52, 82], [46, 74], [50, 64]], 20, 14), 'url(#hoh)', OUT, 1.4) + claw3(50, 62, 9)) + path(taper([[100, 140], [100, 154], [100, 162], [100, 168]], 22, 17), 'url(#hoh)', OUT, 1.4) + claw3(100, 170, 9, '#e8dcc0', 1)
  const paddle = (x: number, y: number, a: number): string => `<g transform="translate(${f(x)} ${f(y)}) rotate(${a})">` + path('M-9 6 Q-13 -14 0 -26 Q13 -14 9 6 Q0 12 -9 6 Z', c.skin, OUT, 1.4) + [[-11, -4], [-9, -14], [11, -4], [9, -14], [0, -25]].map(([u, v]) => `<path d="M${u - 2.6} ${v + 3} L${f(u * 1.8)} ${v - 5} L${u + 2.6} ${v + 2} Z" fill="#e8dcc0" stroke="${OUT}" stroke-width="0.8"/>`).join('') + `<path d="M0 4 L0 -16" stroke="${dark(c.skin, 0.4)}" stroke-width="1.6"/></g>`
  const arms = tent([[62, 104], [28, 100], [22, 66 + w], [32, 44 + w]], 15, 8, c, false) + paddle(32, 42 + w, 8) + tent([[138, 104], [172, 100], [178, 66 - w], [168, 44 - w]], 15, 8, c, false) + paddle(168, 42 - w, -8)
  const r = rng(4)
  let hide = path(shaggy(100, 104, 46, 43, 15, 0.07, 3), 'url(#hob)', OUT, 1.8) + blot('ho', 'l', 82, 92, 22, 18)
  for (let i = 0; i < 24; i++) { const a = r() * TAU; const d = 16 + r() * 24; hide += `<circle cx="${f(100 + Math.cos(a) * d)}" cy="${f(112 + Math.sin(a) * d * 0.85)}" r="${f(1.8 + r() * 2.8)}" fill="${r() > 0.5 ? c.belly : dark(c.skin, 0.25)}" stroke="${dark(c.skin, 0.5)}" stroke-width="0.7"/>` }
  const g = 2 * wave(ph)
  const maw = path(`M64 ${f(82)} Q80 ${f(58 - g)} 100 ${f(56 - g)} Q120 ${f(58 - g)} 136 82 Q120 ${f(96 + g)} 100 ${f(97 + g)} Q80 ${f(96 + g)} 64 82 Z`, '#4a1018', OUT, 1.6) + Array.from({ length: 8 }, (_, i) => { const x = 74 + i * 7.5; const k = Math.sin(((x - 64) / 72) * Math.PI); return path(`M${f(x - 3.6)} ${f(82 - 23 * k - g * k)} L${f(x)} ${f(82 - 9 * k)} L${f(x + 3.6)} ${f(82 - 23 * k - g * k)} Z`, '#f0e6cc', OUT, 0.8) + path(`M${f(x - 3.6)} ${f(82 + 13.6 * k + g * k)} L${f(x)} ${f(82 + 1 * k)} L${f(x + 3.6)} ${f(82 + 13.6 * k + g * k)} Z`, '#f0e6cc', OUT, 0.8) }).join('')
  const stalk = tent([[104, 108], [120, 98], [112 + w * 0.6, 60], [100 + w, 34]], 13, 9, c, false) + `<g transform="translate(${f(100 + w)} 32)"><ellipse rx="17" ry="11" fill="url(#hoh)" stroke="${OUT}" stroke-width="1.4"/>` + [-8.5, 0, 8.5].map((x) => `<circle cx="${x}" cy="-3" r="4.4" fill="${c.eye}" stroke="${OUT}" stroke-width="0.9"/><circle cx="${x}" cy="-4.4" r="1.7" fill="${OUT}"/>`).join('') + '</g>'
  return { defs: D(c), body: legs + arms + hide + maw + stalk, shadow: legs + arms + hide + stalk }
}

/** Overlapping shells across a broad back, the front ones on top. */
function shells(st: Station[], c: Colors, n: number, col = 'url(#hob)'): string {
  let s = ''
  for (let i = n - 1; i >= 0; i--) {
    const u = 0.1 + (i / n) * 0.8
    const [a, b] = [at(st, u, -1), at(st, u, 1)]
    const h = (at(st, 1)[1] - at(st, 0)[1]) / n
    const m = (a[0] + b[0]) / 2
    s += path(`M${f(a[0] + 1)} ${f(a[1])} Q${f(m)} ${f(a[1] - h * 0.8)} ${f(b[0] - 1)} ${f(b[1])} L${f(b[0] - 4)} ${f(b[1] + h * 0.9)} Q${f(m + (b[0] - m) * 0.5)} ${f(a[1] + h * 1.35)} ${f(m)} ${f(a[1] + h * 1.7)} Q${f(m - (b[0] - m) * 0.5)} ${f(a[1] + h * 1.35)} ${f(a[0] + 4)} ${f(a[1] + h * 0.9)} Z`, col, OUT, 1.5) + line(`M${f(a[0] + 8)} ${f(a[1] - h * 0.1)} Q${f((a[0] + m) / 2)} ${f(a[1] - h * 0.42)} ${f(m - 2)} ${f(a[1] - h * 0.3)}`, light(c.skin, 0.55), 2, 'opacity="0.5"') + line(`M${f(m)} ${f(a[1] - h * 0.3)} V${f(a[1] + h * 1.4)}`, dark(c.skin, 0.55), 1.6, 'opacity="0.55"')
  }
  return s
}

/** A giant grub: a fat segmented grub on many little legs with a ring of feelers. */
function crawler(c: Colors, ph: number): Drawn {
  const n = 13
  const st: Station[] = Array.from({ length: n }, (_, i) => { const u = i / (n - 1); return [100 + 10 * Math.sin(u * 6.4 - ph * TAU) * Math.min(1, u * 2.6), 58 + u * 128, 23 * (u < 0.15 ? 0.82 + u : 1 - Math.max(0, u - 0.45) * 1.5)] })
  let legs = ''
  for (let i = 1; i < n - 1; i++) for (const s of [-1, 1]) { const p = st[i]; const k = 3 * wave(ph, i * 0.24 + (s > 0 ? 0.5 : 0)); legs += path(taper([[p[0] + s * p[2] * 0.7, p[1]], [p[0] + s * (p[2] + 6), p[1] - 3], [p[0] + s * (p[2] + 11), p[1] + k], [p[0] + s * (p[2] + 14), p[1] + 8 + k]], 7, 1.4), dark(c.skin, 0.12), OUT, 1) }
  const body = path(tube(st), 'url(#hob)', OUT, 1.7) + st.slice(1).reverse().map((p) => line(`M${f(p[0] - p[2] * 0.94)} ${f(p[1])} Q${f(p[0])} ${f(p[1] + p[2] * 0.5)} ${f(p[0] + p[2] * 0.94)} ${f(p[1])}`, dark(c.skin, 0.45), 2, 'opacity="0.6"') + `<ellipse cx="${f(p[0])}" cy="${f(p[1] - 3)}" rx="${f(p[2] * 0.4)}" ry="2.4" fill="${c.belly}" opacity="0.7"/>`).join('')
  const w = 6 * wave(ph)
  let feel = ''
  for (let i = 0; i < 8; i++) { const k = i - 3.5; const s = k * 8; const y = (i % 2 ? w : -w) * 0.6; feel += tent([[100 + s * 0.45, 52], [100 + s * 1.2, 38 + y], [100 + s * 1.3 + w * 0.5, 24], [100 + s * 1.6 - w * 0.5, 8 + Math.abs(k) * 4]], 6.4, 2.4, c, false) }
  const head = path(tube(S([[100, 40, 10], [100, 47, 19], [100, 58, 23], [100, 70, 19], [100, 77, 8]])), 'url(#hoh)', OUT, 1.6) + both(line('M88 52 L80 42', dark(c.skin, 0.2), 4) + eye(79, 40, 4.4, 4.4, c.eye, false)) + path('M92 44 Q100 38 108 44 Q100 52 92 44 Z', '#4a1018', OUT, 1)
  return { defs: D(c), body: legs + feel + body + head, shadow: legs + feel + body + head }
}

/**
 * A grick: a rubbery serpent in rings of muscle, coiled to strike, its head a snapping four-part beak in the middle of
 * four long tentacles that end in barbed pads.
 */
function grick(c: Colors, ph: number): Drawn {
  const w = wave(ph)
  const st: Station[] = [[100, 66, 15], [100, 76, 19], [103, 88, 20], [115, 101, 20], [127, 114, 19.4], [127, 130, 18.4], [112, 142, 17.4], [92, 145, 16], [73, 146, 14], [60, 156, 11.4], [62 + 1.5 * w, 170, 8.4], [77 + 3 * w, 178, 5.6], [94 + 4 * w, 180, 2.4]]
  const n = 27
  let rings = ''
  for (let i = 1; i < n; i++) {
    const u = 0.03 + (i / n) * 0.94
    const [l, m, r] = [at(st, u, -0.97), at(st, Math.min(1, u + 0.022)), at(st, u, 0.97)]
    const [l2, m2] = [at(st, Math.min(1, u + 0.011), -0.72), at(st, Math.min(1, u + 0.03), -0.1)]
    rings += line(`M${l.map(f).join(' ')} Q${m.map(f).join(' ')} ${r.map(f).join(' ')}`, dark(c.skin, 0.58), 1.9, 'opacity="0.75"') + line(`M${l2.map(f).join(' ')} Q${m2.map(f).join(' ')} ${at(st, Math.min(1, u + 0.016), 0.5).map(f).join(' ')}`, light(c.skin, 0.45), 1.5, 'opacity="0.42"')
  }
  // paler blotches down the back, broken up so they read as skin and not as buttons
  const r = rng(9)
  const spots = Array.from({ length: 30 }, (_, i) => { const u = 0.08 + (i / 30) * 0.86; const [x, y] = at(st, u, -0.5 + r()); const q = 1.6 + r() * 2.6; return `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(q * 1.3)}" ry="${f(q * 0.8)}" fill="${c.belly}" opacity="0.5"/>` }).join('')
  const belly = [-1, 1].map((v) => line('M' + Array.from({ length: 26 }, (_, i) => at(st, 0.04 + i * 0.036, v * 0.86).map(f).join(' ')).join(' L'), c.belly, 2.6, 'opacity="0.45" stroke-dasharray="3.6 3"')).join('')
  const body = `<g transform="translate(5 7)" opacity="0.3">${path(tube(st), '#0b0806', 'none', 0)}</g>` + path(tube(st), 'url(#hob)', OUT, 1.8) + spots + rings + belly
  // a tentacle: thick at the root, ridged on its back, suckers along its inner edge, a barbed pad at the tip
  const limb = (p: Station[], s: number): string => {
    const e = at(p, 1)
    const b = at(p, 0.93)
    const a = (Math.atan2(e[1] - b[1], e[0] - b[0]) * 180) / Math.PI + 90
    const suckers = [0.24, 0.36, 0.47, 0.57, 0.67, 0.76, 0.84].map((u, i) => { const [x, y] = at(p, u, s * 0.66); return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(2.7 - i * 0.2)}" fill="${c.belly}" stroke="${OUT}" stroke-width="0.8"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(1 - i * 0.07)}" fill="${dark(c.belly, 0.5)}"/>` }).join('')
    const ridges = Array.from({ length: 11 }, (_, i) => { const u = 0.12 + i * 0.074; return `M${at(p, u, -s * 0.92).map(f).join(' ')} L${at(p, u + 0.012, s * 0.1).map(f).join(' ')}` }).join('')
    const pad = `<g transform="translate(${f(e[0])} ${f(e[1])}) rotate(${f(a)})">` + [-1, 1].map((k) => [0, 1, 2].map((i) => path(`M${f(k * 4)} ${3 - i * 5} L${f(k * (10.4 - i))} ${-1 - i * 5} L${f(k * 3.6)} ${-1.6 - i * 5} Z`, '#e8dcc0', OUT, 0.8)).join('')).join('') + path('M-5 7 Q-7.4 -4 -3.4 -12 Q0 -19 3.4 -12 Q7.4 -4 5 7 Z', light(c.skin, 0.1), OUT, 1.3) + line('M0 5 V-12', c.belly, 2, 'opacity="0.8"') + '</g>'
    return path(tube(p), 'url(#hoh)', OUT, 1.5) + line(ridges, dark(c.skin, 0.5), 1.4, 'opacity="0.6"') + suckers + pad
  }
  const q = 5 * w
  const q2 = 5 * wave(ph, 0.3)
  const outer = (s: number, d: number): string => limb(([[14, 60, 7.4], [32, 60, 7], [50, 52 + d * 0.3, 6.2], [60, 36 + d * 0.6, 5.2], [55, 20 + d, 4.2]] as Station[]).map(([x, y, h]): Station => [100 + s * x, y, h]), -s)
  const inner = (s: number, d: number): string => limb(([[9, 50, 6.8], [20, 42, 6.4], [31, 33 + d * 0.3, 5.6], [33, 23 + d * 0.5, 4.6], [28, 15 + d * 0.7, 3.8]] as Station[]).map(([x, y, h]): Station => [100 + s * x, y, h]), -s)
  const limbs = outer(-1, q) + outer(1, -q) + inner(-1, q2) + inner(1, -q2)
  // the hood of the head, then the beak: two side blades under a curved upper one
  const gape = 1.6 + 1.4 * wave(ph, 0.15)
  const hs = S([[100, 42, 11], [100, 49, 17], [100, 60, 20], [100, 71, 18], [100, 80, 9]])
  const beak = both(path(`M95 47 Q${f(84 - gape)} 42 ${f(88 - gape)} 29 Q${f(90 - gape * 0.4)} 22 ${f(95.6 - gape * 0.2)} 18 Q93 30 98 44 Z`, dark('#c8a04a', 0.22), OUT, 1.3)) + `<ellipse cx="100" cy="38" rx="6" ry="9" fill="#3a0e14" stroke="${OUT}" stroke-width="1"/>` + path('M90 50 Q89 36 96 27 Q99 23 100 17 Q101 23 104 27 Q111 36 110 50 Q100 56 90 50 Z', '#c8a04a', OUT, 1.5) + path('M93 47 Q92 37 98 29 Q96 38 97 49 Z', '#fff2c0', 'none', 0, 'opacity="0.55"') + line('M100 22 V50', '#7a5a20', 1.5)
  const folds = line('M84 66 Q100 78 116 66 M87 73 Q100 83 113 73', dark(c.skin, 0.55), 1.7, 'opacity="0.65"')
  const head = `<ellipse cx="104" cy="72" rx="21" ry="17" fill="#0b0806" opacity="0.34"/>` + path(tube(hs), 'url(#hoh)', OUT, 1.7) + folds + blot('ho', 'l', 92, 58, 8, 8) + beak + both(eye(86.6, 56, 4, 3.8, c.eye, true, 24) + line('M81.6 54.6 Q86 48.6 92.4 52', dark(c.skin, 0.45), 2.6))
  const fit = (g: string): string => `<g transform="translate(5 11) scale(0.94)">${g}</g>`
  return { defs: D(c), body: fit(body + limbs + head), shadow: fit(path(tube(st), OUT) + limbs + head) }
}

/** A stalagmite that hunts: a cone of false rock, one great eye, a maw and six sticky ropes. */
function roper(c: Colors, ph: number): Drawn {
  const w = 8 * wave(ph)
  const ropes = ([[[74, 92], [40, 90], [44, 54 + w], [16, 40 + w]], [[82, 78], [66, 52], [76 + w, 34], [56 + w, 10]], [[118, 78], [134, 52], [124 - w, 34], [144 - w, 10]], [[126, 92], [160, 90], [156, 54 - w], [184, 40 - w]], [[74, 122], [44, 128], [38, 152 - w], [12, 154 - w]], [[126, 122], [156, 128], [162, 152 + w], [188, 154 + w]]] as [Pt, Pt, Pt, Pt][]).map((p) => path(taper(p, 9, 4), light(c.skin, 0.12), OUT, 1.2) + `<circle cx="${f(p[3][0])}" cy="${f(p[3][1])}" r="4.6" fill="${c.belly}" stroke="${OUT}" stroke-width="1"/>`).join('')
  const cone = path(shaggy(100, 108, 45, 43, 12, 0.13, 7), 'url(#hoh)', OUT, 1.8) + path(shaggy(100, 109, 31, 29, 10, 0.12, 2), light(c.skin, 0.1), dark(c.skin, 0.5), 1.4) + path(shaggy(100, 110, 18, 17, 9, 0.12, 5), light(c.skin, 0.22), dark(c.skin, 0.5), 1.3) + path(shaggy(100, 110, 7, 6.4, 7, 0.1, 1), light(c.skin, 0.36), dark(c.skin, 0.5), 1.1) + line('M64 100 L78 104 M70 130 L82 122 M126 128 L118 120 M138 104 L124 106 M94 146 L97 134', dark(c.skin, 0.5), 1.6, 'opacity="0.7"')
  const face = path('M76 86 Q86 72 100 70 Q114 72 124 86 Q100 98 76 86 Z', '#3a0e14', OUT, 1.4) + Array.from({ length: 8 }, (_, i) => path(`M${79 + i * 5.4} ${f(90.6 - Math.abs(i - 3.5) * 1.2)} l2.7 -9 l2.7 9 Z`, '#f0e6cc', OUT, 0.7)).join('') + `<ellipse cx="100" cy="64" rx="14" ry="8.4" fill="${dark(c.skin, 0.3)}" stroke="${OUT}" stroke-width="1.4"/><ellipse cx="100" cy="62.6" rx="10.6" ry="6" fill="${c.eye}" stroke="${OUT}" stroke-width="0.9"/><circle cx="${f(100 + 2 * wave(ph, 0.4))}" cy="61.6" r="2.9" fill="${OUT}"/>`
  return { defs: D(c), body: ropes + cone + face, shadow: ropes + cone }
}

/** A living cloak: a great dark manta with eyespots, a white fanged face at the front, a whip tail. */
function cloaker(c: Colors, ph: number): Drawn {
  const fl = 6 * wave(ph)
  const sw = 8 * wave(ph, 0.2)
  const wing = `M100 50 Q74 52 52 ${f(44 + fl)} Q26 ${f(42 + fl)} 6 ${f(74 + fl)} Q28 ${f(78 + fl)} 34 ${f(98 + fl * 0.5)} Q48 ${f(98)} 56 118 Q72 116 82 136 Q92 134 100 146 Z`
  const tail = path(taper([[100, 138], [102 + sw, 156], [96 - sw, 172], [106 + sw, 194]], 9, 1.6), c.skin, OUT, 1.2)
  const spine0 = line('M100 60 L100 140 M96 72 Q60 70 22 74 M96 86 Q66 90 42 96 M97 102 Q80 106 62 116', dark(c.skin, 0.45), 1.6, 'opacity="0.6"')
  const spots = both(`<ellipse cx="66" cy="78" rx="11" ry="8.6" fill="${c.belly}" stroke="${dark(c.skin, 0.5)}" stroke-width="1.2"/><ellipse cx="66" cy="78" rx="5" ry="4.4" fill="${dark(c.skin, 0.4)}"/>` + [[40, 74], [80, 104], [62, 100], [86, 74]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="${c.belly}" opacity="0.6"/>`).join('') + `<path d="M54 ${f(44 + fl)} l-3 -9 l8 7 Z" fill="#e8dcc0" stroke="${OUT}" stroke-width="0.9"/>`)
  const face = path('M82 58 Q84 42 100 38 Q116 42 118 58 Q100 70 82 58 Z', '#cfc4bc', OUT, 1.4) + both(eye(91.6, 51, 3.6, 2.8, c.eye, true, 14)) + path('M90 44 Q100 36 110 44 Q100 48 90 44 Z', '#4a1018', OUT, 0.9) + [93, 96.5, 100, 103.5, 107].map((x) => path(`M${x - 1.4} 41.6 l1.4 -5 l1.4 5 Z`, '#f8f2e2', OUT, 0.4)).join('')
  const body = path(wing, 'url(#hoh)', OUT, 1.6)
  return { defs: D(c), body: tail + both(body) + both(spine0) + spots + blot('ho', 'l', 82, 78, 20, 18) + face, shadow: tail + both(body) + face }
}

/** A brain walking on four clawed paws, or (floating, a beak and ten tentacles) its cousin of the deep dark. */
function brain(c: Colors, o: Opts, ph: number): Drawn {
  const fly = o.kind === 'beaked-brain'
  const b = 1 + 0.03 * wave(ph)
  let legs = ''
  if (fly) for (let i = 0; i < 10; i++) { const a = Math.PI * (-0.12 + (1.24 * i) / 9); const w = 9 * wave(ph, i * 0.17); legs += tent([[100 + Math.cos(a) * 26, 96 + Math.sin(a) * 24], [100 + Math.cos(a) * 52 - w, 100 + Math.sin(a) * 50], [100 + Math.cos(a) * 70 + w, 100 + Math.sin(a) * 66 - w], [100 + Math.cos(a) * 88, 98 + Math.sin(a) * 84 + w]], 9, 2, { ...c, skin: c.belly }, false) }
  else legs = walking({ root: [70, 80], foot: [62, 65], w: [24, 16] }, { root: [66, 122], foot: [58, 138], w: [30, 16] }, { fill: 'url(#hoq)', skin: c.belly, claw: '#e8dcc0', toes: 3, nail: 11 }, ph)
  // two halves folded like walnuts
  const half = path('M99 60 Q80 56 68 68 Q54 72 55 90 Q48 104 58 116 Q60 132 76 134 Q88 144 99 136 Z', 'url(#hoh)', OUT, 1.7)
  const folds = line('M94 70 Q82 66 76 76 Q68 74 66 86 M92 82 Q80 80 80 92 Q70 92 64 102 M94 96 Q86 98 86 108 Q76 106 70 118 M94 112 Q88 116 90 124 Q82 124 80 130 M60 92 Q66 94 72 90 M74 98 Q80 102 78 108', dark(c.skin, 0.42), 2.6, 'opacity="0.75"') + line('M93 68.6 Q81 64.6 75 74.6 M91 80.6 Q79 78.6 79 90.6 M93 94.6 Q85 96.6 85 106.6', light(c.skin, 0.45), 1.3, 'opacity="0.65"')
  const lobes = `<g transform="translate(100 98) scale(${b.toFixed(3)}) translate(-100 -98)">` + both(half + folds) + line('M100 60 L100 137', dark(c.skin, 0.55), 3) + blot('ho', 'l', 82, 84, 18, 16) + '</g>'
  const front = fly ? path('M84 66 Q88 46 100 34 Q112 46 116 66 Q100 76 84 66 Z', '#d0a03a', OUT, 1.6) + line('M88 62 Q94 56 100 38 Q106 56 112 62', '#7a5418', 1.7) : ''
  const under = `<circle cx="100" cy="98" r="${f(62 + 3 * wave(ph))}" fill="url(#hog)" opacity="0.5"/>`
  return { defs: D(c) + radial('hoq', c.belly, { lift: 0.25 }) + glow('hog', c.eye), under, body: legs + lobes + front, shadow: legs + both(half) }
}

/** A drifting jelly: a clear dome with a frill, trailing arms and glowing motes; two eyestalks for the eyed kind. */
function jelly(c: Colors, o: Opts, ph: number): Drawn {
  const p = 1 + 0.05 * wave(ph)
  let arms = ''
  for (let i = 0; i < 12; i++) { const a = Math.PI * (-0.02 + (1.04 * i) / 11); const w = 9 * wave(ph, i * 0.21); arms += path(taper([[100 + Math.cos(a) * 34, 96 + Math.sin(a) * 30], [100 + Math.cos(a) * 52 + w, 100 + Math.sin(a) * 48], [100 + Math.cos(a) * 64 - w, 104 + Math.sin(a) * 62], [100 + Math.cos(a) * 74 + w, 106 + Math.sin(a) * 78]], i % 2 ? 7 : 5, 1), i % 2 ? c.skin : c.belly, OUT, 0.9, 'fill-opacity="0.8"') }
  const pts: Pt[] = Array.from({ length: 32 }, (_, i) => { const a = (i / 32) * TAU; const r = 47 * p + (i % 2 ? 4 : -2); return [100 + Math.cos(a) * r, 94 + Math.sin(a) * r * 0.94] })
  const dome = path(smooth(pts), 'url(#hoh)', OUT, 1.6, 'fill-opacity="0.88"') + Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU; return line(`M${f(100 + Math.cos(a) * 13)} ${f(94 + Math.sin(a) * 12)} Q${f(100 + Math.cos(a + 0.1) * 30)} ${f(94 + Math.sin(a + 0.1) * 28)} ${f(100 + Math.cos(a) * 43 * p)} ${f(94 + Math.sin(a) * 40 * p)}`, dark(c.skin, 0.3), 1.6, 'opacity="0.5"') }).join('') + [[82, 78], [118, 78], [82, 110], [118, 110]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="7" fill="none" stroke="${c.belly}" stroke-width="3.4" opacity="0.8"/>`).join('') + `<circle cx="100" cy="94" r="10" fill="${c.eye}" opacity="0.55"/>` + `<ellipse cx="80" cy="70" rx="14" ry="7" transform="rotate(-35 80 70)" fill="#fff" opacity="0.4"/>`
  const eyes = o.kind === 'eyed-jelly' ? both(path(taper([[90, 62], [84, 48], [86, 38], [80, 28]], 6, 4), c.skin, OUT, 1.1) + `<circle cx="80" cy="26" r="6.6" fill="#f8f2e2" stroke="${OUT}" stroke-width="1.1"/><circle cx="80" cy="24" r="3" fill="${OUT}"/>`) : ''
  return { defs: D(c) + glow('hog', c.eye), under: `<circle cx="100" cy="96" r="${f(76 + 4 * wave(ph))}" fill="url(#hog)" opacity="0.35"/>`, body: arms + dome + eyes, shadow: arms + dome }
}

/** A hunched one-eyed thing with a spined back and long raking arms. */
function oneEye(c: Colors, ph: number): Drawn {
  const legs = both(path(taper([[88, 122], [64, 124], [62, 140], [76, 150]], 17, 9), 'url(#hoh)', OUT, 1.3) + `<ellipse cx="78" cy="151" rx="8" ry="5.6" fill="${dark(c.skin, 0.15)}" stroke="${OUT}" stroke-width="1"/>`)
  const arms = bruteArms({ fill: 'url(#hoh)', skin: c.skin, claw: '#e6dabc', sh: [70, 94], elbow: [47, 90], hand: [53, 50], w: [27, 18, 13.5], nails: 19, fingers: 3, ahead: 12 }, ph)
  const st = S([[100, 68, 20], [100, 78, 33], [100, 92, 38], [100, 108, 34], [100, 124, 25], [100, 140, 17], [100, 152, 8], [100, 157, 2]])
  // a bony hump: ribs under tight skin and a double row of long quills lying back
  let back = path(tube(st), 'url(#hob)', OUT, 1.8) + blot('ho', 'l', 84, 92, 16, 18)
  back += [0, 1, 2, 3, 4].map((i) => both(line(`M95 ${90 + i * 10} Q${f(80 + i * 1.4)} ${88 + i * 10} ${f(69 + i * 4)} ${100 + i * 9.4}`, dark(c.skin, 0.55), 2, 'opacity="0.5"') + line(`M94 ${87.6 + i * 10} Q${f(80 + i * 1.4)} ${85.6 + i * 10} ${f(70 + i * 4)} ${97 + i * 9.4}`, light(c.skin, 0.5), 1.3, 'opacity="0.4"'))).join('')
  for (let i = 6; i >= 0; i--) back += both(path(taper([[95, 84 + i * 9], [88 - (i % 2) * 2, 88 + i * 9.6], [80 - (i % 2) * 4 + i, 96 + i * 10], [74 - (i % 2) * 5 + i * 2, 108 + i * 10]], 7.6 - i * 0.4, 0.9), i % 2 ? c.belly : light(c.belly, 0.2), OUT, 1)) + path(`M96 ${82 + i * 9} L100 ${97 + i * 9} L104 ${82 + i * 9} Q100 ${78 + i * 9} 96 ${82 + i * 9} Z`, c.belly, OUT, 1)
  const lid = 1 + 0.1 * wave(ph, 0.3)
  const look = 3 * wave(ph, 0.5)
  // the great eye fills the front of the skull and looks ahead
  const head = both(path('M80 62 Q62 54 58 42 Q74 44 87 54 Z', dark(c.skin, 0.12), OUT, 1.3) + line('M80 58 Q69 52 64 46', light(c.skin, 0.35), 1.3, 'opacity="0.6"')) + [88, 94, 100, 106, 112].map((x) => path(`M${x - 2.6} ${f(43 + Math.abs(x - 100) * 0.36)} l2.6 -8.4 l2.6 8.4 Z`, '#f0e6cc', OUT, 0.8)).join('') + path(tube(S([[100, 38, 12], [100, 45, 21], [100, 58, 25.6], [100, 73, 21], [100, 86, 11], [100, 92, 3]])), 'url(#hoh)', OUT, 1.8) + `<ellipse cx="100" cy="53" rx="24" ry="15" fill="${c.eye}" opacity="0.2"/>` + path(`M79 56 Q86 ${f(40 / lid)} 100 ${f(39.6 / lid)} Q114 ${f(40 / lid)} 121 56 Q113 65 100 65.6 Q87 65 79 56 Z`, '#f6f0dc', OUT, 1.7) + line('M82 56 l6 -1 M84 60 l6 -2 M118 56 l-6 -1 M116 60 l-6 -2 M86 49 l5 3', '#c0503a', 0.9, 'opacity="0.7"') + `<circle cx="${f(100 + look)}" cy="50.6" r="9" fill="${c.eye}" stroke="${OUT}" stroke-width="1.3"/><circle cx="${f(100 + look)}" cy="50.6" r="9" fill="none" stroke="${dark(c.eye, 0.45)}" stroke-width="2.4" stroke-dasharray="1.4 2.2" opacity="0.6"/><ellipse cx="${f(100 + look)}" cy="49.6" rx="2.4" ry="5.6" fill="${OUT}"/><circle cx="${f(96 + look)}" cy="47" r="2" fill="#fff"/>` + path('M76 58 Q87 67.6 100 67.6 Q113 67.6 124 58 Q118 75 100 76 Q82 75 76 58 Z', light(c.skin, 0.08), OUT, 1.3) + line('M92 80 Q100 84 108 80 M100 74 V88', dark(c.skin, 0.5), 1.5, 'opacity="0.55"')
  const all = legsOf(legs) + arms + backOf(back, 0.84) + headOn(head, { mid: 60, drop: 12, r: 24, k: 0.88 })
  return centred({ defs: D(c), body: all, shadow: all })
}

export const HORROR_KINDS = ['fish-mind', 'lobster', 'heap-maw', 'tentacle-worm', 'crawler', 'roper', 'cloaker', 'beaked-brain', 'jellyfish', 'eyed-jelly', 'one-eye'] as const
export const HORROR_SLOTS = { skin: 'Skin or shell', belly: 'Paler parts, suckers, warts', eye: 'Eyes and glow' }
export const HORROR_PRESETS: Record<string, Colors> = {
  'fish-mind': { skin: '#3e6a6a', belly: '#c89a9a', eye: '#d8301e' },
  lobster: { skin: '#5a5040', belly: '#c89a72', eye: '#ffcf3a' },
  'heap-maw': { skin: '#6a5a44', belly: '#a89a6a', eye: '#ffd23a' },
  'tentacle-worm': { skin: '#5a6a4a', belly: '#b8b88a', eye: '#ffcf3a' },
  crawler: { skin: '#a8b06a', belly: '#e8dca0', eye: '#d8301e' },
  roper: { skin: '#6e665c', belly: '#c8a88a', eye: '#ffd23a' },
  cloaker: { skin: '#3a3036', belly: '#b89a7a', eye: '#ff3a2a' },
  'beaked-brain': { skin: '#b8a088', belly: '#8a9a6a', eye: '#a8d86a' },
  jellyfish: { skin: '#a88ad8', belly: '#f0b8e0', eye: '#d8a8ff' },
  'eyed-jelly': { skin: '#d8d4c8', belly: '#f0e4b8', eye: '#ffe07a' },
  'one-eye': { skin: '#5a7a72', belly: '#c8b88a', eye: '#5aff9a' },
  blue: { skin: '#3a5a9a', belly: '#a8c0e8', eye: '#ffe03a' },
  green: { skin: '#4a7a3a', belly: '#c8d08a', eye: '#ff6a2a' },
  grey: { skin: '#7a7a80', belly: '#c0bcb4', eye: '#ff3a2a' },
  black: { skin: '#2a262e', belly: '#7a6a80', eye: '#ff3a4a' },
  violet: { skin: '#5a3a7a', belly: '#c89ad8', eye: '#8affd8' },
  pale: { skin: '#cfc8b8', belly: '#f0e8d8', eye: '#c82a3a' }
}
export const horrorPreset = (o: Opts): string => String(o.kind)
export function drawHorror(c: Colors, o: Opts, phase: number): Drawn {
  switch (o.kind) {
    case 'lobster':
      return lobster(c, phase)
    case 'heap-maw':
      return heapMaw(c, phase)
    case 'tentacle-worm':
      return grick(c, phase)
    case 'crawler':
      return crawler(c, phase)
    case 'roper':
      return roper(c, phase)
    case 'cloaker':
      return cloaker(c, phase)
    case 'beaked-brain':
      return brain(c, o, phase)
    case 'jellyfish':
    case 'eyed-jelly':
      return jelly(c, o, phase)
    case 'one-eye':
      return oneEye(c, phase)
    default:
      return fishMind(c, phase)
  }
}
