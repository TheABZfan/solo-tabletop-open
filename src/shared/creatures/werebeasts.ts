/**
 * Werebeasts seen from above in their half-beast shape: an upright, hulking body with a beast's head over the
 * shoulders, clawed hands reaching ahead and the rags of their clothes. All original.
 */

import { backOf, centred, headOn, legsOf, moved } from './upright'
import { bruteArms } from './brute'
import { OUT, both, dark, eye, f, light, line, path, radial, taper, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { furPoints, furStrokes, tube, type Station } from './furKit'
import { blot, soft, vol } from './volume'

const S = (p: [number, number, number][]): Station[] => p

export const WERE_KINDS = ['wolf', 'bear', 'boar', 'rat', 'tiger'] as const
export const WERE_SLOTS = { fur: 'Fur', back: 'Darker back', mark: 'Stripes', cloth: 'Torn clothes' }
export const WERE_PRESETS: Record<string, Colors> = {
  wolf: { fur: '#6a625a', back: '#2a2622', mark: '#1c1814', cloth: '#5a4030' },
  bear: { fur: '#6a4628', back: '#3a2616', mark: '#1c1814', cloth: '#4a5a3a' },
  boar: { fur: '#6a5648', back: '#2e241c', mark: '#1c1814', cloth: '#6a3a2a' },
  rat: { fur: '#6e665c', back: '#3a342e', mark: '#1c1814', cloth: '#4a4250' },
  tiger: { fur: '#c8782e', back: '#8a4a1a', mark: '#1e140e', cloth: '#3a4a5a' },
  black: { fur: '#34302e', back: '#141210', mark: '#0c0a0a', cloth: '#5a2a26' },
  white: { fur: '#dcd8d0', back: '#a8a298', mark: '#4a4640', cloth: '#4a5a6a' }
}
export const werePreset = (o: Opts): string => String(o.kind)

/** The head over the shoulders: a wolf's long muzzle, a bear's broad skull, a boar's snout and tusks, a rat's, a tiger's. */
function beastHead(kind: string, c: Colors, id: string): string {
  const pale = light(c.fur, 0.4)
  // the hair runs back from the brow over the skull
  const hair = (n = 34): string => { const p = furPoints(S([[100, 58, 9], [100, 68, 15], [100, 78, 14], [100, 84, 7]]), n, 11, { fan: 1.2 }); return furStrokes(p, 7, dark(c.fur, 0.5), 1.1, 0.6) + furStrokes(p.filter((_, i) => i % 3 === 0 && p[i].v < 0.2).map(({ p: [px, py], dir }) => ({ p: [px + 1.5, py + 1.5] as Pt, dir })), 6, light(c.fur, 0.45), 0.9, 0.55) }
  const nose = (y: number, w: number, h: number, col = '#15100c'): string => `<ellipse cx="100" cy="${y}" rx="${w}" ry="${h}" fill="${col}"/>`
  const skull = (st: Station[], jag: number): string => path(tube(st, { jag, seed: 3, from: 0.5, to: 1 }), `url(#${id}h)`, OUT, 1.4)
  if (kind === 'bear')
    return both(`<circle cx="81" cy="70" r="6.6" fill="${dark(c.fur, 0.25)}" stroke="${OUT}" stroke-width="1"/><circle cx="81.6" cy="69" r="3" fill="${dark(c.fur, 0.55)}"/>`) + skull(S([[100, 42, 6.5], [100, 47, 9], [100, 54, 11.5], [100, 60, 18], [100, 69, 21.5], [100, 78, 19], [100, 86, 9]]), 2) + hair() + path(tube(S([[100, 43, 5.4], [100, 50, 7.6], [100, 58, 6], [100, 65, 1]])), pale, 'none', 0, 'opacity="0.75"') + nose(44, 5, 3.2) + both(eye(91, 60, 2.2, 1.9, '#ffb52a', false, 20) + path('M94 48 L92.4 53.6 L96 51.4 Z', '#fff', OUT, 0.5))
  if (kind === 'boar')
    return both(path('M86 70 L74 60 L84 58 L92 64 Z', dark(c.fur, 0.25), OUT, 1.1)) + skull(S([[100, 34, 7.4], [100, 38, 8], [100, 48, 9.6], [100, 57, 14], [100, 67, 18], [100, 77, 18], [100, 85, 9]]), 2) + hair(24) + nose(36.4, 7.2, 3.8, '#c08a80') + both(nose(36.4, 1.3, 1.6).replace('cx="100"', 'cx="97"') + eye(90, 58, 2, 1.7, '#ffb52a', false, 20) + path(taper([[92, 48], [84, 46], [82, 38], [87, 31]], 5, 1), '#f2ead4', OUT, 0.9)) + furStrokes(furPoints(S([[100, 60, 4], [100, 82, 6]]), 16, 4, { fan: 1.3 }), 8, dark(c.back, 0.2), 1.4, 0.8)
  if (kind === 'rat')
    return both(`<circle cx="82" cy="70" r="9.4" fill="${dark(c.fur, 0.2)}" stroke="${OUT}" stroke-width="1.1"/><circle cx="82.6" cy="69" r="6" fill="#d89a90"/>`) + skull(S([[100, 34, 2.4], [100, 39, 4.6], [100, 48, 7], [100, 57, 11], [100, 67, 14], [100, 76, 13], [100, 84, 7]]), 1.6) + hair(26) + nose(35, 2.6, 2, '#d08a80') + both(eye(92.4, 55, 2.5, 2.3, '#e0301e', false) + line('M96 40 l-13 -4 M96 42 l-14 1 M96 44 l-12 5', pale, 0.7, 'opacity="0.8"') + path('M98.4 35 L97.8 29.4 L100 34 Z', '#fff', OUT, 0.4))
  if (kind === 'tiger')
    return both(`<circle cx="84" cy="66" r="6.4" fill="${dark(c.fur, 0.15)}" stroke="${OUT}" stroke-width="1"/><circle cx="84.6" cy="65" r="3" fill="#f4ead4"/>`) + skull(S([[100, 42, 5.6], [100, 46, 9.6], [100, 53, 13.6], [100, 62, 17.6], [100, 71, 18], [100, 79, 15], [100, 86, 8]]), 2) + both(`<ellipse cx="95.6" cy="47.6" rx="5" ry="4" fill="#f4ead4"/>` + eye(91.4, 56.4, 2.5, 2.1, '#d8e23a', true, 15) + path('M95 43.6 L93.6 38 L97 43 Z', '#fff', OUT, 0.5) + line('M96 60 L89 63 M97 66 L88 70 M97 72 L89 77', c.mark, 2.4)) + nose(43.6, 3.4, 2.2, '#c07a70') + line('M100 57 L100 80', c.mark, 2.2)
  return path(tube(S([[100, 38, 4], [100, 44, 7], [100, 52, 9], [100, 59, 13], [100, 67, 17], [100, 76, 17], [100, 84, 9]]), { jag: 2, seed: 3, from: 0.5, to: 1 }), `url(#${id}h)`, OUT, 1.4) + hair() + path(tube(S([[100, 39, 3], [100, 46, 5.5], [100, 56, 5], [100, 65, 1]])), pale, 'none', 0, 'opacity="0.75"') + nose(39, 4, 2.8) + both(path('M88 70 L82 54 L95 63 Z', dark(c.fur, 0.25), OUT, 1.1) + eye(93, 59, 2.4, 1.9, '#ffd23a', false, 20) + path('M95.2 44 L93.8 49 L96.4 47 Z', '#fff', OUT, 0.4))
}

export function drawWerebeast(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'ww'
  const kind = String(o.kind ?? 'wolf')
  const heavy = kind === 'bear' || kind === 'boar'
  const k = heavy ? 1.12 : kind === 'rat' ? 0.86 : 1
  const st = S([[100, 72, 24 * k], [100, 81, 41 * k], [100, 95, 45 * k], [100, 111, 37 * k], [100, 127, 27 * k], [100, 142, 22 * k], [100, 153, 10], [100, 157, 3]])
  const sw = 3 * wave(ph)
  const fill = `url(#${id}g)`
  const deep = dark(c.fur, 0.5)
  const x = (v: number): number => 100 - v * k
  const bars = (e: Pt, h: Pt): string => [0.15, 0.42, 0.68].map((t) => { const [px, py] = [e[0] + (h[0] - e[0]) * t, e[1] + (h[1] - e[1]) * t]; return path(taper([[px - 9, py + 1], [px - 5, py - 2], [px, py - 1], [px + 4, py + 1]], 4.4, 0.8), c.mark, 'none', 0, 'opacity="0.85"') }).join('')
  const arms = bruteArms({ fill: `url(#${id}h)`, skin: c.fur, claw: '#efe6cf', sh: [x(33), 92], elbow: [x(56), 84], hand: [x(46), 52], w: [35 * k, 25 * k, 17 * k], nails: kind === 'boar' ? 8 : 12, fur: deep, ahead: 10, ...(kind === 'tiger' ? { on: bars } : {}) }, ph)
  const legs = both(path(taper([[88, 134], [74, 140], [72, 152], [78, 164]], 22, 12), fill, OUT, 1.3))
  const tail =
    kind === 'wolf'
      ? path(tube(S([[100, 132, 7], [104 + sw, 146, 11], [108 + sw * 1.4, 162, 11], [106 + sw * 1.6, 180, 2]]), { jag: 3, seed: 3 }), dark(c.fur, 0.12), OUT, 1.4) + furStrokes(furPoints(S([[101, 138, 6], [106 + sw, 156, 9], [106 + sw * 1.5, 174, 4]]), 24, 5), 8, deep, 1.2, 0.6)
      : kind === 'tiger'
        ? path(taper([[100, 134], [108 + sw, 150], [122 + sw * 2, 158], [114 + sw * 3, 184]], 12, 9), c.fur, OUT, 1.3) + [0.3, 0.45, 0.6, 0.76, 0.92].map((u) => { const q: Pt = [100 + 14 * u + sw * 2.4 * u + 6 * Math.sin(u * 3), 134 + 50 * u]; return line(`M${f(q[0] - 5)} ${f(q[1] - 1)} Q${f(q[0])} ${f(q[1] + 3)} ${f(q[0] + 5)} ${f(q[1] - 1)}`, c.mark, 3.4) }).join('')
        : kind === 'rat'
          ? path(taper([[100, 134], [106 + sw, 152], [128 + sw * 2, 164], [120 + sw * 3, 190]], 10, 2), '#c89088', OUT, 1.3) + line(`M103 144 l6 -2 M107 152 l6 -3 M112 159 l5 -4`, dark('#c89088', 0.4), 1.1, 'opacity="0.6"')
          : path(tube(S([[100, 134, 6], [100 + sw * 0.4, 144, 8], [100 + sw * 0.6, 154, 3]]), { jag: 2, seed: 3 }), dark(c.fur, 0.12), OUT, 1.3)
  const back = path(tube(st, { jag: 3.4, seed: 6, from: 0.1, to: 0.95, per: 6 }), fill, OUT, 1.8) + blot(id, 'l', 82, 92, 22, 16) + blot(id, 'd', 124, 108, 20, 30) + path(tube(S([[100, 74, 8], [100, 92, 13 * k], [100, 116, 10], [100, 138, 7]]), { jag: 4, seed: 9 }), c.back, 'none', 0, 'opacity="0.6"') + furStrokes(furPoints(st, 110, 5, { fan: 1 }), 9, deep, 1.3, 0.65) + furStrokes(furPoints(st, 44, 9, { fan: 1 }).filter((p) => p.v < 0.1), 8, light(c.fur, 0.45), 1.1, 0.6)
  let stripes = ''
  if (kind === 'tiger') for (let i = 0; i < 6; i++) stripes += both(path(taper([[96 - (i % 2) * 3, 86 + i * 10], [84, 83 + i * 10.4], [72, 86 + i * 10], [62 + i * 3, 95 + i * 9]], 6.4, 1), c.mark, 'none', 0, 'opacity="0.88"'))
  // torn breeches at the hips
  const rag = path('M72 128 Q100 140 128 128 L131 148 L123 142 L116 154 L107 145 L98 158 L89 145 L80 153 L69 147 Z', c.cloth, OUT, 1.4) + line('M74 133 Q100 145 126 133', light(c.cloth, 0.35), 2, 'opacity="0.6"') + line('M88 140 l-2 8 M106 142 l3 7 M118 138 l3 8', dark(c.cloth, 0.5), 1.4, 'opacity="0.7"')
  // a mane round the neck, then the head reaching out ahead of it
  const ruffSt = S([[100, 58, 14], [100, 66, 27 * k], [100, 80, 31 * k], [100, 94, 22 * k], [100, 104, 7]])
  const ruff = kind === 'rat' ? '' : path(tube(ruffSt, { jag: 4.4, seed: 4, per: 5 }), dark(c.fur, 0.16), OUT, 1.5) + furStrokes(furPoints(ruffSt, 60, 8, { fan: 1.3 }), 10, deep, 1.4, 0.65) + furStrokes(furPoints(ruffSt, 26, 3, { fan: 1.3 }).filter((p) => p.v < 0.2), 9, light(c.fur, 0.4), 1.2, 0.55)
  const big = kind === 'rat' ? 1.2 : 1.3
  const head = `<g transform="translate(100 66) scale(${big}) translate(-100 -64)">${beastHead(kind, c, id)}</g>`
  const low = moved(tail, -12) + legsOf(legs) + arms
  const top = headOn(head, { r: 22, drop: 2, k: 0.94 })
  return centred({ defs: vol(`${id}g`, c.fur, 54, 146) + radial(`${id}h`, c.fur, { lift: 0.32, drop: 0.45 }) + soft(id), body: low + backOf(back + stripes + rag, 0.84) + ruff + top, shadow: low + backOf(back, 0.84) + top }, 13)
}
