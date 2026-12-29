import { ipcMain } from 'electron'
import { PlayerMoveSchema, playerAskFor, playerMoveLoot, playerSplitCoins, playerStashEdit, playerStudy, playerTakeAll, type Spot } from '../tableLoot'
import { campaignOptions, setCampaignOption } from '../campaignOptions'
import { changeHouseRules, houseRulesView } from '../houseRules'
import { listCampaigns } from '../campaign'
import { HouseRuleActionSchema } from '../../shared/houseRules'
import { act, str, type IpcContext } from './context'

const spot = (v: unknown): Spot | null => {
  const o = v as Record<string, unknown> | null
  if (!o || typeof o !== 'object') return null
  if (str(o.pile, 64)) return { pile: o.pile as string }
  if (str(o.sheet, 64)) return { sheet: o.sheet as string }
  return null
}

/** Loot: the player's moves, coin splits, the stash, asking a companion, studying an item; and campaign options. */
export function registerLootIpc(ctx: IpcContext): void {
  const withText = async (fn: (t: NonNullable<ReturnType<IpcContext['table']>>) => Promise<{ text: string }>): Promise<{ ok: boolean; error?: string; text?: string }> => {
    let text: string | undefined
    const r = await act(ctx, async (t) => {
      text = (await fn(t)).text
    })
    return { ...r, text }
  }
  ipcMain.handle('loot:move', (_e, req: unknown) => {
    if (!PlayerMoveSchema.safeParse(req).success) return { ok: false, error: 'Bad request.' }
    return withText((t) => playerMoveLoot(t, req))
  })
  ipcMain.handle('loot:takeAll', (_e, pileId: unknown, to: unknown) => {
    const s = spot(to)
    if (!str(pileId, 64) || !s) return { ok: false, error: 'Bad request.' }
    return withText((t) => playerTakeAll(t, pileId, s))
  })
  ipcMain.handle('loot:split', (_e, pileId: unknown, sheetIds: unknown) => {
    if (!str(pileId, 64) || !Array.isArray(sheetIds) || sheetIds.length > 20 || !sheetIds.every((x) => str(x, 64))) return { ok: false, error: 'Bad request.' }
    return withText((t) => playerSplitCoins(t, pileId, sheetIds as string[]))
  })
  ipcMain.handle('loot:ask', (_e, sheetId: unknown, itemId: unknown) => {
    if (!str(sheetId, 64) || !str(itemId, 80)) return { ok: false, error: 'Bad request.' }
    return withText((t) => playerAskFor(t, sheetId, itemId))
  })
  ipcMain.handle('loot:study', (_e, itemId: unknown, how: unknown) => {
    if (!str(itemId, 80) || (how !== 'rest' && how !== 'identify')) return { ok: false, error: 'Bad request.' }
    return withText((t) => playerStudy(t, itemId, how))
  })
  ipcMain.handle('loot:stash', (_e, edit: unknown) => {
    if (!edit || typeof edit !== 'object') return { ok: false, error: 'Bad request.' }
    return withText((t) => playerStashEdit(t, edit))
  })
  ipcMain.handle('houseRules:get', () => {
    const t = ctx.table()
    return t ? houseRulesView(t) : { offered: [], rules: {}, own: [] }
  })
  ipcMain.handle('houseRules:act', async (_e, raw: unknown) => {
    const a = HouseRuleActionSchema.safeParse(raw)
    if (!a.success) return { ok: false, error: 'Bad request.' }
    // Copying reads a campaign's own file: only one of the campaigns in the list.
    if (a.data.type === 'copy') {
      const { dir } = a.data
      if (!(await listCampaigns(ctx.campaignsDir())).some((c) => c.dir === dir)) return { ok: false, error: 'That campaign is not in your list.' }
    }
    const r = await act(ctx, (t) => changeHouseRules(t, a.data))
    const t = ctx.table()
    return { ...r, ...(t ? { view: houseRulesView(t) } : {}) }
  })
  ipcMain.handle('options:get', () => {
    const t = ctx.table()
    return t ? campaignOptions(t) : {}
  })
  ipcMain.handle('options:set', (_e, key: unknown, on: unknown) => {
    if (!str(key, 40) || typeof on !== 'boolean') return { ok: false, error: 'Bad request.' }
    return act(ctx, (t) => setCampaignOption(t, key, on))
  })
}
