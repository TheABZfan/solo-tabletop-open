/**
 * Giants, ogres, ettins, trolls and yetis on their feet, seen from straight above like the people are: head and
 * shoulders on top, the rest of the body hidden under them, arms and weapon ahead, only a nose, a brow and a beard to
 * show which way they look. On the ground they are drawn at full length instead (bigFolk.ts).
 */

import { OUT, both, cubic, dark, emberEye, eye, f, light, line, path, radial, shaggy, taper, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { furPoints, furStrokes, rng, smooth, tube } from './furKit'
import { closedFist } from './upright'
import { held, hornPair, st3, talons } from './rig'
import { blot, soft } from './volume'

/** A closed outline from its left half, front to back. */
const whole = (half: Pt[]): string => smooth([...half, ...half.slice().reverse().map(([x, y]): Pt => [200 - x, y])])

/** Lit from the upper left and falling away at the edges, so it reads as a back seen from above. */
const dome = (id: string, c: string, cy: number, r: number): string =>
  `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="100" cy="${cy}" r="${r}" fx="88" fy="${cy - 10}"><stop offset="0" stop-color="${light(c, 0.24)}"/><stop offset="0.5" stop-color="${c}"/><stop offset="0.82" stop-color="${dark(c, 0.28)}"/><stop offset="1" stop-color="${dark(c, 0.52)}"/></radialGradient>`

/** The dark a head (or a hump) throws on the shoulders below it. */
const under = (x: number, y: number, rx: number, ry: number): string => `<ellipse cx="${f(x + 2)}" cy="${f(y + 5)}" rx="${f(rx)}" ry="${f(ry)}" fill="#0b0806" opacity="0.34"/>`

interface Arm {
  /** Arms with their fists or claws, left and right. */
  svg: string
  hands: [Pt, Pt]
  /** A band round both forearms. */
  bands: (t0: number, t1: number, fill: string) => string
  /** The right hand closed round a handle that runs through it, `lean` degrees off straight ahead, `drop` nearer the body. Drawn over the weapon. */
  grip: (lean: number, drop?: number) => string
  /** The right hand's fingers spread over the near edge of something big. */
  clutch: string
}

/** Arms reaching ahead from the shoulders, bent at the elbow; they swing a little in turn. A left hand at `rest` hangs nearer the body. */
function armsOf(fill: string, skin: string, ph: number, a: { from: Pt; out: number; hand: Pt; rest?: Pt; w: [number, number]; claw?: string; nails?: number; fur?: string }): Arm {
  const curve = (sw: number, h: Pt = a.hand): [Pt, Pt, Pt, Pt] => [a.from, [a.out - 4, a.from[1] - 2], [a.out - 5, h[1] + 24], [h[0], h[1] + sw]]
  const L = a.rest ?? a.hand
  const sw = 3 * wave(ph)
  const knuckles = (x: number, y: number, k: number): string => line(`M${f(x - k * 0.45)} ${f(y - k * 0.66)} l0.8 ${f(k * 0.5)} M${f(x)} ${f(y - k * 0.8)} v${f(k * 0.5)} M${f(x + k * 0.45)} ${f(y - k * 0.66)} l-0.8 ${f(k * 0.5)}`, dark(skin, 0.5), 1.5)
  const k = a.w[1] * 0.7
  const hand = (x: number, y: number): string => (a.claw ? talons(x, y - 4, a.nails ?? 16, a.claw, -1, 4, a.w[1] * 0.34) : '') + `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(k)}" ry="${f(k * 0.88)}" fill="${fill}" stroke="${OUT}" stroke-width="1.4"/>` + knuckles(x, y, k)
  const one = (s: number, h: Pt): string => {
    const c = curve(s, h)
    const furred = a.fur ? furStrokes(furPoints(st3([0.15, 0.4, 0.65, 0.9].map((t) => { const p = cubic(c, t); return [p[0], p[1], (a.w[0] + (a.w[1] - a.w[0]) * t) * 0.36] })), 22, 3), 7, a.fur, 1.1, 0.65) : ''
    const mid = [0.35, 0.6, 0.85].map((t) => cubic(c, t))
    return path(taper(c, a.w[0], a.w[1]), fill, OUT, 1.6) + (furred || line(`M${f(mid[0][0] - 3)} ${f(mid[0][1])} Q${f(mid[1][0] - 3)} ${f(mid[1][1])} ${f(mid[2][0] - 2)} ${f(mid[2][1])}`, light(skin, 0.5), 2.2, 'opacity="0.4"')) + hand(h[0], h[1] + s)
  }
  const mir = (g: string): string => `<g transform="translate(200 0) scale(-1 1)">${g}</g>`
  const R: Pt = [200 - a.hand[0], a.hand[1] - sw]
  const band = (s: number, h: Pt, t0: number, t1: number, col: string): string => {
    const c = curve(s, h)
    const edge = (t: number, side: number): Pt => { const [p, q] = [cubic(c, t - 0.02), cubic(c, t + 0.02)]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; const h = (a.w[0] + (a.w[1] - a.w[0]) * t) / 2 + 1; const m = cubic(c, t); return [m[0] - ((q[1] - p[1]) / l) * h * side, m[1] + ((q[0] - p[0]) / l) * h * side] }
    const ts = [0, 0.33, 0.67, 1].map((x) => t0 + (t1 - t0) * x)
    return path(`M${[...ts.map((t) => edge(t, 1)), ...ts.slice().reverse().map((t) => edge(t, -1))].map((p) => `${f(p[0])} ${f(p[1])}`).join(' L')} Z`, col, OUT, 1.2)
  }
  return {
    svg: one(sw, L) + mir(one(-sw, a.hand)),
    hands: [[L[0], L[1] + sw], R],
    bands: (t0, t1, col) => band(sw, L, t0, t1, col) + mir(band(-sw, a.hand, t0, t1, col)),
    grip: (lean, drop = 0) => `<g transform="translate(${f(R[0])} ${f(R[1] + drop)}) rotate(${f(lean)})">${closedFist(fill, k)}</g>`,
    clutch: `<g transform="translate(${f(R[0])} ${f(R[1])})">${[-0.75, -0.25, 0.25, 0.75].map((i) => path(taper([[i * k * 0.9, 0], [i * k * 1.1, -k * 0.5], [i * k * 1.25, -k], [i * k * 1.2, -k * (1.72 - Math.abs(i) * 0.4)]], k * 0.52, k * 0.4), fill, OUT, 1.1)).join('')}<ellipse cx="0" cy="${f(k * 0.12)}" rx="${f(k)}" ry="${f(k * 0.72)}" fill="${fill}" stroke="${OUT}" stroke-width="1.4"/></g>`
  }
}

/** A giant's head from above, about 0,0: crown, ears, brow and nose, with its hair, beard, horns, helm or flames. */
function giantHead(c: Colors, o: Opts, ph: number, metal: string, me: { beard: boolean; bald?: boolean; hair?: string }): string {
  const kind = String(o.preset)
  const bones = kind === 'bone'
  const oni = /oni$/.test(kind)
  const hair = me.hair ?? c.hair
  const n = 1.2 * wave(ph, 0.3)
  const skin = 'url(#giS)'
  const deep = dark(c.skin, 0.5)
  let g = ''
  if (me.beard) {
    // it juts out ahead of the chin, over the chest
    g += [-3, 3, -2, 2, -1, 1, 0].map((k) => path(taper([[k * 4.6, -10], [k * 5.6 + n, -24], [k * 4.6 - n, -33], [k * 2.8 + n, -42 + Math.abs(k) * 3.6]], 11, 2), k % 2 ? hair : light(hair, 0.16), OUT, 1)).join('')
  }
  const pair = (s: string): string => s + `<g transform="scale(-1 1)">${s}</g>`
  if (!bones) g += pair(path('M-18 -5 Q-27 -8 -26 1 Q-25 7 -18 6 Z', skin, OUT, 1.2))
  if (oni) g += pair(path(taper([[-7, -18], [-9, -23], [-8, -28], [-5, -31]], 4.4, 1), '#f0e8d4', OUT, 0.8))
  // nose and brow: all that shows of the face from up here
  if (bones) g += path('M-11 -18 Q0 -29 11 -18 L9 -10 L-9 -10 Z', c.skin, OUT, 1.2) + line('M-5 -23 v4 M0 -25 v5 M5 -23 v4', '#14100c', 1.2)
  else g += path('M-4.8 -19 Q-5.4 -30 0 -31 Q5.4 -30 4.8 -19 Z', light(c.skin, 0.12), OUT, 1.2)
  g += path(whole([[95, 78], [85, 81], [79.6, 92], [80, 105], [87, 117], [96, 121]]), skin, OUT, 1.6, 'transform="translate(-100 -100)"')
  if (o.eye) g += `<g transform="translate(-100 -100)">${eye(100, 78.4, 8.4, 5.4, '#e8c040', false)}</g>` + path('M-14 -14 Q0 -23 14 -14 Q0 -9 -14 -14 Z', dark(c.skin, 0.12), OUT, 1.1)
  else if (bones) g += pair(`<ellipse cx="-8.6" cy="-18.6" rx="4.6" ry="2" fill="#14100c"/>` + emberEye(-8.6, -19.4, 1.2, '#7aff9a')) + line('M0 -14 L-1 -4 L1 6 L0 17 M-16 -2 Q-8 1 -1 -2 M5 2 L11 6 L10 11', deep, 1.3)
  else g += pair(path('M-1.6 -20 Q-10 -26 -17.6 -14.6 Q-10 -18.6 -1.6 -16.4 Z', me.bald || kind === 'stone' ? dark(c.skin, 0.22) : hair, OUT, 1))
  if (bones) return g
  if (o.helm) {
    return (
      g +
      `<g transform="translate(-100 -100)">${hornPair([[82, 100], [58, 104], [50, 86], [62, 68]], 12, '#e8dcc0')}</g>` +
      path(whole([[96, 80], [86, 83], [78, 94], [78.6, 107], [86, 119], [96, 123]]), 'url(#giM)', OUT, 1.6, 'transform="translate(-100 -100)"') +
      path('M-3.4 -23 L3.4 -23 L4 22 L-4 22 Z', light(metal, 0.25), OUT, 1) +
      line('M-20 2 Q0 9 20 2', dark(metal, 0.5), 1.6) +
      pair([[-14, -9], [-15, 12]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7" fill="${light(metal, 0.45)}" stroke="${OUT}" stroke-width="0.6"/>`).join(''))
    )
  }
  if (o.flame) {
    // tongues of fire out from the crown all round, longest behind, a shorter ring on top of them
    const ring = (count: number, from: number, long: (y: number) => number, w: number, turn: number): void => {
      for (let i = 0; i < count; i++) {
        const a = -Math.PI / 2 + ((i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI * 2) / count + turn
        const [x, y] = [Math.cos(a), Math.sin(a)]
        const L = long(y) + 2 * wave(ph * 2, i * 0.21)
        const q = 2.4 * wave(ph * 2, i * 0.37)
        g += path(taper([[x * from, 1 + y * from], [x * L * 0.5 - y * 2.4, 1 + y * L * 0.5 + x * 2.4], [x * L * 0.78 - y * 1.6, 1 + y * L * 0.78 + x * 1.6], [x * L + y * 2 + q * 0.5, 1 + y * L - x * 2]], w, 1), i % 2 ? hair : light(hair, 0.35), dark(hair, 0.6), 1)
      }
    }
    g += path('M-19 2 Q-19 -18 0 -19 Q19 -18 19 2 Q17 20 0 21 Q-17 20 -19 2 Z', dark(hair, 0.2), OUT, 1)
    ring(17, 8, (y) => (y < -0.2 ? 21 : 24 + 13 * Math.max(0, y)), 10, 0)
    ring(9, 1, (y) => 13 + 5 * Math.max(0, y), 7.4, 0.2)
    return g
  }
  if (kind === 'stone' || me.bald) return g + `<ellipse cx="-6" cy="-5" rx="8" ry="6" fill="${light(c.skin, 0.5)}" opacity="0.45"/>` + (kind === 'stone' ? line('M-18 -3 L-9 0 L-5 9 L-8 17 M-9 0 L-3 -6 M17 6 L9 5 L5 13 M9 5 L7 -4', deep, 1.4) : line('M7 -8 L12 3 M6.4 -3 l5 -2 M8.4 2 l5 -2.4', deep, 1.2))
  // hair seen from above: strands fanning out from the crown, ragged at the edges
  const pts: Pt[] = []
  for (let i = 0; i < 34; i++) { const a = (i / 34) * Math.PI * 2; const r = i % 2 ? 1 : 0.91; pts.push([Math.cos(a) * 21.4 * r, 1.5 + Math.sin(a) * (Math.sin(a) < 0 ? (o.eye ? 16 : 21) : 21.5) * r]) }
  g += path(`M${pts.map((p) => `${f(p[0])} ${f(p[1])}`).join(' L')} Z`, 'url(#giH)', OUT, 1.4)
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2 + 0.1; const [x, y] = [Math.cos(a), Math.sin(a)]; const L = 17.4; g += line(`M${f(x * 3)} ${f(3 + y * 3)} Q${f(Math.cos(a + 0.3) * L * 0.6)} ${f(3 + Math.sin(a + 0.3) * L * 0.6)} ${f(x * L)} ${f(2 + y * (y < 0 && o.eye ? 14 : L))}`, i % 2 ? dark(hair, 0.4) : light(hair, 0.32), 1.3, 'opacity="0.7"') }
  if (oni) g += `<g transform="translate(-100 -100)">${hornPair([[90, 92], [80, 86], [78, 72], [86, 58]], 9, '#e8dcc0')}</g>`
  return g
}

/** A giant on its feet, in hides, scale or plate, weapon ahead. An ettin has two heads, a cyclops one eye. */
export function drawGiantUp(c: Colors, o: Opts, ph: number): Drawn {
  const w = String(o.weapon ?? 'club')
  const bones = o.preset === 'bone'
  const metal = w === 'club' || w === 'boulder' ? '#8a8478' : c.weapon
  const plated = o.armour === true
  const two = o.heads === 'two'
  const cloth = c.clothes
  const arm = armsOf('url(#giR)', c.skin, ph, { from: [52, 104], out: 24, hand: [46, 64], rest: [40, 76], w: [29, 19] })
  const breath = 1 + 0.014 * wave(ph, 0.3)

  // what shows below the shoulders: a belly ahead, the hem of the coat behind
  const belly = path(whole([[92, 73], [74, 76], [64, 88], [66, 104]]), 'url(#giB)', OUT, 1.4) + path('M66 86 Q100 70 134 86 L134 92 Q100 77 66 92 Z', dark(cloth, 0.62), OUT, 1)
  const hem: Pt[] = []
  for (let i = 0; i <= 16; i++) { const t = i / 16; hem.push([58 + 84 * t, 124 + 21 * Math.pow(Math.sin(t * Math.PI), 0.6) + (plated ? 0 : i % 2 ? 3.4 : -1.4)]) }
  const skirt = path(`M58 112 L${hem.map((p) => `${f(p[0])} ${f(p[1])}`).join(' L')} L142 112 Z`, dark(cloth, 0.38), OUT, 1.5)

  const v = 2.4 * wave(ph, 0.2)
  const cape = o.cloak
    ? path(`M46 100 Q38 128 ${f(48 + v)} 152 Q61 166 74 160 Q87 172 ${f(100 + v)} 164 Q113 172 126 160 Q139 166 ${f(152 + v)} 152 Q162 128 154 100 Z`, 'url(#giK)', OUT, 1.7) +
      line(`M66 126 Q62 142 ${f(66 + v)} 154 M100 130 L${f(100 + v)} 157 M134 126 Q138 142 ${f(134 + v)} 154`, dark(cloth, 0.5), 2, 'opacity="0.6"') +
      line(`M82 130 Q80 146 ${f(82 + v)} 158 M117 130 Q119 146 ${f(118 + v)} 158`, light(cloth, 0.5), 1.5, 'opacity="0.5"')
    : ''

  // the back and shoulders, over all of that
  const backPts: Pt[] = [[92, 83], [70, 83], [51, 90], [45, 104], [51, 119], [70, 130], [90, 135]]
  let back = path(whole(backPts), 'url(#giC)', OUT, 1.8) + blot('gi', 'l', 76, 100, 24, 13) + blot('gi', 'd', 130, 116, 30, 18, 0.6)
  const rd = rng(7)
  if (plated) {
    // plates lapping down the back
    for (let i = 2; i >= 0; i--) { const y = 112 + i * 7.6; const k = 46 - i * 8; back += path(`M${100 - k} ${y - 6} Q100 ${y + 6} ${100 + k} ${y - 6} L${100 + k - 3} ${y + 2} Q100 ${y + 15} ${100 - k + 3} ${y + 2} Z`, i % 2 ? 'url(#giM)' : 'url(#giC)', OUT, 1.2) + both(`<circle cx="${f(100 - k * 0.8)}" cy="${f(y - 0.4)}" r="1.7" fill="${light(metal, 0.4)}" stroke="${OUT}" stroke-width="0.6"/>`) }
  } else {
    back += both(line('M88 112 Q72 110 64 122 M80 88 Q66 92 60 102', dark(cloth, 0.5), 1.7, 'opacity="0.6"')) + line('M100 118 L100 133', dark(cloth, 0.5), 1.8, 'opacity="0.7"')
    for (let i = 0; i < 18; i++) { const a = rd() * Math.PI * 2; const r = 0.5 + rd() * 0.4; const [x, y] = [100 + Math.cos(a) * 52 * r, 108 + Math.sin(a) * 23 * r]; back += line(`M${f(x)} ${f(y)} l${f((x - 100) * 0.07)} ${f((y - 100) * 0.16 + 1.6)}`, dark(cloth, 0.5), 1.3, 'opacity="0.55"') }
    // a baldric from the right shoulder round to the left hip
    if (!o.cloak) back += path('M134 88 Q112 112 70 122 L73 130 Q120 120 142 93 Z', dark(cloth, 0.5), OUT, 1.1) + line('M136 92 Q114 116 73 126', light(cloth, 0.35), 1, 'stroke-dasharray="3 2.4"')
  }
  if (o.cloak) back += path(whole([[90, 88], [66, 90], [48, 100], [49, 119], [70, 132], [90, 138]]), 'url(#giK)', OUT, 1.5) + both(line('M82 116 Q72 122 66 130 M66 104 Q58 110 55 118', dark(cloth, 0.5), 1.8, 'opacity="0.6"'))

  // shoulders: layered plates, a wrap of fur, or bare muscle
  const pads = plated
    ? both([2, 1, 0].map((i) => path(`M${76 - i * 3} ${84 + i * 1.5} Q${54 - i * 4} ${78 + i} ${42 - i * 3.4} ${94 + i * 2} Q${40 - i * 3} ${112 + i * 2} ${56 - i * 2} ${120 + i * 2} Q${74 - i * 2} ${114 + i * 2} ${76 - i * 3} ${84 + i * 1.5} Z`, 'url(#giM)', OUT, 1.3)).join('') + line('M50 92 Q58 84 70 86', light(metal, 0.55), 1.8, 'opacity="0.8"') + `<circle cx="58" cy="112" r="2" fill="${light(metal, 0.4)}" stroke="${OUT}" stroke-width="0.6"/><circle cx="70" cy="92" r="2" fill="${light(metal, 0.4)}" stroke="${OUT}" stroke-width="0.6"/>`)
    : o.cloak || o.helm
      ? ''
      : both(`<ellipse cx="47" cy="101" rx="16" ry="17.5" fill="url(#giR)" stroke="${OUT}" stroke-width="1.5"/>` + line('M38 108 Q45 115 54 112', dark(c.skin, 0.5), 1.5, 'opacity="0.6"') + path('M60 84 Q52 100 58 119 L66 121 Q61 101 68 83 Z', dark(cloth, 0.5), OUT, 1.1))
  const furCol = light(c.hair, 0.12)
  const ruffSt = st3([[42, 108, 9], [56, 97, 14], [78, 94, 16], [100, 97, 18], [122, 94, 16], [144, 97, 14], [158, 108, 9]])
  const ruff = !plated && (o.cloak || o.helm) ? path(tube(ruffSt, { jag: 3.6, seed: 5, per: 6 }), furCol, OUT, 1.4) + furStrokes(furPoints(ruffSt, 56, 4), 8, dark(furCol, 0.45), 1.2, 0.6) : ''

  // heads, standing clear of the shoulders
  const beard = o.beard !== false && !bones
  const heads = two
    ? under(77, 101, 20, 20) + under(123, 101, 20, 20) +
      `<g transform="translate(123 97) rotate(${f(13 + 2 * wave(ph, 0.5))}) scale(0.84)">${giantHead(c, o, ph + 0.4, metal, { beard: false, bald: true })}</g>` +
      `<g transform="translate(77 97) rotate(${f(-11 + 2 * wave(ph))}) scale(0.88)">${giantHead(c, o, ph, metal, { beard })}</g>`
    : under(100, 102, 23, 24) + `<g transform="translate(100 98) rotate(${f(1.6 * wave(ph, 0.1))}) scale(1.06)">${giantHead(c, o, ph, metal, { beard })}</g>`

  // what it carries, gripped ahead
  const [hx, hy] = arm.hands[1]
  let carried = ''
  if (w === 'boulder') carried = path(shaggy(hx - 3, hy - 25, 26, 24, 6, 0.12, 2), 'url(#giW)', OUT, 1.8) + line(`M${f(hx)} ${f(hy - 28)} l10 -8 M${f(hx)} ${f(hy - 28)} l-8 10 M${f(hx)} ${f(hy - 28)} l13 7`, dark(c.weapon, 0.5), 1.6) + arm.clutch
  else if (w !== 'none') carried = held(w === 'hammer' ? 'mace' : w, [hx, w === 'sword' ? hy - 5 : hy], { metal, wood: w === 'club' ? c.weapon : '#5a3a22', trim: light(cloth, 0.3) }, 5, w === 'sword' ? 0.7 : 0.9) + arm.grip(5, w === 'sword' ? 5 : 0)

  const bracers = arm.bands(0.52, 0.8, plated ? 'url(#giM)' : dark(cloth, 0.3))
  const chest = `<g transform="translate(100 108) scale(${breath.toFixed(3)}) translate(-100 -108)">${back}${pads}${ruff}</g>`
  const body = cape + (o.cloak ? '' : skirt) + belly + arm.svg + bracers + chest + carried + heads
  return {
    defs:
      dome('giC', cloth, 104, 62) + dome('giB', dark(cloth, 0.25), 92, 46) + soft('gi') + radial('giR', c.skin, { lift: 0.32 }) + radial('giS', c.skin, { cx: '40%', cy: '36%', lift: 0.3 }) +
      `<linearGradient id="giK" x1="0" y1="0" x2="0.25" y2="1"><stop offset="0" stop-color="${light(cloth, 0.2)}"/><stop offset="1" stop-color="${dark(cloth, 0.3)}"/></linearGradient>` +
      `<radialGradient id="giM" cx="40%" cy="30%"><stop offset="0" stop-color="${light(metal, 0.5)}"/><stop offset="0.6" stop-color="${metal}"/><stop offset="1" stop-color="${dark(metal, 0.4)}"/></radialGradient>` +
      `<radialGradient id="giW" cx="38%" cy="30%"><stop offset="0" stop-color="${light(c.weapon, 0.4)}"/><stop offset="1" stop-color="${dark(c.weapon, 0.3)}"/></radialGradient>` +
      `<radialGradient id="giH" cx="42%" cy="30%"><stop offset="0" stop-color="${light(c.hair, 0.3)}"/><stop offset="1" stop-color="${dark(c.hair, 0.2)}"/></radialGradient>`,
    body
  }
}

/** A troll on its feet: a warty hump of a back, the head slung low ahead of it, long raking arms. */
export function drawTrollUp(c: Colors, o: Opts, ph: number): Drawn {
  const arm = armsOf('url(#trR)', c.skin, ph, { from: [58, 100], out: 21, hand: [38, 52], w: [23, 14], claw: c.claw, nails: 24 })
  const n = 1.4 * wave(ph, 0.3)
  const rag = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => `L${68 + i * 8} ${i % 2 ? 153 : 143}`).join(' ')
  const cloth = o.cloth === false ? '' : path(`M66 122 ${rag} L134 122 Z`, dark(c.cloth, 0.15), OUT, 1.4)
  const outline: Pt[] = [[92, 80], [72, 81], [56, 89], [51, 102], [57, 119], [72, 134], [90, 142]]
  let back = path(whole(outline), 'url(#trC)', OUT, 1.7) + blot('tr', 'l', 82, 102, 24, 16) + blot('tr', 'd', 126, 122, 22, 18) + both(line('M88 96 Q68 98 66 116 M90 128 Q78 126 74 118', dark(c.skin, 0.5), 1.8, 'opacity="0.55"'))
  const rd = rng(5)
  for (let i = 0; i < 24; i++) { const a = rd() * Math.PI * 2; const r = Math.sqrt(rd()) * 0.86; const [x, y] = [100 + Math.cos(a) * 46 * r, 112 + Math.sin(a) * 27 * r]; const q = 1.6 + rd() * 2.6; back += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(q)}" fill="${c.wart}" stroke="${dark(c.wart, 0.5)}" stroke-width="0.8"/><circle cx="${f(x - q * 0.3)}" cy="${f(y - q * 0.3)}" r="${f(q * 0.35)}" fill="${light(c.wart, 0.45)}"/>` }
  back += [0, 1, 2, 3].map((i) => path(`M95.6 ${112 + i * 7} L100 ${122 + i * 7} L104.4 ${112 + i * 7} L100 ${108 + i * 7} Z`, dark(c.skin, 0.25), OUT, 0.9)).join('')
  // the head, ahead of the hump: ears out to the sides and the great nose leading
  const ears = both(path('M84 78 Q64 66 52 72 Q66 86 85 88 Z', 'url(#trR)', OUT, 1.3) + line('M80 80 L63 75', dark(c.skin, 0.5), 1.5))
  const face = both(path('M92 62 L87 52 L96 58 Z', '#e8dcc0', OUT, 0.8)) + path(`M95 66 Q92 50 ${f(96 + n)} 40 Q101 35 ${f(105 + n)} 41 Q107 52 105 66 Z`, 'url(#trR)', OUT, 1.3) + `<circle cx="${f(98 + n)}" cy="44" r="1.5" fill="${c.wart}"/>`
  const skull = path(whole([[95, 60], [85, 64], [81, 75], [83, 88], [93, 97]]), 'url(#trR)', OUT, 1.6) + both(emberEye(89, 64, 1.7, c.eye) + path('M98 62 Q89 58.6 82.4 68 Q90 67 98 67.4 Z', dark(c.skin, 0.3), OUT, 0.9))
  let mane = ''
  if (o.hair !== false) for (let i = 0; i < 19; i++) { const a = -0.62 + (((i * 7) % 19) / 18) * (Math.PI + 1.24); const L = 17 + (i % 3) * 5; const [x, y] = [Math.cos(a), Math.sin(a)]; mane += path(taper([[100 + x * 3, 75 + y * 3], [100 + x * 13, 76 + y * 9], [100 + x * 20 + n, 78 + y * L], [100 + x * 24 + n * 1.6, 80 + y * (L + 7)]], 7.4, 1), i % 2 ? c.hair : light(c.hair, 0.18), OUT, 0.8) }
  const body = cloth + arm.svg + back + under(100, 84, 21, 20) + ears + face + skull + mane
  return { defs: dome('trC', c.skin, 108, 56) + soft('tr') + radial('trR', c.skin, { lift: 0.32 }), body }
}

/** A yeti on its feet: a mound of white fur, a dark face low at the front, claws ahead. */
export function drawYetiUp(c: Colors, o: Opts, ph: number): Drawn {
  const arm = armsOf('url(#yeR)', c.fur, ph, { from: [54, 102], out: 21, hand: [40, 58], w: [33, 23], claw: c.claw, nails: 17, fur: c.shade })
  const backSt = st3([[43, 108, 12], [56, 104, 23], [78, 106, 29], [100, 108, 33], [122, 106, 29], [144, 104, 23], [157, 108, 12]])
  const back = path(tube(backSt, { jag: 4.4, seed: 6, per: 6 }), 'url(#yeC)', OUT, 1.7) + furStrokes(furPoints(st3([[100, 78, 34], [100, 96, 50], [100, 112, 50], [100, 128, 38], [100, 138, 22]]), 110, 5, { fan: 1 }), 9, c.shade, 1.3, 0.6) + blot('ye', 'd', 130, 118, 32, 22, 0.6)
  const hst = st3([[100, 60, 11], [100, 67, 19], [100, 80, 25], [100, 94, 23], [100, 107, 10]])
  const horns = o.horns === true ? hornPair([[82, 80], [58, 82], [50, 64], [60, 46]], 12, c.horn) : ''
  const face = path('M83 70 Q84 53 100 50 Q116 53 117 70 Z', c.skin, OUT, 1.4) + both((o.tusks === true ? path(taper([[92, 56], [87, 52], [86, 46], [90, 40]], 5, 1), c.horn, OUT, 0.9) : '') + emberEye(91, 61, 2, c.eye) + `<ellipse cx="97.4" cy="53" rx="1.3" ry="1" fill="${OUT}"/>`)
  const head = horns + face + path(tube(hst, { jag: 4, seed: 4, from: 0, to: 1, per: 6 }), 'url(#yeH)', OUT, 1.6) + furStrokes(furPoints(hst, 50, 3, { fan: 1.2 }), 8, c.shade, 1.3, 0.65)
  return { defs: dome('yeC', c.fur, 104, 66) + soft('ye') + radial('yeR', c.fur, { lift: 0.32 }) + radial('yeH', light(c.fur, 0.2), { lift: 0.4 }), body: arm.svg + back + under(100, 90, 26, 24) + head }
}
