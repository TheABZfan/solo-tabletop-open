import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, mkdir, writeFile, rm, utimes } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  FactHints,
  SpeechCheck,
  avoidWords,
  hasPastCue,
  pastQuery,
  cardAliases,
  cardsNamedIn,
  digestWrittenSince,
  fixedFacts,
  needsDigest,
  queryTerms,
  recallSearch,
  recentLogLines,
  sessionOf
} from '../../src/main/continuity'
import type { JournalTab } from '../../src/shared/notes'

let dir: string

async function put(rel: string, text: string): Promise<void> {
  await mkdir(path.dirname(path.join(dir, rel)), { recursive: true })
  await writeFile(path.join(dir, rel), text)
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'continuity-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('recall', () => {
  beforeEach(async () => {
    await put('journal/digest-s92.md', '---\ntitle: "Session 92 digest"\ngroup: Session digests\n---\n\n- Day 1632: the parley at the Glimmertarn.\n- **Basia** says her mam is gone since she was a girl on the Crow; she keeps the ring and the lullaby.\n')
    await put('journal/journal-s40.md', '---\ntitle: "Session 40"\n---\n\nOn day 612 Novak said: you stood in that College ring for Marosz\'s name.\n')
    await put('journal/session-log-2026-12-04.md', '---\ntitle: Session log 2026-12-04\nsessionLog: true\n---\n\n- **16:56** *The soup is the colour of a garnet.*\n')
    await put('npcs/basia-wrena.md', '---\nname: "Basia Wrena and her father"\n---\n\n## Fixed facts\n- Mother: gone since Basia was a girl on the Crow (her ring, her lullaby).\n')
    await put('gm-secrets/93-giants.md', '# Giants\nHroldvar keeps her oath on her father\'s fire.\n')
    await put('gm-secrets/old-instructions/CLAUDE-old.md', 'Basia mother lullaby in an old copy of the instructions.\n')
    await put('old-campaign/journal/s12.md', '# Session 12\nDay 190. Basia sings her mother\'s lullaby on the barge.\n')
  })

  it('finds a fact across journal, cards, old files and secrets, labelled with session and day', async () => {
    const hits = await recallSearch(dir, 'Basia mother lullaby')
    const files = hits.map((h) => h.file)
    expect(files).toContain('npcs/basia-wrena.md')
    expect(files).toContain('old-campaign/journal/s12.md')
    expect(files).not.toContain('gm-secrets/old-instructions/CLAUDE-old.md')
    const old = hits.find((h) => h.file === 'old-campaign/journal/s12.md')!
    expect(old.session).toBe('Session 12')
    expect(old.day).toBe(190)
    expect(old.kind).toBe('old')
  })

  it('ranks a phrase match first and labels the digest with its session', async () => {
    const hits = await recallSearch(dir, 'College ring')
    expect(hits[0].file).toBe('journal/journal-s40.md')
    expect(hits[0].day).toBe(612)
    const d = (await recallSearch(dir, 'Glimmertarn'))[0]
    expect(d.session).toBe('Session 92')
    expect(d.day).toBe(1632)
  })

  it('narrows by where, and can leave secrets out', async () => {
    expect((await recallSearch(dir, 'Ysgrim oath', { where: 'secrets' }))[0].kind).toBe('secret')
    expect(await recallSearch(dir, 'Ysgrim oath', { secrets: false })).toEqual([])
    expect((await recallSearch(dir, 'garnet', { where: 'journal' }))[0].session).toBe('Session log 2026-12-04')
    expect(await recallSearch(dir, 'garnet', { where: 'cards' })).toEqual([])
  })

  it('ignores case, accents and stop words, and finds nothing for nothing', async () => {
    expect(queryTerms("What did BASIA's mother do?")).toEqual(['basia', 'mother'])
    await put('npcs/thaler.md', '---\nname: Justice Thäler\n---\nExact and dry.\n')
    expect((await recallSearch(dir, 'thaler'))[0].file).toBe('npcs/thaler.md')
    expect(await recallSearch(dir, 'the of and')).toEqual([])
    expect(await recallSearch(dir, 'zeppelin')).toEqual([])
  })

  it('reads session numbers from file names', () => {
    expect(sessionOf('journal/journal-s81-2.md')).toMatchObject({ label: 'Session 81' })
    expect(sessionOf('gm-secrets/session93-notes.md')).toMatchObject({ label: 'Session 93' })
    expect(sessionOf('journal/digest-s7.md').label).toBe('Session 7')
    expect(sessionOf('gm-secrets/95-the-bench.md').label).toBeNull()
    expect(sessionOf('journal/quests.md')).toEqual({ label: null, rank: 0 })
    expect(sessionOf('journal/journal-s81-2.md').rank).toBeGreaterThan(sessionOf('journal/journal-s81.md').rank)
  })
})

describe('recent_log lines', () => {
  const tab = (id: string, lines: string[], sessionLog = true): JournalTab => ({
    id,
    title: id,
    group: 'Session logs',
    order: 900,
    pinned: false,
    version: '1',
    sessionLog,
    body: 'Written by the app.\n\n' + lines.map((l) => `- ${l}`).join('\n')
  })
  it('takes the newest lines, reaching back to the day before when needed', () => {
    const tabs = [tab('session-log-2026-12-03', ['a', 'b', 'c']), tab('session-log-2026-12-04', ['d', 'e']), tab('quests', ['x'], false)]
    expect(recentLogLines(tabs, 2)).toBe('## session-log-2026-12-04\n- d\n- e')
    expect(recentLogLines(tabs, 3)).toBe('## session-log-2026-12-03\n- c\n\n## session-log-2026-12-04\n- d\n- e')
    expect(recentLogLines([], 5)).toBe('')
  })
})

describe('Fixed facts', () => {
  const basia = {
    id: 'basia-wrena',
    name: 'Basia Wrena and her father',
    body: '## Fixed facts\n- Mother gone since girlhood on the Crow.\n- First Sergeant.\n\n## Story\nLong text...'
  }
  const kettle = { id: 'kettle', name: 'Kettle', body: 'No facts section yet.' }
  const novak = { id: 'novak', name: 'Sergeant Novak and his men (Halden foot)', body: '## Fixed facts\n- Left arm in a sling.' }
  const odette = { id: 'odette', name: 'Odette', aliases: ['Odette Fenwick', 'the Adept'], body: '## Fixed facts\n- Licensed day 1658.' }

  it('reads the section and stops at the next heading (and 4 more)', () => {
    // reads the section and stops at the next heading
    expect(fixedFacts(basia.body)).toBe('- Mother gone since girlhood on the Crow.\n- First Sergeant.')
    expect(fixedFacts('nothing')).toBeNull()
    expect(fixedFacts('## Fixed facts\n\n## Next')).toBeNull()
    expect(fixedFacts('## Fixed facts\n' + 'x '.repeat(1000))!.length).toBeLessThan(950)

    // knows the names a card answers to
    expect(cardAliases(basia)).toEqual(['Basia Wrena', 'Basia', 'Wrena'])
    expect(cardAliases(novak)).toEqual(['Sergeant Novak', 'Novak'])
    expect(cardAliases(odette)).toEqual(['Odette Fenwick', 'the Adept', 'Odette'])

    // finds named people by whole, capitalised words, in the order they appear
    {
      const cards = [basia, kettle, novak, odette]
      expect(cardsNamedIn(cards, 'Novak nods at Basia.').map((c) => c.id)).toEqual(['novak', 'basia-wrena'])
      expect(cardsNamedIn(cards, 'She puts the kettle on.')).toEqual([])
      expect(cardsNamedIn(cards, "Kettle's gate").map((c) => c.id)).toEqual(['kettle'])
      expect(cardsNamedIn(cards, 'Kasiana is someone else')).toEqual([])
    }

    // hands over facts once per stretch of a conversation, points at cards without facts, and repeats after a compaction
    {
      const h = new FactHints(3, 2600)
      const cards = [basia, kettle, novak]
      const first = h.forPrompt(cards, 'Ask Basia and Kettle', 's1')!
      expect(first).toContain('Basia Wrena and her father (card basia-wrena):\n- Mother gone')
      expect(first).toContain('Cards for people just named (read before saying anything about their past): kettle.')
      expect(h.forPrompt(cards, 'Basia again', 's1')).toBeNull()
      expect(h.forPrompt(cards, 'and again Basia', 's1')).toBeNull()
      expect(h.forPrompt(cards, 'Basia once more', 's1')).toContain('Mother gone')
      expect(h.forPrompt(cards, 'Basia', 's2')).toContain('Mother gone')
      expect(h.forPrompt(cards, 'Basia', 's2')).toBeNull()
      h.forget('s2')
      expect(h.forPrompt(cards, 'Basia', 's2')).toContain('Mother gone')
      expect(h.forPrompt(cards, 'nobody here', 's3')).toBeNull()
      expect(h.forPrompt(cards, 'Basia', '')).toBeNull()
    }

    // keeps within its budget and lists the rest as cards to read
    {
      const h = new FactHints(10, 120)
      const out = h.forPrompt([basia, novak], 'Basia and Novak', 's')!
      expect(out).toContain('Mother gone')
      expect(out).toContain('read before saying anything about their past): novak.')
    }
  })
})

describe('the line check before narration is shown', () => {
  const berno = { id: 'berno', name: 'Berno Kleinberg', body: '## Fixed facts\n- Calls his mother "Mam", never "Odie".' }
  const odilie = { id: 'odilie', name: 'Odilie Kleinberg', aliases: ['Odilie', 'Odie'], body: '## Fixed facts\n- Widow of Harald.' }
  const sander = { id: 'third-squad', name: 'Sander', body: 'Leads the third squad.' }
  const cards = [berno, odilie, sander]
  const WORLD = [
    '# Eastmere - Calendar, Coin and Speech',
    '## Words to avoid',
    '| Don\'t say | Say instead | Why |',
    '|---|---|---|',
    '| Martinmas | **the autumn fair** | the player\'s ruling |',
    '| the butts (archery) | **the range** | |',
    '| real-world peoples (Gauls, Vikings...) | Dorvans | |',
    '## Money',
    '| Coin | Worth |',
    '| crown | 10 marks |'
  ].join('\n')

  it('reads Words to avoid tables, and only those; knows a line about the past', () => {
    // reads Words to avoid tables, and only those
    expect(avoidWords(WORLD)).toEqual([
      { word: 'Martinmas', instead: 'the autumn fair' },
      { word: 'the butts', instead: 'the range' },
      { word: 'real-world peoples', instead: 'Dorvans' }
    ])

    // knows a line about the past
    {
      expect(hasPastCue('Last time I said bring him home.')).toBe(true)
      expect(hasPastCue('I waited by the watch-house door all winter.')).toBe(true)
      expect(hasPastCue('It didn\'t at the tower, and it won\'t up there.')).toBe(true)
      expect(hasPastCue('Get the shields up at once.')).toBe(false)
      expect(hasPastCue('Pass the bread.')).toBe(false)
      expect(hasPastCue('A dragon, Professor. Again.')).toBe(false)
      expect(pastQuery(odilie, 'A dragon, Professor. Again. Last time I said bring him home.')).toBe('Odilie bring home')
      const groth = { name: 'Groth', aliases: ['Lieutenant Groth'] }
      const line = "Seven. That one was Talira's. I wanted that one. I waited by the watch-house door all winter for Corin to say we go."
      expect(pastQuery(groth, line, ['Corin Hartwell'])).toBe('Groth talira waited')
    }
  })

  function setup(): { h: FactHints; c: SpeechCheck; asked: string[]; src: Parameters<SpeechCheck['check']>[1] } {
    const h = new FactHints(10, 2600)
    const c = new SpeechCheck(h)
    const asked: string[] = []
    const src = {
      cards,
      avoid: avoidWords(WORLD),
      recall: async (q: string) => {
        asked.push(q)
        return q.startsWith('Odilie') ? '- journal/journal-s70.md · "Session 70" · day 1243\n  Both his feet, both his hands and his eyebrows.' : ''
      }
    }
    h.forPrompt(cards, 'The player: we head out.', 's1')
    c.newPrompt()
    return { h, c, asked, src }
  }

  it('holds a line once for someone whose facts the GM has not seen, then lets it through', async () => {
    const { c, src } = setup()
    const held = (await c.check([{ text: 'Seven. Odie\'ll never believe it.', speaker: 'Berno' }], src))!
    expect(held).toContain('NOT SHOWN YET')
    expect(held).toContain('Calls his mother "Mam"')
    expect(held).toContain('Widow of Harald')
    expect(await c.check([{ text: 'Seven. Mam\'ll never believe it.', speaker: 'Berno' }], src)).toBeNull()
  })

  it('holds once even before any message from the player has been seen', async () => {
    const c = new SpeechCheck(new FactHints(10, 2600))
    const src = { cards, avoid: [], recall: async () => '' }
    expect(await c.check([{ text: 'Aye.', speaker: 'Berno' }], src)).toContain('NOT SHOWN YET')
    expect(await c.check([{ text: 'Aye.', speaker: 'Berno' }], src)).toBeNull()
  })

  it('lets people through whose facts came with the player\'s message, and plain lines with nobody in them', async () => {
    const { h, c, src } = setup()
    h.forPrompt(cards, 'I ask Berno.', 's1')
    expect(await c.check([{ text: 'Aye, Professor.', speaker: 'Berno' }, { text: 'Rain on the shutters.' }], src)).toBeNull()
  })

  it('looks up the past once a turn per person, and again after the player\'s next message', async () => {
    const { h, c, asked, src } = setup()
    h.forPrompt(cards, 'Odilie is there', 's1')
    const line = { text: 'Last time I said bring him home. Now I say it for all of you.', speaker: 'Odilie' }
    const held = (await c.check([line], src))!
    expect(held).toContain('The record on "Odilie bring home"')
    expect(held).toContain('both his hands and his eyebrows')
    expect(await c.check([line], src)).toBeNull()
    expect(asked).toEqual(['Odilie bring home'])
    c.newPrompt()
    expect(await c.check([line], src)).not.toBeNull()
  })

  it('flags a word to avoid once, so a deliberate use can go through', async () => {
    const { c, src } = setup()
    const line = { text: 'Sweating like a pig at the Martinmas fair.' }
    expect(await c.check([line], src)).toContain('Words to avoid: "Martinmas". Instead: the autumn fair')
    expect(await c.check([line], src)).toBeNull()
    expect(await c.check([{ text: 'Off to the butts with you.' }], src)).toContain('"the butts"')
  })

  it('names each held line of a sequence by its place', async () => {
    const { c, src } = setup()
    const held = (await c.check([{ text: 'Wind.' }, { text: 'Captain.', speaker: 'Sander' }], src))!
    expect(held).toContain('Line 2: "Sander: Captain."')
    expect(held).toContain('Sander (card third-squad) has no Fixed facts yet. The card begins:\nLeads the third squad.')
    expect(held).not.toContain('Line 1')
  })
})

describe('session digests before a hand-over', () => {
  it('notices a digest written since the conversation started', async () => {
    expect(await digestWrittenSince(dir, 0)).toBe(false)
    await put('journal/quests.md', 'x')
    expect(await digestWrittenSince(dir, 0)).toBe(false)
    await put('journal/digest-s93.md', 'x')
    expect(await digestWrittenSince(dir, Date.now() - 60_000)).toBe(true)
    const old = new Date(Date.now() - 3_600_000)
    await utimes(path.join(dir, 'journal/digest-s93.md'), old, old)
    expect(await digestWrittenSince(dir, Date.now() - 60_000)).toBe(false)
  })

  it('asks for one only when the conversation played something', () => {
    const t = (s: number, who = 'gm') => ({ time: new Date(s).toISOString(), who })
    expect(needsDigest([t(10), t(20), t(30), t(40)], 0)).toBe(false)
    expect(needsDigest([t(10), t(20), t(30), t(40), t(50)], 0)).toBe(true)
    expect(needsDigest([t(10), t(20), t(30), t(40), t(50)], 25)).toBe(false)
    expect(needsDigest([t(10, 'player'), t(20, 'app'), t(30), t(40), t(50)], 0)).toBe(false)
  })
})
