import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, readFile, rm, mkdir } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')
/** Where the gallery of generated maps is saved (for looking at by eye). */
const GALLERY = process.env.TABLETOP_MAPGEN_GALLERY ?? path.join(ROOT, 'test-results', 'mapgen-gallery')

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
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-mapgen-'))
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

test('every map style draws without errors (gallery for checking by eye)', { tag: '@deep' }, async () => {
  test.setTimeout(240_000)
  await mkdir(GALLERY, { recursive: true })
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.setViewportSize({ width: 1600, height: 1000 }).catch(() => undefined)
  const styles = (process.env.TABLETOP_MAPGEN_STYLES ?? 'dungeon,cave,building,crypt,ruins,forest,road,village,camp,swamp,mountain').split(',')
  for (const style of styles) {
    const r = await tool('generate_map', { id: `g-${style}`, name: `Gallery ${style}`, style, size: 'medium', seed: 1, time: 'day' })
    expect(r.isError, textOf(r)).toBeFalsy()
    // Plan picture drawn by the window.
    const plan = r.content.find((c) => c.type === 'image')
    expect(plan?.data?.length ?? 0).toBeGreaterThan(1000)
    await (await import('node:fs/promises')).writeFile(path.join(GALLERY, `${style}-plan.png`), Buffer.from(plan!.data!, 'base64'))
    // Fog off, to see the whole map.
    await tool('set_fog', { enabled: false })
    await expect(page.locator('[data-testid="table-label"]')).toContainText(`Gallery ${style}`)
    await page.waitForTimeout(900)
    await page.locator('[data-testid="map-canvas"]').screenshot({ path: path.join(GALLERY, `${style}.png`) })
  }
  expect(errors.filter((e) => !/favicon|DevTools/.test(e))).toEqual([])
})

test('stairs and secret doors in the running app', async () => {
  const r = await tool('generate_map', { id: 'keep', name: 'Old Keep', style: 'dungeon', size: 'small', levels: 2, seed: 9, secret_doors: 'some' })
  expect(r.isError, textOf(r)).toBeFalsy()
  expect(textOf(r)).toContain('Made 2 linked levels')
  await expect(page.locator('[data-testid="table-label"]')).toContainText('Old Keep, level 1')
  const scene = JSON.parse(await readFile(path.join(campaign, 'scenes', 'keep-1.json'), 'utf8'))
  const down = scene.map.find((s: { type: string; what?: string }) => s.type === 'object' && s.what === 'stairs-down')
  expect(down.to.scene).toBe('keep-2')
  // Put the hero next to the stairs (free square beside them).
  const col = down.cell.match(/^[A-Z]+/)[0]
  const row = Number(down.cell.slice(col.length))
  const beside = `${String.fromCharCode(col.charCodeAt(0) - 1)}${row}`
  const add = await tool('add_token', { id: 'hero', name: 'Hero', owner: 'player', cell: beside, sheet: 'hero' })
  expect(add.isError, textOf(add)).toBeFalsy()
  // Secret doors are not in the window's door list.
  const secret = scene.map.filter((s: { type: string; secret?: boolean }) => s.type === 'door' && s.secret)
  for (const d of secret) await expect(page.locator(`[data-testid="door-${d.cell}-${d.side}"]`)).toHaveCount(0)
  if (secret.length) {
    const d = secret[0]
    await tool('set_door', { cell: d.cell, side: d.side, reveal: true })
    await expect(page.locator(`[data-testid="door-${d.cell}-${d.side}"]`)).toHaveCount(1)
  }
  // The player takes the stairs.
  await page.locator(`[data-testid="stairs-${down.cell}"]`).dispatchEvent("click")
  await expect(page.locator('[data-testid="stairs-ask"]')).toContainText('Down to Old Keep, level 2')
  await page.locator('[data-testid="stairs-go"]').click()
  await expect(page.locator('[data-testid="table-label"]')).toContainText('Old Keep, level 2')
  const lvl2 = JSON.parse(await readFile(path.join(campaign, 'scenes', 'keep-2.json'), 'utf8'))
  expect(lvl2.tokens.map((t: { id: string }) => t.id)).toContain('hero')
})

test('roofs come off by the button and by a right-click, and the flat map is a setting away', async () => {
  const errors: string[] = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  const id = (x: string) => page.locator(`[data-testid="${x}"]`)
  const r = await tool('generate_map', { id: 'hamlet', name: 'Hamlet', style: 'village', seed: 'b', time: 'day' })
  expect(r.isError, textOf(r)).toBeFalsy()
  await tool('set_fog', { enabled: false })
  await expect(id('table-label')).toContainText('Hamlet')
  const look = async () => JSON.parse(await readFile(path.join(campaign, 'scenes', 'hamlet.json'), 'utf8')).look
  await expect(id('roofs-button')).toHaveAttribute('aria-pressed', 'true')
  await id('roofs-button').click()
  await expect(id('roofs-button')).toHaveAttribute('aria-pressed', 'false')
  expect((await look()).roofs).toBe('off')
  // One house gets its roof back, the rest stay open.
  const houses = [...textOf(await tool('map_look')).matchAll(/([A-Z]+\d+) off/g)].map((m) => m[1])
  const [col, row] = [houses[0].charCodeAt(0) - 65, Number(houses[0].slice(1)) - 1]
  const canvas = id('map-canvas')
  const [wx, wy, k] = (await canvas.getAttribute('data-world'))!.split(',').map(Number)
  const box = (await canvas.boundingBox())!
  const at = { x: box.x + wx + (28 + (col + 0.5) * 64) * k, y: box.y + wy + (28 + (row + 0.5) * 64) * k }
  await page.mouse.click(at.x, at.y, { button: 'right' })
  await id('square-roof').click()
  await expect.poll(async () => (await look()).open).toEqual(houses.slice(1))
  // His own choice of the plain flat map: no roofs to turn.
  await page.evaluate(() => localStorage.setItem('prefs', JSON.stringify({ raised: false })))
  await page.reload()
  await expect(canvas).toHaveAttribute('data-world', /,/)
  await expect(id('table-label')).toContainText('Hamlet')
  await expect(id('roofs-button')).toHaveCount(0)
  expect(errors.filter((e) => !/favicon|DevTools/.test(e))).toEqual([])
})
