import { promises as fs } from 'node:fs'
import { createHash, randomBytes } from 'node:crypto'
import path from 'node:path'

export function hashText(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}

/** Why a file couldn't be written, in plain words and without its path (which could name one of the GM's secrets). */
export function friendlyReason(err: unknown): string {
  const code = (err as NodeJS.ErrnoException | null)?.code
  if (code === 'ENOSPC' || code === 'EDQUOT') return 'the disk is full'
  if (code === 'EPERM' || code === 'EACCES' || code === 'EBUSY') return "Windows wouldn't let the app write there (another program may have the file open)"
  if (code === 'ENOENT') return "the folder can't be found"
  if (code === 'EROFS') return 'the disk is read-only'
  if (typeof code === 'string') return `the disk gave an error (${code})`
  return err instanceof Error ? err.message : String(err)
}

let onSaveResult: ((file: string, err: unknown | null) => void) | null = null
/** Hear about every save: err is null when it worked (the main window warns while saves fail). */
export function watchSaves(cb: ((file: string, err: unknown | null) => void) | null): void {
  onSaveResult = cb
}

async function renameWithRetry(from: string, to: string): Promise<void> {
  // On Windows a rename can briefly fail with EPERM/EBUSY while another process
  // (antivirus, indexer, a watcher) has the target open. Retry a few times.
  let lastError: unknown
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      await fs.rename(from, to)
      return
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code
      if (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES') throw err
      lastError = err
      await new Promise((r) => setTimeout(r, 25 * (attempt + 1)))
    }
  }
  throw lastError
}

/**
 * Write text atomically: temp file in the same folder, then rename over the target. The text is pushed out to the
 * disk before the rename, so a power cut leaves the old file or the new one, never an empty one.
 */
export function atomicWriteText(file: string, text: string): Promise<void> {
  return atomicWriteFile(file, text)
}

/** The same for any contents (pictures). */
export async function atomicWriteFile(file: string, data: string | Uint8Array): Promise<void> {
  const target = path.resolve(file)
  const tmp = `${target}.${randomBytes(6).toString('hex')}.tmp`
  try {
    await fs.mkdir(path.dirname(target), { recursive: true })
    const handle = await fs.open(tmp, 'w')
    try {
      await handle.writeFile(data, 'utf8')
      await handle.sync()
    } finally {
      await handle.close()
    }
    await renameWithRetry(tmp, target)
    onSaveResult?.(target, null)
  } catch (err) {
    await fs.rm(tmp, { force: true }).catch(() => undefined)
    onSaveResult?.(target, err)
    throw err
  }
}

/** How the app writes JSON files. */
export function jsonText(data: unknown): string {
  return JSON.stringify(data, null, 2) + '\n'
}

export async function atomicWriteJson(file: string, data: unknown): Promise<void> {
  await atomicWriteText(file, jsonText(data))
}

export async function readText(file: string): Promise<string> {
  const text = await fs.readFile(file, 'utf8')
  // Strip a UTF-8 BOM, which Windows editors sometimes add.
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

export async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p)
    return true
  } catch {
    return false
  }
}
