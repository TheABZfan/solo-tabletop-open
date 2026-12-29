/**
 * More body armour for people sprites, from 2e's lists and its cousins: a breastplate over an
 * arming doublet, half plate (plate back and shoulders, mail sleeves and skirt), splint (riveted steel
 * strips on leather), a chain shirt (short sleeves, tunic showing below), lamellar (laced rows of small
 * plates), O-yoroi (lacquered lamellar, broad shoulder boards, a skirt of hanging panels, a bow knot
 * at the back), lattice (crossed steel bands on leather), leaf (overlapping leaf plates, elven) and
 * coral (grown, knobbly coral plates, for sea folk). Every system can use them. Drawn top-down, facing
 * north, in the person's 200 × 200 box, like garb.ts and plate.ts. All shapes are original.
 */

import { OUT, both, dark, f, light, line, path, shaggy, taper } from './kit'
import type { Colors, Pt } from './kit'
import { plateShoulder, plateTorso } from './plate'

export const ARMOURY = ['breastplate', 'half-plate', 'splint', 'chain-shirt', 'lamellar', 'o-yoroi', 'lattice', 'leaf', 'coral'] as const
export const isArmoury = (armour: string): boolean => (ARMOURY as readonly string[]).includes(armour)

const rivet = (x: number, y: number, fill: string, r = 0.8): string => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="${fill}" stroke="${OUT}" stroke-width="0.3"/>`

/** Patterns these armours need (add once to the defs). */
export function armouryDefs(id: string, c: Colors): string {
  const a = c.armour
  const plate = (x: number, y: number): string =>
    `<rect x="${x + 0.25}" y="${y}" width="2.7" height="6.2" rx="0.7" fill="${light(a, 0.1)}" stroke="${dark(a, 0.5)}" stroke-width="0.45"/>` +
    `<path d="M${x + 0.8} ${y + 0.8} V${y + 5}" stroke="${light(a, 0.45)}" stroke-width="0.4" opacity="0.8"/>`
  let lam = ''
  for (let i = 0; i < 2; i++) lam += plate(i * 3.2, 0) + plate(i * 3.2 + 1.6, 7) + plate(i * 3.2 - 1.6, 7)
  let leaves = ''
  for (const [x, y] of [[4, 0], [0, 6], [8, 6], [4, 12]] as Pt[])
    leaves += `<path d="M${x} ${y - 1} Q${x + 4.6} ${y + 3.4} ${x} ${y + 9} Q${x - 4.6} ${y + 3.4} ${x} ${y - 1} Z" fill="${light(a, 0.08)}" stroke="${dark(a, 0.5)}" stroke-width="0.5"/><path d="M${x} ${y} V${y + 7.6}" stroke="${dark(a, 0.3)}" stroke-width="0.4"/><path d="M${x - 1.4} ${y + 1.6} Q${x - 2.6} ${y + 3.4} ${x - 2.2} ${y + 5}" stroke="${light(a, 0.45)}" stroke-width="0.4" fill="none"/>`
  return (
    // lamellar: offset rows of small upright plates, laced across in the trim colour
    `<pattern id="${id}lm" width="6.4" height="14" patternUnits="userSpaceOnUse">${lam}` +
    `<path d="M0 5.4 H6.4 M0 12.4 H6.4" stroke="${c.trim}" stroke-width="0.9" stroke-dasharray="1.4 1.8"/></pattern>` +
    // lattice: crossed steel bands with a stud at every crossing
    `<pattern id="${id}lt" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
    `<path d="M0 0 H8 M0 0 V8" stroke="${OUT}" stroke-width="2.4"/><path d="M0 0 H8 M0 0 V8" stroke="${c.metal}" stroke-width="1.5"/><path d="M0 -0.4 H8 M-0.4 0 V8" stroke="${light(c.metal, 0.5)}" stroke-width="0.4"/>` +
    `<circle cx="0" cy="0" r="1.3" fill="${light(c.metal, 0.3)}" stroke="${OUT}" stroke-width="0.4"/><circle cx="8" cy="0" r="1.3" fill="${light(c.metal, 0.3)}" stroke="${OUT}" stroke-width="0.4"/><circle cx="0" cy="8" r="1.3" fill="${light(c.metal, 0.3)}" stroke="${OUT}" stroke-width="0.4"/><circle cx="8" cy="8" r="1.3" fill="${light(c.metal, 0.3)}" stroke="${OUT}" stroke-width="0.4"/></pattern>` +
    // leaf: overlapping leaf plates pointing down, each with a midrib
    `<pattern id="${id}lf" width="8" height="12" patternUnits="userSpaceOnUse">${leaves}</pattern>` +
    // coral: polyps and little branches, lighter than the body
    `<pattern id="${id}cr" width="11" height="10" patternUnits="userSpaceOnUse">` +
    `<circle cx="2.5" cy="2.5" r="1.6" fill="${light(a, 0.3)}" stroke="${dark(a, 0.4)}" stroke-width="0.4"/><circle cx="7.6" cy="6.4" r="2" fill="${light(a, 0.22)}" stroke="${dark(a, 0.4)}" stroke-width="0.4"/><circle cx="3.6" cy="8" r="1" fill="${light(a, 0.35)}"/><circle cx="9" cy="1.6" r="0.9" fill="${light(a, 0.35)}"/>` +
    `<circle cx="2.5" cy="2.5" r="0.5" fill="${dark(a, 0.45)}"/><circle cx="7.6" cy="6.4" r="0.6" fill="${dark(a, 0.45)}"/>` +
    `<path d="M5 4.6 l1.2 -1.6 M5 4.6 l-0.6 1.6 M10 9 l-1.4 -0.6" stroke="${light(a, 0.4)}" stroke-width="0.5"/></pattern>`
  )
}

/** A clip path from a shape, and a group clipped to it. */
const clipped = (cid: string, d: string, inner: string): string => `<clipPath id="${cid}"><path d="${d}"/></clipPath><g clip-path="url(#${cid})">${inner}</g>`

/** Drawn behind the body: half plate's mail skirt, O-yoroi's hanging panels, a chain shirt's tunic. */
export function armouryBehind(armour: string, c: Colors, X: (dx: number) => number, phase: number, id: string): string {
  const sw = 1.2 * Math.sin(phase * Math.PI * 2)
  if (armour === 'half-plate') {
    let hem = ''
    for (let i = 0; i <= 8; i++) hem += ` L${f(X(30 - i * 7.5) + sw * 0.5)} ${f(136 + Math.sin((i / 8) * Math.PI) * 3 + (i % 2 ? 1.2 : 0))}`
    const d = `M${f(X(30))} 116${hem} L${f(X(-30))} 116 Z`
    return path(d, dark(c.metal, 0.1), OUT, 1) + path(d, `url(#${id}ml)`, 'none', 0) + line(`M${f(X(-29))} 134.6 Q100 140 ${f(X(29))} 134.6`, c.trim, 1.1, 'stroke-dasharray="1.2 0.9" opacity="0.9"')
  }
  if (armour === 'o-yoroi') {
    // four laced panels hanging from the waist, splayed a little at the back and sides
    let s = ''
    for (let i = 0; i < 4; i++) {
      const x0 = -32 + i * 16
      const spread = (i - 1.5) * 2.4
      const d = `M${f(X(x0 + 2))} 102 L${f(X(x0 + 14))} 102 L${f(X(x0 + 16 + spread * 1.6) + sw)} 142 L${f(X(x0 + spread * 1.6) + sw)} 142 Z`
      s += path(d, `url(#${id}a)`, OUT, 1) + path(d, `url(#${id}lm)`, 'none', 0)
      s += line(`M${f(X(x0 + spread * 1.6) + sw + 1)} 140.4 L${f(X(x0 + 16 + spread * 1.6) + sw - 1)} 140.4`, c.trim, 1.6)
    }
    return s
  }
  if (armour === 'chain-shirt') {
    // the tunic's skirt showing below the short mail shirt
    const cloth = dark(c.cloak, 0.05)
    return path(`M${f(X(-31))} 112 L${f(X(31))} 112 Q${f(X(33) + sw)} 128 ${f(X(20) + sw)} 134.5 Q100 143 ${f(X(-20) + sw)} 134.5 Q${f(X(-33) + sw)} 128 ${f(X(-31))} 112 Z`, cloth, OUT, 1) + line(`M${f(X(-14))} 124 L${f(X(-15) + sw)} 136 M${f(X(14))} 124 L${f(X(15) + sw)} 136`, dark(cloth, 0.35), 0.9, 'opacity="0.7"')
  }
  return ''
}

/** Over the torso (back), clipped to it. */
export function armouryTorso(armour: string, c: Colors, X: (dx: number) => number, torso: string, id: string): string {
  const cid = `${id}xt`
  if (armour === 'breastplate') {
    // a light harness: a mail shirt, with one steel plate over the back (and breast), held by straps, a belt
    const bp = `M${f(X(-23))} 93 Q100 90 ${f(X(23))} 93 Q${f(X(26))} 105 ${f(X(22.5))} 116 Q100 121 ${f(X(-22.5))} 116 Q${f(X(-26))} 105 ${f(X(-23))} 93 Z`
    let s = clipped(cid, torso, `<rect x="40" y="80" width="120" height="60" fill="url(#${id}ml)"/>`)
    s += line(`M${f(X(-30))} 120 Q100 133 ${f(X(30))} 120`, c.trim, 1.2, 'stroke-dasharray="1.2 0.9" opacity="0.9"')
    s += path(bp, `url(#${id}m)`, OUT, 1.2)
    s += line('M100.8 94 L100.8 117', dark(c.metal, 0.35), 1, 'opacity="0.8"') + line('M99.5 94 L99.5 117', light(c.metal, 0.5), 0.9, 'opacity="0.8"')
    s += line(`M${f(X(-21))} 94.4 Q100 91.4 ${f(X(21))} 94.4`, light(c.metal, 0.4), 1.4)
    s += line(`M${f(X(-24.4))} 104 Q${f(X(-25))} 110 ${f(X(-22))} 114`, '#ffffff', 0.8, 'opacity="0.25"')
    s += both(line(`M${f(X(-15))} 93 L${f(X(-16.4))} 88`, dark(c.grip, 0.1), 2.2) + rivet(X(-15.4), 94.4, c.trim, 0.9) + line(`M${f(X(-22.6))} 110 L${f(X(-30))} 111`, dark(c.grip, 0.1), 1.8))
    s += path(`M${f(X(-31))} 115.6 Q100 124.6 ${f(X(31))} 115.6 L${f(X(31))} 118.8 Q100 127.8 ${f(X(-31))} 118.8 Z`, dark(c.grip, 0.1), OUT, 0.8)
    return s
  }
  if (armour === 'half-plate') return plateTorso(c, X, id)
  if (armour === 'splint') {
    // two tiers of upright steel strips riveted onto leather
    let strips = ''
    for (const [y0, y1] of [[90, 108], [109.5, 130]] as Pt[])
      for (let i = -5; i <= 5; i++) {
        const x = X(i * 6.4)
        strips += path(`M${f(x - 2.4)} ${y0} H${f(x + 2.4)} V${y1} H${f(x - 2.4)} Z`, `url(#${id}m)`, OUT, 0.7)
        strips += line(`M${f(x - 1.4)} ${y0 + 1} V${y1 - 1}`, light(c.metal, 0.45), 0.5, 'opacity="0.8"')
        strips += rivet(x, y0 + 2, c.trim) + rivet(x, y1 - 2, c.trim)
      }
    return clipped(cid, torso, strips) + line(`M${f(X(-33))} 108.8 Q100 112 ${f(X(33))} 108.8`, dark(c.armour, 0.3), 1.6)
  }
  if (armour === 'chain-shirt') {
    const inner = `<rect x="40" y="80" width="120" height="${f(38.4)}" fill="url(#${id}ml)"/>` + `<rect x="40" y="118.4" width="120" height="20" fill="${dark(c.cloak, 0.05)}"/>`
    return clipped(cid, torso, inner) + line(`M${f(X(-32))} 118.4 Q100 121 ${f(X(32))} 118.4`, c.trim, 1.2, 'stroke-dasharray="1.2 0.9" opacity="0.9"') + path(`M${f(X(-32))} 112 Q100 117 ${f(X(32))} 112 L${f(X(32))} 115 Q100 120 ${f(X(-32))} 115 Z`, dark(c.grip, 0.1), OUT, 0.7)
  }
  if (armour === 'lamellar' || armour === 'o-yoroi') {
    let s = clipped(cid, torso, `<rect x="40" y="80" width="120" height="60" fill="url(#${id}lm)"/>`)
    if (armour === 'o-yoroi') {
      // broad bands of coloured lacing (odoshi) and the bow knot (agemaki) at the back
      let bands = ''
      for (let y = 94; y < 128; y += 7) bands += `M40 ${y} H160 `
      s += clipped(`${cid}b`, torso, line(bands, c.trim, 1.8, 'opacity="0.85"'))
      s += path(`M${f(X(-33))} 108 Q100 112 ${f(X(33))} 108 L${f(X(33))} 111 Q100 115 ${f(X(-33))} 111 Z`, dark(c.armour, 0.3), OUT, 0.7)
      s += path('M100 116 Q92 110 90.6 116 Q92 121 100 117.4 Z M100 116 Q108 110 109.4 116 Q108 121 100 117.4 Z', c.trim, OUT, 0.7)
      s += path('M99 117 L95.6 128 L98 128.6 L100 119 L102 128.6 L104.4 128 L101 117 Z', c.trim, OUT, 0.6) + `<circle cx="100" cy="116.6" r="1.8" fill="${dark(c.trim, 0.2)}" stroke="${OUT}" stroke-width="0.5"/>`
    } else s += path(`M${f(X(-32))} 112 Q100 117 ${f(X(32))} 112 L${f(X(32))} 115.6 Q100 120.6 ${f(X(-32))} 115.6 Z`, dark(c.grip, 0.1), OUT, 0.8)
    return s
  }
  if (armour === 'lattice')
    return clipped(cid, torso, `<rect x="40" y="80" width="120" height="60" fill="url(#${id}lt)"/>`) + line(`M${f(X(-28))} 121.4 Q100 131 ${f(X(28))} 121.4`, c.trim, 1.6, 'opacity="0.85"')
  if (armour === 'leaf')
    return clipped(cid, torso, `<rect x="40" y="80" width="120" height="60" fill="url(#${id}lf)"/>`) + line('M100 92 L100 126', dark(c.armour, 0.3), 1.2, 'opacity="0.6"') + line(`M${f(X(-30))} 120 Q100 131 ${f(X(30))} 120`, c.trim, 1.4, 'opacity="0.9"')
  if (armour === 'coral') {
    let s = clipped(cid, torso, `<rect x="40" y="80" width="120" height="60" fill="url(#${id}cr)"/>`)
    // a few grown ridges along the back
    s += line(`M${f(X(-14))} 94 Q${f(X(-18))} 108 ${f(X(-12))} 124 M${f(X(14))} 94 Q${f(X(18))} 108 ${f(X(12))} 124`, light(c.armour, 0.2), 2.4, 'opacity="0.8"')
    s += line(`M${f(X(-14))} 94 Q${f(X(-18))} 108 ${f(X(-12))} 124 M${f(X(14))} 94 Q${f(X(18))} 108 ${f(X(12))} 124`, OUT, 0.5, 'opacity="0.5"')
    return s
  }
  return ''
}

/** The left shoulder (the caller mirrors it). pd: the plain shoulder shape. */
export function armouryShoulder(armour: string, c: Colors, X: (dx: number) => number, k: number, pd: string, id: string): string {
  const a = c.armour
  if (armour === 'half-plate') return plateShoulder(c, X, k, pd, id, false)
  if (armour === 'splint') {
    let s = path(pd, `url(#${id}a)`, OUT, 1.3)
    for (let i = 0; i < 4; i++) {
      const y = 88 + i * 6
      s += path(`M${f(X(-47) + i * 0.6)} ${y + 2} Q${f(X(-38))} ${y - 4} ${f(X(-24))} ${y - 1} L${f(X(-24))} ${y + 3} Q${f(X(-38))} ${y} ${f(X(-47) + i * 0.6)} ${y + 6} Z`, `url(#${id}m)`, OUT, 0.7)
      s += rivet(X(-40), y + 0.6, c.trim) + rivet(X(-28), y + 1, c.trim)
    }
    return s
  }
  if (armour === 'lamellar') return path(pd, `url(#${id}a)`, OUT, 1.3) + path(pd, `url(#${id}lm)`, 'none', 0) + line(`M${f(X(-45))} 104 Q${f(X(-47))} 89 ${f(X(-29))} 84.6`, c.trim, 1.6)
  if (armour === 'o-yoroi') {
    // a broad, flat shoulder board (sode) standing out from the shoulder, laced in rows
    const d = `M${f(X(-53))} 88 L${f(X(-33))} 80 L${f(X(-24))} 112 L${f(X(-45))} 120 Z`
    let s = path(pd, dark(a, 0.1), OUT, 1.1) + path(d, `url(#${id}a)`, OUT, 1.3) + path(d, `url(#${id}lm)`, 'none', 0)
    let lace = ''
    for (let i = 1; i < 6; i++) {
      const t = i / 6
      lace += `M${f(X(-53) + (X(-45) - X(-53)) * t)} ${f(88 + 32 * t)} L${f(X(-33) + (X(-24) - X(-33)) * t)} ${f(80 + 32 * t)} `
    }
    s += line(lace, c.trim, 1.5, 'opacity="0.9"') + path(d, 'none', light(c.trim, 0.15), 1.2)
    return s
  }
  if (armour === 'lattice') return path(pd, `url(#${id}a)`, OUT, 1.3) + path(pd, `url(#${id}lt)`, 'none', 0) + line(`M${f(X(-45))} 104 Q${f(X(-47))} 89 ${f(X(-29))} 84.6`, c.trim, 1.4)
  if (armour === 'leaf') {
    // one big leaf over each shoulder, pointing out and down, with a midrib and veins
    const tip: Pt = [X(-54), 116]
    const d = `M${f(X(-24))} 84 Q${f(X(-50))} 80 ${f(tip[0])} ${f(tip[1])} Q${f(X(-30))} 118 ${f(X(-24))} 84 Z`
    let s = path(pd, dark(a, 0.1), OUT, 1.1) + path(d, `url(#${id}a)`, OUT, 1.3)
    s += line(`M${f(X(-25))} 86 Q${f(X(-40))} 96 ${f(tip[0] + 1.5)} ${f(tip[1] - 1.5)}`, dark(a, 0.35), 1)
    let veins = ''
    for (let i = 1; i < 5; i++) {
      const t = i / 5
      const mx = X(-25) + (X(-52.5) - X(-25)) * t
      const my = 86 + 28.5 * t
      veins += `M${f(mx)} ${f(my)} l${f(-3 * k)} -5.4 M${f(mx)} ${f(my)} l${f(4 * k)} 2.6 `
    }
    s += line(veins, dark(a, 0.3), 0.6, 'opacity="0.8"') + path(d, 'none', c.trim, 0.9, 'opacity="0.8"')
    return s
  }
  if (armour === 'coral') {
    // a lumpy grown pauldron with branching coral standing off it
    const cx = X(-34)
    let s = path(shaggy(cx, 98, 15 * k, 14, 11, 0.18, 3), light(a, 0.05), OUT, 1.2) + path(shaggy(cx, 98, 15 * k, 14, 11, 0.18, 3), `url(#${id}cr)`, 'none', 0)
    const branch = (x: number, y: number, ang: number, len: number): string => {
      const r = (ang * Math.PI) / 180
      const ex = x + Math.cos(r) * len
      const ey = y + Math.sin(r) * len
      const fx = x + Math.cos(r) * len * 0.55
      const fy = y + Math.sin(r) * len * 0.55
      const d = `M${f(x)} ${f(y)} L${f(ex)} ${f(ey)} M${f(fx)} ${f(fy)} L${f(fx + Math.cos(r - 0.7) * len * 0.45)} ${f(fy + Math.sin(r - 0.7) * len * 0.45)}`
      return line(d, OUT, 3.4) + line(d, light(a, 0.25), 2)
    }
    s += branch(X(-43), 92, 215, 7) + branch(X(-45), 103, 185, 6) + branch(X(-35), 85, 245, 6)
    return s
  }
  return path(pd, dark(a, 0.06), OUT, 1.2)
}

/** Over each arm: sleeves, bracers. sh/e/h: shoulder, elbow, hand; w: the arm's width. */
export function armouryArm(armour: string, c: Colors, id: string, sh: Pt, e: Pt, h: Pt, w: number): string {
  const m1: Pt = [(sh[0] + e[0]) / 2, (sh[1] + e[1]) / 2 - 2]
  const m2: Pt = [(e[0] + h[0]) / 2, (e[1] + h[1]) / 2]
  const upperD = taper([sh, m1, m1, e], w, w * 0.86)
  const foreD = taper([e, m2, m2, [e[0] + (h[0] - e[0]) * 0.86, e[1] + (h[1] - e[1]) * 0.86]], w * 0.86, w * 0.74)
  if (armour === 'half-plate')
    // mail sleeves under the plate shoulders, a round couter at the elbow
    return path(foreD, dark(c.metal, 0.1), 'none', 0) + path(foreD, `url(#${id}ml)`, 'none', 0) + `<circle cx="${f(e[0])}" cy="${f(e[1])}" r="${f(w * 0.48)}" fill="url(#${id}m)" stroke="${OUT}" stroke-width="0.8"/>`
  if (armour === 'chain-shirt') return path(upperD, `url(#${id}ml)`, 'none', 0) + path(foreD, dark(c.cloak, 0.05), OUT, 0.8)
  if (armour === 'breastplate') return path(upperD, `url(#${id}ml)`, 'none', 0) + path(foreD, dark(c.grip, 0.05), OUT, 0.8)
  if (armour === 'splint') {
    // splinted vambraces: three steel strips down the forearm
    const ang = Math.atan2(h[1] - e[1], h[0] - e[0])
    const nx = -Math.sin(ang) * w * 0.26
    const ny = Math.cos(ang) * w * 0.26
    const a0: Pt = [e[0] + (h[0] - e[0]) * 0.12, e[1] + (h[1] - e[1]) * 0.12]
    const a1: Pt = [e[0] + (h[0] - e[0]) * 0.58, e[1] + (h[1] - e[1]) * 0.58]
    let d = ''
    for (const s of [-1, 0, 1]) d += `M${f(a0[0] + nx * s)} ${f(a0[1] + ny * s)} L${f(a1[0] + nx * s)} ${f(a1[1] + ny * s)} `
    return line(d, OUT, 2.8) + line(d, light(c.metal, 0.1), 1.8)
  }
  const pat = armour === 'lamellar' || armour === 'o-yoroi' ? 'lm' : armour === 'lattice' ? 'lt' : armour === 'leaf' ? 'lf' : armour === 'coral' ? 'cr' : ''
  return pat ? path(foreD, `url(#${id}${pat})`, 'none', 0) : ''
}
