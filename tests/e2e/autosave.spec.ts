import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, rm, readdir, readFile } from 'node:fs/promises'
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

const autosaves = (): string => path.join(tmp, 'userData', 'Autosaves', 'E2E Campaign')

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-autosave-'))
  campaign = path.join(tmp, 'Campaigns', 'E2E Campaign')
  await cp(TEMPLATE, campaign, { recursive: true })
})

test.afterEach(async () => {
  await app?.close().catch(() => undefined)
  await rm(tmp, { recursive: true, force: true })
})

test('autosaves when the app closes, and lists and restores autosaves in the Campaigns dialog', async () => {
  await launch()
  // Something changes: a dice roll writes the logs.
  await page.click('[data-testid="roll-d20"]')
  await expect(page.locator('[data-testid="roll-log"] li')).toHaveCount(1, { timeout: 15000 })
  await app.close()
  const after = (await readdir(autosaves())).filter((n) => n.endsWith('.zip'))
  expect(after).toHaveLength(1)
  expect(after[0]).toMatch(/^E2E Campaign-autosave-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.zip$/)

  await launch()
  await page.click('[data-testid="campaigns-button"]')
  const dialog = page.locator('[data-testid="campaigns-dialog"]')
  await dialog.locator('[data-testid="campaigns-tab-this"]').click()
  await expect(dialog.locator('[data-testid="autosave-list"] li')).toHaveCount(1)
  await expect(dialog.locator('[data-testid="autosave-enabled"]')).toBeChecked()
  await dialog.locator('[data-testid="autosave-now"]').click()
  await expect(dialog.locator('[data-testid="autosave-list"] li')).toHaveCount(2)
  // Settings are remembered.
  await dialog.locator('[data-testid="autosave-minutes"]').selectOption('30')
  await dialog.locator('[data-testid="autosave-enabled"]').click()
  await expect(dialog.locator('[data-testid="autosave-enabled"]')).not.toBeChecked()
  const settings = JSON.parse(await readFile(path.join(tmp, 'userData', 'settings.json'), 'utf8'))
  expect(settings.autosave).toEqual({ enabled: false, minutes: 30, keep: 20 })
  // Restore the newest as a copy: it opens.
  await dialog.locator('[data-testid="autosave-restore"]').first().click()
  await expect(page.locator('.campaign')).toHaveAttribute('title', /E2E Campaign \(restored /)
  // Autosave is off now, so closing adds nothing.
  await app.close()
  expect((await readdir(autosaves())).filter((n) => n.endsWith('.zip'))).toHaveLength(2)
})

test('unsaved journal edits are kept and come back', async () => {
  await launch()
  await page.click('[data-testid="view-journal"]')
  await page.locator('[data-testid="journal-tab"]', { hasText: 'Quests' }).click()
  await page.click('[data-testid="journal-edit"]')
  const editor = page.locator('[data-testid="journal-editor"]')
  await editor.press('Control+End')
  await editor.type('\n- [ ] Draft line that was never saved')
  await page.waitForTimeout(900)
  // Leave the tab, then the whole app.
  await page.click('[data-testid="view-log"]')
  await app.close()
  await launch()
  await page.click('[data-testid="view-journal"]')
  await page.locator('[data-testid="journal-tab"]', { hasText: 'Quests' }).click()
  await expect(page.locator('[data-testid="journal-restored"]')).toBeVisible()
  await expect(page.locator('[data-testid="journal-editor"]')).toHaveValue(/Draft line that was never saved/)
  // The file itself was not changed.
  const quests = (await readdir(path.join(campaign, 'journal'))).find((n) => n.startsWith('quests'))!
  expect(await readFile(path.join(campaign, 'journal', quests), 'utf8')).not.toContain('Draft line')
  await page.click('[data-testid="journal-save"]')
  await expect(page.locator('[data-testid="journal-editor"]')).toHaveCount(0)
  expect(await readFile(path.join(campaign, 'journal', quests), 'utf8')).toContain('Draft line that was never saved')
  // Discard: a second draft goes away.
  await page.click('[data-testid="journal-edit"]')
  await page.locator('[data-testid="journal-editor"]').type('zzz ')
  await page.waitForTimeout(900)
  await page.click('[data-testid="view-log"]')
  await page.click('[data-testid="view-journal"]')
  await page.click('[data-testid="journal-discard"]')
  await page.click('[data-testid="view-log"]')
  await page.click('[data-testid="view-journal"]')
  await expect(page.locator('[data-testid="journal-restored"]')).toHaveCount(0)
  await expect(page.locator('[data-testid="journal-edit"]')).toBeVisible()
})
