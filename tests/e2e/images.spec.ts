import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, readFile, readdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const ROOT = path.resolve(__dirname, '../..')
/** Set to keep pictures of the windows (for looking at them). */
const SHOTS = process.env.IMAGES_SHOTS

let tmp: string
let campaign: string
let app: ElectronApplication
let page: Page

const shot = async (name: string): Promise<void> => {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
/** A picture of the given size, made by the window itself. */
const picture = async (w: number, h: number, colour: string, type = 'image/png'): Promise<Buffer> =>
  Buffer.from(
    await page.evaluate<string>(`(() => {
      const c = document.createElement('canvas')
      c.width = ${w}
      c.height = ${h}
      const g = c.getContext('2d')
      g.fillStyle = '${colour}'
      g.fillRect(0, 0, c.width, c.height)
      return c.toDataURL('${type}').split(',')[1]
    })()`),
    'base64'
  )

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-images-'))
  campaign = path.join(tmp, 'Solo Tabletop', 'Campaigns', 'E2E Campaign')
  await cp(path.join(ROOT, 'systems/dnd5e-2024/template'), campaign, { recursive: true })
  app = await electron.launch({
    args: [ROOT, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      TABLETOP_TEST_USER_DATA: path.join(tmp, 'userData'),
      TABLETOP_TEST_CAMPAIGN_DIR: campaign,
      TABLETOP_CAMPAIGNS_DIR: path.dirname(campaign),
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

test('pictures go in the Images folder, and one becomes a portrait', async () => {
  const cards = page.getByTestId('image-card')
  // Added with the button; a very big one is kept smaller.
  await page.getByTestId('more-button').click()
  await page.getByTestId('images-button').click()
  await expect(page.getByTestId('image-drop')).toBeVisible()
  await expect(cards).toHaveCount(0)
  await page.getByTestId('images-input').setInputFiles([
    { name: 'Mira.png', mimeType: 'image/png', buffer: await picture(300, 400, '#a37a56') },
    { name: 'Coast.jpg', mimeType: 'image/jpeg', buffer: await picture(4000, 1000, '#4d7c93', 'image/jpeg') },
    { name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') }
  ])
  await expect(cards).toHaveCount(2)
  await expect(page.getByTestId('images-problem')).toContainText('notes.png')
  await expect.poll(() => cards.filter({ hasText: 'Coast' }).locator('img').evaluate((i) => (i as unknown as { naturalWidth: number }).naturalWidth)).toBe(2400)
  // Pasted.
  await page.evaluate(`new Promise((res) => {
    const c = document.createElement('canvas')
    c.width = c.height = 50
    c.toBlob((b) => {
      const d = new DataTransfer()
      d.items.add(new File([b], 'image.png', { type: 'image/png' }))
      window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, cancelable: true }))
      res()
    })
  })`)
  await expect(cards.filter({ hasText: 'Pasted picture' })).toHaveCount(1)
  await shot('images')
  await page.keyboard.press('Escape')

  // The empty frame on the sheet: a new picture from the PC goes in the folder and on the sheet.
  await page.getByTestId('view-sheets').click()
  await shot('empty')
  await page.getByTestId('sheet-portrait').click()
  await page.getByTestId('images-input').setInputFiles({ name: 'Hero.png', mimeType: 'image/png', buffer: await picture(300, 420, '#3c5a49') })
  await expect(cards.filter({ hasText: 'Hero' })).toHaveAttribute('aria-pressed', 'true')
  await shot('pick')
  await page.getByTestId('portrait-use').click()
  await expect(page.getByTestId('sheet-portrait').locator('img')).toHaveAttribute('src', /images\/Hero\.png$/)
  await shot('sheet')
  expect((await readdir(path.join(campaign, 'images'))).sort()).toEqual(['Coast.jpg', 'Hero.png', 'Mira.png', 'Pasted picture.png'])
  const pc = async () => JSON.parse(await readFile(path.join(campaign, 'sheets', 'hero.json'), 'utf8'))
  expect((await pc()).portrait).toBe('images/Hero.png')

  // The whole picture, and back to none.
  await page.getByTestId('sheet-portrait').click()
  await expect(page.getByTestId('image-big')).toBeVisible()
  await shot('big')
  await page.getByTestId('portrait-change').click()
  await page.getByTestId('portrait-none').click()
  await expect(page.getByTestId('sheet-portrait')).toContainText('Add a portrait')
  expect((await pc()).portrait).toBeUndefined()
})
