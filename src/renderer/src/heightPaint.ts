import { bridgeOf } from '../../shared/bridges'
import { fillColor, fillName, sideOfFill } from '../../shared/mapStuff'
import { tone } from './groundKit'
import type { AreaShape } from './groundPaint'

/**
 * Height on a painted map: raised ground (`elevation`) throws a shadow and shows the side that faces the viewer, and
 * a ship lies in her water with sides, bulwarks and laid decks. The light comes from the top left, as for walls and
 * furniture, and things are seen a little from below the map's lower edge, so sides that face down show.
 *
 * Works on the finished ground picture. Gaps to a floor below stay open; the floor above only shades them.
 */

interface Pt {
  x: number
  y: number
}
type Ctx = CanvasRenderingContext2D

export interface RaisedArea {
  sh: AreaShape
  /** Its outline, in squares. */
  pts: Pt[]
}

export interface HeightInput {
  grid: { cols: number; rows: number }
  background: string | null
  areas: RaisedArea[]
  /** Pixels per square. */
  R: number
  /** This floor lies over another, seen where nothing is painted. */
  holes?: boolean
}

/** Where shadows fall, per square of length. */
const FALL = { x: 0.62, y: 0.78 }
const SIDE: Record<string, [string, string]> = {
  planks: ['#6b4526', '#24150a'],
  wood: ['#6b4526', '#24150a'],
  timber: ['#5a3d24', '#20140a'],
  snow: ['#8f9aa8', '#3a414c'],
  ice: ['#7ea3b6', '#2c4654'],
  sand: ['#94784a', '#47361d'],
  grass: ['#5f4a30', '#251b10'],
  moss: ['#4f4a34', '#1f1c12'],
  dirt: ['#5a4430', '#22180f'],
  earth: ['#5a4430', '#22180f']
}
const isWooden = (fill: string | undefined): boolean => fill === 'timber' || sideOfFill(fill) === 'boards'
const sideOf = (fill: string | undefined): [string, string] => {
  const c = fill && !fill.startsWith('#') ? fillColor(fill) : undefined
  const hex = (k: number): string => `#${(tone(c!, k).match(/\d+/g) ?? []).map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`
  return c ? [hex(0.82), hex(0.28)] : (SIDE[fillName(fill)] ?? ['#6c6862', '#26241f'])
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))
const inside = (p: Pt, pts: Pt[]): boolean => {
  let hit = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]
    const b = pts[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit
  }
  return hit
}
const middle = (pts: Pt[]): Pt => ({ x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length })

function rolls(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const isWater = (sh: AreaShape): boolean => sh.kind === 'water' || fillName(sh.fill) === 'water' || !!sh.terrain?.endsWith('water') || sh.terrain === 'rapids'

/** Which way a ship points: along her length, towards the narrower end. */
interface Lie {
  stern: Pt
  bow: Pt
  /** Along the ship, stern to bow. */
  dir: Pt
  long: number
  beam: number
}

function lieOf(pts: Pt[]): Lie | null {
  const xs = pts.map((p) => p.x)
  const ys = pts.map((p) => p.y)
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const wide = x1 - x0 >= y1 - y0
  const long = wide ? x1 - x0 : y1 - y0
  const beam = wide ? y1 - y0 : x1 - x0
  if (long < 5 || long < beam * 1.4) return null
  // How wide she is a little way in from each end.
  const width = (t: number): number => {
    let n = 0
    for (let k = 0; k < 40; k++) {
      const a = (k + 0.5) / 40
      if (inside(wide ? { x: x0 + long * t, y: y0 + beam * a } : { x: x0 + beam * a, y: y0 + long * t }, pts)) n++
    }
    return n
  }
  const first = width(0.05)
  const last = width(0.95)
  const flip = first < last
  const c = wide ? (y0 + y1) / 2 : (x0 + x1) / 2
  const lo: Pt = wide ? { x: x0, y: c } : { x: c, y: y0 }
  const hi: Pt = wide ? { x: x1, y: c } : { x: c, y: y1 }
  const [stern, bow] = flip ? [hi, lo] : [lo, hi]
  return { stern, bow, dir: { x: (bow.x - stern.x) / long, y: (bow.y - stern.y) / long }, long, beam }
}

/** Is this a hull: a wooden deck with a curved outline lying on water? */
function onWater(a: RaisedArea, input: HeightInput): boolean {
  return a.sh.type === 'polygon' && !bridgeOf(a.sh) && isWooden(a.sh.fill) && (a.sh.kind ?? 'floor') === 'floor' && overWater(a, input)
}

/** What lies under the middle of an area is water. */
function overWater(a: RaisedArea, input: HeightInput): boolean {
  const m = middle(a.pts)
  const at = input.areas.indexOf(a)
  for (let i = at - 1; i >= 0; i--) {
    const b = input.areas[i]
    if (b.sh.kind === 'prop' || !inside(m, b.pts)) continue
    return isWater(b.sh)
  }
  return input.background === 'water'
}

export function paintHeights(out: HTMLCanvasElement, input: HeightInput): void {
  raise(out, input)
  if (input.holes) hang(out, input.R)
}

/** A floor hangs over the one below: its edge has a thickness, and it shades what lies under it. Both stay see-through. */
function hang(out: HTMLCanvasElement, R: number): void {
  const q = Math.max(1, Math.floor(R / 16))
  // The painted floor as one dark shape, small and soft.
  const cast = (colour: string, blur: number): HTMLCanvasElement => {
    const c = document.createElement('canvas')
    c.width = Math.ceil(out.width / q)
    c.height = Math.ceil(out.height / q)
    const s = c.getContext('2d')!
    if (blur) s.filter = `blur(${blur}px)`
    s.drawImage(out, 0, 0, c.width, c.height)
    s.filter = 'none'
    s.globalCompositeOperation = 'source-in'
    s.fillStyle = colour
    s.fillRect(0, 0, c.width, c.height)
    return c
  }
  const edge = cast('#1d120a', 0)
  const dark = cast('#050302', (R * 0.16) / q)
  const ctx = out.getContext('2d')!
  ctx.save()
  ctx.globalCompositeOperation = 'destination-over'
  ctx.imageSmoothingQuality = 'high'
  const n = Math.max(1, Math.round(R * 0.05))
  for (let i = 1; i <= n; i++) ctx.drawImage(edge, 0, ((R * 0.24) * i) / n, out.width, out.height)
  ctx.globalAlpha = 0.42
  ctx.drawImage(dark, R * 0.42, R * 0.7, out.width, out.height)
  ctx.globalAlpha = 0.3
  ctx.drawImage(dark, R * 0.12, R * 0.2, out.width, out.height)
  ctx.restore()
}

function raise(out: HTMLCanvasElement, input: HeightInput): void {
  const { R } = input
  const ctx = out.getContext('2d')!
  const hulls = input.areas.filter((a) => onWater(a, input)).map((a) => ({ a, lie: lieOf(a.pts) })).filter((h): h is { a: RaisedArea; lie: Lie } => !!h.lie)
  const raised = input.areas.filter((a) => !bridgeOf(a.sh) && (a.sh.elevation ?? 0) > 0 && (a.sh.kind ?? 'floor') === 'floor' && (a.sh.opacity ?? 1) === 1)
  if (!hulls.length && !raised.length && !input.areas.some((a) => isWater(a.sh))) return
  const up = (a: RaisedArea): number => a.sh.elevation ?? 0

  const path = (c: Ctx, pts: Pt[], dx = 0, dy = 0): void => {
    pts.forEach((p, i) => (i ? c.lineTo((p.x + dx) * R, (p.y + dy) * R) : c.moveTo((p.x + dx) * R, (p.y + dy) * R)))
    c.closePath()
  }
  const only = (pts: Pt[]): void => {
    ctx.beginPath()
    path(ctx, pts)
    ctx.clip()
  }
  /** Paint anywhere but on these. */
  const except = (list: RaisedArea[]): void => {
    for (const a of list) {
      ctx.beginPath()
      ctx.rect(0, 0, out.width, out.height)
      path(ctx, a.pts)
      ctx.clip('evenodd')
    }
  }
  /** The shape drawn out along a direction, filled in one colour. */
  const smear = (pts: Pt[], dx: number, dy: number, colour: (t: number) => string): void => {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) * R * 0.5))
    for (let i = n; i >= 1; i--) {
      ctx.beginPath()
      path(ctx, pts, (dx * i) / n, (dy * i) / n)
      ctx.fillStyle = colour(i / n)
      ctx.fill()
    }
  }
  /**
   * Something soft, painted small on a canvas of its own and blurred once as it goes down: a blur per stroke on a large
   * map takes minutes. `draw` works in the big picture's pixels.
   */
  const soft = (pts: Pt[], reach: number, blur: number, alpha: number, draw: (c: Ctx) => void): void => {
    const q = Math.max(1, Math.floor(R / 16))
    const x0 = Math.max(0, Math.floor((Math.min(...pts.map((p) => p.x)) - reach) * R))
    const y0 = Math.max(0, Math.floor((Math.min(...pts.map((p) => p.y)) - reach) * R))
    const x1 = Math.min(out.width, Math.ceil((Math.max(...pts.map((p) => p.x)) + reach) * R))
    const y1 = Math.min(out.height, Math.ceil((Math.max(...pts.map((p) => p.y)) + reach) * R))
    if (x1 <= x0 || y1 <= y0) return
    const canvas = (): HTMLCanvasElement => {
      const c = document.createElement('canvas')
      c.width = Math.ceil((x1 - x0) / q)
      c.height = Math.ceil((y1 - y0) / q)
      return c
    }
    const sharp = canvas()
    const s = sharp.getContext('2d')!
    s.scale(1 / q, 1 / q)
    s.translate(-x0, -y0)
    s.lineJoin = 'round'
    s.lineCap = 'round'
    draw(s)
    const dim = canvas()
    const d = dim.getContext('2d')!
    d.filter = `blur(${Math.max(0.5, (R * blur) / q)}px)`
    d.drawImage(sharp, 0, 0)
    ctx.globalAlpha = alpha
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(dim, x0, y0, dim.width * q, dim.height * q)
    ctx.globalAlpha = 1
  }
  /** A shadow of one even darkness. */
  const shadow = (pts: Pt[], long: number, alpha: number): void =>
    soft(pts, long + 0.5, 0.1, alpha, (s) => {
      s.fillStyle = '#060403'
      s.beginPath()
      const n = Math.max(2, Math.ceil(long * 5))
      for (let i = 0; i <= n; i++) path(s, pts, (FALL.x * long * i) / n, (FALL.y * long * i) / n)
      s.fill('nonzero')
    })

  ctx.save()
  ctx.globalCompositeOperation = 'source-atop'
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  const decksOf = (h: RaisedArea): RaisedArea[] => raised.filter((a) => a !== h && isWooden(a.sh.fill) && inside(middle(a.pts), h.pts))
  const dry = input.areas.filter((a) => !isWater(a.sh) && a.sh.kind !== 'prop')
  const lanterns: Lie[] = []
  hulls.forEach(({ a, lie }, i) => {
    ctx.save()
    except(dry)
    afloat(a.pts, lie, i, input.background === 'water')
    ctx.restore()
    deck(a.pts, lie, i * 71 + 5, 0.94)
    bulwark(a.pts)
    lanterns.push(lie)
  })

  // Piers and gangplanks stand over the water on piles.
  for (const a of input.areas) {
    if (a.sh.type !== 'rect' || a.sh.elevation !== undefined || !isWooden(a.sh.fill) || (a.sh.kind ?? 'floor') !== 'floor' || !overWater(a, input)) continue
    ctx.save()
    except(dry)
    shadow(a.pts, 0.95, 0.5)
    sideFace(a.pts, 0.3, '#5e3d22', '#170d06', true)
    ctx.restore()
    ctx.save()
    only(a.pts)
    ctx.beginPath()
    path(ctx, a.pts)
    ctx.strokeStyle = '#1c1009'
    ctx.lineWidth = R * 0.2
    ctx.stroke()
    ctx.strokeStyle = '#a07446'
    ctx.lineWidth = R * 0.13
    ctx.stroke()
    ctx.restore()
  }

  for (const a of [...raised].sort((p, q) => up(p) - up(q))) {
    const e = up(a)
    const ship = hulls.find((h) => h.a === a || decksOf(h.a).includes(a))
    const higher = raised.filter((b) => b === a || up(b) >= e)
    const fall = clamp(e * 0.11, 0.35, 1.9)
    const face = clamp(e * 0.055, 0.16, 0.62)
    const [top, foot] = sideOf(a.sh.fill)
    ctx.save()
    except(higher)
    shadow(a.pts, fall + face * 0.6, 0.5)
    // Dark where it stands on the ground, all round.
    soft(a.pts, 0.5, 0.07, 0.6, (c) => {
      c.beginPath()
      path(c, a.pts)
      c.strokeStyle = '#080503'
      c.lineWidth = R * 0.26
      c.stroke()
    })
    sideFace(a.pts, face, top, foot, isWooden(a.sh.fill))
    ctx.restore()
    if (ship) deck(a.pts, ship.lie, e * 13 + 3, 1 + Math.min(0.24, e * 0.017))
    ctx.save()
    only(a.pts)
    if (!ship) {
      ctx.fillStyle = `rgba(255,246,224,${clamp(e * 0.005, 0.02, 0.1)})`
      ctx.fillRect(0, 0, out.width, out.height)
    }
    // The edge: lit where it faces the light, dark where it falls away.
    ctx.beginPath()
    path(ctx, a.pts, 0.045, 0.055)
    ctx.strokeStyle = isWooden(a.sh.fill) ? 'rgba(236,204,150,0.75)' : 'rgba(255,250,235,0.4)'
    ctx.lineWidth = R * 0.09
    ctx.stroke()
    ctx.beginPath()
    path(ctx, a.pts)
    ctx.strokeStyle = 'rgba(16,9,4,0.85)'
    ctx.lineWidth = R * 0.07
    ctx.stroke()
    ctx.restore()
  }
  // Two gilt lanterns on every stern.
  for (const { stern, dir, beam } of lanterns)
    for (const s of [-1, 1]) {
      const x = (stern.x - dir.y * s * beam * 0.36) * R
      const y = (stern.y + dir.x * s * beam * 0.36) * R
      for (const [k, c] of [[0.2, '#1a0f08'], [0.16, '#b98a3a'], [0.09, '#ffe29a']] as const) {
        ctx.beginPath()
        ctx.arc(x, y, R * k, 0, 7)
        ctx.fillStyle = c
        ctx.fill()
      }
    }
  ctx.restore()

  /** The side that faces the viewer, from the edge down to the foot. */
  function sideFace(pts: Pt[], deep: number, top: string, foot: string, wooden: boolean): void {
    const mix = (t: number): string => {
      const at = (s: string, k: number): number => parseInt(s.slice(k, k + 2), 16)
      return `rgb(${[1, 3, 5].map((k) => Math.round(at(top, k) + (at(foot, k) - at(top, k)) * t)).join(',')})`
    }
    smear(pts, 0, deep, (t) => mix(wooden ? Math.round(t * 5) / 5 : t))
    ctx.beginPath()
    path(ctx, pts, 0, deep)
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'
    ctx.lineWidth = Math.max(1, R * 0.035)
    ctx.stroke()
    // Upright seams between boards or blocks.
    const r = rolls(Math.round(pts[0].x * 31 + pts[0].y * 57) + 9)
    ctx.beginPath()
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]
      const b = pts[(i + 1) % pts.length]
      const n = Math.floor(Math.abs(b.x - a.x) / (wooden ? 0.24 : 0.5))
      for (let k = 0; k < n; k++) {
        const t = (k + r() * 0.5 + 0.25) / n
        const x = a.x + (b.x - a.x) * t
        const y = a.y + (b.y - a.y) * t
        ctx.moveTo(x * R, (y + 0.02) * R)
        ctx.lineTo(x * R, (y + deep) * R)
      }
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.38)'
    ctx.lineWidth = Math.max(1, R * 0.025)
    ctx.stroke()
  }

  /** A ship in the water: her shadow, her sides, foam along the waterline, and a wake when she is at sea. */
  function afloat(pts: Pt[], lie: Lie, seed: number, sea: boolean): void {
    const r = rolls(seed * 977 + 41)
    const { dir, stern, bow, beam, long } = lie
    const across = { x: -dir.y, y: dir.x }
    const side = clamp(beam * 0.075, 0.35, 0.7)
    // Water darkens under and beside her.
    soft(pts, 2, 0.4, 0.75, (c) => {
      c.beginPath()
      path(c, pts)
      c.strokeStyle = '#04101a'
      c.lineWidth = R * 1.1
      c.stroke()
    })
    shadow(pts, side + 1.35, 0.5)
    if (sea) {
      // The wake: churned water astern, and two long ripples spreading from the bow.
      soft(pts, long * 0.45, 0.1, 1, (ctx) => {
      for (let k = 0; k < 150; k++) {
        const back = r() * r() * Math.min(8, long * 0.4)
        const off = (r() - 0.5) * beam * (0.62 + back * 0.03)
        const x = stern.x - dir.x * back + across.x * off
        const y = stern.y - dir.y * back + across.y * off
        ctx.beginPath()
        ctx.ellipse(x * R, y * R, R * (0.18 + r() * 0.4), R * (0.06 + r() * 0.1), Math.atan2(dir.y, dir.x), 0, 7)
        ctx.fillStyle = `rgba(214,236,240,${0.34 * (1 - back / 9)})`
        ctx.fill()
      }
      for (const s of [-1, 1])
        for (const [k, a] of [[0, 0.4], [1, 0.22], [2, 0.12]]) {
          ctx.beginPath()
          for (let q = 0; q <= 24; q++) {
            const back = (q / 24) * (long * 1.05) - 0.4 + k * 0.9
            const off = s * (0.25 + k * 0.25 + Math.min(beam * 0.52, Math.pow(Math.max(0, back), 0.72) * beam * 0.17) + back * 0.12)
            const wob = Math.sin(q * 1.7 + k) * 0.05
            const x = bow.x - dir.x * back + across.x * (off + wob)
            const y = bow.y - dir.y * back + across.y * (off + wob)
            if (q) ctx.lineTo(x * R, y * R)
            else ctx.moveTo(x * R, y * R)
          }
          ctx.strokeStyle = `rgba(222,240,242,${a})`
          ctx.lineWidth = R * (0.2 - k * 0.04)
          ctx.stroke()
        }
      })
    }
    // Her side, down to the water, with a wale and a gilt line.
    sideFace(pts, side, '#74492a', '#1c110a', true)
    for (const [t, w, c] of [[0.3, 0.1, 'rgba(150,100,56,0.9)'], [0.62, 0.05, 'rgba(12,7,4,0.7)']] as const) {
      ctx.beginPath()
      path(ctx, pts, 0, side * t)
      ctx.strokeStyle = c
      ctx.lineWidth = R * w
      ctx.stroke()
    }
    // The outer planking, seen all round.
    ctx.beginPath()
    path(ctx, pts)
    ctx.strokeStyle = '#1a0f08'
    ctx.lineWidth = R * 0.34
    ctx.stroke()
    ctx.strokeStyle = '#7d5230'
    ctx.lineWidth = R * 0.22
    ctx.stroke()
    // Foam where the water meets her: broken patches, thicker below her and at the bow.
    soft(pts, 1.6, 0.035, 1, (c) => {
      const m = middle(pts)
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i]
        const b = pts[(i + 1) % pts.length]
        const len = Math.hypot(b.x - a.x, b.y - a.y)
        const turn = Math.atan2(b.y - a.y, b.x - a.x)
        for (let k = 0; k < len * 9; k++) {
          const t = r()
          const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
          // Out from the hull; the lower side starts at the foot of her planking.
          let nx = -(b.y - a.y) / len
          let ny = (b.x - a.x) / len
          if ((p.x - m.x) * nx + (p.y - m.y) * ny < 0) [nx, ny] = [-nx, -ny]
          const near = 0.14 + r() * r() * 0.5
          const patch = 0.5 + 0.5 * Math.sin((p.x * 1.3 + p.y * 1.9) * 1.6 + seed) * Math.sin((p.x - p.y) * 2.7)
          c.beginPath()
          c.ellipse((p.x + nx * near) * R, (p.y + ny * near + (ny > 0 ? side * ny : 0)) * R, R * (0.05 + r() * 0.17), R * (0.02 + r() * 0.045), turn, 0, 7)
          c.fillStyle = `rgba(230,244,246,${(0.1 + 0.55 * patch) * (1 - near)})`
          c.fill()
        }
      }
    })
    // The bowsprit, reaching out over the water, and its stay.
    const reach = clamp(long * 0.14, 1.2, 3.4)
    const tip = { x: bow.x + dir.x * reach, y: bow.y + dir.y * reach - reach * 0.12 }
    const spar = (dx: number, dy: number, colour: string, w: number): void => {
      ctx.beginPath()
      ctx.moveTo((bow.x - dir.x * 0.3 + dx * 0.4) * R, (bow.y - dir.y * 0.3 + dy * 0.4) * R)
      ctx.lineTo((tip.x + dx) * R, (tip.y + dy) * R)
      ctx.strokeStyle = colour
      ctx.lineWidth = R * w
      ctx.stroke()
    }
    spar(0.6, 0.95, 'rgba(4,10,16,0.4)', 0.2)
    spar(0, 0, '#1a0f08', 0.27)
    spar(0, 0, '#8a6038', 0.18)
    spar(-0.03, -0.03, 'rgba(226,190,136,0.6)', 0.05)
  }

  /** A laid deck: narrow pale planks along the ship, their ends staggered, darker towards the sides. */
  function deck(pts: Pt[], lie: Lie, seed: number, tone: number): void {
    const { stern, dir, beam, long } = lie
    const r = rolls(seed)
    ctx.save()
    only(pts)
    ctx.translate(stern.x * R, stern.y * R)
    ctx.rotate(Math.atan2(dir.y, dir.x))
    const w = 0.215
    const rows = Math.ceil(beam / w) + 2
    for (let i = 0; i < rows; i++) {
      const y = (-rows / 2 + i) * w
      let x = -0.5 - r() * 3
      while (x < long + 0.5) {
        const len = 2.4 + r() * 2
        const k = tone * (0.86 + r() * 0.26)
        ctx.fillStyle = `rgb(${Math.min(255, 146 * k)},${Math.min(255, 112 * k)},${Math.min(255, 74 * k)})`
        ctx.fillRect(x * R, y * R, len * R, w * R + 1)
        // Grain, then the seam at the butt and its nails.
        ctx.fillStyle = `rgba(70,44,20,${0.1 + r() * 0.16})`
        ctx.fillRect((x + r() * 0.6) * R, (y + w * (0.25 + r() * 0.5)) * R, len * (0.4 + r() * 0.5) * R, Math.max(1, R * 0.018))
        ctx.fillStyle = 'rgba(28,15,6,0.8)'
        ctx.fillRect((x + len) * R - 1, y * R, Math.max(1, R * 0.03), w * R)
        for (const d of [-0.07, 0.09]) ctx.fillRect((x + len + d) * R, (y + w * 0.5) * R - 1, 2, 2)
        x += len
      }
      ctx.fillStyle = 'rgba(30,16,7,0.72)'
      ctx.fillRect(-R, y * R, (long + 2) * R, Math.max(1, R * 0.028))
    }
    // The deck is cambered: light along the middle, falling off to the sides.
    const g = ctx.createLinearGradient(0, (-beam / 2) * R, 0, (beam / 2) * R)
    g.addColorStop(0, 'rgba(20,10,4,0.42)')
    g.addColorStop(0.28, 'rgba(20,10,4,0)')
    g.addColorStop(0.45, 'rgba(255,236,196,0.13)')
    g.addColorStop(0.72, 'rgba(20,10,4,0)')
    g.addColorStop(1, 'rgba(20,10,4,0.34)')
    ctx.fillStyle = g
    ctx.fillRect(-R, (-beam / 2 - 1) * R, (long + 2) * R, (beam + 2) * R)
    ctx.restore()
  }

  /** The bulwark stands round the deck and shades it. */
  function bulwark(pts: Pt[]): void {
    ctx.save()
    only(pts)
    soft(pts, 0.6, 0.1, 0.62, (c) => {
      c.beginPath()
      path(c, pts, 0.24, 0.3)
      c.strokeStyle = '#0a0502'
      c.lineWidth = R * 0.62
      c.stroke()
    })
    for (const [w, c] of [[0.52, '#1c1009'], [0.42, '#7a5230'], [0.26, '#a87a4c']] as const) {
      ctx.beginPath()
      path(ctx, pts)
      ctx.strokeStyle = c
      ctx.lineWidth = R * w
      ctx.stroke()
    }
    ctx.restore()
  }
}
