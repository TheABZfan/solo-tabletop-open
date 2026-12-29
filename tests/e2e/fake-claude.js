// Stand-in for the claude CLI in end-to-end tests: echoes what it is given, so the
// tests never use a real login. Prints its environment check (and any first prompt), then echoes input.
const hasUrl = !!process.env.TABLETOP_MCP_URL
const hasToken = /^[0-9a-f]{64}$/.test(process.env.TABLETOP_MCP_TOKEN || '')
const leaked = !!process.env.ANTHROPIC_API_KEY
const prompt = process.argv.slice(2).join(' ')
process.stdout.write(`FAKE-CLAUDE ready url=${hasUrl} token=${hasToken} apikey=${leaked} cwd=${process.cwd()}\r\n`)
if (prompt) process.stdout.write(`prompt=${prompt}\r\n`)
process.stdin.setRawMode && process.stdin.setRawMode(true)
process.stdin.on('data', (d) => process.stdout.write(`echo:${d.toString()}\r\n`))

// With FAKE_CLAUDE_REPLY set, Enter on its own "finishes a reply": like Claude Code's Stop hook, it posts the
// reply to the stop address beside the table server address it was given (the AI player's relay waits for that).
if (process.env.FAKE_CLAUDE_REPLY) {
  const http = require('http')
  process.stdin.on('data', (d) => {
    if (d.toString() !== '\r') return
    let url
    try {
      url = new URL(process.env.TABLETOP_MCP_URL || '')
    } catch {
      return
    }
    const who = url.pathname.startsWith('/player') ? 'player' : 'gm'
    const body = JSON.stringify({ session_id: `fake-${who}`, hook_event_name: 'Stop', last_assistant_message: `${process.env.FAKE_CLAUDE_REPLY} (${who})` })
    const req = http.request({
      host: url.hostname,
      port: url.port,
      path: url.pathname.replace(/mcp$/, 'hooks/stop'),
      method: 'POST',
      headers: { authorization: 'Bearer ' + (process.env.TABLETOP_MCP_TOKEN || ''), 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) }
    })
    req.on('error', () => undefined)
    req.end(body)
  })
}
