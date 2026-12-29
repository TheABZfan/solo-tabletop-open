import { describe, it, expect, afterEach } from 'vitest'
import { mkdtemp, rm, mkdir, writeFile, readFile, readdir } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { POINTER, ensureInstructionsLoad, moveToAgentsMd, parseVersion, readGmFile, readsAgentsMd } from '../../src/main/gmFile'

let tmp: string | null = null
afterEach(async () => {
  if (tmp) await rm(tmp, { recursive: true, force: true })
  tmp = null
})
const folder = async (): Promise<string> => (tmp = await mkdtemp(path.join(os.tmpdir(), 'gmfile-')))

describe('GM instructions live in AGENTS.md', () => {
  it('moves a CLAUDE.md over word for word, keeping an older AGENTS.md as a backup', async () => {
    const dir = await folder()
    await writeFile(path.join(dir, 'CLAUDE.md'), 'current instructions\n')
    await writeFile(path.join(dir, 'AGENTS.md'), 'a stale copy\n')
    expect(await readGmFile(dir)).toBe('current instructions\n')
    expect(await moveToAgentsMd(dir, new Date(2026, 11, 21, 10, 0, 0))).toBe(true)
    expect(existsSync(path.join(dir, 'CLAUDE.md'))).toBe(false)
    expect(await readFile(path.join(dir, 'AGENTS.md'), 'utf8')).toBe('current instructions\n')
    const kept = await readdir(path.join(dir, 'gm-secrets', 'old-instructions'))
    expect(kept).toEqual(['AGENTS-2026-12-21_10-00-00.md'])
    expect(await readFile(path.join(dir, 'gm-secrets', 'old-instructions', kept[0]), 'utf8')).toBe('a stale copy\n')
    // Nothing left to move.
    expect(await moveToAgentsMd(dir)).toBe(false)
  })

  it('knows which Claude Code reads AGENTS.md by itself', () => {
    expect(readsAgentsMd(parseVersion('2.1.281 (Claude Code)'))).toBe(true)
    expect(readsAgentsMd(parseVersion('2.2.0'))).toBe(true)
    expect(readsAgentsMd(parseVersion('2.1.276 (Claude Code)'))).toBe(false)
    expect(readsAgentsMd(parseVersion('no version here'))).toBe(false)
  })

  it('writes the one-line pointer only where AGENTS.md would not load, and takes it away again', async () => {
    const top = await folder()
    const dir = path.join(top, 'Campaigns', 'C')
    await mkdir(dir, { recursive: true })
    await writeFile(path.join(dir, 'AGENTS.md'), 'instructions\n')
    // A new enough Claude Code and nothing in the way: AGENTS.md alone.
    expect(await ensureInstructionsLoad(dir, [2, 1, 300])).toBe(false)
    expect(existsSync(path.join(dir, 'CLAUDE.md'))).toBe(false)
    // An older (or unknown) Claude Code needs the pointer; the instructions are still read from AGENTS.md.
    expect(await ensureInstructionsLoad(dir, null)).toBe(true)
    expect(await readFile(path.join(dir, 'CLAUDE.md'), 'utf8')).toBe(POINTER)
    expect(await readGmFile(dir)).toBe('instructions\n')
    expect(await moveToAgentsMd(dir)).toBe(false)
    // After an update of Claude Code the pointer goes.
    expect(await ensureInstructionsLoad(dir, [2, 1, 300])).toBe(false)
    expect(existsSync(path.join(dir, 'CLAUDE.md'))).toBe(false)
    // A CLAUDE.md in a folder above would hide AGENTS.md: the pointer comes back.
    await writeFile(path.join(top, 'CLAUDE.md'), 'someone else\'s notes\n')
    expect(await ensureInstructionsLoad(dir, [2, 1, 300])).toBe(true)
  })
})
