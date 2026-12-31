import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, readFile, writeFile, rm, access } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')
const CELL = 64
const MARGIN = 28

let tmp: string
let campaign: string
let app: ElectronApplication
let page: Page
let client: Client | null = null

async function mcpInfo(): Promise<{ url: string; token: string; hookUrl: string }> {
  const file = path.join(tmp, 'mcp-info.json')
  for (let i = 0; i < 100; i++) {
    try {
      return JSON.parse(await readFile(file, 'utf8'))
    } catch {
      await new Promise((r) => setTimeout(r, 100))
    }
  }
  throw new Error('MCP info file never appeared')
}

async function gm(): Promise<Client> {
  if (client) return client
  const { url, token } = await mcpInfo()
  client = new Client({ name: 'e2e', version: '0' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } })
  )
  return client
}

type ToolReply = { isError?: boolean; content: { type: string; text?: string; data?: string }[] }

/** Call a GM tool. Like the real GM, a line the continuity check holds back is checked and sent again once. */
async function tool(name: string, args: Record<string, unknown> = {}) {
  const once = async (): Promise<ToolReply> => (await (await gm()).callTool({ name, arguments: args })) as ToolReply
  const r = await once()
  const held = r.content.some((c) => c.text?.startsWith('NOT SHOWN YET'))
  return held ? once() : r
}

import type { TableState } from '../../src/shared/ipc'

const tableState = (p: Page): Promise<TableState> =>
  p.evaluate(() => (globalThis as unknown as { tabletop: { getState(): Promise<TableState> } }).tabletop.getState())

const token = (p: Page, id: string) => p.locator(`[data-testid="token-list"] li[data-token-id="${id}"]`)

/** Screen position of the centre of a square, from the map's published view transform. */
async function squareOnScreen(p: Page, ref: string): Promise<{ x: number; y: number }> {
  const m = /^([A-Z]+)(\d+)$/.exec(ref)!
  const col = m[1].split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1
  const row = Number(m[2]) - 1
  const host = p.locator('[data-testid="map-canvas"]')
  await expect(host).toHaveAttribute('data-world', /,/)
  const [wx, wy, s] = (await host.getAttribute('data-world'))!.split(',').map(Number)
  const box = (await host.boundingBox())!
  return {
    x: box.x + wx + (MARGIN + col * CELL + CELL / 2) * s,
    y: box.y + wy + (MARGIN + row * CELL + CELL / 2) * s
  }
}

async function drag(p: Page, from: string, to: string): Promise<void> {
  const a = await squareOnScreen(p, from)
  const b = await squareOnScreen(p, to)
  await p.mouse.move(a.x, a.y)
  await p.mouse.down()
  for (let i = 1; i <= 8; i++) await p.mouse.move(a.x + ((b.x - a.x) * i) / 8, a.y + ((b.y - a.y) * i) / 8)
  await p.mouse.up()
}

async function clickSquare(p: Page, ref: string): Promise<void> {
  const a = await squareOnScreen(p, ref)
  await p.mouse.click(a.x, a.y)
}

async function events(): Promise<string[]> {
  try {
    return (await readFile(path.join(campaign, 'logs', 'events.jsonl'), 'utf8'))
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l).text)
  } catch {
    return []
  }
}

test.beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-'))
  campaign = path.join(tmp, 'Solo Tabletop', 'Campaigns', 'E2E Campaign')
  await cp(TEMPLATE, campaign, { recursive: true })
  const fakeClaude = path.join(ROOT, 'tests/e2e/fake-claude.js')
  app = await electron.launch({
    args: [ROOT, ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      ANTHROPIC_API_KEY: 'should-be-stripped',
      TABLETOP_TEST_USER_DATA: path.join(tmp, 'userData'),
      TABLETOP_TEST_CAMPAIGN_DIR: campaign,
      TABLETOP_TEST_MCP_INFO_FILE: path.join(tmp, 'mcp-info.json'),
      // Run the fake CLI with the same Node that runs the tests.
      TABLETOP_TEST_CLAUDE_BIN: process.execPath,
      TABLETOP_TEST_CLAUDE_ARGS: JSON.stringify([fakeClaude]),
      TABLETOP_RULES_DIR: path.join(ROOT, 'tests/unit/fixtures/rules')
    }
  })
  page = await app.firstWindow()
  await expect(token(page, 'hero')).toHaveAttribute('data-cell', 'J10')
})

test.afterEach(async () => {
  await client?.close()
  client = null
  await app?.close()
  await rm(tmp, { recursive: true, force: true })
})

test('shows the demo map and writes .mcp.json and the launch settings with the hook', async () => {
  await expect(page.locator('.campaign')).toHaveText('Test Campaign')
  await expect(page.locator('canvas').first()).toBeVisible()
  const mcpJson = JSON.parse(await readFile(path.join(campaign, '.mcp.json'), 'utf8'))
  expect(mcpJson.mcpServers.tabletop.headers.Authorization).toBe('Bearer ${TABLETOP_MCP_TOKEN}')
  const settingsFile = path.join(tmp, 'userData', 'run', 'claude-settings.json')
  await access(settingsFile)
  const s = JSON.parse(await readFile(settingsFile, 'utf8'))
  const { hookUrl, token: secret } = await mcpInfo()
  expect(s.hooks.UserPromptSubmit[0].hooks[0].url).toBe(hookUrl)
  expect(JSON.stringify(s)).not.toContain(secret)
})

test('the console runs the CLI in the campaign folder with the right environment', async () => {
  const term = page.locator('[data-testid="terminal"]')
  await expect(term).toContainText('FAKE-CLAUDE ready url=true token=true apikey=false', { timeout: 15000 })
  await expect(term).toContainText(`E2E Campaign`)
  await term.locator('.xterm-helper-textarea').focus()
  await page.keyboard.type('hi')
  await expect(term).toContainText('echo:h')
})

test('move_token via MCP moves the token on screen', async () => {
  await expect(page.locator('[data-testid="gm-status"]')).toContainText('GM not connected')
  const r = await tool('move_token', { token: 'Bandit', to: 'H8' })
  expect(r.isError).toBeFalsy()
  await expect(token(page, 'bandit-1')).toHaveAttribute('data-cell', 'H8')
  await expect(page.locator('[data-testid="gm-status"]')).toContainText('GM connected')
})

test('dragging your token moves it and tells the GM; dragging a GM token does nothing', async () => {
  await drag(page, 'J10', 'M10')
  await expect(token(page, 'hero')).toHaveAttribute('data-cell', 'M10')
  const scene = JSON.parse(await readFile(path.join(campaign, 'scenes', 'tavern.json'), 'utf8'))
  expect(scene.tokens.find((t: { id: string }) => t.id === 'hero').cell).toBe('M10')
  await expect.poll(events).toContain('The player moved Hero from J10 to M10 (15 ft).')

  await drag(page, 'K10', 'K12')
  await page.waitForTimeout(500)
  await expect(token(page, 'mira')).toHaveAttribute('data-cell', 'K10')
  expect(await events()).toHaveLength(1)

  // The GM hears about it with the player's next message.
  const { hookUrl, token: secret } = await mcpInfo()
  const res = await fetch(hookUrl, { method: 'POST', headers: { authorization: `Bearer ${secret}` }, body: '{}' })
  const body = (await res.json()) as { hookSpecificOutput: { additionalContext: string } }
  expect(body.hookSpecificOutput.additionalContext).toContain('The player moved Hero from J10 to M10 (15 ft).')
})

test('hidden tokens are not sent to the window until revealed', async () => {
  const state = await tableState(page)
  expect(JSON.stringify(state)).not.toContain('Bandit Captain')
  await expect(token(page, 'captain')).toHaveCount(0)
  await tool('set_token_hidden', { token: 'captain', hidden: false })
  await expect(token(page, 'captain')).toHaveAttribute('data-cell', 'Q5')
})

test('the dice tray throws 3D dice and the result shown matches the log', async () => {
  await page.getByTestId('dice-reason').fill('Perception')
  await page.getByTestId('roll-d20').click()
  const overlay = page.getByTestId('dice-overlay')
  await expect(overlay).toHaveAttribute('data-state', 'rolling')
  const entry = page.getByTestId('roll-entry').first()
  await expect(entry).toBeAttached({ timeout: 15000 })
  const shownTotal = Number(await entry.getAttribute('data-total'))
  const log = (await readFile(path.join(campaign, 'logs', 'dice.jsonl'), 'utf8')).trim().split('\n').map((l) => JSON.parse(l))
  expect(log).toHaveLength(1)
  expect(log[0]).toMatchObject({ who: 'player', formula: '1d20', reason: 'Perception', total: shownTotal })
  // The 3D view's own reading of the settled die agrees with the physics.
  expect(await overlay.getAttribute('data-last-values')).toBe(String(shownTotal))
  expect(await overlay.getAttribute('data-expected-values')).toBe(String(shownTotal))
  await expect.poll(events).toContain(`The player rolled 1d20 for Perception: 1d20 [${shownTotal}] = ${shownTotal}.`)

  // With the animation off, results show at once; the physics still decides.
  await page.getByTestId('dice-animate').uncheck()
  await page.getByTestId('dice-formula').fill('2d6+3')
  await page.getByTestId('dice-roll').click()
  await expect(page.getByTestId('roll-entry')).toHaveCount(2)
})

test('planning a path with the ruler and "Move along path" walks the token', async () => {
  await clickSquare(page, 'J10')
  await expect(token(page, 'hero')).toHaveAttribute('data-selected', 'true')
  await page.getByTestId('ruler-button').click()
  await clickSquare(page, 'J8')
  await clickSquare(page, 'M8')
  await expect(page.getByTestId('ruler-total')).toContainText('25 ft')
  await page.getByTestId('move-along-path').click()
  await expect(token(page, 'hero')).toHaveAttribute('data-cell', 'M8')
  await expect.poll(events).toContain('The player moved Hero 25 ft along a path from J10 to M8 (via J8).')
})

test('look_at_table returns a screenshot', async () => {
  await expect(page.locator('canvas').first()).toBeVisible()
  await page.waitForTimeout(500)
  const r = await tool('look_at_table')
  const img = r.content.find((c) => c.type === 'image')
  expect(img?.data?.length).toBeGreaterThan(1000)
  await access(path.join(campaign, 'last-look.png'))
})

test('editing the scene file on disk updates the map and tokens', async () => {
  const file = path.join(campaign, 'scenes', 'tavern.json')
  const scene = JSON.parse(await readFile(file, 'utf8'))
  scene.tokens.find((t: { id: string }) => t.id === 'hero').cell = 'E12'
  scene.map.push({ type: 'circle', center: 'C14', radius: 1, kind: 'water' })
  await writeFile(file, JSON.stringify(scene, null, 2))
  await expect(token(page, 'hero')).toHaveAttribute('data-cell', 'E12')
  await expect.poll(async () => (await tableState(page)).scene?.map.length).toBe(scene.map.length)
  await writeFile(file, '{ broken')
  await expect(page.getByTestId('scene-error')).toContainText('not valid JSON')
  await expect(token(page, 'hero')).toHaveAttribute('data-cell', 'E12')
})

test('a fight: the turn strip and action bar show, Dash gives more squares, and End my turn tells the GM', async () => {
  await tool('initiative_start', { entries: [{ token: 'hero', init: 15 }, { token: 'Bandit', init: 12 }] })
  const faces = page.getByTestId('strip-face')
  await expect(faces).toHaveCount(2)
  await expect(faces.first()).toHaveClass(/now/)
  const squares = async (): Promise<number> => ((await page.getByTestId('move-range').getAttribute('data-cells')) ?? '').split(',').length
  await expect(page.getByTestId('move-left')).toContainText('30 of 30 ft left')
  const walk = await squares()
  await page.getByTestId('move-dash').click()
  await expect(page.getByTestId('move-left')).toContainText('60 of 60 ft left')
  await expect.poll(squares).toBeGreaterThan(walk)
  await page.getByTestId('end-turn').click()
  await expect(faces.nth(1)).toHaveClass(/now/)
  // The GM's console gets it as the player's own words, so the GM carries on without him typing.
  await expect(page.getByTestId('terminal')).toContainText("I end Hero's turn.")
  // The GM also gets the Bandit's sight report after it.
  const turnLine = "The player pressed Next turn, ending Hero's turn. Now it's Bandit's turn."
  await expect.poll(async () => (await events()).some((e) => e.startsWith(turnLine))).toBe(true)
})

test('walking out of a foe\'s reach asks first; Stay stays, Go anyway stops for the blow and tells the GM, and a Disengage walks on', async () => {
  await tool('move_token', { token: 'Bandit', to: 'I9' })
  await tool('initiative_start', { entries: [{ token: 'hero', init: 15 }, { token: 'Bandit', init: 12 }] })
  await expect(page.getByTestId('action-bar')).toBeVisible()
  // The map fits itself again round the action bar.
  const world = (): Promise<string | null> => page.getByTestId('map-canvas').getAttribute('data-world')
  await expect.poll(async () => { const was = await world(); await page.waitForTimeout(200); return was === (await world()) }).toBe(true)
  await drag(page, 'J10', 'F10')
  await expect(page.getByTestId('passing-ask')).toContainText('leaves the reach of Bandit: it may strike')
  await page.getByTestId('passing-stay').click()
  await expect(token(page, 'hero')).toHaveAttribute('data-cell', 'J10')
  await drag(page, 'J10', 'F10')
  await page.getByTestId('passing-go').click()
  await expect(token(page, 'hero')).toHaveAttribute('data-cell', 'H10')
  await expect(page.getByTestId('terminal')).toContainText('Hero moves on towards F10')
  await expect.poll(async () => (await events()).some((e) => /stands at H10, where Bandit may strike/.test(e))).toBe(true)
  await tool('initiative_next')
  await tool('initiative_next')
  await drag(page, 'H10', 'F10')
  await page.getByTestId('passing-safe').click()
  await expect(token(page, 'hero')).toHaveAttribute('data-cell', 'F10')
  await expect(page.getByTestId('passing-ask')).toHaveCount(0)
})

// ---------------------------------------------------------------- Phase 3

const tableLogLines = async (): Promise<string[]> => {
  try {
    return (await readFile(path.join(campaign, 'logs', 'table-log.jsonl'), 'utf8'))
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l).text)
  } catch {
    return []
  }
}

test('a five-step play_sequence plays on screen one step at a time, in order', async () => {
  // Record when each cue reaches the window.
  await page.evaluate(() => {
    const w = globalThis as unknown as { cues: { kind: string; t: number }[]; tabletop: { stage: { onCue(cb: (c: { kind: string }) => void): void } } }
    w.cues = []
    w.tabletop.stage.onCue((c) => w.cues.push({ kind: c.kind, t: performance.now() }))
  })
  await tool('initiative_start', { entries: [{ token: 'Bandit', init: 15 }, { token: 'hero', init: 12 }] })
  const run = tool('play_sequence', {
    steps: [
      { type: 'say', text: 'The bandit kicks over his stool.' },
      { type: 'move', token: 'Bandit', to: 'I9' },
      { type: 'roll', formula: '1d20+3', reason: 'Bandit attacks Hero' },
      { type: 'hp', token: 'Hero', change: -5, damage_type: 'slashing' },
      { type: 'next_turn' }
    ]
  })
  await expect(page.getByTestId('stage-bar')).toBeVisible()
  await expect(page.getByTestId('narration')).toContainText('kicks over his stool')
  const r = await run
  expect(r.isError).toBeFalsy()
  const text = r.content.map((c) => c.text).join('\n')
  expect(text).toMatch(/3\. Rolled \(Bandit attacks Hero\): 1d20 \[\d+\] \+ 3 = \d+/)
  const cues = await page.evaluate(() => (globalThis as unknown as { cues: { kind: string; t: number }[] }).cues)
  expect(cues.map((c) => c.kind)).toEqual(['say', 'move', 'hp', 'turn'])
  // Each step started only after the one before had finished (plus the pause).
  for (let i = 1; i < cues.length; i++) expect(cues[i].t - cues[i - 1].t).toBeGreaterThan(500)
  const log = await tableLogLines()
  expect(log[0]).toBe('The bandit kicks over his stool.')
  expect(log[1]).toBe('Bandit moves H6 → I9 (15 ft).')
  expect(log[2]).toMatch(/^Bandit attacks Hero: /)
  expect(log[3]).toBe('Hero takes 5 slashing damage (23/28 HP).')
  expect(log[4]).toBe("Hero's turn.")
  await expect(page.getByTestId('stage-bar')).toBeHidden()
  await expect(token(page, 'bandit-1')).toHaveAttribute('data-cell', 'I9')
  // The Log tab shows the same lines in the same order.
  await page.getByTestId('view-log').click()
  await expect(page.getByTestId('log-line')).toHaveCount(5)
  await expect(page.getByTestId('log-line').nth(1)).toContainText('Bandit moves H6 → I9')
})

test("the GM's battlemap steps wait while the player is on another tab, and play when he comes back", async () => {
  await page.evaluate(() => {
    const w = globalThis as unknown as { cues: string[]; tabletop: { stage: { onCue(cb: (c: { kind: string }) => void): void } } }
    w.cues = []
    w.tabletop.stage.onCue((c) => w.cues.push(c.kind))
  })
  await page.getByTestId('view-journal').click()
  const run = tool('play_sequence', {
    steps: [
      { type: 'say', text: 'The bandit spits on the floor.' },
      { type: 'move', token: 'Bandit', to: 'I9' },
      { type: 'say', text: 'He grins.' }
    ]
  })
  // The narration plays on the Journal tab; the move waits, and the Table tab glows.
  await expect(page.getByTestId('narration-show')).toContainText('spits on the floor')
  await expect(page.getByTestId('turn-waiting')).toBeVisible()
  await expect(page.getByTestId('view-map')).toHaveClass(/turn-waiting/)
  await page.waitForTimeout(1500)
  expect(await page.evaluate(() => (globalThis as unknown as { cues: string[] }).cues)).toEqual(['say'])
  await expect(page.getByTestId('view-journal')).toHaveAttribute('aria-selected', 'true')
  expect(await tableLogLines()).not.toContain('Bandit moves H6 → I9 (15 ft).')
  // Back to the Table: the turn goes on, with its animation.
  await page.getByTestId('view-map').click()
  const r = await run
  expect(r.isError).toBeFalsy()
  expect(await page.evaluate(() => (globalThis as unknown as { cues: string[] }).cues)).toEqual(['say', 'move', 'say'])
  await expect(page.getByTestId('turn-waiting')).toHaveCount(0)
  await expect(token(page, 'bandit-1')).toHaveAttribute('data-cell', 'I9')
})

test("The player's tokens are locked while the GM's steps play, and unlock afterwards", async () => {
  const run = tool('play_sequence', {
    steps: [
      { type: 'say', text: 'A long, slow silence falls over the common room while everyone waits to see who moves first.' },
      { type: 'say', text: 'Then the shutters bang open in the wind and every head turns towards the noise.' }
    ]
  })
  await expect(page.getByTestId('stage-bar')).toBeVisible()
  await drag(page, 'J10', 'M10')
  await expect(page.getByTestId('toast')).toContainText("GM's turn")
  await expect(token(page, 'hero')).toHaveAttribute('data-cell', 'J10')
  await run
  await expect(page.getByTestId('stage-bar')).toBeHidden()
  await drag(page, 'J10', 'M10')
  await expect(token(page, 'hero')).toHaveAttribute('data-cell', 'M10')
})

test('Skip finishes the sequence at once and the files are right', async () => {
  const t0 = Date.now()
  const run = tool('play_sequence', {
    steps: [
      { type: 'say', text: 'The bandits spread out across the room, slowly, one table at a time, eyes on your purse.' },
      { type: 'move', token: 'Bandit', to: 'H11' },
      { type: 'move', token: 'Bandit 2', to: 'L11' },
      { type: 'say', text: 'They grin at each other, as if this is the best evening they have had all month long.' },
      { type: 'hp', token: 'Mira', change: -3 }
    ]
  })
  await expect(page.getByTestId('stage-bar')).toBeVisible()
  await page.getByTestId('stage-skip').click()
  const r = await run
  expect(r.isError).toBeFalsy()
  expect(Date.now() - t0).toBeLessThan(5000)
  await expect(page.getByTestId('stage-bar')).toBeHidden()
  const scene = JSON.parse(await readFile(path.join(campaign, 'scenes', 'tavern.json'), 'utf8'))
  const cell = (id: string): string => scene.tokens.find((t: { id: string }) => t.id === id).cell
  expect([cell('bandit-1'), cell('bandit-2')]).toEqual(['H11', 'L11'])
  expect(JSON.parse(await readFile(path.join(campaign, 'sheets', 'mira.json'), 'utf8')).hp.current).toBe(13)
  expect(await tableLogLines()).toHaveLength(5)
})

test('journal: the GM writes a tab, the player edits it and ticks a box, and the GM hears about it', async () => {
  await tool('write_journal_tab', { title: 'Rumours', group: 'Notes', content: '## Docks\n\n- [ ] Visit the ghost ship\n' })
  await page.getByTestId('view-journal').click()
  const tab = page.locator('[data-testid="journal-tab"][data-tab-id="rumours"]')
  await expect(tab).toBeVisible()
  await tab.click()
  await expect(page.getByTestId('journal-title')).toHaveText('Rumours')
  // Tick the checkbox on the page.
  await page.locator('[data-testid="markdown"] input.task').first().click()
  await expect.poll(() => readFile(path.join(campaign, 'journal', 'rumours.md'), 'utf8')).toContain('- [x] Visit the ghost ship')
  // Like the player, wait until the window has the ticked page before pressing Edit (otherwise it rightly asks about a change).
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const n = await (globalThis as unknown as { tabletop: { notes: { get(): Promise<{ journal: { id: string; body: string }[] }> } } }).tabletop.notes.get()
        return n.journal.find((t) => t.id === 'rumours')?.body ?? ''
      })
    )
    .toContain('- [x] Visit the ghost ship')
  // Edit the text.
  await page.getByTestId('journal-edit').click()
  const editor = page.getByTestId('journal-editor')
  await expect(editor).toHaveValue(/- \[x\] Visit the ghost ship/)
  await editor.fill((await editor.inputValue()) + '\nThe harbourmaster is lying.\n')
  await page.getByTestId('journal-save').click()
  await expect.poll(() => readFile(path.join(campaign, 'journal', 'rumours.md'), 'utf8')).toContain('The harbourmaster is lying.')
  await expect(page.getByTestId('markdown')).toContainText('The harbourmaster is lying.')
  await expect.poll(events).toContain('The player ticked "Visit the ghost ship" in "Rumours".')
  await expect.poll(events).toContain('The player edited "Rumours": added "The harbourmaster is lying.".')
  const { hookUrl, token: secret } = await mcpInfo()
  const res = await fetch(hookUrl, { method: 'POST', headers: { authorization: `Bearer ${secret}` }, body: '{}' })
  const body = (await res.json()) as { hookSpecificOutput: { additionalContext: string } }
  expect(body.hookSpecificOutput.additionalContext).toContain('The player ticked "Visit the ghost ship"')
})

test('journal: a GM change while the player is editing asks before anything is lost', async () => {
  await page.getByTestId('view-journal').click()
  await page.locator('[data-testid="journal-tab"][data-tab-id="quests"]').click()
  await page.getByTestId('journal-edit').click()
  await page.getByTestId('journal-editor').fill('My own version.')
  await tool('write_journal_tab', { id: 'quests', mode: 'append', content: '- [ ] A new quest from the GM' })
  await expect(page.getByTestId('journal-conflict')).toBeVisible()
  await page.getByTestId('conflict-keep').click()
  await expect.poll(() => readFile(path.join(campaign, 'journal', 'quests.md'), 'utf8')).toContain('My own version.')
})

test('journal: a group folds away showing its page count, stays folded, and search still finds its pages', async () => {
  await tool('write_journal_tab', { title: 'Session 1', group: 'Ledger', content: 'The first night.' })
  await tool('write_journal_tab', { title: 'Session 2', group: 'Ledger', content: 'The second night.' })
  await page.getByTestId('view-journal').click()
  const group = page.locator('[data-testid="journal-group"][data-group="Ledger"]')
  const first = page.locator('[data-testid="journal-tab"][data-tab-id="session-1"]')
  await expect(group).toContainText('2')
  await expect(first).toBeVisible()
  await group.click()
  await expect(group).toHaveAttribute('aria-expanded', 'false')
  await expect(first).toHaveCount(0)
  await page.getByTestId('view-log').click()
  await page.getByTestId('view-journal').click()
  await expect(first).toHaveCount(0)
  await page.getByTestId('journal-search').fill('second night')
  await expect(page.locator('[data-testid="journal-tab"][data-tab-id="session-2"]')).toBeVisible()
  await page.getByTestId('journal-search').fill('')
  await expect(first).toHaveCount(0)
  await group.click()
  await expect(first).toBeVisible()
})

test('clicking a token shows its name, description and injuries; companions show health bars', async () => {
  // The bandit: only injury marks, never its HP.
  await tool('update_token', { token: 'bandit-1', hp_change: -6 })
  await expect(token(page, 'bandit-1')).toHaveAttribute('data-injury', 'bloodied')
  await expect(token(page, 'bandit-1')).toHaveAttribute('data-hp', '')
  await clickSquare(page, 'H6')
  const peek = page.getByTestId('token-peek')
  await expect(peek).toHaveAttribute('data-token-id', 'bandit-1')
  await expect(peek.getByTestId('peek-description')).toContainText('patched leather jerkin')
  await expect(peek.getByTestId('peek-injury')).toHaveText('Bloodied')
  await expect(peek.getByTestId('peek-hp')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(peek).toBeHidden()
  // A token with no description and no card still opens, with its name.
  await tool('update_token', { token: 'bandit-2', hp_change: -11, description: '' })
  await expect(token(page, 'bandit-2')).toHaveAttribute('data-injury', 'down')
  await clickSquare(page, 'L6')
  await expect(peek).toHaveAttribute('data-token-id', 'bandit-2')
  await expect(peek.getByTestId('peek-injury')).toHaveText('Down')
  await page.keyboard.press('Escape')
  // The GM gives a description later.
  await tool('update_token', { token: 'bandit-2', description: 'Slumped against the bar, not moving.' })
  await clickSquare(page, 'L6')
  await expect(peek.getByTestId('peek-description')).toContainText('not moving')
  await page.keyboard.press('Escape')
  // Mira is a companion: the player sees her HP bar on the map and in the side panel.
  await tool('update_token', { token: 'mira', hp_change: -5 })
  const bar = page.locator('[data-testid="companion-bar"][data-sheet-id="mira"]')
  await expect(bar).toBeVisible()
  const hp = await bar.getAttribute('data-hp')
  expect(hp).toMatch(/^\d+\/\d+$/)
  await expect(token(page, 'mira')).toHaveAttribute('data-hp', hp!)
  await expect(token(page, 'mira')).toHaveAttribute('data-injury', /hurt|bloodied|badly/)
  // The Companions panel stays in its box above the next panel, and a long list scrolls instead of spilling over.
  const panel = page.getByTestId('companion-bars')
  const staysAboveNext = async (): Promise<void> => {
    const own = (await panel.boundingBox())!
    const next = (await panel.locator('xpath=following-sibling::*[1]').boundingBox())!
    expect(own.y + own.height).toBeLessThanOrEqual(next.y + 0.5)
  }
  await staysAboveNext()
  const extra = ['Berno', 'Groth', 'Ilsa', 'Tamsin', 'Oswin', 'Pell']
  for (const name of extra) await tool('update_sheet', { create: { id: `e2e-${name.toLowerCase()}`, name, kind: 'companion', hp: { current: 90, max: 90 } } })
  await expect(page.getByTestId('companion-bar')).toHaveCount(7)
  const list = page.getByTestId('companion-list')
  expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  await staysAboveNext()
  for (const name of extra) await rm(path.join(campaign, 'sheets', `e2e-${name.toLowerCase()}.json`))
  await expect(page.getByTestId('companion-bar')).toHaveCount(1)
  await bar.click()
  await expect(page.getByTestId('view-sheets')).toHaveClass(/active/)
})

test('NPCs: hidden cards stay out of the window until revealed; clicking a linked token opens its card', async () => {
  const notes = await page.evaluate(() => (globalThis as unknown as { tabletop: { notes: { get(): Promise<unknown> } } }).tabletop.notes.get())
  expect(JSON.stringify(notes)).not.toContain('Vessa')
  await page.getByTestId('view-npcs').click()
  await expect(page.getByTestId('npc-card')).toHaveCount(3)
  await tool('reveal_npc', { id: 'bandit-captain' })
  await expect(page.locator('[data-testid="npc-card"][data-card-id="bandit-captain"]')).toBeVisible()
  await expect(page.getByTestId('view-npcs')).toContainText('1')
  // Back to the map: click Mira's token.
  await page.getByTestId('view-map').click()
  await expect(token(page, 'mira')).toHaveAttribute('data-npc', 'mira')
  await clickSquare(page, 'K10')
  // A short summary pops up by the token first; its button opens the full card.
  const peek = page.getByTestId('token-peek')
  await expect(peek).toHaveAttribute('data-card-id', 'mira')
  await expect(peek).toContainText('half-elf scout')
  await page.keyboard.press('Escape')
  await expect(peek).toBeHidden()
  await clickSquare(page, 'K10')
  await page.getByTestId('npc-peek-open').click()
  await expect(page.getByTestId('npc-detail')).toHaveAttribute('data-card-id', 'mira')
  // The Notes tab: the player adds a note, the GM adds one, the player edits the GM's.
  await page.getByTestId('npc-tab-notes').click()
  await expect(page.getByTestId('npc-note')).toHaveCount(1)
  await page.getByTestId('npc-note-input').fill('Owes Dellan a favour. Ask why.')
  await page.getByTestId('npc-note-add').click()
  await expect(page.getByTestId('npc-note')).toHaveCount(2)
  await expect.poll(() => readFile(path.join(campaign, 'npcs', 'mira.md'), 'utf8')).toContain('- **The player:** Owes Dellan a favour. Ask why.')
  await expect.poll(events).toContain(`The player added a note: "Owes Dellan a favour. Ask why." on Mira's NPC card.`)
  await tool('npc_notes', { npc: 'mira', action: 'add', text: 'Fears deep water' })
  await expect(page.getByTestId('npc-note')).toHaveCount(3)
  await expect(page.getByTestId('npc-note').nth(2)).toContainText('GM')
  await page.getByTestId('npc-note').nth(2).getByTestId('npc-note-edit-btn').click()
  await page.getByTestId('npc-note-edit').fill('Fears the sea')
  await page.getByTestId('npc-note-edit').press('Enter')
  await expect(page.getByTestId('npc-note').nth(2)).toContainText('Fears the sea')
  const list = await tool('npc_notes', { npc: 'mira', action: 'list' })
  expect(list.content[0].text).toContain('3. [The player] Fears the sea')
})

type SheetLite = { id: string; hp: { current: number; max?: number }; resources: { id: string; current: number }[]; concentration?: string | null; conditions?: string[] }
const sheetState = (p: Page): Promise<{ sheets: SheetLite[] }> =>
  p.evaluate(() => (globalThis as unknown as { tabletop: { sheets: { get(): Promise<{ sheets: SheetLite[] }> } } }).tabletop.sheets.get())
const heroFile = async (): Promise<SheetLite> => JSON.parse(await readFile(path.join(campaign, 'sheets', 'hero.json'), 'utf8'))
const res = (s: SheetLite, id: string): number => s.resources.find((r) => r.id === id)!.current

test('sheets: a skill click rolls it, a Longbow attack spends an arrow, Undo brings it back', async () => {
  await page.getByTestId('view-sheets').click()
  await expect(page.locator('[data-testid="sheet-list-item"]')).toHaveCount(2)
  const state = await sheetState(page)
  expect(JSON.stringify(state)).not.toContain('Vessa')
  expect(JSON.stringify(state)).not.toContain('gmNotes')
  // The hero's coins show in the header; clicking them opens Inventory, and Main again for the rest.
  await expect(page.getByTestId('sheet-purse').getByTestId('purse-gp')).toContainText('21 gp')
  await page.getByTestId('sheet-purse').click()
  await expect(page.getByTestId('sheet-tab-inventory')).toHaveAttribute('aria-selected', 'true')
  // Inventory sorts under category headings; a chip shows one category; the player can refile an item.
  await expect(page.getByTestId('inv-head-weapons')).toContainText('Weapons 3')
  await page.getByTestId('inv-cat-consumables').click()
  await expect(page.locator('.inv-table tr[data-testid^="item-"]')).toHaveCount(1)
  await page.getByTestId('inv-cat-all').click()
  await page.getByTestId('item-quiver-category').selectOption('ammunition')
  await expect(page.getByTestId('inv-head-ammunition')).toBeVisible()
  await expect.poll(events).toContainEqual(expect.stringMatching(/filed Quiver under Ammunition/))
  await page.getByTestId('item-quiver-category').selectOption('')
  await expect(page.getByTestId('inv-head-ammunition')).toHaveCount(0)
  await page.getByTestId('sheet-tab-main').click()
  await page.getByTestId('roll-skill_stealth').click()
  await expect.poll(events).toContainEqual(expect.stringMatching(/^The player rolled 1d20\+7 for Hero: Stealth: /))
  // The dice tumble over the sheet, and the result shows there once they land.
  await expect(page.getByTestId('roll-result')).toContainText('Hero: Stealth', { timeout: 15000 })
  // Heroic Inspiration stacks.
  await page.getByTestId('counter-heroic_inspiration-more').first().click()
  await expect(page.getByTestId('sheet-page').getByTestId('sheet-value-heroic_inspiration')).toHaveAttribute('data-value', '2')
  await page.getByTestId('sheet-tab-actions').click()
  await page.getByTestId('attack-longbow').click({ modifiers: ['Shift'] })
  // The longbow has an effect: the map comes to the front to pick the target, then the arrow flies and the dice roll.
  await expect(page.getByTestId('aim-banner')).toContainText('Longbow')
  await clickSquare(page, 'H6')
  await expect(page.getByTestId('aim-banner')).toHaveCount(0)
  await expect.poll(events).toContainEqual('The player aims Longbow at Bandit (H6).')
  await expect.poll(async () => res(await heroFile(), 'arrows')).toBe(19)
  await page.getByTestId('view-sheets').click()
  await page.getByTestId('sheet-tab-actions').click()
  await expect(page.getByTestId('ammo-longbow')).toContainText('19/20')
  await expect.poll(events).toContainEqual(expect.stringMatching(/^The player rolled 2d20kh1\+7 for Hero: Longbow attack with advantage/))
  await page.getByTestId('sheet-undo').click()
  await expect.poll(async () => res(await heroFile(), 'arrows')).toBe(20)
})

test(`sheets: cast Hunter's Mark from a slot, short rest with a hit die, long rest restores everything`, async () => {
  await page.getByTestId('view-sheets').click()
  await page.getByTestId('sheet-tab-spells').click()
  await page.getByTestId('cast-hunters-mark').click()
  await page.getByTestId('cast-slots-1').click()
  // Hunter's Mark has an effect; skip it this time (the spell is still cast).
  await page.getByTestId('aim-skip').click()
  await expect.poll(async () => (await heroFile()).concentration).toBe(`Hunter's Mark`)
  await page.getByTestId('view-sheets').click()
  expect(res(await heroFile(), 'slots-1')).toBe(2)
  await expect(page.getByTestId('concentration').first()).toContainText(`Hunter's Mark`)
  // Take damage: the concentration save is offered.
  const sheet = page.getByTestId('sheet-page')
  await sheet.getByTestId('hp-amount').fill('12')
  await sheet.getByTestId('hp-damage').click()
  await expect(sheet.getByTestId('conc-check')).toContainText('DC 10')
  await sheet.getByTestId('conc-roll').click()
  await expect(page.getByTestId('conc-check')).toHaveCount(0)
  // The token's HP follows the sheet.
  await expect(token(page, 'hero')).toHaveAttribute('data-hp', '16/28')
  await page.getByTestId('rest-short').click()
  await page.getByTestId('rest-dice-hit-dice').fill('1')
  await page.getByTestId('rest-confirm').click()
  await expect.poll(async () => res(await heroFile(), 'hit-dice')).toBe(2)
  expect((await heroFile()).hp.current).toBeGreaterThan(16)
  await page.getByTestId('rest-long').click()
  await expect(page.getByTestId('rest-dialog')).toContainText('Level 1 spell slots back to 3')
  await page.getByTestId('rest-confirm').click()
  await expect.poll(async () => (await heroFile()).hp.current).toBe(28)
  const f = await heroFile()
  expect([res(f, 'slots-1'), res(f, 'hit-dice')]).toEqual([3, 3])
  await expect.poll(events).toContainEqual(expect.stringMatching(/^The player: Hero finishes a long rest/))
})

test('level up: the wizard takes the hero to level 4 in one change, and Undo puts it back', async () => {
  await page.getByTestId('view-sheets').click()
  await page.getByTestId('levelup-open').click()
  const dlg = page.getByTestId('levelup-dialog')
  // It doesn't cover the app: no dark cover, the GM console stays usable, Escape typed there doesn't close it,
  // and it moves by its title bar.
  await expect(dlg).toHaveAttribute('data-free', 'true')
  await expect(page.locator('.dialog-back')).toHaveCount(0)
  const con = (await page.locator('.console-pane').boundingBox())!
  await page.mouse.click(con.x + con.width - 20, con.y + con.height - 20)
  await page.keyboard.press('Escape')
  await expect(dlg).toBeVisible()
  // Wait until it has settled in its first place (it is placed, then lifted if its content is tall).
  let d0 = (await dlg.boundingBox())!
  await expect.poll(async () => {
    const b = (await dlg.boundingBox())!
    const same = b.x === d0.x && b.y === d0.y
    d0 = b
    return same
  }).toBe(true)
  await page.mouse.move(d0.x + 60, d0.y + 12)
  await page.mouse.down()
  await page.mouse.move(d0.x + 100, d0.y - 18, { steps: 6 })
  const d1 = (await dlg.boundingBox())!
  expect(Math.abs(d1.x - d0.x - 40)).toBeLessThan(3)
  expect(Math.abs(d1.y - d0.y + 30)).toBeLessThan(3)
  // Pulled down as far as it goes, its Next button is still on screen.
  await page.mouse.move(d0.x + 100, d0.y + 600, { steps: 6 })
  await page.mouse.up()
  await expect(dlg.getByTestId('levelup-next')).toBeInViewport({ ratio: 1 })
  // An old sheet: the classes are read from the subtitle and shown to check.
  await expect(dlg.getByTestId('levelup-guess')).toContainText('Ranger')
  await dlg.getByTestId('levelup-class-ranger').click()
  await dlg.getByTestId('levelup-next').click()
  await dlg.getByTestId('levelup-hp-fixed').click()
  await expect(dlg.getByTestId('levelup-hp-total')).toContainText('+8')
  await dlg.getByTestId('levelup-next').click()
  await expect(dlg).toContainText('Ability Score Improvement')
  await dlg.getByTestId('levelup-next').click()
  await dlg.getByTestId('levelup-asi-dex').click()
  await dlg.getByTestId('levelup-asi-con').click()
  await dlg.getByTestId('levelup-choice-spell').getByTestId('levelup-search').fill('Alarm')
  await dlg.getByTestId('levelup-choice-spell').getByRole('button', { name: 'Add as written' }).click()
  await dlg.getByTestId('levelup-next').click()
  await expect(dlg.getByTestId('levelup-review')).toContainText('Ranger 4 (Hunter)')
  await expect(dlg.getByTestId('levelup-review')).toContainText('Dexterity 17 → 18')
  await dlg.getByTestId('levelup-confirm').click()
  await expect(dlg).toHaveCount(0)
  await expect.poll(async () => (await heroFile()).hp.max).toBe(36)
  await expect.poll(events).toContainEqual(expect.stringMatching(/^The player used the Level up button\. Hero levelled up: Ranger 4 \(Hunter\)/))
  await page.getByTestId('sheet-undo').click()
  await expect.poll(async () => (await heroFile()).hp.max).toBe(28)
})

test(`sheets: the GM spends Mira's arrows and damages her in one sequence; her sheet is read-only for the player`, async () => {
  await page.getByTestId('view-sheets').click()
  await page.locator('[data-testid="sheet-list-item"][data-sheet-id="mira"]').click()
  await expect(page.getByTestId('sheet-page')).toHaveAttribute('data-sheet-id', 'mira')
  await expect(page.getByTestId('sheet-page')).toContainText('The GM runs this sheet')
  await expect(page.locator('[data-testid="sheet-page"] .roll-btn')).toHaveCount(0)
  await expect(page.getByTestId('sheet-page').getByTestId('hp-damage')).toHaveCount(0)
  const run = tool('play_sequence', {
    steps: [
      { type: 'say', text: 'Mira looses two arrows.' },
      { type: 'roll', sheet: 'mira', check: 'Longbow' },
      { type: 'spend', sheet: 'mira', resource: 'Arrows' },
      { type: 'hp', token: 'Mira', change: -4, damage_type: 'piercing' }
    ]
  })
  // The narration, the roll and the sheet change play on the Sheets tab; the damage on the map waits for the player.
  await expect(page.getByTestId('turn-waiting')).toBeVisible({ timeout: 20000 })
  await expect(page.getByTestId('sheet-page').getByTestId('resource-arrows')).toHaveAttribute('data-current', '18')
  await page.getByTestId('view-map').click()
  const r = await run
  expect(r.isError).toBeFalsy()
  const lines = (await tableState(page)).log.map((l) => l.text)
  const idx = (re: RegExp): number => lines.findIndex((l) => re.test(l))
  expect(idx(/^Mira looses two arrows/)).toBeGreaterThanOrEqual(0)
  expect(idx(/^Mira looses two arrows/)).toBeLessThan(idx(/^Mira: Longbow attack: 1d20/))
  expect(idx(/^Mira: Longbow attack/)).toBeLessThan(idx(/^Mira spends 1 × Arrows \(18\/20 left\)/))
  expect(idx(/^Mira spends/)).toBeLessThan(idx(/^Mira takes 4 piercing damage \(12\/16 HP\)/))
  // Back on the Table the damage plays; Mira's sheet shows the new numbers when opened again.
  await expect(token(page, 'mira')).toHaveAttribute('data-hp', '12/16')
  await page.getByTestId('view-sheets').click()
  await page.locator('[data-testid="sheet-list-item"][data-sheet-id="mira"]').click()
  await expect(page.getByTestId('sheet-page').getByTestId('resource-arrows')).toHaveAttribute('data-current', '18')
})

test('sheets: a hidden sheet is not in the window until the GM shows it', async () => {
  await page.getByTestId('view-sheets').click()
  await expect(page.locator('[data-sheet-id="bandit-captain"]')).toHaveCount(0)
  await tool('show_sheet', { sheet: 'bandit-captain' })
  await expect(page.locator('[data-testid="sheet-list-item"][data-sheet-id="bandit-captain"]')).toBeVisible()
  const s = JSON.stringify(await sheetState(page))
  expect(s).toContain('Vessa')
  expect(s).not.toContain('cellar ledger')
})

test('the quick sheet on the map: heal and damage, spend a slot, open the full sheet', async () => {
  const quick = page.getByTestId('quick-sheet')
  await expect(quick).toBeVisible()
  await quick.getByTestId('hp-amount').fill('5')
  await quick.getByTestId('hp-damage').click()
  await expect(token(page, 'hero')).toHaveAttribute('data-hp', '23/28')
  await quick.getByTestId('hp-amount').fill('2')
  await quick.getByTestId('hp-heal').click()
  await expect(token(page, 'hero')).toHaveAttribute('data-hp', '25/28')
  await quick.getByTestId('resource-slots-1-spend').click()
  await expect.poll(async () => res(await heroFile(), 'slots-1')).toBe(2)
  await quick.getByTestId('quick-open').click()
  await expect(page.getByTestId('sheet-page')).toHaveAttribute('data-sheet-id', 'hero')
})

test('every tab opens and closes cleanly, after a GM turn has filled the log', async () => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await tool('say', { text: 'The fire crackles.' })
  for (const v of ['journal', 'log', 'npcs', 'sheets', 'log', 'map', 'sheets', 'journal', 'map', 'log', 'journal']) {
    await page.getByTestId(`view-${v}`).click()
    await expect(page.getByTestId(`view-${v}`)).toHaveAttribute('aria-selected', 'true')
  }
  await expect(page.getByTestId('journal-view')).toBeVisible()
  await page.getByTestId('view-map').click()
  await expect(page.getByTestId('map-canvas')).toBeVisible()
  expect(errors).toEqual([])
})

test('narration shows on every tab, stacks up, stays after the turn, and waits for Continue on the Click pace', async () => {
  await page.getByTestId('settings-button').click()
  await page.getByTestId('settings-table').click()
  await page.getByTestId('set-pace').getByText('Click to continue').click()
  await page.keyboard.press('Escape')
  await page.getByTestId('view-journal').click()
  const run = tool('play_sequence', {
    steps: [
      { type: 'say', text: 'Rain hammers the shutters.' },
      { type: 'say', speaker: 'Mira', text: 'We should go.' }
    ]
  })
  // Over a page it is a small tag, and Space opens it before it skips past words he hasn't seen.
  await expect(page.getByTestId('narration-show')).toContainText('waiting for you')
  await expect(page.getByTestId('narration-panel')).toHaveCount(0)
  await page.evaluate(() => (globalThis as unknown as { document: { activeElement: { blur(): void } } }).document.activeElement.blur())
  await page.keyboard.press('Space')
  await expect(page.getByTestId('narration')).toContainText('Rain hammers the shutters.')
  await expect(page.getByTestId('narration-continue')).toBeVisible()
  // It waits for the player, however long he takes.
  await page.waitForTimeout(2500)
  await expect(page.getByTestId('narration-line')).toHaveCount(1)
  await page.getByTestId('narration-continue').click()
  await expect(page.getByTestId('narration-line')).toHaveCount(2)
  await expect(page.getByTestId('narration')).toContainText('Mira “We should go.”')
  await page.getByTestId('narration-continue').click()
  expect((await run).isError).toBeFalsy()
  // Still on the journal, and the lines stay after the GM's turn.
  await expect(page.getByTestId('view-journal')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('stage-bar')).toBeHidden()
  await page.waitForTimeout(4500)
  await expect(page.getByTestId('narration-line')).toHaveCount(2)
  await page.getByTestId('narration-hide').click()
  await expect(page.getByTestId('narration-show')).toBeVisible()
  await page.getByTestId('narration-show').click()
  await expect(page.getByTestId('narration-line')).toHaveCount(2)
})

// ---------------------------------------------------------------- Phase 5

const logLines = async (): Promise<string[]> => (await tableState(page)).log.map((l) => l.text)

test('the GM makes a simple token and a pixel token; both appear on the map with a preview', async () => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const r = await tool('make_svg_token', { id: 'bandit-look', shape: 'shield', color: 'crimson', glyph: 'dagger', side: 'enemy', token: 'bandit-1' })
  expect(r.isError).toBeFalsy()
  expect(r.content.some((c) => c.type === 'image' && (c.data?.length ?? 0) > 100)).toBe(true)
  // Every token wears a sprite: the GM's disc picture carries over as the automatic sprite's badge.
  await expect(token(page, 'bandit-1')).toHaveAttribute('data-art', /^auto-/)
  const b1 = (await tableState(page)).art[(await token(page, 'bandit-1').getAttribute('data-art'))!]
  expect(b1).toMatchObject({ kind: 'creature', badge: 'dagger' })
  const row = 'aaaaaaaaaaaaaaaa'
  const p = await tool('make_pixel_token', { id: 'slime', palette: { a: '#5aa83a', b: '#d8ff8a' }, frames: [Array(16).fill(row), [...Array(15).fill(row), 'bbbbbbbbbbbbbbbb']], token: 'bandit-2', outline: true })
  expect(p.isError).toBeFalsy()
  expect(p.content.some((c) => c.type === 'image')).toBe(true)
  await expect(token(page, 'bandit-2')).toHaveAttribute('data-art', 'slime')
  const s = await tableState(page)
  expect(Object.keys(s.art).sort()).toEqual(expect.arrayContaining(['slime']))
  // A hidden token's picture never reaches the window.
  expect(Object.keys(s.art)).not.toContain('ogre-brute')
  await tool('make_svg_token', { monster: 'Ghoul', token: 'barkeep' })
  await expect(token(page, 'barkeep')).toHaveAttribute('data-art', /^auto-/)
  expect(errors).toEqual([])
})

test('a sequence with a move, an arrow, a roll and damage plays in that order', async () => {
  const before = (await logLines()).length
  const r = await tool('play_sequence', {
    steps: [
      { type: 'move', token: 'Mira', to: 'K9' },
      { type: 'effect', preset: 'arrow', from: 'Mira', to: 'bandit-1' },
      { type: 'roll', formula: '1d20+4', reason: 'Mira shoots the bandit' },
      { type: 'hp', token: 'bandit-1', change: -3 }
    ]
  })
  expect(r.isError).toBeFalsy()
  const lines = (await logLines()).slice(before)
  expect(lines[0]).toMatch(/^Mira moves K10 → K9/)
  expect(lines[1]).toBe("Mira's arrow flies toward Bandit.")
  expect(lines[2]).toMatch(/^Mira shoots the bandit: /)
})

test('the Effects switch turns animations off; the steps are still logged', async () => {
  await page.getByTestId('settings-button').click()
  await page.getByTestId('settings-table').click()
  await page.getByTestId('set-effects').getByText('Off').click()
  await page.keyboard.press('Escape')
  const t0 = Date.now()
  const r = await tool('play_effect', { preset: 'burst-fire', at: 'J10', duration: 3000 })
  expect(Date.now() - t0).toBeLessThan(2500)
  expect(r.content[0].text).toMatch(/In the area: .*Hero/)
  await expect.poll(logLines).toContainEqual(expect.stringMatching(/fire burst bursts at J10/))
})

test('auras: a torch and Spirit Guardians on the map, and the GM ends them', async () => {
  const r = await tool('add_aura', { preset: 'torch', on: 'Hero' })
  expect(r.isError).toBeFalsy()
  await tool('add_aura', { preset: 'spirit-guardians', on: 'Mira', concentration: false, rounds: 10 })
  const moved = await tool('move_token', { token: 'bandit-1', to: 'J8' })
  expect(moved.content[0].text).toMatch(/Now inside Spirit Guardians/)
  const listed = await tool('list_auras', {})
  expect(listed.content[0].text).toMatch(/Torch.*Hero/)
  await tool('end_aura', { id: 'torch' })
  await expect.poll(logLines).toContainEqual(expect.stringMatching(/Torch fades/))
  await tool('end_aura', { id: 'spirit-guardians' })
  expect((await tool('list_auras', {})).content[0].text).not.toMatch(/Torch|Spirit Guardians/)
})

test('statuses: listed from the turn strip, an auto-rolled save, the player rolls his own and ends his spell', async () => {
  await tool('initiative_start', { entries: [{ token: 'Mira', init: 20 }, { token: 'Bandit', init: 15 }, { token: 'hero', init: 10 }] })
  const held = await tool('add_status', { preset: 'hold-person', caster: 'Mira', targets: [{ target: 'Bandit', save_bonus: -5 }], save: { dc: 30 } })
  expect(held.isError).toBeFalsy()
  const bless = await tool('add_status', { preset: 'bless', caster: 'Hero', targets: ['Hero', 'Mira'] })
  expect(bless.isError).toBeFalsy()
  const slots = page.locator('.strip-slot')
  const list = page.getByTestId('strip-statuses')
  await expect(slots.nth(1).getByTestId('face-status')).toContainText('Paralyzed')
  await slots.nth(0).getByTestId('face-status').click()
  await expect(list.getByTestId('status-chip').filter({ hasText: 'Hold Person' })).toContainText('10 rds')
  await page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  // Mira's turn ends, then the Bandit's: the app rolls his Wisdom save (he can't make DC 30).
  await tool('initiative_next', {})
  const next = await tool('initiative_next', {})
  expect(next.content[0].text).toMatch(/Bandit rolled -?\d+ on the Wisdom save against Hold Person \(DC 30\): failed/)
  await expect(slots.nth(1).getByTestId('face-status')).toContainText('Paralyzed')
  // A grip on the player with a save he rolls himself when his turn ends.
  const grip = await tool('add_status', { name: 'Web grip', targets: ['Hero'], conditions: ['Restrained'], save: { ability: 'str', dc: 1 } })
  expect(grip.isError).toBeFalsy()
  await expect(slots.nth(2).getByTestId('face-status')).toHaveAttribute('title', /Web grip/)
  await page.getByTestId('end-turn').click()
  // The banner shows on his quick sheet beside the map.
  const banner = page.getByTestId('status-save').first()
  await expect(banner).toContainText('DC 1 to shake off Web grip')
  await banner.getByTestId('status-save-roll').click()
  await expect(page.getByTestId('status-save')).toHaveCount(0)
  await expect.poll(async () => (await heroFile()).conditions ?? []).not.toContain('Restrained')
  // The player ends his own Bless from the list.
  await slots.nth(2).getByTestId('face-status').click()
  await list.getByTestId('status-chip').filter({ hasText: 'Bless' }).getByTestId('status-end').click()
  await expect(page.locator('[data-testid="status-chip"][data-status-id="bless"]')).toHaveCount(0)
  await expect.poll(async () => (await heroFile()).concentration ?? null).toBeNull()
  const listed = await tool('list_statuses', {})
  expect(listed.content[0].text).toMatch(/Hold Person/)
  expect(listed.content[0].text).not.toMatch(/Bless|Web grip/)
  await tool('initiative_end', {})
})

test('fog of war in the cellar: doors, walking, explored rooms and revealed areas', async () => {
  await tool('set_scene', { id: 'under-cellar' })
  await expect(token(page, 'hero')).toHaveAttribute('data-cell', 'C4')
  // The smugglers and the ghoul are out of sight, so they are not in the window at all.
  await expect(token(page, 'mira')).toHaveCount(1)
  await expect(token(page, 'smuggler-1')).toHaveCount(0)
  await expect(token(page, 'ghoul')).toHaveCount(0)
  const explored = async (): Promise<string> => (await page.getByTestId('fog-state').getAttribute('data-explored')) ?? ''
  const at = (rows: string, ref: string): string => {
    const m = /^([A-Z]+)(\d+)$/.exec(ref)!
    return rows.split('/')[Number(m[2]) - 1][m[1].charCodeAt(0) - 65]
  }
  expect(at(await explored(), 'K5')).toBe('.')
  // Too far from the door.
  await page.getByTestId('door-G5-e').dispatchEvent('click')
  await expect(page.getByTestId('toast')).toContainText('next to the door')
  await drag(page, 'C4', 'G5')
  await expect(token(page, 'hero')).toHaveAttribute('data-cell', 'G5')
  // Click the door itself, on the edge between G5 and H5.
  const g5 = await squareOnScreen(page, 'G5')
  const h5 = await squareOnScreen(page, 'H5')
  await page.mouse.click((g5.x + h5.x) / 2, g5.y)
  await expect(page.locator('[data-testid="door-list"] li[data-cell="G5"]')).toHaveAttribute('data-open', 'true')
  await expect.poll(async () => at(await explored(), 'K5')).toBe('x')
  // The locked door stays shut.
  await drag(page, 'G5', 'C6')
  await expect(token(page, 'hero')).toHaveAttribute('data-cell', 'C6')
  await page.getByTestId('door-C7-s').dispatchEvent('click')
  await expect(page.getByTestId('toast')).toContainText("It's locked")
  await expect.poll(events).toContainEqual(expect.stringMatching(/tried to open the door at C7/))
  // A window and a trapdoor open with a click too; iron bars don't, and glass can be broken.
  await tool('update_map', {
    add: [
      { type: 'window', cell: 'D6', side: 'e', style: 'shutters' },
      { type: 'window', cell: 'B6', side: 'w', style: 'bars' },
      { type: 'object', cell: 'D5', what: 'trapdoor', style: 'iron' }
    ]
  })
  const d6 = await squareOnScreen(page, 'D6')
  const e6 = await squareOnScreen(page, 'E6')
  const way = (cell: string): ReturnType<Page['locator']> => page.locator(`[data-testid="door-list"] li[data-cell="${cell}"]`)
  await expect(way('D6')).toHaveAttribute('data-open', 'false')
  await expect(way('B6')).toHaveCount(0)
  await page.mouse.click((d6.x + e6.x) / 2, d6.y)
  await expect(way('D6')).toHaveAttribute('data-open', 'true')
  const d5 = await squareOnScreen(page, 'D5')
  await page.mouse.click(d5.x, d5.y)
  await expect(way('D5')).toHaveAttribute('data-open', 'true')
  expect((await tool('set_door', { cell: 'D6', side: 'e', broken: true })).content[0].text).toMatch(/Broke the shuttered window/)
  await expect(way('D6')).toHaveCount(0)
  // The GM shows the den as if seen from a balcony, then makes it magically dark.
  await tool('reveal_area', { mode: 'visible', rect: { from: 'P11', to: 'X17' } })
  await expect(token(page, 'smuggler-1')).toHaveCount(1)
  await tool('hide_area', { mode: 'dark', rect: { from: 'P11', to: 'X17' } })
  await expect(token(page, 'smuggler-1')).toHaveCount(0)
  const look = await tool('get_table_state')
  expect(look.content[0].text).toMatch(/Smuggler \(id smuggler-1\).*OUT of the player's sight/)
})

test('a monster walking into sight appears where it is first seen', async () => {
  await tool('set_scene', { id: 'under-cellar' })
  await tool('play_sequence', {
    steps: [
      { type: 'door', cell: 'G5', side: 'e', open: true },
      { type: 'door', cell: 'Q8', side: 's', open: true },
      { type: 'move', token: 'Hero', to: 'T3', via: ['H5', 'N5'] }
    ]
  })
  await expect(token(page, 'smuggler-2')).toHaveCount(0)
  await tool('move_token', { token: 'smuggler-2', to: 'Q8', via: ['R13', 'Q11', 'Q10', 'Q9'] })
  await expect(token(page, 'smuggler-2')).toHaveAttribute('data-cell', 'Q8')
  await expect.poll(logLines).toContainEqual(expect.stringMatching(/^Smuggler Lookout comes into view/))
})

test("The player changes his token's look", async () => {
  await clickSquare(page, 'J10')
  await page.getByTestId('token-look-button').click()
  await page.getByTestId('look-shape').selectOption('hexagon')
  await page.getByTestId('look-glyph').click()
  await page.locator('[data-glyph="star"]').click()
  await page.getByTestId('look-rim-style').selectOption('studded')
  await page.getByTestId('look-rank').selectOption('chevron')
  await page.getByTestId('look-save').click()
  await expect(token(page, 'hero')).toHaveAttribute('data-art', 'look-hero')
  await expect.poll(events).toContainEqual(expect.stringMatching(/^The player changed Hero's token look/))
})

test('The player sets up company colours: everyone on a squad list wears them', async () => {
  await clickSquare(page, 'J10')
  await page.getByTestId('token-look-button').click()
  await page.getByTestId('open-companies').click()
  await expect(page.getByTestId('company-colours')).toBeVisible()
  await page.getByTestId('new-company').fill('The Lantern Watch')
  await page.getByTestId('new-company').press('Enter')
  await page.getByTestId('add-squad').click()
  await page.getByTestId('squad-squad-1').getByPlaceholder('Add someone (name on the token)').fill('Barkeep')
  await page.getByTestId('squad-squad-1').getByPlaceholder('Add someone (name on the token)').press('Enter')
  await page.getByTestId('company-save').click()
  await expect(page.getByTestId('company-colours')).toHaveCount(0)
  await page.keyboard.press('Escape')
  // The barkeep's automatic sprite stands on the company's colours.
  await expect(token(page, 'barkeep')).toHaveAttribute('data-art', /^co-the-lantern-watch-squad-1-barkeep~auto-/)
  await expect.poll(events).toContainEqual(expect.stringMatching(/^The player changed the company colours/))
  // The GM adds a recruit by name; a new token for them wears the colours too.
  const r = await tool('company_colours', { action: 'add_member', squad: 'squad-1', name: 'Tobin' })
  expect(r.content[0].text).toMatch(/Tobin is on New squad 1's list/)
})

test("The player chooses a companion's token look on her sheet, and the GM's new tokens for her wear it", async () => {
  await page.getByTestId('view-sheets').click()
  await page.locator('[data-testid="sheet-list-item"][data-sheet-id="mira"]').click()
  await expect(page.getByTestId('sheet-page')).toHaveAttribute('data-sheet-id', 'mira')
  await page.getByTestId('sheet-token-look').click()
  await page.getByTestId('look-shape').selectOption('shield')
  await page.getByTestId('look-glyph').click()
  await page.locator('[data-glyph="bow"]').click()
  await page.getByTestId('look-save').click()
  await expect(page.getByTestId('token-look')).toHaveCount(0)
  await expect(page.locator('[data-testid="sheet-token-look"] img')).toHaveCount(1)
  await expect(token(page, 'mira')).toHaveAttribute('data-art', 'look-mira')
  await expect.poll(events).toContainEqual(expect.stringMatching(/^The player changed Mira's \(companion\) token look/))
  // The GM puts her on the map again with another picture: she still wears the player's choice.
  // The player is on the Sheets tab: the new token waits for him to come back to the Table.
  const adding = tool('add_token', { name: 'Mira', id: 'mira-again', cell: 'B2', sheet: 'mira', art: 'bandit' })
  await expect(page.getByTestId('turn-waiting')).toBeVisible()
  await page.getByTestId('view-map').click()
  const r = await adding
  expect(r.content[0].text).toMatch(/wears the look The player chose for Mira/)
  await expect(token(page, 'mira-again')).toHaveAttribute('data-art', 'look-mira')
})
