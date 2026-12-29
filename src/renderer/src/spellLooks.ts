import { Container, Graphics } from 'pixi.js'
import { LOOK_COLORS, parseLook, RAGE_LOOKS, type LookId, type RagePath } from '../../shared/looks'
import type { CreationKind } from '../../shared/spellBook'
import { bandPoint, bindBands, drawChain } from './chainLinks'
import { CELL } from './mapDraw'
import { tongue } from './kineticFx'

/** An arc that starts a new stroke (no line from wherever the pen was). */
function arcOf(g: Graphics, x: number, y: number, r: number, a0: number, a1: number): Graphics {
  return g.moveTo(x + Math.cos(a0) * r, y + Math.sin(a0) * r).arc(x, y, r, a0, a1)
}


/**
 * Spell art drawn by the map itself: the creations a spell leaves on the battlemap (Arcane Hand,
 * Mage Hand, Arcane Eye) and the lasting looks on tokens (Haste, Shield, Mirror Image...).
 * All shapes are drawn here in code (no picture files), in the hand-drawn fantasy style of the map.
 */

const hex = (c: string): number => parseInt(c.replace('#', ''), 16) || 0xffffff
/** An orange-red colour: a look given a fire colour (a fire infusion, a fire kineticist's aura) burns. */
const isFire = (c: number): boolean => ((c >> 16) & 255) > 200 && ((c >> 8) & 255) < 170 && (c & 255) < 90
const FIRE1 = 0xff6a1a
const FIRE2 = 0xffd25a
const BRASS = 0xd8b86a
const BRASS_DARK = 0x6b5320

// ---------------------------------------------------------------- creations

/** Thick round-capped stroke: a finger. */
function finger(g: Graphics, x0: number, y0: number, ang: number, len: number, w: number, color: number, edge: number): void {
  const x1 = x0 + Math.cos(ang) * len
  const y1 = y0 + Math.sin(ang) * len
  g.moveTo(x0, y0).lineTo(x1, y1).stroke({ color, width: w, cap: 'round', alpha: 0.78 })
  g.moveTo(x0, y0).lineTo(x1, y1).stroke({ color: edge, width: w * 0.28, cap: 'round', alpha: 0.75 })
}

/** A great hand of force in one of its poses: open, fist, grasp, palm. r: the token's radius. */
function drawHand(g: Graphics, r: number, pose: string, body: number, edge: number, cuff: boolean): void {
  const up = -Math.PI / 2
  // A soft glow behind it.
  g.circle(0, 0, r * 1.05).fill({ color: body, alpha: 0.12 })
  g.circle(0, 0, r * 0.8).fill({ color: body, alpha: 0.1 })
  const palmW = r * 0.82
  const palmH = r * 0.7
  const px = -palmW / 2
  const py = -r * 0.18
  if (pose === 'fist') {
    // A clenched fist: a block of knuckles over the palm, the thumb across the front.
    g.roundRect(px, py - r * 0.12, palmW, palmH + r * 0.08, r * 0.22).fill({ color: body, alpha: 0.72 }).stroke({ color: edge, width: 2.5, alpha: 0.9 })
    for (let i = 0; i < 4; i++) {
      const kx = px + palmW * (0.14 + i * 0.24)
      g.circle(kx, py - r * 0.1, r * 0.15).fill({ color: body, alpha: 0.85 }).stroke({ color: edge, width: 2, alpha: 0.9 })
      g.moveTo(kx, py - r * 0.02).lineTo(kx, py + r * 0.16).stroke({ color: edge, width: 1.2, alpha: 0.45 })
    }
    finger(g, px + palmW * 0.05, py + palmH * 0.45, -0.15, palmW * 0.62, r * 0.2, body, edge)
  } else if (pose === 'grasp') {
    // Fingers curled round something held.
    g.roundRect(px, py, palmW, palmH, r * 0.22).fill({ color: body, alpha: 0.72 }).stroke({ color: edge, width: 2.5, alpha: 0.9 })
    for (let i = 0; i < 4; i++) {
      const fx = px + palmW * (0.14 + i * 0.24)
      g.moveTo(fx, py + r * 0.02)
        .quadraticCurveTo(fx + (i - 1.5) * r * 0.04, py - r * 0.55, fx + (1.5 - i) * r * 0.12, py - r * 0.42)
        .stroke({ color: body, width: r * 0.17, cap: 'round', alpha: 0.82 })
      g.moveTo(fx, py + r * 0.02)
        .quadraticCurveTo(fx + (i - 1.5) * r * 0.04, py - r * 0.55, fx + (1.5 - i) * r * 0.12, py - r * 0.42)
        .stroke({ color: edge, width: r * 0.05, cap: 'round', alpha: 0.7 })
    }
    g.moveTo(px, py + palmH * 0.4).quadraticCurveTo(px - r * 0.3, py - r * 0.2, px + r * 0.08, py - r * 0.3).stroke({ color: body, width: r * 0.19, cap: 'round', alpha: 0.82 })
  } else {
    // Open (fingers spread) or palm (fingers together, a light in the palm: the Interposing Hand).
    const spread = pose === 'palm' ? 0.06 : 0.2
    g.roundRect(px, py, palmW, palmH, r * 0.22).fill({ color: body, alpha: 0.72 }).stroke({ color: edge, width: 2.5, alpha: 0.9 })
    const lens = [0.55, 0.66, 0.62, 0.48]
    for (let i = 0; i < 4; i++) {
      const fx = px + palmW * (0.13 + i * 0.25)
      finger(g, fx, py + r * 0.06, up + (i - 1.5) * spread, r * lens[i], r * 0.19, body, edge)
    }
    finger(g, px + r * 0.04, py + palmH * 0.55, up - (pose === 'palm' ? 0.9 : 1.25), r * 0.42, r * 0.2, body, edge)
    if (pose === 'palm') {
      g.circle(0, py + palmH * 0.45, r * 0.22).fill({ color: 0xffffff, alpha: 0.35 })
      g.circle(0, py + palmH * 0.45, r * 0.12).fill({ color: edge, alpha: 0.8 })
    }
    // Lines of the palm.
    g.moveTo(px + palmW * 0.15, py + palmH * 0.35).quadraticCurveTo(0, py + palmH * 0.55, px + palmW * 0.85, py + palmH * 0.3).stroke({ color: edge, width: 1.2, alpha: 0.4 })
  }
  if (cuff) {
    // The glove's cuff: a brass band with a rune in the middle (Odette's own mark on her Hand).
    const cy = py + palmH - r * 0.02
    g.roundRect(px - r * 0.04, cy, palmW + r * 0.08, r * 0.24, r * 0.06).fill({ color: BRASS_DARK, alpha: 0.9 }).stroke({ color: BRASS, width: 2 })
    g.moveTo(px + r * 0.02, cy + r * 0.12).lineTo(px + palmW - r * 0.02, cy + r * 0.12).stroke({ color: BRASS, width: 1, alpha: 0.6 })
    const d = r * 0.1
    g.poly([0, cy + r * 0.12 - d, d * 0.8, cy + r * 0.12, 0, cy + r * 0.12 + d, -d * 0.8, cy + r * 0.12]).fill({ color: edge, alpha: 0.95 }).stroke({ color: BRASS, width: 1 })
  }
}

function drawEye(g: Graphics, r: number, body: number, edge: number): void {
  g.circle(0, 0, r * 1.1).fill({ color: body, alpha: 0.12 })
  const w = r * 0.95
  const h = r * 0.55
  g.moveTo(-w, 0).quadraticCurveTo(0, -h * 1.6, w, 0).quadraticCurveTo(0, h * 1.6, -w, 0).fill({ color: 0xf4f8ff, alpha: 0.55 }).stroke({ color: edge, width: 2, alpha: 0.9 })
  g.circle(0, 0, r * 0.38).fill({ color: body, alpha: 0.95 })
  g.circle(0, 0, r * 0.17).fill({ color: 0x0b0d14, alpha: 1 })
  g.circle(-r * 0.1, -r * 0.1, r * 0.07).fill({ color: 0xffffff, alpha: 0.9 })
}

/** The picture of a spell's creation, centred on 0,0. */
export function creationArt(kind: CreationKind, pose: string | undefined, radius: number, color: string): Container {
  const view = new Container()
  view.label = 'creation'
  const g = new Graphics()
  const body = hex(color)
  if (kind === 'arcane-hand') drawHand(g, radius, pose ?? 'open', body, 0xe6e0ff, true)
  else if (kind === 'mage-hand') drawHand(g, radius * 1.15, pose ?? 'open', body, 0xffffff, false)
  else drawEye(g, radius * 1.1, body, 0xe8fbff)
  view.addChild(g)
  return view
}

// ---------------------------------------------------------------- lasting looks

interface LookAt {
  x: number
  y: number
  r: number
  /** Time in ms (for the motion). */
  t: number
  color: number
  /** Where a token stands now, for a look that points to somebody. */
  where?: (token: string) => { x: number; y: number } | undefined
}

/**
 * Draw every lasting look on one token: `under` sits below the tokens (rings, shadows, wind),
 * `over` above them (shields, chains, icons over the head).
 */
export function drawLooks(under: Graphics, over: Graphics, looks: string[], at: LookAt): void {
  for (const ref of looks) {
    const p = parseLook(ref)
    if (!p) continue
    const [a, b] = LOOK_COLORS[p.id as LookId] ?? ['#ffffff', '#ffffff']
    const c1 = p.color ? hex(p.color) : hex(a)
    const c2 = hex(b)
    if (p.id === 'challenged') challengeSign(under, over, at, c1, c2, p.by ? at.where?.(p.by) : undefined)
    else drawLook(p.id as LookId, p.count, under, over, { ...at, color: at.color }, c1, c2)
  }
}

/**
 * Challenged (a Bulwark Eidolon's Challenge): a shield with a watching eye over its head, and at its
 * feet a barbed ring that opens towards the challenger, with chevrons running that way.
 */
function challengeSign(under: Graphics, over: Graphics, { x, y, r, t }: LookAt, c1: number, c2: number, to?: { x: number; y: number }): void {
  const pulse = 0.5 + 0.5 * Math.sin(t / 320)
  const far = to ? Math.hypot(to.x - x, to.y - y) : 0
  const aim = to && far > 1 ? Math.atan2(to.y - y, to.x - x) : undefined
  under.circle(x, y, r * 1.6).fill({ color: c1, alpha: 0.1 + 0.07 * pulse })
  // The ring: closed when nobody is in sight, else open on the side it is pulled to.
  const gap = aim === undefined ? 0 : 0.62
  const from = (aim ?? 0) + gap
  const turn = Math.PI * 2 - gap * 2
  arcOf(under, x, y, r * 1.36, from, from + turn).stroke({ color: 0x2a1440, width: r * 0.2, alpha: 0.55, cap: 'round' })
  arcOf(under, x, y, r * 1.36, from, from + turn).stroke({ color: c1, width: r * 0.11, alpha: 0.75 + 0.25 * pulse, cap: 'round' })
  // Its barbs lean round towards the opening, from both sides.
  for (let i = 0; i < 8; i++) {
    const k = (i + 0.5) / 8
    const a = from + turn * k
    const lean = aim === undefined ? 0.2 : k < 0.5 ? -0.2 : 0.2
    const p = (ang: number, d: number): number[] => [x + Math.cos(ang) * r * d, y + Math.sin(ang) * r * d]
    under.poly([...p(a - 0.11, 1.38), ...p(a + lean, 1.72), ...p(a + 0.11, 1.38)]).fill({ color: c1, alpha: 0.9 })
  }
  if (aim !== undefined) {
    // Chevrons run from it to the challenger, and stop short of them.
    const cos = Math.cos(aim)
    const sin = Math.sin(aim)
    const end = Math.min(r * 3.1, Math.max(r * 1.75, far - r * 0.9))
    for (let i = 0; i < 3; i++) {
      const k = (t / 1300 + i / 3) % 1
      const d = r * 1.25 + (end - r * 1.25) * k
      const w = r * (0.34 - 0.1 * k)
      const show = Math.sin(k * Math.PI)
      const tip = [x + cos * (d + w * 0.7), y + sin * (d + w * 0.7)]
      const wing = (s: number): number[] => [x + cos * d - sin * w * s, y + sin * d + cos * w * s]
      const [a, b] = [wing(1), wing(-1)]
      for (const [color, width, alpha] of [[0x2a1440, r * 0.2, 0.5], [c1, r * 0.13, 1], [c2, r * 0.05, 1]]) {
        under.moveTo(a[0], a[1]).lineTo(tip[0], tip[1]).lineTo(b[0], b[1]).stroke({ color, width, alpha: alpha * show, cap: 'round', join: 'round' })
      }
    }
  }
  // The shield over its head, its eye turned to the challenger.
  const s = Math.max(9, r * 0.42)
  const hy = y - r * 1.4 + Math.sin(t / 420) * r * 0.05
  const shield = (k: number): Graphics =>
    over.moveTo(x - s * 0.8 * k, hy - s * 0.8 * k).quadraticCurveTo(x, hy - s * 1.12 * k, x + s * 0.8 * k, hy - s * 0.8 * k).quadraticCurveTo(x + s * 0.86 * k, hy + s * 0.5 * k, x, hy + s * 1.15 * k).quadraticCurveTo(x - s * 0.86 * k, hy + s * 0.5 * k, x - s * 0.8 * k, hy - s * 0.8 * k)
  shield(1.35).fill({ color: c1, alpha: 0.16 + 0.14 * pulse })
  shield(1).fill({ color: 0x2a1440, alpha: 0.92 }).stroke({ color: c1, width: s * 0.17, alpha: 1 })
  over.moveTo(x - s * 0.52, hy).quadraticCurveTo(x, hy - s * 0.58, x + s * 0.52, hy).quadraticCurveTo(x, hy + s * 0.58, x - s * 0.52, hy).fill({ color: c2, alpha: 0.95 })
  over.circle(x + (aim === undefined ? 0 : Math.cos(aim) * s * 0.18), hy + (aim === undefined ? 0 : Math.sin(aim) * s * 0.08), s * 0.2).fill({ color: 0x2a1440 })
}

/** What each barbarian path's Rage leaves round them while it lasts. */
function rageSign(path: RagePath, under: Graphics, over: Graphics, { x, y, r, t }: LookAt, c1: number, c2: number): void {
  const spot = (a: number, d: number): { x: number; y: number } => ({ x: x + Math.cos(a) * r * d * 1.12, y: y + Math.sin(a) * r * d * 1.12 })
  switch (path) {
    case 'frenzy': {
      // Cuts flashing open round them, and the ground split where they stand.
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7 + 0.2
        const p0 = spot(a, 1.0)
        const p1 = spot(a + 0.14 * (i % 2 ? 1 : -1), 1.3)
        const p2 = spot(a - 0.06, 1.55 + 0.12 * (i % 3))
        under.moveTo(p0.x, p0.y).lineTo(p1.x, p1.y).lineTo(p2.x, p2.y).stroke({ color: 0x180404, width: 4, alpha: 0.85, cap: 'round', join: 'round' })
        under.moveTo(p0.x, p0.y).lineTo(p1.x, p1.y).lineTo(p2.x, p2.y).stroke({ color: c1, width: 1.8, alpha: 0.6 + 0.4 * Math.sin(t / 160 + i), cap: 'round', join: 'round' })
      }
      for (let i = 0; i < 2; i++) {
        const ph = (t / 520 + i / 2) % 1
        const n = Math.floor(t / 520 + i / 2)
        const a = n * 2.3 + i * 3.1
        arcOf(over, x, y, r * (1.25 + 0.2 * i), a, a + 1.5 * Math.min(1, ph * 2.2)).stroke({ color: i ? c2 : c1, width: 5 * (1 - ph) + 0.6, alpha: 0.95 * (1 - ph), cap: 'round' })
      }
      break
    }
  }
}

function drawLook(id: LookId, count: number | undefined, under: Graphics, over: Graphics, o: LookAt, c1: number, c2: number): void {
  const { x, y, r, t } = o
  const pulse = 0.5 + 0.5 * Math.sin(t / 400)
  switch (id) {
    case 'shield': {
      // A faint hexagon of force in front of the creature.
      const pts: number[] = []
      for (let i = 0; i < 6; i++) pts.push(x + Math.cos(Math.PI / 6 + (i * Math.PI) / 3) * r * 1.22, y + Math.sin(Math.PI / 6 + (i * Math.PI) / 3) * r * 1.22)
      over.poly(pts).fill({ color: c1, alpha: 0.08 + 0.05 * pulse }).stroke({ color: c2, width: 2, alpha: 0.55 + 0.25 * pulse })
      break
    }
    case 'absorb':
    case 'protected': {
      // A coloured shell that swirls round (Protection from Energy).
      over.circle(x, y, r * 1.18).stroke({ color: c1, width: 2, alpha: 0.35 + 0.2 * pulse })
      const s = t / (id === 'absorb' ? 260 : 600)
      arcOf(over, x, y, r * 1.18, s, s + 1.1).stroke({ color: c2, width: 3, alpha: 0.7 })
      arcOf(over, x, y, r * 1.18, s + Math.PI, s + Math.PI + 0.6).stroke({ color: c1, width: 3, alpha: 0.6 })
      break
    }
    case 'retreat': {
      // Wind streaks trailing behind.
      for (let i = 0; i < 4; i++) {
        const k = ((t / 500 + i / 4) % 1)
        const yy = y - r * 0.6 + i * r * 0.4
        const x0 = x - r * (0.9 + k * 0.9)
        under.moveTo(x0, yy).lineTo(x0 - r * 0.6, yy).stroke({ color: c1, width: 2, alpha: 0.6 * (1 - k) })
      }
      break
    }
    case 'mirror': {
      // Ghostly duplicates that shift round the creature (one per image left).
      const n = Math.max(1, Math.min(3, count ?? 3))
      for (let i = 0; i < n; i++) {
        const ang = t / 1300 + (i * Math.PI * 2) / n
        const d = r * 0.42
        const gx = x + Math.cos(ang) * d
        const gy = y + Math.sin(ang) * d * 0.6
        under.circle(gx, gy, r * 0.98).fill({ color: o.color, alpha: 0.22 }).stroke({ color: c2, width: 1.5, alpha: 0.45 })
      }
      break
    }
    case 'haste': {
      // Golden speed lines and a quick bright rim.
      over.circle(x, y, r * 1.06).stroke({ color: c1, width: 2.5, alpha: 0.35 + 0.35 * (0.5 + 0.5 * Math.sin(t / 120)) })
      for (let i = 0; i < 5; i++) {
        const k = (t / 260 + i / 5) % 1
        const ang = (i / 5) * Math.PI * 2 + t / 2000
        const r0 = r * (1.1 + k * 0.5)
        under.moveTo(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0).lineTo(x + Math.cos(ang) * (r0 + r * 0.25), y + Math.sin(ang) * (r0 + r * 0.25)).stroke({ color: c2, width: 2, alpha: 0.7 * (1 - k) })
      }
      break
    }
    case 'mage-armor': {
      // Faint plates of force.
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + 0.3
        arcOf(over, x, y, r * 1.1, ang - 0.38, ang + 0.38).stroke({ color: c1, width: 3, alpha: 0.32 + 0.15 * pulse })
      }
      break
    }
    case 'feather': {
      // A few feathers drifting round.
      for (let i = 0; i < 3; i++) {
        const k = (t / 2400 + i / 3) % 1
        const fx = x + Math.sin(t / 500 + i * 2) * r * 0.9
        const fy = y - r + k * r * 2
        const rock = Math.sin(t / 300 + i) * 0.8
        over.moveTo(fx - Math.cos(rock) * 6, fy - Math.sin(rock) * 6).lineTo(fx + Math.cos(rock) * 6, fy + Math.sin(rock) * 6).stroke({ color: c1, width: 3, cap: 'round', alpha: 0.8 * Math.sin(Math.PI * k) })
      }
      break
    }
    case 'detect': {
      // A slow ring of runes at its feet.
      for (let i = 0; i < 8; i++) {
        const ang = t / 1800 + (i / 8) * Math.PI * 2
        const rx = x + Math.cos(ang) * r * 1.2
        const ry = y + Math.sin(ang) * r * 1.2
        under.moveTo(rx - 3, ry + 3).lineTo(rx, ry - 3).lineTo(rx + 3, ry + 3).stroke({ color: c1, width: 1.4, alpha: 0.6 })
      }
      break
    }
    case 'levitate':
    case 'fly': {
      // A shadow beneath (it is off the ground) and, for Fly, beating wings of light.
      const bob = Math.sin(t / 500) * 0.08
      under.ellipse(x, y + r * 0.95, r * (0.7 - bob), r * 0.18).fill({ color: 0x000000, alpha: 0.28 })
      if (id === 'levitate') {
        for (let i = 0; i < 3; i++) {
          const k = (t / 1400 + i / 3) % 1
          under.circle(x + (i - 1) * r * 0.5, y + r * (0.9 - k * 0.9), 2).fill({ color: c1, alpha: 0.7 * (1 - k) })
        }
      } else {
        const flap = Math.sin(t / 180) * 0.45
        for (const side of [-1, 1]) {
          const bx = x + side * r * 0.75
          for (let j = 0; j < 3; j++) {
            const ang = -Math.PI / 2 + side * (0.9 + flap + j * 0.35)
            over.moveTo(bx, y - r * 0.1).lineTo(bx + Math.cos(ang) * r * (0.75 - j * 0.12), y - r * 0.1 + Math.sin(ang) * r * (0.75 - j * 0.12)).stroke({ color: c1, width: 3, cap: 'round', alpha: 0.55 })
          }
        }
      }
      break
    }
    case 'held': {
      // Golden bands holding it still.
      for (let i = 0; i < 3; i++) {
        const yy = y + (i - 1) * r * 0.45
        over.ellipse(x, yy, r * 1.08, r * 0.26).stroke({ color: c1, width: 2.5, alpha: 0.7 })
        const bead = t / 600 + i * 2
        over.circle(x + Math.cos(bead) * r * 1.08, yy + Math.sin(bead) * r * 0.26, 2.5).fill({ color: c2, alpha: 0.95 })
      }
      break
    }
    case 'unseen': {
      // Greater Invisibility (what the party sees): a faint heat-haze shimmer over the creature.
      for (let i = 0; i < 3; i++) {
        const k = (t / 1400 + i / 3) % 1
        over.circle(x, y, r * (0.7 + k * 0.5)).stroke({ color: c1, width: 1.5, alpha: 0.45 * (1 - k) })
      }
      over.circle(x, y, r).fill({ color: c2, alpha: 0.18 + 0.08 * pulse })
      break
    }
    case 'earthbound': {
      // Wrapped in ghostly chains that shimmer, a glint running along each loop.
      const bands = bindBands(x, y, r)
      for (const [i, b] of bands.entries()) {
        drawChain(over, b, 0, Math.PI * 2, { link: Math.max(7, r * 0.45), color: c1, color2: c2, alpha: 0.55 + 0.25 * pulse })
        const glint = bandPoint(b, t / 700 + i * 2.1)
        over.circle(glint.x, glint.y, 2.6).fill({ color: 0xffffff, alpha: 0.85 })
      }
      under.circle(x, y, r * 1.3).fill({ color: c1, alpha: 0.08 + 0.05 * pulse })
      break
    }
    case 'boom': {
      // Thunder crackles round the creature, waiting for it to move.
      for (let i = 0; i < 3; i++) {
        if (Math.sin(t / 70 + i * 5) < 0.6) continue
        const ang = Math.random() * Math.PI * 2
        const x0 = x + Math.cos(ang) * r * 1.05
        const y0 = y + Math.sin(ang) * r * 1.05
        over.moveTo(x0, y0).lineTo(x0 + (Math.random() - 0.5) * 10, y0 + (Math.random() - 0.5) * 10).lineTo(x0 + (Math.random() - 0.5) * 14, y0 + (Math.random() - 0.5) * 14).stroke({ color: c2, width: 1.6, alpha: 0.9 })
      }
      over.circle(x, y, r * 1.05).stroke({ color: c1, width: 1.5, alpha: 0.3 + 0.2 * pulse })
      break
    }
    case 'sliver': {
      // A violet shard of thought over its head.
      const hy = y - r * 1.3 + Math.sin(t / 300) * 2
      over.poly([x, hy - 7, x + 4, hy, x, hy + 7, x - 4, hy]).fill({ color: c1, alpha: 0.9 }).stroke({ color: c2, width: 1 })
      break
    }
    case 'bless': {
      // A soft halo and rising motes of gold.
      over.ellipse(x, y - r * 1.12, r * 0.42, r * 0.12).stroke({ color: c1, width: 2.5, alpha: 0.6 + 0.3 * pulse })
      for (let i = 0; i < 3; i++) {
        const k = (t / 1600 + i / 3) % 1
        under.circle(x + Math.sin(i * 2.4 + t / 700) * r * 0.8, y + r * (0.8 - k * 1.8), 2).fill({ color: c2, alpha: 0.8 * (1 - k) })
      }
      break
    }
    case 'dueled': {
      // A red mark of challenge over its head.
      const hy = y - r * 1.3
      over.moveTo(x - 6, hy - 6).lineTo(x + 6, hy + 6).moveTo(x + 6, hy - 6).lineTo(x - 6, hy + 6).stroke({ color: c1, width: 3, cap: 'round', alpha: 0.7 + 0.3 * pulse })
      under.circle(x, y, r * 1.12).stroke({ color: c1, width: 1.5, alpha: 0.35 })
      break
    }
    case 'aid': {
      // Aid: a warm white ring.
      under.circle(x, y, r * 1.12).stroke({ color: c1, width: 3, alpha: 0.35 + 0.2 * pulse })
      break
    }
    case 'warded': {
      // Protection from Evil and Good: a pale dome with runes.
      over.circle(x, y, r * 1.2).stroke({ color: c1, width: 1.5, alpha: 0.5 })
      for (let i = 0; i < 6; i++) {
        const ang = -t / 2500 + (i / 6) * Math.PI * 2
        over.circle(x + Math.cos(ang) * r * 1.2, y + Math.sin(ang) * r * 1.2, 2).fill({ color: c2, alpha: 0.85 })
      }
      break
    }
    case 'commanded': {
      // Command: a glowing rune over its head.
      const hy = y - r * 1.3
      over.circle(x, hy, 7).stroke({ color: c1, width: 2, alpha: 0.8 })
      over.moveTo(x, hy - 4).lineTo(x, hy + 4).moveTo(x - 3, hy - 1).lineTo(x + 3, hy - 1).stroke({ color: c2, width: 1.6 })
      break
    }
    case 'see-invisible': {
      // See Invisibility: a pale silver eye over the head with a slow shimmer round it.
      const hy = y - r * 1.3
      over.moveTo(x - 8, hy).quadraticCurveTo(x, hy - 7, x + 8, hy).quadraticCurveTo(x, hy + 7, x - 8, hy).stroke({ color: c1, width: 1.6, alpha: 0.6 + 0.3 * pulse })
      over.circle(x, hy, 2.2).fill({ color: c2, alpha: 0.95 })
      const s = t / 1800
      arcOf(under, x, y, r * 1.12, s, s + 0.9).stroke({ color: c1, width: 2, alpha: 0.35 + 0.2 * pulse })
      arcOf(under, x, y, r * 1.12, s + Math.PI, s + Math.PI + 0.9).stroke({ color: c1, width: 2, alpha: 0.35 + 0.2 * pulse })
      break
    }
    case 'scrying': {
      // Scrying (or being scried): a pale eye over the head.
      const hy = y - r * 1.3
      over.moveTo(x - 8, hy).quadraticCurveTo(x, hy - 7, x + 8, hy).quadraticCurveTo(x, hy + 7, x - 8, hy).stroke({ color: c1, width: 1.6, alpha: 0.8 })
      over.circle(x, hy, 2.5).fill({ color: c1, alpha: 0.9 })
      break
    }
    case 'frost-blade': {
      // Rimebrand lit: a cold blue rim, ice crystals circling slowly, snow motes drifting up and a
      // faint mist of cold at the feet.
      under.ellipse(x, y + r * 0.55, r * 1.3, r * 0.5).fill({ color: c1, alpha: 0.16 + 0.06 * pulse })
      under.circle(x, y, r * 1.35).fill({ color: c1, alpha: 0.16 + 0.08 * pulse })
      under.circle(x, y, r * 1.18).fill({ color: c1, alpha: 0.14 + 0.06 * pulse })
      over.circle(x, y, r * 1.08).stroke({ color: c1, width: 3, alpha: 0.6 + 0.3 * pulse })
      over.circle(x, y, r * 1.08).stroke({ color: c2, width: 1, alpha: 0.5 + 0.3 * pulse })
      for (let i = 0; i < 4; i++) {
        const ang = t / 2200 + (i / 4) * Math.PI * 2
        const cx = x + Math.cos(ang) * r * 1.08
        const cy = y + Math.sin(ang) * r * 1.08
        const s = 5 + 1.5 * Math.sin(t / 260 + i * 1.7)
        for (let j = 0; j < 3; j++) {
          const a = (j * Math.PI) / 3 + t / 1500
          over.moveTo(cx - Math.cos(a) * s, cy - Math.sin(a) * s).lineTo(cx + Math.cos(a) * s, cy + Math.sin(a) * s).stroke({ color: c2, width: 1.8, alpha: 0.95 })
        }
      }
      for (let i = 0; i < 7; i++) {
        const k = (t / 2000 + i / 7) % 1
        over.circle(x + Math.sin(i * 2.1 + t / 900) * r * 1.05, y + r * (0.7 - k * 1.9), 2.4).fill({ color: c2, alpha: 0.75 * Math.sin(Math.PI * k) })
      }
      break
    }
    case 'fire-shield': {
      // Fire Shield: a cloak of flames licking up round the body (blue-white for the chill shield) with a warm glow.
      const hot = ((c1 >> 16) & 0xff) > ((c1 & 0xff) + 40)
      const tipC = hot ? c2 : 0xf4fbff
      under.circle(x, y, r * 1.7).fill({ color: c1, alpha: 0.08 + 0.05 * pulse })
      under.circle(x, y, r * 1.35).fill({ color: c1, alpha: 0.12 + 0.06 * pulse })
      for (let i = 0; i < 10; i++) {
        const ang = t / 1400 + (i / 10) * Math.PI * 2
        const flick = 0.65 + 0.35 * Math.sin(t / 65 + i * 2.7) * Math.sin(t / 110 + i)
        const ca = Math.cos(ang)
        const sa = Math.sin(ang)
        const bx = x + ca * r * 0.92
        const by = y + sa * r * 0.92
        const len = r * 0.95 * flick
        const w = r * 0.22
        // Each tongue leans with the swirl.
        const tx = bx + ca * len - sa * len * 0.4
        const ty = by + sa * len + ca * len * 0.4
        over.poly([bx - sa * w, by + ca * w, tx, ty, bx + sa * w, by - ca * w]).fill({ color: c1, alpha: 0.7 })
        over.poly([bx - sa * w * 0.45, by + ca * w * 0.45, bx + (tx - bx) * 0.6, by + (ty - by) * 0.6, bx + sa * w * 0.45, by - ca * w * 0.45]).fill({ color: tipC, alpha: 0.85 })
      }
      over.circle(x, y, r * 1.0).stroke({ color: c1, width: 2.5, alpha: 0.55 + 0.25 * pulse })
      // Embers (or snow) drifting up.
      for (let i = 0; i < 5; i++) {
        const k = (t / 1300 + i / 5) % 1
        over.circle(x + Math.sin(i * 2.3 + t / 600) * r * 1.1, y + r * (0.6 - k * 2), 2).fill({ color: tipC, alpha: 0.8 * Math.sin(Math.PI * k) })
      }
      break
    }
    case 'burning': {
      // On fire: flames climbing the body from the feet up, a hot glow under it, embers and smoke rising.
      under.circle(x, y, r * 1.45).fill({ color: c1, alpha: 0.1 + 0.08 * pulse })
      under.ellipse(x, y + r * 0.6, r * 1.15, r * 0.45).fill({ color: 0x2a1408, alpha: 0.25 })
      for (let i = 0; i < 9; i++) {
        const u = (i + 0.5) / 9
        const bx = x + (u - 0.5) * r * 1.8
        const by = y + r * (0.75 - 0.35 * Math.sin(Math.PI * u))
        const flick = 0.6 + 0.4 * Math.sin(t / 70 + i * 2.9) * Math.sin(t / 130 + i * 1.3)
        const h = r * (0.9 + 0.7 * Math.sin(Math.PI * u)) * flick
        const w = r * 0.2
        const sway = Math.sin(t / 180 + i) * r * 0.15
        over.poly([bx - w, by, bx + sway, by - h, bx + w, by]).fill({ color: c1, alpha: 0.75 })
        over.poly([bx - w * 0.45, by, bx + sway * 0.7, by - h * 0.6, bx + w * 0.45, by]).fill({ color: c2, alpha: 0.85 })
      }
      // Embers flying up, and a grey smoke drifting off the top.
      for (let i = 0; i < 6; i++) {
        const k = (t / 1100 + i / 6) % 1
        over.circle(x + Math.sin(i * 2.7 + t / 500) * r * 0.9, y + r * (0.4 - k * 2.2), 1.8).fill({ color: c2, alpha: 0.9 * Math.sin(Math.PI * k) })
      }
      for (let i = 0; i < 3; i++) {
        const k = (t / 2600 + i / 3) % 1
        over.circle(x + Math.sin(i * 1.9 + t / 1400) * r * 0.5 + k * r * 0.4, y - r * (1.1 + k * 1.2), r * (0.25 + k * 0.35)).fill({ color: 0x6a625c, alpha: 0.28 * Math.sin(Math.PI * k) })
      }
      break
    }
    case 'death-ward': {
      // Death Ward: a pale holy sign hovering over the head and a soft halo round the body.
      const hy = y - r * 1.45 + Math.sin(t / 500) * 1.5
      const al = 0.6 + 0.3 * pulse
      const k = r / 26
      over.circle(x, hy + 1, 9 * k).fill({ color: c1, alpha: 0.18 * al })
      for (const [col, w] of [
        [c1, 3.4],
        [c2, 1.4]
      ] as const) {
        over.ellipse(x, hy - 4 * k, 3.4 * k, 4.4 * k).stroke({ color: col, width: w, alpha: al })
        over.moveTo(x, hy).lineTo(x, hy + 10 * k).moveTo(x - 5 * k, hy + 3 * k).lineTo(x + 5 * k, hy + 3 * k).stroke({ color: col, width: w, alpha: al, cap: 'round' })
      }
      under.circle(x, y, r * 1.2).fill({ color: c1, alpha: 0.08 + 0.04 * pulse })
      under.circle(x, y, r * 1.16).stroke({ color: c1, width: 2.5, alpha: 0.35 + 0.2 * pulse })
      break
    }
    case 'staggered': {
      // Violet stars reel round its head and its outline wavers.
      const hy = y - r * 1.05
      under.ellipse(x, hy, r * 0.75, r * 0.26).stroke({ color: c1, width: 1.5, alpha: 0.35 + 0.2 * pulse })
      for (let i = 0; i < 3; i++) {
        const ang = t / 240 + (i / 3) * Math.PI * 2
        const sx = x + Math.cos(ang) * r * 0.75
        const sy = hy + Math.sin(ang) * r * 0.26
        const s = 5.5 * (0.8 + 0.2 * Math.sin(ang))
        over.poly([sx, sy - s, sx + s * 0.32, sy - s * 0.32, sx + s, sy, sx + s * 0.32, sy + s * 0.32, sx, sy + s, sx - s * 0.32, sy + s * 0.32, sx - s, sy, sx - s * 0.32, sy - s * 0.32]).fill({ color: Math.sin(ang) > 0 ? c2 : c1, alpha: 0.95 }).stroke({ color: c1, width: 1, alpha: 0.8 })
      }
      const wob = Math.sin(t / 120) * r * 0.08
      over.ellipse(x + wob, y, r * 1.08, r * 1.02).stroke({ color: c1, width: 2.5, alpha: 0.45 + 0.25 * pulse })
      over.ellipse(x - wob, y, r * 1.02, r * 1.08).stroke({ color: c2, width: 1.2, alpha: 0.3 + 0.2 * pulse })
      break
    }
    case 'kinetic-aura': {
      // A kineticist's aura: a ring of water at the edge of the 10-foot emanation, drops wheeling round it,
      // and a ribbon of water circling close to the body.
      const R = CELL * 2.5
      under.circle(x, y, R).fill({ color: c1, alpha: 0.05 + 0.02 * pulse })
      under.circle(x, y, R).stroke({ color: c1, width: 3, alpha: 0.22 + 0.1 * pulse })
      for (let i = 0; i < 14; i++) {
        const ang = t / 1800 + (i / 14) * Math.PI * 2
        const rr = R * (0.94 + 0.05 * Math.sin(t / 500 + i * 1.7))
        const dx = x + Math.cos(ang) * rr
        const dy = y + Math.sin(ang) * rr
        over.circle(dx, dy, 2.2 + (i % 3) * 0.6).fill({ color: i % 4 === 0 ? 0xffffff : c2, alpha: 0.75 })
        over.moveTo(dx, dy).lineTo(x + Math.cos(ang - 0.06) * rr, y + Math.sin(ang - 0.06) * rr).stroke({ color: c1, width: 2, alpha: 0.5, cap: 'round' })
      }
      for (let k = 0; k < 2; k++) {
        const a0 = -t / 900 + k * Math.PI
        arcOf(over, x, y, r * 1.28, a0, a0 + 1.9).stroke({ color: c1, width: 4, alpha: 0.55, cap: 'round' })
        arcOf(over, x, y, r * 1.28, a0 + 0.2, a0 + 1.6).stroke({ color: c2, width: 1.4, alpha: 0.75, cap: 'round' })
      }
      if (count === 2 || isFire(c1)) {
        // Fire in the aura (a water and fire kineticist: kinetic-aura:2): flickering flames wheel round the edge the
        // other way, and embers drift up off the body.
        const fireMain = isFire(c1)
        const f1 = fireMain ? 0x2f8fd8 : FIRE1
        const f2 = fireMain ? 0xd8f3ff : FIRE2
        for (let i = 0; i < 9; i++) {
          const ang = -t / 1500 + (i / 9) * Math.PI * 2
          const rr = R * (0.86 + 0.04 * Math.sin(t / 400 + i))
          const fx = x + Math.cos(ang) * rr
          const fy = y + Math.sin(ang) * rr
          if (fireMain) over.circle(fx, fy, 2.6).fill({ color: f2, alpha: 0.8 })
          else tongue(over, fx, fy, r * (0.38 + 0.18 * Math.sin(t / 60 + i * 1.7)), r * 0.09, f1, f2, 0.85, Math.sin(t / 120 + i) * 2)
        }
        if (!fireMain) {
          arcOf(over, x, y, r * 1.45, t / 1100, t / 1100 + 1.2).stroke({ color: FIRE1, width: 3, alpha: 0.5, cap: 'round' })
          for (let i = 0; i < 4; i++) {
            const k = (t / 1300 + i / 4) % 1
            over.circle(x + Math.sin(i * 2.3 + t / 600) * r * 0.8, y + r * (0.3 - k * 1.6), 1.6).fill({ color: FIRE2, alpha: 0.9 * Math.sin(Math.PI * k) })
          }
        }
      }
      break
    }
    case 'sea-balm': {
      // A cool sheen of seawater: a soft teal glow and little bubbles rising off the body.
      under.circle(x, y, r * 1.25).fill({ color: c1, alpha: 0.1 + 0.06 * pulse })
      over.circle(x, y, r * 1.12).stroke({ color: c2, width: 1.4, alpha: 0.35 + 0.2 * pulse })
      for (let i = 0; i < 5; i++) {
        const k = (t / 1900 + i / 5) % 1
        over.circle(x + Math.sin(i * 2.1 + t / 800) * r * 0.75, y + r * (0.7 - k * 1.9), 1.6 + k * 1.6).stroke({ color: c2, width: 1, alpha: 0.85 * Math.sin(Math.PI * k) })
      }
      break
    }
    case 'frightened': {
      // Frightened: a trembling red outline and a cold sweat (drops falling from the brow).
      const jit = Math.sin(t / 45) * r * 0.04
      over.circle(x + jit, y, r * 1.08).stroke({ color: c1, width: 2, alpha: 0.4 + 0.25 * pulse })
      for (let i = 0; i < 2; i++) {
        const k = (t / 900 + i / 2) % 1
        const sx = x + (i ? 1 : -1) * r * 0.55
        over.circle(sx, y - r * 0.6 + k * r * 0.9, 1.8).fill({ color: 0xcfe8ff, alpha: 0.8 * Math.sin(Math.PI * k) })
      }
      if (count) {
        // The value in a small red pip.
        over.circle(x + r * 0.85, y - r * 0.85, 6).fill({ color: c1, alpha: 0.9 })
        for (let i = 0; i < Math.min(4, count); i++) over.circle(x + r * 0.85 - (Math.min(4, count) - 1) * 1.6 + i * 3.2, y - r * 0.85, 1.1).fill({ color: 0xffffff })
      }
      break
    }
    case 'grabbed': {
      // Held fast: two dusty grips across the body that strain now and then.
      const sq = 1 + 0.04 * Math.sin(t / 160)
      for (const s of [1, -1]) {
        arcOf(over, x, y, r * 1.08 * sq, s > 0 ? -0.9 : Math.PI - 0.9, s > 0 ? 0.9 : Math.PI + 0.9).stroke({ color: c1, width: 5, alpha: 0.7, cap: 'round' })
        arcOf(over, x, y, r * 1.08 * sq, s > 0 ? -0.7 : Math.PI - 0.7, s > 0 ? 0.7 : Math.PI + 0.7).stroke({ color: c2, width: 1.5, alpha: 0.7, cap: 'round' })
      }
      break
    }
    case 'prone': {
      // Knocked down: a long flat shadow beside it and a little dust.
      under.ellipse(x + r * 0.3, y + r * 0.45, r * 1.25, r * 0.45).fill({ color: 0x000000, alpha: 0.28 })
      under.ellipse(x + r * 0.3, y + r * 0.45, r * 1.35, r * 0.55).stroke({ color: c2, width: 1.5, alpha: 0.3 })
      break
    }
    case 'raging': {
      // Rage: a hot red glow under the body, flickering red tongues rising off it, and the odd puff of steam. A path's
      // own Rage (count, looks.ts RAGE_LOOKS) burns in its colours with something of the path in it.
      const path = count ? RAGE_LOOKS[count - 1] : undefined
      const pale = path ? hex(path.color2) : c2
      const heat = (i: number): number => (i % 3 ? c1 : pale)
      under.circle(x, y, r * 1.5).fill({ color: c1, alpha: 0.16 + 0.1 * pulse })
      if (path) rageSign(path.id, under, over, o, c1, pale)
      under.circle(x, y, r * 1.12).stroke({ color: c1, width: 3, alpha: 0.35 + 0.25 * pulse })
      const tongues = path?.id === 'frenzy' ? 12 : 8
      for (let i = 0; i < tongues; i++) {
        const ang = (i / tongues) * Math.PI * 2 + 0.4
        const ph = (t / 700 + i * 0.37) % 1
        const bx = x + Math.cos(ang) * r * 0.95
        const by = y + Math.sin(ang) * r * 0.8
        const h = r * (0.55 + 0.25 * Math.sin(i * 2.3)) * (0.5 + ph)
        over.moveTo(bx, by).lineTo(bx + Math.sin(t / 110 + i) * 3, by - h).stroke({ color: heat(i), width: 4.5 * (1 - ph) + 1, alpha: 0.8 * (1 - ph), cap: 'round' })
      }
      for (let i = 0; i < 2; i++) {
        const k = (t / 1500 + i / 2) % 1
        over.circle(x + (i ? 0.45 : -0.4) * r + Math.sin(t / 400 + i) * 3, y - r * (0.6 + k * 0.9), 3 + k * 5).fill({ color: 0xf0e6e0, alpha: 0.22 * Math.sin(Math.PI * k) })
      }
      break
    }
    case 'infused': {
      // Weapon Infusion: the water held in its weapon shape (count: 1 blade, 2 maul, 3 whip, 4 bow, 5 sling, 6 javelin).
      const shape = count ?? 1
      const sway = Math.sin(t / 700) * 0.1
      const bx = x + r * 0.7
      const by = y + r * 0.15
      const line = (x0: number, y0: number, x1: number, y1: number, w: number): void => {
        over.moveTo(x0, y0).lineTo(x1, y1).stroke({ color: c1, width: w, alpha: 0.8, cap: 'round' })
        over.moveTo(x0, y0).lineTo(x1, y1).stroke({ color: c2, width: Math.max(1, w * 0.35), alpha: 0.85 + 0.15 * pulse, cap: 'round' })
      }
      let tx = bx
      let ty = by
      if (shape === 4) {
        // A bow held upright at the side, its string glinting.
        const cx = x + r * 1.05
        arcOf(over, cx - r * 0.55, y, r * 0.95, -0.95 + sway * 0.3, 0.95 + sway * 0.3).stroke({ color: c1, width: 5, alpha: 0.8, cap: 'round' })
        arcOf(over, cx - r * 0.55, y, r * 0.95, -0.9 + sway * 0.3, 0.9 + sway * 0.3).stroke({ color: c2, width: 1.6, alpha: 0.85, cap: 'round' })
        const a0 = -0.95 + sway * 0.3
        const a1 = 0.95 + sway * 0.3
        over.moveTo(cx - r * 0.55 + Math.cos(a0) * r * 0.95, y + Math.sin(a0) * r * 0.95).lineTo(cx - r * 0.55 + Math.cos(a1) * r * 0.95, y + Math.sin(a1) * r * 0.95).stroke({ color: c2, width: 1, alpha: 0.7 })
        tx = cx + r * 0.4
        ty = y
      } else if (shape === 5) {
        // A sling: a cord hanging from the hand, a bead of water swinging on it.
        const an = Math.PI / 2 + Math.sin(t / 260) * 0.7
        tx = bx + Math.cos(an) * r * 0.7
        ty = by + Math.sin(an) * r * 0.7
        over.moveTo(bx, by).lineTo(tx, ty).stroke({ color: c2, width: 1.5, alpha: 0.8 })
        over.circle(tx, ty, 5).fill({ color: c1, alpha: 0.85 }).stroke({ color: c2, width: 1.2, alpha: 0.9 })
      } else if (shape === 3) {
        // A whip coiled at the side, its tail stirring.
        const pts: number[] = []
        for (let i = 0; i <= 14; i++) {
          const f = i / 14
          pts.push(bx + Math.sin(f * 7 + t / 250) * r * 0.25 * f, by + f * r * 1.0)
        }
        over.moveTo(pts[0], pts[1])
        for (let i = 2; i < pts.length; i += 2) over.lineTo(pts[i], pts[i + 1])
        over.stroke({ color: c1, width: 4, alpha: 0.8, cap: 'round', join: 'round' })
        tx = pts[pts.length - 2]
        ty = pts[pts.length - 1]
      } else {
        const ang = -Math.PI / 4 + sway
        const len = shape === 6 ? r * 1.6 : r * 1.1
        tx = bx + Math.cos(ang) * len
        ty = by + Math.sin(ang) * len
        const sx = shape === 6 ? bx - Math.cos(ang) * r * 0.5 : bx
        const sy = shape === 6 ? by - Math.sin(ang) * r * 0.5 : by
        line(sx, sy, tx, ty, shape === 2 ? 3.5 : shape === 6 ? 3 : 6)
        if (shape === 2) {
          // The maul's heavy head.
          const hx = Math.cos(ang + Math.PI / 2) * r * 0.32
          const hy = Math.sin(ang + Math.PI / 2) * r * 0.32
          line(tx - hx, ty - hy, tx + hx, ty + hy, 11)
        } else if (shape === 6) {
          over.poly([tx + Math.cos(ang) * 8, ty + Math.sin(ang) * 8, tx + Math.cos(ang + 2.4) * 6, ty + Math.sin(ang + 2.4) * 6, tx + Math.cos(ang - 2.4) * 6, ty + Math.sin(ang - 2.4) * 6]).fill({ color: c2, alpha: 0.9 })
        } else {
          // The blade's guard.
          const gx = Math.cos(ang + Math.PI / 2) * r * 0.22
          const gy = Math.sin(ang + Math.PI / 2) * r * 0.22
          line(bx - gx, by - gy, bx + gx, by + gy, 3)
        }
      }
      if (isFire(c1)) {
        // A weapon of fire: flames lick up along it.
        for (let i = 0; i < 4; i++) {
          const f = (i + 0.5) / 4
          tongue(over, bx + (tx - bx) * f, by + (ty - by) * f, r * (0.3 + 0.15 * Math.sin(t / 55 + i * 2)), r * 0.08, FIRE1, FIRE2, 0.85, Math.sin(t / 100 + i) * 2)
        }
      }
      over.circle(tx, ty, 2.5 + pulse).fill({ color: 0xffffff, alpha: 0.5 + 0.3 * pulse })
      const k = (t / 800) % 1
      over.circle(tx, ty + k * r * 0.8, 1.6).fill({ color: c2, alpha: 0.8 * (1 - k) })
      under.circle(x, y, r * 1.18).stroke({ color: c1, width: 1.5, alpha: 0.25 + 0.15 * pulse })
      break
    }
    case 'slowed': {
      // Slowed: a faint clock face under it, its hand crawling, and heavy motes sinking off the body.
      under.circle(x, y, r * 1.25).stroke({ color: c1, width: 2, alpha: 0.35 + 0.1 * pulse })
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2
        under.moveTo(x + Math.cos(a) * r * 1.12, y + Math.sin(a) * r * 1.12).lineTo(x + Math.cos(a) * r * 1.25, y + Math.sin(a) * r * 1.25).stroke({ color: c2, width: 1.2, alpha: 0.45 })
      }
      const ha = -Math.PI / 2 + t / 6000
      under.moveTo(x, y).lineTo(x + Math.cos(ha) * r * 1.1, y + Math.sin(ha) * r * 1.1).stroke({ color: c2, width: 2, alpha: 0.5, cap: 'round' })
      for (let i = 0; i < 3; i++) {
        const k = (t / 2600 + i / 3) % 1
        over.circle(x + Math.sin(i * 2.1) * r * 0.7, y - r * 0.4 + k * r * 1.2, 2.2).fill({ color: c1, alpha: 0.6 * Math.sin(Math.PI * k) })
      }
      if (count && count > 1) over.circle(x + r * 0.85, y - r * 0.85, 2).fill({ color: c2, alpha: 0.9 })
      break
    }
    case 'hidden': {
      // Hidden in a bigger creature's shadow: a dark veil over it and wisps of shadow curling round.
      under.circle(x, y, r * 1.35).fill({ color: c1, alpha: 0.3 })
      over.circle(x, y, r * 1.02).fill({ color: 0x0c0a12, alpha: 0.38 + 0.06 * pulse })
      for (let i = 0; i < 3; i++) {
        const a = t / 1400 + (i / 3) * Math.PI * 2
        arcOf(over, x, y, r * (1.08 + 0.06 * i), a, a + 1.1).stroke({ color: c2, width: 1.5, alpha: 0.35, cap: 'round' })
      }
      break
    }
    case 'pinned': {
      // Pinned: an arrow driven through its edge into the ground, the fletching up, and a crack under it.
      const sx = x + r * 0.55
      const sy = y + r * 0.45
      const a = -Math.PI * 0.72 + Math.sin(t / 900) * 0.03
      const ex = sx + Math.cos(a) * r * 1.0
      const ey = sy + Math.sin(a) * r * 1.0
      under.ellipse(sx, sy + 2, r * 0.16, r * 0.08).fill({ color: 0x000000, alpha: 0.3 })
      under.moveTo(sx - r * 0.3, sy + r * 0.1).lineTo(sx, sy).lineTo(sx + r * 0.25, sy + r * 0.18).stroke({ color: 0x2a2018, width: 1.4, alpha: 0.6 })
      over.moveTo(sx, sy).lineTo(ex, ey).stroke({ color: c1, width: 3, alpha: 0.95, cap: 'round' })
      over.moveTo(sx, sy).lineTo(ex, ey).stroke({ color: c2, width: 1, alpha: 0.8, cap: 'round' })
      for (const sg of [1, -1]) over.moveTo(ex, ey).lineTo(ex + Math.cos(a + 0.5 * sg) * r * 0.25, ey + Math.sin(a + 0.5 * sg) * r * 0.25).stroke({ color: 0xe8e0d0, width: 2.4, alpha: 0.9, cap: 'round' })
      arcOf(under, x, y, r * 1.15, 0, Math.PI * 2).stroke({ color: c1, width: 1.5, alpha: 0.3 + 0.15 * pulse })
      break
    }
    case 'off-guard': {
      // Off guard: a broken, tilted ring (its guard has a gap) and a little dizzy swirl at the shoulder.
      const tilt = Math.sin(t / 300) * 0.15
      arcOf(over, x, y, r * 1.12, tilt + 0.5, tilt + Math.PI * 2 - 0.5).stroke({ color: c1, width: 2.5, alpha: 0.55 + 0.2 * pulse, cap: 'round' })
      const sx = x - r * 0.8
      const sy = y - r * 0.8
      arcOf(over, sx, sy, 4, t / 200, t / 200 + 4.2).stroke({ color: c2, width: 1.5, alpha: 0.85 })
      break
    }
    case 'inspired': {
      // Inspired (Courageous Anthem): a gold note bobbing over the head and a soft gold rim.
      under.circle(x, y, r * 1.14).stroke({ color: c1, width: 2, alpha: 0.3 + 0.2 * pulse })
      const nx = x + r * 0.55
      const ny = y - r * 0.95 + Math.sin(t / 300) * 3
      over.ellipse(nx, ny, 3.6, 2.6).fill({ color: c1, alpha: 0.95 })
      over.moveTo(nx + 3.2, ny).lineTo(nx + 3.2, ny - 10).stroke({ color: c1, width: 1.4, alpha: 0.95 })
      over.moveTo(nx + 3.2, ny - 10).quadraticCurveTo(nx + 8, ny - 8, nx + 6, ny - 4).stroke({ color: c1, width: 1.3, alpha: 0.95 })
      const k = (t / 1100) % 1
      over.circle(x - r * 0.5 + Math.sin(t / 400) * 3, y - r * (0.5 + k * 0.8), 1.6).fill({ color: c2, alpha: 0.8 * Math.sin(Math.PI * k) })
      break
    }
    case 'laughing': {
      // Laughing: the outline shakes, little "ha" squiggles drift up now and then.
      const jit = Math.sin(t / 40) * r * 0.05
      over.circle(x + jit, y, r * 1.08).stroke({ color: c1, width: 2, alpha: 0.45 + 0.2 * pulse })
      for (let i = 0; i < 2; i++) {
        const k = (t / 1200 + i / 2) % 1
        const hx = x + (i ? 0.5 : -0.5) * r
        const hy = y - r * (0.7 + k * 0.9)
        const a = Math.sin(Math.PI * k)
        over.moveTo(hx - 6, hy)
        for (let j = 1; j <= 8; j++) over.lineTo(hx - 6 + j * 1.5, hy - Math.abs(Math.sin((j / 8) * Math.PI * 2)) * 4)
        over.stroke({ color: i ? c2 : c1, width: 1.5, alpha: 0.9 * a, cap: 'round' })
      }
      break
    }
    case 'soothed': {
      // Soothed: a slow calm blue ring, breathing.
      const br = 1 + 0.05 * Math.sin(t / 700)
      under.circle(x, y, r * 1.2 * br).fill({ color: c1, alpha: 0.1 })
      arcOf(over, x, y, r * 1.1 * br, t / 2000, t / 2000 + Math.PI * 1.6).stroke({ color: c2, width: 1.6, alpha: 0.6, cap: 'round' })
      break
    }
    case 'distracted': {
      // Distracted (Bon Mot, Goblin Song): a little swirl over the head.
      const sx = x + r * 0.3
      const sy = y - r * 1.0
      over.moveTo(sx, sy)
      for (let j = 1; j <= 16; j++) {
        const f = j / 16
        const an = f * Math.PI * 3 + t / 250
        over.lineTo(sx + Math.cos(an) * 6 * f, sy + Math.sin(an) * 3.5 * f)
      }
      over.stroke({ color: c1, width: 1.5, alpha: 0.85 })
      break
    }
    case 'stance': {
      // A stance (Mobile Shot Stance): small arrowheads slowly wheeling round low on the base.
      for (let i = 0; i < 4; i++) {
        const an = (i / 4) * Math.PI * 2 + t / 1600
        const px = x + Math.cos(an) * r * 1.15
        const py = y + Math.sin(an) * r * 1.15
        const d = an + Math.PI / 2
        const w = 4.5
        over.poly([px + Math.cos(d) * w, py + Math.sin(d) * w, px + Math.cos(d + 2.5) * w, py + Math.sin(d + 2.5) * w, px, py, px + Math.cos(d - 2.5) * w, py + Math.sin(d - 2.5) * w]).fill({ color: i % 2 ? c1 : c2, alpha: 0.8 })
      }
      break
    }
    case 'charmed': {
      // Charmed: two small hearts wheel slowly over its head, eyes softly lit.
      for (let i = 0; i < 2; i++) {
        const an = t / 900 + i * Math.PI
        const hx = x + Math.cos(an) * r * 0.5
        const hy = y - r * 1.15 + Math.sin(an) * r * 0.12
        const sz = 4.5
        over.moveTo(hx, hy + sz * 0.55).bezierCurveTo(hx - sz * 1.1, hy - sz * 0.1, hx - sz * 0.45, hy - sz * 0.95, hx, hy - sz * 0.35).bezierCurveTo(hx + sz * 0.45, hy - sz * 0.95, hx + sz * 1.1, hy - sz * 0.1, hx, hy + sz * 0.55).fill({ color: i ? c2 : c1, alpha: 0.85 })
      }
      under.circle(x, y, r * 1.15).fill({ color: c1, alpha: 0.08 + 0.05 * pulse })
      break
    }
    case 'cursed': {
      // Cursed: a slow-turning dark sigil under the base.
      const pts: number[] = []
      for (let i = 0; i < 16; i++) {
        const an = t / 3000 + (i / 16) * Math.PI * 2
        const rr = i % 2 ? r * 0.7 : r * 1.3
        pts.push(x + Math.cos(an) * rr, y + Math.sin(an) * rr)
      }
      under.poly(pts).fill({ color: 0x0a0610, alpha: 0.45 }).stroke({ color: c1, width: 1.2, alpha: 0.5 + 0.3 * pulse })
      break
    }
    case 'restrained':
    case 'ensnared': {
      // Restrained: coils (vines, webbing, bonds) round the creature.
      for (let i = 0; i < 3; i++) {
        const yy = y + (i - 1) * r * 0.42
        over.ellipse(x, yy, r * 1.06, r * 0.3).stroke({ color: c1, width: 4, alpha: 0.85 })
        over.ellipse(x, yy, r * 1.06, r * 0.3).stroke({ color: c2, width: 1, alpha: 0.5 })
      }
      break
    }
    case 'sleeping': {
      // Asleep: a z drifts up now and then.
      for (let i = 0; i < 2; i++) {
        const k = (t / 1600 + i / 2) % 1
        const zx = x + r * (0.4 + k * 0.4)
        const zy = y - r * (0.6 + k * 0.9)
        const sz = 3 + k * 3
        const a = Math.sin(Math.PI * k)
        over.moveTo(zx - sz, zy - sz).lineTo(zx + sz, zy - sz).lineTo(zx - sz, zy + sz).lineTo(zx + sz, zy + sz).stroke({ color: c2, width: 1.6, alpha: 0.9 * a, cap: 'round', join: 'round' })
      }
      under.circle(x, y, r * 1.1).fill({ color: c1, alpha: 0.1 })
      break
    }
    case 'blinded': {
      // Blinded: a dark band across the eyes.
      over.roundRect(x - r * 0.75, y - r * 0.32, r * 1.5, r * 0.3, r * 0.12).fill({ color: c1, alpha: 0.75 }).stroke({ color: c2, width: 1, alpha: 0.6 })
      break
    }
    case 'poisoned': {
      // Poisoned: green bubbles rising and a sickly tint.
      under.circle(x, y, r * 1.12).fill({ color: c1, alpha: 0.12 + 0.06 * pulse })
      for (let i = 0; i < 3; i++) {
        const k = (t / 1300 + i / 3) % 1
        over.circle(x + Math.sin(i * 2.2 + t / 500) * r * 0.6, y + r * (0.5 - k * 1.5), 2 + k * 2).stroke({ color: c2, width: 1.2, alpha: 0.8 * (1 - k) })
      }
      break
    }
    case 'empowered': {
      // A weapon (or blows) blazing with magic: a glint runs round the base, the colour pulses.
      under.circle(x, y, r * 1.18).fill({ color: c1, alpha: 0.1 + 0.08 * pulse })
      const an = t / 500
      over.circle(x + Math.cos(an) * r * 1.1, y + Math.sin(an) * r * 1.1, 3).fill({ color: c2, alpha: 0.95 })
      arcOf(over, x, y, r * 1.1, an - 0.9, an).stroke({ color: c1, width: 2, alpha: 0.7, cap: 'round' })
      break
    }
    case 'shrouded': {
      // Spirits or motes wheeling round it.
      for (let i = 0; i < 4; i++) {
        const an = t / 700 + (i / 4) * Math.PI * 2
        const px = x + Math.cos(an) * r * 1.3
        const py = y + Math.sin(an) * r * 1.3
        under.circle(px, py, 5).fill({ color: c1, alpha: 0.25 })
        over.circle(px, py, 2.4).fill({ color: c2, alpha: 0.9 })
      }
      break
    }
    case 'stoneskin':
    case 'barkskin': {
      // Plates of stone or bark round the edge.
      for (let i = 0; i < 8; i++) {
        const an = (i / 8) * Math.PI * 2 + 0.3
        const px = x + Math.cos(an) * r * 0.98
        const py = y + Math.sin(an) * r * 0.98
        const sz = r * 0.22
        over.poly([px + Math.cos(an + 1.6) * sz, py + Math.sin(an + 1.6) * sz, px + Math.cos(an) * sz, py + Math.sin(an) * sz, px + Math.cos(an - 1.6) * sz, py + Math.sin(an - 1.6) * sz, px - Math.cos(an) * sz * 0.6, py - Math.sin(an) * sz * 0.6]).fill({ color: c1, alpha: 0.85 }).stroke({ color: c2, width: 0.8, alpha: 0.6 })
      }
      break
    }
    case 'reduced': {
      // Enlarged: a wide outer ring with outward chevrons; reduced: a tight inner ring with inward ones.
      const big = false
      const rr = r * (big ? 1.35 : 0.85)
      under.circle(x, y, rr).stroke({ color: c1, width: 2, alpha: 0.5 + 0.2 * pulse })
      for (let i = 0; i < 4; i++) {
        const an = (i / 4) * Math.PI * 2 + Math.PI / 4
        const px = x + Math.cos(an) * rr
        const py = y + Math.sin(an) * rr
        const d = big ? 1 : -1
        over.moveTo(px - Math.cos(an + 0.6) * 5 * d, py - Math.sin(an + 0.6) * 5 * d).lineTo(px, py).lineTo(px - Math.cos(an - 0.6) * 5 * d, py - Math.sin(an - 0.6) * 5 * d).stroke({ color: c2, width: 1.6, alpha: 0.85 })
      }
      break
    }
    case 'blurred': {
      // Blur: ghostly offset outlines that waver.
      for (let i = 0; i < 2; i++) {
        const ox = Math.sin(t / 180 + i * 2) * r * 0.18
        const oy = Math.cos(t / 220 + i * 3) * r * 0.12
        over.circle(x + ox, y + oy, r).stroke({ color: c1, width: 1.5, alpha: 0.4 })
      }
      break
    }
    case 'marked': {
      // Hunter's Mark, Hex: a crosshair over the creature.
      const rr = r * 1.15
      const rot = t / 2500
      arcOf(over, x, y, rr, rot, rot + 1.1).stroke({ color: c1, width: 2, alpha: 0.75 })
      arcOf(over, x, y, rr, rot + Math.PI, rot + Math.PI + 1.1).stroke({ color: c1, width: 2, alpha: 0.75 })
      for (let i = 0; i < 4; i++) {
        const an = rot + (i / 4) * Math.PI * 2 + 0.55
        over.moveTo(x + Math.cos(an) * rr * 0.75, y + Math.sin(an) * rr * 0.75).lineTo(x + Math.cos(an) * rr * 1.2, y + Math.sin(an) * rr * 1.2).stroke({ color: c2, width: 1.6, alpha: 0.85 })
      }
      break
    }
    case 'gaseous': {
      // Gaseous Form: drifting mist over it.
      for (let i = 0; i < 4; i++) {
        const k = (t / 2200 + i / 4) % 1
        under.circle(x + Math.sin(i * 1.7 + t / 900) * r * 0.5, y - k * r * 0.6, r * (0.5 + k * 0.4)).fill({ color: c1, alpha: 0.25 * (1 - k) })
      }
      over.circle(x, y, r).fill({ color: c2, alpha: 0.15 })
      break
    }
    case 'enlarged': {
      // Grown to a giant's size (the picture itself swells on the map): a heavy rune ring on the ground under it.
      under.circle(x, y, r * 1.08).stroke({ color: c1, width: 3, alpha: 0.35 + 0.15 * pulse })
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + t / 5000
        const px = x + Math.cos(a) * r * 1.08
        const py = y + Math.sin(a) * r * 1.08
        under.moveTo(px, py - 4).lineTo(px, py + 4).stroke({ color: c2, width: 1.6, alpha: 0.6 })
        under.moveTo(px, py - 1).lineTo(px + 3, py - 4).stroke({ color: c2, width: 1.4, alpha: 0.6 })
      }
      break
    }
    case 'wildshape': {
      // In beast form (the token wears the beast's sprite): leaves drifting round a green ring on the ground.
      under.circle(x, y, r * 1.06).stroke({ color: c1, width: 2.5, alpha: 0.3 + 0.15 * pulse })
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + t / 3200
        const px = x + Math.cos(a) * r * 1.06
        const py = y + Math.sin(a) * r * 1.06
        under.ellipse(px, py, 4, 2).fill({ color: i % 2 ? c1 : c2, alpha: 0.6 })
      }
      break
    }
    case 'stunned': {
      // Stunned: stars wheeling round its head and a dazed wobble ring.
      for (let i = 0; i < 3; i++) {
        const an = t / 350 + (i * Math.PI * 2) / 3
        const px = x + Math.cos(an) * r * 0.55
        const py = y - r * 0.75 + Math.sin(an) * r * 0.18
        const pts: number[] = []
        for (let j = 0; j < 8; j++) {
          const a = an + (j / 8) * Math.PI * 2
          const rr = j % 2 ? 2 : 5
          pts.push(px + Math.cos(a) * rr, py + Math.sin(a) * rr)
        }
        over.poly(pts).fill({ color: i % 2 ? c2 : c1, alpha: 0.95 })
      }
      const wob = Math.sin(t / 160) * r * 0.05
      over.ellipse(x + wob, y, r * 1.1, r * 1.02).stroke({ color: c1, width: 1.6, alpha: 0.45 })
      break
    }
    case 'unconscious': {
      // Knocked out: a dim veil and slow drifting "z" marks.
      over.circle(x, y, r * 1.0).fill({ color: c1, alpha: 0.3 })
      for (let i = 0; i < 2; i++) {
        const k = (t / 2200 + i / 2) % 1
        const zx = x + r * (0.35 + k * 0.4)
        const zy = y - r * (0.6 + k * 0.7)
        const z = 3 + 3 * k
        over.moveTo(zx - z, zy - z).lineTo(zx + z, zy - z).lineTo(zx - z, zy + z).lineTo(zx + z, zy + z).stroke({ color: c2, width: 1.5, alpha: Math.sin(Math.PI * k) })
      }
      break
    }
    case 'wings': {
      // Spectral wings, folded half open, slowly beating.
      const beat = 0.75 + 0.12 * Math.sin(t / 380)
      for (const side of [1, -1]) {
        for (let i = 0; i < 6; i++) {
          const f = i / 5
          const a = -Math.PI / 2 + side * (0.3 + f * 1.35 * beat)
          const len = r * (1.05 + 0.5 * Math.sin(f * Math.PI * 0.9 + 0.2))
          const tx = x + Math.cos(a) * len
          const ty = y + Math.sin(a) * len
          const mx = (x + tx) / 2
          const my = (y + ty) / 2
          const w = r * 0.1
          under.poly([x, y, mx - Math.sin(a) * w, my + Math.cos(a) * w, tx, ty, mx + Math.sin(a) * w, my - Math.cos(a) * w]).fill({ color: i % 2 ? c1 : c2, alpha: 0.4 })
        }
      }
      break
    }
    case 'aura': {
      // A class feature's lasting power: a coloured glow and what swirls in it (count picks the motif).
      const m = count ?? 5
      under.circle(x, y, r * 1.35).fill({ color: c1, alpha: 0.1 + 0.06 * pulse })
      under.circle(x, y, r * 1.12).stroke({ color: c1, width: 2, alpha: 0.3 + 0.2 * pulse })
      for (let i = 0; i < 7; i++) {
        const ph = (t / 900 + i / 7) % 1
        const an = (i / 7) * Math.PI * 2 + t / 2400
        const px = x + Math.cos(an) * r * (0.95 + 0.15 * Math.sin(i))
        const py = y + Math.sin(an) * r * 0.9
        const a = Math.sin(Math.PI * ph)
        switch (m) {
          case 1: case 14: {
            // flames / heat: tongues rising
            const h = r * 0.45 * (0.5 + ph)
            over.moveTo(px, py).lineTo(px + Math.sin(t / 120 + i) * 2, py - h).stroke({ color: i % 2 ? c1 : c2, width: 3.5 * (1 - ph) + 1, alpha: (m === 14 ? 0.35 : 0.75) * (1 - ph), cap: 'round' })
            break
          }
          case 2: {
            // lightning: little forked sparks
            if (Math.sin(t / 70 + i * 3) > 0.6) over.moveTo(px, py).lineTo(px + 4, py - 5).lineTo(px - 1, py - 8).lineTo(px + 3, py - 13).stroke({ color: c2, width: 1.6, alpha: 0.95 })
            break
          }
          case 3: {
            // frost: small six-point flakes drifting down
            const fy = py - r * 0.3 + ph * r * 0.6
            for (let j = 0; j < 3; j++) {
              const fa = (j * Math.PI) / 3 + t / 900
              over.moveTo(px - Math.cos(fa) * 3.5, fy - Math.sin(fa) * 3.5).lineTo(px + Math.cos(fa) * 3.5, fy + Math.sin(fa) * 3.5).stroke({ color: c2, width: 1.2, alpha: 0.8 * a })
            }
            break
          }
          case 4: case 12: {
            // leaves / spores: drifting round
            over.ellipse(px, py - ph * r * 0.4, m === 12 ? 2 : 3.6, m === 12 ? 2 : 1.8).fill({ color: i % 2 ? c1 : c2, alpha: 0.8 * a })
            break
          }
          case 6: {
            // shadow: dark wisps curling
            under.circle(px, py - ph * r * 0.3, r * 0.18 * (0.6 + ph)).fill({ color: 0x0c0a12, alpha: 0.35 * a })
            break
          }
          case 7: {
            // runes: little angular marks circling
            over.moveTo(px, py - 4).lineTo(px, py + 4).lineTo(px + 3, py + 1).stroke({ color: c2, width: 1.5, alpha: 0.85 })
            break
          }
          case 8: {
            // wind: short curving streaks
            arcOf(over, x, y, r * (1.1 + 0.1 * (i % 3)), an, an + 0.5).stroke({ color: c2, width: 1.5, alpha: 0.6 })
            break
          }
          case 9: {
            // stone: chips orbiting low
            over.rect(px - 2.5, py - 2.5, 5, 5).fill({ color: i % 2 ? c1 : c2, alpha: 0.85 })
            break
          }
          case 10: {
            // psychic: violet glimmers that blink
            if (a > 0.6) over.circle(px, py, 2.2).fill({ color: c2, alpha: a })
            break
          }
          case 11: {
            // blade: a glint running along a weapon held at the side
            if (i === 0) {
              const bx = x + r * 0.75
              const g = (t / 900) % 1
              over.moveTo(bx, y + r * 0.3).lineTo(bx + r * 0.25, y - r * 0.6).stroke({ color: c1, width: 2.5, alpha: 0.7 })
              over.circle(bx + r * 0.25 * g, y + r * 0.3 - r * 0.9 * g, 3).fill({ color: c2, alpha: 0.95 })
            }
            break
          }
          case 13: {
            // stars: small twinkling points
            if (a > 0.3) over.circle(px, py, 1.2 + 1.5 * a).fill({ color: c2, alpha: a })
            break
          }
          case 15: {
            // water: droplets circling
            over.ellipse(px, py, 2.4, 3.2).fill({ color: c1, alpha: 0.7 })
            break
          }
          case 16: {
            // cogs: tiny turning gears
            arcOf(over, px, py, 3.5, t / 200, t / 200 + 4.5).stroke({ color: c2, width: 1.6, alpha: 0.85 })
            break
          }
          default: {
            // holy motes rising
            over.circle(px, py - ph * r * 0.6, 1.8).fill({ color: c2, alpha: 0.9 * a })
          }
        }
      }
      break
    }
    case 'haunted': {
      // Ghostly warriors wheel round it.
      for (let i = 0; i < 3; i++) {
        const an = t / 900 + (i * Math.PI * 2) / 3
        const px = x + Math.cos(an) * r * 1.2
        const py = y + Math.sin(an) * r * 1.0
        over.ellipse(px, py + 3, r * 0.2, r * 0.12).fill({ color: c1, alpha: 0.28 })
        over.circle(px, py - 3, r * 0.1).fill({ color: c2, alpha: 0.4 })
        over.moveTo(px + r * 0.14, py + 4).lineTo(px + r * 0.14, py - r * 0.35).stroke({ color: c2, width: 1.5, alpha: 0.45 })
      }
      break
    }
    case 'astral': {
      // The astral self's spectral arms reaching from the shoulders, gently flexing.
      for (const side of [1, -1]) {
        const flex = Math.sin(t / 500 + (side > 0 ? 0 : 1.5)) * 0.15
        const a0 = -Math.PI / 2 + side * (0.9 + flex)
        const ex = x + Math.cos(a0) * r * 1.35
        const ey = y + Math.sin(a0) * r * 1.35
        under.moveTo(x + side * r * 0.4, y - r * 0.1).quadraticCurveTo(x + side * r * 1.2, y - r * 0.3, ex, ey).stroke({ color: c1, width: r * 0.22, alpha: 0.3, cap: 'round' })
        under.moveTo(x + side * r * 0.4, y - r * 0.1).quadraticCurveTo(x + side * r * 1.2, y - r * 0.3, ex, ey).stroke({ color: c2, width: 1.5, alpha: 0.6, cap: 'round' })
        over.circle(ex, ey, r * 0.16).fill({ color: c1, alpha: 0.4 }).stroke({ color: c2, width: 1.5, alpha: 0.7 })
      }
      break
    }
    case 'glow':
    default:
      under.circle(x, y, r * 1.2).fill({ color: c1, alpha: 0.12 + 0.08 * pulse })
  }
}
