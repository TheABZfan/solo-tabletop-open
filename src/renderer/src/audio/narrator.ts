import { useEffect, useState } from 'react'
import * as Tone from 'tone'
import { audio } from './engine'
import { cleanPrefs, splitSentences, type NarratorPrefs, type NarratorStatus } from '../../../shared/narrator'
import type { Pronunciation } from '../../../shared/pronunciations'

/**
 * Plays the narrator's voice in the window: asks the main process for each sentence (it makes them
 * one at a time, ahead of time where it can) and plays them back to back through the sound engine.
 */

const KEY = 'narrator.prefs'
/** If the first sentence isn't ready this soon (the model is still loading), the line goes unspoken. */
const FIRST_CLIP_WAIT_MS = 8000

export function readPrefs(): NarratorPrefs {
  try {
    return cleanPrefs(JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<NarratorPrefs> | null)
  } catch {
    return cleanPrefs(null)
  }
}

/** What the window spoke, newest last (read by the end-to-end tests). */
export const spokenLog: string[] = []

export interface Speech {
  /** True once the first sentence plays; false if nothing will be heard (muted, stopped, not ready). */
  started: Promise<boolean>
  /** Resolves when the voice has finished or was stopped. */
  finished: Promise<void>
}

class NarratorPlayer {
  private prefs: NarratorPrefs = readPrefs()
  private token = 0
  private source: AudioBufferSourceNode | null = null
  private wake: (() => void) | null = null
  private listeners = new Set<(p: NarratorPrefs) => void>()

  constructor() {
    window.tabletop?.narrator?.prefs(this.prefs)
  }

  get settings(): NarratorPrefs {
    return this.prefs
  }

  setPrefs(patch: Partial<NarratorPrefs>): void {
    this.prefs = cleanPrefs({ ...this.prefs, ...patch })
    try {
      localStorage.setItem(KEY, JSON.stringify(this.prefs))
    } catch {
      // not remembered
    }
    window.tabletop.narrator.prefs(this.prefs)
    if (this.prefs.muted) this.stop()
    for (const l of this.listeners) l(this.prefs)
  }

  onPrefs(cb: (p: NarratorPrefs) => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  get speaking(): boolean {
    return !!this.source
  }

  /** Stop the voice at once. */
  stop(): void {
    this.token++
    const s = this.source
    this.source = null
    if (s) {
      try {
        s.onended = null
        s.stop()
      } catch {
        // already stopped
      }
    }
    this.wake?.()
    this.wake = null
    audio.duck(false)
  }

  /** Read a line aloud (stops whatever was being read). */
  speak(text: string): Speech {
    this.stop()
    const my = ++this.token
    let markStarted: (v: boolean) => void = () => undefined
    const started = new Promise<boolean>((r) => (markStarted = r))
    const finished = (async (): Promise<void> => {
      if (this.prefs.muted) return markStarted(false)
      await audio.start()
      const out = audio.narratorOut()
      if (!out) return markStarted(false)
      const speed = this.prefs.speed
      const sentences = splitSentences(text)
      // Ask for every sentence now; the main process makes them in order.
      const clips = sentences.map((s) => window.tabletop.narrator.sentence(s, speed))
      let first = true
      for (let i = 0; i < clips.length; i++) {
        const clip = first
          ? await Promise.race([clips[i], new Promise<null>((r) => setTimeout(() => r(null), FIRST_CLIP_WAIT_MS))])
          : await clips[i]
        if (my !== this.token) return markStarted(false)
        if (!clip?.ok || !clip.pcm || !clip.sampleRate) {
          if (first) return markStarted(false)
          continue
        }
        if (first) {
          first = false
          markStarted(true)
          audio.duck(true)
        }
        out.gain.value = this.prefs.volume ** 2 * 1.6
        await this.play(clip.pcm, clip.sampleRate, out, my)
        if (my !== this.token) return
        spokenLog.push(sentences[i])
        if (spokenLog.length > 200) spokenLog.shift()
      }
      if (first) markStarted(false)
      if (my === this.token) audio.duck(false)
    })()
    return { started, finished }
  }

  private play(pcm: Float32Array, rate: number, out: Tone.Gain, my: number): Promise<void> {
    const ctx = Tone.getContext().rawContext as AudioContext
    const buf = ctx.createBuffer(1, pcm.length, rate)
    buf.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0)
    const src = ctx.createBufferSource()
    src.buffer = buf
    Tone.connect(src, out)
    return new Promise<void>((resolve) => {
      const end = (): void => {
        if (this.source === src) this.source = null
        this.wake = null
        resolve()
      }
      src.onended = end
      this.wake = end
      if (my !== this.token) return end()
      this.source = src
      src.start()
    })
  }
}

export const narratorPlayer = new NarratorPlayer()
;(window as unknown as { tabletopNarrator: unknown }).tabletopNarrator = {
  spoken: () => [...spokenLog],
  speaking: () => narratorPlayer.speaking
}

/**
 * Read a line as the narrator would say it now: the main process applies the current pronunciation list
 * (so a fix the player just saved counts), plus `trying`, an entry they are trying out before saving it.
 */
export async function speakLine(text: string, trying?: Pronunciation): Promise<void> {
  const voice = await window.tabletop.narrator.voiceFor(text, trying)
  if (voice) await narratorPlayer.speak(voice).finished
}

/** The narrator's state for the open campaign (on/off, model download), kept up to date. */
export function useNarratorStatus(campaignDir: string | undefined): NarratorStatus | null {
  const [s, setS] = useState<NarratorStatus | null>(null)
  useEffect(() => {
    let live = true
    void window.tabletop.narrator.status().then((v) => live && setS(v))
    const off = window.tabletop.narrator.onStatus(setS)
    return () => {
      live = false
      off()
    }
  }, [campaignDir])
  return s
}

export function useNarratorPrefs(): NarratorPrefs {
  const [p, setP] = useState(narratorPlayer.settings)
  useEffect(() => narratorPlayer.onPrefs(setP), [])
  return p
}
