import path from 'node:path'

/**
 * The fences for a Codex console, checked before each of its own tools runs (Codex's PreToolUse hook).
 *
 * Claude Code enforces the fences itself (deny rules in its settings). Codex can too, but only with its "elevated"
 * Windows sandbox: the basic ("unelevated") one the player's Codex uses refuses to run any command under a profile that
 * denies reading folders. So the app looks at each shell command, file patch and picture Codex is about to open and
 * blocks the ones that reach another campaign, another world or a copy of a campaign, step out with "..", or write
 * into gm-secrets/ (the console prints what is written there; the GM has secret_write / secret_edit). The table
 * tools (mcp__...) are the app's own and are not checked here.
 */
export interface Guard {
  /** Folders the console may name: its own campaign, its own world, the rules library. */
  own: string[]
  /** Folders it must never reach. */
  fenced: string[]
  /** Folders holding the fenced ones (Campaigns, Worlds): naming anything inside them other than its own is blocked. */
  roots: string[]
  /** Read-only folders (gm-secrets). */
  secrets: string[]
  /** The AI player: no shell, no file changes, no pictures from disk at all (as its Claude Code settings deny them). */
  player?: boolean
}

const norm = (s: string): string =>
  s
    .replace(/\\+/g, '/')
    .replace(/\/+/g, '/')
    .toLowerCase()
const normDir = (d: string): string => norm(path.resolve(d)).replace(/\/$/, '')

/** Shell words that change files. */
const WRITES = /(>|(^|[\s;|&(])(set-content|add-content|out-file|new-item|remove-item|move-item|copy-item|rename-item|clear-content|del|erase|rm|rmdir|mv|cp|copy|move|ren|tee|touch|mkdir|md|sc|ac)(?=\s)|sed\s+-i)/i

/** The input as text: a command line, a patch, or the whole input for other tools. */
function inputText(input: unknown): string {
  if (input && typeof input === 'object') {
    const c = (input as { command?: unknown }).command
    if (typeof c === 'string') return c
    if (Array.isArray(c)) return c.map(String).join(' ')
  }
  return typeof input === 'string' ? input : JSON.stringify(input ?? '')
}

/** Why this tool call is blocked, or null to let it run. */
export function guardTool(toolName: string, input: unknown, g: Guard): string | null {
  if (toolName.startsWith('mcp__')) return null
  if (g.player) return 'The AI player plays only through the table tools: no shell commands, file changes or files from disk.'
  const raw = norm(inputText(input))
  let text = raw
  // The console's own folders may be named in full.
  for (const d of [...g.own].map(normDir).sort((a, b) => b.length - a.length)) text = text.split(d).join('<own>')
  const outside = 'That is outside this campaign. Use only this campaign\'s folder, its own world and the rules library.'
  for (const d of g.fenced.map(normDir)) if (text.includes(d)) return outside
  for (const r of g.roots.map(normDir)) if (text.includes(`${r}/`)) return outside
  if (/(^|[\s"'/=])\.\.(\/|$|["'\s])/.test(text)) return 'Don\'t step out of the campaign folder with "..": everything you need is inside it or in the table tools.'
  for (const d of g.fenced) {
    const name = norm(path.basename(path.resolve(d)))
    if (name.length >= 4 && new RegExp(`(^|[\\s"'/])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(/|["'\\s]|$)`).test(text)) return outside
  }
  // gm-secrets: readable, never written by the console's own tools.
  if (/gm-secrets/.test(raw)) {
    const patch = /\*\*\* (add|update|delete) file:[^\n]*gm-secrets/.test(raw) || /\*\*\* move to:[^\n]*gm-secrets/.test(raw)
    if (patch || (toolName === 'Bash' && WRITES.test(raw)) || toolName === 'apply_patch') {
      return 'gm-secrets/ is written only with secret_write and secret_edit (the player watches this console, and it prints what other tools write).'
    }
  }
  return null
}

/** The parts of Codex's PreToolUse hook input the guard reads. */
export function preToolInput(body: string): { toolName: string; input: unknown } | null {
  try {
    const j = JSON.parse(body) as { tool_name?: unknown; tool_input?: unknown }
    return typeof j.tool_name === 'string' ? { toolName: j.tool_name, input: j.tool_input } : null
  } catch {
    return null
  }
}

/** Codex's answer that blocks a tool. */
export function denyAnswer(reason: string): object {
  return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }
}
