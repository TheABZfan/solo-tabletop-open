import path from 'node:path'
import type { z } from 'zod'
import { JsonFolder, TableError, describeIssues } from './watchedFiles'
import { VisitSchema } from '../shared/album'
import { HandoutSchema } from '../shared/handouts'
import { PLACE_ID_RE, RegionMapSchema, SceneCardSchema, checkMap, type RegionMap, type SceneCard } from '../shared/places'

const MAX_FILE = 2_000_000

/** A folder of JSON files checked with one schema (cards, maps, loot). Ids are lower case. Events: 'change'. */
export class FolderStore<S extends z.ZodTypeAny> extends JsonFolder<z.infer<S>> {
  constructor(
    dir: string,
    folder: string,
    private schema: S,
    private check: (v: z.infer<S>) => void = () => undefined
  ) {
    super(dir, folder, MAX_FILE)
  }

  protected override idOf(file: string): string {
    return super.idOf(file).toLowerCase()
  }

  protected parse(json: unknown, id: string): z.infer<S> {
    const r = this.schema.safeParse(json)
    if (!r.success) throw new TableError(`${this.folder}/${id}.json has problems: ${describeIssues(r.error.issues, json)}`)
    try {
      this.check(r.data)
    } catch (err) {
      throw new TableError(`${this.folder}/${id}.json: ${(err as Error).message}`)
    }
    return r.data
  }

  get(id: string): z.infer<S> | undefined {
    return this.items.get(id.toLowerCase())
  }

  ids(): string[] {
    return [...this.items.keys()].sort()
  }

  entries(): [string, z.infer<S>][] {
    return this.ids().map((id) => [id, this.items.get(id)!])
  }

  /** Find by id or name. */
  find(ref: string): { id: string; item: z.infer<S> } {
    const key = ref.trim().toLowerCase()
    const direct = this.items.get(key)
    if (direct) return { id: key, item: direct }
    for (const [id, item] of this.items) if ((item as { name?: string }).name?.toLowerCase() === key) return { id, item }
    const kind = { cards: 'scene card', maps: 'map', handouts: 'letter or paper' }[this.folder] ?? this.folder
    throw new TableError(`There is no ${kind} "${ref}". ${this.folder}: ${this.ids().join(', ') || 'none yet'}.`)
  }

  checkId(id: string): void {
    if (!PLACE_ID_RE.test(id)) throw new TableError(`"${id}" is not a valid id. Use lower-case letters, digits, - and _.`)
  }

  /** Write one (validated first; nothing is written if it's wrong). Writes are queued. */
  save(id: string, value: unknown): Promise<z.infer<S>> {
    return this.queue.run(async () => {
      this.checkId(id)
      const data = this.parse(value, id)
      await this.store(id, data)
      return data
    })
  }

  /** Change one with a function of the current value. */
  async update(id: string, fn: (v: z.infer<S>) => z.infer<S>): Promise<z.infer<S>> {
    const cur = this.get(id)
    if (!cur) throw new TableError(`There is no ${this.folder}/${id}.json.`)
    return this.save(id, fn(structuredClone(cur)))
  }
}

export type CardStore = FolderStore<typeof SceneCardSchema>
export type MapStore = FolderStore<typeof RegionMapSchema>
export type VisitStore = FolderStore<typeof VisitSchema>
export type HandoutStore = FolderStore<typeof HandoutSchema>

export function cardStore(campaignDir: string): CardStore {
  return new FolderStore(path.join(campaignDir, 'cards'), 'cards', SceneCardSchema)
}

export function mapStore(campaignDir: string): MapStore {
  return new FolderStore(path.join(campaignDir, 'maps'), 'maps', RegionMapSchema, (m: RegionMap) => checkMap(m))
}

/** The scenes the player has been to, as they saw them (visited/*.json). */
export function visitStore(campaignDir: string): VisitStore {
  return new FolderStore(path.join(campaignDir, 'visited'), 'visited', VisitSchema)
}

/** Letters and papers (handouts/*.json). */
export function handoutStore(campaignDir: string): HandoutStore {
  return new FolderStore(path.join(campaignDir, 'handouts'), 'handouts', HandoutSchema)
}

export type { SceneCard, RegionMap }
