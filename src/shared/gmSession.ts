// The GM's conversation as the window sees it: the hand-over state and how full the GM's memory
// (Claude's context window) is.

export interface GmMemory {
  sessionId: string
  /** Tokens in the context: input + cache creation + cache read of the last reply (output not counted). */
  used: number
  /** The model's context window in tokens (200,000 or 1,000,000), as Claude Code reports it. */
  size: number
  /** 0-100, rounded. */
  percent: number
  model: string | null
  /** The conversation was compacted (summarised) since the app first saw it. */
  compacted: boolean
}

export type HandoverPhase = 'idle' | 'handing-over' | 'restarting'

export interface HandoverView {
  phase: HandoverPhase
  /** When the hand-over was asked for (ms since epoch). */
  since: number | null
  /** From this time on, the window offers "Restart anyway". */
  forceAt: number | null
}

export interface GmSessionView {
  handover: HandoverView
  memory: GmMemory | null
}

export const MEMORY_AMBER = 60
export const MEMORY_RED = 80

export function memoryLevel(percent: number): 'ok' | 'amber' | 'red' {
  return percent >= MEMORY_RED ? 'red' : percent >= MEMORY_AMBER ? 'amber' : 'ok'
}

/** What Claude Code's status line command receives (only the parts the app reads). */
export interface StatusInput {
  session_id?: unknown
  model?: { id?: unknown; display_name?: unknown } | null
  context_window?: {
    context_window_size?: unknown
    used_percentage?: unknown
    current_usage?: { input_tokens?: unknown; cache_creation_input_tokens?: unknown; cache_read_input_tokens?: unknown } | null
  } | null
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)

/**
 * Tokens used and window size from a status line input. The window size comes from Claude Code itself
 * (context_window.context_window_size), so 200k and 1M models are both right; null when it can't be read.
 */
export function readStatus(input: StatusInput): { sessionId: string; used: number; size: number; usageKnown: boolean; model: string | null } | null {
  if (!input || typeof input !== 'object') return null
  const sessionId = typeof input.session_id === 'string' ? input.session_id.slice(0, 200) : ''
  const cw = input.context_window
  const size = num(cw?.context_window_size)
  if (!sessionId || !size) return null
  const u = cw?.current_usage
  const used = u ? num(u.input_tokens) + num(u.cache_creation_input_tokens) + num(u.cache_read_input_tokens) : 0
  const pct = num(cw?.used_percentage)
  const model = typeof input.model?.display_name === 'string' ? input.model.display_name.slice(0, 80) : typeof input.model?.id === 'string' ? input.model.id.slice(0, 80) : null
  // Fall back to Claude Code's own percentage if the token counts are missing.
  return { sessionId, used: used || Math.round((pct / 100) * size), size, usageKnown: !!u || pct > 0, model }
}
