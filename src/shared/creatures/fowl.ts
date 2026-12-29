/**
 * Birds on the ground or the water, wings folded, seen from above and facing north: ducks, geese, swans, hens,
 * cockerels, turkeys, peacocks, pigeons and songbirds. (Birds on the wing are drawBird in smallBeasts.ts.)
 * Original drawing code.
 */

import { OUT, both, dark, f, light, line, path, taper, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { at, furPoints, furStrokes, tube, type Station } from './furKit'
import { blot, dots, soft } from './volume'

export const FOWL_KINDS = ['duck', 'goose', 'swan', 'hen', 'rooster', 'turkey', 'peacock', 'pigeon', 'songbird', 'ostrich', 'heron', 'pelican', 'penguin', 'parrot'] as const
export type FowlKind = (typeof FOWL_KINDS)[number]

/** A gradient straight across, lit from the left: necks are too narrow for a slanted one. */
const vol = (id: string, c: string, x0: number, x1: number): string =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${f(x0)}" y1="0" x2="${f(x1)}" y2="0"><stop offset="0" stop-color="${dark(c, 0.3)}"/><stop offset="0.36" stop-color="${light(c, 0.25)}"/><stop offset="0.6" stop-color="${c}"/><stop offset="1" stop-color="${dark(c, 0.4)}"/></linearGradient>`

interface Shape {
  top: number // where the breast begins (y)
  len: number // breast to rump
  w: number // half-width at the wings
  head: number // the middle of the head (y)
  r: number // the head's half-width
  neck: number // the neck's half-width
  bill: 'flat' | 'point' // a duck's broad bill, a hen's beak
  billLen: number
  tail: 'point' | 'hen' | 'sickle' | 'fan' | 'train' | 'flat'
  /** Long tail feathers (a parrot's): how long, in body lengths. */
  trail?: number
  webbed?: boolean
  scale: number
}

const SHAPES: Record<FowlKind, Shape> = {
  duck: { top: 62, len: 90, w: 29, head: 52, r: 12, neck: 9.5, bill: 'flat', billLen: 17, tail: 'point', webbed: true, scale: 1.14 },
  goose: { top: 72, len: 92, w: 31, head: 34, r: 9.6, neck: 7.4, bill: 'flat', billLen: 13, tail: 'point', webbed: true, scale: 1.08 },
  swan: { top: 80, len: 94, w: 35, head: 30, r: 9, neck: 6.6, bill: 'flat', billLen: 14, tail: 'point', webbed: true, scale: 1.06 },
  hen: { top: 60, len: 74, w: 28, head: 51, r: 8.6, neck: 9.4, bill: 'point', billLen: 9, tail: 'hen', scale: 1.2 },
  rooster: { top: 62, len: 72, w: 26, head: 48, r: 8.8, neck: 10.5, bill: 'point', billLen: 9.5, tail: 'sickle', scale: 1.12 },
  turkey: { top: 66, len: 74, w: 33, head: 44, r: 7, neck: 5.8, bill: 'point', billLen: 9, tail: 'fan', scale: 1.06 },
  peacock: { top: 44, len: 56, w: 20, head: 27, r: 6.4, neck: 6.4, bill: 'point', billLen: 7.5, tail: 'train', scale: 1.04 },
  pigeon: { top: 62, len: 74, w: 22, head: 53, r: 9, neck: 9.4, bill: 'point', billLen: 8, tail: 'flat', scale: 1.24 },
  songbird: { top: 64, len: 62, w: 20, head: 56, r: 11, neck: 10.5, bill: 'point', billLen: 7.5, tail: 'flat', scale: 1.34 },
  ostrich: { top: 80, len: 76, w: 31, head: 27, r: 7, neck: 4.4, bill: 'flat', billLen: 10, tail: 'hen', scale: 1.06 },
  heron: { top: 86, len: 74, w: 20, head: 40, r: 6.4, neck: 4.4, bill: 'point', billLen: 27, tail: 'flat', trail: 0.26, scale: 1 },
  pelican: { top: 80, len: 80, w: 29, head: 52, r: 8.6, neck: 7.2, bill: 'flat', billLen: 36, tail: 'flat', trail: 0.22, webbed: true, scale: 1.08 },
  penguin: { top: 60, len: 82, w: 25, head: 49, r: 11.6, neck: 12, bill: 'point', billLen: 10, tail: 'flat', trail: 0.2, webbed: true, scale: 1.2 },
  parrot: { top: 56, len: 58, w: 18.5, head: 47, r: 11.6, neck: 10.6, bill: 'point', billLen: 8, tail: 'flat', trail: 1.05, scale: 1.2 }
}

/** One feather: root, direction (radians), length and half-width. */
function feather(p: Pt, a: number, len: number, w: number, fill: string, shaft = true): string {
  const [dx, dy] = [Math.cos(a), Math.sin(a)]
  const q = (k: number, s: number): string => `${f(p[0] + dx * len * k - dy * w * s)} ${f(p[1] + dy * len * k + dx * w * s)}`
  return (
    path(`M${q(0, 0.5)} Q${q(0.55, 1.15)} ${q(0.86, 0.7)} Q${q(1, 0.4)} ${q(1, 0)} Q${q(1, -0.4)} ${q(0.86, -0.7)} Q${q(0.55, -1.15)} ${q(0, -0.5)} Z`, fill, OUT, 0.6) +
    (shaft ? line(`M${q(0.1, 0)} L${q(0.9, 0)}`, light(fill, 0.3), 0.6, 'opacity="0.55"') : '')
  )
}

export function drawFowl(kind: FowlKind, c: Colors, o: Opts, phase: number): Drawn {
  const b = SHAPES[kind]
  const id = `fw${kind.slice(0, 3)}`
  const S = Math.PI / 2 // south, the way feathers lie
  const y = (u: number): number => b.top + b.len * u
  const bob = 1.6 * wave(phase)
  const wag = 0.05 * wave(phase, 0.3)
  const water = b.webbed === true
  let defs = vol(`${id}b`, c.body, 100 - b.w, 100 + b.w) + vol(`${id}n`, c.belly, 100 - b.w * 0.8, 100 + b.w * 0.8) + vol(`${id}h`, c.mark, 100 - b.r * 1.7, 100 + b.r * 1.7) + soft(id)

  // ---- feet, just showing either side
  const fy = y(0.52)
  const fx = 100 - b.w * 0.94
  const foot = water
    ? path(`M${f(fx + 5)} ${f(fy + 9)} L${f(fx - 8)} ${f(fy - 5)} Q${f(fx - 4)} ${f(fy - 5)} ${f(fx - 3)} ${f(fy - 9)} Q${f(fx)} ${f(fy - 6)} ${f(fx + 4)} ${f(fy - 9)} Z`, c.claw, OUT, 0.9)
    : line([[-7, -5], [-2, -9], [3, -8]].map(([dx, dy]) => `M${f(fx + 3)} ${f(fy + 4)} l${dx} ${dy}`).join(''), OUT, 3.4) + line([[-7, -5], [-2, -9], [3, -8]].map(([dx, dy]) => `M${f(fx + 3)} ${f(fy + 4)} l${dx} ${dy}`).join(''), dark(c.claw, 0.1), 1.8)
  const feet = kind === 'peacock' || kind === 'songbird' ? '' : both(foot)

  // ---- tail
  const ty = y(0.88)
  let tail = ''
  const fan = (n: number, spread: number, len: number, w: number, fill: (i: number) => string): string => {
    // the outer feathers first, the middle one on top
    const order = Array.from({ length: n }, (_, i) => i - (n - 1) / 2).sort((p, q) => Math.abs(q) - Math.abs(p))
    return order.map((i) => feather([100 + i * 1.2, ty], S - (i / ((n - 1) / 2)) * spread + wag, len * (1 - Math.abs(i) / n / 4), w, fill(i))).join('')
  }
  if (b.tail === 'point') tail = fan(7, 0.42, b.len * 0.28, 5, (i) => (i % 2 ? c.back : dark(c.back, 0.1)))
  else if (b.tail === 'flat') tail = fan(7, b.trail && b.trail > 1 ? 0.13 : 0.24, b.len * (b.trail ?? 0.5), 4.4, (i) => (i % 2 ? c.back : dark(c.back, 0.16)))
  else if (b.tail === 'hen') tail = fan(9, 0.5, 34, 5, (i) => (i % 2 ? dark(c.back, 0.2) : dark(c.back, 0.35)))
  else if (b.tail === 'sickle') {
    // a cockerel's long curved plumes, falling to both sides
    tail = fan(7, 0.3, 34, 4.6, () => dark(c.belly, 0.25))
    const sickle = (k: number): string => path(taper([[98, ty - 6], [92 - k * 4, ty + 22], [80 - k * 8, ty + 40 - k * 3], [70 - k * 9 + wag * 40, ty + 30 - k * 12]], 8, 1.4), k % 2 ? light(c.belly, 0.12) : c.belly, OUT, 0.9) + line(`M97 ${f(ty)} Q${f(90 - k * 4)} ${f(ty + 26)} ${f(78 - k * 8)} ${f(ty + 33 - k * 5)}`, light(c.belly, 0.45), 0.8, 'opacity="0.6"')
    tail += both(sickle(2) + sickle(1) + sickle(0))
  } else if (b.tail === 'fan') {
    // a turkey's spread fan, banded near its edge
    const n = 15
    for (const i of Array.from({ length: n }, (_, k) => k - 7).sort((p, q) => Math.abs(q) - Math.abs(p))) {
      const a = S - (i / 7) * 1.12 + wag
      tail += feather([100 + i * 1.6, ty - 14], a, 62, 7.4, i % 2 ? c.body : light(c.body, 0.1))
      const [bx, by] = [100 + i * 1.6 + Math.cos(a) * 52, ty - 14 + Math.sin(a) * 52]
      tail += line(`M${f(bx - Math.sin(a) * 5)} ${f(by + Math.cos(a) * 5)} L${f(bx + Math.sin(a) * 5)} ${f(by - Math.cos(a) * 5)}`, dark(c.back, 0.3), 5, 'stroke-linecap="butt"')
      const [ex, ey] = [100 + i * 1.6 + Math.cos(a) * 58, ty - 14 + Math.sin(a) * 58]
      tail += line(`M${f(ex - Math.sin(a) * 4)} ${f(ey + Math.cos(a) * 4)} L${f(ex + Math.sin(a) * 4)} ${f(ey - Math.cos(a) * 4)}`, light(c.belly, 0.4), 2.6, 'stroke-linecap="butt"')
    }
  } else {
    // a peacock's train, closed and trailing, with rows of eyes
    const train: Station[] = [[100, ty - 14, 11], [100, ty + 8, 18], [100 + wag * 40, ty + 40, 25], [100 + wag * 80, ty + 68, 27], [100 + wag * 110, ty + 80, 17], [100 + wag * 120, ty + 85, 5]]
    defs += vol(`${id}t`, c.nose, 74, 126)
    tail = path(tube(train, { jag: 1.6, seed: 4, from: 0.3, to: 1 }), `url(#${id}t)`, OUT, 1.2) + furStrokes(furPoints(train, 90, 6, { fan: 0.5 }), 9, light(c.nose, 0.35), 0.8, 0.5) + furStrokes(furPoints(train, 50, 8, { fan: 0.5 }), 9, dark(c.nose, 0.5), 0.9, 0.5)
    ;[[0.42, 3], [0.56, 4], [0.7, 5], [0.84, 4], [0.95, 3]].forEach(([u, n], row) => {
      for (let i = 0; i < n; i++) {
        const p = at(train, u, n === 1 ? 0 : (-1 + (2 * i) / (n - 1)) * 0.74)
        const k = 0.62 + row * 0.1
        tail += `<ellipse cx="${f(p[0])}" cy="${f(p[1])}" rx="${f(5 * k)}" ry="${f(6.4 * k)}" fill="#b88a3a" stroke="${dark(c.nose, 0.5)}" stroke-width="0.6"/><ellipse cx="${f(p[0])}" cy="${f(p[1] + 0.6)}" rx="${f(3.5 * k)}" ry="${f(4.4 * k)}" fill="#3ab0b8"/><ellipse cx="${f(p[0])}" cy="${f(p[1] + 1.2)}" rx="${f(2 * k)}" ry="${f(2.6 * k)}" fill="#1a2468"/>`
      }
    })
  }

  // ---- the body, then the folded wings over it
  const bodySt: Station[] = [[100, y(0), b.w * 0.3], [100, y(0.09), b.w * 0.66], [100, y(0.24), b.w * 0.93], [100, y(0.42), b.w], [100, y(0.62), b.w * 0.9], [100, y(0.8), b.w * 0.6], [100, y(0.94), b.w * 0.3], [100, y(1), b.w * 0.1]]
  const bodyD = tube(bodySt)
  defs += `<clipPath id="${id}c"><path d="${bodyD}"/></clipPath>`
  let body = path(bodyD, `url(#${id}b)`, OUT, 1.4)
  // the breast in its own colour, fading into the back
  body += `<g clip-path="url(#${id}c)"><path d="${tube([[100, y(-0.03), b.w * 0.6], [100, y(0.1), b.w], [100, y(0.22), b.w * 0.9], [100, y(0.3), b.w * 0.3]], { jag: 2, seed: 3, from: 0.4, to: 1 })}" fill="url(#${id}n)"/></g>`
  body += furStrokes(furPoints(bodySt, 40, 5, { from: 0.04, to: 0.5, fan: 0.9 }), 4, dark(c.body, 0.4), 0.7, 0.45)
  if (o.markings === 'spots' || o.markings === 'dots') body += dots(furPoints(bodySt, 26, 8, { from: 0.06, to: 0.4 }).map((p) => p.p), 1.5, 1.2, o.markings === 'dots' ? light(c.belly, 0.4) : dark(c.back, 0.35), 'none')
  const wingSt: Station[] = [[100 - b.w * 0.5, y(0.16), b.w * 0.14], [100 - b.w * 0.63, y(0.27), b.w * 0.37], [100 - b.w * 0.6, y(0.46), b.w * 0.42], [100 - b.w * 0.44, y(0.68), b.w * 0.32], [100 - b.w * 0.2, y(0.88), b.w * 0.16], [100 - b.w * 0.06, y(0.99), 1.2]]
  const wingD = tube(wingSt)
  let wing = path(wingD, `url(#${id}w)`, OUT, 1.2)
  defs += vol(`${id}w`, c.back, 100 - b.w * 1.05, 100 - b.w * 0.1)
  const long = b.len / 90
  // the long flight feathers lie together toward the tail; the short ones overlap them like tiles
  for (let i = 0; i < 4; i++) wing += feather(at(wingSt, 0.56 + i * 0.045, 0.62 - i * 0.42), S - 0.24 - i * 0.03, (31 - i * 2) * long, 3.4 * long + 0.6, dark(c.back, 0.3 - i * 0.05))
  // a wild duck's blue wing flash; a farm duck has none
  const flash = o.preset === 'speckled' ? '#2c5aa8' : o.preset === 'farm-white' || o.preset === 'black-hen' ? dark(c.back, 0.1) : c.nose
  const bar = kind === 'duck' || (kind === 'pigeon' && o.preset === 'pigeon')
  for (let row = 4; row >= 0; row--) {
    const u = 0.16 + row * 0.115
    const n = row === 0 ? 3 : 4
    const tint = row === 4 ? (kind === 'duck' ? flash : dark(c.back, 0.14)) : row === 3 && kind === 'pigeon' && o.preset === 'pigeon' ? dark(c.back, 0.55) : row > 2 ? dark(c.back, 0.08) : row > 0 ? c.back : light(c.back, 0.14)
    for (let i = 0; i < n; i++) wing += feather(at(wingSt, u, -0.72 + (i / (n - 1)) * 1.44), S - 0.12, 15 * long, 4.6 * long, o.markings === 'stripes' && row % 2 ? dark(c.back, 0.4) : o.markings === 'spots' && (i + row) % 2 ? (o.preset === 'farm-white' ? dark(c.back, 0.5) : light(c.back, 0.4)) : tint, row > 1)
    if (row === 4 && bar) wing += line(`M${at(wingSt, u + 0.16, -0.8).map(f).join(' ')} L${at(wingSt, u + 0.16, 0.8).map(f).join(' ')}`, kind === 'duck' ? '#f0ece0' : dark(c.back, 0.55), 1.8, 'opacity="0.9"')
  }
  const stir = 1.4 * wave(phase, 0.5)
  body += both(`<g transform="rotate(${f(stir)} ${f(100 - b.w * 0.5)} ${f(y(0.16))})">${wing}</g>`)
  body += blot(id, 'l', 100 - b.w * 0.45, y(0.34), b.w * 0.5, b.len * 0.2, 0.9) + blot(id, 'd', 100 + b.w * 0.7, y(0.5), b.w * 0.45, b.len * 0.32)
  // a drake's curled tail feathers
  if (kind === 'duck' && o.preset === 'mallard') body += line(`M99 ${f(y(0.93))} q-6 8 -1 11 M101 ${f(y(0.93))} q7 7 2 11`, OUT, 2.6) + line(`M99 ${f(y(0.93))} q-6 8 -1 11 M101 ${f(y(0.93))} q7 7 2 11`, dark(c.mark, 0.2), 1.3)

  // ---- neck and head, swaying a little on the end of it
  const hx = 100 + bob * (water ? 1 : 0.5)
  const hy = b.head + (water ? 0 : bob * 0.9)
  const base = y(0.13)
  const s = b.neck > 7.5 ? 0 : (base - hy) * 0.1 // a long neck lies in a slack S
  const neckSt: Station[] = [[hx, hy + b.r * 0.2, b.neck * 0.95], [hx + s, hy + (base - hy) * 0.35, b.neck], [100 - s * 0.7, hy + (base - hy) * 0.72, b.neck * 1.12], [100, base, b.neck * 1.5], [100, base + 7, b.neck * 0.7]]
  const hackle = kind === 'rooster'
  const R = b.r
  const neckD = tube(neckSt, hackle ? { jag: 2.6, seed: 5, from: 0.35, to: 1 } : {})
  const headD = tube([[hx, hy - R * 1.02, R * 0.4], [hx, hy - R * 0.55, R * 0.84], [hx, hy, R], [hx, hy + R * 0.6, R * 0.84], [hx, hy + R * 1.1, R * 0.5]])
  const fowl = kind === 'hen' || kind === 'rooster'
  const under = path(neckD, OUT, OUT, 2.4) + path(headD, OUT, OUT, 2.4) // one outline round both
  let neck = path(neckD, `url(#${id}h)`, 'none', 0)
  neck += furStrokes(furPoints(neckSt, hackle ? 40 : 22, 4, { fan: 0.6 }), hackle ? 8 : 4, dark(c.mark, 0.4), hackle ? 1 : 0.7, 0.45) + furStrokes(furPoints(neckSt, 14, 7, { fan: 0.6 }).filter((p) => p.v < 0.1), hackle ? 7 : 4, light(c.mark, 0.4), 0.8, 0.5)
  if (kind === 'duck' && o.preset === 'mallard') neck += line(`M${f(100 - b.neck * 1.15)} ${f(base - 6)} Q100 ${f(base - 1.5)} ${f(100 + b.neck * 1.15)} ${f(base - 6)}`, '#f4f0e6', 2.6)
  if (kind === 'pigeon' && o.preset === 'pigeon') neck += `<ellipse cx="96" cy="${f(base - 4)}" rx="6" ry="6" fill="${c.nose}" opacity="0.5"/>`
  let bill = ''
  if (b.bill === 'flat') {
    const by = hy - R * 0.7
    const L = b.billLen
    bill += path(`M${f(hx - R * 0.5)} ${f(by + 2)} Q${f(hx - R * 0.36)} ${f(by - L * 0.45)} ${f(hx - R * 0.5)} ${f(by - L * 0.72)} Q${f(hx - R * 0.42)} ${f(by - L)} ${f(hx)} ${f(by - L)} Q${f(hx + R * 0.42)} ${f(by - L)} ${f(hx + R * 0.5)} ${f(by - L * 0.72)} Q${f(hx + R * 0.36)} ${f(by - L * 0.45)} ${f(hx + R * 0.5)} ${f(by + 2)} Z`, c.claw, OUT, 1)
    bill += line(`M${f(hx)} ${f(by - 1)} L${f(hx)} ${f(by - L * 0.7)}`, light(c.claw, 0.45), 1.6, 'opacity="0.6"') + `<ellipse cx="${f(hx)}" cy="${f(by - L + 1.5)}" rx="1.6" ry="1.1" fill="${dark(c.claw, 0.45)}"/>` + [-1, 1].map((k) => `<ellipse cx="${f(hx + k * R * 0.2)}" cy="${f(by - L * 0.36)}" rx="0.7" ry="1.4" fill="${OUT}"/>`).join('')
  } else bill += path(`M${f(hx - R * 0.42)} ${f(hy - R * 0.72)} Q${f(hx - R * 0.2)} ${f(hy - R - b.billLen * 0.6)} ${f(hx)} ${f(hy - R * 0.8 - b.billLen)} Q${f(hx + R * 0.2)} ${f(hy - R - b.billLen * 0.6)} ${f(hx + R * 0.42)} ${f(hy - R * 0.72)} Z`, c.claw, OUT, 0.9) + line(`M${f(hx)} ${f(hy - R * 0.9)} L${f(hx)} ${f(hy - R * 0.8 - b.billLen + 2)}`, light(c.claw, 0.4), 0.8, 'opacity="0.7"')
  // wattles hang under the beak and show at its sides
  if (fowl) bill += [-1, 1].map((k) => `<ellipse cx="${f(hx + k * R * 0.42)}" cy="${f(hy - R * 1.08)}" rx="2.2" ry="${kind === 'rooster' ? 3.6 : 2.6}" fill="${c.nose}" stroke="${OUT}" stroke-width="0.6"/>`).join('')
  let crown = path(headD, `url(#${id}h)`, 'none', 0) + blot(id, 'l', hx - R * 0.3, hy - R * 0.1, R * 0.7, R * 0.8)
  if (fowl) {
    // the comb, a toothed ridge down the middle of the head
    const k = kind === 'rooster' ? 1.5 : 1
    const cy = hy - R * 0.9
    crown += path(`M${f(hx)} ${f(cy - 1)} ` + [0, 1, 2, 3].map((i) => `Q${f(hx - 3.4 * k)} ${f(cy + 1.4 + i * 3.4 * k)} ${f(hx - 1.4 * k)} ${f(cy + 3.4 + i * 3.4 * k)}`).join(' ') + ` L${f(hx)} ${f(cy + 5 + 10.2 * k)} L${f(hx + 1.4 * k)} ${f(cy + 3.4 + 10.2 * k)} ` + [3, 2, 1, 0].map((i) => `Q${f(hx + 3.4 * k)} ${f(cy + 1.4 + i * 3.4 * k)} ${f(hx + (i ? 1.4 * k : 0))} ${f(cy + (i ? i * 3.4 * k : -1))}`).join(' ') + ' Z', c.nose, OUT, 0.7) + line(`M${f(hx - 0.6)} ${f(cy + 2)} L${f(hx - 0.6)} ${f(cy + 3 + 9 * k)}`, light(c.nose, 0.4), 0.8, 'opacity="0.7"')
  } else if (kind === 'turkey') {
    // red caruncles about the neck, and the snood falling over the beak
    crown += line(`M${f(hx)} ${f(hy - R * 0.6)} Q${f(hx + 4)} ${f(hy - R * 1.3)} ${f(hx + 3)} ${f(hy - R - 8)}`, OUT, 4.4) + line(`M${f(hx)} ${f(hy - R * 0.6)} Q${f(hx + 4)} ${f(hy - R * 1.3)} ${f(hx + 3)} ${f(hy - R - 8)}`, c.nose, 3)
    crown += dots([[hx - 4.4, hy + 9], [hx + 4.6, hy + 10], [hx, hy + 12], [hx - 5, hy + 15], [hx + 5.4, hy + 16], [hx, hy + 18]], 2.9, 2.3, c.nose, OUT)
  } else if (kind === 'peacock') {
    // the crest: a little fan of pin feathers
    crown += [-2, -1, 0, 1, 2].map((i) => line(`M${f(hx)} ${f(hy + 1)} L${f(hx + i * 4)} ${f(hy + 11 - Math.abs(i))}`, OUT, 1) + `<circle cx="${f(hx + i * 4)}" cy="${f(hy + 11 - Math.abs(i))}" r="1.9" fill="${light(c.nose, 0.15)}" stroke="${OUT}" stroke-width="0.6"/>`).join('')
  }
  if (kind === 'heron' && o.preset !== 'stork' && o.preset !== 'flamingo') {
    // a heron's black plumes fall from its nape; a crane has a red cap
    if (o.preset === 'crane') crown += `<ellipse cx="${f(hx)}" cy="${f(hy - R * 0.2)}" rx="${f(R * 0.6)}" ry="${f(R * 0.6)}" fill="#c8322a"/>`
    else crown += both(line(`M97 ${f(hy - 2)} Q94 ${f(hy + 8)} 91 ${f(hy + 20)}`, OUT, 2.4)) + both(line(`M96 ${f(hy - 3)} Q93.6 ${f(hy + 2)} 95 ${f(hy + 6)}`, '#26262e', 2.8))
  } else if (kind === 'penguin') crown += both(path(taper([[hx - R * 0.75, hy - R * 0.1], [hx - R * 1.02, hy + R * 0.4], [hx - R * 0.95, hy + R * 0.9], [hx - R * 0.6, hy + R * 1.3]], 3, 5), c.nose, 'none', 0))
  else if (kind === 'parrot') crown += both(`<ellipse cx="${f(hx - R * 0.72)}" cy="${f(hy - R * 0.3)}" rx="3.4" ry="4.2" fill="${c.belly}"/>`)
  else if (kind === 'ostrich' && o.preset === 'axe-beak') bill += path(`M${f(hx - R * 0.9)} ${f(hy - R * 0.2)} Q${f(hx - R * 1.3)} ${f(hy - R * 1.7)} ${f(hx)} ${f(hy - R * 2.9)} Q${f(hx + R * 1.3)} ${f(hy - R * 1.7)} ${f(hx + R * 0.9)} ${f(hy - R * 0.2)} Z`, c.claw, OUT, 1.1) + line(`M${f(hx)} ${f(hy - R * 0.8)} L${f(hx)} ${f(hy - R * 2.6)}`, light(c.claw, 0.4), 1.4)
  // a dark mask at the root of a swan's bill
  if (kind === 'swan') crown += path(`M${f(hx - R * 0.6)} ${f(hy - R * 0.3)} L${f(hx - R * 0.5)} ${f(hy - R * 0.95)} Q${f(hx)} ${f(hy - R * 1.2)} ${f(hx + R * 0.5)} ${f(hy - R * 0.95)} L${f(hx + R * 0.6)} ${f(hy - R * 0.3)} Q${f(hx)} ${f(hy - R * 0.9)} ${f(hx - R * 0.6)} ${f(hy - R * 0.3)} Z`, '#1c1816', 'none', 0)
  const ec = o.glow === true ? '#ff6a1a' : c.eye
  const er = Math.max(1.5, R * 0.17)
  crown += [-1, 1].map((k) => `<ellipse cx="${f(hx + k * R * 0.74)}" cy="${f(hy - R * 0.32)}" rx="${f(er * 1.3)}" ry="${f(er * 1.4)}" fill="${OUT}"/><circle cx="${f(hx + k * R * 0.74)}" cy="${f(hy - R * 0.32)}" r="${f(er * 0.85)}" fill="${ec}"/><circle cx="${f(hx + k * R * 0.74)}" cy="${f(hy - R * 0.32)}" r="${f(er * 0.45)}" fill="${OUT}"/><circle cx="${f(hx + k * R * 0.74 - 0.5)}" cy="${f(hy - R * 0.32 - 0.6)}" r="0.5" fill="#fff"/>`).join('')

  const g = (x: string): string => `<g transform="translate(100 100) scale(${b.scale}) translate(-100 -100)">${x}</g>`
  const front = bill + under + neck + crown
  const outline = path(bodyD, OUT, OUT, 1.4) + both(path(wingD, OUT, OUT, 1.2))
  return { defs, body: g(feet + tail + body + front), shadow: g(feet + tail + outline + front) }
}
