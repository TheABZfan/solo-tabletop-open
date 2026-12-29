import { cp, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ArtStore } from '../../src/main/tokenArtStore'

let dir = ''
afterEach(() => rm(dir, { recursive: true, force: true }))

describe('pictures of tokens', () => {
  it('wears the ones made ahead without listing them, and the campaign\'s own go first', async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'art-'))
    const [own, ahead] = [path.join(dir, 'tokens'), path.join(dir, 'gm-secrets', 'looks')]
    const put = async (to: string, id: string, forNames: string[]): Promise<void> => {
      await mkdir(to, { recursive: true })
      await writeFile(path.join(to, `${id}.json`), JSON.stringify({ schemaVersion: 1, id, forNames, art: { kind: 'creature', template: 'person' } }))
    }
    await put(own, 'guard', ['Guard'])
    await put(ahead, 'a01', ['Stranger', 'Guard'])
    await writeFile(path.join(ahead, 'a02.json'), '{')
    const art = new ArtStore(own, ahead)
    await art.load()
    expect(art.get('a01')?.id).toBe('a01')
    expect(art.forName('stranger')?.id).toBe('a01')
    expect(art.forName('Guard 2')?.id).toBe('guard')
    expect(art.list().map((a) => a.id)).toEqual(['guard'])
    // another campaign asks for the same person by name and gets every version, and nothing else
    await put(ahead, 'a01-old', [])
    await put(ahead, 'a03', ['Someone Else'])
    const root = await mkdtemp(path.join(tmpdir(), 'art-'))
    await mkdir(path.join(root, 'One', 'gm-secrets'), { recursive: true })
    await cp(ahead, path.join(root, 'One', 'gm-secrets', 'looks'), { recursive: true })
    const two = path.join(root, 'Two')
    const other = new ArtStore(path.join(two, 'tokens'), path.join(two, 'gm-secrets', 'looks'), 'tokens', () => root)
    await other.load()
    expect(other.forName('Stranger')).toBeUndefined()
    expect(await other.prepared('Nobody')).toEqual([])
    await other.borrow(await other.prepared('Stranger'))
    expect(other.forName('Stranger')?.id).toBe('a01')
    expect((await readdir(path.join(two, 'gm-secrets', 'looks'))).sort()).toEqual(['a01-old.json', 'a01.json'])
    await rm(root, { recursive: true, force: true })
    expect(art.problems()).toHaveLength(1)
    expect(art.problems()[0]).toContain('gm-secrets/looks/a02.json')
  })
})
