import { promises as fs } from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { safeFolderName, stamp } from './campaign'
import { walkFolder, writeZip } from './zip'
import { atomicWriteJson, exists, friendlyReason, readText } from './fileStore'
import type { AutosaveInfo, AutosaveSettings } from '../shared/campaigns'

/**
 * Autosave (Phase 8): every few minutes, and when a campaign is closed, the whole campaign folder is zipped into
 * `<autosave root>/<campaign folder>/` if anything in it changed since the last autosave. The newest `keep` autosaves of
 * a campaign are kept, plus the last one of each day for two weeks and of each week for two months; the app deletes
 * nothing else (the player's own backups are never touched).
 */

export const AUTOSAVE_DEFAULTS: AutosaveSettings = { enabled: true, minutes: 10, keep: 20 }
export const AUTOSAVE_MINUTES = [5, 10, 15, 30, 60]

const AUTOSAVE_RE = /^(.*)-autosave-(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})-(\d{2})(?:-(\d+))?\.zip$/
const LAST_FILE = 'last-autosave.json'

export function cleanAutosaveSettings(v: unknown): AutosaveSettings {
  const s = (v && typeof v === 'object' ? v : {}) as Partial<AutosaveSettings>
  return {
    enabled: typeof s.enabled === 'boolean' ? s.enabled : AUTOSAVE_DEFAULTS.enabled,
    minutes: typeof s.minutes === 'number' && AUTOSAVE_MINUTES.includes(s.minutes) ? s.minutes : AUTOSAVE_DEFAULTS.minutes,
    keep: typeof s.keep === 'number' && Number.isInteger(s.keep) && s.keep >= 1 && s.keep <= 200 ? s.keep : AUTOSAVE_DEFAULTS.keep
  }
}

/** The folder that holds one campaign's autosaves. */
export function autosaveFolder(root: string, campaignDir: string): string {
  return path.join(root, safeFolderName(path.basename(path.resolve(campaignDir))) || 'Campaign')
}

/** A short fingerprint of every file's name, size and last change (temp files and links left out). */
export async function campaignFingerprint(campaignDir: string): Promise<string> {
  const walk = await walkFolder(campaignDir)
  const h = createHash('sha256')
  for (const f of walk.files) h.update(`${f.name}\u0000${f.size ?? -1}\u0000${Math.round(f.mtimeMs ?? 0)}\n`)
  return h.digest('hex').slice(0, 32)
}

/** This campaign's autosaves, newest first. */
export async function listAutosaves(root: string, campaignDir: string): Promise<AutosaveInfo[]> {
  const dir = autosaveFolder(root, campaignDir)
  let names: string[]
  try {
    names = await fs.readdir(dir)
  } catch {
    return []
  }
  const out: AutosaveInfo[] = []
  for (const n of names) {
    const m = AUTOSAVE_RE.exec(n)
    if (!m) continue
    try {
      const st = await fs.stat(path.join(dir, n))
      if (!st.isFile()) continue
      const time = new Date(+m[2], +m[3] - 1, +m[4], +m[5], +m[6], +m[7]).getTime() + Number(m[8] ?? 1) - 1
      out.push({ file: path.join(dir, n), name: n, size: st.size, time })
    } catch {
      // gone
    }
  }
  return out.sort((a, b) => b.time - a.time || b.name.localeCompare(a.name))
}

/** Zip the campaign into its autosave folder if it changed; then tidy up the old ones. */
export async function autosaveNow(
  root: string,
  campaignDir: string,
  keep: number,
  opts: { force?: boolean; when?: Date } = {}
): Promise<AutosaveInfo | null> {
  const dir = autosaveFolder(root, campaignDir)
  const rel = path.relative(path.resolve(campaignDir), path.resolve(dir))
  if (!rel.startsWith('..') && !path.isAbsolute(rel)) throw new Error("The autosave folder can't be inside the campaign folder.")
  const print = await campaignFingerprint(campaignDir)
  const last = await readLast(dir)
  if (!opts.force && last === print) return null
  await fs.mkdir(dir, { recursive: true })
  const when = opts.when ?? new Date()
  const first = `${safeFolderName(path.basename(path.resolve(campaignDir))) || 'Campaign'}-autosave-${stamp(when)}.zip`
  let name = first
  for (let i = 2; await exists(path.join(dir, name)); i++) name = first.replace(/\.zip$/, `-${i}.zip`)
  const walk = await walkFolder(campaignDir)
  const file = path.join(dir, name)
  const r = await writeZip(file, walk.files)
  await atomicWriteJson(path.join(dir, LAST_FILE), { fingerprint: print, file: name, time: when.toISOString() })
  await prune(root, campaignDir, keep, when)
  return { file, name, size: r.bytes, time: when.getTime() }
}

const KEEP_DAYS = 14
const KEEP_WEEKS_DAYS = 62

/** Which saves (newest first) stay: the newest `newest`, the last of each day for two weeks, and of each week for two months. */
export function savesToKeep<T extends { time: number }>(all: T[], newest: number, now: Date): T[] {
  const midnight = (ms: number): number => new Date(ms).setHours(0, 0, 0, 0)
  const daysAgo = (ms: number): number => Math.round((midnight(now.getTime()) - midnight(ms)) / 86_400_000)
  // Weeks start on Monday.
  const week = (ms: number): number => {
    const d = new Date(midnight(ms))
    return d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  }
  const seen = new Set<string>()
  const first = (key: string): boolean => !seen.has(key) && !!seen.add(key)
  return all.filter((s, i) => {
    const ago = daysAgo(s.time)
    const lastOfWeek = first(`week ${week(s.time)}`)
    const lastOfDay = first(`day ${midnight(s.time)}`)
    return i < Math.max(1, newest) || (ago < KEEP_DAYS && lastOfDay) || (ago < KEEP_WEEKS_DAYS && lastOfWeek)
  })
}

async function prune(root: string, campaignDir: string, keep: number, now: Date): Promise<void> {
  const all = await listAutosaves(root, campaignDir)
  const stay = new Set(savesToKeep(all, keep, now))
  for (const old of all) if (!stay.has(old)) await fs.rm(old.file, { force: true }).catch(() => undefined)
}

async function readLast(dir: string): Promise<string | null> {
  try {
    const v = JSON.parse(await readText(path.join(dir, LAST_FILE))) as { fingerprint?: unknown }
    return typeof v.fingerprint === 'string' ? v.fingerprint : null
  } catch {
    return null
  }
}

/** Runs autosaves for the open campaign on a timer. One save at a time. */
export class Autosaver {
  private dir: string | null = null
  private timer: NodeJS.Timeout | null = null
  private running: Promise<AutosaveInfo | null> | null = null
  lastSaved: AutosaveInfo | null = null
  lastError: string | null = null

  constructor(private o: { root: () => string; settings: () => AutosaveSettings; onSaved?: (info: AutosaveInfo) => void; onProblem?: (error: string | null) => void }) {}

  /** Start watching a campaign (call after it is open). */
  start(campaignDir: string): void {
    this.dir = campaignDir
    this.lastError = null
    this.reschedule()
  }

  /** Restart the timer after the settings changed. */
  reschedule(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    const s = this.o.settings()
    if (!this.dir || !s.enabled) return
    this.timer = setInterval(() => void this.save().catch(() => undefined), s.minutes * 60_000)
    this.timer.unref?.()
  }

  /** Autosave now if anything changed (or always, with force). */
  save(force = false): Promise<AutosaveInfo | null> {
    if (this.running) return this.running
    const dir = this.dir
    if (!dir) return Promise.resolve(null)
    const run = async (): Promise<AutosaveInfo | null> => {
      try {
        const r = await autosaveNow(this.o.root(), dir, this.o.settings().keep, { force })
        this.lastError = null
        this.o.onProblem?.(null)
        if (r) {
          this.lastSaved = r
          this.o.onSaved?.(r)
        }
        return r
      } catch (e) {
        this.lastError = friendlyReason(e)
        this.o.onProblem?.(this.lastError)
        console.error('Autosave failed:', e)
        return null
      }
    }
    this.running = run().finally(() => (this.running = null))
    return this.running
  }

  /** Stop the timer and save one last time if autosave is on and something changed. */
  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    if (this.dir && this.o.settings().enabled) await this.save()
    this.dir = null
  }
}
