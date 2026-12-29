import { EventEmitter } from 'node:events'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { atomicWriteText, hashText, readText } from './fileStore'
import { parseFrontMatter, serializeFrontMatter, type FrontMatter } from '../shared/frontMatter'
import { FileWatch, Queue, TableError } from './watchedFiles'

export interface MdFile {
  id: string
  file: string
  text: string
  meta: FrontMatter
  body: string
  version: string
}

const MAX_FILE = 1_000_000

/** What one 'change' event was about: one file written or edited (with how it was before), or (undefined) anything else. */
export interface MdChange {
  file: MdFile
  /** The file before the change (undefined when it is new). */
  prev?: MdFile
}

function makeFile(id: string, file: string, text: string): MdFile {
  const { meta, body } = parseFrontMatter(text)
  return { id, file, text, meta, body, version: hashText(text).slice(0, 16) }
}

/**
 * A folder of Markdown files with front matter (journal/ or npcs/). The files are the
 * source of truth: our writes are atomic, edits by anyone else are picked up by the watcher.
 * Events: 'change' (with an MdChange when exactly one existing or new file changed; none for loads and deletions).
 */
export class MdStore extends EventEmitter {
  private files = new Map<string, MdFile>()
  private disk: FileWatch
  private queue = new Queue()
  problems: string[] = []

  constructor(readonly dir: string) {
    super()
    this.disk = new FileWatch(dir, '.md')
  }

  list(): MdFile[] {
    return [...this.files.values()].sort((a, b) => a.id.localeCompare(b.id))
  }

  get(id: string): MdFile | undefined {
    return this.files.get(id) ?? [...this.files.values()].find((f) => f.id.toLowerCase() === id.toLowerCase())
  }

  pathFor(id: string): string {
    if (!/^[A-Za-z0-9][A-Za-z0-9 _.'()-]{0,79}$/.test(id) || id.includes('..')) {
      throw new TableError(`"${id}" is not a valid page id. Use letters, digits, - and _.`)
    }
    return path.join(this.dir, `${id}.md`)
  }

  private async readOne(file: string): Promise<MdFile | null> {
    const id = path.basename(file, '.md')
    try {
      const st = await fs.stat(file)
      if (st.size > MAX_FILE) {
        this.problems = [...this.problems.filter((p) => !p.includes(path.basename(file))), `${path.basename(file)} is too big to show (over 1 MB).`]
        return null
      }
      return makeFile(id, file, await readText(file))
    } catch {
      return null
    }
  }

  async load(): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true })
    const names = (await fs.readdir(this.dir).catch(() => [] as string[])).filter((n) => n.toLowerCase().endsWith('.md'))
    const next = new Map<string, MdFile>()
    this.problems = []
    for (const n of names) {
      const f = await this.readOne(path.join(this.dir, n))
      if (!f) continue
      next.set(f.id, f)
      this.disk.has(f.file, f.text)
    }
    this.files = next
    this.emit('change')
  }

  /** Keep a file as it is now and say what changed. */
  private take(f: MdFile): void {
    const prev = this.files.get(f.id)
    this.files.set(f.id, f)
    this.disk.has(f.file, f.text)
    this.emit('change', { file: f, prev } satisfies MdChange)
  }

  async watch(): Promise<void> {
    await this.disk.start({
      text: async (file) => {
        const f = await this.readOne(file)
        if (f) this.take(f)
      },
      gone: (file) => {
        if (this.files.delete(path.basename(file, '.md'))) this.emit('change')
      }
    })
  }

  close(): Promise<void> {
    return this.disk.close()
  }

  /**
   * Change one file (or create it). Serialised, and the file is re-read first so an edit the
   * watcher hasn't delivered yet is never overwritten. `fn` gets the current file (or null)
   * and returns the new meta and body, or null to leave it alone.
   */
  update<R>(
    id: string,
    fn: (cur: MdFile | null) => { meta: FrontMatter; body: string; result: R } | null
  ): Promise<{ file: MdFile | null; result: R | null }> {
    return this.queue.run(async () => {
      const existing = this.get(id)
      const file = existing?.file ?? this.pathFor(id)
      const cur = await this.readOne(file)
      const out = fn(cur)
      if (!out) return { file: cur, result: null }
      const text = serializeFrontMatter(out.meta, out.body.endsWith('\n') ? out.body : `${out.body}\n`)
      await atomicWriteText(file, text)
      const f = makeFile(existing?.id ?? id, file, text)
      this.take(f)
      return { file: f, result: out.result }
    })
  }
}
