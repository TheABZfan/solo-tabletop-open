/**
 * Furnishing rooms: what each kind of room holds, and placing it so doorways stay clear and every
 * square stays reachable.
 */
import { formatCell } from '../grid'
import { objectDef, type ObjectName } from '../mapObjects'
import type { Shape } from '../scene'
import { CellGrid, inRoom, type Room, type Side } from './cells'
import type { Rng } from './rng'

export type Place = 'wall' | 'centre' | 'any'
export interface Item {
  what: ObjectName
  place: Place
  n: [number, number]
  color?: string
}
export interface Purpose {
  name: string
  items: Item[]
  /** Smallest room it suits (squares). */
  min?: number
  light?: 'brazier' | 'torch' | 'candles' | 'none'
  fill?: string
}

const I = (what: ObjectName, place: Place, lo: number, hi = lo, color?: string): Item => ({ what, place, n: [lo, hi], ...(color ? { color } : {}) })

export const PURPOSES: Record<string, Purpose[]> = {
  dungeon: [
    { name: 'guard room', items: [I('table', 'centre', 1), I('chair', 'centre', 2, 3), I('weapon-rack', 'wall', 1), I('barrel', 'wall', 0, 2)], light: 'brazier' },
    { name: 'barracks', items: [I('bunk-bed', 'wall', 2, 4), I('chest', 'wall', 1, 3), I('table', 'centre', 0, 1)], min: 20, light: 'torch' },
    { name: 'storeroom', items: [I('barrel', 'wall', 2, 4), I('crate', 'any', 1, 3), I('sacks', 'any', 0, 2), I('shelf', 'wall', 1, 2)], light: 'none' },
    { name: 'shrine', items: [I('altar', 'wall', 1), I('statue', 'wall', 0, 2), I('brazier', 'centre', 1, 2), I('rug', 'centre', 0, 1, '#5a1e22')], min: 16, light: 'candles' },
    { name: 'prison', items: [I('cage', 'wall', 1, 3), I('bones', 'any', 1, 2), I('chest', 'wall', 0, 1)], light: 'torch' },
    { name: 'armoury', items: [I('weapon-rack', 'wall', 2, 3), I('anvil', 'centre', 0, 1), I('crate', 'wall', 1, 2)], light: 'torch' },
    { name: 'library', items: [I('bookcase', 'wall', 2, 4), I('table', 'centre', 1), I('chair', 'centre', 1, 2), I('lectern', 'any', 0, 1), I('orb', 'any', 0, 1)], min: 16, light: 'candles' },
    { name: 'pillared hall', items: [I('pillar', 'centre', 2, 6), I('statue', 'wall', 0, 2)], min: 30, light: 'brazier' },
    { name: 'treasure room', items: [I('chest', 'wall', 2, 4), I('crate', 'any', 0, 2)], light: 'none' },
    { name: 'well room', items: [I('well', 'centre', 1), I('barrel', 'wall', 0, 2)], light: 'torch' },
    { name: 'kitchen', items: [I('hearth', 'wall', 1), I('table', 'centre', 1), I('cauldron', 'any', 0, 1), I('barrel', 'wall', 1, 2), I('cupboard', 'wall', 1)], light: 'torch' },
    { name: 'torture chamber', items: [I('rack', 'centre', 1), I('cage', 'wall', 1, 2), I('brazier', 'any', 0, 1), I('stocks', 'any', 0, 1)], min: 16, light: 'torch' },
    { name: 'alchemist\'s workroom', items: [I('alchemy-table', 'wall', 1), I('cauldron', 'centre', 1), I('shelf', 'wall', 1, 2), I('pots', 'wall', 0, 2)], min: 16, light: 'candles' },
    { name: 'ritual chamber', items: [I('magic-circle', 'centre', 1), I('candelabra', 'wall', 1, 3), I('lectern', 'any', 0, 1)], min: 25, light: 'candles' },
    { name: 'forge', items: [I('forge', 'wall', 1), I('anvil', 'centre', 1), I('grindstone', 'any', 0, 1), I('workbench', 'wall', 0, 1)], min: 20, light: 'none' },
    { name: 'collapsed hall', items: [I('broken-pillar', 'any', 1, 3), I('fallen-pillar', 'any', 0, 1), I('rubble', 'any', 1, 3)], min: 20, light: 'none' },
    { name: 'empty chamber', items: [I('rubble', 'any', 0, 2), I('cobwebs', 'wall', 0, 2)], light: 'none' }
  ],
  crypt: [
    { name: 'burial chamber', items: [I('sarcophagus', 'centre', 1, 3), I('statue', 'wall', 0, 2), I('cobwebs', 'wall', 0, 2)], light: 'candles' },
    { name: 'ossuary', items: [I('bones', 'any', 3, 6), I('shelf', 'wall', 1, 3)], light: 'none' },
    { name: 'chapel', items: [I('altar', 'wall', 1), I('pillar', 'centre', 0, 4), I('pew', 'centre', 1, 3), I('brazier', 'wall', 1, 2)], min: 20, light: 'candles' },
    { name: 'niche hall', items: [I('coffin', 'wall', 2, 5), I('cobwebs', 'wall', 1, 2)], light: 'none' },
    { name: 'embalming room', items: [I('table', 'centre', 1, 2), I('shelf', 'wall', 1, 2), I('pots', 'wall', 1, 2)], light: 'torch' },
    { name: 'tomb', items: [I('sarcophagus', 'centre', 1), I('statue', 'wall', 2), I('chest', 'wall', 0, 1)], light: 'brazier' }
  ],
  ruins: [
    { name: 'collapsed hall', items: [I('rubble', 'any', 2, 5), I('broken-pillar', 'any', 1, 3), I('fallen-pillar', 'any', 0, 2), I('bush', 'any', 0, 2)], light: 'none', fill: 'moss' },
    { name: 'broken shrine', items: [I('altar', 'wall', 1), I('statue', 'wall', 0, 1), I('rubble', 'any', 1, 3)], light: 'none' },
    { name: 'overgrown court', items: [I('tree', 'centre', 0, 1), I('bush', 'any', 1, 3), I('ferns', 'any', 1, 3), I('rubble', 'any', 1, 3), I('flowers', 'any', 0, 2)], min: 20, light: 'none', fill: 'grass' },
    { name: 'old storeroom', items: [I('barrel', 'wall', 1, 2), I('crate', 'any', 1, 3), I('rubble', 'any', 1, 2)], light: 'none' },
    { name: 'camp in the ruins', items: [I('campfire', 'centre', 1), I('bed', 'wall', 1, 2), I('woodpile', 'wall', 0, 1)], light: 'none' },
    { name: 'empty room', items: [I('rubble', 'any', 1, 3), I('bones', 'any', 0, 1)], light: 'none' }
  ],
  inn: [
    { name: 'common room', items: [I('counter', 'wall', 1), I('round-table', 'centre', 2, 4), I('chair', 'centre', 4, 8), I('hearth', 'wall', 1), I('barrel', 'wall', 1, 2)], min: 30, light: 'candles' },
    { name: 'kitchen', items: [I('stove', 'wall', 1), I('table', 'centre', 1), I('cauldron', 'any', 0, 1), I('barrel', 'wall', 1, 2), I('cupboard', 'wall', 1), I('sacks', 'any', 0, 1)], light: 'candles' },
    { name: 'storeroom', items: [I('keg-rack', 'wall', 1), I('barrel', 'wall', 1, 3), I('crate', 'any', 1, 2), I('sacks', 'any', 0, 2)], light: 'none' },
    { name: 'guest room', items: [I('bed', 'wall', 1, 2), I('chest', 'wall', 1), I('wardrobe', 'wall', 0, 1), I('chair', 'any', 0, 1)], light: 'candles' },
    { name: 'pantry', items: [I('pots', 'wall', 1, 2), I('shelf', 'wall', 1, 2), I('sacks', 'any', 1, 2)], light: 'none' },
    { name: 'private dining room', items: [I('table', 'centre', 1), I('chair', 'centre', 2, 4), I('rug', 'centre', 0, 1, '#4a2f3c')], light: 'candles' },
    { name: "innkeeper's room", items: [I('bed', 'wall', 1), I('chest', 'wall', 1, 2), I('table', 'centre', 0, 1), I('rug', 'centre', 0, 1, '#3c4a6b')], light: 'candles' }
  ],
  house: [
    { name: 'main room', items: [I('hearth', 'wall', 1), I('table', 'centre', 1), I('chair', 'centre', 2, 4), I('rug', 'centre', 0, 1, '#6b3b2a')], light: 'candles' },
    { name: 'bedroom', items: [I('bed', 'wall', 1, 2), I('chest', 'wall', 1), I('wardrobe', 'wall', 0, 1)], light: 'none' },
    { name: 'pantry', items: [I('barrel', 'wall', 1, 2), I('cupboard', 'wall', 1), I('baskets', 'any', 0, 1)], light: 'none' },
    { name: 'workshop', items: [I('workbench', 'wall', 1), I('loom', 'any', 0, 1), I('grindstone', 'any', 0, 1), I('shelf', 'wall', 1), I('crate', 'wall', 1, 2)], light: 'candles' }
  ],
  temple: [
    { name: 'nave', items: [I('altar', 'wall', 1), I('bench', 'centre', 2, 6), I('pillar', 'centre', 0, 4), I('brazier', 'wall', 1, 2)], min: 30, light: 'candles' },
    { name: 'vestry', items: [I('chest', 'wall', 1, 2), I('shelf', 'wall', 1), I('table', 'centre', 0, 1)], light: 'candles' },
    { name: "priest's cell", items: [I('bed', 'wall', 1), I('table', 'any', 0, 1)], light: 'candles' },
    { name: 'side chapel', items: [I('shrine', 'wall', 1), I('candelabra', 'wall', 0, 1), I('pew', 'centre', 1, 2)], light: 'candles' },
    { name: 'library', items: [I('bookcase', 'wall', 1, 3), I('desk', 'centre', 1), I('chair', 'centre', 1)], light: 'candles' },
    { name: 'refectory', items: [I('table', 'centre', 1, 2), I('bench', 'centre', 1, 2), I('shelf', 'wall', 1)], light: 'candles' },
    { name: 'reliquary', items: [I('pedestal', 'centre', 1, 2), I('statue', 'wall', 0, 1), I('chest', 'wall', 1), I('altar', 'wall', 0, 1)], light: 'candles' }
  ],
  keep: [
    { name: 'great hall', items: [I('table', 'centre', 1, 3), I('bench', 'centre', 2, 4), I('hearth', 'wall', 1), I('rug', 'centre', 0, 1, '#4a1c1c')], min: 30, light: 'brazier' },
    { name: 'guard post', items: [I('weapon-rack', 'wall', 1, 2), I('table', 'centre', 0, 1), I('chair', 'any', 1, 2)], light: 'torch' },
    { name: 'armoury', items: [I('weapon-rack', 'wall', 2, 3), I('crate', 'wall', 1, 2), I('anvil', 'any', 0, 1)], light: 'torch' },
    { name: "lord's chamber", items: [I('bed', 'wall', 1), I('chest', 'wall', 1, 2), I('wardrobe', 'wall', 1), I('mirror', 'wall', 0, 1), I('rug', 'centre', 1, 1, '#2f3f6b')], light: 'candles' },
    { name: 'store', items: [I('barrel', 'wall', 2, 4), I('crate', 'any', 1, 3)], light: 'none' },
    { name: 'entrance hall', items: [I('rug', 'centre', 0, 1, '#4a1c1c'), I('statue', 'wall', 0, 1)], light: 'torch' },
    { name: 'guard room', items: [I('weapon-rack', 'wall', 1), I('table', 'centre', 1), I('chair', 'centre', 2, 3)], light: 'torch' },
    { name: 'kitchen', items: [I('hearth', 'wall', 1), I('table', 'centre', 1), I('cauldron', 'any', 0, 1), I('barrel', 'wall', 1, 2), I('cupboard', 'wall', 1)], light: 'torch' },
    { name: 'chapel', items: [I('altar', 'wall', 1), I('pew', 'centre', 1, 2), I('statue', 'wall', 0, 1)], light: 'candles' },
    { name: 'barracks room', items: [I('bunk-bed', 'wall', 2, 4), I('chest', 'wall', 1, 2)], light: 'none' },
    { name: "steward's room", items: [I('desk', 'centre', 1), I('chair', 'any', 1), I('bookcase', 'wall', 0, 1), I('bed', 'wall', 1)], light: 'candles' },
    { name: 'strongroom', items: [I('chest', 'wall', 2, 4), I('weapon-rack', 'wall', 0, 1)], light: 'none' }
  ],
  manor: [
    { name: 'great hall', items: [], min: 30, light: 'candles' },
    { name: 'entrance hall', items: [I('rug', 'centre', 1, 1, '#2f3a5a'), I('statue', 'wall', 0, 1)], light: 'candles' },
    { name: 'cloakroom', items: [I('wardrobe', 'wall', 1, 2), I('chest', 'wall', 1, 2), I('bench', 'any', 1)], light: 'none' },
    { name: 'parlour', items: [I('hearth', 'wall', 1), I('chair', 'centre', 2, 3), I('round-table', 'centre', 1), I('rug', 'centre', 0, 1, '#5a2f3a')], light: 'candles' },
    { name: 'dining room', items: [I('table', 'centre', 1), I('chair', 'centre', 3, 5), I('shelf', 'wall', 1)], light: 'candles' },
    { name: 'kitchen', items: [I('stove', 'wall', 1), I('table', 'centre', 1), I('cauldron', 'any', 0, 1), I('barrel', 'wall', 1, 2), I('cupboard', 'wall', 1), I('sacks', 'any', 0, 1)], light: 'candles' },
    { name: 'library', items: [I('bookcase', 'wall', 2, 4), I('desk', 'centre', 1), I('chair', 'centre', 1, 2)], light: 'candles' },
    { name: 'study', items: [I('desk', 'centre', 1), I('chair', 'centre', 1), I('bookcase', 'wall', 1, 2), I('chest', 'wall', 1)], light: 'candles' },
    { name: 'music room', items: [I('harp', 'any', 1), I('chair', 'centre', 2, 4), I('rug', 'centre', 1, 1, '#3a5a4a'), I('bench', 'wall', 1)], light: 'candles' },
    { name: 'bedchamber', items: [I('bed', 'wall', 1), I('wardrobe', 'wall', 1), I('screen', 'any', 0, 1), I('bathtub', 'any', 0, 1), I('desk', 'any', 0, 1), I('rug', 'centre', 0, 1, '#3c4a6b')], light: 'candles' },
    { name: "servants' room", items: [I('bunk-bed', 'wall', 1, 2), I('chest', 'wall', 1)], light: 'none' }
  ],
  smithy: [
    { name: 'forge', items: [], light: 'none' },
    { name: 'store of iron and coal', items: [I('crate', 'any', 2, 4), I('barrel', 'wall', 1, 2), I('woodpile', 'wall', 1)], light: 'none' },
    { name: "smith's room", items: [I('bed', 'wall', 1), I('chest', 'wall', 1), I('table', 'any', 0, 1)], light: 'candles' }
  ],
  warehouse: [
    { name: 'warehouse floor', items: [], light: 'none' },
    { name: "clerk's office", items: [I('desk', 'centre', 1), I('chair', 'any', 1), I('shelf', 'wall', 1, 2)], light: 'candles' },
    { name: 'strongroom', items: [I('chest', 'wall', 2, 3), I('crate', 'any', 1, 2)], light: 'none' },
    { name: "watchman's room", items: [I('bed', 'wall', 1), I('table', 'any', 1), I('chair', 'any', 1)], light: 'candles' }
  ],
  barracks: [
    { name: 'bunk room', items: [], light: 'torch' },
    { name: 'mess', items: [I('hearth', 'wall', 1), I('table', 'centre', 1, 2), I('bench', 'centre', 2, 3)], light: 'candles' },
    { name: 'armoury', items: [I('weapon-rack', 'wall', 2, 3), I('crate', 'any', 1, 2)], light: 'none' },
    { name: "captain's room", items: [I('bed', 'wall', 1), I('desk', 'any', 1), I('chest', 'wall', 1)], light: 'candles' },
    { name: 'store', items: [I('barrel', 'wall', 1, 3), I('crate', 'any', 1, 3)], light: 'none' },
    { name: 'lock-up', items: [I('cage', 'wall', 1, 2), I('bench', 'wall', 0, 1)], light: 'torch' }
  ],
  ship: [
    { name: "captain's cabin", items: [], light: 'candles' },
    { name: 'cargo hold', items: [], light: 'none' },
    { name: 'galley and stores', items: [I('table', 'centre', 1), I('barrel', 'wall', 2, 3), I('shelf', 'wall', 1), I('brazier', 'any', 1)], light: 'candles' },
    { name: "crew's quarters", items: [I('hammock', 'any', 3, 6), I('chest', 'wall', 1, 3), I('table', 'centre', 0, 1)], light: 'candles' }
  ],
  stable: [{ name: 'stalls', items: [], light: 'none' }],
  tower: [
    { name: 'entry', items: [], light: 'torch' },
    { name: 'library', items: [I('bookcase', 'wall', 3, 5), I('desk', 'centre', 1), I('chair', 'centre', 1), I('lectern', 'any', 0, 1)], light: 'candles' },
    { name: 'laboratory', items: [I('alchemy-table', 'wall', 1, 2), I('cauldron', 'centre', 1), I('shelf', 'wall', 1, 2), I('cage', 'wall', 0, 1)], light: 'candles' },
    { name: 'bedchamber', items: [I('bed', 'wall', 1), I('wardrobe', 'wall', 1), I('chest', 'wall', 1), I('rug', 'centre', 1, 1, '#3c3a6b')], light: 'candles' },
    { name: 'summoning room', items: [I('magic-circle', 'centre', 1), I('candelabra', 'wall', 2, 4), I('orb', 'any', 1), I('bookcase', 'wall', 0, 1)], light: 'candles' }
  ],
  prison: [
    { name: 'guard room', items: [I('table', 'centre', 1), I('chair', 'centre', 2, 3), I('weapon-rack', 'wall', 1, 2), I('chest', 'wall', 1), I('barrel', 'wall', 0, 1)], light: 'torch' },
    { name: 'passage', items: [], light: 'torch' },
    { name: 'cell', items: [I('bed', 'wall', 0, 1), I('bones', 'any', 0, 1), I('rats', 'any', 0, 1)], light: 'none' },
    { name: 'questioning room', items: [I('rack', 'centre', 1), I('stocks', 'any', 1), I('cage', 'wall', 1, 2), I('brazier', 'any', 1)], light: 'torch' }
  ],
  library: [
    { name: 'stacks', items: [], min: 30, light: 'candles' },
    { name: 'reading room', items: [I('round-table', 'centre', 1, 2), I('chair', 'centre', 2, 4), I('bookcase', 'wall', 1, 3), I('hearth', 'wall', 0, 1)], light: 'candles' },
    { name: 'copying room', items: [I('desk', 'centre', 2, 3), I('chair', 'any', 2, 3), I('shelf', 'wall', 1, 2)], light: 'candles' },
    { name: 'map room', items: [I('table', 'centre', 1), I('shelf', 'wall', 1, 2), I('orb', 'any', 0, 1)], light: 'candles' },
    { name: "librarian's study", items: [I('desk', 'centre', 1), I('chair', 'any', 1), I('bookcase', 'wall', 1, 2), I('rug', 'centre', 1, 1, '#5a2f3a')], light: 'candles' },
    { name: 'locked archive', items: [I('bookcase', 'wall', 2, 4), I('chest', 'wall', 1, 2), I('pedestal', 'centre', 0, 1)], light: 'none' }
  ],
  mill: [
    { name: 'grinding floor', items: [], light: 'none' },
    { name: 'grain store', items: [I('sacks', 'any', 3, 6), I('barrel', 'wall', 1, 2), I('rats', 'any', 0, 1)], light: 'none' },
    { name: "miller's room", items: [I('bed', 'wall', 1), I('table', 'any', 1), I('chest', 'wall', 1)], light: 'candles' }
  ],
  bathhouse: [
    { name: 'great bath', items: [], min: 30, light: 'candles' },
    { name: 'changing room', items: [I('bench', 'wall', 1, 2), I('wardrobe', 'wall', 1, 2), I('baskets', 'any', 1)], light: 'candles' },
    { name: 'steam room', items: [I('brazier', 'centre', 1), I('bench', 'wall', 2, 3)], light: 'none' },
    { name: 'massage room', items: [I('bed', 'centre', 1, 2), I('pots', 'wall', 1), I('screen', 'any', 0, 1)], light: 'candles' },
    { name: 'furnace room', items: [I('stove', 'wall', 1, 2), I('woodpile', 'wall', 1, 2)], light: 'none' },
    { name: 'cold plunge', items: [I('bathtub', 'centre', 1, 2), I('potted-plant', 'wall', 1, 2)], light: 'candles' }
  ],
  theatre: [
    { name: 'auditorium', items: [], min: 30, light: 'candles' },
    { name: 'dressing room', items: [I('mirror', 'wall', 1, 2), I('wardrobe', 'wall', 1, 2), I('chair', 'any', 1, 2), I('screen', 'any', 0, 1)], light: 'candles' },
    { name: 'props store', items: [I('crate', 'any', 1, 3), I('chest', 'wall', 1, 2), I('barrel', 'wall', 0, 1), I('cart', 'any', 0, 1)], light: 'none' },
    { name: 'foyer bar', items: [I('counter', 'wall', 1), I('round-table', 'centre', 1), I('keg-rack', 'wall', 1)], light: 'candles' },
    { name: 'private box', items: [I('chair', 'centre', 2, 4), I('rug', 'centre', 1, 1, '#6c2632')], light: 'candles' }
  ],
  guildhall: [
    { name: "members' hall", items: [], min: 30, light: 'candles' },
    { name: "guildmaster's office", items: [I('desk', 'centre', 1), I('chair', 'any', 1, 2), I('bookcase', 'wall', 1, 2), I('rug', 'centre', 1, 1, '#4a1c1c')], light: 'candles' },
    { name: 'strongroom', items: [I('chest', 'wall', 2, 4), I('crate', 'any', 0, 2)], light: 'none' },
    { name: 'records room', items: [I('shelf', 'wall', 2, 4), I('desk', 'centre', 1)], light: 'candles' },
    { name: 'meeting room', items: [I('table', 'centre', 1), I('chair', 'centre', 3, 6), I('banner', 'wall', 0, 1)], light: 'candles' },
    { name: 'workshop', items: [I('workbench', 'wall', 1, 2), I('grindstone', 'any', 0, 1), I('crate', 'any', 1, 2)], light: 'candles' },
    { name: 'store', items: [I('barrel', 'wall', 1, 3), I('crate', 'any', 1, 3), I('sacks', 'any', 0, 2)], light: 'none' }
  ],
  mine: [
    { name: 'working face', items: [I('ore-vein', 'wall', 2, 4), I('rubble', 'any', 1, 3), I('wheelbarrow', 'any', 0, 1)], light: 'torch' },
    { name: 'ore gallery', items: [I('ore-vein', 'wall', 1, 3), I('minecart', 'any', 1), I('rocks', 'any', 1, 2)], light: 'torch' },
    { name: 'tool store', items: [I('weapon-rack', 'wall', 1, 2), I('workbench', 'wall', 1), I('crate', 'any', 1, 3), I('barrel', 'wall', 1, 2)], light: 'torch' },
    { name: "miners' rest", items: [I('table', 'centre', 1), I('bench', 'centre', 1, 2), I('bunk-bed', 'wall', 1, 2), I('barrel', 'wall', 1)], light: 'torch' },
    { name: 'winch room', items: [I('crane', 'centre', 1), I('rope-coil', 'any', 1, 2), I('crate', 'any', 1, 2)], min: 20, light: 'torch' },
    { name: 'flooded pit', items: [I('rubble', 'any', 1, 2), I('ladder', 'wall', 1)], light: 'none' },
    { name: 'cave-in', items: [I('rubble', 'any', 3, 6), I('rocks', 'any', 1, 2), I('corpse', 'any', 0, 1)], light: 'none' }
  ],
  shop: [
    { name: 'shop floor', items: [I('counter', 'wall', 1), I('shelf', 'wall', 2, 3), I('crate', 'any', 1, 2), I('barrel', 'wall', 0, 2)], light: 'candles' },
    { name: 'back room', items: [I('crate', 'any', 1, 3), I('sacks', 'any', 1, 2), I('baskets', 'any', 0, 1), I('shelf', 'wall', 1)], light: 'none' },
    { name: "owner's room", items: [I('bed', 'wall', 1), I('chest', 'wall', 1)], light: 'none' }
  ],
  cave: [
    { name: 'cavern', items: [I('stalagmite', 'any', 1, 3), I('rocks', 'any', 0, 2), I('rubble', 'any', 0, 1)], light: 'none' },
    { name: 'mushroom grotto', items: [I('mushrooms', 'any', 2, 5), I('giant-mushroom', 'any', 0, 2), I('stalagmite', 'any', 0, 1)], light: 'none' },
    { name: 'crystal hollow', items: [I('crystals', 'any', 2, 4)], light: 'none' },
    { name: 'den', items: [I('bones', 'any', 2, 4), I('rubble', 'any', 0, 2)], light: 'none' },
    { name: 'lair', items: [I('nest', 'any', 1), I('eggs', 'any', 0, 1), I('ribcage', 'any', 0, 1), I('bones', 'any', 1, 3)], min: 16, light: 'none' },
    { name: 'ore gallery', items: [I('ore-vein', 'wall', 2, 3), I('minecart', 'any', 0, 1), I('rubble', 'any', 1, 2)], light: 'none' },
    { name: 'webbed hollow', items: [I('cocoon', 'any', 1, 3), I('cobwebs', 'wall', 1, 3), I('bones', 'any', 1, 2)], light: 'none' },
    { name: 'old camp', items: [I('campfire', 'any', 1), I('bed', 'any', 0, 1), I('crate', 'any', 0, 2)], light: 'none' },
    { name: 'narrows', items: [I('rubble', 'any', 1, 2)], light: 'none' }
  ]
}

export interface Placed {
  shapes: Shape[]
  contents: string[]
}

/** Which side of a square has a wall (first found), for turning furniture to face the room. */
function wallSide(g: CellGrid, x: number, y: number): Side | null {
  for (const s of ['n', 'e', 's', 'w'] as Side[]) if (g.wallOn(x, y, s) && !g.isOpen(x, y, s)) return s
  return null
}

const ROT: Record<Side, number> = { n: 0, e: 90, s: 180, w: 270 }

/**
 * Place one item in a room. Returns the shape or null if it didn't fit.
 * `region` limits squares to that region value (rooms); omit for any floor in the box.
 */
export function placeItem(
  g: CellGrid,
  room: { x0: number; y0: number; x1: number; y1: number; n?: number; has?: (x: number, y: number) => boolean },
  item: { what: ObjectName; place: Place; color?: string },
  rng: Rng,
  check: { sx: number; sy: number } | null
): Shape | null {
  const d = objectDef(item.what)
  for (let attempt = 0; attempt < 30; attempt++) {
    const x = rng.int(room.x0, room.x1)
    const y = rng.int(room.y0, room.y1)
    if (!g.isFloor(x, y)) continue
    if ((room.n !== undefined || room.has) && !inRoom(g, room, x, y)) continue
    const side = wallSide(g, x, y)
    if (item.place === 'wall' && !side) continue
    if (item.place === 'centre' && side && attempt < 20) continue
    let rotate = 0
    if (item.place === 'wall' && side) rotate = ROT[side]
    else if (d.w !== d.h && rng.chance(0.5)) rotate = 90
    const quarter = rotate === 90 || rotate === 270
    const fw = Math.max(1, Math.ceil(quarter ? d.h : d.w))
    const fh = Math.max(1, Math.ceil(quarter ? d.w : d.h))
    // Anchor so the back sits against the wall it faces.
    let ax = x
    let ay = y
    if (side === 'e' && item.place === 'wall') ax = x - fw + 1
    if (side === 's' && item.place === 'wall') ay = y - fh + 1
    const squares: number[] = []
    let ok = true
    for (let yy = ay; yy < ay + fh && ok; yy++)
      for (let xx = ax; xx < ax + fw && ok; xx++) {
        if (!g.inside(xx, yy) || !g.isFloor(xx, yy)) ok = false
        else if ((room.n !== undefined || room.has) && !inRoom(g, room, xx, yy)) ok = false
        else {
          const i = g.idx(xx, yy)
          if (g.used.has(i) || g.keepClear.has(i)) ok = false
          else squares.push(i)
        }
      }
    if (!ok) continue
    // Squares the object needs on its own (small things share a square only with nothing).
    const blocks = d.blocks !== 'none'
    if (blocks) {
      for (const i of squares) g.blocked.add(i)
      if (check && !g.allReachable(check.sx, check.sy)) {
        for (const i of squares) g.blocked.delete(i)
        continue
      }
    }
    for (const i of squares) g.used.add(i)
    const sh: Shape = {
      type: 'object',
      cell: formatCell({ col: ax, row: ay }),
      what: item.what,
      ...(rotate ? { rotate } : {}),
      ...(item.color ? { color: item.color } : {})
    }
    return sh
  }
  return null
}

/** Furnish a room for its purpose. */
export function furnish(g: CellGrid, room: Room, purpose: Purpose, rng: Rng, check: { sx: number; sy: number } | null, amount: 'none' | 'light' | 'full'): Shape[] {
  if (amount === 'none') return []
  const out: Shape[] = []
  for (const item of purpose.items) {
    let n = rng.int(item.n[0], item.n[1])
    if (amount === 'light') n = Math.ceil(n / 2)
    const area = (room.x1 - room.x0 + 1) * (room.y1 - room.y0 + 1)
    n = Math.min(n, Math.max(1, Math.floor(area / 4)))
    let placed = 0
    for (let k = 0; k < n; k++) {
      const sh = placeItem(g, room, item, rng, check)
      if (sh) {
        out.push(sh)
        placed++
      }
    }
    if (placed) room.contents.push(placed > 1 ? `${placed} × ${objectDef(item.what).about}` : objectDef(item.what).about)
  }
  return out
}

/** A light in a room for its purpose (and the brazier or candles that make it). */
export function lightRoom(g: CellGrid, room: Room, purpose: Purpose, rng: Rng, level: 'none' | 'few' | 'many'): Shape[] {
  if (level === 'none') return []
  const kind = purpose.light ?? 'torch'
  const chance = level === 'many' ? 0.9 : 0.45
  if (kind === 'none' && level !== 'many') return []
  if (!rng.chance(chance)) return []
  const spots: [number, number][] = []
  for (let y = room.y0; y <= room.y1; y++)
    for (let x = room.x0; x <= room.x1; x++) if (inRoom(g, room, x, y) && !g.blocked.has(g.idx(x, y))) spots.push([x, y])
  if (!spots.length) return []
  const wallSpots = spots.filter(([x, y]) => wallSide(g, x, y))
  const [x, y] = rng.pick(wallSpots.length ? wallSpots : spots)
  const cell = formatCell({ col: x, row: y })
  if (kind === 'brazier') {
    room.contents.push('a lit brazier')
    const free = !g.used.has(g.idx(x, y))
    if (free) g.used.add(g.idx(x, y))
    return [...(free ? [{ type: 'object', cell, what: 'brazier' } as Shape] : []), { type: 'light', cell, bright: 10, dim: 10, color: '#ff9a3c' }]
  }
  if (kind === 'candles') {
    room.contents.push('candlelight')
    return [{ type: 'light', cell, bright: 5, dim: 10, color: '#ffd27a' }]
  }
  room.contents.push('a torch on the wall')
  return [{ type: 'light', cell, bright: 20, dim: 20, color: '#ffb347' }]
}
