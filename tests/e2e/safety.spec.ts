import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { autosaveNow } from '../../src/main/autosave'

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')

let tmp: string
let app: ElectronApplication
let page: Page
const userData = (): string => path.join(tmp, 'userData')
const campaigns = (): string => path.join(tmp, 'Campaigns')

async function launch(): Promise<void> {
  const env: Record<string, string> = {
    ...(process.env as Record<string, string>),
    TABLETOP_TEST_USER_DATA: userData(),
    TABLETOP_CAMPAIGNS_DIR: campaigns(),
    TABLETOP_WORLDS_DIR: path.join(tmp, 'Worlds'),
    TABLETOP_TEST_CLAUDE_BIN: process.execPath,
    TABLETOP_TEST_CLAUDE_ARGS: JSON.stringify([path.join(ROOT, 'tests/e2e/fake-claude.js')]),
    TABLETOP_RULES_DIR: path.join(ROOT, 'tests/unit/fixtures/rules'),
    TABLETOP_AUDIO_DIR: path.join(tmp, 'Audio')
  }
  app = await electron.launch({ args: [ROOT, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], env })
  page = await app.firstWindow()
}

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-safety-'))
  await mkdir(userData(), { recursive: true })
})
test.afterEach(async () => {
  await app?.close().catch(() => undefined)
  await rm(tmp, { recursive: true, force: true })
})

test('a damaged campaign is never swapped for another: its newest good autosave opens as a copy', async () => {
  const road = path.join(campaigns(), 'The Long Road')
  const other = path.join(campaigns(), 'Another Story')
  await cp(TEMPLATE, road, { recursive: true })
  await cp(TEMPLATE, other, { recursive: true })
  await autosaveNow(path.join(userData(), 'Autosaves'), road, 20)
  await writeFile(path.join(road, 'campaign.json'), '')
  // The settings are damaged as well: the last good copy still knows the campaign.
  await writeFile(path.join(userData(), 'settings.json'), '{"campaignDir"')
  await writeFile(path.join(userData(), 'settings.last-good.json'), JSON.stringify({ campaignDir: road }))
  await launch()

  const trouble = page.getByTestId('campaign-trouble')
  await expect(trouble).toContainText('Nothing has been deleted')
  await expect(page.getByTestId('warning-settings')).toBeVisible()
  await expect(page.getByTestId('gm-status')).toHaveCount(0)
  await page.getByTestId('trouble-open-best').click()
  await expect(page.locator('.campaign')).toHaveAttribute('title', /The Long Road \(restored /)
  await expect(trouble).toHaveCount(0)
  expect(await readFile(path.join(road, 'campaign.json'), 'utf8')).toBe('')

  // The damaged one is still in the list; opening it says what is wrong and leaves the open campaign alone.
  await page.click('[data-testid="campaigns-button"]')
  const row = page.getByTestId('campaign-row').filter({ hasText: 'damaged' })
  await row.getByTestId('campaign-open').click()
  await expect(trouble).toBeVisible()
  await page.getByTestId('trouble-stay').click()
  await expect(trouble).toHaveCount(0)
  await expect(page.locator('.campaign')).toHaveAttribute('title', /The Long Road \(restored /)
})
