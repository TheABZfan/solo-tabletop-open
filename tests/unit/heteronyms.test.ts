import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { applyHeteronyms, heteronymGuideLines, heteronymReadings, heteronymWords, occurrenceAt } from '../../src/shared/heteronyms'

/** The sound picked for the first look-alike word in a line ('-' when left to the engine). */
function sound(line: string, hints = []): string {
  const m = /⟦([^⟧]*)⟧/.exec(applyHeteronyms(line, hints))
  return m ? m[1] : '-'
}

describe('look-alike words: guesses from the nearby words', () => {
  const cases: [string, string][] = [
    ['The pipes were made of lead.', 'lˈɛd'],
    ['A lead weight hung from the line.', 'lˈɛd'],
    ['The coffin was lined with lead.', 'lˈɛd'],
    ['She will lead them home.', 'lˈiːd'],
    ['He took the lead.', 'lˈiːd'],
    ['Lead the way, Berno.', 'lˈiːd'],
    ['I read the letter yesterday, and it worried me.', 'ɹˈɛd'],
    ['I will read it now.', 'ɹˈiːd'],
    ['She read the note twice.', 'ɹˈɛd'],
    ['The guard read the writ aloud.', 'ɹˈɛd'],
    ['You have read the warning.', 'ɹˈɛd'],
    ['Read it to me.', 'ɹˈiːd'],
    ['They read every night.', 'ɹˈiːd'],
    ['The wind howled.', 'wˈɪnd'],
    ['A cold wind blows off the sea.', 'wˈɪnd'],
    ['Wind the clock before dawn.', 'wˈaɪnd'],
    ['You must wind the rope tight.', 'wˈaɪnd'],
    ['The road winds through the hills.', 'wˈaɪndz'],
    ['The winds rise at dusk.', 'wˈɪndz'],
    ['The wound bled freely.', 'wˈuːnd'],
    ['He wound the rope around the post.', 'wˈaʊnd'],
    ['The path wound down to the river.', 'wˈaʊnd'],
    ['A tear rolled down her cheek.', 'tˈiə'],
    ["Don't tear the map.", 'tˈeə'],
    ['The beast will tear you apart.', 'tˈeə'],
    ['She was in tears.', 'tˈiəz'],
    ['The archer drew his bow.', 'bˈəʊ'],
    ['He gave a deep bow.', 'bˈaʊ'],
    ['They bow to the queen.', 'bˈaʊ'],
    ['The bow of the ship cut the waves.', 'bˈaʊ'],
    ['He takes a bow.', 'bˈaʊ'],
    ['Close the door.', 'klˈəʊz'],
    ['Stay close.', 'klˈəʊs'],
    ['The wolves draw close.', 'klˈəʊs'],
    ['The guards close in.', 'klˈəʊz'],
    ['By the close of day they were gone.', 'klˈəʊz'],
    ['They live here.', 'lˈɪv'],
    ['A live wire.', 'lˈaɪv'],
    ['Many lives were lost.', 'lˈaɪvz'],
    ['She lives in the old mill.', 'lˈɪvz'],
    ['A row of houses lines the street.', 'ɹˈəʊ'],
    ['They had a row about money.', 'ɹˈaʊ'],
    ['Row the boat ashore.', 'ɹˈəʊ'],
    ['A white dove landed.', 'dˈʌv'],
    ['He dove into the river.', 'dˈəʊv'],
    ['Does she know?', 'dˈʌz'],
    ['Two does grazed by the brook.', 'dˈəʊz'],
    ['A minute later the door opened.', 'mˈɪnɪt'],
    ['He noticed minute cracks in the stone.', 'maɪnjˈuːt'],
    ['The desert stretched on.', 'dˈɛzət'],
    ["Don't desert me now.", 'dɪzˈɜːt'],
    ['He got his just deserts.', 'dɪzˈɜːts'],
    ['Piles of refuse choked the alley.', 'ɹˈɛfjuːs'],
    ['I refuse to go.', 'ɹɪfjˈuːz'],
    ['The old sow grunted.', 'sˈaʊ'],
    ['They sow the fields in spring.', 'sˈəʊ'],
    ['He seemed content with that.', 'kəntˈɛnt'],
    ['The content of the letter was plain.', 'kˈɒntɛnt'],
    ['I object to this.', 'əbdʒˈɛkt'],
    ['The object glinted.', 'ˈɒbdʒɛkt'],
    ['They present the sword to the king.', 'pɹɪzˈɛnt'],
    ['It was a present from her father.', 'pɹˈɛzənt']
  ]
  it('picks the right sound for each line (and 4 more)', () => {
    // picks the right sound for each line
    for (const [line, ipa] of cases) expect.soft(sound(line), line).toBe(ipa)

    // leaves the stress pairs to the engine when the words around say nothing
    expect(sound('She was present.')).toBe('-')

    // leaves ordinary lines untouched
    expect(applyHeteronyms('The lanterns gutter in the dark.')).toBe('The lanterns gutter in the dark.')

    // leaves hyphenated words and listed words alone
    expect(applyHeteronyms('A lead-lined box.')).toBe('A lead-lined box.')
    expect(applyHeteronyms('Made of lead.', [], new Set(['lead']))).toBe('Made of lead.')

    // keeps the rest of the line as it was
    expect(applyHeteronyms('Made of lead, it was heavy.')).toBe('Made of ⟦lˈɛd⟧, it was heavy.')
  })
})

describe('look-alike words: hints', () => {
  it("the GM's hint wins over the guess (and 4 more)", () => {
    // the GM's hint wins over the guess
    expect(sound('He took the lead.', [{ word: 'lead', as: 'led' }] as never)).toBe('lˈɛd')

    // hints go in order, and the last one carries on
    {
      const out = applyHeteronyms('Lead them past the lead pipes, then lead them on.', [
        { word: 'lead', as: 'leed' },
        { word: 'lead', as: 'led' }
      ])
      expect(out).toBe('⟦lˈiːd⟧ them past the ⟦lˈɛd⟧ pipes, then ⟦lˈɛd⟧ them on.')
    }

    // The player's pick for one time the word comes up
    {
      const out = applyHeteronyms('Lead them past the lead pipes.', [{ word: 'lead', as: 'leed', nth: 1 }])
      expect(out).toBe('⟦lˈiːd⟧ them past the ⟦lˈiːd⟧ pipes.')
    }

    // accepts the meaning, a/b, any case, and a plain respelling
    expect(sound('the lead', [{ word: 'Lead', as: 'The Metal' }] as never)).toBe('lˈɛd')
    expect(sound('the lead', [{ word: 'lead', as: 'b' }] as never)).toBe('lˈiːd')
    expect(applyHeteronyms('the lead', [{ word: 'lead', as: 'ledd' }])).toBe('the ledd')

    // rows adds its /z/
    expect(sound('They had rows', [{ word: 'rows', as: 'rao' }] as never)).toBe('ɹˈaʊz')
  })
})

describe('look-alike words: lists', () => {
  it("counts which time a word comes up before a point in the line; every word has two different sounds; the GM's guide lists every word as the app knows it", () => {
    // counts which time a word comes up before a point in the line
    {
      const line = 'Lead them past the lead pipes.'
      expect(occurrenceAt(line, 'lead', 0)).toBe(0)
      expect(occurrenceAt(line, 'lead', line.indexOf('lead pipes'))).toBe(1)
    }

    // every word has two different sounds
    for (const w of heteronymWords()) {
      const r = heteronymReadings(w)!
      expect(r[0].ipa, w).toBeTruthy()
      expect(r[1].ipa, w).toBeTruthy()
      expect(r[0].ipa).not.toBe(r[1].ipa)
    }
    expect(heteronymReadings('table')).toBeNull()

    // the GM's guide lists every word as the app knows it
    {
      const guide = readFileSync(path.join(__dirname, '../../systems/shared/guide/narrator.md'), 'utf8')
      for (const l of heteronymGuideLines()) expect(guide).toContain(`- ${l}`)
    }
  })
})
