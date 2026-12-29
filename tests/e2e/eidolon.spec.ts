import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')
/** Set to keep pictures of the pages (for looking at them). */
const SHOTS = process.env.EIDOLON_SHOTS

let tmp: string
let campaign: string
let app: ElectronApplication
let page: Page

const file = async (id: string) => JSON.parse(await readFile(path.join(campaign, 'sheets', `${id}.json`), 'utf8'))
const shot = async (name: string): Promise<void> => {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-eidolon-'))
  campaign = path.join(tmp, 'Solo Tabletop', 'Campaigns', 'E2E Campaign')
  await cp(TEMPLATE, campaign, { recursive: true })
  const sheet = (s: Record<string, unknown>) => writeFile(path.join(campaign, 'sheets', `${s.id}.json`), JSON.stringify({ schemaVersion: 1, ...s }))
  await sheet({
    id: 'hero', name: 'Mage', kind: 'pc', subtitle: 'Level 4 Summoner', values: { level: 4, cha: 18, con: 14 }, hp: { current: 31, max: 31 },
    classes: [{ id: 'summoner', name: 'Summoner', level: 4, subclass: 'bond-of-the-bulwark', subclassName: 'Bond of the Bulwark' }]
  })
  await sheet({
    id: 'stone', name: 'Stone', kind: 'companion', subtitle: 'Level 4 Humanoid Eidolon', values: { level: 4, str: 14, dex: 14, con: 14, ac: 17, prof_insight: 1 }, hp: { current: 34, max: 34 },
    actions: [{ name: 'Longsword', attack: 6, damage: '1d8+4' }],
    features: [{ name: 'Bond Speech' }, { name: 'Natural Armour and Sturdy' }, { name: 'Keen Senses' }],
    inventory: [{ name: 'Manifested longsword' }, { name: 'Manifested shield' }]
  })
  app = await electron.launch({
    args: [ROOT, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      TABLETOP_TEST_USER_DATA: path.join(tmp, 'userData'),
      TABLETOP_TEST_CAMPAIGN_DIR: campaign,
      TABLETOP_TEST_CLAUDE_BIN: process.execPath,
      TABLETOP_TEST_CLAUDE_ARGS: JSON.stringify([path.join(ROOT, 'tests/e2e/fake-claude.js')]),
      TABLETOP_RULES_DIR: path.join(ROOT, 'tests/unit/fixtures/rules')
    }
  })
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="gm-status"]')).toBeVisible()
})

test.afterEach(async () => {
  await app?.close()
  await rm(tmp, { recursive: true, force: true }).catch(() => {})
})

test('an Eidolon: set up from the old sheet, aspects after a Long Rest, and a level together with its Summoner', async () => {
  test.setTimeout(90_000)
  const open = (id: string) => page.locator(`[data-testid="sheet-list-item"][data-sheet-id="${id}"]`).click()
  const sheet = page.getByTestId('sheet-page')
  await page.getByTestId('view-sheets').click()

  // ---- set up: read from the hand-written sheet, the same numbers
  await page.getByTestId('eidolon-setup-open').click()
  const setup = page.getByTestId('eidolon-setup')
  await expect(setup.getByTestId('eid-weapon')).toHaveValue('Longsword')
  await expect(setup.getByTestId('eid-compare')).toContainText('the same')
  await expect(setup.getByTestId('aspect-sturdy')).toHaveAttribute('data-rank', '1')
  await expect(setup.getByTestId('eid-problems')).toHaveCount(0)
  await shot('setup')
  await setup.getByTestId('eid-setup-confirm').click()
  await expect(setup).toHaveCount(0)
  await expect(page.getByTestId('eidolon-setup-open')).toHaveCount(0)

  // ---- he runs the sheet
  await open('stone')
  await expect(sheet.getByTestId('attack-e-weapon')).toContainText('+6')
  await expect(sheet.getByTestId('rest-long')).toHaveCount(0)
  await shot('sheet')
  await sheet.getByTestId('hp-amount').fill('10')
  await sheet.getByTestId('hp-damage').click()
  await expect(sheet.getByTestId('hp-current')).toContainText('24')
  // A number typed by hand, and back.
  await sheet.getByTestId('sheet-value-ac').click()
  await sheet.locator('input:focus').fill('19')
  await page.keyboard.press('Enter')
  await expect(sheet.getByTestId('sheet-value-ac')).toHaveText('19')
  await sheet.getByTestId('typed-reset-values.ac').click()
  await expect(sheet.getByTestId('sheet-value-ac')).toHaveText('17')
  await page.getByTestId('sheet-tab-equipment').click()
  await sheet.getByTestId('eid-shield').click()
  await expect(sheet.getByTestId('sheet-value-ac')).toHaveText('15')
  await sheet.getByTestId('eid-shield').click()
  await expect(sheet.getByTestId('sheet-value-ac')).toHaveText('17')

  // ---- aspects: only to read, until a Long Rest on the Summoner's sheet
  await page.getByTestId('sheet-tab-aspects').click()
  await expect(sheet.getByTestId('eid-state')).toContainText('after a Long Rest')
  await expect(sheet.getByTestId('aspect-swift')).toHaveCount(0)
  await open('hero')
  await page.getByTestId('rest-long').click()
  await expect(page.getByTestId('rest-dialog')).toContainText('Stone: its aspects can be changed')
  await page.getByTestId('rest-confirm').click()
  await open('stone')
  await page.getByTestId('eidolon-aspects').click()
  await expect(sheet.getByTestId('hp-current')).toContainText('34')
  await expect(sheet.getByTestId('eid-pool-regular')).toContainText('3 of 3 spent')
  await expect(sheet.getByTestId('aspect-swift-take')).toBeDisabled()
  await sheet.getByTestId('aspect-keen-senses-take').click()
  await sheet.getByTestId('aspect-skilled-take').click()
  await sheet.getByTestId('aspect-skilled-choice-0').selectOption('stealth')
  await expect(sheet.getByTestId('eid-problems')).toHaveCount(0)
  await expect(sheet.getByTestId('eid-stats')).toContainText('Stealth')
  await shot('aspects')
  await sheet.getByTestId('eid-save').click()
  await expect(sheet.getByTestId('eid-state')).toContainText('can be changed after a Long Rest')
  expect((await file('stone')).values.prof_stealth).toBe(1)

  // ---- the level-up wizard
  await open('hero')
  await page.getByTestId('levelup-open').click()
  const dlg = page.getByTestId('levelup-dialog')
  await dlg.getByTestId('levelup-class-summoner').click()
  const next = dlg.getByTestId('levelup-next')
  await next.click()
  await next.click()
  await next.click()
  // Whatever this level asks: the first ones on offer.
  for (const box of await dlg.locator('[data-testid^="levelup-choice-"]').all()) await box.locator('input').first().check()
  await next.click()
  await expect(dlg.getByTestId('levelup-eidolon')).toContainText('grows with you to Summoner 5')
  await expect(dlg.getByTestId('eid-stats')).toContainText('Max HP')
  await expect(dlg.getByTestId('aspect-skilled-take')).toBeDisabled()
  // The second utility point of this level frees the point that Skilled was borrowing.
  await expect(dlg.getByTestId('eid-pool-regular')).toContainText('2 of 4 spent')
  await dlg.getByTestId('aspect-sturdy-more').click()
  await expect(dlg.getByTestId('eid-pool-regular')).toContainText('3 of 4 spent')
  await expect(dlg.getByTestId('eid-stats')).toContainText('46')
  await shot('wizard')
  await next.click()
  await expect(dlg.getByTestId('levelup-review-eidolon')).toContainText('Stone: Max HP 34 → 46')
  await dlg.getByTestId('levelup-confirm').click()
  await expect(dlg).toHaveCount(0)
  await expect.poll(async () => (await file('stone')).hp).toMatchObject({ current: 46, max: 46 })
  await page.getByTestId('sheet-undo').click()
  await expect.poll(async () => [(await file('stone')).hp.max, (await file('hero')).values.level]).toEqual([34, 4])
})
