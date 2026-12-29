import type { BridgeMark } from '../../shared/bridges'
import { seeded, tone, type Pt } from './groundKit'

type Ctx = CanvasRenderingContext2D

/**
 * Bridges (shared/bridges.ts), painted into the ground picture in their own frame: x runs along the bridge, y across
 * it. Under the deck: its shadow on the water and what holds it up, only between the banks. On top: the deck, laid the
 * way each kind is built. The rails are lines on the map and are drawn by mapDraw.
 */
export function paintBridge(ctx: Ctx, pts: Pt[], R: number, mark: BridgeMark, fill: string, color: string, seed: number, texture: (fill: string, shift: number) => string | CanvasPattern): void {
  const [p0, p1, , p3] = pts
  const L = Math.hypot(p1.x - p0.x, p1.y - p0.y) * R
  const W = Math.hypot(p3.x - p0.x, p3.y - p0.y) * R
  const turn = Math.atan2(p1.y - p0.y, p1.x - p0.x)
  // Which way the map's lower edge and the shadows lie, seen from the bridge.
  const from = (x: number, y: number): Pt => ({ x: x * Math.cos(turn) + y * Math.sin(turn), y: -x * Math.sin(turn) + y * Math.cos(turn) })
  const down = from(0, 1)
  const fall = from(0.62, 0.78)
  const [b0, b1] = [mark.banks[0] * L, mark.banks[1] * L]
  const u = R / 64
  const r = seeded(seed)
  const style = mark.style
  const wavy = style === 'rock' || style === 'ice' || style === 'roots'
  const c = (k: number, w = 0): string => tone(color, k, w)

  ctx.save()
  ctx.translate(p0.x * R, p0.y * R)
  ctx.rotate(turn)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // Its outline: straight, or wandering for what grew or froze there, and torn where it broke.
  const side: Pt[] = []
  const n = Math.max(2, Math.round(L / (R * 0.45)))
  const sway = (q: number): number => (wavy ? (0.03 + Math.sin(q * 5.1 + seed) * 0.05 + (r() - 0.5) * 0.09) * R : 0)
  // Natural ones spread out where they meet the bank.
  const flare = (x: number): number => (wavy ? Math.max(0, 1 - Math.min(mark.broken === 'start' ? L : x, mark.broken === 'end' ? L : L - x) / (R * 1.1)) ** 2 * R * 0.3 : 0)
  const [lo, hi] = [mark.broken === 'start' ? R * 0.3 : 0, mark.broken === 'end' ? L - R * 0.3 : L]
  const a: Pt[] = []
  const b: Pt[] = []
  for (let i = 0; i <= n; i++) {
    const x = lo + ((hi - lo) * i) / n
    a.push({ x, y: sway(i) - flare(x) })
    b.push({ x, y: W - sway(i + 40) + flare(x) })
  }
  const torn = (x: number, inwards: number, from_: number, to: number): Pt[] => {
    const k = Math.max(3, Math.round(W / (R * 0.2)))
    return Array.from({ length: k + 1 }, (_, i) => ({ x: x + inwards * (i % 2 ? 0.05 + r() * 0.12 : 0.2 + r() * 0.36) * R, y: from_ + ((to - from_) * i) / k }))
  }
  // Natural ones end in a rounded foot rather than a straight cut.
  const shore = (x: number, out: number, from_: number, to: number): Pt[] =>
    wavy ? Array.from({ length: 7 }, (_, i) => ({ x: x + out * Math.sin(((i + 1) / 8) * Math.PI) * R * (0.12 + r() * 0.1), y: from_ + ((to - from_) * (i + 1)) / 8 })) : []
  side.push(...a, ...(mark.broken === 'end' ? torn(L, -1, 0, W) : shore(L, 1, 0, W)), ...b.reverse(), ...(mark.broken === 'start' ? torn(0, 1, W, 0) : shore(0, -1, W, 0)))
  const path = (dx = 0, dy = 0): void => {
    ctx.beginPath()
    side.forEach((p, i) => (i ? ctx.lineTo(p.x + dx, p.y + dy) : ctx.moveTo(p.x + dx, p.y + dy)))
    ctx.closePath()
  }
  const between = (draw: () => void): void => {
    ctx.save()
    ctx.beginPath()
    const [c0, c1] = [mark.broken === 'start' ? -R : b0, mark.broken === 'end' ? L + R : b1]
    ctx.rect(c0, -3 * R, Math.max(0, c1 - c0), W + 6 * R)
    ctx.clip()
    draw()
    ctx.restore()
  }
  const line = (x0: number, y0: number, x1: number, y1: number, col: string, w: number): void => {
    ctx.strokeStyle = col
    ctx.lineWidth = w
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y1)
    ctx.stroke()
  }
  const box = (x: number, y: number, w: number, h: number, f: string, ink = 1.6): void => {
    ctx.fillStyle = f
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, 2 * u)
    ctx.fill()
    ctx.strokeStyle = 'rgba(14,9,5,0.85)'
    ctx.lineWidth = ink * u
    ctx.stroke()
    line(x + 2 * u, y + 1.6 * u, x + w - 2 * u, y + 1.6 * u, 'rgba(255,245,220,0.22)', 1.2 * u)
  }
  const dot = (x: number, y: number, q: number, f: string): void => {
    ctx.fillStyle = f
    ctx.beginPath()
    ctx.arc(x, y, q, 0, 7)
    ctx.fill()
  }
  /** Places along the gap, about `every` squares apart. */
  const along = (every: number, edge = 0.5): number[] => {
    const k = Math.max(1, Math.round((b1 - b0) / (every * R)))
    return Array.from({ length: k }, (_, i) => b0 + ((b1 - b0) * (i + edge)) / k)
  }

  if (style === 'light') {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.shadowColor = color
    ctx.shadowBlur = R * 0.5
    path()
    ctx.fillStyle = color + '55'
    ctx.fill()
    ctx.restore()
    path()
    ctx.fillStyle = color + '88'
    ctx.fill()
    ctx.save()
    ctx.clip()
    for (let x = -W; x < L + W; x += R * 0.34) {
      line(x, 0, x + W / 2, W / 2, 'rgba(255,255,255,0.34)', 1.6 * u)
      line(x + W / 2, W / 2, x, W, 'rgba(255,255,255,0.34)', 1.6 * u)
    }
    for (let i = 0; i < (L * W) / (R * R) * 9; i++) dot(r() * L, r() * W, (1 + r() * 2.4) * u, 'rgba(255,255,255,0.75)')
    ctx.restore()
    path()
    ctx.strokeStyle = 'rgba(245,252,255,0.95)'
    ctx.lineWidth = 3 * u
    ctx.stroke()
    ctx.restore()
    return
  }

  // ------------------------------------------------------------- under it
  const deep = { stone: 0.42, grand: 0.5, wood: 0.3, log: 0.16, planks: 0.09, rope: 0, iron: 0.34, drawbridge: 0.2, pontoon: 0.14, rock: 0.42, ice: 0.34, roots: 0.24, bone: 0.12 }[style] * R
  // The shadow on the water fades out towards the banks.
  const cast = (dark: number): CanvasGradient => {
    const g = ctx.createLinearGradient(b0, 0, b1, 0)
    const q = Math.min(0.45, (R * 0.6) / Math.max(1, b1 - b0))
    g.addColorStop(0, `rgba(3,6,10,${mark.broken === 'start' ? dark : 0})`)
    g.addColorStop(q, `rgba(3,6,10,${dark})`)
    g.addColorStop(1 - q, `rgba(3,6,10,${dark})`)
    g.addColorStop(1, `rgba(3,6,10,${mark.broken === 'end' ? dark : 0})`)
    return g
  }
  between(() => {
    const far = (style === 'pontoon' ? 0.3 : style === 'planks' || style === 'log' ? 0.4 : 0.75) * R
    if (style !== 'rope') {
      ctx.save()
      ctx.filter = `blur(${R * 0.07}px)`
      ctx.fillStyle = cast(0.16)
      for (let i = 1; i <= 5; i++) {
        path((fall.x * (far + deep) * i) / 5, (fall.y * (far + deep) * i) / 5)
        ctx.fill()
      }
      ctx.restore()
    }
    if (style === 'stone' || style === 'grand') {
      // Piers, pointed against the water, standing out from under both sides.
      const out = (style === 'grand' ? 0.42 : 0.3) * R
      const half = (style === 'grand' ? 0.4 : 0.3) * R
      const piers = b1 - b0 > 2.6 * R ? along(style === 'grand' ? 3 : 2.5, 1).slice(0, -1) : []
      for (const x of piers)
        for (const s of [0, 1]) {
          const y = s ? W : 0
          const o = s ? out : -out
          for (const [k, f] of [[1, 'rgba(0,0,0,0.4)'], [0, c(0.62)]] as const) {
            ctx.fillStyle = f
            ctx.beginPath()
            ctx.moveTo(x - half + k * fall.x * R * 0.3, y + k * fall.y * R * 0.3)
            ctx.lineTo(x + k * fall.x * R * 0.3, y + o + k * fall.y * R * 0.3 + down.y * deep * 0.5)
            ctx.lineTo(x + half + k * fall.x * R * 0.3, y + k * fall.y * R * 0.3)
            ctx.closePath()
            ctx.fill()
          }
          ctx.strokeStyle = 'rgba(12,8,5,0.8)'
          ctx.lineWidth = 1.8 * u
          ctx.stroke()
          line(x, y, x, y + o * 0.9, 'rgba(255,245,225,0.25)', 1.6 * u)
        }
    }
    if (style === 'pontoon')
      for (const x of along(1.7)) {
        const [w, h] = [R * 0.52, W / 2 + R * 0.62]
        for (const [f, k, o] of [['rgba(2,8,14,0.45)', 1.06, 5], ['#2a1a0e', 1, 0], ['#7a5433', 0.88, 0], ['#3a2616', 0.64, 0]] as const) {
          ctx.fillStyle = f
          ctx.beginPath()
          ctx.moveTo(x + fall.x * o * u, W / 2 - h * k + fall.y * o * u)
          ctx.bezierCurveTo(x + w * k + fall.x * o * u, W / 2 - h * 0.5, x + w * k + fall.x * o * u, W / 2 + h * 0.5, x + fall.x * o * u, W / 2 + h * k + fall.y * o * u)
          ctx.bezierCurveTo(x - w * k + fall.x * o * u, W / 2 + h * 0.5, x - w * k + fall.x * o * u, W / 2 - h * 0.5, x + fall.x * o * u, W / 2 - h * k + fall.y * o * u)
          ctx.fill()
        }
      }
    if (style === 'wood' || style === 'iron')
      for (const x of along(1.5))
        for (const y of [-0.05 * R, W + 0.05 * R]) {
          const [ex, ey] = [x + down.x * R * 0.42, y + down.y * R * 0.42]
          line(x, y, ex, ey, '#140c06', 0.2 * R)
          line(x, y, ex, ey, style === 'iron' ? '#3c434c' : '#5e4128', 0.13 * R)
          ctx.strokeStyle = 'rgba(210,232,236,0.4)'
          ctx.lineWidth = 1.6 * u
          ctx.beginPath()
          ctx.ellipse(ex, ey, 0.14 * R, 0.08 * R, -turn, 0, 7)
          ctx.stroke()
        }
    // The side that faces the map's lower edge.
    const steps = Math.ceil(deep / 1.5)
    for (let i = steps; i >= 1; i--) {
      const t = i / steps
      path(down.x * deep * t, down.y * deep * t)
      ctx.fillStyle = style === 'ice' ? tone('#7ba9bf', 1 - t * 0.5) : c(0.7 - t * 0.44)
      ctx.fill()
    }
    if (style === 'stone' || style === 'grand' ) {
      // The dark under each arch, on the side that is seen.
      const y = down.y > 0 ? W : 0
      const show = Math.abs(down.y)
      if (show > 0.25)
        for (const x of along(style === 'grand' ? 3 : 2.5)) {
          const half = Math.min((b1 - b0) * 0.4, R * 0.85)
          ctx.fillStyle = 'rgba(4,8,12,0.88)'
          ctx.beginPath()
          ctx.ellipse(x + down.x * deep, y + down.y * deep, half, deep * 0.66 * show, 0, 0, 7)
          ctx.save()
          ctx.clip()
          path(down.x * deep, down.y * deep)
          ctx.fill()
          ctx.restore()
        }
    }
  })

  // Dark where it lies on the ground, all round.
  if (style !== 'rope') {
    ctx.save()
    ctx.filter = `blur(${R * 0.05}px)`
    path(1.5 * u, 2 * u)
    ctx.strokeStyle = 'rgba(6,4,2,0.5)'
    ctx.lineWidth = R * 0.1
    ctx.stroke()
    ctx.restore()
  }

  // ------------------------------------------------------------- the deck
  const deck = (f: string | CanvasPattern): void => {
    path()
    ctx.fillStyle = f
    ctx.fill()
  }
  const rim = (w = 2.2, col = 'rgba(14,9,5,0.9)'): void => {
    path()
    ctx.strokeStyle = col
    ctx.lineWidth = w * u
    ctx.stroke()
  }
  const inside = (draw: () => void): void => {
    ctx.save()
    path()
    ctx.clip()
    draw()
    ctx.restore()
  }
  /** Boards laid across, one after another. */
  const across = (w: number, gap: number, o: { skew?: number; over?: number; missing?: number; bone?: boolean } = {}): void => {
    const [s0, s1] = [mark.broken === 'start' ? R * 0.12 : 0, mark.broken === 'end' ? L - R * 0.12 : L]
    const k = Math.max(1, Math.round((s1 - s0) / w))
    const real = (s1 - s0) / k
    for (let i = 0; i < k; i++) {
      const tornEnd = (mark.broken === 'end' && i > k - 3) || (mark.broken === 'start' && i < 2)
      if (r() < (o.missing ?? 0) && i > 1 && i < k - 2) continue
      const x = s0 + real * i
      const [y0, y1] = [-(o.over ?? 0) * r() * R + (tornEnd ? r() * W * 0.3 : 0), W + (o.over ?? 0) * r() * R - (tornEnd ? r() * W * 0.35 : 0)]
      ctx.save()
      ctx.translate(x + real / 2, W / 2)
      ctx.rotate((r() - 0.5) * (o.skew ?? 0) * (tornEnd ? 5 : 1))
      ctx.translate(-real / 2, -W / 2)
      const K = 0.82 + r() * 0.36
      if (o.bone) {
        const m = real / 2
        for (const [q, f] of [[real * 0.62, 'rgba(14,9,5,0.9)'], [real * 0.44, c(K)]] as const) {
          line(m, y0 + q, m, y1 - q, f, q)
          for (const y of [y0 + real * 0.32, y1 - real * 0.32]) for (const s of [-1, 1]) dot(m + s * real * 0.17, y, q * 0.62, f)
        }
        line(m - real * 0.08, y0 + real, m - real * 0.08, y1 - real, 'rgba(255,255,245,0.35)', real * 0.09)
      } else {
        ctx.fillStyle = c(0.3)
        ctx.fillRect(0, y0 - 1 * u, real - gap * R, y1 - y0 + 2 * u)
        ctx.fillStyle = c(K, (r() - 0.5) * 8)
        ctx.fillRect(1.2 * u, y0, real - gap * R - 2.4 * u, y1 - y0)
        ctx.strokeStyle = c(K * 0.76)
        ctx.lineWidth = u
        for (let g = 0; g < 3; g++) {
          const at = (0.2 + r() * 0.6) * (real - gap * R)
          ctx.beginPath()
          ctx.moveTo(at, y0 + 2 * u)
          ctx.bezierCurveTo(at + (r() - 0.5) * 5 * u, y0 + (y1 - y0) / 3, at + (r() - 0.5) * 5 * u, y0 + ((y1 - y0) * 2) / 3, at, y1 - 2 * u)
          ctx.stroke()
        }
        line(2.4 * u, y0 + 2 * u, 2.4 * u, y1 - 2 * u, 'rgba(255,238,205,0.2)', 1.4 * u)
        for (const y of [0.1, 0.9]) for (const q of [0.3, 0.68]) dot((real - gap * R) * q, y0 + (y1 - y0) * y, 1.4 * u, 'rgba(12,8,4,0.8)')
      }
      ctx.restore()
    }
  }
  /** Something long and round laid along the bridge: a log, a beam. */
  const trunk = (y: number, h: number, x0: number, x1: number, k: number): void => {
    const g = ctx.createLinearGradient(0, y, 0, y + h)
    g.addColorStop(0, c(k * 0.75))
    g.addColorStop(0.35, c(k * 1.22))
    g.addColorStop(1, c(k * 0.45))
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.roundRect(x0, y, x1 - x0, h, h * 0.24)
    ctx.fill()
    ctx.strokeStyle = 'rgba(14,9,5,0.9)'
    ctx.lineWidth = 1.8 * u
    ctx.stroke()
    ctx.lineWidth = 1.1 * u
    ctx.strokeStyle = c(k * 0.55)
    for (let i = 0; i < (x1 - x0) / (R * 0.5); i++) {
      const [x, q] = [x0 + h * 0.3 + r() * (x1 - x0 - R * 0.9), y + h * (0.15 + r() * 0.7)]
      ctx.beginPath()
      ctx.moveTo(x, q)
      ctx.quadraticCurveTo(x + R * 0.25, q + (r() - 0.5) * 5 * u, x + R * (0.35 + r() * 0.4), q)
      ctx.stroke()
    }
    for (const x of [x0, x1 - h * 0.18]) {
      ctx.fillStyle = c(1.45, 6)
      ctx.beginPath()
      ctx.ellipse(x + h * 0.09, y + h / 2, h * 0.13, h * 0.44, 0, 0, 7)
      ctx.fill()
      ctx.stroke()
    }
  }
  const posts = (f: string, q: number): void => {
    for (const x of [0.16 * R, L - 0.16 * R]) for (const y of [0, W]) {
      if ((mark.broken === 'end' && x > L / 2) || (mark.broken === 'start' && x < L / 2)) continue
      dot(x + 3 * u, y + 4 * u, q * R, 'rgba(0,0,0,0.35)')
      dot(x, y, q * R, '#120b06')
      dot(x, y, q * R - 2 * u, f)
      dot(x - q * R * 0.25, y - q * R * 0.25, q * R * 0.36, 'rgba(255,240,210,0.35)')
    }
  }

  switch (style) {
    case 'stone':
    case 'grand': {
      deck(texture(fill, seed % 7))
      inside(() => {
        // Rounded over the middle: a little lighter along its crown, darker at the sides.
        const g = ctx.createLinearGradient(0, 0, 0, W)
        g.addColorStop(0, 'rgba(0,0,0,0.3)')
        g.addColorStop(0.3, 'rgba(255,248,230,0.05)')
        g.addColorStop(0.6, 'rgba(255,248,230,0.07)')
        g.addColorStop(1, 'rgba(0,0,0,0.32)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, L, W)
        // Kerbs of long stones, and a sill at each end.
        const h = 0.2 * R
        for (const y of [0, W - h]) for (let x = 0, i = 0; x < L; i++) {
          const w = R * (0.42 + r() * 0.24)
          box(x, y, Math.min(w, L - x), h, c(1.02 + r() * 0.24), 1.3)
          x += w
        }
        for (const x of [0, L - 0.24 * R]) for (let y = 0; y < W; ) {
          const w = R * (0.36 + r() * 0.2)
          box(x, y, 0.24 * R, Math.min(w, W - y), c(0.95 + r() * 0.24), 1.3)
          y += w
        }
      })
      rim(2.4)
      break
    }
    case 'wood':
      for (const y of [-0.05 * R, W - 0.05 * R]) line(mark.broken === 'start' ? R * 0.3 : 0, y + 0.05 * R, mark.broken === 'end' ? L - R * 0.3 : L, y + 0.05 * R, c(0.42), 0.16 * R)
      across(0.24 * R, 0.012, { skew: 0.012, over: 0.05 })
      for (const y of [0.1 * R, W - 0.1 * R]) {
        line(mark.broken === 'start' ? R * 0.4 : 2 * u, y, mark.broken === 'end' ? L - R * 0.4 : L - 2 * u, y, 'rgba(12,8,4,0.8)', 0.12 * R)
        line(mark.broken === 'start' ? R * 0.4 : 2 * u, y, mark.broken === 'end' ? L - R * 0.4 : L - 2 * u, y, c(1.12), 0.08 * R)
      }
      posts(c(1.05), 0.15)
      break
    case 'log': {
      const k = Math.max(1, Math.round(W / (R * 0.52)))
      for (let i = 0; i < k; i++) trunk((W * i) / k + u, W / k - 2 * u, mark.broken === 'start' ? r() * R * 0.4 : r() * 0.16 * R, L - (mark.broken === 'end' ? r() * R * 0.4 : r() * 0.16 * R), 0.9 + r() * 0.25)
      for (const x of [0.6 * R, L - 0.6 * R]) if (k > 1) for (const [w, f] of [[0.13, '#1a1008'], [0.08, '#c8ac74']] as const) line(x, 2 * u, x, W - 2 * u, f, w * R)
      break
    }
    case 'planks': {
      const k = Math.max(2, Math.round(W / (R * 0.36)))
      for (let i = 0; i < k; i++) {
        const [x0, x1] = [r() * 0.3 * R, L - r() * 0.3 * R]
        const y = (W * i) / k
        ctx.save()
        ctx.translate(L / 2, y + W / k / 2)
        ctx.rotate(((r() - 0.5) * 0.05 * R) / L)
        ctx.translate(-L / 2, -(W / k) / 2)
        const K = 0.84 + r() * 0.3
        box(x0, u, x1 - x0, W / k - 2 * u, c(K))
        for (let g = 0; g < 4; g++) {
          const q = (0.2 + r() * 0.6) * (W / k)
          line(x0 + R * 0.1, q, x1 - R * 0.1, q + (r() - 0.5) * 3 * u, c(K * 0.74), u)
        }
        ctx.restore()
      }
      break
    }
    case 'rope':
      // Boards hung in ropes: the gaps show what lies below.
      ctx.save()
      ctx.translate(fall.x * R * 0.8, fall.y * R * 0.8)
      ctx.globalAlpha *= 0.34
      ctx.filter = `blur(${R * 0.05}px)`
      ctx.fillStyle = cast(1)
      between(() => { for (let x = 0; x < L; x += R * 0.26) ctx.fillRect(x, 0, R * 0.18, W) })
      ctx.restore()
      for (const y of [0.14 * W, 0.86 * W]) {
        line(0, y, L, y, '#1a1008', 0.11 * R)
        line(0, y, L, y, '#b99a62', 0.065 * R)
      }
      across(0.25 * R, 0.07, { skew: 0.14, missing: 0.05 })
      for (const y of [0.06 * W, 0.94 * W]) for (let x = 0; x < L; x += 0.25 * R) dot(x + 0.09 * R, y, 0.035 * R, '#c8ac74')
      posts('#7a5636', 0.17)
      break
    case 'iron':
      deck(texture(fill, seed % 5))
      inside(() => {
        for (const y of [0, W - 0.18 * R]) {
          box(0, y, L, 0.18 * R, c(0.7))
          for (let x = 0.12 * R; x < L; x += 0.24 * R) dot(x, y + 0.09 * R, 2.4 * u, c(1.5))
        }
        for (const x of along(1.5, 0)) box(x - 0.05 * R, 0.18 * R, 0.1 * R, W - 0.36 * R, c(0.78))
      })
      rim(2.4)
      break
    case 'drawbridge':
      deck(c(0.4))
      inside(() => across(0.32 * R, 0.008))
      inside(() => {
        for (const y of [0.14 * W, 0.5 * W, 0.86 * W]) {
          box(-4, y - 0.06 * R, L + 8, 0.12 * R, '#3e434b')
          for (let x = 0.2 * R; x < L; x += 0.42 * R) dot(x, y, 2.6 * u, '#9aa2ae')
        }
        for (const x of [0, L - 0.14 * R]) box(x, 0, 0.14 * R, W, '#343840')
      })
      rim(2.6)
      for (const y of [0.1 * R, W - 0.1 * R]) {
        ctx.strokeStyle = '#a4acb8'
        ctx.lineWidth = 3 * u
        ctx.beginPath()
        ctx.arc(L - 0.4 * R, y + (y < W / 2 ? 0.14 : -0.14) * R, 0.1 * R, 0, 7)
        ctx.stroke()
      }
      break
    case 'pontoon':
      across(0.24 * R, 0.012, { skew: 0.02, over: 0.07 })
      for (const y of [0.12 * R, W - 0.12 * R]) {
        line(0, y, L, y, 'rgba(12,8,4,0.8)', 0.11 * R)
        line(0, y, L, y, '#b99a62', 0.055 * R)
      }
      break
    case 'rock':
      deck(texture(fill, seed % 5))
      inside(() => {
        for (let i = 0; i < (L / R) * 4; i++) {
          const [x, y] = [r() * L, r() * W]
          const q = (0.12 + r() * 0.2) * R
          ctx.fillStyle = r() < 0.5 ? c(1.25) : c(0.7)
          ctx.globalAlpha = 0.4
          ctx.beginPath()
          for (let k = 0; k < 6; k++) ctx.lineTo(x + Math.cos(k * 1.05) * q * (0.7 + r() * 0.5), y + Math.sin(k * 1.05) * q * (0.5 + r() * 0.4))
          ctx.fill()
          ctx.globalAlpha = 1
        }
        path(0.03 * R, 0.04 * R)
        ctx.strokeStyle = c(1.6)
        ctx.globalAlpha = 0.5
        ctx.lineWidth = 0.1 * R
        ctx.stroke()
        ctx.globalAlpha = 1
      })
      rim(2.6)
      break
    case 'ice':
      deck(texture(fill, seed % 5))
      inside(() => {
        path()
        ctx.strokeStyle = 'rgba(240,250,255,0.75)'
        ctx.lineWidth = 0.22 * R
        ctx.stroke()
        for (let i = 0; i < L / R; i++) {
          let [x, y] = [r() * L, r() * W]
          ctx.beginPath()
          ctx.moveTo(x, y)
          for (let q = 0; q < 4; q++) ctx.lineTo((x += (r() - 0.5) * R * 0.7), (y += (r() - 0.5) * R * 0.5))
          ctx.strokeStyle = 'rgba(255,255,255,0.75)'
          ctx.lineWidth = 1.6 * u
          ctx.stroke()
        }
      })
      rim(1.8, 'rgba(50,92,120,0.9)')
      break
    case 'roots': {
      deck(c(0.42))
      // Living wood wound together, thicker towards the banks.
      const k = Math.max(5, Math.round(W / (R * 0.13)))
      const strands = Array.from({ length: k }, (_, i) => ({ y: (W * (i + 0.5)) / k, p: r() * 7, w: (0.09 + r() * 0.11) * R, K: 0.8 + r() * 0.6 })).sort(() => r() - 0.5)
      for (const s of strands)
        for (const [w, f] of [[s.w + 3.4 * u, 'rgba(14,9,4,0.9)'], [s.w, c(s.K)], [s.w * 0.3, c(s.K * 1.4)]] as const) {
          ctx.strokeStyle = f
          ctx.lineWidth = w
          ctx.beginPath()
          for (let x = -0.1 * R; x <= L + 0.1 * R; x += R * 0.14) {
            const spread = 1 + Math.max(0, 1 - Math.min(x, L - x) / R) * 0.5
            ctx.lineTo(x, W / 2 + (s.y - W / 2) * spread * 0.86 + Math.sin(x / (R * 0.52) + s.p) * W * 0.11)
          }
          ctx.stroke()
        }
      for (let i = 0; i < (L / R) * 7; i++) {
        const [x, y] = [r() * L, r() * W]
        const t = r() * 7
        ctx.fillStyle = tone('#6d9040', 0.75 + r() * 0.6)
        ctx.beginPath()
        ctx.ellipse(x, y, 4.4 * u, 2.4 * u, t, 0, 7)
        ctx.fill()
      }
      break
    }
    case 'bone':
      across(0.23 * R, 0, { skew: 0.1, over: 0.06, bone: true })
      for (let x = 0.1 * R; x < L; x += 0.2 * R) box(x, W / 2 - 0.09 * R, 0.17 * R, 0.18 * R, c(1.08 + r() * 0.12))
      break
  }
  ctx.restore()
}
