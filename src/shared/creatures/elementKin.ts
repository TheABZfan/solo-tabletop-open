/**
 * Living fire and water, the fire serpent-folk, the three-armed stone eater and the naga, seen from above. The
 * whirlwind and the hulk of boulders stay in elementals.ts. Original designs, neutral names.
 */

import { OUT, TAU, both, dark, emberEye, f, glow, light, line, mix, path, poly, radial, rot, shaggy, taper, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { aura, fistOver, head3 } from './fiendKin'
import { at, rng, spine as thick, tube, type Station } from './furKit'
import { held, rig, st3, talons } from './rig'
import { skullTop } from './robed'
import { blot, soft } from './volume'
import { backPlates, scaleRows } from './wyrms'

/** A licking tongue of flame from a point, leaning along an angle and curling at the tip. */
const tongue = (p: Pt, a: number, L: number, w: number, col: string, curl = 0, op = 1): string => {
  const P = (r: number, d: number): Pt => [p[0] + Math.cos(a) * r - Math.sin(a) * d, p[1] + Math.sin(a) * r + Math.cos(a) * d]
  return path(taper([P(-w * 0.3, 0), P(L * 0.35, -curl), P(L * 0.7, curl), P(L, curl * 1.6)], w, 0.8), col, 'none', 0, op < 1 ? `opacity="${f(op)}"` : '')
}

// ------------------------------------------------------------------ living fire

export function drawFire(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'fe'
  const w2 = (k: number): number => wave(ph * 2, k)
  let far = ''
  // flames streaming back from the body, darkest and longest at the bottom
  for (const [n, r0, L0, w, col] of [[15, 30, 44, 24, c.dark], [13, 26, 36, 21, c.main], [11, 20, 28, 17, c.light]] as const)
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (0.5 + ((i - (n - 1) / 2) / (n - 1)) * 1.36)
      const L = L0 * (0.62 + 0.55 * Math.max(0, Math.sin(a))) + 6 * w2(i * 0.27)
      const p: Pt = [100 + Math.cos(a) * r0 * 1.05, 104 + Math.sin(a) * r0]
      far += tongue(p, a + (Math.PI / 2 - a) * 0.42, L, w, col, 6 * w2(i * 0.31 + w), 0.96)
    }
  let arms = ''
  if (o.arms !== false) for (const s of [-1, 1]) {
    const h: Pt = [100 + s * 47, 52 + 4 * wave(ph, s * 0.2)]
    for (const [k, col] of [[1, c.dark], [0.74, c.main], [0.44, c.light]] as const) {
      arms += path(taper([[100 + s * 22, 92], [100 + s * 56, 98], [100 + s * 58, 74], h], 27 * k, 17 * k), col, k === 1 ? dark(c.dark, 0.5) : 'none', k === 1 ? 1.4 : 0)
      for (let i = 0; i < 4; i++) arms += tongue([100 + s * (48 + i * 2), 88 - i * 8], s > 0 ? 0.5 : Math.PI - 0.5, (15 - i) * k + 3 * w2(i * 0.3), 10 * k, col, 3 * w2(i * 0.4) * s)
      for (let i = -2; i <= 2; i++) arms += tongue([h[0] + i * 4, h[1] + 2], -Math.PI / 2 + i * 0.24, (24 - Math.abs(i) * 4) * (0.5 + k * 0.5) + 4 * w2(i * 0.23), 9 * k, col, 3 * w2(i * 0.37))
    }
    arms += `<circle cx="${f(h[0])}" cy="${f(h[1])}" r="4.4" fill="${c.core}"/>`
  }
  const body = (k: number, col: string, st = 'none', w = 0): string => path(tube(st3([[100, 66, 12 * k], [100, 76, 30 * k], [100, 90, 36 * k], [100, 106, 32 * k], [100, 122, 26 * k], [100, 140 - (1 - k) * 20, 12 * k]]), { jag: 6 * k, seed: 4 + k * 9, per: 4 }), col, st, w)
  let torso = body(1, `url(#${id}m)`, dark(c.dark, 0.4), 1.5) + body(0.74, c.main) + body(0.5, c.light, 'none', 0)
  const rd = rng(5)
  for (let i = 0; i < 12; i++) { const x = 78 + rd() * 44; const y = 84 + rd() * 38; torso += tongue([x, y], Math.PI / 2, 14 + 5 * w2(i * 0.21), 7, i % 3 ? c.light : c.core, 4 * w2(i * 0.33), 0.75) }
  torso += `<circle cx="100" cy="96" r="${f(11 + 1.6 * wave(ph, 0.4))}" fill="${c.core}"/><circle cx="100" cy="96" r="20" fill="url(#${id}G)" opacity="0.7"/>`
  let head = ''
  for (const [k, col] of [[1, c.dark], [0.78, c.main], [0.5, c.light]] as const) {
    for (const i of [-3, 3, -2, 2, -1, 1, 0]) head += tongue([100 + i * 4.6, 60], Math.PI / 2 - i * 0.2, (38 - Math.abs(i) * 4) * k + 5 * w2(i * 0.19), 13 * k, col, 4 * w2(i * 0.29))
    for (const s of [-1, 1]) head += path(taper([[100 + s * 11, 54], [100 + s * 25, 50], [100 + s * 24, 38], [100 + s * (17 + 2 * w2(0.2)), 25]], 13 * k, 1), col, k === 1 ? dark(c.dark, 0.5) : 'none', k === 1 ? 1.2 : 0)
  }
  head += head3([[100, 40, 8], [100, 47, 15], [100, 58, 17], [100, 70, 12], [100, 76, 5]], c.light, 1.3) + path('M92 44 Q100 36 108 44 Q100 50 92 44 Z', c.core, dark(c.dark, 0.4), 1) + both(path('M97 53 Q90 45 83 50 Q86 58 95 58 Z', dark(c.dark, 0.72), 'none', 0) + emberEye(90, 52.6, 2.3, c.eye))
  let sparks = ''
  for (let i = 0; i < 14; i++) { const t = (ph + i / 14) % 1; const x = 100 + Math.sin(i * 2.4) * (30 + t * 34); const y = 120 + t * 66 - ((i * 29) % 50); sparks += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(2.6 * (1 - t) + 0.5)}" fill="${i % 2 ? c.light : c.core}" opacity="${f(1 - t * 0.8)}"/>` }
  return { defs: radial(`${id}m`, mix(c.main, c.dark, 0.6), { lift: 0.1 }) + glow(`${id}G`, c.glow, c.core), under: aura(id, ph, 0.55), body: far + arms + torso + head + sparks, shadow: far + arms + body(1, c.dark) }
}

// ------------------------------------------------------------------ living water

export function drawWater(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'we'
  let under = aura(id, ph, 0.4)
  for (let k = 0; k < 4; k++) { const t = (ph + k / 4) % 1; under += `<ellipse cx="100" cy="122" rx="${f(48 + t * 46)}" ry="${f(40 + t * 38)}" fill="none" stroke="${c.light}" stroke-width="${f(3.4 - t * 2.6)}" opacity="${f(0.85 * (1 - t))}"/>` }
  const ink = dark(c.main, 0.62)
  const w = (k: number): number => 3 * wave(ph, k)
  // the pool it rises from, its edge lapping
  const pool: Pt[] = Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * TAU; const q = 1 + (i % 2 ? 0.07 : -0.05) + 0.03 * wave(ph, i * 0.21); return [100 + Math.cos(a) * 54 * q, 132 + Math.sin(a) * 46 * q] })
  const soften = (p: Pt[]): string => { const m = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const s0 = m(p[p.length - 1], p[0]); return `M${f(s0[0])} ${f(s0[1])} ` + p.map((q, i) => { const e = m(q, p[(i + 1) % p.length]); return `Q${f(q[0])} ${f(q[1])} ${f(e[0])} ${f(e[1])}` }).join(' ') + ' Z' }
  let s = path(soften(pool), `url(#${id}p)`, ink, 1.6) + path(soften(pool.map(([x, y]) => [100 + (x - 100) * 0.86, 131 + (y - 132) * 0.84])), 'none', c.light, 2, 'opacity="0.55"')
  for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + ph * TAU * 0.2; const P = (r: number, d: number): string => `${f(100 + Math.cos(a + d) * r)} ${f(132 + Math.sin(a + d) * r * 0.86)}`; s += line(`M${P(18, 0)} Q${P(34, 0.7)} ${P(44, 1.5)}`, light(c.main, 0.5), 3, 'opacity="0.5"') + line(`M${P(24, 0.4)} Q${P(38, 1)} ${P(48, 1.8)}`, dark(c.main, 0.4), 2, 'opacity="0.45"') }
  // arms: thick streams with a breaking wave for a hand
  let arms = ''
  if (o.arms !== false) for (const m of [-1, 1]) {
    const h: Pt = [100 + m * 49, 50 + w(m * 0.25)]
    const X = (d: number): number => h[0] + m * d
    arms += path(taper([[100 + m * 24, 92], [100 + m * 58, 100], [100 + m * 62, 76], [h[0], h[1] + 8]], 25, 21), `url(#${id}m)`, ink, 1.6) + line(`M${100 + m * 34} 92 Q${100 + m * 58} 94 ${f(100 + m * 55)} ${f(h[1] + 20)}`, light(c.main, 0.65), 3, 'opacity="0.55"') + line(`M${100 + m * 30} 101 Q${100 + m * 64} 106 ${f(100 + m * 64)} ${f(h[1] + 24)}`, dark(c.main, 0.45), 2, 'opacity="0.5"')
    arms += path(`M${f(X(13))} ${f(h[1] + 16)} Q${f(X(22))} ${f(h[1] - 14)} ${f(X(-2))} ${f(h[1] - 22)} Q${f(X(-20))} ${f(h[1] - 24)} ${f(X(-20))} ${f(h[1] - 8)} Q${f(X(-14))} ${f(h[1] - 15)} ${f(X(-7))} ${f(h[1] - 9)} Q${f(X(-2))} ${f(h[1] - 2)} ${f(X(-11))} ${f(h[1] + 12)} Z`, `url(#${id}m)`, ink, 1.6) + path(`M${f(X(14))} ${f(h[1] - 10)} Q${f(X(4))} ${f(h[1] - 27)} ${f(X(-12))} ${f(h[1] - 23)} Q${f(X(-23))} ${f(h[1] - 18)} ${f(X(-20))} ${f(h[1] - 6)} Q${f(X(-15))} ${f(h[1] - 14)} ${f(X(-6))} ${f(h[1] - 14)} Q${f(X(4))} ${f(h[1] - 14)} ${f(X(14))} ${f(h[1] - 10)} Z`, c.light, ink, 1.1) + [[-20, -3, 2.6], [-24, -12, 1.8], [-14, -28, 2], [2, -28, 1.6]].map(([a, b, r]) => `<circle cx="${f(X(a))}" cy="${f(h[1] + b)}" r="${r}" fill="${c.core}" stroke="${dark(c.main, 0.4)}" stroke-width="0.8"/>`).join('')
  }
  const st = st3([[100, 66, 18], [100, 78, 35], [100, 92, 39 + w(0) * 0.3], [100, 108, 34], [100, 124, 33], [100, 142, 30], [100, 158, 14]])
  let torso = path(tube(st), `url(#${id}m)`, mix(c.main, c.dark, 0.7), 1.3)
  for (let k = 0; k < 6; k++) { const u = 0.2 + k * 0.13; const a = at(st, u, -0.88); const b = at(st, Math.min(0.98, u + 0.06), 0.1 * wave(ph, k * 0.2)); const e = at(st, u, 0.88); torso += line(`M${f(a[0])} ${f(a[1])} Q${f(b[0] - 12)} ${f(b[1] + 7)} ${f(b[0])} ${f(b[1] + 2)} T${f(e[0])} ${f(e[1])}`, k % 2 ? dark(c.main, 0.4) : light(c.main, 0.6), 2.3, 'opacity="0.5"') }
  torso += blot(id, 'l', 84, 94, 17, 18) + blot(id, 'd', 120, 116, 16, 26)
  // the head: a wave curling over a dark face, foam along its crest
  let head = path('M72 78 Q66 48 90 38 Q112 32 124 46 Q134 60 127 80 Q118 96 100 96 Q80 96 72 78 Z', `url(#${id}m)`, ink, 1.7) + path('M80 58 Q88 46 101 46 Q114 46 120 58 Q112 68 100 68 Q87 68 80 58 Z', dark(c.main, 0.62), ink, 1.2) + both(emberEye(91.6, 57.6, 2.8, c.eye)) + path('M60 74 Q58 40 88 28 Q118 20 134 42 Q144 58 138 78 Q134 62 122 55 Q110 44 98 48 Q84 50 78 62 Q70 64 60 74 Z', c.light, ink, 1.5) + line('M68 62 Q72 40 94 34 Q116 30 128 48 M80 54 Q92 42 108 44', c.core, 3, 'opacity="0.9"') + line('M126 52 Q134 60 134 70 M66 66 Q66 52 74 44', mix(c.main, c.light, 0.5), 2, 'opacity="0.7"')
  for (let k = 0; k < 9; k++) { const t = k / 8; head += `<circle cx="${f(61 + t * 77)}" cy="${f(64 - Math.sin(t * Math.PI) * 38 + 1.6 * wave(ph, k * 0.15))}" r="${f(3.4 + (k % 3) * 0.9)}" fill="${c.core}" stroke="${mix(c.light, c.main, 0.5)}" stroke-width="1"/>` }
  head += line('M82 78 Q92 88 104 86 M114 74 Q120 80 116 88', light(c.main, 0.6), 2.2, 'opacity="0.55"')
  let drops = ''
  for (let i = 0; i < 9; i++) { const a = i * 2.4; const t = (ph + i / 9) % 1; const r = 58 + t * 26; drops += `<circle cx="${f(100 + Math.cos(a) * r)}" cy="${f(112 + Math.sin(a) * r * 0.86)}" r="${f(3.2 * (1 - t * 0.6))}" fill="${c.light}" stroke="${dark(c.main, 0.4)}" stroke-width="0.8" opacity="${f(1 - t * 0.7)}"/>` }
  return { defs: radial(`${id}m`, c.main, { lift: 0.42, drop: 0.45 }) + radial(`${id}p`, mix(c.main, c.dark, 0.35), { cx: '50%', cy: '50%', lift: 0.16, drop: 0.3 }) + glow(`${id}G`, c.glow, c.core) + soft(id), under, body: s + arms + torso + head + drops, shadow: s + arms + torso }
}

// ------------------------------------------------------------------ the fire serpent-folk

export function drawSalamander(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'sa'
  const hot = o.flames !== false
  const r = rig({ id, skin: c.skin, ph, w: 32, hip: 17, end: 122, hand: [50, 56], arm: [18, 11], claw: c.belly, nails: 15, legs: 'none', muscle: 0.4 })
  const n = 13
  const st: Station[] = Array.from({ length: n }, (_, i) => { const u = i / (n - 1); return [100 + 38 * Math.sin(u * 5.6 - ph * TAU * 0.5) * Math.min(1, u * 2), 110 + u * 78, 18 * (1 - u * 0.9)] })
  const sp = thick(st, 4)
  let tail = path(tube(st), `url(#${id}T)`, OUT, 1.7) + scaleRows(sp, c.skin, { from: 0.08, rows: 15, n: 4, w: 1.1 })
  if (hot) for (let i = 0; i < 12; i++) { const p = at(sp, 0.12 + i * 0.072); const L = 17 - i * 0.7 + 4 * wave(ph * 2, i * 0.27); const a = Math.PI / 2 + 0.5 * wave(ph, i * 0.11); tail += tongue(p, a, L, 11 - i * 0.5, c.fire, 4 * wave(ph * 2, i * 0.3)) + tongue(p, a, L * 0.6, 6 - i * 0.24, c.core, 3 * wave(ph * 2, i * 0.3)) }
  let arm = ''
  if (o.spear !== false) arm = (hot && !r.lying ? `<circle cx="${f(r.R[0] + 3)}" cy="${f(r.R[1] - 40)}" r="${f(17 + 2 * wave(ph))}" fill="url(#${id}G)" opacity="0.8"/>` : '') + held('spear', r.R, { metal: c.metal, wood: dark(c.metal, 0.6) }, 4, 0.8) + (hot && !r.lying ? `<g transform="translate(${f(r.R[0])} ${f(r.R[1])}) rotate(4) scale(0.8)">${[-1, 1].map((s) => tongue([s * 5, -40], -Math.PI / 2 + s * 0.4, 18 + 4 * wave(ph * 2, s * 0.2), 8, c.fire, s * 3)).join('')}</g>` : '') + fistOver(r, c.skin, 9.4)
  const hide = scaleRows(r.st, c.skin, { from: 0.14, to: 0.95, rows: 10, n: 6, w: 1.2 }) + blot(id, 'l', 86, 92, 14, 14) + (hot ? '' : backPlates(r.st, c.fire, { n: 7, from: 0.1, size: 0.9 }))
  let mane = ''
  if (hot) for (const [k, col] of [[1, c.fire], [0.55, c.core]] as const) for (const i of [-4, 4, -3, 3, -2, 2, -1, 1, 0]) mane += tongue([100 + i * 3.4, 62], Math.PI / 2 - i * 0.24, (46 - Math.abs(i) * 5) * k + 5 * wave(ph * 2, i * 0.21), 13 * k, col, 5 * wave(ph * 2, i * 0.29))
  const frill = both(path('M88 60 L68 50 L74 62 L62 66 L76 72 L72 82 L88 74 Z', hot ? c.fire : c.belly, OUT, 1.2) + line('M86 62 L71 54 M85 67 L66 67 M86 72 L75 79', dark(c.skin, 0.4), 1.4))
  const hs = st3([[100, 22, 4], [100, 27, 7.4], [100, 38, 9], [100, 48, 14], [100, 60, 17], [100, 72, 14], [100, 80, 6]])
  const head = frill + path(tube(hs), r.round, OUT, 1.6) + mane + both(path('M96 49 Q86 44 85 54 Q90 59 97 56 Z', dark(c.skin, 0.3), OUT, 0.9) + emberEye(90.6, 51.6, 2.4, c.core) + line('M83 48 L97 47.6', dark(c.skin, 0.6), 2.6) + `<ellipse cx="96.8" cy="26.4" rx="1.1" ry="1.7" fill="${OUT}"/>` + [0, 1, 2].map((i) => path(`M${f(92.4 - i * 0.7)} ${30 + i * 5} l-3.8 1.2 l3.6 2.4 Z`, '#f6ecd2', OUT, 0.5)).join('')) + line('M100 28 V46', dark(c.skin, 0.45), 1.5, 'opacity="0.6"')
  const b = tail + r.arms + arm + r.torso
  return { defs: r.defs + radial(`${id}T`, c.skin, { lift: 0.3, drop: 0.4 }) + glow(`${id}G`, c.fire, c.core), under: hot ? aura(id, ph, 0.5) : '', body: b + hide + head, shadow: b + head }
}

// ------------------------------------------------------------------ the stone eater

export function drawXorn(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'xo'
  const turn = 5 * wave(ph)
  const rd = rng(6)
  const spin = (k: number, off: number, g: string): string => rot(g, k * 120 + off + turn, 100, 100)
  let s = ''
  for (let k = 0; k < 3; k++) s += spin(k, 60, path(taper([[100, 70], [100, 58], [100, 48], [100, 40 + 2 * wave(ph, k * 0.3)]], 30, 22), `url(#${id}k)`, OUT, 1.6) + path(`M89 ${f(43 + 2 * wave(ph, k * 0.3))} Q100 ${f(28 + 2 * wave(ph, k * 0.3))} 111 ${f(43 + 2 * wave(ph, k * 0.3))} Q100 50 89 ${f(43 + 2 * wave(ph, k * 0.3))} Z`, `url(#${id}k)`, OUT, 1.4) + [92, 100, 108].map((x) => path(`M${x - 3} ${f(36 + Math.abs(x - 100) * 0.4)} L${x} ${f(27 + Math.abs(x - 100) * 0.4)} L${x + 3} ${f(36 + Math.abs(x - 100) * 0.4)} Z`, c.claw, OUT, 0.9)).join(''))
  for (let k = 0; k < 3; k++) {
    const q = 5 * wave(ph, k * 0.3)
    s += spin(k, 0, path(taper([[100, 72], [84 + q * 0.4, 58], [88 + q, 38], [100 + q, 26]], 27, 15), `url(#${id}k)`, OUT, 1.6) + line(`M90 66 Q${f(83 + q * 0.6)} 52 ${f(94 + q)} 34`, light(c.hide, 0.55), 2, 'opacity="0.5"') + [0, 1, 2].map((i) => path(shaggy(92 + q * 0.5 + i * 2.4, 60 - i * 11, 5.4 - i * 0.7, 4.4, 5, 0.2, i + k), mix(c.hide, i % 2 ? '#ffffff' : '#0b0806', 0.16), dark(c.hide, 0.5), 0.9)).join('') + `<ellipse cx="${f(100 + q)}" cy="25" rx="10" ry="8.4" fill="url(#${id}k)" stroke="${OUT}" stroke-width="1.4"/>` + talons(100 + q, 21, 17, c.claw, -1, 3, 5.6))
  }
  const rim: Pt[] = Array.from({ length: 21 }, (_, i) => { const a = (i / 21) * TAU; const q = 44 + rd() * 5; return [100 + Math.cos(a) * q, 100 + Math.sin(a) * q] })
  s += path(poly(rim), `url(#${id}b)`, OUT, 1.9)
  // cracked plates of stone round the mouth
  let pl = ''
  for (const [R, n, w] of [[36, 13, 8.6], [25, 9, 7]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * TAU + R; const x = 100 + Math.cos(a) * R; const y = 100 + Math.sin(a) * R; pl += path(shaggy(x, y, w, w * 0.8, 4, 0.2, i * 3 + R), mix(c.hide, x + y < 196 ? '#fff4dc' : '#0b0806', 0.06 + rd() * 0.16), dark(c.hide, 0.55), 1.1) + line(`M${f(x - w * 0.5)} ${f(y - w * 0.3)} Q${f(x)} ${f(y - w * 0.7)} ${f(x + w * 0.4)} ${f(y - w * 0.4)}`, light(c.hide, 0.55), 1.1, 'opacity="0.5"') }
  s += pl + blot(id, 'l', 82, 80, 20, 18) + blot(id, 'd', 120, 122, 24, 24)
  for (let k = 0; k < 3; k++) s += spin(k, 60, path('M88 65 Q100 54 112 65 Q100 78 88 65 Z', dark(c.hide, 0.4), OUT, 1.4) + `<ellipse cx="100" cy="65" rx="8.4" ry="5.6" fill="${c.eye}" stroke="${OUT}" stroke-width="1.1"/><ellipse cx="100" cy="64.4" rx="2" ry="4.8" fill="${OUT}"/><circle cx="96.8" cy="63" r="1.5" fill="#fff" opacity="0.9"/>`)
  const O = 15 + 2.6 * wave(ph, 0.25)
  s += `<circle cx="100" cy="100" r="${f(O + 7)}" fill="${dark(c.hide, 0.25)}" stroke="${OUT}" stroke-width="1.6"/><circle cx="100" cy="100" r="${f(O + 3)}" fill="#7a2a24" stroke="${OUT}" stroke-width="1"/><circle cx="100" cy="100" r="${f(O - 1)}" fill="url(#${id}m)"/>`
  for (const [r0, L, n, col] of [[O + 3.4, 9, 15, c.teeth], [O - 4.6, 6, 10, dark(c.teeth, 0.25)]] as const) for (let i = 0; i < n; i++) { const a = (i / n) * TAU; const X = (r: number, d: number): string => `${f(100 + Math.cos(a + d) * r)} ${f(100 + Math.sin(a + d) * r)}`; s += path(`M${X(r0, -0.15)} L${X(r0 - L, 0)} L${X(r0, 0.15)} Z`, col, OUT, 0.8) }
  if (o.gems !== false) s += path('M100 95 l5 4 l-5 7 l-5 -7 Z', c.gem, OUT, 1) + path('M108 104 l3 2.4 l-3 4 l-3 -4 Z', light(c.gem, 0.3), OUT, 0.8) + `<circle cx="98.6" cy="98.6" r="1" fill="#fff"/>`
  return { defs: radial(`${id}b`, c.hide, { cx: '38%', cy: '34%', lift: 0.32, drop: 0.5 }) + radial(`${id}k`, c.hide, { lift: 0.26, drop: 0.4 }) + `<radialGradient id="${id}m"><stop offset="0" stop-color="#060202"/><stop offset="1" stop-color="#4a1410"/></radialGradient>` + soft(id), body: s }
}

// ------------------------------------------------------------------ naga

export function drawNaga(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'na'
  const bones = o.kind === 'bone'
  // coiled from the tail in the middle outward, then up to the raised head at the front
  const pts: Station[] = []
  const N = 26
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const a = -Math.PI / 2 - 0.62 - (1 - t) * TAU * 1.24 + 0.05 * wave(ph, t * 0.5)
    const r = 6 + t * 58
    pts.push([102 + Math.cos(a) * r, 124 + Math.sin(a) * r * 0.86, 2 + 13.4 * Math.min(1, t * 1.7)])
  }
  const e = pts[N]
  const hx = 100 + 3 * wave(ph)
  const all: Station[] = [...pts, [e[0] + 14, e[1] - 10, 15], [hx + 1, 60, 14], [hx, 48, 12]]
  const sp = thick(all, 3)
  const strip = (k: number, dx: number, dy: number, col: string, op: number): string => path(taperPtsW(sp.map(([x, y, w]) => [x + dx * w, y + dy * w, w * k])), col, 'none', 0, `opacity="${op}"`)
  let s = ''
  if (bones) {
    s += path(tube(sp.map(([x, y, w]) => [x, y, w * 0.5] as Station)), dark(c.scale, 0.72), OUT, 1.2, 'opacity="0.9"')
    const n = 46
    for (let i = 0; i < n; i++) {
      const u = 0.03 + (i / n) * 0.93
      const p = at(sp, u)
      const q = at(sp, u + 0.012)
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
      const d: Pt = [(q[0] - p[0]) / l, (q[1] - p[1]) / l]
      const E = at(sp, u, 1)
      const w = Math.hypot(E[0] - p[0], E[1] - p[1])
      for (const v of [-1, 1]) { const m = `M${f(p[0])} ${f(p[1])} Q${f(p[0] - d[1] * v * w * 0.8 + d[0] * 3)} ${f(p[1] + d[0] * v * w * 0.8 + d[1] * 3)} ${f(p[0] - d[1] * v * w - d[0] * 6)} ${f(p[1] + d[0] * v * w - d[1] * 6)}`; s += line(m, OUT, 4.2) + line(m, light(c.scale, 0.12), 2.4) }
    }
    for (let i = 0; i < n; i++) { const p = at(sp, 0.03 + (i / n) * 0.95); const w = 1.6 + 3.2 * Math.min(1, i / 20); s += `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(w)}" fill="${light(c.scale, 0.3)}" stroke="${OUT}" stroke-width="1"/>` }
  } else {
    s += path(tube(sp), dark(c.scale, 0.25), OUT, 1.9) + strip(0.8, -0.1, -0.14, c.scale, 1) + strip(0.46, -0.24, -0.3, light(c.scale, 0.3), 0.55)
    s += scaleRows(sp, c.scale, { from: 0.06, to: 0.93, rows: 58, n: 4, w: 1.1 })
    for (let i = 0; i < 24; i++) { const u = 0.08 + i * 0.036; const p = at(sp, u); const a = at(sp, u - 0.014); const b = at(sp, u + 0.014); const L = at(sp, u, 0.62); const R = at(sp, u, -0.62); s += path(poly([a, L, b, R]), c.pattern, dark(c.pattern, 0.5), 0.9, 'opacity="0.92"') + `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="1.4" fill="${light(c.pattern, 0.5)}"/>` }
  }
  let head = ''
  const G = (g: string): string => `<g transform="translate(${f(hx - 100)} -8)">${g}</g>`
  if (bones) head = skullTop(id, c.scale, c.eye, ph, true) + both(path('M94 40 L92 28 L98 38 Z', '#f6f0dc', OUT, 0.9))
  else {
    if (o.hood !== false) head += path('M100 34 Q68 34 62 62 Q64 88 92 96 L108 96 Q136 88 138 62 Q132 34 100 34 Z', `url(#${id}H)`, OUT, 1.7) + both(line('M96 88 Q74 82 70 62 M94 84 Q82 74 80 52', dark(c.pattern, 0.5), 1.7, 'opacity="0.6"') + `<ellipse cx="76" cy="66" rx="5" ry="8" transform="rotate(16 76 66)" fill="${c.scale}" stroke="${OUT}" stroke-width="1.1"/><ellipse cx="76" cy="66" rx="2.2" ry="4" transform="rotate(16 76 66)" fill="${dark(c.pattern, 0.5)}"/>` + line('M66 58 Q70 42 88 37', light(c.pattern, 0.5), 1.6, 'opacity="0.6"'))
    head += both(path('M86 62 L77 56 L85 70 Z', c.face, OUT, 1)) + head3([[100, 40, 8], [100, 45, 13], [100, 55, 16], [100, 68, 15], [100, 78, 7]], `url(#${id}F)`) + both(emberEye(93, 48, 2.2, c.eye) + line('M87 45.6 L97 46.6', dark(c.face, 0.6), 2)) + path('M98 42 L100 37 L102 42 Z', c.face, OUT, 0.9)
    head += path(tube(st3([[100, 50, 9], [100, 56, 16], [100, 68, 17], [100, 80, 12], [100 + 2 * wave(ph), 88, 4]]), { jag: 1.8, seed: 4, from: 0.3, per: 5 }), `url(#${id}J)`, OUT, 1.4) + [-3, -2, -1, 0, 1, 2, 3].map((i) => line(`M100 58 Q${100 + i * 5.4} 68 ${100 + i * 3} 82`, i % 2 ? light(c.hair, 0.4) : dark(c.hair, 0.4), 1.2, 'opacity="0.6"')).join('')
    if (o.crown === true) head += path('M83 62 L79 46 L88 53 L92 38 L97 50 L100 34 L103 50 L108 38 L112 53 L121 46 L117 62 Q100 54 83 62 Z', c.glow, OUT, 1.2) + `<circle cx="100" cy="53" r="2.6" fill="${c.pattern}" stroke="${OUT}" stroke-width="0.8"/>`
  }
  return { defs: glow(`${id}G`, c.glow) + radial(`${id}H`, c.pattern, { lift: 0.24 }) + radial(`${id}F`, c.face, { lift: 0.3 }) + radial(`${id}J`, c.hair, { lift: 0.3 }) + radial(`${id}B`, c.scale, { lift: 0.4, drop: 0.4 }), under: o.glow === false ? '' : aura(id, ph, 0.34), body: s + G(head) }
}
/** A closed band round stations of [x, y, half-width] (no smoothing: they are already close together). */
function taperPtsW(st: Station[]): string {
  const L: Pt[] = []
  const R: Pt[] = []
  st.forEach(([x, y, w], i) => {
    const a = st[Math.max(0, i - 1)]
    const b = st[Math.min(st.length - 1, i + 1)]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const nx = (-(b[1] - a[1]) / l) * w
    const ny = ((b[0] - a[0]) / l) * w
    L.push([x + nx, y + ny])
    R.push([x - nx, y - ny])
  })
  return poly([...L, ...R.reverse()])
}
