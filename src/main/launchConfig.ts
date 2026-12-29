import path from 'node:path'
import fs from 'node:fs/promises'
import { MCP_SERVER_NAME } from './mcpServer'
import { atomicWriteJson } from './fileStore'

export const URL_ENV = 'TABLETOP_MCP_URL'
export const TOKEN_ENV = 'TABLETOP_MCP_TOKEN'

/**
 * How long Claude Code waits for a table tool (an hour, like the Codex profile's tool_timeout_sec). A tool answers only
 * once its whole turn has played, and by default Claude Code gives up after 60 seconds without an answer: the turn
 * played on, but the GM was told it had failed and sometimes made the same change again.
 */
export const TOOL_TIMEOUT_MS = 3_600_000

/** .mcp.json written into the campaign folder. It holds no secrets: both values come from the environment. */
export function mcpJson(): object {
  return {
    mcpServers: {
      [MCP_SERVER_NAME]: {
        type: 'http',
        url: `\${${URL_ENV}}`,
        headers: { Authorization: `Bearer \${${TOKEN_ENV}}` },
        timeout: TOOL_TIMEOUT_MS
      }
    }
  }
}

/** A Windows path in the form Claude Code's permission rules use: //c/Users/... */
export function rulePath(p: string): string {
  const abs = path.resolve(p).split('\\').join('/')
  const m = /^([A-Za-z]):\/(.*)$/.exec(abs)
  return m ? `//${m[1].toLowerCase()}/${m[2]}` : `/${abs}`
}

/** Folders a campaign's GM must never read: other campaigns, other worlds and copies of them. */
export interface Isolation {
  /** Read and Edit both denied (a deny rule wins over every allow, and Claude Code doesn't even ask). */
  deny: string[]
  /**
   * The campaign's own gm-secrets/ folder: readable, but Claude Code's file tools may not change it, because the
   * console prints everything they write in front of the player. The GM writes there with secret_write / secret_edit.
   */
  secrets?: string[]
}

/**
 * Settings passed to `claude --settings <file>`.
 * A campaign folder can't approve its own MCP server until Claude Code trusts the folder,
 * but settings passed with --settings are honoured, so the approval lives here.
 * Only the app's own table tools are pre-allowed; file edits and shell commands still ask.
 * The UserPromptSubmit hook hands the GM the player's table actions with each message. Its token
 * comes from the console's environment (allowedEnvVars), so no secret is written to disk.
 * worldDir is the open campaign's own world (not the whole Worlds folder), so one campaign's GM
 * can't read another campaign's world; isolation denies the other campaigns and worlds outright.
 */
export function launchSettings(
  hookUrl: string,
  rulesDir?: string | null,
  worldDir?: string | null,
  statusLineCommand?: string | null,
  isolation?: Isolation | null,
  /** Where Claude Code reports each finished reply (the AI player's relay waits for it). */
  stopUrl?: string | null
): object {
  // The player's rules library and the campaign's own world: readable without asking, never changed.
  const dirs = [rulesDir, worldDir].filter((d): d is string => !!d).map((d) => path.resolve(d))
  const fenced = [...new Set((isolation?.deny ?? []).map((d) => path.resolve(d)))]
  const secrets = [...new Set((isolation?.secrets ?? []).map((d) => path.resolve(d)))]
  const deny = [
    ...dirs.map((d) => `Edit(${rulePath(d)}/**)`),
    ...fenced.flatMap((d) => [`Read(${rulePath(d)}/**)`, `Edit(${rulePath(d)}/**)`]),
    ...secrets.map((d) => `Edit(${rulePath(d)}/**)`)
  ]
  return {
    enabledMcpjsonServers: [MCP_SERVER_NAME],
    permissions: {
      allow: [`mcp__${MCP_SERVER_NAME}__*`, ...dirs.map((d) => `Read(${rulePath(d)}/**)`)],
      // An Edit rule covers every tool that changes files (Write too); Claude Code warns about Write rules.
      ...(deny.length ? { deny } : {}),
      ...(dirs.length ? { additionalDirectories: dirs } : {})
    },
    // The GM memory gauge: Claude Code hands its context use to this command after every reply.
    ...(statusLineCommand ? { statusLine: { type: 'command', command: statusLineCommand, padding: 0 } } : {}),
    hooks: {
      UserPromptSubmit: [
        {
          hooks: [
            {
              type: 'http',
              url: hookUrl,
              timeout: 10,
              headers: { Authorization: `Bearer $${TOKEN_ENV}` },
              allowedEnvVars: [TOKEN_ENV]
            }
          ]
        }
      ],
      ...(stopUrl
        ? { Stop: [{ hooks: [{ type: 'http', url: stopUrl, timeout: 10, headers: { Authorization: `Bearer $${TOKEN_ENV}` }, allowedEnvVars: [TOKEN_ENV] }] }] }
        : {})
    }
  }
}

async function subfolders(dir: string | null | undefined): Promise<string[]> {
  if (!dir) return []
  try {
    return (await fs.readdir(dir, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => path.join(dir, e.name))
  } catch {
    return []
  }
}

const same = (a: string, b: string): boolean => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase()

/**
 * What the open campaign's GM is fenced off from: every other campaign folder, every other world, and
 * folders holding copies of campaigns (autosaves, backups, old imports). The campaign's own folder and
 * world are never in the list, even when they sit inside one of the extra folders.
 */
export async function campaignIsolation(o: {
  campaignDir: string
  campaignsDir: string | null | undefined
  worldsDir: string | null | undefined
  worldDir: string | null | undefined
  extra?: (string | null | undefined)[]
}): Promise<Isolation> {
  const own = [o.campaignDir, o.worldDir].filter((d): d is string => !!d)
  const inside = (child: string, parent: string): boolean => {
    const rel = path.relative(path.resolve(parent).toLowerCase(), path.resolve(child).toLowerCase())
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))
  }
  const deny: string[] = []
  for (const d of [...(await subfolders(o.campaignsDir)), ...(await subfolders(o.worldsDir))]) {
    if (!own.some((x) => same(x, d))) deny.push(d)
  }
  for (const d of o.extra ?? []) {
    if (!d) continue
    // A fence around a folder that holds the campaign itself would lock the GM out of its own files.
    if (own.some((x) => inside(x, d))) continue
    deny.push(d)
  }
  return {
    deny: [...new Set(deny.map((d) => path.resolve(d)))].sort(),
    secrets: [path.join(path.resolve(o.campaignDir), 'gm-secrets')]
  }
}

export async function writeCampaignMcpJson(campaignDir: string): Promise<void> {
  await atomicWriteJson(path.join(campaignDir, '.mcp.json'), mcpJson())
}

export async function writeLaunchSettings(
  file: string,
  hookUrl: string,
  rulesDir?: string | null,
  worldDir?: string | null,
  statusLineCommand?: string | null,
  isolation?: Isolation | null,
  stopUrl?: string | null
): Promise<void> {
  await atomicWriteJson(file, launchSettings(hookUrl, rulesDir, worldDir, statusLineCommand, isolation, stopUrl))
}

/** API keys a console never gets (Claude Code's and Codex's): with one set, the agent would bill that account. */
const STRAY_KEYS = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'OPENAI_API_KEY', 'CODEX_API_KEY']

/** Environment for the console: our two variables in, stray API credentials out. */
export function consoleEnv(base: NodeJS.ProcessEnv, mcpUrl: string, mcpToken: string): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [k, v] of Object.entries(base)) {
    if (v === undefined) continue
    const upper = k.toUpperCase()
    // Make the agent use the player's own sign-in (their Claude or ChatGPT plan), not an API key that happens to be set.
    if (STRAY_KEYS.includes(upper)) continue
    // Don't leak Electron/test plumbing into the console.
    if (upper.startsWith('ELECTRON_') || upper.startsWith('TABLETOP_TEST_')) continue
    env[k] = v
  }
  env[URL_ENV] = mcpUrl
  env[TOKEN_ENV] = mcpToken
  // A tool call past two minutes would move to the background and the GM would play on before the turn has finished.
  env.CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS = '0'
  // Reopening a long conversation goes straight on, without first asking whether to start from a summary.
  env.CLAUDE_CODE_RESUME_TOKEN_THRESHOLD = '1000000000'
  env.TERM = 'xterm-256color'
  env.COLORTERM = 'truecolor'
  return env
}
