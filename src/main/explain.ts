import type { NpcCard, JournalTab } from '../shared/notes'
import { isShown } from '../shared/sheet'
import {
  EXPLAIN_MAX_ENTRIES,
  bareWord,
  capitalised,
  cardMetaLine,
  keyWords,
  mentionLine,
  nameScore,
  namePhrases,
  normName,
  summaryLines,
  type ExplainEntry,
  type ExplainRequest,
  type Explanation
} from '../shared/explain'
import type { RulesEntry } from './rules'
import type { Table } from './table'
import type { WorldLibrary } from './world'

// Double-click a word in the narration: what the table already knows about it, from what the player has already been
// shown. Revealed NPC cards, the PC and companion sheets, places on unlocked maps, the linked world's lore
// (never a "GM only" file), the journal and the rules library. Nothing from gm-secrets/, hidden cards, hidden
// places or locked maps ever goes into an answer.

export interface ExplainPlace {
  name: string
  note?: string
  mark?: string
  /** The map it is on. */
  map: string
  /** A lore section about it (read with secret: false only). */
  lore?: string
}

export interface ExplainSheet {
  id: string
  name: string
  kind: 'pc' | 'companion'
  subtitle?: string
}

/** What the explanation may read. Every list holds only what the player may see. */
export interface ExplainSources {
  cards(): NpcCard[]
  sheets(): ExplainSheet[]
  places(): ExplainPlace[]
  journal(): JournalTab[]
  world: Pick<WorldLibrary, 'search' | 'read' | 'refresh'> | null
  rules: { find(q: string, o?: { limit?: number }): Promise<RulesEntry[]>; readSrd(rel: string): Promise<string | null> } | null
}

/** The open campaign's sources, filtered to what the window may show. */
export function tableSources(table: Table, world: WorldLibrary | null, rules: ExplainSources['rules']): ExplainSources {
  return {
    cards: () => table.notes.view().npcs.filter((c) => c.revealed),
    sheets: () =>
      table.sheets
        .list()
        .filter((s) => (s.kind === 'pc' || s.kind === 'companion') && isShown(s))
        .map((s) => ({ id: s.id, name: s.name, kind: s.kind as 'pc' | 'companion', ...(s.subtitle ? { subtitle: s.subtitle } : {}) })),
    places: () =>
      table.maps
        .entries()
        .filter(([, m]) => m.revealed)
        .flatMap(([, m]) =>
          m.places
            .filter((p) => !p.hidden)
            .map((p) => ({ name: p.name, map: m.name, ...(p.note ? { note: p.note } : {}), ...(p.mark ? { mark: p.mark } : {}), ...(p.lore ? { lore: p.lore } : {}) }))
        ),
    journal: () => table.notes.view().journal,
    world,
    rules
  }
}

const MIN_SCORE = 50

function cardEntry(c: NpcCard): ExplainEntry {
  const meta = [c.tags.join(', '), c.faction, c.location ? `last seen: ${c.location}` : '', c.status && c.status !== 'alive' ? c.status : '', c.attitude ?? '']
    .filter(Boolean)
    .join(' · ')
  const header = cardMetaLine(c.body)
  const lines = summaryLines(c.body, { total: 900, skip: header ? new RegExp(`^${header.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) : undefined })
  return {
    kind: 'person',
    title: c.name,
    ...(meta || header ? { meta: meta || header! } : {}),
    lines: lines.length ? lines : ['(The card has no description yet.)'],
    source: 'NPC card',
    open: { to: 'npc', ref: c.id }
  }
}

async function loreEntries(src: ExplainSources, phrases: string[], exact: boolean): Promise<ExplainEntry[]> {
  const w = src.world
  if (!w) return []
  await w.refresh().catch(() => undefined)
  const out: ExplainEntry[] = []
  const seen = new Set<string>()
  // A section about it: a heading that names it.
  for (const p of phrases) {
    if (!keyWords(p).length) continue
    for (const h of w.search(p, { limit: 8, secret: false })) {
      if (h.secret || seen.has(h.id)) continue
      const title = h.title.split(/\s+[—–]\s+/)[0]
      if (nameScore([p], [title, ...title.split(/\s*(?:,|;| and |&|\()\s*/).map((t) => t.replace(/\)$/, ''))], exact) < MIN_SCORE) continue
      const r = w.read(h.id, { secret: false })
      if (!r || r.secret) continue
      seen.add(h.id)
      const lines = summaryLines(r.text, { total: 700 })
      if (!lines.length) continue
      out.push({ kind: 'lore', title: r.title, lines, source: `Lore${r.trail.length ? `: ${r.trail[0]}` : ''}`, open: { to: 'lore', ref: r.id } })
      if (out.length >= 2) return out
    }
    if (out.length) return out
  }
  // Else a line that mentions it (an A-to-Z entry, a sentence in a place's description).
  const p = phrases[0]
  if (exact || !p || !keyWords(p).length) return out
  for (const h of w.search(p, { limit: 6, secret: false })) {
    if (h.secret || seen.has(h.id)) continue
    const r = w.read(h.id, { secret: false })
    if (!r || r.secret) continue
    const line = mentionLine(r.text, p)
    if (!line) continue
    out.push({ kind: 'lore', title: r.title, lines: [line], source: `Lore${r.trail.length ? `: ${r.trail[0]}` : ''}`, open: { to: 'lore', ref: r.id } })
    break
  }
  return out
}

function journalEntry(src: ExplainSources, phrase: string, line: string): ExplainEntry | null {
  if (!keyWords(phrase).length) return null
  const np = normName(phrase)
  const tabs = src.journal()
  // The player's own pages first, then the newest session logs.
  const order = [...tabs.filter((t) => !t.sessionLog), ...tabs.filter((t) => t.sessionLog).sort((a, b) => b.id.localeCompare(a.id))]
  for (const t of order) {
    if (!` ${normName(t.body)} `.includes(` ${np} `)) continue
    const hit = mentionLine(t.body, phrase, line)
    if (!hit) continue
    return { kind: 'journal', title: t.title, lines: [hit], source: t.sessionLog ? 'Session log' : 'Journal', open: { to: 'journal', ref: t.id } }
  }
  return null
}

async function rulesEntry(src: ExplainSources, phrases: string[]): Promise<ExplainEntry | null> {
  const rules = src.rules
  if (!rules) return null
  for (const p of phrases) {
    const np = normName(p)
    if (np.length < 3) continue
    let hits: RulesEntry[] = []
    try {
      hits = await rules.find(p, { limit: 10 })
    } catch {
      return null
    }
    const exact = hits.filter((h) => normName(h.name) === np)
    const pick = exact.find((h) => h.book === 'SRD') ?? exact.find((h) => h.srd) ?? exact[0]
    if (!pick) continue
    const file = pick.reserved ? null : (pick.path ?? pick.srd ?? null)
    const text = file ? await rules.readSrd(file).catch(() => null) : null
    const lines = text ? summaryLines(text, { total: 700 }) : pick.summary ? [pick.summary] : []
    if (!lines.length) continue
    return {
      kind: 'rules',
      title: pick.name,
      meta: `${pick.kind}${pick.book ? ` · ${pick.book}` : ''}`,
      lines,
      source: 'Rules',
      open: { to: 'rules', ref: pick.name, kind: pick.kind }
    }
  }
  return null
}

/** What the table knows about a word the player double-clicked in the narration. */
export async function explainWord(src: ExplainSources, req: ExplainRequest): Promise<Explanation> {
  const phrases = namePhrases(req)
  const word = phrases[phrases.length - 1] ?? req.word.trim()
  const entries: ExplainEntry[] = []
  if (!phrases.length) return { word, phrase: word, entries }
  let phrase = word
  let best = 0
  // A plain lower-case word ("river") only matches a name that is exactly that word.
  const exact = !capitalised(bareWord(req.word))
  const note = (s: number, name: string): void => {
    if (s > best) {
      best = s
      phrase = name
    }
  }

  // People the player has met: revealed cards, then the party's sheets.
  const cards = src
    .cards()
    .map((c) => ({ c, s: nameScore(phrases, [c.name, ...(c.aliases ?? [])], exact) }))
    .filter((x) => x.s >= MIN_SCORE)
    .sort((a, b) => b.s - a.s)
  const top = cards[0]?.s ?? 0
  for (const { c, s } of cards.filter((x) => x.s >= top - 5).slice(0, 3)) {
    entries.push(cardEntry(c))
    note(s, c.name)
  }
  const cardNames = new Set(entries.map((e) => normName(e.title)))
  for (const sh of src.sheets()) {
    const s = nameScore(phrases, [sh.name], exact)
    if (s < MIN_SCORE || cardNames.has(normName(sh.name))) continue
    entries.push({
      kind: 'character',
      title: sh.name,
      meta: sh.kind === 'pc' ? 'Your character' : 'Companion',
      lines: sh.subtitle ? [sh.subtitle] : [],
      source: 'Character sheet',
      open: { to: 'sheet', ref: sh.id }
    })
    note(s, sh.name)
  }

  // Places on the maps the player has unlocked.
  const placeHits = src
    .places()
    .map((p) => ({ p, s: nameScore(phrases, [p.name], exact) }))
    .filter((x) => x.s >= MIN_SCORE)
    .sort((a, b) => b.s - a.s)
    .slice(0, 2)
  for (const { p, s } of placeHits) {
    const lines: string[] = []
    if (p.note) lines.push(p.note)
    let open: ExplainEntry['open']
    if (p.lore && src.world) {
      const r = src.world.read(p.lore, { secret: false })
      if (r && !r.secret) {
        lines.push(...summaryLines(r.text, { total: 500 }))
        open = { to: 'lore', ref: r.id }
      }
    }
    entries.push({
      kind: 'place',
      title: p.name,
      meta: [p.mark ? p.mark[0].toUpperCase() + p.mark.slice(1) : '', `on the ${p.map} map`].filter(Boolean).join(' · '),
      lines,
      source: 'Map',
      ...(open ? { open } : {})
    })
    note(s, p.name)
  }

  // The world's lore. With a name found, look for that name; else for what the player clicked.
  const lorePhrases = (best ? [phrase, ...phrases.filter((p) => p !== phrase)] : phrases).slice(0, 4)
  for (const e of await loreEntries(src, lorePhrases, exact && !best)) if (!entries.some((x) => x.open?.ref === e.open?.ref && x.open?.to === 'lore')) entries.push(e)

  // A mention in the journal, when nothing else says much.
  if (entries.length < 2 && !exact) {
    const j = journalEntry(src, best ? phrase : phrases[0], req.line)
    if (j) entries.push(j)
  }

  // A rules term (a condition, spell, monster): last, and only on an exact name.
  if (entries.length < EXPLAIN_MAX_ENTRIES) {
    const r = await rulesEntry(src, phrases)
    if (r) entries.push(r)
  }

  if (!best) {
    const firstLore = entries.find((e) => e.kind === 'lore' || e.kind === 'rules')
    if (firstLore) phrase = phrases.find((p) => normName(firstLore.title).includes(normName(p))) ?? word
  }
  return { word, phrase, entries: entries.slice(0, EXPLAIN_MAX_ENTRIES) }
}
