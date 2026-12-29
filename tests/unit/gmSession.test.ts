import { afterEach, describe, expect, it, vi } from 'vitest'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import {
  COMPACTED_NOTE,
  FRESH_PROMPT,
  HANDOVER_REQUEST,
  HandoverController,
  MemoryTracker,
  NEW_SESSION_NOTE,
  SessionNotes,
  START_PROMPT,
  statusCommand,
  writeStatusScript
} from '../../src/main/gmSession'
import { memoryLevel, readStatus } from '../../src/shared/gmSession'
import { launchSettings } from '../../src/main/launchConfig'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'

/** A status line input as Claude Code 2.1.332 sends it (shape checked on the player's PC). */
function status(session: string, used: number | null, size = 1_000_000) {
  return {
    session_id: session,
    model: { id: 'claude-opus-5-5', display_name: 'Opus 5.5' },
    context_window: {
      total_input_tokens: used ?? 0,
      context_window_size: size,
      current_usage: used === null ? null : { input_tokens: 2, output_tokens: 4, cache_creation_input_tokens: 18047, cache_read_input_tokens: used - 18049 },
      used_percentage: used === null ? null : Math.round((used / size) * 100)
    },
    exceeds_200k_tokens: false
  }
}

describe('fresh and compacted conversations', () => {
  it('tells the first message of an unseen conversation to run the start-up routine, once (and 3 more)', () => {
    // tells the first message of an unseen conversation to run the start-up routine, once
    {
      const n = new SessionNotes()
      expect(n.forPrompt('a', 'I look around')).toBe(NEW_SESSION_NOTE)
      expect(n.forPrompt('a', 'I look around again')).toBeNull()
      expect(n.forPrompt('b', 'hello')).toBe(NEW_SESSION_NOTE)
      expect(n.forPrompt('', 'no id')).toBeNull()
    }

    // doesn't repeat the note when the app's own start prompt says it, and passes on the hand-over summary once
    {
      const n = new SessionNotes()
      n.setSummary('The player is about to open the vault door.')
      const first = n.forPrompt('new', START_PROMPT)!
      expect(first).not.toContain(NEW_SESSION_NOTE)
      expect(first).toContain('about to open the vault door')
      expect(n.forPrompt('newer', 'hi')).toBe(NEW_SESSION_NOTE)
    }

    // reminds the GM after a compaction, on the next message only
    {
      const n = new SessionNotes()
      n.forPrompt('a', 'hi')
      n.markCompacted('a')
      expect(n.forPrompt('a', 'next')).toBe(COMPACTED_NOTE)
      expect(n.forPrompt('a', 'after')).toBeNull()
    }

    // a conversation the app reopened is not told to catch up, and keeps its own start
    {
      const n = new SessionNotes(() => 9000)
      n.carryOn('a', 1000)
      expect(n.forPrompt('a', 'good morning')).toBeNull()
      expect(n.startedAt()).toBe(1000)
      expect(n.forPrompt('b', 'hi')).toBe(NEW_SESSION_NOTE)
    }

    // remembers when the newest conversation started (for the digest check before a hand-over)
    {
      let now = 1000
      const n = new SessionNotes(() => now)
      expect(n.startedAt()).toBeNull()
      n.forPrompt('a', 'hi')
      expect(n.startedAt()).toBe(1000)
      now = 5000
      n.forPrompt('a', 'again')
      expect(n.startedAt()).toBe(1000)
      n.forPrompt('b', 'new one')
      expect(n.startedAt()).toBe(5000)
    }
  })
})

describe('GM memory gauge', () => {
  it('reads tokens and the window size from the status line (200k and 1M models); works out the percentage, resets, and notices a compaction', () => {
    // reads tokens and the window size from the status line (200k and 1M models)
    expect(readStatus(status('s', 46144))).toMatchObject({ sessionId: 's', used: 46144, size: 1_000_000, usageKnown: true, model: 'Opus 5.5' })
    expect(readStatus(status('s', 150000, 200_000))).toMatchObject({ used: 150000, size: 200_000 })
    expect(readStatus(status('s', null))).toMatchObject({ used: 0, usageKnown: false })
    expect(readStatus({ session_id: 's' })).toBeNull()
    expect(readStatus({} as never)).toBeNull()

    // works out the percentage, resets, and notices a compaction
    {
      const compactions: string[] = []
      const m = new MemoryTracker((id) => compactions.push(id))
      expect(m.update(status('s', null))).toBe(true)
      expect(m.memory).toMatchObject({ percent: 0, used: 0, compacted: false })
      m.update(status('s', 120_000, 200_000))
      expect(m.memory).toMatchObject({ percent: 60, size: 200_000 })
      expect(memoryLevel(m.memory!.percent)).toBe('amber')
      m.update(status('s', 170_000, 200_000))
      expect(memoryLevel(m.memory!.percent)).toBe('red')
      expect(m.update(status('s', 170_000, 200_000))).toBe(false)
      // /compact: usage missing, then much lower.
      m.update(status('s', null, 200_000))
      expect(compactions).toEqual(['s'])
      expect(m.memory).toMatchObject({ compacted: true, percent: 0 })
      m.update(status('s', 30_000, 200_000))
      expect(m.memory).toMatchObject({ compacted: true, percent: 15 })
      // A new conversation starts clean.
      m.update(status('t', 20_000, 200_000))
      expect(m.memory).toMatchObject({ sessionId: 't', compacted: false, percent: 10 })
      m.reset()
      expect(m.memory).toBeNull()
      expect(memoryLevel(59)).toBe('ok')
    }
  })
})

describe('New session hand-over', () => {
  afterEach(() => vi.useRealTimers())

  function setup(running = true) {
    vi.useFakeTimers()
    const written: string[] = []
    const restarts: string[] = []
    const logs: string[] = []
    let now = 1000
    const h = new HandoverController({
      running: () => running,
      write: (d) => written.push(d),
      restart: async (p) => {
        restarts.push(p)
      },
      log: (t) => logs.push(t),
      now: () => now
    })
    const phases: string[] = []
    h.on('change', (v) => phases.push(v.phase))
    return { h, written, restarts, logs, phases, tick: (ms: number) => (now += ms) }
  }

  it('asks the GM for the hand-over, waits for finish_handover, then restarts with the start-up prompt', async () => {
    const { h, written, restarts, logs, phases } = setup()
    expect(await h.start()).toBe('handing-over')
    expect(h.view()).toEqual({ phase: 'handing-over', since: 1000, forceAt: 1000 + 5 * 60_000 })
    expect(written).toEqual([HANDOVER_REQUEST])
    await vi.advanceTimersByTimeAsync(400)
    expect(written).toEqual([HANDOVER_REQUEST, '\r'])
    expect(await h.start()).toBe('busy')
    expect(h.finish()).toContain('restarts in a few seconds')
    expect(h.view().phase).toBe('restarting')
    expect(h.finish()).toContain('already restarting')
    await vi.advanceTimersByTimeAsync(2900)
    expect(restarts).toEqual([])
    await vi.advanceTimersByTimeAsync(200)
    expect(restarts).toEqual([START_PROMPT])
    expect(h.view()).toEqual({ phase: 'idle', since: null, forceAt: null })
    expect(logs).toEqual(['The GM handed over; a new GM session started.'])
    expect(phases).toEqual(['handing-over', 'restarting', 'restarting', 'idle'])
  })

  it('starts fresh at once when the console is not running', async () => {
    const { h, written, restarts } = setup(false)
    expect(await h.start()).toBe('fresh')
    expect(written).toEqual([])
    expect(restarts).toEqual([FRESH_PROMPT])
    expect(h.view().phase).toBe('idle')
  })

  it('Cancel stops waiting, and a late finish_handover then does not restart', async () => {
    const { h, written, restarts } = setup()
    await h.start()
    expect(h.cancel()).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    expect(written).toEqual([HANDOVER_REQUEST]) // Enter never pressed after a quick cancel
    expect(h.finish()).toContain('cancelled')
    await vi.advanceTimersByTimeAsync(5000)
    expect(restarts).toEqual([])
    expect(h.cancel()).toBe(false)
  })

  it('Restart anyway restarts without the hand-over; a GM that hands over unasked also restarts', async () => {
    const { h, restarts, logs } = setup()
    await h.start()
    expect(await h.restartAnyway()).toBe(true)
    expect(restarts).toEqual([START_PROMPT])
    expect(logs[0]).toContain('not confirmed')
    expect(await h.restartAnyway()).toBe(false)
    h.finish()
    await vi.advanceTimersByTimeAsync(3000)
    expect(restarts).toEqual([START_PROMPT, START_PROMPT])
  })

  it('a manual console restart drops a pending hand-over', async () => {
    const { h, restarts } = setup()
    await h.start()
    h.reset()
    expect(h.view().phase).toBe('idle')
    await vi.advanceTimersByTimeAsync(5000)
    expect(restarts).toEqual([])
  })
})

describe('status line command', () => {
  let mcp: RunningMcpServer | null = null
  let tmp = ''
  afterEach(async () => {
    await mcp?.close()
    mcp = null
    if (tmp) await rm(tmp, { recursive: true, force: true })
  })

  it('is quoted for Git Bash (spaces and "&" in paths) and goes into the launch settings', () => {
    const cmd = statusCommand('C:\\Users\\User\\AppData\\Local\\Programs\\Solo Tabletop\\Solo Tabletop.exe', 'C:\\Users\\User\\Documents\\Solo Tabletop\\x.js')
    expect(cmd).toBe('ELECTRON_RUN_AS_NODE=1 "C:/Users/User/AppData/Local/Programs/Solo Tabletop/Solo Tabletop.exe" "C:/Users/User/Documents/Solo Tabletop/x.js"')
    const s = launchSettings('http://127.0.0.1:5/hooks/prompt', null, null, cmd) as { statusLine: unknown }
    expect(s.statusLine).toEqual({ type: 'command', command: cmd, padding: 0 })
    expect((launchSettings('http://127.0.0.1:5/hooks/prompt') as { statusLine?: unknown }).statusLine).toBeUndefined()
  })

  it('posts the status to the app with the token from the environment and prints the gauge', async () => {
    const got: unknown[] = []
    mcp = await startMcpServer({ table: () => null, onStatus: (i) => got.push(i) })
    tmp = await mkdtemp(path.join(os.tmpdir(), 'gm-status-'))
    const script = await writeStatusScript(tmp)
    expect(await readFile(script, 'utf8')).not.toContain(mcp.token)
    const run = (env: Record<string, string>): Promise<string> =>
      new Promise((resolve, reject) => {
        const p = spawn(process.execPath, [script], { env: { ...process.env, ...env } })
        let out = ''
        p.stdout.on('data', (d) => (out += d))
        p.on('error', reject)
        p.on('close', () => resolve(out))
        p.stdin.end(JSON.stringify(status('abc', 46144)))
      })
    expect(await run({ TABLETOP_MCP_URL: mcp.url, TABLETOP_MCP_TOKEN: mcp.token })).toBe('GM memory 5%')
    expect(got).toHaveLength(1)
    expect(got[0]).toMatchObject({ session_id: 'abc', context_window: { context_window_size: 1_000_000 } })
    // Wrong token: refused by the server; the line still prints.
    expect(await run({ TABLETOP_MCP_URL: mcp.url, TABLETOP_MCP_TOKEN: 'nope' })).toBe('GM memory 5%')
    expect(got).toHaveLength(1)
    // No app at all: still prints, never hangs.
    expect(await run({ TABLETOP_MCP_URL: '', TABLETOP_MCP_TOKEN: '' })).toBe('GM memory 5%')
  })

  it('finish_handover reaches the app through a real client', async () => {
    const summaries: (string | null)[] = []
    mcp = await startMcpServer({
      table: () => null,
      finishHandover: (s) => {
        summaries.push(s)
        return 'Hand-over received.'
      }
    })
    const c = new Client({ name: 't', version: '0' })
    await c.connect(new StreamableHTTPClientTransport(new URL(mcp.url), { requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } } }))
    const r = (await c.callTool({ name: 'finish_handover', arguments: { summary: ' Vault next. ' } })) as { content: { text: string }[] }
    expect(r.content[0].text).toBe('Hand-over received.')
    await c.callTool({ name: 'finish_handover', arguments: {} })
    expect(summaries).toEqual(['Vault next.', null])
    await c.close()
  })
})
