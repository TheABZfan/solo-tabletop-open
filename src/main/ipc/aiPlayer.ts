import { ipcMain } from 'electron'
import { NOTE_MAX, WHISPER_MAX, WHO_PLAYS, aiMembers, type WhoPlays } from '../../shared/aiPlayer'
import { OWN_NOTEBOOK, readNotebook, writeNotebook } from '../aiPlayer'
import { TableError } from '../jsonStore'
import { bondsText, readRelations, replaceBonds } from '../relations'
import { str, type IpcContext } from './context'

/** The AI player: who plays each character, the Player console, and the Step relay. */
export function registerAiPlayerIpc(ctx: IpcContext): void {
  const ai = ctx.aiPlayer
  ipcMain.handle('aiPlayer:get', () => ai.view())
  ipcMain.handle('aiPlayer:set', async (_e, sheet: unknown, change: unknown) => {
    const c = (change && typeof change === 'object' ? change : {}) as { who?: unknown; note?: unknown }
    if (!str(sheet, 80)) return { ok: false, error: 'Bad request.' }
    if (c.who !== undefined && !(WHO_PLAYS as readonly unknown[]).includes(c.who)) return { ok: false, error: 'Bad request.' }
    if (c.note !== undefined && !str(c.note, NOTE_MAX)) return { ok: false, error: `Keep the note under ${NOTE_MAX} characters.` }
    try {
      const view = await ai.change({ sheet, ...(c.who ? { who: c.who as WhoPlays } : {}), ...(c.note !== undefined ? { note: c.note as string } : {}) })
      return { ok: true, view }
    } catch (err) {
      if (err instanceof TableError) return { ok: false, error: err.message }
      console.error(err)
      return { ok: false, error: 'Something went wrong; see the log.' }
    }
  })
  ipcMain.handle('aiPlayer:step', async () => {
    await ai.relay.step()
    return ai.view()
  })
  ipcMain.handle('aiPlayer:notebooks', async () => {
    const t = ctx.table()
    if (!t) return []
    const out: { key: string; name: string; text: string }[] = []
    for (const m of aiMembers(await ai.party())) out.push({ key: m.sheet, name: m.name, text: await readNotebook(t.dir, m.sheet) })
    out.push({ key: OWN_NOTEBOOK, name: 'The AI player itself', text: await readNotebook(t.dir, OWN_NOTEBOOK) })
    return out
  })
  ipcMain.handle('aiPlayer:setNotebook', async (_e, key: unknown, text: unknown) => {
    const t = ctx.table()
    if (!t || typeof key !== 'string' || typeof text !== 'string') return { ok: false, error: 'Bad request.' }
    // Only the notebooks that exist for the player to see: the AI player's characters and its own.
    const mine = aiMembers(await ai.party()).find((m) => m.sheet.toLowerCase() === key.toLowerCase())
    if (!mine && key !== OWN_NOTEBOOK) return { ok: false, error: 'That notebook is not one of the AI player\'s.' }
    try {
      await writeNotebook(t.dir, mine ? mine.sheet : OWN_NOTEBOOK, text)
      return { ok: true }
    } catch (err) {
      if (err instanceof TableError) return { ok: false, error: err.message.replace('Keep what still matters and cut the rest.', 'Shorten it and try again.') }
      console.error(err)
      return { ok: false, error: 'Something went wrong; see the log.' }
    }
  })
  ipcMain.handle('aiPlayer:bonds', async () => {
    const t = ctx.table()
    if (!t) return []
    const rel = await readRelations(t)
    return aiMembers(await ai.party()).map((m) => ({ key: m.sheet, name: m.name, text: bondsText(rel.bonds, m.sheet) }))
  })
  ipcMain.handle('aiPlayer:setBonds', async (_e, key: unknown, text: unknown) => {
    const t = ctx.table()
    if (!t || typeof key !== 'string' || typeof text !== 'string' || text.length > 40000) return { ok: false, error: 'Bad request.' }
    const mine = aiMembers(await ai.party()).find((m) => m.sheet.toLowerCase() === key.toLowerCase())
    if (!mine) return { ok: false, error: "That character is not one of the AI player's." }
    try {
      await replaceBonds(t, mine.sheet, text)
      return { ok: true }
    } catch (err) {
      if (err instanceof TableError) return { ok: false, error: err.message }
      console.error(err)
      return { ok: false, error: 'Something went wrong; see the log.' }
    }
  })
  ipcMain.handle('aiPlayer:auto', (_e, on: unknown) => {
    ai.relay.setAuto(on === true)
    return ai.view()
  })
  ipcMain.handle('aiPlayer:whisper', (_e, text: unknown) => {
    if (typeof text !== 'string') return { ok: false, error: 'Bad request.' }
    if (text.length > WHISPER_MAX) return { ok: false, error: `Keep the whisper under ${WHISPER_MAX} characters.` }
    return ai.relay.whisper(text)
  })
  ipcMain.handle('aiPlayer:cancel', () => {
    ai.relay.cancel()
    return ai.view()
  })
  const size = (n: unknown, fallback: number): number => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : fallback)
  ipcMain.handle('player:start', (_e, cols: unknown, rows: unknown) => ai.start(size(cols, 100), size(rows, 30)))
  ipcMain.handle('player:restart', (_e, cols: unknown, rows: unknown) => ai.start(size(cols, 100), size(rows, 30), true))
  ipcMain.handle('player:stop', () => {
    ai.stop()
    return ai.view()
  })
  ipcMain.on('player:write', (_e, data: unknown) => ai.console.write(String(data)))
  ipcMain.on('player:resize', (_e, cols: unknown, rows: unknown) => ai.console.resize(size(cols, 100), size(rows, 30)))
}
