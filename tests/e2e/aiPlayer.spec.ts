import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, readFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

// The AI player: "Who plays", the Player console in its own fenced folder, and one Step exchange.

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')

let tmp: string
let campaign: string
let app: ElectronApplication
let page: Page

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-'))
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
      FAKE_CLAUDE_REPLY: 'Mira shrugs. "After you."'
    }
  })
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="terminal"]')).toContainText('FAKE-CLAUDE ready', { timeout: 15000 })
})

test.afterEach(async () => {
  await app?.close()
  await rm(tmp, { recursive: true, force: true })
})

test('Who plays, the Player console and one Step exchange', async () => {
  // Nothing is the AI player's to begin with: no Step button, and the Player tab offers "Who plays".
  await expect(page.locator('[data-testid="ai-step"]')).toHaveCount(0)
  await page.locator('[data-testid="console-tab-player"]').click()
  await expect(page.locator('[data-testid="player-empty"]')).toContainText('No character is set to the AI player')
  await expect(page.locator('[data-testid="player-start"]')).toHaveCount(0)

  // Hand the companion to the AI player, with a note on who she is.
  await page.locator('[data-testid="who-plays-open"]').click()
  const dialog = page.locator('[data-testid="who-plays-dialog"]')
  await expect(dialog.locator('[data-testid="who-select-hero"]')).toHaveValue('player')
  await expect(dialog.locator('[data-testid="who-select-mira"]')).toHaveValue('gm')
  await dialog.locator('[data-testid="who-select-mira"]').selectOption('ai')
  const note = dialog.locator('[data-testid="who-note-mira"]')
  await note.fill('Dry, wary, counts the exits.')
  await note.blur()
  await expect
    .poll(async () => JSON.parse(await readFile(path.join(campaign, 'ai-player.json'), 'utf8').catch(() => '{}')))
    .toMatchObject({ who: { mira: 'ai' }, notes: { mira: 'Dry, wary, counts the exits.' } })
  await page.locator('[data-testid="who-plays-close"]').click()

  // Start the Player: it runs in its own folder in the app's data, with the player address and its own instructions.
  await page.locator('[data-testid="player-start"]').click()
  const playerTerm = page.locator('[data-testid="player-terminal"]')
  await expect(playerTerm).toContainText('FAKE-CLAUDE ready url=true token=true apikey=false', { timeout: 15000 })
  const playerDir = path.join(tmp, 'userData', 'player-console', 'E2E Campaign')
  const brief = await readFile(path.join(playerDir, 'AGENTS.md'), 'utf8')
  expect(brief).toContain('### Mira\n\nDry, wary, counts the exits.')
  expect(brief).toContain('Hero (played by The player)')
  const settings = JSON.parse(await readFile(path.join(playerDir, 'player-settings.json'), 'utf8'))
  expect(settings.permissions.deny).toContain('Bash')
  expect(settings.permissions.deny.some((d: string) => d.startsWith('Read(') && d.includes('Campaigns'))).toBe(true)
  // The GM console reports its finished replies too.
  const gmSettings = JSON.parse(await readFile(path.join(tmp, 'userData', 'run', 'claude-settings.json'), 'utf8'))
  expect(JSON.stringify(gmSettings.hooks.Stop)).toContain('/hooks/stop')

  // One Step: the Player is handed the table, answers, the GM gets the answer and replies.
  await page.locator('[data-testid="ai-step"]').click()
  await expect(playerTerm).toContainText('From the table. You play Mira.')
  await expect(page.locator('[data-testid="ai-note"]')).toContainText('The GM has answered', { timeout: 15000 })
  await page.locator('[data-testid="console-tab-gm"]').click()
  const gmTerm = page.locator('[data-testid="terminal"]')
  await expect(gmTerm).toContainText('((AI player, speaking for Mira))')
  await expect(gmTerm).toContainText('After you.')
  await expect(page.locator('[data-testid="ai-step"]')).toBeVisible()

  // The next Step carries the GM's reply to the Player.
  await page.locator('[data-testid="ai-step"]').click()
  await page.locator('[data-testid="console-tab-player"]').click()
  await expect(playerTerm).toContainText('The GM says:')
  await expect(playerTerm).toContainText('(gm)')

  // Auto: the exchanges carry on without Step until it is switched off again.
  await expect(page.locator('[data-testid="ai-note"]')).toContainText('The GM has answered', { timeout: 15000 })
  const auto = page.locator('[data-testid="ai-auto"]')
  await expect(auto).toHaveText('Auto: off')
  await auto.click()
  await expect(auto).toHaveText('Auto: on')
  await expect(page.locator('[data-testid="ai-step"]')).toHaveCount(0)
  await expect(page.locator('[data-testid="ai-note"]')).toContainText(/AI player is answering|GM is answering/, { timeout: 15000 })
  await auto.click()
  await expect(auto).toHaveText('Auto: off')
  await expect(page.locator('[data-testid="ai-step"]')).toBeVisible({ timeout: 15000 })

  // The player reads and edits what the AI player has written down.
  await page.locator('[data-testid="who-plays-open"]').click()
  await dialog.locator('[data-testid="who-book-mira"] summary').click()
  await dialog.locator('[data-testid="who-book-text-mira"]').fill('Trusts Hero. Wary of ferrymen.')
  await dialog.locator('[data-testid="who-book-text-mira"]').blur()
  await expect.poll(async () => readFile(path.join(campaign, 'ai-player-notes', 'mira.md'), 'utf8').catch(() => '')).toContain('Wary of ferrymen.')
  await page.locator('[data-testid="who-plays-close"]').click()

  // Changing who plays while the Player runs is flagged; stopping it puts things back.
  await page.locator('[data-testid="who-plays-open"]').click()
  await dialog.locator('[data-testid="who-note-mira"]').fill('Loud and reckless now.')
  await dialog.locator('[data-testid="who-note-mira"]').blur()
  await expect(dialog.locator('[data-testid="who-stale"]')).toBeVisible()
  await page.locator('[data-testid="who-plays-close"]').click()
  await page.locator('[data-testid="player-stop"]').click()
  await expect(page.locator('[data-testid="player-start"]')).toBeVisible()
  await expect(page.locator('[data-testid="ai-step"]')).toHaveCount(0)
})
