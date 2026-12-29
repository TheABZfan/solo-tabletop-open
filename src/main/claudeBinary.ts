import path from 'node:path'
import { existsSync } from 'node:fs'
import os from 'node:os'

export interface Command {
  file: string
  args: string[]
}

/** Find an executable on PATH, honouring PATHEXT on Windows. */
export function findOnPath(
  name: string,
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  fileExists: (p: string) => boolean = existsSync
): string | null {
  const pathVar = env.PATH ?? env.Path ?? ''
  const sep = platform === 'win32' ? ';' : ':'
  const exts =
    platform === 'win32' ? (env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean) : ['']
  const join = platform === 'win32' ? path.win32.join : path.posix.join
  for (const dir of pathVar.split(sep)) {
    if (!dir) continue
    for (const ext of exts) {
      const candidate = join(dir.replace(/^"|"$/g, ''), name + ext.toLowerCase())
      if (fileExists(candidate)) return candidate
    }
  }
  return null
}

/** Where the official native installer puts claude, as a fallback when PATH is stale. */
function knownLocations(platform: NodeJS.Platform): string[] {
  const home = os.homedir()
  if (platform === 'win32') return [path.win32.join(home, '.local', 'bin', 'claude.exe')]
  return [path.posix.join(home, '.local', 'bin', 'claude')]
}

/**
 * Work out how to start the claude CLI.
 * `override` comes from settings (or TABLETOP_TEST_CLAUDE_BIN in tests).
 */
export function resolveClaude(override?: string, platform: NodeJS.Platform = process.platform): string | null {
  if (override) return existsSync(override) ? override : null
  return findOnPath('claude', process.env, platform) ?? knownLocations(platform).find((p) => existsSync(p)) ?? null
}

/** Batch files can't be spawned directly by ConPTY; run them through cmd.exe. */
export function toCommand(file: string, args: string[], platform: NodeJS.Platform = process.platform): Command {
  if (platform === 'win32' && /\.(cmd|bat)$/i.test(file)) {
    return { file: process.env.ComSpec ?? 'cmd.exe', args: ['/d', '/s', '/c', file, ...args] }
  }
  return { file, args }
}
