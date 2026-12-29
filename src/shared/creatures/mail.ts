/**
 * Mail for people sprites: a proper ring texture (rows of linked rings catching the light), soft folds
 * where the hauberk drapes, a brass-ringed hem, a belt, mail sleeves, a coif, and an optional cloth
 * surcoat worn over the mail (or plate) in the shield colour. Drawn top-down, facing north, in the
 * person's 200 × 200 box. All shapes are original.
 */

import { OUT, both, dark, f, light, line, path, taper } from './kit'
import type { Colors, Pt } from './kit'

/** The ring texture: offset rows of small rings, each lit on its upper left. */
export function mailRings(id: string, c: Colors): string {
  const lit = light(c.armour, 0.5)
  const shade = dark(c.armour, 0.45)
  return (
    `<pattern id="${id}ml" width="3.4" height="2.8" patternUnits="userSpaceOnUse">` +
    `<circle cx="0.85" cy="0.7" r="1.05" fill="none" stroke="${shade}" stroke-width="0.55"/>` +
    `<circle cx="2.55" cy="2.1" r="1.05" fill="none" stroke="${shade}" stroke-width="0.55"/>` +
    `<path d="M0.1 0.5 A1.05 1.05 0 0 1 1.3 -0.2 M1.8 1.9 A1.05 1.05 0 0 1 3 1.2" fill="none" stroke="${lit}" stroke-width="0.45" opacity="0.9"/>` +
    `</pattern>`
  )
}

/** Over a mail torso: drape folds, the belt and the brass-ringed hem. */
export function mailTorso(c: Colors, X: (dx: number) => number): string {
  let s = line(`M${f(X(-18))} 96 Q${f(X(-22))} 108 ${f(X(-16))} 124 M${f(X(18))} 96 Q${f(X(22))} 108 ${f(X(16))} 124 M100 104 Q98 114 100 127`, dark(c.armour, 0.45), 2.2, 'opacity="0.35"')
  s += line(`M${f(X(-14))} 98 Q${f(X(-17))} 108 ${f(X(-12))} 120 M${f(X(22))} 98 Q${f(X(25))} 108 ${f(X(20))} 120`, light(c.armour, 0.4), 1.2, 'opacity="0.3"')
  // the hem, edged in brass rings
  s += line(`M${f(X(-30))} 120 Q100 133 ${f(X(30))} 120`, c.trim, 1.3, 'stroke-dasharray="1.2 0.9" opacity="0.9"')
  return s + belt(c, X, 31)
}

/** The belt, with its buckle at the back and the tongue hanging. */
function belt(c: Colors, X: (dx: number) => number, w: number): string {
  return (
    path(`M${f(X(-w))} 114 Q100 124 ${f(X(w))} 114 L${f(X(w))} 117.6 Q100 127.6 ${f(X(-w))} 117.6 Z`, dark(c.grip, 0.1), OUT, 0.8) +
    path(`M${f(X(-5))} 120.4 h7 v5 h-7 Z`, 'none', c.trim, 1) +
    path(`M${f(X(2))} 121.5 L${f(X(4))} 128 L${f(X(7))} 127.4 L${f(X(5.5))} 121.5 Z`, dark(c.grip, 0.1), OUT, 0.5)
  )
}

/** The belt over a surcoat, as wide as the cloth. */
export const surcoatBelt = (c: Colors, X: (dx: number) => number): string => belt(c, X, 27.6)

/** A cloth surcoat over the body armour: open at the shoulders, falling past the waist behind. */
export function surcoat(c: Colors, X: (dx: number) => number, markSvg: (kind: string, cx: number, cy: number, r: number, fill: string) => string, markKind: string, phase: number): string {
  const cloth = c.shield ?? c.cloak
  const sw = 1.2 * Math.sin(phase * Math.PI * 2)
  const d = `M${f(X(-20))} 90 Q100 87 ${f(X(20))} 90 Q${f(X(28))} 104 ${f(X(28))} 120 Q${f(X(30) + sw)} 134 ${f(X(24) + sw)} 142 L100 136 L${f(X(-24) + sw)} 142 Q${f(X(-30) + sw)} 134 ${f(X(-28))} 120 Q${f(X(-28))} 104 ${f(X(-20))} 90 Z`
  let s = path(d, cloth, OUT, 1.2)
  s += line(`M${f(X(-12))} 100 Q${f(X(-15))} 118 ${f(X(-12) + sw)} 136 M${f(X(12))} 100 Q${f(X(15))} 118 ${f(X(12) + sw)} 136`, dark(cloth, 0.35), 1, 'opacity="0.6"')
  s += line(`M${f(X(-19))} 92 Q100 89 ${f(X(19))} 92`, light(cloth, 0.3), 1, 'opacity="0.6"')
  s += line(`M${f(X(-23) + sw)} 139.5 L100 133.5 L${f(X(23) + sw)} 139.5`, c.trim, 1.2, 'opacity="0.85"')
  if (markKind !== 'none') s += markSvg(markKind, 100, 131, 6, c.trim)
  return s
}

/** Mail sleeves over the arms (same lines as the arm drawing), with leather gloves. */
export function mailArm(id: string, c: Colors, sh: Pt, el: Pt, hand: Pt, w: number): string {
  const m1: Pt = [(sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2 - 2]
  const m2: Pt = [(el[0] + hand[0]) / 2, (el[1] + hand[1]) / 2]
  let s = path(taper([sh, m1, m1, el], w, w * 0.86), `url(#${id}ml)`, 'none', 0) + path(taper([el, m2, m2, hand], w * 0.86, w * 0.72), `url(#${id}ml)`, 'none', 0)
  // the sleeve's end, a band of brass rings at the wrist
  const t = 0.82
  const p: Pt = [el[0] + (hand[0] - el[0]) * t, el[1] + (hand[1] - el[1]) * t]
  const a = Math.atan2(hand[1] - el[1], hand[0] - el[0])
  const nx = -Math.sin(a) * w * 0.38
  const ny = Math.cos(a) * w * 0.38
  s += line(`M${f(p[0] + nx)} ${f(p[1] + ny)} L${f(p[0] - nx)} ${f(p[1] - ny)}`, c.trim, 1.4, 'stroke-dasharray="1 0.8"')
  return s
}

/** A mail coif round the head (under any cap or helm), open at the face. */
export function coif(c: Colors, id: string, hy: number): string {
  const d = `M84 ${hy - 2} Q83 ${hy - 16} 100 ${hy - 17} Q117 ${hy - 16} 116 ${hy - 2} Q117 ${hy + 14} 100 ${hy + 18} Q83 ${hy + 14} 84 ${hy - 2} Z`
  return (
    path(d, dark(c.armour, 0.1), OUT, 1.2) +
    path(d, `url(#${id}ml)`, 'none', 0) +
    path(`M91 ${hy - 13} Q100 ${hy - 18} 109 ${hy - 13} Q100 ${hy - 10} 91 ${hy - 13} Z`, `url(#${id}s)`, OUT, 0.8) +
    line(`M86 ${hy + 6} Q100 ${hy + 14} 114 ${hy + 6}`, light(c.armour, 0.3), 0.7, 'opacity="0.6"')
  )
}

void both
