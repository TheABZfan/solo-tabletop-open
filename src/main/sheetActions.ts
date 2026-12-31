import { conditionValue, parseCondition, setConditionValue } from '../shared/gameSystems'
import { pendingAim, playerAttackRolled, playerTokenFor } from './tablePlayer'
import { naturalD20 } from './tableDice'
import { playerDamageRolled, playerMods, playerParts, swung, withCloseFoe } from './tableAttack'
import { flavour } from './tableDamage'
import { z } from 'zod'
import { INSPIRATION, critStyle, freeAmmo, inspirationCap, inspirationOnOne, naturalsCount } from './houseRules'
import { passes } from '../shared/houseRules'
import { withFlanking } from './flanking'
import { withChallenge } from './challenged'
import type { Token } from '../shared/scene'
import type { Table } from './table'
import { TableError } from './jsonStore'
import { DiceError } from '../shared/dice'
import { CalcError } from '../shared/calc'
import { restEidolons, eidolonsOf, restedEidolon } from './eidolonService'
import { LISTS, findIn, isShown, playerRuns, type Sheet, type SheetAction, type SheetResult } from '../shared/sheet'
import {
  SheetError,
  applyHp,
  cast,
  describePatches,
  findResource,
  listOp,
  rest,
  setKey,
  setResource,
  spend,
  type Patch
} from '../shared/sheetOps'
import { isRanged, rollSpec, withMode } from '../shared/sheetRolls'
import { playerDismissStatusSave, playerStatusSave, sheetBreaksConcentration } from './tableStatuses'

/** The player's actions on a sheet, checked here (the window is not trusted). */
export const SheetActionSchema: z.ZodType<SheetAction> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('set'), key: z.string().max(80), value: z.union([z.number(), z.string().max(100000), z.boolean(), z.null()]) }),
  z.object({ type: z.literal('override'), key: z.string().max(80), value: z.number().nullable() }),
  z.object({ type: z.literal('hp'), change: z.number().int().min(-10000).max(10000) }),
  z.object({
    type: z.literal('resource'),
    id: z.string().max(80),
    delta: z.number().int().min(-1000).max(1000).optional(),
    current: z.number().int().min(0).max(100000).optional(),
    max: z.number().int().min(0).max(100000).optional()
  }),
  z.object({ type: z.literal('condition'), name: z.string().min(1).max(30), on: z.boolean(), value: z.number().int().min(0).max(20).optional() }),
  z.object({ type: z.literal('concentration'), spell: z.string().max(80).nullable() }),
  z.object({ type: z.literal('cast'), spell: z.string().max(80), using: z.string().max(80).nullable(), dropConcentration: z.boolean().optional() }),
  z.object({
    type: z.literal('roll'),
    what: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('item'), key: z.string().max(80), part: z.enum(['main', 'sub', 'third']).optional() }),
      z.object({ kind: z.literal('attack'), id: z.string().max(80) }),
      z.object({ kind: z.literal('damage'), id: z.string().max(80) }),
      z.object({ kind: z.literal('spellAttack'), id: z.string().max(80) }),
      z.object({ kind: z.literal('spellDamage'), id: z.string().max(80) }),
      z.object({ kind: z.literal('concentration') }),
      z.object({ kind: z.literal('hitDie'), id: z.string().max(80) })
    ]),
    mode: z.enum(['normal', 'advantage', 'disadvantage']).optional(),
    crit: z.boolean().optional()
  }),
  z.object({ type: z.literal('rest'), recall: z.boolean().optional(), rest: z.string().max(30), hitDice: z.record(z.string().max(80), z.number().int().min(0).max(40)).optional() }),
  z.object({
    type: z.literal('list'),
    list: z.enum(LISTS),
    op: z.enum(['add', 'update', 'remove']),
    id: z.string().max(80).optional(),
    item: z.record(z.string(), z.unknown()).optional()
  }),
  z.object({ type: z.literal('dismissConcentration') }),
  z.object({ type: z.literal('statusSave') }),
  z.object({ type: z.literal('dismissStatusSave') }),
  z.object({ type: z.literal('undo') })
]) as unknown as z.ZodType<SheetAction>

/** Keys the player may set directly (everything else goes through a named action). */
function allowedKey(key: string): boolean {
  return (
    ['name', 'subtitle', 'notes', 'concentration', 'hp.current', 'hp.max', 'hp.temp'].includes(key) ||
    /^values\.[a-z_][a-z0-9_]*$/.test(key)
  )
}

export interface UndoEntry {
  sheetId: string
  patches: Patch[]
  label: string
  /** A shop's stock to put back (purchases). */
  restore?: { cardId: string; wareIndex: number; stock: number | null }
  /** Other sheets the same action changed (loot moves: a companion, a coin split). */
  more?: { sheetId: string; patches: Patch[] }[]
  /** Loot piles the action changed (loot moves), to put back. */
  piles?: PileUndo[]
}

/** A loot pile before and after one of the player's moves (Undo puts back only what the move changed). */
export interface PileUndo {
  id: string
  before: unknown
  after: unknown
}

export const UNDO_DEPTH = 20

function niceError(err: unknown): string | null {
  if (err instanceof TableError || err instanceof SheetError || err instanceof DiceError || err instanceof CalcError) return err.message
  return null
}

/** Hit dice healing for a short rest: one physical throw, Con (or the system's bonus) added per die, at least 1 per die. */
async function rollHitDice(t: Table, sheet: Sheet, counts: Record<string, number>, who: 'player' | 'gm', secret: boolean, as?: string): Promise<{ healed: number; spent: Record<string, number>; text: string }> {
  const sys = t.sheets.system!
  const spent: Record<string, number> = {}
  const reqs: { formula: string; reason: string; n: number; bonus: number }[] = []
  for (const [ref, n] of Object.entries(counts)) {
    if (n <= 0) continue
    const r = findResource(sheet, ref)
    if (r.kind !== 'hitdie' || !r.die) throw new SheetError(`${r.name} is not a hit die resource.`)
    const use = Math.min(n, r.current)
    if (use <= 0) continue
    spent[r.id] = use
    const spec = rollSpec(sheet, sys, { kind: 'hitDie', id: r.id })
    const bonus = Number(/([+-]\d+)$/.exec(spec.formula)?.[1] ?? 0)
    reqs.push({ formula: `${use}${r.die}`, reason: `${sheet.name}: ${use} hit ${use === 1 ? 'die' : 'dice'} (${r.die})`, n: use, bonus })
  }
  if (!reqs.length) return { healed: 0, spent, text: '' }
  const rolls = await t.roll(reqs.map((r) => ({ formula: r.formula, reason: r.reason })), who, secret, as ? { as } : {})
  let healed = 0
  const bits: string[] = []
  rolls.forEach((roll, i) => {
    const r = reqs[i]
    const h = Math.max(r.n, roll.total + r.bonus * r.n)
    healed += h
    bits.push(`${roll.breakdown}${r.bonus ? ` ${r.bonus > 0 ? '+' : '−'} ${Math.abs(r.bonus * r.n)}` : ''} = ${h}`)
  })
  return { healed, spent, text: bits.join(', ') }
}

export { rollHitDice }

/** The AI player changing one of its own characters' sheets: who the lines name, and which sheets are its own. */
export interface SheetActionAs {
  name: string
  allow: (sheet: Sheet) => boolean
}

/** What the AI player may do to its own sheets (rolls go through its roll tool; Undo is the player's). */
const AI_ACTIONS: readonly SheetAction['type'][] = ['set', 'override', 'hp', 'resource', 'condition', 'concentration', 'cast', 'rest', 'list']

/** Do one of the player's sheet actions (or, with `as`, one of the AI player's on a character it plays). */
export async function playerSheetAction(t: Table, sheetId: string, raw: unknown, as?: SheetActionAs): Promise<SheetResult> {
  const parsed = SheetActionSchema.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'That sheet action was not understood.' }
  const a = parsed.data
  const player = as?.name ?? t.playerName
  try {
    if (as && !AI_ACTIONS.includes(a.type)) return { ok: false, error: `You cannot do "${a.type}" on a sheet. Use: ${AI_ACTIONS.join(', ')}.` }
    if (a.type === 'undo') return await t.undoSheet()
    const sheet = t.sheets.find(sheetId)
    if (!sheet || !isShown(sheet)) return { ok: false, error: 'That sheet is not available.' }
    const sys = t.sheets.system
    if (!sys) return { ok: false, error: 'This campaign has no sheet layout.' }
    if (a.type === 'dismissConcentration') {
      t.sheets.concentrationChecks.delete(sheet.id)
      t.sheets.emit('change')
      return { ok: true }
    }
    if (as) {
      if (!as.allow(sheet)) return { ok: false, error: `${sheet.name} is not one of your characters.` }
    } else if (!playerRuns(sheet)) return { ok: false, error: `${sheet.name}'s sheet is run by the GM. You can read it, but only the GM changes it.` }
    if (a.type === 'statusSave') {
      await playerStatusSave(t, sheet.id)
      return { ok: true }
    }
    if (a.type === 'dismissStatusSave') {
      playerDismissStatusSave(t, sheet.id)
      return { ok: true }
    }
    // 0 HP or an incapacitating condition ends concentration (the GM hears about it).
    const concBreak = async (): Promise<void> => {
      const line = await sheetBreaksConcentration(t, sheet.id)
      if (line) {
        await t.events.append('sheet', line)
        await t.logLine('app', 'sheet', line)
      }
    }

    switch (a.type) {
      case 'set': {
        if (!allowedKey(a.key)) return { ok: false, error: 'That part of the sheet cannot be set directly.' }
        const most = a.key === `values.${INSPIRATION}` ? inspirationCap(t) : null
        const value = most !== null && typeof a.value === 'number' ? Math.min(a.value, most) : a.value
        const ch = await t.sheets.update(sheet.id, (s) => setKey(s, sys, a.key, value))
        if (!ch.patches.length) return { ok: true }
        const lines = describePatches(ch.patches, sys)
        await t.sheetDone(ch, `${player} updated ${sheet.name}'s sheet: ${lines.join('; ')}.`, lines.join('; '), null)
        return { ok: true }
      }
      case 'override': {
        const ch = await t.sheets.update(sheet.id, (s) => setKey(s, sys, `overrides.${a.key}`, a.value))
        if (!ch.patches.length) return { ok: true }
        const lines = describePatches(ch.patches, sys)
        await t.sheetDone(ch, `${player} updated ${sheet.name}'s sheet: ${lines.join('; ')}.`, lines.join('; '), null)
        return { ok: true }
      }
      case 'hp': {
        if (!a.change) return { ok: true }
        let text = ''
        let dc: number | undefined
        const ch = await t.sheets.update(sheet.id, (s) => {
          const r = applyHp(s, a.change, sys)
          text = r.text
          dc = r.concentrationDc
          return r.sheet
        })
        if (dc) t.sheets.concentrationChecks.set(sheet.id, dc)
        const conc = dc ? ` Concentrating on ${ch.after.concentration}: Constitution save DC ${dc}.` : ''
        await t.sheetDone(ch, `${player}: ${text}${conc}`, text.replace(/\.$/, ''), text)
        await concBreak()
        return { ok: true }
      }
      case 'resource': {
        let text = ''
        const ch = await t.sheets.update(sheet.id, (s) => {
          if (a.current !== undefined || a.max !== undefined) {
            const r = setResource(s, a.id, { current: a.current, max: a.max })
            text = r.text
            return r.sheet
          }
          const r = spend(s, a.id, -(a.delta ?? -1))
          text = r.text
          return r.sheet
        })
        if (!ch.patches.length) return { ok: true }
        await t.sheetDone(ch, `${player}: ${text}`, text.replace(/\.$/, ''), text)
        return { ok: true }
      }
      case 'condition': {
        // A condition with a value (PF2e Frightened 2): set, raise or lower it; 0 removes it.
        const base = parseCondition(a.name).name
        const valued = sys?.valuedConditions.some((v) => v.toLowerCase() === base.toLowerCase()) ?? false
        let text = ''
        const ch = await t.sheets.update(sheet.id, (s) => {
          if (valued && (a.value !== undefined || a.on)) {
            const v = a.value ?? (a.on ? Math.max(1, conditionValue(s.conditions, base)) : 0)
            s.conditions = setConditionValue(s.conditions, base, a.on ? v : 0)
            const now = conditionValue(s.conditions, base)
            text = now ? `${sheet.name} is now ${base} ${now}.` : `${sheet.name} is no longer ${base}.`
            return s
          }
          const has = s.conditions.some((c) => c.toLowerCase() === a.name.toLowerCase())
          if (a.on && !has) s.conditions = [...s.conditions, a.name]
          if (!a.on) s.conditions = s.conditions.filter((c) => c.toLowerCase() !== a.name.toLowerCase())
          text = `${sheet.name} is ${a.on ? 'now' : 'no longer'} ${a.name}.`
          return s
        })
        if (!ch.patches.length) return { ok: true }
        await t.sheetDone(ch, `${player}: ${text}`, text.replace(/\.$/, ''), text)
        if (a.on) await concBreak()
        return { ok: true }
      }
      case 'concentration': {
        const ch = await t.sheets.update(sheet.id, (s) => setKey(s, sys, 'concentration', a.spell))
        if (!ch.patches.length) return { ok: true }
        if (!a.spell) t.sheets.concentrationChecks.delete(sheet.id)
        const text = a.spell ? `${sheet.name} is concentrating on ${a.spell}.` : `${sheet.name} stops concentrating${ch.before.concentration ? ` on ${ch.before.concentration}` : ''}.`
        await t.sheetDone(ch, `${player}: ${text}`, text.replace(/\.$/, ''), text)
        return { ok: true }
      }
      case 'cast': {
        let text = ''
        const ch = await t.sheets.update(sheet.id, (s) => {
          const r = cast(s, a.spell, a.using)
          text = r.text
          return r.sheet
        })
        if (ch.after.concentration !== ch.before.concentration) t.sheets.concentrationChecks.delete(sheet.id)
        await t.sheetDone(ch, `${player}: ${text}`, text.replace(/\.$/, ''), text)
        return { ok: true }
      }
      case 'roll': {
        const spec = rollSpec(sheet, sys, a.what, { crit: a.crit ? critStyle(t, sheet.kind === 'npc' ? 'enemy' : 'party') : null })
        const plain = withMode(spec.formula, a.mode)
        // House rule: a melee attack aimed on the map gets its flanking bonus by itself.
        const aim = a.what.kind === 'attack' || a.what.kind === 'spellAttack' ? pendingAim(sheet.id, a.what.id) : undefined
        const melee = a.what.kind === 'attack' ? !isRanged(findIn(sheet.actions, a.what.id)) : a.what.kind === 'spellAttack' && /^touch/i.test(findIn(sheet.spells, a.what.id)?.range ?? '')
        const token = (id: string): Token | undefined => t.scene?.tokens.find((x) => x.id === id)
        // Challenged by somebody else than whom they aim at: disadvantage.
        const dare = aim ? withChallenge(t, plain, token(aim.from), token(aim.target)) : { formula: plain, note: '', cancelled: false }
        // 5e: a shot with a foe right beside them has disadvantage, also when they didn't aim it on the map.
        const close = a.what.kind === 'attack' || a.what.kind === 'spellAttack' ? withCloseFoe(t, dare.formula, sheet, a.what.id, aim ? token(aim.from) : playerTokenFor(t, sheet.id), aim ? token(aim.target) : undefined, dare.cancelled) : dare
        const flank = aim && melee ? withFlanking(t, close.formula, token(aim.from), token(aim.target), close.cancelled) : { formula: close.formula, note: '' }
        const mods = aim ? playerMods(t, sheet, a.what.kind === 'attack' || a.what.kind === 'spellAttack' ? a.what.id : '', token(aim.from), token(aim.target)) : { mod: '', notes: [] }
        const formula = `${flank.formula}${mods.mod}`
        const how = a.mode === 'advantage' ? ' with advantage' : a.mode === 'disadvantage' ? ' with disadvantage' : ''
        const dc = a.what.kind === 'concentration' ? t.sheets.concentrationChecks.get(sheet.id) : undefined
        const hurts = a.what.kind === 'damage' || a.what.kind === 'spellDamage'
        const parts = hurts ? playerParts(t, sheet, a.what as { kind: string; id: string }, !!a.crit) : []
        // More kinds of damage on top (a flaming sword's fire) are thrown with it; then it comes off whoever they just hit.
        const thrown = parts.filter((x) => !x.persistent)
        const swing = a.what.kind === 'attack' || a.what.kind === 'spellAttack' ? flavour(playerParts(t, sheet, { kind: a.what.kind === 'attack' ? 'damage' : 'spellDamage', id: a.what.id }, false)) : undefined
        const [rolled, ...more] = await t.roll([{ damage: thrown[0]?.type ?? swing, formula: thrown[0]?.dice ?? formula, reason: `${sheet.name}: ${spec.label}${how}${dc ? ` (DC ${dc})` : ''}${[dare.note, close === dare ? '' : close.note, flank.note, ...mods.notes].filter(Boolean).map((n) => ` (${n})`).join('')}` }, ...thrown.slice(1).map((x) => ({ formula: x.dice, reason: `${sheet.name}: ${x.type ?? 'more'} damage`, damage: x.type }))], 'player')
        const nat = rolled ? naturalD20(rolled) : null
        await inspirationOnOne(t, sheet, nat)
        if (a.what.kind === 'concentration') {
          t.sheets.concentrationChecks.delete(sheet.id)
          t.sheets.emit('change')
          // A failed save from the banner ends the spell (and its statuses and auras with it).
          const spell = t.sheets.find(sheet.id)?.concentration
          if (dc && rolled && spell && !passes(rolled.total, dc, nat, naturalsCount(t))) {
            await t.sheets.update(sheet.id, (s) => setKey(s, sys, 'concentration', null))
            const line = `${sheet.name} rolled ${rolled.total} against DC ${dc} and loses concentration on ${spell}.`
            await t.events.append('sheet', line)
            await t.logLine('app', 'sheet', line)
          } else if (dc && rolled && spell) {
            await t.events.append('sheet', `${sheet.name} rolled ${rolled.total} against DC ${dc} and keeps concentrating on ${spell}.`)
          }
        }
        // An attack the player aimed on the map animates now, as the hit or the miss it was.
        if ((a.what.kind === 'attack' || a.what.kind === 'spellAttack') && rolled) {
          void playerAttackRolled(t, sheet.id, { item: a.what.id, total: rolled.total, nat: naturalD20(rolled), waitMs: t.lastThrowMs + 250 }).catch((err) => console.error('aim', err))
        }
        if (hurts && rolled) {
          void playerDamageRolled(t, sheet.id, (a.what as { id: string }).id, parts, [rolled, ...more].map((x) => x.total), { crit: !!a.crit, waitMs: t.lastThrowMs + 250 }).catch((err) => console.error('damage', err))
        }
        // A javelin struck with isn't gone.
        if (spec.ammo && !(aim && swung(t, sheet, a.what as { id: string }, token(aim.from), token(aim.target)))) {
          const ammo = findIn(sheet.resources, spec.ammo)
          if (ammo && !freeAmmo(t, ammo.name)) {
            let text = ''
            const ch = await t.sheets.update(sheet.id, (s) => {
              const r = spend(s, ammo.id, 1)
              text = r.text
              return r.sheet
            })
            await t.sheetDone(ch, `${player}: ${text}`, text.replace(/\.$/, ''), null)
          }
        }
        return { ok: true }
      }
      case 'rest': {
        const master = sheet.eidolon?.master ? t.sheets.find(sheet.eidolon.master) : undefined
        if (master) return { ok: false, error: `${sheet.name} rests when ${master.name} does. Use the rest buttons on ${master.name}'s sheet.` }
        const def = sys.rests[a.rest]
        if (!def) return { ok: false, error: 'There is no such rest.' }
        let healing = { healed: 0, spent: {} as Record<string, number>, text: '' }
        if (def.hitDice && a.hitDice) healing = await rollHitDice(t, sheet, a.hitDice, 'player', false, as?.name)
        let text = ''
        const ch = await t.sheets.update(sheet.id, (s) => {
          const r = rest(s, sys, a.rest, { healed: healing.healed, spentDice: healing.spent })
          text = r.text
          return r.sheet
        })
        t.sheets.concentrationChecks.delete(sheet.id)
        const dice = healing.text ? ` Hit dice: ${healing.text}.` : ''
        const eid = await restEidolons(t, sheet.id, a.rest, a.recall)
        const bond = eid.lines.length ? ` ${eid.lines.join('; ')}.` : ''
        await t.sheetDone(ch, `${player}: ${text}${dice}${bond} (${bond ? 'The Eidolon has rested; the GM may want to rest the other' : 'The GM may want to rest the'} companions too.)`, def.label.toLowerCase(), `${text}${bond}`, undefined, eid.more)
        return { ok: true }
      }
      case 'list': {
        // An unidentified item's real identity is the GM's: the player can't write it (and an update keeps it).
        const { secret: _secret, unidentified: _u, ...item } = (a.item ?? {}) as Record<string, unknown>
        const ch = await t.sheets.update(sheet.id, (s) => listOp(s, a.list, a.op, a.id, item))
        if (!ch.patches.length) return { ok: true }
        const lines = describePatches(ch.patches, sys)
        await t.sheetDone(ch, `${player} updated ${sheet.name}'s sheet: ${lines.join('; ')}.`, lines.join('; '), null)
        return { ok: true }
      }
    }
  } catch (err) {
    const m = niceError(err)
    if (m) return { ok: false, error: m }
    throw err
  }
}

/** What a rest would change, without changing anything (for the rest dialog). */
export function restPreview(t: Table, sheetId: string, restKey: string): SheetResult {
  const sheet = t.sheets.find(sheetId)
  const sys = t.sheets.system
  if (!sheet || !sys || !isShown(sheet)) return { ok: false, error: 'That sheet is not available.' }
  try {
    const r = rest(sheet, sys, restKey)
    return { ok: true, lines: [...r.lines, ...eidolonsOf(t, sheet.id).flatMap((e) => restedEidolon(e, sys, restKey).lines)] }
  } catch (err) {
    return { ok: false, error: niceError(err) ?? 'That did not work.' }
  }
}
