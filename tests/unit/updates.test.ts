import { describe, it, expect, afterEach } from 'vitest'
import { mkdtemp, rm, mkdir, writeFile, readFile, readdir, cp } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { UpdateService, hiddenLauncher, installerScript, pickLivePack, takeResume, validInstall, writeResume } from '../../src/main/updates'
import { BriefNotices, appMadePart, briefChangeNote, lineDiff, NOTE_LIMIT } from '../../src/main/briefNotices'
import { composeBrief, loadSystems, refreshGmInstructions, briefStatus, ensureCampaign } from '../../src/main/campaign'
import type { LivePack } from '../../src/shared/updates'
import { SYSTEMS } from './helpers'

let tmp: string | null = null
afterEach(async () => {
  if (tmp) await rm(tmp, { recursive: true, force: true })
  tmp = null
})
const temp = async (): Promise<string> => (tmp = await mkdtemp(path.join(os.tmpdir(), 'updates-')))
const BUILD = { id: 'abc-1', commit: 'abc', builtAt: '2026-12-19T10:00:00.000Z' }

async function stageInstall(dir: string, build: string): Promise<void> {
  await writeFile(path.join(dir, `Setup-${build}.exe`), 'exe')
  await writeFile(path.join(dir, 'update.json'), JSON.stringify({ build, commit: 'def', builtAt: '2026-12-19T11:00:00.000Z', summary: ['New spells', 'Faster dice'], installer: `Setup-${build}.exe` }))
}
async function stageLive(dir: string, id: string, baseBuild: string, builtAt: string, summary = ['GM brief: tidier']): Promise<void> {
  const p = path.join(dir, 'live', id)
  await mkdir(path.join(p, 'systems', 'shared'), { recursive: true })
  await writeFile(path.join(p, 'pack.json'), JSON.stringify({ id, baseBuild, commit: 'abd', builtAt, summary } satisfies LivePack))
}

describe('the Updates folder', () => {
  it('offers a waiting installer with its summary, and forgets one this build already is', async () => {
    const dir = await temp()
    await stageInstall(dir, 'def-2')
    const s = new UpdateService({ dir, build: BUILD, canInstall: true })
    await s.init()
    expect(s.view().ready).toEqual({ build: 'def-2', builtAt: '2026-12-19T11:00:00.000Z', summary: ['New spells', 'Faster dice'] })
    expect(s.wantsInstallOnQuit()).toBe(true)
    s.setInstallOnClose(false)
    expect(s.wantsInstallOnQuit()).toBe(false)
    const installed = JSON.parse(await readFile(path.join(dir, 'installed.json'), 'utf8'))
    expect(installed).toMatchObject({ build: 'abc-1', commit: 'abc', live: null })

    // After the install: the new build starts, and nothing is offered any more.
    const after = new UpdateService({ dir, build: { ...BUILD, id: 'def-2' }, canInstall: true })
    await after.init()
    expect(after.view()).toMatchObject({ ready: null, running: { summary: ['New spells', 'Faster dice'] }, other: null })
    expect(await readdir(dir)).not.toContain('update.json')
  })

  it('keeps the installer of the version used before, so the player can go back and return', async () => {
    const dir = await temp()
    let hour = 10
    // Start a build (installing it first when its installer is new).
    const start = async (id: string, builtAt: string, install = true): Promise<UpdateService> => {
      if (install) await stageInstall(dir, id)
      const s = new UpdateService({ dir, build: { id, commit: id, builtAt }, canInstall: true, now: () => new Date(Date.UTC(2026, 11, 20, hour++)) })
      await s.init()
      return s
    }
    const setups = async (): Promise<string[]> => (await readdir(dir)).filter((n) => n.endsWith('.exe')).sort()
    await start('v1', '2026-12-19T01:00:00.000Z')
    const v2 = await start('v2', '2026-12-19T12:00:00.000Z')
    expect(v2.view().other).toMatchObject({ build: 'v1', newer: false })
    // Gone back: the version left behind is the other one, and nothing is offered as an update.
    const v1 = await start('v1', '2026-12-19T01:00:00.000Z', false)
    expect(v1.view()).toMatchObject({ ready: null, other: { build: 'v2', newer: true } })
    // The next update keeps the version that was in use, not the one the player left.
    const v3 = await start('v3', '2026-12-20T12:00:00.000Z')
    expect(v3.view().other).toMatchObject({ build: 'v1' })
    expect(await setups()).toEqual(['Setup-v1.exe', 'Setup-v3.exe'])
  })

  it('ignores an update.json whose installer is missing, and a development copy never installs or writes installed.json', async () => {
    const dir = await temp()
    await writeFile(path.join(dir, 'update.json'), JSON.stringify({ build: 'x', commit: null, builtAt: 'now', summary: [], installer: 'gone.exe' }))
    const s = new UpdateService({ dir, build: BUILD, canInstall: true })
    await s.init()
    expect(s.view().ready).toBeNull()
    await stageInstall(dir, 'def-2')
    const dev = new UpdateService({ dir, build: BUILD, canInstall: false })
    await rm(path.join(dir, 'installed.json'))
    await dev.init()
    expect(dev.view().ready).not.toBeNull()
    expect(dev.view().dev).toBe(true)
    expect(dev.wantsInstallOnQuit()).toBe(false)
    expect(dev.launchInstaller(true)).toBe(false)
    expect(await readdir(dir)).not.toContain('installed.json')
  })

  it('uses the newest live pack made for this build, drops the others, and swaps in a new one while running', async () => {
    const dir = await temp()
    await stageLive(dir, 'live-1', 'abc-1', '2026-12-19T10:10:00.000Z')
    await stageLive(dir, 'live-2', 'abc-1', '2026-12-19T10:20:00.000Z')
    await stageLive(dir, 'live-old', 'zzz-0', '2026-12-19T10:30:00.000Z')
    const s = new UpdateService({ dir, build: BUILD, canInstall: true })
    expect(await s.init()).toBe(path.join(dir, 'live', 'live-2', 'systems'))
    expect((await readdir(path.join(dir, 'live'))).sort()).toEqual(['live-2'])
    expect(JSON.parse(await readFile(path.join(dir, 'installed.json'), 'utf8')).live).toBe('live-2')

    const swapped: string[] = []
    s.on('live', (systems: string) => swapped.push(systems))
    await s.check()
    expect(swapped).toEqual([])
    await stageLive(dir, 'live-3', 'abc-1', '2026-12-19T10:40:00.000Z', ['Prep decides outcomes'])
    await s.check()
    expect(swapped).toEqual([path.join(dir, 'live', 'live-3', 'systems')])
    expect(s.view().lastLive).toMatchObject({ id: 'live-3', summary: ['Prep decides outcomes'] })
    expect(JSON.parse(await readFile(path.join(dir, 'installed.json'), 'utf8')).live).toBe('live-3')
    // A half-copied pack is never used.
    await mkdir(path.join(dir, 'live', 'live-4.partial', 'systems'), { recursive: true })
    await s.check()
    expect(swapped).toHaveLength(1)
  })

  it('picks by build and time', () => {
    const p = (id: string, baseBuild: string, builtAt: string): LivePack => ({ id, baseBuild, builtAt, commit: null, summary: [] })
    expect(pickLivePack([p('a', 'b1', '1'), p('b', 'b1', '3'), p('c', 'b2', '9')], 'b1')?.id).toBe('b')
    expect(pickLivePack([p('c', 'b2', '9')], 'b1')).toBeNull()
    expect(validInstall({ build: 'x', installer: 'y.exe', builtAt: 'z', summary: ['a'] })).toBe(true)
    expect(validInstall({ build: 'x', installer: '', builtAt: 'z', summary: [] })).toBe(false)
  })

  it('updates are off without a folder', async () => {
    const s = new UpdateService({ dir: null, build: BUILD, canInstall: true })
    expect(await s.init()).toBeNull()
    expect(s.enabled).toBe(false)
    expect(s.view().ready).toBeNull()
  })
})

describe('the installer script', () => {
  it('waits for the app to close, installs quietly, relaunches only for Restart now, and is safe with "&" in paths (and 1 more)', () => {
    // waits for the app to close, installs quietly, relaunches only for Restart now, and is safe with "&" in paths
    {
      const exe = 'C:\\Users\\User\\Documents\\Solo Tabletop\\Updates\\Setup 100%.exe'
      const restart = installerScript(4242, exe, true)
      expect(restart).toContain('tasklist /FI "PID eq 4242"')
      expect(restart).toContain('start "" /wait "C:\\Users\\User\\Documents\\Solo Tabletop\\Updates\\Setup 100%%.exe" /S --force-run')
      expect(restart.split('\r\n').length).toBeGreaterThan(5)
      const close = installerScript(4242, exe, false)
      expect(close).toContain('/S\r\n')
      expect(close).not.toContain('--force-run')
      // No pipe (a stuck "find" once held up an install), and it tidies its helper files.
      expect(close).not.toContain('|')
      expect(close).toContain('findstr /C:" 4242 " "%~dpn0.txt"')
      expect(close).toContain('del "%~dpn0.vbs" "%~dpn0.txt"')
    }

    // is started through a hidden launcher, so no console window shows
    {
      const vbs = hiddenLauncher('C:\\Temp\\Solo 5e\\solo-tabletop-update-16780.cmd')
      expect(vbs).toContain('CreateObject("WScript.Shell")')
      expect(vbs).toContain('sh.Run "cmd.exe /d /c ""C:\\Temp\\Solo 5e\\solo-tabletop-update-16780.cmd""", 0, False')
    }
  })
})

describe('Restart now: carry on', () => {
  it('the resume note is used once, and only while fresh', async () => {
    const dir = await temp()
    await writeResume(dir, { campaignDir: 'C:\\Campaigns\\Corin', at: '2026-12-19T10:00:00.000Z' })
    expect(await takeResume(dir, new Date('2026-12-19T10:01:00.000Z'))).toMatchObject({ campaignDir: 'C:\\Campaigns\\Corin' })
    expect(await takeResume(dir, new Date('2026-12-19T10:01:00.000Z'))).toBeNull()
    await writeResume(dir, { campaignDir: 'C:\\Campaigns\\Corin', at: '2026-12-19T10:00:00.000Z' })
    expect(await takeResume(dir, new Date('2026-12-19T11:00:00.000Z'))).toBeNull()
  })
})

describe('telling a running GM that its instructions changed', () => {
  it('lists only the changed lines with a little context (and 2 more)', () => {
    // lists only the changed lines with a little context
    {
      const a = ['one', 'two', 'three', 'four', 'five', 'six', 'seven'].join('\n')
      const b = ['one', 'two', 'THREE', 'four', 'five', 'six', 'seven', 'eight'].join('\n')
      expect(lineDiff(a, b)).toBe(['  two', '- three', '+ THREE', '  four', '…', '  seven', '+ eight'].join('\n'))
      expect(lineDiff(a, a)).toBe('')
    }

    // reads the app-made part only, and asks for a re-read when the change is big
    {
      const doc = (body: string): string => `<!-- solo-tabletop:gm-brief begin system=x version=3 -->\n${body}\n<!-- solo-tabletop:gm-brief end -->\n\n## Campaign notes\nmine`
      expect(appMadePart(doc('hello'))).toBe('hello')
      const small = briefChangeNote(doc('a\nb\nc'), doc('a\nB\nc'), 3, 4)!
      expect(small).toContain('version 3 to 4')
      expect(small).toContain('- b\n+ B')
      expect(briefChangeNote(doc('same'), doc('same'))).toBeNull()
      const big = briefChangeNote(doc('x'), doc('y\n'.repeat(NOTE_LIMIT)))!
      expect(big).toContain('Read AGENTS.md again now')
    }

    // each running conversation is told once; one started after the change is not told
    {
      const n = new BriefNotices()
      expect(n.forPrompt('s1', 1000)).toBeNull()
      n.add('CHANGE 1', 2000)
      expect(n.forPrompt('s1', 1000)).toBe('CHANGE 1')
      expect(n.forPrompt('s1', 1000)).toBeNull()
      // A conversation first heard from after the change, whose console started before it: told.
      expect(n.forPrompt('s2', 1500)).toBe('CHANGE 1')
      // Started after the change: it read the new AGENTS.md.
      expect(n.forPrompt('s3', 2500)).toBeNull()
      n.add('CHANGE 2', 3000)
      expect(n.forPrompt('s3', 2500)).toBe('CHANGE 2')
    }
  })

  it('a real brief update between versions comes out as a short note', async () => {
    const dir = await temp()
    const sys = path.join(dir, 'systems')
    await cp(SYSTEMS, sys, { recursive: true })
    const camp = path.join(dir, 'Camp')
    let systems = await loadSystems(sys)
    await ensureCampaign(camp, systems, null)
    const before = await readFile(path.join(camp, 'AGENTS.md'), 'utf8')
    // An update changes one shared brief file and raises the shared version.
    const tools = path.join(sys, 'shared', 'brief', 'tools.md')
    await writeFile(tools, `${await readFile(tools, 'utf8')}\nA brand new line for the GM.\n`)
    const sharedJson = path.join(sys, 'shared', 'shared.json')
    const shared = JSON.parse(await readFile(sharedJson, 'utf8'))
    await writeFile(sharedJson, JSON.stringify({ ...shared, version: shared.version + 1 }))
    systems = await loadSystems(sys)
    const status = await briefStatus(camp, systems)
    expect(status.state).toBe('outdated')
    await refreshGmInstructions(camp, systems, null)
    const after = await readFile(path.join(camp, 'AGENTS.md'), 'utf8')
    expect((await briefStatus(camp, systems)).state).toBe('current')
    const note = briefChangeNote(before, after)!
    expect(note).toContain('+ A brand new line for the GM.')
    expect(note.length).toBeLessThan(1500)
    expect(typeof composeBrief).toBe('function')
  })
})
