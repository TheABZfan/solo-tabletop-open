import type { Table } from './table'
import { TableError } from './jsonStore'
import { AGENT_IDS, agentOf, type AgentId, type AgentRole, type CampaignAgents } from '../shared/agents'

/** campaign.json "agents" of the open campaign (missing: both on Claude Code). */
export function campaignAgents(t: Table): CampaignAgents {
  return t.campaign.current?.agents ?? {}
}

/** Which agent runs this console in this campaign. */
export function agentFor(t: Table | null, role: AgentRole): AgentId {
  return agentOf(t ? campaignAgents(t) : undefined, role)
}

/** The player picked an agent for the GM or the AI player. It takes effect the next time that console starts. */
export async function setCampaignAgent(t: Table, role: AgentRole, agent: string): Promise<void> {
  if (!(AGENT_IDS as readonly string[]).includes(agent)) throw new TableError(`There is no agent "${agent}".`)
  await t.campaign.update((c) => ({ next: { ...c, agents: { ...(c.agents ?? {}), [role]: agent as AgentId } }, result: null }))
  t.emit('change')
}

/**
 * A console is starting on `agent`: whether it may carry on the conversation it had. Only when the same agent ran it
 * last: one agent can't carry on another's conversation, so a switch starts the new one fresh from the campaign
 * files and the hand-over notes.
 */
export function sameAgentAsLast(t: Table | null, role: AgentRole, agent: AgentId): boolean {
  if (!t) return false
  // Campaigns from before the choice only ever ran on Claude Code.
  return (campaignAgents(t)[role === 'gm' ? 'lastGm' : 'lastPlayer'] ?? 'claude') === agent
}

/** Remember which agent a console started on. */
export async function rememberAgent(t: Table, role: AgentRole, agent: AgentId): Promise<void> {
  const key = role === 'gm' ? 'lastGm' : 'lastPlayer'
  if (campaignAgents(t)[key] === agent) return
  await t.campaign.update((c) => ({ next: { ...c, agents: { ...(c.agents ?? {}), [key]: agent } }, result: null }))
}
