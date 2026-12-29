import { ipcMain } from 'electron'
import { WorldLibrary } from '../world'
import type { LoreHit, LoreRead, WorldView } from '../../shared/world'
import { str, type IpcContext } from './context'

/**
 * The Lore tab: the linked world's public lore only. Nothing from a "GM only" file ever reaches the window
 * (searches, reads and the contents list all leave secret files out).
 */
export function registerWorldIpc(ctx: IpcContext): void {
  ipcMain.handle('world:view', async (): Promise<WorldView> => {
    const w = ctx.world()
    await w?.refresh().catch(() => undefined)
    return {
      name: w?.name ?? null,
      worlds: await WorldLibrary.list(ctx.worldsDir()),
      worldsDir: ctx.worldsDir(),
      docs: w ? w.docList({ secret: false }) : [],
      pictures: w ? w.pictures({ secret: false }) : []
    }
  })
  ipcMain.handle('world:search', async (_e, q: unknown): Promise<LoreHit[]> => {
    const w = ctx.world()
    if (!w || !str(q, 200) || !q.trim()) return []
    await w.refresh().catch(() => undefined)
    return w.search(q, { limit: 25, secret: false })
  })
  ipcMain.handle('world:read', async (_e, ref: unknown): Promise<LoreRead | null> => {
    const w = ctx.world()
    if (!w || !str(ref, 200) || !ref.trim()) return null
    await w.refresh().catch(() => undefined)
    const r = w.read(ref, { secret: false })
    return r && !r.secret ? r : null
  })
}
