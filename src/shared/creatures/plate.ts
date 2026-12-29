/**
 * Plate armour details and helmets for people sprites. Plate: a fluted backplate with a spine ridge,
 * waist lames, a gorget, big laminated pauldrons with rolled edges, couters and flared gauntlets.
 * Helmets: the closed and open helms, plus great helm, bascinet (pointed snout), sallet (long tail),
 * barbute (T-face), kettle hat (wide brim) and nasal helm (banded, conical). Drawn top-down, facing
 * north, in the person's 200 × 200 box; faces and visors only at the front edge. All shapes are original.
 */

import { OUT, both, dark, f, light, line, path, scales } from './kit'
import type { Colors, Pt } from './kit'
import { MORE_HELMS, moreHelm } from './headgear'
import type { HatColours } from './headgear'
import { LEGION_HELMS, legionHelm } from './legion'

/** Helms that cover the face (no nose, beard or tusks at the front). */
export const CLOSED_HELMS = ['visor-down', 'great', 'bascinet', 'sallet']
/** Metal helms (they get a mail aventail or a gorget under them). */
export const METAL_HELMS = ['visor-down', 'visor-up', 'open', 'great', 'bascinet', 'sallet', 'barbute', 'kettle', 'nasal', ...MORE_HELMS, ...LEGION_HELMS]
export const NEW_HELMS = ['great', 'bascinet', 'sallet', 'barbute', 'kettle', 'nasal', ...MORE_HELMS, ...LEGION_HELMS]
/** Helms with a neck guard of their own (no mail curtain under them). */
export const NECKED_HELMS = ['great', 'sallet', 'barbute', 'burgonet', ...LEGION_HELMS]

const rivet = (x: number, y: number, fill: string, r = 0.9): string => `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" fill="${fill}" stroke="${OUT}" stroke-width="0.3"/>`

// ---------------------------------------------------------------- plate

export function plateDefs(id: string, c: Colors): string {
  return scales(`${id}av`, light(c.metal, 0.35), 2.4, 2, 0.75)
}

/** Over the backplate: a spine ridge, flutes, the waist lames (fauld) and a rolled edge at the neck. */
export function plateTorso(c: Colors, X: (dx: number) => number, id: string): string {
  const m = c.metal
  let s = ''
  // flutes fanning up from the waist
  for (const dx of [-8, -16, 8, 16]) s += line(`M${f(X(dx * 0.4))} 114 Q${f(X(dx * 0.85))} 104 ${f(X(dx))} 93`, light(c.armour, 0.35), 0.8, 'opacity="0.6"')
  // the spine ridge
  s += line('M100.9 92 L100.9 114', dark(c.armour, 0.35), 1.2, 'opacity="0.8"') + line('M99.4 92 L99.4 114', light(c.armour, 0.5), 1, 'opacity="0.8"')
  // the waist lames, each a band with its lower edge shadowed
  for (let i = 0; i < 3; i++) {
    const y = 115 + i * 4.6
    const w = 31 - i * 1.5
    s += path(`M${f(X(-w))} ${f(y)} Q100 ${f(y + 6)} ${f(X(w))} ${f(y)} L${f(X(w - 0.6))} ${f(y + 3.8)} Q100 ${f(y + 10)} ${f(X(-w + 0.6))} ${f(y + 3.8)} Z`, i % 2 ? `url(#${id}a)` : light(c.armour, 0.06), OUT, 0.8)
    s += line(`M${f(X(-w + 1))} ${f(y + 0.8)} Q100 ${f(y + 6.6)} ${f(X(w - 1))} ${f(y + 0.8)}`, light(c.armour, 0.45), 0.6, 'opacity="0.7"')
    s += rivet(X(-w + 3), y + 2.2, c.trim) + rivet(X(w - 3), y + 2.2, c.trim)
  }
  void m
  return s
}

/** Big laminated pauldrons (left side; mirrored by the caller). */
export function plateShoulder(c: Colors, X: (dx: number) => number, k: number, pd: string, id: string, scaled: boolean): string {
  let s = path(pd, `url(#${id}a)`, OUT, 1.4)
  if (scaled) s += path(pd, `url(#${id}sc)`, 'none', 0)
  // three lames stepping down the arm, the lowest outermost
  for (let i = 0; i < 3; i++) {
    const dx = i * 3.6 * k
    s += path(
      `M${f(X(-47) + dx)} ${f(109 - i * 1.4)} Q${f(X(-51) + dx)} ${f(96 - i)} ${f(X(-44) + dx)} ${f(88 + i * 1.6)} Q${f(X(-40) + dx)} ${f(92 + i * 1.6)} ${f(X(-42.5) + dx)} ${f(100 + i)} Q${f(X(-43) + dx)} ${f(106 - i)} ${f(X(-40) + dx)} ${f(112 - i * 1.4)} Z`,
      i % 2 ? `url(#${id}m)` : light(c.armour, 0.1),
      OUT,
      0.8
    )
  }
  // the rolled edge round the top and the haute-piece standing up by the neck
  s += line(`M${f(X(-45))} 103 Q${f(X(-47))} 88 ${f(X(-29))} 84`, light(c.trim, 0.1), 2, 'opacity="0.95"')
  s += line(`M${f(X(-45))} 103 Q${f(X(-47))} 88 ${f(X(-29))} 84`, OUT, 0.5, 'opacity="0.6"')
  s += path(`M${f(X(-29))} 84 Q${f(X(-22))} 86 ${f(X(-19))} 92 L${f(X(-21))} 93 Q${f(X(-24))} 88 ${f(X(-30))} 86.5 Z`, light(c.metal, 0.25), OUT, 0.7)
  s += rivet(X(-38), 89, c.trim) + rivet(X(-43.5), 97, c.trim) + rivet(X(-33), 87, c.trim)
  s += `<ellipse cx="${f(X(-36))}" cy="94" rx="5.5" ry="2.8" fill="#ffffff" opacity="0.22" transform="rotate(-35 ${f(X(-36))} 94)"/>`
  return s
}

/** On each arm: a couter at the elbow (with its fan), a lit edge down the vambrace, a flared gauntlet cuff. */
export function plateArm(c: Colors, e: Pt, h: Pt, w: number): string {
  const at = (t: number): Pt => [e[0] + (h[0] - e[0]) * t, e[1] + (h[1] - e[1]) * t]
  const ang = Math.atan2(h[1] - e[1], h[0] - e[0])
  const nx = -Math.sin(ang)
  const ny = Math.cos(ang)
  const side = e[0] < 100 ? -1 : 1
  let s = ''
  // the fan of the couter, standing out on the outside of the elbow
  const fx = e[0] + nx * side * w * 0.55
  const fy = e[1] + ny * side * w * 0.55
  s += `<ellipse cx="${f(fx)}" cy="${f(fy)}" rx="${f(w * 0.42)}" ry="${f(w * 0.3)}" fill="${light(c.metal, 0.15)}" stroke="${OUT}" stroke-width="0.7" transform="rotate(${f((ang * 180) / Math.PI)} ${f(fx)} ${f(fy)})"/>`
  s += `<circle cx="${f(e[0])}" cy="${f(e[1])}" r="${f(w * 0.36)}" fill="${c.metal}" stroke="${OUT}" stroke-width="0.8"/>` + rivet(e[0], e[1], c.trim, 0.8)
  const a = at(0.3)
  const b = at(0.75)
  s += line(`M${f(a[0] - nx * w * 0.22)} ${f(a[1] - ny * w * 0.22)} L${f(b[0] - nx * w * 0.2)} ${f(b[1] - ny * w * 0.2)}`, light(c.metal, 0.55), 0.8, 'opacity="0.8"')
  // the gauntlet's flared cuff
  const g = at(0.84)
  s += path(`M${f(g[0] + nx * w * 0.55)} ${f(g[1] + ny * w * 0.55)} L${f(g[0] - nx * w * 0.55)} ${f(g[1] - ny * w * 0.55)} L${f(g[0] - nx * w * 0.38 + (h[0] - e[0]) * 0.06)} ${f(g[1] - ny * w * 0.38 + (h[1] - e[1]) * 0.06)} L${f(g[0] + nx * w * 0.38 + (h[0] - e[0]) * 0.06)} ${f(g[1] + ny * w * 0.38 + (h[1] - e[1]) * 0.06)} Z`, light(c.metal, 0.08), OUT, 0.7)
  return s
}

/** The gorget round the neck (under the head): two plates. */
export function gorget(c: Colors, id: string): string {
  return (
    `<ellipse cx="100" cy="101" rx="20" ry="17.5" fill="url(#${id}m)" stroke="${OUT}" stroke-width="1.1"/>` +
    `<ellipse cx="100" cy="100.5" rx="17" ry="15" fill="none" stroke="${dark(c.metal, 0.35)}" stroke-width="0.9"/>` +
    `<path d="M82 98 Q84 88 92 85" fill="none" stroke="#ffffff" stroke-width="1" opacity="0.3"/>`
  )
}

/** A mail aventail hanging from a helm over the neck and the top of the back. */
export function aventail(c: Colors, id: string, hy: number): string {
  const d = `M84 ${hy + 2} Q83 ${hy + 16} 100 ${hy + 19} Q117 ${hy + 16} 116 ${hy + 2} Z`
  return path(d, dark(c.metal, 0.15), OUT, 1) + path(d, `url(#${id}av)`, 'none', 0) + line(`M85 ${hy + 12} Q100 ${hy + 20} 115 ${hy + 12}`, light(c.metal, 0.3), 0.6, 'opacity="0.6"')
}

// ---------------------------------------------------------------- helmets

/** The refined closed / open helms (visor-down, visor-up, open). */
export function knightHelm(kind: string, c: Colors, id: string, hy: number): string {
  let s = ''
  if (kind === 'visor-down') {
    // a pointed visor reaching forward, a sight slit, breaths
    s += path(`M87.5 ${hy - 2} Q87 ${hy - 24} 100 ${hy - 28} Q113 ${hy - 24} 112.5 ${hy - 2} Z`, `url(#${id}m)`, OUT, 1.2)
    s += line(`M100 ${hy - 27} L100 ${hy - 14}`, light(c.metal, 0.5), 0.8, 'opacity="0.8"')
    s += line(`M89.5 ${hy - 14} Q100 ${hy - 17.5} 110.5 ${hy - 14}`, '#0b0806', 2)
    let holes = ''
    for (const [x, y] of [[95, -22], [100, -24], [105, -22], [96.5, -19.5], [103.5, -19.5]] as Pt[]) holes += `<circle cx="${x}" cy="${hy + y}" r="0.7" fill="#0b0806"/>`
    s += holes
    s += both(rivet(88.6, hy - 6, light(c.metal, 0.3)))
  }
  s += `<circle cx="100" cy="${hy}" r="15" fill="url(#${id}m)" stroke="${OUT}" stroke-width="1.4"/>`
  // the brow band and a low comb down the middle
  s += path(`M86 ${hy - 4} Q100 ${hy - 16} 114 ${hy - 4} Q100 ${hy - 12} 86 ${hy - 4} Z`, kind === 'visor-up' ? light(c.metal, 0.12) : dark(c.metal, 0.08), OUT, 0.9)
  if (kind === 'visor-up') s += path(`M86 ${hy - 6} Q100 ${hy - 20} 114 ${hy - 6} Q100 ${hy - 15} 86 ${hy - 6} Z`, light(c.metal, 0.2), OUT, 0.9) + line(`M89 ${hy - 8} Q100 ${hy - 15} 111 ${hy - 8}`, '#0b0806', 1.1, 'opacity="0.8"')
  s += path(`M98.6 ${hy - 13} Q100 ${hy - 15} 101.4 ${hy - 13} L101.4 ${hy + 13} Q100 ${hy + 14.5} 98.6 ${hy + 13} Z`, light(c.metal, 0.18), OUT, 0.6)
  s += both(rivet(86.5, hy + 2, c.trim) + rivet(89.5, hy + 9, c.trim))
  s += `<ellipse cx="94" cy="${hy - 5}" rx="4" ry="2.4" fill="#ffffff" opacity="0.32" transform="rotate(-35 94 ${hy - 5})"/>`
  return s
}

/** The new helmets. */
export function helmOf(kind: string, c: HatColours, id: string, hy: number, phase = 0): string {
  if ((LEGION_HELMS as readonly string[]).includes(kind)) return legionHelm(kind, c, id, hy)
  if ((MORE_HELMS as readonly string[]).includes(kind)) return moreHelm(kind, c, id, hy, phase)
  const M = `url(#${id}m)`
  const hi = (x: number, y: number, rx = 4, ry = 2.4): string => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#ffffff" opacity="0.3" transform="rotate(-35 ${x} ${y})"/>`
  if (kind === 'great') {
    // a flat-topped barrel: the flat crown plate, the sight slits and a cross of strapping at the front
    let s = path(`M84.5 ${hy - 8} Q84 ${hy - 15} 91 ${hy - 16} H109 Q116 ${hy - 15} 115.5 ${hy - 8} V${hy + 8} Q116 ${hy + 15} 109 ${hy + 16} H91 Q84 ${hy + 15} 84.5 ${hy + 8} Z`, M, OUT, 1.4)
    s += `<ellipse cx="100" cy="${hy}" rx="11.5" ry="11" fill="${light(c.metal, 0.12)}" stroke="${dark(c.metal, 0.35)}" stroke-width="0.9"/>`
    s += both(rivet(88, hy - 10, c.trim) + rivet(87, hy, c.trim) + rivet(88, hy + 10, c.trim))
    s += path(`M86 ${hy - 15.5} H114 V${hy - 13} H86 Z`, '#0b0806', 'none', 0)
    s += path(`M98.6 ${hy - 17} H101.4 V${hy - 6} H98.6 Z`, c.trim, OUT, 0.5)
    s += hi(93, hy - 4)
    return s
  }
  if (kind === 'bascinet') {
    // a rounded skull with a houndskull visor jutting forward to a point, breaths along it
    let s = `<circle cx="100" cy="${hy + 1}" r="14.5" fill="${M}" stroke="${OUT}" stroke-width="1.4"/>`
    s += path(`M87 ${hy - 4} Q88 ${hy - 18} 100 ${hy - 32} Q112 ${hy - 18} 113 ${hy - 4} Q100 ${hy - 9} 87 ${hy - 4} Z`, M, OUT, 1.2)
    s += line(`M100 ${hy - 31} L100 ${hy - 8}`, light(c.metal, 0.55), 0.9)
    s += line(`M90 ${hy - 11} Q100 ${hy - 16} 110 ${hy - 11}`, '#0b0806', 1.6)
    let holes = ''
    for (let i = 0; i < 4; i++) holes += `<circle cx="${96.6 - i * 0.8}" cy="${hy - 18 - i * 3}" r="0.6" fill="#0b0806"/><circle cx="${103.4 + i * 0.8}" cy="${hy - 18 - i * 3}" r="0.6" fill="#0b0806"/>`
    s += holes
    s += both(`<circle cx="87.5" cy="${hy - 5}" r="1.5" fill="${c.metal}" stroke="${OUT}" stroke-width="0.5"/>`)
    s += hi(93, hy - 2)
    return s
  }
  if (kind === 'sallet') {
    // a smooth bowl sweeping back into a long tail over the neck, a sight slit across the front
    let s = path(`M86 ${hy - 4} Q86 ${hy - 15} 100 ${hy - 16} Q114 ${hy - 15} 114 ${hy - 4} Q116 ${hy + 12} 110 ${hy + 24} Q100 ${hy + 28} 90 ${hy + 24} Q84 ${hy + 12} 86 ${hy - 4} Z`, M, OUT, 1.4)
    s += line(`M89 ${hy + 13} Q100 ${hy + 18} 111 ${hy + 13}`, dark(c.metal, 0.3), 0.8, 'opacity="0.7"')
    s += path(`M99 ${hy - 15} Q100 ${hy - 16.5} 101 ${hy - 15} L101.2 ${hy + 20} Q100 ${hy + 21} 98.8 ${hy + 20} Z`, light(c.metal, 0.2), OUT, 0.5)
    s += line(`M88 ${hy - 10} Q100 ${hy - 17} 112 ${hy - 10}`, '#0b0806', 1.8)
    s += hi(93, hy - 4, 4.5, 2.6)
    return s
  }
  if (kind === 'barbute') {
    // a tall rounded helm coming low, with a T-shaped opening at the front
    let s = path(`M86 ${hy - 2} Q85 ${hy - 16} 100 ${hy - 18} Q115 ${hy - 16} 114 ${hy - 2} Q115 ${hy + 12} 100 ${hy + 16} Q85 ${hy + 12} 86 ${hy - 2} Z`, M, OUT, 1.4)
    s += path(`M91 ${hy - 13} Q100 ${hy - 17} 109 ${hy - 13} L109 ${hy - 11} Q103 ${hy - 13} 102 ${hy - 13} L102 ${hy - 8} H98 L98 ${hy - 13} Q97 ${hy - 13} 91 ${hy - 11} Z`, '#0b0806', 'none', 0)
    s += path(`M98.8 ${hy - 7} L101.2 ${hy - 7} L101.2 ${hy + 14} Q100 ${hy + 15} 98.8 ${hy + 14} Z`, light(c.metal, 0.22), OUT, 0.5)
    s += hi(93, hy - 3)
    return s
  }
  if (kind === 'kettle') {
    // a rounded bowl in a wide, rolled brim, riveted round the band
    let s = `<circle cx="100" cy="${hy}" r="22" fill="${dark(c.metal, 0.05)}" stroke="${OUT}" stroke-width="1.3"/>`
    s += `<circle cx="100" cy="${hy}" r="20.6" fill="none" stroke="${light(c.metal, 0.3)}" stroke-width="1.2" opacity="0.7"/>`
    s += `<circle cx="100" cy="${hy}" r="12.5" fill="${M}" stroke="${OUT}" stroke-width="1.1"/>`
    let r = ''
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      r += rivet(100 + Math.cos(a) * 13.6, hy + Math.sin(a) * 13.6, c.trim, 0.7)
    }
    s += r + line(`M100 ${hy - 12} L100 ${hy + 12}`, dark(c.metal, 0.3), 0.8, 'opacity="0.6"')
    s += hi(95, hy - 4, 3.6, 2.2) + `<ellipse cx="88" cy="${hy - 9}" rx="6" ry="2.4" fill="#ffffff" opacity="0.15" transform="rotate(-40 88 ${hy - 9})"/>`
    return s
  }
  if (kind === 'nasal') {
    // a conical helm of four plates on a frame, a nasal bar at the front
    let s = `<circle cx="100" cy="${hy}" r="14.5" fill="${M}" stroke="${OUT}" stroke-width="1.4"/>`
    s += path(`M100 ${hy} L86 ${hy - 4} Q88 ${hy - 12} 96 ${hy - 14} Z`, '#ffffff', 'none', 0, 'opacity="0.12"')
    s += line(`M85.5 ${hy} H114.5 M100 ${hy - 14.5} V${hy + 14.5}`, c.trim, 1.8)
    s += line(`M85.5 ${hy} H114.5 M100 ${hy - 14.5} V${hy + 14.5}`, OUT, 0.4, 'opacity="0.6"')
    s += `<circle cx="100" cy="${hy}" r="13.6" fill="none" stroke="${dark(c.metal, 0.3)}" stroke-width="1.6"/>`
    for (const [x, y] of [[93, 0], [107, 0], [100, -7], [100, 7]] as Pt[]) s += rivet(x, hy + y, light(c.trim, 0.3), 0.6)
    s += `<circle cx="100" cy="${hy}" r="1.6" fill="${light(c.metal, 0.5)}" stroke="${OUT}" stroke-width="0.4"/>`
    s += path(`M98.2 ${hy - 13} H101.8 L101.4 ${hy - 22} Q100 ${hy - 23.5} 98.6 ${hy - 22} Z`, light(c.metal, 0.2), OUT, 0.7)
    return s
  }
  return ''
}
