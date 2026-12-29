import { CARD_H, CARD_W, P, clamp, f, flat, mix, raw, shade, type Ctx, type Pt } from './cardDraw'
import { blades } from './cardLand'
import { LANDMARKS } from './landmarks'
import { paintAll, paintOf, type Landmark, type Paint } from './landmarks/kit'
import type { Setting } from './cardTypes'
import { INDOOR_LAYOUTS, type CardArt, type CardPart, type Damage } from './places'

/**
 * The famous places of the player's worlds, each drawn by hand from one spot (2026-12-27, layout `landmark`): their great cities
 * seen whole, and what stands inside them. Each has a file in landmarks/; the ground in front is real, a few metres deep,
 * so that the GM's things and a crowd can stand there.
 */

/** The landmark a recipe asks for, if there is one. */
export const landmarkFor = (art: CardArt): Landmark | undefined => LANDMARKS[(art.place ?? '').trim().toLowerCase()]

/** Open country, where a card may well be about looking at a city from afar. */
const OUTLOOKS = new Set(['blank', 'pass', 'fields', 'shore', 'camp', 'bridge', 'forest-clearing', 'village-green', 'vineyard', 'orchard', 'pasture'])
const AFAR = /\b(?:view|overlook\w*|look(?:s|ing)? (?:down|over|out|toward\w*)|skyline|panorama|below|in the distance|far off|on the horizon|first sight|the whole (?:city|of)|spread(?:s|ing)? out)\b/i

/** A line for the GM about the landmarks of this campaign's own world: that one fits this card, or that the one asked for is not there. */
export function landmarkHint(world: string | null | undefined, card: { name: string; subtitle?: string; mood?: string; art?: CardArt }): string {
  const art = card.art ?? {}
  const layout = art.layout ?? 'blank'
  const ours = Object.entries(LANDMARKS).filter(([, v]) => v.world.toLowerCase() === (world ?? '').trim().toLowerCase())
  if (layout === 'landmark') {
    const it = landmarkFor(art)
    if (ours.some(([, v]) => v === it)) return ''
    return ours.length
      ? `This world has no landmark "${art.place ?? ''}", so only open country is drawn. It has: ${ours.map(([id, v]) => `${id} (${v.name})`).join(', ')}.`
      : 'This world has no landmarks drawn for it, so only open country is drawn. Pick another layout.'
  }
  const words = [card.name, card.subtitle, card.mood].filter(Boolean).join('. ')
  const inside = INDOOR_LAYOUTS.includes(layout)
  const fits = ours.filter(([, v]) => (v.whole ? OUTLOOKS.has(layout) && (v.spot.test(words) || (v.whole.test(words) && AFAR.test(words))) : (!inside || v.indoors) && v.spot.test(card.name)))
  if (!fits.length) return ''
  return `There is a picture made for this very place. If the card shows it as seen from there, use art ${fits.map(([id, v]) => `{"layout": "landmark", "place": "${id}"} (${v.name}, from ${v.from})`).join(' or ')}. Its buildings and ground are drawn already; add only crowd and a few small things.${fits.some(([, v]) => v.seats) ? ' Its `crowd` fills the seats; whoever is down on the ground is a `crowd` part.' : ''}`
}

/** Too great for a strip of ground on a height, or part of the view already. */
const NOT_HERE = new Set<CardPart['part']>(['hills', 'mountains', 'building', 'tower', 'tree', 'orchard', 'crops', 'water', 'road', 'bridge', 'knoll', 'wall', 'cliff', 'cave', 'boat', 'windmill', 'barn', 'watermill', 'gatehouse', 'ditch', 'ground', 'kiln', 'chimney', 'pergola', 'crane', 'overpass', 'smoke'])
export const fitsView = (p: CardPart): boolean => !NOT_HERE.has(p.part)

const HARM: Partial<Record<Damage, number>> = { burning: 0.12, burnt: 0.45, 'burnt-long-ago': 0.3, damaged: 0.18, destroyed: 0.7, ruined: 0.5 }

/** The place, painted over the sky. Returns the paint, for what stands in front. */
export function paintLandmark(c: Ctx, set: Setting, crowd: CardArt['crowd'] = 'none'): Paint {
  const view = set.view!
  const V = paintOf(c, view.seed, { harm: (set.damage && HARM[set.damage]) || 0, burning: set.damage === 'burning', indoors: view.indoors, people: { none: 0, thin: 0.14, busy: 0.62, packed: 0.95 }[crowd] })
  const own = c.r
  c.r = V.r
  view.paint(V)
  paintAll(V)
  c.r = own
  return V
}

/** The brow of a height at our feet (where a landmark has one), its edge, the road that goes over it, and what the view has standing there. */
export function paintFront(c: Ctx, set: Setting, V: Paint): void {
  const view = set.view!
  if (view.crest) paintCrest(c, view.edge, view.crest, V.snow)
  const own = c.r
  c.r = V.r
  // The ground before us darkens by itself at night.
  view.front?.({ ...V, col: (hex, d, face) => V.col(hex, d, face, true) })
  c.r = own
}

function paintCrest(c: Ctx, edge: number, { ground, road, tufts: many = 150 }: NonNullable<Landmark['crest']>, snow: boolean): void {
  const grass = snow ? '#e4e9f1' : ground
  const brow = (X: number): number => edge + Math.sin(X * 0.7) * 0.18 + Math.sin(X * 1.9 + 1) * 0.08
  const line: Pt[] = Array.from({ length: 41 }, (_, i): Pt => { const X = -10 + i * 0.5; return P(c, X, 0, brow(X)) })
  const ink = shade(grass, 0.45)
  raw(c, `<linearGradient id="crest${c.id}" gradientUnits="userSpaceOnUse" x1="0" y1="${f(line[20][1] - 4)}" x2="0" y2="${CARD_H}"><stop offset="0" stop-color="${mix(grass, c.haze, 0.18)}"/><stop offset="0.35" stop-color="${grass}"/><stop offset="1" stop-color="${shade(grass, 0.72)}"/></linearGradient>`)
  flat(c, [...line, [CARD_W + 10, CARD_H + 5], [-10, CARD_H + 5]], `url(#crest${c.id})`, ` stroke="${ink}" stroke-width="1.4"`)
  // The road, worn, over the edge and out of sight.
  const { col, near, far, half } = road
  const earth = snow ? mix(col, '#dfe4ec', 0.75) : col
  const at = (t: number, e: number): Pt => { const z = 5 + (edge + 0.02 - 5) * t; const X = near + (far - near) * t ** 1.4; return P(c, X + e * half * (1 + Math.sin(t * 9 + e) * 0.05), 0, t === 1 ? brow(X + e * half) : z) }
  const ts = Array.from({ length: 13 }, (_, i) => i / 12)
  const lip: Pt[] = Array.from({ length: 9 }, (_, i): Pt => { const X = far - half + (i / 8) * 2 * half; const [x, y] = P(c, X, 0, brow(X)); return [x, y + 0.5] })
  flat(c, [...ts.map((t) => at(t, -1)), ...lip, ...ts.map((t) => at(t, 1)).reverse()], earth, ` stroke="${shade(earth, 0.6)}" stroke-width="1.3"`)
  for (const e of [-0.42, 0.42]) raw(c, `<path d="M${ts.map((t) => at(t, e).map(f).join(',')).join('L')}" fill="none" stroke="${shade(earth, 0.78)}" stroke-width="3.2" opacity="0.45"/>`)
  for (let i = 0; i < 30; i++) {
    const [x, y] = at(c.r(), (c.r() - 0.5) * 1.7)
    raw(c, `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(2 + c.r() * 4)}" ry="${f(0.9 + c.r() * 1.2)}" fill="${shade(earth, c.r() < 0.5 ? 0.74 : 1.18)}" opacity="0.7"/>`)
  }
  const tufts = Array.from({ length: many }, (): [number, number] => { const z = 5.3 + c.r() * (edge - 5.3); return [(c.r() - 0.5) * 2.5 * z, z] }).sort((a, b) => b[1] - a[1])
  for (const [X, z] of tufts) {
    const t = clamp((z - 5) / (edge - 5), 0, 1)
    if (Math.abs(X - (near + (far - near) * t ** 1.4)) < half + 0.12) continue
    raw(c, blades(c, X, z, 0.07 + c.r() * 0.13, snow ? '#a8a890' : c.r() < 0.55 ? shade(grass, 0.62) : mix(grass, '#e8e08a', 0.35)))
  }
}
