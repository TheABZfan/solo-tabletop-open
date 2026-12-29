/**
 * Double-click a word in the narration: what the table already knows about it (names, people, places, terms).
 * Plain helpers only (no Node, no DOM): finding the name around a clicked word, matching names and tidying
 * Markdown into a few short readable lines.
 */

export type ExplainKind = 'person' | 'character' | 'place' | 'lore' | 'journal' | 'rules'

/** Where the full page lives in the app (the pop-up's "Open" button). */
export interface ExplainOpen {
  to: 'npc' | 'sheet' | 'lore' | 'journal' | 'rules'
  ref: string
  /** Rules entries: spell, monster, condition... */
  kind?: string
}

export interface ExplainEntry {
  kind: ExplainKind
  title: string
  /** One short line under the title (tags, faction, place, status). */
  meta?: string
  /** A few short paragraphs or bullet lines, plain text. */
  lines: string[]
  /** Where it came from, as the player would say it ("NPC card", "Lore: People of Note"). */
  source: string
  open?: ExplainOpen
}

export interface ExplainRequest {
  /** The word the player double-clicked, as written. */
  word: string
  /** The whole narration line it was in. */
  line: string
  /** Where the word starts in the line (to find a longer name around it: "Basia Wrena", "Fort Carus"). */
  at?: number
}

export interface Explanation {
  word: string
  /** The name that matched best (may be longer than the word), or the word. */
  phrase: string
  entries: ExplainEntry[]
}

export const EXPLAIN_MAX_ENTRIES = 5
export const EXPLAIN_LINE_MAX = 360
export const EXPLAIN_TOTAL_MAX = 1400

/** Lower case, accents gone, letters, digits and single spaces only. */
export function normName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Words that don't make a name its own: titles, particles, kinship words and very common words. */
const FILLER = new Set(
  (
    'the of and a an to in on at by for from with von van de del da di la le du ser sir lady lord dame mother father brother sister ' +
    'old young little big master mistress captain sergeant corporal private king queen prince princess duke count baron aunt uncle ' +
    'granny gran mr mrs miss saint st house'
  ).split(' ')
)

/** The words that carry a name ("Father Xaver Nies" → xaver, nies). */
export function keyWords(name: string): string[] {
  return normName(name)
    .split(' ')
    .filter((w) => w.length >= 3 && !FILLER.has(w))
}

/** The clicked word without quotes, punctuation or a possessive 's. */
export function bareWord(clicked: string): string {
  return clicked
    .trim()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
    .replace(/['’]s$/i, '')
}

const WORD_RE = /[\p{L}\p{N}]+(?:['’\-‐][\p{L}\p{N}]+)*/gu
/** Small words allowed inside a name, between two capitalised words ("Order of the Ash", "Anselm von Dorn"). */
const JOINERS = new Set(['of', 'the', 'von', 'van', 'de', 'del', 'da', 'di', 'du', 'la', 'le', 'and'])

export const capitalised = (w: string): boolean => /^\p{Lu}/u.test(w)

/**
 * The names the clicked word may be part of, longest first, ending with the word itself.
 * "…the Thornwick Blacks marched…" with "Blacks" clicked → "Thornwick Blacks", "Blacks".
 */
export function namePhrases(req: ExplainRequest): string[] {
  const word = bareWord(req.word)
  if (!word) return []
  const words: { s: string; i: number }[] = [...req.line.matchAll(WORD_RE)].map((m) => ({ s: m[0], i: m.index! }))
  let k = -1
  if (typeof req.at === 'number') k = words.findIndex((w) => req.at! >= w.i && req.at! < w.i + w.s.length)
  if (k < 0) k = words.findIndex((w) => bareWord(w.s) === word)
  const out: string[] = []
  const add = (p: string): void => {
    const t = p.replace(/['’]s$/i, '').trim()
    if (t && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t)
  }
  if (k >= 0 && capitalised(words[k].s)) {
    // Grow the run of capitalised words around the click, letting small joiners sit between two of them.
    // Two words only join if nothing but spaces (or a joiner) stands between them: no commas, no full stops.
    const gapOk = (a: number, b: number): boolean => /^[ \t]+$/.test(req.line.slice(words[a].i + words[a].s.length, words[b].i))
    const isJoiner = (n: number): boolean => JOINERS.has(words[n].s.toLowerCase()) && !capitalised(words[n].s)
    // One or two joiners ("of", "of the") and then a capitalised word: the index of that word, or -1.
    const joinBack = (from: number): number => {
      for (let n = 1; n <= 2; n++) {
        const w = from - n - 1
        if (w < 0 || !isJoiner(from - n) || !gapOk(from - n, from - n + 1)) return -1
        if (capitalised(words[w].s) && gapOk(w, w + 1)) return w
      }
      return -1
    }
    const joinOn = (from: number): number => {
      for (let n = 1; n <= 2; n++) {
        const w = from + n + 1
        if (w >= words.length || !isJoiner(from + n) || !gapOk(from + n - 1, from + n)) return -1
        if (capitalised(words[w].s) && gapOk(w - 1, w)) return w
      }
      return -1
    }
    let lo = k
    let hi = k
    for (;;) {
      if (lo - 1 >= 0 && capitalised(words[lo - 1].s) && gapOk(lo - 1, lo) && !/['’]s$/i.test(words[lo - 1].s)) lo--
      else {
        const j = joinBack(lo)
        if (j < 0) break
        lo = j
      }
    }
    for (;;) {
      if (/['’]s$/i.test(words[hi].s)) break
      if (hi + 1 < words.length && capitalised(words[hi + 1].s) && gapOk(hi, hi + 1)) hi++
      else {
        const j = joinOn(hi)
        if (j < 0) break
        hi = j
      }
    }
    // Every stretch of the run that holds the clicked word, longest first (at most five words).
    const spans: [number, number][] = []
    for (let a = lo; a <= k; a++) for (let b = k; b <= hi; b++) if (b - a < 6) spans.push([a, b])
    spans.sort((x, y) => y[1] - y[0] - (x[1] - x[0]) || x[0] - y[0])
    for (const [a, b] of spans) {
      if (a === b) continue
      // A stretch can't start or end on a joiner ("of the Ash").
      if (isJoiner(a) || isJoiner(b)) continue
      // "The" opening a sentence is not part of the name; keep the name without it too.
      add(req.line.slice(words[a].i, words[b].i + words[b].s.length).replace(/\s+/g, ' '))
    }
  }
  add(word)
  return out
}

/**
 * How well a name (or one of its other names) answers the phrases the player clicked: 0 = not at all.
 * Whole name = best; part of the name (a first or family name, "Father Nies" for "Father Xaver Nies") = good.
 * With `exact`, only the whole name (or another of its names) counts: for plain lower-case words.
 */
export function nameScore(phrases: string[], names: string[], exact = false): number {
  let best = 0
  const longest = phrases.length ? normName(phrases[0]).split(' ').length : 0
  for (const p of phrases) {
    const np = normName(p)
    if (!np) continue
    const pk = keyWords(p)
    const many = np.split(' ').length
    for (const n of names) {
      const nn = normName(n)
      if (!nn) continue
      let s = 0
      if (nn === np) s = 100 + many * 5
      else if (exact) s = 0
      else if (` ${nn} `.includes(` ${np} `) && pk.length) s = 60 + many * 5
      else if (pk.length && pk.every((w) => keyWords(n).includes(w))) s = 50 + many * 5
      // A longer name the player clicked should beat a short one only partly matched.
      if (s && many < longest) s -= 2
      if (s > best) best = s
    }
  }
  return best
}

/** Markdown to plain text: no emphasis marks, links as their words, no HTML. */
export function plain(md: string): string {
  return md
    .replace(/<[^>]+>/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[^\p{L}\p{N}*])[*_]([^*_\n]+)[*_](?=$|[^\p{L}\p{N}*])/gu, '$1$2')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

function clip(s: string, n: number): string {
  if (s.length <= n) return s
  const cut = s.slice(0, n - 1)
  const sp = cut.lastIndexOf(' ')
  return `${(sp > n * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,;:—–-]+$/, '')}…`
}

/**
 * A short readable piece of a Markdown page: its paragraphs and bullets as plain lines (headings dropped),
 * each clipped, until about `total` characters.
 */
export function summaryLines(md: string, opts: { max?: number; total?: number; skip?: RegExp } = {}): string[] {
  const max = opts.max ?? EXPLAIN_LINE_MAX
  const total = opts.total ?? EXPLAIN_TOTAL_MAX
  const out: string[] = []
  let used = 0
  let para: string[] = []
  let fence = false
  const flush = (): boolean => {
    if (para.length) {
      const t = plain(para.join(' '))
      para = []
      if (t && !(opts.skip && opts.skip.test(t))) {
        const line = clip(t, max)
        out.push(line)
        used += line.length
      }
    }
    return used >= total
  }
  for (const raw of md.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*(```|~~~)/.test(raw)) {
      fence = !fence
      continue
    }
    if (fence) continue
    const line = raw.trim()
    if (!line || /^#{1,6}\s/.test(line) || /^(-{3,}|\*{3,}|_{3,})$/.test(line) || /^\|/.test(line)) {
      if (flush()) break
      continue
    }
    const bullet = /^(?:[-*+]|\d+[.)])\s+(.*)$/.exec(line)
    if (bullet) {
      if (flush()) break
      para = [`• ${bullet[1]}`]
      if (flush()) break
      continue
    }
    para.push(line)
  }
  flush()
  return out
}

/** The line of a page that best introduces a name: one that starts with it, else the first that mentions it. */
export function mentionLine(md: string, phrase: string, exclude?: string): string | null {
  const np = normName(phrase)
  if (!np) return null
  // Not the narration line the player clicked in (the session log keeps a copy of it).
  const ex = exclude ? normName(exclude) : ''
  const lines = md
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((l) => l.trim() && !/^#{1,6}\s/.test(l.trim()) && !(ex && normName(l).includes(ex)))
  const has = (l: string): boolean => ` ${normName(l)} `.includes(` ${np} `)
  const starts = lines.find((l) => has(l) && normName(l).slice(0, np.length + 30).includes(np) && normName(l).indexOf(np) < 25)
  const hit = starts ?? lines.find(has)
  if (!hit) return null
  const t = plain(hit.trim().replace(/^(?:[-*+]|\d+[.)])\s+/, ''))
  if (t.length <= EXPLAIN_LINE_MAX) return t
  // A long paragraph: the piece around the name.
  const at = normName(t).indexOf(np)
  const frac = at / Math.max(1, normName(t).length)
  const centre = Math.floor(frac * t.length)
  const start = Math.max(0, t.lastIndexOf(' ', Math.max(0, centre - 120)) + 1)
  const piece = t.slice(start)
  return `${start > 0 ? '…' : ''}${clip(piece, EXPLAIN_LINE_MAX - 1)}`
}

/** A short line out of a Markdown front-matter-free NPC card: the italic header line ("*Faction: … · Status: …*"), if any. */
export function cardMetaLine(body: string): string | null {
  for (const raw of body.split(/\r?\n/)) {
    const l = raw.trim()
    if (!l || /^#/.test(l)) continue
    const m = /^[*_]([^*_].*[^*_])[*_]$/.exec(l)
    return m ? plain(m[1]) : null
  }
  return null
}
