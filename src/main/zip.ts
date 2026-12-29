import { promises as fs } from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { promisify } from 'node:util'

const deflateRaw = promisify(zlib.deflateRaw)
const inflateRaw = promisify(zlib.inflateRaw)

/** A small zip writer and reader for campaign backups (no zip64: campaigns are far below 4 GB). */

export class ZipError extends Error {}

export const ZIP_LIMITS = { files: 20000, bytes: 2 * 1024 ** 3 }

export interface FileToZip {
  /** Name inside the zip, with forward slashes. */
  name: string
  /** File on disk (or null for a folder entry). */
  source: string | null
  /** Size and last change of the file, for telling whether anything changed (autosave). */
  size?: number
  mtimeMs?: number
}

export interface WalkResult {
  files: FileToZip[]
  bytes: number
  /** Links (shortcuts, junctions) that were left out. */
  skipped: string[]
}

/**
 * Every file and folder under root, without following links. Temp files from atomic writes are left out.
 * Throws when the folder is too big for a backup.
 */
export async function walkFolder(root: string, opts: { skip?: (rel: string) => boolean } = {}): Promise<WalkResult> {
  const out: FileToZip[] = []
  const skipped: string[] = []
  let bytes = 0
  async function walk(dir: string, rel: string): Promise<void> {
    const entries = await fs.readdir(dir, { withFileTypes: true })
    entries.sort((a, b) => a.name.localeCompare(b.name))
    let any = false
    for (const e of entries) {
      const r = rel ? `${rel}/${e.name}` : e.name
      if (opts.skip?.(r)) continue
      const full = path.join(dir, e.name)
      // A file can vanish between listing and reading (an atomic write finishing); leave it out.
      const st = await fs.lstat(full).catch((e: NodeJS.ErrnoException) => (e.code === 'ENOENT' ? null : Promise.reject(e)))
      if (!st) continue
      if (st.isSymbolicLink()) {
        skipped.push(r)
        continue
      }
      if (st.isDirectory()) {
        any = true
        await walk(full, r)
      } else if (st.isFile()) {
        if (/\.[0-9a-f]{12}\.tmp$/.test(e.name) || /\.partial$/.test(e.name)) continue
        any = true
        bytes += st.size
        out.push({ name: r, source: full, size: st.size, mtimeMs: st.mtimeMs })
      }
      if (out.length > ZIP_LIMITS.files) throw new ZipError(`That folder has more than ${ZIP_LIMITS.files} files.`)
      if (bytes > ZIP_LIMITS.bytes) throw new ZipError('That folder is bigger than 2 GB.')
    }
    if (!any && rel) out.push({ name: `${rel}/`, source: null })
  }
  await walk(root, '')
  return { files: out, bytes, skipped }
}

function dosTime(d: Date): { time: number; date: number } {
  const year = Math.max(1980, d.getFullYear())
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  }
}

/** Write a zip of the given files to `target` (through a .partial file, renamed at the end). */
export async function writeZip(target: string, files: FileToZip[]): Promise<{ files: number; bytes: number }> {
  const partial = `${target}.partial`
  const fh = await fs.open(partial, 'w')
  const central: Buffer[] = []
  let offset = 0
  let count = 0
  try {
    for (const f of files) {
      const name = Buffer.from(f.name, 'utf8')
      let data: Buffer = Buffer.alloc(0)
      let mtime = new Date()
      if (f.source) {
        data = await fs.readFile(f.source)
        mtime = (await fs.stat(f.source)).mtime
      }
      const crc = zlib.crc32(data) >>> 0
      const packed = f.source && data.length > 0 ? await deflateRaw(data, { level: 6 }) : data
      const method = f.source && data.length > 0 ? 8 : 0
      const { time, date } = dosTime(mtime)
      const local = Buffer.alloc(30)
      local.writeUInt32LE(0x04034b50, 0)
      local.writeUInt16LE(20, 4)
      local.writeUInt16LE(0x0800, 6) // UTF-8 names
      local.writeUInt16LE(method, 8)
      local.writeUInt16LE(time, 10)
      local.writeUInt16LE(date, 12)
      local.writeUInt32LE(crc, 14)
      local.writeUInt32LE(packed.length, 18)
      local.writeUInt32LE(data.length, 22)
      local.writeUInt16LE(name.length, 26)
      local.writeUInt16LE(0, 28)
      await fh.write(local)
      await fh.write(name)
      await fh.write(packed)
      const cd = Buffer.alloc(46)
      cd.writeUInt32LE(0x02014b50, 0)
      cd.writeUInt16LE(20, 4)
      cd.writeUInt16LE(20, 6)
      cd.writeUInt16LE(0x0800, 8)
      cd.writeUInt16LE(method, 10)
      cd.writeUInt16LE(time, 12)
      cd.writeUInt16LE(date, 14)
      cd.writeUInt32LE(crc, 16)
      cd.writeUInt32LE(packed.length, 20)
      cd.writeUInt32LE(data.length, 24)
      cd.writeUInt16LE(name.length, 28)
      cd.writeUInt32LE(f.source ? 0 : 0x10, 38) // folder attribute
      cd.writeUInt32LE(offset, 42)
      central.push(cd, name)
      offset += local.length + name.length + packed.length
      if (offset > 0xffffffff) throw new ZipError('The backup would be bigger than 4 GB.')
      count++
    }
    const cdBuf = Buffer.concat(central)
    const end = Buffer.alloc(22)
    end.writeUInt32LE(0x06054b50, 0)
    end.writeUInt16LE(count, 8)
    end.writeUInt16LE(count, 10)
    end.writeUInt32LE(cdBuf.length, 12)
    end.writeUInt32LE(offset, 16)
    await fh.write(cdBuf)
    await fh.write(end)
    await fh.sync()
    await fh.close()
  } catch (err) {
    await fh.close().catch(() => undefined)
    await fs.rm(partial, { force: true })
    throw err
  }
  await fs.rename(partial, target)
  return { files: count, bytes: offset }
}

export interface ZipEntry {
  name: string
  dir: boolean
  method: number
  crc: number
  packedSize: number
  size: number
  localOffset: number
}

/** A zip entry name is safe to unpack: relative, no "..", no drive letters, no odd characters. */
export function safeEntryName(name: string): boolean {
  if (!name || name.length > 400) return false
  if (name.includes('\\') || name.includes('\0') || name.startsWith('/') || /^[a-zA-Z]:/.test(name)) return false
  const parts = name.replace(/\/$/, '').split('/')
  return parts.every((p) => p !== '' && p !== '.' && p !== '..' && !/[<>:"|?*]/.test(p) && !/[. ]$/.test(p))
}

export function readZipDirectory(buf: Buffer): ZipEntry[] {
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new ZipError('That file is not a zip.')
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  if (count > ZIP_LIMITS.files) throw new ZipError('That zip has too many files.')
  const out: ZipEntry[] = []
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new ZipError('The zip is damaged.')
    const flags = buf.readUInt16LE(p + 8)
    const method = buf.readUInt16LE(p + 10)
    const crc = buf.readUInt32LE(p + 16)
    const packedSize = buf.readUInt32LE(p + 20)
    const size = buf.readUInt32LE(p + 24)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const localOffset = buf.readUInt32LE(p + 42)
    if (flags & 1) throw new ZipError('The zip is encrypted.')
    const raw = buf.subarray(p + 46, p + 46 + nameLen)
    const name = flags & 0x0800 ? raw.toString('utf8') : raw.toString('latin1')
    out.push({ name: name.replace(/\\/g, '/'), dir: name.endsWith('/'), method, crc, packedSize, size, localOffset })
    p += 46 + nameLen + extraLen + commentLen
  }
  return out
}

async function entryData(buf: Buffer, e: ZipEntry): Promise<Buffer> {
  const p = e.localOffset
  if (p + 30 > buf.length || buf.readUInt32LE(p) !== 0x04034b50) throw new ZipError('The zip is damaged.')
  const start = p + 30 + buf.readUInt16LE(p + 26) + buf.readUInt16LE(p + 28)
  const packed = buf.subarray(start, start + e.packedSize)
  let data: Buffer
  if (e.method === 0) data = Buffer.from(packed)
  else if (e.method === 8) {
    try {
      data = await inflateRaw(packed)
    } catch {
      throw new ZipError(`"${e.name}" is damaged in the zip.`)
    }
  }
  else throw new ZipError(`"${e.name}" uses a kind of compression the app can't read.`)
  if (data.length !== e.size || (zlib.crc32(data) >>> 0) !== e.crc) throw new ZipError(`"${e.name}" is damaged in the zip.`)
  return data
}

/** Read every file in a zip held in memory; throws when any of them is damaged. */
export async function checkZip(buf: Buffer): Promise<void> {
  for (const e of readZipDirectory(buf)) if (!e.dir) await entryData(buf, e)
}

/** One file from a zip held in memory (for reading Word documents), or null if it isn't there. */
export async function readZipEntry(buf: Buffer, name: string, maxBytes = 64 * 1024 * 1024): Promise<Buffer | null> {
  const e = readZipDirectory(buf).find((x) => x.name === name)
  if (!e || e.dir) return null
  if (e.size > maxBytes) throw new ZipError(`"${name}" is too big.`)
  return entryData(buf, e)
}

/**
 * Unpack a zip into a folder that must not exist yet. Unsafe names are refused before anything is written.
 * Returns the number of files written.
 */
export async function unzipTo(zipFile: string, target: string): Promise<number> {
  const st = await fs.stat(zipFile)
  if (st.size > ZIP_LIMITS.bytes) throw new ZipError('That zip is bigger than 2 GB.')
  const buf = await fs.readFile(zipFile)
  const entries = readZipDirectory(buf)
  let total = 0
  for (const e of entries) {
    if (!safeEntryName(e.name)) throw new ZipError(`The zip holds an unsafe name ("${e.name.slice(0, 80)}"), so nothing was unpacked.`)
    total += e.size
  }
  if (total > ZIP_LIMITS.bytes) throw new ZipError('That zip unpacks to more than 2 GB.')
  try {
    await fs.mkdir(target, { recursive: false })
  } catch {
    throw new ZipError(`The folder "${target}" already exists.`)
  }
  let n = 0
  try {
    for (const e of entries) {
      const out = path.join(target, ...e.name.replace(/\/$/, '').split('/'))
      const rel = path.relative(target, out)
      if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new ZipError('The zip holds an unsafe name.')
      if (e.dir) {
        await fs.mkdir(out, { recursive: true })
        continue
      }
      await fs.mkdir(path.dirname(out), { recursive: true })
      await fs.writeFile(out, await entryData(buf, e), { flag: 'wx' })
      n++
    }
  } catch (err) {
    await fs.rm(target, { recursive: true, force: true })
    throw err
  }
  return n
}
