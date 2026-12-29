/**
 * Swimmers and shelled things seen from above: sharks, whales, dolphins, long-necked sea reptiles, sea horses, eels,
 * toothed fish, turtles (a dragon turtle), crabs, scorpions. All original.
 */

import { OUT, both, dark, eye, f, light, line, mirror, path, radial, taper, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { spine, tube, type Station } from './furKit'
import { blot, mid, soft, vol } from './volume'

const S = (p: [number, number, number][]): Station[] => p

/** Pale wake lines either side of a swimmer. */
const wakeOf = (ph: number, x0: number, y0: number): string =>
  [0, 1].map((i) => line(`M${f(100 - x0 - i * 11)} ${f(y0 + i * 26)} q-9 15 -7 28 M${f(100 + x0 + i * 11)} ${f(y0 + i * 26)} q9 15 7 28`, '#d8f0ff', 2.2, `opacity="${f(0.5 - i * 0.16 + 0.1 * wave(ph, i * 0.2))}"`)).join('')

function shark(c: Colors, ph: number): Drawn {
  const id = 'sh'
  const w = (u: number, k: number): number => 100 + k * wave(ph, u)
  const st = S([[100, 14, 4], [100, 22, 12], [100, 36, 19], [100, 56, 24], [100, 78, 24], [w(0.1, 1), 100, 20], [w(0.2, 3), 122, 14], [w(0.3, 6), 142, 8], [w(0.4, 9), 160, 4.5], [w(0.45, 11), 168, 3]])
  const e = st[9]
  const tail = path(`M${f(e[0] - 3)} ${f(e[1] - 4)} Q${f(e[0] - 14)} ${f(e[1] + 8)} ${f(e[0] - 9)} ${f(e[1] + 24)} Q${f(e[0] - 2)} ${f(e[1] + 10)} ${f(e[0])} ${f(e[1] + 6)} Q${f(e[0] + 2)} ${f(e[1] + 8)} ${f(e[0] + 6)} ${f(e[1] + 16)} Q${f(e[0] + 10)} ${f(e[1] + 4)} ${f(e[0] + 3)} ${f(e[1] - 4)} Z`, dark(c.skin, 0.2), OUT, 1.2)
  const fin = path('M80 66 Q54 78 38 104 Q60 100 80 90 Z', `url(#${id}f)`, OUT, 1.4)
  const fin2 = path('M88 118 Q74 124 68 136 Q82 134 92 128 Z', dark(c.skin, 0.12), OUT, 1.1)
  const body = path(tube(st), `url(#${id}g)`, OUT, 1.6) + `<g opacity="0.55">${both(path(tube(S([[84, 30, 1], [79, 50, 3], [78, 74, 3], [84, 98, 1]])), light(c.skin, 0.75), 'none', 0))}</g>` + blot(id, 'l', 92, 56, 12, 32)
  const gills = both(line('M80 58 q4 2 6 0 M79.5 63 q4 2 6 0 M79.5 68 q4 2 6 0 M80 73 q4 2 6 0', dark(c.skin, 0.55), 1.3))
  const dorsal = path('M100 70 Q107 84 104 100 Q100 104 97.5 100 Q95 84 100 70 Z', dark(c.skin, 0.32), OUT, 1.1) + line('M99 74 Q97 86 98.6 98', light(c.skin, 0.4), 1.1, 'opacity="0.7"')
  const face = both(`<circle cx="85.5" cy="33" r="2.4" fill="#0c0a0a" stroke="${light(c.skin, 0.5)}" stroke-width="0.6"/>` + `<circle cx="94.5" cy="20" r="1" fill="#0c0a0a"/>`)
  let wake = ''
  for (let i = 0; i < 3; i++) wake += line(`M${f(62 - i * 11)} ${f(52 + i * 26)} q-10 16 -8 30 M${f(138 + i * 11)} ${f(52 + i * 26)} q10 16 8 30`, '#d8f0ff', 2.2, `opacity="${f(0.55 - i * 0.14 + 0.1 * wave(ph, i * 0.2))}"`)
  return { defs: vol(`${id}g`, c.skin, 76, 124) + radial(`${id}f`, c.skin, { lift: 0.2 }) + soft(id), under: wake, body: tail + both(fin + fin2) + body + gills + dorsal + face, shadow: tail + both(fin) + body }
}

function crab(c: Colors, ph: number): Drawn {
  const id = 'cr'
  let legs = ''
  for (let i = 0; i < 4; i++) {
    const a = 0.12 + i * 0.36, sw = 3 * wave(ph, i * 0.25)
    const r: Pt = [100 - 38 * Math.cos(a * 0.8), 104 + 20 * Math.sin(a)]
    const k: Pt = [100 - 72 * Math.cos(a * 0.75), 96 + 40 * Math.sin(a) + sw], e: Pt = [100 - 90 * Math.cos(a * 0.72), 116 + 52 * Math.sin(a) + sw]
    legs += path(taper([r, [(r[0] + k[0]) / 2, r[1] - 4], [(r[0] + k[0]) / 2, k[1] - 3], k], 9, 7.5), c.shell, OUT, 1.1) + path(taper([k, [k[0] - 5, k[1] + 5], [e[0] + 1, e[1] - 8], e], 7, 1.2), dark(c.shell, 0.15), OUT, 1)
  }
  const sn = 3 * wave(ph, 0.2)
  const claw = path(taper([[70, 88], [52, 82], [44, 70], [50, 56]], 13, 11), c.shell, OUT, 1.3) + path(`M42 58 Q26 42 ${f(42 - sn)} 18 Q46 28 48 38 Q52 30 ${f(56 + sn)} 20 Q70 40 58 58 Q50 64 42 58 Z`, `url(#${id}h)`, OUT, 1.5) + line('M40 46 Q38 38 41 30', light(c.shell, 0.5), 2, 'opacity="0.6"')
  const shell = path('M50 104 Q50 78 76 72 Q100 66 124 72 Q150 78 150 104 Q144 132 100 138 Q56 132 50 104 Z', `url(#${id}h)`, OUT, 1.7)
  let bumps = ''
  for (const [x, y, r] of [[78, 92, 4], [122, 92, 4], [100, 88, 5], [88, 108, 4.5], [112, 108, 4.5], [100, 122, 3.6], [68, 106, 3], [132, 106, 3], [79, 121, 2.6], [121, 121, 2.6]] as number[][]) bumps += `<circle cx="${x}" cy="${y}" r="${r}" fill="${dark(c.shell, 0.15)}" stroke="${dark(c.shell, 0.45)}" stroke-width="0.8"/><circle cx="${x - r * 0.25}" cy="${y - r * 0.3}" r="${f(r * 0.45)}" fill="${light(c.shell, 0.45)}" opacity="0.8"/>`
  const eyes = both(line('M92 72 L89 62', dark(c.shell, 0.1), 4) + `<circle cx="89" cy="60" r="3.8" fill="#15100c" stroke="${light(c.shell, 0.3)}" stroke-width="1"/><circle cx="87.8" cy="58.6" r="1.1" fill="#fff"/>`)
  return { defs: radial(`${id}h`, c.shell, { lift: 0.4, drop: 0.45 }) + soft(id), body: both(legs) + both(claw) + eyes + shell + blot(id, 'l', 82, 90, 26, 12, 0.7) + bumps + line('M58 112 Q100 134 142 112', light(c.shell, 0.4), 1.4, 'opacity="0.5"'), shadow: both(legs) + both(claw) + shell }
}

/** Whale (an orca's white patches) or dolphin: a smooth body, a blowhole, tail flukes lying flat. */
function cetacean(c: Colors, o: Opts, ph: number): Drawn {
  const dolphin = o.kind === 'dolphin'
  const k = dolphin ? 0.74 : 1
  const sw = 5 * wave(ph, 0.3)
  const st = mid(dolphin ? [[14, 2.6], [22, 4.4], [30, 6], [37, 12], [50, 17], [72, 20], [96, 18], [120, 11.5, 0.3], [142, 6, 0.7], [160, 3.6, 1]] : [[14, 9], [22, 17], [38, 25], [62, 30], [88, 29], [112, 22], [134, 13, 0.4], [152, 7, 0.8], [164, 4.6, 1]], sw)
  const e = st[st.length - 1]
  const fluke = path(`M${f(e[0])} ${f(e[1] - 4)} Q${f(e[0] - 12 * k)} ${f(e[1] + 2)} ${f(e[0] - 34 * k)} ${f(e[1] + 8)} Q${f(e[0] - 24 * k)} ${f(e[1] + 20 * k)} ${f(e[0])} ${f(e[1] + 13 * k)} Q${f(e[0] + 24 * k)} ${f(e[1] + 20 * k)} ${f(e[0] + 34 * k)} ${f(e[1] + 8)} Q${f(e[0] + 12 * k)} ${f(e[1] + 2)} ${f(e[0])} ${f(e[1] - 4)} Z`, 'url(#sf)', OUT, 1.4)
  const w = st[3][2]
  const fin = path(`M${f(102 - w)} ${dolphin ? 58 : 58} Q${f(84 - w)} 66 ${f(76 - w * 0.9)} ${dolphin ? 86 : 94} Q${f(90 - w)} 92 ${f(103 - w)} ${dolphin ? 72 : 80} Z`, 'url(#sf)', OUT, 1.3)
  const patches = dolphin
    ? both(path(tube(S([[85, 44, 1], [82, 60, 3], [82, 82, 3], [87, 104, 1]])), light(c.skin, 0.55), 'none', 0, 'opacity="0.6"'))
    : both(`<ellipse cx="82" cy="40" rx="5" ry="9" transform="rotate(16 82 40)" fill="${c.belly}" stroke="${dark(c.belly, 0.35)}" stroke-width="0.7"/>` + path('M73 74 Q80 92 82 112 Q74 104 71.6 84 Z', c.belly, 'none', 0, 'opacity="0.85"')) + path('M88 98 Q100 90 112 98 Q108 112 100 116 Q92 112 88 98 Z', light(c.skin, 0.45), 'none', 0, 'opacity="0.55"')
  const body = path(tube(st), 'url(#sg)', OUT, 1.7) + patches + blot('s', 'l', 91, 56, 11 * (k + 0.2), 30)
  const dorsal = path(`M100 ${dolphin ? 76 : 74} Q${f(106)} 88 103 104 Q100 107 97.4 104 Q95 88 100 ${dolphin ? 76 : 74} Z`, dark(c.skin, 0.35), OUT, 1.1) + line('M98.8 80 L98.6 100', light(c.skin, 0.4), 1, 'opacity="0.7"')
  const face = `<ellipse cx="100" cy="${dolphin ? 48 : 42}" rx="2.6" ry="1.6" fill="#0c0a0a"/>` + both(`<circle cx="${dolphin ? 88.6 : 76.8}" cy="${dolphin ? 41 : 32}" r="1.8" fill="#0c0a0a" stroke="${light(c.skin, 0.5)}" stroke-width="0.6"/>`)
  return { defs: vol('sg', c.skin, 100 - w, 100 + w) + radial('sf', dark(c.skin, 0.1), { lift: 0.25 }) + soft('s'), under: wakeOf(ph, dolphin ? 34 : 44, 60), body: fluke + both(fin) + body + dorsal + face, shadow: fluke + both(fin) + body }
}

/** A plesiosaur: four long paddles and a snaking neck.  */
function seaReptile(c: Colors, ph: number): Drawn {
  const nk = 7 * wave(ph)
  const sw = 7 * wave(ph, 0.3)
  const st: Station[] = [[100 + nk, 8, 2.6], [100 + nk, 14, 5.4], [100 + nk, 21, 6.2], [100 + nk * 0.7, 29, 4.6], [100 - nk * 0.5, 44, 5.4], [100 - nk * 0.3, 60, 7.6], [100, 74, 17], [100, 90, 27], [100, 108, 28], [100, 126, 20], [100, 140, 10], [100 + sw * 0.6, 158, 5.4], [100 + sw * 1.4, 178, 1.4]]
  const row = 5 * wave(ph, 0.1)
  const paddle = (y: number, back: number, s: number): string => path(`M80 ${y - 5} Q56 ${f(y - 6 + s)} 36 ${f(y + back + s)} Q42 ${f(y + back + 9 + s)} 58 ${f(y + back * 0.7 + 8 + s)} Q72 ${y + 14} 82 ${y + 10} Z`, 'url(#sf)', OUT, 1.4) + line(`M76 ${y + 1} Q58 ${f(y + 1 + s)} 44 ${f(y + back + 2 + s)}`, dark(c.skin, 0.4), 1.2, 'opacity="0.5"')
  const paddles = both(paddle(84, 12, row) + paddle(122, 26, -row))
  let spots = ''
  for (const [x, y, r] of [[92, 88, 4], [107, 92, 5], [94, 104, 5.4], [109, 110, 4.4], [97, 120, 4.4], [101, 78, 3], [104, 130, 3]]) spots += `<circle cx="${x}" cy="${y}" r="${r}" fill="${c.belly}" opacity="0.45"/>`
  const body = path(tube(st), 'url(#sg)', OUT, 1.6) + spots + blot('s', 'l', 90, 96, 12, 22)
  const face = [-1, 1].map((s) => eye(100 + nk + s * 4, 18, 1.5, 1.9, '#ffd23a') + `<circle cx="${f(100 + nk + s * 1.4)}" cy="10" r="0.7" fill="#0c0a0a"/>` + path(`M${f(100 + nk + s * 3.6)} 12 l${f(s * 2.6)} -1.4 l${f(-s * 2)} 3 Z`, '#fff', OUT, 0.3)).join('')
  return { defs: vol('sg', c.skin, 72, 128) + radial('sf', dark(c.skin, 0.1), { lift: 0.25 }) + soft('s'), under: wakeOf(ph, 52, 66), body: paddles + body + face, shadow: paddles + body }
}

/** A sea horse as sailors tell it: a horse's head, mane and forelegs, webbed, and a long scaled fish's tail. */
function seaHorse(c: Colors, ph: number): Drawn {
  const sw = 8 * wave(ph, 0.2)
  const tail = mid([[92, 21], [106, 21], [122, 16, 0.2], [138, 11, 0.6], [154, 7, 1.1], [168, 4.4, 1.5]], sw)
  const e = tail[tail.length - 1]
  const fluke = path(`M${f(e[0])} ${f(e[1] - 4)} Q${f(e[0] - 20)} ${f(e[1])} ${f(e[0] - 27)} ${f(e[1] + 22)} Q${f(e[0] - 10)} ${f(e[1] + 13)} ${f(e[0])} ${f(e[1] + 15)} Q${f(e[0] + 10)} ${f(e[1] + 13)} ${f(e[0] + 27)} ${f(e[1] + 22)} Q${f(e[0] + 20)} ${f(e[1])} ${f(e[0])} ${f(e[1] - 4)} Z`, c.fin, OUT, 1.3) + [-14, -5, 5, 14].map((x) => line(`M${f(e[0] + x * 0.2)} ${f(e[1])} L${f(e[0] + x)} ${f(e[1] + 13)}`, dark(c.fin, 0.35), 0.9, 'opacity="0.7"')).join('')
  // where the tail is, and how wide, at a height
  const tk = (y: number): number => Math.max(0, tail.findIndex((p) => p[1] >= y) - 1)
  const along = (y: number, k: 0 | 2): number => { const a = tail[tk(y)]; const b = tail[tk(y) + 1]; return a[k] + ((b[k] - a[k]) * (y - a[1])) / (b[1] - a[1]) }
  const tx = (y: number): number => along(y, 0)
  const tw = (y: number): number => along(y, 2) * 0.88
  const scales = [108, 117, 126, 135, 144, 153].map((y, i) => line(`M${f(tx(y) - tw(y))} ${y}` + Array.from({ length: 4 }, () => ` q${f(tw(y) * 0.25)} 5 ${f(tw(y) * 0.5)} 0`).join(''), dark(c.skin, 0.4), 1.1, 'opacity="0.6"')).join('')
  const leg = (s: number): string => path(taper([[88, 74], [70, 72], [66, 60 + s], [70, 46 + s]], 14, 6), 'url(#sg)', OUT, 1.2) + path(`M70 ${f(50 + s)} Q56 ${f(46 + s)} 58 ${f(32 + s)} Q66 ${f(38 + s)} 70 ${f(32 + s)} Q74 ${f(38 + s)} 80 ${f(34 + s)} Q80 ${f(46 + s)} 70 ${f(50 + s)} Z`, c.fin, OUT, 1)
  const st = S([[100, 14, 6.4], [100, 19, 8.6], [100, 30, 9.6], [100, 40, 12.6], [100, 50, 12], [100, 62, 13], [100, 76, 20], [100, 90, 23], [100, 104, 21], [100, 114, 14], [100, 119, 5]])
  const p = 3 * wave(ph)
  const body = path(tube(tail), 'url(#sg)', OUT, 1.6) + scales + path(tube(st), 'url(#sg)', OUT, 1.6) + blot('s', 'l', 92, 78, 10, 16)
  let mane = ''
  for (let i = 0; i < 7; i++) mane += path(`M${f(97)} ${44 + i * 8} Q${f(104 + (i % 2) * 5 + p)} ${46 + i * 8} ${f(107 + (i % 2) * 4 + p)} ${56 + i * 8} Q${f(100)} ${54 + i * 8} 96 ${52 + i * 8} Z`, i % 2 ? c.fin : light(c.fin, 0.2), OUT, 0.8)
  const face = both(path('M91 42 L84 30 L96 38 Z', c.fin, OUT, 0.9) + eye(89.6, 36, 1.8, 2.3, '#ffd23a', false) + `<ellipse cx="96" cy="16.5" rx="1.3" ry="1.8" fill="#120d08"/>`)
  return { defs: vol('sg', c.skin, 78, 122) + soft('s'), under: wakeOf(ph, 42, 70), body: fluke + leg(p) + mirror(leg(-p)) + body + mane + face, shadow: fluke + leg(p) + mirror(leg(-p)) + body }
}

/** An eel: one long ribbon of a body with a fin down its back. */
function eel(c: Colors, ph: number): Drawn {
  const st: Station[] = Array.from({ length: 14 }, (_, i) => [100 + (4 + i * 1.7) * Math.sin(i * 0.72 - ph * Math.PI * 2) * Math.min(1, i / 4), 12 + i * 13.2, i === 0 ? 6 : i === 1 ? 12 : i < 4 ? 13.5 : 13.5 - (i - 3) * 1.15])
  const sp = spine(st, 5)
  const back = 'M' + sp.slice(12).map((p) => `${f(p[0])} ${f(p[1])}`).join(' L')
  const body = path(tube(st), 'url(#sg)', OUT, 1.6) + line(back, dark(c.skin, 0.4), 7, 'opacity="0.35"') + line(back, c.fin, 3.4) + sp.filter((_, i) => i > 8 && i % 4 === 0).map((p, i) => `<circle cx="${f(p[0] + (i % 2 ? 1 : -1) * p[2] * 0.55)}" cy="${f(p[1])}" r="${f(p[2] * 0.2)}" fill="${c.belly}" opacity="0.7"/>`).join('')
  const [hx, hy] = st[1]
  const fins = [-1, 1].map((s) => path(`M${f(hx + s * 11)} ${f(hy + 16)} Q${f(hx + s * 24)} ${f(hy + 14)} ${f(hx + s * 27)} ${f(hy + 27)} Q${f(hx + s * 18)} ${f(hy + 27)} ${f(hx + s * 11)} ${f(hy + 25)} Z`, c.fin, OUT, 1)).join('')
  const face = [-1, 1].map((s) => eye(hx + s * 7, hy - 1, 2, 2.4, '#ffd23a') + `<circle cx="${f(hx + s * 2.6)}" cy="${f(hy - 13)}" r="0.9" fill="#0c0a0a"/>`).join('')
  return { defs: vol('sg', c.skin, 78, 122) + soft('s'), body: fins + body + face, shadow: fins + body }
}

/** A deep-bodied fish all jaw (a piranha, a quipper; any big fish). */
function fish(c: Colors, ph: number): Drawn {
  const sw = 7 * wave(ph, 0.3)
  const st = mid([[38, 8], [45, 14], [58, 20], [76, 23], [96, 20], [114, 12, 0.3], [130, 6, 0.8], [140, 4, 1]], sw)
  const e = st[st.length - 1]
  const tail = path(`M${f(e[0] - 3)} ${f(e[1] - 4)} L${f(e[0] - 14)} ${f(e[1] + 24)} Q${f(e[0])} ${f(e[1] + 13)} ${f(e[0] + 14)} ${f(e[1] + 24)} L${f(e[0] + 3)} ${f(e[1] - 4)} Z`, c.fin, OUT, 1.2)
  const fin = path('M80 70 Q58 76 52 98 Q70 98 81 88 Z', c.fin, OUT, 1.1) + line('M78 76 Q66 82 57 94', dark(c.fin, 0.4), 0.9, 'opacity="0.6"')
  let teeth = ''
  for (let i = 0; i < 5; i++) teeth += path(`M${f(90.5 + i * 4.1)} 40 L${f(92.6 + i * 4.1)} 31 L${f(94.7 + i * 4.1)} 40 Z`, '#fbf6e6', OUT, 0.6)
  const scales = [64, 74, 84, 94, 104].map((y, i) => line(`M${f(84 + i * 1.4)} ${y} q4 5 8 0 q4 5 8 0 q4 5 8 0 q4 5 ${f(8 - i * 1.2)} 0`, dark(c.skin, 0.4), 1, 'opacity="0.5"')).join('')
  const body = teeth + path(tube(st), 'url(#sg)', OUT, 1.5) + scales + blot('s', 'l', 92, 70, 10, 20)
  const face = both(eye(83.5, 52, 2.8, 3.4, '#ff5a3a', false)) + line('M88 44 Q100 38 112 44', dark(c.skin, 0.5), 1.6) + path('M100 62 Q104 80 102 102 Q100 104 98 102 Q96 80 100 62 Z', c.fin, OUT, 0.9)
  return { defs: vol('sg', c.skin, 77, 123) + soft('s'), under: wakeOf(ph, 34, 66), body: tail + both(fin) + body + face, shadow: tail + both(fin) + body }
}

/** A turtle; with horns it is a dragon turtle: a spiked shell, a dragon's head and tail. */
function turtle(c: Colors, o: Opts, ph: number): Drawn {
  const dragon = o.kind === 'dragon-turtle'
  const row = 5 * wave(ph)
  const sw = 6 * wave(ph, 0.2)
  const flip = (y: number, dy: number, s: number): string => path(`M66 ${y} Q40 ${f(y + dy * 0.3 + s)} 20 ${f(y + dy + s)} Q24 ${f(y + dy + 12 + s)} 42 ${f(y + dy * 0.6 + 14 + s)} Q58 ${y + 18} 70 ${y + 16} Z`, 'url(#sf)', OUT, 1.5) + [0, 1, 2].map((i) => `<ellipse cx="${f(56 - i * 11)}" cy="${f(y + 8 + dy * (0.25 + i * 0.22) + s * (0.4 + i * 0.25))}" rx="4" ry="3" fill="${dark(c.skin, 0.25)}" opacity="0.6"/>`).join('') + (dragon ? [0, 1, 2].map((i) => path(taper([[23 + i * 5, y + dy + 4 + i * 4 + s], [17 + i * 5, y + dy + 4 + i * 5 + s], [13 + i * 5, y + dy + 7 + i * 5 + s], [10 + i * 5, y + dy + 11 + i * 5 + s]], 4, 0.8), '#efe6cf', OUT, 0.6)).join('') : '')
  const legs = flip(66, -14, row) + mirror(flip(66, -14, -row)) + flip(122, 16, -row * 0.6) + mirror(flip(122, 16, row * 0.6))
  const tail = path(taper([[100, 148], [100 + sw * 0.5, 164], [100 + sw * 1.4, 178], [100 + sw * 2, dragon ? 197 : 172]], dragon ? 16 : 9, 1.6), 'url(#sf)', OUT, 1.3)
  // the shell: a rim of small plates, a ridge of five and two rows of four
  const shell = `<ellipse cx="100" cy="104" rx="48" ry="52" fill="${dark(c.shell, 0.3)}" stroke="${OUT}" stroke-width="1.8"/>` + Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * Math.PI * 2; return line(`M${f(100 + Math.cos(a) * 39)} ${f(104 + Math.sin(a) * 43)} L${f(100 + Math.cos(a) * 47)} ${f(104 + Math.sin(a) * 51)}`, OUT, 1.1) }).join('') + `<ellipse cx="100" cy="104" rx="39.5" ry="43.5" fill="url(#ss)" stroke="${OUT}" stroke-width="1.3"/>`
  const hex = (x: number, y: number, rx: number, ry: number): string => path(`M${f(x - rx)} ${f(y)} L${f(x - rx * 0.55)} ${f(y - ry)} L${f(x + rx * 0.55)} ${f(y - ry)} L${f(x + rx)} ${f(y)} L${f(x + rx * 0.55)} ${f(y + ry)} L${f(x - rx * 0.55)} ${f(y + ry)} Z`, light(c.shell, 0.12), dark(c.shell, 0.55), 1.5) + path(`M${f(x - rx * 0.6)} ${f(y - ry * 0.1)} L${f(x - rx * 0.35)} ${f(y - ry * 0.6)} L${f(x + rx * 0.3)} ${f(y - ry * 0.6)} L${f(x + rx * 0.1)} ${f(y)} Z`, light(c.shell, 0.45), 'none', 0, 'opacity="0.55"')
  const plates = [72, 88, 104, 120, 136].map((y, i) => hex(100, y, i === 0 || i === 4 ? 9.5 : 12.5, 8)).join('') + both([80, 96, 112, 128].map((y, i) => hex(i === 0 || i === 3 ? 79.5 : 75.5, y, i === 0 || i === 3 ? 9 : 11, 7.6)).join(''))
  const spikes = dragon ? [70, 86, 102, 118, 134].map((y) => path(`M${94} ${y - 3} L100 ${y + 13} L106 ${y - 3} Q100 ${y - 8} 94 ${y - 3} Z`, '#e0d4b4', OUT, 1)).join('') + both([80, 98, 116].map((y) => path(`M70 ${y - 4} L64 ${y + 9} L77 ${y + 2} Z`, '#e0d4b4', OUT, 0.9)).join('')) : ''
  const nod = 1.5 * wave(ph, 0.3)
  const head = dragon
    ? both(path(taper([[88, 38], [80, 46], [76, 54], [78, 64]], 7, 1.4), '#e0d4b4', OUT, 1)) + path(tube(S([[100, 6 + nod, 7], [100, 12 + nod, 10], [100, 22, 10.5], [100, 32, 15], [100, 42, 15], [100, 54, 14], [100, 62, 12]])), 'url(#sh)', OUT, 1.6) + both(path('M87 30 L78 26 L84 36 Z', c.skin, OUT, 0.9) + eye(90, 28, 2.4, 2.8, '#ffcf3a', true, 20) + `<circle cx="95.6" cy="${f(10 + nod)}" r="1.3" fill="#120d08"/>`) + line('M100 14 L100 52', dark(c.skin, 0.45), 2, 'stroke-dasharray="3 2.4"')
    : path(tube(S([[100, 26 + nod, 5], [100, 32 + nod, 9.6], [100, 41, 11.4], [100, 50, 9], [100, 60, 8]])), 'url(#sh)', OUT, 1.5) + both(eye(91.4, 37, 1.9, 2.2, '#2a1c10', false) + `<circle cx="98" cy="${f(28 + nod)}" r="0.7" fill="#120d08"/>`)
  return { defs: radial('sf', c.skin, { lift: 0.2 }) + radial('sh', c.skin, { lift: 0.32 }) + radial('ss', c.shell, { cx: '38%', cy: '30%', lift: 0.3 }) + soft('s'), body: tail + legs + head + shell + plates + blot('s', 'l', 84, 86, 24, 26, 0.6) + spikes, shadow: tail + legs + head + shell }
}

/** A scorpion: pincers ahead, eight legs, a jointed tail curling back over its own body. */
function scorpion(c: Colors, ph: number): Drawn {
  const sn = 2.6 * wave(ph, 0.2)
  let legs = ''
  for (let i = 0; i < 4; i++) {
    const y = 84 + i * 9
    const s = 3 * wave(ph, i * 0.25)
    const kx = 100 - 46 - i * 2
    const ky = y - 12 + i * 8 + s
    legs += path(taper([[86, y], [(86 + kx) / 2, y - 6 + i * 2], [(86 + kx) / 2, ky], [kx, ky]], 6.6, 5), c.shell, OUT, 1) + path(taper([[kx, ky], [kx - 6, ky + 6], [kx - 11, ky + 14], [kx - 15, ky + 22 + i * 2]], 5, 1), dark(c.shell, 0.15), OUT, 0.9)
  }
  const pin = path(taper([[84, 74], [62, 74], [54, 62], [58, 48]], 11, 10), c.shell, OUT, 1.3) + path(`M50 50 Q38 34 ${f(52 - sn)} 12 Q54 24 57 32 Q60 24 ${f(64 + sn)} 14 Q74 34 66 50 Q58 57 50 50 Z`, 'url(#sh)', OUT, 1.4) + line('M49 40 Q47 32 50 24', light(c.shell, 0.5), 1.7, 'opacity="0.6"')
  let body = path('M84 72 Q86 62 100 61 Q114 62 116 72 L117 84 Q100 90 83 84 Z', 'url(#sh)', OUT, 1.5)
  for (let i = 0; i < 6; i++) { const y = 84 + i * 9; const w = [19, 21, 21.5, 20.5, 18, 14][i]; body += path(`M${100 - w} ${y} Q100 ${y - 4} ${100 + w} ${y} L${f(100 + w * 0.96)} ${y + 9} Q100 ${y + 14} ${f(100 - w * 0.96)} ${y + 9} Z`, 'url(#sh)', OUT, 1.2) + line(`M${100 - w * 0.6} ${y + 3} Q100 ${y} ${100 + w * 0.2} ${y + 2}`, light(c.shell, 0.5), 1.2, 'opacity="0.5"') }
  // the tail runs out behind, then curls up and forward to one side with the sting over the flank
  const t: Pt[] = [[100, 146], [103 + sn, 158], [113 + sn, 168], [127 + sn, 171], [139 + sn, 163], [144 + sn, 149]]
  const tail = t.map((p, i) => `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(9 - i * 0.7)}" fill="url(#sh)" stroke="${OUT}" stroke-width="1.2"/>`).join('') + path(taper([[144 + sn, 146], [146 + sn, 134], [138 + sn, 126], [129 + sn, 128]], 9, 1), c.fin, OUT, 1.1)
  const eyes = both(`<circle cx="96.6" cy="70" r="1.7" fill="#0c0a08"/><circle cx="90" cy="66" r="1" fill="#0c0a08"/>`)
  return { defs: radial('sh', c.shell, { lift: 0.4, drop: 0.45 }), body: both(legs) + both(pin) + body + eyes + tail, shadow: both(legs) + both(pin) + body + tail }
}

export const SEA_KINDS = ['shark', 'whale', 'dolphin', 'sea-reptile', 'sea-horse', 'eel', 'fish', 'turtle', 'dragon-turtle', 'crab', 'scorpion'] as const
export const SEA_SLOTS = { skin: 'Skin or scales', belly: 'Pale patches', fin: 'Fins, mane, sting', shell: 'Shell' }
export const SEA_PRESETS: Record<string, Colors> = {
  shark: { skin: '#66788a', belly: '#d8dee2', fin: '#4a5a6a', shell: '#6a7a5a' },
  whale: { skin: '#262a32', belly: '#f0f0ec', fin: '#1a1e24', shell: '#6a7a5a' },
  dolphin: { skin: '#6a8698', belly: '#dfe6ea', fin: '#4a6474', shell: '#6a7a5a' },
  'sea-reptile': { skin: '#3e6a72', belly: '#a8c8b0', fin: '#2e525a', shell: '#6a7a5a' },
  'sea-horse': { skin: '#4a8a92', belly: '#cfe6dc', fin: '#d8a04a', shell: '#6a7a5a' },
  eel: { skin: '#4e5a2e', belly: '#d8c860', fin: '#c8b04a', shell: '#6a7a5a' },
  fish: { skin: '#5a6a72', belly: '#d8dee2', fin: '#c04a2a', shell: '#6a7a5a' },
  turtle: { skin: '#6a7e4a', belly: '#d8d0a0', fin: '#5a6e3e', shell: '#7a5a34' },
  'dragon-turtle': { skin: '#4a7462', belly: '#c8d0a0', fin: '#3a5e4e', shell: '#6a5a3a' },
  crab: { skin: '#c8552e', belly: '#f0c8a0', fin: '#a83e1e', shell: '#c8552e' },
  scorpion: { skin: '#6a4a2a', belly: '#c8a870', fin: '#2a1a10', shell: '#8a5a2e' },
  black: { skin: '#2e2c34', belly: '#8a8896', fin: '#8a1e1e', shell: '#34323c' },
  pale: { skin: '#c8ccd0', belly: '#f6f6f2', fin: '#9aa4ac', shell: '#cfc8b8' }
}
export const seaPreset = (o: Opts): string => String(o.kind)

export function drawSeaBeast(c: Colors, o: Opts, phase: number): Drawn {
  switch (o.kind) {
    case 'whale':
    case 'dolphin':
      return cetacean(c, o, phase)
    case 'sea-reptile':
      return seaReptile(c, phase)
    case 'sea-horse':
      return seaHorse(c, phase)
    case 'eel':
      return eel(c, phase)
    case 'fish':
      return fish(c, phase)
    case 'turtle':
    case 'dragon-turtle':
      return turtle(c, o, phase)
    case 'crab':
      return crab(c, phase)
    case 'scorpion':
      return scorpion(c, phase)
    default:
      return shark(c, phase)
  }
}
