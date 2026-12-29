import type { Table } from './table'
import { TableError } from './jsonStore'
import { loadClasses } from './levelUpService'
import {
  aspectChanges,
  eidolonClassOf,
  eidolonContext,
  eidolonProblems,
  eidolonStats,
  eidolonView,
  followEidolon,
  guessEidolon,
  onlyAdds,
  type EidolonContext,
  type EidolonSetupView,
  type EidolonView
} from '../shared/eidolon'
import { EidolonRecordSchema, type EidolonRecord } from '../shared/eidolonRules'
import type { ClassLibrary } from '../shared/levelUp'
import { isShown, makeCalc, playerRuns, slugId, type Sheet, type SystemSheet } from '../shared/sheet'
import { diffSheets, rest, type Patch } from '../shared/sheetOps'

// Eidolons on the main side: setting one up, changing its aspects after a Long Rest, and what a Summoner's rest or
// new level does to it. The numbers themselves are worked out whenever a sheet is saved (sheets.ts).

type Who = 'player' | 'gm'

const system = (t: Table): SystemSheet => {
  if (!t.sheets.system) throw new TableError('This campaign has no sheet layout.')
  return t.sheets.system
}

const masterOf = (t: Table, rec: EidolonRecord): Sheet | undefined => (rec.master ? t.sheets.find(rec.master) : undefined)

/** Whose Eidolon this sheet is (none for an ordinary creature, or an Eidolon without a Summoner's sheet). */
export const summonerOf = (t: Table, s: Sheet): Sheet | undefined => (s.eidolon ? masterOf(t, s.eidolon) : undefined)

function contextOf(t: Table, rec: EidolonRecord, lib: ClassLibrary, master = masterOf(t, rec)): EidolonContext {
  if (rec.master && !master) throw new TableError(`Its Summoner's sheet ("${rec.master}") is not there.`)
  const ctx = eidolonContext(rec, master, system(t), lib)
  if (!ctx) throw new TableError(master ? `${master.name} has no class with an Eidolon.` : `There are no Eidolon rules for the class "${rec.classId}", or its level is missing.`)
  return ctx
}

/** The Eidolons bound to this Summoner's sheet. */
export const eidolonsOf = (t: Table, masterId: string): Sheet[] => t.sheets.list().filter((s) => s.eidolon?.master?.toLowerCase() === masterId.toLowerCase())

/** A companion's sheet written by hand that looks like this Summoner's Eidolon. */
const handWritten = (t: Table): Sheet | undefined => t.sheets.list().find((s) => s.kind === 'companion' && !s.eidolon && isShown(s) && /\beidolon\b/i.test(s.subtitle ?? ''))

function check(raw: unknown): EidolonRecord {
  const r = EidolonRecordSchema.safeParse(raw)
  if (!r.success) throw new TableError(`That isn't a valid Eidolon: ${r.error.issues.slice(0, 4).map((i) => `${i.path.join('.') || 'record'}: ${i.message}`).join('; ')}`)
  return r.data
}

function forPlayer(s: Sheet, who: Who): void {
  if (who === 'player' && (!isShown(s) || !playerRuns(s))) throw new TableError(`${s.name}'s sheet is run by the GM.`)
}

/** What the Aspects tab shows, with a draft of the changes worked out. */
export async function viewEidolon(t: Table, sheetId: string, draft?: unknown, who: Who = 'player'): Promise<EidolonView> {
  const lib = await loadClasses(t)
  const s = t.sheets.require(sheetId)
  if (!s.eidolon) throw new TableError(`${s.name} is not set up as an Eidolon.`)
  forPlayer(s, who)
  return eidolonView(s, draft ? keepFixed(s.eidolon, check(draft)) : s.eidolon, contextOf(t, s.eidolon, lib))
}

/** The parts of the record that a change of aspects or gear can't touch. */
const keepFixed = (now: EidolonRecord, next: EidolonRecord): EidolonRecord => {
  const { master: _m, summoner: _s, classId: _c, bonus: _b, unlocked: _u, spent: _p, typed: _t, form: _f, skill: _k, ...free } = next
  const out: EidolonRecord = { ...now, ...free }
  for (const k of ['size', 'attackName', 'weapon', 'shield'] as const) if (next[k] === undefined) delete out[k]
  return out
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

function refuseNew(before: EidolonRecord | undefined, after: EidolonRecord, ctx: EidolonContext): void {
  const old = new Set(before ? eidolonProblems(before, ctx) : [])
  const fresh = eidolonProblems(after, ctx).filter((p) => !old.has(p))
  if (fresh.length) throw new TableError(fresh.join(' '))
}

/** What changed, in words: aspects by name, then the numbers. */
function changeLines(before: EidolonRecord, was: EidolonContext, after: EidolonRecord, ctx: EidolonContext): string[] {
  const out = aspectChanges(before.aspects, after.aspects, ctx)
  try {
    const old = new Map(eidolonStats(before, was))
    for (const [label, v] of eidolonStats(after, ctx)) if (old.get(label) !== v) out.push(`${label} ${old.get(label)} → ${v}`)
  } catch {
    // The old form is gone from the rules: there is nothing to compare with.
  }
  return out
}

/**
 * Change an Eidolon's aspects or gear. Aspects move only while they are open (after a Long Rest); `done` closes
 * them again. The GM may do it at any time, and with `force` past the rules (a house rule, a gift).
 */
export async function setEidolon(t: Table, sheetId: string, raw: unknown, opts: { who: Who; done?: boolean; force?: boolean; free?: Partial<EidolonRecord> }): Promise<{ lines: string[] }> {
  const lib = await loadClasses(t)
  const s = t.sheets.require(sheetId)
  if (!s.eidolon) throw new TableError(`${s.name} is not set up as an Eidolon.`)
  forPlayer(s, opts.who)
  const next = check(raw)
  let lines: string[] = []
  const ch = await t.sheets.update(s.id, (cur) => {
    const now = cur.eidolon!
    const after: EidolonRecord = { ...keepFixed(now, next), ...(opts.who === 'gm' ? opts.free : {}) }
    if (opts.who === 'player' && !now.unlocked && !same(now.aspects, after.aspects)) throw new TableError(`${cur.name}'s aspects can be changed after a Long Rest.`)
    const ctx = contextOf(t, now, lib)
    if (!opts.force) refuseNew(now, after, contextOf(t, after, lib))
    if (opts.done) delete after.unlocked
    lines = changeLines(now, ctx, after, contextOf(t, after, lib))
    return { ...cur, eidolon: after }
  })
  if (!ch.patches.length) return { lines: [] }
  const what = lines.length ? lines.join('; ') : opts.done ? 'its aspects stay as they are' : 'its gear changed'
  if (opts.who === 'player') await t.sheetDone(ch, `${t.playerName} changed ${s.name}: ${what}.`, `${s.name}: ${lines.length ? lines.slice(0, 2).join('; ') : 'aspects confirmed'}`.slice(0, 120), lines.length ? `${s.name}: ${what}.` : null)
  return { lines }
}

/** Open an Eidolon's aspects for changing, or close them. */
export async function unlockEidolon(t: Table, sheetId: string, open: boolean): Promise<void> {
  await t.sheets.update(t.sheets.require(sheetId).id, (s) => {
    if (!s.eidolon) throw new TableError(`${s.name} is not set up as an Eidolon.`)
    const { unlocked: _u, ...rec } = s.eidolon
    return { ...s, eidolon: open ? { ...rec, unlocked: true } : rec }
  })
}

/** A fight starts: the time for changing aspects is over. */
export async function closeEidolons(t: Table): Promise<void> {
  for (const s of t.sheets.list()) if (s.eidolon?.unlocked) await unlockEidolon(t, s.id, false)
}

// ---------------------------------------------------------------- setting one up

function setupBase(t: Table, masterId: string, lib: ClassLibrary, sheetId?: string): { master: Sheet; old?: Sheet; ctx: EidolonContext; rec: EidolonRecord; used: string[] } {
  const sys = system(t)
  const master = t.sheets.require(masterId)
  const own = eidolonClassOf(master, lib)
  if (!own) throw new TableError(`${master.name} has no class with an Eidolon.`)
  const old = sheetId ? t.sheets.require(sheetId) : undefined
  if (old?.eidolon) throw new TableError(`${old.name} is set up already.`)
  if (old && old.kind === 'pc') throw new TableError(`${old.name} is a character, not an Eidolon.`)
  const first: EidolonRecord = { master: master.id, classId: own.cls.id, form: own.cls.eidolon!.forms[0].id, aspects: [] }
  const ctx = eidolonContext(first, master, sys, lib)!
  const g = old ? guessEidolon(old, master, ctx) : { rec: first, used: [] }
  return { master, ...(old ? { old } : {}), ctx, rec: g.rec, used: g.used }
}

/** The set-up page: from the hand-written sheet when there is one, with the player's draft over it. */
export async function eidolonSetupView(t: Table, masterId: string, draft?: unknown): Promise<EidolonSetupView> {
  const lib = await loadClasses(t)
  const master = t.sheets.require(masterId)
  if (!playerRuns(master)) throw new TableError(`${master.name}'s sheet is run by the GM.`)
  if (eidolonsOf(t, master.id).length) throw new TableError(`${master.name} has an Eidolon already.`)
  const old = master.kind === 'pc' ? handWritten(t) : undefined
  const b = setupBase(t, master.id, lib, old?.id)
  const rec = draft ? { ...check(draft), master: master.id, classId: b.ctx.cls.id } : b.rec
  const v = eidolonView({ id: old?.id ?? '', name: old?.name ?? '' }, rec, b.ctx)
  if (!old) return v
  const calc = makeCalc(old, system(t))
  return {
    ...v,
    from: {
      id: old.id,
      name: old.name,
      numbers: [
        { label: 'Max HP', value: String(old.hp.max) },
        { label: 'AC', value: String(calc.num('ac')) },
        { label: 'Speed', value: calc.text('speed') }
      ]
    }
  }
}

/** Turn a hand-written sheet into an Eidolon's sheet that follows its Summoner, or make a new one. */
export async function setupEidolon(
  t: Table,
  a: { master?: string; sheet?: string; name?: string; record: unknown },
  opts: { who: Who; force?: boolean }
): Promise<{ sheetId: string; lines: string[] }> {
  const lib = await loadClasses(t)
  const sys = system(t)
  const given = check(a.record)
  let rec: EidolonRecord
  let ctx: EidolonContext
  let used: string[] = []
  const master = a.master ? t.sheets.require(a.master) : undefined
  if (master) {
    if (opts.who === 'player' && master.kind !== 'pc') throw new TableError(`${master.name}'s sheet is run by the GM.`)
    if (opts.who === 'player' && eidolonsOf(t, master.id).length) throw new TableError(`${master.name} has an Eidolon already.`)
    // The player sets up their own companion, never a sheet of somebody else's.
    if (opts.who === 'player' && a.sheet && a.sheet !== handWritten(t)?.id) throw new TableError('That sheet is run by the GM.')
    const b = setupBase(t, master.id, lib, a.sheet)
    rec = { ...given, master: master.id, classId: b.ctx.cls.id }
    used = b.used
    ctx = contextOf(t, rec, lib)
  } else {
    if (opts.who === 'player') throw new TableError('Say whose Eidolon it is.')
    rec = given
    ctx = contextOf(t, rec, lib)
  }
  if (opts.who === 'player') {
    delete rec.bonus
    delete rec.typed
    delete rec.spent
  }
  delete rec.unlocked
  if (!opts.force) refuseNew(undefined, rec, ctx)

  let sheet: Sheet
  if (a.sheet) {
    const ch = await t.sheets.update(a.sheet, (s) => {
      const next: Sheet = {
        ...s,
        ...(a.name?.trim() ? { name: a.name.trim() } : {}),
        features: s.features.filter((f) => !used.includes(f.id)),
        actions: s.actions.filter((x) => !used.includes(`action:${x.id}`)),
        eidolon: rec
      }
      delete next.layout
      // Keep a wound as it is: the new maximum doesn't heal.
      const whole = s.hp.current >= s.hp.max
      const f = followEidolon(next, ctx)
      f.hp = { ...f.hp, current: whole ? f.hp.max : Math.min(s.hp.current, f.hp.max) }
      // Typed-over numbers that the rules now give by themselves.
      for (const k of Object.keys(f.overrides)) {
        const { [k]: v, ...others } = f.overrides
        if (makeCalc({ values: f.values, overrides: others }, sys).num(k) === v) f.overrides = others
      }
      return f
    })
    sheet = ch.after
    if (opts.who === 'player') await t.sheetDone(ch, `${t.playerName} set up ${sheet.name}'s Eidolon sheet: ${sheet.subtitle}. It now follows ${master?.name}, and ${t.playerName} runs it.`, `set up ${sheet.name}'s Eidolon sheet`, null)
  } else {
    const name = a.name?.trim()
    if (!name) throw new TableError('Give the Eidolon a name.')
    let id = slugId(name)
    for (let n = 2; t.sheets.find(id); n++) id = `${slugId(name)}-${n}`
    const base: Sheet = { schemaVersion: 1, id, name: name.slice(0, 80), kind: opts.who === 'player' || master?.kind === 'pc' ? 'companion' : 'npc', values: { languages: "Understands its Summoner's languages" }, overrides: {}, hp: { current: 0, max: 0, temp: 0 }, conditions: [], resources: [], actions: [], spells: [], features: [], inventory: [], notes: '', eidolon: rec }
    const f = followEidolon(base, ctx)
    sheet = await t.sheets.create({ ...f, hp: { ...f.hp, current: f.hp.max } })
    if (opts.who === 'player') await t.events.append('sheet', `${t.playerName} made ${sheet.name}'s Eidolon sheet (${sheet.subtitle}), bound to ${master?.name}. ${t.playerName} runs it.`)
  }
  // Half the Bond Dice come back on a Short Rest: the class file says so, an older sheet doesn't yet.
  if (master) {
    const half = (ctx.cls.resources ?? []).filter((r) => r.shortRegain).map((r) => r.name.toLowerCase())
    if (master.resources.some((r) => half.includes(r.name.toLowerCase()) && !r.shortRegain))
      await t.sheets.update(master.id, (s) => ({ ...s, resources: s.resources.map((r) => (half.includes(r.name.toLowerCase()) && !r.shortRegain ? { ...r, shortRegain: ctx.cls.resources!.find((x) => x.name.toLowerCase() === r.name.toLowerCase())!.shortRegain } : r)) }))
  }
  return { sheetId: sheet.id, lines: eidolonStats(rec, ctx).map(([k, v]) => `${k} ${v}`) }
}

// ---------------------------------------------------------------- its Summoner rests

/** The Eidolon after its Summoner's rest: a Long Rest restores it and opens its aspects; a Short Rest can bring back a fallen one. */
export function restedEidolon(s: Sheet, sys: SystemSheet, key: string, recall = true): { sheet: Sheet; lines: string[] } {
  const def = sys.rests[key]
  const r = rest(s, sys, key)
  const lines = r.lines.map((l) => `${s.name}: ${l}`)
  const out = r.sheet
  if (def.hpToMax && out.eidolon) {
    out.eidolon = { ...out.eidolon, unlocked: true }
    lines.push(`${s.name}: its aspects can be changed`)
  } else if (recall && def.resets.includes('short') && s.hp.current === 0 && s.hp.max > 1) {
    out.hp = { ...out.hp, current: Math.floor(s.hp.max / 2) }
    lines.push(`${s.name} returns with ${out.hp.current} HP (Rushed Recall)`)
  }
  return { sheet: out, lines }
}

export async function restEidolons(t: Table, masterId: string, key: string, recall = true): Promise<{ lines: string[]; more: { sheetId: string; patches: Patch[] }[] }> {
  const sys = system(t)
  const lines: string[] = []
  const more: { sheetId: string; patches: Patch[] }[] = []
  for (const e of eidolonsOf(t, masterId)) {
    const ch = await t.sheets.update(e.id, (s) => {
      const r = restedEidolon(s, sys, key, recall)
      lines.push(...r.lines)
      return r.sheet
    })
    if (ch.patches.length) more.push({ sheetId: e.id, patches: ch.patches })
  }
  return { lines, more }
}

// ---------------------------------------------------------------- its Summoner gains a level

export interface EidolonLevel {
  sheet: Sheet
  record: EidolonRecord
  was: EidolonContext
  ctx: EidolonContext
  lines: string[]
}

/** The Eidolon at its Summoner's new level, with the new aspects picked. New points only, unless its aspects are open. */
export function levelledEidolon(t: Table, lib: ClassLibrary, before: Sheet, after: Sheet, draft: unknown, opts: { strict: boolean }): EidolonLevel | null {
  const e = eidolonsOf(t, before.id)[0]
  if (!e?.eidolon) return null
  const sys = system(t)
  const was = eidolonContext(e.eidolon, before, sys, lib)
  const ctx = eidolonContext(e.eidolon, after, sys, lib)
  if (!was || !ctx || (was.level === ctx.level && was.chaMod === ctx.chaMod)) return null
  const record = draft ? keepFixed(e.eidolon, check(draft)) : e.eidolon
  if (opts.strict) {
    if (!e.eidolon.unlocked && !onlyAdds(e.eidolon.aspects, record.aspects)) throw new TableError(`${e.name}'s older aspects can be changed after a Long Rest; now you only add to them.`)
    refuseNew(e.eidolon, record, ctx)
  }
  return { sheet: e, record, was, ctx, lines: changeLines(e.eidolon, was, record, ctx).map((l) => `${e.name}: ${l}`) }
}

/** After its Summoner's sheet took the level: write the new aspects, and say what changed since `before` (for Undo). */
export async function writeEidolonLevel(t: Table, l: EidolonLevel): Promise<{ sheetId: string; patches: Patch[] }> {
  const before = l.sheet
  const ch = await t.sheets.update(before.id, (s) => ({ ...s, eidolon: { ...s.eidolon!, aspects: l.record.aspects } }))
  return { sheetId: before.id, patches: diffSheets(before, ch.after) }
}
