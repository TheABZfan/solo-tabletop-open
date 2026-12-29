/**
 * Insects and crawling things seen from above: ants, wasps, flies, dragonflies, mantises, centipedes, grubs, leeches,
 * burrowing ankhegs, rust monsters. All original.
 */

import { OUT, both, dark, f, light, line, path, radial, taper, wave, type Colors, type Ctrl, type Drawn, type Opts, type Pt } from './kit'
import { spine, tube, type Station } from './furKit'
import { walking } from './gait'
import { blot, soft } from './volume'

const S = (p: [number, number, number][]): Station[] => p
const seg = (c: Ctrl, a: number, b: number, fill: string): string => path(taper(c, a, b), fill, OUT, 1)
/** One jointed leg: hip, knee, foot. */
const leg = (h: Pt, k: Pt, e: Pt, w: number, col: string): string =>
  seg([h, [(h[0] + k[0]) / 2, h[1] + (k[1] - h[1]) * 0.35], [(h[0] + k[0]) / 2, h[1] + (k[1] - h[1]) * 0.65], k], w, w * 0.8, col) + seg([k, [k[0] + (e[0] - k[0]) * 0.3, k[1] + (e[1] - k[1]) * 0.3], [k[0] + (e[0] - k[0]) * 0.7, k[1] + (e[1] - k[1]) * 0.7], e], w * 0.75, 1, dark(col, 0.15))
/** Three pairs of legs, fore, middle and hind, stepping in turn. */
const sixLegs = (c: Colors, y0: number, w: number, ph: number, reach = 1): string => {
  const s = (o: number): number => 3.4 * wave(ph, o)
  return both(leg([90, y0], [90 - 26 * reach, y0 - 20 + s(0)], [90 - 38 * reach, y0 - 42 + s(0)], w, c.leg) + leg([88, y0 + 8], [88 - 34 * reach, y0 + 6 + s(0.5)], [88 - 58 * reach, y0 + 16 + s(0.5)], w, c.leg) + leg([90, y0 + 16], [90 - 28 * reach, y0 + 32 + s(0.25)], [90 - 44 * reach, y0 + 62 + s(0.25)], w, c.leg))
}
const bug = (x: number, y: number, rx: number, ry: number, col: string): string => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${col}" stroke="${OUT}" stroke-width="0.9"/><ellipse cx="${f(x - rx * 0.3)}" cy="${f(y - ry * 0.35)}" rx="${f(rx * 0.32)}" ry="${f(ry * 0.26)}" fill="#fff" opacity="0.6"/>`
/** A clear wing from its root to a tip, with veins. */
function wing(r: Pt, tip: Pt, w: number, c: Colors): string {
  const dx = tip[0] - r[0]
  const dy = tip[1] - r[1]
  const l = Math.hypot(dx, dy)
  const n: Pt = [(-dy / l) * w, (dx / l) * w]
  const q = (u: number, v: number): string => `${f(r[0] + dx * u + n[0] * v)} ${f(r[1] + dy * u + n[1] * v)}`
  return path(`M${q(0, 0)} C${q(0.3, -0.7)} ${q(0.8, -1)} ${q(1, -0.2)} C${q(1.04, 0.5)} ${q(0.5, 1.1)} ${q(0, 0.1)} Z`, c.wing, dark(c.wing, 0.6), 1.1, 'fill-opacity="0.62"') + line(`M${q(0, 0)} L${q(0.95, -0.1)} M${q(0.2, 0)} Q${q(0.5, 0.3)} ${q(0.8, 0.5)} M${q(0.3, 0)} Q${q(0.55, -0.4)} ${q(0.86, -0.55)} M${q(0.5, 0)} L${q(0.62, 0.6)}`, dark(c.wing, 0.6), 0.9, 'opacity="0.7"')
}
/** Bands across an abdomen. */
const rings = (st: Station[], n: number, col: string, w: number, o = 0.8): string => { const sp = spine(st, 8); return Array.from({ length: n }, (_, i) => { const p = sp[Math.round(((i + 1) / (n + 1)) * (sp.length - 1))]; return line(`M${f(p[0] - p[2] * 0.93)} ${f(p[1] - 1)} Q${f(p[0])} ${f(p[1] + p[2] * 0.4)} ${f(p[0] + p[2] * 0.93)} ${f(p[1] - 1)}`, col, w, `opacity="${o}"`) }).join('') }
const defsOf = (c: Colors): string => radial('inb', c.shell, { lift: 0.42, drop: 0.45 }) + soft('in')

function ant(c: Colors, ph: number): Drawn {
  const ab = S([[100, 116, 5], [100, 122, 15], [100, 138, 25], [100, 156, 21], [100, 170, 8]])
  const n = 2 * wave(ph, 0.2)
  const jaws = both(path(`M92 44 Q80 36 ${f(86 - n)} 22 Q88 32 97 38 Z`, dark(c.shell, 0.3), OUT, 1.1))
  const ant1 = both(line(`M94 50 Q78 38 66 42 M66 42 Q56 34 ${f(52 + n)} 20`, OUT, 4) + line(`M94 50 Q78 38 66 42 M66 42 Q56 34 ${f(52 + n)} 20`, c.leg, 2.2))
  const body = path(tube(ab), 'url(#inb)', OUT, 1.6) + rings(ab, 4, dark(c.shell, 0.55), 1.8) + `<ellipse cx="100" cy="112" rx="6" ry="6" fill="url(#inb)" stroke="${OUT}" stroke-width="1.2"/>` + path(tube(S([[100, 74, 6], [100, 82, 13], [100, 94, 12], [100, 106, 7]])), 'url(#inb)', OUT, 1.5) + path(tube(S([[100, 38, 8], [100, 45, 16], [100, 58, 19], [100, 68, 14], [100, 75, 5]])), 'url(#inb)', OUT, 1.6) + both(bug(85, 51, 3.4, 5, '#120c0a')) + blot('in', 'l', 92, 56, 9, 8)
  const legs = sixLegs(c, 82, 6.4, ph)
  return { defs: defsOf(c), body: legs + ant1 + jaws + body, shadow: legs + body }
}

function wasp(c: Colors, o: Opts, ph: number): Drawn {
  const fl = 6 * wave(ph * 4)
  const fly = o.kind === 'fly'
  const ab = fly ? S([[100, 104, 12], [100, 114, 20], [100, 130, 23], [100, 146, 17], [100, 156, 6]]) : S([[100, 106, 3], [100, 114, 9], [100, 126, 19], [100, 144, 18], [100, 162, 10], [100, 174, 3]])
  const wings = fly ? both(wing([90, 88], [28, 138 + fl], 17, c)) : both(wing([90, 88], [22, 108 + fl], 15, c) + wing([91, 96], [40, 148 + fl], 11, c))
  const legs = sixLegs(c, 82, fly ? 4.6 : 5.4, ph, 0.9)
  const body = path(tube(ab, fly ? { jag: 1, seed: 3 } : {}), 'url(#inb)', OUT, 1.5) + rings(ab, fly ? 4 : 5, c.mark, fly ? 2 : 6, 0.95) + blot('in', 'l', 92, 132, 7, 18) + (fly ? '' : path('M97 170 L100 190 L103 170 Z', '#1a120c', OUT, 0.8)) + path(tube(S([[100, 68, 8], [100, 76, 16], [100, 88, 18], [100, 100, 14], [100, 108, 5]]), { jag: 1.2, seed: 4 }), 'url(#inb)', OUT, 1.5) + line('M92 74 L92 102 M100 72 L100 104 M108 74 L108 102', c.mark, 2.6, 'opacity="0.55"')
  const head = path(tube(S([[100, 40, 6], [100, 46, 13], [100, 56, 16], [100, 66, 9]])), 'url(#inb)', OUT, 1.4) + both(fly ? bug(88, 52, 9.6, 12, '#a8301e') : bug(86.6, 52, 4.6, 8, '#1a1210')) + (fly ? path(`M97 42 L99 ${o.bite === true ? 16 : 28} L101 ${o.bite === true ? 16 : 28} L103 42 Z`, dark(c.shell, 0.4), OUT, 0.9) : both(line(`M95 42 Q88 28 ${f(80 + fl * 0.3)} 20`, OUT, 4) + line(`M95 42 Q88 28 ${f(80 + fl * 0.3)} 20`, c.leg, 2)) + both(path('M94 42 Q88 36 95 31 Q95 37 99 40 Z', c.mark, OUT, 0.8)))
  return { defs: defsOf(c), body: legs + body + head + wings, shadow: legs + body + wings }
}

function dragonfly(c: Colors, ph: number): Drawn {
  const fl = 5 * wave(ph * 4)
  const sw = 4 * wave(ph)
  const st: Station[] = [[100, 86, 7], [100, 96, 6], [100 + sw * 0.3, 120, 5], [100 + sw * 0.8, 150, 5], [100 + sw * 1.4, 176, 5.6], [100 + sw * 1.6, 188, 3]]
  const wings = both(wing([92, 74], [8, 56 + fl], 10, c) + wing([92, 86], [12, 104 - fl], 13, c))
  const body = path(tube(st), 'url(#inb)', OUT, 1.4) + rings(st, 8, dark(c.shell, 0.55), 1.8) + path(tube(S([[100, 58, 8], [100, 68, 14], [100, 82, 14], [100, 92, 8]])), 'url(#inb)', OUT, 1.5) + line('M94 64 L94 86 M106 64 L106 86', c.mark, 2.6)
  const legs = both(line(`M93 66 Q80 56 76 44 M94 70 Q76 64 68 54`, OUT, 3.6) + line(`M93 66 Q80 56 76 44 M94 70 Q76 64 68 54`, c.leg, 1.8))
  const head = `<ellipse cx="100" cy="50" rx="9" ry="8" fill="url(#inb)" stroke="${OUT}" stroke-width="1.2"/>` + both(bug(91, 47, 8, 9, c.mark)) + path('M95 42 L100 35 L105 42 Z', dark(c.shell, 0.3), OUT, 0.9)
  return { defs: defsOf(c), body: legs + wings + body + head, shadow: wings + body + head }
}

function mantis(c: Colors, ph: number): Drawn {
  const sn = 3 * wave(ph)
  const legs = both(leg([92, 96], [58, 88 + sn], [34, 112 + sn], 5, c.leg) + leg([92, 104], [58, 118 - sn], [44, 156 - sn], 5, c.leg))
  const arm = seg([[94, 72], [76, 70], [58, 64], [52, 50 + sn]], 9, 11, 'url(#inb)') + path(`M46 54 Q40 40 ${f(60)} ${f(20 + sn)} Q78 16 84 28 Q70 26 62 36 Q58 46 59 54 Z`, 'url(#inb)', OUT, 1.3) + [0, 1, 2, 3, 4].map((i) => `<path d="M${f(60 + i * 4)} ${f(42 - i * 3.6 + sn * 0.5)} l6 4 l-3 -6 Z" fill="#f0e8d0" stroke="${OUT}" stroke-width="0.6"/>`).join('')
  const ab = S([[100, 100, 9], [100, 112, 17], [100, 136, 21], [100, 160, 15], [100, 180, 3]])
  const cover = both(path('M99 98 Q76 108 76 142 Q80 172 98 186 Q101 140 99 98 Z', light(c.shell, 0.08), OUT, 1.3, 'fill-opacity="0.95"') + line('M97 104 Q84 130 94 176 M92 108 Q78 134 88 166', dark(c.shell, 0.4), 1, 'opacity="0.6"'))
  const thorax = path(tube(S([[100, 56, 6], [100, 66, 9], [100, 80, 7], [100, 96, 8], [100, 104, 6]])), 'url(#inb)', OUT, 1.4)
  const head = path('M80 48 Q86 38 100 34 Q114 38 120 48 Q112 58 100 62 Q88 58 80 48 Z', 'url(#inb)', OUT, 1.5) + both(bug(82, 47, 6.4, 7, c.mark) + line(`M96 38 Q86 20 ${f(68 + sn)} 14`, OUT, 3) + line(`M96 38 Q86 20 ${f(68 + sn)} 14`, c.leg, 1.4)) + path('M96 36 L100 29 L104 36 Z', dark(c.shell, 0.35), OUT, 0.8)
  return { defs: defsOf(c), body: legs + path(tube(ab), 'url(#inb)', OUT, 1.5) + cover + both(arm) + thorax + head, shadow: legs + both(arm) + path(tube(ab), 'url(#inb)', OUT, 1.5) + cover + thorax + head }
}

/** Long many-segmented crawlers: a centipede, or (fat, soft, legless) a grub; a leech is a smooth ribbon with a sucker. */
function crawler(c: Colors, o: Opts, ph: number): Drawn {
  const kind = String(o.kind)
  const cent = kind === 'centipede'
  const n = 16
  const amp = cent ? 15 : kind === 'leech' ? 13 : 5
  const w0 = cent ? 12.5 : kind === 'leech' ? 17 : 27
  const st: Station[] = Array.from({ length: n }, (_, i) => {
    const u = i / (n - 1)
    const w = w0 * (kind === 'leech' ? Math.sin(Math.PI * (0.16 + u * 0.74)) : u < 0.12 ? 0.75 + u * 2 : 1 - Math.max(0, u - 0.62) * (cent ? 1.4 : 1.9)) * (kind === 'grub' ? 1 + 0.05 * wave(ph, u * 2) : 1)
    return [100 + amp * Math.sin(u * 7.2 - ph * Math.PI * 2) * Math.min(1, u * 4), (cent ? 34 : 38) + u * (cent ? 150 : 136), w]
  })
  let legs = ''
  if (cent)
    for (let i = 1; i < n; i++)
      for (const s of [-1, 1]) {
        const p = st[i]
        const k = 5 * wave(ph, i * 0.22 + (s > 0 ? 0.5 : 0))
        const e: Pt = [p[0] + s * (p[2] + 24), p[1] + 9 + k + (i === n - 1 ? 14 : 0)]
        legs += seg([[p[0] + s * p[2] * 0.7, p[1]], [p[0] + s * (p[2] + 8), p[1] - 5], [p[0] + s * (p[2] + 17), p[1] - 3 + k], e], 5, 0.9, i % 2 ? c.leg : light(c.leg, 0.12))
      }
  const body = path(tube(st), 'url(#inb)', OUT, 1.6)
  let plates = ''
  if (kind !== 'leech')
    for (let i = n - 1; i > 0; i--) {
      const p = st[i]
      const h = cent ? 7.4 : 7
      plates += path(`M${f(p[0] - p[2])} ${f(p[1] - h)} Q${f(p[0])} ${f(p[1] - h - 5)} ${f(p[0] + p[2])} ${f(p[1] - h)} Q${f(p[0] + p[2] * 1.12)} ${f(p[1])} ${f(p[0] + p[2] * 0.9)} ${f(p[1] + h - 1)} Q${f(p[0])} ${f(p[1] + h + 4)} ${f(p[0] - p[2] * 0.9)} ${f(p[1] + h - 1)} Q${f(p[0] - p[2] * 1.12)} ${f(p[1])} ${f(p[0] - p[2])} ${f(p[1] - h)} Z`, 'url(#inb)', OUT, 1.1) + `<ellipse cx="${f(p[0] - p[2] * 0.3)}" cy="${f(p[1] - 2)}" rx="${f(p[2] * 0.36)}" ry="2.6" fill="#fff" opacity="0.28"/>`
    }
  else plates = line('M' + spine(st, 4).slice(4, -3).map((p) => `${f(p[0])} ${f(p[1])}`).join(' L'), c.mark, 3, 'opacity="0.7"') + rings(st, 11, dark(c.shell, 0.4), 1.1, 0.5) + blot('in', 'l', 94, 90, 7, 30)
  const h = st[0]
  const head = cent
    ? both(line(`M94 28 Q78 16 ${f(58 + 3 * wave(ph))} 18`, OUT, 4) + line(`M94 28 Q78 16 ${f(58 + 3 * wave(ph))} 18`, c.leg, 2.2) + path(`M88 36 Q74 28 ${f(84 - wave(ph))} 14 Q86 25 97 30 Z`, c.mark, OUT, 1.1)) + `<ellipse cx="100" cy="35" rx="14" ry="11" fill="url(#inb)" stroke="${OUT}" stroke-width="1.5"/>` + both(bug(92, 30, 2.8, 2.8, '#120c0a'))
    : kind === 'grub'
      ? path(tube(S([[100, 22, 7], [100, 28, 15], [100, 38, 18], [100, 48, 14]])), dark(c.mark, 0.1), OUT, 1.5) + both(path('M92 26 Q84 20 92 12 Q93 19 98 23 Z', '#2a1a10', OUT, 1) + bug(90, 32, 2.4, 2.4, '#120c0a'))
      : `<ellipse cx="${f(h[0])}" cy="${f(h[1] - 2)}" rx="10.4" ry="9" fill="#6a1a20" stroke="${OUT}" stroke-width="1.5"/><ellipse cx="${f(h[0])}" cy="${f(h[1] - 3)}" rx="5.4" ry="4.4" fill="#1a0608"/>` + Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2; return `<path d="M${f(h[0] + Math.cos(a) * 8.6 - 1.3)} ${f(h[1] - 2 + Math.sin(a) * 7.4)} h2.6 L${f(h[0] + Math.cos(a) * 5)} ${f(h[1] - 3 + Math.sin(a) * 4)} Z" fill="#f2ead4" stroke="${OUT}" stroke-width="0.4"/>` }).join('')
  return { defs: defsOf(c), body: legs + body + plates + head, shadow: legs + body + head }
}

/** An ankheg: a long plated burrower with great mandibles and mantis forelimbs. */
function ankheg(c: Colors, ph: number): Drawn {
  const sw = 4 * wave(ph, 0.2)
  const n = 2.4 * wave(ph)
  const st: Station[] = [[100, 60, 20], [100, 72, 27], [100, 88, 28], [100, 106, 26], [100 + sw * 0.3, 124, 22], [100 + sw, 144, 17], [100 + sw * 1.8, 166, 11], [100 + sw * 2.4, 188, 2]]
  const legs = both([0, 1, 2].map((i) => leg([78 + i * 2, 86 + i * 16], [46 + i * 3, 76 + i * 18 + 3 * wave(ph, i * 0.3)], [24 + i * 6, 96 + i * 26 + 3 * wave(ph, i * 0.3)], 9, c.leg)).join('') + seg([[80, 70], [62, 68], [48, 58], [50, 40]], 13, 10, 'url(#inb)') + path(`M42 44 Q38 28 ${f(58 - n)} 10 Q56 26 60 40 Q52 50 42 44 Z`, c.mark, OUT, 1.2))
  const body = path(tube(st), 'url(#inb)', OUT, 1.6)
  const sp = spine(st, 4)
  let plates = ''
  for (let i = sp.length - 3; i > 1; i -= 3) { const p = sp[i]; plates += path(`M${f(p[0] - p[2] * 1.04)} ${f(p[1] - 6)} Q${f(p[0])} ${f(p[1] - 13)} ${f(p[0] + p[2] * 1.04)} ${f(p[1] - 6)} L${f(p[0] + p[2] * 0.9)} ${f(p[1] + 5)} Q${f(p[0])} ${f(p[1] + 11)} ${f(p[0] - p[2] * 0.9)} ${f(p[1] + 5)} Z`, 'url(#inb)', OUT, 1.2) + line(`M${f(p[0])} ${f(p[1] - 8)} L${f(p[0])} ${f(p[1] + 6)}`, c.mark, 2.4, 'opacity="0.6"') }
  const head = both(path(`M86 40 Q64 34 ${f(76 - n)} 8 Q80 24 96 32 Z`, c.mark, OUT, 1.3) + line(`M90 40 Q72 26 ${f(54 + n)} 24`, OUT, 3.6) + line(`M90 40 Q72 26 ${f(54 + n)} 24`, c.leg, 1.8)) + path(tube(S([[100, 28, 9], [100, 34, 16], [100, 46, 22], [100, 58, 20], [100, 66, 8]])), 'url(#inb)', OUT, 1.6) + both(bug(86, 40, 5, 6, '#e8c02a')) + path('M94 30 L100 38 L106 30 Z', '#4a1a14', OUT, 0.9) + blot('in', 'l', 92, 50, 10, 8)
  return { defs: defsOf(c), body: legs + body + plates + head, shadow: legs + body + head }
}

/** A rust monster: an armadillo of a bug with two feathery feelers and a paddled tail. */
function rust(c: Colors, ph: number): Drawn {
  const sw = 5 * wave(ph, 0.2)
  const fe = 4 * wave(ph)
  const legs = walking({ root: [74, 82], foot: [64, 66], w: [18, 12] }, { root: [73, 122], foot: [63, 138], w: [24, 12.5] }, { fill: c.leg, skin: c.leg, claw: '#e8dcc0', toes: 3, nail: 7 }, ph)
  const tail = path(taper([[100, 134], [102 + sw * 0.4, 150], [100 + sw, 164], [100 + sw * 1.5, 178]], 18, 5), 'url(#inb)', OUT, 1.4) + both(path(`M${f(100)} 170 Q82 168 76 184 Q92 188 ${f(100)} 180 Z`, c.mark, OUT, 1.1))
  const st = S([[100, 58, 17], [100, 70, 27], [100, 90, 32], [100, 112, 31], [100, 130, 22], [100, 140, 9]])
  const body = path(tube(st), 'url(#inb)', OUT, 1.6)
  let plates = ''
  for (let i = 5; i >= 0; i--) { const y = 70 + i * 12; const w = [27, 31, 33, 32, 27, 18][i]; plates += path(`M${100 - w} ${y - 4} Q100 ${y - 16} ${100 + w} ${y - 4} L${100 + w + 4} ${y + 8} Q100 ${y + 15} ${100 - w - 4} ${y + 8} Z`, 'url(#inb)', OUT, 1.2) + line(`M${100 - w * 0.6} ${y - 4} Q${100 - w * 0.2} ${y - 9} ${100 + w * 0.2} ${y - 9}`, light(c.shell, 0.5), 1.6, 'opacity="0.5"') }
  const feel = (d: string): string => line(d, OUT, 5) + line(d, c.mark, 3)
  const f1 = `M94 44 Q82 28 ${f(64 + fe)} 24 Q50 22 ${f(42 + fe)} 8`
  const feelers = both(feel(f1) + [0, 1, 2, 3, 4, 5].map((i) => { const p: Pt[] = [[84, 32], [76, 28], [66, 24], [57, 22], [49, 17], [44, 11]]; const q = p[i]; return line(`M${f(q[0] + fe * 0.6)} ${q[1]} l-5 7 M${f(q[0] + fe * 0.6)} ${q[1]} l2 -8`, OUT, 3.2) + line(`M${f(q[0] + fe * 0.6)} ${q[1]} l-5 7 M${f(q[0] + fe * 0.6)} ${q[1]} l2 -8`, c.mark, 1.7) }).join(''))
  const head = path(tube(S([[100, 36, 7], [100, 42, 13], [100, 52, 16], [100, 62, 12]])), 'url(#inb)', OUT, 1.5) + both(bug(89, 47, 3.6, 4.4, '#1a120c')) + line('M94 39 Q100 43 106 39', OUT, 1.6)
  return { defs: defsOf(c), body: legs + tail + body + plates + feelers + head, shadow: legs + tail + body + head }
}

export const INSECT_KINDS = ['ant', 'wasp', 'fly', 'dragonfly', 'mantis', 'centipede', 'grub', 'leech', 'ankheg', 'rust-monster'] as const
export const INSECT_SLOTS = { shell: 'Shell or skin', leg: 'Legs and feelers', mark: 'Bands, jaws, markings', wing: 'Wings' }
export const INSECT_PRESETS: Record<string, Colors> = {
  ant: { shell: '#6a2e1e', leg: '#4a2014', mark: '#3a1810', wing: '#d8e4ea' },
  wasp: { shell: '#e0a82a', leg: '#5a3a14', mark: '#1e1610', wing: '#d8e0e4' },
  fly: { shell: '#3e4a58', leg: '#24282e', mark: '#1e242a', wing: '#d0dce4' },
  dragonfly: { shell: '#2e7a8a', leg: '#22343a', mark: '#7ae0c0', wing: '#d8f0f4' },
  mantis: { shell: '#6a9a3a', leg: '#4a7028', mark: '#d8c83a', wing: '#c8e0a0' },
  centipede: { shell: '#7a2e1a', leg: '#d08a2a', mark: '#2a1410', wing: '#d8e4ea' },
  grub: { shell: '#e0cfa4', leg: '#a88a5a', mark: '#7a4a28', wing: '#d8e4ea' },
  leech: { shell: '#3a4a34', leg: '#2a3426', mark: '#b88a2a', wing: '#d8e4ea' },
  ankheg: { shell: '#8a6a3a', leg: '#6a4c28', mark: '#d8c48a', wing: '#d8e4ea' },
  'rust-monster': { shell: '#a85a2a', leg: '#c08a5a', mark: '#e0b06a', wing: '#d8e4ea' },
  black: { shell: '#2a2a30', leg: '#1c1c22', mark: '#c83a24', wing: '#b8b8c8' },
  venom: { shell: '#5a7a2a', leg: '#3a4a1e', mark: '#c84ae0', wing: '#d8f0b8' }
}
export const insectPreset = (o: Opts): string => String(o.kind)
export function drawInsect(c: Colors, o: Opts, phase: number): Drawn {
  switch (o.kind) {
    case 'wasp':
    case 'fly':
      return wasp(c, o, phase)
    case 'dragonfly':
      return dragonfly(c, phase)
    case 'mantis':
      return mantis(c, phase)
    case 'centipede':
    case 'grub':
    case 'leech':
      return crawler(c, o, phase)
    case 'ankheg':
      return ankheg(c, phase)
    case 'rust-monster':
      return rust(c, phase)
    default:
      return ant(c, phase)
  }
}
