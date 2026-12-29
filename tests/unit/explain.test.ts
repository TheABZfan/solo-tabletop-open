import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { WorldLibrary } from '../../src/main/world'
import { RulesLibrary } from '../../src/main/rules'
import { explainWord, tableSources, type ExplainSources } from '../../src/main/explain'
import { mentionLine, namePhrases, nameScore, plain, summaryLines } from '../../src/shared/explain'
import type { NpcCard } from '../../src/shared/notes'
import { makeLibrary, tempCampaign } from './helpers'

describe('the name around a double-clicked word', () => {
  it('grows a run of capitalised words around the click, longest first, ending with the word (and 3 more)', () => {
    // grows a run of capitalised words around the click, longest first, ending with the word
    {
      const line = 'Behind him, the Thornwick Blacks close ranks.'
      expect(namePhrases({ word: 'Blacks', line, at: line.indexOf('Blacks') })).toEqual(['Thornwick Blacks', 'Blacks'])
      expect(namePhrases({ word: 'Thornwick', line, at: line.indexOf('Thornwick') })).toEqual(['Thornwick Blacks', 'Thornwick'])
    }

    // lets small joiners sit inside a name, and drops a possessive
    {
      const line = "The Order of the Ash keeps Basia Wrena's barge."
      const p = namePhrases({ word: 'Ash', line, at: line.indexOf('Ash') })
      expect(p[0]).toBe('The Order of the Ash')
      expect(p).toContain('Order of the Ash')
      expect(p[p.length - 1]).toBe('Ash')
      const k = namePhrases({ word: "Wrena's", line, at: line.indexOf('Wrena') })
      expect(k).toEqual(['Basia Wrena', 'Wrena'])
    }

    // stops at punctuation between words and treats lower-case words alone
    {
      const line = 'Mira, Tobin and the river.'
      expect(namePhrases({ word: 'Tobin', line, at: line.indexOf('Tobin') })).toEqual(['Tobin'])
      expect(namePhrases({ word: 'river', line, at: line.indexOf('river') })).toEqual(['river'])
    }

    // finds the word by text when no position is given
    expect(namePhrases({ word: 'Carus', line: 'They sail for Fort Carus at dawn.' })).toEqual(['Fort Carus', 'Carus'])
  })
})

describe('name matching', () => {
  it('scores whole names above parts, and parts above nothing; with exact, only the whole name counts', () => {
    // scores whole names above parts, and parts above nothing
    expect(nameScore(['Basia Wrena', 'Basia'], ['Basia Wrena'])).toBeGreaterThan(100)
    expect(nameScore(['Basia'], ['Basia Wrena'])).toBeGreaterThanOrEqual(50)
    expect(nameScore(['Father Nies', 'Nies'], ['Father Xaver Nies'])).toBeGreaterThanOrEqual(50)
    expect(nameScore(['Hollin'], ['Mira'])).toBe(0)
    // A title alone is not a name.
    expect(nameScore(['Father'], ['Father Xaver Nies'])).toBe(0)

    // with exact, only the whole name counts
    expect(nameScore(['river'], ['River Wren'], true)).toBe(0)
    expect(nameScore(['wren'], ['Wren'], true)).toBeGreaterThan(100)
  })
})

describe('tidying text', () => {
  it('drops Markdown marks and keeps bullets as lines; finds the line that introduces a name', () => {
    // drops Markdown marks and keeps bullets as lines
    {
      expect(plain('**Ambros Hiller** — old *master* of the [[guild]]')).toBe('Ambros Hiller — old master of the guild')
      const lines = summaryLines('# Mira\n\nA half-elf scout.\nShe knows the coast.\n\n- Fights with a **longbow**.\n- Owes Dellan.\n')
      expect(lines).toEqual(['A half-elf scout. She knows the coast.', '• Fights with a longbow.', '• Owes Dellan.'])
    }

    // finds the line that introduces a name
    {
      const md = '## K\n\nThe barge went down in the ice.\n- **Basia Wrena** — barge-man’s daughter, quick with a hook.\n- Berno knows Basia well.'
      expect(mentionLine(md, 'Basia Wrena')).toBe('Basia Wrena — barge-man’s daughter, quick with a hook.')
      expect(mentionLine(md, 'Nobody')).toBeNull()
    }
  })
})

// ---------------------------------------------------------------- with real files

let dir: string
let cleanup: () => Promise<void>
let table: Table
let root: string
let world: WorldLibrary | null

beforeEach(async () => {
  ;({ dir, cleanup } = await tempCampaign())
  table = await Table.open(dir)
  root = await mkdtemp(path.join(os.tmpdir(), 'tabletop-explain-'))
  const w = path.join(root, 'Worlds', 'Testland')
  await mkdir(path.join(w, 'GM only'), { recursive: true })
  await writeFile(
    path.join(w, 'Testland - People.md'),
    '# Testland - People\n\n## Tobin\n\nTobin came from Greyhaven with nothing but a cudgel and a grudge.\n\n## Dellan the Caravan Master\n\nRuns the spice caravans out of Harrowgate.\n\n## Hangers-on\n\n- **Pell Ostry** — a fence who drinks at the Drowned Lantern.\n'
  )
  await writeFile(path.join(w, 'GM only', 'Secrets.md'), '# Secrets\n\n## Pell Ostry\n\nPell Ostry is secretly paying the Gull Knives.\n\n## Tobin\n\nTobin waters the ale for the Gull Knives.\n')
  world = await WorldLibrary.open(path.join(root, 'Worlds'), 'Testland')
})
afterEach(async () => {
  await table.close()
  await cleanup()
  await rm(root, { recursive: true, force: true })
})

const ask = (src: ExplainSources, word: string, line: string) => explainWord(src, { word, line, at: line.indexOf(word) })
const allText = (r: Awaited<ReturnType<typeof explainWord>>): string => JSON.stringify(r)

describe('explaining a word from the campaign', () => {
  it('a person the player has met: the revealed card first, then lore about them', async () => {
    const r = await ask(tableSources(table, world, null), 'Tobin', 'Tobin wipes the bar and says nothing.')
    expect(r.phrase).toBe('Tobin')
    expect(r.entries[0]).toMatchObject({ kind: 'person', title: 'Tobin', source: 'NPC card', open: { to: 'npc', ref: 'tobin' } })
    expect(r.entries[0].lines.join(' ')).toContain('barkeep of the Drowned Lantern')
    expect(r.entries[0].meta).toContain('innkeeper')
    const lore = r.entries.find((e) => e.kind === 'lore')
    expect(lore?.lines.join(' ')).toContain('cudgel and a grudge')
    // Never the GM-only file.
    expect(allText(r)).not.toContain('waters the ale for the Gull Knives')
  })

  it('never shows a hidden card, a hidden place or a GM-only lore file', async () => {
    const r = await ask(tableSources(table, world, null), 'Vessa', 'Captain Vessa Rook steps out of the kitchen.')
    expect(r.entries.filter((e) => e.kind === 'person')).toEqual([])
    expect(allText(r)).not.toContain('Gull Knives')
    const w = await ask(tableSources(table, world, null), 'Watchtower', 'Smoke rises over the Broken Watchtower.')
    expect(w.entries.filter((e) => e.kind === 'place')).toEqual([])
    const p = await ask(tableSources(table, world, null), 'Pell', 'Pell Ostry tips his hat.')
    expect(allText(p)).toContain('a fence who drinks at the Drowned Lantern')
    expect(allText(p)).not.toContain('secretly paying')
  })

  it('a companion with a card and a sheet shows once, as the card', async () => {
    const r = await ask(tableSources(table, world, null), 'Mira', 'Mira nocks an arrow.')
    expect(r.entries.filter((e) => e.title === 'Mira')).toHaveLength(1)
    expect(r.entries[0]).toMatchObject({ kind: 'person', title: 'Mira' })
    expect(r.entries[0].lines).toContain('• Fights with a longbow and a shortsword.')
    // The card's Notes tab is not part of the explanation.
    expect(allText(r)).not.toContain('Travelling with you since')
  })

  it('finds the word on his sheet, his maps, in the lore, the journal and the rules', async () => {
    // The player's own character comes from his sheet
    {
      const r = await ask(tableSources(table, world, null), 'Hero', 'Hero looks up.')
      expect(r.entries[0]).toMatchObject({ kind: 'character', title: 'Hero', meta: 'Your character', open: { to: 'sheet' } })
      expect(r.entries[0].lines[0]).toContain('Ranger')
    }

    // a place on an unlocked map, by its full name
    {
      const line = 'You reach the Old Ford by noon.'
      const r = await explainWord(tableSources(table, world, null), { word: 'Ford', line, at: line.indexOf('Ford') })
      expect(r.phrase).toBe('Old Ford')
      expect(r.entries[0]).toMatchObject({ kind: 'place', title: 'Old Ford', source: 'Map' })
      expect(r.entries[0].lines[0]).toContain('toll post')
      expect(r.entries[0].meta).toContain('Millbrook')
    }

    // a lore heading that names it, even when part of a longer heading
    {
      const r = await ask(tableSources(table, world, null), 'Dellan', 'Dellan counts the crates twice.')
      const lore = r.entries.find((e) => e.kind === 'lore')
      expect(lore).toMatchObject({ title: 'Dellan the Caravan Master', open: { to: 'lore' } })
      expect(lore!.lines[0]).toContain('spice caravans')
    }

    // the journal when nothing else knows it
    {
      const r = await ask(tableSources(table, null, null), 'Harrowgate', 'The road to Harrowgate is quiet.')
      expect(r.entries.some((e) => e.kind === 'journal' && e.title === 'Quests')).toBe(true)
    }

    // rules terms by exact name, and nothing for a word nobody knows
    {
      const lib = await RulesLibrary.open(await makeLibrary(root))
      const r = await ask(tableSources(table, null, lib), 'Ghoul', 'A Ghoul claws at the door.')
      expect(r.entries.at(-1)).toMatchObject({ kind: 'rules', title: 'Ghoul', open: { to: 'rules', ref: 'Ghoul', kind: 'monster' } })
      expect(r.entries.at(-1)!.lines.join(' ')).toContain('Ghoul text')
      const none = await ask(tableSources(table, world, lib), 'Zzyzx', 'Zzyzx is a long way off.')
      expect(none.entries).toEqual([])
      expect(none.phrase).toBe('Zzyzx')
    }
  })

  it('a plain lower-case word matches only an exact name', async () => {
    const card: NpcCard = { id: 'river-wren', name: 'River Wren', tags: [], revealed: true, body: 'A ferrywoman.', notes: [], version: '1' }
    const src: ExplainSources = { cards: () => [card], sheets: () => [], places: () => [], journal: () => [], world: null, rules: null }
    expect((await ask(src, 'river', 'They cross the river.')).entries).toEqual([])
    expect((await ask(src, 'River', 'River Wren poles the ferry.')).entries[0]).toMatchObject({ title: 'River Wren' })
  })
})

describe('the journal never just repeats the line the player clicked in', () => {
  it('skips the session log copy of the same narration line', async () => {
    const tab = { id: '2026-12-14', title: 'Session log', group: 'Sessions', order: 900, pinned: false, version: '1', sessionLog: true, body: '- 23:42 Tobin slides a mug across to Captain Vessa Rook.\n' }
    const src: ExplainSources = { cards: () => [], sheets: () => [], places: () => [], journal: () => [tab], world: null, rules: null }
    const line = 'Tobin slides a mug across to Captain Vessa Rook.'
    expect((await explainWord(src, { word: 'Vessa', line, at: line.indexOf('Vessa') })).entries).toEqual([])
    const other = 'Captain Vessa Rook is waiting outside.'
    const r = await explainWord(src, { word: 'Vessa', line: other, at: other.indexOf('Vessa') })
    expect(r.entries[0]).toMatchObject({ kind: 'journal', source: 'Session log' })
  })
})
