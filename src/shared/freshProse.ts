import { z } from 'zod'

// Fresh prose: phrases and words the GM leans on too often (the player's "tired list"). After a line has been shown,
// the app counts what it used and quietly nudges the GM to vary it from then on. Nothing is ever held back.

/** How many of the GM's recent lines a word's limit counts over. */
export const PROSE_WINDOW = 50

export const TiredEntrySchema = z.object({
  /**
   * What to look for. Words separated by spaces; `*` alone stands for up to three words, a word ending in `*` matches
   * any ending (grey* = grey, greying, greyish); ` | ` separates alternatives ("grey* | gray*").
   */
  phrase: z.string().trim().min(2).max(400),
  /** At most this many uses in the last PROSE_WINDOW lines before a nudge; 0 = any use is a nudge. */
  max: z.number().int().min(0).max(20).default(0),
  /** A built-in sentence shape instead of a phrase (the phrase is then its description). */
  shape: z.enum(['not-x-y', 'veteran-compliment']).optional(),
  /** What to do instead, told to the GM with the nudge. */
  instead: z.string().trim().max(200).optional(),
  from: z.enum(['starter', 'player', 'scan']).default('player'),
  added: z.string().optional()
})
export type TiredEntry = z.infer<typeof TiredEntrySchema>

export const ProseSuggestionSchema = z.object({
  phrase: z.string(),
  /** Lines it was in, out of `outOf` lines scanned. */
  count: z.number(),
  outOf: z.number(),
  /** A word with a limit (from the word watch) rather than a phrase. */
  max: z.number().int().optional(),
  example: z.string().optional()
})
export type ProseSuggestion = z.infer<typeof ProseSuggestionSchema>

export const ProseFileSchema = z.object({
  entries: z.array(TiredEntrySchema).default([]),
  /** Found by the last scan, waiting for the player to add or dismiss. */
  suggestions: z.array(ProseSuggestionSchema).default([]),
  /** Phrases the player said are fine (never suggested again). */
  dismissed: z.array(z.string()).default([]),
  /** Log line number (seq) the last scan reached. */
  scannedTo: z.number().default(0),
  lastScan: z.string().optional()
})
export type ProseFile = z.infer<typeof ProseFileSchema>

export interface ProseView {
  entries: TiredEntry[]
  suggestions: ProseSuggestion[]
  /** The nudges are off for this campaign (campaign.json options.proseNudge: false). */
  off: boolean
}

const COLOURS =
  'Name the material and its state instead (soot-black, weathered oak, salt-stained, rust-red, tallow-yellow, undyed wool, slate, pewter, ash, bone, mud-brown, river-green), or leave the colour out.'

/** The player (2026-12-20): writers never get inky or ink-stained fingers, hands or cuffs. A rule for every campaign. */
export const INKY_FINGERS =
  'inky fingers | inky fing* | inky (hand|hands|thumb|knuckles) | ink-stain* * fing* | ink stain* * fing* | ' +
  'ink-stain* * (hand|hands|thumb|knuckles|cuff|cuffs|sleeve|sleeves) | fing* * ink-stain* | ink-black fing* | ' +
  'fing* * stained with ink | (hand|hands|cuff|cuffs) * stained with ink | ' +
  'ink on (his|her|their|my|your) (fingers|fingertips|hands|hand|thumb|knuckles|cuff|cuffs|sleeve|sleeves)'

/** Starter phrases every campaign's list keeps, even one written before they were added (unless the player removes them). */
export const CORE_PHRASES: string[] = [INKY_FINGERS]

/**
 * Starter list, from counting every narration line in Corin's and Torvin's campaigns (2026-12-16) plus the player's own
 * examples. Words and gestures with a limit; stock lines with none.
 */
export const STARTER_ENTRIES: TiredEntry[] = [
  { phrase: 'grey* | gray*', max: 2, instead: COLOURS, from: 'starter' },
  { phrase: 'for a long moment', max: 1, instead: 'Show the pause with what someone does, or just cut it.', from: 'starter' },
  { phrase: 'says nothing', max: 1, instead: 'Give the silence a gesture of its own, or let the next line answer.', from: 'starter' },
  { phrase: 'lets out a * breath | lets out a breath', max: 1, from: 'starter' },
  { phrase: 'touches two fingers to', max: 0, instead: 'Give each person their own small habit.', from: 'starter' },
  { phrase: 'the corner of * mouth', max: 1, from: 'starter' },
  { phrase: 'the grin comes back', max: 0, from: 'starter' },
  { phrase: 'something in * (face|voice|eyes)', max: 1, from: 'starter' },
  { phrase: 'the way a man | the way a woman', max: 1, from: 'starter' },
  { phrase: "doesn't answer at once | doesn't answer right away", max: 1, from: 'starter' },
  { phrase: 'not unkind*', max: 0, from: 'starter' },
  {
    phrase: INKY_FINGERS,
    max: 0,
    instead: 'Show the writing through what is written or how, never ink on the writer.',
    from: 'starter'
  },
  {
    phrase: "rarer than you'd think | rarer than you think | rarer than * think",
    max: 0,
    instead: 'People show respect in their own way: a favour, a price, a name passed on.',
    from: 'starter'
  },
  {
    phrase: 'for free',
    max: 0,
    instead: 'Let people give news without announcing it ("I\'ll tell you this for free" is worn out).',
    from: 'starter'
  },
  {
    phrase: '"Twenty years I\'ve done this, never seen that" (the veteran\'s compliment)',
    shape: 'veteran-compliment',
    max: 0,
    instead: 'Show surprise through what they do next, not a count of their years.',
    from: 'starter'
  },
  {
    phrase: '"Not a bite. A remark." (a "not X. Y." pair of short sentences)',
    shape: 'not-x-y',
    max: 1,
    instead: 'Say what it is plainly, once.',
    from: 'starter'
  }
]

// ------------------------------------------------------------------ matching

/** Lower case, straight apostrophes and quotes, dashes as spaces. */
export function normalise(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[—–]/g, ' ')
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const SHAPES: Record<NonNullable<TiredEntry['shape']>, RegExp[]> = {
  // "Not a bite. A remark." / "Not a question. A plea." / "Not the angry frown. The face they ..."
  'not-x-y': [/(?:^|[.!?"]\s+)not (?:a|an|the|one|quite|just|only) [^.!?,;]{1,40}[.!?]\s+(?:a|an|the|it's|it is|just|only) /i],
  // "Twenty years I've ... never seen ..." / "in all my years ... first time"
  'veteran-compliment': [
    /\b(?:\w+ years|all my (?:years|life)|my whole life|a lifetime)\b[^"]{0,120}\b(?:never (?:seen|heard|met|known|had)|first time|rarer than|not often)\b/i,
    /\b(?:never (?:seen|heard|met|known)|first time)\b[^"]{0,120}\b(?:in (?:\w+ |all my )years|in all my (?:years|life))\b/i
  ]
}

/** One alternative of a phrase as a regular expression over normalised text. */
function altRe(alt: string): string {
  const words = alt.trim().split(/\s+/)
  return words
    .map((w) => {
      if (w === '*') return "(?:[\\p{L}\\p{N}'-]+[,;:]?\\s+){0,3}?"
      const group = /^\((.+)\)$/.exec(w)
      if (group) return `(?:${group[1].split('|').map(escapeRe).join('|')})\\s+`
      if (w.endsWith('*') && w.length > 1) return `${escapeRe(w.slice(0, -1))}[\\p{L}'-]*[,;:]?\\s+`
      return `${escapeRe(w)}\\s+`
    })
    .join('')
    .replace(/\\s\+$/, '')
}

/** Matches an entry in a line of narration (counts each use). */
export function entryRe(e: Pick<TiredEntry, 'phrase' | 'shape'>): RegExp[] {
  if (e.shape) return SHAPES[e.shape]
  const alts = normalise(e.phrase)
    .split(/\s+\|\s+/)
    .map((a) => a.trim())
    .filter(Boolean)
  return [new RegExp(`(?<![\\p{L}\\p{N}'])(?:${alts.map(altRe).join('|')})(?![\\p{L}\\p{N}])`, 'giu')]
}

/** How many times the entry is used in a line. */
export function uses(e: Pick<TiredEntry, 'phrase' | 'shape'>, line: string): number {
  const text = normalise(line)
  let n = 0
  for (const re of entryRe(e)) {
    if (re.global) {
      re.lastIndex = 0
      n += [...text.matchAll(re)].length
    } else if (re.test(text)) n += 1
  }
  return n
}

/** A short label for an entry ("grey" for "grey* | gray*"). */
export function entryLabel(e: Pick<TiredEntry, 'phrase' | 'shape'>): string {
  if (e.shape) return e.phrase
  return e.phrase.split(/\s+\|\s+/)[0].replace(/\*/g, '').replace(/\s+/g, ' ').trim()
}

/** The phrase the player picked in the narration, made into a list entry (trimmed of punctuation and quotes). */
export function phraseFromSelection(selected: string): string | null {
  const s = selected
    .replace(/[’‘]/g, "'")
    .replace(/[“”"]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '')
    .trim()
  if (s.length < 2 || s.length > 80) return null
  if (s.split(' ').length > 10) return null
  return s.toLowerCase()
}

export function sameEntry(a: string, b: string): boolean {
  return normalise(a).replace(/\s+/g, ' ').trim() === normalise(b).replace(/\s+/g, ' ').trim()
}

// ------------------------------------------------------------------ the nudge after a line is shown

export const NUDGE_HEADER = 'Fresh prose (the lines were shown as written; this is for what you write next):'

/** Lines since the GM was last nudged about an entry before it may be nudged again. */
const COOL_DOWN = 12

/**
 * Remembers the GM's recent lines and nudges it, once in a while, about entries it is overusing.
 * One per campaign; feed it every line that was shown.
 */
export class ProseWatch {
  private recent: string[] = []
  private count = 0
  private lastNudged = new Map<string, number>()

  /** Start from the lines already in the log (oldest first). */
  seed(lines: string[]): void {
    this.recent = lines.slice(-PROSE_WINDOW)
    this.count = this.recent.length
    this.lastNudged.clear()
  }

  /** Lines just shown: returns a nudge for the GM, or null. */
  after(lines: string[], entries: TiredEntry[]): string | null {
    const notes: string[] = []
    for (const line of lines) {
      this.recent.push(line)
      if (this.recent.length > PROSE_WINDOW) this.recent.shift()
      this.count++
    }
    const said = lines.join('\n')
    for (const e of entries) {
      const now = uses(e, said)
      if (!now) continue
      const key = normalise(e.phrase)
      const last = this.lastNudged.get(key)
      if (last !== undefined && this.count - last < COOL_DOWN) continue
      const total = this.recent.reduce((n, l) => n + uses(e, l), 0)
      if (total <= e.max) continue
      this.lastNudged.set(key, this.count)
      const label = entryLabel(e)
      const what =
        e.max > 0
          ? `"${label}": ${total} times in your last ${this.recent.length} lines (keep it to ${e.max}).`
          : e.shape
            ? `${label}: on the player's tired list. Don't use it again.`
            : `"${label}": on the player's tired list. Don't use it again.`
      notes.push(`- ${what}${e.instead ? ` ${e.instead}` : ''}`)
    }
    return notes.length ? [NUDGE_HEADER, ...notes].join('\n') : null
  }
}

// ------------------------------------------------------------------ scanning the log for new repeats

const STOP = new Set(
  (
    'a an the and or but if then so of to in on at by for with from up down out over under into onto off as is are was were be been being ' +
    "it it's its he she they we you i him her them us me my your his their our this that these those there here what who whom which " +
    "not no nor do does did done has have had having will would can could should shall may might must just than too very " +
    "one two all any each every some more most other such own same again once only also back away about after before " +
    "s t don't doesn't didn't isn't wasn't aren't won't can't i'm i'll i've i'd you're you'll he's she's they're we're that's there's"
  ).split(' ')
)

/**
 * Descriptive words worth watching on their own, with how often (per 10,000 words) is already too often: about two
 * and a half times what ordinary fiction uses. Above it the scan suggests a limit.
 */
const WATCH_WORDS: Record<string, number> = {
  grey: 3, gray: 3, pale: 4, dark: 10, black: 10, white: 10, red: 8, iron: 12, flat: 8, dry: 4, dryly: 2, slowly: 6,
  exactly: 4, carefully: 4, quiet: 8, hollow: 3, brittle: 2, weathered: 2, faint: 4, sharp: 6
}

/** "up the fort road", "at the Lame Heron": places are meant to keep one name, so their repeats are fine. */
const PLACE_START = /^(?:up|down|on|at|in|to|from|along|across|under|by|near|towards?|into|onto|over|through|past|behind|beside|outside|inside) (?:the|a) /

function words(s: string): string[] {
  return normalise(s).match(/[\p{L}][\p{L}'-]*/gu) ?? []
}

export interface ScanInput {
  /** The GM's lines, oldest first. */
  lines: string[]
  /** Phrases already on the list or dismissed. */
  known: string[]
  /** Names to leave out (people, places): a repeat with a name in it is just the name. */
  names: string[]
  limit?: number
}

/**
 * Phrases of four to six words that keep turning up in different lines, plus descriptive words used far more than
 * usual. Longest phrase wins over the shorter ones inside it. Nothing here calls out of the app.
 */
export function scanRepeats(input: ScanInput): ProseSuggestion[] {
  const { lines } = input
  if (lines.length < 100) return []
  const nameWords = new Set(input.names.flatMap((n) => words(n)).filter((w) => w.length > 2))
  const knownRes = input.known.flatMap((k) => {
    try {
      return entryRe({ phrase: k })
    } catch {
      return []
    }
  })
  const known = (p: string): boolean => knownRes.some((re) => ((re.lastIndex = 0), re.test(p))) || input.known.some((k) => sameEntry(k, p))
  // Distinct lines each n-gram is in.
  const grams = new Map<string, { n: number; example: string }>()
  const tally = new Map<string, number>()
  let total = 0
  for (const line of lines) {
    const w = words(line)
    total += w.length
    for (const x of w) tally.set(x, (tally.get(x) ?? 0) + 1)
    const seen = new Set<string>()
    for (let size = 4; size <= 6; size++) {
      for (let i = 0; i + size <= w.length; i++) {
        const g = w.slice(i, i + size)
        if (g.some((x) => nameWords.has(x))) continue
        if (PLACE_START.test(g.join(' '))) continue
        const content = g.filter((x) => !STOP.has(x))
        if (content.length < 2) continue
        if (STOP.has(g[size - 1]) && g[size - 1] !== 'nothing') continue
        const key = g.join(' ')
        if (seen.has(key)) continue
        // A gram written with capitals mid-line is somebody's or something's name.
        if (properIn(line, g)) continue
        seen.add(key)
        const had = grams.get(key)
        if (had) had.n++
        else grams.set(key, { n: 1, example: line })
      }
    }
  }
  const floor = Math.max(6, Math.round(lines.length / 300))
  const found = [...grams.entries()].filter(([, v]) => v.n >= floor).sort((a, b) => b[0].split(' ').length - a[0].split(' ').length || b[1].n - a[1].n)
  const kept: [string, { n: number; example: string }][] = []
  for (const [k, v] of found) {
    // A shorter phrase inside a longer one already kept, with about the same count, adds nothing.
    if (kept.some(([kk, vv]) => overlaps(kk, k) && vv.n >= v.n * 0.7)) continue
    // A longer phrase is kept over the shorter one only when it carries most of its uses.
    kept.push([k, v])
  }
  const out: ProseSuggestion[] = []
  for (const [k, v] of kept) {
    if (known(k)) continue
    if (kept.some(([kk, vv]) => kk !== k && k.includes(kk) && vv.n > v.n * 1.4)) continue
    out.push({ phrase: k, count: v.n, outOf: lines.length, example: clip(v.example, 160) })
  }
  out.sort((a, b) => b.count - a.count)
  // Words used far more than usual: the three furthest over.
  const over = Object.entries(WATCH_WORDS)
    .map(([w, limit]) => ({ w, ratio: ((tally.get(w) ?? 0) * 10000) / Math.max(1, total) / limit }))
    .filter((x) => x.ratio > 1 && !known(x.w))
    .sort((a, b) => b.ratio - a.ratio)
    .slice(0, 3)
  for (const { w } of over) {
    const inLines = lines.filter((l) => words(l).includes(w))
    out.push({ phrase: w, count: inLines.length, outOf: lines.length, max: 2, example: clip(inLines[inLines.length - 1] ?? '', 160) })
  }
  return out.slice(0, input.limit ?? 12)
}

/** Two phrases share three words running (one is part of the other, or they overlap at an end). */
function overlaps(a: string, b: string): boolean {
  const w = b.split(' ')
  for (let i = 0; i + 3 <= w.length; i++) if (` ${a} `.includes(` ${w.slice(i, i + 3).join(' ')} `)) return true
  return false
}

/** The gram's words appear in the line with a capital letter somewhere other than the start of a sentence. */
function properIn(line: string, gram: string[]): boolean {
  const caps = new Set<string>()
  for (const m of line.matchAll(/(?<![.!?"“]\s)(?<!^)\b([A-Z][\p{L}'’-]+)/gu)) caps.add(normalise(m[1]))
  return gram.some((g) => caps.has(g) && g !== 'i' && !g.startsWith("i'"))
}

function clip(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s
}
