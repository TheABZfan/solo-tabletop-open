import { createHash } from 'node:crypto'
import { existsSync, promises as fs } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'

/**
 * How words sound, for the narrator voice: the npm package phonemizer, which holds eSpeak NG. eSpeak NG is under the GPL
 * (version 3), so it isn't part of the app: it is downloaded from the npm registry, with the voice itself, when the
 * player first switches the narrator on. packages/phonemizer stands in for it until then.
 */
const VERSION = '1.2.1'
const URL = `https://registry.npmjs.org/phonemizer/-/phonemizer-${VERSION}.tgz`
/** The package's own checksum, as npm publishes it. */
const SHA512 = 'v0KJ4mi2T4Q7eJQ0W15Xd4G9k4kICSXE8bpDeJ8jisL4RyJhNWsweKTOi88QXFc4r4LZlz5jVL5lCHhkpdT71A=='

const folder = (cacheDir: string): string => path.join(cacheDir, `phonemizer-${VERSION}`)
const entry = (cacheDir: string): string => path.join(folder(cacheDir), 'dist', 'phonemizer.js')

export const hasPhonemizer = (cacheDir: string): boolean => existsSync(entry(cacheDir))

/** The files of a tar archive (plain names under 100 letters are all an npm package has). */
export function untar(tar: Buffer): { name: string; data: Buffer }[] {
  const out: { name: string; data: Buffer }[] = []
  for (let at = 0; at + 512 <= tar.length; ) {
    const name = tar.toString('utf8', at, at + 100).replace(/\0.*$/, '')
    if (!name) break
    const size = parseInt(tar.toString('ascii', at + 124, at + 136).replace(/\0.*$/, '').trim(), 8) || 0
    const type = tar[at + 156]
    if (type === 0x30 || type === 0) out.push({ name, data: tar.subarray(at + 512, at + 512 + size) })
    at += 512 + Math.ceil(size / 512) * 512
  }
  return out
}

/** Download it if it isn't here, check it, and tell the stand-in where it is. */
export async function ensurePhonemizer(cacheDir: string, get: (url: string) => Promise<Buffer> = download): Promise<void> {
  if (!hasPhonemizer(cacheDir)) {
    const tgz = await get(URL)
    if (createHash('sha512').update(tgz).digest('base64') !== SHA512) throw new Error("The narrator voice's download was damaged. Try again.")
    const to = folder(cacheDir)
    const part = `${to}.part`
    await fs.rm(part, { recursive: true, force: true })
    for (const f of untar(gunzipSync(tgz))) {
      const name = f.name.replace(/^package\//, '')
      if (path.isAbsolute(name) || name.split('/').includes('..')) continue
      await fs.mkdir(path.dirname(path.join(part, name)), { recursive: true })
      await fs.writeFile(path.join(part, name), f.data)
    }
    await fs.rm(to, { recursive: true, force: true })
    await fs.rename(part, to)
  }
  ;(globalThis as { __tabletopPhonemizer?: string }).__tabletopPhonemizer = pathToFileURL(entry(cacheDir)).href
}

async function download(url: string): Promise<Buffer> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`The narrator voice couldn't be downloaded (${r.status}).`)
  return Buffer.from(await r.arrayBuffer())
}
