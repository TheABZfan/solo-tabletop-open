/**
 * Inventory categories (the player, 2026-12-18): every item sits under a heading on the Inventory tab
 * so a long pack reads at a glance. An item may carry its own `category` (the player picks it on their
 * sheet, the GM can set it); without one, the app guesses from the name. The same list serves
 * every game system.
 */

export const INVENTORY_CATEGORIES = [
  { id: 'weapons', label: 'Weapons', short: 'Weapons' },
  { id: 'armour', label: 'Armour and shields', short: 'Armour' },
  { id: 'ammunition', label: 'Ammunition', short: 'Ammo' },
  { id: 'consumables', label: 'Consumables', short: 'Consumables' },
  { id: 'magic', label: 'Magic items', short: 'Magic' },
  { id: 'tools', label: 'Tools and instruments', short: 'Tools' },
  { id: 'gear', label: 'Adventuring gear', short: 'Gear' },
  { id: 'clothing', label: 'Clothing', short: 'Clothing' },
  { id: 'valuables', label: 'Valuables', short: 'Valuables' },
  { id: 'documents', label: 'Papers, keys and tokens', short: 'Papers' },
  { id: 'misc', label: 'Miscellaneous', short: 'Misc' }
] as const

export type InventoryCategory = (typeof INVENTORY_CATEGORIES)[number]['id']
export const CATEGORY_IDS = INVENTORY_CATEGORIES.map((c) => c.id) as InventoryCategory[]

/** The short name, for the small picker on each item. */
export function categoryShort(id: string): string {
  return INVENTORY_CATEGORIES.find((c) => c.id === id)?.short ?? 'Misc'
}

export function categoryLabel(id: string): string {
  return INVENTORY_CATEGORIES.find((c) => c.id === id)?.label ?? 'Miscellaneous'
}

/** First matching rule wins, so the order matters ("Potion of Healing" before "… of …" magic, "Shield +2" before weapons). */
const RULES: [InventoryCategory, RegExp][] = [
  ['ammunition', /\b(arrows?|bolts?|sling bullets?|bullets|blowgun (darts|needles)|needles|cartridges?|powder and shot)\b/],
  ['tools', /\b(tools|toolkit|[a-z']+ kit|kit)\b|\bsupplies\b|\b(lute|fiddle|viol|violin|flute|pipes|bagpipes|drum|lyre|harp|dulcimer|shawm|horn of [a-z]+ music)\b|\b(spyglass|telescope|compass|compass-sundial|magnifying glass|hourglass|scale, merchant)\b/],
  ['consumables', /\b(potions?|elixirs?|philter|draught|tonic|salve|ointment|oil|oils|scrolls? of|scroll\b(?! case)|rations?|oats|food|holy water|acid(?!-)|alchemist's fire|antidote|antitoxin|poison|bomb|mutagen|bandages?|healing (potion|draught))\b/],
  ['armour', /\b(armou?r|shield|buckler|mail|chainmail|chain shirt|breastplate|half plate|plate|plates|brigandine|jack|hauberk|cuirass|helm|helmet|steel cap|byrnie|gambeson|hide armou?r|padded|studded leather|scale)\b/],
  ['magic', /\b(staff|wand|rod) of [a-z]/],
  [
    'weapons',
    /\b([a-z]*sword|[a-z]*swords|dagger|daggers|knife|axe|handaxe|battleaxe|greataxe|[a-z]*bow|crossbow|mace|maul|morningstar|flail|glaive|halberd|lance|fire-lance|pike|spear|javelins?|trident|whip|warhammer|hammer|light hammer|club|greatclub|cudgel|quarterstaff|staff|sickle|scythe|scimitar|rapier|kukri|kama|katana|falchion|sling|blowgun|war pick|pick|musket|pistol|firearm|darts?|shuriken|starknife|bola|boomerang|sword-cane|nunchaku|sai)\b/
  ],
  [
    'magic',
    /\b(ring|cloak|cape|boots|eyes|brooch|amulet|periapt|pearl|gem|stone|wand|rod|staff|gloves|gauntlets|belt|bracers|circlet|headband|robe|mantle|necklace|slippers|goggles|figurine|medallion|deck|cube|carpet|broom|horn|bag|lantern|helm) of (?!oil|oats|iron\b)|\b(wand|rod|luckstone|ioun|driftglobe|talisman|bag of holding|portable hole|trophy)\b|\+\d/
  ],
  ['documents', /\b(letters?|notes?|papers?|book|pay book|tally-book|account book|reckonings|map|maps|warrant|writ|deed|charter|contract|terms|guest list|names|written answer|toast|ledger|journal|diary|folder|tickets?|token|tokens|tally|keys?|seal(?!-)|passes?|orders|copy of)\b/],
  ['clothing', /\b(clothes|clothing|gown|jacket|coat|cloak|cape|boots|hat|scarf|hood|gloves|tunic|trousers|dress|vestments|robes?|shawl|belt)\b/],
  ['valuables', /\b\d+ ?(gp|sp|pp)\b|\b(diamond|ruby|emerald|sapphire|pearl|gems?|jewel|jewels|jewellery|jewelry|signet|gold ring|silver ring|tie-pin|necklace|coins?|thrones|crowns|gold bar|ingot|pocket watch|chain of office|silver spoon|seal-weight)\b/],
  [
    'gear',
    /\b(backpack|pack|bedroll|rope|tinderbox|torch|torches|waterskin|lantern|chain|manacles|lock|whistle|pole|chalk|caltrops|ball bearings|quiver|crowbar|pitons?|tent|blanket|candles?|tapers|flasks?|bag|sack|pouch|case|chest|strongbox|mirror|wrap|net|pins|anchor|focus|holy symbol|religious symbol|symbol of|spellbook|inks?|crate|needle-case|signal horn|grappling hook|bottle|vial|shovel|ladder|hammock|bell|mess kit|soap|lamp|spikes)\b/
  ]
]

/** A guess from the item's name (its main name first, then the words in brackets), or the sheet's matching weapon attack. */
export function guessCategory(name: string, attackNames: readonly string[] = []): InventoryCategory {
  const full = name.toLowerCase()
  const main = full.replace(/\([^)]*\)/g, ' ').replace(/\*[^*]*\*/g, ' ')
  for (const text of [main, full]) for (const [cat, re] of RULES) if (re.test(text)) return cat
  const bare = main.replace(/[^a-z' -]/g, ' ').trim().replace(/s$/, '')
  if (bare && attackNames.some((a) => a.toLowerCase().includes(bare))) return 'weapons'
  return 'misc'
}

/** The item's own category if it has a known one, else the guess. */
export function categoryOf(it: { name: string; category?: string }, attackNames: readonly string[] = []): InventoryCategory {
  return it.category && (CATEGORY_IDS as string[]).includes(it.category) ? (it.category as InventoryCategory) : guessCategory(it.name, attackNames)
}
