/**
 * Animals that aren't four-legged walkers, seen from above and facing north: a bat and a bird with
 * wings spread, a coiled snake, a beetle, a frog, a hedgehog, a seal. Lit from the upper left like every sprite. Original drawing code.
 */

import { OUT, both, dark, f, light, line, path, taper, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { at, furPoints, furStrokes, rng, tube, type Station } from './furKit'

const eyeOf = (x: number, y: number, r: number, col: string, glow: boolean): string =>
  (glow ? `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 2.6)}" fill="${col}" opacity="0.32"/>` : '') +
  `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 1.2)}" fill="${OUT}"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${col}"/>` +
  `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.45)}" fill="${OUT}"/><circle cx="${f(x - r * 0.35)}" cy="${f(y - r * 0.35)}" r="${f(Math.max(0.45, r * 0.25))}" fill="#fff" opacity="0.85"/>`

/** A coat gradient across x, lit from the left. */
const across = (id: string, c: string, x0: number, x1: number): string =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(x0)}" y1="0" x2="${f(x1)}" y2="6">` +
  `<stop offset="0" stop-color="${dark(c, 0.45)}"/><stop offset="0.3" stop-color="${c}"/><stop offset="0.45" stop-color="${light(c, 0.28)}"/>` +
  `<stop offset="0.62" stop-color="${light(c, 0.06)}"/><stop offset="0.85" stop-color="${dark(c, 0.3)}"/><stop offset="1" stop-color="${dark(c, 0.58)}"/></linearGradient>`

// ------------------------------------------------------------------ bat

export function drawBat(c: Colors, o: Opts, phase: number): Drawn {
  const id = 'ab'
  const flap = wave(phase)
  const span = 0.88 + 0.1 * flap
  const mem = c.back
  const defs =
    across(`${id}b`, c.body, 86, 114) +
    // the membrane: dark by the body, thinner (lighter) toward the trailing edge
    `<radialGradient id="${id}w" gradientUnits="userSpaceOnUse" cx="92" cy="92" r="${f(90 * span)}"><stop offset="0" stop-color="${dark(mem, 0.35)}"/><stop offset="0.55" stop-color="${mem}"/><stop offset="1" stop-color="${light(mem, 0.22)}"/></radialGradient>`
  const s: string[] = []
  const wing = (): string => {
    const sh: Pt = [91, 86]
    const el: Pt = [100 - 30 * span, 80 - 4 * flap]
    const wr: Pt = [100 - 52 * span, 74 - 8 * flap]
    const tips: Pt[] = [[100 - 92 * span, 70 - 10 * flap], [100 - 90 * span, 100 - 2 * flap], [100 - 72 * span, 122 + 2 * flap], [100 - 46 * span, 132 + 4 * flap]]
    const root: Pt = [93, 120]
    // the leading edge: shoulder, elbow, wrist, first finger tip; then scallops between the fingers back to the body
    let d = `M${f(sh[0])} ${f(sh[1])} Q${f(el[0])} ${f(el[1] - 6)} ${f(wr[0])} ${f(wr[1])} L${f(tips[0][0])} ${f(tips[0][1])}`
    const chain = [...tips, root]
    for (let i = 1; i < chain.length; i++) {
      const a = chain[i - 1]
      const b = chain[i]
      const mx = (a[0] + b[0]) / 2
      const my = (a[1] + b[1]) / 2
      d += ` Q${f(mx + (wr[0] - mx) * 0.32)} ${f(my + (wr[1] - my) * 0.32)} ${f(b[0])} ${f(b[1])}`
    }
    d += ' Z'
    let g = path(d, `url(#${id}w)`, OUT, 1.3)
    // finger bones fanning from the wrist, the arm from the shoulder
    const bone = dark(c.body, 0.15)
    g += line(tips.map((t) => `M${f(wr[0])} ${f(wr[1])} Q${f((wr[0] + t[0]) / 2 + 2)} ${f((wr[1] + t[1]) / 2 - 2)} ${f(t[0])} ${f(t[1])}`).join(''), OUT, 2.6)
    g += line(tips.map((t) => `M${f(wr[0])} ${f(wr[1])} Q${f((wr[0] + t[0]) / 2 + 2)} ${f((wr[1] + t[1]) / 2 - 2)} ${f(t[0])} ${f(t[1])}`).join(''), bone, 1.5)
    g += path(taper([sh, [el[0] + 6, el[1] - 4], [el[0] - 4, el[1] - 4], wr], 6, 3.6), `url(#${id}b)`, OUT, 1)
    // fine veins in the membrane
    g += line(tips.slice(1).map((t, i) => {
      const m: Pt = [(wr[0] + t[0]) / 2, (wr[1] + t[1]) / 2]
      const n = chain[i + 2]
      return `M${f(m[0])} ${f(m[1])} Q${f((m[0] + n[0]) / 2 + 3)} ${f((m[1] + n[1]) / 2 - 4)} ${f((m[0] + n[0] * 2) / 3)} ${f((m[1] + n[1] * 2) / 3)}`
    }).join(''), dark(mem, 0.35), 0.6, 'opacity="0.6"')
    g += `<path d="M${f(wr[0])} ${f(wr[1])} l-2 -7 l4.5 4 Z" fill="${c.claw}" stroke="${OUT}" stroke-width="0.5"/>`
    return g
  }
  s.push(both(wing()))
  // a furry body and the hind feet trailing behind
  s.push(both(path(taper([[95, 116], [93, 122], [92, 128], [91, 132]], 3, 2), dark(c.body, 0.2), OUT, 0.7)))
  const body: Station[] = [[100, 78, 7], [100, 86, 11], [100, 98, 12], [100, 110, 10], [100, 120, 5]]
  s.push(path(tube(body, { jag: 1, seed: 3, from: 0, to: 1 }), `url(#${id}b)`, OUT, 1.2))
  s.push(furStrokes(furPoints(body, 30, 2), 3.5, dark(c.body, 0.45), 0.7, 0.55))
  // head: big ears forward and out, a pug nose at the front, small bright eyes
  const ear = path('M93 76 Q84 66 85 55 Q92 62 98 72 Z', dark(c.body, 0.1), OUT, 0.9) + path('M92.5 73 Q87 66 87 59 Q92 65 96 71 Z', '#b07a78', 'none', 0, 'opacity="0.6"')
  s.push(both(ear))
  s.push(path(tube([[100, 64, 3.5], [100, 68, 6.5], [100, 75, 8.5], [100, 81, 7]], {}), `url(#${id}b)`, OUT, 1))
  s.push(path('M96.5 66 Q100 62.5 103.5 66 Q100 68.5 96.5 66 Z', c.nose, OUT, 0.5))
  const glow = o.glow === true
  const ec = glow ? '#ff6a1a' : c.eye
  s.push(both(eyeOf(95.5, 70.5, 1.3, ec, glow)))
  return { defs, body: s.join('') }
}

// ------------------------------------------------------------------ bird

export function drawBird(c: Colors, o: Opts, phase: number): Drawn {
  const id = 'ad'
  const flap = wave(phase)
  const span = 0.88 + 0.07 * flap
  const defs =
    across(`${id}b`, c.body, 84, 116) +
    `<linearGradient id="${id}w" gradientUnits="userSpaceOnUse" x1="92" y1="80" x2="${f(100 - 92 * span)}" y2="110"><stop offset="0" stop-color="${light(c.body, 0.12)}"/><stop offset="0.6" stop-color="${c.body}"/><stop offset="1" stop-color="${dark(c.body, 0.3)}"/></linearGradient>`
  const s: string[] = []
  const wing = (): string => {
    let g = ''
    // primaries: long flight feathers fanned from the wrist like fingers (under the wing)
    const wx = 100 - 64 * span
    for (let i = 0; i < 6; i++) {
      const root: Pt = [wx - i * 0.6, 77 + i * 4 - 3 * flap]
      const a = ((192 - i * 13) * Math.PI) / 180
      const len = 25 - Math.abs(i - 1.5) * 1.6
      const tip: Pt = [root[0] + Math.cos(a) * len, root[1] + Math.sin(a) * len]
      const nx = -Math.sin(a) * 3.8
      const ny = Math.cos(a) * 3.8
      g += path(`M${f(root[0] + nx)} ${f(root[1] + ny)} Q${f(tip[0] + nx * 0.9)} ${f(tip[1] + ny * 0.9)} ${f(tip[0])} ${f(tip[1])} Q${f(tip[0] - nx * 0.9)} ${f(tip[1] - ny * 0.9)} ${f(root[0] - nx)} ${f(root[1] - ny)} Z`, i % 2 ? c.back : dark(c.back, 0.15), OUT, 0.8)
      g += line(`M${f(root[0])} ${f(root[1])} L${f(tip[0] - Math.cos(a) * 3)} ${f(tip[1] - Math.sin(a) * 3)}`, light(c.back, 0.2), 0.5, 'opacity="0.6"')
    }
    // secondaries along the trailing edge
    for (let i = 0; i < 7; i++) {
      const bx = 90 - i * ((90 - wx - 4) / 6)
      const by = 100 - 2 * flap * (i / 7)
      g += path(`M${f(bx + 4.8)} ${f(by)} Q${f(bx + 4.8)} ${f(by + 12)} ${f(bx - 0.5)} ${f(by + 16)} Q${f(bx - 4.8)} ${f(by + 12)} ${f(bx - 4.8)} ${f(by)} Z`, i % 2 ? dark(c.back, 0.05) : c.back, OUT, 0.7)
      g += line(`M${f(bx)} ${f(by + 2)} L${f(bx)} ${f(by + 13)}`, light(c.back, 0.2), 0.5, 'opacity="0.5"')
    }
    // the arm of the wing, with rows of coverts over it
    g += path(`M92 80 Q${f(100 - 40 * span)} ${f(66 - 4 * flap)} ${f(wx)} ${f(74 - 3 * flap)} Q${f(wx - 5)} ${f(88 - 3 * flap)} ${f(wx + 2)} ${f(100 - 3 * flap)} Q${f(100 - 30 * span)} 106 92 108 Z`, `url(#${id}w)`, OUT, 1.2)
    for (let row = 0; row < 3; row++) {
      const n = 7 - row
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1)
        const x = 90 - t * (90 - wx - 6 - row * 4)
        const y = 80 + row * 8 - Math.sin(t * Math.PI) * 6 + t * 2 - 3 * flap * t
        g += path(`M${f(x + 4)} ${f(y)} Q${f(x + 3.4)} ${f(y + 8)} ${f(x - 0.4)} ${f(y + 10)} Q${f(x - 4)} ${f(y + 7)} ${f(x - 3.8)} ${f(y)} Z`, row === 0 ? light(c.body, 0.16) : row === 1 ? light(c.body, 0.06) : dark(c.body, 0.06), dark(c.body, 0.5), 0.5)
      }
    }
    return g
  }
  // tail fan behind
  const fan = 2 * wave(phase, 0.3)
  for (let i = -3; i <= 3; i++) s.push(path(`M${f(100 + i * 1.5)} 112 L${f(100 + i * 6.5 - 3.4 + fan)} 148 Q${f(100 + i * 6.5 + fan)} 151 ${f(100 + i * 6.5 + 3.4 + fan)} 148 Z`, i % 2 ? c.back : dark(c.body, 0.06), OUT, 0.6))
  s.push(both(wing()))
  // body: a teardrop with scaled feathers down the back
  const body: Station[] = [[100, 70, 7], [100, 78, 11], [100, 92, 13], [100, 106, 10], [100, 118, 5]]
  const bd = tube(body)
  s.push(path(bd, `url(#${id}b)`, OUT, 1.2))
  const sc: string[] = []
  const r = rng(5)
  for (let i = 0; i < 26; i++) {
    const p = at(body, 0.12 + r() * 0.8, (r() * 2 - 1) * 0.75)
    sc.push(`M${f(p[0] - 2.4)} ${f(p[1])} Q${f(p[0])} ${f(p[1] + 3)} ${f(p[0] + 2.4)} ${f(p[1])}`)
  }
  s.push(line(sc.join(''), dark(c.body, 0.4), 0.7, 'opacity="0.6"'))
  // head and a hooked beak pointing forward
  s.push(path(tube([[100, 58, 4], [100, 62, 8], [100, 69, 9], [100, 76, 7]], {}), `url(#${id}b)`, OUT, 1.1))
  s.push(path('M96 61 Q97 52 100 47 Q103 52 104 61 Q100 63 96 61 Z', c.claw, OUT, 0.9) + line('M100 48 L100 58', dark(c.claw, 0.3), 0.6, 'opacity="0.6"'))
  s.push(both(path('M96 66 Q93 64 92.5 69 Z', dark(c.body, 0.35), 'none', 0, 'opacity="0.6"')))
  const glow = o.glow === true
  s.push(both(eyeOf(94.6, 64, 1.5, glow ? '#ff6a1a' : c.eye, glow)))
  return { defs, body: s.join('') }
}

// ------------------------------------------------------------------ snake

export function drawSnake(c: Colors, o: Opts, phase: number): Drawn {
  const id = 'as'
  const defs =
    `<radialGradient id="${id}b" gradientUnits="userSpaceOnUse" cx="92" cy="90" r="70"><stop offset="0" stop-color="${light(c.body, 0.25)}"/><stop offset="0.6" stop-color="${c.body}"/><stop offset="1" stop-color="${dark(c.body, 0.35)}"/></radialGradient>` +
    `<pattern id="${id}s" width="5" height="4" patternUnits="userSpaceOnUse"><path d="M0 4 Q2.5 0 5 4" fill="none" stroke="${dark(c.body, 0.5)}" stroke-width="0.55" opacity="0.6"/></pattern>`
  // a coil: from the head (north) spiralling round to the tail, sliding a little with the phase
  const n = 18
  const pts: Station[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const a = t * Math.PI * 2.55 + 0.12 * wave(phase, t)
    const r = 54 * (1 - t * 0.6)
    const w = t < 0.06 ? 7 + t * 40 : 9.5 * (1 - t * 0.78) + 0.8
    pts.push([100 + Math.sin(a) * r * (t < 0.08 ? 0.3 + (t / 0.08) * 0.6 : 0.9), 100 - Math.cos(a) * r, w])
  }
  const s: string[] = []
  const seg = (from: number, to: number): string => {
    const st = pts.slice(from, to + 1)
    const d = tube(st, { per: 5 })
    let g = path(d, `url(#${id}b)`, OUT, 1.2) + `<path d="${d}" fill="url(#${id}s)"/>`
    // a paler line along the top of the back catches the light, dark blotches along the spine
    g += `<path d="${tube(st.map(([x, y, w]): Station => [x - 0.8, y - 0.8, w * 0.3]), { per: 5 })}" fill="${light(c.body, 0.3)}" opacity="0.45"/>`
    const m = st.length - 1
    for (let i = 1; i < m * 3; i += 2) {
      const p = at(st, i / (m * 3), 0)
      const w = st[Math.round((i / (m * 3)) * m)][2]
      g += `<ellipse cx="${f(p[0])}" cy="${f(p[1])}" rx="${f(w * 0.5)}" ry="${f(w * 0.5)}" fill="${c.mark}" opacity="0.75"/>`
    }
    return g
  }
  // the tail half first, the head half over it
  s.push(seg(9, n))
  s.push(seg(1, 10))
  // the head: broad at the jaw, eyes on the sides, a flickering tongue
  const h = pts[1]
  const hx = h[0]
  const hy = h[1]
  if (wave(phase) > 0.2) s.push(line(`M${f(hx)} ${f(hy - 17)} l0 -7 l-2.4 -3.5 M${f(hx)} ${f(hy - 24)} l2.4 -3.5`, '#c03040', 1.1))
  s.push(path(`M${f(hx - 9)} ${f(hy + 4)} Q${f(hx - 11.5)} ${f(hy - 8)} ${f(hx - 5)} ${f(hy - 15)} Q${f(hx)} ${f(hy - 19)} ${f(hx + 5)} ${f(hy - 15)} Q${f(hx + 11.5)} ${f(hy - 8)} ${f(hx + 9)} ${f(hy + 4)} Z`, `url(#${id}b)`, OUT, 1.2))
  s.push(`<path d="M${f(hx - 6)} ${f(hy - 2)} Q${f(hx)} ${f(hy - 20)} ${f(hx + 6)} ${f(hy - 2)}" fill="none" stroke="${dark(c.body, 0.4)}" stroke-width="0.7" opacity="0.6"/>`)
  s.push(path(`M${f(hx - 3)} ${f(hy - 4)} L${f(hx)} ${f(hy + 2)} L${f(hx + 3)} ${f(hy - 4)} Z`, c.mark, 'none', 0, 'opacity="0.8"'))
  const glow = o.glow === true
  const ec = glow ? '#ff6a1a' : c.eye
  for (const sx of [-1, 1]) s.push(eyeOf(hx + sx * 6.8, hy - 8, 1.6, ec, glow) + `<ellipse cx="${f(hx + sx * 6.8)}" cy="${f(hy - 8)}" rx="0.4" ry="1.3" fill="${OUT}"/>`)
  s.push(`<circle cx="${f(hx - 2)}" cy="${f(hy - 15.5)}" r="0.7" fill="${OUT}"/><circle cx="${f(hx + 2)}" cy="${f(hy - 15.5)}" r="0.7" fill="${OUT}"/>`)
  return { defs, body: s.join('') }
}

// ------------------------------------------------------------------ beetle

export function drawBeetle(c: Colors, o: Opts, phase: number): Drawn {
  const id = 'ae'
  const b = c.body
  const defs =
    across(`${id}b`, b, 74, 126) +
    // a glossy shell: a hard highlight near the top of each wing case
    `<radialGradient id="${id}g" cx="35%" cy="25%" r="55%"><stop offset="0" stop-color="#ffffff" stop-opacity="0.55"/><stop offset="0.35" stop-color="#ffffff" stop-opacity="0.12"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>`
  const s: string[] = []
  // six jointed legs
  for (let i = 0; i < 3; i++) {
    const y = 80 + i * 18
    const k = 4 * wave(phase, i * 0.33)
    const hip: Pt = [92, y]
    const knee: Pt = [72, y - 8 + i * 6 - k]
    const foot: Pt = [60, y - 22 + i * 22 - k]
    const leg =
      path(taper([hip, [84, y - 3], [78, knee[1] + 1], knee], 5.5, 3.6), dark(b, 0.25), OUT, 0.8) +
      path(taper([knee, [68, (knee[1] + foot[1]) / 2], [64, foot[1] + 2], foot], 3.4, 1.8), dark(b, 0.32), OUT, 0.7) +
      `<circle cx="${f(knee[0])}" cy="${f(knee[1])}" r="2" fill="${dark(b, 0.15)}" stroke="${OUT}" stroke-width="0.5"/>` +
      line(`M${f(foot[0])} ${f(foot[1])} l-2.5 ${i === 2 ? 2 : -2}`, OUT, 1)
    s.push(both(leg))
  }
  // antennae
  const tw = 2 * wave(phase, 0.5)
  s.push(both(line(`M95 54 Q86 42 ${f(82 - tw)} 30 Q${f(80 - tw)} 26 ${f(77 - tw)} 25`, OUT, 1.6) + line(`M95 54 Q86 42 ${f(82 - tw)} 30 Q${f(80 - tw)} 26 ${f(77 - tw)} 25`, dark(b, 0.1), 0.8)))
  // wing cases (elytra) with their seam, the pronotum, the head and mandibles
  const shell = 'M76 98 Q72 150 100 158 Q128 150 124 98 Q121 86 100 86 Q79 86 76 98 Z'
  s.push(path(shell, `url(#${id}b)`, OUT, 1.4))
  if (o.markings === 'spots') for (let i = 0; i < 6; i++) s.push(both(`<circle cx="${86 + (i % 2) * 6}" cy="${102 + i * 8}" r="2.8" fill="${c.mark}"/>`))
  if (o.markings === 'stripes') for (let i = 0; i < 4; i++) s.push(line(`M78 ${110 + i * 11} Q100 ${116 + i * 11} 122 ${110 + i * 11}`, c.mark, 3, 'opacity="0.8"'))
  s.push(line('M100 88 L100 156', OUT, 1.3))
  s.push(both(line('M88 96 Q83 124 92 148', dark(b, 0.4), 0.7, 'opacity="0.6"') + line('M93 94 Q90 124 96 150', dark(b, 0.4), 0.6, 'opacity="0.45"')))
  s.push(both(`<ellipse cx="88" cy="106" rx="9" ry="16" fill="url(#${id}g)"/>`))
  s.push(path('M80 76 Q80 92 100 92 Q120 92 120 76 Q116 64 100 64 Q84 64 80 76 Z', `url(#${id}b)`, OUT, 1.2))
  s.push(`<ellipse cx="94" cy="72" rx="9" ry="5" fill="url(#${id}g)"/>`)
  const nip = 2 * wave(phase)
  s.push(both(path(`M95 53 Q84 46 ${f(88 + nip)} 36 Q91 44 98 50 Z`, c.claw, OUT, 0.8)))
  s.push(`<ellipse cx="100" cy="58" rx="10.5" ry="8.5" fill="${dark(b, 0.22)}" stroke="${OUT}" stroke-width="1"/><ellipse cx="97" cy="55.5" rx="4" ry="2.4" fill="#ffffff" opacity="0.25"/>`)
  const glow = o.glow === true
  s.push(both(eyeOf(92.2, 55.5, 1.7, glow ? '#ff6a1a' : c.eye, glow)))
  return { defs, body: s.join('') }
}

// ------------------------------------------------------------------ frog

/** A giant frog or toad: a squat body, folded hind legs, splayed toes, eyes bulging at the front of the head. */
export function drawFrog(c: Colors, o: Opts, phase: number): Drawn {
  const id = 'af'
  const puff = 1.5 * wave(phase)
  const defs = across(`${id}b`, c.body, 58, 142) + across(`${id}j`, dark(c.body, 0.08), 30, 90)
  const toes = (x: number, y: number, dir: number, r: number): string => [-0.7, -0.1, 0.5].map((a) => { const e: Pt = [x + Math.sin(a + dir) * r, y - Math.cos(a + dir) * r]; return path(taper([[x, y], [(x + e[0]) / 2, (y + e[1]) / 2], [(x + e[0]) / 2, (y + e[1]) / 2], e], 5, 3), dark(c.body, 0.12), OUT, 0.8) + `<circle cx="${f(e[0])}" cy="${f(e[1])}" r="2.7" fill="${light(c.body, 0.15)}" stroke="${OUT}" stroke-width="0.6"/>` }).join('')
  const hind = toes(38, 146, -0.5, 17) + path(taper([[78, 130], [52, 104], [34, 116], [36, 146]], 14, 8), `url(#${id}j)`, OUT, 1.2) + path(taper([[84, 138], [62, 140], [46, 124], [40, 108]], 28, 17), `url(#${id}j)`, OUT, 1.4) + line('M74 134 L64 128 M66 128 L56 120 M58 120 L49 112', c.mark, 4, 'opacity="0.55"')
  const fore = toes(52, 66, -0.35, 13) + path(taper([[74, 88], [58, 92], [50, 80], [52, 66]], 14, 8), `url(#${id}j)`, OUT, 1.2)
  const st: Station[] = [[100, 40, 13], [100, 46, 24], [100, 58, 32], [100, 74, 34 + puff], [100, 94, 38 + puff], [100, 114, 37], [100, 134, 27], [100, 148, 9]]
  let marks = ''
  for (const [u, v, r] of [[0.3, -0.5, 6], [0.38, 0.4, 7], [0.5, -0.2, 7], [0.58, 0.55, 6], [0.62, -0.62, 6.4], [0.74, 0.1, 7], [0.82, -0.4, 5]]) {
    const p = at(st, u, v)
    marks += `<ellipse cx="${f(p[0])}" cy="${f(p[1])}" rx="${r}" ry="${f(r * 0.8)}" fill="${c.mark}" opacity="0.55"/><circle cx="${f(p[0] - 1.4)}" cy="${f(p[1] - 1.4)}" r="${f(r * 0.3)}" fill="${light(c.body, 0.4)}" opacity="0.7"/>`
  }
  const ridge = both(line('M78 58 Q70 92 82 136', light(c.body, 0.4), 2.6, 'opacity="0.6"'))
  const mouth = line('M74 54 Q82 41 100 39.6 Q118 41 126 54', dark(c.body, 0.55), 1.8)
  const eyes = both(`<circle cx="80" cy="54" r="9" fill="${dark(c.body, 0.1)}" stroke="${OUT}" stroke-width="1.2"/>` + `<ellipse cx="79" cy="52" rx="6" ry="5.4" fill="${o.glow === true ? '#ff6a1a' : c.eye}" stroke="${OUT}" stroke-width="0.8"/><ellipse cx="78.6" cy="51.6" rx="3.6" ry="1.7" fill="${OUT}"/><circle cx="76.6" cy="50" r="1.2" fill="#fff" opacity="0.85"/>` + `<circle cx="96.6" cy="42.6" r="1.1" fill="${OUT}"/>`)
  const body = path(tube(st), `url(#${id}b)`, OUT, 1.6)
  return { defs, body: both(hind) + both(fore) + body + marks + ridge + mouth + eyes, shadow: both(hind) + both(fore) + body }
}

// ------------------------------------------------------------------ hedgehog

/** A dome of spines with a small pointed face, round ears and four little feet. */
export function drawHedgehog(c: Colors, o: Opts, phase: number): Drawn {
  const id = 'ah'
  const puff = 1 + 0.025 * wave(phase)
  const sniff = 2.4 * wave(phase, 0.25)
  const defs = across(`${id}b`, c.body, 62, 138) + across(`${id}f`, c.belly, 84, 116)
  const st: Station[] = [[100, 64, 14], [100, 72, 29], [100, 88, 38], [100, 108, 41], [100, 128, 36], [100, 144, 24], [100, 154, 8]]
  const feet = both([[66, 82, -14], [64, 136, 16]].map(([x, y, a]) => `<g transform="rotate(${a} ${x} ${y})"><ellipse cx="${x}" cy="${y}" rx="5.4" ry="7" fill="${dark(c.belly, 0.25)}" stroke="${OUT}" stroke-width="1"/>` + line(`M${x - 3} ${y - 6} l-1 -4 M${x} ${y - 7} l0 -4 M${x + 3} ${y - 6} l1 -4`, OUT, 1.4) + '</g>').join(''))
  const face: Station[] = [[100 + sniff, 32, 3], [100 + sniff * 0.8, 38, 6], [100 + sniff * 0.4, 48, 11], [100, 59, 16], [100, 69, 17]]
  const faceP = path(tube(face, { jag: 0.7, seed: 4, from: 0.4, to: 1 }), `url(#${id}f)`, OUT, 1.2) + furStrokes(furPoints(face, 24, 3, { from: 0.25 }), 4, dark(c.belly, 0.4), 0.8, 0.5)
  const nose = `<ellipse cx="${f(100 + sniff)}" cy="31.5" rx="3.6" ry="3" fill="${c.nose}" stroke="${OUT}" stroke-width="0.7"/><circle cx="${f(99 + sniff)}" cy="30.6" r="0.9" fill="#fff" opacity="0.6"/>`
  const ears = both(`<circle cx="85" cy="60" r="5" fill="${dark(c.belly, 0.15)}" stroke="${OUT}" stroke-width="0.9"/><circle cx="85.4" cy="59.6" r="2.6" fill="#b88a7e"/>`)
  const eyes = both(eyeOf(92, 47, 1.9, o.glow === true ? '#ff6a1a' : '#1c1410', o.glow === true))
  // spines in rings from the rim inward, each laid back over the next, pale at the tips
  const r = rng(6)
  let spines = ''
  for (let ring = 0; ring < 6; ring++) {
    const k = 1 - ring * 0.165
    const n = Math.round(46 * k)
    const under: string[] = []
    const tips: string[] = []
    for (let i = 0; i < n; i++) {
      const a = ((i + r() * 0.6) / n) * Math.PI * 2
      const p: Pt = [100 + Math.cos(a) * 39 * k * 0.86, 110 + Math.sin(a) * 43 * k * 0.86]
      const len = 13 + r() * 4
      // they fan out and lean toward the tail
      const e: Pt = [p[0] + Math.cos(a) * len, p[1] + Math.sin(a) * len * 0.8 + 5]
      under.push(`M${f(p[0])} ${f(p[1])} L${f(e[0])} ${f(e[1])}`)
      tips.push(`M${f(p[0] + (e[0] - p[0]) * 0.62)} ${f(p[1] + (e[1] - p[1]) * 0.62)} L${f(e[0])} ${f(e[1])}`)
    }
    spines += line(under.join(''), OUT, 3) + line(under.join(''), ring % 2 ? c.back : dark(c.body, 0.1), 1.8) + line(tips.join(''), light(c.belly, 0.2), 1.3, 'opacity="0.85"')
  }
  const dome = path(tube(st, { jag: 2.5, seed: 5, from: 0, to: 1 }), `url(#${id}b)`, OUT, 1.4)
  const g = (x: string): string => `<g transform="translate(100 104) scale(${f(puff * 100) / 100}) translate(-100 -104)">${x}</g>`
  return { defs, body: feet + faceP + nose + eyes + g(dome + spines) + ears, shadow: feet + faceP + g(dome) }
}

// ------------------------------------------------------------------ seal

/** A seal hauled out: a smooth barrel of a body, front flippers out, hind flippers together behind. */
export function drawSeal(c: Colors, o: Opts, phase: number): Drawn {
  const id = 'al'
  const sw = 5 * wave(phase)
  const defs = across(`${id}b`, c.body, 68, 132) + `<radialGradient id="${id}s"><stop offset="0" stop-color="#ffffff" stop-opacity="0.4"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>`
  const st: Station[] = [[100, 24, 6], [100, 30, 11], [100, 40, 15], [100, 50, 15.5], [100, 60, 17], [100, 74, 26], [100, 92, 32], [100, 112, 30], [100, 134, 21], [100 + sw * 0.3, 152, 12], [100 + sw * 0.5, 162, 8]]
  const flip = path(taper([[74, 80], [56, 84], [46, 98], [42 - sw * 0.4, 114]], 19, 7), c.back, OUT, 1.3) + line(`M60 90 L${f(45 - sw * 0.4)} 110 M66 92 L${f(50 - sw * 0.4)} 112`, dark(c.back, 0.4), 1, 'opacity="0.6"')
  const hind = [-1, 1].map((k) => path(taper([[100 + sw * 0.4 + k * 3, 158], [100 + sw * 0.6 + k * 6, 168], [100 + sw + k * 12, 178], [100 + sw * 1.2 + k * 15, 192]], 9, 13), c.back, OUT, 1.2) + line(`M${f(100 + sw * 0.6 + k * 7)} 170 L${f(100 + sw * 1.2 + k * 14)} 190`, dark(c.back, 0.4), 1, 'opacity="0.6"')).join('')
  const body = path(tube(st), `url(#${id}b)`, OUT, 1.5)
  const spots = furPoints(st, 34, 7, { from: 0.35, to: 0.92, spread: 0.8 }).map(({ p }, i) => `<ellipse cx="${f(p[0])}" cy="${f(p[1])}" rx="${1.6 + (i % 3) * 0.9}" ry="${1.4 + (i % 2) * 0.9}" fill="${c.mark}" opacity="0.5"/>`).join('')
  const face = `<ellipse cx="100" cy="29" rx="9" ry="6.5" fill="${light(c.belly, 0.1)}" opacity="0.8"/>` + path('M96 25 Q100 21.6 104 25 Q100 29 96 25 Z', c.nose, OUT, 0.6) + both(eyeOf(89.5, 37, 2.6, o.glow === true ? '#ff6a1a' : '#241a16', o.glow === true) + line('M92 28 l-13 -3 M92 30 l-14 1 M92 32 l-12 5', light(c.belly, 0.5), 0.6, 'opacity="0.8"'))
  const sheen = `<ellipse cx="90" cy="92" rx="11" ry="34" fill="url(#${id}s)"/><ellipse cx="95" cy="46" rx="7" ry="10" fill="url(#${id}s)"/>`
  return { defs, body: hind + both(flip) + body + spots + sheen + face, shadow: hind + both(flip) + body }
}
