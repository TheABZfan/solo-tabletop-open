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
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-look-'))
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


// Pictures for the GM's look tool, drawn by the real window.
const imageOf = (r: { content: { type: string; data?: string; mimeType?: string }[] }) => r.content.find((c) => c.type === 'image') as { data: string; mimeType: string } | undefined
const OUT = process.env.LOOK_OUT_DIR

async function keep(name: string, r: { content: { type: string; data?: string; mimeType?: string }[] }): Promise<void> {
  const img = imageOf(r)
  if (OUT && img) {
    const { writeFile } = await import('node:fs/promises')
    await mkdir(OUT, { recursive: true })
    await writeFile(path.join(OUT, `${name}.${img.mimeType === 'image/jpeg' ? 'jpg' : 'png'}`), Buffer.from(img.data, 'base64'))
  }
}

test('the GM looks at the battlemap, another scene, a card, a map, a token and the screen', async () => {
  const world = page.locator('.map-pane canvas').first()
  await expect(world).toBeVisible()
  const camera = async () => page.locator('[data-world]').first().getAttribute('data-world')
  await page.waitForTimeout(800)
  const before = await camera()

  const gm = await tool('look', { what: 'battlemap' })
  expect(textOf(gm)).toContain('The live map with the fog off')
  expect(imageOf(gm)?.mimeType).toBe('image/jpeg')
  expect(imageOf(gm)!.data.length).toBeGreaterThan(20000)
  await keep('battlemap-gm', gm)

  const fog = await tool('look', { what: 'battlemap', view: 'player' })
  expect(textOf(fog)).toContain("with the player's fog")
  await keep('battlemap-player', fog)

  const zoom = await tool('look', { what: 'battlemap', area: 'B4:J11' })
  expect(imageOf(zoom)).toBeTruthy()
  await keep('battlemap-zoom', zoom)
  // The player's view did not move.
  await page.waitForTimeout(300)
  expect(await camera()).toBe(before)

  const other = await tool('look', { what: 'battlemap', id: 'under-cellar' })
  expect(textOf(other)).toContain('Drawn on its own (not on the table)')
  expect(imageOf(other)).toBeTruthy()
  await keep('battlemap-other', other)

  // A picture of the player's own, sent smaller than it is.
  await mkdir(path.join(campaign, 'images'), { recursive: true })
  await cp(path.join(ROOT, 'build/icon.png'), path.join(campaign, 'images', 'Die.png'))
  const mine = await tool('look', { what: 'image', id: 'die' })
  expect(textOf(mine)).toContain('images/Die.png')
  expect(imageOf(mine)?.mimeType).toMatch(/^image\/(png|jpeg)$/)
  await keep('image', mine)

  const card = await tool('look', { what: 'card', id: 'hollins-outfitters' })
  expect(imageOf(card)?.mimeType).toBe('image/png')
  await keep('card', card)

  const map = await tool('look', { what: 'map', id: 'millbrook', view: 'gm' })
  expect(imageOf(map)).toBeTruthy()
  await keep('map', map)

  const tok = await tool('look', { what: 'token', id: 'Mira' })
  expect(imageOf(tok)).toBeTruthy()
  await keep('token', tok)

  const screen = await tool('look', { what: 'screen' })
  expect(textOf(screen)).toContain('The player is on the Table tab, which shows the battlemap')
  await keep('screen', screen)

  // With a scene card on the table, the battlemap can still be looked at (it is hidden behind the card).
  await tool('show_view', { view: 'card', id: 'hollins-outfitters' })
  await expect(page.locator('[data-testid="scene-card-name"]')).toHaveText("Hollin's Outfitters")
  const behind = await tool('look', { what: 'battlemap' })
  expect(textOf(behind)).toContain('The live map')
  expect(imageOf(behind)).toBeTruthy()
  await keep('battlemap-behind-card', behind)

  // A new scene comes back with a picture.
  const made = await tool('create_scene', { id: 'yard', name: 'Yard', cols: 10, rows: 8, background: 'grass', map: [{ type: 'rect', from: 'B2', to: 'I7', kind: 'floor', fill: 'flagstone' }] })
  expect(textOf(made)).toContain('Here is the map as it is now (fog off')
  await keep('create-scene', made)

  // A generated map has fog: the player's view and the GM's view differ.
  await tool('generate_map', { id: 'vault', name: 'Vault', style: 'dungeon', size: 'small', seed: 'look' })
  await tool('add_token', { name: 'Hero', owner: 'player', cell: 'B2' }).catch(() => null)
  await page.waitForTimeout(800)
  const fogged = await tool('look', { what: 'battlemap', view: 'player' })
  const clear = await tool('look', { what: 'battlemap' })
  expect(imageOf(fogged)!.data).not.toBe(imageOf(clear)!.data)
  await keep('vault-player', fogged)
  await keep('vault-gm', clear)

  // Minimised: pictures are still drawn; the screen says the player is not looking.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize())
  await page.waitForTimeout(500)
  const minCard = await tool('look', { what: 'card', id: 'lantern-row' })
  const minMap = await tool('look', { what: 'battlemap' })
  const minScreen = await tool('look', { what: 'screen' })
  console.log('minimised:', !!imageOf(minCard), !!imageOf(minMap), textOf(minScreen))
  expect(imageOf(minCard)).toBeTruthy()
  expect(imageOf(minMap)).toBeTruthy()
  // (A test display without a window manager can't really minimise: then the window just stays up.)
  if (await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMinimized())) expect(textOf(minScreen)).toContain('minimised')
  // Its own signature moves too: stills made off screen by the same drawing code as the table's.
  const move = JSON.parse(/```json\n([\s\S]+?)```/.exec(await readFile(path.join(process.cwd(), 'systems/shared/guide/boss-visuals.md'), 'utf8'))![1])
  const film = await tool('make_move', { id: 'm1', move })
  expect(imageOf(film)).toBeTruthy()
  await keep('move', film)
  await keep('min-card', minCard)
  await keep('min-battlemap', minMap)
})

test('the sprite follows the weapon in hand: a row of pictures on the sheet, a click, a correction', async () => {
  await tool('make_creature_sprite', { sheet: 'hero', template: 'person', preset: 'leather', options: { weapon: 'longbow' } })
  const worn = (): Promise<unknown> =>
    page.evaluate(async () => {
      const t = (globalThis as unknown as { tabletop: { sheets: { get(): Promise<{ sheets: { id: string; tokenArt?: { options?: Record<string, unknown> } }[] }> } } }).tabletop
      return (await t.sheets.get()).sheets.find((s) => s.id === 'hero')?.tokenArt?.options?.weapon
    })
  await page.getByTestId('view-sheets').click()
  await page.getByTestId('sheet-tab-actions').click()
  const row = page.getByTestId('loadouts')
  await expect(row.locator('.loadout img')).toHaveCount(4)
  await expect(page.getByTestId('loadout-longbow')).toHaveClass(/held/)
  await page.getByTestId('loadout-scimitar').locator('.loadout-pick').click()
  await expect(page.getByTestId('loadout-scimitar')).toHaveClass(/held/)
  expect(await worn()).toBe('scimitar')
  await expect.poll(events).toContainEqual(expect.stringMatching(/Hero takes Scimitar in hand/))

  await page.getByTestId('loadout-add').click()
  await page.getByTestId('loadout-name').fill('Two blades')
  await page.getByTestId('loadout-offhand').selectOption('shortsword')
  if (OUT) await page.screenshot({ path: path.join(OUT, 'loadout-dialog.png') })
  await page.getByTestId('loadout-save').click()
  await expect(page.getByTestId('loadout-dialog')).toHaveCount(0)
  await row.getByText('Two blades').click()
  await expect(row.locator('.loadout.held')).toContainText('Two blades')
  if (OUT) await page.screenshot({ path: path.join(OUT, 'loadouts-sheet.png') })
  await page.getByTestId('loadout-longbow').locator('.loadout-pick').click()
  await expect.poll(worn).toBe('longbow')
})
