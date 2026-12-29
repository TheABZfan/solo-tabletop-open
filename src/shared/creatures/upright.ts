/**
 * Puts a two-legged creature on its feet. The big bodies are drawn at full length, as they lie on the ground; seen
 * from straight above, someone standing shows the head on top of the shoulders, a back that falls away short behind
 * them, and no legs. Each helper does nothing while the creature lies on the ground (pose.ts).
 */

import { OUT, f, path, taper, type Drawn } from './kit'
import { isLying } from './pose'

const squash = (g: string, y: number, k: number): string => (g && !isLying() ? `<g transform="translate(0 ${(y * (1 - k)).toFixed(2)}) scale(1 ${k})">${g}</g>` : g)

/** The torso and what is on it: shortened behind the shoulders. */
export const backOf = (g: string, k = 0.62): string => squash(g, 82, k)
/** A robe, a cape or a long skirt: it hangs down, so only a rim of it shows behind. */
export const hangs = (g: string, k = 0.52): string => squash(g, 86, k)
/** Legs: under the body, out of sight. */
export const legsOf = (g: string): string => (isLying() ? g : '')
/** Moved toward the back by dy while standing (a tail that starts where the shortened back ends, a collar). */
export const moved = (g: string, dy: number): string => (g && !isLying() ? `<g transform="translate(0 ${dy})">${g}</g>` : g)
/** The head, drawn ahead of the shoulders: brought back over them, foreshortened, with its shade on the back below. `mid` is where its middle is drawn. */
export const headOn = (g: string, o: { drop?: number; mid?: number; r?: number; k?: number } = {}): string => {
  if (isLying()) return g
  const { drop = 24, mid = 64, r = 20, k = 0.84 } = o
  return `<ellipse cx="102" cy="${mid + drop + 5}" rx="${r + 1}" ry="${r}" fill="#0b0806" opacity="0.34"/><g transform="translate(0 ${(mid + drop - mid * k).toFixed(2)}) scale(1 ${k})">${g}</g>`
}
/** The whole figure moved to the middle of its base. */
export const centred = (d: Drawn, dy = 15): Drawn => {
  if (isLying()) return d
  const g = (s: string): string => `<g transform="translate(0 ${dy})">${s}</g>`
  return { ...d, body: g(d.body), ...(d.shadow ? { shadow: g(d.shadow) } : {}) }
}

/** A right hand of size k closed round a handle that runs up through 0,0: four fingers across it, one behind the other, the back of the hand and the thumb on the outer side. Drawn over the weapon. */
export function closedFist(fill: string, k: number): string {
  const finger = (i: number): string => { const y = -k * 0.72 + i * k * 0.47; const x0 = -k * [0.74, 0.86, 0.84, 0.7][i]; return `<rect x="${f(x0)}" y="${f(y - k * 0.27)}" width="${f(k * 0.7 - x0)}" height="${f(k * 0.54)}" rx="${f(k * 0.27)}" fill="${fill}" stroke="${OUT}" stroke-width="1.1"/>` }
  const back = path(`M${f(k * 0.28)} ${f(-k * 0.98)} Q${f(k * 1.2)} ${f(-k * 0.95)} ${f(k * 1.16)} ${f(k * 0.1)} Q${f(k * 1.1)} ${f(k * 1.02)} ${f(k * 0.3)} ${f(k * 0.98)} Q${f(k * 0.56)} 0 ${f(k * 0.28)} ${f(-k * 0.98)} Z`, fill, OUT, 1.3)
  const thumb = path(taper([[k * 0.8, -k * 0.5], [k * 0.5, -k * 1.02], [k * 0.05, -k * 1.12], [-k * 0.5, -k * 0.98]], k * 0.62, k * 0.42), fill, OUT, 1.2)
  return [3, 2, 1, 0].map(finger).join('') + back + thumb
}
