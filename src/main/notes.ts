import { EventEmitter } from 'node:events'
import path from 'node:path'
import { MdStore, type MdChange, type MdFile } from './mdStore'
import { TableError } from './jsonStore'
import { fmBool, fmList, fmNumber, fmString, type FrontMatter } from '../shared/frontMatter'
import {
  ATTITUDES,
  NOTE_ID_RE,
  NPC_STATUSES,
  NPC_NOTES_HEADING,
  NPC_NOTE_MAX,
  PLAYER_NOTES_HEADING,
  cardBodyWithoutNotes,
  getSection,
  parseNpcNotes,
  setNpcNotes,
  replaceSection,
  setTask,
  slugify,
  summariseEdit,
  type Attitude,
  type JournalTab,
  type NotesResult,
  type NotesState,
  type NpcCard,
  type NpcNote,
  type NpcNoteEdit,
  type NpcStatus
} from '../shared/notes'
import type { LogLine } from '../shared/stage'

export const SESSION_GROUP = 'Session logs'

function prettyTitle(id: string): string {
  const t = id.replace(/[-_]+/g, ' ').trim()
  return t ? t[0].toUpperCase() + t.slice(1) : id
}

export function tabFrom(f: MdFile): JournalTab {
  return {
    id: f.id,
    title: fmString(f.meta.title) ?? prettyTitle(f.id),
    group: fmString(f.meta.group) ?? 'Notes',
    order: fmNumber(f.meta.order) ?? 100,
    pinned: fmBool(f.meta.pinned) ?? false,
    body: f.body,
    version: f.version,
    sessionLog: fmBool(f.meta.sessionLog) ?? false
  }
}

export function cardFrom(f: MdFile): NpcCard {
  const attitude = fmString(f.meta.attitude)?.toLowerCase()
  const status = fmString(f.meta.status)?.toLowerCase()
  return {
    id: f.id,
    name: fmString(f.meta.name) ?? prettyTitle(f.id),
    portrait: fmString(f.meta.portrait),
    tags: fmList(f.meta.tags),
    faction: fmString(f.meta.faction),
    location: fmString(f.meta.location),
    attitude: (ATTITUDES as readonly string[]).includes(attitude ?? '') ? (attitude as Attitude) : undefined,
    status: (NPC_STATUSES as readonly string[]).includes(status ?? '') ? (status as NpcStatus) : undefined,
    revealed: fmBool(f.meta.revealed) ?? false,
    ...(Number(f.meta.met) >= 1 ? { met: Number(f.meta.met) } : {}),
    ...(fmList(f.meta.aliases).length ? { aliases: fmList(f.meta.aliases) } : {}),
    body: cardBodyWithoutNotes(f.body),
    notes: parseNpcNotes(f.body),
    version: f.version
  }
}

export type { NpcNoteEdit }

function sortTabs(tabs: JournalTab[]): JournalTab[] {
  return tabs.sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.order - b.order || a.title.localeCompare(b.title))
}

function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function localTime(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export type WriteMode = 'replace' | 'append' | 'section'

/**
 * What a Notes 'change' was about. `tab` is set when only the text (body and version) of one existing journal tab
 * changed, so the window can swap that one tab in instead of being sent every tab and card again.
 */
export interface NotesChange {
  tab?: JournalTab
}

/** True when the tab's place and label in the journal are the same (only its text changed). */
function sameShape(a: JournalTab, b: JournalTab): boolean {
  return a.id === b.id && a.title === b.title && a.group === b.group && a.order === b.order && a.pinned === b.pinned && a.sessionLog === b.sessionLog
}

/** Something the player did to the journal or the NPC cards, for the GM's event list. */
export type NoteEvent = { type: 'journal' | 'npc'; text: string }

/**
 * Journal tabs (journal/*.md) and NPC cards (npcs/*.md).
 * Events: 'change' (anything the window shows changed; with a NotesChange naming the tab when only one tab's
 * text changed), 'reveal' (card ids newly revealed).
 */
export class Notes extends EventEmitter {
  readonly journal: MdStore
  readonly npcs: MdStore
  private revealedIds = new Set<string>()
  /** revealed(), worked out again only when a card changes (the map asks for it on every state push). */
  private revealedCache: Set<string> | null = null
  /** Cards by id and name, for lookups on every state push (the sprite rules); worked out again only when a card changes. */
  private cardIndex: Map<string, NpcCard> | null = null
  private journalProblems = ''

  constructor(
    readonly dir: string,
    private playerName = 'The player'
  ) {
    super()
    this.journal = new MdStore(path.join(dir, 'journal'))
    this.npcs = new MdStore(path.join(dir, 'npcs'))
    this.journal.on('change', (c?: MdChange) => {
      const before = c?.prev ? tabFrom(c.prev) : null
      const after = c ? tabFrom(c.file) : null
      // A new or cleared problem (a page too big to show) must reach the window too.
      const problems = this.journal.problems.join('|')
      const sameProblems = problems === this.journalProblems
      this.journalProblems = problems
      this.emit('change', before && after && sameShape(before, after) && sameProblems ? ({ tab: after } satisfies NotesChange) : undefined)
    })
    this.npcs.on('change', () => {
      this.revealedCache = null
      this.cardIndex = null
      this.checkReveals()
      this.emit('change')
    })
  }

  async load(): Promise<void> {
    await this.journal.load()
    await this.npcs.load()
    this.revealedIds = new Set(this.cards().filter((c) => c.revealed).map((c) => c.id))
  }

  async watch(): Promise<void> {
    await this.journal.watch()
    await this.npcs.watch()
  }

  async close(): Promise<void> {
    await this.journal.close()
    await this.npcs.close()
  }

  private checkReveals(): void {
    const now = new Set(this.cards().filter((c) => c.revealed).map((c) => c.id))
    const fresh = [...now].filter((id) => !this.revealedIds.has(id))
    this.revealedIds = now
    if (fresh.length) this.emit('reveal', fresh)
  }

  tabs(): JournalTab[] {
    return sortTabs(this.journal.list().map(tabFrom))
  }

  cards(): NpcCard[] {
    return this.npcs.list().map(cardFrom).sort((a, b) => a.name.localeCompare(b.name))
  }

  /** Ids of revealed cards (a token may link to a card only once it is revealed). */
  revealed(): Set<string> {
    this.revealedCache ??= new Set(this.npcs.list().filter((f) => fmBool(f.meta.revealed) ?? false).map((f) => f.id.toLowerCase()))
    return new Set(this.revealedCache)
  }

  /** What the window may see: every tab, revealed cards only. */
  view(): NotesState {
    return {
      journal: this.tabs(),
      npcs: this.cards().filter((c) => c.revealed),
      problems: [...this.journal.problems, ...this.npcs.problems]
    }
  }

  findTab(ref: string): JournalTab | undefined {
    const key = ref.trim().toLowerCase()
    const tabs = this.tabs()
    return tabs.find((t) => t.id.toLowerCase() === key) ?? tabs.find((t) => t.title.toLowerCase() === key)
  }

  /** findCard without parsing every card each time (for the window's state, which is built often). */
  cachedCard(ref: string): NpcCard | undefined {
    if (!this.cardIndex) {
      const idx = new Map<string, NpcCard>()
      const all = this.npcs.list().map(cardFrom).sort((a, b) => a.name.localeCompare(b.name))
      for (const c of all) if (!idx.has(c.name.toLowerCase())) idx.set(c.name.toLowerCase(), c)
      for (const c of all) idx.set(c.id.toLowerCase(), c)
      this.cardIndex = idx
    }
    return this.cardIndex.get(ref.trim().toLowerCase())
  }

  findCard(ref: string): NpcCard | undefined {
    const key = ref.trim().toLowerCase()
    const cards = this.cards()
    return cards.find((c) => c.id.toLowerCase() === key) ?? cards.find((c) => c.name.toLowerCase() === key)
  }

  // ------------------------------------------------------------ GM writes

  async writeTab(a: {
    id?: string
    title?: string
    group?: string
    order?: number
    pinned?: boolean
    mode?: WriteMode
    heading?: string
    content?: string
  }): Promise<{ tab: JournalTab; created: boolean }> {
    const existing = a.id ? this.findTab(a.id) : a.title ? this.findTab(a.title) : undefined
    const id = existing?.id ?? a.id ?? (a.title ? slugify(a.title) : '')
    if (!id) throw new TableError('Give the tab an id or a title.')
    if (!existing && !NOTE_ID_RE.test(id)) throw new TableError(`"${id}" is not a valid tab id. Use lower-case letters, digits, - and _.`)
    const mode = a.mode ?? 'replace'
    if (mode === 'section' && !a.heading) throw new TableError('mode "section" needs a heading, e.g. "## Leads".')
    let created = false
    const { file } = await this.journal.update(id, (cur) => {
      created = !cur
      const meta: FrontMatter = { ...(cur?.meta ?? {}) }
      if (a.title !== undefined) meta.title = a.title
      else if (!cur) meta.title = prettyTitle(id)
      if (a.group !== undefined) meta.group = a.group
      if (a.order !== undefined) meta.order = a.order
      if (a.pinned !== undefined) meta.pinned = a.pinned
      const old = cur?.body ?? ''
      const content = a.content ?? ''
      let body = old
      if (mode === 'replace') body = a.content !== undefined ? content : old
      else if (mode === 'append') body = old.trim() ? `${old.replace(/\s+$/, '')}\n${content}` : content
      else body = replaceSection(old, a.heading!, content)
      return { meta, body, result: null }
    })
    return { tab: tabFrom(file!), created }
  }

  async organise(tabs: { id: string; group?: string; order?: number; title?: string; pinned?: boolean }[]): Promise<string[]> {
    const missing = tabs.filter((t) => !this.findTab(t.id)).map((t) => t.id)
    if (missing.length) throw new TableError(`No journal tab called ${missing.map((m) => `"${m}"`).join(', ')}. Tabs: ${this.tabs().map((t) => t.id).join(', ') || 'none'}.`)
    const done: string[] = []
    for (const t of tabs) {
      const id = this.findTab(t.id)!.id
      await this.journal.update(id, (cur) => {
        if (!cur) return null
        const meta: FrontMatter = { ...cur.meta }
        if (t.group !== undefined) meta.group = t.group
        if (t.order !== undefined) meta.order = t.order
        if (t.title !== undefined) meta.title = t.title
        if (t.pinned !== undefined) meta.pinned = t.pinned
        return { meta, body: cur.body, result: null }
      })
      done.push(id)
    }
    return done
  }

  async writeCard(a: {
    id?: string
    name?: string
    portrait?: string
    tags?: string[]
    aliases?: string[]
    faction?: string
    location?: string
    attitude?: Attitude
    status?: NpcStatus
    revealed?: boolean
    body?: string
    mode?: WriteMode
    heading?: string
  }): Promise<{ card: NpcCard; created: boolean }> {
    const existing = a.id ? this.findCard(a.id) : a.name ? this.findCard(a.name) : undefined
    const id = existing?.id ?? a.id ?? (a.name ? slugify(a.name) : '')
    if (!id) throw new TableError('Give the card an id or a name.')
    if (!existing && !NOTE_ID_RE.test(id)) throw new TableError(`"${id}" is not a valid card id. Use lower-case letters, digits, - and _.`)
    const mode = a.mode ?? 'replace'
    if (mode === 'section' && !a.heading) throw new TableError('mode "section" needs a heading.')
    let created = false
    const { file } = await this.npcs.update(id, (cur) => {
      created = !cur
      const meta: FrontMatter = { ...(cur?.meta ?? {}) }
      const set = (k: string, v: FrontMatter[string] | undefined): void => {
        if (v !== undefined) meta[k] = v
      }
      set('name', a.name ?? (cur ? undefined : prettyTitle(id)))
      set('portrait', a.portrait)
      set('tags', a.tags)
      set('aliases', a.aliases)
      set('faction', a.faction)
      set('location', a.location)
      set('attitude', a.attitude)
      set('status', a.status)
      set('revealed', a.revealed ?? (cur ? undefined : false))
      if (a.revealed) this.markMet(meta)
      const old = cur?.body ?? ''
      let body = old
      if (a.body !== undefined) {
        if (mode === 'append') body = old.trim() ? `${old.replace(/\s+$/, '')}\n${a.body}` : a.body
        else if (mode === 'section') body = replaceSection(old, a.heading!, a.body)
        else {
          body = a.body
          // Keep the notes (the GM's and the player's) if the new text leaves them out.
          const notes = parseNpcNotes(old)
          if (notes.length && !getSection(body, NPC_NOTES_HEADING) && !getSection(body, PLAYER_NOTES_HEADING)) {
            body = setNpcNotes(body, notes, this.playerName)
          }
        }
      }
      return { meta, body, result: null }
    })
    return { card: cardFrom(file!), created }
  }

  /** The campaign day, for "met on day 12" (the table sets it). */
  today: () => number = () => 1

  /** Remember the day a card is first shown to the player. */
  private markMet(meta: FrontMatter): void {
    if (!(Number(meta.met) >= 1)) meta.met = this.today()
  }

  async revealCard(ref: string, revealed: boolean): Promise<NpcCard> {
    const c = this.findCard(ref)
    if (!c) throw new TableError(`There is no NPC card "${ref}". Cards: ${this.cards().map((x) => x.id).join(', ') || 'none'}.`)
    const { file } = await this.npcs.update(c.id, (cur) => {
      if (!cur) return null
      const meta = { ...cur.meta, revealed }
      if (revealed) this.markMet(meta)
      return { meta, body: cur.body, result: null }
    })
    return cardFrom(file!)
  }

  // ------------------------------------------------------------ session log

  sessionLogId(date = localDate()): string {
    return `session-log-${date}`
  }

  async appendSessionLine(line: LogLine): Promise<void> {
    const date = localDate(new Date(line.time))
    const id = this.sessionLogId(date)
    const bullet = line.kind === 'say' ? `- **${localTime(line.time)}** *${line.text}*` : `- **${localTime(line.time)}** ${line.text}`
    await this.journal.update(id, (cur) => {
      const meta: FrontMatter = cur?.meta ?? { title: `Session log ${date}`, group: SESSION_GROUP, order: 900, sessionLog: true }
      const body = cur ? `${cur.body.replace(/\s+$/, '')}\n${bullet}` : `Written by the app as things happen at the table. You can add your own notes too.\n\n${bullet}`
      return { meta, body, result: null }
    })
  }

  // ------------------------------------------------------------ the player's edits

  /** The player saved a journal page. Refuses (with the newer text) if it changed since they started. */
  async playerSaveTab(id: string, body: string, baseVersion: string | null): Promise<{ result: NotesResult; event?: NoteEvent }> {
    const tab = this.journal.get(id)
    if (!tab) return { result: { ok: false, error: 'That page no longer exists.' } }
    let before = ''
    let conflict: { body: string; version: string } | null = null
    const { file } = await this.journal.update(tab.id, (cur) => {
      if (!cur) return null
      if (baseVersion && cur.version !== baseVersion) {
        conflict = { body: cur.body, version: cur.version }
        return null
      }
      before = cur.body
      return { meta: cur.meta, body, result: null }
    })
    if (conflict) return { result: { ok: false, error: 'This page changed while you were editing it.', conflict } }
    if (!file) return { result: { ok: false, error: 'That page no longer exists.' } }
    const t = tabFrom(file)
    const summary = summariseEdit(before, t.body)
    return {
      result: { ok: true, version: file.version },
      event: summary === 'no visible change' ? undefined : { type: 'journal', text: `${this.playerName} edited "${t.title}": ${summary}.` }
    }
  }

  async playerToggleTask(id: string, line: number, checked: boolean, baseVersion: string): Promise<{ result: NotesResult; event?: NoteEvent }> {
    const tab = this.journal.get(id)
    if (!tab) return { result: { ok: false, error: 'That page no longer exists.' } }
    let text = ''
    let stale = false
    let err: string | null = null
    const { file } = await this.journal.update(tab.id, (cur) => {
      if (!cur) return null
      if (cur.version !== baseVersion) {
        stale = true
        return null
      }
      try {
        const r = setTask(cur.body, line, checked)
        text = r.text
        return { meta: cur.meta, body: r.body, result: null }
      } catch (e) {
        err = (e as Error).message
        return null
      }
    })
    if (stale) return { result: { ok: false, error: 'This page just changed. Try again on the new version.' } }
    if (err || !file) return { result: { ok: false, error: err ?? 'That page no longer exists.' } }
    const t = tabFrom(file)
    return {
      result: { ok: true, version: file.version },
      event: { type: 'journal', text: `${this.playerName} ${checked ? 'ticked' : 'unticked'} "${text}" in "${t.title}".` }
    }
  }

  async playerNewTab(title: string): Promise<{ result: NotesResult & { id?: string }; event?: NoteEvent }> {
    const clean = title.trim().slice(0, 80)
    if (!clean) return { result: { ok: false, error: 'Give the page a title.' } }
    let id = slugify(clean)
    for (let n = 2; this.journal.get(id); n++) id = `${slugify(clean)}-${n}`
    const { file } = await this.journal.update(id, () => ({ meta: { title: clean, group: 'My notes', order: 500 }, body: '', result: null }))
    return {
      result: { ok: true, version: file!.version, id },
      event: { type: 'journal', text: `${this.playerName} added a journal page "${clean}".` }
    }
  }

  /**
   * Add, change or delete one short note on a card. Both sides may change any note. Returns
   * what happened in words ("added a note …"), or throws TableError.
   */
  async editNpcNotes(ref: string, by: NpcNote['by'], edit: NpcNoteEdit, opts: { mustBeRevealed?: boolean } = {}): Promise<{ card: NpcCard; text: string }> {
    const card = this.findCard(ref)
    if (!card || (opts.mustBeRevealed && !card.revealed)) {
      throw new TableError(opts.mustBeRevealed ? 'That card is not available.' : `There is no NPC card "${ref}". Cards: ${this.cards().map((x) => x.id).join(', ') || 'none'}.`)
    }
    const clean = (s: string): string => s.replace(/\s+/g, ' ').trim()
    let text = ''
    let problem: string | null = null
    const { file } = await this.npcs.update(card.id, (cur) => {
      if (!cur || (opts.mustBeRevealed && !fmBool(cur.meta.revealed))) {
        problem = 'That card is not available.'
        return null
      }
      const notes = parseNpcNotes(cur.body)
      const at = (i: number, was?: string): number => {
        if (notes[i] && (was === undefined || notes[i].text === was)) return i
        const j = was === undefined ? -1 : notes.findIndex((n) => n.text === was)
        if (j < 0) throw new TableError('That note changed in the meantime. Look again and try once more.')
        return j
      }
      try {
        if (edit.action === 'add') {
          const t = clean(edit.text)
          if (!t) throw new TableError('Write something first.')
          if (t.length > NPC_NOTE_MAX) throw new TableError(`Keep a note under ${NPC_NOTE_MAX} characters.`)
          notes.push({ by, text: t })
          text = `added a note: "${t}"`
        } else if (edit.action === 'edit') {
          const i = at(edit.index, edit.was)
          const t = clean(edit.text)
          if (!t) throw new TableError('A note cannot be empty; delete it instead.')
          if (t.length > NPC_NOTE_MAX) throw new TableError(`Keep a note under ${NPC_NOTE_MAX} characters.`)
          text = `changed a note: "${notes[i].text}" → "${t}"`
          notes[i] = { by, text: t }
        } else {
          const i = at(edit.index, edit.was)
          text = `deleted a note: "${notes[i].text}"`
          notes.splice(i, 1)
        }
      } catch (err) {
        problem = (err as Error).message
        return null
      }
      return { meta: cur.meta, body: setNpcNotes(cur.body, notes, this.playerName), result: null }
    })
    if (problem) throw new TableError(problem)
    return { card: cardFrom(file!), text }
  }

  /** The player changes a note on a revealed card. */
  async playerNpcNote(id: string, edit: NpcNoteEdit): Promise<{ result: NotesResult; event?: NoteEvent }> {
    try {
      const r = await this.editNpcNotes(id, 'player', edit, { mustBeRevealed: true })
      return {
        result: { ok: true, version: '' },
        event: { type: 'npc', text: `${this.playerName} ${r.text} on ${r.card.name}'s NPC card.` }
      }
    } catch (err) {
      if (err instanceof TableError) return { result: { ok: false, error: err.message } }
      throw err
    }
  }
}
