import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

// New session (GM hand-over), the fresh-conversation note and the GM memory gauge.

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')

let tmp: string
let campaign: string
let app: ElectronApplication
let page: Page
let client: Client | null = null

async function mcpInfo(): Promise<{ url: string; token: string; hookUrl: string }> {
  const file = path.join(tmp, 'mcp-info.json')
  for (let i = 0; i < 100; i++) {
    try {
      return JSON.parse(await readFile(file, 'utf8'))
    } catch {
      await new Promise((r) => setTimeout(r, 100))
    }
  }
  throw new Error('MCP info file never appeared')
}

async function tool(name: string, args: Record<string, unknown> = {}) {
  if (!client) {
    const { url, token } = await mcpInfo()
    client = new Client({ name: 'e2e', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }))
  }
  return (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { type: string; text?: string }[] }
}

async function post(p: string, body: unknown): Promise<Response> {
  const { hookUrl, token } = await mcpInfo()
  return fetch(new URL(p, hookUrl), { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) })
}

const status = (session: string, used: number, size: number) => ({
  session_id: session,
  model: { id: 'claude-opus-5-5', display_name: 'Opus 5.5' },
  context_window: { context_window_size: size, current_usage: { input_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: used - 10 } }
})

async function tableLog(): Promise<string[]> {
  try {
    return (await readFile(path.join(campaign, 'logs', 'table-log.jsonl'), 'utf8'))
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l).text)
  } catch {
    return []
  }
}

async function launch(): Promise<void> {
  app = await electron.launch({
    args: [ROOT, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      TABLETOP_TEST_USER_DATA: path.join(tmp, 'userData'),
      TABLETOP_TEST_CAMPAIGN_DIR: campaign,
      TABLETOP_TEST_MCP_INFO_FILE: path.join(tmp, 'mcp-info.json'),
      TABLETOP_TEST_CLAUDE_BIN: process.execPath,
      TABLETOP_TEST_CLAUDE_ARGS: JSON.stringify([path.join(ROOT, 'tests/e2e/fake-claude.js')]),
      TABLETOP_RULES_DIR: path.join(ROOT, 'tests/unit/fixtures/rules'),
      TABLETOP_TEST_HANDOVER_DELAY_MS: '300',
      TABLETOP_TEST_HANDOVER_FORCE_MS: '1500'
    }
  })
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="terminal"]')).toContainText('FAKE-CLAUDE ready', { timeout: 15000 })
}

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-'))
  campaign = path.join(tmp, 'Solo Tabletop', 'Campaigns', 'E2E Campaign')
  await cp(TEMPLATE, campaign, { recursive: true })
  await launch()
})

test.afterEach(async () => {
  await client?.close()
  client = null
  await app?.close()
  await rm(tmp, { recursive: true, force: true })
})

test('New session: hand-over request, finish_handover, fresh console with the start-up prompt; gauge and notes', async () => {
  const term = page.locator('[data-testid="terminal"]')
  const gauge = page.locator('[data-testid="gm-memory"]')
  await expect(gauge).toContainText('GM memory –')

  // The launch settings run the status line script with the app's own Node.
  const s = JSON.parse(await readFile(path.join(tmp, 'userData', 'run', 'claude-settings.json'), 'utf8'))
  expect(s.statusLine.command).toMatch(/^ELECTRON_RUN_AS_NODE=1 ".+" ".+\/run\/gm-status\.js"$/)

  // The gauge follows the status reports: amber at 60%, red at 80% with the hint.
  expect((await post('/hooks/status', status('first', 130_000, 200_000))).status).toBe(204)
  await expect(gauge).toHaveClass(/amber/)
  await expect(gauge).toContainText('65%')
  await post('/hooks/status', status('first', 170_000, 200_000))
  await expect(gauge).toHaveClass(/red/)
  await expect(page.locator('[data-testid="gm-memory-hint"]')).toHaveText('Time for a New session')
  await expect(gauge).toHaveAttribute('title', /170,000 of 200,000 tokens/)

  // A fresh conversation's first message is told to catch up; the second is not.
  const first = (await (await post('/hooks/prompt', { session_id: 'first', prompt: 'hello' })).json()) as { hookSpecificOutput?: { additionalContext: string } }
  expect(first.hookSpecificOutput?.additionalContext).toContain('This is a new GM conversation')
  const second = (await (await post('/hooks/prompt', { session_id: 'first', prompt: 'again' })).json()) as { hookSpecificOutput?: { additionalContext: string } }
  expect(second.hookSpecificOutput?.additionalContext ?? '').not.toContain('new GM conversation')

  // New session: confirm in the app, the request is typed into the console with Enter.
  await page.locator('[data-testid="more-button"]').click()
  await page.locator('[data-testid="new-session-button"]').click()
  await expect(page.locator('[data-testid="new-session-dialog"]')).toContainText('The GM writes a hand-over to the journal, makes a backup')
  await page.locator('[data-testid="new-session-confirm"]').click()
  await expect(page.locator('[data-testid="handover-state"]')).toContainText('Handing over')
  await page.locator('[data-testid="more-button"]').click()
  await expect(page.locator('[data-testid="new-session-button"]')).toBeDisabled()
  await expect(term).toContainText('echo:((Hand-over request from the app')
  await expect(term).toContainText('finish_handover. Don')
  const echoes = async (): Promise<number> => ((await term.textContent()) ?? '').split('echo:').length - 1
  await expect.poll(echoes).toBeGreaterThanOrEqual(2) // the text, then Enter

  // The GM finishes: the console restarts fresh with the start-up prompt and the gauge resets.
  const r = await tool('finish_handover', { summary: 'The player is at the vault door.' })
  expect(r.content[0].text).toContain('restarts in a few seconds')
  await expect(term).toContainText('prompt=((New session after a hand-over. Follow your start-up routine, then give me a short recap.))')
  await expect(term).not.toContainText('Hand-over request')
  await expect(page.locator('[data-testid="handover-state"]')).toHaveCount(0)
  await expect(page.locator('[data-testid="new-session-button"]')).toBeEnabled()
  await page.keyboard.press('Escape')
  await expect(gauge).toContainText('GM memory –')
  await expect.poll(tableLog).toContain('The GM handed over; a new GM session started.')

  // The new conversation hears the previous GM's summary with its first message.
  const next = (await (await post('/hooks/prompt', { session_id: 'second', prompt: 'hi' })).json()) as { hookSpecificOutput?: { additionalContext: string } }
  expect(next.hookSpecificOutput?.additionalContext).toContain('The player is at the vault door.')

  // Closing the app and opening it again carries on with that conversation, which isn't told to catch up.
  const transcript = path.join(tmp, 'third.jsonl')
  await writeFile(transcript, '{}\n')
  await post('/hooks/prompt', { session_id: 'third', prompt: 'hi', transcript_path: transcript })
  await expect.poll(() => readFile(path.join(tmp, 'userData', 'gm-conversations.json'), 'utf8').catch(() => '')).toContain('third')
  await client?.close()
  client = null
  await app.close()
  await rm(path.join(tmp, 'mcp-info.json'))
  await launch()
  await expect(page.locator('[data-testid="terminal"]')).toContainText('prompt=--resume third')
  const morning = (await (await post('/hooks/prompt', { session_id: 'third', prompt: 'good morning' })).json()) as { hookSpecificOutput?: { additionalContext: string } }
  expect(morning.hookSpecificOutput?.additionalContext ?? '').not.toContain('new GM conversation')
  // Restart GM console still starts a fresh one.
  await page.locator('[data-testid="more-button"]').click()
  await page.locator('[data-testid="restart-console"]').click()
  await expect(page.locator('[data-testid="terminal"]')).not.toContainText('--resume')
  await expect(page.locator('[data-testid="terminal"]')).toContainText('FAKE-CLAUDE ready')
})

test('New session: Cancel, then Restart anyway after the wait', async () => {
  const term = page.locator('[data-testid="terminal"]')
  await page.locator('[data-testid="more-button"]').click()
  await page.locator('[data-testid="new-session-button"]').click()
  await page.locator('[data-testid="new-session-confirm"]').click()
  await expect(page.locator('[data-testid="handover-state"]')).toContainText('Handing over')
  await page.locator('[data-testid="handover-cancel"]').click()
  await expect(page.locator('[data-testid="handover-state"]')).toHaveCount(0)
  // A late finish_handover after Cancel doesn't restart.
  expect((await tool('finish_handover')).content[0].text).toContain('cancelled')
  await page.waitForTimeout(800)
  await expect(term).not.toContainText('prompt=')

  await page.locator('[data-testid="more-button"]').click()
  await page.locator('[data-testid="new-session-button"]').click()
  await page.locator('[data-testid="new-session-confirm"]').click()
  await expect(page.locator('[data-testid="handover-force"]')).toBeVisible({ timeout: 8000 })
  await page.locator('[data-testid="handover-force"]').click()
  await expect(term).toContainText('prompt=((New session after a hand-over.')
  await expect.poll(tableLog).toContain('A new GM session started (the hand-over was not confirmed).')
})
