import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')
/** Set to a folder to save pictures of each step, for looking at by eye. */
const SHOTS = process.env.TABLETOP_FLOOR_SHOTS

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

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-floors-'))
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

const wall = (points: string[], o: Record<string, unknown> = {}) => ({ type: 'line', points, style: 'timber', ...o })
const COMMON = [wall(['C2', 'S2', 'S12', 'C12', 'C2'])]

async function shot(name: string): Promise<void> {
  if (SHOTS) await page.locator('.map').screenshot({ path: path.join(SHOTS, `${name}.png`) })
}

/** The middle of a square on screen. */
async function square(cell: string): Promise<{ x: number; y: number }> {
  const host = page.locator('[data-testid="map-canvas"]')
  const [wx, wy, k] = (await host.getAttribute('data-world'))!.split(',').map(Number)
  const box = (await host.boundingBox())!
  return { x: box.x + wx + (28 + (cell.charCodeAt(0) - 65 + 0.5) * 64) * k, y: box.y + wy + (28 + (Number(cell.slice(1)) - 0.5) * 64) * k }
}

test('a fight over two floors: buttons, following the turns, seeing down through the gap, stairs', async () => {
  // Many steps wait for the map to play them; slow without a graphics card.
  test.setTimeout(150_000)
  const ok = async (name: string, args: Record<string, unknown>): Promise<string> => {
    const r = await tool(name, args)
    expect(r.isError, textOf(r)).toBeFalsy()
    return textOf(r)
  }
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await ok('create_scene', {
    id: 'inn', name: 'The Gilded Eel', cols: 20, rows: 13, background: 'grass',
    map: [
      { type: 'rect', from: 'C2', to: 'R11', kind: 'floor', fill: 'planks' },
      { type: 'rect', from: 'I6', to: 'J7', terrain: 'mud', kind: 'difficult' },
      ...COMMON,
      { type: 'door', cell: 'J11', side: 's' },
      { type: 'object', what: 'round-table', cell: 'H5' }, { type: 'object', what: 'hearth', cell: 'G2' },
      { type: 'object', what: 'stairs-up', cell: 'R8', to: { floor: 1 }, label: 'Up to the gallery' }
    ]
  })
  await ok('update_map', {
    floor: 1, floor_name: 'Gallery',
    map: [
      { type: 'rect', from: 'C2', to: 'R11', kind: 'floor', fill: 'planks' },
      { type: 'rect', from: 'G4', to: 'M8', kind: 'void' },
      ...COMMON,
      wall(['G4', 'N4', 'N9', 'G9', 'G4'], { style: 'railing' }),
      { type: 'object', what: 'bed', cell: 'C2' }, { type: 'object', what: 'chest', cell: 'P6' },
      { type: 'object', what: 'stairs-down', cell: 'R8', to: { floor: 0 }, label: 'Down to the common room' }
    ]
  })
  await ok('add_token', { id: 'hero', name: 'Hero', owner: 'player', cell: 'Q8', floor: 1, sheet: 'hero' })
  await ok('add_token', { id: 'b1', name: 'Bandit 1', cell: 'K6', hp: { current: 11, max: 11 } })
  await ok('add_token', { id: 'b2', name: 'Bandit 2', cell: 'P4' })
  const host = page.locator('[data-testid="map-canvas"]')
  const button = (l: number) => page.locator(`[data-testid="floor-${l}"]`)
  await expect(button(1)).toHaveText(/Gallery\s*1/)
  await expect(button(0)).toHaveText(/Ground floor\s*2/)

  // The buttons and Page Up / Page Down turn the map.
  await button(1).click()
  await expect(host).toHaveAttribute('data-floor', '1')
  await page.waitForTimeout(700)
  await shot('1-gallery')
  // The buttons stand beside the map, not over it.
  const buttons = (await page.locator('[data-testid="map-floors"]').boundingBox())!
  expect((await square('A6')).x).toBeGreaterThan(buttons.x + buttons.width)
  // Pointing through the gap names what lies below, and Bandit 1 down there can be clicked.
  const mud = await square('I7')
  await page.mouse.move(mud.x, mud.y)
  await expect(page.locator('[data-testid="map-name"]')).toContainText(/Mud.*Ground floor, 10 ft below/s)
  await shot('2-label')
  await page.keyboard.press('PageDown')
  await expect(host).toHaveAttribute('data-floor', '0')
  await page.waitForTimeout(300)
  await shot('3-ground')
  await page.keyboard.press('PageUp')
  await expect(host).toHaveAttribute('data-floor', '1')

  // The map goes to the floor of whoever's turn it is, unless he turns that off.
  await ok('initiative_start', { entries: [{ token: 'Hero', init: 20 }, { token: 'Bandit 2', init: 10 }] })
  await ok('initiative_next', {})
  await expect(host).toHaveAttribute('data-floor', '0')
  await ok('initiative_next', {})
  await expect(host).toHaveAttribute('data-floor', '1')
  await page.locator('[data-testid="floor-follow"]').uncheck()
  await ok('initiative_next', {})
  await page.waitForTimeout(400)
  await expect(host).toHaveAttribute('data-floor', '1')
  await page.locator('[data-testid="floor-follow"]').check()

  // Bandit 2 comes up; the hero takes the stairs down.
  await ok('change_floor', { tokens: ['Bandit 2'], floor: 1 })
  await expect(page.locator('[data-token-id="b2"]')).toHaveAttribute('data-floor', '1')
  await expect(host).toHaveAttribute('data-floor', '1')
  await page.waitForTimeout(400)
  await shot('4-came-up')
  await page.locator('[data-testid="stairs-R8@1"]').dispatchEvent('click')
  await page.locator('[data-testid="stairs-go"]').click()
  await expect(page.locator('[data-token-id="hero"]')).toHaveAttribute('data-floor', '0')
  await expect(host).toHaveAttribute('data-floor', '0')

  // With fog on, each floor shows what the party sees of it.
  await ok('set_fog', { enabled: true, light: 'bright' })
  await page.waitForTimeout(700)
  await shot('5-fog-ground')
  await button(1).click()
  await page.waitForTimeout(400)
  await shot('6-fog-gallery')
  const look = await tool('look', { what: 'battlemap', floor: 1 })
  expect(look.content.find((c) => c.type === 'image')?.data?.length ?? 0).toBeGreaterThan(1000)
  await expect(host).toHaveAttribute('data-floor', '1')
  expect(errors.filter((e) => !/favicon|DevTools|ERR_/.test(e))).toEqual([])
})

test('the label for the ground never shows over other tabs, panels or a scene card', async () => {
  test.setTimeout(120_000)
  const r = await tool('create_scene', { id: 'meadow', name: 'Meadow', cols: 20, rows: 13, background: 'grass', map: [{ type: 'rect', from: 'A1', to: 'T13', kind: 'floor', fill: 'grass' }] })
  expect(r.isError, textOf(r)).toBeFalsy()
  const label = page.getByTestId('map-name')
  await expect(page.getByTestId('map-canvas')).toHaveAttribute('data-world', /,/)
  await page.waitForTimeout(400)
  const [one, two] = [await square('H6'), await square('J8')]
  const rest = async (at: { x: number; y: number }): Promise<void> => {
    await page.mouse.move(at.x - 6, at.y, { steps: 2 })
    await page.mouse.move(at.x, at.y, { steps: 2 })
  }
  const views = (await page.locator('nav [data-testid^="view-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!))).filter((v) => v !== 'view-map')
  expect(views).toContain('view-sheets')
  for (const view of views) {
    await rest(one)
    await expect(label).toContainText('Grass')
    await page.getByTestId(view).click()
    await rest(two)
    await page.waitForTimeout(400)
    await expect(label, view).toHaveCount(0)
    await page.getByTestId('view-map').click()
  }
  // Over a panel beside the map.
  await rest(one)
  await expect(label).toContainText('Grass')
  const panel = (await page.locator('.side-panels > .panel').first().boundingBox())!
  await rest({ x: panel.x + panel.width / 2, y: panel.y + 14 })
  await page.waitForTimeout(400)
  await expect(label).toHaveCount(0)
  // The GM puts a scene card up while the pointer rests on the map.
  await rest(one)
  await expect(label).toContainText('Grass')
  await tool('write_scene_card', { name: 'Rainy Lane', art: { layout: 'street', time: 'night', weather: 'rain' } })
  await tool('show_view', { view: 'card', id: 'rainy-lane' })
  await expect(page.locator('.table-view .scene-card')).toBeVisible()
  await rest(two)
  await page.waitForTimeout(400)
  await expect(label).toHaveCount(0)
})
