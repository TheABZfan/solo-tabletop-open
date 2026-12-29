import { z } from 'zod'
import { MUSIC, MUSIC_ALIASES, MUSIC_SETS } from './musicLibrary'

/**
 * Sound for the table, made from recipes (never code): ambience loops, music and one-shot
 * sound effects. Everything here is original; music is generated from a mode, a chord
 * progression and rhythm grids, so no melody is copied from anywhere.
 */

export const CHANNELS = ['ambience', 'music', 'effects'] as const
export type Channel = (typeof CHANNELS)[number]

export const NOISE_COLORS = ['white', 'pink', 'brown'] as const
export const WAVES = ['sine', 'triangle', 'sawtooth', 'square'] as const
export const FILTER_TYPES = ['lowpass', 'highpass', 'bandpass', 'notch'] as const
export const MODES = ['major', 'minor', 'dorian', 'mixolydian', 'phrygian', 'lydian', 'harmonic-minor', 'phrygian-dominant', 'hungarian-minor'] as const
export const INSTRUMENTS = [
  'lute',
  'harp',
  'flute',
  'strings',
  'choir',
  'bell',
  'horn',
  'bass',
  'organ',
  'drum',
  'fiddle',
  'whistle',
  'accordion',
  'dulcimer',
  'brass',
  'staccato',
  'taiko',
  'tambourine'
] as const
export const ROLES = ['melody', 'counter', 'bass', 'chords', 'pad', 'arp', 'drone', 'drum'] as const
export const AUDIO_EXTENSIONS = ['.mp3', '.ogg', '.wav', '.flac', '.m4a', '.opus', '.oga', '.webm'] as const

const Note = z.string().regex(/^[A-Ga-g](#|b)?-?[0-9]$/, 'Use a note like "C4", "F#3" or "Bb2".')
const Freq = z.union([z.number().min(10).max(20000), Note]).describe('Hz, or a note like "C4"')
const Sec = (max: number) => z.number().min(0).max(max)

const Filter = z.object({
  type: z.enum(FILTER_TYPES),
  freq: z.number().min(20).max(20000).describe('Hz'),
  q: z.number().min(0.1).max(30).optional(),
  to: z.number().min(20).max(20000).optional().describe('Sweep the filter to this Hz over the sound')
})

const Repeat = z.object({
  count: z.number().int().min(1).max(16),
  every: Sec(4).describe('Seconds between repeats')
})

const layerBase = {
  gain: z.number().min(0).max(1.5).optional().describe('Default 0.6'),
  delay: Sec(10).optional().describe('Seconds after the start'),
  repeat: Repeat.optional(),
  pan: z.number().min(-1).max(1).optional(),
  jitter: z.number().min(0).max(12).optional().describe('Random pitch change each time, in semitones')
}

export const SfxLayerSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('noise'),
    color: z.enum(NOISE_COLORS).optional(),
    filter: Filter.optional(),
    attack: Sec(10).optional(),
    decay: Sec(20).describe('Seconds to fade away'),
    ...layerBase
  }),
  z.object({
    type: z.literal('tone'),
    wave: z.enum(WAVES).optional(),
    freq: Freq,
    to: Freq.optional().describe('Slide to this pitch over the sound'),
    attack: Sec(10).optional(),
    hold: Sec(10).optional().describe('Seconds at full volume before the decay'),
    decay: Sec(20),
    filter: Filter.optional(),
    vibrato: z.object({ rate: z.number().min(0.1).max(40), depth: z.number().min(0).max(1).describe('0 to 1 (1 = a semitone)') }).optional(),
    ...layerBase
  }),
  z.object({ type: z.literal('pluck'), note: Freq, decay: Sec(6).optional(), ...layerBase }),
  z.object({
    type: z.literal('metal'),
    freq: z.number().min(20).max(12000),
    decay: Sec(8),
    harmonicity: z.number().min(0.1).max(20).optional(),
    modulation: z.number().min(0).max(100).optional(),
    ...layerBase
  }),
  z.object({
    type: z.literal('thump'),
    freq: z.number().min(20).max(4000).describe('Starting pitch in Hz'),
    to: z.number().min(10).max(4000).optional().describe('Pitch it drops to (default a third of freq)'),
    decay: Sec(8),
    ...layerBase
  }),
  z.object({
    type: z.literal('chord'),
    notes: z.array(Freq).min(1).max(8),
    wave: z.enum(WAVES).optional(),
    attack: Sec(10).optional(),
    decay: Sec(20),
    arp: Sec(2).optional().describe('Seconds between the notes (0 = together)'),
    ...layerBase
  })
])
export type SfxLayer = z.infer<typeof SfxLayerSchema>

export const SfxRecipeSchema = z.object({
  kind: z.literal('sfx'),
  layers: z.array(SfxLayerSchema).min(1).max(10),
  gain: z.number().min(0).max(2).optional(),
  reverb: z.number().min(0).max(1).optional(),
  pitch: z.number().min(-24).max(24).optional().describe('Shift everything by semitones')
})
export type SfxRecipe = z.infer<typeof SfxRecipeSchema>

const Swell = z.object({
  rate: z.number().min(0.01).max(20).describe('How often it swells, per second'),
  depth: z.number().min(0).max(1),
  random: z.boolean().optional().describe('Wander at random instead of a steady swell')
})

export const AmbienceLayerSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('bed'),
    color: z.enum(NOISE_COLORS).optional(),
    filter: Filter.omit({ to: true }).optional(),
    gain: z.number().min(0).max(1.5).optional(),
    swell: Swell.optional(),
    pan: z.number().min(-1).max(1).optional()
  }),
  z.object({
    type: z.literal('drone'),
    notes: z.array(Note).min(1).max(6),
    wave: z.enum(WAVES).optional(),
    filter: Filter.omit({ to: true }).optional(),
    gain: z.number().min(0).max(1.5).optional(),
    swell: Swell.optional()
  }),
  z.object({
    type: z.literal('scatter'),
    sound: z.union([z.string().min(1).max(64), SfxRecipeSchema]).describe('A sound effect name or recipe'),
    every: z.tuple([z.number().min(0.02).max(600), z.number().min(0.02).max(600)]).describe('[min, max] seconds between'),
    gain: z.number().min(0).max(1.5).optional(),
    pitch: z.tuple([z.number().min(-24).max(24), z.number().min(-24).max(24)]).optional().describe('[low, high] semitones'),
    spread: z.number().min(0).max(1).optional().describe('How far left and right they come from')
  })
])
export type AmbienceLayer = z.infer<typeof AmbienceLayerSchema>

export const AmbienceRecipeSchema = z.object({
  kind: z.literal('ambience'),
  layers: z.array(AmbienceLayerSchema).min(1).max(12),
  gain: z.number().min(0).max(2).optional(),
  reverb: z.number().min(0).max(1).optional()
})
export type AmbienceRecipe = z.infer<typeof AmbienceRecipeSchema>

/** A rhythm grid: one bar per "|" group; x = play, - = hold, . = rest. Drums: x low, o high, t tick. */
const Rhythm = z
  .string()
  .min(1)
  .max(400)
  .regex(/^[xot.\-| ]+$/, 'Rhythms use x (play), - (hold), . (rest) and | between bars; drums also o (high) and t (tick).')

export const MusicPartSchema = z.object({
  role: z.enum(ROLES),
  instrument: z.enum(INSTRUMENTS),
  octave: z.number().int().min(1).max(7).optional(),
  rhythm: Rhythm.optional().describe('Default: one note per bar'),
  gain: z.number().min(0).max(1.5).optional(),
  density: z.number().min(0).max(1).optional().describe('Chance each note plays (1 = all)'),
  from: z.number().int().min(0).max(64).optional().describe('Bar it comes in (0 = from the start)'),
  pan: z.number().min(-1).max(1).optional(),
  arp: z.enum(['up', 'down', 'updown', 'random', 'pedal']).optional().describe('pedal: the root between each chord tone'),
  only: z.string().regex(/^[A-D]{1,4}$/).optional().describe('Play only in these sections, e.g. "B"')
})
export type MusicPart = z.infer<typeof MusicPartSchema>

export const MusicRecipeSchema = z.object({
  kind: z.literal('music'),
  tempo: z.number().min(30).max(220).describe('Beats per minute'),
  beats: z.number().int().min(2).max(12).optional().describe('Beats per bar (default 4)'),
  key: z.string().regex(/^[A-G](#|b)?$/, 'Use a key like "D", "F#" or "Bb".'),
  mode: z.enum(MODES),
  progression: z.array(z.number().int().min(1).max(7)).min(1).max(16).describe('Chords as scale degrees, e.g. [1, 6, 4, 5]'),
  barsPerChord: z.number().int().min(1).max(4).optional(),
  sections: z.string().regex(/^[A-D]{1,8}$/).optional().describe('Melody phrases, e.g. "AABA" (default "AB")'),
  swing: z.number().min(0).max(0.5).optional(),
  seed: z.number().int().min(0).max(1e9).optional(),
  parts: z.array(MusicPartSchema).min(1).max(10),
  gain: z.number().min(0).max(2).optional(),
  reverb: z.number().min(0).max(1).optional()
})
export type MusicRecipe = z.infer<typeof MusicRecipeSchema>

export const SoundRecipeSchema = z.discriminatedUnion('kind', [SfxRecipeSchema, AmbienceRecipeSchema, MusicRecipeSchema])
export type SoundRecipe = z.infer<typeof SoundRecipeSchema>

/** A recipe the GM saved (audio/recipes/<name>.json). */
export const SavedSoundSchema = z.object({
  schemaVersion: z.literal(1),
  name: z.string().min(1).max(60),
  label: z.string().max(60).optional(),
  recipe: SoundRecipeSchema
})

/** What the window needs to play something: a recipe, or a file in the player's audio folder. */
export type SoundSource =
  | { recipe: SoundRecipe }
  | {
      url: string
      /** A sound from the player's sound effects library: the window brings it to its group's level. */
      group?: import('./sfxLibrary').LibraryGroup
      /** A fixed level for library loops (measured). */
      gain?: number
    }

/** Something playing (or to play) on a channel. */
export interface Playing {
  /** Changes every time it is (re)started, so the window knows to crossfade. */
  key: string
  /** What the GM asked for: a recipe name or "file:<path>". */
  ref: string
  label: string
  source: SoundSource
  /** 0..1, the GM's level for this sound. */
  volume: number
  /** The player picked it themselves (the GM's picks leave this out). */
  byPlayer?: boolean
}

/** A one-shot sound for the effects channel. */
export interface SoundPlay {
  ref: string
  label: string
  source: SoundSource
  volume: number
  /** -1 (left) to 1 (right), for sounds from a place on the map. */
  pan?: number
}

export interface AudioView {
  ambience: Playing | null
  music: Playing | null
  /** The player ticked "Keep my pick" in the Sound panel. */
  musicHeld?: boolean
  /** The player's Loop button: a recorded track that ends plays again. */
  musicLoop?: boolean
  /** Shuffle is off: tracks follow each other in the order of the list. */
  musicInOrder?: boolean
}

export const EMPTY_AUDIO: AudioView = { ambience: null, music: null }

/** Crossfade times in seconds. */
export const FADE: Record<'ambience' | 'music', number> = { ambience: 3, music: 4 }

// ---------------------------------------------------------------- built-in sound effects

const S = (layers: SfxLayer[], extra: Partial<SfxRecipe> = {}): SfxRecipe => ({ kind: 'sfx', layers, ...extra })

export const SFX: Record<string, SfxRecipe> = {
  // combat
  bow: S([
    { type: 'pluck', note: 'A2', decay: 0.5, gain: 0.8 },
    { type: 'noise', color: 'pink', filter: { type: 'bandpass', freq: 2400, q: 1.5, to: 900 }, attack: 0.01, decay: 0.25, gain: 0.35 }
  ]),
  'arrow-hit': S([
    { type: 'thump', freq: 220, to: 70, decay: 0.15, gain: 0.9 },
    { type: 'noise', color: 'white', filter: { type: 'bandpass', freq: 1400, q: 2 }, decay: 0.06, gain: 0.5 }
  ]),
  'sword-hit': S(
    [
      { type: 'metal', freq: 380, decay: 0.4, harmonicity: 5.1, modulation: 24, gain: 0.5, jitter: 1 },
      { type: 'noise', color: 'white', filter: { type: 'highpass', freq: 2500 }, decay: 0.12, gain: 0.45 },
      { type: 'thump', freq: 160, to: 60, decay: 0.12, gain: 0.5 }
    ],
    { reverb: 0.15 }
  ),
  'sword-miss': S([{ type: 'noise', color: 'white', filter: { type: 'bandpass', freq: 700, q: 1.2, to: 2600 }, attack: 0.06, decay: 0.25, gain: 1.3 }]),
  'shield-block': S([
    { type: 'thump', freq: 140, to: 50, decay: 0.25, gain: 1 },
    { type: 'metal', freq: 210, decay: 0.25, harmonicity: 3.3, modulation: 12, gain: 0.25 },
    { type: 'noise', color: 'brown', filter: { type: 'lowpass', freq: 900 }, decay: 0.15, gain: 0.5 }
  ]),
  punch: S([
    { type: 'thump', freq: 110, to: 40, decay: 0.16, gain: 1 },
    { type: 'noise', color: 'pink', filter: { type: 'lowpass', freq: 900 }, decay: 0.06, gain: 0.6 }
  ]),
  bite: S([
    { type: 'noise', color: 'white', filter: { type: 'bandpass', freq: 1700, q: 1.5 }, decay: 0.07, gain: 0.6, repeat: { count: 2, every: 0.09 } },
    { type: 'thump', freq: 240, to: 90, decay: 0.1, gain: 0.6 },
    { type: 'tone', wave: 'sawtooth', freq: 130, to: 90, attack: 0.01, decay: 0.12, gain: 0.25, filter: { type: 'lowpass', freq: 900 } }
  ]),
  claw: S([{ type: 'noise', color: 'white', filter: { type: 'highpass', freq: 4200, to: 1400 }, attack: 0.01, decay: 0.13, gain: 0.55, repeat: { count: 3, every: 0.07 } }]),
  'fire-whoosh': S(
    [
      { type: 'noise', color: 'brown', filter: { type: 'lowpass', freq: 300, q: 1, to: 2200 }, attack: 0.25, decay: 0.9, gain: 1 },
      { type: 'noise', color: 'white', filter: { type: 'bandpass', freq: 3200, q: 3 }, decay: 0.02, gain: 0.35, delay: 0.15, repeat: { count: 8, every: 0.07 } }
    ],
    { reverb: 0.2 }
  ),
  explosion: S(
    [
      { type: 'thump', freq: 90, to: 28, decay: 1.4, gain: 1.2 },
      { type: 'noise', color: 'brown', filter: { type: 'lowpass', freq: 1600, to: 160 }, decay: 2.2, gain: 1.1 },
      { type: 'noise', color: 'white', filter: { type: 'bandpass', freq: 3000, q: 2 }, decay: 0.03, gain: 0.3, delay: 0.1, repeat: { count: 10, every: 0.11 } }
    ],
    { reverb: 0.4 }
  ),
  thunder: S(
    [
      { type: 'noise', color: 'white', filter: { type: 'highpass', freq: 1800 }, decay: 0.12, gain: 0.5 },
      { type: 'noise', color: 'brown', filter: { type: 'lowpass', freq: 700, to: 90 }, attack: 0.05, decay: 3.2, gain: 1.2 },
      { type: 'thump', freq: 70, to: 30, decay: 1.6, gain: 0.8, delay: 0.05 }
    ],
    { reverb: 0.5 }
  ),
  'thunder-far': S([{ type: 'noise', color: 'brown', filter: { type: 'lowpass', freq: 320, to: 90 }, attack: 0.6, decay: 3.5, gain: 0.8 }], { reverb: 0.5 }),
  frost: S(
    [
      { type: 'noise', color: 'white', filter: { type: 'highpass', freq: 6000 }, attack: 0.05, decay: 0.9, gain: 0.35 },
      { type: 'metal', freq: 2200, decay: 0.7, harmonicity: 8, modulation: 4, gain: 0.15 },
      { type: 'chord', notes: ['E6', 'B6', 'F#7'], wave: 'sine', decay: 1, arp: 0.04, gain: 0.15 }
    ],
    { reverb: 0.5 }
  ),
  lightning: S(
    [
      { type: 'noise', color: 'white', filter: { type: 'highpass', freq: 2500 }, decay: 0.15, gain: 0.8 },
      { type: 'tone', wave: 'sawtooth', freq: 62, attack: 0.01, decay: 0.5, gain: 0.25, vibrato: { rate: 30, depth: 1 }, filter: { type: 'lowpass', freq: 1200 } },
      { type: 'noise', color: 'brown', filter: { type: 'lowpass', freq: 500, to: 100 }, decay: 1.6, gain: 0.8, delay: 0.1 }
    ],
    { reverb: 0.4 }
  ),
  'magic-cast': S(
    [
      { type: 'chord', notes: ['E5', 'G#5', 'B5', 'E6'], wave: 'triangle', decay: 0.9, arp: 0.05, gain: 0.3 },
      { type: 'noise', color: 'pink', filter: { type: 'bandpass', freq: 800, q: 4, to: 5000 }, attack: 0.3, decay: 0.4, gain: 0.25 }
    ],
    { reverb: 0.5 }
  ),
  // spells on the battlemap (teleports, creations)
  'ghost-step': S(
    [
      { type: 'noise', color: 'white', filter: { type: 'bandpass', freq: 600, q: 2, to: 4200 }, attack: 0.04, decay: 0.22, gain: 0.9 },
      { type: 'tone', wave: 'sine', freq: 'E6', to: 'B6', attack: 0.02, decay: 0.35, gain: 0.12 }
    ],
    { reverb: 0.45 }
  ),
  rift: S(
    [
      { type: 'tone', wave: 'sawtooth', freq: 55, to: 110, attack: 0.3, decay: 1.2, gain: 0.22, filter: { type: 'lowpass', freq: 700 } },
      { type: 'chord', notes: ['C5', 'F#5', 'C6'], wave: 'triangle', decay: 1.2, arp: 0.07, gain: 0.18 },
      { type: 'noise', color: 'pink', filter: { type: 'bandpass', freq: 400, q: 3, to: 2400 }, attack: 0.4, decay: 0.8, gain: 0.3 }
    ],
    { reverb: 0.55 }
  ),
  'smoke-puff': S([
    { type: 'thump', freq: 180, to: 60, decay: 0.18, gain: 0.7 },
    { type: 'noise', color: 'pink', filter: { type: 'lowpass', freq: 1800, to: 400 }, attack: 0.01, decay: 0.6, gain: 0.7 }
  ]),
  'mist-step': S(
    [
      { type: 'noise', color: 'white', filter: { type: 'highpass', freq: 3500 }, attack: 0.2, decay: 0.7, gain: 0.3 },
      { type: 'chord', notes: ['A5', 'E6', 'A6'], wave: 'sine', decay: 0.9, arp: 0.06, gain: 0.14 }
    ],
    { reverb: 0.6 }
  ),
  'force-hit': S(
    [
      { type: 'thump', freq: 120, to: 35, decay: 0.35, gain: 1.1 },
      { type: 'tone', wave: 'triangle', freq: 'E4', to: 'E3', decay: 0.3, gain: 0.25 },
      { type: 'noise', color: 'pink', filter: { type: 'lowpass', freq: 1400 }, decay: 0.12, gain: 0.5 }
    ],
    { reverb: 0.3 }
  ),
  'force-swell': S(
    [
      { type: 'tone', wave: 'triangle', freq: 'E3', to: 'E4', attack: 0.3, decay: 0.7, gain: 0.25 },
      { type: 'chord', notes: ['E5', 'B5', 'E6'], wave: 'sine', decay: 1, arp: 0.08, gain: 0.15, delay: 0.25 }
    ],
    { reverb: 0.5 }
  ),
  'heal-chime': S([{ type: 'chord', notes: ['C6', 'E6', 'G6', 'C7'], wave: 'triangle', decay: 1.6, arp: 0.08, gain: 0.35 }], { reverb: 0.6 }),
  'poison-hiss': S([
    { type: 'noise', color: 'white', filter: { type: 'highpass', freq: 4500 }, attack: 0.1, decay: 1.1, gain: 0.45 },
    { type: 'tone', wave: 'sine', freq: 300, to: 700, decay: 0.07, gain: 0.25, delay: 0.2, repeat: { count: 5, every: 0.13 }, jitter: 4 }
  ]),
  critical: S(
    [
      { type: 'metal', freq: 300, decay: 0.6, harmonicity: 4.2, modulation: 30, gain: 0.4 },
      { type: 'tone', wave: 'square', freq: 'A5', to: 'A6', decay: 0.25, gain: 0.15 },
      { type: 'thump', freq: 120, to: 40, decay: 0.3, gain: 0.8 }
    ],
    { reverb: 0.3 }
  ),
  death: S([
    { type: 'tone', wave: 'sine', freq: 220, to: 55, attack: 0.05, decay: 1.8, gain: 0.4 },
    { type: 'noise', color: 'brown', filter: { type: 'lowpass', freq: 400 }, attack: 0.1, decay: 1.5, gain: 0.5 }
  ]),
  // doors, things and the party
  'door-open': S([
    { type: 'tone', wave: 'sawtooth', freq: 190, to: 120, attack: 0.25, decay: 0.7, gain: 0.25, vibrato: { rate: 14, depth: 0.6 }, filter: { type: 'bandpass', freq: 900, q: 3 } },
    { type: 'thump', freq: 120, to: 60, decay: 0.2, gain: 0.5, delay: 0.85 }
  ]),
  'door-close': S([
    { type: 'thump', freq: 110, to: 45, decay: 0.3, gain: 1 },
    { type: 'noise', color: 'brown', filter: { type: 'lowpass', freq: 500 }, decay: 0.2, gain: 0.6 }
  ]),
  'door-locked': S([
    { type: 'metal', freq: 650, decay: 0.08, harmonicity: 2.4, modulation: 8, gain: 0.4, repeat: { count: 3, every: 0.09 } },
    { type: 'thump', freq: 160, to: 80, decay: 0.08, gain: 0.6, repeat: { count: 3, every: 0.09 } }
  ]),
  'glass-break': S(
    [
      { type: 'noise', color: 'white', filter: { type: 'highpass', freq: 3200 }, decay: 0.18, gain: 0.7 },
      { type: 'metal', freq: 2900, decay: 0.3, harmonicity: 8.3, modulation: 5, gain: 0.18, repeat: { count: 6, every: 0.055 }, jitter: 9 },
      { type: 'metal', freq: 4100, decay: 0.2, harmonicity: 7.4, modulation: 4, gain: 0.1, delay: 0.3, repeat: { count: 5, every: 0.09 }, jitter: 9 }
    ],
    { reverb: 0.25 }
  ),
  'stone-slide': S(
    [
      { type: 'noise', color: 'brown', filter: { type: 'lowpass', freq: 420 }, attack: 0.3, decay: 0.9, gain: 0.9 },
      { type: 'noise', color: 'pink', filter: { type: 'bandpass', freq: 750, q: 2 }, attack: 0.3, decay: 0.8, gain: 0.25 },
      { type: 'thump', freq: 80, to: 38, decay: 0.35, gain: 0.8, delay: 1 }
    ],
    { reverb: 0.4 }
  ),
  curtain: S([{ type: 'noise', color: 'pink', filter: { type: 'bandpass', freq: 1400, to: 2300, q: 0.8 }, attack: 0.12, decay: 0.32, gain: 0.35 }]),
  coin: S([
    { type: 'metal', freq: 2400, decay: 0.45, harmonicity: 9.2, modulation: 6, gain: 0.25, repeat: { count: 2, every: 0.07 } },
    { type: 'metal', freq: 3100, decay: 0.35, harmonicity: 7.1, modulation: 5, gain: 0.18, delay: 0.16 }
  ]),
  potion: S([
    { type: 'tone', wave: 'sine', freq: 380, to: 820, decay: 0.07, gain: 0.35, repeat: { count: 5, every: 0.1 }, jitter: 3 },
    { type: 'noise', color: 'pink', filter: { type: 'lowpass', freq: 700 }, decay: 0.5, gain: 0.15 }
  ]),
  footsteps: S([
    { type: 'thump', freq: 120, to: 60, decay: 0.08, gain: 0.5, repeat: { count: 4, every: 0.45 } },
    { type: 'noise', color: 'pink', filter: { type: 'lowpass', freq: 1100 }, decay: 0.06, gain: 0.35, repeat: { count: 4, every: 0.45 } }
  ]),
  roar: S(
    [
      { type: 'tone', wave: 'sawtooth', freq: 95, to: 60, attack: 0.25, hold: 0.4, decay: 1.4, gain: 0.45, vibrato: { rate: 7, depth: 0.5 }, filter: { type: 'lowpass', freq: 900 } },
      { type: 'noise', color: 'brown', filter: { type: 'bandpass', freq: 420, q: 1.2 }, attack: 0.3, decay: 1.7, gain: 0.8 }
    ],
    { reverb: 0.35 }
  ),
  growl: S([
    { type: 'tone', wave: 'sawtooth', freq: 72, attack: 0.15, hold: 0.3, decay: 1, gain: 0.4, vibrato: { rate: 18, depth: 0.7 }, filter: { type: 'lowpass', freq: 700 } },
    { type: 'noise', color: 'brown', filter: { type: 'lowpass', freq: 380 }, attack: 0.15, decay: 1.2, gain: 0.5 }
  ]),
  'scream-distant': S(
    [
      { type: 'tone', wave: 'sine', freq: 920, to: 610, attack: 0.15, hold: 0.3, decay: 1, gain: 0.2, vibrato: { rate: 7, depth: 0.8 } },
      { type: 'noise', color: 'pink', filter: { type: 'bandpass', freq: 1500, q: 4 }, attack: 0.15, decay: 1, gain: 0.08 }
    ],
    { reverb: 0.9 }
  ),
  bell: S(
    [
      { type: 'tone', wave: 'sine', freq: 392, decay: 3.5, gain: 0.3 },
      { type: 'tone', wave: 'sine', freq: 1082, decay: 2.2, gain: 0.15 },
      { type: 'tone', wave: 'sine', freq: 2117, decay: 1.2, gain: 0.08 },
      { type: 'metal', freq: 392, decay: 0.3, harmonicity: 2.76, modulation: 6, gain: 0.08 }
    ],
    { reverb: 0.6 }
  ),
  horn: S(
    [
      { type: 'chord', notes: ['D4', 'A4'], wave: 'sawtooth', attack: 0.15, decay: 1.6, gain: 0.25 },
      { type: 'chord', notes: ['D3'], wave: 'triangle', attack: 0.15, decay: 1.6, gain: 0.3 }
    ],
    { reverb: 0.6 }
  ),
  'level-up': S(
    [
      { type: 'chord', notes: ['C5', 'E5', 'G5', 'C6'], wave: 'triangle', decay: 0.8, arp: 0.09, gain: 0.3 },
      { type: 'chord', notes: ['C5', 'E5', 'G5', 'C6'], wave: 'sawtooth', attack: 0.05, decay: 1.4, gain: 0.08, delay: 0.4 }
    ],
    { reverb: 0.5 }
  ),
  'dice-roll': S([{ type: 'noise', color: 'white', filter: { type: 'bandpass', freq: 2600, q: 3 }, decay: 0.03, gain: 0.35, repeat: { count: 8, every: 0.075 }, jitter: 5 }]),
  // ambience bits (the scatter layers use these)
  drip: S([{ type: 'tone', wave: 'sine', freq: 1100, to: 1900, decay: 0.06, gain: 0.35, jitter: 5 }], { reverb: 0.8 }),
  bird: S([{ type: 'tone', wave: 'sine', freq: 2600, to: 3600, attack: 0.01, decay: 0.08, gain: 0.18, vibrato: { rate: 30, depth: 0.5 }, repeat: { count: 3, every: 0.12 }, jitter: 3 }]),
  songbird: S([
    { type: 'tone', wave: 'sine', freq: 3200, to: 2400, attack: 0.01, decay: 0.14, gain: 0.15, jitter: 2 },
    { type: 'tone', wave: 'sine', freq: 2800, to: 3900, attack: 0.01, decay: 0.1, gain: 0.15, delay: 0.17, repeat: { count: 2, every: 0.12 }, jitter: 2 }
  ]),
  cricket: S([{ type: 'tone', wave: 'sine', freq: 4300, decay: 0.018, gain: 0.08, repeat: { count: 6, every: 0.035 } }]),
  owl: S([{ type: 'tone', wave: 'sine', freq: 410, to: 370, attack: 0.05, hold: 0.1, decay: 0.35, gain: 0.2, repeat: { count: 2, every: 0.55 } }], { reverb: 0.5 }),
  frog: S([{ type: 'tone', wave: 'square', freq: 230, to: 170, decay: 0.08, gain: 0.08, filter: { type: 'lowpass', freq: 800 }, repeat: { count: 2, every: 0.13 }, jitter: 3 }]),
  clink: S([{ type: 'metal', freq: 1900, decay: 0.2, harmonicity: 6.5, modulation: 4, gain: 0.12, jitter: 4 }]),
  crackle: S([{ type: 'noise', color: 'white', filter: { type: 'bandpass', freq: 3200, q: 2 }, decay: 0.012, gain: 0.3, repeat: { count: 3, every: 0.025 }, jitter: 6 }]),
  pop: S([{ type: 'noise', color: 'white', filter: { type: 'bandpass', freq: 1500, q: 3 }, decay: 0.04, gain: 0.4 }]),
  creak: S([{ type: 'tone', wave: 'sawtooth', freq: 150, to: 115, attack: 0.2, decay: 0.6, gain: 0.12, vibrato: { rate: 12, depth: 0.5 }, filter: { type: 'bandpass', freq: 800, q: 3 } }]),
  gull: S([{ type: 'tone', wave: 'sine', freq: 1500, to: 950, attack: 0.03, decay: 0.3, gain: 0.12, vibrato: { rate: 9, depth: 0.6 }, repeat: { count: 2, every: 0.35 }, jitter: 2 }]),
  wave: S([{ type: 'noise', color: 'pink', filter: { type: 'lowpass', freq: 500, to: 1500 }, attack: 1.4, decay: 2.4, gain: 0.5 }]),
  'dog-bark': S([
    { type: 'tone', wave: 'sawtooth', freq: 430, to: 260, decay: 0.12, gain: 0.15, filter: { type: 'bandpass', freq: 1000, q: 2 }, repeat: { count: 2, every: 0.22 } },
    { type: 'noise', color: 'pink', filter: { type: 'bandpass', freq: 900, q: 2 }, decay: 0.1, gain: 0.15, repeat: { count: 2, every: 0.22 } }
  ], { reverb: 0.4 }),
  hammer: S([{ type: 'metal', freq: 800, decay: 0.15, harmonicity: 3.1, modulation: 14, gain: 0.15, repeat: { count: 2, every: 0.55 } }], { reverb: 0.3 }),
  cart: S([
    { type: 'thump', freq: 90, to: 50, decay: 0.12, gain: 0.25, repeat: { count: 5, every: 0.3 }, jitter: 3 },
    { type: 'tone', wave: 'sawtooth', freq: 130, to: 110, attack: 0.3, decay: 1.2, gain: 0.05, vibrato: { rate: 10, depth: 0.5 }, filter: { type: 'bandpass', freq: 700, q: 3 } }
  ]),
  chain: S([{ type: 'metal', freq: 520, decay: 0.12, harmonicity: 4.4, modulation: 10, gain: 0.12, repeat: { count: 5, every: 0.08 }, jitter: 3 }], { reverb: 0.6 }),
  bubble: S([{ type: 'tone', wave: 'sine', freq: 200, to: 520, decay: 0.08, gain: 0.2, repeat: { count: 2, every: 0.18 }, jitter: 5 }]),
  laugh: S([{ type: 'tone', wave: 'triangle', freq: 260, to: 230, attack: 0.02, decay: 0.09, gain: 0.5, filter: { type: 'bandpass', freq: 900, q: 1 }, vibrato: { rate: 9, depth: 0.6 }, repeat: { count: 4, every: 0.14 }, jitter: 2 }], { reverb: 0.3 })
}

// ---------------------------------------------------------------- built-in ambience

const A = (layers: AmbienceLayer[], extra: Partial<AmbienceRecipe> = {}): AmbienceRecipe => ({ kind: 'ambience', layers, ...extra })
const murmur = (freq: number, gain: number, rate: number): AmbienceLayer => ({
  type: 'bed',
  color: 'pink',
  filter: { type: 'bandpass', freq, q: 1.3 },
  gain,
  swell: { rate, depth: 0.55, random: true }
})

export const AMBIENCE: Record<string, AmbienceRecipe> = {
  tavern: A(
    [
      { type: 'bed', color: 'brown', filter: { type: 'lowpass', freq: 420 }, gain: 0.25 },
      murmur(520, 0.3, 2.4),
      murmur(880, 0.2, 3.6),
      { type: 'scatter', sound: 'clink', every: [1.5, 6], gain: 0.9, spread: 0.8 },
      { type: 'scatter', sound: 'laugh', every: [6, 18], gain: 0.8, spread: 0.7, pitch: [-3, 4] },
      { type: 'scatter', sound: 'crackle', every: [0.3, 1.6], gain: 0.35, spread: 0.3 },
      { type: 'scatter', sound: 'creak', every: [14, 30], gain: 0.7, spread: 0.6 }
    ],
    { reverb: 0.25 }
  ),
  hearth: A([
    { type: 'bed', color: 'brown', filter: { type: 'lowpass', freq: 260 }, gain: 0.35, swell: { rate: 0.2, depth: 0.3, random: true } },
    { type: 'scatter', sound: 'crackle', every: [0.08, 0.7], gain: 0.5, spread: 0.3 },
    { type: 'scatter', sound: 'pop', every: [1.5, 5], gain: 0.5, spread: 0.3 }
  ]),
  market: A(
    [
      { type: 'bed', color: 'brown', filter: { type: 'lowpass', freq: 500 }, gain: 0.3 },
      murmur(600, 0.45, 3),
      murmur(1000, 0.3, 4.2),
      { type: 'scatter', sound: 'coin', every: [3, 9], gain: 0.6, spread: 0.9 },
      { type: 'scatter', sound: 'hammer', every: [8, 20], gain: 0.7, spread: 0.9 },
      { type: 'scatter', sound: 'cart', every: [12, 30], gain: 0.8, spread: 1 },
      { type: 'scatter', sound: 'dog-bark', every: [20, 50], gain: 0.5, spread: 1 },
      { type: 'scatter', sound: 'songbird', every: [6, 15], gain: 0.4, spread: 1 }
    ],
    { reverb: 0.15 }
  ),
  'city-night': A(
    [
      { type: 'bed', color: 'brown', filter: { type: 'lowpass', freq: 300 }, gain: 0.25 },
      { type: 'bed', color: 'pink', filter: { type: 'bandpass', freq: 500, q: 1.5 }, gain: 0.12, swell: { rate: 0.12, depth: 0.7, random: true } },
      { type: 'scatter', sound: 'dog-bark', every: [18, 45], gain: 0.4, spread: 1, pitch: [-2, 2] },
      { type: 'scatter', sound: 'owl', every: [15, 40], gain: 0.6, spread: 1 },
      { type: 'scatter', sound: 'footsteps', every: [25, 60], gain: 0.35, spread: 1 },
      { type: 'scatter', sound: 'cricket', every: [1, 4], gain: 0.5, spread: 1 }
    ],
    { reverb: 0.35 }
  ),
  'forest-day': A([
    { type: 'bed', color: 'pink', filter: { type: 'bandpass', freq: 2800, q: 0.4 }, gain: 0.1, swell: { rate: 0.25, depth: 0.7, random: true } },
    { type: 'bed', color: 'brown', filter: { type: 'lowpass', freq: 400 }, gain: 0.12 },
    { type: 'scatter', sound: 'bird', every: [1, 5], gain: 0.8, spread: 1, pitch: [-4, 4] },
    { type: 'scatter', sound: 'songbird', every: [3, 9], gain: 0.8, spread: 1, pitch: [-2, 3] }
  ]),
  'forest-night': A([
    { type: 'bed', color: 'pink', filter: { type: 'lowpass', freq: 1100 }, gain: 0.07, swell: { rate: 0.1, depth: 0.6, random: true } },
    { type: 'scatter', sound: 'cricket', every: [0.3, 1.5], gain: 0.8, spread: 1, pitch: [-1, 1] },
    { type: 'scatter', sound: 'cricket', every: [0.5, 2], gain: 0.5, spread: 1, pitch: [-3, -2] },
    { type: 'scatter', sound: 'owl', every: [10, 26], gain: 0.8, spread: 1 },
    { type: 'scatter', sound: 'frog', every: [5, 14], gain: 0.6, spread: 1 }
  ], { reverb: 0.3 }),
  rain: A([
    { type: 'bed', color: 'pink', filter: { type: 'bandpass', freq: 2600, q: 0.25 }, gain: 0.4, swell: { rate: 0.15, depth: 0.2, random: true } },
    { type: 'bed', color: 'brown', filter: { type: 'lowpass', freq: 600 }, gain: 0.22 },
    { type: 'scatter', sound: 'drip', every: [0.15, 0.8], gain: 0.25, spread: 1, pitch: [-5, 5] }
  ]),
  storm: A([
    { type: 'bed', color: 'pink', filter: { type: 'bandpass', freq: 2200, q: 0.3 }, gain: 0.5, swell: { rate: 0.2, depth: 0.3, random: true } },
    { type: 'bed', color: 'brown', filter: { type: 'lowpass', freq: 500 }, gain: 0.3 },
    { type: 'bed', color: 'pink', filter: { type: 'bandpass', freq: 450, q: 2 }, gain: 0.3, swell: { rate: 0.15, depth: 0.8, random: true } },
    { type: 'scatter', sound: 'thunder-far', every: [7, 18], gain: 0.9, spread: 1 },
    { type: 'scatter', sound: 'thunder', every: [25, 60], gain: 0.7, spread: 1 }
  ]),
  wind: A([
    { type: 'bed', color: 'pink', filter: { type: 'bandpass', freq: 480, q: 2 }, gain: 0.45, swell: { rate: 0.12, depth: 0.85, random: true } },
    { type: 'bed', color: 'white', filter: { type: 'bandpass', freq: 1300, q: 6 }, gain: 0.1, swell: { rate: 0.2, depth: 0.9, random: true } },
    { type: 'bed', color: 'brown', filter: { type: 'lowpass', freq: 200 }, gain: 0.2 }
  ]),
  'sea-shore': A([
    { type: 'bed', color: 'pink', filter: { type: 'lowpass', freq: 900 }, gain: 0.4, swell: { rate: 0.09, depth: 0.85 } },
    { type: 'bed', color: 'white', filter: { type: 'highpass', freq: 3000 }, gain: 0.06, swell: { rate: 0.09, depth: 0.9 } },
    { type: 'scatter', sound: 'gull', every: [7, 20], gain: 0.7, spread: 1, pitch: [-2, 2] }
  ]),
  harbour: A(
    [
      { type: 'bed', color: 'pink', filter: { type: 'lowpass', freq: 600 }, gain: 0.25, swell: { rate: 0.12, depth: 0.6 } },
      murmur(600, 0.12, 2.5),
      { type: 'scatter', sound: 'creak', every: [3, 9], gain: 0.8, spread: 1, pitch: [-4, 3] },
      { type: 'scatter', sound: 'gull', every: [6, 16], gain: 0.6, spread: 1 },
      { type: 'scatter', sound: 'bell', every: [40, 90], gain: 0.25, spread: 1, pitch: [5, 5] },
      { type: 'scatter', sound: 'hammer', every: [15, 35], gain: 0.4, spread: 1 }
    ],
    { reverb: 0.2 }
  ),
  'cave-drips': A(
    [
      { type: 'bed', color: 'brown', filter: { type: 'lowpass', freq: 160 }, gain: 0.3 },
      { type: 'drone', notes: ['A1'], wave: 'sine', gain: 0.05, swell: { rate: 0.05, depth: 0.5 } },
      { type: 'scatter', sound: 'drip', every: [0.6, 3], gain: 0.8, spread: 1, pitch: [-6, 6] },
      { type: 'scatter', sound: 'drip', every: [2, 6], gain: 0.5, spread: 1, pitch: [-12, -6] }
    ],
    { reverb: 0.8 }
  ),
  'dungeon-hum': A(
    [
      { type: 'drone', notes: ['D2', 'A2'], wave: 'sawtooth', filter: { type: 'lowpass', freq: 260 }, gain: 0.12, swell: { rate: 0.06, depth: 0.5 } },
      { type: 'bed', color: 'brown', filter: { type: 'lowpass', freq: 220 }, gain: 0.25 },
      { type: 'scatter', sound: 'chain', every: [20, 45], gain: 0.6, spread: 1 },
      { type: 'scatter', sound: 'drip', every: [3, 9], gain: 0.5, spread: 1, pitch: [-8, 0] },
      { type: 'scatter', sound: 'growl', every: [45, 120], gain: 0.15, spread: 1, pitch: [-5, -2] }
    ],
    { reverb: 0.7 }
  ),
  campfire: A([
    { type: 'bed', color: 'brown', filter: { type: 'lowpass', freq: 240 }, gain: 0.3, swell: { rate: 0.2, depth: 0.3, random: true } },
    { type: 'scatter', sound: 'crackle', every: [0.1, 0.8], gain: 0.5, spread: 0.3 },
    { type: 'scatter', sound: 'pop', every: [2, 6], gain: 0.4, spread: 0.3 },
    { type: 'scatter', sound: 'cricket', every: [0.6, 2.5], gain: 0.4, spread: 1 },
    { type: 'bed', color: 'pink', filter: { type: 'lowpass', freq: 800 }, gain: 0.05, swell: { rate: 0.1, depth: 0.7, random: true } }
  ]),
  temple: A(
    [
      { type: 'drone', notes: ['C3', 'G3', 'C4'], wave: 'triangle', filter: { type: 'lowpass', freq: 900 }, gain: 0.07, swell: { rate: 0.04, depth: 0.5 } },
      { type: 'bed', color: 'brown', filter: { type: 'lowpass', freq: 300 }, gain: 0.15 },
      { type: 'scatter', sound: 'bell', every: [20, 45], gain: 0.4, spread: 0.5, pitch: [-5, 0] },
      { type: 'scatter', sound: 'footsteps', every: [30, 70], gain: 0.2, spread: 1 }
    ],
    { reverb: 0.9 }
  ),
  swamp: A([
    { type: 'bed', color: 'brown', filter: { type: 'lowpass', freq: 380 }, gain: 0.22 },
    { type: 'bed', color: 'white', filter: { type: 'bandpass', freq: 6200, q: 8 }, gain: 0.05, swell: { rate: 0.3, depth: 0.8, random: true } },
    { type: 'scatter', sound: 'frog', every: [0.4, 2], gain: 0.9, spread: 1, pitch: [-5, 3] },
    { type: 'scatter', sound: 'bubble', every: [3, 9], gain: 0.6, spread: 1 },
    { type: 'scatter', sound: 'cricket', every: [1, 3], gain: 0.4, spread: 1 }
  ])
}

// ---------------------------------------------------------------- built-in music (original pieces)

// ---------------------------------------------------------------- music (see musicLibrary.ts)

export { MUSIC, MUSIC_SETS, MUSIC_ALIASES, MUSIC_TITLES, musicSetOf, musicTracksOf, stepTrack, type MusicSet } from './musicLibrary'

/** Built-in recipes by name, with what each is for. */
export function builtInSound(name: string): SoundRecipe | undefined {
  const n = name.trim().toLowerCase()
  return SFX[n] ?? AMBIENCE[n] ?? MUSIC[MUSIC_ALIASES[n] ?? n]
}

// ---------------------------------------------------------------- helpers

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

/** "C4" → MIDI 60. */
export function noteMidi(note: string): number {
  const m = /^([A-Ga-g])(#|b)?(-?[0-9])$/.exec(note)
  if (!m) throw new Error(`Bad note "${note}"`)
  return NOTE_INDEX[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12
}

export const midiHz = (m: number): number => 440 * 2 ** ((m - 69) / 12)

export function freqHz(f: number | string): number {
  return typeof f === 'number' ? f : midiHz(noteMidi(f))
}

/** Key name → pitch class (0 = C). */
export function keyPitch(key: string): number {
  const m = /^([A-G])(#|b)?$/.exec(key)
  if (!m) throw new Error(`Bad key "${key}"`)
  return (NOTE_INDEX[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12
}

export const MODE_STEPS: Record<(typeof MODES)[number], number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  'harmonic-minor': [0, 2, 3, 5, 7, 8, 11],
  'phrygian-dominant': [0, 1, 4, 5, 7, 8, 10],
  'hungarian-minor': [0, 2, 3, 6, 7, 8, 11]
}

/** MIDI note of a scale step (0 = the key's root in `octave`; may be negative or above 6). */
export function scaleMidi(key: string, mode: (typeof MODES)[number], octave: number, step: number): number {
  const steps = MODE_STEPS[mode]
  const o = Math.floor(step / 7)
  const i = ((step % 7) + 7) % 7
  return (octave + 1) * 12 + keyPitch(key) + steps[i] + o * 12
}

/** Rhythm string → bars of steps. */
export function parseRhythm(r: string | undefined, fallbackSteps = 1): string[] {
  if (!r) return ['x' + '-'.repeat(Math.max(0, fallbackSteps - 1))]
  return r
    .replace(/ /g, '')
    .split('|')
    .filter((b) => b.length > 0)
}

/** Longest a one-shot lasts, in seconds (for timing and cleanup). */
export function sfxDuration(r: SfxRecipe): number {
  let end = 0
  for (const l of r.layers) {
    const delay = l.delay ?? 0
    const rep = l.repeat ? (l.repeat.count - 1) * l.repeat.every : 0
    let len = 0
    switch (l.type) {
      case 'noise':
        len = (l.attack ?? 0.005) + l.decay
        break
      case 'tone':
        len = (l.attack ?? 0.005) + (l.hold ?? 0) + l.decay
        break
      case 'pluck':
        len = l.decay ?? 1
        break
      case 'metal':
      case 'thump':
        len = l.decay
        break
      case 'chord':
        len = (l.attack ?? 0.005) + l.decay + (l.arp ?? 0) * (l.notes.length - 1)
        break
    }
    end = Math.max(end, delay + rep + len)
  }
  return end + (r.reverb ? r.reverb * 1.5 : 0)
}

/** Names of the built-ins by kind, for tool descriptions and lists. */
export const BUILT_IN_NAMES = {
  ambience: Object.keys(AMBIENCE),
  /** Music sets (each name picks one of its tracks). */
  music: MUSIC_SETS.map((m) => m.name),
  sfx: Object.keys(SFX)
}

/** A seeded random number generator (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Stereo position and level of a sound at `from` heard by a listener at `ear` (squares). */
export function placeSound(from: { x: number; y: number }, ear: { x: number; y: number } | null): { pan: number; gain: number } {
  if (!ear) return { pan: 0, gain: 1 }
  const dx = from.x - ear.x
  const dy = from.y - ear.y
  const d = Math.hypot(dx, dy)
  const pan = Math.max(-1, Math.min(1, dx / 8))
  // Full volume within 2 squares, then quieter, never below a fifth.
  const gain = d <= 2 ? 1 : Math.max(0.2, 1 / (1 + (d - 2) / 6))
  return { pan: Math.round(pan * 100) / 100, gain: Math.round(gain * 100) / 100 }
}
