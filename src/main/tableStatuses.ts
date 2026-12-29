import { z } from 'zod'
import {
  ABILITIES,
  ABILITY_NAMES,
  STATUS_PRESETS,
  UNTIL,
  breaksConcentration,
  concentratingOn,
  concentrationDc,
  endStatus,
  endingText,
  endsWithFight,
  freeTarget,
  sameWho,
  statusIdFrom,
  turnBoundary,
  whoKey,
  StatusSchema,
  type Status,
  type StatusChip,
  type Target,
  type TurnAction,
  type Who
} from '../shared/statuses'
import type { Combat, InitiativeEntry } from '../shared/combat'
import type { Token } from '../shared/scene'
import { isShown, type Sheet } from '../shared/sheet'
import { setKey } from '../shared/sheetOps'
import { LOOKS, parseLook } from '../shared/looks'
import { findNamedRoll, rollSpec, withMode } from '../shared/sheetRolls'
import { TableError } from './jsonStore'
import type { StepOutcome } from './stage'
import { inspirationOnOne, naturalsCount } from './houseRules'
import { passes } from '../shared/houseRules'
import { naturalD20 } from './tableDice'
import type { Table } from './table'
import { conditionOutcome } from './tableConditions'
import { AuraAddShape, addAuraStep, endAuraStep, sceneAuras, type AuraAdd } from './tableAuras'

// Statuses on the Table: lasting spells and conditions with durations, repeating saves and
// concentration. Everything visible plays as stage steps, one after another, so the caller
// must be inside a stage section (a GM tool or sequence, or stage.single).

const Ref = z.string().min(1).max(80)

/** What the GM gives add_status (and the status step). */
export const StatusAddShape = {
  preset: z.string().max(60).optional().describe(`A ready-made status: ${Object.keys(STATUS_PRESETS).join(', ')}. Any field below overrides it`),
  name: z.string().max(60).optional().describe('Shown on the chips, e.g. "Hold Person"'),
  id: z.string().max(64).optional().describe('Default: made from the name'),
  caster: Ref.optional().describe('Who made it (token name/id, or a sheet). Its turn clocks the rounds; it concentrates on it'),
  targets: z
    .array(z.union([Ref, z.object({ target: Ref, save_bonus: z.number().int().min(-20).max(40).optional() })]))
    .max(30)
    .optional()
    .describe('Who it is on (tokens or sheets). {target, save_bonus} gives the save bonus of a creature without a sheet'),
  conditions: z.array(z.string().min(1).max(30)).max(10).optional().describe('Conditions it puts on every target, e.g. ["Paralyzed"]'),
  concentration: z.boolean().optional().describe('The caster concentrates on it: it ends when concentration breaks'),
  con_save: z.number().int().min(-20).max(40).optional().describe("The caster's Constitution save bonus when it has no sheet (so the app can roll its concentration saves)"),
  rounds: z.number().int().min(0).max(100000).optional().describe('Duration in rounds (1 minute = 10), counted at the start of the caster\'s turn'),
  until: z.enum(UNTIL).optional().describe('Short ones: ends at the start/end of the caster\'s or the target\'s next turn'),
  save: z
    .object({
      ability: z.enum(ABILITIES).optional().describe('Default: the preset\'s'),
      dc: z.number().int().min(1).max(40).optional().describe('The save DC (needed, also with a preset)'),
      when: z.enum(['start', 'end']).optional().describe('Start or end of each of the target\'s turns (default end)'),
      ends: z.enum(['target', 'status']).optional().describe('A success frees that target (default) or ends it for everyone'),
      mode: z.enum(['normal', 'advantage', 'disadvantage']).optional()
    })
    .optional()
    .describe('The repeating save: the app rolls it for your creatures and asks the player to roll their'),
  reminder: z
    .object({ when: z.enum(['start', 'end']).optional(), text: z.string().min(1).max(300) })
    .optional()
    .describe('A line you get at the start (default) or end of each target\'s turn, e.g. "2d8 fire if still holding the metal"'),
  aura: z.object(AuraAddShape).partial().optional().describe('An aura that goes with it (same fields as add_aura; default on the caster). It ends with the status'),
  look: z.string().max(40).optional().describe('A lasting look drawn on every target token while it lasts: ' + LOOKS.join(', ') + '. "mirror:3" sets a count, "glow:#ff8800" a colour. Presets have one'),
  hidden: z.boolean().optional().describe('Only you know about it'),
  effect: z.string().max(160).optional().describe('What it does in a few words, for the player\'s tooltip'),
  note: z.string().max(400).optional().describe('Your notes (never shown to the player)')
}
export const StatusAddSchema = z.object(StatusAddShape)
export type StatusAdd = z.infer<typeof StatusAddSchema> & { creation?: string }

export const StatusUpdateShape = {
  id: Ref.describe('The status id or name'),
  rounds: z.number().int().min(0).max(100000).nullable().optional().describe('null: no duration'),
  add_targets: z.array(Ref).max(30).optional(),
  hidden: z.boolean().optional(),
  note: z.string().max(400).optional(),
  effect: z.string().max(160).optional(),
  save_dc: z.number().int().min(1).max(40).optional()
}
export const StatusUpdateSchema = z.object(StatusUpdateShape)
export type StatusUpdate = z.infer<typeof StatusUpdateSchema>

// ---------------------------------------------------------------- creatures

export function statusList(t: Table): Status[] {
  return t.statuses.current?.statuses ?? []
}

async function writeStatuses(t: Table, fn: (list: Status[]) => Status[]): Promise<Status[]> {
  return t.statuses.update((f) => {
    const next = { ...f, statuses: fn([...f.statuses]) }
    return { next, result: next.statuses }
  })
}

/** A token or sheet by name or id: the token on this map first, then a sheet. */
export function resolveWho(t: Table, ref: string): Who {
  const k = ref.trim().toLowerCase()
  const scene = t.scene
  const tok = scene?.tokens.find((x) => x.id.toLowerCase() === k) ?? scene?.tokens.find((x) => x.name.toLowerCase() === k)
  if (tok) {
    const sh = t.linkedSheet(tok)
    return { token: tok.id, ...(sh ? { sheet: sh.id } : {}), name: tok.name }
  }
  const sh = t.sheets.find(ref)
  if (sh) {
    const linked = scene?.tokens.find((x) => x.sheet?.toLowerCase() === sh.id.toLowerCase())
    return { ...(linked ? { token: linked.id } : {}), sheet: sh.id, name: linked?.name ?? sh.name }
  }
  const names = (scene?.tokens ?? []).map((x) => x.name)
  throw new TableError(`"${ref}" is neither a token on this map nor a sheet. Tokens: ${names.join(', ') || 'none'}.`)
}

export function whoToken(t: Table, w: Who): Token | undefined {
  return w.token ? t.scene?.tokens.find((x) => x.id === w.token) : undefined
}

export function whoSheet(t: Table, w: Who): Sheet | undefined {
  if (w.sheet) return t.sheets.find(w.sheet)
  const tok = whoToken(t, w)
  return tok ? t.linkedSheet(tok) : undefined
}

/** The player's own creature (their PC sheet, or a token they own). */
export function isPlayers(t: Table, w: Who): boolean {
  return whoSheet(t, w)?.kind === 'pc' || whoToken(t, w)?.owner === 'player'
}

/** Can the player see this creature? */
function seesWho(t: Table, w: Who): boolean {
  const tok = whoToken(t, w)
  if (tok) return t.canSee(tok)
  const sh = whoSheet(t, w)
  return !!sh && isShown(sh)
}

/** The creature behind an initiative entry. */
export function entryWho(t: Table, e: InitiativeEntry): Who {
  const tok = e.tokenId ? t.scene?.tokens.find((x) => x.id === e.tokenId) : undefined
  const sh = tok ? t.linkedSheet(tok) : t.sheets.list().find((s) => s.name.toLowerCase() === e.name.toLowerCase())
  return { ...(e.tokenId ? { token: e.tokenId } : {}), ...(sh ? { sheet: sh.id } : {}), name: e.name }
}

/** Same creature? Tokens, then sheets, then names (an entry may have a token and a sheet). */
function matches(a: Who, b: Who): boolean {
  if (a.token && b.token && a.token.toLowerCase() === b.token.toLowerCase()) return true
  if (a.sheet && b.sheet && a.sheet.toLowerCase() === b.sheet.toLowerCase()) return true
  return sameWho(a, b)
}

/** An Eidolon has no place of its own in the order: its Summoner's turn is its turn. */
function clockOf(t: Table, w: Who, fight: Who[]): Who {
  if (fight.some((f) => matches(f, w))) return w
  const master = whoSheet(t, w)?.eidolon?.master
  return master && t.sheets.find(master) ? resolveWho(t, master) : w
}

/**
 * A challenge given in the Summoner's name is the Eidolon's: the mark points to it, and it is the one to attack. A
 * Summoner fused with the Eidolon (none on the map) challenges in person.
 */
export function challengerFor(t: Table, who: Token): Token {
  if (!who.sheet) return who
  const mine = t.sheets.list().find((s) => s.eidolon?.master?.toLowerCase() === who.sheet!.toLowerCase())
  return (mine && t.scene?.tokens.find((x) => x.sheet?.toLowerCase() === mine.id.toLowerCase())) ?? who
}

export function findStatus(t: Table, ref: string): Status {
  const list = statusList(t)
  const k = ref.trim().toLowerCase()
  const s = list.find((x) => x.id.toLowerCase() === k) ?? list.find((x) => x.name.toLowerCase() === k)
  if (!s) throw new TableError(`There is no status "${ref}". Statuses: ${list.map((x) => `${x.name} (id ${x.id})`).join(', ') || 'none'}.`)
  return s
}

/** A step that only writes a line in the table log (or nothing, when the player can't see it). */
function logOutcome(text: string, gm: string, visible: boolean): StepOutcome<string> {
  return visible ? { result: gm, log: { kind: 'effect', text } } : { result: gm, secret: true }
}

/** Change a creature's conditions as a stage step; returns what changed. */
async function changeConditions(t: Table, w: Who, add: string[], rm: string[]): Promise<{ added: string[]; removed: string[]; now: string[]; text: string }> {
  const token = whoToken(t, w)
  const sheet = whoSheet(t, w)
  if (!token && !sheet) return { added: [], removed: [], now: [], text: '' }
  let res = { added: [] as string[], removed: [] as string[], now: [] as string[], text: '' }
  await t.stage.step(async () => {
    const out = await conditionOutcome(t, { token, sheet }, add, rm)
    res = { added: out.added, removed: out.removed, now: out.now, text: out.result }
    return out
  })
  return res
}

// ---------------------------------------------------------------- building

export interface BuiltStatus {
  status: Status
  aura?: AuraAdd
}

/** Build a status from what the GM gave. Checks everything; changes nothing. */
export function buildStatus(t: Table, a: StatusAdd): BuiltStatus {
  const preset = a.preset ? STATUS_PRESETS[a.preset.trim().toLowerCase()] : undefined
  if (a.preset && !preset) throw new TableError(`There is no status preset "${a.preset}". Presets: ${Object.keys(STATUS_PRESETS).join(', ')}.`)
  const name = a.name ?? preset?.name
  if (!name) throw new TableError('Give the status a name (or use a preset).')
  let caster = a.caster ? resolveWho(t, a.caster) : undefined
  // Written by hand it may come without its look; the look is what the app counts the Disadvantage by.
  const challenge = a.look?.startsWith('challenged') || (!!caster && /^challenged?$/i.test(name.trim()))
  if (challenge && caster) {
    const tok = whoToken(t, caster)
    const by = tok && challengerFor(t, tok)
    if (by && by !== tok) caster = resolveWho(t, by.id)
  }
  const targets: Target[] = []
  for (const x of a.targets ?? []) {
    const ref = typeof x === 'string' ? x : x.target
    const w = resolveWho(t, ref)
    if (targets.some((y) => matches(y, w))) continue
    targets.push({ ...w, added: [], ...(typeof x !== 'string' && x.save_bonus !== undefined ? { saveBonus: x.save_bonus } : {}) })
  }
  const concentration = a.concentration ?? preset?.concentration ?? false
  if (concentration && !caster) throw new TableError('A concentration status needs a caster.')
  const auraPreset = preset?.aura
  if (!targets.length && !a.aura && !auraPreset && !concentration) throw new TableError('Say who it is on (targets), or give it an aura.')
  const rawSave = a.save || preset?.save ? { ...(preset?.save ?? {}), ...(a.save ?? {}) } : undefined
  let save: Status['save']
  if (rawSave) {
    const ability = rawSave.ability
    if (!ability) throw new TableError(`${name} has a repeating save: give save {ability, dc}.`)
    if (rawSave.dc === undefined) throw new TableError(`${name} has a repeating ${ABILITY_NAMES[ability]} save: give save {ability: "${ability}", dc}.`)
    save = { ability, dc: rawSave.dc, when: rawSave.when ?? 'end', ends: rawSave.ends ?? 'target', ...(rawSave.mode ? { mode: rawSave.mode } : {}) }
    const sys = t.sheets.system
    for (const tg of targets) {
      const sh = whoSheet(t, tg)
      if (isPlayers(t, tg) && sh) continue
      if (sh && sys) {
        try {
          findNamedRoll(sh, sys, `${save.ability} save`)
          continue
        } catch {
          // fall through to the bonus check
        }
      }
      if (tg.saveBonus === undefined) {
        throw new TableError(`${tg.name} has no sheet, so the app can't roll its ${ABILITY_NAMES[save.ability]} save: give targets [{target: "${tg.name}", save_bonus: N}].`)
      }
    }
  }
  const look = a.look ?? preset?.look ?? (challenge ? 'challenged:#c48aff' : undefined)
  if (look && !parseLook(look)) throw new TableError(`"${look}" is not a look. Looks: ${LOOKS.join(', ')} ("mirror:3", "glow:#ff8800").`)
  const until = a.until ?? preset?.until
  // "Until the end of your next turn", cast on your own turn: let this turn's end pass first.
  const c = t.combat.current
  const nowEntry = c?.active ? c.entries[c.turn] : undefined
  const nowWho = nowEntry ? entryWho(t, nowEntry) : undefined
  let skip = 0
  if (until && nowWho) {
    const fight = c!.entries.map((e) => entryWho(t, e))
    if (until === 'end_of_caster_turn' && caster && matches(clockOf(t, caster, fight), nowWho)) skip = 1
    if (until === 'end_of_target_turn' && targets.some((x) => matches(clockOf(t, x, fight), nowWho))) skip = 1
  }
  const taken = new Set(statusList(t).map((x) => x.id.toLowerCase()))
  const id = (a.id ?? statusIdFrom(name, taken)).toLowerCase()
  if (taken.has(id)) throw new TableError(`A status with id "${id}" already exists. End it first, or pick another id.`)
  const status = StatusSchema.parse(
    Object.fromEntries(
      Object.entries({
        id,
        name,
        caster,
        targets,
        conditions: a.conditions ?? preset?.conditions ?? [],
        concentration,
        conSave: a.con_save,
        rounds: a.rounds ?? preset?.rounds,
        until,
        skip,
        save,
        reminder: a.reminder ? { when: a.reminder.when ?? 'start', text: a.reminder.text } : undefined,
        hidden: a.hidden,
        look,
        creation: a.creation,
        effect: a.effect ?? preset?.effect,
        note: a.note
      }).filter(([, v]) => v !== undefined)
    )
  )
  let aura: BuiltStatus['aura']
  if (a.aura || auraPreset) {
    const on = a.aura?.on ?? (a.aura?.at ? undefined : caster?.token)
    if (!on && !a.aura?.at) throw new TableError('The aura needs a place: aura {on: token} or {at: square} (or a caster on the map).')
    aura = {
      ...(auraPreset ? { preset: auraPreset } : {}),
      ...a.aura,
      ...(on ? { on } : {}),
      caster: a.aura?.caster ?? caster?.token,
      name: a.aura?.name ?? (auraPreset ? undefined : name),
      concentration: false,
      hidden: a.aura?.hidden ?? a.hidden
    } as AuraAdd
  }
  return { status, aura }
}

// ---------------------------------------------------------------- adding and ending

/** add_status: put the status on, show its conditions and aura. Returns the text for the GM. */
export async function addStatus(t: Table, a: StatusAdd): Promise<string> {
  const { status: s0, aura } = buildStatus(t, a)
  let status = s0
  // The app may have put this challenge on already, as the Eidolon hit.
  const same = status.look?.startsWith('challenged') && status.caster && statusList(t).find((x) => /^challeng/i.test(x.name) === /^challeng/i.test(status.name) && x.look?.startsWith('challenged') && x.caster && matches(x.caster, status.caster!) && status.targets.every((y) => x.targets.some((z) => matches(z, y))))
  if (same) return `${status.targets.map((x) => x.name).join(', ')}: ${status.name} by ${status.caster!.name} already (id ${same.id}). Nothing was added.`
  const lines: string[] = []
  // A creature concentrates on one thing at a time.
  if (status.concentration && status.caster) {
    const old = concentratingOn(statusList(t), status.caster)
    if (old) lines.push(await endStatusFull(t, old.id, `${status.caster.name} concentrates on ${status.name} instead`))
    const sh = whoSheet(t, status.caster)
    if (sh) {
      if (sh.concentration && sh.concentration.toLowerCase() === status.name.toLowerCase()) status = { ...status, concentrationOn: sh.concentration }
      else {
        if (sh.concentration) lines.push(`${sh.name} stops concentrating on ${sh.concentration}.`)
        await t.sheets.update(sh.id, (x) => setKey(x, t.sheets.system!, 'concentration', status.name))
        status = { ...status, concentrationOn: status.name }
      }
    }
  }
  if (aura) {
    const out = await t.stage.step(() => addAuraStep(t, aura, { managed: true }))
    const auraId = /\(id ([^,)]+)/.exec(out)?.[1]
    if (auraId) status = { ...status, aura: auraId }
    lines.push(out)
  }
  await writeStatuses(t, (list) => [...list, status])
  const visible = !status.hidden
  // Conditions on each target, one after another.
  for (const tg of status.targets) {
    if (!status.conditions.length) continue
    const r = await changeConditions(t, tg, status.conditions, [])
    if (r.added.length) {
      await writeStatuses(t, (list) =>
        list.map((x) => (x.id === status.id ? { ...x, targets: x.targets.map((y) => (whoKey(y) === whoKey(tg) ? { ...y, added: r.added } : y)) } : x))
      )
    }
    const brk = breaksConcentration(r.added)
    if (brk) lines.push(await breakConcentration(t, tg, `is ${brk}`))
  }
  const on = status.targets.map((x) => x.name).join(', ')
  const how = endingText(status)
  const gm = `Added ${status.name} (id ${status.id})${on ? ` on ${on}` : ''}${status.conditions.length ? `: ${status.conditions.join(', ')}` : ''}${how ? `; ${how}` : ''}.`
  if (!status.conditions.length && on) {
    // Nothing else shows it on the map: say it in the log.
    const shown = status.targets.filter((x) => seesWho(t, x)).map((x) => x.name)
    const text = `${status.name}: ${shown.join(', ')}.`
    await t.stage.step(async () => logOutcome(text, gm, visible && shown.length > 0))
  }
  return [gm, ...lines].join(' ')
}

/** Take one target out of a status (a save succeeded, its time is up). Ends the status when nobody is left. */
export async function freeTargetFull(t: Table, id: string, key: string, why: string): Promise<string> {
  const s = statusList(t).find((x) => x.id === id)
  if (!s) return ''
  const r = freeTarget(statusList(t), id, key)
  if (!r.target) return ''
  if (r.empty && !s.aura) return endStatusFull(t, id, why)
  await writeStatuses(t, () => r.list)
  const tg = r.target
  for (const [sheetId, saves] of t.sheets.statusSaves) {
    if (saves.some((p) => p.statusId === id && p.target === key)) {
      t.sheets.statusSaves.set(sheetId, saves.filter((p) => !(p.statusId === id && p.target === key)))
      t.sheets.emit('change')
    }
  }
  const gm = `${tg.name} is free of ${s.name} (${why}).`
  if (r.remove.length) await changeConditions(t, tg, [], r.remove)
  else await t.stage.step(async () => logOutcome(`${tg.name} is free of ${s.name}.`, gm, !s.hidden && seesWho(t, tg)))
  return gm
}

/** End a status: its conditions come off, its aura fades, the caster stops concentrating on it. */
export async function endStatusFull(t: Table, id: string, why: string): Promise<string> {
  const r = endStatus(statusList(t), id)
  const s = r.status
  if (!s) return ''
  await writeStatuses(t, () => r.list)
  // Saves the player still owed for it are no longer needed.
  for (const [sheetId, saves] of t.sheets.statusSaves) {
    if (saves.some((p) => p.statusId === id)) {
      t.sheets.statusSaves.set(sheetId, saves.filter((p) => p.statusId !== id))
      t.sheets.emit('change')
    }
  }
  const visible = !s.hidden
  await t.stage.step(async () => logOutcome(`${s.name} ends.`, '', visible))
  for (const x of r.removed) if (x.remove.length) await changeConditions(t, x.target, [], x.remove)
  if (s.aura && sceneAuras(t.scene).some((a) => a.id === s.aura)) await t.stage.step(() => endAuraStep(t, s.aura!))
  // A spell's creation (Arcane Hand, an arcane eye) fades with it.
  if (s.creation) await fadeCreation(t, s.creation)
  // The caster's sheet stops concentrating on it.
  if (s.concentration && s.caster) {
    const sh = whoSheet(t, s.caster)
    const on = s.concentrationOn ?? s.name
    if (sh?.concentration && sh.concentration.toLowerCase() === on.toLowerCase()) {
      await t.sheets.update(sh.id, (x) => setKey(x, t.sheets.system!, 'concentration', null))
      t.sheets.concentrationChecks.delete(sh.id)
    }
  }
  return `${s.name} ended (${why}).`
}

/** Fade a spell's creation off the map; whoever it held is let go. */
async function fadeCreation(t: Table, tokenId: string): Promise<void> {
  const tok = t.scene?.tokens.find((x) => x.id === tokenId)
  if (!tok) return
  const held = tok.spell?.holding
  await t.stage.step(async () => {
    const wasSeen = !tok.hidden && t.canSee(tok)
    await t.scenes.removeToken(tok.id)
    if (!wasSeen) return { result: `${tok.name} is gone.`, secret: true }
    return { result: `${tok.name} is gone.`, log: { kind: 'hide', text: `${tok.name} fades away.` }, cue: { kind: 'hide', tokenId: tok.id, cell: tok.cell, size: tok.size, color: tok.color, name: tok.name } }
  })
  if (held) {
    const grasp = statusList(t).find((x) => x.name.toLowerCase() === `${tok.name.toLowerCase()}: grasp`)
    if (grasp) await endStatusFull(t, grasp.id, `${tok.name} is gone`)
  }
}

/** A creature's concentration breaks: everything it concentrates on ends. */
export async function breakConcentration(t: Table, w: Who, why: string): Promise<string> {
  const list = statusList(t).filter((s) => s.concentration && s.caster && matches(s.caster, w))
  const sh = whoSheet(t, w)
  const tok = whoToken(t, w)
  const auras = sceneAuras(t.scene).filter((a) => a.concentration && tok && a.caster === tok.id)
  const spell = list[0]?.name ?? sh?.concentration ?? auras[0]?.name
  if (!spell) return ''
  const gm = `${w.name} ${why} and loses concentration on ${spell}.`
  await t.stage.step(async () => logOutcome(`${w.name} loses concentration on ${spell}.`, gm, seesWho(t, w)))
  const lines = [gm]
  for (const s of list) lines.push(await endStatusFull(t, s.id, 'concentration broke'))
  for (const a of auras) if (sceneAuras(t.scene).some((x) => x.id === a.id)) await t.stage.step(() => endAuraStep(t, a.id, ' (concentration broke)'))
  const sh2 = sh ? t.sheets.find(sh.id) : undefined
  if (sh2?.concentration) {
    await t.sheets.update(sh2.id, (x) => setKey(x, t.sheets.system!, 'concentration', null))
  }
  if (sh) t.sheets.concentrationChecks.delete(sh.id)
  return lines.filter(Boolean).join(' ')
}

/** What a creature concentrates on: a status, its sheet, or an aura it made. */
export function concentrationOf(t: Table, w: Who): string | null {
  const s = statusList(t).find((x) => x.concentration && x.caster && matches(x.caster, w))
  if (s) return s.name
  const sh = whoSheet(t, w)
  if (sh?.concentration) return sh.concentration
  const tok = whoToken(t, w)
  const a = tok ? sceneAuras(t.scene).find((x) => x.concentration && x.caster === tok.id) : undefined
  return a?.name ?? null
}

// ---------------------------------------------------------------- saves

/** Roll one save as a stage step (physics dice; secret when the player can't see it). */
async function rollSaveStep(t: Table, formula: string, reason: string, secret: boolean): Promise<{ total: number; nat: number | null }> {
  let total = 0
  let nat: number | null = null
  await t.stage.step(async (id) => {
    const [r] = await t.roll([{ formula, reason }], 'gm', secret, { cueId: id })
    total = r.total
    nat = naturalD20(r)
    if (r.secret) return { result: '', secret: true }
    const text = `${reason}: ${r.breakdown}`
    return { result: text, log: { kind: 'roll', text }, awaitsAck: true, logAfterAck: true, banner: `${reason}: rolling ${r.formula}…` }
  })
  return { total, nat }
}

/** The formula for a creature's save, from its sheet or a bonus. Null when there is neither. */
function saveFormula(t: Table, w: Who, ability: string, bonus: number | undefined): string | null {
  const sh = whoSheet(t, w)
  const sys = t.sheets.system
  if (sh && sys) {
    try {
      return rollSpec(sh, sys, findNamedRoll(sh, sys, `${ability} save`)).formula
    } catch {
      // no such save on the sheet
    }
  }
  if (bonus === undefined) return null
  return `1d20${bonus ? (bonus > 0 ? `+${bonus}` : `${bonus}`) : ''}`
}

/** A save the player owes for their own creature (shown as a banner on their sheet). */
export interface PendingSave {
  statusId: string
  target: string
  ability: string
  dc: number
  name: string
  mode?: 'normal' | 'advantage' | 'disadvantage'
}

/** The repeating save of one target: rolled now for the GM's creatures, asked of the player for theirs. */
export async function statusSave(t: Table, id: string, key: string): Promise<string> {
  const s = statusList(t).find((x) => x.id === id)
  const tg = s?.targets.find((x) => whoKey(x) === key)
  if (!s || !tg || !s.save) return ''
  const ab = ABILITY_NAMES[s.save.ability]
  const sh = whoSheet(t, tg)
  if (isPlayers(t, tg) && sh) {
    const list = t.sheets.statusSaves.get(sh.id) ?? []
    if (!list.some((p) => p.statusId === id)) {
      t.sheets.statusSaves.set(sh.id, [...list, { statusId: id, target: key, ability: s.save.ability, dc: s.save.dc, name: s.name, ...(s.save.mode ? { mode: s.save.mode } : {}) }])
      t.sheets.emit('change')
    }
    return `${tg.name} must make a ${ab} save DC ${s.save.dc} against ${s.name} (the player has a button for it).`
  }
  const f0 = saveFormula(t, tg, s.save.ability, tg.saveBonus)
  if (!f0) return `${tg.name} should make a ${ab} save DC ${s.save.dc} against ${s.name}: roll it yourself (no sheet or save bonus).`
  const formula = withMode(f0, s.save.mode)
  const secret = !!s.hidden || !seesWho(t, tg)
  const { total, nat } = await rollSaveStep(t, formula, `${tg.name}: ${ab} save against ${s.name} (DC ${s.save.dc})`, secret)
  return resolveSave(t, id, key, total, nat)
}

/** A save was rolled: free the target (or end the status) on a success. */
export async function resolveSave(t: Table, id: string, key: string, total: number, nat: number | null = null): Promise<string> {
  const s = statusList(t).find((x) => x.id === id)
  const tg = s?.targets.find((x) => whoKey(x) === key)
  if (!s || !tg || !s.save) return ''
  const ab = ABILITY_NAMES[s.save.ability]
  if (!passes(total, s.save.dc, nat, naturalsCount(t))) return `${tg.name} rolled ${total} on the ${ab} save against ${s.name} (DC ${s.save.dc}): failed, still affected.`
  const head = `${tg.name} rolled ${total} on the ${ab} save against ${s.name} (DC ${s.save.dc}): success.`
  const more = s.save.ends === 'status' ? await endStatusFull(t, id, `${tg.name} made the save`) : await freeTargetFull(t, id, key, 'made the save')
  return `${head} ${more}`.trim()
}

// ---------------------------------------------------------------- turns

/** Statuses at a turn boundary: saves, endings, reminders. Plays as steps; returns lines for the GM. */
export async function statusesAtTurn(t: Table, phase: 'start' | 'end', c: Combat): Promise<string[]> {
  const entry = c.entries[c.turn]
  if (!entry || !statusList(t).length) return []
  const who = entryWho(t, entry)
  const fight = c.entries.map((e) => entryWho(t, e))
  const r = turnBoundary(statusList(t), phase, {
    who,
    newRound: phase === 'start' && c.turn === 0,
    inFight: (w) => fight.some((f) => matches(f, clockOf(t, w, fight))),
    isNow: (w) => matches(clockOf(t, w, fight), who)
  })
  await writeStatuses(t, () => r.list)
  const lines: string[] = []
  for (const act of r.actions) lines.push(await doTurnAction(t, act))
  return lines.filter(Boolean)
}

async function doTurnAction(t: Table, a: TurnAction): Promise<string> {
  const s = statusList(t).find((x) => x.id === a.id)
  if (!s) return ''
  switch (a.kind) {
    case 'end':
      return endStatusFull(t, a.id, `it lasts until ${a.why}`)
    case 'expired':
      return endStatusFull(t, a.id, 'its time ran out')
    case 'free':
      return freeTargetFull(t, a.id, a.target, `it lasts until ${a.why}`)
    case 'save':
      return statusSave(t, a.id, a.target)
    case 'remind': {
      const tg = s.targets.find((x) => whoKey(x) === a.target)
      return `Reminder, ${s.name} on ${tg?.name ?? 'its target'}: ${a.text}`
    }
  }
}

/** The fight ended: statuses that last a minute or less end with it. */
export async function statusesAfterFight(t: Table): Promise<string[]> {
  const lines: string[] = []
  for (const s of endsWithFight(statusList(t))) lines.push(await endStatusFull(t, s.id, 'the fight is over'))
  const left = statusList(t)
  if (left.length) lines.push(`Still running: ${left.map((s) => `${s.name} (id ${s.id}${s.rounds !== undefined ? `, ${s.rounds} rounds` : ''})`).join(', ')}. End them with end_status when they are over.`)
  return lines.filter(Boolean)
}

// ---------------------------------------------------------------- damage and conditions

/**
 * After damage: a concentrating creature saves (the app rolls for the GM's creatures; the player
 * has a button for their own), and 0 HP or an incapacitating condition ends concentration.
 * Returns a follow-up for the stage (or undefined when nothing applies).
 */
export function concentrationAfter(t: Table, w: Who, opts: { damage?: number; hp?: number; conditions?: string[] }): (() => Promise<string>) | undefined {
  const spell = concentrationOf(t, w)
  if (!spell) return undefined
  if (opts.hp === 0) return () => breakConcentration(t, w, 'drops to 0 HP')
  const brk = opts.conditions ? breaksConcentration(opts.conditions) : null
  if (brk) return () => breakConcentration(t, w, `is ${brk}`)
  if (!opts.damage || opts.damage >= 0) return undefined
  if (isPlayers(t, w)) return undefined
  const dc = concentrationDc(opts.damage)
  return async () => {
    const sh = whoSheet(t, w)
    const sys = t.sheets.system
    let formula: string | null = null
    if (sh && sys?.concentration) {
      try {
        formula = rollSpec(sh, sys, { kind: 'concentration' }).formula
      } catch {
        formula = null
      }
    }
    if (!formula) {
      const st = statusList(t).find((x) => x.concentration && x.caster && matches(x.caster, w))
      if (st?.conSave !== undefined) formula = `1d20${st.conSave ? (st.conSave > 0 ? `+${st.conSave}` : `${st.conSave}`) : ''}`
    }
    if (!formula) return `${w.name} is concentrating on ${spell}: Constitution save DC ${dc}. Roll it yourself (give con_save in add_status and the app rolls it).`
    if (sh) t.sheets.concentrationChecks.delete(sh.id)
    const { total, nat } = await rollSaveStep(t, formula, `${w.name}: Concentration on ${spell} (DC ${dc})`, !seesWho(t, w))
    if (passes(total, dc, nat, naturalsCount(t))) return `${w.name} rolled ${total} for concentration (DC ${dc}): keeps concentrating on ${spell}.`
    return `${w.name} rolled ${total} for concentration (DC ${dc}): failed. ${await breakConcentration(t, w, 'fails the concentration save')}`
  }
}

/**
 * Something outside a GM turn changed a sheet (the player's own edits, another tool): a status whose
 * caster's sheet stops concentrating on it ends, played on the stage after whatever is playing.
 * So does the challenge of an Eidolon at 0 HP: it is banished.
 */
export function checkStatusConcentration(t: Table): void {
  for (const s of statusList(t)) {
    if (!s.caster || t.statusEnding.has(s.id)) continue
    const sh = whoSheet(t, s.caster)
    if (!sh) continue
    const banished = !!sh.eidolon && sh.hp.current === 0 && !!s.look?.startsWith('challenged')
    if (!banished && (!s.concentration || !s.concentrationOn || sh.concentration?.toLowerCase() === s.concentrationOn.toLowerCase())) continue
    t.statusEnding.add(s.id)
    void t.stage
      .single(async () => {
        const gm = await endStatusFull(t, s.id, banished ? `${sh.name} is banished` : `${sh.name} stopped concentrating`)
        if (gm) await t.events.append('effect', gm)
        return { result: gm, secret: true }
      }, { anyTab: true })
      .catch((err) => console.error('statuses', err))
      .finally(() => t.statusEnding.delete(s.id))
  }
}

/** The player's own sheet change: 0 HP or an incapacitating condition ends their concentration. */
export async function sheetBreaksConcentration(t: Table, sheetId: string): Promise<string | null> {
  const sh = t.sheets.find(sheetId)
  if (!sh?.concentration) return null
  const brk = sh.hp.current === 0 ? 'drops to 0 HP' : breaksConcentration(sh.conditions) ? `is ${breaksConcentration(sh.conditions)}` : null
  if (!brk) return null
  const spell = sh.concentration
  await t.sheets.update(sh.id, (x) => setKey(x, t.sheets.system!, 'concentration', null))
  t.sheets.concentrationChecks.delete(sh.id)
  return `${sh.name} ${brk} and loses concentration on ${spell}.`
}

// ---------------------------------------------------------------- the player's part

/** The player rolls the repeating save their own character owes. */
export async function playerStatusSave(t: Table, sheetId: string): Promise<void> {
  const list = t.sheets.statusSaves.get(sheetId) ?? []
  const p = list[0]
  if (!p) throw new TableError('There is no save to roll.')
  const sh = t.sheets.require(sheetId)
  const formula = withMode(saveFormula(t, { sheet: sh.id, name: sh.name }, p.ability, undefined) ?? '1d20', p.mode)
  const ab = ABILITY_NAMES[p.ability as keyof typeof ABILITY_NAMES] ?? p.ability
  const [r] = await t.roll([{ formula, reason: `${sh.name}: ${ab} save against ${p.name} (DC ${p.dc})` }], 'player')
  t.sheets.statusSaves.set(sheetId, list.slice(1))
  t.sheets.emit('change')
  await inspirationOnOne(t, sh, naturalD20(r))
  void t.stage
    .single(async () => {
      const gm = await resolveSave(t, p.statusId, p.target, r.total, naturalD20(r))
      await t.events.append('effect', `${t.playerName} rolled ${r.total}. ${gm}`)
      return { result: gm, secret: true }
    }, { anyTab: true })
    .catch((err) => console.error('statuses', err))
}

export function playerDismissStatusSave(t: Table, sheetId: string): void {
  const list = t.sheets.statusSaves.get(sheetId) ?? []
  t.sheets.statusSaves.set(sheetId, list.slice(1))
  t.sheets.emit('change')
}

/** The player ends a status their own creature made. */
export async function playerEndStatus(t: Table, id: string): Promise<void> {
  const s = statusList(t).find((x) => x.id === id)
  if (!s || s.hidden) throw new TableError('That effect is not running.')
  if (!s.caster || !isPlayers(t, s.caster)) throw new TableError(`${s.name} isn't yours to end.`)
  await t.stage.single(async () => {
    const gm = await endStatusFull(t, id, `${t.playerName} ended it`)
    await t.events.append('effect', gm)
    return { result: gm, secret: true }
  }, { anyTab: true })
}

// ---------------------------------------------------------------- what the player and the GM see

/** Chips for each initiative entry the player can see. */
export function statusChips(t: Table, entries: InitiativeEntry[]): Record<string, StatusChip[]> {
  const out: Record<string, StatusChip[]> = {}
  const list = statusList(t).filter((s) => !s.hidden)
  for (const e of entries) {
    if (e.hidden) continue
    const w = entryWho(t, e)
    const chips: StatusChip[] = []
    for (const s of list) {
      const mine = !!s.caster && isPlayers(t, s.caster)
      const tg = s.targets.find((x) => matches(x, w))
      if (tg) {
        const by = s.caster && seesWho(t, s.caster) ? ` from ${s.caster.name}` : ''
        const how = endingText({ ...s, caster: s.caster && seesWho(t, s.caster) ? s.caster : undefined })
        chips.push({
          id: s.id,
          name: s.name,
          conditions: s.conditions,
          ...(s.rounds !== undefined ? { rounds: s.rounds } : {}),
          tip: [`${s.name}${by}`, s.effect, how].filter(Boolean).join('. '),
          // Concentration spells are ended from the caster's ◈ chip.
          ...(mine && !s.concentration ? { mine: true } : {})
        })
      }
      if (s.concentration && s.caster && matches(s.caster, w)) {
        chips.push({
          id: s.id,
          name: s.name,
          conditions: [],
          concentration: true,
          ...(s.rounds !== undefined ? { rounds: s.rounds } : {}),
          tip: `Concentrating on ${s.name}${s.targets.length ? ` (on ${s.targets.filter((x) => seesWho(t, x)).map((x) => x.name).join(', ') || 'someone'})` : ''}`,
          ...(mine ? { mine: true } : {})
        })
      }
    }
    // Concentration kept on a sheet without a status (a spell cast from the sheet).
    const sh = whoSheet(t, w)
    if (sh?.concentration && !chips.some((c) => c.concentration) && (isShown(sh) || seesWho(t, w))) {
      chips.push({ id: `sheet:${sh.id}`, name: sh.concentration, conditions: [], concentration: true, tip: `Concentrating on ${sh.concentration}` })
    }
    if (chips.length) out[e.id] = chips
  }
  return out
}

/** One line per status for the GM. */
export function describeStatuses(t: Table): string {
  const list = statusList(t)
  if (!list.length) return 'No statuses are running.'
  return list
    .map((s) => {
      const bits = [
        `${s.name} (id ${s.id})`,
        s.caster ? `from ${s.caster.name}` : '',
        s.targets.length ? `on ${s.targets.map((x) => `${x.name}${x.added.length ? ` [${x.added.join(', ')}]` : ''}`).join(', ')}` : 'no targets',
        s.conditions.length ? `gives ${s.conditions.join(', ')}` : '',
        endingText(s),
        s.aura ? `aura ${s.aura}` : '',
        s.reminder ? `reminder at ${s.reminder.when} of turn: ${s.reminder.text}` : '',
        s.hidden ? 'hidden from the player' : '',
        s.note ? `note: ${s.note}` : ''
      ].filter(Boolean)
      return `- ${bits.join('; ')}.`
    })
    .join('\n')
}

/** Statuses on (and kept up by) one creature, for the GM's initiative list. */
export function statusesFor(t: Table, e: InitiativeEntry): string {
  const w = entryWho(t, e)
  const bits: string[] = []
  for (const s of statusList(t)) {
    if (s.targets.some((x) => matches(x, w))) bits.push(`${s.name}${s.rounds !== undefined ? ` ${s.rounds} rds` : ''}`)
    if (s.concentration && s.caster && matches(s.caster, w)) bits.push(`concentrating on ${s.name}`)
  }
  const sh = whoSheet(t, w)
  if (sh?.concentration && !bits.some((b) => b.startsWith('concentrating'))) bits.push(`concentrating on ${sh.concentration}`)
  return bits.length ? ` [${bits.join('; ')}]` : ''
}

/** Change a status's lasting look or its creation token (the map redraws). */
export async function updateStatusLook(t: Table, id: string, patch: { look?: string | null; creation?: string | null }): Promise<void> {
  await writeStatuses(t, (list) =>
    list.map((x) => {
      if (x.id !== id) return x
      const next: Status = { ...x }
      if (patch.look !== undefined) {
        if (patch.look === null) delete next.look
        else next.look = patch.look
      }
      if (patch.creation !== undefined) {
        if (patch.creation === null) delete next.creation
        else next.creation = patch.creation
      }
      return next
    })
  )

}

/** update_status. */
export async function updateStatus(t: Table, u: StatusUpdate): Promise<string> {
  const s = findStatus(t, u.id)
  let next: Status = { ...s }
  if (u.rounds !== undefined) next.rounds = u.rounds === null ? undefined : u.rounds
  if (u.hidden !== undefined) next.hidden = u.hidden
  if (u.note !== undefined) next.note = u.note
  if (u.effect !== undefined) next.effect = u.effect
  if (u.save_dc !== undefined) {
    if (!s.save) throw new TableError(`${s.name} has no repeating save.`)
    next.save = { ...s.save, dc: u.save_dc }
  }
  const newTargets = (u.add_targets ?? []).map((r) => resolveWho(t, r)).filter((w) => !s.targets.some((x) => matches(x, w)))
  next.targets = [...s.targets, ...newTargets.map((w) => ({ ...w, added: [] }))]
  next = StatusSchema.parse(Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)))
  await writeStatuses(t, (list) => list.map((x) => (x.id === s.id ? next : x)))
  const lines = [`Updated ${s.name}.`]
  for (const tg of newTargets) {
    if (!s.conditions.length) continue
    const r = await changeConditions(t, tg, s.conditions, [])
    if (r.added.length) {
      await writeStatuses(t, (list) => list.map((x) => (x.id === s.id ? { ...x, targets: x.targets.map((y) => (whoKey(y) === whoKey(tg) ? { ...y, added: r.added } : y)) } : x)))
    }
  }
  if (newTargets.length) lines.push(`Now also on ${newTargets.map((w) => w.name).join(', ')}.`)
  return lines.join(' ')
}
