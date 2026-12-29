import type { MODES, MusicPart } from "./audio";

/**
 * The second ten tracks of the most-played sets (tavern, town, combat, boss), added 2026-12-19.
 * They are meant to sound plainly different from the first ten: new instruments (fiddle, tin
 * whistle, accordion, hammered dulcimer, brass, staccato strings, war drums, tambourine), new
 * dance forms and time signatures (reels, slip jigs, polkas, waltzes, 7/8, 5/4, 12/8) and two
 * new scales (phrygian-dominant, hungarian-minor). Parts marked `only` join in later sections,
 * so a track builds rather than looping one texture.
 *
 * Each set lists its arrangements and its tunes; a tune's arrangement index counts from the
 * first arrangement here, not the set's older ones.
 */

type Mode = (typeof MODES)[number];

interface Arrangement {
  beats?: number;
  swing?: number;
  gain?: number;
  reverb: number;
  parts: MusicPart[];
}

/** title, key, mode, tempo, chords, arrangement (index), bars per chord?, sections? */
type Tune = [string, string, Mode, number, number[], number, number?, string?];

const P = (
  role: MusicPart["role"],
  instrument: MusicPart["instrument"],
  gain: number,
  more: Omit<MusicPart, "role" | "instrument" | "gain"> = {},
): MusicPart => ({ role, instrument, gain, ...more });

export const MORE_MUSIC: Record<
  string,
  { arrangements: Arrangement[]; tunes: Tune[] }
> = {
  tavern: {
    arrangements: [
      // 0: a fast reel, fiddle lead, accordion on the off-beats, whistle joins in the B part.
      {
        gain: 1.06,
        reverb: 0.2,
        parts: [
          P("melody", "fiddle", 0.55, {
            octave: 4,
            rhythm: "xxxxxxxx|xxxx-xxx|xxxxxxxx|x-xxx-..",
            density: 0.95,
          }),
          P("counter", "whistle", 0.45, {
            octave: 5,
            rhythm: "x-x-x-x-|x---x---",
            only: "B",
          }),
          P("chords", "accordion", 0.35, {
            octave: 3,
            rhythm: ".x.x.x.x",
            pan: -0.25,
          }),
          P("bass", "bass", 0.55, { octave: 2, rhythm: "x...x..." }),
          P("drum", "tambourine", 0.5, {
            rhythm: "x.o.x.o.|x.otx.oo",
            from: 2,
          }),
        ],
      },
      // 1: a slip jig in 9/8, tin whistle lead.
      {
        beats: 3,
        gain: 1.2,
        reverb: 0.22,
        parts: [
          P("melody", "whistle", 0.5, {
            octave: 5,
            rhythm: "x-xx-xx-x|xxx-xxx--|x-xx-xx-x|x--x--x--",
          }),
          P("counter", "fiddle", 0.35, {
            octave: 4,
            rhythm: "x--x--x--|x--------",
            density: 0.9,
            only: "B",
          }),
          P("chords", "dulcimer", 0.3, {
            octave: 3,
            rhythm: "...x..x..",
            pan: 0.25,
          }),
          P("bass", "bass", 0.5, { octave: 2, rhythm: "x.....x.." }),
          P("drum", "tambourine", 0.45, { rhythm: "x..t..o.." }),
        ],
      },
      // 2: an oom-pah polka, all accordion.
      {
        beats: 2,
        reverb: 0.18,
        parts: [
          P("bass", "bass", 0.6, { octave: 2, rhythm: "x.x." }),
          P("chords", "accordion", 0.4, {
            octave: 3,
            rhythm: ".x.x",
            pan: -0.2,
          }),
          P("melody", "accordion", 0.45, {
            octave: 4,
            rhythm: "x.xx|x-x.|xxxx|x---",
          }),
          P("counter", "whistle", 0.35, {
            octave: 5,
            rhythm: "x---|x-x-",
            only: "B",
          }),
          P("drum", "tambourine", 0.45, { rhythm: "x.o.|x.oo" }),
        ],
      },
      // 3: a slow bard's ballad on hammered dulcimer over an accordion bed.
      {
        beats: 3,
        gain: 1.55,
        reverb: 0.35,
        parts: [
          P("melody", "dulcimer", 0.6, {
            octave: 4,
            rhythm: "x-xx-x|x-----|x-x-x-|x-----",
          }),
          P("counter", "fiddle", 0.35, {
            octave: 4,
            rhythm: "x-----|x--x--",
            density: 0.9,
            only: "B",
          }),
          P("pad", "accordion", 0.3, { octave: 3 }),
          P("bass", "bass", 0.45, { octave: 2, rhythm: "x.....|x..x.." }),
          P("drum", "tambourine", 0.3, { rhythm: "t.....|x.....", from: 4 }),
        ],
      },
      // 4: a swung hornpipe; dulcimer rings under the B part.
      {
        swing: 0.3,
        gain: 1.2,
        reverb: 0.2,
        parts: [
          P("melody", "fiddle", 0.55, {
            octave: 4,
            rhythm: "x.xxx.xx|x.x.x-..|xxxxx.xx|x-x-x---",
          }),
          P("chords", "accordion", 0.3, {
            octave: 3,
            rhythm: ".x.x.x.x",
            pan: 0.2,
          }),
          P("bass", "bass", 0.5, { octave: 2, rhythm: "x.x.x.x." }),
          P("drum", "tambourine", 0.45, { rhythm: "x.o.x.ot|x.o.xoo." }),
          P("arp", "dulcimer", 0.25, {
            octave: 4,
            rhythm: "x.x.x.x.",
            arp: "pedal",
            only: "B",
          }),
        ],
      },
    ],
    tunes: [
      [
        "The Fiddler Owes Us a Song",
        "D",
        "mixolydian",
        204,
        [1, 1, 7, 7, 1, 1, 4, 5],
        0,
      ],
      ["Reel of the Rafters", "G", "major", 200, [1, 4, 1, 5], 0, 2],
      ["Spilled Ale Slip Jig", "E", "dorian", 104, [1, 7, 1, 4], 1],
      [
        "Three Hops to the Cellar",
        "A",
        "mixolydian",
        110,
        [1, 1, 7, 4],
        1,
        1,
        "AB",
      ],
      ["Squeezebox Polka", "F", "major", 120, [1, 5, 5, 1, 1, 4, 5, 1], 2],
      [
        "The Landlady Dances",
        "C",
        "major",
        116,
        [1, 1, 5, 5, 4, 4, 5, 1],
        2,
        1,
        "AB",
      ],
      [
        "A Ballad for the Lost Ship",
        "D",
        "minor",
        80,
        [1, 6, 7, 1],
        3,
        1,
        "AB",
      ],
      [
        "The Southern Spice House",
        "E",
        "phrygian-dominant",
        88,
        [1, 2, 1, 4],
        3,
        1,
        "AB",
      ],
      ["Hornpipe on the Tabletop", "Bb", "major", 132, [1, 4, 5, 1], 4],
      ["Mud on the Floorboards", "G", "dorian", 126, [1, 7, 4, 1], 4],
    ],
  },
  town: {
    arrangements: [
      // 0: a festival dance in 6/8, accordion lead.
      {
        beats: 2,
        gain: 1.19,
        reverb: 0.25,
        parts: [
          P("melody", "accordion", 0.45, {
            octave: 4,
            rhythm: "x-xx-x|x--x--|x-x-xx|x-----",
          }),
          P("counter", "whistle", 0.35, {
            octave: 5,
            rhythm: "x--x--|x-----",
            only: "B",
          }),
          P("chords", "dulcimer", 0.3, {
            octave: 3,
            rhythm: ".x..x.",
            pan: -0.2,
          }),
          P("bass", "bass", 0.5, { octave: 2, rhythm: "x..x.." }),
          P("drum", "tambourine", 0.4, { rhythm: "x..o..|x.to.t" }),
        ],
      },
      // 1: a street waltz.
      {
        beats: 3,
        gain: 1.31,
        reverb: 0.3,
        parts: [
          P("bass", "bass", 0.5, { octave: 2, rhythm: "x.." }),
          P("chords", "accordion", 0.3, { octave: 3, rhythm: ".xx" }),
          P("melody", "whistle", 0.45, {
            octave: 5,
            rhythm: "x--|x.x|x-x|x--",
          }),
          P("arp", "dulcimer", 0.2, {
            octave: 4,
            rhythm: "x.x",
            arp: "updown",
            only: "B",
          }),
        ],
      },
      // 2: harbour bustle: running dulcimer, fiddle tune, syncopated bass.
      {
        gain: 1.28,
        reverb: 0.25,
        parts: [
          P("arp", "dulcimer", 0.28, {
            octave: 3,
            rhythm: "x.x.x.x.x.x.x.x.",
            arp: "pedal",
          }),
          P("melody", "fiddle", 0.4, {
            octave: 4,
            rhythm: "x.x.x-x.x---x.x.|x-x-x-x-x-------",
          }),
          P("bass", "bass", 0.5, { octave: 2, rhythm: "x..x..x.x..x...." }),
          P("drum", "tambourine", 0.35, { rhythm: "t.t.o.t.t.t.o.tt" }),
          P("counter", "accordion", 0.3, {
            octave: 4,
            rhythm: "x-------x-------",
            only: "B",
          }),
        ],
      },
      // 3: the noble quarter: a stately court dance.
      {
        gain: 1.4,
        reverb: 0.4,
        parts: [
          P("pad", "strings", 0.2, { octave: 3 }),
          P("melody", "dulcimer", 0.55, {
            octave: 4,
            rhythm: "x.x.x-x.|x---x---|x.x.x.x.|x-------",
          }),
          P("counter", "fiddle", 0.3, {
            octave: 4,
            rhythm: "x-------|x---x---",
            only: "B",
          }),
          P("bass", "bass", 0.45, { octave: 2, rhythm: "x---x---" }),
          P("drum", "tambourine", 0.3, { rhythm: "x...t...|x...t.t." }),
        ],
      },
      // 4: evening streets: a slow, swung accordion tune.
      {
        swing: 0.2,
        gain: 1.48,
        reverb: 0.35,
        parts: [
          P("melody", "accordion", 0.45, {
            octave: 4,
            rhythm: "x--.x-x.|x-------|x.x.x--.|x---x---",
          }),
          P("arp", "dulcimer", 0.25, {
            octave: 3,
            rhythm: "x.x.x.x.",
            arp: "updown",
          }),
          P("bass", "bass", 0.45, { octave: 2, rhythm: "x--.x-.." }),
          P("drum", "tambourine", 0.3, {
            rhythm: "....t...|....t..t",
            from: 2,
          }),
        ],
      },
    ],
    tunes: [
      ["Lanterns and Bunting", "D", "major", 108, [1, 4, 5, 1], 0, 1, "AABB"],
      ["The Maypole Field", "G", "mixolydian", 104, [1, 7, 4, 1], 0, 1],
      ["Waltz of the Weavers", "F", "major", 144, [1, 4, 5, 1], 1, 2, "ABAB"],
      ["Fountain Square", "A", "major", 138, [1, 6, 2, 5], 1],
      ["Nets on the Quay", "E", "dorian", 112, [1, 7, 4, 1], 2, 1],
      [
        "Spice Ships Unloading",
        "D",
        "phrygian-dominant",
        108,
        [1, 2, 1, 4],
        2,
        1,
      ],
      ["The Magistrate Takes the Air", "C", "major", 76, [1, 6, 4, 5], 3],
      ["Velvet and Silver", "Bb", "lydian", 80, [1, 2, 1, 5], 3],
      ["Shutters Closing", "A", "dorian", 84, [1, 4, 1, 7], 4],
      ["The Night Watch Calls the Hour", "E", "minor", 88, [1, 6, 7, 1], 4],
    ],
  },
  combat: {
    arrangements: [
      // 0: a skirmish in 7/8 (2+2+3), war drums and staccato strings.
      {
        gain: 1.05,
        reverb: 0.25,
        parts: [
          P("drum", "taiko", 0.6, { rhythm: "x...o...x...o.|x...o...x.o.o." }),
          P("arp", "staccato", 0.35, {
            octave: 3,
            rhythm: "x.x.x.x.x.x.x.",
            arp: "pedal",
          }),
          P("bass", "bass", 0.5, { octave: 2, rhythm: "x...x...x....." }),
          P("melody", "brass", 0.45, {
            octave: 4,
            rhythm: "x---x---x-x-x-|x-------x-----",
            from: 2,
          }),
          P("drum", "drum", 0.25, { rhythm: "t.t.t.t.t.t.t.", only: "B" }),
        ],
      },
      // 1: a galloping 12/8 fight with a fiddle lead.
      {
        gain: 1.05,
        reverb: 0.22,
        parts: [
          P("drum", "taiko", 0.55, { rhythm: "x..x..x..o.o|x..x..x.ooo." }),
          P("melody", "fiddle", 0.5, {
            octave: 4,
            rhythm: "x-xx-xx-xx-x|x--x--x-----",
          }),
          P("counter", "whistle", 0.35, {
            octave: 5,
            rhythm: "x-----x-----|x-----------",
            only: "B",
          }),
          P("bass", "bass", 0.5, { octave: 2, rhythm: "x..x..x..x.." }),
          P("chords", "brass", 0.35, { octave: 3, rhythm: "x.....x....." }),
        ],
      },
      // 2: a brass charge over pounding strings; a choir swells in the B part.
      {
        gain: 1.1,
        reverb: 0.25,
        parts: [
          P("drum", "taiko", 0.55, { rhythm: "x.o.x.o.|x.o.xooo" }),
          P("arp", "staccato", 0.32, {
            octave: 3,
            rhythm: "xxxxxxxx",
            arp: "pedal",
          }),
          P("melody", "brass", 0.45, {
            octave: 4,
            rhythm: "x-x-x---|x-x-x-x-|x---x-x-|x-------",
          }),
          P("pad", "choir", 0.2, { octave: 4, only: "B" }),
          P("bass", "bass", 0.5, { octave: 2, rhythm: "x.x.x.x." }),
        ],
      },
      // 3: fast swordplay in 3/4.
      {
        beats: 3,
        gain: 1.2,
        reverb: 0.22,
        parts: [
          P("arp", "staccato", 0.32, {
            octave: 3,
            rhythm: "xxxxxx",
            arp: "pedal",
          }),
          P("melody", "fiddle", 0.45, {
            octave: 4,
            rhythm: "x-xxx-|x-x-x-|xxxxxx|x-----",
          }),
          P("drum", "taiko", 0.5, { rhythm: "x..o..|x.oo.o" }),
          P("bass", "bass", 0.45, { octave: 2, rhythm: "x.x.x." }),
          P("chords", "brass", 0.3, { octave: 3, rhythm: "x-----", only: "B" }),
        ],
      },
      // 4: a grim, heavy half-time melee.
      {
        gain: 1.05,
        reverb: 0.3,
        parts: [
          P("drum", "taiko", 0.65, {
            rhythm: "x.......o.......|x.....x.o...o.o.",
          }),
          P("drum", "drum", 0.3, { rhythm: "t.t.t.t.t.t.t.t." }),
          P("bass", "bass", 0.5, { octave: 2, rhythm: "x..x..x.x..x..x." }),
          P("chords", "staccato", 0.4, {
            octave: 3,
            rhythm: "x..x..x.........",
          }),
          P("melody", "brass", 0.45, {
            octave: 3,
            rhythm: "x-------x---x---|x-------x-------",
            from: 2,
          }),
          P("pad", "choir", 0.2, { octave: 4, only: "B" }),
        ],
      },
    ],
    tunes: [
      ["Crooked Spears", "D", "minor", 120, [1, 6, 7, 5], 0],
      [
        "Seven Steps to the Wall",
        "A",
        "phrygian",
        124,
        [1, 2, 1, 7],
        0,
        1,
        "AB",
      ],
      ["Hooves on the Heath", "E", "dorian", 132, [1, 7, 6, 7], 1],
      ["Bog Fight", "G", "minor", 126, [1, 6, 3, 7], 1, 1, "AABB"],
      ["Clash of Pikes", "C", "harmonic-minor", 152, [1, 6, 4, 5], 2],
      ["Charge the Barricade", "F", "minor", 148, [1, 7, 6, 5], 2, 1, "AB"],
      ["Riposte", "B", "harmonic-minor", 176, [1, 4, 5, 1], 3],
      [
        "Dance of Daggers",
        "E",
        "phrygian-dominant",
        172,
        [1, 2, 1, 7],
        3,
        1,
        "AB",
      ],
      ["Grinding Shields", "D", "phrygian", 134, [1, 2, 6, 7], 4],
      ["Mud and Iron", "A", "minor", 138, [1, 4, 6, 5], 4, 1, "AB"],
    ],
  },
  boss: {
    arrangements: [
      // 0: war drums in 7/8; brass and choir join for the B part.
      {
        reverb: 0.4,
        parts: [
          P("drum", "taiko", 0.7, { rhythm: "x...x...x.o.o.|x...x...x.o.xo" }),
          P("arp", "staccato", 0.3, {
            octave: 3,
            rhythm: "xxxxxxxxxxxxxx",
            arp: "pedal",
          }),
          P("bass", "bass", 0.55, { octave: 1, rhythm: "x...x...x....." }),
          P("melody", "brass", 0.45, {
            octave: 3,
            rhythm: "x-------x---x-|x---x---x-----",
          }),
          P("chords", "brass", 0.35, {
            octave: 3,
            rhythm: "x.......x.....",
            only: "B",
          }),
          P("pad", "choir", 0.25, { octave: 4, only: "B" }),
        ],
      },
      // 1: a ritual in 5/4 with the choir singing the tune.
      {
        beats: 5,
        gain: 1.2,
        reverb: 0.5,
        parts: [
          P("drum", "taiko", 0.65, { rhythm: "x.x.x.o.o.|x.x.x.o.oo" }),
          P("melody", "choir", 0.5, {
            octave: 4,
            rhythm: "x---x---x-|x-----x---",
          }),
          P("arp", "staccato", 0.3, {
            octave: 3,
            rhythm: "xxxxxxxxxx",
            arp: "pedal",
          }),
          P("drone", "organ", 0.15, { octave: 1 }),
          P("bass", "bass", 0.5, { octave: 1, rhythm: "x...x....." }),
          P("counter", "brass", 0.3, {
            octave: 3,
            rhythm: "x---------|x-----x---",
            only: "B",
          }),
        ],
      },
      // 2: a dragon's hall in a slow, heavy 3/4 that doubles up in the B part.
      {
        beats: 3,
        gain: 1.05,
        reverb: 0.5,
        parts: [
          P("drum", "taiko", 0.7, { rhythm: "x.....|x...o." }),
          P("chords", "brass", 0.35, { octave: 3, rhythm: "x-----" }),
          P("melody", "brass", 0.4, {
            octave: 4,
            rhythm: "x---x-|x-----|x-x-x-|x-----",
            from: 2,
          }),
          P("pad", "choir", 0.25, { octave: 4, only: "B" }),
          P("arp", "staccato", 0.3, {
            octave: 3,
            rhythm: "xxxxxx",
            arp: "pedal",
            only: "B",
          }),
          P("bass", "bass", 0.5, { octave: 1, rhythm: "x-----" }),
        ],
      },
      // 3: a frantic duel: racing strings and a fiddle lead.
      {
        reverb: 0.35,
        parts: [
          P("arp", "staccato", 0.3, {
            octave: 3,
            rhythm: "xxxxxxxxxxxxxxxx",
            arp: "pedal",
          }),
          P("melody", "fiddle", 0.45, {
            octave: 4,
            rhythm: "x-xxx-xxx-x-x---|x-x-x-x-xxxxx---",
          }),
          P("drum", "taiko", 0.6, {
            rhythm: "x..x..x.x..x..o.|x..x..x.x.o.o.oo",
          }),
          P("chords", "brass", 0.35, {
            octave: 3,
            rhythm: "x..x..x.........",
            only: "B",
          }),
          P("bass", "bass", 0.5, { octave: 1, rhythm: "x..x..x.x..x..x." }),
        ],
      },
      // 4: something from beyond: dulcimer ostinato over an organ drone, choir in the B part.
      {
        reverb: 0.55,
        parts: [
          P("drone", "organ", 0.15, { octave: 1 }),
          P("arp", "dulcimer", 0.25, {
            octave: 3,
            rhythm: "xxxxxxxxxxxxxxxx",
            arp: "pedal",
          }),
          P("melody", "brass", 0.45, {
            octave: 3,
            rhythm: "x-------x-------|x---x---x-------",
          }),
          P("drum", "taiko", 0.65, {
            rhythm: "x.......x..x....|x.......x..x.o.o",
          }),
          P("pad", "choir", 0.25, { octave: 4, only: "B" }),
          P("bass", "bass", 0.5, { octave: 1, rhythm: "x-------x---x---" }),
        ],
      },
    ],
    tunes: [
      [
        "The Iron Host Marches",
        "D",
        "phrygian",
        104,
        [1, 2, 1, 7, 1, 2, 6, 5],
        0,
      ],
      ["Seven Gates", "A", "hungarian-minor", 108, [1, 6, 5, 1], 0],
      ["Rite of the Drowned God", "E", "hungarian-minor", 114, [1, 1, 6, 5], 1],
      ["The Sand King", "C", "phrygian-dominant", 112, [1, 2, 1, 7], 1],
      ["Scales Like Shields", "D", "minor", 76, [1, 6, 7, 5, 1, 6, 4, 5], 2],
      ["The Wyrm Wakes", "B", "phrygian-dominant", 80, [1, 2, 4, 1], 2],
      ["Blades of the Champion", "G", "harmonic-minor", 156, [1, 6, 4, 5], 3],
      [
        "Duel on the Bridge of Knives",
        "F",
        "phrygian-dominant",
        160,
        [1, 2, 1, 7],
        3,
      ],
      ["The Thing Between Stars", "C#", "hungarian-minor", 96, [1, 1, 6, 5], 4],
      ["Hollow Crown", "E", "phrygian", 92, [1, 2, 6, 7], 4],
    ],
  },
};
