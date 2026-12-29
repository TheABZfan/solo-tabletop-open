// A small crash log for the app, kept in <userData>/logs/.
//
// - crash.log: one line per event (start, clean exit, a window or helper process that died, uncaught errors,
//   and "the last run ended without closing" with its last memory readings). Written synchronously so a line
//   survives the app dying straight after it.
// - running.json: a marker written while the app runs, with the last few memory readings. A clean quit deletes it;
//   if it is still there at the next start, the previous run died, and the log says so.
// - Native crash dumps (crashReporter, never uploaded) go to Electron's crashDumps folder; new ones are named in the log.
import { app, crashReporter, type WebContents } from 'electron'
import fs from 'node:fs'
import path from 'node:path'

const MAX_LOG_BYTES = 1_000_000
const BEAT_MS = 60_000
const BEATS_KEPT = 10

export interface Beat {
  time: string
  /** Main process resident memory, MB. */
  mainMb: number
  /** Main process JS heap in use, MB. */
  heapMb: number
  /** Working set of every app process together, MB, and the biggest ones by type. */
  totalMb: number
  byType: Record<string, number>
}

interface Marker {
  pid: number
  version: string
  started: string
  beats: Beat[]
}

let dir = ''
let logFile = ''
let markerFile = ''
let marker: Marker | null = null
let timer: NodeJS.Timeout | null = null

export function crashLogDir(): string {
  return dir
}

/** Append one line to crash.log (rotating to crash.old.log past ~1 MB). Never throws. */
export function logLine(text: string): void {
  if (!logFile) return
  try {
    try {
      if (fs.statSync(logFile).size > MAX_LOG_BYTES) fs.renameSync(logFile, path.join(dir, 'crash.old.log'))
    } catch {
      // no log yet
    }
    fs.appendFileSync(logFile, `${new Date().toISOString()} ${text.replace(/\r?\n/g, '\n    ')}\n`)
  } catch {
    // a log that can't be written must never take the app down with it
  }
}

const mb = (bytes: number): number => Math.round(bytes / 1048576)

/** One memory reading of the whole app. */
export function takeBeat(): Beat {
  const m = process.memoryUsage()
  const byType: Record<string, number> = {}
  let total = 0
  for (const p of app.getAppMetrics()) {
    const kb = p.memory?.workingSetSize ?? 0
    total += kb
    const key = p.type === 'Utility' && p.serviceName ? `Utility:${p.serviceName}` : p.type
    byType[key] = (byType[key] ?? 0) + Math.round(kb / 1024)
  }
  return { time: new Date().toISOString(), mainMb: mb(m.rss), heapMb: mb(m.heapUsed), totalMb: Math.round(total / 1024), byType }
}

export function formatBeat(b: Beat): string {
  const parts = Object.entries(b.byType)
    .sort((a, c) => c[1] - a[1])
    .map(([k, v]) => `${k} ${v}`)
    .join(', ')
  return `${b.time} all ${b.totalMb} MB (main ${b.mainMb}, heap ${b.heapMb}; ${parts})`
}

function writeMarker(): void {
  if (!marker || !markerFile) return
  try {
    fs.writeFileSync(markerFile, JSON.stringify(marker, null, 1))
  } catch {
    // ignore
  }
}

function listDumps(): Map<string, number> {
  const out = new Map<string, number>()
  const walk = (d: string, depth: number): void => {
    let entries: fs.Dirent[] = []
    try {
      entries = fs.readdirSync(d, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      const p = path.join(d, e.name)
      if (e.isDirectory() && depth < 3) walk(p, depth + 1)
      else if (e.isFile() && e.name.endsWith('.dmp')) {
        try {
          out.set(p, fs.statSync(p).mtimeMs)
        } catch {
          // ignore
        }
      }
    }
  }
  try {
    walk(app.getPath('crashDumps'), 0)
  } catch {
    // no crash dump folder
  }
  return out
}

/**
 * Start the crash log. Call once, early (before app ready is fine), after userData is set.
 * Returns what the previous run left behind, if it died, so the caller can mention it.
 */
export function startCrashLog(): { previousRunDied: boolean } {
  dir = path.join(app.getPath('userData'), 'logs')
  logFile = path.join(dir, 'crash.log')
  markerFile = path.join(dir, 'running.json')
  try {
    fs.mkdirSync(dir, { recursive: true })
  } catch {
    // logLine will quietly do nothing
  }
  try {
    crashReporter.start({ uploadToServer: false, compress: true })
  } catch (err) {
    logLine(`crash reporter could not start: ${String(err)}`)
  }

  let previousRunDied = false
  let prev: Marker | null = null
  try {
    prev = JSON.parse(fs.readFileSync(markerFile, 'utf8')) as Marker
  } catch {
    prev = null
  }
  if (prev) {
    previousRunDied = true
    const last = prev.beats[prev.beats.length - 1]
    logLine(
      `THE LAST RUN ENDED WITHOUT CLOSING (version ${prev.version}, pid ${prev.pid}, started ${prev.started}, ` +
        `last sign of life ${last?.time ?? 'none'}). Memory readings before it ended:\n` +
        (prev.beats.length ? prev.beats.map(formatBeat).join('\n') : '(none)')
    )
    const since = Date.parse(prev.started) || 0
    const dumps = [...listDumps()].filter(([, t]) => t >= since).map(([p]) => p)
    if (dumps.length) logLine(`crash dumps from that run:\n${dumps.join('\n')}`)
  }

  marker = { pid: process.pid, version: app.getVersion(), started: new Date().toISOString(), beats: [] }
  writeMarker()
  logLine(`started (version ${app.getVersion()}, Electron ${process.versions.electron}, pid ${process.pid})`)

  process.on('uncaughtExceptionMonitor', (err, origin) => {
    logLine(`uncaught error in the main process (${origin}): ${err?.stack ?? String(err)}`)
  })
  process.on('unhandledRejection', (reason) => {
    const r = reason as { stack?: string } | undefined
    logLine(`unhandled promise rejection in the main process: ${r?.stack ?? String(reason)}`)
  })
  app.on('child-process-gone', (_e, d) => {
    logLine(`helper process gone: ${d.type}${d.name ? ` (${d.name})` : ''}${d.serviceName ? ` [${d.serviceName}]` : ''}, reason ${d.reason}, exit code ${d.exitCode}. ${formatBeat(takeBeat())}`)
  })
  app.on('render-process-gone', (_e, wc, d) => {
    logLine(`page process gone (${wc.getURL().slice(0, 120)}): reason ${d.reason}, exit code ${d.exitCode}. ${formatBeat(takeBeat())}`)
  })
  app.on('will-quit', () => {
    logLine('closed normally')
    stopBeats()
    try {
      fs.rmSync(markerFile, { force: true })
    } catch {
      // ignore
    }
  })

  return { previousRunDied }
}

/** Begin memory readings (needs app ready, for getAppMetrics). */
export function startBeats(): void {
  if (timer || !marker) return
  const beat = (): void => {
    if (!marker) return
    try {
      marker.beats.push(takeBeat())
      if (marker.beats.length > BEATS_KEPT) marker.beats.splice(0, marker.beats.length - BEATS_KEPT)
      writeMarker()
    } catch {
      // ignore
    }
  }
  beat()
  timer = setInterval(beat, BEAT_MS)
  timer.unref()
}

function stopBeats(): void {
  if (timer) clearInterval(timer)
  timer = null
}

/** Log when a window stops responding or comes back. */
export function watchWindow(wc: WebContents, name: string): void {
  wc.on('unresponsive', () => logLine(`${name} window stopped responding. ${formatBeat(takeBeat())}`))
  wc.on('responsive', () => logLine(`${name} window is responding again`))
}

/**
 * Should a page that died be reloaded? Allows a few reloads, but not a crash loop:
 * at most `limit` reloads in `windowMs`.
 */
export class ReloadGuard {
  private times: number[] = []
  constructor(
    private readonly limit = 3,
    private readonly windowMs = 120_000
  ) {}
  allow(now = Date.now()): boolean {
    this.times = this.times.filter((t) => now - t < this.windowMs)
    if (this.times.length >= this.limit) return false
    this.times.push(now)
    return true
  }
}
