/**
 * Monsters that no other drawing could stand in for, seen from above: a tall brain-eater with two long feelers, a vast
 * brain in its pool, a tentacled frog as big as a barn, snails (one with maces for feelers), a spider with an eel's neck,
 * scorpion folk, a bone-jawed mocker with a stag's body, and a golden hoofed beast of the sky. Neutral names, original designs.
 */

import { OUT, TAU, both, dark, eye, f, glow, light, line, mix, path, radial, taper, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { at, furPoints, furStrokes, rng, smooth, tube, type Station } from './furKit'
import { bruteArms, fist } from './brute'
import { blot, soft, vol } from './volume'
import { backPlates, scaleRows } from './wyrms'

const S = (p: [number, number, number][]): Station[] => p
const defs = (c: Colors, x0 = 64, x1 = 136): string => vol('odb', c.body, x0, x1) + radial('odh', c.body, { lift: 0.32, drop: 0.45 }) + radial('odp', c.part, { lift: 0.3, drop: 0.45 }) + glow('odg', c.eye) + soft('od')
const shade = (x: number, y: number, rx: number, ry: number, o = 0.34): string => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="#0b0806" opacity="${o}"/>`

/** A tentacle through its stations: ridged along the back, suckers along the inner side (s is that side). */
function feeler(p: Station[], s: number, c: Colors, o: { fill?: string; suckers?: number; from?: number } = {}): string {
  const n = o.suckers ?? 8
  const from = o.from ?? 0.25
  const w = p[0][2]
  const ridges = Array.from({ length: 12 }, (_, i) => { const u = 0.1 + i * 0.075; return `M${at(p, u, -s * 0.92).map(f).join(' ')} L${at(p, u + 0.012, s * 0.1).map(f).join(' ')}` }).join('')
  const cups = Array.from({ length: n }, (_, i) => { const u = from + ((0.94 - from) * i) / Math.max(1, n - 1); const [x, y] = at(p, u, s * 0.6); const r = w * 0.36 * (1 - 0.62 * u); return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${c.pale}" stroke="${OUT}" stroke-width="0.8"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.4)}" fill="${dark(c.pale, 0.5)}"/>` }).join('')
  return path(tube(p), o.fill ?? 'url(#odh)', OUT, 1.5) + line(ridges, dark(c.body, 0.5), 1.3, 'opacity="0.6"') + cups
}

/** A frog the size of a barn: a mouth as wide as its head, a tongue, three eyes on one stalk, two pairs of tentacles for forelegs. */
function frogMaw(c: Colors, ph: number): Drawn {
  const q = (k: number): number => 6 * wave(ph, k)
  // hind legs folded as a sitting frog's are, long webbed toes ahead
  const web = (x: number, y: number): string => { const t = [-0.75, -0.25, 0.25, 0.75].map((a): Pt => [x + Math.sin(a) * 21, y - Math.cos(a) * 21]); return path(`M${x - 5} ${y + 4} L${t.map((p, i) => `${f(p[0])} ${f(p[1])}` + (i < 3 ? ` Q${f(x + Math.sin(-0.5 + i * 0.5) * 11)} ${f(y - Math.cos(-0.5 + i * 0.5) * 11)}` : '')).join(' ')} L${x + 6} ${y + 4} Z`, dark(c.body, 0.25), OUT, 1.3) + t.map((p) => line(`M${x} ${y} L${f(p[0])} ${f(p[1])}`, dark(c.body, 0.55), 1.4) + `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="2.8" fill="${c.body}" stroke="${OUT}" stroke-width="1"/>`).join('') }
  const leg = web(36, 138) + path(taper([[62, 158], [44, 162], [34, 152], [37, 138]], 17, 10), 'url(#odh)', OUT, 1.5) + path(tube(S([[72, 122, 15], [58, 130, 19], [48, 144, 17], [52, 160, 12], [64, 166, 6]])), 'url(#odh)', OUT, 1.7) + line('M54 130 Q42 142 48 156', light(c.body, 0.5), 2.2, 'opacity="0.35"') + [[58, 134, 3], [50, 146, 2.4], [62, 146, 2]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${dark(c.body, 0.3)}" opacity="0.7"/>`).join('')
  const arm = (s: number): string =>
    feeler(S([[100 + s * 34, 98, 10], [100 + s * 56, 100 + q(0.3) * 0.2, 9], [100 + s * 74, 90 + q(0.3) * 0.5, 7.6], [100 + s * 82, 72 + q(0.3) * 0.8, 6], [100 + s * 74, 56 + q(0.3), 4.4], [100 + s * 65, 62 + q(0.3), 2]]), -s, c, { fill: 'url(#odp)' }) +
    feeler(S([[100 + s * 32, 80, 10], [100 + s * 50, 72 + q(0) * 0.2, 9], [100 + s * 60, 54 + q(0) * 0.5, 7.6], [100 + s * 57, 34 + q(0) * 0.8, 6], [100 + s * 45, 18 + q(0), 4.4], [100 + s * 36, 24 + q(0), 2]]), -s, c, { fill: 'url(#odp)' })
  const st = S([[100, 38, 20], [100, 46, 32], [100, 60, 41], [100, 78, 43], [100, 100, 47], [100, 122, 46], [100, 142, 36], [100, 156, 18], [100, 162, 5]])
  const r = rng(8)
  const blotch = Array.from({ length: 15 }, () => { const [x, y] = at(st, 0.36 + r() * 0.56, -0.75 + r() * 1.5); const k = 4 + r() * 5; return path(smooth(Array.from({ length: 7 }, (_, i): Pt => { const a = (i / 7) * TAU; const d = k * (0.75 + r() * 0.5); return [x + Math.cos(a) * d * 1.2, y + Math.sin(a) * d] })), dark(c.body, 0.42), 'none', 0, 'opacity="0.6"') }).join('')
  const warts = Array.from({ length: 34 }, () => { const [x, y] = at(st, 0.3 + r() * 0.64, -0.86 + r() * 1.72); const k = 1.4 + r() * 2.4; return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(k)}" fill="${light(c.body, 0.16)}" stroke="${dark(c.body, 0.6)}" stroke-width="0.9"/><circle cx="${f(x - k * 0.3)}" cy="${f(y - k * 0.3)}" r="${f(k * 0.35)}" fill="#fff" opacity="0.5"/>` }).join('')
  const body = path(tube(st), 'url(#odb)', OUT, 1.9) + blotch + blot('od', 'l', 82, 92, 20, 28) + blot('od', 'd', 126, 118, 18, 32) + both(line('M88 74 Q74 96 78 132', dark(c.body, 0.55), 2.6, 'opacity="0.55"') + line('M86 74 Q72 96 76 130', light(c.body, 0.4), 1.4, 'opacity="0.4"')) + warts
  // the gape: the lower lip juts out ahead with its teeth, the tongue lolls over it
  const lick = 6 * wave(ph, 0.15)
  const jaw = path('M62 56 Q64 26 100 22 Q136 26 138 56 Q120 44 100 44 Q80 44 62 56 Z', dark(c.pale, 0.12), OUT, 1.8) + path('M68 52 Q72 32 100 29 Q128 32 132 52 Q118 42 100 42 Q82 42 68 52 Z', '#4a0f1a', OUT, 1.2)
  const lower = Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (1.08 + i * 0.084); const [x, y] = [100 + Math.cos(a) * 33, 53 + Math.sin(a) * 25]; return path(`M${f(x - 2.6)} ${f(y - 1)} L${f(x - Math.cos(a) * 4)} ${f(y + 8)} L${f(x + 2.6)} ${f(y - 1)} Z`, '#f2e8cc', OUT, 0.8) }).join('')
  const tongue = path(taper([[100, 46], [100, 30], [96 + lick * 0.5, 18], [104 + lick, 6]], 12, 7), '#c24a5e', OUT, 1.4) + line(`M100 42 Q99 26 ${f(103 + lick)} 9`, '#7a2234', 1.4, 'opacity="0.7"')
  const upper = Array.from({ length: 9 }, (_, i) => { const x = 74 + i * 6.5; const y = 47.5 - 4 * Math.sin(((x - 66) / 68) * Math.PI) ; return path(`M${f(x - 2.4)} ${f(y + 1)} L${f(x)} ${f(y - 7)} L${f(x + 2.4)} ${f(y + 1)} Z`, '#f2e8cc', OUT, 0.8) }).join('')
  const lip = line('M62 56 Q80 43 100 43 Q120 43 138 56', dark(c.body, 0.5), 4.4) + line('M63 56.6 Q80 44.6 100 44.6 Q120 44.6 137 56.6', light(c.body, 0.3), 1.8, 'opacity="0.7"') + both(`<ellipse cx="92" cy="52" rx="1.7" ry="2.4" fill="${OUT}"/>`)
  // the stalk, bending a little, with an eye to each side and one ahead
  const lean = 2.4 * wave(ph, 0.35)
  const stalk = shade(104, 74, 17, 15) + path(tube(S([[100, 82, 10], [100 + lean * 0.4, 76, 9.4], [100 + lean, 69, 11]])), 'url(#odp)', OUT, 1.5) + `<g transform="translate(${f(lean)} 0)"><ellipse cx="100" cy="65" rx="15" ry="13" fill="url(#odp)" stroke="${OUT}" stroke-width="1.6"/>` + both(eye(88.6, 66, 4.8, 5, c.eye, true, 24) + line('M82.6 63 Q86 58.6 92 60.4', dark(c.part, 0.5), 2)) + eye(100, 56.6, 5.4, 4.6, c.eye, true, 0) + line('M93.6 57 Q100 49.6 106.4 57', dark(c.part, 0.5), 2) + '</g>'
  const g = both(leg) + arm(-1) + arm(1)
  return { defs: defs(c, 54, 146), body: g + body + jaw + lower + tongue + upper + lip + stalk, shadow: g + path(tube(st), OUT) + jaw }
}

/** A snail: a great whorled shell on a rippling foot; the flail kind has five spiked maces on stalks for feelers. */
function snail(c: Colors, flail: boolean, ph: number): Drawn {
  const sw = 3 * wave(ph)
  const st = S([[100, 34, 11], [100, 42, 17], [100, 56, 20], [100, 74, 25], [100, 100, 31], [100, 128, 28], [100, 152, 19], [100 + sw * 0.5, 172, 10], [100 + sw, 190, 1.6]])
  // the frilled edge of the foot ripples from back to front
  const frill = [-1, 1].map((s) => { const p = Array.from({ length: 26 }, (_, i) => at(st, 0.12 + i * 0.033, s * (1.13 + 0.09 * Math.sin(i * 1.7 + ph * TAU)))); return p }) as [Pt[], Pt[]]
  const skirt = path(smooth([...frill[0], ...frill[1].slice().reverse()]), dark(c.body, 0.2), OUT, 1.6)
  const foot = skirt + path(tube(st), 'url(#odb)', OUT, 1.5) + scaleRows(st, c.body, { rows: 28, n: 6, from: 0.03, to: 0.95, w: 1.2 })
  const mace = (p: Station[], k: number): string => {
    const [x, y] = at(p, 1)
    const spikes = Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * TAU + 0.2; return path(`M${f(x + Math.cos(a - 0.24) * k * 0.86)} ${f(y + Math.sin(a - 0.24) * k * 0.86)} L${f(x + Math.cos(a) * k * 1.62)} ${f(y + Math.sin(a) * k * 1.62)} L${f(x + Math.cos(a + 0.24) * k * 0.86)} ${f(y + Math.sin(a + 0.24) * k * 0.86)} Z`, c.pale, OUT, 1) }).join('')
    return path(tube(p), 'url(#odh)', OUT, 1.4) + Array.from({ length: 7 }, (_, i) => line(`M${at(p, 0.14 + i * 0.1, -0.9).map(f).join(' ')} L${at(p, 0.14 + i * 0.1, 0.9).map(f).join(' ')}`, dark(c.body, 0.5), 1.2, 'opacity="0.6"')).join('') + spikes + `<circle cx="${f(x)}" cy="${f(y)}" r="${k}" fill="${dark(c.part, 0.15)}" stroke="${OUT}" stroke-width="1.4"/>` + [[-0.4, -0.4], [0.45, -0.1], [-0.05, 0.5]].map(([a, b]) => path(`M${f(x + (a - 0.22) * k)} ${f(y + (b + 0.16) * k)} L${f(x + a * k)} ${f(y + (b - 0.32) * k)} L${f(x + (a + 0.22) * k)} ${f(y + (b + 0.16) * k)} Z`, c.pale, OUT, 0.8)).join('') + `<ellipse cx="${f(x - k * 0.4)}" cy="${f(y - k * 0.56)}" rx="${f(k * 0.3)}" ry="${f(k * 0.18)}" fill="#fff" opacity="0.4"/>`
  }
  let feel = ''
  if (flail) for (const k of [-2, 2, -1, 1, 0]) { const q = 7 * wave(ph, k * 0.21); feel += mace(S([[100 + k * 6, 46, 6], [100 + k * 14 + q * 0.2, 36 + Math.abs(k) * 3, 5.4], [100 + k * 23 + q * 0.6, 28 + Math.abs(k) * 5, 4.6], [100 + k * 32 + q, 18 + Math.abs(k) * 10 - q * 0.2, 4]]), 9) }
  else feel = both(path(tube(S([[95, 42, 4], [89, 28 + sw * 0.4, 3.4], [83, 14 + sw, 3]])), 'url(#odh)', OUT, 1.3) + `<circle cx="83" cy="${f(12 + sw)}" r="5" fill="url(#odh)" stroke="${OUT}" stroke-width="1.3"/><circle cx="82.6" cy="${f(10.6 + sw)}" r="2.4" fill="${OUT}"/><circle cx="81.8" cy="${f(9.8 + sw)}" r="0.8" fill="#fff"/>` + path(tube(S([[97, 38, 2.8], [94, 30, 2.4], [93, 23, 2]])), 'url(#odh)', OUT, 1.1))
  const face = path('M92 38 Q100 33 108 38 Q100 45 92 38 Z', '#3a1418', OUT, 1.2)
  // the shell: a spiral of growing chambers, each one a wedge lit on its upper left
  const cx = 101, cy = 112
  const turns = 2.75
  const R = (t: number): number => 5 + 42 * Math.pow(t, 1.5)
  const A = (t: number): number => -Math.PI * 0.42 - (1 - t) * turns * TAU
  const pt = (t: number, k = 1): Pt => [cx + Math.cos(A(t)) * R(t) * k, cy + Math.sin(A(t)) * R(t) * k]
  const outline = Array.from({ length: 46 }, (_, i) => pt(1 - (i / 45) / turns))
  let shell = shade(101, 119, 38, 38) + path(smooth(outline), 'url(#odp)', OUT, 2)
  const hues = flail ? [c.part, mix(c.part, c.eye, 0.34), mix(c.part, '#d86a9a', 0.32), mix(c.part, '#e8c04a', 0.34)] : [c.part, dark(c.part, 0.16), light(c.part, 0.1), dark(c.part, 0.08)]
  const N = 40
  for (let i = N - 1; i >= 0; i--) {
    const [t0, t1] = [i / N, (i + 1) / N]
    const inner = (t: number): Pt => { const s = t - 1 / turns; return s > 0 ? pt(s) : [cx, cy] }
    const q = Array.from({ length: 5 }, (_, k) => t0 + ((t1 - t0) * k) / 4)
    shell += path(`M${q.map((t) => pt(t).map(f).join(' ')).join(' L')} L${q.slice().reverse().map((t) => inner(t).map(f).join(' ')).join(' L')} Z`, hues[i % 4], dark(c.part, 0.62), 1.1)
    const m = (t0 + t1) / 2
    const [p, z] = [pt(m, 0.95), inner(m)]
    const lit = Math.cos(A(m) + Math.PI * 0.75)
    shell += line(`M${f(z[0] + (p[0] - z[0]) * 0.25)} ${f(z[1] + (p[1] - z[1]) * 0.25)} L${f(z[0] + (p[0] - z[0]) * 0.92)} ${f(z[1] + (p[1] - z[1]) * 0.92)}`, lit > 0 ? light(hues[i % 4], 0.55) : dark(hues[i % 4], 0.5), 2.2, `opacity="${f(0.25 + 0.4 * Math.abs(lit))}"`)
  }
  const coil = 'M' + Array.from({ length: 90 }, (_, i) => pt(i / 89).map(f).join(' ')).join(' L')
  shell += line(coil, OUT, 3) + `<g transform="translate(-1 -1.4)">${line(coil, light(c.part, 0.5), 1.2, 'opacity="0.55"')}</g>` + blot('od', 'l', 82, 92, 20, 18) + blot('od', 'd', 112, 124, 17, 16)
  const shimmer = flail ? [[80, 88], [122, 100], [92, 138], [114, 78]].map(([x, y], i) => { const r = 4 * Math.max(0, wave(ph, i * 0.25)); return r > 0.4 ? path(`M${x} ${f(y - r)} Q${x} ${y} ${f(x + r)} ${y} Q${x} ${y} ${x} ${f(y + r)} Q${x} ${y} ${f(x - r)} ${y} Q${x} ${y} ${x} ${f(y - r)} Z`, '#fff', 'none', 0) : '' }).join('') : ''
  const slime = `<ellipse cx="100" cy="166" rx="26" ry="32" fill="${light(c.body, 0.5)}" opacity="0.18"/>`
  return { defs: defs(c, 66, 134), under: slime, body: foot + feel + face + shell + shimmer, shadow: foot + feel + path(smooth(outline), OUT) }
}

/** Scorpion folk: a hunter's chest and arms rising out of a scorpion's body, eight legs, the sting curled over its back. */
function scorpionFolk(c: Colors, ph: number): Drawn {
  const legs = [0, 1, 2, 3].map((i) => {
    const q = 3 * wave(ph, i * 0.27)
    const one = (s: number, d: number): string => {
      const y = 100 + i * 10
      const knee: Pt = [100 + s * [50, 56, 57, 52][i], y - [16, 8, 0, -6][i] + d * 0.4]
      const tip: Pt = [100 + s * [64, 76, 78, 68][i], y + [6, 18, 30, 42][i] + d]
      return path(taper([knee, [knee[0] + s * 8, knee[1] + 3], [tip[0] - s * 1, tip[1] - 14], tip], 7.4, 1), dark(c.part, 0.16), OUT, 1.3) + path(taper([[100 + s * 20, y], [100 + s * 30, y - 6], [knee[0] - s * 8, knee[1] - 2], knee], 9.4, 7), 'url(#odp)', OUT, 1.4) + `<circle cx="${f(knee[0])}" cy="${f(knee[1])}" r="4.4" fill="${light(c.part, 0.16)}" stroke="${OUT}" stroke-width="1.1"/>`
    }
    return one(-1, q) + one(1, -q)
  }).join('')
  // lapped plates from front to back
  let plates = ''
  for (let i = 6; i >= 0; i--) { const y = 92 + i * 10.4; const w = [23, 27, 29, 28.4, 26, 22, 17][i]; plates += path(`M${f(100 - w)} ${f(y)} Q100 ${f(y - 9)} ${f(100 + w)} ${f(y)} Q${f(100 + w * 1.02)} ${f(y + 9)} ${f(100 + w * 0.86)} ${f(y + 13)} Q100 ${f(y + 20)} ${f(100 - w * 0.86)} ${f(y + 13)} Q${f(100 - w * 1.02)} ${f(y + 9)} ${f(100 - w)} ${f(y)} Z`, 'url(#odp)', OUT, 1.6) + line(`M${f(100 - w * 0.8)} ${f(y + 1)} Q${f(100 - w * 0.3)} ${f(y - 4)} ${f(100 + w * 0.1)} ${f(y - 4)}`, light(c.part, 0.55), 2, 'opacity="0.55"') + line(`M${f(100 - w * 0.8)} ${f(y + 11.6)} Q100 ${f(y + 18)} ${f(100 + w * 0.8)} ${f(y + 11.6)}`, dark(c.part, 0.55), 2, 'opacity="0.6"') }
  // the tail goes back, out to one side and forward again over the plates
  const w = 4 * wave(ph, 0.2)
  const tail: Pt[] = [[100, 170], [112, 179], [126, 179 + w * 0.2], [138, 171 + w * 0.4], [142, 157 + w * 0.6], [137, 143 + w * 0.8], [126, 134 + w]]
  const beads = `<g transform="translate(6 7)" opacity="0.3">${tail.slice(2).map(([x, y]) => `<circle cx="${f(x)}" cy="${f(y)}" r="9" fill="#0b0806"/>`).join('')}</g>` + tail.map(([x, y], i) => { const r = 10.4 - i * 0.55; return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="url(#odp)" stroke="${OUT}" stroke-width="1.5"/><ellipse cx="${f(x - r * 0.3)}" cy="${f(y - r * 0.36)}" rx="${f(r * 0.36)}" ry="${f(r * 0.22)}" fill="#fff" opacity="0.35"/>` }).join('')
  const e = tail[6]
  const sting = path(`M${f(e[0] + 4)} ${f(e[1] - 6)} Q${f(e[0] - 6)} ${f(e[1] - 12)} ${f(e[0] - 12)} ${f(e[1] - 4)} Q${f(e[0] - 20)} ${f(e[1] - 12)} ${f(e[0] - 18)} ${f(e[1] - 26)} Q${f(e[0] - 10)} ${f(e[1] - 20)} ${f(e[0] - 1)} ${f(e[1] - 16)} Q${f(e[0] + 6)} ${f(e[1] - 12)} ${f(e[0] + 4)} ${f(e[1] - 6)} Z`, dark(c.part, 0.5), OUT, 1.4) + `<circle cx="${f(e[0] - 18)}" cy="${f(e[1] - 27)}" r="${f(1.8 + 0.7 * wave(ph))}" fill="${c.eye}" stroke="${OUT}" stroke-width="0.6"/>`
  // hooked swords, one in each fist
  const sword = path('M-2 -4 Q-5 -20 1 -31 Q7 -40 17 -38 Q9 -33 6 -25 Q3 -14 4 -4 Z', '#c8ccd2', OUT, 1.3) + line('M0 -6 Q-2 -20 3 -29 Q7 -35 12 -36.6', '#ffffff', 1.3, 'opacity="0.8"') + path('M-7 -8 L8 -8 L7 -4 L-6 -4 Z', '#8a6a34', OUT, 1.1) + line('M0.6 0 V11', OUT, 5.4) + line('M0.6 0 V10', '#5a3a22', 3.4)
  const hold = sword + `<g transform="rotate(6)">${fist('url(#odh)', c.body, 7.4)}</g>`
  const band = (el: Pt, h: Pt): string => { const [x, y] = [h[0] * 0.62 + el[0] * 0.38, h[1] * 0.62 + el[1] * 0.38]; return path(`M${f(x - 7)} ${f(y - 1)} Q${f(x)} ${f(y - 5)} ${f(x + 7)} ${f(y + 1)} L${f(x + 6)} ${f(y + 8)} Q${f(x)} ${f(y + 3)} ${f(x - 7.6)} ${f(y + 6)} Z`, '#8a6a34', OUT, 1.1) }
  const arms = bruteArms({ fill: 'url(#odh)', skin: c.body, claw: c.pale, sh: [71, 76], elbow: [48, 70], hand: [54, 46], w: [20, 14, 10], end: hold, over: true, ahead: 7, on: band }, ph)
  const chest = shade(103, 88, 28, 14) + path(tube(S([[100, 62, 14], [100, 68, 27], [100, 77, 32], [100, 87, 27], [100, 96, 16], [100, 101, 5]])), 'url(#odb)', OUT, 1.7) + line('M100 78 V98', dark(c.body, 0.5), 1.9, 'opacity="0.55"') + both(line('M95 80 Q82 78 77 88 M93 91 Q86 92 84 96', dark(c.body, 0.5), 1.7, 'opacity="0.5"') + path('M70 66 Q82 60 88 68 Q84 80 72 82 Q64 76 70 66 Z', 'url(#odp)', OUT, 1.4) + line('M70 70 Q77 65 84 69', light(c.part, 0.5), 1.6, 'opacity="0.6"'))
  const braid = path(taper([[100, 72], [103, 84], [97, 94], [101, 106]], 10, 3), dark(c.part, 0.5), OUT, 1.3) + line('M96.6 82 l6.4 -2 M95 90 l6 -1 M96 98 l6 0', light(c.part, 0.3), 1.3, 'opacity="0.7"')
  const head = shade(102, 72, 15, 13) + path('M88 60 Q89 50 100 48.6 Q111 50 112 60 Z', c.body, OUT, 1.2) + path('M97.6 51 Q97.6 45.6 100 44.8 Q102.4 45.6 102.4 51 Z', light(c.body, 0.1), OUT, 1) + both(`<ellipse cx="93" cy="53.4" rx="2.4" ry="1.5" fill="${c.eye}" stroke="${OUT}" stroke-width="0.8"/>`) + `<ellipse cx="100" cy="65" rx="14.4" ry="14" fill="${dark(c.part, 0.5)}" stroke="${OUT}" stroke-width="1.5"/>` + line('M100 52 Q97 62 100 74 M92 54 Q88 64 95 74 M108 54 Q112 64 105 74 M87.6 60 Q87 68 91 73 M112.4 60 Q113 68 109 73', light(c.part, 0.24), 1.4, 'opacity="0.6"') + line('M86 62 Q100 54 114 62', '#8a6a34', 3.4) + line('M86.6 61.4 Q100 53.4 113.4 61.4', '#e0b860', 1.4) + braid
  return { defs: defs(c, 68, 132), body: legs + plates + beads + sting + arms + chest + head, shadow: legs + plates + tail.map(([x, y]) => `<circle cx="${f(x)}" cy="${f(y)}" r="9.6"/>`).join('') + arms + chest + head }
}

/** Hooved legs for a deer-like body: slim shanks, a cloven hoof set just beside it. */
const hooves = (c: Colors, ph: number, fore: [Pt, Pt], hind: [Pt, Pt], o: { w?: [number, number, number]; hoof?: string } = {}): string => {
  const [wf, wh, sh] = o.w ?? [20, 27, 9]
  const one = (root: Pt, at0: Pt, w: number, d: number): string => {
    const [x, y] = [at0[0], at0[1] + d]
    const hoof = path(`M${f(x - sh * 0.7)} ${f(y + 5)} Q${f(x - sh * 0.86)} ${f(y - 5)} ${f(x - 1)} ${f(y - 9)} L${f(x)} ${f(y + 1)} L${f(x + 1)} ${f(y - 9)} Q${f(x + sh * 0.86)} ${f(y - 5)} ${f(x + sh * 0.7)} ${f(y + 5)} Z`, o.hoof ?? '#2a2018', OUT, 1.2) + line(`M${f(x - sh * 0.46)} ${f(y + 2)} Q${f(x - sh * 0.5)} ${f(y - 3)} ${f(x - 2.4)} ${f(y - 6)}`, light(o.hoof ?? '#2a2018', 0.4), 1.2, 'opacity="0.7"')
    return hoof + path(taper([[root[0] + 4, root[1] + 2], [root[0] - 5, root[1]], [x - 1, y + 8], [x, y + 3]], w * 0.72, sh), 'url(#odh)', OUT, 1.4) + `<ellipse cx="${f(root[0])}" cy="${f(root[1])}" rx="${f(w * 0.42)}" ry="${f(w * 0.6)}" fill="url(#odh)" stroke="${OUT}" stroke-width="1.4" transform="rotate(12 ${f(root[0])} ${f(root[1])})"/>` + furStrokes(furPoints([[root[0], root[1] - w * 0.4, w * 0.22], [root[0] - 1, root[1], w * 0.34], [root[0], root[1] + w * 0.4, w * 0.2]], 13, 5, { fan: 1 }), 6, dark(c.body, 0.5), 1, 0.5)
  }
  const s = 5 + 2.4 * wave(ph, 0.1)
  const flip = (g: string): string => `<g transform="translate(200 0) scale(-1 1)">${g}</g>`
  return one(hind[0], hind[1], wh, s * 0.8) + flip(one(hind[0], hind[1], wh, -s * 0.8)) + one(fore[0], fore[1], wf, -s) + flip(one(fore[0], fore[1], wf, s))
}

/** A mocker of voices: a stag's lean body and hooves, a hyena's spotted hide and mane, and a badger's long head with ridges of bone for teeth. */
function mocker(c: Colors, ph: number): Drawn {
  const w = 6 * wave(ph, 0.2)
  const st = S([[100, 60, 13], [100, 70, 21], [100, 84, 24], [100, 102, 19], [100, 120, 17], [100, 136, 20], [100, 150, 14], [100, 158, 5]])
  const legs = hooves(c, ph, [[81, 86], [71, 78]], [[82, 137], [71, 146]])
  const tl = S([[100, 152, 5], [102 + w * 0.3, 164, 4], [97 + w * 0.8, 176, 3.4], [101 + w * 1.2, 186, 3]])
  const tuft = [-1, 1, 0].map((k) => path(taper([[101 + w * 1.2, 182], [101 + w * 1.3 + k * 6, 187], [101 + w * 1.4 + k * 6, 192], [101 + w * 1.5 + k * 2, 199]], 7, 1), k ? c.part : dark(c.part, 0.2), OUT, 1)).join('')
  const r = rng(14)
  const spots = Array.from({ length: 24 }, () => { const [x, y] = at(st, 0.24 + r() * 0.66, (r() < 0.5 ? -1 : 1) * (0.25 + r() * 0.58)); const k = 1.6 + r() * 2.2; return `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(k)}" ry="${f(k * 1.25)}" fill="${c.part}" opacity="0.75"/>` }).join('')
  const body = path(tube(tl), 'url(#odh)', OUT, 1.3) + tuft + path(tube(st, { jag: 1.2, seed: 4 }), 'url(#odb)', OUT, 1.8) + spots + furStrokes(furPoints(st, 120, 5, { fan: 1 }), 7, dark(c.body, 0.5), 1.1, 0.55) + furStrokes(furPoints(st, 40, 8, { fan: 1 }).filter((q) => q.v < 0.1), 6, light(c.body, 0.5), 1, 0.5) + blot('od', 'l', 90, 86, 11, 13) + blot('od', 'l', 91, 134, 9, 11)
  // a bristling mane from the skull to the loins
  let mane = ''
  for (let i = 16; i >= 0; i--) for (const s of i % 2 ? [-1, 1] : [1, -1]) { const y = 56 + i * 5.4; const L = 15 - i * 0.5; const q = 1.6 * wave(ph, i * 0.09); mane += path(taper([[100, y], [100 + s * L * 0.4, y + 2], [100 + s * (L * 0.62) + q, y + L * 0.6], [100 + s * L * 0.5 + q, y + L * 1.05]], 6.4, 0.8), (i + (s > 0 ? 1 : 0)) % 3 ? c.part : light(c.part, 0.2), OUT, 0.9) }
  const hs = S([[100, 9, 5], [100, 13, 7.6], [100, 22, 8.4], [100, 32, 10.4], [100, 41, 15], [100, 51, 16], [100, 60, 11], [100, 67, 5]])
  // no teeth but two saw-edged ridges of bone, standing proud of the lips
  const bone = both(path('M95.6 6 L90 8 L91 12 L88 14 L90 18 L87.4 20.6 L89.6 24 L87 27 L89.4 31 L92 32 L93 20 Z', c.pale, OUT, 1.1))
  const ears = both(path('M87 52 Q76 48 70 38 Q83 37 92 46 Z', 'url(#odh)', OUT, 1.4) + path('M86 49 Q79 46 75.6 41 Q83 41 89 46 Z', dark(c.part, 0.1), 'none', 0))
  const mask = both(path('M96 13 Q92 24 89.6 34 Q86 42 87.4 52 Q92 56 94 46 Q96.6 32 97 14 Z', c.part, 'none', 0, 'opacity="0.85"'))
  const head = shade(103, 52, 17, 17) + ears + bone + path(tube(hs, { jag: 0.6, seed: 3 }), 'url(#odh)', OUT, 1.6) + mask + furStrokes(furPoints(hs, 34, 6, { from: 0.3, fan: 1 }), 5, dark(c.body, 0.55), 1, 0.5) + both(`<circle cx="89.6" cy="38" r="5.4" fill="${c.eye}" opacity="0.35"/>` + eye(89.6, 38, 2.8, 2.6, c.eye, true, 22) + line('M84.6 38.4 Q88 33.6 94.4 35', dark(c.part, 0.5), 2)) + path('M95 11 Q100 6 105 11 Q104 16 100 17 Q96 16 95 11 Z', '#1a1210', OUT, 1) + `<ellipse cx="98.4" cy="10.4" rx="1.3" ry="0.8" fill="#fff" opacity="0.5"/>`
  return { defs: defs(c, 76, 124), body: legs + body + mane + head, shadow: legs + path(tube(tl), OUT) + tuft + path(tube(st), OUT) + head }
}

/** A golden beast of good omen that walks on the air: a deer's body in scales, cloven hooves on curls of cloud, one swept horn, a mane like flame. */
function skyBeast(c: Colors, ph: number): Drawn {
  const st = S([[100, 58, 12], [100, 70, 20], [100, 84, 23.4], [100, 102, 20], [100, 120, 18.6], [100, 136, 22], [100, 150, 16], [100, 159, 5]])
  const gold = mix(c.pale, '#e8b83a', 0.35)
  const legs = hooves(c, ph, [[81, 84], [71, 75]], [[81, 137], [69, 145]], { hoof: dark(gold, 0.1) })
  // curls of cloud under the hooves
  const puff = (x: number, y: number, k: number, o: number): string => { const q = 3 * wave(ph, o); return `<g transform="translate(${f(x + q)} ${f(y)}) scale(${k})" opacity="0.85">` + [[-11, 3, 9], [0, -3, 12], [12, 3, 9], [2, 6, 11]].map(([a, b, r]) => `<circle cx="${a}" cy="${b}" r="${r}" fill="#f4f6fb"/>`).join('') + line('M-14 5 Q-16 -5 -7 -5 Q-1 -4 -4 2 M-2 -5 Q4 -13 11 -6 Q14 0 7 2 M-6 10 Q4 14 14 8', '#a8b8d4', 1.8) + '</g>' }
  const clouds = puff(66, 74, 1.05, 0) + puff(135, 80, 1.05, 0.4) + puff(64, 156, 1.1, 0.7) + puff(137, 148, 1.1, 0.2)
  // hair in long licks: each a flame-shaped lock with a lighter heart
  const lock = (a: Pt, b: Pt, c1: Pt, c2: Pt, w: number, col: string): string => path(taper([a, b, c1, c2], w, 0.8), col, OUT, 1.1) + line(`M${a.map(f).join(' ')} C${b.map(f).join(' ')} ${c1.map(f).join(' ')} ${c2.map(f).join(' ')}`, light(col, 0.5), w * 0.2, 'opacity="0.65"')
  let tail = ''
  for (const k of [-3, 3, -2, 2, -1, 1, 0]) { const q = 5 * wave(ph, k * 0.13); tail += lock([100 + k * 1.4, 152], [100 + k * 6 + q * 0.3, 164], [100 + k * 11 - q, 174], [100 + k * 7 + q * 1.3, 196 - Math.abs(k) * 5], 11, k % 2 ? c.part : light(c.part, 0.2)) }
  const body = path(tube(st), 'url(#odb)', OUT, 1.8) + scaleRows(st, c.body, { rows: 24, n: 7, from: 0.08, to: 0.96, w: 1.3 }) + both(line('M' + Array.from({ length: 16 }, (_, i) => at(st, 0.16 + i * 0.05, -0.82).map(f).join(' ')).join(' L'), light(gold, 0.3), 2.4, 'opacity="0.6" stroke-dasharray="4 3"')) + backPlates(st, gold, { from: 0.3, to: 0.95, n: 13, size: 0.8 }) + blot('od', 'l', 89, 86, 11, 14) + blot('od', 'l', 90, 134, 9, 12)
  let mane = ''
  for (let i = 7; i >= 0; i--) for (const s of [-1, 1]) { const y = 48 + i * 5; const q = 4 * wave(ph, i * 0.12 + (s > 0 ? 0.3 : 0)); mane += lock([100 + s * 2, y], [100 + s * 13, y + 2], [100 + s * (20 - i * 0.6) + q * 0.5, y + 12], [100 + s * (15 + (i % 3) * 3) + q, y + 25], 9.4, (i + (s > 0 ? 1 : 0)) % 2 ? c.part : light(c.part, 0.2)) }
  const hs = S([[100, 12, 5], [100, 16, 7.4], [100, 24, 7.6], [100, 33, 9.8], [100, 42, 13], [100, 51, 12], [100, 60, 6]])
  const ears = both(path('M89 46 Q78 46 70 40 Q80 34 92 40 Z', 'url(#odh)', OUT, 1.3) + path('M87 44 Q80 43.6 75.6 40.6 Q82 38.4 89 41 Z', light(c.part, 0.3), 'none', 0))
  const beard = both(lock([93, 24], [86, 23], [83, 27], [78, 34 + 2 * wave(ph)], 5, light(c.part, 0.2)) + line(`M95 16 Q84 12 ${f(76 + 2 * wave(ph, 0.2))} 20`, OUT, 2.6) + line(`M95 16 Q84 12 ${f(76 + 2 * wave(ph, 0.2))} 20`, light(gold, 0.4), 1.3))
  const horn = path(taper([[100, 36], [100, 46], [103, 56], [100, 70]], 9, 1.4), gold, OUT, 1.4) + line('M96.4 41 l7.4 -2 M96.8 46 l7.6 -2 M98 51.4 l6.6 -2 M99 57 l5 -1.6', dark(gold, 0.5), 1.2, 'opacity="0.75"') + both(path(taper([[95, 38], [89, 44], [86, 51], [89, 60]], 5, 1), gold, OUT, 1.1))
  const head = shade(102, 48, 14, 15) + beard + ears + path(tube(hs), 'url(#odh)', OUT, 1.6) + scaleRows(hs, c.body, { rows: 6, n: 4, from: 0.4, to: 0.95, w: 1 }) + both(eye(91, 34.6, 2.9, 2.8, c.eye, false) + line('M86.6 34 Q90 29.6 96 31', dark(c.body, 0.45), 1.9) + `<ellipse cx="96.8" cy="15.6" rx="1.2" ry="1.7" fill="#3a2418"/>`) + line('M100 19 V32', light(c.body, 0.6), 2, 'opacity="0.6"') + horn
  const under = `<circle cx="100" cy="98" r="${f(88 + 3 * wave(ph))}" fill="url(#odg)" opacity="${f(0.42 + 0.1 * wave(ph, 0.2))}"/>` + clouds
  return { defs: vol('odb', c.body, 76, 124) + radial('odh', c.body, { lift: 0.32, drop: 0.45 }) + glow('odg', c.pale) + soft('od'), under, body: tail + legs + body + mane + head, shadow: tail + legs + path(tube(st), OUT) + mane + head }
}

export const ODDITY_KINDS = ['frog-maw', 'hammer-snail', 'snail', 'scorpion-folk', 'mocker', 'sky-beast'] as const
export const ODDITY_SLOTS = { body: 'Skin, hide or flesh', part: 'Robe, shell, plates, mane or second skin', pale: 'Suckers, spikes, bone', eye: 'Eyes and glow' }
export const ODDITY_PRESETS: Record<string, Colors> = {
  'frog-maw': { body: '#6a7a34', part: '#8a5a72', pale: '#e0d0a8', eye: '#ffb52a' },
  'hammer-snail': { body: '#9a8a6a', part: '#4a7ab0', pale: '#ece0c4', eye: '#5ae0b0' },
  snail: { body: '#a08a68', part: '#8a5a34', pale: '#ece0c4', eye: '#2a2018' },
  'scorpion-folk': { body: '#a8683e', part: '#6a3226', pale: '#e8dcc0', eye: '#ffc83a' },
  mocker: { body: '#94805e', part: '#33261c', pale: '#ece2c8', eye: '#e8e03a' },
  'sky-beast': { body: '#e0b04a', part: '#d0602e', pale: '#fff0c4', eye: '#8a5ae0' },
  jade: { body: '#5a9a7a', part: '#2a5a5a', pale: '#e4f0d8', eye: '#ffe07a' },
  frost: { body: '#a8c4d8', part: '#4a6a9a', pale: '#f0f6fa', eye: '#5ad0ff' },
  ash: { body: '#7a767a', part: '#35323a', pale: '#d8d2c8', eye: '#ff6a3a' }
}
export const oddityPreset = (o: Opts): string => String(o.kind)

export function drawOddity(c: Colors, o: Opts, phase: number): Drawn {
  switch (o.kind) {
    case 'hammer-snail':
    case 'snail':
      return snail(c, o.kind === 'hammer-snail', phase)
    case 'scorpion-folk':
      return scorpionFolk(c, phase)
    case 'mocker':
      return mocker(c, phase)
    case 'sky-beast':
      return skyBeast(c, phase)
    default:
      return frogMaw(c, phase)
  }
}
