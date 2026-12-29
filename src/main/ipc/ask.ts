import { ipcMain } from 'electron'
import type { HandoutAction } from '../../shared/handouts'
import type { RollAskAction, RollMode } from '../../shared/rollAsk'
import { handoutsView, playerHandout } from '../handouts'
import { answerRollAsk } from '../rollAsk'
import { act, str, type IpcContext } from './context'

type Told = 'sent' | 'waiting' | 'off' | null

/** What the player says back to the GM from the table: the roll they were asked for, a paper they show, a square they point at. */
export function registerAskIpc(ctx: IpcContext): void {
  ipcMain.handle('ask:roll', async (_e, id: unknown, action: unknown) => {
    const a = rollAction(action)
    if (!str(id, 40) || !a) return { ok: false, error: 'Bad request.' }
    let gm: Told = null
    const r = await act(ctx, async (t) => {
      const answer = await answerRollAsk(t, id, a)
      // The GM hears it once the dice have landed on screen.
      if (answer.waitMs) await new Promise((done) => setTimeout(done, Math.min(8000, answer.waitMs!)))
      if (answer.say && ctx.table() === t) gm = ctx.aiPlayer.relay.tableSend(answer.say, { known: answer.known })
    })
    return { ...r, gm }
  })
  ipcMain.handle('handouts:get', () => {
    const t = ctx.table()
    return t ? handoutsView(t) : { open: null, kept: [] }
  })
  ipcMain.handle('handouts:act', async (_e, id: unknown, action: unknown) => {
    const a = action as HandoutAction | null
    if (!str(id, 64) || !a || !(a.type === 'keep' || a.type === 'leave' || (a.type === 'show' && str(a.to, 80) && a.to.trim()))) return { ok: false, error: 'Bad request.' }
    let gm: Told = null
    const r = await act(ctx, async (t) => {
      const { say } = await playerHandout(t, id, a)
      if (say) gm = ctx.aiPlayer.relay.tableSend(say)
    })
    return { ...r, gm }
  })
  // "I look closely at the bar (D8)": the player's own words, picked from the map's right-click menu or typed there.
  ipcMain.handle('ask:tell', (_e, text: unknown) => {
    if (!str(text, 600) || !text.trim()) return 'off'
    return ctx.aiPlayer.relay.tableSend(text)
  })
}

function rollAction(v: unknown): RollAskAction | null {
  const a = v as RollAskAction | null
  if (!a || typeof a !== 'object') return null
  if (a.type === 'reroll' || a.type === 'keep' || a.type === 'later') return { type: a.type }
  if (a.type === 'suggest' && str(a.name, 80)) return { type: 'suggest', name: a.name }
  if (a.type === 'roll' && str(a.name, 80) && (a.mode === undefined || (['normal', 'advantage', 'disadvantage'] as RollMode[]).includes(a.mode))) return { type: 'roll', name: a.name, ...(a.mode ? { mode: a.mode } : {}) }
  return null
}
