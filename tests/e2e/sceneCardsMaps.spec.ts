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
let audioDir: string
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

async function tool(name: string, args: Record<string, unknown> = {}) {
  if (!client) {
    const { url, token } = await mcpInfo()
    client = new Client({ name: 'e2e', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }))
  }
  const r = await client.callTool({ name, arguments: args })
  return r as { isError?: boolean; content: { type: string; text?: string; data?: string }[] }
}
const textOf = (r: { content: { text?: string }[] }): string => r.content.map((c) => c.text ?? '').join('\n')

type AudioHook = { played(): string[]; check(r: unknown, s: number): Promise<{ peak: number; rms: number }>; master(): number }
const played = (p: Page): Promise<string[]> => p.evaluate(() => (globalThis as unknown as { tabletopAudio: AudioHook }).tabletopAudio.played())

async function events(): Promise<string[]> {
  try {
    return (await readFile(path.join(campaign, 'logs', 'events.jsonl'), 'utf8'))
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l).text)
  } catch {
    return []
  }
}

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-scenes-'))
  campaign = path.join(tmp, 'Solo Tabletop', 'Campaigns', 'E2E Campaign')
  audioDir = path.join(tmp, 'Audio')
  await cp(TEMPLATE, campaign, { recursive: true })
  await mkdir(path.join(audioDir, 'Music', 'Combat'), { recursive: true })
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
      TABLETOP_AUDIO_DIR: audioDir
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

test('the GM shows a shop card; the player buys arrows onto his sheet', async () => {
  const r = await tool('show_view', { view: 'card', id: 'hollins-outfitters' })
  expect(textOf(r)).toContain("Hollin's Outfitters")
  await expect(page.locator('[data-testid="scene-card-name"]')).toHaveText("Hollin's Outfitters")
  await expect(page.locator('[data-testid="table-label"]')).toContainText("Scene · Hollin's Outfitters")
  await expect(page.locator('[data-testid="card-npc-hollin"]')).toBeVisible()
  await expect(page.locator('[data-testid="ware-hidden-map"]')).toHaveCount(0)
  await page.locator('[data-testid="buy-rope"]').click()
  // The window opens clear of the side panels, and moves by its title bar.
  const dlg = page.locator('[data-testid="buy-dialog"]')
  await expect(dlg).toHaveAttribute('data-x', /\d+/)
  const box = (await dlg.boundingBox())!
  const panels = (await page.locator('.side-panels').boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(panels.x)
  const head = (await page.locator('[data-testid="buy-dialog-head"]').boundingBox())!
  await page.mouse.move(head.x + 40, head.y + head.height / 2)
  await page.mouse.down()
  await page.mouse.move(head.x + 40 - 120, head.y + head.height / 2 + 60, { steps: 5 })
  await page.mouse.up()
  const moved = (await dlg.boundingBox())!
  expect(Math.round(moved.x)).toBe(Math.round(box.x) - 120)
  expect(Math.round(moved.y)).toBe(Math.round(box.y) + 60)
  await page.locator('[data-testid="buy-count"]').fill('2')
  await expect(page.locator('[data-testid="buy-dialog"]')).toContainText('21 gp → 19 gp')
  await page.locator('[data-testid="buy-confirm"]').click()
  await expect(page.locator('[data-testid="toast"]')).toContainText('Bought 2 × Rope (50 feet) for 2 gp')
  await expect(page.locator('[data-testid="ware-rope"]')).toContainText('2 left')
  await page.locator('[data-testid="buy-arrows"]').click()
  await page.locator('[data-testid="buy-confirm"]').click()
  await expect(page.locator('[data-testid="toast"]')).toContainText('Bought Arrows for 1 gp. You have 18 gp left.')
  const sheet = JSON.parse(await readFile(path.join(campaign, 'sheets', 'hero.json'), 'utf8'))
  expect(sheet.values.gp).toBe(18)
  expect(sheet.resources.find((x: { id: string }) => x.id === 'arrows').current).toBe(40)
  expect((await events()).some((e) => e.includes('buys 2 × Rope (50 feet) for 2 gp'))).toBe(true)
  await expect.poll(() => played(page)).toEqual(expect.arrayContaining(['ambience: hearth', 'sound: coin']))
  // A fight brings the battlemap back.
  await tool('move_token', { token: 'Bandit', to: 'H8' })
  await expect(page.locator('[data-testid="scene-card"]')).toHaveCount(0)
  await expect(page.locator('[data-testid="table-label"]')).toContainText('Battlemap')
})

test('travel on the region map: the party marker walks and the log fills in', async () => {
  await tool('show_view', { view: 'region', id: 'millbrook' })
  await expect(page.locator('[data-testid="region-map"]')).toBeVisible()
  await expect(page.locator('[data-testid="party-marker"]')).toHaveAttribute('data-x', '31')
  await expect(page.locator('[data-testid="region-svg"]')).not.toContainText('Broken Watchtower')
  const r = await tool('travel', { to: 'old-ford', weather: 'light rain' })
  expect(textOf(r)).toContain('Millbrook → Old Ford')
  await expect(page.locator('[data-testid="party-marker"]')).toHaveAttribute('data-x', '22')
  await expect(page.locator('[data-testid="travel-log"]')).toContainText('Millbrook → Old Ford')
  await expect(page.locator('[data-testid="travel-log"]')).toContainText('light rain')
  await expect(page.locator('[data-testid="table-label"]')).toContainText('Day 2')
  // Plan a route and tell the GM.
  await page.locator('[data-testid="map-route"]').click()
  const box = (await page.locator('[data-testid="region-svg"]').boundingBox())!
  await page.mouse.click(box.x + box.width * 0.2, box.y + box.height * 0.5)
  await page.mouse.click(box.x + box.width * 0.35, box.y + box.height * 0.6)
  await expect(page.locator('[data-testid="route-miles"]')).toContainText('miles')
  await page.locator('[data-testid="route-send"]').click()
  await expect.poll(async () => (await events()).some((e) => e.includes('plans a route'))).toBe(true)
})

test('the picture of a place moves while it can be seen, until the player turns that off', async () => {
  await tool('write_scene_card', { name: 'Rainy Lane', art: { layout: 'street', time: 'night', weather: 'rain' } })
  await tool('show_view', { view: 'card', id: 'rainy-lane' })
  const living = page.locator('[data-testid="living-picture"]')
  await expect(living).toHaveAttribute('data-playing', 'true')
  // Something is drawn on it.
  await expect.poll(() => living.evaluate((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v: number) => v > 0))).toBe(true)
  await living.evaluate((c) => (c.style.display = 'none'))
  await expect(living).toHaveAttribute('data-playing', 'false')
  await page.locator('[data-testid="settings-button"]').click()
  await page.locator('[data-testid="settings-table"]').click()
  await page.locator('[data-testid="set-moving"]').uncheck()
  await expect(living).toHaveCount(0)
  await expect(page.locator('[data-testid="scene-card"] svg').first()).toBeVisible()
})

test('reveal_map adds a map to the Maps tab; a pinned note reaches the GM', async () => {
  await tool('write_map', { name: 'Old Town', town: 'walled river town, castle, temple, market' })
  await tool('reveal_map', { map: 'old-town' })
  await expect(page.locator('[data-testid="view-maps"] .badge')).toHaveText('1')
  await page.locator('[data-testid="view-maps"]').click()
  await expect(page.locator('[data-testid="maps-item-old-town"]')).toBeVisible()
  await page.locator('[data-testid="maps-item-old-town"]').click()
  await expect(page.locator('[data-testid="region-map"]')).toHaveAttribute('data-map', 'old-town')
  await expect(page.locator('[data-testid="region-svg"]')).toContainText('Market Square')
  await page.locator('[data-testid="map-pin"]').click()
  const box = (await page.locator('[data-testid="region-svg"]').boundingBox())!
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5)
  await page.locator('[data-testid="pin-text"]').fill('Meet the fence here')
  await page.locator('[data-testid="pin-save"]').click()
  await expect.poll(async () => (await events()).some((e) => e.includes('pinned a note on Old Town') && e.includes('Meet the fence here'))).toBe(true)
  await expect(page.locator('[data-testid="pin-0"]')).toHaveCount(1)
})
