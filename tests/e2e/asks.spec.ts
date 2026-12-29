import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const ROOT = path.resolve(__dirname, '../..')

let tmp: string
let app: ElectronApplication
let page: Page
let client: Client

const tool = async (name: string, args: Record<string, unknown>): Promise<string> => {
  const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text?: string }[] }
  const t = r.content.map((c) => c.text ?? '').join('\n')
  expect(r.isError, t).toBeFalsy()
  return t
}
const id = (testId: string) => page.locator(`[data-testid="${testId}"]`)

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-'))
  const campaign = path.join(tmp, 'Solo Tabletop', 'Campaigns', 'E2E Campaign')
  await cp(path.join(ROOT, 'systems/dnd5e-2024/template'), campaign, { recursive: true })
  const info = path.join(tmp, 'mcp-info.json')
  app = await electron.launch({
    args: [ROOT, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      TABLETOP_TEST_USER_DATA: path.join(tmp, 'userData'),
      TABLETOP_TEST_CAMPAIGN_DIR: campaign,
      TABLETOP_TEST_MCP_INFO_FILE: info,
      TABLETOP_TEST_CLAUDE_BIN: process.execPath,
      TABLETOP_TEST_CLAUDE_ARGS: JSON.stringify([path.join(ROOT, 'tests/e2e/fake-claude.js')]),
      TABLETOP_RULES_DIR: path.join(ROOT, 'tests/unit/fixtures/rules')
    }
  })
  page = await app.firstWindow()
  await expect(id('map-canvas')).toHaveAttribute('data-world', /,/)
  await expect.poll(() => readFile(info, 'utf8').catch(() => '')).toContain('token')
  const { url, token } = JSON.parse(await readFile(info, 'utf8'))
  client = new Client({ name: 'e2e', version: '0' })
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }))
})

test.afterEach(async () => {
  await client?.close()
  await app?.close()
  await rm(tmp, { recursive: true, force: true })
})

test('a roll card and a pointed-at square answer the GM; a kept letter is in the Journal', async () => {
  const console_ = id('terminal')
  await tool('ask_roll', { check: 'Perception', why: 'Is somebody watching?' })
  await expect(id('roll-why')).toHaveText('Is somebody watching?')
  await id('roll-it').click()
  // The Hero has Inspiration, so he sees the result before it goes to the GM (a natural 20 goes at once).
  await expect(id('roll-keep').or(console_.getByText(/Perception: \d+/))).toBeVisible()
  if (await id('roll-keep').isVisible()) await id('roll-keep').click({ timeout: 10_000 })
  await expect(id('roll-card')).toHaveCount(0)
  await expect(console_).toContainText(/Perception: \d+/, { timeout: 15_000 })

  const [wx, wy, s] = (await id('map-canvas').getAttribute('data-world'))!.split(',').map(Number)
  const box = (await id('map-canvas').boundingBox())!
  const at = (n: number): number => (28 + (n - 0.5) * 64) * s
  await page.mouse.click(box.x + wx + at(12), box.y + wy + at(6), { button: 'right' })
  await id('square-look').click()
  await expect(console_).toContainText(/I look closely at/, { timeout: 15_000 })

  await tool('write_handout', { name: 'A letter under the door', kind: 'letter', text: 'Come to the mill.\n\nTell nobody.' })
  await expect(id('handout')).toContainText('Come to the mill.')
  await id('paper-keep').click()
  await expect(id('handout')).toHaveCount(0)
  await page.getByRole('tab', { name: /Journal/ }).click()
  await id('paper-item').click()
  await expect(id('paper')).toContainText('Tell nobody.')

  // One with a drawing comes back to the GM as a picture first; then the player can lay it beside the other.
  const r = (await client.callTool({
    name: 'write_handout',
    arguments: { name: 'A map', kind: 'note', writer: 'Pip', text: 'It is ~~hear~~ here', drawings: [{ high: 30, strokes: [{ line: [[10, 5], [80, 25]] }] }] }
  })) as { content: { type: string; data?: string }[] }
  expect(r.content.find((c) => c.type === 'image')?.data?.length ?? 0).toBeGreaterThan(20_000)
  await expect(id('handout')).toHaveCount(0)
  await tool('handout', { action: 'show', id: 'a-map' })
  await expect(id('handout').locator('[data-testid="paper-drawing"]')).toBeVisible()
  await id('paper-compare').selectOption({ label: 'A letter under the door' })
  await expect(id('paper')).toHaveCount(3)
  await id('paper-keep').click()
  await id('paper-compare').selectOption({ label: 'A map' })
  await expect(id('paper').nth(1)).toContainText('here')
})

test('sell at a shop, look back at a place, and find people under where they live', async () => {
  await tool('write_npc_card', { name: 'Hollin Varr', location: 'Millbrook', attitude: 'friendly', body: 'A stout dwarf merchant.', revealed: true })
  await tool('write_scene_card', {
    id: 'varr-goods',
    name: "Varr's Goods",
    subtitle: 'Millbrook',
    npcs: ['hollin-varr'],
    art: { layout: 'shop-inside' },
    shop: { wares: [{ name: 'Shortsword', price: '10 gp' }], buys: { rate: 0.5, note: 'Pays about half.' } }
  })
  await tool('show_view', { view: 'card', id: 'varr-goods' })
  await id('shop-sell').click()
  const row = id('sell-list').locator('tr', { hasText: 'Shortsword' })
  await expect(row).toContainText('5 gp')
  await row.getByRole('button', { name: 'Sell' }).click()
  await expect(row).toHaveCount(0)
  await expect(id('sell-list').locator('tr', { hasText: 'Longbow' }).getByRole('button', { name: 'Ask' })).toBeVisible()

  await page.getByRole('tab', { name: /Maps/ }).first().click()
  await id('places-tab').click()
  await id('album-card').filter({ hasText: "Varr's Goods" }).click()
  await expect(id('album-page')).toContainText('With Hollin Varr')

  await page.getByRole('tab', { name: /NPCs/ }).click()
  const home = page.locator('[data-testid="npc-group"][data-group="Millbrook"]')
  await expect(home).toContainText('you are here')
  await expect(home.locator('[data-card-id="hollin-varr"] .face img')).toBeVisible()
})
