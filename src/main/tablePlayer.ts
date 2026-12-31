import { sideOfFacts } from '../shared/spriteRules'
import { elevationLabel, elevationView, type Token } from '../shared/scene'
import { diceFrom, findIn, isShown, makeCalc, playerRuns } from '../shared/sheet'
import { formatCell, parseCell } from '../shared/grid'
import { turnsOf } from '../shared/movement'
import { SvgArtSchema } from '../shared/tokenArt'
import { floorName, floorOf, landing, onFloor } from '../shared/floors'
import { squareRef } from './floorRefs'
import { changeFloorStep, flightFloor } from './tableFloors'
import { TableError } from './jsonStore'
import { effectStep, type EffectPlay } from './effectsRun'
import { weaponEffectFor } from '../shared/effects'
import { insideChanges, insideNow } from './tableAuras'
import type { Table } from './table'
import { drawForRoll } from './tableHands'
import { chancesAgainstHim, guardianNote, halts, letAllPass, stoppedText, strikeLanded, strikeTaken, type Chance } from './opportunity'
import { countMove } from './tableTurn'
import { critFrom, rememberStrike } from './attackSkills'
import { pastCover, shotKind, type Shot } from './coverSkills'
import { conditionsOf, has } from './tableDamage'
import { sightLine, tokenSpot } from './tableCover'
import { findSpellEntry, moveForAction, type SpellEntry } from '../shared/spellBook'
import { degreeOfSuccess } from '../shared/gameSystems'
import { acOf, castSpell } from './tableSpells'
import type { CastSpellInput } from './spellShapes'
import { isVehicle, ridersOf } from '../shared/vehicleRides'
import { featurePlays, ridersFor } from '../shared/featureOptions'
import { acAgainst, countAttack, critUpClose, goesFar, isWrestling, playerBearing, playerGraze, rememberHit, saveDcOf, skillAgainst } from './tableAttack'
import { CHALLENGE, challenges, challengeOnHit } from './eidolonChallenge'
import type { AttackOutcome, MoveAnswer, RiderOffer } from '../shared/ipc'

// What the player does with their own tokens: moving them, aiming effects, and changing their look.

/** The player's token for a sheet (linked to it), or their first token. */
export function playerTokenFor(t: Table, sheetId?: string): Token | undefined {
  // Their Eidolon acts from its own token, whoever moves it.
  if (sheetId && t.sheets.find(sheetId)?.eidolon) return t.scene?.tokens.find((x) => !x.hidden && x.sheet?.toLowerCase() === sheetId.toLowerCase())
  const mine = (t.scene?.tokens ?? []).filter((x) => x.owner === 'player' && !x.hidden)
  return mine.find((x) => sheetId && x.sheet?.toLowerCase() === sheetId.toLowerCase()) ?? mine[0]
}

/** An attack the player aimed: its animation waits for their attack roll, then shows the hit or the miss. */
export interface PendingAim {
  sheetId: string
  item: string
  name: string
  /** The token or square they aimed at. */
  target: string
  from: string
  at: number
  /** The element they picked (Chromatic Orb). */
  element?: CastSpellInput['element']
  /** 2e: actions spent (a two-action Elemental Blast). */
  actions?: number
}
const pending = new Map<string, PendingAim>()

/** The sheet item (attack or spell) by id or name. */
function sheetItem(t: Table, sheetId: string, item: string): { id: string; name: string; effect?: unknown; attack: boolean; isSpell: boolean; entry?: SpellEntry } | undefined {
  const sheet = t.sheets.require(sheetId)
  const key = item.trim().toLowerCase()
  const act = sheet.actions.find((a) => a.id === key || a.name.toLowerCase() === key)
  const pf = typeof t.family === 'function' && t.family() === 'pf2e'
  if (act) {
    // A 2e move behind a sheet attack (Demoralize) plays as that move; a 5e class feature
    // attack (a monk's Flurry of Blows) as that feature.
    const feat = !pf && !act.effect ? findSpellEntry(act.name, 'dnd5e') : null
    const move = pf ? moveForAction(act.name) : feat?.feature && feat.attack ? feat : null
    return { id: act.id, name: act.name, effect: act.effect ?? (act.attack !== undefined && act.attack !== '' ? weaponEffectFor(act) : undefined), attack: act.attack !== undefined && act.attack !== '', isSpell: false, ...(move ? { entry: move } : {}) }
  }
  const sp = sheet.spells.find((a) => a.id === key || a.name.toLowerCase() === key)
  if (sp) {
    const entry = findSpellEntry(sp.name, typeof t.family === 'function' ? t.family() : undefined)
    return { id: sp.id, name: sp.name, effect: sp.effect, attack: !!sp.attack || !!entry?.attack, isSpell: true, ...(entry ? { entry } : {}) }
  }
  // A 5e class feature on the sheet (Action Surge), or one of its options (Trip from Cunning Strike).
  if (!pf) {
    for (const f of sheet.features) {
      const opt = featurePlays(f).find((e) => !e.attack && (e.id === key || [e.name, ...(e.aliases ?? [])].some((n) => n.toLowerCase() === key) || f.id === key || f.name.toLowerCase() === key))
      if (opt) return { id: opt.id, name: opt.name, attack: false, isSpell: false, entry: opt }
    }
  }
  return undefined
}

/** "water", "cold, 2 actions": the element (and actions) the player picked for a kinetic blast. */
export function parseChoice(choice: string | undefined): { element?: string; actions?: number } {
  if (!choice) return {}
  const m = /^\s*([a-z]+)\s*(?:,\s*([123])\s*actions?)?\s*$/i.exec(choice)
  if (!m) return {}
  return { element: m[1].toLowerCase(), ...(m[2] ? { actions: Number(m[2]) } : {}) }
}

/**
 * the player used an attack or spell with an animation, aimed at a square or a token they can see.
 * A spell the app knows plays in full (a teleport jumps there; a lasting spell leaves its look).
 * An attack only animates after their attack roll, once the app knows if it hit ("pending").
 */
export async function playerEffect(t: Table, sheetId: string, item: string, target: string, element?: string): Promise<string> {
  const sheet = t.sheets.require(sheetId)
  if (!playerRuns(sheet)) throw new TableError("That isn't your sheet.")
  const it = sheetItem(t, sheetId, item)
  const entry = it?.entry
  if (!it || (!it.effect && !entry)) throw new TableError(`${item} has no effect to play.`)
  // Wild Shape: "beast:Brown Bear" is the form picked.
  const beast = element?.startsWith('beast:') ? element.slice(6).trim().slice(0, 60) : undefined
  const choice = parseChoice(beast ? undefined : element)
  element = choice.element
  const from = playerTokenFor(t, sheet.id)
  if (!from) throw new TableError(sheet.eidolon ? `${sheet.name}'s token is not on this map.` : 'Your token is not on this map.')
  const el = element && entry?.elements?.includes(element) ? (element as CastSpellInput['element']) : undefined
  const scene = t.scene!
  if (target === 'self') target = from.id
  const tok = scene.tokens.find((x) => x.id === target)
  let targetRef: string
  let targetName: string
  if (tok) {
    if (!t.canSee(tok)) throw new TableError('You can’t see that.')
    if (entry?.teleport) throw new TableError(`${it.name}: pick an empty square to appear on.`)
    const line = tok.id !== from.id ? sightLine(t, tokenSpot(from), tokenSpot(tok)) : null
    if (line?.glass) throw new TableError(`You see ${tok.name} through a shut window. Open or break it first.`)
    if (line?.cover === 'total') throw new TableError(`${floorOf(tok) === floorOf(from) ? 'Walls' : 'Walls or the floor'} block every line to ${tok.name} from where you stand.`)
    targetRef = tok.id
    targetName = `${tok.name} (${tok.cell})`
  } else {
    targetRef = targetName = squareRef(scene, target, floorOf(from)).ref
  }
  // An attack: wait for the roll.
  if (it.attack && (!entry || entry.attack)) {
    pending.set(sheet.id.toLowerCase(), { sheetId: sheet.id, item, name: it.name, target: targetRef, from: from.id, at: Date.now(), ...(el ? { element: el } : {}), ...(choice.actions ? { actions: choice.actions } : {}) })
    await t.events.append('effect', `${t.playerName} aims ${it.name} at ${targetName}.`)
    return 'pending'
  }
  await t.events.append('effect', `${t.playerName} aims ${it.name} at ${targetName}.`)
  if (t.stage.busy) return 'busy'
  if (entry) {
    const input: CastSpellInput = {
      spell: entry.name,
      caster: from.id,
      spend: false,
      ...(el ? { element: el } : {}),
      ...(beast && entry.look?.look === 'wildshape' ? { beast } : {}),
      ...(entry.aim === 'point' || entry.teleport || !tok ? { at: targetRef } : { target: targetRef })
    }
    if (entry.aim === 'self') {
      delete input.at
      delete input.target
    }
    return t.stage.section(() => castSpell(t, input), 0, { anyTab: true })
  }
  const play: EffectPlay = typeof it.effect === 'string' ? { preset: it.effect } : { ...(it.effect as EffectPlay) }
  return t.stage.single(() => effectStep(t, { ...play, from: from.id, to: targetRef, ignore_cover: true }, { fromToken: from }), { anyTab: true })
}

/** The player's attack roll landed: an aimed attack now animates as a hit or a miss. */
export async function playerAttackRolled(t: Table, sheetId: string, roll: { item?: string; total: number; nat: number | null; waitMs?: number }): Promise<void> {
  const aim = pending.get(sheetId.toLowerCase())
  const [from, to] = [aim?.from, aim?.target].map((id) => t.scene?.tokens.find((x) => x.id === id))
  const feet = from && to && roll.item?.toLowerCase() === aim!.item.trim().toLowerCase() ? sightLine(t, tokenSpot(from), tokenSpot(to))?.feet : undefined
  const done = roll.item ? await drawForRoll(t, sheetId, roll.item, feet) : undefined
  try {
    await attackRolled(t, sheetId, roll)
  } finally {
    done?.()
  }
}

async function attackRolled(t: Table, sheetId: string, roll: { item?: string; total: number; nat: number | null; waitMs?: number }): Promise<void> {
  const p = pending.get(sheetId.toLowerCase())
  pending.delete(sheetId.toLowerCase())
  // Not aimed on the map, or a roll for something else (the aim was dropped): they just see the total.
  if (!p || (roll.item && roll.item.toLowerCase() !== p.item.trim().toLowerCase())) {
    if (roll.waitMs) await new Promise((r) => setTimeout(r, Math.min(8000, roll.waitMs ?? 0)))
    if (roll.item) attackLanded(t, sheetId, { ...roll, item: roll.item }, 'unknown')
    return
  }
  // Let the dice land on screen first.
  if (roll.waitMs) await new Promise((r) => setTimeout(r, Math.min(8000, roll.waitMs ?? 0)))
  if (Date.now() - p.at > 5 * 60_000) return
  const it = sheetItem(t, p.sheetId, p.item)
  const from = t.scene?.tokens.find((x) => x.id === p.from)
  if (!it || !from) return
  const tok = t.scene?.tokens.find((x) => x.id === p.target)
  const act = findIn(t.sheets.require(p.sheetId).actions, p.item)
  // 2e's Demoralize and its like go against a save, not against the armour.
  const skill = skillAgainst(t, act)
  const base = !tok ? undefined : skill ? saveDcOf(t, tok, skill) : acOf(t, tok)
  // Cover, and in 2e an off-guard or frightened target, count for them as for anybody.
  const line = tok && tok.id !== from.id ? sightLine(t, tokenSpot(from), tokenSpot(tok)) : null
  const mine = t.sheets.require(p.sheetId)
  const feet = line?.feet ?? 5
  const w = playerBearing(mine, p.item)
  // A dagger at someone out of reach is thrown.
  const { ranged: far, near } = w ? goesFar(t, from, w, feet) : { ranged: false, near: 5 }
  const shot: Shot = { kind: act ? shotKind(mine, act) : 'spell', ranged: far, name: act?.name, notes: act?.notes }
  const past = pastCover(t, mine, shot, line)
  const against = tok && base !== undefined ? skill ? { ac: base, notes: [] as string[] } : acAgainst(t, from, tok, far, line, base, past, near) : undefined
  const ac = against?.ac
  let hit: boolean | undefined
  // A natural 20 is a critical hit: weapon hits play their bigger, bloodier version. In 2e a critical hit
  // is beating the AC by 10 or more, and a natural 20 or 1 shifts the result one step.
  const pf = typeof t.family === 'function' && t.family() === 'pf2e'
  let crit = roll.nat === 20
  if (pf) {
    if (ac !== undefined) {
      const d = degreeOfSuccess(roll.total, ac, roll.nat ?? undefined)
      hit = d === 'success' || d === 'critical success'
      crit = d === 'critical success'
    } else crit = false
  } else if (roll.nat === 20) hit = true
  else if (roll.nat === 1) hit = false
  else if (ac !== undefined) hit = roll.total >= ac
  // Some fighters score a critical hit on a 19, and any hit is one on a helpless creature right beside them.
  if (!pf && hit && tok) crit = (roll.nat ?? 0) >= critFrom(t, mine, shot, tok) || critUpClose(t, tok, feet)
  // In 2e each attack makes the next one harder.
  if (!skill || isWrestling(act)) await countAttack(t, from)
  if (tok && !skill && !far) await strikeTaken(t, from, tok)
  if (tok && act && !skill) rememberStrike(t, from, tok, act.name, !!hit)
  if (tok && !skill && hit) {
    const told = [far ? '' : strikeLanded(t, from, tok), guardianNote(t, from, tok)].filter(Boolean).join(' ')
    if (told) await t.events.append('effect', told)
  }
  rememberHit(t, p.sheetId, hit && tok && !skill ? { item: it.id, target: tok.id, crit } : null)
  attackLanded(t, p.sheetId, { ...roll, item: p.item }, hit === undefined ? 'unknown' : hit ? (crit ? 'crit' : 'hit') : 'miss', tok ? { ref: tok.id, name: tok.name } : { ref: p.target, name: p.target })
  if (hit === undefined) {
    // The app can't tell: the GM decides and shows it.
    const show = it.entry
      ? `cast_spell {spell: "${it.entry.name}", caster: "${from.id}", target: "${p.target}", hit: true|false, crit: true|false, spend: false${p.element ? `, element: "${p.element}"` : ''}${p.actions ? `, actions: ${p.actions}` : ''}}`
      : `play_effect {preset: "${typeof it.effect === 'string' ? it.effect : ''}", from: "${from.id}", to: "${p.target}", miss: true|false${crit ? ', crit: true' : ''}}`
    await t.events.append('effect', `${t.playerName}'s ${it.name} at ${tok?.name ?? p.target}: rolled ${roll.total}, and the app doesn't know its ${skill ? `${skill} DC` : 'AC'}. Say if it hits, then show it with ${show}.`)
    return
  }
  const entry = it.entry
  const run = async (): Promise<string> => {
    if (entry)
      return t.stage.section(
        () => castSpell(t, { spell: entry.name, caster: from.id, target: p.target, hit, spend: false, ...(crit && hit ? { crit: true } : {}), ...(p.element ? { element: p.element } : {}), ...(p.actions ? { actions: p.actions } : {}), ...(!it.isSpell ? { weapon: it.name } : {}) }),
        0,
        { anyTab: true }
      )
    const play: EffectPlay = typeof it.effect === 'string' ? { preset: it.effect } : { ...(it.effect as EffectPlay) }
    return t.stage.single(() => effectStep(t, { ...play, from: from.id, to: p.target, ignore_cover: true, ...(hit ? (crit ? { crit: true } : {}) : { miss: true }) }, { fromToken: from }), { anyTab: true })
  }
  await t.events.append('effect', `${t.playerName}'s ${it.name} ${skill ? (hit ? (crit ? 'is a critical success on' : 'succeeds on') : 'fails on') : hit ? (crit ? 'critically hits' : 'hits') : 'misses'}${tok ? ` ${tok.name}` : ''} (${roll.total}${ac !== undefined ? ` vs ${skill ? `${skill} DC` : 'AC'} ${ac}${against!.notes.length ? `: ${against!.notes.join(', ')}` : ''}` : ''}${roll.nat === 20 ? ', a natural 20' : roll.nat === 1 ? ', a natural 1' : ''}).`)
  await run()
  if (!hit && tok && act && !far && !skill) await playerGraze(t, mine, act, tok)
  if (hit && tok && act && challenges(t, from)) await t.stage.section(() => challengeOnHit(t, from, tok), 0, { anyTab: true })
  // 5e: the class features they can add now (Sneak Attack, a maneuver, Stunning Strike, their weapon's mastery).
  if (!pf && !it.isSpell) offerRiders(t, p.sheetId, p.item, p.target, hit ? 'hit' : 'miss')
}

/** Tell the window how an attack roll went, with the damage it would roll (never the AC). */
function attackLanded(t: Table, sheetId: string, roll: { item: string; total: number; nat: number | null }, outcome: AttackOutcome['outcome'], target?: AttackOutcome['target']): void {
  const sheet = t.sheets.find(sheetId)
  const sys = t.sheets.system
  if (!sheet || !sys || !playerRuns(sheet)) return
  const act = findIn(sheet.actions, roll.item)
  const it = act ?? findIn(sheet.spells, roll.item)
  if (!it) return
  let damage: string | undefined
  try {
    if (it.damage) damage = diceFrom(it.damage, makeCalc(sheet, sys))
  } catch {
    // Damage the sheet can't work out is rolled by hand.
  }
  const o: AttackOutcome = { sheetId: sheet.id, kind: act ? 'attack' : 'spell', item: it.id, name: it.name, total: roll.total, nat: roll.nat, outcome, ...(target ? { target } : {}), ...(damage ? { damage } : {}) }
  t.emit('attack', o)
}

/** Offer the player the features that ride on this hit (or miss); they pick them on the map, one by one. */
function offerRiders(t: Table, sheetId: string, item: string, target: string, outcome: 'hit' | 'miss'): void {
  const sheet = t.sheets.find(sheetId)
  if (!sheet || !playerRuns(sheet)) return
  const key = item.trim().toLowerCase()
  const act = sheet.actions.find((a) => a.id === key || a.name.toLowerCase() === key)
  // An Eidolon's Challenge comes with every hit: the app has put it on already.
  const options = ridersFor(sheet.features, act, outcome).map((e) => e.name).filter((n) => !(sheet.eidolon && n === CHALLENGE))
  if (!options.length) return
  const offer: RiderOffer = { sheetId: sheet.id, target, outcome, options }
  t.emit('riders', offer)
}

/** The class features a sheet can play, for its ▶ buttons (the player's own sheet only). */
export function riderEntriesFor(t: Table, sheetId: string, item: string, outcome: 'hit' | 'miss'): SpellEntry[] {
  const sheet = t.sheets.require(sheetId)
  const key = item.trim().toLowerCase()
  return ridersFor(sheet.features, sheet.actions.find((a) => a.id === key || a.name.toLowerCase() === key), outcome)
}

/** Where the player aimed this attack on the map, while its roll is still to come. */
export function pendingAim(sheetId: string, item: string): PendingAim | undefined {
  const p = pending.get(sheetId.toLowerCase())
  return p && p.item.trim().toLowerCase() === item.toLowerCase() && Date.now() - p.at <= 5 * 60_000 ? p : undefined
}

/** The player put the aim away without rolling. */
export function dropPendingAim(sheetId: string): void {
  pending.delete(sheetId.toLowerCase())
}

type LookChoice = { recipe?: unknown; art?: string | null }

/** The picture id the player chose: a new simple picture saved as `saveId`, one they can see on the map, or none (plain disc). */
async function chosenArt(t: Table, saveId: string, name: string, choice: LookChoice): Promise<string | undefined> {
  if (choice.recipe !== undefined) {
    const r = SvgArtSchema.safeParse(choice.recipe)
    if (!r.success) throw new TableError(r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '))
    const id = `look-${saveId.toLowerCase().replace(/[^a-z0-9_-]/g, '-')}`.slice(0, 64)
    const saved = await t.art.save(id, r.data, { name: `${name} (chosen by ${t.playerName})` })
    return saved.id
  }
  if (choice.art) {
    const visible = new Set(Object.keys(t.view().art))
    if (!visible.has(choice.art) && !choice.art.startsWith('look-')) throw new TableError('Pick a picture from a token you can see.')
    if (!t.art.get(choice.art)) throw new TableError('That picture is gone.')
    return t.art.get(choice.art)!.id
  }
  return undefined
}

/**
 * the player chooses how their character or a companion looks on the map. The look is kept on the sheet,
 * so every token linked to it shows it on every map; the tokens on this map are updated too.
 */
export async function playerSheetLook(t: Table, sheetId: string, choice: LookChoice): Promise<void> {
  const s = t.sheets.find(sheetId)
  if (!s || !isShown(s) || (s.kind !== 'pc' && s.kind !== 'companion')) {
    throw new TableError('You can only change the look of your own character and your companions.')
  }
  const artId = await chosenArt(t, s.id, s.name, choice)
  await t.sheets.update(s.id, (x) => {
    const n = { ...x }
    if (artId) n.tokenLook = artId
    else delete n.tokenLook
    return n
  })
  for (const tok of t.scene?.tokens ?? []) {
    if (tok.sheet?.toLowerCase() === s.id.toLowerCase() && tok.art !== artId) await t.scenes.updateToken(tok.id, (x) => ({ ...x, art: artId }))
  }
  const who = s.kind === 'pc' ? `${s.name}'s` : `${s.name}'s (companion)`
  await t.events.append(
    'token',
    `${t.playerName} changed ${who} token look${artId ? ` (now picture "${artId}")` : ' back to the plain disc'}. ` +
      'Every token linked to that sheet shows it on every map; keep using it.'
  )
  await t.logLine('player', 'token', `${s.name} has a new look.`)
}

/** The player dresses one of their own tokens: a new simple picture, or one already on the map they can see. */
export async function playerTokenArt(t: Table, tokenId: string, choice: LookChoice): Promise<void> {
  const tok = t.scene?.tokens.find((x) => x.id === tokenId)
  if (!tok || tok.owner !== 'player' || tok.hidden) throw new TableError('You can only change the look of your own tokens.')
  // Their character's token: the look goes on the sheet, so it follows them onto every map.
  const sheet = t.linkedSheet(tok)
  if (sheet && sheet.kind === 'pc' && isShown(sheet)) return playerSheetLook(t, sheet.id, choice)
  const artId = await chosenArt(t, tok.id, tok.name, choice)
  // Their choice stays: no automatic sprite over it (the plain disc too, if that's what they picked).
  await t.scenes.updateToken(tok.id, (x) => ({ ...x, art: artId, keepPicture: true }))
  const text = `${t.playerName} changed ${tok.name}'s token picture${artId ? ` (now "${artId}")` : ' back to the plain disc'}.`
  await t.events.append('token', text)
  await t.logLine('player', 'token', `${tok.name} has a new look.`)
}

/** Most a token can rise or sink by the player's own hand, in feet (the schema allows 1000). */
const PLAYER_ELEVATION_LIMIT = 500

/**
 * the player raises or lowers one of their own tokens (flying up, landing, climbing down into a pit):
 * `change` in feet (+5 up, -5 down), or "land" to set it back on the ground it stands on.
 */
export async function playerElevation(t: Table, tokenId: string, change: number | 'land'): Promise<void> {
  if (t.stage.busy) throw new TableError("The GM's turn is playing. Your tokens unlock when it's done (or press Skip).")
  const tok = t.scene?.tokens.find((x) => x.id === tokenId)
  if (!tok || tok.owner !== 'player' || tok.hidden) throw new TableError('You can only raise or lower your own tokens.')
  if (change !== 'land' && (!Number.isFinite(change) || change === 0 || Math.abs(change) > 100)) throw new TableError('Raise or lower by up to 100 ft at a time.')
  const was = tok.elevation ?? 0
  const now = change === 'land' ? 0 : Math.max(-PLAYER_ELEVATION_LIMIT, Math.min(PLAYER_ELEVATION_LIMIT, Math.round(was + change)))
  if (t.scene?.floors?.length) {
    // Several floors: rising or sinking through a gap takes it to the next one.
    const land = change === 'land' ? landing(t.scene, floorOf(tok), tok) : null
    const to = land ? { floor: land.level, elevation: 0 } : flightFloor(t.scene, tok, now)
    if (to.floor !== floorOf(tok)) {
      await t.stage.single(() => changeFloorStep(t, { tokens: [tok.id], floor: to.floor, cell: tok.cell, how: 'fly', elevation: to.elevation }))
      await t.events.append('token', `${t.playerName} flew ${tok.name} to ${floorName(t.scene, to.floor)} (floor ${to.floor})${to.elevation ? `, ${Math.round(to.elevation)} ft above it` : ''}.`)
      return
    }
  }
  if (now === was) return
  const after = await t.scenes.updateToken(tok.id, (x) => ({ ...x, elevation: now || undefined }))
  const scene = t.scene ? onFloor(t.scene, floorOf(tok)) : { map: [] }
  const where = elevationLabel(elevationView(scene, after).elevation ?? 0)
  const did = now === 0 ? 'back to the ground' : now > was ? `up to ${now} ft` : now > 0 ? `down to ${now} ft` : `down to ${-now} ft below the ground`
  await t.events.append('token', `${t.playerName} moved ${tok.name} ${did} (now ${where}).`)
  await t.logLine('player', 'move', `${tok.name} is now ${where}.`)
}

/** The AI player moving a token for one of its characters: who the lines name, and which tokens it may move. */
export interface MoveAs {
  name: string
  allow: (tok: Token) => boolean
}

/** What they say about foes their walk would let strike: "go" risks it, "safe": they Disengaged. */
export type PastFoes = 'go' | 'safe'

/** The player moves one of their own tokens (or the AI player one of its characters'). The rule is enforced here, not in the window.
 * In a fight, a walk that lets foes strike is asked about first (5e), then stops where they do, for the GM to play it.
 */
export async function playerMove(t: Table, tokenId: string, steps: string[], as?: MoveAs, past?: PastFoes): Promise<MoveAnswer> {
  if (t.stage.busy) throw new TableError(as ? "The GM's turn is still playing on the table. Wait for it to finish, then move." : "The GM's turn is playing. Your tokens unlock when it's done (or press Skip).")
  const mover = as?.name ?? t.playerName
  const before = t.scene
  const auraBefore = t.scene ? insideNow(t.scene) : new Map<string, Set<string>>()
  // Same rule as the GM's moves (the player's choice, 2026-12-11): round walls, through open doors, onto free squares.
  const route = { sideOf: (id: string) => sideOfFacts(t.spriteFacts(id)) }
  const check = (x: Token): void => {
    // Their own tokens, and a vehicle one of them rides on (they drive the cart or poles the punt).
    const drives = isVehicle(x) && ridersOf(t.scene?.tokens ?? [], x.id).some((r) => r.owner === 'player' && !r.hidden)
    if (as) {
      if (x.hidden || !as.allow(x)) throw new TableError(`${x.name} isn't yours to move.`)
      return
    }
    if ((x.owner !== 'player' && !drives) || x.hidden) throw new TableError(`${x.name} isn't yours to move.`)
  }
  const tok = t.scene?.tokens.find((x) => x.id === tokenId)
  const way = tok && t.combat.current?.active ? t.scenes.wayOf(tok, steps, { ...route, rule: t.rule }) : null
  let foes: Chance[] = []
  let at = 0
  if (tok && way) {
    check(tok)
    if (halts(t, tok)) throw new TableError(`The blow stopped ${tok.name}: Speed 0 for the rest of this turn. If something else moves ${tok.name}, drag again.`)
    if (past === 'safe') {
      letAllPass(t, tok)
      await t.events.append('move', `${mover} says ${tok.name} Disengaged: no opportunity attacks against it this turn.`)
    }
    foes = chancesAgainstHim(t, tok, way, (cell) => !!t.scenes.wayOf(tok, [cell], { ...route, rule: t.rule }))
    // Only what anybody may do in 5e is asked about: for the rest the question would give away who can.
    const plain = foes.filter((c) => c.kind === 'leave')
    if (plain.length && !past && t.family() !== 'pf2e') return { provokes: plain.map((c) => c.by.name) }
    at = Math.min(...foes.map((c) => c.stop ?? 0))
  }
  const stopped = async (): Promise<MoveAnswer> => {
    const names = foes.filter((c) => (c.stop ?? 0) <= at).map((c) => c.by.name).join(' and ')
    await t.events.append('move', stoppedText(t, t.scenes.findToken(tokenId), way!, at, foes))
    await t.logLine('player', 'move', `${tok!.name} stops at ${way![at]}: ${names} may strike.`)
    return { stopped: { name: tok!.name, by: names, to: way![way!.length - 1] } }
  }
  // Struck before the first step.
  if (foes.length && at === 0) return stopped()
  const r = await t.scenes.moveToken(tokenId, foes.length ? turnsOf(way!.slice(0, at + 1)).slice(1) : steps, { rule: t.rule, check, route })
  const via = r.turns.slice(1, -1)
  const riders = r.riders.filter((x) => !x.token.hidden).map((x) => x.token.name)
  const carrying = riders.length ? ` with ${riders.join(', ')} aboard` : ''
  const text =
    via.length > 0
      ? `${mover} moved ${r.token.name}${carrying} ${r.feet} ft along a path from ${r.from} to ${r.to} (via ${via.join(', ')}).`
      : `${mover} moved ${r.token.name}${carrying} from ${r.from} to ${r.to} (${r.feet} ft).`
  await t.explore([r, ...r.riders].filter((x, i) => i === 0 || t.isViewer(x.token)).map((x) => ({ tokenId: x.token.id, path: x.path })))
  const auraLines = t.scene ? insideChanges(t.scene, auraBefore, insideNow(t.scene)) : []
  await t.events.append('move', auraLines.length ? `${text} ${auraLines.join(' ')}` : text)
  countMove(t, before, r)
  await t.logLine('player', 'move', `${r.token.name} moves ${r.turns.join(' → ')} (${r.feet} ft${riders.length ? `, carrying ${riders.join(', ')}` : ''}).`)
  return foes.length ? stopped() : {}
}
