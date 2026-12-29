import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { JournalTab, NpcCard } from '../shared/notes'

// Continuity helpers for long campaigns: one search over everything the campaign has written down (recall),
// the last stretch of the session log, the "Fixed facts" lists on NPC cards that the prompt hook hands the GM,
// and the session-digest check before a hand-over.

/** Folders recall reads (relative to the campaign folder) and how it labels them. */
const SOURCES: { dir: string; kind: RecallKind }[] = [
  { dir: 'journal', kind: 'journal' },
  { dir: 'npcs', kind: 'card' },
  { dir: 'gm-secrets', kind: 'secret' },
  { dir: 'old-campaign', kind: 'old' }
]

export type RecallKind = 'journal' | 'card' | 'secret' | 'old'
export const RECALL_WHERE = ['all', 'journal', 'cards', 'secrets', 'old'] as const
export type RecallWhere = (typeof RECALL_WHERE)[number]

export interface RecallHit {
  /** Path relative to the campaign folder, with forward slashes. */
  file: string
  kind: RecallKind
  /** The page or card title (front matter), or the file name. */
  title: string
  /** "Session 92", "Session log 2026-12-04" and the like, when the file name says. */
  session: string | null
  /** The nearest "day N" before the match in the same file, if any. */
  day: number | null
  excerpt: string
  score: number
  /** For newest-first ordering: session number, or date, or file time. */
  rank: number
}

const STOP = new Set(
  'a an and the of to in on at for by with from as is was were be been it its this that these those he she they them his her their our we you i not no or but if so do did does what who when where which how why about into over than then there here all any some one two'.split(
    ' '
  )
)
const MAX_FILE = 2_000_000
const MAX_EXCERPT = 420

/** Lower case, no accents, so "Odette" finds "ODETTE" and "Thaler" finds "Thäler". */
export function fold(s: string): string {
  return s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

export function queryTerms(query: string): string[] {
  const words = fold(query)
    .replace(/['’]s\b/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !STOP.has(w))
  return [...new Set(words)].slice(0, 8)
}

function frontTitle(text: string): string | null {
  if (!text.startsWith('---')) return null
  const end = text.indexOf('\n---', 3)
  if (end < 0) return null
  const m = /^(?:title|name):\s*"?(.+?)"?\s*$/m.exec(text.slice(3, end))
  return m ? m[1] : null
}

/** What session a file belongs to, from its name: journal-s92, ledger-s83-2, session92-notes, session-log-2026-12-04, digest-s92. */
export function sessionOf(file: string): { label: string | null; rank: number } {
  const base = path.basename(file, path.extname(file)).toLowerCase()
  let m = /(?:^|[-_])s(\d{1,4})(?:-(\d+))?$/.exec(base) ?? /^session(\d{1,4})-notes$/.exec(base) ?? /^(\d{1,4})-/.exec(base)
  if (m) {
    const n = Number(m[1])
    const part = m[2] ? Number(m[2]) : 1
    const prep = /^(\d{1,4})-/.test(base) && !/^session/.test(base)
    return { label: prep ? null : `Session ${n}`, rank: n * 1000 + part }
  }
  m = /session-log-(\d{4})-(\d{2})-(\d{2})/.exec(base)
  if (m) return { label: `Session log ${m[1]}-${m[2]}-${m[3]}`, rank: 9_000_000 + Number(m[1] + m[2] + m[3]) / 10_000 }
  return { label: null, rank: 0 }
}

function nearestDay(text: string, at: number): number | null {
  const from = Math.max(0, at - 6000)
  const re = /\b[Dd]ay (\d{1,5})\b/g
  re.lastIndex = from
  // Days only go forward in a campaign's record, so the highest nearby is the right one (a stray "day 4" in
  // a quote or a count doesn't pull it back).
  let best: number | null = null
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) && m.index <= at + 200) best = Math.max(best ?? 0, Number(m[1]))
  return best
}

function trimAround(line: string, at: number): string {
  const clean = line.replace(/\s+/g, ' ').trim()
  if (clean.length <= MAX_EXCERPT) return clean
  const start = Math.max(0, Math.min(at - 140, clean.length - MAX_EXCERPT))
  return (start > 0 ? '…' : '') + clean.slice(start, start + MAX_EXCERPT).trim() + (start + MAX_EXCERPT < clean.length ? '…' : '')
}

async function walk(root: string, rel: string, out: string[], depth = 0): Promise<void> {
  if (depth > 5) return
  let entries: import('node:fs').Dirent[]
  try {
    entries = await fs.readdir(path.join(root, rel), { withFileTypes: true })
  } catch {
    return
  }
  for (const e of entries) {
    const r = rel ? `${rel}/${e.name}` : e.name
    if (e.isDirectory()) {
      if (e.name === 'backups' || e.name.startsWith('.')) continue
      await walk(root, r, out, depth + 1)
    } else if (/\.(md|txt)$/i.test(e.name)) out.push(r)
  }
}

/** Search one file's text. Exported for tests. */
export function searchText(text: string, terms: string[], phrase: string | null): { score: number; at: number; line: string; lineAt: number }[] {
  const out: { score: number; at: number; line: string; lineAt: number }[] = []
  let pos = 0
  for (const line of text.split('\n')) {
    const lineStart = pos
    pos += line.length + 1
    if (line.length < 3 || line.startsWith('---')) continue
    const f = fold(line)
    let hit = 0
    let first = -1
    for (const t of terms) {
      const re = new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i')
      const m = re.exec(f)
      if (m) {
        hit++
        if (first < 0 || m.index < first) first = m.index
      }
    }
    if (!hit) continue
    const all = hit === terms.length
    if (terms.length > 1 && hit < Math.ceil(terms.length / 2)) continue
    let score = (hit / terms.length) * 10 + (all ? 5 : 0)
    if (phrase) {
      const p = f.indexOf(phrase)
      if (p >= 0) {
        score += 10
        first = p
      }
    }
    // Headings and bold facts are worth more than chatter.
    if (/^#{1,4} /.test(line) || /\*\*/.test(line)) score += 1
    out.push({ score, at: lineStart + Math.max(0, first), line, lineAt: Math.max(0, first) })
  }
  return out
}

interface Cached {
  mtime: number
  text: string
  title: string
}
const cache = new Map<string, Cached>()

async function readCached(file: string, rel: string): Promise<Cached | null> {
  try {
    const st = await fs.stat(file)
    if (st.size > MAX_FILE) return null
    const c = cache.get(file)
    if (c && c.mtime === st.mtimeMs) return c
    const text = await fs.readFile(file, 'utf8')
    const next = { mtime: st.mtimeMs, text, title: frontTitle(text) ?? path.basename(rel, path.extname(rel)) }
    cache.set(file, next)
    if (cache.size > 3000) cache.delete(cache.keys().next().value as string)
    return next
  } catch {
    return null
  }
}

export interface RecallOptions {
  where?: RecallWhere
  limit?: number
  /** Include gm-secrets/ (the GM's own files). Default true. */
  secrets?: boolean
}

/** Search the campaign's written record for a name or phrase. Newest sources first among equal matches. */
export async function recallSearch(campaignDir: string, query: string, opts: RecallOptions = {}): Promise<RecallHit[]> {
  const terms = queryTerms(query)
  if (!terms.length) return []
  const phraseText = fold(query).replace(/\s+/g, ' ').trim()
  const phrase = terms.length > 1 && phraseText.length >= 5 ? phraseText : null
  const where = opts.where ?? 'all'
  const want = (k: RecallKind): boolean =>
    (k !== 'secret' || opts.secrets !== false) &&
    (where === 'all' || (where === 'journal' && k === 'journal') || (where === 'cards' && k === 'card') || (where === 'secrets' && k === 'secret') || (where === 'old' && k === 'old'))
  const hits: RecallHit[] = []
  for (const src of SOURCES) {
    if (!want(src.kind)) continue
    const files: string[] = []
    await walk(campaignDir, src.dir, files)
    for (const rel of files) {
      // The GM's old copies of its own instructions are not story.
      if (/old-instructions\//.test(rel)) continue
      const c = await readCached(path.join(campaignDir, rel), rel)
      if (!c) continue
      const found = searchText(c.text, terms, phrase)
      if (!found.length) continue
      const s = sessionOf(rel)
      // A file's best few lines, so one long log can't crowd out everything else.
      for (const f of found.sort((a, b) => b.score - a.score).slice(0, 3)) {
        hits.push({
          file: rel,
          kind: src.kind,
          title: c.title,
          session: s.label,
          day: nearestDay(c.text, f.at),
          excerpt: trimAround(f.line, f.lineAt),
          score: f.score + (src.kind === 'card' ? 1 : 0),
          rank: s.rank || c.mtime / 1e9
        })
      }
    }
  }
  hits.sort((a, b) => b.score - a.score || b.rank - a.rank)
  return hits.slice(0, Math.max(1, Math.min(opts.limit ?? 12, 40)))
}

export function formatHits(hits: RecallHit[]): string {
  return hits
    .map((h) => {
      const where = [h.session !== h.title ? h.session : null, h.day != null ? `day ${h.day}` : null].filter(Boolean).join(', ')
      const tag = h.kind === 'secret' ? ' (GM ONLY)' : h.kind === 'old' ? ' (old campaign)' : ''
      return `- ${h.file} · "${h.title}"${where ? ` · ${where}` : ''}${tag}\n  ${h.excerpt}`
    })
    .join('\n')
}

// ------------------------------------------------------------------ the session log's last stretch

/** The last n lines of the newest session-log tabs (newest last), with each tab's date before its lines. */
export function recentLogLines(tabs: JournalTab[], n: number): string {
  const logs = tabs.filter((t) => t.sessionLog).sort((a, b) => a.id.localeCompare(b.id))
  const picked: { id: string; lines: string[] }[] = []
  let left = n
  for (let i = logs.length - 1; i >= 0 && left > 0; i--) {
    const lines = logs[i].body.split('\n').filter((l) => /^\s*-\s/.test(l))
    const take = lines.slice(-left)
    picked.unshift({ id: logs[i].id, lines: take })
    left -= take.length
  }
  if (!picked.length) return ''
  return picked.map((p) => `## ${p.id}\n${p.lines.join('\n')}`).join('\n\n')
}

// ------------------------------------------------------------------ Fixed facts on NPC cards

export const FIXED_FACTS_HEADING = 'Fixed facts'
const FACTS_MAX = 900

/** The "## Fixed facts" section of a card's body, or null. */
export function fixedFacts(body: string): string | null {
  const m = /^#{2,3}\s+Fixed facts\s*$/im.exec(body)
  if (!m) return null
  const rest = body.slice(m.index + m[0].length)
  const next = /^#{1,3}\s/m.exec(rest)
  const text = (next ? rest.slice(0, next.index) : rest).trim()
  if (!text) return null
  return text.length > FACTS_MAX ? text.slice(0, FACTS_MAX).replace(/\s+\S*$/, '') + ' …' : text
}

const TITLES = new Set(
  'sergeant captain professor master mistress father mother brother sister lord lady old young the widow justice senator prior magistra magister corporal trooper lieutenant sir dame madam doctor brother-in-law uncle aunt little big saint st'.split(
    ' '
  )
)
const GENERIC = new Set('and his her their others men crew household family others the of in at council watch'.split(' '))

/** Names a card answers to: its front-matter aliases, the name before " and " or "(", and each proper word in it. */
export function cardAliases(card: Pick<NpcCard, 'name'> & { aliases?: string[]; exact?: boolean }): string[] {
  const out = new Set<string>()
  for (const a of card.aliases ?? []) if (a.trim().length >= 3) out.add(a.trim())
  const head = card.name.split(/\s+and\s+|\s*\(|,|\s+[-–—]\s+/)[0].trim()
  if (head.length >= 3) out.add(head)
  // Some cards answer only to their whole name and listed aliases ("The Grey Company" is not every "Company").
  if (card.exact) return [...out]
  // Each proper word of the name, but not the place after "of" ("Elowin of Brannoch" isn't everyone in Brannoch).
  for (const w of head.replace(/\s+of\s+.*$/i, '').split(/\s+/)) {
    const bare = w.replace(/["“”'’.]/g, '')
    if (bare.length >= 3 && /^[A-ZÀ-Ý]/.test(bare) && !TITLES.has(bare.toLowerCase()) && !GENERIC.has(bare.toLowerCase())) out.add(bare)
  }
  // A whole name that is only a title ("Sergeant") is no good on its own.
  for (const a of [...out]) if (TITLES.has(a.toLowerCase())) out.delete(a)
  return [...out]
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export interface FactCard {
  id: string
  name: string
  aliases?: string[]
  body: string
  status?: string
  /** Named only by the whole name and the aliases, never by single words of the name. */
  exact?: boolean
}

/** The cards named in a text (case-sensitive, whole words, so "kettle" the pot isn't Kettle). */
export function cardsNamedIn(cards: FactCard[], text: string, limit = 6): FactCard[] {
  if (!text) return []
  const found: { card: FactCard; at: number }[] = []
  for (const c of cards) {
    let best = -1
    for (const a of cardAliases(c)) {
      const m = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(a)}(?![\\p{L}\\p{N}])`, 'u').exec(text)
      if (m && (best < 0 || m.index < best)) best = m.index
    }
    if (best >= 0) found.push({ card: c, at: best })
  }
  return found.sort((a, b) => a.at - b.at).slice(0, limit).map((f) => f.card)
}

/**
 * Fixed facts for the GM with each prompt: for every person with a card named in the player's message or in what the
 * table just showed, that card's "Fixed facts" (or a pointer to the card when it has none). A name isn't repeated
 * within `repeatAfter` prompts of the same conversation; after a compaction everything may be repeated.
 */
export class FactHints {
  private sessions = new Map<string, { seen: Map<string, number>; count: number }>()

  constructor(
    private readonly repeatAfter = 10,
    private readonly budget = 2600
  ) {}

  /** The conversation that sent the latest prompt (tool calls don't say which one they come from). */
  current = ''

  forget(sessionId: string): void {
    this.sessions.delete(sessionId)
  }

  /** The GM has been shown this card's facts within the last `repeatAfter` prompts of the current conversation. */
  seenRecently(cardId: string): boolean {
    const s = this.sessions.get(this.current)
    const last = s?.seen.get(cardId)
    return !!s && last !== undefined && s.count - last < this.repeatAfter
  }

  /** Cards whose facts the GM was just shown some other way (the line check). Before any prompt, under "". */
  markSeen(ids: string[]): void {
    let s = this.sessions.get(this.current)
    if (!s) {
      s = { seen: new Map(), count: 0 }
      this.sessions.set(this.current, s)
    }
    for (const id of ids) s.seen.set(id, s.count)
  }

  forPrompt(cards: FactCard[], text: string, sessionId: string): string | null {
    if (!sessionId) return null
    this.current = sessionId
    if (!cards.length) return null
    let s = this.sessions.get(sessionId)
    if (!s) {
      s = { seen: new Map(), count: 0 }
      this.sessions.set(sessionId, s)
      if (this.sessions.size > 50) this.sessions.delete(this.sessions.keys().next().value as string)
    }
    s.count++
    const named = cardsNamedIn(cards, text).filter((c) => {
      const last = s!.seen.get(c.id)
      return last === undefined || s!.count - last >= this.repeatAfter
    })
    if (!named.length) return null
    const parts: string[] = []
    const pointers: string[] = []
    let used = 0
    for (const c of named) {
      const facts = fixedFacts(c.body)
      if (facts) {
        const block = `${c.name} (card ${c.id}${c.status && c.status !== 'alive' ? `, ${c.status}` : ''}):\n${facts}`
        if (used + block.length > this.budget) {
          pointers.push(c.id)
        } else {
          parts.push(block)
          used += block.length
        }
      } else pointers.push(c.id)
      s.seen.set(c.id, s.count)
    }
    const lines: string[] = []
    if (parts.length) lines.push(`Fixed facts (canon; check before you contradict them):\n${parts.join('\n')}`)
    if (pointers.length) lines.push(`Cards for people just named (read before saying anything about their past): ${pointers.join(', ')}.`)
    return lines.join('\n')
  }
}

// ------------------------------------------------------------------ the line check before narration is shown

/** One line the GM wants to show the player (a say). */
export interface SpokenLine {
  text: string
  speaker?: string
}

/** A word the campaign or its world says not to use, and what to say instead. */
export interface AvoidWord {
  word: string
  instead: string
}

/** Rows of any "Words to avoid" table ("| Don't say | Say instead | ... |") in a markdown text. */
export function avoidWords(markdown: string): AvoidWord[] {
  const out: AvoidWord[] = []
  let inside = false
  for (const raw of markdown.split(/\r?\n/)) {
    const h = /^#{1,4}\s+(.*)$/.exec(raw)
    if (h) {
      inside = /avoid/i.test(h[1])
      continue
    }
    if (!inside || !/^\s*\|/.test(raw)) continue
    const cells = raw.split('|').slice(1, -1).map((c) => c.trim())
    if (cells.length < 2 || /^:?-{2,}/.test(cells[0]) || /^don'?t say$/i.test(cells[0].replace(/[*’]/g, "'"))) continue
    const word = cells[0].replace(/\*\*/g, '').replace(/\([^)]*\)/g, '').replace(/["“”]/g, '').trim()
    if (word.length < 3 || word.length > 30 || word.split(/\s+/).length > 3 || /\.\.\.|…/.test(word)) continue
    out.push({ word, instead: cells[1].replace(/\*\*/g, '').trim().slice(0, 160) })
  }
  return out
}

function wordRe(w: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(w).replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`, 'iu')
}

/** Words that mark a line as talking about the past: an old quote, a time before, who was where. */
const PAST_CUE =
  /\b(?:last time|this time|that time|first time|remember(?:s|ed)?|ago|used to|back (?:in|at|on|when|then|home)|before the|since (?:the|day|we|you|i|he|she|they)|that (?:night|day|morning|evening|winter|summer|spring|autumn|year)|all (?:winter|summer|spring|autumn|year)|(?:you|i|he|she|they|we) (?:said|told|swore|promised|asked|gave|lost|wrote)|the day (?:you|we|i|he|she|they)|didn't at|never once|(?:years|months|weeks) (?:ago|back)|for years)\b/i
const CUE_WORDS = new Set(
  'last time this that first remember remembers remembered ago used back before since day night morning evening winter summer spring autumn year years said told swore promised asked gave lost wrote didn again once never them me my your now'.split(' ')
)

export function hasPastCue(text: string): boolean {
  return PAST_CUE.test(text.replace(/\bat once\b/gi, ''))
}

/** What to look up for a past detail about one person: a name they go by, other names in the line, and the
 * longest words of the sentence that talks about the past. */
export function pastQuery(card: Pick<FactCard, 'name' | 'aliases'>, text: string, ignore: string[] = []): string {
  const names = cardAliases(card)
  const name = names.find((n) => !/\s/.test(n)) ?? names[0] ?? card.name
  const skip = new Set([...names, ...ignore].flatMap((n) => queryTerms(n)))
  const ok = (w: string): boolean => !skip.has(w) && !CUE_WORDS.has(w) && !STOP.has(w) && !TITLES.has(w) && !/^\d+$/.test(w) && !/^i['’]/.test(w)
  const sentences = text.replace(/\bat once\b/gi, '').split(/(?<=[.!?])["”*]*\s+/)
  // The sentence that talks about the past (a weak "again" or "once" only if nothing better), and the two before it.
  const strong = sentences.findIndex((x) => hasPastCue(x.replace(/\b(?:again|once)\b/gi, '')))
  const at = strong >= 0 ? strong : Math.max(0, sentences.findIndex((x) => hasPastCue(x)))
  const near = sentences.slice(Math.max(0, at - 2), at + 1).join(' ')
  // Other names there (capitalised mid-sentence): "Talira", "Millfeld".
  const proper = [...near.matchAll(/(?<=[\p{L},;:]\s)([A-ZÀ-Ý][\p{L}'’-]{2,})/gu)].map((m) => fold(m[1]).replace(/['’]s$/, '')).filter(ok)
  const words = queryTerms(sentences[at] ?? text)
    .filter(ok)
    .sort((a, b) => b.length - a.length)
  return [name, ...[...new Set([...proper, ...words])].slice(0, 2)].join(' ')
}

function clip(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s
}

export const LINE_CHECK_HEADER =
  'NOT SHOWN YET. Continuity check: these lines name people or past events you have not checked in this turn, so nothing was played. Check each against what follows.'
export const LINE_CHECK_FOOTER =
  'If a line quotes or recalls something this does not cover, `recall` it in your own words first. Then send the line again: as it was if it agrees, corrected if it does not, and with any past detail you cannot find left out rather than invented. Lines already checked go straight through.'

/**
 * Holds a line of narration or speech before the player sees it, once, when it names someone whose facts the GM hasn't
 * been shown lately, talks about the past (then the record is searched for it), or uses a word the campaign avoids.
 * The GM is handed what was found and sends the line again, corrected if need be; checked lines go straight through.
 */
export class SpeechCheck {
  private turn = 0
  private pastChecked = new Map<string, { turn: number; queries: string[] }>()
  private flagged = new Set<string>()

  constructor(private readonly hints: FactHints) {}

  /** The player sent a message: past details are checked afresh. */
  newPrompt(): void {
    this.turn++
  }

  async check(
    lines: SpokenLine[],
    src: {
      cards: FactCard[]
      avoid: AvoidWord[]
      recall: (query: string) => Promise<string>
      ignore?: string[]
      /** A warm line about someone the party has bad blood with: what the record says, or null. */
      tone?: (line: string) => Promise<string | null>
      toneFooter?: string
    }
  ): Promise<string | null> {
    const notes: string[] = []
    const shown: string[] = []
    let toned = false
    for (const [i, l] of lines.entries()) {
      const full = l.speaker ? `${l.speaker}: ${l.text}` : l.text
      const out: string[] = []
      if (!this.flagged.has(full)) {
        const bad = src.avoid.filter((a) => wordRe(a.word).test(full))
        if (bad.length) {
          for (const a of bad) out.push(`Words to avoid: "${a.word}". Instead: ${a.instead}`)
          this.flagged.add(full)
          if (this.flagged.size > 500) this.flagged.delete(this.flagged.values().next().value as string)
        }
      }
      const named = cardsNamedIn(src.cards, full, 4)
      for (const c of named) {
        if (shown.includes(c.id) || this.hints.seenRecently(c.id)) continue
        const facts = fixedFacts(c.body)
        out.push(
          facts
            ? `${c.name} (card ${c.id}${c.status && c.status !== 'alive' ? `, ${c.status}` : ''}), Fixed facts:\n${facts}`
            : `${c.name} (card ${c.id}) has no Fixed facts yet. The card begins:\n${clip(c.body.trim(), 700)}`
        )
        shown.push(c.id)
      }
      if (hasPastCue(l.text)) {
        for (const c of named.slice(0, 2)) {
          const q = pastQuery(c, l.text, src.ignore)
          const done = this.pastChecked.get(c.id)
          const asked = done?.turn === this.turn ? done.queries : []
          if (asked.includes(q) || asked.length >= 3) continue
          this.pastChecked.set(c.id, { turn: this.turn, queries: [...asked, q] })
          const found = await src.recall(q)
          if (found) out.push(`The record on "${q}":\n${found}`)
        }
      }
      const tone = src.tone ? await src.tone(full).catch(() => null) : null
      if (tone) {
        out.push(`Tone: ${tone}`)
        toned = true
      }
      if (out.length) notes.push(`Line ${i + 1}: "${clip(full, 200)}"\n${out.join('\n')}`)
    }
    this.hints.markSeen(shown)
    if (!notes.length) return null
    return [LINE_CHECK_HEADER, ...notes, ...(toned && src.toneFooter ? [src.toneFooter] : []), LINE_CHECK_FOOTER].join('\n\n')
  }
}

// ------------------------------------------------------------------ session digests before a hand-over

export const DIGEST_PREFIX = 'digest-'
export const DIGEST_GROUP = 'Session digests'

/** True if a session digest tab (journal/digest-*.md) was written at or after `since` (ms). */
export async function digestWrittenSince(campaignDir: string, since: number): Promise<boolean> {
  let names: string[]
  try {
    names = await fs.readdir(path.join(campaignDir, 'journal'))
  } catch {
    return false
  }
  for (const n of names) {
    if (!n.startsWith(DIGEST_PREFIX) || !n.endsWith('.md')) continue
    try {
      const st = await fs.stat(path.join(campaignDir, 'journal', n))
      if (st.mtimeMs >= since) return true
    } catch {
      /* gone */
    }
  }
  return false
}

/** The answer to finish_handover when a digest is missing. */
export const DIGEST_MISSING =
  'Not yet: no session digest was written in this conversation. Write it now (write_journal_tab, id "digest-s<session number>" ' +
  'or "digest-<date>", group "Session digests"; see "Sessions and hand-over" in your instructions), update any Fixed facts ' +
  'and the "Continuity" tab that changed, then call finish_handover again. If nothing worth a digest happened, call ' +
  'finish_handover with force: true.'

/** Did this conversation play enough to need a digest? (a handful of GM lines on the table log since it started) */
export function needsDigest(lines: { time: string; who: string }[], since: number, min = 5): boolean {
  let n = 0
  for (const l of lines) if (l.who === 'gm' && Date.parse(l.time) >= since && ++n >= min) return true
  return false
}
