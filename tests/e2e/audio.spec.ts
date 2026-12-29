import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtemp, cp, readFile, rm, mkdir, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import type { TableState } from '../../src/shared/ipc'
import { AMBIENCE, MUSIC, MUSIC_TITLES, SFX } from '../../src/shared/audio'

const ROOT = path.resolve(__dirname, '../..')
const TEMPLATE = path.join(ROOT, 'systems/dnd5e-2024/template')

let tmp: string
let campaign: string
let audioDir: string
let app: ElectronApplication
let page: Page
let client: Client | null = null

async function mcpInfo(): Promise<{ url: string; token: string }> {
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

async function tool(name: string, args: Record<string, unknown> = {}) {
  if (!client) {
    const { url, token } = await mcpInfo()
    client = new Client({ name: 'e2e', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }))
  }
  const r = await client.callTool({ name, arguments: args })
  return r as { isError?: boolean; content: { type: string; text?: string; data?: string }[] }
}
const textOf = (r: { content: { text?: string }[] }): string => r.content.map((c) => c.text ?? '').join('\n')

const tableState = (p: Page): Promise<TableState> =>
  p.evaluate(() => (globalThis as unknown as { tabletop: { getState(): Promise<TableState> } }).tabletop.getState())

type AudioHook = {
  played(): string[]
  check(r: unknown, s: number): Promise<{ peak: number; rms: number }>
  master(): number
  channel(c: string): { dry: number; echo: number }
}
const played = (p: Page): Promise<string[]> => p.evaluate(() => (globalThis as unknown as { tabletopAudio: AudioHook }).tabletopAudio.played())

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

/** A tiny recorded-music folder: four seconds a track. */
async function recordedFolder(): Promise<string> {
  const dir = path.join(tmp, 'Music')
  const sets = ['tavern', 'combat'].map((name) => ({ name, use: `${name} things`, tracks: ['One', 'Two'].map((t) => ({ slug: t.toLowerCase(), title: `${name} ${t}`, about: 'fiddle', tags: ['hidden-tag'], seconds: 4 })) }))
  for (const s of sets) {
    await mkdir(path.join(dir, s.name), { recursive: true })
    for (const t of s.tracks) await writeFile(path.join(dir, s.name, `${t.slug}.ogg`), wav(4))
  }
  await writeFile(path.join(dir, 'music.json'), JSON.stringify({ schemaVersion: 1, sets }))
  return dir
}

test.beforeEach(async ({}, info) => {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'tabletop-e2e-audio-'))
  campaign = path.join(tmp, 'Solo Tabletop', 'Campaigns', 'E2E Campaign')
  audioDir = path.join(tmp, 'Audio')
  await cp(TEMPLATE, campaign, { recursive: true })
  await mkdir(path.join(audioDir, 'Music', 'Combat'), { recursive: true })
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
      TABLETOP_AUDIO_DIR: audioDir,
      ...(info.title.startsWith('recorded music') ? { TABLETOP_MUSIC_DIR: await recordedFolder() } : {})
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

/** A tiny valid WAV file: `seconds` of a quiet tone. */
function wav(seconds: number): Buffer {
  const rate = 8000
  const n = Math.round(rate * seconds)
  const b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + n * 2, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(rate, 24)
  b.writeUInt32LE(rate * 2, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((i / rate) * 2 * Math.PI * 440) * 3000), 44 + i * 2)
  return b
}

test('every built-in recipe makes sound without clipping', { tag: '@deep' }, async () => {
  test.setTimeout(1200000)
  const all: [string, unknown, number][] = [
    ...Object.entries(SFX).map(([k, r]) => [k, r, 4] as [string, unknown, number]),
    ...Object.entries(AMBIENCE).map(([k, r]) => [k, r, 8] as [string, unknown, number]),
    ...Object.entries(MUSIC).map(([k, r]) => [k, r, 8] as [string, unknown, number])
  ]
  const results: Record<string, { peak: number; rms: number }> = {}
  for (const [name, recipe, secs] of all) {
    results[name] = await page.evaluate(
      ([r, s]) => (globalThis as unknown as { tabletopAudio: AudioHook }).tabletopAudio.check(r, s as number),
      [recipe, secs] as [unknown, number]
    )
  }
  const silent = Object.entries(results).filter(([, v]) => v.peak < 0.02).map(([k]) => k)
  const loud = Object.entries(results).filter(([, v]) => v.peak > 1.2).map(([k, v]) => `${k} ${v.peak.toFixed(2)}`)
  console.log(JSON.stringify(Object.fromEntries(Object.entries(results).map(([k, v]) => [k, `${v.peak.toFixed(2)}/${v.rms.toFixed(3)}`]))))
  expect(silent).toEqual([])
  expect(loud).toEqual([])
})

test('ambience and music follow the GM, and a sequence plays sounds in order', async () => {
  const r = await tool('set_ambience', { sound: 'tavern' })
  expect(textOf(r)).toContain('Tavern')
  await tool('play_music', { sound: 'tavern-jig', volume: 0.6 })
  await expect.poll(() => played(page)).toEqual(expect.arrayContaining(['ambience: tavern', 'music: tavern-1']))
  const st = await tableState(page)
  expect(st.audio.ambience?.ref).toBe('tavern')
  expect(st.audio.music?.volume).toBe(0.6)
  await expect(page.locator('[data-testid="sound-button"]')).toContainText(MUSIC_TITLES['tavern-1'])

  const seq = await tool('play_sequence', {
    steps: [
      { type: 'effect', preset: 'arrow', from: 'Mira', to: 'Bandit' },
      { type: 'sound', sound: 'sword-hit', at: 'Bandit' },
      { type: 'sound', sound: 'roar', label: 'a deep roar from somewhere below' },
      { type: 'music', sound: 'combat' }
    ]
  })
  expect(seq.isError).toBeFalsy()
  const log = await played(page)
  const combat = log.find((l) => /^music: combat-\d+$/.test(l)) ?? 'music: combat-?'
  const order = ['sound: bow', 'sound: arrow-hit', 'sound: sword-hit', 'sound: roar', combat].map((s) => log.indexOf(s))
  expect(order.every((i) => i >= 0)).toBe(true)
  expect([...order].sort((a, b) => a - b)).toEqual(order)
  const st2 = await tableState(page)
  expect(st2.log.map((l) => l.text)).toEqual(expect.arrayContaining(['You hear: a deep roar from somewhere below.', `Music: ${MUSIC_TITLES[combat.slice(7)]}.`]))

  // Survives a restart of the table state file.
  const saved = JSON.parse(await readFile(path.join(campaign, 'audio', 'state.json'), 'utf8'))
  expect(saved.music.ref).toBe(combat.slice(7))
  await tool('stop_audio', {})
  await expect.poll(() => played(page)).toEqual(expect.arrayContaining(['ambience: off', 'music: off']))
})

test("cue lists and the player's own files", async () => {
  await writeFile(path.join(audioDir, 'Music', 'Combat', 'drums.wav'), wav(1.5))
  const list = await tool('list_audio_files', { query: 'combat' })
  expect(textOf(list)).toContain('file:Music/Combat/drums.wav [music, combat], 1.5 s')
  const bad = await tool('save_cue_list', { name: 'ambush', cues: [{ name: 'go', music: 'file:Music/nope.mp3' }] })
  expect(bad.isError).toBe(true)
  const ok = await tool('save_cue_list', {
    name: 'ambush',
    cues: [
      { name: 'enter', ambience: 'cave-drips', music: 'tension' },
      { name: 'go', music: 'file:Music/Combat/drums.wav', sounds: ['roar'] }
    ]
  })
  expect(textOf(ok)).toContain('Saved cue list "ambush"')
  await tool('fire_cue', { list: 'ambush', cue: 'go' })
  await expect.poll(() => played(page)).toEqual(expect.arrayContaining(['sound: roar', 'music: file:Music/Combat/drums.wav']))
  // The file is served to the window, and nothing outside the folder is.
  const fetched = await page.evaluate(async () => {
    const a = await fetch('tabletop-audio://file/Music/Combat/drums.wav').then((r) => r.status).catch(() => -1)
    const b = await fetch('tabletop-audio://file/..%2F..%2Fmcp-info.json').then((r) => r.status).catch(() => -1)
    return [a, b]
  })
  expect(fetched).toEqual([200, 404])
})

test('the mute button and sliders change the output and are remembered', async () => {
  await tool('set_ambience', { sound: 'rain' })
  const master = (): Promise<number> => page.evaluate(() => (globalThis as unknown as { tabletopAudio: AudioHook }).tabletopAudio.master())
  await expect.poll(master).toBeGreaterThan(0.3)
  await page.locator('[data-testid="mute"]').click()
  await expect.poll(master).toBeLessThan(0.01)
  await page.locator('[data-testid="mute"]').click()
  await page.locator('[data-testid="sound-button"]').click()
  await page.locator('[data-testid="volume-master"]').fill('30')
  await expect.poll(master).toBeLessThan(0.1)
  await expect(page.locator('[data-testid="sound-playing"]')).toContainText('Rain')
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('audio.volumes') ?? '{}'))
  expect(kept.master).toBe(0.3)
  // The Music slider turns music (and its echo) down on its own.
  const music = (): Promise<{ dry: number; echo: number }> =>
    page.evaluate(() => (globalThis as unknown as { tabletopAudio: AudioHook }).tabletopAudio.channel('music'))
  await page.locator('[data-testid="volume-music"]').fill('0')
  await expect.poll(async () => (await music()).dry + (await music()).echo).toBeLessThan(0.001)
  await page.locator('[data-testid="volume-music"]').fill('100')
  await expect.poll(async () => (await music()).echo).toBeGreaterThan(0.9)
  expect(await events()).toEqual([])
})

test("The player's music picker: choose a track, step through, keep my pick", async () => {
  await writeFile(path.join(audioDir, 'Music', 'Combat', 'my-battle.wav'), wav(1))
  await page.getByTestId('sound-button').click()
  const picker = page.getByTestId('music-picker')
  await expect(picker).toBeVisible()
  await picker.getByTestId('music-set').selectOption('original:combat')
  await expect(picker.getByTestId('music-track')).toHaveCount(20)
  await picker.locator('[data-testid="music-track"][data-ref="combat-3"]').click()
  await expect.poll(async () => (await tableState(page)).audio.music?.ref).toBe('combat-3')
  await expect(picker.locator('[data-ref="combat-3"]')).toHaveClass(/on/)
  await expect(page.getByTestId('sound-playing')).toContainText(MUSIC_TITLES['combat-3'])
  await expect.poll(events).toContainEqual(expect.stringMatching(/chose the music: .*\(combat-3\)/))
  // The original music has no end, so it always loops. With shuffle off, the buttons go down the list.
  await expect(picker.getByTestId('music-loop')).toBeDisabled()
  await picker.getByTestId('music-shuffle').click()
  await expect(picker.getByTestId('music-shuffle')).toHaveAttribute('aria-pressed', 'false')
  await picker.getByTestId('music-next').click()
  await expect.poll(async () => (await tableState(page)).audio.music?.ref).toBe('combat-4')
  // Step from what the picker shows, not just what the main process has.
  await expect(picker.locator('[data-ref="combat-4"]')).toHaveClass(/on/)
  await picker.getByTestId('music-prev').click()
  await expect(picker.locator('[data-ref="combat-3"]')).toHaveClass(/on/)
  await picker.getByTestId('music-prev').click()
  await expect.poll(async () => (await tableState(page)).audio.music?.ref).toBe('combat-2')

  // Keep my pick: the GM's play_music is skipped.
  await picker.getByTestId('music-hold').check()
  await expect.poll(async () => (await tableState(page)).audio.musicHeld).toBe(true)
  expect(textOf(await tool('play_music', { sound: 'tavern' }))).toContain('Music not changed')
  expect((await tableState(page)).audio.music?.ref).toBe('combat-2')
  await picker.getByTestId('music-hold').uncheck()
  await tool('play_music', { sound: 'rest-5' })
  await expect.poll(async () => (await tableState(page)).audio.music?.ref).toBe('rest-5')
  // The picker follows the GM's change to another set.
  await expect(picker.getByTestId('music-set')).toHaveValue('original:rest')

  // The player's own files, the stop button, and the top-bar skip.
  await picker.getByTestId('music-set').selectOption('__files')
  await picker.locator('[data-ref="file:Music/Combat/my-battle.wav"]').click()
  await expect.poll(async () => (await tableState(page)).audio.music?.ref).toBe('file:Music/Combat/my-battle.wav')
  await expect(page.getByTestId('music-skip')).toHaveCount(0)
  await picker.getByTestId('music-stop').click()
  await expect.poll(async () => (await tableState(page)).audio.music).toBeNull()
  await picker.getByTestId('music-set').selectOption('original:boss')
  // The last track of the set: skipping goes round to the first (the set has grown before, so it isn't named).
  await picker.locator('[data-ref^="boss-"]').last().click()
  await page.keyboard.press('Escape')
  await page.getByTestId('music-skip').click()
  await expect.poll(async () => (await tableState(page)).audio.music?.ref).toBe('boss-1')
})

test('recorded music: the GM plays it, a finished track moves on, and the original music is on a switch', async () => {
  await tool('play_music', { sound: 'combat' })
  const ref = async (): Promise<string | undefined> => (await tableState(page)).audio.music?.ref
  const first = await ref()
  expect(first).toMatch(/^music:combat\/(one|two)$/)
  await page.getByTestId('sound-button').click()
  const picker = page.getByTestId('music-picker')
  await expect(picker.getByTestId('music-set')).toHaveValue('combat')
  await expect(picker.getByTestId('music-track')).toHaveText(['combat One', 'combat Two'].map((t) => new RegExp(t)))
  await expect(picker).not.toContainText('hidden-tag')
  // It really plays, to the end, and the other track of the set follows.
  await expect.poll(ref, { timeout: 15_000 }).toBe(first === 'music:combat/one' ? 'music:combat/two' : 'music:combat/one')
  // Loop: the same track starts again.
  await picker.getByTestId('music-loop').click()
  await expect(picker.getByTestId('music-loop')).toHaveAttribute('aria-pressed', 'true')
  const { ref: looped, key } = (await tableState(page)).audio.music!
  await expect.poll(async () => (await tableState(page)).audio.music!.key, { timeout: 15_000 }).not.toBe(key)
  expect(await ref()).toBe(looped)

  await expect(picker.locator('option[value="original:combat"]')).toHaveCount(0)
  await picker.getByTestId('music-original').check()
  await picker.getByTestId('music-set').selectOption('original:tavern')
  await picker.locator('[data-ref="tavern-3"]').click()
  await expect.poll(ref).toBe('tavern-3')
  await expect(page.getByTestId('sound-playing')).toContainText(MUSIC_TITLES['tavern-3'])
  // Remembered; and the GM's next change is recorded music again.
  await page.keyboard.press('Escape')
  await page.getByTestId('sound-button').click()
  await expect(page.getByTestId('music-original')).toBeChecked()
  await tool('play_music', { sound: 'tavern-3' })
  await tool('play_music', { sound: 'combat-3' })
  expect(await ref()).toMatch(/^music:combat\//)
})
