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

async function launch(opts: { exe?: string; rules?: string } = {}): Promise<void> {
  app = await electron.launch({
    ...(opts.exe ? { executablePath: opts.exe, args: [] } : { args: [ROOT, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])] }),
    env: {
      ...process.env,
      TABLETOP_TEST_USER_DATA: path.join(tmp, 'userData'),
      TABLETOP_TEST_CAMPAIGN_DIR: campaign,
      TABLETOP_CAMPAIGNS_DIR: path.dirname(campaign),
      TABLETOP_TEST_MCP_INFO_FILE: path.join(tmp, 'mcp-info.json'),
      TABLETOP_TEST_CLAUDE_BIN: process.execPath,
      TABLETOP_TEST_CLAUDE_ARGS: JSON.stringify([path.join(ROOT, 'tests/e2e/fake-claude.js')]),
      TABLETOP_RULES_DIR: opts.rules ?? path.join(ROOT, 'tests/unit/fixtures/rules'),
      TABLETOP_AUDIO_DIR: path.join(tmp, 'Audio')
    }
  })
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="gm-status"]')).toBeVisible()
}

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-panels-'))
  campaign = path.join(tmp, 'Campaigns', 'E2E Campaign')
  await cp(TEMPLATE, campaign, { recursive: true })
})

test.afterEach(async () => {
  await app?.close().catch(() => undefined)
  await rm(tmp, { recursive: true, force: true })
})

/** The GM, over MCP (for narration). */
async function gmSay(text: string): Promise<void> {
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
  await client.callTool({ name: 'say', arguments: { text } })
  await client.close()
}

/** Drag from the middle of an element by (dx, dy), in small steps like a hand would. */
async function dragBy(selector: string, dx: number, dy: number, at: 'centre' | 'corner' = 'centre'): Promise<void> {
  const box = (await page.locator(selector).boundingBox())!
  const x = at === 'corner' ? box.x + box.width / 2 : box.x + 40
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 5 })
  await page.mouse.move(x + dx, y + dy, { steps: 5 })
  await page.mouse.up()
}

test('every table panel folds, drags anywhere, resizes, locks, and remembers', async () => {
  await launch()
  const dice = page.getByTestId('dice-tray')
  await expect(dice).toHaveAttribute('data-floating', 'false')
  // Dice, the oracle and the rolls share one panel until one is dragged out.
  const shared = page.getByTestId('tool-panel')
  const before = (await shared.boundingBox())!

  // Drag it out of the column by its title bar: it floats where it was dropped, and the drag doesn't fold it.
  await dragBy('[data-testid="panel-head-dice"]', -250, -150)
  await expect(dice).toHaveAttribute('data-floating', 'true')
  await expect(dice).not.toHaveClass(/folded/)
  const moved = (await dice.boundingBox())!
  expect(Math.abs(moved.x - (before.x - 250))).toBeLessThan(6)
  expect(Math.abs(moved.y - (before.y - 150))).toBeLessThan(6)
  await expect(page.getByTestId('panels-reset')).toBeVisible()

  // Resize the roll list from its left corner (it sits against the right side): it comes out of the column, wider.
  const rolls = page.getByTestId('roll-log')
  await page.getByTestId('panel-head-rolls').click()
  const r0 = (await shared.boundingBox())!
  await dragBy('[data-testid="panel-resize-left-rolls"]', -160, 60, 'corner')
  const r1 = (await rolls.boundingBox())!
  expect(r1.width).toBeGreaterThan(r0.width + 120)
  expect(Math.abs(r1.x + r1.width - (r0.x + r0.width))).toBeLessThan(3)
  await expect(rolls).toHaveAttribute('data-floating', 'true')

  // Lock the dice: dragging does nothing, and the resize grip goes away; it still folds.
  await page.getByTestId('panel-lock-dice').click()
  await expect(dice).toHaveAttribute('data-locked', 'true')
  await expect(page.getByTestId('panel-resize-dice')).toHaveCount(0)
  await dragBy('[data-testid="panel-head-dice"]', 200, 100)
  const still = (await dice.boundingBox())!
  expect(Math.abs(still.x - moved.x)).toBeLessThan(2)
  await page.getByTestId('fold-dice').click()
  await expect(dice).toHaveClass(/folded/)
  await page.getByTestId('fold-dice').click()

  // The sheet folds too (it couldn't before).
  await page.getByTestId('fold-sheet').click()
  await expect(page.getByTestId('quick-sheet')).toHaveClass(/folded/)
  await expect(page.getByTestId('quick-sheet').locator('.quick-resources')).toBeHidden()

  // Everything is remembered on this PC.
  await page.reload()
  await expect(dice).toHaveAttribute('data-floating', 'true')
  await expect(dice).toHaveAttribute('data-locked', 'true')
  await expect(page.getByTestId('quick-sheet')).toHaveClass(/folded/)
  const again = (await dice.boundingBox())!
  expect(Math.abs(again.x - moved.x)).toBeLessThan(2)
  expect(Math.abs(((await rolls.boundingBox())!).width - r1.width)).toBeLessThan(2)

  // One panel back to its place, then all of them; the lock stays.
  await page.getByTestId('panel-dock-rolls').click()
  await expect(rolls).toHaveAttribute('data-floating', 'false')
  await page.getByTestId('panels-reset').click()
  await expect(dice).toHaveAttribute('data-floating', 'false')
  await expect(dice).toHaveAttribute('data-locked', 'true')
  await expect(page.getByTestId('panels-reset')).toHaveCount(0)
  await expect(shared.getByRole('tab')).toHaveCount(3)
})

test('the narration window drags, resizes and locks, and stays put on every tab', async () => {
  await launch()
  await gmSay('Wind howls through the broken shutters of the old mill.')
  const narr = page.getByTestId('narration-panel')
  await expect(narr).toBeVisible()
  await expect(narr).toHaveAttribute('data-floating', 'false')
  const n0 = (await narr.boundingBox())!

  await dragBy('[data-testid="panel-head-narration"]', -60, -250)
  await expect(narr).toHaveAttribute('data-floating', 'true')
  const n1 = (await narr.boundingBox())!
  expect(Math.abs(n1.y - (n0.y - 250))).toBeLessThan(6)

  await dragBy('[data-testid="panel-resize-narration"]', -100, 120, 'corner')
  const n2 = (await narr.boundingBox())!
  expect(n2.width).toBeLessThan(n1.width - 60)
  expect(n2.height).toBeGreaterThan(n1.height + 80)

  // Same place on another tab.
  await page.getByTestId('view-journal').click()
  const n3 = (await narr.boundingBox())!
  expect(Math.abs(n3.x - n2.x)).toBeLessThan(2)
  expect(Math.abs(n3.y - n2.y)).toBeLessThan(2)
  await page.getByTestId('view-map').click()

  // Locked: it can't be moved; hide still works.
  await page.getByTestId('panel-lock-narration').click()
  await dragBy('[data-testid="panel-head-narration"]', 200, 200)
  const n4 = (await narr.boundingBox())!
  expect(Math.abs(n4.x - n2.x)).toBeLessThan(2)
  await page.getByTestId('narration-hide').click()
  await expect(page.getByTestId('narration-show')).toBeVisible()
  await page.getByTestId('narration-show').click()
  await expect(narr).toHaveAttribute('data-floating', 'true')
})

test('the narration window can be dragged over the GM console and is drawn on top of it', async () => {
  await launch()
  await gmSay('Rain drums on the chapel roof.')
  const narr = page.getByTestId('narration-panel')
  await expect(narr).toBeVisible()
  // Out of the dock, and narrow enough to fit over the console.
  await dragBy('[data-testid="panel-head-narration"]', 0, -200)
  await expect(narr).toHaveAttribute('data-floating', 'true')
  const n0 = (await narr.boundingBox())!
  await dragBy('[data-testid="panel-resize-narration"]', -(n0.width - 240), 0, 'corner')
  const n1 = (await narr.boundingBox())!
  const con = (await page.locator('.console-pane').boundingBox())!
  await dragBy('[data-testid="panel-head-narration"]', Math.round(con.x + 40 - n1.x), 0)
  const n2 = (await narr.boundingBox())!
  expect(n2.x).toBeGreaterThan(con.x + 20)
  expect(n2.x + n2.width).toBeLessThanOrEqual(con.x + con.width + 1)
  // On top: the point in its middle belongs to the narration, not the console under it.
  const onTop = await page.evaluate(
    ([x, y]) => {
      type El = { closest(sel: string): unknown } | null
      const doc = (globalThis as unknown as { document: { elementFromPoint(x: number, y: number): El } }).document
      return !!doc.elementFromPoint(x, y)?.closest('[data-testid="narration-panel"]')
    },
    [n2.x + n2.width / 2, n2.y + n2.height / 2]
  )
  expect(onTop).toBe(true)
  // It stays there after a restart of the window.
  await page.reload()
  // A line sent before the reloaded page listens for the GM goes to the log only, so send until one shows.
  await expect(async () => {
    await gmSay('The rain stops.')
    await expect(page.getByTestId('narration-panel')).toBeVisible({ timeout: 1500 })
  }).toPass({ timeout: 20000 })
  const n3 = (await page.getByTestId('narration-panel').boundingBox())!
  expect(Math.abs(n3.x - n2.x)).toBeLessThan(3)
})

test('the look: T swaps the theme and it is remembered, the map follows the divider, and the console can be put away', async () => {
  await launch()
  const root = page.locator('html')
  await expect(root).toHaveAttribute('data-theme', 'brass')
  const wood = (): Promise<string> => page.getByTestId('campaigns-button').evaluate((el) => (globalThis as unknown as { getComputedStyle(e: unknown): { backgroundImage: string } }).getComputedStyle(el).backgroundImage)
  const brass = await wood()
  // Keys work anywhere but in the console and text boxes.
  await page.getByTestId('view-map').click()
  await page.keyboard.press('t')
  await expect(root).toHaveAttribute('data-theme', 'candle')
  await page.getByTestId('settings-button').click()
  await page.getByTestId('theme-day').click()
  await expect(root).toHaveAttribute('data-theme', 'day')
  expect(await wood()).not.toBe(brass)
  // A theme of this campaign's own leaves everybody's as it was.
  await page.getByTestId('set-theme-for').getByText('Only this one').click()
  await page.getByTestId('theme-crypt').click()
  await page.getByTestId('set-letters').getByText('Plain').click()
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(root).toHaveAttribute('data-theme', 'crypt')
  await expect(root).toHaveAttribute('data-letters', 'plain')

  // The canvas is as wide as its pane after the divider is dragged and after the console is hidden.
  const same = async (): Promise<void> =>
    expect(async () => {
      const [canvas, pane] = [(await page.locator('[data-testid="map-canvas"] canvas').boundingBox())!, (await page.locator('.stage-area').boundingBox())!]
      expect(Math.abs(canvas.width - pane.width)).toBeLessThan(2)
    }).toPass({ timeout: 5000 })
  await same()
  await dragBy('.splitter', 120, 0, 'corner')
  await same()
  await page.getByTestId('view-map').click()
  await page.keyboard.press('c')
  await expect(page.locator('.console-pane')).toBeHidden()
  await expect(page.getByTestId('gm-waits').or(page.getByTestId('console-toggle')).first()).toBeVisible()
  await same()
  await page.getByTestId('console-toggle').click()
  await expect(page.locator('.console-pane')).toBeVisible()
})
