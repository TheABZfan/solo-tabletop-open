import nlp from 'compromise'
import type { WordTag, WordTagger } from '../shared/heteronyms'

/**
 * What part of speech each word of a line is, from the whole sentence (compromise, a small offline English
 * tagger): "made of lead" -> noun, "will lead" -> verb, "she read" -> past tense. The look-alike words use it
 * to pick their sound. Returns one tag per word, in the order the words come (undefined where it can't tell).
 */
export const tagWords: WordTagger = (text, words) => {
  const out: (WordTag | undefined)[] = words.map(() => undefined)
  let terms: { normal: string; tags: Set<string> }[]
  try {
    const json = nlp(text).json() as { terms: { normal?: string; text: string; tags: string[] }[] }[]
    terms = json.flatMap((s) => s.terms.map((t) => ({ normal: (t.normal ?? t.text).toLowerCase().replace(/[’]/g, "'"), tags: new Set(t.tags) })))
  } catch {
    return out
  }
  let at = 0
  for (let i = 0; i < words.length; i++) {
    const w = words[i].toLowerCase().replace(/[’]/g, "'")
    // The tagger's words line up with ours; look a few ahead in case it split or joined one ("don't", "gonna").
    for (let j = at; j < Math.min(terms.length, at + 4); j++) {
      if (terms[j].normal !== w) continue
      const tags = terms[j].tags
      const pos: WordTag['pos'] = tags.has('Verb')
        ? 'verb'
        : tags.has('Adjective')
          ? 'adj'
          : tags.has('Adverb')
            ? 'adv'
            : tags.has('Noun')
              ? 'noun'
              : 'other'
      out[i] = { pos, past: tags.has('PastTense') || tags.has('Participle') }
      at = j + 1
      break
    }
  }
  return out
}
