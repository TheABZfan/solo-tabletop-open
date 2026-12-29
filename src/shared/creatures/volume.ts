/** Shading shared by the bigger drawn-by-hand creatures: a body lit from the upper left, soft light and shade on top. */

import { dark, f, light, type Drawn, type Pt } from './kit'
import type { Station } from './furKit'

/** A gradient across a body lying north to south, between x0 and x1. */
export const vol = (id: string, c: string, x0 = 60, x1 = 140): string =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x0}" y1="0" x2="${x1}" y2="14"><stop offset="0" stop-color="${dark(c, 0.42)}"/><stop offset="0.16" stop-color="${dark(c, 0.14)}"/><stop offset="0.4" stop-color="${light(c, 0.28)}"/><stop offset="0.6" stop-color="${c}"/><stop offset="0.86" stop-color="${dark(c, 0.3)}"/><stop offset="1" stop-color="${dark(c, 0.5)}"/></linearGradient>`

/** The gradients blot() paints with: "<id>l" is light, "<id>d" is shade. */
export const soft = (id: string): string =>
  `<radialGradient id="${id}l"><stop offset="0" stop-color="#fff4d8" stop-opacity="0.42"/><stop offset="1" stop-color="#fff4d8" stop-opacity="0"/></radialGradient><radialGradient id="${id}d"><stop offset="0" stop-color="#0b0806" stop-opacity="0.45"/><stop offset="1" stop-color="#0b0806" stop-opacity="0"/></radialGradient>`

/** A soft patch of light ('l') or shade ('d'). */
export const blot = (id: string, k: 'l' | 'd', x: number, y: number, rx: number, ry: number, o = 1): string =>
  `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="url(#${id}${k})" opacity="${o}"/>`

/** Stations down the midline from [y, half-width] pairs; sway moves the later ones sideways (a tail). */
export const mid = (p: [number, number, number?][], sway = 0): Station[] => p.map(([y, w, k]) => [100 + sway * (k ?? 0), y, w])

/** Dots along a line of points, big to small. */
export const dots = (pts: Pt[], r0: number, r1: number, fill: string, stroke: string): string =>
  pts.map((p, i) => `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(r0 + ((r1 - r0) * i) / Math.max(1, pts.length - 1))}" fill="${fill}" stroke="${stroke}" stroke-width="0.7"/>`).join('')

/** A drawing made bigger about the middle of its box (for figures drawn small in it). */
export const grow = (d: Drawn, k: number): Drawn => {
  const g = (s: string): string => `<g transform="translate(100 100) scale(${k}) translate(-100 -100)">${s}</g>`
  return { defs: d.defs, body: g(d.body), ...(d.under ? { under: g(d.under) } : {}), ...(d.shadow ? { shadow: g(d.shadow) } : {}) }
}
