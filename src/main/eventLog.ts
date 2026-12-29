import { promises as fs } from 'node:fs'
import path from 'node:path'
import { atomicWriteJson, exists, readText } from './fileStore'

export interface TableEvent {
  seq: number
  time: string
  type: 'move' | 'roll' | 'initiative' | 'journal' | 'npc' | 'sheet' | 'door' | 'token' | 'effect' | 'map' | 'shop' | 'handout' | 'image' | 'other'
  text: string
}

/** Claude Code caps hook context at 10,000 characters; stay safely under it. */
export const HOOK_CONTEXT_LIMIT = 9000

async function readJsonl<T>(file: string): Promise<T[]> {
  if (!(await exists(file))) return []
  const out: T[] = []
  for (const line of (await readText(file)).split(/\r?\n/)) {
    if (!line.trim()) continue
    try {
      out.push(JSON.parse(line) as T)
    } catch {
      // skip a damaged line rather than lose the whole log
    }
  }
  return out
}

export async function appendJsonl(file: string, value: unknown): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.appendFile(file, JSON.stringify(value) + '\n', 'utf8')
}

export { readJsonl }

/**
 * the player's actions for the GM, in logs/events.jsonl. Each event is delivered to the GM once,
 * through the prompt hook (or get_events). What has been delivered is kept in
 * logs/events-delivered.json, so it survives restarts.
 */
export class EventLog {
  private events: TableEvent[] = []
  private delivered = 0
  private queue: Promise<unknown> = Promise.resolve()

  constructor(readonly dir: string) {}

  get file(): string {
    return path.join(this.dir, 'logs', 'events.jsonl')
  }
  private get cursorFile(): string {
    return path.join(this.dir, 'logs', 'events-delivered.json')
  }

  async load(): Promise<void> {
    this.events = await readJsonl<TableEvent>(this.file)
    try {
      const c = JSON.parse(await readText(this.cursorFile)) as { delivered?: number }
      this.delivered = Number(c.delivered) || 0
    } catch {
      // No cursor yet: everything already in the log predates this app session's GM, so count it delivered.
      this.delivered = this.lastSeq
    }
  }

  get lastSeq(): number {
    return this.events.length ? this.events[this.events.length - 1].seq : 0
  }

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.queue.then(fn, fn)
    this.queue = p.catch(() => undefined)
    return p
  }

  append(type: TableEvent['type'], text: string): Promise<TableEvent> {
    return this.serial(async () => {
      const ev: TableEvent = { seq: this.lastSeq + 1, time: new Date().toISOString(), type, text }
      await appendJsonl(this.file, ev)
      this.events.push(ev)
      return ev
    })
  }

  undelivered(): TableEvent[] {
    return this.events.filter((e) => e.seq > this.delivered)
  }

  history(last: number): TableEvent[] {
    return this.events.slice(-Math.max(1, last))
  }

  private markDelivered(seq: number): Promise<void> {
    return this.serial(async () => {
      if (seq <= this.delivered) return
      this.delivered = seq
      await atomicWriteJson(this.cursorFile, { schemaVersion: 1, delivered: seq })
    })
  }

  /**
   * Text for the GM listing everything since its last turn, then marked delivered.
   * Oldest events are dropped first if the text would be too long.
   */
  async takeForGm(limit = HOOK_CONTEXT_LIMIT): Promise<string | null> {
    const pending = this.undelivered()
    if (!pending.length) return null
    const head = 'Table events since your last turn (from the Solo Tabletop app):'
    const lines = pending.map((e) => `- ${e.text}`)
    let skipped = 0
    const tail = (): string =>
      skipped ? `\n(${skipped} older event${skipped === 1 ? '' : 's'} not shown; call get_events with last=${pending.length} to see them.)` : ''
    while (lines.length > 1 && head.length + lines.join('\n').length + tail().length + 2 > limit) {
      lines.shift()
      skipped++
    }
    let body = lines.join('\n')
    if (head.length + body.length + tail().length + 2 > limit) body = body.slice(0, limit - head.length - tail().length - 5) + '…'
    await this.markDelivered(pending[pending.length - 1].seq)
    return `${head}\n${body}${tail()}`
  }
}
