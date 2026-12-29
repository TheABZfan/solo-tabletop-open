import path from 'node:path'
import { atomicWriteText, exists, jsonText, readText } from './fileStore'
import { Queue } from './watchedFiles'

async function readObject<T>(file: string): Promise<T | null> {
  try {
    const v = JSON.parse(await readText(file)) as unknown
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as T) : null
  } catch {
    return null
  }
}

/**
 * The app's settings (userData/settings.json) with a second copy (settings.last-good.json), written after it. When the
 * settings are damaged the copy is used, and the window says so.
 */
export class SettingsFile<T extends object> {
  private queue = new Queue()
  private copy: string

  constructor(private file: string) {
    this.copy = path.join(path.dirname(file), 'settings.last-good.json')
  }

  /** ok: read as usual (or a first start). copy: damaged, the last good copy is used. lost: damaged, and there is no copy. */
  async read(): Promise<{ settings: T; from: 'ok' | 'copy' | 'lost' }> {
    const settings = await readObject<T>(this.file)
    if (settings) {
      if (!(await exists(this.copy))) await atomicWriteText(this.copy, jsonText(settings)).catch(() => undefined)
      return { settings, from: 'ok' }
    }
    const good = await readObject<T>(this.copy)
    if (good) return { settings: good, from: 'copy' }
    return { settings: {} as T, from: (await exists(this.file)) ? 'lost' : 'ok' }
  }

  save(settings: T): Promise<void> {
    const text = jsonText(settings)
    return this.queue.run(async () => {
      await atomicWriteText(this.file, text)
      await atomicWriteText(this.copy, text)
    })
  }
}
