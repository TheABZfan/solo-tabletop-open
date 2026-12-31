import { closeEidolons, eidolonsOf, summonerOf } from './eidolonService'
import { aurasOnTurn } from './tableAuras'
import type { Token } from '../shared/scene'
import path from 'node:path'
import { cleanSetup, partyOf, type PartyMember } from '../shared/aiPlayer'
import { EMPTY_COMBAT, isPlayersEntry, lowered, nextTurn, sortEntries, type Combat, type InitiativeEntry } from '../shared/combat'
import type { InitiativeAction } from '../shared/ipc'
import { isShown, type Sheet } from '../shared/sheet'
import { readText } from './fileStore'
import { houseRule } from './houseRules'
import { TableError } from './jsonStore'
import { currentView } from './places'
import { newId } from './tableDice'
import { newFight } from './tableDamage'
import { reactionBack } from './tableAttack'
import type { Table } from './table'
import { runStep } from './steps'
import { pf2eCombatStarted, pf2eTurnStart, spendActions } from './pf2eTurns'

// Initiative for the Table: starting, changing and ending combat, the player's tracker edits,
// and the "start of turn / start of combat" resource refills.

function tokenFor(t: Table, ref?: string): Token | undefined {
  if (!ref) return undefined
  return t.scenes.findToken(ref)
}

function findEntry(c: Combat, ref: string): InitiativeEntry {
  const key = ref.trim().toLowerCase()
  const e =
    c.entries.find((x) => x.id.toLowerCase() === key) ??
    c.entries.find((x) => x.name.toLowerCase() === key) ??
    c.entries.find((x) => x.tokenId?.toLowerCase() === key)
  if (!e) {
    throw new TableError(
      `"${ref}" is not in the initiative order. In it: ${c.entries.map((x) => x.name).join(', ') || 'nobody'}.`
    )
  }
  return e
}

/** The Summoner on whose turn this entry's Eidolon acts, when that Summoner is in the order too: it gets no place of its own. */
function actsWith(t: Table, e: InitiativeEntry, order: InitiativeEntry[]): InitiativeEntry | undefined {
  const own = sheetForEntry(t, e)
  const master = own && summonerOf(t, own)
  return master && order.find((x) => x !== e && sheetForEntry(t, x)?.id === master.id)
}

export async function initiativeStart(
  t: Table,
  entries: { name?: string; token?: string; init?: number; bonus?: number; hidden?: boolean }[],
  keepExisting = false
): Promise<Combat> {
  // Fights happen on the battlemap.
  if (currentView(t).kind !== 'battlemap') await t.campaign.update((c) => ({ next: { ...c, view: { kind: 'battlemap' } }, result: null }))
  // Reinforcements join a fight that goes on: the round and the turn stay as they are.
  const joining = keepExisting && !!t.combat.current?.active && t.combat.current.entries.length > 0
  const taken = new Set(joining ? t.combat.current!.entries.flatMap((e) => e.tokenId ?? []) : [])
  const asked: (InitiativeEntry & { bonus: number })[] = entries.flatMap((e) => {
    const tok = tokenFor(t, e.token)
    const name = e.name ?? tok?.name
    if (!name) throw new TableError('Each initiative entry needs a name or a token.')
    // One place each, also when the GM lists everybody again.
    if (tok && taken.has(tok.id)) {
      t.refillNotes.push(`${name} is in the order already and keeps its place (initiative_set changes a number).`)
      return []
    }
    if (tok) taken.add(tok.id)
    return {
      id: newId(),
      name,
      tokenId: tok?.id,
      init: e.init ?? NaN,
      hidden: e.hidden ?? tok?.hidden ?? false,
      bonus: e.bonus ?? 0
    }
  })
  // An Eidolon acts on its Summoner's turn: left out before the dice are thrown, whatever the GM asked for.
  const order = [...(keepExisting ? (t.combat.current?.entries ?? []) : []), ...asked]
  const built = asked.filter((e) => {
    const master = actsWith(t, e, order)
    if (master) t.refillNotes.push(`${e.name} acts on ${master.name}'s turn, so it has no place of its own in the order.`)
    return !master
  })
  // Roll for everyone without a value: one throw for the visible ones, one secret throw for hidden ones.
  for (const hidden of [false, true]) {
    const need = built.filter((b) => Number.isNaN(b.init) && b.hidden === hidden)
    if (!need.length) continue
    const fmt = (b: number): string => (b ? `1d20${b > 0 ? '+' : ''}${b}` : '1d20')
    const rolls = await t.roll(
      need.map((b) => ({ formula: fmt(b.bonus), reason: `Initiative (${b.name})`, by: b.name })),
      'gm',
      hidden
    )
    need.forEach((b, i) => (b.init = rolls[i].total))
  }
  await closeEidolons(t)
  if (!keepExisting) {
    newFight(t)
    reactionBack(t, undefined)
  }
  // House rule: before anyone acts, everyone may drop to a lower number for free. The player is asked with a card.
  const free = houseRule(t, 'initiativeAtRoll') !== null && !joining
  const party = free ? await playersParty(t) : []
  const first = t.combat.current?.entries[0]?.id
  const started = await t.combat.update((c) => {
    if (joining) {
      const now = c.entries[c.turn]
      // 2e: the newcomers have their reaction, like everyone at the start.
      const entries = sortEntries([...c.entries, ...built.map(({ bonus: _b, ...e }) => ({ ...e, ...(t.family() === 'pf2e' ? { reaction: true } : {}) }))])
      const next = { ...c, entries, turn: c.fresh ? 0 : Math.max(0, entries.indexOf(now)) }
      return { next, result: next }
    }
    const all = [...(keepExisting ? c.entries : []), ...built.map(({ bonus: _b, ...e }) => e)]
    const next: Combat = { schemaVersion: 1, active: true, round: 1, turn: 0, entries: sortEntries(all) }
    if (free) {
      const offer = next.entries.filter((e) => !e.hidden && isPlayersEntry(e, t.scene?.tokens ?? [], party) && someoneBelow(next.entries, e)).map((e) => e.id)
      Object.assign(next, { fresh: true }, offer.length ? { offer } : {})
    }
    return { next, result: next }
  })
  if (joining) {
    await t.refillResources(started.entries.filter((e) => built.some((b) => b.id === e.id)), 'combat')
    await restartFresh(t, first, started)
    return t.combat.current ?? started
  }
  // Everyone in the fight gets their "start of combat" uses back, and the first one starts their turn.
  await t.refillResources(started.entries, 'combat')
  await t.refillResources(started.entries.slice(started.turn, started.turn + 1), 'turn')
  // 2e: everyone has their reaction, and the first creature gets its actions.
  if (t.family() === 'pf2e') {
    const r = await pf2eCombatStarted(t)
    t.refillNotes.push(...r.all)
    return t.combat.current ?? started
  }
  return started
}

/** Who plays each of the party's characters ("Who plays", ai-player.json). */
async function playersParty(t: Table): Promise<PartyMember[]> {
  const setup = await readText(path.join(t.dir, 'ai-player.json'))
    .then((s) => cleanSetup(JSON.parse(s)))
    .catch(() => cleanSetup({}))
  return partyOf(
    setup,
    t.sheets.list().map((s) => ({ id: s.id, name: s.name, kind: s.kind, shown: isShown(s) }))
  )
}

/** Is there anyone the player can see who acts after this one? (Otherwise there is nothing to choose.) */
const someoneBelow = (entries: InitiativeEntry[], e: InitiativeEntry): boolean => entries.slice(entries.indexOf(e) + 1).some((x) => !x.hidden)

/** While nobody has acted, a changed order starts again from its top; a new first creature starts its turn. */
async function restartFresh(t: Table, before: string | undefined, c: Combat): Promise<void> {
  if (c.fresh && c.entries[0] && c.entries[0].id !== before) await t.turnStarted(c)
}

/**
 * the player lowers their initiative (house rules), or keeps it (to: null). Just after the roll it is free and holds for the
 * whole fight; later it costs the turn, and the new number counts from the next round.
 * settled: there is nothing more to ask them about the roll, so the GM can go on (the words for it).
 */
export async function playerLowerInitiative(t: Table, id: string, to: number | null): Promise<{ how: 'free' | 'turn'; settled?: string }> {
  const c0 = t.combat.current
  const e0 = c0?.active ? c0.entries.find((x) => x.id === id && !x.hidden) : undefined
  if (!c0 || !e0) throw new TableError('That creature is not in the initiative order.')
  const party = await playersParty(t)
  const mine = (e: InitiativeEntry): boolean => !e.hidden && isPlayersEntry(e, t.scene?.tokens ?? [], party)
  if (!mine(e0)) throw new TableError(`${e0.name} isn't yours to move.`)
  if (to !== null && (!Number.isFinite(to) || to >= e0.init)) throw new TableError(`Choose a number below ${e0.init}.`)
  if (c0.fresh && c0.offer?.includes(id)) {
    const first = c0.entries[0]?.id
    const c = await t.combat.update((c) => {
      const e = c.entries.find((x) => x.id === id)
      if (!e) return { next: c, result: c }
      const entries = to === null ? c.entries : lowered(c.entries, e, { ...e, init: to })
      const { offer, ...rest } = c
      const left = (offer ?? []).filter((x) => x !== id && entries.some((y) => y.id === x && someoneBelow(entries, y)))
      const next: Combat = { ...rest, entries, turn: 0, ...(left.length ? { offer: left } : {}) }
      return { next, result: next }
    })
    const text = to === null ? `${e0.name} keeps initiative ${e0.init}.` : `${e0.name} lowers initiative from ${e0.init} to ${to} for the whole fight (free, just after the roll).`
    await t.events.append('initiative', `${t.playerName}: ${text}`)
    if (to !== null) await t.logLine('player', 'initiative', text)
    await restartFresh(t, first, c)
    if (c.offer?.length) return { how: 'free' }
    const now = c.entries[0]
    return {
      how: 'free',
      settled: `Initiative is settled: ${c.entries.filter(mine).map((e) => `${e.name} on ${e.init}`).join(', ')}.${now && !now.hidden ? ` ${now.name} goes first.` : ''}`
    }
  }
  if (to === null) throw new TableError('There is nothing to keep: the fight has begun.')
  if (!houseRule(t, 'initiativeLater')) throw new TableError('Lowering your initiative later is not one of this campaign\'s house rules.')
  if (c0.entries[c0.turn]?.id !== id) throw new TableError("You can lower your initiative on your own turn.")
  await giveUpTurn(t, to)
  await t.logLine('player', 'initiative', `${e0.name} gives up this turn to act on ${to} from the next round.`)
  return { how: 'turn' }
}

/** The creature whose turn it is gives it up: the next turn change moves it to its lower number. */
export async function giveUpTurn(t: Table, to: number): Promise<InitiativeEntry> {
  if (!houseRule(t, 'initiativeLater')) throw new TableError('Lowering initiative later is not switched on in this campaign\'s house rules.')
  return t.combat.update((c) => {
    const e = c.active ? c.entries[c.turn] : undefined
    if (!e) throw new TableError('No combat is running.')
    if (to >= e.init) throw new TableError(`${e.name} is on ${e.init}: the new number must be lower.`)
    return { next: { ...c, entries: c.entries.map((x) => (x === e ? { ...x, lowerTo: to } : x)) }, result: e }
  })
}

/** For the GM, just after the roll: what the house rule lets happen before anyone acts. */
export function freshNote(t: Table): string {
  const c = t.combat.current
  if (!c?.active || !c.fresh) return ''
  const ask = (c.offer ?? []).flatMap((id) => c.entries.find((e) => e.id === id)?.name ?? [])
  return (
    'House rule: before anyone acts, any creature may drop to a lower number for free. If one of yours would gain from it, lower it now with initiative_set {entry, init}. ' +
    (ask.length ? `The app is asking the player about ${ask.join(' and ')}: end your message here and wait. The answer comes as their next message; nobody acts before it.` : 'The player has nothing to choose, so go on when that is done.')
  )
}

/** The sheet an initiative entry stands for: its token's linked sheet, or a sheet with the same name. */
export function sheetForEntry(t: Table, e: InitiativeEntry): Sheet | undefined {
  const tok = e.tokenId ? t.scene?.tokens.find((x) => x.id === e.tokenId) : undefined
  if (tok?.sheet) return t.sheets.find(tok.sheet)
  return t.sheets.list().find((s) => s.name.toLowerCase() === e.name.toLowerCase())
}

/** Bring "start of turn" or "start of combat" resources back to full for these entries' sheets. */
export async function refillResources(t: Table, entries: InitiativeEntry[], reset: 'turn' | 'combat', log = true): Promise<{ all: string[]; visible: string[] }> {
  const lines: string[] = []
  const visible: string[] = []
  const done = new Set<string>()
  // An Eidolon's come back with its Summoner's: they share the turn.
  const sheets = entries.flatMap((e) => {
    const own = sheetForEntry(t, e)
    return own ? [own, ...eidolonsOf(t, own.id)].map((sheet) => ({ e, sheet })) : []
  })
  for (const { e, sheet } of sheets) {
    if (done.has(sheet.id)) continue
    done.add(sheet.id)
    if (!sheet.resources.some((r) => r.reset === reset && r.current < r.max)) continue
    const back: string[] = []
    const ch = await t.sheets.update(sheet.id, (s) => {
      for (const r of s.resources) {
        if (r.reset === reset && r.current < r.max) {
          r.current = r.max
          back.push(`${r.name} back to ${r.max}`)
        }
      }
      return s
    })
    const text = `${reset === 'turn' ? `Start of ${ch.after.name}'s turn` : 'Start of combat'}: ${ch.after.name}'s ${back.join(', ')}.`
    lines.push(text)
    if (isShown(ch.after) && !e.hidden) {
      visible.push(text)
      if (log) await t.logLine('app', 'sheet', text)
    }
  }
  if (log) t.refillNotes.push(...lines)
  return { all: lines, visible }
}

/** The turn changed: the new current creature gets its "start of turn" uses back. */
export async function turnStarted(t: Table, c: Combat, log = true): Promise<{ all: string[]; visible: string[] }> {
  const now = c.entries[c.turn]
  reactionBack(t, now?.tokenId ?? '-')
  const r = now ? await t.refillResources([now], 'turn', log) : { all: [], visible: [] }
  const au = await aurasOnTurn(t, c)
  if (log) t.refillNotes.push(...au.all)
  // 2e: the new creature's actions (less Slowed and Stunned) and its reaction back.
  const pf = t.family() === 'pf2e' ? await pf2eTurnStart(t) : { all: [], visible: [] }
  return { all: [...r.all, ...au.all, ...pf.all], visible: [...r.visible, ...au.visible, ...pf.visible] }
}

/** Is this the creature whose turn it is, with others after it? Taken out of the order, it must hand the turn on. */
export function leavesOnItsTurn(t: Table, ref: string): string | null {
  const c = t.combat.current
  if (!c?.active || c.fresh || c.entries.length < 2) return null
  const e = findEntry(c, ref)
  return c.entries[c.turn] === e ? e.id : null
}

export async function initiativeSet(t: Table, ref: string, patch: { init?: number; hidden?: boolean; remove?: boolean; name?: string; actions?: number; reaction?: boolean }): Promise<Combat> {
  const top = t.combat.current?.entries[0]?.id
  const c = await t.combat.update<Combat>((c) => {
    let entry: InitiativeEntry
    try {
      entry = findEntry(c, ref)
    } catch (err) {
      if (patch.remove || patch.init === undefined) throw err
      // Add a newcomer.
      const tok = (() => {
        try {
          return tokenFor(t, ref)
        } catch {
          return undefined
        }
      })()
      entry = { id: newId(), name: patch.name ?? tok?.name ?? ref, tokenId: tok?.id, init: patch.init, hidden: patch.hidden ?? tok?.hidden ?? false }
      const master = actsWith(t, entry, c.entries)
      if (master) throw new TableError(`${entry.name} acts on ${master.name}'s turn and has no place of its own in the order.`)
      const current = c.entries[c.turn]
      const entries = sortEntries([...c.entries, entry])
      const turn = current && !c.fresh ? entries.indexOf(current) : 0
      const next = { ...c, active: true, entries, turn }
      return { next, result: next }
    }
    const current = c.entries[c.turn]
    if (patch.remove) {
      const entries = c.entries.filter((e) => e !== entry)
      let turn = current === entry ? c.turn : entries.indexOf(current)
      // The last in the order leaves on its own turn: the next one starts a new round.
      const wraps = turn >= entries.length && entries.length > 0
      if (turn >= entries.length) turn = 0
      const next = { ...c, entries, turn: Math.max(0, turn), ...(wraps ? { round: c.round + 1 } : {}) }
      return { next, result: next }
    }
    const updated = {
      ...entry,
      ...(patch.init !== undefined ? { init: patch.init } : {}),
      ...(patch.hidden !== undefined ? { hidden: patch.hidden } : {}),
      ...(patch.name ? { name: patch.name } : {}),
      ...(patch.actions !== undefined ? { actions: Math.max(0, Math.min(5, patch.actions)) } : {}),
      ...(patch.reaction !== undefined ? { reaction: patch.reaction } : {})
    }
    const replaced = c.entries.map((e) => (e === entry ? updated : e))
    const entries = patch.init !== undefined ? sortEntries(replaced) : replaced
    const cur = current === entry ? updated : current
    const next = { ...c, entries, turn: c.fresh ? 0 : Math.max(0, entries.indexOf(cur)) }
    return { next, result: next }
  })
  await restartFresh(t, top, c)
  return c
}

/** Next turn. The step that calls this writes the refill lines itself (log false). */
export async function initiativeNext(t: Table, log = true): Promise<Combat & { refilled: { all: string[]; visible: string[] } }> {
  const c = await t.combat.update((c) => {
    if (!c.active || !c.entries.length) throw new TableError('No combat is running. Start one with initiative_start.')
    const next = nextTurn(c)
    return { next, result: next }
  })
  const refilled = await t.turnStarted(c, log)
  return { ...c, refilled }
}

export function initiativeEnd(t: Table): Promise<Combat> {
  return t.combat.update(() => {
    const next = structuredClone(EMPTY_COMBAT)
    return { next, result: next }
  })
}

/** The player's own hand on the turn order: Next turn, and 2e's actions. They can only touch entries they can see. */
export async function playerInitiative(t: Table, a: InitiativeAction): Promise<void> {
  const c0 = t.combat.current
  if (!c0?.active) throw new TableError('No combat is running.')
  const visible = (c: Combat, id: string): InitiativeEntry => {
    const e = c.entries.find((x) => x.id === id && !x.hidden)
    if (!e) throw new TableError('That entry is not in the initiative order.')
    return e
  }
  let text = ''
  let shown: string | null = null
  await t.combat.update((c) => {
    let next = c
    if (a.type === 'actions') {
      // 2e action pips on the player's own creatures (or any they can see: they keep the tracker tidy).
      const e = visible(c, a.id)
      next = spendActions(c, e.id, { actions: a.actions, reaction: a.reaction })
      const n = next.entries.find((x) => x.id === e.id)
      text = `${t.playerName} marked ${e.name}: ${n?.actions ?? 0} action${n?.actions === 1 ? '' : 's'} left${n?.reaction === false ? ', reaction used' : ''}.`
    } else {
      // The turn itself changes on the stage below, so saves and endings play in order.
      const ending = c.entries[c.turn]
      const peek = nextTurn(c)
      const now = peek.entries[peek.turn]
      text = `${t.playerName} pressed Next turn, ending ${ending ? `${ending.name}'s` : 'the'} turn. Now it's ${now.name}'s turn${
        peek.round !== c.round ? ` (round ${peek.round})` : ''
      }.`
      // The player's own log never names someone they can't see.
      if (now.hidden || ending?.hidden) shown = `${t.playerName} pressed Next turn${ending && !ending.hidden ? `, ending ${ending.name}'s turn` : ''}.`
    }
    return { next, result: null }
  })
  if (a.type === 'next') {
    await t.logLine('player', 'initiative', shown ?? text)
    const played = await t.stage.single((id) => runStep(t, { type: 'next_turn' }, id))
    // What the turn change did (saves, endings, refills), for the GM.
    const extra = played.replace(/^(.*?)(Round \d+\. )?Now it's [^.]*\.\s*/, '$1').trim()
    await t.events.append('initiative', `${text}${extra ? ` ${extra}` : ''}`)
    return
  }
  if (text) {
    await t.events.append('initiative', text)
    await t.logLine('player', 'initiative', text)
  }
}
