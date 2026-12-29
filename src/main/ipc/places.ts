import { ipcMain } from 'electron'
import { albumPages } from '../album'
import { playerSell, sellOffers } from '../selling'
import { playerBuy, playerPin, playerRoute, type PinEdit } from '../places'
import { placePage, playerPlaceNote } from '../mapPlaces'
import type { PlaceNoteEdit } from '../../shared/places'
import { act, str, type IpcContext } from './context'

/** Places: buying from a shop card, pins and routes on region maps. */
export function registerPlacesIpc(ctx: IpcContext): void {
  ipcMain.handle('places:buy', async (_e, cardId: unknown, ware: unknown, count: unknown) => {
    if (!str(cardId, 64) || !str(ware, 100) || !Number.isInteger(count)) return { ok: false, error: 'Bad request.' }
    let text: string | undefined
    const r = await act(ctx, async (t) => {
      text = (await playerBuy(t, cardId, ware, count as number)).text
    })
    return { ...r, text }
  })
  ipcMain.handle('places:offers', async (_e, cardId: unknown) => {
    const t = ctx.table()
    return t && str(cardId, 64) ? sellOffers(t, cardId).catch(() => []) : []
  })
  ipcMain.handle('places:sell', async (_e, cardId: unknown, item: unknown, count: unknown) => {
    if (!str(cardId, 64) || !str(item, 100) || !Number.isInteger(count)) return { ok: false, error: 'Bad request.' }
    let text: string | undefined
    const r = await act(ctx, async (t) => {
      text = (await playerSell(t, cardId, item, count as number)).text
    })
    return { ...r, text }
  })
  ipcMain.handle('places:album', () => {
    const t = ctx.table()
    return t ? albumPages(t) : []
  })
  ipcMain.handle('places:pin', (_e, mapId: unknown, edit: unknown) => {
    const e = edit as PinEdit
    if (!str(mapId, 64) || !e || typeof e !== 'object') return { ok: false, error: 'Bad request.' }
    const num = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v)
    const valid = (e.action === 'add' && num(e.x) && num(e.y) && str(e.text, 200)) || (e.action === 'delete' && Number.isInteger(e.index) && (e.was === undefined || str(e.was, 200)))
    if (!valid) return { ok: false, error: 'Bad request.' }
    return act(ctx, (t) => playerPin(t, mapId, e))
  })
  ipcMain.handle('places:page', (_e, mapId: unknown, placeId: unknown) => {
    const t = ctx.table()
    return t && str(mapId, 64) && str(placeId, 64) ? placePage(t, mapId, placeId) : null
  })
  ipcMain.handle('places:note', (_e, mapId: unknown, placeId: unknown, edit: unknown) => {
    const e = edit as PlaceNoteEdit
    if (!str(mapId, 64) || !str(placeId, 64) || !e || typeof e !== 'object') return { ok: false, error: 'Bad request.' }
    const valid = (e.action === 'add' && str(e.text, 300)) || (e.action === 'delete' && Number.isInteger(e.index) && str(e.was, 300))
    return valid ? act(ctx, (t) => playerPlaceNote(t, mapId, placeId, e)) : { ok: false, error: 'Bad request.' }
  })
  ipcMain.handle('places:route', async (_e, mapId: unknown, points: unknown) => {
    if (!str(mapId, 64) || !Array.isArray(points) || points.length > 40) return { ok: false, error: 'Bad request.' }
    const pts = points as { x: unknown; y: unknown }[]
    if (!pts.every((p) => p && typeof p.x === 'number' && typeof p.y === 'number' && Number.isFinite(p.x) && Number.isFinite(p.y))) return { ok: false, error: 'Bad request.' }
    let text: string | undefined
    const r = await act(ctx, async (t) => {
      text = await playerRoute(t, mapId, pts as { x: number; y: number }[])
    })
    return { ...r, text }
  })
}
