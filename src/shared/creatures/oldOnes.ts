/**
 * The odd beasts seen from above: the many-eyed orb, the furnace-backed ice worm, the owl-faced bear, the giant
 * spider, the acid cube and the deep-sea horror. Original designs, neutral names.
 */

import { OUT, TAU, both, cubic, dark, eye, f, glow, light, line, mix, path, radial, rot, shaggy, taper, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { at, furPoints, furStrokes, rng, spine as thick, tube, type Station } from './furKit'
import { walking } from './gait'
import { st3 } from './rig'
import { blot, soft, vol } from './volume'

// ------------------------------------------------------------------ the many-eyed orb

export function drawEyeTyrant(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'et'
  const n = Math.round(Number(o.stalks ?? 10))
  const bob = 1.5 * wave(ph)
  const ball = (x: number, y: number, r: number, look: Pt): string => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r + 2.4)}" fill="${dark(c.body, 0.2)}" stroke="${OUT}" stroke-width="1.3"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="url(#${id}e)" stroke="${OUT}" stroke-width="0.7"/><circle cx="${f(x + look[0])}" cy="${f(y + look[1])}" r="${f(r * 0.56)}" fill="${c.iris}" stroke="${dark(c.iris, 0.5)}" stroke-width="0.8"/><circle cx="${f(x + look[0])}" cy="${f(y + look[1])}" r="${f(r * 0.26)}" fill="${OUT}"/><circle cx="${f(x - r * 0.34)}" cy="${f(y - r * 0.4)}" r="${f(r * 0.2)}" fill="#fff" opacity="0.9"/>`
  let stalks = ''
  const spot = (i: number): number => Math.PI * 0.72 + (n === 1 ? 0.5 : i / (n - 1)) * Math.PI * 1.56
  for (const i of Array.from({ length: n }, (_, k) => k).sort((a, b) => (b % 2) - (a % 2))) {
    const a = spot(i) + Math.PI + 0.06 * wave(ph, i / n)
    const w = 0.32 * wave(ph, i * 0.37)
    const r = Math.min(i, n - 1 - i) % 2 ? 84 : 69
    const P = (q: number, d: number): Pt => [100 + Math.cos(a + d) * q, 104 + Math.sin(a + d) * q * 0.98]
    const pts: [Pt, Pt, Pt, Pt] = [P(30, 0), P(48, -0.24 - w * 0.4), P(r - 14, 0.3 + w), P(r, w * 0.3)]
    stalks += path(taper(pts, 13, 7), `url(#${id}s)`, OUT, 1.3)
    for (let k = 2; k < 9; k++) { const p = cubic(pts, k / 10); const q = cubic(pts, k / 10 + 0.03); const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; const h = 4.8 - k * 0.24; stalks += line(`M${f(p[0] - ((q[1] - p[1]) / l) * h)} ${f(p[1] + ((q[0] - p[0]) / l) * h)} L${f(p[0] + ((q[1] - p[1]) / l) * h)} ${f(p[1] - ((q[0] - p[0]) / l) * h)}`, dark(c.body, 0.55), 1, 'opacity="0.6"') }
    stalks += ball(pts[3][0], pts[3][1], 6.8, [Math.cos(a) * 2.2, Math.sin(a) * 2.2])
  }
  const Y = 106 + bob
  let skin = ''
  const hide = String(o.hide ?? 'plated')
  const rd = rng(8)
  if (hide === 'plated' || hide === 'spiked') {
    for (const [R, k, off] of [[37, 13, 0.1], [25, 9, 0.3], [12, 5, 0]] as const) for (let i = 0; i < k; i++) {
      const a = (i / k) * TAU + off
      const x = 100 + Math.cos(a) * R
      const y = Y + Math.sin(a) * R
      if (y < Y - 26) continue
      const w = 8.4 * (0.6 + 0.4 * Math.cos((R / 48) * 1.5))
      skin += rot(path(`M${f(x - w)} ${f(y)} Q${f(x - w * 0.6)} ${f(y - w * 0.8)} ${f(x)} ${f(y - w * 0.8)} Q${f(x + w * 0.8)} ${f(y - w * 0.7)} ${f(x + w)} ${f(y)} Q${f(x + w * 0.4)} ${f(y + w * 0.8)} ${f(x - w * 0.2)} ${f(y + w * 0.7)} Q${f(x - w * 0.9)} ${f(y + w * 0.6)} ${f(x - w)} ${f(y)} Z`, mix(c.hide, c.body, 0.25), dark(c.hide, 0.55), 1, 'opacity="0.85"') + line(`M${f(x - w * 0.6)} ${f(y - w * 0.3)} Q${f(x)} ${f(y - w * 0.7)} ${f(x + w * 0.5)} ${f(y - w * 0.4)}`, light(c.body, 0.4), 1.1, 'opacity="0.5"'), (a * 180) / Math.PI + 90, x, y)
    }
  }
  if (hide === 'warty') for (let i = 0; i < 34; i++) { const a = rd() * TAU; const r = Math.sqrt(rd()) * 42; const y = Y + 4 + Math.sin(a) * r; if (y < Y - 22) continue; const q = 2 + rd() * 3.4; const x = 100 + Math.cos(a) * r; skin += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(q)}" fill="${mix(c.hide, c.body, 0.3)}" stroke="${dark(c.hide, 0.5)}" stroke-width="0.9"/><circle cx="${f(x - q * 0.3)}" cy="${f(y - q * 0.3)}" r="${f(q * 0.35)}" fill="${light(c.body, 0.5)}" opacity="0.8"/>` }
  let rim = ''
  if (hide === 'spiked') for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; if (Math.sin(a) < -0.5) continue; const X = (r: number, d: number): string => `${f(100 + Math.cos(a + d) * r)} ${f(Y + Math.sin(a + d) * r)}`; rim += path(`M${X(45, -0.1)} L${X(59, 0)} L${X(45, 0.1)} Z`, light(c.hide, 0.35), OUT, 1) }
  // the maw and the great eye at the front, foreshortened
  let front = ''
  if (o.maw !== false) {
    const g = 2 * wave(ph, 0.3)
    front += path(`M58 ${f(Y - 28)} Q66 ${f(Y - 60 - g)} 100 ${f(Y - 64 - g)} Q134 ${f(Y - 60 - g)} 142 ${f(Y - 28)} Q100 ${f(Y - 50)} 58 ${f(Y - 28)} Z`, `url(#${id}s)`, OUT, 1.6) + path(`M66 ${f(Y - 35)} Q74 ${f(Y - 55 - g)} 100 ${f(Y - 58 - g)} Q126 ${f(Y - 55 - g)} 134 ${f(Y - 35)} Q100 ${f(Y - 50)} 66 ${f(Y - 35)} Z`, c.mouth, OUT, 1)
    for (let i = 0; i < 11; i++) { const t = (i + 0.5) / 11; const x = 67 + t * 66; const k = Math.sin(t * Math.PI); front += path(`M${f(x - 2.8)} ${f(Y - 36 - k * 9)} L${f(x)} ${f(Y - 44 - k * 14 - g * 0.6)} L${f(x + 2.8)} ${f(Y - 36 - k * 9)} Z`, '#f2ead2', OUT, 0.6) }
  }
  const lk = 3 * wave(ph, 0.6)
  const E = Y - 28
  front += path(`M70 ${f(E + 3)} Q100 ${f(E - 25)} 130 ${f(E + 3)} Q100 ${f(E + 18)} 70 ${f(E + 3)} Z`, dark(c.body, 0.3), OUT, 1.5) + path(`M75 ${f(E + 2)} Q100 ${f(E - 19)} 125 ${f(E + 2)} Q100 ${f(E + 13)} 75 ${f(E + 2)} Z`, `url(#${id}e)`, OUT, 1) + line(`M80 ${f(E)} q6 -2 9 1 M120 ${f(E)} q-5 -3 -9 0 M84 ${f(E + 5)} q5 -3 8 -2`, '#b8403a', 0.9, 'opacity="0.6"')
  front += `<ellipse cx="${f(100 + lk)}" cy="${f(E - 2.4)}" rx="10.6" ry="9" fill="${c.iris}" stroke="${dark(c.iris, 0.55)}" stroke-width="1.3"/><ellipse cx="${f(100 + lk)}" cy="${f(E - 2.4)}" rx="6.6" ry="5.8" fill="${light(c.iris, 0.35)}" opacity="0.6"/><ellipse cx="${f(100 + lk)}" cy="${f(E - 3)}" rx="2.8" ry="6.6" fill="${OUT}"/><ellipse cx="${f(95.6 + lk)}" cy="${f(E - 6)}" rx="2.4" ry="1.8" fill="#fff" opacity="0.9"/>`
  front += path(`M67 ${f(E + 5)} Q100 ${f(E + 22)} 133 ${f(E + 5)} Q130 ${f(E + 19)} 100 ${f(E + 25)} Q70 ${f(E + 19)} 67 ${f(E + 5)} Z`, `url(#${id}s)`, OUT, 1.4) + line(`M76 ${f(E + 12)} Q100 ${f(E + 22)} 124 ${f(E + 12)}`, light(c.body, 0.4), 1.5, 'opacity="0.6"')
  const orb = `<circle cx="100" cy="${f(Y)}" r="46" fill="url(#${id}b)" stroke="${OUT}" stroke-width="2"/>`
  return {
    defs: radial(`${id}b`, c.body, { cx: '36%', cy: '34%', r: '72%', lift: 0.34, drop: 0.55 }) + radial(`${id}s`, c.body, { lift: 0.25 }) + soft(id) + `<radialGradient id="${id}e" cx="42%" cy="38%" r="62%"><stop offset="0" stop-color="${light(c.sclera, 0.7)}"/><stop offset="0.7" stop-color="${c.sclera}"/><stop offset="1" stop-color="${mix(c.sclera, '#7a2a2a', 0.4)}"/></radialGradient>`,
    body: stalks + rim + orb + skin + blot(id, 'l', 82, Y - 4, 20, 18) + blot(id, 'd', 122, Y + 20, 26, 24) + front,
    shadow: stalks + rim + orb
  }
}

// ------------------------------------------------------------------ the furnace-backed ice worm

export function drawFrostBurrower(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'fb'
  const s = 4 * wave(ph)
  const segs = Math.max(4, Math.min(12, Math.round(Number(o.segments ?? 9))))
  const way = thick(st3([[96, 58, 24], [82, 80, 25], [76, 104, 25], [84, 130, 24], [106, 148, 22], [132 + s, 148, 19], [150 + s, 130, 16], [154 + s, 108, 12], [144 + s, 90, 8]]), 5)
  const reach = Math.min(1, 0.36 + segs * 0.072)
  const n = segs + 4
  let legs = ''
  let body = ''
  for (let i = n - 1; i >= 0; i--) {
    const u = (0.05 + (i / (n - 1)) * 0.93) * reach
    const p = at(way, u)
    const q = at(way, Math.min(1, u + 0.02))
    const w = Math.hypot(at(way, u, 1)[0] - p[0], at(way, u, 1)[1] - p[1]) * (i === n - 1 && reach < 1 ? 0.75 : 1)
    const a = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI - 90
    if (i > 0) for (const k of [-1, 1]) {
      const t = 5 * wave(ph * 2, i * 0.18 + (k > 0 ? 0.5 : 0))
      legs += `<g transform="translate(${f(p[0])} ${f(p[1])}) rotate(${f(a)}) scale(${k} 1)">` + path(taper([[w * 0.7, 0], [w + 10, -7 + t * 0.4], [w + 16, -4 + t], [w + 13, 9 + t]], 8, 2), c.leg, OUT, 1.1) + line(`M${f(w * 0.9)} -2 Q${f(w + 10)} ${f(-6 + t * 0.4)} ${f(w + 13)} ${f(-1 + t)}`, light(c.leg, 0.5), 1.1, 'opacity="0.6"') + '</g>'
    }
    const d = 6 + w * 0.28
    const hot = 0.72 + 0.28 * wave(ph, i * 0.13)
    let g = path(`M${f(-w)} ${f(-d * 0.4)} Q0 ${f(-d * 1.5)} ${f(w)} ${f(-d * 0.4)} Q${f(w * 1.08)} ${f(d * 0.8)} ${f(w * 0.6)} ${f(d)} Q0 ${f(d * 1.7)} ${f(-w * 0.6)} ${f(d)} Q${f(-w * 1.08)} ${f(d * 0.8)} ${f(-w)} ${f(-d * 0.4)} Z`, `url(#${id}b)`, OUT, 1.5) + line(`M${f(-w * 0.8)} ${f(-d * 0.3)} Q0 ${f(-d * 1.1)} ${f(w * 0.8)} ${f(-d * 0.3)}`, light(c.shell, 0.65), 1.8, 'opacity="0.7"') + line(`M${f(-w * 0.62)} ${f(d * 0.66)} Q0 ${f(d * 1.2)} ${f(w * 0.62)} ${f(d * 0.66)}`, c.plate, 2.2)
    if (i > 0) {
      if (o.heat !== false) g += `<ellipse cx="0" cy="0" rx="${f(w * 0.74)}" ry="${f(d * 0.9)}" fill="url(#${id}g)" opacity="${f(hot)}"/>`
      for (const x of [-0.52, 0.52, 0]) { const L = x ? d * 1.2 : d * 1.7; g += path(`M${f(x * w - w * 0.15)} ${f(-d * 0.5)} Q${f(x * w - w * 0.1)} ${f(L * 0.4)} ${f(x * w * 1.12)} ${f(L)} Q${f(x * w + w * 0.16)} ${f(L * 0.4)} ${f(x * w + w * 0.15)} ${f(-d * 0.5)} Z`, o.heat !== false ? c.heat : c.plate, OUT, 1) + (o.heat !== false ? path(`M${f(x * w - w * 0.07)} ${f(-d * 0.4)} L${f(x * w * 1.07)} ${f(L * 0.66)} L${f(x * w + w * 0.08)} ${f(-d * 0.4)} Z`, c.core, 'none', 0, `opacity="${f(hot)}"`) : line(`M${f(x * w - w * 0.05)} ${f(-d * 0.3)} L${f(x * w * 1.04)} ${f(L * 0.5)}`, light(c.plate, 0.5), 1.2)) }
    }
    body += `<g transform="translate(${f(p[0])} ${f(p[1])}) rotate(${f(a)})">${g}</g>`
  }
  const pin = 3 * wave(ph, 0.4)
  let head = both(path(`M112 -4 C${f(134 + pin)} -10 ${f(132 + pin)} -34 104 -40 C${f(116 + pin)} -28 114 -18 106 -10 Z`, c.plate, OUT, 1.4) + line(`M${f(118)} -9 C${f(127 + pin)} -14 ${f(126 + pin)} -28 114 -34`, light(c.plate, 0.5), 1.6) + [0, 1, 2].map((i) => path(`M${f(114 - i * 0.6)} ${-13 - i * 6} l-5 -1 l4 -4 Z`, '#f2ead2', OUT, 0.6)).join('') + line(`M112 -6 Q138 -8 ${f(144 + pin)} 12`, OUT, 3.4) + line(`M112 -6 Q138 -8 ${f(144 + pin)} 12`, c.leg, 1.9))
  head += path('M78 8 Q76 -12 90 -17 Q100 -21 110 -17 Q124 -12 122 8 Q112 18 100 18 Q88 18 78 8 Z', `url(#${id}b)`, OUT, 1.7) + path('M88 -4 Q100 -12 112 -4 L108 13 Q100 16 92 13 Z', c.plate, OUT, 1.1) + line('M92 -4 Q99 -8 104 -7', light(c.plate, 0.6), 1.4) + both(`<circle cx="86" cy="-8" r="7" fill="url(#${id}g)" opacity="0.7"/><ellipse cx="86" cy="-8" rx="4" ry="3.2" fill="${c.core}" stroke="${OUT}" stroke-width="1"/>`)
  const h = at(way, 0.01)
  const h2 = at(way, 0.08)
  const hd = (Math.atan2(h[1] - h2[1], h[0] - h2[0]) * 180) / Math.PI + 90
  const top = `<g transform="translate(${f(h[0])} ${f(h[1])}) rotate(${f(hd * 0.6)}) translate(-100 0) translate(100 0) scale(1.06) translate(-100 0)">${head}</g>`
  return { defs: radial(`${id}b`, c.shell, { cx: '40%', cy: '30%', r: '80%', lift: 0.4 }) + glow(`${id}g`, c.heat, c.core), body: legs + body + top }
}

// ------------------------------------------------------------------ the owl-faced bear

export function drawOwlbear(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'ob'
  const br = 1.1 * wave(ph)
  const st = st3([[100, 66, 27], [100, 80, 40], [100, 97, 42 + br], [100, 117, 36 + br], [100, 138, 38], [100, 157, 32], [100, 170, 14]])
  const legs = walking({ root: [70, 90], foot: [61, 68], w: [28, 17] }, { root: [66, 142], foot: [60, 160], w: [34, 17] }, { fill: `url(#${id}r)`, skin: c.fur, claw: c.claw, nail: 7, fur: dark(c.fur, 0.5) }, ph)
  const torso = path(tube(st, { jag: 3.2, seed: 5, per: 6 }), `url(#${id}V)`, OUT, 1.8) + furStrokes(furPoints(st, 120, 7, { from: 0.35, fan: 1.1 }), 10, dark(c.fur, 0.5), 1.3, 0.6) + furStrokes(furPoints(st, 50, 9, { from: 0.4, fan: 1.1 }).filter((p) => p.v < 0.1), 8, light(c.fur, 0.45), 1.1, 0.6) + line('M100 116 Q99 138 100 158', dark(c.fur, 0.6), 3, 'opacity="0.35"')
  // the cape of feathers over the shoulders
  let cape = path(tube(st3([[100, 66, 26], [100, 78, 41], [100, 92, 44], [100, 104, 40], [100, 114, 26]]), { jag: 2, seed: 8 }), dark(c.feather, 0.3), OUT, 1.6)
  for (let r = 5; r >= 0; r--) {
    const m = 7 - Math.floor(r / 2)
    const W = 37 - Math.max(0, r - 2) * 5.4
    for (let i = 0; i < m; i++) {
      const v = m === 1 ? 0 : -1 + (2 * i) / (m - 1)
      const x = 100 + v * W
      const y = 73 + r * 8.6 + Math.abs(v) * 5
      const L = 17
      const col = mix((i + r) % 2 ? c.feather : light(c.feather, 0.16), v > 0.2 ? '#0b0806' : '#fff0d0', v > 0.2 ? v * 0.26 : 0.05)
      cape += rot(path(`M${f(x - 5.6)} ${f(y)} Q${f(x - 6.4)} ${f(y + L * 0.7)} ${f(x)} ${f(y + L)} Q${f(x + 6.4)} ${f(y + L * 0.7)} ${f(x + 5.6)} ${f(y)} Z`, col, OUT, 0.9) + line(`M${f(x)} ${f(y + 2)} L${f(x)} ${f(y + L - 2)}`, dark(c.feather, 0.45), 1, 'opacity="0.7"') + line(`M${f(x - 4)} ${f(y + L * 0.62)} L${f(x)} ${f(y + L * 0.86)} L${f(x + 4)} ${f(y + L * 0.62)}`, c.face, 1.1, 'opacity="0.55"'), -v * 16, x, y)
    }
  }
  // the owl's head
  let head = o.tufts === false ? '' : both(path('M84 54 Q70 46 64 30 Q80 32 92 46 Z', dark(c.feather, 0.15), OUT, 1.2) + line('M84 48 Q74 42 69 35', light(c.feather, 0.3), 1.4))
  head += path(tube(st3([[100, 34, 14], [100, 42, 24], [100, 56, 29], [100, 70, 26], [100, 82, 14]]), { jag: 3, seed: 3, per: 5 }), `url(#${id}h)`, OUT, 1.7)
  for (let i = 0; i < 26; i++) { const a = -0.25 + (i / 25) * (Math.PI + 0.5); for (const q of i % 2 ? [15, 24] : [19]) head += line(`M${f(100 + Math.cos(a) * q)} ${f(56 + Math.sin(a) * q * 0.86)} l${f(Math.cos(a) * 5.4)} ${f(Math.sin(a) * 5)}`, i % 3 ? dark(c.feather, 0.5) : light(c.feather, 0.4), 1.5, 'opacity="0.65"') }
  // the face looks ahead, so from above it is foreshortened against the front of the head
  let face = both(path('M99 38 Q86 30 76 42 Q74 54 86 57 Q97 56 99 48 Z', c.face, dark(c.feather, 0.45), 1.2) + [0, 1, 2, 3, 4, 5].map((i) => { const a = 1.9 + i * 0.5; return line(`M${f(87 + Math.cos(a) * 6.4)} ${f(45 + Math.sin(a) * 6)} L${f(87 + Math.cos(a) * 10)} ${f(45 + Math.sin(a) * 9.4)}`, dark(c.face, 0.4), 1, 'opacity="0.6"') }).join('') + `<circle cx="88" cy="44.6" r="6" fill="${c.eye}" stroke="${OUT}" stroke-width="1.5"/><circle cx="88.6" cy="43.6" r="2.9" fill="${OUT}"/><circle cx="86.2" cy="42.4" r="1.3" fill="#fff"/>` + path('M75 45 Q84 34 98 42 L97 37 Q84 28 73 38 Z', dark(c.feather, 0.3), OUT, 1))
  face += path('M94 42 Q95 30 100 22 Q105 30 106 42 Q104 51 100 53 Q96 51 94 42 Z', c.beak, OUT, 1.4) + line('M100 26 Q97 34 98 46', light(c.beak, 0.5), 1.6) + both(`<ellipse cx="97.6" cy="41" rx="0.9" ry="1.5" fill="${OUT}"/>`)
  head += `<g transform="translate(0 32) scale(1 0.8) translate(0 -36)">${face}</g>`
  return { defs: vol(`${id}V`, c.fur, 60, 140) + radial(`${id}r`, c.fur, { lift: 0.28, drop: 0.45 }) + radial(`${id}h`, c.feather, { lift: 0.3, drop: 0.45 }), body: legs + torso + cape + head, shadow: legs + torso + head }
}

// ------------------------------------------------------------------ the giant spider

export function drawSpider(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'sp'
  const hairy = o.hairy !== false
  const joint = mix(c.body, c.mark, 0.35)
  const legIn: [number, number, number, number, number, number, number][] = [[88, 74, 58, 40, 46, 26, 62], [84, 80, 44, 62, 20, 52, 12], [84, 88, 44, 106, 22, 128, 10], [88, 94, 62, 128, 52, 158, 38]]
  const foot: Pt[] = [[58, 11], [10, 30], [8, 152], [46, 186]]
  const oneSide = (off: number): string => {
    let g = ''
    ;[2, 1, 3, 0].forEach((i) => {
      const [hx, hy, kx, ky, tx, ty] = legIn[i]
      const s = 5 * wave(ph, i * 0.25 + off)
      const K: Pt = [kx, ky + s * 0.5]
      const T: Pt = [tx, ty + s]
      const F: Pt = [foot[i][0], foot[i][1] + s * 1.2]
      g += path(taper([[hx, hy], [(hx * 2 + K[0]) / 3, (hy * 2 + K[1]) / 3 - 3], [(hx + K[0] * 2) / 3, (hy + K[1] * 2) / 3 - 3], K], 12, 9), `url(#${id}k)`, OUT, 1.4)
      g += path(taper([T, [(T[0] * 2 + F[0]) / 3, (T[1] * 2 + F[1]) / 3], [(T[0] + F[0] * 2) / 3, (T[1] + F[1] * 2) / 3], F], 5.6, 1.6), dark(c.body, 0.1), OUT, 1.1)
      g += path(taper([K, [(K[0] * 2 + T[0]) / 3, (K[1] * 2 + T[1]) / 3], [(K[0] + T[0] * 2) / 3, (K[1] + T[1] * 2) / 3], T], 8.4, 5.4), `url(#${id}k)`, OUT, 1.3)
      g += line(`M${f(hx - 3)} ${f(hy - 3)} L${f(K[0] + 2)} ${f(K[1] - 1)} L${f(T[0] + 1)} ${f(T[1])}`, light(c.body, 0.5), 1.5, 'opacity="0.55"')
      g += `<circle cx="${f(K[0])}" cy="${f(K[1])}" r="4.8" fill="${joint}" stroke="${OUT}" stroke-width="1.1"/><circle cx="${f(T[0])}" cy="${f(T[1])}" r="3.4" fill="${joint}" stroke="${OUT}" stroke-width="1"/>`
      if (hairy) for (let j = 1; j < 8; j++) { const t = j / 8; const seg = t < 0.5 ? [[hx, hy], K, t * 2] as const : [K, T, t * 2 - 1] as const; const [A, B, q] = seg; const x = A[0] + (B[0] - A[0]) * q; const y = A[1] + (B[1] - A[1]) * q; const l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; const nx = -(B[1] - A[1]) / l; const ny = (B[0] - A[0]) / l; for (const v of [1, -1]) g += line(`M${f(x + nx * v * 3.6)} ${f(y + ny * v * 3.6)} L${f(x + nx * v * 8.4 + (B[0] - A[0]) / l * 2.4)} ${f(y + ny * v * 8.4 + (B[1] - A[1]) / l * 2.4)}`, OUT, 1.1, 'opacity="0.8"') }
    })
    return g
  }
  const legs = oneSide(0) + `<g transform="translate(200 0) scale(-1 1)">${oneSide(0.5)}</g>`
  const b = 0.8 * wave(ph)
  const ab = st3([[100, 98, 12], [100, 106, 25 + b], [100, 124, 36 + b], [100, 144, 36 + b], [100, 162, 25], [100, 174, 10], [100, 180, 3]])
  let abd = path(tube(ab, hairy ? { jag: 1.8, seed: 5, per: 5 } : {}), `url(#${id}a)`, OUT, 1.8)
  if (hairy) abd += furStrokes(furPoints(ab, 110, 5, { fan: 1 }), 7, dark(c.body, 0.6), 1.1, 0.55) + furStrokes(furPoints(ab, 40, 8, { fan: 1 }).filter((p) => p.v < 0), 6, light(c.body, 0.5), 1, 0.45)
  const mark = String(o.marking ?? 'hourglass')
  if (mark === 'hourglass') abd += path('M88 116 Q100 112 112 116 Q110 128 103 137 Q110 146 112 158 Q100 163 88 158 Q90 146 97 137 Q90 128 88 116 Z', c.mark, OUT, 1.2) + line('M92 119 Q94 128 99 134', light(c.mark, 0.5), 1.8, 'opacity="0.7"')
  else if (mark === 'skull') abd += path('M100 114 C85 114 80 126 81 136 C82 144 88 147 91 150 L92 160 L108 160 L109 150 C112 147 118 144 119 136 C120 126 115 114 100 114 Z', c.mark, OUT, 1.2) + both(`<ellipse cx="91" cy="134" rx="6" ry="6.6" fill="${dark(c.body, 0.5)}"/>`) + path('M100 140 L96.6 147 L103.4 147 Z', dark(c.body, 0.5), 'none', 0) + line('M96 152 v7 M100 152 v7 M104 152 v7', dark(c.body, 0.5), 1.3)
  else if (mark === 'stripes') for (let i = 0; i < 5; i++) { const w = [23, 31, 32, 28, 19][i]; const y = 112 + i * 12; abd += path(`M${100 - w} ${y} Q100 ${y + 14} ${100 + w} ${y} Q100 ${y + 6} ${100 - w} ${y} Z`, c.mark, dark(c.mark, 0.5), 0.8) }
  else if (mark === 'spots') for (const [x, y, r] of [[100, 114, 4], [100, 128, 5], [100, 143, 5], [100, 158, 4]] as const) abd += `<circle cx="${x}" cy="${y}" r="${r}" fill="${c.mark}" stroke="${OUT}" stroke-width="0.8"/>` + both(`<circle cx="${y > 150 ? 90 : 84}" cy="${y + 7}" r="${r}" fill="${c.mark}" stroke="${OUT}" stroke-width="0.8"/><circle cx="${y > 140 ? 78 : 72}" cy="${y + (y > 150 ? 0 : 12)}" r="${r * 0.6}" fill="${c.mark}"/>`)
  abd += blot(id, 'l', 84, 122, 15, 16) + blot(id, 'd', 120, 148, 18, 24)
  const th = st3([[100, 56, 10], [100, 62, 17], [100, 74, 20], [100, 90, 21], [100, 102, 14], [100, 107, 6]])
  const bite = 2 * wave(ph, 0.7)
  let head = both(path(taper([[94, 60], [84, 50], [82, 40], [88, 28 + 2 * wave(ph, 0.2)]], 7, 3), `url(#${id}k)`, OUT, 1.1) + path(`M99 60 Q88 56 ${f(89 - bite * 0.4)} 46 Q${f(92 - bite * 0.4)} 40 98 44 Z`, `url(#${id}k)`, OUT, 1.3) + path(`M${f(90 - bite * 0.4)} 46 Q${f(88 - bite)} 36 ${f(95 - bite * 0.2)} 29 Q95 38 96.4 43 Z`, c.fang, OUT, 1.1))
  head += path(tube(th, hairy ? { jag: 1.4, seed: 4, per: 5 } : {}), `url(#${id}t)`, OUT, 1.7) + both(line('M98 86 L84 78 M98 90 L82 92 M98 94 L88 102', dark(c.body, 0.6), 1.7, 'opacity="0.7"')) + `<ellipse cx="100" cy="89" rx="3" ry="6" fill="${dark(c.body, 0.55)}"/>` + blot(id, 'l', 92, 74, 11, 10)
  const eyes: [number, number, number][] = [[95, 60, 3.6], [89, 64, 2.7], [94.6, 67, 2.2], [88, 70, 1.8]]
  head += both(eyes.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c.eye}" stroke="${OUT}" stroke-width="1"/><circle cx="${f(x - r * 0.3)}" cy="${f(y - r * 0.35)}" r="${f(r * 0.34)}" fill="#fff" opacity="0.9"/>`).join(''))
  const body = path(tube(ab), `url(#${id}a)`, OUT, 1.8)
  return { defs: radial(`${id}a`, c.body, { cx: '36%', cy: '32%', r: '72%', lift: 0.34, drop: 0.5 }) + radial(`${id}t`, c.body, { lift: 0.32, drop: 0.45 }) + radial(`${id}k`, c.body, { lift: 0.26 }) + soft(id), body: legs + abd + head, shadow: legs + body + head }
}

// ------------------------------------------------------------------ the acid cube

export function drawCube(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'gc'
  const L = 14
  const R = 186
  const w = (i: number): number => 2.4 * wave(ph, i * 0.17)
  const sq = (m: number, k: number): string => { const a = L + m; const b = R - m; const r = 13 - m * 0.3; return `M${f(a + r)} ${f(a)} Q100 ${f(a + w(0) * k)} ${f(b - r)} ${f(a)} Q${f(b)} ${f(a)} ${f(b)} ${f(a + r)} Q${f(b + w(1) * k)} 100 ${f(b)} ${f(b - r)} Q${f(b)} ${f(b)} ${f(b - r)} ${f(b)} Q100 ${f(b + w(2) * k)} ${f(a + r)} ${f(b)} Q${f(a)} ${f(b)} ${f(a)} ${f(b - r)} Q${f(a + w(3) * k)} 100 ${f(a)} ${f(a + r)} Q${f(a)} ${f(a)} ${f(a + r)} ${f(a)} Z` }
  const bn = '#e8dfc8'
  const bone = (x: number, y: number, a: number, len = 32): string => rot(path(`M${x - len / 2} ${y - 2.4} Q${x} ${y - 1.4} ${x + len / 2} ${y - 2.4} a3.6 3.6 0 1 1 4 2.4 a3.6 3.6 0 1 1 -4 2.4 Q${x} ${y + 1.4} ${x - len / 2} ${y + 2.4} a3.6 3.6 0 1 1 -4 -2.4 a3.6 3.6 0 1 1 4 -2.4 Z`, bn, '#4a4030', 1), a, x, y)
  const skull = (x: number, y: number, a = 0): string => rot(path(`M${x} ${y - 14} C${x - 13} ${y - 14} ${x - 15} ${y - 2} ${x - 12} ${y + 4} L${x - 7} ${y + 7} L${x - 6} ${y + 14} L${x + 6} ${y + 14} L${x + 7} ${y + 7} L${x + 12} ${y + 4} C${x + 15} ${y - 2} ${x + 13} ${y - 14} ${x} ${y - 14} Z`, bn, '#4a4030', 1.2) + `<circle cx="${x - 5.4}" cy="${y}" r="3.8" fill="#2a2218"/><circle cx="${x + 5.4}" cy="${y}" r="3.8" fill="#2a2218"/><path d="M${x} ${y + 3} l-2 4 h4 Z" fill="#2a2218"/>` + line(`M${x - 3} ${y + 10} v4 M${x} ${y + 10} v4 M${x + 3} ${y + 10} v4`, '#4a4030', 0.9), a, x, y)
  const ribs = (x: number, y: number, a: number): string => rot(line(`M${x} ${y - 18} V${y + 20}`, '#4a4030', 5.4) + line(`M${x} ${y - 18} V${y + 20}`, bn, 3.4) + [0, 1, 2, 3].map((i) => { const d = `M${x} ${y - 13 + i * 8} q-14 -3 -${15 - i} 7 M${x} ${y - 13 + i * 8} q14 -3 ${15 - i} 7`; return line(d, '#4a4030', 4.4) + line(d, bn, 2.6) }).join(''), a, x, y)
  const sword = (x: number, y: number, a: number): string => rot(path(`M${x - 3} ${y - 30} L${x} ${y - 38} L${x + 3} ${y - 30} L${x + 3} ${y + 10} L${x - 3} ${y + 10} Z`, '#c8ccd0', OUT, 1) + line(`M${x} ${y - 32} V${y + 8}`, '#f4f6f8', 1.2) + path(`M${x - 10} ${y + 9} h20 v4 h-20 Z`, '#a8823a', OUT, 1) + line(`M${x} ${y + 13} V${y + 24}`, OUT, 5) + line(`M${x} ${y + 13} V${y + 24}`, '#5a3a1a', 3), a, x, y)
  const coin = (x: number, y: number): string => `<circle cx="${f(x)}" cy="${f(y)}" r="4.4" fill="#e8c24a" stroke="#6a4c12" stroke-width="1"/><circle cx="${f(x - 1)}" cy="${f(y - 1)}" r="2" fill="#fff0b0" opacity="0.8"/>`
  const helm = (x: number, y: number, a: number): string => rot(path(`M${x - 13} ${y + 9} Q${x - 14} ${y - 13} ${x} ${y - 14} Q${x + 14} ${y - 13} ${x + 13} ${y + 9} Q${x} ${y + 14} ${x - 13} ${y + 9} Z`, '#8f959c', OUT, 1.2) + line(`M${x} ${y - 13} V${y + 11}`, '#d8dde2', 2) + line(`M${x - 9} ${y + 3} Q${x} ${y + 7} ${x + 9} ${y + 3}`, '#3a3e42', 1.4), a, x, y)
  const kind = String(o.contents ?? 'bones')
  const d1 = 1.6 * wave(ph, 0.2)
  const rd = rng(4)
  let inn = ''
  if (kind === 'bones' || kind === 'mixed') inn += ribs(126, 122, 40) + skull(66, 74, -14) + bone(120, 58, 28) + bone(64, 138, -34) + bone(146, 88, 70, 26) + (kind === 'bones' ? bone(96, 156, 8, 28) + bone(88, 104, 60, 22) : '')
  if (kind === 'treasure' || kind === 'mixed') { for (let i = 0; i < (kind === 'mixed' ? 12 : 24); i++) inn += coin(56 + rd() * 90, 56 + rd() * 92); inn += path('M96 84 l12 -8 l12 8 l-12 14 Z', '#7ad0ff', '#1e4a72', 1.2) + path('M96 84 l12 2 l12 -2 M108 86 v12', 'none', '#1e4a72', 0.9) + (kind === 'treasure' ? path('M60 118 h34 v20 q-17 6 -34 0 Z', '#7a4a22', OUT, 1.3) + path('M60 118 q17 -14 34 0 Z', '#9a6430', OUT, 1.3) + path('M74 114 h6 v10 h-6 Z', '#e0b040', OUT, 0.9) : '') }
  if (kind === 'weapons' || kind === 'mixed') inn += sword(88, 96, 38) + helm(140, 78, -20) + (kind === 'weapons' ? sword(128, 128, -52) + path('M54 122 Q70 114 82 124 Q80 146 66 152 Q54 142 54 122 Z', '#6a4030', OUT, 1.4) + `<circle cx="68" cy="132" r="4" fill="#a8adb3" stroke="${OUT}" stroke-width="1"/>` : '')
  if (kind === 'adventurer') inn += bone(74, 146, 78, 30) + bone(108, 152, 96, 30) + path('M66 92 Q92 78 118 92 L112 134 Q92 142 72 134 Z', '#6e5a48', OUT, 1.5) + line('M72 116 Q92 124 112 116', '#3a2a1c', 3) + ribs(92, 108, 0) + bone(56, 104, 58, 28) + bone(130, 100, -50, 28) + skull(92, 66, 10) + sword(146, 128, 26) + coin(64, 156) + coin(74, 162)
  inn = `<g transform="translate(${f(d1)} ${f(d1 * 0.7)})">${inn}</g>`
  let bub = ''
  for (let i = 0; i < 15; i++) { const x = 32 + ((i * 47) % 136); const y = 170 - ((ph + i / 15) % 1) * 140; const r = 2 + (i % 4) * 1.3; bub += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#fff" fill-opacity="0.12" stroke="${light(c.jelly, 0.7)}" stroke-width="1" opacity="0.8"/><circle cx="${f(x - r * 0.35)}" cy="${f(y - r * 0.35)}" r="${f(r * 0.28)}" fill="#fff" opacity="0.8"/>` }
  const side = (d: string, col: string, op: number): string => `<path d="${d}" fill="${col}" opacity="${op}"/>`
  const m = 17
  return {
    defs:
      `<linearGradient id="${id}j" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${light(c.jelly, 0.4)}" stop-opacity="0.62"/><stop offset="0.5" stop-color="${c.jelly}" stop-opacity="0.5"/><stop offset="1" stop-color="${dark(c.jelly, 0.4)}" stop-opacity="0.72"/></linearGradient>` +
      `<radialGradient id="${id}s" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffffff" stop-opacity="0.6"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>`,
    body:
      path(sq(0, 1), dark(c.jelly, 0.35), dark(c.jelly, 0.7), 2.4, 'fill-opacity="0.72"') + inn + path(sq(0, 1), `url(#${id}j)`, 'none', 0) +
      side(`M${L + 4} ${L + 4} L${R - 4} ${L + 4} L${R - m} ${L + m} L${L + m} ${L + m} Z`, '#fff', 0.24) + side(`M${L + 4} ${L + 4} L${L + m} ${L + m} L${L + m} ${R - m} L${L + 4} ${R - 4} Z`, '#fff', 0.13) + side(`M${R - 4} ${L + 4} L${R - 4} ${R - 4} L${R - m} ${R - m} L${R - m} ${L + m} Z`, '#0b0806', 0.2) + side(`M${L + 4} ${R - 4} L${R - 4} ${R - 4} L${R - m} ${R - m} L${L + m} ${R - m} Z`, '#0b0806', 0.32) +
      path(sq(m, 0.6), 'none', light(c.jelly, 0.65), 1.8, 'opacity="0.75"') + bub +
      `<ellipse cx="64" cy="52" rx="42" ry="22" transform="rotate(-28 64 52)" fill="url(#${id}s)"/>` + line('M38 78 Q40 46 70 38', '#fff', 4.4, 'opacity="0.55"') + line('M80 36 L88 35.4', '#fff', 4.4, 'opacity="0.5"') + line('M160 130 Q160 154 140 162', light(c.jelly, 0.7), 2.6, 'opacity="0.45"') +
      path(sq(1.6, 1), 'none', light(c.jelly, 0.5), 1.4, 'opacity="0.6"'),
    shadow: path(sq(0, 1), dark(c.jelly, 0.35), dark(c.jelly, 0.7), 2.4)
  }
}

// ------------------------------------------------------------------ the horror of the deep

export function drawTentacles(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'kr'
  const n = Math.max(4, Math.min(12, Math.round(Number(o.tentacles ?? 8))))
  let arms = ''
  for (const i of Array.from({ length: n }, (_, k) => k).sort((a, b) => (a % 2) - (b % 2))) {
    const t = n === 1 ? 0.5 : i / (n - 1)
    const side = t < 0.5 ? -1 : 1
    const a = -Math.PI / 2 + (t - 0.5) * 4.7
    const w = 0.22 * wave(ph, i * 0.23)
    const L = i === 0 || i === n - 1 ? 0.9 : 1
    const P = (r: number, d: number): Pt => [100 + Math.cos(a + d) * r, 82 + Math.sin(a + d) * r * (Math.sin(a) > 0 ? 1.04 : 0.8)]
    const st: Station[] = [[...P(16, 0), 12], [...P(38, w - side * 0.1), 10.6], [...P(62 * L, side * 0.14 - w), 8], [...P(82 * L, side * 0.02 + w), 5.6], [...P(94 * L, -side * 0.18 + w), 3.6], [...P(88 * L, -side * 0.36 + w * 1.2), 1.6]]
    const sp = thick(st, 6)
    arms += path(tube(st), `url(#${id}t)`, OUT, 1.5)
    let ridge = ''
    for (let k = 0; k < 15; k++) { const u = 0.14 + k * 0.055; const v = -side * 0.62; const p = at(sp, u, v); const e = at(sp, u, -side); const r = Math.max(0.9, Math.hypot(e[0] - at(sp, u)[0], e[1] - at(sp, u)[1]) * 0.3); arms += `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(r)}" fill="${c.sucker}" stroke="${dark(c.body, 0.5)}" stroke-width="0.8"/>` + (r > 1.6 ? `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(r * 0.4)}" fill="${dark(c.sucker, 0.45)}"/>` : ''); const q = at(sp, u, side * 0.5); ridge += `${k ? 'L' : 'M'}${f(q[0])} ${f(q[1])}` }
    arms += line(ridge, light(c.body, 0.45), 1.8, 'opacity="0.45"')
  }
  const puff = 1.2 * wave(ph)
  const st = st3([[100, 52, 14], [100, 60, 26], [100, 74, 31], [100, 88, 28], [100, 100, 31 + puff], [100, 122, 37 + puff], [100, 146, 33 + puff], [100, 168, 20], [100, 184, 6]])
  const fin = both(path(`M70 128 Q${f(46 + puff * 2)} 142 ${f(50 + puff)} 166 Q66 172 86 174 Z`, `url(#${id}t)`, OUT, 1.5) + line(`M70 138 L${f(55 + puff)} 160 M74 148 L64 167`, dark(c.body, 0.5), 1.5, 'opacity="0.6"'))
  const rd = rng(11)
  let sk = ''
  for (let i = 0; i < 30; i++) { const p = at(st, 0.4 + rd() * 0.52, (rd() * 2 - 1) * 0.8); const r = 1.6 + rd() * 3.6; sk += path(shaggy(p[0], p[1], r * 1.2, r, 5, 0.2, i), c.spots, 'none', 0, 'opacity="0.75"') }
  sk += both(line('M94 100 Q82 124 88 160 M97 104 Q92 130 96 166', dark(c.body, 0.5), 1.7, 'opacity="0.4"')) + blot(id, 'l', 84, 116, 17, 24) + blot(id, 'l', 88, 68, 14, 9, 0.8) + blot(id, 'd', 122, 134, 18, 32)
  const face = both(path('M70 66 Q74 56 86 58 Q92 70 84 82 Q72 82 70 66 Z', dark(c.body, 0.35), OUT, 1.3) + eye(79.6, 69.6, 7, 9, c.eye, true, -14) + `<ellipse cx="77" cy="65" rx="1.8" ry="2.6" fill="#fff" opacity="0.8"/>` + line('M70 64 Q78 53 90 61', OUT, 5) + line('M70 64 Q78 53 90 61', light(c.body, 0.1), 3))
  const beak = o.beak === false ? '' : path('M90 56 Q92 42 100 34 Q108 42 110 56 Q100 62 90 56 Z', '#3a2a20', OUT, 1.5) + line('M100 38 V56 M95 48 Q97 42 99 40', '#8a6a50', 1.6)
  const b = path(tube(st), `url(#${id}V)`, OUT, 1.9)
  return { defs: vol(`${id}V`, c.body, 62, 138) + radial(`${id}t`, c.body, { lift: 0.24, drop: 0.4 }) + soft(id), body: arms + fin + beak + b + sk + face + line('M86 92 Q100 98 114 92', dark(c.body, 0.5), 1.8, 'opacity="0.5"'), shadow: arms + fin + beak + b }
}
