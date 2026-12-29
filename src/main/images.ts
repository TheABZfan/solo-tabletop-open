import { EventEmitter } from 'node:events'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { watch, type FSWatcher } from 'chokidar'
import { IMAGES_DIR, IMAGE_MAX_BYTES, imageKind, imageName, isImageFile, type ImagesState } from '../shared/images'
import { isSafeAssetPath } from '../shared/notes'
import { isShown } from '../shared/sheet'
import { pictureIn } from './assets'
import { safeFolderName } from './campaign'
import type { EventLog } from './eventLog'
import { atomicWriteFile, atomicWriteJson, exists, readText } from './fileStore'
import type { Table } from './table'
import { Queue, TableError } from './watchedFiles'

/** Folders inside images/ are followed this deep. */
const DEPTH = 3
/** So many new pictures are named to the GM; the rest are counted. */
const NAMED = 15

interface Found {
  path: string
  added: number
  size: number
}

/**
 * The campaign's images/ folder. The files themselves are the record: whatever is there is shown. Which ones the GM has
 * been told of is kept in logs/images-seen.json, so pictures put there while the app was closed are reported too.
 * Events: 'change'.
 */
export class Images extends EventEmitter {
  private found: Found[] = []
  private queue = new Queue()
  private watcher: FSWatcher | null = null
  private timer: NodeJS.Timeout | null = null
  /** Pictures reported since the app started, with the event that tells the GM. */
  private told = new Map<string, number>()

  constructor(
    private campaignDir: string,
    private events: EventLog,
    private playerName: string
  ) {
    super()
  }

  get dir(): string {
    return path.join(this.campaignDir, IMAGES_DIR)
  }
  private get seenFile(): string {
    return path.join(this.campaignDir, 'logs', 'images-seen.json')
  }

  private async list(): Promise<Found[]> {
    const out: Found[] = []
    const walk = async (rel: string, depth: number): Promise<void> => {
      const entries = await fs.readdir(path.join(this.campaignDir, rel), { withFileTypes: true }).catch(() => [])
      for (const e of entries) {
        const p = `${rel}/${e.name}`
        if (e.isDirectory() && depth < DEPTH) await walk(p, depth + 1)
        else if (e.isFile() && isImageFile(e.name) && isSafeAssetPath(p)) {
          const st = await fs.stat(path.join(this.campaignDir, p)).catch(() => null)
          if (st) out.push({ path: p, added: st.birthtimeMs || st.mtimeMs, size: st.size })
        }
      }
    }
    await walk(IMAGES_DIR, 1)
    return out.sort((a, b) => b.added - a.added || a.path.localeCompare(b.path))
  }

  /** Look at the folder again; new pictures go in the event log for the GM. */
  refresh(): Promise<void> {
    return this.queue.run(() => this.scan())
  }

  private async scan(): Promise<void> {
    const before = JSON.stringify(this.found)
    this.found = await this.list()
    const now = this.found.map((f) => f.path)
    let seen: string[] | null = null
    try {
      const j = JSON.parse(await readText(this.seenFile)) as { seen?: unknown }
      if (Array.isArray(j.seen)) seen = j.seen.filter((x): x is string => typeof x === 'string')
    } catch {
      // No list yet: what is there now was there before this folder was followed.
    }
    const old = new Set(seen ?? now)
    const fresh = now.filter((p) => !old.has(p))
    if (fresh.length) {
      const names = fresh.slice(0, NAMED).map((p) => `"${p}"`)
      const more = fresh.length > NAMED ? ` and ${fresh.length - NAMED} more` : ''
      const e = await this.events.append('image', `${this.playerName} put ${fresh.length === 1 ? 'a picture' : `${fresh.length} pictures`} in the Images folder: ${names.join(', ')}${more}. See one with look {what: "image", id: "<name>"}.`)
      for (const p of fresh) this.told.set(p, e.seq)
    }
    if (!seen || fresh.length || seen.length !== now.length) await atomicWriteJson(this.seenFile, { schemaVersion: 1, seen: now })
    if (JSON.stringify(this.found) !== before) this.emit('change')
  }

  /** Make the folder if it isn't there and follow it. */
  async watch(): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true })
    await this.refresh()
    const soon = (): void => {
      if (this.timer) clearTimeout(this.timer)
      this.timer = setTimeout(() => void this.refresh().catch((err) => console.error('[images]', err)), 250)
    }
    // A big picture is reported once it has been copied in whole.
    this.watcher = watch(this.dir, { ignoreInitial: true, depth: DEPTH - 1, awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 50 } })
    this.watcher.on('add', soon).on('change', soon).on('unlink', soon).on('unlinkDir', soon).on('error', (err) => console.error('[images]', err))
    await new Promise<void>((resolve) => this.watcher!.once('ready', () => resolve()))
  }

  async close(): Promise<void> {
    if (this.timer) clearTimeout(this.timer)
    await this.watcher?.close()
    this.watcher = null
    await this.queue.run(async () => undefined)
  }

  view(): ImagesState {
    const waiting = new Set(this.events.undelivered().map((e) => e.seq))
    return {
      images: this.found.map((f) => ({ path: f.path, name: imageName(f.path), added: f.added, ...(waiting.has(this.told.get(f.path) ?? -1) ? { isNew: true as const } : {}) }))
    }
  }

  /** A picture by its path, file name or name; undefined when there is none. */
  find(ref: string): string | undefined {
    const k = ref.trim().replace(/\\/g, '/').toLowerCase()
    const by = (fn: (p: string) => string): string | undefined => this.found.find((f) => fn(f.path).toLowerCase() === k)?.path
    return by((p) => p) ?? by((p) => p.slice(IMAGES_DIR.length + 1)) ?? by((p) => path.posix.basename(p)) ?? by(imageName)
  }

  /** The file on disk of a picture in the folder, or null (gone, or not one of these). */
  file(rel: string): string | null {
    return this.found.some((f) => f.path === rel) ? pictureIn(this.campaignDir, rel, 'campaign') : null
  }

  /** Put a picture from the window in the folder. The very same picture is not kept twice. */
  add(name: string, bytes: Uint8Array): Promise<string> {
    return this.queue.run(async () => {
      if (bytes.length > IMAGE_MAX_BYTES) throw new TableError('That picture is too big (over 20 MB).')
      const kind = imageKind(bytes)
      if (!kind) throw new TableError("That file isn't a picture the app can use (PNG, JPG, WebP or GIF).")
      await fs.mkdir(this.dir, { recursive: true })
      const data = Buffer.from(bytes)
      const there = await this.list()
      for (const f of there.filter((x) => x.size === data.length)) {
        const same = await fs.readFile(path.join(this.campaignDir, f.path)).catch(() => null)
        if (same?.equals(data)) return f.path
      }
      const given = imageName(name.replace(/\\/g, '/')).trim()
      const base = given ? safeFolderName(given) : 'Picture'
      const taken = new Set(there.map((f) => f.path.toLowerCase()))
      let rel = `${IMAGES_DIR}/${base}.${kind}`
      for (let n = 2; taken.has(rel.toLowerCase()); n++) rel = `${IMAGES_DIR}/${base} ${n}.${kind}`
      await atomicWriteFile(path.join(this.campaignDir, rel), data)
      await this.scan()
      return rel
    })
  }
}

/** Every campaign has the folder, also those that haven't been opened since it came. */
export async function ensureImageFolders(campaignsDir: string): Promise<void> {
  for (const e of await fs.readdir(campaignsDir, { withFileTypes: true }).catch(() => [])) {
    const dir = path.join(campaignsDir, e.name)
    if (e.isDirectory() && (await exists(path.join(dir, 'campaign.json')))) await fs.mkdir(path.join(dir, IMAGES_DIR), { recursive: true }).catch(() => undefined)
  }
}

/** The player gives their character or a companion a portrait from the images folder (null: none). */
export async function playerPortrait(t: Table, sheetId: string, rel: string | null): Promise<void> {
  const s = t.sheets.find(sheetId)
  if (!s || !isShown(s) || (s.kind !== 'pc' && s.kind !== 'companion')) throw new TableError('You can only give a portrait to your own character and your companions.')
  if (rel !== null && !t.images.file(rel)) throw new TableError('That picture is no longer in the Images folder.')
  if ((s.portrait ?? null) === rel) return
  await t.sheets.update(s.id, ({ portrait: _old, ...x }) => (rel ? { ...x, portrait: rel } : x))
  await t.events.append('sheet', rel ? `${t.playerName} gave ${s.name} a portrait: "${rel}". That is what ${s.name} looks like (look {what: "image", id: "${rel}"}).` : `${t.playerName} took ${s.name}'s portrait off the sheet.`)
}

/** Sheets that showed a picture the player has removed show none. */
export async function dropPortraits(t: Table, rel: string): Promise<void> {
  for (const s of t.sheets.list()) if (s.portrait === rel) await t.sheets.update(s.id, ({ portrait: _gone, ...x }) => x)
}
