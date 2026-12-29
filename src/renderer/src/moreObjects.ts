import type { Graphics } from 'pixi.js'
import { INK, bar, box, disc, flame, lump, pal, planks, shade, shadow, slab, type Draw } from './objectKit'

/** More battlemap objects, seen from above like those in mapObjects.ts: round the origin, front down, w and h in pixels. */

const ink = { color: INK, width: 1.6, alpha: 0.9 }
const TAU = Math.PI * 2
const GOLD = 0xc9a43a
const PAPER = 0xe8dfcc

/** A cart's or a gun's wheel, seen from above: a thin dark tyre. */
const wheel = (g: Graphics, x: number, y: number, long: number, wide: number): void => {
  g.roundRect(x - wide / 2, y - long / 2, wide, long, 2).fill(shade(pal.woodD, 0.8)).stroke({ color: INK, width: 1.8 })
  g.rect(x - wide / 2 + 1.5, y - 2.5, wide - 3, 5).fill(pal.iron)
}
const barrelEnd = (g: Graphics, x: number, y: number, r: number): void => {
  disc(g, x, y, r, pal.wood)
  g.circle(x, y, r * 0.72).stroke({ color: pal.iron, width: 2 })
  g.moveTo(x - r * 0.6, y).lineTo(x + r * 0.6, y).stroke({ color: pal.woodD, width: 1.2 })
}
/** A leafy sprig: pairs of leaves along a bent stem. */
const frond = (g: Graphics, x: number, y: number, t: number, L: number, c: number, leaf = 0.2): void => {
  const at = (q: number): [number, number] => [x + Math.cos(t + q * 0.35) * L * q, y + Math.sin(t + q * 0.35) * L * q]
  for (let i = 2; i <= 9; i++) {
    const [a, b] = at(i / 9)
    const d = t + (i / 9) * 0.5
    const s = L * leaf * (1.15 - i / 10)
    for (const k of [-1, 1]) g.moveTo(a, b).lineTo(a + Math.cos(d + k * 0.95) * s, b + Math.sin(d + k * 0.95) * s)
  }
  g.stroke({ color: shade(c, 0.62), width: L * 0.09, cap: 'round' })
  for (let i = 2; i <= 9; i++) {
    const [a, b] = at(i / 9)
    const d = t + (i / 9) * 0.5
    const s = L * leaf * (1.05 - i / 10)
    for (const k of [-1, 1]) g.moveTo(a, b).lineTo(a + Math.cos(d + k * 0.95) * s, b + Math.sin(d + k * 0.95) * s)
  }
  g.stroke({ color: c, width: L * 0.05, cap: 'round' })
  g.moveTo(x, y).lineTo(...at(0.5)).lineTo(...at(1)).stroke({ color: shade(c, 1.3), width: Math.max(1, L * 0.035), cap: 'round' })
}
/** A broad crown of leaves, built of puffs lit from the top left. */
const crown = (g: Graphics, R: number, base: number, r: () => number, n = 10, puff = 0.36): void => {
  g.circle(R * 0.16, R * 0.2, R * 0.94).fill({ color: 0x000000, alpha: 0.28 })
  const at = Array.from({ length: n }, (_, i) => ({ t: (i / n) * TAU + r() * 0.3, d: R * (0.56 + r() * 0.08) }))
  for (const { t, d } of at) g.circle(Math.cos(t) * d, Math.sin(t) * d, R * puff).fill(shade(base, 0.8)).stroke({ color: shade(base, 0.5), width: 1.6, alpha: 0.7 })
  g.circle(0, 0, R * 0.62).fill(shade(base, 0.9))
  for (let i = 0; i < 26; i++) {
    const t = r() * TAU
    const d = R * Math.sqrt(r()) * 0.8
    const lit = Math.cos(t + 2.3) * d / R
    g.circle(Math.cos(t) * d, Math.sin(t) * d, R * (0.08 + r() * 0.09)).fill({ color: shade(base, 1.02 + lit * 0.38), alpha: 0.8 })
  }
}
/** Rough crossed boards nailed together. */
const spikeRow = (g: Graphics, w: number, h: number, n: number): void => {
  bar(g, -w / 2 + 4, 0, w / 2 - 4, 0, pal.woodD, h * 0.14)
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w * (i + 0.5)) / n
    for (const s of [-1, 1]) {
      const tip = h * 0.48 * s
      g.poly([x - 4 - s * 3, -tip * 0.55, x + 4 - s * 3, -tip * 0.55, x + s * 4, tip]).fill(pal.wood).stroke(ink)
      g.poly([x + s * 1, tip * 0.62, x + s * 6.4, tip * 0.62, x + s * 4, tip]).fill(0xe6cf9e)
    }
  }
}
const sack = (g: Graphics, x: number, y: number, r: number, c: number): void => {
  g.ellipse(x + 2, y + 3, r, r * 0.86).fill({ color: 0x000000, alpha: 0.3 })
  g.ellipse(x, y, r, r * 0.86).fill(c).stroke(ink)
  g.ellipse(x - r * 0.24, y - r * 0.24, r * 0.5, r * 0.36).fill({ color: shade(c, 1.25), alpha: 0.7 })
  disc(g, x + r * 0.1, y - r * 0.05, r * 0.2, shade(c, 0.75), 1)
}

export const MORE: Record<string, Draw> = {
  // ------------------------------------------------------------- rooms
  wardrobe: (g, w, h) => {
    shadow(g, w, h)
    box(g, w, h, pal.wood)
    g.rect(-w / 2 + 4, -h / 2 + 4, w - 8, h * 0.62).stroke({ color: pal.woodD, width: 1.6 })
    g.moveTo(0, -h / 2 + 4).lineTo(0, h / 2).stroke({ color: pal.woodD, width: 2 })
    for (const s of [-1, 1]) disc(g, s * 5, h / 2 - 3.5, 2.2, GOLD, 1)
  },
  cupboard: (g, w, h, { r }) => {
    shadow(g, w, h)
    box(g, w, h, pal.wood)
    for (let i = 0; i < 4; i++) disc(g, -w * 0.36 + i * w * 0.24, -h * 0.08 + (r() - 0.5) * h * 0.2, w * (0.07 + r() * 0.03), [0xb9a98a, 0x7a9aa8, 0xa8593a, 0xd8d0be][i], 1.2)
    g.moveTo(-w / 2 + 3, h * 0.3).lineTo(w / 2 - 3, h * 0.3).stroke({ color: pal.woodD, width: 1.6 })
  },
  'bunk-bed': (g, w, h, { color }) => {
    shadow(g, w, h, false, 1.4)
    box(g, w, h, pal.woodD)
    const c = color ?? 0x3f5f6e
    g.roundRect(-w / 2 + 6, -h * 0.24, w - 12, h * 0.7, 3).fill(c).stroke(ink)
    g.rect(-w / 2 + 6, -h * 0.16, w - 12, 5).fill(shade(c, 1.4))
    g.roundRect(-w / 2 + 8, -h / 2 + 7, w - 16, h * 0.17, 5).fill(PAPER).stroke({ color: INK, width: 1.2 })
    // The ladder at its foot, and a rail along the side.
    for (const s of [-1, 1]) bar(g, s * w * 0.16, h / 2 - 8, s * w * 0.16, h / 2 + 5, pal.woodL, 3)
    g.rect(-w * 0.16, h / 2 - 3, w * 0.32, 3).fill(pal.woodL)
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) slab(g, x * (w / 2 - 4), y * (h / 2 - 4), 7, 7, pal.woodL)
  },
  bathtub: (g, w, h) => {
    shadow(g, w, h, true)
    g.ellipse(0, 0, w / 2, h / 2).fill(pal.wood).stroke({ color: INK, width: 2 })
    g.ellipse(0, 0, w / 2 - 3, h / 2 - 3).stroke({ color: pal.iron, width: 2.4 })
    g.ellipse(0, 0, w / 2 - 7, h / 2 - 7).fill(0x5f9db3).stroke({ color: INK, width: 1.4 })
    for (const [x, y, q] of [[-0.12, -0.2, 0.12], [0.1, -0.1, 0.09], [-0.04, -0.28, 0.08], [0.12, 0.2, 0.07]]) g.circle(x * w, y * h, q * w).fill({ color: 0xeef7f9, alpha: 0.85 })
  },
  stove: (g, w, h, { broken }) => {
    shadow(g, w, h)
    box(g, w, h, shade(pal.iron, 0.85))
    disc(g, 0, -h * 0.28, w * 0.13, 0x201c1c)
    for (const s of [-1, 1]) {
      disc(g, s * w * 0.24, h * 0.06, w * 0.17, shade(pal.iron, 1.2))
      g.circle(s * w * 0.24, h * 0.06, w * 0.1).stroke({ color: INK, width: 1.4 })
    }
    g.roundRect(-w * 0.22, h / 2 - 6, w * 0.44, 5, 2).fill(broken ? 0x2a2624 : 0xff9a3c).stroke({ color: INK, width: 1.2 })
  },
  cauldron: (g, w, _h, { color, r, broken }) => {
    const R = w / 2
    for (let i = 0; i < 7; i++) {
      const t = (i / 7) * TAU + 0.3
      bar(g, Math.cos(t) * R * 0.5, Math.sin(t) * R * 0.5, Math.cos(t) * R * 0.98, Math.sin(t) * R * 0.98, pal.woodD, 5)
      if (!broken) flame(g, Math.cos(t + 0.4) * R * 0.84, Math.sin(t + 0.4) * R * 0.84, R * 0.14)
    }
    disc(g, 0, 0, R * 0.72, shade(pal.iron, 0.75), 2)
    g.circle(0, 0, R * 0.64).stroke({ color: shade(pal.iron, 1.5), width: 2 })
    const c = color ?? (broken ? 0x3a3a34 : 0x6f8f3a)
    g.circle(0, 0, R * 0.55).fill(shade(c, 0.85)).stroke({ color: INK, width: 1.2 })
    for (let i = 0; i < (broken ? 0 : 6); i++) {
      const t = r() * TAU
      const d = r() * R * 0.4
      g.circle(Math.cos(t) * d, Math.sin(t) * d, R * (0.05 + r() * 0.07)).fill({ color: shade(c, 1.5), alpha: 0.9 })
    }
  },
  candelabra: (g, w, _h, { broken }) => {
    const R = w / 2
    g.circle(2, 3, R * 0.5).fill({ color: 0x000000, alpha: 0.3 })
    disc(g, 0, 0, R * 0.3, GOLD)
    for (let i = 0; i < 5; i++) {
      const t = (i / 5) * TAU - Math.PI / 2
      bar(g, 0, 0, Math.cos(t) * R * 0.75, Math.sin(t) * R * 0.75, GOLD, 2.4)
    }
    for (let i = 0; i < 5; i++) {
      const t = (i / 5) * TAU - Math.PI / 2
      disc(g, Math.cos(t) * R * 0.78, Math.sin(t) * R * 0.78, R * 0.2, PAPER, 1.2)
      if (!broken) flame(g, Math.cos(t) * R * 0.78, Math.sin(t) * R * 0.78, R * 0.12)
    }
  },
  screen: (g, w, h, { color }) => {
    const c = color ?? 0x7a3a3a
    const p: [number, number][] = Array.from({ length: 5 }, (_, i) => [-w / 2 + (w * i) / 4, (i % 2 ? 1 : -1) * h * 0.32])
    g.poly(p.flatMap(([x, y]) => [x + 3, y + 4]), false).stroke({ color: 0x000000, width: 7, alpha: 0.28 })
    g.poly(p.flat(), false).stroke({ color: INK, width: 8, join: 'round' })
    g.poly(p.flat(), false).stroke({ color: c, width: 5, join: 'round' })
    for (const [x, y] of p) disc(g, x, y, 3.4, pal.woodL, 1.2)
  },
  mirror: (g, w, h) => {
    shadow(g, w, h)
    box(g, w, h, GOLD)
    g.roundRect(-w / 2 + 5, -h * 0.1, w - 10, h * 0.5, 2).fill(0xbfe0ea).stroke({ color: INK, width: 1.2 })
    g.moveTo(-w * 0.2, h * 0.32).lineTo(-w * 0.1, -h * 0.02).stroke({ color: 0xffffff, width: 2.5, alpha: 0.9 })
  },
  harp: (g, w, h) => {
    g.poly([-w * 0.4 + 3, h * 0.4 + 4, w * 0.4 + 3, h * 0.4 + 4, -w * 0.3 + 3, -h * 0.4 + 4]).fill({ color: 0x000000, alpha: 0.25 })
    for (let i = 1; i < 8; i++) g.moveTo(-w * 0.36 + w * 0.09 * i, h * 0.36).lineTo(-w * 0.33 + w * 0.045 * i, -h * 0.36 + h * 0.08 * i)
    g.stroke({ color: 0xf0e2b8, width: 1.2 })
    bar(g, -w * 0.38, h * 0.38, w * 0.4, h * 0.38, pal.woodL, 5)
    bar(g, -w * 0.38, h * 0.38, -w * 0.32, -h * 0.4, GOLD, 5)
    g.moveTo(-w * 0.32, -h * 0.4).quadraticCurveTo(w * 0.1, -h * 0.34, w * 0.4, h * 0.38).stroke({ color: INK, width: 8, cap: 'round' })
    g.moveTo(-w * 0.32, -h * 0.4).quadraticCurveTo(w * 0.1, -h * 0.34, w * 0.4, h * 0.38).stroke({ color: GOLD, width: 5, cap: 'round' })
  },
  organ: (g, w, h) => {
    shadow(g, w, h)
    box(g, w, h * 0.72, pal.wood)
    const n = 15
    for (let i = 0; i < n; i++) {
      const R = w * (0.018 + 0.016 * Math.abs((i - 7) / 7))
      disc(g, -w * 0.45 + (w * 0.9 * i) / (n - 1), -h * 0.24, R, 0xc7ccd4, 1.4)
      g.circle(-w * 0.45 + (w * 0.9 * i) / (n - 1), -h * 0.24, R * 0.5).fill(0x24242a)
    }
    slab(g, 0, h * 0.18, w * 0.5, h * 0.22, pal.woodD)
    g.rect(-w * 0.23, h * 0.13, w * 0.46, h * 0.13).fill(PAPER)
    for (let i = 1; i < 16; i++) g.rect(-w * 0.23 + (w * 0.46 * i) / 16 - 1.2, h * 0.13, 2.4, h * 0.07).fill(0x1c1814)
    slab(g, 0, h * 0.42, w * 0.3, h * 0.13, pal.woodL)
  },
  'keg-rack': (g, w, h) => {
    shadow(g, w, h)
    box(g, w, h, pal.woodD)
    const n = Math.max(2, Math.round(w / 40))
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / n
      const W = (w / n) * 0.8
      g.roundRect(x - W / 2, -h * 0.42, W, h * 0.8, W * 0.22).fill(pal.woodL).stroke({ color: INK, width: 1.8 })
      planks(g, x - W / 2, -h * 0.42, W, h * 0.8, pal.woodL, 5, 'y')
      for (const y of [-0.28, 0.2]) g.rect(x - W / 2, h * y, W, 3).fill(pal.iron)
      disc(g, x, h * 0.4, 3, GOLD, 1.2)
    }
  },
  sacks: (g, w, h) => {
    const c = 0xa58e62
    for (const [x, y, q] of [[-0.22, 0.12, 0.25], [0.22, 0.14, 0.24], [0.02, -0.2, 0.26]]) sack(g, x * w, y * h, q * w, shade(c, 0.9 + q * 0.5))
  },
  baskets: (g, w, h, { r }) => {
    const goods = [0xb8402e, 0x7a9a3a, 0xd8a03a]
    ;[[-0.24, -0.16, 0.24], [0.24, -0.1, 0.22], [-0.02, 0.26, 0.22]].forEach(([x, y, q], i) => {
      const R = q * w
      g.circle(x * w + 2, y * h + 3, R).fill({ color: 0x000000, alpha: 0.3 })
      disc(g, x * w, y * h, R, 0xa8824a)
      g.circle(x * w, y * h, R * 0.8).fill(0x4a3420)
      for (let k = 0; k < 9; k++) {
        const t = r() * TAU
        const d = R * 0.58 * Math.sqrt(r())
        g.circle(x * w + Math.cos(t) * d, y * h + Math.sin(t) * d, R * 0.2).fill(shade(goods[i], 0.85 + r() * 0.35)).stroke({ color: INK, width: 0.8, alpha: 0.7 })
      }
    })
  },
  pots: (g, w, h, { color }) => {
    const c = color ?? 0xa8643f
    ;[[-0.24, 0.06, 0.25], [0.22, -0.16, 0.22], [0.2, 0.28, 0.17], [-0.1, -0.32, 0.14]].forEach(([x, y, q], i) => {
      const R = q * w
      g.circle(x * w + 2, y * h + 3, R).fill({ color: 0x000000, alpha: 0.3 })
      disc(g, x * w, y * h, R, shade(c, 0.9 + i * 0.08))
      g.circle(x * w, y * h, R * 0.72).stroke({ color: shade(c, 0.6), width: 1.6 })
      disc(g, x * w, y * h, R * 0.45, shade(c, 1.2), 1.2)
      g.circle(x * w, y * h, R * 0.3).fill(0x1c120c)
    })
  },
  'potted-plant': (g, w, _h, { color, r }) => {
    const R = w / 2
    g.circle(2, 3, R * 0.6).fill({ color: 0x000000, alpha: 0.3 })
    disc(g, 0, 0, R * 0.55, 0xa8643f)
    const c = color ?? 0x4f8238
    for (let i = 0; i < 9; i++) {
      const t = (i / 9) * TAU + r() * 0.4
      const L = R * (0.72 + r() * 0.26)
      g.poly([0, 0, Math.cos(t - 0.3) * L * 0.6, Math.sin(t - 0.3) * L * 0.6, Math.cos(t) * L, Math.sin(t) * L, Math.cos(t + 0.3) * L * 0.6, Math.sin(t + 0.3) * L * 0.6]).fill(shade(c, 0.8 + r() * 0.5)).stroke({ color: shade(c, 0.4), width: 1 })
    }
  },
  banner: (g, w, h, { color }) => {
    const c = color ?? 0x7a2430
    g.rect(-w * 0.42 + 2, 0, w * 0.84, h * 0.6).fill({ color: 0x000000, alpha: 0.3 })
    g.rect(-w * 0.42, -h * 0.2, w * 0.84, h * 0.62).fill(c).stroke(ink)
    for (let i = 1; i < 6; i++) g.moveTo(-w * 0.42 + w * 0.14 * i, -h * 0.2).lineTo(-w * 0.42 + w * 0.14 * i, h * 0.42)
    g.stroke({ color: shade(c, 0.7), width: 1.6 })
    g.rect(-w * 0.42, h * 0.3, w * 0.84, 2).fill(GOLD)
    bar(g, -w / 2 + 2, -h * 0.2, w / 2 - 2, -h * 0.2, pal.woodL, 3)
    for (const s of [-1, 1]) disc(g, s * (w / 2 - 2), -h * 0.2, 3, GOLD, 1)
  },
  lectern: (g, w, h) => {
    shadow(g, w, h)
    box(g, w, h, pal.wood)
    for (const s of [-1, 1]) {
      g.poly([0, -h * 0.28, s * w * 0.4, -h * 0.34, s * w * 0.4, h * 0.26, 0, h * 0.32]).fill(PAPER).stroke({ color: INK, width: 1.2 })
      for (let i = 0; i < 5; i++) g.moveTo(s * w * 0.06, -h * 0.18 + i * h * 0.1).lineTo(s * w * 0.34, -h * 0.21 + i * h * 0.1)
    }
    g.stroke({ color: 0x6a5a48, width: 1.1 })
    g.rect(-1.5, h * 0.2, 3, h * 0.28).fill(0xa02c2c)
  },
  pew: (g, w, h) => {
    shadow(g, w, h, false, 0.7)
    box(g, w, h, pal.wood, 2)
    g.rect(-w / 2 + 1, h * 0.18, w - 2, h * 0.32).fill(pal.woodD).stroke({ color: INK, width: 1.4 })
    for (const s of [-1, 1]) slab(g, s * (w / 2 - 3), 0, 7, h, pal.woodL)
  },
  gong: (g, w, h) => {
    shadow(g, w, h)
    bar(g, -w / 2 + 4, 0, w / 2 - 4, 0, pal.woodD, h * 0.24)
    g.ellipse(0, h * 0.1, w * 0.34, h * 0.32).fill(GOLD).stroke({ color: INK, width: 1.8 })
    g.ellipse(0, h * 0.06, w * 0.24, h * 0.18).fill(shade(GOLD, 1.35))
    for (const s of [-1, 1]) slab(g, s * (w / 2 - 5), 0, 9, h * 0.8, pal.wood)
  },
  bell: (g, w, _h, { color }) => {
    const R = w / 2
    const c = color ?? 0xb08a3c
    g.circle(R * 0.1, R * 0.16, R * 0.94).fill({ color: 0x000000, alpha: 0.3 })
    for (const [q, k] of [[0.94, 0.62], [0.84, 0.95], [0.62, 1.1], [0.42, 1.25]]) g.circle(0, 0, R * q).fill(shade(c, k)).stroke({ color: shade(c, 0.4), width: 1.4 })
    g.arc(0, 0, R * 0.73, 3.4, 4.7).stroke({ color: shade(c, 1.7), width: R * 0.08, alpha: 0.8, cap: 'round' })
    slab(g, 0, 0, R * 0.62, R * 0.18, pal.iron)
  },

  // ------------------------------------------------------------- work
  workbench: (g, w, h) => {
    shadow(g, w, h)
    box(g, w, h, pal.wood)
    planks(g, -w / 2, -h / 2, w, h, pal.wood, 3, 'x')
    slab(g, w * 0.4, h * 0.12, w * 0.1, h * 0.5, pal.iron)
    bar(g, -w * 0.38, h * 0.18, -w * 0.2, -h * 0.16, pal.woodL, 3)
    slab(g, -w * 0.19, -h * 0.18, 12, 7, pal.iron)
    g.poly([-w * 0.08, h * 0.24, w * 0.16, h * 0.1, w * 0.18, h * 0.24, -w * 0.06, h * 0.32]).fill(0xc7ccd4).stroke({ color: INK, width: 1.2 })
    slab(g, w * 0.2, h * 0.17, 9, 12, pal.woodL)
    g.rect(w * 0.02, -h * 0.34, w * 0.24, h * 0.18).fill(0xd8b888).stroke({ color: INK, width: 1 })
  },
  forge: (g, w, h, { r }) => {
    shadow(g, w, h)
    box(g, w, h, pal.stone)
    for (let i = 1; i < 6; i++) g.moveTo(-w / 2 + (w * i) / 6, -h / 2 + 2).lineTo(-w / 2 + (w * i) / 6, h / 2 - 2)
    for (const y of [-0.17, 0.17]) g.moveTo(-w / 2 + 2, h * y).lineTo(w / 2 - 2, h * y)
    g.stroke({ color: pal.stoneD, width: 1.6 })
    g.roundRect(-w * 0.4, -h * 0.34, w * 0.5, h * 0.64, 5).fill(0x1c1210).stroke({ color: INK, width: 2 })
    for (let i = 0; i < 26; i++) g.circle(-w * 0.15 + (r() - 0.5) * w * 0.4, -h * 0.02 + (r() - 0.5) * h * 0.48, 2 + r() * 4).fill([0xff6a1a, 0xffa63a, 0x7a2a12, 0xffd060][Math.floor(r() * 4)])
    // The bellows.
    g.poly([w * 0.12, 0, w * 0.44, -h * 0.26, w * 0.48, 0, w * 0.44, h * 0.26]).fill(0x7a4a2a).stroke({ color: INK, width: 1.8 })
    for (const q of [0.24, 0.32, 0.4]) g.moveTo(w * q, -h * 0.2 * (q / 0.4)).lineTo(w * q, h * 0.2 * (q / 0.4))
    g.stroke({ color: 0x4a2a16, width: 1.6 })
  },
  kiln: (g, w, h, { color }) => {
    const R = Math.min(w, h) / 2
    const c = color ?? 0xa3694a
    g.circle(R * 0.1, R * 0.14, R * 0.94).fill({ color: 0x000000, alpha: 0.3 })
    for (const [q, k] of [[0.94, 0.75], [0.76, 0.92], [0.56, 1.05], [0.36, 1.18]]) {
      g.circle(0, 0, R * q).fill(shade(c, k)).stroke({ color: shade(c, 0.5), width: 1.4 })
      const n = Math.round(q * 18)
      for (let i = 0; i < n; i++) {
        const t = (i / n) * TAU + q * 5
        g.moveTo(Math.cos(t) * R * (q - 0.17), Math.sin(t) * R * (q - 0.17)).lineTo(Math.cos(t) * R * q, Math.sin(t) * R * q)
      }
      g.stroke({ color: shade(c, 0.6), width: 1.2 })
    }
    disc(g, 0, 0, R * 0.17, 0x2a1a14)
    g.roundRect(-R * 0.24, R * 0.62, R * 0.48, R * 0.36, 4).fill(0x1c0f0a).stroke({ color: INK, width: 1.6 })
    flame(g, 0, R * 0.84, R * 0.15)
  },
  grindstone: (g, w, h) => {
    shadow(g, w, h)
    for (const s of [-1, 1]) bar(g, -w * 0.4, s * h * 0.34, w * 0.4, s * h * 0.34, pal.wood, 5)
    for (const x of [-0.36, 0.36]) bar(g, x * w, -h * 0.34, x * w, h * 0.34, pal.woodD, 4)
    slab(g, 0, 0, w * 0.72, h * 0.28, pal.stoneL, 3)
    bar(g, 0, -h * 0.46, 0, h * 0.46, pal.iron, 3)
    bar(g, 0, h * 0.46, w * 0.18, h * 0.46, pal.iron, 3)
  },
  loom: (g, w, h, { color }) => {
    shadow(g, w, h)
    const c = color ?? 0x9a4a4a
    g.rect(-w * 0.4, -h * 0.42, w * 0.8, h * 0.84).fill(0xe0d4b8)
    for (let i = 1; i < 16; i++) g.moveTo(-w * 0.4 + (w * 0.8 * i) / 16, -h * 0.42).lineTo(-w * 0.4 + (w * 0.8 * i) / 16, h * 0.42)
    g.stroke({ color: 0xa89a78, width: 1 })
    g.rect(-w * 0.4, h * 0.06, w * 0.8, h * 0.36).fill(c)
    for (let i = 0; i < 4; i++) g.rect(-w * 0.4, h * (0.1 + i * 0.08), w * 0.8, 2).fill(shade(c, i % 2 ? 1.5 : 0.6))
    for (const s of [-1, 1]) {
      bar(g, s * w * 0.44, -h * 0.46, s * w * 0.44, h * 0.46, pal.wood, 6)
      bar(g, -w * 0.44, s * h * 0.44, w * 0.44, s * h * 0.44, pal.woodL, 5)
    }
    bar(g, -w * 0.44, 0, w * 0.44, 0, pal.woodD, 4)
  },
  'alchemy-table': (g, w, h, { r }) => {
    shadow(g, w, h)
    box(g, w, h, pal.wood)
    const c = [0x6ac46a, 0x9a5ac8, 0xd8604a, 0x4aa8d8, 0xe0c040]
    for (let i = 0; i < 7; i++) {
      const [x, y, R] = [-w * 0.4 + (w * 0.8 * i) / 6, (i % 2 ? 0.16 : -0.18) * h + (r() - 0.5) * 6, w * (0.03 + r() * 0.03)]
      disc(g, x, y, R, c[i % 5], 1.4)
      g.circle(x - R * 0.3, y - R * 0.3, R * 0.3).fill({ color: 0xffffff, alpha: 0.8 })
      disc(g, x + R * 0.8, y - R * 0.8, R * 0.32, 0xd8e6ea, 1)
    }
    g.moveTo(-w * 0.13, -h * 0.16).quadraticCurveTo(0, h * 0.34, w * 0.14, h * 0.14).stroke({ color: 0xd8e6ea, width: 2.4 })
    g.rect(w * 0.22, h * 0.06, w * 0.16, h * 0.26).fill(PAPER).stroke({ color: INK, width: 1 })
  },
  gears: (g, w, h) => {
    const cog = (x: number, y: number, R: number, n: number, c: number): void => {
      const pts: number[] = []
      for (let i = 0; i < n * 4; i++) {
        const t = (i / (n * 4)) * TAU
        const q = i % 4 < 2 ? R : R * 0.82
        pts.push(x + Math.cos(t) * q, y + Math.sin(t) * q)
      }
      g.poly(pts.map((v) => v + 3)).fill({ color: 0x000000, alpha: 0.3 })
      g.poly(pts).fill(c).stroke({ color: INK, width: 1.8 })
      g.circle(x, y, R * 0.62).stroke({ color: shade(c, 0.6), width: 2 })
      for (let i = 0; i < 5; i++) {
        const t = (i / 5) * TAU
        g.circle(x + Math.cos(t) * R * 0.42, y + Math.sin(t) * R * 0.42, R * 0.13).fill(shade(c, 0.35))
      }
      disc(g, x, y, R * 0.16, shade(c, 1.4))
    }
    cog(-w * 0.12, h * 0.1, w * 0.36, 14, 0xa07a3a)
    cog(w * 0.28, -h * 0.26, w * 0.21, 9, pal.iron)
  },
  lever: (g, w, h, { open }) => {
    shadow(g, w * 0.8, h)
    slab(g, 0, 0, w * 0.7, h, pal.stone, 3)
    g.roundRect(-3, -h * 0.36, 6, h * 0.72, 3).fill(0x16120e)
    const y = open ? h * 0.42 : -h * 0.42
    bar(g, 0, 0, 0, y, pal.iron, 4)
    disc(g, 0, y, 5, 0xa8322a)
  },

  // ------------------------------------------------------------- war and justice
  ballista: (g, w, h) => {
    shadow(g, w * 0.5, h * 0.8)
    for (const s of [-1, 1]) bar(g, 0, h * 0.1, s * w * 0.36, h * 0.44, pal.woodD, 8)
    slab(g, 0, h * 0.02, w * 0.17, h * 0.9, pal.wood)
    for (const s of [-1, 1]) {
      g.moveTo(s * w * 0.08, -h * 0.24).quadraticCurveTo(s * w * 0.34, -h * 0.34, s * w * 0.46, -h * 0.1).stroke({ color: INK, width: 11, cap: 'round' })
      g.moveTo(s * w * 0.08, -h * 0.24).quadraticCurveTo(s * w * 0.34, -h * 0.34, s * w * 0.46, -h * 0.1).stroke({ color: pal.woodL, width: 7.5, cap: 'round' })
      g.moveTo(s * w * 0.46, -h * 0.1).lineTo(0, h * 0.2).stroke({ color: 0xe0d4b8, width: 2 })
    }
    slab(g, 0, -h * 0.24, w * 0.26, h * 0.1, pal.iron)
    bar(g, 0, h * 0.2, 0, -h * 0.42, pal.woodL, 3.4)
    g.poly([-6, -h * 0.4, 6, -h * 0.4, 0, -h * 0.5]).fill(0xc7ccd4).stroke({ color: INK, width: 1.4 })
    bar(g, -w * 0.15, h * 0.36, w * 0.15, h * 0.36, pal.iron, 4)
  },
  catapult: (g, w, h) => {
    shadow(g, w * 0.8, h * 0.9)
    for (const s of [-1, 1]) {
      bar(g, s * w * 0.32, -h * 0.4, s * w * 0.32, h * 0.42, pal.wood, 9)
      for (const y of [-0.3, 0.3]) wheel(g, s * w * 0.44, h * y, h * 0.17, 8)
    }
    for (const y of [-0.36, -0.06, 0.38]) bar(g, -w * 0.32, h * y, w * 0.32, h * y, pal.woodD, 7)
    slab(g, 0, -h * 0.06, w * 0.2, h * 0.09, 0xb09a6a)
    bar(g, 0, -h * 0.06, 0, h * 0.34, pal.woodL, 6)
    disc(g, 0, h * 0.36, w * 0.15, pal.woodD, 2)
    disc(g, 0, h * 0.36, w * 0.1, pal.rockL, 1.6)
  },
  cannon: (g, w, h) => {
    shadow(g, w * 0.8, h * 0.8)
    slab(g, 0, h * 0.18, w * 0.5, h * 0.5, pal.wood)
    for (const s of [-1, 1]) for (const y of [0, 0.34]) wheel(g, s * w * 0.34, h * y, h * 0.14, 8)
    const c = shade(pal.iron, 0.8)
    g.poly([-w * 0.17, h * 0.34, w * 0.17, h * 0.34, w * 0.12, -h * 0.44, -w * 0.12, -h * 0.44]).fill(c).stroke({ color: INK, width: 2 })
    g.moveTo(-w * 0.07, h * 0.3).lineTo(-w * 0.05, -h * 0.4).stroke({ color: shade(c, 1.8), width: 3, alpha: 0.7 })
    for (const [y, q] of [[0.3, 0.19], [0.06, 0.17], [-0.4, 0.15]]) slab(g, 0, h * y, w * q * 2, 6, shade(c, 1.3))
    disc(g, 0, h * 0.39, w * 0.07, c)
  },
  ram: (g, w, h) => {
    shadow(g, w * 0.8, h * 0.8)
    for (const s of [-1, 1]) {
      bar(g, s * w * 0.34, -h * 0.3, s * w * 0.34, h * 0.36, pal.wood, 8)
      for (const y of [-0.2, 0.26]) wheel(g, s * w * 0.45, h * y, h * 0.15, 8)
    }
    for (const y of [-0.24, 0.3]) bar(g, -w * 0.34, h * y, w * 0.34, h * y, pal.woodD, 6)
    bar(g, 0, h * 0.42, 0, -h * 0.36, pal.woodL, w * 0.2)
    for (const y of [-0.14, 0.12, 0.34]) slab(g, 0, h * y, w * 0.25, 5, pal.iron)
    g.poly([-w * 0.16, -h * 0.34, w * 0.16, -h * 0.34, w * 0.1, -h * 0.49, -w * 0.1, -h * 0.49]).fill(pal.iron).stroke({ color: INK, width: 2 })
  },
  barricade: (g, w, h, { r }) => {
    shadow(g, w, h * 0.7)
    for (let i = 0; i < 9; i++) {
      const x = -w * 0.38 + r() * w * 0.76
      const t = (r() - 0.5) * 1.1
      const L = w * (0.2 + r() * 0.16)
      const y = (r() - 0.5) * h * 0.55
      bar(g, x - Math.cos(t) * L, y - Math.sin(t) * h * 0.4, x + Math.cos(t) * L, y + Math.sin(t) * h * 0.4, shade(pal.wood, 0.75 + r() * 0.6), 6 + r() * 4)
    }
    slab(g, -w * 0.28, h * 0.08, h * 0.5, h * 0.46, pal.woodL)
    barrelEnd(g, w * 0.26, -h * 0.05, h * 0.28)
    for (const x of [-0.42, 0.05, 0.42]) g.poly([w * x - 4, h * 0.1, w * x + 4, h * 0.1, w * x + 2, h * 0.52]).fill(0xd8bd8a).stroke(ink)
  },
  sandbags: (g, w, h) => {
    shadow(g, w, h)
    const c = 0xb09a6c
    for (const [row, off] of [[0.2, 0], [-0.2, 0.5], [0, 0.25]] as const) {
      const n = Math.max(2, Math.round(w / (h * 1.05)))
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + (w * (i + 0.5 + off * 0.4 - 0.1)) / n
        g.roundRect(x - (w / n) * 0.48, h * row - h * 0.24, (w / n) * 0.96, h * 0.48, h * 0.2).fill(shade(c, 0.85 + ((i * 7 + row * 10) % 3) * 0.08)).stroke(ink)
        g.moveTo(x - (w / n) * 0.3, h * row - h * 0.1).lineTo(x + (w / n) * 0.2, h * row - h * 0.12).stroke({ color: shade(c, 1.3), width: 2, alpha: 0.7, cap: 'round' })
      }
    }
  },
  spikes: (g, w, h) => {
    shadow(g, w, h * 0.5)
    spikeRow(g, w, h, Math.max(3, Math.round(w / 17)))
  },
  target: (g, w, h) => {
    for (const s of [-1, 1]) bar(g, s * w * 0.3, -h * 0.46, s * w * 0.2, h * 0.2, pal.woodD, 4)
    shadow(g, w, h * 0.5)
    g.roundRect(-w / 2, -h * 0.12, w, h * 0.5, 4).fill(0xc9a85c).stroke({ color: INK, width: 2 })
    for (const [q, c] of [[0.84, 0xe8dfcc], [0.6, 0x3a6a9a], [0.38, 0xb8322a], [0.16, 0xe0c040]] as const) g.rect((-w * q) / 2, h * 0.24, w * q, h * 0.15).fill(c)
    for (const x of [-0.12, 0.16]) bar(g, w * x, h * 0.34, w * x * 1.4, h * 0.56, pal.woodL, 2)
  },
  gallows: (g, w, h) => {
    shadow(g, w, h)
    box(g, w, h, pal.wood)
    planks(g, -w / 2, -h / 2, w, h, pal.wood, 6, 'y')
    g.rect(-w * 0.02, -h * 0.16, w * 0.34, h * 0.4).stroke({ color: 0x1c120a, width: 2.4 })
    slab(g, -w * 0.36, 0, 12, 12, pal.woodD)
    bar(g, -w * 0.36, 0, w * 0.2, 0, pal.woodD, 8)
    g.ellipse(w * 0.15, h * 0.05, 7, 9).stroke({ color: 0xd8c08a, width: 3 })
  },
  stocks: (g, w, h) => {
    shadow(g, w, h)
    for (const s of [-1, 1]) slab(g, s * w * 0.44, 0, 9, h, pal.woodD)
    slab(g, 0, 0, w * 0.9, h * 0.44, pal.woodL)
    g.moveTo(-w * 0.45, 0).lineTo(w * 0.45, 0).stroke({ color: INK, width: 1.4 })
    for (const [x, q] of [[-0.25, 0.07], [0, 0.11], [0.25, 0.07]]) g.circle(w * x, 0, h * q * 1.4).fill(0x1c120a)
  },
  rack: (g, w, h) => {
    shadow(g, w, h)
    for (const s of [-1, 1]) bar(g, s * w * 0.42, -h * 0.46, s * w * 0.42, h * 0.46, pal.wood, 7)
    slab(g, 0, 0, w * 0.6, h * 0.66, pal.woodL)
    planks(g, -w * 0.3, -h * 0.33, w * 0.6, h * 0.66, pal.woodL, 4, 'y')
    for (const s of [-1, 1]) {
      bar(g, -w * 0.46, s * h * 0.42, w * 0.46, s * h * 0.42, pal.woodD, 9)
      for (const x of [-0.2, 0.2]) {
        g.moveTo(w * x, s * h * 0.42).lineTo(w * x * 0.8, s * h * 0.24).stroke({ color: 0xd8c08a, width: 2.4 })
        slab(g, w * x * 0.8, s * h * 0.23, 8, 5, pal.iron)
      }
    }
    bar(g, w * 0.46, h * 0.42, w * 0.6, h * 0.36, pal.iron, 3)
  },

  // ------------------------------------------------------------- holy, magic and old stones
  obelisk: (g, w, _h, { color }) => {
    const c = color ?? pal.stone
    const R = w / 2
    shadow(g, w * 0.92, w * 0.92, false, 1.6)
    slab(g, 0, 0, w * 0.94, w * 0.94, shade(c, 0.8))
    const q = R * 0.72
    for (const [a, k] of [[0, 1.3], [1, 0.75], [2, 0.6], [3, 1.05]]) {
      const t = -Math.PI * 0.75 + (a * Math.PI) / 2
      g.poly([0, 0, Math.cos(t) * q * 1.41, Math.sin(t) * q * 1.41, Math.cos(t + Math.PI / 2) * q * 1.41, Math.sin(t + Math.PI / 2) * q * 1.41]).fill(shade(c, k)).stroke({ color: INK, width: 1.3, alpha: 0.7 })
    }
    for (let i = 0; i < 3; i++) g.moveTo(-R * 0.16, R * (0.34 + i * 0.13)).lineTo(R * 0.16, R * (0.34 + i * 0.13))
    g.stroke({ color: shade(c, 1.5), width: 2 })
  },
  'standing-stone': (g, w, h, { color, r }) => {
    const c = color ?? pal.rock
    lump(g, 0, 0, w * 0.47, h * 0.47, c, r)
    for (let i = 0; i < 5; i++) g.circle((r() - 0.5) * w * 0.7, (r() - 0.3) * h * 0.6, 2 + r() * 4).fill({ color: 0x6a7f3f, alpha: 0.75 })
    g.moveTo(-w * 0.12, h * 0.08).lineTo(0, -h * 0.12).lineTo(w * 0.1, h * 0.1).moveTo(0, -h * 0.12).lineTo(0, h * 0.18).stroke({ color: shade(c, 0.45), width: 2.4 })
  },
  shrine: (g, w, h, { color }) => {
    shadow(g, w, h)
    box(g, w, h, pal.stoneD)
    slab(g, 0, -h * 0.14, w * 0.8, h * 0.6, pal.stone)
    disc(g, 0, -h * 0.18, w * 0.15, color ?? GOLD)
    g.circle(0, -h * 0.18, w * 0.08).fill(shade(color ?? GOLD, 1.5))
    for (const x of [-0.32, 0.32]) {
      disc(g, w * x, h * 0.3, 4.5, PAPER, 1.2)
      g.circle(w * x, h * 0.3, 2).fill(0xffa63a)
    }
    for (const [x, c] of [[-0.12, 0xd86a8a], [0.02, 0xe0c040], [0.14, 0xb85ac0]] as const) g.circle(w * x, h * 0.34, 3.6).fill(c).stroke({ color: INK, width: 1 })
  },
  pedestal: (g, w, _h, { color }) => {
    const c = color ?? pal.stone
    shadow(g, w, w)
    slab(g, 0, 0, w * 0.96, w * 0.96, shade(c, 0.8))
    disc(g, 0, 0, w * 0.38, shade(c, 1.1))
    g.circle(0, 0, w * 0.3).stroke({ color: shade(c, 0.7), width: 1.6 })
  },
  orb: (g, w, _h, { color }) => {
    const c = color ?? 0x7a86ff
    const R = w / 2
    for (let i = 0; i < 3; i++) {
      const t = (i / 3) * TAU + 0.5
      bar(g, 0, 0, Math.cos(t) * R * 0.88, Math.sin(t) * R * 0.88, GOLD, 4)
    }
    for (let i = 4; i > 0; i--) g.circle(0, 0, R * (0.5 + i * 0.12)).fill({ color: c, alpha: 0.09 })
    disc(g, 0, 0, R * 0.56, shade(c, 0.8))
    g.circle(-R * 0.08, -R * 0.08, R * 0.38).fill({ color: shade(c, 1.35), alpha: 0.8 })
    g.circle(-R * 0.2, -R * 0.2, R * 0.13).fill(0xffffff)
  },
  'magic-circle': (g, w, h, { color }) => {
    const c = color ?? 0x7aa6ff
    const R = Math.min(w, h) / 2 - 4
    const line = (width: number, alpha: number): void => {
      g.circle(0, 0, R).circle(0, 0, R * 0.82).circle(0, 0, R * 0.36).stroke({ color: c, width, alpha })
      for (const f of [0, Math.PI / 3]) {
        g.poly([0, 1, 2].flatMap((i) => [Math.cos(f + (i / 3) * TAU - Math.PI / 2) * R * 0.82, Math.sin(f + (i / 3) * TAU - Math.PI / 2) * R * 0.82])).stroke({ color: c, width, alpha })
      }
      // Marks in the ring, no writing of any real tongue.
      for (let i = 0; i < 18; i++) {
        const t = (i / 18) * TAU
        const [x, y] = [Math.cos(t) * R * 0.91, Math.sin(t) * R * 0.91]
        const s = R * 0.05
        g.moveTo(x - s, y - s).lineTo(x + (i % 3 ? s : 0), y + (i % 2 ? s : -s))
        if (i % 2) g.lineTo(x + s, y)
        else g.moveTo(x, y - s).lineTo(x, y + s)
      }
      g.stroke({ color: c, width: width * 0.8, alpha })
    }
    line(8, 0.16)
    line(2.6, 0.95)
    g.circle(0, 0, R * 0.36).fill({ color: c, alpha: 0.12 })
  },
  portal: (g, w, h, { color }) => {
    const c = color ?? 0x8a5af0
    shadow(g, w, h * 0.8)
    for (let i = 5; i > 0; i--) g.ellipse(0, 0, w * (0.3 + i * 0.04), h * (0.2 + i * 0.05)).fill({ color: c, alpha: 0.13 })
    g.ellipse(0, 0, w * 0.33, h * 0.25).fill(shade(c, 0.7)).stroke({ color: shade(c, 1.6), width: 3 })
    for (const q of [0.24, 0.15, 0.07]) g.ellipse(0, 0, w * q, h * q * 0.72).stroke({ color: shade(c, 1.9), width: 2.4, alpha: 0.8 })
    for (const s of [-1, 1]) {
      slab(g, s * w * 0.42, 0, w * 0.16, h * 0.86, pal.stone, 3)
      g.moveTo(s * w * 0.42, -h * 0.26).lineTo(s * w * 0.42 + 4, 0).lineTo(s * w * 0.42, h * 0.26).stroke({ color: shade(c, 1.6), width: 2 })
    }
  },
  pyre: (g, w, h, { r }) => {
    shadow(g, w, h, true)
    const R = Math.min(w, h) / 2
    for (let k = 0; k < 3; k++) for (let i = -2; i <= 2; i++) {
      const o = (i / 2.4) * R * 0.72
      const L = Math.sqrt(R * R * 0.86 - o * o)
      const c = shade(pal.woodD, 0.75 + k * 0.2 + r() * 0.2)
      if (k % 2) bar(g, o, -L, o, L, c, R * 0.13)
      else bar(g, -L, o, L, o, c, R * 0.13)
    }
    for (let i = 0; i < 15; i++) {
      const t = r() * TAU
      const d = R * 0.6 * Math.sqrt(r())
      flame(g, Math.cos(t) * d, Math.sin(t) * d, R * (0.13 + r() * 0.13))
    }
  },
  'broken-pillar': (g, w, _h, { color, r }) => {
    const c = color ?? pal.stone
    const R = w / 2
    shadow(g, w * 0.96, w * 0.96)
    slab(g, 0, 0, w * 0.94, w * 0.94, shade(c, 0.78))
    disc(g, 0, 0, R * 0.74, c, 2)
    const p = Array.from({ length: 9 }, (_, i) => [Math.cos((i / 9) * TAU) * R * (0.35 + r() * 0.3), Math.sin((i / 9) * TAU) * R * (0.35 + r() * 0.3)])
    g.poly(p.flat()).fill(shade(c, 1.28)).stroke({ color: shade(c, 0.5), width: 1.6 })
    for (let i = 0; i < 4; i++) lump(g, (r() - 0.5) * w * 0.9, (r() - 0.5) * w * 0.9, R * 0.13, R * 0.11, c, r)
  },
  'fallen-pillar': (g, w, h, { color, r }) => {
    const c = color ?? pal.stone
    const n = Math.max(2, Math.round(h / 52))
    let y = -h / 2 + 3
    for (let i = 0; i < n; i++) {
      const L = h / n - 6
      const x = (r() - 0.5) * w * 0.14
      const W = w * 0.72
      g.roundRect(x - W / 2 + 5, y + 6, W, L, 4).fill({ color: 0x000000, alpha: 0.32 })
      g.roundRect(x - W / 2, y, W, L, 4).fill(c).stroke({ color: INK, width: 2 })
      for (let k = 0; k < 6; k++) {
        const q = (k + 0.5) / 6
        g.rect(x - W / 2 + W * q - W * 0.06, y + 2, W * 0.1, L - 4).fill({ color: shade(c, 1.4 - Math.abs(q - 0.35) * 1.5), alpha: 0.75 })
      }
      y += L + 6
    }
    for (let i = 0; i < 6; i++) lump(g, (r() - 0.5) * w * 0.9, (r() - 0.5) * h * 0.94, w * 0.08, w * 0.07, c, r)
  },

  // ------------------------------------------------------------- roads, farms and yards
  wagon: (g, w, h, { color, r }) => {
    shadow(g, w, h * 0.8)
    for (const s of [-1, 1]) for (const y of [-0.14, 0.28]) wheel(g, s * w * 0.43, h * y, h * 0.2, 9)
    for (const s of [-1, 1]) bar(g, s * w * 0.1, -h * 0.26, s * w * 0.08, -h * 0.49, pal.woodD, 5)
    slab(g, 0, h * 0.08, w * 0.72, h * 0.72, pal.wood, 3)
    if (color !== undefined) {
      g.roundRect(-w * 0.35, -h * 0.26, w * 0.7, h * 0.68, 12).fill(color).stroke({ color: INK, width: 2 })
      for (let i = 0; i < 5; i++) g.moveTo(-w * 0.35, -h * 0.2 + i * h * 0.14).quadraticCurveTo(0, -h * 0.24 + i * h * 0.14, w * 0.35, -h * 0.2 + i * h * 0.14)
      g.stroke({ color: shade(color, 0.72), width: 2.4 })
      g.roundRect(-w * 0.14, -h * 0.23, w * 0.12, h * 0.6, 8).fill({ color: shade(color, 1.22), alpha: 0.5 })
      return
    }
    planks(g, -w * 0.34, -h * 0.26, w * 0.68, h * 0.68, pal.wood, 6, 'y')
    for (const s of [-1, 1]) slab(g, s * w * 0.34, h * 0.08, 7, h * 0.72, pal.woodL)
    slab(g, 0, -h * 0.24, w * 0.66, 9, pal.woodL)
    slab(g, -w * 0.12, h * 0.02, w * 0.3, w * 0.28, pal.woodL)
    barrelEnd(g, w * 0.18, h * 0.08, w * 0.13)
    sack(g, w * 0.02 + r() * 4, h * 0.27, w * 0.14, 0xa58e62)
  },
  carriage: (g, w, h, { color }) => {
    const c = color ?? 0x3a2430
    shadow(g, w * 0.9, h * 0.8)
    for (const s of [-1, 1]) for (const y of [-0.2, 0.28]) wheel(g, s * w * 0.43, h * y, h * 0.2, 9)
    bar(g, 0, -h * 0.28, 0, -h * 0.49, pal.woodD, 6)
    slab(g, 0, -h * 0.26, w * 0.56, h * 0.13, 0x6a2a2a, 4)
    g.roundRect(-w * 0.34, -h * 0.17, w * 0.68, h * 0.56, 9).fill(c).stroke({ color: INK, width: 2.2 })
    g.roundRect(-w * 0.28, -h * 0.13, w * 0.56, h * 0.48, 7).stroke({ color: GOLD, width: 2 })
    g.roundRect(-w * 0.24, -h * 0.1, w * 0.2, h * 0.4, 6).fill({ color: shade(c, 1.5), alpha: 0.5 })
    slab(g, 0, h * 0.44, w * 0.5, h * 0.08, pal.wood)
    for (const s of [-1, 1]) disc(g, s * w * 0.36, -h * 0.17, 4.5, 0xffd68a)
  },
  wheelbarrow: (g, w, h) => {
    shadow(g, w * 0.8, h * 0.6)
    for (const s of [-1, 1]) bar(g, s * w * 0.12, -h * 0.4, s * w * 0.38, h * 0.48, pal.woodD, 4)
    g.poly([-w * 0.24, -h * 0.26, w * 0.24, -h * 0.26, w * 0.42, h * 0.2, -w * 0.42, h * 0.2]).fill(pal.wood).stroke({ color: INK, width: 2 })
    g.poly([-w * 0.16, -h * 0.2, w * 0.16, -h * 0.2, w * 0.31, h * 0.14, -w * 0.31, h * 0.14]).fill(0x57442f)
    wheel(g, 0, -h * 0.4, h * 0.18, 7)
  },
  trough: (g, w, h) => {
    shadow(g, w, h)
    box(g, w, h, pal.wood)
    g.roundRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12, 2).fill(0x3f7488).stroke({ color: INK, width: 1.4 })
    for (const x of [-0.24, 0.12]) g.moveTo(w * x, -2).quadraticCurveTo(w * x + 7, -6, w * x + 15, -2)
    g.stroke({ color: 0xc8e4ea, width: 1.8, alpha: 0.8 })
  },
  'hay-bale': (g, w, h, { r }) => {
    shadow(g, w, h)
    box(g, w, h, 0xc7a14c)
    for (let i = 0; i < 40; i++) {
      const [x, y] = [(r() - 0.5) * (w - 12), (r() - 0.5) * (h - 6)]
      g.moveTo(x, y).lineTo(x + 4 + r() * 6, y + (r() - 0.5) * 4).stroke({ color: shade(0xc7a14c, 0.7 + r() * 0.6), width: 1.2 })
    }
    for (const x of [-0.24, 0.24]) g.rect(w * x - 1.5, -h / 2, 3, h).fill(0x6a4a24)
  },
  scarecrow: (g, w, h) => {
    g.ellipse(2, 5, w * 0.4, h * 0.2).fill({ color: 0x000000, alpha: 0.25 })
    bar(g, -w * 0.46, 0, w * 0.46, 0, pal.woodL, 4)
    g.poly([-w * 0.36, -h * 0.2, w * 0.36, -h * 0.2, w * 0.3, h * 0.3, w * 0.12, h * 0.22, 0, h * 0.36, -w * 0.14, h * 0.22, -w * 0.32, h * 0.3]).fill(0x5a5040).stroke(ink)
    for (const s of [-1, 1]) for (const t of [-0.4, 0, 0.4]) g.moveTo(s * w * 0.4, 0).lineTo(s * w * 0.5, h * t * 0.4)
    g.stroke({ color: 0xd8b860, width: 2.2 })
    disc(g, 0, 0, w * 0.21, 0xb08a48)
    disc(g, 0, 0, w * 0.12, 0x8a6a34)
  },
  beehive: (g, w) => {
    const R = w / 2
    g.circle(3, 4, R * 0.94).fill({ color: 0x000000, alpha: 0.3 })
    ;[0.94, 0.74, 0.54, 0.34, 0.16].forEach((q, i) => g.circle(0, 0, R * q).fill(shade(0xc49a48, 0.8 + i * 0.12)).stroke({ color: 0x5a3f18, width: 1.6 }))
    g.ellipse(0, R * 0.8, R * 0.18, R * 0.12).fill(0x1c1208)
    for (const [x, y] of [[0.6, 0.7], [-0.5, 0.86], [0.86, -0.2]]) g.circle(x * R, y * R, 1.8).fill(0xf0c030).stroke({ color: INK, width: 0.8 })
  },
  'hitching-post': (g, w, h) => {
    shadow(g, w, h * 0.5)
    bar(g, -w * 0.44, 0, w * 0.44, 0, pal.wood, h * 0.26)
    for (const x of [-0.42, 0.42]) disc(g, w * x, 0, h * 0.3, pal.woodD)
    for (const x of [-0.18, 0.2]) g.circle(w * x, h * 0.18, 5).stroke({ color: pal.iron, width: 2.6 })
  },
  planter: (g, w, h, { r }) => {
    shadow(g, w, h)
    box(g, w, h, pal.wood)
    g.rect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12).fill(0x3e2e20).stroke({ color: INK, width: 1.2 })
    const c = [0x5a8a3a, 0x7a9a4a, 0x3f7044, 0x8a7ab0]
    const n = Math.max(4, Math.round(w / 14))
    for (let i = 0; i < n; i++) for (const y of [-0.17, 0.17]) {
      const x = -w / 2 + 12 + ((w - 24) * (i + 0.5)) / n
      const k = c[Math.floor((i / n) * 4)]
      for (let j = 0; j < 4; j++) g.circle(x + (r() - 0.5) * 9, h * y + (r() - 0.5) * 9, 2.4 + r() * 2.4).fill(shade(k, 0.75 + r() * 0.6))
    }
  },

  // ------------------------------------------------------------- plants
  palm: (g, w, h, { color, r }) => {
    const R = Math.min(w, h) / 2
    const c = color ?? 0x5c8a3a
    for (let i = 0; i < 9; i++) frond(g, R * 0.14, R * 0.18, (i / 9) * TAU, R * 0.86, 0x0c140a, 0.24)
    for (let i = 0; i < 9; i++) frond(g, 0, 0, (i / 9) * TAU + r() * 0.3, R * (0.84 + r() * 0.12), shade(c, 0.85 + r() * 0.4), 0.28)
    disc(g, 0, 0, R * 0.12, 0x7a5a34)
    for (const t of [0.6, 2.6, 4.6]) disc(g, Math.cos(t) * R * 0.13, Math.sin(t) * R * 0.13, R * 0.075, 0x5a3c1e, 1)
  },
  willow: (g, w, h, { color, r }) => {
    const R = Math.min(w, h) / 2
    const c = color ?? 0x7a9648
    crown(g, R * 0.86, shade(c, 0.85), r, 11, 0.3)
    for (let i = 0; i < 70; i++) {
      const t = (i / 70) * TAU + r() * 0.1
      const a = R * (0.1 + r() * 0.4)
      const b = R * (0.78 + r() * 0.2)
      g.moveTo(Math.cos(t) * a, Math.sin(t) * a).quadraticCurveTo(Math.cos(t + 0.12) * (a + b) * 0.5, Math.sin(t + 0.12) * (a + b) * 0.5, Math.cos(t) * b, Math.sin(t) * b).stroke({ color: shade(c, 0.7 + r() * 0.75), width: 2 + r() * 2, cap: 'round' })
    }
  },
  birch: (g, w, h, { color, r }) => {
    const R = Math.min(w, h) / 2
    const c = color ?? 0x8aa246
    crown(g, R * 0.9, c, r, 9, 0.32)
    for (let i = 0; i < 90; i++) {
      const t = r() * TAU
      const d = R * 0.84 * Math.sqrt(r())
      g.circle(Math.cos(t) * d, Math.sin(t) * d, 1.8 + r() * 2.2).fill({ color: shade(c, 0.75 + r() * 0.85), alpha: 0.9 })
    }
    for (const t of [0.5, 2.4, 4.4]) bar(g, 0, 0, Math.cos(t) * R * 0.42, Math.sin(t) * R * 0.42, 0xe8e4d8, 2.4)
  },
  'fallen-tree': (g, w, h, { r }) => {
    const c = 0x6a4c30
    g.roundRect(-w * 0.44 + 4, -h * 0.15 + 6, w * 0.7, h * 0.3, 8).fill({ color: 0x000000, alpha: 0.32 })
    for (let i = 0; i < 9; i++) {
      const t = Math.PI + (r() - 0.5) * 2.6
      bar(g, -w * 0.42, 0, -w * 0.42 + Math.cos(t) * w * 0.08, Math.sin(t) * h * 0.45, shade(c, 0.8), 4)
    }
    for (let i = 0; i < 7; i++) {
      const x = w * (0.1 + r() * 0.24)
      const s = i % 2 ? 1 : -1
      const [ex, ey] = [x + w * (0.08 + r() * 0.08), s * h * (0.28 + r() * 0.2)]
      bar(g, x, 0, ex, ey, shade(c, 0.9), 4)
      for (let k = 0; k < 5; k++) g.circle(ex + (r() - 0.5) * 22, ey + (r() - 0.5) * 16, 4 + r() * 5).fill({ color: shade(0x5a7234, 0.7 + r() * 0.6), alpha: 0.95 })
    }
    g.poly([-w * 0.44, -h * 0.17, w * 0.42, -h * 0.07, w * 0.42, h * 0.07, -w * 0.44, h * 0.17]).fill(c).stroke({ color: INK, width: 2 })
    for (let i = 0; i < 7; i++) {
      const y = h * (r() - 0.5) * 0.22
      const x = -w * 0.4 + r() * w * 0.4
      g.moveTo(x, y).lineTo(x + w * 0.24, y * 0.7).stroke({ color: shade(c, i % 2 ? 0.65 : 1.35), width: 1.6 })
    }
    for (let i = 0; i < 5; i++) g.ellipse(-w * 0.3 + r() * w * 0.5, -h * 0.08, 8, 4).fill({ color: 0x6f8a42, alpha: 0.8 })
  },
  ferns: (g, w, h, { color, r }) => {
    const c = color ?? 0x55803a
    for (const [x, y, q] of [[-0.18, 0.12, 0.36], [0.2, -0.12, 0.34], [0.14, 0.26, 0.26]]) for (let i = 0; i < 7; i++) frond(g, x * w, y * h, (i / 7) * TAU + r(), w * q, shade(c, 0.8 + r() * 0.45), 0.24)
  },
  bamboo: (g, w, h, { color, r }) => {
    const c = color ?? 0x8aa64a
    for (let i = 0; i < 17; i++) {
      const [x, y] = [(r() - 0.5) * w * 0.8, (r() - 0.5) * h * 0.8]
      g.circle(x + 3, y + 4, 5).fill({ color: 0x000000, alpha: 0.3 })
      for (let k = 0; k < 5; k++) {
        const t = r() * TAU
        const L = 12 + r() * 9
        g.poly([x, y, x + Math.cos(t - 0.2) * L * 0.5, y + Math.sin(t - 0.2) * L * 0.5, x + Math.cos(t) * L, y + Math.sin(t) * L, x + Math.cos(t + 0.2) * L * 0.5, y + Math.sin(t + 0.2) * L * 0.5]).fill(shade(0x5f8a3a, 0.75 + r() * 0.6))
      }
      disc(g, x, y, 4.4, c, 1.2)
      g.circle(x, y, 2).fill(shade(c, 0.5))
    }
  },
  'giant-mushroom': (g, w, h, { color, r }) => {
    const c = color ?? 0x9a4a5a
    const R = Math.min(w, h) / 2
    g.circle(R * 0.14, R * 0.2, R * 0.92).fill({ color: 0x000000, alpha: 0.3 })
    for (const [q, k] of [[0.94, 0.65], [0.86, 0.9], [0.62, 1.08], [0.36, 1.25]]) g.circle(-R * (0.94 - q) * 0.14, -R * (0.94 - q) * 0.18, R * q).fill(shade(c, k))
    g.circle(0, 0, R * 0.94).stroke({ color: INK, width: 2 })
    for (let i = 0; i < 13; i++) {
      const t = (i / 13) * TAU * 2.4
      const d = R * (0.12 + (i / 13) * 0.68)
      g.ellipse(Math.cos(t) * d, Math.sin(t) * d, R * (0.05 + r() * 0.06), R * (0.05 + r() * 0.04)).fill({ color: 0xf0e4d0, alpha: 0.9 })
    }
  },
  'lily-pads': (g, w, h, { r }) => {
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * TAU
      const [x, y] = [Math.cos(t) * w * 0.28 + (r() - 0.5) * 8, Math.sin(t) * h * 0.28 + (r() - 0.5) * 8]
      const R = w * (0.11 + r() * 0.06)
      const a = r() * TAU
      const c = shade(0x5c8a44, 0.8 + r() * 0.45)
      g.moveTo(x, y).arc(x, y, R, a, a + 5.7).lineTo(x, y).fill(c).stroke({ color: shade(c, 0.5), width: 1.4 })
      if (i % 3 === 0) {
        for (let k = 0; k < 6; k++) g.ellipse(x + Math.cos(k) * R * 0.3, y + Math.sin(k) * R * 0.3, R * 0.24, R * 0.18).fill(0xf0d4e0)
        g.circle(x, y, R * 0.16).fill(0xf0c84a)
      }
    }
  },
  seaweed: (g, w, h, { color, r }) => {
    const c = color ?? 0x4a6a34
    for (let i = 0; i < 12; i++) {
      const [x, y] = [(r() - 0.5) * w * 0.7, h * (0.1 + r() * 0.32)]
      const L = h * (0.3 + r() * 0.35)
      const s = (r() - 0.5) * 24
      g.moveTo(x, y).bezierCurveTo(x + s, y - L * 0.3, x - s, y - L * 0.6, x + s * 0.6, y - L).stroke({ color: shade(c, 0.7 + r() * 0.7), width: 3 + r() * 2, cap: 'round' })
    }
  },

  // ------------------------------------------------------------- rocks
  rocks: (g, w, h, { color, r }) => {
    const c = color ?? pal.rock
    for (const [x, y, q] of [[0.26, -0.18, 0.2], [-0.2, -0.06, 0.29], [0.18, 0.2, 0.24], [-0.3, 0.32, 0.13], [0.42, 0.06, 0.09]]) lump(g, x * w, y * h, q * w, q * w * 0.88, shade(c, 0.92 + r() * 0.18), r)
  },
  'rock-spire': (g, w, h, { color, r }) => {
    const c = color ?? pal.rock
    for (let i = 0; i < 4; i++) {
      const t = i * 1.7 + r()
      lump(g, Math.cos(t) * w * 0.33, Math.sin(t) * h * 0.33, w * 0.15, h * 0.13, shade(c, 0.85), r)
    }
    ;[0.44, 0.3, 0.17].forEach((q, i) => lump(g, -w * 0.02 * i, -h * 0.03 * i, w * q, h * q, shade(c, 0.85 + i * 0.16), r))
  },
  'ore-vein': (g, w, h, { color, r }) => {
    const c = color ?? 0xd8a83a
    lump(g, -w * 0.2, 0, w * 0.27, h * 0.44, pal.rock, r)
    lump(g, w * 0.2, h * 0.03, w * 0.28, h * 0.42, shade(pal.rock, 1.08), r)
    for (let i = 0; i < 16; i++) {
      const [x, y] = [(r() - 0.5) * w * 0.78, (r() - 0.5) * h * 0.6]
      const s = 2.4 + r() * 4
      g.poly([x - s, y, x, y - s * 0.8, x + s, y, x + s * 0.2, y + s * 0.8]).fill(shade(c, 0.85 + r() * 0.5)).stroke({ color: shade(c, 0.35), width: 1 })
    }
  },
  vent: (g, w, h, { color, r }) => {
    const p: [number, number][] = [[-0.44, 0.1], [-0.2, -0.12], [0.02, 0.08], [0.2, -0.16], [0.44, -0.04]]
    const line = (c: number, width: number, alpha = 1): void => void g.poly(p.flatMap(([x, y]) => [x * w, y * h]), false).stroke({ color: c, width, alpha, join: 'round', cap: 'round' })
    line(0x0a0806, 13)
    line(color ?? 0x3a2c26, 6)
    for (let i = 0; i < 7; i++) g.circle((r() - 0.5) * w * 0.7, (r() - 0.6) * h * 0.6, 8 + r() * 11).fill({ color: 0xe6e8ea, alpha: 0.13 })
  },

  // ------------------------------------------------------------- lairs and mines
  nest: (g, w, h, { r }) => {
    const R = Math.min(w, h) / 2
    g.circle(3, 5, R * 0.94).fill({ color: 0x000000, alpha: 0.3 })
    g.circle(0, 0, R * 0.8).fill(0x3a2a1a)
    for (let i = 0; i < 95; i++) {
      const t = r() * TAU
      const d = R * (0.56 + r() * 0.32)
      const L = R * (0.16 + r() * 0.2)
      const a = t + Math.PI / 2 + (r() - 0.5) * 0.9
      g.moveTo(Math.cos(t) * d - Math.cos(a) * L, Math.sin(t) * d - Math.sin(a) * L).lineTo(Math.cos(t) * d + Math.cos(a) * L, Math.sin(t) * d + Math.sin(a) * L).stroke({ color: shade(0x8a6a40, 0.5 + r() * 0.85), width: 2.4 + r() * 2.6, cap: 'round' })
    }
    for (let i = 0; i < 16; i++) g.circle((r() - 0.5) * R * 0.8, (r() - 0.5) * R * 0.8, 4 + r() * 5).fill({ color: 0x8f7a50, alpha: 0.6 })
  },
  eggs: (g, w, h, { color, r }) => {
    const c = color ?? 0xd8d0b0
    for (const [x, y] of [[-0.24, -0.14], [0.2, -0.2], [0, 0.04], [-0.22, 0.26], [0.26, 0.2]]) {
      const [ex, ey] = [x * w, y * h]
      g.ellipse(ex + 2, ey + 4, w * 0.16, h * 0.19).fill({ color: 0x000000, alpha: 0.3 })
      g.ellipse(ex, ey, w * 0.16, h * 0.19).fill(c).stroke({ color: INK, width: 1.8 })
      g.ellipse(ex - w * 0.05, ey - h * 0.07, w * 0.06, h * 0.06).fill({ color: 0xffffff, alpha: 0.6 })
      for (let i = 0; i < 5; i++) g.circle(ex + (r() - 0.5) * w * 0.2, ey + (r() - 0.3) * h * 0.2, 1.8).fill({ color: shade(c, 0.55), alpha: 0.9 })
    }
  },
  cocoon: (g, w, h, { r }) => {
    for (let i = 0; i < 12; i++) {
      const t = (i / 12) * TAU
      g.moveTo(0, 0).lineTo(Math.cos(t) * w * 0.5, Math.sin(t) * h * 0.5)
    }
    g.stroke({ color: 0xe8e8ec, width: 1.4, alpha: 0.6 })
    g.ellipse(3, 5, w * 0.34, h * 0.42).fill({ color: 0x000000, alpha: 0.3 })
    g.ellipse(0, 0, w * 0.34, h * 0.42).fill(0xc8c6c0).stroke({ color: INK, width: 1.8 })
    for (let i = 0; i < 13; i++) {
      const y = -h * 0.36 + (h * 0.72 * i) / 12
      const x = w * 0.34 * Math.sqrt(1 - (y / (h * 0.42)) ** 2)
      g.moveTo(-x, y).lineTo(x, y + (r() - 0.5) * 22).stroke({ color: i % 2 ? 0xf4f4f0 : 0x98958c, width: 2, alpha: 0.8 })
    }
  },
  skull: (g, w, h, { color }) => {
    const c = color ?? 0xd8ccac
    const p = [[-0.4, -0.26], [-0.2, -0.44], [0.2, -0.44], [0.4, -0.26], [0.36, 0.02], [0.24, 0.14], [0.2, 0.42], [0.08, 0.48], [-0.08, 0.48], [-0.2, 0.42], [-0.24, 0.14], [-0.36, 0.02]].map(([x, y]) => [x * w, y * h])
    for (const s of [-1, 1]) {
      g.moveTo(s * w * 0.34, -h * 0.3).quadraticCurveTo(s * w * 0.6, -h * 0.3, s * w * 0.46, -h * 0.02).stroke({ color: INK, width: 11, cap: 'round' })
      g.moveTo(s * w * 0.34, -h * 0.3).quadraticCurveTo(s * w * 0.6, -h * 0.3, s * w * 0.46, -h * 0.02).stroke({ color: shade(c, 0.8), width: 7.5, cap: 'round' })
    }
    g.poly(p.flatMap(([x, y]) => [x + 4, y + 6])).fill({ color: 0x000000, alpha: 0.32 })
    g.poly(p.flat()).fill(c).stroke({ color: INK, width: 2.2 })
    g.ellipse(-w * 0.06, -h * 0.26, w * 0.18, h * 0.1).fill({ color: shade(c, 1.14), alpha: 0.9 })
    for (const s of [-1, 1]) {
      g.ellipse(s * w * 0.18, -h * 0.06, w * 0.095, h * 0.075).fill(0x1c140e)
      g.ellipse(s * w * 0.06, h * 0.3, w * 0.03, h * 0.045).fill(0x1c140e)
      for (let i = 0; i < 4; i++) g.poly([s * w * 0.22, h * (0.16 + i * 0.07), s * w * 0.29, h * (0.19 + i * 0.07), s * w * 0.21, h * (0.21 + i * 0.07)]).fill(0xf0e8d0).stroke({ color: INK, width: 1 })
    }
    g.moveTo(0, -h * 0.4).lineTo(0, h * 0.2).stroke({ color: shade(c, 0.7), width: 1.8 })
  },
  ribcage: (g, w, h, { color }) => {
    const c = color ?? 0xd8ccac
    const n = 7
    for (const [dx, dy, col, k] of [[4, 6, 0x000000, 0], [0, 0, INK, 3], [0, 0, c, 0]] as const) {
      for (let i = 0; i < n; i++) {
        const y = -h * 0.4 + (h * 0.72 * i) / (n - 1)
        const W = w * (0.28 + 0.2 * Math.sin(((i + 1) / (n + 1)) * Math.PI))
        for (const s of [-1, 1]) g.moveTo(dx, y + dy).bezierCurveTo(s * W + dx, y - h * 0.05 + dy, s * W * 1.05 + dx, y + h * 0.08 + dy, s * W * 0.62 + dx, y + h * 0.12 + dy)
      }
      g.stroke({ color: col, width: 6 + k, alpha: col ? 1 : 0.28, cap: 'round' })
    }
    for (let i = 0; i < 15; i++) slab(g, 0, -h * 0.46 + (h * 0.92 * i) / 14, w * 0.09, h * 0.045, shade(c, 0.94 + (i % 2) * 0.1), 3)
  },
  rails: (g, w, h) => {
    const n = Math.max(2, Math.round(h / 21))
    for (let i = 0; i < n; i++) slab(g, 0, -h / 2 + (h * (i + 0.5)) / n, w * 0.84, 8, pal.woodD)
    for (const s of [-1, 1]) {
      g.rect(s * w * 0.27 - 3, -h / 2, 6, h).fill(INK)
      g.rect(s * w * 0.27 - 1.8, -h / 2, 3.6, h).fill(shade(pal.iron, 1.5))
    }
  },
  minecart: (g, w, h, { color, r }) => {
    shadow(g, w * 0.86, h * 0.86)
    for (const s of [-1, 1]) for (const y of [-0.28, 0.28]) wheel(g, s * w * 0.42, h * y, h * 0.2, 7)
    slab(g, 0, 0, w * 0.76, h * 0.88, pal.iron, 4)
    g.roundRect(-w * 0.31, -h * 0.37, w * 0.62, h * 0.74, 3).fill(0x1a1614).stroke({ color: INK, width: 1.4 })
    for (let i = 0; i < 9; i++) lump(g, (r() - 0.5) * w * 0.42, (r() - 0.5) * h * 0.54, w * 0.12, w * 0.1, color ?? (i % 3 ? pal.rock : 0xc79a3a), r)
  },

  // ------------------------------------------------------------- the waterside
  raft: (g, w, h) => {
    const n = Math.max(3, Math.round(w / 17))
    g.roundRect(-w / 2 - 3, -h / 2 + 4, w + 8, h + 4, 8).fill({ color: 0x061018, alpha: 0.35 })
    for (let i = 0; i < n; i++) {
      const W = w / n
      const x = -w / 2 + W * i
      const o = (i * 37) % 11
      g.roundRect(x + 0.6, -h / 2 + o, W - 1.2, h - o - ((i * 23) % 9), W / 2).fill(shade(pal.wood, 0.85 + ((i * 7) % 5) * 0.08)).stroke({ color: INK, width: 1.6 })
      g.moveTo(x + W * 0.35, -h / 2 + o + 6).lineTo(x + W * 0.35, h / 2 - 14).stroke({ color: pal.woodL, width: 2, alpha: 0.6 })
    }
    for (const y of [-0.3, 0.3]) {
      bar(g, -w / 2 + 3, h * y, w / 2 - 3, h * y, pal.woodD, 5)
      for (let i = 0; i < n; i++) g.rect(-w / 2 + (w * (i + 0.5)) / n - 2, h * y - 5, 4, 10).fill(0xd8c08a)
    }
  },
  'fishing-net': (g, w, h, { r }) => {
    for (let i = -6; i <= 6; i++) {
      const t = i / 6
      g.moveTo(w * 0.46 * t, -h * 0.44 * Math.sqrt(1 - t * t * 0.7)).quadraticCurveTo(w * 0.5 * t + (r() - 0.5) * 8, 0, w * 0.46 * t, h * 0.44 * Math.sqrt(1 - t * t * 0.7))
      g.moveTo(-w * 0.46 * Math.sqrt(1 - t * t * 0.7), h * 0.44 * t).quadraticCurveTo(0, h * 0.5 * t + (r() - 0.5) * 8, w * 0.46 * Math.sqrt(1 - t * t * 0.7), h * 0.44 * t)
    }
    g.stroke({ color: 0xc8b890, width: 1.4, alpha: 0.95 })
    for (let i = 0; i < 9; i++) disc(g, Math.cos((i / 9) * TAU) * w * 0.44, Math.sin((i / 9) * TAU) * h * 0.42, 3.6, 0xb8763a, 1.2)
  },
  anchor: (g, w, h) => {
    const c = shade(pal.iron, 0.9)
    for (const [dx, dy, col, k] of [[4, 5, 0x000000, 2], [0, 0, INK, 3], [0, 0, c, 0]] as const) {
      g.moveTo(dx, -h * 0.34 + dy).lineTo(dx, h * 0.4 + dy)
      g.moveTo(-w * 0.24 + dx, -h * 0.2 + dy).lineTo(w * 0.24 + dx, -h * 0.2 + dy)
      g.moveTo(-w * 0.42 + dx, h * 0.1 + dy).quadraticCurveTo(-w * 0.34 + dx, h * 0.42 + dy, dx, h * 0.42 + dy).quadraticCurveTo(w * 0.34 + dx, h * 0.42 + dy, w * 0.42 + dx, h * 0.1 + dy)
      g.stroke({ color: col, width: 7 + k, alpha: col ? 1 : 0.28, cap: 'round', join: 'round' })
      g.circle(dx, -h * 0.4 + dy, w * 0.09).stroke({ color: col, width: 4 + k, alpha: col ? 1 : 0.28 })
    }
    for (const s of [-1, 1]) g.poly([s * w * 0.42, -h * 0.02, s * w * 0.5, h * 0.14, s * w * 0.32, h * 0.14]).fill(c).stroke(ink)
  },
  wreck: (g, w, h, { r }) => {
    const c = shade(pal.woodD, 1.05)
    const at = (y: number): number => w * 0.44 * Math.sqrt(Math.max(0.03, 1 - (y / (h * 0.52)) ** 2))
    g.ellipse(4, 6, w * 0.44, h * 0.49).fill({ color: 0x000000, alpha: 0.25 })
    for (let i = 0; i < 9; i++) {
      const y = -h * 0.4 + (h * 0.8 * i) / 8
      for (const s of [-1, 1]) if (r() > 0.14) {
        const W = at(y) * (0.55 + r() * 0.48)
        g.moveTo(0, y).quadraticCurveTo(s * W * 0.6, y + 5, s * W, y - 5).stroke({ color: INK, width: 9, cap: 'round' })
        g.moveTo(0, y).quadraticCurveTo(s * W * 0.6, y + 5, s * W, y - 5).stroke({ color: shade(c, 0.9 + r() * 0.5), width: 6, cap: 'round' })
      }
    }
    for (const s of [-1, 1]) for (const [a, b] of [[-0.36, -0.05], [0.08, 0.3]]) {
      const [p, q] = [h * (a + r() * 0.06), h * (b - r() * 0.08)]
      g.moveTo(s * at(p) * 0.94, p).quadraticCurveTo(s * w * 0.47, (p + q) / 2, s * at(q) * 0.94, q).stroke({ color: INK, width: 9 })
      g.moveTo(s * at(p) * 0.94, p).quadraticCurveTo(s * w * 0.47, (p + q) / 2, s * at(q) * 0.94, q).stroke({ color: pal.wood, width: 6 })
    }
    bar(g, 0, -h * 0.49, 0, h * 0.47, pal.woodL, 8)
  }
}
