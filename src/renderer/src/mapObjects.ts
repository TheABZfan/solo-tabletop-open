import { Container, Graphics } from 'pixi.js'
import { INK, box, lump, madeOf, pal, planks, seeded, shade, shadow, type Draw } from './objectKit'
import { LIFE } from './lifeObjects'
import { MORE } from './moreObjects'

/**
 * Top-down drawings of battlemap furniture and dressing (the `object` map shape). All original:
 * built from simple shapes with an ink outline, a soft shadow and a lighter top edge, in the same
 * warm palette as the rest of the map. Drawn round the origin; w and h in pixels. More are in moreObjects.ts.
 */

const tree = (kind: 'broad' | 'pine' | 'dead', usual?: number): Draw => (g, w, h, { r, color }) => {
  const R = Math.min(w, h) / 2
  const base = color ?? usual ?? (kind === 'pine' ? 0x2f5a34 : 0x3f6a2c)
  // Shadow cast down-right.
  if (kind !== 'dead') g.circle(R * 0.18, R * 0.22, R * 0.95).fill({ color: 0x000000, alpha: 0.3 })
  if (kind === 'dead') {
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * Math.PI * 2 + 0.4
      g.moveTo(R * 0.12, R * 0.16).lineTo(R * 0.12 + Math.cos(t) * R * 0.7, R * 0.16 + Math.sin(t) * R * 0.7)
    }
    g.stroke({ color: 0x000000, width: 4, alpha: 0.18, cap: 'round' })
    g.circle(0, 0, R * 0.16).fill(0x4a3a2a).stroke({ color: INK, width: 2 })
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * Math.PI * 2 + r()
      const L = R * (0.6 + r() * 0.35)
      g.moveTo(0, 0).quadraticCurveTo(Math.cos(t + 0.3) * L * 0.5, Math.sin(t + 0.3) * L * 0.5, Math.cos(t) * L, Math.sin(t) * L)
      g.moveTo(Math.cos(t) * L * 0.6, Math.sin(t) * L * 0.6).lineTo(Math.cos(t + 0.5) * L * 0.85, Math.sin(t + 0.5) * L * 0.85)
    }
    g.stroke({ color: 0x3a2c20, width: 3, cap: 'round' })
    return
  }
  if (kind === 'pine') {
    // Star-shaped layers, darker outside, lighter tip.
    for (let layer = 0; layer < 3; layer++) {
      const rr = R * (1 - layer * 0.28)
      const n = 9 - layer
      const pts: number[] = []
      for (let i = 0; i < n * 2; i++) {
        const t = (i / (n * 2)) * Math.PI * 2 + layer * 0.3
        const k = i % 2 ? 0.62 : 1
        pts.push(Math.cos(t) * rr * k, Math.sin(t) * rr * k)
      }
      g.poly(pts).fill(shade(base, 0.8 + layer * 0.22)).stroke({ color: shade(base, 0.5), width: 1.5, alpha: 0.9 })
    }
    g.circle(0, 0, R * 0.08).fill(shade(base, 1.6))
    return
  }
  // Broadleaf: a lumpy crown of overlapping puffs, lit from the top left.
  const puffs = 9
  const outline: number[] = []
  for (let i = 0; i < puffs; i++) {
    const t = (i / puffs) * Math.PI * 2
    const rr = R * (0.78 + r() * 0.12)
    g.circle(Math.cos(t) * rr * 0.62, Math.sin(t) * rr * 0.62, R * 0.4).fill(shade(base, 0.85))
    outline.push(t)
  }
  g.circle(0, 0, R * 0.62).fill(shade(base, 0.9))
  for (let i = 0; i < puffs; i++) {
    const t = outline[i]
    g.circle(Math.cos(t) * R * 0.62, Math.sin(t) * R * 0.62, R * 0.4).stroke({ color: shade(base, 0.55), width: 1.5, alpha: 0.6 })
  }
  for (let i = 0; i < 5; i++) {
    const t = -2.3 + r() * 1.4
    const d = R * (0.2 + r() * 0.4)
    g.circle(Math.cos(t) * d, Math.sin(t) * d, R * (0.16 + r() * 0.12)).fill({ color: shade(base, 1.35), alpha: 0.75 })
  }
}

const DRAW: Record<string, Draw> = {
  table: (g, w, h) => {
    shadow(g, w, h)
    box(g, w, h, pal.wood, 4)
    planks(g, -w / 2, -h / 2, w, h, pal.wood, 3, 'x')
  },
  'round-table': (g, w, h) => {
    shadow(g, w, h, true)
    g.ellipse(0, 0, w / 2, h / 2).fill(pal.wood).stroke({ color: INK, width: 2 })
    g.ellipse(0, 0, w / 2 - 5, h / 2 - 5).stroke({ color: pal.woodD, width: 1.2 })
    g.ellipse(-w * 0.12, -h * 0.12, w * 0.18, h * 0.1).fill({ color: pal.woodL, alpha: 0.5 })
  },
  chair: (g, w, h) => {
    shadow(g, w, h, false, 0.6)
    box(g, w, h, pal.woodL, 3)
    g.rect(-w / 2, -h / 2, w, h * 0.25).fill(pal.woodD)
  },
  bench: (g, w, h) => {
    shadow(g, w, h, false, 0.6)
    box(g, w, h, pal.wood, 2)
    planks(g, -w / 2, -h / 2, w, h, pal.wood, 2, 'x')
  },
  bed: (g, w, h, { color }) => {
    shadow(g, w, h)
    box(g, w, h, pal.woodD, 3)
    const blanket = color ?? 0x6b2e2e
    g.roundRect(-w / 2 + 4, -h / 2 + h * 0.28, w - 8, h * 0.68, 3).fill(blanket).stroke({ color: INK, width: 1.5 })
    g.moveTo(-w / 2 + 4, -h / 2 + h * 0.42).lineTo(w / 2 - 4, -h / 2 + h * 0.42).stroke({ color: shade(blanket, 1.4), width: 2 })
    g.roundRect(-w / 2 + 6, -h / 2 + 5, w - 12, h * 0.18, 5).fill(0xe8dfcc).stroke({ color: INK, width: 1.2 })
  },
  chest: (g, w, h) => {
    shadow(g, w, h)
    box(g, w, h, pal.wood, 3)
    g.rect(-w / 2, -h / 2 + h * 0.4, w, 3).fill(pal.iron)
    g.rect(-w * 0.3, -h / 2, 3, h).fill(pal.iron)
    g.rect(w * 0.3 - 3, -h / 2, 3, h).fill(pal.iron)
    g.rect(-3, -h / 2 + h * 0.35, 6, 7).fill(0xc9a43a).stroke({ color: INK, width: 1 })
  },
  barrel: (g, w, h) => {
    shadow(g, w, h, true)
    g.circle(0, 0, Math.min(w, h) / 2).fill(pal.wood).stroke({ color: INK, width: 2 })
    g.circle(0, 0, Math.min(w, h) / 2 - 4).stroke({ color: pal.iron, width: 2.5 })
    g.circle(0, 0, Math.min(w, h) / 2 - 9).fill(pal.woodL).stroke({ color: pal.woodD, width: 1 })
    planks(g, -w / 2 + 9, -h / 2 + 9, w - 18, h - 18, pal.woodL, 3, 'y')
  },
  crate: (g, w, h) => {
    shadow(g, w, h)
    box(g, w, h, pal.woodL, 2)
    g.moveTo(-w / 2 + 3, -h / 2 + 3).lineTo(w / 2 - 3, h / 2 - 3).moveTo(w / 2 - 3, -h / 2 + 3).lineTo(-w / 2 + 3, h / 2 - 3).stroke({ color: pal.woodD, width: 3 })
    g.rect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4).stroke({ color: pal.woodD, width: 2 })
  },
  shelf: (g, w, h, { r }) => {
    shadow(g, w, h)
    box(g, w, h, pal.woodD, 2)
    for (let x = -w / 2 + 6; x < w / 2 - 6; x += 9) {
      const c = [0x8a6a3a, 0x5a7a8a, 0x8a4a3a, 0xc9b88a][Math.floor(r() * 4)]
      g.circle(x + 3, 0, Math.min(5, h / 3)).fill(c).stroke({ color: INK, width: 1 })
    }
  },
  bookcase: (g, w, h, { r }) => {
    shadow(g, w, h)
    box(g, w, h, pal.woodD, 2)
    let x = -w / 2 + 4
    while (x < w / 2 - 6) {
      const bw = 3 + r() * 4
      const c = [0x6b2e2e, 0x2e4a6b, 0x3e5a2e, 0x6b5a2e, 0x4a2e5a][Math.floor(r() * 5)]
      g.rect(x, -h / 2 + 3, bw, h - 6).fill(c)
      x += bw + 1
    }
    g.rect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4).stroke({ color: INK, width: 1.5 })
  },
  counter: (g, w, h) => {
    shadow(g, w, h)
    box(g, w, h, pal.woodD, 3)
    g.roundRect(-w / 2 + 3, -h / 2 + 3, w - 6, h * 0.45, 2).fill(pal.woodL)
    planks(g, -w / 2 + 3, -h / 2 + 3, w - 6, h * 0.45, pal.woodL, 4, 'y')
    for (let x = -w / 2 + 14; x < w / 2 - 8; x += 22) g.circle(x, h * 0.22, 4).fill({ color: 0xd9c9a0, alpha: 0.9 }).stroke({ color: INK, width: 1 })
  },
  hearth: (g, w, h, { broken }) => {
    shadow(g, w, h)
    box(g, w, h, pal.stoneD, 3)
    for (let x = -w / 2 + 6; x < w / 2 - 6; x += 12) g.rect(x, -h / 2 + 3, 10, 6).fill(pal.stoneL)
    g.roundRect(-w * 0.32, -h * 0.05, w * 0.64, h * 0.4, 4).fill(0x1a1410)
    g.ellipse(0, h * 0.15, w * 0.18, h * 0.12).fill(broken ? 0x3a3632 : 0xff7a1a)
    g.ellipse(0, h * 0.13, w * 0.09, h * 0.07).fill(broken ? 0x57514b : 0xffd27a)
  },
  brazier: (g, w, h, { broken }) => {
    const R = Math.min(w, h) / 2
    shadow(g, w, h, true)
    g.circle(0, 0, R).fill(pal.iron).stroke({ color: INK, width: 2 })
    g.circle(0, 0, R * 0.72).fill(0x2a1a10)
    g.circle(0, 0, R * 0.55).fill(broken ? 0x3a3632 : 0xff6a1a)
    g.circle(-R * 0.1, -R * 0.1, R * 0.3).fill(broken ? 0x57514b : 0xffd27a)
  },
  altar: (g, w, h, { color }) => {
    shadow(g, w, h)
    box(g, w, h, pal.stoneL, 2)
    g.rect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10).stroke({ color: pal.stoneD, width: 1.5 })
    g.rect(-w * 0.3, -h / 2 + 3, w * 0.6, h * 0.3).fill(color ?? 0x7a1e22)
    g.circle(-w * 0.3, h * 0.15, 3).fill(0xffe2a0)
    g.circle(w * 0.3, h * 0.15, 3).fill(0xffe2a0)
  },
  statue: (g, w, h) => {
    const R = Math.min(w, h) / 2
    shadow(g, w, h, true)
    g.rect(-R * 0.9, -R * 0.9, R * 1.8, R * 1.8).fill(pal.stoneD).stroke({ color: INK, width: 2 })
    g.circle(0, R * 0.1, R * 0.55).fill(pal.stone).stroke({ color: INK, width: 1.5 })
    g.circle(0, -R * 0.3, R * 0.28).fill(pal.stoneL).stroke({ color: INK, width: 1.5 })
    g.ellipse(-R * 0.55, R * 0.05, R * 0.16, R * 0.3).fill(pal.stone).stroke({ color: INK, width: 1 })
    g.ellipse(R * 0.55, R * 0.05, R * 0.16, R * 0.3).fill(pal.stone).stroke({ color: INK, width: 1 })
  },
  pillar: (g, w, h) => {
    const R = Math.min(w, h) / 2
    shadow(g, w, h, true)
    g.rect(-R * 0.92, -R * 0.92, R * 1.84, R * 1.84).fill(pal.stoneD).stroke({ color: INK, width: 2 })
    g.circle(0, 0, R * 0.72).fill(pal.stone).stroke({ color: INK, width: 2 })
    g.circle(-R * 0.18, -R * 0.18, R * 0.38).fill({ color: pal.stoneL, alpha: 0.7 })
  },
  sarcophagus: (g, w, h) => {
    shadow(g, w, h)
    box(g, w, h, pal.stone, 6)
    g.roundRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, 8).fill(pal.stoneL).stroke({ color: pal.stoneD, width: 1.5 })
    g.circle(0, -h / 2 + h * 0.22, w * 0.16).fill(pal.stone).stroke({ color: pal.stoneD, width: 1.5 })
    g.moveTo(0, -h * 0.1).lineTo(0, h * 0.3).moveTo(-w * 0.15, h * 0.05).lineTo(w * 0.15, h * 0.05).stroke({ color: pal.stoneD, width: 2 })
  },
  coffin: (g, w, h) => {
    shadow(g, w, h)
    const pts = [-w * 0.3, -h / 2, w * 0.3, -h / 2, w / 2, -h * 0.2, w * 0.32, h / 2, -w * 0.32, h / 2, -w / 2, -h * 0.2]
    g.poly(pts).fill(pal.woodD).stroke({ color: INK, width: 2 })
    g.moveTo(0, -h * 0.3).lineTo(0, h * 0.1).moveTo(-w * 0.15, -h * 0.15).lineTo(w * 0.15, -h * 0.15).stroke({ color: pal.woodL, width: 2 })
  },
  well: (g, w, h) => {
    const R = Math.min(w, h) / 2
    shadow(g, w, h, true)
    g.circle(0, 0, R).fill(pal.stone).stroke({ color: INK, width: 2 })
    for (let i = 0; i < 10; i++) {
      const t = (i / 10) * Math.PI * 2
      g.moveTo(Math.cos(t) * R * 0.66, Math.sin(t) * R * 0.66).lineTo(Math.cos(t) * R, Math.sin(t) * R)
    }
    g.stroke({ color: pal.stoneD, width: 1.5 })
    g.circle(0, 0, R * 0.62).fill(0x0e1a24).stroke({ color: INK, width: 1.5 })
    g.circle(0, 0, R * 0.3).fill({ color: 0x28557a, alpha: 0.7 })
    g.rect(-R * 1.05, -3, R * 2.1, 6).fill(pal.wood).stroke({ color: INK, width: 1 })
  },
  rug: (g, w, h, { color }) => {
    const c = color ?? 0x6b2e2e
    g.roundRect(-w / 2, -h / 2, w, h, 3).fill({ color: c, alpha: 0.92 }).stroke({ color: shade(c, 0.6), width: 2 })
    g.roundRect(-w / 2 + 7, -h / 2 + 7, w - 14, h - 14, 2).stroke({ color: 0xd9b45a, width: 2, alpha: 0.8 })
    g.poly([0, -h * 0.25, w * 0.2, 0, 0, h * 0.25, -w * 0.2, 0]).stroke({ color: 0xd9b45a, width: 2, alpha: 0.8 })
    for (let x = -w / 2 + 4; x < w / 2 - 2; x += 6) g.moveTo(x, -h / 2).lineTo(x, -h / 2 - 4).moveTo(x, h / 2).lineTo(x, h / 2 + 4)
    g.stroke({ color: 0xd9c9a0, width: 1.2, alpha: 0.8 })
  },
  'weapon-rack': (g, w, h) => {
    shadow(g, w, h, false, 0.6)
    box(g, w, h, pal.woodD, 2)
    for (let x = -w / 2 + 8; x < w / 2 - 4; x += 12) {
      g.moveTo(x, -h / 2 - 2).lineTo(x + 4, h / 2 + 4).stroke({ color: 0x9aa0aa, width: 2.5 })
      g.moveTo(x - 3, -h / 2 + 4).lineTo(x + 5, -h / 2 + 2).stroke({ color: pal.woodL, width: 2 })
    }
  },
  cage: (g, w, h) => {
    shadow(g, w, h)
    g.rect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4).fill({ color: 0x000000, alpha: 0.25 }).stroke({ color: pal.iron, width: 3 })
    for (let x = -w / 2 + 8; x < w / 2 - 4; x += 7) g.moveTo(x, -h / 2 + 2).lineTo(x, h / 2 - 2)
    g.stroke({ color: pal.iron, width: 1.8 })
  },
  anvil: (g, w, h) => {
    shadow(g, w, h, false, 0.6)
    g.poly([-w / 2, -h * 0.3, w * 0.3, -h * 0.3, w / 2, 0, w * 0.3, h * 0.3, -w / 2, h * 0.3]).fill(pal.iron).stroke({ color: INK, width: 2 })
    g.moveTo(-w / 2 + 4, -h * 0.2).lineTo(w * 0.25, -h * 0.2).stroke({ color: 0x8a8a94, width: 2 })
  },
  'stairs-down': (g, w, h, { color }) => {
    // Steps getting darker as they go down (towards the far end, +y).
    g.rect(-w / 2, -h / 2, w, h).fill(0x0d0b09)
    const n = 7
    for (let i = 0; i < n; i++) {
      const y = -h / 2 + (h * i) / n
      g.rect(-w / 2 + 1, y, w - 2, h / n - 1).fill(shade(color ?? 0x9a948a, (color ? 1.35 : 1) - (i / n) * (color ? 1.1 : 0.8)))
    }
    g.rect(-w / 2, -h / 2, w, h).stroke({ color: INK, width: 2.5 })
    g.moveTo(-w / 2, -h / 2).lineTo(-w / 2, h / 2).moveTo(w / 2, -h / 2).lineTo(w / 2, h / 2).stroke({ color: color ? shade(color, 0.8) : pal.stoneD, width: 4 })
  },
  'stairs-up': (g, w, h, { color }) => {
    if (color !== undefined) {
      // Open steps up to a deck or a gallery: lighter towards the top, each tread shading the one below.
      g.rect(-w / 2 + 6, -h / 2 + 4, w, h + 2).fill({ color: 0x000000, alpha: 0.32 })
      const n = 6
      for (let i = 0; i < n; i++) {
        const y = -h / 2 + (h * i) / n
        g.rect(-w / 2 + 3, y, w - 6, h / n).fill(shade(color, 1.4 - i * 0.11))
        g.rect(-w / 2 + 3, y, w - 6, 4).fill({ color: 0x120a04, alpha: 0.55 })
        g.rect(-w / 2 + 3, y + h / n - 3, w - 6, 2).fill({ color: 0xffe6b8, alpha: 0.35 })
      }
      g.rect(-w / 2, -h / 2, 6, h).rect(w / 2 - 6, -h / 2, 6, h).fill(shade(color, 0.8)).stroke({ color: INK, width: 1.5 })
      return
    }
    g.rect(-w / 2, -h / 2, w, h).fill(0x3a3630)
    const n = 7
    for (let i = 0; i < n; i++) {
      const y = -h / 2 + (h * i) / n
      g.rect(-w / 2 + 1, y, w - 2, h / n - 1).fill(shade(0xb4aea4, 0.6 + (i / n) * 0.55))
    }
    g.rect(-w / 2, -h / 2, w, h).stroke({ color: INK, width: 2.5 })
    g.moveTo(-w / 2, -h / 2).lineTo(-w / 2, h / 2).moveTo(w / 2, -h / 2).lineTo(w / 2, h / 2).stroke({ color: pal.stoneD, width: 4 })
  },
  ladder: (g, w, h) => {
    g.circle(0, 0, Math.min(w, h) * 0.46).fill({ color: 0x050403, alpha: 0.85 })
    g.moveTo(-w * 0.22, -h * 0.42).lineTo(-w * 0.22, h * 0.42).moveTo(w * 0.22, -h * 0.42).lineTo(w * 0.22, h * 0.42).stroke({ color: pal.woodL, width: 4 })
    for (let y = -h * 0.35; y <= h * 0.36; y += h * 0.14) g.moveTo(-w * 0.22, y).lineTo(w * 0.22, y)
    g.stroke({ color: pal.wood, width: 3 })
  },
  trapdoor: (g, w, h, { style, open, broken }) => {
    const [W, H] = [w * 0.82, h * 0.82]
    const metal = style === 'iron' || style === 'grate'
    const rim = style === 'stone' ? pal.stoneD : metal ? 0x4a5059 : 0x3a2413
    box(g, w * 0.96, h * 0.96, rim, 2)
    if (open || broken || style === 'grate') {
      // The way down: dark, with the first rungs of a ladder.
      g.rect(-W / 2, -H / 2, W, H).fill(0x060504)
      for (const [k, a] of [[0.36, 0.95], [0.16, 0.6], [-0.03, 0.3]]) g.rect(-W * 0.28, H * k - 2, W * 0.56, 4).fill({ color: pal.wood, alpha: a })
      for (const x of [-W * 0.28, W * 0.28]) g.rect(x - 2, -H * 0.05, 4, H * 0.55).fill({ color: pal.woodL, alpha: 0.8 })
    }
    const lid = (y: number, hh: number): void => {
      if (style === 'grate') {
        for (let i = 0; i <= 5; i++) g.rect(-W / 2 + (W * i) / 5 - 2, y, 4, hh)
        for (let i = 0; i <= 3; i++) g.rect(-W / 2, y + (hh * i) / 3 - 2, W, 4)
        g.fill(0x7d8794).stroke({ color: INK, width: 1 })
        return
      }
      g.rect(-W / 2 + 3, y + 4, W, hh).fill({ color: 0x000000, alpha: 0.35 })
      g.rect(-W / 2, y, W, hh).fill(style === 'iron' ? 0x6a7380 : style === 'stone' ? 0x8f8b84 : pal.wood).stroke({ color: INK, width: 1.5 })
      if (style === 'iron') {
        for (let i = 0; i < 6; i++) for (const yy of [y + 5, y + hh - 5]) g.circle(-W / 2 + 5 + ((W - 10) * i) / 5, yy, 1.7)
        g.fill(0xb4bdc9)
        g.moveTo(-W / 2 + 6, y + hh / 2).lineTo(W / 2 - 6, y + hh / 2).stroke({ color: 0x434a55, width: 4 })
      } else if (style !== 'stone') {
        planks(g, -W / 2, y, W, hh, pal.wood, 4, 'y')
        for (const k of [0.22, 0.78]) g.rect(-W / 2, y + hh * k - 3, W, 6)
        g.fill(0x2b2d33)
      }
      g.circle(0, y + hh * 0.5, Math.min(5, hh * 0.3)).stroke({ color: style === 'wood' || !style ? 0xc9a43a : 0x23262c, width: 2.5 })
    }
    // Open: the lid lies back over its hinges, behind the hole.
    if (broken) return
    if (open) lid(-H / 2 - h * 0.6, h * 0.55)
    else lid(-H / 2, H)
  },
  rubble: (g, w, h, { r }) => {
    for (let i = 0; i < 9; i++) {
      const x = (r() - 0.5) * w * 0.8
      const y = (r() - 0.5) * h * 0.8
      const s = 4 + r() * 9
      const pts: number[] = []
      for (let k = 0; k < 5; k++) {
        const t = (k / 5) * Math.PI * 2 + r()
        pts.push(x + Math.cos(t) * s * (0.6 + r() * 0.4), y + Math.sin(t) * s * (0.6 + r() * 0.4))
      }
      g.poly(pts.map((v, j) => v + (j % 2 ? 2 : 2))).fill({ color: 0x000000, alpha: 0.25 })
      g.poly(pts).fill(shade(pal.stone, 0.75 + r() * 0.45)).stroke({ color: INK, width: 1.2, alpha: 0.8 })
    }
  },
  bones: (g, w, h, { r }) => {
    for (let i = 0; i < 5; i++) {
      const x = (r() - 0.5) * w * 0.7
      const y = (r() - 0.5) * h * 0.7
      const t = r() * Math.PI
      const L = 7 + r() * 8
      g.moveTo(x - Math.cos(t) * L, y - Math.sin(t) * L).lineTo(x + Math.cos(t) * L, y + Math.sin(t) * L).stroke({ color: 0xe8e0c8, width: 3, cap: 'round' })
      g.circle(x - Math.cos(t) * L, y - Math.sin(t) * L, 2.5).circle(x + Math.cos(t) * L, y + Math.sin(t) * L, 2.5).fill(0xe8e0c8)
    }
    g.circle(w * 0.1, -h * 0.1, 7).fill(0xeee6d0).stroke({ color: INK, width: 1.2 })
    g.circle(w * 0.1 - 2.5, -h * 0.1 - 1, 1.8).circle(w * 0.1 + 2.5, -h * 0.1 - 1, 1.8).fill(INK)
  },
  cobwebs: (g, w, h) => {
    const R = Math.min(w, h) * 0.55
    const ox = -w / 2
    const oy = -h / 2
    for (let i = 0; i <= 5; i++) {
      const t = (i / 5) * (Math.PI / 2)
      g.moveTo(ox, oy).lineTo(ox + Math.cos(t) * R * 1.4, oy + Math.sin(t) * R * 1.4)
    }
    for (let k = 1; k <= 4; k++) {
      const rr = (R * 1.3 * k) / 4
      g.moveTo(ox + rr, oy)
      for (let i = 1; i <= 5; i++) {
        const t = (i / 5) * (Math.PI / 2)
        g.lineTo(ox + Math.cos(t) * rr * 0.92, oy + Math.sin(t) * rr * 0.92)
      }
    }
    g.stroke({ color: 0xe8e8f0, width: 1, alpha: 0.55 })
  },
  stalagmite: (g, w, h, { r }) => {
    const R = Math.min(w, h) / 2
    g.circle(R * 0.2, R * 0.25, R * 0.8).fill({ color: 0x000000, alpha: 0.3 })
    const pts: number[] = []
    for (let k = 0; k < 9; k++) {
      const t = (k / 9) * Math.PI * 2
      const rr = R * (0.65 + r() * 0.25)
      pts.push(Math.cos(t) * rr, Math.sin(t) * rr)
    }
    g.poly(pts).fill(shade(pal.rock, 0.8)).stroke({ color: INK, width: 2 })
    g.circle(-R * 0.05, -R * 0.05, R * 0.42).fill(shade(pal.rock, 1.1))
    g.circle(-R * 0.12, -R * 0.12, R * 0.18).fill(shade(pal.rock, 1.5))
  },
  mushrooms: (g, w, h, { r, color }) => {
    for (let i = 0; i < 6; i++) {
      const x = (r() - 0.5) * w * 0.7
      const y = (r() - 0.5) * h * 0.7
      const s = 4 + r() * 6
      const c = color ?? (r() < 0.5 ? 0x8a5ab0 : 0x5ab0a0)
      g.circle(x + 1.5, y + 2, s).fill({ color: 0x000000, alpha: 0.25 })
      g.circle(x, y, s).fill(c).stroke({ color: INK, width: 1 })
      g.circle(x - s * 0.3, y - s * 0.3, s * 0.3).fill({ color: 0xffffff, alpha: 0.5 })
    }
  },
  crystals: (g, w, h, { r, color }) => {
    for (let i = 0; i < 5; i++) {
      const x = (r() - 0.5) * w * 0.6
      const y = (r() - 0.5) * h * 0.6
      const s = 5 + r() * 8
      const t = r() * Math.PI
      const pts = [x + Math.cos(t) * s * 1.4, y + Math.sin(t) * s * 1.4, x + Math.cos(t + 1.9) * s * 0.5, y + Math.sin(t + 1.9) * s * 0.5, x - Math.cos(t) * s * 0.6, y - Math.sin(t) * s * 0.6, x + Math.cos(t - 1.9) * s * 0.5, y + Math.sin(t - 1.9) * s * 0.5]
      g.poly(pts).fill({ color: color ?? 0x7fd4ff, alpha: 0.9 }).stroke({ color: shade(color ?? 0x7fd4ff, 0.3), width: 1.2 })
    }
  },
  campfire: (g, w, h, { broken }) => {
    const R = Math.min(w, h) / 2
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * Math.PI * 2
      g.circle(Math.cos(t) * R * 0.72, Math.sin(t) * R * 0.72, R * 0.18).fill(pal.stoneD).stroke({ color: INK, width: 1 })
    }
    for (let i = 0; i < 3; i++) {
      const t = (i / 3) * Math.PI
      g.moveTo(-Math.cos(t) * R * 0.5, -Math.sin(t) * R * 0.5).lineTo(Math.cos(t) * R * 0.5, Math.sin(t) * R * 0.5).stroke({ color: 0x3a2414, width: 5 })
    }
    g.circle(0, 0, R * 0.34).fill(broken ? 0x3a3632 : 0xff6a1a)
    g.circle(0, -R * 0.05, R * 0.18).fill(broken ? 0x57514b : 0xffd27a)
  },
  tree: tree('broad'),
  'autumn-tree': tree('broad', 0xb0662a),
  'blossom-tree': tree('broad', 0xd89ab0),
  pine: tree('pine'),
  'dead-tree': tree('dead'),
  bush: (g, w, h, { r, color }) => {
    const R = Math.min(w, h) / 2
    const c = color ?? 0x4a6a2c
    g.circle(R * 0.15, R * 0.2, R * 0.85).fill({ color: 0x000000, alpha: 0.25 })
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * Math.PI * 2 + r()
      g.circle(Math.cos(t) * R * 0.4, Math.sin(t) * R * 0.4, R * 0.5).fill(shade(c, 0.85 + r() * 0.3))
    }
    g.circle(-R * 0.15, -R * 0.15, R * 0.3).fill({ color: shade(c, 1.3), alpha: 0.8 })
  },
  boulder: (g, w, h, { r, color }) => lump(g, 0, 0, (w / 2) * 0.98, (h / 2) * 0.94, color ?? pal.rock, r),
  stone: (g, w, h, { color }) => {
    const c = color ?? pal.rock
    const R = Math.min(w, h) / 2
    g.ellipse(2, 2, R, R * 0.8).fill({ color: 0x000000, alpha: 0.3 })
    g.ellipse(0, 0, R, R * 0.8).fill(shade(c, 1.1)).stroke({ color: INK, width: 1.5 })
    g.ellipse(-R * 0.25, -R * 0.2, R * 0.4, R * 0.25).fill({ color: shade(c, 1.5), alpha: 0.8 })
  },
  log: (g, w, h) => {
    shadow(g, w, h, false, 0.7)
    g.roundRect(-w / 2, -h / 2, w, h, h / 2).fill(0x5a4028).stroke({ color: INK, width: 2 })
    g.moveTo(-w / 2 + 8, -h * 0.15).lineTo(w / 2 - 12, -h * 0.2).moveTo(-w / 2 + 14, h * 0.18).lineTo(w / 2 - 8, h * 0.12).stroke({ color: 0x3a2818, width: 1.5 })
    g.ellipse(w / 2 - h * 0.35, 0, h * 0.32, h * 0.42).fill(0xa07a50).stroke({ color: INK, width: 1.5 })
    g.ellipse(w / 2 - h * 0.35, 0, h * 0.15, h * 0.2).stroke({ color: 0x7a5432, width: 1 })
  },
  stump: (g, w, h) => {
    const R = Math.min(w, h) / 2
    g.circle(2, 3, R).fill({ color: 0x000000, alpha: 0.3 })
    g.circle(0, 0, R).fill(0x5a4028).stroke({ color: INK, width: 2 })
    g.circle(0, 0, R * 0.75).fill(0xa07a50)
    g.circle(0, 0, R * 0.5).stroke({ color: 0x7a5432, width: 1 })
    g.circle(0, 0, R * 0.25).stroke({ color: 0x7a5432, width: 1 })
  },
  reeds: (g, w, h, { r }) => {
    for (let i = 0; i < 16; i++) {
      const x = (r() - 0.5) * w * 0.85
      const y = (r() - 0.5) * h * 0.85
      const t = -Math.PI / 2 + (r() - 0.5) * 0.9
      const L = 8 + r() * 10
      g.moveTo(x, y).lineTo(x + Math.cos(t) * L, y + Math.sin(t) * L)
    }
    g.stroke({ color: 0x6a7a3a, width: 2, cap: 'round' })
    for (let i = 0; i < 4; i++) g.ellipse((r() - 0.5) * w * 0.6, (r() - 0.5) * h * 0.6, 2, 5).fill(0x5a3a20)
  },
  flowers: (g, w, h, { r }) => {
    for (let i = 0; i < 12; i++) {
      const x = (r() - 0.5) * w * 0.85
      const y = (r() - 0.5) * h * 0.85
      const c = [0xe8d84a, 0xe8e8f0, 0xc84a6a, 0x9a6ad8][Math.floor(r() * 4)]
      g.circle(x, y, 2.5).fill(c)
    }
  },
  tent: (g, w, h, { color }) => {
    const c = color ?? 0x8a7a5a
    g.poly([-w / 2 + 6, -h / 2 + 8, w / 2 + 2, -h / 2 + 10, w / 2 + 4, h / 2 + 6, -w / 2 + 8, h / 2 + 4]).fill({ color: 0x000000, alpha: 0.3 })
    // Ridge runs top to bottom; two sloping sides.
    g.poly([-w / 2, -h / 2 + 4, 0, -h / 2, 0, h / 2, -w / 2, h / 2 - 4]).fill(shade(c, 0.85)).stroke({ color: INK, width: 2 })
    g.poly([0, -h / 2, w / 2, -h / 2 + 4, w / 2, h / 2 - 4, 0, h / 2]).fill(shade(c, 1.12)).stroke({ color: INK, width: 2 })
    g.moveTo(0, -h / 2).lineTo(0, h / 2).stroke({ color: shade(c, 0.55), width: 3 })
    g.poly([-w * 0.12, h / 2, 0, h / 2 - h * 0.22, w * 0.12, h / 2]).fill(0x1a120b)
  },
  cart: (g, w, h) => {
    shadow(g, w, h)
    g.rect(-w / 2 - 3, -h * 0.25, 4, h * 0.2).rect(w / 2 - 1, -h * 0.25, 4, h * 0.2).fill(0x2a1e14)
    box(g, w * 0.85, h * 0.72, pal.wood, 2)
    planks(g, -w * 0.425, -h * 0.36, w * 0.85, h * 0.72, pal.wood, 4, 'x')
    g.moveTo(-w * 0.15, h * 0.36).lineTo(-w * 0.1, h / 2 + 6).moveTo(w * 0.15, h * 0.36).lineTo(w * 0.1, h / 2 + 6).stroke({ color: pal.woodD, width: 3 })
  },
  stall: (g, w, h, { color }) => {
    const c = color ?? 0x7a2a2a
    shadow(g, w, h)
    box(g, w, h * 0.5, pal.wood, 2)
    const stripes = 6
    for (let i = 0; i < stripes; i++)
      g.rect(-w / 2 + (w * i) / stripes, -h / 2, w / stripes, h * 0.55).fill(i % 2 ? c : 0xe8dfcc)
    g.rect(-w / 2, -h / 2, w, h * 0.55).stroke({ color: INK, width: 2 })
  },
  haystack: (g, w, h) => {
    const R = Math.min(w, h) / 2
    g.circle(R * 0.2, R * 0.25, R).fill({ color: 0x000000, alpha: 0.3 })
    g.circle(0, 0, R).fill(0xc9a44a).stroke({ color: 0x7a5a20, width: 2 })
    for (let i = 0; i < 14; i++) {
      const t = (i / 14) * Math.PI * 2
      g.moveTo(Math.cos(t) * R * 0.2, Math.sin(t) * R * 0.2).lineTo(Math.cos(t) * R * 0.95, Math.sin(t) * R * 0.95)
    }
    g.stroke({ color: 0xe0c070, width: 1.5 })
  },
  grave: (g, w, h) => {
    g.roundRect(-w / 2, -h / 2 + h * 0.2, w, h * 0.8, 4).fill(0x4a3a28).stroke({ color: INK, width: 1.5 })
    g.roundRect(-w / 2, -h / 2, w, h * 0.22, 6).fill(pal.stone).stroke({ color: INK, width: 2 })
  },
  signpost: (g, w, h) => {
    g.circle(2, 2, 4).fill({ color: 0x000000, alpha: 0.3 })
    g.circle(0, 0, 4).fill(pal.woodD).stroke({ color: INK, width: 1.5 })
    g.poly([-w * 0.9, -6, w * 0.6, -6, w * 0.9, 0, w * 0.6, 6, -w * 0.9, 6]).fill(pal.woodL).stroke({ color: INK, width: 1.5 })
  },
  woodpile: (g, w, h) => {
    shadow(g, w, h, false, 0.6)
    const rows = 2
    for (let rI = 0; rI < rows; rI++)
      for (let x = -w / 2 + 5; x < w / 2 - 2; x += 9) {
        const y = -h / 2 + 5 + rI * (h / rows)
        g.circle(x, y + 2, 4.5).fill(0xa07a50).stroke({ color: 0x5a3a20, width: 1.5 })
      }
  },
  fountain: (g, w, h, { r }) => {
    const R = Math.min(w, h) / 2
    shadow(g, w, h, true)
    g.circle(0, 0, R).fill(pal.stone).stroke({ color: INK, width: 2 })
    // Coping stones round the rim.
    for (let i = 0; i < 12; i++) {
      const t = (i / 12) * Math.PI * 2
      g.moveTo(Math.cos(t) * R * 0.82, Math.sin(t) * R * 0.82).lineTo(Math.cos(t) * R, Math.sin(t) * R)
    }
    g.stroke({ color: pal.stoneD, width: 1.5 })
    g.circle(0, 0, R * 0.8).fill(0x2f6680).stroke({ color: pal.stoneD, width: 2 })
    for (const k of [0.68, 0.52]) g.circle((r() - 0.5) * 2, (r() - 0.5) * 2, R * k).stroke({ color: 0x9cc8d8, width: 1.4, alpha: 0.55 })
    g.circle(1, 2, R * 0.3).fill({ color: 0x000000, alpha: 0.3 })
    g.circle(0, 0, R * 0.28).fill(pal.stoneL).stroke({ color: INK, width: 1.5 })
    g.circle(0, 0, R * 0.17).fill(0x6fb0c8).stroke({ color: pal.stoneD, width: 1 })
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * Math.PI * 2 + 0.2
      g.moveTo(Math.cos(t) * R * 0.1, Math.sin(t) * R * 0.1).lineTo(Math.cos(t) * R * 0.44, Math.sin(t) * R * 0.44)
    }
    g.stroke({ color: 0xe6f4f8, width: 1.6, alpha: 0.75, cap: 'round' })
  },
  throne: (g, w, h, { color }) => {
    shadow(g, w, h)
    box(g, w * 0.86, h * 0.9, pal.stone, 3)
    g.roundRect(-w * 0.26, -h * 0.2, w * 0.52, h * 0.56, 3).fill(color ?? 0x7a2430).stroke({ color: INK, width: 1.5 })
    // The high back, with gilt finials, and the arms.
    g.roundRect(-w * 0.46, -h * 0.5, w * 0.92, h * 0.26, 3).fill(pal.stoneD).stroke({ color: INK, width: 2 })
    g.moveTo(-w * 0.36, -h * 0.4).lineTo(w * 0.36, -h * 0.4).stroke({ color: 0xc9a04a, width: 2 })
    for (const x of [-0.42, 0, 0.42]) g.circle(w * x, -h * 0.4, 4).fill(0xd8b458).stroke({ color: INK, width: 1.2 })
    for (const x of [-0.42, 0.3]) g.roundRect(w * x, -h * 0.22, w * 0.12, h * 0.56, 2).fill(pal.stoneL).stroke({ color: INK, width: 1.5 })
  },
  desk: (g, w, h, { r }) => {
    shadow(g, w, h)
    box(g, w, h * 0.86, pal.woodD, 3)
    g.roundRect(-w * 0.4, -h * 0.3, w * 0.8, h * 0.6, 2).fill(0x5a2f26).stroke({ color: shade(pal.woodD, 0.7), width: 1.2 })
    // Papers, a book, ink and a quill.
    for (const [x, y] of [[-0.24, -0.08], [-0.12, 0.06]]) g.rect(w * x - 6, h * y - 8 + r() * 2, 12, 15).fill(0xe8dcc0).stroke({ color: 0x8a7a5a, width: 0.8 })
    g.roundRect(w * 0.06, -h * 0.18, 18, 14, 1).fill(0x2f4a5a).stroke({ color: INK, width: 1.2 })
    g.circle(w * 0.3, -h * 0.14, 3.5).fill(0x14141c).stroke({ color: 0xc9a04a, width: 1.2 })
    g.moveTo(w * 0.3, -h * 0.14).lineTo(w * 0.37, -h * 0.32).stroke({ color: 0xf0ece0, width: 2, cap: 'round' })
  },
  rowboat: (g, w, h) => {
    const hull = (k: number, dx = 0, dy = 0): Graphics =>
      g
        .moveTo(dx, -h / 2 * k + dy)
        .bezierCurveTo((w / 2) * k + dx, -h * 0.3 * k + dy, (w / 2) * k + dx, h * 0.2 * k + dy, w * 0.3 * k + dx, (h / 2) * k + dy)
        .lineTo(-w * 0.3 * k + dx, (h / 2) * k + dy)
        .bezierCurveTo((-w / 2) * k + dx, h * 0.2 * k + dy, (-w / 2) * k + dx, -h * 0.3 * k + dy, dx, (-h / 2) * k + dy)
        .closePath()
    hull(1, 3, 4).fill({ color: 0x000000, alpha: 0.28 })
    hull(1).fill(pal.woodL).stroke({ color: INK, width: 2 })
    hull(0.86).fill(pal.woodD).stroke({ color: shade(pal.woodD, 0.6), width: 1.5 })
    g.moveTo(-w * 0.1, -h * 0.3).lineTo(-w * 0.12, h * 0.38).moveTo(w * 0.1, -h * 0.3).lineTo(w * 0.12, h * 0.38).stroke({ color: shade(pal.woodD, 0.7), width: 1.2 })
    for (const y of [-0.18, 0.08, 0.32]) g.rect(-w * 0.36, h * y, w * 0.72, 7).fill(pal.wood).stroke({ color: INK, width: 1.2 })
    // The oars, shipped.
    for (const s of [-1, 1]) {
      g.moveTo(w * 0.2 * s, -h * 0.24).lineTo(w * 0.24 * s, h * 0.3).stroke({ color: 0xb08a5c, width: 3, cap: 'round' })
      g.ellipse(w * 0.19 * s, -h * 0.29, 3.5, 9).fill(0xb08a5c).stroke({ color: INK, width: 1 })
    }
  },
  mast: (g, w, h, { cell, rot }) => {
    // Seen a little from below the map's lower edge, so what is higher up lies further up the picture. The foot is the
    // only thing in the way; the yards and their furled sails hang over the deck.
    const L = (w > cell * 1.2 ? w : cell * 3.4) / 2
    // A point `x` along the yard and `rise` squares up the mast (`dx`, `dy`: a nudge on the picture).
    const cos = Math.cos(rot)
    const sin = Math.sin(rot)
    const at = (x: number, rise: number, dx = 0, dy = 0): [number, number] => {
      const sy = -rise * cell + dy
      return [x + dx * cos + sy * sin, -dx * sin + sy * cos]
    }
    const R = cell * 0.2
    const top = 1.5
    const yards: [number, number][] = [[0.5, L], [1.12, L * 0.68]]
    // Shadows on the deck: the pole's, and each yard's further off the higher it hangs.
    g.moveTo(...at(0, 0)).lineTo(...at(0, 0, cell * 1.0, cell * 1.25)).stroke({ width: R * 1.5, color: 0x000000, alpha: 0.24, cap: 'round' })
    for (const [rise, half] of yards)
      for (const [k, a] of [[26, 0.09], [18, 0.12], [11, 0.14]]) {
        const [dx, dy] = [cell * rise * 0.62, cell * rise * 0.82]
        g.moveTo(...at(-half, 0, dx, dy)).lineTo(...at(half, 0, dx, dy)).stroke({ width: k, color: 0x000000, alpha: a, cap: 'round' })
      }
    // The shrouds, from the rails up to the top.
    for (const s of [-1, 1]) for (const k of [-0.5, -0.15, 0.2, 0.55]) {
      const foot = at(s * L * 0.86, 0)
      g.moveTo(foot[0], foot[1] + k * cell).lineTo(...at(s * R * 0.4, 0.95))
    }
    g.stroke({ width: 1.6, color: 0x20160c, alpha: 0.6 })
    // The foot, in its iron collar, and the pole.
    g.circle(0, 0, R * 1.5).fill(0x2a1a0e)
    g.circle(0, 0, R * 1.25).fill(pal.iron).stroke({ color: INK, width: 2 })
    const pole = (r0: number, a: number, b: number): void => {
      g.moveTo(...at(0, a)).lineTo(...at(0, b)).stroke({ width: r0 * 2 + 3, color: INK, cap: 'round' })
      g.moveTo(...at(0, a)).lineTo(...at(0, b)).stroke({ width: r0 * 2, color: pal.wood, cap: 'round' })
      g.moveTo(...at(0, a, -r0 * 0.4)).lineTo(...at(0, b, -r0 * 0.4)).stroke({ width: r0 * 0.6, color: 0xd0a470, alpha: 0.75, cap: 'round' })
    }
    pole(R * 0.85, 0, 0.95)
    const yard = (rise: number, half: number, fat: number): void => {
      g.moveTo(...at(-half, rise)).lineTo(...at(half, rise)).stroke({ width: 9, color: INK, cap: 'round' })
      g.moveTo(...at(-half, rise)).lineTo(...at(half, rise)).stroke({ width: 6, color: pal.woodL, cap: 'round' })
      // The sail, rolled up under it: plump folds between the ties.
      const n = Math.max(3, Math.round((half * 2) / (cell * 0.62)))
      const step = (half * 1.84) / n
      for (let i = 0; i < n; i++) {
        const x = -half * 0.92 + step * (i + 0.5)
        const plump = fat * (1 - 0.35 * Math.abs((i + 0.5) / n - 0.5) * 2)
        const [cx, cy] = at(x, rise - 0.07)
        g.ellipse(cx, cy + 1.5, step * 0.56, plump).fill(0x6f6248)
        g.ellipse(cx, cy, step * 0.55, plump * 0.94).fill(0xd8ccae).stroke({ color: 0x5c4f38, width: 1.4 })
        const [hx, hy] = at(x, rise - 0.07, -step * 0.05, -plump * 0.34)
        g.ellipse(hx, hy, step * 0.4, plump * 0.36).fill({ color: 0xf6efdc, alpha: 0.9 })
      }
      for (let i = 0; i <= n; i++) {
        const [x, y] = at(-half * 0.92 + step * i, rise - 0.05)
        g.moveTo(x - sin * 0, y - fat * 0.8).lineTo(x, y + fat * 0.8)
      }
      g.stroke({ width: 2.4, color: 0x5a4326 })
    }
    yard(yards[0][0], yards[0][1], cell * 0.29)
    // The top: a round platform where the lower mast ends.
    const [tx, ty] = at(0, 0.92)
    g.circle(tx + 3, ty + 5, R * 1.7).fill({ color: 0x000000, alpha: 0.3 })
    g.circle(tx, ty, R * 1.7).fill(pal.woodD).stroke({ color: INK, width: 2 })
    g.circle(tx, ty, R * 1.35).fill(pal.woodL)
    g.circle(tx, ty, R * 1.35).stroke({ color: shade(pal.wood, 0.7), width: 1.4 })
    pole(R * 0.55, 0.92, top)
    yard(yards[1][0], yards[1][1], cell * 0.21)
    g.circle(...at(0, top + 0.02), R * 0.5).fill(0xc9a04a).stroke({ color: INK, width: 1.5 })
  },
  'ship-wheel': (g, w, h) => {
    const R = Math.min(w, h) * 0.38
    shadow(g, w * 0.7, h * 0.34, false, 0.8)
    box(g, w * 0.3, h * 0.36, pal.woodD, 2)
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * Math.PI * 2
      g.moveTo(0, 0).lineTo(Math.cos(t) * R * 1.22, Math.sin(t) * R * 1.22)
    }
    g.stroke({ color: INK, width: 5, cap: 'round' })
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * Math.PI * 2
      g.moveTo(0, 0).lineTo(Math.cos(t) * R * 1.22, Math.sin(t) * R * 1.22)
    }
    g.stroke({ color: pal.woodL, width: 2.6, cap: 'round' })
    g.circle(0, 0, R * 0.82).stroke({ color: INK, width: 7.5 }).circle(0, 0, R * 0.82).stroke({ color: pal.wood, width: 4.5 })
    g.circle(0, 0, R * 0.24).fill(0xc9a04a).stroke({ color: INK, width: 1.5 })
  },
  hatch: (g, w, h, { cell }) => {
    // A raised coaming round a grating over the dark.
    const c = cell * 0.13
    g.rect(-w / 2 + 6, -h / 2 + 8, w - 3, h - 3).fill({ color: 0x000000, alpha: 0.35 })
    g.rect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4).fill(pal.woodL).stroke({ color: INK, width: 2 })
    const [x0, y0, x1, y1] = [-w / 2 + 2 + c, -h / 2 + 2 + c, w / 2 - 2 - c, h / 2 - 2 - c]
    g.rect(x0, y0, x1 - x0, y1 - y0).fill(0x0a0705)
    const nx = Math.max(3, Math.round((x1 - x0) / (cell * 0.2)))
    const ny = Math.max(3, Math.round((y1 - y0) / (cell * 0.2)))
    for (let i = 1; i < nx; i++) g.moveTo(x0 + ((x1 - x0) * i) / nx, y0).lineTo(x0 + ((x1 - x0) * i) / nx, y1)
    for (let i = 1; i < ny; i++) g.moveTo(x0, y0 + ((y1 - y0) * i) / ny).lineTo(x1, y0 + ((y1 - y0) * i) / ny)
    g.stroke({ color: pal.wood, width: cell * 0.055 })
    // The coaming shades the grating.
    g.rect(x0, y0, x1 - x0, 5).rect(x0, y0, 5, y1 - y0).fill({ color: 0x000000, alpha: 0.45 })
    g.rect(x0, y0, x1 - x0, y1 - y0).stroke({ color: INK, width: 1.5 })
    g.moveTo(-w / 2 + 4, h / 2 - 4).lineTo(-w / 2 + 4, -h / 2 + 4).lineTo(w / 2 - 4, -h / 2 + 4).stroke({ color: 0xe0b880, width: 2, alpha: 0.6 })
  },
  crane: (g, w, h) => {
    // The post stands on the near half; the arm reaches over the far one.
    const y = h * 0.24
    g.moveTo(5, y + 7).lineTo(5, -h * 0.46).stroke({ color: 0x000000, width: 9, alpha: 0.26 })
    box2(g, 0, y, w * 0.8, w * 0.8, pal.woodD)
    g.moveTo(-w * 0.3, y - w * 0.3).lineTo(0, y - h * 0.32).lineTo(w * 0.3, y - w * 0.3).stroke({ color: pal.woodD, width: 5 })
    g.roundRect(-4.5, -h / 2, 9, h * 0.8, 2).fill(pal.woodL).stroke({ color: INK, width: 1.8 })
    g.circle(0, y, w * 0.2).fill(pal.iron).stroke({ color: INK, width: 2 })
    g.moveTo(0, y).lineTo(0, -h * 0.44).stroke({ color: 0xc8b48a, width: 2 })
    g.circle(0, -h * 0.45, 5).fill(pal.iron).stroke({ color: INK, width: 1.5 })
    // The windlass handle.
    g.moveTo(w * 0.2, y).lineTo(w * 0.46, y + 5).stroke({ color: pal.iron, width: 3, cap: 'round' })
  },
  'rope-coil': (g, w, h) => {
    const R = Math.min(w, h) / 2
    g.circle(2, 3, R).fill({ color: 0x000000, alpha: 0.28 })
    g.circle(0, 0, R).fill(0xb79a66).stroke({ color: INK, width: 1.6 })
    for (const k of [0.8, 0.6, 0.4]) g.circle(0, 0, R * k).stroke({ color: 0x7c643a, width: 1.6 })
    g.circle(0, 0, R * 0.2).fill(0x3a2c1a)
    g.moveTo(R * 0.7, R * 0.6).quadraticCurveTo(R * 1.4, R * 0.7, R * 1.3, R * 1.4).stroke({ color: 0xb79a66, width: 3.4, cap: 'round' })
  },
  post: (g, w, h) => {
    const R = Math.min(w, h) / 2
    g.circle(2.5, 3.5, R).fill({ color: 0x000000, alpha: 0.32 })
    g.circle(0, 0, R).fill(pal.woodD).stroke({ color: INK, width: 1.8 })
    g.circle(0, 0, R * 0.6).stroke({ color: pal.woodL, width: 1.2, alpha: 0.8 })
    g.circle(0, 0, R * 0.98).stroke({ color: 0xb79a66, width: 2.4, alpha: 0.9 })
  },
  'lamp-post': (g, w, h) => {
    const R = Math.min(w, h) / 2
    g.circle(3, 4, R).fill({ color: 0x000000, alpha: 0.3 })
    g.circle(0, 0, R).fill(pal.iron).stroke({ color: INK, width: 2 })
    g.roundRect(-R * 0.62, -R * 0.62, R * 1.24, R * 1.24, 2).fill(0xf2c25a).stroke({ color: INK, width: 1.6 })
    g.moveTo(-R * 0.6, -R * 0.6).lineTo(R * 0.6, R * 0.6).moveTo(R * 0.6, -R * 0.6).lineTo(-R * 0.6, R * 0.6).stroke({ color: 0x2a2620, width: 1.6 })
    g.circle(0, 0, R * 0.2).fill(0x2a2620)
  },
  grate: (g, w, h) => {
    g.roundRect(-w * 0.36, -h * 0.36, w * 0.72, h * 0.72, 3).fill(pal.stoneD).stroke({ color: INK, width: 1.6 })
    g.rect(-w * 0.28, -h * 0.28, w * 0.56, h * 0.56).fill(0x08080a)
    for (let i = 0; i < 5; i++) {
      const x = -w * 0.28 + (w * 0.56 * (i + 0.5)) / 5
      g.moveTo(x, -h * 0.28).lineTo(x, h * 0.28)
    }
    g.moveTo(-w * 0.28, 0).lineTo(w * 0.28, 0)
    g.stroke({ color: 0x6e6e78, width: 2.6 })
  },
  cactus: (g, w, h, { r, color }) => {
    const c = color ?? 0x4f7a42
    const arm = (x: number, y: number, R: number): void => {
      g.circle(x + 2.5, y + 3.5, R).fill({ color: 0x000000, alpha: 0.28 })
      g.circle(x, y, R).fill(c).stroke({ color: shade(c, 0.45), width: 1.8 })
      const n = 9
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2
        g.moveTo(x + Math.cos(t) * R * 0.25, y + Math.sin(t) * R * 0.25).lineTo(x + Math.cos(t) * R * 0.9, y + Math.sin(t) * R * 0.9)
      }
      g.stroke({ color: shade(c, 0.68), width: 1.3 })
      for (let i = 0; i < n; i++) {
        const t = ((i + 0.5) / n) * Math.PI * 2
        g.moveTo(x + Math.cos(t) * R * 0.95, y + Math.sin(t) * R * 0.95).lineTo(x + Math.cos(t) * R * 1.18, y + Math.sin(t) * R * 1.18)
      }
      g.stroke({ color: 0xe6e0c0, width: 1.1 })
    }
    const S = Math.min(w, h)
    const t = r() * Math.PI * 2
    arm(Math.cos(t) * S * 0.28, Math.sin(t) * S * 0.28, S * 0.14)
    arm(Math.cos(t + 2.4) * S * 0.27, Math.sin(t + 2.4) * S * 0.27, S * 0.12)
    arm(0, 0, S * 0.23)
    if (r() < 0.5) g.circle(-2, -2, 3.5).fill(0xd86a8a)
  },
  dummy: (g, w, h) => {
    // Straw on a cross of wood, with a painted mark.
    g.roundRect(-w / 2 + 3, -4 + 4, w, 9, 3).fill({ color: 0x000000, alpha: 0.26 })
    g.roundRect(-w / 2, -4, w, 8, 3).fill(pal.wood).stroke({ color: INK, width: 1.5 })
    g.ellipse(2, 4, w * 0.27, h * 0.3).fill({ color: 0x000000, alpha: 0.26 })
    g.ellipse(0, 0, w * 0.27, h * 0.3).fill(0xc9a860).stroke({ color: INK, width: 1.8 })
    g.moveTo(-w * 0.2, -3).lineTo(w * 0.2, -3).moveTo(-w * 0.2, 5).lineTo(w * 0.2, 5).stroke({ color: 0x7a5a2c, width: 1.6 })
    g.circle(0, 0, h * 0.13).fill(0xa8893f).stroke({ color: INK, width: 1.4 })
    g.circle(0, 0, 2.6).fill(0xa02c2c)
  }
}

/** A box away from the middle. */
function box2(g: Graphics, cx: number, cy: number, w: number, h: number, c: number): void {
  g.roundRect(cx - w / 2, cy - h / 2, w, h, 3).fill(c).stroke({ color: INK, width: 2, alpha: 0.85 })
  g.moveTo(cx - w / 2 + 3, cy).lineTo(cx + w / 2 - 3, cy).moveTo(cx, cy - h / 2 + 3).lineTo(cx, cy + h / 2 - 3).stroke({ color: shade(c, 0.7), width: 1.5 })
}

/** Draw one object into a container: shadow, body, turned about the middle of its footprint. */
export function drawObject(
  layer: Container,
  what: string,
  at: { cx: number; cy: number; w: number; h: number; rot: number },
  opts: { color?: string; fill?: string; style?: string; open?: boolean; broken?: boolean; seed: number; cell: number; alpha?: number }
): void {
  const draw = DRAW[what] ?? MORE[what] ?? LIFE[what]
  const g = new Graphics()
  g.position.set(at.cx, at.cy)
  g.rotation = at.rot
  if (opts.alpha !== undefined) g.alpha = opts.alpha
  const color = opts.color ? parseInt(opts.color.slice(1), 16) : undefined
  madeOf(opts.fill, () => {
    if (draw) draw(g, at.w, at.h, { color, style: opts.style, open: opts.open, broken: opts.broken, r: seeded(opts.seed), cell: opts.cell, rot: at.rot })
    else box(g, at.w, at.h, pal.wood, 3)
  })
  layer.addChild(g)
}
