import { ipcMain } from 'electron'
import { playerSheetAction, restPreview } from '../sheetActions'
import { z } from 'zod'
import { str, type IpcContext } from './context'
import { TableError } from '../jsonStore'
import { eidolonSetupView, setEidolon, setupEidolon, viewEidolon } from '../eidolonService'
import { EidolonRecordSchema } from '../../shared/eidolonRules'
import { levelUpEidolon, levelUpView, playerLevelUp, previewLevelUp, rollLevelUpHp } from '../levelUpService'
import { ABILITIES, SheetClassSchema } from '../../shared/classes'
import type { LevelUpRequest, Pick } from '../../shared/levelUp'
import { pf2ePlayerApply, pf2ePreview, pf2eView } from '../pf2eLevelUpService'

const PickSchema = z.union([
  z.array(z.string().max(120)).max(30),
  z.object({ asi: z.partialRecord(z.enum(ABILITIES), z.number().int().min(0).max(2)) }),
  z.object({ feat: z.string().max(120), ability: z.enum(ABILITIES).nullable().optional() })
])
const PicksSchema = z.record(z.string().max(200), PickSchema)
const ClassesSchema = z.array(SheetClassSchema).max(13)
const LevelUpRequestSchema = z.object({
  classId: z.string().min(1).max(80),
  hp: z.discriminatedUnion('mode', [z.object({ mode: z.literal('fixed') }), z.object({ mode: z.literal('roll'), roll: z.number().int().optional() })]),
  picks: PicksSchema.optional(),
  classes: ClassesSchema.optional(),
  eidolon: EidolonRecordSchema.optional()
})
const EidolonSetupSchema = z.object({ sheet: z.string().max(80).optional(), name: z.string().max(80).optional(), record: EidolonRecordSchema })
const Pf2ePicksSchema = z.record(z.string().max(60), z.union([z.string().max(200), z.array(z.string().max(200)).max(20)]))
const Pf2eModeSchema = z.enum(['build', 'level'])
const ViewSchema = z.object({ classId: z.string().max(80).optional(), picks: PicksSchema.optional(), classes: ClassesSchema.optional() })

type Res<T> = { ok: true; value: T } | { ok: false; error: string }

/** Character sheets: the view, the player's sheet actions and rest previews. */
export function registerSheetsIpc(ctx: IpcContext): void {
  ipcMain.handle('sheets:get', () => ctx.table()?.sheetsView() ?? { sheets: [], system: null, problems: [], undo: null })
  ipcMain.handle('sheets:act', async (_e, id: unknown, action: unknown) => {
    const table = ctx.table()
    if (!table) return { ok: false, error: 'No campaign is open.' }
    if (typeof id !== 'string' || id.length > 80) return { ok: false, error: 'Bad request.' }
    try {
      return await playerSheetAction(table, id, action)
    } catch (err) {
      console.error(err)
      return { ok: false, error: 'Something went wrong; see the log.' }
    }
  })
  ipcMain.handle('sheets:restPreview', (_e, id: unknown, rest: unknown) => {
    const table = ctx.table()
    if (!table) return { ok: false, error: 'No campaign is open.' }
    if (!str(id, 80) || !str(rest, 30)) return { ok: false, error: 'Bad request.' }
    return restPreview(table, id, rest)
  })

  // Level-up wizard. The window isn't trusted: everything is checked again here and in the engine.
  const run = async <T>(id: unknown, fn: (t: NonNullable<ReturnType<IpcContext['table']>>) => Promise<T>): Promise<Res<T>> => {
    const table = ctx.table()
    if (!table) return { ok: false, error: 'No campaign is open.' }
    if (!str(id, 80)) return { ok: false, error: 'Bad request.' }
    try {
      return { ok: true, value: await fn(table) }
    } catch (err) {
      if (err instanceof TableError) return { ok: false, error: err.message }
      console.error(err)
      return { ok: false, error: 'Something went wrong; see the log.' }
    }
  }
  ipcMain.handle('levelup:view', (_e, id: unknown, req: unknown) => {
    const q = ViewSchema.safeParse(req ?? {})
    if (!q.success) return { ok: false, error: 'Bad request.' }
    return run(id, (t) => levelUpView(t, id as string, { ...q.data, picks: q.data.picks as Record<string, Pick> | undefined }))
  })
  ipcMain.handle('levelup:roll', (_e, id: unknown, classId: unknown) => {
    if (!str(classId, 80)) return { ok: false, error: 'Bad request.' }
    return run(id, (t) => rollLevelUpHp(t, id as string, classId))
  })
  ipcMain.handle('levelup:preview', (_e, id: unknown, req: unknown) => {
    const q = LevelUpRequestSchema.safeParse(req)
    if (!q.success) return { ok: false, error: 'Bad request.' }
    return run(id, (t) => previewLevelUp(t, ctx.rules(), id as string, q.data as LevelUpRequest))
  })
  ipcMain.handle('levelup:apply', (_e, id: unknown, req: unknown) => {
    const q = LevelUpRequestSchema.safeParse(req)
    if (!q.success) return { ok: false, error: 'Bad request.' }
    return run(id, (t) => playerLevelUp(t, ctx.rules(), id as string, q.data as LevelUpRequest))
  })

  ipcMain.handle('levelup:eidolon', (_e, id: unknown, req: unknown) => {
    const q = LevelUpRequestSchema.safeParse(req)
    if (!q.success) return { ok: false, error: 'Bad request.' }
    return run(id, (t) => levelUpEidolon(t, ctx.rules(), id as string, q.data as LevelUpRequest))
  })

  // An Eidolon's sheet: its aspects and gear, and setting one up.
  const record = EidolonRecordSchema.nullish()
  ipcMain.handle('eidolon:view', (_e, id: unknown, draft: unknown) => {
    const d = record.safeParse(draft)
    if (!d.success) return { ok: false, error: 'Bad request.' }
    return run(id, (t) => viewEidolon(t, id as string, d.data ?? undefined))
  })
  ipcMain.handle('eidolon:set', (_e, id: unknown, draft: unknown, done: unknown) => {
    const d = EidolonRecordSchema.safeParse(draft)
    if (!d.success) return { ok: false, error: 'Bad request.' }
    return run(id, (t) => setEidolon(t, id as string, d.data, { who: 'player', done: done === true }))
  })
  ipcMain.handle('eidolon:setupView', (_e, id: unknown, draft: unknown) => {
    const d = record.safeParse(draft)
    if (!d.success) return { ok: false, error: 'Bad request.' }
    return run(id, (t) => eidolonSetupView(t, id as string, d.data ?? undefined))
  })
  ipcMain.handle('eidolon:setup', (_e, id: unknown, req: unknown) => {
    const q = EidolonSetupSchema.safeParse(req)
    if (!q.success) return { ok: false, error: 'Bad request.' }
    return run(id, (t) => setupEidolon(t, { master: id as string, ...q.data }, { who: 'player' }))
  })

  // 2e's wizard (level up, or the level 1 builder).
  ipcMain.handle('pf2e:view', (_e, id: unknown, picks: unknown, mode: unknown) => {
    const p = Pf2ePicksSchema.safeParse(picks ?? {})
    const m = mode === null || mode === undefined ? { success: true as const, data: undefined } : Pf2eModeSchema.safeParse(mode)
    if (!p.success || !m.success) return { ok: false, error: 'Bad request.' }
    return run(id, (t) => pf2eView(t, ctx.rules(), id as string, p.data, m.data))
  })
  ipcMain.handle('pf2e:preview', (_e, id: unknown, picks: unknown, mode: unknown) => {
    const p = Pf2ePicksSchema.safeParse(picks ?? {})
    const m = Pf2eModeSchema.safeParse(mode)
    if (!p.success || !m.success) return { ok: false, error: 'Bad request.' }
    return run(id, (t) => pf2ePreview(t, ctx.rules(), id as string, p.data, m.data))
  })
  ipcMain.handle('pf2e:apply', (_e, id: unknown, picks: unknown, mode: unknown) => {
    const p = Pf2ePicksSchema.safeParse(picks ?? {})
    const m = Pf2eModeSchema.safeParse(mode)
    if (!p.success || !m.success) return { ok: false, error: 'Bad request.' }
    return run(id, (t) => pf2ePlayerApply(t, ctx.rules(), id as string, p.data, m.data))
  })
}
