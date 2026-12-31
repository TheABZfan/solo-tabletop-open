import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')

let tmp: string
let campaigns: string
let app: ElectronApplication
let page: Page
const json = async (...p: string[]): Promise<Record<string, any>> => JSON.parse(await readFile(path.join(tmp, ...p), 'utf8'))
const sounds = (): Promise<string[]> => page.evaluate(() => (globalThis as unknown as { tabletopAudio: { played(): string[] } }).tabletopAudio.played())

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-dice-'))
  campaigns = path.join(tmp, 'Campaigns')
  await cp(TEMPLATE, path.join(campaigns, 'Here'), { recursive: true })
  // Another campaign, with dice of its own.
  await cp(TEMPLATE, path.join(campaigns, 'There'), { recursive: true })
  const there = await json('Campaigns', 'There', 'campaign.json')
  await writeFile(path.join(campaigns, 'There', 'campaign.json'), JSON.stringify({ ...there, name: 'Over There' }))
  await writeFile(path.join(campaigns, 'There', 'dice.json'), JSON.stringify({ on: true, box: { all: { material: 'wood', pattern: 'grain', body: '#a8743f', ink: '#1f0f04' } } }))
  await mkdir(path.join(tmp, 'Worlds'))
  app = await electron.launch({
    args: [ROOT, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      TABLETOP_TEST_USER_DATA: path.join(tmp, 'userData'),
      TABLETOP_TEST_CAMPAIGN_DIR: path.join(campaigns, 'Here'),
      TABLETOP_CAMPAIGNS_DIR: campaigns,
      TABLETOP_TEST_CLAUDE_BIN: process.execPath,
      TABLETOP_TEST_CLAUDE_ARGS: JSON.stringify([path.join(ROOT, 'tests/e2e/fake-claude.js')]),
      TABLETOP_RULES_DIR: path.join(ROOT, 'tests/unit/fixtures/rules'),
      TABLETOP_WORLDS_DIR: path.join(tmp, 'Worlds'),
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

test('The player makes his own dice, keeps them, and takes them from another campaign', async () => {
  // Without a graphics card (the cloud) the 3D view is slow.
  test.setTimeout(180000)
  const mine = async (): Promise<any> => json('userData', 'dice.json').catch(() => null)
  await page.getByTestId('dice-workshop-open').click()
  const shop = page.getByTestId('dice-workshop')
  await expect(shop.getByTestId('dice-view').locator('canvas')).toBeVisible()

  // A look for every die, then one for the d20 alone; undo takes the last one back.
  await shop.getByTestId('dice-set-galaxy').click()
  await shop.locator('[data-value="d20"]').click()
  await shop.getByTestId('dice-set-gold').click()
  await expect.poll(async () => (await mine())?.box.die.d20?.material).toBe('metal')
  expect((await mine()).box.all.pattern).toBe('stars')
  await shop.getByTestId('dice-undo').click()
  await expect.poll(async () => (await mine()).box.die.d20).toBeUndefined()

  // Numbers that can't be read: one click puts an edge round them.
  await shop.getByTestId('dice-colour-ink').fill('#150f3c')
  await expect(shop.getByTestId('dice-warn')).toBeVisible()
  await shop.getByTestId('dice-fix').click()
  await expect(shop.getByTestId('dice-warn')).toBeHidden()

  // A ball of liquid in it: the pattern makes room for the liquid's own controls, and comes back without it.
  await shop.locator('[data-value="liquid"]').click()
  await expect(shop.getByTestId('dice-liquid')).toBeVisible()
  await shop.getByTestId('dice-colour-deep').fill('#003344')
  await expect.poll(async () => (await mine()).box.die.d20?.core?.deep).toBe('#003344')
  await shop.getByTestId('dice-slosh').uncheck()
  await expect.poll(async () => (await mine()).slosh).toBe(false)
  await shop.getByTestId('dice-throw').click()
  await expect(shop.getByTestId('dice-say')).toContainText(/d20: \d+/, { timeout: 30000 })
  await shop.locator('[data-value="metal"]').click()
  await expect(shop.getByTestId('dice-liquid')).toBeHidden()

  // A pattern he paints himself.
  await shop.getByTestId('dice-draw').click()
  await shop.getByTestId('dice-board').click({ position: { x: 30, y: 30 } })
  await expect.poll(async () => (await mine()).box.die.d20?.picture).toMatch(/^data:image/)

  // The throw in the workshop is only for show.
  await shop.getByTestId('dice-throw').click()
  await expect(shop.getByTestId('dice-say')).toContainText(/d20: \d+/, { timeout: 20000 })
  await expect.poll(sounds).toContain('sound: dice')
  await expect(page.getByTestId('roll-entry')).toHaveCount(0)

  // Saved for every campaign, and the whole set of another campaign taken over for this one only.
  await shop.getByTestId('dice-save-name').fill('My best')
  await shop.getByTestId('dice-save-set').click()
  await expect.poll(async () => (await mine()).saved.map((s: any) => [s.name, !!s.box])).toEqual([['My best', true]])
  await shop.getByTestId('dice-for').selectOption('one')
  await shop.getByTestId('dice-others').selectOption({ label: 'Over There' })
  await expect.poll(async () => (await json('Campaigns', 'Here', 'dice.json').catch(() => null))?.box.all?.material).toBe('wood')
  expect((await mine()).box.all.pattern).toBe('stars')
  await shop.getByTestId('dice-saved').getByRole('button', { name: /My best/ }).first().click()
  await expect.poll(async () => (await json('Campaigns', 'Here', 'dice.json')).box.all.pattern).toBe('stars')

  // A companion's own dice stay with the campaign, whoever's dice the rest are; undo takes them back.
  const party = async (): Promise<any> => (await json('Campaigns', 'Here', 'dice.json')).companions
  await shop.getByTestId('dice-mode-companion').click()
  await expect(shop.getByTestId('dice-say')).toContainText("Mira's dice")
  await shop.getByTestId('dice-set-moonwell').click()
  await shop.locator('[data-value="d20"]').click()
  await shop.getByTestId('dice-set-gold').click()
  await expect.poll(async () => [(await party())?.mira?.all?.core?.deep, (await party())?.mira?.die.d20?.material]).toEqual(['#081f73', 'metal'])
  await shop.getByTestId('dice-undo').click()
  await expect.poll(async () => (await party())?.mira?.die.d20).toBeUndefined()
  await shop.getByTestId('dice-mode-die').click()
  await shop.getByTestId('dice-for').selectOption('all')
  await expect.poll(async () => (await json('Campaigns', 'Here', 'dice.json')).on).toBe(false)
  expect((await party()).mira.all.core.deep).toBe('#081f73')
  await shop.getByTestId('dice-mode-companion').click()
  if (process.env.DICE_SHOT) await page.waitForTimeout(3000).then(() => page.screenshot({ path: process.env.DICE_SHOT }))
})
