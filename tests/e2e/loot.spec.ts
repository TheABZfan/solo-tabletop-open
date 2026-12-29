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
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-loot-'))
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


async function sheet(id: string): Promise<{ inventory: { id: string; name: string; qty: number; secret?: unknown }[]; values: Record<string, unknown>; resources: { id: string; current: number }[] }> {
  return JSON.parse(await readFile(path.join(campaign, 'sheets', `${id}.json`), 'utf8'))
}
const has = (s: { inventory: { name: string }[] }, name: string): boolean => s.inventory.some((i) => i.name === name)

test('card loot: drag onto the sheet, how many, give to a companion, split coins, undo', async () => {
  await tool('show_view', { view: 'card', id: 'lantern-row' })
  await expect(page.getByTestId('scene-card')).toBeVisible()
  const r = await tool('place_loot', {
    name: "Bandit's purse",
    card: 'lantern-row',
    items: [
      { name: 'Longsword', qty: 1, weight: 3 },
      { name: 'Arrows', qty: 12, ammo: 'Arrows' },
      { name: 'Potion of Healing', qty: 2 }
    ],
    coins: { gp: 35, sp: 5 }
  })
  expect(r.isError).toBeFalsy()
  const box = page.getByTestId('card-loot')
  await expect(box).toContainText("Bandit's purse")
  await expect(page.getByTestId('loot-item-longsword')).toBeVisible()

  // Drag the sword onto the player's quick sheet.
  await page.getByTestId('loot-item-longsword').dragTo(page.getByTestId('quick-sheet'))
  await expect.poll(async () => has(await sheet('hero'), 'Longsword')).toBe(true)
  await expect(page.getByTestId('loot-item-longsword')).toHaveCount(0)

  // Take some of the arrows: they go onto his Arrows count.
  await page.getByTestId('loot-take-arrows').click()
  await expect(page.getByTestId('qty-dialog')).toBeVisible()
  await page.getByTestId('qty-input').fill('10')
  await page.getByTestId('qty-ok').click()
  await expect.poll(async () => (await sheet('hero')).resources.find((x) => x.id === 'arrows')?.current).toBe(30)
  await expect(page.getByTestId('loot-item-arrows-qty')).toHaveText('×2')

  // One potion to Mira, dropped on her bar under the player's quick sheet.
  await page.getByTestId('loot-item-potion-of-healing').dragTo(page.locator('[data-testid="companion-bar"][data-sheet-id="mira"]'))
  await page.getByTestId('qty-input').fill('1')
  await page.getByTestId('qty-ok').click()
  await expect.poll(async () => has(await sheet('mira'), 'Potion of Healing')).toBe(true)
  await expect.poll(events).toContainEqual(expect.stringMatching(/gives Mira Potion of Healing/))

  // Split the coins between the player and Mira: 17 gp 2 sp each, the odd ones to the stash.
  await page.getByTestId('loot-coins-split').click()
  await page.getByTestId('loot-split-go').click()
  await expect.poll(async () => (await sheet('hero')).values.gp).toBe(38)
  await expect.poll(async () => (await sheet('mira')).values.gp).toBe(17)
  await expect(page.getByTestId('loot-coins')).toHaveCount(0)

  // Undo takes the split back.
  await page.getByTestId('quick-undo').click()
  await expect.poll(async () => (await sheet('hero')).values.gp).toBe(21)
  await expect(page.getByTestId('loot-coins')).toBeVisible()
})

test('a sack on the battlemap, the party stash, Give and Ask for it, carrying weight', async () => {
  await tool('place_loot', { name: 'Old sack', cell: 'J11', items: [{ name: 'Rope', qty: 1, weight: 5 }, { name: 'Torch', qty: 3, weight: 1 }], coins: { sp: 12 } })
  await expect(page.locator('[data-testid="sack-list"] li[data-pile-id="old-sack"]')).toHaveAttribute('data-cell', 'J11')
  await page.getByTestId('sack-old-sack').dispatchEvent('click')
  const win = page.getByTestId('loot-window')
  await expect(win).toContainText('Old sack')
  // Rope to the stash, the coins too.
  await page.getByTestId('loot-item-rope').dragTo(page.getByTestId('drop-stash'))
  await page.getByTestId('loot-coins-stash').click()
  await expect(page.getByTestId('loot-item-rope')).toHaveCount(0)
  await page.getByTestId('loot-take-all').click()
  await expect.poll(async () => (await sheet('hero')).inventory.find((i) => i.name === 'Torch')?.qty).toBeGreaterThanOrEqual(3)
  await expect(win).toHaveCount(0)

  // The stash page.
  await page.getByTestId('view-sheets').click()
  await page.getByTestId('sheet-list-stash').click()
  const stash = page.getByTestId('stash-page')
  await expect(stash).toContainText('Rope')
  await expect(stash.getByTestId('loot-coins')).toContainText('12 sp')
  await page.getByTestId('stash-add-name').fill('Tent')
  await page.getByTestId('stash-add').click()
  await expect(page.getByTestId('loot-item-tent')).toBeVisible()
  // Rope back onto the player's sheet from the stash.
  await page.getByTestId('loot-take-rope').click()
  await expect.poll(async () => has(await sheet('hero'), 'Rope')).toBe(true)

  // Give the rope to Mira from the player's own sheet.
  await page.locator('[data-testid="sheet-list-item"][data-sheet-id="hero"]').click()
  await page.getByTestId('sheet-tab-inventory').click()
  const rope = (await sheet('hero')).inventory.find((i) => i.name === 'Rope')!
  await page.getByTestId(`item-${rope.id}-give`).click()
  await page.getByTestId('give-to-mira').click()
  await expect.poll(async () => has(await sheet('mira'), 'Rope')).toBe(true)
  await expect.poll(async () => has(await sheet('hero'), 'Rope')).toBe(false)

  // Mira's longbow: the player can only ask.
  await page.locator('[data-testid="sheet-list-item"][data-sheet-id="mira"]').click()
  await page.getByTestId('item-longbow-item-ask').click()
  await expect.poll(events).toContainEqual(expect.stringMatching(/asks Mira for the Longbow/))

  // Carrying weight: off by default, on from the Campaigns dialog.
  await page.locator('[data-testid="sheet-list-item"][data-sheet-id="hero"]').click()
  await page.getByTestId('sheet-tab-inventory').click()
  await expect(page.getByTestId('carry-bar')).toHaveCount(0)
  await page.getByTestId('campaigns-button').click()
  await page.getByTestId('campaigns-tab-this').click()
  await page.locator('[data-testid="option-encumbrance"] input').check()
  await expect.poll(async () => JSON.parse(await readFile(path.join(campaign, 'campaign.json'), 'utf8')).options?.encumbrance).toBe(true)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('carry-bar')).toBeVisible()
  await expect(page.getByTestId('carry-bar')).toHaveAttribute('data-capacity', /\d+/)
})

test('an unidentified ring: taken, studied, then identified', async () => {
  await tool('show_view', { view: 'card', id: 'lantern-row' })
  await tool('place_loot', {
    name: 'Strongbox',
    card: 'lantern-row',
    items: [{ name: 'Tarnished silver ring', qty: 1, secret: { name: 'Ring of Protection', notes: '+1 AC and saves', attunement: true } }]
  })
  const row = page.getByTestId('loot-item-tarnished-silver-ring')
  await expect(row).toContainText('Unidentified')
  await page.getByTestId('loot-take-tarnished-silver-ring').click()
  await expect.poll(async () => has(await sheet('hero'), 'Tarnished silver ring')).toBe(true)
  // The window never sees the secret.
  const state = await page.evaluate(async () => JSON.stringify(await (globalThis as unknown as { tabletop: { sheets: { get(): Promise<unknown> } } }).tabletop.sheets.get()))
  expect(state).not.toContain('Ring of Protection')

  await page.getByTestId('view-sheets').click()
  await page.locator('[data-testid="sheet-list-item"][data-sheet-id="hero"]').click()
  await page.getByTestId('sheet-tab-inventory').click()
  const id = (await sheet('hero')).inventory.find((i) => i.name === 'Tarnished silver ring')!.id
  await expect(page.getByTestId(`item-${id}-unidentified`)).toBeVisible()
  await page.getByTestId(`item-${id}-study`).click()
  await expect.poll(events).toContainEqual(expect.stringMatching(/studying the Tarnished silver ring.*Ring of Protection/))

  const r = await tool('identify_item', { where: 'hero', item: id })
  expect(r.isError).toBeFalsy()
  await expect.poll(async () => has(await sheet('hero'), 'Ring of Protection')).toBe(true)
  await expect(page.getByTestId(`item-${id}-unidentified`)).toHaveCount(0)
})
