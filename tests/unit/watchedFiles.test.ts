import { afterEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { z } from 'zod'
import { JsonStore } from '../../src/main/jsonStore'
import { FolderStore } from '../../src/main/placesStore'

const Schema = z.object({ hp: z.number() })
let dir = ''
const open: { close(): Promise<void> }[] = []

afterEach(async () => {
  for (const s of open.splice(0)) await s.close()
  await fs.rm(dir, { recursive: true, force: true })
})

describe('files changed by someone else', () => {
  it('an outside edit that is put back is followed both ways, in a single file and in a folder of files', async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'watched-'))
    await fs.mkdir(path.join(dir, 'things'))
    await fs.writeFile(path.join(dir, 'one.json'), '{"hp":1}')
    const one = new JsonStore(path.join(dir, 'one.json'), Schema)
    const many = new FolderStore(path.join(dir, 'things'), 'things', Schema)
    open.push(one, many)
    await Promise.all([one.load(), many.load()])
    await Promise.all([one.watch(), many.watch()])
    await one.update(() => ({ next: { hp: 10 }, result: null }))
    await many.save('orc', { hp: 10 })

    const both = (hp: number): Promise<void> => expect.poll(() => [one.current?.hp, many.get('orc')?.hp], { timeout: 5000, interval: 20 }).toEqual([hp, hp])
    const files = [one.file, path.join(many.dir, 'orc.json')]
    const written = await fs.readFile(one.file, 'utf8')
    await Promise.all(files.map((f) => fs.writeFile(f, '{"hp":3}')))
    await both(3)
    // Back to exactly what the app wrote last.
    await Promise.all(files.map((f) => fs.writeFile(f, written)))
    await both(10)
  })
})
