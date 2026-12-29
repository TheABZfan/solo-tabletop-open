import { promises as fs } from 'node:fs'
import { execFile } from 'node:child_process'
import path from 'node:path'
import { atomicWriteText, exists, readText } from './fileStore'

/**
 * The instructions file of a console folder (a campaign's GM, the AI player). AGENTS.md is the name most coding
 * agents read, so the instructions carry over if the player ever runs the GM on another agent. Claude Code reads it by
 * itself from 2.1.277, but only while no CLAUDE.md sits in the folder or above it; where that isn't so, a one-line
 * CLAUDE.md that imports AGENTS.md (the "pointer") keeps the instructions loaded.
 */
export const GM_FILE = 'AGENTS.md'
export const OLD_GM_FILE = 'CLAUDE.md'
export const POINTER = '@AGENTS.md\n'

const isPointer = (text: string): boolean => text.trim() === POINTER.trim()

export function stamp(d = new Date()): string {
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`
}

/** Keep a copy of a file in gm-secrets/old-instructions/ before it is replaced. Returns its path in the folder. */
export async function keepOldInstructions(dir: string, name: string, text: string, now = new Date()): Promise<string> {
  const base = name.replace(/\.md$/i, '')
  let savedAs = `gm-secrets/old-instructions/${base}-${stamp(now)}.md`
  // Two rewrites in the same second (an option switched on and off again) each keep their own copy.
  for (let n = 2; await exists(path.join(dir, ...savedAs.split('/'))); n++) savedAs = `gm-secrets/old-instructions/${base}-${stamp(now)}-${n}.md`
  await fs.mkdir(path.join(dir, 'gm-secrets', 'old-instructions'), { recursive: true })
  await fs.writeFile(path.join(dir, ...savedAs.split('/')), text, { encoding: 'utf8', flag: 'wx' })
  return savedAs
}

/** The instructions as they stand: AGENTS.md, or a CLAUDE.md that has not been moved yet. Throws when there are none. */
export async function readGmFile(dir: string): Promise<string> {
  const old = await readText(path.join(dir, OLD_GM_FILE)).catch(() => null)
  if (old !== null && !isPointer(old)) return old
  return readText(path.join(dir, GM_FILE))
}

/**
 * Move a folder's instructions from CLAUDE.md to AGENTS.md, word for word. An AGENTS.md already there is older
 * (CLAUDE.md was the file in use), so it is kept in gm-secrets/old-instructions/ and replaced. Returns whether
 * anything moved.
 */
export async function moveToAgentsMd(dir: string, now = new Date()): Promise<boolean> {
  const from = path.join(dir, OLD_GM_FILE)
  const text = await readText(from).catch(() => null)
  if (text === null || isPointer(text)) return false
  const stale = await readText(path.join(dir, GM_FILE)).catch(() => null)
  if (stale !== null && stale !== text) await keepOldInstructions(dir, GM_FILE, stale, now)
  await atomicWriteText(path.join(dir, GM_FILE), text)
  await fs.rm(from, { force: true })
  return true
}

/** "2.1.277 (Claude Code)" -> [2, 1, 277]; null when it can't be read. */
export function parseVersion(text: string): [number, number, number] | null {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(text)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}

/** Whether this Claude Code reads AGENTS.md by itself (2.1.281 and later do in every kind of session). */
export function readsAgentsMd(version: [number, number, number] | null): boolean {
  if (!version) return false
  const [a, b, c] = version
  return a > 2 || (a === 2 && (b > 1 || (b === 1 && c >= 281)))
}

/** What `claude --version` says, or null when it can't be run. */
export function claudeVersion(binary: string): Promise<[number, number, number] | null> {
  return new Promise((resolve) => {
    try {
      // A batch file needs the shell; an .exe is run directly, so a path with spaces is safe.
      const batch = process.platform === 'win32' && /\.(cmd|bat)$/i.test(binary)
      execFile(batch ? `"${binary}"` : binary, ['--version'], { timeout: 8000, windowsHide: true, shell: batch }, (err, stdout) => resolve(err ? null : parseVersion(String(stdout))))
    } catch {
      resolve(null)
    }
  })
}

/** A CLAUDE.md of any kind in the folder or above it makes Claude Code skip AGENTS.md. */
async function claudeMdInTheWay(dir: string): Promise<boolean> {
  let d = path.resolve(dir)
  for (let first = true; ; first = false) {
    const names = first ? ['CLAUDE.local.md', path.join('.claude', 'CLAUDE.md')] : [OLD_GM_FILE, 'CLAUDE.local.md', path.join('.claude', 'CLAUDE.md')]
    for (const n of names) if (await exists(path.join(d, n))) return true
    const up = path.dirname(d)
    if (up === d) return false
    d = up
  }
}

/**
 * Before a console starts: make sure the agent will really load AGENTS.md. With a Claude Code that reads it and
 * nothing in the way, the folder holds AGENTS.md alone; otherwise the one-line pointer CLAUDE.md is written.
 * Returns whether the pointer is in place.
 */
export async function ensureInstructionsLoad(dir: string, version: [number, number, number] | null): Promise<boolean> {
  const file = path.join(dir, OLD_GM_FILE)
  const have = await readText(file).catch(() => null)
  if (have !== null && !isPointer(have)) return false // not moved yet: CLAUDE.md is still the instructions
  const need = !readsAgentsMd(version) || (await claudeMdInTheWay(dir))
  if (need && have === null) await atomicWriteText(file, POINTER)
  if (!need && have !== null) await fs.rm(file, { force: true })
  return need
}
