import type { TerrainName } from '../../shared/terrain'
import { edge, seeded, tone, type Pt } from './groundKit'

type Ctx = CanvasRenderingContext2D

/**
 * The marks that say what kind of ground an area is: thorns, reeds, broken stone, stakes, and water by its
 * depth. Drawn over the area's own texture, a few to a square, so each kind reads at table size.
 */

const extent = (pts: Pt[]): [number, number, number, number] => [
  Math.min(...pts.map((p) => p.x)),
  Math.min(...pts.map((p) => p.y)),
  Math.max(...pts.map((p) => p.x)),
  Math.max(...pts.map((p) => p.y))
]

function pathOf(pts: Pt[], R: number): Path2D {
  const p = new Path2D()
  pts.forEach((q, i) => (i ? p.lineTo(q.x * R, q.y * R) : p.moveTo(q.x * R, q.y * R)))
  p.closePath()
  return p
}

/** Water by depth: pale with the bed showing through where you can wade, dark where you must swim. */
export function paintWater(ctx: Ctx, pts: Pt[], R: number, terrain: TerrainName | null, seed: number, beside: Pt[][] = []): void {
  const r = seeded(seed)
  const [x0, y0, x1, y1] = extent(pts)
  const w = x1 - x0
  const h = y1 - y0
  const path = pathOf(pts, R)
  const at = (): [number, number] => [(x0 + r() * w) * R, (y0 + r() * h) * R]
  ctx.save()
  ctx.clip(path)
  if (terrain === 'shallow-water') {
    ctx.fillStyle = 'rgba(134,194,178,0.52)'
    ctx.fillRect(x0 * R, y0 * R, w * R, h * R)
    // Stones on the bed.
    for (let i = 0; i < Math.min(8000, w * h * 9); i++) {
      const s = (0.03 + r() * 0.06) * R
      const [x, y] = at()
      ctx.fillStyle = r() < 0.5 ? 'rgba(92,88,70,0.5)' : 'rgba(204,204,170,0.42)'
      ctx.beginPath()
      ctx.ellipse(x, y, s, s * 0.7, r() * 3, 0, 7)
      ctx.fill()
    }
  } else if (terrain === 'rapids') {
    // White water, streaming the long way of the area.
    ctx.fillStyle = 'rgba(20,60,84,0.3)'
    ctx.fillRect(x0 * R, y0 * R, w * R, h * R)
    // The way it runs: along the longest side of its outline.
    let [best, t] = [0, 0]
    pts.forEach((p, i) => {
      for (const k of pts.length < 7 ? [1] : [2, 3, 5]) {
        const q = pts[(i + k) % pts.length]
        const d = Math.hypot(q.x - p.x, q.y - p.y)
        if (d > best) [best, t] = [d, Math.atan2(q.y - p.y, q.x - p.x)]
      }
    })
    ctx.lineCap = 'round'
    for (let i = 0; i < Math.min(6000, w * h * 7); i++) {
      const [x, y] = at()
      const L = (0.25 + r() * 0.7) * R
      const [cx, cy] = [Math.cos(t), Math.sin(t)]
      const bend = (r() - 0.5) * 0.3 * R
      ctx.strokeStyle = r() < 0.55 ? `rgba(240,250,252,${0.3 + r() * 0.5})` : `rgba(12,46,66,${0.2 + r() * 0.25})`
      ctx.lineWidth = R * (0.025 + r() * 0.05)
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.quadraticCurveTo(x + cx * L * 0.5 - cy * bend, y + cy * L * 0.5 + cx * bend, x + cx * L, y + cy * L)
      ctx.stroke()
    }
    for (let i = 0; i < Math.min(700, w * h * 0.55); i++) {
      // Rocks with foam piled against them.
      const [x, y] = at()
      const q = (0.1 + r() * 0.12) * R
      ctx.fillStyle = 'rgba(244,251,252,0.85)'
      for (let k = 0; k < 7; k++) {
        ctx.beginPath()
        ctx.arc(x + (r() - 0.5) * q * 2.8, y + (r() - 0.5) * q * 2.8, q * (0.3 + r() * 0.5), 0, 7)
        ctx.fill()
      }
      ctx.fillStyle = '#4b5054'
      ctx.beginPath()
      ctx.ellipse(x, y, q, q * 0.75, r() * 3, 0, 7)
      ctx.fill()
      ctx.fillStyle = 'rgba(170,180,184,0.6)'
      ctx.beginPath()
      ctx.ellipse(x - q * 0.25, y - q * 0.2, q * 0.4, q * 0.25, 0, 0, 7)
      ctx.fill()
    }
  } else if (terrain === 'deep-water') {
    ctx.fillStyle = 'rgba(4,18,42,0.62)'
    ctx.fillRect(x0 * R, y0 * R, w * R, h * R)
    edge(ctx, beside, R, (c) => {
      c.filter = `blur(${R * 0.2}px)`
      c.strokeStyle = 'rgba(52,112,134,0.8)'
      c.lineWidth = R * 0.5
      c.stroke(path)
    })
    // Long slow swells.
    ctx.lineCap = 'round'
    for (let i = 0; i < Math.min(2000, w * h * 0.5); i++) {
      const [x, y] = at()
      const L = (0.4 + r() * 0.5) * R
      ctx.strokeStyle = `rgba(150,196,220,${0.18 + r() * 0.18})`
      ctx.lineWidth = R * 0.035
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.bezierCurveTo(x + L * 0.3, y - R * 0.09, x + L * 0.6, y + R * 0.09, x + L, y)
      ctx.stroke()
    }
  } else {
    edge(ctx, beside, R, (c) => {
      c.filter = `blur(${R * 0.28}px)`
      c.strokeStyle = 'rgba(150,196,180,0.42)'
      c.lineWidth = R * 0.75
      c.stroke(path)
    })
  }
  if (terrain !== 'deep-water') {
    edge(ctx, beside, R, (c) => {
      c.strokeStyle = 'rgba(225,240,235,0.4)'
      c.lineWidth = R * 0.07
      c.stroke(path)
    })
  }
  ctx.restore()
}

export function paintTerrain(ctx: Ctx, pts: Pt[], R: number, terrain: TerrainName, seed: number): void {
  const r = seeded(seed)
  const path = pathOf(pts, R)
  const [x0, y0, x1, y1] = extent(pts)
  const u = R / 64
  const spots = (gap: number, draw: (x: number, y: number) => void): void => {
    for (let y = y0 + gap / 2; y < y1; y += gap)
      for (let x = x0 + gap / 2; x < x1; x += gap) {
        const px = (x + (r() - 0.5) * gap * 0.8) * R
        const py = (y + (r() - 0.5) * gap * 0.8) * R
        if (ctx.isPointInPath(path, px, py)) draw(px, py)
      }
  }
  const tuft = (x: number, y: number, c: string): void => {
    ctx.strokeStyle = c
    ctx.lineWidth = 2 * u
    const L = (8 + r() * 6) * u
    ctx.beginPath()
    for (const q of [-0.7, -0.2, 0.3, 0.8]) {
      ctx.moveTo(x, y)
      ctx.quadraticCurveTo(x + q * 4 * u, y - L * 0.6, x + q * 11 * u, y - L)
    }
    ctx.stroke()
  }
  ctx.save()
  ctx.lineCap = 'round'
  switch (terrain) {
    case 'brambles': {
      // A dark tangle of thorny canes with red berries.
      const canes: [number, string, number][] = [
        [0.26, '#1b2715', 6],
        [0.3, '#5b4638', 2.8],
        [0.42, '#8d705a', 2]
      ]
      for (const [gap, col, w] of canes)
        spots(gap, (x, y) => {
          const t = r() * 7
          const L = (18 + r() * 20) * u
          const c = (r() - 0.5) * 2.4
          const ex = x + Math.cos(t) * L
          const ey = y + Math.sin(t) * L
          const mx = x + Math.cos(t + c) * L * 0.7
          const my = y + Math.sin(t + c) * L * 0.7
          ctx.strokeStyle = col
          ctx.lineWidth = w * u
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.quadraticCurveTo(mx, my, ex, ey)
          if (w < 4)
            for (const q of [0.3, 0.6, 0.85]) {
              const bx = (1 - q) * (1 - q) * x + 2 * q * (1 - q) * mx + q * q * ex
              const by = (1 - q) * (1 - q) * y + 2 * q * (1 - q) * my + q * q * ey
              ctx.moveTo(bx, by)
              ctx.lineTo(bx + Math.cos(t + 1.6) * 5 * u, by + Math.sin(t + 1.6) * 5 * u)
            }
          ctx.stroke()
        })
      spots(0.34, (x, y) => {
        ctx.fillStyle = r() < 0.5 ? '#b82a40' : '#55853a'
        ctx.beginPath()
        ctx.arc(x, y, (2.2 + r() * 1.4) * u, 0, 7)
        ctx.fill()
      })
      break
    }
    case 'reeds':
      spots(0.19, (x, y) => {
        const L = (16 + r() * 14) * u
        const lean = (r() - 0.4) * 9 * u
        ctx.strokeStyle = tone('#97a552', 0.7 + r() * 0.6)
        ctx.lineWidth = 2 * u
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.quadraticCurveTo(x, y - L * 0.6, x + lean, y - L)
        ctx.stroke()
        if (r() < 0.3) {
          ctx.strokeStyle = '#5c3a1e'
          ctx.lineWidth = 4 * u
          ctx.beginPath()
          ctx.moveTo(x + lean * 0.8, y - L * 0.82)
          ctx.lineTo(x + lean, y - L)
          ctx.stroke()
        }
      })
      break
    case 'mud':
      // Wet, glossy hollows.
      spots(0.6, (x, y) => {
        const a = (9 + r() * 13) * u
        const t = (r() - 0.5) * 0.8
        ctx.fillStyle = 'rgba(18,12,6,0.55)'
        ctx.beginPath()
        ctx.ellipse(x, y, a, a * 0.5, t, 0, 7)
        ctx.fill()
        ctx.strokeStyle = 'rgba(190,168,128,0.6)'
        ctx.lineWidth = 2 * u
        ctx.beginPath()
        ctx.ellipse(x, y, a, a * 0.5, t, 3.4, 5.6)
        ctx.stroke()
      })
      break
    case 'marsh':
      spots(0.85, (x, y) => {
        const a = (12 + r() * 14) * u
        ctx.fillStyle = 'rgba(28,56,66,0.8)'
        ctx.beginPath()
        ctx.ellipse(x, y, a, a * 0.5, 0, 0, 7)
        ctx.fill()
        ctx.strokeStyle = 'rgba(180,214,212,0.4)'
        ctx.lineWidth = 1.5 * u
        ctx.stroke()
      })
      spots(0.6, (x, y) => tuft(x, y, '#879b54'))
      break
    case 'undergrowth':
      spots(0.36, (x, y) => tuft(x, y, r() < 0.5 ? '#658a3c' : '#958f44'))
      break
    case 'rubble':
    case 'gravel':
      // Broken, angular stones.
      spots(terrain === 'rubble' ? 0.36 : 0.27, (x, y) => {
        const a = (terrain === 'rubble' ? 6 + r() * 9 : 2.6 + r() * 3) * u
        const n = 5 + Math.floor(r() * 2)
        const p = Array.from({ length: n }, (_, i) => {
          const t = (i / n) * 6.283 + r() * 0.5
          const q = a * (0.75 + r() * 0.35)
          return { x: Math.cos(t) * q, y: Math.sin(t) * q * 0.85 }
        })
        const poly = (d: number, f: string): void => {
          ctx.fillStyle = f
          ctx.beginPath()
          for (const v of p) ctx.lineTo(x + v.x + d * 0.7, y + v.y + d)
          ctx.closePath()
          ctx.fill()
        }
        poly(3.5 * u, 'rgba(0,0,0,0.42)')
        poly(0, tone('#958f84', 0.75 + r() * 0.45))
      })
      break
    case 'soft-sand':
      // Wind ripples: a shaded line with a lit crest along it, all lying the same way.
      spots(0.75, (x, y) => {
        const w = (16 + r() * 16) * u
        const lift = (5 + r() * 4) * u
        for (const [dy, color, width] of [[0, 'rgba(112,78,34,0.5)', 2.4], [-2.6, 'rgba(255,238,196,0.55)', 1.6]] as const) {
          ctx.strokeStyle = color
          ctx.lineWidth = width * u
          ctx.beginPath()
          ctx.moveTo(x - w, y + lift * 0.5 + dy * u)
          ctx.quadraticCurveTo(x - w * 0.3, y - lift + dy * u, x + w, y + lift * 0.3 + dy * u)
          ctx.stroke()
        }
      })
      break
    case 'salt':
      spots(0.4, (x, y) => {
        const a = (8 + r() * 7) * u
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'
        ctx.lineWidth = 1.8 * u
        ctx.beginPath()
        for (let i = 0; i <= 6; i++) ctx.lineTo(x + Math.cos((i / 6) * 6.283) * a, y + Math.sin((i / 6) * 6.283) * a * 0.8)
        ctx.stroke()
      })
      break
    case 'deep-snow':
      spots(0.6, (x, y) => {
        const a = (14 + r() * 12) * u
        ctx.strokeStyle = 'rgba(86,116,160,0.6)'
        ctx.lineWidth = 2.6 * u
        ctx.beginPath()
        ctx.ellipse(x, y, a, a * 0.4, 0, 0.2, 2.9)
        ctx.stroke()
      })
      break
    case 'ice':
      spots(1, (x, y) => {
        const t = r() * 7
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'
        ctx.lineWidth = 1.8 * u
        ctx.beginPath()
        for (const q of [0, 2.2, 4]) {
          ctx.moveTo(x, y)
          ctx.lineTo(x + Math.cos(t + q) * 26 * u, y + Math.sin(t + q) * 20 * u)
        }
        ctx.stroke()
      })
      break
    case 'stakes':
      spots(0.42, (x, y) => {
        const line = (c: string, w: number, d: number): void => {
          ctx.strokeStyle = c
          ctx.lineWidth = w * u
          ctx.beginPath()
          ctx.moveTo(x + d * u, y + 10 * u)
          ctx.lineTo(x + (7 + d) * u, y - 8 * u)
          ctx.stroke()
        }
        line('rgba(0,0,0,0.45)', 6, 4)
        line('#a27a4c', 5, 0)
        ctx.fillStyle = '#f0dcb2'
        ctx.beginPath()
        ctx.moveTo(x + 4 * u, y - 8 * u)
        ctx.lineTo(x + 10 * u, y - 19 * u)
        ctx.lineTo(x + 10 * u, y - 6 * u)
        ctx.fill()
      })
      break
    case 'webs':
      spots(0.8, (x, y) => {
        ctx.strokeStyle = 'rgba(235,235,240,0.6)'
        ctx.lineWidth = 1.3 * u
        ctx.beginPath()
        for (let i = 0; i < 7; i++) {
          ctx.moveTo(x, y)
          ctx.lineTo(x + Math.cos(i * 0.9) * 28 * u, y + Math.sin(i * 0.9) * 28 * u)
        }
        for (const q of [9, 17, 24]) {
          ctx.moveTo(x + q * u, y)
          ctx.arc(x, y, q * u, 0, 6.3)
        }
        ctx.stroke()
      })
      break
    case 'ditch':
    case 'pit': {
      // Sunk: dark, in the shadow of its rim, with short strokes down its sides.
      ctx.save()
      ctx.clip(path)
      ctx.fillStyle = terrain === 'pit' ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.3)'
      ctx.fillRect(x0 * R, y0 * R, (x1 - x0) * R, (y1 - y0) * R)
      ctx.filter = `blur(${R * 0.12}px)`
      ctx.translate(R * 0.08, R * 0.12)
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'
      ctx.lineWidth = R * 0.45
      ctx.stroke(path)
      ctx.restore()
      ctx.strokeStyle = 'rgba(222,192,144,0.65)'
      ctx.lineWidth = 2.5 * u
      ctx.stroke(path)
      // Strokes point to whichever side is inside.
      ctx.beginPath()
      let carry = 0
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i]
        const b = pts[(i + 1) % pts.length]
        const len = Math.hypot(b.x - a.x, b.y - a.y)
        if (len < 1e-6) continue
        let d = carry
        for (; d < len; d += 0.24) {
          const x = a.x + ((b.x - a.x) * d) / len
          const y = a.y + ((b.y - a.y) * d) / len
          let nx = -(b.y - a.y) / len
          let ny = (b.x - a.x) / len
          if (!ctx.isPointInPath(path, (x + nx * 0.08) * R, (y + ny * 0.08) * R)) [nx, ny] = [-nx, -ny]
          ctx.moveTo(x * R, y * R)
          ctx.lineTo((x + nx * 0.18) * R, (y + ny * 0.18) * R)
        }
        carry = d - len
      }
      ctx.stroke()
      break
    }
    case 'thin-ice':
      ctx.save()
      ctx.clip(path)
      ctx.fillStyle = 'rgba(38,86,112,0.42)'
      ctx.fillRect(x0 * R, y0 * R, (x1 - x0) * R, (y1 - y0) * R)
      // Dark water shows where it is thinnest, and long cracks run out from there.
      spots(1.5, (x, y) => {
        ctx.fillStyle = 'rgba(14,44,64,0.55)'
        ctx.beginPath()
        ctx.ellipse(x, y, (12 + r() * 16) * u, (8 + r() * 9) * u, r() * 3, 0, 7)
        ctx.fill()
        ctx.strokeStyle = 'rgba(240,250,255,0.9)'
        ctx.lineWidth = 1.6 * u
        ctx.beginPath()
        for (let i = 0; i < 6; i++) {
          let [a, px, py] = [i * 1.05 + r() * 0.6, x, y]
          ctx.moveTo(px, py)
          for (let k = 0; k < 4; k++) {
            a += (r() - 0.5) * 0.9
            ctx.lineTo((px += Math.cos(a) * 13 * u), (py += Math.sin(a) * 13 * u))
          }
        }
        ctx.stroke()
      })
      ctx.restore()
      break
    case 'quicksand':
      ctx.save()
      ctx.clip(path)
      ctx.fillStyle = 'rgba(96,70,36,0.34)'
      ctx.fillRect(x0 * R, y0 * R, (x1 - x0) * R, (y1 - y0) * R)
      spots(1.15, (x, y) => {
        for (let k = 4; k > 0; k--) {
          ctx.strokeStyle = k % 2 ? 'rgba(70,48,20,0.55)' : 'rgba(240,216,166,0.5)'
          ctx.lineWidth = 2 * u
          ctx.beginPath()
          ctx.ellipse(x + r() * 3 * u, y + r() * 3 * u, k * 7.5 * u, k * 5 * u, 0.2, r() * 2, 4.4 + r() * 1.6)
          ctx.stroke()
        }
        ctx.fillStyle = 'rgba(52,34,14,0.7)'
        ctx.beginPath()
        ctx.ellipse(x, y, 5 * u, 3.4 * u, 0, 0, 7)
        ctx.fill()
      })
      ctx.restore()
      break
    case 'tar':
    case 'slime':
    case 'acid': {
      const [deep, lit, bubble] = { tar: ['rgba(9,8,10,0.88)', 'rgba(150,152,170,0.55)', '#17161a'], slime: ['rgba(74,104,28,0.82)', 'rgba(214,240,130,0.7)', '#86ac3c'], acid: ['rgba(112,176,22,0.86)', 'rgba(244,255,170,0.85)', '#c4ee4a'] }[terrain]
      ctx.save()
      ctx.clip(path)
      ctx.fillStyle = deep
      ctx.fillRect(x0 * R, y0 * R, (x1 - x0) * R, (y1 - y0) * R)
      ctx.filter = `blur(${R * 0.1}px)`
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'
      ctx.lineWidth = R * 0.3
      ctx.stroke(path)
      ctx.filter = 'none'
      spots(0.7, (x, y) => {
        const a = (9 + r() * 13) * u
        ctx.strokeStyle = lit
        ctx.lineWidth = 2.4 * u
        ctx.beginPath()
        ctx.ellipse(x, y, a, a * 0.45, (r() - 0.5) * 0.6, 3.5, 5.3)
        ctx.stroke()
      })
      spots(terrain === 'tar' ? 0.8 : 0.42, (x, y) => {
        const a = (2 + r() * 4.5) * u
        ctx.fillStyle = bubble
        ctx.strokeStyle = 'rgba(0,0,0,0.45)'
        ctx.lineWidth = 1.2 * u
        ctx.beginPath()
        ctx.arc(x, y, a, 0, 7)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = lit
        ctx.beginPath()
        ctx.arc(x - a * 0.3, y - a * 0.35, a * 0.32, 0, 7)
        ctx.fill()
      })
      ctx.restore()
      break
    }
    case 'scree':
      // Small stones, slid downhill in long drifts.
      spots(0.2, (x, y) => {
        const a = (2 + r() * 4) * u
        ctx.fillStyle = tone('#8a8378', 0.65 + r() * 0.6)
        ctx.strokeStyle = 'rgba(20,16,12,0.55)'
        ctx.lineWidth = u
        ctx.beginPath()
        ctx.ellipse(x, y, a * 1.3, a * 0.8, r() * 3, 0, 7)
        ctx.fill()
        ctx.stroke()
      })
      spots(0.7, (x, y) => {
        ctx.strokeStyle = 'rgba(30,24,18,0.35)'
        ctx.lineWidth = 3 * u
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + (r() - 0.5) * 8 * u, y + (18 + r() * 16) * u)
        ctx.stroke()
      })
      break
    case 'steep-slope':
      // The short strokes a map maker draws down a slope.
      spots(0.4, (x, y) => {
        const L = (12 + r() * 12) * u
        ctx.strokeStyle = r() < 0.7 ? 'rgba(20,16,10,0.5)' : 'rgba(230,220,190,0.35)'
        ctx.lineWidth = 2.6 * u
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.quadraticCurveTo(x + 2 * u, y + L * 0.5, x - 2 * u, y + L)
        ctx.stroke()
      })
      break
    case 'burning':
      spots(0.34, (x, y) => {
        const L = (10 + r() * 14) * u
        for (const [k, c] of [[1, '#c8360e'], [0.68, '#ff8a22'], [0.36, '#ffe27a']] as const) {
          ctx.fillStyle = c
          ctx.beginPath()
          ctx.moveTo(x - L * 0.34 * k, y)
          ctx.quadraticCurveTo(x - L * 0.4 * k, y - L * 0.6 * k, x + (r() - 0.5) * 4 * u, y - L * 1.3 * k)
          ctx.quadraticCurveTo(x + L * 0.4 * k, y - L * 0.6 * k, x + L * 0.34 * k, y)
          ctx.closePath()
          ctx.fill()
        }
      })
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      spots(0.8, (x, y) => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, R * 0.6)
        g.addColorStop(0, 'rgba(255,120,30,0.4)')
        g.addColorStop(1, 'rgba(255,120,30,0)')
        ctx.fillStyle = g
        ctx.fillRect(x - R * 0.6, y - R * 0.6, R * 1.2, R * 1.2)
      })
      ctx.restore()
      break
    case 'chasm': {
      // Rock walls going down, ledge under ledge, into the dark.
      ctx.save()
      ctx.clip(path)
      for (const [w, c] of [[1.5, 'rgba(120,112,124,0.16)'], [1, 'rgba(130,122,134,0.24)'], [0.55, 'rgba(150,142,152,0.34)'], [0.2, 'rgba(190,182,190,0.45)']] as const) {
        ctx.strokeStyle = c
        ctx.lineWidth = R * w
        ctx.stroke(path)
      }
      ctx.restore()
      break
    }
    case 'clouds': {
      const puffs: [number, number, number][] = []
      spots(0.62, (x, y) => puffs.push([x, y, (22 + r() * 22) * u]))
      ctx.filter = `blur(${R * 0.1}px)`
      for (const [dy, c, k] of [[0.12, 'rgba(120,150,180,0.5)', 1.06], [0, 'rgba(240,246,252,0.75)', 1], [-0.1, 'rgba(255,255,255,0.7)', 0.62]] as const) {
        ctx.fillStyle = c
        ctx.beginPath()
        for (const [x, y, a] of puffs) {
          ctx.moveTo(x + a * k, y + dy * R)
          ctx.arc(x, y + dy * R, a * k, 0, 7)
        }
        ctx.fill()
      }
      ctx.filter = 'none'
      break
    }
    case 'wreckage':
      spots(0.42, (x, y) => {
        const [t, L, w] = [r() * 3.2, (14 + r() * 22) * u, (4 + r() * 4) * u]
        const c = tone(r() < 0.25 ? '#2c2420' : '#7a5636', 0.7 + r() * 0.5)
        ctx.lineCap = 'butt'
        for (const [col, extra] of [['rgba(16,10,6,0.9)', 2.6 * u], [c, 0]] as const) {
          ctx.strokeStyle = col
          ctx.lineWidth = w + extra
          ctx.beginPath()
          ctx.moveTo(x - (Math.cos(t) * (L + extra)) / 2, y - (Math.sin(t) * (L + extra)) / 2)
          ctx.lineTo(x + (Math.cos(t) * (L + extra)) / 2, y + (Math.sin(t) * (L + extra)) / 2)
          ctx.stroke()
        }
      })
      ctx.lineCap = 'round'
      break
    case 'embers':
      spots(0.2, (x, y) => {
        const a = (2 + r() * 5) * u
        ctx.fillStyle = ['#ff6a1a', '#ffb04a', '#8a2a10', '#2a2220', '#4a4442'][Math.floor(r() * 5)]
        ctx.beginPath()
        ctx.ellipse(x, y, a, a * 0.7, r() * 3, 0, 7)
        ctx.fill()
      })
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      spots(0.8, (x, y) => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, R * 0.5)
        g.addColorStop(0, 'rgba(255,110,30,0.34)')
        g.addColorStop(1, 'rgba(255,110,30,0)')
        ctx.fillStyle = g
        ctx.fillRect(x - R / 2, y - R / 2, R, R)
      })
      ctx.restore()
      break
    case 'ash':
      spots(0.6, (x, y) => {
        const a = (14 + r() * 12) * u
        ctx.strokeStyle = r() < 0.5 ? 'rgba(30,28,28,0.5)' : 'rgba(205,200,196,0.42)'
        ctx.lineWidth = 2.4 * u
        ctx.beginPath()
        ctx.ellipse(x, y, a, a * 0.4, 0, 0.2, 2.9)
        ctx.stroke()
        if (r() < 0.4) {
          ctx.strokeStyle = '#1c1a1a'
          ctx.lineWidth = 3 * u
          const t = r() * 7
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x + Math.cos(t) * 11 * u, y + Math.sin(t) * 11 * u)
          ctx.stroke()
        }
      })
      break
    case 'tall-grass':
      spots(0.13, (x, y) => {
        const L = (17 + r() * 15) * u
        const lean = (r() - 0.3) * 12 * u
        ctx.strokeStyle = tone('#7f9443', 0.6 + r() * 0.75)
        ctx.lineWidth = 1.9 * u
        ctx.beginPath()
        ctx.moveTo(x, y + L * 0.4)
        ctx.quadraticCurveTo(x, y - L * 0.2, x + lean, y - L * 0.6)
        ctx.stroke()
        if (r() < 0.16) {
          ctx.strokeStyle = '#cdb568'
          ctx.lineWidth = 3 * u
          ctx.beginPath()
          ctx.moveTo(x + lean * 0.8, y - L * 0.45)
          ctx.lineTo(x + lean, y - L * 0.6)
          ctx.stroke()
        }
      })
      break
    case 'crops':
      // Even rows of standing corn.
      ctx.save()
      ctx.clip(path)
      for (let y = y0 + 0.17; y < y1 + 0.3; y += 0.34)
        for (let x = x0; x < x1; x += 0.1) {
          const [px, py] = [(x + r() * 0.06) * R, (y + (r() - 0.5) * 0.06) * R]
          const L = (13 + r() * 5) * u
          const lean = (r() - 0.35) * 7 * u
          ctx.strokeStyle = tone('#b3973f', 0.62 + r() * 0.5)
          ctx.lineWidth = 1.7 * u
          ctx.beginPath()
          ctx.moveTo(px, py)
          ctx.lineTo(px + lean, py - L)
          ctx.stroke()
          ctx.strokeStyle = tone('#e0c064', 0.85 + r() * 0.3)
          ctx.lineWidth = 3.4 * u
          ctx.beginPath()
          ctx.moveTo(px + lean * 0.7, py - L * 0.7)
          ctx.lineTo(px + lean, py - L)
          ctx.stroke()
        }
      ctx.restore()
      break
    case 'vines':
    case 'roots': {
      const wood = terrain === 'roots'
      spots(wood ? 0.5 : 0.55, (x, y) => {
        const t = r() * 7
        const L = (24 + r() * 26) * u
        const p = [0, 1, 2, 3].map((i) => [x + Math.cos(t + (r() - 0.5) * 1.5) * L * i * 0.4, y + Math.sin(t + (r() - 0.5) * 1.5) * L * i * 0.4])
        const w = (wood ? 4 + r() * 6 : 2.4) * u
        for (const [k, col] of [[w + 3 * u, 'rgba(10,7,3,0.7)'], [w, wood ? tone('#7a5c3a', 0.75 + r() * 0.5) : '#4c6a2c'], [w * 0.3, wood ? 'rgba(230,200,150,0.35)' : '#7c9a48']] as const) {
          ctx.strokeStyle = col
          ctx.lineWidth = k
          ctx.beginPath()
          ctx.moveTo(p[0][0], p[0][1])
          ctx.bezierCurveTo(p[1][0], p[1][1], p[2][0], p[2][1], p[3][0], p[3][1])
          ctx.stroke()
        }
        if (!wood)
          for (let i = 0; i < 7; i++) {
            const q = p[1 + Math.floor(r() * 3)]
            ctx.fillStyle = tone('#6b9438', 0.65 + r() * 0.7)
            ctx.beginPath()
            ctx.ellipse(q[0] + (r() - 0.5) * 18 * u, q[1] + (r() - 0.5) * 18 * u, 5 * u, 3.2 * u, r() * 3, 0, 7)
            ctx.fill()
          }
      })
      break
    }
    case 'fungus':
      spots(0.26, (x, y) => {
        const a = (3 + r() * 6.5) * u
        const c = ['#b98a5a', '#8a5a9a', '#c8b89a', '#5a8a86'][Math.floor(r() * 4)]
        ctx.fillStyle = 'rgba(0,0,0,0.35)'
        ctx.beginPath()
        ctx.ellipse(x + 2 * u, y + 3 * u, a, a * 0.8, 0, 0, 7)
        ctx.fill()
        ctx.fillStyle = tone(c, 0.8 + r() * 0.35)
        ctx.strokeStyle = 'rgba(20,12,8,0.7)'
        ctx.lineWidth = 1.2 * u
        ctx.beginPath()
        ctx.ellipse(x, y, a, a * 0.82, 0, 0, 7)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = 'rgba(255,248,232,0.6)'
        for (let i = 0; i < 3; i++) {
          ctx.beginPath()
          ctx.arc(x + (r() - 0.5) * a, y + (r() - 0.5) * a, a * 0.15, 0, 7)
          ctx.fill()
        }
      })
      break
    case 'bones':
      spots(0.27, (x, y) => {
        const t = r() * 7
        const L = (9 + r() * 12) * u
        const c = tone('#d8ccaa', 0.7 + r() * 0.35)
        const [ex, ey] = [x + Math.cos(t) * L, y + Math.sin(t) * L]
        for (const [w, f] of [[5.4, 'rgba(18,11,5,0.75)'], [3, c]] as const) {
          ctx.strokeStyle = f
          ctx.fillStyle = f
          ctx.lineWidth = w * u
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(ex, ey)
          ctx.stroke()
          for (const [px, py] of [[x, y], [ex, ey]]) {
            ctx.beginPath()
            ctx.arc(px, py, w * 0.78 * u, 0, 7)
            ctx.fill()
          }
        }
        if (r() < 0.12) {
          ctx.fillStyle = tone('#e0d6b8', 0.95)
          ctx.strokeStyle = 'rgba(18,11,5,0.85)'
          ctx.lineWidth = 1.4 * u
          ctx.beginPath()
          ctx.ellipse(x, y, 8 * u, 9 * u, 0, 0, 7)
          ctx.fill()
          ctx.stroke()
          ctx.fillStyle = 'rgba(18,11,5,0.9)'
          for (const q of [-3, 3]) {
            ctx.beginPath()
            ctx.arc(x + q * u, y + 1.5 * u, 2 * u, 0, 7)
            ctx.fill()
          }
        }
      })
      break
    case 'coral':
      spots(0.4, (x, y) => {
        const c = ['#d8705a', '#d89a4a', '#b85a8a', '#d8c8a8'][Math.floor(r() * 4)]
        for (const [w, f] of [[5, 'rgba(40,16,14,0.6)'], [3, c]] as const) {
          ctx.strokeStyle = f
          ctx.lineWidth = w * u
          ctx.beginPath()
          for (let i = 0; i < 6; i++) {
            const t = i * 1.05
            const L = (9 + ((i * 5) % 4) * 2) * u
            const [mx, my] = [x + Math.cos(t) * L * 0.6, y + Math.sin(t) * L * 0.6]
            ctx.moveTo(x, y)
            ctx.lineTo(mx, my)
            for (const s of [-0.5, 0.5]) {
              ctx.moveTo(mx, my)
              ctx.lineTo(mx + Math.cos(t + s) * L * 0.55, my + Math.sin(t + s) * L * 0.55)
            }
          }
          ctx.stroke()
        }
      })
      break
    case 'caltrops':
      spots(0.3, (x, y) => {
        const t = r() * 7
        for (const [w, f, d] of [[3, 'rgba(0,0,0,0.5)', 2], [2.6, '#1c1d21', 0], [1.3, '#c3c9d2', 0]] as const) {
          ctx.strokeStyle = f
          ctx.lineWidth = w * u
          ctx.beginPath()
          for (let i = 0; i < 4; i++) {
            ctx.moveTo(x + d * u, y + d * u)
            ctx.lineTo(x + d * u + Math.cos(t + i * 1.57) * 7.5 * u, y + d * u + Math.sin(t + i * 1.57) * 7.5 * u)
          }
          ctx.stroke()
        }
      })
      break
    case 'rough':
      spots(0.55, (x, y) => tuft(x, y, '#2c241a'))
      break
  }
  ctx.restore()
}
