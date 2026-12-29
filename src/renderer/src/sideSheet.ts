import { PANES } from '../../shared/openings'
import { SIDES, type SideName } from '../../shared/raise'

/** The textures on the upright sides of walls, doors, furniture and on roofs: one strip of square tiles, each as high as a wall. */

export const SIDE_PX = 128

type Ctx = CanvasRenderingContext2D

function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const tone = (c: [number, number, number], k: number): string => `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join(',')})`
type C3 = [number, number, number]

/** Fine grain over a tile. */
function grain(x: Ctx, r: () => number, n: number, dark: number, light: number): void {
  const S = SIDE_PX
  for (let i = 0; i < n; i++) {
    x.fillStyle = r() < 0.5 ? `rgba(0,0,0,${dark * r()})` : `rgba(255,244,220,${light * r()})`
    x.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2)
  }
}

/** Courses of stones or bricks, each a little different, that run on over the tile's edge. */
function courses(x: Ctx, r: () => number, c: C3, rows: number, across: number, gap: number, joint: string, vary = 0.3): void {
  const S = SIDE_PX
  x.fillStyle = joint
  x.fillRect(0, 0, S, S)
  const h = S / rows
  for (let j = 0; j < rows; j++) {
    const w = S / across
    for (let i = 0; i < across; i++) {
      const at = i * w + (j % 2 ? w / 2 : 0)
      const col = tone(c, 1 - vary / 2 + r() * vary)
      for (const dx of [0, -S]) {
        x.fillStyle = col
        x.beginPath()
        x.roundRect(at + dx + gap / 2, j * h + gap / 2, w - gap, h - gap, 2.5)
        x.fill()
        x.fillStyle = 'rgba(255,250,235,0.16)'
        x.fillRect(at + dx + gap, j * h + gap / 2 + 0.5, w - gap * 2, 1.6)
        x.fillStyle = 'rgba(0,0,0,0.2)'
        x.fillRect(at + dx + gap, (j + 1) * h - gap / 2 - 2, w - gap * 2, 1.8)
      }
    }
  }
}

/** Upright boards. */
function boards(x: Ctx, r: () => number, c: C3, n: number, round = false): void {
  const S = SIDE_PX
  const w = S / n
  for (let i = 0; i < n; i++) {
    const k = 0.85 + r() * 0.3
    if (round) {
      const g = x.createLinearGradient(i * w, 0, (i + 1) * w, 0)
      g.addColorStop(0, tone(c, k * 0.45))
      g.addColorStop(0.4, tone(c, k * 1.15))
      g.addColorStop(1, tone(c, k * 0.4))
      x.fillStyle = g
    } else x.fillStyle = tone(c, k)
    x.fillRect(i * w, 0, w, S)
    x.strokeStyle = 'rgba(20,10,4,0.28)'
    x.lineWidth = 1
    for (let q = 0; q < 3; q++) {
      const at = i * w + 2 + r() * (w - 4)
      x.beginPath()
      x.moveTo(at, 0)
      x.bezierCurveTo(at + (r() - 0.5) * 4, S / 3, at + (r() - 0.5) * 4, (S * 2) / 3, at, S)
      x.stroke()
    }
    if (!round) {
      x.fillStyle = 'rgba(14,8,3,0.75)'
      x.fillRect(i * w, 0, 1.8, S)
    }
  }
}

/** Overlapping rows on a roof. v = 0 is the lower edge of the tile. */
function rows(x: Ctx, r: () => number, c: C3, n: number, across: number, round: boolean, vary: number): void {
  const S = SIDE_PX
  x.fillStyle = tone(c, 0.45)
  x.fillRect(0, 0, S, S)
  const h = S / n
  const w = S / across
  // From the top down, so each row lies over the one under it... the lower row first, its top hidden by the next.
  for (let j = -1; j <= n; j++)
    for (let i = -1; i <= across; i++) {
      const k = ((((i + across) % across) * 7 + ((j + n) % n) * 13) * 37) % 101
      const at = i * w + ((j + n) % 2 ? w / 2 : 0)
      const y = S - (j + 1) * h
      x.fillStyle = tone(c, 1 - vary / 2 + (k / 101) * vary)
      x.beginPath()
      if (round) x.roundRect(at + 0.8, y - 2, w - 1.6, h + 3, [0, 0, w * 0.45, w * 0.45])
      else x.rect(at + 0.8, y - 2, w - 1.6, h + 1)
      x.fill()
      x.fillStyle = 'rgba(0,0,0,0.34)'
      x.fillRect(at + 0.8, y + h - 1.4 - (round ? 1 : 0), w - 1.6, 2.4)
      x.fillStyle = 'rgba(255,240,215,0.1)'
      x.fillRect(at + 1.6, y + h * 0.55, w - 3.2, h * 0.3)
    }
  grain(x, r, 260, 0.2, 0.08)
}

const PAINT: Record<SideName, (x: Ctx, r: () => number) => void> = {
  stone: (x, r) => {
    courses(x, r, [116, 116, 120], 5, 3, 3, '#2c2c30', 0.34)
    grain(x, r, 700, 0.3, 0.14)
  },
  brick: (x, r) => {
    courses(x, r, [138, 78, 58], 9, 4, 2.4, '#4a3a32', 0.4)
    grain(x, r, 400, 0.25, 0.1)
  },
  plaster: (x, r) => {
    x.fillStyle = '#b8a888'
    x.fillRect(0, 0, SIDE_PX, SIDE_PX)
    grain(x, r, 900, 0.12, 0.2)
  },
  timber: (x, r) => {
    // Plaster between dark posts and beams, on a low course of stone.
    const S = SIDE_PX
    PAINT.plaster(x, r)
    x.fillStyle = 'rgba(90,64,34,0.18)'
    for (let i = 0; i < 6; i++) x.fillRect(r() * S, S * 0.3 + r() * S * 0.3, 10 + r() * 20, 6 + r() * 16)
    const beam = (x0: number, y0: number, w: number, h: number): void => {
      x.fillStyle = '#4b3019'
      x.fillRect(x0, y0, w, h)
      x.fillStyle = 'rgba(255,220,170,0.16)'
      x.fillRect(x0, y0, w, 1.6)
      x.fillStyle = 'rgba(0,0,0,0.35)'
      x.fillRect(x0, y0 + h - 1.6, w, 1.6)
    }
    x.save()
    x.strokeStyle = '#4b3019'
    x.lineWidth = 9
    for (const [a, b] of [[8, 60], [120, 68]]) {
      x.beginPath()
      x.moveTo(a, S * 0.82)
      x.lineTo(b, S * 0.12)
      x.stroke()
    }
    x.restore()
    for (const at of [-7, 57, 121]) beam(at, 0, 14, S)
    beam(0, 0, S, 14)
    beam(0, S * 0.46, S, 9)
    beam(0, S * 0.8, S, 10)
    const c = document.createElement('canvas')
    c.width = c.height = S
    const q = c.getContext('2d')!
    courses(q, r, [112, 106, 98], 5, 3, 3, '#2f2b27', 0.3)
    x.drawImage(c, 0, S * 0.8, S, S * 0.2, 0, S * 0.88, S, S * 0.12)
    grain(x, r, 300, 0.2, 0.08)
  },
  rock: (x, r) => {
    const S = SIDE_PX
    x.fillStyle = '#6d665c'
    x.fillRect(0, 0, S, S)
    // Broken layers: blocks of rough stone with deep cracks between.
    for (let i = 0; i < 90; i++) {
      const [px, py, w, h] = [r() * S, r() * S, 12 + r() * 30, 7 + r() * 16]
      const k = 0.62 + r() * 0.65
      for (const dx of [0, S, -S]) {
        x.fillStyle = tone([112, 104, 94], k)
        x.beginPath()
        x.moveTo(px + dx, py + h * 0.3)
        x.lineTo(px + dx + w * 0.3, py)
        x.lineTo(px + dx + w * 0.85, py + h * 0.1)
        x.lineTo(px + dx + w, py + h * 0.7)
        x.lineTo(px + dx + w * 0.55, py + h)
        x.lineTo(px + dx + w * 0.1, py + h * 0.85)
        x.closePath()
        x.fill()
        x.strokeStyle = 'rgba(14,10,8,0.4)'
        x.lineWidth = 1.2
        x.stroke()
      }
    }
    grain(x, r, 900, 0.4, 0.14)
  },
  boards: (x, r) => boards(x, r, [128, 88, 54], 7),
  logs: (x, r) => boards(x, r, [122, 88, 56], 6, true),
  leaves: (x, r) => {
    const S = SIDE_PX
    x.fillStyle = '#26371c'
    x.fillRect(0, 0, S, S)
    for (let i = 0; i < 700; i++) {
      const [px, py] = [r() * S, r() * S]
      x.fillStyle = tone([78, 104, 52], 0.55 + r() * 0.9)
      for (const dx of [0, S, -S]) {
        x.beginPath()
        x.ellipse(px + dx, py, 2 + r() * 3, 1.4 + r() * 2, r() * 3, 0, 7)
        x.fill()
      }
    }
  },
  thatch: (x, r) => {
    const S = SIDE_PX
    x.fillStyle = '#8c6f3d'
    x.fillRect(0, 0, S, S)
    for (let i = 0; i < 1500; i++) {
      x.strokeStyle = tone([172, 140, 82], 0.5 + r() * 0.75)
      x.lineWidth = 0.8 + r()
      const [px, py] = [r() * S, r() * S]
      for (const dy of [0, S, -S]) {
        x.beginPath()
        x.moveTo(px, py + dy)
        x.lineTo(px + (r() - 0.5) * 5, py + dy + 8 + r() * 14)
        x.stroke()
      }
    }
    // The shadow under each layer of straw.
    for (const y of [S * 0.3, S * 0.63, S * 0.97]) {
      x.strokeStyle = 'rgba(40,24,8,0.5)'
      x.lineWidth = 3
      x.beginPath()
      for (let q = 0; q <= S; q += 8) x.lineTo(q, y + (q % 16 ? 2 : -2))
      x.stroke()
    }
  },
  shingle: (x, r) => rows(x, r, [122, 92, 64], 7, 8, false, 0.5),
  iron: (x, r) => {
    const S = SIDE_PX
    x.fillStyle = '#59616d'
    x.fillRect(0, 0, S, S)
    grain(x, r, 900, 0.25, 0.14)
    for (const y of [10, 56, 104]) {
      x.fillStyle = '#434a55'
      x.fillRect(0, y, S, 13)
      for (let i = 0; i < 8; i++) {
        x.fillStyle = '#a3adba'
        x.beginPath()
        x.arc(8 + i * 16, y + 6.5, 3, 0, 7)
        x.fill()
      }
    }
  },
  glass: (x) => {
    const S = SIDE_PX
    x.fillStyle = '#4b3019'
    x.fillRect(0, 0, S, S)
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const g = x.createLinearGradient(i * 32, j * 32, i * 32 + 30, j * 32 + 30)
      g.addColorStop(0, '#cdeaf5')
      g.addColorStop(0.5, '#86b9d0')
      g.addColorStop(1, '#6a9cb6')
      x.fillStyle = g
      x.fillRect(i * 32 + 2.5, j * 32 + 2.5, 27, 27)
    }
  },
  stained: (x) => {
    const S = SIDE_PX
    x.fillStyle = '#1c1c20'
    x.fillRect(0, 0, S, S)
    for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) {
      x.fillStyle = `#${PANES[(i + j * 2) % PANES.length].toString(16).padStart(6, '0')}`
      x.fillRect(i * 16 + 1.5, j * 25.6 + 1.5, 13, 22.6)
    }
  },
  cloth: (x) => {
    const S = SIDE_PX
    for (let i = 0; i < 8; i++) {
      const g = x.createLinearGradient(i * 16, 0, i * 16 + 16, 0)
      g.addColorStop(0, '#4e1522')
      g.addColorStop(0.5, '#96304a')
      g.addColorStop(1, '#4e1522')
      x.fillStyle = g
      x.fillRect(i * 16, 0, 16, S)
    }
  },
  cabin: (x, r) => {
    // Logs laid on one another.
    const S = SIDE_PX
    x.save()
    x.translate(0, S)
    x.rotate(-Math.PI / 2)
    boards(x, r, [122, 88, 56], 6, true)
    x.restore()
  },
  canvas: (x, r) => {
    const S = SIDE_PX
    for (let i = 0; i < 4; i++) {
      const g = x.createLinearGradient(i * 32, 0, i * 32 + 32, 0)
      g.addColorStop(0, '#a08f70')
      g.addColorStop(0.45, '#d6c7a4')
      g.addColorStop(1, '#a08f70')
      x.fillStyle = g
      x.fillRect(i * 32, 0, 32, S)
    }
    grain(x, r, 500, 0.1, 0.12)
    x.strokeStyle = 'rgba(70,50,26,0.6)'
    x.lineWidth = 2
    x.setLineDash([6, 5])
    for (const y of [8, S - 10]) {
      x.beginPath()
      x.moveTo(0, y)
      x.lineTo(S, y)
      x.stroke()
    }
  },
  slate: (x, r) => rows(x, r, [94, 104, 118], 7, 7, false, 0.34),
  tile: (x, r) => rows(x, r, [170, 88, 58], 6, 8, true, 0.36)
}

let sheet: HTMLCanvasElement | null = null

/** All the tiles in a row, in the order of SIDES. */
export function sideSheet(): HTMLCanvasElement {
  if (sheet) return sheet
  const c = document.createElement('canvas')
  c.width = SIDE_PX * SIDES.length
  c.height = SIDE_PX
  const x = c.getContext('2d')!
  SIDES.forEach((name, i) => {
    x.save()
    x.beginPath()
    x.rect(i * SIDE_PX, 0, SIDE_PX, SIDE_PX)
    x.clip()
    x.translate(i * SIDE_PX, 0)
    PAINT[name](x, seeded(101 + i * 17))
    x.restore()
  })
  return (sheet = c)
}
