import path from 'node:path'
import { promises as fs, realpathSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import {
  AUDIO_EXTENSIONS,
  AMBIENCE,
  BUILT_IN_NAMES,
  MUSIC,
  MUSIC_ALIASES,
  MUSIC_SETS,
  MUSIC_TITLES,
  SFX,
  musicSetOf,
  SavedSoundSchema,
  SoundRecipeSchema,
  sfxDuration,
  stepTrack,
  type AudioView,
  type Playing,
  type SoundPlay,
  type SoundRecipe,
  type SoundSource
} from '../shared/audio'
import { TableError, describeIssues } from './jsonStore'
import { LIBRARY, type LibraryGroup } from '../shared/sfxLibrary'
import type { SoundLibrary } from './soundLibrary'
import { atomicWriteJson, exists, readText } from './fileStore'
import { libraryUrl } from './soundLibrary'
import type { RecordedMusic } from './recordedMusic'
import { recordedSetOf } from '../shared/recordedMusic'

/** The player's own audio files are served as tabletop-audio://file/<path inside their audio folder>. */
export const AUDIO_SCHEME = 'tabletop-audio'

/** Sets only the recorded music has, and the original set nearest to each. */
const ONLY_RECORDED: Record<string, string> = { skirmish: 'combat', court: 'town', metal: 'boss' }

const NAME_RE = /^[a-z0-9][a-z0-9_-]{0,59}$/

/** About how long library one-shots last, by group (seconds), for step timing. */
const LIBRARY_SECONDS: Partial<Record<LibraryGroup, number>> = {
  weapons: 0.7,
  spells: 1.4,
  doors: 1.5,
  torch: 1.4,
  work: 0.8,
  horse: 0.5,
  footsteps: 0.5,
  menu: 0.3
}

function inside(root: string, p: string): boolean {
  const rel = path.relative(root, p)
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel)
}

function audioExt(p: string): boolean {
  return (AUDIO_EXTENSIONS as readonly string[]).includes(path.extname(p).toLowerCase())
}

/** The real file for a path inside the audio folder, or null if it must not be used. */
export function resolveAudioPath(audioDir: string | null, rel: string): string | null {
  if (!audioDir || !rel || rel.length > 400 || /[\0]/.test(rel)) return null
  const clean = rel.replace(/\\/g, '/').replace(/^\/+/, '')
  if (clean.split('/').some((s) => s === '..' || s === '')) return null
  if (!audioExt(clean)) return null
  const root = path.resolve(audioDir)
  const file = path.resolve(root, clean)
  if (!inside(root, file)) return null
  try {
    const real = realpathSync(file)
    if (!inside(realpathSync(root), real)) return null
    return real
  } catch {
    return null
  }
}

/** The file a tabletop-audio:// URL points at, or null. */
export function audioFileForUrl(audioDir: string | null, url: string): string | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (u.protocol !== `${AUDIO_SCHEME}:` || u.hostname !== 'file' || u.search || u.username || u.password) return null
  let rel: string
  try {
    rel = decodeURIComponent(u.pathname.replace(/^\/+/, ''))
  } catch {
    return null
  }
  return resolveAudioPath(audioDir, rel)
}

export function audioUrl(rel: string): string {
  return `${AUDIO_SCHEME}://file/${rel.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/')}`
}

export interface AudioFile {
  path: string
  /** Folder names, lower case, as tags. */
  tags: string[]
  bytes: number
  seconds?: number
}

/** Every audio file in the folder (up to 3000), paths with forward slashes. */
export async function listAudioFiles(audioDir: string | null, limit = 3000): Promise<AudioFile[]> {
  if (!audioDir) return []
  const out: AudioFile[] = []
  const walk = async (dir: string, rel: string, depth: number): Promise<void> => {
    if (depth > 8 || out.length >= limit) return
    let entries: import('node:fs').Dirent[]
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    entries.sort((a, b) => a.name.localeCompare(b.name))
    for (const e of entries) {
      if (out.length >= limit) return
      if (e.name.startsWith('.')) continue
      const r = rel ? `${rel}/${e.name}` : e.name
      if (e.isDirectory()) await walk(path.join(dir, e.name), r, depth + 1)
      else if (e.isFile() && audioExt(e.name)) {
        let bytes = 0
        try {
          bytes = (await fs.stat(path.join(dir, e.name))).size
        } catch {
          continue
        }
        out.push({ path: r, tags: rel ? rel.toLowerCase().split('/') : [], bytes })
      }
    }
  }
  await walk(path.resolve(audioDir), '', 0)
  return out
}

export function titleCase(name: string): string {
  return name.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

export const CueSchema = z.object({
  name: z.string().min(1).max(60),
  ambience: z.string().max(400).nullable().optional().describe('Ambience to crossfade to, or null for silence'),
  music: z.string().max(400).nullable().optional().describe('Music to crossfade to, or null for silence'),
  sounds: z.array(z.string().max(400)).max(8).optional().describe('One-shot sounds to play'),
  stop: z.enum(['all', 'ambience', 'music']).optional(),
  volume: z.number().min(0).max(1).optional().describe('Level for the new ambience/music (default 1)'),
  note: z.string().max(300).optional().describe('For you: when to use it')
})
export type Cue = z.infer<typeof CueSchema>

export const CueListSchema = z.object({
  schemaVersion: z.literal(1),
  name: z.string().min(1).max(60),
  cues: z.array(CueSchema).min(1).max(60)
})
export type CueList = z.infer<typeof CueListSchema>

interface Saved {
  ref: string
  volume: number
  byPlayer?: boolean
}

const StateSchema = z.object({
  schemaVersion: z.literal(1),
  ambience: z.object({ ref: z.string(), volume: z.number() }).nullable(),
  music: z.object({ ref: z.string(), volume: z.number(), byPlayer: z.boolean().optional() }).nullable(),
  /** The player ticked "Keep my pick": the GM's music changes are skipped. */
  musicHeld: z.boolean().optional(),
  /** Their Loop and Shuffle buttons (shuffle is on unless they turned it off). */
  musicLoop: z.boolean().optional(),
  musicInOrder: z.boolean().optional(),
  /** The music from before the fight that is on, and whether the player turned the music off themselves. */
  beforeFight: z.string().nullable().optional(),
  playerStopped: z.boolean().optional()
})

/** Which sound plays for a built-in effect preset: at the start, and when it hits. */
export const EFFECT_SOUNDS: Record<string, { start?: string; hit?: string; miss?: string }> = {
  arrow: { start: 'bow', hit: 'arrow-hit', miss: 'arrow-blocked' },
  bolt: { start: 'bow', hit: 'arrow-hit', miss: 'arrow-blocked' },
  stone: { start: 'sword-miss', hit: 'punch' },
  'bolt-fire': { start: 'fire-whoosh', hit: 'explosion' },
  'bolt-frost': { start: 'magic-cast', hit: 'frost' },
  'bolt-acid': { start: 'magic-cast', hit: 'poison-hiss' },
  darts: { start: 'magic-cast', hit: 'arrow-hit' },
  'ray-lightning': { start: 'lightning' },
  'ray-frost': { start: 'frost' },
  'ray-radiant': { start: 'heal-chime' },
  'cone-fire': { start: 'fire-whoosh' },
  'cone-frost': { start: 'frost' },
  'cone-poison': { start: 'poison-hiss' },
  'burst-fire': { start: 'explosion' },
  'burst-thunder': { start: 'thunder' },
  'burst-holy': { start: 'heal-chime' },
  'burst-shadow': { start: 'growl' },
  'healing-glow': { start: 'heal-chime' },
  mark: { start: 'magic-cast' },
  'poison-cloud': { start: 'poison-hiss' },
  slash: { start: 'sword-hit', miss: 'sword-parry' },
  pierce: { start: 'arrow-hit', miss: 'sword-miss' },
  bludgeon: { start: 'punch', miss: 'sword-miss' },
  bite: { start: 'bite' },
  fireball: { start: 'fireball' },
  'meteor-swarm': { start: 'meteor-swarm' },
  'flame-strike': { start: 'fire-whoosh' },
  sunbeam: { start: 'heal-chime' },
  'lightning-bolt': { start: 'lightning' },
  'chain-lightning': { start: 'lightning' },
  'ice-storm': { start: 'ice-barrage' },
  'call-lightning': { start: 'lightning' },
  'cone-of-cold': { start: 'ice-freeze' },
  'dragon-fire': { start: 'fire-whoosh' },
  thunderwave: { start: 'thunder' },
  'ruinous-wave': { start: 'thunder' },
  shatter: { start: 'thunder' },
  disintegrate: { start: 'magic-cast' },
  'eldritch-blast': { start: 'magic-cast', hit: 'explosion' },
  'scorching-ray': { start: 'fire-whoosh', hit: 'explosion' },
  blight: { start: 'poison-hiss' },
  'circle-of-death': { start: 'growl' },
  sunburst: { start: 'heal-chime' }
}

export interface Resolved {
  ref: string
  label: string
  source: SoundSource
  kind: SoundRecipe['kind'] | 'file'
  /** Seconds, for one-shots made from recipes. */
  seconds?: number
}

/**
 * The GM's sound desk: what plays on the ambience and music channels (saved in
 * audio/state.json so it comes back after a restart), saved recipes and cue lists in
 * the campaign, and the player's own audio folder.
 */
export class AudioDesk {
  private state: { ambience: Playing | null; music: Playing | null } = { ambience: null, music: null }
  /** The player's "Keep my pick": while on, the GM can't change or stop the music. */
  musicHeld = false
  musicLoop = false
  musicShuffle = true
  /** The GM has chosen music themselves since the player's last message: the app then leaves it alone (autoMusic.ts). */
  gmChose = false
  /** What to go back to when the fight is over: a set, or one of the player's files. */
  beforeFight: string | null = null
  /** The player turned the music off: only they or the GM starts it again. */
  playerStopped = false
  /** Messages from the player since the music last changed. */
  private prompts = 0
  problem: string | null = null
  private durations = new Map<string, number>()

  constructor(
    readonly campaignDir: string,
    private audioDir: () => string | null,
    private library: () => SoundLibrary | null = () => null,
    private recordedMusic: () => RecordedMusic | null = () => null
  ) {}

  /** The recorded-instrument music. While it is there, the GM's music comes only from it. */
  get recorded(): RecordedMusic | null {
    return this.recordedMusic()
  }

  /** The sound effects library, when it is on and found. */
  get soundLibrary(): SoundLibrary | null {
    const l = this.library()
    return l?.active ? l : null
  }

  get folder(): string | null {
    return this.audioDir()
  }

  private get stateFile(): string {
    return path.join(this.campaignDir, 'audio', 'state.json')
  }

  async load(): Promise<void> {
    try {
      const r = StateSchema.safeParse(JSON.parse(await readText(this.stateFile)))
      if (!r.success) return
      this.musicHeld = r.data.musicHeld ?? false
      this.musicLoop = r.data.musicLoop ?? false
      this.musicShuffle = !r.data.musicInOrder
      this.beforeFight = r.data.beforeFight ?? null
      this.playerStopped = r.data.playerStopped ?? false
      for (const ch of ['ambience', 'music'] as const) {
        const s = r.data[ch]
        if (!s) continue
        try {
          this.state[ch] = await this.playing(s.ref, s.volume, ch, ch === 'music' && r.data.music?.byPlayer ? 'player' : 'gm')
          if (ch === 'music') this.heard(this.state[ch]!.ref)
        } catch {
          // a sound that's gone: stay silent
        }
      }
    } catch {
      // no state yet
    }
  }

  private async save(): Promise<void> {
    const plain = (p: Playing | null): Saved | null => (p ? { ref: p.ref, volume: p.volume, ...(p.byPlayer ? { byPlayer: true } : {}) } : null)
    await atomicWriteJson(this.stateFile, { schemaVersion: 1, ambience: plain(this.state.ambience), music: plain(this.state.music), ...this.musicSwitches(), ...(this.beforeFight ? { beforeFight: this.beforeFight } : {}), ...(this.playerStopped ? { playerStopped: true } : {}) })
  }

  private musicSwitches(): Pick<AudioView, 'musicHeld' | 'musicLoop' | 'musicInOrder'> {
    return { ...(this.musicHeld ? { musicHeld: true } : {}), ...(this.musicLoop ? { musicLoop: true } : {}), ...(this.musicShuffle ? {} : { musicInOrder: true }) }
  }

  view(): AudioView {
    return { ambience: this.state.ambience, music: this.state.music, ...this.musicSwitches() }
  }

  /** The player's Loop and Shuffle buttons. */
  async musicMode(mode: { loop?: boolean; shuffle?: boolean }): Promise<void> {
    this.musicLoop = mode.loop ?? this.musicLoop
    this.musicShuffle = mode.shuffle ?? this.musicShuffle
    await this.save()
  }

  /** The track the player's Next (1) or Previous (-1) button goes to in the list they are looking at. With shuffle on, Previous is the one heard before. */
  stepMusic(list: string[], dir: 1 | -1): string | null {
    const cur = this.state.music?.ref ?? null
    if (this.musicShuffle && dir === 1) return this.shuffled(list, cur)
    if (this.musicShuffle && this.played.length > 1) {
      const before = this.played[this.played.length - 2]
      if (list.includes(before)) {
        this.played.splice(-2)
        return before
      }
    }
    return stepTrack(list, cur, dir)
  }

  /** Another track of the list than this one. */
  private shuffled(list: string[], cur: string | null): string | null {
    const others = list.filter((t) => t !== cur)
    return others.length ? this.pickTrack(others) : (list[0] ?? null)
  }

  /** The player's "Keep my pick" box. */
  async holdMusic(on: boolean): Promise<void> {
    if (this.musicHeld === on) return
    this.musicHeld = on
    await this.save()
  }

  /** The player sent a message: how many there have been since the music last changed. */
  newPrompt(): number {
    this.gmChose = false
    return ++this.prompts
  }

  /**
   * The app changes the music with the story: to a track of the set that fits the words and wasn't heard lately, else to any
   * other of the set. Null when it stays as it is.
   */
  async follow(ref: string, set: string | null): Promise<Playing | null> {
    if (this.musicHeld || this.playerStopped) return null
    const cur = this.state.music?.ref
    const curSet = cur && (recordedSetOf(cur) ?? musicSetOf(cur))
    if (set && curSet && (curSet === set || (!this.recorded && curSet === ONLY_RECORDED[set]))) return null
    const all = set ? this.recorded?.matches(set) : null
    if (all) {
      const lately = this.recentTracks.slice(-40)
      const fresh = (this.recorded!.matches(ref) ?? all).filter((t) => !lately.includes(t))
      ref = this.pickTrack(fresh.length ? fresh : all)
    }
    const r = await this.set('music', ref).catch(() => null)
    return r?.changed ? r.now : null
  }

  describe(): string {
    const a = this.state.ambience
    const m = this.state.music
    return `Sound: ambience ${a ? `"${a.label}" (${a.ref})` : 'off'}; music ${m ? `"${m.label}" (${m.ref})` : 'off'}${this.musicHeld ? ' (the player is choosing the music: "Keep my pick" is on, so play_music and music cues are skipped)' : ''}.${this.problem ? ` Problem: ${this.problem}` : ''}`
  }

  /**
   * A recipe name (built in or saved in audio/recipes/), "file:<path in the audio folder>", or a recorded track ("music:<set>/<track>",
   * or its title). With the recorded music there, the GM's music comes only from it: a set name or an original track plays a recorded one
   * of that set. The original tracks stay for the player's own picks.
   */
  async resolve(ref: string, channel?: 'ambience' | 'music', by: 'gm' | 'player' = 'gm'): Promise<Resolved> {
    const r = ref.trim()
    const rec = this.recorded
    if (channel === 'music' || /^music:/i.test(r)) {
      const fits = rec?.matches((by === 'gm' && musicSetOf(r.toLowerCase())) || r)
      const track = rec?.track(fits ? this.pickTrack(fits) : r)
      if (rec && track) return { ref: track.ref, label: track.label, source: { url: rec.url(track.ref) }, kind: 'file' }
      if (/^music:/i.test(r)) throw new TableError(`There is no recorded track "${r}". Ask for a set (${(rec?.sets ?? MUSIC_SETS).map((s) => s.name).join(', ')}), or see list_audio_files.`)
      // The original music has fewer sets, and no tags to pick by.
      const plain = rec ? null : /^([a-z]+)\s*(?::.*)?$/i.exec(r)?.[1].toLowerCase()
      const known = plain && (ONLY_RECORDED[plain] ?? plain)
      if (known && known !== r.toLowerCase() && MUSIC_SETS.some((m) => m.name === known)) return this.resolve(known, channel, by)
    }
    if (/^file:/i.test(r)) {
      const rel = r.slice(5).trim()
      const folder = this.audioDir()
      if (!folder) throw new TableError('No audio folder is set. The player can choose one in the app settings.')
      const file = resolveAudioPath(folder, rel)
      if (!file) throw new TableError(`There is no audio file "${rel}" in the audio folder. Call list_audio_files to see what's there.`)
      const clean = rel.replace(/\\/g, '/').replace(/^\/+/, '')
      return { ref: `file:${clean}`, label: titleCase(path.basename(clean, path.extname(clean))), source: { url: audioUrl(clean) }, kind: 'file' }
    }
    // "synth:<name>": the app's own sound, even where the library has one of that name.
    const synth = /^synth:/i.test(r)
    let name = (synth ? r.slice(6).trim() : r).toLowerCase()
    if (!synth && channel !== 'music') {
      const lib = this.soundLibrary?.entry(name)
      if (lib) {
        const file = lib.found[Math.floor(this.random() * lib.found.length)]
        return {
          ref: name,
          label: lib.label,
          source: { url: libraryUrl(file), group: lib.group, ...(lib.gain ? { gain: lib.gain } : {}) },
          kind: lib.kind,
          seconds: lib.kind === 'sfx' ? (LIBRARY_SECONDS[lib.group] ?? 1) : undefined
        }
      }
      // A library-only name with the library off or missing: its stand-in.
      const known = LIBRARY[name]
      if (known && !SFX[name] && !AMBIENCE[name]) {
        if (known.fallback) return this.resolve(`synth:${known.fallback}`, channel)
        throw new TableError(`"${name}" is in the player's sound effects library, which is ${this.library()?.root ? 'switched off' : 'not found'}. Use a built-in sound instead.`)
      }
    }
    // "tavern" is both an ambience and a music set: the channel decides.
    const set = MUSIC_SETS.find((m) => m.name === name)
    if (set && (channel === 'music' || (!SFX[name] && !AMBIENCE[name]))) name = this.pickTrack(set.tracks)
    name = MUSIC_ALIASES[name] ?? name
    const built = SFX[name] ?? AMBIENCE[name] ?? MUSIC[name]
    if (built) {
      const label = MUSIC_TITLES[name] ?? titleCase(name)
      return { ref: name, label, source: { recipe: built }, kind: built.kind, seconds: built.kind === 'sfx' ? sfxDuration(built) : undefined }
    }
    if (!NAME_RE.test(name)) throw new TableError(`"${ref}" is not a sound name. Use a built-in name, a saved recipe, or "file:<path>".`)
    const saved = await this.loadSaved(name)
    if (saved?.recipe.kind === 'music' && rec && by === 'gm') {
      throw new TableError(`"${name}" is an old music recipe; music now comes from the recorded sets: ${rec.sets.map((s) => s.name).join(', ')}. Ask for one of those.`)
    }
    if (!saved) {
      throw new TableError(
        `There is no sound "${ref}". Built in: ambience ${BUILT_IN_NAMES.ambience.join(', ')}; music sets ${BUILT_IN_NAMES.music.join(', ')} (or a track like combat-3); ` +
          `effects ${BUILT_IN_NAMES.sfx.join(', ')}. Or save one with save_sound, or use "file:<path>" for one of the player's files.`
      )
    }
    return {
      ref: name,
      label: saved.label ?? titleCase(saved.name),
      source: { recipe: saved.recipe },
      kind: saved.recipe.kind,
      seconds: saved.recipe.kind === 'sfx' ? sfxDuration(saved.recipe) : undefined
    }
  }

  /** Tracks played lately (newest last), so a set doesn't repeat itself. */
  private recentTracks: string[] = []
  /** The music as it was played (newest last), for going back. */
  private played: string[] = []

  /** One of a set's tracks, not one of those heard lately (the last half of the set). */
  private pickTrack(tracks: string[]): string {
    const lately = this.recentTracks.filter((t) => tracks.includes(t)).slice(-Math.floor(tracks.length / 2))
    const fresh = tracks.filter((t) => !lately.includes(t))
    const from = fresh.length ? fresh : tracks
    return from[Math.floor(this.random() * from.length)]
  }

  /** Random numbers for picking tracks (tests replace it). */
  random: () => number = Math.random

  private heard(ref: string): void {
    if (this.played.at(-1) !== ref) this.played = [...this.played, ref].slice(-100)
    if (!MUSIC[ref] && !recordedSetOf(ref)) return
    this.recentTracks = [...this.recentTracks.filter((t) => t !== ref), ref].slice(-200)
  }

  private async loadSaved(name: string): Promise<z.infer<typeof SavedSoundSchema> | null> {
    const file = path.join(this.campaignDir, 'audio', 'recipes', `${name}.json`)
    if (!(await exists(file))) return null
    let json: unknown
    try {
      json = JSON.parse(await readText(file))
    } catch (err) {
      throw new TableError(`audio/recipes/${name}.json is not valid JSON: ${(err as Error).message}`)
    }
    const r = SavedSoundSchema.safeParse(json)
    if (!r.success) throw new TableError(`audio/recipes/${name}.json has problems: ${describeIssues(r.error.issues, json)}`)
    return r.data
  }

  async saveRecipe(name: string, recipe: unknown, label?: string): Promise<{ name: string; kind: string; created: boolean }> {
    const n = name.trim().toLowerCase()
    if (!NAME_RE.test(n)) throw new TableError('Recipe names use lower-case letters, digits, - and _ (up to 60).')
    if (SFX[n] || AMBIENCE[n] || LIBRARY[n] || MUSIC[n] || MUSIC_ALIASES[n] || MUSIC_SETS.some((m) => m.name === n)) throw new TableError(`"${n}" is a built-in name; pick another so both stay usable.`)
    const r = SoundRecipeSchema.safeParse(recipe)
    if (!r.success) throw new TableError(`The recipe has problems: ${describeIssues(r.error.issues, recipe)}`)
    if (r.data.kind === 'music' && this.recorded) throw new TableError(`Music comes from the recorded sets now (${this.recorded.sets.map((s) => s.name).join(', ')}): use play_music with a set name. Recipes still work for ambience and sound effects.`)
    const file = path.join(this.campaignDir, 'audio', 'recipes', `${n}.json`)
    const created = !(await exists(file))
    await atomicWriteJson(file, { schemaVersion: 1, name: n, ...(label ? { label } : {}), recipe: r.data })
    return { name: n, kind: r.data.kind, created }
  }

  async savedNames(): Promise<{ name: string; kind: string }[]> {
    const dir = path.join(this.campaignDir, 'audio', 'recipes')
    let files: string[] = []
    try {
      files = (await fs.readdir(dir)).filter((f) => f.endsWith('.json'))
    } catch {
      return []
    }
    const out: { name: string; kind: string }[] = []
    for (const f of files.sort()) {
      const name = f.slice(0, -5).toLowerCase()
      try {
        const s = await this.loadSaved(name)
        if (s) out.push({ name, kind: s.recipe.kind })
      } catch {
        out.push({ name, kind: 'broken' })
      }
    }
    return out
  }

  async playing(ref: string, volume: number, channel: 'ambience' | 'music', by: 'gm' | 'player' = 'gm'): Promise<Playing> {
    const r = await this.resolve(ref, channel, by)
    if (r.kind === 'sfx') throw new TableError(`"${r.ref}" is a one-shot sound effect; use play_sound for it.`)
    if (r.kind !== 'file' && r.kind !== channel) {
      throw new TableError(`"${r.ref}" is ${r.kind === 'music' ? 'music' : 'an ambience'}; use ${r.kind === 'music' ? 'play_music' : 'set_ambience'} for it.`)
    }
    return { key: randomBytes(5).toString('hex'), ref: r.ref, label: r.label, source: r.source, volume, ...(by === 'player' ? { byPlayer: true } : {}) }
  }

  /**
   * Change a channel. Returns false if it was already playing that. The GM's music changes
   * are skipped (held: true) while the player has "Keep my pick" on; the player's own picks pass `by: 'player'`.
   */
  async set(
    channel: 'ambience' | 'music',
    ref: string | null,
    volume = 1,
    restart = false,
    by: 'gm' | 'player' = 'gm'
  ): Promise<{ changed: boolean; now: Playing | null; held?: boolean }> {
    const cur = this.state[channel]
    if (channel === 'music' && this.musicHeld && by === 'gm') {
      if (ref !== null) await this.playing(ref, volume, channel) // still report a bad name
      return { changed: false, now: cur, held: true }
    }
    if (ref === null) {
      if (!cur) return { changed: false, now: null }
      this.state[channel] = null
      if (channel === 'music') {
        this.playerStopped = by === 'player'
        this.prompts = 0
      }
      await this.save()
      return { changed: true, now: null }
    }
    // A set name while one of its tracks is already playing: keep that track.
    const asked = ref.trim().toLowerCase()
    const curSet = cur && (!this.recorded || cur.byPlayer) ? musicSetOf(cur.ref) : null
    const sameSet = channel === 'music' && cur && (curSet === asked || (asked !== cur.ref && this.recorded?.matches(asked)?.includes(cur.ref)))
    const p = sameSet && !restart ? { ...cur!, key: randomBytes(5).toString('hex') } : await this.playing(ref, volume, channel, by)
    if (cur && cur.ref === p.ref && !restart) {
      if (cur.volume !== volume) {
        this.state[channel] = { ...cur, volume, key: p.key }
        await this.save()
        return { changed: true, now: this.state[channel] }
      }
      return { changed: false, now: cur }
    }
    this.state[channel] = p
    this.heard(p.ref)
    if (channel === 'music') {
      this.playerStopped = false
      this.prompts = 0
    }
    await this.save()
    return { changed: true, now: p }
  }

  /**
   * A recorded track has come to its end in the window: go round again (Loop), or on to another of its set.
   * The key says which start of which track ended, so a late message changes nothing.
   */
  async musicEnded(key: string): Promise<boolean> {
    const cur = this.state.music
    const set = recordedSetOf(cur?.ref)
    if (!cur || !set || cur.key !== key) return false
    const by = cur.byPlayer ? 'player' : 'gm'
    const list = this.recorded?.set(set)?.tracks.map((t) => t.ref) ?? []
    const next = this.musicLoop ? cur.ref : this.musicShuffle ? this.shuffled(list, cur.ref) : stepTrack(list, cur.ref, 1)
    this.state.music = next ? await this.playing(next, cur.volume, 'music', by).catch(() => null) : null
    if (this.state.music) this.heard(this.state.music.ref)
    await this.save()
    return true
  }

  async oneShot(ref: string, volume = 1, pan?: number): Promise<SoundPlay & { seconds: number }> {
    const r = await this.resolve(ref)
    if (r.kind === 'ambience' || r.kind === 'music') throw new TableError(`"${r.ref}" is ${r.kind}; use ${r.kind === 'music' ? 'play_music' : 'set_ambience'}.`)
    const d = r.kind === 'file' ? this.durations.get(r.ref.slice(5)) : r.seconds
    return { ref: r.ref, label: r.label, source: r.source, volume, ...(pan ? { pan } : {}), seconds: d ?? 1.5 }
  }

  // ---------------------------------------------------------------- cue lists

  private cueFile(name: string): string {
    return path.join(this.campaignDir, 'audio', 'cues', `${name}.json`)
  }

  async saveCueList(list: { name: string; cues: Cue[] }): Promise<{ name: string; created: boolean; problems: string[] }> {
    const n = list.name.trim().toLowerCase()
    if (!NAME_RE.test(n)) throw new TableError('Cue list names use lower-case letters, digits, - and _ (up to 60).')
    const problems: string[] = []
    for (const c of list.cues) {
      const refs = [...(['ambience', 'music'] as const).map((ch) => ({ ref: c[ch], ch })), ...(c.sounds ?? []).map((ref) => ({ ref, ch: undefined }))]
      for (const { ref, ch } of refs) {
        if (!ref) continue
        try {
          await this.resolve(ref, ch)
        } catch (err) {
          problems.push(`cue "${c.name}": ${(err as Error).message}`)
        }
      }
    }
    if (problems.length) throw new TableError(`Not saved: ${problems.slice(0, 4).join(' ')}`)
    const file = this.cueFile(n)
    const created = !(await exists(file))
    await atomicWriteJson(file, { schemaVersion: 1, name: n, cues: list.cues })
    return { name: n, created, problems }
  }

  async cueList(name: string): Promise<CueList> {
    const n = name.trim().toLowerCase()
    if (!NAME_RE.test(n)) throw new TableError(`"${name}" is not a cue list name.`)
    const file = this.cueFile(n)
    if (!(await exists(file))) {
      const lists = await this.cueListNames()
      throw new TableError(`There is no cue list "${name}". Lists: ${lists.join(', ') || 'none yet (save one with save_cue_list)'}.`)
    }
    let json: unknown
    try {
      json = JSON.parse(await readText(file))
    } catch (err) {
      throw new TableError(`audio/cues/${n}.json is not valid JSON: ${(err as Error).message}`)
    }
    const r = CueListSchema.safeParse(json)
    if (!r.success) throw new TableError(`audio/cues/${n}.json has problems: ${describeIssues(r.error.issues, json)}`)
    return r.data
  }

  async findCue(list: string, cue: string): Promise<Cue> {
    const l = await this.cueList(list)
    const c = l.cues.find((x) => x.name.toLowerCase() === cue.trim().toLowerCase())
    if (!c) throw new TableError(`Cue list "${l.name}" has no cue "${cue}". Cues: ${l.cues.map((x) => x.name).join(', ')}.`)
    return c
  }

  async cueListNames(): Promise<string[]> {
    try {
      return (await fs.readdir(path.join(this.campaignDir, 'audio', 'cues')))
        .filter((f) => f.endsWith('.json'))
        .map((f) => f.slice(0, -5))
        .sort()
    } catch {
      return []
    }
  }

  async files(): Promise<AudioFile[]> {
    const list = await listAudioFiles(this.audioDir())
    return list.map((f) => (this.durations.has(f.path) ? { ...f, seconds: this.durations.get(f.path) } : f))
  }

  /** Music the player can pick besides the built-in sets: recipes saved in the campaign, and files in their folder. */
  async ownMusic(): Promise<{ ref: string; label: string; group: 'saved' | 'file' }[]> {
    const out: { ref: string; label: string; group: 'saved' | 'file' }[] = []
    for (const s of await this.savedNames()) {
      if (s.kind !== 'music') continue
      try {
        const r = await this.loadSaved(s.name)
        out.push({ ref: s.name, label: r?.label ?? titleCase(s.name), group: 'saved' })
      } catch {
        // broken recipe: leave it out
      }
    }
    for (const f of (await this.files()).slice(0, 500)) {
      out.push({ ref: `file:${f.path}`, label: titleCase(path.basename(f.path, path.extname(f.path))), group: 'file' })
    }
    return out
  }

  rememberDurations(d: Record<string, number>): void {
    for (const [k, v] of Object.entries(d)) if (Number.isFinite(v) && v > 0) this.durations.set(k, v)
  }

  knownDuration(rel: string): number | undefined {
    return this.durations.get(rel)
  }
}
