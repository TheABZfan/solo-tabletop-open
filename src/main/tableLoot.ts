import path from 'node:path'
import { z } from 'zod'
import { FolderStore } from './placesStore'
import { TableError } from './jsonStore'
import { fogRows, squareSeen } from './fog'
import { currentView, currencyOf } from './places'
import { campaignOption } from './campaignOptions'
import { squareRef } from './floorRefs'
import { applyPatches, describePatches } from '../shared/sheetOps'
import { findIn, isShown, type Item, type Sheet } from '../shared/sheet'
import type { Purse } from '../shared/places'
import {
  LOOT_ID_RE,
  LootItemSchema,
  LootPileSchema,
  LootPlaceSchema,
  STASH_ID,
  addPurse,
  addThing,
  carrying,
  coinCount,
  coinsText,
  emptyStash,
  lootItemOf,
  pileEmpty,
  pileView,
  pileWithIds,
  sheetItemOf,
  splitCoins,
  weightFor,
  takeThing,
  thingOf,
  type LootItem,
  type LootPile,
  type LootPileView,
  type LootState,
  type Thing
} from '../shared/loot'
import type { PileUndo, UndoEntry } from './sheetActions'
import type { SheetResult } from '../shared/sheet'
import type { Table } from './table'
import type { StepOutcome } from './stage'
import { namesOf, noteMagicItems } from './magicItemDraw'

// Loot piles, the party stash, moving things between piles and sheets, coin splits, and
// unidentified items. The player's moves are checked here (the window is not trusted).

export type LootStore = FolderStore<typeof LootPileSchema>

export function lootStore(campaignDir: string): LootStore {
  return new FolderStore(path.join(campaignDir, 'loot'), 'loot', LootPileSchema)
}

// ---------------------------------------------------------------- reading

export function getPile(t: Table, id: string): LootPile | undefined {
  const raw = t.loot.get(id)
  if (raw) return pileWithIds(raw)
  return id === STASH_ID ? emptyStash() : undefined
}

/** Every pile (not the stash), with ids. */
export function allPiles(t: Table): [string, LootPile][] {
  return t.loot
    .entries()
    .filter(([id]) => id !== STASH_ID)
    .map(([id, p]) => [id, pileWithIds(p)])
}

/** Find a pile by id or name. */
export function findPile(t: Table, ref: string): { id: string; pile: LootPile } {
  const k = ref.trim().toLowerCase()
  if (k === STASH_ID || k === 'stash' || k === 'party stash') return { id: STASH_ID, pile: getPile(t, STASH_ID)! }
  const hit = allPiles(t).find(([id, p]) => id === k || p.name.toLowerCase() === k)
  if (!hit) throw new TableError(`There is no loot pile "${ref}". Piles: ${allPiles(t).map(([id, p]) => `${p.name} (id ${id})`).join(', ') || 'none'}, and the party stash (id ${STASH_ID}).`)
  return { id: hit[0], pile: hit[1] }
}

/** Is this battlemap square one the party sees now or has explored? (Always, when fog is off.) */
function squareKnown(t: Table, sceneId: string, cellRef: string): boolean {
  const scene = t.scene
  if (!scene || scene.id.toLowerCase() !== sceneId.toLowerCase()) return false
  let cell
  let floor
  try {
    ;({ at: cell, floor } = squareRef(scene, cellRef))
  } catch {
    return false
  }
  if (!t.knowsFloor(floor)) return false
  if (!t.fogOn) return true
  const now = t.sightNow()
  if (now && squareSeen(now, scene.grid, cell, floor)) return true
  const ch = fogRows(t.fog.current, scene.grid, floor)[cell.row]?.[cell.col]
  return ch === 'x' || ch === 'L'
}

/** Can the player see (and take from) this pile now? On the scene card on show, or on a battlemap square they have seen. */
export function pileWithinReach(t: Table, id: string, p: LootPile): boolean {
  if (id === STASH_ID) return true
  if (p.hidden || !p.place) return false
  if ('card' in p.place) {
    const v = currentView(t)
    return v.kind === 'card' && v.id.toLowerCase() === p.place.card.toLowerCase()
  }
  return squareKnown(t, p.place.scene, p.place.cell)
}

export function lootView(t: Table): LootState {
  const piles: LootPileView[] = []
  for (const [id, p] of allPiles(t)) if (!pileEmpty(p) && pileWithinReach(t, id, p)) piles.push(pileView(id, p))
  return { piles, stash: pileView(STASH_ID, getPile(t, STASH_ID)!), encumbrance: campaignOption(t, 'encumbrance'), currency: currencyOf(t) }
}

/** Piles and the stash for the GM's table description. */
export function describeLoot(t: Table): string[] {
  const cur = currencyOf(t)
  const line = (id: string, p: LootPile): string => {
    const items = p.items.filter((i) => i.qty > 0).map((i) => `${i.name}${i.qty !== 1 ? ` ×${i.qty}` : ''}${i.secret ? ` [unidentified: really ${i.secret.name}]` : ''}${i.hidden ? ' [hidden]' : ''}`)
    const where = !p.place ? '' : 'card' in p.place ? ` on card ${p.place.card}` : ` at ${p.place.cell} on scene ${p.place.scene}`
    const coins = coinCount(p.coins) ? coinsText(p.coins, cur) : ''
    return `- ${p.name} (loot ${id}${where}${p.hidden ? ', HIDDEN' : ''}): ${[...items, coins].filter(Boolean).join(', ') || 'empty'}`
  }
  const out = allPiles(t)
    .filter(([, p]) => !pileEmpty(p))
    .map(([id, p]) => line(id, p))
  out.push(line(STASH_ID, getPile(t, STASH_ID)!))
  if (campaignOption(t, 'encumbrance')) {
    for (const s of t.sheets.list().filter((x) => x.kind !== 'npc')) {
      const c = carrying(s, t.sheets.system)
      if (c) out.push(`- ${s.name} carries ${c.carried}/${c.capacity} lb${c.over ? ' (OVER capacity)' : ''}`)
    }
  }
  return out
}

// ---------------------------------------------------------------- writing piles

async function savePile(t: Table, id: string, p: LootPile): Promise<void> {
  await t.loot.save(id, p)
}

export async function updatePile(t: Table, id: string, fn: (p: LootPile) => LootPile): Promise<{ before: LootPile | null; after: LootPile }> {
  const raw = t.loot.get(id)
  const before = raw ? pileWithIds(raw) : id === STASH_ID ? null : undefined
  if (before === undefined) throw new TableError(`There is no loot pile "${id}".`)
  const after = fn(structuredClone(before ?? emptyStash()))
  await savePile(t, id, after)
  return { before, after }
}

// ---------------------------------------------------------------- places things go between

export type Spot = { pile: string } | { sheet: string }

interface Resolved {
  spot: Spot
  /** "the goblin's sack", "the party stash", "Mira". */
  label: string
  sheet?: Sheet
  pileId?: string
}

function resolve(t: Table, spot: Spot): Resolved {
  if ('pile' in spot) {
    const { id, pile } = findPile(t, spot.pile)
    return { spot: { pile: id }, label: id === STASH_ID ? 'the party stash' : pile.name, pileId: id }
  }
  const sheet = t.sheets.require(spot.sheet)
  return { spot: { sheet: sheet.id }, label: sheet.name, sheet }
}

/** "pile:<id>", "stash", "sheet:<id>" or a bare name (a sheet first, then a pile). */
export function parseSpot(t: Table, ref: string): Spot {
  const r = ref.trim()
  const m = /^(pile|loot|sheet):\s*(.+)$/i.exec(r)
  if (m) return m[1].toLowerCase() === 'sheet' ? { sheet: m[2] } : { pile: m[2] }
  if (/^(stash|party stash|party-stash)$/i.test(r)) return { pile: STASH_ID }
  if (t.sheets.find(r)) return { sheet: r }
  return { pile: r }
}

export interface MoveRequest {
  from: Spot
  to: Spot
  /** Items by id (or name) and how many (all of them when left out). */
  items?: { id: string; qty?: number }[]
  /** Coins to move; "all" for every coin there. */
  coins?: Purse | 'all'
}

interface Taken {
  thing: Thing
  qty: number
}

const PURSE_KEYS = (t: Table): string[] => currencyOf(t).map((c) => c.key)

function sheetPurse(t: Table, s: Sheet): Purse {
  const out: Purse = {}
  for (const k of PURSE_KEYS(t)) out[k] = Math.max(0, Number(s.values[k] ?? 0) || 0)
  return out
}

function checkPurse(t: Table, coins: Purse): Purse {
  const keys = PURSE_KEYS(t)
  const out: Purse = {}
  for (const [k, v] of Object.entries(coins)) {
    if (!keys.includes(k)) throw new TableError(`"${k}" is not a coin. Coins: ${keys.join(', ')}.`)
    const n = Math.floor(v)
    if (!(n >= 0)) throw new TableError('Coin amounts must be 0 or more.')
    if (n) out[k] = n
  }
  return out
}

function whatText(taken: Taken[], coins: Purse, t: Table): string {
  const parts = taken.map((x) => (x.qty !== 1 ? `${x.qty} × ${x.thing.name}` : x.thing.name))
  if (coinCount(coins)) parts.push(coinsText(coins, currencyOf(t)))
  if (parts.length <= 1) return parts[0] ?? 'nothing'
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

interface MoveResult {
  text: string
  /** "Arrows: 30" when ammunition went onto a counter. */
  note: string
  entry: Omit<UndoEntry, 'label'>
  taken: Taken[]
  coins: Purse
}

/**
 * Move items and coins from one place to another. Checks there is enough, then writes the
 * source first and the destination second. Returns what changed (for Undo) and a description.
 */
async function transfer(t: Table, req: MoveRequest, opts: { revealHidden?: boolean } = {}): Promise<MoveResult & { from: Resolved; to: Resolved }> {
  const from = resolve(t, req.from)
  const to = resolve(t, req.to)
  if (JSON.stringify(from.spot) === JSON.stringify(to.spot)) throw new TableError("That's already there.")
  // What's at the source.
  let srcItems: (LootItem | Item)[]
  let srcPurse: Purse
  if (from.pileId) {
    const p = getPile(t, from.pileId)!
    srcItems = p.items.filter((i) => opts.revealHidden || !i.hidden)
    srcPurse = p.coins
  } else {
    srcItems = from.sheet!.inventory
    srcPurse = sheetPurse(t, from.sheet!)
  }
  const taken: (Taken & { id: string })[] = []
  for (const want of req.items ?? []) {
    const it = findIn(srcItems as { id: string; name: string }[], want.id) as (LootItem | Item) | undefined
    if (!it) throw new TableError(`${from.label} has no "${want.id}".`)
    const qty = want.qty === undefined ? it.qty : Math.floor(want.qty)
    if (!(qty >= 1)) throw new TableError('Move at least one.')
    if (qty > it.qty) throw new TableError(`${from.label} has only ${it.qty} × ${it.name}.`)
    if (taken.some((x) => x.id === it.id)) throw new TableError(`${it.name} is listed twice.`)
    taken.push({ id: it.id, thing: thingOf(it as Thing), qty })
  }
  const coins = req.coins === 'all' ? checkPurse(t, srcPurse) : checkPurse(t, req.coins ?? {})
  for (const [k, n] of Object.entries(coins)) {
    if ((srcPurse[k] ?? 0) < n) throw new TableError(`${from.label} has only ${srcPurse[k] ?? 0} ${k}.`)
  }
  if (!taken.length && !coinCount(coins)) throw new TableError('Nothing to move.')

  const piles: PileUndo[] = []
  const sheets: { sheetId: string; patches: UndoEntry['patches'] }[] = []
  let ammoNote = ''

  // Take out of the source.
  if (from.pileId) {
    const ch = await updatePile(t, from.pileId, (p) => {
      let items = p.items
      for (const x of taken) items = takeThing(items, x.id, x.qty)
      return { ...p, items, coins: addPurse(p.coins, coins, -1) }
    })
    piles.push({ id: from.pileId, before: ch.before, after: ch.after })
  } else {
    const ch = await t.sheets.update(from.sheet!.id, (s) => {
      let inventory = s.inventory
      for (const x of taken) inventory = takeThing(inventory, x.id, x.qty)
      const values = { ...s.values }
      for (const [k, n] of Object.entries(coins)) values[k] = (Number(values[k] ?? 0) || 0) - n
      return { ...s, inventory, values }
    })
    sheets.push({ sheetId: from.sheet!.id, patches: ch.patches })
  }

  // Put into the destination.
  if (to.pileId) {
    const ch = await updatePile(t, to.pileId, (p) => {
      let items = p.items
      for (const x of taken) items = addThing(items, x.thing, x.qty, (id) => lootItemOf(x.thing, id, x.qty))
      return { ...p, items, coins: addPurse(p.coins, coins) }
    })
    piles.push({ id: to.pileId, before: ch.before, after: ch.after })
  } else {
    const ch = await t.sheets.update(to.sheet!.id, (s) => {
      let inventory = s.inventory
      let resources = s.resources
      for (const x of taken) {
        // Ammunition goes onto its counter (as in shops).
        const ammo = x.thing.ammo?.toLowerCase()
        const res = ammo ? resources.find((r) => r.id.toLowerCase() === ammo || r.name.toLowerCase() === ammo) : undefined
        if (res) {
          resources = resources.map((r) => (r === res ? { ...r, current: r.current + x.qty, max: Math.max(r.max, r.current + x.qty) } : r))
          ammoNote = ` (${res.name}: ${res.current + x.qty})`
          continue
        }
        inventory = addThing(inventory, x.thing, x.qty, (id) => sheetItemOf(x.thing, id, x.qty))
      }
      const values = { ...s.values }
      for (const [k, n] of Object.entries(coins)) values[k] = (Number(values[k] ?? 0) || 0) + n
      return { ...s, inventory, resources, values }
    })
    sheets.push({ sheetId: to.sheet!.id, patches: ch.patches })
  }
  const [first, ...more] = sheets
  return {
    from,
    to,
    taken,
    coins,
    text: whatText(taken, coins, t),
    note: ammoNote,
    entry: { sheetId: first?.sheetId ?? '', patches: first?.patches ?? [], more, piles }
  }
}

// ---------------------------------------------------------------- the player's moves

function pcSheet(t: Table): Sheet {
  const pc = t.sheets.list().find((s) => s.kind === 'pc')
  if (!pc) throw new TableError("There's no character sheet for you yet.")
  return pc
}

/** The player may take from piles in reach, the stash and their own sheet; and give to themselves, a companion or the stash. */
function checkPlayerSpots(t: Table, req: MoveRequest): void {
  if (t.stage.busy) throw new TableError("The GM's turn is playing. Wait until it's done (or press Skip).")
  const pc = pcSheet(t)
  if ('pile' in req.from) {
    const { id, pile } = findPile(t, req.from.pile)
    if (!pileWithinReach(t, id, pile)) throw new TableError("That isn't within reach any more.")
  } else {
    const s = t.sheets.find(req.from.sheet)
    if (!s || s.id !== pc.id) throw new TableError(s?.kind === 'companion' ? `You can't take things from ${s.name}. Ask for it instead.` : 'You can only hand over your own things.')
  }
  if ('pile' in req.to) {
    const { id } = findPile(t, req.to.pile)
    if (id !== STASH_ID) throw new TableError('Things go to you, a companion or the party stash.')
  } else {
    const s = t.sheets.find(req.to.sheet)
    if (!s || !isShown(s) || (s.kind !== 'pc' && s.kind !== 'companion')) throw new TableError('Things go to you, a companion or the party stash.')
  }
}

function moveSentence(t: Table, m: Awaited<ReturnType<typeof transfer>>): string {
  const p = t.playerName
  const pc = pcSheet(t)
  const fromMe = m.from.sheet?.id === pc.id
  const toMe = m.to.sheet?.id === pc.id
  if (toMe) return `${p} takes ${m.text} from ${m.from.label}${m.note}.`
  if (m.to.sheet) return `${p} gives ${m.to.label} ${m.text}${fromMe ? '' : ` from ${m.from.label}`}${m.note}.`
  return `${p} puts ${m.text} in the party stash${fromMe ? '' : ` from ${m.from.label}`}.`
}

/** After a move onto a sheet: tell the GM once when someone goes over their carrying capacity. */
function capacityNotes(t: Table, beforeOver: Map<string, boolean>, ids: string[]): string {
  if (!campaignOption(t, 'encumbrance')) return ''
  const out: string[] = []
  for (const id of ids) {
    const s = t.sheets.find(id)
    const c = s ? carrying(s, t.sheets.system) : null
    if (s && c?.over && !beforeOver.get(id)) out.push(` ${s.name} is now over carrying capacity (${c.carried}/${c.capacity} lb).`)
  }
  return out.join('')
}

function overNow(t: Table): Map<string, boolean> {
  const m = new Map<string, boolean>()
  if (!campaignOption(t, 'encumbrance')) return m
  for (const s of t.sheets.list()) m.set(s.id, !!carrying(s, t.sheets.system)?.over)
  return m
}

async function finishMove(t: Table, entry: Omit<UndoEntry, 'label'>, label: string, sentence: string): Promise<void> {
  t.pushUndo({ ...entry, label })
  await t.events.append('sheet', sentence)
  await t.logLine('player', 'sheet', sentence)
}

export const PlayerMoveSchema = z.object({
  from: z.union([z.object({ pile: z.string().min(1).max(64) }), z.object({ sheet: z.string().min(1).max(64) })]),
  to: z.union([z.object({ pile: z.string().min(1).max(64) }), z.object({ sheet: z.string().min(1).max(64) })]),
  items: z.array(z.object({ id: z.string().min(1).max(80), qty: z.number().int().min(1).max(100000).optional() })).max(200).optional(),
  coins: z.union([z.literal('all'), z.record(z.string().max(10), z.number().int().min(0).max(10_000_000))]).optional()
})

/** The player drags something (or presses Take all). */
export async function playerMoveLoot(t: Table, raw: unknown): Promise<{ text: string }> {
  const req = PlayerMoveSchema.parse(raw) as MoveRequest
  checkPlayerSpots(t, req)
  const was = overNow(t)
  const m = await transfer(t, req)
  const sentence = moveSentence(t, m)
  const ids = [m.to.sheet?.id].filter((x): x is string => !!x)
  await finishMove(t, m.entry, `moving ${m.text}`, sentence + capacityNotes(t, was, ids))
  return { text: sentence }
}

/** The player takes everything they can see from a pile. */
export async function playerTakeAll(t: Table, pileRef: string, to: Spot): Promise<{ text: string }> {
  const { id, pile } = findPile(t, pileRef)
  const items = pile.items.filter((i) => !i.hidden && i.qty > 0).map((i) => ({ id: i.id }))
  return playerMoveLoot(t, { from: { pile: id }, to, items, coins: coinCount(pile.coins) ? 'all' : undefined })
}

/** Split a pile's coins evenly between the player and the companions they ticked; what doesn't divide goes to the stash. */
export async function playerSplitCoins(t: Table, pileRef: string, sheetIds: string[]): Promise<{ text: string }> {
  if (t.stage.busy) throw new TableError("The GM's turn is playing. Wait until it's done (or press Skip).")
  const { id, pile } = findPile(t, pileRef)
  if (!pileWithinReach(t, id, pile)) throw new TableError("That isn't within reach any more.")
  const who = [...new Set(sheetIds.map((s) => s.toLowerCase()))].map((s) => t.sheets.find(s))
  if (!who.length || who.some((s) => !s || !isShown(s) || (s.kind !== 'pc' && s.kind !== 'companion'))) throw new TableError('Pick who shares the coins: you and your companions.')
  const total = checkPurse(t, pile.coins)
  if (!coinCount(total)) throw new TableError('There are no coins here.')
  const { share, leftover } = splitCoins(total, who.length)
  const entries: Omit<UndoEntry, 'label'>[] = []
  const was = overNow(t)
  if (coinCount(share)) {
    for (const s of who) {
      const m = await transfer(t, { from: { pile: id }, to: { sheet: s!.id }, coins: share })
      entries.push(m.entry)
    }
  }
  if (coinCount(leftover) && id !== STASH_ID) {
    const m = await transfer(t, { from: { pile: id }, to: { pile: STASH_ID }, coins: leftover })
    entries.push(m.entry)
  }
  const cur = currencyOf(t)
  const names = who.map((s) => s!.name)
  const sentence =
    `${t.playerName} splits ${coinsText(total, cur)} from ${id === STASH_ID ? 'the party stash' : pile.name} ${names.length} way${names.length > 1 ? 's' : ''} (${names.join(', ')})` +
    `${coinCount(share) ? `: ${coinsText(share, cur)} each` : ': not enough to go round'}` +
    `${coinCount(leftover) ? `; ${coinsText(leftover, cur)} left over ${id === STASH_ID ? 'stays in the stash' : 'went to the party stash'}` : ''}.`
  await finishMove(t, mergeEntries(entries), 'the coin split', sentence + capacityNotes(t, was, who.map((s) => s!.id)))
  return { text: sentence }
}

function mergeEntries(list: Omit<UndoEntry, 'label'>[]): Omit<UndoEntry, 'label'> {
  const sheets = list.flatMap((e) => [...(e.sheetId ? [{ sheetId: e.sheetId, patches: e.patches }] : []), ...(e.more ?? [])])
  const piles = list.flatMap((e) => e.piles ?? [])
  const [first, ...more] = sheets
  return { sheetId: first?.sheetId ?? '', patches: first?.patches ?? [], more, piles }
}

/** The player asks a companion for something they carry (the GM decides, in character). */
export async function playerAskFor(t: Table, sheetRef: string, itemRef: string): Promise<{ text: string }> {
  const s = t.sheets.find(sheetRef)
  if (!s || !isShown(s) || s.kind !== 'companion') throw new TableError('Ask a companion.')
  const it = findIn(s.inventory, itemRef)
  if (!it) throw new TableError(`${s.name} doesn't have that any more.`)
  const sentence = `${t.playerName} asks ${s.name} for the ${it.name}. (Hand it over with give_item if ${s.name} agrees.)`
  await t.events.append('sheet', sentence)
  await t.logLine('player', 'sheet', `${t.playerName} asks ${s.name} for the ${it.name}.`)
  return { text: `You asked ${s.name} for the ${it.name}.` }
}

/** The player studies an unidentified item (a short rest, or the Identify spell); the GM decides what they learn. */
export async function playerStudy(t: Table, itemRef: string, how: 'rest' | 'identify'): Promise<{ text: string }> {
  const pc = pcSheet(t)
  const it = findIn(pc.inventory, itemRef)
  if (!it?.secret) throw new TableError("There's nothing more to learn about that.")
  const what = how === 'identify' ? `casts Identify on the ${it.name}` : `spends a short rest studying the ${it.name}`
  await t.events.append('sheet', `${t.playerName} ${what} (item ${it.id} on ${pc.id}; it is really ${it.secret.name}). Reveal what they learn with identify_item.`)
  await t.logLine('player', 'sheet', `${pc.name} ${what}.`)
  return { text: `You ${how === 'identify' ? 'cast Identify on' : 'study'} the ${it.name}. The GM will tell you what you learn.` }
}

/** The player edits the stash by hand (adds a note-only thing, changes a count, removes something). */
export async function playerStashEdit(t: Table, raw: unknown): Promise<{ text: string }> {
  if (t.stage.busy) throw new TableError("The GM's turn is playing. Wait until it's done (or press Skip).")
  const a = z
    .discriminatedUnion('op', [
      z.object({ op: z.literal('add'), name: z.string().min(1).max(80), qty: z.number().int().min(1).max(100000).default(1), weight: z.number().min(0).max(100000).optional() }),
      z.object({ op: z.literal('qty'), id: z.string().min(1).max(80), qty: z.number().int().min(0).max(100000) }),
      z.object({ op: z.literal('remove'), id: z.string().min(1).max(80) })
    ])
    .parse(raw)
  let sentence = ''
  const ch = await updatePile(t, STASH_ID, (p) => {
    if (a.op === 'add') {
      const thing: Thing = { name: a.name.trim(), ...(a.weight !== undefined ? { weight: a.weight } : {}) }
      sentence = `${t.playerName} adds ${a.qty !== 1 ? `${a.qty} × ` : ''}${thing.name} to the party stash.`
      return { ...p, items: addThing(p.items, thing, a.qty, (id) => lootItemOf(thing, id, a.qty)) }
    }
    const it = findIn(p.items, a.id)
    if (!it) throw new TableError("That isn't in the stash any more.")
    if (a.op === 'remove' || a.qty === 0) {
      sentence = `${t.playerName} takes ${it.name} out of the party stash and leaves it behind.`
      return { ...p, items: p.items.filter((x) => x !== it) }
    }
    sentence = `${t.playerName} changes ${it.name} in the party stash: ×${it.qty} → ×${a.qty}.`
    return { ...p, items: p.items.map((x) => (x === it ? { ...x, qty: a.qty } : x)) }
  })
  await finishMove(t, { sheetId: '', patches: [], more: [], piles: [{ id: STASH_ID, before: ch.before, after: ch.after }] }, 'the stash change', sentence)
  return { text: sentence }
}

// ---------------------------------------------------------------- Undo of a loot move

/** Put back what one of the player's loot moves changed: sheets by their patches, piles by the change in each item and coin. */
export async function undoLoot(t: Table, last: UndoEntry): Promise<SheetResult> {
  const sheets = [...(last.sheetId ? [{ sheetId: last.sheetId, patches: last.patches }] : []), ...(last.more ?? [])]
  for (const s of sheets) if (!t.sheets.find(s.sheetId)) return { ok: false, error: 'A sheet in that move is gone, so it can’t be undone.' }
  const lines: string[] = []
  for (const s of sheets) {
    const ch = await t.sheets.update(s.sheetId, (sh) => applyPatches(sh, s.patches, 'before'))
    lines.push(...describePatches(ch.patches, t.sheets.system))
  }
  // Piles: undo each change in reverse order.
  for (const p of [...(last.piles ?? [])].reverse()) {
    const before = (p.before as LootPile | null) ?? emptyStash()
    const after = p.after as LootPile
    if (!t.loot.get(p.id) && p.id !== STASH_ID) {
      // The GM removed the pile: put back what was taken as a new pile in the same place.
      await savePile(t, p.id, { ...after, items: [], coins: {} })
    }
    await updatePile(t, p.id, (cur) => {
      let items = cur.items
      const ids = new Set([...before.items, ...after.items].map((i) => i.id))
      for (const id of ids) {
        const b = before.items.find((i) => i.id === id)
        const a = after.items.find((i) => i.id === id)
        const delta = (b?.qty ?? 0) - (a?.qty ?? 0)
        if (!delta) continue
        const now = items.find((i) => i.id === id)
        if (now) items = items.flatMap((i) => (i !== now ? [i] : i.qty + delta > 0 ? [{ ...i, qty: i.qty + delta }] : []))
        else if (delta > 0 && b) items = [...items, { ...b, qty: delta }]
      }
      const coins = addPurse(cur.coins, addPurse(before.coins, after.coins, -1))
      for (const k of Object.keys(coins)) if (coins[k] <= 0) delete coins[k]
      return { ...cur, items, coins }
    })
  }
  t.emit('sheets')
  await t.events.append('sheet', `${t.playerName} pressed Undo (undid: ${last.label})${lines.length ? `: ${lines.join('; ')}` : ''}.`)
  await t.logLine('player', 'sheet', `Undid ${last.label}.`)
  return { ok: true }
}

// ---------------------------------------------------------------- the GM's side

export const LootInputShape = {
  id: z.string().max(64).optional().describe('Pile id (made from the name when left out). Giving an existing id adds to that pile.'),
  name: z.string().min(1).max(80).describe('What the player sees: "Goblin\'s sack", "Iron-bound chest"'),
  note: z.string().max(300).optional(),
  card: z.string().max(64).optional().describe('Put it on this scene card (Loot box)'),
  scene: z.string().max(64).optional().describe('Battlemap scene id for a sack token (default: the current scene)'),
  cell: z.string().max(9).optional().describe('Square for the sack token, e.g. "D7" ("D7@1" on floor 1)'),
  hidden: z.boolean().optional().describe('Not seen yet (reveal later with update_loot hidden:false)'),
  items: z.array(LootItemSchema).max(100).optional(),
  coins: z.record(z.string(), z.number().int().min(0)).optional().describe('e.g. {"gp": 34, "sp": 120}')
}
export const LootInputSchema = z.object(LootInputShape)
export type LootInput = z.infer<typeof LootInputSchema>

export function lootId(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'loot'
  )
}

function placeOf(t: Table, a: LootInput): LootPile['place'] | undefined {
  if (a.card) {
    if (!t.cards.get(a.card)) throw new TableError(`There is no scene card "${a.card}". Cards: ${t.cards.ids().join(', ') || 'none'}.`)
    return { card: a.card.toLowerCase() }
  }
  if (a.cell) {
    const sceneId = a.scene ?? t.scene?.id
    if (!sceneId) throw new TableError('No scene is loaded; say which scene the sack is on.')
    if (!a.scene || a.scene === t.scene?.id) squareRef(t.scene!, a.cell)
    return { scene: sceneId, cell: a.cell.toUpperCase() }
  }
  return undefined
}

/** Check a place_loot / loot step before anything plays. */
export function checkLoot(t: Table, a: LootInput): void {
  if (a.card && a.cell) throw new TableError('A pile goes on a scene card (card) or a battlemap square (cell), not both.')
  const id = a.id ? a.id.toLowerCase() : lootId(a.name)
  if (!LOOT_ID_RE.test(id)) throw new TableError(`"${a.id}" is not a valid id. Use lower-case letters, digits, - and _.`)
  if (id !== STASH_ID && !t.loot.get(id) && !a.card && !a.cell) throw new TableError('Say where the loot is: card (a scene card id) or cell (a battlemap square for a sack).')
  placeOf(t, a)
  checkPurse(t, a.coins ?? {})
}

/** Put loot down (or add to a pile that's there). Plays as a step: the sack appears, the card's Loot box fills. */
export async function lootStep(t: Table, a: LootInput): Promise<StepOutcome<string>> {
  checkLoot(t, a)
  const id = a.id ? a.id.toLowerCase() : lootId(a.name)
  const place = placeOf(t, a)
  const weights = (a.items ?? []).some((i) => i.weight === undefined) ? await t.itemWeights().catch(() => null) : null
  const items = (a.items ?? []).map((i) => {
    if (i.weight !== undefined || !weights) return i
    const w = weightFor(weights, i.secret?.name ?? i.name)
    return w !== undefined ? { ...i, weight: w } : i
  })
  const exists = !!t.loot.get(id)
  const ch = await updatePileOrNew(t, id, a.name, (p) => {
    let list = p.items
    for (const raw of items) {
      const it = LootItemSchema.parse(raw)
      const thing = thingOf(it as Thing)
      list = it.hidden ? [...list, { ...it, id: uniqueId(list, it.id ?? it.name) }] : addThing(list, thing, it.qty, (nid) => ({ ...lootItemOf(thing, nid, it.qty), ...(it.id ? { id: uniqueId(list, it.id) } : {}) }))
    }
    return {
      ...p,
      name: a.name,
      ...(a.note !== undefined ? { note: a.note } : {}),
      ...(place ? { place } : {}),
      ...(a.hidden !== undefined ? { hidden: a.hidden } : {}),
      items: list,
      coins: addPurse(p.coins, checkPurse(t, a.coins ?? {}))
    }
  })
  const pile = ch.after
  const seen = pileWithinReach(t, id, pile)
  const cur = currencyOf(t)
  const contents = [...pile.items.filter((i) => i.qty > 0).map((i) => `${i.name}${i.qty !== 1 ? ` ×${i.qty}` : ''}${i.hidden ? ' [hidden]' : ''}${i.secret ? ` [unidentified: ${i.secret.name}]` : ''}`), coinCount(pile.coins) ? coinsText(pile.coins, cur) : ''].filter(Boolean).join(', ')
  const where = !pile.place ? '' : 'card' in pile.place ? ` on the ${pile.place.card} card` : ` at ${pile.place.cell}`
  const gm = `${exists ? 'Added to' : 'Put down'} loot "${pile.name}" (id ${id})${where}: ${contents || 'empty'}.${pile.hidden ? ' It is hidden from the player.' : seen ? '' : ' the player can’t see it yet (not on show / not in sight).'}`
  const reminder = await noteMagicItems(t, await t.magicItems().catch(() => null), namesOf(a.items), 'loot')
  if (pile.hidden || !seen) return { result: gm + reminder, secret: true }
  const visible = pile.items.filter((i) => !i.hidden && i.qty > 0)
  const text = `${pile.name}: ${[...visible.map((i) => (i.qty !== 1 ? `${i.qty} × ${i.name}` : i.name)), coinCount(pile.coins) ? coinsText(pile.coins, cur) : ''].filter(Boolean).join(', ')}`
  return { result: gm + reminder, log: { kind: 'note', text }, cue: { kind: 'loot', pileId: id, text } }
}

function uniqueId(list: { id: string }[], name: string): string {
  const ids = new Set(list.map((x) => x.id.toLowerCase()))
  const base = lootId(name)
  let id = base
  for (let k = 2; ids.has(id); k++) id = `${base}-${k}`
  return id
}

async function updatePileOrNew(t: Table, id: string, name: string, fn: (p: LootPile) => LootPile): Promise<{ before: LootPile | null; after: LootPile }> {
  if (!t.loot.get(id) && id !== STASH_ID) {
    const after = fn({ name, items: [], coins: {} })
    await savePile(t, id, after)
    return { before: null, after }
  }
  return updatePile(t, id, fn)
}

export const UpdateLootShape = {
  id: z.string().min(1).max(64).describe('Pile id or name ("party-stash" for the stash)'),
  name: z.string().min(1).max(80).optional(),
  note: z.string().max(300).nullable().optional(),
  card: z.string().max(64).optional().describe('Move it onto this scene card'),
  scene: z.string().max(64).optional(),
  cell: z.string().max(9).optional().describe('Move the sack to this square'),
  hidden: z.boolean().optional().describe('false reveals the whole pile'),
  reveal_items: z.array(z.string()).optional().describe('Item ids or names to reveal (hidden items found on a closer search)'),
  items: z.array(LootItemSchema).max(100).optional().describe('Replace the item list'),
  coins: z.record(z.string(), z.number().int().min(0)).optional().describe('Replace the coins'),
  remove: z.boolean().optional().describe('Delete the pile (not the stash)')
}

export async function updateLoot(t: Table, a: z.infer<z.ZodObject<typeof UpdateLootShape>>): Promise<string> {
  const { id, pile } = findPile(t, a.id)
  if (a.remove) {
    if (id === STASH_ID) throw new TableError("The stash can't be removed; empty it instead (items: [], coins: {}).")
    const { promises: fs } = await import('node:fs')
    await fs.rm(path.join(t.loot.dir, `${id}.json`), { force: true })
    await t.loot.load()
    t.emit('change')
    return `Removed loot pile ${pile.name}.`
  }
  const place = a.card || a.cell ? placeOf(t, { name: pile.name, card: a.card, scene: a.scene, cell: a.cell }) : undefined
  if (place && id === STASH_ID) throw new TableError('The stash goes with the party; it has no place.')
  const reveal = (a.reveal_items ?? []).map((r) => {
    const it = findIn(pile.items, r)
    if (!it) throw new TableError(`${pile.name} has no "${r}".`)
    return it.id
  })
  const ch = await updatePile(t, id, (p) => {
    const next: LootPile = { ...p }
    if (a.name) next.name = a.name
    if (a.note === null) delete next.note
    else if (a.note !== undefined) next.note = a.note
    if (place) next.place = place
    if (a.hidden !== undefined) next.hidden = a.hidden
    if (a.items) next.items = pileWithIds({ name: p.name, items: a.items.map((i) => LootItemSchema.parse(i)), coins: {} }).items
    if (a.coins) next.coins = checkPurse(t, a.coins)
    if (reveal.length) next.items = next.items.map((i) => (reveal.includes(i.id) ? { ...i, hidden: false } : i))
    return next
  })
  return `Updated ${ch.after.name}${reveal.length ? ` (revealed ${reveal.join(', ')})` : ''}.`
}

export const GiveShape = {
  from: z.string().min(1).max(80).describe('Where from: a sheet id or name, a loot pile id, "stash" (or "sheet:<id>" / "pile:<id>")'),
  to: z.string().min(1).max(80).describe('Where to (same forms)'),
  items: z.array(z.object({ id: z.string().min(1).max(80), qty: z.number().int().min(1).optional() })).max(100).optional().describe('Items by id or name; qty defaults to all of them'),
  coins: z.union([z.literal('all'), z.record(z.string(), z.number().int().min(0))]).optional()
}

/** The GM moves things: a companion hands something over, a thief lifts a purse, an "Ask for it" is answered. */
export async function gmGive(t: Table, a: z.infer<z.ZodObject<typeof GiveShape>>): Promise<string> {
  const m = await transfer(t, { from: parseSpot(t, a.from), to: parseSpot(t, a.to), items: a.items, coins: a.coins }, { revealHidden: true })
  const sentence = `${m.from.label} → ${m.to.label}: ${m.text}.`
  await t.logLine('gm', 'sheet', sentence)
  return `Moved ${m.text} from ${m.from.label} to ${m.to.label}.`
}

export const IdentifyShape = {
  where: z.string().min(1).max(80).describe('The sheet (id or name) or loot pile the item is in'),
  item: z.string().min(1).max(80).describe('Item id or its current (unidentified) name'),
  name: z.string().max(80).optional().describe('Partial: a new name the player sees, keeping the rest secret ("Ring of ... (needs attunement)")'),
  notes: z.string().max(1000).optional().describe('Partial: what the player has learned so far')
}

/** Reveal what an unidentified item is (all of it, or a part with name/notes). A step: the sheet highlights it. */
export async function identifyStep(t: Table, a: z.infer<z.ZodObject<typeof IdentifyShape>>): Promise<StepOutcome<string>> {
  const spot = parseSpot(t, a.where)
  const partial = a.name !== undefined || a.notes !== undefined
  const reveal = <T extends { name: string; notes?: string; value?: string; secret?: LootItem['secret'] }>(it: T): T => {
    if (partial) return { ...it, ...(a.name ? { name: a.name } : {}), ...(a.notes !== undefined ? { notes: a.notes } : {}) }
    const s = it.secret!
    const { secret: _s, ...rest } = it
    return { ...rest, name: s.name, ...(s.notes ? { notes: s.notes } : {}), ...(s.value ? { value: s.value } : {}) } as T
  }
  if ('sheet' in spot) {
    const sheet = t.sheets.require(spot.sheet)
    const it = findIn(sheet.inventory, a.item)
    if (!it) throw new TableError(`${sheet.name} has no "${a.item}".`)
    if (!it.secret) throw new TableError(`${it.name} isn't unidentified.`)
    const real = it.secret
    const ch = await t.sheets.update(sheet.id, (s) => ({ ...s, inventory: s.inventory.map((x) => (x.id === it.id ? reveal(x) : x)) }))
    const after = ch.after.inventory.find((x) => x.id === it.id)!
    const text = partial ? `${sheet.name} learns more about the ${it.name}: ${after.name}${a.notes ? `. ${a.notes}` : ''}` : `${sheet.name}'s ${it.name} is ${real.name}!${real.attunement ? ' It needs attunement.' : ''}`
    const gm = partial ? `Told the player part of it (${after.name}); the rest stays secret.` : `Identified: ${it.name} → ${real.name}.`
    if (!isShown(sheet)) return { result: gm, secret: true }
    return { result: gm, log: { kind: 'sheet', text }, cue: { kind: 'sheet', sheetId: sheet.id, keys: [`inventory:${it.id}`], text } }
  }
  const { id, pile } = findPile(t, spot.pile)
  const it = findIn(pile.items, a.item)
  if (!it) throw new TableError(`${pile.name} has no "${a.item}".`)
  if (!it.secret) throw new TableError(`${it.name} isn't unidentified.`)
  const real = it.secret
  await updatePile(t, id, (p) => ({ ...p, items: p.items.map((x) => (x.id === it.id ? reveal(x) : x)) }))
  const text = partial ? `The ${it.name}: ${a.name ?? it.name}${a.notes ? `. ${a.notes}` : ''}` : `The ${it.name} is ${real.name}!`
  return { result: partial ? 'Told the player part of it.' : `Identified: ${it.name} → ${real.name}.`, log: { kind: 'note', text }, cue: { kind: 'loot', pileId: id, text } }
}

export type { LootPile, LootState }
