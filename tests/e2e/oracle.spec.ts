import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, readFile, rm, mkdir } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')

let tmp: string
let campaign: string
let worlds: string
let app: ElectronApplication
let page: Page
let client: Client | null = null

async function tool(name: string, args: Record<string, unknown> = {}): Promise<string> {
  if (!client) {
    const file = path.join(tmp, 'mcp-info.json')
    let info: { url: string; token: string } | null = null
    for (let i = 0; i < 100 && !info; i++) {
      try {
        info = JSON.parse(await readFile(file, 'utf8'))
      } catch {
        await new Promise((r) => setTimeout(r, 100))
      }
    }
    client = new Client({ name: 'e2e', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(info!.url), { requestInit: { headers: { Authorization: `Bearer ${info!.token}` } } }))
  }
  const r = (await client.callTool({ name, arguments: args })) as { content: { text?: string }[] }
  return r.content.map((c) => c.text ?? '').join('\n')
}

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-oracle-'))
  campaign = path.join(tmp, 'Solo Tabletop', 'Campaigns', 'E2E Campaign')
  worlds = path.join(tmp, 'Solo Tabletop', 'Worlds')
  await cp(TEMPLATE, campaign, { recursive: true })
  await mkdir(worlds, { recursive: true })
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
      TABLETOP_WORLDS_DIR: worlds,
      TABLETOP_AUDIO_DIR: path.join(tmp, 'Audio')
    }
  })
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="gm-status"]')).toBeVisible()
})

test.afterEach(async () => {
  await client?.close()
  client = null
  await app?.close()
  await rm(tmp, { recursive: true, force: true })
})

test('The player asks the oracle and rolls a table; the GM rolls an encounter the player sees only the dice of', async () => {
  // Instant dice keep the test quick; the physics still decides.
  const anim = page.getByTestId('dice-animate')
  if (await anim.isChecked()) await anim.uncheck()
  await page.getByTestId('panel-head-oracle').click()
  const panel = page.getByTestId('oracle-panel')
  await expect(panel).toBeVisible()

  await panel.getByTestId('oracle-question').fill('Is the innkeeper still awake?')
  await panel.getByTestId('oracle-odds').selectOption('likely')
  await panel.getByTestId('oracle-ask').click()
  const answer = panel.getByTestId('oracle-answer')
  await expect(answer).toContainText('Is the innkeeper still awake? (Likely)')
  await expect(answer).toContainText(/^.*(Yes|No)/)
  const oracleRoll = page.getByTestId('roll-entry').filter({ hasText: 'Oracle: Is the innkeeper still awake?' })
  await expect(oracleRoll.getByTestId('roll-result')).toContainText(/Yes|No/)

  // Read a table, then roll on it from the reader.
  await panel.getByTestId('table-pick').selectOption('app:weather-temperate-autumn')
  await panel.getByTestId('table-read').click()
  const dialog = page.getByTestId('table-dialog')
  await expect(dialog).toContainText('Weather, temperate autumn')
  await expect(dialog).toContainText('Crisp and clear')
  await dialog.getByTestId('table-dialog-roll').click()
  await expect(dialog).toHaveCount(0)
  const weather = page.getByTestId('roll-entry').filter({ hasText: 'Weather, temperate autumn' })
  await expect(weather.getByTestId('roll-result')).not.toBeEmpty()

  // The GM rolls an encounter: dice and table name for the player, the result for the GM only.
  const gm = await tool('roll_table', { table: 'Road encounters, levels 1-4' })
  expect(gm).toContain('The player saw the dice and the table name only')
  const enc = page.getByTestId('roll-entry').filter({ hasText: 'Road encounters, levels 1-4' })
  await expect(enc.getByTestId('roll-result')).toHaveText('the GM keeps the result')
  const row = /→ \[[\d-]+\] (.+?)\n/.exec(gm)![1]
  await expect(page.locator('body')).not.toContainText(row.slice(0, 20))
  // Each outcome sits inside its own row of the list, not floating over the rolls around it.
  await page.getByTestId('panel-head-rolls').click()
  for (const entry of [oracleRoll, weather, enc]) {
    const row = (await entry.boundingBox())!
    const outcome = (await entry.getByTestId('roll-result').boundingBox())!
    expect(outcome.y).toBeGreaterThanOrEqual(row.y)
    expect(outcome.y + outcome.height).toBeLessThanOrEqual(row.y + row.height + 1)
    expect(outcome.x + outcome.width).toBeLessThanOrEqual(row.x + row.width + 1)
  }
  await page.screenshot({ path: path.join(ROOT, 'test-results', 'oracle-panel.png') })

  // "Let the GM judge": the question waits until the GM answers it.
  await page.getByTestId('panel-head-oracle').click()
  await panel.getByTestId('oracle-question').fill('Does the old bridge hold?')
  await panel.getByTestId('oracle-odds').selectOption('gm')
  await panel.getByTestId('oracle-ask').click()
  await expect(panel.getByTestId('oracle-wait')).toContainText('Does the old bridge hold?')
  expect(await tool('get_events')).toContain('wants you to judge the odds')
  expect(await tool('ask_oracle', { question: 'Does the old bridge hold?', likelihood: 'unlikely', for_player: true })).toContain("the player's question")
  await expect(panel.getByTestId('oracle-wait')).toHaveCount(0)
})
