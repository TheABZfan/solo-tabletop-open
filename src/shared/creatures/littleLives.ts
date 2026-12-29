/**
 * Small lives seen from above, facing north: butterflies, moths, fireflies and locusts, and on the sea floor rays,
 * starfish and giant clams. Original drawing code.
 */

import { OUT, both, dark, f, light, line, path, radial, taper, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { tube, type Station } from './furKit'
import { blot, dots, soft } from './volume'

export const LITTLE_KINDS = ['butterfly', 'moth', 'firefly', 'locust', 'ray', 'starfish', 'clam'] as const
export type LittleKind = (typeof LITTLE_KINDS)[number]

const S = (p: [number, number, number][]): Station[] => p
const eyes = (x: number, y: number, r: number, col: string): string => both(`<circle cx="${100 - x}" cy="${y}" r="${r}" fill="${col}" stroke="${OUT}" stroke-width="0.7"/><circle cx="${f(100 - x - r * 0.3)}" cy="${f(y - r * 0.35)}" r="${f(r * 0.28)}" fill="#fff" opacity="0.7"/>`)
const feelers = (d: string, c: Colors, knob: Pt | null): string => both(line(d, OUT, 2.6) + line(d, light(c.back, 0.2), 1.1) + (knob ? `<circle cx="${knob[0]}" cy="${knob[1]}" r="2.6" fill="${c.back}" stroke="${OUT}" stroke-width="0.6"/>` : ''))

function butterfly(c: Colors, moth: boolean, ph: number): Drawn {
  const open = 0.9 + 0.1 * wave(ph)
  const defs = radial('lvw', c.body, { cx: '70%', cy: '60%', r: '85%', lift: 0.25, drop: 0.2 }) + radial('lvb', c.back, { lift: 0.35 })
  // the fore wing and the hind wing of one side, about their roots
  const fore = moth ? 'M96 78 C78 58 44 46 18 58 C12 66 24 92 44 104 C62 112 84 104 96 92 Z' : 'M96 78 C84 46 54 20 24 24 C12 30 18 62 38 82 C56 98 82 98 96 90 Z'
  const hind = moth ? 'M95 90 C76 96 52 104 44 122 C44 142 66 150 80 138 C92 126 97 108 96 94 Z' : 'M95 90 C70 88 40 98 34 122 C34 148 58 164 74 150 C90 134 97 112 96 94 Z'
  const veins = moth ? 'M94 84 L28 62 M94 86 L38 92 M94 88 L66 106' : 'M95 82 L32 32 M95 84 L26 56 M95 86 L42 80'
  const veins2 = moth ? 'M94 96 L54 122 M94 98 L74 138' : 'M94 96 L44 118 M94 98 L52 146 M95 100 L74 148'
  const rim = (d: string, id: string): string => `<clipPath id="${id}"><path d="${d}"/></clipPath>`
  const wing = (d: string, id: string, v: string): string =>
    path(d, 'url(#lvw)', OUT, 1.4) + `<g clip-path="url(#${id})">` + line(d, c.mark, moth ? 6 : 13, moth ? 'opacity="0.55"' : 'opacity="0.95"') + line(v, moth ? dark(c.body, 0.3) : c.mark, moth ? 1.2 : 2, 'opacity="0.75"') + '</g>'
  const spots = moth
    ? dots([[46, 76], [68, 122]], 8, 8, c.mark, OUT) + dots([[46, 76], [68, 122]], 5, 5, c.belly, 'none') + dots([[46, 76], [68, 122]], 2.2, 2.2, c.nose, 'none') + line('M24 80 Q50 92 82 98 M50 134 Q66 128 84 118', c.belly, 2, 'opacity="0.7"')
    : dots([[25, 31], [22, 44], [28, 60], [37, 74], [40, 130], [50, 147], [66, 152]], 2.5, 2.3, c.nose, 'none') + dots([[60, 50], [66, 116]], 9, 6, c.belly, 'none')
  const w = `<g transform="translate(100 0) scale(${f(open)} 1) translate(-100 0)">${both(wing(hind, 'lvh', veins2) + wing(fore, 'lvf', veins) + spots)}</g>`
  const body = moth ? S([[100, 66, 5], [100, 74, 10], [100, 88, 11], [100, 108, 9], [100, 128, 5], [100, 136, 1.5]]) : S([[100, 62, 3], [100, 70, 5.4], [100, 82, 6], [100, 98, 4.6], [100, 122, 3.6], [100, 136, 1.2]])
  const ant = moth ? both([0, 1, 2, 3, 4].map((i) => line(`M${f(94 - i * 4.6)} ${f(56 - i * 5)} l-7 1 M${f(94 - i * 4.6)} ${f(56 - i * 5)} l1 -7`, c.back, 1.4)).join('')) + feelers('M97 60 Q88 50 74 34', c, null) : feelers('M98 60 Q92 42 80 26', c, [80, 26])
  const b = ant + path(tube(body, { jag: moth ? 1.3 : 0, seed: 3 }), 'url(#lvb)', OUT, 1.2) + line([94, 102, 110, 118].map((y) => `M96 ${y} Q100 ${y + 2} 104 ${y}`).join(''), dark(c.back, 0.4), 1, 'opacity="0.7"') + `<circle cx="100" cy="62" r="${moth ? 6.4 : 5}" fill="url(#lvb)" stroke="${OUT}" stroke-width="1"/>` + eyes(moth ? 4.6 : 3.8, 60, 2.3, c.eye)
  return { defs: defs + rim(fore, 'lvf') + rim(hind, 'lvh'), body: w + b, shadow: w }
}

function firefly(c: Colors, ph: number): Drawn {
  const glow = 0.55 + 0.45 * wave(ph)
  const legs = both(line('M88 84 L70 72 L62 58 M86 98 L64 98 L54 108 M88 112 L70 126 L66 142', OUT, 4.4) + line('M88 84 L70 72 L62 58 M86 98 L64 98 L54 108 M88 112 L70 126 L66 142', c.claw, 2.2))
  const lamp = path(tube(S([[100, 118, 14], [100, 134, 16], [100, 150, 12], [100, 160, 4]])), c.belly, OUT, 1.3) + line('M86 134 Q100 139 114 134 M88 146 Q100 151 112 146', dark(c.belly, 0.4), 1.2)
  const shell = both(path('M99 74 Q80 78 79 104 Q80 130 92 144 Q100 126 99 74 Z', 'url(#ffb)', OUT, 1.3) + line('M95 80 Q87 104 93 134', light(c.body, 0.35), 1.2, 'opacity="0.6"'))
  const head = path('M82 78 Q82 54 100 52 Q118 54 118 78 Q100 84 82 78 Z', c.back, OUT, 1.3) + `<ellipse cx="100" cy="68" rx="7" ry="8" fill="${c.mark}"/>` + feelers('M96 54 Q88 40 76 32', c, null) + eyes(6, 54, 3, c.eye)
  const halo = `<radialGradient id="ffg"><stop offset="0" stop-color="${c.nose}" stop-opacity="${f(0.75 * glow + 0.15)}"/><stop offset="1" stop-color="${c.belly}" stop-opacity="0"/></radialGradient>`
  return { defs: radial('ffb', c.body, { lift: 0.4, drop: 0.4 }) + halo, under: '<circle cx="100" cy="142" r="58" fill="url(#ffg)"/>', body: legs + lamp + shell + head + '<circle cx="100" cy="144" r="26" fill="url(#ffg)"/>', shadow: legs + lamp + shell + head }
}

function locust(c: Colors, ph: number): Drawn {
  const k = 1.6 * wave(ph)
  const hop = both(path(taper([[90, 104], [72, 112], [60, 130], [58 + k, 150]], 12, 5), 'url(#lcb)', OUT, 1.2) + line(`M${f(58 + k)} 150 L46 ${f(118 + k)} L38 ${f(108 + k)}`, OUT, 5) + line(`M${f(58 + k)} 150 L46 ${f(118 + k)} L38 ${f(108 + k)}`, c.claw, 2.8) + line('M82 110 L66 130 M78 108 L64 124', dark(c.body, 0.4), 1))
  const small = both(line('M90 72 L72 62 L66 48 M89 84 L68 84 L56 92', OUT, 4.2) + line('M90 72 L72 62 L66 48 M89 84 L68 84 L56 92', c.claw, 2.2))
  const ab = path(tube(S([[100, 88, 9], [100, 110, 10], [100, 140, 7.5], [100, 164, 4], [100, 172, 1.5]])), 'url(#lcb)', OUT, 1.2)
  const wing = both(path('M99 82 Q87 88 87 122 Q88 156 97 182 Q101 140 99 82 Z', c.back, OUT, 1.2) + line('M96 92 Q91 130 96 172 M92 110 L98 104 M91 126 L98 120 M92 142 L98 136', light(c.back, 0.4), 1, 'opacity="0.65"'))
  const head = path(tube(S([[100, 40, 5], [100, 46, 9.4], [100, 56, 10.4], [100, 64, 9]])), 'url(#lcb)', OUT, 1.3) + path(tube(S([[100, 60, 10], [100, 70, 13], [100, 84, 12.6], [100, 94, 5]])), 'url(#lcb)', OUT, 1.3) + line('M100 62 L100 92 M88 74 Q100 78 112 74', dark(c.body, 0.4), 1.2) + feelers('M96 42 Q90 28 78 20', c, null) + eyes(9, 49, 3.8, c.eye)
  return { defs: radial('lcb', c.body, { lift: 0.4, drop: 0.35 }), body: small + hop + ab + wing + head, shadow: small + hop + ab + wing + head }
}

function ray(c: Colors, ph: number): Drawn {
  const k = 5 * wave(ph)
  const e = 6 * wave(ph, 0.3)
  const disc = `M100 34 Q116 38 126 56 Q150 ${f(68 - k)} 186 ${f(92 - k)} Q160 ${f(104 + k * 0.4)} 132 122 Q116 134 104 136 L96 136 Q84 134 68 122 Q40 ${f(104 + k * 0.4)} 14 ${f(92 - k)} Q50 ${f(68 - k)} 74 56 Q84 38 100 34 Z`
  const tail = path(taper([[100, 130], [100 + e * 0.4, 150], [100 - e, 172], [100 + e, 197]], 8, 1), c.back, OUT, 1.2) + path(taper([[100, 150], [101, 154], [103, 158], [106, 164]], 3, 0.6), c.claw, OUT, 0.8)
  const body = path(disc, 'url(#ryb)', OUT, 1.6) + blot('ry', 'l', 84, 78, 26, 26, 0.9) + blot('ry', 'd', 132, 104, 34, 16) + path(tube(S([[100, 44, 8], [100, 62, 15], [100, 92, 14], [100, 122, 7], [100, 134, 3]])), light(c.body, 0.1), 'none', 0, 'opacity="0.55"')
  const marks = both(line('M84 66 Q56 80 30 91 M84 80 Q60 96 46 103 M86 94 Q72 108 64 114', c.mark, 1.3, 'opacity="0.45"') + dots([[62, 84], [48, 88], [70, 98], [58, 100], [78, 112], [76, 76], [38, 92]], 3, 2.4, c.nose, 'none'))
  const face = both(`<ellipse cx="88" cy="54" rx="5" ry="6" fill="${light(c.body, 0.15)}" stroke="${OUT}" stroke-width="0.9"/>`) + eyes(12, 52, 2.6, c.eye) + both(`<ellipse cx="89" cy="63" rx="2" ry="3" fill="${OUT}" opacity="0.6"/>`)
  return { defs: radial('ryb', c.body, { r: '75%', lift: 0.3, drop: 0.35 }) + soft('ry'), body: tail + body + marks + face, shadow: tail + body }
}

function starfish(c: Colors, ph: number): Drawn {
  const arm = (i: number): Pt[] => { const a = -Math.PI / 2 + i * 1.2566 + 0.03 * wave(ph, i / 5); const p = (r: number, t: number): Pt => [100 + Math.cos(a + t) * r, 102 + Math.sin(a + t) * r]; return [p(28, -0.62), p(62, -0.17), p(86, -0.05), p(88, 0.05), p(62, 0.17), p(28, 0.62)] }
  const pts = [0, 1, 2, 3, 4].map(arm)
  const d = `M${f(pts[0][0][0])} ${f(pts[0][0][1])} ` + pts.map((q) => `Q${q[1].map(f).join(' ')} ${q[2].map(f).join(' ')} Q${f((q[2][0] + q[3][0]) / 2 + (q[3][1] - q[2][1]) * 0.4)} ${f((q[2][1] + q[3][1]) / 2 - (q[3][0] - q[2][0]) * 0.4)} ${q[3].map(f).join(' ')} Q${q[4].map(f).join(' ')} ${q[5].map(f).join(' ')}`).join(' ') + ' Z'
  const row: Pt[] = []
  const side: Pt[] = []
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + i * 1.2566
    for (let r = 14; r < 82; r += 9) row.push([100 + Math.cos(a) * r, 102 + Math.sin(a) * r])
    for (let r = 26; r < 68; r += 10) for (const s of [-1, 1]) { const w = 9 * (1 - r / 95) * s; side.push([100 + Math.cos(a) * r - Math.sin(a) * w, 102 + Math.sin(a) * r + Math.cos(a) * w]) }
  }
  const body = path(d, 'url(#sfb)', OUT, 1.6) + blot('sf', 'l', 88, 88, 24, 22, 0.8) + dots(row, 3, 3, c.mark, dark(c.body, 0.4)) + dots(side, 1.8, 1.8, c.belly, 'none')
  return { defs: radial('sfb', c.body, { lift: 0.35, drop: 0.4 }) + soft('sf'), body, shadow: path(d, OUT, OUT, 1.6) }
}

function clam(c: Colors, ph: number): Drawn {
  const gape = 15 + 4 * wave(ph)
  const n = 6
  // a fluted half shell above and below the mouth
  const lip = (s: number, g: number): string => Array.from({ length: n * 2 + 1 }, (_, i) => { const u = -1 + i / n; return `${f(100 + u * 72)} ${f(100 + s * (g * Math.sqrt(Math.max(0, 1 - u * u)) + (i % 2 ? 5 : -2)))}` }).join(' L')
  const half = (s: number): string => path(`M26 100 Q30 ${f(100 + s * 58)} 100 ${f(100 + s * 66)} Q170 ${f(100 + s * 58)} 174 100 L${lip(s, gape).split(' L').reverse().join(' L')} Z`, `url(#cl${s < 0 ? 'a' : 'b'})`, OUT, 1.6) + line(Array.from({ length: n }, (_, i) => { const u = -0.82 + (i * 1.64) / (n - 1); return `M${f(100 + u * 70)} ${f(100 + s * (gape * Math.sqrt(1 - u * u) + 6))} Q${f(100 + u * 60)} ${f(100 + s * 44)} ${f(100 + u * 38)} ${f(100 + s * 60)}` }).join(''), dark(c.body, 0.45), 1.8, 'opacity="0.6"') + line(`M44 ${f(100 + s * 40)} Q100 ${f(100 + s * 60)} 156 ${f(100 + s * 40)} M36 ${f(100 + s * 26)} Q100 ${f(100 + s * 46)} 164 ${f(100 + s * 26)}`, light(c.body, 0.35), 1.1, 'opacity="0.6"')
  const flesh = `<ellipse cx="100" cy="100" rx="73" ry="${f(gape + 8)}" fill="${dark(c.mark, 0.35)}" stroke="${OUT}" stroke-width="1.2"/>` + path(`M${lip(-1, gape * 0.72)} L${lip(1, gape * 0.72).split(' L').reverse().join(' L')} Z`, c.mark, c.nose, 2.4) + dots([[56, 98], [72, 94], [88, 104], [106, 95], [122, 103], [140, 98], [100, 108], [78, 105]], 2.6, 2.2, c.eye, 'none') + line('M44 100 Q100 104 156 100', dark(c.mark, 0.55), 3)
  return { defs: radial('cla', c.body, { cy: '80%', r: '90%', lift: 0.3, drop: 0.35 }) + radial('clb', c.back, { cy: '20%', r: '90%', lift: 0.35, drop: 0.3 }), body: flesh + half(-1) + half(1), shadow: '<ellipse cx="100" cy="100" rx="74" ry="64" fill="#000"/>' }
}

export function drawLittle(kind: LittleKind, c: Colors, _o: Opts, phase: number): Drawn {
  if (kind === 'butterfly' || kind === 'moth') return butterfly(c, kind === 'moth', phase)
  if (kind === 'firefly') return firefly(c, phase)
  if (kind === 'locust') return locust(c, phase)
  if (kind === 'ray') return ray(c, phase)
  if (kind === 'starfish') return starfish(c, phase)
  return clam(c, phase)
}
