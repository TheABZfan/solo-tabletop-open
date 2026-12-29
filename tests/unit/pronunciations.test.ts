import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { deletePronunciation, lexicon, setPronunciation, setPronunciationWorldsDir } from '../../src/main/pronunciations'
import { setNarratorOn, spokenFor } from '../../src/main/narrator'
import { applyPronunciations, ipaParts, mergeLexicon, pronunciationSample, stripIpa, wordToFix, wordTokens } from '../../src/shared/pronunciations'
import { tempCampaign } from './helpers'

describe('applying pronunciations', () => {
  const list = [
    { word: 'Frieda', say: 'Freeda' },
    { word: 'Hrok', say: 'Chrock' },
    { word: 'Old Hrok', say: 'Old Chrock the Elder' }
  ]

  it('whole words only, case ignored (and 5 more)', () => {
    // whole words only, case ignored
    expect(applyPronunciations('Frieda waves. FRIEDA! frieda?', list)).toBe('Freeda waves. Freeda! Freeda?')
    expect(applyPronunciations('Friedan and Friedas stay as they are.', list)).toBe('Friedan and Friedas stay as they are.')
    expect(applyPronunciations('Hroks', list)).toBe('Hroks')

    // keeps possessives, straight and curly
    expect(applyPronunciations("Frieda's cloak and Hrok’s axe.", list)).toBe("Freeda's cloak and Chrock’s axe.")

    // longer entries win over the words inside them
    expect(applyPronunciations('Old Hrok nods to Hrok.', list)).toBe('Old Chrock the Elder nods to Chrock.')

    // an IPA entry becomes exact sounds, possessive added
    {
      const ipa = [{ word: 'Hrok', say: 'Chrock', ipa: '/xɹˈɒk/' }]
      expect(applyPronunciations('Hrok grins.', ipa)).toBe('⟦xɹˈɒk⟧ grins.')
      expect(applyPronunciations("Hrok's axe.", ipa)).toBe('⟦xɹˈɒks⟧ axe.')
      expect(ipaParts('⟦xɹˈɒk⟧ grins.')).toEqual([
        { ipa: true, s: 'xɹˈɒk' },
        { ipa: false, s: ' grins.' }
      ])
      expect(stripIpa('⟦xɹˈɒk⟧ grins.')).toBe('grins.')
    }

    // campaign entries win over the world
    {
      const merged = mergeLexicon([{ word: 'Frieda', say: 'Fry-da' }, { word: 'Ostmark', say: 'Ost-mark' }], [{ word: 'frieda', say: 'Freeda' }])
      expect(merged).toEqual([
        { word: 'frieda', say: 'Freeda', from: 'campaign' },
        { word: 'Ostmark', say: 'Ost-mark', from: 'world' }
      ])
    }

    // a sample line to hear an entry in context
    expect(pronunciationSample({ word: 'Frieda', say: 'Freeda' })).toBe('They call it Freeda. Freeda waits for you.')
  })
})

let dir: string
let worlds: string
let cleanup: () => Promise<void>
let table: Table

beforeEach(async () => {
  ;({ dir, cleanup } = await tempCampaign())
  worlds = path.join(path.dirname(dir), 'Worlds')
  setPronunciationWorldsDir(() => worlds)
  table = await Table.open(dir, { rng: seededRng(1) })
})

afterEach(async () => {
  await table.close()
  await cleanup()
})

describe('pronunciation files', () => {
  it('saves to the campaign, changes and deletes', async () => {
    await setPronunciation(table, { word: 'Frieda', say: 'Freeda' })
    expect(JSON.parse(await readFile(path.join(dir, 'pronunciations.json'), 'utf8'))).toEqual([{ word: 'Frieda', say: 'Freeda' }])
    await setPronunciation(table, { word: 'frieda', say: 'Free-da' })
    expect(lexicon(table)).toEqual([{ word: 'frieda', say: 'Free-da', from: 'campaign' }])
    await deletePronunciation(table, 'FRIEDA')
    expect(lexicon(table)).toEqual([])
    await expect(deletePronunciation(table, 'Nobody')).rejects.toThrow(/not in/)
  })

  it("reads the linked world's list, with the campaign's entries over it; the player's hand edits count", async () => {
    await mkdir(path.join(worlds, 'Aldmoor'), { recursive: true })
    await writeFile(path.join(worlds, 'Aldmoor', 'pronunciations.json'), JSON.stringify([{ word: 'Ostmark', say: 'Ost-mark' }, { word: 'Hrok', say: 'Rock' }]))
    await table.campaign.update((c) => ({ next: { ...c, world: 'Aldmoor' }, result: null }))
    await writeFile(path.join(dir, 'pronunciations.json'), JSON.stringify([{ word: 'Hrok', say: 'Chrock' }, { bad: true }]))
    expect(lexicon(table).map((e) => `${e.word}=${e.say}:${e.from}`)).toEqual(['Hrok=Chrock:campaign', 'Ostmark=Ost-mark:world'])
  })

  it('the narrator speaks the respelling; the text on screen keeps the name', async () => {
    await setNarratorOn(table, true)
    await setPronunciation(table, { word: 'Frieda', say: 'Freeda' })
    expect(spokenFor(table, '*Frieda* smiles. "Hello," says Frieda\'s brother.')).toBe("Freeda smiles. Hello, says Freeda's brother.")
  })
})

describe('fixing a word clicked in the narration', () => {
  it('cuts a line into clickable words, keeping everything between them (and 1 more)', () => {
    // cuts a line into clickable words, keeping everything between them
    {
      const line = 'Old Al-Zahir whispers, "D\'Arc\'s men—Hrok’s too—are here."'
      const toks = wordTokens(line)
      expect(toks.filter((t) => t.word).map((t) => t.s)).toEqual(['Old', 'Al-Zahir', 'whispers', "D'Arc's", 'men', 'Hrok’s', 'too', 'are', 'here'])
      expect(toks.map((t) => t.s).join('')).toBe(line)
    }

    // the word to fix: no punctuation, quotes or possessive; hyphens and inner apostrophes stay
    expect(wordToFix('"Frieda,')).toBe('Frieda')
    expect(wordToFix("Frieda's")).toBe('Frieda')
    expect(wordToFix('Hrok’s')).toBe('Hrok')
    expect(wordToFix('Al-Zahir!')).toBe('Al-Zahir')
    expect(wordToFix("D'Arc")).toBe("D'Arc")
    expect(wordToFix('“Ysolde”')).toBe('Ysolde')
    expect(wordToFix('...')).toBe('')
  })

  it('a saved fix counts at once (next lines and replays), and can be tried before saving', async () => {
    await setNarratorOn(table, true)
    const line = 'Ysolde nods. "Ysolde\'s blade is yours."'
    expect(spokenFor(table, line)).toBe("Ysolde nods. Ysolde's blade is yours.")
    // ▶ before saving: the entry being tried, over the saved list.
    expect(spokenFor(table, line, { word: 'Ysolde', say: 'Ee-zold-uh' })).toBe("Ee-zold-uh nods. Ee-zold-uh's blade is yours.")
    expect(lexicon(table)).toEqual([])
    await setPronunciation(table, { word: 'Ysolde', say: 'Ee-zold-uh' })
    expect(spokenFor(table, line)).toBe("Ee-zold-uh nods. Ee-zold-uh's blade is yours.")
    // A campaign fix over a world entry.
    await mkdir(path.join(worlds, 'Aldmoor'), { recursive: true })
    await writeFile(path.join(worlds, 'Aldmoor', 'pronunciations.json'), JSON.stringify([{ word: 'Hrok', say: 'Rock' }]))
    await table.campaign.update((c) => ({ next: { ...c, world: 'Aldmoor' }, result: null }))
    expect(spokenFor(table, 'Hrok waits.')).toBe('Rock waits.')
    await setPronunciation(table, { word: 'Hrok', say: 'Chrock' })
    expect(spokenFor(table, 'Hrok waits.')).toBe('Chrock waits.')
  })
})

describe('GM tools', () => {
  let mcp: RunningMcpServer
  let client: Client
  beforeEach(async () => {
    mcp = await startMcpServer({ table: () => table })
    client = new Client({ name: 'test', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url), { requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } } }))
  })
  afterEach(async () => {
    await client.close()
    await mcp.close()
  })
  const call = async (name: string, args: Record<string, unknown> = {}): Promise<string> => {
    const r = await client.callTool({ name, arguments: args })
    return (r.content as { text?: string }[]).map((c) => c.text ?? '').join('\n')
  }

  it('set_pronunciation and list_pronunciations', async () => {
    expect(await call('list_pronunciations')).toBe('No pronunciations yet.')
    expect(await call('set_pronunciation', { word: 'Aeloria', say: 'Ay-LOR-ee-uh' })).toContain('"Aeloria" as "Ay-LOR-ee-uh"')
    expect(await call('set_pronunciation', { word: 'Hrok', say: 'Chrock', ipa: 'xɹˈɒk' })).toContain('/xɹˈɒk/')
    expect(await call('list_pronunciations')).toBe('- Aeloria → "Ay-LOR-ee-uh"\n- Hrok → "Chrock" /xɹˈɒk/')
    expect(await call('set_pronunciation', { word: 'Aeloria' })).toContain('Give say')
    expect(await call('set_pronunciation', { word: 'Aeloria', remove: true })).toContain('Removed')
    expect(lexicon(table).map((e) => e.word)).toEqual(['Hrok'])
    expect(await call('set_pronunciation', { word: 'Hrok', say: 'X', world: true })).toMatch(/no linked world/)
  })
})
