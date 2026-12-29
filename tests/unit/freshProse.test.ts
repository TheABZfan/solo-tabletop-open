import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFile, utimes, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import {
  NUDGE_HEADER,
  ProseWatch,
  STARTER_ENTRIES,
  entryLabel,
  phraseFromSelection,
  scanRepeats,
  uses,
  type TiredEntry
} from '../../src/shared/freshProse'
import { PROSE_FILE, ProseService, readProse } from '../../src/main/freshProse'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { SYSTEMS, tempCampaign } from './helpers'

const NOUNS = ['ferry', 'lantern', 'mule', 'gate', 'bell', 'river', 'barrel', 'priest', 'rope', 'hearth', 'crow', 'ledger', 'boot', 'wagon', 'reed', 'oven', 'anvil']
const VERBS = ['bumps', 'creaks', 'drips', 'sways', 'rattles', 'smokes', 'tilts', 'hums', 'leans', 'shudders', 'clatters']
const ADJS = ['wet', 'cracked', 'new', 'tarred', 'mended', 'crooked', 'warm', 'muddy', 'bright', 'patched', 'loud', 'sour', 'heavy']
/** Narration that never repeats four words running. */
function varied(i: number): string {
  const n = (k: number): string => NOUNS[(i * 7 + k * 3) % NOUNS.length]
  return `${i}: ${ADJS[(i * 5) % ADJS.length]} ${n(1)} ${VERBS[(i * 3) % VERBS.length]} near ${ADJS[(i * 11 + 2) % ADJS.length]} ${n(2)} ${i * 13}.`
}

const starter = (label: string): TiredEntry => STARTER_ENTRIES.find((e) => entryLabel(e).startsWith(label))!

describe('matching tired phrases', () => {
  it('counts words with any ending, both spellings, and every use in a line (and 5 more)', () => {
    // counts words with any ending, both spellings, and every use in a line
    {
      const grey = starter('grey')
      expect(uses(grey, 'Grey cloaks, a greying beard and a gray sky.')).toBe(3)
      expect(uses(grey, 'Greyhound? No: a grey-green coat.')).toBe(2)
      expect(uses(grey, 'He pays the greengrocer.')).toBe(0)
    }

    // a lone * stands for a few words; (a|b) for one of them
    expect(uses(starter('lets out a'), 'She lets out a long, slow breath.')).toBe(1)
    expect(uses(starter('lets out a'), 'He lets out a breath.')).toBe(1)
    expect(uses(starter('the corner of'), 'The corner of her mouth twitches.')).toBe(1)
    expect(uses(starter('something in'), 'Something in his voice has changed.')).toBe(1)
    expect(uses(starter('something in'), 'Something in the cellar moves.')).toBe(0)

    // writers never get inky or ink-stained fingers (the player, every campaign)
    {
      const ink = starter('inky fingers')
      expect(ink.max).toBe(0)
      for (const l of [
        'She wipes her inky fingers on her apron.',
        'He flexes ink-stained fingers.',
        'Her ink-stained, calloused fingers tap the ledger.',
        'His fingers are ink-stained to the knuckle.',
        'The clerk, fingers stained with ink, looks up.',
        'There is ink on his fingers again.',
        'an ink-stained cuff',
        'his ink-black fingertips'
      ])
        expect(uses(ink, l), l).toBe(1)
      for (const l of ['The ink is still wet.', 'He dips the quill in ink and writes.', 'An ink-black sky.', 'Inky water laps at the hull.', 'She inks the map.'])
        expect(uses(ink, l), l).toBe(0)
    }

    // curly apostrophes, quotes and capitals don't matter
    {
      const rarer = starter('rarer than')
      expect(uses(rarer, 'Master Welfen: "That’s rarer than you’d think, Captain."')).toBe(1)
      expect(uses(rarer, 'It is rarer than most people think.')).toBe(1)
      expect(uses(starter('for free'), "Henning: “I'll tell you this much for free.”")).toBe(1)
    }

    // sentence shapes: the veteran's compliment and "Not X. Y."
    {
      const vet = STARTER_ENTRIES.find((e) => e.shape === 'veteran-compliment')!
      expect(uses(vet, "Twenty years I've sailed this river, and I've never seen a man do that.")).toBe(1)
      expect(uses(vet, "I've never heard the like in all my years.")).toBe(1)
      expect(uses(vet, 'Three years later the bridge fell.')).toBe(0)
      const pair = STARTER_ENTRIES.find((e) => e.shape === 'not-x-y')!
      expect(uses(pair, 'He takes your sleeve in his teeth. Not a bite. A remark.')).toBe(1)
      expect(uses(pair, 'She is not a fool, and she knows it.')).toBe(0)
    }

    // a phrase picked in the narration is trimmed of quotes and punctuation
    expect(phraseFromSelection(' “for a long moment,” ')).toBe('for a long moment')
    expect(phraseFromSelection('x')).toBeNull()
    expect(phraseFromSelection('one two three four five six seven eight nine ten eleven')).toBeNull()
  })
})

describe('the nudge after lines are shown', () => {
  it('a word with a limit is fine until it goes over, then nudged once until the cool-down passes (and 3 more)', () => {
    // a word with a limit is fine until it goes over, then nudged once until the cool-down passes
    {
      const w = new ProseWatch()
      const entries = [starter('grey')]
      expect(w.after(['A grey sky.'], entries)).toBeNull()
      expect(w.after(['Grey cloaks.'], entries)).toBeNull()
      const note = w.after(['A grey shield.'], entries)
      expect(note).toContain(NUDGE_HEADER)
      expect(note).toContain('"grey": 3 times in your last 3 lines (keep it to 2).')
      expect(note).toContain('Name the material')
      // Straight after, no second nudge for the same word.
      expect(w.after(['More grey.'], entries)).toBeNull()
    }

    // a stock line is nudged on its first use
    {
      const w = new ProseWatch()
      expect(w.after(['"Here\'s one for free," she says.'], STARTER_ENTRIES)).toContain(`"for free": on the player's tired list. Don't use it again.`)
    }

    // old uses fall out of the window
    {
      const w = new ProseWatch()
      w.seed(['grey', 'grey', ...Array.from({ length: 60 }, () => 'Rain.')])
      expect(w.after(['A grey dawn.'], [starter('grey')])).toBeNull()
    }

    // ordinary narration is left alone
    {
      const w = new ProseWatch()
      for (const l of ['The ferry bumps the jetty.', 'Kettle swears at the rope.', 'Lamplight spills over wet cobbles.']) expect(w.after([l], STARTER_ENTRIES)).toBeNull()
    }
  })
})

describe('scanning the log for repeats', () => {
  const filler = (i: number): string => varied(i)
  it('finds a phrase that keeps coming back, longest form, with an example (and 3 more)', () => {
    // finds a phrase that keeps coming back, longest form, with an example
    {
      const lines = Array.from({ length: 300 }, (_, i) => (i % 25 === 0 ? `She folds her hands in her lap and waits, ${i}.` : filler(i)))
      const found = scanRepeats({ lines, known: [], names: [] })
      expect(found[0].phrase).toBe('folds her hands in her lap')
      expect(found[0].count).toBe(12)
      expect(found[0].example).toContain('folds her hands')
    }

    // leaves out names, places, and what is already on the list or dismissed
    {
      const lines = Array.from({ length: 300 }, (_, i) =>
        i % 20 === 0
          ? `${NOUNS[i % NOUNS.length]} ${VERBS[i % VERBS.length]} up the fort road ${ADJS[i % ADJS.length]}. Dame Hildegund von Harrow smiles. He says nothing at all, ${i}.`
          : filler(i)
      )
      const found = scanRepeats({ lines, known: ['says nothing'], names: ['Dame Hildegund'] }).map((s) => s.phrase)
      expect(found.join('|')).not.toMatch(/fort road|hildegund|harrow|says nothing/)
    }

    // suggests a limit for a colour used far too often
    {
      const lines = Array.from({ length: 200 }, (_, i) => (i % 2 ? `A grey cloak on the ${i}th man.` : filler(i)))
      const grey = scanRepeats({ lines, known: [], names: [] }).find((s) => s.phrase === 'grey')
      expect(grey?.max).toBe(2)
      expect(grey?.count).toBe(100)
    }

    // needs a hundred lines before it says anything
    expect(scanRepeats({ lines: ['grey grey grey'], known: [], names: [] })).toEqual([])
  })
})

describe('the campaign list and the GM tools', () => {
  let dir: string
  let cleanup: () => Promise<void>
  let table: Table
  let mcp: RunningMcpServer
  let client: Client | null = null
  const service = new ProseService()

  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    table = await Table.open(dir, { rng: seededRng(7), systemsDir: SYSTEMS })
    mcp = await startMcpServer({ table: () => table, proseNudge: (t, lines) => service.nudge(t, lines) })
  })
  afterEach(async () => {
    await client?.close()
    client = null
    await mcp.close()
    await table.close()
    await cleanup()
  })

  async function call(name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean }> {
    if (!client) {
      client = new Client({ name: 'test', version: '0' })
      await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url), { requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } } }))
    }
    const r = await client.callTool({ name, arguments: args })
    const content = r.content as { type: string; text?: string }[]
    return { text: content.map((c) => c.text ?? '').join('\n'), isError: !!r.isError }
  }

  it("an older list gets the player's every-campaign rules, unless he removed them", async () => {
    const ink = starter('inky fingers').phrase
    await writeFile(path.join(dir, 'tired-phrases.json'), JSON.stringify({ entries: [{ phrase: 'grey*', max: 2 }] }))
    expect(readProse(dir).entries.map((e) => e.phrase)).toEqual(['grey*', ink])
    await writeFile(path.join(dir, 'tired-phrases.json'), JSON.stringify({ entries: [{ phrase: 'grey*', max: 2 }], dismissed: [ink] }))
    await utimes(path.join(dir, 'tired-phrases.json'), new Date(), new Date(Date.now() + 5000))
    expect(readProse(dir).entries.map((e) => e.phrase)).toEqual(['grey*'])
  })

  it('starts from the starter list without writing a file', async () => {
    expect(readProse(dir).entries.length).toBe(STARTER_ENTRIES.length)
    await expect(readFile(path.join(dir, PROSE_FILE), 'utf8')).rejects.toThrow()
  })

  it('a say that overuses something is shown as written, and the GM gets the nudge', async () => {
    const r = await call('say', { text: 'Grey cloaks, grey hoods, grey sky.' })
    expect(r.isError).toBe(false)
    expect(r.text).toContain('Fresh prose')
    expect(r.text).toContain('"grey": 3 times')
    expect(table.log.recent().map((l) => l.text)).toEqual(['Grey cloaks, grey hoods, grey sky.'])
    const plain = await call('say', { text: 'The ferry bumps the jetty.' })
    expect(plain.text).not.toContain('Fresh prose')
  })

  it('a sequence is nudged once, after it has played', async () => {
    const r = await call('play_sequence', {
      steps: [
        { type: 'say', text: 'Henning leans in.' },
        { type: 'say', text: "I'll tell you this for free, it's rarer than you'd think.", speaker: 'Henning' }
      ]
    })
    expect(r.isError).toBe(false)
    expect(r.text.match(/Fresh prose/g)?.length).toBe(1)
    expect(r.text).toContain('"for free"')
    expect(r.text).toContain("\"rarer than you'd think\"")
    expect(table.log.recent().length).toBe(2)
  })

  it('switched off per campaign: no nudges', async () => {
    const c = JSON.parse(await readFile(path.join(dir, 'campaign.json'), 'utf8')) as Record<string, unknown>
    await writeFile(path.join(dir, 'campaign.json'), JSON.stringify({ ...c, options: { proseNudge: false } }))
    expect((await call('say', { text: 'It is rarer than you think.' })).text).not.toContain('Fresh prose')
  })

  it("The player adds, limits, removes; suggestions are added or dismissed for good", async () => {
    await service.add(table, '“folds her hands in her lap,”')
    expect(readProse(dir).entries.at(-1)).toMatchObject({ phrase: 'folds her hands in her lap', max: 0, from: 'player' })
    await expect(service.add(table, 'Folds her hands in her lap')).rejects.toThrow('already on the list')
    await service.setMax(table, 'folds her hands in her lap', 2)
    expect(readProse(dir).entries.at(-1)?.max).toBe(2)
    await service.remove(table, 'for free')
    expect(readProse(dir).entries.some((e) => e.phrase === 'for free')).toBe(false)
    expect(readProse(dir).dismissed).toContain('for free')

    // A scan over a log full of one phrase suggests it; the player adds one and dismisses another.
    for (let i = 0; i < 150; i++) await table.log.append('gm', 'say', i % 10 === 0 ? `He scratches the back of his neck, ${i}.` : varied(i))
    for (let i = 0; i < 20; i++) await table.log.append('gm', 'say', `She drums her fingers on the table, ${i}.`)
    expect(await service.scan(table)).toBeGreaterThan(0)
    const found = readProse(dir).suggestions.map((s) => s.phrase)
    expect(found).toContain('scratches the back of his neck')
    expect(found).toContain('drums her fingers on the table')
    await service.accept(table, 'scratches the back of his neck')
    await service.dismiss(table, 'drums her fingers on the table')
    const after = readProse(dir)
    expect(after.entries.at(-1)).toMatchObject({ phrase: 'scratches the back of his neck', from: 'scan' })
    expect(after.suggestions).toEqual([])
    await service.scan(table)
    expect(readProse(dir).suggestions.map((s) => s.phrase)).not.toContain('drums her fingers on the table')
  })
})
