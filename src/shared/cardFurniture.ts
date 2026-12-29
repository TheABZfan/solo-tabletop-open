import { mix, shade, type Pt } from './cardDraw'
import { arc, planks } from './cardCityDraw'
import { flame, wick, type Kit } from './cardKit'
import type { P3, Solid } from './cardSolid'
import type { Item, Setting } from './cardTypes'
import { mug, ware } from './cardWares'

/**
 * Furniture and the things of a workshop or a study, built so that they can stand at any angle (2026-12-24). Everything
 * is in metres from the middle of its foot, its front toward -w.
 */

export type Build = (S: Solid, it: Item, s: Setting, style: string) => void

export const WOOD = '#7a5030'
export const IRON = '#3c3a3e'
const PI = Math.PI
const inside = (S: Solid): boolean => S.c.cam.kind === 'room'
export const dusky = (S: Solid): boolean => S.c.time === 'night' || S.c.time === 'dusk'

// ---------------------------------------------------------------- pieces used by several

export const boards = (col: string, every = 0.25) => (k: Kit, half: number, high: number): void => planks(k, -half, half, 0, high, col, every)
/** Boards lying one over another. */
export const slats = (col: string, n = 3) => (k: Kit, half: number, high: number): void => {
  for (let i = 1; i < n; i++) k.ln([[-half, (high * i) / n], [half, (high * i) / n]], shade(col, 0.66), 0.016)
}
export const boardsOnTop = (col: string, hu: number, hw: number, n = 3) => (k: Kit): void => {
  for (let i = 1; i < n; i++) k.ln([[-hu, -hw + (2 * hw * i) / n], [hu, -hw + (2 * hw * i) / n]], shade(col, 0.72), 0.014)
}

/** A wooden cask from a to b: hoops, staves and a lid at both ends. */
export function caskAt(S: Solid, a: P3, b: P3, r: number, col = '#8a5a30', tap = false): void {
  S.tube(a, b, r * 0.84, r * 0.84, col, {
    belly: r * 0.16,
    staves: 12,
    hoops: [[0.07, 0.045, IRON], [0.24, 0.045, IRON], [0.76, 0.045, IRON], [0.93, 0.045, IRON]],
    end: shade(col, 1.14),
    onEnd: (k, far) => {
      for (const t of [-0.45, 0, 0.45]) k.ln([[r * t, -r * 0.66], [r * t, r * 0.66]], shade(col, 0.72), 0.013)
      k.oval(0, 0, r * 0.84, r * 0.84, 'none', 0.8)
      if (tap && !far) {
        k.rect(-0.03, 0.03, -r * 0.62, -r * 0.42, '#c8a04a', 0.6)
        k.ln([[-0.06, -r * 0.36], [0.06, -r * 0.36]], '#c8a04a', 0.03)
      }
    }
  })
}

/** Four legs, a top and a rail: a table or a bench, its middle on the foot of S. */
export function board(S: Solid, w: number, h: number, d: number, col: string, o: { legs?: string; leg?: number; thick?: number; trestle?: boolean } = {}): void {
  const leg = o.leg ?? 0.09
  const [hu, hw] = [w / 2 - 0.12, d / 2 - 0.09]
  const dark = o.legs ?? shade(col, 0.68)
  const under = h - (o.thick ?? 0.07)
  if (o.trestle)
    for (const u of [-hu, hu]) {
      for (const s of [-1, 1]) S.beam([u, 0, s * hw], [u, under, s * hw * 0.35], leg, dark)
      S.beam([u, under * 0.45, -hw * 0.75], [u, under * 0.45, hw * 0.75], leg * 0.7, dark)
    }
  else for (const u of [-hu, hu]) for (const s of [-hw, hw]) S.beam([u, 0, s], [u, under, s], leg, dark)
  if (h > 0.6 && !o.trestle) for (const s of [-hw, hw]) S.beam([-hu, under - 0.06, s], [hu, under - 0.06, s], 0.09, dark, 0.5)
  S.layer = 1
  S.box(-w / 2, w / 2, under, h, -d / 2, d / 2, col, { onTop: boardsOnTop(col, w / 2, d / 2, d > 0.5 ? 4 : 2) })
  S.layer = 0
}

/** A chair with its seat toward -w. */
export function chair(S: Solid, col: string, kind: 'wooden' | 'stool' | 'armchair' = 'wooden', cloth = '#8a3a34'): void {
  if (kind === 'stool') {
    for (let i = 0; i < 3; i++) {
      const a = 0.5 + (i * 2 * PI) / 3
      S.beam([Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], [Math.cos(a) * 0.11, 0.42, Math.sin(a) * 0.11], 0.045, shade(col, 0.72), 0.6)
    }
    S.layer = 1
    S.tube([0, 0.4, 0], [0, 0.45, 0], 0.2, 0.2, col, { plain: true, end: shade(col, 1.08) })
    S.layer = 0
    return
  }
  if (kind === 'armchair') {
    const dark = shade(cloth, 0.86)
    for (const u of [-0.3, 0.3]) for (const w of [-0.24, 0.26]) S.beam([u, 0, w], [u, 0.13, w], 0.06, col, 0.6)
    S.box(-0.38, 0.38, 0.12, 0.36, -0.28, 0.3, dark)
    S.layer = 1
    S.box(-0.27, 0.27, 0.36, 0.47, -0.3, 0.14, shade(cloth, 1.08))
    for (const u of [-1, 1]) S.box(Math.min(u * 0.27, u * 0.4), Math.max(u * 0.27, u * 0.4), 0.12, 0.66, -0.3, 0.2, cloth, { top: shade(cloth, 1.12) })
    const top: Pt[] = [[-0.38, 0.12], [0.38, 0.12], [0.38, 1.06], [0.24, 1.18], [-0.24, 1.18], [-0.38, 1.06]]
    // The high back: its far face, its edge, then the near one.
    S.add([0, 0.7, 0.24], () => {
      const front = S.sees([0, 0, -1], [0, 0.7, 0.24])
      const [near, far] = front ? [0.14, 0.32] : [0.32, 0.14]
      for (let i = 0; i < top.length; i++) {
        const [a, b] = [top[i], top[(i + 1) % top.length]]
        const n: P3 = [b[1] - a[1], a[0] - b[0], 0]
        if (S.sees(n, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.23])) S.sheetNow([[a[0], a[1], near], [b[0], b[1], near], [b[0], b[1], far], [a[0], a[1], far]], dark, 0.6, { snow: false })
      }
      const k = S.face([0, 0, near], [1, 0, 0], [0, 1, 0], [0, 0, front ? -1 : 1])
      k.shape(top, front ? cloth : dark)
      if (front) for (const [u, v] of [[-0.14, 0.78], [0.14, 0.78], [0, 0.95], [-0.2, 1], [0.2, 1]] as Pt[]) k.oval(u, v, 0.016, 0.016, shade(cloth, 0.6), 0.2)
    })
    S.layer = 0
    return
  }
  const wood = shade(col, 0.8)
  const [h, w, d, top] = [0.46, 0.21, 0.2, 1.02]
  for (const u of [-w, w]) {
    S.beam([u, 0, -d], [u, h - 0.03, -d], 0.05, wood, 0.6)
    S.beam([u, 0, d], [u, h - 0.03, d], 0.05, wood, 0.6)
    S.beam([u, 0.2, -d], [u, 0.2, d], 0.03, wood, 0.4)
  }
  S.layer = 1
  S.box(-w - 0.02, w + 0.02, h - 0.04, h, -d - 0.02, d + 0.02, col, { thin: 0.7 })
  for (const u of [-w, w]) S.beam([u, h - 0.02, d], [u, top, d + 0.06], 0.05, wood, 0.6)
  for (const v of [h + 0.2, h + 0.36, top - 0.04]) S.beam([-w, v, d + (v - h) * 0.1], [w, v, d + (v - h) * 0.1], 0.08, col, 0.6)
  S.layer = 0
}

/** Which way a chair at (u, w) is turned to face the middle. */
const toward = (u: number, w: number): number => Math.atan2(-u, w)

/** What people have left on a table: mugs, a loaf, a bowl, cheese or a candle, at these places on its top. */
export function laid(S: Solid, h: number, spots: [u: number, w: number, what: number][], roll: number): void {
  for (const [i, [u, w, what]] of spots.entries())
    S.put([u, h, w], (t) => {
      switch ((what + (i ? roll : 0)) % 5) {
        case 0:
          return mug(t)
        case 1:
          t.oval(0, 0.02, 0.15, 0.035, '#d8ccb0', 0.5)
          return ware(t.sub(0, 0.01, 0.75), 'bread', 0)
        case 2:
          return ware(t, 'food', 1)
        case 3:
          return ware(t.sub(0, 0, 0.8), 'cheese', 1)
        default:
          t.rect(-0.05, 0.05, 0, 0.03, '#8a6a3a', 0.4)
          t.rect(-0.025, 0.025, 0.03, 0.17, '#f3e6c2', 0.5)
          if (dusky(S) || inside(S)) wick(t, 0, 0.19, 0.4)
      }
    }, 2)
}

/** Goods in a row along u at (v, w), each flat-on to us. */
export function goodsRow(S: Solid, u0: number, u1: number, v: number, w: number, kind: string | null, from = 0, step = 0.36, size = 1): void {
  const n = Math.max(1, Math.floor((u1 - u0) / step))
  for (let i = 0; i < n; i++) S.put([u0 + ((i + 0.5) * (u1 - u0)) / n, v, w], (k) => ware(size === 1 ? k : k.sub(0, 0, size), kind, i + from))
}

// ---------------------------------------------------------------- each thing

export const FURNITURE_BUILDS: Partial<Record<Item['p']['part'], Build>> = {
  table(S, { p, own, fall }, s) {
    const col = p.color ?? (s.look.wealth === 'poor' ? '#7e5c3a' : '#9a6a3a')
    if (own < 0) for (const u of [-1.42, 1.42]) S.part([u, 0, (S.c.r() - 0.5) * 0.2], S.c.r() * 6, (k) => chair(k, '#8a5a30', 'stool'))
    S.part([0, 0, 0], 0, (T) => {
      board(T, 2.2, 0.8, 1, col, { legs: '#4a2e1a', leg: 0.13 })
      T.layer = 2
      if (s.look.wealth === 'rich' && own < 0) cloth(T, 1.7, 0.8, 1, '#e2d8c4')
      if (!fall) for (const [u, w] of [[-0.45, 0.08], [0.42, -0.12]]) T.put([u, 0.81, w], mug, 3)
    })
  },

  bench(S, { p }) {
    board(S, 2, 0.45, 0.4, p.color ?? '#8a5a30', { legs: '#4a2e1a', leg: 0.1 })
  },

  counter(S, { p }, s) {
    const wood = p.color ?? '#6a4024'
    const rich = s.look.wealth === 'rich'
    const face = rich ? '#7a4a28' : '#5a3a20'
    S.box(-2.2, 2.2, 0, 1.02, -0.36, 0.36, wood, {
      on: (k, half, high, side) => {
        if (!rich) return planks(k, -half, half, 0.02, high, wood, 0.4)
        const n = Math.max(1, Math.round((half * 2) / 0.9))
        for (let i = 0; i < n; i++) {
          const [a, b] = [-half + (2 * half * i) / n + 0.08, -half + (2 * half * (i + 1)) / n - 0.08]
          k.rect(a, b, 0.18, high - 0.12, face, 0.6)
        }
        if (side !== 'back') k.rect(-half, half, 0, 0.1, shade(wood, 0.8), 0.5)
      }
    })
    S.layer = 1
    S.box(-2.25, 2.25, 1.02, 1.1, -0.42, 0.42, '#8a5a30', { onTop: boardsOnTop('#8a5a30', 2.25, 0.42, 3) })
    if (!s.tavern) return
    for (let i = 0; i < 4; i++) {
      const u = -1.7 + 3.4 * ((i + S.c.r() * 0.6) / 4)
      S.put([u, 1.1, -0.05], (k) => {
        if (i !== 2) return mug(k)
        k.ln([[0.08, 0.24], [0.15, 0.17], [0.08, 0.08]], '#7a766c', 0.025)
        k.shape([[-0.09, 0], [0.09, 0], [0.1, 0.12], [0.055, 0.24], [0.07, 0.3], [-0.07, 0.3], [-0.055, 0.24], [-0.1, 0.12]], '#a8a49a', 0.6)
      }, 2)
    }
  },

  altar(S, { p }) {
    const stone = p.color ?? '#cfc6b4'
    S.box(-1.4, 1.4, 0, 0.14, -0.6, 0.6, shade(stone, 0.9))
    S.layer = 1
    S.box(-1.25, 1.25, 0.14, 1.08, -0.5, 0.5, stone, {
      on: (k, half, high) => {
        const n = Math.max(1, Math.round(half * 1.6))
        for (let i = 0; i < n; i++) {
          const [a, b] = [-half + (2 * half * i) / n + 0.1, -half + (2 * half * (i + 1)) / n - 0.1]
          k.shape([[a, 0.1], [b, 0.1], [b, high - 0.36], ...arc((a + b) / 2, high - 0.36, (b - a) / 2, 0.2, 0, PI, 7), [a, high - 0.36]], shade(stone, 0.86), 0.5)
        }
      }
    })
    S.layer = 2
    S.box(-1.4, 1.4, 1.08, 1.2, -0.6, 0.6, shade(stone, 1.05))
    S.layer = 3
    cloth(S, 1.8, 1.2, 1.2, p.color2 ?? '#7d2a1a', 0.52, '#d8b04a')
  },

  bed(S, { p }) {
    const frame = p.color2 ?? '#6a4428'
    const sheet = p.color ?? '#8a3a2a'
    S.box(-0.5, 0.5, 0.12, 0.42, -0.95, 0.95, frame)
    for (const u of [-0.46, 0.46]) S.beam([u, 0, -0.95], [u, 0.68, -0.95], 0.09, shade(frame, 0.9))
    S.box(-0.46, 0.46, 0.3, 0.62, -0.99, -0.93, frame, { on: (k, half, high) => planks(k, -half, half, 0, high, frame, 0.23) })
    for (const u of [-0.46, 0.46]) S.beam([u, 0, 0.98], [u, 1.12, 0.98], 0.09, shade(frame, 0.9))
    S.box(-0.46, 0.46, 0.35, 1.05, 0.95, 1.01, frame, { on: (k, half, high) => planks(k, -half, half, 0, high, frame, 0.23) })
    S.layer = 1
    // The mattress, the blanket turned back over it, and a pillow.
    S.box(-0.47, 0.47, 0.42, 0.55, -0.9, 0.93, '#d8ccb4')
    S.layer = 2
    S.box(-0.5, 0.5, 0.36, 0.6, -0.91, 0.35, sheet, {
      top: sheet,
      onTop: (k) => {
        k.shape([[-0.5, 0.45], [0.5, 0.45], [0.5, 0.63], [-0.5, 0.63]], '#e8dcc4', 0.6)
        for (const [u, w] of [[-0.3, -0.4], [0.16, -0.1], [0.3, -0.45]]) k.ln([[u, w], [u + 0.1, w + 0.3]], shade(sheet, 0.8), 0.02)
      }
    })
    S.box(-0.34, 0.34, 0.55, 0.69, 0.5, 0.88, '#efe6d2', { top: '#f6efe0' })
  },

  chest(S, { p }) {
    const wood = p.color ?? '#7a4a24'
    const band = '#4a4448'
    S.box(-0.45, 0.45, 0, 0.38, -0.27, 0.27, wood, {
      on: (k, half, high, side) => {
        planks(k, -half, half, 0, high, wood, 5)
        k.ln([[-half, high / 2], [half, high / 2]], shade(wood, 0.66), 0.014)
        for (const u of side === 'front' || side === 'back' ? [-0.3, 0.3] : [0]) k.rect(u - 0.04, u + 0.04, 0, high, band, 0.5)
      }
    })
    S.layer = 1
    S.vault(-0.46, 0.46, -0.28, 0.28, 0.38, 0.22, shade(wood, 1.1), {
      onEnd: (k) => k.ln([[0, 0.02], [0, 0.2]], band, 0.07)
    })
    S.layer = 2
    for (const u of [-0.3, 0.3])
      S.add([u, 0.6, 0], () => {
        const pts: P3[] = []
        for (let i = 0; i <= 10; i++) {
          const a = (i / 10) * PI
          if (S.sees([0, Math.sin(a) * 0.28 + 0.02, Math.cos(a) * 0.22], [u, 0.38 + Math.sin(a) * 0.22, Math.cos(a) * 0.28])) pts.push([u, 0.385 + Math.sin(a) * 0.225, Math.cos(a) * 0.285])
        }
        if (pts.length > 1) S.rodNow(pts, band, 0.06)
      })
    S.mark([0, 0.38, -0.29], [0, 0, -1], (k) => {
      k.rect(-0.06, 0.06, -0.09, 0.06, '#c8a040', 0.5)
      k.oval(0, -0.03, 0.016, 0.02, '#2a2018', 0.2)
    })
  },

  desk(S, { p, fall }) {
    const wood = p.color ?? '#6a4428'
    for (const u of [-0.7, 0.3])
      S.box(u, u + 0.4, 0, 0.72, -0.32, 0.32, wood, {
        on: (k, half, high, side) => {
          if (side === 'front') return void k.rect(-half + 0.05, half - 0.05, 0.1, high - 0.08, shade(wood, 0.88), 0.5)
          if (side !== 'back') return
          // The drawers are on the side one sits at.
          for (const v of [0.06, 0.28, 0.5]) {
            k.rect(-half + 0.04, half - 0.04, v, v + 0.18, shade(wood, 1.12), 0.5)
            k.oval(0, v + 0.09, 0.02, 0.02, '#c8a04a', 0.3)
          }
        }
      })
    S.layer = 1
    S.box(-0.75, 0.75, 0.72, 0.78, -0.38, 0.38, p.color ? shade(wood, 1.1) : '#8a5a30', { onTop: boardsOnTop('#8a5a30', 0.75, 0.38, 3) })
    // Its papers have slid off when it is tipped over.
    if (fall) return
    S.add([0, 0.79, 0], () => {
      const k = S.face([0, 0.785, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0])
      k.sub(0.08, 0.05, 1, 0.12).rect(-0.16, 0.16, -0.12, 0.12, '#efe6cc', 0.5)
      k.sub(-0.1, -0.08, 1, -0.3).rect(-0.13, 0.13, -0.1, 0.1, '#e6dabc', 0.5)
      for (const v of [0, 0.05, 0.1]) k.sub(0.08, 0.05, 1, 0.12).ln([[-0.11, v - 0.04], [0.1, v - 0.04]], '#6a5a44', 0.01)
    }, 2)
    S.box(-0.6, -0.34, 0.785, 0.87, -0.12, 0.22, '#5a2a2a', { thin: 0.6, on: (k, half, high) => k.ln([[-half, high / 2], [half, high / 2]], '#e8dcc0', 0.03) })
    S.layer = 2
    S.put([0.5, 0.78, -0.1], (k) => {
      k.rect(-0.04, 0.04, 0, 0.08, '#2a2a30', 0.5)
      k.ln([[0, 0.07], [0.09, 0.32]], '#e8e4da', 0.03)
    })
  },

  throne(S, { p }) {
    const seat = p.color ?? '#8a6a2a'
    const fabric = p.color2 ?? '#7d2a1a'
    S.box(-1.4, 1.4, 0, 0.25, -1, 1, '#a8a090')
    S.layer = 1
    S.box(-1.05, 1.05, 0.25, 0.5, -0.65, 0.95, '#b8b0a0')
    S.layer = 2
    S.part([0, 0.5, 0.15], 0, (T) => {
      const dark = shade(seat, 0.86)
      T.box(-0.5, 0.5, 0, 0.45, -0.32, 0.35, dark, { on: (k, half, high) => k.rect(-half + 0.1, half - 0.1, 0.08, high - 0.08, seat, 0.5) })
      T.layer = 1
      T.box(-0.42, 0.42, 0.45, 0.56, -0.34, 0.25, fabric)
      for (const e of [-1, 1]) {
        T.beam([e * 0.52, 0, -0.32], [e * 0.52, 0.9, -0.32], 0.12, dark)
        T.box(Math.min(e * 0.46, e * 0.6), Math.max(e * 0.46, e * 0.6), 0.86, 0.95, -0.42, 0.3, seat)
        T.put([e * 0.52, 0.93, -0.4], (k) => k.oval(0, 0.04, 0.08, 0.08, '#d8b04a', 0.6))
      }
      const back: Pt[] = [[-0.56, 0], [0.56, 0], [0.56, 1.95], [0.35, 2.15], [0, 2.4], [-0.35, 2.15], [-0.56, 1.95]]
      T.add([0, 1.2, 0.36], () => slab(T, back, 0.28, 0.44, seat, (k, front) => {
        k.shape([[-0.38, front ? 0.55 : 0.3], [0.38, front ? 0.55 : 0.3], [0.38, 1.85], [0, 2.06], [-0.38, 1.85]], front ? fabric : dark, 0.6)
        if (front) for (const v of [0.8, 1.1, 1.4, 1.7]) for (const u of v % 0.6 < 0.3 ? [-0.2, 0, 0.2] : [-0.1, 0.1]) k.oval(u, v, 0.022, 0.022, '#d8b04a', 0.3)
      }))
      for (const e of [-1, 1]) T.put([e * 0.55, 1.95, 0.36], (k) => k.oval(0, 0.07, 0.08, 0.1, '#d8b04a', 0.6), 2)
      T.put([0, 2.38, 0.36], (k) => k.oval(0, 0.08, 0.1, 0.11, '#d8b04a', 0.6), 2)
    })
  },

  cage(S, { p }) {
    const iron = p.color ?? '#3a3a40'
    const [w, d, h] = [0.7, 0.5, 1.9]
    S.box(-w, w, 0, 0.1, -d, d, shade(iron, 1.1), { thin: 0.6 })
    S.layer = 1
    const bars: [number, number][] = []
    for (let i = 0; i <= 6; i++) for (const s of [-d, d]) bars.push([-w + (2 * w * i) / 6, s])
    for (let i = 1; i < 4; i++) for (const s of [-w, w]) bars.push([s, -d + (2 * d * i) / 4])
    for (const [u, x] of bars) S.rod([[u, 0.08, x], [u, h, x]], iron, 0.035)
    // The door, with its lock.
    S.mark([0.24, 1, -d - 0.02], [0, 0, -1], (k) => k.rect(-0.07, 0.07, -0.1, 0.1, '#6a6460', 0.6))
    for (const v of [1, h - 0.03]) for (const [a, b] of [[[-w, -d], [w, -d]], [[-w, d], [w, d]], [[-w, -d], [-w, d]], [[w, -d], [w, d]]]) S.beam([a[0], v, a[1]], [b[0], v, b[1]], v > 1.5 ? 0.08 : 0.05, iron, 0.6)
  },

  stairs(S, { p, flight, side }, s) {
    const n = 12
    const rise = flight?.rise ?? (s.kind === 'room' ? Math.min(3, s.ceil - 1.2) : 3)
    const [run, land] = [flight?.run ?? 3.6, flight?.land ?? 0]
    const near = -(run + land) / 2
    const wood = p.color ?? (s.kind === 'room' && s.wallStyle !== 'planks' && s.wallStyle !== 'plaster' ? '#9a9286' : '#7a5232')
    const at = (i: number): number => near + (i * run) / n
    for (let i = 0; i < n; i++)
      S.box(-0.55, 0.55, 0, ((i + 1) * rise) / n, at(i), at(i + 1), wood, {
        thin: 0.7,
        on: (k, half, high, side) => {
          if (side === 'back') return planks(k, -half, half, 0, high, wood, 0.22)
          if (side !== 'front') for (let v = high - 0.5; v > 0; v -= 0.5) k.ln([[-half, v], [half, v]], shade(wood, 0.72), 0.014)
        }
      })
    const rail = '#4a2e1a'
    if (flight) {
      // The landing: as wide as the opening over it, with a rail wherever one could step off.
      const [x0, x1] = !flight.back ? [-0.55, 0.55] : side === 'centre' ? [-1, 1] : side === 'left' ? [-0.55, 1.45] : [-1.45, 0.55]
      const far = near + run + land
      S.box(x0, x1, 0, rise, near + run, far, wood, {
        thin: 0.7,
        on: (k, half, high, face) => {
          if (face === 'front') planks(k, -half, half, 0, high - 0.12, wood, 0.24)
          else if (face !== 'back') for (let v = high - 0.5; v > 0; v -= 0.5) k.ln([[-half, v], [half, v]], shade(wood, 0.72), 0.014)
          if (face !== 'back') k.rect(-half, half, high - 0.12, high, shade(wood, 1.12), 0.5)
        }
      })
      const along = (a: P3, b: P3, posts: number): void => {
        S.beam([a[0], rise + 0.85, a[2]], [b[0], rise + 0.85, b[2]], 0.07, rail)
        for (let i = 0; i <= posts; i++) {
          const [X, z] = [a[0] + ((b[0] - a[0]) * i) / posts, a[2] + ((b[2] - a[2]) * i) / posts]
          S.beam([X, rise, z], [X, rise + 0.85, z], 0.04, rail, 0.5)
        }
      }
      S.layer = 1
      for (const [u, edge] of [[-0.55, x0], [0.55, x1]] as const) {
        // Not along the wall.
        if (s.kind === 'room' && side === (u < 0 ? 'left' : 'right')) continue
        if (Math.abs(edge) > 0.6) along([u, 0, near + run], [edge, 0, near + run], 1)
        along([edge, 0, near + run], [edge, 0, far], 2)
      }
      if (!flight.back) along([x0, 0, far], [x1, 0, far], 2)
      S.layer = 0
    }
    for (const u of [-0.55, 0.55]) {
      S.layer = S.sees([Math.sign(u), 0, 0], [u, 1, 0]) ? 1 : -1
      // Against a wall it has a rail on the open side only.
      if (S.layer < 0 && s.kind === 'room') continue
      S.beam([u, 1, near], [u, rise + 1, near + run], 0.08, rail)
      for (let i = 0; i <= n; i += 3) S.beam([u, (i * rise) / n, at(i)], [u, (i * rise) / n + 1, at(i)], 0.045, rail, 0.6)
    }
    S.layer = 0
  },

  candelabra(S, { p }, _s, style) {
    const metal = p.color ?? (style === 'gold' ? '#d0a23e' : IRON)
    for (let i = 0; i < 3; i++) {
      const a = 0.4 + (i * 2 * PI) / 3
      S.rod([[0, 0.18, 0], [Math.cos(a) * 0.16, 0.1, Math.sin(a) * 0.16], [Math.cos(a) * 0.26, 0.02, Math.sin(a) * 0.26]], metal, 0.045)
    }
    S.beam([0, 0.1, 0], [0, 1.5, 0], 0.05, metal, 0.6)
    S.put([0, 0.72, 0], (k) => k.oval(0, 0, 0.055, 0.055, metal, 0.6), 1)
    S.layer = 1
    // Two arms across it, the outer ones higher; seen from its end they are one behind another.
    for (const r of [0.34, 0.18]) for (const e of [-1, 1]) S.rod(Array.from({ length: 6 }, (_, i): P3 => [e * Math.sin((i / 10) * PI) * r, 1.42 - Math.cos((i / 10) * PI) * r * 0.8, 0]), metal, 0.035)
    const on = p.lit !== false
    for (const [i, u] of [-0.34, -0.18, 0, 0.18, 0.34].entries()) {
      const v = u ? 1.42 : 1.5
      S.put([u, v, 0], (k) => {
        k.rect(-0.06, 0.06, 0, 0.03, metal, 0.5)
        k.rect(-0.026, 0.026, 0.03, 0.2 + (i % 2) * 0.04, '#f3e6c2', 0.5)
        if (on) wick(k, 0, 0.23 + (i % 2) * 0.04, i === 2 ? 0.95 : 0)
      }, 2)
    }
  },

  'armour-stand'(S, { p }, _s, style) {
    const plate = style === 'plate'
    const col = p.color ?? (plate ? '#b8c0c6' : '#8a8e92')
    const dye = p.color2 ?? '#8a2e28'
    S.beam([-0.32, 0.03, 0], [0.32, 0.03, 0], 0.06, WOOD)
    S.beam([0, 0.03, -0.24], [0, 0.03, 0.24], 0.06, WOOD)
    S.beam([0, 0, 0], [0, 1.5, 0], 0.07, WOOD)
    S.layer = 1
    S.turned(0, 0, [[0.32, 0.42], [0.25, 0.7], [0.21, 0.95]], plate ? dye : col, { flat: 0.6, lines: plate ? [] : [0.5, 0.58, 0.66, 0.74, 0.82, 0.9].map((v) => [v, shade(col, 0.66), 0.012]) })
    S.layer = 2
    S.turned(0, 0, [[0.2, 0.92], [0.25, 1.15], [0.3, 1.38], [0.2, 1.48]], col, { flat: 0.62, top: shade(col, 0.6), lines: plate ? [[0.98, shade(col, 0.62), 0.015], [1.05, shade(col, 0.62), 0.015]] : [1, 1.08, 1.16, 1.24, 1.32, 1.4].map((v) => [v, shade(col, 0.66), 0.012]) })
    if (plate) S.mark([0, 1.2, -0.19], [0, 0, -1], (k) => k.ln([[0, -0.24], [0, 0.24]], shade(col, 0.62), 0.02))
    else S.mark([0, 0.93, -0.14], [0, 0, -1], (k) => k.rect(-0.2, 0.2, -0.03, 0.04, '#5a3820', 0.5))
    for (const e of [-1, 1])
      S.flesh([{ balls: [[[e * 0.28, 1.36, 0], 0.095], [[e * 0.37, 1.12, 0], 0.075]], col }], 0.7)
    // Shoulder plates over the arms.
    if (plate) for (const e of [-1, 1]) S.add([e * 0.29, 1.4, 0], () => S.here([e * 0.28, 1.38, 0]).oval(0, 0, 0.115, 0.1, shade(col, 1.08), 0.7), 2.5)
    S.layer = 3
    S.turned(0, 0, [[0.14, 1.52], [0.165, 1.68], [0.14, 1.8], [0.05, 1.87]], col, { flat: 1.05, top: col })
    S.mark([0, 1.68, -0.17], [0, 0, -1], (k) => {
      k.rect(-0.11, 0.11, -0.018, 0.02, '#1e1a18', 0.3)
      k.ln([[0, 0.02], [0, -0.13]], shade(col, 0.6), 0.02)
    })
    if (plate) S.rod([[0, 1.84, -0.12], [0, 1.97, 0], [0, 1.93, 0.16], [0, 1.78, 0.24]], dye, 0.07, 4)
  },

  seating(S, { p }, s, style) {
    const wood = p.color ?? (s.look.wealth === 'poor' ? '#7e5c3a' : '#94643a')
    const r = S.c.r
    const roll = Math.floor(r() * 5)
    const seat = (u: number, w: number, kind: 'wooden' | 'stool' = 'wooden'): void => S.part([u, 0, w], toward(u, w) + (r() - 0.5) * 0.5, (C) => chair(C, wood, kind))
    if (style === 'long') {
      for (const w of [0.74, -0.74]) S.part([0, 0, w], 0, (B) => board(B, 2.3, 0.45, 0.3, shade(wood, 0.92)))
      S.part([0, 0, 0], 0, (T) => {
        board(T, 2.6, 0.78, 0.8, wood, { trestle: true, leg: 0.1 })
        T.layer = 2
        if (p.color2) cloth(T, 1.8, 0.78, 0.8, p.color2)
        laid(T, 0.79, [[-1, 0.1, 0], [-0.55, -0.18, 1], [-0.1, 0.12, 2], [0.3, -0.12, 3], [0.7, 0.2, 0], [1.05, -0.1, 1]], roll)
      })
      return
    }
    if (style === 'barrel') {
      for (const [u, w] of [[0.36, 0.62], [-0.74, -0.08], [0.76, -0.2]]) seat(u, w, 'stool')
      S.part([0, 0, 0], 0, (T) => {
        caskAt(T, [0, 0, 0], [0, 0.93, 0], 0.37)
        T.layer = 1
        T.tube([0, 0.93, 0], [0, 0.97, 0], 0.44, 0.44, shade(wood, 1.12), { plain: true })
        laid(T, 0.98, [[-0.2, 0.05, 0], [0.18, -0.1, 0], [0, 0.18, 4]], roll)
      })
      return
    }
    if (style === 'game') {
      for (const u of [-0.8, 0.8]) seat(u, 0)
      S.part([0, 0, 0], 0, (T) => {
        board(T, 0.8, 0.74, 0.62, wood)
        T.add([0, 0.76, 0], () => {
          const k = T.face([0, 0.76, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0])
          const [n, w] = [6, 0.46]
          k.rect(-w / 2, w / 2, -w / 2, w / 2, '#e8d8b0', 0.7)
          for (let i = 0; i < n; i++) for (let j = i % 2; j < n; j += 2) k.rect(-w / 2 + (j * w) / n, -w / 2 + ((j + 1) * w) / n, -w / 2 + (i * w) / n, -w / 2 + ((i + 1) * w) / n, '#5a3824', 0)
        }, 2)
        for (const [u, w, h, col] of [[-0.17, 0.1, 0.15, '#f2e8d0'], [-0.12, -0.1, 0.11, '#f2e8d0'], [0.04, 0.04, 0.12, '#33231c'], [0.13, -0.12, 0.17, '#33231c'], [0.19, 0.14, 0.1, '#33231c']] as const)
          T.put([u, 0.76, w], (t) => {
            t.shape([[-0.03, 0], [0.03, 0], [0.012, h * 0.7], [-0.012, h * 0.7]], col, 0.4)
            t.oval(0, h * 0.8, 0.022, 0.025, col, 0.4)
          }, 3)
        if (roll % 2) T.put([0.32, 0.75, -0.18], mug, 3)
      })
      return
    }
    // Round, with a chair on every side but one now and then.
    for (const [u, w] of [[0.2, 0.86], [-0.98, 0.16], [1, 0.02], ...(roll > 1 ? [[-0.36, -0.86]] : [])]) seat(u, w)
    S.part([0, 0, 0], 0, (T) => {
      for (let i = 0; i < 4; i++) T.beam([0, 0.26, 0], [Math.cos(0.6 + (i * PI) / 2) * 0.34, 0.02, Math.sin(0.6 + (i * PI) / 2) * 0.34], 0.06, shade(wood, 0.7))
      T.post(0, 0, 0.1, 0.72, 0.065, shade(wood, 0.78))
      T.layer = 1
      if (p.color2) {
        const drop = Array.from({ length: 9 }, (_, i): Pt => [-0.6 + i * 0.15, 0.42 + (i % 2) * 0.07])
        T.put([0, 0, 0], (k) => k.shape([[-0.62, 0.76], ...drop, [0.62, 0.76]], shade(p.color2!, 0.86)))
      }
      T.tube([0, 0.72, 0], [0, 0.78, 0], 0.62, 0.62, p.color2 ?? wood, { plain: true, end: p.color2 ? shade(p.color2, 1.06) : shade(wood, 1.06) })
      laid(T, 0.79, [[-0.36, 0.1, 0], [0.32, -0.12, 1], [-0.02, 0.02, 4], [0.1, -0.34, 0]], roll)
    })
  },

  chair(S, { p }, _s, style) {
    const kind = style as 'wooden' | 'stool' | 'armchair'
    chair(S, kind === 'armchair' ? '#6a4428' : (p.color ?? '#8a5a34'), kind, kind === 'armchair' ? p.color : undefined)
  },

  lectern(L, { p }) {
    // The reader's side, with the open book, is its front.
    L.part([0, 0, 0], PI, (S) => {
    const wood = p.color ?? '#6e4628'
    S.box(-0.28, 0.28, 0, 0.09, -0.24, 0.24, wood)
    S.layer = 1
    S.turned(0, 0, [[0.13, 0.09], [0.08, 0.2], [0.065, 0.55], [0.09, 0.95]], wood)
    S.layer = 2
    // The sloping desk, low edge toward the reader at the back; the open book lies on it.
    const [lo, hi]: [P3, P3] = [[0, 0.95, 0.24], [0, 1.24, -0.2]]
    const flat: P3[] = [[-0.36, lo[1], lo[2]], [0.36, lo[1], lo[2]], [0.36, hi[1], hi[2]], [-0.36, hi[1], hi[2]]]
    S.add([0, 1.1, 0], () => {
      const slope = S.sees([0, 0.44, 0.29], [0, 1.1, 0])
      if (S.sees([0, -0.44, -0.29], [0, 1.1, 0])) S.sheetNow(flat, shade(wood, 1.05), 0.8, { snow: false })
      for (const e of [-1, 1]) S.sheetNow([[e * 0.36, lo[1] - 0.05, lo[2]], [e * 0.36, lo[1], lo[2]], [e * 0.36, hi[1], hi[2]], [e * 0.36, hi[1] - 0.05, hi[2]]], wood, 0.5)
      if (slope) S.sheetNow(flat, shade(wood, 1.15), 0.8, { snow: false })
      const n = 0.03
      const page = (e: number, col: string): void => {
        const t = (u: number, a: number, up: number): P3 => [u, lo[1] + (hi[1] - lo[1]) * a + up, lo[2] + (hi[2] - lo[2]) * a]
        S.sheetNow([t(0, 0.1, n), t(e * 0.31, 0.1, n + 0.03), t(e * 0.31, 0.92, n + 0.03), t(0, 0.92, n)], col, 0.7, { snow: false })
        if (slope) for (const a of [0.3, 0.45, 0.6, 0.75]) S.lineNow([t(e * 0.05, a, n + 0.01), t(e * 0.26, a, n + 0.035)], '#7a6a4a', 0.012)
      }
      page(-1, '#f0e6ca')
      page(1, '#e4d8b8')
      S.lineNow([[0.04, 0.98, 0.25], [0.05, 0.78, 0.27]], p.color2 ?? '#a83228', 0.03)
    })
    })
  },

  curio(S, { p }, _s, style) {
    const brass = p.color ?? '#c8963c'
    const wood = '#6a4426'
    const feet = (h: number): void => {
      for (let i = 0; i < 3; i++) S.beam([Math.cos(0.5 + (i * 2 * PI) / 3) * 0.34, 0, Math.sin(0.5 + (i * 2 * PI) / 3) * 0.34], [0, h, 0], 0.05, i ? wood : shade(wood, 0.8))
      S.layer = 1
    }
    const ball = (v: number, r: number, col: string): void => S.put([0, v, 0], (k) => {
      k.oval(0, 0, r, r, col)
      k.dark(arc(-r * 0.12, -r * 0.06, r * 0.88, r * 0.94, PI * 0.8, PI * 1.6), 0.16)
    })
    switch (style) {
      case 'telescope':
        feet(1.1)
        S.tube([-0.6, 0.94, 0], [0.12, 1.33, 0], 0.07, 0.075, brass, { hoops: [[0.5, 0.03, shade(brass, 0.7)]] })
        S.tube([0.1, 1.32, 0], [0.66, 1.62, 0], 0.09, 0.1, shade(brass, 1.1), { hoops: [[0.94, 0.05, shade(brass, 0.7)]], end: '#a8c8d8' })
        S.tube([-0.7, 0.885, 0], [-0.6, 0.94, 0], 0.05, 0.05, IRON, { end: '#1c1a1e' })
        S.put([0, 1.18, 0], (k) => k.oval(0, 0, 0.07, 0.07, IRON, 0.6))
        return
      case 'harp': {
        S.box(-0.44, 0.12, 0, 0.12, -0.16, 0.16, wood)
        S.layer = 1
        for (let i = 0; i < 9; i++) S.line([[-0.26 + i * 0.075, 0.26 + i * 0.095, 0], [-0.24 + i * 0.075, 1.36 - Math.sin(i * 0.4) * 0.1, 0]], '#f4ecd4', 0.012)
        // The sound box is wide, the pillar and the neck are thin.
        S.sheet([[-0.36, 0.12, -0.12], [0.44, 1.2, -0.06], [0.44, 1.2, 0.06], [-0.36, 0.12, 0.12]], shade(wood, 1.15), 0.7, { snow: false })
        S.beam([-0.36, 0.1, 0], [0.44, 1.2, 0], 0.11, wood)
        S.beam([-0.32, 0.14, 0], [-0.34, 1.5, 0], 0.09, brass)
        S.rod([[-0.36, 1.5, 0], [-0.1, 1.42, 0], [0.16, 1.24, 0], [0.44, 1.22, 0]], brass, 0.09)
        S.put([-0.36, 1.52, 0], (k) => k.oval(0, 0, 0.08, 0.08, brass, 0.6))
        return
      }
      case 'mirror':
        for (const u of [-0.3, 0.3]) {
          S.beam([u * 1.2, 0, -0.18], [u, 0.6, 0], 0.06, wood)
          S.beam([u * 1.2, 0, 0.2], [u, 0.6, 0], 0.06, wood)
        }
        S.layer = 1
        S.add([0, 1.08, 0], () => slab(S, arc(0, 1.08, 0.42, 0.78, 0, 2 * PI, 25).slice(0, -1), -0.035, 0.035, brass, (k, front) => {
          if (!front) return void k.oval(0, 1.08, 0.34, 0.7, shade(wood, 1.1), 0.6)
          k.oval(0, 1.08, 0.33, 0.69, '#a8c0cc', 0.6)
          k.dark([[-0.2, 1.4], [0.02, 1.66], [0.12, 1.6], [-0.24, 1.14]], 0.5, '#fff')
          k.dark([[-0.18, 0.86], [0.2, 1.36], [0.24, 1.26], [-0.12, 0.76]], 0.3, '#fff')
        }))
        S.put([0, 1.87, 0], (k) => k.oval(0, 0, 0.08, 0.08, '#b83a4a', 0.6))
        return
      case 'orrery': {
        feet(0.8)
        S.tube([0, 0.78, 0], [0, 0.86, 0], 0.3, 0.3, wood, { plain: true })
        S.layer = 2
        S.beam([0, 0.86, 0], [0, 1.3, 0], 0.04, brass, 0.6)
        S.layer = 3
        const path = (r: number, tilt: number): ((a: number) => P3) => (a) => [Math.cos(a) * r, 1.3 + Math.cos(a) * r * tilt, Math.sin(a) * r]
        const rings: [number, number, number, number, string][] = [[0.7, 0.16, 0.5, 0.07, '#4a86c8'], [0.5, -0.1, 2.8, 0.085, '#b8583a'], [0.32, 0.05, 5.2, 0.05, '#7ab06a']]
        for (const [r, tilt] of rings) for (let i = 0; i < 6; i++) S.line(Array.from({ length: 5 }, (_, j) => path(r, tilt)(((i + j / 4) / 6) * 2 * PI)), brass, 0.025)
        S.put([0, 1.3, 0], (k) => k.oval(0, 0, 0.13, 0.13, '#f0c040', 0.6))
        for (const [r, tilt, a, size, col] of rings) S.put(path(r, tilt)(a), (k) => k.oval(0, 0, size, size, col, 0.5))
        return
      }
      default: {
        feet(0.52)
        ball(0.94, 0.36, '#6a9ab0')
        S.add([0, 0.94, 0], () => {
          // Lands on the side of the globe that is turned to us.
          for (const [a, v, w, h, col] of [[0.5, 0.12, 0.17, 0.13, '#c8b070'], [2.2, -0.08, 0.15, 0.14, '#9ab06a'], [3.9, 0.08, 0.18, 0.12, '#b8a868'], [5.3, -0.12, 0.13, 0.11, '#8aa85a']] as const) {
            const n: P3 = [Math.sin(a), 0, -Math.cos(a)]
            const p: P3 = [n[0] * 0.34, 0.94 + v, n[2] * 0.34]
            if (S.sees(n, p)) S.face(p, [-n[2], 0, n[0]], [0, 1, 0], n).shape([[-w, 0], [-w * 0.4, h], [w * 0.5, h * 0.8], [w * 0.9, 0], [w * 0.3, -h], [-w * 0.6, -h * 0.7]], col, 0.3)
          }
        }, 1.5)
        // The brass ring stands across it.
        S.rod(arc(0, 0.94, 0.42, 0.42, -2.3, 1.1, 14).map(([u, v]): P3 => [u, v, 0]), brass, 0.05, S.broad ? 2 : 1)
      }
    }
  },

  workbench(S, { p }, _s, style) {
    const wood = p.color ?? '#7e5636'
    board(S, 2.1, 0.86, 0.62, wood)
    S.box(-0.92, 0.92, 0.22, 0.28, -0.22, 0.22, shade(wood, 0.75), { thin: 0.6 })
    // What lies on it: at its place along the bench, and before or behind the rest.
    const on = (u: number, draw: (k: Kit) => void, w = 0): void => S.put([u, 0.87, w], draw, 2)
    const low = (u: number, draw: (k: Kit) => void): void => S.put([u, 0.29, 0], draw, 0.5)
    switch (style) {
      case 'tailor': {
        for (const [i, u] of [-0.75, -0.42].entries()) on(u, (t) => ware(t.sub(0, 0, 1.2), 'cloth', i + 1))
        const dye = p.color2 ?? '#3a5a8a'
        S.layer = 2
        S.box(0.04, 0.96, 0.86, 0.92, -0.33, 0.3, dye, { top: shade(dye, 1.15), thin: 0.7 })
        for (const e of [-0.335, 0.31]) S.panel(e, (k) => k.shape([[0.04, 0.9], [0.96, 0.9], [0.96, 0.6], [0.7, 0.48], [0.5, 0.6], [0.2, 0.5], [0.04, 0.62]], dye, 0.7), [0.5, 0.7, e], 0.6)
        on(-0.08, (t) => tradeLittle(t.sub(0, 0.14, 0.4), 'needle'), -0.1)
        low(-0.5, (t) => ware(t.sub(0, 0, 1.2), 'cloth', 3))
        return
      }
      case 'alchemist':
        for (const [i, u] of [-0.86, 0.62, 0.88].entries()) on(u, (t) => ware(t.sub(0, 0, 1.15), 'potions', i + 1), i % 2 ? 0.1 : -0.05)
        on(-0.52, (t) => ware(t, 'books', 1), 0.08)
        S.layer = 2
        // A flask over a small flame, piped into another.
        S.rod([[-0.22, 0.88, 0], [-0.22, 1.07, 0], [0.02, 1.07, 0], [0.02, 0.88, 0]], IRON, 0.02)
        S.put([-0.1, 0.88, 0], (t) => {
          if (p.lit !== false) flame(t, 0, 0.01, 0.09, 0.16, '#6ab0ff', 0.28)
          t.rect(-0.03, 0.03, 0.37, 0.51, '#dfe8e4', 0.5)
          t.oval(0, 0.3, 0.12, 0.115, '#8a5ac0', 0.6)
        })
        S.rod([[-0.08, 1.38, 0], [0.12, 1.45, 0], [0.3, 1.3, 0], [0.34, 1.1, 0]], '#c08a44', 0.025)
        S.put([0.34, 0.87, 0], (t) => t.shape([[-0.1, 0], [0.1, 0], [0.04, 0.2], [-0.04, 0.2]], '#58b884', 0.6))
        low(-0.4, (t) => ware(t.sub(0, 0, 1.2), 'scrolls', 0))
        low(0.45, (t) => ware(t.sub(0, 0, 1.2), 'pottery', 2))
        return
      case 'merchant':
        on(-0.05, (t) => tradeLittle(t.sub(0, 0.3, 0.75), 'scales'))
        on(-0.75, (t) => ware(t.sub(0, 0, 1.2), 'books', 1))
        on(-0.42, (t) => ware(t, 'scrolls', 0))
        for (const [u, n, w] of [[0.45, 4, 0.05], [0.58, 6, -0.08], [0.71, 3, 0.1]] as const) on(u, (t) => {
          for (let i = 0; i < n; i++) t.oval(0, 0.02 + i * 0.026, 0.055, 0.022, '#dcae3e', 0.4)
        }, w)
        on(0.94, (t) => t.shape([[-0.1, 0], [0.08, 0], [0.09, 0.12], [0.01, 0.2], [-0.04, 0.2], [-0.11, 0.12]], '#8a6238', 0.6))
        return
      case 'butcher':
        for (const [i, u] of [-0.75, 0.75].entries()) on(u, (t) => ware(t.sub(0, 0, 1.25), 'meat', i))
        on(0.35, (t) => ware(t.sub(0, 0, 1.2), 'vegetables', 0), 0.1)
        S.layer = 2
        S.box(-0.4, 0.05, 0.86, 0.91, -0.16, 0.16, '#c8a06a', { thin: 0.5 })
        on(-0.18, (t) => {
          t.shape([[-0.16, 0.06], [0.13, 0.06], [0.13, 0.2], [-0.16, 0.18]], '#c8d0d4', 0.6)
          t.ln([[0.13, 0.14], [0.32, 0.15]], '#5a3420', 0.045)
        }, -0.05)
        low(0.4, (t) => ware(t.sub(0, 0, 1.2), 'vegetables', 1))
        return
      case 'potter':
        for (const [i, u] of [-0.8, -0.48, 0.5, 0.82].entries()) on(u, (t) => ware(t.sub(0, 0, 1.15), 'pottery', i), i % 2 ? 0.08 : -0.06)
        S.layer = 2
        S.tube([0, 0.86, 0], [0, 0.92, 0], 0.2, 0.2, '#8a8478', { plain: true })
        S.put([0, 0.93, 0], (t) => ware(t.sub(0, 0, 1.1), 'pottery', 3), 3)
        low(0, (t) => ware(t.sub(0, 0, 1.2), 'pottery', 1))
        return
      default:
        S.layer = 2
        for (const w of [-0.12, 0.02]) S.beam([-0.8, 0.9, w], [-0.14, 0.94, w + 0.05], 0.05, '#d8b078', 0.5)
        // A plane, a saw and a mallet, with shavings.
        S.box(0.06, 0.42, 0.87, 0.95, -0.05, 0.05, '#a8743c', { thin: 0.6 })
        S.beam([0.22, 0.95, 0], [0.18, 1.06, 0], 0.05, '#8a5a2c', 0.5)
        S.panel(0.12, (t) => t.shape([[0.5, 0.9], [0.98, 0.88], [0.98, 1.06], [0.86, 1.08], [0.5, 0.94]], '#c4ccd0', 0.6), [0.7, 0.95, 0.12])
        S.beam([0.98, 0.9, 0.12], [1, 1.08, 0.12], 0.08, '#7a4a28', 0.6)
        for (const [u, w] of [[-0.15, -0.2], [-0.05, -0.15], [0.47, -0.2]]) on(u, (t) => t.ln(arc(0, 0.03, 0.04, 0.035, 0, PI * 1.6, 7), '#ecd09a', 0.016), w)
        for (const w of [-0.08, 0.08]) S.beam([-0.8, 0.33, w], [0.4, 0.36, w], 0.06, '#c89c60', 0.5, 0.5)
    }
  },

  loom(S, { p }) {
    const wood = p.color ?? '#7a5232'
    const dye = p.color2 ?? '#a83a3a'
    for (const u of [-0.82, 0.82]) {
      S.beam([u, 0, 0], [u, 1.9, 0], 0.12, wood)
      S.beam([u, 0.04, -0.32], [u, 0.04, 0.36], 0.08, wood)
      S.beam([u, 0.08, 0.32], [u, 0.8, 0.02], 0.07, shade(wood, 0.85))
    }
    S.layer = 1
    S.panel(0, (k, front) => {
      for (let u = -0.7; u <= 0.7; u += 0.09) k.ln([[u, 0.95], [u, 1.78]], '#efe6d0', 0.014)
      k.rect(-0.72, 0.72, 0.42, 1.02, front ? dye : shade(dye, 0.85))
      for (const [i, v] of [0.52, 0.64, 0.78, 0.9].entries()) k.ln([[-0.72, v], [0.72, v]], ['#e8c860', '#efe6d0', '#3a5a8a', '#efe6d0'][i], 0.035)
      if (front) for (let u = -0.6; u <= 0.6; u += 0.24) k.shape([[u - 0.07, 0.71], [u, 0.76], [u + 0.07, 0.71], [u, 0.66]], '#e8c860', 0.2)
    })
    for (const v of [0.38, 1.8]) S.tube([-0.88, v, 0], [0.88, v, 0], 0.06, 0.06, shade(wood, 1.12))
    S.layer = 2
    S.beam([-0.8, 1.32, -0.05], [0.8, 1.32, -0.05], 0.06, shade(wood, 1.2), 0.6)
    const roll = Math.floor(S.c.r() * 4)
    S.put([0.72, 0, -0.34], (t) => ware(t.sub(0, 0, 1.1), 'cloth', roll), 0)
  }
}

/** A cloth over the middle of a table top, hanging down before and behind. */
function cloth(S: Solid, w: number, h: number, d: number, col: string, drop = 0.4, edge?: string): void {
  const y = h + 0.012
  S.add([0, y, 0], () => {
    if (S.sees([0, 1, 0], [0, y, 0])) S.face([0, y, 0], [1, 0, 0], [0, 0, 1], [0, 1, 0]).rect(-w / 2, w / 2, -d / 2 - 0.01, d / 2 + 0.01, S.c.snow ? mix(col, '#f2f5fb', 0.8) : col, 0.6)
    for (const e of [-1, 1] as const) {
      const at: P3 = [0, y, e * (d / 2 + 0.015)]
      if (!S.sees([0, 0, e], at)) continue
      const k = S.face(at, [-e, 0, 0], [0, 1, 0], [0, 0, e])
      const hem = Array.from({ length: 9 }, (_, i): Pt => [w / 2 - (w * i) / 8, -drop - (i % 2) * 0.03])
      k.shape([[-w / 2, 0], [w / 2, 0], ...hem], shade(col, 0.92), 0.6)
      if (edge) k.ln([[-w / 2, -drop + 0.05], [w / 2, -drop + 0.05]], edge, 0.035)
    }
  })
}

/** A flat board of any outline between two depths, with its edge; `face` paints the side that shows. Drawn at once. */
export function slab(S: Solid, outline: Pt[], w0: number, w1: number, col: string, face?: (k: Kit, front: boolean) => void, thin = 0.8): void {
  const mid = outline.reduce((s, p): Pt => [s[0] + p[0] / outline.length, s[1] + p[1] / outline.length], [0, 0] as Pt)
  const front = S.sees([0, 0, -1], [mid[0], mid[1], w0])
  const near = front ? w0 : w1
  const round = outline.reduce((s, p, i) => {
    const q = outline[(i + 1) % outline.length]
    return s + p[0] * q[1] - q[0] * p[1]
  }, 0) > 0 ? 1 : -1
  const edge = outline.length > 12 ? 0 : thin * 0.7
  for (let i = 0; i < outline.length; i++) {
    const [a, b] = [outline[i], outline[(i + 1) % outline.length]]
    const n: P3 = [(b[1] - a[1]) * round, (a[0] - b[0]) * round, 0]
    if (S.sees(n, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, near])) S.sheetNow([[a[0], a[1], w0], [b[0], b[1], w0], [b[0], b[1], w1], [a[0], a[1], w1]], shade(col, 0.85), edge)
  }
  const k = S.face([0, 0, near], [1, 0, 0], [0, 1, 0], [0, 0, front ? -1 : 1])
  k.shape(outline, col, thin)
  face?.(k, front)
}

function tradeLittle(q: Kit, name: 'needle' | 'scales'): void {
  if (name === 'needle') {
    q.rect(-0.2, 0.2, 0.24, 0.32, WOOD, 0.6)
    q.rect(-0.2, 0.2, -0.32, -0.24, WOOD, 0.6)
    q.rect(-0.14, 0.14, -0.24, 0.24, '#e0b040', 0.6)
    return
  }
  const g = '#c8963c'
  q.rect(-0.2, 0.2, -0.4, -0.33, g, 0.6)
  q.beam([0, -0.36], [0, 0.4], 0.05, g, 0.6)
  q.beam([-0.38, 0.32], [0.38, 0.26], 0.045, g, 0.6)
  for (const [s, v] of [[-1, 0.31], [1, 0.27]] as const) {
    for (const d of [-0.13, 0.13]) q.ln([[s * 0.36, v], [s * 0.36 + d, v - 0.36]], g, 0.014)
    q.shape([[s * 0.36 - 0.15, v - 0.36], [s * 0.36 + 0.15, v - 0.36], [s * 0.36 + 0.07, v - 0.46], [s * 0.36 - 0.07, v - 0.46]], g, 0.6)
  }
}
