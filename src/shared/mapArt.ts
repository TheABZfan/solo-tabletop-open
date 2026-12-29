import type { Feature, RegionMapView } from './places'
import { PIN, isBadge, placeBadges } from './placeBadge'
import { esc } from './cardArt'
import { LabelRoom, rect, roundMark, roundMiddle, textWidth, type Spot } from './mapLabels'
import { growTown, type TownPlan } from './town/grow'
import { paintTown, stretches, townDefs } from './town/draw'
import { inside } from './town/geo'

/**
 * Hand-drawn style region and city maps, drawn as SVG from a recipe. Coordinates in the recipe
 * are miles; here they are scaled so the map is 1000 units wide. All marks are my own designs.
 */

const INK = '#3a2a18'
const SERIF = 'Palatino Linotype, Book Antiqua, Georgia, serif'

function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const f = (n: number): string => (Math.round(n * 10) / 10).toString()

export interface MapLayers {
  /** SVG units per mile. */
  scale: number
  width: number
  height: number
  defs: string
  body: string
}

type P = [number, number]

function inPoly(x: number, y: number, poly: P[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function bbox(poly: P[]): { x0: number; y0: number; x1: number; y1: number } {
  const xs = poly.map((p) => p[0])
  const ys = poly.map((p) => p[1])
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }
}

/** Points that fill a polygon fairly evenly (jittered grid), for trees, hills and tufts. */
function scatter(poly: P[], spacing: number, r: () => number, limit = 600): P[] {
  const b = bbox(poly)
  const out: P[] = []
  for (let y = b.y0 + spacing / 2; y < b.y1; y += spacing * 0.8)
    for (let x = b.x0 + spacing / 2; x < b.x1; x += spacing) {
      const px = x + (r() - 0.5) * spacing * 0.8 + (Math.round(y / spacing) % 2 ? spacing / 2 : 0)
      const py = y + (r() - 0.5) * spacing * 0.6
      if (inPoly(px, py, poly)) out.push([px, py])
      if (out.length >= limit) return out
    }
  return out.sort((a, b2) => a[1] - b2[1])
}

/** A wobbly path through points (hand-drawn look). */
function wob(pts: P[], r: () => number, amount: number, close: boolean): string {
  if (!pts.length) return ''
  const p: P[] = []
  for (let i = 0; i < pts.length; i++) {
    p.push([pts[i][0] + (r() - 0.5) * amount, pts[i][1] + (r() - 0.5) * amount])
    const next = pts[(i + 1) % pts.length]
    if (i < pts.length - 1 || close) {
      const len = Math.hypot(next[0] - pts[i][0], next[1] - pts[i][1])
      const steps = Math.min(12, Math.floor(len / 18))
      for (let k = 1; k < steps; k++) {
        const t = k / steps
        p.push([pts[i][0] + (next[0] - pts[i][0]) * t + (r() - 0.5) * amount, pts[i][1] + (next[1] - pts[i][1]) * t + (r() - 0.5) * amount])
      }
    }
  }
  let d = `M${f(p[0][0])},${f(p[0][1])}`
  for (let i = 1; i < p.length; i++) {
    const [x0, y0] = p[i - 1]
    const [x1, y1] = p[i]
    d += ` Q${f(x0)},${f(y0)} ${f((x0 + x1) / 2)},${f((y0 + y1) / 2)}`
  }
  const last = p[p.length - 1]
  d += ` L${f(last[0])},${f(last[1])}`
  return close ? `${d} Z` : d
}

function tree(x: number, y: number, s: number, r: () => number): string {
  const kind = r()
  if (kind < 0.35) {
    // pine
    return `<path d="M${f(x)},${f(y - s * 1.3)} L${f(x + s * 0.55)},${f(y)} L${f(x - s * 0.55)},${f(y)} Z" fill="#9db07a" stroke="${INK}" stroke-width="${f(s * 0.12)}"/><path d="M${f(x)},${f(y)} L${f(x)},${f(y + s * 0.3)}" stroke="${INK}" stroke-width="${f(s * 0.12)}"/>`
  }
  return `<path d="M${f(x - s * 0.5)},${f(y)} C${f(x - s * 0.7)},${f(y - s * 0.8)} ${f(x + s * 0.7)},${f(y - s * 1.2)} ${f(x + s * 0.5)},${f(y)} Z" fill="#a9b985" stroke="${INK}" stroke-width="${f(s * 0.12)}"/><path d="M${f(x)},${f(y)} L${f(x)},${f(y + s * 0.3)}" stroke="${INK}" stroke-width="${f(s * 0.12)}"/>`
}

function hill(x: number, y: number, s: number): string {
  return `<path d="M${f(x - s)},${f(y)} Q${f(x)},${f(y - s * 1.1)} ${f(x + s)},${f(y)}" fill="#d8c48f" stroke="${INK}" stroke-width="${f(s * 0.1)}"/><path d="M${f(x + s * 0.2)},${f(y - s * 0.45)} Q${f(x + s * 0.55)},${f(y - s * 0.3)} ${f(x + s * 0.7)},${f(y - s * 0.05)}" fill="none" stroke="${INK}" stroke-width="${f(s * 0.06)}" opacity="0.6"/>`
}

function mountain(x: number, y: number, s: number, r: () => number): string {
  const h = s * (1.2 + r() * 0.6)
  const lean = (r() - 0.5) * s * 0.3
  const shade = [0.2, 0.45, 0.7].map((t) => `M${f(x + lean + s * 0.05)},${f(y - h + h * t * 0.4)} L${f(x + s * (0.2 + t * 0.6))},${f(y - h * t * 0.2)}`).join(' ')
  return (
    `<path d="M${f(x - s)},${f(y)} L${f(x + lean)},${f(y - h)} L${f(x + s)},${f(y)} Z" fill="#e3d2a8" stroke="${INK}" stroke-width="${f(s * 0.09)}" stroke-linejoin="round"/>` +
    `<path d="${shade}" stroke="${INK}" stroke-width="${f(s * 0.05)}" opacity="0.6"/>` +
    `<path d="M${f(x + lean - s * 0.2)},${f(y - h * 0.78)} L${f(x + lean)},${f(y - h)} L${f(x + lean + s * 0.22)},${f(y - h * 0.76)}" fill="#f6efdd" stroke="${INK}" stroke-width="${f(s * 0.05)}"/>`
  )
}

function tuft(x: number, y: number, s: number): string {
  return `<path d="M${f(x - s)},${f(y)} L${f(x + s)},${f(y)} M${f(x)},${f(y)} L${f(x)},${f(y - s)} M${f(x - s * 0.5)},${f(y)} L${f(x - s * 0.8)},${f(y - s * 0.7)} M${f(x + s * 0.5)},${f(y)} L${f(x + s * 0.8)},${f(y - s * 0.7)}" stroke="${INK}" stroke-width="${f(s * 0.12)}" opacity="0.8"/>`
}

/** The mark for a place (drawn at 0,0, about 20 units tall). */
export function placeMark(mark: string | undefined, x: number, y: number, s = 1): string {
  const T = (d: string, fill = '#e9d8b0'): string => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`
  let g = ''
  switch (mark ?? 'village') {
    case 'city':
      g = T('M-14,8 L-14,-6 L-8,-6 L-8,-12 L-2,-12 L-2,-4 L4,-4 L4,-16 L10,-16 L10,-6 L14,-6 L14,8 Z') + T('M-16,8 L16,8', 'none')
      break
    case 'town':
      g = T('M-11,8 L-11,-4 L-5,-10 L1,-4 L1,8 Z') + T('M1,8 L1,-1 L6,-6 L11,-1 L11,8 Z')
      break
    case 'village':
      g = T('M-7,7 L-7,-2 L0,-9 L7,-2 L7,7 Z') + T('M-2,7 L-2,2 L2,2 L2,7', 'none')
      break
    case 'house':
      g = T('M-5,5 L-5,-1 L0,-6 L5,-1 L5,5 Z')
      break
    case 'keep':
      g = T('M-9,8 L-9,-10 L-6,-10 L-6,-7 L-3,-7 L-3,-10 L3,-10 L3,-7 L6,-7 L6,-10 L9,-10 L9,8 Z')
      break
    case 'castle':
      g = T('M-15,8 L-15,-8 L-11,-8 L-11,-4 L-6,-4 L-6,-14 L-2,-14 L-2,-11 L2,-11 L2,-14 L6,-14 L6,-4 L11,-4 L11,-8 L15,-8 L15,8 Z') + T('M-3,8 L-3,1 Q0,-3 3,1 L3,8', '#3a2a18')
      break
    case 'tower':
      g = T('M-4,8 L-4,-10 L4,-10 L4,8 Z') + T('M-6,-10 L0,-18 L6,-10 Z', '#a0583a')
      break
    case 'ruin':
      g = T('M-10,8 L-10,-6 L-7,-9 L-6,0 L-3,-2 L-2,8 Z') + T('M2,8 L2,-4 L5,-7 L8,-2 L9,8 Z') + `<path d="M-12,8 L12,8" stroke="${INK}" stroke-width="1.6" stroke-dasharray="2 3"/>`
      break
    case 'temple':
      g = T('M-11,8 L-11,-2 L0,-11 L11,-2 L11,8 Z') + `<path d="M-6,8 L-6,-1 M0,8 L0,-1 M6,8 L6,-1" stroke="${INK}" stroke-width="1.4"/>`
      break
    case 'camp':
      g = T('M-9,7 L0,-9 L9,7 Z') + T('M-2,7 L0,1 L2,7', '#3a2a18')
      break
    case 'cave':
      g = T('M-12,7 Q-10,-10 0,-11 Q10,-10 12,7 Z', '#c7b48a') + T('M-5,7 Q-5,-3 0,-3 Q5,-3 5,7 Z', '#2a1e12')
      break
    case 'port':
      g = `<path d="M0,-12 L0,6 M-8,0 Q0,10 8,0 M-5,-8 L5,-8" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`
      break
    case 'bridge':
      g = `<path d="M-12,4 Q0,-8 12,4 M-12,-1 Q0,-13 12,-1" fill="none" stroke="${INK}" stroke-width="2"/>`
      break
    case 'inn':
      g = T('M-8,8 L-8,-3 L0,-10 L8,-3 L8,8 Z') + `<path d="M8,-2 L13,-2 M12,-2 L12,3" stroke="${INK}" stroke-width="1.5"/><rect x="9.5" y="3" width="5" height="4" fill="#d9ae4a" stroke="${INK}" stroke-width="1"/>`
      break
    case 'shrine':
      g = T('M-6,8 L-6,-2 L0,-8 L6,-2 L6,8 Z') + `<circle cx="0" cy="1" r="2" fill="${INK}"/>`
      break
    case 'gate':
      g = T('M-11,8 L-11,-9 L-5,-9 L-5,8 Z') + T('M5,8 L5,-9 L11,-9 L11,8 Z') + T('M-5,-4 Q0,-10 5,-4 L5,-2 L-5,-2 Z')
      break
    case 'market':
      g = T('M-10,-2 L10,-2 L8,-8 L-8,-8 Z', '#b55a3a') + `<path d="M-8,-2 L-8,8 M8,-2 L8,8 M-10,4 L10,4" stroke="${INK}" stroke-width="1.6"/>`
      break
    default:
      g = `<circle cx="0" cy="0" r="6" fill="#e9d8b0" stroke="${INK}" stroke-width="2"/><circle cx="0" cy="0" r="2" fill="${INK}"/>`
  }
  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(s)})">${g}</g>`
}

function niceMiles(width: number): number {
  const target = width / 5
  // A town is measured in round feet.
  const steps = [...[100, 200, 250, 500, 1000, 2000].map((ft) => ft / 5280), 0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000]
  return steps.reduce((best, s) => (Math.abs(s - target) < Math.abs(best - target) ? s : best), steps[0])
}

function label(x: number, y: number, text: string, size: number, opts: { italic?: boolean; spaced?: boolean; anchor?: string; halo?: boolean; color?: string; turn?: number } = {}): string {
  const style = `font-family="${SERIF}" font-size="${f(size)}"${opts.italic ? ' font-style="italic"' : ''}${opts.spaced ? ` letter-spacing="${f(size * 0.25)}"` : ''} text-anchor="${opts.anchor ?? 'middle'}"${opts.turn ? ` transform="rotate(${f((opts.turn * 180) / Math.PI)} ${f(x)} ${f(y)})"` : ''}`
  const t = esc(text)
  const halo = opts.halo === false ? '' : `<text x="${f(x)}" y="${f(y)}" ${style} fill="none" stroke="#efe2c0" stroke-width="${f(size * 0.28)}" stroke-linejoin="round" opacity="0.9">${t}</text>`
  return `${halo}<text x="${f(x)}" y="${f(y)}" ${style} fill="${opts.color ?? INK}">${t}</text>`
}

function centroid(pts: P[]): P {
  const n = pts.length
  return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n]
}

/**
 * Draw the map (without the party marker and pins, which the window draws on top). A map with a picture is drawn on
 * that picture (imageHref: where to load it from); the picture brings its own frame, compass and scale.
 */
export function mapLayers(m: RegionMapView, imageHref?: string | null): MapLayers {
  const scale = 1000 / m.width
  const W = 1000
  const H = m.height * scale
  const r = rng(m.seed)
  const S = (pts: [number, number][]): P[] => pts.map(([x, y]) => [x * scale, y * scale])
  const out: string[] = []
  const hasLand = m.features.some((x) => x.kind === 'land')
  const city = m.kind === 'city'
  const unit = Math.max(W, H) / 1000

  const picture = !!m.image
  const plan = m.town && !picture ? growTown(m.town, m.id, m.width, m.height) : null
  // Background: the map's picture; else sea if there is land drawn, else plain parchment land.
  if (picture) {
    out.push(`<rect x="0" y="0" width="${W}" height="${f(H)}" fill="#e6d3a8"/>`)
    if (imageHref) out.push(`<image href="${esc(imageHref)}" x="0" y="0" width="${W}" height="${f(H)}" preserveAspectRatio="none"/>`)
  } else if (plan) out.push(paintTown(plan))
  else out.push(`<rect x="0" y="0" width="${W}" height="${f(H)}" fill="${hasLand ? 'url(#sea)' : '#ead8b0'}"/>`)
  const order: Feature['kind'][] = ['sea', 'land', 'desert', 'farmland', 'marsh', 'district', 'park', 'lake', 'forest', 'hills', 'mountains', 'river', 'block', 'street', 'road', 'track', 'wall', 'label']
  const feats = [...m.features].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
  // The names go on last, each where there is room for it: first the GM's own labels, then places, areas and lines.
  const room = new LabelRoom(W, H, 13 * unit)
  const tw = Math.min(W * 0.6, (m.name.length * 13 + 60) * unit)
  const [cx, cy, R] = [W - 60 * unit, H - 70 * unit, 34 * unit]
  const miles = niceMiles(m.width)
  if (!picture) {
    room.block(rect(0, 0, 18 * unit + tw, 60 * unit))
    room.block(rect(cx - R * 1.15, cy - R * 1.65, cx + R * 1.15, cy + R * 1.15))
    room.block(rect(0, H - 48 * unit, 30 * unit + miles * scale, H))
  }
  const asked: { rank: number; text: string; size: number; spots: Spot[]; opts: Parameters<typeof label>[4] }[] = []
  const ask = (rank: number, text: string, size: number, spots: Spot[], opts: Parameters<typeof label>[4] = {}): void => void asked.push({ rank, text, size, spots, opts })
  for (const ft of feats) {
    const pts = S(ft.points)
    const wobble = city ? 1.5 : 4
    switch (ft.kind) {
      case 'sea':
        out.push(`<path d="${wob(pts, r, wobble, true)}" fill="url(#sea)" stroke="${INK}" stroke-width="1.4"/>`)
        break
      case 'land': {
        const d = wob(pts, r, wobble, true)
        out.push(`<path d="${d}" fill="none" stroke="#8fb0b0" stroke-width="${f(14 * unit)}" opacity="0.5" stroke-linejoin="round"/>`)
        out.push(`<path d="${d}" fill="none" stroke="#a9c2bd" stroke-width="${f(6 * unit)}" opacity="0.7" stroke-linejoin="round"/>`)
        out.push(`<path d="${d}" fill="#ead8b0" stroke="${INK}" stroke-width="${f(2 * unit)}" stroke-linejoin="round"/>`)
        break
      }
      case 'lake':
        out.push(`<path d="${wob(pts, r, wobble, true)}" fill="url(#sea)" stroke="${INK}" stroke-width="${f(1.6 * unit)}"/>`)
        break
      case 'desert':
        out.push(`<path d="${wob(pts, r, wobble, true)}" fill="url(#stipple)" stroke="none"/>`)
        break
      case 'farmland':
        out.push(`<path d="${wob(pts, r, wobble, true)}" fill="url(#fields)" stroke="${INK}" stroke-width="${f(0.8 * unit)}" stroke-dasharray="3 3" opacity="0.8"/>`)
        break
      case 'marsh': {
        out.push(`<path d="${wob(pts, r, wobble, true)}" fill="#c9cfa4" opacity="0.6" stroke="none"/>`)
        for (const [x, y] of scatter(pts, 26 * unit, r, 300)) out.push(tuft(x, y, 5 * unit))
        break
      }
      case 'district':
        out.push(`<path d="${wob(pts, r, wobble, true)}" fill="#e2cfa3" stroke="${INK}" stroke-width="${f(1 * unit)}" stroke-dasharray="5 4" opacity="0.9"/>`)
        break
      case 'park':
        out.push(`<path d="${wob(pts, r, wobble, true)}" fill="#c3cd98" stroke="${INK}" stroke-width="${f(1.2 * unit)}"/>`)
        for (const [x, y] of scatter(pts, 22 * unit, r, 120)) out.push(tree(x, y, 6 * unit, r))
        break
      case 'forest': {
        out.push(`<path d="${wob(pts, r, wobble, true)}" fill="#cdd3a2" opacity="0.65" stroke="none"/>`)
        const s = (city ? 6 : 9) * unit
        for (const [x, y] of scatter(pts, s * 1.5, r, 700)) out.push(tree(x, y, s, r))
        break
      }
      case 'hills': {
        const s = 12 * unit
        for (const [x, y] of scatter(pts, s * 2.2, r, 300)) out.push(hill(x, y, s * (0.8 + r() * 0.4)))
        break
      }
      case 'mountains': {
        const s = 16 * unit
        for (const [x, y] of scatter(pts, s * 1.7, r, 300)) out.push(mountain(x, y, s * (0.8 + r() * 0.5), r))
        break
      }
      case 'river': {
        const w = Math.max(2.5 * unit, (ft.width ?? 0.3) * scale)
        const d = wob(pts, r, wobble, false)
        out.push(`<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f(w + 2.4 * unit)}" stroke-linecap="round" stroke-linejoin="round"/>`)
        out.push(`<path d="${d}" fill="none" stroke="#9fbfc2" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"/>`)
        break
      }
      case 'block':
        out.push(`<path d="${wob(pts, r, 1, true)}" fill="#c9a874" stroke="${INK}" stroke-width="${f(1.2 * unit)}"/>`)
        break
      case 'street': {
        const w = Math.max(3 * unit, (ft.width ?? 0.02) * scale)
        const d = wob(pts, r, 1, false)
        out.push(`<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f(w + 2 * unit)}" stroke-linecap="round" stroke-linejoin="round"/>`)
        out.push(`<path d="${d}" fill="none" stroke="#efe2c0" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"/>`)
        break
      }
      case 'road':
        out.push(`<path d="${wob(pts, r, wobble, false)}" fill="none" stroke="#7a5a32" stroke-width="${f(2.6 * unit)}" stroke-dasharray="${f(9 * unit)} ${f(5 * unit)}" stroke-linecap="round"/>`)
        break
      case 'track':
        out.push(`<path d="${wob(pts, r, wobble, false)}" fill="none" stroke="#7a5a32" stroke-width="${f(1.8 * unit)}" stroke-dasharray="${f(2 * unit)} ${f(5 * unit)}" stroke-linecap="round"/>`)
        break
      case 'wall': {
        const d = wob(pts, r, 1, false)
        out.push(`<path d="${d}" fill="none" stroke="${INK}" stroke-width="${f(6 * unit)}" stroke-linejoin="round"/>`)
        out.push(`<path d="${d}" fill="none" stroke="#9a8f80" stroke-width="${f(3 * unit)}" stroke-linejoin="round"/>`)
        for (const [x, y] of pts) out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(6 * unit)}" fill="#9a8f80" stroke="${INK}" stroke-width="${f(1.6 * unit)}"/>`)
        break
      }
      case 'label': {
        const [x, y] = pts[0]
        ask(0, ft.text ?? ft.name ?? '', 18 * unit * (ft.size ?? 1), [{ x, y }], { italic: true })
        break
      }
    }
    if (ft.name && ft.kind !== 'label') {
      const line = ['river', 'road', 'track', 'wall', 'street'].includes(ft.kind)
      const big = ['sea', 'forest', 'mountains', 'hills', 'district', 'marsh', 'desert', 'lake'].includes(ft.kind)
      const size = (big ? 15 : 13) * unit
      let spots: Spot[]
      if (line || ft.points.length < 3) {
        // Along the line, above it and then below it.
        const at = (t: number): P => pts[Math.min(pts.length - 1, Math.floor(pts.length * t))]
        spots = [0.72, 0.5, 0.3, 0.86, 0.12, 0].flatMap((t) => [{ x: at(t)[0], y: at(t)[1] - 8 * unit }, { x: at(t)[0], y: at(t)[1] + 20 * unit }])
        for (let k = 1; k < pts.length; k++) spots.push({ x: (pts[k - 1][0] + pts[k][0]) / 2, y: (pts[k - 1][1] + pts[k][1]) / 2 - 10 * unit })
      } else {
        const [x, y] = centroid(pts)
        const b = bbox(pts)
        spots = roundMiddle(x, y, size, Math.min(b.x1 - b.x0, b.y1 - b.y0) * 0.45)
      }
      ask(big ? 3 : 4, big ? ft.name.toUpperCase() : ft.name, size, spots, { italic: !big, spaced: big, color: ft.kind === 'sea' || ft.kind === 'lake' || ft.kind === 'river' ? '#2f4f5a' : INK })
    }
  }
  if (plan) townNames(plan, room, ask)
  for (const p of m.places) {
    const x = p.x * scale
    const y = p.y * scale
    if (p.drawn && picture) {
      // Already on the picture: a click spot with the name on hover.
      out.push(`<g class="place-spot"><circle cx="${f(x)}" cy="${f(y)}" r="${f(9 * unit)}" fill="#000" fill-opacity="0"/><title>${esc(p.name)}</title></g>`)
      continue
    }
    if (plan && p.drawn) {
      // Painted with the town: only its name.
      const site = plan.sites.find((q) => q.id === p.id && q.shape.length)
      const gate = plan.gates.some((q) => q.id === p.id)
      const [c, d] = site ? [Math.abs(Math.cos(site.turn)), Math.abs(Math.sin(site.turn))] : [1, 0]
      const [rx, ry] = site ? [site.half[0] * c + site.half[1] * d, site.half[0] * d + site.half[1] * c] : [plan.k * (gate ? 2 : 1), plan.k * (gate ? 1.9 : 1)]
      out.push(`<g class="place-spot"><circle cx="${f(x)}" cy="${f(y)}" r="${f(Math.max(9 * unit, Math.min(rx, ry)))}" fill="#000" fill-opacity="0"/><title>${esc(p.name)}</title></g>`)
      ask(site ? 1 : 2, p.name, (site ? 13.5 : 11.5) * unit, roundMark(x, y, rx, ry, ry, 12 * unit))
      continue
    }
    // The GM's markers on a picture go on top, at the size of the screen (placeBadge.ts).
    if (picture) continue
    const big = p.mark === 'city' || p.mark === 'castle'
    const s = plan ? 0.78 : big ? 1.25 : 1
    if (plan) out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(12 * unit)}" fill="#f6ecd2" stroke="${INK}" stroke-width="${f(1.3 * unit)}"/>`)
    out.push(placeMark(p.mark, x, y, unit * s))
    room.block(plan ? rect(x - 12 * unit, y - 12 * unit, x + 12 * unit, y + 12 * unit) : rect(x - 13 * s * unit, y - 13 * s * unit, x + 13 * s * unit, y + 9 * s * unit))
    const size = (plan ? 12.5 : big ? 17 : 14) * unit
    const spots = plan ? roundMark(x, y, 12 * unit, 12 * unit, 12 * unit, size) : roundMark(x, y, 14 * s * unit, 14 * s * unit, 24 * unit - size * 0.8, size)
    ask(big ? 1 : 2, p.name, size, spots)
  }
  for (const a of asked.sort((p, q) => p.rank - q.rank)) {
    const s = room.take(a.spots, textWidth(a.text, a.size, a.opts?.spaced ? a.size * 0.25 : 0), a.size)
    out.push(label(s.x, s.y, a.text, a.size, { ...a.opts, anchor: s.anchor, turn: s.turn }))
  }

  // Everything so far stays inside the map's edges.
  const inner = out.splice(0, out.length).join('')
  out.push(`<g clip-path="url(#mapclip)">${inner}</g>`)
  if (picture) return { scale, width: W, height: H, defs: mapDefs(unit, W, H), body: out.join('') }
  // Cartouche, compass, scale bar and frame.
  const title = esc(m.name)
  out.push(
    `<g><rect x="${f(18 * unit)}" y="${f(16 * unit)}" width="${f(tw)}" height="${f(42 * unit)}" rx="${f(6 * unit)}" fill="#efe2c0" stroke="${INK}" stroke-width="${f(2 * unit)}"/>` +
      `<rect x="${f(23 * unit)}" y="${f(21 * unit)}" width="${f(tw - 10 * unit)}" height="${f(32 * unit)}" rx="${f(4 * unit)}" fill="none" stroke="${INK}" stroke-width="${f(0.8 * unit)}"/>` +
      `<text x="${f(18 * unit + tw / 2)}" y="${f(44 * unit)}" text-anchor="middle" font-family="${SERIF}" font-size="${f(20 * unit)}" font-variant="small-caps" fill="${INK}">${title}</text></g>`
  )
  out.push(
    `<g transform="translate(${f(cx)},${f(cy)})"><circle r="${f(R)}" fill="#efe2c0" stroke="${INK}" stroke-width="${f(1.4 * unit)}"/><circle r="${f(R * 0.8)}" fill="none" stroke="${INK}" stroke-width="${f(0.6 * unit)}"/>` +
      `<path d="M0,${f(-R * 1.1)} L${f(R * 0.18)},0 L0,${f(R * 1.1)} L${f(-R * 0.18)},0 Z" fill="${INK}"/>` +
      `<path d="M${f(-R * 1.1)},0 L0,${f(R * 0.18)} L${f(R * 1.1)},0 L0,${f(-R * 0.18)} Z" fill="#efe2c0" stroke="${INK}" stroke-width="${f(1 * unit)}"/>` +
      `<path d="M0,${f(-R * 1.1)} L${f(R * 0.18)},0 L0,0 Z" fill="#a0583a"/>` +
      `<text y="${f(-R * 1.2)}" text-anchor="middle" font-family="${SERIF}" font-size="${f(14 * unit)}" fill="${INK}">N</text></g>`
  )
  const len = miles * scale
  const sx = 24 * unit
  const sy = H - 26 * unit
  const segs = 4
  let bar = ''
  for (let i = 0; i < segs; i++) bar += `<rect x="${f(sx + (len / segs) * i)}" y="${f(sy)}" width="${f(len / segs)}" height="${f(6 * unit)}" fill="${i % 2 ? '#efe2c0' : INK}" stroke="${INK}" stroke-width="${f(1 * unit)}"/>`
  const unitName = miles < 1 ? `${Math.round(miles * 5280).toLocaleString('en-GB')} feet` : `${miles} mile${miles === 1 ? '' : 's'}`
  out.push(`<g>${bar}${label(sx + len / 2, sy - 6 * unit, unitName, 12 * unit, { italic: true })}</g>`)
  out.push(`<rect x="${f(4 * unit)}" y="${f(4 * unit)}" width="${f(W - 8 * unit)}" height="${f(H - 8 * unit)}" fill="none" stroke="${INK}" stroke-width="${f(3 * unit)}"/>`)
  out.push(`<rect x="${f(10 * unit)}" y="${f(10 * unit)}" width="${f(W - 20 * unit)}" height="${f(H - 20 * unit)}" fill="none" stroke="${INK}" stroke-width="${f(1 * unit)}"/>`)
  out.push(`<rect x="0" y="0" width="${W}" height="${f(H)}" fill="url(#stain)" pointer-events="none"/>`)

  const defs = mapDefs(unit, W, H) + (plan ? townDefs(plan) : '')
  return { scale, width: W, height: H, defs, body: out.join('') }
}

/** What a grown town names besides its places: districts, the river, the main streets. */
function townNames(plan: TownPlan, room: LabelRoom, ask: (rank: number, text: string, size: number, spots: Spot[], opts?: Parameters<typeof label>[4]) => void): void {
  for (const s of plan.sites) if (s.shape.length) room.avoid(rect(s.at[0] - s.half[0], s.at[1] - s.half[1], s.at[0] + s.half[0], s.at[1] + s.half[1]))
  for (const g of plan.gates) room.avoid(rect(g.at[0] - plan.k * 1.6, g.at[1] - plan.k * 1.2, g.at[0] + plan.k * 1.6, g.at[1] + plan.k * 1.2))
  if (plan.river) {
    const { line: l, width } = plan.river
    for (let i = 4; i < l.length; i += 4) {
      const [x, y] = [Math.min(l[i - 4][0], l[i][0]), Math.min(l[i - 4][1], l[i][1])]
      room.avoid(rect(x, y - width / 2, Math.max(l[i - 4][0], l[i][0]), Math.max(l[i - 4][1], l[i][1]) + width / 2))
    }
  }
  for (const d of plan.districts) ask(3, d.name.toUpperCase(), 12.5, roundMiddle(d.at[0], d.at[1] + 4, 12.5, plan.k * 7), { spaced: true, color: '#5a2a18' })
  const along = (rank: number, text: string, size: number, l: P[], color: string, spaced: boolean, ok: (p: P) => boolean): void => {
    const long = textWidth(text, size, spaced ? size * 0.25 : 0)
    const spots = stretches(l, long, ok).map(({ at, turn }): Spot => ({ x: at[0] - Math.sin(turn) * size * 0.3, y: at[1] + Math.cos(turn) * size * 0.3, turn }))
    if (spots.length) ask(rank, text, size, spots, { italic: true, spaced, color })
  }
  const { river } = plan
  if (river && plan.town.riverName) {
    // Outside the town where there is room, and clear of the bridges.
    const free = (p: P): boolean => p[0] > 20 && p[0] < plan.w - 20 && p[1] > 20 && p[1] < plan.h - 20 && !plan.bridges.some((b) => Math.hypot(b.line[0][0] - p[0], b.line[0][1] - p[1]) < river.width * 1.6)
    const out = (p: P): boolean => free(p) && !inside(p[0], p[1], plan.outline)
    const size = Math.min(15, river.width * 0.5)
    const long = textWidth(plan.town.riverName, size, size * 0.25)
    along(4, plan.town.riverName, size, river.line, '#2f4f5a', true, stretches(river.line, long, out).length ? out : free)
  }
  for (const s of plan.streets) if (s.name) along(4, s.name, 11, s.line, INK, false, () => true)
}

function mapDefs(unit: number, W: number, H: number): string {
  return (
    `<pattern id="sea" width="${f(24 * unit)}" height="${f(14 * unit)}" patternUnits="userSpaceOnUse"><rect width="${f(24 * unit)}" height="${f(14 * unit)}" fill="#bfd0c6"/><path d="M0,${f(7 * unit)} q${f(6 * unit)},${f(-4 * unit)} ${f(12 * unit)},0 q${f(6 * unit)},${f(4 * unit)} ${f(12 * unit)},0" fill="none" stroke="#7d9fa0" stroke-width="${f(0.8 * unit)}" opacity="0.7"/></pattern>` +
    `<pattern id="fields" width="${f(10 * unit)}" height="${f(10 * unit)}" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><rect width="${f(10 * unit)}" height="${f(10 * unit)}" fill="#e4d6a4"/><path d="M0,0 L0,${f(10 * unit)}" stroke="#9c8a52" stroke-width="${f(1 * unit)}"/></pattern>` +
    `<pattern id="stipple" width="${f(12 * unit)}" height="${f(12 * unit)}" patternUnits="userSpaceOnUse"><rect width="${f(12 * unit)}" height="${f(12 * unit)}" fill="#ecd9a2"/><circle cx="${f(3 * unit)}" cy="${f(4 * unit)}" r="${f(0.8 * unit)}" fill="#9c8452"/><circle cx="${f(9 * unit)}" cy="${f(9 * unit)}" r="${f(0.7 * unit)}" fill="#9c8452"/></pattern>` +
    `<clipPath id="mapclip"><rect x="0" y="0" width="${W}" height="${f(H)}"/></clipPath>` +
    `<radialGradient id="stain" cx="0.5" cy="0.5" r="0.75"><stop offset="0.55" stop-color="#7a5a2a" stop-opacity="0"/><stop offset="1" stop-color="#7a5a2a" stop-opacity="0.35"/></radialGradient>`
  )
}

/** The whole map as one SVG (for previews and files). */
export function mapSvg(m: RegionMapView, imageHref?: string | null): string {
  const l = mapLayers(m, imageHref)
  const party = m.party ? partyPin(m, m.party, l.scale, Math.max(l.width, l.height) / 1000) : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${l.width} ${f(l.height)}" width="${l.width}" height="${Math.round(l.height)}"><defs>${l.defs}</defs>${l.body}${placeBadges(m, l.scale, Math.max(l.width, l.height) / 1000)}${party}</svg>`
}

/**
 * The brass party marker, the same size at every zoom (`u`: drawing units a pixel). It stands on top of the sign or dot of
 * the place the party is at, never over it, and carries that place's id, so a click on it opens the place.
 */
export function partyPin(m: RegionMapView, at: { x: number; y: number }, scale: number, u: number): string {
  const here = m.places.find((p) => Math.hypot(p.x - at.x, p.y - at.y) < m.width / 1000)
  const unit = Math.max(m.width, m.height) * scale / 1000
  const lift = !here ? 0 : isBadge(m, here) ? 18 * u : here.drawn ? 6 * u : 15 * unit
  return (
    `<g class="party-pin"${here ? ` data-place="${esc(here.id)}"` : ''} transform="translate(${f(at.x * scale)},${f(at.y * scale - lift)}) scale(${u * PIN})">` +
    `<ellipse cx="2" cy="1" rx="8" ry="3" fill="#000" opacity="0.25"/>` +
    `<path d="M0,0 C-3,-8 -11,-14 -11,-23 A11,11 0 1 1 11,-23 C11,-14 3,-8 0,0 Z" fill="#c9a24a" stroke="${INK}" stroke-width="2"/>` +
    `<circle cx="0" cy="-23" r="4.5" fill="#7d2a1a" stroke="${INK}" stroke-width="1.5"/></g>`
  )
}
