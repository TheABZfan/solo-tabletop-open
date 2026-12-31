import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')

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
  return (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text?: string }[] }
}

type Hook = { spoken(): string[] }
const spoken = (p: Page): Promise<string[]> => p.evaluate(() => (globalThis as unknown as { tabletopNarrator: Hook }).tabletopNarrator.spoken())
const engineLog = (p: Page): Promise<string[]> =>
  p.evaluate(() => (globalThis as unknown as { tabletop: { narrator: { testLog(): Promise<string[]> } } }).tabletop.narrator.testLog())

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-narrator-'))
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
      TABLETOP_RULES_DIR: path.join(ROOT, 'tests/unit/fixtures/rules'),
      TABLETOP_AUDIO_DIR: path.join(tmp, 'Audio'),
      TABLETOP_TEST_NARRATOR: 'stub'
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

test('narration and dialogue play in order in the narrator voice, without symbols, names or OOC', async () => {
  test.setTimeout(120000)
  // Off by default: no mute button in the top bar.
  await expect(page.locator('[data-testid="narrator-mute"]')).toHaveCount(0)
  // Switch it on for this campaign in the Sound panel.
  await page.click('[data-testid="sound-button"]')
  await page.click('[data-testid="narrator-on"]')
  await expect(page.locator('[data-testid="narrator-on"]')).toBeChecked()
  await expect(page.locator('[data-testid="narrator-mute"]')).toBeVisible()
  const saved = JSON.parse(await readFile(path.join(campaign, 'campaign.json'), 'utf8'))
  expect(saved.options.narratorVoice).toBe(true)
  await page.keyboard.press('Escape')

  const r = await tool('play_sequence', {
    steps: [
      { type: 'say', text: 'The hall is silent. "Who goes there?" A torch flickers.' },
      { type: 'say', speaker: 'Guard', text: '*Halt!* **Name yourself.**' },
      { type: 'say', text: 'Footsteps echo far below. ((Perception check next.))' }
    ]
  })
  expect(r.isError).toBeFalsy()

  // The panel shows every line in order, quotes and all.
  const lines = page.locator('[data-testid="narration-line"]')
  await expect(lines).toHaveCount(3)
  await expect(lines.nth(0)).toContainText('"Who goes there?"')
  await expect(lines.nth(1)).toContainText('Guard')
  await expect(lines.nth(2)).toContainText('Footsteps echo')
  // Every line is spoken: quoted words kept (not the marks), the guard's line without his name or the asterisks, no OOC.
  const all = ['The hall is silent.', 'Who goes there?', 'A torch flickers.', 'Halt!', 'Name yourself.', 'Footsteps echo far below.']
  expect(await engineLog(page)).toEqual(all)
  expect(await spoken(page)).toEqual(all)
  // Every spoken line gets a replay button.
  await expect(page.locator('[data-testid="narration-replay"]')).toHaveCount(3)
  await page.locator('[data-testid="narration-replay"]').first().click()
  await expect.poll(() => spoken(page)).toHaveLength(9)

  // Muted from the top bar: the next narration line is shown but not spoken.
  await page.click('[data-testid="narrator-mute"]')
  await expect(page.locator('[data-testid="narrator-mute"]')).toHaveClass(/on/)
  expect((await tool('say', { text: 'Silence falls.' })).isError).toBeFalsy()
  await expect(lines.last()).toContainText('Silence falls.')
  expect(await spoken(page)).toHaveLength(9)
})

test('click a word in the narration to fix how the narrator says it; it lands in the Sound panel list', async () => {
  test.setTimeout(120000)
  // Works with the narrator off too (the player can get names ready).
  expect((await tool('say', { text: 'Ysolde draws her sword. "Stand fast!"' })).isError).toBeFalsy()
  const line = page.locator('[data-testid="narration-line"]').last()
  await expect(line).toContainText('Ysolde draws her sword.')
  await line.locator('[data-testid="narration-word"]', { hasText: 'Ysolde' }).first().click()
  const pop = page.locator('[data-testid="pron-fix"]')
  await expect(pop).toBeVisible()
  await expect(pop.locator('[data-testid="pron-fix-word"]')).toHaveValue('Ysolde')
  await pop.locator('[data-testid="pron-fix-say"]').fill('Ee-zold-uh')
  // ▶ reads the line it came from with the new spelling (the stand-in engine records it).
  await pop.locator('[data-testid="pron-fix-hear"]').click()
  await expect.poll(() => engineLog(page)).toContain('Ee-zold-uh draws her sword.')
  await pop.locator('[data-testid="pron-fix-save"]').click()
  await expect(pop).toHaveCount(0)
  const saved = JSON.parse(await readFile(path.join(campaign, 'pronunciations.json'), 'utf8'))
  expect(saved).toEqual([{ word: 'Ysolde', say: 'Ee-zold-uh' }])
  // The same list as Sound panel > Pronunciations.
  await page.click('[data-testid="sound-button"]')
  await expect(page.locator('[data-testid="pron-entry"]')).toHaveCount(1)
  await expect(page.locator('[data-testid="pron-entry"]')).toContainText('Ee-zold-uh')
  // Clicking it again prefills the saved spelling; Esc closes.
  await page.keyboard.press('Escape')
  await line.locator('[data-testid="narration-word"]', { hasText: 'Ysolde' }).first().click()
  await expect(pop.locator('[data-testid="pron-fix-say"]')).toHaveValue('Ee-zold-uh')
  await page.keyboard.press('Escape')
  await expect(pop).toHaveCount(0)
})

test('a look-alike word shows which sound the narrator uses and why; a pick changes that line and says so', async () => {
  test.setTimeout(120000)
  expect((await tool('say', { text: 'She will lead them past the lead coffins.' })).isError).toBeFalsy()
  const line = page.locator('[data-testid="narration-line"]').last()
  await expect(line).toContainText('lead coffins')
  const words = line.locator('[data-testid="narration-word"]', { hasText: /^lead$/ })
  await expect(words.first()).toHaveClass(/narr-lookalike/)
  // The second "lead": the app worked out it's the metal.
  await words.nth(1).click()
  const pop = page.locator('[data-testid="pron-fix"]')
  await expect(pop.locator('[data-testid="pron-fix-now"]')).toContainText('“led” (the metal) here: worked out from the sentence')
  await expect(pop.locator('[data-testid="pron-fix-sound"][aria-pressed="true"]')).toContainText('led')
  // The player picks the other one: it says so, marks it, and the line is read again with it.
  await pop.locator('[data-testid="pron-fix-sound"]', { hasText: 'leed' }).click()
  await expect(pop.locator('[data-testid="pron-fix-done"]')).toContainText('This line now says “leed”')
  await expect(pop.locator('[data-testid="pron-fix-now"]')).toContainText('you picked it')
  await expect(pop.locator('[data-testid="pron-fix-sound"][aria-pressed="true"]')).toContainText('leed')
  await expect.poll(() => engineLog(page)).toContain('She will ⟦lˈiːd⟧ them past the ⟦lˈiːd⟧ coffins.')
  await page.keyboard.press('Escape')
})

test('double-click a word in the narration to see what the table knows about it, in a window of its own', async () => {
  test.setTimeout(120000)
  // Named people: the GM's continuity check holds the line once; sent again, it plays.
  const text = 'Tobin slides a mug across to Captain Vessa Rook.'
  let said = await tool('say', { text })
  if (/NOT SHOWN YET/.test(said.content[0]?.text ?? '')) said = await tool('say', { text })
  expect(said.isError, JSON.stringify(said.content)).toBeFalsy()
  const line = page.locator('[data-testid="narration-line"]').last()
  await expect(line).toContainText('Tobin slides a mug')
  await line.locator('[data-testid="narration-word"]', { hasText: 'Tobin' }).first().dblclick()
  const box = page.locator('[data-testid="explain"]')
  await expect(box).toBeVisible()
  // A double-click is not a click: the pronunciation box stays shut.
  await page.waitForTimeout(600)
  await expect(page.locator('[data-testid="pron-fix"]')).toHaveCount(0)
  const first = box.locator('[data-testid="explain-entry"]').first()
  await expect(first).toHaveAttribute('data-kind', 'person')
  await expect(first).toContainText('Tobin')
  await expect(first).toContainText('barkeep of the Drowned Lantern')
  // A hidden card never shows: the bandit captain's card is not revealed.
  await line.locator('[data-testid="narration-word"]', { hasText: 'Vessa' }).first().dblclick()
  await expect(box.locator('[data-testid="explain-none"]')).toBeVisible()
  await expect(box).not.toContainText('Gull Knives')
  // It can be dragged by its title bar, and stays open until closed.
  const before = await box.boundingBox()
  const head = box.locator('[data-testid="explain-head"]')
  const hb = (await head.boundingBox())!
  await page.mouse.move(hb.x + 40, hb.y + hb.height / 2)
  await page.mouse.down()
  await page.mouse.move(hb.x + 140, hb.y + hb.height / 2 + 60, { steps: 5 })
  await page.mouse.up()
  const after = await box.boundingBox()
  expect(Math.round(after!.x - before!.x)).toBe(100)
  await page.locator('.brand').click()
  await expect(box).toBeVisible()
  await box.locator('[data-testid="explain-close"]').click()
  await expect(box).toHaveCount(0)
  // A single click still fixes the pronunciation.
  await line.locator('[data-testid="narration-word"]', { hasText: 'Tobin' }).first().click()
  await expect(page.locator('[data-testid="pron-fix"]')).toBeVisible()
})
