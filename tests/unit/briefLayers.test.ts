import { describe, it, expect, afterEach } from 'vitest'
import { mkdtemp, rm, mkdir, writeFile, readFile, readdir, cp } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { composeBrief, expandShared, loadSystems } from '../../src/main/campaign'
import { guideTopics, readGuide } from '../../src/main/mcpGuideTool'
import { SYSTEMS } from './helpers'

const SHARED = path.join(SYSTEMS, 'shared')
let tmp: string | null = null
afterEach(async () => {
  if (tmp) await rm(tmp, { recursive: true, force: true })
  tmp = null
})

describe('GM instructions in layers (app-wide, system, campaign)', () => {
  it('the shared folder is not a game system', async () => {
    const systems = await loadSystems(SYSTEMS)
    expect(systems.map((s) => s.id)).not.toContain('shared')
  })

  it('every system brief composes with its shared sections filled in', async () => {
    for (const sys of await loadSystems(SYSTEMS)) {
      const brief = await composeBrief(sys, null)
      expect(brief).not.toContain('{{shared:')
      expect(brief).toContain('### Pacing')
      expect(brief).toContain('### Session zero')
      // The player's table rules and the sections both systems share reach every GM.
      for (const h of ["### The player's character is theirs", '### How people and the world behave', '### Plain words', '### Running fights', '### Hard fights and bosses', '### Lasting effects and auras'])
        expect(brief).toContain(h)
    }
  })

  it('every shared section is used by at least one system brief', async () => {
    const used = new Set<string>()
    for (const sys of await loadSystems(SYSTEMS)) {
      const raw = await readFile(path.join(sys.dir, sys.gmBrief!), 'utf8')
      for (const m of raw.matchAll(/\{\{shared:([a-z0-9-]+)\}\}/g)) used.add(m[1])
    }
    const files = (await readdir(path.join(SHARED, 'brief'))).map((n) => n.replace(/\.md$/, ''))
    expect(files.filter((f) => !used.has(f))).toEqual([])
  })

  it('a missing shared section is an error, not a silent gap', async () => {
    const [sys] = await loadSystems(SYSTEMS)
    await expect(expandShared(sys, 'a\n{{shared:no-such-part}}\nb')).rejects.toThrow(/no-such-part/)
  })

  it('a section is placed exactly where the line was, CRLF or not', async () => {
    const [sys] = await loadSystems(SYSTEMS)
    const pacing = (await readFile(path.join(SHARED, 'brief', 'pacing.md'), 'utf8')).replace(/\r\n/g, '\n')
    expect(await expandShared(sys, 'before\n{{shared:pacing}}\nafter')).toBe(`before\n${pacing}after`)
  })

  it('raising the shared version makes every brief newer', async () => {
    tmp = await mkdtemp(path.join(os.tmpdir(), 'layers-'))
    await cp(SYSTEMS, tmp, { recursive: true })
    const before = await loadSystems(tmp)
    const current = (JSON.parse(await readFile(path.join(tmp, 'shared', 'shared.json'), 'utf8')) as { version: number }).version
    await writeFile(path.join(tmp, 'shared', 'shared.json'), JSON.stringify({ version: current + 3 }))
    const after = await loadSystems(tmp)
    for (const s of after) expect(s.briefVersion).toBe(before.find((b) => b.id === s.id)!.briefVersion + 3)
  })

  it('gm_guide session-zero is the app-wide steps followed by the system part', async () => {
    const [sys] = (await loadSystems(SYSTEMS)).filter((s) => s.id === 'dnd5e-2024')
    const text = (await readGuide(sys.dir, 'session-zero'))!
    expect(text.startsWith('# Session zero')).toBe(true)
    expect(text).toContain('every game system')
    expect(text).toContain('5e (2024 rules): building the character')
    expect(text.match(/^# /gm)).toHaveLength(1)
    expect((await guideTopics(sys.dir)).map((g) => g.id)).toContain('session-zero')
  })

  it('every gm_guide topic the instructions point to exists for that system', async () => {
    for (const sys of await loadSystems(SYSTEMS)) {
      const brief = await composeBrief(sys, null)
      const named = new Set<string>()
      for (const m of brief.matchAll(/gm_guide(?:`)?(?: topic)? `?([a-z0-9-]+)`?/g)) named.add(m[1])
      const have = (await guideTopics(sys.dir)).map((g) => g.id)
      expect([...named].filter((n) => !have.includes(n))).toEqual([])
    }
  })

  it('the how-to guides moved out of the instructions read for both systems', async () => {
    for (const sys of await loadSystems(SYSTEMS)) {
      for (const topic of ['token-art', 'scene-cards', 'sound', 'random-tables']) {
        const text = await readGuide(sys.dir, topic)
        expect(text, `${sys.id} ${topic}`).toBeTruthy()
        expect(text!.match(/^# /gm)).toHaveLength(1)
      }
    }
  })

  it('a guide only one layer has still reads', async () => {
    tmp = await mkdtemp(path.join(os.tmpdir(), 'layers-'))
    await mkdir(path.join(tmp, 'shared', 'guide'), { recursive: true })
    await mkdir(path.join(tmp, 'x', 'guide'), { recursive: true })
    await writeFile(path.join(tmp, 'shared', 'guide', 'table.md'), '# Table\n\nshared')
    await writeFile(path.join(tmp, 'x', 'guide', 'maps.md'), '# Maps\n\nown')
    const dir = path.join(tmp, 'x')
    expect(await guideTopics(dir)).toEqual([{ id: 'maps', title: 'Maps' }, { id: 'table', title: 'Table' }])
    expect(await readGuide(dir, 'table')).toBe('# Table\n\nshared')
    expect(await readGuide(dir, 'maps')).toBe('# Maps\n\nown')
    expect(await readGuide(dir, '../x/guide/maps')).toBeNull()
  })
})
