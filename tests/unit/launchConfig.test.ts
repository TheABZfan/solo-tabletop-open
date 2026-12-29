import { describe, expect, it } from 'vitest'
import { consoleEnv, launchSettings, mcpJson } from '../../src/main/launchConfig'
import { findOnPath, toCommand } from '../../src/main/claudeBinary'

describe('launch config', () => {
  it('.mcp.json uses environment variables, never a literal token (and 2 more)', () => {
    // .mcp.json uses environment variables, never a literal token
    {
      const text = JSON.stringify(mcpJson())
      expect(text).toContain('${TABLETOP_MCP_URL}')
      expect(text).toContain('Bearer ${TABLETOP_MCP_TOKEN}')
      expect(mcpJson()).toEqual({
        mcpServers: {
          tabletop: {
            type: 'http',
            url: '${TABLETOP_MCP_URL}',
            headers: { Authorization: 'Bearer ${TABLETOP_MCP_TOKEN}' },
            // Longer than any turn takes to play: Claude Code's own limit is 60 seconds.
            timeout: 3600000
          }
        }
      })
    }

    // launch settings approve only the table server and its tools, and add the prompt hook
    {
      const s = launchSettings('http://127.0.0.1:5/hooks/prompt') as Record<string, unknown>
      expect(s.enabledMcpjsonServers).toEqual(['tabletop'])
      expect(s.permissions).toEqual({ allow: ['mcp__tabletop__*'] })
      expect(s.hooks).toEqual({
        UserPromptSubmit: [
          {
            hooks: [
              {
                type: 'http',
                url: 'http://127.0.0.1:5/hooks/prompt',
                timeout: 10,
                headers: { Authorization: 'Bearer $TABLETOP_MCP_TOKEN' },
                allowedEnvVars: ['TABLETOP_MCP_TOKEN']
              }
            ]
          }
        ]
      })
      // No literal token anywhere.
      expect(JSON.stringify(s)).not.toMatch(/[0-9a-f]{64}/)
    }

    // console environment sets our variables and strips API credentials
    {
      const env = consoleEnv(
        { PATH: '/bin', ANTHROPIC_API_KEY: 'sk-x', anthropic_auth_token: 'y', ELECTRON_RUN_AS_NODE: '1', TABLETOP_TEST_X: '1' },
        'http://127.0.0.1:5/mcp',
        'abc'
      )
      expect(env.PATH).toBe('/bin')
      expect(env.TABLETOP_MCP_URL).toBe('http://127.0.0.1:5/mcp')
      expect(env.TABLETOP_MCP_TOKEN).toBe('abc')
      expect(env.CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS).toBe('0')
      expect(Object.keys(env).map((k) => k.toUpperCase())).not.toContain('ANTHROPIC_API_KEY')
      expect(Object.keys(env).map((k) => k.toUpperCase())).not.toContain('ANTHROPIC_AUTH_TOKEN')
      expect(env.ELECTRON_RUN_AS_NODE).toBeUndefined()
      expect(env.TABLETOP_TEST_X).toBeUndefined()
    }
  })
})

describe('finding claude', () => {
  it('searches PATH with PATHEXT on Windows; returns null when missing; runs .cmd shims through cmd.exe', () => {
    // searches PATH with PATHEXT on Windows
    {
      const files = new Set(['C:\\Users\\User\\.local\\bin\\claude.exe'])
      const found = findOnPath(
        'claude',
        { Path: 'C:\\Windows;"C:\\Users\\User\\.local\\bin"', PATHEXT: '.COM;.EXE;.CMD' },
        'win32',
        (p) => files.has(p)
      )
      expect(found).toBe('C:\\Users\\User\\.local\\bin\\claude.exe')
    }

    // returns null when missing
    expect(findOnPath('claude', { PATH: '/nowhere' }, 'linux', () => false)).toBeNull()

    // runs .cmd shims through cmd.exe
    {
      const c = toCommand('C:\\npm\\claude.cmd', ['--settings', 'C:\\x y\\s.json'], 'win32')
      expect(c.args).toEqual(['/d', '/s', '/c', 'C:\\npm\\claude.cmd', '--settings', 'C:\\x y\\s.json'])
      expect(toCommand('C:\\bin\\claude.exe', ['a'], 'win32')).toEqual({ file: 'C:\\bin\\claude.exe', args: ['a'] })
    }
  })
})
