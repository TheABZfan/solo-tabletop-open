import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')

let tmp: string
let campaign: string
let app: ElectronApplication
let page: Page
let client: Client | null = null

async function mcpInfo(): Promise<{ url: string; token: string }> {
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

/** A fresh MCP client per call: the tool list follows the campaign's options. */
async function tool(name: string, args: Record<string, unknown> = {}): Promise<string> {
  await client?.close().catch(() => undefined)
  const { url, token } = await mcpInfo()
  client = new Client({ name: 'e2e', version: '0' })
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }))
  const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text?: string }[] }
  const text = r.content.map((c) => c.text ?? '').join('\n')
  if (r.isError) throw new Error(`${name}: ${text}`)
  return text
}

async function toolNames(): Promise<string[]> {
  await client?.close().catch(() => undefined)
  const { url, token } = await mcpInfo()
  client = new Client({ name: 'e2e', version: '0' })
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }))
  return (await client.listTools()).tools.map((t) => t.name)
}

async function setOptions(options: Record<string, boolean>, extra: Record<string, unknown> = {}): Promise<void> {
  const file = path.join(campaign, 'campaign.json')
  const c = JSON.parse(await readFile(file, 'utf8'))
  await writeFile(file, JSON.stringify({ ...c, ...extra, options }, null, 2))
}

async function launch(): Promise<void> {
  app = await electron.launch({
    args: [ROOT, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      TABLETOP_TEST_USER_DATA: path.join(tmp, 'userData'),
      TABLETOP_TEST_CAMPAIGN_DIR: campaign,
      TABLETOP_CAMPAIGNS_DIR: path.dirname(campaign),
      TABLETOP_TEST_MCP_INFO_FILE: path.join(tmp, 'mcp-info.json'),
      TABLETOP_TEST_CLAUDE_BIN: process.execPath,
      TABLETOP_TEST_CLAUDE_ARGS: JSON.stringify([path.join(ROOT, 'tests/e2e/fake-claude.js')]),
      TABLETOP_RULES_DIR: path.join(ROOT, 'tests/unit/fixtures/rules'),
      TABLETOP_AUDIO_DIR: path.join(tmp, 'Audio')
    }
  })
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="gm-status"]')).toBeVisible()
  // GM steps play at full speed.
  await page.evaluate(() => (globalThis as unknown as { tabletop: { stage: { control(c: unknown): void } } }).tabletop.stage.control({ type: 'speed', speed: 'fast' }))
}

const sheet = async (): Promise<{ values: Record<string, number>; inventory: { name: string; qty: number }[] }> => JSON.parse(await readFile(path.join(campaign, 'sheets', 'hero.json'), 'utf8'))

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-downtime-'))
  campaign = path.join(tmp, 'Campaigns', 'E2E Campaign')
  await cp(TEMPLATE, campaign, { recursive: true })
})

test.afterEach(async () => {
  await client?.close().catch(() => undefined)
  client = null
  await app?.close().catch(() => undefined)
  await rm(tmp, { recursive: true, force: true })
})

test('the downtime projects and their tool stay away until switched on (the calendar is always there)', async () => {
  await launch()
  await expect(page.locator('[data-testid="view-log"]')).toBeVisible()
  await expect(page.locator('[data-testid="view-calendar"]')).toBeVisible()
  await page.click('[data-testid="view-calendar"]')
  await expect(page.locator('[data-testid="calendar-view"]')).toBeVisible()
  await expect(page.locator('[data-testid="downtime-view"]')).toHaveCount(0)
  let names = await toolNames()
  for (const n of ['calendar', 'calendar_entry', 'pass_time']) expect(names).toContain(n)
  expect(names).not.toContain('downtime_project')
  // Switched on while the app runs (the Campaigns dialog writes the same field): the projects, and tool appear.
  await setOptions({ downtime: true })
  await expect(page.locator('[data-testid="downtime-view"]')).toBeVisible()
  names = await toolNames()
  for (const n of ['pass_time', 'downtime_project']) expect(names).toContain(n)
  // The GM instructions follow by themselves (no button, no console restart).
  await expect.poll(async () => readFile(path.join(campaign, 'AGENTS.md'), 'utf8').catch(() => '')).toContain('modules=downtime')
  await expect(page.locator('[data-testid="brief-warning"]')).toHaveCount(0)
  // And off again.
  await setOptions({})
  await expect(page.locator('[data-testid="downtime-view"]')).toHaveCount(0)
  expect(await toolNames()).not.toContain('downtime_project')
})

test('The player ticks Downtime in the Campaigns dialog and the GM instructions follow by themselves', async () => {
  await launch()
  await page.click('[data-testid="campaigns-button"]')
  await page.click('[data-testid="campaigns-tab-this"]')
  // The copied template has no AGENTS.md yet: write it first, so the instructions start in step.
  await page.click('[data-testid="brief-update"]')
  await expect(page.locator('[data-testid="brief-status"]')).toContainText('match this version')
  await expect(page.locator('[data-testid="brief-warning"]')).toHaveCount(0)
  const downtime = page.locator('[data-testid="option-downtime"] input')
  await expect(downtime).not.toBeChecked()
  await downtime.check()
  await expect(downtime).toBeChecked()
  await expect(page.locator('[data-testid="campaigns-message"]')).toContainText('no restart is needed')
  expect(JSON.parse(await readFile(path.join(campaign, 'campaign.json'), 'utf8')).options).toMatchObject({ downtime: true })
  await expect(page.locator('[data-testid="view-calendar"]')).toBeVisible()
  // No Update button press: the app rewrote AGENTS.md itself.
  await expect(page.locator('[data-testid="brief-status"]')).toContainText('match this version')
  await expect(page.locator('[data-testid="brief-warning"]')).toHaveCount(0)
  const md = await readFile(path.join(campaign, 'AGENTS.md'), 'utf8')
  expect(md).toContain('modules=downtime')
  expect(md).toContain('## Optional rules: Downtime')
  // And off again: the projects go, the instructions follow.
  await downtime.uncheck()
  await expect(downtime).not.toBeChecked()
  await expect.poll(async () => readFile(path.join(campaign, 'AGENTS.md'), 'utf8')).not.toContain('Optional rules')
  await expect(page.locator('[data-testid="brief-warning"]')).toHaveCount(0)
})

test('a craft project the player starts is finished by passing time and lands on the sheet', async () => {
  await setOptions({ downtime: true })
  await launch()
  await page.click('[data-testid="view-calendar"]')
  await expect(page.locator('[data-testid="calendar-daynum"]')).toHaveText('Day 1')
  const gp = (await sheet()).values.gp
  await page.click('[data-testid="new-project"]')
  await page.selectOption('[data-testid="project-preset"]', 'craft-gear')
  await page.fill('[data-testid="project-input"]', '20')
  await page.fill('[data-testid="project-result"]', 'Shortbow')
  await page.click('[data-testid="project-start"]')
  const card = page.locator('[data-testid="project-card"]')
  await expect(card).toContainText('Craft gear')
  await expect(card).toContainText('0 / 2 days')
  // The player asks; only the GM moves the calendar.
  await page.click('[data-testid="spend-downtime"]')
  await page.fill('[data-testid="spend-days"]', '2')
  await page.fill('[data-testid="spend-text"]', 'make the bow')
  await page.click('[data-testid="spend-send"]')
  await expect.poll(async () => (await readFile(path.join(campaign, 'logs', 'events.jsonl'), 'utf8').catch(() => ''))).toContain('wants to spend 2 days on downtime: make the bow')
  await expect(page.locator('[data-testid="calendar-daynum"]')).toHaveText('Day 1')
  const out = await tool('pass_time', { days: 2, reason: 'at the bowyer' })
  expect(out).toContain('finishes "Craft gear"')
  await expect(page.locator('[data-testid="calendar-daynum"]')).toHaveText('Day 3')
  await expect(page.locator('[data-testid="projects-done"]')).toContainText('Shortbow')
  await expect.poll(async () => (await sheet()).inventory.find((i) => i.name === 'Shortbow')?.qty).toBe(1)
  expect((await sheet()).values.gp).toBe(gp - 10)
  await page.click('[data-testid="view-log"]')
  await expect(page.getByText('Shortbow added to the inventory').first()).toBeVisible()
})

test('The player puts something on the calendar, the GM sees it, and it comes up as due when the day comes', async () => {
  await launch()
  await page.click('[data-testid="view-calendar"]')
  await page.click('[data-testid="calendar-add"]')
  await page.fill('[data-testid="entry-title"]', 'Collect the mended mail shirt')
  await page.selectOption('[data-testid="entry-kind"]', 'work')
  await page.fill('[data-testid="entry-offset"]', '2')
  await page.click('[data-testid="entry-save"]')
  await expect(page.locator('[data-testid="calendar-due"]')).toContainText('Collect the mended mail shirt')
  await expect.poll(async () => (await readFile(path.join(campaign, 'logs', 'events.jsonl'), 'utf8').catch(() => ''))).toContain('Collect the mended mail shirt')
  expect(await tool('calendar')).toContain("[e1]")
  await tool('calendar_entry', { action: 'add', title: 'The spy reports', in_days: 2, hidden: true })
  const passed = await tool('pass_time', { days: 2 })
  expect(passed).toContain('Due today:')
  expect(passed).toContain('Collect the mended mail shirt')
  expect(passed).toContain('The spy reports')
  await expect(page.locator('[data-testid="calendar-daynum"]')).toHaveText('Day 3')
  // The secret entry never reaches the window.
  await expect(page.locator('[data-testid="calendar-view"]')).not.toContainText('The spy reports')
  await page.locator('[data-testid="calendar-entry-e1"] .cal-tick').click()
  await expect(page.locator('[data-testid="calendar-entry-e1"]')).toHaveCount(0)
  expect(JSON.parse(await readFile(path.join(campaign, 'calendar', 'entries.json'), 'utf8')).entries[0].status).toBe('done')
})
