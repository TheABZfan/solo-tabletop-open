import path from 'node:path'
import os from 'node:os'
import { existsSync, promises as fs } from 'node:fs'
import { atomicWriteText } from './fileStore'
import { findOnPath, resolveClaude } from './claudeBinary'
import { MCP_SERVER_NAME } from './mcpServer'
import { TOKEN_ENV } from './launchConfig'
import type { AgentId } from '../shared/agents'
import type { StatusInput } from '../shared/gmSession'

// How each coding agent is started and wired to the table. Claude Code's side lives in launchConfig.ts (a settings
// file passed with --settings); this file holds the Codex side and what both share.
//
// Codex (checked against Codex CLI 0.179, December 2026, and its documentation):
// - Its settings go in a profile, $CODEX_HOME/<name>.config.toml, chosen with --profile. The profile is layered on
//   top of the player's own config.toml for that launch only, so their settings and sign-in are left as they are.
// - It reads AGENTS.md by itself, but only the first 32 KiB unless project_doc_max_bytes is raised (the GM
//   instructions are 70-85 KB).
// - Hooks are commands only (no web hooks), so a small script, run by the app's own exe as Node, carries the hook
//   input to the app's local server and the answer back. Codex runs hooks it hasn't been asked to trust only with
//   --dangerously-bypass-hook-trust; the hooks are the app's own, written fresh on every start.
// - Folder fences: Codex's permissions profiles could deny other folders, but its basic ("unelevated") Windows
//   sandbox, the one on the player's PC, refuses to run any command under such a profile. So the sandbox stays the plain
//   one (campaign folder writable) and a PreToolUse hook asks the app about each shell command, patch and picture
//   (src/main/agentGuard.ts).
// - The memory gauge: Codex has no status line command, but its Stop hook names the conversation's transcript, whose
//   last token_count line holds the context use and window size.

export const CODEX_GM_PROFILE = 'solo-tabletop-gm'
export const CODEX_PLAYER_PROFILE = 'solo-tabletop-player'
/** Room for the composed GM instructions (Codex reads only 32 KiB of AGENTS.md by default). */
export const CODEX_DOC_BYTES = 400_000

/** Where the official installers put each agent, as a fallback when PATH is stale. */
function knownLocations(agent: AgentId, platform: NodeJS.Platform, env: NodeJS.ProcessEnv): string[] {
  const home = os.homedir()
  if (agent === 'claude') return []
  if (platform === 'win32') {
    const appData = env.APPDATA ?? path.win32.join(home, 'AppData', 'Roaming')
    return [path.win32.join(appData, 'npm', 'codex.cmd'), path.win32.join(home, '.local', 'bin', 'codex.exe'), path.win32.join(home, '.codex', 'bin', 'codex.exe')]
  }
  return [path.posix.join(home, '.local', 'bin', 'codex'), '/usr/local/bin/codex', '/opt/homebrew/bin/codex']
}

/** Work out how to start an agent's CLI. `override` comes from settings (or a test variable). */
export function resolveAgent(agent: AgentId, override?: string, platform: NodeJS.Platform = process.platform, env: NodeJS.ProcessEnv = process.env): string | null {
  if (agent === 'claude') return resolveClaude(override, platform)
  if (override) return existsSync(override) ? override : null
  return findOnPath('codex', env, platform) ?? knownLocations(agent, platform, env).find((p) => existsSync(p)) ?? null
}

/** Codex's own folder: its settings, sign-in and conversations. */
export function codexHome(env: NodeJS.ProcessEnv = process.env): string {
  return env.CODEX_HOME || path.join(os.homedir(), '.codex')
}

// ---------------------------------------------------------------- the hook script

/**
 * Codex's hook command. It runs with the app's own Node (Electron as Node), passes the hook input Codex gives it on
 * to the app's local server (address and per-launch token from the console's environment; nothing secret is
 * written to disk) and prints the answer, which is how Codex hands the GM the player's table actions with each message.
 */
export const HOOK_SCRIPT = String.raw`// Solo Tabletop: hands Codex's hook input to the app. Written by the app on every start.
'use strict'
const http = require('http')
const where = process.argv[2] || ''
const answer = process.argv[3] === 'answer'
let raw = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (d) => { if (raw.length < 900000) raw += d })
process.stdin.on('end', () => {
  let out = ''
  const done = () => { if (answer && out.trim() && out.trim() !== '{}') process.stdout.write(out); process.exit(0) }
  let url
  try { url = new URL(process.env.TABLETOP_MCP_URL || '') } catch { return done() }
  if (!/^\/[a-z/]+$/.test(where)) return done()
  const req = http.request({ host: url.hostname, port: url.port, path: where, method: 'POST', timeout: 25000,
    headers: { authorization: 'Bearer ' + (process.env.TABLETOP_MCP_TOKEN || ''), 'content-type': 'application/json', 'content-length': Buffer.byteLength(raw) } },
    (res) => { res.setEncoding('utf8'); res.on('data', (d) => { if (out.length < 200000) out += d }); res.on('end', done) })
  req.on('error', done)
  req.on('timeout', () => { req.destroy(); done() })
  req.end(raw)
})
`
export const HOOK_SCRIPT_NAME = 'agent-hook.js'

export async function writeHookScript(runDir: string): Promise<string> {
  const file = path.join(runDir, HOOK_SCRIPT_NAME)
  await atomicWriteText(file, HOOK_SCRIPT)
  return file
}

export interface HookCommand {
  command: string
  commandWindows: string
}

/**
 * The command line for one hook. Codex runs hooks through sh elsewhere and through Windows PowerShell on Windows
 * (checked on the player's PC with Codex 0.179: powershell.exe -NoProfile -Command, which can't parse cmd's "&&"), so the
 * Windows line is PowerShell that works in 5.1 and 7. The variable makes the app's exe run the script as plain Node
 * instead of opening a second window.
 */
export function hookCommand(nodeExe: string, script: string, where: string, answer: boolean): HookCommand {
  const sq = (p: string): string => `'${p.replace(/'/g, `'\\''`)}'`
  const ps = (p: string): string => `'${p.replace(/'/g, "''")}'`
  const tail = `${where}${answer ? ' answer' : ''}`
  return {
    command: `ELECTRON_RUN_AS_NODE=1 ${sq(nodeExe)} ${sq(script)} ${tail}`,
    commandWindows: `$env:ELECTRON_RUN_AS_NODE='1'; & ${ps(nodeExe)} ${ps(script)} ${tail}`
  }
}

/** Every tool name except the table tools (mcp__...): Rust regex has no look-ahead, so it is spelled out. */
export const NOT_MCP_TOOLS = '^([^m].*|m([^c].*)?|mc([^p].*)?|mcp([^_].*)?|mcp_([^_].*)?)$'

// ---------------------------------------------------------------- the Codex profile

/** A TOML string (JSON's escapes are TOML's basic-string escapes). */
const t = (s: string): string => JSON.stringify(s)

export interface CodexProfile {
  /** The profile's name. */
  name: string
  /** The table server for this console (the GM's or the player's address). */
  mcpUrl: string
  /** Hook command for each message (the GM's table actions); none for the player. */
  prompt?: HookCommand | null
  /** Hook command for each finished reply. */
  stop?: HookCommand | null
  /** Hook command before each of Codex's own tools (the fences, src/main/agentGuard.ts). */
  preTool?: HookCommand | null
  /** The AI player: read-only, no web. */
  player?: boolean
}

function hookToml(event: string, h: HookCommand, timeout: number, extra: string[] = [], matcher?: string): string[] {
  return [
    `[[hooks.${event}]]`,
    ...(matcher ? [`matcher = ${t(matcher)}`] : []),
    `[[hooks.${event}.hooks]]`,
    'type = "command"',
    `command = ${t(h.command)}`,
    `commandWindows = ${t(h.commandWindows)}`,
    `timeout = ${timeout}`,
    ...extra,
    ''
  ]
}

/** The profile file's text. No secrets: the token is named by its environment variable. */
export function codexProfileToml(p: CodexProfile): string {
  const lines = [
    '# Written by Solo Tabletop each time a console starts (Codex --profile). Your own config.toml is not changed.',
    `project_doc_max_bytes = ${CODEX_DOC_BYTES}`,
    // Codex's plain sandbox: the GM changes only its campaign folder, the AI player nothing. The finer fences (other
    // campaigns, gm-secrets) are the PreToolUse check, because the basic Windows sandbox can't enforce them.
    `sandbox_mode = ${p.player ? '"read-only"' : '"workspace-write"'}`,
    // Wait for the table server before the first message, so the GM has its tools from the start.
    'mcp_optional_startup_grace_ms = 0',
    ...(p.player ? ['web_search = "disabled"'] : []),
    '',
    `[mcp_servers.${MCP_SERVER_NAME}]`,
    `url = ${t(p.mcpUrl)}`,
    `bearer_token_env_var = ${t(TOKEN_ENV)}`,
    // The app's own table tools run without asking (as Claude Code's settings pre-allow them).
    'default_tools_approval_mode = "approve"',
    'startup_timeout_sec = 30',
    // Rolls and animations wait for the table, sometimes for the player.
    'tool_timeout_sec = 3600',
    'required = true',
    '',
    // additionalContextLimit 0: the table actions go to the GM whole, never saved to a file with a preview.
    ...(p.prompt ? hookToml('UserPromptSubmit', p.prompt, 30, ['additionalContextLimit = 0']) : []),
    ...(p.stop ? hookToml('Stop', p.stop, 15) : []),
    // Only Codex's own tools are checked (the table tools are the app's). A check that can't run blocks the tool
    // rather than letting it through.
    ...(p.preTool ? hookToml('PreToolUse', p.preTool, 15, ['onFailure = "block"'], NOT_MCP_TOOLS) : [])
  ]
  return lines.join('\n')
}

/** Write the profile into Codex's folder. Returns its name. */
export async function writeCodexProfile(p: CodexProfile, home = codexHome()): Promise<string> {
  await fs.mkdir(home, { recursive: true })
  await atomicWriteText(path.join(home, `${p.name}.config.toml`), codexProfileToml(p))
  return p.name
}

/**
 * Codex's arguments. --no-daemon keeps each console on its own settings (a shared background server would ignore
 * them when it resumes a conversation). Resume carries on the last conversation in this folder; with none, Codex
 * starts a new one.
 */
export function codexArgs(o: { profile: string; resume?: string | boolean; prompt?: string; player?: boolean }): string[] {
  return [
    ...(o.resume ? ['resume', o.resume === true ? '--last' : o.resume] : []),
    '--profile',
    o.profile,
    '--no-daemon',
    '--ask-for-approval',
    o.player ? 'never' : 'on-request',
    '--dangerously-bypass-hook-trust',
    ...(o.prompt ? [o.prompt] : [])
  ]
}

// ---------------------------------------------------------------- the memory gauge

/**
 * The GM's memory use from a Codex transcript (the last token_count line), in the shape Claude Code's status line
 * gives, so the same gauge reads both. Null when the file can't be read or holds no count yet.
 */
export async function codexUsage(transcriptPath: string, sessionId: string): Promise<StatusInput | null> {
  if (!/\.jsonl$/i.test(transcriptPath) || !path.isAbsolute(transcriptPath)) return null
  let text: string
  try {
    const h = await fs.open(transcriptPath, 'r')
    try {
      const { size } = await h.stat()
      const len = Math.min(size, 512 * 1024)
      const buf = Buffer.alloc(len)
      await h.read(buf, 0, len, size - len)
      text = buf.toString('utf8')
    } finally {
      await h.close()
    }
  } catch {
    return null
  }
  const lines = text.split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('"token_count"')) continue
    try {
      const j = JSON.parse(lines[i]) as { payload?: { type?: string; info?: { last_token_usage?: { total_tokens?: number }; model_context_window?: number } | null } }
      const info = j.payload?.type === 'token_count' ? j.payload.info : null
      const size = info?.model_context_window
      const used = info?.last_token_usage?.total_tokens
      if (typeof size !== 'number' || typeof used !== 'number') continue
      return { session_id: sessionId, model: null, context_window: { context_window_size: size, current_usage: { input_tokens: used } } }
    } catch {
      // a line cut by the tail read
    }
  }
  return null
}

/** The transcript path and session in a Codex Stop hook's input. */
export function stopTranscript(body: string): { transcriptPath: string; sessionId: string } | null {
  try {
    const j = JSON.parse(body) as { transcript_path?: unknown; session_id?: unknown }
    if (typeof j.transcript_path !== 'string' || typeof j.session_id !== 'string') return null
    return { transcriptPath: j.transcript_path, sessionId: j.session_id.slice(0, 200) }
  } catch {
    return null
  }
}
