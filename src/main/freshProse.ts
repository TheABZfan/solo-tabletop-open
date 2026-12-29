import { EventEmitter } from 'node:events'
import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { atomicWriteJson } from './fileStore'
import { TableError } from './jsonStore'
import { readJsonl } from './eventLog'
import { readCampaignOptions } from './campaign'
import {
  CORE_PHRASES,
  ProseFileSchema,
  ProseWatch,
  STARTER_ENTRIES,
  TiredEntrySchema,
  phraseFromSelection,
  sameEntry,
  scanRepeats,
  type ProseFile,
  type ProseView,
  type TiredEntry
} from '../shared/freshProse'
import type { LogLine } from '../shared/stage'
import type { Table } from './table'

/**
 * Fresh prose: the campaign's tired list (tired-phrases.json, starting from the starter list), the nudge the GM gets
 * after a line that overuses something on it, and a scan of the log now and then that suggests new repeats for the player.
 * All of it is plain text matching inside the app: no extra calls, nothing held back from the player.
 */

export const PROSE_FILE = 'tired-phrases.json'
/** Log lines (of any kind) between scans. */
export const SCAN_EVERY = 1000
/** The GM's most recent lines a scan reads. */
const SCAN_LINES = 3000

const cache = new Map<string, { mtime: number; file: ProseFile }>()

function fresh(): ProseFile {
  return { entries: STARTER_ENTRIES.map((e) => ({ ...e })), suggestions: [], dismissed: [], scannedTo: 0 }
}

export function proseFile(dir: string): string {
  return path.join(dir, PROSE_FILE)
}

/** The campaign's list as it is on disk (the player's own edits to the file count), or the starter list. */
export function readProse(dir: string): ProseFile {
  const file = proseFile(dir)
  let mtime: number
  try {
    mtime = statSync(file).mtimeMs
  } catch {
    return fresh()
  }
  const hit = cache.get(file)
  if (hit && hit.mtime === mtime) return hit.file
  let parsed: ProseFile
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')) as Record<string, unknown>
    // A bad entry is skipped, not fatal.
    const entries = (Array.isArray(raw.entries) ? raw.entries : []).flatMap((e) => {
      const p = TiredEntrySchema.safeParse(e)
      return p.success ? [p.data] : []
    })
    parsed = ProseFileSchema.parse({ ...raw, entries })
    // The player's rules for every campaign come back if missing (an older list, or an older build that dropped them),
    // unless they took them off the list themselves.
    for (const core of STARTER_ENTRIES.filter((e) => CORE_PHRASES.includes(e.phrase))) {
      const gone = parsed.entries.some((e) => sameEntry(e.phrase, core.phrase)) || parsed.dismissed.some((d) => sameEntry(d, core.phrase))
      if (!gone) parsed.entries.push({ ...core })
    }
  } catch {
    parsed = fresh()
  }
  cache.set(file, { mtime, file: parsed })
  return parsed
}

async function writeProse(dir: string, p: ProseFile): Promise<void> {
  await atomicWriteJson(proseFile(dir), p)
  cache.delete(proseFile(dir))
}

async function proseOff(dir: string): Promise<boolean> {
  return (await readCampaignOptions(dir).catch(() => ({}) as Record<string, unknown>)).proseNudge === false
}

/** The GM's say lines in a log (the text as shown). */
function saidLines(lines: LogLine[]): string[] {
  return lines.filter((l) => l.who === 'gm' && l.kind === 'say').map((l) => l.text)
}

/** Names on cards and sheets: repeats of a name are not tired prose. */
function knownNames(t: Table): string[] {
  const out: string[] = []
  for (const c of t.notes.cards()) out.push(c.name, ...(c.aliases ?? []))
  for (const s of t.sheets.list()) out.push(s.name)
  return out
}

export class ProseService extends EventEmitter {
  private watches = new Map<string, ProseWatch>()
  private scanning = new Set<string>()

  async view(t: Table): Promise<ProseView> {
    const p = readProse(t.dir)
    return { entries: p.entries, suggestions: p.suggestions, off: await proseOff(t.dir) }
  }

  /** The campaign's watch, started from the log the first time (leaving out the lines just shown, counted next). */
  private watchFor(t: Table, shown: string[]): ProseWatch {
    let w = this.watches.get(t.dir)
    if (!w) {
      w = new ProseWatch()
      const prior = saidLines(t.log.recent())
      const tail = prior.slice(-shown.length)
      w.seed(tail.length === shown.length && tail.every((l, i) => l.includes(shown[i])) ? prior.slice(0, -shown.length) : prior)
      this.watches.set(t.dir, w)
    }
    return w
  }

  /** Lines that were just shown to the player: a nudge for the GM, or null. Starts a scan when one is due. */
  async nudge(t: Table, lines: string[]): Promise<string | null> {
    if (!lines.length || (await proseOff(t.dir))) return null
    const p = readProse(t.dir)
    const note = this.watchFor(t, lines).after(lines, p.entries)
    const seq = t.log.recent(1)[0]?.seq ?? 0
    if (seq - p.scannedTo >= SCAN_EVERY) void this.scan(t).catch((err) => console.error('[fresh prose] scan failed', err))
    return note
  }

  /** Look through the GM's recent lines for new repeats and keep them as suggestions for the player. */
  async scan(t: Table): Promise<number> {
    if (this.scanning.has(t.dir)) return 0
    this.scanning.add(t.dir)
    try {
      const all = await readJsonl<LogLine>(t.log.file)
      const lines = saidLines(all).slice(-SCAN_LINES)
      const p = readProse(t.dir)
      const found = scanRepeats({ lines, known: [...p.entries.map((e) => e.phrase), ...p.dismissed], names: knownNames(t) })
      const kept = p.suggestions.filter((s) => !found.some((f) => sameEntry(f.phrase, s.phrase)))
      const next: ProseFile = {
        ...readProse(t.dir),
        suggestions: [...found, ...kept].slice(0, 15),
        scannedTo: all.length ? Number(all[all.length - 1].seq) || all.length : 0,
        lastScan: new Date().toISOString()
      }
      await writeProse(t.dir, next)
      this.emit('change')
      return found.length
    } finally {
      this.scanning.delete(t.dir)
    }
  }

  /** The player marks a phrase (picked in the narration, typed, or a suggestion) as tired. */
  async add(t: Table, phrase: string, opts: { max?: number; from?: TiredEntry['from'] } = {}): Promise<TiredEntry> {
    const clean = phraseFromSelection(phrase)
    if (!clean) throw new TableError('Pick a word or a phrase of up to ten words.')
    const p = readProse(t.dir)
    if (p.entries.some((e) => sameEntry(e.phrase, clean))) throw new TableError(`"${clean}" is already on the list.`)
    const entry: TiredEntry = { phrase: clean, max: opts.max ?? 0, from: opts.from ?? 'player', added: new Date().toISOString() }
    await writeProse(t.dir, {
      ...p,
      entries: [...p.entries, entry],
      suggestions: p.suggestions.filter((s) => !sameEntry(s.phrase, clean)),
      dismissed: p.dismissed.filter((d) => !sameEntry(d, clean))
    })
    this.emit('change')
    return entry
  }

  async remove(t: Table, phrase: string): Promise<void> {
    const p = readProse(t.dir)
    const entries = p.entries.filter((e) => !sameEntry(e.phrase, phrase))
    if (entries.length === p.entries.length) throw new TableError(`"${phrase}" is not on the list.`)
    // A removed starter phrase stays dismissed, so a scan doesn't bring it straight back.
    await writeProse(t.dir, { ...p, entries, dismissed: [...p.dismissed, phrase] })
    this.emit('change')
  }

  /** A word's limit (0 = never). */
  async setMax(t: Table, phrase: string, max: number): Promise<void> {
    const p = readProse(t.dir)
    if (!p.entries.some((e) => sameEntry(e.phrase, phrase))) throw new TableError(`"${phrase}" is not on the list.`)
    const m = Math.max(0, Math.min(20, Math.round(max)))
    await writeProse(t.dir, { ...p, entries: p.entries.map((e) => (sameEntry(e.phrase, phrase) ? { ...e, max: m } : e)) })
    this.emit('change')
  }

  async accept(t: Table, phrase: string): Promise<void> {
    const s = readProse(t.dir).suggestions.find((x) => sameEntry(x.phrase, phrase))
    await this.add(t, phrase, { max: s?.max ?? 0, from: 'scan' })
  }

  async dismiss(t: Table, phrase: string): Promise<void> {
    const p = readProse(t.dir)
    await writeProse(t.dir, {
      ...p,
      suggestions: p.suggestions.filter((s) => !sameEntry(s.phrase, phrase)),
      dismissed: p.dismissed.some((d) => sameEntry(d, phrase)) ? p.dismissed : [...p.dismissed, phrase]
    })
    this.emit('change')
  }

  /** The campaign was closed or switched: its counts start again next time. */
  forget(dir: string): void {
    this.watches.delete(dir)
  }
}

export const proseService = new ProseService()
