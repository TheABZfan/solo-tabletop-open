import type { SellOffer } from '../shared/places'
import { formatCoins, parsePrice } from '../shared/places'
import { categoryOf } from '../shared/itemCategory'
import { weightFor } from '../shared/loot'
import type { Item } from '../shared/sheet'
import { TableError } from './jsonStore'
import { currencyOf, currentView } from './places'
import type { Table } from './table'

// Selling at a shop: the GM sets the shop's rate and what it wants; the app knows what things cost new. Anything
// without a known price, anything magic or unidentified, and any shop with no rate set is a talk with the shopkeeper.

function shopOnShow(t: Table, cardId: string): NonNullable<NonNullable<ReturnType<Table['cards']['get']>>['shop']> & { place: string } {
  const v = currentView(t)
  if (v.kind !== 'card' || v.id !== cardId.toLowerCase()) throw new TableError('That shop is not on the table any more.')
  const card = t.cards.get(cardId)
  if (!card?.shop) throw new TableError('There is no shop here.')
  return { ...card.shop, place: card.shop.name ?? card.name }
}

/** What one of these costs new, in the smallest coin: written on the item, or from the wares of a shop they know, or the rules' price lists. */
function priceNew(t: Table, it: Item, rules: Map<string, number> | null): number | null {
  const currency = currencyOf(t)
  const read = (s: string): number | null => {
    try {
      return parsePrice(s, currency)
    } catch {
      return null
    }
  }
  if (it.value) return read(it.value)
  const name = it.name.trim().toLowerCase()
  for (const [id, c] of t.cards.entries()) {
    // Only shops they have been to: a price in one the GM has only prepared is not their to see.
    if (!t.visits.get(id)) continue
    const w = c.shop?.wares.find((x) => !x.hidden && x.name.trim().toLowerCase() === name)
    const p = w ? read(w.price) : null
    if (p !== null) return p / (w!.bundle ?? 1)
  }
  return rules ? (weightFor(rules, it.name) ?? null) : null
}

const wanted = (it: Item, wants: string[] | undefined): boolean => {
  if (!wants?.length) return true
  const cat = categoryOf(it)
  const name = it.name.toLowerCase()
  return wants.some((w) => {
    const x = w.trim().toLowerCase()
    return cat === x || name.includes(x.replace(/s$/, ''))
  })
}

/** The Sell list for the shop on show: a price where the app can give one, else "Ask". */
export async function sellOffers(t: Table, cardId: string): Promise<SellOffer[]> {
  const shop = shopOnShow(t, cardId)
  const pc = t.sheets.list().find((s) => s.kind === 'pc')
  if (!pc) return []
  const rules = await t.itemPrices().catch(() => null)
  // What they are wearing or holding comes last, away from a quick click.
  return [...pc.inventory]
    .filter((it) => it.qty > 0)
    .sort((a, b) => Number(!!a.equipped) - Number(!!b.equipped))
    .map((it) => {
      const base = { id: it.id, name: it.name, qty: it.qty, ...(it.notes ? { notes: it.notes } : {}), ...(it.equipped ? { equipped: true } : {}) }
      const cat = categoryOf(it)
      if (!shop.buys) return { ...base, each: null }
      if (!wanted(it, shop.buys.wants)) return { ...base, each: null, refused: true }
      if (it.secret || it.attuned || cat === 'magic') return { ...base, each: null }
      const cost = priceNew(t, it, rules)
      return cost ? { ...base, each: cost * shop.buys.rate, cost } : { ...base, each: null }
    })
}

/** The player sells: the item leaves their sheet and the coins arrive on it (Undo puts both back). */
export async function playerSell(t: Table, cardId: string, itemId: string, count: number): Promise<{ text: string }> {
  if (t.stage.busy) throw new TableError("The GM's turn is playing. Wait until it's done (or press Skip).")
  const offer = (await sellOffers(t, cardId)).find((o) => o.id === itemId)
  if (!offer) throw new TableError("You don't have that any more.")
  if (offer.each === null) throw new TableError('Ask the shopkeeper about that one.')
  if (!(Number.isInteger(count) && count >= 1 && count <= offer.qty)) throw new TableError(`You have ${offer.qty}.`)
  const currency = currencyOf(t)
  const gain = Math.floor(offer.each * count + 1e-6)
  if (gain < 1) throw new TableError("It isn't worth a coin.")
  const pc = t.sheets.list().find((s) => s.kind === 'pc')!
  const got = formatCoins(gain, currency)
  const ch = await t.sheets.update(pc.id, (s) => {
    const values = { ...s.values }
    let left = gain
    for (const c of [...currency].filter((x) => x.key !== 'ep' && x.key !== 'pp').sort((a, b) => b.value - a.value)) {
      const n = Math.floor(left / c.value)
      if (n) values[c.key] = (Number(values[c.key] ?? 0) || 0) + n
      left -= n * c.value
    }
    const inventory = s.inventory.map((it) => (it.id === itemId ? { ...it, qty: it.qty - count } : it)).filter((it) => it.id !== itemId || it.qty > 0)
    return { ...s, values, inventory }
  })
  const what = count > 1 ? `${count} × ${offer.name}` : offer.name
  const { place } = shopOnShow(t, cardId)
  await t.sheetDone(ch, `${t.playerName} sells ${what} for ${got} at ${place}.`, `selling ${what}`, `${pc.name} sells ${what} for ${got} at ${place}.`)
  return { text: `Sold ${what} for ${got}.` }
}
