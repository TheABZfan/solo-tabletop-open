/** Paints a grown town as SVG, in the same hand as the region maps: ink lines and washes on parchment. */
import { inside, toLine, type P } from './geo'
import type { House, Site, TownPlan } from './grow'

const INK = '#3a2a18'
const STONE = '#b0a48e'
const STONE_DARK = '#8d8270'
const PATH = '#f1e5c6'
const WATER = '#9fbfc2'
const ROOFS = ['#b8704e', '#a9603f', '#c08458', '#9c6a4c', '#b07a58', '#8d7a68']
const LEAVES = ['#9fb27a', '#8fa56c', '#adbd88']

interface Wash {
  land: string
  /** The ground inside the town, behind the houses. */
  yard: string
  fields: string[]
  furrow: string
  leaves: string[]
}
const PLAIN: Wash = { land: '#ead8b0', yard: '#d5cc9c', fields: ['#dfcf9a', '#d4cf9c', '#e6d5a4', '#cbcb94', '#dcc78e'], furrow: '#9c8a52', leaves: LEAVES }
const WASHES: Record<TownPlan['town']['country'], Wash> = {
  fields: PLAIN,
  forest: { ...PLAIN, land: '#e2d5a8' },
  hills: { ...PLAIN, land: '#e5d2a4' },
  moor: { ...PLAIN, land: '#ddcfa2', leaves: ['#a39a66', '#93905e', '#b0a672'] },
  desert: { land: '#edd9a4', yard: '#dfcb96', fields: ['#d8cd90', '#cfc98c', '#dcc88a', '#c9c589', '#d8c284'], furrow: '#a08848', leaves: ['#a7ad6c', '#98a262', '#b3b67a'] },
  snow: { land: '#e9e6da', yard: '#dcd9c8', fields: ['#efece2', '#e6e4d6', '#f2efe6', '#e2e0d0', '#ebe7da'], furrow: '#b9b29a', leaves: ['#a9b8a4', '#97a994', '#bcc7b4'] }
}

const f = (n: number): string => (Math.round(n * 10) / 10).toString()
const line = (pts: P[]): string => `M${pts.map((p) => `${f(p[0])},${f(p[1])}`).join('L')}`
const shape = (pts: P[]): string => `${line(pts)}Z`
const circle = (x: number, y: number, r: number): string => `M${f(x - r)},${f(y)}a${f(r)},${f(r)} 0 1 0 ${f(r * 2)},0a${f(r)},${f(r)} 0 1 0 ${f(-r * 2)},0Z`
const path = (d: string, o: string): string => (d ? `<path d="${d}" ${o}/>` : '')
const ink = (w: number, extra = ''): string => `stroke="${INK}" stroke-width="${f(w)}"${extra ? ` ${extra}` : ''}`

/** The part of a shape on the lower right of a line. */
function shaded(pts: P[], a: P, b: P): P[] {
  let [nx, ny] = [-(b[1] - a[1]), b[0] - a[0]]
  if (nx + ny * 1.2 < 0) [nx, ny] = [-nx, -ny]
  const d = (p: P): number => (p[0] - a[0]) * nx + (p[1] - a[1]) * ny
  const out: P[] = []
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]
    const [dp, dq] = [d(p), d(q)]
    if (dp >= 0) out.push(p)
    if (dp * dq < 0) {
      const t = dp / (dp - dq)
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
    }
  })
  return out
}

/** Where a line crosses a shape: its first and last point inside. */
function chord(pts: P[], a: P, b: P): [P, P] | null {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  let [lo, hi] = [Infinity, -Infinity]
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]
    const [ex, ey] = [q[0] - p[0], q[1] - p[1]]
    const cross = dx * ey - dy * ex
    if (Math.abs(cross) < 1e-9) return
    const t = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / cross
    const u = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / cross
    if (u < 0 || u > 1) return
    lo = Math.min(lo, t)
    hi = Math.max(hi, t)
  })
  return hi > lo ? [[a[0] + dx * lo, a[1] + dy * lo], [a[0] + dx * hi, a[1] + dy * hi]] : null
}

function drawHouses(houses: House[], k: number): string {
  const by: string[] = ROOFS.map(() => '')
  let shadow = ''
  let dark = ''
  let ridge = ''
  const off = k * 0.18
  for (const { shape: pts, box, roof } of houses) {
    const d = shape(pts)
    by[roof % ROOFS.length] += d
    shadow += shape(pts.map(([x, y]): P => [x + off, y + off * 1.2]))
    const a: P = [(box[1][0] + box[2][0]) / 2, (box[1][1] + box[2][1]) / 2]
    const b: P = [(box[3][0] + box[0][0]) / 2, (box[3][1] + box[0][1]) / 2]
    const half = shaded(pts, a, b)
    if (half.length > 2) dark += shape(half)
    const c = chord(pts, a, b)
    if (c) ridge += line(c)
  }
  return (
    path(shadow, `fill="${INK}" opacity="0.3"`) +
    by.map((d, i) => path(d, `fill="${ROOFS[i]}" ${ink(k * 0.075, 'stroke-linejoin="round"')}`)).join('') +
    path(dark, 'fill="#3a2010" opacity="0.27"') +
    path(ridge, `fill="none" ${ink(k * 0.06, 'opacity="0.65"')}`)
  )
}

/** Trees from the back of the sheet to the front, a band at a time so that woods overlap as they should. */
function drawTrees(trees: TownPlan['trees'], colours: string[]): string {
  const rows = new Map<number, TownPlan['trees']>()
  for (const t of trees) {
    const row = Math.floor(t.y / 5)
    rows.set(row, [...(rows.get(row) ?? []), t])
  }
  let out = ''
  for (const [, list] of [...rows].sort((a, b) => a[0] - b[0])) {
    out += path(list.map((t) => circle(t.x + t.r * 0.28, t.y + t.r * 0.34, t.r)).join(''), `fill="${INK}" opacity="0.2"`)
    colours.forEach((c, i) => {
      out += path(list.filter((t) => t.c === i).map((t) => circle(t.x, t.y, t.r)).join(''), `fill="${c}" ${ink(0.65)}`)
    })
    out += path(list.map((t) => `M${f(t.x - t.r * 0.4)},${f(t.y)}q${f(t.r * 0.4)},${f(-t.r * 0.5)} ${f(t.r * 0.8)},0`).join(''), `fill="none" ${ink(0.45, 'opacity="0.55"')}`)
  }
  return out
}

/** A round tower of a wall, seen from above. */
const tower = (x: number, y: number, r: number): string =>
  `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${STONE}" ${ink(r * 0.24)}/><circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.48)}" fill="${STONE_DARK}" ${ink(r * 0.12)}/>`

/** A building with a ridged roof in the middle of its own frame. */
function hall(w: number, h: number, colour: string, s: number, cx = 0, cy = 0): string {
  const [x, y] = [cx - w / 2, cy - h / 2]
  const wide = w >= h
  const inset = Math.min(w, h) / 2
  const hip = wide
    ? `M${f(x)},${f(y)}L${f(x + inset)},${f(cy)}L${f(x)},${f(y + h)}M${f(x + w)},${f(y)}L${f(x + w - inset)},${f(cy)}L${f(x + w)},${f(y + h)}M${f(x + inset)},${f(cy)}H${f(x + w - inset)}`
    : `M${f(x)},${f(y)}L${f(cx)},${f(y + inset)}L${f(x + w)},${f(y)}M${f(x)},${f(y + h)}L${f(cx)},${f(y + h - inset)}L${f(x + w)},${f(y + h)}M${f(cx)},${f(y + inset)}V${f(y + h - inset)}`
  return (
    `<rect x="${f(x + s * 0.3)}" y="${f(y + s * 0.38)}" width="${f(w)}" height="${f(h)}" fill="${INK}" opacity="0.3"/>` +
    `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${colour}"/>` +
    `<path d="${wide ? `M${f(x)},${f(y + h)}L${f(x + inset)},${f(cy)}H${f(x + w - inset)}L${f(x + w)},${f(y + h)}Z` : `M${f(x + w)},${f(y)}L${f(cx)},${f(y + inset)}V${f(y + h - inset)}L${f(x + w)},${f(y + h)}Z`}" fill="#2a1a10" opacity="0.24"/>` +
    `<path d="${hip}" fill="none" ${ink(s * 0.08)}/><rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="none" ${ink(s * 0.15)}/>`
  )
}

const LEAD = '#8f98a0'
const SLATE = '#7f8a92'

/** Tufts of grass, dunes, drifts or rises on the open ground. */
function drawRough(at: P[], country: TownPlan['town']['country'], wash: Wash): string {
  const one = ([x, y]: P, i: number): string => {
    const s = 1 + ((i * 7) % 5) / 9
    if (country === 'desert' || country === 'snow') return `M${f(x - 13 * s)},${f(y + 2)}q${f(6 * s)},${f(-6 * s)} ${f(13 * s)},${f(-1.5)}t${f(12 * s)},${f(-1)}M${f(x - 4 * s)},${f(y + 5)}q${f(5 * s)},${f(-3 * s)} ${f(10 * s)},0`
    if (country === 'hills') return `M${f(x - 12 * s)},${f(y + 5)}q${f(4 * s)},${f(-13 * s)} ${f(12 * s)},${f(-12 * s)}q${f(8 * s)},0 ${f(12 * s)},${f(12 * s)}M${f(x + 3 * s)},${f(y - 4 * s)}l${f(3 * s)},${f(6 * s)}M${f(x + 7 * s)},${f(y - 1 * s)}l${f(2 * s)},${f(5 * s)}`
    return `M${f(x - 3)},${f(y)}l-2,${f(-4 * s)}M${f(x)},${f(y)}v${f(-5 * s)}M${f(x + 3)},${f(y)}l2,${f(-4 * s)}`
  }
  return path(at.map(one).join(''), `fill="none" stroke="${wash.furrow}" stroke-width="${country === 'hills' ? 1.4 : 1.1}" stroke-linecap="round" opacity="0.8"`)
}

/** The great buildings and open grounds, each in a frame turned with its site: x and y run to half its size. */
function drawSite(s: Site, k: number, wash: Wash): string {
  const [a, b] = s.half
  const at = (body: string, turn = s.turn): string => `<g transform="translate(${f(s.at[0])},${f(s.at[1])}) rotate(${f((turn * 180) / Math.PI)})">${body}</g>`
  const ground = (fill: string, r = k * 0.3): string => `<rect x="${f(-a)}" y="${f(-b)}" width="${f(a * 2)}" height="${f(b * 2)}" rx="${f(r)}" fill="${fill}" ${ink(k * 0.09)}/>`
  const trees = (spots: [number, number][], r = k * 0.4): string => spots.map(([x, y], i) => `<circle cx="${f(x * a + r * 0.25)}" cy="${f(y * b + r * 0.3)}" r="${f(r)}" fill="${INK}" opacity="0.2"/><circle cx="${f(x * a)}" cy="${f(y * b)}" r="${f(r)}" fill="${wash.leaves[i % 3]}" ${ink(0.65)}/>`).join('')
  const grass = wash.yard === PLAIN.yard ? '#c9d09f' : wash.yard
  switch (s.what) {
    case 'market': {
      let out = `<rect x="${f(-a)}" y="${f(-b)}" width="${f(a * 2)}" height="${f(b * 2)}" fill="${PATH}" ${ink(k * 0.05)}/>`
      const cloth = ['#b55a3a', '#5f7f95', '#c9a24a', '#7d8a55', '#b55a3a', '#c9a24a', '#5f7f95']
      for (let row = 0; row < 3; row++)
        for (let col = 0; col < 5; col++) {
          if ((row === 1 && col > 0 && col < 4) || (row * 5 + col) % 6 === 4) continue
          const [x, y] = [(-0.72 + col * 0.36) * a, (-0.62 + row * 0.62) * b]
          const c = cloth[(row * 3 + col * 2) % cloth.length]
          out += `<rect x="${f(x - k * 0.38 + 1)}" y="${f(y - k * 0.25 + 1.2)}" width="${f(k * 0.76)}" height="${f(k * 0.5)}" fill="${INK}" opacity="0.28"/><rect x="${f(x - k * 0.38)}" y="${f(y - k * 0.25)}" width="${f(k * 0.76)}" height="${f(k * 0.5)}" fill="${c}" ${ink(k * 0.07)}/><path d="M${f(x)},${f(y - k * 0.25)}v${f(k * 0.5)}" ${ink(k * 0.04, 'opacity="0.6"')}/>`
        }
      return at(out + `<circle r="${f(k * 0.52)}" fill="${STONE}" ${ink(k * 0.1)}/><circle r="${f(k * 0.34)}" fill="${WATER}" ${ink(k * 0.05)}/><circle r="${f(k * 0.1)}" fill="${STONE}" ${ink(k * 0.05)}/>`)
    }
    case 'castle': {
      const pts = s.shape
      const wall = shape(pts)
      const body =
        hall(k * 3, k * 2.6, STONE, k, -k * 0.5, -k * 0.6) +
        [[-2, -1.9], [1, -1.9], [-2, 0.7], [1, 0.7]].map(([x, y]) => tower(x * k, y * k, k * 0.42)).join('') +
        hall(k * 1.9, k * 0.95, ROOFS[1], k * 0.7, k * 2.5, k * 0.9) +
        hall(k * 2.2, k * 0.95, ROOFS[3], k * 0.7, -k * 2.1, k * 2.1)
      return (
        path(shape(pts.map(([x, y]): P => [x + k * 0.35, y + k * 0.45])), `fill="${INK}" opacity="0.3"`) +
        path(wall, `fill="#d9cba4" ${ink(k * 0.68, 'stroke-linejoin="round"')}`) +
        path(wall, `fill="none" stroke="${STONE}" stroke-width="${f(k * 0.42)}" stroke-linejoin="round"`) +
        path(wall, `fill="none" ${ink(k * 0.09, `stroke-dasharray="${f(k * 0.26)} ${f(k * 0.26)}" opacity="0.6"`)}`) +
        pts.map(([x, y]) => tower(x, y, k * 0.78)).join('') +
        at(body, 0)
      )
    }
    case 'palace':
      return at(
        ground(grass) +
          trees([[-0.86, 0.75], [-0.58, 0.8], [0.58, 0.8], [0.86, 0.75], [-0.86, 0.36], [0.86, 0.36]]) +
          `<path d="M${f(-k * 0.35)},${f(b)}V0M${f(k * 0.35)},${f(b)}V0" ${ink(k * 0.05)}/><rect x="${f(-k * 0.35)}" y="0" width="${f(k * 0.7)}" height="${f(b)}" fill="${PATH}"/>` +
          hall(a * 1.7, b * 0.5, SLATE, k, 0, -b * 0.55) +
          hall(b * 0.46, b * 0.9, SLATE, k, -a * 0.72, -b * 0.18) +
          hall(b * 0.46, b * 0.9, SLATE, k, a * 0.72, -b * 0.18) +
          `<circle cx="0" cy="${f(-b * 0.55)}" r="${f(b * 0.2)}" fill="#c9a24a" ${ink(k * 0.12)}/>`
      )
    case 'temple': {
      const [l, w] = [a * 0.72, b * 0.2]
      const cross = `M${f(-l)},${f(-w)}H${f(-a * 0.28)}V${f(-b * 0.6)}H${f(a * 0.04)}V${f(-w)}H${f(a * 0.52)}Q${f(a * 0.8)},0 ${f(a * 0.52)},${f(w)}H${f(a * 0.04)}V${f(b * 0.6)}H${f(-a * 0.28)}V${f(w)}H${f(-l)}Z`
      return at(
        ground(grass) +
          trees([[-0.84, -0.78], [-0.56, -0.8], [0.8, -0.74], [0.84, 0.72], [0.52, 0.8], [-0.84, 0.76], [0.34, -0.78]]) +
          `<path d="${cross}" transform="translate(${f(k * 0.3)},${f(k * 0.4)})" fill="${INK}" opacity="0.3"/><path d="${cross}" fill="${LEAD}" ${ink(k * 0.15, 'stroke-linejoin="round"')}/>` +
          `<path d="M${f(-l)},0H${f(a * 0.6)}M${f(-a * 0.12)},${f(-b * 0.6)}V${f(b * 0.6)}" ${ink(k * 0.09)}/>` +
          `<path d="M${f(-l)},0H${f(a * 0.6)}V${f(w)}H${f(-l)}Z" fill="#2a1a10" opacity="0.2"/><circle cx="${f(-a * 0.12)}" cy="0" r="${f(k * 0.55)}" fill="#c9a24a" ${ink(k * 0.12)}/><circle cx="${f(-a * 0.12 - k * 0.14)}" cy="${f(-k * 0.16)}" r="${f(k * 0.18)}" fill="#efd68c"/>`
      )
    }
    case 'guildhall':
      return at(ground(PATH, 0) + hall(a * 1.7, b * 1.35, SLATE, k) + `<rect x="${f(-k * 0.42)}" y="${f(-k * 0.42)}" width="${f(k * 0.84)}" height="${f(k * 0.84)}" fill="${ROOFS[1]}" ${ink(k * 0.12)}/><path d="M${f(-k * 0.42)},${f(-k * 0.42)}l${f(k * 0.84)},${f(k * 0.84)}m0,${f(-k * 0.84)}l${f(-k * 0.84)},${f(k * 0.84)}" ${ink(k * 0.06)}/>`)
    case 'barracks':
      return at(
        ground('#ddc99a', 0) +
          hall(a * 1.8, b * 0.42, ROOFS[3], k, 0, -b * 0.7) +
          hall(b * 0.42, b * 1.2, ROOFS[3], k, -a * 0.8, b * 0.2) +
          hall(b * 0.42, b * 1.2, ROOFS[3], k, a * 0.8, b * 0.2) +
          [-0.35, 0, 0.35].map((x) => `<circle cx="${f(x * a)}" cy="${f(b * 0.28)}" r="${f(k * 0.16)}" fill="#c9a24a" ${ink(k * 0.05)}/>`).join('')
      )
    case 'academy':
      return at(
        ground(grass) +
          hall(a * 1.7, b * 0.42, SLATE, k, 0, -b * 0.64) +
          hall(a * 1.7, b * 0.42, SLATE, k, 0, b * 0.64) +
          hall(b * 0.44, b * 1.7, SLATE, k, -a * 0.72, 0) +
          trees([[0.1, 0], [0.5, 0.12]], k * 0.45) +
          tower(-a * 0.72, -b * 0.64, k * 0.6)
      )
    case 'tower':
      return `<circle cx="${f(s.at[0])}" cy="${f(s.at[1])}" r="${f(a)}" fill="${grass}" ${ink(k * 0.08)}/><circle cx="${f(s.at[0] + k * 0.5)}" cy="${f(s.at[1] + k * 0.7)}" r="${f(a * 0.56)}" fill="${INK}" opacity="0.32"/>${tower(s.at[0], s.at[1], a * 0.58)}<path d="${[0, 1, 2, 3, 4, 5].map((i) => `M${f(s.at[0])},${f(s.at[1])}l${f(Math.cos(i * 1.047) * a * 0.28)},${f(Math.sin(i * 1.047) * a * 0.28)}`).join('')}" ${ink(k * 0.06)}/>`
    case 'arena': {
      const oval = (m: number, o: string): string => `<ellipse rx="${f(a * m)}" ry="${f(b * m)}" ${o}/>`
      const seats = Array.from({ length: 20 }, (_, i) => {
        const t = (i / 20) * Math.PI * 2
        return `M${f(Math.cos(t) * a * 0.55)},${f(Math.sin(t) * b * 0.55)}L${f(Math.cos(t) * a * 0.97)},${f(Math.sin(t) * b * 0.97)}`
      }).join('')
      return at(`<ellipse cx="${f(k * 0.35)}" cy="${f(k * 0.45)}" rx="${f(a)}" ry="${f(b)}" fill="${INK}" opacity="0.3"/>${oval(1, `fill="${STONE}" ${ink(k * 0.17)}`)}${path(seats, ink(k * 0.05, 'opacity="0.6"'))}${oval(0.86, `fill="none" ${ink(k * 0.05)}`)}${oval(0.7, `fill="none" ${ink(k * 0.05)}`)}${oval(0.54, `fill="#e6d3a0" ${ink(k * 0.12)}`)}`)
    }
    case 'green':
      return path(shape(s.shape), `fill="#c3cd98" ${ink(k * 0.1)}`) + `<ellipse cx="${f(s.at[0] + a * 0.34)}" cy="${f(s.at[1] + b * 0.16)}" rx="${f(a * 0.24)}" ry="${f(b * 0.24)}" fill="${WATER}" ${ink(k * 0.08)}/>` + `<g transform="translate(${f(s.at[0])},${f(s.at[1])})">${trees([[-0.62, -0.3], [-0.4, 0.5], [-0.1, -0.62], [0.36, -0.52], [-0.72, 0.16], [0.08, 0.62], [0.7, -0.18], [0.5, 0.58]])}</g>`
    case 'graveyard': {
      const graves: string[] = []
      for (let y = -0.62; y < 0.8; y += 0.42) for (let x = -0.78; x < 0.35; x += 0.22) graves.push(`M${f(x * a)},${f(y * b)}v${f(-k * 0.22)}q${f(k * 0.13)},${f(-k * 0.2)} ${f(k * 0.26)},0v${f(k * 0.22)}Z`)
      return at(ground(grass, 0) + path(graves.join(''), `fill="${STONE}" ${ink(k * 0.06)}`) + hall(a * 0.4, b * 0.6, LEAD, k, a * 0.66, -b * 0.4) + trees([[0.6, 0.55], [0.86, 0.35], [-0.9, -0.86]]))
    }
    case 'mill': {
      const sails = [0, 1, 2, 3].map((i) => {
        const t = 0.5 + (i * Math.PI) / 2
        const [c, d] = [Math.cos(t), Math.sin(t)]
        const [l, w] = [k * 1.75, k * 0.3]
        return `M${f(c * k * 0.4)},${f(d * k * 0.4)}L${f(c * l)},${f(d * l)}L${f(c * l - d * w)},${f(d * l + c * w)}L${f(c * k * 0.55 - d * w)},${f(d * k * 0.55 + c * w)}Z`
      }).join('')
      return at(`<circle cx="${f(k * 0.3)}" cy="${f(k * 0.4)}" r="${f(k * 0.75)}" fill="${INK}" opacity="0.3"/><circle r="${f(k * 0.75)}" fill="#e0cfa4" ${ink(k * 0.13)}/>${path(sails, `fill="#f3ead2" ${ink(k * 0.07)}`)}<circle r="${f(k * 0.2)}" fill="${INK}"/>`, 0)
    }
    default:
      return ''
  }
}

export function paintTown(plan: TownPlan): string {
  const { k, w, h } = plan
  const wash = WASHES[plan.town.country]
  const out: string[] = [`<rect width="${f(w)}" height="${f(h)}" fill="${wash.land}"/>`]

  out.push(drawRough(plan.rough, plan.town.country, wash))
  // The country: fields with their furrows, then woods.
  const furrows = (shapeOf: P[], turn: number): string => {
    const t = (turn * Math.PI) / 180
    const [c, s] = [Math.cos(t), Math.sin(t)]
    const across = shapeOf.map((p) => -p[0] * s + p[1] * c)
    let d = ''
    for (let v = Math.min(...across) + 3; v < Math.max(...across); v += 5.4) {
      const l = chord(shapeOf, [-v * s, v * c], [-v * s + c, v * c + s])
      if (l) d += line(l)
    }
    return d
  }
  wash.fields.forEach((fill, i) => {
    const list = plan.fields.filter((q) => q.tone === i)
    out.push(path(list.map((q) => shape(q.shape)).join(''), `fill="${fill}" stroke="#6f6a3c" stroke-width="0.85" stroke-opacity="0.75"`))
  })
  out.push(path(plan.fields.map((q) => furrows(q.shape, q.turn)).join(''), `fill="none" stroke="${wash.furrow}" stroke-width="0.6" opacity="0.6"`))
  const outside = plan.trees.filter((t) => !inside(t.x, t.y, plan.outline))
  out.push(drawTrees(outside, wash.leaves))

  // The town's own ground, then the water and the roads over it.
  if (plan.town.walls) out.push(path(shape(plan.outline), `fill="${wash.land}"`))
  if (plan.river) {
    const d = line(plan.river.line)
    const wide = plan.river.width
    const stroke = (c: string, n: number, o = ''): string => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${f(n)}" stroke-linejoin="round" ${o}/>`
    out.push(stroke(INK, wide + 2), stroke(WATER, wide), stroke('#b7d0d0', wide * 0.64, 'opacity="0.7"'))
    for (const side of [-0.26, 0.02, 0.24]) {
      const l = plan.river.line.map((p, i, all): P => {
        const [q, o] = [all[Math.min(all.length - 1, i + 1)], all[Math.max(0, i - 1)]]
        const len = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1
        return [p[0] - ((q[1] - o[1]) / len) * wide * side, p[1] + ((q[0] - o[0]) / len) * wide * side]
      })
      out.push(`<path d="${line(l)}" fill="none" stroke="#6f97a0" stroke-width="0.8" stroke-dasharray="${side < 0 ? '14 27 7 38' : side > 0.1 ? '9 33 16 24' : '6 40 12 30'}" opacity="0.8"/>`)
    }
  }
  if (plan.sea) {
    const d = shape(plan.sea)
    out.push(path(d, `fill="${WATER}" ${ink(1.8, 'stroke-linejoin="round"')}`))
    // Ripples along the shore, each fainter than the last.
    out.push('<g clip-path="url(#townsea)">')
    for (const [n, o] of [[26, 0.35], [15, 0.4], [6, 0.5]]) out.push(`<path d="${d}" fill="none" stroke="#c9dcd8" stroke-width="${n}" stroke-linejoin="round" opacity="${o}"/>`)
    out.push(`<path d="${d}" fill="none" stroke="#6f97a0" stroke-width="0.8" stroke-dasharray="16 30 8 40" opacity="0.7" transform="translate(0,0)"/>`, '</g>', path(d, `fill="none" ${ink(1.8, 'stroke-linejoin="round"')}`))
  }
  for (const [c, n] of [[INK, k * 1.12], [PATH, k * 0.9]] as const) out.push(path(plan.roads.map(line).join(''), `fill="none" stroke="${c}" stroke-width="${f(n)}" stroke-linejoin="round"`))
  out.push(path(plan.blocks.map(shape).join(''), `fill="${wash.yard}" opacity="0.9"`))
  for (const s of plan.streets) out.push(path(line(s.line), `fill="none" stroke="${PATH}" stroke-width="${f(s.width)}" stroke-linecap="round" stroke-linejoin="round"`))

  for (const b of plan.bridges) {
    const [p, q] = [b.line[0], b.line[b.line.length - 1]]
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    const [ux, uy] = [(q[0] - p[0]) / len, (q[1] - p[1]) / len]
    // Piers of the arches show on either side.
    let piers = ''
    const n = Math.max(1, Math.round(len / (k * 1.7)) - 1)
    for (let i = 1; i <= n; i++) {
      const at: P = [p[0] + ux * ((len * i) / (n + 1)), p[1] + uy * ((len * i) / (n + 1))]
      const o = b.width * 0.78
      piers += `M${f(at[0] - uy * o)},${f(at[1] + ux * o)}L${f(at[0] + uy * o)},${f(at[1] - ux * o)}`
    }
    out.push(path(piers, `fill="none" ${ink(k * 0.36)}`))
    for (const [c, m] of [[INK, 1.12], ['#cbbd9c', 0.98], [PATH, 0.62]] as const) out.push(path(line([p, q]), `fill="none" stroke="${c}" stroke-width="${f(b.width * m)}"`))
  }
  const planks = plan.piers.map((p) => line([p.from, p.to])).join('')
  out.push(path(planks, `fill="none" ${ink(k * 0.62)}`), path(planks, `fill="none" stroke="#a9824f" stroke-width="${f(k * 0.42)}"`))
  plan.piers.forEach((p, i) => {
    // A boat tied up beside each, a bigger one where the pier is long.
    const [dx, dy] = [p.to[0] - p.from[0], p.to[1] - p.from[1]]
    const len = Math.hypot(dx, dy) || 1
    const long = Math.min(k * 1.7, Math.max(k * 0.95, len * 0.42))
    const at: P = [p.from[0] + dx * 0.72 - (dy / len) * k * 0.72 * (i % 2 ? 1 : -1), p.from[1] + dy * 0.72 + (dx / len) * k * 0.72 * (i % 2 ? 1 : -1)]
    const turn = (Math.atan2(dy, dx) * 180) / Math.PI
    out.push(`<path transform="translate(${f(at[0])},${f(at[1])}) rotate(${f(turn)})" d="M${f(-long)},0Q0,${f(-long * 0.55)} ${f(long)},0Q0,${f(long * 0.55)} ${f(-long)},0ZM${f(-long * 0.5)},0H${f(long * 0.5)}" fill="#a9764a" ${ink(k * 0.1)}/>`)
  })

  out.push(drawHouses(plan.houses, k), drawTrees(plan.trees.filter((t) => inside(t.x, t.y, plan.outline)), wash.leaves))
  const castles = plan.sites.filter((s) => s.what === 'castle')
  out.push(...plan.sites.filter((s) => s.what !== 'castle').map((s) => drawSite(s, k, wash)))

  // The wall with its towers and gatehouses; the castle stands over it.
  const wall = plan.walls.map(line).join('')
  out.push(
    path(wall, `fill="none" ${ink(k * 0.72, `opacity="0.25" transform="translate(${f(k * 0.33)},${f(k * 0.42)})"`)}`),
    path(wall, `fill="none" ${ink(k * 0.78, 'stroke-linejoin="round"')}`),
    path(wall, `fill="none" stroke="${STONE}" stroke-width="${f(k * 0.52)}" stroke-linejoin="round"`),
    path(wall, `fill="none" ${ink(k * 0.09, `stroke-dasharray="${f(k * 0.26)} ${f(k * 0.26)}" opacity="0.65"`)}`),
    ...plan.towers.map(([x, y]) => tower(x, y, k * 0.62))
  )
  if (plan.town.walls)
    for (const g of plan.gates) {
      const [a, b] = [k * 1.4, k * 0.72]
      out.push(
        `<g transform="translate(${f(g.at[0])},${f(g.at[1])}) rotate(${f((g.out * 180) / Math.PI + 90)})"><rect x="${f(-a)}" y="${f(-b)}" width="${f(a * 2)}" height="${f(b * 2)}" fill="#cbbd9c" ${ink(k * 0.15)}/><rect x="${f(-k * 0.45)}" y="${f(-b)}" width="${f(k * 0.9)}" height="${f(b * 2)}" fill="${PATH}" ${ink(k * 0.08)}/>${tower(-a, 0, k * 0.68)}${tower(a, 0, k * 0.68)}</g>`
      )
    }
  out.push(...castles.map((s) => drawSite(s, k, wash)))
  return out.join('')
}

/** What the painting needs in the SVG's defs. */
export const townDefs = (plan: TownPlan): string => (plan.sea ? `<clipPath id="townsea"><path d="${shape(plan.sea)}"/></clipPath>` : '')

/** The stretch of a river or street with the most room for its name: the middle, the way it runs, and whether it is long enough. */
export function stretches(l: P[], long: number, allowed: (p: P) => boolean): { at: P; turn: number }[] {
  const out: { at: P; turn: number; bend: number }[] = []
  let gone = 0
  const at: number[] = [0]
  for (let i = 1; i < l.length; i++) at.push((gone += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])))
  const point = (d: number): P => {
    const i = Math.max(1, at.findIndex((x) => x >= d))
    const t = (d - at[i - 1]) / (at[i] - at[i - 1] || 1)
    return [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * t, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * t]
  }
  for (let d = long * 0.5 + 4; d < gone - long * 0.5; d += Math.max(8, long * 0.25)) {
    const [a, m, b] = [point(d - long * 0.45), point(d), point(d + long * 0.45)]
    if (![a, m, b].every(allowed)) continue
    let turn = Math.atan2(b[1] - a[1], b[0] - a[0])
    if (Math.cos(turn) < 0) turn += Math.PI
    turn = Math.atan2(Math.sin(turn), Math.cos(turn))
    out.push({ at: m, turn, bend: toLine(m[0], m[1], [a, b]) + Math.abs(turn) * 6 })
  }
  return out.sort((a, b) => a.bend - b.bend)
}
