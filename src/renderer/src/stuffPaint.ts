import { tone } from './groundKit'
import { blotches, crack, pebbles, slab, specks, tufts, wrap } from './textureKit'

type Ctx = CanvasRenderingContext2D

/** The textures of the newer materials (shared/mapStuff.ts), each in whatever colour `b` is. False: not one of these. */
export function paintStuff(name: string, ctx: Ctx, S: number, b: string, r: () => number): boolean {
  const light = parseInt(b.slice(1, 3), 16) + parseInt(b.slice(3, 5), 16) + parseInt(b.slice(5, 7), 16) > 380
  const dark = 'rgba(0,0,0,0.14)'
  const poly = (x: number, y: number, R: number, n: number, k: number[], f: string): void => {
    ctx.fillStyle = f
    ctx.beginPath()
    for (let i = 0; i < n; i++) ctx.lineTo(x + Math.cos((i / n) * 6.283) * R * k[i], y + Math.sin((i / n) * 6.283) * R * k[i])
    ctx.closePath()
    ctx.fill()
  }
  switch (name) {
    case 'marble': {
      // Big polished slabs with veins that wander across them.
      const u = S / 4
      ctx.fillStyle = tone(b, light ? 0.6 : 1.7)
      ctx.fillRect(0, 0, S, S)
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          ctx.save()
          ctx.beginPath()
          ctx.rect(i * u + 1, j * u + 1, u - 2, u - 2)
          ctx.clip()
          ctx.fillStyle = tone(b, 0.94 + r() * 0.1)
          ctx.fillRect(i * u, j * u, u, u)
          for (let v = 0; v < 9; v++) {
            const t = 0.5 + r() * 0.7
            let [x, y] = [i * u + (r() - 0.3) * u, j * u + (r() - 0.2) * u]
            ctx.beginPath()
            ctx.moveTo(x, y)
            for (let q = 0; q < 7; q++) {
              x += Math.cos(t) * u * 0.2 + (r() - 0.5) * 18
              y += Math.sin(t) * u * 0.2 + (r() - 0.5) * 18
              ctx.lineTo(x, y)
            }
            ctx.strokeStyle = light ? `rgba(70,74,90,${0.08 + r() * 0.25})` : `rgba(225,222,214,${0.08 + r() * 0.32})`
            ctx.lineWidth = v < 2 ? 3 : 0.8 + r()
            ctx.stroke()
          }
          const g = ctx.createLinearGradient(i * u, j * u, (i + 1) * u, (j + 1) * u)
          g.addColorStop(0, 'rgba(255,255,255,0.16)')
          g.addColorStop(0.5, 'rgba(255,255,255,0)')
          g.addColorStop(1, 'rgba(0,0,0,0.12)')
          ctx.fillStyle = g
          ctx.fillRect(i * u, j * u, u, u)
          ctx.restore()
        }
      return true
    }
    case 'obsidian':
      // Glassy facets.
      for (let i = 0; i < 260; i++) {
        const R = 14 + r() * 34
        const n = 4 + Math.floor(r() * 3)
        const k = Array.from({ length: n }, () => 0.6 + r() * 0.5)
        const f = tone(b, 0.72 + r() * 0.6, (r() - 0.5) * -14)
        const lit = r() < 0.3
        wrap(S, r() * S, r() * S, R * 1.2, (x, y) => {
          poly(x, y, R, n, k, f)
          ctx.strokeStyle = lit ? 'rgba(235,240,255,0.42)' : 'rgba(0,0,0,0.3)'
          ctx.lineWidth = 1.2
          ctx.stroke()
        })
      }
      return true
    case 'mossy': {
      const u = S / 8
      ctx.fillStyle = tone(b, 0.45)
      ctx.fillRect(0, 0, S, S)
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) slab(ctx, i * u, j * u, u, u, b, r, 0.24)
      specks(ctx, S, r, b, 2200, 1.4, 0.72, 1.2)
      for (let i = 0; i < 20; i++) crack(ctx, 40 + r() * (S - 80), 40 + r() * (S - 80), 20 + r() * 26, r)
      // Moss creeps out of the joints.
      for (let i = 0; i < 900; i++) {
        const along = r() < 0.5
        const line = Math.floor(r() * 8) * u + (r() - 0.5) * 13
        const at = r() * S
        const R = 2 + r() * 5
        const f = tone('#5d7a38', 0.65 + r() * 0.6)
        wrap(S, along ? at : line, along ? line : at, 8, (x, y) => {
          ctx.fillStyle = f
          ctx.beginPath()
          ctx.arc(x, y, R, 0, 7)
          ctx.fill()
        })
      }
      blotches(ctx, S, r, 14, 30, 80, 'rgba(84,112,44,0.25)')
      return true
    }
    case 'tiles':
    case 'checkered': {
      const n = name === 'tiles' ? 16 : 16
      const u = S / n
      ctx.fillStyle = tone(b, 0.5)
      ctx.fillRect(0, 0, S, S)
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const c = name === 'checkered' && (i + j) % 2 ? (light ? '#35323a' : '#cfc8b8') : b
          slab(ctx, i * u, j * u, u, u, c, r, name === 'tiles' ? 0.26 : 0.1)
          if (name === 'checkered') {
            ctx.fillStyle = 'rgba(255,255,255,0.07)'
            ctx.beginPath()
            ctx.moveTo(i * u + 2, j * u + 2)
            ctx.lineTo(i * u + u - 2, j * u + 2)
            ctx.lineTo(i * u + 2, j * u + u - 2)
            ctx.fill()
          }
        }
      specks(ctx, S, r, b, 700, 1.3, 0.75, 1.15)
      blotches(ctx, S, r, 12, 30, 80, dark)
      return true
    }
    case 'mosaic': {
      // Small stones laid in rings and bands.
      const n = 64
      const u = S / n
      ctx.fillStyle = tone(b, 0.4)
      ctx.fillRect(0, 0, S, S)
      const cols = [b, '#d8c9a4', tone(b, 0.62), '#b9803e']
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          const [cx, cy] = [(i % 32) - 15.5, (j % 32) - 15.5]
          const d = Math.max(Math.abs(cx), Math.abs(cy))
          const q = Math.hypot(cx, cy)
          const petal = Math.cos(Math.atan2(cy, cx) * 8) * 2.4
          const c = d > 14.6 ? 2 : d > 13 ? 3 : d > 12 ? 1 : q < 2.4 ? 3 : q < 7.5 + petal ? 0 : q < 9.2 + petal ? 1 : (i + j) % 7 === 0 ? 0 : 1
          const [x, y] = [i * u + (r() - 0.5), j * u + (r() - 0.5)]
          ctx.fillStyle = cols[c].startsWith('#') ? tone(cols[c], 0.82 + r() * 0.32) : cols[c]
          ctx.fillRect(x + 0.7, y + 0.7, u - 1.4, u - 1.4)
        }
      blotches(ctx, S, r, 12, 30, 80, dark)
      return true
    }
    case 'parquet': {
      // Herringbone.
      const u = S / 32
      ctx.fillStyle = tone(b, 0.45)
      ctx.fillRect(0, 0, S, S)
      const board = (x: number, y: number, w: number, h: number, k: number): void => {
        for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
          ctx.fillStyle = tone(b, k)
          ctx.fillRect(x * u + ox + 0.6, y * u + oy + 0.6, w * u - 1.2, h * u - 1.2)
          ctx.fillStyle = 'rgba(255,240,215,0.07)'
          ctx.fillRect(x * u + ox + 0.6, y * u + oy + 0.6, w * u - 1.2, 1.2)
        }
      }
      for (let i = 0; i < 32; i++)
        for (let j = 0; j < 4; j++) {
          board((i + j * 8) % 32, i, 4, 1, 0.84 + r() * 0.2)
          board(i, (i + 25 + j * 8) % 32, 1, 4, 0.98 + r() * 0.2)
        }
      specks(ctx, S, r, b, 1800, 1, 0.75, 1.15)
      return true
    }
    case 'metal': {
      const n = 4
      const u = S / n
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          ctx.fillStyle = tone(b, 0.92 + r() * 0.16)
          ctx.fillRect(i * u, j * u, u, u)
          ctx.strokeStyle = 'rgba(255,255,255,0.05)'
          ctx.lineWidth = 1
          for (let q = 0; q < 26; q++) {
            const y = j * u + r() * u
            ctx.beginPath()
            ctx.moveTo(i * u + r() * u * 0.4, y)
            ctx.lineTo(i * u + u * (0.6 + r() * 0.4), y)
            ctx.stroke()
          }
          ctx.strokeStyle = 'rgba(0,0,0,0.55)'
          ctx.lineWidth = 2.4
          ctx.strokeRect(i * u, j * u, u, u)
          ctx.strokeStyle = 'rgba(255,255,255,0.16)'
          ctx.lineWidth = 1.2
          ctx.strokeRect(i * u + 2.4, j * u + 2.4, u - 4.8, u - 4.8)
          for (let q = 0; q < 6; q++)
            for (const [x, y] of [[(q + 0.5) / 6, 0.07], [(q + 0.5) / 6, 0.93], [0.07, (q + 0.5) / 6], [0.93, (q + 0.5) / 6]]) {
              ctx.fillStyle = 'rgba(0,0,0,0.5)'
              ctx.beginPath()
              ctx.arc(i * u + x * u + 0.8, j * u + y * u + 1.1, 2.8, 0, 7)
              ctx.fill()
              ctx.fillStyle = tone(b, 1.35)
              ctx.beginPath()
              ctx.arc(i * u + x * u, j * u + y * u, 2.3, 0, 7)
              ctx.fill()
            }
        }
      blotches(ctx, S, r, 14, 14, 50, 'rgba(130,70,30,0.2)')
      blotches(ctx, S, r, 14, 30, 90, dark)
      return true
    }
    case 'carpet': {
      // Woven, with a small pattern in a lighter and a darker thread.
      const u = S / 8
      for (let i = 0; i < 16; i++)
        for (let j = 0; j < 8; j++) {
          const [x, y] = [i * u * 0.5 + u * 0.25, j * u + (i % 2 ? u * 0.5 : 0) + u * 0.25]
          ctx.fillStyle = tone(b, 0.72)
          ctx.beginPath()
          ctx.moveTo(x, y - u * 0.4)
          ctx.lineTo(x + u * 0.21, y)
          ctx.lineTo(x, y + u * 0.4)
          ctx.lineTo(x - u * 0.21, y)
          ctx.fill()
          ctx.fillStyle = tone(b, 1.65, 12)
          ctx.beginPath()
          ctx.moveTo(x, y - u * 0.16)
          ctx.lineTo(x + u * 0.09, y)
          ctx.lineTo(x, y + u * 0.16)
          ctx.lineTo(x - u * 0.09, y)
          ctx.fill()
        }
      ctx.lineWidth = 1
      for (let y = 0; y < S; y += 3) {
        ctx.strokeStyle = y % 6 ? 'rgba(0,0,0,0.1)' : 'rgba(255,240,220,0.05)'
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(S, y)
        ctx.stroke()
      }
      blotches(ctx, S, r, 14, 30, 90, dark)
      return true
    }
    case 'straw':
      ctx.lineCap = 'round'
      for (let i = 0; i < 5200; i++) {
        const t = r() * 7
        const L = 7 + r() * 12
        const f = tone(b, 0.55 + (i / 5200) * 0.5 + r() * 0.25)
        wrap(S, r() * S, r() * S, 20, (x, y) => {
          ctx.strokeStyle = f
          ctx.lineWidth = 1.7
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x + Math.cos(t) * L, y + Math.sin(t) * L)
          ctx.stroke()
        })
      }
      blotches(ctx, S, r, 14, 20, 70, dark)
      return true
    case 'bones':
      ctx.fillStyle = tone(b, 0.3)
      ctx.fillRect(0, 0, S, S)
      ctx.lineCap = 'round'
      for (let i = 0; i < 620; i++) {
        const t = r() * 7
        const L = 12 + r() * 20
        const k = 0.5 + (i / 620) * 0.5 + r() * 0.12
        const skull = i > 480 && r() < 0.2
        wrap(S, r() * S, r() * S, 40, (x, y) => {
          if (skull) {
            ctx.fillStyle = tone(b, k * 1.05)
            ctx.strokeStyle = 'rgba(20,12,6,0.7)'
            ctx.lineWidth = 1.4
            ctx.beginPath()
            ctx.ellipse(x, y, 8, 9, t, 0, 7)
            ctx.fill()
            ctx.stroke()
            ctx.fillStyle = 'rgba(20,12,6,0.85)'
            for (const q of [-0.5, 0.5]) {
              ctx.beginPath()
              ctx.arc(x + Math.cos(t + q) * 4.6, y + Math.sin(t + q) * 4.6, 2.1, 0, 7)
              ctx.fill()
            }
            return
          }
          const [ex, ey] = [x + Math.cos(t) * L, y + Math.sin(t) * L]
          for (const [w, f] of [[5.4, 'rgba(20,12,6,0.6)'], [3.4, tone(b, k)]] as const) {
            ctx.strokeStyle = f
            ctx.fillStyle = f
            ctx.lineWidth = w
            ctx.beginPath()
            ctx.moveTo(x, y)
            ctx.lineTo(ex, ey)
            ctx.stroke()
            for (const [px, py] of [[x, y], [ex, ey]]) {
              ctx.beginPath()
              ctx.arc(px, py, w * 0.75, 0, 7)
              ctx.fill()
            }
          }
        })
      }
      return true
    case 'plaster':
      blotches(ctx, S, r, 30, 30, 100, 'rgba(255,250,235,0.1)')
      blotches(ctx, S, r, 26, 20, 80, 'rgba(80,50,20,0.12)')
      specks(ctx, S, r, b, 3000, 1.4, 0.88, 1.1)
      for (let i = 0; i < 26; i++) crack(ctx, 40 + r() * (S - 80), 40 + r() * (S - 80), 26 + r() * 36, r)
      return true
    case 'cracked': {
      // Dried plates with dark gaps between them.
      ctx.fillStyle = tone(b, 0.42)
      ctx.fillRect(0, 0, S, S)
      const n = 13
      const u = S / n
      const j = Array.from({ length: n * n }, () => [(r() - 0.5) * 0.62, (r() - 0.5) * 0.62])
      const at = (a: number, c: number): [number, number] => {
        const [p, q] = j[((c + n) % n) * n + ((a + n) % n)]
        return [(a + p) * u, (c + q) * u]
      }
      for (let c = -1; c <= n; c++)
        for (let a = -1; a <= n; a++) {
          const p = [at(a, c), at(a + 1, c), at(a + 1, c + 1), at(a, c + 1)]
          const m = p.reduce(([x, y], [q, w]) => [x + q / 4, y + w / 4], [0, 0])
          const k = 0.92 + (((((a + n) % n) * 7 + ((c + n) % n) * 13) * 37) % 101) / 101 * 0.18
          const inset = (f: number): void => {
            ctx.beginPath()
            for (const [x, y] of p) ctx.lineTo(m[0] + (x - m[0]) * f, m[1] + (y - m[1]) * f)
            ctx.closePath()
          }
          ctx.lineJoin = 'round'
          inset(0.86)
          ctx.fillStyle = tone(b, k * 0.84)
          ctx.strokeStyle = tone(b, k * 0.84)
          ctx.lineWidth = 4
          ctx.fill()
          ctx.stroke()
          inset(0.76)
          ctx.fillStyle = tone(b, k)
          ctx.strokeStyle = tone(b, k)
          ctx.fill()
          ctx.stroke()
        }
      specks(ctx, S, r, b, 3000, 1.4, 0.8, 1.15)
      blotches(ctx, S, r, 14, 30, 90, dark)
      return true
    }
    case 'meadow': {
      blotches(ctx, S, r, 20, 30, 100, dark)
      blotches(ctx, S, r, 16, 30, 90, 'rgba(200,210,100,0.1)')
      specks(ctx, S, r, b, 2200, 2, 0.75, 1.2)
      tufts(ctx, S, r, b, 2300, 7)
      const cols = ['#f0ead8', '#e8c63a', '#c65a7a', '#8a7ad0', '#d8583a']
      for (let i = 0; i < 46; i++) {
        const [gx, gy] = [r() * S, r() * S]
        const c = cols[Math.floor(r() * cols.length)]
        for (let k = 0; k < 9; k++)
          wrap(S, (gx + (r() - 0.5) * 60 + S) % S, (gy + (r() - 0.5) * 60 + S) % S, 5, (x, y) => {
            ctx.fillStyle = c
            for (let q = 0; q < 5; q++) {
              ctx.beginPath()
              ctx.arc(x + Math.cos(q * 1.257) * 1.9, y + Math.sin(q * 1.257) * 1.9, 1.5, 0, 7)
              ctx.fill()
            }
            ctx.fillStyle = c === '#e8c63a' ? '#8a5a1a' : '#f0c83a'
            ctx.fillRect(x - 0.8, y - 0.8, 1.6, 1.6)
          })
      }
      pebbles(ctx, S, r, '#8a8778', 24, 1.5, 3)
      return true
    }
  }
  return false
}
