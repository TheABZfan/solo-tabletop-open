import path from 'node:path'
import { existsSync, promises as fs } from 'node:fs'
import { z } from 'zod'
import { RECORDED_PREFIX, type RecordedSet, type RecordedTrack } from '../shared/recordedMusic'

/** Recorded tracks are served as tabletop-audio://music/<set>/<slug>.ogg. */
export const RECORDED_HOST = 'music'

const Part = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/)

const ManifestSchema = z.object({
  schemaVersion: z.literal(1),
  sets: z.array(
    z.object({
      name: Part,
      use: z.string().max(200),
      tracks: z.array(z.object({ slug: Part, title: z.string().min(1).max(80), about: z.string().max(200), tags: z.array(z.string().max(60)).max(20).default([]), seconds: z.number().positive() }))
    })
  )
})

const SKIP = new Set(['the', 'and', 'with', 'for', 'music', 'track', 'some', 'very', 'from', 'into'])

/** "running" fits "runs", "desert" fits "deserts": the same start, for words long enough to tell. */
function alike(a: string, b: string): boolean {
  const n = Math.max(4, Math.min(a.length, b.length) - 2)
  return a === b || (a.length >= 4 && b.length >= 4 && a.slice(0, n) === b.slice(0, n))
}

/**
 * The music played by recorded instruments (made by scripts/music in the app's source). It is far too big for the installer, so it
 * sits in its own folder with a list, music.json, and tracks can be added without updating the app.
 */
export class RecordedMusic {
  private byRef = new Map<string, RecordedTrack>()

  private constructor(
    readonly root: string,
    readonly sets: RecordedSet[],
    /** Pace, mood and situations by ref: for the GM, not shown in the player's list. */
    readonly tags: Map<string, string[]>
  ) {
    for (const s of sets) for (const t of s.tracks) this.byRef.set(t.ref, t)
  }

  /** The library in a folder, or null when there is none (the app then uses its original music). */
  static async open(root: string | null): Promise<RecordedMusic | null> {
    if (!root) return null
    let json: unknown
    try {
      json = JSON.parse(await fs.readFile(path.join(root, 'music.json'), 'utf8'))
    } catch {
      return null
    }
    const r = ManifestSchema.safeParse(json)
    if (!r.success) return null
    const tags = new Map<string, string[]>()
    for (const s of r.data.sets) for (const t of s.tracks) tags.set(`${RECORDED_PREFIX}${s.name}/${t.slug}`, t.tags)
    const sets = r.data.sets
      .map((s) => ({
        name: s.name,
        use: s.use,
        tracks: s.tracks
          .filter((t) => existsSync(path.join(root, s.name, `${t.slug}.ogg`)))
          .map((t) => ({ ref: `${RECORDED_PREFIX}${s.name}/${t.slug}`, label: t.title, about: t.about, seconds: t.seconds }))
      }))
      .filter((s) => s.tracks.length)
    return sets.length ? new RecordedMusic(root, sets, tags) : null
  }

  set(name: string): RecordedSet | null {
    return this.sets.find((s) => s.name === name) ?? null
  }

  /** A track by its ref, or by its title as the player sees it. */
  track(name: string): RecordedTrack | null {
    const n = name.trim().toLowerCase()
    return this.byRef.get(n) ?? [...this.byRef.values()].find((t) => t.label.toLowerCase() === n) ?? null
  }

  /**
   * What "combat", "combat: desperate, at sea" or "any: desert" can play: the whole set, or the tracks whose tags, title and
   * instruments fit the words best. Null when it isn't a set of the library.
   */
  matches(asked: string): string[] | null {
    const m = /^\s*([a-z]+)\s*(?::\s*(.*))?$/i.exec(asked)
    const name = m?.[1].toLowerCase()
    const set = name ? this.set(name) : null
    const from = set ? set.tracks : name === 'any' && m?.[2] ? this.sets.flatMap((s) => s.tracks) : null
    if (!from) return null
    const words = (m?.[2] ?? '').toLowerCase().match(/[a-z]{3,}/g)?.filter((w) => !SKIP.has(w)) ?? []
    const scored = from.map((t) => ({ ref: t.ref, score: words.filter((w) => this.words(t).some((x) => alike(x, w))).length }))
    const best = Math.max(0, ...scored.map((s) => s.score))
    if (!best) return from.map((t) => t.ref)
    const top = scored.filter((s) => s.score === best)
    // One perfect fit would play every time: let the next best join in until there are a few to choose from.
    const next = best > 1 && top.length < 3 ? scored.filter((s) => s.score === best - 1) : []
    return [...top, ...next].map((s) => s.ref)
  }

  private words(t: RecordedTrack): string[] {
    return `${t.label} ${t.about} ${(this.tags.get(t.ref) ?? []).join(' ')}`.toLowerCase().match(/[a-z]{3,}/g) ?? []
  }

  url(ref: string): string {
    return `tabletop-audio://${RECORDED_HOST}/${ref.slice(RECORDED_PREFIX.length)}.ogg`
  }

  /** The file for a tabletop-audio://music/ path: only files the list names. */
  fileFor(rel: string): string | null {
    const ref = `${RECORDED_PREFIX}${rel.replace(/\.ogg$/, '')}`
    return this.byRef.has(ref) ? path.join(this.root, `${ref.slice(RECORDED_PREFIX.length)}.ogg`) : null
  }
}
