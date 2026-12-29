import { promises as fs } from 'node:fs'
import path from 'node:path'
import { atomicWriteText } from './fileStore'
import { JsonFolder, TableError, describeIssues } from './watchedFiles'
import { groupKey } from '../shared/spriteRules'
import { ART_ID_RE, ArtError, ArtFileSchema, artSvg, checkArt, type ArtFile, type ArtRecipe } from '../shared/tokenArt'

const MAX_FILE = 1_000_000

/**
 * Token pictures (tokens/<id>.json). The recipe is the source of truth; the .svg next to it is
 * written for people to look at and is never read back. Events: 'change'.
 *
 * Pictures made ahead for people the player hasn't met lie in gm-secrets/looks/ (the same files, no .svg). They are worn like
 * any other, but `list` leaves them out, and a picture of the same id or name in tokens/ goes first. Another campaign may
 * use the same person: `prepared` finds their pictures by name in every campaign's folder and `borrow` copies them here.
 */
export class ArtStore extends JsonFolder<ArtFile> {
  private ahead?: ArtStore

  constructor(dir: string, aheadDir?: string, folder = 'tokens', private campaignsDir: () => string | null = () => null) {
    super(dir, folder, MAX_FILE)
    if (!aheadDir) return
    this.ahead = new ArtStore(aheadDir, undefined, 'gm-secrets/looks')
    this.ahead.on('change', () => this.emit('change'))
  }

  override async load(): Promise<void> {
    await this.ahead?.load()
    await super.load()
  }

  override async watch(): Promise<void> {
    await Promise.all([super.watch(), this.ahead?.watch()])
  }

  override async close(): Promise<void> {
    await Promise.all([super.close(), this.ahead?.close()])
  }

  override problems(): string[] {
    return [...super.problems(), ...(this.ahead?.problems() ?? [])]
  }

  protected parse(json: unknown, id: string): ArtFile {
    const r = ArtFileSchema.safeParse(json)
    if (!r.success) throw new TableError(`${this.folder}/${id}.json has problems: ${describeIssues(r.error.issues, json)}`)
    if (r.data.id !== id) throw new TableError(`${this.folder}/${id}.json: its id is "${r.data.id}" but the file is called ${id}.json.`)
    try {
      checkArt(r.data.art)
    } catch (err) {
      throw new TableError(`${this.folder}/${id}.json: ${(err as Error).message}`)
    }
    return r.data
  }

  get(id: string): ArtFile | undefined {
    return this.items.get(id.toLowerCase()) ?? this.ahead?.get(id)
  }

  list(): ArtFile[] {
    return [...this.items.values()].sort((a, b) => a.id.localeCompare(b.id))
  }

  /** The picture the GM made for every token of this name (forNames), if any. Names compare without case or number. */
  forName(name: string): ArtFile | undefined {
    const k = groupKey(name)
    if (!k) return undefined
    for (const a of this.items.values()) if (a.forNames?.some((n) => groupKey(n) === k)) return a
    return this.ahead?.forName(name)
  }

  /** The pictures other campaigns made ahead for someone of this name: theirs, and its other versions (<id>-…). */
  async prepared(name: string): Promise<ArtFile[]> {
    const root = this.campaignsDir()
    if (!root || !this.ahead) return []
    const dirs = (await fs.readdir(root, { withFileTypes: true }).catch(() => [])).filter((e) => e.isDirectory()).map((e) => path.join(root, e.name, 'gm-secrets', 'looks'))
    for (const dir of dirs.sort()) {
      if (path.resolve(dir) === path.resolve(this.ahead.dir)) continue
      const theirs = new ArtStore(dir, undefined, 'gm-secrets/looks')
      await theirs.load()
      const found = theirs.forName(name)
      if (found) return [found, ...theirs.list().filter((a) => a.id.startsWith(`${found.id}-`))]
    }
    return []
  }

  /** Copy pictures from another campaign into this one's gm-secrets/looks. Throws when an id is already someone else's here. */
  async borrow(files: ArtFile[]): Promise<void> {
    const ahead = this.ahead
    if (!ahead) return
    for (const a of files) {
      const mine = this.get(a.id)
      if (mine && JSON.stringify(mine) !== JSON.stringify(a)) throw new TableError(`This campaign already has another picture called "${a.id}", so nothing was copied.`)
    }
    for (const a of files) if (!this.get(a.id)) await ahead.queue.run(() => ahead.store(a.id, a))
  }

  /** Is this picture one made ahead, that the player hasn't met? */
  isAhead(id: string): boolean {
    return !this.items.has(id.toLowerCase()) && !!this.ahead?.get(id)
  }

  /**
   * Save a picture. Bad recipes are refused with the reason; nothing is written. `secret`: with those made ahead, out of
   * the player's sight. One already there stays there.
   */
  async save(id: string, art: ArtRecipe, meta: { name?: string; monster?: string; forNames?: string[]; secret?: boolean } = {}): Promise<ArtFile> {
    if (!ART_ID_RE.test(id)) throw new TableError(`"${id}" is not a valid picture id. Use lower-case letters, digits, - and _.`)
    try {
      checkArt(art)
    } catch (err) {
      if (err instanceof ArtError) throw new TableError(err.message)
      throw err
    }
    const ahead = meta.secret || this.isAhead(id) ? this.ahead : undefined
    if (ahead && this.items.has(id)) throw new TableError(`"${id}" is already a picture in tokens/, which the player can see. Give the secret one another id.`)
    const file: ArtFile = this.parse({ schemaVersion: 1, id, ...(meta.name ? { name: meta.name } : {}), ...(meta.monster ? { monster: meta.monster } : {}), ...(meta.forNames?.length ? { forNames: meta.forNames } : {}), art }, id)
    if (ahead) {
      await ahead.queue.run(() => ahead.store(id, file))
      return file
    }
    await atomicWriteText(path.join(this.dir, `${id}.svg`), artSvg(file.art))
    await this.queue.run(() => this.store(id, file))
    return file
  }
}
