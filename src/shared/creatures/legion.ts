/**
 * The kit of an army in the old Roman manner, for people sprites. Armour: segmented (hoops of steel over a
 * tunic) and a muscle cuirass with leather strips at shoulder and hip for officers; mail and scale are the
 * usual ones. A toga for senators. Helmets: the legionary's (broad neck guard, brow bar, cheek pieces) and the
 * officer's. Weapons and gear: gladius, spatha, pugio, pilum, vine staff, eagle standard, banner, curved war
 * horn; the scutum (a big curved shield) and the pack on its pole. Drawn top-down, facing north, in the
 * person's 200 × 200 box. All shapes are original.
 */

import { OUT, both, dark, f, light, line, mix, path, taper, wave } from './kit'
import type { Colors, Pt } from './kit'
import type { Hold, WeaponKit } from './gear'
import { BRASSY, CUIRASSES, IVORY, SEGMENTED, armStrips, isSegmented, loricaShoulder, loricaTorso, rivet } from './lorica'

/** Rigid armour (values of the armour option): hoops over a tunic, then moulded cuirasses. The variants are in lorica.ts. */
export const LEGION_ARMOUR = [...SEGMENTED, ...CUIRASSES] as const
export const isLegion = (armour: string): boolean => (LEGION_ARMOUR as readonly string[]).includes(armour)
export const LEGION_HELMS = ['legion-helm', 'officer-helm'] as const
export const LEGION_ONE_HANDED = ['gladius', 'spatha', 'pugio', 'vine-staff'] as const
/** On long shafts: in both hands, or one beside a shield. */
export const LEGION_SHAFTS = ['pilum', 'eagle-standard', 'banner'] as const
export const LEGION_WEAPONS = [...LEGION_ONE_HANDED, ...LEGION_SHAFTS, 'war-horn'] as const
export const LEGION_OFFHAND = ['gladius', 'pugio', 'vine-staff'] as const

const BRASS = '#c8a048'

// ---------------------------------------------------------------- armour and the toga

/** Sleeves: a short tunic sleeve (or the toga's fold on the left), bare forearms. */
export function legionArms(armour: string, c: Colors, id: string): { upper: string; upperR?: string; fore: string; foreR?: string; cop: string; glove: string } | null {
  const skin = `url(#${id}s)`
  if (isLegion(armour)) return { upper: isSegmented(armour) ? `url(#${id}a)` : dark(c.armour, 0.08), fore: skin, cop: c.skin, glove: skin }
  if (armour === 'toga') return { upper: `url(#${id}a)`, upperR: c.shirt ?? IVORY, fore: `url(#${id}a)`, foreR: skin, cop: c.skin, glove: skin }
  return null
}

/** Wristbands on bare forearms. */
export function legionArm(armour: string, c: Colors, e: Pt, h: Pt, w: number): string {
  if (!isLegion(armour)) return ''
  const p = (t: number): Pt => [e[0] + (h[0] - e[0]) * t, e[1] + (h[1] - e[1]) * t]
  const [a, b, m] = [p(0.42), p(0.72), p(0.57)]
  const col = isSegmented(armour) || armour === 'cuirass-leather' ? dark(c.grip, 0.05) : c.metal
  return path(taper([a, m, m, b], w * 0.86, w * 0.78), col, OUT, 0.8) + line(`M${f(p(0.46)[0])} ${f(p(0.46)[1])} L${f(p(0.68)[0])} ${f(p(0.68)[1])}`, light(col, 0.35), 0.9, 'opacity="0.7"')
}

/** Behind the body: the toga's long back (the tunics and strips under armour are loricaSkirt and loricaSkirtLaid). */
export function legionBehind(armour: string, c: Colors, X: (dx: number) => number, phase: number, id: string): string {
  const sw = 1.2 * wave(phase)
  const skirt = (w: number, y: number, fill: string): string => path(`M${f(X(-30))} 110 L${f(X(30))} 110 Q${f(X(w + 4) + sw)} ${y - 4} ${f(X(w - 7) + sw)} ${y + 0.6} Q100 ${y + 6} ${f(X(-w + 7) + sw)} ${y + 0.6} Q${f(X(-w - 4) + sw)} ${y - 4} ${f(X(-30))} 110 Z`, fill, OUT, 1.2)
  if (armour === 'toga') {
    let folds = ''
    for (let i = 0; i < 6; i++) folds += `M${f(X(-24 + i * 9))} 118 Q${f(X(-30 + i * 10))} 132 ${f(X(-27 + i * 10.6) + sw)} ${f(140 - Math.abs(i - 2.5) * 0.9)} `
    return skirt(34, 140, `url(#${id}a)`) + line(folds, dark(c.armour, 0.3), 1.1, 'opacity="0.6"') + line(`M${f(X(-28) + sw)} 138.4 Q100 143.6 ${f(X(28) + sw)} 138.4`, c.trim, 2.4)
  }
  return ''
}

/** Over the back, clipped to the body by the caller. */
export function legionTorso(armour: string, c: Colors, X: (dx: number) => number, id: string): string {
  const M = `url(#${id}m)`
  if (armour === 'segmented') {
    // plates over the shoulder blades, then hoops round the ribs, laced down the spine
    let s = `<rect x="40" y="80" width="120" height="60" fill="${dark(c.metal, 0.45)}"/>`
    for (let i = 4; i >= 0; i--) {
      const y = 103.4 + i * 5.2
      s += path(`M${f(X(-42))} ${f(y - 3)} Q100 ${f(y + 3.4)} ${f(X(42))} ${f(y - 3)} L${f(X(42))} ${f(y + 3.2)} Q100 ${f(y + 9.6)} ${f(X(-42))} ${f(y + 3.2)} Z`, i % 2 ? M : light(c.metal, 0.08), OUT, 0.9)
      s += line(`M${f(X(-40))} ${f(y - 1.7)} Q100 ${f(y + 4.6)} ${f(X(40))} ${f(y - 1.7)}`, light(c.metal, 0.5), 0.8, 'opacity="0.75"')
      s += both(path(`M${f(X(-5.4))} ${f(y + 1.4)} h3.2 v3.4 h-3.2 Z`, BRASSY(c), OUT, 0.4)) + line(`M${f(X(-2.6))} ${f(y + 2.6)} L${f(X(2.6))} ${f(y + 3.6)} M${f(X(2.6))} ${f(y + 2.6)} L${f(X(-2.6))} ${f(y + 3.6)}`, c.grip, 0.9)
    }
    for (const side of [-1, 1]) {
      const x = (dx: number): number => X(dx * side)
      s += path(`M${f(x(1))} 86 L${f(x(27))} 84 Q${f(x(30))} 94 ${f(x(26))} 102.4 Q${f(x(12))} 105.4 ${f(x(1))} 105 Z`, M, OUT, 1)
      s += line(`M${f(x(3))} 96 Q${f(x(14))} 97.4 ${f(x(27))} 94`, dark(c.metal, 0.45), 1) + line(`M${f(x(3))} 97.2 Q${f(x(14))} 98.6 ${f(x(27))} 95.2`, light(c.metal, 0.45), 0.6, 'opacity="0.8"')
      s += path(`M${f(x(13))} 93 h${3.6 * side} v7.4 h${-3.6 * side} Z`, BRASSY(c), OUT, 0.5) + rivet(x(14.8), 94.8, light(BRASSY(c), 0.4), 0.6) + rivet(x(14.8), 98.6, light(BRASSY(c), 0.4), 0.6)
      s += rivet(x(5), 102, BRASSY(c)) + rivet(x(24), 99.6, BRASSY(c))
    }
    return s + line('M100 88 L100 105', OUT, 0.9)
  }
  if (armour === 'muscle-cuirass') {
    // a back moulded like a body's own, edged in the trim, an officer's sash knotted round it
    const ink = dark(c.metal, 0.42)
    const lit = light(c.metal, 0.5)
    let s = `<rect x="40" y="80" width="120" height="60" fill="${M}"/>`
    s += line('M100 90 Q99.4 104 100 122', ink, 1.5, 'opacity="0.75"') + line('M101.4 91 Q100.8 104 101.4 121', lit, 0.8, 'opacity="0.6"')
    s += both(line(`M${f(X(-5))} 95 Q${f(X(-18))} 93 ${f(X(-24))} 100 Q${f(X(-20))} 109 ${f(X(-7))} 106`, ink, 1.1, 'opacity="0.7"') + line(`M${f(X(-7))} 96.4 Q${f(X(-17))} 94.8 ${f(X(-22))} 100`, lit, 0.9, 'opacity="0.6"') + line(`M${f(X(-24))} 106 Q${f(X(-20))} 114 ${f(X(-8))} 116`, ink, 0.9, 'opacity="0.5"'))
    s += line(`M${f(X(-14))} 88 Q100 94 ${f(X(14))} 88`, c.trim, 2)
    s += path(`M${f(X(-40))} 114 Q100 121 ${f(X(40))} 114 L${f(X(40))} 118.4 Q100 125.6 ${f(X(-40))} 118.4 Z`, c.cloak, OUT, 0.8) + line(`M${f(X(-40))} 116 Q100 123 ${f(X(40))} 116`, light(c.cloak, 0.3), 0.7, 'opacity="0.6"')
    return s + line(`M${f(X(-32))} 124.6 Q100 131 ${f(X(32))} 124.6`, c.trim, 1.8)
  }
  if (armour === 'toga') {
    // the tunic shows at the right shoulder; the toga runs from the left shoulder to the right hip
    const a = c.armour
    const tunic = c.shirt ?? IVORY
    let folds = ''
    for (let i = 0; i < 6; i++) folds += `M${f(X(-34 + i * 4))} ${f(90 + i * 1.2)} Q${f(X(-10 + i * 3))} ${f(103 + i * 5)} ${f(X(36))} ${f(110 + i * 5)} `
    return (
      path(`M${f(X(-4))} 80 Q${f(X(8))} 100 ${f(X(44))} 108 L${f(X(48))} 78 Z`, tunic, OUT, 1) +
      line(`M${f(X(16))} 88 Q${f(X(20))} 96 ${f(X(28))} 101`, dark(tunic, 0.25), 0.9, 'opacity="0.7"') +
      line(folds, dark(a, 0.3), 1.2, 'opacity="0.6"') +
      line(`M${f(X(-5))} 81 Q${f(X(7))} 101 ${f(X(44))} 109.4`, OUT, 4) + line(`M${f(X(-5))} 81 Q${f(X(7))} 101 ${f(X(44))} 109.4`, c.trim, 2.8)
    )
  }
  return loricaTorso(armour, c, X, id)
}

/** The left shoulder (the caller mirrors it). pd: the plain shoulder shape. */
export function legionShoulder(armour: string, c: Colors, X: (dx: number) => number, pd: string, id: string): string {
  const M = `url(#${id}m)`
  if (armour === 'segmented') {
    // curved strips lying over the shoulder from front to back, the inner ones on top
    let s = path(pd, `url(#${id}a)`, OUT, 1.1)
    for (let i = 0; i < 5; i++) {
      const x = -48 + i * 6
      const y0 = 91.6 - i * 2.2
      const y1 = 112 + i * 1.7
      s += path(`M${f(X(x + 1.6))} ${f(y0)} Q${f(X(x - 2.4))} ${f((y0 + y1) / 2)} ${f(X(x + 1.6))} ${f(y1)} L${f(X(x + 8.4))} ${f(y1 + 1.2)} Q${f(X(x + 5))} ${f((y0 + y1) / 2)} ${f(X(x + 8.4))} ${f(y0 - 1.2)} Z`, i % 2 ? M : light(c.metal, 0.1), OUT, 0.9)
      s += line(`M${f(X(x + 2.6))} ${f(y0 + 2)} Q${f(X(x - 0.8))} ${f((y0 + y1) / 2)} ${f(X(x + 2.6))} ${f(y1 - 2)}`, light(c.metal, 0.6), 0.8, 'opacity="0.8"')
      s += rivet(X(x + 4.2), y0 + 2.4, BRASSY(c), 0.9) + rivet(X(x + 4.2), y1 - 2.2, BRASSY(c), 0.9)
    }
    return s
  }
  if (armour === 'muscle-cuirass') {
    // strips fanning out over the upper arm from under a moulded shoulder piece
    const cap = `M${f(X(-39))} 105 Q${f(X(-41))} 90 ${f(X(-27))} 85 Q${f(X(-16))} 90 ${f(X(-17))} 110 Q${f(X(-28))} 116 ${f(X(-39))} 105 Z`
    return armStrips(c, X, c.shirt ?? IVORY) + path(cap, M, OUT, 1.2) + line(`M${f(X(-37))} 104 Q${f(X(-38.6))} 91.6 ${f(X(-27))} 87.4`, c.trim, 1.6) + `<ellipse cx="${f(X(-30))}" cy="94" rx="4.4" ry="2.6" fill="#ffffff" opacity="0.28" transform="rotate(-35 ${f(X(-30))} 94)"/>`
  }
  return loricaShoulder(armour, c, X, pd, id)
}

/** The toga's folds heaped on the left shoulder (over everything on the body). */
export function togaDrape(c: Colors, X: (dx: number) => number, id: string): string {
  const d = `M${f(X(-9))} 84 Q${f(X(-24))} 78 ${f(X(-40))} 88 Q${f(X(-49))} 98 ${f(X(-45))} 113 Q${f(X(-36))} 121 ${f(X(-26))} 116 Q${f(X(-20))} 100 ${f(X(-9))} 84 Z`
  let folds = ''
  for (let i = 0; i < 4; i++) folds += `M${f(X(-14 - i * 5.4))} ${f(84 + i * 0.6)} Q${f(X(-26 - i * 5))} ${f(96 + i)} ${f(X(-29 - i * 4.4))} ${f(115 - i * 1.4)} `
  return path(d, `url(#${id}a)`, OUT, 1.2) + line(folds, dark(c.armour, 0.32), 1.2, 'opacity="0.7"') + line(`M${f(X(-10.6))} 85.6 Q${f(X(-21))} 100 ${f(X(-27))} 114.6`, c.trim, 2.4)
}

// ---------------------------------------------------------------- helmets

/** They cover less of the shoulders than they were drawn to: they and their crests are drawn a little smaller. */
export const legionHelmSize = (g: string, hy: number): string => (g ? `<g transform="translate(100 ${hy}) scale(0.9) translate(-100 ${-hy})">${g}</g>` : g)

/** id: the prefix of the metal gradient (url(#<id>m)). */
export function legionHelm(kind: string, c: Colors, id: string, hy: number): string {
  return legionHelmSize(helmDrawn(kind, c, id, hy), hy)
}
function helmDrawn(kind: string, c: Colors, id: string, hy: number): string {
  const M = `url(#${id}m)`
  const m = c.metal
  const brass = BRASSY(c)
  if (kind === 'legion-helm') {
    let s = both(path(`M88 ${hy - 9} Q84.6 ${hy - 15} 90 ${hy - 19} L94.4 ${hy - 14} Z`, light(m, 0.06), OUT, 0.8))
    // the neck guard, broad and ribbed
    s += path(`M85 ${hy + 3} Q79 ${hy + 9} 77 ${hy + 16} Q87 ${hy + 27} 100 ${hy + 27.6} Q113 ${hy + 27} 123 ${hy + 16} Q121 ${hy + 9} 115 ${hy + 3} Z`, M, OUT, 1.3)
    s += line(`M80 ${hy + 15.4} Q89 ${hy + 24.4} 100 ${hy + 25} Q111 ${hy + 24.4} 120 ${hy + 15.4}`, brass, 1.4) + line(`M84.6 ${hy + 13} Q100 ${hy + 23} 115.4 ${hy + 13} M86 ${hy + 9.6} Q100 ${hy + 19} 114 ${hy + 9.6}`, dark(m, 0.35), 0.8, 'opacity="0.8"')
    s += both(path(`M86.6 ${hy - 4} Q80.6 ${hy - 3} 81.6 ${hy + 3} Q84 ${hy + 5} 87 ${hy + 3.4} Z`, light(m, 0.12), OUT, 0.7))
    s += `<circle cx="100" cy="${hy}" r="14.2" fill="${M}" stroke="${OUT}" stroke-width="1.3"/>`
    // the brow bar standing out in front, embossed brows on the bowl
    s += path(`M84.4 ${hy - 5} Q87 ${hy - 19} 100 ${hy - 20} Q113 ${hy - 19} 115.6 ${hy - 5} Q110 ${hy - 14.6} 100 ${hy - 15} Q90 ${hy - 14.6} 84.4 ${hy - 5} Z`, brass, OUT, 0.9)
    s += both(line(`M98 ${hy - 10} Q93 ${hy - 12.4} 89.6 ${hy - 5.4} M98 ${hy - 7.4} Q94 ${hy - 9.4} 91.4 ${hy - 4}`, dark(m, 0.4), 0.8, 'opacity="0.8"') + rivet(87.4, hy + 4, brass, 1))
    s += line(`M100 ${hy - 5} L100 ${hy + 13}`, light(m, 0.4), 1.2, 'opacity="0.6"') + rivet(100, hy, brass, 2) + rivet(100, hy, dark(brass, 0.3), 0.8)
    return s + `<ellipse cx="93.6" cy="${hy - 3}" rx="4" ry="2.4" fill="#ffffff" opacity="0.32" transform="rotate(-35 93.6 ${hy - 3})"/>`
  }
  if (kind === 'officer-helm') {
    // a smooth bowl coming to a raised brow like a diadem, curls embossed at the temples, a short neck guard
    let s = path(`M86 ${hy + 4} Q83 ${hy + 13} 86 ${hy + 19} Q100 ${hy + 25} 114 ${hy + 19} Q117 ${hy + 13} 114 ${hy + 4} Z`, M, OUT, 1.2) + line(`M88 ${hy + 17.4} Q100 ${hy + 22} 112 ${hy + 17.4}`, c.trim, 1.3)
    s += both(path(`M88 ${hy - 8} Q85.6 ${hy - 15} 91 ${hy - 18.6} L95 ${hy - 13} Z`, light(m, 0.08), OUT, 0.8))
    s += path(`M86 ${hy} Q85.4 ${hy - 14} 100 ${hy - 15} Q114.6 ${hy - 14} 114 ${hy} Q114 ${hy + 13} 100 ${hy + 15} Q86 ${hy + 13} 86 ${hy} Z`, M, OUT, 1.3)
    s += path(`M85 ${hy - 3} Q90 ${hy - 14} 96 ${hy - 16} L100 ${hy - 25} L104 ${hy - 16} Q110 ${hy - 14} 115 ${hy - 3} Q110 ${hy - 9} 100 ${hy - 10} Q90 ${hy - 9} 85 ${hy - 3} Z`, light(c.trim, 0.08), OUT, 0.9)
    s += both(line(`M88.4 ${hy + 2} q3 -3.4 5 -0.4 q0.6 2.8 -2 2.4 M89.6 ${hy + 8} q3 -3 4.8 0 q0.4 2.4 -1.8 2.2`, c.trim, 1.1)) + rivet(100, hy - 15.4, c.trim, 1.5)
    s += line(`M100 ${hy - 9} L100 ${hy + 13}`, light(m, 0.45), 1.3, 'opacity="0.7"')
    return s + `<ellipse cx="93.6" cy="${hy - 3}" rx="4.4" ry="2.6" fill="#ffffff" opacity="0.32" transform="rotate(-35 93.6 ${hy - 3})"/>`
  }
  return ''
}

// ---------------------------------------------------------------- weapons, standards, the horn

export function legionWeapon(kind: string, c: Colors, id: string, lit: boolean, phase: number, leftBusy: boolean, K: WeaponKit): Hold | null {
  const { steel, haft, sparkle, oneHand, L, R } = K
  const bone = mix(c.grip, IVORY, 0.75)
  const dot = (x: number, y: number, r: number, fill: string, w = 0.6): string => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}" stroke="${OUT}" stroke-width="${w}"/>`
  /** A sword's hilt: a rounded guard, a ridged bone grip, a ball pommel. */
  const hilt = (y: number, w: number): string =>
    path(`M${128 - w} ${y} H${128 + w} Q${128 + w + 0.6} ${y + 5} ${128 + w - 3} ${y + 5.6} H${128 - w + 3} Q${128 - w - 0.6} ${y + 5} ${128 - w} ${y} Z`, dark(c.grip, 0.05), OUT, 0.8) +
    path(`M125.2 ${y + 5.6} Q124.4 ${y + 11} 125.6 ${y + 16} H130.4 Q131.6 ${y + 11} 130.8 ${y + 5.6} Z`, bone, OUT, 0.8) + line(`M125 ${y + 8.6} H131 M124.9 ${y + 11.4} H131.1 M125.2 ${y + 14} H130.8`, dark(bone, 0.4), 0.7) +
    dot(128, y + 19, 4.2, dark(c.grip, 0.05), 0.8) + `<circle cx="126.6" cy="${y + 17.6}" r="1.2" fill="#ffffff" opacity="0.35"/>` + dot(128, y + 22.6, 1.1, c.trim, 0.4)
  /** A shaft weapon: held across in both hands, or upright in the right beside a shield. */
  const shaft = (drawn: string, top: number, down: number, turn: number): Hold => {
    // held low enough that its top stays in the picture
    const w = `<g transform="translate(0 ${down})">${drawn}</g>`
    return leftBusy
      ? { w: `<g transform="translate(28 -2)">${w}</g>`, hands: [L, R], pivot: R, turn: 4, glowAt: [[128, top + down], 12, 14] }
      : { w, hands: [[100, 90], [100, 64]], pivot: [100, 88], turn, glowAt: [[100, top + down], 12, 14] }
  }
  switch (kind) {
    case 'gladius':
      // short, broad and slightly waisted, with a long point
      return oneHand(
        path('M128 26 L133.6 39 Q132.2 52 133.4 66 H122.6 Q123.8 52 122.4 39 Z', steel, OUT, 1.1) +
          line('M128 30 L128 64', dark(c.blade, 0.32), 1.1, 'opacity="0.75"') + line('M124.2 40 Q125.2 52 124.2 64', light(c.blade, 0.65), 0.7, 'opacity="0.9"') +
          hilt(66, 8) + sparkle(128, 28, 64),
        [[128, 46], 12, 24]
      )
    case 'spatha':
      return oneHand(
        path('M128 6 L132 15 L131.6 66 H124.4 L124 15 Z', steel, OUT, 1.1) + line('M126.8 16 L126.8 64 M129.2 16 L129.2 64', dark(c.blade, 0.3), 0.7, 'opacity="0.7"') + line('M125 16 L125.2 64', light(c.blade, 0.65), 0.6, 'opacity="0.9"') +
          hilt(66, 7.4) + sparkle(128, 8, 64),
        [[128, 36], 11, 34]
      )
    case 'pugio':
      // a broad leaf-shaped dagger with a ribbed blade
      return oneHand(
        path('M128 38 Q133.6 48 131.6 56 Q133 62 133.6 67 H122.4 Q123 62 124.4 56 Q122.4 48 128 38 Z', steel, OUT, 1) + line('M128 41 L128 66', light(c.blade, 0.5), 1.2) + line('M129.2 43 L129.2 66', dark(c.blade, 0.35), 0.6) +
          path('M121.6 67 H134.4 V70.4 H121.6 Z', K.guard, OUT, 0.8) + path('M126 70.4 H130 V83 H126 Z', bone, OUT, 0.7) + dot(128, 76, 2.6, K.guard) + path('M123.6 83 H132.4 Q132.4 87 128 87 Q123.6 87 123.6 83 Z', K.guard, OUT, 0.7) + sparkle(128, 40, 66),
        [[128, 54], 9, 16]
      )
    case 'vine-staff': {
      // a centurion's stick of knotted vine
      const wood = '#7a5230'
      return oneHand(
        path(taper([[127, 100], [130, 80], [126.6, 58], [129.6, 30]], 4.2, 5.4), wood, OUT, 1) + line('M127.6 96 Q130 80 127 60 Q126.8 46 129 34', light(wood, 0.3), 0.9, 'opacity="0.7"') +
          dot(127.4, 64, 2.6, dark(wood, 0.1), 0.7) + dot(129, 46, 2.4, dark(wood, 0.1), 0.7) + dot(130, 29, 4, wood, 0.9) + line('M129 47 l4 -4 M126 65 l-4 -3', wood, 2) + dot(129, 28, 1.2, light(wood, 0.35), 0.2)
      )
    }
    case 'pilum':
      // a heavy javelin: half its length a thin iron shank with a small barbed point, a block where it meets the wood
      return shaft(
        haft(100, 126, 100, 42, 3.4) + path('M97.8 122 H102.2 L100 131 Z', c.metal, OUT, 0.6) + path('M98.9 -4 H101.1 V36 H98.9 Z', c.blade, OUT, 0.8) + line('M99.6 -2 V34', light(c.blade, 0.6), 0.5) +
          path('M100 -17 L103.8 -5 L101.4 -6.4 V-3 H98.6 V-6.4 L96.2 -5 Z', steel, OUT, 0.9) + path('M95.8 34 H104.2 L103 45 H97 Z', dark(c.grip, 0.15), OUT, 0.8) + dot(100, 37.6, 0.9, c.metal, 0.3) + dot(100, 41.6, 0.9, c.metal, 0.3) +
          line('M97 62 H103 M97 65 H103 M97 68 H103', '#d8c8a0', 0.9) + sparkle(100, -14, 20),
        2,
        18,
        26
      )
    case 'eagle-standard': {
      // a gilt eagle with raised wings above a wreath, a tablet and roundels on the pole
      const g = mix(c.trim, '#e0b440', 0.6)
      let s = haft(100, 126, 100, 0, 3.6)
      for (const y of [44, 33]) s += dot(100, y, 5, g, 0.9) + dot(100, y, 2.4, dark(g, 0.2), 0.5)
      s += path('M88 20 H112 V27 H88 Z', c.cloak, OUT, 0.8) + path('M89.6 21.4 H110.4 V25.6 H89.6 Z', 'none', g, 0.9) + path('M88 27 l1.6 6 l1.6 -6 Z M108.8 27 l1.6 6 l1.6 -6 Z', c.cloak, OUT, 0.5)
      s += `<circle cx="100" cy="12" r="6.4" fill="none" stroke="${OUT}" stroke-width="4"/><circle cx="100" cy="12" r="6.4" fill="none" stroke="#5f8240" stroke-width="2.6"/>`
      const wing = path('M99 1 Q92 -1 87 -9 Q82 -16 83.4 -22 Q87 -19 89 -19.6 Q91 -14 94 -13 Q98 -11 99 -7 Z', g, OUT, 0.9) + line('M96 -4 Q90 -9 86.6 -17 M97.4 -7 Q93.4 -10 90.6 -15', dark(g, 0.4), 0.8)
      s += wing + `<g transform="translate(200 0) scale(-1 1)">${wing}</g>`
      s += path('M96.4 -10 Q96 1 97.4 5 L95.6 9 H104.4 L102.6 5 Q104 1 103.6 -10 Q103 -16 100 -20 Q97 -16 96.4 -10 Z', light(g, 0.12), OUT, 0.9) + path('M98.4 -18 L100 -23 L101.6 -18 Z', light(g, 0.35), OUT, 0.5)
      return shaft(s, -4, 26, 18)
    }
    case 'banner': {
      // a square of cloth on a crossbar, stirring as they walk, a fringe below and a gilt point on top
      const t = 1.6 * wave(phase, 0.1)
      const field = c.shield ?? c.cloak
      const cloth = `M82 6 H118 Q${f(119 + t)} 22 ${f(117 + t)} 40 Q${f(108 + t)} ${f(43 + t)} ${f(100 + t)} 40.6 Q${f(91 + t)} ${f(38 - t)} ${f(83 + t)} 41 Q${f(81 + t)} 22 82 6 Z`
      let fringe = ''
      for (let i = 0; i <= 11; i++) fringe += `M${f(83.6 + i * 3 + t)} 40 v4.4 `
      return shaft(
        haft(100, 126, 100, -4, 3.4) + line(fringe, c.trim, 1.5) + path(cloth, field, OUT, 1.1) + line(`M85.4 9 H114.6 Q${f(115.6 + t)} 22 ${f(113.8 + t)} 37 M85.4 9 Q${f(84.4 + t)} 22 ${f(86.4 + t)} 37.4`, c.trim, 1.6) +
          line(`M93 8 Q${f(91 + t)} 22 ${f(93 + t)} 38 M107 8 Q${f(108.6 + t)} 24 ${f(107 + t)} 40`, dark(field, 0.4), 1.1, 'opacity="0.6"') + `<circle cx="${f(100 + t * 0.6)}" cy="23" r="6.4" fill="none" stroke="${c.trim}" stroke-width="2.4"/><circle cx="${f(100 + t * 0.6)}" cy="23" r="2.2" fill="${c.trim}"/>` +
          line('M80 5 H120', OUT, 4) + line('M80 5 H120', c.grip, 2.6) + dot(80, 5, 2.2, c.trim) + dot(120, 5, 2.2, c.trim) + path('M100 -16 L103.4 -6 L101.4 -2 H98.6 L96.6 -6 Z', light(c.trim, 0.15), OUT, 0.8),
        20,
        18,
        18
      )
    }
    case 'war-horn': {
      // a great curved horn round the shoulder, its bell over the head, a bar across to hold it by
      const g = mix(c.trim, '#d0a040', 0.6)
      const tube = 'M96 72 Q104 48 128 46 Q154 48 157 78 Q157 106 132 112'
      const bell = path('M133 107 Q124 108 117 103 Q115 113 119 124 Q126 117 134 116 Z', light(g, 0.1), OUT, 1) + path('M117 103 Q113.4 113 119 124 Q121 113 117 103 Z', dark(g, 0.45), OUT, 0.7)
      return {
        w: line('M104 58 L150 98', OUT, 4.6) + line('M104 58 L150 98', c.grip, 3) + line(tube, OUT, 7) + line(tube, g, 5) + line('M97 70 Q105 50 128 47.6 Q151 50 155 76', light(g, 0.5), 1.1, 'opacity="0.8"') + bell + path('M93.6 74 L98.4 75.4 L97.6 70 L95 69.4 Z', light(g, 0.3), OUT, 0.6) + dot(104, 58, 2.2, g) + dot(150, 98, 2.2, g),
        hands: [[104, 62], [138, 87]], pivot: [120, 80], turn: 0
      }
    }
  }
  void id
  return null
}

/** The pack on its pole: a satchel, a rolled cloak, a pan and a water skin hung from the crossbar. */
export function marchingPack(c: Colors): string {
  const leather = mix(c.grip, '#7a5230', 0.4)
  const roll = c.cloak
  return (
    line('M122 84 L92 146', OUT, 4.4) + line('M122 84 L92 146', '#8a6236', 2.8) + line('M82 106 L128 128', OUT, 4) + line('M82 106 L128 128', '#8a6236', 2.4) +
    path('M94 117 L116 127.6 L108 145 L86 134.4 Z', leather, OUT, 1.1) + line('M96.6 119.6 L104.6 143 M113.6 127.8 L88.4 134', dark(leather, 0.35), 1.2) + `<circle cx="100.8" cy="131" r="2" fill="${c.trim}" stroke="${OUT}" stroke-width="0.5"/>` +
    path(taper([[84, 101], [96, 106.6], [110, 113], [124, 119.6]], 9, 9), roll, OUT, 1.1) + line('M86 100.6 L122 117', light(roll, 0.3), 1, 'opacity="0.55"') + line('M92 100 L88.6 108 M118 112.4 L114.6 120', dark(leather, 0.2), 1.8) +
    `<circle cx="119" cy="131" r="6.4" fill="${mix(c.trim, '#b07a3a', 0.5)}" stroke="${OUT}" stroke-width="1"/><circle cx="119" cy="131" r="4" fill="none" stroke="${dark(c.trim, 0.3)}" stroke-width="0.9"/>` + line('M124 135 L130 141', OUT, 3) + line('M124 135 L130 141', mix(c.trim, '#b07a3a', 0.5), 1.8)
  )
}

/** A legion shield's painted face: wings and bolts springing from the boss (in the trim colour), for any outline. */
export function wingedFace(rx: number, ry: number, t: string): string {
  const u = rx / 21
  const v = ry / 32
  const p = (x: number, y: number): string => `${f(x * u)} ${f(y * v)}`
  const wing = `M${p(2, -7)} Q${p(5, -13)} ${p(4, -26)} Q${p(9, -23)} ${p(10, -18)} Q${p(14, -19)} ${p(15.6, -23)} Q${p(17.4, -14)} ${p(12.6, -9)} Q${p(9, -6)} ${p(2, -7)} Z`
  const bolt = `M${p(6, -2.4)} L${p(12, -3.6)} L${p(11.4, -1)} L${p(18, -1.4)} L${p(11.6, 3.4)} L${p(12.2, 1)} L${p(6, 2.4)} Z`
  let s = ''
  for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) s += `<path d="${wing}" fill="${t}" transform="scale(${a} ${b})"/>`
  for (const a of [1, -1]) s += `<path d="${bolt}" fill="${light(t, 0.25)}" transform="scale(${a} 1)"/>`
  return s
}

/** Over a scutum's face: the light on its curve, a rib down the middle and the boss (unless a mark takes its place). */
export function scutumBoss(c: Colors, id: string, marked: boolean): string {
  const edge = `<path d="M-21 -30 Q0 -33 21 -30 L21 30 Q0 33 -21 30 Z" fill="none" stroke="${mix(c.trim, BRASS, 0.5)}" stroke-width="2.6"/><path d="M-21 -30 Q0 -33 21 -30 L21 30 Q0 33 -21 30 Z" fill="none" stroke="${OUT}" stroke-width="0.8"/>`
  if (marked) return edge
  return (
    edge + path('M-1.5 -30 H1.5 V30 H-1.5 Z', mix(c.trim, BRASS, 0.5), OUT, 0.6) + path('M-8 -6.4 Q0 -7.6 8 -6.4 V6.4 Q0 7.6 -8 6.4 Z', `url(#${id}m)`, OUT, 0.9) +
    `<circle r="4.6" fill="url(#${id}m)" stroke="${OUT}" stroke-width="0.9"/><circle cx="-1.4" cy="-1.4" r="1.5" fill="#ffffff" opacity="0.5"/>` + [[-6.2, -4.6], [6.2, -4.6], [-6.2, 4.6], [6.2, 4.6]].map(([x, y]) => rivet(x, y, c.trim, 0.7)).join('')
  )
}
export const SCUTUM = 'M-21 -30 Q0 -33 21 -30 L21 30 Q0 33 -21 30 Z'
