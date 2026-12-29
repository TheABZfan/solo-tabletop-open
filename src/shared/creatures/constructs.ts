/**
 * Made things that move, seen from above: golems (stone, iron, clay, flesh, wood), gargoyles, scarecrows, clockwork
 * cubes and spheres, and household things come alive (a sword, a broom, a rug, a chest with teeth). All original.
 */

import { backOf, centred, headOn, legsOf, moved } from './upright'
import { isLying } from './pose'
import { OUT, batWing, both, dark, f, glow, light, line, mirror, path, radial, shaggy, taper, wave, wingGrad, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { rng, tube, type Station } from './furKit'
import { blot, grow, soft, vol } from './volume'

const S = (p: [number, number, number][]): Station[] => p
const spark = (x: number, y: number, r: number, col: string): string => `<circle cx="${x}" cy="${y}" r="${f(r * 2.3)}" fill="${col}" opacity="0.3"/><circle cx="${x}" cy="${y}" r="${r}" fill="${col}" stroke="${OUT}" stroke-width="0.7"/>`
/** A block with a lit top edge. */
const block = (d: string, fill: string, w = 1.5): string => path(d, fill, OUT, w)
const cracks = (d: string, c: string): string => line(d, dark(c, 0.55), 1.5, 'opacity="0.75"') + `<g transform="translate(0.9 1.1)">${line(d, light(c, 0.4), 0.8, 'opacity="0.55"')}</g>`

/** A golem: a hulking maker's figure with fists like mauls. */
function golem(c: Colors, o: Opts, ph: number): Drawn {
  const sw = 3 * wave(ph)
  const kind = String(o.kind)
  const g = 'url(#gob)'
  const boxy = kind === 'stone' || kind === 'iron'
  const fist = (s: number): string =>
    boxy
      ? block(`M34 ${f(38 + s)} L58 ${f(36 + s)} L62 ${f(46 + s)} L60 ${f(64 + s)} L36 ${f(66 + s)} L31 ${f(54 + s)} Z`, g) + line(`M42 ${f(37.6 + s)} l0.6 10 M50 ${f(37 + s)} l0.6 10`, dark(c.body, 0.5), 1.6)
      : path(shaggy(46, 52 + s, 15.5, 14.5, 9, 0.04, 2), g, OUT, 1.5) + line(`M38 ${f(41 + s)} l1.4 8 M46 ${f(38.6 + s)} l0.4 9 M54 ${f(41 + s)} l-1 8`, dark(c.body, 0.5), 1.6)
  const arm = (s: number): string => path(taper([[72, 96], [42, 100], [32, 84], [44, 60 + s]], 26, 21), g, OUT, 1.5) + (kind === 'iron' ? `<ellipse cx="39" cy="84" rx="13" ry="6.4" transform="rotate(-20 39 84)" fill="${c.trim}" stroke="${OUT}" stroke-width="1.1"/>` : kind === 'flesh' ? line('M30 84 L50 88 M33 80 l-1 7 M38 81 l-1 7 M43 82 l-1 8', dark(c.body, 0.6), 1.3) : '') + fist(s)
  const feet = both(boxy ? block(`M72 128 L94 128 L94 150 L70 150 Z`, dark(c.body, 0.2)) : `<ellipse cx="82" cy="138" rx="13" ry="14" fill="${dark(c.body, 0.2)}" stroke="${OUT}" stroke-width="1.4"/>`)
  const torsoD = boxy ? 'M60 92 L72 78 L128 78 L140 92 L138 112 L126 128 L74 128 L62 112 Z' : tube(S([[100, 74, 24], [100, 84, 41], [100, 98, 43], [100, 114, 34], [100, 128, 24], [100, 134, 10]]), kind === 'wood' ? { jag: 1.4, seed: 4 } : {})
  let on = blot('go', 'l', 82, 90, 24, 13) + blot('go', 'd', 124, 108, 20, 20)
  if (kind === 'stone') on += cracks('M74 92 L88 98 L84 110 L92 122 M118 84 L112 96 L124 104 L120 116', c.body) + path('M62 94 Q70 84 80 88 Q74 98 66 104 Z M122 124 Q128 112 136 112 L126 127 Z', c.trim, 'none', 0, 'opacity="0.85"') + line('M92 88 h16 v14 h-16 Z M96 92 v6 M100 92 v6 M104 92 v6', c.eye, 1.7, 'opacity="0.9"')
  if (kind === 'iron') on += line('M100 79 L100 128 M66 104 L134 104', dark(c.body, 0.55), 1.8) + [[70, 88], [82, 83], [118, 83], [130, 88], [70, 112], [80, 122], [120, 122], [130, 112], [94, 98], [106, 98]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.3" fill="${light(c.trim, 0.2)}" stroke="${OUT}" stroke-width="0.7"/>`).join('') + both(`<rect x="82" y="110" width="7" height="13" rx="2" fill="#14100c" stroke="${OUT}" stroke-width="0.9"/><rect x="83.6" y="112" width="3.8" height="9" fill="${c.eye}" opacity="0.85"/>`)
  if (kind === 'clay') on += line('M70 90 Q100 104 130 90 M72 106 Q100 118 128 106', dark(c.body, 0.35), 2, 'opacity="0.5"') + [[80, 98], [116, 112], [96, 122], [122, 96]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="3.4" fill="${dark(c.body, 0.25)}" opacity="0.5"/>`).join('') + path('M96 86 l8 0 l-2 6 l4 0 l-8 12 l2 -8 l-5 0 Z', c.eye, OUT, 0.8)
  if (kind === 'flesh') on += path('M100 75 L134 82 L140 104 L120 124 L104 118 Z', c.trim, 'none', 0, 'opacity="0.7"') + line('M100 75 Q108 96 104 118 M104 118 L122 124', dark(c.body, 0.6), 1.8) + line('M99 82 l8 -2 M101 90 l8 -2 M103 98 l8 -1 M102 106 l8 0 M101 113 l7 2 M108 116 l-1 7 M115 118 l-2 7', dark(c.body, 0.65), 1.5) + both(`<circle cx="70" cy="86" r="4" fill="#8a8e94" stroke="${OUT}" stroke-width="1"/>`)
  if (kind === 'wood') on += line('M70 88 Q100 98 130 88 M68 100 Q100 110 132 100 M74 114 Q100 122 126 114', dark(c.body, 0.45), 1.6, 'opacity="0.65"') + `<ellipse cx="84" cy="104" rx="5" ry="3.6" fill="none" stroke="${dark(c.body, 0.5)}" stroke-width="1.4"/>` + path('M120 78 q8 -8 14 -2 q-2 8 -12 8 Z', '#5a8a3a', OUT, 0.9)
  const nod = 1.2 * wave(ph, 0.3)
  // on its feet the face is at the front edge of the head, and the mouth is out of sight below it
  const up = !isLying()
  const [sy, sw2] = up ? [57.5 + nod, 10] : [65 + nod, 12]
  const ey = (up ? 60 : 64) + nod
  const head = boxy
    ? block(`M86 ${f(62 + nod)} L90 ${f(54 + nod)} L110 ${f(54 + nod)} L114 ${f(62 + nod)} L115 84 L108 92 L92 92 L85 84 Z`, 'url(#goh)') + (kind === 'iron' ? path(`M97 ${f(54 + nod)} L100 ${f(46 + nod)} L103 ${f(54 + nod)} L102 90 L98 90 Z`, c.trim, OUT, 1) : cracks('M94 88 L98 78 L92 70', c.body)) + line(`M${100 - sw2} ${f(sy)} L${100 + sw2} ${f(sy)}`, '#14100c', 5) + spark(94, sy - 0.4, 2.2, c.eye) + spark(106, sy - 0.4, 2.2, c.eye)
    : path(tube(S([[100, 56 + nod, 8], [100, 62 + nod, 14], [100, 74, 17], [100, 86, 14], [100, 92, 6]])), 'url(#goh)', OUT, 1.5) + spark(93.4, ey, 2.4, c.eye) + spark(106.6, ey, 2.4, c.eye) + (kind === 'flesh' ? (up ? '' : line('M88 80 Q100 74 112 80 M92 82 l1 -6 M98 79 l0 -6 M104 79 l0 -6 M109 81 l-1 -6', dark(c.body, 0.65), 1.4)) + path('M104 86 Q114 84 114 74 Q108 70 102 78 Z', '#2a211c', OUT, 0.8) : kind === 'wood' ? line('M100 72 L100 90 M94 74 Q92 82 95 88 M106 74 Q108 82 105 88', dark(c.body, 0.5), 1.3) + path(taper([[92, 62], [86, 54], [86, 48], [80, 42]], 5, 1.2), c.body, OUT, 1) + path(taper([[108, 62], [115, 55], [114, 48], [119, 43]], 5, 1.2), c.body, OUT, 1) : up ? '' : line('M92 72 Q100 76 108 72', dark(c.body, 0.45), 1.8))
  const low = legsOf(feet) + arm(sw) + mirror(arm(-sw))
  const top = headOn(head, { mid: 73, drop: 17, r: 18 })
  return centred({ defs: vol('gob', c.body, 48, 152) + radial('goh', light(c.body, 0.08), { lift: 0.3 }) + soft('go'), body: low + backOf(path(torsoD, g, OUT, 1.7) + on, 0.88) + top, shadow: low + backOf(path(torsoD, g, OUT, 1.7), 0.88) + top }, 20)
}

/** A gargoyle: a crouching horned thing of carved stone, wings half spread. */
function gargoyle(c: Colors, ph: number): Drawn {
  const sw = 2.4 * wave(ph)
  const fl = 3 * wave(ph)
  const wing = batWing({ shoulder: [88, 92], wrist: [46, 72 + fl], tips: [[10, 90 + fl], [16, 116 + fl], [34, 136 + fl], [60, 138 + fl * 0.6]], root: [88, 118], membrane: dark(c.body, 0.12), bone: light(c.body, 0.12), claw: '#d8d0c0', id: 'gww' })
  const arm = path(taper([[78, 90], [58, 88], [52, 72], [62, 52 + sw]], 17, 11), 'url(#gob)', OUT, 1.4) + `<ellipse cx="62" cy="${f(50 + sw)}" rx="8" ry="7" fill="url(#gob)" stroke="${OUT}" stroke-width="1.2"/>` + [-0.8, -0.25, 0.3, 0.8].map((a) => path(taper([[62 + a * 7, 46 + sw], [62 + a * 10, 41 + sw], [62 + a * 12, 37 + sw], [62 + a * 11, 30 + sw]], 4.4, 0.8), '#d8d0c0', OUT, 0.7)).join('')
  const leg = path(taper([[88, 122], [66, 122], [62, 138], [76, 148]], 20, 10), 'url(#gob)', OUT, 1.4) + [-0.7, 0, 0.7].map((a) => path(taper([[77 + a * 6, 148], [77 + a * 9, 153], [77 + a * 10, 156], [77 + a * 10, 161]], 4.4, 0.8), '#d8d0c0', OUT, 0.7)).join('')
  const tail = path(taper([[100, 130], [102 + sw, 148], [112 + sw * 2, 160], [106 + sw * 3, 178]], 11, 3), 'url(#gob)', OUT, 1.3) + path(`M${f(106 + sw * 3)} 173 l-7 10 l7 11 l7 -11 Z`, dark(c.body, 0.1), OUT, 1)
  const torso = path(tube(S([[100, 74, 20], [100, 84, 31], [100, 98, 31], [100, 112, 23], [100, 128, 19], [100, 136, 8]])), 'url(#gob)', OUT, 1.6) + blot('go', 'l', 86, 90, 18, 12) + cracks('M80 92 L92 100 L88 112 M116 84 L112 94 L122 102 M104 116 L98 126', c.body) + [0, 1, 2, 3, 4].map((i) => `<path d="M${f(96.4 + i * 0.3)} ${94 + i * 8} L100 ${f(103 + i * 8)} L${f(103.6 - i * 0.3)} ${94 + i * 8} Z" fill="${light(c.body, 0.25)}" stroke="${OUT}" stroke-width="0.8"/>`).join('') + path('M72 88 Q78 80 86 84 Q80 92 74 96 Z', c.trim, 'none', 0, 'opacity="0.8"')
  const head = both(path(taper([[91, 68], [78, 62], [74, 50], [82, 38]], 8, 1.4), light(c.body, 0.2), OUT, 1.1) + path('M86 72 L74 66 L84 80 Z', c.body, OUT, 1)) + path(tube(S([[100, 48, 7], [100, 54, 11], [100, 64, 15], [100, 76, 14], [100, 84, 6]])), 'url(#goh)', OUT, 1.5) + both(spark(92.6, 60, 2.4, c.eye) + path(`M95 49 L93.6 42 L97.4 47 Z`, '#f0e8d4', OUT, 0.6) + line('M86.6 56 L96 58.4', dark(c.body, 0.5), 2.2)) + both(`<ellipse cx="97.6" cy="50.6" rx="1" ry="1.3" fill="${OUT}"/>`)
  const low = moved(tail, -20) + both(wing) + legsOf(both(leg)) + both(arm) + backOf(torso)
  const top = headOn(head, { r: 16 })
  return centred({ defs: vol('gob', c.body, 52, 148) + radial('goh', light(c.body, 0.08), { lift: 0.3 }) + soft('go') + wingGrad('gww', dark(c.body, 0.12)), body: low + top, shadow: low + top })
}

/** A scarecrow: a straw-stuffed coat on crossed poles, a sack head under a ragged hat. */
function scarecrow(c: Colors, ph: number): Drawn {
  const sw = 3 * wave(ph)
  const r = rng(9)
  const straw = (x: number, y: number, a: number, n: number, L: number): string => { let d = ''; for (let i = 0; i < n; i++) { const b = a + (r() - 0.5) * 1.5; d += `M${f(x)} ${f(y)} l${f(Math.cos(b) * L * (0.7 + r() * 0.5))} ${f(Math.sin(b) * L * (0.7 + r() * 0.5))}` } return line(d, OUT, 3) + line(d, c.trim, 1.7) }
  const pole = line('M24 92 L176 92', OUT, 8) + line('M24 92 L176 92', '#7a5434', 5.4)
  const sleeve = path('M78 82 L42 74 L30 84 L31 100 L44 106 L78 108 Z', 'url(#gob)', OUT, 1.5) + path('M44 84 l9 -1 l1 9 l-9 1 Z', light(c.body, 0.25), dark(c.body, 0.5), 0.9, 'stroke-dasharray="2 1.5"')
  const hand = straw(32, 92, Math.PI + 0.5, 15, 17) + path(taper([[32, 88], [24, 74], [28, 60], [36, 46 + sw]], 7, 2), '#7a5434', OUT, 1) + [-0.7, 0, 0.7].map((a) => path(taper([[36, 48 + sw], [36 + a * 8, 40 + sw], [37 + a * 11, 34 + sw], [38 + a * 11, 26 + sw]], 3.4, 0.7), '#7a5434', OUT, 0.8)).join('')
  const coat = path(`M74 80 L126 80 L132 112 L138 ${f(146 + sw)} L126 138 L118 ${f(154 - sw)} L108 140 L99 ${f(156 + sw)} L90 140 L80 ${f(152 - sw)} L74 138 L62 ${f(146 + sw)} L68 112 Z`, 'url(#gob)', OUT, 1.6) + line(`M100 96 L100 140 M84 100 Q80 122 84 140 M116 100 Q120 122 116 140`, dark(c.body, 0.5), 1.5, 'opacity="0.6"') + path('M108 112 l12 -2 l2 12 l-12 2 Z', '#8a4a3a', dark(c.body, 0.6), 1, 'stroke-dasharray="2.4 1.8"')
  const under = straw(78, 146, Math.PI / 2, 12, 15) + straw(122, 146, Math.PI / 2, 12, 15) + straw(100, 146, Math.PI / 2, 12, 16)
  const hat = `<g transform="rotate(${f(-8 + sw)} 100 84)">` + path(shaggy(100, 86, 30, 27, 15, 0.08, 4), dark(c.body, 0.35), OUT, 1.6) + `<ellipse cx="100" cy="87" rx="16.5" ry="15" fill="${dark(c.body, 0.2)}" stroke="${OUT}" stroke-width="1.3"/><ellipse cx="95" cy="82" rx="6" ry="4" fill="#fff" opacity="0.18"/>` + line('M84 91 Q100 104 116 91', '#8a2e22', 4) + '</g>'
  const face = path('M82 66 Q84 50 100 47 Q116 50 118 66 Q100 76 82 66 Z', '#c8a86a', OUT, 1.4) + both(path('M88 60 L96 56 L95 63 Z', '#1a0f0a', OUT, 0.6) + spark(92.6, 60, 1.6, c.eye)) + line('M91 52.4 L109 52.4 M94 50.4 v4 M98 50 v5 M102 50 v5 M106 50.4 v4', '#3a2414', 1.2)
  return { defs: vol('gob', c.body, 60, 140), body: pole + under + both(hand) + both(sleeve) + coat + face + hat, shadow: pole + both(hand) + both(sleeve) + coat + hat }
}

/** Clockwork soldiers of pure law: a cube or a sphere on spindly brass limbs with one glass eye. */
function clockwork(c: Colors, o: Opts, ph: number): Drawn {
  const sw = 3 * wave(ph)
  const cube = o.kind === 'cube'
  const j = (x: number, y: number, r = 4): string => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="${c.trim}" stroke="${OUT}" stroke-width="1"/>`
  const rod = (a: Pt, b: Pt, w = 7): string => line(`M${f(a[0])} ${f(a[1])} L${f(b[0])} ${f(b[1])}`, OUT, w + 2.4) + line(`M${f(a[0])} ${f(a[1])} L${f(b[0])} ${f(b[1])}`, c.body, w) + line(`M${f(a[0] - 1.2)} ${f(a[1])} L${f(b[0] - 1.2)} ${f(b[1])}`, light(c.body, 0.5), w * 0.25)
  const arm = rod([64, 92], [38, 82]) + rod([38, 82], [42, 52 + sw]) + j(38, 82, 5) + path(`M34 ${f(52 + sw)} Q30 ${f(36 + sw)} 38 ${f(28 + sw)} L41 ${f(40 + sw)} L43 ${f(40 + sw)} L46 ${f(28 + sw)} Q54 ${f(36 + sw)} 50 ${f(52 + sw)} Z`, c.trim, OUT, 1.2)
  const leg = rod([72, 128], [56, 142]) + rod([56, 142], [58, 160 - sw * 0.6]) + j(56, 142) + path(`M50 ${f(158 - sw * 0.6)} h16 l3 9 h-22 Z`, c.trim, OUT, 1.1)
  let body = ''
  if (cube) body = block('M58 66 L142 66 L142 146 L58 146 Z', 'url(#gob)', 1.8) + block('M66 74 L134 74 L134 138 L66 138 Z', light(c.body, 0.1), 1.1) + [[62, 70], [138, 70], [62, 142], [138, 142]].map(([x, y]) => j(x, y, 2.8)).join('')
  else body = `<circle cx="100" cy="106" r="43" fill="url(#goh)" stroke="${OUT}" stroke-width="1.8"/><circle cx="100" cy="106" r="33" fill="none" stroke="${dark(c.body, 0.45)}" stroke-width="1.6"/>` + Array.from({ length: 12 }, (_, i) => j(100 + Math.cos((i / 12) * 6.283) * 38, 106 + Math.sin((i / 12) * 6.283) * 38, 2)).join('')
  // a cog turning on its back
  const teeth = Array.from({ length: 10 }, (_, i) => `<rect x="96.6" y="${f(110 - 23)}" width="6.8" height="8" rx="1" transform="rotate(${f(i * 36 + ph * 36)} 100 110)" fill="${c.trim}" stroke="${OUT}" stroke-width="0.9"/>`).join('')
  const cog = teeth + `<circle cx="100" cy="110" r="17" fill="${c.trim}" stroke="${OUT}" stroke-width="1.3"/><circle cx="100" cy="110" r="10" fill="${dark(c.trim, 0.3)}" stroke="${OUT}" stroke-width="1"/><circle cx="100" cy="110" r="4" fill="${light(c.trim, 0.4)}" stroke="${OUT}" stroke-width="0.9"/>`
  const ey = cube ? 66 : 68
  const front = `<ellipse cx="100" cy="${ey}" rx="17" ry="10" fill="${c.trim}" stroke="${OUT}" stroke-width="1.5"/><ellipse cx="100" cy="${ey - 2}" rx="12.5" ry="7" fill="#f4f0e0" stroke="${OUT}" stroke-width="1"/><ellipse cx="${f(100 + 2 * wave(ph, 0.4))}" cy="${ey - 3}" rx="5" ry="4.6" fill="${c.eye}" stroke="${OUT}" stroke-width="0.7"/><ellipse cx="${f(100 + 2 * wave(ph, 0.4))}" cy="${ey - 3}" rx="1.8" ry="2.2" fill="${OUT}"/>` + (cube ? '' : both(line(`M92 66 Q80 50 ${f(70 + sw)} 46`, OUT, 4) + line(`M92 66 Q80 50 ${f(70 + sw)} 46`, c.trim, 2.2)))
  return { defs: vol('gob', c.body, 58, 142) + radial('goh', c.body, { lift: 0.45 }), body: both(leg) + both(arm) + body + cog + front, shadow: both(leg) + both(arm) + body }
}

/** Household things come alive. */
function thing(c: Colors, o: Opts, ph: number): Drawn {
  const sw = 4 * wave(ph)
  const aura = `<ellipse cx="100" cy="100" rx="${f(40 + 3 * wave(ph))}" ry="${f(80 + 3 * wave(ph))}" fill="url(#gog)" opacity="0.5"/>`
  const defs = glow('gog', c.eye) + vol('gob', c.body, 60, 140) + radial('goh', c.body, { lift: 0.3 })
  if (o.kind === 'sword') {
    const b = `<g transform="rotate(${f(sw * 1.6)} 100 120)">` + path('M91 128 L89 34 L100 10 L111 34 L109 128 Z', '#c8ced6', OUT, 1.6) + path('M100 12 L100 128 L109 128 L111 34 Z', '#98a0aa', 'none', 0) + line('M100 30 L100 122', '#eef2f6', 2.4) + path('M66 128 Q100 118 134 128 L136 138 Q100 130 64 138 Z', c.trim, OUT, 1.4) + `<rect x="94" y="136" width="12" height="34" rx="3" fill="${c.body}" stroke="${OUT}" stroke-width="1.3"/>` + line('M94 143 L106 147 M94 151 L106 155 M94 159 L106 163', dark(c.body, 0.5), 1.5) + `<circle cx="100" cy="176" r="8" fill="${c.trim}" stroke="${OUT}" stroke-width="1.3"/><circle cx="100" cy="176" r="3.6" fill="${c.eye}" stroke="${OUT}" stroke-width="0.7"/>` + line('M96 60 l8 6 l-8 6 l8 6 M96 90 h8 M96 96 h8', c.eye, 1.8) + '</g>'
    return { defs, under: aura, body: b }
  }
  if (o.kind === 'broom') {
    const r = rng(5)
    let straw = ''
    for (let i = 0; i < 34; i++) { const x = -20 + (40 * i) / 33; straw += `M${f(100 + x * 0.35)} 72 Q${f(100 + x * 0.9)} 50 ${f(100 + x * 1.35 + sw)} ${f(18 + r() * 12 + Math.abs(x) * 0.4)}` }
    const b = `<g transform="rotate(${f(sw)} 100 130)">` + line('M100 70 L100 188', OUT, 9) + line('M100 70 L100 188', c.body, 6.4) + line('M98.6 76 L98.6 186', light(c.body, 0.45), 1.6) + line(straw, OUT, 4) + line(straw, c.trim, 2.6) + line(straw, light(c.trim, 0.4), 0.8, 'opacity="0.7"') + path('M88 66 Q100 60 112 66 L108 80 Q100 84 92 80 Z', dark(c.body, 0.3), OUT, 1.3) + line('M89 70 L111 70 M91 75 L109 75', '#c8a05a', 1.6) + '</g>'
    return { defs, under: aura, body: b }
  }
  if (o.kind === 'rug') {
    const e = (y: number, off: number): number => 5 * wave(ph, y * 0.006 + off)
    const L: string[] = []
    const R: string[] = []
    for (let i = 0; i <= 10; i++) { const y = 26 + i * 15; L.push(`${f(52 + e(y, 0))} ${y}`); R.unshift(`${f(148 + e(y, 0.1))} ${y}`) }
    const d = `M${L.join(' L')} L${R.join(' L')} Z`
    const fringe = (y: number, dir: number): string => { let q = ''; for (let i = 0; i < 17; i++) q += `M${f(55 + i * 5.7 + e(y, 0))} ${y} l${f(i % 2 ? 1 : -1)} ${dir * 10}`; return line(q, OUT, 3.2) + line(q, c.trim, 1.8) }
    const m = (y: number): number => 100 + e(y, 0.05)
    const mark = [56, 101, 146].map((y) => path(`M${f(m(y))} ${y - 19} L${f(m(y) + 25)} ${y} L${f(m(y))} ${y + 19} L${f(m(y) - 25)} ${y} Z`, c.trim, OUT, 1.1) + path(`M${f(m(y))} ${y - 11} L${f(m(y) + 14)} ${y} L${f(m(y))} ${y + 11} L${f(m(y) - 14)} ${y} Z`, dark(c.body, 0.35), OUT, 0.9) + `<circle cx="${f(m(y))}" cy="${y}" r="3.6" fill="${c.eye}"/>`).join('')
    const curl = path(`M${f(52 + e(26, 0))} 26 Q100 ${f(12 + sw)} ${f(148 + e(26, 0.1))} 26 L${f(146 + e(38, 0.1))} 40 Q100 ${f(28 + sw)} ${f(54 + e(38, 0))} 40 Z`, dark(c.body, 0.25), OUT, 1.4)
    const waves = [48, 78, 108, 138, 166].map((y, i) => `<path d="M52 ${y} H148 V${y + 11} H52 Z" fill="${i % 2 ? '#fff' : '#000'}" opacity="0.1"/>`).join('')
    return { defs: defs + `<clipPath id="goc"><path d="${d}"/></clipPath>`, body: fringe(26, -1) + fringe(176, 1) + path(d, 'url(#gob)', OUT, 1.7) + `<g clip-path="url(#goc)"><path d="${d}" fill="none" stroke="${c.trim}" stroke-width="12"/><path d="${d}" fill="none" stroke="${dark(c.body, 0.4)}" stroke-width="4"/>${mark}${waves}</g>` + curl, shadow: path(d, 'url(#gob)', OUT, 1.7) }
  }
  // the chest: a lid thrown back full of teeth, a long tongue, sticky feet
  const bite = 3 * wave(ph)
  const teeth = (y: number, dir: number, n: number, w: number): string => Array.from({ length: n }, (_, i) => { const x = 100 - w + (2 * w * (i + 0.5)) / n; const h = (i % 2 ? 11 : 15) * dir; return path(`M${f(x - w / n)} ${y} L${f(x)} ${y + h} L${f(x + w / n)} ${y} Z`, '#f4ecd4', OUT, 0.9) }).join('')
  const foot = both(path(taper([[62, 126], [44, 132], [36, 146], [42, 160]], 16, 8), c.trim, OUT, 1.3) + `<ellipse cx="41" cy="161" rx="11" ry="7" fill="${c.trim}" stroke="${OUT}" stroke-width="1.2"/>`) + both(path(taper([[60, 92], [38, 88], [28, 72], [36, 50 + bite]], 16, 7), c.trim, OUT, 1.3) + [-0.6, 0.1, 0.8].map((a) => path(taper([[36 + a * 4, 52 + bite], [36 + a * 8, 44 + bite], [37 + a * 9, 38 + bite], [37 + a * 9, 32 + bite]], 5, 1.4), c.trim, OUT, 0.9)).join(''))
  const box = path('M52 74 L148 74 L148 142 L52 142 Z', 'url(#gob)', OUT, 1.8) + line('M54 90 H146 M54 108 H146 M54 126 H146', dark(c.body, 0.5), 1.8) + [64, 100, 136].map((x) => `<rect x="${x - 5}" y="74" width="10" height="68" fill="#8a7a4a" stroke="${OUT}" stroke-width="1.2"/>` + [80, 98, 118, 136].map((y) => `<circle cx="${x}" cy="${y}" r="1.7" fill="#d8c88a" stroke="${OUT}" stroke-width="0.5"/>`).join('')).join('')
  const maw = path(`M50 ${f(54 - bite)} L150 ${f(54 - bite)} L148 78 L52 78 Z`, '#5a1420', OUT, 1.6) + `<path d="M58 ${f(58 - bite)} H142 V74 H58 Z" fill="#2a060c"/>`
  const tongue = path(taper([[100, 72], [104 + sw, 54], [92 + sw, 36], [106 + sw * 1.6, 14]], 22, 8), '#b84a5a', OUT, 1.4) + line(`M100 70 Q${f(103 + sw)} 54 ${f(95 + sw)} 38`, '#7a2030', 1.8, 'opacity="0.7"')
  const eyes = [[74, 50], [126, 50]].map(([x, y]) => `<circle cx="${x}" cy="${f(y - bite)}" r="7.4" fill="#f4ecd0" stroke="${OUT}" stroke-width="1.2"/><circle cx="${f(x + wave(ph, 0.3))}" cy="${f(y - 2 - bite)}" r="3.6" fill="${c.eye}"/><circle cx="${f(x + wave(ph, 0.3))}" cy="${f(y - 2 - bite)}" r="1.6" fill="${OUT}"/>`).join('')
  return { defs, body: foot + box + maw + teeth(78, -1, 9, 44) + tongue + eyes, shadow: foot + box + maw + tongue }
}

export const CONSTRUCT_KINDS = ['stone', 'iron', 'clay', 'flesh', 'wood', 'gargoyle', 'scarecrow', 'cube', 'sphere', 'sword', 'broom', 'rug', 'chest'] as const
export const CONSTRUCT_SLOTS = { body: 'Main material', trim: 'Trim (moss, brass, straw, second skin, the mimic’s flesh)', eye: 'Eyes and runes' }
export const CONSTRUCT_PRESETS: Record<string, Colors> = {
  stone: { body: '#8a8880', trim: '#6a7a4a', eye: '#7ad8ff' },
  iron: { body: '#5a6068', trim: '#b88a3a', eye: '#ff7a2a' },
  clay: { body: '#b07048', trim: '#8a5030', eye: '#ffe07a' },
  flesh: { body: '#a8a486', trim: '#b88a78', eye: '#e8ff7a' },
  wood: { body: '#8a6238', trim: '#5a8a3a', eye: '#ffc84a' },
  gargoyle: { body: '#7a7c84', trim: '#6a7a4a', eye: '#ff5a2a' },
  scarecrow: { body: '#5a5a48', trim: '#d8b050', eye: '#ff9a2a' },
  cube: { body: '#a08a5a', trim: '#d0a040', eye: '#2a7ac8' },
  sphere: { body: '#8a949c', trim: '#d0a040', eye: '#2a7ac8' },
  sword: { body: '#5a3020', trim: '#c89a3a', eye: '#7ac8ff' },
  broom: { body: '#8a6238', trim: '#d8b050', eye: '#c89aff' },
  rug: { body: '#8a2430', trim: '#d8b050', eye: '#3a8a9a' },
  chest: { body: '#7a4e2a', trim: '#8a6a7a', eye: '#e8b02a' },
  obsidian: { body: '#2e2c36', trim: '#5a4a7a', eye: '#d04aff' },
  marble: { body: '#dcd8ce', trim: '#c8a84a', eye: '#7ad8ff' },
  bone: { body: '#d8ccac', trim: '#8a7a5a', eye: '#7aff9a' },
  frost: { body: '#a8ccdc', trim: '#e8f4f8', eye: '#2a8aff' }
}
export const constructPreset = (o: Opts): string => String(o.kind)
export function drawConstruct(c: Colors, o: Opts, phase: number): Drawn {
  switch (o.kind) {
    case 'gargoyle':
      return gargoyle(c, phase)
    case 'scarecrow':
      return scarecrow(c, phase)
    case 'cube':
    case 'sphere':
      return clockwork(c, o, phase)
    case 'sword':
    case 'broom':
    case 'rug':
    case 'chest':
      return thing(c, o, phase)
    default:
      return grow(golem(c, o, phase), 1.14)
  }
}
