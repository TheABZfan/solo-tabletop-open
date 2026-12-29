import type { CardArt, CardPart } from './places'
import { damageOf } from './cardDamage'
import { rng } from './cardDraw'
import type { CardLook } from './cardLook'

/**
 * What the app itself sets out in a town (2026-12-23): a few signs, seats, tubs and braziers that suit how rich the
 * place is and who lives there. The more the GM has asked for, the fewer of these, so their picture stays theirs.
 */

type What = [part: CardPart['part'], style?: string, more?: Partial<CardPart>]

const SIGNS: Record<string, string[]> = {
  plain: ['tankard', 'bread', 'boot', 'shears', 'candle', 'key', 'cheese', 'needle'],
  city: ['tankard', 'bread', 'book', 'scales', 'boot', 'shears', 'key', 'hat'],
  harbour: ['fish', 'anchor', 'tankard', 'barrel', 'wheel', 'candle'],
  country: ['tree', 'horseshoe', 'tankard', 'bread', 'cheese'],
  military: ['sword', 'shield', 'anvil', 'tankard', 'boot'],
  scholarly: ['book', 'quill', 'scales', 'star', 'key'],
  holy: ['candle', 'sun', 'bread', 'lute', 'rose'],
  hunting: ['bow', 'horseshoe', 'tankard', 'boot', 'wolf'],
  arcane: ['potion', 'star', 'moon', 'eye', 'book'],
  shady: ['mask', 'skull', 'tankard', 'cat', 'key']
}

/** Things by the houses in a street, by how rich it is; then those that go with who lives there. */
const STREET: Record<string, What[]> = {
  poor: [['rubbish'], ['basket'], ['trough'], ['woodpile'], ['pet', 'cat'], ['barrow', 'handcart'], ['pottery'], ['grate']],
  plain: [['planter', 'tub'], ['seating', 'barrel'], ['hitching-post'], ['notice-board'], ['barrow', 'handcart'], ['pottery'], ['pet', 'dog'], ['woodpile'], ['trough'], ['basket'], ['kegs']],
  rich: [['planter', 'urn', { count: 2 }], ['planter', 'tree'], ['seating', 'round'], ['bollard', undefined, { count: 3 }], ['pump'], ['notice-board'], ['brazier', 'bowl'], ['planter', 'box']]
}
const SUITS: Partial<Record<string, What[]>> = {
  harbour: [['kegs'], ['pottery', 'amphora'], ['basket', 'fish'], ['anchor']],
  country: [['trough'], ['beehive'], ['hitching-post'], ['barrow', 'wheelbarrow'], ['planter', 'herbs']],
  military: [['brazier', 'cresset'], ['guard-house', 'post'], ['barricade']],
  scholarly: [['sundial'], ['planter', 'urn'], ['notice-board']],
  holy: [['shrine'], ['planter', 'urn'], ['brazier', 'tripod']],
  hunting: [['woodpile'], ['hitching-post'], ['brazier', 'basket']],
  arcane: [['crystal', 'lamp'], ['brazier', 'dragon'], ['planter', 'herbs']],
  shady: [['rubbish'], ['barricade'], ['brazier', 'basket'], ['pet', 'cat']]
}
const YARD: Record<string, What[]> = {
  poor: [['woodpile'], ['trough'], ['rubbish'], ['barrow', 'wheelbarrow'], ['basket']],
  plain: [['trough'], ['hitching-post'], ['woodpile'], ['pump'], ['barrow', 'wheelbarrow'], ['planter', 'tub'], ['dovecote'], ['seating', 'barrel']],
  rich: [['sundial'], ['planter', 'urn', { count: 2 }], ['seating', 'round'], ['carriage', 'coach'], ['planter', 'tree', { count: 2 }]]
}
const INDOORS: Partial<Record<string, What[]>> = {
  'tavern-inside': [['kegs', 'tapped'], ['seating', 'barrel'], ['pet', 'cat'], ['seating', 'game'], ['basket'], ['chair', 'stool']],
  hall: [['armour-stand', undefined, { count: 2 }], ['brazier', 'bowl', { count: 2 }], ['candelabra', 'iron', { count: 2 }], ['pet', 'dog']],
  'temple-inside': [['brazier', 'tripod', { count: 2 }], ['candelabra', 'gold', { count: 2 }], ['brazier', 'bowl', { count: 2 }]],
  'house-inside': [['chair', 'armchair'], ['basket'], ['pet', 'cat'], ['loom'], ['pottery']]
}
const BENCH: Partial<Record<string, What>> = { arcane: ['workbench', 'alchemist'], scholarly: ['curio', 'globe'], city: ['workbench', 'tailor'], country: ['pottery'], harbour: ['kegs'], military: ['armour-stand'], hunting: ['basket'] }

/** Up to `room` things for this place, in spots that keep to its sides. `there` is what already stands in it. */
export function dressParts(art: CardArt, look: CardLook, room: number, there: CardPart[] = []): CardPart[] {
  const layout = art.layout ?? 'blank'
  if (room <= 0 || damageOf(art)) return []
  const r = rng(look.seed ^ 0x1f83d9ab)
  const { wealth, flavour } = look
  const draw = <T>(list: T[]): T | undefined => list.splice(Math.floor(r() * list.length), 1)[0]
  const spots = (['front', 'middle', 'back'] as const).flatMap((depth) => (['left', 'right'] as const).map((side) => ({ side, depth })))
  const out: CardPart[] = []
  const put = (what: What | undefined, at = draw(spots)): void => {
    if (what && at && !out.some((x) => x.part === what[0] && x.part !== 'sign')) out.push({ part: what[0], ...at, ...(what[1] ? { style: what[1] } : {}), ...what[2] })
  }
  const few = (list: What[], n: number): void => {
    const left = [...list]
    for (let i = 0; i < n; i++) put(draw(left))
  }
  switch (layout) {
    case 'street': {
      const signs = [...(SIGNS[flavour ?? 'plain'] ?? SIGNS.plain)]
      // No sign behind a lamp post.
      const clear = spots.filter((at) => at.depth !== 'back' && !there.some((x) => x.part === 'lantern' && x.side === at.side && x.depth === at.depth))
      const first = draw(clear)
      const over = first?.side === 'left' ? 'right' : 'left'
      put(['sign', draw(signs)], first ?? { side: 'left', depth: 'back' })
      if (room > 2) put(['sign', draw(signs)], clear.find((at) => at.side === over) ?? { side: over, depth: 'back' })
      if (room > 2 && wealth !== 'poor' && flavour !== 'military' && r() < 0.6) put(['shopfront'], { side: over, depth: 'front' })
      few([...STREET[wealth], ...(SUITS[flavour ?? ''] ?? []), ...(SUITS[flavour ?? ''] ?? [])], Math.ceil(room / 2))
      if (room > 3 && r() < 0.35) out.push({ part: wealth === 'poor' ? 'washing-line' : 'bunting', depth: 'middle', side: 'centre' })
      break
    }
    case 'market':
      few([['barrow', 'handcart'], ['kegs'], ['pottery'], ['basket'], ['notice-board'], ...(SUITS[flavour ?? ''] ?? [])], Math.ceil(room / 2))
      if (room > 2 && wealth !== 'poor' && r() < 0.7) out.push({ part: 'bunting', depth: 'middle', side: 'centre' })
      break
    case 'courtyard':
      if (flavour === 'military') put(['guard-house', 'box'], { side: 'left', depth: 'back' })
      few(flavour === 'military' ? [['brazier', 'cresset', { count: 2 }], ['armour-stand'], ['trough'], ['barricade']] : YARD[wealth], Math.ceil(room / 2))
      break
    case 'gate':
      put(['guard-house', r() < 0.45 ? 'room' : r() < 0.5 ? 'turret' : 'room on top'], { side: r() < 0.5 ? 'left' : 'right', depth: 'back' })
      few([['brazier', 'basket', { count: 2 }], ['notice-board'], ['barricade'], ['trough'], ['brazier', 'cresset', { count: 2 }]], Math.ceil(room / 3))
      break
    case 'docks':
      few([['kegs'], ['pottery', 'amphora'], ['basket', 'fish'], ['bollard', undefined, { count: 3 }], ['anchor'], ['crane']], Math.ceil(room / 2))
      for (const x of out) if (x.side === 'left') x.side = 'right'
      break
    case 'shop-inside':
      put(BENCH[flavour ?? ''] ?? (r() < 0.5 ? ['basket'] : ['pottery']))
      break
    default:
      if (INDOORS[layout]) few(INDOORS[layout]!.filter(([part]) => wealth !== 'poor' || !['candelabra', 'armour-stand', 'loom'].includes(part)), layout === 'tavern-inside' ? Math.ceil(room / 2) : 1)
  }
  return out
}
