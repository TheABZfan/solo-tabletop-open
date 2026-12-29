import { tone } from './groundKit'

/** Brushes for ground textures (groundPaint.ts, stuffPaint.ts): S is the side of the tile, b its colour, r the dice. */

type Ctx = CanvasRenderingContext2D

/** Draw something at (x, y) and again across the tile's edges, so the tile repeats without a seam. */
export function wrap(S: number, x: number, y: number, r: number, draw: (x: number, y: number) => void): void {
  for (const dx of [0, x < r ? S : x > S - r ? -S : 0]) {
    for (const dy of [0, y < r ? S : y > S - r ? -S : 0]) {
      draw(x + dx, y + dy)
      if (!dy && y >= r && y <= S - r) break
    }
    if (!dx && x >= r && x <= S - r) break
  }
}

export function specks(ctx: Ctx, S: number, r: () => number, b: string, n: number, size: number, lo: number, hi: number): void {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = tone(b, lo + r() * (hi - lo))
    const s = size * (0.5 + r())
    ctx.fillRect(r() * S, r() * S, s, s)
  }
}

export function blotches(ctx: Ctx, S: number, r: () => number, n: number, lo: number, hi: number, colour: string): void {
  for (let i = 0; i < n; i++) {
    const R = lo + r() * (hi - lo)
    const sq = 0.6 + r() * 0.4
    const t = r() * 3
    wrap(S, r() * S, r() * S, R, (x, y) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(t)
      ctx.scale(1, sq)
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R)
      g.addColorStop(0, colour)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(-R, -R, R * 2, R * 2)
      ctx.restore()
    })
  }
}

export function pebbles(ctx: Ctx, S: number, r: () => number, b: string, n: number, lo: number, hi: number, light = 1.35): void {
  for (let i = 0; i < n; i++) {
    const R = lo + r() * (hi - lo)
    const k = 0.9 + r() * (light - 0.9)
    const t = r() * 3
    wrap(S, r() * S, r() * S, R + 2, (x, y) => {
      ctx.fillStyle = 'rgba(0,0,0,0.3)'
      ctx.beginPath()
      ctx.ellipse(x + R * 0.3, y + R * 0.4, R, R * 0.75, t, 0, 7)
      ctx.fill()
      ctx.fillStyle = tone(b, k)
      ctx.beginPath()
      ctx.ellipse(x, y, R, R * 0.75, t, 0, 7)
      ctx.fill()
    })
  }
}

/** Blades of grass in small tufts. */
export function tufts(ctx: Ctx, S: number, r: () => number, b: string, n: number, len: number): void {
  ctx.lineWidth = 1.3
  ctx.lineCap = 'round'
  for (let i = 0; i < n; i++) {
    const k = 0.72 + r() * 0.62
    const w = (r() - 0.4) * 18
    const m = 2 + Math.floor(r() * 3)
    const spread: number[] = Array.from({ length: m * 2 }, () => r() - 0.5)
    const L = len * (0.6 + r() * 0.7)
    wrap(S, r() * S, r() * S, len + 4, (x, y) => {
      ctx.strokeStyle = tone(b, k, w)
      ctx.beginPath()
      for (let j = 0; j < m; j++) {
        ctx.moveTo(x + spread[j] * 4, y)
        ctx.quadraticCurveTo(x + spread[j] * 5, y - L * 0.6, x + spread[j] * 5 + spread[m + j] * 7, y - L)
      }
      ctx.stroke()
    })
  }
}

export function slab(ctx: Ctx, x: number, y: number, w: number, h: number, b: string, r: () => number, spread: number): void {
  ctx.fillStyle = tone(b, 1 - spread / 2 + r() * spread, (r() - 0.5) * 7)
  ctx.beginPath()
  ctx.roundRect(x + 1.2, y + 1.2, w - 2.4, h - 2.4, 3)
  ctx.fill()
  // Worn edges: lit above and left, dark below and right.
  ctx.lineWidth = 1.2
  ctx.strokeStyle = 'rgba(255,255,255,0.09)'
  ctx.beginPath()
  ctx.moveTo(x + 2.5, y + h - 4)
  ctx.lineTo(x + 2.5, y + 2.5)
  ctx.lineTo(x + w - 4, y + 2.5)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(0,0,0,0.2)'
  ctx.beginPath()
  ctx.moveTo(x + w - 2.5, y + 4)
  ctx.lineTo(x + w - 2.5, y + h - 2.5)
  ctx.lineTo(x + 4, y + h - 2.5)
  ctx.stroke()
}

export function crack(ctx: Ctx, x: number, y: number, len: number, r: () => number): void {
  let a = r() * 7
  ctx.beginPath()
  ctx.moveTo(x, y)
  for (let i = 0; i < 4; i++) {
    a += (r() - 0.5) * 1.3
    x += (Math.cos(a) * len) / 4
    y += (Math.sin(a) * len) / 4
    ctx.lineTo(x, y)
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.32)'
  ctx.lineWidth = 1.1
  ctx.stroke()
}

export function boards(ctx: Ctx, S: number, r: () => number, b: string, rows: number): void {
  const h = S / rows
  ctx.fillStyle = tone(b, 0.42)
  ctx.fillRect(0, 0, S, S)
  for (let i = 0; i < rows; i++) {
    // Boards of uneven length; the last one runs on into the first of the next tile.
    const cuts: number[] = []
    let x = r() * S * 0.3
    const first = x
    while (x < S + first - 90) {
      cuts.push(x)
      x += S * (0.24 + r() * 0.26)
    }
    cuts.forEach((c, j) => {
      const e = j + 1 < cuts.length ? cuts[j + 1] : cuts[0] + S
      const k = 0.88 + r() * 0.24
      const w = (r() - 0.5) * 8
      const lines = Array.from({ length: 4 }, () => [r(), r() - 0.5, r() - 0.5])
      const knot = r() < 0.22 ? [r(), r()] : null
      for (const off of e > S ? [0, -S] : [0]) {
        const X = c + off
        const W = e - c
        ctx.fillStyle = tone(b, k, w)
        ctx.fillRect(X + 0.8, i * h + 0.8, W - 1.6, h - 1.6)
        ctx.fillStyle = 'rgba(255,235,200,0.07)'
        ctx.fillRect(X + 0.8, i * h + 0.8, W - 1.6, 1.4)
        ctx.strokeStyle = tone(b, k * 0.8, w)
        ctx.lineWidth = 0.9
        for (const [a, p, q] of lines) {
          const y = i * h + 3 + a * (h - 6)
          ctx.beginPath()
          ctx.moveTo(X + 2, y)
          ctx.bezierCurveTo(X + W / 3, y + p * 4, X + (2 * W) / 3, y + q * 4, X + W - 2, y)
          ctx.stroke()
        }
        if (knot) {
          ctx.fillStyle = tone(b, k * 0.66)
          ctx.beginPath()
          ctx.ellipse(X + 14 + knot[0] * (W - 28), i * h + h * (0.35 + knot[1] * 0.3), 3.4, 2.2, 0, 0, 7)
          ctx.fill()
        }
        ctx.fillStyle = 'rgba(15,10,6,0.6)'
        for (const nx of [X + 4, X + W - 5]) for (const ny of [0.25, 0.7]) ctx.fillRect(nx, i * h + h * ny, 1.6, 1.6)
      }
    })
  }
}
