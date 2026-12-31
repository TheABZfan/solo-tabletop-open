import type { CardAir, CardArt, CardFlavour, CardHouses, CardPart, CardWealth } from './places'
import { houseColours } from './cardHouses'
import { GROWING, growing, type Named } from './cardFarm'
import { sizeInWords } from './cardSize'
import { ROOFS, WALLS, mix, rng } from './cardDraw'

/**
 * What makes one place differ from the next of its kind (2026-12-22): how rich it is, what sort of people it serves,
 * and its own arrangement of the layout's things. All of it comes from the recipe and the card's own seed, never from
 * the time or the weather, so a place stays itself.
 */

/** Things hung from the beams of a room. */
export type Hanging = 'ham' | 'herbs' | 'onions' | 'pan' | 'net' | 'chandelier'
/** Things on the bare stretches of a room's walls. */
export type Decor = 'antlers' | 'painting' | 'tapestry' | 'shields' | 'chart' | 'wheel' | 'sunburst' | 'horseshoe' | 'pegs' | 'books'

export interface CardLook {
  wealth: CardWealth
  flavour?: CardFlavour
  /** Seeds everything the place keeps for good. */
  seed: number
  /** Which of the layout's arrangements, 0..1, and whether it is seen the other way round. */
  pick: number
  mirror: boolean
  /** Room and street sizes, times the layout's own. */
  wide: number
  deep: number
  /** Room walls. */
  walls: string
  wallKind?: 'plaster' | 'planks' | 'stone'
  panel: boolean
  timber: boolean
  /** Bare patches in the plaster. */
  patchy: number
  hang: Hanging[]
  decor: Decor[]
  /** How houses are built here. */
  houses: CardHouses
  /** The words of its name that say what grows here. */
  grown?: string
  /** House fronts and roofs in a street or in the open. */
  fronts: string[]
  roofs: string[]
}

const FRONTS: Partial<Record<CardFlavour, [string[], string[]]>> = {
  harbour: [
    ['#d9d4c4', '#a9b8bc', '#c7b89a', '#8fa3a8', '#e2ddcf'],
    ['#4e5a64', '#6a5a4a', '#5a4a40']
  ],
  country: [
    ['#e2d2b0', '#d8c09a', '#cdb48c', '#ddd0b4'],
    ['#a88c50', '#9a7e46', '#b09858', '#8a6e40']
  ],
  military: [
    ['#a8a294', '#9a9488', '#b4ab98'],
    ['#5a5450', '#4e4a4c', '#645a50']
  ],
  scholarly: [
    ['#d8cfb8', '#c8c0aa', '#cdbf9e'],
    ['#4a5668', '#56606c', '#5e5648']
  ],
  holy: [
    ['#ddd6c4', '#d0c8b4', '#c8bea6'],
    ['#8a5a3a', '#5c6470', '#6e5640']
  ],
  hunting: [
    ['#8a6a48', '#9a7850', '#7a5c40'],
    ['#5a4a34', '#6a5a3a', '#4e4434']
  ],
  arcane: [
    ['#b8aec0', '#a8a4b4', '#c8bcb0'],
    ['#4a4068', '#56486e', '#3e5060']
  ],
  shady: [
    ['#8a8070', '#7a7060', '#968a74'],
    ['#4a4038', '#544840', '#3e3a3a']
  ]
}

const HANG: Record<CardFlavour, Hanging[]> = {
  harbour: ['net', 'onions'],
  country: ['ham', 'herbs', 'onions', 'pan'],
  city: ['pan', 'onions'],
  military: [],
  scholarly: ['herbs'],
  holy: [],
  hunting: ['ham', 'herbs'],
  arcane: ['herbs', 'herbs', 'pan'],
  shady: ['onions']
}

const DECOR: Record<CardFlavour, Decor[]> = {
  harbour: ['wheel', 'chart', 'pegs'],
  country: ['horseshoe', 'pegs', 'painting'],
  city: ['painting', 'pegs', 'chart'],
  military: ['shields', 'chart', 'shields'],
  scholarly: ['chart', 'books', 'painting'],
  holy: ['sunburst', 'tapestry'],
  hunting: ['antlers', 'pegs', 'antlers'],
  arcane: ['chart', 'books', 'sunburst'],
  shady: ['pegs', 'horseshoe']
}

/** Words that say what sort of place it is when the recipe doesn't (cards made before these words existed). */
const WEALTH_WORDS: [CardWealth, RegExp][] = [
  ['poor', /\b(poor|poorest|shabby|squalid|slums?|dive|hovel|shack|shanty|run-?down|ramshackle|derelict|dingy|filthy|beggars?|flophouse|tumbledown|crumbling|mean little)\b/i],
  [
    'rich',
    /\b(rich|wealthy|grand|gilded|noble|noble's|royal|palace|palatial|mansion|manor|opulent|luxur\w+|lavish|fine|finest|elegant|merchant prince|duke's|count's|countess|baron's|lord's|lady's)\b/i
  ]
]
const FLAVOUR_WORDS: [CardFlavour, RegExp][] = [
  ['harbour', /\b(harbou?r|dock\w*|quay\w*|wharf|sailors?|sailor's|sailors'|fish\w*|seafarers?|port|anchor|mermaid|ferry\w*|ship\w*|gulls?)\b/i],
  ['military', /\b(barracks|garrison|guard\w*|armou?ry|fort\w*|keep|soldiers?|mercenar\w+|company|watch ?house|headquarters)\b/i],
  ['scholarly', /\b(library|archive\w*|school|college|university|scholars?|scribes?|study|bookshop|books?|map ?maker\w*)\b/i],
  ['arcane', /\b(wizard\w*|mage\w*|arcane|alchem\w+|apothecary|potions?|enchant\w+|witch\w*|sorcer\w+|astrologer\w*)\b/i],
  ['holy', /\b(temple|chapel|shrine|abbey|monastery|priory|church|cathedral|cloister)\b/i],
  ['hunting', /\b(hunt\w*|lodge|trapper\w*|stag|antlers?|forester\w*|woodcutter\w*|tanner\w*|furrier\w*)\b/i],
  ['shady', /\b(thieves|thief|smuggler\w*|cutthroats?|black market|den|fence's|gambling)\b/i],
  ['country', /\b(farm\w*|village|hamlet|mill|miller\w*|barn|country|crossroads|wayside|coaching|plough|sheaf)\b/i],
  ['city', /\b(city|town|guild\w*|merchants?|counting ?house|bank|high street|old quarter)\b/i]
]

const AIR_WORDS: [CardAir, RegExp][] = [
  ['smoky', /\b(smelter\w*|foundry|foundries|furnaces?|smok\w+|burning|burnt|ash(?:en|es)?|cinders?|volcan\w+)\b/i],
  ['dusty', /\b(deserts?|dust\w*|dunes?|badlands|wastes?|quarry)\b/i],
  ['wild', /\b(wilds?|wilderness|tundra|glacier|moors?|peaks?|summit)\b/i]
]

/** Layouts that are rooms. */
export const ROOMS = new Set<string>(['tavern-inside', 'shop-inside', 'temple-inside', 'hall', 'house-inside', 'cellar', 'cave-inside'])

/** The recipe with a wealth, a flavour, a size and the air read from the place's name where the GM gave none. */
export function lookFromWords(art: CardArt, words: string): CardArt {
  const wealth = art.wealth ?? WEALTH_WORDS.find(([, re]) => re.test(words))?.[0]
  const flavour = art.flavour ?? FLAVOUR_WORDS.find(([, re]) => re.test(words))?.[0]
  const air = art.air ?? AIR_WORDS.find(([, re]) => re.test(words))?.[0]
  const grown = GROWING.has(art.layout ?? '') ? { grown: words } : {}
  // Only what the name says of a room; a place without a word of its size keeps the one it has.
  const size = art.size ?? (ROOMS.has(art.layout ?? '') ? sizeInWords(words) : undefined)
  return { ...art, ...grown, ...(size ? { size } : {}), ...(wealth ? { wealth } : {}), ...(flavour ? { flavour } : {}), ...(air ? { air } : {}) }
}

export function cardLook(art: CardArt, seed: number): CardLook {
  const r = rng(seed ^ 0x3c6ef372)
  const one = <T>(list: readonly T[]): T => list[Math.floor(r() * list.length)]
  // Every number is drawn whatever the recipe says, so a changed word changes only what it is about.
  const roll = { pick: r(), mirror: r(), wide: r(), deep: r(), timber: r(), patchy: r(), first: r(), second: r() }
  const plaster = one(['#c49a6a', '#cfae7c', '#b88e62', '#c8b08a', '#d2b88e'])
  const board = one(['#a8784a', '#9a6c42', '#b48656'])
  const painted = one(['#7a3a34', '#45604e', '#4c5a74', '#c9b489', '#6a4a5a'])
  const layout = art.layout ?? 'blank'
  const wealth = art.wealth ?? 'plain'
  const flavour = art.flavour
  const homely = layout === 'tavern-inside' || layout === 'house-inside'
  const beamed = homely || layout === 'shop-inside'
  const houses = art.houses ?? 'timber'
  const [fronts, roofs] = houses !== 'timber' ? houseColours(houses) : ((flavour && FRONTS[flavour]) ?? [WALLS, ROOFS])

  let wallKind: CardLook['wallKind']
  let walls = layout === 'shop-inside' ? board : plaster
  if (beamed) {
    if (flavour === 'military') [wallKind, walls] = ['stone', '#a49c8c']
    else if (wealth === 'rich') [wallKind, walls] = ['plaster', flavour === 'scholarly' ? '#8a7a5a' : painted]
    else if (flavour === 'hunting') [wallKind, walls] = ['planks', '#8a6238']
    else if (flavour === 'harbour') [wallKind, walls] = ['planks', wealth === 'poor' ? '#7e7462' : '#8e9a98']
    else if (flavour === 'arcane') [wallKind, walls] = ['plaster', '#7a7088']
    if (wealth === 'poor') walls = mix(walls, '#6a5a44', 0.35)
  }

  const hangFrom = flavour ? HANG[flavour] : homely ? (['ham', 'herbs', 'onions', 'pan'] as Hanging[]) : []
  const hang: Hanging[] =
    wealth === 'rich'
      ? beamed || layout === 'hall'
        ? ['chandelier']
        : []
      : beamed
        ? hangFrom.filter((_, i) => i !== Math.floor(roll.first * 4)).slice(0, wealth === 'poor' ? 2 : 3)
        : []
  const decorFrom: Decor[] = flavour ? DECOR[flavour] : ['pegs', 'horseshoe', 'painting']
  const start = Math.floor(roll.second * decorFrom.length)
  const turned = [...decorFrom.slice(start), ...decorFrom.slice(0, start)]
  const decor: Decor[] =
    layout === 'hall'
      ? [flavour === 'hunting' ? 'antlers' : 'shields', ...(wealth === 'poor' ? [] : (['tapestry'] as Decor[]))]
      : !beamed
        ? []
        : wealth === 'poor'
          ? turned.slice(0, 1)
          : wealth === 'rich'
            ? [...turned.slice(0, 2), one(['painting', 'tapestry'] as Decor[])]
            : turned.slice(0, 2)

  return {
    wealth,
    ...(flavour ? { flavour } : {}),
    seed,
    pick: roll.pick,
    mirror: roll.mirror < 0.5,
    wide: (0.92 + roll.wide * 0.18) * (wealth === 'poor' ? 0.88 : wealth === 'rich' ? 1.08 : 1),
    deep: (0.95 + roll.deep * 0.12) * (wealth === 'poor' ? 0.94 : wealth === 'rich' ? 1.05 : 1),
    walls,
    ...(wallKind ? { wallKind } : {}),
    panel: beamed && wealth === 'rich',
    timber: beamed && wealth !== 'rich' && wallKind !== 'stone' && wallKind !== 'planks' && layout !== 'shop-inside' && roll.timber < 0.6,
    patchy: wealth === 'poor' ? 4 + Math.floor(roll.patchy * 3) : wealth === 'rich' ? 0 : Math.floor(roll.patchy * 3),
    hang,
    decor,
    houses,
    ...((art as Named).grown ? { grown: (art as Named).grown } : {}),
    fronts: wealth === 'poor' ? fronts.map((w) => mix(w, '#7a6c58', 0.4)) : fronts,
    roofs
  }
}

// ---------------------------------------------------------------- arrangements

type L = CardPart[]
const p = (part: CardPart['part'], side: CardPart['side'], depth: CardPart['depth'], more: Partial<CardPart> = {}): CardPart => ({ part, side, depth, ...more })

/** The layout's own things, in a few arrangements each. The GM's parts of a kind replace these. */
/** A home the GM says nothing about still has someone living in it. */
const FURNISHED: L[] = [
  [p('bed', 'left', 'middle'), p('hearth', 'right', 'back'), p('table', 'centre', 'middle')],
  [p('hearth', 'left', 'middle'), p('table', 'right', 'middle'), p('shelf', 'right', 'back', { style: 'goods' }), p('chest', 'left', 'front')],
  [p('bed', 'right', 'back'), p('chest', 'right', 'front'), p('hearth', 'left', 'back'), p('table', 'left', 'front')]
]

const ARRANGEMENTS: Partial<Record<NonNullable<CardArt['layout']>, L[]>> = {
  street: [
    [p('lantern', 'left', 'front'), p('lantern', 'right', 'middle'), p('barrel', 'right', 'front'), p('crate', 'left', 'middle')],
    [p('lantern', 'right', 'front'), p('lantern', 'left', 'back'), p('cart', 'right', 'middle'), p('sacks', 'left', 'front')],
    [p('lantern', 'left', 'middle'), p('lantern', 'right', 'back'), p('bench', 'left', 'front'), p('barrel', 'right', 'middle', { count: 2 })],
    [p('lantern', 'right', 'middle'), p('well', 'centre', 'back'), p('crate', 'right', 'front'), p('barrel', 'left', 'middle')]
  ],
  market: (['fountain', 'well', 'statue'] as const).map((middle, i) => {
    const cloth = ['#b83a2a', '#c8902a', '#3a7a3a', '#2a5a8a', '#7a3a6a']
    return [
      p(middle, 'centre', 'middle'),
      ...(['left', 'right'] as const).flatMap((side, s) =>
        (['front', 'middle', 'back'] as const).map((depth, d) => p('stall', side, depth, { color: cloth[(i * 2 + s * 3 + d) % 5] }))
      ),
      p('banner', 'centre', 'back'),
      ...(i ? [p('sacks', 'centre', 'front'), p('crate', 'centre', 'back')] : [])
    ]
  }),
  courtyard: [
    [p('well', 'left', 'middle'), p('lantern', 'right', 'middle'), p('barrel', 'right', 'front', { count: 2 }), p('bench', 'left', 'back')],
    [p('tree', 'right', 'middle', { style: 'round' }), p('bench', 'right', 'front'), p('lantern', 'left', 'middle'), p('cart', 'left', 'back')],
    [p('lantern', 'left', 'back'), p('lantern', 'right', 'middle'), p('crate', 'left', 'middle', { count: 2 }), p('cart', 'centre', 'back'), p('sacks', 'right', 'front')]
  ],
  gate: [
    [p('lantern', 'left', 'middle'), p('cart', 'right', 'middle')],
    [p('lantern', 'right', 'middle'), p('barrel', 'left', 'front', { count: 2 }), p('crate', 'right', 'back')],
    [p('lantern', 'left', 'back'), p('lantern', 'right', 'back'), p('bench', 'left', 'middle'), p('sacks', 'right', 'front')]
  ],
  docks: [
    [
      p('boat', 'left', 'front'),
      p('boat', 'left', 'back'),
      p('crate', 'right', 'front', { count: 2 }),
      p('barrel', 'centre', 'middle', { count: 2 }),
      p('lantern', 'right', 'middle')
    ],
    [
      p('boat', 'left', 'middle'),
      p('rack', 'right', 'front', { style: 'nets' }),
      p('barrel', 'right', 'middle', { count: 3 }),
      p('lantern', 'right', 'back'),
      p('crate', 'centre', 'back')
    ],
    [
      p('boat', 'left', 'front', { style: 'rowing' }),
      p('boat', 'left', 'back'),
      p('sacks', 'right', 'front', { count: 6 }),
      p('cart', 'right', 'middle'),
      p('lantern', 'centre', 'back')
    ]
  ],
  'tavern-inside': [
    [
      p('hearth', 'left', 'back'),
      p('window', 'right', 'middle'),
      p('door', 'centre', 'back'),
      p('shelf', 'centre', 'back', { style: 'bottles' }),
      p('counter', 'right', 'back'),
      p('table', 'left', 'front'),
      p('table', 'centre', 'middle'),
      p('barrel', 'left', 'middle', { count: 2 }),
      p('lantern', 'centre', 'front', { lit: true }),
      p('lantern', 'right', 'back', { lit: true })
    ],
    [
      p('shelf', 'centre', 'back', { style: 'bottles' }),
      p('counter', 'centre', 'back'),
      p('hearth', 'right', 'middle'),
      p('window', 'left', 'middle'),
      p('window', 'left', 'front'),
      p('door', 'left', 'back'),
      p('table', 'left', 'middle'),
      p('table', 'right', 'front'),
      p('barrel', 'right', 'back', { count: 3 }),
      p('lantern', 'left', 'front', { lit: true }),
      p('lantern', 'centre', 'back', { lit: true })
    ],
    [
      p('hearth', 'centre', 'back'),
      p('stairs', 'right', 'back'),
      p('counter', 'left', 'back'),
      p('shelf', 'left', 'back', { style: 'bottles' }),
      p('window', 'left', 'front'),
      p('table', 'centre', 'middle'),
      p('table', 'right', 'front'),
      p('barrel', 'left', 'front'),
      p('lantern', 'right', 'middle', { lit: true }),
      p('lantern', 'left', 'middle', { lit: true })
    ],
    [
      p('window', 'centre', 'back', { count: 2 }),
      p('hearth', 'left', 'middle'),
      p('counter', 'right', 'middle'),
      p('shelf', 'right', 'middle', { style: 'bottles' }),
      p('door', 'right', 'back'),
      p('table', 'centre', 'back'),
      p('table', 'centre', 'middle'),
      p('table', 'left', 'front'),
      p('barrel', 'right', 'back', { count: 2 }),
      p('lantern', 'centre', 'front', { lit: true })
    ]
  ],
  'shop-inside': [
    [
      p('shelf', 'left', 'middle', { style: 'goods' }),
      p('shelf', 'centre', 'back', { style: 'goods' }),
      p('rack', 'right', 'middle', { style: 'weapons' }),
      p('window', 'right', 'front'),
      p('counter', 'centre', 'middle'),
      p('crate', 'left', 'front'),
      p('barrel', 'right', 'back'),
      p('sacks', 'left', 'back'),
      p('lantern', 'centre', 'middle', { lit: true })
    ],
    [
      p('shelf', 'left', 'front', { style: 'goods' }),
      p('shelf', 'left', 'back', { style: 'goods' }),
      p('window', 'centre', 'back'),
      p('door', 'centre', 'back'),
      p('counter', 'right', 'middle'),
      p('shelf', 'right', 'middle', { style: 'goods' }),
      p('table', 'centre', 'middle'),
      p('barrel', 'left', 'middle', { count: 2 }),
      p('lantern', 'right', 'middle', { lit: true })
    ],
    [
      p('shelf', 'centre', 'back', { style: 'goods', count: 2 }),
      p('counter', 'centre', 'back'),
      p('window', 'left', 'middle'),
      p('shelf', 'right', 'back', { style: 'goods' }),
      p('crate', 'right', 'middle', { count: 2 }),
      p('sacks', 'left', 'front', { count: 2 }),
      p('chest', 'right', 'front'),
      p('lantern', 'centre', 'back', { lit: true })
    ]
  ],
  'temple-inside': [
    [
      ...(['left', 'right'] as const).flatMap((side) => (['front', 'middle', 'back'] as const).map((depth) => p('pillar', side, depth))),
      p('altar', 'centre', 'back'),
      p('steps', 'centre', 'back'),
      p('window', 'centre', 'back', { style: 'arched' }),
      p('rug', 'centre', 'middle', { color: '#7d2a1a' }),
      p('candle', 'centre', 'back', { count: 2, lit: true }),
      p('lantern', 'left', 'middle', { lit: true }),
      p('lantern', 'right', 'middle', { lit: true }),
      p('bench', 'centre', 'front', { count: 2 })
    ],
    [
      ...(['left', 'right'] as const).flatMap((side) => [
        p('pillar', side, 'middle'),
        p('pillar', side, 'back'),
        p('window', side, 'front', { style: 'arched' }),
        p('bench', side, 'middle')
      ]),
      p('statue', 'centre', 'back'),
      p('altar', 'centre', 'middle'),
      p('candle', 'centre', 'middle', { count: 3, lit: true }),
      p('lantern', 'left', 'back', { lit: true }),
      p('lantern', 'right', 'back', { lit: true }),
      p('window', 'centre', 'back', { style: 'arched', count: 2 }),
      p('rug', 'centre', 'front', { color: '#3a4a6a' })
    ]
  ],
  hall: [
    [
      p('pillar', 'left', 'front'),
      p('pillar', 'left', 'back'),
      p('pillar', 'right', 'front'),
      p('pillar', 'right', 'back'),
      p('banner', 'left', 'middle', { color: '#7d2a1a' }),
      p('banner', 'right', 'middle', { color: '#7d2a1a' }),
      p('hearth', 'centre', 'back'),
      p('table', 'centre', 'middle'),
      p('window', 'left', 'back'),
      p('window', 'right', 'back'),
      p('lantern', 'centre', 'front', { lit: true })
    ],
    [
      p('hearth', 'left', 'middle'),
      p('window', 'right', 'front'),
      p('window', 'right', 'back'),
      p('banner', 'centre', 'back', { color: '#2f4a6a', count: 2 }),
      p('arch', 'centre', 'back'),
      p('table', 'centre', 'back'),
      p('table', 'centre', 'middle'),
      p('rug', 'centre', 'front', { color: '#5a2a2a' }),
      p('lantern', 'centre', 'middle', { lit: true })
    ],
    [
      p('pillar', 'left', 'middle'),
      p('pillar', 'right', 'middle'),
      p('window', 'centre', 'back', { style: 'arched', count: 2 }),
      p('hearth', 'right', 'back'),
      p('banner', 'left', 'front', { color: '#3a5a3a' }),
      p('banner', 'left', 'back', { color: '#3a5a3a' }),
      p('table', 'left', 'middle'),
      p('table', 'centre', 'back'),
      p('stairs', 'left', 'back'),
      p('lantern', 'centre', 'front', { lit: true })
    ]
  ],
  'forest-clearing': [
    [
      p('tree', 'left', 'front', { style: 'round' }),
      p('tree', 'left', 'middle', { style: 'pine' }),
      p('tree', 'right', 'front', { style: 'pine' }),
      p('tree', 'right', 'middle', { style: 'round', count: 2 }),
      p('rocks', 'centre', 'middle')
    ],
    [
      p('tree', 'left', 'middle', { style: 'round', count: 2 }),
      p('tree', 'left', 'back', { style: 'pine', count: 2 }),
      p('tree', 'right', 'back', { style: 'round', count: 2 }),
      p('rocks', 'left', 'front')
    ],
    [
      p('tree', 'right', 'front', { style: 'round' }),
      p('tree', 'left', 'back', { style: 'pine', count: 3 }),
      p('tree', 'right', 'middle', { style: 'pine', count: 2 }),
      p('tree', 'left', 'middle', { style: 'bare' }),
      p('rocks', 'left', 'middle', { count: 2 })
    ]
  ],
  camp: [
    [
      p('tent', 'left', 'middle'),
      p('tent', 'right', 'back'),
      p('campfire', 'centre', 'front'),
      p('bench', 'centre', 'front'),
      p('tree', 'left', 'back', { style: 'pine', count: 2 }),
      p('tree', 'right', 'front', { style: 'pine' }),
      p('road', 'centre', undefined)
    ],
    [
      p('tent', 'left', 'front'),
      p('tent', 'left', 'back'),
      p('campfire', 'centre', 'middle'),
      p('crate', 'right', 'front'),
      p('tree', 'right', 'back', { style: 'round', count: 2 }),
      p('tree', 'left', 'middle', { style: 'pine' })
    ],
    [
      p('tent', 'centre', 'back'),
      p('tent', 'right', 'middle'),
      p('campfire', 'centre', 'middle'),
      p('sacks', 'left', 'front'),
      p('tree', 'left', 'middle', { style: 'round' }),
      p('tree', 'right', 'back', { style: 'pine', count: 3 })
    ]
  ],
  'cave-mouth': [
    [
      p('cave', 'centre', 'back'),
      p('rocks', 'left', 'front'),
      p('rocks', 'right', 'middle', { count: 2 }),
      p('tree', 'left', 'middle', { style: 'pine' }),
      p('tree', 'right', 'front', { style: 'bare' })
    ]
  ],
  'house-inside': [
    [p('window', 'centre', 'back'), p('rug', 'centre', 'middle', { color: '#6a4a2a' })],
    [p('window', 'left', 'middle'), p('door', 'centre', 'back'), p('rug', 'centre', 'middle', { color: '#5a3a3a' })],
    [p('window', 'centre', 'back', { count: 2 }), p('window', 'right', 'front'), p('rug', 'centre', 'front', { color: '#3a4a4a' })]
  ],
  cellar: [
    [
      p('barrel', 'left', 'back', { count: 3 }),
      p('arch', 'centre', 'back'),
      p('lantern', 'centre', 'middle', { lit: true }),
      p('crate', 'right', 'front'),
      p('sacks', 'right', 'back', { count: 2 })
    ],
    [
      p('shelf', 'left', 'middle', { style: 'bottles' }),
      p('barrel', 'right', 'middle', { count: 4 }),
      p('stairs', 'left', 'back'),
      p('lantern', 'right', 'front', { lit: true }),
      p('crate', 'centre', 'back', { count: 2 })
    ]
  ],
  'cave-inside': [
    [p('rocks', 'left', 'front', { count: 2 }), p('rocks', 'right', 'middle'), p('rocks', 'centre', 'back')],
    [p('rocks', 'left', 'middle'), p('rocks', 'right', 'front', { count: 2 }), p('rocks', 'right', 'back')]
  ],
  bridge: [
    [
      p('water', 'centre', 'middle'),
      p('bridge', 'centre', 'middle'),
      p('tree', 'left', 'back', { style: 'round' }),
      p('tree', 'right', 'back', { count: 2 }),
      p('rocks', 'left', 'front')
    ]
  ],
  pass: [[p('cliff', 'left', undefined), p('cliff', 'right', undefined), p('road', 'centre', undefined), p('rocks', 'left', 'front', { count: 2 }), p('rocks', 'right', 'middle')]],
  shore: [
    [p('water', 'centre', 'middle', { style: 'sea' }), p('rocks', 'left', 'front', { count: 2 }), p('rocks', 'left', 'middle'), p('boat', 'right', 'middle', { style: 'rowing' })],
    [p('water', 'centre', 'middle', { style: 'sea' }), p('rocks', 'right', 'front'), p('boat', 'left', 'middle'), p('fence', 'right', 'middle', { style: 'rail' })]
  ],
  marsh: [
    [
      p('water', 'centre', 'middle', { style: 'marsh' }),
      p('water', 'centre', 'front', { style: 'marsh' }),
      p('tree', 'left', 'back', { style: 'bare', count: 2 }),
      p('tree', 'right', 'middle', { style: 'bare' })
    ]
  ],
  fields: [
    [
      p('crops', 'left', 'front'),
      p('crops', 'right', 'middle'),
      p('fence', 'centre', 'back', { style: 'hedge' }),
      p('building', 'right', 'back'),
      p('road', 'centre', undefined),
      p('tree', 'left', 'back', { style: 'round' })
    ],
    [
      p('crops', 'left', 'middle', { style: 'green' }),
      p('crops', 'right', 'front'),
      p('fence', 'centre', 'middle', { style: 'rail' }),
      p('building', 'left', 'back'),
      p('haystack', 'right', 'back'),
      p('tree', 'right', 'back', { style: 'round', count: 2 })
    ]
  ],
  graveyard: [
    [
      p('grave', 'centre', 'middle', { count: 5 }),
      p('grave', 'left', 'front', { count: 3 }),
      p('grave', 'right', 'front', { count: 2, style: 'cross' }),
      p('fence', 'centre', 'back', { style: 'stone' }),
      p('tree', 'left', 'back', { style: 'pine', color: '#2e4a32' }),
      p('building', 'right', 'back', { color: '#9a9288', style: 'gable' })
    ],
    [
      p('grave', 'left', 'middle', { count: 4 }),
      p('grave', 'right', 'middle', { count: 4, style: 'cross' }),
      p('grave', 'centre', 'front', { count: 2 }),
      p('statue', 'centre', 'back'),
      p('fence', 'centre', 'back', { style: 'stone' }),
      p('tree', 'left', 'front', { style: 'bare' }),
      p('tree', 'right', 'back', { style: 'pine', color: '#2e4a32', count: 2 })
    ]
  ],
  deck: [
    [p('barrel', 'left', 'middle', { count: 2 }), p('crate', 'right', 'front'), p('lantern', 'right', 'middle')],
    [p('crate', 'left', 'front', { count: 2 }), p('barrel', 'right', 'middle'), p('sacks', 'right', 'front'), p('lantern', 'left', 'middle')]
  ],
  // ---- the country (2026-12-25)
  vineyard: [
    [
      p('crops', 'left', undefined, { style: 'vines', arrange: 'row' }),
      p('crops', 'right', undefined, { style: 'vines', arrange: 'row' }),
      p('road', 'centre', undefined),
      p('building', 'right', 'back', { style: 'gable' }),
      p('tree', 'left', 'back', { style: 'cypress', count: 2 }),
      p('basket', 'right', 'front', { style: 'grapes', count: 2 }),
      p('barrow', 'left', 'front', { style: 'handcart grapes' })
    ],
    [
      p('knoll', 'left', 'middle', { style: 'terraced vines' }),
      p('crops', 'right', undefined, { style: 'vines', arrange: 'row' }),
      p('road', 'centre', undefined),
      p('barn', 'left', 'front', { style: 'hut' }),
      p('wine-press', 'left', 'front', { style: 'treading' })
    ],
    [
      p('crops', 'left', undefined, { style: 'pergola vines', arrange: 'row' }),
      p('crops', 'right', undefined, { style: 'vines', arrange: 'row' }),
      p('road', 'centre', undefined),
      p('building', 'left', 'back'),
      p('cart', 'right', 'middle'),
      p('kegs', 'right', 'front', { style: 'tapped' })
    ],
    [
      p('crops', 'left', 'front', { style: 'vines' }),
      p('crops', 'right', 'middle', { style: 'vines' }),
      p('crops', 'left', 'back', { style: 'vines' }),
      p('building', 'right', 'back'),
      p('fence', 'centre', 'back', { style: 'stone' }),
      p('pergola', 'right', 'front', { style: 'vine' }),
      p('tree', 'left', 'back', { style: 'cypress', count: 3 })
    ]
  ],
  orchard: [
    [p('orchard', undefined, undefined), p('ladder', 'left', 'front'), p('basket', 'left', 'front', { style: 'fruit', count: 2 }), p('beehive', 'right', 'middle')],
    [p('orchard', undefined, undefined), p('road', 'centre', undefined), p('cart', 'right', 'front'), p('ladder', 'left', 'middle'), p('fence', 'centre', 'back', { style: 'stone' })],
    [p('orchard', undefined, undefined), p('herd', 'centre', 'middle', { style: 'sheep', count: 6 }), p('log', 'right', 'front'), p('hay-rack', 'left', 'front')],
    [p('orchard', undefined, undefined, { facing: 'half left' }), p('barn', 'right', 'back', { style: 'shed' }), p('barrow', 'right', 'front', { style: 'wheelbarrow fruit' }), p('ladder', 'left', 'front')]
  ],
  'hop-garden': [
    [
      p('crops', 'left', undefined, { style: 'hops', arrange: 'row' }),
      p('crops', 'right', undefined, { style: 'hops', arrange: 'row' }),
      p('road', 'centre', undefined),
      p('basket', 'right', 'front', { style: 'herbs', count: 2 }),
      p('ladder', 'left', 'front'),
      p('barn', 'left', 'back')
    ],
    [
      p('crops', 'left', undefined, { style: 'hops', arrange: 'row' }),
      p('barn', 'right', 'middle'),
      p('road', 'centre', undefined),
      p('drying-rack', 'right', 'front', { style: 'herbs' }),
      p('sacks', 'right', 'middle', { count: 5 }),
      p('cart', 'right', 'front')
    ]
  ],
  'flower-fields': [
    [
      p('crops', 'left', undefined, { style: 'lavender', arrange: 'row' }),
      p('crops', 'right', undefined, { style: 'lavender', arrange: 'row' }),
      p('barn', 'right', 'middle', { style: 'hut' }),
      p('tree', 'left', 'back', { style: 'cypress', count: 2 }),
      p('beehive', 'left', 'front')
    ],
    [
      p('crops', 'left', undefined, { style: 'sunflowers', arrange: 'row' }),
      p('crops', 'right', undefined, { style: 'sunflowers', arrange: 'row' }),
      p('road', 'centre', undefined),
      p('building', 'left', 'back'),
      p('barrow', 'right', 'front', { style: 'wheelbarrow flowers' })
    ],
    [
      p('crops', 'left', undefined, { style: 'poppies', arrange: 'row' }),
      p('crops', 'right', undefined, { style: 'wheat', arrange: 'row' }),
      p('road', 'centre', undefined),
      p('windmill', 'right', 'back'),
      p('scarecrow', 'left', 'middle')
    ]
  ],
  farmyard: [
    [
      p('barn', 'left', 'middle'),
      p('building', 'right', 'back', { style: 'gable' }),
      p('coop', 'right', 'front'),
      p('haystack', 'left', 'back'),
      p('trough', 'centre', 'middle'),
      p('pet', 'centre', 'front', { style: 'hens' }),
      p('cart', 'right', 'middle'),
      p('tree', 'right', 'middle', { style: 'walnut' })
    ],
    [
      p('building', 'left', 'back', { style: 'gable' }),
      p('barn', 'right', 'middle', { style: 'granary' }),
      p('pigsty', 'right', 'front'),
      p('well', 'centre', 'middle'),
      p('pet', 'centre', 'front', { style: 'geese' }),
      p('woodpile', 'left', 'front'),
      p('fence', 'centre', 'back', { style: 'rail' }),
      p('tree', 'left', 'back', { style: 'apple' })
    ],
    [
      p('barn', 'right', 'middle'),
      p('barn', 'left', 'back', { style: 'shed' }),
      p('pen', 'left', 'front'),
      p('hay-rack', 'centre', 'middle'),
      p('churn', 'right', 'front'),
      p('pet', 'centre', 'front', { style: 'hens' }),
      p('plough', 'left', 'middle'),
      p('dovecote', 'centre', 'back')
    ]
  ],
  pasture: [
    [
      p('herd', 'left', 'middle', { style: 'cattle', count: 7 }),
      p('fence', 'centre', 'middle', { style: 'rail' }),
      p('road', 'centre', undefined),
      p('farm-gate', 'centre', 'middle'),
      p('trough', 'right', 'middle'),
      p('tree', 'right', 'back', { style: 'walnut', count: 2 }),
      p('barn', 'left', 'back', { style: 'shed' })
    ],
    [
      p('herd', 'centre', 'middle', { style: 'sheep', count: 12 }),
      p('barn', 'right', 'middle', { style: 'hut' }),
      p('pen', 'left', 'front'),
      p('fence', 'centre', 'back', { style: 'stone' }),
      p('milestone', 'right', 'front', { style: 'cairn' }),
      p('tree', 'left', 'back', { style: 'birch', count: 2 })
    ],
    [
      p('herd', 'right', 'middle', { style: 'sheep', count: 10 }),
      p('barn', 'left', 'front', { style: 'shepherd' }),
      p('hay-rack', 'right', 'front'),
      p('fence', 'centre', 'back', { style: 'hedge' }),
      p('tree', 'left', 'back', { style: 'round', count: 2 })
    ]
  ],
  'water-mill': [
    [
      p('watermill', 'left', 'middle', { facing: 'half left' }),
      p('water', 'centre', 'front', { style: 'river' }),
      p('sacks', 'centre', 'middle', { count: 5 }),
      p('cart', 'right', 'middle'),
      p('tree', 'right', 'middle', { style: 'willow' }),
      p('tree', 'left', 'back', { style: 'poplar', count: 3 }),
      p('pet', 'right', 'front', { style: 'ducks' })
    ],
    [
      p('watermill', 'left', 'middle', { facing: 'half left' }),
      p('water', 'right', 'middle', { style: 'pond' }),
      p('barrow', 'centre', 'front', { style: 'wheelbarrow' }),
      p('tree', 'right', 'back', { style: 'willow' }),
      p('fence', 'centre', 'back', { style: 'hedge' }),
      p('pet', 'centre', 'front', { style: 'geese' })
    ]
  ],
  'village-green': [
    [
      p('water', 'centre', 'middle', { style: 'pond' }),
      p('building', 'left', 'back'),
      p('building', 'right', 'back'),
      p('building', 'right', 'middle', { style: 'gable' }),
      p('tree', 'left', 'middle', { style: 'walnut' }),
      p('bench', 'left', 'front'),
      p('pet', 'centre', 'front', { style: 'geese' }),
      p('milestone', 'right', 'front', { style: 'cross' })
    ],
    [
      p('road', 'centre', undefined),
      p('building', 'left', 'middle', { style: 'gable' }),
      p('building', 'left', 'back'),
      p('building', 'right', 'back'),
      p('well', 'right', 'middle'),
      p('tree', 'right', 'middle', { style: 'walnut' }),
      p('bench', 'right', 'front'),
      p('milestone', 'left', 'front')
    ]
  ],
  blank: [
    [p('tree', 'left', 'middle', { style: 'round' }), p('tree', 'right', 'back', { style: 'pine', count: 2 })],
    [p('tree', 'right', 'middle', { style: 'round' }), p('tree', 'left', 'back', { style: 'round', count: 2 })],
    [p('tree', 'left', 'back', { style: 'pine', count: 3 }), p('tree', 'right', 'middle', { style: 'pine' }), p('rocks', 'left', 'middle')]
  ]
}

/** Layouts that only make sense one way round (the water is always on the left of the docks). */
const ONE_WAY = new Set(['docks'])
const FLIP = { left: 'right', right: 'left', centre: 'centre' } as const

/** What this place starts with: one of its layout's arrangements, dressed for its wealth. */
export function presetParts(layout: string, look: CardLook, unfurnished = false): CardPart[] {
  const all = ARRANGEMENTS[layout as keyof typeof ARRANGEMENTS] ?? ARRANGEMENTS.blank!
  let parts = all[Math.min(all.length - 1, Math.floor(look.pick * all.length))].map((x) => ({ ...x }))
  if (layout === 'house-inside' && unfurnished) parts.push(...FURNISHED[Math.floor(look.pick * 97) % FURNISHED.length].map((x) => ({ ...x })))
  parts = growing(layout, parts, look.grown, look.pick)
  if (look.mirror && !ONE_WAY.has(layout)) parts = parts.map((x) => ({ ...x, side: x.side && FLIP[x.side] }))
  const indoors = layout === 'tavern-inside' || layout === 'shop-inside' || layout === 'house-inside' || layout === 'hall'
  if (look.wealth === 'poor' && (indoors || layout === 'street')) {
    // Fewer lamps, no rug; a candle does.
    const lamps = parts.filter((x) => x.part === 'lantern')
    parts = parts.filter((x) => x.part !== 'rug' && (x.part !== 'lantern' || x === lamps[0]))
    if (layout === 'tavern-inside') parts.push(p('candle', 'centre', 'middle', { lit: true }), p('sacks', 'left', 'front'))
    if (layout === 'street') parts.push(p('sacks', 'right', 'middle'))
  }
  // Soldiers train in their yard.
  if (layout === 'courtyard' && look.flavour === 'military') parts.push(p('dummy', 'centre', 'middle', { count: 2 }), p('rack', look.mirror ? 'left' : 'right', 'back', { style: 'weapons' }))
  if (look.wealth === 'rich' && indoors) {
    // The chandelier replaces the lamps on the beams.
    parts = parts.filter((x) => x.part !== 'lantern')
    if (layout !== 'house-inside' && !parts.some((x) => x.part === 'rug')) parts.push(p('rug', 'centre', 'middle', { color: '#7d2a1a' }))
    if (parts.some((x) => x.part === 'table')) parts.push(p('candle', 'centre', 'middle', { count: 2, lit: true }))
  }
  if (layout === 'shop-inside' && look.flavour && !['military', 'hunting'].includes(look.flavour))
    // Weapons on the wall belong to a smith or an outfitter.
    parts = parts.map((x) => (x.part === 'rack' ? (look.flavour === 'harbour' ? { ...x, style: 'nets' } : { ...x, part: 'shelf', style: 'goods' }) : x))
  if (look.flavour === 'scholarly' && indoors) for (const x of parts) if (x.part === 'shelf') x.style = 'books'
  if (look.flavour === 'arcane' && indoors) for (const x of parts) if (x.part === 'shelf') x.style = 'bottles'
  return parts
}
