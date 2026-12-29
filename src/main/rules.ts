import { promises as fs } from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { exists, readText } from './fileStore'
import type { RulesLookup, SpellInfo } from '../shared/rules'
import { pricesFromRules, weightsFromRules } from '../shared/loot'
import { buildPool, type MagicItem } from '../shared/magicItems'
import { RARITY_ORDER, SIZE_ORDER, facetsOf, groupsFor, type RulesFamily, type RulesInfo, type RulesBrowseQuery, type RulesBrowseResult, type RulesFacets, type RulesRow } from '../shared/rulesFacets'


/** "151-151" reads as "151". */
function pages(p: string | number | undefined): string {
  const v = String(p ?? '?')
  const m = /^(\d+)\s*-\s*(\d+)$/.exec(v)
  return m && m[1] === m[2] ? m[1] : v
}

export type { RulesLookup, SpellInfo }

/** One entry of the rules library index (index/entries.jsonl). */
export interface RulesEntry {
  name: string
  kind: string
  book: string
  pdfPage?: number
  pdfPages?: string
  /** Full SRD text, relative to the library folder (srd/...). */
  path?: string | null
  /** For book entries that are also in the SRD. */
  srd?: string | null
  summary?: string
  chapter?: string
  locator?: string
  /** 2e library fields (Rules\\pf2e): level as printed ("3", "8+", "–1"), traits, rarity and more. */
  level?: string | number
  traits?: string[]
  rarity?: string
  traditions?: string[]
  actions?: string
  featType?: string
  legacy?: boolean
  /** Setting text that is the publisher's reserved material: summary and page only. */
  reserved?: boolean
}

/** How rules_page runs the library's own rules.js (the app's built-in Node by default). */
export interface PageRunner {
  node: string
  env: Record<string, string>
}

export class RulesError extends Error {}

const whereOf = (e: RulesEntry): string =>
  e.path ? e.path : `${e.book} ${e.locator === 'line' ? 'lines ' : 'p.'}${pages(e.pdfPages ?? e.pdfPage)}${e.srd ? ` (SRD text: ${e.srd})` : ''}`

const norm = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const MAX_TEXT = 40000

/**
 * the player's rules library (Documents\Solo Tabletop\Rules), read-only. The app reads only the index
 * and the SRD Markdown files in srd/; it never opens the PDFs.
 */
export class RulesLibrary {
  private entries: RulesEntry[] | null = null
  private facets: RulesFacets[] = []
  /** SRD files that a book entry already points at (so the SRD entry is a repeat). */
  private covered = new Set<string>()
  /** Real paths of the folders full texts may be read from (srd/ for 5e, text/ for 2e). */
  private textRoots = new Map<string, string>()
  private weights: Map<string, number> | null = null
  private prices: Map<string, number> | null = null
  private pool: MagicItem[] | null = null
  runner: PageRunner = {
    node: process.execPath,
    env: { ELECTRON_RUN_AS_NODE: '1', ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}), ...(process.env.PATH ? { PATH: process.env.PATH } : {}) }
  }

  private constructor(
    readonly root: string,
    readonly family: RulesFamily
  ) {}

  /** A library folder, or null when it has no index. `family` says how to read its entries. */
  static async open(root: string | undefined | null, family: RulesFamily = 'dnd5e'): Promise<RulesLibrary | null> {
    if (!root) return null
    if (!(await exists(path.join(root, 'index', 'entries.jsonl')))) return null
    return new RulesLibrary(path.resolve(root), family)
  }

  info(): RulesInfo {
    return { family: this.family, groups: groupsFor(this.family).map((g) => ({ id: g.id, label: g.label })) }
  }

  private async load(): Promise<RulesEntry[]> {
    if (this.entries) return this.entries
    const text = await readText(path.join(this.root, 'index', 'entries.jsonl'))
    const out: RulesEntry[] = []
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue
      try {
        const e = JSON.parse(line) as RulesEntry
        if (e && typeof e.name === 'string' && typeof e.kind === 'string') out.push(e)
      } catch {
        // skip a damaged line
      }
    }
    this.entries = out
    this.facets = out.map((e) => facetsOf(e, this.family))
    this.covered = new Set(out.filter((e) => e.book !== 'SRD' && e.srd).map((e) => e.srd as string))
    return out
  }

  /** List entries of one group with filters, sorted; with a query, best matches first unless a sort is given. */
  async browse(q: RulesBrowseQuery): Promise<RulesBrowseResult> {
    const all = await this.load()
    const groups = groupsFor(this.family)
    const group = groups.find((g) => g.id === (q.group ?? 'all')) ?? groups[groups.length - 1]
    const words = q.query ? norm(q.query).split(' ').filter(Boolean) : []
    const books = new Set<string>()
    const hits: { i: number; score: number }[] = []
    for (let i = 0; i < all.length; i++) {
      const e = all[i]
      if (group.kinds && !group.kinds.includes(e.kind)) continue
      if (!q.repeats && e.book === 'SRD' && e.path && this.covered.has(e.path)) continue
      books.add(e.book)
      if (q.book && e.book !== q.book) continue
      const f = this.facets[i]
      if (q.level !== undefined && f.level !== q.level) continue
      if (q.school && f.school !== q.school) continue
      if (q.className && !(f.classes?.includes(q.className) || f.parentClass === q.className)) continue
      if (q.crMin !== undefined && !(f.cr !== undefined && f.cr >= q.crMin)) continue
      if (q.crMax !== undefined && !(f.cr !== undefined && f.cr <= q.crMax)) continue
      if (q.size && f.size !== q.size) continue
      if (q.type && f.type !== q.type) continue
      if (q.rarity && f.rarity !== q.rarity) continue
      if (q.category && f.category !== q.category) continue
      if (q.attunement !== undefined && !!f.attunement !== q.attunement) continue
      if (q.featCategory && f.featCategory !== q.featCategory) continue
      // 2e: legacy (Core Rulebook) entries only when asked for; Remaster books win.
      if (f.legacy && !q.legacy && q.book !== e.book) continue
      if (q.levelMin !== undefined && !(f.level !== undefined && f.level >= q.levelMin)) continue
      if (q.levelMax !== undefined && !(f.level !== undefined && f.level <= q.levelMax)) continue
      if (q.trait && !f.traits?.some((t) => t.toLowerCase() === q.trait!.toLowerCase())) continue
      if (q.tradition && !f.traditions?.includes(q.tradition)) continue
      let score = 0
      if (words.length) {
        const name = norm(e.name)
        const hay = `${name} ${norm(e.summary ?? '')} ${norm(e.chapter ?? '')}`
        if (!words.every((w) => hay.includes(w))) continue
        const whole = words.join(' ')
        score = (name === whole ? 100 : name.startsWith(whole) ? 60 : name.includes(whole) ? 40 : 0) + words.reduce((n, w) => n + (name.includes(w) ? 10 : 3), 0)
        if (e.book === 'SRD') score += 1
      }
      hits.push({ i, score })
    }
    const key = (i: number): string | number | undefined => {
      const e = all[i]
      const f = this.facets[i]
      switch (q.sort) {
        case 'book':
          return e.book
        case 'kind':
          return e.kind
        case 'level':
          return f.level
        case 'school':
          return f.school
        case 'cr':
          return f.cr
        case 'size':
          return f.size ? SIZE_ORDER[f.size] : undefined
        case 'type':
          return f.type
        case 'rarity':
          return f.rarity ? RARITY_ORDER[f.rarity] : undefined
        case 'category':
          return f.category ?? f.featCategory
        case 'class':
          return f.parentClass ?? f.classes?.[0]
        default:
          return norm(e.name)
      }
    }
    const dir = q.desc ? -1 : 1
    const names = new Map<number, string>()
    const nameOf = (i: number): string => {
      let n = names.get(i)
      if (n === undefined) names.set(i, (n = norm(all[i].name)))
      return n
    }
    hits.sort((a, b) => {
      if (words.length && !q.sort && b.score !== a.score) return b.score - a.score
      const ka = key(a.i)
      const kb = key(b.i)
      // Entries without the value go last either way.
      if (ka === undefined && kb !== undefined) return 1
      if (kb === undefined && ka !== undefined) return -1
      if (ka !== undefined && kb !== undefined && ka !== kb) return (ka < kb ? -1 : 1) * dir
      const na = nameOf(a.i)
      const nb = nameOf(b.i)
      return na < nb ? -1 : na > nb ? 1 : all[a.i].book.localeCompare(all[b.i].book)
    })
    const offset = Math.max(0, q.offset ?? 0)
    const limit = Math.min(500, Math.max(1, q.limit ?? 200))
    const rows: RulesRow[] = hits.slice(offset, offset + limit).map(({ i }) => {
      const e = all[i]
      const sum = e.summary ?? ''
      return { id: i, name: e.name, kind: e.kind, book: e.book, where: whereOf(e), summary: sum.length > 260 ? `${sum.slice(0, 257)}…` : sum, ...this.facets[i] }
    })
    return { total: hits.length, rows, books: [...books].sort((a, b) => (a === 'SRD' ? -1 : b === 'SRD' ? 1 : a.localeCompare(b))) }
  }

  /** One entry by its number in the index, with its SRD text when there is one. */
  async entry(id: number): Promise<RulesLookup | null> {
    const all = await this.load()
    const e = Number.isInteger(id) ? all[id] : undefined
    if (!e) return null
    const file = e.path ?? e.srd ?? null
    const text = file ? await this.readSrd(file) : null
    return {
      name: e.name,
      kind: e.kind,
      book: e.book,
      ...(text ? { text } : {}),
      ...(text && file?.startsWith('srd/') ? { srd: true as const } : {}),
      ...(e.summary ? { summary: e.summary } : {}),
      ...(e.book !== 'SRD' && (e.pdfPages || e.pdfPage) ? { page: `${e.book} ${e.locator === 'line' ? 'lines ' : 'p.'}${pages(e.pdfPages ?? e.pdfPage)}` } : {})
    }
  }

  /** Book codes the library's rules.js knows (tools/books.json). */
  async bookCodes(): Promise<Record<string, string>> {
    try {
      const b = JSON.parse(await readText(path.join(this.root, 'tools', 'books.json'))) as Record<string, { title?: string }>
      return Object.fromEntries(Object.entries(b).map(([k, v]) => [k.toUpperCase(), v?.title ?? k]))
    } catch {
      return {}
    }
  }

  /**
   * Plain text of one or two pages of one of the player's books, from the library's own `tools/rules.js page`.
   * Book and pages are checked first; the output is capped.
   */
  async page(book: string, pages: string): Promise<string> {
    const code = book.trim().toUpperCase()
    const codes = await this.bookCodes()
    if (!/^[A-Z][A-Z0-9]{1,4}$/.test(code) || !codes[code]) throw new RulesError(`Unknown book "${book}". Books: ${Object.keys(codes).join(', ') || 'none found'}.`)
    const range = pages.trim()
    if (!/^\d{1,6}(-\d{1,6})?$/.test(range)) throw new RulesError('pages must be a page number like "212" or a range like "212-213".')
    const script = path.join(this.root, 'tools', 'rules.js')
    if (!(await exists(script))) throw new RulesError("The rules library has no tools/rules.js, so pages can't be read.")
    const out = await new Promise<string>((resolve, reject) => {
      execFile(
        this.runner.node,
        [script, 'page', code, range],
        { cwd: path.dirname(script), env: this.runner.env, timeout: 60000, maxBuffer: 8 * 1024 * 1024, windowsHide: true },
        (err, stdout, stderr) => {
          if (err && !stdout) reject(new RulesError(`Reading the page failed: ${String(stderr || err.message).trim().slice(0, 300)}`))
          else resolve(String(stdout))
        }
      )
    })
    const text = out.trim() || 'That page has no text.'
    return text.length > 24000 ? `${text.slice(0, 24000)}\n\n…(cut short)` : text
  }

  /** Every entry of the index (read-only; 2e's level-up wizard lists feats and spells from it). */
  async all(): Promise<readonly RulesEntry[]> {
    return this.load()
  }

  /** Search the index, best matches first (the same scoring as the library's own find command). */
  async find(query: string, opts: { kind?: string; limit?: number } = {}): Promise<RulesEntry[]> {
    const q = norm(query)
    if (!q) return []
    const words = q.split(' ')
    const scored: [number, RulesEntry][] = []
    for (const e of await this.load()) {
      if (opts.kind && e.kind !== opts.kind) continue
      const name = norm(e.name)
      const hay = `${name} ${norm(e.summary ?? '')} ${norm(e.chapter ?? '')}`
      let s = 0
      if (name === q) s += 100
      else if (name.startsWith(q)) s += 60
      else if (name.includes(q)) s += 40
      for (const w of words) s += name.includes(w) ? 10 : hay.includes(w) ? 3 : 0
      if (!words.every((w) => hay.includes(w))) s -= 20
      if (s <= 0) continue
      if (e.book === 'SRD') s += 5
      scored.push([s, e])
    }
    scored.sort((a, b) => b[0] - a[0])
    return scored.slice(0, opts.limit ?? 10).map((x) => x[1])
  }

  /**
   * Read one full-text file. Only Markdown files inside the library's srd folder (5e) or text folder (2e)
   * are allowed.
   */
  async readSrd(rel: string): Promise<string | null> {
    if (!rel || rel.length > 300 || !/\.md$/i.test(rel) || path.isAbsolute(rel)) return null
    const parts = rel.replace(/\\/g, '/').split('/')
    const top = parts[0]
    if ((top !== 'srd' && top !== 'text') || parts.some((p) => p === '..' || p === '' || p === '.')) return null
    let base = this.textRoots.get(top)
    if (!base) {
      try {
        base = await fs.realpath(path.join(this.root, top))
        this.textRoots.set(top, base)
      } catch {
        return null
      }
    }
    try {
      const real = await fs.realpath(path.join(this.root, ...parts))
      const inside = path.relative(base, real)
      if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) return null
      const text = await readText(real)
      return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n\n…(cut short)` : text
    } catch {
      return null
    }
  }

  /** Item weights from the SRD equipment pages (read once). */
  async itemWeights(): Promise<Map<string, number>> {
    return (this.weights ??= await this.fromEquipment(weightsFromRules))
  }

  /** What equipment costs new, each, in copper (read once). */
  async itemPrices(): Promise<Map<string, number>> {
    return (this.prices ??= await this.fromEquipment(pricesFromRules))
  }

  private async fromEquipment(read: (md: string, into: Map<string, number>) => unknown): Promise<Map<string, number>> {
    const out = new Map<string, number>()
    const dir = path.join(this.root, 'srd', 'equipment')
    const names = await fs.readdir(dir).catch(() => [] as string[])
    for (const n of names.sort()) {
      if (!n.toLowerCase().endsWith('.md')) continue
      const text = await this.readSrd(`srd/equipment/${n}`)
      if (text) read(text, out)
    }
    return out
  }

  /** Every magic item in the index, once each, for magic item draws (read once). */
  async magicItems(): Promise<MagicItem[]> {
    if (!this.pool) this.pool = buildPool(await this.load())
    return this.pool
  }

  /** The best entry for a name, with its SRD text when there is one. */
  async lookup(name: string, kind?: string): Promise<RulesLookup | null> {
    const hits = await this.find(name, { kind, limit: 10 })
    const n = norm(name)
    const exact = hits.filter((h) => norm(h.name) === n)
    const pick = exact.find((h) => h.book === 'SRD') ?? exact.find((h) => h.srd) ?? exact[0] ?? hits[0]
    if (!pick) return null
    const file = pick.path ?? pick.srd ?? null
    const text = file ? await this.readSrd(file) : null
    return {
      name: pick.name,
      kind: pick.kind,
      book: pick.book,
      ...(text ? { text } : {}),
      ...(pick.summary ? { summary: pick.summary } : {}),
      ...(pick.book !== 'SRD' && (pick.pdfPages || pick.pdfPage) ? { page: `${pick.book} p.${pages(pick.pdfPages ?? pick.pdfPage)}` } : {})
    }
  }

  /** Spell details, from the SRD file's header when there is one, else from the index summary. */
  async spellInfo(name: string): Promise<SpellInfo | null> {
    const hits = await this.find(name, { kind: 'spell', limit: 5 })
    const n = norm(name)
    const pick = hits.find((h) => norm(h.name) === n && h.book === 'SRD') ?? hits.find((h) => norm(h.name) === n) ?? null
    if (!pick) return null
    const file = pick.path ?? pick.srd ?? null
    const text = file ? await this.readSrd(file) : null
    if (text) {
      const field = (label: string): string | undefined => new RegExp(`^- \\*\\*${label}:\\*\\*\\s*(.+)$`, 'mi').exec(text)?.[1].trim()
      const levelText = field('Level') ?? ''
      const level = /cantrip/i.test(levelText) ? 0 : Number(/\d/.exec(levelText)?.[0] ?? 0)
      const duration = field('Duration')
      const castingTime = field('Casting Time')
      return {
        name: pick.name,
        level,
        school: field('School'),
        castingTime,
        range: field('Range'),
        components: field('Components'),
        duration,
        concentration: /concentration/i.test(duration ?? ''),
        ritual: /ritual/i.test(castingTime ?? ''),
        book: pick.book
      }
    }
    const s = pick.summary ?? ''
    const lv = /^L(\d)\b/.exec(s)
    return {
      name: pick.name,
      level: /^cantrip/i.test(s) ? 0 : lv ? Number(lv[1]) : 0,
      concentration: /\bconc\b|concentration/i.test(s),
      ritual: /ritual/i.test(s),
      book: pick.book
    }
  }
}
