import { facing } from './cardTurn'
import { cropOf } from './cardField'
import { kindOf, planted, seasonOf, type Kind } from './cardTrees'
import type { Depth, Item, Setting, Side } from './cardTypes'
import type { CardArt, CardPart } from './places'

/** Laying out the country (2026-12-25): orchards in rows, fields that run from front to back, a gate in its fence, and what a place's name says is grown there. */

/** Layouts whose fields and orchards are all of one kind: a crop or an orchard with no place of its own says which. */
export const GROWING = new Set<string>(['vineyard', 'orchard', 'hop-garden', 'flower-fields'])

/** What grows here in the words of the place's name ("The Old Cherry Orchard in Blossom"), for `lookFromWords`. */
export type Named = CardArt & { grown?: string }

const PICKING = new Set<CardPart['part']>(['ladder', 'basket', 'barrow'])
const PICKED: Partial<Record<Kind, string>> = {
  apple: 'apples', pear: 'pears', cherry: 'cherries', plum: 'plums', peach: 'peaches', almond: 'almonds', olive: 'olives', orange: 'oranges', lemon: 'lemons', pomegranate: 'pomegranates', walnut: 'nuts', mulberry: 'mulberries', palm: 'dates'
}

/** The layout's own fields and orchards, grown as the name says; an orchard with no name for it has a kind of its own. */
export function growing(layout: string, parts: CardPart[], words = '', pick = 0): CardPart[] {
  if (!GROWING.has(layout)) return parts
  const season = seasonOf(words)
  const kind = kindOf(words.replace(/orchard/gi, '')) ?? (['apple', 'cherry', 'pear', 'plum', 'apple', 'peach'] as Kind[])[Math.floor(pick * 53) % 6]
  // Nobody picks what isn't ripe.
  const idle = season && season !== 'fruit' && season !== 'autumn' ? parts.filter((p) => !PICKING.has(p.part)) : parts
  return idle.map((p) => {
    if (layout === 'orchard' && PICKING.has(p.part)) return { ...p, style: `${/^\w+(?= fruit)/.exec(p.style ?? '')?.[0] ?? ''} ${PICKED[kind] ?? 'fruit'}`.trim() }
    if (p.part === 'orchard') {
      return { ...p, style: `${kind}${season ? ` ${season}` : ''}` }
    }
    if (p.part === 'pergola' && (season === 'bare' || season === 'autumn')) return { ...p, style: `${p.style} ${season}` }
    if (p.part !== 'crops') return p
    const said = words ? cropOf(words).kind : 'wheat'
    const crop = said === 'wheat' || said === 'fallow' || said === 'green' ? (p.style ?? 'vines') : said
    return { ...p, style: `${crop}${season === 'bare' || season === 'autumn' ? ` ${season}` : ''}` }
  })
}

const Z: Record<Depth, [number, number]> = { front: [6.6, 12.5], middle: [11, 20], back: [18, 33] }
const MOST = 32

/** The trees of an orchard, near ones first: rows that run away from us (or as `facing` says), open down the middle. */
export function plantOrchard(set: Setting, p: CardPart, own: number, side: Side, depth: Depth, r: () => number): Item[] {
  const tree: CardPart = { ...p, part: 'tree', count: undefined, arrange: undefined, facing: undefined, style: planted(p)!.kind + (p.style ? ` ${p.style}` : '') }
  const { q } = planted(p)!
  const turn = facing(p) ?? 0
  const [cs, sn] = [Math.cos(turn), Math.sin(turn)]
  const [z0, z1] = p.depth ? Z[p.depth] : [Math.max(6.6, q.high * 1.25), 33]
  const all = !p.side
  const spots: [number, number][] = []
  for (let i = -9; i <= 8; i++)
    for (let j = -4; j < 12; j++) {
      const [a, b] = [(i + 0.5) * q.apart + Math.sign(i + 0.5) * 0.5, j * q.apart * 0.98 - 7]
      const X = a * cs - b * sn + (r() - 0.5) * 0.5
      const z = 14 + a * sn + b * cs + (r() - 0.5) * 0.5
      const wide = Math.min(18, (500 / set.cam.F) * z * 1.02)
      const there = all ? Math.abs(X) < wide : side === 'centre' ? Math.abs(X) < Math.max(q.apart * 1.1, wide * 0.4) : (side === 'left' ? -X : X) > 1.2 && Math.abs(X) < wide
      if (there && z > z0 && z < z1) spots.push([X, z])
    }
  spots.sort((a, b) => a[1] - b[1])
  return spots.slice(0, Math.min(MOST, p.count ?? MOST)).map(([X, z]) => ({ p: tree, own, side: X < -z * 0.36 ? 'left' : X > z * 0.36 ? 'right' : 'centre', depth: z < 9.8 ? 'front' : z < 17.5 ? 'middle' : 'back', X, z, on: 'none', span: [0, 0], planted: true }))
}
