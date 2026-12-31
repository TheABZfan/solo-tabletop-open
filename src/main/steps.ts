import { restEidolons, unlockEidolon } from './eidolonService'
import { floorCell, floorOf, hasFloor } from '../shared/floors'
import { noFloor } from './floorRefs'
import { squareSeen } from './fog'
import { FloorChangeShape, FloorLevel, changeFloorStep, planFloorChange, showFloorStep } from './tableFloors'
import { conditionValue, degreeOfSuccess } from '../shared/gameSystems'
import { pf2eTurnEnd } from './pf2eTurns'
import { z } from 'zod'
import { applyHpChange, hpMode, type Token } from '../shared/scene'
import { parseFormula } from '../shared/dice'
import { parseCell } from '../shared/grid'
import { assertFits, type TokenSize } from '../shared/geometry'
import { critStyle, freeAmmo, naturalsCount } from './houseRules'
import { passes } from '../shared/houseRules'
import { giveUpTurn } from './tableCombat'
import { musicForMoment } from './autoMusic'
import { withFlanking } from './flanking'
import { withChallenge } from './challenged'
import type { Table } from './table'
import type { StepOutcome } from './stage'
import type { Join, MoveCue, StageCueInput } from '../shared/stage'
import { isGlass, isOpen, isOpening, motion, nameOf, openingSound } from '../shared/openings'
import { whereIs } from './tableDoors'
import { shiftPath } from '../shared/vehicleRides'
import { marchWaits, type RouteOpts } from '../shared/movement'
import { sideOfFacts } from '../shared/spriteRules'
import type { MoveResult } from './sceneStore'
import { TableError } from './jsonStore'
import { findIn, isShown, playerRuns, type Sheet } from '../shared/sheet'
import { applyHp, cast, highlightKeys, rest as restSheet, slotFor, spend, findResource, findSpell } from '../shared/sheetOps'
import { critDice, findNamedRoll, isRanged, rollSpec, withMode } from '../shared/sheetRolls'
import { rollHitDice } from './sheetActions'
import { PRESETS } from '../shared/effects'
import { findSpellEntry } from '../shared/spellBook'
import { EffectPlayShape, effectStep, type EffectPlay } from './effectsRun'
import { AuraAddShape, AuraMoveShape, addAuraStep, buildAura, endAuraStep, findAura, insideChanges, insideNow, moveAuraStep } from './tableAuras'
import { AreaSchema } from './fog'
import { sceneView } from '../shared/scene'
import { currentView, ViewStepShape, TravelStepShape, checkViewStep, checkTravelStep, runViewStep, runTravelStep } from './places'
import { IdentifyShape, LootInputShape, checkLoot, identifyStep, lootStep } from './tableLoot'
import { AudioStepShapes, AUDIO_STEP_TYPES, checkAudioStep, placedSound, runAudioStep, type AudioStep } from './audioSteps'
import { OracleStepShape, TableStepShape, checkTableStep, gmAskOracle, gmRollTable } from './randomTables'
import { conditionOutcome, sheetVisible } from './tableConditions'
import { StatusAddShape, addStatus, buildStatus, concentrationAfter, endStatusFull, findStatus, freeTargetFull, resolveWho, statusesAtTurn, statusList, type StatusAdd } from './tableStatuses'
import { ABILITIES, UNTIL, whoKey } from '../shared/statuses'
import { coverSkillNote } from './coverSkills'
import { checkTarget, sightReport, spotOf, targetNote } from './tableCover'
import { turnKitReport } from './tableKit'
import { narrationVoice, narrator } from './narrator'
import { SAY_SOUNDS } from './sayShapes'
import { AttackShape, CastSpellShape, DamageShape, SpellActionShape, TeleportShape } from './spellShapes'
import { checkAttack, runAttack } from './tableAttack'
import { facing } from './faceMe'
import { HeldError, firstTime } from './tableDamage'
import { holdForStrikes } from './opportunity'
import { countMove, heldInPlace } from './tableTurn'
import { checkDamage, runDamage } from './tableDamage'
import { castSpell, checkCast, checkSpellAction, planTeleport, spellAction, teleportStep } from './tableSpells'

const Cell = z.string().min(2).describe('A square in A1 notation, e.g. "C4"')
const Ref = z.string().min(1).describe('Token name or id')
const Color = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const ThroughWalls = z
  .boolean()
  .optional()
  .describe('Only for a creature that truly passes walls and closed doors (incorporeal, Etherealness) or climbs over one: it walks the straight line')

export const SafeFrom = z
  .array(z.string().min(1).max(80))
  .max(12)
  .optional()
  .describe('Who makes no opportunity attack as it passes; ["all"]: it Disengaged, or was pushed')

const CritSide = z
  .enum(['party', 'enemy'])
  .optional()
  .describe('Damage of a critical hit: whose hit it is. Give the ordinary dice; the app works out the critical by the book or the house rule')
const Melee = z.boolean().optional().describe('With attacker and target: false for a ranged attack or spell, so the flanking house rule leaves it alone')

/** One step of a GM turn. Every step that the player can see plays on its own, after the one before has finished. */
export const StepSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('move'), token: Ref, to: Cell, via: z.array(Cell).max(50).optional(), through_walls: ThroughWalls, safe_from: SafeFrom }),
  z.object({
    type: z.literal('move_together'),
    moves: z
      .array(z.object({ token: Ref, to: Cell, via: z.array(Cell).max(50).optional(), through_walls: ThroughWalls, safe_from: SafeFrom }))
      .min(2)
      .max(12)
      .describe('Tokens that walk at the same time (a group moving as one); each is a move {token, to, via?}')
  }),
  z.object({
    type: z.literal('roll'),
    formula: z.string().min(1).max(200).optional().describe('Dice, e.g. "1d20+4". Leave out when rolling a check from a sheet'),
    reason: z.string().max(80).optional().describe('e.g. "Bandit attacks Hero"'),
    secret: z.boolean().optional(),
    sheet: z.string().max(64).optional().describe('Roll from this sheet (with check)'),
    check: z.string().max(80).optional().describe('What to roll from the sheet: "Stealth", "Dex save", "Shortbow" (attack), "Shortbow damage"'),
    mode: z.enum(['normal', 'advantage', 'disadvantage']).optional(),
    attacker: Ref.optional().describe('For an attack: who attacks (token or square). With target, the app checks line of sight and cover first'),
    target: Ref.optional().describe('For an attack: who is attacked. Total cover refuses the roll; cover and darkness are noted'),
    ignore_cover: z.boolean().optional().describe('Only when a rule really lets this attack ignore total cover'),
    dc: z.number().int().min(-10).max(99).optional().describe('The DC or AC it is against: the result says success or failure (2e: the degree of success)'),
    crit: CritSide,
    melee: Melee
  }),
  z.object({ type: z.literal('attack'), ...AttackShape }).describe(
    'A weapon attack, start to finish, by any creature but the player: roll, cover, flanking, critical, damage, resistances, HP. It may stop to ask you something'
  ),
  z.object({ type: z.literal('damage'), ...DamageShape }).describe('Damage that is no attack or spell of cast_spell (breath, trap, fall), and any the app left to you: saves, resistances, HP'),
  z.object({
    type: z.literal('hp'),
    token: Ref.optional(),
    sheet: z.string().max(64).optional().describe('A sheet instead of a token (for someone not on the map)'),
    change: z.number().int().describe('Negative for damage, positive for healing'),
    damage_type: z.string().max(30).optional().describe('e.g. "slashing"')
  }),
  z.object({
    type: z.literal('condition'),
    token: Ref.optional(),
    sheet: z.string().max(64).optional(),
    add: z.array(z.string().min(1).max(30)).optional(),
    remove: z.array(z.string().min(1).max(30)).optional(),
    rounds: z.number().int().min(0).max(100000).optional().describe('With add: how long it lasts (rounds); the app ends it'),
    until: z.enum(UNTIL).optional().describe('With add: a short ending, e.g. end_of_target_turn'),
    save: z
      .object({ ability: z.enum(ABILITIES), dc: z.number().int().min(1).max(40), when: z.enum(['start', 'end']).optional(), mode: z.enum(['normal', 'advantage', 'disadvantage']).optional() })
      .optional()
      .describe('With add: a repeating save that ends it (rolled by the app)'),
    source: z.string().max(80).optional().describe('With add: who caused it (its turn clocks rounds)'),
    status: z.string().max(60).optional().describe('With add: name for the tracker (default: the conditions)'),
    save_bonus: z.number().int().min(-20).max(40).optional().describe('Save bonus when the creature has no sheet')
  }),
  z.object({
    type: z.literal('spend'),
    sheet: z.string().min(1).max(64),
    resource: z.string().max(80).optional().describe('Resource name or id, e.g. "Arrows"'),
    slot_level: z.number().int().min(1).max(9).optional().describe('Spend a spell slot of this level'),
    spell: z.string().max(80).optional().describe('Cast this spell from the sheet: spends what it uses and sets concentration'),
    using: z.string().max(80).optional().describe('For spell: "free" (its free uses), "none", or a slot resource id. Default: lowest available'),
    amount: z.number().int().min(-100).max(100).optional().describe('Default 1; negative gives back')
  }),
  z.object({
    type: z.literal('rest'),
    sheet: z.string().min(1).max(64),
    rest: z.string().min(1).max(30).describe('short, long, or dawn (new day)'),
    hit_dice: z.number().int().min(0).max(40).optional().describe('Short rest: hit dice to spend and roll')
  }),
  z.object({ type: z.literal('reveal'), token: Ref }),
  z.object({ type: z.literal('hide'), token: Ref }),
  z.object({ type: z.literal('look'), token: Ref, art: z.string().min(1).max(64).describe('A new sprite') }),
  z.object({
    type: z.literal('path'),
    points: z.array(Cell).min(2).max(50),
    label: z.string().max(60).optional(),
    color: Color.optional(),
    clear: z.boolean().optional().describe('Remove your other paths first')
  }),
  z.object({
    type: z.literal('next_turn'),
    lower_to: z.number().optional().describe('House rule: the creature whose turn it is gives up the whole turn to act on this lower number from the next round')
  }),
  z.object({
    type: z.literal('door'),
    cell: Cell.describe('The square the door or window is on (either side works), or the trapdoor'),
    side: z.enum(['n', 'e', 's', 'w']).optional().describe('Leave out for a trapdoor'),
    open: z.boolean().optional().describe('Default: open it if shut, shut it if open'),
    locked: z.boolean().optional(),
    broken: z.boolean().optional().describe('Smash it: glass broken, door kicked in, bars torn out. false mends it'),
    reveal: z.boolean().optional().describe('A secret door is found: the player now sees it (opening one reveals it too)')
  }),
  z.object({
    type: z.literal('fog'),
    action: z.enum(['reveal', 'hide']),
    mode: z
      .enum(['explored', 'visible', 'forget', 'dark'])
      .optional()
      .describe('reveal: explored (default) or visible (always in sight). hide: forget (default, back to unexplored) or dark (stays black even when seen)'),
    ...AreaSchema.shape
  }),
  z.object({ type: z.literal('effect'), ...EffectPlayShape }),
  z.object({ type: z.literal('aura'), ...AuraAddShape }),
  z.object({ type: z.literal('move_aura'), ...AuraMoveShape }),
  z.object({ type: z.literal('change_floor'), ...FloorChangeShape }),
  z.object({ type: z.literal('show_floor'), floor: FloorLevel.describe('The floor the player looks at (0: the ground floor)') }),
  z.object({ type: z.literal('end_aura'), id: z.string().min(1).max(80).describe('The aura id or name') }),
  z.object({ type: z.literal('status'), ...StatusAddShape }),
  z.object({ type: z.literal('cast_spell'), ...CastSpellShape }),
  z.object({ type: z.literal('teleport'), ...TeleportShape }),
  z.object({ type: z.literal('spell_action'), ...SpellActionShape }),
  z.object({
    type: z.literal('end_status'),
    id: z.string().min(1).max(80).describe('The status id or name'),
    target: z.string().max(80).optional().describe('Free only this creature from it')
  }),
  AudioStepShapes.sound,
  AudioStepShapes.ambience,
  AudioStepShapes.music,
  AudioStepShapes.stop_audio,
  AudioStepShapes.cue,
  ViewStepShape,
  TravelStepShape,
  z.object({ type: z.literal('loot'), ...LootInputShape }),
  z.object({ type: z.literal('identify'), ...IdentifyShape }),
  TableStepShape,
  OracleStepShape,
  z.object({
    type: z.literal('say'),
    text: z.string().min(1).max(600),
    speaker: z.string().max(60).optional().describe('Who is talking; leave out for narration'),
    sounds: SAY_SOUNDS
  })
])
export type Step = z.infer<typeof StepSchema>

function fitsCheck(table: Table, tok: Token, cells: string[]): void {
  const scene = table.scene!
  for (const c of cells) {
    try {
      assertFits(parseCell(c, scene.grid), tok.size as TokenSize, scene.grid, tok.name)
    } catch (err) {
      throw new TableError((err as Error).message)
    }
  }
}

/** Check a step before anything plays, so a bad sequence is refused as a whole. */
export function checkStep(table: Table, step: Step, moved = false): void {
  const scene = table.scene
  const needScene = (): void => {
    if (!scene) throw new TableError('No scene is loaded.')
  }
  switch (step.type) {
    case 'move': {
      needScene()
      const tok = table.scenes.findToken(step.token)
      fitsCheck(table, tok, [...(step.via ?? []), step.to])
      break
    }
    case 'move_together': {
      needScene()
      const seen = new Set<string>()
      for (const m of step.moves) {
        const tok = table.scenes.findToken(m.token)
        if (seen.has(tok.id)) throw new TableError(`${tok.name} is in move_together twice; give each token one move.`)
        seen.add(tok.id)
        fitsCheck(table, tok, [...(m.via ?? []), m.to])
      }
      break
    }
    case 'roll':
      if (step.sheet || step.check) {
        if (!step.sheet || !step.check) throw new TableError('To roll from a sheet, give both sheet and check.')
        const sh = table.sheets.require(step.sheet)
        if (!table.sheets.system) throw new TableError('This campaign has no sheet layout.')
        findNamedRoll(sh, table.sheets.system, step.check)
      } else if (!step.formula) throw new TableError('Give a formula, or a sheet and a check.')
      else parseFormula(step.formula)
      if (!!step.attacker !== !!step.target) throw new TableError('Give both attacker and target (or neither).')
      if (step.attacker && step.target) {
        needScene()
        spotOf(table, step.attacker)
        spotOf(table, step.target)
      }
      break
    case 'attack':
      checkAttack(table, step)
      break
    case 'damage':
      checkDamage(table, step)
      break
    case 'hp': {
      if (step.change === 0) throw new TableError('change is 0; give a negative number for damage or a positive one for healing.')
      const target = hpTarget(table, step)
      if (!target.sheet && !target.token?.hp) {
        throw new TableError(`${target.token!.name} has no HP yet. Set it first with update_token, e.g. hp {"current": 7, "max": 7}, or link a sheet.`)
      }
      break
    }
    case 'condition':
      hpTarget(table, step)
      if (!step.add?.length && !step.remove?.length) throw new TableError('Say which conditions to add or remove.')
      if (conditionStatus(step)) buildStatus(table, conditionStatus(step)!)
      break
    case 'status': {
      const { type: _t, ...add } = step
      buildStatus(table, add)
      break
    }
    case 'end_status':
      findStatus(table, step.id)
      if (step.target) resolveWho(table, step.target)
      break
    case 'spend': {
      const sh = table.sheets.require(step.sheet)
      const n = [step.resource, step.slot_level, step.spell].filter((x) => x !== undefined).length
      if (n !== 1) throw new TableError('Give one of resource, slot_level or spell.')
      if (step.resource) findResource(sh, step.resource)
      if (step.slot_level && !slotFor(sh, step.slot_level)) throw new TableError(`${sh.name} has no level ${step.slot_level} spell slots on the sheet.`)
      if (step.spell) findSpell(sh, step.spell)
      break
    }
    case 'rest': {
      table.sheets.require(step.sheet)
      if (!table.sheets.system?.rests[step.rest]) {
        throw new TableError(`There is no rest "${step.rest}". Rests: ${Object.keys(table.sheets.system?.rests ?? {}).join(', ') || 'none'}.`)
      }
      break
    }
    case 'look':
      if (!table.art.get(step.art)) throw new TableError(`There is no sprite "${step.art}".`)
      table.scenes.findToken(step.token)
      break
    case 'reveal':
    case 'hide':
      needScene()
      table.scenes.findToken(step.token)
      break
    case 'path':
      needScene()
      for (const p of step.points) {
        try {
          parseCell(p, scene!.grid)
        } catch (err) {
          throw new TableError((err as Error).message)
        }
      }
      break
    case 'next_turn': {
      const c = table.combat.current
      if (!c?.active || !c.entries.length) throw new TableError('No combat is running. Start one with initiative_start.')
      break
    }
    case 'say':
      break
    case 'door':
      needScene()
      table.findDoor(step.cell, step.side)
      break
    case 'fog':
      needScene()
      if (!table.fogOn) throw new TableError('Fog of war is off in this scene. Turn it on with set_fog first.')
      break
    case 'effect':
      needScene()
      break
    case 'cast_spell': {
      const { type: _t, ...a } = step
      checkCast(table, a, moved)
      break
    }
    case 'teleport': {
      const { type: _t, ...a } = step
      needScene()
      if (!moved) planTeleport(table, a)
      break
    }
    case 'change_floor':
      needScene()
      planFloorChange(table, step)
      break
    case 'show_floor':
      needScene()
      if (!hasFloor(scene!, step.floor)) throw new TableError(noFloor(scene!, step.floor))
      break
    case 'spell_action': {
      const { type: _t, ...a } = step
      checkSpellAction(table, a)
      break
    }
    case 'aura':
      needScene()
      buildAura(scene!, step)
      break
    case 'move_aura':
    case 'end_aura':
      needScene()
      findAura(scene, step.id)
      break
    case 'view':
      checkViewStep(table, step)
      break
    case 'travel':
      checkTravelStep(table, step)
      break
    case 'loot': {
      const { type: _t, ...loot } = step
      checkLoot(table, loot)
      break
    }
    default:
      break
  }
}

const isAudio = (step: Step): step is Step & AudioStep => (AUDIO_STEP_TYPES as readonly string[]).includes(step.type)

/** Steps after which others may stand elsewhere, or a way may be open. */
export const changesPlaces = (step: Step): boolean => ['move', 'move_together', 'teleport', 'door', 'change_floor', 'cast_spell', 'spell_action'].includes(step.type)

/** checkStep plus the checks that read files (sounds, cue lists, saved effects). */
export async function checkStepFull(table: Table, step: Step, moved = false): Promise<void> {
  checkStep(table, step, moved)
  if (isAudio(step)) await checkAudioStep(table, step)
  if (step.type === 'view' && step.view === 'battlemap' && step.id) {
    const ids = (await table.listScenes()).map((x) => x.id)
    if (!ids.includes(step.id)) throw new TableError(`There is no scene "${step.id}". Scenes: ${ids.join(', ')}.`)
  }
  if (step.type === 'random_table') await checkTableStep(table, step)
  if (step.type === 'oracle' && step.for_player && !table.oracleWait) throw new TableError("The player has no oracle question waiting for you.")
  if (step.type === 'effect') {
    for (const ref of [step.sound, step.hit_sound]) if (ref && ref !== 'none') await table.audio.oneShot(ref)
  }
}

function hpText(t: Token): string {
  if (!t.hp) return ''
  const mode = hpMode(t)
  if (mode === 'bar') return ` (${t.hp.current}/${t.hp.max} HP${t.hp.temp ? `, ${t.hp.temp} temp` : ''})`
  if (mode === 'bloodied' && t.hp.current <= t.hp.max / 2) return ' (bloodied)'
  return ''
}

/**
 * Do one step now (the stage calls this when the step's turn comes). Returns the text for the
 * GM, the line for the table log, and what the window should show.
 */
/** Steps that show nothing on the battlemap: they play on any tab, also while the player is away from the Table tab. */
const ANY_TAB_STEPS = new Set<string>(['say', 'roll', 'spend', 'rest', 'loot', 'identify', 'random_table', 'oracle', ...AUDIO_STEP_TYPES])

/** Whether a step may show something on the battlemap (it then waits while the player is on another tab). */
export function stepOnMap(step: Step): boolean {
  if (ANY_TAB_STEPS.has(step.type)) return false
  // Damage or a condition on a sheet only (someone not on the map) shows on the sheet.
  if ((step.type === 'hp' || step.type === 'condition') && !step.token) return false
  return true
}

const MAP_CUES = new Set(['move', 'moves', 'hp', 'condition', 'reveal', 'hide', 'path', 'turn', 'effect', 'door', 'fog', 'aura', 'teleport', 'creation', 'floor', 'show_floor'])

/** Do one step. A step that happens on the battlemap brings the battlemap back if a card or map is on show. */
/** Steps that throw dice more than once (a table and the tables it links to): they play as several stage steps. */
const MULTI = ['random_table', 'oracle', 'cast_spell', 'spell_action', 'attack', 'damage'] as const
type MultiStep = Extract<Step, { type: (typeof MULTI)[number] }>
export function isMultiStep(step: Step): step is MultiStep {
  return (MULTI as readonly string[]).includes(step.type)
}

/** `next` follows the damage of what `step` plays: its number shows as the blow lands, several as one. */
export const strikesInto = (step: Step, next: Step | undefined): Join | undefined =>
  // A creature's own signature move brings it in, changes its shape or takes it away at its height.
  step.type === 'effect' && !!step.preset && !PRESETS[step.preset.trim().toLowerCase()] && (next?.type === 'reveal' || next?.type === 'hide' || next?.type === 'look')
    ? 'blow'
    : next?.type === 'hp' && !!next.token && (step.type === 'effect' || step.type === 'cast_spell' || step.type === 'attack' || (step.type === 'hp' && !!step.token)) ? 'blow' : undefined

/** Play a multi-throw step inside the current stage section. */
export function runMultiStep(table: Table, step: MultiStep, join?: Join): Promise<string> {
  if (step.type === 'cast_spell') {
    const { type: _t, ...a } = step
    return castSpell(table, a, join)
  }
  if (step.type === 'spell_action') {
    const { type: _t, ...a } = step
    return spellAction(table, a)
  }
  if (step.type === 'attack') return runAttack(table, step, join)
  if (step.type === 'damage') return runDamage(table, step)
  if (step.type === 'random_table') return gmRollTable(table, step.table, { reveal: step.reveal, modifier: step.modifier, times: step.times, season: step.season })
  return gmAskOracle(table, step.question, step.likelihood, { secret: step.secret, forPlayer: step.for_player })
}

/** "A", "A and B", "A, B and C". */
const listNames = (names: string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/** One GM move: the token goes there now; returns what the window shows (only what the player can see). */
async function moveOutcome(
  table: Table,
  token: string,
  to: string,
  waypoints: string[],
  route: Omit<RouteOpts, 'rule'> = {},
  walked?: (r: MoveResult) => void
): Promise<StepOutcome<string>> {
  const auraBefore = table.scene ? insideNow(table.scene) : new Map()
  // Round walls, through open doors only, never through a foe or onto anyone (movement.ts).
  const r = await table.scenes.moveToken(token, [...waypoints, to], {
    rule: table.rule,
    route: { sideOf: (id) => sideOfFacts(table.spriteFacts(id)), ...route }
  })
  walked?.(r)
  const route_ = r.turns.join(' → ')
  const shownRiders = r.riders.filter((x) => !x.token.hidden)
  const carrying = shownRiders.length ? `, carrying ${listNames(shownRiders.map((x) => x.token.name))}` : ''
  const text = `${r.token.name} moves ${route_} (${r.feet} ft${carrying}).`
  const via = r.turns.length > 2 ? ` via ${r.turns.slice(1, -1).join(', ')}` : ''
  const auraLines = table.scene ? insideChanges(table.scene, auraBefore, insideNow(table.scene)) : []
  const how = route.throughWalls
    ? ' It passed through walls (through_walls).'
    : `${r.rerouted ? ' Walls, doors or creatures were in the straight way, so it went round them by that route.' : ''}${
        r.squeezed ? ` It only fits by squeezing (a space one size smaller): half speed, attacks against it have advantage, its attacks have disadvantage.` : ''
      }`
  const aboardNote = r.riders.length ? ` ${listNames(r.riders.map((x) => x.token.name))} rode along (now ${r.riders.map((x) => `${x.token.name} ${x.token.cell}`).join(', ')}).` : ''
  const gm = `Moved ${r.token.name} from ${r.from} to ${r.to}${via} (${r.feet} ft).${aboardNote}${how}${auraLines.length ? ` ${auraLines.join(' ')}` : ''}`
  if (r.token.hidden) return { result: `${gm} (hidden from the player)`, secret: true }
  const viewers = [r, ...r.riders].filter((x) => table.isViewer(x.token)).map((x) => ({ tokenId: x.token.id, path: x.path }))
  if (viewers.length) await table.explore(viewers)
  // A vehicle and everyone aboard walk together, each from its own place on it.
  const withRiders = (cue: MoveCue): StageCueInput => {
    if (!shownRiders.length) return { kind: 'move', ...cue }
    const start = parseCell(r.path[0])
    const moves: MoveCue[] = [cue]
    for (const x of shownRiders) {
      const at = parseCell(x.path[0])
      const dc = at.col - start.col
      const dr = at.row - start.row
      const shift = (p: string[]): string[] => shiftPath(p, dc, dr)
      const m: MoveCue = { tokenId: x.token.id, path: shift(cue.path) }
      if (cue.runs) {
        m.runs = cue.runs.map(shift)
        m.enter = cue.enter
        m.leave = cue.leave
        const view = sceneView({ ...table.scene!, tokens: [{ ...x.token, cell: m.runs[0][0] }] }, table.notes.revealed(), (id) => table.linkedState(id)).tokens[0]
        if (view) m.token = view
      }
      moves.push(m)
    }
    return { kind: 'moves', moves }
  }
  if (!table.fogOn || table.isViewer(r.token) || r.token.owner === 'player' || r.riders.some((x) => table.isViewer(x.token))) {
    return { result: gm, log: { kind: 'move', text }, cue: withRiders({ tokenId: r.token.id, path: r.path }) }
  }
  // With fog: show only the stretches the player can see.
  const shared = table.sightNow()
  const seen = r.path.map((sq) => table.canSeeAt(r.token, sq, r.token.light ? table.sightNow(new Map([[r.token.id, sq]])) : shared))
  const runs: string[][] = []
  r.path.forEach((sq, i) => {
    if (!seen[i]) return
    if (i > 0 && seen[i - 1]) runs[runs.length - 1].push(sq)
    else runs.push([sq])
  })
  if (!runs.length) return { result: `${gm} (out of the player's sight)`, secret: true }
  const enter = !seen[0]
  const leave = !seen[seen.length - 1]
  if (!enter && !leave && runs.length === 1) {
    return { result: gm, log: { kind: 'move', text }, cue: withRiders({ tokenId: r.token.id, path: r.path }) }
  }
  const shown = runs.flat()
  const seenText = `${r.token.name} ${enter ? 'comes into view' : 'moves'}${shown.length > 1 || !enter ? ` ${shown.join(' → ')}` : ` at ${shown[0]}`}${leave ? ' and passes out of sight' : ''}.`
  const view = sceneView({ ...table.scene!, tokens: [{ ...r.token, cell: runs[0][0] }] }, table.notes.revealed(), (id) => table.linkedState(id)).tokens[0]
  return {
    result: `${gm} The player saw it on ${shown.join(', ')}.`,
    log: { kind: 'move', text: seenText },
    cue: withRiders({ tokenId: r.token.id, path: shown, runs, token: view, enter, leave })
  }
}

export async function runStep(table: Table, step: Step, cueId: string): Promise<StepOutcome<string>> {
  const out = await runStepInner(table, step, cueId)
  const kind = out.cue?.kind
  if (kind && MAP_CUES.has(kind) && currentView(table).kind !== 'battlemap') {
    await table.campaign.update((c) => ({ next: { ...c, view: { kind: 'battlemap' } }, result: null }))
    table.emit('change')
  }
  return out
}

async function runStepInner(table: Table, step: Step, cueId: string): Promise<StepOutcome<string>> {
  switch (step.type) {
    case 'move': {
      const held = step.through_walls ? null : heldInPlace(table, table.scenes.findToken(step.token))
      if (held) throw new HeldError(held)
      holdForStrikes(table, [step])
      const before = table.scene
      // Their own walk, finished by the GM after a blow on the way, counts against their feet.
      return moveOutcome(table, step.token, step.to, step.via ?? [], { throughWalls: !!step.through_walls }, (r) => {
        if (r.token.owner === 'player') countMove(table, before, r)
      })
    }
    case 'move_together': {
      // Every token goes now, one after another in the order given (so the log reads in that order); the
      // window then walks them all at the same time. The step is done when the last has arrived. The first
      // listed leads: each route counts where those before it ended, and the ones behind wait their turn
      // where the way narrows (single file), so nobody walks through anybody.
      holdForStrikes(table, step.moves)
      const group = new Set(step.moves.map((m) => table.scenes.findToken(m.token).id))
      const taken: { cell: string; size: string; floor?: number }[] = []
      const walks: { path: string[]; size: string }[] = []
      const moved = new Set<string>()
      const outs: StepOutcome<string>[] = []
      for (const m of step.moves) {
        // Those of the group who haven't gone yet will leave their squares, so they aren't in the way.
        const ignore = new Set([...group].filter((id) => !moved.has(id)))
        outs.push(
          await moveOutcome(table, m.token, m.to, m.via ?? [], { throughWalls: !!m.through_walls, ignore, taken: taken.filter((x) => floorOf(x) === floorOf(table.scenes.findToken(m.token))) }, (r) => {
            taken.push({ cell: r.to, size: r.token.size, floor: r.token.floor })
            walks.push({ path: r.path, size: r.token.size })
            moved.add(r.token.id)
          })
        )
      }
      const waits = marchWaits(walks)
      const result = outs.map((o) => o.result).join(' ')
      const shown = outs.filter((o) => !o.secret)
      if (!shown.length) return { result, secret: true }
      const moves: MoveCue[] = []
      outs.forEach((o, i) => {
        if (o.secret || !o.cue) return
        const wait = waits[i] ? waits[i] * 200 : 0
        // A vehicle with riders: they all set off together (and wait together).
        const ms: MoveCue[] = o.cue.kind === 'move' ? [(({ kind: _k, ...m }) => m)(o.cue)] : o.cue.kind === 'moves' ? o.cue.moves : []
        for (const m of ms) moves.push(wait ? { ...m, wait } : m)
      })
      return {
        result,
        log: { kind: 'move', text: shown.map((o) => o.log!.text).join(' ') },
        cue: { kind: 'moves', moves }
      }
    }
    case 'roll': {
      let formula = step.formula ?? ''
      let reason = step.reason
      let ammoNote = ''
      let ranged = step.melee === false
      if (step.sheet && step.check) {
        const sh = table.sheets.require(step.sheet)
        const sys = table.sheets.system!
        const what = findNamedRoll(sh, sys, step.check)
        const spec = rollSpec(sh, sys, what, { crit: step.crit ? critStyle(table, step.crit) : null })
        if (what.kind === 'attack') ranged ||= isRanged(findIn(sh.actions, what.id))
        if (what.kind === 'spellAttack') ranged ||= !/^touch/i.test(findIn(sh.spells, what.id)?.range ?? '')
        formula = withMode(spec.formula, step.mode)
        reason = reason ?? `${sh.name}: ${spec.label}${step.mode && step.mode !== 'normal' ? ` with ${step.mode}` : ''}`
        const ammo = spec.ammo ? findIn(sh.resources, spec.ammo) : undefined
        if (spec.ammo && !(ammo && freeAmmo(table, ammo.name))) {
          try {
            const ch = await table.sheets.update(sh.id, (s) => spend(s, spec.ammo!, 1).sheet)
            const r = ch.after.resources.find((x) => ch.before.resources.some((b) => b.id === x.id && b.current !== x.current))
            if (r) ammoNote = ` (${r.name}: ${r.current}/${r.max} left)`
          } catch {
            // no such ammunition on the sheet any more
          }
        }
      } else {
        if (step.crit) {
          formula = critDice(formula, critStyle(table, step.crit))
          if (!/crit/i.test(reason ?? '')) reason = `${reason ?? 'Damage'} (critical)`
        }
        if (step.mode) formula = withMode(formula, step.mode)
      }
      // An attack at a creature: refused behind total cover; cover and darkness are told to the GM.
      const line = step.attacker && step.target ? checkTarget(table, step.attacker, step.target, step.ignore_cover) : null
      const aim = targetNote(line, null, coverSkillNote(table, line?.from.token))
      let cancelled = false
      const [striker, struck] = step.attacker && step.target && /^\s*[12]?d20\b/i.test(formula) ? [spotOf(table, step.attacker).token, spotOf(table, step.target).token] : []
      const faces = striker && struck ? facing(table, striker, struck) : null
      if (faces && firstTime(table, `face-me-roll:${striker!.id}:${table.combat.current?.round ?? 0}`)) {
        throw new HeldError(`${striker!.name} is challenged by ${faces.eidolon.name}, who strikes it before it attacks anyone else (Face Me). Send this as an \`attack\` step (or \`cast_spell\`) and the app plays the strike. Nothing was rolled.`)
      }
      if (step.attacker && step.target && step.mode !== 'normal') {
        const f = withChallenge(table, formula, spotOf(table, step.attacker).token, spotOf(table, step.target).token)
        formula = f.formula
        cancelled = f.cancelled
        if (f.note) reason = `${reason ?? 'Attack'} (${f.note})`
      }
      if (step.attacker && step.target && !ranged) {
        // House rule: an ally on the far side of the target helps a melee attack.
        const f = withFlanking(table, formula, spotOf(table, step.attacker).token, spotOf(table, step.target).token, cancelled)
        formula = f.formula
        if (f.note) reason = `${reason ?? 'Attack'} (${f.note})`
      }
      const by = step.attacker ? spotOf(table, step.attacker).token : undefined
      const [r] = await table.roll([{ formula, reason, ...(by && table.canSee(by) ? { by: by.name } : {}) }], 'gm', step.secret ?? false, { cueId })
      const vs = step.dc !== undefined ? ` ${againstDc(table, r, step.dc)}` : ''
      if (r.secret) return { result: `Secret roll${r.reason ? ` (${r.reason})` : ''}: ${r.breakdown}${vs}${ammoNote}${aim}`, secret: true }
      const text = r.reason ? `${r.reason}: ${r.breakdown}${vs}` : `GM rolls ${r.breakdown}${vs}`
      return {
        result: `Rolled${r.reason ? ` (${r.reason})` : ''}: ${r.breakdown}${vs}${ammoNote}${aim}`,
        log: { kind: 'roll', text },
        awaitsAck: true,
        logAfterAck: true,
        banner: `${r.reason ? `${r.reason}: ` : ''}rolling ${r.formula}…`
      }
    }
    case 'hp': {
      const target = hpTarget(table, step)
      if (target.sheet) return sheetHpStep(table, target.sheet, target.token, step.change, step.damage_type)
      const before = target.token!
      if (!before.hp) throw new TableError(`${before.name} has no HP yet.`)
      const t = await table.scenes.updateToken(before.id, (tok) => ({ ...tok, hp: applyHpChange(tok.hp!, step.change) }))
      const unseenHp = !table.canSee(t)
      const amount = Math.abs(step.change)
      const kind = step.damage_type ? ` ${step.damage_type}` : ''
      const text =
        step.change < 0
          ? `${t.name} takes ${amount}${kind} damage${hpText(t)}.`
          : `${t.name} regains ${amount} HP${hpText(t)}.`
      const gm = `${text.replace(/\.$/, '')}${hpMode(t) === 'bar' ? '' : ` [now ${t.hp!.current}/${t.hp!.max} HP, hidden from the player]`}.`
      const after = concentrationAfter(table, { token: t.id, name: t.name }, { damage: step.change, hp: t.hp!.current })
      if (unseenHp) return { result: `${gm} (${t.hidden ? 'token hidden' : "out of the player's sight"})`, secret: true, after }
      return {
        result: gm,
        log: { kind: 'hp', text },
        cue: { kind: 'hp', tokenId: t.id, change: step.change, label: step.damage_type },
        after
      }
    }
    case 'condition': {
      // Conditions with a duration or a save become a status the app looks after.
      const asStatus = conditionStatus(step)
      if (asStatus) {
        const gm = await addStatus(table, asStatus)
        const rm = step.remove?.length ? (await conditionOutcome(table, hpTarget(table, step), [], step.remove)).result : ''
        return { result: `${gm}${rm ? ` ${rm}` : ''}`, secret: true }
      }
      const target = hpTarget(table, step)
      const out = await conditionOutcome(table, target, step.add ?? [], step.remove ?? [])
      const who = { ...(target.token ? { token: target.token.id } : {}), ...(target.sheet ? { sheet: target.sheet.id } : {}), name: target.token?.name ?? target.sheet!.name }
      const after = out.added.length ? concentrationAfter(table, who, { conditions: out.added }) : undefined
      const { added: _a, removed: _r, now: _n, ...rest } = out
      return after ? { ...rest, after } : rest
    }
    case 'reveal': {
      const was = table.scenes.findToken(step.token)
      const t = await table.scenes.updateToken(step.token, (tok) => ({ ...tok, hidden: false }))
      if (!was.hidden) return { result: `${t.name} was already visible.`, secret: true }
      if (!table.canSee(t)) return { result: `${t.name} is no longer hidden, but is out of the player's sight at ${t.cell}, so they don't see it yet.`, secret: true }
      const text = `${t.name} appears at ${t.cell}.`
      return { result: text, log: { kind: 'reveal', text }, cue: { kind: 'reveal', tokenId: t.id } }
    }
    case 'hide': {
      const was = table.scenes.findToken(step.token)
      if (was.hidden) return { result: `${was.name} was already hidden.`, secret: true }
      const wasSeen = table.canSee(was)
      // Tell the window first, so it can fade the token out instead of dropping it.
      const t = await table.scenes.updateToken(step.token, (tok) => ({ ...tok, hidden: true }))
      const text = `${t.name} disappears from view.`
      if (!wasSeen) return { result: `${t.name} is now hidden from the player.`, secret: true }
      return {
        result: `${t.name} is now hidden from the player.`,
        log: { kind: 'hide', text },
        cue: { kind: 'hide', tokenId: t.id, cell: was.cell, size: was.size, color: was.color, name: was.name }
      }
    }
    case 'look': {
      const t = await table.scenes.updateToken(step.token, (tok) => ({ ...tok, art: step.art.toLowerCase() }))
      const result = `${t.name} now wears that sprite.`
      return table.canSee(t) ? { result, log: { kind: 'reveal', text: `${t.name} changes shape.` } } : { result, secret: true }
    }
    case 'path': {
      if (step.clear) table.clearPaths()
      const p = table.showPath(step.points, { label: step.label, color: step.color })
      const text = `${step.label ? `${step.label}: ` : 'Path '}${p.points.join(' → ')} (${p.total} ft).`
      return { result: `Showing ${p.points.join(' → ')}: ${p.legs.join(' + ')} = ${p.total} ft.`, log: { kind: 'path', text }, cue: { kind: 'path', pathId: p.id } }
    }
    case 'next_turn': {
      // House rule: it gives its turn up and moves down the order.
      const down = step.lower_to !== undefined ? await giveUpTurn(table, step.lower_to) : null
      const before = table.combat.current
      const prev = before?.entries[before.turn]
      // The turn that ends: its saves and short effects first, one at a time.
      const ending = before?.active ? await statusesAtTurn(table, 'end', before) : []
      // 2e: Frightened drops by 1, persistent damage is due.
      const pfEnd = before?.active && table.family() === 'pf2e' ? await pf2eTurnEnd(table, before) : { all: [], visible: [] }
      ending.push(...pfEnd.all)
      const c = await table.initiativeNext(false)
      // Then the new turn starts (durations count down, saves, reminders).
      const after = async (): Promise<string | undefined> => {
        const lines = await statusesAtTurn(table, 'start', table.combat.current ?? c)
        return lines.length ? lines.join(' ') : undefined
      }
      const now = c.entries[c.turn]
      const gaveUp = down ? `${down.name} gives up the turn to act on ${step.lower_to} from the next round. ` : ''
      const round = c.round !== before?.round ? `Round ${c.round}. ` : ''
      const back = c.refilled.all.length ? ` ${c.refilled.all.join(' ')}` : ''
      // A creature the GM runs: what it can see and target from where it stands.
      const tok = now.tokenId ? table.scene?.tokens.find((x) => x.id === now.tokenId) : undefined
      const sight = tok && tok.owner !== 'player' ? sightReport(table, tok) : ''
      // Its whole kit (attacks, spells it can still cast, features, resources, items, tactics) and the reactions
      // the GM's other creatures have ready, so every option is weighed before it acts.
      const kit = turnKitReport(table, table.combat.current ?? c)
      // A body in the order costs everyone a turn change each round.
      const hp = tok ? table.tokenState(tok).hp : undefined
      const kin = tok ? table.linkedSheet(tok)?.kind : undefined
      const party = kin === 'pc' || kin === 'companion'
      const zero = !hp || hp.current > 0 ? '' : party ? ` It is at 0 HP${table.family() === 'pf2e' ? ': a recovery check is due if it is dying' : ': a death save is due unless it is stable'}.` : ` It is at 0 HP: if it is dead, take it out of the order with initiative_set {entry: "${now.id}", remove: true}, which goes on to the next turn.`
      const gm = `${gaveUp}${ending.length ? `${ending.join(' ')} ` : ''}${round}Now it's ${now.name}'s turn${now.hidden ? ' (hidden from the player)' : ''}.${zero}${back}${sight ? `\n${sight}` : ''}${kit ? `\n${kit}` : ''}`
      if (now.hidden && prev?.hidden) return { result: gm, secret: true, after }
      const shownBack = c.refilled.visible.length ? ` ${c.refilled.visible.map((l) => l.replace(/^Start of [^:]*: /, '')).join(' ')}` : ''
      const endShown = pfEnd.visible.length ? `${pfEnd.visible.join(' ')} ` : ''
      const downShown = down && !down.hidden ? gaveUp : ''
      const text = now.hidden ? `${downShown}${endShown}${round}Next turn.` : `${downShown}${endShown}${round}${now.name}'s turn.${shownBack}`
      return { result: gm, log: { kind: 'turn', text }, cue: { kind: 'turn', name: now.hidden ? null : now.name, round: c.round }, after }
    }
    case 'say': {
      const text = step.speaker ? `${step.speaker}: "${step.text}"` : step.text
      // The narrator voice reads every say line, narration and characters' lines alike (without the speaker's name).
      const voice = narrationVoice(table, step)
      if (voice) narrator.prepare(voice)
      return { result: `Said: ${text}`, log: { kind: 'say', text }, cue: { kind: 'say', text: step.text, speaker: step.speaker, ...(voice ? { voice } : {}) } }
    }
    case 'door':
      return doorStep(table, step)
    case 'fog':
      return fogStep(table, step)
    case 'effect': {
      const { type: _t, ...play } = step
      return effectStep(table, play)
    }
    case 'teleport': {
      const { type: _t, ...a } = step
      return teleportStep(table, a)
    }
    case 'change_floor':
      return changeFloorStep(table, step)
    case 'show_floor':
      return showFloorStep(table, step.floor)
    case 'aura': {
      const { type: _t, ...add } = step
      return addAuraStep(table, add)
    }
    case 'move_aura': {
      const { type: _t, ...mv } = step
      return moveAuraStep(table, mv)
    }
    case 'end_aura':
      return endAuraStep(table, step.id)
    case 'status': {
      const { type: _t, ...add } = step
      return { result: await addStatus(table, add), secret: true }
    }
    case 'end_status': {
      const s = findStatus(table, step.id)
      if (step.target) {
        const w = resolveWho(table, step.target)
        const tg = s.targets.find((x) => x.token === w.token || (x.sheet && x.sheet === w.sheet) || x.name.toLowerCase() === w.name.toLowerCase())
        if (!tg) throw new TableError(`${w.name} is not under ${s.name}.`)
        return { result: await freeTargetFull(table, s.id, whoKey(tg), 'you ended it for them'), secret: true }
      }
      return { result: await endStatusFull(table, s.id, 'you ended it'), secret: true }
    }
    case 'spend':
      return spendStep(table, step)
    case 'rest':
      return restStep(table, step)
    case 'view':
      return runViewStep(table, step)
    case 'travel':
      return runTravelStep(table, step)
    case 'loot': {
      const { type: _t, ...loot } = step
      return lootStep(table, loot)
    }
    case 'identify': {
      const { type: _t, ...id } = step
      return identifyStep(table, id)
    }
    default:
      if (isAudio(step)) return runAudioStep(table, step)
      throw new TableError(`Unknown step type.`)
  }
}

/** A condition step with a duration, a save or a source becomes a status. */
function conditionStatus(step: Extract<Step, { type: 'condition' }>): StatusAdd | null {
  if (!step.add?.length) return null
  if (step.rounds === undefined && !step.until && !step.save && !step.source && !step.status) return null
  const target = step.token ?? step.sheet!
  return {
    name: step.status ?? step.add.join(', '),
    caster: step.source,
    targets: [step.save_bonus !== undefined ? { target, save_bonus: step.save_bonus } : target],
    conditions: step.add,
    rounds: step.rounds,
    until: step.until,
    save: step.save
  }
}

type Target = { token?: Token; sheet?: Sheet }

/** The token and/or sheet an hp or condition step is about. */
function hpTarget(table: Table, step: { token?: string; sheet?: string }): Target {
  if (!step.token && !step.sheet) throw new TableError('Give a token or a sheet.')
  if (step.sheet) {
    const sheet = table.sheets.require(step.sheet)
    const token = table.scene?.tokens.find((t) => t.sheet?.toLowerCase() === sheet.id.toLowerCase())
    return { sheet, token }
  }
  if (!table.scene) throw new TableError('No scene is loaded.')
  const token = table.scenes.findToken(step.token!)
  const sheet = table.linkedSheet(token)
  if (token.sheet && !sheet) {
    throw new TableError(`${token.name} is linked to sheet "${token.sheet}", which doesn't exist. Create it, or unlink the token with update_token sheet: "".`)
  }
  return { token, sheet }
}


function sheetHpText(sheet: Sheet, token: Token | undefined): string {
  const mode = isShown(sheet) ? 'bar' : token ? hpMode(token) : 'none'
  if (mode === 'bar') return ` (${sheet.hp.current}/${sheet.hp.max} HP${sheet.hp.temp ? `, ${sheet.hp.temp} temp` : ''})`
  if (mode === 'bloodied' && sheet.hp.current <= sheet.hp.max / 2) return ' (bloodied)'
  return ''
}

/** For the GM: what 0 HP means for one of the party, or for what is left of a blow on somebody already down. */
function atZero(table: Table, s: Sheet, was: Sheet['hp'], change: number): string {
  if (change >= 0 || s.hp.current > 0 || (s.kind !== 'pc' && s.kind !== 'companion') || s.eidolon) return ''
  if (table.family() === 'pf2e') {
    const up = (n: number): string => `dying ${n}${n < 4 ? ` (${n + 1} from a critical hit)` : ''}`
    const wounded = conditionValue(s.conditions, 'Wounded')
    if (was.current > 0) return ` (${s.name} is down: Unconscious and ${up(1 + wounded)}${wounded ? `, wounded ${wounded} counted` : ''}.)`
    return ` (${s.name} was dying already: ${up(Math.max(1, conditionValue(s.conditions, 'Dying')) + 1)}.)`
  }
  const left = -change - was.current - (was.temp ?? 0)
  if (left >= s.hp.max) return ` (The ${left} damage left over is as much as ${s.name}'s whole HP: that kills outright.)`
  if (was.current > 0) return ` (${s.name} is down: Unconscious, with a death save at the start of each turn.)`
  return ` (${s.name} was at 0 HP already: a failed death save, two from a critical hit.)`
}

async function sheetHpStep(table: Table, sheet: Sheet, token: Token | undefined, change: number, damageType?: string): Promise<StepOutcome<string>> {
  let dc: number | undefined
  const was = sheet.hp
  const ch = await table.sheets.update(sheet.id, (s) => {
    const r = applyHp(s, change, table.sheets.system, damageType)
    dc = r.concentrationDc
    return r.sheet
  })
  const after = ch.after
  if (dc && playerRuns(after)) table.sheets.concentrationChecks.set(after.id, dc)
  const amount = Math.abs(change)
  const name = token?.name ?? after.name
  const shown = sheetHpText(after, token)
  const text = change < 0 ? `${name} takes ${amount}${damageType ? ` ${damageType}` : ''} damage${shown}.` : `${name} regains ${amount} HP${shown}.`
  const exact = `[now ${after.hp.current}/${after.hp.max} HP${after.hp.temp ? `, ${after.hp.temp} temp` : ''}]`
  const conc = dc
    ? ` ${after.name} is concentrating on ${after.concentration}: Constitution save DC ${dc}${playerRuns(after) ? ' (the player has a button for it)' : ''}.`
    : ''
  const gm = `${text.replace(/\.$/, '')} ${exact}.${playerRuns(after) ? conc : ''}${atZero(table, after, was, change)}`
  const then = concentrationAfter(table, { ...(token ? { token: token.id } : {}), sheet: after.id, name }, { damage: change, hp: after.hp.current })
  if (!sheetVisible(table, after, token)) return { result: `${gm} (hidden from the player)`, secret: true, after: then }
  if (token && table.canSee(token)) {
    return { result: gm, log: { kind: 'hp', text }, cue: { kind: 'hp', tokenId: token.id, change, label: damageType }, after: then }
  }
  return { result: gm, log: { kind: 'hp', text }, cue: { kind: 'sheet', sheetId: after.id, keys: ['hp'], text }, after: then }
}


async function spendStep(table: Table, step: Extract<Step, { type: 'spend' }>): Promise<StepOutcome<string>> {
  const sheet = table.sheets.require(step.sheet)
  let text = ''
  const ch = await table.sheets.update(sheet.id, (s) => {
    if (step.spell) {
      const using = step.using === undefined ? undefined : step.using === 'none' ? null : step.using
      const r = cast(s, step.spell, using)
      text = r.text
      return r.sheet
    }
    const ref = step.resource ?? slotFor(s, step.slot_level!)!.id
    const r = spend(s, ref, step.amount ?? 1)
    text = r.text
    return r.sheet
  })
  if (!isShown(ch.after)) return { result: `${text} (sheet hidden from the player)`, secret: true }
  return { result: text, log: { kind: 'sheet', text }, cue: { kind: 'sheet', sheetId: ch.after.id, keys: highlightKeys(ch.patches), text } }
}

async function restStep(table: Table, step: Extract<Step, { type: 'rest' }>): Promise<StepOutcome<string>> {
  const sheet = table.sheets.require(step.sheet)
  const sys = table.sheets.system!
  const shown = isShown(sheet)
  let healing = { healed: 0, spent: {} as Record<string, number>, text: '' }
  if (sys.rests[step.rest]?.hitDice && step.hit_dice) {
    const counts: Record<string, number> = {}
    let left = step.hit_dice
    for (const r of sheet.resources.filter((x) => x.kind === 'hitdie' && x.current > 0)) {
      const n = Math.min(left, r.current)
      if (n > 0) counts[r.id] = n
      left -= n
    }
    healing = await rollHitDice(table, sheet, counts, 'gm', !shown)
  }
  let text = ''
  const ch = await table.sheets.update(sheet.id, (s) => {
    const r = restSheet(s, sys, step.rest, { healed: healing.healed, spentDice: healing.spent })
    text = r.text
    return r.sheet
  })
  table.sheets.concentrationChecks.delete(sheet.id)
  // A Summoner's rest is its Eidolon's too (one rested by itself opens its aspects all the same).
  const eid = await restEidolons(table, sheet.id, step.rest)
  if (sheet.eidolon && sys.rests[step.rest]?.hpToMax) await unlockEidolon(table, sheet.id, true)
  if (eid.lines.length) text = `${text} ${eid.lines.join('; ')}.`
  // A night's sleep has its own music (the companions' nights that follow find it playing).
  const music = shown && (step.rest === 'long' || step.rest === 'night') ? await musicForMoment(table, 'rest: night') : ''
  if (music) table.emit('change')
  const gm = `${text}${healing.text ? ` Hit dice: ${healing.text}.` : ''}${music ? ` Sound: ${music}.` : ''}`
  if (!shown) return { result: `${gm} (sheet hidden from the player)`, secret: true }
  return { result: gm, log: { kind: 'sheet', text }, cue: { kind: 'sheet', sheetId: ch.after.id, keys: highlightKeys(ch.patches), text } }
}

async function doorStep(table: Table, step: Extract<Step, { type: 'door' }>): Promise<StepOutcome<string>> {
  const { door, floor } = table.findDoor(step.cell, step.side)
  const now = table.sightNow()
  const scene = table.scene!
  const seen =
    !now ||
    table.doorSquares(door).some((c) => c.col >= 0 && c.row >= 0 && c.col < scene.grid.cols && c.row < scene.grid.rows && squareSeen(now, scene.grid, c, floor))
  // Only (un)locking, revealing or breaking leaves the door as it is; otherwise the default is to open or close it.
  const open = step.open ?? (step.locked !== undefined || step.reveal !== undefined || step.broken !== undefined ? undefined : !isOpen(door))
  const side = isOpening(door) ? door.side : undefined
  const r = await table.setDoor(`${door.cell}@${floor}`, side, {
    ...(open !== undefined ? { open } : {}),
    ...(step.locked !== undefined ? { locked: step.locked } : {}),
    ...(step.broken !== undefined ? { broken: step.broken } : {}),
    ...(step.reveal !== undefined ? { reveal: step.reveal } : {})
  })
  const name = nameOf(door)
  const [was, is] = [isOpen(door), isOpen(r.door)]
  const broke = !!r.door.broken && !door.broken
  const where = whereIs(door, floor)
  const secret = r.door.type === 'door' && r.door.secret
  const lock = r.door.locked ? ' It is locked.' : step.locked === false ? ' It is unlocked.' : ''
  const found = r.revealed ? ' The secret door is found: the player can see it now.' : secret ? ' It is still secret (the player sees wall).' : ''
  const gm = r.changed ? `${broke ? 'Broke' : is !== was ? (is ? 'Opened' : 'Closed') : 'Changed'} ${where}.${lock}${found}` : `${where} was already like that.`
  const cue = (sound: string): StageCueInput => ({ kind: 'door', ...(floor ? { floor } : {}), cell: door.cell, ...(side ? { side } : {}), open: is, sound })
  const sound = openingSound(door, broke ? 'break' : is ? 'open' : 'shut')
  if (r.revealed && seen) {
    const text = is !== was ? `A hidden ${name} at ${door.cell} ${broke ? 'is smashed in' : motion(door, true)}.` : `A hidden ${name} is found at ${door.cell}.`
    return { result: gm, log: { kind: 'door', text }, cue: cue(sound) }
  }
  // Unlocked where the player can see it: the lock turns (and then the door opens, if it does).
  const unlocked = r.changed && step.locked === false && !!door.locked && seen && !secret
  if (unlocked && is === was) {
    const click = await placedSound(table, 'unlock', door.cell).catch(() => null)
    if (click) {
      const { seconds: _s, ...play } = click
      return { result: gm, log: { kind: 'door', text: `A lock turns in the ${name} at ${door.cell}.` }, cue: { kind: 'sound', sounds: [play], ms: 700 } }
    }
  }
  if (!r.changed || (is === was && !broke) || !seen || secret) return { result: `${gm}${seen ? '' : " The player can't see it."}`, secret: true }
  const text = `The ${name} at ${door.cell} ${broke ? (isGlass(door) ? 'shatters' : 'breaks apart') : motion(door, is)}.`
  return { result: gm, log: { kind: 'door', text }, cue: { ...cue(sound), ...(unlocked ? { unlocked: true } : {}) } as StageCueInput }
}

async function fogStep(table: Table, step: Extract<Step, { type: 'fog' }>): Promise<StepOutcome<string>> {
  const { type: _t, action, mode, ...area } = step
  const mark = action === 'reveal' ? (mode === 'visible' ? 'L' : 'x') : mode === 'dark' ? 'D' : '.'
  const n = await table.paintFog(area, mark, area.floor ?? 0)
  const what = action === 'reveal' ? (mode === 'visible' ? 'always in sight' : 'explored') : mode === 'dark' ? 'kept dark' : 'unexplored again'
  const gm = `${n} square${n === 1 ? '' : 's'} now ${what}.`
  if (!n) return { result: gm, secret: true }
  return {
    result: gm,
    log: { kind: 'fog', text: action === 'reveal' ? 'More of the map is revealed.' : 'Part of the map fades into darkness.' },
    cue: { kind: 'fog', ...(area.floor ? { floor: area.floor } : {}) }
  }
}

/**
 * "vs DC 18: success". In 2e the four degrees, with the d20's natural 20 or 1 stepping it; in 5e a plain
 * success (meets the DC) or failure.
 */
export function againstDc(table: Table, r: { total: number; terms: { dice: { sides: number; value: number; kept: boolean }[] }[] }, dc: number): string {
  const d20 = r.terms.flatMap((t) => t.dice).filter((d) => d.sides === 20 && d.kept)
  const natural = d20.length === 1 ? d20[0].value : undefined
  if (table.family() === 'pf2e') return `vs DC ${dc}: ${degreeOfSuccess(r.total, dc, natural)}${natural === 20 ? ' (natural 20)' : natural === 1 ? ' (natural 1)' : ''}.`
  // House rule: the die itself can decide a check or a save.
  const byDie = naturalsCount(table) && (natural === 20 || natural === 1)
  return `vs DC ${dc}: ${passes(r.total, dc, natural, byDie) ? 'success' : 'failure'}${byDie ? ` (natural ${natural})` : ''}.`
}
