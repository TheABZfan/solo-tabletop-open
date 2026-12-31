import { floorOf, onFloor } from '../shared/floors'
import { turnsOf, walkFeet } from '../shared/movement'
import { isRanged } from '../shared/sheetRolls'
import type { Token } from '../shared/scene'
import type { Sheet } from '../shared/sheet'
import { sideOfFacts } from '../shared/spriteRules'
import { isVehicle } from '../shared/vehicleRides'
import { hasTrait } from '../shared/weaponTraits'
import { sensesPast, statusOn, struckWith } from './attackSkills'
import { knows, plainName } from './coverSkills'
import { spendActions } from './pf2eTurns'
import type { Table } from './table'
import { alert, bearingOf, canReact, reachOf, sparesSpent, spendSpare, usedReaction, type Bearing } from './tableAttack'
import { feetBetween, inReach, sightContext, sightLine, tokenSpot } from './tableCover'
import { HeldError, conditionsOf, has, playersOwn } from './tableDamage'
import { heldAttacks } from './tableHands'
import { statusList } from './tableStatuses'
import { walkingSpeed } from './tableTurn'

// Opportunity attacks: every walk in a fight is followed square by square, so that running past somebody counts as much
// as stepping away from them. 5e: leaving a foe's reach. 2e: moving within reach of a foe with Reactive
// Strike (or its like). The app finds them and says so before the walk; whoever runs the foe decides.
// Feats and features on the sheets change who may strike and when: coming into reach (Polearm Master), after a Disengage
// (Sentinel), moving inside the reach (Hold the Line), more than one reaction, and movers who are hard to catch.

/** What gives a foe its chance: leaving its reach (2e: moving in it), coming into it, moving within it, a Disengage beside it. */
type Kind = 'leave' | 'enter' | 'within' | 'disengage'

/** A foe that may strike a creature on its way. */
export interface Chance {
  by: Token
  /** The attack it would make, when its sheet tells. */
  weapon?: string
  /** What it is called: "opportunity attack", "Reactive Strike". */
  what: string
  reach: number
  /** Where on the way (index in the path) it comes: the last square in reach (2e: the first). */
  at: number
  /** The square nearest to that where the mover can stand while it is struck; undefined when all are taken. */
  stop?: number
  /** The player's own: they decide and roll. */
  his: boolean
  kind: Kind
}

const PF_STRIKES = /^(?:reactive strike|attack of opportunity|stand still)\b/i
const PF_TRIGGER = /leaves a square during a move action|uses a move action/i
const NO_REACTION = /\b(?:can(?:['’]?t|not)|no|without)\b[^.;]{0,30}\b(?:reactions?|opportunity attacks?)\b/i

// ---------------------------------------------------------------- what was said this turn

/** Pairs "foe:mover" of the turn under way. `owed`: the GM has been told. `past`: it lets the mover go ("*": everybody does). */
interface Said {
  turn: string
  owed: Map<string, Kind>
  past: Set<string>
  /** The square where the GM was told to play each blow, with its kind. */
  stops: Map<string, string>
  /** Blows made on somebody's way, and who made one. */
  struck: Set<string>
  /** Whose Disengage has been answered by the Sentinels beside it. */
  away: Set<string>
  /** Stopped where it stands by a hit (Sentinel): what did it, and whether the mover has been told. */
  halted: Map<string, { by: string; what: string; told: boolean }>
}
const said = new WeakMap<Table, Said>()

function now(t: Table): Said {
  const c = t.combat.current
  const turn = c?.active ? `${c.round}:${c.entries[c.turn]?.id}` : ''
  const s = said.get(t)
  if (s?.turn === turn) return s
  const fresh: Said = { turn, owed: new Map(), past: new Set(), stops: new Map(), struck: new Set(), away: new Set(), halted: new Map() }
  said.set(t, fresh)
  return fresh
}

const entryOf = (t: Table, tok: Token) => (t.combat.current?.active ? t.combat.current.entries.find((e) => e.tokenId === tok.id) : undefined)
const onTurn = (t: Table, tok: Token): boolean => {
  const c = t.combat.current
  return !!c?.active && c.entries[c.turn]?.tokenId === tok.id
}

/** Nobody strikes it for the rest of this turn (Disengage). */
export const letAllPass = (t: Table, mover: Token): void => void now(t).past.add(`*:${mover.id}`)

/** The GM's word on who doesn't strike. */
function heed(t: Table, mover: Token, safeFrom: string[] | undefined): 'all' | null {
  if (!safeFrom?.length) return null
  if (safeFrom.some((x) => x.trim().toLowerCase() === 'all')) {
    // Disengage lasts its whole turn; a push on somebody else's turn is only this once.
    if (!onTurn(t, mover)) return 'all'
    letAllPass(t, mover)
    // 5e: some strike all the same (Sentinel, Polearm Master).
    return t.family() === 'pf2e' ? 'all' : null
  }
  for (const ref of safeFrom) now(t).past.add(`${t.scenes.findToken(ref).id}:${mover.id}`)
  return null
}

// ---------------------------------------------------------------- feats and features

const SENTINEL = /^sentinel(?=$|\s*[^\s\w])/i
const HALTS = /^(?:sentinel(?=$|\s*[^\s\w])|hold the line\b|relentless avenger\b)/i
const HALTS_TEXT = /opportunity attack[^.]*[.,]?[^.]*\bspeed\b[^.]{0,30}\b(?:0|zero)\b/i
const COMES_IN = /\b(?:enters?|moves? into|comes? (?:with)?in(?:to)?)\b[^.]{0,20}\breach\b/i
const polearm = (w: Bearing): boolean => /\b(?:quarterstaff|spear|glaive|halberd|pike|lance)\b/i.test(w.name) || (hasTrait(w, 'heavy', true) && hasTrait(w, 'reach', true))

/** The feature that stops a creature it hits with an opportunity attack. */
const halter = (t: Table, tok: Token): string | null => {
  if (t.family() === 'pf2e') return null
  const sheet = t.linkedSheet(tok)
  const f = knows(sheet, HALTS) ?? sheet?.features.find((x) => HALTS_TEXT.test(x.text ?? ''))
  return f ? (HALTS.exec(plainName(f.name))?.[0] ?? (knows(sheet, SENTINEL) === f ? 'Sentinel' : plainName(f.name))) : null
}

/** The feature that lets it strike whoever comes into its reach, and with what. */
function setAgainst(t: Table, tok: Token): { what: string; weapon?: string; reach: number } | null {
  const sheet = t.linkedSheet(tok)
  if (!sheet) return null
  if (t.family() !== 'pf2e' && knows(sheet, /\bpolearm master\b/i)) {
    const s = strikeOf(t, tok, polearm)
    if (s?.weapon) return { what: 'Polearm Master', ...s }
  }
  const f = sheet.features.find((x) => !/\bpolearm master\b/i.test(`${x.name} ${x.text ?? ''}`) && COMES_IN.test(x.text ?? '') && /\breaction\b/i.test(`${x.name} ${x.kind ?? ''} ${x.text}`) && /\b(?:attack|strike)/i.test(x.text ?? ''))
  const s = f && strikeOf(t, tok)
  return f && s ? { what: plainName(f.name).replace(/\s*[[(].*$/, ''), ...s } : null
}

/** A spell or form of its own (Zephyr Strike, Kinetic Jaunt, an Avatar's last form) under which its movement provokes nothing. */
const ownFreedom = (s: { name: string; effect?: string; caster?: { token?: string; sheet?: string } }, tok: Token): boolean =>
  /\bapex predator\b/i.test(s.name) ||
  (/\bno opportunity attacks\b|\bprovok/i.test(s.effect ?? '') && !!s.caster && (s.caster.token === tok.id || (!!s.caster.sheet && s.caster.sheet.toLowerCase() === tok.sheet?.toLowerCase())))
const onIt = (tok: Token, s: { targets: { token?: string; sheet?: string }[] }): boolean => s.targets.some((x) => x.token === tok.id || (!!x.sheet && x.sheet.toLowerCase() === tok.sheet?.toLowerCase()))

/** 5e: its movement never provokes opportunity attacks. What holds only for one move or one form isn't always on. */
function slips(t: Table, tok: Token): boolean {
  const sheet = t.linkedSheet(tok)
  if (knows(sheet, /^flyby\b/i) || statusList(t).some((s) => onIt(tok, s) && ownFreedom(s, tok))) return true
  return !!sheet?.features.some((f) => /\b(?:does|do)(?:n['’]t| not) provoke\b/i.test(f.text ?? '') && !/\b(?:while|when|whenever|if|until|once|after|immediately|reaction|bonus action|this movement|part of|half your|fusion|active)\b/i.test(f.text ?? ''))
}

/** 5e: opportunity attacks against it have Disadvantage. */
function nimble(sheet: Sheet | undefined): string | null {
  if (knows(sheet, /^speedy\b/i)) return 'Speedy'
  if (knows(sheet, /^escape the horde\b/i)) return 'Escape the Horde'
  const f = sheet?.features.find((x) => /opportunity attacks[^.]{0,40}\bdisadvantage\b/i.test(x.text ?? '') && !(/\bescape the horde\b/i.test(x.text ?? '') && /\bmultiattack defense\b/i.test(x.text ?? '')))
  return f ? plainName(f.name) : null
}

/** 5e: a melee attack on a foe this turn keeps that foe from striking after it (Fancy Footwork, the older Mobile). */
function footwork(t: Table, mover: Token, by: Token): boolean {
  const sheet = t.linkedSheet(mover)
  if (!sheet || !onTurn(t, mover) || !(knows(sheet, /^fancy footwork\b/i) || knows(sheet, /^mobile$/i))) return false
  const melee = sheet.actions.filter((a) => a.attack !== undefined && a.attack !== '').map((a) => ({ a, w: bearingOf(sheet, a) })).filter(({ a, w }) => w.swings || (!w.ranged && !isRanged(a)))
  return struckWith(t, mover, by).some((n) => melee.some(({ a }) => a.name.toLowerCase() === n))
}

/** A reaction beyond the usual one that is good for this blow: "turn" comes with every turn, "round" from its own store. */
function spare(t: Table, by: Token): 'turn' | 'round' | null {
  const sheet = t.linkedSheet(by)
  if (!sheet || onTurn(t, by)) return null
  const pf = t.family() === 'pf2e'
  const everyTurn = pf ? knows(sheet, /^boundless reprisals\b/i) : (knows(sheet, /^vigilant defender\b/i) ?? sheet.features.find((f) => /\breaction on (?:every|each)(?: creature['’]s)? turn\b/i.test(f.text ?? '')))
  if (everyTurn && ![...now(t).struck].some((k) => k.startsWith(`${by.id}:`))) return 'turn'
  // A hydra's sheet doesn't count its heads: five is the usual number, and the first has the usual reaction.
  const most = pf ? (knows(sheet, /^(?:tactical|combat) reflexes\b/i) ? 1 : 0) : sheet.features.some((f) => /^reactive heads\b/i.test(f.name)) ? 4 : 0
  return sparesSpent(t, by.id) < most ? 'round' : null
}

const mayReact = (t: Table, by: Token): boolean => canReact(t, by) || (alert(t, by) && !!spare(t, by))

/** Is this attack a blow on the target's way? What makes it harder then. Null for any other attack. */
export function onTheWay(t: Table, by: Token, target: Token): { nimble?: string; guarded?: boolean } | null {
  const kind = t.combat.current?.active && !onTurn(t, by) ? now(t).owed.get(`${by.id}:${target.id}`) : undefined
  if (!kind) return null
  const sheet = t.linkedSheet(target)
  if (t.family() === 'pf2e') return { guarded: !!knows(sheet, /^guarded movement\b/i) }
  const n = kind === 'enter' ? null : nimble(sheet)
  return n ? { nimble: n } : {}
}

// ---------------------------------------------------------------- who could strike

/** The melee attack a creature would make off its turn, and how far it reaches. Null: it has none. */
function strikeOf(t: Table, tok: Token, fits: (w: Bearing) => boolean = () => true): { weapon?: string; reach: number } | null {
  const sheet = t.linkedSheet(tok)
  const all = (sheet?.actions ?? []).filter((a) => a.attack !== undefined && a.attack !== '')
  // No attacks written down: one square, unless its notes say more. A guess too long would stop walks for nothing.
  if (!sheet || !all.length) return { reach: Number(/\breach (\d+)/i.exec(`${tok.notes ?? ''} ${tok.description ?? ''}`)?.[1] ?? 0) || t.scene!.grid.feet || 5 }
  const melee = all.map((a) => ({ a, w: bearingOf(sheet, a) })).filter(({ a, w }) => !!a.damage && (w.swings || (!w.ranged && !isRanged(a))))
  // With its spells alone it still strikes: War Caster.
  if (!melee.length) return knows(sheet, /^war caster\b/i) ? { reach: t.scene!.grid.feet || 5 } : null
  // What it holds, when that can strike; else the longest of what it has.
  const held = heldAttacks(t, tok)
  const inHand = melee.filter(({ a }) => held.includes(a.id))
  const pick = (inHand.length ? inHand : melee).filter(({ w }) => fits(w))
  if (!pick.length) return null
  return pick.map(({ a, w }) => ({ weapon: a.name, reach: reachOf(t, tok, w).near })).reduce((x, y) => (y.reach > x.reach ? y : x))
}

/** The reaction it would strike with, or null when it has nothing of the kind. */
function reactionOf(t: Table, tok: Token): string | null {
  if (t.family() !== 'pf2e') return 'opportunity attack'
  const f = t.linkedSheet(tok)?.features.find((x) => PF_STRIKES.test(x.name.trim()) || PF_TRIGGER.test(x.text ?? ''))
  return f ? f.name.replace(/\s*[[(].*$/, '').trim() : null
}

const sideOf = (t: Table, tok: Token): string | undefined => sideOfFacts(t.spriteFacts(tok.id))
const foes = (a: string | undefined, b: string | undefined): boolean => (a === 'enemy') !== (b === 'enemy') && a !== 'neutral' && b !== 'neutral'

const barred = (t: Table, tok: Token): boolean =>
  conditionsOf(t, tok).some((c) => NO_REACTION.test(c)) ||
  statusList(t).some((s) => NO_REACTION.test(`${s.name}. ${s.effect ?? ''}`) && onIt(tok, s) && !ownFreedom(s, tok))

/** Everybody who may strike `mover` on this way, in the order it happens. `free`: can it stand on this square? */
export function chances(t: Table, mover: Token, path: string[], free: (cell: string) => boolean = () => true): Chance[] {
  const scene = t.scene
  if (!scene || !t.combat.current?.active || path.length < 2 || isVehicle(mover)) return []
  const pf = t.family() === 'pf2e'
  // One square is a Step, two in Tiger Stance. With Mobility half its Speed goes unanswered too.
  const feet = pf ? walkFeet(onFloor(scene, floorOf(mover)), mover, path, t.rule) : 0
  if (pf && (path.length === 2 || (path.length === 3 && feet <= 10 && statusOn(t, mover, /^tiger stance\b/i)))) return []
  if (pf && knows(t.linkedSheet(mover), /^mobility\b/i) && feet <= (walkingSpeed(t.linkedSheet(mover)?.values.speed) ?? 0) / 2) return []
  const s = now(t)
  const all = s.past.has(`*:${mover.id}`)
  if (pf && all) return []
  const disengaged = !pf && (all || !!statusOn(t, mover, /disengag/i) || conditionsOf(t, mover).some((c) => /disengag/i.test(c)))
  // No opportunity attacks against it. Polearm Master is a blow of its own, and Sentinel answers the Disengage itself.
  const slipped = !pf && (disengaged || slips(t, mover))
  const mine = sideOf(t, mover)
  const along = path.map((cell) => ({ ...mover, cell }))
  const unseen = has(conditionsOf(t, mover), 'invisible')
  let ctx: ReturnType<typeof sightContext> | undefined
  const out: Chance[] = []
  for (const by of scene.tokens) {
    if (by.id === mover.id || by.kind === 'object' || by.spell || isVehicle(by) || floorOf(by) !== floorOf(mover)) continue
    if (!foes(mine, sideOf(t, by)) || s.past.has(`${by.id}:${mover.id}`)) continue
    // Someone lying in wait who isn't in the fight yet stays out of it.
    if (by.hidden && !entryOf(t, by)) continue
    // The party can't strike what the player hasn't been shown.
    if (mover.hidden && mine === 'enemy') continue
    if (!mayReact(t, by) || barred(t, by)) continue
    const sheet = t.linkedSheet(by)
    const strikes = (i: number): boolean => {
      const line = sightLine(t, tokenSpot(by), tokenSpot(along[i]), (ctx ??= sightContext(scene)))
      return line.cover !== 'total' && !line.unseen && (!unseen || sensesPast(t, by, line.feet, 'invisible'))
    }
    const last = path.length - 1
    const found: { kind: Kind; what: string; weapon?: string; reach: number; at: number; near: boolean[] }[] = []
    const look = (kind: Kind, what: string, strike: { weapon?: string; reach: number } | null, when: (near: boolean[], i: number) => boolean): void => {
      if (!strike) return
      const near = along.map((x) => inReach(t, by, x, strike.reach))
      const at = near.findIndex((yes, i) => yes && when(near, i) && strikes(i))
      if (at >= 0) found.push({ kind, what, ...strike, at, near })
    }
    const what = reactionOf(t, by)
    if (what && !(slipped || footwork(t, mover, by))) {
      const holds = !pf && !!knows(sheet, /^hold the line\b/i)
      if (holds) look('within', `${what}, Hold the Line`, strikeOf(t, by), (_, i) => i < last)
      else look('leave', what, strikeOf(t, by), (near, i) => i < last && (pf || !near[i + 1]))
    } else if (what && disengaged && !s.away.has(mover.id) && knows(sheet, SENTINEL)) {
      look('disengage', `${what}, Sentinel: it Disengaged beside it`, strikeOf(t, by), (_, i) => i === 0 && feetBetween(t, by, along[0]) <= 5)
    }
    const set = setAgainst(t, by)
    if (set) look('enter', set.what, set, (near, i) => i > 0 && !near[i - 1])
    const c = found.reduce<(typeof found)[number] | undefined>((x, y) => (!x || y.at < x.at ? y : x), undefined)
    if (!c) continue
    const { at, near } = c
    // Told of it already, it is being walked to that very square.
    if (s.stops.get(`${by.id}:${mover.id}`) === `${c.kind}:${path[last]}`) continue
    // Where it stands when the blow comes: it can't stop on somebody else's square.
    let stop: number | undefined
    for (let i = at; i >= 0 && near[i] && stop === undefined; i--) if (i === 0 || free(path[i])) stop = i
    if ((pf || c.kind === 'enter') && stop === undefined) for (let i = at + 1; i < last + (c.kind === 'enter' ? 1 : 0) && near[i] && stop === undefined; i++) if (free(path[i])) stop = i
    out.push({ by, kind: c.kind, what: c.what, reach: c.reach, at, his: playersOwn(t, by), ...(c.weapon ? { weapon: c.weapon } : {}), ...(stop !== undefined ? { stop } : {}) })
  }
  // The Disengage is behind it: walking up to another Sentinel later is no Disengage beside that one.
  if (disengaged && !out.some((c) => c.kind === 'disengage')) s.away.add(mover.id)
  return out.sort((a, b) => a.at - b.at)
}

// ---------------------------------------------------------------- what the GM is told

type Args = Record<string, unknown>

function walk(mover: Token, path: string[], from: number, to: number, more: Args): Args {
  const turns = turnsOf(path.slice(from, to + 1))
  return { type: 'move', token: mover.id, to: path[to], ...(turns.length > 2 ? { via: turns.slice(1, -1) } : {}), ...more }
}

/** The steps that play it: walk to where it is struck, the blow, on to the next. They end where the player has to say. */
function script(mover: Token, path: string[], list: Chance[], from: number, more: Args): { steps: Args[]; ask?: Chance; rest?: Args } {
  const steps: Args[] = []
  let cur = from
  for (const c of list) {
    const stop = Math.max(cur, c.stop ?? cur)
    if (stop > cur) steps.push(walk(mover, path, cur, stop, more))
    cur = stop
    if (c.his) return { steps, ask: c, ...(cur === path.length - 1 ? {} : { rest: walk(mover, path, cur, path.length - 1, { ...more, safe_from: [c.by.id] }) }) }
    steps.push({ type: 'attack', attacker: c.by.id, target: mover.id, ...(c.weapon ? { weapon: c.weapon } : {}) })
  }
  if (cur < path.length - 1) steps.push(walk(mover, path, cur, path.length - 1, more))
  return { steps }
}

function tell(s: Said, mover: Token, path: string[], list: Chance[]): void {
  for (const c of list) {
    s.owed.set(`${c.by.id}:${mover.id}`, c.kind)
    if (c.stop) s.stops.set(`${c.by.id}:${mover.id}`, `${c.kind}:${path[c.stop]}`)
  }
}

const nameOf = (c: Chance): string => `${c.by.name}${c.by.hidden ? ' (hidden)' : ''}`

function notes(t: Table, mover: Token, list: Chance[]): string {
  const out: string[] = []
  const bare = list.filter((c) => !c.his && !t.linkedSheet(c.by)?.actions.length)
  if (bare.length) out.push(`Add weapon, attack_bonus and damage for ${bare.map((c) => c.by.name).join(', ')} (no attacks on a sheet).`)
  const pf = t.family() === 'pf2e'
  for (const c of list) {
    const stops = c.kind === 'enter' ? null : halter(t, c.by)
    if (stops) out.push(`${c.by.name} has ${stops}: a hit leaves the mover no Speed for this turn, so leave out the rest of the walk then.`)
    if (!pf && c.kind !== 'enter' && knows(t.linkedSheet(c.by), /^war caster\b/i)) out.push(`${c.by.name} has War Caster: a spell of one action at ${mover.name} alone may take the place of the attack.`)
    if (pf && /^stand still\b/i.test(c.what)) out.push(`${c.by.name}'s Stand Still: a critical hit ends the move there.`)
  }
  const n = pf || list.every((c) => c.kind === 'enter') ? null : nimble(t.linkedSheet(mover))
  if (n) out.push(`${mover.name} has ${n}: opportunity attacks against it have Disadvantage${list.some((c) => c.his) ? ', theirs too' : ' (the app rolls it so)'}.`)
  if (!pf && list.some((c) => c.kind === 'enter' || c.kind === 'disengage')) out.push('A Disengage does not stop this: only safe_from with the id does.')
  if (list.some((c) => c.stop === undefined)) out.push('There is no free square to stop on in that reach, so the blow is played from where it stands before.')
  return out.length ? ` ${out.join(' ')}` : ''
}

/** Before a move the GM makes: null when nobody may strike, else what they have to settle first. */
export function provoked(t: Table, mover: Token, path: string[] | null, safeFrom: string[] | undefined, free: (cell: string) => boolean, more: Args = {}): string | null {
  const s = now(t)
  if (t.combat.current?.active && t.tokenState(mover).hp?.current === 0 && [...s.owed.keys()].some((k) => k.endsWith(`:${mover.id}`)) && !safeFrom?.length) {
    return `${mover.name} fell to the blow on its way: it goes no further than ${mover.cell}.`
  }
  if (heed(t, mover, safeFrom) === 'all' || !path) return null
  const halt = halts(t, mover)
  if (halt) return `${mover.name} was hit by ${halt.by} (${halt.what}): its Speed is 0 for the rest of this turn, so it stays at ${mover.cell}. Send the move again only if something else moves it.`
  const list = chances(t, mover, path, free)
  if (!list.length) return null
  tell(s, mover, path, list)
  const pf = t.family() === 'pf2e'
  const who = list.map((c) => `${nameOf(c)} at ${path[c.at]} (${c.what}, reach ${c.reach} ft)`).join('; ')
  const { steps, ask, rest } = script(mover, path, list, 0, more)
  const how = ask
    ? `${steps.length ? `Play ${JSON.stringify(steps)}, then tell` : 'Tell'} ${t.playerName} that ${mover.name} is ${ask.kind === 'enter' ? 'coming into reach of' : pf || ask.kind === 'within' ? 'moving within reach of' : 'slipping away from'} ${ask.by.name}, ask if they take the ${ask.what}${ask.kind === 'enter' ? ' attack' : ''}, and end your turn. They roll it themselves.${rest ? ` After their answer: ${JSON.stringify(rest)}.` : ''}`
    : `If ${list.length > 1 ? 'they strike' : 'it strikes'}, play ${JSON.stringify(steps)} instead.`
  return (
    `on this way ${mover.name} ${pf ? 'moves within reach of a foe with a reaction for it' : list.every((c) => c.kind === 'leave') ? "leaves a foe's reach" : 'gives a foe its chance'}: ${who}. ${how}${notes(t, mover, list)} ` +
    `Nearly every foe takes this blow; whoever lets it go is named in safe_from ["id"]. safe_from ["all"] when ${pf ? 'the move triggers no reactions or it' : 'it Disengaged,'} was pushed or carried.`
  )
}

/** The event for the GM when the player's own walk stops for a foe. `path` starts where they set off, `at` is where they stand. */
export function stoppedText(t: Table, mover: Token, path: string[], at: number, list: Chance[]): string {
  const s = now(t)
  const first = list.filter((c) => (c.stop ?? 0) <= at)
  tell(s, mover, path, first)
  const { steps } = script(mover, path, first, at, {})
  return (
    `${mover.name} is on the way to ${path[path.length - 1]} and stands at ${path[at]}, where ${first.map((c) => `${c.by.name} may strike (${c.what})`).join(' and ')} first. ` +
    `Settle it now: play ${JSON.stringify(steps)}. ${at < path.length - 1 ? 'The last step finishes their walk; when a foe lets them go, leave its attack out and give that step safe_from.' : 'Their walk ends there.'}${notes(t, mover, first)}`
  )
}

/** Foes the player's walk would let strike: only those they can see, and none the GM has been told of this turn. */
export function chancesAgainstHim(t: Table, mover: Token, path: string[], free: (cell: string) => boolean): Chance[] {
  const s = now(t)
  return chances(t, mover, path, free).filter((c) => !c.by.hidden && t.canSee(c.by) && s.owed.get(`${c.by.id}:${mover.id}`) !== c.kind)
}

/** Its Speed is 0 after a hit this turn: said once, since something else may still move it. */
export function halts(t: Table, mover: Token): { by: string; what: string } | null {
  const h = t.combat.current?.active ? now(t).halted.get(mover.id) : undefined
  if (!h || h.told) return null
  h.told = true
  return h
}

/** A blow on somebody's way has hit: what that does to the mover. '' for any other hit. */
export function strikeLanded(t: Table, by: Token, target: Token): string {
  if (!t.combat.current?.active) return ''
  const s = now(t)
  const key = `${by.id}:${target.id}`
  const what = s.struck.has(key) && s.owed.get(key) !== 'enter' ? halter(t, by) : null
  if (!what) return ''
  s.halted.set(target.id, { by: by.name, what, told: false })
  return `${what}: ${target.name}'s Speed is 0 for the rest of this turn.`
}

/** 5e: a Sentinel beside a creature that hits somebody else may strike it for that. */
export function guardianNote(t: Table, by: Token, target: Token): string {
  if (!t.combat.current?.active || t.family() === 'pf2e' || (t.tokenState(by).hp?.current ?? 1) <= 0) return ''
  const mine = sideOf(t, by)
  const out: string[] = []
  for (const x of t.scene?.tokens ?? []) {
    if (x.id === by.id || x.id === target.id || x.kind === 'object' || !knows(t.linkedSheet(x), SENTINEL) || !foes(mine, sideOf(t, x)) || (x.hidden && !entryOf(t, x)) || floorOf(x) !== floorOf(by)) continue
    if ((by.hidden && mine === 'enemy') || feetBetween(t, x, by) > 5 || !mayReact(t, x) || barred(t, x) || !strikeOf(t, x)) continue
    now(t).owed.set(`${x.id}:${by.id}`, 'disengage')
    out.push(`Sentinel: ${x.name} may make an opportunity attack against ${by.name} for hitting ${target.name}. ${playersOwn(t, x) ? `Ask ${t.playerName} now.` : 'Decide now.'}`)
  }
  return out.join(' ')
}

/** 5e: War Caster answers with a spell instead of a blow. That was its reaction. */
export async function spellTaken(t: Table, by: Token, target: Token): Promise<void> {
  if (t.family() !== 'pf2e' && knows(t.linkedSheet(by), /^war caster\b/i) && t.combat.current?.active && now(t).owed.get(`${by.id}:${target.id}`) !== 'enter') await strikeTaken(t, by, target, true)
}

/** An attack was rolled: when it is the blow that was due, the attacker's reaction is spent. `told`: only its outcome was given, maybe for a roll made before. */
export async function strikeTaken(t: Table, by: Token, target: Token, told = false): Promise<void> {
  const key = `${by.id}:${target.id}`
  if (!t.combat.current?.active || onTurn(t, by) || !now(t).owed.has(key) || (told && now(t).struck.has(key))) return
  const extra = spare(t, by)
  now(t).struck.add(key)
  if (extra === 'round') spendSpare(t, by.id)
  if (extra) return
  usedReaction(t, by.id)
  const e = entryOf(t, by)
  if (e && t.family() === 'pf2e') await t.combat.update((c) => ({ next: spendActions(c, e.id, { reaction: false }), result: null }))
}

/** Hold a GM's move until the blows on its way are settled. */
export function holdForStrikes(t: Table, moves: { token: string; to: string; via?: string[]; through_walls?: boolean; safe_from?: string[] }[]): void {
  if (!t.combat.current?.active) return
  const group = new Set(moves.map((m) => t.scenes.findToken(m.token).id))
  const out: string[] = []
  for (const m of moves) {
    const mover = t.scenes.findToken(m.token)
    const route = (steps: string[]): string[] | null =>
      t.scenes.wayOf(mover, steps, { rule: t.rule, sideOf: (id) => sideOfFacts(t.spriteFacts(id)), throughWalls: !!m.through_walls, ...(moves.length > 1 ? { ignore: group } : {}) })
    const why = provoked(t, mover, route([...(m.via ?? []), m.to]), m.safe_from, (cell) => !!route([cell]), m.through_walls ? { through_walls: true } : {})
    if (why) out.push(why)
  }
  if (out.length) throw new HeldError(`${out.join(' ')}${moves.length > 1 ? ' Take those it is about out of the group, or give their move safe_from.' : ''} Nothing of this move was shown.`)
}
