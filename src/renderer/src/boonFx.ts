import type { BoonSign, ResolvedEffect } from '../../shared/effects'
import { bell, easeIn, easeInOut, easeOut, lerp, mix, path, ramp, smooth, sparkle, TOK, type Floaters, type Material, type P } from './arcaneKit'
import { CELL } from './mapSize'
import type { HitCtx } from './weaponHits'

/**
 * The `boon` form of the arcane recipe: the small spells and features that change something about a creature without a
 * bang (strength, speech, footing, luck, a sharper mind). A sign of light draws itself above the head, does one thing
 * of its own (a fist punches up, a key turns, a heart beats, a crown is lowered) and sinks into the creature, which
 * lights up from within. Which sign says what the boon is; the colour and the particles say whose it is.
 */

type XY = [number, number]
type Act = 'settle' | 'punch' | 'beat' | 'turn' | 'cog' | 'stamp' | 'write' | 'lower' | 'flip' | 'flicker' | 'open' | 'drift' | 'blow'

const ring = (x: number, y: number, r: number, a0 = 0, a1 = 360, ry = r): XY[] => {
  const n = Math.max(6, Math.round(Math.abs(a1 - a0) / 18))
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180
    return [x + Math.cos(a) * r, y + Math.sin(a) * ry]
  })
}
const star = (n: number, r: number, inner: number): XY[] => Array.from({ length: n * 2 + 1 }, (_, i) => [Math.sin((i / n) * Math.PI) * (i % 2 ? inner : r), -Math.cos((i / n) * Math.PI) * (i % 2 ? inner : r)])
const cog = (): XY[] => Array.from({ length: 33 }, (_, i) => {
  const a = (i / 32) * Math.PI * 2
  const r = i % 4 === 1 || i % 4 === 2 ? 0.56 : 0.4
  return [Math.cos(a) * r, Math.sin(a) * r]
})
const coil = (turns: number, r: number): XY[] => Array.from({ length: turns * 16 + 1 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2
  return [Math.cos(a) * r * (i / (turns * 16)), Math.sin(a) * r * (i / (turns * 16))]
})

/** Each sign in a square from -0.6 to 0.6: its strokes (the first is filled faintly when `solid`), and what it does. */
const SIGNS: Record<BoonSign, { lines: XY[][]; solid?: boolean; act: Act }> = {
  fist: { solid: true, act: 'punch', lines: [[[-0.36, 0.02], [-0.36, -0.36], [-0.26, -0.46], [-0.15, -0.4], [-0.06, -0.52], [0.06, -0.46], [0.13, -0.5], [0.25, -0.42], [0.36, -0.36], [0.4, -0.2], [0.4, 0.1], [0.26, 0.3], [0.26, 0.58], [-0.24, 0.58], [-0.24, 0.3], [-0.36, 0.02]], [[-0.36, -0.06], [0.08, -0.06], [0.12, 0.08], [-0.02, 0.14]], [[-0.15, -0.38], [-0.15, -0.08]], [[0.04, -0.46], [0.04, -0.08]], [[0.22, -0.42], [0.22, -0.02]]] },
  shield: { solid: true, act: 'stamp', lines: [[[0, -0.58], [0.44, -0.42], [0.42, 0.06], [0.24, 0.38], [0, 0.6], [-0.24, 0.38], [-0.42, 0.06], [-0.44, -0.42], [0, -0.58]], [[0, -0.4], [0, 0.4]], [[-0.3, -0.12], [0.3, -0.12]]] },
  heart: { solid: true, act: 'beat', lines: [[[0, 0.54], [-0.34, 0.2], [-0.54, -0.08], [-0.5, -0.36], [-0.28, -0.48], [-0.08, -0.38], [0, -0.2], [0.08, -0.38], [0.28, -0.48], [0.5, -0.36], [0.54, -0.08], [0.34, 0.2], [0, 0.54]]] },
  speech: { solid: true, act: 'beat', lines: [[[-0.1, 0.26], [-0.34, 0.56], [-0.32, 0.22], [-0.52, 0.06], [-0.56, -0.16], [-0.42, -0.4], [-0.14, -0.5], [0.18, -0.5], [0.44, -0.38], [0.56, -0.14], [0.48, 0.1], [0.24, 0.24], [-0.1, 0.26]], ring(-0.24, -0.12, 0.05), ring(0, -0.12, 0.05), ring(0.24, -0.12, 0.05)] },
  key: { act: 'turn', lines: [ring(0, -0.36, 0.22), [[0, -0.14], [0, 0.58]], [[0, 0.54], [0.24, 0.54], [0.24, 0.42]], [[0, 0.32], [0.18, 0.32]]] },
  mask: { solid: true, act: 'open', lines: [[[-0.56, -0.3], [-0.2, -0.4], [0, -0.32], [0.2, -0.4], [0.56, -0.3], [0.5, 0.06], [0.28, 0.26], [0.08, 0.16], [0, 0.02], [-0.08, 0.16], [-0.28, 0.26], [-0.5, 0.06], [-0.56, -0.3]], ring(-0.27, -0.08, 0.14, 0, 360, 0.08), ring(0.27, -0.08, 0.14, 0, 360, 0.08)] },
  book: { solid: true, act: 'open', lines: [[[0, -0.3], [-0.28, -0.42], [-0.6, -0.34], [-0.6, 0.36], [-0.28, 0.28], [0, 0.42], [0.28, 0.28], [0.6, 0.36], [0.6, -0.34], [0.28, -0.42], [0, -0.3], [0, 0.42]], [[-0.46, -0.16], [-0.14, -0.14]], [[-0.46, 0.04], [-0.14, 0.06]], [[0.14, -0.14], [0.46, -0.16]], [[0.14, 0.06], [0.46, 0.04]]] },
  boot: { solid: true, act: 'stamp', lines: [[[-0.28, -0.56], [0.12, -0.56], [0.1, 0.02], [0.44, 0.18], [0.54, 0.36], [0.54, 0.5], [-0.3, 0.5], [-0.28, -0.56]], [[-0.28, -0.38], [0.12, -0.38]], [[-0.3, 0.38], [0.54, 0.38]]] },
  crown: { solid: true, act: 'lower', lines: [[[-0.48, 0.34], [-0.58, -0.28], [-0.26, 0.0], [0, -0.46], [0.26, 0.0], [0.58, -0.28], [0.48, 0.34], [-0.48, 0.34]], [[-0.44, 0.18], [0.44, 0.18]], ring(0, -0.5, 0.05), ring(-0.58, -0.34, 0.05), ring(0.58, -0.34, 0.05)] },
  quill: { solid: true, act: 'write', lines: [[[-0.36, 0.44], [-0.2, 0.0], [0.12, -0.42], [0.54, -0.58], [0.46, -0.14], [0.14, 0.14], [-0.2, 0.24], [-0.36, 0.44]], [[-0.5, 0.6], [0.34, -0.38]], [[-0.02, 0.0], [0.22, 0.04]], [[0.12, -0.18], [0.4, -0.14]]] },
  drop: { solid: true, act: 'beat', lines: [[[0, -0.58], [0.2, -0.22], [0.36, 0.08], [0.34, 0.34], [0.16, 0.52], [-0.16, 0.52], [-0.34, 0.34], [-0.36, 0.08], [-0.2, -0.22], [0, -0.58]], ring(-0.02, 0.18, 0.2, 100, 180)] },
  hand: { solid: true, act: 'settle', lines: [[[-0.2, 0.56], [-0.28, 0.2], [-0.54, -0.06], [-0.44, -0.16], [-0.24, 0.0], [-0.28, -0.44], [-0.18, -0.48], [-0.1, -0.1], [-0.06, -0.58], [0.05, -0.58], [0.08, -0.1], [0.16, -0.5], [0.26, -0.48], [0.24, -0.06], [0.36, -0.32], [0.45, -0.28], [0.36, 0.16], [0.24, 0.56], [-0.2, 0.56]]] },
  star: { solid: true, act: 'flip', lines: [star(5, 0.6, 0.25)] },
  sun: { solid: true, act: 'cog', lines: [ring(0, 0, 0.26), ...Array.from({ length: 8 }, (_, i): XY[] => [[Math.cos((i * Math.PI) / 4) * 0.36, Math.sin((i * Math.PI) / 4) * 0.36], [Math.cos((i * Math.PI) / 4) * (i % 2 ? 0.5 : 0.6), Math.sin((i * Math.PI) / 4) * (i % 2 ? 0.5 : 0.6)]])] },
  cog: { solid: true, act: 'cog', lines: [cog(), ring(0, 0, 0.18)] },
  leaf: { solid: true, act: 'drift', lines: [[[-0.42, 0.42], [-0.44, 0.0], [-0.16, -0.36], [0.5, -0.52], [0.36, 0.1], [0.02, 0.4], [-0.42, 0.42]], [[-0.58, 0.58], [0.28, -0.3]], [[-0.18, 0.18], [-0.2, -0.12]], [[-0.02, 0.02], [0.24, 0.04]]] },
  flame: { solid: true, act: 'flicker', lines: [[[0.02, -0.6], [0.14, -0.3], [0.38, -0.04], [0.42, 0.24], [0.26, 0.5], [0, 0.58], [-0.28, 0.48], [-0.42, 0.22], [-0.36, -0.04], [-0.2, -0.2], [-0.12, 0.0], [0.02, -0.26], [0.02, -0.6]], [[0.02, 0.0], [0.18, 0.24], [0.1, 0.46], [-0.12, 0.44], [-0.16, 0.24], [0.02, 0.0]]] },
  horn: { solid: true, act: 'blow', lines: [[[-0.6, -0.3], [-0.44, 0.06], [-0.16, 0.2], [0.1, 0.06], [0.22, -0.2], [0.24, -0.52], [0.64, -0.4], [0.56, 0.04], [0.34, 0.38], [0, 0.54], [-0.38, 0.42], [-0.62, 0.1], [-0.68, -0.26], [-0.6, -0.3]], [[0.24, -0.52], [0.42, -0.36], [0.64, -0.4]], [[-0.3, 0.14], [-0.4, 0.42]], [[0.06, 0.1], [0.26, 0.42]]] },
  feather: { solid: true, act: 'drift', lines: [[[-0.3, 0.34], [-0.38, 0.0], [-0.14, -0.38], [0.42, -0.6], [0.4, -0.2], [0.14, 0.16], [-0.3, 0.34]], [[-0.52, 0.6], [0.3, -0.44]], [[-0.36, 0.08], [-0.16, 0.12]], [[0.26, 0.0], [0.04, -0.12]]] },
  door: { solid: true, act: 'open', lines: [[[-0.36, 0.58], [-0.36, -0.2], [-0.24, -0.46], [0, -0.58], [0.24, -0.46], [0.36, -0.2], [0.36, 0.58], [-0.36, 0.58]], [[0, -0.58], [0, 0.58]], ring(0.1, 0.08, 0.04), ring(-0.1, 0.08, 0.04)] },
  coin: { solid: true, act: 'flip', lines: [ring(0, 0, 0.5), ring(0, 0, 0.38), star(4, 0.28, 0.1)] },
  skull: { solid: true, act: 'settle', lines: [[[-0.2, 0.56], [-0.22, 0.3], [-0.42, 0.16], [-0.48, -0.14], [-0.34, -0.44], [0, -0.58], [0.34, -0.44], [0.48, -0.14], [0.42, 0.16], [0.22, 0.3], [0.2, 0.56], [-0.2, 0.56]], ring(-0.2, -0.04, 0.12), ring(0.2, -0.04, 0.12), [[0, 0.12], [-0.05, 0.24], [0.05, 0.24], [0, 0.12]], [[-0.06, 0.4], [-0.06, 0.56]], [[0.07, 0.4], [0.07, 0.56]]] },
  paw: { solid: true, act: 'stamp', lines: [[[0, -0.02], [0.22, 0.12], [0.36, 0.36], [0.24, 0.52], [0, 0.46], [-0.24, 0.52], [-0.36, 0.36], [-0.22, 0.12], [0, -0.02]], ring(-0.42, -0.08, 0.11, 0, 360, 0.15), ring(-0.16, -0.36, 0.11, 0, 360, 0.16), ring(0.16, -0.36, 0.11, 0, 360, 0.16), ring(0.42, -0.08, 0.11, 0, 360, 0.15)] },
  mind: { act: 'cog', lines: [coil(3, 0.56)] },
  chevrons: { act: 'punch', lines: [[[-0.4, 0.56], [0, 0.2], [0.4, 0.56]], [[-0.4, 0.2], [0, -0.16], [0.4, 0.2]], [[-0.4, -0.16], [0, -0.52], [0.4, -0.16]]] },
  moon: { solid: true, act: 'drift', lines: [[...ring(0, 0, 0.56, -60, -300), ...ring(0.26, 0, 0.45, 92, 268)]] },
  scales: { act: 'write', lines: [[[0, -0.56], [0, 0.52]], [[-0.24, 0.54], [0.24, 0.54]], [[-0.46, -0.36], [0.46, -0.36]], [[-0.46, -0.36], [-0.62, 0.06], [-0.3, 0.06], [-0.46, -0.36]], [[0.46, -0.36], [0.3, 0.06], [0.62, 0.06], [0.46, -0.36]]] },
  knot: { act: 'turn', lines: [ring(-0.2, 0, 0.32, 0, 360, 0.24), ring(0.2, 0, 0.32, 0, 360, 0.24)] }
}

for (const x of Object.values(SIGNS)) x.lines = x.lines.map(smooth)

/** The strokes of a sign (the first is its outline), for the auras that carry one; nothing when it isn't a sign. */
export const signStrokes = (variant: string | undefined): [number, number][][] | undefined => SIGNS[variant as BoonSign]?.lines

const BURST: Record<Material, Parameters<Floaters['burst']>[0]> = { fire: 'fire', ice: 'ice', water: 'water', plant: 'plant', earth: 'earth', light: 'light', lightning: 'lightning', magic: 'magic', wind: 'wind', plain: 'light' }

export function boonForm(kit: { fx: ResolvedEffect; targets: P[]; c1: number; c2: number; mat: Material; s: number; fl: Floaters; first: (key: string) => boolean }): (c: HitCtx, k: number) => void {
  const { fx, targets, c1, c2, mat, s, fl, first } = kit
  const sign = SIGNS[(fx.variant as BoonSign) in SIGNS ? (fx.variant as BoonSign) : 'star']
  const white = mix(c2, 0xffffff, 0.5)
  // How long each stroke is, so that the pen moves at one speed over all of them.
  const lengths = sign.lines.map((l) => l.reduce((n, q, i) => (i ? n + Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]) : 0), 0))
  const total = lengths.reduce((a, b) => a + b, 0) || 1

  return (c, k) => {
    const drawn = easeInOut(ramp(k, 0.02, 0.3))
    const go = ramp(k, 0.3, 0.62)
    const sink = easeIn(ramp(k, 0.62, 0.78))
    const lit = bell(k, 0.72, 1)
    const t = c.el / 1000 / Math.max(0.4, c.factor)
    for (const [ti, p] of targets.entries()) {
      // What this sign does while it hangs there.
      let sx = 1
      let sy = 1
      let turn = 0
      let dx = 0
      let dy = Math.sin(t * 3) * 0.03
      switch (sign.act) {
        case 'punch': dy += 0.22 * bell(go, 0, 0.45) - 0.4 * bell(go, 0.35, 1); break
        case 'beat': sx = sy = 1 + 0.2 * bell(go, 0, 0.4) + 0.28 * bell(go, 0.42, 0.95); break
        case 'turn': turn = (Math.PI / 2) * easeInOut(ramp(go, 0.2, 0.7)); break
        case 'cog': turn = t * 1.6; break
        case 'stamp': dy += -0.3 * bell(go, 0, 0.5) - 0.42 * bell(go, 0.5, 1); break
        case 'write': turn = Math.sin(go * Math.PI * 5) * 0.22 * bell(go, 0, 1); break
        case 'lower': dy += -0.35 + 0.35 * easeInOut(go); break
        case 'flip': sx = Math.cos(go * Math.PI * 3) * (go < 1 ? 1 : -1); dy -= 0.35 * bell(go, 0, 1); break
        case 'flicker': sx = 1 + 0.07 * Math.sin(t * 23); sy = 1 + 0.1 * Math.sin(t * 17 + 1); break
        case 'open': sx = 0.12 + 0.88 * easeOut(ramp(k, 0.08, 0.5)); break
        case 'drift': dx = Math.sin(go * Math.PI * 2) * 0.3; turn = Math.sin(go * Math.PI * 2 + 0.6) * 0.35; dy += -0.2 + 0.2 * go; break
        case 'blow': sx = sy = 1 + 0.08 * Math.sin(go * Math.PI * 8) * bell(go, 0, 1); turn = -0.18 * bell(go, 0, 1); break
        default: break
      }
      const size = CELL * 0.92 * s * (1 - 0.62 * sink)
      const home = { x: p.x, y: p.y - CELL * 0.98 }
      const at = lerp({ x: home.x + dx * size, y: home.y + dy * size }, p, sink)
      const cos = Math.cos(turn)
      const sin = Math.sin(turn)
      const T = ([x, y]: XY): P => ({ x: at.x + (x * sx * cos - y * sy * sin) * size, y: at.y + (x * sx * sin + y * sy * cos) * size })
      const a = k < 0.8 ? 1 : 0
      if (a > 0) {
        c.paint.glow('air', at, size * 1.15, c1, 0.5 * drawn)
        // A dark backing keeps the sign readable on a pale floor.
        const body = sign.solid ? sign.lines[0].map(T).flatMap((q) => [q.x, q.y]) : null
        if (body && drawn > 0.5 && Math.abs(sx) > 0.05) c.ground.poly(body).fill({ color: mix(c1, 0x0a0a12, 0.62), alpha: 0.62 * ramp(drawn, 0.5, 1) })
        let left = drawn * total
        let tip: P | null = null
        for (const [li, l] of sign.lines.entries()) {
          if (left <= 0) break
          const share = Math.min(1, left / (lengths[li] || 1))
          left -= lengths[li]
          const pts: P[] = [T(l[0])]
          let run = share * lengths[li]
          for (let i = 1; i < l.length && run > 0; i++) {
            const d = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]) || 1e-6
            const u = Math.min(1, run / d)
            pts.push(T([l[i - 1][0] + (l[i][0] - l[i - 1][0]) * u, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * u]))
            run -= d
          }
          tip = pts[pts.length - 1]
          path(c.ground, pts, 5.5 * s, mix(c1, 0x0a0a12, 0.5), 0.75)
          path(c.ground, pts, 3.4 * s, c1, 1)
          path(c.glow, pts, 1.6 * s, white, 0.95)
        }
        if (tip && drawn < 1) {
          sparkle(c.glow, tip, CELL * 0.2 * s, white, 0.95, t * 4)
          c.paint.glow('air', tip, CELL * 0.3, c2, 0.8)
        }
        // The horn's call, the stamp and the punch: a short wave off the sign.
        const beat = sign.act === 'blow' ? go : sign.act === 'punch' ? ramp(go, 0.55, 1) : sign.act === 'stamp' ? ramp(go, 0.92, 1.0) * ramp(k, 0.58, 0.7) : 0
        if (beat > 0 && beat < 1) c.paint.bit('air', 'ring', at, CELL * (0.9 + 1.5 * easeOut(beat)), CELL * (0.9 + 1.5 * easeOut(beat)), 0, c2, 0.65 * (1 - beat))
      }
      // It is in: light wells up out of the creature and runs out over the floor.
      if (lit > 0) {
        c.paint.glow('floor', p, CELL * 1.5, c1, 0.75 * lit)
        c.paint.glow('air', p, TOK * 1.9, c2, 0.5 * lit)
        const rk = ramp(k, 0.76, 1)
        c.paint.bit('floor', 'ring', p, CELL * (0.9 + 1.4 * easeOut(rk)), CELL * (0.9 + 1.4 * easeOut(rk)), 0, c1, 0.8 * (1 - rk))
      }
      if (k > 0.76 && first(`boon${ti}`)) fl.burst(BURST[mat], p, 14, CELL * 1.3, c1, c2)
    }
  }
}
