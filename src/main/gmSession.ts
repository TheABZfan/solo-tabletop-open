import { EventEmitter } from 'node:events'
import path from 'node:path'
import { atomicWriteText } from './fileStore'
import { readStatus, type GmMemory, type HandoverPhase, type HandoverView, type StatusInput } from '../shared/gmSession'

// The GM's conversation: notes for a fresh or compacted conversation, the memory gauge, and the
// "New session" hand-over.

export const NEW_SESSION_NOTE =
  'This is a new GM conversation: follow the start-up routine in your instructions ("Sessions and hand-over") before answering.'
export const COMPACTED_NOTE =
  'Your earlier conversation was just compacted (summarised) to free memory, so details may be gone. Before answering, ' +
  're-read the "Continuity" journal tab, gm-secrets/handover.md and the latest session digest, and use recent_log for the ' +
  'last moments. From now on, recall before you state any past detail.'

/** Typed into the console when the player presses New session. */
export const HANDOVER_REQUEST =
  '((Hand-over request from the app: the player pressed New session. Write the hand-over now, as your instructions describe ' +
  'under "Sessions and hand-over": write the session digest, update Fixed facts on cards and the "Continuity" tab, ' +
  'rewrite the "Story so far" journal tab and gm-secrets/handover.md, call backup_now, ' +
  "then call finish_handover. Don't move the story on.))"
/** The first message of the new conversation (passed to claude as its initial prompt). */
export const START_PROMPT = '((New session after a hand-over. Follow your start-up routine, then give me a short recap.))'
export const FRESH_PROMPT = '((New session. Follow your start-up routine, then give me a short recap.))'

/**
 * Notes the prompt hook adds for the GM: the first message of a conversation the app hasn't seen yet,
 * and the first message after a compaction. Each is said once.
 */
export class SessionNotes {
  private seen = new Set<string>()
  private compacted = new Set<string>()
  private summary: string | null = null
  private started: number | null = null

  constructor(private readonly now: () => number = Date.now) {}

  /** When the newest conversation the app has seen sent its first message (ms), or null. */
  startedAt(): number | null {
    return this.started
  }

  /** The app reopened a conversation it knew before: it isn't new, so it isn't told to catch up. */
  carryOn(sessionId: string, startedAt: number): void {
    this.seen.add(sessionId)
    this.started = startedAt
  }

  markCompacted(sessionId: string): void {
    if (sessionId) this.compacted.add(sessionId)
  }

  /** The previous GM's short hand-over summary, told to the next conversation once. */
  setSummary(text: string | null): void {
    this.summary = text ? text.slice(0, 1500) : null
  }

  forPrompt(sessionId: string, prompt: string): string | null {
    if (!sessionId) return null
    const notes: string[] = []
    if (!this.seen.has(sessionId)) {
      this.seen.add(sessionId)
      this.started = this.now()
      this.compacted.delete(sessionId)
      // The app's own start-up prompt already says it.
      if (!/start-up routine/i.test(prompt)) notes.push(NEW_SESSION_NOTE)
      if (this.summary) notes.push(`The previous GM's hand-over summary: ${this.summary}`)
      this.summary = null
    } else if (this.compacted.delete(sessionId)) {
      notes.push(COMPACTED_NOTE)
    }
    return notes.length ? notes.join('\n') : null
  }
}

/** Follows the status line reports into a memory gauge, and notices compactions. */
export class MemoryTracker {
  private current: GmMemory | null = null

  constructor(private onCompacted: (sessionId: string) => void = () => undefined) {}

  get memory(): GmMemory | null {
    return this.current
  }

  reset(): void {
    this.current = null
  }

  /** Returns true if the gauge changed. */
  update(input: StatusInput): boolean {
    const s = readStatus(input)
    if (!s) return false
    const prev = this.current?.sessionId === s.sessionId ? this.current : null
    let compacted = prev?.compacted ?? false
    // After /compact (by hand or automatically) the usage drops a lot, or is missing until the next reply.
    if (prev && prev.used >= 20000 && (!s.usageKnown || s.used < prev.used * 0.6)) {
      compacted = true
      this.onCompacted(s.sessionId)
    }
    const used = s.usageKnown ? s.used : 0
    const next: GmMemory = {
      sessionId: s.sessionId,
      used,
      size: s.size,
      percent: Math.min(100, Math.round((used / s.size) * 100)),
      model: s.model,
      compacted
    }
    const same = JSON.stringify(next) === JSON.stringify(this.current)
    this.current = next
    return !same
  }
}

export interface HandoverDeps {
  /** The console is running claude. */
  running(): boolean
  /** Type into the console. */
  write(data: string): void
  /** Restart the console with this first message. */
  restart(prompt: string): Promise<void>
  /** A line for the table log. */
  log?(text: string): void
  now?(): number
  /** Wait after finish_handover before restarting (the GM's last words reach the screen). */
  finishDelayMs?: number
  /** Between typing the request and pressing Enter. */
  typeDelayMs?: number
  /** "Restart anyway" is offered after this long. */
  forceAfterMs?: number
}

/**
 * The New session flow:
 * idle → (New session) → handing-over → (finish_handover) → restarting → (3 s, console restarted) → idle.
 * Cancel goes back to idle; Restart anyway restarts at once. With no console running, New session restarts at once.
 */
export class HandoverController extends EventEmitter {
  private phase: HandoverPhase = 'idle'
  private since: number | null = null
  private cancelled = false
  private timers = new Set<NodeJS.Timeout>()

  constructor(private deps: HandoverDeps) {
    super()
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now()
  }

  view(): HandoverView {
    return {
      phase: this.phase,
      since: this.since,
      forceAt: this.phase === 'handing-over' && this.since !== null ? this.since + (this.deps.forceAfterMs ?? 5 * 60_000) : null
    }
  }

  private set(phase: HandoverPhase): void {
    this.phase = phase
    if (phase === 'idle') this.since = null
    this.emit('change', this.view())
  }

  private later(ms: number, fn: () => void): void {
    const t = setTimeout(() => {
      this.timers.delete(t)
      fn()
    }, ms)
    this.timers.add(t)
  }

  private clearTimers(): void {
    for (const t of this.timers) clearTimeout(t)
    this.timers.clear()
  }

  private async restartNow(prompt: string, line: string): Promise<void> {
    this.clearTimers()
    this.set('restarting')
    try {
      await this.deps.restart(prompt)
      this.deps.log?.(line)
    } finally {
      this.set('idle')
    }
  }

  /** The player pressed New session (after confirming). */
  async start(): Promise<'handing-over' | 'fresh' | 'busy'> {
    if (this.phase !== 'idle') return 'busy'
    this.cancelled = false
    if (!this.deps.running()) {
      await this.restartNow(FRESH_PROMPT, 'A new GM session started.')
      return 'fresh'
    }
    this.since = this.now()
    this.set('handing-over')
    this.deps.write(HANDOVER_REQUEST)
    this.later(this.deps.typeDelayMs ?? 400, () => this.deps.write('\r'))
    return 'handing-over'
  }

  /** The GM called finish_handover. Returns the tool's answer. */
  finish(): string {
    if (this.phase === 'restarting') return 'The console is already restarting.'
    if (this.cancelled && this.phase === 'idle') {
      this.cancelled = false
      return 'The player cancelled the new session, so this conversation carries on. The hand-over files are saved; continue the game.'
    }
    this.clearTimers()
    this.set('restarting')
    this.later(this.deps.finishDelayMs ?? 3000, () => void this.restartNow(START_PROMPT, 'The GM handed over; a new GM session started.'))
    return 'Hand-over received. The console restarts in a few seconds with a fresh conversation; stop here and say nothing more.'
  }

  /** The player pressed Cancel while the GM was writing the hand-over. */
  cancel(): boolean {
    if (this.phase !== 'handing-over') return false
    this.clearTimers()
    this.cancelled = true
    this.set('idle')
    return true
  }

  /** The player pressed Restart anyway (the GM never called finish_handover). */
  async restartAnyway(): Promise<boolean> {
    if (this.phase !== 'handing-over') return false
    await this.restartNow(START_PROMPT, 'A new GM session started (the hand-over was not confirmed).')
    return true
  }

  /** The console was restarted some other way (Restart GM console, another campaign). */
  reset(): void {
    if (this.phase === 'restarting') return
    this.clearTimers()
    this.cancelled = false
    if (this.phase !== 'idle') this.set('idle')
  }

  dispose(): void {
    this.clearTimers()
  }
}

// ---------------------------------------------------------------- the status line command

/**
 * Claude Code's status line command. It runs with the app's own Node (Electron as Node), reads the status JSON
 * Claude Code gives it, posts the parts the gauge needs to the app's local server (address and per-launch token
 * come from the console's environment; nothing secret is written to disk) and prints a short line.
 */
export const STATUS_SCRIPT = String.raw`// Solo Tabletop: reports the GM's memory use to the app. Written by the app on every start.
'use strict'
const http = require('http')
let raw = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (d) => { if (raw.length < 200000) raw += d })
process.stdin.on('end', () => {
  let j = {}
  try { j = JSON.parse(raw) } catch {}
  const cw = j.context_window || {}
  const u = cw.current_usage || null
  const size = Number(cw.context_window_size) || 0
  const used = u ? (Number(u.input_tokens) || 0) + (Number(u.cache_creation_input_tokens) || 0) + (Number(u.cache_read_input_tokens) || 0) : 0
  const pct = size ? Math.round((used / size) * 100) : null
  const line = 'GM memory ' + (u && pct !== null ? pct + '%' : '–')
  const body = JSON.stringify({ session_id: j.session_id, model: j.model, context_window: cw })
  const done = () => { process.stdout.write(line); process.exit(0) }
  let url
  try { url = new URL(process.env.TABLETOP_MCP_URL || '') } catch { return done() }
  const req = http.request({ host: url.hostname, port: url.port, path: '/hooks/status', method: 'POST', timeout: 1500,
    headers: { authorization: 'Bearer ' + (process.env.TABLETOP_MCP_TOKEN || ''), 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } },
    (res) => { res.resume(); res.on('end', done) })
  req.on('error', done)
  req.on('timeout', () => { req.destroy(); done() })
  req.end(body)
})
`

export const STATUS_SCRIPT_NAME = 'gm-status.js'

/**
 * The command Claude Code runs. On Windows it runs through Git Bash (checked on the player's PC with claude 2.1.332):
 * forward slashes and double quotes keep "&" and spaces safe, and the variable makes the app's exe run the script
 * as plain Node instead of opening a second window. In any other shell the command just fails (no gauge).
 */
export function statusCommand(nodeExe: string, script: string): string {
  const q = (p: string): string => `"${p.split('\\').join('/').replace(/(["$\x60\\])/g, '\\$1')}"`
  return `ELECTRON_RUN_AS_NODE=1 ${q(nodeExe)} ${q(script)}`
}

export async function writeStatusScript(runDir: string): Promise<string> {
  const file = path.join(runDir, STATUS_SCRIPT_NAME)
  await atomicWriteText(file, STATUS_SCRIPT)
  return file
}
