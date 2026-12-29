import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const ROOT = path.resolve(__dirname, '../..')

let tmp: string
let campaign: string
let app: ElectronApplication
let page: Page
let client: Client

const tool = async (name: string, args: Record<string, unknown>): Promise<string> => {
  const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text?: string }[] }
  const t = r.content.map((c) => c.text ?? '').join('\n')
  expect(r.isError, t).toBeFalsy()
  return t
}
const id = (testId: string) => page.locator(`[data-testid="${testId}"]`)

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-'))
  const all = path.join(tmp, 'Solo Tabletop', 'Campaigns')
  campaign = path.join(all, 'E2E Campaign')
  await cp(path.join(ROOT, 'systems/dnd5e-2024/template'), campaign, { recursive: true })
  const other = path.join(all, 'Other')
  await mkdir(other)
  const c = JSON.parse(await readFile(path.join(campaign, 'campaign.json'), 'utf8'))
  await writeFile(path.join(other, 'campaign.json'), JSON.stringify({ ...c, name: 'The Other One', houseRules: { rules: { flanking: 'plus2', initiativeLater: 'on' }, own: [{ id: 'x', text: 'No dogs come to harm.', on: true }] } }))
  const info = path.join(tmp, 'mcp-info.json')
  app = await electron.launch({
    args: [ROOT, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      TABLETOP_TEST_USER_DATA: path.join(tmp, 'userData'),
      TABLETOP_CAMPAIGNS_DIR: all,
      TABLETOP_TEST_CAMPAIGN_DIR: campaign,
      TABLETOP_TEST_MCP_INFO_FILE: info,
      TABLETOP_TEST_CLAUDE_BIN: process.execPath,
      TABLETOP_TEST_CLAUDE_ARGS: JSON.stringify([path.join(ROOT, 'tests/e2e/fake-claude.js')]),
      TABLETOP_RULES_DIR: path.join(ROOT, 'tests/unit/fixtures/rules')
    }
  })
  page = await app.firstWindow()
  await expect(id('map-canvas')).toHaveAttribute('data-world', /,/)
  await expect.poll(() => readFile(info, 'utf8').catch(() => '')).toContain('token')
  const { url, token } = JSON.parse(await readFile(info, 'utf8'))
  client = new Client({ name: 'e2e', version: '0' })
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }))
})

test.afterEach(async () => {
  await client?.close()
  await app?.close()
  await rm(tmp, { recursive: true, force: true })
})

test('The player switches house rules on, and lowers his initiative at the roll and on his turn', async () => {
  const saved = async (): Promise<unknown> => JSON.parse(await readFile(path.join(campaign, 'campaign.json'), 'utf8')).houseRules
  await id('campaigns-button').click()
  await id('campaigns-tab-rules').click()
  // Another campaign's switches and its own rules come over.
  await id('house-copy').click()
  await id('house-copy-from').selectOption({ label: 'The Other One' })
  await id('house-copy-go').click()
  await expect(id('house-rules')).toContainText('Copied from The Other One.')
  await expect(id('house-own')).toContainText('No dogs come to harm.')
  await expect(id('house-flanking-plus2')).toHaveAttribute('aria-pressed', 'true')
  // A switch, a choice, and a rule in his own words.
  await id('house-initiativeAtRoll').locator('input').check()
  await id('house-criticals').locator('input').check()
  await id('house-criticals-party').click()
  await expect(id('house-criticals-party')).toHaveAttribute('aria-pressed', 'true')
  await id('house-add-text').fill('Lucky covers Orsa')
  await id('house-add').click()
  await expect(id('house-own')).toHaveCount(2)
  await id('house-own').nth(1).locator('[data-testid="house-own-edit"]').click()
  await id('house-own-text').fill('Lucky covers Orsa too.')
  await id('house-own-save').click()
  await expect(id('house-own').nth(1)).toContainText('Lucky covers Orsa too.')
  await id('house-own').nth(0).locator('[data-testid="house-own-remove"]').click()
  await expect(id('house-own')).toHaveCount(1)
  await expect.poll(saved).toMatchObject({ rules: { flanking: 'plus2', initiativeLater: 'on', initiativeAtRoll: 'on', criticals: 'party' }, own: [{ text: 'Lucky covers Orsa too.', on: true }] })
  await expect.poll(() => readFile(path.join(campaign, 'AGENTS.md'), 'utf8').catch(() => '')).toContain('Lucky covers Orsa too.')
  await id('campaigns-dialog').getByLabel('Close').click()
  await expect(id('campaigns-dialog')).toHaveCount(0)

  // The fight: the app asks him before anyone acts, and the GM hears his answer.
  const said = await tool('initiative_start', { entries: [{ token: 'hero', init: 19 }, { token: 'mira', init: 17 }, { token: 'bandit-1', init: 12 }, { token: 'bandit-2', init: 6 }] })
  expect(said).toContain('House rules in this fight')
  expect(said).toContain('asking the player about Hero')
  await expect(id('initiative-card')).toContainText('Hero has 19')
  await id('initiative-after-17').click()
  await expect(id('initiative-card')).toHaveCount(0)
  await expect(id('terminal')).toContainText('Initiative is settled: Hero on 16. Mira goes first.')
  await expect(id('lower-initiative')).toHaveCount(0)

  // Later, on his own turn, it costs the turn.
  await tool('initiative_next', {})
  await id('lower-initiative').click()
  await expect(id('initiative-card')).toHaveAttribute('data-how', 'turn')
  await id('initiative-after-12').click()
  await expect(id('action-bar')).toContainText("Bandit's turn")
  await expect(id('terminal')).toContainText('lower initiative from 16 to 11')
  // Passed over for the rest of this round: after the last bandit it is Mira's turn, then the bandit's, then his.
  await tool('initiative_next', {})
  const next = await tool('initiative_next', {})
  expect(next).toMatch(/Round 2[\s\S]*> 17 Mira[\s\S]*12 Bandit\b[\s\S]*11 Hero[\s\S]*6 Bandit 2/)
})
