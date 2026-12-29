import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { atomicWriteJson } from './fileStore'
import { TableError } from './jsonStore'
import {
  PRONUNCIATIONS_FILE,
  PronunciationFileSchema,
  PronunciationSchema,
  mergeLexicon,
  removePronunciation,
  upsertPronunciation,
  type LexiconEntry,
  type Pronunciation
} from '../shared/pronunciations'
import type { Table } from './table'

/**
 * The narrator's pronunciation list: the campaign's pronunciations.json over the linked world's.
 * Read from disk when the files change (checked by modification time), so the player's hand edits count too.
 */

let worldsDir: () => string | null = () => null

/** Where the player's worlds live (set by the app when it starts). */
export function setPronunciationWorldsDir(fn: () => string | null): void {
  worldsDir = fn
}

const cache = new Map<string, { mtime: number; list: Pronunciation[] }>()

function readList(file: string | null): Pronunciation[] {
  if (!file) return []
  let mtime: number
  try {
    mtime = statSync(file).mtimeMs
  } catch {
    cache.delete(file)
    return []
  }
  const hit = cache.get(file)
  if (hit && hit.mtime === mtime) return hit.list
  let list: Pronunciation[] = []
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')) as unknown
    // Entries that don't parse are skipped, not fatal: a typo in one line shouldn't silence the rest.
    list = (Array.isArray(raw) ? raw : []).flatMap((e) => {
      const p = PronunciationSchema.safeParse(e)
      return p.success ? [p.data] : []
    })
  } catch {
    list = []
  }
  cache.set(file, { mtime, list })
  return list
}

export function campaignPronunciationFile(t: Table): string {
  return path.join(t.dir, PRONUNCIATIONS_FILE)
}

export function worldPronunciationFile(t: Table): string | null {
  const world = t.campaign.current?.world
  const dir = worldsDir()
  return world && dir ? path.join(dir, world, PRONUNCIATIONS_FILE) : null
}

/** Everything the narrator uses for this campaign (campaign entries win). */
export function lexicon(t: Table): LexiconEntry[] {
  return mergeLexicon(readList(worldPronunciationFile(t)), readList(campaignPronunciationFile(t)))
}

async function writeList(file: string, list: Pronunciation[]): Promise<void> {
  const clean = PronunciationFileSchema.parse(list)
  await atomicWriteJson(file, clean)
  cache.delete(file)
}

/** Add or change an entry in the campaign's list (or the world's, with world: true). */
export async function setPronunciation(t: Table, p: Pronunciation, opts: { world?: boolean } = {}): Promise<LexiconEntry[]> {
  const parsed = PronunciationSchema.safeParse(p)
  if (!parsed.success) throw new TableError('Give the word (up to 60 letters) and how to say it (up to 80).')
  const entry = parsed.data
  const file = opts.world ? worldPronunciationFile(t) : campaignPronunciationFile(t)
  if (!file) throw new TableError('This campaign has no linked world; leave out world to save it in the campaign.')
  await writeList(file, upsertPronunciation(readList(file), entry))
  return lexicon(t)
}

export async function deletePronunciation(t: Table, word: string, opts: { world?: boolean } = {}): Promise<LexiconEntry[]> {
  const file = opts.world ? worldPronunciationFile(t) : campaignPronunciationFile(t)
  if (!file) throw new TableError('This campaign has no linked world.')
  const list = readList(file)
  const next = removePronunciation(list, word)
  if (next.length === list.length) throw new TableError(`"${word}" is not in the ${opts.world ? "world's" : "campaign's"} pronunciation list.`)
  await writeList(file, next)
  return lexicon(t)
}
