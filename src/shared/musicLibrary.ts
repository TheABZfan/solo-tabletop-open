import type { MODES, MusicPart, MusicRecipe } from './audio'
import { MORE_MUSIC } from './musicMore'

/**
 * The built-in music: sets of ten tracks (twenty for tavern, town, combat and boss) for the common situations at the table. Asking for a
 * set by name ("combat") plays one of its tracks, avoiding ones heard lately; a track can also be
 * asked for by name ("combat-3"). Everything here is original: each track is a key, a mode, a
 * chord progression and rhythm grids, and the app's melody maker writes the tune from those.
 *
 * Tracks 2-10 of a set (and all of dungeon and sacred) pair a tune (key, mode, tempo, chords) with
 * one of the set's arrangements (instruments, rhythms and levels). Levels follow the hand-tuned
 * originals of each set, so a set's tracks sit at about the same loudness.
 */

type Mode = (typeof MODES)[number]

const M = (m: Omit<MusicRecipe, 'kind'>): MusicRecipe => ({ kind: 'music', ...m })


const ORIGINALS: Record<string, MusicRecipe> = {
  'tavern-jig': M({
    tempo: 176,
    beats: 6,
    key: 'D',
    mode: 'mixolydian',
    progression: [1, 1, 7, 7, 1, 4, 7, 1],
    sections: 'AABB',
    seed: 1207,
    parts: [
      { role: 'melody', instrument: 'lute', octave: 4, rhythm: 'xxxxxx|x-xx-x|xxxx-x|x-x--.', gain: 0.7, density: 0.95 },
      { role: 'bass', instrument: 'bass', octave: 2, rhythm: 'x..x..', gain: 0.6 },
      { role: 'chords', instrument: 'harp', octave: 3, rhythm: '.x..x.', gain: 0.25, pan: -0.3 },
      { role: 'drum', instrument: 'drum', rhythm: 'x..o.t|x.to.t', gain: 0.5, from: 2 }
    ],
    reverb: 0.2
  }),
  town: M({
    tempo: 96,
    key: 'G',
    mode: 'major',
    progression: [1, 5, 6, 4],
    barsPerChord: 2,
    sections: 'ABAC',
    seed: 3301,
    parts: [
      { role: 'melody', instrument: 'flute', octave: 5, rhythm: 'x-x-x.xx|x---x.x.|x.xxx-x-|x-----..', gain: 0.45, from: 2 },
      { role: 'arp', instrument: 'harp', octave: 3, rhythm: 'xxxxxxxx', gain: 0.25, arp: 'updown' },
      { role: 'bass', instrument: 'bass', octave: 2, rhythm: 'x...x...', gain: 0.5 },
      { role: 'drum', instrument: 'drum', rhythm: 'x...o...|x..to...', gain: 0.3 }
    ],
    reverb: 0.3
  }),
  travel: M({
    tempo: 88,
    key: 'E',
    mode: 'dorian',
    progression: [1, 7, 4, 1],
    barsPerChord: 2,
    sections: 'AB',
    seed: 4417,
    parts: [
      { role: 'pad', instrument: 'strings', octave: 3, gain: 0.25 },
      { role: 'melody', instrument: 'flute', octave: 5, rhythm: 'x--.x-x-|x-------|x.x.x--x|x---x---', gain: 0.4, density: 0.9, from: 4 },
      { role: 'bass', instrument: 'bass', octave: 2, rhythm: 'x--.x-x.', gain: 0.45 },
      { role: 'drum', instrument: 'drum', rhythm: 'x..x..o.', gain: 0.35, from: 2 }
    ],
    reverb: 0.4
  }),
  exploration: M({
    tempo: 70,
    key: 'A',
    mode: 'minor',
    progression: [1, 6, 3, 7],
    barsPerChord: 2,
    sections: 'AB',
    seed: 5521,
    parts: [
      { role: 'arp', instrument: 'harp', octave: 3, rhythm: 'x.x.x.x.', gain: 0.3, arp: 'up' },
      { role: 'pad', instrument: 'strings', octave: 3, gain: 0.18 },
      { role: 'melody', instrument: 'bell', octave: 5, rhythm: 'x-------|....x---|x---x---|........', gain: 0.2, density: 0.8, from: 4 }
    ],
    gain: 2,
    reverb: 0.6
  }),
  mystery: M({
    tempo: 62,
    key: 'C',
    mode: 'phrygian',
    progression: [1, 2, 1, 7],
    barsPerChord: 2,
    seed: 6607,
    parts: [
      { role: 'drone', instrument: 'organ', octave: 2, gain: 0.2 },
      { role: 'pad', instrument: 'choir', octave: 4, gain: 0.18 },
      { role: 'melody', instrument: 'bell', octave: 5, rhythm: 'x-----..|........|..x-x---|........', gain: 0.18, density: 0.7 }
    ],
    gain: 2,
    reverb: 0.8
  }),
  tension: M({
    tempo: 84,
    key: 'D',
    mode: 'minor',
    progression: [1, 1, 6, 5],
    seed: 7703,
    parts: [
      { role: 'drone', instrument: 'organ', octave: 2, gain: 0.15 },
      { role: 'arp', instrument: 'strings', octave: 3, rhythm: 'xxxxxxxx', gain: 0.22, arp: 'updown' },
      { role: 'drum', instrument: 'drum', rhythm: 'x.......|x...x...', gain: 0.45 },
      { role: 'melody', instrument: 'horn', octave: 3, rhythm: 'x-------|........|x---x---|x-------', gain: 0.2, from: 4, density: 0.8 }
    ],
    gain: 1.6,
    reverb: 0.5
  }),
  combat: M({
    tempo: 138,
    key: 'E',
    mode: 'harmonic-minor',
    progression: [1, 6, 7, 5],
    sections: 'AABA',
    seed: 8819,
    parts: [
      { role: 'drum', instrument: 'drum', rhythm: 'x.o.x.oxx.o.x.oo|x.o.x.oxx.oox.ot', gain: 0.6 },
      { role: 'bass', instrument: 'bass', octave: 2, rhythm: 'x.x.x.x.x.x.x.xx', gain: 0.5 },
      { role: 'chords', instrument: 'strings', octave: 3, rhythm: 'x.......x..x....', gain: 0.25 },
      { role: 'melody', instrument: 'horn', octave: 4, rhythm: 'x---x-x-x---x-x-|x-x-x-x-x-------', gain: 0.32, from: 2 }
    ],
    reverb: 0.25
  }),
  boss: M({
    tempo: 120,
    key: 'C',
    mode: 'phrygian',
    progression: [1, 2, 1, 7, 1, 2, 6, 5],
    sections: 'AB',
    seed: 9901,
    parts: [
      { role: 'pad', instrument: 'choir', octave: 4, gain: 0.25 },
      { role: 'bass', instrument: 'bass', octave: 1, rhythm: 'x.xx.xx.x.xx.x.x', gain: 0.55 },
      { role: 'drum', instrument: 'drum', rhythm: 'x...x..xx.o.x...|x..xx..xx.o.o.oo', gain: 0.65 },
      { role: 'melody', instrument: 'horn', octave: 3, rhythm: 'x-------x---x---|x---x---x-------', gain: 0.35, from: 4 },
      { role: 'drone', instrument: 'organ', octave: 1, gain: 0.12 }
    ],
    reverb: 0.45
  }),
  victory: M({
    tempo: 108,
    key: 'Bb',
    mode: 'major',
    progression: [1, 4, 5, 1],
    sections: 'AB',
    seed: 1013,
    parts: [
      { role: 'melody', instrument: 'horn', octave: 4, rhythm: 'x.xxx---|x.x.x.x.|x-x-x-x-|x-------', gain: 0.4 },
      { role: 'chords', instrument: 'strings', octave: 3, rhythm: 'x---x---', gain: 0.25 },
      { role: 'bass', instrument: 'bass', octave: 2, rhythm: 'x...x.x.', gain: 0.5 },
      { role: 'drum', instrument: 'drum', rhythm: 'x...o...|x.x.o.oo', gain: 0.45 }
    ],
    reverb: 0.4
  }),
  sorrow: M({
    tempo: 58,
    key: 'F',
    mode: 'minor',
    progression: [1, 6, 4, 5],
    barsPerChord: 2,
    seed: 1129,
    parts: [
      { role: 'pad', instrument: 'strings', octave: 3, gain: 0.22 },
      { role: 'melody', instrument: 'flute', octave: 4, rhythm: 'x---x-x-|x-------|x-x-x---|x-------', gain: 0.35, density: 0.9, from: 2 },
      { role: 'arp', instrument: 'harp', octave: 3, rhythm: 'x...x...', gain: 0.2, arp: 'down' }
    ],
    gain: 2,
    reverb: 0.7
  }),
  rest: M({
    tempo: 72,
    key: 'F',
    mode: 'lydian',
    progression: [1, 2, 1, 5],
    barsPerChord: 2,
    sections: 'AB',
    seed: 1231,
    parts: [
      { role: 'arp', instrument: 'harp', octave: 3, rhythm: 'x.x.x.x.', gain: 0.28, arp: 'updown' },
      { role: 'pad', instrument: 'organ', octave: 3, gain: 0.12 },
      { role: 'melody', instrument: 'flute', octave: 5, rhythm: 'x-------|........|x---x---|x-------', gain: 0.25, density: 0.7, from: 4 }
    ],
    gain: 2,
    reverb: 0.6
  })
}


/** Instruments, rhythms and levels; a tune is played with one of these. */
interface Arrangement {
  beats?: number
  swing?: number
  gain?: number
  reverb: number
  parts: MusicPart[]
}

/** title, key, mode, tempo, chords, arrangement (index), bars per chord?, sections? */
type Tune = [string, string, Mode, number, number[], number, number?, string?]

interface SetDef {
  name: string
  /** When to use it (for the GM). */
  use: string
  barsPerChord: number
  sections: string
  /** The hand-made track 1, if the set has one. */
  first?: { title: string; recipe: MusicRecipe }
  arrangements: Arrangement[]
  tunes: Tune[]
}

const P = (
  role: MusicPart['role'],
  instrument: MusicPart['instrument'],
  gain: number,
  more: Omit<MusicPart, 'role' | 'instrument' | 'gain'> = {}
): MusicPart => ({ role, instrument, gain, ...more })

const partsOf = (r: MusicRecipe): Arrangement => ({ beats: r.beats, swing: r.swing, gain: r.gain, reverb: r.reverb ?? 0.3, parts: r.parts })

const SETS: SetDef[] = [
  {
    name: 'tavern',
    use: 'inns, taverns, feasts and merriment',
    barsPerChord: 1,
    sections: 'AABB',
    first: { title: 'The Tipsy Lantern', recipe: ORIGINALS['tavern-jig'] },
    arrangements: [
      // The jig's parts a touch quieter: in other keys and tempos they peaked a little over full scale.
      { ...partsOf(ORIGINALS['tavern-jig']), gain: 0.85 },
      {
        reverb: 0.2,
        parts: [
          P('melody', 'flute', 0.45, { octave: 5, rhythm: 'xxxxxxxx|x-xxx-x.|xxxxx-xx|x---x-..', density: 0.95 }),
          P('chords', 'lute', 0.3, { octave: 3, rhythm: '.x.x.x.x', pan: -0.25 }),
          P('bass', 'bass', 0.55, { octave: 2, rhythm: 'x...x...' }),
          P('drum', 'drum', 0.4, { rhythm: 'x.t.o.t.|x.tto.t.', from: 2 })
        ]
      },
      {
        beats: 3,
        reverb: 0.25,
        parts: [
          P('melody', 'lute', 0.65, { octave: 4, rhythm: 'x-xxx-|x---x.|x-x-xx|x-----' }),
          P('counter', 'flute', 0.28, { octave: 5, rhythm: 'x-----|..x-x-', density: 0.8, from: 4 }),
          P('bass', 'bass', 0.55, { octave: 2, rhythm: 'x.....|x...x.' }),
          P('chords', 'harp', 0.25, { octave: 3, rhythm: '..x.x.', pan: 0.25 }),
          P('drum', 'drum', 0.38, { rhythm: 'x.t.o.' })
        ]
      },
      {
        swing: 0.22,
        reverb: 0.2,
        parts: [
          P('melody', 'flute', 0.45, { octave: 5, rhythm: 'x.xxx.xx|x.x.x---' }),
          P('counter', 'lute', 0.35, { octave: 4, rhythm: 'x...x.x.|x.x.x...', density: 0.85, from: 2, pan: -0.2 }),
          P('bass', 'bass', 0.5, { octave: 2, rhythm: 'x.x.x.x.' }),
          P('drum', 'drum', 0.4, { rhythm: 'x.o.x.o.|x.otx.o.' })
        ]
      }
    ],
    tunes: [
      ['Barrel and Bench', 'G', 'mixolydian', 168, [1, 1, 7, 7, 1, 4, 5, 1], 0],
      ['The Foaming Tankard', 'A', 'dorian', 120, [1, 7, 1, 4], 1],
      ['Last Round Ballad', 'D', 'major', 96, [1, 4, 5, 1, 6, 4, 5, 1], 2, 1, 'AB'],
      ['Copper for the Piper', 'C', 'major', 112, [1, 5, 6, 4], 3, 1, 'AABA'],
      ['Hearthside Stomp', 'E', 'dorian', 172, [1, 7, 4, 1], 0],
      ["The Innkeeper's Wager", 'F', 'mixolydian', 126, [1, 1, 7, 4], 1, 1, 'AB'],
      ['Wet Boots, Warm Fire', 'Bb', 'major', 102, [1, 6, 4, 5], 2, 1, 'ABAB'],
      ['Dicing in the Corner', 'A', 'minor', 116, [1, 7, 6, 7], 3],
      ['Sing It Again, Harlow', 'G', 'major', 160, [1, 4, 1, 5, 1, 4, 5, 1], 0, 1, 'AB']
    ]
  },
  {
    name: 'town',
    use: 'towns, markets, streets and daily life',
    barsPerChord: 2,
    sections: 'AB',
    first: { title: 'Market Morning', recipe: ORIGINALS.town },
    arrangements: [
      partsOf(ORIGINALS.town),
      {
        reverb: 0.3,
        parts: [
          P('melody', 'lute', 0.6, { octave: 4, rhythm: 'x-x.x-x.|x---x.x.' }),
          P('arp', 'harp', 0.22, { octave: 3, rhythm: 'x.x.x.x.', arp: 'updown' }),
          P('bass', 'bass', 0.5, { octave: 2, rhythm: 'x...x...' }),
          P('drum', 'drum', 0.25, { rhythm: 'x...t...|x...o.t.' })
        ]
      },
      {
        beats: 6,
        reverb: 0.25,
        parts: [
          P('melody', 'flute', 0.42, { octave: 5, rhythm: 'x-xx-x|x--x--' }),
          P('chords', 'lute', 0.3, { octave: 3, rhythm: 'x..x..', pan: -0.2 }),
          P('bass', 'bass', 0.5, { octave: 2, rhythm: 'x..x..' }),
          P('drum', 'drum', 0.35, { rhythm: 'x.to.t' })
        ]
      },
      {
        gain: 1.4,
        reverb: 0.4,
        parts: [
          P('pad', 'strings', 0.2, { octave: 3 }),
          P('melody', 'harp', 0.4, { octave: 4, rhythm: 'x.x.x---|x-x-x---' }),
          P('bass', 'bass', 0.45, { octave: 2, rhythm: 'x---x---' }),
          P('counter', 'bell', 0.15, { octave: 5, rhythm: 'x-------|....x---', density: 0.7, from: 4 })
        ]
      }
    ],
    tunes: [
      ['Cobbles and Coin', 'D', 'major', 100, [1, 4, 5, 1], 1, 2, 'ABAC'],
      ['Morning Stalls', 'F', 'lydian', 110, [1, 2, 1, 5], 2, 1],
      ['The Guildhall Steps', 'C', 'major', 88, [1, 6, 2, 5], 3],
      ['Bakers Before Dawn', 'A', 'mixolydian', 92, [1, 7, 4, 1], 0, 2, 'ABAC'],
      ["Lamplighter's Round", 'E', 'dorian', 84, [1, 4, 1, 7], 3],
      ['Gossip at the Well', 'G', 'major', 112, [1, 5, 4, 5], 2, 1, 'AABA'],
      ['Ribbons and Wool', 'Bb', 'major', 96, [1, 4, 6, 5], 1],
      ['A Toll for the Bridge', 'D', 'mixolydian', 100, [1, 7, 1, 4], 0, 2, 'ABAC'],
      ['Sunlit Rooftops', 'F', 'major', 90, [1, 3, 4, 5], 1]
    ]
  },
  {
    name: 'travel',
    use: 'the road, journeys and overland travel',
    barsPerChord: 2,
    sections: 'AB',
    first: { title: 'The Open Way', recipe: ORIGINALS.travel },
    arrangements: [
      partsOf(ORIGINALS.travel),
      {
        reverb: 0.35,
        parts: [
          P('drum', 'drum', 0.4, { rhythm: 'x...x...|x...x.o.' }),
          P('bass', 'bass', 0.45, { octave: 2, rhythm: 'x.x.x.x.' }),
          P('melody', 'horn', 0.3, { octave: 4, rhythm: 'x---x-x-|x-------|x-x-x-x-|x---x---', from: 2 }),
          P('pad', 'strings', 0.2, { octave: 3 })
        ]
      },
      {
        beats: 6,
        reverb: 0.4,
        parts: [
          P('melody', 'lute', 0.6, { octave: 4, rhythm: 'x--x-x|x-----|x-xx-x|x--x--' }),
          P('arp', 'harp', 0.2, { octave: 3, rhythm: 'xxxxxx', arp: 'up' }),
          P('bass', 'bass', 0.45, { octave: 2, rhythm: 'x..x..' }),
          P('drum', 'drum', 0.3, { rhythm: 'x....o', from: 2 })
        ]
      },
      {
        gain: 1.6,
        reverb: 0.5,
        parts: [
          P('pad', 'strings', 0.22, { octave: 3 }),
          P('arp', 'harp', 0.25, { octave: 3, rhythm: 'x.x.x.x.', arp: 'updown' }),
          P('melody', 'flute', 0.38, { octave: 5, rhythm: 'x-------|x---x---|x-x-x---|x-------', from: 2 })
        ]
      }
    ],
    tunes: [
      ['Milestones', 'A', 'dorian', 92, [1, 7, 4, 1], 1],
      ['The Long Road North', 'D', 'minor', 100, [1, 6, 7, 1], 2],
      ['Wind over Heather', 'G', 'mixolydian', 80, [1, 7, 1, 4], 3],
      ['Wagon Wheels', 'C', 'major', 96, [1, 4, 5, 1], 0, 1, 'AABA'],
      ['Ferry at Dusk', 'F', 'lydian', 76, [1, 2, 1, 5], 3],
      ["Boots on the King's Way", 'E', 'minor', 100, [1, 7, 6, 7], 1, 1, 'AABA'],
      ['Hills Beyond Hills', 'B', 'dorian', 104, [1, 4, 1, 7], 2],
      ['A Camp by the River', 'D', 'major', 72, [1, 5, 6, 4], 3],
      ['Forded Streams', 'A', 'mixolydian', 90, [1, 7, 4, 1], 0, 2, 'ABAC']
    ]
  },
  {
    name: 'exploration',
    use: 'wilds, ruins, searching and wandering',
    barsPerChord: 2,
    sections: 'AB',
    first: { title: 'Paths Unwalked', recipe: ORIGINALS.exploration },
    arrangements: [
      partsOf(ORIGINALS.exploration),
      {
        gain: 2,
        reverb: 0.6,
        parts: [
          P('drone', 'organ', 0.15, { octave: 2 }),
          P('arp', 'harp', 0.3, { octave: 3, rhythm: 'x...x.x.', arp: 'random' }),
          P('melody', 'flute', 0.3, { octave: 4, rhythm: 'x-------|....x---|x---x---|........', density: 0.85, from: 2 })
        ]
      },
      {
        gain: 1.8,
        reverb: 0.55,
        parts: [
          P('pad', 'strings', 0.16, { octave: 3 }),
          P('melody', 'harp', 0.35, { octave: 4, rhythm: 'x.x.x...|x...x.x.', density: 0.9 }),
          P('bass', 'bass', 0.3, { octave: 2, rhythm: 'x-------' })
        ]
      },
      {
        beats: 3,
        gain: 2,
        reverb: 0.65,
        parts: [
          P('arp', 'harp', 0.28, { octave: 3, rhythm: 'x.x.x.', arp: 'up' }),
          P('pad', 'choir', 0.14, { octave: 4 }),
          P('melody', 'bell', 0.18, { octave: 5, rhythm: 'x-----|..x---', density: 0.8, from: 4 })
        ]
      }
    ],
    tunes: [
      ['Moss on Old Stones', 'D', 'dorian', 66, [1, 7, 4, 1], 1],
      ['Unmapped', 'E', 'minor', 72, [1, 6, 3, 7], 2],
      ['Fern Hollow', 'G', 'lydian', 80, [1, 2, 6, 5], 3],
      ['The Overgrown Stair', 'C', 'minor', 64, [1, 4, 6, 5], 0],
      ['Lantern Light Ahead', 'F', 'dorian', 70, [1, 4, 1, 7], 2],
      ['Footprints in Dust', 'B', 'minor', 62, [1, 6, 7, 1], 1],
      ['Where the River Bends', 'A', 'dorian', 84, [1, 7, 4, 4], 3],
      ['Old Roots', 'D', 'minor', 68, [1, 3, 7, 6], 0],
      ['A Door Nobody Opened', 'E', 'phrygian', 60, [1, 2, 7, 1], 1]
    ]
  },
  {
    name: 'mystery',
    use: 'investigation, secrets, puzzles and eerie calm',
    barsPerChord: 2,
    sections: 'AB',
    first: { title: 'Unanswered', recipe: ORIGINALS.mystery },
    arrangements: [
      partsOf(ORIGINALS.mystery),
      {
        gain: 2,
        reverb: 0.8,
        parts: [
          P('pad', 'strings', 0.15, { octave: 3 }),
          P('melody', 'harp', 0.3, { octave: 4, rhythm: 'x-------|........|..x.x---|........', density: 0.7 }),
          P('drone', 'organ', 0.18, { octave: 1 })
        ]
      },
      {
        gain: 2,
        reverb: 0.75,
        parts: [
          P('arp', 'bell', 0.12, { octave: 4, rhythm: 'x...x...', arp: 'random' }),
          P('drone', 'organ', 0.16, { octave: 2 }),
          P('melody', 'flute', 0.25, { octave: 4, rhythm: 'x-------|........|x---x---|........', density: 0.75, from: 2 })
        ]
      },
      {
        beats: 3,
        gain: 2,
        reverb: 0.8,
        parts: [
          P('pad', 'choir', 0.16, { octave: 4 }),
          P('arp', 'harp', 0.25, { octave: 3, rhythm: 'x.x...', arp: 'down', density: 0.8 }),
          P('bass', 'bass', 0.25, { octave: 2, rhythm: 'x-----' })
        ]
      }
    ],
    tunes: [
      ['A Name Left Unsaid', 'A', 'phrygian', 60, [1, 2, 7, 1], 1],
      ['Candle Wax', 'D', 'harmonic-minor', 64, [1, 6, 5, 1], 2],
      ['Masks', 'F', 'minor', 70, [1, 7, 6, 5], 3],
      ['The Locked Study', 'E', 'phrygian', 56, [1, 2, 1, 7], 0],
      ['Ink and Ash', 'G', 'minor', 62, [1, 4, 1, 6], 1],
      ['Who Rang the Bell?', 'B', 'phrygian', 60, [1, 2, 6, 7], 2],
      ['Hidden Ledger', 'C', 'harmonic-minor', 72, [1, 4, 5, 1], 3],
      ['Footsteps Above', 'D', 'phrygian', 58, [1, 7, 2, 1], 0],
      ['The Fourth Key', 'A', 'minor', 54, [1, 6, 2, 5], 1]
    ]
  },
  {
    name: 'tension',
    use: 'danger close by, sneaking, standoffs and dread',
    barsPerChord: 1,
    sections: 'AB',
    first: { title: 'Knife Edge', recipe: ORIGINALS.tension },
    arrangements: [
      partsOf(ORIGINALS.tension),
      {
        gain: 1.6,
        reverb: 0.5,
        parts: [
          P('drum', 'drum', 0.5, { rhythm: 'x..x....|x..x....' }),
          P('drone', 'organ', 0.15, { octave: 2 }),
          P('pad', 'strings', 0.18, { octave: 3 }),
          P('melody', 'bell', 0.15, { octave: 4, rhythm: 'x-------|........|........|x---x---', density: 0.8, from: 4 })
        ]
      },
      {
        gain: 1.5,
        reverb: 0.45,
        parts: [
          P('bass', 'bass', 0.45, { octave: 2, rhythm: 'x.x.x.x.' }),
          P('arp', 'strings', 0.2, { octave: 3, rhythm: 'xxxxxxxx', arp: 'up' }),
          P('drum', 'drum', 0.4, { rhythm: 'x.......|x.....t.' }),
          P('melody', 'horn', 0.2, { octave: 3, rhythm: 'x-------|x---x---', density: 0.8, from: 4 })
        ]
      },
      {
        gain: 1.7,
        reverb: 0.5,
        parts: [
          P('drum', 'drum', 0.35, { rhythm: 't.t.t.t.|t.t.x.t.' }),
          P('drone', 'organ', 0.15, { octave: 2 }),
          P('arp', 'harp', 0.22, { octave: 3, rhythm: 'x.x.x.x.', arp: 'random' })
        ]
      }
    ],
    tunes: [
      ['Held Breath', 'E', 'minor', 80, [1, 1, 6, 5], 1],
      ['Something in the Reeds', 'A', 'harmonic-minor', 90, [1, 6, 5, 5], 2],
      ['The Watch Changes', 'C', 'minor', 76, [1, 7, 6, 7], 3],
      ['Shadows Lengthen', 'F', 'phrygian', 84, [1, 2, 1, 7], 0],
      ['Too Quiet', 'G', 'minor', 72, [1, 1, 4, 5], 1],
      ['Tripwire', 'B', 'minor', 96, [1, 6, 7, 5], 2],
      ['Eyes in the Treeline', 'D', 'phrygian', 78, [1, 2, 6, 5], 3],
      ['Before the Storm', 'E', 'harmonic-minor', 88, [1, 4, 5, 1], 0],
      ['Countdown', 'A', 'minor', 100, [1, 7, 6, 5], 2]
    ]
  },
  {
    name: 'combat',
    use: 'ordinary fights',
    barsPerChord: 1,
    sections: 'AABA',
    first: { title: 'Steel Drawn', recipe: ORIGINALS.combat },
    arrangements: [
      partsOf(ORIGINALS.combat),
      {
        beats: 6,
        reverb: 0.25,
        parts: [
          P('drum', 'drum', 0.55, { rhythm: 'x.ox.o|x.oxoo' }),
          P('bass', 'bass', 0.5, { octave: 2, rhythm: 'x.xx.x' }),
          P('chords', 'strings', 0.25, { octave: 3, rhythm: 'x..x..' }),
          P('melody', 'horn', 0.3, { octave: 4, rhythm: 'x-xx-x|x--x--|x-x-x-|x-----', from: 2 })
        ]
      },
      {
        reverb: 0.2,
        parts: [
          P('drum', 'drum', 0.6, { rhythm: 'x.x.o.x.x.x.o.xo' }),
          P('bass', 'bass', 0.4, { octave: 2, rhythm: 'xxxxxxxxxxxxxxxx' }),
          P('arp', 'strings', 0.2, { octave: 3, rhythm: 'x.x.x.x.x.x.x.x.', arp: 'updown' }),
          P('melody', 'horn', 0.3, { octave: 4, rhythm: 'x---x---x-x-x---|x-------x---x---', from: 2 })
        ]
      },
      {
        reverb: 0.3,
        parts: [
          P('drum', 'drum', 0.6, { rhythm: 'x...o..xx...o.o.' }),
          P('bass', 'bass', 0.5, { octave: 2, rhythm: 'x..x..x.x..x..x.' }),
          P('chords', 'horn', 0.2, { octave: 3, rhythm: 'x.......x.......' }),
          P('melody', 'strings', 0.3, { octave: 4, rhythm: 'x-x-x-x-x---x---|x-x-x---x-------', from: 2 })
        ]
      }
    ],
    tunes: [
      ['Steel and Splinters', 'A', 'harmonic-minor', 144, [1, 6, 7, 5], 1],
      ['Blood on the Cobbles', 'D', 'minor', 150, [1, 7, 6, 5], 2],
      ['Shield Wall', 'C', 'minor', 132, [1, 6, 4, 5], 3, 1, 'AB'],
      ['Ambush at the Ford', 'G', 'phrygian', 140, [1, 2, 1, 7], 0],
      ['Torches and Blades', 'B', 'minor', 146, [1, 6, 3, 7], 2],
      ['Hold the Line', 'F', 'harmonic-minor', 128, [1, 4, 5, 1], 3, 1, 'AB'],
      ['Ravens Circle', 'E', 'phrygian', 136, [1, 2, 6, 5], 1],
      ['Cut Them Off!', 'A', 'minor', 156, [1, 7, 6, 7], 2],
      ['No Quarter', 'D', 'harmonic-minor', 142, [1, 6, 7, 5], 0, 1, 'AB']
    ]
  },
  {
    name: 'boss',
    use: 'big, deadly or climactic fights',
    barsPerChord: 1,
    sections: 'AB',
    first: { title: 'The Dread Lord', recipe: ORIGINALS.boss },
    arrangements: [
      partsOf(ORIGINALS.boss),
      {
        reverb: 0.5,
        parts: [
          P('drum', 'drum', 0.65, { rhythm: 'x.......x...x...|x.......x.x.x.x.' }),
          P('drone', 'organ', 0.15, { octave: 1 }),
          P('pad', 'strings', 0.25, { octave: 3 }),
          P('melody', 'horn', 0.35, { octave: 3, rhythm: 'x-------x-------|x---x---x-------', from: 2 }),
          P('bass', 'bass', 0.55, { octave: 1, rhythm: 'x.......x.......' })
        ]
      },
      {
        reverb: 0.4,
        parts: [
          P('drum', 'drum', 0.6, { rhythm: 'x.xxo.x.x.xxo.oo' }),
          P('bass', 'bass', 0.5, { octave: 1, rhythm: 'x.x.x.x.x.x.x.x.' }),
          P('arp', 'strings', 0.2, { octave: 3, rhythm: 'xxxxxxxxxxxxxxxx', arp: 'up' }),
          P('pad', 'choir', 0.22, { octave: 4 }),
          P('melody', 'horn', 0.3, { octave: 4, rhythm: 'x---x---x-x-x---|x-------x-------', from: 4 })
        ]
      },
      {
        reverb: 0.55,
        parts: [
          P('pad', 'choir', 0.28, { octave: 4 }),
          P('drone', 'organ', 0.15, { octave: 1 }),
          P('drum', 'drum', 0.65, { rhythm: 'x.....x.x.......' }),
          P('melody', 'bell', 0.18, { octave: 4, rhythm: 'x-------x---x---' }),
          P('bass', 'bass', 0.5, { octave: 1, rhythm: 'x-------x---x---' })
        ]
      }
    ],
    tunes: [
      ['The Throne of Bones', 'D', 'phrygian', 112, [1, 2, 1, 7, 1, 2, 6, 5], 1],
      ['Wings of Cinder', 'A', 'harmonic-minor', 132, [1, 6, 7, 5], 2],
      ['The Old Thing Wakes', 'E', 'phrygian', 100, [1, 2, 7, 1], 3],
      ["The Warlord's Due", 'G', 'minor', 124, [1, 6, 4, 5, 1, 6, 7, 5], 0],
      ['Crown of Thorns', 'B', 'harmonic-minor', 118, [1, 4, 5, 1], 1],
      ['Maw of the Deep', 'C#', 'phrygian', 104, [1, 2, 6, 7], 3],
      ['Last Stand', 'F', 'minor', 136, [1, 7, 6, 5], 2],
      ['The Bone King Dances', 'D', 'harmonic-minor', 116, [1, 6, 2, 5], 0],
      ['Heart of the Mountain', 'A', 'phrygian', 120, [1, 2, 1, 7], 2]
    ]
  },
  {
    name: 'victory',
    use: 'after a win, rewards, celebrations and triumphs',
    barsPerChord: 1,
    sections: 'AB',
    first: { title: 'The Day Is Ours', recipe: ORIGINALS.victory },
    arrangements: [
      partsOf(ORIGINALS.victory),
      {
        beats: 6,
        reverb: 0.3,
        parts: [
          P('melody', 'flute', 0.42, { octave: 5, rhythm: 'x-xx-x|x--x--' }),
          P('chords', 'lute', 0.3, { octave: 3, rhythm: 'x..x..', pan: -0.2 }),
          P('bass', 'bass', 0.5, { octave: 2, rhythm: 'x..x..' }),
          P('drum', 'drum', 0.4, { rhythm: 'x.to.t' })
        ]
      },
      {
        reverb: 0.45,
        parts: [
          P('melody', 'horn', 0.4, { octave: 4, rhythm: 'x---x-x-|x-------' }),
          P('counter', 'strings', 0.2, { octave: 4, rhythm: 'x-------|x---x---', from: 2 }),
          P('bass', 'bass', 0.5, { octave: 2, rhythm: 'x...x...' }),
          P('drum', 'drum', 0.45, { rhythm: 'x...o...|x.o.o.oo' })
        ]
      },
      {
        gain: 1.4,
        reverb: 0.5,
        parts: [
          P('pad', 'strings', 0.2, { octave: 3 }),
          P('melody', 'harp', 0.4, { octave: 4, rhythm: 'x.x.x---|x-x-x---' }),
          P('bass', 'bass', 0.45, { octave: 2, rhythm: 'x---x---' }),
          P('counter', 'bell', 0.15, { octave: 5, rhythm: 'x-------|x-------', from: 2 })
        ]
      }
    ],
    tunes: [
      ['Banners Raised', 'D', 'major', 112, [1, 4, 5, 1], 2],
      ['Spoils Shared', 'G', 'mixolydian', 120, [1, 7, 4, 1], 1],
      ['Dawn After', 'F', 'major', 84, [1, 5, 6, 4], 3, 2],
      ["Heroes' Welcome", 'C', 'major', 104, [1, 4, 1, 5], 0],
      ['The Road Home', 'A', 'major', 96, [1, 6, 4, 5], 3, 2],
      ['Raise the Cups', 'E', 'mixolydian', 126, [1, 4, 7, 1], 1],
      ['Laurels', 'Eb', 'major', 110, [1, 4, 5, 1], 2],
      ['We Live Another Day', 'G', 'major', 100, [1, 5, 4, 1], 0],
      ['Bells over the Walls', 'D', 'lydian', 92, [1, 2, 1, 5], 3, 2]
    ]
  },
  {
    name: 'sorrow',
    use: 'loss, grief, farewells and sad moments',
    barsPerChord: 2,
    sections: 'AB',
    first: { title: 'Empty Hearth', recipe: ORIGINALS.sorrow },
    arrangements: [
      partsOf(ORIGINALS.sorrow),
      {
        gain: 1.8,
        reverb: 0.75,
        parts: [
          P('pad', 'choir', 0.18, { octave: 4 }),
          P('melody', 'strings', 0.3, { octave: 4, rhythm: 'x-------|x---x---|x-------|x-------' }),
          P('bass', 'bass', 0.25, { octave: 2, rhythm: 'x-------' })
        ]
      },
      {
        beats: 3,
        gain: 2,
        reverb: 0.7,
        parts: [
          P('arp', 'harp', 0.25, { octave: 3, rhythm: 'x.x.x.', arp: 'down' }),
          P('melody', 'flute', 0.32, { octave: 4, rhythm: 'x---x-|x-----', density: 0.9 }),
          P('pad', 'strings', 0.18, { octave: 3 })
        ]
      },
      {
        gain: 2,
        reverb: 0.75,
        parts: [
          P('drone', 'organ', 0.16, { octave: 2 }),
          P('melody', 'bell', 0.2, { octave: 4, rhythm: 'x-------|........|x---x---|........' }),
          P('pad', 'strings', 0.18, { octave: 3 })
        ]
      }
    ],
    tunes: [
      ['The Empty Chair', 'D', 'minor', 56, [1, 6, 3, 7], 1],
      ['Ashes on the Wind', 'A', 'minor', 72, [1, 4, 6, 5], 2],
      ['Lowered Banners', 'C', 'minor', 54, [1, 6, 4, 5], 3],
      ['Letters Never Sent', 'E', 'minor', 62, [1, 7, 6, 5], 0],
      ['Grey Morning', 'G', 'dorian', 58, [1, 4, 1, 7], 1],
      ['The Last Lantern', 'B', 'minor', 66, [1, 6, 7, 1], 2],
      ['Rain on a Grave', 'F#', 'minor', 52, [1, 4, 5, 1], 3],
      ['What We Carried', 'D', 'dorian', 60, [1, 7, 4, 1], 0],
      ['Gone Beyond the Hills', 'A', 'minor', 56, [1, 6, 2, 5], 1]
    ]
  },
  {
    name: 'rest',
    use: 'camp, rests, quiet talk and safe moments',
    barsPerChord: 2,
    sections: 'AB',
    first: { title: 'Safe for Tonight', recipe: ORIGINALS.rest },
    arrangements: [
      partsOf(ORIGINALS.rest),
      {
        gain: 1.4,
        reverb: 0.5,
        parts: [
          P('melody', 'lute', 0.5, { octave: 4, rhythm: 'x---x.x.|x-------', density: 0.85 }),
          P('bass', 'bass', 0.35, { octave: 2, rhythm: 'x---x---' }),
          P('arp', 'harp', 0.2, { octave: 3, rhythm: 'x...x...', arp: 'up' })
        ]
      },
      {
        beats: 3,
        gain: 2,
        reverb: 0.6,
        parts: [
          P('arp', 'harp', 0.26, { octave: 3, rhythm: 'x.x.x.', arp: 'updown' }),
          P('melody', 'flute', 0.25, { octave: 5, rhythm: 'x---x-|x-----', density: 0.8, from: 2 }),
          P('pad', 'strings', 0.14, { octave: 3 })
        ]
      },
      {
        gain: 2,
        reverb: 0.65,
        parts: [
          P('pad', 'organ', 0.12, { octave: 3 }),
          P('melody', 'bell', 0.18, { octave: 5, rhythm: 'x-------|....x---', density: 0.8 }),
          P('arp', 'harp', 0.22, { octave: 3, rhythm: 'x.x.x.x.', arp: 'up' })
        ]
      }
    ],
    tunes: [
      ['Embers', 'D', 'major', 68, [1, 4, 1, 5], 1],
      ['Hush Now', 'G', 'major', 84, [1, 6, 4, 5], 2],
      ['Under Many Stars', 'C', 'lydian', 64, [1, 2, 1, 5], 3],
      ['Bread and Broth', 'A', 'major', 70, [1, 5, 6, 4], 0],
      ['Soft Rain on Canvas', 'E', 'mixolydian', 66, [1, 7, 4, 1], 1],
      ['The Inn Window', 'F', 'major', 80, [1, 4, 6, 5], 2],
      ['Dreaming of Home', 'Bb', 'major', 62, [1, 3, 4, 1], 3],
      ['Whetstone by Firelight', 'D', 'dorian', 70, [1, 4, 1, 7], 1],
      ['Morning Mist', 'G', 'lydian', 74, [1, 2, 6, 5], 0]
    ]
  },
  {
    name: 'dungeon',
    use: 'dungeons, caves, crypts and deep places',
    barsPerChord: 2,
    sections: 'AB',
    arrangements: [
      {
        gain: 1.8,
        reverb: 0.7,
        parts: [
          P('drone', 'organ', 0.18, { octave: 1 }),
          P('pad', 'strings', 0.18, { octave: 2 }),
          P('melody', 'bell', 0.18, { octave: 4, rhythm: 'x-------|........|x---x---|........', density: 0.75, from: 2 }),
          P('drum', 'drum', 0.45, { rhythm: 'x.......|........' })
        ]
      },
      {
        gain: 2,
        reverb: 0.75,
        parts: [
          P('arp', 'harp', 0.28, { octave: 3, rhythm: 'x...x...', arp: 'random' }),
          P('drone', 'organ', 0.15, { octave: 2 }),
          P('melody', 'flute', 0.25, { octave: 4, rhythm: 'x-------|....x---|........|x---x---', density: 0.8, from: 4 })
        ]
      },
      {
        beats: 3,
        gain: 1.8,
        reverb: 0.75,
        parts: [
          P('pad', 'choir', 0.16, { octave: 3 }),
          P('bass', 'bass', 0.35, { octave: 1, rhythm: 'x-----' }),
          P('melody', 'horn', 0.2, { octave: 3, rhythm: 'x-----|..x---', density: 0.8, from: 2 })
        ]
      },
      {
        gain: 1.7,
        reverb: 0.65,
        parts: [
          P('drum', 'drum', 0.4, { rhythm: 'x...x...|x...x..t' }),
          P('drone', 'organ', 0.15, { octave: 1 }),
          P('arp', 'strings', 0.2, { octave: 3, rhythm: 'x.x.x.x.', arp: 'down' }),
          P('melody', 'bell', 0.15, { octave: 4, rhythm: 'x-------|........', density: 0.8, from: 4 })
        ]
      }
    ],
    tunes: [
      ['Below the Keep', 'D', 'phrygian', 64, [1, 2, 1, 7], 0],
      ['Cold Stone', 'A', 'minor', 60, [1, 6, 7, 1], 1],
      ['Bone Dust', 'E', 'harmonic-minor', 72, [1, 6, 5, 1], 2],
      ['The Torch Gutters', 'C', 'minor', 70, [1, 7, 6, 7], 3],
      ['The Sunken Vault', 'F', 'phrygian', 56, [1, 2, 7, 1], 0],
      ['Chains in the Dark', 'G', 'minor', 62, [1, 4, 6, 5], 1],
      ['Forgotten Shrine', 'B', 'phrygian', 66, [1, 2, 6, 7], 2],
      ['Deeper Still', 'D', 'minor', 72, [1, 6, 3, 7], 3],
      ['Echoing Halls', 'E', 'minor', 58, [1, 7, 6, 5], 1],
      ["The Warden's Door", 'A', 'harmonic-minor', 66, [1, 4, 5, 1], 0]
    ]
  },
  {
    name: 'sacred',
    use: 'temples, shrines, holy places and moments of wonder',
    barsPerChord: 2,
    sections: 'AB',
    arrangements: [
      {
        gain: 2,
        reverb: 0.85,
        parts: [
          P('pad', 'choir', 0.22, { octave: 4 }),
          P('drone', 'organ', 0.15, { octave: 2 }),
          P('melody', 'bell', 0.18, { octave: 5, rhythm: 'x-------|x---x---|x-------|........' })
        ]
      },
      {
        gain: 2,
        reverb: 0.75,
        parts: [
          P('arp', 'harp', 0.25, { octave: 3, rhythm: 'x.x.x.x.', arp: 'updown' }),
          P('pad', 'organ', 0.12, { octave: 3 }),
          P('melody', 'flute', 0.28, { octave: 5, rhythm: 'x-------|x---x---', from: 2 })
        ]
      },
      {
        beats: 3,
        gain: 1.8,
        reverb: 0.8,
        parts: [
          P('chords', 'organ', 0.2, { octave: 3, rhythm: 'x-----' }),
          P('melody', 'choir', 0.25, { octave: 4, rhythm: 'x---x-|x-----' }),
          P('bass', 'bass', 0.3, { octave: 2, rhythm: 'x-----' })
        ]
      },
      {
        gain: 2,
        reverb: 0.8,
        parts: [
          P('arp', 'bell', 0.12, { octave: 4, rhythm: 'x...x...', arp: 'up' }),
          P('pad', 'strings', 0.18, { octave: 3 }),
          P('melody', 'harp', 0.35, { octave: 4, rhythm: 'x.x.x---|x-------' })
        ]
      }
    ],
    tunes: [
      ['Light Through Glass', 'F', 'lydian', 60, [1, 2, 1, 5], 0],
      ['The Quiet Altar', 'C', 'major', 64, [1, 4, 1, 5], 1],
      ['Hymn of the Dawn', 'G', 'major', 72, [1, 4, 5, 1], 2],
      ['Starfall Chapel', 'D', 'lydian', 58, [1, 2, 6, 5], 3],
      ['Vigil', 'A', 'dorian', 56, [1, 4, 1, 7], 0],
      ['Blessed Waters', 'E', 'major', 66, [1, 6, 4, 5], 1],
      ["The Pilgrim's Psalm", 'Bb', 'major', 70, [1, 5, 6, 4], 2],
      ['Grace', 'F', 'major', 62, [1, 3, 4, 1], 3],
      ['Old Gods Listening', 'D', 'dorian', 54, [1, 7, 4, 1], 0],
      ['Sanctuary', 'G', 'lydian', 60, [1, 2, 1, 7], 1]
    ]
  }
]

// The second ten tracks of tavern, town, combat and boss (see musicMore.ts).
for (const [name, more] of Object.entries(MORE_MUSIC)) {
  const set = SETS.find((s) => s.name === name)!
  const base = set.arrangements.length
  set.arrangements.push(...more.arrangements)
  set.tunes.push(...more.tunes.map((t): Tune => [t[0], t[1], t[2], t[3], t[4], t[5] + base, t[6], t[7]]))
}

/** A stable seed from a track name, so each track's tune is always the same. */
function seedOf(name: string): number {
  let h = 2166136261
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619)
  return (h >>> 0) % 1000000
}

export interface MusicSet {
  name: string
  use: string
  /** Track names, e.g. combat-1 … combat-10. */
  tracks: string[]
}

/** Every built-in track by name (combat-1, combat-2 …). */
export const MUSIC: Record<string, MusicRecipe> = {}
/** Each track's title, shown to the player. */
export const MUSIC_TITLES: Record<string, string> = {}
/** Old names that still work. */
export const MUSIC_ALIASES: Record<string, string> = { 'tavern-jig': 'tavern-1' }
export const MUSIC_SETS: MusicSet[] = []

for (const set of SETS) {
  const tracks: string[] = []
  const add = (title: string, recipe: MusicRecipe): void => {
    const name = `${set.name}-${tracks.length + 1}`
    tracks.push(name)
    MUSIC[name] = recipe
    MUSIC_TITLES[name] = title
  }
  if (set.first) add(set.first.title, set.first.recipe)
  for (const [title, key, mode, tempo, progression, arr, bpc, sections] of set.tunes) {
    const a = set.arrangements[arr]
    const name = `${set.name}-${tracks.length + 1}`
    add(
      title,
      M({
        tempo,
        ...(a.beats ? { beats: a.beats } : {}),
        key,
        mode,
        progression,
        barsPerChord: bpc ?? set.barsPerChord,
        sections: sections ?? set.sections,
        ...(a.swing ? { swing: a.swing } : {}),
        seed: seedOf(name),
        parts: a.parts,
        ...(a.gain ? { gain: a.gain } : {}),
        reverb: a.reverb
      })
    )
  }
  MUSIC_SETS.push({ name: set.name, use: set.use, tracks })
}

/** The set a track belongs to ("combat-3" → "combat"), or null. */
export function musicSetOf(track: string): string | null {
  const n = MUSIC_ALIASES[track] ?? track
  return MUSIC_SETS.find((s) => s.tracks.includes(n))?.name ?? null
}

/** A built-in set's tracks with their titles, for the player's music picker. */
export function musicTracksOf(set: string): { ref: string; label: string }[] {
  return (MUSIC_SETS.find((s) => s.name === set)?.tracks ?? []).map((ref) => ({ ref, label: MUSIC_TITLES[ref] ?? ref }))
}

/**
 * The next (dir 1) or previous (dir -1) track in a list, wrapping round at the ends.
 * If the current track isn't in the list, next starts at the first and previous at the last.
 */
export function stepTrack(list: string[], current: string | null, dir: 1 | -1): string | null {
  if (!list.length) return null
  const cur = current ? (MUSIC_ALIASES[current] ?? current) : null
  const i = cur ? list.indexOf(cur) : -1
  if (i < 0) return dir === 1 ? list[0] : list[list.length - 1]
  return list[(i + dir + list.length) % list.length]
}
