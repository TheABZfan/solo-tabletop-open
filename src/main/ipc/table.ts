import { ipcMain } from 'electron'
import type { InitiativeAction, MoveAnswer } from '../../shared/ipc'
import { STAGE_SPEEDS, type StageControl } from '../../shared/stage'
import { parseFloorCell } from '../../shared/floors'
import { isPlayersEntry } from '../../shared/combat'
import { TableError } from '../jsonStore'
import { playerLowerInitiative } from '../tableCombat'
import { playerTurnMove } from '../tableTurn'
import { act, str, type IpcContext } from './context'

/** The table: the player's moves, rolls, initiative, doors, effects and token looks; the stage; audio problems. */
export function registerTableIpc(ctx: IpcContext): void {
  ipcMain.on('audio:problem', (_e, m: unknown) => {
    const table = ctx.table()
    if (table && typeof m === 'string') table.audio.problem = m.slice(0, 400)
  })
  ipcMain.handle('table:getState', () => ctx.currentState())
  ipcMain.handle('table:moveToken', async (_e, id: unknown, steps: unknown, past: unknown) => {
    if ((past !== undefined && past !== 'go' && past !== 'safe') || typeof id !== 'string' || !Array.isArray(steps) || !steps.every((s) => typeof s === 'string') || steps.length > 100) {
      return { ok: false, error: 'Bad move request.' }
    }
    let done: MoveAnswer = {}
    let gm: 'sent' | 'waiting' | 'off' | null = null
    const r = await act(ctx, async (t) => {
      done = await t.playerMove(id, steps as string[], undefined, past)
      // The events tell the GM what may strike and how to go on.
      if (done.stopped) gm = ctx.aiPlayer.relay.tableSend(`${done.stopped.name} moves on towards ${done.stopped.to}, past ${done.stopped.by}.`, { known: true })
    })
    return { ...r, ...done, gm }
  })
  ipcMain.handle('table:roll', async (_e, formula: unknown, reason: unknown) => {
    if (typeof formula !== 'string' || formula.length > 200) return { ok: false, error: 'Bad roll request.' }
    let roll
    const r = await act(ctx, async (t) => {
      ;[roll] = await t.roll([{ formula, reason: typeof reason === 'string' ? reason.slice(0, 80) : undefined }], 'player')
    })
    return { ...r, roll }
  })
  ipcMain.handle('table:initiative', (_e, a: InitiativeAction) => {
    if (!a || typeof a !== 'object' || !['next', 'actions'].includes((a as { type: string }).type)) {
      return { ok: false, error: 'Bad initiative request.' }
    }
    return act(ctx, (t) => t.playerInitiative(a))
  })
  // End my turn: the next creature's turn starts, and the GM is told to carry on (unless the player plays that one too).
  ipcMain.handle('table:endTurn', async () => {
    let gm: 'sent' | 'waiting' | 'off' | null = null
    const r = await act(ctx, async (t) => {
      const party = await ctx.aiPlayer.party()
      const tokens = t.scene?.tokens ?? []
      const c = t.combat.current
      const now = c?.active ? c.entries[c.turn] : undefined
      if (!now || now.hidden || !isPlayersEntry(now, tokens, party)) throw new TableError("It isn't your turn.")
      await t.playerInitiative({ type: 'next' })
      const after = t.combat.current
      const next = after?.active ? after.entries[after.turn] : undefined
      if (next && !next.hidden && next.id !== now.id && isPlayersEntry(next, t.scene?.tokens ?? [], party)) return
      gm = ctx.aiPlayer.relay.tableSend(`I end ${now.name}'s turn.`, { known: true })
    })
    return { ...r, gm }
  })
  // House rules: lower my initiative (free just after the roll, or for my whole turn), or keep it. The GM is told.
  ipcMain.handle('table:lowerInitiative', async (_e, id: unknown, to: unknown) => {
    if (!str(id, 60) || (to !== null && typeof to !== 'number')) return { ok: false, error: 'Bad initiative request.' }
    let gm: 'sent' | 'waiting' | 'off' | null = null
    const r = await act(ctx, async (t) => {
      const before = t.combat.current?.entries.find((e) => e.id === id)
      const did = await playerLowerInitiative(t, id, to)
      if (did.how === 'free') {
        if (did.settled) gm = ctx.aiPlayer.relay.tableSend(did.settled, { known: true })
        return
      }
      await t.playerInitiative({ type: 'next' })
      gm = ctx.aiPlayer.relay.tableSend(`${before?.name ?? 'I'} gives up this turn to lower initiative from ${before?.init} to ${to}, from the next round on.`, { known: true })
    })
    return { ...r, gm }
  })
  ipcMain.handle('table:turnMove', (_e, what: unknown) => {
    if (what !== 'dash' && what !== 'undash' && what !== 'reset') return { ok: false, error: 'Bad request.' }
    return act(ctx, (t) => playerTurnMove(t, what))
  })
  // Messages from the table that wait for the GM: forget them, or type them now.
  ipcMain.on('table:waiting', (_e, what: unknown) => {
    if (what === 'drop' || what === 'send') ctx.aiPlayer.relay.tableWaiting(what)
  })
  ipcMain.handle('table:setDiagonals', (_e, rule: unknown) => {
    if (rule !== '5' && rule !== '5-10-5') return { ok: false, error: 'Unknown rule.' }
    return act(ctx, (t) => t.setDiagonals(rule))
  })
  ipcMain.handle('table:playMusic', (_e, ref: unknown) => {
    if (ref !== null && !str(ref, 400)) return { ok: false, error: 'Bad music request.' }
    return act(ctx, (t) => t.playerMusic(ref as string | null))
  })
  ipcMain.handle('table:stepMusic', (_e, list: unknown, dir: unknown) => {
    if (!Array.isArray(list) || list.length > 1000 || !list.every((r) => str(r, 400)) || (dir !== 1 && dir !== -1)) return { ok: false, error: 'Bad music request.' }
    return act(ctx, (t) => t.playerStepMusic(list as string[], dir))
  })
  ipcMain.handle('table:musicMode', (_e, loop: unknown, shuffle: unknown) => {
    if (typeof loop !== 'boolean' || typeof shuffle !== 'boolean') return { ok: false, error: 'Bad request.' }
    return act(ctx, (t) => t.playerMusicMode({ loop, shuffle }))
  })
  ipcMain.on('table:musicEnded', (_e, key: unknown) => {
    if (str(key, 40)) void ctx.table()?.musicEnded(key).catch((err) => console.error('music', err))
  })
  ipcMain.handle('table:holdMusic', (_e, on: unknown) => {
    if (typeof on !== 'boolean') return { ok: false, error: 'Bad request.' }
    return act(ctx, (t) => t.playerHoldMusic(on))
  })
  ipcMain.handle('table:ownMusic', async () => {
    const t = ctx.table()
    if (!t) return []
    try {
      return await t.audio.ownMusic()
    } catch {
      return []
    }
  })
  ipcMain.handle('table:door', (_e, cell: unknown, side: unknown) => {
    if (!str(cell, 12) || ![undefined, 'n', 'e', 's', 'w'].includes(side as string | undefined)) return { ok: false, error: 'Bad door request.' }
    let open: boolean | undefined
    return act(ctx, async (t) => {
      open = (await t.playerDoor(cell, side as 'n' | 'e' | 's' | 'w' | undefined)).open
    }).then((r) => (r.ok && open !== undefined ? { ...r, open } : r))
  })
  ipcMain.handle('table:stairs', (_e, cell: unknown) => {
    const at = str(cell, 12) ? parseFloorCell(cell) : null
    if (!at) return { ok: false, error: 'Bad stairs request.' }
    return act(ctx, (t) => t.playerStairs(at.cell, at.floor))
  })
  ipcMain.handle('table:roof', (_e, on: unknown, cell: unknown) => {
    if (typeof on !== 'boolean' || (cell !== undefined && !str(cell, 12))) return { ok: false, error: 'Bad roof request.' }
    return act(ctx, (t) => t.playerRoof(on, cell as string | undefined))
  })
  ipcMain.handle('table:effect', (_e, sheetId: unknown, item: unknown, target: unknown, element: unknown) => {
    if (!str(sheetId, 80) || !str(item, 100) || !str(target, 80)) return { ok: false, error: 'Bad request.' }
    if (element !== undefined && element !== null && !str(element, 20)) return { ok: false, error: 'Bad request.' }
    return act(ctx, (t) => t.playerEffect(sheetId, item, target, typeof element === 'string' ? element : undefined))
  })
  ipcMain.handle('table:tokenArt', (_e, tokenId: unknown, choice: unknown) => {
    const c = choice as { recipe?: unknown; art?: unknown }
    if (!str(tokenId, 80) || !c || typeof c !== 'object') return { ok: false, error: 'Bad request.' }
    if (c.art !== undefined && c.art !== null && !str(c.art, 64)) return { ok: false, error: 'Bad request.' }
    if (c.recipe !== undefined && JSON.stringify(c.recipe).length > 4000) return { ok: false, error: 'Bad request.' }
    return act(ctx, (t) => t.playerTokenArt(tokenId, { recipe: c.recipe, art: (c.art as string | null | undefined) ?? undefined }))
  })
  ipcMain.handle('table:tokenElevation', (_e, tokenId: unknown, change: unknown) => {
    if (!str(tokenId, 80) || !(change === 'land' || (typeof change === 'number' && Number.isFinite(change)))) return { ok: false, error: 'Bad request.' }
    return act(ctx, (t) => t.playerElevation(tokenId, change as number | 'land'))
  })
  ipcMain.handle('table:sheetLook', (_e, sheetId: unknown, choice: unknown) => {
    const c = choice as { recipe?: unknown; art?: unknown }
    if (!str(sheetId, 80) || !c || typeof c !== 'object') return { ok: false, error: 'Bad request.' }
    if (c.art !== undefined && c.art !== null && !str(c.art, 64)) return { ok: false, error: 'Bad request.' }
    if (c.recipe !== undefined && JSON.stringify(c.recipe).length > 4000) return { ok: false, error: 'Bad request.' }
    return act(ctx, (t) => t.playerSheetLook(sheetId, { recipe: c.recipe, art: (c.art as string | null | undefined) ?? undefined }))
  })
  ipcMain.handle('table:loadout', (_e, sheetId: unknown, choice: unknown) => {
    const c = choice as { hold?: unknown; save?: unknown; remove?: unknown }
    if (!str(sheetId, 80) || !c || typeof c !== 'object') return { ok: false, error: 'Bad request.' }
    const pick = str(c.hold, 64) ? { hold: c.hold } : str(c.remove, 64) ? { remove: c.remove } : c.save ? { save: c.save } : null
    if (!pick) return { ok: false, error: 'Bad request.' }
    return act(ctx, (t) => t.playerLoadout(sheetId, pick))
  })
  ipcMain.handle('table:endStatus', (_e, id: unknown) => {
    if (!str(id, 64)) return { ok: false, error: 'Bad request.' }
    return act(ctx, (t) => t.playerEndStatus(id))
  })
  // Only the main window shows the GM's steps (a popped-out tab never does).
  ipcMain.on('stage:ready', (e) => {
    if (e.sender === ctx.win()?.webContents) ctx.setRendererReady(true)
  })
  ipcMain.on('stage:done', (_e, id: unknown) => {
    if (typeof id === 'string' && id.length < 40) ctx.table()?.stage.ack(id)
  })
  // The player left the Table tab or came back: the GM's battlemap steps wait while they are away.
  ipcMain.on('stage:away', (e, away: unknown) => {
    if (typeof away === 'boolean' && e.sender === ctx.win()?.webContents) ctx.table()?.stage.setAway(away)
  })
  ipcMain.on('stage:control', (_e, c: StageControl) => {
    if (!c || typeof c !== 'object') return
    if (c.type === 'speed' && !STAGE_SPEEDS.includes(c.speed)) return
    if (!['pause', 'resume', 'skip', 'speed'].includes(c.type)) return
    ctx.table()?.stage.control(c)
  })
}
