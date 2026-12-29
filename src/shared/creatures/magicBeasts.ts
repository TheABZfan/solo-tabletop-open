/**
 * Beasts that magic made, seen from above: a plated burrower with a dorsal fin, a long horned lightning serpent on
 * twelve legs, a firebird, an iron bull breathing poison. All original drawings.
 */

import { OUT, TAU, both, dark, eye, f, glow, light, line, path, radial, taper, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { at, furPoints, furStrokes, smooth, tube, type Station } from './furKit'
import { bruteArms, fist } from './brute'
import { manyLegs, walking } from './gait'
import { blot, soft, vol } from './volume'
import { backPlates, scaleRows } from './wyrms'

const S = (p: [number, number, number][]): Station[] => p
const talons = (x: number, y: number, L: number, col: string, dir = -1): string => [-0.8, 0, 0.8].map((a) => path(taper([[x + a * 6, y], [x + a * 10, y + dir * L * 0.4], [x + a * 11, y + dir * L * 0.7], [x + a * 8, y + dir * L]], 5.4, 0.9), col, OUT, 0.8)).join('')

/** A bullet of armour plates with a shovel snout and a fin like a shark's. */
function burrower(c: Colors, ph: number): Drawn {
  const st = 3 * wave(ph)
  const legs = walking({ root: [66, 86], foot: [58, 68], w: [32, 22] }, { root: [68, 130], foot: [60, 146], w: [34, 21] }, { fill: 'url(#mbq)', skin: dark(c.body, 0.1), claw: c.claw, toes: 3, nail: 12 }, ph)
  const tail = path(taper([[100, 150], [100 + st, 166], [100 + st * 2, 176], [100 + st * 3, 190]], 26, 5), 'url(#mbb)', OUT, 1.5)
  let hide = path(tube(S([[100, 22, 9], [100, 34, 22], [100, 54, 33], [100, 80, 40], [100, 108, 40], [100, 134, 32], [100, 154, 17], [100, 162, 8]])), 'url(#mbb)', OUT, 1.8)
  for (let i = 5; i >= 0; i--) { const y = 66 + i * 17; const w = [35, 40, 41, 38, 32, 22][i]; hide += path(`M${100 - w} ${y + 3} Q${100 - w * 0.5} ${y - 15} 100 ${y - 17} Q${100 + w * 0.5} ${y - 15} ${100 + w} ${y + 3} L${100 + w - 4} ${y + 11} Q100 ${y + 6} ${100 - w + 4} ${y + 11} Z`, 'url(#mbb)', OUT, 1.4) + line(`M${f(100 - w * 0.8)} ${y - 3} Q${f(100 - w * 0.4)} ${y - 12} 98 ${y - 13.4}`, light(c.body, 0.5), 1.8, 'opacity="0.55"') }
  const fin = path(`M100 72 Q${f(90)} 94 ${f(94 + st)} 126 Q100 132 ${f(106 + st)} 126 Q110 94 100 72 Z`, dark(c.plate, 0.05), OUT, 1.5) + line(`M100 78 Q${f(97 + st * 0.6)} 100 ${f(99 + st)} 124`, light(c.plate, 0.4), 2)
  const maw = both(path('M100 17 Q82 20 74 40 L80 47 Q88 31 100 27 Z', c.plate, OUT, 1.4) + [0, 1, 2, 3].map((i) => path(`M${f(94 - i * 5.4)} ${f(20 + i * 5)} l-3 -7 l7 4 Z`, '#f0e6cc', OUT, 0.7)).join('') + eye(81, 53, 4.4, 4, c.eye, true, -30) + line('M74 50 L88 47', dark(c.body, 0.55), 2.4))
  return { defs: vol('mbb', c.body, 58, 142) + radial('mbq', dark(c.body, 0.1), { lift: 0.28 }) + soft('mb'), body: tail + legs + hide + blot('mb', 'l', 84, 74, 16, 30) + fin + maw, shadow: tail + legs + hide }
}

/** A crocodile-headed serpent forty feet long, horned, on six pairs of legs, lightning in its throat. */
function stormSerpent(c: Colors, ph: number): Drawn {
  const n = 17
  const st: Station[] = Array.from({ length: n }, (_, i) => { const u = i / (n - 1); return [100 + 31 * Math.sin(u * 6.9 + 0.1 - 0.5 * wave(ph)) * Math.min(1, u * 1.7), 50 + u * 142, u < 0.1 ? 15 + u * 50 : 20 * Math.pow(1 - Math.max(0, u - 0.45) / 0.55, 0.8) + 1.2] })
  const legs = manyLegs(st, [0.08, 0.2, 0.32, 0.44, 0.56, 0.68], { fill: 'url(#mbh)', skin: c.body, claw: c.claw, nail: 6.5, toes: 3 }, ph, { w: 13, out: 9, reach: 10 })
  // belly plates show as a pale edge along each flank, the back has a dark saddle and a ridge of plates
  const edge = [-1, 1].map((v) => line('M' + Array.from({ length: 22 }, (_, i) => at(st, 0.05 + i * 0.041, v * 0.8).map(f).join(' ')).join(' L'), c.plate, 3.4, 'opacity="0.55" stroke-dasharray="4.4 4"')).join('')
  const body = path(tube(st), 'url(#mbh)', OUT, 1.8) + edge + scaleRows(st, c.body, { rows: 32, n: 5, from: 0.03, to: 0.96, w: 1.2 }) + backPlates(st, c.plate, { from: 0.04, to: 0.96, n: 22, size: 1.35, wide: 0.5 })
  const bolt = line('M92 14 l-9 -5 l3 -4 l-10 -3 M100 12 l3 -6 l-5 -2 l4 -5 M108 14 l8 -6 l-2 -3 l9 -4', OUT, 3.6, 'opacity="0.5"') + line('M92 14 l-9 -5 l3 -4 l-10 -3 M100 12 l3 -6 l-5 -2 l4 -5 M108 14 l8 -6 l-2 -3 l9 -4', light(c.eye, 0.5), 1.8)
  const under = `<circle cx="100" cy="14" r="${f(19 + 2 * wave(ph))}" fill="url(#mbg)"/>`
  const hs = S([[100, 9, 6.4], [100, 13, 9.4], [100, 24, 9.6], [100, 34, 12], [100, 43, 18], [100, 53, 17.4], [100, 62, 10], [100, 68, 4]])
  const horns = both(path(taper([[88, 47], [72, 46], [64, 58], [68, 78]], 9.4, 1.4), c.claw, OUT, 1.2) + line('M79 45 l2 7 M72 48 l5 5 M67.6 54 l6 3', dark(c.claw, 0.45), 1.1, 'opacity="0.7"') + path(taper([[86, 40], [76, 36], [70, 38], [66, 44]], 6, 1), c.claw, OUT, 1))
  const head = horns + both([0, 1, 2, 3, 4].map((i) => path(`M${f(90.6 - (i > 3 ? 1 : 0))} ${12 + i * 5} l-4.6 1.4 l4.4 3 Z`, '#f4ecd4', OUT, 0.6)).join('')) + path(tube(hs), 'url(#mbh)', OUT, 1.7) + scaleRows(hs, c.body, { rows: 5, n: 4, from: 0.55, to: 0.95, w: 1.1 }) + both(eye(88.4, 41, 3.8, 4.2, c.eye, true, 16) + line('M81.6 38.6 L95 37', OUT, 4.4) + line('M81.6 38.6 L95 37', light(c.body, 0.18), 2.6) + `<ellipse cx="96.2" cy="12.6" rx="1.4" ry="2" fill="${OUT}"/>`) + line('M100 17 V58', dark(c.body, 0.5), 1.6, 'opacity="0.55"') + [[96, 24], [104, 28], [96, 32]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.5" fill="${light(c.body, 0.35)}" stroke="${dark(c.body, 0.5)}" stroke-width="0.6"/>`).join('')
  return { defs: radial('mbh', c.body, { lift: 0.32, drop: 0.45 }) + glow('mbg', c.eye), under, body: legs + body + bolt + head, shadow: legs + path(tube(st), OUT) + head }
}

/** A spike of crystal from p, pointing along a (radians): one face lit, one in shade. */
function shard(p: Pt, a: number, L: number, w: number, col: string): string {
  const q = (u: number, v: number): string => `${f(p[0] + Math.cos(a) * L * u - Math.sin(a) * w * v)} ${f(p[1] + Math.sin(a) * L * u + Math.cos(a) * w * v)}`
  // the face turned to the upper left takes the light
  const k = Math.cos(a) + Math.sin(a) > 0 ? 1 : -1
  return path(`M${q(-0.12, -0.7)} L${q(0.55, -1)} L${q(1, 0)} L${q(0.55, 1)} L${q(-0.12, 0.7)} Z`, col, OUT, 1.3) + path(`M${q(-0.12, 0)} L${q(0.5, 0.12)} L${q(1, 0)} L${q(0.55, k)} L${q(-0.12, k * 0.7)} Z`, light(col, 0.5), 'none', 0, 'opacity="0.75"') + path(`M${q(-0.12, 0)} L${q(0.5, 0.12)} L${q(1, 0)} L${q(0.55, -k)} L${q(-0.12, -k * 0.7)} Z`, dark(col, 0.45), 'none', 0, 'opacity="0.5"') + line(`M${q(0, 0)} L${q(0.5, 0.12)} L${q(0.96, 0)}`, '#ffffff', 1, 'opacity="0.7"')
}

/** A great firebird: burning wings spread, a trailing tail of flame, a crest of sparks. */
function firebird(c: Colors, ph: number): Drawn {
  const fl = 5 * wave(ph)
  const feather = (a: Pt, b: Pt, w: number, col: string): string => path(taper([a, [a[0] + (b[0] - a[0]) * 0.4, a[1] + (b[1] - a[1]) * 0.15 - 3], [a[0] + (b[0] - a[0]) * 0.8, a[1] + (b[1] - a[1]) * 0.6], b], w, w * 0.35), col, OUT, 1)
  let wing = ''
  for (let i = 0; i < 9; i++) { const a = Math.PI + 0.62 - i * 0.16; const L = 92 - Math.abs(i - 3) * 5; wing += feather([86, 78 + i * 2.6], [100 + Math.cos(a) * L, 92 + Math.sin(a) * L * 0.8 + fl * (1 - i / 9)], 16, i % 2 ? c.body : c.plate) }
  for (let i = 0; i < 6; i++) { const a = Math.PI + 0.42 - i * 0.2; const L = 54 - Math.abs(i - 2) * 3; wing += feather([87, 80 + i * 2.6], [100 + Math.cos(a) * L, 90 + Math.sin(a) * L * 0.7 + fl * 0.4], 13, i % 2 ? light(c.body, 0.18) : light(c.plate, 0.2)) }
  let tail = ''
  for (const [k, L] of [[-2, 46], [2, 46], [-1, 64], [1, 64], [0, 76]] as const) { const w = 6 * wave(ph, k * 0.17); tail += path(taper([[100 + k * 4, 122], [100 + k * 8 + w, 122 + L * 0.4], [100 + k * 11 - w, 122 + L * 0.7], [100 + k * 13 + w, 120 + L]], 13, 2), k % 2 ? c.plate : c.body, OUT, 1.1) + `<circle cx="${f(100 + k * 12 + w * 0.8)}" cy="${f(116 + L)}" r="5" fill="${c.eye}" stroke="${OUT}" stroke-width="0.9"/><circle cx="${f(100 + k * 12 + w * 0.8)}" cy="${f(116 + L)}" r="2.2" fill="${c.body}"/>` }
  const body = path(tube(S([[100, 60, 9], [100, 74, 18], [100, 94, 21], [100, 114, 15], [100, 130, 7]])), 'url(#mbh)', OUT, 1.5) + [0, 1, 2, 3].map((i) => line(`M${88 + i} ${80 + i * 11} q6 7 12 0 q6 7 12 0`, dark(c.body, 0.35), 1.3, 'opacity="0.6"')).join('')
  const head = [-2, -1, 0, 1, 2].map((k) => path(taper([[100 + k * 2, 52], [100 + k * 5, 60], [100 + k * 8 + fl * 0.3, 66], [100 + k * 9 + fl * 0.4, 74]], 5, 1), c.eye, OUT, 0.8)).join('') + path(tube(S([[100, 34, 5], [100, 40, 10], [100, 50, 12], [100, 62, 9]])), 'url(#mbh)', OUT, 1.4) + path('M95 38 Q97 28 100 20 Q103 28 105 38 Q100 42 95 38 Z', c.claw, OUT, 1) + both(eye(93, 45, 2.8, 2.8, '#fff4c0', false))
  const sparks = [[30, 52], [168, 46], [52, 150], [150, 156], [22, 118], [178, 112]].map(([x, y], i) => `<circle cx="${x}" cy="${f(y - 7 * wave(ph, i * 0.19))}" r="${f(2 + (i % 3) * 0.7)}" fill="${c.eye}" opacity="0.9"/>`).join('')
  return { defs: radial('mbh', c.body, { lift: 0.3 }) + glow('mbg', c.eye), under: `<ellipse cx="100" cy="96" rx="${f(94 + 3 * wave(ph))}" ry="82" fill="url(#mbg)" opacity="0.7"/>` + sparks, body: tail + both(wing) + body + head, shadow: tail + both(wing) + body }
}

/** A bull of iron plates, steaming green at the nostrils. */
function ironBull(c: Colors, ph: number): Drawn {
  const st = 3 * wave(ph)
  const leg = (x: number, y: number, dy: number): string => path(taper([[x + 12, y], [x + 2, y - 2], [x, y - 8 * Math.sign(dy)], [x + 1, y + dy]], 17, 11), dark(c.body, 0.15), OUT, 1.4) + path(`M${x - 6} ${f(y + dy)} h14 l1 ${dy > 0 ? 8 : -8} h-16 Z`, c.claw, OUT, 1.1)
  const legs = both(leg(62, 74, -20 + st)) + both(leg(66, 136, 14 - st))
  const tail = path(taper([[100, 150], [104 + st, 164], [96 - st, 174], [102 + st, 186]], 6, 3), dark(c.body, 0.2), OUT, 1.1) + path(`M${f(102 + st)} 180 l-6 14 h12 Z`, c.plate, OUT, 1)
  const st0 = S([[100, 58, 20], [100, 72, 35], [100, 92, 36], [100, 116, 29], [100, 138, 28], [100, 152, 14]])
  let body = path(tube(st0), 'url(#mbb)', OUT, 1.8) + blot('mb', 'l', 86, 84, 14, 30)
  for (let i = 5; i >= 0; i--) { const y = 74 + i * 13; const w = at(st0, (y - 58) / 94, 1)[0] - 100; body += path(`M${f(100 - w * 0.96)} ${y - 5} Q100 ${y - 14} ${f(100 + w * 0.96)} ${y - 5} L${f(100 + w * 0.94)} ${y + 5} Q100 ${y + 15} ${f(100 - w * 0.94)} ${y + 5} Z`, 'url(#mbb)', dark(c.body, 0.6), 1.2) + both(`<circle cx="${f(100 - w * 0.72)}" cy="${y}" r="1.8" fill="${c.plate}" stroke="${OUT}" stroke-width="0.6"/>`) }
  const head = both(path(taper([[88, 48], [62, 50], [50, 34], [62, 14]], 13, 2), c.claw, OUT, 1.4)) + both(path('M86 54 L72 58 L84 64 Z', c.body, OUT, 1)) + path(tube(S([[100, 18, 9], [100, 24, 12], [100, 38, 14], [100, 52, 19], [100, 64, 16], [100, 70, 8]])), 'url(#mbb)', OUT, 1.6) + path('M92 26 L108 26 L111 48 L100 58 L89 48 Z', c.plate, OUT, 1.1) + both(eye(87, 45, 3.4, 3, c.eye, false)) + both(`<ellipse cx="95" cy="19.6" rx="2" ry="1.6" fill="${OUT}"/>`)
  const breath = [[-8, 2, 9], [8, -2, 9], [0, -6, 12]].map(([x, y, r], i) => `<circle cx="${f(100 + x + 2 * wave(ph, i * 0.3))}" cy="${f(8 + y)}" r="${r}" fill="${c.eye}" opacity="0.28"/>`).join('')
  return { defs: vol('mbb', c.body, 62, 138) + soft('mb'), under: breath, body: legs + tail + body + head, shadow: legs + tail + body + head }
}

/** A low, long-armed prowler with a crooked back, quills or scales, and a jaw too big for it: for monsters no one has drawn. */
function prowler(c: Colors, o: Opts, ph: number): Drawn {
  const st = 3 * wave(ph)
  const spiny = o.kind === 'prowler'
  const legs = walking({ root: [75, 84], foot: [64, 64], w: [26, 16] }, { root: [79, 128], foot: [72, 146], w: [30, 15] }, { fill: 'url(#mbh)', skin: c.body, claw: c.claw, nail: 11 }, ph)
  const tail = path(taper([[100, 140], [108 + st, 160], [92 - st, 174], [106 + st * 2, 194]], 17, 2.4), 'url(#mbh)', OUT, 1.4)
  const st0 = S([[100, 56, 17], [100, 72, 31], [100, 92, 32], [100, 114, 23], [100, 134, 20], [100, 148, 9]])
  let body = path(tube(st0, spiny ? { jag: 2.4, seed: 5 } : {}), 'url(#mbb)', OUT, 1.7) + blot('mb', 'l', 86, 82, 15, 26)
  if (spiny) for (let i = 0; i < 7; i++) for (const k of [-1, 1]) { const y = 74 + i * 11; body += path(taper([[100 + k * 5, y], [100 + k * 12, y + 3], [100 + k * 18, y + 8], [100 + k * (22 - i * 0.8), y + 17]], 5.4, 0.8), c.plate, OUT, 0.9) }
  else { const pts: Pt[] = []; for (let i = 0; i < 8; i++) pts.push([100, 68 + i * 11]); body += pts.map((p, i) => path(smooth([[p[0] - 13 + i * 0.7, p[1] + 3], [p[0], p[1] - 7], [p[0] + 13 - i * 0.7, p[1] + 3], [p[0], p[1] + 9]]), c.plate, OUT, 1.1)).reverse().join('') }
  const head = both(path(taper([[88, 48], [74, 50], [66, 58], [66, 72]], 9, 1.4), c.claw, OUT, 1.1)) + path(tube(S([[100, 14, 7], [100, 22, 14], [100, 36, 17], [100, 50, 20], [100, 62, 14], [100, 68, 6]])), 'url(#mbh)', OUT, 1.6) + both([0, 1, 2, 3].map((i) => path(`M${f(88.6 - i * 1.5)} ${f(17 + i * 6)} l-5 -1 l4 5 Z`, '#f4ecd4', OUT, 0.6)).join('') + eye(88, 43, 4, 3.6, c.eye, true, -20) + `<circle cx="96" cy="17" r="1.3" fill="${OUT}"/>`)
  return { defs: vol('mbb', c.body, 64, 136) + radial('mbh', c.body, { lift: 0.3 }) + soft('mb'), body: tail + legs + body + head, shadow: tail + legs + body + head }
}

export const MAGIC_BEAST_KINDS = ['burrower', 'storm-serpent', 'firebird', 'iron-bull', 'prowler', 'plated-prowler'] as const
export const MAGIC_BEAST_SLOTS = { body: 'Hide or feathers', plate: 'Plates, fin, quills', claw: 'Claws, horns, beak', eye: 'Eyes, sparks, breath' }
export const MAGIC_BEAST_PRESETS: Record<string, Colors> = {
  burrower: { body: '#7a7e88', plate: '#4e5a6a', claw: '#e0d8c4', eye: '#ffcf3a' },
  'storm-serpent': { body: '#2e5a9a', plate: '#8ab8e0', claw: '#e0d8c4', eye: '#a8e8ff' },
  firebird: { body: '#e8641e', plate: '#c82a1a', claw: '#3a2418', eye: '#ffd84a' },
  'iron-bull': { body: '#5a626a', plate: '#8a929a', claw: '#c8ccd0', eye: '#8ae04a' },
  prowler: { body: '#6a5a4a', plate: '#2e2620', claw: '#d8ccb0', eye: '#ffb03a' },
  'plated-prowler': { body: '#4a6a52', plate: '#a8a06a', claw: '#d8ccb0', eye: '#ff5a2a' },
  amethyst: { body: '#4a4658', plate: '#a35ae0', claw: '#ded4c4', eye: '#f0b8ff' },
  crystal: { body: '#5a6470', plate: '#d4ecf6', claw: '#e8e8ec', eye: '#e8fbff' },
  emerald: { body: '#3c4c44', plate: '#2fbf74', claw: '#ded4c4', eye: '#b4ffd0' },
  sapphire: { body: '#3e4860', plate: '#3a7ae8', claw: '#ded4c4', eye: '#b8dcff' },
  topaz: { body: '#5a4a38', plate: '#f0a02a', claw: '#e4d8c0', eye: '#ffe8a0' },
  rust: { body: '#8a4a2a', plate: '#3a2018', claw: '#e0d4b8', eye: '#ffe03a' },
  slate: { body: '#566070', plate: '#a8b4c4', claw: '#d8d4cc', eye: '#ff6a3a' },
  moss: { body: '#5a6a3a', plate: '#2e3a22', claw: '#d8ccb0', eye: '#e8e03a' },
  dusk: { body: '#3e3448', plate: '#8a6aa8', claw: '#b8a8c0', eye: '#e04aff' },
  pale: { body: '#c8c0b0', plate: '#8a7a6a', claw: '#4a4038', eye: '#d8301e' },
  frost: { body: '#a8c4d8', plate: '#e8f2f8', claw: '#4a5a6a', eye: '#2a8aff' }
}
export const magicBeastPreset = (o: Opts): string => String(o.kind)
export function drawMagicBeast(c: Colors, o: Opts, phase: number): Drawn {
  switch (o.kind) {
    case 'storm-serpent':
      return stormSerpent(c, phase)
    case 'firebird':
      return firebird(c, phase)
    case 'iron-bull':
      return ironBull(c, phase)
    case 'prowler':
    case 'plated-prowler':
      return prowler(c, o, phase)
    default:
      return burrower(c, phase)
  }
}
