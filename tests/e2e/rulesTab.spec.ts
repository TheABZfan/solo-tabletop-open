import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')

let tmp: string
let campaigns: string
let campaign: string
let app: ElectronApplication
let page: Page

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-rules-'))
  campaigns = path.join(tmp, 'Solo Tabletop', 'Campaigns')
  campaign = path.join(campaigns, 'E2E Campaign')
  // An old-style campaign: the template files with no CLAUDE.md made by the app.
  await cp(TEMPLATE, campaign, { recursive: true })
  await writeFile(path.join(campaign, 'CLAUDE.md'), '# You are the Game Master\n\nOld instructions from Phase 2.\n')
  app = await electron.launch({
    args: [ROOT, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      TABLETOP_TEST_USER_DATA: path.join(tmp, 'userData'),
      TABLETOP_TEST_CAMPAIGN_DIR: campaign,
      TABLETOP_CAMPAIGNS_DIR: campaigns,
      TABLETOP_TEST_MCP_INFO_FILE: path.join(tmp, 'mcp-info.json'),
      TABLETOP_TEST_CLAUDE_BIN: process.execPath,
      TABLETOP_TEST_CLAUDE_ARGS: JSON.stringify([path.join(ROOT, 'tests/e2e/fake-claude.js')]),
      TABLETOP_RULES_DIR: path.join(ROOT, 'tests/unit/fixtures/rules'),
      TABLETOP_AUDIO_DIR: path.join(tmp, 'Audio')
    }
  })
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="gm-status"]')).toBeVisible()
})

test.afterEach(async () => {
  await app?.close()
  await rm(tmp, { recursive: true, force: true })
})

test('the Rules tab searches, filters, sorts and opens entries', async () => {
  await page.click('[data-testid="view-rules"]')
  const view = page.locator('[data-testid="rules-view"]')
  await expect(view.locator('[data-testid="rules-row"]').first()).toBeVisible()
  // Spells by default; the PHB Glimmer Bolt repeats the SRD one, so it's listed once.
  await expect(view.locator('[data-testid="rules-row"]', { hasText: 'Glimmer Bolt' })).toHaveCount(1)
  await view.locator('[data-testid="rules-level"]').selectOption('2')
  await expect(view.locator('[data-testid="rules-row"]')).toHaveCount(1)
  await expect(view.locator('[data-testid="rules-row"]').first()).toContainText('Mist Ward')
  await view.locator('[data-testid="rules-level"]').selectOption('')
  await view.locator('[data-testid="rules-col-name"]').click()
  const names = await view.locator('[data-testid="rules-row"] td.name').allTextContents()
  expect(names).toEqual([...names].sort().reverse())
  await view.locator('[data-testid="rules-group"]').selectOption('all')
  await view.locator('[data-testid="rules-search"]').fill('glimmer')
  await expect(view.locator('[data-testid="rules-row"]').first()).toContainText('Glimmer Bolt')
  await view.locator('[data-testid="rules-row"]').first().click()
  await expect(view.locator('[data-testid="rules-entry"]')).toContainText('System Reference Document')
})
