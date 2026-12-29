import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { UpdateView } from '../../src/shared/updates'

// Updates without a full restart: "Update ready" with what's in it, and live packs swapped in while the app runs.
const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')

let tmp: string
let campaign: string
let updates: string
let app: ElectronApplication
let page: Page

const view = (): Promise<UpdateView> => page.evaluate(() => (globalThis as unknown as { tabletop: { updates: { get(): Promise<UpdateView> } } }).tabletop.updates.get())

async function promptHook(session: string, prompt: string): Promise<string> {
  const { hookUrl, token } = JSON.parse(await readFile(path.join(tmp, 'mcp-info.json'), 'utf8'))
  const res = await fetch(hookUrl, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt, session_id: session })
  })
  const body = (await res.json()) as { hookSpecificOutput?: { additionalContext?: string } }
  return body.hookSpecificOutput?.additionalContext ?? ''
}

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-updates-'))
  campaign = path.join(tmp, 'Campaigns', 'E2E Campaign')
  updates = path.join(tmp, 'Updates')
  await cp(TEMPLATE, campaign, { recursive: true })
  await mkdir(updates, { recursive: true })
  app = await electron.launch({
    args: [ROOT, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      TABLETOP_TEST_USER_DATA: path.join(tmp, 'userData'),
      TABLETOP_TEST_CAMPAIGN_DIR: campaign,
      TABLETOP_CAMPAIGNS_DIR: path.dirname(campaign),
      TABLETOP_TEST_MCP_INFO_FILE: path.join(tmp, 'mcp-info.json'),
      TABLETOP_TEST_CLAUDE_BIN: process.execPath,
      TABLETOP_TEST_CLAUDE_ARGS: JSON.stringify([path.join(ROOT, 'tests/e2e/fake-claude.js')]),
      TABLETOP_RULES_DIR: path.join(ROOT, 'tests/unit/fixtures/rules'),
      TABLETOP_AUDIO_DIR: path.join(tmp, 'Audio'),
      TABLETOP_UPDATES_DIR: updates
    }
  })
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="gm-status"]')).toBeVisible()
})

test.afterEach(async () => {
  await app?.close().catch(() => undefined)
  await rm(tmp, { recursive: true, force: true })
})

test('a waiting installer shows as Update ready with what is in it; this test copy never installs', async () => {
  await expect(page.locator('[data-testid="update-ready"]')).toHaveCount(0)
  await writeFile(path.join(updates, 'Setup-new.exe'), 'not really an installer')
  await writeFile(
    path.join(updates, 'update.json'),
    JSON.stringify({ build: 'new-build', commit: 'abc', builtAt: new Date().toISOString(), summary: ['Every spell animated', 'Faster dice'], installer: 'Setup-new.exe' })
  )
  // Found at the next look (every 15 seconds).
  await expect(page.locator('[data-testid="update-ready"]')).toBeVisible({ timeout: 20_000 })
  await page.click('[data-testid="update-ready"]')
  const pop = page.locator('[data-testid="update-popover"]')
  await expect(pop).toContainText('Every spell animated')
  await expect(pop).toContainText('installs by itself when you close the app')
  await page.locator('[data-testid="install-on-close"]').uncheck()
  await expect(pop).toContainText('waits until you choose Restart now')
  expect((await view()).installOnClose).toBe(false)
  // A copy that is not installed (tests, development) says so instead of restarting.
  await expect(page.locator('[data-testid="update-restart"]')).toBeDisabled()
})

test('a live pack swaps in the new GM instructions while playing, and the running GM is told the changed lines', async () => {
  // The campaign's GM instructions, in step, and a GM conversation already going.
  const md = path.join(campaign, 'AGENTS.md')
  await expect.poll(async () => readFile(md, 'utf8').catch(() => '')).toContain('solo-tabletop:gm-brief begin')
  await expect(page.locator('[data-testid="terminal"]')).toContainText('FAKE-CLAUDE ready', { timeout: 15_000 })
  await promptHook('e2e-gm', 'We ride north.')

  // A live pack for this build: the systems folder with one new line in the shared brief and the version raised.
  const current = (await view()).current
  const pack = path.join(updates, 'live', 'live-e2e')
  await cp(path.join(ROOT, 'systems'), path.join(pack, 'systems'), { recursive: true })
  const tools = path.join(pack, 'systems', 'shared', 'brief', 'tools.md')
  await writeFile(tools, `${await readFile(tools, 'utf8')}\nA rule that arrived without a restart.\n`)
  const sharedJson = path.join(pack, 'systems', 'shared', 'shared.json')
  const shared = JSON.parse(await readFile(sharedJson, 'utf8'))
  await writeFile(sharedJson, JSON.stringify({ ...shared, version: shared.version + 1 }))
  await writeFile(path.join(pack, 'pack.json'), JSON.stringify({ id: 'live-e2e', baseBuild: current, commit: null, builtAt: new Date().toISOString(), summary: ['A new GM rule'] }))

  await expect(page.locator('[data-testid="live-update-note"]')).toContainText('Updated while you play', { timeout: 20_000 })
  await expect.poll(async () => readFile(md, 'utf8')).toContain('A rule that arrived without a restart.')
  await expect(page.locator('[data-testid="brief-warning"]')).toHaveCount(0)
  const ctx = await promptHook('e2e-gm', 'We make camp.')
  expect(ctx).toContain('your GM instructions in AGENTS.md were updated')
  expect(ctx).toContain('+ A rule that arrived without a restart.')
  // Told once.
  expect(await promptHook('e2e-gm', 'We sleep.')).not.toContain('your GM instructions in AGENTS.md were updated')
})
