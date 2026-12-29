import path from 'node:path'
import { randomInt } from 'node:crypto'
import { z } from 'zod'
import { atomicWriteJson, exists, readText } from './fileStore'
import { TableError } from './jsonStore'
import type { Table } from './table'
import {
  ITEM_KINDS,
  ITEM_RARITIES,
  SETTLEMENTS,
  drawItems,
  matchItem,
  partyLevel,
  partyOf,
  shopCount,
  type DrawnItem,
  type ItemRarity,
  type MagicItem,
  type Rng,
  type Settlement,
  type SheetLike
} from '../shared/magicItems'

// The campaign's magic item history (item-history.json) and the draw the GM uses for every
// magic item in loot and shops. The player never sees this file or the draws.

export const HISTORY_FILE = 'item-history.json'

const HOWS = ['owned', 'drawn', 'loot', 'shop', 'story', 'hand-picked', 'rerolled'] as const

export const HistoryEntrySchema = z.object({
  name: z.string().min(1).max(120),
  key: z.string().max(120),
  family: z.string().max(120),
  category: z.string().max(20).optional(),
  rarity: z.string().max(20).optional(),
  consumable: z.boolean().optional(),
  /** owned: found on a sheet or pile when the history began; drawn: rolled, not placed yet; loot/shop: placed; story: a story item; hand-picked: placed without a roll; rerolled: rolled, then swapped. */
  how: z.enum(HOWS),
  at: z.string().max(40),
  note: z.string().max(300).optional()
})
export type HistoryEntry = z.infer<typeof HistoryEntrySchema>

export const HistorySchema = z.object({
  schemaVersion: z.literal(1),
  /** The history was filled from the sheets, piles and shops already there. */
  seeded: z.boolean().default(false),
  entries: z.array(HistoryEntrySchema).default([])
})
export type History = z.infer<typeof HistorySchema>

const cryptoRng: Rng = () => randomInt(0, 2 ** 32) / 2 ** 32

function historyPath(t: Table): string {
  return path.join(t.dir, HISTORY_FILE)
}

export async function readHistory(t: Table): Promise<History> {
  const file = historyPath(t)
  if (!(await exists(file))) return { schemaVersion: 1, seeded: false, entries: [] }
  try {
    const r = HistorySchema.safeParse(JSON.parse(await readText(file)))
    if (r.success) return r.data
  } catch {
    // fall through
  }
  throw new TableError(`${HISTORY_FILE} is damaged. Fix or delete it (deleting it means old items can come up again).`)
}

let queue: Promise<unknown> = Promise.resolve()

/** Change the history one writer at a time. */
export function updateHistory<R>(t: Table, fn: (h: History) => R | Promise<R>): Promise<R> {
  const run = queue.then(async () => {
    const h = await readHistory(t)
    const r = await fn(h)
    await atomicWriteJson(historyPath(t), h)
    return r
  })
  queue = run.catch(() => undefined)
  return run
}

const now = (): string => new Date().toISOString()

function entryOf(it: MagicItem, how: HistoryEntry['how'], extra: Partial<HistoryEntry> = {}): HistoryEntry {
  return { name: it.name, key: it.key, family: it.family, category: it.category, consumable: it.consumable || undefined, how, at: now(), ...extra }
}

/** Every item name the party has: sheets (pc and companions), loot piles, the stash and shop wares. */
function namesInCampaign(t: Table): string[] {
  const out: string[] = []
  for (const s of t.sheets.list()) {
    if (s.kind !== 'pc' && s.kind !== 'companion') continue
    for (const i of s.inventory) out.push(i.secret?.name ?? i.name)
  }
  for (const [, p] of t.loot.entries()) for (const i of p.items ?? []) out.push(i.secret?.name ?? i.name)
  for (const id of t.cards.ids()) for (const w of t.cards.get(id)?.shop?.wares ?? []) out.push(w.name)
  return out
}

/** On first use, fill the history from what is already in the campaign. */
export function seed(t: Table, h: History, pool: MagicItem[]): number {
  if (h.seeded) return 0
  const known = new Set(h.entries.map((e) => e.key))
  let n = 0
  for (const name of namesInCampaign(t)) {
    const it = matchItem(pool, name)
    if (!it || known.has(it.key)) continue
    known.add(it.key)
    h.entries.push(entryOf(it, 'owned', { note: `already in the campaign as "${name}"` }))
    n++
  }
  h.seeded = true
  return n
}

export const DrawShape = {
  for: z.enum(['loot', 'shop']).describe('loot: treasure found; shop: a merchant\'s magic stock'),
  count: z.number().int().min(1).max(12).optional().describe('How many items (loot default 1; shops default: random for the settlement size)'),
  rarity: z.enum(ITEM_RARITIES).optional().describe('Only for a set piece (the boss\'s own weapon, a hoard you planned). Left out: rolled from the party\'s level or the settlement size'),
  kind: z.enum(Object.keys(ITEM_KINDS) as [string, ...string[]]).optional().describe('arms (weapons, armour, shields, ammunition), arcana (wands, staffs, rods, scrolls), gear (wondrous items, rings), potions, or one type'),
  setting: z.string().max(120).optional().describe('A few words about the place ("drowned temple", "fire giant forge"): a nudge only, at most one item in three'),
  settlement: z.enum(Object.keys(SETTLEMENTS) as [Settlement, ...Settlement[]]).optional().describe('Shops: village, town, city or great city (default town)'),
  reroll: z
    .object({ name: z.string().min(1).max(120), reason: z.string().min(3).max(300) })
    .optional()
    .describe('Swap ONE item you just rolled for another of the same rarity, with the reason (kept in the history). Once per item.'),
  story: z
    .object({ name: z.string().min(1).max(120), reason: z.string().min(3).max(300) })
    .optional()
    .describe('Register a story item instead of rolling (a quest item, something foreshadowed, a reward the party earned on purpose)')
}
export const DrawSchema = z.object(DrawShape)
export type DrawArgs = z.infer<typeof DrawSchema>

function itemLine(n: number, d: DrawnItem): string {
  const it = d.item
  const att = it.attunement ? `, attunement${it.attuneBy.length ? ` by ${it.attuneBy.join('/')}` : ''}` : ''
  const varies = it.rarities.length > 1 ? ` (rarity varies: use the ${d.rarity} version)` : ''
  const suits = d.suits.length ? ` Suits: ${d.suits.join(', ')}.` : ' Suits: nobody in particular (to sell, trade or keep).'
  const price = d.price !== undefined ? ` Price: ${d.price.toLocaleString('en-GB')} gp.` : ''
  return `${n}. ${it.name} — ${d.rarity} ${it.category}${att}${varies}.${suits}${price} ${it.summary} [read: ${it.where}]`
}

/** Roll magic items (or reroll one, or register a story item) and record them. Returns the text for the GM. */
export async function drawMagicItems(t: Table, pool: MagicItem[], a: DrawArgs, rng: Rng = cryptoRng): Promise<string> {
  if (!pool.length) throw new TableError('The rules library has no magic items, so nothing can be rolled. Check the Rules folder in Settings.')
  const sheets = t.sheets.list() as unknown as SheetLike[]
  const party = partyOf(sheets)
  const pc = t.sheets.list().find((s) => s.kind === 'pc')
  const level = partyLevel(party, pc?.id)
  return updateHistory(t, (h) => {
    const seeded = seed(t, h, pool)
    const seededNote = seeded ? ` (The history now knows ${seeded} magic item${seeded === 1 ? '' : 's'} already in the campaign; those won't come up again.)` : ''

    if (a.story) {
      const it = matchItem(pool, a.story.name)
      if (it) h.entries.push(entryOf(it, 'story', { note: a.story.reason }))
      else h.entries.push({ name: a.story.name, key: a.story.name.toLowerCase(), family: a.story.name.toLowerCase(), how: 'story', at: now(), note: a.story.reason })
      return `Story item registered: ${it?.name ?? a.story.name}${it ? '' : ' (not in the rules library: homebrew is fine for story items)'}. Place it as usual.${seededNote}`
    }

    let req: Parameters<typeof drawItems>[4]
    if (a.reroll) {
      const i = [...h.entries].reverse().findIndex((e) => e.how === 'drawn' && e.name.toLowerCase() === a.reroll!.name.toLowerCase())
      if (i < 0) {
        const done = h.entries.some((e) => e.how === 'rerolled' && e.name.toLowerCase() === a.reroll!.name.toLowerCase())
        throw new TableError(done ? `${a.reroll.name} was already rerolled once; keep what came up.` : `"${a.reroll.name}" isn't an item you rolled and haven't placed yet.`)
      }
      const e = h.entries[h.entries.length - 1 - i]
      if (e.note?.startsWith('reroll of ')) throw new TableError(`${e.name} is already a reroll; keep it.`)
      e.how = 'rerolled'
      e.note = a.reroll.reason
      req = { for: a.for, count: 1, rarity: (e.rarity as ItemRarity) ?? undefined, kind: a.kind, setting: a.setting, settlement: a.settlement }
      const got = drawItems(pool, party, level, h.entries, req, rng)
      for (const d of got) h.entries.push(entryOf(d.item, 'drawn', { rarity: d.rarity, note: `reroll of ${e.name}` }))
      if (!got.length) return `No other ${e.rarity ?? ''} item is left to roll; keep ${e.name}.`
      return `Rerolled ${e.name} (${a.reroll.reason}):\n${got.map((d, n) => itemLine(n + 1, d)).join('\n')}`
    }

    const settlement = a.settlement ?? 'town'
    const count = a.count ?? (a.for === 'shop' ? shopCount(settlement, rng) : 1)
    if (count === 0) return `This ${settlement} has no magic items for sale right now.${seededNote}`
    req = { for: a.for, count, rarity: a.rarity, kind: a.kind, setting: a.setting, settlement }
    const got = drawItems(pool, party, level, h.entries, req, rng)
    for (const d of got) h.entries.push(entryOf(d.item, 'drawn', { rarity: d.rarity }))
    if (!got.length) return `Nothing left to roll with those limits (everything that fits was already owned or offered). Try without kind or rarity.${seededNote}`
    const head =
      a.for === 'shop'
        ? `Rolled ${got.length} magic item${got.length === 1 ? '' : 's'} for a shop in a ${settlement} (prices already include this merchant's mark-up or discount):`
        : `Rolled ${got.length} magic item${got.length === 1 ? '' : 's'} (party level ${level}):`
    const tail =
      '\nUse them as rolled: describe them to fit the place, but do not swap them for other items. Read the full text of any you don\'t know ' +
      '(lookup_rules) before describing it. Loot: put them in place_loot (unidentified ones keep the truth in secret). Shop: add them to the ' +
      'card\'s wares with these prices and stock 1. A reroll (reroll: {name, reason}) is for an item that truly breaks the story, once.'
    return `${head}\n${got.map((d, n) => itemLine(n + 1, d)).join('\n')}${tail}${seededNote}`
  })
}

/**
 * Check magic items the GM just put in loot or a shop against the history: a rolled (or story)
 * item is marked placed; anything else is marked hand-picked and the GM gets a reminder.
 * Names that are not magic items (rope, coins, gems) are ignored.
 */
export async function noteMagicItems(t: Table, pool: MagicItem[] | null, names: string[], how: 'loot' | 'shop'): Promise<string> {
  if (!pool?.length || !names.length) return ''
  const items = names.map((n) => ({ n, it: matchItem(pool, n) })).filter((x): x is { n: string; it: MagicItem } => !!x.it)
  if (!items.length) return ''
  return updateHistory(t, (h) => {
    seed(t, h, pool)
    const picked: string[] = []
    for (const { n, it } of items) {
      const open = [...h.entries].reverse().find((e) => e.key === it.key && (e.how === 'drawn' || e.how === 'story'))
      if (open) {
        if (open.how === 'drawn') open.how = how
        continue
      }
      // Already placed this way before (a shop card saved again with its old stock): nothing new to note.
      if (how === 'shop' && h.entries.some((e) => e.key === it.key && (e.how === 'shop' || (e.how === 'hand-picked' && e.note?.startsWith('shop:'))))) continue
      h.entries.push(entryOf(it, 'hand-picked', { note: `${how}: "${n}"` }))
      picked.push(it.name)
    }
    if (!picked.length) return ''
    return (
      `\nReminder: ${picked.join(', ')} ${picked.length === 1 ? 'was' : 'were'} not rolled. Magic items in loot and shops come from ` +
      'draw_magic_items (a story item: register it with draw_magic_items story: {name, reason} first). Left in place and noted in the history.'
    )
  })
}

/** Names of the magic-item-looking things in a list of loot items or wares (real names of unidentified ones). */
export function namesOf(list: { name: string; secret?: { name: string } }[] | undefined): string[] {
  return (list ?? []).map((i) => i.secret?.name ?? i.name)
}
