import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, readFile, rm, mkdir, writeFile, readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { TableState } from '../../src/shared/ipc'

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')

let tmp: string
let campaigns: string
let campaign: string
let app: ElectronApplication
let page: Page

const tableState = (p: Page): Promise<TableState> =>
  p.evaluate(() => (globalThis as unknown as { tabletop: { getState(): Promise<TableState> } }).tabletop.getState())

/** The next folder/file dialogs answer with these paths (and message boxes with these buttons). */
async function answerDialogs(paths: string[], buttons: number[] = []): Promise<void> {
  await app.evaluate(
    ({ dialog }, { paths, buttons }) => {
      const p = [...paths]
      const b = [...buttons]
      dialog.showOpenDialog = (async () => {
        const next = p.shift()
        return next ? { canceled: false, filePaths: [next] } : { canceled: true, filePaths: [] }
      }) as typeof dialog.showOpenDialog
      dialog.showMessageBox = (async () => ({ response: b.shift() ?? 0, checkboxChecked: false })) as typeof dialog.showMessageBox
    },
    { paths, buttons }
  )
}

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-campaigns-'))
  campaigns = path.join(tmp, 'Solo Tabletop', 'Campaigns')
  campaign = path.join(campaigns, 'E2E Campaign')
  // An old-style campaign: the template files with no AGENTS.md made by the app.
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

test('makes a new blank campaign from the Campaigns dialog and opens it', async () => {
  await page.click('[data-testid="campaigns-button"]')
  const dialog = page.locator('[data-testid="campaigns-dialog"]')
  await expect(dialog.locator('[data-testid="campaign-row"]')).toHaveCount(1)
  await dialog.locator('[data-testid="campaigns-tab-new"]').click()
  await dialog.locator('[data-testid="new-name"]').fill('The Ember Road')
  await dialog.locator('[data-testid="template-blank"]').click()
  await dialog.locator('[data-testid="new-hero"]').fill('Corin')
  await expect(dialog).toContainText('The Ember Road')
  await dialog.locator('[data-testid="new-create"]').click()
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('.topbar .campaign')).toHaveText('The Ember Road')
  const s = await tableState(page)
  expect(s.campaignDir).toBe(path.join(campaigns, 'The Ember Road'))
  expect(s.scene?.tokens.map((t) => t.name)).toEqual(['Corin'])
  expect(s.brief).toBe('current')
  await expect(page.locator('[data-testid="brief-warning"]')).toHaveCount(0)
  const md = await readFile(path.join(campaigns, 'The Ember Road', 'AGENTS.md'), 'utf8')
  expect(md).toContain('session zero')
  // The session zero form opens with it (sessionZero.spec.ts); out of the way here.
  await page.locator('[data-testid="session-zero"]').getByLabel('Close').click()
  // Both campaigns are listed now, and the old one opens again.
  await page.click('[data-testid="campaigns-button"]')
  await expect(dialog.locator('[data-testid="campaign-row"]')).toHaveCount(2)
  await dialog.locator('[data-testid="campaign-row"]', { hasText: 'Test Campaign' }).locator('[data-testid="campaign-open"]').click()
  await expect(page.locator('.topbar .campaign')).toHaveText('Test Campaign')
})

test('backs up into a chosen folder and restores a copy', async () => {
  const drive = path.join(tmp, 'Google Drive', 'Tabletop backups')
  await answerDialogs([drive])
  await page.click('[data-testid="more-button"]')
  await page.click('[data-testid="backup-button"]')
  const done = page.locator('[data-testid="backup-success"]')
  await expect(done).toContainText('Backup successful')
  await expect(done).toContainText('Backed up')
  // Greyed out for a few seconds, so a double click makes only one backup.
  await page.click('[data-testid="more-button"]')
  await expect(page.locator('[data-testid="backup-button"]')).toBeDisabled()
  await expect(page.locator('[data-testid="backup-button"]')).toBeEnabled({ timeout: 8000 })
  await page.keyboard.press('Escape')
  await expect(done).toBeHidden()
  const zips = await readdir(drive)
  expect(zips).toHaveLength(1)
  expect(zips[0]).toMatch(/^Test Campaign-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.zip$/)
  // A second click goes straight to the same folder.
  await page.click('[data-testid="more-button"]')
  await page.click('[data-testid="backup-button"]')
  await expect.poll(async () => (await readdir(drive)).length).toBe(2)
  await page.click('[data-testid="campaigns-button"]')
  const dialog = page.locator('[data-testid="campaigns-dialog"]')
  await dialog.locator('[data-testid="campaigns-tab-this"]').click()
  await expect(dialog.locator('[data-testid="backup-dir"]')).toHaveText(drive)
  await expect(dialog.locator('[data-testid="backup-list"] li')).toHaveCount(2)
  await dialog.locator('[data-testid="backup-restore"]').first().click()
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('[data-testid="toast"]')).toContainText('Restored into')
  const s = await tableState(page)
  expect(path.basename(s.campaignDir)).toMatch(/^Test Campaign \(restored \d{4}-\d{2}-\d{2} \d{2}-\d{2}\)$/)
  expect(existsSync(path.join(s.campaignDir, 'gm-secrets', 'bandit-turn.md'))).toBe(true)
  expect(existsSync(path.join(campaign, 'campaign.json'))).toBe(true)
})

test('updates an old campaign\'s GM instructions and keeps a copy', async () => {
  await expect(page.locator('[data-testid="brief-warning"]')).toBeVisible()
  await page.click('[data-testid="brief-warning"]')
  const dialog = page.locator('[data-testid="campaigns-dialog"]')
  await expect(dialog.locator('[data-testid="brief-status"]')).toContainText('made before')
  await dialog.locator('[data-testid="brief-update"]').click()
  await expect(dialog.locator('[data-testid="campaigns-message"]')).toContainText('old file is saved as gm-secrets/old-instructions/')
  await expect(dialog.locator('[data-testid="brief-status"]')).toContainText('match this version')
  await expect(page.locator('[data-testid="brief-warning"]')).toHaveCount(0)
  const md = await readFile(path.join(campaign, 'AGENTS.md'), 'utf8')
  expect(md).toContain('solo-tabletop:gm-brief begin')
  expect(md).toContain('browse_rules')
  const saved = await readdir(path.join(campaign, 'gm-secrets', 'old-instructions'))
  expect(await readFile(path.join(campaign, 'gm-secrets', 'old-instructions', saved[0]), 'utf8')).toContain('Old instructions from Phase 2.')
  await dialog.locator('[data-testid="campaigns-restart-console"]').click()
})

test('imports a plain folder as a new campaign', async () => {
  const old = path.join(tmp, 'Old Notes', 'Thornwick')
  await mkdir(old, { recursive: true })
  await writeFile(path.join(old, 'CLAUDE.md'), '# My old GM\n\nCorin reached Thornwick.\n')
  await writeFile(path.join(old, 'people.md'), 'Old people')
  await answerDialogs([old], [0])
  await page.click('[data-testid="campaigns-button"]')
  await page.click('[data-testid="campaigns-tab-import"]')
  await page.click('[data-testid="import-folder"]')
  await expect(page.locator('.topbar .campaign')).toHaveText('Thornwick')
  const dir = path.join(campaigns, 'Thornwick')
  expect(await readFile(path.join(dir, 'imported', 'people.md'), 'utf8')).toBe('Old people')
  expect(await readFile(path.join(dir, 'AGENTS.md'), 'utf8')).toContain('Corin reached Thornwick.')
})

test('deletes another campaign only after three questions, and never the open one', async () => {
  const spare = path.join(campaigns, 'Spare Campaign')
  await cp(TEMPLATE, spare, { recursive: true })
  const cj = JSON.parse(await readFile(path.join(spare, 'campaign.json'), 'utf8')) as { name: string }
  await writeFile(path.join(spare, 'campaign.json'), JSON.stringify({ ...cj, name: 'Spare Campaign' }))
  // Stand-in Recycle Bin, so the test never touches the real one.
  const bin = path.join(tmp, 'Recycle Bin')
  await mkdir(bin)
  await app.evaluate(({ shell }, bin) => {
    const fs = process.mainModule!.require('node:fs/promises') as typeof import('node:fs/promises')
    const p = process.mainModule!.require('node:path') as typeof import('node:path')
    shell.trashItem = async (dir: string) => fs.rename(dir, p.join(bin, p.basename(dir)))
  }, bin)

  await page.click('[data-testid="campaigns-button"]')
  const dialog = page.locator('[data-testid="campaigns-dialog"]')
  await expect(dialog.locator('[data-testid="campaign-row"]')).toHaveCount(2)
  // The open campaign has no Delete button.
  await expect(dialog.locator('[data-testid="campaign-row"].current [data-testid="campaign-delete"]')).toHaveCount(0)
  const row = dialog.locator('[data-testid="campaign-row"]', { hasText: 'Spare Campaign' })
  const confirm = page.locator('[data-testid="delete-campaign-confirm"]')

  // "No" at any step keeps it.
  await row.locator('[data-testid="campaign-delete"]').click()
  await expect(confirm).toHaveAttribute('data-step', '1')
  await expect(confirm.locator('[data-testid="delete-campaign-no"]')).toBeFocused()
  await confirm.locator('[data-testid="delete-campaign-yes"]').click()
  await expect(confirm).toHaveAttribute('data-step', '2')
  await confirm.locator('[data-testid="delete-campaign-no"]').click()
  await expect(confirm).toHaveCount(0)
  expect(existsSync(spare)).toBe(true)

  // The Yes button moves between steps.
  await row.locator('[data-testid="campaign-delete"]').click()
  const spots: number[] = []
  for (const step of ['1', '2', '3']) {
    await expect(confirm).toHaveAttribute('data-step', step)
    const box = await confirm.locator('[data-testid="delete-campaign-yes"]').boundingBox()
    spots.push(Math.round(box!.x) * 10000 + Math.round(box!.y))
    if (step !== '3') await confirm.locator('[data-testid="delete-campaign-yes"]').click()
  }
  expect(new Set(spots).size).toBe(3)
  // Enter on the last step answers No (it has the focus).
  await page.keyboard.press('Enter')
  await expect(confirm).toHaveCount(0)
  expect(existsSync(spare)).toBe(true)

  // Three yeses delete it.
  await row.locator('[data-testid="campaign-delete"]').click()
  for (let i = 0; i < 3; i++) await confirm.locator('[data-testid="delete-campaign-yes"]').click()
  await expect(page.locator('[data-testid="campaigns-message"]')).toContainText('Deleted "Spare Campaign"')
  await expect(dialog.locator('[data-testid="campaign-row"]')).toHaveCount(1)
  expect(existsSync(spare)).toBe(false)
  expect(existsSync(path.join(bin, 'Spare Campaign', 'campaign.json'))).toBe(true)
  expect(existsSync(campaign)).toBe(true)

  // The app itself refuses the open campaign, even if asked directly.
  const r = await page.evaluate(
    (dir) => (globalThis as unknown as { tabletop: { campaigns: { delete(d: string): Promise<{ ok: boolean; error?: string }> } } }).tabletop.campaigns.delete(dir),
    campaign
  )
  expect(r.ok).toBe(false)
  expect(existsSync(campaign)).toBe(true)
})
