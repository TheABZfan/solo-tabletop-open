import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { briefStatus, createCampaign, loadSystems, refreshGmInstructions, type GameSystem } from '../../src/main/campaign'
import { Table } from '../../src/main/table'
import { composePlayerBrief } from '../../src/main/aiPlayer'
import { changeAnswers, keepAnswers, sendSessionZero, sessionZeroView } from '../../src/main/sessionZero'
import type { IpcContext } from '../../src/main/ipc/context'
import { FORM_PROMPT, LIMITS, MIX_START, TALK_PROMPT, answerLines, chosenWorld, cleanAnswers, limitLines, moveMix, remember, sessionZeroText, startingAnswers, type Answers } from '../../src/shared/sessionZero'
import { SYSTEMS } from './helpers'

const answers = (a: Partial<Answers> = {}): Answers => ({ pick: {}, text: {}, ...a })

describe('the session zero answers', () => {
  it('keeps only real answers, and the sliders always make 100', () => {
    const a = cleanAnswers({
      pick: { xp: ['expert', 'beginner'], tone: ['dark', 'nope', 'horror'], nope: ['x'], pace: 'slow' },
      text: { idea: ' A keeper ', pace: 7 },
      mix: [50, 50, 50, 0],
      limits: { torture: 'off', sexualViolence: 'fine', animals: 'maybe' },
      world: 3
    })
    expect(a.pick).toEqual({ xp: ['beginner'], tone: ['dark', 'horror'] })
    expect(a.text).toEqual({ idea: ' A keeper ' })
    expect(a).not.toHaveProperty('mix')
    expect(a).not.toHaveProperty('world')
    // A subject that starts at "never" can't be put on show, and a bad word is as it starts.
    expect(a.limits).toMatchObject({ torture: 'off', sexualViolence: 'never', animals: 'fine' })
    let mix = MIX_START
    for (const [at, to] of [[0, 50], [2, 100], [1, 33], [3, 0], [2, 71]] as const) {
      mix = moveMix(mix, at, to)
      expect(mix[at], `slider ${at}`).toBe(to)
      expect(mix.reduce((x, y) => x + y, 0)).toBe(100)
      expect(Math.min(...mix)).toBeGreaterThanOrEqual(0)
    }
  })

  it('works out the world, and what is still open', () => {
    const w = (pick: Record<string, string[]>, linked: string | null, world?: string): string | null => chosenWorld(answers({ pick, world }), linked)
    expect(w({ worldok: ['yes'] }, 'Eastmere')).toBe('Eastmere')
    expect(w({}, 'Eastmere', 'Vaskar')).toBe('Eastmere')
    expect(w({ worldok: ['other'] }, 'Eastmere', 'Vaskar')).toBe('Vaskar')
    expect(w({ worldok: ['none'] }, 'Eastmere', 'Vaskar')).toBeNull()
    expect(w({ world: ['have'] }, null, 'Vaskar')).toBe('Vaskar')
    expect(w({ world: ['make'] }, null, 'Vaskar')).toBeNull()
    const open = (a: Answers, linked: string | null): string[] => answerLines(a, 'dnd5e', linked).filter((l) => !l.value).map((l) => l.label)
    expect(open(answers(), 'Eastmere')).toEqual(expect.arrayContaining(['World', 'Starting place', 'Limits']))
    // "Pick another world" with none picked is not an answer.
    expect(open(answers({ pick: { worldok: ['other'] } }), 'Eastmere')).toContain('World')
    expect(open(answers({ pick: { world: ['make'] } }), null)).not.toContain('World')
    expect(answerLines(answers(), 'pf2e', null).map((l) => l.label)).toContain('Optional rules')
  })

  it('tells the GM what holds for the whole campaign, once it is sent, and the AI player the limits', () => {
    const a = cleanAnswers({ pick: { tone: ['dark'], danger: ['fair'], idea: ['no'] }, text: { danger: 'no cheap deaths' }, mix: [40, 20, 30, 10], limits: { torture: 'off', animals: 'never' }, limitsText: 'No dream sequences' })
    expect(sessionZeroText({ state: 'open', answers: a }, 'dnd5e')).toBeNull()
    expect(sessionZeroText({ state: 'sent', answers: {} }, 'dnd5e')).toBeNull()
    expect(sessionZeroText('rubbish', 'dnd5e')).toBeNull()
    const text = sessionZeroText({ state: 'sent', answers: a }, 'dnd5e')!
    expect(text).toContain('**Never in this game:** Sexual violence, Harm to animals.')
    expect(text).toContain('**Off screen:** Torture.')
    expect(text).toContain('No dream sequences')
    expect(text).toContain('Fair. “no cheap deaths” ')
    expect(text).toContain('Roleplay 40%, Exploration 20%, Combat 30%, Puzzles and mystery 10%')
    expect(text).not.toContain('Character:')
    const brief = composePlayerBrief('Hello {{campaign}}\n', { system: 's', campaign: 'c', party: [], limits: limitLines({ state: 'sent', answers: a }) })
    expect(brief).toContain('## What this table leaves out')
    expect(brief).toContain('Harm to animals')
    expect(composePlayerBrief('Hello {{campaign}}\n', { system: 's', campaign: 'c', party: [], limits: [] })).toBe('Hello c\n')
  })

  it('remembers who he is at the table, game by game, but not the story', () => {
    const r = remember(undefined, cleanAnswers({ pick: { xp: ['expert'], help: ['ask'], tone: ['dark'] }, limits: { spiders: 'never' }, limitsText: 'x' }), 'dnd5e')
    const dnd = startingAnswers(r, 'dnd5e')
    expect(dnd.pick).toEqual({ xp: ['expert'], help: ['ask'] })
    expect(dnd.limits).toMatchObject({ spiders: 'never', torture: 'fine' })
    expect(startingAnswers(r, 'pf2e').pick).toEqual({ help: ['ask'] })
    // A form without those answers forgets nothing.
    expect(remember(r, answers(), 'dnd5e')).toEqual(r)
  })
})

describe('sending session zero', () => {
  let root: string
  let worlds: string
  let dir: string
  let systems: GameSystem[]
  let table: Table
  let talked: boolean
  let calls: string[]
  let settings: Record<string, unknown>
  const ctx = (): IpcContext =>
    ({
      systems: () => systems,
      settings: () => settings,
      saveSettings: async () => undefined,
      worldsDir: () => worlds,
      reloadWorld: async () => void calls.push('world'),
      keepBriefCurrent: async () => {
        if ((await briefStatus(dir, systems)).state !== 'current') await refreshGmInstructions(dir, systems, null, undefined, worlds)
      },
      pushState: () => undefined,
      gmHasTalked: () => talked,
      aiPlayer: { relay: { tableSend: (t: string) => (calls.push(`told ${t}`), 'sent') } },
      consoleService: { restart: async (_c: unknown, _r: unknown, p: string) => (calls.push(`start ${p}`), { running: true, error: null }) }
    }) as unknown as IpcContext
  const file = (...p: string[]): Promise<string> => readFile(path.join(dir, ...p), 'utf8')

  const make = async (world: string | null): Promise<void> => {
    dir = path.join(root, 'Campaigns', 'New')
    await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'blank', dir, name: 'New', worldsDir: worlds, world })
    table = await Table.open(dir, { systemsDir: SYSTEMS })
  }
  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'session-zero-'))
    worlds = path.join(root, 'Worlds')
    for (const [w, id] of [['Eastmere', 'north'], ['Vaskar', 'coast']]) {
      await mkdir(path.join(worlds, w), { recursive: true })
      await writeFile(path.join(worlds, w, 'Overview.md'), `# ${w}\n\nA place.\n`)
      await writeFile(path.join(worlds, w, `${id}.map.json`), JSON.stringify({ name: id, width: 100, height: 100, places: [] }))
    }
    systems = await loadSystems(SYSTEMS)
    talked = false
    calls = []
    settings = {}
  })
  afterEach(async () => {
    await table?.close()
    await rm(root, { recursive: true, force: true })
  })

  it('waits in a new blank campaign only, and keeps a half-filled form', async () => {
    const starter = path.join(root, 'Starter')
    await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'starter', dir: starter, name: 'S' })
    expect(JSON.parse(await readFile(path.join(starter, 'campaign.json'), 'utf8'))).not.toHaveProperty('sessionZero')
    const imported = path.join(root, 'Imported')
    await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'blank', dir: imported, name: 'I', notes: 'Old notes.' })
    expect(JSON.parse(await readFile(path.join(imported, 'campaign.json'), 'utf8'))).not.toHaveProperty('sessionZero')
    settings = { sessionZero: { help: { pick: ['ask'] } } }
    await make(null)
    expect(await sessionZeroView(ctx(), table)).toMatchObject({ state: 'open', remembered: true, linked: null, worlds: ['Eastmere', 'Vaskar'], answers: { pick: { help: ['ask'] } } })
    await expect(changeAnswers(table, answers())).rejects.toThrow(/Finish/)
    await keepAnswers(table, answers({ pick: { xp: ['expert'] } }), true)
    expect(await sessionZeroView(ctx(), table)).toMatchObject({ state: 'later', remembered: false, answers: { pick: { xp: ['expert'] } } })
    // A slip in the file costs the form, never the campaign.
    const c = JSON.parse(await file('campaign.json'))
    await writeFile(path.join(dir, 'campaign.json'), JSON.stringify({ ...c, sessionZero: 'oops' }))
    await table.campaign.load()
    expect(table.campaign.lastError).toBeNull()
    expect((await sessionZeroView(ctx(), table)).state).toBeNull()
  })

  it('starts the GM with the answers, in the world he moved to', async () => {
    await make('Eastmere')
    expect(existsSync(path.join(dir, 'maps', 'north.json'))).toBe(true)
    const a = cleanAnswers({ pick: { xp: ['expert'], worldok: ['other'], where: ['surprise'] }, world: 'Vaskar', text: { idea: 'A lighthouse keeper' }, limits: { spiders: 'never' } })
    expect(await sendSessionZero(ctx(), table, a, false)).toBe('started')
    expect(calls).toEqual(['world', `start ${FORM_PROMPT}`])
    const c = JSON.parse(await file('campaign.json'))
    expect(c).toMatchObject({ world: 'Vaskar', sessionZero: { state: 'sent' } })
    expect(existsSync(path.join(dir, 'maps', 'north.json'))).toBe(false)
    expect(existsSync(path.join(dir, 'maps', 'coast.json'))).toBe(true)
    const md = await file('AGENTS.md')
    expect(md).toContain('set in **Vaskar**')
    expect(md).not.toContain('Eastmere')
    expect(md).toContain('Spiders and insects')
    expect((await briefStatus(dir, systems)).state).toBe('current')
    const form = await file('session-zero.md')
    expect(form).toContain('- **World:** Vaskar')
    expect(form).toContain('- **Character:** A lighthouse keeper')
    expect(form).toMatch(/Not answered.*rules help/)
    expect(LIMITS.length).toBeGreaterThan(10)
    // Once only; after that the answers are changed in place, and the instructions fall out of step until rewritten.
    await expect(sendSessionZero(ctx(), table, a, false)).rejects.toThrow(/already/)
    await changeAnswers(table, cleanAnswers({ ...a, limits: { spiders: 'fine', torture: 'never' } }))
    expect((await briefStatus(dir, systems)).state).toBe('modules')
  })

  it('leaves the world behind, tells a GM he has talked to in its console, and can be skipped', async () => {
    await make('Eastmere')
    // Notes somebody has added to stay as they are.
    await writeFile(path.join(dir, 'AGENTS.md'), `${await file('AGENTS.md')}\nThe player likes ships.\n`)
    talked = true
    expect(await sendSessionZero(ctx(), table, cleanAnswers({ pick: { worldok: ['none'], world: ['make'] } }), false)).toBe('told')
    expect(calls).toEqual(['world', `told ${FORM_PROMPT}`])
    expect(JSON.parse(await file('campaign.json'))).not.toHaveProperty('world')
    expect(await file('AGENTS.md')).toContain('The player likes ships.')
    await table.close()
    await rm(dir, { recursive: true })
    await make(null)
    calls = []
    talked = false
    expect(await sendSessionZero(ctx(), table, answers(), true)).toBe('started')
    expect(calls).toEqual([`start ${TALK_PROMPT}`])
    expect(existsSync(path.join(dir, 'session-zero.md'))).toBe(false)
  })
})
