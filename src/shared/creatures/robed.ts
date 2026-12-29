/**
 * Robed, armoured and see-through figures seen from above: the tentacled psion, the lich, the death knight, angels,
 * genies and spirits, on the shared monster body (rig.ts). Original designs, neutral names.
 */

import { backOf, centred, hangs, headOn, legsOf, moved } from './upright'
import { OUT, TAU, both, dark, emberEye, eye, f, glow, light, line, mix, path, radial, shaggy, taper, taperPts, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { drawWheel, featherWing } from './celestials'
import { aura, fistOver, head3, robe, sleeves } from './fiendKin'
import { furPoints, furStrokes, tube } from './furKit'
import { armBands, gripped, held, rig, st3, talons, type RigOut } from './rig'
import { isLying } from './pose'
import { blot, soft, vol } from './volume'

const orb = (id: string, p: Pt, col: string, ph: number, r = 5): string => isLying() ? '' : `<circle cx="${f(p[0])}" cy="${f(p[1] - 15)}" r="${f(r * 3 + 2 * wave(ph))}" fill="url(#${id}G)"/><circle cx="${f(p[0])}" cy="${f(p[1] - 15)}" r="${r}" fill="${light(col, 0.6)}"/>`
/** A high collar behind the head, with a trim. */
const collar = (col: string, trim: string): string => path('M68 100 Q60 74 82 66 L100 82 L118 66 Q140 74 132 100 Q100 86 68 100 Z', dark(col, 0.2), OUT, 1.5) + line('M70 96 Q64 77 82 69 M130 96 Q136 77 118 69', trim, 2.2)
/** Long hair or a cropped head seen from above: a cap that radiates from the crown. */
const hairCap = (id: string, col: string, tail: number, sway = 0): string => {
  const st = st3(tail ? [[100, 48, 9], [100, 55, 16], [100, 68, 17], [100, 82, 14], [100 + sway * 0.5, 82 + tail * 0.5, 10], [100 + sway, 82 + tail, 2.4]] : [[100, 48, 9], [100, 55, 16], [100, 68, 17], [100, 80, 12], [100, 85, 5]])
  let s = path(tube(st, { jag: 1.8, seed: 4, from: 0.35, per: 5 }), `url(#${id}J)`, OUT, 1.4)
  for (let i = 0; i < 30; i++) {
    const a = -2.9 + i * 0.208
    const e = tail && Math.sin(a) > 0 ? tail * Math.sin(a) * 0.8 : 0
    const r0 = 3 + (i % 3) * 3
    s += line(`M${f(100 + Math.cos(a) * r0)} ${f(67 + Math.sin(a) * r0)} Q${f(100 + Math.cos(a + 0.22) * 11)} ${f(66 + Math.sin(a + 0.22) * 11)} ${f(100 + Math.cos(a + 0.1) * 14 + (e ? sway * 0.4 : 0))} ${f(66 + Math.sin(a + 0.1) * 15.4 + e)}`, i % 3 ? dark(col, 0.42) : light(col, 0.5), 0.9, 'opacity="0.5"')
  }
  return s
}
/** A skull seen from above: the dome, two burning sockets and the teeth at the front. */
export function skullTop(id: string, bone: string, fire: string, ph: number, cracks = false): string {
  const k = 1 + 0.25 * wave(ph, 0.4)
  return (
    path('M88 48 Q90 38 100 36 Q110 38 112 48 L109 56 L91 56 Z', light(bone, 0.05), OUT, 1.4) + line('M93 40.4 V45 M96.4 38.4 V44 M100 37.8 V44 M103.6 38.4 V44 M107 40.4 V45', OUT, 1.3) +
    head3([[100, 44, 11], [100, 49, 17], [100, 60, 20], [100, 73, 18.5], [100, 83, 9]], `url(#${id}B)`) +
    both(path('M97 52 Q88 45 82 53 Q83 60 90 60 Q96 59 97 52 Z', '#120c0a', OUT, 1) + emberEye(89.6, 53.4, 2.3 * k, fire)) + path('M100 44 L97.4 49.4 L102.6 49.4 Z', '#120c0a', OUT, 0.5) +
    line('M100 58 Q97 66 100 73 Q103 78 100 85 M100 68 Q90 64 82 71 M100 68 Q110 64 118 71', dark(bone, 0.45), 1.1, 'opacity="0.55"') + line('M84 60 Q86 52 92 50.6', light(bone, 0.6), 1.6, 'opacity="0.7"') + (cracks ? line('M88 74 L95 68 L92 62 M112 64 L107 70 L111 77', dark(bone, 0.6), 1.5) : '')
  )
}
const crownRing = (col: string, gem: string): string => {
  let s = ''
  for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU - Math.PI / 2; const X = (r: number, d: number): string => `${f(100 + Math.cos(a + d) * r * 0.96)} ${f(65 + Math.sin(a + d) * r)}`; s += path(`M${X(15, -0.24)} L${X(i % 2 ? 23 : 27, 0)} L${X(15, 0.24)} Z`, i % 2 ? dark(col, 0.12) : col, OUT, 0.9) }
  return s + `<ellipse cx="100" cy="65" rx="15.4" ry="16" fill="none" stroke="${OUT}" stroke-width="6"/><ellipse cx="100" cy="65" rx="15.4" ry="16" fill="none" stroke="${col}" stroke-width="3.8"/><ellipse cx="99.4" cy="64.4" rx="15.4" ry="16" fill="none" stroke="${light(col, 0.6)}" stroke-width="1"/>` + [0, 1, 2, 3].map((i) => { const a = (i / 4) * TAU - Math.PI / 2; return `<circle cx="${f(100 + Math.cos(a) * 15.4)}" cy="${f(65 + Math.sin(a) * 16)}" r="2.4" fill="${gem}" stroke="${OUT}" stroke-width="0.8"/>` }).join('')
}

// ------------------------------------------------------------------ the tentacled psion

export function drawPsion(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'mf'
  const trim = mix(c.psi, '#d8b45a', 0.55)
  const r = rig({ id, skin: c.skin, ph, w: 33, hip: 17, hand: [52, 50], arm: [16, 10], claw: dark(c.skin, 0.35), nails: 16, legs: 'none' })
  const cloth = robe(id, c.robe, trim, ph) + sleeves(id, c.robe, trim, r)
  let face = ''
  for (const i of [0, 3, 1, 2]) {
    const k = i - 1.5
    const w = 6 * wave(ph, i * 0.27)
    const e: Pt = [100 + k * 14 + w * 1.3, 8 + Math.abs(k) * 7]
    const pts: [Pt, Pt, Pt, Pt] = [[100 + k * 6, 48], [100 + k * 12 + w, 36], [100 + k * 6 - w, 22], e]
    face += path(taper(pts, 11, 2.6), `url(#${id}R)`, OUT, 1.3) + [0.2, 0.34, 0.48, 0.62, 0.76].map((t) => { const u = 1 - t; const x = u ** 3 * pts[0][0] + 3 * u * u * t * pts[1][0] + 3 * u * t * t * pts[2][0] + t ** 3 * e[0]; const y = u ** 3 * pts[0][1] + 3 * u * u * t * pts[1][1] + 3 * u * t * t * pts[2][1] + t ** 3 * e[1]; const q = 4.4 * (1 - t * 0.7); return line(`M${f(x - q)} ${f(y)} Q${f(x)} ${f(y + 2.4)} ${f(x + q)} ${f(y)}`, dark(c.skin, 0.45), 1, 'opacity="0.7"') }).join('')
  }
  const hs = st3([[100, 44, 11], [100, 51, 17], [100, 62, 20], [100, 76, 21], [100, 88, 17], [100, 97, 8]])
  const head = face + path(tube(hs), `url(#${id}R)`, OUT, 1.7) + both(line('M97 62 Q88 66 91 78 Q86 84 92 94 M95 54 Q86 56 82 66', dark(c.skin, 0.45), 1.7, 'opacity="0.6"') + path('M96 49 Q87 45 82 53 Q86 59 94 57 Z', c.eye, OUT, 1.2) + `<circle cx="89.4" cy="52" r="1.7" fill="${mix(c.psi, '#000000', 0.4)}"/>` + line('M80 51 Q88 43 97.4 48.6', dark(c.skin, 0.55), 2.4)) + line('M100 56 L100 94', dark(c.skin, 0.5), 1.8, 'opacity="0.6"') + blot(id, 'l', 90, 70, 9, 13)
  const b = r.arms + cloth + (o.collar === false ? '' : moved(collar(c.robe, trim), 12))
  const top = moved(line('M78 98 Q100 112 122 98', trim, 3) + `<circle cx="100" cy="106" r="4.6" fill="${c.psi}" stroke="${OUT}" stroke-width="1.1"/>`, 12) + headOn(head, { mid: 70, drop: 22, r: 21 })
  return centred({ defs: r.defs + vol(`${id}C`, c.robe, 60, 140) + glow(`${id}G`, c.psi), under: o.aura === false ? '' : aura(id, ph, 0.45), body: b + top, shadow: b + top })
}

// ------------------------------------------------------------------ lich

export function drawLich(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'li'
  const r = rig({ id, skin: c.bone, ph, w: 33, hip: 15, hand: [52, 50], arm: [13, 7], claw: c.bone, nails: 17, legs: 'none', muscle: 0.1 })
  const cloth = robe(id, c.robe, c.crown, ph, 34, true) + sleeves(id, c.robe, c.crown, r)
  const runes = [[0, 118], [1, 131], [2, 144], [0, 157]].map(([k, y]) => line([`M84 ${y} v9 M84 ${y + 3} l5 -3 M84 ${y + 6} l5 -3`, `M82 ${y} l5 4.5 l-5 4.5 M87 ${y} v9`, `M85 ${y} v9 M81.6 ${y + 6} l3.4 -5 l3.4 5`][k], c.magic, 1.7, 'opacity="0.8"')).join('')
  const staff = o.staff === false ? '' : (() => { const x = r.lying ? 0 : f(r.R[0]); const y = r.R[1]; const s = line(`M${x} 156 L${x} 26`, OUT, 7) + line(`M${x} 156 L${x} 26`, c.staff, 4.6) + line(`M${x - 1} 154 L${x - 1} 28`, light(c.staff, 0.45), 1.1) + path(`M${x - 3} 34 Q${x - 15} 26 ${x - 9} 10 Q${x - 8} 22 ${x} 24 Q${x + 8} 22 ${x + 9} 10 Q${x + 15} 26 ${x + 3} 34 Z`, c.bone, OUT, 1.2) + `<circle cx="${x}" cy="15" r="${f(12 + 2 * wave(ph))}" fill="url(#${id}G)"/>` + path(`M${x} 23 L${x - 6} 14 L${x} 5 L${x + 6} 14 Z`, light(c.magic, 0.3), OUT, 1.1); return r.lying ? `<g transform="translate(168 106) rotate(10) scale(0.9) translate(0 -88)">${s}</g>` : s + line(`M${x - 6} ${f(y - 3)} h12 M${x - 6} ${f(y + 1)} h12 M${x - 5.4} ${f(y + 5)} h11`, OUT, 5.4) + line(`M${x - 6} ${f(y - 3)} h12 M${x - 6} ${f(y + 1)} h12 M${x - 5.4} ${f(y + 5)} h11`, c.bone, 3) })()
  const hood = o.hood === true ? path('M74 80 Q72 48 100 40 Q128 48 126 80 Q122 104 100 108 Q78 104 74 80 Z', `url(#${id}C)`, OUT, 1.6) + line('M80 80 Q78 56 96 48 M100 46 V104', dark(c.robe, 0.5), 1.6, 'opacity="0.6"') : ''
  const skull = skullTop(id, c.bone, c.magic, ph, true)
  const over = o.hood === true ? path('M76 74 Q80 60 100 60 Q120 60 124 74 Q124 104 100 108 Q76 104 76 74 Z', `url(#${id}C)`, OUT, 1.5) + line('M84 70 Q82 90 92 102 M116 70 Q118 90 108 102 M100 62 V106', dark(c.robe, 0.5), 1.6, 'opacity="0.6"') : ''
  const bob = 3 * wave(ph, 0.3)
  const phy = o.phylactery === true ? `<g transform="translate(0 ${f(bob)})"><circle cx="160" cy="128" r="17" fill="url(#${id}G)" opacity="0.8"/>` + path('M152 120 h16 l3 16 h-22 Z', c.crown, OUT, 1.3) + path('M151 120 Q160 110 169 120 Z', light(c.crown, 0.2), OUT, 1.2) + `<circle cx="160" cy="128" r="3.6" fill="${c.magic}" stroke="${OUT}" stroke-width="1"/></g>` : ''
  const b = r.arms + cloth + moved(collar(c.robe, c.crown), 12) + staff
  return centred({ defs: r.defs + vol(`${id}C`, c.robe, 60, 140) + glow(`${id}G`, c.magic) + radial(`${id}B`, c.bone, { lift: 0.4, drop: 0.45 }), under: o.aura === false ? '' : aura(id, ph, 0.45), body: b + hangs(runes) + orb(id, r.L, c.magic, ph) + headOn(hood + skull + over + (o.crown === false ? '' : crownRing(c.crown, c.magic))) + phy, shadow: b + headOn(skull) + phy })
}

// ------------------------------------------------------------------ death knight

/** A suit of plate seen from the back: overlapping bands, a ridge, and great shoulder plates. */
function plateBack(id: string, col: string, trim: string, spiked: boolean, w = 34): string {
  let s = ''
  for (let i = 4; i >= 0; i--) { const y = 88 + i * 10; const k = w * [0.96, 1, 0.9, 0.78, 0.7][i]; s += path(`M${f(100 - k)} ${y} Q100 ${y - 9} ${f(100 + k)} ${y} L${f(100 + k * 0.94)} ${y + 11} Q100 ${y + 20} ${f(100 - k * 0.94)} ${y + 11} Z`, `url(#${id}M)`, OUT, 1.4) + line(`M${f(100 - k * 0.92)} ${y + 9} Q100 ${y + 18} ${f(100 + k * 0.92)} ${y + 9}`, trim, 1.4, 'opacity="0.85"') + line(`M${f(100 - k * 0.8)} ${y} Q${f(100 - k * 0.3)} ${y - 5} 100 ${y - 5}`, light(col, 0.55), 1.4, 'opacity="0.55"') }
  s += path('M97 84 L103 84 L102 140 L100 144 L98 140 Z', trim, OUT, 0.9)
  const pad = path('M80 80 Q62 68 50 78 Q44 90 50 104 Q66 112 82 100 Z', `url(#${id}P)`, OUT, 1.6) + path('M78 84 Q64 76 54 84 Q52 92 54 100 Q66 104 78 98 Z', mix(col, '#ffffff', 0.08), OUT, 1.1) + line('M54 82 Q64 73 78 82', light(col, 0.6), 1.7, 'opacity="0.7"') + line('M50 104 Q66 112 82 100', trim, 2.4)
  const sp = spiked ? path('M56 78 L46 60 L64 75 Z', trim, OUT, 1.1) + path('M48 88 L32 80 L49 97 Z', trim, OUT, 1.1) + path('M66 74 L62 58 L74 76 Z', trim, OUT, 1.1) : ''
  return s + both(sp + pad)
}

export function drawDeathKnight(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'dk'
  const k = String(o.weapon ?? 'greatsword')
  const v = 4 * wave(ph, 0.2)
  const r = rig({ id, skin: c.armour, ph: 0, w: 33, hip: 16, end: 140, hand: [58, 58], elbow: 14, arm: [17, 12], legs: 'none', grip: 'fist', muscle: 0 })
  let cape = ''
  if (o.cape !== false) {
    const hem = Array.from({ length: 11 }, (_, i) => `L${f(140 + v - i * 8)} ${f(i % 2 ? 166 + 3 * wave(ph, i * 0.17) : 189 - (i % 3) * 5)}`).join(' ')
    cape = path(`M66 92 Q100 80 134 92 Q140 130 ${f(146 + v)} 176 ${hem} L${f(54 + v)} 176 Q60 130 66 92 Z`, `url(#${id}C)`, OUT, 1.7) + line(`M82 112 Q76 140 ${f(76 + v)} 164 M100 116 L${f(100 + v)} 164 M118 112 Q124 140 ${f(124 + v)} 164`, dark(c.cape, 0.5), 2.2, 'opacity="0.7"') + line(`M91 114 Q88 140 ${f(88 + v)} 162`, light(c.cape, 0.4), 1.6, 'opacity="0.5"')
  }
  const legs = both(path(taper([[88, 132], [80, 142], [79, 152], [82, 162]], 19, 12), `url(#${id}P)`, OUT, 1.4) + path('M75 158 Q82 153 89 158 L88 172 Q82 177 76 172 Z', `url(#${id}P)`, OUT, 1.3) + line('M76 149 Q82 153 88 149', c.trim, 1.8))
  // held in both hands: the left reaches across to the haft
  const p: Pt = [112, 63]
  const lean = 6 + 3 * wave(ph, 0.2)
  let w = held(k === 'greatsword' ? 'sword' : k, p, { metal: c.blade, wood: dark(c.armour, 0.35), trim: c.trim }, lean, 0.8)
  if (k === 'greatsword' && !r.lying) {
    let fl = line('M0 -18 L0 -60', c.fire, 1.6, 'opacity="0.9"')
    if (o.fireBlade === true) for (let i = 0; i < 9; i++) { const s = i % 2 ? 1 : -1; const y = -14 - i * 6; const q = 3 * wave(ph * 2, i * 0.23); fl += path(taper([[s * 4, y], [s * 9 + q, y - 4], [s * 8 - q, y - 10], [s * 13 + q, y - 17]], 8, 1), i % 3 ? c.fire : light(c.fire, 0.5), 'none', 0, 'opacity="0.85"') }
    w += `<g transform="translate(${p[0]} ${p[1]}) rotate(${f(lean)}) scale(0.8)">${fl}</g>`
  }
  const armR = r.lying ? r.arms : path(taper([[126, 88], [150, 88], [144, 70], [114, 66]], 17, 11), `url(#${id}P)`, OUT, 1.5) + line('M130 92 Q148 88 140 72', light(c.armour, 0.5), 1.6, 'opacity="0.5"')
  const armL = r.lying ? '' : path(taper([[74, 88], [52, 86], [66, 72], [106, 76]], 17, 11), `url(#${id}P)`, OUT, 1.5) + line('M66 88 Q56 84 68 73', light(c.armour, 0.5), 1.6, 'opacity="0.5"')
  const hand = (x: number, y: number): string => r.lying ? '' : `<ellipse cx="${x}" cy="${y}" rx="8.4" ry="7.4" fill="url(#${id}P)" stroke="${OUT}" stroke-width="1.4"/>` + line(`M${x - 4} ${y - 5} v5 M${x} ${y - 6} v5 M${x + 4} ${y - 5} v5`, OUT, 1.2)
  const kn = 1 + 0.25 * wave(ph)
  let helm = o.horns === true ? both(path(taper([[88, 60], [70, 62], [60, 46], [72, 28]], 10, 1.4), c.trim, OUT, 1.3) + line('M76 58 l1 6 M68 52 l6 4 M66 44 l6 2', dark(c.trim, 0.5), 1.1)) : ''
  helm += head3([[100, 42, 7], [100, 48, 15], [100, 60, 19], [100, 74, 18], [100, 85, 9]], `url(#${id}P)`, 1.7) + path('M96.4 40 L100 36 L103.6 40 L104 84 L96 84 Z', c.trim, OUT, 1) + both(path('M84.6 55 Q90 48 96 48 L96 53 Q90 53 86 58 Z', '#0a0606', OUT, 0.9) + emberEye(91, 52, 1.9 * kn, c.fire) + line('M84 64 Q83 74 90 82', light(c.armour, 0.5), 1.6, 'opacity="0.6"'))
  const smoke = both([0, 1].map((i) => path(taper([[88, 52], [82 - i * 3, 56], [78 + 3 * wave(ph, i * 0.3), 64], [76 - i * 4, 74 + i * 8]], 4, 0.8), c.fire, 'none', 0, 'opacity="0.5"')).join(''))
  const back = plateBack(id, c.armour, c.trim, o.spikes !== false)
  const b = legsOf(legs) + hangs(cape)
  return centred({ defs: r.defs + vol(`${id}M`, c.armour, 64, 136) + radial(`${id}P`, c.armour, { lift: 0.36, drop: 0.45 }) + vol(`${id}C`, c.cape, 56, 146) + glow(`${id}G`, c.fire), under: o.aura === true ? aura(id, ph, 0.4) : '', body: b + armR + w + armL + hand(113, 64) + hand(110, 76) + backOf(back, 0.72) + headOn(smoke + helm), shadow: b + armR + w + armL + backOf(back, 0.72) + headOn(helm) })
}

// ------------------------------------------------------------------ angels

export function drawAngel(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'an'
  const form = String(o.form ?? 'warrior')
  const glowDef = glow(`${id}g`, c.glow)
  const under = o.glow === false ? [] : [`<circle cx="100" cy="100" r="${f(82 + 4 * wave(ph))}" fill="url(#${id}g)" opacity="${f(0.46 + 0.12 * wave(ph, 0.25))}"/>`]
  if (form === 'wheel') return drawWheel(c, o, ph, glowDef, under)
  const trim = c.trim ?? c.armour
  const herald = form === 'herald'
  const down = isLying()
  const pairs = Math.max(1, Math.min(3, Number(o.wings ?? 1)))
  const wing = (sh: Pt, ang: number, len: number, k: number): string => both(featherWing({ sh, ang: ang + 0.05 * wave(ph, k), len: len * (1 + 0.03 * wave(ph, k)), fill: c.wing, shade: dark(c.wing, 0.16), edge: light(c.wing, 0.3), ragged: o.fallen === true }))
  const r = rig({ id, skin: c.skin, ph, w: 29, hip: 16, end: 130, hand: herald && !down ? [86, 60] : [54, 65], elbow: herald && !down ? -8 : 11, arm: [15, 9], grip: 'fist', legs: 'none', muscle: 0.4 })
  // wings under the body
  let low = ''
  if (form === 'seraph') low = wing([92, 122], Math.PI - 1.1, 34, 0.3) + wing([86, 98], Math.PI + 0.02, 54, 0)
  else if (herald) low = ''
  else if (form !== 'hound') low = (pairs >= 3 ? wing([90, 118], Math.PI - 0.55, 44, 0.3) : '') + (pairs >= 2 ? wing([88, 88], Math.PI + 0.62, 42, 0.15) : '')
  if (form === 'seraph' && o.eyes !== false) for (const [x, y] of [[44, 98], [26, 104], [58, 110], [36, 116], [16, 114]] as Pt[]) low += both(eye(x, y, 4.6, 3.4, '#ffffff', false) + `<circle cx="${x}" cy="${y}" r="2" fill="${dark(c.glow, 0.45)}"/><circle cx="${x}" cy="${y}" r="0.9" fill="${OUT}"/>`)
  // a long skirt from the waist
  const v = 4 * wave(ph, 0.2)
  const skirt = path(`M78 116 Q100 108 122 116 Q130 146 ${f(134 + v)} 178 Q118 172 ${f(101 + v * 0.5)} 182 Q84 172 ${f(66 + v)} 178 Q70 146 78 116 Z`, `url(#${id}C)`, OUT, 1.6) + line(`M88 120 Q80 150 ${f(80 + v)} 172 M100 120 L${f(101 + v * 0.5)} 178 M112 120 Q120 150 ${f(120 + v)} 172`, dark(c.robe, 0.4), 1.8, 'opacity="0.6"') + line(`M94 120 Q88 148 ${f(90 + v)} 172`, light(c.robe, 0.5), 1.6, 'opacity="0.6"') + line(`M${f(67 + v)} 174 Q84 168 ${f(101 + v * 0.5)} 178 Q118 168 ${f(133 + v)} 174`, trim, 2.8)
  let torso = r.torso
  if (o.armour !== false) {
    torso = path('M73 84 Q100 72 127 84 Q134 96 125 110 Q122 122 118 128 Q100 136 82 128 Q78 122 75 110 Q66 96 73 84 Z', `url(#${id}M)`, OUT, 1.7) + both(line('M97 86 Q80 88 84 106 M96 112 Q88 116 90 126', dark(c.armour, 0.45), 1.7, 'opacity="0.6"') + line('M96 88 Q83 90 86 103', light(c.armour, 0.6), 1.3, 'opacity="0.7"')) + line('M100 82 V130', dark(c.armour, 0.5), 2, 'opacity="0.6"') + path('M78 114 Q100 124 122 114 L122 121 Q100 131 78 121 Z', trim, OUT, 1.1) + `<circle cx="100" cy="123" r="4" fill="${light(c.glow, 0.3)}" stroke="${OUT}" stroke-width="1"/>`
    torso += both(path('M82 80 Q64 72 56 84 Q55 96 64 102 Q76 102 84 94 Z', `url(#${id}Q)`, OUT, 1.5) + line('M60 84 Q68 76 81 83', light(c.armour, 0.7), 1.8, 'opacity="0.8"') + line('M57 92 Q62 101 74 100', trim, 2.2))
  } else torso = path('M74 84 Q100 74 126 84 Q130 100 122 122 Q100 130 78 122 Q70 100 74 84 Z', `url(#${id}C)`, OUT, 1.6) + line('M92 84 Q88 104 90 122 M108 84 Q112 104 110 122', dark(c.robe, 0.4), 1.6, 'opacity="0.6"') + line('M78 116 Q100 126 122 116', trim, 3.4) + sleeveCuffs(r, c.robe, trim, id)
  // main wings on top of the back
  const top = form === 'hound' || form === 'seraph' ? '' : herald ? wing([90, 98], Math.PI - 0.92, 46, 0) : wing([88, 92], Math.PI + (pairs >= 2 ? 0.02 : -0.02), 54, 0)
  const root = top ? path('M88 86 Q100 82 112 86 Q116 98 100 108 Q84 98 88 86 Z', c.wing, OUT, 1.2) + furStrokes(furPoints(st3([[100, 86, 9], [100, 105, 4]]), 14, 4), 6, dark(c.wing, 0.35), 1, 0.6) : ''
  // in hand
  const w = herald ? 'trumpet' : String(o.weapon ?? 'sword')
  let arm = ''
  const shine = 0.6 + 0.35 * wave(ph, 0.6)
  if (w === 'trumpet') {
    const t = ph % 1
    arm = path('M97 76 L98 34 Q96 22 88 12 L112 12 Q104 22 102 34 L103 76 Z', trim, OUT, 1.4) + line('M99 74 L99.4 34 Q99 24 94 15', light(trim, 0.6), 1.5) + `<ellipse cx="100" cy="12" rx="12.4" ry="3.6" fill="${dark(trim, 0.4)}" stroke="${OUT}" stroke-width="1.2"/>` + path('M96 42 h8 v4 h-8 Z M96 66 h8 v4 h-8 Z', light(trim, 0.2), OUT, 0.8) + line(`M${f(88 - t * 14)} ${f(8 - t * 4)} Q100 ${f(2 - t * 4)} ${f(112 + t * 14)} ${f(8 - t * 4)}`, c.glow, 2.2, `opacity="${f(0.9 * (1 - t))}"`)
  } else if (w === 'sword') arm = (down ? '' : `<g opacity="${f(0.5 * shine)}" transform="translate(${f(r.R[0])} ${f(r.R[1])}) rotate(6)">${path('M-11 -8 Q-12 -44 0 -68 Q12 -44 11 -8 Z', c.glow, 'none', 0)}</g>`) + held('sword', r.R, { metal: c.blade, wood: dark(trim, 0.4), trim }, 6, 0.8)
  else if (w === 'mace') arm = (down ? '' : `<circle cx="${f(r.R[0] + 3)}" cy="${f(r.R[1] - 32)}" r="21" fill="url(#${id}g)" opacity="${f(shine)}"/>`) + held('mace', r.R, { metal: c.blade, wood: dark(trim, 0.2), trim }, 6, 0.84)
  else if (w === 'bow') { const [x, y] = r.L; arm = line(`M${f(x - 36)} ${f(y + 16)} Q${f(x - 22)} ${f(y - 8)} ${f(x)} ${f(y - 6)} Q${f(x + 22)} ${f(y - 8)} ${f(x + 36)} ${f(y + 16)}`, OUT, 6) + line(`M${f(x - 36)} ${f(y + 16)} Q${f(x - 22)} ${f(y - 8)} ${f(x)} ${f(y - 6)} Q${f(x + 22)} ${f(y - 8)} ${f(x + 36)} ${f(y + 16)}`, trim, 3.6) + line(`M${f(x - 36)} ${f(y + 16)} L${f(x)} ${f(y + 20)} L${f(x + 36)} ${f(y + 16)}`, light(c.blade, 0.4), 1.2) + line(`M${f(x)} ${f(y + 20)} L${f(x)} ${f(y - 34)}`, OUT, 3.4) + line(`M${f(x)} ${f(y + 20)} L${f(x)} ${f(y - 34)}`, c.blade, 2) + path(`M${f(x - 5)} ${f(y - 32)} L${f(x)} ${f(y - 46)} L${f(x + 5)} ${f(y - 32)} Z`, light(c.glow, 0.4), OUT, 1) }
  // dropped beside the body
  if (down && w === 'trumpet') arm = `<g transform="translate(168 122) rotate(160) scale(0.9) translate(-100 -48)">${arm}</g>`
  if (down && w === 'bow') arm = `<g transform="translate(158 146) rotate(70) translate(${f(-r.L[0])} ${f(-r.L[1])})">${arm}</g>`
  if (arm && !down) arm += fistOver(r, c.skin, 8.4) + (herald || w === 'bow' ? `<ellipse cx="${f(r.L[0])}" cy="${f(r.L[1])}" rx="8" ry="7.2" fill="${r.round}" stroke="${OUT}" stroke-width="1.3"/>` : '')
  // the head
  let head = ''
  if (form === 'hound') head = both(path('M88 66 L74 44 L98 58 Z', c.skin, OUT, 1.3) + path('M88 62 L79 50 L94 58 Z', dark(c.skin, 0.4), 'none', 0)) + head3([[100, 26, 5], [100, 33, 8], [100, 44, 9.4], [100, 54, 15], [100, 68, 17], [100, 80, 8]], r.round) + `<ellipse cx="100" cy="27.4" rx="4.4" ry="3" fill="${OUT}"/>` + both(eye(92, 53, 2.6, 2.4, c.glow, false)) + furStrokes(furPoints(st3([[100, 54, 13], [100, 80, 13]]), 30, 4), 7, dark(c.skin, 0.4), 1.1, 0.6) + line('M84 72 Q100 82 116 72', trim, 3.4)
  else head = both(`<ellipse cx="85.4" cy="59" rx="3" ry="4.6" fill="${c.skin}" stroke="${OUT}" stroke-width="1"/>`) + head3([[100, 41, 6], [100, 45, 12], [100, 54, 14], [100, 64, 14]], r.round) + both(`<ellipse cx="94.4" cy="46.4" rx="2" ry="1.5" fill="${light(c.glow, 0.7)}" stroke="${OUT}" stroke-width="0.8"/>`) + path('M98 43 L100 38 L102 43 Z', c.skin, OUT, 0.8) + hairCap(id, c.hair, 0)
  if (o.halo !== false && form !== 'hound') head += `<ellipse cx="100" cy="66" rx="25" ry="25" fill="none" stroke="${c.glow}" stroke-width="7" opacity="${f(0.36 + 0.12 * wave(ph, 0.1))}"/><circle cx="100" cy="66" r="25" fill="none" stroke="${OUT}" stroke-width="4.4" opacity="0.8"/><circle cx="100" cy="66" r="25" fill="none" stroke="${light(c.glow, 0.5)}" stroke-width="2.8"/>`
  if (form === 'seraph') head += wing([94, 90], Math.PI + 1.12, 42, 0.15)
  const b = low + hangs(skirt) + r.arms + arm + backOf(torso, 0.72) + top + root
  const over = headOn(head, form === 'hound' ? { mid: 58 } : { r: 16 })
  return centred({ defs: r.defs + glowDef + vol(`${id}C`, c.robe, 66, 134) + vol(`${id}M`, c.armour, 70, 130) + radial(`${id}Q`, c.armour, { lift: 0.4 }) + radial(`${id}J`, c.hair, { lift: 0.28 }), under: under.join(''), body: b + over, shadow: b + over })
}
/** Short wide sleeves over a rig's upper arms. */
function sleeveCuffs(r: RigOut, col: string, trim: string, id: string): string {
  void r
  return both(path('M80 80 Q62 76 52 90 Q52 100 60 106 Q74 104 82 96 Z', `url(#${id}C)`, OUT, 1.5) + line('M53 91 Q54 100 61 104', trim, 2.4) + line('M62 86 Q60 94 66 101', dark(col, 0.4), 1.4, 'opacity="0.6"'))
}

// ------------------------------------------------------------------ genies

export function drawGenie(c: Colors, o: Opts, ph: number): Drawn {
  const kind = String(o.kind ?? 'djinni')
  const id = 'gn'
  const spin = ph * TAU * 0.4
  let whirl = ''
  // the lower body: a whirl of its element narrowing to a point behind
  whirl += path(tube(st3([[100, 112, 30], [100, 126, 35], [100 + 5 * wave(ph, 0.1), 146, 28], [104 + 7 * wave(ph, 0.2), 166, 17], [112 + 9 * wave(ph, 0.3), 182, 8], [122 + 9 * wave(ph, 0.35), 192, 2]]), { jag: kind === 'dao' ? 3 : 5, seed: 6, per: 5 }), `url(#${id}W)`, OUT, 1.6)
  for (let k = 0; k < 6; k++) {
    const y = 122 + k * 11
    const w = [34, 34, 30, 23, 16, 9][k]
    const x = 100 + [0, 2, 5, 6, 8, 10][k] * wave(ph, 0.1 + k * 0.05) + [0, 0, 0, 2, 6, 12][k]
    const t = Math.sin(spin * 2 + k)
    whirl += line(`M${f(x - w)} ${f(y - 4)} Q${f(x + t * w * 0.5)} ${f(y + 12)} ${f(x + w)} ${f(y - 4)}`, k % 2 ? dark(c.whirl, 0.4) : light(c.whirl, 0.55), 3.2 - k * 0.3, 'opacity="0.75"')
  }
  for (let i = 0; i < 12; i++) {
    const a = spin * 2 + i * 1.3
    const x = 100 + Math.cos(a) * (46 - i * 2.4)
    const y = 124 + i * 4.6 + Math.sin(a) * 11
    whirl += kind === 'dao' ? path(shaggy(x, y, 5, 4, 4, 0.3, i), i % 2 ? dark(c.whirl, 0.25) : light(c.whirl, 0.2), OUT, 1) : kind === 'efreeti' ? path(taper([[x, y], [x + 3, y + 4], [x - 2, y + 8], [x + 2, y + 13]], 6, 1), i % 2 ? c.accent : c.whirl, 'none', 0, 'opacity="0.9"') : kind === 'marid' ? `<circle cx="${f(x)}" cy="${f(y)}" r="${2 + (i % 3)}" fill="#ffffff" fill-opacity="0.6" stroke="${dark(c.whirl, 0.4)}" stroke-width="0.8"/>` : line(`M${f(x - 7)} ${f(y)} q7 4 14 -1`, light(c.whirl, 0.4), 2, 'opacity="0.8"')
  }
  const armed = o.weapon === true || (o.weapon === undefined && kind !== 'djinni')
  const r = rig({ id, skin: c.skin, ph, w: 38, hip: 26, end: 128, hand: [47, 56], elbow: 13, arm: [22, 14], grip: 'fist', legs: 'none', muscle: 0.75 })
  const sash = path('M70 108 Q100 122 130 108 Q134 118 128 128 Q100 142 72 128 Q66 118 70 108 Z', `url(#${id}C)`, OUT, 1.5) + line('M72 114 Q100 128 128 114 M72 121 Q100 135 128 121', dark(c.cloth, 0.4), 1.5, 'opacity="0.7"') + path('M96 122 L88 146 L100 138 L110 148 L105 122 Z', `url(#${id}C)`, OUT, 1.3) + `<circle cx="100" cy="124" r="5.4" fill="${c.accent}" stroke="${OUT}" stroke-width="1.2"/><circle cx="98.4" cy="122.4" r="1.7" fill="#fff" opacity="0.8"/>`
  const vest = both(path('M88 78 Q72 78 66 90 Q70 106 80 112 Q84 94 92 86 Z', `url(#${id}C)`, OUT, 1.3) + line('M80 110 Q84 94 91 87', c.accent, 2))
  const cuffs = armBands(r, 0.62, 0.74, c.accent)
  let hand = ''
  if (armed) {
    hand = gripped(r, 5 + 5 * wave(ph, 0.3), 1, path('M-4 -10 Q-13 -34 -2 -58 Q-1 -48 6 -42 Q12 -30 5 -10 Z', c.blade, OUT, 1.4) + line('M3 -14 Q8 -30 1 -46', light(c.blade, 0.7), 1.8) + path('M-13 -11 Q0 -15 13 -11 L12 -5 Q0 -9 -12 -5 Z', c.accent, OUT, 1.1) + line('M0 -6 L0 13', OUT, 6.4) + line('M0 -6 L0 13', dark(c.cloth, 0.3), 4)) + fistOver(r, c.skin, 10.4)
  } else if (!r.lying) for (const p of [r.L, r.R]) for (let k = 0; k < 3; k++) { const a = spin * 3 + (k * TAU) / 3; hand += line(`M${f(p[0] + Math.cos(a) * 4)} ${f(p[1] - 20 + Math.sin(a) * 4)} Q${f(p[0] + Math.cos(a + 0.9) * 10)} ${f(p[1] - 20 + Math.sin(a + 0.9) * 10)} ${f(p[0] + Math.cos(a + 1.8) * 13)} ${f(p[1] - 20 + Math.sin(a + 1.8) * 13)}`, k % 2 ? c.whirl : light(c.whirl, 0.5), 3, 'opacity="0.9"') }
  let head = kind === 'efreeti' ? both(path(taper([[88, 56], [72, 56], [66, 42], [74, 28]], 10, 1.6), c.horn, OUT, 1.3)) : ''
  head += both(path('M86 62 L75 55 L85 70 Z', c.skin, OUT, 1)) + head3([[100, 43, 9], [100, 48, 14], [100, 58, 17], [100, 72, 16], [100, 82, 8]], r.round) + both(eye(93, 49.6, 2.6, 2, c.eye, false) + line('M87 47 L97 47.6', dark(c.hair, 0.1), 2.6))
  if (o.turban !== false) {
    head += path(tube(st3([[100, 51, 12], [100, 56, 20], [100, 68, 23], [100, 80, 19], [100, 88, 9]])), `url(#${id}C)`, OUT, 1.7) + line('M80 60 Q100 74 121 62 M78 70 Q100 84 122 70 M84 80 Q100 90 116 80 M88 54 Q100 64 113 54', dark(c.cloth, 0.4), 1.7, 'opacity="0.65"') + line('M82 58 Q92 68 104 68', light(c.cloth, 0.7), 1.6, 'opacity="0.7"') + path('M100 54 Q92 62 100 74 Q108 62 100 54 Z', c.accent, OUT, 1.2) + `<circle cx="100" cy="64" r="2.8" fill="${light(c.whirl, 0.2)}" stroke="${OUT}" stroke-width="0.8"/>`
  } else head += path(taper([[100, 70], [98, 84], [106 + 4 * wave(ph), 98], [100, 118]], 10, 2.4), `url(#${id}J)`, OUT, 1.3) + line(`M98 80 Q100 94 ${f(102 + 2 * wave(ph))} 108`, light(c.hair, 0.4), 1.4, 'opacity="0.7"') + `<ellipse cx="100" cy="72" rx="6.6" ry="6" fill="url(#${id}J)" stroke="${OUT}" stroke-width="1.2"/>` + line('M96 70 Q100 67 104 70 M96 74 Q100 71 104 74', light(c.hair, 0.4), 1.2, 'opacity="0.8"') + line('M95.6 79 Q100 82 104.4 79', c.accent, 3.4)
  const b = moved(whirl, -22) + r.arms + cuffs + backOf(r.torso + vest + sash)
  return { defs: r.defs + vol(`${id}C`, c.cloth, 66, 134) + vol(`${id}W`, c.whirl, 64, 136) + radial(`${id}J`, c.hair, { lift: 0.3 }) + glow(`${id}G`, c.whirl) + soft(id), under: aura(id, ph, 0.38), body: b + hand + headOn(head), shadow: b + hand + headOn(head) }
}

// ------------------------------------------------------------------ spirits

export function drawSpirit(c: Colors, o: Opts, ph: number): Drawn {
  const kind = String(o.kind ?? 'ghost')
  const id = 'sp'
  const shade = kind === 'shadow'
  const ink = shade ? 'none' : dark(c.shroud, 0.6)
  const bob = 2 * wave(ph)
  const fade = (n: string, a: number, b: number): string => `<linearGradient id="${id}${n}" gradientUnits="userSpaceOnUse" x1="0" y1="84" x2="0" y2="186"><stop offset="0" stop-color="${light(c.shroud, shade ? 0 : 0.1)}" stop-opacity="${a}"/><stop offset="0.5" stop-color="${c.shroud}" stop-opacity="${b}"/><stop offset="1" stop-color="${c.shroud}" stop-opacity="0"/></linearGradient>`
  // rags of the shroud trailing into nothing
  let rags = ''
  for (const i of [-4, 4, -3, 3, -2, 2, -1, 1, 0]) {
    const w = 7 * wave(ph, i * 0.13)
    const x = 100 + i * 8
    rags += path(taperPts([[x * 0.7 + 30, 92], [x, 116], [x + i * 2 + w * 0.4, 138], [x + i * 2.4 - w * 0.5, 158], [x + i * 3 + w, 188 - Math.abs(i) * 5]], 24, 3), `url(#${id}${i % 2 ? 'u' : 't'})`, 'none', 0) + line(`M${f(x * 0.8 + 20)} 104 Q${f(x + i)} 124 ${f(x + i * 2.4 + w * 0.3)} 150`, i % 2 ? dark(c.shroud, 0.5) : light(c.shroud, 0.5), 1.6, 'opacity="0.35"')
  }
  const sh = `url(#${id}b)`
  let arms = ''
  const reach = 4 * wave(ph, 0.25)
  for (const s of [-1, 1]) {
    const h: Pt = [100 + s * 42, 50 - reach * s]
    arms += path(taper([[100 + s * 24, 90], [100 + s * 50, 92], [100 + s * 50, 72], [h[0], h[1] + 6]], 8, 5), c.hand, ink, 1.2)
    arms += path(taper([[h[0], h[1] + 8], [h[0], h[1] + 5], [h[0], h[1] + 2], [h[0], h[1]]], 6, 9), c.hand, ink, 1.1) + talons(h[0], h[1], 19, c.hand, -1, 4, 3.4)
    arms += path(`M${100 + s * 22} 80 Q${100 + s * 46} 78 ${100 + s * 53} ${f(h[1] + 22)} L${100 + s * 60} ${f(h[1] + 34)} L${100 + s * 53} ${f(h[1] + 34)} L${100 + s * 57} ${f(h[1] + 52)} L${100 + s * 46} ${f(h[1] + 44)} L${100 + s * 44} ${f(h[1] + 58)} L${100 + s * 36} ${f(h[1] + 48)} L${100 + s * 22} 104 Z`, sh, ink, 1.4) + line(`M${100 + s * 30} 86 Q${100 + s * 46} 86 ${100 + s * 50} ${f(h[1] + 28)}`, light(c.shroud, 0.5), 1.4, 'opacity="0.5"')
    if (o.chains === true) for (let i = 0; i < 9; i++) { const y = h[1] + 10 + i * 8; const x = h[0] + s * 4 + 3.4 * wave(ph, i * 0.1) * (i / 8); arms += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${i % 2 ? 2 : 4}" ry="5" fill="none" stroke="${OUT}" stroke-width="3.2"/><ellipse cx="${f(x)}" cy="${f(y)}" rx="${i % 2 ? 2 : 4}" ry="5" fill="none" stroke="${c.chain}" stroke-width="1.8"/>` }
  }
  const back = path(tube(st3([[100, 72, 16], [100, 80, 27], [100, 92, 30], [100, 108, 26], [100, 122, 18], [100, 134, 6]]), { jag: 4, seed: 5, from: 0.4, per: 6 }), sh, ink, 1.5) + line('M90 88 Q84 104 88 122 M110 88 Q116 104 112 122 M100 90 V128', dark(c.shroud, 0.5), 1.7, 'opacity="0.5"') + line('M80 86 Q76 98 80 110', light(c.shroud, 0.55), 1.6, 'opacity="0.5"')
  let head = ''
  const k = 1 + 0.3 * wave(ph, 0.4)
  if (kind === 'ghost' || kind === 'banshee') {
    const long = kind === 'banshee'
    if (long) {
      if (o.wail !== false) for (let i = 0; i < 3; i++) { const t = (ph * 2 + i / 3) % 1; const q = 16 + t * 34; head += line(`M${f(100 - q)} ${f(38 - q * 0.5)} Q100 ${f(28 - q * 0.86)} ${f(100 + q)} ${f(38 - q * 0.5)}`, c.glow, 3.4 * (1 - t) + 0.6, `opacity="${f(0.85 * (1 - t))}"`) }
      for (const i of [-4, 4, -3, 3, -2, 2, -1, 1, 0]) { const w = 7 * wave(ph, i * 0.12); head += path(taper([[100 + i * 3, 60 + bob], [100 + i * 9 + w, 80], [100 + i * 8 - w, 106], [100 + i * 11 + w, 140 - Math.abs(i) * 7]], 10, 1.2), i % 2 ? c.hair : light(c.hair, 0.3), dark(c.hair, 0.55), 0.9, 'opacity="0.92"') }
    }
    head += head3([[100, 40 + bob, 7], [100, 46 + bob, 13], [100, 56 + bob, 16], [100, 70 + bob, 15], [100, 80 + bob, 7]], light(c.hand, 0.05)).replace(`stroke="${OUT}"`, `stroke="${ink}"`)
    head += both(path(`M97 ${f(50 + bob)} Q90 ${f(44 + bob)} 85 ${f(51 + bob)} Q88 ${f(57 + bob)} 95 ${f(56 + bob)} Z`, dark(c.shroud, 0.75), 'none', 0) + emberEye(91, 51 + bob, 1.9 * k, c.eye)) + `<ellipse cx="100" cy="${f(43 + bob)}" rx="${long ? 4.6 : 3}" ry="${long ? 4 : 2.4}" fill="${dark(c.shroud, 0.8)}"/>`
    head += long ? path(`M84 ${f(62 + bob)} Q84 ${f(50 + bob)} 100 ${f(56 + bob)} Q116 ${f(50 + bob)} 116 ${f(62 + bob)} Q114 ${f(80 + bob)} 100 ${f(84 + bob)} Q86 ${f(80 + bob)} 84 ${f(62 + bob)} Z`, c.hair, dark(c.hair, 0.5), 1.1) + line(`M100 ${f(58 + bob)} V${f(80 + bob)} M93 ${f(58 + bob)} Q90 ${f(68 + bob)} 94 ${f(80 + bob)} M107 ${f(58 + bob)} Q110 ${f(68 + bob)} 106 ${f(80 + bob)}`, dark(c.hair, 0.4), 1.2, 'opacity="0.6"') : `<g transform="translate(0 ${f(bob - 1)})">${hairCap(id, c.hair, 0).replaceAll(`stroke="${OUT}"`, `stroke="${ink}"`)}</g>`
  } else {
    head = path(`M76 ${f(78 + bob)} Q72 ${f(48 + bob)} 100 ${f(36 + bob)} Q128 ${f(48 + bob)} 124 ${f(78 + bob)} Q118 ${f(100 + bob)} 100 ${f(106 + bob)} Q82 ${f(100 + bob)} 76 ${f(78 + bob)} Z`, sh, ink, 1.6) + path(`M83 ${f(58 + bob)} Q86 ${f(44 + bob)} 100 ${f(40 + bob)} Q114 ${f(44 + bob)} 117 ${f(58 + bob)} Q100 ${f(66 + bob)} 83 ${f(58 + bob)} Z`, '#050304', ink, 1.2) + line(`M88 ${f(68 + bob)} Q84 ${f(84 + bob)} 93 ${f(98 + bob)} M112 ${f(68 + bob)} Q116 ${f(84 + bob)} 107 ${f(98 + bob)} M100 ${f(66 + bob)} V${f(102 + bob)}`, dark(c.shroud, 0.55), 1.7, 'opacity="0.6"') + line(`M80 ${f(70 + bob)} Q79 ${f(56 + bob)} 88 ${f(48 + bob)}`, light(c.shroud, 0.5), 1.6, 'opacity="0.55"') + both(emberEye(93, 53 + bob, 2.4 * k, c.eye))
    if (kind === 'wraith' && o.crown === true) head += path(`M80 ${f(66 + bob)} L77 ${f(50 + bob)} L87 ${f(58 + bob)} L91 ${f(42 + bob)} L97 ${f(55 + bob)} L100 ${f(38 + bob)} L103 ${f(55 + bob)} L109 ${f(42 + bob)} L113 ${f(58 + bob)} L123 ${f(50 + bob)} L120 ${f(66 + bob)} Q100 ${f(58 + bob)} 80 ${f(66 + bob)} Z`, c.chain, OUT, 1.2)
  }
  const op = shade ? 0.88 : kind === 'wraith' ? 0.96 : 0.86
  return {
    defs: fade('t', 0.95, 0.72) + fade('u', 0.8, 0.5) + radial(`${id}b`, c.shroud, { lift: shade ? 0.08 : 0.34, drop: 0.4 }) + radial(`${id}J`, c.hair, { lift: 0.3 }) + glow(`${id}G`, c.glow),
    under: o.glow === false ? '' : aura(id, ph, shade ? 0.3 : 0.44),
    body: `<g opacity="${op}">${rags + arms + back + head}</g>`
  }
}

// ------------------------------------------------------------------ flameskull

export function drawFlameskull(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'fs'
  let fl = ''
  if (o.flames !== false) for (const [n, r0, L0, w, col, op] of [[20, 30, 30, 19, dark(c.fire, 0.25), 0.9], [17, 27, 23, 16, c.fire, 0.95], [13, 24, 15, 13, c.core, 0.9]] as const) for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.2 * w
    const back = 0.4 + 0.9 * Math.max(0, Math.sin(a))
    const L = L0 * back + 5 * wave(ph * 2, i * 0.29)
    const X = (r: number, d: number): Pt => [100 + Math.cos(a) * r + d * -Math.sin(a), 98 + Math.sin(a) * r + d * Math.cos(a)]
    const q = 5 * wave(ph * 2, i * 0.37)
    const e = X(r0 + L, q)
    fl += path(taper([X(r0 - 8, 0), X(r0 + L * 0.3, -q), X(r0 + L * 0.7, q), [e[0], e[1] + 12 * back]], w, 1), col, 'none', 0, `opacity="${op}"`)
  }
  const skull = `<g transform="translate(100 96) scale(1.75) translate(-100 -62)">${skullTop(id, c.bone, c.core, ph, o.cracks === true)}</g>`
  return { defs: radial(`${id}B`, c.bone, { lift: 0.42, drop: 0.45 }) + glow(`${id}G`, c.fire, c.core), under: aura(id, ph, 0.55), body: fl + skull, shadow: skull }
}
