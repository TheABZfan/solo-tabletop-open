/**
 * Winged and many-headed beasts of legend seen from above: griffon, hippogriff, manticore, chimera, peryton,
 * cockatrice, basilisk. Lion and horse bodies come from the animals. All original.
 */

import { drawAnimal } from './animals'
import { featherWing } from './celestials'
import { OUT, batWing, both, dark, eye, f, glow, light, line, mirror, path, radial, taper, wave, wingGrad, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { at, furPoints, furStrokes, tube, type Station } from './furKit'
import { manyLegs } from './gait'
import { blot, mid, soft, vol } from './volume'
import { backPlates, scaleRows } from './wyrms'

const S = (p: [number, number, number][]): Station[] => p

function eagleHead(y: number, plume: string, beak: string, k = 1): string {
  const ruff = tube(S([[100, y - 8, 6 * k], [100, y, 13 * k], [100, y + 12, 18 * k], [100, y + 26, 22 * k], [100, y + 38, 12 * k]]), { jag: 3.6, seed: 5, from: 0.25, to: 1, per: 7 })
  let s = path(ruff, 'url(#gh)', OUT, 1.4)
  s += furStrokes(furPoints(S([[100, y + 2, 11], [100, y + 14, 16], [100, y + 30, 19], [100, y + 38, 10]]), 34, 4, { fan: 1.2 }), 7, dark(plume, 0.35), 1.1, 0.55)
  s += path(`M${f(100 - 7 * k)} ${y - 4} Q${f(100 - 6 * k)} ${y - 15 * k} 100 ${y - 24 * k} Q${f(100 + 6 * k)} ${y - 15 * k} ${f(100 + 7 * k)} ${y - 4} Q100 ${y + 1} ${f(100 - 7 * k)} ${y - 4} Z`, beak, OUT, 1.1)
  s += line(`M100 ${y - 4} L100 ${f(y - 19 * k)}`, light(beak, 0.5), 1.3, 'opacity="0.7"')
  s += both(eye(100 - 8.6 * k, y + 3, 2.6, 3, '#ffc83a', false) + line(`M${f(100 - 12 * k)} ${y - 1} L${f(100 - 4 * k)} ${y + 1}`, dark(plume, 0.6), 1.8))
  return s
}
const plumeDef = (c: string): string => radial('gh', c, { cx: '42%', cy: '30%', r: '75%', lift: 0.4 })

function griffon(c: Colors, o: Opts, ph: number): Drawn {
  const horse = o.body === 'horse'
  const coat: Colors = { body: c.coat, back: dark(c.coat, 0.3), belly: light(c.coat, 0.3), mark: dark(c.coat, 0.4), claw: '#2a2420', eye: c.eye, nose: '#2a1e18' }
  const b = drawAnimal(coat, { kind: horse ? 'horse' : 'cat', headless: true }, ph)
  const k = 0.07 * wave(ph, 0.1)
  const wings = both(featherWing({ sh: [90, 88], ang: Math.PI + 0.34 + k, len: 43, fill: c.wing, shade: dark(c.wing, 0.2), edge: light(c.wing, 0.3) }))
  // eagle's forelegs reach out under the chest
  const talon = path(taper([[84, 78], [74, 72], [70, 62], [70, 52]], 11, 6), '#d8a63a', OUT, 1) + [-0.5, 0, 0.5].map((a) => path(taper([[70, 53], [70 + a * 8, 48], [70 + a * 13, 44], [70 + a * 15, 39]], 4, 1), '#1c1712', OUT, 0.5)).join('')
  return { defs: b.defs + plumeDef(c.plume), body: both(talon) + b.body + wings + eagleHead(52, c.plume, '#e0b040', 1.08), shadow: both(talon) + (b.shadow ?? b.body) + wings + eagleHead(52, c.plume, '#e0b040', 1.08) }
}

function manticore(c: Colors, ph: number): Drawn {
  const coat: Colors = { body: c.coat, back: c.mane, belly: light(c.coat, 0.3), mark: dark(c.coat, 0.4), claw: '#2a2420', eye: '#ffcf3a', nose: '#2a1e18' }
  const b = drawAnimal(coat, { kind: 'cat', mane: true }, ph)
  const fl = 3 * wave(ph, 0.1)
  const wing = batWing({ shoulder: [88, 88], wrist: [48, 60 + fl], tips: [[8, 66 + fl], [10, 96 + fl], [28, 116 + fl], [54, 124 + fl]], root: [86, 112], membrane: c.wing, bone: dark(c.coat, 0.2), claw: '#e8dcc0', id: 'mw' })
  // the spiked club of a tail
  const tx = 100 + 7 * wave(ph, 0.15)
  let tail = path(taper([[100, 150], [98, 164], [92, 172], [tx - 8, 182]], 8, 7), dark(c.coat, 0.1), OUT, 1)
  for (let i = 0; i < 11; i++) { const a = 0.2 + (i / 10) * (Math.PI * 1.6) - 0.7; tail += path(taper([[tx - 8, 183], [tx - 8 + Math.cos(a) * 6, 183 + Math.sin(a) * 6], [tx - 8 + Math.cos(a) * 11, 183 + Math.sin(a) * 11], [tx - 8 + Math.cos(a) * 17, 183 + Math.sin(a) * 15]], 3.6, 0.6), '#e8dcc0', OUT, 0.7) }
  tail += `<circle cx="${f(tx - 8)}" cy="183" r="7" fill="${dark(c.coat, 0.25)}" stroke="${OUT}" stroke-width="1"/>`
  return { defs: b.defs + wingGrad('mw', c.wing), body: both(wing) + b.body + tail, shadow: tail + both(wing) + (b.shadow ?? b.body) }
}

/** A lion with a goat's head on one shoulder and a dragon's on the other, bat wings, a snake for a tail. */
function chimera(c: Colors, ph: number): Drawn {
  const coat: Colors = { body: c.coat, back: c.mane, belly: light(c.coat, 0.3), mark: dark(c.coat, 0.4), claw: '#2a2420', eye: c.eye, nose: '#2a1e18' }
  const b = drawAnimal(coat, { kind: 'cat', mane: true }, ph)
  const fl = 3 * wave(ph, 0.1)
  const wing = batWing({ shoulder: [86, 100], wrist: [46, 82 + fl], tips: [[8, 92 + fl], [14, 120 + fl], [34, 138 + fl], [60, 140 + fl]], root: [86, 124], membrane: c.wing, bone: dark(c.wing, 0.3), claw: '#e8dcc0', id: 'mw' })
  const neck = (col: string): string => path(tube(S([[82, 92, 9], [72, 80, 9.5], [64, 68, 9], [61, 58, 6]]), { jag: 1.2, seed: 4 }), col, OUT, 1.2)
  const nod = 2 * wave(ph, 0.3)
  const goat =
    neck(c.plume) +
    path(taper([[56, 58], [46, 62], [40, 72], [44, 82]], 6, 1.6), '#4a4038', OUT, 0.9) +
    path(taper([[66, 56], [74, 58], [80, 66], [76, 74]], 6, 1.6), '#4a4038', OUT, 0.9) +
    path(tube(S([[57 + nod * 0.3, 34, 3.4], [58, 42, 5], [60, 50, 7.6], [62, 58, 7.5], [64, 65, 5]])), 'url(#cg)', OUT, 1.2) +
    path('M53 53 L43 54 L52 58 Z M68 51 L77 49 L69 56 Z', dark(c.plume, 0.15), OUT, 0.9) +
    eye(54.6, 49, 1.7, 1.9, '#ffd23a') + eye(64.6, 47.4, 1.7, 1.9, '#ffd23a') +
    `<ellipse cx="${f(57 + nod * 0.3)}" cy="33.6" rx="2.4" ry="1.5" fill="#2a1e18"/>`
  const dragon =
    mirror(neck(c.scale)) +
    path(taper([[132, 54], [127, 62], [126, 70], [130, 78]], 4.6, 1), '#e8dcc0', OUT, 0.9) +
    path(taper([[144, 54], [150, 61], [152, 69], [150, 77]], 4.6, 1), '#e8dcc0', OUT, 0.9) +
    path(tube(S([[142 - nod * 0.3, 30, 4.4], [141.6, 36, 6], [140.6, 43, 6.4], [139, 50, 9.4], [137, 58, 8.4], [135, 64, 5]])), 'url(#cr)', OUT, 1.2) +
    line('M141 36 L138 58', dark(c.scale, 0.45), 1.6, 'opacity="0.6"') +
    eye(133.6, 47.6, 1.8, 2, '#ffcf3a') + eye(144.8, 48.6, 1.8, 2, '#ffcf3a') +
    [139.8, 144].map((x) => `<circle cx="${f(x - nod * 0.3)}" cy="31" r="0.9" fill="#120a08"/>`).join('')
  const sw = 6 * wave(ph, 0.2)
  const tail = path(taper([[100, 146], [98 + sw, 160], [110 + sw, 170], [104 + sw, 184]], 8, 6), c.scale, OUT, 1) + `<ellipse cx="${f(103 + sw)}" cy="186" rx="5" ry="6.4" fill="${light(c.scale, 0.1)}" stroke="${OUT}" stroke-width="1"/><circle cx="${f(100.6 + sw)}" cy="188" r="1" fill="#ffd23a"/><circle cx="${f(105.4 + sw)}" cy="188" r="1" fill="#ffd23a"/>`
  return { defs: b.defs + wingGrad('mw', c.wing) + radial('cg', c.plume, { lift: 0.35 }) + radial('cr', c.scale, { lift: 0.35 }), body: tail + both(wing) + goat + dragon + b.body, shadow: tail + both(wing) + goat + dragon + (b.shadow ?? b.body) }
}

/** A stag with a great bird's wings. */
function peryton(c: Colors, ph: number): Drawn {
  const coat: Colors = { body: c.coat, back: dark(c.coat, 0.35), belly: light(c.coat, 0.3), mark: dark(c.coat, 0.4), claw: '#d8cdb0', eye: c.eye, nose: '#1a1210' }
  const b = drawAnimal(coat, { kind: 'horse', horns: 'antlers' }, ph)
  const wings = both(featherWing({ sh: [90, 84], ang: Math.PI + 0.3 + 0.07 * wave(ph, 0.1), len: 46, fill: c.wing, shade: dark(c.wing, 0.22), edge: c.plume }))
  return { defs: b.defs, body: b.body + wings, shadow: (b.shadow ?? b.body) + wings }
}

/** A rooster's head and legs on a dragonish body, bat wings and a lizard's tail. */
function cockatrice(c: Colors, ph: number): Drawn {
  const sw = 7 * wave(ph, 0.15)
  const fl = 3 * wave(ph)
  const wing = batWing({ shoulder: [86, 88], wrist: [50, 66 + fl], tips: [[12, 76 + fl], [14, 104 + fl], [34, 122 + fl], [58, 126 + fl]], root: [84, 116], membrane: c.wing, bone: dark(c.wing, 0.25), claw: '#e8dcc0', id: 'mw' })
  const leg = path(taper([[88, 118], [72, 122], [68, 112], [68, 104]], 13, 5), '#d8a63a', OUT, 1) + [-0.6, 0, 0.6].map((a) => path(taper([[68, 105], [68 + a * 8, 99], [68 + a * 12, 95], [68 + a * 14, 90]], 4, 1), '#d8a63a', OUT, 0.7)).join('')
  const tailSt = mid([[126, 14], [142, 9, 0.2], [158, 6, 0.7], [174, 4, 1.2], [190, 1.4, 1.6]], sw)
  const tail = path(tube(tailSt), c.scale, OUT, 1.3) + line(`M100 132 Q${f(100 + sw * 0.7)} 158 ${f(100 + sw * 1.5)} 186`, dark(c.scale, 0.45), 1.6, 'stroke-dasharray="2.4 2.2"')
  const bodySt = S([[100, 62, 10], [100, 72, 18], [100, 86, 26], [100, 102, 29], [100, 118, 25], [100, 132, 14], [100, 140, 6]])
  const body = path(tube(bodySt, { jag: 2.6, seed: 5, from: 0, to: 0.85 }), 'url(#lb)', OUT, 1.5) + furStrokes(furPoints(bodySt, 60, 5, { fan: 0.8 }), 8, dark(c.coat, 0.4), 1.3, 0.6) + blot('lb', 'l', 88, 90, 14, 20)
  const ruff = path(tube(S([[100, 46, 9], [100, 54, 14], [100, 64, 18], [100, 74, 12]]), { jag: 2.8, seed: 8, from: 0.2, to: 1 }), c.plume, OUT, 1.2) + furStrokes(furPoints(S([[100, 50, 10], [100, 66, 15]]), 22, 3, { fan: 1.1 }), 7, dark(c.plume, 0.35), 1, 0.6)
  const head =
    `<ellipse cx="100" cy="44" rx="11" ry="12" fill="url(#gh)" stroke="${OUT}" stroke-width="1.3"/>` +
    path('M94 35 Q95 24 100 17 Q105 24 106 35 Q100 39 94 35 Z', '#e0b040', OUT, 1.1) + line('M100 35 L100 22', '#8a6420', 1) +
    both(path('M92 36 Q86 38 88 46 Q93 44 94 39 Z', '#c8281e', OUT, 0.8)) +
    // the comb, seen from above: a red ridge down the middle
    path('M97.6 34 L96 40 L98 41 L95.4 46 L98 47 L96 53 L100 57 L104 53 L102 47 L104.6 46 L102 41 L104 40 L102.4 34 Z', '#d8301e', OUT, 0.9) +
    both(eye(91.6, 41.5, 2.2, 2.6, c.eye, false))
  return { defs: wingGrad('mw', c.wing) + vol('lb', c.coat, 72, 128) + soft('lb') + plumeDef(c.plume), body: tail + both(leg) + both(wing) + body + ruff + head, shadow: tail + both(leg) + both(wing) + body + ruff + head }
}

/** A heavy eight-legged lizard with a spined crest and burning eyes. */
function basilisk(c: Colors, ph: number): Drawn {
  const sw = 9 * wave(ph, 0.2)
  const st = mid([[52, 15], [62, 23], [76, 30], [94, 32], [112, 31], [128, 26], [142, 17, 0.2], [156, 12, 0.7], [172, 7.4, 1.25], [186, 3.6, 1.6], [194, 1.2, 1.8]], sw)
  const legs = manyLegs(st, [0.11, 0.25, 0.4, 0.55], { fill: 'url(#lbr)', skin: c.coat, claw: '#e8dcc0', nail: 7 }, ph, { w: 13.5, out: 11, reach: 13 })
  // a pebbled hide with a darker saddle and pale bars down the flanks
  const bars = [0.12, 0.21, 0.3, 0.39, 0.48, 0.57, 0.67, 0.77].map((u, i) => [-1, 1].map((v) => path(taper([at(st, u, v * 0.95), at(st, u + 0.01, v * 0.7), at(st, u + 0.03, v * 0.5), at(st, u + 0.045, v * 0.32)], 7 - i * 0.6, 1.4), c.scale, 'none', 0, 'opacity="0.6"')).join('')).join('')
  const hide = path(tube(st), 'url(#lb)', OUT, 1.8) + bars + scaleRows(st, c.coat, { rows: 26, n: 8, from: 0.04, to: 0.94, w: 1.2 }) + blot('lb', 'l', 86, 82, 14, 22) + blot('lb', 'd', 120, 112, 14, 30)
  // the crest: a row of tall spines leaning back, webbed at the shoulders
  const crest = backPlates(st, c.mane, { from: 0.03, to: 0.94, n: 15, size: 1.75, wide: 0.46 })
  const hs = S([[100, 14, 6], [100, 18, 10.4], [100, 26, 11.6], [100, 35, 15], [100, 44, 21], [100, 53, 21], [100, 61, 13], [100, 66, 5]])
  const frill = both(path('M84 46 Q72 38 68 30 Q70 42 74 46 L62 46 Q68 53 75 55 L66 62 Q76 64 86 58 Z', c.mane, OUT, 1.2) + line('M84 49 L71 35 M84 52 L66 48 M85 55 L71 61', light(c.mane, 0.35), 1.2, 'opacity="0.7"'))
  const horn = path('M96 26 Q97 17 100 9 Q103 17 104 26 Q100 29 96 26 Z', '#e8dcc0', OUT, 1.1)
  const head =
    frill + both([0, 1, 2, 3].map((i) => path(`M${f(89.6 - i * 0.6)} ${17 + i * 5} l-4 1.6 l3.8 2.8 Z`, '#f4ecd4', OUT, 0.6)).join('')) + path(tube(hs), 'url(#lbr)', OUT, 1.7) + scaleRows(hs, c.coat, { rows: 5, n: 5, from: 0.55, to: 0.95, w: 1.1 }) +
    both(`<circle cx="88" cy="38" r="9" fill="url(#lbg)"/>` + eye(88.6, 38, 4.2, 4.4, c.eye) + line('M81 35 Q88 29 96 35', OUT, 4.4) + line('M81 35 Q88 29 96 35', light(c.coat, 0.16), 2.6) + `<ellipse cx="96" cy="18" rx="1.3" ry="2" fill="#120d08"/>`) + horn + line('M100 30 V56', dark(c.coat, 0.45), 1.6, 'opacity="0.5"')
  return { defs: vol('lb', c.coat, 68, 132) + radial('lbr', c.coat, { lift: 0.3, drop: 0.45 }) + glow('lbg', c.eye) + soft('lb') + plumeDef(light(c.coat, 0.08)), body: legs + hide + crest + head, shadow: legs + path(tube(st), OUT) + head }
}
export const LEGEND_KINDS = ['griffon', 'hippogriff', 'manticore', 'chimera', 'peryton', 'cockatrice', 'basilisk'] as const
export type LegendKind = (typeof LEGEND_KINDS)[number]
export const LEGEND_SLOTS = { coat: 'Coat or hide', plume: 'Head and ruff feathers (the goat’s coat on a chimera)', wing: 'Wings', mane: 'Mane or back spines', scale: 'Scales (tail, a chimera’s dragon head)', eye: 'Eyes' }
export const LEGEND_PRESETS: Record<string, Colors> = {
  griffon: { coat: '#c08a44', plume: '#efe6d2', wing: '#a9743a', mane: '#6a3a1a', scale: '#4a6a3a', eye: '#ffc83a' },
  snowy: { coat: '#c8c4bc', plume: '#fbfaf4', wing: '#e4e0d6', mane: '#8a867e', scale: '#7a8a9a', eye: '#5ab8ff' },
  hippogriff: { coat: '#8a8078', plume: '#d8c8ac', wing: '#b8a68c', mane: '#4a4038', scale: '#4a6a3a', eye: '#ffc83a' },
  manticore: { coat: '#b8763a', plume: '#e0c090', wing: '#7a2a22', mane: '#6a2a16', scale: '#4a6a3a', eye: '#ffcf3a' },
  chimera: { coat: '#c08a44', plume: '#d8d0c0', wing: '#8a2a20', mane: '#5a2a14', scale: '#a83224', eye: '#ffcf3a' },
  peryton: { coat: '#4e5a48', plume: '#9ab08a', wing: '#3e6a52', mane: '#2a2e26', scale: '#4a6a3a', eye: '#ff5a3a' },
  cockatrice: { coat: '#a86a34', plume: '#e8c060', wing: '#5a7a3a', mane: '#c8281e', scale: '#4e7a3e', eye: '#ffd23a' },
  basilisk: { coat: '#5a6e4e', plume: '#8a9a6a', wing: '#4a5a3a', mane: '#8a5a2a', scale: '#a8a05a', eye: '#7affa0' },
  ash: { coat: '#4a4644', plume: '#8a8480', wing: '#2e2a2a', mane: '#1e1a1a', scale: '#6a5a5a', eye: '#ff6a2a' }
}
/** Each kind has a preset of its own name. */
export const legendPreset = (o: Opts): string => String(o.kind)

export function drawLegend(c: Colors, o: Opts, phase: number): Drawn {
  if (o.kind === 'manticore') return manticore(c, phase)
  if (o.kind === 'chimera') return chimera(c, phase)
  if (o.kind === 'peryton') return peryton(c, phase)
  if (o.kind === 'cockatrice') return cockatrice(c, phase)
  if (o.kind === 'basilisk') return basilisk(c, phase)
  return griffon(c, { body: o.kind === 'hippogriff' ? 'horse' : 'lion' }, phase)
}
