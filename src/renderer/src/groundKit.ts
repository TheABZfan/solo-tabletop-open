export type Pt = { x: number; y: number }

/** The same run of random numbers every time for the same seed. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A colour made lighter or darker (k), and a little warmer or cooler (w). */
export function tone(hex: string, k: number, w = 0): string {
  const n = parseInt(hex.slice(1), 16)
  const c = (v: number): number => Math.max(0, Math.min(255, Math.round(v)))
  return `rgb(${c(((n >> 16) & 255) * k + w)},${c(((n >> 8) & 255) * k)},${c((n & 255) * k - w)})`
}

/** Draw an area's edge, but not where another part of the same ground (`beside`) carries on past it. */
export function edge(ctx: CanvasRenderingContext2D, beside: Pt[][], R: number, draw: (c: CanvasRenderingContext2D) => void): void {
  if (!beside.length) {
    ctx.save()
    draw(ctx)
    ctx.restore()
    return
  }
  const cv = document.createElement('canvas')
  cv.width = ctx.canvas.width
  cv.height = ctx.canvas.height
  const c = cv.getContext('2d')!
  c.save()
  draw(c)
  c.restore()
  c.globalCompositeOperation = 'destination-out'
  c.lineWidth = R * 1.1
  c.lineJoin = 'round'
  for (const pts of beside) {
    c.beginPath()
    pts.forEach((p, i) => (i ? c.lineTo(p.x * R, p.y * R) : c.moveTo(p.x * R, p.y * R)))
    c.closePath()
    c.fill()
    c.stroke()
  }
  ctx.drawImage(cv, 0, 0)
}
