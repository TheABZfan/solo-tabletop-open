import { EventEmitter } from 'node:events'
import path from 'node:path'
import type { z } from 'zod'
import { atomicWriteText, exists, jsonText, readText } from './fileStore'
import { FileWatch, Queue, TableError, describeIssues } from './watchedFiles'

export { TableError, describeIssues }

export interface JsonStoreOptions<T> {
  /** Extra checks after the schema; throw an Error with a helpful message to reject. */
  validate?: (data: T) => void
  /** Value to use when the file doesn't exist (instead of an error). */
  whenMissing?: () => T
}

/**
 * One JSON file on disk, validated, watched and kept in memory.
 * The file is the source of truth: our writes are atomic, and edits by anyone else
 * (the GM's file tools, a text editor) are picked up by the watcher.
 * A broken file keeps the last good version and reports the problem.
 */
export class JsonStore<S extends z.ZodTypeAny> extends EventEmitter {
  private data: z.infer<S> | null = null
  private error: string | null = null
  private disk: FileWatch
  private queue = new Queue()

  constructor(
    readonly file: string,
    private schema: S,
    private opts: JsonStoreOptions<z.infer<S>> = {}
  ) {
    super()
    this.disk = new FileWatch(file)
  }

  get current(): z.infer<S> | null {
    return this.data
  }

  get lastError(): string | null {
    return this.error
  }

  protected get name(): string {
    return path.basename(this.file)
  }

  /** Read the file. `quiet` skips the change event (used before our own writes). */
  async load(quiet = false): Promise<void> {
    if (this.opts.whenMissing && !(await exists(this.file))) {
      this.data = this.opts.whenMissing()
      this.error = null
      this.disk.forget(this.file)
      if (!quiet) this.emit('change')
      return
    }
    let text: string
    try {
      text = await readText(this.file)
    } catch (err) {
      this.setError(`Can't read ${this.name}: ${(err as Error).message}`)
      return
    }
    if (quiet) this.disk.readQuietly(this.file, text)
    else this.disk.has(this.file, text)
    this.applyText(text, quiet)
  }

  /** Check a candidate value; returns the parsed value or throws TableError. */
  parse(json: unknown): z.infer<S> {
    const parsed = this.schema.safeParse(json)
    if (!parsed.success) throw new TableError(`${this.name} has problems: ${describeIssues(parsed.error.issues, json)}`)
    try {
      this.opts.validate?.(parsed.data)
    } catch (err) {
      throw new TableError(`${this.name}: ${(err as Error).message}`)
    }
    return parsed.data
  }

  private applyText(text: string, quiet = false): void {
    let json: unknown
    try {
      json = JSON.parse(text)
    } catch (err) {
      this.setError(`${this.name} is not valid JSON: ${(err as Error).message}`)
      return
    }
    try {
      this.data = this.parse(json)
    } catch (err) {
      this.setError((err as Error).message)
      return
    }
    this.error = null
    if (!quiet) this.emit('change')
  }

  private setError(message: string): void {
    // Keep the last good version on screen; just report the problem.
    this.error = message
    this.emit('change')
  }

  async watch(): Promise<void> {
    await this.disk.start({
      text: (file, text) => {
        this.disk.has(file, text)
        this.applyText(text)
      },
      gone: this.opts.whenMissing ? () => void this.load() : undefined
    })
  }

  close(): Promise<void> {
    return this.disk.close()
  }

  /**
   * Change the file. Serialised so concurrent calls can't lose updates, and re-read first
   * so we never overwrite an edit the watcher hasn't delivered yet.
   */
  update<R>(fn: (cur: z.infer<S>) => { next: z.infer<S>; result: R } | Promise<{ next: z.infer<S>; result: R }>): Promise<R> {
    return this.queue.run(async () => {
      await this.load(true)
      if (!this.data) throw new TableError(this.error ?? `${this.name} is not loaded.`)
      if (this.error) throw new TableError(`${this.error} Fix the file first.`)
      const { next, result } = await fn(this.data)
      const checked = this.parse(next)
      const text = jsonText(checked)
      await atomicWriteText(this.file, text)
      this.disk.has(this.file, text)
      this.data = checked
      this.error = null
      this.emit('change')
      return result
    })
  }
}
