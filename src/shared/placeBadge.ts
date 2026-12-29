import { LabelRoom, rect, roundMark, textWidth } from './mapLabels'
import type { MapPlaceView, RegionMapView } from './places'

/**
 * The round markers for places the GM adds to a map that is a picture: they stand out from what is printed on it, and
 * stay the same size however far the player zooms. Solid once they have been there, dashed when they have only heard of it.
 */

const RED = '#7d2a1a'
const PALE = '#f3e6c8'
const HOUSE = 'M-8,7 L-8,-2 L0,-9 L8,-2 L8,7 Z M-2,7 L-2,1 L2,1 L2,7'

/** Line drawings, about 18 across, centred on 0,0. */
const GLYPH: Record<NonNullable<MapPlaceView['mark']>, string> = {
  city: 'M-9,7 L-9,-3 L-4,-3 L-4,-8 L1,-8 L1,-1 L4,-1 L4,-5 L9,-5 L9,7 Z',
  town: 'M-9,7 L-9,-1 L-4,-6 L1,-1 L1,7 Z M1,7 L1,0 L5,-4 L9,0 L9,7 Z',
  village: HOUSE,
  house: HOUSE,
  inn: 'M-7,-4 L3,-4 L3,8 L-7,8 Z M3,-1 L8,-1 L8,5 L3,5 M-7,-4 Q-7,-8 -3,-7 Q0,-10 3,-6 L3,-4 M-4,0 L-4,5 M0,0 L0,5',
  keep: 'M-7,8 L-7,-8 L-4,-8 L-4,-5 L-1.5,-5 L-1.5,-8 L1.5,-8 L1.5,-5 L4,-5 L4,-8 L7,-8 L7,8 Z M-2,8 L-2,3 L2,3 L2,8',
  castle: 'M-9,8 L-9,-7 L-5,-7 L-5,-2 L5,-2 L5,-7 L9,-7 L9,8 Z M-2.5,8 L-2.5,4 Q0,1 2.5,4 L2.5,8',
  tower: 'M-4,8 L-4,-3 L4,-3 L4,8 Z M-6,-3 L0,-10 L6,-3 Z M0,1 L0,4',
  ruin: 'M-8,7 L-8,-6 L-5,-8 L-4,-1 L-1,-3 L0,7 Z M3,7 L3,-3 L6,-5 L8,7 Z',
  temple: 'M-9,-3 L0,-9 L9,-3 Z M-6,-3 L-6,6 M0,-3 L0,6 M6,-3 L6,6 M-9,7 L9,7',
  shrine: 'M0,-9 L0,8 M-5,-4 L5,-4 M-5,8 L5,8',
  camp: 'M-9,7 L0,-8 L9,7 Z M-3,7 L0,1 L3,7',
  cave: 'M-9,7 Q-8,-8 0,-8 Q8,-8 9,7 Z M-4,7 Q-4,-1 0,-1 Q4,-1 4,7',
  port: 'M0,-6 L0,8 M-8,2 Q-6,8 0,8 Q6,8 8,2 M-4,-3 L4,-3 M0,-6 A2,2 0 1 1 0.1,-6',
  bridge: 'M-9,2 Q0,-8 9,2 M-9,6 Q0,-3 9,6 M-5,-1 L-5,3 M0,-3 L0,1 M5,-1 L5,3',
  gate: 'M-8,8 L-8,-7 L8,-7 L8,8 M-4,8 L-4,0 Q0,-5 4,0 L4,8 M0,-2 L0,8',
  market: 'M-8,-2 L-6,-7 L6,-7 L8,-2 Z M-6,-2 L-6,7 M6,-2 L6,7 M-6,3 L6,3',
  landmark: 'M0,-9 L2.4,-3 L8.6,-2.8 L3.8,1.2 L5.4,7.4 L0,3.8 L-5.4,7.4 L-3.8,1.2 L-8.6,-2.8 L-2.4,-3 Z'
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const f = (n: number): string => (Math.round(n * 100) / 100).toString()

/** The party marker's size: about 32 pixels tall. */
export const PIN = 0.9

/** Which places are markers rather than part of the map. */
export const isBadge = (m: Pick<RegionMapView, 'image'>, p: Pick<MapPlaceView, 'drawn'>): boolean => !!m.image && !p.drawn

/** All the markers. `scale`: drawing units a mile; `u`: drawing units a pixel on the screen; `picked`: the open one. */
export function placeBadges(m: RegionMapView, scale: number, u: number, picked?: string | null): string {
  const own = m.places.filter((p) => isBadge(m, p))
  const room = new LabelRoom(m.width * scale, m.height * scale, 0)
  const size = 14 * u
  const R = 17 * u
  for (const p of own) room.block(rect(p.x * scale - R, p.y * scale - R, p.x * scale + R, p.y * scale + R))
  for (const p of m.places) if (p.drawn) room.avoid(rect(p.x * scale - 8 * u, p.y * scale - 8 * u, p.x * scale + 8 * u, p.y * scale + 8 * u))
  // The party's marker stands over the place it is at: no name goes behind it.
  if (m.party) room.block(rect(m.party.x * scale - 11 * u, m.party.y * scale - 52 * u, m.party.x * scale + 11 * u, m.party.y * scale))
  // The open one on top.
  return [...own]
    .sort((a, b) => Number(a.id === picked) - Number(b.id === picked))
    .map((p) => {
      const [x, y] = [p.x * scale, p.y * scale]
      const at = room.take(roundMark(x, y, R, R, R, size), textWidth(p.name, size) * 1.08, size)
      const ink = p.visited ? PALE : RED
      return (
        `<g class="place-badge${p.visited ? ' visited' : ''}" data-place="${esc(p.id)}">` +
        `<g transform="translate(${f(x)},${f(y)}) scale(${u})">` +
        (p.id === picked ? '<circle r="21" fill="none" stroke="#d9ae4a" stroke-width="4"/>' : '') +
        `<circle r="16" fill="${p.visited ? RED : PALE}" stroke="${p.visited ? '#e7c26a' : RED}" stroke-width="2.5"${p.visited ? '' : ' stroke-dasharray="4 3"'}/>` +
        `<path d="${GLYPH[p.mark ?? 'landmark']}" fill="none" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></g>` +
        `<text x="${f(at.x)}" y="${f(at.y)}" text-anchor="${at.anchor ?? 'middle'}" font-family="Palatino Linotype, Book Antiqua, Georgia, serif" font-size="${f(size)}" font-weight="bold" stroke="#efe2c0" stroke-width="${f(size * 0.28)}" stroke-linejoin="round" paint-order="stroke" fill="#5a1c10">${esc(p.name)}</text></g>`
      )
    })
    .join('')
}
