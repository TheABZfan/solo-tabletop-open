import { EventEmitter } from 'node:events'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  NARRATOR_MODEL,
  NARRATOR_OPTION,
  NARRATOR_VOICE,
  calmCapitals,
  cleanPrefs,
  joinWithPause,
  noiseBreaks,
  soundNoises,
  spokenText,
  splitSentences,
  type NarratorClip,
  type NarratorPrefs,
  type NarratorStatus
} from '../shared/narrator'
import type { Table } from './table'
import { IPA_OPEN, applyPronunciations, ipaParts, upsertPronunciation, type Pronunciation } from '../shared/pronunciations'
import { lexicon } from './pronunciations'
import { ensurePhonemizer, hasPhonemizer } from './phonemizer'
import { applyHeteronyms, lookalikeChoices, type LookalikeChoice, type SoundHint } from '../shared/heteronyms'
import { tagWords } from './wordTags'

/**
 * The narrator voice in the main process: a text-to-speech engine (Kokoro-82M through kokoro-js,
 * running on the CPU), a queue that synthesises one sentence at a time, and a cache so the next
 * narration line can be made while the current one plays. The window plays the audio.
 */

export interface NarratorEngine {
  /** Download (first time only) and load the model. */
  load(onProgress: (pct: number) => void): Promise<void>
  synth(text: string, speed: number): Promise<{ pcm: Float32Array; sampleRate: number }>
  /** The model is already on this computer (nothing to download). */
  downloaded?(): boolean
}

/** Threads the narrator's speech engine may use: about half the cores, so the rest stay free for the app. */
export function narratorThreads(cores = os.availableParallelism?.() ?? os.cpus().length): number {
  return Math.max(1, Math.floor(cores / 2))
}

/** The pause after a noise inside a sentence, at normal speed. */
const NOISE_PAUSE_MS = 400

/** Kokoro-82M (fp32, the weights the player picked in the Voice Lab), cached in the app's data folder. */
export class KokoroEngine implements NarratorEngine {
  private tts: { generate(text: string, o: { voice: string; speed: number }): Promise<{ audio: Float32Array; sampling_rate: number }> } | null = null

  constructor(private cacheDir: string) {}

  downloaded(): boolean {
    return hasPhonemizer(this.cacheDir) && existsSync(path.join(this.cacheDir, ...NARRATOR_MODEL.split('/'), 'onnx', 'model.onnx'))
  }

  async load(onProgress: (pct: number) => void): Promise<void> {
    if (this.tts) return
    await ensurePhonemizer(this.cacheDir)
    const hf = await import('@huggingface/transformers')
    hf.env.cacheDir = this.cacheDir
    hf.env.allowLocalModels = false
    const { KokoroTTS } = await import('kokoro-js')
    const files = new Map<string, { loaded: number; total: number }>()
    const progress_callback = (p: { status: string; file?: string; loaded?: number; total?: number }): void => {
      if (p.status !== 'progress' || !p.file || !p.total) return
      files.set(p.file, { loaded: p.loaded ?? 0, total: p.total })
      let loaded = 0
      let total = 0
      for (const f of files.values()) {
        loaded += f.loaded
        total += f.total
      }
      onProgress(Math.round((loaded / total) * 100))
    }
    // As KokoroTTS.from_pretrained does (same model, fp32, CPU), but with the engine's threads capped at about half the
    // cores and no busy-waiting between operations: left to itself ONNX Runtime keeps its threads spinning, which took
    // the CPU from the window and the GM's console. Measured on the player's PC (16 threads), one long sentence: 750 ms and
    // 5.3 s of CPU before, 710 ms and 2.9 s of CPU after, the same audio.
    const [model, tokenizer] = await Promise.all([
      hf.StyleTextToSpeech2Model.from_pretrained(NARRATOR_MODEL, {
        dtype: 'fp32',
        device: 'cpu',
        progress_callback,
        session_options: { intraOpNumThreads: narratorThreads(), interOpNumThreads: 1, extra: { session: { intra_op: { allow_spinning: '0' } } } }
      } as Parameters<typeof hf.StyleTextToSpeech2Model.from_pretrained>[1]),
      hf.AutoTokenizer.from_pretrained(NARRATOR_MODEL, { progress_callback })
    ])
    this.tts = new KokoroTTS(model as never, tokenizer as never) as unknown as KokoroEngine['tts']
  }

  async synth(text: string, speed: number): Promise<{ pcm: Float32Array; sampleRate: number }> {
    if (!this.tts) throw new Error('The narrator voice is not loaded.')
    // A noise and what follows it are made apart, with a real pause between ("Hmm ... I wonder").
    const pieces = noiseBreaks(text)
    if (pieces.length > 1) {
      const made: { pcm: Float32Array; sampleRate: number }[] = []
      for (const p of pieces) made.push(await this.synth(p, speed))
      const { sampleRate } = made[0]
      return { pcm: joinWithPause(made.map((m) => m.pcm), sampleRate, NOISE_PAUSE_MS / speed), sampleRate }
    }
    // kokoro-js has no inline-phoneme syntax: a sentence with exact sounds (IPA) is turned into phonemes here.
    if (text.includes(IPA_OPEN)) return this.synthIpa(text, speed)
    const a = await this.tts.generate(text, { voice: NARRATOR_VOICE, speed })
    return { pcm: a.audio, sampleRate: a.sampling_rate }
  }

  private async synthIpa(text: string, speed: number): Promise<{ pcm: Float32Array; sampleRate: number }> {
    const tts = this.tts as unknown as {
      tokenizer: (s: string, o: { truncation: boolean }) => { input_ids: unknown }
      generate_from_ids(ids: unknown, o: { voice: string; speed: number }): Promise<{ audio: Float32Array; sampling_rate: number }>
    }
    const { phonemize } = (await import('phonemizer')) as { phonemize: (s: string, lang: string) => Promise<string[]> }
    const parts: string[] = []
    for (const p of ipaParts(text)) {
      if (p.ipa) parts.push(p.s)
      else if (/[A-Za-z0-9]/.test(p.s)) {
        // As kokoro-js does for British voices: espeak "en", then its letter fixes (r -> ɹ). Punctuation stays.
        const bits = p.s.split(/([;:,.!?…—"()]+)/)
        let ph = ''
        for (const b of bits) {
          if (!b.trim()) ph += b
          else if (/^[;:,.!?…—"()]+$/.test(b)) ph += b
          else {
            // The spaces around it stay: "pst! ˈəʊvə", not "pst!ˈəʊvə", which the voice runs together without a break.
            const said = (await phonemize(b, 'en')).join(' ').replace(/r/g, 'ɹ').replace(/x/g, 'k')
            ph += `${/^\s/.test(b) ? ' ' : ''}${said.trim()}${/\s$/.test(b) ? ' ' : ''}`
          }
        }
        parts.push(ph.trim())
      } else parts.push(p.s.trim())
    }
    const phonemes = parts.filter(Boolean).join(' ').replace(/\s+([;:,.!?…])/g, '$1')
    const { input_ids } = tts.tokenizer(phonemes, { truncation: true })
    const a = await tts.generate_from_ids(input_ids, { voice: NARRATOR_VOICE, speed })
    return { pcm: a.audio, sampleRate: a.sampling_rate }
  }
}

/** For tests: a soft tone, 90 ms per word, made at once. */
export class StubEngine implements NarratorEngine {
  readonly said: string[] = []
  async load(): Promise<void> {}
  async synth(text: string, speed: number): Promise<{ pcm: Float32Array; sampleRate: number }> {
    this.said.push(text)
    const rate = 8000
    const words = text.split(/\s+/).filter(Boolean).length
    const n = Math.round((rate * 0.09 * words) / speed)
    const pcm = new Float32Array(n)
    for (let i = 0; i < n; i++) pcm[i] = Math.sin((i / rate) * 2 * Math.PI * 220) * 0.1
    return { pcm, sampleRate: rate }
  }
}

const CACHE_MAX = 80

export class Narrator extends EventEmitter {
  private engine: NarratorEngine | null = null
  private loading: Promise<void> | null = null
  private chain: Promise<unknown> = Promise.resolve()
  private cache = new Map<string, Promise<NarratorClip>>()
  state: NarratorStatus['state'] = 'idle'
  progress = 0
  error: string | undefined
  prefs: NarratorPrefs = cleanPrefs(null)
  /** Every sentence sent to the engine, oldest first (tests). */
  readonly synthLog: string[] = []

  setEngine(e: NarratorEngine | null): void {
    this.engine = e
    this.loading = null
    this.cache.clear()
    this.state = 'idle'
    this.progress = 0
    this.error = undefined
  }

  setPrefs(p: Partial<NarratorPrefs>): void {
    this.prefs = cleanPrefs({ ...this.prefs, ...p })
  }

  status(on: boolean): NarratorStatus {
    let downloaded = this.state === 'ready'
    try {
      downloaded ||= this.engine?.downloaded?.() ?? !!this.engine
    } catch {
      // unknown: treat as not there
    }
    return { on, state: this.state, progress: this.state === 'downloading' ? this.progress : undefined, error: this.error, downloaded }
  }

  private set(state: NarratorStatus['state'], extra: { progress?: number; error?: string } = {}): void {
    this.state = state
    if (extra.progress !== undefined) this.progress = extra.progress
    this.error = extra.error
    this.emit('status')
  }

  /** Load the model (downloading it the first time). */
  warm(): Promise<void> {
    if (!this.engine) return Promise.reject(new Error('No narrator engine.'))
    if (this.loading) return this.loading
    const engine = this.engine
    this.set('loading')
    this.loading = engine
      .load((pct) => this.set('downloading', { progress: pct }))
      .then(() => this.set('ready'))
      .catch((err: Error) => {
        this.loading = null
        this.set('error', { error: err.message })
        throw err
      })
    return this.loading
  }

  /** One sentence as audio (made in turn with the others; cached). */
  sentence(text: string, speed = this.prefs.speed): Promise<NarratorClip> {
    const key = `${speed}|${text}`
    const hit = this.cache.get(key)
    if (hit) {
      this.cache.delete(key)
      this.cache.set(key, hit)
      return hit
    }
    const job = this.chain.then(async (): Promise<NarratorClip> => {
      try {
        await this.warm()
        this.synthLog.push(text)
        const { pcm, sampleRate } = await this.engine!.synth(text, speed)
        return { ok: true, pcm, sampleRate }
      } catch (err) {
        this.cache.delete(key)
        return { ok: false, error: (err as Error).message }
      }
    })
    this.chain = job
    this.cache.set(key, job)
    while (this.cache.size > CACHE_MAX) this.cache.delete(this.cache.keys().next().value as string)
    return job
  }

  /** Start making a line's sentences now, so they are ready when the window asks. */
  prepare(spoken: string): void {
    if (!this.engine || this.prefs.muted || !spoken) return
    for (const s of splitSentences(spoken)) void this.sentence(s)
  }
}

export const narrator = new Narrator()

export function narratorOn(t: Table | null): boolean {
  return t?.campaign.current?.options?.[NARRATOR_OPTION] === true
}

export async function setNarratorOn(t: Table, on: boolean): Promise<void> {
  await t.campaign.update((c) => ({ next: { ...c, options: { ...(c.options ?? {}), [NARRATOR_OPTION]: on } }, result: null }))
  if (on) void narrator.warm().catch(() => undefined)
}

/**
 * The text a say step reads aloud, or undefined (narrator off, or nothing left to say). Narration and characters'
 * lines alike, in the one narrator voice; a character's line is read without the speaker's name.
 */
export function narrationVoice(t: Table, step: { text: string; speaker?: string; sounds?: SoundHint[] }): string | undefined {
  if (!narratorOn(t)) return undefined
  if (step.sounds?.length) rememberSounds(step.text, step.sounds)
  return spokenFor(t, step.text) || undefined
}

/**
 * Sounds marked for look-alike words (lead: "led" or "leed"), per line: the GM's hints when it said the line,
 * then the player's clicks (for one time the word comes up). Kept for this run of the app so replays say it the same.
 */
const lineSounds = new Map<string, SoundHint[]>()
const LINE_SOUNDS_MAX = 400

export function rememberSounds(text: string, hints: SoundHint[]): void {
  lineSounds.delete(text)
  lineSounds.set(text, hints)
  while (lineSounds.size > LINE_SOUNDS_MAX) lineSounds.delete(lineSounds.keys().next().value as string)
}

/** The player picked a sound for one look-alike word in a line (`nth`: which time it comes up). */
export function pickLineSound(text: string, word: string, nth: number, as: string): void {
  const w = word.toLowerCase()
  const rest = (lineSounds.get(text) ?? []).filter((h) => !(h.word.toLowerCase() === w && h.nth === nth))
  rememberSounds(text, [...rest, { word: w, as, nth }])
}

export function soundsFor(text: string): SoundHint[] {
  return lineSounds.get(text) ?? []
}

/**
 * A line as the narrator says it: OOC, quote marks and symbols cut, noises ("Shh") as sounds, look-alike words given
 * their sound (marked or guessed), then the pronunciation list applied (read fresh, so a fix the player just saved counts; a
 * word on the list keeps the list's sound), and words in capitals calmed so they aren't spelled out.
 * `trying`: an entry being tried out, over the saved list.
 */
export function spokenFor(t: Table, text: string, trying?: Pronunciation): string {
  const spoken = spokenText(text)
  if (!spoken) return ''
  const list: Pronunciation[] = trying ? upsertPronunciation(lexicon(t), trying) : lexicon(t)
  const listed = new Set(list.map((p) => p.word.trim().toLowerCase()))
  return calmCapitals(applyPronunciations(applyHeteronyms(soundNoises(spoken, listed), soundsFor(text), listed, tagWords), list))
}

/** How each look-alike word in a line is being said now, and who decided (for the click-a-word box). */
export function lookalikesFor(t: Table, text: string): LookalikeChoice[] {
  const spoken = spokenText(text)
  if (!spoken) return []
  const listed = new Set(lexicon(t).map((p) => p.word.trim().toLowerCase()))
  return lookalikeChoices(soundNoises(spoken, listed), soundsFor(text), listed, tagWords)
}

/** A sequence is about to play: start making its spoken lines (narration and speech), in order. */
export function prepareNarration(t: Table, steps: { type: string; text?: string; speaker?: string; sounds?: SoundHint[] }[]): void {
  if (!narratorOn(t)) return
  for (const st of steps) {
    if (st.type !== 'say' || !st.text) continue
    if (st.sounds?.length) rememberSounds(st.text, st.sounds)
    narrator.prepare(spokenFor(t, st.text))
  }
}
