import http from 'node:http'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { registerTableTools, type ToolDeps } from './mcpTools'

export const MCP_SERVER_NAME = 'tabletop'

export interface RunningMcpServer {
  port: number
  token: string
  url: string
  hookUrl: string
  /** Where the GM console's Stop hook reports a finished reply. */
  stopUrl: string
  /** The AI player's own address and token: only the player tools answer there. */
  playerToken: string
  playerUrl: string
  playerStopUrl: string
  close(): Promise<void>
}

export interface McpServerOptions extends ToolDeps {
  /** Called on every authenticated MCP request (used for the "GM connected" light). */
  onActivity?: () => void
  /** Fixed token, for tests only. */
  token?: string
  /** Text for the GM on each prompt (Claude Code's UserPromptSubmit hook), or null for nothing. */
  onPromptHook?: (input: PromptHookInput) => Promise<string | null>
  /** Claude Code's status line JSON (sent by the app's status line script), for the GM memory gauge. */
  onStatus?: (input: unknown) => void
  /** The AI player's tools (served at /player/mcp with the player token). Left out: there is no player address. */
  registerPlayer?: (server: McpServer) => void
  /** Fixed player token, for tests only. */
  playerToken?: string
  /** A console finished a reply (Claude Code's Stop hook): the raw JSON it posted. */
  onStop?: (who: 'gm' | 'player', body: string) => void
  /** Codex is about to run one of its own tools (its PreToolUse hook): the answer that blocks it, or null. */
  onPreTool?: (who: 'gm' | 'player', body: string) => Promise<object | null> | object | null
}

export const HOOK_PATH = '/hooks/prompt'
export const STATUS_PATH = '/hooks/status'
export const STOP_PATH = '/hooks/stop'
export const PLAYER_PREFIX = '/player'
export const PLAYER_MCP_PATH = '/player/mcp'
export const PLAYER_STOP_PATH = '/player/hooks/stop'
/** Codex's PreToolUse hook (the fences for its own tools). */
export const PRETOOL_PATH = '/hooks/pretool'
export const PLAYER_PRETOOL_PATH = '/player/hooks/pretool'

/** What Claude Code sends with each prompt (only the parts the app uses). */
export interface PromptHookInput {
  prompt: string
  sessionId: string
  /** The agent's own file of the conversation ('' when it didn't say). */
  transcript?: string
}

async function readBody(req: http.IncomingMessage, limit = 1_000_000): Promise<string> {
  const chunks: Buffer[] = []
  let n = 0
  for await (const chunk of req) {
    n += (chunk as Buffer).length
    if (n > limit) return ''
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

function hookInput(body: string): PromptHookInput {
  try {
    const j = JSON.parse(body) as { prompt?: unknown; session_id?: unknown; transcript_path?: unknown }
    return {
      prompt: typeof j.prompt === 'string' ? j.prompt.slice(0, 20000) : '',
      sessionId: typeof j.session_id === 'string' ? j.session_id.slice(0, 200) : '',
      transcript: typeof j.transcript_path === 'string' ? j.transcript_path : ''
    }
  } catch {
    return { prompt: '', sessionId: '' }
  }
}

function tokensMatch(given: string, expected: string): boolean {
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

function send(res: http.ServerResponse, status: number, message: string): void {
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32001, message }, id: null }))
}

/**
 * Local MCP server for the embedded Claude Code.
 * - Listens on 127.0.0.1 only, on a port the OS picks.
 * - Requires a random bearer token that changes every launch and never touches disk.
 * - Rejects any request with a browser Origin, or a Host that isn't loopback (DNS rebinding).
 * - Stateless Streamable HTTP: a fresh MCP server instance per request.
 */
export async function startMcpServer(opts: McpServerOptions): Promise<RunningMcpServer> {
  const token = opts.token ?? randomBytes(32).toString('hex')
  // The AI player gets a token of its own, so it can never reach the GM's tools (and the GM never the player's).
  const playerToken = opts.playerToken ?? randomBytes(32).toString('hex')
  let port = 0

  const httpServer = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      const host = (req.headers.host ?? '').toLowerCase()
      if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
        return send(res, 403, 'Forbidden host')
      }
      if (req.headers.origin !== undefined) {
        return send(res, 403, 'Browser requests are not allowed')
      }
      const auth = req.headers.authorization ?? ''
      const m = /^Bearer\s+(\S+)$/i.exec(auth)
      const forPlayer = url.pathname === PLAYER_PREFIX || url.pathname.startsWith(`${PLAYER_PREFIX}/`)
      if (!m || !tokensMatch(m[1], forPlayer ? playerToken : token)) {
        return send(res, 401, 'Unauthorized')
      }
      if (url.pathname === STOP_PATH || url.pathname === PLAYER_STOP_PATH) {
        if (req.method !== 'POST') {
          res.writeHead(405, { allow: 'POST' }).end()
          return
        }
        opts.onStop?.(forPlayer ? 'player' : 'gm', await readBody(req))
        // An empty answer: the console stops as it would have.
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end('{}')
        return
      }
      if (url.pathname === PRETOOL_PATH || url.pathname === PLAYER_PRETOOL_PATH) {
        if (req.method !== 'POST') {
          res.writeHead(405, { allow: 'POST' }).end()
          return
        }
        // Codex is about to run one of its own tools: the app's fences answer (no answer lets it run).
        const answer = (await opts.onPreTool?.(forPlayer ? 'player' : 'gm', await readBody(req))) ?? null
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify(answer ?? {}))
        return
      }
      if (forPlayer) {
        if (url.pathname !== PLAYER_MCP_PATH || !opts.registerPlayer) return send(res, 404, 'Not found')
        if (req.method !== 'POST') {
          res.writeHead(405, { allow: 'POST' }).end()
          return
        }
        const server = new McpServer({ name: MCP_SERVER_NAME, version: '0.1.0' })
        opts.registerPlayer(server)
        const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
        res.on('close', () => {
          void transport.close()
          void server.close()
        })
        await server.connect(transport)
        await transport.handleRequest(req, res)
        return
      }
      if (url.pathname === HOOK_PATH) {
        if (req.method !== 'POST') {
          res.writeHead(405, { allow: 'POST' }).end()
          return
        }
        // The player's message and the session id: for lore hints about names they mention.
        const input = hookInput(await readBody(req))
        const context = (await opts.onPromptHook?.(input)) ?? null
        const body = context
          ? { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: context } }
          : {}
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify(body))
        return
      }
      if (url.pathname === STATUS_PATH) {
        if (req.method !== 'POST') {
          res.writeHead(405, { allow: 'POST' }).end()
          return
        }
        let input: unknown = null
        try {
          input = JSON.parse(await readBody(req, 200_000))
        } catch {
          input = null
        }
        if (input && typeof input === 'object') opts.onStatus?.(input)
        res.writeHead(204).end()
        return
      }
      if (url.pathname !== '/mcp') {
        return send(res, 404, 'Not found')
      }
      if (req.method !== 'POST') {
        // Stateless server: no standalone SSE stream and no sessions to delete.
        res.writeHead(405, { allow: 'POST' }).end()
        return
      }
      opts.onActivity?.()

      const server = new McpServer({ name: MCP_SERVER_NAME, version: '0.1.0' })
      registerTableTools(server, opts)
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
        enableJsonResponse: true
      })
      res.on('close', () => {
        void transport.close()
        void server.close()
      })
      await server.connect(transport)
      await transport.handleRequest(req, res)
    } catch (err) {
      console.error('[mcp] request failed', err)
      if (!res.headersSent) send(res, 500, 'Internal error')
      else res.end()
    }
  })

  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', reject)
    httpServer.listen(0, '127.0.0.1', () => resolve())
  })
  port = (httpServer.address() as AddressInfo).port

  return {
    port,
    token,
    url: `http://127.0.0.1:${port}/mcp`,
    hookUrl: `http://127.0.0.1:${port}${HOOK_PATH}`,
    stopUrl: `http://127.0.0.1:${port}${STOP_PATH}`,
    playerToken,
    playerUrl: `http://127.0.0.1:${port}${PLAYER_MCP_PATH}`,
    playerStopUrl: `http://127.0.0.1:${port}${PLAYER_STOP_PATH}`,
    close: () =>
      new Promise<void>((resolve) => {
        httpServer.closeAllConnections()
        httpServer.close(() => resolve())
      })
  }
}
