import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { Stage, type Presenter } from '../../src/main/stage'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { runStep, type Step } from '../../src/main/steps'
import { Narrator, StubEngine, narrator, narratorOn, narratorThreads, prepareNarration, setNarratorOn } from '../../src/main/narrator'
import { calmCapitals, cleanPrefs, isSpoken, joinWithPause, lineDone, noiseBreaks, soundNoises, spokenText, splitSentences } from '../../src/shared/narrator'
import type { StageCue } from '../../src/shared/stage'
import { tempCampaign, waitFor } from './helpers'

describe('narrator engine threads', () => {
  it('uses about half the cores, at least one', () => {
    expect(narratorThreads(16)).toBe(8)
    expect(narratorThreads(6)).toBe(3)
    expect(narratorThreads(1)).toBe(1)
    expect(narratorThreads()).toBeGreaterThanOrEqual(1)
  })
})

describe('what the narrator reads', () => {
  it('says words in capitals as words, not letter by letter', async () => {
    expect(calmCapitals("It's for US! He's gone RED!")).toBe("It's for us! He's gone red!")
    expect(calmCapitals("I'M DONE. DON'T touch IT, Ünal. The RED-HOT axe is YOURS")).toBe("I'm done. don't touch it, Ünal. The red-hot axe is yours")
    // Single letters, mixed words, exact sounds and initials that would turn into a word are left alone.
    for (const s of ['I saw a D and D game', 'NPCs', 'B12', 'Ask OOC', '⟦xɹˈɒk⟧']) expect(calmCapitals(s), s).toBe(s)
    // What the engine's own phonemes make of it: a word, and real initials still as letters. (Only where the voice has been downloaded.)
    const { phonemize } = (await import('phonemizer')) as { phonemize: (s: string, lang: string) => Promise<string[]> }
    if (!(await phonemize('a', 'en').catch(() => null))) return
    const say = async (s: string): Promise<string> => (await phonemize(calmCapitals(s), 'en')).join(' ')
    expect(await say("He's gone RED!")).toBe(await say("He's gone red!"))
    for (const w of ['NPC', 'HP', 'DM', 'XIV']) expect(await say(`Ask the ${w} now.`), w).toBe((await phonemize(`Ask the ${w} now.`, 'en')).join(' '))
  })

  it('says noises as sounds and stretched words at their usual spelling, never letter by letter', async () => {
    const { phonemize } = (await import('phonemizer')) as { phonemize: (s: string, lang: string) => Promise<string[]> }
    const engine = !!(await phonemize('a', 'en').catch(() => null))
    for (const w of 'Shh Shhhh SHHH Hm Hmm Hmmmm Mmm Mhm Hmph Psst Pssst Pfft Tch Tss Ssss Hsss Grrr Brrr Rrrr Vrrrm Hrrgh Nngh Hnngh Zzz Bzzt Krrk Skrrt Snrk Fwoosh Mwahaha'.split(' ')) {
      expect(soundNoises(`${w}! Over here.`), w).toMatch(/^⟦[^⟧]+⟧! Over here\.$/)
    }
    const words = 'Noooo:No Sooo:So Booom:Boom Whooosh:Whoosh Heeelp:Help Crrrack:Crack Hisss:Hiss Ruuun:Run Whaaat:What Creeeak:Creak Grrraaah:Grah Pleeease:Please Roooar:Roar Greeeat:Great STOOOP:STOP'
    for (const [from, to] of words.split(' ').map((x) => x.split(':'))) {
      expect(soundNoises(from), from).toBe(to)
      // The engine itself reads the result as one word, not as letters.
      if (engine) expect((await phonemize(calmCapitals(to), 'en')).join(' '), to).not.toMatch(/ɛs[ˌˈ]|ɑːɹ[ˌˈ]|ˈeɪtʃ/)
    }
    // Ordinary words, initials, numerals, measures and exact sounds stay.
    for (const s of ['The boss will hiss, too, by the moor.', 'PS', 'NPC', 'Henry III and XXX', '5 mm', '⟦hmm⟧']) expect(soundNoises(s), s).toBe(s)
    expect(soundNoises('Shh, Grr!', new Set(['grr']))).toBe('⟦ʃː⟧, Grr!')
  })

  it('puts a real pause after a noise, but not after a name with exact sounds', () => {
    expect(noiseBreaks(soundNoises('Hmm, I wonder. He says, pssst, over here'))).toEqual(['⟦hmm⟧,', 'I wonder. He says, ⟦pst⟧,', 'over here'])
    expect(noiseBreaks('⟦xɹˈɒk⟧, come here. ⟦ʃː⟧!')).toEqual(['⟦xɹˈɒk⟧, come here. ⟦ʃː⟧!'])
    // 100 samples a second: the quiet at the join goes, 0.05 s (5 samples) of silence comes in.
    const joined = joinWithPause([Float32Array.of(0, 1, 0, 0), Float32Array.of(0, 0, 1, 0)], 100, 50)
    expect([...joined]).toEqual([0, 1, 0, 0, 0, 0, 0, 1, 0])
  })

  it('reads quoted speech as words, never the quote marks (straight, curly and single) (and 5 more)', () => {
    // reads quoted speech as words, never the quote marks (straight, curly and single)
    expect(spokenText('The door creaks open.')).toBe('The door creaks open.')
    expect(spokenText('The guard steps forward. "Halt! Who goes there?" His spear lowers.')).toBe(
      'The guard steps forward. Halt! Who goes there? His spear lowers.'
    )
    expect(spokenText('She smiles. “You came back,” she says, “at last.”')).toBe('She smiles. You came back, she says, at last.')
    expect(spokenText("The innkeeper shrugs, 'No rooms,' and turns away.")).toBe('The innkeeper shrugs, No rooms, and turns away.')
    expect(spokenText('‘Run!’ yells Frieda’s brother.')).toBe('Run! Yells Frieda’s brother.')
    expect(spokenText("Don't touch the boys' swords.")).toBe("Don't touch the boys' swords.")

    // a character line is spoken cleanly, without asterisks or other symbols
    expect(spokenText('*whispers* Get down!')).toBe('Whispers Get down!')
    expect(spokenText('**Run!**')).toBe('Run!')
    expect(spokenText('"Get down!"')).toBe('Get down!')
    expect(spokenText('*Halt!* Who goes there? ((He is bluffing.))')).toBe('Halt! Who goes there?')

    // never reads out-of-character notes
    expect(spokenText('The bridge sways. ((Roll a Dex save when you cross.))')).toBe('The bridge sways.')
    expect(spokenText('((Quick rules note: cover gives +2 AC.))')).toBe('')
    expect(spokenText('Rain falls. ((unfinished note')).toBe('Rain falls.')

    // a line with nothing but punctuation or OOC has nothing to read
    expect(spokenText(' , . ')).toBe('')
    expect(spokenText('"((aside))"')).toBe('')
    expect(spokenText('** __ ~~')).toBe('')

    // tidies the punctuation left behind
    expect(spokenText('He whispers: "Quiet."')).toBe('He whispers: Quiet.')
    expect(spokenText('"Now!" The ogre charges')).toBe('Now! The ogre charges.')
    expect(spokenText('A voice calls — "Over here!" — from the dark.')).toBe('A voice calls, Over here! From the dark.')

    // never reads formatting or symbols aloud (the panel still shows them)
    expect(spokenText('*The door creaks open.*')).toBe('The door creaks open.')
    expect(spokenText('**Roll initiative!**')).toBe('Roll initiative!')
    expect(spokenText('The _old_ bridge, __very__ old, ~~safe~~ sways.')).toBe('The old bridge, very old, safe sways.')
    expect(spokenText('You find the `Ember Key`.')).toBe('You find the Ember Key.')
    expect(spokenText('## The Sunken Vault\nWater drips.')).toBe('The Sunken Vault. Water drips.')
    expect(spokenText('> A note is pinned to the door.')).toBe('A note is pinned to the door.')
    expect(spokenText('- a rusty key\n* a candle stub\n+ some chalk\n1. a map')).toBe('A rusty key. A candle stub. Some chalk. A map.')
    expect(spokenText('You read [the old letter](journal/letter.md) twice.')).toBe('You read the old letter twice.')
    expect(spokenText('A sign reads https://example.com/shop and nothing more.')).toBe('A sign reads and nothing more.')
    expect(spokenText('The <b>gate</b> [opens] {slowly} | silently.')).toBe('The gate opens slowly silently.')
    expect(spokenText('North/south roads cross here.')).toBe('North south roads cross here.')
    expect(spokenText('Salt & iron keep it back. ^=@\\')).toBe('Salt and iron keep it back.')
    expect(spokenText('A 50% chance of rain.')).toBe('A 50 percent chance of rain.')
    expect(spokenText('Candles flicker -- and die.')).toBe('Candles flicker, and die.')
    expect(spokenText('Wait... something moves… there.')).toBe('Wait, something moves, there.')
    expect(spokenText('It trails off...')).toBe('It trails off.')
    expect(spokenText('🔥 The torch flares.')).toBe('The torch flares.')
  })

  it('keeps sentence punctuation, apostrophes, numbers and dice (and 3 more)', () => {
    // keeps sentence punctuation, apostrophes, numbers and dice
    expect(spokenText("The ogre's club hits for 2d6+3; you're bleeding, aren't you? Run!")).toBe(
      "The ogre's club hits for 2d6+3; you're bleeding, aren't you? Run!"
    )
    expect(spokenText('Three gates: iron, bronze, and bone.')).toBe('Three gates: iron, bronze, and bone.')

    // every say line counts (narration and characters), never dice, sheets or OOC-only lines
    expect(isSpoken({ kind: 'say', text: 'The wind howls.' })).toBe(true)
    expect(isSpoken({ kind: 'say', text: 'Stand and deliver!', speaker: 'Bandit' })).toBe(true)
    expect(isSpoken({ kind: 'say', text: '"Stand and deliver!"' })).toBe(true)
    expect(isSpoken({ kind: 'say', text: '((Roll Perception.))', speaker: 'GM' })).toBe(false)
    expect(isSpoken({ kind: 'roll', text: 'd20 = 14' })).toBe(false)
    expect(isSpoken({ kind: 'sheet', text: 'HP 12 → 7' })).toBe(false)

    // splits a line into sentences, and very long ones at commas
    {
      expect(splitSentences('One. Two! Three?')).toEqual(['One.', 'Two!', 'Three?'])
      const long = `${'word, '.repeat(80)}end.`
      const parts = splitSentences(long, 100)
      expect(parts.length).toBeGreaterThan(3)
      expect(parts.every((p) => p.length <= 100)).toBe(true)
      expect(parts.join(' ').replace(/\s+/g, ' ')).toBe(long.replace(/\s+/g, ' ').trim())
    }

    // keeps settings in range
    expect(cleanPrefs({ speed: 3, volume: -1 })).toEqual({ speed: 1.2, volume: 0, muted: false })
    expect(cleanPrefs({ speed: 0.83 }).speed).toBe(0.85)
    expect(cleanPrefs(null)).toEqual({ speed: 1, volume: 0.9, muted: false })
  })
})

describe('line timing in the window', () => {
  it('waits for the voice when it runs past the reading time', async () => {
    let voiceDone!: () => void
    const voice = new Promise<void>((r) => (voiceDone = r))
    let done = false
    void lineDone(10, voice).then(() => (done = true))
    await new Promise((r) => setTimeout(r, 40))
    expect(done).toBe(false)
    voiceDone()
    await waitFor(() => done)
  })

  it('waits for the reading time when the voice is quicker (or absent)', async () => {
    const start = Date.now()
    await lineDone(60, Promise.resolve())
    expect(Date.now() - start).toBeGreaterThanOrEqual(50)
    await lineDone(5, null)
  })
})

describe('narrator engine queue', () => {
  it('makes sentences one at a time, in order, and caches them', async () => {
    const n = new Narrator()
    const e = new StubEngine()
    n.setEngine(e)
    n.prepare('First line. Second line.')
    const c = await n.sentence('Second line.')
    expect(c.ok).toBe(true)
    expect(c.pcm!.length).toBeGreaterThan(0)
    expect(e.said).toEqual(['First line.', 'Second line.'])
    await n.sentence('First line.')
    expect(e.said).toHaveLength(2)
    expect(n.state).toBe('ready')
  })

  it('makes nothing ahead of time when muted', async () => {
    const n = new Narrator()
    const e = new StubEngine()
    n.setEngine(e)
    n.setPrefs({ muted: true })
    n.prepare('Quiet please.')
    await new Promise((r) => setTimeout(r, 20))
    expect(e.said).toEqual([])
  })

  it('reports a broken engine instead of crashing', async () => {
    const n = new Narrator()
    n.setEngine({ load: async () => Promise.reject(new Error('no model')), synth: async () => ({ pcm: new Float32Array(1), sampleRate: 1 }) })
    const c = await n.sentence('Hello.')
    expect(c).toMatchObject({ ok: false, error: 'no model' })
    expect(n.state).toBe('error')
  })
})

describe('skip stops a spoken line', () => {
  it('a voiced line waiting for the window ends at once on Skip', async () => {
    const shown: StageCue[] = []
    const presenter: Presenter = { visible: () => true, show: (c) => void shown.push(c) }
    const stage = new Stage(async () => undefined, { presenter, gapMs: 0 })
    let finished = false
    const run = stage
      .single(async () => ({ result: 1, log: { kind: 'say', text: 'a' }, cue: { kind: 'say', text: 'The dark deepens.', voice: 'The dark deepens.' } }))
      .then(() => (finished = true))
    await waitFor(() => shown.length === 1)
    await new Promise((r) => setTimeout(r, 30))
    expect(finished).toBe(false)
    stage.control({ type: 'skip' })
    await run
    expect(finished).toBe(true)
  })
})

// ---------------------------------------------------------------- on a real table

let dir: string
let cleanup: () => Promise<void>
let table: Table
let shown: StageCue[]
let engine: StubEngine

beforeEach(async () => {
  ;({ dir, cleanup } = await tempCampaign())
  shown = []
  const presenter: Presenter = {
    visible: () => true,
    show: (c) => {
      shown.push(c)
      setTimeout(() => table.stage.ack(c.id), 2)
    }
  }
  table = await Table.open(dir, { rng: seededRng(5), stage: { presenter, gapMs: 0 } })
  engine = new StubEngine()
  narrator.setEngine(engine)
  narrator.setPrefs({ muted: false, speed: 1 })
})

afterEach(async () => {
  await table.close()
  await cleanup()
  narrator.setEngine(null)
})

async function say(steps: Step[]): Promise<StageCue[]> {
  await table.stage.section(async () => {
    for (const s of steps) await table.stage.step((id) => runStep(table, s, id))
  })
  return shown.filter((c) => c.kind === 'say')
}

describe('narrator on a campaign', () => {
  it('is off by default, and switched on per campaign in campaign.json', async () => {
    expect(narratorOn(table)).toBe(false)
    await setNarratorOn(table, true)
    expect(narratorOn(table)).toBe(true)
    const saved = JSON.parse(await readFile(path.join(dir, 'campaign.json'), 'utf8'))
    expect(saved.options.narratorVoice).toBe(true)
    await setNarratorOn(table, false)
    expect(narratorOn(table)).toBe(false)
  })

  it('off: no line carries a voice', async () => {
    const cues = await say([{ type: 'say', text: 'The fire crackles.' }])
    expect(cues[0]).not.toHaveProperty('voice')
  })

  it('on: narration and character lines are voiced (quotes kept as words, OOC cut, no speaker name)', async () => {
    await setNarratorOn(table, true)
    const cues = await say([
      { type: 'say', text: 'The captain turns. "You again?" She sighs. ((She is not hostile.))' },
      { type: 'say', speaker: 'Captain Vey', text: '*sighs* You again? **Fine.** Come in.' },
      { type: 'say', speaker: 'Captain Vey', text: '((She means it.))' }
    ])
    expect(cues.map((c) => (c as { voice?: string }).voice)).toEqual([
      'The captain turns. You again? She sighs.',
      'Sighs You again? Fine. Come in.',
      undefined
    ])
    // The panel still shows the whole line.
    expect((cues[0] as { text: string }).text).toContain('"You again?"')
    await waitFor(() => engine.said.length === 6)
    expect(engine.said).toEqual(['The captain turns.', 'You again?', 'She sighs.', 'Sighs You again?', 'Fine.', 'Come in.'])
    expect(engine.said.join(' ')).not.toMatch(/Captain Vey|\*|"/)
  })

  it('a sequence makes all its lines ahead of time, in order, speech included', async () => {
    await setNarratorOn(table, true)
    prepareNarration(table, [
      { type: 'say', text: 'Line one.' },
      { type: 'say', speaker: 'Orc', text: 'Grr.' },
      { type: 'move', text: undefined },
      { type: 'say', text: 'Line two. Line three.' }
    ])
    await waitFor(() => engine.said.length === 4)
    expect(engine.said).toEqual(['Line one.', '⟦ɡɹˈɜː⟧.', 'Line two.', 'Line three.'])
  })

  it('secret steps are never spoken (they send no cue at all)', async () => {
    await setNarratorOn(table, true)
    await say([{ type: 'roll', formula: '1d20', reason: 'Secret check', secret: true }])
    expect(shown).toHaveLength(0)
    expect(engine.said).toEqual([])
  })
})
