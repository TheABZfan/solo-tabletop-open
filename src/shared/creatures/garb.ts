/**
 * Soft armour and clothes for people sprites, so each reads differently from above: hardened leather
 * (stitched panels, moulded spaulders, bracers), studded leather (the same with rows of studs), hide
 * (a shaggy fur mantle, patched and lashed), padded (a quilted gambeson with rolled shoulders), a coat
 * (standing collar, seams, tails), a robe (hood lying on the back, embroidered yoke, bell sleeves) and
 * plain clothes. Drawn top-down, facing north, in the person's 200 × 200 box. All shapes are original.
 */

import { OUT, both, dark, f, light, line, mix, path, shaggy, taper } from './kit'
import type { Colors, Pt } from './kit'

export const SOFT = ['leather', 'studded', 'hide', 'padded', 'coat', 'robe', 'clothes'] as const
export const isSoft = (armour: string): boolean => (SOFT as readonly string[]).includes(armour)

const STITCH = 'stroke-dasharray="1.6 1.3"'

/** Patterns a soft armour needs (add once to the defs). */
export function garbDefs(id: string, c: Colors): string {
  // quilting: a diamond lattice of sunk seams
  return (
    `<pattern id="${id}q" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
    `<path d="M0 0 H7 M0 0 V7" fill="none" stroke="${dark(c.armour, 0.4)}" stroke-width="0.8" opacity="0.75"/>` +
    `<path d="M0.9 0.9 H7 M0.9 0.9 V7" fill="none" stroke="${light(c.armour, 0.3)}" stroke-width="0.5" opacity="0.5"/></pattern>`
  )
}

/** Hide: the fur colour, a little mottled. */
const hideOf = (c: Colors): string => mix(c.fur, c.armour, 0.25)
const studs = (pts: Pt[], c: Colors, r = 1.15): string =>
  pts.map(([x, y]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="${light(c.metal, 0.25)}" stroke="${OUT}" stroke-width="0.4"/>`).join('')

/** Drawn behind the body (with the skirt): a coat's tails, a hide's ragged hem. */
export function garbBehind(armour: string, c: Colors, X: (dx: number) => number, phase: number): string {
  if (armour === 'coat') {
    // the skirts of a long coat flaring behind, split up the middle of the back
    const sw = 1.2 * Math.sin(phase * Math.PI * 2)
    const d =
      `M${f(X(-31))} 112 Q${f(X(-37) + sw)} 128 ${f(X(-33) + sw)} 142 Q${f(X(-18) + sw)} 146 ${f(X(-2) + sw)} 141 L100 128 ` +
      `L${f(X(2) + sw)} 141 Q${f(X(18) + sw)} 146 ${f(X(33) + sw)} 142 Q${f(X(37) + sw)} 128 ${f(X(31))} 112 Z`
    return (
      path(d, `url(#ppa)`, OUT, 1.2) +
      line(`M${f(X(-31) + sw)} 139.5 Q${f(X(-18) + sw)} 143 ${f(X(-4) + sw)} 138.5 M${f(X(4) + sw)} 138.5 Q${f(X(18) + sw)} 143 ${f(X(31) + sw)} 139.5`, c.trim, 1.2, 'opacity="0.85"') +
      line(`M${f(X(-20))} 126 Q${f(X(-22) + sw)} 134 ${f(X(-20) + sw)} 142 M${f(X(20))} 126 Q${f(X(22) + sw)} 134 ${f(X(20) + sw)} 142`, dark(c.armour, 0.35), 0.8, 'opacity="0.7"')
    )
  }
  if (armour === 'hide') return path(shaggy(100, 118, 34 * ((X(10) - 100) / 10), 16, 16, 0.1, 3), dark(hideOf(c), 0.15), dark(hideOf(c), 0.6), 1.2)
  return ''
}

/** Over the torso (the back seen from above). */
export function garbTorso(armour: string, c: Colors, X: (dx: number) => number, torso: string, id: string): string {
  const a = c.armour
  if (armour === 'leather' || armour === 'studded') {
    // moulded panels: two seams down the back, stitched, a stitched hem, a glossy sheen
    let s = line(`M${f(X(-13))} 91 Q${f(X(-15))} 110 ${f(X(-11))} 127 M${f(X(13))} 91 Q${f(X(15))} 110 ${f(X(11))} 127`, dark(a, 0.4), 1.1)
    s += line(`M${f(X(-11.5))} 92 Q${f(X(-13.5))} 110 ${f(X(-9.5))} 126 M${f(X(11.5))} 92 Q${f(X(13.5))} 110 ${f(X(9.5))} 126`, light(a, 0.35), 0.6, STITCH)
    s += line(`M${f(X(-29))} 116 Q100 129 ${f(X(29))} 116`, light(a, 0.35), 0.6, STITCH)
    s += `<ellipse cx="${f(X(-14))}" cy="100" rx="9" ry="5" fill="#ffffff" opacity="0.12" transform="rotate(-20 ${f(X(-14))} 100)"/>`
    if (armour === 'studded') {
      const pts: Pt[] = []
      for (const dx of [-24, -6, 6, 24]) for (let j = 0; j < 4; j++) pts.push([X(dx + (Math.abs(dx) > 10 ? 0 : 0)), 97 + j * 7.5])
      s += studs(pts, c)
    }
    return s
  }
  if (armour === 'hide') {
    // lashed hides: a patch with crude cross-stitches, ragged seams
    const h = hideOf(c)
    let s = path(`M${f(X(-10))} 106 Q${f(X(4))} 102 ${f(X(14))} 108 Q${f(X(16))} 118 ${f(X(6))} 124 Q${f(X(-8))} 124 ${f(X(-12))} 116 Z`, light(h, 0.12), OUT, 0.9)
    let x = ''
    for (let i = 0; i < 5; i++) {
      const xx = X(-10 + i * 5.5)
      x += `M${f(xx - 1.4)} ${f(104.5 - 1.4)} L${f(xx + 1.4)} ${f(104.5 + 1.4)} M${f(xx + 1.4)} ${f(104.5 - 1.4)} L${f(xx - 1.4)} ${f(104.5 + 1.4)} `
    }
    s += line(x, '#d8c8a0', 0.6)
    let fur = ''
    for (let i = 0; i < 16; i++) {
      const xx = X(-28 + (i % 8) * 8 + (i > 7 ? 4 : 0))
      const yy = 112 + (i > 7 ? 10 : 0) + (i % 3)
      fur += `M${f(xx)} ${f(yy)} q1.5 3 0.5 5 `
    }
    s += line(fur, dark(h, 0.35), 0.7, 'opacity="0.7"')
    return s
  }
  if (armour === 'padded') {
    return path(torso, `url(#${id}q)`, 'none', 0) + line(`M${f(X(-30))} 114 Q100 126 ${f(X(30))} 114`, dark(a, 0.35), 1.6, 'opacity="0.7"')
  }
  if (armour === 'coat') {
    // a centre seam, side seams, a row of buttons on the half-belt
    return (
      line(`M100 104 L100 128 M${f(X(-20))} 94 Q${f(X(-22))} 112 ${f(X(-18))} 126 M${f(X(20))} 94 Q${f(X(22))} 112 ${f(X(18))} 126`, dark(a, 0.35), 0.9, 'opacity="0.8"') +
      path(`M${f(X(-16))} 117 H${f(X(16))} V121 H${f(X(-16))} Z`, dark(a, 0.15), OUT, 0.7) +
      `<circle cx="${f(X(-12))}" cy="119" r="1.3" fill="${c.trim}" stroke="${OUT}" stroke-width="0.4"/><circle cx="${f(X(12))}" cy="119" r="1.3" fill="${c.trim}" stroke="${OUT}" stroke-width="0.4"/>`
    )
  }
  if (armour === 'robe') {
    // a hood lying down on the back, a cord belt
    return (
      line(`M${f(X(-31))} 116 Q100 127 ${f(X(31))} 116`, c.trim, 1.8, 'opacity="0.9"') +
      path(`M86 101 Q100 96 114 101 Q117 112 108 124 Q100 128 92 124 Q83 112 86 101 Z`, dark(a, 0.12), OUT, 1) +
      path(`M90 104 Q100 100 110 104 Q111 112 104 118 Q100 120 96 118 Q89 112 90 104 Z`, dark(a, 0.45), 'none', 0) +
      line(`M88 103 Q100 98 112 103`, c.trim, 1.2, 'opacity="0.85"')
    )
  }
  if (armour === 'clothes')
    // a tunic: a yoke seam and a laced back neck
    return line(`M${f(X(-26))} 98 Q100 104 ${f(X(26))} 98`, dark(a, 0.3), 0.9, 'opacity="0.8"') + line('M98 103 L102 105 M102 103 L98 105 M98 106 L102 108 M102 106 L98 108', dark(a, 0.5), 0.6)
  return ''
}

/** The shoulders of a soft armour (left side; drawn on both). pd: the default shoulder outline. */
export function garbShoulders(armour: string, c: Colors, X: (dx: number) => number, k: number, pd: string): string {
  const a = c.armour
  if (armour === 'leather' || armour === 'studded') {
    // moulded spaulders: two overlapping cops, stitched, buckled on
    let s = path(pd, `url(#ppa)`, OUT, 1.3)
    for (let i = 0; i < 2; i++) {
      const dx = i * 5 * k
      s += path(`M${f(X(-46) + dx)} ${108 - i * 2} Q${f(X(-50) + dx)} ${86 + i * 2} ${f(X(-28) + dx * 0.4)} ${82 + i * 3} Q${f(X(-24) + dx * 0.3)} ${85 + i * 3} ${f(X(-27) + dx * 0.3)} ${89 + i * 3} Q${f(X(-43) + dx)} ${92 + i * 2} ${f(X(-41) + dx)} ${110 - i * 2} Z`, i ? light(a, 0.08) : dark(a, 0.1), OUT, 0.9)
      s += line(`M${f(X(-44) + dx)} ${105 - i * 2} Q${f(X(-47) + dx)} ${88 + i * 2} ${f(X(-29) + dx * 0.4)} ${85 + i * 3}`, light(a, 0.4), 0.55, STITCH)
    }
    s += line(`M${f(X(-30))} 88 L${f(X(-22))} 96`, dark(c.grip, 0.2), 2.2) + path(`M${f(X(-27.5))} 90 h3.2 v3.2 h-3.2 Z`, 'none', c.metal, 0.8)
    if (armour === 'studded') s += studs([[X(-44), 98], [X(-41), 90], [X(-36), 86], [X(-40), 104], [X(-36), 96]], c)
    return s
  }
  if (armour === 'hide') {
    // (the fur mantle is drawn whole by garbMantle)
    return ''
  }
  if (armour === 'hide-old') {
    const h = hideOf(c)
    let s = path(`M${f(X(-50))} 110 Q${f(X(-54))} 88 ${f(X(-30))} 80 Q${f(X(-14))} 84 ${f(X(-12))} 100 L${f(X(-14))} 116 Q${f(X(-34))} 124 ${f(X(-50))} 110 Z`, h, OUT, 1.2)
    let tufts = ''
    for (let i = 0; i < 9; i++) {
      const t = i / 8
      const x = X(-50 + 20 * t + Math.sin(t * 3) * 4)
      const y = 110 - 26 * Math.sin(t * Math.PI * 0.6) + (i % 2) * 2
      tufts += path(`M${f(x)} ${f(y)} l-4 1.5 l3 1.5 Z`, dark(h, 0.12), OUT, 0.5)
    }
    s += tufts
    s += line(`M${f(X(-44))} 102 q2 -4 4 -6 M${f(X(-38))} 92 q2 -3 5 -4 M${f(X(-32))} 108 q2 -4 4 -5 M${f(X(-26))} 96 q2 -3 4 -4`, light(h, 0.3), 0.7, 'opacity="0.8"')
    s += line(`M${f(X(-48))} 106 q2 -4 4 -6 M${f(X(-40))} 112 q2 -4 4 -5 M${f(X(-30))} 86 q3 -2 6 -2`, dark(h, 0.4), 0.7, 'opacity="0.8"')
    return s
  }
  if (armour === 'padded') {
    // puffed, rolled shoulders with quilting
    let s = path(pd, `url(#ppa)`, OUT, 1.3) + path(pd, `url(#ppq)`, 'none', 0)
    s += line(`M${f(X(-45))} 104 Q${f(X(-48))} 90 ${f(X(-30))} 84 M${f(X(-40))} 108 Q${f(X(-42))} 94 ${f(X(-26))} 88`, dark(a, 0.35), 1.1, 'opacity="0.75"')
    return s
  }
  if (armour === 'coat')
    return path(pd, dark(a, 0.06), OUT, 1.2) + line(`M${f(X(-44))} 106 Q${f(X(-44))} 90 ${f(X(-28))} 86`, c.trim, 1.4, 'opacity="0.8"') + line(`M${f(X(-30))} 84 L${f(X(-20))} 110`, dark(a, 0.35), 0.8, 'opacity="0.8"')
  if (armour === 'robe')
    // soft, wide shoulders with a fold
    return path(pd, `url(#ppa)`, OUT, 1.1) + line(`M${f(X(-42))} 110 Q${f(X(-40))} 96 ${f(X(-30))} 88`, dark(a, 0.3), 1, 'opacity="0.7"')
  return path(pd, dark(a, 0.06), OUT, 1.2) + line(`M${f(X(-30))} 84 Q${f(X(-24))} 96 ${f(X(-22))} 110`, dark(a, 0.3), 0.8, 'opacity="0.7"')
}

/** Hide: a shaggy fur mantle across both shoulders and the upper back, tufted, with a lighter fringe. */
export function garbMantle(c: Colors, k: number, phase: number): string {
  const h = hideOf(c)
  let s = path(shaggy(100, 101, 43 * k, 19, 22, 0.07, 4), h, dark(h, 0.6), 1.4)
  s += path(shaggy(100, 100, 34 * k, 14, 14, 0.1, 9), light(h, 0.1), 'none', 0, 'opacity="0.7"')
  // fur: soft strokes all round the edge, combed outward, and a few inside
  let dk = ''
  let lt = ''
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2
    const r = i % 2 ? 0.96 : 0.86
    const x = 100 + Math.cos(a) * 43 * k * r
    const y = 101 + Math.sin(a) * 19 * r
    const seg = `M${f(x)} ${f(y)} q${f(Math.cos(a) * 2.5 - Math.sin(a) * 1.2)} ${f(Math.sin(a) * 1.5 + Math.cos(a) * 0.8)} ${f(Math.cos(a) * 4.5)} ${f(Math.sin(a) * 2.6)} `
    if (i % 3 === 0) lt += seg
    else dk += seg
  }
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4
    const r = 0.4 + 0.3 * ((i * 5) % 7) / 7
    const x = 100 + Math.cos(a) * 40 * k * r
    const y = 101 + Math.sin(a) * 17 * r
    dk += `M${f(x)} ${f(y)} q${f(Math.cos(a) * 2)} ${f(Math.sin(a) * 1.4 + 1)} ${f(Math.cos(a) * 3.6)} ${f(Math.sin(a) * 2.4)} `
  }
  s += line(dk, dark(h, 0.4), 0.8, 'opacity="0.85"') + line(lt, light(h, 0.35), 0.7, 'opacity="0.8"')
  s += both(line(`M${f(100 - 30 * k)} 92 l6 4 M${f(100 - 30 * k)} 96 l6 4`, '#d8c8a0', 0.8))
  void phase
  return s
}

/** Over each arm: bracers, fur wraps, quilting, bell sleeves, cuffs. e: elbow, h: hand, w: arm width. */
export function garbArm(armour: string, c: Colors, e: Pt, h: Pt, w: number): string {
  const at = (t: number): Pt => [e[0] + (h[0] - e[0]) * t, e[1] + (h[1] - e[1]) * t]
  const seg = (t0: number, t1: number, w0: number, w1: number): string => taper([at(t0), at(t0 + (t1 - t0) / 3), at(t0 + ((t1 - t0) * 2) / 3), at(t1)], w0, w1)
  if (armour === 'leather' || armour === 'studded') {
    let s = path(seg(0.38, 0.84, w * 0.86, w * 0.8), dark(c.grip, 0.05), OUT, 0.8)
    const [a, b] = [at(0.5), at(0.72)]
    s += line(`M${f(a[0] - w * 0.3)} ${f(a[1])} L${f(a[0] + w * 0.3)} ${f(a[1])} M${f(b[0] - w * 0.3)} ${f(b[1])} L${f(b[0] + w * 0.3)} ${f(b[1])}`, light(c.grip, 0.35), 0.6, STITCH)
    if (armour === 'studded') s += studs([at(0.45), at(0.6), at(0.75)], c, 1)
    return s
  }
  if (armour === 'hide') {
    // fur wrapped round the forearm, lashed with thongs
    let s = path(seg(0.4, 0.86, w * 0.95, w * 0.88), dark(hideOf(c), 0.1), dark(hideOf(c), 0.6), 1)
    let x = ''
    for (const t of [0.5, 0.64, 0.78]) {
      const p = at(t)
      x += `M${f(p[0] - w * 0.35)} ${f(p[1] - 1.5)} L${f(p[0] + w * 0.35)} ${f(p[1] + 1.5)} `
    }
    s += line(x, '#d8c8a0', 0.8)
    return s
  }
  if (armour === 'padded') {
    let s = ''
    for (const t of [0.3, 0.5, 0.7]) {
      const p = at(t)
      s += line(`M${f(p[0] - w * 0.38)} ${f(p[1] + 0.8)} Q${f(p[0])} ${f(p[1] - 1.2)} ${f(p[0] + w * 0.38)} ${f(p[1] + 0.8)}`, dark(c.armour, 0.4), 0.9, 'opacity="0.8"')
    }
    return s
  }
  if (armour === 'robe') return path(seg(0.45, 0.92, w * 0.9, w * 1.45), `url(#ppa)`, OUT, 1) + line(`M${f(at(0.9)[0] - w * 0.68)} ${f(at(0.9)[1])} L${f(at(0.9)[0] + w * 0.68)} ${f(at(0.9)[1])}`, c.trim, 1.3)
  if (armour === 'coat') return path(seg(0.72, 0.9, w * 0.95, w * 0.95), c.trim, OUT, 0.7)
  return ''
}

/** Round the neck, under the head: a coat's standing collar, a robe's embroidered yoke, a gambeson's roll. */
export function garbCollar(armour: string, c: Colors): string {
  if (armour === 'coat') return `<ellipse cx="100" cy="100" rx="18" ry="16" fill="${dark(c.armour, 0.2)}" stroke="${OUT}" stroke-width="1"/>` + `<ellipse cx="100" cy="100" rx="18" ry="16" fill="none" stroke="${c.trim}" stroke-width="1" opacity="0.8"/>`
  if (armour === 'padded') return `<ellipse cx="100" cy="100" rx="17.5" ry="15.5" fill="${light(c.armour, 0.08)}" stroke="${OUT}" stroke-width="1"/>` + `<ellipse cx="100" cy="100" rx="15" ry="13" fill="none" stroke="${dark(c.armour, 0.35)}" stroke-width="0.8"/>`
  if (armour === 'robe') return path(`M80 98 Q100 88 120 98 Q118 106 100 104 Q82 106 80 98 Z`, c.trim, OUT, 0.8) + line(`M84 98 Q100 92 116 98`, dark(c.trim, 0.35), 0.6, STITCH)
  if (armour === 'leather' || armour === 'studded') return `<ellipse cx="100" cy="100" rx="16.5" ry="14.5" fill="${dark(c.armour, 0.25)}" stroke="${OUT}" stroke-width="0.9"/>`
  return ''
}

void both
