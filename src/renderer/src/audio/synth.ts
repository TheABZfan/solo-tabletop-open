import * as Tone from 'tone'
import {
  SFX,
  freqHz,
  midiHz,
  parseRhythm,
  scaleMidi,
  seeded,
  sfxDuration,
  type AmbienceRecipe,
  type MusicPart,
  type MusicRecipe,
  type SfxLayer,
  type SfxRecipe
} from '../../../shared/audio'

/**
 * Turns sound recipes into Web Audio graphs with Tone.js. All timing goes through the
 * context's own clock (context.setTimeout), so the same code renders offline for tests.
 */

type Ctx = ReturnType<typeof Tone.getContext>
type Disposable = { dispose(): unknown }

export interface Sends {
  /** Reverb input, or null for none. */
  reverb: Tone.ToneAudioNode | null
}

/** Something that keeps playing until stopped (ambience, music, a file). */
export interface Voice {
  out: Tone.Gain
  stop(fade: number): void
}

const tiny = 0.0001

/**
 * True while rendering offline for a check: Tone runs an offline context's clock before it
 * renders the audio, so nodes must not be cleaned up by timers then.
 */
let offline = false
export function setOffline(on: boolean): void {
  offline = on
}

/** Run fn with `ctx` as Tone's context (timers fire later, maybe while another context is current). */
function inCtx(ctx: Ctx, fn: () => void): void {
  const prev = Tone.getContext()
  if (prev === ctx) return fn()
  Tone.setContext(ctx)
  try {
    fn()
  } finally {
    Tone.setContext(prev)
  }
}

function reverbSend(src: Tone.ToneAudioNode, sends: Sends, amount: number | undefined, keep: Disposable[]): void {
  if (!sends.reverb || !amount) return
  const g = new Tone.Gain(amount)
  src.connect(g)
  g.connect(sends.reverb)
  keep.push(g)
}

function envelope(param: Tone.Param<'gain'>, t: number, attack: number, hold: number, decay: number, peak: number): void {
  const p = Math.max(tiny * 2, peak)
  param.setValueAtTime(0, t)
  param.linearRampToValueAtTime(p, t + Math.max(0.002, attack))
  if (hold > 0) param.setValueAtTime(p, t + attack + hold)
  param.exponentialRampToValueAtTime(tiny, t + Math.max(0.002, attack) + hold + Math.max(0.01, decay))
}

/** Play a one-shot recipe into `dest` at `time`. Cleans up after itself. */
export function playSfx(
  recipe: SfxRecipe,
  dest: Tone.ToneAudioNode,
  sends: Sends,
  opts: { time?: number; gain?: number; pan?: number; pitch?: number; rng?: () => number } = {}
): number {
  const ctx = Tone.getContext()
  const rng = opts.rng ?? Math.random
  const t0 = Math.max(opts.time ?? ctx.currentTime + 0.03, ctx.currentTime + 0.01)
  const keep: Disposable[] = []
  const out = new Tone.Gain((recipe.gain ?? 1) * (opts.gain ?? 1))
  const pan = new Tone.Panner(opts.pan ?? 0)
  out.connect(pan)
  pan.connect(dest)
  keep.push(out, pan)
  reverbSend(pan, sends, recipe.reverb, keep)
  const basePitch = (recipe.pitch ?? 0) + (opts.pitch ?? 0)

  for (const layer of recipe.layers) {
    const count = layer.repeat?.count ?? 1
    for (let k = 0; k < count; k++) {
      const t = t0 + (layer.delay ?? 0) + k * (layer.repeat?.every ?? 0) * (k ? 0.92 + rng() * 0.16 : 1)
      const semis = basePitch + (layer.jitter ? (rng() * 2 - 1) * layer.jitter : 0)
      layerAt(layer, t, 2 ** (semis / 12), out, keep)
    }
  }
  const len = sfxDuration(recipe) + 0.3
  if (!offline) ctx.setTimeout(() => keep.forEach((n) => n.dispose()), len + 1.5 + (t0 - ctx.currentTime))
  return len
}

function layerOut(layer: SfxLayer, out: Tone.ToneAudioNode, keep: Disposable[]): Tone.Gain {
  const g = new Tone.Gain(0)
  if (layer.pan) {
    const p = new Tone.Panner(layer.pan)
    g.connect(p)
    p.connect(out)
    keep.push(p)
  } else g.connect(out)
  keep.push(g)
  return g
}

function filterFor(f: { type: BiquadFilterType; freq: number; q?: number; to?: number } | undefined, t: number, len: number, keep: Disposable[]): Tone.Filter | null {
  if (!f) return null
  const filter = new Tone.Filter({ type: f.type, frequency: f.freq, Q: f.q ?? 1 })
  if (f.to) {
    filter.frequency.setValueAtTime(f.freq, t)
    filter.frequency.exponentialRampToValueAtTime(f.to, t + Math.max(0.02, len))
  }
  keep.push(filter)
  return filter
}

function layerAt(layer: SfxLayer, t: number, pf: number, out: Tone.ToneAudioNode, keep: Disposable[]): void {
  const peak = layer.gain ?? 0.6
  switch (layer.type) {
    case 'noise': {
      const attack = layer.attack ?? 0.005
      const len = attack + layer.decay
      const n = new Tone.Noise(layer.color ?? 'white')
      const f = filterFor(layer.filter, t, len, keep)
      const g = layerOut(layer, out, keep)
      if (f) {
        n.connect(f)
        f.connect(g)
      } else n.connect(g)
      envelope(g.gain, t, attack, 0, layer.decay, peak)
      n.start(t).stop(t + len + 0.05)
      keep.push(n)
      break
    }
    case 'tone': {
      const attack = layer.attack ?? 0.005
      const hold = layer.hold ?? 0
      const len = attack + hold + layer.decay
      const f0 = freqHz(layer.freq) * pf
      const osc = new Tone.Oscillator(f0, layer.wave ?? 'sine')
      if (layer.to !== undefined) {
        osc.frequency.setValueAtTime(f0, t)
        osc.frequency.exponentialRampToValueAtTime(Math.max(10, freqHz(layer.to) * pf), t + len)
      }
      if (layer.vibrato) {
        const lfo = new Tone.LFO(layer.vibrato.rate, -layer.vibrato.depth * 100, layer.vibrato.depth * 100)
        lfo.connect(osc.detune)
        lfo.start(t).stop(t + len + 0.05)
        keep.push(lfo)
      }
      const f = filterFor(layer.filter, t, len, keep)
      const g = layerOut(layer, out, keep)
      if (f) {
        osc.connect(f)
        f.connect(g)
      } else osc.connect(g)
      envelope(g.gain, t, attack, hold, layer.decay, peak)
      osc.start(t).stop(t + len + 0.05)
      keep.push(osc)
      break
    }
    case 'pluck': {
      const decay = layer.decay ?? 1
      const p = new Tone.MonoSynth(PLUCK(decay) as never)
      const g = layerOut(layer, out, keep)
      g.gain.value = peak
      p.connect(g)
      p.triggerAttackRelease(freqHz(layer.note) * pf, decay, t, 0.9)
      keep.push(p)
      break
    }
    case 'metal': {
      const m = new Tone.MetalSynth({
        harmonicity: layer.harmonicity ?? 5.1,
        modulationIndex: layer.modulation ?? 16,
        resonance: Math.min(7000, layer.freq * 4 + 1000),
        octaves: 1.2,
        envelope: { attack: 0.001, decay: layer.decay, release: 0.05 }
      })
      const g = layerOut(layer, out, keep)
      g.gain.value = peak * 0.5
      m.connect(g)
      m.triggerAttackRelease(layer.freq * pf, layer.decay, t, 0.9)
      keep.push(m)
      break
    }
    case 'thump': {
      const to = layer.to ?? layer.freq / 3
      const octaves = Math.max(0.1, Math.log2(layer.freq / to))
      const m = new Tone.MembraneSynth({
        pitchDecay: Math.min(0.5, layer.decay * 0.4),
        octaves,
        envelope: { attack: 0.001, decay: layer.decay, sustain: 0, release: 0.05 }
      })
      const g = layerOut(layer, out, keep)
      g.gain.value = peak
      m.connect(g)
      m.triggerAttackRelease(to * pf, layer.decay, t, 0.9)
      keep.push(m)
      break
    }
    case 'chord': {
      const attack = layer.attack ?? 0.005
      const poly = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: layer.wave ?? 'triangle' },
        envelope: { attack, decay: layer.decay, sustain: 0, release: 0.1 }
      } as never)
      const g = layerOut(layer, out, keep)
      g.gain.value = peak / Math.sqrt(layer.notes.length)
      poly.connect(g)
      layer.notes.forEach((n, i) => poly.triggerAttackRelease(freqHz(n) * pf, attack + layer.decay, t + i * (layer.arp ?? 0), 0.8))
      keep.push(poly)
      break
    }
  }
}

/** A plucked string without worklets (Tone's PluckSynth needs one, which the app's security rules don't allow). */
function PLUCK(decay: number): object {
  return {
    oscillator: { type: 'sawtooth' },
    envelope: { attack: 0.002, decay, sustain: 0, release: 0.2 },
    filter: { Q: 1.5, type: 'lowpass', rolloff: -24 },
    filterEnvelope: { attack: 0.001, decay: Math.min(0.4, decay * 0.4), sustain: 0, release: 0.2, baseFrequency: 260, octaves: 3.6 }
  }
}

function sfxRecipe(sound: string | SfxRecipe): SfxRecipe | null {
  return typeof sound === 'string' ? (SFX[sound.toLowerCase()] ?? null) : sound
}

/** Start an ambience loop. */
export function startAmbience(recipe: AmbienceRecipe, dest: Tone.ToneAudioNode, sends: Sends, opts: { rng?: () => number } = {}): Voice {
  const ctx: Ctx = Tone.getContext()
  const rng = opts.rng ?? Math.random
  const keep: Disposable[] = []
  const timers: number[] = []
  let stopped = false
  const out = new Tone.Gain(0)
  const body = new Tone.Gain(recipe.gain ?? 1)
  body.connect(out)
  out.connect(dest)
  keep.push(body)
  // The echo is taken after the voice's fader, so fades and the GM's volume apply to it too.
  reverbSend(out, sends, recipe.reverb, keep)
  const later = (fn: () => void, sec: number): void => {
    timers.push(ctx.setTimeout(() => !stopped && inCtx(ctx, fn), Math.max(0.01, sec)))
  }
  const swell = (g: Tone.Gain, level: number, s?: { rate: number; depth: number; random?: boolean }): void => {
    if (!s) return
    if (!s.random) {
      const lfo = new Tone.LFO(s.rate, level * (1 - s.depth), level)
      lfo.connect(g.gain)
      lfo.start()
      keep.push(lfo)
      return
    }
    const step = Math.max(0.05, 1 / s.rate)
    const wander = (): void => {
      g.gain.rampTo(level * (1 - s.depth * rng()), step * (0.6 + rng() * 0.8))
      later(wander, step * (0.6 + rng() * 0.8))
    }
    wander()
  }
  for (const layer of recipe.layers) {
    if (layer.type === 'bed') {
      const level = layer.gain ?? 0.3
      const n = new Tone.Noise(layer.color ?? 'pink')
      const g = new Tone.Gain(level)
      let node: Tone.ToneAudioNode = n
      if (layer.filter) {
        const f = new Tone.Filter({ type: layer.filter.type, frequency: layer.filter.freq, Q: layer.filter.q ?? 1 })
        n.connect(f)
        node = f
        keep.push(f)
      }
      node.connect(g)
      if (layer.pan) {
        const p = new Tone.Panner(layer.pan)
        g.connect(p)
        p.connect(body)
        keep.push(p)
      } else g.connect(body)
      swell(g, level, layer.swell)
      n.start()
      keep.push(n, g)
    } else if (layer.type === 'drone') {
      const level = layer.gain ?? 0.1
      const g = new Tone.Gain(level)
      let into: Tone.ToneAudioNode = g
      if (layer.filter) {
        const f = new Tone.Filter({ type: layer.filter.type, frequency: layer.filter.freq, Q: layer.filter.q ?? 1 })
        f.connect(g)
        into = f
        keep.push(f)
      }
      g.connect(body)
      for (const note of layer.notes) {
        const o = new Tone.Oscillator(freqHz(note), layer.wave ?? 'sine')
        const og = new Tone.Gain(1 / layer.notes.length)
        o.connect(og)
        og.connect(into)
        o.start()
        keep.push(o, og)
      }
      swell(g, level, layer.swell)
      keep.push(g)
    } else {
      const recipeOf = sfxRecipe(layer.sound)
      if (!recipeOf) continue
      const [lo, hi] = layer.every[0] <= layer.every[1] ? layer.every : [layer.every[1], layer.every[0]]
      const next = (first: boolean): void => {
        const wait = (lo + (hi - lo) * rng()) * (first ? rng() : 1)
        later(() => {
          const pitch = layer.pitch ? layer.pitch[0] + (layer.pitch[1] - layer.pitch[0]) * rng() : 0
          playSfx(recipeOf, body, sends, { gain: layer.gain ?? 0.6, pan: (rng() * 2 - 1) * (layer.spread ?? 0.5), pitch, rng })
          next(false)
        }, wait)
      }
      next(true)
    }
  }
  return {
    out,
    stop(fade) {
      if (stopped) return
      stopped = true
      timers.forEach((id) => ctx.clearTimeout(id))
      out.gain.cancelScheduledValues(ctx.currentTime)
      out.gain.rampTo(0, Math.max(0.05, fade))
      ctx.setTimeout(() => {
        keep.forEach((n) => n.dispose())
        out.dispose()
      }, fade + 0.5)
    }
  }
}

// ---------------------------------------------------------------- music

interface Inst {
  play(midis: number[], dur: number, time: number, vel: number, hit?: string): void
  out: Tone.ToneAudioNode
  dispose(): void
}

function poly(opts: object, out: Tone.ToneAudioNode, voice: typeof Tone.Synth | typeof Tone.FMSynth = Tone.Synth): Tone.PolySynth {
  const p = new Tone.PolySynth(voice as never, opts as never)
  p.maxPolyphony = 24
  p.connect(out)
  return p
}

function instrument(name: MusicPart['instrument']): Inst {
  const out = new Tone.Gain(1)
  const extra: Disposable[] = []
  const chain = (...nodes: Tone.ToneAudioNode[]): Tone.ToneAudioNode => {
    for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1])
    nodes[nodes.length - 1].connect(out)
    extra.push(...nodes)
    return nodes[0]
  }
  const hz = (m: number[]): number[] => m.map(midiHz)
  let synth: Tone.PolySynth | null = null
  let play: Inst['play']
  switch (name) {
    case 'lute': {
      const lute = new Tone.PolySynth(Tone.MonoSynth as never, PLUCK(0.9) as never)
      lute.maxPolyphony = 16
      lute.connect(chain(new Tone.Filter(3500, 'lowpass'), new Tone.Gain(0.5)))
      extra.push(lute)
      play = (m, d, t, v) => lute.triggerAttackRelease(hz(m), Math.max(0.3, d), t, v)
      break
    }
    case 'harp':
      synth = poly({ oscillator: { type: 'triangle' }, envelope: { attack: 0.004, decay: 1.4, sustain: 0, release: 1 } }, chain(new Tone.Gain(0.55)))
      play = (m, d, t, v) => synth!.triggerAttackRelease(hz(m), Math.max(d, 1.2), t, v)
      break
    case 'flute': {
      const vib = new Tone.Vibrato(5, 0.08)
      synth = poly({ oscillator: { type: 'sine' }, envelope: { attack: 0.07, decay: 0.2, sustain: 0.75, release: 0.35 } }, chain(vib, new Tone.Filter(2600, 'lowpass'), new Tone.Gain(0.6)))
      play = (m, d, t, v) => synth!.triggerAttackRelease(hz(m), d * 0.95, t, v)
      break
    }
    case 'strings':
      synth = poly(
        { oscillator: { type: 'fatsawtooth', count: 3, spread: 22 }, envelope: { attack: 0.35, decay: 0.3, sustain: 0.8, release: 1.1 } },
        chain(new Tone.Filter(1500, 'lowpass'), new Tone.Gain(0.22))
      )
      play = (m, d, t, v) => synth!.triggerAttackRelease(hz(m), d, t, v)
      break
    case 'choir': {
      const vib = new Tone.Vibrato(4.5, 0.06)
      synth = poly(
        { oscillator: { type: 'fattriangle', count: 3, spread: 30 }, envelope: { attack: 0.8, decay: 0.4, sustain: 0.8, release: 1.8 } },
        chain(vib, new Tone.Filter({ type: 'bandpass', frequency: 900, Q: 0.6 }), new Tone.Gain(0.6))
      )
      play = (m, d, t, v) => synth!.triggerAttackRelease(hz(m), d, t, v)
      break
    }
    case 'bell':
      synth = poly(
        {
          harmonicity: 3.01,
          modulationIndex: 9,
          envelope: { attack: 0.002, decay: 1.8, sustain: 0, release: 1.6 },
          modulationEnvelope: { attack: 0.002, decay: 0.6, sustain: 0, release: 0.4 }
        },
        chain(new Tone.Gain(0.35)),
        Tone.FMSynth
      )
      play = (m, d, t, v) => synth!.triggerAttackRelease(hz(m), Math.max(d, 1.5), t, v)
      break
    case 'horn':
      synth = poly(
        { oscillator: { type: 'sawtooth' }, envelope: { attack: 0.07, decay: 0.25, sustain: 0.7, release: 0.4 } },
        chain(new Tone.Filter({ type: 'lowpass', frequency: 1100, Q: 1.2 }), new Tone.Gain(0.35))
      )
      play = (m, d, t, v) => synth!.triggerAttackRelease(hz(m), d * 0.95, t, v)
      break
    case 'bass':
      synth = poly({ oscillator: { type: 'triangle' }, envelope: { attack: 0.01, decay: 0.3, sustain: 0.55, release: 0.25 } }, chain(new Tone.Filter(700, 'lowpass'), new Tone.Gain(0.9)))
      play = (m, d, t, v) => synth!.triggerAttackRelease(hz(m), d * 0.9, t, v)
      break
    case 'organ':
      synth = poly({ oscillator: { type: 'fatsine', count: 2, spread: 8 }, envelope: { attack: 1, decay: 0.5, sustain: 0.9, release: 2 } }, chain(new Tone.Filter(1200, 'lowpass'), new Tone.Gain(0.5)))
      play = (m, d, t, v) => synth!.triggerAttackRelease(hz(m), d, t, v)
      break
    case 'fiddle': {
      // A bowed fiddle: a bright saw with a quick bow attack and a lively vibrato.
      const vib = new Tone.Vibrato(5.6, 0.1)
      synth = poly(
        { oscillator: { type: 'sawtooth' }, envelope: { attack: 0.035, decay: 0.12, sustain: 0.8, release: 0.16 } },
        chain(vib, new Tone.Filter(280, 'highpass'), new Tone.Filter({ type: 'lowpass', frequency: 3200, Q: 0.9 }), new Tone.Gain(0.24))
      )
      play = (m, d, t, v) => synth!.triggerAttackRelease(hz(m), Math.max(0.08, d * 0.92), t, v)
      break
    }
    case 'whistle': {
      // A tin whistle: a soft square, high and breathy.
      const vib = new Tone.Vibrato(6.2, 0.05)
      synth = poly(
        { oscillator: { type: 'square' }, envelope: { attack: 0.02, decay: 0.1, sustain: 0.8, release: 0.08 } },
        chain(vib, new Tone.Filter({ type: 'lowpass', frequency: 2600, Q: 0.5 }), new Tone.Gain(0.16))
      )
      play = (m, d, t, v) => synth!.triggerAttackRelease(hz(m), Math.max(0.06, d * 0.9), t, v)
      break
    }
    case 'accordion':
      // Squeezebox reeds: two detuned squares beating against each other.
      synth = poly(
        { oscillator: { type: 'fatsquare', count: 2, spread: 14 }, envelope: { attack: 0.06, decay: 0.15, sustain: 0.85, release: 0.12 } },
        chain(new Tone.Filter({ type: 'lowpass', frequency: 2200, Q: 0.7 }), new Tone.Gain(0.13))
      )
      play = (m, d, t, v) => synth!.triggerAttackRelease(hz(m), Math.max(0.1, d * 0.92), t, v)
      break
    case 'dulcimer':
      // Hammered strings: a metallic strike that rings out into a pure tone.
      synth = poly(
        {
          harmonicity: 2,
          modulationIndex: 3.5,
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.001, decay: 1.1, sustain: 0, release: 0.8 },
          modulationEnvelope: { attack: 0.001, decay: 0.18, sustain: 0, release: 0.2 }
        },
        chain(new Tone.Filter(4200, 'lowpass'), new Tone.Gain(0.42)),
        Tone.FMSynth
      )
      play = (m, d, t, v) => synth!.triggerAttackRelease(hz(m), Math.max(d, 0.9), t, v)
      break
    case 'brass': {
      // A bright brass section: the filter opens on each note, so it swells and bites.
      const brass = new Tone.PolySynth(Tone.MonoSynth as never, {
        oscillator: { type: 'fatsawtooth', count: 3, spread: 12 },
        envelope: { attack: 0.05, decay: 0.3, sustain: 0.75, release: 0.3 },
        filter: { Q: 1, type: 'lowpass', rolloff: -24 },
        filterEnvelope: { attack: 0.07, decay: 0.45, sustain: 0.45, release: 0.3, baseFrequency: 280, octaves: 3.3 }
      } as never)
      brass.maxPolyphony = 16
      brass.connect(chain(new Tone.Gain(0.16)))
      extra.push(brass)
      play = (m, d, t, v) => brass.triggerAttackRelease(hz(m), Math.max(0.12, d * 0.95), t, v)
      break
    }
    case 'staccato':
      // Short, driving bowed strings for ostinatos.
      synth = poly(
        { oscillator: { type: 'fatsawtooth', count: 3, spread: 18 }, envelope: { attack: 0.006, decay: 0.13, sustain: 0, release: 0.08 } },
        chain(new Tone.Filter({ type: 'lowpass', frequency: 2300, Q: 0.8 }), new Tone.Gain(0.3))
      )
      play = (m, d, t, v) => synth!.triggerAttackRelease(hz(m), Math.min(0.18, d), t, v)
      break
    case 'taiko': {
      // War drums: x a deep boom, o a higher drum, t a stick on the rim.
      const boom = new Tone.MembraneSynth({ pitchDecay: 0.08, octaves: 5, envelope: { attack: 0.002, decay: 0.9, sustain: 0, release: 0.1 } })
      const high = new Tone.MembraneSynth({ pitchDecay: 0.04, octaves: 3, envelope: { attack: 0.001, decay: 0.32, sustain: 0, release: 0.05 } })
      const rim = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.035, sustain: 0 } })
      boom.connect(chain(new Tone.Gain(0.7)))
      high.connect(chain(new Tone.Gain(0.6)))
      rim.connect(chain(new Tone.Filter({ type: 'bandpass', frequency: 2600, Q: 2 }), new Tone.Gain(0.5)))
      extra.push(boom, high, rim)
      play = (_m, _d, t, v, hit) => {
        if (hit === 'o') high.triggerAttackRelease(118, 0.3, t, v)
        else if (hit === 't') rim.triggerAttackRelease(0.035, t, v)
        else boom.triggerAttackRelease(44, 0.9, t, v)
      }
      break
    }
    case 'tambourine': {
      // A frame drum with jingles: x the skin, o a full shake, t a light jingle.
      const skin = new Tone.MembraneSynth({ pitchDecay: 0.02, octaves: 2, envelope: { attack: 0.001, decay: 0.2, sustain: 0, release: 0.05 } })
      const shake = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.003, decay: 0.17, sustain: 0 } })
      const jingle = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.05, sustain: 0 } })
      skin.connect(chain(new Tone.Gain(0.8)))
      shake.connect(chain(new Tone.Filter({ type: 'bandpass', frequency: 7500, Q: 0.8 }), new Tone.Gain(0.45)))
      jingle.connect(chain(new Tone.Filter({ type: 'bandpass', frequency: 8500, Q: 1 }), new Tone.Gain(0.35)))
      extra.push(skin, shake, jingle)
      play = (_m, _d, t, v, hit) => {
        if (hit === 'o') shake.triggerAttackRelease(0.17, t, v)
        else if (hit === 't') jingle.triggerAttackRelease(0.05, t, v)
        else skin.triggerAttackRelease(88, 0.2, t, v)
      }
      break
    }
    case 'drum':
    default: {
      const low = new Tone.MembraneSynth({ pitchDecay: 0.05, octaves: 4, envelope: { attack: 0.001, decay: 0.35, sustain: 0, release: 0.05 } })
      const slap = new Tone.NoiseSynth({ noise: { type: 'pink' }, envelope: { attack: 0.001, decay: 0.09, sustain: 0 } })
      const tick = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.03, sustain: 0 } })
      low.connect(chain(new Tone.Gain(0.9)))
      slap.connect(chain(new Tone.Filter({ type: 'bandpass', frequency: 1700, Q: 1.2 }), new Tone.Gain(0.6)))
      tick.connect(chain(new Tone.Filter(7000, 'highpass'), new Tone.Gain(0.25)))
      extra.push(low, slap, tick)
      play = (_m, _d, t, v, hit) => {
        if (hit === 'o') slap.triggerAttackRelease(0.09, t, v)
        else if (hit === 't') tick.triggerAttackRelease(0.03, t, v)
        else low.triggerAttackRelease(62, 0.35, t, v)
      }
    }
  }
  return {
    play,
    out,
    dispose() {
      synth?.dispose()
      extra.forEach((n) => n.dispose())
      out.dispose()
    }
  }
}

/** Instruments that ornament their tunes with grace notes. */
const GRACE = new Set<MusicPart['instrument']>(['fiddle', 'whistle'])

interface MelodyNote {
  bar: number
  step: number
  len: number
  /** Scale step relative to the key root at the part's octave. */
  pos: number
}

/** An original melody for one section: chord tones on strong notes, small steps between. */
export function makeMelody(recipe: MusicRecipe, part: MusicPart, letter: string, salt: number): MelodyNote[] {
  const bpc = recipe.barsPerChord ?? 1
  const bars = recipe.progression.length * bpc
  const rhythm = parseRhythm(part.rhythm, recipe.beats ?? 4)
  const rng = seeded((recipe.seed ?? 7) * 31 + letter.charCodeAt(0) * 7919 + salt * 104729)
  const notes: MelodyNote[] = []
  const lo = part.role === 'counter' ? -3 : 0
  const hi = part.role === 'counter' ? 6 : 9
  let pos = 2 + Math.floor(rng() * 3)
  const onsets: { bar: number; step: number; len: number }[] = []
  for (let b = 0; b < bars; b++) {
    const r = rhythm[b % rhythm.length]
    for (let i = 0; i < r.length; i++) {
      if (r[i] !== 'x') continue
      let len = 1
      while (r[i + len] === '-') len++
      onsets.push({ bar: b, step: i, len })
    }
  }
  onsets.forEach((o, k) => {
    const deg = recipe.progression[Math.floor(o.bar / bpc)] - 1
    const chord = [deg, deg + 2, deg + 4]
    const strong = (o.bar % bpc === 0 && o.step === 0) || o.len >= 3
    const last = k === onsets.length - 1
    const arch = k / Math.max(1, onsets.length - 1) < 0.55 ? 1 : -1
    if (last) {
      pos = nearest(pos, [recipe.progression[recipe.progression.length - 1] - 1, 0], lo, hi)
    } else if (strong) {
      const options = candidates(pos, chord, lo, hi)
      pos = options[Math.floor(rng() * Math.min(2, options.length))]
    } else {
      const moves = [-2, -1, -1, 1, 1, 2, 0, arch, arch]
      pos += moves[Math.floor(rng() * moves.length)]
      if (rng() < 0.12) pos += arch * 2
    }
    pos = Math.max(lo, Math.min(hi, pos))
    notes.push({ ...o, pos })
  })
  return notes
}

function candidates(pos: number, tones: number[], lo: number, hi: number): number[] {
  const all: number[] = []
  for (const t of tones) for (let o = -14; o <= 14; o += 7) if (t + o >= lo && t + o <= hi) all.push(t + o)
  return all.sort((a, b) => Math.abs(a - pos) - Math.abs(b - pos))
}

function nearest(pos: number, tones: number[], lo: number, hi: number): number {
  return candidates(pos, tones, lo, hi)[0] ?? pos
}

/** Start a piece of music. It loops, with small variations each time round. */
export function startMusic(recipe: MusicRecipe, dest: Tone.ToneAudioNode, sends: Sends): Voice {
  const ctx: Ctx = Tone.getContext()
  const keep: Disposable[] = []
  let stopped = false
  const out = new Tone.Gain(0)
  const body = new Tone.Gain(recipe.gain ?? 1)
  body.connect(out)
  out.connect(dest)
  keep.push(body)
  reverbSend(out, sends, recipe.reverb, keep)

  const beats = recipe.beats ?? 4
  const barDur = (beats * 60) / recipe.tempo
  const bpc = recipe.barsPerChord ?? 1
  const phraseBars = recipe.progression.length * bpc
  const sections = recipe.sections ?? 'AB'
  const parts = recipe.parts.map((p, idx) => {
    const inst = instrument(p.instrument)
    const g = new Tone.Gain(p.gain ?? 0.5)
    inst.out.connect(g)
    if (p.pan) {
      const pan = new Tone.Panner(p.pan)
      g.connect(pan)
      pan.connect(body)
      keep.push(pan)
    } else g.connect(body)
    keep.push(g, inst)
    return { p, idx, inst, rhythm: parseRhythm(p.rhythm, beats), melodies: new Map<string, MelodyNote[]>(), arpN: 0 }
  })
  const rng = seeded((recipe.seed ?? 7) + 99)
  let bar = 0
  const t0 = ctx.currentTime + 0.2
  let timer = 0

  const scheduleBar = (): void => {
    if (stopped) return
    const t = t0 + bar * barDur
    const inPhrase = bar % phraseBars
    const letter = sections[Math.floor(bar / phraseBars) % sections.length]
    const deg = recipe.progression[Math.floor(inPhrase / bpc)] - 1
    const triad = [deg, deg + 2, deg + 4]
    for (const part of parts) {
      const { p, inst } = part
      if (bar < (p.from ?? 0)) continue
      if (p.only && !p.only.includes(letter)) continue
      const oct = p.octave ?? 4
      const m = (step: number): number => scaleMidi(recipe.key, recipe.mode, oct, step)
      const r = part.rhythm[bar % part.rhythm.length]
      const stepDur = barDur / r.length
      const at = (i: number): number => t + i * stepDur + (recipe.swing && r.length % 2 === 0 && i % 2 === 1 ? recipe.swing * stepDur : 0)
      const plays = (): boolean => (p.density ?? 1) >= 1 || rng() < (p.density ?? 1)
      const lenAt = (i: number): number => {
        let n = 1
        while (r[i + n] === '-') n++
        return n
      }
      switch (p.role) {
        case 'melody':
        case 'counter': {
          if (!part.melodies.has(letter)) part.melodies.set(letter, makeMelody(recipe, p, letter, part.idx))
          for (const n of part.melodies.get(letter)!) {
            if (n.bar !== inPhrase || !plays()) continue
            // Fiddles and whistles sometimes flick a grace note into a longer note.
            if (GRACE.has(p.instrument) && n.len >= 2 && rng() < 0.3) {
              const g = Math.min(0.07, stepDur * 0.45)
              inst.play([m(n.pos + 1)], g, at(n.step), 0.55)
              inst.play([m(n.pos)], n.len * stepDur - g, at(n.step) + g, 0.75 + rng() * 0.2)
              continue
            }
            inst.play([m(n.pos)], n.len * stepDur, at(n.step), 0.75 + rng() * 0.2)
          }
          break
        }
        case 'bass': {
          let k = 0
          for (let i = 0; i < r.length; i++) {
            if (r[i] !== 'x') continue
            const step = k === 0 ? deg : [deg + 4, deg, deg + 7, deg + 2][k % 4]
            if (plays()) inst.play([m(step)], lenAt(i) * stepDur, at(i), 0.85)
            k++
          }
          break
        }
        case 'chords':
          for (let i = 0; i < r.length; i++) if (r[i] === 'x' && plays()) inst.play(triad.map(m), lenAt(i) * stepDur, at(i), 0.6)
          break
        case 'pad':
          if (inPhrase % bpc === 0) inst.play(triad.map(m), bpc * barDur * 0.98, t, 0.5)
          break
        case 'drone':
          if (inPhrase === 0) inst.play([m(0), m(4)], phraseBars * barDur * 0.98, t, 0.5)
          break
        case 'arp': {
          const tones = [deg, deg + 2, deg + 4, deg + 7, deg + 9, deg + 11]
          for (let i = 0; i < r.length; i++) {
            if (r[i] !== 'x') continue
            const n = part.arpN++
            if (p.arp === 'pedal') {
              // The root under every other note: root, fifth, root, third, root, octave, root, third ...
              const step = n % 2 === 0 ? deg : [deg + 4, deg + 2, deg + 7, deg + 2][(n >> 1) % 4]
              if (plays()) inst.play([m(step)], lenAt(i) * stepDur, at(i), n % 2 === 0 ? 0.7 : 0.55)
              continue
            }
            const L = tones.length
            let idx: number
            switch (p.arp ?? 'up') {
              case 'down':
                idx = L - 1 - (n % L)
                break
              case 'updown': {
                const c = n % (2 * L - 2)
                idx = c < L ? c : 2 * L - 2 - c
                break
              }
              case 'random':
                idx = Math.floor(rng() * L)
                break
              default:
                idx = n % L
            }
            if (plays()) inst.play([m(tones[idx])], lenAt(i) * stepDur, at(i), 0.6)
          }
          break
        }
        case 'drum':
          for (let i = 0; i < r.length; i++) {
            const c = r[i]
            if ((c === 'x' || c === 'o' || c === 't') && plays()) inst.play([], stepDur, at(i), c === 'x' ? 0.9 : 0.7, c)
          }
          break
      }
    }
    bar++
    timer = ctx.setTimeout(() => inCtx(ctx, scheduleBar), Math.max(0.01, t0 + bar * barDur - 0.3 - ctx.currentTime))
  }
  scheduleBar()
  return {
    out,
    stop(fade) {
      if (stopped) return
      stopped = true
      ctx.clearTimeout(timer)
      out.gain.cancelScheduledValues(ctx.currentTime)
      out.gain.rampTo(0, Math.max(0.05, fade))
      ctx.setTimeout(() => {
        keep.forEach((n) => n.dispose())
        out.dispose()
      }, fade + 2.5)
    }
  }
}

/** A file from the player's audio folder, streamed. */
export function startFile(url: string, dest: Tone.ToneAudioNode, loop: boolean, onProblem: (msg: string) => void): Voice & { ended: Promise<void> } {
  const ctx = Tone.getContext()
  const el = new Audio()
  el.crossOrigin = 'anonymous'
  el.preload = 'auto'
  el.loop = loop
  el.src = url
  const out = new Tone.Gain(0)
  out.connect(dest)
  const src = ctx.createMediaElementSource(el)
  Tone.connect(src, out)
  let stopped = false
  let finish: () => void = () => undefined
  const ended = new Promise<void>((res) => (finish = res))
  el.addEventListener('ended', () => finish())
  el.addEventListener('error', () => {
    onProblem(`Couldn't play ${decodeURIComponent(url.replace(/^.*\/file\//, ''))}: the file may be damaged or in a format Windows can't decode.`)
    finish()
  })
  void el.play().catch(() => undefined)
  return {
    out,
    ended,
    stop(fade) {
      if (stopped) return
      stopped = true
      out.gain.cancelScheduledValues(ctx.currentTime)
      out.gain.rampTo(0, Math.max(0.05, fade))
      setTimeout(() => {
        el.pause()
        el.removeAttribute('src')
        el.load()
        src.disconnect()
        out.dispose()
      }, (fade + 0.3) * 1000)
    }
  }
}
