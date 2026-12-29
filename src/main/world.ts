import { promises as fs } from 'node:fs'
import path from 'node:path'
import { readText } from './fileStore'
import { ConvertError, docxToMarkdown, pdfToMarkdown } from './docx'
import {
  LORE_EXTS,
  PICTURE_EXTS,
  WORLD_MAP_SUFFIX,
  commonPrefix,
  countWords,
  excerpt,
  headingNames,
  isSecretPath,
  looksProper,
  queryWords,
  markdownHeadings,
  nameRegex,
  niceTitle,
  normWords,
  scoreSection,
  slug,
  textHeadings,
  type LoreDocInfo,
  type LoreHeading,
  type LoreHit,
  type LoreRead,
  type LoreSectionInfo,
  type LoreTocEntry
} from '../shared/world'
import { isTablesPath } from '../shared/randomTables'

/**
 * One of the player's worlds (Documents\Solo Tabletop\Worlds\<name>): every lore file in it, split into sections by
 * its headings, kept up to date as files change. Read-only: the app never writes into a world folder.
 */

export class WorldError extends Error {}

const LIMITS = { files: 600, depth: 8, fileBytes: 160 * 1024 * 1024, textChars: 8_000_000 }
const READ_MAX = 30000

interface Section extends LoreSectionInfo {
  /** Offsets in the document text: heading line, body start, end of its own text, end with sub-sections. */
  at: number
  body: number
  ownEnd: number
  end: number
  /** Index in the document's section list. */
  index: number
}

interface Doc extends LoreDocInfo {
  text: string
  list: Section[]
  mtimeMs: number
  size: number
}

interface FileStat {
  rel: string
  full: string
  mtimeMs: number
  size: number
}

const lower = (s: string): string => s.toLowerCase()

/** Every file under root (no links followed, no hidden or temp files), as forward-slash paths. */
async function walk(root: string): Promise<FileStat[]> {
  const out: FileStat[] = []
  const go = async (dir: string, rel: string, depth: number): Promise<void> => {
    if (depth > LIMITS.depth || out.length >= LIMITS.files) return
    let entries: import('node:fs').Dirent[]
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    entries.sort((a, b) => a.name.localeCompare(b.name))
    for (const e of entries) {
      if (out.length >= LIMITS.files) return
      if (e.name.startsWith('.') || e.name.startsWith('~$') || e.name.endsWith('.tmp')) continue
      const full = path.join(dir, e.name)
      const r = rel ? `${rel}/${e.name}` : e.name
      if (e.isSymbolicLink()) continue
      if (e.isDirectory()) await go(full, r, depth + 1)
      else if (e.isFile()) {
        try {
          const st = await fs.lstat(full)
          out.push({ rel: r, full, mtimeMs: st.mtimeMs, size: st.size })
        } catch {
          // gone already
        }
      }
    }
  }
  await go(root, '', 0)
  return out
}

function extOf(rel: string): string {
  return lower(path.extname(rel))
}

function isLore(rel: string): boolean {
  return (LORE_EXTS as readonly string[]).includes(extOf(rel)) && !lower(rel).endsWith(WORLD_MAP_SUFFIX) && !isTablesPath(rel)
}

export function isPicture(rel: string): boolean {
  return (PICTURE_EXTS as readonly string[]).includes(extOf(rel))
}

/** "Norhaven Chronicles - Greenmoor.md" → "Norhaven Chronicles - Greenmoor" */
const baseName = (rel: string): string => path.basename(rel).replace(/\.[^.]+$/, '')

export class WorldLibrary {
  private docs = new Map<string, Doc>()
  private files: FileStat[] = []
  private names: { name: string; re: RegExp; ids: string[] }[] = []
  private byId = new Map<string, Section>()
  private refreshing: Promise<void> | null = null
  private lastScan = 0
  /** Milliseconds between checks for changed files (0: check on every call). */
  scanEvery = 1500

  private constructor(
    readonly root: string,
    readonly name: string
  ) {}

  /** The world folder <worldsDir>/<name>, or null if it isn't there. */
  static async open(worldsDir: string | null | undefined, name: string | null | undefined): Promise<WorldLibrary | null> {
    if (!worldsDir || !name || /[\\/]|^\.\.?$/.test(name)) return null
    const root = path.join(worldsDir, name)
    try {
      if (!(await fs.stat(root)).isDirectory()) return null
    } catch {
      return null
    }
    const w = new WorldLibrary(path.resolve(root), name)
    await w.refresh(true)
    return w
  }

  /** The world folders in the Worlds folder. */
  static async list(worldsDir: string | null | undefined): Promise<string[]> {
    if (!worldsDir) return []
    try {
      return (await fs.readdir(worldsDir, { withFileTypes: true }))
        .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
        .map((e) => e.name)
        .sort((a, b) => a.localeCompare(b))
    } catch {
      return []
    }
  }

  /** Look for added, changed or removed files and re-read only those. */
  async refresh(force = false): Promise<void> {
    if (!force && Date.now() - this.lastScan < this.scanEvery) return this.refreshing ?? undefined
    if (this.refreshing) return this.refreshing
    this.refreshing = this.scan().finally(() => {
      this.refreshing = null
      this.lastScan = Date.now()
    })
    return this.refreshing
  }

  private async scan(): Promise<void> {
    const files = await walk(this.root)
    this.files = files
    const lore = files.filter((f) => isLore(f.rel))
    const prefix = commonPrefix(lore.map((f) => baseName(f.rel)))
    let changed = lore.length !== this.docs.size
    const next = new Map<string, Doc>()
    let total = 0
    for (const f of lore) {
      const old = this.docs.get(f.rel)
      if (old && old.mtimeMs === f.mtimeMs && old.size === f.size) {
        next.set(f.rel, old)
        total += old.text.length
        continue
      }
      changed = true
      const doc = await this.readDoc(f, total)
      total += doc.text.length
      next.set(f.rel, doc)
    }
    if (!changed && [...this.docs.keys()].every((k) => next.has(k))) return
    // Short, stable ids: "greenmoor", "the-known-world" (the shared "Norhaven Chronicles - " left off).
    const used = new Set<string>()
    for (const d of [...next.values()].sort((a, b) => a.file.localeCompare(b.file))) {
      let id = slug(baseName(d.file).slice(prefix && baseName(d.file).startsWith(prefix) ? prefix.length : 0))
      for (let i = 2; used.has(id); i++) id = `${slug(baseName(d.file))}-${i}`
      used.add(id)
      this.reindex(d, id)
    }
    this.docs = next
    this.byId = new Map()
    for (const d of next.values()) for (const s of d.list) this.byId.set(s.id, s)
    this.buildNames()
  }

  private async readDoc(f: FileStat, totalSoFar: number): Promise<Doc> {
    const ext = extOf(f.rel)
    const kind: Doc['kind'] = ext === '.docx' ? 'docx' : ext === '.pdf' ? 'pdf' : ext === '.txt' ? 'txt' : 'md'
    const base: Omit<Doc, 'text' | 'list'> = {
      id: '',
      title: baseName(f.rel),
      file: f.rel,
      kind,
      secret: isSecretPath(f.rel),
      words: 0,
      sections: 0,
      mtimeMs: f.mtimeMs,
      size: f.size
    }
    let text = ''
    try {
      if (f.size > LIMITS.fileBytes) throw new ConvertError('The file is too big to index.')
      if (totalSoFar > LIMITS.textChars) throw new ConvertError('The world has too much text; this file was left out.')
      if (kind === 'docx') text = await docxToMarkdown(f.full)
      else if (kind === 'pdf') text = await pdfToMarkdown(f.full)
      else text = await readText(f.full)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      return { ...base, text: '', list: [], error: msg }
    }
    text = text.replace(/\r\n?/g, '\n').replace(/^﻿/, '')
    return { ...base, text, list: [] }
  }

  /** Split a document into sections by its headings. */
  private reindex(d: Doc, docId: string): void {
    d.id = docId
    const heads: LoreHeading[] = d.kind === 'md' || d.kind === 'docx' ? markdownHeadings(d.text) : textHeadings(d.text)
    // The text before the first heading (or the whole file without headings) belongs to the document itself.
    const top: LoreHeading = heads[0]?.level === 1 && heads[0].at === firstTextAt(d.text) ? heads.shift()! : { level: 1, raw: d.title, title: niceTitle(d.title), at: 0, body: 0 }
    if (top.raw !== d.title) d.title = top.title
    const all = [top, ...heads]
    const list: Section[] = []
    const trail: { level: number; title: string }[] = []
    const ids = new Set<string>()
    all.forEach((h, i) => {
      const level = i === 0 ? 1 : Math.max(2, h.level)
      while (trail.length && trail[trail.length - 1].level >= level) trail.pop()
      const ownEnd = i + 1 < all.length ? all[i + 1].at : d.text.length
      let end = d.text.length
      for (let j = i + 1; j < all.length; j++) {
        const lv = Math.max(2, all[j].level)
        if (lv <= level) {
          end = all[j].at
          break
        }
      }
      let id = i === 0 ? docId : `${docId}/${slug(h.raw.split(/\s+[—–]\s+/)[0])}`
      for (let k = 2; ids.has(id); k++) id = `${i === 0 ? docId : `${docId}/${slug(h.raw.split(/\s+[—–]\s+/)[0])}`}-${k}`
      ids.add(id)
      list.push({
        id,
        doc: docId,
        title: i === 0 ? d.title : h.title,
        trail: trail.map((t) => t.title),
        level,
        secret: d.secret,
        words: countWords(d.text.slice(h.body, ownEnd)),
        at: h.at,
        body: i === 0 ? 0 : h.body,
        ownEnd: i === 0 ? (all[1]?.at ?? d.text.length) : ownEnd,
        end: i === 0 ? d.text.length : end,
        index: i
      })
      trail.push({ level, title: i === 0 ? d.title : h.title })
    })
    d.list = list
    d.sections = list.length
    d.words = countWords(d.text)
  }

  private buildNames(): void {
    const map = new Map<string, { name: string; ids: string[] }>()
    // Hints point only at lore the player may know about; the GM searches the secret files itself.
    const open = [...this.docs.values()].filter((d) => !d.secret)
    const corpus = open.map((d) => d.text.replace(/^#+ .*$/gm, '')).join('\n')
    for (const d of open) {
      for (const s of d.list) {
        if (s.index === 0) continue
        const raw = d.text.slice(s.at, s.body).replace(/^[#*\s]+|[*\s]+$/g, '').replace(/:$/, '')
        for (const n of headingNames(raw)) {
          // "Magic", "Silence": common words, not names.
          if (!looksProper(n, corpus)) continue
          const k = lower(n)
          const e = map.get(k) ?? { name: n, ids: [] }
          if (!e.ids.includes(s.id)) e.ids.push(s.id)
          map.set(k, e)
        }
      }
    }
    // Longer names first, so "Fort Carus" wins over "Carus".
    this.names = [...map.values()].sort((a, b) => b.name.length - a.name.length).map((e) => ({ ...e, re: nameRegex(e.name) }))
  }

  // ---------------------------------------------------------------- reading

  docList(opts: { secret?: boolean } = {}): (LoreDocInfo & { toc: LoreTocEntry[] })[] {
    return [...this.docs.values()]
      .filter((d) => opts.secret || !d.secret)
      .sort((a, b) => Number(a.secret) - Number(b.secret) || a.title.localeCompare(b.title))
      .map((d) => ({
        id: d.id,
        title: d.title,
        file: d.file,
        kind: d.kind,
        secret: d.secret,
        words: d.words,
        sections: d.sections,
        ...(d.error ? { error: d.error } : {}),
        toc: d.list.map((s) => ({ id: s.id, title: s.title, level: s.level }))
      }))
  }

  pictures(opts: { secret?: boolean } = {}): string[] {
    return this.files.filter((f) => isPicture(f.rel) && (opts.secret || !isSecretPath(f.rel))).map((f) => f.rel)
  }

  /** Ready-made region maps (*.map.json) in the world folder. */
  mapFiles(): string[] {
    return this.files.filter((f) => lower(f.rel).endsWith(WORLD_MAP_SUFFIX)).map((f) => f.rel)
  }

  fullPath(rel: string): string {
    return path.join(this.root, ...rel.split('/'))
  }

  /** The text of a section and everything under it (cut short past READ_MAX characters, listing what's inside). */
  read(ref: string, opts: { secret?: boolean } = {}): LoreRead | null {
    const s = this.resolve(ref, opts)
    if (!s) return null
    const d = this.docOf(s)
    const children = d.list.filter((c) => c.index > s.index && c.at < s.end && (opts.secret || !c.secret)).map((c) => ({ id: c.id, title: c.title, level: c.level }))
    let text = d.text.slice(s.at, s.end).trim()
    const cut = text.length > READ_MAX
    if (cut) {
      const stop = text.lastIndexOf('\n', READ_MAX)
      text = text.slice(0, stop > READ_MAX / 2 ? stop : READ_MAX).trimEnd()
    }
    return { id: s.id, title: s.title, trail: s.trail, text, secret: s.secret, children, cut }
  }

  private docOf(s: Section): Doc {
    for (const d of this.docs.values()) if (d.id === s.doc) return d
    throw new WorldError('Lost a document.')
  }

  /** A section by id, by its title or name, or a document by its title. */
  private resolve(ref: string, opts: { secret?: boolean }): Section | null {
    const ok = (s: Section | undefined): s is Section => !!s && (!!opts.secret || !s.secret)
    const r = ref.trim().replace(/^#/, '')
    const exact = this.byId.get(lower(r)) ?? this.byId.get(r)
    if (ok(exact)) return exact
    const n = normWords(r)
    if (!n) return null
    const all = [...this.byId.values()].filter(ok)
    const strip = (t: string): string => normWords(t.split(/\s+[—–]\s+/)[0])
    return (
      all.find((s) => normWords(s.title) === n) ??
      all.find((s) => strip(s.title) === n) ??
      all.find((s) => s.index === 0 && normWords(this.docOf(s).file).includes(n)) ??
      (() => {
        const hit = this.names.find((x) => lower(x.name) === lower(r))
        return hit ? all.find((s) => s.id === hit.ids[0]) ?? null : null
      })()
    )
  }

  /** Sections matching a query, best first. */
  search(query: string, opts: { limit?: number; secret?: boolean; doc?: string } = {}): LoreHit[] {
    const { words, phrase } = queryWords(query)
    if (!words.length) return []
    const hits: LoreHit[] = []
    for (const d of this.docs.values()) {
      if (d.secret && !opts.secret) continue
      if (opts.doc && d.id !== opts.doc) continue
      for (const s of d.list) {
        const body = d.text.slice(s.body, s.ownEnd)
        const score = scoreSection({ words, phrase }, s.title, s.trail.join(' '), body)
        if (score <= 0) continue
        hits.push({ id: s.id, doc: s.doc, title: s.title, trail: s.trail, level: s.level, secret: s.secret, words: s.words, score, excerpt: excerpt(body, words) })
      }
    }
    hits.sort((a, b) => b.score - a.score || a.level - b.level)
    return hits.slice(0, Math.max(1, Math.min(50, opts.limit ?? 8)))
  }

  /** Names in a piece of text that have their own lore section: [name, section ids]. */
  namesIn(text: string, limit = 8): { name: string; ids: string[] }[] {
    const out: { name: string; ids: string[] }[] = []
    let rest = text
    for (const n of this.names) {
      if (out.length >= limit) break
      const m = n.re.exec(rest)
      if (!m) continue
      out.push({ name: n.name, ids: n.ids })
      // Blank the match out so "Fort Carus" doesn't also count as "Carus".
      rest = rest.slice(0, m.index + m[1].length) + ' '.repeat(m[0].length - m[1].length) + rest.slice(m.index + m[0].length)
    }
    return out
  }

  sectionInfo(id: string): LoreSectionInfo | null {
    const s = this.byId.get(id)
    return s ? { id: s.id, doc: s.doc, title: s.title, trail: s.trail, level: s.level, secret: s.secret, words: s.words } : null
  }

  allNames(): { name: string; ids: string[] }[] {
    return this.names.map(({ name, ids }) => ({ name, ids }))
  }

  /** Text for the GM: the documents, their outline down to `depth`, pictures and maps. */
  overview(depth = 3): string {
    const docs = this.docList({ secret: true })
    const lines: string[] = [
      `World "${this.name}" (${this.root}): ${docs.length} lore file${docs.length === 1 ? '' : 's'}, ${docs.reduce((n, d) => n + d.words, 0).toLocaleString('en-GB')} words.`
    ]
    for (const d of docs) {
      lines.push('')
      lines.push(`## ${d.title} [${d.id}]${d.secret ? ' (GM ONLY: secret, never reveal it directly)' : ''} · ${d.file} · ${d.words.toLocaleString('en-GB')} words${d.error ? ` · could not be read: ${d.error}` : ''}`)
      for (const t of d.toc.slice(1)) if (t.level <= depth) lines.push(`${'  '.repeat(Math.max(0, t.level - 2))}- ${t.title} [${t.id}]`)
    }
    const pics = this.pictures({ secret: true })
    if (pics.length) lines.push('', `Pictures: ${pics.join(', ')}`)
    const maps = this.mapFiles()
    if (maps.length) lines.push(`Ready-made maps: ${maps.join(', ')}`)
    return lines.join('\n')
  }
}

function firstTextAt(text: string): number {
  const m = /\S/.exec(text)
  return m ? text.lastIndexOf('\n', m.index) + 1 : 0
}
