/**
 * A plain GM's plan of a battlemap as SVG: floors, walls, doors (secret ones marked S, locked ones
 * with a bar), stairs and objects as small marks, light sources, and room numbers. Shown to the GM
 * after generate_map; never to the player.
 */
import { parseCell } from '../grid'
import type { Scene, Shape } from '../scene'
import { corner, objectBox, openingEdges } from '../sight'
import { esc } from '../cardArt'
import { fillColor, fillName } from '../mapStuff'

const FLOOR: Record<string, string> = {
  water: '#7fa9c9',
  hazard: '#d9845a',
  difficult: '#cdbb94',
  void: '#222'
}
const FILL: Record<string, string> = {
  rock: '#6b6b70',
  ice: '#cfe3ee',
  snow: '#eef3f6',
  grass: '#a9c48f',
  leaves: '#9fb07a',
  moss: '#9fb38a',
  marsh: '#8f9f78',
  water: '#7fa9c9',
  lava: '#e0703a',
  sand: '#e3d3a3',
  road: '#c9b48c',
  dirt: '#bfa680',
  mud: '#8f7a5c',
  gravel: '#b8b2a6',
  planks: '#c8a678',
  wood: '#c09a6a',
  earth: '#b79c7e',
  cobble: '#c2bdb2',
  brick: '#b5826a',
  flagstone: '#ddd8cc',
  stone: '#d2cdc2'
}
const fillOf = (f: string | undefined, kind: string | undefined): string =>
  f?.startsWith('#') ? f : (f && (fillColor(f) ?? FILL[fillName(f)])) || (kind && FLOOR[kind]) || '#e8e2d4'

export function schematicSvg(scene: Scene, rooms: { n: number; from: string; to: string; name: string }[] = [], px = 24): string {
  const { cols, rows } = scene.grid
  const W = cols * px
  const H = rows * px
  const P = (x: number, y: number): string => `${(x * px).toFixed(1)},${(y * px).toFixed(1)}`
  const parts: string[] = []
  parts.push(`<rect width="${W}" height="${H}" fill="${fillOf(scene.background, undefined)}"/>`)
  const lines: string[] = []
  const tops: string[] = []
  for (const sh of scene.map as Shape[]) {
    try {
      switch (sh.type) {
        case 'rect': {
          const a = parseCell(sh.from)
          const b = parseCell(sh.to)
          parts.push(`<rect x="${Math.min(a.col, b.col) * px}" y="${Math.min(a.row, b.row) * px}" width="${(Math.abs(a.col - b.col) + 1) * px}" height="${(Math.abs(a.row - b.row) + 1) * px}" fill="${fillOf(sh.fill, sh.kind)}"/>`)
          break
        }
        case 'polygon':
          parts.push(`<polygon points="${sh.points.map((p) => corner(p)).map((p) => P(p.x, p.y)).join(' ')}" fill="${fillOf(sh.fill, sh.kind)}"/>`)
          break
        case 'circle': {
          const c = parseCell(sh.center)
          parts.push(`<circle cx="${(c.col + 0.5) * px}" cy="${(c.row + 0.5) * px}" r="${sh.radius * px}" fill="${fillOf(sh.fill, sh.kind)}"/>`)
          break
        }
        case 'line': {
          const wall = (sh.kind ?? 'wall') === 'wall'
          lines.push(`<polyline points="${sh.points.map((p) => corner(p)).map((p) => P(p.x, p.y)).join(' ')}" fill="none" stroke="${wall ? '#1a1a1a' : '#7a5a3a'}" stroke-width="${wall ? Math.max(2, (sh.width ?? 0.2) * px * 0.6) : 1.5}" stroke-linecap="square" stroke-linejoin="round"${wall ? '' : ' stroke-dasharray="3 2"'}/>`)
          break
        }
        case 'door': {
          const edges = openingEdges(sh)
          const e = { a: edges[0].a, b: edges[edges.length - 1].b }
          const col = sh.secret ? '#7a2a8a' : '#8a5a2a'
          const horiz = e.a.y === e.b.y
          const x = Math.min(e.a.x, e.b.x) * px
          const y = Math.min(e.a.y, e.b.y) * px
          const t = px * 0.28
          tops.push(
            horiz
              ? `<rect x="${x + 2}" y="${y - t / 2}" width="${(e.b.x - e.a.x) * px - 4}" height="${t}" fill="${sh.open ? '#fff' : col}" stroke="${col}" stroke-width="1.5"/>`
              : `<rect x="${x - t / 2}" y="${y + 2}" width="${t}" height="${(e.b.y - e.a.y) * px - 4}" fill="${sh.open ? '#fff' : col}" stroke="${col}" stroke-width="1.5"/>`
          )
          const mx = ((e.a.x + e.b.x) / 2) * px
          const my = ((e.a.y + e.b.y) / 2) * px
          if (sh.secret) tops.push(`<text x="${mx}" y="${my + 4}" font-size="${px * 0.5}" font-weight="bold" text-anchor="middle" fill="#fff" stroke="#7a2a8a" stroke-width="3" paint-order="stroke">S</text>`)
          if (sh.locked) tops.push(`<circle cx="${mx}" cy="${my}" r="${px * 0.12}" fill="#222"/>`)
          break
        }
        case 'window':
          for (const e of openingEdges(sh)) tops.push(`<path d="M${e.a.x * px} ${e.a.y * px}L${e.b.x * px} ${e.b.y * px}" stroke="#5aa0d0" stroke-width="${px * 0.14}"/>`)
          break
        case 'object': {
          const b = objectBox(sh)
          const stair = sh.what.startsWith('stairs') || sh.what === 'ladder' || sh.what === 'trapdoor'
          const blocks = ['pillar', 'statue', 'boulder', 'stalagmite', 'tree', 'pine', 'dead-tree', 'tent', 'bookcase', 'haystack', 'mast'].includes(sh.what)
          const round = ['tree', 'pine', 'dead-tree', 'bush', 'boulder', 'pillar', 'stalagmite', 'barrel', 'round-table', 'well', 'campfire', 'brazier', 'haystack', 'stump', 'fountain', 'mast', 'ship-wheel', 'rope-coil', 'post', 'lamp-post', 'cactus', 'dummy'].includes(sh.what)
          const fill = stair ? '#ffffff' : blocks ? '#3a4a3a' : '#8a7a62'
          const op = ['tree', 'pine', 'dead-tree'].includes(sh.what) ? 0.35 : 0.85
          if (round)
            parts.push(`<ellipse cx="${b.cx * px}" cy="${b.cy * px}" rx="${(b.w / 2) * px * 0.9}" ry="${(b.h / 2) * px * 0.9}" fill="${fill}" opacity="${op}"/>`)
          else
            parts.push(
              `<rect x="${(b.cx - b.w / 2) * px}" y="${(b.cy - b.h / 2) * px}" width="${b.w * px}" height="${b.h * px}" fill="${fill}" opacity="${op}" transform="rotate(${sh.rotate ?? 0} ${b.cx * px} ${b.cy * px})"${stair ? ' stroke="#222" stroke-width="1.5"' : ''}/>`
            )
          if (stair) tops.push(`<text x="${b.cx * px}" y="${b.cy * px + 5}" font-size="${px * 0.6}" text-anchor="middle" fill="#222">${sh.what === 'stairs-up' ? '▲' : sh.what === 'ladder' ? 'H' : '▼'}</text>`)
          break
        }
        case 'light': {
          const c = parseCell(sh.cell)
          tops.push(`<circle cx="${(c.col + 0.5) * px}" cy="${(c.row + 0.5) * px}" r="${px * 0.16}" fill="#ffcc33" stroke="#a66" stroke-width="1"/>`)
          break
        }
        case 'label': {
          const c = parseCell(sh.cell)
          tops.push(`<text x="${(c.col + 0.5) * px}" y="${(c.row + 0.5) * px}" font-size="${px * 0.5}" text-anchor="middle">${esc(sh.text)}</text>`)
          break
        }
      }
    } catch {
      // skip a bad shape
    }
  }
  // Grid.
  const grid: string[] = []
  for (let x = 1; x < cols; x++) grid.push(`M${x * px} 0V${H}`)
  for (let y = 1; y < rows; y++) grid.push(`M0 ${y * px}H${W}`)
  const nums = rooms.map((r) => {
    const a = parseCell(r.from)
    const b = parseCell(r.to)
    const cx = ((a.col + b.col + 1) / 2) * px
    const cy = ((a.row + b.row + 1) / 2) * px
    return `<text x="${cx}" y="${cy + px * 0.25}" font-size="${px * 0.75}" font-weight="bold" font-family="Georgia, serif" text-anchor="middle" fill="#b0201a" stroke="#fff" stroke-width="3" paint-order="stroke">${r.n}</text>`
  })
  const labels: string[] = []
  const col = (i: number): string => {
    let s = ''
    let n = i + 1
    while (n > 0) {
      const r = (n - 1) % 26
      s = String.fromCharCode(65 + r) + s
      n = Math.floor((n - 1) / 26)
    }
    return s
  }
  const M = 18
  for (let x = 0; x < cols; x++) labels.push(`<text x="${M + (x + 0.5) * px}" y="13" font-size="10" text-anchor="middle" fill="#555">${col(x)}</text>`)
  for (let y = 0; y < rows; y++) labels.push(`<text x="9" y="${M + (y + 0.5) * px + 3}" font-size="10" text-anchor="middle" fill="#555">${y + 1}</text>`)
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W + M}" height="${H + M}" viewBox="0 0 ${W + M} ${H + M}" font-family="Arial, sans-serif">` +
    `<rect width="${W + M}" height="${H + M}" fill="#fff"/>${labels.join('')}<g transform="translate(${M} ${M})">` +
    parts.join('') +
    `<path d="${grid.join('')}" stroke="#000" stroke-opacity="0.12" stroke-width="1"/>` +
    lines.join('') +
    tops.join('') +
    nums.join('') +
    `</g></svg>`
  )
}
