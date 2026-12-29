import { ipcMain } from 'electron'
import { AGENT_IDS, type AgentsView } from '../../shared/agents'
import { agentFor, setCampaignAgent } from '../agentChoice'
import { resolveAgent } from '../agents'
import { act, type IpcContext } from './context'

/** Which agent runs the GM and the AI player in the open campaign (Campaigns, This campaign). */
export function registerAgentsIpc(ctx: IpcContext): void {
  const view = (): AgentsView => {
    const t = ctx.table()
    const s = ctx.settings()
    return {
      gm: agentFor(t, 'gm'),
      player: agentFor(t, 'player'),
      found: { claude: !!resolveAgent('claude', process.env.TABLETOP_TEST_CLAUDE_BIN ?? s.claudePath), codex: !!resolveAgent('codex', s.codexPath) }
    }
  }
  ipcMain.handle('agents:get', () => view())
  ipcMain.handle('agents:set', async (_e, role: unknown, agent: unknown) => {
    if ((role !== 'gm' && role !== 'player') || !(AGENT_IDS as readonly unknown[]).includes(agent)) return { ok: false, error: 'Bad request.' }
    const r = await act(ctx, (t) => setCampaignAgent(t, role, agent as string))
    // The console's settings for the new agent are written now, ready for its next start.
    if (r.ok) await ctx.agentsChanged().catch((err) => console.error(err))
    return r.ok ? { ...r, view: view() } : r
  })
}
