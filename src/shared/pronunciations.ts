import { z } from 'zod'

/**
 * How the narrator should say unusual names: "Frieda" sounds like "Freeda". Kept per campaign
 * (pronunciations.json in the campaign folder) and per world (Worlds/<world>/pronunciations.json);
 * the campaign's entry wins. Only the spoken audio changes, never the text on screen.
 */

export const PRONUNCIATIONS_FILE = 'pronunciations.json'

export const PronunciationSchema = z.object({
  word: z.string().trim().min(1).max(60),
  /** A sounds-like respelling ("Freeda", "Huh-rock"). */
  say: z.string().trim().min(1).max(80),
  /**
   * IPA phonemes. Kept for later: kokoro-js (the narrator's engine) has no inline-phoneme syntax, so for now
   * the respelling is what is spoken.
   */
  ipa: z.string().trim().max(120).optional()
})
export type Pronunciation = z.infer<typeof PronunciationSchema>

export const PronunciationFileSchema = z.array(PronunciationSchema).max(2000)

export interface LexiconEntry extends Pronunciation {
  from: 'campaign' | 'world'
}

/** What the Sound panel shows. */
export interface PronunciationsView {
  entries: LexiconEntry[]
  /** The campaign is linked to a world (entries can be saved there too). */
  hasWorld: boolean
}

const key = (w: string): string => w.trim().toLowerCase()

/** The world's list, with the campaign's entries over it (same word, case ignored). Sorted by word. */
export function mergeLexicon(world: Pronunciation[], campaign: Pronunciation[]): LexiconEntry[] {
  const out = new Map<string, LexiconEntry>()
  for (const p of world) out.set(key(p.word), { ...p, from: 'world' })
  for (const p of campaign) out.set(key(p.word), { ...p, from: 'campaign' })
  return [...out.values()].sort((a, b) => a.word.localeCompare(b.word))
}

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** In spoken text, exact sounds for the engine: ⟦xɹˈɒk⟧. */
export const IPA_OPEN = '⟦'
export const IPA_CLOSE = '⟧'
const VOICELESS_END = /[ptkfθsʃxχ]$/

/** Split spoken text into plain text and exact-sound (IPA) parts. */
export function ipaParts(text: string): { ipa: boolean; s: string }[] {
  const out: { ipa: boolean; s: string }[] = []
  for (const part of text.split(new RegExp(`(${IPA_OPEN}[^${IPA_CLOSE}]*${IPA_CLOSE})`))) {
    if (!part) continue
    if (part.startsWith(IPA_OPEN)) out.push({ ipa: true, s: part.slice(1, -1) })
    else out.push({ ipa: false, s: part })
  }
  return out
}

/** Spoken text without exact-sound markers (for engines that can't use them): the respelling is used instead. */
export function stripIpa(text: string): string {
  return text.replace(new RegExp(`${IPA_OPEN}[^${IPA_CLOSE}]*${IPA_CLOSE}`, 'g'), '').replace(/\s+/g, ' ').trim()
}

/**
 * Replace each listed word with how to say it: whole words only, case ignored, possessives kept
 * ("Frieda's" -> "Freeda's"). Longer entries first, so "Old Hrok" wins over "Hrok". An entry with IPA
 * becomes an exact-sound marker (its possessive added as /s/ or /z/).
 */
export function applyPronunciations(text: string, entries: Pronunciation[]): string {
  if (!entries.length || !text) return text
  const sorted = [...entries].sort((a, b) => b.word.length - a.word.length)
  const byKey = new Map(sorted.map((p) => [key(p.word), p]))
  const words = sorted.map((p) => escape(p.word.trim()).replace(/\s+/g, '\\s+')).join('|')
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${words})(['’]s)?(?![\\p{L}\\p{N}])`, 'giu')
  return text.replace(re, (m: string, w: string, poss: string | undefined) => {
    const p = byKey.get(key(w.replace(/\s+/g, ' ')))
    if (!p) return m
    if (p.ipa) {
      const ipa = p.ipa.replace(/^\/|\/$/g, '').trim()
      return `${IPA_OPEN}${ipa}${poss ? (VOICELESS_END.test(ipa) ? 's' : 'z') : ''}${IPA_CLOSE}`
    }
    return `${p.say}${poss ?? ''}`
  })
}

/** Add or change an entry (same word, case ignored), or remove it. */
export function upsertPronunciation(list: Pronunciation[], p: Pronunciation): Pronunciation[] {
  const rest = list.filter((x) => key(x.word) !== key(p.word))
  return [...rest, p].sort((a, b) => a.word.localeCompare(b.word))
}

export function removePronunciation(list: Pronunciation[], word: string): Pronunciation[] {
  return list.filter((x) => key(x.word) !== key(word))
}

/** A short line to hear an entry in context, as the narrator will say it. */
export function pronunciationSample(p: Pronunciation): string {
  return applyPronunciations(`They call it ${p.word}. ${p.word} waits for you.`, [p])
}

/** A narration line cut into words (that can be clicked) and what lies between them. */
export function wordTokens(text: string): { word: boolean; s: string }[] {
  const out: { word: boolean; s: string }[] = []
  // A word: letters (with accents), digits, and apostrophes or hyphens inside it (D'Arc, Al-Zahir, Frieda's).
  const re = /[\p{L}\p{N}]+(?:['’\-‐][\p{L}\p{N}]+)*/gu
  let at = 0
  for (const m of text.matchAll(re)) {
    if (m.index! > at) out.push({ word: false, s: text.slice(at, m.index) })
    out.push({ word: true, s: m[0] })
    at = m.index! + m[0].length
  }
  if (at < text.length) out.push({ word: false, s: text.slice(at) })
  return out
}

/** The name to fix from a clicked word: no surrounding quotes or punctuation, no possessive ('s). */
export function wordToFix(clicked: string): string {
  let w = clicked.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
  w = w.replace(/['’]s$/i, '')
  return w
}
