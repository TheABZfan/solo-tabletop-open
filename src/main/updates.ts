import { promises as fs, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { EventEmitter } from 'node:events'
import { atomicWriteJson } from './fileStore'
import type { BuildInfo, InstalledInfo, KeptVersion, LivePack, StagedInstall, UpdateView } from '../shared/updates'

/**
 * Updates without a full restart (see src/shared/updates.ts for the folder layout).
 *
 * The service watches the Updates folder. An installer waiting there is offered as "Update ready" and installed when
 * the app closes (or at once with Restart now). A live pack for this build is swapped in while the app runs.
 */

export const UPDATE_FILE = 'update.json'
export const INSTALLED_FILE = 'installed.json'
export const LIVE_DIR = 'live'
export const KEPT_FILE = 'kept.json'
const POLL_MS = 15_000

export interface UpdateDeps {
  /** The Updates folder (null: updates are off, as in the end-to-end tests). */
  dir: string | null
  build: BuildInfo
  /** An installed copy of the app (not development): only then is anything installed. */
  canInstall: boolean
  now?: () => Date
}

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse((await fs.readFile(file, 'utf8')).replace(/^\uFEFF/, '')) as T
  } catch {
    return null
  }
}

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string')

export function validInstall(v: unknown): v is StagedInstall {
  const o = v as StagedInstall | null
  return !!o && typeof o.build === 'string' && !!o.build && typeof o.installer === 'string' && !!o.installer && typeof o.builtAt === 'string' && isStrings(o.summary)
}

export function validPack(v: unknown): v is LivePack {
  const o = v as LivePack | null
  return !!o && typeof o.id === 'string' && !!o.id && typeof o.baseBuild === 'string' && typeof o.builtAt === 'string' && isStrings(o.summary)
}

/** The newest pack made for this build, if any. */
export function pickLivePack(packs: LivePack[], build: string): LivePack | null {
  const mine = packs.filter((p) => p.baseBuild === build)
  mine.sort((a, b) => (a.builtAt < b.builtAt ? 1 : a.builtAt > b.builtAt ? -1 : a.id < b.id ? 1 : -1))
  return mine[0] ?? null
}

/**
 * The Windows batch file that waits for the app to close, runs the installer quietly, and (for Restart now) has the
 * installer start the app again. Paths are written inside quotes, so the "&" in "Solo Tabletop" is safe; % is doubled.
 */
export function installerScript(pid: number, installer: string, relaunch: boolean): string {
  const q = (p: string): string => `"${p.replace(/%/g, '%%').replace(/"/g, '')}"`
  return [
    '@echo off',
    'set /a tries=0',
    ':wait',
    // Through a file rather than a pipe, so one stuck step can't hold up the install.
    `tasklist /FI "PID eq ${pid}" /NH >"%~dpn0.txt" 2>nul`,
    `findstr /C:" ${pid} " "%~dpn0.txt" >nul`,
    'if errorlevel 1 goto install',
    'set /a tries+=1',
    'if %tries% geq 60 goto install',
    'ping -n 2 127.0.0.1 >nul',
    'goto wait',
    ':install',
    `start "" /wait ${q(installer)} /S${relaunch ? ' --force-run' : ''}`,
    'del "%~dpn0.vbs" "%~dpn0.txt" 2>nul',
    '(goto) 2>nul & del "%~f0"',
    ''
  ].join('\r\n')
}

/**
 * A tiny VBScript that runs the batch file in a hidden console. Started straight from Electron (detached, no console),
 * cmd.exe had no console of its own, so Windows opened a visible terminal window for the tasklist and find it ran,
 * and the "find" one sat there blank (2026-12-20). wscript has no window, and Run with style 0 gives cmd a hidden
 * console that its tasklist, find and ping share. Quotes inside a VBScript string are doubled.
 */
export function hiddenLauncher(script: string): string {
  const cmd = `cmd.exe /d /c "${script.replace(/"/g, '')}"`
  return ['Set sh = CreateObject("WScript.Shell")', `sh.Run "${cmd.replace(/"/g, '""')}", 0, False`, ''].join('\r\n')
}

export class UpdateService extends EventEmitter {
  private staged: StagedInstall | null = null
  private live: LivePack | null = null
  /** This version and the one used before it, with their installers. */
  private kept: KeptVersion[] = []
  private lastLive: UpdateView['lastLive'] = null
  private installOnClose = true
  private restarting = false
  private error: string | null = null
  private timer: NodeJS.Timeout | null = null
  private checking = false

  constructor(private deps: UpdateDeps) {
    super()
  }

  get enabled(): boolean {
    return !!this.deps.dir
  }

  private now(): Date {
    return this.deps.now?.() ?? new Date()
  }

  /** The systems folder of the live pack in use (null: the installed one). */
  liveSystemsDir(): string | null {
    return this.live && this.deps.dir ? path.join(this.deps.dir, LIVE_DIR, this.live.id, 'systems') : null
  }

  /**
   * At start: an installer this build already is becomes the kept one (with the version used before it), pick this build's newest live pack, record what is installed.
   * Returns the live systems folder to use, if any.
   */
  async init(): Promise<string | null> {
    const dir = this.deps.dir
    if (!dir) return null
    await fs.mkdir(dir, { recursive: true }).catch(() => undefined)
    const staged = await readJson<unknown>(path.join(dir, UPDATE_FILE))
    if (this.deps.canInstall) await this.keepVersions(validInstall(staged) && staged.build === this.deps.build.id ? staged : null)
    this.live = pickLivePack(await this.readPacks(), this.deps.build.id)
    await this.pruneLive()
    await this.writeInstalled()
    await this.check()
    return this.liveSystemsDir()
  }

  /** Look every few seconds for a new installer or live pack. */
  startPolling(): void {
    if (!this.deps.dir || this.timer) return
    this.timer = setInterval(() => void this.check(), POLL_MS)
    this.timer.unref?.()
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  view(): UpdateView {
    const s = this.staged
    const me = this.kept.find((k) => k.build === this.deps.build.id)
    const other = this.other()
    return {
      current: this.deps.build.id,
      running: me ? { builtAt: me.builtAt, summary: me.summary } : null,
      other: other ? { build: other.build, builtAt: other.builtAt, newer: other.builtAt > (this.deps.build.builtAt ?? '') } : null,
      ready: s ? { build: s.build, builtAt: s.builtAt, summary: s.summary } : null,
      installOnClose: this.installOnClose,
      lastLive: this.lastLive,
      restarting: this.restarting,
      dev: !this.deps.canInstall,
      error: this.error
    }
  }

  setInstallOnClose(on: boolean): void {
    this.installOnClose = on
    this.emit('state', this.view())
  }

  /** Read the folder; emits 'state' when the offer changed and 'live' with a new pack's systems folder. */
  async check(): Promise<void> {
    const dir = this.deps.dir
    if (!dir || this.checking) return
    this.checking = true
    try {
      const raw = await readJson<unknown>(path.join(dir, UPDATE_FILE))
      let next: StagedInstall | null = null
      if (validInstall(raw) && raw.build !== this.deps.build.id) {
        const exe = path.join(dir, path.basename(raw.installer))
        if (await fs.stat(exe).then((s) => s.isFile(), () => false)) next = raw
      }
      const changed = (next?.build ?? null) !== (this.staged?.build ?? null)
      this.staged = next
      const pack = pickLivePack(await this.readPacks(), this.deps.build.id)
      if (pack && pack.id !== this.live?.id && (!this.live || pack.builtAt >= this.live.builtAt)) {
        const systems = path.join(dir, LIVE_DIR, pack.id, 'systems')
        if (await fs.stat(systems).then((s) => s.isDirectory(), () => false)) {
          this.live = pack
          this.lastLive = { id: pack.id, at: this.now().toISOString(), summary: pack.summary }
          await this.writeInstalled()
          this.emit('live', systems, pack)
          this.emit('state', this.view())
          return
        }
      }
      if (changed) this.emit('state', this.view())
    } finally {
      this.checking = false
    }
  }

  /**
   * Start the installer for when this process has gone: quietly, and with relaunch the installer starts the app again.
   * With `which` "other" it is the version used before this one (Go back). Returns false when there is nothing to
   * install (or this copy can't install).
   */
  launchInstaller(relaunch: boolean, which: 'staged' | 'other' = 'staged', pid = process.pid): boolean {
    const dir = this.deps.dir
    const s = which === 'other' ? this.other() : this.staged
    if (!dir || !s || !this.deps.canInstall || process.platform !== 'win32') return false
    const exe = path.join(dir, path.basename(s.installer))
    try {
      const script = path.join(os.tmpdir(), `solo-tabletop-update-${pid}.cmd`)
      // Written synchronously: this runs on the way out, after the last await.
      writeFileSync(script, installerScript(pid, exe, relaunch), 'utf8')
      const launcher = script.replace(/\.cmd$/, '.vbs')
      writeFileSync(launcher, hiddenLauncher(script), 'utf8')
      const child = spawn('wscript.exe', ['//B', '//Nologo', launcher], { detached: true, stdio: 'ignore', windowsHide: true })
      child.unref()
      return true
    } catch (err) {
      this.error = `The update could not start: ${(err as Error).message}`
      return false
    }
  }

  markRestarting(): void {
    this.restarting = true
    this.emit('state', this.view())
  }

  /** Whether quitting should install (the player hasn't said "not this time", and there is an installer). */
  wantsInstallOnQuit(): boolean {
    return this.installOnClose && !!this.staged && this.deps.canInstall
  }

  private async readPacks(): Promise<LivePack[]> {
    const dir = this.deps.dir
    if (!dir) return []
    const root = path.join(dir, LIVE_DIR)
    const names = await fs.readdir(root).catch(() => [] as string[])
    const out: LivePack[] = []
    for (const n of names) {
      if (n.endsWith('.partial')) continue
      const p = await readJson<unknown>(path.join(root, n, 'pack.json'))
      if (validPack(p) && p.id === n) out.push(p)
    }
    return out
  }

  /** Live packs for other builds (or older than the one in use) are no longer needed. */
  private async pruneLive(): Promise<void> {
    const dir = this.deps.dir
    if (!dir) return
    for (const p of await this.readPacks()) {
      const keep = p.baseBuild === this.deps.build.id && (!this.live || p.builtAt >= this.live.builtAt)
      if (!keep) await fs.rm(path.join(dir, LIVE_DIR, p.id), { recursive: true, force: true }).catch(() => undefined)
    }
  }

  private other(): KeptVersion | null {
    return this.kept.find((k) => k.build !== this.deps.build.id) ?? null
  }

  /**
   * Keep the installers of this version (just installed from `mine`, if given) and of the one used before it; older ones
   * are removed. After going back, the version gone back from is the other one.
   */
  private async keepVersions(mine: StagedInstall | null): Promise<void> {
    const dir = this.deps.dir
    if (!dir) return
    const raw = await readJson<unknown>(path.join(dir, KEPT_FILE))
    const before = (Array.isArray(raw) ? raw : []).filter((k): k is KeptVersion => validInstall(k) && typeof (k as KeptVersion).lastUsed === 'string')
    const me = mine ?? before.find((k) => k.build === this.deps.build.id)
    const others = before.filter((k) => k.build !== this.deps.build.id).sort((a, b) => (a.lastUsed < b.lastUsed ? 1 : -1))
    const keep: KeptVersion[] = []
    for (const k of [...(me ? [{ ...me, lastUsed: this.now().toISOString() }] : []), ...others]) {
      const isOther = k.build !== this.deps.build.id
      const file = path.join(dir, path.basename(k.installer))
      if (isOther && keep.some((x) => x.build !== this.deps.build.id)) await fs.rm(file, { force: true }).catch(() => undefined)
      else if (await fs.stat(file).then((s) => s.isFile(), () => false)) keep.push(k)
    }
    this.kept = keep
    if (keep.length || before.length) await atomicWriteJson(path.join(dir, KEPT_FILE), keep).catch(() => undefined)
    if (mine) await fs.rm(path.join(dir, UPDATE_FILE), { force: true }).catch(() => undefined)
  }

  private async writeInstalled(): Promise<void> {
    // Only an installed copy says what is installed: a development run must not mislead the staging script.
    if (!this.deps.dir || !this.deps.canInstall) return
    const info: InstalledInfo = {
      build: this.deps.build.id,
      commit: this.deps.build.commit,
      live: this.live?.id ?? null,
      liveCommit: this.live?.commit ?? null,
      startedAt: this.now().toISOString()
    }
    await atomicWriteJson(path.join(this.deps.dir, INSTALLED_FILE), info).catch(() => undefined)
  }
}

// ---------------------------------------------------------------- Restart now: same campaign, same conversation

export interface ResumeInfo {
  campaignDir: string
  at: string
}

const RESUME_FILE = 'resume-after-update.json'
const RESUME_FOR_MS = 15 * 60_000

export async function writeResume(userData: string, info: ResumeInfo): Promise<void> {
  await atomicWriteJson(path.join(userData, RESUME_FILE), info)
}

/** The resume note left by Restart now (once: it is removed), if it is recent. */
export async function takeResume(userData: string, now = new Date()): Promise<ResumeInfo | null> {
  const file = path.join(userData, RESUME_FILE)
  const r = await readJson<ResumeInfo>(file)
  await fs.rm(file, { force: true }).catch(() => undefined)
  if (!r || typeof r.campaignDir !== 'string' || typeof r.at !== 'string') return null
  const age = now.getTime() - Date.parse(r.at)
  return Number.isFinite(age) && age >= 0 && age < RESUME_FOR_MS ? r : null
}
