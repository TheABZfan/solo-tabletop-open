/**
 * The narrator voice: the GM's say lines (narration and characters' lines alike) read aloud in one voice by a
 * local text-to-speech model (Kokoro-82M, voice bm_lewis). OOC, dice, rules and descriptions are never spoken.
 */

/** campaign.json options key: the narrator voice is on for this campaign (missing: off). */
export const NARRATOR_OPTION = 'narratorVoice'

export const NARRATOR_VOICE = 'bm_lewis'
export const NARRATOR_MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX'

/** The player's narrator settings in this window (localStorage). On/off is per campaign, not here. */
export interface NarratorPrefs {
  /** 0..1 */
  volume: number
  /** Reading speed, 0.8..1.2. */
  speed: number
  /** One-click mute from the top bar. */
  muted: boolean
}

export const DEFAULT_NARRATOR_PREFS: NarratorPrefs = { volume: 0.9, speed: 1, muted: false }
export const NARRATOR_SPEED_MIN = 0.8
export const NARRATOR_SPEED_MAX = 1.2

export function cleanPrefs(p: Partial<NarratorPrefs> | null | undefined): NarratorPrefs {
  const num = (v: unknown, d: number, lo: number, hi: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d
  return {
    volume: num(p?.volume, DEFAULT_NARRATOR_PREFS.volume, 0, 1),
    speed: Math.round(num(p?.speed, DEFAULT_NARRATOR_PREFS.speed, NARRATOR_SPEED_MIN, NARRATOR_SPEED_MAX) * 20) / 20,
    muted: typeof p?.muted === 'boolean' ? p.muted : DEFAULT_NARRATOR_PREFS.muted
  }
}

/** What the engine is doing (Sound panel). */
export interface NarratorStatus {
  /** The narrator is on for the open campaign. */
  on: boolean
  state: 'idle' | 'downloading' | 'loading' | 'ready' | 'error'
  /** 0..100 while downloading. */
  progress?: number
  error?: string
  /** The voice model is on this computer (so ▶ can play without a download). */
  downloaded?: boolean
}

/** One synthesised sentence for the window to play. */
export interface NarratorClip {
  ok: boolean
  /** Mono samples, -1..1. */
  pcm?: Float32Array
  sampleRate?: number
  error?: string
}

/** The window's bridge to the narrator (window.tabletop.narrator). */
export interface NarratorApi {
  status(): Promise<NarratorStatus>
  onStatus(cb: (s: NarratorStatus) => void): () => void
  /** Switch the narrator on or off for the open campaign. */
  setOn(on: boolean): Promise<{ ok: boolean; error?: string }>
  /** Tell the main process the player's speed and mute (it makes lines ahead of time at that speed). */
  prefs(p: NarratorPrefs): void
  /** One sentence as audio. */
  sentence(text: string, speed: number): Promise<NarratorClip>
  /** Tests: every sentence the engine was asked to say. */
  testLog(): Promise<string[]>
  /** The pronunciation list (campaign entries over the world's). */
  pronunciations(): Promise<import('./pronunciations').PronunciationsView>
  setPronunciation(
    p: import('./pronunciations').Pronunciation,
    world?: boolean
  ): Promise<{ ok: boolean; error?: string; view: import('./pronunciations').PronunciationsView }>
  deletePronunciation(word: string, world?: boolean): Promise<{ ok: boolean; error?: string; view: import('./pronunciations').PronunciationsView }>
  /** A line as the narrator would say it now, optionally trying out an entry that isn't saved yet. */
  voiceFor(text: string, trying?: import('./pronunciations').Pronunciation): Promise<string>
  /** For one line, how a look-alike word sounds the `nth` time it comes up (as: one of its spelled-out sounds). */
  lineSound(text: string, word: string, nth: number, as: string): Promise<{ ok: boolean; error?: string }>
  /** How each look-alike word in a line is said now, and who decided it (the player, the GM, the app's guess). */
  lookalikes(text: string): Promise<import('./heteronyms').LookalikeChoice[]>
  /** Double-clicked word in the narration: what the table already knows about it (never anything secret). */
  explain(req: import('./explain').ExplainRequest): Promise<import('./explain').Explanation | null>
}

/**
 * The part of a line that is read aloud: out-of-character ((double brackets)) is cut; quoted speech is kept
 * but the quote marks themselves are not read; formatting and symbols go and leftover punctuation is tidied.
 * Empty: nothing to say.
 */
export function spokenText(text: string): string {
  let s = text
  // Out of character: ((...)), even unclosed at the end.
  s = s.replace(/\(\([\s\S]*?(\)\)|$)/g, ' ')
  // Double quote marks (straight and curly): the words inside are spoken, the marks aren't.
  s = s.replace(/[“”„"«»]/g, ' ')
  // Single quote marks around speech ('Run!' / ‘Run!’), but not apostrophes inside words (Frieda's, don't).
  s = s.replace(/(^|[\s([{—–-])['‘]+(?=\S)/g, '$1').replace(/([.,!?;:…\p{L}\p{N}])['’]+(?=\s|$|[)\]}.,!?;:—–-])/gu, (m, a: string) =>
    /[.,!?;:…]/.test(a) ? a : m
  )
  s = s.replace(/‘/g, ' ')
  return tidy(unmark(s))
}

/**
 * Formatting and symbols the voice would read out loud ("asterisk"): markdown emphasis, headings, code ticks,
 * links (their text is kept), brackets, slashes, emoji. Sentence punctuation, apostrophes and dashes stay.
 */
function unmark(s: string): string {
  return (
    s
      // [link text](url) -> link text; bare links and HTML-like tags go.
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\b(?:https?:\/\/|www\.)\S+/gi, ' ')
      .replace(/<\/?[A-Za-z][^>]*>/g, ' ')
      // Bullets, numbering, headings and quote marks at the start of a line.
      .replace(/^\s*(?:[-*+•]|#{1,6}|>+|\d+[.)])\s+/gm, '')
      // Dashes and ellipses are pauses.
      .replace(/\s*(?:—|–|--+)\s*/g, ', ')
      .replace(/\s*(?:…|\.{3,})\s*/g, ', ')
      // "&" between words is "and"; "50%" is "50 percent".
      .replace(/(\w)\s*&\s*(?=\w)/g, '$1 and ')
      .replace(/(\d)\s*%/g, '$1 percent')
      // "and/or" reads as "and or".
      .replace(/(\w)\s*\/\s*(\w)/g, '$1 $2')
      // Emphasis (* ** _ __ ~~), code ticks, brackets, pipes and stray symbols.
      .replace(/(^|[^\w])_+|_+(?=[^\w]|$)/g, '$1 ')
      .replace(/[*~`#|\\/<>[\]{}^=@&%]+/g, ' ')
      .replace(/\p{Extended_Pictographic}/gu, ' ')
      // A line (heading, list item) without its own full stop ends with a pause.
      .replace(/([^.!?…:;,\s])[ \t]*\n+/g, '$1. ')
  )
}

function tidy(s: string): string {
  let t = s.replace(/\s+/g, ' ')
  // "she says, ." / "they shout, !" -> keep the sentence end only.
  t = t.replace(/\s*[,;:—–-]+\s*([.!?…])/g, '$1')
  // Punctuation left with nothing between: ", ," -> ","; ". ." -> "."
  t = t.replace(/([,;:])(\s*[,;:])+/g, '$1')
  t = t.replace(/([—–])(\s*[—–])+/g, '$1')
  t = t.replace(/([.!?…])(\s*[.!?…,;:])+/g, '$1')
  // A line or sentence starting with punctuation.
  t = t.replace(/(^|[.!?…]\s)\s*[,;:—–-]+\s*/g, '$1')
  // Space before punctuation.
  t = t.replace(/\s+([,;:.!?…])/g, '$1')
  // Empty brackets left behind.
  t = t.replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ')
  t = t.trim().replace(/^[,;:—–\-.!?…\s]+/, '').replace(/[,;:—–-]+$/, '').trim()
  // Nothing worth saying left (just punctuation or a stray word fragment).
  if (!/[A-Za-z0-9]/.test(t)) return ''
  // A sentence left starting in lower case (its quoted start was cut) gets a capital.
  t = t.replace(/(^|[.!?…]\s+)([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase())
  // End with a full stop so the voice settles.
  if (!/[.!?…]$/.test(t)) t += '.'
  return t
}

/** Initials that would be read as a word in small letters. */
const INITIALS = new Set(['OOC', 'UN', 'DOA', 'ETA'])

/**
 * Words in capitals for emphasis ("It's for US!", "They've gone RED!") go to small letters: the engine (espeak) takes a
 * short word in capitals for initials and spells it out. Real initials (NPC, HP, DM) and Roman numerals are known to it
 * in small letters too, so they still sound right. Only for the voice, never the text on screen.
 */
export function calmCapitals(text: string): string {
  return text.replace(/(?<![\p{L}\p{N}])\p{Lu}+(?:['’]\p{Lu}+)*(?![\p{L}\p{N}])/gu, (w) => {
    if (w.length < 2 || INITIALS.has(w)) return w
    // I'M, I'LL: the "I" stays a capital.
    return /^I['’]/.test(w) ? 'I' + w.slice(1).toLowerCase() : w.toLowerCase()
  })
}

/**
 * Noises the engine spells out or misreads ("Shh", "Hmm", "Pssst", "Oww"), and how they sound (IPA). hmm, psst, mm, tch
 * and pfft are the sounds the voice was trained on (misaki's word list).
 */
const NOISES: [RegExp, string][] = [
  [/^sh+$/, 'ʃː'],
  [/^h+m+$/, 'hmm'],
  [/^m{2,}$/, 'mː'],
  [/^m+hm+$/, 'mhm'],
  [/^hr+m+$/, 'hɹˈəm'],
  [/^hr*m+ph+$/, 'hˈʌmf'],
  [/^ps+t+$/, 'pst'],
  [/^ps{2,}$|^ps+h+$/, 'pʃː'],
  [/^pf{2,}t*$|^pft+$|^ph+t+$/, 'pft'],
  [/^tch+$/, 'ʧ'],
  [/^t?s{3,}$|^tss$/, 'sː'],
  [/^hs{2,}$/, 'hˈɪs'],
  [/^z{2,}$/, 'zː'],
  [/^z{2,}t+$/, 'zˈəzt'],
  [/^bz+t+$|^bz{2,}$/, 'bˈʌzt'],
  [/^f{3,}$/, 'fː'],
  [/^gr{2,}h*$/, 'ɡɹˈɜː'],
  [/^br{2,}h*$/, 'bɹˈɜː'],
  [/^r{3,}$/, 'ɹˈɜː'],
  [/^vr{2,}$/, 'vɹˈɜː'],
  [/^vr+m+$/, 'vɹˈʊm'],
  [/^hr{2,}g*h*$/, 'hˈɜːɡ'],
  [/^[ck]r{2,}k*$/, 'kɹˈɜːk'],
  [/^skr{2,}t*$/, 'skˈɜːt'],
  [/^snr+k+$/, 'snˈɜːk'],
  [/^n+gh+$/, 'ˈʌŋ'],
  [/^hn{2,}$|^hn+gh+$/, 'hˈʌŋ'],
  [/^sh+k+$/, 'ʃˈʌk'],
  [/^o+w+$/, 'ˈaʊ'],
  [/^uh+$/, 'ˈʌ'],
  [/^a{3,}h*$/, 'ˈɑː'],
  [/^o{3,}h*$/, 'ˈuː'],
  [/^e{3,}$/, 'ˈiː'],
  [/^awo{2,}$/, 'əwˈuː'],
  [/^fwo{2,}sh+$/, 'fwˈuːʃ'],
  [/^fwip+$/, 'fwˈɪp'],
  [/^fwu?mp+$/, 'fwˈʌmp'],
  [/^mwa+(ha+)+h?$/, 'mwˈɑːhɑːhˈɑː'],
  [/^bwa+(ha+)+h?$/, 'bwˈɑːhɑːhˈɑː']
]

const NOISE_SOUNDS = new Set(NOISES.map(([, ipa]) => ipa))

/**
 * One sentence cut after each noise that has a pause mark ("⟦hmm⟧, I wonder." -> "⟦hmm⟧," + "I wonder."): said in one
 * go, the voice runs the noise into the next word. Names with exact sounds aren't noises and are never cut.
 */
export function noiseBreaks(text: string): string[] {
  const out: string[] = []
  let at = 0
  for (const m of text.matchAll(/⟦([^⟧]*)⟧[,;:.!?…]+\s+/g)) {
    if (!NOISE_SOUNDS.has(m[1])) continue
    out.push(text.slice(at, m.index + m[0].length).trim())
    at = m.index + m[0].length
  }
  const rest = text.slice(at).trim()
  if (rest) out.push(rest)
  return out
}

/** Clips joined with a real pause between them: the quiet at each join is trimmed, then `pauseMs` of silence put in. */
export function joinWithPause(clips: Float32Array[], sampleRate: number, pauseMs: number): Float32Array {
  const quiet = 0.01
  const cut = clips.map((c, i) => {
    let a = 0
    let b = c.length
    if (i > 0) while (a < b && Math.abs(c[a]) < quiet) a++
    if (i < clips.length - 1) while (b > a && Math.abs(c[b - 1]) < quiet) b--
    return c.subarray(a, b)
  })
  const gap = Math.round((sampleRate * pauseMs) / 1000)
  const out = new Float32Array(cut.reduce((n, c) => n + c.length, 0) + gap * (clips.length - 1))
  let at = 0
  for (const c of cut) {
    out.set(c, at)
    at += c.length + gap
  }
  return out
}

/** Words with one "o" or "e" that get stretched ("Nooo!", "Heeelp!"); others keep two ("Booom", "Pleeease"). */
const ONE_VOWEL = new Set(
  (
    'no so go who stop oh lord gone hello help yes get never well old cold hold not lost come both over open your you now how ' +
    'down wow more home love done alone long for me he she we be hey hell red men them then end dont nope whoa slow show know low ' +
    'please leave dead yeah'
  )
    .split(' ')
)

/** A stretched word at its usual spelling: "Nooooo" is "No", "Booom" is "Boom", "Crrrack" is "Crack". */
function unstretch(w: string): string {
  if (!/([a-z])\1\1/i.test(w)) return w
  const one = w.replace(/([a-z])\1{2,}/gi, '$1')
  if (ONE_VOWEL.has(one.toLowerCase())) return one
  return w.replace(/([a-z])\1{2,}/gi, (m: string, c: string, at: number) => {
    const next = w[at + m.length] ?? ''
    const two = (/[eo]/i.test(c) && !/[au]/i.test(next)) || (/[slfz]/i.test(c) && at > 0 && (!next || /[aeiouy]/i.test(next)))
    return two ? m.slice(0, 2) : m[0]
  })
}

/**
 * Noises as sounds ("Shh!" is hushed, not read as S, H, H) and stretched words at their usual spelling, for the voice
 * only. Exact sounds (IPA) already in the text, Roman numerals, "5 mm" and `skip` (words on the pronunciation list,
 * in small letters) stay.
 */
export function soundNoises(text: string, skip: Set<string> = new Set()): string {
  return text.replace(/⟦[^⟧]*⟧|(?<![\p{L}\p{N}]|\d\s)[a-z]{2,}(?![\p{L}\p{N}])/giu, (w) => {
    if (w.startsWith('⟦') || /^[IVX]+$/.test(w) || skip.has(w.toLowerCase())) return w
    const ipa = NOISES.find(([re]) => re.test(w.toLowerCase()))?.[1]
    return ipa ? `⟦${ipa}⟧` : unstretch(w)
  })
}

/** True for a stage cue the narrator reads: any say line (narration or a character's) with something left to say. */
export function isSpoken(cue: { kind: string; text?: string; speaker?: string }): boolean {
  return cue.kind === 'say' && !!cue.text && spokenText(cue.text) !== ''
}

/** Sentences, for synthesising and playing one at a time. Very long sentences are split at commas. */
export function splitSentences(text: string, maxChars = 280): string[] {
  const parts = text.match(/[^.!?…]+(?:[.!?…]+["'”’)]*|$)/g) ?? [text]
  const out: string[] = []
  for (const raw of parts) {
    const p = raw.trim()
    if (!p) continue
    if (p.length <= maxChars) {
      out.push(p)
      continue
    }
    let cur = ''
    for (const piece of p.split(/(?<=[,;:])\s+/)) {
      if (cur && cur.length + piece.length + 1 > maxChars) {
        out.push(cur)
        cur = piece
      } else cur = cur ? `${cur} ${piece}` : piece
    }
    if (cur) out.push(cur)
  }
  // An exact sound on its own ("Shh!") counts as something to say.
  return out.filter((s) => /[A-Za-z0-9⟦]/.test(s))
}

/** A narration line is done when its reading time is up AND its voice has finished (whichever is later). */
export function lineDone(readMs: number, voiceFinished?: Promise<void> | null): Promise<void> {
  const read = new Promise<void>((r) => setTimeout(r, readMs))
  return Promise.all([read, voiceFinished ?? undefined]).then(() => undefined)
}

/** A rough length of the spoken audio in ms (used to give the window enough time). */
export function spokenMs(text: string, speed = 1): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length
  return Math.round(((words / 2.4) * 1000) / Math.max(0.5, speed))
}
