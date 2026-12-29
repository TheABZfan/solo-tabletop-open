import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

// Shapes on the battlemap: the player draws them with the Shapes tool, the GM hears who is inside, and the GM can place them too.

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')

let tmp: string
let campaign: string
let app: ElectronApplication
let page: Page
let client: Client | null = null

async function tool(name: string, args: Record<string, unknown> = {}) {
  if (!client) {
    let info: { url: string; token: string } | null = null
    for (let i = 0; i < 100 && !info; i++) {
      try {
        info = JSON.parse(await readFile(path.join(tmp, 'mcp-info.json'), 'utf8'))
      } catch {
        await new Promise((r) => setTimeout(r, 100))
      }
    }
    if (!info) throw new Error('MCP info file never appeared')
    client = new Client({ name: 'e2e', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(info.url), { requestInit: { headers: { Authorization: `Bearer ${info.token}` } } }))
  }
  return (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text?: string }[] }
}
const textOf = (r: { content: { text?: string }[] }): string => r.content.map((c) => c.text ?? '').join('\n')

async function events(): Promise<string[]> {
  try {
    return (await readFile(path.join(campaign, 'logs', 'events.jsonl'), 'utf8')).split('\n').filter(Boolean).map((l) => JSON.parse(l).text)
  } catch {
    return []
  }
}

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-shapes-'))
  campaign = path.join(tmp, 'Solo Tabletop', 'Campaigns', 'E2E Campaign')
  await cp(TEMPLATE, campaign, { recursive: true })
  app = await electron.launch({
    args: [ROOT, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      TABLETOP_TEST_USER_DATA: path.join(tmp, 'userData'),
      TABLETOP_TEST_CAMPAIGN_DIR: campaign,
      TABLETOP_TEST_MCP_INFO_FILE: path.join(tmp, 'mcp-info.json'),
      TABLETOP_TEST_CLAUDE_BIN: process.execPath,
      TABLETOP_TEST_CLAUDE_ARGS: JSON.stringify([path.join(ROOT, 'tests/e2e/fake-claude.js')]),
      TABLETOP_RULES_DIR: path.join(ROOT, 'tests/unit/fixtures/rules')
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

test('The player draws a cone, moves it, and the GM places and clears shapes', async () => {
  await expect(page.locator('[data-testid="token-list"] li')).not.toHaveCount(0)
  await page.getByTestId('shapes-button').click()
  await expect(page.getByTestId('shapes-panel')).toBeVisible()
  await page.getByTestId('shape-kind-cone').click()
  await page.getByTestId('shape-name').fill('Burning Hands')

  // Drag a cone out across the middle of the map.
  // Floating panels cover the right of the map, so work in the open part on the left.
  const box = (await page.getByTestId('map-canvas').boundingBox())!
  const cx = box.x + 80
  const cy = 560
  await page.mouse.move(cx, cy)
  await page.mouse.down()
  await page.mouse.move(cx + 80, cy - 20, { steps: 4 })
  await page.mouse.move(cx + 160, cy - 40, { steps: 4 })
  await expect(page.getByTestId('shape-draft')).toContainText('ft cone')
  await page.mouse.up()
  await expect(page.locator('[data-testid="shape-list"] li')).toHaveCount(1)
  await expect(page.locator('[data-testid="shape-list"] li').first()).toHaveAttribute('data-kind', 'cone')
  await expect.poll(async () => (await events()).join('\n')).toMatch(/put a shape on the battlemap: "Burning Hands" \d+ ft cone/)
  await page.screenshot({ path: path.join(ROOT, 'test-results', 'shapes-cone.png') })

  // Pick it and drag it somewhere else: the GM hears where it is now.
  await page.mouse.move(cx + 60, cy - 15)
  await page.mouse.down()
  await page.mouse.move(cx + 60, cy + 70, { steps: 5 })
  await page.mouse.up()
  await expect.poll(async () => (await events()).join('\n')).toMatch(/moved a shape: now "Burning Hands"/)
  await expect(page.getByTestId('shape-delete')).toBeVisible()

  // The GM's own shape and the table description.
  expect(textOf(await tool('place_shape', { kind: 'circle', at: 'H6', corner: true, size: 20, name: 'Fireball', color: '#ff6b4a' }))).toMatch(/Placed shape fireball/)
  await expect(page.locator('[data-testid="shape-list"] li')).toHaveCount(2)
  expect(textOf(await tool('list_shapes'))).toMatch(/fireball: "Fireball" 20 ft radius circle centred on the top-left corner of H6; put down by you; inside: .*Bandit/)
  await page.screenshot({ path: path.join(ROOT, 'test-results', 'shapes-two.png') })

  // A custom outline: four corners, then Enter.
  await page.keyboard.press('Escape')
  await page.getByTestId('shape-kind-custom').click()
  await expect(page.getByTestId('shape-name')).toHaveValue('')
  for (const [dx, dy] of [[-30, -140], [70, -140], [70, -60], [-30, -60]]) await page.mouse.click(cx + dx, cy + dy)
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-testid="shape-list"] li')).toHaveCount(3)
  expect(textOf(await tool('list_shapes'))).toMatch(/custom: custom shape with 4 corners/)
  await page.screenshot({ path: path.join(ROOT, 'test-results', 'shapes-three.png') })

  await page.getByTestId('shapes-clear').click()
  await page.getByTestId('shapes-clear-yes').click()
  await expect(page.locator('[data-testid="shape-list"] li')).toHaveCount(0)
})
