import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { Table } from '../../src/main/table'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { addMember, addSquad, removeMember } from '../../src/main/companies'
import { CompaniesFileSchema, checkCompanies, companyArt, findMember, type CompaniesFile } from '../../src/shared/companies'
import { BORDER_STYLES, GLYPH_NAMES, GLYPHS, PATTERNS, SvgArtSchema, TOKEN_SHAPES, buildSvg, checkArt } from '../../src/shared/tokenArt'
import { RANKS } from '../../src/shared/emblems'
import { SYSTEMS, tempCampaign } from './helpers'

const blacks = (): CompaniesFile =>
  CompaniesFileSchema.parse({
    schemaVersion: 1,
    companies: [
      {
        id: 'blacks',
        name: 'The Thornwick Blacks',
        look: { shape: 'circle', color: '#141210', borderColor: '#d9a93a', glyphColor: '#e8c25a' },
        squads: [
          { id: 'dugga', name: "Dugga's foot", glyph: 'spears', members: [{ name: 'Dugga', rank: 'bar', aliases: ['Corporal Dugga'] }, { name: 'Rolf' }] },
          { id: 'maret', name: "Maret's crossbows", glyph: 'crossbow', members: [{ name: 'Maret Holt', aliases: ['Maret'], rank: 'bar' }, { name: 'Joos' }] },
          { id: 'officers', name: 'Officers', glyph: 'horn', members: [{ name: 'Mira', keepSymbol: true }, { name: 'Hero', keepSymbol: true }] }
        ]
      }
    ]
  })

describe('token pictures: the new options', () => {
  it('draws every symbol, shape, pattern, rim and rank; refuses an unknown badge symbol', () => {
    // draws every symbol, shape, pattern, rim and rank
    expect(GLYPH_NAMES.length).toBeGreaterThanOrEqual(60)
    for (const g of ['horn', 'crossbow', 'spears', 'shield-wall', 'horse', 'tower', 'anvil', 'raven', 'quill']) expect(GLYPHS[g]).toBeDefined()
    for (const shape of TOKEN_SHAPES)
      for (const pattern of PATTERNS) {
        const svg = buildSvg(SvgArtSchema.parse({ kind: 'svg', shape, pattern, glyph: 'stag' }))
        expect(svg).toMatch(/^<svg[\s\S]*<\/svg>$/)
        expect(svg).not.toMatch(/NaN|undefined/)
      }
    for (const borderStyle of BORDER_STYLES)
      for (const rank of RANKS) {
        const svg = buildSvg(SvgArtSchema.parse({ kind: 'svg', glyph: 'tower', initials: 'CZ', rank, borderStyle, badge: 'crown', borderColor: '#c0c4cc' }))
        expect(svg).not.toMatch(/NaN|undefined/)
        expect(svg).toContain('#c0c4cc')
      }
    for (const g of GLYPH_NAMES) expect(buildSvg(SvgArtSchema.parse({ kind: 'svg', glyph: g }))).not.toMatch(/NaN|undefined/)

    // refuses an unknown badge symbol
    expect(() => checkArt(SvgArtSchema.parse({ kind: 'svg', badge: 'teapot' }))).toThrow(/no symbol "teapot" for the badge/)
  })
})

describe('company colours (pure)', () => {
  it('finds a member by name, alias, title or numbered copy, but not in disguise (and 4 more)', () => {
    // finds a member by name, alias, title or numbered copy, but not in disguise
    {
      const f = blacks()
      expect(findMember(f, 'Dugga')?.squad.id).toBe('dugga')
      expect(findMember(f, 'corporal dugga')?.squad.id).toBe('dugga')
      expect(findMember(f, 'Maret')?.member.name).toBe('Maret Holt')
      expect(findMember(f, 'Sergeant Rolf')?.member.name).toBe('Rolf')
      expect(findMember(f, 'Rolf (2)')?.member.name).toBe('Rolf')
      expect(findMember(f, 'Joos (as Otto)')).toBeUndefined()
      expect(findMember(f, 'Bandit')).toBeUndefined()
    }

    // dresses a member in the company look with the squad's symbol and rank
    {
      const m = findMember(blacks(), 'Dugga')!
      const a = companyArt(m)
      expect(a).toMatchObject({ shape: 'circle', color: '#141210', borderColor: '#d9a93a', glyph: 'spears', rank: 'bar', glyphColor: '#e8c25a' })
      expect(a.initials).toBeUndefined()
    }

    // keeps the symbol and initials of a companion who keeps their own
    {
      const m = findMember(blacks(), 'Mira')!
      const a = companyArt(m, { kind: 'svg', shape: 'shield', color: '#336633', glyph: 'bow', initials: 'MI', side: 'party', pattern: 'plain' })
      expect(a).toMatchObject({ shape: 'circle', color: '#141210', glyph: 'bow', initials: 'MI', borderColor: '#d9a93a' })
      // No look of her own yet: the squad symbol and her initials.
      expect(companyArt(m)).toMatchObject({ glyph: 'horn', initials: 'M' })
    }

    // refuses someone on two lists, a missing symbol or a doubled id
    {
      const f = blacks()
      f.companies[0].squads[1].members.push({ name: 'Rolf' })
      expect(() => checkCompanies(f)).toThrow(/"Rolf" is on two lists/)
      const g = blacks()
      g.companies[0].squads[0].glyph = 'teapot'
      expect(() => checkCompanies(g)).toThrow(/no symbol "teapot"/)
    }

    // adds squads on the template, moves and removes members
    {
      let f = blacks()
      expect(() => addSquad(f, { name: 'New foot', glyph: 'spears' })).toThrow(/already uses the symbol "spears"/)
      f = addSquad(f, { name: "Sander's foot", glyph: 'shield-wall', members: [{ name: 'Sander', rank: 'bar' }] }).next
      expect(f.companies[0].squads.at(-1)).toMatchObject({ id: 'sanders-foot', glyph: 'shield-wall' })
      expect(companyArt(findMember(f, 'Sander')!)).toMatchObject({ color: '#141210', glyph: 'shield-wall', rank: 'bar' })
      const moved = addMember(f, { squad: 'sanders-foot', name: 'Rolf', rank: 'chevron' })
      expect(moved.result).toMatch(/moved from Dugga's foot/)
      expect(findMember(moved.next, 'Rolf')).toMatchObject({ squad: { id: 'sanders-foot' }, member: { rank: 'chevron' } })
      const gone = removeMember(moved.next, 'Rolf')
      expect(findMember(gone.next, 'Rolf')).toBeUndefined()
      expect(() => removeMember(gone.next, 'Rolf')).toThrow(/isn't on any company list/)
    }
  })
})

describe('company colours on the table', () => {
  let dir: string
  let cleanup: () => Promise<void>
  let table: Table
  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    await writeFile(path.join(dir, 'companies.json'), JSON.stringify(blacks()))
    table = await Table.open(dir, { systemsDir: SYSTEMS })
  })
  afterEach(async () => {
    await table.close()
    await cleanup()
  })

  it('works without a companies.json', async () => {
    const { dir: d2, cleanup: c2 } = await tempCampaign()
    const t = await Table.open(d2, { systemsDir: SYSTEMS })
    try {
      expect(t.companies.current?.companies).toEqual([])
      // No company: Mira just gets her automatic sprite.
      const v = t.view()
      const mira = v.scene!.tokens.find((x) => x.id === 'mira')!
      expect(mira.art).toMatch(/^auto-/)
      expect(v.art[mira.art!]).toMatchObject({ kind: 'creature', template: 'person' })
      expect(v.art[mira.art!]).not.toHaveProperty('baseColor')
    } finally {
      await t.close()
      await c2()
    }
  })

  it("puts the company look on members' tokens and sheets, whatever the GM's art", async () => {
    // A Black on the map, with the GM's own picture.
    await table.scenes.addToken({ id: 'rolf', name: 'Rolf', owner: 'gm', cell: 'A1', art: 'bandit', conditions: [] } as never)
    const v = table.view()
    const rolf = v.scene!.tokens.find((t) => t.id === 'rolf')!
    // His automatic sprite, on the company's black base with a gold rim and the squad's badge.
    expect(rolf.art).toMatch(/^co-blacks-dugga-rolf~auto-/)
    expect(v.art[rolf.art!]).toMatchObject({ kind: 'creature', template: 'person', baseShape: 'disc', baseColor: '#141210', borderColor: '#d9a93a', badge: 'spears' })
    // Mira keeps her own symbol (from her token's picture) on the company's black and gold.
    const mira = v.scene!.tokens.find((t) => t.id === 'mira')!
    expect(v.art[mira.art!]).toMatchObject({ kind: 'creature', baseColor: '#141210', borderColor: '#d9a93a' })
    expect(v.art[mira.art!].kind === 'creature' && v.art[mira.art!]).not.toMatchObject({ badge: 'horn' })
    // Not a member: an automatic sprite without the company's colours.
    const barkeep = v.scene!.tokens.find((t) => t.id === 'barkeep')!
    expect(barkeep.art).toMatch(/^auto-/)
    expect(v.art[barkeep.art!]).not.toHaveProperty('baseColor')
    // The sheet preview matches.
    expect(table.sheetsView().sheets.find((s) => s.id === 'mira')?.tokenArt).toMatchObject({ color: '#141210' })
  })

  it('reports a broken companies.json and keeps the last good one', async () => {
    await table.companies.update((f) => addSquad(f, { name: 'Riders', glyph: 'horse' }))
    expect(JSON.parse(await readFile(path.join(dir, 'companies.json'), 'utf8')).companies[0].squads).toHaveLength(4)
    await expect(table.companies.update(() => ({ next: { schemaVersion: 1, companies: [{ ...blacks().companies[0], id: 'Bad Id' }] } as CompaniesFile, result: null }))).rejects.toThrow(/companies\.json has problems/)
    expect(table.companies.current?.companies[0].squads).toHaveLength(4)
  })

  describe('the GM tool', () => {
    let mcp: RunningMcpServer
    let client: Client
    const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
    beforeEach(async () => {
      mcp = await startMcpServer({ table: () => table, renderArt: async () => PNG, onActivity: () => undefined, onPromptHook: async () => null })
      client = new Client({ name: 't', version: '0' })
      await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url), { requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } } }))
    })
    afterEach(async () => {
      await client.close()
      await mcp.close()
    })
    const call = async (name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean; images: number }> => {
      const r = await client.callTool({ name, arguments: args })
      const c = r.content as { type: string; text?: string }[]
      return { text: c.filter((x) => x.type === 'text').map((x) => x.text).join('\n'), isError: !!r.isError, images: c.filter((x) => x.type === 'image').length }
    }

    it('lists, adds a squad on the template with a preview, and adds a recruit', async () => {
      expect((await call('company_colours', { action: 'list' })).text).toMatch(/Dugga's foot \(squad dugga, symbol spears\): Dugga \[bar\]/)
      const sq = await call('company_colours', { action: 'add_squad', name: "Falk's riders", glyph: 'horse', members: [{ name: 'Imke Falk', rank: 'chevron', aliases: ['Sergeant Falk'] }] })
      expect(sq.isError).toBe(false)
      expect(sq.text).toMatch(/Added Falk's riders \(squad falks-riders\)/)
      expect(sq.images).toBe(1)
      const same = await call('company_colours', { action: 'add_squad', name: 'Scouts', glyph: 'horse' })
      expect(same.isError).toBe(true)
      expect(same.text).toMatch(/already uses the symbol "horse"/)
      const rec = await call('company_colours', { action: 'add_member', squad: "Dugga's foot", name: 'Thrain' })
      expect(rec.text).toMatch(/Thrain is on Dugga's foot's list/)
      const added = await call('add_token', { name: 'Thrain', cell: 'B2' })
      expect(added.text).toMatch(/wears the colours of The Thornwick Blacks \(Dugga's foot\)/)
      expect(table.view().scene!.tokens.find((t) => t.name === 'Sergeant Falk' || t.name === 'Thrain')?.art).toMatch(/^co-blacks-dugga-thrain~auto-/)
    })
  })
})
