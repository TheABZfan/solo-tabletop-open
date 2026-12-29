/**
 * Demons, devils, imps, mephits, mercenary fiends and the great fire demon seen from above, on the shared monster
 * body (rig.ts). Each kind has its own head, hide, wings and weapon. Neutral names, original designs.
 */

import { backOf, centred, closedFist, hangs, headOn, legsOf, moved } from './upright'
import { OUT, TAU, batWing, both, dark, emberEye, eye, f, glow, light, line, path, radial, shaggy, spikes, taper, wave, wingGrad, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { at, furPoints, furStrokes, rng, smooth, tube, type Station } from './furKit'
import { featherWing } from './celestials'
import { armBands, gripped, held, hornPair, onHands, rig, st3, talons, type RigOut } from './rig'
import { isLying } from './pose'
import { blot, grow, vol } from './volume'

export const head3 = (p: [number, number, number][], fill: string, w = 1.6): string => path(tube(st3(p)), fill, OUT, w)
const fang = (x: number, y: number, L = 7): string => both(path(`M${f(x - 1.7)} ${y} L${f(x)} ${f(y - L)} L${f(x + 1.7)} ${y} Z`, '#f4ecd4', OUT, 0.6))
/** Burning eyes under a heavy brow. */
const glare = (x: number, y: number, r: number, col: string, skin: string): string => both(emberEye(x, y, r, col) + line(`M${f(x - 6.4)} ${f(y - 3.8)} L${f(x + 4.4)} ${f(y - 1)}`, dark(skin, 0.6), 2.8))

/** Great bat wings from the shoulders, folds between the fingers; torn ones have holes. */
function wings(id: string, membrane: string, bone: string, claw: string, ph: number, k = 1, torn = false): string {
  const fl = 4 * wave(ph, 0.1)
  const X = (x: number): number => 100 - x * k
  const o = { shoulder: [X(14), 90] as Pt, wrist: [X(56), 48 + fl] as Pt, tips: [[X(94), 66 + fl], [X(91), 96 + fl], [X(76), 124 + fl * 0.6], [X(48), 138]] as Pt[], root: [X(10), 120] as Pt }
  const w = batWing({ ...o, membrane, bone, claw, id, scallop: torn ? 0.5 : 0.32 })
  const folds = o.tips.slice(0, 3).map((t, i) => { const n = o.tips[i + 1]; const m: Pt = [(t[0] + n[0]) / 2 * 0.72 + o.wrist[0] * 0.28, (t[1] + n[1]) / 2 * 0.72 + o.wrist[1] * 0.28]; return line(`M${f(o.wrist[0])} ${f(o.wrist[1])} L${f(m[0])} ${f(m[1])}`, dark(membrane, 0.45), 3.4, 'opacity="0.35"') + line(`M${f(o.wrist[0] - 2)} ${f(o.wrist[1] + 3)} L${f(m[0] - 4)} ${f(m[1] - 2)}`, light(membrane, 0.35), 1.2, 'opacity="0.4"') }).join('')
  const holes = torn ? [[72, 84, 5], [60, 108, 6.4], [80, 108, 3.6], [44, 122, 4]].map(([x, y, r]) => path(shaggy(X(x), y + fl * 0.6, r, r * 0.8, 5, 0.4, x), '#1a120b', OUT, 0.8, 'opacity="0.9"')).join('') : ''
  return both(w + folds + holes)
}
/** A tail curling out behind, with a tip. */
function tail(fill: string, ph: number, w: number, tip: 'spade' | 'barb' | 'sting' | 'none', tipCol: string, y = 130, len = 58): string {
  const s = 7 * wave(ph, 0.25)
  const e: Pt = [116 + s, Math.min(190, y + len)]
  const g = path(taper([[100, y], [96 - s * 0.4, y + len * 0.4], [124 + s, y + len * 0.55], e], w, 3), fill, OUT, 1.3)
  if (tip === 'none') return g
  const d = tip === 'spade' ? `M${f(e[0] + 1)} ${f(e[1] - 6)} Q${f(e[0] + 11)} ${f(e[1])} ${f(e[0] - 2)} ${f(e[1] + 12)} Q${f(e[0] - 14)} ${f(e[1] + 2)} ${f(e[0] + 1)} ${f(e[1] - 6)} Z` : tip === 'sting' ? `M${f(e[0] + 4)} ${f(e[1] - 4)} Q${f(e[0] + 4)} ${f(e[1] + 7)} ${f(e[0] - 10)} ${f(e[1] + 11)} Q${f(e[0] - 7)} ${f(e[1] + 2)} ${f(e[0] - 5)} ${f(e[1] - 5)} Z` : `M${f(e[0] + 2)} ${f(e[1] - 5)} l8 3 l-6 3 l5 5 l-7 0 l-4 8 l-3 -9 l-7 -2 l6 -3 Z`
  return g + path(d, tipCol, OUT, 1.1)
}
const plates = (r: RigOut, col: string, n: number, y0: number, dy: number): string => Array.from({ length: n }, (_, i) => { const y = y0 + i * dy; const w = Math.abs(at(r.st, Math.min(0.97, (y - 72) / (r.st[r.st.length - 1][1] - 72)), 1)[0] - 100) * 0.93; return line(`M${f(100 - w)} ${y} Q100 ${f(y + 11)} ${f(100 + w)} ${y}`, dark(col, 0.35), 1.8, 'opacity="0.75"') + line(`M${f(100 - w * 0.9)} ${y + 2} Q100 ${f(y + 13)} ${f(100 + w * 0.3)} ${f(y + 6)}`, light(col, 0.45), 1, 'opacity="0.55"') }).join('')
const spine = (col: string, y0: number, y1: number, n: number, s = 5): string => Array.from({ length: n }, (_, i) => { const y = y0 + ((y1 - y0) * i) / (n - 1); return path(`M${f(100 - s * 0.7)} ${f(y)} L100 ${f(y + s * 2)} L${f(100 + s * 0.7)} ${f(y)} L100 ${f(y - s * 0.6)} Z`, col, OUT, 0.8) }).join('')
export const aura = (id: string, ph: number, k: number): string => `<circle cx="100" cy="100" r="${f(80 + 4 * wave(ph))}" fill="url(#${id}G)" opacity="${f(k + 0.1 * wave(ph, 0.3))}"/>`
/** Fingers closed over what the right hand holds; on the ground the hand is empty. */
export const fistOver = (r: RigOut, skin: string, w = 9): string => (r.lying ? '' : `<g transform="translate(${f(r.R[0])} ${f(r.R[1])}) rotate(5)">${closedFist(light(skin, 0.06), w)}</g>`)

// ------------------------------------------------------------------ devils

export function drawDevil(c: Colors, o: Opts, ph: number): Drawn {
  const kind = String(o.kind ?? 'horned')
  const id = 'dv'
  const G = glow(`${id}G`, c.glow) + wingGrad(`${id}w`, c.wing) + vol(`${id}M`, c.metal, 62, 138) + radial(`${id}H`, c.hide, { lift: 0.3 })
  const under = o.aura === true ? aura(id, ph, 0.45) : ''
  if (kind === 'lemure') {
    const w = 3 * wave(ph)
    const pts: Pt[] = Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU; const q = 44 + (i % 2 ? 5 : -3) + 2 * wave(ph, i * 0.19); return [100 + Math.cos(a) * q, 118 + Math.sin(a) * q * 0.86] })
    const r = rig({ id, skin: c.skin, ph, w: 32, hip: 28, end: 134, hand: [50, 56], legs: 'none', arm: [22, 14], claw: c.horn, nails: 10, muscle: 0.3 })
    const drips = [[60, 118, 9], [142, 112, 8], [84, 146, 10], [120, 148, 9], [100, 132, 12]].map(([x, y, q]) => `<ellipse cx="${x}" cy="${f(y + w * 0.4)}" rx="${q}" ry="${f(q * 0.7)}" fill="${light(c.skin, 0.14)}" stroke="${dark(c.skin, 0.4)}" stroke-width="1"/>`).join('')
    const head = head3([[100, 48, 9], [100, 56, 18], [100, 70, 20], [100, 82, 13]], r.round) + both(`<ellipse cx="${f(91 + w * 0.2)}" cy="59" rx="4.6" ry="5.4" fill="#1a0c0c"/>` + emberEye(91, 60, 1.8, c.glow)) + path(`M90 50 Q100 ${f(41 - w * 0.4)} 110 50 Q100 56 90 50 Z`, '#1a0c0c', OUT, 0.9) + line('M84 66 Q80 76 86 84 M112 68 Q118 76 114 84', dark(c.skin, 0.4), 1.6, 'opacity="0.7"')
    return { defs: r.defs + G, under, body: path(smooth(pts), r.fill, OUT, 1.7) + drips + r.arms + backOf(r.torso) + headOn(head), shadow: path(smooth(pts), r.fill, OUT, 1.7) + r.arms + headOn(head) }
  }
  const pit = kind === 'pit'
  const bone = kind === 'bone'
  const ice = kind === 'ice'
  const legion = kind === 'legion'
  const courtier = kind === 'courtier'
  const asked = String(o.weapon ?? 'fork')
  const weapon = asked === 'fork' && kind !== 'horned' ? ({ barbed: 'claws', bone: 'claws', bearded: 'glaive', chain: 'chains', ice: 'spear', spined: 'claws', legion: 'glaive', courtier: 'scepter', pit: 'mace' }[kind] ?? 'fork') : asked
  const winged = o.wings === undefined ? /horned|bone|spined|pit/.test(kind) : o.wings === true
  const holds = weapon !== 'claws' && weapon !== 'chains'
  const r = rig({ id, skin: c.skin, ph, w: pit ? 44 : bone ? 29 : kind === 'chain' || kind === 'horned' ? 37 : courtier ? 31 : 34, hip: pit ? 23 : bone ? 12 : 18, end: 136, hand: holds ? [46, 60] : [44, 50], elbow: bone ? 16 : 12, arm: pit ? [27, 18] : bone ? [13, 9] : [20, 13], claw: c.horn, nails: bone || kind === 'barbed' ? 21 : 15, leg: pit ? 24 : bone ? 11 : 19, muscle: bone ? 0.2 : 0.6 })
  const tl = o.tail === false ? '' : bone ? '' : tail(ice || pit ? `url(#${id}H)` : r.round, ph, pit ? 20 : ice ? 18 : 12, kind === 'barbed' || kind === 'spined' || ice ? 'barb' : 'spade', c.horn)
  const wg = winged ? wings(`${id}w`, c.wing, dark(c.skin, 0.2), c.horn, ph, pit ? 1.02 : kind === 'spined' ? 0.86 : 0.98, bone || o.torn === true) : ''
  let hide = ''
  if (kind === 'horned') hide = plates(r, c.hide, 3, 100, 10) + spine(c.horn, 88, 124, 5, 4)
  if (pit) hide = plates(r, c.hide, 5, 94, 9) + spine(c.horn, 86, 128, 6, 6) + both([0, 1, 2].map((i) => path(`M${70 - i * 3} ${84 + i * 7} l-9 -9 l4 13 Z`, c.horn, OUT, 1)).join(''))
  if (kind === 'barbed') { const rd = rng(3); for (let i = 0; i < 26; i++) { const p = at(r.st, 0.08 + rd() * 0.86, (rd() * 2 - 1) * 0.92); const a = Math.atan2(p[1] - 100, p[0] - 100); hide += path(`M${f(p[0] + Math.cos(a + 1.57) * 2.8)} ${f(p[1] + Math.sin(a + 1.57) * 2.8)} L${f(p[0] + Math.cos(a) * 11)} ${f(p[1] + Math.sin(a) * 11)} L${f(p[0] - Math.cos(a + 1.57) * 2.8)} ${f(p[1] - Math.sin(a + 1.57) * 2.8)} Z`, c.horn, OUT, 0.8) } for (const s of [-1, 1]) for (const t of [0.18, 0.36, 0.54, 0.72]) { const { p: [x, y], dir: [u, v], half } = r.arm(s, t); const k = -s; const q = half - 2; hide += path(`M${f(x + v * k * q - u * 3)} ${f(y - u * k * q - v * 3)} L${f(x + v * k * (q + 10))} ${f(y - u * k * (q + 10))} L${f(x + v * k * q + u * 3)} ${f(y - u * k * q + v * 3)} Z`, c.horn, OUT, 0.8) } }
  if (bone) hide = both([0, 1, 2, 3, 4].map((i) => line(`M98 ${88 + i * 8} Q${84 + i} ${84 + i * 8} ${74 + i * 3} ${93 + i * 7.4}`, dark(c.skin, 0.55), 5) + line(`M98 ${87 + i * 8} Q${84 + i} ${83 + i * 8} ${74 + i * 3} ${92 + i * 7.4}`, light(c.skin, 0.35), 2.8)).join('')) + Array.from({ length: 7 }, (_, i) => `<ellipse cx="100" cy="${84 + i * 7.4}" rx="4.4" ry="3.4" fill="${light(c.skin, 0.4)}" stroke="${OUT}" stroke-width="0.9"/>`).join('')
  if (kind === 'spined') for (let k = 0; k < 6; k++) for (const s of [-1, 0, 1]) hide += path(taper([[100 + s * 10, 86 + k * 7], [100 + s * 13, 90 + k * 7], [100 + s * 17, 95 + k * 7], [100 + s * 20, 104 + k * 7]], 5, 0.8), k % 2 ? c.horn : dark(c.horn, 0.25), OUT, 0.8)
  if (ice) hide = plates(r, c.hide, 5, 92, 9) + both(path('M64 96 Q56 82 72 78 Q82 86 78 102 Z', `url(#${id}H)`, OUT, 1.2) + line('M66 92 Q64 84 72 81', light(c.hide, 0.5), 1.6)) + blot(id, 'l', 86, 92, 14, 14)
  if (kind === 'chain') { const link = (d: string): string => line(d, OUT, 6) + line(d, c.metal, 3.8, 'stroke-dasharray="5 3"') + line(d, light(c.metal, 0.5), 1.2, 'stroke-dasharray="5 3"'); hide = link('M66 88 Q100 112 128 116') + link('M134 88 Q100 112 72 116') + link('M78 124 Q100 132 122 124') + [0.4, 0.5, 0.6].map((t) => armBands(r, t, t + 0.05, c.metal, 1)).join('') }
  if (legion) hide = path(tube(st3([[100, 76, 24], [100, 84, 33], [100, 96, 34], [100, 112, 26], [100, 128, 20], [100, 134, 12]])), `url(#${id}M)`, OUT, 1.6) + plates(r, c.metal, 4, 96, 9) + both(path('M80 78 Q60 72 54 92 Q62 106 76 100 Z', `url(#${id}M)`, OUT, 1.4) + line('M58 90 Q64 80 76 82', light(c.metal, 0.5), 1.6) + path('M62 78 L52 66 L70 74 Z', c.metal, OUT, 1))
  if (courtier) {
    const v = 4 * wave(ph, 0.2)
    hide = path(`M70 84 Q100 74 130 84 L132 116 Q142 150 ${f(138 + v)} 180 Q118 174 101 182 Q84 174 ${f(62 + v)} 180 Q58 150 68 116 Z`, `url(#${id}C)`, OUT, 1.6) + line(`M100 88 L${f(100 + v * 0.5)} 178 M82 100 Q76 140 ${f(78 + v)} 174 M118 100 Q124 140 ${f(122 + v)} 174`, dark(c.hide, 0.5), 1.8, 'opacity="0.7"') + line(`M${f(62 + v)} 176 Q84 170 101 178 Q118 170 ${f(138 + v)} 176`, c.metal, 2.6) + line('M70 116 Q100 126 130 116', c.metal, 3) + path('M72 96 Q66 74 84 70 L100 86 L116 70 Q134 74 128 96 Q100 84 72 96 Z', dark(c.hide, 0.15), OUT, 1.4) + line('M74 92 Q70 76 84 72.6 M126 92 Q130 76 116 72.6', c.metal, 1.8)
  }
  // heads
  const nod = wave(ph, 0.3)
  let head = ''
  if (ice) head = both(path(taper([[90, 58], [76, 50], [76, 36], [92, 30]], 9, 1.6), c.horn, OUT, 1.2) + line('M88 62 Q74 54 62 58', OUT, 3.4) + line('M88 62 Q74 54 62 58', c.hide, 1.8)) + head3([[100, 42, 9], [100, 49, 17], [100, 62, 20], [100, 74, 17], [100, 83, 8]], `url(#${id}H)`) + both(`<ellipse cx="89" cy="55" rx="7" ry="5.4" transform="rotate(-24 89 55)" fill="${c.glow}" stroke="${OUT}" stroke-width="1.1"/><ellipse cx="87.6" cy="53" rx="2.4" ry="1.6" fill="#fff" opacity="0.7"/>`) + line('M100 50 L100 80', dark(c.hide, 0.4), 1.8)
  else if (legion) head = hornPair([[86, 62], [70, 60], [64, 48], [70, 36]], 9, c.horn) + head3([[100, 40, 6], [100, 47, 15], [100, 62, 18], [100, 76, 16], [100, 85, 7]], `url(#${id}M)`) + path('M97.6 40 L102.4 40 L103 84 L97 84 Z', light(c.metal, 0.3), OUT, 0.9) + line('M86 53 L96 51 M114 53 L104 51', '#0e0a08', 3.6) + both(emberEye(91.6, 52, 1.2, c.glow))
  else if (bone) head = hornPair([[90, 62], [82, 66], [78, 76], [82, 88]], 6, c.horn) + head3([[100, 38, 6], [100, 44, 9], [100, 54, 15], [100, 68, 16], [100, 79, 8]], r.round) + both(`<ellipse cx="91.6" cy="54" rx="4.8" ry="4" fill="#14100c" transform="rotate(-20 91.6 54)"/>` + emberEye(91.6, 54, 1.7, c.glow) + `<ellipse cx="98" cy="43.4" rx="1.2" ry="2" fill="#14100c"/>`) + line('M93 39.6 h14 M95 38 v3.4 M98.4 37.4 v3.6 M101.6 37.4 v3.6 M105 38 v3.4', '#14100c', 1.1)
  else {
    const hc: [Pt, Pt, Pt, Pt] = pit ? [[86, 60], [62, 62], [50, 42], [66, 22]] : kind === 'horned' ? [[88, 60], [66, 64], [56, 46], [66, 26]] : courtier ? [[88, 58], [72, 54], [72, 72], [84, 72]] : [[89, 58], [80, 54], [78, 48], [80, 40]]
    head = hornPair(hc, pit ? 13 : kind === 'horned' ? 10 : 8, c.horn) + both(path('M85 66 L71 60 L83 73 Z', c.skin, OUT, 1.1))
    if (kind === 'bearded') for (let i = -3; i <= 3; i++) { const w = 5 * wave(ph, i * 0.17); head += path(taper([[100 + i * 3.6, 50], [100 + i * 6 + w, 36], [100 + i * 5 - w, 26], [100 + i * 7 + w, 12 + Math.abs(i) * 3]], 7, 1.6), i % 2 ? c.hair : light(c.hair, 0.22), OUT, 1) }
    head += head3([[100, 40, pit ? 11 : 9], [100, 46, pit ? 16 : 14], [100, 57, pit ? 20 : 17], [100, 70, pit ? 19 : 16], [100, 82, 8]], r.round) + glare(91.6, 51.6, pit ? 2.6 : 2.2, c.glow, c.skin) + path(`M92 43.4 Q100 ${f(38 - nod)} 108 43.4 Q100 47 92 43.4 Z`, '#3a0a0c', OUT, 0.9) + fang(95.4, 43, 6) + line('M100 48 L100 76', dark(c.skin, 0.45), 1.6, 'opacity="0.6"') + line('M92 62 Q100 68 108 62 M94 70 Q100 75 106 70', dark(c.skin, 0.4), 1.4, 'opacity="0.6"')
    if (kind === 'chain') head += line('M84 58 L116 72 M84 72 L116 58', OUT, 5) + line('M84 58 L116 72 M84 72 L116 58', c.metal, 3, 'stroke-dasharray="4 2.4"')
    if (o.crown === true) head += path('M82 66 L80 52 L88 59 L92 47 L97 57 L100 44 L103 57 L108 47 L112 59 L120 52 L118 66 Q100 58 82 66 Z', '#e0b040', OUT, 1.2) + `<circle cx="100" cy="57" r="2.2" fill="${c.glow}" stroke="${OUT}" stroke-width="0.6"/>`
  }
  // in hand
  const arm = holds ? held(weapon, r.R, { metal: light(c.metal, 0.15), wood: '#3a2418', glow: c.glow, trim: c.metal }, weapon === 'mace' ? 8 : 4, pit ? 0.92 : 0.8) + fistOver(r, c.skin, pit ? 12 : 9.6) : ''
  let chains = ''
  if (weapon === 'chains') for (const s of [-1, 1]) { const h = s < 0 ? r.L : r.R; const q = 9 * wave(ph, s > 0 ? 0.4 : 0); const u = r.lying && s > 0 ? -1 : 1; const d = `M${f(h[0])} ${f(h[1])} Q${f(h[0] + s * 26)} ${f(h[1] + u * (q - 30))} ${f(h[0] + s * 2)} ${f(h[1] - u * 36)} Q${f(h[0] - s * 22)} ${f(h[1] - u * 40)} ${f(h[0] - s * 6 + q)} ${f(h[1] - u * 16)}`; chains += line(d, OUT, 7) + line(d, c.metal, 4.4, 'stroke-dasharray="6 3.4"') + line(d, light(c.metal, 0.6), 1.4, 'stroke-dasharray="6 3.4"') }
  let sting = ''
  if (bone && o.tail !== false) { const s = 4 * wave(ph, 0.2); const q: Station[] = [[100, 128, 7], [112, 150, 8], [132 + s, 150, 8], [140 + s, 126, 7], [132 + s, 100, 6], [118 + s, 78, 5]]; sting = path(tube(q), `url(#${id}H)`, OUT, 1.4) + q.slice(1).map((p) => `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(p[2] * 1.02)}" fill="${light(c.hide, 0.14)}" stroke="${OUT}" stroke-width="1"/>`).join('') + path(`M${f(122 + s)} 80 Q${f(110 + s)} 78 ${f(106 + s)} 62 Q${f(116 + s)} 64 ${f(123 + s)} 72 Z`, c.horn, OUT, 1.1) }
  const back = backOf(r.torso) + (courtier ? hangs(hide) : backOf(hide))
  const top = headOn(head)
  const low = moved(tl, -20) + wg + legsOf(r.legs) + r.arms + arm
  return centred({ defs: r.defs + G + (courtier ? vol(`${id}C`, c.hide, 60, 140) : ''), under, body: low + chains + back + top + moved(sting, -8), shadow: low + back + top })
}

// ------------------------------------------------------------------ demons

export function drawDemon(c0: Colors, o: Opts, ph: number): Drawn {
  const c: Colors = { face: c0.skin, wing: '#c8d8e0', ...c0 }
  const kind = String(o.kind ?? 'glabrezu')
  const id = 'de'
  const G = glow(`${id}G`, c.glow) + radial(`${id}H`, c.hide, { lift: 0.3 })
  const under = o.aura === false ? '' : aura(id, ph, 0.32)
  const sw = 3 * wave(ph)
  const out = (defs: string, body: string, shadow?: string): Drawn => ({ defs: defs + G, under, body, ...(shadow ? { shadow } : {}) })
  if (kind === 'marilith') {
    const r = rig({ id, skin: c.skin, ph, w: 28, hip: 16, end: 122, hand: [58, 54], legs: 'none', arm: [15, 10], claw: c.horn })
    const n = 14
    const st: Station[] = Array.from({ length: n }, (_, i) => { const u = i / (n - 1); return [100 + 36 * Math.sin(u * 5.6 - ph * TAU * 0.5) * Math.min(1, u * 2), 112 + u * 74, 17 * (1 - u * 0.86)] })
    const coil = path(tube(st), `url(#${id}H)`, OUT, 1.6) + st.slice(1).reverse().map((p) => line(`M${f(p[0] - p[2] * 0.9)} ${f(p[1])} Q${f(p[0])} ${f(p[1] + p[2] * 0.5)} ${f(p[0] + p[2] * 0.9)} ${f(p[1])}`, dark(c.hide, 0.45), 1.6, 'opacity="0.6"') + `<ellipse cx="${f(p[0])}" cy="${f(p[1] - 2)}" rx="${f(p[2] * 0.42)}" ry="2.2" fill="${c.skin}" opacity="0.75"/>`).join('')
    const blade = path('M-3.4 -7 Q-6 -30 3 -47 Q8 -28 3.6 -7 Z', light(c.blade, 0.1), OUT, 1.2) + line('M0 -10 Q-1.4 -28 3 -41', '#fff', 1.2, 'opacity="0.7"') + path('M-9 -8 Q0 -12 9 -8 L9 -4 Q0 -8 -9 -4 Z', c.metal, OUT, 1)
    let arms = ''
    // dropped: the blades lie round about, their hilts in view
    if (r.lying && o.weapons !== false) for (const [x, y, a] of [[44, 128, 205], [58, 150, 250], [30, 78, 350], [160, 122, 140], [146, 154, 95], [166, 72, 24]]) arms += `<g transform="translate(${x} ${y}) rotate(${a})">${blade}${line('M0 -4 L0 7', OUT, 5)}${line('M0 -4 L0 7', dark(c.metal, 0.4), 3)}</g>`
    for (const s of [-1, 1]) for (let i = 2; i >= 0; i--) { const a = -Math.PI / 2 + s * (0.34 + i * 0.52) + 0.06 * wave(ph, i * 0.3 + (s > 0 ? 0.5 : 0)); const root: Pt = [100 + s * 20, 86 + i * 7]; const h: Pt = [root[0] + Math.cos(a) * (38 + i * 3), root[1] + Math.sin(a) * (38 - i * 2)]; arms += path(taper([root, [root[0] + s * (10 + i * 4), root[1] - 4], [h[0] + s * 5, h[1] + 9], h], 14, 9), r.round, OUT, 1.3) + (o.weapons === false ? talons(h[0], h[1], 11, c.horn) : r.lying ? '' : `<g transform="translate(${f(h[0])} ${f(h[1])}) rotate(${f((a * 180) / Math.PI + 90)})">${blade}</g>`) + `<circle cx="${f(h[0])}" cy="${f(h[1])}" r="6" fill="${r.round}" stroke="${OUT}" stroke-width="1.1"/>` + line(`M${f(h[0] - s * 7 - 4)} ${f(h[1] + 9)} l9 3`, c.metal, 3) }
    const mail = o.armour === false ? '' : path('M74 84 Q100 98 126 84 L124 104 Q100 118 76 104 Z', c.metal, OUT, 1.4) + line('M76 90 Q100 104 124 90 M77 97 Q100 111 123 97', dark(c.metal, 0.45), 1.5) + line('M82 90 Q96 98 104 97', light(c.metal, 0.6), 1.6)
    let hair = path(tube(st3([[100, 50, 10], [100, 58, 17], [100, 72, 17], [100, 88, 14], [100 + sw * 0.4, 104, 9], [100 + sw, 116, 3]]), { jag: 2.6, seed: 4, from: 0.4 }), c.hair, OUT, 1.4)
    for (let i = -3; i <= 3; i++) hair += line(`M100 58 Q${100 + i * 6} 74 ${f(100 + i * 3.4 + sw * 0.6)} 104`, light(c.hair, 0.35), 1.2, 'opacity="0.6"')
    const head = path(tube(st3([[100, 42, 7], [100, 48, 12], [100, 58, 13]])), r.round, OUT, 1.4) + both(emberEye(94.4, 47.6, 1.9, c.glow) + path('M88 62 L78 54 L87 56 Z', c.skin, OUT, 0.9)) + hair + (o.crown === false ? '' : path('M86 58 L83 47 L91 53 L95 43 L100 51 L105 43 L109 53 L117 47 L114 58 Q100 52 86 58 Z', c.metal, OUT, 1.1))
    return out(r.defs, coil + arms + backOf(r.torso + mail) + headOn(head, { r: 15 }), coil + arms + backOf(r.torso) + headOn(head, { r: 15 }))
  }
  if (kind === 'fly') {
    const fl = 6 * wave(ph * 3)
    const wing = path(`M88 88 Q52 ${f(74 + fl)} 12 ${f(110 + fl)} Q20 ${f(142 + fl)} 54 134 Q80 124 92 104 Z`, c.wing, OUT, 1.3, 'fill-opacity="0.62"') + line(`M88 92 Q54 ${f(94 + fl)} 20 ${f(114 + fl)} M86 98 Q58 ${f(112 + fl)} 34 ${f(134 + fl)} M58 ${f(92 + fl)} L50 ${f(130 + fl)}`, dark(c.wing, 0.45), 1.3, 'opacity="0.7"')
    const legs = both([[84, 78, 54, 60, 42, 42], [82, 92, 46, 84, 26, 74], [84, 118, 58, 136, 44, 160]].map(([a, b, d, e, g, h], i) => path(taper([[a, b], [d, e], [d - 4, e], [g, h + 3 * wave(ph, i * 0.3)]], 9, 2.4), dark(c.skin, 0.2), OUT, 1.1)).join(''))
    const abd = st3([[100, 98, 16], [100, 110, 25], [100, 132, 25], [100, 152, 16], [100, 166, 5]])
    const body = path(tube(abd, { jag: 1.6, seed: 3 }), `url(#${id}F)`, OUT, 1.6) + [112, 124, 136, 148].map((y, i) => line(`M${f(77 + i * 2)} ${y} Q100 ${y + 9} ${f(123 - i * 2)} ${y}`, dark(c.skin, 0.55), 2.4, 'opacity="0.8"') + line(`M${f(82 + i * 2)} ${y + 3} Q96 ${y + 9} 104 ${y + 9}`, c.hide, 1.6, 'opacity="0.6"')).join('') + path(tube(st3([[100, 70, 17], [100, 80, 24], [100, 94, 23], [100, 104, 14]]), { jag: 2.4, seed: 6 }), `url(#${id}F)`, OUT, 1.5) + furStrokes(furPoints(st3([[100, 72, 18], [100, 102, 18]]), 34, 4), 7, dark(c.skin, 0.6), 1.2, 0.7) + blot(`${id}F`, 'l', 90, 82, 12, 12)
    const head = path(tube(st3([[100, 40, 9], [100, 48, 17], [100, 60, 19], [100, 70, 12]])), c.face, OUT, 1.5) + both(`<ellipse cx="86" cy="54" rx="9" ry="11" transform="rotate(18 86 54)" fill="${c.glow}" stroke="${OUT}" stroke-width="1.3"/>` + line('M80 48 l10 12 M79 54 l9 10 M84 45 l9 11 M92 48 l-11 12 M90 44 l-12 12', dark(c.glow, 0.45), 0.7, 'opacity="0.7"') + `<ellipse cx="83" cy="49" rx="2.6" ry="3.4" fill="#fff" opacity="0.5"/>`) + path(taper([[100, 46], [100, 34], [101 + sw * 0.4, 22], [100 + sw * 0.6, 6]], 9, 1.4), c.horn, OUT, 1.1) + both(path('M95 44 Q90 36 93 30 Q97 36 98 42 Z', '#f0e6cc', OUT, 0.8))
    return out(vol(`${id}F`, c.skin, 72, 128) + `<radialGradient id="${id}Fl"><stop offset="0" stop-color="#fff4d8" stop-opacity="0.42"/><stop offset="1" stop-color="#fff4d8" stop-opacity="0"/></radialGradient>`, legs + body + both(wing) + head, legs + body + both(wing))
  }
  if (kind === 'succubus') {
    const r = rig({ id, skin: c.skin, ph, w: 25, hip: 15, end: 130, hand: [56, 58], elbow: 10, arm: [13, 8.4], claw: c.horn, nails: 13, leg: 14, legs: 'hoof', muscle: 0.35 })
    const bod = o.armour === false ? '' : path('M78 86 Q100 98 122 86 L118 112 Q100 122 82 112 Z', dark(c.hide, 0.1), OUT, 1.3) + line('M80 90 Q100 102 120 90 M83 109 Q100 118 117 109', c.metal, 1.8) + [92, 99, 106].map((y) => line(`M95 ${y + 2} L105 ${y + 7} M105 ${y + 2} L95 ${y + 7}`, c.metal, 1.2)).join('')
    let hair = path(tube(st3([[100, 50, 8], [100, 57, 15], [100, 70, 16], [100, 86, 14], [102 + sw * 0.5, 102, 9], [104 + sw, 114, 2]]), { jag: 2, seed: 7, from: 0.4 }), c.hair, OUT, 1.4)
    for (let i = -3; i <= 3; i++) hair += line(`M100 58 Q${100 + i * 5.6} 74 ${f(101 + i * 3 + sw * 0.6)} 102`, light(c.hair, 0.4), 1.2, 'opacity="0.6"')
    const head = hornPair([[91, 58], [78, 54], [76, 42], [84, 32]], 7, c.horn) + path(tube(st3([[100, 43, 6], [100, 49, 11], [100, 58, 12]])), r.round, OUT, 1.3) + both(emberEye(95, 48.6, 1.7, c.glow)) + hair
    const wg = wings(`${id}w`, c.hide, dark(c.skin, 0.25), c.horn, ph, 0.94)
    const tl = tail(r.round, ph, 7, 'spade', c.horn, 124, 62)
    const low = wg + moved(tl, -16) + legsOf(r.legs) + r.arms + backOf(r.torso)
    return centred(out(r.defs + wingGrad(`${id}w`, c.hide), low + backOf(bod) + headOn(head, { r: 15 }), low + headOn(head, { r: 15 })))
  }
  if (kind === 'vrock') {
    const r = rig({ id, skin: c.skin, ph, w: 31, hip: 16, end: 132, hand: [52, 48], elbow: 14, arm: [17, 10], claw: c.horn, nails: 17, leg: 15, fur: dark(c.hide, 0.3) })
    const k = 0.06 * wave(ph)
    const wg = both(featherWing({ sh: [84, 92], ang: Math.PI - 0.2 + k, len: 58, fill: c.hide, shade: dark(c.hide, 0.25), edge: light(c.hide, 0.25) }))
    const tl = [-2, 2, -1, 1, 0].map((i) => path(taper([[100, 126], [100 + i * 6, 140], [100 + i * 9, 152], [100 + i * 11, 172 - Math.abs(i) * 4]], 12, 7), i % 2 ? c.hide : light(c.hide, 0.15), OUT, 1)).join('')
    const mantle = path(tube(st3([[100, 68, 14], [100, 80, 28], [100, 94, 27], [100, 106, 16]]), { jag: 5, seed: 4, per: 6 }), `url(#${id}H)`, OUT, 1.4) + furStrokes(furPoints(st3([[100, 74, 20], [100, 102, 20]]), 40, 4, { fan: 1.2 }), 10, light(c.hide, 0.35), 1.6, 0.6)
    const head = path(taper([[100, 78], [100, 66], [100, 58], [100, 46]], 17, 14), light(c.skin, 0.12), OUT, 1.4) + line('M94 72 q6 4 12 0 M94 65 q6 4 12 0 M95 58 q5 3 10 0', dark(c.skin, 0.4), 1.2) + head3([[100, 34, 7], [100, 40, 12], [100, 50, 13], [100, 58, 8]], light(c.skin, 0.15)) + path(`M93 38 Q95 24 100 10 Q105 24 107 38 Q100 43 93 38 Z`, c.horn, OUT, 1.3) + line('M100 13 L100 36', dark(c.horn, 0.45), 1.2) + both(eye(92.4, 43, 3.6, 3.2, c.glow, false) + line('M87 40 L96 40.6', dark(c.skin, 0.55), 2.2)) + spikes([[100, 48], [100, 54], [100, 60]], () => 3.4, c.hide)
    const low = wg + moved(tl, -20) + legsOf(r.legs) + r.arms + backOf(r.torso)
    return centred(out(r.defs, low + backOf(mantle, 0.8) + headOn(head, { mid: 50, drop: 32, r: 14 }), low + headOn(head, { mid: 50, drop: 32, r: 14 })))
  }
  // the heavy ones
  const S = {
    glabrezu: { w: 41, hip: 22, hand: [38, 46] as Pt, arm: [25, 19] as [number, number], leg: 24, nails: 0 },
    hezrou: { w: 43, hip: 30, hand: [46, 50] as Pt, arm: [24, 16] as [number, number], leg: 27, nails: 15 },
    nalfeshnee: { w: 47, hip: 32, hand: [42, 56] as Pt, arm: [27, 18] as [number, number], leg: 26, nails: 12 },
    dretch: { w: 33, hip: 27, hand: [50, 58] as Pt, arm: [15, 10] as [number, number], leg: 19, nails: 12 },
    ape: { w: 44, hip: 24, hand: [36, 42] as Pt, arm: [29, 21] as [number, number], leg: 23, nails: 11 },
    brute: { w: 47, hip: 24, hand: [36, 48] as Pt, arm: [31, 22] as [number, number], leg: 25, nails: 0 }
  }[kind] ?? { w: 41, hip: 22, hand: [38, 46] as Pt, arm: [25, 19] as [number, number], leg: 24, nails: 0 }
  const r = rig({ id, skin: c.skin, ph, ...S, nails: S.nails || 14, end: 138, claw: c.horn, grip: kind === 'brute' || kind === 'glabrezu' ? 'fist' : 'claw', legs: kind === 'nalfeshnee' || kind === 'brute' ? 'hoof' : 'claw', ...(kind === 'ape' ? { fur: c.hide } : {}) })
  let behind = ''
  let hide = ''
  let head = ''
  let over = ''
  if (kind === 'glabrezu') {
    const op = 3 * wave(ph, 0.2)
    over = onHands(r, [38, 46 + sw], path(`M28 ${f(48 + sw)} Q14 26 ${f(34 - op)} 4 Q42 18 41 32 Q47 20 ${f(52 + op)} 12 Q64 32 50 ${f(50 + sw)} Q38 58 28 ${f(48 + sw)} Z`, `url(#${id}H)`, OUT, 1.6) + line('M28 42 Q24 28 32 16', light(c.hide, 0.5), 2.2, 'opacity="0.6"') + [0, 1, 2].map((i) => path(`M${40 - i * 1.4} ${f(32 - i * 7)} l5 -1 l-4 -4 Z`, '#f0e6cc', OUT, 0.6)).join('')).replace(/fill="none"/g, 'fill="none"')
    if (o.smallArms !== false) over += both(path(taper([[82, 82], [74, 72], [78, 60], [86, 52]], 11, 7), r.round, OUT, 1.2) + talons(86, 51 + sw * 0.4, 8, c.horn, -1, 3, 3))
    hide = plates(r, c.hide, 4, 98, 9) + (o.spines === false ? '' : spine(c.horn, 86, 128, 6, 5))
    head = hornPair([[88, 60], [72, 58], [68, 44], [76, 32]], 9, c.horn) + both(path('M85 68 L70 64 L83 76 Z', c.skin, OUT, 1.1)) + head3([[100, 28, 8], [100, 36, 12], [100, 48, 14], [100, 60, 18], [100, 72, 16], [100, 82, 7]], r.round) + glare(90, 55, 2.4, c.glow, c.skin) + both([0, 1, 2].map((i) => path(`M${f(91.8 - i * 1.4)} ${31 + i * 6} l-4.6 -1 l4 4.6 Z`, '#f4ecd4', OUT, 0.6)).join('') + `<circle cx="96" cy="30" r="1.3" fill="${OUT}"/>`) + line('M94 40 q6 4 12 0 M93 47 q7 4 14 0', dark(c.skin, 0.4), 1.3)
  } else if (kind === 'hezrou') {
    const rd = rng(9)
    for (let i = 0; i < 24; i++) { const p = at(r.st, 0.1 + rd() * 0.82, (rd() * 2 - 1) * 0.84); const q = 2 + rd() * 3; hide += `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(q)}" fill="${c.hide}" stroke="${dark(c.hide, 0.5)}" stroke-width="0.9"/><circle cx="${f(p[0] - q * 0.3)}" cy="${f(p[1] - q * 0.3)}" r="${f(q * 0.36)}" fill="${light(c.hide, 0.5)}"/>` }
    if (o.spines !== false) hide += spine(c.horn, 86, 130, 6, 6)
    const g = 1.5 * wave(ph)
    head = path(`M62 72 Q62 ${f(46 - g)} 100 ${f(38 - g)} Q138 ${f(46 - g)} 138 72 Q134 92 100 94 Q66 92 62 72 Z`, r.round, OUT, 1.7) + path(`M66 64 Q72 ${f(48 - g)} 100 ${f(41 - g)} Q128 ${f(48 - g)} 134 64 Q100 54 66 64 Z`, '#4a1018', OUT, 1.1) + Array.from({ length: 13 }, (_, i) => { const u = (i + 0.5) / 13; const x = 68 + u * 64; const k = Math.sin(u * Math.PI); return path(`M${f(x - 2.3)} ${f(62 - 6 * k)} L${f(x)} ${f(54 - 9 * k - g)} L${f(x + 2.3)} ${f(62 - 6 * k)} Z`, '#f4ecd4', OUT, 0.6) }).join('') + both(`<circle cx="76" cy="72" r="9" fill="${dark(c.skin, 0.14)}" stroke="${OUT}" stroke-width="1.3"/>` + eye(75.4, 70.4, 5.6, 5, c.glow, true) + `<ellipse cx="96" cy="49" rx="1.4" ry="1" fill="${OUT}"/>`)
  } else if (kind === 'nalfeshnee') {
    behind = both(featherWing({ sh: [72, 96], ang: Math.PI - 0.1 + 0.08 * wave(ph), len: 24, fill: c.hide, shade: dark(c.hide, 0.2), edge: light(c.hide, 0.3), n: 6 }))
    hide = both(line('M66 112 Q80 122 100 120 M72 124 Q86 132 100 131', dark(c.skin, 0.45), 2, 'opacity="0.6"')) + blot(id, 'l', 82, 112, 18, 12) + furStrokes(furPoints(st3([[100, 80, 12], [100, 130, 8]]), 34, 4), 8, dark(c.hair, 0.1), 1.4, 0.7)
    head = both(path('M84 66 Q66 58 58 66 Q68 78 84 76 Z', c.skin, OUT, 1.2)) + head3([[100, 28, 10], [100, 33, 11], [100, 44, 13], [100, 56, 19], [100, 70, 20], [100, 82, 9]], r.round) + `<ellipse cx="100" cy="30" rx="10.4" ry="6" fill="${light(c.skin, 0.2)}" stroke="${OUT}" stroke-width="1.2"/>` + both(`<ellipse cx="95.6" cy="29.4" rx="2" ry="2.6" fill="${OUT}"/>` + path(taper([[90, 42], [79, 40], [76, 30], [82, 20]], 7, 1.2), '#f2ead4', OUT, 1)) + glare(89.6, 53, 2.4, c.glow, c.skin) + line('M94 39 q6 3 12 0 M93 46 q7 4 14 0', dark(c.skin, 0.4), 1.3)
  } else if (kind === 'dretch') {
    const rd = rng(5)
    hide = both(line('M72 108 Q84 118 100 116 M76 120 Q88 128 100 127', dark(c.skin, 0.45), 1.8, 'opacity="0.6"')); for (let i = 0; i < 10; i++) { const p = at(r.st, 0.2 + rd() * 0.7, (rd() * 2 - 1) * 0.75); hide += `<ellipse cx="${f(p[0])}" cy="${f(p[1])}" rx="${f(2.4 + rd() * 3)}" ry="${f(2 + rd() * 2)}" fill="${c.hide}" opacity="0.6"/>` }
    head = both(path('M84 66 Q70 56 60 60 Q68 74 84 75 Z', c.skin, OUT, 1.1)) + head3([[100, 44, 10], [100, 51, 18], [100, 64, 21], [100, 76, 17], [100, 84, 7]], r.round) + path(`M86 50 Q100 ${f(40 - wave(ph))} 114 50 Q100 58 86 50 Z`, '#3a0e12', OUT, 1) + [89, 94, 100, 106, 111].map((x) => path(`M${x - 1.8} ${f(47 + Math.abs(x - 100) * 0.16)} l1.8 5 l1.8 -5 Z`, '#e8dcb8', OUT, 0.5)).join('') + both(eye(88, 60, 3.6, 3.6, c.glow, false)) + line('M96 72 l-2 8 M104 72 l2 9 M100 70 l0 8', c.hair, 1.6)
  } else if (kind === 'ape') {
    const hst = st3([[100, 42, 10], [100, 49, 18], [100, 62, 22], [100, 76, 20], [100, 87, 9]])
    head = head3([[100, 42, 10], [100, 49, 18], [100, 62, 22], [100, 76, 20], [100, 87, 9]], r.round) + furStrokes(furPoints(hst, 40, 3, { from: 0.4, fan: 1.2 }), 7, c.hair, 1.3, 0.6) + path('M84 54 Q86 38 100 36 Q114 38 116 54 Q100 62 84 54 Z', c.face, OUT, 1.3) + glare(92, 48.6, 2.2, c.glow, c.face) + both(path(taper([[93, 41], [88, 37], [87, 30], [91, 24]], 5.4, 1), c.horn, OUT, 0.9) + `<ellipse cx="97.4" cy="40.6" rx="1.4" ry="1.1" fill="${OUT}"/>`) + hornPair([[88, 62], [78, 60], [74, 52], [78, 44]], 6, c.horn)
  } else {
    const ring = path('M94 25 a6 5.4 0 1 0 12 0', 'none', OUT, 4.4) + path('M94 25 a6 5.4 0 1 0 12 0', 'none', c.metal, 2.6)
    hide = furStrokes(furPoints(st3([[100, 78, 26], [100, 100, 24], [100, 118, 12]]), 60, 4, { fan: 1.1 }), 9, c.hide, 1.6, 0.7) + spine(c.horn, 92, 128, 5, 6) + both([0, 1].map((i) => path(`M${68 - i * 6} ${82 + i * 9} l-12 -8 l6 14 Z`, c.horn, OUT, 1)).join(''))
    over = armBands(r, 0.5, 0.7, c.metal) + [-1, 1].map((s) => { const { p } = r.arm(s, 0.61); return `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="2" fill="${light(c.metal, 0.5)}"/>` }).join('')
    head = both(path('M84 64 Q70 60 62 68 Q72 76 84 73 Z', c.skin, OUT, 1.1)) + hornPair([[86, 54], [56, 58], [38, 40], [50, 16]], 15, c.horn) + head3([[100, 22, 9], [100, 28, 11], [100, 42, 13], [100, 54, 19], [100, 68, 19], [100, 80, 9]], r.round) + furStrokes(furPoints(st3([[100, 54, 14], [100, 80, 14]]), 26, 6, { fan: 1.2 }), 8, c.hair, 1.6, 0.7) + both(`<ellipse cx="95.6" cy="25" rx="2.2" ry="1.8" fill="${OUT}"/>`) + glare(89, 48, 2.6, c.glow, c.skin) + ring
  }
  const tl = kind === 'brute' || kind === 'glabrezu' || kind === 'hezrou' ? tail(r.round, ph, kind === 'hezrou' ? 18 : 12, kind === 'brute' ? 'spade' : 'none', kind === 'brute' ? c.hair : c.horn, 132, 50) : ''
  const low = moved(tl, -20) + moved(behind, -8) + legsOf(r.legs) + r.arms + over + backOf(r.torso)
  const top = kind === 'hezrou' ? headOn(head, { mid: 68, drop: 18, r: 34 }) : headOn(head)
  const d = centred(out(r.defs, low + backOf(hide) + top, low + top))
  return kind === 'dretch' ? { ...grow(d, 0.96), under } : d
}

// ------------------------------------------------------------------ imps and mephits

export function drawImp(c: Colors, o: Opts, ph: number): Drawn {
  const kind = String(o.kind ?? 'imp')
  const id = 'im'
  const r = rig({ id, skin: c.skin, ph, w: 27, hip: 17, end: 132, hand: [54, 54], elbow: 11, arm: [15, 9], claw: c.horn, nails: kind === 'quasit' ? 18 : 12, leg: 15, muscle: 0.5 })
  let under = ''
  let bits = ''
  if (kind === 'mephit') {
    under = `<circle cx="100" cy="100" r="${f(76 + 4 * wave(ph))}" fill="url(#${id}G)" opacity="0.5"/>`
    const rd = rng(4)
    for (let i = 0; i < 16; i++) { const a = rd() * TAU; const q = 50 + rd() * 34; const y = 104 + Math.sin(a) * q * 0.9 - 5 * wave(ph, rd()); const z = 3 + rd() * 5; bits += path(shaggy(100 + Math.cos(a) * q, y, z, z * 0.8, 5, 0.3, i), i % 3 ? c.glow : light(c.glow, 0.4), dark(c.glow, 0.4), 0.8, `opacity="${f(0.55 + rd() * 0.35)}"`) }
    bits += ''
  }
  const wg = kind !== 'quasit' && o.wings !== false ? wings(`${id}w`, c.wing, dark(c.skin, 0.2), c.horn, ph, 0.88) : ''
  const tl = kind === 'mephit' ? '' : tail(r.round, ph, 9, kind === 'imp' ? 'sting' : 'barb', c.horn, 126, 58)
  let hide = ''
  const rd = rng(6)
  if (kind === 'quasit') for (let i = 0; i < 12; i++) { const p = at(r.st, 0.15 + rd() * 0.75, (rd() * 2 - 1) * 0.8); hide += `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(1.8 + rd() * 2.2)}" fill="${dark(c.skin, 0.28)}" stroke="${dark(c.skin, 0.55)}" stroke-width="0.7"/>` }
  else if (kind === 'mephit') hide = line('M84 86 L92 98 L86 108 L94 122 M116 88 L108 98 L114 112 L106 124', c.glow, 2.6, 'opacity="0.9"') + line('M84 86 L92 98 L86 108 L94 122 M116 88 L108 98 L114 112 L106 124', light(c.glow, 0.6), 1, 'opacity="0.9"')
  else hide = spine(c.horn, 88, 122, 5, 4)
  const ears = both(path(kind === 'quasit' ? 'M84 66 Q62 52 46 34 Q56 66 84 78 Z' : 'M84 66 Q70 56 60 52 Q66 70 84 77 Z', r.round, OUT, 1.2) + line(kind === 'quasit' ? 'M80 68 Q64 56 54 44' : 'M80 68 L68 59', dark(c.skin, 0.5), 1.6))
  const crest = kind === 'mephit' ? [-2, -1, 0, 1, 2].map((k) => path(taper([[100 + k * 6, 60], [100 + k * 8, 70], [100 + k * 9 + 2 * wave(ph, k * 0.2), 80], [100 + k * 9 + 3 * wave(ph, k * 0.2), 94 - Math.abs(k) * 4]], 8, 1.2), k % 2 ? c.horn : c.glow, OUT, 1)).join('') : hornPair([[89, 56], [74, 54], [70, 40], [79, 28]], kind === 'imp' ? 8.4 : 6, c.horn)
  const head = ears + (kind === 'mephit' ? '' : crest) + head3([[100, 40, 8], [100, 47, 17], [100, 60, 21], [100, 73, 18], [100, 82, 8]], r.round) + (kind === 'mephit' ? crest : '') + both(`<ellipse cx="90" cy="54" rx="5.4" ry="4.2" transform="rotate(-18 90 54)" fill="${c.eye}" stroke="${OUT}" stroke-width="1.1"/><ellipse cx="90.6" cy="53.6" rx="1.4" ry="3.4" fill="${OUT}"/>` + line('M83 49 L95 50', dark(c.skin, 0.55), 2.6)) + path(`M91 45 Q100 ${f(38 - wave(ph))} 109 45 Q100 50 91 45 Z`, '#3a0a10', OUT, 0.9) + fang(95, 44.4, 5) + line('M100 60 L100 78', dark(c.skin, 0.4), 1.4, 'opacity="0.6"')
  return centred({ defs: r.defs + wingGrad(`${id}w`, c.wing) + glow(`${id}G`, c.glow), ...(under ? { under: under + bits } : {}), body: moved(tl, -18) + wg + legsOf(r.legs) + r.arms + backOf(r.torso + hide) + headOn(head), shadow: moved(tl, -18) + wg + legsOf(r.legs) + r.arms + backOf(r.torso) + headOn(head) })
}

// ------------------------------------------------------------------ mercenary fiends

/** A long robe trailing behind a body, folds and a hem in the trim colour; a torn one ends in rags. */
export function robe(id: string, col: string, trim: string, ph: number, w = 34, torn = false): string {
  const v = 4 * wave(ph, 0.2)
  const L = 100 - w - 2 + v
  const R = 100 + w + 2 + v
  const hem = torn ? Array.from({ length: 11 }, (_, i) => `L${f(R - ((R - L) * (i + 0.5)) / 11)} ${f(i % 2 ? 166 + 3 * wave(ph, i * 0.2) : 187 - (i % 3) * 4)}`).join(' ') + ` L${f(L)} 178` : `Q118 178 101 186 Q84 178 ${f(L)} 184`
  return hangs(path(`M${100 - w} 90 Q100 74 ${100 + w} 90 Q${100 + w - 2} 116 ${100 + w + 6} 140 Q${f(100 + w + 8)} 164 ${f(R)} 184 ${hem} Q${100 - w - 8} 164 ${100 - w - 6} 140 Q${100 - w + 2} 116 ${100 - w} 90 Z`, `url(#${id}C)`, OUT, 1.7) + line(`M100 92 L${f(101 + v * 0.5)} ${torn ? 164 : 182} M84 98 Q78 140 ${f(79 + v)} ${torn ? 162 : 178} M116 98 Q122 140 ${f(122 + v)} ${torn ? 162 : 178}`, dark(col, 0.5), 2, 'opacity="0.65"') + line(`M90 98 Q86 140 ${f(88 + v)} ${torn ? 160 : 178}`, light(col, 0.45), 1.6, 'opacity="0.45"') + (torn ? '' : line(`M${f(L + 1)} 180 Q84 174 101 182 Q118 174 ${f(R - 1)} 180`, trim, 2.8)))
}
/** Wide sleeves reaching ahead, the hands beyond them. */
export function sleeves(id: string, col: string, trim: string, r: RigOut, w = 34): string {
  const one = (h: Pt, s: number): string => path(`M${f(100 + s * (w - 4))} 82 Q${f(100 + s * (w + 20))} 88 ${f(h[0] + s * 14)} ${f(h[1] + 22)} L${f(h[0] + s * 10)} ${f(h[1] + 7)} L${f(h[0] - s * 10)} ${f(h[1] + 8)} Q${f(h[0] - s * 9)} ${f(h[1] + 26)} ${f(100 + s * (w - 14))} 104 Z`, `url(#${id}C)`, OUT, 1.5) + line(`M${f(h[0] + s * 11)} ${f(h[1] + 9)} L${f(h[0] - s * 10)} ${f(h[1] + 10)}`, trim, 2.6) + line(`M${f(100 + s * (w + 2))} 90 Q${f(h[0] + s * 8)} 88 ${f(h[0] + s * 3)} ${f(h[1] + 16)}`, dark(col, 0.5), 1.6, 'opacity="0.6"')
  if (!r.lying) return one(r.L, -1) + one(r.R, 1)
  // the arm lying back: the sleeve follows it down to the wrist
  const along = [0, 0.2, 0.4, 0.6, 0.8].map((t) => ({ ...r.arm(1, t), wide: 10 + t * 5 }))
  const edge = (i: number, s: number): string => { const { p, dir, wide } = along[i]; return `${f(p[0] - dir[1] * wide * s)} ${f(p[1] + dir[0] * wide * s)}` }
  return one(r.L, -1) + path(`M${[0, 1, 2, 3, 4].map((i) => edge(i, 1)).join(' L')} L${[4, 3, 2, 1, 0].map((i) => edge(i, -1)).join(' L')} Z`, `url(#${id}C)`, OUT, 1.5) + line(`M${edge(4, 1)} L${edge(4, -1)}`, trim, 2.6)
}

export function drawMercenary(c: Colors, o: Opts, ph: number): Drawn {
  const kind = String(o.kind ?? 'mantis')
  const id = 'yg'
  const G = glow(`${id}G`, c.glow) + wingGrad(`${id}w`, c.wing) + vol(`${id}C`, c.robe, 58, 142)
  const under = o.aura === false ? '' : aura(id, ph, 0.28)
  const orb = (p: Pt, k: number): string => o.spell === false || isLying() ? '' : `<circle cx="${f(p[0])}" cy="${f(p[1] - 15)}" r="${f(15 + 2 * wave(ph, k))}" fill="url(#${id}G)"/><circle cx="${f(p[0])}" cy="${f(p[1] - 15)}" r="5" fill="${light(c.glow, 0.6)}"/>`
  if (kind === 'winged') {
    const r = rig({ id, skin: c.skin, ph, w: 38, hip: 19, end: 136, hand: [44, 58], arm: [22, 15], claw: c.horn, nails: 15, leg: 20 })
    const wg = wings(`${id}w`, c.wing, dark(c.skin, 0.2), c.horn, ph, 1)
    const tl = tail(r.round, ph, 12, 'barb', c.horn)
    const ax = o.weapon === false ? '' : held('axe', r.R, { metal: light(c.metal, 0.1), wood: '#3a2418' }, 6, 0.78) + fistOver(r, c.skin, 11)
    const head = hornPair([[88, 58], [68, 58], [62, 42], [72, 26]], 10, c.horn) + both(path('M85 66 L68 58 L83 74 Z', c.skin, OUT, 1.1)) + head3([[100, 32, 8], [100, 39, 12], [100, 50, 15], [100, 62, 18], [100, 74, 15], [100, 83, 7]], r.round) + glare(90.6, 54, 2.3, c.glow, c.skin) + fang(95, 35, 6) + both(`<circle cx="96" cy="37" r="1.3" fill="${OUT}"/>`)
    const b = moved(tl, -20) + wg + legsOf(r.legs) + r.arms + ax + backOf(r.torso)
    return centred({ defs: r.defs + G, under, body: b + backOf(plates(r, c.skin, 4, 98, 9) + spine(c.horn, 86, 126, 6, 5)) + headOn(head), shadow: b + headOn(head) })
  }
  if (kind === 'jackal' || kind === 'grey') {
    const r = rig({ id, skin: c.skin, ph, w: 32, hip: 17, hand: [52, 50], arm: [16, 10], claw: kind === 'jackal' ? c.horn : dark(c.skin, 0.2), nails: 12, legs: 'none' })
    const cloth = robe(id, c.robe, c.metal, ph) + sleeves(id, c.robe, c.metal, r)
    const collar = path('M70 98 Q64 76 82 70 L100 84 L118 70 Q136 76 130 98 Q100 86 70 98 Z', dark(c.robe, 0.2), OUT, 1.5) + line('M72 94 Q68 78 82 73 M128 94 Q132 78 118 73', c.metal, 2) + line('M76 96 Q100 112 124 96', c.metal, 3) + `<circle cx="100" cy="106" r="4.6" fill="${c.glow}" stroke="${OUT}" stroke-width="1"/>`
    const head = kind === 'jackal'
      ? both(path('M88 68 L74 44 L98 58 Z', c.skin, OUT, 1.3) + path('M88 63 L79 50 L94 59 Z', dark(c.skin, 0.5), 'none', 0)) + head3([[100, 24, 4], [100, 31, 7], [100, 43, 9], [100, 54, 15], [100, 68, 17], [100, 80, 8]], r.round) + `<ellipse cx="100" cy="25.4" rx="4" ry="2.8" fill="${OUT}"/>` + both(emberEye(91.6, 54, 2, c.glow) + path('M95 32 L93 38 L96.6 36 Z', '#fff', OUT, 0.5)) + furStrokes(furPoints(st3([[100, 56, 13], [100, 80, 13]]), 26, 4), 7, dark(c.skin, 0.5), 1.1, 0.6) + line('M84 66 Q100 74 116 66', c.metal, 3)
      : head3([[100, 40, 9], [100, 48, 17], [100, 62, 21], [100, 75, 18], [100, 84, 8]], r.round) + both(`<ellipse cx="89.6" cy="54" rx="6.4" ry="4.6" transform="rotate(-28 89.6 54)" fill="${c.glow}" stroke="${OUT}" stroke-width="1.2"/><ellipse cx="88" cy="52.6" rx="2" ry="1.4" fill="#fff" opacity="0.8"/>`) + line('M94 64 Q90 74 95 82 M106 64 Q110 74 105 82', dark(c.skin, 0.35), 1.5, 'opacity="0.7"') + both(`<ellipse cx="98.4" cy="45" rx="0.9" ry="1.5" fill="${OUT}"/>`)
    return centred({ defs: r.defs + G, under, body: r.arms + cloth + moved(collar, 12) + orb(r.L, 0) + orb(r.R, 0.5) + headOn(head), shadow: r.arms + cloth + headOn(head) })
  }
  // the insect soldier: four arms and compound eyes
  const r = rig({ id, skin: c.skin, ph, w: 31, hip: 19, end: 146, hand: [50, 48], elbow: 14, arm: [15, 9], claw: c.horn, nails: 14, leg: 14, muscle: 0.1 })
  const low = both(path(taper([[78, 104], [50, 116], [38, 104], [40, 84 + 3 * wave(ph, 0.4)]], 13, 7), r.round, OUT, 1.3) + talons(40, 83 + 3 * wave(ph, 0.4), 12, c.horn, -1, 3, 3.6))
  let shell = ''
  for (let i = 4; i >= 0; i--) { const y = 92 + i * 11; const w = [31, 30, 27, 23, 17][i]; shell += path(`M${100 - w} ${y - 4} Q100 ${y - 14} ${100 + w} ${y - 4} L${100 + w - 2} ${y + 9} Q100 ${y + 18} ${100 - w + 2} ${y + 9} Z`, r.fill, OUT, 1.3) + line(`M${f(100 - w * 0.75)} ${y - 5} Q${f(100 - w * 0.3)} ${y - 10} 100 ${y - 10}`, light(c.skin, 0.55), 1.7, 'opacity="0.6"') }
  const tri = o.weapon === false ? '' : held('fork', r.R, { metal: light(c.metal, 0.1), wood: '#3a2c20' }, 4, 0.8) + fistOver(r, c.skin, 8)
  const head = both(line(`M94 48 Q80 30 ${f(70 + 4 * wave(ph))} 14`, OUT, 3.4) + line(`M94 48 Q80 30 ${f(70 + 4 * wave(ph))} 14`, c.skin, 1.8) + path(taper([[93, 48], [84, 42], [84, 32], [94, 30]], 7, 1.4), c.horn, OUT, 1)) + head3([[100, 42, 7], [100, 49, 16], [100, 61, 18], [100, 74, 13], [100, 82, 6]], r.round) + both(`<ellipse cx="86" cy="56" rx="8.4" ry="10" transform="rotate(20 86 56)" fill="${c.glow}" stroke="${OUT}" stroke-width="1.3"/>` + line('M80 52 l10 10 M80 58 l7 7 M84 48 l9 10 M91 50 l-10 12 M88 47 l-9 11', dark(c.glow, 0.5), 0.7, 'opacity="0.7"') + '<ellipse cx="83.6" cy="51.6" rx="2.4" ry="3" fill="#fff" opacity="0.6"/>')
  const b = legsOf(r.legs) + low + r.arms + tri + backOf(r.torso, 0.56)
  return centred({ defs: r.defs + G, under, body: b + backOf(shell, 0.56) + headOn(head), shadow: b + headOn(head) })
}

// ------------------------------------------------------------------ the great fire demon

export function drawBalor(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'ba'
  const r = rig({ id, skin: c.skin, ph, w: 44, hip: 22, end: 134, hand: [42, 58], elbow: 12, arm: [27, 18], claw: c.horn, nails: 15, leg: 23 })
  const wg = wings(`${id}w`, c.wing, dark(c.skin, 0.3), c.horn, ph, 1.02, false)
  const flames = o.flames !== false
  let under = ''
  let mane = ''
  if (flames) {
    under = `<circle cx="100" cy="100" r="${f(90 + 4 * wave(ph))}" fill="url(#${id}G)" opacity="0.55"/>`
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; const L = 58 + 12 * wave(ph * 2, i * 0.27) + (i % 3) * 5; under += path(taper([[100 + Math.cos(a) * 34, 106 + Math.sin(a) * 32], [100 + Math.cos(a + 0.14) * 46, 106 + Math.sin(a + 0.14) * 44], [100 + Math.cos(a - 0.1) * (L - 6), 106 + Math.sin(a - 0.1) * (L - 6)], [100 + Math.cos(a) * L, 106 + Math.sin(a) * L]], 15, 1), i % 2 ? c.fire : c.core, 'none', 0, 'opacity="0.8"') }
    for (const [k, L] of [[-3, 20], [3, 20], [-2, 30], [2, 30], [-1, 40], [1, 40], [0, 46]] as const) { const q = 4 * wave(ph * 2, k * 0.23); mane += path(taper([[100 + k * 5, 62], [100 + k * 8 + q, 66 + L * 0.4], [100 + k * 7 - q, 68 + L * 0.7], [100 + k * 6 + q, 68 + L]], 13, 1), k % 2 ? c.fire : c.core, dark(c.fire, 0.5), 1) }
  }
  const cracks = line('M74 92 L86 100 L80 112 L92 124 M126 92 L114 102 L120 114 L108 126 M58 88 L48 80 L46 70 M142 88 L152 80 L154 70', c.fire, 3, 'opacity="0.9"') + line('M74 92 L86 100 L80 112 L92 124 M126 92 L114 102 L120 114 L108 126 M58 88 L48 80 L46 70 M142 88 L152 80 L154 70', c.core, 1.1)
  let arms = ''
  if (o.weapons !== false) {
    arms = gripped(r, 6, 0.8, path('M-7 -12 L-9 -30 L-4 -34 L-9 -50 L-3 -54 L0 -76 L5 -54 L9 -46 L4 -32 L8 -26 L7 -12 Z', c.blade, OUT, 1.5) + line('M0 -14 L0 -62', c.core, 2.4) + path('M-18 -14 Q0 -20 18 -14 L20 -5 Q0 -12 -20 -5 Z', c.horn, OUT, 1.3) + line('M0 -6 L0 14', OUT, 8)) + fistOver(r, c.skin, 12)
    const q = 10 * wave(ph, 0.3)
    const [a, b] = r.L
    const whip = `M${f(a)} ${f(b - 2)} C${f(a - 16)} ${f(b - 40)} ${f(a - 44 + q)} ${f(b - 20)} ${f(a - 26)} ${f(b + 18)} S${f(a - 40 + q)} ${f(b + 76)} ${f(a - 18 + q)} ${f(b + 108)}`
    arms += line(whip, dark(c.fire, 0.5), 7.6) + line(whip, c.fire, 5) + line(whip, c.core, 1.8) + `<ellipse cx="${f(a)}" cy="${f(b)}" rx="12" ry="10.4" fill="${r.round}" stroke="${OUT}" stroke-width="1.3"/>`
  }
  const head = hornPair([[86, 58], [54, 62], [42, 40], [60, 18]], 14, c.horn) + both(path('M84 66 L68 62 L82 75 Z', c.skin, OUT, 1.1)) + head3([[100, 34, 10], [100, 41, 15], [100, 53, 18], [100, 66, 19], [100, 79, 9]], r.round) + mane + path(`M89 41 Q100 ${f(31 - wave(ph))} 111 41 Q100 47 89 41 Z`, c.core, OUT, 1.1) + [92, 96, 100, 104, 108].map((x) => path(`M${x - 1.7} ${f(39 + Math.abs(x - 100) * 0.18)} l1.7 5 l1.7 -5 Z`, '#f8f0dc', OUT, 0.5)).join('') + glare(90, 51, 2.8, c.core, c.skin)
  const b = wg + legsOf(r.legs) + r.arms + backOf(r.torso)
  return centred({ defs: r.defs + wingGrad(`${id}w`, c.wing) + glow(`${id}G`, c.fire), under, body: b + backOf((flames ? cracks : '') + spine(c.horn, 92, 126, 5, 6)) + arms + headOn(head), shadow: b + arms + headOn(head) })
}
