import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, rm, readFile } from 'node:fs/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import os from 'node:os'
import path from 'node:path'

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')

let tmp: string
let campaign: string
let app: ElectronApplication
let page: Page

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
}

/** The pop-out window showing this tab (it appears a moment after it is asked for). */
async function popout(view: string): Promise<Page> {
  for (let i = 0; i < 100; i++) {
    for (const w of app.windows()) {
      if (w.url().includes(`popout=${view}`)) {
        await expect(w.locator(`[data-testid="popout"][data-view="${view}"]`)).toBeVisible()
        return w
      }
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error(`no pop-out window for ${view}`)
}

/** Press a pop-out's Dock button (its window closes straight away, so don't wait on the click). */
async function dock(w: Page): Promise<void> {
  await w.locator('[data-testid="popout-dock"]').evaluate((b) => void setTimeout(() => (b as { click(): void }).click(), 50))
}

/** How wide a pop-out window is (asked of the main process). */
async function popoutWidth(view: string): Promise<number | undefined> {
  return app.evaluate(({ BrowserWindow }, v) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes(`popout=${v}`))?.getBounds().width, view)
}

async function popoutCount(): Promise<number> {
  return app.windows().filter((w) => w.url().includes('popout=')).length
}

/** The GM, over MCP. */
async function gmTool(name: string, args: Record<string, unknown>): Promise<void> {
  const file = path.join(tmp, 'mcp-info.json')
  let info: { url: string; token: string } | null = null
  for (let i = 0; i < 100 && !info; i++) {
    try {
      info = JSON.parse(await readFile(file, 'utf8'))
    } catch {
      await new Promise((r) => setTimeout(r, 100))
    }
  }
  const client = new Client({ name: 'e2e', version: '0' })
  await client.connect(new StreamableHTTPClientTransport(new URL(info!.url), { requestInit: { headers: { Authorization: `Bearer ${info!.token}` } } }))
  await client.callTool({ name, arguments: args })
  await client.close()
}

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-popouts-'))
  campaign = path.join(tmp, 'Campaigns', 'E2E Campaign')
  await cp(TEMPLATE, campaign, { recursive: true })
})

test.afterEach(async () => {
  await app?.close().catch(() => undefined)
  await rm(tmp, { recursive: true, force: true })
})

test('a tab pops out into its own window, stays live, and docks again', async () => {
  await launch()
  // On the Sheets tab, pop it out: the main window goes back to the Table, the sheets show in their own window.
  await page.click('[data-testid="view-sheets"]')
  await expect(page.locator('[data-testid="sheets-view"]')).toBeVisible()
  await page.click('[data-testid="popout-sheets"]')
  const sheets = await popout('sheets')
  await expect(sheets.locator('[data-testid="sheets-view"]')).toBeVisible()
  await expect(sheets.locator('[data-testid="sheet-list-item"]').first()).toBeVisible()
  await expect(page.locator('[data-testid="view-sheets"]')).toHaveAttribute('data-popped', 'true')
  await expect(page.locator('[data-testid="view-map"]')).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('[data-testid="sheets-view"]')).toHaveCount(0)
  await expect(page.locator('[data-testid="dock-all"]')).toBeVisible()
  // Clicking the popped tab doesn't take the main window off the Table.
  await page.click('[data-testid="view-sheets"]')
  await expect(page.locator('[data-testid="view-map"]')).toHaveAttribute('aria-selected', 'true')

  // The Log in a window of its own follows the game as it happens.
  await page.click('[data-testid="popout-log"]')
  const log = await popout('log')
  await gmTool('say', { text: 'The lantern gutters in a sudden draught.' })
  await expect(log.locator('[data-testid="log-line"]', { hasText: 'The lantern gutters' })).toBeVisible()

  // Dock puts it back: the window closes and the tab is an ordinary tab again.
  await dock(log)
  await expect.poll(popoutCount).toBe(1)
  await expect(page.locator('[data-testid="view-log"]')).not.toHaveAttribute('data-popped', 'true')
  await page.click('[data-testid="view-log"]')
  await expect(page.locator('[data-testid="log-line"]', { hasText: 'The lantern gutters' })).toBeVisible()

  // Dock all windows brings every one home.
  await page.click('[data-testid="view-map"]')
  await page.click('[data-testid="popout-npcs"]')
  await popout('npcs')
  await expect.poll(popoutCount).toBe(2)
  await page.click('[data-testid="dock-all"]')
  await expect.poll(popoutCount).toBe(0)
  await expect(page.locator('[data-testid="dock-all"]')).toHaveCount(0)
  await expect(page.locator('[data-testid="view-sheets"]')).not.toHaveAttribute('data-popped', 'true')
})

test('links in a popped-out page open the right tab wherever it is', async () => {
  await launch()
  await page.click('[data-testid="popout-journal"]')
  const journal = await popout('journal')
  await journal.locator('[data-testid="journal-tab"]', { hasText: 'The Drowned Lantern' }).click()
  // NPCs is still in the main window: the card opens there.
  await journal.locator('a.wikilink', { hasText: 'Tobin' }).click()
  await expect(page.locator('[data-testid="view-npcs"]')).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('[data-testid="npc-detail"][data-card-id="tobin"]')).toBeVisible()
  // With NPCs popped out too, the card opens in its window.
  await page.click('[data-testid="popout-npcs"]')
  const npcs = await popout('npcs')
  await journal.locator('a.wikilink', { hasText: 'Mira' }).click()
  await expect(npcs.locator('[data-testid="npc-detail"][data-card-id="mira"]')).toBeVisible()
})

test('popped-out tabs open again where they were next time', async () => {
  await launch()
  await page.click('[data-testid="popout-rules"]')
  const rules = await popout('rules')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('popout=rules'))?.setSize(700, 500))
  await expect.poll(() => popoutWidth('rules')).toBe(700)
  // Give the window a moment to be remembered, then close the app (the pop-out closes with it).
  await new Promise((r) => setTimeout(r, 800))
  await app.close()
  await launch()
  const again = await popout('rules')
  await expect.poll(() => popoutWidth('rules')).toBe(700)
  await expect(page.locator('[data-testid="view-rules"]')).toHaveAttribute('data-popped', 'true')
  // Docked, it stays docked the next time.
  await dock(again)
  await expect.poll(popoutCount).toBe(0)
  await new Promise((r) => setTimeout(r, 800))
  await app.close()
  await launch()
  await new Promise((r) => setTimeout(r, 1500))
  expect(await popoutCount()).toBe(0)
})
