import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, readFile, rm, mkdir, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

let tmp: string
let campaign: string
let worlds: string
let app: ElectronApplication
let page: Page
let client: Client | null = null

async function tool(name: string, args: Record<string, unknown> = {}): Promise<string> {
  if (!client) {
    const file = path.join(tmp, 'mcp-info.json')
    let info: { url: string; token: string } | null = null
    for (let i = 0; i < 100 && !info; i++) {
      try {
        info = JSON.parse(await readFile(file, 'utf8'))
      } catch {
        await new Promise((r) => setTimeout(r, 100))
      }
    }
    client = new Client({ name: 'e2e', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(info!.url), { requestInit: { headers: { Authorization: `Bearer ${info!.token}` } } }))
  }
  const r = (await client.callTool({ name, arguments: args })) as { content: { text?: string }[] }
  return r.content.map((c) => c.text ?? '').join('\n')
}

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-world-'))
  campaign = path.join(tmp, 'Solo Tabletop', 'Campaigns', 'E2E Campaign')
  worlds = path.join(tmp, 'Solo Tabletop', 'Worlds')
  const w = path.join(worlds, 'Testmere')
  await cp(TEMPLATE, campaign, { recursive: true })
  await mkdir(path.join(w, 'GM only'), { recursive: true })
  await writeFile(
    path.join(w, 'Testmere Chronicles - Greenmoor.md'),
    '# TESTMERE CHRONICLES — GREENMOOR\n\n## PART ONE — THE REPUBLIC\n\n### HIGHSPIRE — THE CROWN\n\nHighspire is the white city of the Senate.\n\n### HOLM\n\nA fishing town at the end of the world.\n'
  )
  // A second volume, so the shared "Testmere Chronicles - " prefix is left out of the ids.
  await writeFile(path.join(w, 'Testmere Chronicles - Laws.md'), '# TESTMERE CHRONICLES — LAWS\n\nTheft is punished with fines.\n')
  await writeFile(path.join(w, 'GM only', 'Sealed Account.md'), '# SEALED ACCOUNT\n\nThe Senate hides the truth about Zebulon.\n')
  await writeFile(path.join(w, 'Greenmoor.png'), PNG)
  await writeFile(
    path.join(w, 'Greenmoor.map.json'),
    JSON.stringify({
      schemaVersion: 1,
      name: 'Greenmoor',
      width: 1000,
      height: 700,
      image: 'Greenmoor.png',
      places: [
        { id: 'highspire', name: 'Highspire', x: 300, y: 200, mark: 'city', lore: 'greenmoor/highspire', drawn: true },
        { id: 'holm', name: 'Holm', x: 800, y: 500, mark: 'town', drawn: true }
      ]
    })
  )
  app = await electron.launch({
    args: [ROOT, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      TABLETOP_TEST_USER_DATA: path.join(tmp, 'userData'),
      TABLETOP_TEST_CAMPAIGN_DIR: campaign,
      TABLETOP_TEST_MCP_INFO_FILE: path.join(tmp, 'mcp-info.json'),
      TABLETOP_TEST_CLAUDE_BIN: process.execPath,
      TABLETOP_TEST_CLAUDE_ARGS: JSON.stringify([path.join(ROOT, 'tests/e2e/fake-claude.js')]),
      TABLETOP_RULES_DIR: path.join(ROOT, 'tests/unit/fixtures/rules'),
      TABLETOP_WORLDS_DIR: worlds,
      TABLETOP_AUDIO_DIR: path.join(tmp, 'Audio')
    }
  })
  page = await app.firstWindow()
  await expect(page.locator('[data-testid="gm-status"]')).toBeVisible()
})

test.afterEach(async () => {
  await client?.close()
  client = null
  await app?.close()
  await rm(tmp, { recursive: true, force: true })
})

test('The player links a world: the GM reads its lore, the player reads the public part and its map', async () => {
  // Before linking, the Lore tab says how to link one, and the GM's tools say there is no world.
  await page.locator('[data-testid="view-lore"]').click()
  await expect(page.locator('[data-testid="lore-view"]')).toContainText('No world for this campaign')
  expect(await tool('world_overview')).toContain("isn't linked")

  await page.click('[data-testid="campaigns-button"]')
  const dialog = page.locator('[data-testid="campaigns-dialog"]')
  await dialog.locator('[data-testid="campaigns-tab-this"]').click()
  await dialog.locator('[data-testid="world-link"]').selectOption('Testmere')
  await expect(dialog.locator('[data-testid="campaigns-message"]')).toContainText('now set in Testmere')
  await expect(dialog.locator('[data-testid="campaigns-message"]')).toContainText('greenmoor')
  await expect(dialog.locator('[data-testid="world-status"]')).toContainText('set in Testmere')
  expect(JSON.parse(await readFile(path.join(campaign, 'campaign.json'), 'utf8')).world).toBe('Testmere')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)

  // The GM sees everything, secrets marked.
  const overview = await tool('world_overview')
  expect(overview).toContain('Highspire — The Crown [greenmoor/highspire]')
  expect(overview).toMatch(/Sealed Account.*GM ONLY/)
  expect(await tool('read_lore', { id: 'Highspire' })).toContain('white city')

  // The player sees only the public lore.
  await page.locator('[data-testid="view-map"]').click()
  await page.locator('[data-testid="view-lore"]').click()
  const lore = page.locator('[data-testid="lore-view"]')
  await expect(lore).toContainText('Testmere')
  await expect(lore).not.toContainText('Sealed Account')
  await page.locator('[data-testid="lore-search"]').fill('Senate')
  await expect(page.locator('[data-testid="lore-hit"]')).toHaveCount(1)
  await page.locator('[data-testid="lore-hit"]').click()
  await expect(page.locator('[data-testid="lore-page"]')).toContainText('white city')
  await page.locator('[data-testid="lore-search"]').fill('Zebulon')
  await expect(page.locator('[data-testid="lore-view"]')).toContainText('Nothing matches')

  // The world's ready-made map is in the Maps tab, drawn on its picture; a place opens its lore.
  await page.locator('[data-testid="view-maps"]').click()
  await page.locator('[data-testid="maps-item-greenmoor"]').click()
  const svg = page.locator('[data-testid="region-svg"]')
  await expect(svg.locator('image')).toHaveAttribute('href', 'tabletop-asset://world/Greenmoor.png')
  const ok = await page.evaluate(async () => {
    const img = new (globalThis as unknown as { Image: new () => { src: string; onload: () => void; onerror: () => void } }).Image()
    img.src = 'tabletop-asset://world/Greenmoor.png'
    return new Promise<boolean>((resolve) => {
      img.onload = () => resolve(true)
      img.onerror = () => resolve(false)
    })
  })
  expect(ok).toBe(true)
  const secret = await page.evaluate(async () => {
    const img = new (globalThis as unknown as { Image: new () => { src: string; onload: () => void; onerror: () => void } }).Image()
    img.src = 'tabletop-asset://world/GM%20only/Sealed%20Account.md'
    return new Promise<boolean>((resolve) => {
      img.onload = () => resolve(true)
      img.onerror = () => resolve(false)
    })
  })
  expect(secret).toBe(false)
  // The GM marks a place by a city: a click on each opens that one, and his note stays with it.
  expect(await tool('mark_place', { map: 'greenmoor', name: 'The Broken Mill', near: 'highspire', direction: 'east', miles: 110, about: 'Nobody goes there now.' })).toContain('Marked The Broken Mill')
  await svg.locator('[data-place="the-broken-mill"]').click()
  const place = page.locator('[data-testid="place-pop"]')
  await expect(place).toContainText('you have not been here yet')
  await expect(place).toContainText('Nobody goes there now.')
  await page.locator('[data-testid="place-note-text"]').fill('Bring a lamp')
  await page.locator('[data-testid="place-note-add"]').click()
  await expect(page.locator('[data-testid="place-note"]')).toContainText('Bring a lamp')
  // No party on this map yet: the route waits for where he sets out from.
  await page.locator('[data-testid="place-route"]').click()
  await expect(page.locator('[data-testid="route-box"]')).toContainText('where you set out from')
  await svg.locator('.place-spot').first().click()
  await expect(page.locator('[data-testid="route-miles"]')).toContainText('110 miles')
  await page.locator('[data-testid="route-box"] button', { hasText: 'Clear' }).click()
  await page.locator('.region-tools button').first().click()
  // The party's marker stands at Highspire: it keeps its size when he zooms in, and a click on it opens the city.
  await tool('write_map', { id: 'greenmoor', party: { x: 300, y: 200 } })
  const pin = svg.locator('.party-pin')
  const tall = (await pin.boundingBox())!.height
  expect(tall).toBeLessThan(40)
  await pin.hover()
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -100)
  await expect.poll(async () => svg.getAttribute('viewBox')).not.toMatch(/^0 0 1000 /)
  expect(Math.abs((await pin.boundingBox())!.height - tall)).toBeLessThan(2)
  await pin.click()
  await expect(place).toContainText('Highspire')
  await page.locator('[data-testid="place-lore"]').click()
  await expect(page.locator('[data-testid="lore-page"]')).toContainText('white city')

  // Lore hints ride along with the player's message.
  const { hookUrl, token } = JSON.parse(await readFile(path.join(tmp, 'mcp-info.json'), 'utf8'))
  const res = await fetch(hookUrl, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt: 'We sail for Holm.', session_id: 'e2e' })
  })
  const ctx = ((await res.json()) as { hookSpecificOutput: { additionalContext: string } }).hookSpecificOutput.additionalContext
  expect(ctx).toContain('This campaign is set in Testmere')
  expect(ctx).toContain('Holm → read_lore "greenmoor/holm"')
})
