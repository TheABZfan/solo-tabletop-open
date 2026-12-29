import path from 'node:path'
import { appendJsonl, readJsonl } from './eventLog'
import type { LogLine } from '../shared/stage'

const KEEP = 300

/**
 * The table log: one line for everything the player could see happen, in the order it happened
 * (logs/table-log.jsonl). Each line is also copied to the day's Session log journal tab.
 */
export class TableLog {
  private lines: LogLine[] = []
  private seq = 0
  private queue: Promise<unknown> = Promise.resolve()

  constructor(
    readonly dir: string,
    private onLine: (line: LogLine) => Promise<void> = async () => undefined
  ) {}

  get file(): string {
    return path.join(this.dir, 'logs', 'table-log.jsonl')
  }

  async load(): Promise<void> {
    const all = await readJsonl<LogLine>(this.file)
    this.lines = all.slice(-KEEP)
    this.seq = all.length ? Math.max(...all.slice(-50).map((l) => Number(l.seq) || 0)) : 0
  }

  recent(n = KEEP): LogLine[] {
    return this.lines.slice(-n)
  }

  /** Resolves when every line so far is on disk. */
  settled(): Promise<unknown> {
    return this.queue
  }

  append(who: LogLine['who'], kind: LogLine['kind'], text: string): Promise<LogLine> {
    const run = async (): Promise<LogLine> => {
      const line: LogLine = { seq: ++this.seq, time: new Date().toISOString(), who, kind, text }
      await appendJsonl(this.file, line)
      this.lines = [...this.lines, line].slice(-KEEP)
      try {
        await this.onLine(line)
      } catch (err) {
        console.error('[table-log] could not write the session log', err)
      }
      return line
    }
    const p = this.queue.then(run, run)
    this.queue = p.catch(() => undefined)
    return p
  }
}
