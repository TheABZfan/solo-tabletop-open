import { z } from 'zod'

/**
 * The coding agents that can run a console (the GM, the AI player). Each campaign picks one for each; both start
 * on Claude Code. The app never signs anyone in: it starts the agent the player installed and signed in themselves.
 */
export const AGENT_IDS = ['claude', 'codex'] as const
export type AgentId = (typeof AGENT_IDS)[number]
export const AgentIdSchema = z.enum(AGENT_IDS)

export const DEFAULT_AGENT: AgentId = 'claude'

export interface AgentInfo {
  id: AgentId
  /** What the player sees. */
  label: string
  /** The command it runs as. */
  command: string
  /** Where to get it. */
  installUrl: string
  /** Whose plan it uses while it plays. */
  plan: string
}

export const AGENTS: Record<AgentId, AgentInfo> = {
  claude: { id: 'claude', label: 'Claude Code', command: 'claude', installUrl: 'https://code.claude.com/docs/en/setup', plan: 'your Claude plan' },
  codex: { id: 'codex', label: 'Codex (OpenAI)', command: 'codex', installUrl: 'https://developers.openai.com/codex/cli', plan: 'your ChatGPT plan' }
}

/** campaign.json "agents": who runs each console, and who ran it last (a change starts the next one fresh). */
export const CampaignAgentsSchema = z.object({
  gm: AgentIdSchema.optional(),
  player: AgentIdSchema.optional(),
  lastGm: AgentIdSchema.optional(),
  lastPlayer: AgentIdSchema.optional()
})
export type CampaignAgents = z.infer<typeof CampaignAgentsSchema>

export type AgentRole = 'gm' | 'player'

/** What the window shows and changes. */
export interface AgentsView {
  gm: AgentId
  player: AgentId
  /** Which agents were found on this PC. */
  found: Record<AgentId, boolean>
}

export const agentOf = (a: CampaignAgents | undefined, role: AgentRole): AgentId => a?.[role] ?? DEFAULT_AGENT
