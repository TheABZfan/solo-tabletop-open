import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, rm, mkdir, writeFile, readFile, cp, utimes, symlink } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { WorldLibrary } from '../../src/main/world'
import { docxXmlToMarkdown, docxToMarkdown } from '../../src/main/docx'
import { writeZip } from '../../src/main/zip'
import { LoreHints } from '../../src/main/mcpWorldTools'
import { headingNames, isSecretPath, markdownHeadings, niceTitle, textHeadings } from '../../src/shared/world'
import { assetFile, mapImageFile } from '../../src/main/assets'
import { launchSettings } from '../../src/main/launchConfig'
import { composeBrief, createCampaign, linkWorld, loadSystems, readCampaignWorld, type GameSystem } from '../../src/main/campaign'
import { Table } from '../../src/main/table'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { mapImageUrl, mapView, RegionMapSchema } from '../../src/shared/places'
import { mapLayers } from '../../src/shared/mapArt'
import { SYSTEMS } from './helpers'

let root: string
let worlds: string
let world: string

const GREENMOOR = `# NORHAVEN CHRONICLES — GREENMOOR

*The continent*

## PART ONE — THE UNITED REPUBLIC OF MARROWEN

The Republic rules the west.

### HIGHSPIRE — THE CROWN OF THE REPUBLIC

Highspire is the capital, seat of the Senate. Its walls are white.

### FORT CARUS

A fortress on the isles of the Red Gulf. Necromancy is forbidden within its walls.

## PART TWO — THE HOLY NATION OF SUNVALE

### KOSTROVA — THE HOLY CITY

The seat of the faith.
`

const LAWS = `NORHAVEN CHRONICLES — LAWS OF THE LAND

PART ONE — COMMON LAW

Every traveller should know the common law.

MAGIC AND PRACTITIONERS

The raising of the dead is a capital crime in Sunvale and Marrowen alike.
`

const SECRET = `# SEALED ACCOUNT — ZEBULON

Zebulon's true name was hidden from all. The Highspire archives were burned to keep it so.
`

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'tabletop-world-'))
  worlds = path.join(root, 'Worlds')
  world = path.join(worlds, 'Norhaven')
  await mkdir(path.join(world, 'GM only'), { recursive: true })
  await writeFile(path.join(world, 'Norhaven Chronicles - Greenmoor.md'), GREENMOOR)
  await writeFile(path.join(world, 'Norhaven Chronicles - Laws of the Land.txt'), LAWS)
  await writeFile(path.join(world, 'GM only', 'Sealed Account - Zebulon.md'), SECRET)
  await writeFile(path.join(world, 'GM only notes.md'), '# Plans\n\nThe Tenebrous Accord will betray Highspire.\n')
  // A 1x1 PNG.
  await writeFile(
    path.join(world, 'Greenmoor Map.png'),
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  )
  await writeFile(path.join(world, 'GM only', 'secret map.png'), 'x')
})
afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('lore text helpers', () => {
  it('reads Markdown headings, and bold-only lines when there are none (and 3 more)', () => {
    // reads Markdown headings, and bold-only lines when there are none
    {
      expect(markdownHeadings(GREENMOOR).map((h) => [h.level, h.title])).toEqual([
        [1, 'Norhaven Chronicles — Greenmoor'],
        [2, 'Part One — The United Republic of Marrowen'],
        [3, 'Highspire — The Crown of the Republic'],
        [3, 'Fort Carus'],
        [2, 'Part Two — The Holy Nation of Sunvale'],
        [3, 'Kostrova — The Holy City']
      ])
      const bold = '**THE GUILD**\n\nIntro.\n\n**SECTION ONE — CHARTERS**\n\nText.\n\n**Why a Charter Matters**\n\nMore.\n'
      expect(markdownHeadings(bold).map((h) => h.title)).toEqual(['The Guild', 'Section One — Charters', 'Why a Charter Matters'])
    }

    // reads ALL CAPS lines as headings in plain text
    expect(textHeadings(LAWS).map((h) => h.title)).toEqual(['Norhaven Chronicles — Laws of the Land', 'Part One — Common Law', 'Magic and Practitioners'])

    // names from headings
    expect(headingNames('HIGHSPIRE — THE CROWN OF THE REPUBLIC')).toContain('Highspire')
    expect(headingNames('STRATTON & HOLM')).toEqual(expect.arrayContaining(['Stratton', 'Holm']))
    expect(headingNames('PART ONE — COMMON LAW')).toEqual([])
    expect(niceTitle('THE 9TH LEGION')).toBe('The 9th Legion')

    // marks GM only files and folders as secret
    expect(isSecretPath('GM only/Sealed Account.md')).toBe(true)
    expect(isSecretPath('gm-only notes.md')).toBe(true)
    expect(isSecretPath('Lore/GM Only/x.md')).toBe(true)
    expect(isSecretPath('Greenmoor.md')).toBe(false)
    expect(isSecretPath('Gmail.md')).toBe(false)
  })
})

describe('Word and PDF files', () => {
  it('turns Word XML into Markdown: headings, bold, lists, tables, a bold term set apart', () => {
    const styles = '<w:styles><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style></w:styles>'
    const p = (inner: string, pPr = ''): string => `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${inner}</w:p>`
    const r = (t: string, rPr = ''): string => `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${t}</w:t></w:r>`
    const xml = `<w:document><w:body>${[
      p(r('The Legions'), '<w:pStyle w:val="Heading1"/>'),
      p(r('Soldiers &amp; ') + r('officers', '<w:b/>') + r(' serve.')),
      p(r('Legatus  ', '<w:b/>') + r('Commander of a legion.')),
      p(r('First'), '<w:numPr><w:ilvl w:val="0"/></w:numPr>'),
      p(r('Second'), '<w:numPr><w:ilvl w:val="0"/></w:numPr>'),
      `<w:tbl><w:tr><w:tc>${p(r('Rank'))}</w:tc><w:tc>${p(r('Pay'))}</w:tc></w:tr><w:tr><w:tc>${p(r('Miles'))}</w:tc><w:tc>${p(r('2 sp'))}</w:tc></w:tr></w:tbl>`
    ].join('')}</w:body></w:document>`
    expect(docxXmlToMarkdown(xml, styles)).toBe(
      '# The Legions\n\nSoldiers & **officers** serve.\n\n**Legatus** — Commander of a legion.\n\n- First\n- Second\n\n| Rank | Pay |\n| --- | --- |\n| Miles | 2 sp |\n'
    )
  })

  it('reads a .docx file (a zip of XML)', async () => {
    const xmlFile = path.join(root, 'document.xml')
    await writeFile(xmlFile, '<w:document><w:body><w:p><w:r><w:t>Hello Greenmoor</w:t></w:r></w:p></w:body></w:document>')
    const docx = path.join(world, 'Guild Handbook.docx')
    await writeZip(docx, [{ name: 'word/document.xml', source: xmlFile }])
    expect(await docxToMarkdown(docx)).toBe('Hello Greenmoor\n')
    await writeFile(path.join(root, 'bad.docx'), 'not a zip')
    await expect(docxToMarkdown(path.join(root, 'bad.docx'))).rejects.toThrow(/can't be read/)
  })
})

describe('the world library', () => {
  it('indexes, reads and searches the lore, and never gives a GM only file unless asked', async () => {
    // indexes every lore file, with short ids, and keeps GM only files apart
    {
      const w = (await WorldLibrary.open(worlds, 'Norhaven'))!
      expect(w.name).toBe('Norhaven')
      const pub = w.docList()
      expect(pub.map((d) => d.id).sort()).toEqual(['greenmoor', 'laws-of-the-land'])
      const all = w.docList({ secret: true })
      expect(all.filter((d) => d.secret).map((d) => d.file).sort()).toEqual(['GM only notes.md', 'GM only/Sealed Account - Zebulon.md'])
      expect(pub.find((d) => d.id === 'greenmoor')!.toc.map((t) => t.id)).toContain('greenmoor/highspire')
      expect(w.pictures()).toEqual(['Greenmoor Map.png'])
      expect(w.pictures({ secret: true })).toContain('GM only/secret map.png')
    }

    // reads sections by id, title or name, and never a secret one unless asked
    {
      const w = (await WorldLibrary.open(worlds, 'Norhaven'))!
      const seg = w.read('greenmoor/highspire')!
      expect(seg.title).toBe('Highspire — The Crown of the Republic')
      expect(seg.trail).toEqual(['Norhaven Chronicles — Greenmoor', 'Part One — The United Republic of Marrowen'])
      expect(seg.text).toContain('seat of the Senate')
      expect(seg.text).not.toContain('Fort Carus')
      expect(w.read('Highspire')!.id).toBe('greenmoor/highspire')
      expect(w.read('fort carus')!.id).toBe('greenmoor/fort-carus')
      const part = w.read('greenmoor/part-one')!
      expect(part.text).toContain('FORT CARUS')
      expect(part.children.map((c) => c.id)).toEqual(['greenmoor/highspire', 'greenmoor/fort-carus'])
      expect(w.read('Sealed Account — Zebulon')).toBeNull()
      expect(w.read('Sealed Account — Zebulon', { secret: true })!.secret).toBe(true)
    }

    // searches, best first, leaving secrets out unless asked
    {
      const w = (await WorldLibrary.open(worlds, 'Norhaven'))!
      expect(w.search('necromancy forbidden')[0].id).toBe('greenmoor/fort-carus')
      expect(w.search('raising the dead')[0].id).toBe('laws-of-the-land/magic-and-practitioners')
      expect(w.search('Zebulon')).toEqual([])
      const s = w.search('Zebulon', { secret: true })
      expect(s[0].secret).toBe(true)
      expect(w.search('Highspire', { doc: 'laws-of-the-land' })).toEqual([])
    }

    // finds names in a message, only from public lore
    {
      const w = (await WorldLibrary.open(worlds, 'Norhaven'))!
      expect(w.namesIn('We ride from Highspire to Fort Carus at dawn.').map((n) => n.name)).toEqual(['Fort Carus', 'Highspire'])
      // "Carus" inside "Fort Carus" doesn't count twice; Zebulon (secret) is never a hint.
      expect(w.namesIn('Who was Zebulon?')).toEqual([])
    }
  })

  it('notices added, changed and removed files', async () => {
    const w = (await WorldLibrary.open(worlds, 'Norhaven'))!
    w.scanEvery = 0
    await writeFile(path.join(world, 'Dragons.md'), '# THE DRAGONS\n\n## VORKALIS\n\nThe red wyrm of the Dwarven Hills.\n')
    await w.refresh()
    expect(w.read('Vorkalis')!.text).toContain('red wyrm')
    const file = path.join(world, 'Dragons.md')
    await writeFile(file, '# THE DRAGONS\n\n## VORKALIS\n\nThe red wyrm sleeps beneath Holm.\n')
    await utimes(file, new Date(), new Date(Date.now() + 5000))
    await w.refresh()
    expect(w.read('Vorkalis')!.text).toContain('beneath Holm')
    await rm(file)
    await w.refresh()
    expect(w.read('Vorkalis')).toBeNull()
  })

  it('lists worlds and refuses odd names', async () => {
    await mkdir(path.join(worlds, 'Other World'))
    expect(await WorldLibrary.list(worlds)).toEqual(['Norhaven', 'Other World'])
    expect(await WorldLibrary.open(worlds, '..')).toBeNull()
    expect(await WorldLibrary.open(worlds, 'Norhaven/GM only')).toBeNull()
    expect(await WorldLibrary.open(worlds, 'Nowhere')).toBeNull()
  })
})

describe('lore hints', () => {
  it('introduces the world once per session and points at lore for names, without repeating them', async () => {
    const w = (await WorldLibrary.open(worlds, 'Norhaven'))!
    const hints = new LoreHints(3)
    const first = hints.forPrompt(w, 'We reach Highspire.', 's1')!
    expect(first).toContain('This campaign is set in Norhaven')
    expect(first).toContain('Highspire → read_lore "greenmoor/highspire"')
    expect(hints.forPrompt(w, 'Still in Highspire.', 's1')).toBeNull()
    expect(hints.forPrompt(w, 'On to Fort Carus.', 's1')).toContain('Fort Carus')
    expect(hints.forPrompt(w, 'hello', 's1')).toBeNull()
    expect(hints.forPrompt(w, 'Back to Highspire.', 's1')).toContain('Highspire')
    expect(hints.forPrompt(w, 'Hi', 's2')).toContain('This campaign is set in Norhaven')
    expect(hints.forPrompt(null, 'Highspire', 's3')).toBeNull()
  })
})

describe('pictures and access', () => {
  it('serves world pictures, never secret ones or anything outside the world', async () => {
    const camp = path.join(root, 'Camp')
    await mkdir(path.join(camp, 'gm-secrets'), { recursive: true })
    await writeFile(path.join(camp, 'gm-secrets', 'x.png'), 'x')
    expect(assetFile(camp, 'tabletop-asset://world/Greenmoor%20Map.png', world)).toBe(await realpathOf(path.join(world, 'Greenmoor Map.png')))
    expect(assetFile(camp, 'tabletop-asset://world/GM%20only/secret%20map.png', world)).toBeNull()
    expect(assetFile(camp, 'tabletop-asset://world/..%2FValdenmere%2FAshvale%20Map.png', world)).toBeNull()
    expect(assetFile(camp, 'tabletop-asset://world/Greenmoor%20Map.png', null)).toBeNull()
    expect(assetFile(camp, 'tabletop-asset://campaign/gm-secrets/x.png', world)).toBeNull()
    expect(mapImageFile(camp, world, 'world:Greenmoor Map.png')).not.toBeNull()
    expect(mapImageFile(camp, null, 'world:Greenmoor Map.png')).toBeNull()
    expect(mapImageFile(camp, world, 'world:Norhaven Chronicles - Greenmoor.md')).toBeNull()
    if (process.platform !== 'win32') {
      await symlink(path.join(world, 'GM only', 'secret map.png'), path.join(world, 'innocent.png'))
      expect(mapImageFile(camp, world, 'world:innocent.png')).toBeNull()
    }
  })

  it('the GM may read the worlds folder but never change it', () => {
    const s = launchSettings('http://127.0.0.1:5/hooks/prompt', null, worlds) as { permissions: { allow: string[]; deny: string[]; additionalDirectories: string[] } }
    expect(s.permissions.additionalDirectories).toEqual([path.resolve(worlds)])
    expect(s.permissions.allow.some((a) => a.startsWith('Read('))).toBe(true)
    expect(s.permissions.deny.length).toBe(1)
  })
})

async function realpathOf(p: string): Promise<string> {
  const { realpath } = await import('node:fs/promises')
  return realpath(p)
}

describe('campaigns set in a world', () => {
  let systems: GameSystem[]
  const mapJson = {
    schemaVersion: 1,
    name: 'Greenmoor',
    width: 2000,
    height: 1400,
    image: 'Greenmoor Map.png',
    places: [{ id: 'highspire', name: 'Highspire', x: 520, y: 277, mark: 'city', lore: 'greenmoor/highspire', drawn: true }]
  }
  beforeEach(async () => {
    systems = await loadSystems(SYSTEMS)
    await writeFile(path.join(world, 'Greenmoor.map.json'), JSON.stringify(mapJson))
  })

  it('makes a campaign in a world: links it, adds the world notes and the ready-made map', async () => {
    const dir = path.join(root, 'Campaigns', 'Ashes')
    await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'blank', dir, name: 'Ashes', worldsDir: worlds, world: 'Norhaven' })
    expect(await readCampaignWorld(dir)).toBe('Norhaven')
    const md = await readFile(path.join(dir, 'AGENTS.md'), 'utf8')
    expect(md).toContain('Norhaven')
    expect(md).toContain(path.resolve(worlds))
    expect(md).toContain('search_lore')
    const map = RegionMapSchema.parse(JSON.parse(await readFile(path.join(dir, 'maps', 'greenmoor.json'), 'utf8')))
    expect(map.image).toBe('world:Greenmoor Map.png')
    expect(map.revealed).toBe(true)
    expect(map.places[0].lore).toBe('greenmoor/highspire')
    await expect(createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'blank', dir: path.join(root, 'C2'), name: 'X', worldsDir: worlds, world: 'Nowhere' })).rejects.toThrow(
      /no world "Nowhere"/
    )
  })

  it('links and unlinks an existing campaign, keeping a map the GM already changed', async () => {
    const dir = path.join(root, 'Campaigns', 'Old')
    await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'blank', dir, name: 'Old' })
    expect(await readCampaignWorld(dir)).toBeNull()
    expect((await linkWorld(dir, worlds, 'Norhaven')).maps).toEqual(['greenmoor'])
    await writeFile(path.join(dir, 'maps', 'greenmoor.json'), JSON.stringify({ ...mapJson, name: 'Greenmoor (ours)', image: 'world:Greenmoor Map.png' }))
    expect((await linkWorld(dir, worlds, 'Norhaven')).maps).toEqual([])
    expect(JSON.parse(await readFile(path.join(dir, 'maps', 'greenmoor.json'), 'utf8')).name).toBe('Greenmoor (ours)')
    await linkWorld(dir, worlds, null)
    expect(await readCampaignWorld(dir)).toBeNull()
    expect(existsSync(path.join(dir, 'maps', 'greenmoor.json'))).toBe(true)
  })

  it('the brief no longer points the GM at the whole Worlds folder (only its own world, through the lore tools)', async () => {
    const sys = systems.find((s) => s.id === 'dnd5e-2024')!
    const brief = await composeBrief(sys, null, worlds)
    expect(brief).not.toContain(path.resolve(worlds))
    expect(brief).toContain('You can read only that')
    expect(await composeBrief(sys, null)).not.toContain('{{WORLDS_DIR}}')
  })

  it('draws a picture map with click spots for places already on the picture', () => {
    const m = RegionMapSchema.parse({ ...mapJson, image: 'world:Greenmoor Map.png' })
    expect(mapImageUrl(m.image!)).toBe('tabletop-asset://world/Greenmoor%20Map.png')
    expect(mapImageUrl('art/my map.jpg')).toBe('tabletop-asset://campaign/art/my%20map.jpg')
    const layers = mapLayers(mapView('greenmoor', m), mapImageUrl(m.image!))
    expect(layers.body).toContain('<image')
    expect(layers.body).toContain('tabletop-asset://world/Greenmoor%20Map.png')
    expect(layers.body).toContain('<title>Highspire</title>')
  })
})

describe('GM tools and the world', () => {
  let table: Table
  let mcp: RunningMcpServer
  let client: Client | null = null
  let camp: string
  let linked: WorldLibrary | null

  beforeEach(async () => {
    const systems = await loadSystems(SYSTEMS)
    camp = path.join(root, 'Campaigns', 'Ashes')
    await createCampaign(systems, { systemId: 'dnd5e-2024', templateId: 'blank', dir: camp, name: 'Ashes', worldsDir: worlds, world: 'Norhaven' })
    linked = await WorldLibrary.open(worlds, 'Norhaven')
    table = await Table.open(camp, { systemsDir: SYSTEMS, worldRoot: () => linked?.root ?? null })
    mcp = await startMcpServer({ table: () => table, rules: () => null, world: () => linked })
  })
  afterEach(async () => {
    await client?.close()
    client = null
    await mcp.close()
    await table.close()
  })

  const call = async (name: string, args: Record<string, unknown> = {}): Promise<{ text: string; isError: boolean }> => {
    if (!client) {
      client = new Client({ name: 'test', version: '0' })
      await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url), { requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } } }))
    }
    const r = (await client.callTool({ name, arguments: args })) as { content: { type: string; text?: string }[]; isError?: boolean }
    return { text: r.content.map((c) => c.text ?? '').join('\n'), isError: !!r.isError }
  }

  it('world_overview lists the documents, marking the secret ones', async () => {
    const r = await call('world_overview')
    expect(r.text).toContain('World "Norhaven"')
    expect(r.text).toContain('Highspire — The Crown of the Republic [greenmoor/highspire]')
    expect(r.text).toMatch(/Sealed Account.*GM ONLY/)
  })

  it('search_lore and read_lore', async () => {
    expect((await call('search_lore', { query: 'Senate' })).text).toContain('[greenmoor/highspire]')
    expect((await call('search_lore', { query: 'Zebulon' })).text).toContain('(GM ONLY)')
    expect((await call('search_lore', { query: 'Zebulon', public_only: true })).text).toContain('Nothing in Norhaven')
    const r = await call('read_lore', { id: 'Sealed Account — Zebulon' })
    expect(r.text).toContain('GM ONLY: secret lore')
    const miss = await call('read_lore', { id: 'Highspyre' })
    expect(miss.isError).toBe(true)
  })

  it('says so when the campaign has no world', async () => {
    linked = null
    const r = await call('world_overview')
    expect(r.isError).toBe(true)
    expect(r.text).toContain("isn't linked")
  })

  it('a region map can use a world picture, but not a secret one', async () => {
    const base = { id: 'greenmoor2', name: 'Greenmoor', width: 2000, height: 1400, places: [{ id: 'holm', name: 'Holm', x: 1100, y: 600, drawn: true }] }
    expect((await call('write_map', { ...base, image: 'world:Greenmoor Map.png' })).isError).toBe(false)
    const bad = await call('write_map', { ...base, image: 'world:GM only/secret map.png' })
    expect(bad.isError).toBe(true)
    linked = null
    expect((await call('write_map', { ...base, image: 'world:Greenmoor Map.png' })).text).toMatch(/isn't linked to a world/)
  })
})

void cp
