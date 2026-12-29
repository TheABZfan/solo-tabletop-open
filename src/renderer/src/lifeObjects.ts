import type { Graphics } from 'pixi.js'
import { INK, bar, box, disc, flame, lump, pal, planks, shade, shadow, slab, type Draw } from './objectKit'

/** Battlemap objects: found traps, what a fight leaves behind, treasure, siege works, reef life, and small animals that only stand there. */

const ink = { color: INK, width: 1.6, alpha: 0.9 }
const TAU = Math.PI * 2
const GOLD = 0xd8ae3c
const BLOOD = 0x6e1418

/** A few of a small animal, each somewhere of its own. */
const flock = (n: number, w: number, h: number, r: () => number, each: (x: number, y: number, t: number, i: number) => void): void => {
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU + r() * 0.8
    const d = n === 1 ? 0 : 0.24 + r() * 0.14
    each(Math.cos(t) * w * d, Math.sin(t) * h * d, r() * TAU, i)
  }
}
/** Points of a shape turned by `t` and moved to (x, y). */
const turned = (x: number, y: number, t: number, pts: [number, number][]): number[] => pts.flatMap(([a, b]) => [x + a * Math.cos(t) - b * Math.sin(t), y + a * Math.sin(t) + b * Math.cos(t)])
const oval = (g: Graphics, x: number, y: number, t: number, rx: number, ry: number, c: number, line = 1.4): void => {
  g.poly(turned(x, y, t, Array.from({ length: 18 }, (_, i): [number, number] => [Math.cos((i / 18) * TAU) * rx, Math.sin((i / 18) * TAU) * ry]))).fill(c)
  if (line) g.stroke({ color: INK, width: line, alpha: 0.9 })
}
/** A bird on the ground or on the wing, its head towards `t`. */
const bird = (g: Graphics, x: number, y: number, t: number, s: number, c: number, o: { wings?: boolean; beak?: number; head?: number } = {}): void => {
  const at = (a: number, b: number): [number, number] => turned(x, y, t, [[a * s, b * s]]) as [number, number]
  oval(g, x + 2, y + 3, t, s * (o.wings ? 0.5 : 0.62), s * 0.4, 0x000000, 0)
  if (o.wings) for (const k of [-1, 1]) g.poly(turned(x, y, t, [[0.3, 0.1 * k], [0.35, 0.7 * k], [-0.1, 1.5 * k], [-0.25, 0.8 * k], [-0.3, 0.1 * k]].map(([a, b]): [number, number] => [a * s, b * s]))).fill(shade(c, 0.82)).stroke(ink)
  g.poly(turned(x, y, t, [[-0.4, 0.14], [-1, 0.26], [-1, -0.26], [-0.4, -0.14]].map(([a, b]): [number, number] => [a * s, b * s]))).fill(shade(c, 0.75)).stroke(ink)
  oval(g, x, y, t, s * 0.62, s * 0.4, c)
  const [hx, hy] = at(0.62, 0)
  g.poly(turned(x, y, t, [[0.8, 0.1], [1.14, 0], [0.8, -0.1]].map(([a, b]): [number, number] => [a * s, b * s]))).fill(o.beak ?? 0xd89a3a).stroke({ color: INK, width: 1 })
  disc(g, hx, hy, s * 0.24, o.head ?? c, 1.3)
}
/** A four-legged animal from above, standing with its head up the page. */
const beast = (g: Graphics, w: number, h: number, c: number, o: { woolly?: boolean; mane?: number; horns?: boolean; patch?: number; r: () => number }): void => {
  g.ellipse(4, 6, w * 0.34, h * 0.42).fill({ color: 0x000000, alpha: 0.28 })
  if (o.mane) bar(g, 0, h * 0.34, w * 0.06, h * 0.48, o.mane, 5)
  if (o.woolly) {
    for (let i = 0; i < 12; i++) g.circle(Math.cos((i / 12) * TAU) * w * 0.24, h * 0.06 + Math.sin((i / 12) * TAU) * h * 0.26, w * 0.13).fill(shade(c, 0.86)).stroke({ color: INK, width: 1.3, alpha: 0.7 })
    g.ellipse(0, h * 0.06, w * 0.27, h * 0.29).fill(c)
    for (let i = 0; i < 9; i++) g.circle((o.r() - 0.5) * w * 0.4, h * 0.06 + (o.r() - 0.5) * h * 0.4, w * 0.06).fill({ color: shade(c, 1.12), alpha: 0.8 })
  } else {
    g.poly([-w * 0.2, -h * 0.2, w * 0.2, -h * 0.2, w * 0.27, -h * 0.02, w * 0.22, h * 0.16, w * 0.27, h * 0.3, w * 0.12, h * 0.42, -w * 0.12, h * 0.42, -w * 0.27, h * 0.3, -w * 0.22, h * 0.16, -w * 0.27, -h * 0.02]).fill(c).stroke({ color: INK, width: 1.8, join: 'round' })
    g.ellipse(-w * 0.05, h * 0.08, w * 0.09, h * 0.24).fill({ color: shade(c, 1.22), alpha: 0.65 })
    if (o.patch !== undefined) for (const [x, y, s] of [[-0.1, -0.02, 0.1], [0.12, 0.14, 0.12], [-0.08, 0.28, 0.09]]) g.ellipse(x * w, y * h, s * w, s * h * 0.7).fill(o.patch)
  }
  const head = o.woolly ? 0x3a332e : c
  g.poly([-w * 0.12, -h * 0.17, w * 0.12, -h * 0.17, w * 0.1, -h * 0.34, w * 0.07, -h * 0.47, -w * 0.07, -h * 0.47, -w * 0.1, -h * 0.34]).fill(head).stroke({ color: INK, width: 1.7, join: 'round' })
  for (const s of [-1, 1]) {
    g.ellipse(s * w * 0.14, -h * 0.28, w * 0.07, h * 0.03).fill(shade(head, 0.85)).stroke({ color: INK, width: 1.2 })
    if (o.horns) g.moveTo(s * w * 0.09, -h * 0.32).quadraticCurveTo(s * w * 0.24, -h * 0.34, s * w * 0.2, -h * 0.43).stroke({ color: INK, width: 4.4 }), g.moveTo(s * w * 0.09, -h * 0.32).quadraticCurveTo(s * w * 0.24, -h * 0.34, s * w * 0.2, -h * 0.43).stroke({ color: 0xe2d6b8, width: 2.4 })
  }
  if (o.mane) bar(g, 0, -h * 0.34, 0, -h * 0.02, o.mane, 6)
}
const coins = (g: Graphics, w: number, h: number, n: number, r: () => number): void => {
  for (let i = 0; i < n; i++) {
    const t = r() * TAU
    const d = Math.sqrt(r()) * 0.47
    const c = shade(r() < 0.14 ? 0xc8c8d0 : GOLD, 0.75 + r() * 0.5)
    g.ellipse(Math.cos(t) * w * d, Math.sin(t) * h * d, 3.8, 2.9).fill(c).stroke({ color: 0x5a3c10, width: 0.9, alpha: 0.8 })
  }
}
const splat = (g: Graphics, w: number, h: number, c: number, alpha: number, r: () => number): void => {
  const pts = Array.from({ length: 22 }, (_, i) => {
    const t = (i / 22) * TAU
    const k = i % 2 ? 0.26 + r() * 0.08 : 0.32 + r() * 0.12
    return [Math.cos(t) * w * k, Math.sin(t) * h * k]
  })
  g.poly(pts.flat()).fill({ color: c, alpha })
  for (let i = 0; i < 12; i++) {
    const t = r() * TAU
    const d = 0.36 + r() * 0.13
    g.circle(Math.cos(t) * w * d, Math.sin(t) * h * d, 1.5 + r() * 3).fill({ color: c, alpha })
  }
}

export const LIFE: Record<string, Draw> = {
  // Traps somebody has found
  'pressure-plate': (g, w, h) => {
    g.rect(-w * 0.42, -h * 0.42, w * 0.84, h * 0.84).fill(shade(pal.stoneD, 0.55))
    slab(g, 1, 1, w * 0.72, h * 0.72, pal.stone)
    g.rect(-w * 0.24, -h * 0.24, w * 0.48, h * 0.48).stroke({ color: pal.stoneD, width: 2 })
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) disc(g, x * w * 0.28, y * h * 0.28, 2.4, 0xa03028, 1)
  },
  'spike-pit': (g, w, h, { r }) => {
    g.rect(-w * 0.48, -h * 0.48, w * 0.96, h * 0.96).fill(0x0c0a0a).stroke({ color: pal.stoneD, width: 4 })
    g.poly([-w * 0.46, -h * 0.46, w * 0.46, -h * 0.46, w * 0.34, -h * 0.32, -w * 0.34, -h * 0.32]).fill(shade(pal.stoneD, 0.6))
    const n = Math.max(3, Math.round(w / 26))
    const m = Math.max(3, Math.round(h / 26))
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const x = -w * 0.34 + (w * 0.68 * (i + 0.5)) / n + (r() - 0.5) * 4
      const y = -h * 0.24 + (h * 0.62 * (j + 0.5)) / m
      g.poly([x - 3.4, y + 7, x + 3.4, y + 7, x, y - 7]).fill(0xa8a8b0).stroke({ color: INK, width: 1 })
      g.poly([x, y + 7, x + 3.4, y + 7, x, y - 7]).fill(0x6a6a72)
    }
  },
  'dart-trap': (g, w, h) => {
    slab(g, 0, -h * 0.3, w * 0.9, h * 0.32, pal.stone)
    for (let i = -2; i <= 2; i++) {
      disc(g, i * w * 0.17, -h * 0.28, 3.2, 0x0c0a0a, 1.2)
      const y = h * (0.02 + ((i * i) % 3) * 0.12)
      bar(g, i * w * 0.17, y, i * w * 0.17, y + h * 0.2, 0xb89a5a, 1.8)
      g.poly([i * w * 0.17 - 3, y + h * 0.18, i * w * 0.17 + 3, y + h * 0.18, i * w * 0.17, y + h * 0.3]).fill(0xc8c8d0).stroke({ color: INK, width: 1 })
    }
  },
  'blade-trap': (g, w, h) => {
    g.rect(-w * 0.48, -3, w * 0.96, 6).fill(0x0c0a0a).stroke({ color: pal.stoneD, width: 2 })
    bar(g, 0, -h * 0.42, 0, h * 0.1, pal.iron, 5)
    g.moveTo(-w * 0.34, h * 0.04).quadraticCurveTo(0, h * 0.2, w * 0.34, h * 0.04).quadraticCurveTo(0, h * 0.72, -w * 0.34, h * 0.04).fill(0xaab0ba).stroke({ color: INK, width: 2 })
    g.moveTo(-w * 0.26, h * 0.14).quadraticCurveTo(0, h * 0.56, w * 0.26, h * 0.14).stroke({ color: 0xeef2f6, width: 2 })
    disc(g, 0, -h * 0.42, 5, pal.iron)
  },
  // What a fight leaves
  corpse: (g, w, h, { color, r }) => {
    const c = color ?? [0x5a4a3a, 0x4a5260, 0x5c3a34, 0x47523c][Math.floor(r() * 4)]
    const skin = 0xb89478
    g.ellipse(6, h * 0.02, w * 0.46, h * 0.36).fill({ color: BLOOD, alpha: 0.6 })
    const a = (r() - 0.5) * 0.2
    for (const [x0, y0, x1, y1, x2, y2, col] of [
      [-0.1, 0.12, -0.2, 0.28, -0.14, 0.45, 0x2f2a26], [0.1, 0.12, 0.12, 0.3, 0.26, 0.43, 0x2f2a26],
      [-0.14, -0.16, -0.34, -0.08 + a, -0.4, 0.06, c], [0.14, -0.16, 0.32, -0.26 + a, 0.42, -0.38, c]
    ]) {
      g.moveTo(x0 * w, y0 * h).lineTo(x1 * w, y1 * h).lineTo(x2 * w, y2 * h).stroke({ color: INK, width: w * 0.15, cap: 'round', join: 'round' })
      g.moveTo(x0 * w, y0 * h).lineTo(x1 * w, y1 * h).lineTo(x2 * w, y2 * h).stroke({ color: shade(col, 0.95), width: w * 0.11, cap: 'round', join: 'round' })
    }
    disc(g, -0.4 * w, 0.07 * h, w * 0.05, skin, 1.2)
    disc(g, 0.42 * w, -0.39 * h, w * 0.05, skin, 1.2)
    g.roundRect(-w * 0.18, -h * 0.22, w * 0.36, h * 0.38, w * 0.08).fill(c).stroke({ color: INK, width: 1.8 })
    g.rect(-w * 0.18, h * 0.06, w * 0.36, h * 0.03).fill(pal.woodD)
    g.ellipse(w * 0.03, -h * 0.04, w * 0.09, h * 0.05).fill({ color: BLOOD, alpha: 0.85 })
    disc(g, w * 0.04, -h * 0.33, w * 0.13, skin)
    g.arc(w * 0.04, -h * 0.33, w * 0.13, Math.PI * 0.9, Math.PI * 2.1).fill(shade(0x4a3222, 0.7 + r() * 0.8))
  },
  blood: (g, w, h, { r }) => {
    splat(g, w, h, BLOOD, 0.8, r)
    g.ellipse(-w * 0.06, -h * 0.05, w * 0.16, h * 0.1).fill({ color: 0x9a2a2a, alpha: 0.5 })
  },
  scorch: (g, w, h, { r }) => {
    for (let k = 5; k > 0; k--) g.ellipse(0, 0, w * 0.09 * k, h * 0.09 * k).fill({ color: 0x120c08, alpha: 0.24 })
    for (let i = 0; i < 18; i++) {
      const t = (i / 18) * TAU + r() * 0.2
      const L = 0.34 + r() * 0.15
      g.moveTo(Math.cos(t) * w * 0.2, Math.sin(t) * h * 0.2).lineTo(Math.cos(t) * w * L, Math.sin(t) * h * L).stroke({ color: 0x120c08, width: 5 * r() + 2, alpha: 0.4 })
    }
    for (let i = 0; i < 7; i++) g.circle((r() - 0.5) * w * 0.4, (r() - 0.5) * h * 0.4, 1.8).fill({ color: 0xff7a2a, alpha: 0.8 })
  },
  fire: (g, w, h, { r }) => {
    g.ellipse(0, 0, w * 0.48, h * 0.48).fill({ color: 0x120c08, alpha: 0.55 })
    g.ellipse(0, 0, w * 0.42, h * 0.42).fill({ color: 0xff5a14, alpha: 0.35 })
    for (let i = 0; i < 9; i++) {
      const t = (i / 9) * TAU + r()
      flame(g, Math.cos(t) * w * 0.27, Math.sin(t) * h * 0.27, w * (0.09 + r() * 0.06))
    }
    flame(g, 0, 0, w * 0.2)
  },
  treasure: (g, w, h, { r }) => {
    g.ellipse(4, 6, w * 0.48, h * 0.46).fill({ color: 0x000000, alpha: 0.3 })
    for (const [k, c] of [[0.48, 0x8a6420], [0.38, 0xb08428], [0.25, GOLD]] as const) g.ellipse(0, 0, w * k, h * k * 0.94).fill(c)
    coins(g, w, h, Math.round((w * h) / 95), r)
    for (let i = 0; i < 6; i++) {
      const [x, y] = [(r() - 0.5) * w * 0.7, (r() - 0.5) * h * 0.7]
      g.poly([x - 5, y, x, y - 6, x + 5, y, x, y + 6]).fill([0xb8283a, 0x2f7ab8, 0x2f9a5a, 0x9a4ab8][i % 4]).stroke({ color: INK, width: 1.2 })
    }
    disc(g, -w * 0.2, h * 0.12, w * 0.09, 0xd8d8e0)
    disc(g, -w * 0.2, h * 0.12, w * 0.055, 0x8a8a96, 1)
    bar(g, w * 0.08, -h * 0.28, w * 0.32, h * 0.06, 0xc8ccd4, 5)
    bar(g, w * 0.05, -h * 0.18, w * 0.16, -h * 0.27, GOLD, 4)
  },
  chandelier: (g, w, h, { r }) => {
    g.circle(5, 7, w * 0.42).stroke({ color: 0x000000, width: 7, alpha: 0.25 })
    for (let i = 0; i < 6; i++) bar(g, 0, 0, Math.cos((i / 6) * TAU) * w * 0.4, Math.sin((i / 6) * TAU) * h * 0.4, pal.iron, 4)
    g.circle(0, 0, w * 0.4).stroke({ color: INK, width: 8 }).circle(0, 0, w * 0.4).stroke({ color: shade(pal.iron, 1.3), width: 5 })
    for (let i = 0; i < 12; i++) if (r() > 0.2) disc(g, Math.cos((i / 12) * TAU) * w * 0.4, Math.sin((i / 12) * TAU) * h * 0.4, 4.4, 0xeee2c0, 1.2)
    disc(g, 0, 0, w * 0.09, pal.iron)
    for (let i = 0; i < 8; i++) g.poly([(r() - 0.5) * w * 0.9, (r() - 0.5) * h * 0.9].flatMap((v, k, a) => (k ? [] : [a[0], a[1], a[0] + 5, a[1] + 2, a[0] + 1, a[1] + 6]))).fill({ color: 0xcfe6f0, alpha: 0.8 })
  },
  idol: (g, w, h, { color }) => {
    shadow(g, w * 0.9, h * 0.9)
    slab(g, 0, 0, w * 0.88, h * 0.88, pal.stone)
    slab(g, 0, 0, w * 0.7, h * 0.7, pal.stoneD)
    for (const s of [-1, 1]) g.ellipse(s * w * 0.27, h * 0.02, w * 0.1, h * 0.17).fill(pal.stoneL).stroke(ink)
    g.ellipse(0, 0, w * 0.26, h * 0.22).fill(pal.stoneL).stroke(ink)
    disc(g, 0, -h * 0.02, w * 0.17, pal.stone)
    for (const s of [-1, 1]) g.poly([s * w * 0.1, -h * 0.12, s * w * 0.3, -h * 0.3, s * w * 0.17, -h * 0.04]).fill(pal.stoneL).stroke(ink)
    for (const s of [-1, 1]) disc(g, s * w * 0.07, h * 0.04, 3.6, color ?? 0xe04a2a, 1.2)
  },
  hammock: (g, w, h) => {
    for (const y of [-0.46, 0.46]) disc(g, 0, y * h, 5, pal.woodD)
    g.ellipse(4, 6, w * 0.32, h * 0.38).fill({ color: 0x000000, alpha: 0.25 })
    for (const y of [-1, 1]) for (let i = -2; i <= 2; i++) g.moveTo(0, y * h * 0.46).lineTo(i * w * 0.12, y * h * 0.3).stroke({ color: 0xc8b48a, width: 1.4 })
    g.moveTo(-w * 0.28, -h * 0.3).quadraticCurveTo(-w * 0.4, 0, -w * 0.28, h * 0.3).lineTo(w * 0.28, h * 0.3).quadraticCurveTo(w * 0.4, 0, w * 0.28, -h * 0.3).closePath().fill(0xb8a884).stroke(ink)
    g.ellipse(0, 0, w * 0.2, h * 0.27).fill({ color: 0x8a7a58, alpha: 0.7 })
  },
  // Siege works
  'siege-tower': (g, w, h) => {
    shadow(g, w, h, false, 2)
    for (const s of [-1, 1]) for (const y of [-0.3, 0.3]) slab(g, s * w * 0.46, y * h, w * 0.09, h * 0.2, shade(pal.woodD, 0.8))
    box(g, w * 0.84, h * 0.94, pal.wood)
    planks(g, -w * 0.42, -h * 0.47, w * 0.84, h * 0.94, pal.wood, 9, 'x')
    for (const [x, y, a, b] of [[0, -0.42, 0.84, 0.09], [-0.38, 0, 0.08, 0.94], [0.38, 0, 0.08, 0.94], [0, 0.42, 0.84, 0.09]]) slab(g, x * w, y * h, a * w, b * h, pal.woodD)
    slab(g, 0, h * 0.14, w * 0.28, h * 0.24, 0x1a120b)
    for (let i = 0; i < 4; i++) bar(g, -w * 0.1, h * (0.05 + i * 0.06), w * 0.1, h * (0.05 + i * 0.06), pal.woodL, 3)
    slab(g, 0, -h * 0.5, w * 0.6, h * 0.08, pal.woodL)
  },
  'siege-ladder': (g, w, h) => {
    for (const s of [-1, 1]) g.moveTo(s * w * 0.3 + 6, -h * 0.48 + 6).lineTo(s * w * 0.3 + 6, h * 0.48 + 6).stroke({ color: 0x000000, width: 6, alpha: 0.25 })
    const n = Math.max(4, Math.round(h / 17))
    for (let i = 0; i < n; i++) bar(g, -w * 0.3, -h * 0.43 + (h * 0.86 * i) / (n - 1), w * 0.3, -h * 0.43 + (h * 0.86 * i) / (n - 1), pal.woodL, 3.4)
    for (const s of [-1, 1]) bar(g, s * w * 0.3, -h * 0.48, s * w * 0.3, h * 0.48, pal.wood, 5)
    for (const s of [-1, 1]) g.moveTo(s * w * 0.3, -h * 0.47).lineTo(s * w * 0.44, -h * 0.49).stroke({ color: pal.iron, width: 4, cap: 'round' })
  },
  mantlet: (g, w, h) => {
    shadow(g, w, h * 0.5)
    for (const s of [-1, 1]) bar(g, s * w * 0.3, 0, s * w * 0.3, h * 0.42, pal.woodD, 6)
    for (const s of [-1, 1]) slab(g, s * w * 0.42, h * 0.34, w * 0.07, h * 0.22, shade(pal.woodD, 0.8))
    slab(g, 0, -h * 0.18, w * 0.96, h * 0.34, pal.wood)
    planks(g, -w * 0.48, -h * 0.35, w * 0.96, h * 0.34, pal.wood, 7, 'y')
    slab(g, 0, -h * 0.18, w * 0.96, h * 0.07, pal.iron)
  },
  chariot: (g, w, h) => {
    shadow(g, w * 0.8, h * 0.6, true)
    bar(g, 0, -h * 0.48, 0, h * 0.1, pal.woodD, 6)
    bar(g, -w * 0.3, -h * 0.4, w * 0.3, -h * 0.4, pal.woodD, 5)
    for (const s of [-1, 1]) slab(g, s * w * 0.42, h * 0.2, w * 0.1, h * 0.36, shade(pal.woodD, 0.8))
    g.moveTo(-w * 0.32, h * 0.44).lineTo(-w * 0.32, h * 0.12).quadraticCurveTo(0, -h * 0.12, w * 0.32, h * 0.12).lineTo(w * 0.32, h * 0.44).closePath().fill(pal.wood).stroke({ color: INK, width: 2 })
    g.moveTo(-w * 0.32, h * 0.44).lineTo(-w * 0.32, h * 0.12).quadraticCurveTo(0, -h * 0.12, w * 0.32, h * 0.12).lineTo(w * 0.32, h * 0.44).stroke({ color: GOLD, width: 5 })
    planks(g, -w * 0.28, h * 0.12, w * 0.56, h * 0.3, pal.wood, 5, 'y')
  },
  sleigh: (g, w, h) => {
    for (const s of [-1, 1]) g.moveTo(s * w * 0.34, h * 0.46).lineTo(s * w * 0.34, -h * 0.34).quadraticCurveTo(s * w * 0.32, -h * 0.48, s * w * 0.16, -h * 0.46).stroke({ color: INK, width: 7 }), g.moveTo(s * w * 0.34, h * 0.46).lineTo(s * w * 0.34, -h * 0.34).quadraticCurveTo(s * w * 0.32, -h * 0.48, s * w * 0.16, -h * 0.46).stroke({ color: shade(pal.iron, 1.3), width: 4 })
    box(g, w * 0.6, h * 0.66, 0x7a2430)
    slab(g, 0, h * 0.24, w * 0.5, h * 0.14, pal.woodL)
    slab(g, 0, -h * 0.04, w * 0.5, h * 0.12, pal.woodL)
  },
  // Reefs
  'coral-head': (g, w, h, { color, r }) => {
    const c = color ?? [0xe0705a, 0xd87ab0, 0xe8a850, 0x9a70c8][Math.floor(r() * 4)]
    g.ellipse(4, 6, w * 0.44, h * 0.42).fill({ color: 0x000000, alpha: 0.28 })
    for (const [col, k, width] of [[INK, 0, 10], [shade(c, 0.85), 0, 7], [shade(c, 1.25), -1.5, 2.6]] as const)
      for (let i = 0; i < 9; i++) {
        const t = (i / 9) * TAU + 0.3
        const L = 0.3 + ((i * 7) % 5) * 0.03
        const [x, y] = [Math.cos(t) * w * L, Math.sin(t) * h * L]
        g.moveTo(k, k).lineTo(x * 0.6 + k, y * 0.6 + k).lineTo(x + k, y + k)
        for (const q of [-0.5, 0.5]) g.moveTo(x * 0.6 + k, y * 0.6 + k).lineTo(Math.cos(t + q) * w * L * 1.1 + k, Math.sin(t + q) * h * L * 1.1 + k)
        g.stroke({ color: col, width, cap: 'round', join: 'round' })
      }
    disc(g, 0, 0, w * 0.1, c)
  },
  'giant-clam': (g, w, h) => {
    g.ellipse(4, 6, w * 0.46, h * 0.36).fill({ color: 0x000000, alpha: 0.28 })
    for (const s of [-1, 1]) {
      const pts: number[] = [-w * 0.46, 0]
      for (let i = 0; i <= 12; i++) {
        const t = Math.PI - (i / 12) * Math.PI
        const k = i % 2 ? 0.46 : 0.38
        pts.push(Math.cos(t) * w * 0.46, s * (h * 0.05 + Math.sin(t) * h * k))
      }
      g.poly(pts).fill(s < 0 ? 0x9a8f7c : 0xb8ad96).stroke({ color: INK, width: 1.8, join: 'round' })
      for (let i = 1; i < 6; i++) g.moveTo(Math.cos((i / 6) * Math.PI) * w * 0.1, s * h * 0.08).lineTo(Math.cos((i / 6) * Math.PI) * w * 0.38, s * Math.sin((i / 6) * Math.PI) * h * 0.38).stroke({ color: 0x6a604e, width: 1.4, alpha: 0.8 })
    }
    g.ellipse(0, 0, w * 0.4, h * 0.09).fill(0x7a3a78).stroke(ink)
    disc(g, w * 0.04, 0, h * 0.06, 0xf4f0ea, 1.2)
  },
  starfish: (g, w, h, { color, r }) => {
    flock(2, w, h, r, (x, y, t, i) => {
      const s = w * (i ? 0.17 : 0.22)
      const pts = Array.from({ length: 10 }, (_, k): [number, number] => [Math.cos((k / 10) * TAU) * s * (k % 2 ? 0.42 : 1), Math.sin((k / 10) * TAU) * s * (k % 2 ? 0.42 : 1)])
      g.poly(turned(x, y, t, pts)).fill(color ?? (i ? 0xc85a8a : 0xe08040)).stroke({ color: INK, width: 1.6, join: 'round' })
    })
  },
  // Small animals that only stand about
  hens: (g, w, h, { r }) => flock(4, w, h, r, (x, y, t, i) => bird(g, x, y, t, w * 0.13, [0xe8e0d0, 0x9a5a30, 0x4a3a34, 0xc88a50][i % 4], { head: i % 4 === 0 ? 0xf0e8da : undefined, beak: 0xd8392a })),
  gulls: (g, w, h, { r }) => flock(4, w, h, r, (x, y, t, i) => bird(g, x, y, t, w * 0.12, 0xf0f0ee, { wings: i % 2 === 0, beak: 0xe8a830 })),
  crows: (g, w, h, { r }) => flock(4, w, h, r, (x, y, t, i) => bird(g, x, y, t, w * 0.12, 0x24242c, { wings: i === 0, beak: 0x5a5a60 })),
  bats: (g, w, h, { r }) => flock(4, w, h, r, (x, y, t) => {
    const s = w * 0.1
    const wing = (k: number): [number, number][] => [[0.2, 0.2 * k], [0.7, 0.9 * k], [0.4, 1.9 * k], [0.05, 1.35 * k], [-0.3, 1.3 * k], [-0.2, 0.7 * k], [-0.6, 0.5 * k], [-0.3, 0.1 * k]].map(([a, b]) => [a * s, b * s])
    for (const k of [-1, 1]) g.poly(turned(x + 5, y + 8, t, wing(k))).fill({ color: 0x000000, alpha: 0.25 })
    for (const k of [-1, 1]) g.poly(turned(x, y, t, wing(k))).fill(0x4a3a40).stroke({ color: INK, width: 1.3, join: 'round' })
    oval(g, x, y, t, s * 0.5, s * 0.26, 0x5e4a4a, 1.2)
  }),
  rats: (g, w, h, { r }) => flock(4, w, h, r, (x, y, t, i) => {
    const s = w * 0.14
    const c = [0x6a5a50, 0x4a4240, 0x857464, 0x5a4a44][i % 4]
    const tail = turned(x, y, t, [[-0.6 * s, 0], [-1.2 * s, 0.4 * s], [-1.8 * s, -0.1 * s]])
    g.moveTo(tail[0], tail[1]).quadraticCurveTo(tail[2], tail[3], tail[4], tail[5]).stroke({ color: 0xc8948a, width: 2.2 })
    oval(g, x, y, t, s * 0.72, s * 0.4, c)
    const head = turned(x, y, t, [[0.7 * s, 0], [0.62 * s, 0.24 * s], [0.62 * s, -0.24 * s]])
    oval(g, head[0], head[1], t, s * 0.36, s * 0.22, c)
    disc(g, head[2], head[3], s * 0.13, 0xc8948a, 1)
    disc(g, head[4], head[5], s * 0.13, 0xc8948a, 1)
  }),
  fish: (g, w, h, { color, r }) => {
    const dir = r() * TAU
    const c0 = color ?? [0x8aa8b8, 0xe0a040, 0x5a90c8, 0xd86a5a][Math.floor(r() * 4)]
    flock(6, w, h, r, (x, y, _t, i) => {
      const s = w * (0.09 + (i % 3) * 0.012)
      const t = dir + (r() - 0.5) * 0.5
      oval(g, x + 5, y + 8, t, s, s * 0.36, 0x0a2030, 0)
      g.poly(turned(x, y, t, [[-0.8 * s, 0], [-1.5 * s, 0.5 * s], [-1.25 * s, 0], [-1.5 * s, -0.5 * s]])).fill(shade(c0, 0.8)).stroke({ color: INK, width: 1.1 })
      oval(g, x, y, t, s, s * 0.38, c0, 1.3)
      const m = turned(x, y, t, [[0.6 * s, 0], [-0.6 * s, 0]])
      g.moveTo(m[0], m[1]).lineTo(m[2], m[3]).stroke({ color: shade(c0, 1.4), width: 2, cap: 'round' })
    })
  },
  butterflies: (g, w, h, { color, r }) => flock(5, w, h, r, (x, y, t, i) => {
    const s = w * 0.08
    const c = color ?? [0xe8a03a, 0x5a9ae0, 0xf0f0e0, 0xc85a9a, 0xe8d850][i % 5]
    for (const k of [-1, 1]) {
      const a = turned(x, y, t, [[0.35 * s, 0.75 * k * s], [-0.5 * s, 0.6 * k * s]])
      oval(g, a[0], a[1], t + k * 0.5, s * 0.75, s * 0.55, c, 1.2)
      oval(g, a[2], a[3], t - k * 0.5, s * 0.5, s * 0.42, shade(c, 0.8), 1.1)
    }
    oval(g, x, y, t, s * 0.8, s * 0.13, 0x2a2020, 0)
  }),
  fireflies: (g, w, h, { r }) => {
    for (let i = 0; i < 9; i++) {
      const [x, y] = [(r() - 0.5) * w * 0.9, (r() - 0.5) * h * 0.9]
      for (const [k, a] of [[9, 0.12], [5, 0.3], [2.2, 1]] as const) g.circle(x, y, k).fill({ color: a === 1 ? 0xfbffc0 : 0xd8f060, alpha: a })
    }
  },
  horse: (g, w, h, { color, r }) => {
    const c = color ?? [0x7a4a2c, 0x4a3426, 0xa87850, 0x8a8480][Math.floor(r() * 4)]
    beast(g, w, h, c, { mane: 0x2a1e18, r })
  },
  cow: (g, w, h, { color, r }) => beast(g, w, h, color ?? (r() < 0.5 ? 0xe4ddd0 : 0x8a5a38), { horns: true, patch: r() < 0.6 ? 0x3a2c26 : undefined, r }),
  sheep: (g, w, h, { color, r }) => beast(g, w, h, color ?? 0xe6e0d2, { woolly: true, r }),
  // The shore
  'rock-pool': (g, w, h, { r }) => {
    for (let i = 0; i < 9; i++) lump(g, Math.cos((i / 9) * TAU) * w * 0.38, Math.sin((i / 9) * TAU) * h * 0.36, w * 0.13, h * 0.12, shade(pal.rock, 0.9 + r() * 0.3), r)
    g.ellipse(0, 0, w * 0.32, h * 0.3).fill(0x3f8a98).stroke({ color: shade(pal.rockD, 0.8), width: 2 })
    g.ellipse(-w * 0.08, -h * 0.07, w * 0.14, h * 0.08).fill({ color: 0xa8e0e4, alpha: 0.5 })
    disc(g, w * 0.1, h * 0.08, 4, 0xe08040, 1)
  }
}
