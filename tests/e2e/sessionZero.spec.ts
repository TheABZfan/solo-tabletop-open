import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const ROOT = path.resolve(__dirname, '../..')

let tmp: string
let all: string
let app: ElectronApplication
let page: Page
const id = (testId: string) => page.locator(`[data-testid="${testId}"]`)

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-zero-'))
  all = path.join(tmp, 'Solo Tabletop', 'Campaigns')
  const first = path.join(all, 'First')
  await cp(path.join(ROOT, 'systems/dnd5e-2024/template'), first, { recursive: true })
  const worlds = path.join(tmp, 'Worlds')
  for (const w of ['Eastmere', 'Vaskar']) {
    await mkdir(path.join(worlds, w), { recursive: true })
    await writeFile(path.join(worlds, w, 'Overview.md'), `# ${w}\n\nA place.\n`)
  }
  app = await electron.launch({
    args: [ROOT, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      TABLETOP_TEST_USER_DATA: path.join(tmp, 'userData'),
      TABLETOP_CAMPAIGNS_DIR: all,
      TABLETOP_WORLDS_DIR: worlds,
      TABLETOP_TEST_CAMPAIGN_DIR: first,
      TABLETOP_TEST_CLAUDE_BIN: process.execPath,
      TABLETOP_TEST_CLAUDE_ARGS: JSON.stringify([path.join(ROOT, 'tests/e2e/fake-claude.js')]),
      TABLETOP_RULES_DIR: path.join(ROOT, 'tests/unit/fixtures/rules')
    }
  })
  page = await app.firstWindow()
  await expect(id('gm-status')).toBeVisible()
})

test.afterEach(async () => {
  await app?.close()
  await rm(tmp, { recursive: true, force: true })
})

test('a new campaign opens with the form, and the GM starts from the answers', async () => {
  const dir = path.join(all, 'The Salt Road')
  // The starter has a story already: no form.
  await expect(id('session-zero')).toHaveCount(0)
  await id('campaigns-button').click()
  await id('campaigns-tab-new').click()
  await id('new-name').fill('The Salt Road')
  await id('template-blank').click()
  await id('new-world').selectOption('Eastmere')
  await id('new-create').click()
  await expect(id('session-zero')).toContainText('The Salt Road')
  await id('sz-xp-expert').click()
  await id('sz-text-help').fill('Only the odd ones')

  // Put away half-filled, it waits above the GM console with its answers.
  await id('session-zero').getByLabel('Close').click()
  await expect(id('session-zero')).toHaveCount(0)
  await id('sz-waiting').getByRole('button').click()
  await expect(id('sz-xp-expert')).toHaveAttribute('aria-pressed', 'true')
  await expect(id('sz-text-help')).toHaveValue('Only the odd ones')

  await id('sz-next').click()
  await expect(id('session-zero')).toContainText('You’ll be playing in Eastmere')
  await id('sz-worldok-other').click()
  await id('sz-world').filter({ hasText: 'Vaskar' }).click()
  await id('sz-step-tone').click()
  await id('sz-tone-dark').click()
  await id('sz-tone-mystery').click()
  await id('sz-step-mix').click()
  await id('sz-mix-0').fill('50')
  await expect(id('session-zero')).toContainText('50%')
  await id('sz-step-character').click()
  await id('sz-text-idea').fill('A lighthouse keeper')
  await id('sz-step-rules').click()
  // The tick shows once the choice is saved.
  await id('house-flanking').locator('input').click()
  await expect(id('house-flanking').locator('input')).toBeChecked()
  await id('option-downtime').locator('input').click()
  await expect(id('option-downtime').locator('input')).toBeChecked()
  await id('sz-step-limits').click()
  await id('sz-limit-torture').getByText('Never').click()
  await id('sz-next').click()
  const sum = id('sz-summary')
  for (const words of ['Expert', '“Only the odd ones”', 'Vaskar', 'Dark and gritty, Mystery', 'Roleplay 50%', 'Flanking (+2 to hit), Downtime', 'Torture, Sexual violence', 'The GM will ask in the chat']) await expect(sum).toContainText(words.replace(/[“”]/g, ''))
  await id('sz-send').click()
  await expect(id('session-zero')).toHaveCount(0)
  await expect(id('sz-waiting')).toHaveCount(0)
  await expect(id('terminal')).toContainText('the player filled in the form')
  expect(await readFile(path.join(dir, 'session-zero.md'), 'utf8')).toContain('A lighthouse keeper')
  const md = await readFile(path.join(dir, 'AGENTS.md'), 'utf8')
  for (const words of ['set in **Vaskar**', '**Never in this game:** Torture, Sexual violence.', 'Two allies next to an enemy']) expect(md).toContain(words)
  expect(JSON.parse(await readFile(path.join(dir, 'campaign.json'), 'utf8'))).toMatchObject({ world: 'Vaskar', options: { downtime: true }, houseRules: { rules: { flanking: 'plus2' } }, sessionZero: { state: 'sent' } })

  // Changing his mind later: the instructions follow by themselves.
  await id('campaigns-button').click()
  await id('campaigns-tab-this').click()
  await id('session-zero-answers').click()
  await expect(id('sz-step-world')).toHaveCount(0)
  await id('sz-step-limits').click()
  await id('sz-limit-torture').getByText('Fine').click()
  await id('sz-save').click()
  await expect(id('session-zero')).toHaveCount(0)
  await expect.poll(() => readFile(path.join(dir, 'AGENTS.md'), 'utf8')).toContain('**Never in this game:** Sexual violence.')
})
