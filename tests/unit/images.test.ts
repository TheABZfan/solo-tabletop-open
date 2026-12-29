import { afterEach, beforeEach, expect, it } from 'vitest'
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { dropPortraits, ensureImageFolders, playerPortrait } from '../../src/main/images'
import { seededRng } from '../../src/main/dicePhysics'
import { SYSTEMS, tempCampaign, waitFor } from './helpers'

// The campaign's images/ folder, what the GM hears of it, and portraits on sheets.

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const other = (n: number): Buffer => Buffer.concat([PNG, Buffer.from([n])])

let dir: string
let cleanup: () => Promise<void>
let table: Table
const open = async (): Promise<Table> => {
  const t = await Table.open(dir, { rng: seededRng(7), systemsDir: SYSTEMS })
  await t.images.watch()
  return t
}
const names = (): string[] => table.images.view().images.map((i) => i.path).sort()

beforeEach(async () => {
  ;({ dir, cleanup } = await tempCampaign())
  table = await open()
})
afterEach(async () => {
  await table.close()
  await cleanup()
})

it('keeps pictures added in the app or put in the folder by hand, and tells the GM of each once', async () => {
  expect(await readdir(path.join(dir, 'images'))).toEqual([])
  // Added from the window: a safe, free name with the ending of what it really is; the same picture only once.
  expect(await table.images.add('C:\\Pics\\My: hero?.jpeg', PNG)).toBe('images/My hero.png')
  expect(await table.images.add('again.png', PNG)).toBe('images/My hero.png')
  expect(await table.images.add('my hero.png', other(1))).toBe('images/my hero 2.png')
  await expect(table.images.add('notes.png', Buffer.from('hello there, not a picture'))).rejects.toThrow(/isn't a picture/)
  expect(table.images.view().images.every((i) => i.isNew)).toBe(true)
  const heard = await table.events.takeForGm()
  expect(heard).toContain('"images/My hero.png"')
  expect(heard).toContain('look {what: "image"')
  expect(table.images.view().images.some((i) => i.isNew)).toBe(false)

  // Put there with Windows while the app is open (also in a folder of its own); other files don't count.
  await mkdir(path.join(dir, 'images', 'Places'))
  await writeFile(path.join(dir, 'images', 'Places', 'Keep.PNG'), other(2))
  await writeFile(path.join(dir, 'images', 'readme.txt'), 'x')
  await waitFor(() => names().length === 3)
  expect(await table.events.takeForGm()).toContain('"images/Places/Keep.PNG"')
  expect(table.images.find('keep')).toBe('images/Places/Keep.PNG')
  expect(table.images.file('images/../campaign.json')).toBeNull()

  // While it is closed: heard of the next time, and only the new one.
  await table.close()
  await copyFile(path.join(dir, 'images', 'My hero.png'), path.join(dir, 'images', 'Late.png'))
  table = await open()
  const late = await table.events.takeForGm()
  expect(late).toContain('put a picture')
  expect(late).toContain('"images/Late.png"')
})

it('gives his character and companions a portrait, which survives other changes and goes when the picture does', async () => {
  const pc = table.sheets.list().find((s) => s.kind === 'pc')!
  const rel = await table.images.add('Hero.png', PNG)
  await playerPortrait(table, pc.id, rel)
  await table.sheets.update(pc.id, (s) => ({ ...s, subtitle: 'Level 4' }))
  expect(table.sheetsView().sheets.find((s) => s.id === pc.id)?.portrait).toBe(rel)
  expect(await table.events.takeForGm()).toContain(`gave ${pc.name} a portrait`)
  await expect(playerPortrait(table, pc.id, 'images/none.png')).rejects.toThrow(/no longer/)
  const npc = table.sheets.list().find((s) => s.kind === 'npc')
  if (npc) await expect(playerPortrait(table, npc.id, rel)).rejects.toThrow(/your own/)
  await rm(path.join(dir, rel))
  await dropPortraits(table, rel)
  expect(JSON.parse(await readFile(path.join(dir, 'sheets', `${pc.id}.json`), 'utf8')).portrait).toBeUndefined()
})

it('makes the folder in every campaign, and only there', async () => {
  const root = path.dirname(dir)
  await rm(path.join(dir, 'images'), { recursive: true })
  await mkdir(path.join(root, 'Not a campaign'))
  await ensureImageFolders(root)
  expect(await readdir(path.join(dir, 'images'))).toEqual([])
  expect(await readdir(path.join(root, 'Not a campaign'))).toEqual([])
})
