import { EventEmitter } from 'node:events'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { watch, type FSWatcher } from 'chokidar'
import { atomicWriteText, hashText, jsonText, readText } from './fileStore'

/** Something is wrong with the table's files or a request about them; the message is written for the GM and the player. */
export class TableError extends Error {}

type Issue = { path: PropertyKey[]; message: string }

/** Turn zod issues into something the GM can act on: which item, which field, what's wrong. */
export function describeIssues(issues: Issue[], json: unknown): string {
  return issues
    .slice(0, 5)
    .map((i) => {
      const p = i.path.map(String)
      if (p[0] === 'map' && p[1] !== undefined) {
        const shape = (json as { map?: { type?: string }[] })?.map?.[Number(p[1])]
        const field = p.slice(2).join('.')
        return `map shape #${Number(p[1]) + 1} (${shape?.type ?? 'unknown type'})${field ? `, field "${field}"` : ''}: ${i.message}`
      }
      if (p[0] === 'tokens' && p[1] !== undefined) {
        const tok = (json as { tokens?: { name?: string }[] })?.tokens?.[Number(p[1])]
        const field = p.slice(2).join('.')
        return `token #${Number(p[1]) + 1}${tok?.name ? ` "${tok.name}"` : ''}${field ? `, field "${field}"` : ''}: ${i.message}`
      }
      return `${p.join('.') || '(file)'}: ${i.message}`
    })
    .join('; ')
}

/** Runs jobs one after another, so two changes at once can't lose one of them. */
export class Queue {
  private last: Promise<unknown> = Promise.resolve()

  run<R>(job: () => Promise<R>): Promise<R> {
    const p = this.last.then(job, job)
    this.last = p.catch(() => undefined)
    return p
  }
}

/**
 * Watches one file, or the files with one ending in a folder, and tells the store only about text it doesn't have.
 *
 * The store calls `has` whenever it takes a text into memory and announces it (after a load or its own write). A
 * change on disk is passed on when the text differs from that, so the app's own writes don't echo, and an outside
 * edit that is undone again is still seen. (Comparing with the last text the app *wrote* misses that second case.)
 */
export class FileWatch {
  private watcher: FSWatcher | null = null
  private known = new Map<string, string>()

  constructor(
    private target: string,
    /** For a folder: the ending of the files that count, such as ".json". */
    private ending?: string
  ) {}

  /** The store now holds this text and has told everyone. */
  has(file: string, text: string): void {
    this.known.set(path.resolve(file), hashText(text))
  }

  /** The store read the file without telling anyone: pass on the next change, unless this text is the one it announced. */
  readQuietly(file: string, text: string): void {
    if (this.known.get(path.resolve(file)) !== hashText(text)) this.forget(file)
  }

  forget(file: string): void {
    this.known.delete(path.resolve(file))
  }

  /** Start watching; resolves when the watcher is ready. */
  async start(on: { text: (file: string, text: string) => void | Promise<void>; gone?: (file: string) => void }): Promise<void> {
    await this.close()
    const counts = (file: string): boolean => !this.ending || file.toLowerCase().endsWith(this.ending)
    const changed = async (file: string): Promise<void> => {
      if (!counts(file)) return
      let text: string
      try {
        text = await readText(file)
      } catch {
        return
      }
      if (this.known.get(path.resolve(file)) !== hashText(text)) await on.text(file, text)
    }
    this.watcher = watch(this.target, {
      ignoreInitial: true,
      ...(this.ending ? { depth: 0 } : {}),
      awaitWriteFinish: { stabilityThreshold: 80, pollInterval: 20 }
    })
    this.watcher
      .on('add', (f) => void changed(f))
      .on('change', (f) => void changed(f))
      .on('unlink', (f) => {
        if (!counts(f)) return
        this.forget(f)
        on.gone?.(f)
      })
    await new Promise<void>((resolve) => this.watcher!.once('ready', () => resolve()))
  }

  async close(): Promise<void> {
    await this.watcher?.close()
    this.watcher = null
  }
}

/**
 * A folder of JSON files of one kind (sheets/, cards/, maps/, loot/, tokens/), validated, watched and kept in memory.
 * The files are the source of truth: our writes are atomic, and edits by anyone else (the GM's file tools, a text
 * editor) are picked up. A broken file keeps its last good version and the problem is reported. Events: 'change'.
 */
export abstract class JsonFolder<T> extends EventEmitter {
  protected items = new Map<string, T>()
  protected errors = new Map<string, string>()
  protected queue = new Queue()
  private files: FileWatch

  constructor(
    readonly dir: string,
    /** What the folder is called in messages. */
    protected folder: string,
    private maxBytes: number
  ) {
    super()
    this.files = new FileWatch(dir, '.json')
  }

  /** Check a file's contents; throws a TableError that says what is wrong. */
  protected abstract parse(json: unknown, id: string): T

  protected idOf(file: string): string {
    return path.basename(file, '.json')
  }

  protected fileFor(id: string): string {
    return path.join(this.dir, `${id}.json`)
  }

  private takeText(id: string, text: string): void {
    try {
      if (Buffer.byteLength(text) > this.maxBytes) throw new TableError(`${this.folder}/${id}.json is too big (over ${this.maxBytes / 1_000_000} MB).`)
      this.items.set(id, this.parse(JSON.parse(text), id))
      this.errors.delete(id)
    } catch (err) {
      // Keep the last good version on screen.
      this.errors.set(id, err instanceof SyntaxError ? `${this.folder}/${id}.json is not valid JSON: ${err.message}` : (err as Error).message)
    }
  }

  private async read(file: string): Promise<string | null> {
    const id = this.idOf(file)
    try {
      return await readText(file)
    } catch (err) {
      // A file that is briefly locked keeps the version in memory.
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT' && !this.items.has(id)) this.errors.set(id, `${this.folder}/${id}.json can't be read: ${(err as Error).message}`)
      return null
    }
  }

  async load(): Promise<void> {
    this.items.clear()
    this.errors.clear()
    const names = (await fs.readdir(this.dir).catch(() => [] as string[])).filter((n) => n.toLowerCase().endsWith('.json'))
    for (const n of names.sort()) {
      const file = path.join(this.dir, n)
      const text = await this.read(file)
      if (text === null) continue
      this.takeText(this.idOf(file), text)
      this.files.has(file, text)
    }
    this.emit('change')
  }

  /** Read one file again before changing it, so an edit the watcher hasn't delivered yet is never overwritten. */
  protected async refresh(id: string): Promise<void> {
    const file = this.fileFor(id)
    const text = await this.read(file)
    if (text === null) return
    this.takeText(id, text)
    this.files.readQuietly(file, text)
  }

  /** Write one item (already checked), keep it and tell everyone. */
  protected async store(id: string, item: T): Promise<void> {
    const file = this.fileFor(id)
    const text = jsonText(item)
    await atomicWriteText(file, text)
    this.items.set(id, item)
    this.errors.delete(id)
    this.files.has(file, text)
    this.emit('change')
  }

  async watch(): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true })
    await this.files.start({
      text: (file, text) => {
        this.takeText(this.idOf(file), text)
        this.files.has(file, text)
        this.emit('change')
      },
      gone: (file) => {
        const id = this.idOf(file)
        const had = this.items.delete(id)
        if (this.errors.delete(id) || had) this.emit('change')
      }
    })
  }

  close(): Promise<void> {
    return this.files.close()
  }

  problems(): string[] {
    return [...this.errors.values()]
  }
}
