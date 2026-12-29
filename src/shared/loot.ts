import { z } from 'zod'
import { evalFormula, makeCalc, slugId, type Item, type ItemView, type Sheet, type SystemSheet } from './sheet'
import { DEFAULT_CURRENCY, parsePrice, type Coin, type Purse } from './places'

/**
 * Loot: piles of treasure the GM puts down (on a scene card, or as a sack on a battlemap
 * square) and the party stash. The player moves things from a pile onto their sheet, a companion
 * or the stash; coins can be split evenly. Files: loot/<id>.json, loot/party-stash.json.
 */

export const STASH_ID = 'party-stash'
export const LOOT_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/

const Id = z.string().max(64).regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, 'Use letters, digits, - and _')

export const SecretSchema = z.object({
  name: z.string().min(1).max(80),
  notes: z.string().max(1000).optional(),
  value: z.string().max(40).optional(),
  rules: z.string().max(120).optional(),
  attunement: z.boolean().optional()
})
export type Secret = z.infer<typeof SecretSchema>

export const LootItemSchema = z.object({
  id: Id.optional(),
  name: z.string().min(1).max(80),
  qty: z.number().int().min(0).default(1),
  /** Pounds, for one. */
  weight: z.number().min(0).optional(),
  /** What it's worth ("50 gp"). */
  value: z.string().max(40).optional(),
  notes: z.string().max(1000).optional(),
  /** A resource on the sheet these add to (ammunition: "Arrows"). */
  ammo: z.string().max(64).optional(),
  /** Not seen yet (the GM reveals it later). */
  hidden: z.boolean().optional(),
  /** Unidentified: name and notes are what it looks like; the real item is here. */
  secret: SecretSchema.optional()
})
export type LootItemInput = z.input<typeof LootItemSchema>
export type LootItem = z.infer<typeof LootItemSchema> & { id: string }

export const LootPlaceSchema = z.union([
  z.object({ card: z.string().min(1).max(64) }),
  z.object({ scene: z.string().min(1).max(64), cell: z.string().min(2).max(9) })
])
export type LootPlace = z.infer<typeof LootPlaceSchema>

export const LootPileSchema = z.object({
  name: z.string().min(1).max(80),
  /** One line the player sees ("Under the loose flagstone"). */
  note: z.string().max(300).optional(),
  /** Where it is. None for the stash (it goes with the party). */
  place: LootPlaceSchema.optional(),
  /** The whole pile is not seen yet. */
  hidden: z.boolean().optional(),
  items: z.array(LootItemSchema).default([]),
  coins: z.record(z.string(), z.number().int().min(0)).default({})
})
export type LootPileInput = z.input<typeof LootPileSchema>
export type LootPile = Omit<z.infer<typeof LootPileSchema>, 'items'> & { items: LootItem[] }

/** Give every item an id (from its name) so it can be found again. */
export function pileWithIds(p: z.infer<typeof LootPileSchema>): LootPile {
  const seen = new Set<string>()
  return {
    ...p,
    items: p.items.map((x) => {
      let id = x.id ?? slugId(x.name)
      const base = id
      for (let n = 2; seen.has(id.toLowerCase()); n++) id = `${base}-${n}`
      seen.add(id.toLowerCase())
      return { ...x, id }
    })
  }
}

export interface LootItemView {
  id: string
  name: string
  qty: number
  weight?: number
  value?: string
  notes?: string
  unidentified?: true
}

export interface LootPileView {
  id: string
  name: string
  note?: string
  place?: LootPlace
  items: LootItemView[]
  coins: Purse
  /** Total weight of what the player can see (pounds). */
  weight: number
}

export interface LootState {
  /** Piles the player can see now: on the scene card on show, or sacks on squares of the battlemap they have seen. */
  piles: LootPileView[]
  stash: LootPileView
  /** The campaign tracks carrying weight. */
  encumbrance: boolean
  currency: Coin[]
}

/** What the window may see of one item: hidden items never, an unidentified item without its secret. */
export function lootItemView(it: LootItem): LootItemView {
  return {
    id: it.id,
    name: it.name,
    qty: it.qty,
    ...(it.weight !== undefined ? { weight: it.weight } : {}),
    ...(it.value && !it.secret ? { value: it.value } : {}),
    ...(it.notes ? { notes: it.notes } : {}),
    ...(it.secret ? { unidentified: true as const } : {})
  }
}

export function pileView(id: string, p: LootPile): LootPileView {
  const items = p.items.filter((i) => !i.hidden && i.qty > 0).map(lootItemView)
  return {
    id,
    name: p.name,
    ...(p.note ? { note: p.note } : {}),
    ...(p.place ? { place: p.place } : {}),
    items,
    coins: Object.fromEntries(Object.entries(p.coins).filter(([, n]) => n > 0)),
    weight: round1(items.reduce((s, i) => s + (i.weight ?? 0) * i.qty, 0))
  }
}

export function emptyStash(): LootPile {
  return { name: 'Party stash', items: [], coins: {} }
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10
}

/** Is there anything left the player could take? */
export function pileEmpty(p: LootPile): boolean {
  return !p.items.some((i) => i.qty > 0) && !Object.values(p.coins).some((n) => n > 0)
}

// ---------------------------------------------------------------- items between piles and sheets

/** Two items are "the same thing" (and join into one stack) when name and secret match. */
export function sameThing(a: { name: string; secret?: Secret }, b: { name: string; secret?: Secret }): boolean {
  return a.name.toLowerCase() === b.name.toLowerCase() && JSON.stringify(a.secret ?? null) === JSON.stringify(b.secret ?? null)
}

/** The fields that travel with an item, whatever list it's in. */
export interface Thing {
  name: string
  weight?: number
  value?: string
  notes?: string
  secret?: Secret
  ammo?: string
}

export function thingOf(x: Thing): Thing {
  return {
    name: x.name,
    ...(x.weight !== undefined ? { weight: x.weight } : {}),
    ...(x.value ? { value: x.value } : {}),
    ...(x.notes ? { notes: x.notes } : {}),
    ...(x.secret ? { secret: x.secret } : {}),
    ...(x.ammo ? { ammo: x.ammo } : {})
  }
}

function freshId(ids: Set<string>, name: string): string {
  const base = slugId(name)
  let id = base
  for (let k = 2; ids.has(id.toLowerCase()); k++) id = `${base}-${k}`
  return id
}

/** Add `qty` of a thing to a list of items (joining a stack of the same thing). */
export function addThing<T extends { id: string; name: string; qty: number; secret?: Secret }>(list: T[], thing: Thing, qty: number, make: (id: string) => T): T[] {
  const same = list.find((x) => sameThing(x, thing))
  if (same) return list.map((x) => (x === same ? { ...x, qty: x.qty + qty } : x))
  const ids = new Set(list.map((x) => x.id.toLowerCase()))
  return [...list, make(freshId(ids, thing.name))]
}

/** Take `qty` of an item out of a list (an item at 0 is removed). */
export function takeThing<T extends { id: string; qty: number }>(list: T[], id: string, qty: number): T[] {
  return list.flatMap((x) => (x.id !== id ? [x] : x.qty - qty > 0 ? [{ ...x, qty: x.qty - qty }] : []))
}

export function sheetItemOf(thing: Thing, id: string, qty: number): Item {
  const { ammo: _a, ...rest } = thing
  return { id, qty, ...rest }
}

export function lootItemOf(thing: Thing, id: string, qty: number): LootItem {
  return { id, qty, ...thing }
}

// ---------------------------------------------------------------- coins

/**
 * Split coins evenly between `n` people, each coin type on its own. What doesn't divide
 * is the leftover (it goes to the stash).
 */
export function splitCoins(coins: Purse, n: number): { share: Purse; leftover: Purse } {
  const share: Purse = {}
  const leftover: Purse = {}
  for (const [k, v] of Object.entries(coins)) {
    const have = Math.max(0, Math.floor(v))
    if (!have) continue
    const each = n > 0 ? Math.floor(have / n) : 0
    if (each) share[k] = each
    if (have - each * n) leftover[k] = have - each * n
  }
  return { share, leftover }
}

export function addPurse(a: Purse, b: Purse, sign = 1): Purse {
  const out: Purse = { ...a }
  for (const [k, v] of Object.entries(b)) out[k] = (out[k] ?? 0) + sign * v
  return out
}

export function coinCount(p: Purse): number {
  return Object.values(p).reduce((s, n) => s + Math.max(0, n), 0)
}

/** Coins as words, biggest first ("3 gp, 12 sp"). */
export function coinsText(p: Purse, currency: Coin[] = DEFAULT_CURRENCY): string {
  const parts = [...currency]
    .sort((a, b) => b.value - a.value)
    .filter((c) => (p[c.key] ?? 0) > 0)
    .map((c) => `${p[c.key]} ${c.label ?? c.key}`)
  return parts.join(', ') || 'no coins'
}

// ---------------------------------------------------------------- carrying weight

export const DEFAULT_COINS_PER_POUND = 50

/** Pounds a sheet carries: items (weight × qty) and, when the system says so, coins. */
export function carriedWeight(sheet: Pick<Sheet, 'inventory' | 'values'>, sys: SystemSheet | null): number {
  const items = sheet.inventory.reduce((s, it) => s + (it.weight ?? 0) * it.qty, 0)
  const cpl = sys?.carrying?.coinsPerPound
  let coins = 0
  if (cpl && sys?.currency) for (const c of sys.currency) coins += Math.max(0, Number(sheet.values[c.key] ?? 0) || 0)
  return round1(items + (cpl ? coins / cpl : 0))
}

/** How many pounds a sheet can carry (null when the system has no rule for it). */
export function carryCapacity(sheet: Pick<Sheet, 'values' | 'overrides'>, sys: SystemSheet | null): number | null {
  const c = sys?.carrying
  if (!c || !sys) return null
  let base: number
  try {
    base = evalFormula(c.capacity, makeCalc(sheet, sys))
  } catch {
    return null
  }
  let factor = 1
  if (c.sizeField) {
    const size = String(sheet.values[c.sizeField] ?? sys.fields[c.sizeField]?.default ?? '').trim().toLowerCase()
    factor = c.sizeFactors?.[size] ?? 1
  }
  return round1(Math.max(0, base * factor))
}

export function carrying(sheet: Sheet, sys: SystemSheet | null): { carried: number; capacity: number; over: boolean; overText: string } | null {
  const capacity = carryCapacity(sheet, sys)
  if (capacity === null) return null
  const carried = carriedWeight(sheet, sys)
  return { carried, capacity, over: carried > capacity, overText: sys?.carrying?.overText ?? 'Over capacity.' }
}

/** Weight from an item list for display (pounds, one decimal). */
export function listWeight(items: (ItemView | LootItemView)[]): number {
  return round1(items.reduce((s, it) => s + (it.weight ?? 0) * it.qty, 0))
}

// ---------------------------------------------------------------- weights from the rules (SRD equipment tables)

/** "8 lb.", "1/2 lb.", "1¼ lb." → pounds; null when there's no number ("—", "Varies"). */
export function parsePounds(cell: string): number | null {
  const s = cell.replace(/¼/g, ' 1/4').replace(/½/g, ' 1/2').replace(/¾/g, ' 3/4').trim()
  const m = /^(\d+(?:\.\d+)?)?\s*(?:(\d+)\/(\d+))?\s*lb/i.exec(s)
  if (!m || (!m[1] && !m[2])) return null
  return (m[1] ? Number(m[1]) : 0) + (m[2] ? Number(m[2]) / Number(m[3]) : 0)
}

const cleanName = (s: string): string =>
  s
    .replace(/\*|_/g, '')
    .replace(/\(.*?\)/g, '')
    .replace(/[’']/g, "'")
    .trim()
    .toLowerCase()

/** Item weights from rules text: Markdown tables with a Weight column, and "## Name … **Weight:** 8 lb." entries. */
export function weightsFromRules(md: string, into: Map<string, number> = new Map()): Map<string, number> {
  const lines = md.split(/\r?\n/)
  let weightCol = -1
  let heading = ''
  for (const line of lines) {
    const h = /^#{2,4}\s+(.+)$/.exec(line)
    if (h) heading = cleanName(h[1])
    const w = /^\s*[-*]\s*\*\*Weight:?\*\*:?\s*(.+)$/i.exec(line)
    if (w && heading) {
      const lb = parsePounds(w[1])
      if (lb !== null && !into.has(heading)) into.set(heading, lb)
      continue
    }
    if (!line.trim().startsWith('|')) {
      weightCol = -1
      continue
    }
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
    if (cells.every((c) => /^:?-+:?$/.test(c))) continue
    const wi = cells.findIndex((c) => /^weight$/i.test(c))
    if (wi > 0) {
      weightCol = wi
      continue
    }
    if (weightCol > 0 && cells[0] && !/^\*\*/.test(cells[0])) {
      const lb = parsePounds(cells[weightCol] ?? '')
      const name = cleanName(cells[0])
      if (lb !== null && name && !into.has(name)) into.set(name, lb)
    }
  }
  return into
}

/**
 * What equipment costs new, each, in copper: tables with a Cost or Price column (an Amount column or "(20)" in the
 * name means the price is for that many), and "#### Acid (25 GP)" headings.
 */
export function pricesFromRules(md: string, into: Map<string, number> = new Map()): Map<string, number> {
  const put = (name: string, price: string, many: number): void => {
    const key = cleanName(name)
    if (!key || into.has(key)) return
    try {
      const cp = parsePrice(price.replace(/\*/g, ''))
      if (cp > 0) into.set(key, cp / Math.max(1, many))
    } catch {
      // "Varies", a dash: no price.
    }
  }
  let cost = -1
  let amount = -1
  for (const line of md.split(/\r?\n/)) {
    const h = /^#{2,5}\s+(.+?)\s*\((\d[\d,]*\s*[CSEGP]P)\)\s*$/i.exec(line)
    if (h) put(h[1], h[2], 1)
    if (!line.trim().startsWith('|')) {
      cost = amount = -1
      continue
    }
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())
    const ci = cells.findIndex((c) => /^\**(cost|price)\**$/i.test(c))
    if (ci > 0) {
      cost = ci
      amount = cells.findIndex((c) => /^\**amount\**$/i.test(c))
      continue
    }
    if (cost > 0 && cells[0] && cells[cost]) put(cells[0], cells[cost], Number(amount > 0 ? cells[amount] : /\((\d+)\)/.exec(cells[0])?.[1]) || 1)
  }
  return into
}

/** Look a weight up by name ("Longsword", "Potion of Healing", "Rope, Hempen" all fine). */
export function weightFor(weights: Map<string, number>, name: string): number | undefined {
  const k = cleanName(name)
  if (weights.has(k)) return weights.get(k)
  const flipped = k.includes(',') ? k.split(',').map((x) => x.trim()).reverse().join(' ') : null
  if (flipped && weights.has(flipped)) return weights.get(flipped)
  const singular = k.replace(/s$/, '')
  return weights.get(singular)
}
