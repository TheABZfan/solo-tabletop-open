/**
 * Worlds: the player's own settings (lore documents and maps) in Documents\Solo Tabletop\Worlds\<world>.
 * Pure helpers shared by the main process (indexing, search, hints) and the window (the Lore tab).
 */

/** A file or folder whose name starts with "GM only" is secret: the GM reads it, the window never shows it. */
export const SECRET_RE = /^gm[\s_-]*only(\b|[\s_-])/i

export function isSecretPath(rel: string): boolean {
  return rel
    .replace(/\\/g, '/')
    .split('/')
    .some((p) => SECRET_RE.test(p))
}

export const LORE_EXTS = ['.md', '.markdown', '.txt', '.docx', '.pdf'] as const
export const PICTURE_EXTS = ['.png', '.jpg', '.jpeg', '.webp'] as const
/** A ready-made region map that ships with a world (copied into a campaign's maps/ when the world is linked). */
export const WORLD_MAP_SUFFIX = '.map.json'

export interface LoreHeading {
  level: number
  /** As written in the document. */
  raw: string
  /** Shown to the player: ALL CAPS words in Title Case. */
  title: string
  /** Character offsets in the document text: the heading line starts at `at`, its body at `body`. */
  at: number
  body: number
}

export interface LoreSectionInfo {
  id: string
  doc: string
  title: string
  /** Headings above it (document title first). */
  trail: string[]
  level: number
  secret: boolean
  words: number
}

export interface LoreDocInfo {
  id: string
  title: string
  file: string
  kind: 'md' | 'txt' | 'docx' | 'pdf'
  secret: boolean
  words: number
  sections: number
  error?: string
}

export interface LoreHit extends LoreSectionInfo {
  excerpt: string
  score: number
}

export interface LoreTocEntry {
  id: string
  title: string
  level: number
}

/** The Lore tab's view of the linked world (secret files left out). */
export interface WorldView {
  /** The world linked to the open campaign, or null. */
  name: string | null
  /** Every world folder in the Worlds folder. */
  worlds: string[]
  worldsDir: string
  docs: (LoreDocInfo & { toc: LoreTocEntry[] })[]
  pictures: string[]
}

export interface LoreRead {
  id: string
  title: string
  trail: string[]
  text: string
  secret: boolean
  /** Ids of sections inside it (for long ones). */
  children: LoreTocEntry[]
  cut: boolean
}

// ---------------------------------------------------------------- text helpers

export function normWords(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function slug(s: string): string {
  return normWords(s).replace(/\s+/g, '-').slice(0, 60).replace(/-+$/, '') || 'section'
}

const ROMAN = /^(?=[IVXLC]+$)M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/
const SMALL = new Set(['of', 'the', 'and', 'in', 'on', 'a', 'an', 'to', 'for', 'at', 'by', 'or'])

/** "HIGHSPIRE — The Crown of the Republic" → "Highspire — The Crown of the Republic". */
export function niceTitle(raw: string): string {
  const s = raw.replace(/\s+/g, ' ').trim()
  let first = true
  return s.replace(/[A-ZÀ-Þ][A-ZÀ-Þ'’.-]*[A-ZÀ-Þ]|[A-ZÀ-Þ]/g, (w, off: number) => {
    const isFirst = first
    first = false
    // A single capital inside mixed text ("A Note") stays; only whole capitalised words change.
    const before = s[off - 1]
    const after = s[off + w.length]
    if (before && /[0-9]/.test(before)) return w.toLowerCase()
    if (before && /[a-zà-ÿ]/.test(before)) return w
    if (after && /[a-zà-ÿ]/.test(after)) return w
    if (ROMAN.test(w) && w.length <= 4 && w !== 'I' && w !== 'MIX') return w
    const lower = w.toLowerCase()
    if (!isFirst && SMALL.has(lower) && off > 0 && !/[—:–-]\s*$/.test(s.slice(0, off))) return lower
    return lower.replace(/(^|[-'’.])([a-zà-ÿ])/g, (_m, p: string, c: string) => p + c.toUpperCase()).replace(/(['’])S\b/g, '$1s')
  })
}

export function countWords(s: string): number {
  const m = s.match(/[A-Za-zÀ-ÿ0-9’']+/g)
  return m ? m.length : 0
}

// ---------------------------------------------------------------- headings

/**
 * Headings of a Markdown document. Lines that are only bold text ("**PREFACE**") count as headings too
 * (documents converted from Word often look like that): the first is the title, PART lines level 2,
 * other all-caps lines one below, mixed-case lines one below that.
 */
export function markdownHeadings(text: string): LoreHeading[] {
  const out: LoreHeading[] = []
  const lines = text.split('\n')
  let at = 0
  let fence = false
  const boldLine = /^\s*\*{2,3}([^*].*?)\*{2,3}\s*:?\s*$/
  const hasHashes = lines.some((l) => /^#{1,6}\s+\S/.test(l))
  const boldHeads = hasHashes ? [] : lines.map((l) => boldLine.exec(l)?.[1].trim()).filter((x): x is string => !!x)
  const hasPart = boldHeads.some((h) => /^PART\b/.test(h))
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const next = at + line.length + 1
    if (/^\s*(```|~~~)/.test(line)) fence = !fence
    if (!fence) {
      const m = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line)
      if (m) {
        const raw = m[2].replace(/\*+/g, '').trim()
        if (raw) out.push({ level: m[1].length, raw, title: niceTitle(raw), at, body: next })
      } else if (!hasHashes) {
        const b = boldLine.exec(line)
        const prevBlank = i === 0 || !lines[i - 1].trim()
        const nextBlank = i === lines.length - 1 || !lines[i + 1].trim()
        if (b && prevBlank && nextBlank) {
          const raw = b[1].replace(/\*+/g, '').replace(/:$/, '').trim()
          const caps = raw === raw.toUpperCase() || /^[A-Z][A-Z'’]+\b/.test(raw.split(/\s/)[0] ?? '')
          const level = !out.length ? 1 : /^PART\b/.test(raw) ? 2 : caps ? (hasPart ? 3 : 2) : hasPart ? 4 : 3
          if (raw && raw.length <= 140) out.push({ level, raw, title: niceTitle(raw), at, body: next })
        }
      }
    }
    at = next
  }
  return out
}

/** Headings of a plain text file: Markdown headings if it has them, else short ALL-CAPS lines. */
export function textHeadings(text: string): LoreHeading[] {
  const md = markdownHeadings(text)
  if (md.length) return md
  const out: LoreHeading[] = []
  let at = 0
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    const next = at + lines[i].length + 1
    const letters = line.replace(/[^A-Za-zÀ-ÿ]/g, '')
    if (line.length >= 3 && line.length <= 90 && letters.length >= 3 && letters === letters.toUpperCase() && !/[.!?]$/.test(line)) {
      out.push({ level: out.length ? 2 : 1, raw: line, title: niceTitle(line), at, body: next })
    }
    at = next
  }
  return out
}

// ---------------------------------------------------------------- names for hints

const NAME_SKIP = /^(PART|SECTION|CHAPTER|BOOK|VOLUME|PREFACE|FOREWORD|CLOSING|A NOTE|NOTE|ON|WHAT|INTRODUCTION|APPENDIX|CONTENTS|INDEX|OVERVIEW|GLOSSARY|DOCUMENT)\b/
const NAME_STOP = new Set(['IN', 'AND', 'IS', 'WHAT', 'TO', 'FOR', 'WITH', 'ON', 'A', 'AN', 'ARE', 'WAS', 'BEFORE', 'AFTER', 'YOU', 'I'])

/**
 * Names a heading gives (for automatic lore hints): only ALL-CAPS headings, the part before a dash, split at "&",
 * with a leading "The" dropped, and "X of Y" also giving "Y" ("United Republic of Marrowen" → "Marrowen").
 */
export function headingNames(raw: string): string[] {
  const head = raw.split(/\s+[—–-]\s+|:\s/)[0].trim()
  if (!head || head !== head.toUpperCase() || !/[A-Z]/.test(head)) return []
  if (NAME_SKIP.test(head)) return []
  const out: string[] = []
  for (let part of head.split(/\s*&\s*|,\s*/)) {
    part = part.replace(/^THE\s+/, '').replace(/[.:;]+$/, '').trim()
    const words = part.split(/\s+/)
    if (!part || words.length > 4 || part.length < 2 || part.length > 40) continue
    if (words.slice(1).some((w) => NAME_STOP.has(w))) continue
    if (NAME_STOP.has(words[0])) continue
    out.push(niceTitle(part))
    const of = / OF (?:THE )?(.+)$/.exec(part)
    if (of && of[1].split(/\s+/).length <= 2) out.push(niceTitle(of[1]))
  }
  return out
}

/** Where a name appears as a whole word in text (case-insensitive for names of 4+ letters, exact case for shorter ones). */
export function nameRegex(name: string): RegExp {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+').replace(/['’]/g, "['’]")
  return new RegExp(`(^|[^A-Za-zÀ-ÿ0-9])${esc}(?=$|[^A-Za-zÀ-ÿ0-9])`, name.length >= 4 ? 'i' : '')
}

// ---------------------------------------------------------------- search

/** Words that don't help find anything ("what are the laws about necromancy" → laws, necromancy). */
export const SEARCH_STOP = new Set(
  'a an the and or but of in on at to for from by with about into over under is are was were be been being do does did what which who whom whose when where why how this that these those there here it its as than then so if not no yes can could would should will shall may might must have has had i me my we our you your he she they them his her their tell know about any some all more most'.split(' ')
)

/** The words of a search query, without the ones that don't help. */
export function queryWords(query: string): { words: string[]; phrase: string } {
  const phrase = normWords(query)
  const all = phrase.split(' ').filter((w) => w.length > 1 || /\d/.test(w))
  const words = all.filter((w) => !SEARCH_STOP.has(w))
  return { words: words.length ? words : all, phrase: words.length ? words.join(' ') : phrase }
}

/** Does a word or name read as a proper noun in this text (almost never written in lower case)? */
export function looksProper(name: string, text: string): boolean {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
  const re = new RegExp(`(^|[^A-Za-zÀ-ÿ])(${esc})(?=$|[^A-Za-zÀ-ÿ])`, 'gi')
  let caps = 0
  let low = 0
  for (const m of text.matchAll(re)) {
    const w = m[2]
    if (w === w.toLowerCase()) low++
    else caps++
  }
  return low <= Math.max(1, caps * 0.15)
}

/** Score a section for a query (0 = no match). Titles count most, then the headings above, then the text. */
export function scoreSection(q: { words: string[]; phrase: string }, title: string, trail: string, body: string): number {
  const t = normWords(title)
  const tr = normWords(trail)
  const b = normWords(body)
  let s = 0
  if (q.phrase && t === q.phrase) s += 120
  else if (q.phrase && t.startsWith(q.phrase)) s += 70
  else if (q.phrase && ` ${t} `.includes(` ${q.phrase} `)) s += 50
  if (q.phrase && q.words.length > 1 && b.includes(q.phrase)) s += 25
  let all = true
  for (const w of q.words) {
    const inTitle = ` ${t} `.includes(` ${w} `) || t.includes(w)
    const inTrail = tr.includes(w)
    let n = 0
    if (w.length >= 3) {
      let i = b.indexOf(w)
      while (i >= 0 && n < 20) {
        n++
        i = b.indexOf(w, i + w.length)
      }
    }
    if (!inTitle && !inTrail && !n) all = false
    s += (inTitle ? 20 : 0) + (inTrail ? 6 : 0) + Math.min(12, n * 2)
  }
  if (!all) s = Math.floor(s / 4)
  return s
}

/** A short piece of text around the first place a query word appears. */
export function excerpt(body: string, words: string[], max = 260): string {
  const flat = body
    .replace(/[#*_>`|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!flat) return ''
  const low = flat.toLowerCase()
  let at = -1
  for (const w of words) {
    const i = low.indexOf(w)
    if (i >= 0 && (at < 0 || i < at)) at = i
  }
  if (at < 0 || at < max / 3) return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
  const start = Math.max(0, flat.lastIndexOf(' ', at - Math.floor(max / 3)) + 1)
  const piece = flat.slice(start, start + max - 2)
  return `…${piece}${start + max - 2 < flat.length ? '…' : ''}`
}

/** The shared start of names like "Norhaven Chronicles - Greenmoor" ("Norhaven Chronicles - "), to make short ids. */
export function commonPrefix(names: string[]): string {
  if (names.length < 2) return ''
  const firstParts = names.map((n) => {
    const m = /^(.+?\s+-\s+)/.exec(n)
    return m ? m[1] : ''
  })
  const counts = new Map<string, number>()
  for (const p of firstParts) if (p) counts.set(p, (counts.get(p) ?? 0) + 1)
  let best = ''
  for (const [p, n] of counts) if (n >= 2 && n > (counts.get(best) ?? 0)) best = p
  return best
}
