import path from 'node:path'
import { promises as fs, realpathSync } from 'node:fs'
import { LIBRARY, type LibraryEntry, type LibraryView } from '../shared/sfxLibrary'

/** Library files are served as tabletop-audio://lib/<path inside the pack's OGG folder>. */
export const LIBRARY_HOST = 'lib'

/** The folder inside a pack that holds the OGG files the catalogue names. */
const OGG = 'OGG Files'

async function isDir(p: string): Promise<boolean> {
  try {
    return (await fs.stat(p)).isDirectory()
  } catch {
    return false
  }
}

/**
 * Find the player's sound effects pack: a folder (in the Solo Tabletop folder, or a "Sound Library"
 * folder there) with an "OGG Files" folder holding SFX and BGS Loops. Returns the OGG folder.
 */
export async function findLibraryRoot(base: string): Promise<string | null> {
  const tryPack = async (dir: string): Promise<string | null> => {
    const ogg = path.join(dir, OGG)
    if ((await isDir(path.join(ogg, 'SFX'))) || (await isDir(path.join(ogg, 'BGS Loops')))) return ogg
    if ((await isDir(path.join(dir, 'SFX'))) && (await isDir(path.join(dir, 'BGS Loops')))) return dir
    return null
  }
  let entries: string[] = []
  try {
    entries = (await fs.readdir(base, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name)
  } catch {
    return null
  }
  // A folder named like the pack first, then any other folder that has its layout.
  entries.sort((a, b) => Number(/sfx|sound/i.test(b)) - Number(/sfx|sound/i.test(a)) || a.localeCompare(b))
  for (const name of entries) {
    if (/^(app|campaigns|autosaves|rules|worlds|imports|books)$/i.test(name)) continue
    const hit = await tryPack(path.join(base, name))
    if (hit) return hit
  }
  return null
}

function inside(root: string, p: string): boolean {
  const rel = path.relative(root, p)
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel)
}

export function libraryUrl(rel: string): string {
  return `tabletop-audio://${LIBRARY_HOST}/${rel.split('/').map(encodeURIComponent).join('/')}`
}

/**
 * The catalogue, checked against the files on disk. Off (the player unticked it) or not found:
 * every name falls back to the app's own sounds.
 */
export class SoundLibrary {
  /** Library name -> files that exist (paths inside the root). */
  private found = new Map<string, string[]>()

  constructor(
    readonly root: string | null,
    public on = true
  ) {}

  static async open(root: string | null, on = true): Promise<SoundLibrary> {
    const lib = new SoundLibrary(root, on)
    await lib.scan()
    return lib
  }

  private async scan(): Promise<void> {
    this.found.clear()
    if (!this.root) return
    const seen = new Map<string, boolean>()
    const has = async (rel: string): Promise<boolean> => {
      if (!seen.has(rel)) {
        try {
          seen.set(rel, (await fs.stat(path.join(this.root!, rel))).isFile())
        } catch {
          seen.set(rel, false)
        }
      }
      return seen.get(rel)!
    }
    for (const [name, e] of Object.entries(LIBRARY)) {
      const files: string[] = []
      for (const f of e.files) if (await has(f)) files.push(f)
      if (files.length) this.found.set(name, files)
    }
  }

  /** How many catalogue names have their files. */
  get size(): number {
    return this.found.size
  }

  get active(): boolean {
    return this.on && this.found.size > 0
  }

  /** The entry for a name, when the library is on and has its files. */
  entry(name: string): (LibraryEntry & { found: string[] }) | null {
    if (!this.on) return null
    const files = this.found.get(name)
    return files ? { ...LIBRARY[name], found: files } : null
  }

  /** What the window gets: every playable name with its URLs. */
  view(): LibraryView | null {
    if (!this.active) return null
    const out: LibraryView = {}
    for (const [name, files] of this.found) {
      const e = LIBRARY[name]
      out[name] = { urls: files.map(libraryUrl), group: e.group, ...(e.gain ? { gain: e.gain } : {}) }
    }
    return out
  }

  /** The real file for a tabletop-audio://lib/ path, or null. */
  fileFor(rel: string): string | null {
    if (!this.root || !rel || rel.length > 400 || /\0/.test(rel)) return null
    const clean = rel.replace(/\\/g, '/').replace(/^\/+/, '')
    if (clean.split('/').some((s) => s === '..' || s === '')) return null
    if (!/\.(ogg|wav|mp3)$/i.test(clean)) return null
    const root = path.resolve(this.root)
    const file = path.resolve(root, clean)
    if (!inside(root, file)) return null
    try {
      const real = realpathSync(file)
      return inside(realpathSync(root), real) ? real : null
    } catch {
      return null
    }
  }

  /** Library names by group, for the GM's list. */
  names(): { name: string; entry: LibraryEntry; variants: number }[] {
    return [...this.found].map(([name, files]) => ({ name, entry: LIBRARY[name], variants: files.length }))
  }
}
