import { spellTaken } from './opportunity'
import { beastSquares } from '../shared/wildShape'
import { z } from 'zod'
import { formatCell, parseCell, type Cell } from '../shared/grid'
import { assertFits, footprint, sizeSquares, type TokenSize } from '../shared/geometry'
import { sceneView, TokenSchema, type Token } from '../shared/scene'
import { ELEMENT_COLORS, ELEMENT_PARTICLES, findSpellEntry, spellNames, TELEPORT_STYLES, type CreationKind, type SpellEntry, type SpellPart, type TeleportStyle } from '../shared/spellBook'
import { LOOK_COLORS, parseLook } from '../shared/looks'
import { ABILITY_NAMES, STATUS_PRESETS, type Ability, type Status } from '../shared/statuses'
import { findIn, makeCalc, isShown, type Sheet } from '../shared/sheet'
import { findNamedRoll, isRanged, rollSpec, withMode } from '../shared/sheetRolls'
import { sightBlockers, type Seg } from '../shared/sight'
import { floorCell, floorField, floorHeight, floorName, floorOf, onFloor } from '../shared/floors'
import { isSquare, squareRef, type SquareRef } from './floorRefs'
import { fallIfOver } from './tableFloors'
import { cuts } from '../shared/cover'
import { hasTrait } from '../shared/weaponTraits'
import type { CreationAction, Join } from '../shared/stage'
import { isBodily } from '../shared/reactions'
import { naturalsCount } from './houseRules'
import { passes } from '../shared/houseRules'
import { withFlanking } from './flanking'
import { withChallenge } from './challenged'
import { luckyRoll, plus, stageRoll } from './stageDice'
import { critExtras, critFrom, floors, ignoresResistance, rerollsOnes, ridesAlong, saveSkill } from './attackSkills'
import { pastCover, type Shot } from './coverSkills'
import { acAgainst, attackPenalty, circumstances, countAttack, flatCheck, guards, stopText, type Circumstances } from './tableAttack'
import { faceMe, turnedNote } from './faceMe'
import { HeldError, ask, boons, conditionsOf, critParts, firstTime, getsPast, has, playersOwn, flavour, keepAnswer, land, lasting, playersPc, party, pick as at, rollDamage, rollSave, saveBonusQuestion, saveName, saveQuestions, saveShare, targetQuestions } from './tableDamage'
import { immuneTo, parseDamage, weaponTags, type DicePart } from '../shared/defences'
import { defencesOf } from './defences'
import { drawForAttack } from './tableHands'
import { checkTarget, sightLine, spotOf, tokenSpot, type Spot } from './tableCover'
import type { Table } from './table'
import type { StepOutcome } from './stage'
import { TableError } from './jsonStore'
import { effectStep, type EffectPlay } from './effectsRun'
import { ARCANE_OUTWARD_FORMS, EffectParamsSchema, INFUSION_SHAPES, PRESETS, weaponEffectFor } from '../shared/effects'
import { conditionValue, degreeOfSuccess, type Degree } from '../shared/gameSystems'
import { KINETIC_LOOK } from '../shared/pf2eMoves'
import { formKind } from './effectsRun'
import { addAuraStep, endAuraStep, insideChanges, insideNow, sceneAuras, type AuraAdd } from './tableAuras'
import { AURA_PRESETS } from '../shared/auras'
import { ownFeature } from '../shared/dndFeatures'
import { challengerFor, addStatus, endStatusFull, statusList, updateStatusLook, type StatusAdd } from './tableStatuses'
import { runStep } from './steps'
import { tokenCentre, tokenSquares } from './fog'
import type { CastSpellInput, SpellActionInput, TeleportInput } from './spellShapes'

// Spells on the battlemap: cast_spell (the animation, then teleports, pulls, lasting looks, auras
// and creations), teleport, and spell_action for what a spell's creation does. Attack spells roll
// the attack first, so the animation shows a hit or a miss.


// ---------------------------------------------------------------- helpers

/** A square, on the floor of whoever acts unless it says another ("C4@1"). */
const cellOf = (ref: string, t: Table, by: Token): SquareRef => squareRef(t.scene!, ref, floorOf(by))

/** Squares between two cells, 5e style (diagonals count 5 ft; `up` is feet between their floors). */
function feetBetween(a: Cell, b: Cell, feet: number, up = 0): number {
  return Math.max(Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row)) * feet, Math.abs(up))
}

/** What stops a creature on its own floor. */
const wallsRound = (t: Table, tok: Token): Seg[] => sightBlockers(onFloor(t.scene!, floorOf(tok)), 'walk')

/** Squares a token would cover at `cell`. */
const coverAt = (tok: Token, cell: Cell): Cell[] => footprint(cell, tok.size as TokenSize)

/** Other creatures standing on any of these squares (spell creations don't take up space). */
function occupants(t: Table, squares: Cell[], floor: number, except: string[]): Token[] {
  const want = new Set(squares.map((c) => `${c.col},${c.row}`))
  return t.scene!.tokens.filter((o) => floorOf(o) === floor && !except.includes(o.id) && !o.spell && tokenSquares(o).some((c) => want.has(`${c.col},${c.row}`)))
}

/** The free square next to `near` closest to `toward` (for a creature that comes along, or is pulled). */
function freeSquareNear(t: Table, tok: Token, near: Cell, floor: number, except: string[], toward?: Cell): Cell | null {
  const grid = t.scene!.grid
  const cands: Cell[] = []
  for (let r = 1; r <= 3; r++) {
    for (let dr = -r; dr <= r; dr++)
      for (let dc = -r; dc <= r; dc++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== r) continue
        const c = { col: near.col + dc, row: near.row + dr }
        const n = sizeSquares(tok.size as TokenSize)
        if (c.col < 0 || c.row < 0 || c.col + n > grid.cols || c.row + n > grid.rows) continue
        if (occupants(t, coverAt(tok, c), floor, except).length) continue
        cands.push(c)
      }
    if (cands.length) break
  }
  if (!cands.length) return null
  const goal = toward ?? near
  cands.sort((a, b) => Math.hypot(a.col - goal.col, a.row - goal.row) - Math.hypot(b.col - goal.col, b.row - goal.row))
  return cands[0]
}

/** A token's Armor Class: what the GM gave, else its token's, else its sheet's. */
export function acOf(t: Table, tok: Token, given?: number): number | undefined {
  if (given !== undefined) return given
  if (tok.ac !== undefined) return tok.ac
  const sh = tok.sheet ? t.sheets.find(tok.sheet) : undefined
  const sys = t.sheets.system
  if (sh && sys) {
    try {
      const n = makeCalc(sh, sys).num('ac')
      if (Number.isFinite(n) && n > 0) return n
    } catch {
      // no AC on this sheet
    }
  }
  return undefined
}

function sheetOfToken(t: Table, tok: Token | undefined): Sheet | undefined {
  return tok?.sheet ? t.sheets.find(tok.sheet) : undefined
}

// ---------------------------------------------------------------- teleport


const STYLE_WORDS: Record<TeleportStyle, (n: string) => string> = {
  ghost: (n) => `${n} turns ghostly and is gone in a blink`,
  door: (n) => `${n} steps through a door of violet light`,
  smoke: (n) => `${n} vanishes in a puff of smoke`,
  mist: (n) => `${n} steps into silver mist`,
  flash: (n) => `${n} vanishes in a crack of light`,
  jet: (n) => `${n} shoots forward on two jets of flame`,
  shadow: (n) => `${n} sinks into the shadows and rises from another`,
  leap: (n) => `${n} leaps through the air`,
  roots: (n) => `${n} sinks into the roots of the World Tree and rises from them elsewhere`
}

/** A teleport, or Burning Jet's rush (style jet), which only the app starts. */
type MoveInput = Omit<TeleportInput, 'style'> & { style?: TeleportStyle }

/** Check a teleport without changing anything. Returns where everyone lands. */
export function planTeleport(t: Table, a: MoveInput): { tok: Token; dest: Cell; floor: number; other?: Token; otherDest?: Cell } {
  const scene = t.scene
  if (!scene) throw new TableError('No scene is loaded.')
  const tok = t.scenes.findToken(a.token)
  const { at: dest, floor } = cellOf(a.to, t, tok)
  try {
    assertFits(dest, tok.size as TokenSize, scene.grid, tok.name)
  } catch (err) {
    throw new TableError((err as Error).message)
  }
  const from = parseCell(tok.cell)
  if (a.feet) {
    const d = feetBetween(from, dest, scene.grid.feet || 5, floorHeight(scene, floor) - floorHeight(scene, floorOf(tok)))
    if (d > a.feet) throw new TableError(`${formatCell(dest)} is ${d} ft from ${tok.name}; the spell reaches ${a.feet} ft.`)
  }
  let other: Token | undefined
  let otherDest: Cell | undefined
  if (a.with) {
    other = t.scenes.findToken(a.with)
    if (other.id === tok.id) throw new TableError(`${tok.name} can't bring itself along.`)
    const near = floorOf(tok) === floorOf(other) && tokenSquares(tok).some((c) => tokenSquares(other!).some((o) => Math.max(Math.abs(c.col - o.col), Math.abs(c.row - o.row)) <= 1))
    if (!near) throw new TableError(`${other.name} is not within 5 ft of ${tok.name}, so it can't come along.`)
  }
  const blockers = occupants(t, coverAt(tok, dest), floor, [tok.id, ...(other ? [other.id] : [])])
  if (blockers.length) {
    throw new TableError(
      `${formatCell(dest)} is taken by ${blockers.map((b) => b.name).join(', ')}. (Dimension Door into an occupied space: each takes 4d6 force and the spell fails; apply that yourself if it happened.)`
    )
  }
  if (other) {
    if (a.with_to) {
      otherDest = squareRef(scene, a.with_to, floor).at
      try {
        assertFits(otherDest, other.size as TokenSize, scene.grid, other.name)
      } catch (err) {
        throw new TableError((err as Error).message)
      }
      const taken = occupants(t, coverAt(other, otherDest), floor, [tok.id, other.id])
      const mine = new Set(coverAt(tok, dest).map((c) => `${c.col},${c.row}`))
      if (taken.length || coverAt(other, otherDest).some((c) => mine.has(`${c.col},${c.row}`))) throw new TableError(`${formatCell(otherDest)} is taken.`)
    } else {
      const spot = freeSquareNear(t, other, dest, floor, [other.id, tok.id], parseCell(other.cell))
      if (!spot) throw new TableError(`There is no free square next to ${formatCell(dest)} for ${other.name}.`)
      // Not on top of the caster's own new squares.
      const mine = new Set(coverAt(tok, dest).map((c) => `${c.col},${c.row}`))
      if (coverAt(other, spot).some((c) => mine.has(`${c.col},${c.row}`))) {
        const alt = freeSquareNear(t, { ...other }, { col: dest.col + sizeSquares(tok.size as TokenSize), row: dest.row }, floor, [other.id, tok.id])
        if (!alt) throw new TableError(`There is no free square next to ${formatCell(dest)} for ${other.name}.`)
        otherDest = alt
      } else otherDest = spot
    }
  }
  return { tok, dest, floor, other, otherDest }
}

/** A teleport as a stage step: the creature vanishes and appears, it never slides across the map. */
export async function teleportStep(t: Table, a: MoveInput): Promise<StepOutcome<string>> {
  const { tok, dest, floor, other, otherDest } = planTeleport(t, a)
  const style = a.style ?? 'mist'
  const before = t.scene ? insideNow(t.scene) : new Map()
  const shared0 = t.sightNow()
  const seenAt = (x: Token, cell: string, now: ReturnType<Table['sightNow']>): boolean =>
    !x.hidden && (!t.fogOn || t.isViewer(x) || x.owner === 'player' || t.canSeeAt(x, cell, now))
  const from = tok.cell
  const showFrom = seenAt(tok, from, shared0)
  const otherFrom = other?.cell
  const showOtherFrom = other ? seenAt(other, other.cell, shared0) : false
  const to = formatCell(dest)
  const moved = await t.scenes.updateToken(tok.id, (x) => ({ ...x, cell: to, ...floorField(floor) }))
  let movedOther: Token | undefined
  if (other && otherDest) movedOther = await t.scenes.updateToken(other.id, (x) => ({ ...x, cell: formatCell(otherDest), ...floorField(floor) }))
  // A creature the spell made, held by the teleporter? No: only the creatures named come along.
  const walks = [moved, ...(movedOther ? [movedOther] : [])].filter((x) => t.isViewer(x)).map((x) => ({ tokenId: x.id, path: [x.cell] }))
  if (walks.length) await t.explore(walks)
  const now = t.sightNow()
  const showTo = seenAt(moved, to, now)
  const showOtherTo = movedOther ? seenAt(movedOther, movedOther.cell, now) : false
  const auraLines = t.scene ? insideChanges(t.scene, before, insideNow(t.scene)) : []
  const gm = style === 'jet' ? `${tok.name} rushed in a straight line from ${from} to ${to} on Burning Jet (${feetBetween(parseCell(from), parseCell(to), t.scene!.grid.feet || 5)} ft).${auraLines.length ? ` ${auraLines.join(' ')}` : ''}` : `${tok.name} teleported from ${floorCell(from, tok.floor)} to ${floorCell(to, floor)} (${style})${movedOther ? `, bringing ${movedOther.name} to ${movedOther.cell}` : ''}.${auraLines.length ? ` ${auraLines.join(' ')}` : ''}`
  if (!showFrom && !showTo && !showOtherFrom && !showOtherTo) return { result: `${gm} (out of the player's sight)`, secret: true }
  const view = (x: Token): ReturnType<typeof sceneView>['tokens'][number] =>
    sceneView({ ...t.scene!, tokens: [x] }, t.notes.revealed(), (id) => t.linkedState(id)).tokens[0]
  const name = showFrom || showTo ? tok.name : 'Something'
  const words = STYLE_WORDS[style](name)
  const text =
    a.label ??
    (showFrom && showTo && style === 'jet'
      ? `${words} to ${to}, a thin trail of fire burning out behind.`
      : showFrom && showTo
      ? `${words} and appears at ${to}${movedOther && showOtherTo ? `, with ${movedOther.name} beside` : ''}.`
      : showFrom
        ? `${words} and is gone from sight.`
        : `${tok.name} appears at ${to} out of nowhere${movedOther && showOtherTo ? `, with ${movedOther.name} beside` : ''}.`)
  return {
    result: gm,
    log: { kind: 'move', text },
    cue: {
      kind: 'teleport',
      tokenId: tok.id,
      from,
      to,
      ...(t.scene!.floors?.length ? { floor: floorOf(tok), toFloor: floor } : {}),
      style,
      showFrom,
      showTo,
      ...(showTo && !showFrom ? { token: view(moved) } : {}),
      ...(movedOther && (showOtherFrom || showOtherTo)
        ? { carry: [{ tokenId: movedOther.id, from: showOtherFrom ? otherFrom! : movedOther.cell, to: showOtherTo ? movedOther.cell : otherFrom!, ...(showOtherTo && !showOtherFrom ? { token: view(movedOther) } : {}) }] }
        : {})
    }
  }
}

// ---------------------------------------------------------------- cast_spell


/** The spell's entry, or a helpful error. */
export function spellEntryFor(name: string, family?: 'pf2e' | 'dnd5e'): SpellEntry {
  const e = findSpellEntry(name, family)
  if (!e) {
    const what = family === 'pf2e' ? 'Impulses and actions' : 'Spells'
    const all = spellNames(family)
    // Names sharing a word with what was asked (a misspelling, a book's own name for it), else the whole list.
    const words = name.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3)
    const near = all.filter((n) => words.some((w) => n.toLowerCase().includes(w)))
    const list = near.length ? `Close names: ${near.slice(0, 12).join(', ')}` : `${what} it knows: ${all.join(', ')}`
    throw new TableError(`The app has no animation for "${name}" yet. ${list}. For others, use play_effect.`)
  }
  return e
}

/** The campaign's game system family (tests' tables may not have one). */
const familyOfTable = (t: Table): 'pf2e' | 'dnd5e' => (typeof t.family === 'function' ? t.family() : 'dnd5e')

/** The entry this caster plays (a barbarian's Rage may have a look of its own path). */
const castEntry = (t: Table, a: CastSpellInput): SpellEntry => {
  const by = t.scenes.findToken(a.caster)
  return ownFeature(spellEntryFor(a.spell, familyOfTable(t)), sheetOfToken(t, by)?.classes)
}

/** Check a cast before anything plays (play_sequence checks every step first). */
/** `moved`: earlier steps of the same turn may still change who stands where, so places are checked when it is cast. */
export function checkCast(t: Table, a: CastSpellInput, moved = false): void {
  if (!t.scene) throw new TableError('No scene is loaded.')
  const e = castEntry(t, a)
  // Every animation must be valid before the first one plays, or half a spell shows and the GM casts it again.
  for (const p of [...e.parts, ...(e.again ?? []), ...(e.preRoll ?? [])]) {
    const { preset: _p, from: _f, at: _a, each: _e, when: _w, sound: _s, hitSound: _h, travel: _t, label: _l, ...fx } = p
    const ok = EffectParamsSchema.safeParse(fx)
    if (!ok.success) throw new TableError(`${e.name}'s animation has a bad setting (${ok.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}). This is an app bug: tell the player.`)
  }
  const by = t.scenes.findToken(a.caster)
  for (const r of [a.target, ...(a.targets ?? [])]) if (r) refSpot(t, r, by)
  if (a.at) refSpot(t, a.at, by)
  if (e.teleport && !a.again && !a.at && !a.target) throw new TableError(`${e.name}: give at (the square ${a.caster} appears on).`)
  if (e.teleport && !a.again && !moved) planTeleport(t, { token: a.caster, to: (a.at ?? a.target)!, feet: e.teleport.feet, style: e.teleport.style, with: a.with })
  if (e.creation && !a.again && !a.at && !a.target) throw new TableError(`${e.name}: give at (the square it appears on).`)
  if (e.jet && !a.again && !a.at) throw new TableError(`${e.name}: give at (the square ${a.caster} rushes to, in a straight line).`)
  if (e.dash && !a.again && !a.at) throw new TableError(`${e.name}: give at (the square ${a.caster} charges to) and target (the foe).`)
  if (e.attack === 'skill' && a.hit === undefined && a.dc === undefined) {
    throw new TableError(`${e.name}: give dc (the target's ${e.skill === 'Intimidation' ? 'Will' : e.id === 'trip' ? 'Reflex' : 'Fortitude'} DC) so the app rolls ${e.skill}, or roll yourself and give hit (and crit).`)
  }
  if ((e.aim === 'creature' || e.parts.some((p) => !p.at || p.at === 'target')) && e.aim !== 'self' && !e.teleport && !e.creation && !e.aura && !a.target && !a.targets?.length && !a.at) {
    throw new TableError(`${e.name}: give target (or targets).`)
  }
  ask([...(a.damage !== undefined ? damageQuestions(t, e, a, by, moved) : []), ...rollQuestions(t, e, a, by)])
}

/** The save a spell asks for, in this game's words. */
function saveOf(t: Table, e: SpellEntry, by: Token): string | undefined {
  if (e.attack || e.darts) return undefined
  if (e.pfSave) return e.pfSave
  const word = e.save ?? sheetOfToken(t, by)?.spells.find((s) => findSpellEntry(s.name, familyOfTable(t))?.id === e.id)?.save
  return word ? saveName(t, word) : undefined
}

/** Whoever the spell is aimed at, in the order given. */
const aimedAt = (t: Table, a: CastSpellInput, by: Token): Token[] => [...(a.target ? [a.target] : []), ...(a.targets ?? [])].flatMap((r) => refSpot(t, r, by).token ?? [])

/** What a spell's own rolls need: the AC it is thrown against, and a save bonus for a creature without a sheet. */
function rollQuestions(t: Table, e: SpellEntry, a: CastSpellInput, by: Token): string[] {
  if (a.again) return []
  const targets = aimedAt(t, a, by)
  if (e.attack && e.attack !== 'skill') return (e.rays ? targets : targets.slice(0, 1)).filter((tok, i) => at(a.hit, i) === undefined && acOf(t, tok, a.ac) === undefined).map((tok) => `What is ${tok.name}'s AC? Set it with update_token ac.`)
  const save = a.damage === undefined && a.save_dc !== undefined && (e.save || e.pfSave) ? saveOf(t, e, by) : undefined
  return save ? targets.flatMap((tok, i) => (tok.id === by.id || at(a.saved, i) !== undefined || at(a.degree, i) !== undefined ? [] : saveBonusQuestion(t, tok, save, a.save_bonus))) : []
}

/** A spell, not a class feature: Magic Resistance helps against it. */
const isMagic = (e: SpellEntry): boolean => !e.feature

/** What the app must be told before it settles a spell's damage. */
function damageQuestions(t: Table, e: SpellEntry, a: CastSpellInput, by: Token, moved: boolean): string[] {
  const parts = parseDamage(a.damage!)
  if (!parts.length) throw new TableError(`${e.name}: there is no damage in "${a.damage}". Write it like "8d6 fire".`)
  const targets = aimedAt(t, a, by)
  // A wall in the way shows itself before the dice, not after them.
  if ((e.attack || e.darts) && !a.again && !moved) for (const tok of targets) if (tok.id !== by.id) checkTarget(t, by.id, tok.id)
  if (!targets.length) return ['Give targets: everyone caught in it (nobody? then leave damage out).']
  const save = saveOf(t, e, by)
  const one = new Set(targets.map((x) => x.id)).size === 1
  const q = targets.flatMap((tok, i) => {
    const out = targetQuestions(t, tok, parts, a, one, ['magical'], { by, name: a.weapon ?? e.name })
    if (!save || at(a.saved, i) !== undefined || at(a.degree, i) !== undefined) return out
    if (playersPc(t, tok)) return [...out, `${tok.name} is ${t.playerName}'s: ask them for a ${save} save first (ask_roll), then give ${e.pfSave ? 'degree' : 'saved'} with their result in its place and null for the others.`]
    return [...out, ...(a.save_dc === undefined ? ['Give save_dc.'] : [...saveBonusQuestion(t, tok, save, a.save_bonus), ...saveQuestions(t, tok, isMagic(e))])]
  })
  return [...new Set(q)]
}

/** A token or a square (written with its floor, so whatever plays there lands on the right one). */
function refSpot(t: Table, ref: string, by: Token): { token?: Token; cell: string } {
  const key = ref.trim()
  const tok = t.scene!.tokens.find((x) => x.id.toLowerCase() === key.toLowerCase() || x.name.toLowerCase() === key.toLowerCase())
  if (tok) return { token: tok, cell: placeOf(t, tok) }
  if (isSquare(key)) return { cell: cellOf(key, t, by).ref }
  const found = t.scenes.findToken(key)
  return { token: found, cell: placeOf(t, found) }
}

/** A token's square, written with its floor. */
const placeOf = (t: Table, tok: Token): string => squareRef(t.scene!, `${tok.cell}@${floorOf(tok)}`).ref

interface CastCtx {
  t: Table
  e: SpellEntry
  a: CastSpellInput
  caster: Token
  /** Where the attack comes from when that isn't the caster (a conjured hand). */
  from?: Token
  sheet?: Sheet
  lines: string[]
  /** Weapon Infusion: the kinetic form an infused blast takes (arrow, bullet, spear, blade, maul, lash). */
  infusedForm?: string
  /** Every creature a song or a blessing reaches (bardic parts light the others up). */
  others?: Token[]
}

/** Weapon Infusion: which form each weapon shape gives a melee or a ranged blast. */
const INFUSED_FORMS: Record<'melee' | 'ranged', Record<string, string>> = {
  melee: { blade: 'blade', maul: 'maul', whip: 'lash' },
  ranged: { bow: 'arrow', sling: 'bullet', javelin: 'spear' }
}

/** The sheet weapon a weapon move uses: the one it names, the one matching the move, else the first attack. */
function weaponAction(c: CastCtx): Sheet['actions'][number] | undefined {
  const { e, a, sheet } = c
  if (!sheet) return undefined
  const attacks = sheet.actions.filter((x) => x.attack !== undefined && x.attack !== '')
  if (a.weapon) return findIn(sheet.actions, a.weapon)
  if (e.weaponMatch) {
    const m = attacks.find((x) => e.weaponMatch!.every((w) => x.name.toLowerCase().includes(w)))
    if (m) return m
  }
  // A plain Strike: the first melee weapon that isn't a fist, else any attack.
  return attacks.find((x) => (x.kind ?? '').toLowerCase() !== 'ranged' && !/\bfist\b|unarmed/i.test(x.name)) ?? attacks[0]
}

/** Where a spell's danger comes from, for the cover it leaves: the square it bursts on, else its caster. Sacred Flame falls from above. */
const originOf = (c: CastCtx): Spot | undefined => (c.e.id === 'sacred-flame' ? undefined : c.a.at && c.e.aim !== 'creature' ? refSpotAt(c.t, c.a.at, c.caster) : tokenSpot(c.caster))
const refSpotAt = (t: Table, ref: string, by: Token): Spot => spotOf(t, ref, floorOf(by))

/** A creature in this state takes no actions: asked once a round, for the rare one that can. */
export function cantAct(t: Table, tok: Token): void {
  if (!t.combat.current?.active) return
  const cond = conditionsOf(t, tok)
  const why = (t.tokenState(tok).hp?.current ?? 1) <= 0 ? 'at 0 HP' : cond.find((x) => has([x], 'paralyzed', 'petrified', 'unconscious', ...(t.family() === 'pf2e' ? [] : ['stunned', 'incapacitated'])))?.toLowerCase()
  if (why && firstTime(t, `helpless:${tok.id}:${t.combat.current?.round ?? 0}`)) throw new HeldError(`${tok.name} is ${why} and can't act. Go on to the next turn, or send it again if something really lets it.`)
}

/** A spell delivered by touch, however the sheet words it. */
const isTouch = (range: string | undefined): boolean => /^\s*(touch|melee|5\s*(ft|feet))/i.test(range ?? '')

/** A target beyond the range on the sheet: asked about before the slot is gone. */
function tooFar(t: Table, e: SpellEntry, a: CastSpellInput, caster: Token, sheet: Sheet | undefined): void {
  // Only what is aimed at a foe; a result already given means it did reach.
  if (e.attack === 'weapon' || e.attack === 'skill' || !(e.attack || e.darts || e.save || e.pfSave) || a.degree !== undefined || a.saved !== undefined) return
  const range = sheet?.spells.find((s) => findSpellEntry(s.name, familyOfTable(t))?.id === e.id)?.range ?? ''
  const most = isTouch(range) ? (e.attack && !a.at ? 5 : 0) : Number(/^\s*(\d+)\s*(?:ft|feet)/i.exec(range)?.[1] ?? 0)
  if (!most) return
  const refs = e.aim === 'point' && a.at ? [a.at] : [a.target, ...(a.targets ?? [])].filter((x): x is string => !!x)
  for (const ref of a.at && e.aim !== 'point' ? [] : refs) {
    const to = refSpotAt(t, ref, caster)
    if (to.token?.id === caster.id || (e.aim === 'point' && !a.at)) continue
    const feet = sightLine(t, tokenSpot(caster), to).feet
    if (feet > most && firstTime(t, `far:${caster.id}:${caster.cell}:${ref}:${to.cell}:${e.id}`)) {
      throw new HeldError(`${to.label} is ${feet} ft away and ${e.name} reaches ${most} ft. Move ${caster.name} first, or send it again as it is if something carries it further.`)
    }
  }
}

/** A burst reaches nobody behind a wall or beyond its edge: the GM's list of targets is held against the map before the dice. */
function outOfBlast(t: Table, e: SpellEntry, a: CastSpellInput, caster: Token): void {
  if (!a.at || e.aim !== 'point' || a.damage === undefined || !(e.save || e.pfSave)) return
  const from = refSpotAt(t, a.at, caster)
  const radius = Math.max(0, ...e.parts.map((p) => Number(p.radius ?? (p.preset ? (PRESETS as Record<string, { radius?: number }>)[p.preset]?.radius : 0) ?? 0)))
  const bits = aimedAt(t, a, caster).flatMap((tok) => {
    const line = sightLine(t, from, tokenSpot(tok))
    return line.cover === 'total' ? [`${tok.name} is behind a wall from there`] : radius >= 10 && line.feet > radius ? [`${tok.name} is ${line.feet} ft from there`] : []
  })
  if (bits.length && firstTime(t, `blast:${e.id}:${from.cell}:${bits.join()}`)) throw new HeldError(`${e.name} at ${a.at} doesn't reach everyone named: ${bits.join('; ')}. Leave them out or pick another square, or send it again as it is if it really gets there.`)
}

/** Melee spell attacks, for a caster without a sheet that says so. */
const MELEE_SPELL = /^(shocking grasp|chill touch|inflict wounds|vampiric touch|thorn whip|flame blade|spiritual weapon|contagion|primal savagery|harm|gouging claw|tangle vine|steel wind strike|arcane hand|blade of disaster)/i

/** The attack roll (or skill check) for one target. Returns hit or miss, and whether it was a critical hit. */
async function attackFor(c: CastCtx, target: Token, i: number): Promise<{ hit: boolean; crit: boolean }> {
  const { t, e, a, caster, sheet } = c
  const given = at(a.hit, i)
  if (given !== undefined) return { hit: given, crit: given && !!at(a.crit, i) }
  const pf = familyOfTable(t) === 'pf2e'
  if (e.attack === 'skill') {
    // A 2e skill action: the skill check against the target's DC, by degree of success.
    const sys = t.sheets.system
    let formula: string
    if (sheet && sys) {
      try {
        formula = withMode(rollSpec(sheet, sys, findNamedRoll(sheet, sys, e.skill ?? 'Athletics')).formula, a.mode)
      } catch {
        if (a.attack_bonus === undefined) throw new TableError(`${sheet.name}'s sheet has no ${e.skill} roll. Give attack_bonus (the ${e.skill} modifier), or roll and give hit.`)
        formula = withMode(`1d20${a.attack_bonus >= 0 ? '+' : ''}${a.attack_bonus}`, a.mode)
      }
    } else {
      if (a.attack_bonus === undefined) throw new TableError(`${caster.name} has no sheet: give attack_bonus (the ${e.skill} modifier), or roll and give hit.`)
      formula = withMode(`1d20${a.attack_bonus >= 0 ? '+' : ''}${a.attack_bonus}`, a.mode)
    }
    const dc = a.dc!
    const strikes = (e.skill ?? 'Athletics') === 'Athletics'
    const map = strikes ? attackPenalty(t, caster, false) : { penalty: 0, note: '' }
    const reason = `${caster.name}: ${e.name} (${e.skill}) against ${target.name}${map.note ? ` (${map.note})` : ''}`
    const cond = conditionsOf(t, caster)
    const worse = Math.max(...['Frightened', 'Sickened', strikes ? 'Enfeebled' : 'Stupefied'].map((x) => conditionValue(cond, x)))
    const r = await stageRoll(t, `${formula}${plus(map.penalty)}${plus(-worse)}`, reason, caster.hidden)
    if (strikes) await countAttack(t, caster)
    const d = degreeOfSuccess(r.total, dc, r.nat ?? undefined)
    c.lines.push(`${reason}: ${r.breakdown} vs DC ${dc}${worse ? ` (conditions -${worse})` : ''}: a ${d}.`)
    return { hit: d === 'success' || d === 'critical success', crit: d === 'critical success' }
  }
  const base = acOf(t, target, a.ac)
  if (base === undefined) {
    throw new TableError(`The app doesn't know ${target.name}'s AC, so it can't tell a hit from a miss. Give ac (or set it on the token with update_token), or roll yourself and give hit.`)
  }
  let formula: string
  let label: string
  const bare = `1d20${plus(a.attack_bonus ?? 0)}`
  const sys = t.sheets.system
  if (sheet && sys) {
    let what
    if (e.attack === 'weapon') {
      const w = weaponAction(c)
      if (!w) throw new TableError(`${sheet.name} has no weapon attack to make ${e.name} with. Give weapon, or attack_bonus.`)
      what = findNamedRoll(sheet, sys, w.name)
      label = `${e.name} (${w.name})`
    } else {
      const fam = familyOfTable(t)
      const own = sheet.spells.find((s) => findSpellEntry(s.name, fam)?.id === e.id && s.attack)
      // A sheet whose spells carry no attack of their own (a 2e bard) still has its spell attack modifier.
      const named = sheet.spells.find((s) => findSpellEntry(s.name, fam)?.id === e.id)
      const any = own ?? sheet.spells.find((s) => s.attack) ?? (sys.spellAttack ? (named ?? sheet.spells[0]) : undefined)
      if (!any) {
        if (a.attack_bonus === undefined) throw new TableError(`${sheet.name}'s sheet has no spell attack. Give attack_bonus, or roll and give hit.`)
        what = null
      } else what = { kind: 'spellAttack' as const, id: any.id }
      label = e.name
    }
    formula = what ? rollSpec(sheet, sys, what).formula : bare
  } else {
    if (a.attack_bonus === undefined) throw new TableError(`${caster.name} has no sheet: give attack_bonus (or roll and give hit).`)
    formula = bare
    label = e.name
  }
  const w = e.attack === 'weapon' ? weaponAction(c) : undefined
  const own = sheet?.spells.find((s) => findSpellEntry(s.name, familyOfTable(t))?.id === e.id)
  const ranged = e.attack === 'weapon' ? isRanged(w) : !c.from && !isTouch(own?.range) && !MELEE_SPELL.test(e.name)
  // A conjured hand strikes from where it is, not from its caster.
  const from = c.from ?? caster
  const line = from.id === target.id ? null : sightLine(t, tokenSpot(from), tokenSpot(target))
  const past = pastCover(t, sheet, { kind: e.attack === 'weapon' ? 'weapon' : 'spell', ranged, name: w?.name, notes: w?.notes }, line)
  const { ac, notes } = acAgainst(t, from, target, ranged, line, base, past)
  const shot: Shot = { kind: e.attack === 'weapon' ? 'weapon' : 'spell', ranged, name: w?.name, notes: w?.notes }
  const map = attackPenalty(t, caster, !!w && hasTrait(w, 'agile'), target)
  // How they stand counts as in any attack; a conjured hand has neither its caster's place nor its state.
  const stand: Circumstances = c.from
    ? { mode: a.mode ?? 'normal', mod: 0, notes: [], critOnHit: false, spent: [] }
    : circumstances(t, { by: caster, target, weapon: { name: w?.name ?? e.name, ranged, notes: w?.notes ?? '', range: w?.range ?? '', kind: shot.kind, ...(w ? { action: w } : {}), ...(sheet ? { sheet } : {}) } }, a, line, ranged, line?.feet ?? 5)
  const plain = withMode(formula, stand.mode)
  const dare = c.from && a.mode !== 'normal' ? withChallenge(t, plain, caster, target) : { formula: plain, note: '', cancelled: !!stand.cancelled }
  // House rule: a melee weapon attack with an ally on the far side of the target.
  const flank = e.attack === 'weapon' && !ranged ? withFlanking(t, dare.formula, caster, target, dare.cancelled) : { formula: dare.formula, note: '' }
  const how = [stand.mode === 'normal' ? '' : `with ${stand.mode}`, stand.challenge ?? '', map.note, dare.note, flank.note].filter(Boolean).join(', ')
  const reason = `${caster.name}: ${label} at ${target.name}${how ? ` (${how})` : ''}`
  const blessed = boons(t, caster, 'attack')
  stand.notes.push(...blessed.map((b) => `${b.name} ${b.dice}`))
  const flat = c.from ? null : await flatCheck(t, caster, target, line, a.mode)
  if (flat) c.lines.push(flat.text)
  const r = await luckyRoll(t, `${flank.formula}${plus(map.penalty)}${plus(stand.mod)}${blessed.map((b) => b.dice).join('')}`, reason, caster.hidden, flavour(parseDamage(a.damage ?? '')), rerollsOnes(t, sheet))
  await countAttack(t, caster)
  const vs = `vs AC ${ac}${notes.length ? ` (${notes.join(', ')})` : ''}`
  if (stand.notes.length) c.lines.push(`[${stand.notes.join('; ')}.]`)
  for (const s of stand.spent) if (s.targets.length === 1) c.lines.push(await endStatusFull(t, s.id, ' (used)'))
  if (pf) {
    // 2e: a critical hit at AC + 10 or more; a natural 20 or 1 shifts it one step.
    const d = degreeOfSuccess(r.total, ac, r.nat ?? undefined)
    const hit = flat?.ok !== false && (d === 'success' || d === 'critical success')
    const crit = hit && d === 'critical success'
    c.lines.push(`${reason}: ${r.breakdown} ${vs}: ${crit ? 'a critical hit' : hit ? 'a hit' : d === 'critical failure' ? 'a critical miss' : 'a miss'}.`)
    return { hit, crit }
  }
  const fumble = r.nat === 1
  const hit = r.nat === 20 || (!fumble && r.total >= ac)
  const crit = hit && ((r.nat ?? 0) >= critFrom(t, sheet, shot, target) || stand.critOnHit)
  c.lines.push(`${reason}: ${r.breakdown} ${vs}: ${crit ? 'a critical hit' : fumble ? 'a natural 1, a miss' : hit ? 'a hit' : 'a miss'}.`)
  return { hit, crit }
}

/** A 2e save against a move (Tidal Hands: basic Reflex): its degree of success. Undefined when unknown. */
async function pfSaveFor(c: CastCtx, target: Token, i: number): Promise<Degree | undefined> {
  const { t, e, a } = c
  const givenDegree = at(a.degree, i)
  if (givenDegree) return givenDegree
  const given = at(a.saved, i)
  if (given !== undefined) return given ? 'success' : 'failure'
  if (!e.pfSave || a.save_dc === undefined) return undefined
  const r = await rollSave(t, target, e.pfSave, a.save_dc, e.name, a.save_bonus, { origin: originOf(c), magic: isMagic(e) })
  c.lines.push(r.text)
  return r.degree
}

/** A target's saving throw against the spell (rolled by the app). Undefined when unknown. */
async function saveFor(c: CastCtx, target: Token, i: number): Promise<boolean | undefined> {
  const { t, e, a } = c
  const given = at(a.saved, i)
  if (given !== undefined) return given
  if (!e.save || a.save_dc === undefined) return undefined
  const r = await rollSave(t, target, ABILITY_NAMES[e.save as Ability], a.save_dc, e.name, a.save_bonus, { origin: originOf(c), magic: isMagic(e) })
  c.lines.push(r.text)
  return r.ok
}

type PartPlay = EffectPlay & { _what?: string }

/** preset "weapon": the blow of the weapon the move uses (its own effect, else the hit for its damage type). */
function weaponPart(c: CastCtx, p: SpellPart): SpellPart {
  const w = weaponAction(c)
  const own = w?.effect ?? (w ? weaponEffectFor(w) : undefined) ?? 'slash'
  const { preset: _p, ...rest } = p
  if (typeof own === 'string') return { ...rest, preset: own, label: rest.label ?? w?.name.toLowerCase() }
  return { ...(own as SpellPart), ...rest, label: rest.label ?? w?.name.toLowerCase() }
}

function partPlay(c: CastCtx, p0: SpellPart, target: Token | undefined, point: string | undefined, extra: { miss?: boolean; targets?: string[]; crit?: boolean } = {}): PartPlay {
  const { caster } = c
  const p = p0.preset === 'weapon' ? weaponPart(c, p0) : p0
  const { preset, from: fromRole, at: atRole, each: _each, when: _when, sound, hitSound, label, ...params } = p
  const play: PartPlay = { ...params, ...(preset ? { preset } : {}) } as PartPlay
  const recipe = p.recipe ?? (preset ? PRESETS[preset]?.recipe : undefined)
  if ((recipe === 'kinetic') && c.a.element && KINETIC_LOOK[c.a.element] && c.e.elements?.includes(c.a.element)) {
    // A kineticist's element: water, ice (cold), acid or fire.
    const k = KINETIC_LOOK[c.a.element]
    if (!p.color || p.color === KINETIC_LOOK.water.colors[0] || p.color === KINETIC_LOOK.fire.colors[0]) {
      play.color = k.colors[0]
      play.color2 = k.colors[1]
      play.particles = k.particles
    }
  } else
  if (c.a.element && ELEMENT_COLORS[c.a.element] && c.e.elements?.includes(c.a.element)) {
    play.color = ELEMENT_COLORS[c.a.element][0]
    play.color2 = ELEMENT_COLORS[c.a.element][1]
    if (c.e.id === 'chromatic-orb' || (c.e.id === 'fire-shield' && play.particles && play.particles !== 'none')) play.particles = ELEMENT_PARTICLES[c.a.element]
  }
  const where = atRole === 'caster' ? caster.id : atRole === 'point' ? (point ?? target?.id ?? caster.id) : (target?.id ?? point ?? caster.id)
  const fromWho = fromRole === 'target' ? (target?.id ?? caster.id) : caster.id
  if (atRole === 'caster' || atRole === 'point') {
    play.at = where
    // A nova blasts out of its centre, so it needs that as its from too (Fire Shield's ring, Expeditious Retreat).
    if ((p.recipe ?? (preset ? PRESETS[preset]?.recipe : undefined)) === 'nova') play.from = where
  } else {
    // A nova aimed at the target (Death Ward holding) blasts out of the target.
    play.from = atRole === 'target' && (p.recipe ?? (preset ? PRESETS[preset]?.recipe : undefined)) === 'nova' ? where : fromWho
    play.to = where
  }
  // A kineticist's water and a fighter's moves always start from the one who does them.
  if ((recipe === 'kinetic' || recipe === 'martial' || recipe === 'bardic' || recipe === 'feature' || recipe === 'arcane') && !play.from) play.from = atRole === 'caster' ? caster.id : fromWho
  // The Summoner's cord lies round the whole of the one it heals, however big.
  if (p.form === 'tether' && target && recipe === 'arcane') play.radius = (sizeSquares(target.size as TokenSize) * (c.t.scene?.grid.feet || 5)) / 2
  // A song that reaches several (Courageous Anthem's allies, Bless, Goblin Song's second foe): the others it lights.
  if ((recipe === 'bardic' || recipe === 'arcane') && !extra.targets && c.others?.length) {
    // Played on the caster, looking out: the first creature is one of those it reaches too.
    const outward = atRole === 'caster' && ARCANE_OUTWARD_FORMS.includes(p.form ?? '')
    const rest = c.others.filter((x) => (outward || x.id !== target?.id) && x.id !== caster.id).map((x) => x.id)
    if (rest.length) play.targets = rest
  }
  if (recipe === 'kinetic' && c.e.gatherable && c.a.actions === 2) play.gather = true
  // A kineticist of water and fire: the aura rising round them carries both (the other element's flames or water mixed in).
  if (recipe === 'kinetic' && p.form === 'spiral' && mixedAura(c)) play.twin = true
  if (recipe === 'kinetic' && c.infusedForm) play.form = c.infusedForm as PartPlay['form']
  if (recipe === 'kinetic' && p.form === 'infuse') play.infusion = c.a.infusion ?? 'blade'
  if (sound) play.sound = sound
  if (hitSound) play.hit_sound = hitSound
  if (extra.miss) play.miss = true
  if (extra.crit && !extra.miss) play.crit = true
  if (extra.targets?.length) play.targets = extra.targets
  // The words in the log ("Mira's fire bolt flies toward the ogre.") use the part's name.
  const what = label ?? c.e.name.toLowerCase()
  play._what = what
  return play
}

/** The kineticist channels water and fire both (Torvin from 5th level): their aura shows both. */
function mixedAura(c: CastCtx): boolean {
  const els = (c.sheet?.pf2e as { elements?: unknown } | undefined)?.elements
  return Array.isArray(els) && els.includes('fire') && els.some((x) => x !== 'fire')
}

/**
 * Burning Jet: the farthest square on the straight line toward `goal`, within `feet`, before a wall, a closed door,
 * a creature or the map's edge. Undefined when it can't move at all.
 */
function straightRush(t: Table, tok: Token, goal: string, feet: number): string | undefined {
  const scene = t.scene!
  const step = scene.grid.feet || 5
  const blockers = wallsRound(t, tok)
  const a = parseCell(tok.cell)
  const b = squareRef(scene, goal).at
  const dc = b.col - a.col
  const dr = b.row - a.row
  const n = Math.max(Math.abs(dc), Math.abs(dr))
  const size = sizeSquares(tok.size as TokenSize)
  let best: { col: number; row: number } | undefined
  let prev = a
  for (let i = 1; i <= n; i++) {
    const cell = { col: a.col + Math.round((dc * i) / n), row: a.row + Math.round((dr * i) / n) }
    if (feetBetween(a, cell, step) > feet) break
    if (cell.col < 0 || cell.row < 0 || cell.col + size > scene.grid.cols || cell.row + size > scene.grid.rows) break
    const p0 = { x: prev.col + size / 2, y: prev.row + size / 2 }
    const p1 = { x: cell.col + size / 2, y: cell.row + size / 2 }
    if (blockers.some((s) => cuts(p0, p1, s))) break
    if (occupants(t, coverAt(tok, cell), floorOf(tok), [tok.id]).length) break
    best = cell
    prev = cell
  }
  return best ? formatCell(best) : undefined
}

/** The square a creature runs to, which must be on the floor it stands on. */
function onItsFloor(t: Table, tok: Token, ref: string): string {
  const q = squareRef(t.scene!, ref, floorOf(tok))
  if (q.floor !== floorOf(tok)) throw new TableError(`${tok.name} can't run to ${q.cell}: it is on another floor. Move it with change_floor first.`)
  return q.cell
}

/**
 * Is this part meant to hurt? An attack's shots and blows are, and a save spell's blast (not the mote that carries a
 * charm to its target); a blessing's glow is not.
 */
function hurts(e: SpellEntry, play: PartPlay): boolean {
  const recipe = play.recipe ?? PRESETS[play.preset ?? '']?.recipe
  if (e.attack || e.darts || e.feature?.rider) return true
  if (recipe && isBodily({ recipe, form: play.form ?? PRESETS[play.preset ?? '']?.form })) return true
  return !!(e.save || e.pfSave) && recipe !== 'projectile'
}

/** Play one animation as a stage step. `join`: what follows starts as this one fades, or as its blow lands. */
async function playPart(c: CastCtx, play: PartPlay, join?: Join): Promise<string> {
  const { _what, ...rest } = play
  return c.t.stage.step(() => effectStep(c.t, rest, { what: _what, harm: hurts(c.e, play) }), { join })
}

/** Which parts play for this outcome. */
function partsFor(list: SpellPart[], outcome: 'hit' | 'miss' | 'failed' | 'saved' | null): SpellPart[] {
  return list.filter((p) => !p.when || p.when === outcome || (outcome === null && (p.when === 'hit' || p.when === 'failed')))
}

interface Outcome {
  tok: Token
  hit?: boolean
  crit?: boolean
  saved?: boolean
  degree?: Degree
}

/** How far this outcome drives the creature back (Shove, Tidal Hands), in feet; 0 for not at all. */
function pushFeet(e: SpellEntry, a: CastSpellInput, o: Outcome): number {
  const P = e.push
  if (!P || a.again) return 0
  const critFail = o.degree === 'critical failure'
  const dndFail = o.degree === undefined && o.saved === false
  const yes = P.on === 'always' ? true : P.on === 'hit' ? o.hit === true : P.on === 'failed' ? o.degree === 'failure' || critFail || dndFail : critFail
  if (!yes) return 0
  const big = (P.on === 'hit' && o.crit) || (P.on === 'failed' && critFail)
  return a.feet ?? (big && P.critFeet ? P.critFeet : P.feet)
}

/**
 * cast_spell: everything a spell shows, one step after another. Returns the text for the GM. `then`: its damage
 * follows at once (an hp step), so its last animation hands over as the blow lands.
 */
export async function castSpell(t: Table, a: CastSpellInput, then?: Join): Promise<string> {
  const hands: { done?: () => void } = {}
  try {
    return await castWith(t, a, hands, then)
  } finally {
    hands.done?.()
  }
}

async function castWith(t: Table, a: CastSpellInput, hands: { done?: () => void }, then?: Join): Promise<string> {
  checkCast(t, a)
  const settled = a.damage !== undefined ? parseDamage(a.damage) : null
  const e = castEntry(t, a)
  let caster = t.scenes.findToken(a.caster)
  // The Eidolon challenges, also when its Summoner is named.
  if (e.look?.look === 'challenged') caster = challengerFor(t, caster)
  const sheet = sheetOfToken(t, caster)
  const c: CastCtx = { t, e, a, caster, sheet, lines: [] }
  if (!a.again && !playersOwn(t, caster) && a.hit === undefined) {
    cantAct(t, caster)
    tooFar(t, e, a, caster, sheet)
    outOfBlast(t, e, a, caster)
  }
  const point = a.at ? refSpot(t, a.at, caster).cell : undefined
  const targetRefs = [...(a.target ? [a.target] : []), ...(a.targets ?? [])]
  let targets = targetRefs.map((r) => refSpot(t, r, caster)).filter((s) => s.token).map((s) => s.token!) as Token[]
  if (!targets.length && a.target && !refSpot(t, a.target, caster).token && !point) {
    // An area spell aimed at a square given as target.
  }
  // Delayed Blast Fireball going off: the blast plays where its bead sits, and the bead goes.
  const bead = a.again && e.detonate && e.aura ? sceneAuras(t.scene).find((x) => x.caster === caster.id && x.name === AURA_PRESETS[e.aura!.preset]?.name) : undefined
  const areaPoint = point ?? (a.target && !refSpot(t, a.target, caster).token ? refSpot(t, a.target, caster).cell : undefined) ?? (bead?.cell ? squareRef(t.scene!, `${bead.cell}@${bead.floor ?? 0}`).ref : undefined)
  if (e.aim === 'self' && !targets.length) targets = [caster]
  if (!e.attack) c.others = targets
  if (!a.again && targets.length === 1) await spellTaken(t, caster, targets[0])
  // Weapon Infusion: an infused blast takes the shape chosen (given now, or left on the kineticist by Weapon Infusion).
  const infusedStatus = e.infusable && !a.again ? statusList(t).find((st) => st.caster?.token === caster.id && /^weapon infusion\b/i.test(st.name)) : undefined
  const shape = e.infusable ? (a.infusion ?? /\(([a-z]+)\)/i.exec(infusedStatus?.name ?? '')?.[1]?.toLowerCase()) : undefined
  if (e.infusable && shape) c.infusedForm = INFUSED_FORMS[e.infusable][shape]
  // A fresh Weapon Infusion replaces one not yet spent.
  if (e.id === 'weapon-infusion' && !a.again) {
    for (const st of statusList(t).filter((x) => x.caster?.token === caster.id && /^weapon infusion\b/i.test(x.name))) c.lines.push(await endStatusFull(t, st.id, ' (reshaped)'))
  }

  // 1. The slot (and concentration) on the caster's sheet.
  if (!a.again && a.spend !== false && sheet && t.sheets.system) {
    const own = sheet.spells.find((s) => s.name.toLowerCase() === a.spell.toLowerCase()) ?? sheet.spells.find((s) => findSpellEntry(s.name, familyOfTable(t))?.id === e.id)
    if (own) {
      const r = await t.stage.step((id) => runStep(t, { type: 'spend', sheet: sheet.id, spell: own.name, ...(a.using ? { using: a.using } : {}) }, id))
      c.lines.push(r)
    }
  }

  const list = a.again ? (e.again ?? e.parts) : e.parts
  const outcomes: Outcome[] = []
  // Damage the app settles: the dice (and the saves) come before the last animation, so the numbers land with it.
  const tags = ['magical', ...(e.attack === 'weapon' ? weaponTags(`${weaponAction(c)?.name ?? ''} ${weaponAction(c)?.notes ?? ''}`) : [])]
  const past = (tok: Token): string[] => getsPast(t, tok, settled ?? [], { by: caster, name: a.weapon ?? e.name }, a.gets_past) ?? []
  const last = then
  const kind: Shot['kind'] = e.attack === 'weapon' ? 'weapon' : 'spell'
  const arms = { name: weaponAction(c)?.name ?? e.name, notes: weaponAction(c)?.notes }
  const roll = async (parts: DicePart[], crit = false): Promise<Awaited<ReturnType<typeof rollDamage>>> => {
    const r = await rollDamage(t, parts, `${caster.name}: ${e.name} damage${crit ? ', critical' : ''}`, caster.hidden)
    c.lines.push(`Damage: ${r.text}.`)
    return r
  }
  const landOn = async (hit: { tok: Token; part?: number }[], r: Awaited<ReturnType<typeof rollDamage>>, parts: DicePart[]): Promise<void> => {
    for (const [i, h] of hit.entries()) c.lines.push(`${await land(t, h.tok, r.rolled, { part: h.part, tags: [...tags, ...past(h.tok)], attack: !!e.attack, pierce: ignoresResistance(t, sheet, kind), join: i < hit.length - 1 ? 'blow' : last })}${lasting(parts, h.tok.name, h.part)}`)
  }
  let wave: { hit: { tok: Token; part: number }[]; r: Awaited<ReturnType<typeof rollDamage>> } | null = null
  if (settled) {
    await keepAnswer(t, targets, a.defences)
    if (a.again || !(e.attack || e.darts)) {
      const save = saveOf(t, e, caster)
      const saved: (boolean | null)[] = []
      const degree: (Degree | null)[] = []
      const hit: { tok: Token; part: number }[] = []
      for (const [i, tok] of targets.entries()) {
        let o: Outcome = { tok, saved: at(a.saved, i), degree: at(a.degree, i) }
        if (save && o.saved === undefined && !o.degree) {
          const r = await rollSave(t, tok, save, a.save_dc!, e.name, a.save_bonus, { origin: originOf(c), magic: isMagic(e) })
          c.lines.push(r.text)
          o = { tok, saved: r.ok, ...(e.pfSave ? { degree: r.degree } : {}) }
        }
        saved.push(o.saved ?? null)
        degree.push(o.degree ?? null)
        const part = e.attack && at(a.hit, i) === false ? 0 : saveShare(!!e.pfSave, o.degree ? o : { ...o, degree: e.pfSave && o.saved !== undefined ? (o.saved ? 'success' : 'failure') : undefined }, a.on_save, !!save && saveSkill(t, tok, save, false).evasion)
        if (part) hit.push({ tok, part })
        else c.lines.push(`${tok.name} takes none of it.`)
      }
      a = { ...a, saved, degree }
      c.a = a
      if (hit.length) {
        wave = { hit, r: await roll(floors(t, sheet, arms, kind, true, settled).parts) }
        then = 'blow'
      }
    }
  }
  /** What the last animation leads into: a creature thrown back, or the damage that follows. */
  const lead = (): Join | undefined => (outcomes.some((o) => o.tok !== caster && pushFeet(e, a, o)) ? 'blow' : then)

  // 2e: a charge runs to the square first (round walls), dust trailing behind (Sudden Charge).
  if (e.dash && !a.again && point) {
    const start = placeOf(t, caster)
    c.lines.push(await t.stage.step((id) => runStep(t, { type: 'move', token: caster.id, to: onItsFloor(t, caster, point) }, id)))
    caster = t.scenes.findToken(caster.id)
    c.caster = caster
    if (placeOf(t, caster) !== start) {
      c.lines.push(await c.t.stage.step(() => effectStep(c.t, { recipe: 'martial', form: 'dash', from: start, to: caster.id, color: '#9a8c74', color2: '#e8dcc0' }, { what: 'charge' })))
    }
  }
  // Burning Jet: a straight rush toward the square on two jets of flame (stops at a wall or a creature).
  if (e.jet && !a.again && point) {
    const goal = onItsFloor(t, caster, point)
    const dest = straightRush(t, caster, goal, a.feet ?? e.jet.feet)
    if (!dest) c.lines.push(`${caster.name} can't rush that way: a wall or a creature is right in front.`)
    else {
      if (dest !== goal) c.lines.push(`(A wall, a creature or the range stops the rush at ${dest}, short of ${goal}.)`)
      c.lines.push(await t.stage.step(() => teleportStep(t, { token: caster.id, to: floorCell(dest, caster.floor), style: 'jet' })))
      caster = t.scenes.findToken(caster.id)
      c.caster = caster
    }
  }
  // The weapon it is made with is in hand first (with none named, the one they hold will do).
  const arm = e.attack === 'weapon' && !a.again && (a.weapon || e.weaponMatch) ? weaponAction(c) : undefined
  if (arm) {
    const drawn = await drawForAttack(t, caster, { name: arm.name, action: arm }, isRanged(arm) && (!targets[0] || (sightLine(t, tokenSpot(caster), tokenSpot(targets[0]))?.feet ?? 5) > 5))
    hands.done = drawn.done
    if (drawn.note) c.lines.push(drawn.note)
  }
  // What shows before the roll (Reactive Strike's glint), facing the target.
  if (e.preRoll && !a.again) for (const [n, p] of e.preRoll.entries()) c.lines.push(await playPart(c, { ...partPlay(c, p, targets[0], areaPoint), ...(targets[0] && targets[0] !== caster ? { to: targets[0].id } : {}) }, n < e.preRoll.length - 1 ? 'fade' : undefined))

  // 2. Attack spells: each attack is rolled, then its animation shows the hit or the miss.
  if (e.attack && !a.again) {
    if (!targets.length) throw new TableError(`${e.name}: give target.`)
    const rays = e.rays ? targets : [targets[0]]
    for (const [i, aimed] of rays.entries()) {
      let tg = aimed
      // A challenged caster is struck first, and a hit turns this attack on the Eidolon.
      const touch = e.attack === 'weapon' ? !isRanged(weaponAction(c)) : isTouch(sheet?.spells.find((s) => findSpellEntry(s.name, familyOfTable(t))?.id === e.id)?.range)
      const faced = at(a.hit, i) === undefined ? await faceMe(t, caster, tg, touch ? 5 : Infinity) : null
      if (faced) c.lines.push(faced.text)
      if (faced?.to) {
        tg = rays[i] = faced.to
        c.a = { ...a, ac: undefined, mode: undefined }
      }
      const { hit, crit } = await attackFor(c, tg, i)
      c.a = a
      const from = outcomes.length
      outcomes.push({ tok: tg, hit, crit })
      const guard = settled && hit && at(a.hit, i) === undefined && !a.no_reaction ? guards(t, tg) : null
      if (guard) {
        const rest = rays.slice(i).map((x) => x.id)
        throw new HeldError(
          `${c.lines.filter(Boolean).join(' ')} ${stopText(t, guard)} Then send ${e.name} again with spend: false, ${rest.length > 1 ? `targets: ${JSON.stringify(rest)}, hit: [${crit ? 'true (and crit)' : 'true'} or false${', null'.repeat(rest.length - 1)}]` : crit ? 'hit: true, crit: true' : 'hit: true'} (false if it is turned aside), and what comes after it.${faced?.to ? ` ${turnedNote(tg)}` : ''}`
        )
      }
      const noCrit = crit && immuneTo(defencesOf(t, t.scenes.findToken(tg.id)) ?? [], 'critical hits')
      // A mark its caster keeps on the target (Hex) counts by itself; for the rest what the GM gave is all of it.
      const more = settled && hit && kind === 'spell' ? ridesAlong(t, { by: caster, target: tg, sheet, weapon: arms, kind, ranged: true, mode: 'normal', offGuard: false, said: a.damage }, settled).parts : []
      const given = settled && [...settled, ...more]
      const far = kind === 'spell' || isRanged(weaponAction(c))
      const big = given && hit && crit ? critParts(t, given, party(t, caster), kind === 'weapon' ? arms.notes : undefined, { hero: !!sheet && sheet.kind !== 'npc', whole: noCrit }) : given
      const own = big && hit ? floors(t, sheet, arms, kind, far, crit && !noCrit ? [...big, ...critExtras(t, sheet, kind, far, settled!)] : big).parts : null
      const blow = own ? await roll(own, crit && !noCrit) : null
      // Swipe: the one arc sweeps on through the second foe.
      if (p0Swipe(list) && targets.length > 1) for (const [j, other] of targets.slice(1).entries()) outcomes.push({ tok: other, hit: at(a.hit, j + 1) ?? hit, crit: at(a.crit, j + 1) ?? crit })
      const parts = partsFor(list, hit ? 'hit' : 'miss')
      for (const [n, p] of parts.entries()) {
        const leap = p.form === 'swipe' && targets.length > 1 ? targets.slice(1).map((x) => x.id) : undefined
        const part = p
        const pp = partPlay(c, part, tg, areaPoint, { miss: !hit, targets: leap, crit })
        // Chromatic Orb's leaps fly on from the creature it last hit.
        if (e.id === 'chromatic-orb' && i > 0) pp.from = rays[i - 1].id
        c.lines.push(await playPart(c, pp, n < parts.length - 1 ? 'fade' : blow ? 'blow' : i === rays.length - 1 ? lead() : undefined))
      }
      if (blow) await landOn(outcomes.slice(from).filter((o) => o.hit), blow, own!)
    }
  } else if (e.darts && !a.again) {
    // 3. Magic Missile: darts never miss; one volley per creature, as many darts as it gets.
    const n = e.darts + Math.max(0, (a.slot_level ?? e.level) - e.level)
    const order: Token[] = targets.length ? targets : []
    if (!order.length) throw new TableError(`${e.name}: give target or targets.`)
    const counts = new Map<string, { tok: Token; n: number }>()
    const per = targets.length === 1 ? n : 1
    for (const tg of order) counts.set(tg.id, { tok: tg, n: (counts.get(tg.id)?.n ?? 0) + per })
    const volleys = [...counts.values()]
    for (const [v, { tok, n: k }] of volleys.entries()) {
      const darts = settled?.map((p) => ({ ...p, dice: Array(k).fill(p.dice).join('+') }))
      const blow = darts ? await roll(darts) : null
      for (const [n, p] of list.entries()) c.lines.push(await playPart(c, { ...partPlay(c, p, tok, areaPoint), count: Math.min(10, k) }, n < list.length - 1 ? 'fade' : blow ? 'blow' : v < volleys.length - 1 ? 'fade' : then))
      outcomes.push({ tok })
      if (blow) await landOn([{ tok }], blow, darts!)
    }
  } else if (e.saveFirst && e.pfSave && !a.again) {
    // 4a. 2e save spells on creatures: each save first, then the animation shows how it went for that one.
    const savers = targets.filter((x) => x !== caster)
    if (!savers.length) throw new TableError(`${e.name}: give target (or targets).`)
    const unaffected = (d: Degree | undefined): boolean => d === 'critical success' || (e.unaffectedOn !== 'critical success' && d === 'success')
    for (const [i, tg] of savers.entries()) {
      const degree = await pfSaveFor(c, tg, targets.indexOf(tg))
      outcomes.push({ tok: tg, degree, ...(degree ? { saved: degree === 'success' || degree === 'critical success' } : {}) })
      const parts = list.filter((x) => !x.when)
      for (const [n, p] of parts.entries()) {
        c.lines.push(await playPart(c, partPlay(c, p, tg, areaPoint, { miss: unaffected(degree), crit: degree === 'critical failure' }), n < parts.length - 1 ? 'fade' : i === savers.length - 1 ? lead() : undefined))
      }
    }
    if (savers.every((x, i) => at(a.degree, i) === undefined && at(a.saved, i) === undefined) && a.save_dc === undefined) {
      c.lines.push(`(No saves rolled: give save_dc, the spell or class DC, so the app rolls each ${e.pfSave} save, or degree when you rolled.)`)
    }
  } else if (e.rollFirst && !a.again && targets.some((x) => x !== caster)) {
    // 4b. Turn Undead and its like: every save first, then one animation that catches those who failed.
    for (const [i, tg] of targets.entries()) if (tg !== caster) outcomes.push({ tok: tg, saved: await saveFor(c, tg, i) })
    const caught = outcomes.filter((o) => e.rollFirst === 'all' || o.saved !== true).map((o) => o.tok.id)
    const parts = list.filter((x) => !x.when)
    for (const [n, p] of parts.entries()) c.lines.push(await playPart(c, partPlay(c, p, targets[0], areaPoint, { targets: caught }), n < parts.length - 1 ? 'fade' : lead()))
  } else {
    // 4. Everything else: the animation, then (for spells with a save) each target's save.
    const main = partsFor(list, null).filter((p) => !p.when)
    const chainTargets = e.id === 'chain-lightning' ? targets.slice(1).map((x) => x.id) : undefined
    const first = targets[0]
    const plays = main.flatMap((p) => (p.each && targets.length ? targets.map((tg) => partPlay(c, p, tg, areaPoint)) : [partPlay(c, p, first, areaPoint, { targets: chainTargets })]))
    // Saves still to be rolled wait for the end of it, like any roll.
    const rolls = !settled && !a.again && a.save_dc !== undefined && !!(e.save || e.pfSave) && targets.some((x) => x !== caster)
    const pushed = targets.some((tok, i) => tok !== caster && pushFeet(e, a, { tok, saved: at(a.saved, i), degree: at(a.degree, i) }) > 0)
    for (const [n, play] of plays.entries()) c.lines.push(await playPart(c, play, n < plays.length - 1 ? 'fade' : rolls ? undefined : pushed ? 'blow' : then))
    const pfSavers = e.pfSave && !a.again ? targets.filter((x) => x !== caster) : []
    for (const [i, tg] of pfSavers.entries()) {
      const degree = await pfSaveFor(c, tg, targets.indexOf(tg))
      outcomes.push({ tok: tg, degree, ...(degree ? { saved: degree === 'success' || degree === 'critical success' } : {}) })
    }
    if (pfSavers.length && pfSavers.every((x, i) => at(a.degree, i) === undefined && at(a.saved, i) === undefined) && a.save_dc === undefined) {
      c.lines.push(`(No saves rolled: give save_dc, the class DC, so the app rolls each ${e.pfSave} save, or degree when you rolled.)`)
    }
    const areaWide = e.areaSave || ['fireball', 'burning-hands', 'shatter', 'aganazzars-scorcher', 'wall-of-fire', 'ice-storm', 'cone-of-cold', 'delayed-blast-fireball'].includes(e.id)
    const savers = e.save && !a.again && first && e.id !== 'chain-lightning' && !areaWide ? targets : []
    for (const [i, tg] of savers.entries()) {
      const saved = await saveFor(c, tg, i)
      outcomes.push({ tok: tg, saved })
      // No save rolled: a great-spell set piece (recipe arcane) still plays as if it took hold, so the cast isn't bare.
      const extra = list.filter((p) => (saved === false && p.when === 'failed') || (saved === true && p.when === 'saved') || (saved === undefined && p.when === 'failed' && p.recipe === 'arcane'))
      // Each target's own outcome plays on that target alone (not on everyone the spell reached).
      for (const [n, p] of extra.entries()) c.lines.push(await playPart(c, partPlay(c, p, tg, areaPoint, { targets: [] }), n < extra.length - 1 ? 'fade' : i === savers.length - 1 ? lead() : undefined))
    }
    if (!savers.length && !pfSavers.length) for (const [i, tg] of targets.entries()) outcomes.push({ tok: tg, saved: at(a.saved, i) })
  }

  if (wave) {
    await landOn(wave.hit, wave.r, settled!)
    then = last
  }

  // Banishment: a failed save takes the creature off the map (hidden); cast again when it returns.
  if (e.banish) {
    if (!a.again) {
      for (const o of outcomes) if (o.saved === false) c.lines.push(await t.stage.step((id) => runStep(t, { type: 'hide', token: o.tok.id }, id)))
    } else for (const tg of targets) c.lines.push(await t.stage.step((id) => runStep(t, { type: 'reveal', token: tg.id }, id)))
  }
  if (bead) c.lines.push(await t.stage.step(() => endAuraStep(t, bead.id, ' It explodes.')))

  if (!a.again) {
    // 5. A teleport: the caster vanishes and appears.
    if (e.teleport) {
      const dest = point ?? (a.target ? refSpot(t, a.target, caster).cell : undefined)
      c.lines.push(await t.stage.step(() => teleportStep(t, { token: caster.id, to: dest!, style: e.teleport!.style, feet: e.teleport!.feet, ...(a.with && e.teleport!.carry ? { with: a.with } : {}) })))
    }
    // 5b. 2e pushes: straight away from the one who did it (Shove, Tidal Hands, Call the Hurricane).
    if (e.push) {
      for (const o of outcomes) {
        const feet = o.tok === caster ? 0 : pushFeet(e, a, o)
        if (feet) c.lines.push(await pushBack(t, o.tok, caster, feet, then))
      }
    }
    // 5c. An overflow impulse ends the kinetic aura: the water round the kineticist falls away.
    if (e.overflow) {
      const auraStatus = statusList(t).find((st) => st.caster?.token === caster.id && /^kinetic aura$/i.test(st.name))
      if (auraStatus) {
        const play: EffectPlay = { recipe: 'kinetic', form: 'collapse', from: caster.id, at: caster.id, radius: 12.5, color: '#2f8fd8', color2: '#d8f3ff', particles: 'drops', particleCount: 40 }
        if (a.element && KINETIC_LOOK[a.element]) {
          play.color = KINETIC_LOOK[a.element].colors[0]
          play.color2 = KINETIC_LOOK[a.element].colors[1]
          play.particles = KINETIC_LOOK[a.element].particles
        }
        c.lines.push(await c.t.stage.step(() => effectStep(c.t, play, { what: 'kinetic aura' })))
        c.lines.push(await endStatusFull(t, auraStatus.id, ' (overflow)'))
      }
    }
    // 5d. The blast took the infused shape: the infusion is spent.
    if (infusedStatus) c.lines.push(await endStatusFull(t, infusedStatus.id, ' (spent on the blast)'))
    // 6. A spell that pulls: a failed save or a hit drags the target toward the caster.
    if (e.pull) {
      for (const o of outcomes) {
        if (e.attack ? !o.hit : o.saved !== false) continue
        c.lines.push(await pullToward(t, o.tok, caster, e.pull))
      }
    }
    // 7. Lasting looks: a status on each creature it lasts on (it ends with the spell).
    if (e.look?.degrees) {
      // 2e: what each degree of the save leaves (Fear: frightened 1, 2 or 3).
      const L = e.look
      for (const deg of ['success', 'failure', 'critical failure', 'critical success'] as const) {
        const d = L.degrees![deg]
        const on = outcomes.filter((o) => o.degree === deg && o.tok !== caster).map((o) => o.tok)
        if (!d || !on.length) continue
        const n = (d.conditions ?? L.conditions ?? []).map((w) => /^frightened\s(\d+)$/i.exec(w)?.[1]).find(Boolean)
        const look = d.look ?? L.look
        const add: StatusAdd = {
          name: d.name ?? L.name ?? e.name,
          caster: caster.id,
          targets: on.map((x) => x.id),
          ...((d.conditions ?? L.conditions)?.length ? { conditions: d.conditions ?? L.conditions } : {}),
          concentration: L.concentration ?? false,
          ...((a.rounds ?? d.rounds ?? L.rounds) !== undefined ? { rounds: a.rounds ?? d.rounds ?? L.rounds } : {}),
          ...(L.until ? { until: L.until } : {}),
          ...((d.effect ?? L.effect) ? { effect: d.effect ?? L.effect } : {}),
          look: look === 'frightened' && n ? `frightened:${n}` : look
        }
        c.lines.push(await addStatus(t, add))
      }
      if (outcomes.every((o) => o.degree === undefined) && outcomes.length) c.lines.push(`(${e.name}'s lasting effect was not added: give save_dc so the app rolls the save, or degree.)`)
    } else if (e.look) {
      const L = e.look
      const on = L.self
        ? [caster]
        : outcomes.filter((o) => (L.onFail ? o.saved === false : true) && (L.onHit ? o.hit === true : true) && (o.tok !== caster || !!L.withCaster)).map((o) => o.tok)
      const crits = L.critConditions || L.critName || L.critRounds ? on.filter((x) => outcomes.find((o) => o.tok === x)?.crit) : []
      if (L.onFail && !L.self && outcomes.every((o) => o.saved === undefined) && a.save_dc === undefined && a.saved === undefined && e.save) {
        c.lines.push(`(${e.name}'s lasting effect was not added: give save_dc so the app rolls the save, or saved: false.)`)
      } else if (on.length) {
        const elColor = a.element ? (e.system ? KINETIC_LOOK[a.element]?.colors[0] : ELEMENT_COLORS[a.element]?.[0]) : undefined
        const infusedN = L.look === 'infused' ? INFUSION_SHAPES.indexOf(a.infusion ?? 'blade') + 1 : 0
        // A fire infusion keeps its colour (infused:1:#ff6a1a); water and fire in one aura: kinetic-aura:2.
        const auraN = L.look === 'kinetic-aura' && mixedAura(c) ? ':2' : ''
        const lookRef = infusedN ? `infused:${infusedN}${a.element && a.element !== 'water' && elColor ? `:${elColor}` : ''}` : auraN ? `kinetic-aura:2${elColor ? `:${elColor}` : ''}` : `${L.look}${L.count ? `:${L.count}` : ''}${L.color ? `:${L.color}` : elColor && (!e.system || L.look === 'kinetic-aura') ? `:${elColor}` : ''}`
        const p = L.status ? STATUS_PRESETS[L.status] : undefined
        // Wild Shape: the beast names the status and sets the size (the token wears its sprite).
        const beast = L.look === 'wildshape' ? (a.beast?.trim() || 'Wolf') : undefined
        const ref = beast ? `wildshape:${beastSquares(beast)}` : lookRef
        const add: StatusAdd = {
          name: beast ? `Wild Shape (${beast})` : (L.name ?? p?.name ?? e.name).replace('{infusion}', a.infusion ?? 'blade'),
          caster: caster.id,
          targets: on.map((x) => x.id),
          ...(L.conditions ?? p?.conditions ? { conditions: L.conditions ?? p?.conditions } : {}),
          concentration: L.concentration ?? p?.concentration ?? false,
          ...((a.rounds ?? L.rounds ?? p?.rounds) !== undefined ? { rounds: a.rounds ?? L.rounds ?? p?.rounds } : {}),
          ...((L.until ?? p?.until) ? { until: L.until ?? p?.until } : {}),
          ...((L.effect ?? p?.effect) ? { effect: L.effect ?? p?.effect } : {}),
          ...(L.repeatSave && a.save_dc !== undefined ? { save: { ability: L.repeatSave, dc: a.save_dc } } : {}),
          look: ref
        }
        // A new form replaces the old one.
        if (beast) for (const st of statusList(t).filter((x) => x.caster?.token === caster.id && /^wild shape \(/i.test(x.name))) c.lines.push(await endStatusFull(t, st.id, ' (a new form)'))
        if (beast && !a.beast) c.lines.push('(GM: give beast: the form, e.g. "Brown Bear"; it went in as a Wolf.)')
        if (add.save) add.targets = on.map((x) => (sheetOfToken(t, x) || a.save_bonus === undefined ? x.id : { target: x.id, save_bonus: a.save_bonus })) as StatusAdd['targets']
        // A critical hit's worse conditions (Frightened 2) go on as their own status.
        const plain = (add.targets ?? []).filter((x) => !crits.includes(on.find((o) => o.id === (typeof x === 'string' ? x : x.target))!))
        if (plain.length) c.lines.push(await addStatus(t, { ...add, targets: plain }))
        if (crits.length) {
          const worse = L.critConditions ?? L.conditions ?? []
          const n = worse.map((w) => /\s(\d+)$/.exec(w)?.[1]).find(Boolean)
          c.lines.push(await addStatus(t, { ...add, targets: crits.map((x) => x.id), ...(worse.length ? { conditions: worse } : {}), ...(L.critName ? { name: L.critName } : {}), ...(L.critRounds && a.rounds === undefined ? { rounds: L.critRounds } : {}), ...(L.look === 'frightened' && n ? { look: `frightened:${n}` } : {}) }))
        }
      }
    }
    // 8. An aura: on the caster (an emanation) or at the square.
    if (e.aura) {
      const add: AuraAdd = {
        preset: e.aura.preset,
        caster: caster.id,
        ...(e.aura.name ? { name: e.aura.name } : {}),
        ...(e.aura.size ? { size: e.aura.size } : {}),
        ...(e.aura.note !== undefined ? { note: e.aura.note } : {}),
        ...(e.aura.color ? { color: e.aura.color } : {}),
        ...(e.aura.color2 ? { color2: e.aura.color2 } : {}),
        ...(e.aura.on === 'caster' ? { on: caster.id } : { at: areaPoint ?? placeOf(t, caster) }),
        ...(a.toward ? { toward: a.toward } : {}),
        ...(a.ring ? { shape: 'circle' as const, size: 10 } : {})
      }
      c.lines.push(await t.stage.step(() => addAuraStep(t, add)))
    }
    // 9. A creation: the hand, the eye.
    if (e.creation) c.lines.push(await makeCreation(t, e, a, caster, sheet, areaPoint ?? placeOf(t, caster)))
    // 10. Find Familiar: the familiar appears on the circle.
    if (a.summon && areaPoint) c.lines.push(await summonOnto(t, a.summon, areaPoint))
  }
  // New spells' how-to for the GM (Fire Shield lashing back, Banishment's return...), after the first cast.
  const howTo = !a.again && e.gm && (e.again || e.banish || e.detonate || e.elements) ? [`(GM: ${e.gm})`] : []
  const head = `${caster.name} ${e.verb ?? 'casts'} ${e.name}${a.again ? ' (again)' : ''}.`
  const rest = c.lines.filter(Boolean)
  // Spending from the sheet already says "X casts Y ..." first: don't say it twice.
  const said = typeof rest[0] === 'string' && rest[0].toLowerCase().includes(`casts ${e.name.toLowerCase()}`)
  return [...(said ? [] : [head]), ...rest, ...howTo].join(' ')
}

/** Is this move a Swipe (one arc through two foes)? */
const p0Swipe = (list: SpellPart[]): boolean => list.some((p) => p.form === 'swipe')

/** Push a creature straight away from another, square by square, up to `feet` (stops at walls and at others). */
async function pushBack(t: Table, tok: Token, from: Token, feet: number, then?: Join): Promise<string> {
  const scene = t.scene!
  const step = scene.grid.feet || 5
  const blockers = wallsRound(t, tok)
  let cur = parseCell(tok.cell)
  const a0 = tokenCentre(from)
  const b0 = tokenCentre(tok)
  let dx = b0.x - a0.x
  let dy = b0.y - a0.y
  if (Math.hypot(dx, dy) < 0.1) dy = 1
  const len = Math.hypot(dx, dy)
  dx /= len
  dy /= len
  // Square steps along the line away (diagonal when the line is near one).
  const sc = Math.abs(dx) > 0.38 ? Math.sign(dx) : 0
  const sr = Math.abs(dy) > 0.38 ? Math.sign(dy) : 0
  const path = [formatCell(cur)]
  const grid = scene.grid
  for (let moved = 0; moved < feet; moved += step) {
    const next = { col: cur.col + sc, row: cur.row + sr }
    const n = sizeSquares(tok.size as TokenSize)
    if (next.col < 0 || next.row < 0 || next.col + n > grid.cols || next.row + n > grid.rows) break
    const p0 = { x: cur.col + 0.5, y: cur.row + 0.5 }
    const p1 = { x: next.col + 0.5, y: next.row + 0.5 }
    if (blockers.some((s) => cuts(p0, p1, s))) break
    if (occupants(t, coverAt(tok, next), floorOf(tok), [tok.id]).length) break
    cur = next
    path.push(formatCell(cur))
  }
  if (path.length < 2) return `${tok.name} is not pushed (a wall or a creature is right behind it).`
  const end = path[path.length - 1]
  const ft = (path.length - 1) * step
  const before = insideNow(scene)
  const pushed = await t.stage.step(async () => {
    const moved = await t.scenes.updateToken(tok.id, (x) => ({ ...x, cell: end }))
    const auraLines = t.scene ? insideChanges(t.scene, before, insideNow(t.scene)) : []
    const gm = `${moved.name} is pushed ${ft} ft to ${end}.${ft < feet ? ` It stopped short of ${feet} ft (something in the way).` : ''}${auraLines.length ? ` ${auraLines.join(' ')}` : ''}`
    if (!t.canSee(moved) && !t.canSeeAt(moved, path[0])) return { result: gm, secret: true }
    return { result: gm, log: { kind: 'move', text: `${moved.name} is driven back to ${end}.` }, cue: { kind: 'move', tokenId: moved.id, path, thrown: true } }
  }, { join: then })
  return `${pushed}${await fallIfOver(t, tok.id)}`
}

/** Drag a creature toward another, square by square, up to `feet` (stops beside it, at walls and at others). */
async function pullToward(t: Table, tok: Token, toward: Token, feet: number): Promise<string> {
  const scene = t.scene!
  const step = scene.grid.feet || 5
  const blockers = wallsRound(t, tok)
  let cur = parseCell(tok.cell)
  const goal = parseCell(toward.cell)
  const path = [formatCell(cur)]
  for (let moved = 0; moved < feet; moved += step) {
    const adj = tokenSquares({ ...tok, cell: formatCell(cur) }).some((c) => tokenSquares(toward).some((o) => Math.max(Math.abs(c.col - o.col), Math.abs(c.row - o.row)) <= 1))
    if (adj) break
    const next = { col: cur.col + Math.sign(goal.col - cur.col), row: cur.row + Math.sign(goal.row - cur.row) }
    const a0 = { x: cur.col + 0.5, y: cur.row + 0.5 }
    const b0 = { x: next.col + 0.5, y: next.row + 0.5 }
    if (blockers.some((s) => cuts(a0, b0, s))) break
    if (occupants(t, coverAt(tok, next), floorOf(tok), [tok.id]).length) break
    cur = next
    path.push(formatCell(cur))
  }
  if (path.length < 2) return `${tok.name} doesn't budge (something is in the way, or it is already beside ${toward.name}).`
  const out = await t.stage.step(async (id) => {
    const r = await runStep(t, { type: 'move', token: tok.id, to: path[path.length - 1], via: path.slice(1, -1) }, id)
    return r.cue?.kind === 'move' && !r.cue.runs ? { ...r, cue: { ...r.cue, thrown: true } } : r
  })
  const close = tokenSquares(t.scenes.findToken(tok.id)).some((c) => tokenSquares(toward).some((o) => Math.max(Math.abs(c.col - o.col), Math.abs(c.row - o.row)) <= 1))
  return `${out} ${close ? `It ends within 5 ft of ${toward.name}: roll its lightning damage.` : 'It does not end within 5 ft.'}`
}

async function summonOnto(t: Table, ref: string, cell: string): Promise<string> {
  const tok = t.scenes.findToken(ref)
  const dest = squareRef(t.scene!, cell)
  const moved = await t.scenes.updateToken(tok.id, (x) => ({ ...x, cell: dest.cell, ...floorField(dest.floor), hidden: false }))
  return t.stage.step(async () => {
    if (!t.canSee(moved)) return { result: `${moved.name} appears at ${moved.cell} (out of the player's sight).`, secret: true }
    const text = `${moved.name} appears on the circle.`
    return { result: `${moved.name} appears at ${moved.cell}.`, log: { kind: 'reveal', text }, cue: { kind: 'creation', tokenId: moved.id, action: 'appear' } }
  })
}

// ---------------------------------------------------------------- creations

const CREATION_INFO: Record<CreationKind, { size: TokenSize; color: string; noun: string; concentration: boolean; rounds: number }> = {
  'arcane-hand': { size: 'large', color: '#8f7bff', noun: 'Hand', concentration: true, rounds: 10 },
  'mage-hand': { size: 'tiny', color: '#bfffe0', noun: 'Mage Hand', concentration: false, rounds: 10 },
  'arcane-eye': { size: 'tiny', color: '#7fe0ff', noun: 'Arcane Eye', concentration: true, rounds: 600 }
}

async function makeCreation(t: Table, e: SpellEntry, a: CastSpellInput, caster: Token, sheet: Sheet | undefined, cell: string): Promise<string> {
  const kind = e.creation!
  const info = CREATION_INFO[kind]
  const scene = t.scene!
  // An old one of the same kind from this caster goes first.
  const old = scene.tokens.find((x) => x.spell?.kind === kind && x.spell.caster === caster.id)
  const lines: string[] = []
  if (old) {
    const st = old.spell?.status ? statusList(t).find((s) => s.id === old.spell!.status) : undefined
    if (st) lines.push(await endStatusFull(t, st.id, `${caster.name} casts it anew`))
    else if (t.scene?.tokens.some((x) => x.id === old.id)) await removeCreation(t, old.id)
  }
  // A spell renamed for its caster keeps that name on the map ("Arcane Hand").
  const given = e.aliases?.find((x) => x.toLowerCase() === a.spell.toLowerCase().replace(/’/g, "'"))
  const name = kind === 'arcane-hand' ? (given ?? (a.spell.toLowerCase().includes('hand') ? a.spell : `${caster.name.split(' ')[0]}'s Hand`)) : info.noun
  let id = `${kind}-${caster.id}`.toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 60)
  let n = 2
  while (t.scene!.tokens.some((x) => x.id === id)) id = `${kind}-${caster.id}-${n++}`.slice(0, 64)
  const { at: dest, floor } = squareRef(scene, cell)
  let place = dest
  try {
    assertFits(place, info.size, scene.grid, name)
  } catch {
    place = { col: Math.min(dest.col, scene.grid.cols - sizeSquares(info.size)), row: Math.min(dest.row, scene.grid.rows - sizeSquares(info.size)) }
  }
  const maxHp = kind === 'arcane-hand' ? (sheet?.hp?.max ?? undefined) : undefined
  const tok = TokenSchema.parse({
    id,
    name,
    owner: caster.owner,
    cell: formatCell(place),
    ...floorField(floor),
    color: info.color,
    size: info.size,
    ...(maxHp ? { hp: { current: maxHp, max: maxHp }, showHp: caster.owner === 'player' || !!sheet ? 'bar' : undefined } : {}),
    ...(kind === 'arcane-hand' ? { ac: 20, description: 'A great hand of shimmering force, the size of a cart, that moves as its caster commands.' } : {}),
    ...(kind === 'mage-hand' ? { description: 'A spectral, floating hand.' } : {}),
    ...(kind === 'arcane-eye' ? { description: 'An invisible eye of magic, seen only by its caster and those it shares sight with.', vision: { darkvision: 30, party: caster.owner === 'player' || t.isViewer(caster) } } : {}),
    hidden: caster.hidden,
    spell: { kind, caster: caster.id, pose: 'open' }
  })
  await t.scenes.addToken(tok)
  const add: StatusAdd = {
    name: e.name === "Arcane Hand" ? name : e.name,
    caster: caster.id,
    targets: [tok.id],
    concentration: info.concentration,
    rounds: info.rounds,
    effect: kind === 'arcane-hand' ? 'a hand of force: AC 20, HP = caster\'s HP maximum' : undefined,
    creation: tok.id
  }
  const gmAdd = await addStatus(t, add)
  const st = [...statusList(t)].reverse().find((s) => s.targets.some((x) => x.token === tok.id))
  if (st) {
    await t.scenes.updateToken(tok.id, (x) => ({ ...x, spell: { ...x.spell!, status: st.id } }))
  }
  const shown = await t.stage.step(async () => {
    const now = t.scenes.findToken(tok.id)
    if (now.hidden || !t.canSee(now)) return { result: `${name} appears at ${now.cell} (out of the player's sight).`, secret: true }
    return { result: `${name} appears at ${now.cell} (id ${now.id}).`, log: { kind: 'reveal', text: `${name} appears.` }, cue: { kind: 'creation', tokenId: now.id, action: 'appear' } }
  })
  return [...lines, shown, gmAdd].join(' ')
}

/** Take a creation off the map with a fade. */
export async function removeCreation(t: Table, id: string): Promise<void> {
  const tok = t.scene?.tokens.find((x) => x.id === id)
  if (!tok) return
  await t.stage.step(async () => {
    const wasSeen = !tok.hidden && t.canSee(tok)
    await t.scenes.removeToken(id)
    if (!wasSeen) return { result: `${tok.name} is gone.`, secret: true }
    return { result: `${tok.name} is gone.`, log: { kind: 'hide', text: `${tok.name} fades away.` }, cue: { kind: 'hide', tokenId: tok.id, cell: tok.cell, size: tok.size, color: tok.color, name: tok.name } }
  })
  // Whoever it held is free.
  if (tok.spell?.holding) await releaseHeld(t, tok)
}


export function checkSpellAction(t: Table, a: SpellActionInput): void {
  if (!t.scene) throw new TableError('No scene is loaded.')
  const tok = t.scenes.findToken(a.token)
  if (a.action === 'pop_image') {
    const st = statusList(t).find((s) => s.look?.startsWith('mirror') && s.targets.some((x) => x.token === tok.id))
    if (!st) throw new TableError(`${tok.name} has no Mirror Image running.`)
    return
  }
  if (!tok.spell) throw new TableError(`${tok.name} is not a spell's creation. (Cast it with cast_spell first.)`)
  if (a.to) cellOf(a.to, t, tok)
  if (['fist', 'shove', 'grasp', 'interpose'].includes(a.action) && !a.target) throw new TableError(`${a.action}: give target.`)
  if (a.target) t.scenes.findToken(a.target)
  if (a.action === 'crush' && !tok.spell.holding) throw new TableError(`${tok.name} isn't holding anyone. Grasp first.`)
}

const creationCue = (tok: Token, action: CreationAction, target?: Token, miss?: boolean): StepOutcome<string>['cue'] => ({
  kind: 'creation',
  tokenId: tok.id,
  action,
  ...(target ? { at: tokenCentre(target) } : {}),
  ...(miss ? { miss: true } : {})
})

async function releaseHeld(t: Table, hand: Token): Promise<string> {
  const held = hand.spell?.holding
  if (!held) return ''
  const st = statusList(t).find((s) => s.name === `${hand.name}: Grasp` && s.targets.some((x) => x.token === held))
  if (st) return endStatusFull(t, st.id, 'the hand let go')
  return ''
}

/** spell_action: a creation moves and acts. */
export async function spellAction(t: Table, a: SpellActionInput): Promise<string> {
  checkSpellAction(t, a)
  const lines: string[] = []
  if (a.action === 'pop_image') {
    const tok = t.scenes.findToken(a.token)
    const st = statusList(t).find((s) => s.look?.startsWith('mirror') && s.targets.some((x) => x.token === tok.id))!
    const left = (parseLook(st.look!)?.count ?? 3) - 1
    const r = await t.stage.step(async () => ({
      result: `A duplicate of ${tok.name} bursts (${left} left).`,
      log: { kind: 'condition', text: `One of ${tok.name}'s images bursts into motes.` },
      cue: creationCue(tok, 'pop_image')
    }))
    lines.push(r)
    if (left <= 0) lines.push(await endStatusFull(t, st.id, 'the last image is gone'))
    else await updateStatusLook(t, st.id, { look: `mirror:${left}` })
    return lines.join(' ')
  }
  let hand = t.scenes.findToken(a.token)
  const casterTok = hand.spell?.caster ? t.scene!.tokens.find((x) => x.id === hand.spell!.caster) : undefined
  const sheet = sheetOfToken(t, casterTok)
  const target = a.target ? t.scenes.findToken(a.target) : undefined
  // Move first (the held creature comes along).
  if (a.to) {
    const dest = cellOf(a.to, t, hand)
    if (dest.cell !== hand.cell || dest.floor !== floorOf(hand)) {
      lines.push(await t.stage.step(() => flyTo(t, hand, dest.cell, dest.floor)))
      hand = t.scenes.findToken(hand.id)
    }
  }
  const setPose = async (pose: string, holding?: string | null): Promise<void> => {
    hand = await t.scenes.updateToken(hand.id, (x) => ({ ...x, spell: { ...x.spell!, pose, ...(holding === null ? { holding: undefined } : holding ? { holding } : {}) } }))
  }
  const fake: CastCtx = { t, e: spellEntryFor("Arcane Hand"), a: { spell: "Arcane Hand", caster: casterTok?.id ?? hand.id, ...a } as CastSpellInput, caster: casterTok ?? hand, sheet, lines }
  switch (a.action) {
    case 'move':
      break
    case 'fist': {
      const { hit } = await attackFor({ ...fake, from: hand, e: { ...fake.e, attack: 'spell' } }, target!, 0)
      if (hand.spell?.holding) await releaseHeld(t, hand)
      await setPose('fist', null)
      lines.push(
        await t.stage.step(async () => ({
          result: `${hand.name} punches ${target!.name}: ${hit ? 'a hit (roll 5d8 force, +2d8 per slot level above 5th)' : 'a miss'}.`,
          log: { kind: 'effect', text: `${hand.name} ${hit ? 'slams into' : 'swings at and misses'} ${t.canSee(target!) ? target!.name : 'something unseen'}.` },
          cue: creationCue(hand, 'fist', target, !hit)
        }))
      )
      break
    }
    case 'shove': {
      await setPose('open', null)
      lines.push(
        await t.stage.step(async () => ({
          result: `${hand.name} shoves at ${target!.name}.`,
          log: { kind: 'effect', text: `${hand.name} drives its palm into ${t.canSee(target!) ? target!.name : 'something unseen'}.` },
          cue: creationCue(hand, 'shove', target)
        }))
      )
      const saved = await saveForAbility(fake, target!, 'str')
      if (saved === false || saved === undefined) {
        const mod = spellMod(t, sheet)
        const feet = a.feet ?? (mod !== null ? 5 + 5 * mod : 20)
        if (saved === undefined && a.saved === undefined && a.save_dc === undefined) lines.push('(No save given: pushed anyway. Give save_dc or saved to have it decided.)')
        lines.push(await pushAway(t, target!, hand, feet))
      } else lines.push(`${target!.name} holds its ground.`)
      break
    }
    case 'grasp': {
      const saved = await saveForAbility(fake, target!, 'dex')
      const got = saved !== true
      await setPose(got ? 'grasp' : 'open', got ? target!.id : null)
      lines.push(
        await t.stage.step(async () => ({
          result: `${hand.name} ${got ? `closes round ${target!.name}` : `grabs at ${target!.name}, who slips free`}.`,
          log: { kind: 'effect', text: `${hand.name} ${got ? 'closes round' : 'grabs at'} ${t.canSee(target!) ? target!.name : 'something unseen'}${got ? '' : ', but it slips free'}.` },
          cue: creationCue(hand, 'grasp', target, !got)
        }))
      )
      if (got) {
        const add: StatusAdd = {
          name: `${hand.name}: Grasp`,
          caster: hand.spell?.caster ?? hand.id,
          targets: [target!.id],
          conditions: ['Grappled'],
          effect: 'held in a giant hand of force (escape DC = the spell save DC)'
        }
        lines.push(await addStatus(t, add))
      }
      break
    }
    case 'crush': {
      const held = t.scene!.tokens.find((x) => x.id === hand.spell!.holding)
      await setPose('grasp')
      lines.push(
        await t.stage.step(async () => ({
          result: `${hand.name} crushes ${held?.name ?? 'what it holds'} (roll 4d6 + spellcasting modifier bludgeoning, +2d6 per slot level above 5th).`,
          log: { kind: 'effect', text: `${hand.name} squeezes ${held && t.canSee(held) ? held.name : 'its prey'}.` },
          cue: creationCue(hand, 'crush', held)
        }))
      )
      break
    }
    case 'interpose': {
      if (hand.spell?.holding) await releaseHeld(t, hand)
      await setPose('palm', null)
      lines.push(
        await t.stage.step(async () => ({
          result: `${hand.name} raises its palm against ${target!.name}: the caster has Half Cover against it through the hand, and its space is Difficult Terrain for the caster's enemies.`,
          log: { kind: 'effect', text: `${hand.name} rises as a shield of force${t.canSee(target!) ? ` against ${target!.name}` : ''}.` },
          cue: creationCue(hand, 'interpose', target)
        }))
      )
      break
    }
    case 'release': {
      lines.push(await releaseHeld(t, hand))
      await setPose('open', null)
      lines.push(await t.stage.step(async () => ({ result: `${hand.name} opens.`, cue: creationCue(hand, 'release') })))
      break
    }
  }
  return lines.filter(Boolean).join(' ')
}

/** The caster's spellcasting modifier (from its sheet), or null. */
function spellMod(t: Table, sheet: Sheet | undefined): number | null {
  const sys = t.sheets.system
  if (!sheet || !sys) return null
  const ab = String(sheet.values.spell_ability ?? '')
  const score = Number(sheet.values[ab])
  if (!ab || !Number.isFinite(score)) return null
  return Math.floor((score - 10) / 2)
}

async function saveForAbility(c: CastCtx, target: Token, ability: Ability): Promise<boolean | undefined> {
  return saveFor({ ...c, e: { ...c.e, save: ability } }, target, 0)
}

/** A creation flies straight to a square (no walking round walls); what it holds comes too. */
async function flyTo(t: Table, hand: Token, dest: string, floor: number): Promise<StepOutcome<string>> {
  const from = hand.cell
  const held = hand.spell?.holding ? t.scene!.tokens.find((x) => x.id === hand.spell!.holding) : undefined
  const moved = await t.scenes.updateToken(hand.id, (x) => ({ ...x, cell: dest, ...floorField(floor) }))
  let heldText = ''
  if (held) {
    const spot = freeSquareNear(t, held, parseCell(dest), floor, [held.id, hand.id], parseCell(held.cell))
    if (spot) {
      const h2 = await t.scenes.updateToken(held.id, (x) => ({ ...x, cell: formatCell(spot), ...floorField(floor) }))
      heldText = ` carrying ${h2.name} to ${h2.cell}`
    }
  }
  const gm = `${hand.name} moves from ${from} to ${dest}${heldText}.`
  const [showFrom, showTo] = [t.canSee(hand), t.canSee(moved)]
  if (!showFrom && !showTo) return { result: gm, secret: true }
  if (floor !== floorOf(hand)) {
    const move = { tokenId: hand.id, from, fromFloor: floorOf(hand), to: dest, toFloor: floor, showFrom, showTo }
    return { result: gm, log: { kind: 'move', text: `${hand.name} glides to ${floorName(t.scene!, floor)}${heldText}.` }, cue: { kind: 'floor', how: 'fly', moves: [move] } }
  }
  return { result: gm, log: { kind: 'move', text: `${hand.name} glides to ${dest}${heldText}.` }, cue: { kind: 'move', tokenId: hand.id, path: [from, dest] } }
}

/** Forceful Hand: push a creature straight away from the hand, the hand following it. */
async function pushAway(t: Table, tok: Token, hand: Token, feet: number): Promise<string> {
  const scene = t.scene!
  const step = scene.grid.feet || 5
  const blockers = wallsRound(t, tok)
  const hc = tokenCentre(hand)
  const tc = tokenCentre(tok)
  const dx = tc.x - hc.x
  const dy = tc.y - hc.y
  const d = Math.hypot(dx, dy) || 1
  const sx = Math.round(dx / d)
  const sy = Math.round(dy / d)
  if (!sx && !sy) return `${tok.name} can't be pushed from here.`
  let cur = parseCell(tok.cell)
  const path = [formatCell(cur)]
  const n = sizeSquares(tok.size as TokenSize)
  for (let moved = 0; moved < feet; moved += step) {
    const next = { col: cur.col + sx, row: cur.row + sy }
    if (next.col < 0 || next.row < 0 || next.col + n > scene.grid.cols || next.row + n > scene.grid.rows) break
    const a0 = { x: cur.col + n / 2, y: cur.row + n / 2 }
    const b0 = { x: next.col + n / 2, y: next.row + n / 2 }
    if (blockers.some((s) => cuts(a0, b0, s))) break
    if (occupants(t, coverAt(tok, next), floorOf(tok), [tok.id, hand.id]).length) break
    cur = next
    path.push(formatCell(cur))
  }
  if (path.length < 2) return `${tok.name} is pinned where it stands (no room to push it).`
  const end = path[path.length - 1]
  const out = await t.stage.step(async () => {
    const moved = await t.scenes.updateToken(tok.id, (x) => ({ ...x, cell: end }))
    const gm = `${moved.name} is shoved ${(path.length - 1) * step} ft to ${end}.`
    if (!t.canSee(moved) && !t.canSeeAt(moved, path[0])) return { result: gm, secret: true }
    return { result: gm, log: { kind: 'move', text: `${moved.name} is hurled back to ${end}.` }, cue: { kind: 'move', tokenId: moved.id, path } }
  })
  const fell = await fallIfOver(t, tok.id)
  if (fell) return `${out}${fell}`
  // The hand follows, ending beside it.
  const spot = freeSquareNear(t, hand, parseCell(path[path.length - 2] ?? path[0]), floorOf(tok), [hand.id, tok.id], parseCell(hand.cell))
  if (spot && formatCell(spot) !== hand.cell) await t.stage.step(() => flyTo(t, t.scenes.findToken(hand.id), formatCell(spot), floorOf(tok)))
  return out
}

/** For the GM's list: who has which lasting look and creation. */
export function creationOf(t: Table, s: Status): Token | undefined {
  return s.creation ? t.scene?.tokens.find((x) => x.id === s.creation) : undefined
}

/** Is a look id one the app knows? (For add_status's look.) */
export function checkLook(ref: string): void {
  if (!parseLook(ref)) throw new TableError(`There is no look "${ref}". Looks: ${Object.keys(LOOK_COLORS).join(', ')} (mirror takes a count: "mirror:3").`)
}

export { isShown }
