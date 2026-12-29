import { describe, expect, it } from 'vitest'
import { execFile } from 'node:child_process'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { CODEX_DOC_BYTES, NOT_MCP_TOOLS, codexArgs, codexProfileToml, codexUsage, hookCommand, stopTranscript, writeHookScript } from '../../src/main/agents'
import { guardTool, preToolInput } from '../../src/main/agentGuard'
import { agentFor, rememberAgent, sameAgentAsLast, setCampaignAgent } from '../../src/main/agentChoice'
import { lastGm, rememberGm } from '../../src/main/lastGm'
import { Table } from '../../src/main/table'
import { SYSTEMS, tempCampaign } from './helpers'

describe('Codex profile', () => {
  const hook = hookCommand('/app/Solo Tabletop', '/run/agent-hook.js', '/hooks/prompt', true)

  it('raises the AGENTS.md limit, keeps the plain sandbox and wires the three hooks (and 3 more)', () => {
    // raises the AGENTS.md limit, keeps the plain sandbox and wires the three hooks
    {
      const toml = codexProfileToml({
        name: 'solo-tabletop-gm',
        mcpUrl: 'http://127.0.0.1:4100/mcp',
        prompt: hook,
        stop: hookCommand('/app/Solo Tabletop', '/run/agent-hook.js', '/hooks/stop', false),
        preTool: hookCommand('/app/Solo Tabletop', '/run/agent-hook.js', '/hooks/pretool', true)
      })
      expect(toml).toContain(`project_doc_max_bytes = ${CODEX_DOC_BYTES}`)
      expect(toml).toContain('sandbox_mode = "workspace-write"')
      // A permissions profile would make Codex's basic Windows sandbox refuse every command.
      expect(toml).not.toContain('default_permissions')
      expect(toml).toContain('url = "http://127.0.0.1:4100/mcp"')
      expect(toml).toContain('bearer_token_env_var = "TABLETOP_MCP_TOKEN"')
      expect(toml).toContain('default_tools_approval_mode = "approve"')
      // No token or other secret ever lands in the file.
      expect(toml).not.toMatch(/Bearer/)
      expect(toml).toMatch(/\[\[hooks\.UserPromptSubmit\.hooks\]\][^[]*additionalContextLimit = 0/)
      expect(toml).toMatch(/\[\[hooks\.Stop\.hooks\]\][^[]*\/hooks\/stop/)
      expect(toml).toMatch(/\[\[hooks\.PreToolUse\]\]\nmatcher = [^\n]+\n\[\[hooks\.PreToolUse\.hooks\]\][^[]*\/hooks\/pretool answer[^[]*onFailure = "block"/)
      // The fence check skips the table tools, so it can never block them.
      const notMcp = new RegExp(NOT_MCP_TOOLS)
      for (const name of ['Bash', 'apply_patch', 'view_image', 'mcp', 'mcp_x', 'm']) expect(notMcp.test(name)).toBe(true)
      expect(notMcp.test('mcp__tabletop__roll')).toBe(false)
      // Top-level keys come before the first table (or TOML puts them inside it).
      const firstTable = toml.indexOf('\n[')
      expect(toml.indexOf('sandbox_mode')).toBeLessThan(firstTable)
      expect(toml.indexOf('project_doc_max_bytes')).toBeLessThan(firstTable)
    }

    // gives the AI player a read-only sandbox, no web and no prompt hook
    {
      const toml = codexProfileToml({ name: 'solo-tabletop-player', mcpUrl: 'http://127.0.0.1:4100/player/mcp', stop: hook, player: true })
      expect(toml).toContain('web_search = "disabled"')
      expect(toml).toContain('sandbox_mode = "read-only"')
      expect(toml).not.toContain('UserPromptSubmit')
    }

    // quotes the hook command for sh and for cmd.exe
    expect(hook.command).toBe("ELECTRON_RUN_AS_NODE=1 '/app/Solo Tabletop' '/run/agent-hook.js' /hooks/prompt answer")
    // Codex runs Windows hooks in Windows PowerShell (5.1 has no "&&").
    expect(hook.commandWindows).toBe("$env:ELECTRON_RUN_AS_NODE='1'; & '/app/Solo Tabletop' '/run/agent-hook.js' /hooks/prompt answer")
    expect(hookCommand("C:/the player's/x.exe", 's.js', '/p', false).commandWindows).toContain("'C:/the player''s/x.exe'")

    // starts, resumes and plays with the right arguments
    expect(codexArgs({ profile: 'p' })).toEqual(['--profile', 'p', '--no-daemon', '--ask-for-approval', 'on-request', '--dangerously-bypass-hook-trust'])
    expect(codexArgs({ profile: 'p', resume: true }).slice(0, 2)).toEqual(['resume', '--last'])
    expect(codexArgs({ profile: 'p', resume: 'abc-1' }).slice(0, 2)).toEqual(['resume', 'abc-1'])
    expect(codexArgs({ profile: 'p', prompt: '((New session.))' }).at(-1)).toBe('((New session.))')
    expect(codexArgs({ profile: 'p', player: true })).toContain('never')
  })
})

describe('Codex hooks and memory gauge', () => {
  it('the hook script hands the input to the app and prints its answer; reads the context use from the last token count in the transcript', async () => {
    // the hook script hands the input to the app and prints its answer
    {
      const dir = await mkdtemp(path.join(os.tmpdir(), 'agent-hook-'))
      const got: { path?: string; auth?: string; body?: string } = {}
      const server = http.createServer((req, res) => {
        let body = ''
        req.on('data', (d) => (body += d))
        req.on('end', () => {
          Object.assign(got, { path: req.url, auth: req.headers.authorization, body })
          res.end(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: 'TABLE EVENTS' } }))
        })
      })
      await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()))
      const port = (server.address() as { port: number }).port
      try {
        const script = await writeHookScript(dir)
        const out = await new Promise<string>((resolve, reject) => {
          const child = execFile(process.execPath, [script, '/hooks/prompt', 'answer'], { env: { TABLETOP_MCP_URL: `http://127.0.0.1:${port}/mcp`, TABLETOP_MCP_TOKEN: 'tok' }, timeout: 10000 }, (err, stdout) => (err ? reject(err) : resolve(String(stdout))))
          child.stdin?.end('{"prompt":"hi","session_id":"s1"}')
        })
        expect(got).toEqual({ path: '/hooks/prompt', auth: 'Bearer tok', body: '{"prompt":"hi","session_id":"s1"}' })
        expect(JSON.parse(out).hookSpecificOutput.additionalContext).toBe('TABLE EVENTS')
      } finally {
        server.close()
        await rm(dir, { recursive: true, force: true })
      }
    }

    // reads the context use from the last token count in the transcript
    {
      const dir = await mkdtemp(path.join(os.tmpdir(), 'codex-usage-'))
      const file = path.join(dir, 'rollout-1.jsonl')
      const count = (used: number): string =>
        JSON.stringify({ type: 'event_msg', payload: { type: 'token_count', info: { last_token_usage: { total_tokens: used }, model_context_window: 258400 } } })
      await writeFile(file, [count(1000), JSON.stringify({ type: 'event_msg', payload: { type: 'agent_message' } }), count(64600), '{"cut'].join('\n'))
      try {
        const body = JSON.stringify({ session_id: 's1', transcript_path: file, last_assistant_message: 'x' })
        const at = stopTranscript(body)!
        expect(await codexUsage(at.transcriptPath, at.sessionId)).toEqual({ session_id: 's1', model: null, context_window: { context_window_size: 258400, current_usage: { input_tokens: 64600 } } })
        expect(await codexUsage(path.join(dir, 'missing.jsonl'), 's1')).toBeNull()
        expect(await codexUsage('relative.jsonl', 's1')).toBeNull()
        expect(stopTranscript('not json')).toBeNull()
      } finally {
        await rm(dir, { recursive: true, force: true })
      }
    }
  })
})

describe('campaign agent choice', () => {
  it('defaults to Claude Code, remembers the choice, and starts fresh after a switch', async () => {
    const { dir, cleanup } = await tempCampaign()
    const t = await Table.open(dir, { systemsDir: SYSTEMS })
    try {
      expect(agentFor(t, 'gm')).toBe('claude')
      // Campaigns from before the choice ran on Claude Code, so it may carry on.
      expect(sameAgentAsLast(t, 'gm', 'claude')).toBe(true)
      await setCampaignAgent(t, 'gm', 'codex')
      expect(agentFor(t, 'gm')).toBe('codex')
      expect(agentFor(t, 'player')).toBe('claude')
      expect(sameAgentAsLast(t, 'gm', 'codex')).toBe(false)
      await rememberAgent(t, 'gm', 'codex')
      expect(sameAgentAsLast(t, 'gm', 'codex')).toBe(true)
      await expect(setCampaignAgent(t, 'player', 'gemini')).rejects.toThrow(/no agent/)
    } finally {
      await t.close()
      await cleanup()
    }
  })
})

describe('the last GM of a campaign', () => {
  it('is reopened with the same agent while its conversation file is there, per campaign', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'last-gm-'))
    const file = path.join(dir, 'a.jsonl')
    await writeFile(file, '{}\n')
    const gm = { agent: 'claude' as const, sessionId: 'a-1', transcript: file, startedAt: 5 }
    expect(await lastGm(dir, '/c/one', 'claude')).toBeNull()
    // Written side by side: neither is lost.
    await Promise.all([rememberGm(dir, '/c/one', gm), rememberGm(dir, '/c/two', { ...gm, sessionId: 'b-2' })])
    expect(await lastGm(dir, '/c/one', 'claude')).toEqual(gm)
    expect((await lastGm(dir, '/c/two', 'claude'))?.sessionId).toBe('b-2')
    expect(await lastGm(dir, '/c/one', 'codex')).toBeNull()
    // Nothing that could be read as an option reaches the command line.
    await rememberGm(dir, '/c/three', { ...gm, sessionId: '--evil' })
    expect(await lastGm(dir, '/c/three', 'claude')).toBeNull()
    await rm(file)
    expect(await lastGm(dir, '/c/one', 'claude')).toBeNull()
    await rm(dir, { recursive: true, force: true })
  })
})

describe('Codex fences (PreToolUse check)', () => {
  const docs = path.resolve('/docs/Solo Tabletop')
  const g = {
    own: [path.join(docs, 'Campaigns', 'Corin Hartwell'), path.join(docs, 'Worlds', 'Eastmere'), path.join(docs, 'Rules')],
    fenced: [path.join(docs, 'Campaigns', 'The Quiet War'), path.join(docs, 'Worlds', 'Norhaven'), path.join(docs, 'Autosaves')],
    roots: [path.join(docs, 'Campaigns'), path.join(docs, 'Worlds')],
    secrets: [path.join(docs, 'Campaigns', 'Corin Hartwell', 'gm-secrets')]
  }
  const sh = (command: string): string | null => guardTool('Bash', { command }, g)
  it('lets the GM work in its own campaign, world and rules (and 2 more)', () => {
    // lets the GM work in its own campaign, world and rules
    expect(sh('Get-Content journal/story.md')).toBeNull()
    expect(sh(`Get-Content "${path.join(docs, 'Worlds', 'Eastmere', 'Primer.md')}"`)).toBeNull()
    expect(sh('Get-Content gm-secrets/plans.md')).toBeNull()
    expect(guardTool('mcp__tabletop__roll', { anything: '../..' }, g)).toBeNull()

    // blocks other campaigns, worlds, copies, ".." and writes into gm-secrets
    expect(sh(`Get-Content "${path.join(docs, 'Campaigns', 'The Quiet War', 'AGENTS.md')}"`)).toMatch(/outside/)
    expect(sh(`ls "${path.join(docs, 'Campaigns')}/"`)).toMatch(/outside/)
    expect(sh('cat ../The Quiet War/AGENTS.md')).toMatch(/\.\./)
    expect(sh('rg -n Zebulon ~/Documents/Norhaven/')).toMatch(/outside/)
    expect(sh('Set-Content gm-secrets/plans.md "the twist"')).toMatch(/secret_write/)
    expect(guardTool('apply_patch', { command: '*** Begin Patch\n*** Update File: gm-secrets/plans.md\n' }, g)).toMatch(/secret_write/)
    expect(guardTool('view_image', { path: path.join(docs, 'Worlds', 'Norhaven', 'map.png') }, g)).toMatch(/outside/)

    // keeps the AI player to the table tools
    {
      const p = { own: [], fenced: [], roots: [], secrets: [], player: true }
      expect(guardTool('Bash', { command: 'ls' }, p)).toMatch(/table tools/)
      expect(guardTool('mcp__tabletop__say', {}, p)).toBeNull()
      expect(preToolInput('{"tool_name":"Bash","tool_input":{"command":"ls"}}')).toEqual({ toolName: 'Bash', input: { command: 'ls' } })
    }
  })
})
