import * as Tone from 'tone'
import { FADE, SFX, type AudioView, type Playing, type SoundPlay, type SoundRecipe, type SoundSource } from '../../../shared/audio'
import { playSfx, setOffline, startAmbience, startFile, startMusic, type Sends, type Voice } from './synth'
import type { DiceThrowSegment } from '../../../shared/ipc'
import { soundOf, wetness, type DiceLook, type DiceTray } from '../../../shared/diceLook'
import type { DieKind } from '../../../shared/polyhedra'
import { diceView } from '../diceStore'
import { DICE_WEIGHT, clack, loadDiceBank, playThrow, slosh, smallRoom, type DiceBank } from './diceSounds'
import { recordedSetOf } from '../../../shared/recordedMusic'
import { normaliseGain, type LibraryGroup, type LibraryView } from '../../../shared/sfxLibrary'

/** The player's mixer settings (kept in localStorage). */
export interface Volumes {
  master: number
  ambience: number
  music: number
  effects: number
  muted: boolean
  /** The dice, knock by knock. */
  dice: number
  /** Clicks and ticks when the player presses buttons and tabs (from the sound library). */
  menu: number
  /** Footsteps and hooves when tokens move on the map. */
  footsteps: boolean
}

export const DEFAULT_VOLUMES: Volumes = { master: 0.8, ambience: 0.7, music: 0.55, effects: 0.85, muted: false, dice: 0.8, menu: 0.5, footsteps: true }
const KEY = 'audio.volumes'
/** In the app itself as data: the window may not fetch files. */
const DICE_FILES = import.meta.glob<string>('./dice/*.ogg', { eager: true, query: '?inline', import: 'default' })

export function readVolumes(): Volumes {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Volumes> | null
    const all = { ...DEFAULT_VOLUMES, ...(v ?? {}) }
    // It used to be a tick box.
    const dice: unknown = all.dice
    return { ...all, dice: typeof dice === 'number' ? dice : dice === false ? 0 : DEFAULT_VOLUMES.dice }
  } catch {
    return { ...DEFAULT_VOLUMES }
  }
}

export function writeVolumes(v: Volumes): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(v))
  } catch {
    // not remembered
  }
}

/** How far the music dips while the narrator speaks. */
const MUSIC_DUCK = 0.55

/** Slider 0..1 → gain (squared, so the slider feels even). */
const level = (v: number): number => Math.max(0, Math.min(1, v)) ** 2

type Ch = 'ambience' | 'music' | 'effects'

/** What the window played, newest last (read by the end-to-end tests). */
export const playedLog: string[] = []
function note(s: string): void {
  playedLog.push(s)
  if (playedLog.length > 200) playedLog.shift()
}

/**
 * The table's sound: three channels (ambience, music, effects) into a master with a limiter.
 * The main process says what should be playing (AudioView); this follows it with crossfades.
 */
export class AudioEngine {
  private built = false
  private master!: Tone.Gain
  private limiter!: Tone.Limiter
  private ch!: Record<Ch, Tone.Gain>
  /**
   * Each channel feeds the shared reverb through its own level, so a channel's slider turns
   * its echo down too. (The echo used to go straight to the master: with music's long
   * reverb, the Music slider barely changed anything.)
   */
  private rin!: Record<Ch, Tone.Gain>
  private sends: Record<Ch, Sends> = { ambience: { reverb: null }, music: { reverb: null }, effects: { reverb: null } }
  private now: Record<'ambience' | 'music', { key: string; voice: Voice } | null> = { ambience: null, music: null }
  private volumes: Volumes = readVolumes()
  /** The narrator is speaking: music dips a little. */
  private ducked = false
  private voice: Tone.Gain | null = null
  /** Menu clicks: their own level (the player's Menu sounds slider), through the master. */
  private menuOut!: Tone.Gain
  /** The dice: their own level too, and a little of the room round the table. */
  private diceOut!: Tone.Gain
  private diceIn!: AudioNode
  private bank: Promise<DiceBank> | null = null
  /** The player's sound effects library: name -> files (null: off or not found). */
  private library: LibraryView | null = null
  /** Decoded library files with the gain that brings each to its group's level. */
  private buffers = new Map<string, Promise<{ buf: AudioBuffer; gain: number } | null>>()
  private lastStep = 0
  onProblem: (msg: string) => void = () => undefined

  private build(): void {
    if (this.built) return
    this.built = true
    this.limiter = new Tone.Limiter(-2).toDestination()
    this.master = new Tone.Gain(0)
    this.master.connect(this.limiter)
    this.ch = { ambience: new Tone.Gain(0), music: new Tone.Gain(0), effects: new Tone.Gain(0) }
    for (const c of Object.values(this.ch)) c.connect(this.master)
    this.menuOut = new Tone.Gain(0)
    this.menuOut.connect(this.master)
    this.diceOut = new Tone.Gain(0)
    this.diceOut.connect(this.master)
    const ctx = Tone.getContext().rawContext as AudioContext
    const room = ctx.createGain()
    Tone.connect(room, this.diceOut)
    this.diceIn = smallRoom(ctx, room)
    const reverb = new Tone.Reverb({ decay: 3.2, preDelay: 0.02, wet: 1 })
    const back = new Tone.Gain(0.6)
    reverb.connect(back)
    back.connect(this.master)
    this.rin = { ambience: new Tone.Gain(0), music: new Tone.Gain(0), effects: new Tone.Gain(0) }
    for (const c of Object.values(this.rin)) c.connect(reverb)
    void reverb.ready
      .then(() => {
        for (const c of ['ambience', 'music', 'effects'] as const) this.sends[c].reverb = this.rin[c]
      })
      .catch(() => undefined)
    this.apply()
  }

  /** Wake the audio context (allowed without a click in this app). */
  async start(): Promise<void> {
    try {
      await Tone.start()
    } catch {
      // will retry on the next sound
    }
    this.build()
  }

  get settings(): Volumes {
    return this.volumes
  }

  setVolumes(v: Volumes): void {
    this.volumes = v
    writeVolumes(v)
    if (this.built) this.apply()
  }

  private apply(): void {
    const v = this.volumes
    this.master.gain.rampTo(v.muted ? 0 : level(v.master), 0.1)
    for (const c of ['ambience', 'music', 'effects'] as const) {
      const duck = c === 'music' && this.ducked ? MUSIC_DUCK : 1
      this.ch[c].gain.rampTo(level(v[c]) * duck, c === 'music' ? 0.4 : 0.1)
      this.rin[c].gain.rampTo(level(v[c]) * duck, c === 'music' ? 0.4 : 0.1)
    }
    this.menuOut.gain.rampTo(level(v.menu ?? DEFAULT_VOLUMES.menu), 0.05)
    this.diceOut.gain.rampTo(level(v.dice), 0.05)
  }

  /** Where the narrator's voice goes: through the master (so Mute silences it too), past the limiter. */
  narratorOut(): Tone.Gain | null {
    if (!this.built) return null
    if (!this.voice) {
      this.voice = new Tone.Gain(1)
      this.voice.connect(this.master)
    }
    return this.voice
  }

  /** Dip the music while the narrator speaks. */
  duck(on: boolean): void {
    if (this.ducked === on) return
    this.ducked = on
    if (this.built) this.apply()
  }

  /** A channel's level, dry and echo (for tests). */
  channelGain(c: Ch): { dry: number; echo: number } {
    return this.built ? { dry: this.ch[c].gain.value, echo: this.rin[c].gain.value } : { dry: 0, echo: 0 }
  }

  /** Output level of the master (0 when muted), for tests and the meter. */
  masterGain(): number {
    return this.built ? this.master.gain.value : 0
  }

  /** A recorded track finished (the window tells the table). */
  onMusicEnded: (key: string) => void = () => undefined

  private startVoice(channel: 'ambience' | 'music', p: Playing): (Voice & { level?: number }) | null {
    const dest = this.ch[channel]
    const src = p.source
    if ('url' in src) {
      // A recorded track plays once and the table moves on to the next; the player's own files and ambience loop.
      const once = channel === 'music' && !!recordedSetOf(p.ref)
      const v = startFile(src.url, dest, !once, (m) => this.onProblem(m))
      const began = Date.now()
      // One that "ends" at once couldn't be read: stay silent rather than race through the whole set.
      if (once) void v.ended.then(() => this.now.music?.key === p.key && Date.now() - began > 3000 && this.onMusicEnded(p.key))
      return src.gain ? { ...v, level: src.gain } : v
    }
    const r = src.recipe
    const sends = this.sends[channel]
    if (r.kind === 'ambience') return startAmbience(r, dest, sends)
    if (r.kind === 'music') return startMusic(r, dest, sends)
    // A one-shot on a loop channel: play it once.
    playSfx(r, dest, sends, { gain: p.volume })
    return null
  }

  /** Follow what the main process says should be playing. */
  sync(view: AudioView): void {
    void this.start().then(() => {
      for (const channel of ['ambience', 'music'] as const) {
        const want = view[channel]
        const have = this.now[channel]
        if ((want?.key ?? null) === (have?.key ?? null)) continue
        have?.voice.stop(FADE[channel])
        this.now[channel] = null
        if (!want) {
          note(`${channel}: off`)
          continue
        }
        try {
          const voice = this.startVoice(channel, want)
          if (voice) {
            voice.out.gain.rampTo(want.volume * (voice.level ?? 1), have ? FADE[channel] : 1.2)
            this.now[channel] = { key: want.key, voice }
          }
          note(`${channel}: ${want.ref}`)
        } catch (err) {
          this.onProblem(`Couldn't start ${want.label}: ${(err as Error).message}`)
        }
      }
    })
  }

  /** A one-shot on the effects channel. Returns its length in seconds. */
  play(sound: SoundPlay): number {
    if (!this.built) void this.start()
    if (!this.built) return 0
    note(`sound: ${sound.ref}`)
    const src = sound.source
    if ('url' in src && src.group) {
      this.playBuffer(src.url, src.group, sound.volume * (src.gain ?? 1), sound.pan, this.ch.effects)
      return 1.2
    }
    if ('url' in src) {
      const v = startFile(src.url, sound.pan ? this.panned(sound.pan) : this.ch.effects, false, (m) => this.onProblem(m))
      v.out.gain.value = sound.volume
      void v.ended.then(() => v.stop(0.05))
      return 1.5
    }
    if (src.recipe.kind !== 'sfx') return 0
    return playSfx(src.recipe, this.ch.effects, this.sends.effects, { gain: sound.volume, pan: sound.pan })
  }

  /** The dice recordings, decoded once. */
  private dice(): Promise<DiceBank> {
    return (this.bank ??= loadDiceBank(Tone.getContext().rawContext as AudioContext, (n) => DICE_FILES[`./dice/${n}.ogg`]))
  }

  /** A throw, knock by knock, as the window starts to show it. */
  throwDice(t: { segments: DiceThrowSegment[]; fps: number }, dice: { kind: DieKind; look: DiceLook }[], speed = 1, tray: DiceTray = diceView().tray): void {
    if (this.volumes.muted || this.volumes.dice <= 0) return
    const at = performance.now()
    void this.start()
      .then(() => this.dice())
      .then((bank) => {
        const ctx = Tone.getContext().rawContext as AudioContext
        note('sound: dice')
        playThrow(ctx, this.diceIn, bank, ctx.currentTime - (performance.now() - at) / 1000, t.segments, dice.map((d) => ({ sound: soundOf(d.look), size: DICE_WEIGHT[d.kind], wet: diceView().slosh ? wetness(d.look) : 0 })), tray, { fps: t.fps, speed })
      })
      .catch(() => this.onProblem("Couldn't play the dice."))
  }

  /** One die dropped beside another: what a look sounds like. */
  async tryDice(look: DiceLook, tray: DiceTray): Promise<void> {
    await this.start()
    const bank = await this.dice()
    const ctx = Tone.getContext().rawContext as AudioContext
    for (const [at, speed, onDie] of [[0.02, 130, 0], [0.17, 70, 0], [0.24, 60, 1], [0.33, 38, 0], [0.39, 20, 0]]) clack(ctx, this.diceIn, bank, ctx.currentTime + at, { sound: soundOf(look), speed, tray, onDie: !!onDie })
    if (diceView().slosh) for (const [at, k] of [[0.05, 1], [0.42, 0.6]]) slosh(ctx, this.diceIn, bank, ctx.currentTime + at, wetness(look) * k)
  }

  private panned(pan: number): Tone.ToneAudioNode {
    const p = new Tone.Panner(pan)
    p.connect(this.ch.effects)
    setTimeout(() => p.dispose(), 60000)
    return p
  }

  /** A sound by name (doors, dice, coins): the library's when it has one, else the built-in. */
  playNamed(name: string, volume = 0.8, pan?: number): void {
    if (this.playLibrary(name, volume, pan)) return
    const r = SFX[name]
    if (r) this.play({ ref: name, label: name, source: { recipe: r }, volume, ...(pan ? { pan } : {}) })
  }

  /** The player's sound effects library (sent by the main process; null when off or not found). */
  setLibrary(view: LibraryView | null): void {
    this.library = view
    this.buffers.clear()
    // Menu clicks should be instant: decode those few now.
    if (view) for (const [name, e] of Object.entries(view)) if (e.group === 'menu') for (const u of e.urls) void this.buffer(u, e.group)
    note(`library: ${view ? Object.keys(view).length : 0}`)
  }

  hasLibrary(name: string): boolean {
    return !!this.library?.[name]
  }

  /** Play a library sound on the effects channel. False when the library hasn't got it. */
  playLibrary(name: string, volume = 0.8, pan?: number): boolean {
    const e = this.library?.[name]
    if (!e || e.group === 'ambience' || !e.urls.length) return false
    if (!this.built) void this.start()
    if (!this.built) return true
    note(`sound: ${name}`)
    const url = e.urls[Math.floor(Math.random() * e.urls.length)]
    this.playBuffer(url, e.group, volume, pan, e.group === 'menu' ? this.menuOut : this.ch.effects)
    return true
  }

  /** One of the app's own small recordings (a data address), at a fixed level. */
  playOwn(url: string, volume: number): void {
    if (!this.built) void this.start()
    if (this.built) this.playBuffer(url, 'doors', volume, undefined, this.ch.effects)
  }

  /** A click or tick for the menus, at the player's Menu sounds level (silent without the library). */
  playMenu(name: string): void {
    const v = this.volumes
    if (v.muted || (v.menu ?? DEFAULT_VOLUMES.menu) <= 0) return
    if (!this.library?.[name]) return
    this.playLibrary(name, 1)
  }

  /** One footstep or hoof-fall: quiet, and never more than about twelve a second however many tokens move. */
  playStep(name: string, volume = 0.6, pan?: number): void {
    if (!this.volumes.footsteps || !this.library?.[name]) return
    const now = performance.now()
    if (now - this.lastStep < 80) return
    this.lastStep = now
    this.playLibrary(name, volume, pan)
  }

  /** Fetch and decode a library file once, and measure it: its loudest 100 ms and its peak. */
  private buffer(url: string, group: LibraryGroup): Promise<{ buf: AudioBuffer; gain: number } | null> {
    let p = this.buffers.get(url)
    if (!p) {
      const ctx = Tone.getContext().rawContext as AudioContext
      p = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`))))
        .then((data) => ctx.decodeAudioData(data))
        .then((buf) => {
          const m = measure(buf)
          return { buf, gain: normaliseGain(m.loudDb, m.peakDb, group) }
        })
        .catch(() => {
          this.onProblem(`Couldn't play ${decodeURIComponent(url.replace(/^.*?\/\/lib\//, ''))} from the sound library.`)
          return null
        })
      this.buffers.set(url, p)
    }
    return p
  }

  private playBuffer(url: string, group: LibraryGroup, volume: number, pan: number | undefined, dest: Tone.ToneAudioNode): void {
    void this.buffer(url, group).then((b) => {
      if (!b) return
      const ctx = Tone.getContext().rawContext as AudioContext
      const src = ctx.createBufferSource()
      src.buffer = b.buf
      const g = ctx.createGain()
      g.gain.value = b.gain * volume
      src.connect(g)
      let tail: AudioNode = g
      if (pan) {
        const pn = ctx.createStereoPanner()
        pn.pan.value = Math.max(-1, Math.min(1, pan))
        g.connect(pn)
        tail = pn
      }
      Tone.connect(tail, dest)
      src.onended = () => {
        src.disconnect()
        g.disconnect()
        if (tail !== g) tail.disconnect()
      }
      src.start()
    })
  }

  stopAll(): void {
    for (const channel of ['ambience', 'music'] as const) {
      this.now[channel]?.voice.stop(0.3)
      this.now[channel] = null
    }
  }
}

export const audio = new AudioEngine()

/** A decoded sound's loudest 100 ms (RMS) and its peak, in dBFS. */
export function measure(buf: AudioBuffer): { loudDb: number; peakDb: number } {
  const win = Math.max(1, Math.round(buf.sampleRate * 0.1))
  const chans = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i))
  const n = buf.length
  const windows: number[] = []
  let peak = 0
  for (let start = 0; start < n; start += win) {
    const end = Math.min(n, start + win)
    let sum = 0
    for (let i = start; i < end; i++) {
      let v = 0
      for (const c of chans) v += c[i]
      v /= chans.length
      sum += v * v
      const a = Math.abs(v)
      if (a > peak) peak = a
    }
    windows.push(Math.sqrt(sum / Math.max(1, end - start)))
  }
  windows.sort((a, b) => b - a)
  const top = windows.slice(0, Math.min(3, windows.length))
  const loud = top.reduce((a, b) => a + b, 0) / Math.max(1, top.length)
  const db = (x: number): number => 20 * Math.log10(Math.max(1e-6, x))
  return { loudDb: db(loud), peakDb: db(peak) }
}

/**
 * Render a recipe offline and measure it: used by the end-to-end tests to check every
 * built-in makes sound without clipping.
 */
export async function renderCheck(recipe: SoundRecipe, seconds: number): Promise<{ peak: number; rms: number }> {
  setOffline(true)
  const buf = await Tone.Offline(async () => {
    const out = new Tone.Gain(1).toDestination()
    const sends: Sends = { reverb: null }
    if (recipe.kind === 'sfx') playSfx(recipe, out, sends, { time: 0.05 })
    else if (recipe.kind === 'ambience') startAmbience(recipe, out, sends).out.gain.value = 1
    else startMusic(recipe, out, sends).out.gain.value = 1
  }, seconds).finally(() => setOffline(false))
  const arr = buf.toArray()
  const chans = Array.isArray(arr) ? arr : [arr]
  let peak = 0
  let sum = 0
  let n = 0
  for (const c of chans)
    for (let i = 0; i < c.length; i++) {
      const v = Math.abs(c[i])
      if (v > peak) peak = v
      sum += v * v
      n++
    }
  return { peak, rms: Math.sqrt(sum / Math.max(1, n)) }
}

export type { SoundSource }
