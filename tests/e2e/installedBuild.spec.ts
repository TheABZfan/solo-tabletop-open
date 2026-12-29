import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, rm, mkdir, writeFile, readdir, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')
const PACKAGED = path.join(ROOT, 'dist', 'win-unpacked', 'Solo Tabletop.exe')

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
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-installed-'))
  campaign = path.join(tmp, 'Campaigns', 'E2E Campaign')
  await cp(TEMPLATE, campaign, { recursive: true })
})

test.afterEach(async () => {
  await app?.close().catch(() => undefined)
  await rm(tmp, { recursive: true, force: true })
})

test('the installed build runs: table, console, rules pages through its own Node, autosave', { tag: '@deep' }, async () => {
  test.skip(!existsSync(PACKAGED), 'no packaged build (npm run dist)')
  const rules = path.join(tmp, 'Rules')
  await cp(path.join(ROOT, 'tests/unit/fixtures/rules'), rules, { recursive: true })
  await mkdir(path.join(rules, 'tools'), { recursive: true })
  await writeFile(path.join(rules, 'tools', 'books.json'), JSON.stringify({ PHB: { title: "Player's Handbook" } }))
  await writeFile(path.join(rules, 'tools', 'rules.js'), "console.log('PAGE ' + process.argv.slice(2).join(' ') + ' node=' + (process.env.ELECTRON_RUN_AS_NODE || ''))\n")
  await launch({ exe: PACKAGED, rules })
  await expect(page.locator('[data-testid="token-list"] li[data-token-id="hero"]')).toHaveCount(1)
  // The game system came from the installed resources folder.
  await page.click('[data-testid="view-sheets"]')
  await expect(page.locator('[data-testid="sheet-list-item"]').first()).toBeVisible()
  const info = JSON.parse(await readFile(path.join(tmp, 'mcp-info.json'), 'utf8'))
  const client = new Client({ name: 'e2e', version: '0' })
  await client.connect(new StreamableHTTPClientTransport(new URL(info.url), { requestInit: { headers: { Authorization: `Bearer ${info.token}` } } }))
  const r = (await client.callTool({ name: 'rules_page', arguments: { book: 'PHB', pages: '12' } })) as { content: { text: string }[] }
  expect(r.content[0].text).toContain('PAGE page PHB 12 node=1')
  await client.close()
  // The console (node-pty from the unpacked folder) runs the stand-in GM.
  await expect(page.locator('[data-testid="terminal"] .xterm-rows')).toContainText('FAKE-CLAUDE ready', { timeout: 15000 })
  await app.close()
  expect((await readdir(autosaves())).filter((n) => n.endsWith('.zip')).length).toBeGreaterThanOrEqual(1)
})
