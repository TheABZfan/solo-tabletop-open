import path from 'node:path'
import { ipcMain } from 'electron'
import { z } from 'zod'
import { diceFileSchema, campaignDiceSchema, type DiceSave, type DiceView } from '../../shared/diceLook'
import { DIE_KINDS } from '../../shared/polyhedra'
import { listCampaigns } from '../campaign'
import { readText } from '../fileStore'
import type { IpcContext } from './context'

/** What dice look like: the player's own for every campaign, and the open campaign's if it has some. */
export function registerDiceIpc(ctx: IpcContext): void {
  const view = (): DiceView => ({ ...ctx.dice().current!, campaign: ctx.table()?.diceLooks.campaign.current ?? { on: false } })
  ipcMain.handle('dice:get', () => view())
  ipcMain.handle('dice:save', async (_e, change: unknown) => {
    const { campaign, ...mine } = (change && typeof change === 'object' ? change : {}) as DiceSave
    if (Object.keys(mine).length) await ctx.dice().update((cur) => ({ next: diceFileSchema.parse({ ...cur, ...mine }), result: null }))
    if (campaign) await ctx.table()?.diceLooks.campaign.update(() => ({ next: campaignDiceSchema.parse(campaign), result: null }))
    return view()
  })
  ipcMain.handle('dice:others', async () => {
    const here = path.resolve(ctx.campaignDir())
    const list = (await listCampaigns(ctx.campaignsDir())).filter((c) => path.resolve(c.dir) !== here)
    const found = await Promise.all(
      list.map(async (c) => {
        const raw: unknown = await readText(path.join(c.dir, 'dice.json')).then(JSON.parse).catch(() => null)
        const own = campaignDiceSchema.safeParse(raw)
        return own.success && own.data.box ? [{ name: c.name, box: own.data.box }] : []
      })
    )
    return found.flat()
  })
  ipcMain.handle('dice:toss', async (_e, kinds: unknown) => {
    const list = z.array(z.enum(DIE_KINDS)).min(1).max(60).safeParse(kinds)
    if (!list.success) return null
    const { dice, segments } = await ctx.thrower(list.data)
    return { values: dice.map((d) => d.value), segments, fps: 30 }
  })
}
