import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, rm, readFile, mkdir, writeFile, access } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')

let tmp: string
let campaign: string
let app: ElectronApplication
let page: Page

const logDir = (): string => path.join(tmp, 'userData', 'logs')
const crashLog = (): Promise<string> => readFile(path.join(logDir(), 'crash.log'), 'utf8').catch(() => '')

async function launch(): Promise<void> {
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
      TABLETOP_AUDIO_DIR: path.join(tmp, 'Audio')
    }
  })
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="gm-status"]')).toBeVisible()
}

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-crash-'))
  campaign = path.join(tmp, 'Campaigns', 'E2E Campaign')
  await cp(TEMPLATE, campaign, { recursive: true })
})

test.afterEach(async () => {
  await app?.close().catch(() => undefined)
  await rm(tmp, { recursive: true, force: true })
})

test('a table window that dies is reloaded, and the crash log says why', async () => {
  await launch()
  await expect.poll(crashLog).toMatch(/started \(version/)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer())
  await expect.poll(crashLog, { timeout: 15000 }).toMatch(/page process gone .*reason (crashed|killed)/)
  await expect.poll(crashLog).toMatch(/reloading the table window/)
  // The reloaded page draws the table again (checked from the main process: Playwright's old page handle stays crashed).
  await expect
    .poll(
      () =>
        app.evaluate(async ({ BrowserWindow }) => {
          const wc = BrowserWindow.getAllWindows()[0].webContents
          if (wc.isCrashed() || wc.isLoading()) return false
          return wc.executeJavaScript(`!!document.querySelector('[data-testid="gm-status"]')`)
        }),
      { timeout: 20000 }
    )
    .toBe(true)
  // A clean close removes the running marker and says so.
  await app.close()
  await expect.poll(crashLog).toMatch(/closed normally/)
  await expect(access(path.join(logDir(), 'running.json'))).rejects.toThrow()
})

test('a run that ended without closing is noted at the next start, with its memory readings', async () => {
  await mkdir(logDir(), { recursive: true })
  const beat = { time: '2026-12-09T19:09:00.000Z', mainMb: 200, heapMb: 90, totalMb: 1500, byType: { Tab: 1100, Browser: 200, GPU: 200 } }
  await writeFile(path.join(logDir(), 'running.json'), JSON.stringify({ pid: 1, version: '1.0.0', started: '2026-12-09T18:59:00.000Z', beats: [beat] }))
  await launch()
  const log = await crashLog()
  expect(log).toContain('THE LAST RUN ENDED WITHOUT CLOSING')
  expect(log).toContain('all 1500 MB (main 200, heap 90; Tab 1100, Browser 200, GPU 200)')
  // The new run has its own marker with a fresh reading.
  const marker = JSON.parse(await readFile(path.join(logDir(), 'running.json'), 'utf8'))
  expect(marker.beats.length).toBeGreaterThan(0)
})
