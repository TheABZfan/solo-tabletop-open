/**
 * Everyday clothes for every season, so common folk don't all look alike: shirtsleeves and a
 * sundress for summer, a waistcoat over a shirt or a farmer's smock for spring and autumn, a long
 * fur-trimmed winter coat; shawls, scarves, short capes, blankets and fur wraps over the shoulders;
 * and the hats that go with them (fur hat, knitted cap, flat cap, wide sun hat, bonnet, linen cap,
 * fur-edged hood, chaperon). Every piece takes its own colour slot, so any colour works. Drawn
 * top-down, facing north, in the person's 200 × 200 box. All shapes are original.
 */

import { OUT, both, dark, f, light, line, mix, path, shaggy, taper, wave } from './kit'
import type { Colors, Pt } from './kit'

/** New body garments (values of the person's armour option). */
export const WEAR = ['shirt', 'vest', 'smock', 'winter-coat', 'sundress'] as const
export const isWear = (armour: string): boolean => (WEAR as readonly string[]).includes(armour)
/** Over the shoulders (the wrap option). */
export const WRAPS = ['none', 'scarf', 'shawl', 'mantle', 'blanket', 'fur-wrap'] as const
/** New hats (values of the helm option). */
export const WEAR_HATS = ['fur-hat', 'wool-cap', 'flat-cap', 'sun-hat', 'bonnet', 'linen-cap', 'fur-hood', 'chaperon'] as const
/** Headwear that hides the hair (no hair hangs down behind). */
export const HIDES_HAIR = ['hood', 'fur-hood', 'chaperon', 'bonnet', 'linen-cap', 'fur-hat', 'wool-cap', 'turban', 'beast-pelt']
/** Headwear that hides the face (seen from above, the front edge is cloth). */
export const HIDES_FACE = ['hood', 'fur-hood']

/** The colour of a shirt or blouse under a vest, a bodice or rolled sleeves. */
const shirtOf = (c: Colors): string => c.shirt ?? '#e4d8bc'
const hatOf = (c: Colors): string => c.hat ?? c.cloak
const wrapOf = (c: Colors): string => c.wrap ?? c.cloakTrim

/** Upper arm, forearm and hand fills for the new garments (else null: the usual ones). */
export function wearArms(armour: string, c: Colors, id: string): { upper: string; fore: string; cop: string; glove: string } | null {
  const skin = `url(#${id}s)`
  if (armour === 'shirt') return { upper: `url(#${id}a)`, fore: skin, cop: c.skin, glove: skin }
  if (armour === 'sundress') return { upper: shirtOf(c), fore: skin, cop: c.skin, glove: skin }
  if (armour === 'vest') return { upper: shirtOf(c), fore: shirtOf(c), cop: dark(shirtOf(c), 0.12), glove: skin }
  if (armour === 'smock') return { upper: `url(#${id}a)`, fore: `url(#${id}a)`, cop: dark(c.armour, 0.12), glove: skin }
  if (armour === 'winter-coat') return { upper: `url(#${id}a)`, fore: `url(#${id}a)`, cop: dark(c.armour, 0.15), glove: dark(c.grip, 0.15) }
  return null
}

/** Drawn behind the body: a smock's long back, a winter coat's skirts. (A sundress's skirt is the dress skirt.) */
export function wearBehind(armour: string, c: Colors, X: (dx: number) => number, phase: number): string {
  const sw = 1.2 * wave(phase)
  if (armour === 'smock') {
    const d = `M${f(X(-32))} 110 Q${f(X(-36) + sw)} 124 ${f(X(-33) + sw)} 136 Q100 ${f(142 + sw * 0.5)} ${f(X(33) + sw)} 136 Q${f(X(36) + sw)} 124 ${f(X(32))} 110 Z`
    return path(d, `url(#ppa)`, OUT, 1.2) + line(`M${f(X(-18))} 122 Q${f(X(-19) + sw)} 130 ${f(X(-18) + sw)} 138 M100 126 L${f(100 + sw)} 140 M${f(X(18))} 122 Q${f(X(19) + sw)} 130 ${f(X(18) + sw)} 138`, dark(c.armour, 0.3), 0.9, 'opacity="0.7"')
  }
  if (armour === 'winter-coat') {
    const hem: Pt[] = []
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      hem.push([X(-36 + 72 * t) + sw, 140 + 6 * Math.sin(t * Math.PI)])
    }
    const d = `M${f(X(-32))} 110 Q${f(X(-38))} 126 ${f(hem[0][0])} ${f(hem[0][1])} L${hem.slice(1).map((p) => `${f(p[0])} ${f(p[1])}`).join(' L')} Q${f(X(38))} 126 ${f(X(32))} 110 Z`
    let s = path(d, `url(#ppa)`, OUT, 1.3)
    s += line(`M100 128 L${f(100 + sw)} 145`, dark(c.armour, 0.4), 1, 'opacity="0.7"')
    // a fur hem
    s += line(`M${hem.map((p) => `${f(p[0])} ${f(p[1] - 1.5)}`).join(' L')}`, c.fur, 4.2, 'stroke-linecap="round"') + line(`M${hem.map((p) => `${f(p[0])} ${f(p[1] - 1.5)}`).join(' L')}`, light(c.fur, 0.25), 1.2, 'stroke-dasharray="1.4 2.2" stroke-linecap="round"')
    return s
  }
  return ''
}

/** Over the torso (the back, seen from above). */
export function wearTorso(armour: string, c: Colors, X: (dx: number) => number): string {
  const a = c.armour
  if (armour === 'shirt') {
    // a loose shirt: a yoke seam, soft creases, a belt
    return (
      line(`M${f(X(-26))} 97 Q100 103 ${f(X(26))} 97`, dark(a, 0.25), 0.9, 'opacity="0.8"') +
      line(`M${f(X(-14))} 104 Q${f(X(-10))} 112 ${f(X(-14))} 120 M${f(X(12))} 106 Q${f(X(16))} 114 ${f(X(12))} 121`, dark(a, 0.2), 0.8, 'opacity="0.6"') +
      line(`M${f(X(-31))} 117 Q100 128 ${f(X(31))} 117`, c.grip, 2.2) + `<rect x="97.5" y="120.5" width="5" height="4" fill="none" stroke="${c.metal}" stroke-width="0.8"/>`
    )
  }
  if (armour === 'vest') {
    // a waistcoat: back panels, a centre seam, a cinch strap with a little buckle
    return (
      line(`M100 92 L100 128`, dark(a, 0.35), 0.9, 'opacity="0.8"') +
      line(`M${f(X(-20))} 93 Q${f(X(-23))} 110 ${f(X(-18))} 126 M${f(X(20))} 93 Q${f(X(23))} 110 ${f(X(18))} 126`, dark(a, 0.25), 0.8, 'opacity="0.7"') +
      path(`M${f(X(-14))} 115 H${f(X(14))} V119 H${f(X(-14))} Z`, dark(a, 0.2), OUT, 0.6) + `<rect x="98" y="115.4" width="4" height="3.2" fill="none" stroke="${c.trim}" stroke-width="0.8"/>`
    )
  }
  if (armour === 'smock') {
    // smocking: a band of gathers across the yoke, long folds below
    let g = ''
    for (let i = 0; i < 11; i++) {
      const x = X(-20 + i * 4)
      g += `M${f(x)} 95 L${f(x)} 103 `
    }
    return line(g, dark(a, 0.35), 0.8, 'opacity="0.85"') + line(`M${f(X(-22))} 103 Q100 106 ${f(X(22))} 103`, c.trim, 1.2, 'opacity="0.85"') + line(`M${f(X(-12))} 106 Q${f(X(-14))} 118 ${f(X(-12))} 128 M${f(X(12))} 106 Q${f(X(14))} 118 ${f(X(12))} 128`, dark(a, 0.25), 0.8, 'opacity="0.7"')
  }
  if (armour === 'winter-coat') {
    // a thick wool coat: wide wales, a belt, a vent
    let w = ''
    for (let i = 0; i < 4; i++) w += `M${f(X(-30))} ${100 + i * 6} Q100 ${104 + i * 6} ${f(X(30))} ${100 + i * 6} `
    return line(w, dark(a, 0.25), 0.8, 'opacity="0.55"') + line(`M${f(X(-32))} 118 Q100 128 ${f(X(32))} 118`, dark(c.grip, 0.1), 2.6) + line(`M100 123 L100 130`, dark(a, 0.45), 1)
  }
  if (armour === 'sundress') {
    // a laced bodice over a blouse
    let lace = ''
    for (let i = 0; i < 4; i++) lace += `M97 ${104 + i * 4} L103 ${106 + i * 4} M103 ${104 + i * 4} L97 ${106 + i * 4} `
    return path(`M${f(X(-24))} 92 Q100 88 ${f(X(24))} 92 Q${f(X(26))} 104 ${f(X(22))} 116 Q100 122 ${f(X(-22))} 116 Q${f(X(-26))} 104 ${f(X(-24))} 92 Z`, `url(#ppa)`, OUT, 0.9) + line(lace, c.trim, 0.8) + line(`M${f(X(-28))} 112 Q100 118 ${f(X(28))} 112`, dark(a, 0.3), 1.2, 'opacity="0.8"')
  }
  return ''
}

/** A garment's left shoulder (drawn on both sides). pd: the shoulder outline. */
export function wearShoulders(armour: string, c: Colors, X: (dx: number) => number, pd: string): string {
  const a = c.armour
  if (armour === 'vest' || armour === 'sundress') {
    // the vest or bodice over the shoulder, the shirt's puffed sleeve showing at the outside
    const sh = shirtOf(c)
    return (
      path(pd, sh, OUT, 1.1) +
      line(`M${f(X(-46))} 104 Q${f(X(-48))} 94 ${f(X(-42))} 88`, dark(sh, 0.25), 0.8, 'opacity="0.8"') +
      path(`M${f(X(-38))} 112 Q${f(X(-42))} 92 ${f(X(-28))} 83 Q${f(X(-15))} 90 ${f(X(-16))} 112 Q${f(X(-27))} 119 ${f(X(-38))} 112 Z`, `url(#ppa)`, OUT, 1.1) +
      line(`M${f(X(-36))} 110 Q${f(X(-39))} 93 ${f(X(-28))} 86`, armour === 'sundress' ? c.trim : light(a, 0.25), 0.9, 'opacity="0.8"')
    )
  }
  if (armour === 'winter-coat') return path(pd, `url(#ppa)`, OUT, 1.3) + line(`M${f(X(-45))} 106 Q${f(X(-48))} 90 ${f(X(-30))} 84`, dark(a, 0.3), 1, 'opacity="0.6"')
  if (armour === 'smock') return path(pd, `url(#ppa)`, OUT, 1.1) + line(`M${f(X(-40))} 108 Q${f(X(-42))} 96 ${f(X(-30))} 88`, dark(a, 0.3), 0.9, 'opacity="0.7"')
  // a shirt: plain, a little lighter, a seam where the sleeve starts
  return path(pd, light(a, 0.05), OUT, 1.1) + line(`M${f(X(-30))} 84 Q${f(X(-26))} 96 ${f(X(-24))} 110`, dark(a, 0.25), 0.8, 'opacity="0.7"')
}

/** Over each arm: rolled sleeves, cuffs. e: elbow, h: hand, w: arm width. */
export function wearArm(armour: string, c: Colors, e: Pt, h: Pt, w: number, sh: Pt): string {
  const at = (t: number): Pt => [e[0] + (h[0] - e[0]) * t, e[1] + (h[1] - e[1]) * t]
  const up = (t: number): Pt => [sh[0] + (e[0] - sh[0]) * t, sh[1] + (e[1] - sh[1]) * t]
  const band = (p: Pt, q: Pt, col: string, wd: number): string => path(taper([p, [(p[0] * 2 + q[0]) / 3, (p[1] * 2 + q[1]) / 3], [(p[0] + q[0] * 2) / 3, (p[1] + q[1] * 2) / 3], q], wd, wd), col, OUT, 0.7)
  if (armour === 'shirt') return band(up(0.72), e, light(c.armour, 0.12), w * 1.02)
  if (armour === 'sundress') return band(up(0.55), up(0.8), light(shirtOf(c), 0.1), w * 1.08)
  if (armour === 'vest') return band(at(0.8), at(0.92), light(shirtOf(c), 0.1), w * 0.92)
  if (armour === 'smock') return band(at(0.8), at(0.92), dark(c.armour, 0.08), w * 0.92)
  if (armour === 'winter-coat') {
    const p = at(0.78)
    return band(at(0.72), at(0.9), c.fur, w * 1.05) + `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(w * 0.3)}" fill="${light(c.fur, 0.25)}" opacity="0.35"/>`
  }
  return ''
}

/** Round the neck: an open shirt collar, a smock's round collar, a winter coat's fur collar. */
export function wearCollar(armour: string, c: Colors): string {
  if (armour === 'shirt') return both(path('M86 98 L96 92 L98 104 Z', light(c.armour, 0.1), OUT, 0.8))
  if (armour === 'vest' || armour === 'sundress') return both(path('M87 98 L96 92 L98 103 Z', shirtOf(c), OUT, 0.8))
  if (armour === 'smock') return `<ellipse cx="100" cy="100" rx="16.5" ry="14.5" fill="${light(c.armour, 0.1)}" stroke="${OUT}" stroke-width="0.9"/>`
  if (armour === 'winter-coat') return path(shaggy(100, 101, 22, 18, 16, 0.12, 6), c.fur, dark(c.fur, 0.6), 1.1) + path(shaggy(100, 100, 16, 13, 12, 0.14, 2), light(c.fur, 0.15), 'none', 0, 'opacity="0.7"')
  return ''
}

/** Wraps over the shoulders and back. */
export function wrapOver(wrap: string, c: Colors, k: number, phase: number): string {
  const col = wrapOf(c)
  const sw = 1.2 * wave(phase, 0.2)
  const X = (dx: number): number => 100 + dx * k
  if (wrap === 'scarf') {
    // wound round the neck, two tails hanging down the back
    return (
      path(taper([[100, 106], [101 + sw * 0.3, 116], [97 + sw * 0.6, 126], [99 + sw, 136]], 7, 6), dark(col, 0.08), OUT, 0.9) +
      line(`M${f(96 + sw)} 133 L${f(102 + sw)} 133`, light(col, 0.3), 0.8) +
      `<ellipse cx="100" cy="101" rx="20" ry="16" fill="none" stroke="${OUT}" stroke-width="8.6"/>` +
      `<ellipse cx="100" cy="101" rx="20" ry="16" fill="none" stroke="${col}" stroke-width="7"/>` +
      `<ellipse cx="100" cy="101" rx="20" ry="16" fill="none" stroke="${light(col, 0.25)}" stroke-width="1" stroke-dasharray="3 4"/>`
    )
  }
  if (wrap === 'shawl') {
    // a triangle shawl: over both shoulders, its point down the back, a fringe
    const d = `M${f(X(-44))} 100 Q${f(X(-40))} 86 100 85 Q${f(X(40))} 86 ${f(X(44))} 100 Q${f(X(30))} 112 ${f(100 + sw)} 134 Q${f(X(-30))} 112 ${f(X(-44))} 100 Z`
    let fringe = ''
    for (let i = 0; i <= 12; i++) {
      if (i === 6) continue // none at the very point, where it would stand out as a peg
      const t = i / 12
      const side = t < 0.5 ? -1 : 1
      const u = t < 0.5 ? t * 2 : (1 - t) * 2
      // along the shawl's own curved edge, from the shoulder (u 0) to its point (u 1)
      const [a, b, w] = [(1 - u) * (1 - u), 2 * u * (1 - u), u * u]
      const x = a * X(side * 44) + b * X(side * 30) + w * (100 + sw)
      const y = a * 100 + b * 112 + w * 134
      fringe += `M${f(x)} ${f(y)} l${f(side * -0.6)} 3.4 `
    }
    return path(d, col, OUT, 1.1) + line(fringe, dark(col, 0.3), 0.7) + line(`M${f(X(-36))} 99 Q${f(X(-22))} 108 ${f(100 + sw)} 126 Q${f(X(22))} 108 ${f(X(36))} 99`, dark(col, 0.25), 0.8, 'opacity="0.6"')
  }
  if (wrap === 'mantle') {
    // a short shoulder cape (a rain cape in spring), round-hemmed, a clasp
    const hem: Pt[] = []
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      hem.push([X(-46 + 92 * t), 104 + 12 * Math.sin(t * Math.PI) + 1.2 * wave(phase, t)])
    }
    const d = `M${f(X(-42))} 96 Q${f(X(-30))} 84 100 84 Q${f(X(30))} 84 ${f(X(42))} 96 L${hem.slice().reverse().map((p) => `${f(p[0])} ${f(p[1])}`).join(' L')} Z`
    return path(d, col, OUT, 1.2) + line(`M${hem.map((p) => `${f(p[0])} ${f(p[1] - 1.8)}`).join(' L')}`, dark(col, 0.3), 1, 'opacity="0.7"') + line(`M${f(X(-24))} 98 Q${f(X(-26))} 108 ${f(X(-28))} 114 M100 100 L100 116 M${f(X(24))} 98 Q${f(X(26))} 108 ${f(X(28))} 114`, dark(col, 0.25), 0.8, 'opacity="0.55"')
  }
  if (wrap === 'blanket') {
    // a wool blanket round the shoulders, checked with stripes
    const d = `M${f(X(-47))} 104 Q${f(X(-46))} 86 100 84 Q${f(X(46))} 86 ${f(X(47))} 104 Q${f(X(40))} 122 100 ${f(124 + sw * 0.5)} Q${f(X(-40))} 122 ${f(X(-47))} 104 Z`
    let st = ''
    for (const dy of [92, 100, 108, 116]) st += `M${f(X(-46))} ${dy} Q100 ${dy + 6} ${f(X(46))} ${dy} `
    let st2 = ''
    for (const dx of [-30, -14, 14, 30]) st2 += `M${f(X(dx))} 86 L${f(X(dx * 1.05))} 122 `
    return path(d, col, OUT, 1.2) + `<clipPath id="ppw"><path d="${d}"/></clipPath><g clip-path="url(#ppw)">` + line(st, dark(col, 0.4), 1.4, 'opacity="0.55"') + line(st2, mix(col, c.trim, 0.6), 1.2, 'opacity="0.55"') + '</g>'
  }
  if (wrap === 'fur-wrap') return path(shaggy(100, 100, 30 * k, 15, 18, 0.12, 3), c.fur, dark(c.fur, 0.6), 1.1) + path(shaggy(100, 99, 22 * k, 10, 12, 0.16, 7), light(c.fur, 0.18), 'none', 0, 'opacity="0.7"')
  return ''
}

/** A cloak's hood lying on the back (cloak hooded, with no hood up). */
export function cloakHood(c: Colors, sway: number, id: string): string {
  return (
    path(`M84 101 Q100 95 116 101 Q119 114 ${f(109 + sway * 0.4)} 127 Q100 131 ${f(91 + sway * 0.4)} 127 Q81 114 84 101 Z`, `url(#${id}k)`, OUT, 1.1) +
    path(`M89 104 Q100 99 111 104 Q112 113 105 121 Q100 123 95 121 Q88 113 89 104 Z`, dark(c.cloak, 0.45), 'none', 0) +
    line(`M86 103 Q100 97 114 103`, c.cloakTrim, 1.2, 'opacity="0.85"')
  )
}

/** The new hats, over a head at 100, hy (true when drawn). */
export function wearHat(helm: string, c: Colors, id: string, hy: number, phase: number): string {
  const h = hatOf(c)
  const hl = (cx: number, cy: number): string => `<ellipse cx="${cx}" cy="${cy}" rx="4" ry="2.4" fill="#ffffff" opacity="0.16"/>`
  switch (helm) {
    case 'fur-hat':
      // a round fur hat: a thick fur band, a cloth crown
      return path(shaggy(100, hy, 16, 16, 18, 0.12, 4), c.fur, dark(c.fur, 0.6), 1.1) + `<circle cx="100" cy="${hy}" r="9.5" fill="${h}" stroke="${OUT}" stroke-width="0.9"/>` + line(`M93 ${hy - 3} Q100 ${hy - 7} 107 ${hy - 3}`, light(h, 0.25), 0.8, 'opacity="0.6"')
    case 'wool-cap': {
      // a knitted cap: rolled brim, ribbing to the crown, a little knot
      let rib = ''
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2
        rib += `M${f(100 + Math.cos(a) * 3)} ${f(hy + Math.sin(a) * 3)} L${f(100 + Math.cos(a) * 10)} ${f(hy + Math.sin(a) * 10)} `
      }
      return `<circle cx="100" cy="${hy}" r="13.6" fill="${dark(h, 0.12)}" stroke="${OUT}" stroke-width="1.1"/>` + `<circle cx="100" cy="${hy}" r="10.4" fill="${h}" stroke="${OUT}" stroke-width="0.6"/>` + line(rib, dark(h, 0.3), 0.7, 'opacity="0.7"') + `<circle cx="100" cy="${hy}" r="2.8" fill="${light(h, 0.1)}" stroke="${OUT}" stroke-width="0.6"/>`
    }
    case 'flat-cap':
      // a soft round cap with a short peak at the front, a button on top
      return path(`M93 ${hy - 12} Q100 ${hy - 19} 107 ${hy - 12} Q100 ${hy - 10} 93 ${hy - 12} Z`, dark(h, 0.2), OUT, 0.9) + `<circle cx="100" cy="${hy}" r="13.4" fill="${h}" stroke="${OUT}" stroke-width="1.1"/>` + line(`M89 ${hy + 3} Q100 ${hy - 8} 111 ${hy + 3} M100 ${hy - 13} L100 ${hy + 13}`, dark(h, 0.25), 0.7, 'opacity="0.6"') + `<circle cx="100" cy="${hy - 1}" r="1.6" fill="${dark(h, 0.3)}"/>` + hl(96, hy - 5)
    case 'sun-hat': {
      // a wide straw sun hat with a ribbon round the crown
      const straw = c.straw ?? '#d8bc6a'
      return `<circle cx="100" cy="${hy}" r="27" fill="${straw}" stroke="${OUT}" stroke-width="1.2"/>` + `<circle cx="100" cy="${hy}" r="20" fill="none" stroke="${dark(straw, 0.25)}" stroke-width="0.6" opacity="0.8"/><circle cx="100" cy="${hy}" r="24" fill="none" stroke="${dark(straw, 0.25)}" stroke-width="0.5" opacity="0.6"/>` + `<circle cx="100" cy="${hy}" r="11" fill="${light(straw, 0.08)}" stroke="${OUT}" stroke-width="0.9"/>` + `<circle cx="100" cy="${hy}" r="11" fill="none" stroke="${c.band ?? h}" stroke-width="2.2"/>` + path(taper([[100, hy + 11], [101 + wave(phase), hy + 18], [99 + wave(phase) * 1.5, hy + 26], [101, hy + 32]], 3, 2), c.band ?? h, OUT, 0.5) + hl(95, hy - 6)
    }
    case 'bonnet':
      // a cloth bonnet: a deep brim framing the face at the front, gathered at the back, ribbon ends
      return path(`M86 ${hy - 2} Q85 ${hy - 18} 100 ${hy - 19} Q115 ${hy - 18} 114 ${hy - 2} Q114 ${hy + 12} 100 ${hy + 13} Q86 ${hy + 12} 86 ${hy - 2} Z`, h, OUT, 1.1) + path(`M88 ${hy - 10} Q100 ${hy - 22} 112 ${hy - 10} Q100 ${hy - 15} 88 ${hy - 10} Z`, light(h, 0.2), OUT, 0.7) + `<circle cx="100" cy="${hy + 6}" r="5" fill="${dark(h, 0.12)}" stroke="${OUT}" stroke-width="0.6"/>` + line(`M98 ${hy + 11} Q96 ${hy + 18} 97 ${hy + 24} M102 ${hy + 11} Q104 ${hy + 18} 103 ${hy + 24}`, c.trim, 1.4)
    case 'linen-cap': {
      // a close linen coif tied under the chin (white unless told otherwise)
      const linen = c.linen ?? '#ece4d2'
      return path(`M88 ${hy} Q87 ${hy - 13} 100 ${hy - 14} Q113 ${hy - 13} 112 ${hy} Q112 ${hy + 11} 100 ${hy + 12} Q88 ${hy + 11} 88 ${hy} Z`, linen, OUT, 1) + line(`M100 ${hy - 13} L100 ${hy + 11}`, dark(linen, 0.2), 0.8) + line(`M89 ${hy - 6} Q100 ${hy - 12} 111 ${hy - 6}`, dark(linen, 0.15), 0.7, 'opacity="0.7"')
    }
    case 'fur-hood':
      // a hood up, edged with fur round the face
      return path('M84 102 Q83 82 100 80 Q117 82 116 102 Q116 118 100 120 Q84 118 84 102 Z', h, OUT, 1.3) + path(`M85 92 Q100 76 115 92 Q108 86 100 86 Q92 86 85 92 Z`, c.fur, dark(c.fur, 0.6), 1) + path(shaggy(100, 86, 13, 5, 12, 0.2, 3), c.fur, 'none', 0, 'opacity="0.9"') + line('M90 96 Q100 90 110 96', light(h, 0.2), 1, 'opacity="0.6"')
    case 'chaperon': {
      // a draped hat: a padded roll, the folds on top, a long tail (the liripipe) down the back
      const t = wave(phase, 0.15)
      return path(taper([[104, hy + 8], [110 + t, hy + 18], [106 + t * 1.5, hy + 30], [110 + t * 2, hy + 40]], 6, 3), dark(h, 0.12), OUT, 0.8) + `<circle cx="100" cy="${hy}" r="15" fill="${h}" stroke="${OUT}" stroke-width="1.1"/>` + `<circle cx="100" cy="${hy}" r="15" fill="none" stroke="${dark(h, 0.3)}" stroke-width="2.6" opacity="0.5"/>` + path(`M92 ${hy - 4} Q100 ${hy - 12} 110 ${hy - 2} Q102 ${hy - 2} 96 ${hy + 6} Q91 ${hy + 2} 92 ${hy - 4} Z`, light(h, 0.12), OUT, 0.7) + hl(95, hy - 6)
    }
    default:
      void id
      return ''
  }
}
