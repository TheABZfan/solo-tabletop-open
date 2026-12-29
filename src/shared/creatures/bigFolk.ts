/**
 * Giants, trolls, yetis and mummies seen from above. Giants are people grown huge, in their own kit; trolls and yetis
 * stand on the shared monster body (rig.ts). Giants, trolls and yetis on their feet are drawn in standing.ts; what is
 * here is how they lie on the ground, at full length. All original.
 */

import { backOf, centred, headOn, legsOf, moved } from './upright'
import { OUT, both, dark, emberEye, eye, f, light, line, path, shaggy, taper, wave, type Colors, type Drawn, type Opts } from './kit'
import { at, furPoints, furStrokes, rng, tube } from './furKit'
import { armBands, held, hornPair, onHands, rig, st3 } from './rig'
import { drawGiantUp, drawTrollUp, drawYetiUp } from './standing'
import { isLying } from './pose'
import { blot, vol } from './volume'

/** Hair seen from above: strands fanning out from the crown all round, ending ragged at the nape. */
function crop(col: string, n: number): string {
  let g = path(tube(st3([[100, 52, 10], [100, 57, 18], [100, 67, 22], [100, 77, 21], [100, 86, 15], [100, 91, 8]]), { jag: 3, seed: 3, from: 0.45, to: 1, per: 6 }), 'url(#giH)', OUT, 1.4)
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + 0.2; const L = Math.sin(a) > 0 ? 21 : 12; g += line(`M${f(100 + Math.cos(a) * 3)} ${f(66 + Math.sin(a) * 3)} Q${f(100 + Math.cos(a + 0.25) * L * 0.6)} ${f(66 + Math.sin(a + 0.25) * L * 0.6)} ${f(100 + Math.cos(a) * L * 0.9 + n * 0.5)} ${f(66 + Math.sin(a) * L)}`, i % 2 ? dark(col, 0.4) : light(col, 0.3), 1.3, 'opacity="0.7"') }
  return g + `<circle cx="100" cy="66" r="2" fill="${dark(col, 0.4)}" opacity="0.6"/>`
}

/** A giant: a hulking person in hides, scale or plate, weapon ahead, hair down the back and a beard over the chest. */
export function drawGiant(c: Colors, o: Opts, ph: number): Drawn {
  if (!isLying()) return drawGiantUp(c, o, ph)
  const w = String(o.weapon ?? 'club')
  const bones = o.preset === 'bone'
  const oni = /oni$/.test(String(o.preset))
  const metal = w === 'club' || w === 'boulder' ? '#8a8478' : c.weapon
  const plated = o.armour === true
  const r = rig({ id: 'gi', skin: c.skin, ph, w: 43, hip: 23, end: 134, hand: [40, 60], elbow: 12, arm: [26, 18], grip: 'fist', legs: 'none', muscle: bones ? 0.2 : 0.6 })
  const sleeve = `url(#giC)`
  const boot = path('M72 126 L95 128 L94 150 Q93 160 82 160 Q70 160 70 150 Z', dark(c.clothes, 0.45), OUT, 1.5) + path('M70 138 L95 139 L95 145 L70 144 Z', light(c.clothes, 0.15), OUT, 1.1)
  // on the ground the feet fall apart
  const boots = r.lying ? `<g transform="rotate(16 84 124)">${boot}</g><g transform="rotate(-24 116 124) translate(200 6) scale(-1 1)">${boot}</g>` : both(boot)
  // the coat: hides laced at the back, or scale, or plate, over the shared body
  const coatSt = st3([[100, 73, 27], [100, 81, 40], [100, 93, 43], [100, 108, 36], [100, 121, 30], [100, 134, 33], [100, 143, 30]])
  const jag = plated ? {} : { jag: o.cloak ? 0.6 : 3.4, seed: 8, from: 0.72, to: 1, per: 6 }
  const rd = rng(7)
  let coat = path(tube(coatSt, jag), sleeve, OUT, 1.7) + blot('gi', 'l', 80, 90, 24, 13) + blot('gi', 'd', 124, 104, 22, 24)
  if (plated) {
    for (let i = 4; i >= 0; i--) { const y = 92 + i * 9.4; const p = at(coatSt, 0.2 + i * 0.145, 1); const k = Math.abs(p[0] - 100) * 0.96; coat += path(`M${f(100 - k)} ${y - 3} Q100 ${y - 11} ${f(100 + k)} ${y - 3} L${f(100 + k - 1)} ${y + 7} Q100 ${y + 14} ${f(100 - k + 1)} ${y + 7} Z`, i % 2 ? 'url(#giM)' : sleeve, OUT, 1.2) + both(`<circle cx="${f(100 - k * 0.72)}" cy="${y}" r="1.8" fill="${light(metal, 0.4)}" stroke="${OUT}" stroke-width="0.6"/>`) }
  } else {
    coat += line('M100 84 L100 142', dark(c.clothes, 0.5), 1.6, 'opacity="0.7"') + path('M64 84 L72 80 L133 118 L131 126 Z', dark(c.clothes, 0.5), OUT, 1.1) + line('M68 84 L130 121', light(c.clothes, 0.35), 1, 'stroke-dasharray="3 2.4"') + both(line('M74 92 Q82 108 78 120 M88 122 Q84 132 86 142', dark(c.clothes, 0.5), 1.6, 'opacity="0.6"'))
    for (let i = 0; i < 14; i++) { const p = at(coatSt, 0.15 + rd() * 0.75, (rd() * 2 - 1) * 0.8); coat += line(`M${f(p[0])} ${f(p[1])} l${f((rd() - 0.5) * 3)} 5`, dark(c.clothes, 0.5), 1.2, 'opacity="0.55"') }
  }
  coat += path('M70 118 Q100 130 130 118 L131 126 Q100 138 69 126 Z', dark(c.clothes, 0.55), OUT, 1.2)
  // shoulders: layered plates, or a wrap of fur
  const pads = plated ? both([0, 1, 2].map((i) => path(`M${f(80 - i * 2)} ${f(76 + i * 3)} Q${f(58 - i * 3)} ${f(70 + i * 3)} ${f(50 - i * 2)} ${f(90 + i * 4)} Q${f(56 - i)} ${f(102 + i * 3)} ${f(70 - i)} ${f(98 + i * 3)} Z`, 'url(#giM)', OUT, 1.3)).reverse().join('') + path('M60 78 L52 66 L68 74 Z', light(metal, 0.3), OUT, 1)) : ''
  const furCol = light(c.hair, 0.12)
  const ruffSt = st3([[62, 88, 8], [80, 82, 12], [100, 80, 13], [120, 82, 12], [138, 88, 8]])
  const ruff = !plated && (o.cloak || o.helm) ? path(tube(ruffSt, { jag: 3.4, seed: 5, per: 6 }), furCol, OUT, 1.4) + furStrokes(furPoints(ruffSt, 40, 4), 7, dark(furCol, 0.45), 1.2, 0.6) : ''
  const v = 3 * wave(ph, 0.2)
  const cape = o.cloak ? path(`M64 86 Q100 78 136 86 Q146 126 ${f(140 + v)} 176 Q124 170 112 178 Q100 170 ${f(88 + v * 0.5)} 178 Q74 170 ${f(60 + v)} 176 Q54 126 64 86 Z`, 'url(#giC)', OUT, 1.7) + line(`M80 96 Q76 134 ${f(76 + v)} 170 M100 96 L${f(100 + v)} 170 M120 96 Q124 134 ${f(124 + v)} 170`, dark(c.clothes, 0.5), 2, 'opacity="0.6"') + line(`M88 100 Q86 134 ${f(87 + v)} 168`, light(c.clothes, 0.5), 1.6, 'opacity="0.5"') : ''
  // the head: hair over the crown, a face just showing at the front, a beard spilling ahead of it
  const n = 1.2 * wave(ph, 0.3)
  const hst = st3([[100, 44, 9], [100, 51, 17], [100, 63, 20], [100, 75, 17], [100, 84, 8]])
  const headOf = (plain: boolean): string => {
    let head = ''
    const beard = plain || o.beard === false || bones ? '' : [-3, 3, -2, 2, -1, 1, 0].map((k) => path(taper([[100 + k * 4.4, 54], [100 + k * 5 + n, 42], [100 + k * 4 - n, 32], [100 + k * 2.6 + n, 28 + Math.abs(k) * 3.4]], 10, 2), k % 2 ? c.hair : light(c.hair, 0.16), OUT, 1)).join('')
    if (bones) head = path(tube(hst), r.round, OUT, 1.6) + both(`<ellipse cx="91.6" cy="54" rx="5" ry="4.4" fill="#14100c"/>` + emberEye(91.6, 54, 1.8, '#7aff9a')) + path('M98 46 L100 42 L102 46 Z', '#14100c', 'none', 0) + line('M90 44 L110 44 M93 41 v5 M97 40 v5 M103 40 v5 M107 41 v5', '#14100c', 1.3) + line('M104 62 L98 70 L103 76', dark(c.skin, 0.5), 1.4)
    else {
      head = beard + both(`<ellipse cx="80" cy="60" rx="4.4" ry="6" fill="${c.skin}" stroke="${OUT}" stroke-width="1.1"/>`) + path(tube(hst), r.round, OUT, 1.6) + path(`M96.4 52 Q97 43 100 41 Q103 43 103.6 52 Z`, light(c.skin, 0.15), OUT, 1) + (o.eye ? eye(100, 48, 5, 3.4, '#e8c040', false) : '') + both((o.eye ? '' : eye(92, 50, 2.8, 2, oni ? '#ffd23a' : '#f4f0e4', false)) + line('M86.6 48.4 L96.4 47.6', o.preset === 'stone' ? dark(c.skin, 0.5) : c.hair, 3)) + (oni ? both(path(taper([[93, 44], [90, 40], [90, 35], [93, 30]], 4.4, 1), '#f0e8d4', OUT, 0.8)) : '')
      if (o.preset === 'stone') head += line('M92 62 L100 70 L97 78 M108 60 L104 68', dark(c.skin, 0.45), 1.4)
      else if (!o.flame && !plain) head += crop(c.hair, n)
    }
    if (oni) head += hornPair([[88, 54], [76, 48], [72, 36], [80, 24]], 8, '#e8dcc0')
    if (o.flame) for (const [k, L] of [[-3, 20], [3, 20], [-2, 32], [2, 32], [-1, 42], [1, 42], [0, 50]] as const) { const q = 4 * wave(ph * 2, k * 0.21); head += path(taper([[100 + k * 5, 56], [100 + k * 8 + q, 60 + L * 0.4], [100 + k * 7 - q, 62 + L * 0.7], [100 + k * 5 + q, 62 + L]], 13, 1), k % 2 ? c.hair : light(c.hair, 0.35), dark(c.hair, 0.6), 1) }
    if (o.helm) head += hornPair([[84, 60], [62, 62], [52, 46], [62, 28]], 12, '#e8dcc0') + path(tube(st3([[100, 50, 12], [100, 56, 19], [100, 68, 21], [100, 79, 16], [100, 86, 6]])), 'url(#giM)', OUT, 1.5) + path('M97 46 L103 46 L104 84 L96 84 Z', light(metal, 0.25), OUT, 1) + both(`<circle cx="86" cy="68" r="1.8" fill="${light(metal, 0.4)}" stroke="${OUT}" stroke-width="0.6"/>`)
    return head
  }
  let head = headOf(false)
  if (o.heads === 'two') head = `<g transform="translate(124 68) rotate(20) scale(0.84) translate(-100 -66)">${headOf(true)}</g><g transform="translate(77 68) rotate(-14) scale(0.88) translate(-100 -66)">${head}</g>`
  // what it carries, gripped ahead
  const [hx, hy] = r.R
  const grip = r.lying ? '' : `<ellipse cx="${hx}" cy="${f(hy)}" rx="13" ry="11.4" fill="${r.round}" stroke="${OUT}" stroke-width="1.4"/>` + line(`M${hx - 6} ${f(hy - 8)} l0.6 6 M${hx} ${f(hy - 9.4)} l0 6 M${hx + 6} ${f(hy - 8)} l-0.6 6`, dark(c.skin, 0.5), 1.6)
  let arm2 = ''
  if (w === 'boulder') {
    const [bx, by] = r.lying ? [164, 54] : [hx - 4, hy - 26]
    arm2 = path(shaggy(bx, by, 25, 23, 6, 0.12, 2), 'url(#giW)', OUT, 1.8) + line(`M${f(bx)} ${f(by - 2)} l10 -8 M${f(bx)} ${f(by - 2)} l-7 10 M${f(bx)} ${f(by - 2)} l13 7`, dark(c.weapon, 0.5), 1.6) + grip
  }
  else if (w !== 'none') arm2 = held(w === 'hammer' ? 'mace' : w, [hx, hy], { metal, wood: w === 'club' ? c.weapon : '#5a3a22', trim: light(c.clothes, 0.3) }, 5, 0.84) + grip
  const bracers = armBands(r, 0.48, 0.71, plated ? 'url(#giM)' : dark(c.clothes, 0.3))
  return {
    defs: r.defs + vol('giC', c.clothes, 57, 143) + `<radialGradient id="giM" cx="40%" cy="30%"><stop offset="0" stop-color="${light(metal, 0.5)}"/><stop offset="0.6" stop-color="${metal}"/><stop offset="1" stop-color="${dark(metal, 0.4)}"/></radialGradient><radialGradient id="giW" cx="38%" cy="30%"><stop offset="0" stop-color="${light(c.weapon, 0.4)}"/><stop offset="1" stop-color="${dark(c.weapon, 0.3)}"/></radialGradient><radialGradient id="giH" cx="42%" cy="25%"><stop offset="0" stop-color="${light(c.hair, 0.3)}"/><stop offset="1" stop-color="${dark(c.hair, 0.2)}"/></radialGradient>`,
    body: boots + r.arms + bracers + coat + pads + cape + ruff + arm2 + head,
    shadow: boots + r.arms + coat + cape + arm2 + head
  }
}

/** A troll: long raking arms, a hunched warty back, a mane of rank hair and a great crooked nose. */
export function drawTroll(c: Colors, o: Opts, ph: number): Drawn {
  if (!isLying()) return drawTrollUp(c, o, ph)
  const r = rig({ id: 'tr', skin: c.skin, ph, w: 36, hip: 17, end: 140, hand: [40, 42], elbow: 18, arm: [21, 13], claw: c.claw, nails: 22, leg: 19 })
  const rd = rng(5)
  let warts = ''
  for (let i = 0; i < 20; i++) { const p = at(r.st, 0.1 + rd() * 0.8, (rd() * 2 - 1) * 0.84); const q = 1.6 + rd() * 2.6; warts += `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(q)}" fill="${c.wart}" stroke="${dark(c.wart, 0.5)}" stroke-width="0.8"/><circle cx="${f(p[0] - q * 0.3)}" cy="${f(p[1] - q * 0.3)}" r="${f(q * 0.35)}" fill="${light(c.wart, 0.45)}"/>` }
  const spine = [0, 1, 2, 3, 4, 5].map((i) => path(`M${f(96.4)} ${f(88 + i * 8)} L100 ${f(98 + i * 8.4)} L103.6 ${f(88 + i * 8)} L100 ${f(85 + i * 8)} Z`, dark(c.skin, 0.25), OUT, 0.8)).join('')
  const cloth = o.cloth === false ? '' : path('M80 122 Q100 132 120 122 L126 142 L117 137 L110 150 L102 139 L93 151 L87 138 L75 143 Z', c.cloth, OUT, 1.3) + line('M80 124 Q100 135 120 124', dark(c.cloth, 0.45), 2.4)
  const n = 1.4 * wave(ph, 0.3)
  const mane = o.hair === false ? '' : (() => { let g = ''; for (let i = 0; i < 17; i++) { const a = -0.3 + (i / 16) * (Math.PI + 0.6); const L = 24 + (i % 3) * 5; g += path(taper([[100 + Math.cos(a) * 11, 66 + Math.sin(a) * 8], [100 + Math.cos(a) * 19, 68 + Math.sin(a) * 18], [100 + Math.cos(a) * 22 + n, 70 + Math.sin(a) * L], [100 + Math.cos(a) * 25 + n * 2, 70 + Math.sin(a) * (L + 9)]], 7, 1), i % 2 ? c.hair : light(c.hair, 0.18), OUT, 0.8) } return g })()
  const ears = both(path(`M86 60 Q70 52 58 58 Q70 66 86 68 Z`, r.round, OUT, 1.2) + line('M82 62 L68 59', dark(c.skin, 0.5), 1.4))
  const head = ears + path(tube(st3([[100, 40, 10], [100, 46, 16], [100, 57, 18], [100, 68, 16], [100, 78, 8]])), r.round, OUT, 1.6) + both(path('M92 42 L88.6 32 L96 40 Z', '#e8dcc0', OUT, 0.8) + eye(91, 50, 3.4, 2.8, c.eye, false) + line('M85 47 L96 48.4', dark(c.skin, 0.55), 2.8)) + path(`M96 52 Q94 38 ${f(97 + n)} 26 Q101 22 ${f(104 + n)} 27 Q106 40 104 52 Q100 56 96 52 Z`, r.round, OUT, 1.3) + `<circle cx="${f(98 + n)}" cy="29" r="1.3" fill="${c.wart}"/>` + (o.hair === false ? '' : path('M88 60 Q100 52 112 60 Q112 74 100 78 Q88 74 88 60 Z', c.hair, OUT, 1.1) + line('M94 60 L92 74 M100 57 L100 76 M106 60 L108 74', light(c.hair, 0.3), 1.2))
  return { defs: r.defs, body: r.legs + r.arms + r.torso + warts + spine + cloth + mane + head, shadow: r.legs + r.arms + r.torso + head }
}

/** A yeti: a mountain of white fur, blue-black face and palms, icy eyes. */
export function drawYeti(c: Colors, o: Opts, ph: number): Drawn {
  if (!isLying()) return drawYetiUp(c, o, ph)
  const r = rig({ id: 'ye', skin: c.fur, ph, w: 45, hip: 26, end: 142, hand: [40, 46], elbow: 12, arm: [30, 21], claw: c.claw, nails: 15, leg: 26, fur: c.shade })
  const palm = onHands(r, [40, 44], `<ellipse cx="40" cy="${f(43)}" rx="11" ry="9" fill="${c.skin}" stroke="${OUT}" stroke-width="1.1"/><ellipse cx="37" cy="40" rx="4" ry="3" fill="${light(c.skin, 0.35)}" opacity="0.6"/>`)
  const hst = st3([[100, 38, 10], [100, 45, 20], [100, 58, 25], [100, 72, 23], [100, 86, 10]])
  const head = (o.horns === true ? hornPair([[84, 60], [64, 60], [56, 44], [66, 28]], 11, c.horn) : '') + path(tube(hst, { jag: 4, seed: 4, from: 0.2, to: 1, per: 6 }), 'url(#yeR)', OUT, 1.6) + furStrokes(furPoints(hst, 40, 3, { fan: 1.2, from: 0.35 }), 8, c.shade, 1.2, 0.6) + path('M84 52 Q86 37 100 35 Q114 37 116 52 Q100 60 84 52 Z', c.skin, OUT, 1.3) + both(emberEye(91.6, 46.6, 2.3, c.eye) + line('M85 43 L97 44.4', dark(c.skin, 0.5), 2.6) + (o.tusks === true ? path(taper([[93, 38], [88, 35], [87, 29], [91, 23]], 5, 1), c.horn, OUT, 0.9) : '') + `<ellipse cx="97.6" cy="38" rx="1.3" ry="1" fill="${OUT}"/>`)
  return { defs: r.defs, body: r.legs + r.arms + palm + r.torso + head, shadow: r.legs + r.arms + r.torso + head }
}

/** A mummy: wound in linen, one end trailing; a lord wears the striped headcloth and a gold collar. */
export function drawMummy(c: Colors, o: Opts, ph: number): Drawn {
  const lord = o.lord === true
  const r = rig({ id: 'mu', skin: c.wraps, ph, w: 33, hip: 17, end: 138, hand: [52, 46], elbow: 8, arm: [19, 13], grip: 'fist', legs: 'foot', leg: 19, muscle: 0 })
  const wrap = (y: number, w: number, k: number): string => line(`M${f(100 - w)} ${f(y + k)} Q100 ${f(y - k * 1.4)} ${f(100 + w)} ${f(y - k)}`, dark(c.wraps, 0.45), 1.5, 'opacity="0.7"') + line(`M${f(100 - w)} ${f(y + k + 1.6)} Q100 ${f(y - k * 1.4 + 1.6)} ${f(100 + w)} ${f(y - k + 1.6)}`, light(c.wraps, 0.5), 0.9, 'opacity="0.7"')
  let bands = ''
  for (let i = 0; i < 8; i++) { const p = at(r.st, 0.06 + i * 0.105, 1); bands += wrap(p[1], Math.abs(p[0] - 100) * 0.97, i % 2 ? 4 : -4) }
  const limbs = [-1, 1].map((s) => [0.26, 0.4, 0.54, 0.68, 0.82].map((t, i) => { const a = r.arm(s, t); const b = r.arm(s, t + (i % 2 ? 0.07 : -0.05)); return line(`M${f(a.p[0] - a.dir[1] * a.half)} ${f(a.p[1] + a.dir[0] * a.half)} L${f(b.p[0] + b.dir[1] * b.half)} ${f(b.p[1] - b.dir[0] * b.half)}`, dark(c.wraps, 0.45), 1.4, 'opacity="0.65"') }).join('')).join('')
  const v = 6 * wave(ph, 0.2)
  const loose = o.loose === false ? '' : path(taper(r.lying ? [[118, 122], [134, 136 + v * 0.4], [128 + v, 152], [142 + v, 172]] : [[118, 126], [128, 134 + v * 0.4], [122 + v, 146], [132 + v, 158]], 8, 5), c.wraps, OUT, 1.2) + path(taper([[44, 58], [32, 70], [34 + v * 0.6, 84], [24 + v, 98]], 6, 4), c.wraps, OUT, 1.1)
  const hst = st3([[100, 44, 8], [100, 51, 15], [100, 63, 18], [100, 75, 15], [100, 83, 7]])
  const face = path('M86 57 Q100 49 114 57 L113 62 Q100 55 87 62 Z', '#1a130c', OUT, 0.8) + both(emberEye(93, 57.4, 2.4, c.eye))
  const headWraps = [0, 1, 2, 3].map((i) => wrap(65 + i * 5, 17 - i * 1.8, i % 2 ? 2.6 : -2.6)).join('')
  const gold = lord || o.amulet === true ? path('M70 80 Q100 106 130 80 L126 74 Q100 94 74 74 Z', c.gold, OUT, 1.3) + [-20, -12, -4, 4, 12, 20].map((x) => `<circle cx="${100 + x}" cy="${f(92 - (x * x) / 52)}" r="2.4" fill="${x % 8 ? c.cloth : c.eye}" stroke="${OUT}" stroke-width="0.6"/>`).join('') : ''
  const cloth = lord ? path('M100 40 Q122 44 124 66 L132 100 L116 96 Q100 104 84 96 L68 100 L76 66 Q78 44 100 40 Z', c.gold, OUT, 1.5) + [0, 1, 2, 3, 4, 5].map((i) => line(`M${f(80 - i * 1.6)} ${58 + i * 7.6} Q100 ${50 + i * 9} ${f(120 + i * 1.6)} ${58 + i * 7.6}`, c.cloth, 3.6)).join('') + path('M96 38 Q94 28 100 24 Q106 28 104 38 Z', c.gold, OUT, 1.1) + `<circle cx="100" cy="30" r="2" fill="${c.eye}"/>` : ''
  const head = lord ? cloth + path('M85 56 Q88 43 100 42 Q112 43 115 56 Q100 62 85 56 Z', c.wraps, OUT, 1.2) + face : path(tube(hst), r.round, OUT, 1.5) + headWraps + face
  const low = legsOf(r.legs) + r.arms
  const top = lord ? headOn(head, { mid: 70, drop: 18, r: 24, k: 0.7 }) : headOn(head, { r: 18 })
  return centred({ defs: r.defs, body: moved(loose, -24) + low + limbs + backOf(r.torso + bands) + moved(gold, 12) + top, shadow: low + backOf(r.torso) + top })
}

