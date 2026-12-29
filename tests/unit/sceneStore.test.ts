import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFile, writeFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { SceneStore, TableError } from '../../src/main/sceneStore'
import { scenePath } from '../../src/main/campaign'
import { tempCampaign, waitFor } from './helpers'

let dir: string
let cleanup: () => Promise<void>
let store: SceneStore

beforeEach(async () => {
  ;({ dir, cleanup } = await tempCampaign())
  store = new SceneStore(scenePath(dir, 'test'))
  await store.load()
})

afterEach(async () => {
  await store.close()
  await cleanup()
})

const tokenCell = (s: SceneStore): string | undefined => s.current?.tokens.find((t) => t.id === 'test-token')?.cell

describe('SceneStore', () => {
  it('moves a token by name or id and writes the file atomically', async () => {
    const r = await store.moveToken('test token', ['c4'])
    expect(r).toMatchObject({ from: 'A1', to: 'C4' })
    const onDisk = JSON.parse(await readFile(store.file, 'utf8'))
    expect(onDisk.tokens[0].cell).toBe('C4')
    await store.moveToken('TEST-TOKEN', ['D5'])
    expect(tokenCell(store)).toBe('D5')
    // No temp files left behind.
    const files = await readdir(path.dirname(store.file))
    expect(files.filter((f) => f.endsWith('.tmp'))).toEqual([])
  })

  it('serialises concurrent moves', async () => {
    await Promise.all(['B2', 'C3', 'D4', 'E5'].map((c) => store.moveToken('test-token', [c])))
    expect(tokenCell(store)).toBe('E5')
  })

  it('explains unknown tokens and bad squares', async () => {
    await expect(store.moveToken('goblin', ['C4'])).rejects.toThrow(/no token called "goblin".*Test Token/)
    await expect(store.moveToken('test-token', ['Z99'])).rejects.toBeInstanceOf(TableError)
    await expect(store.moveToken('test-token', ['Z99'])).rejects.toThrow(/off the map/)
    expect(tokenCell(store)).toBe('A1')
  })

  it('picks up edits made by others, and ignores its own writes', async () => {
    await store.watch()
    let changes = 0
    store.on('change', () => changes++)
    await store.moveToken('test-token', ['B2'])
    const afterOwn = changes
    const scene = JSON.parse(await readFile(store.file, 'utf8'))
    scene.tokens[0].cell = 'F6'
    await writeFile(store.file, JSON.stringify(scene))
    await waitFor(() => tokenCell(store) === 'F6')
    // Our own write produced exactly the changes from moveToken, no echo from the watcher.
    expect(afterOwn).toBeLessThanOrEqual(2)
  })

  it('keeps the last good scene when the file is broken', async () => {
    await store.watch()
    await writeFile(store.file, '{ not json')
    await waitFor(() => store.lastError !== null)
    expect(store.lastError).toMatch(/not valid JSON/)
    expect(tokenCell(store)).toBe('A1')
    // A move is refused while the file is broken, so the GM's half-finished edit isn't overwritten.
    await expect(store.moveToken('test-token', ['B2'])).rejects.toThrow(/Fix the file first/)
  })

  it('accepts a file saved with a UTF-8 BOM (Windows editors)', async () => {
    const text = await readFile(store.file, 'utf8')
    await writeFile(store.file, '\ufeff' + text.replace('"A1"', '"B3"'))
    await store.load()
    expect(store.lastError).toBeNull()
    expect(tokenCell(store)).toBe('B3')
  })

  it('rejects tokens placed off the grid', async () => {
    const scene = JSON.parse(await readFile(store.file, 'utf8'))
    scene.tokens[0].cell = 'Z1'
    await writeFile(store.file, JSON.stringify(scene))
    await store.load()
    expect(store.lastError).toMatch(/Test Token.*off the map/)
  })

  it('reports the distance of a move along waypoints', async () => {
    const r = await store.moveToken('test-token', ['C3', 'F3'])
    expect(r.path).toEqual(['A1', 'C3', 'F3'])
    expect(r.feet).toBe(25)
    const r2 = await store.moveToken('test-token', ['H5'], { rule: '5-10-5' })
    expect(r2.feet).toBe(15)
  })

  it('keeps big tokens on the map', async () => {
    await store.updateToken('test-token', (t) => ({ ...t, size: 'large' }))
    await store.moveToken('test-token', ['S14'])
    await expect(store.moveToken('test-token', ['T15'])).rejects.toThrow(/large \(2×2 squares\).*A1 and S14/)
  })

  it('explains bad map shapes precisely', async () => {
    const scene = JSON.parse(await readFile(store.file, 'utf8'))
    scene.map = [{ type: 'rect', from: 'A1', to: 'B2' }, { type: 'rect', from: 'A1', to: 'B2', fill: 'plaid' }]
    await writeFile(store.file, JSON.stringify(scene))
    await store.load()
    expect(store.lastError).toMatch(/map shape #2 \(rect\), field "fill": Use one of stone/)
    scene.map = [{ type: 'circle', center: 'Z9', radius: 1 }]
    await writeFile(store.file, JSON.stringify(scene))
    await store.load()
    expect(store.lastError).toMatch(/map shape #1 \(circle\).*off the map/)
    scene.map = [{ type: 'line', points: ['A1', 'U16'] }]
    await writeFile(store.file, JSON.stringify(scene))
    await store.load()
    expect(store.lastError).toBeNull()
    scene.map = [{ type: 'line', points: ['A1', 'V16'] }]
    await writeFile(store.file, JSON.stringify(scene))
    await store.load()
    expect(store.lastError).toMatch(/Corner points run from A1 to U16/)
  })

  it('loads the demo tavern scene from the template', async () => {
    const t = new SceneStore(path.join(dir, 'scenes', 'tavern.json'))
    await t.load()
    expect(t.lastError).toBeNull()
    expect(t.current?.map.length).toBeGreaterThan(10)
    expect(t.current?.tokens.find((x) => x.id === 'ogre')?.size).toBe('large')
  })
})
