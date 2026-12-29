import type { TokenView } from './scene'
import { parseCell } from './grid'
import { effectDuration, tailMs, type ResolvedEffect } from './effects'
import { impactMs } from './effectTiming'
import { throwMs, type TokenAct } from './reactions'
import type { SoundPlay } from './audio'
import type { ViewRef } from './places'
import type { TeleportStyle } from './spellBook'

/** What a spell creation does on the map (Arcane Hand and the like). */
export const CREATION_ACTIONS = ['appear', 'fist', 'shove', 'grasp', 'crush', 'interpose', 'release', 'pop_image'] as const
export type CreationAction = (typeof CREATION_ACTIONS)[number]

/** How long each teleport style takes at normal speed. */
export const TELEPORT_MS: Record<TeleportStyle, number> = { ghost: 900, door: 1900, smoke: 1500, mist: 1400, flash: 900, shadow: 1500, leap: 1300, roots: 1700, jet: 1900 }

/** The stage queue: everything the GM does that the player can see plays one step at a time. */

/** "click": like slow, but every narration line waits until the player presses Continue. */
export type StageSpeed = 'slow' | 'normal' | 'fast' | 'click'

export const STAGE_SPEEDS: readonly StageSpeed[] = ['slow', 'normal', 'fast', 'click']

/** Multiplies durations (except narration, which is timed by reading speed): slow is longer, fast is shorter. */
export const SPEED_FACTOR: Record<StageSpeed, number> = { slow: 1.8, normal: 1, fast: 0.4, click: 1.8 }

/** Reading speed for narration, in words per second. */
export const READING_WPS: Record<Exclude<StageSpeed, 'click'>, number> = { slow: 2.5, normal: 3.5, fast: 5 }

/** How long a narration line stays before the next step, in ms (no upper limit: long paragraphs get the time they need). */
export function readingMs(text: string, speed: StageSpeed): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length
  const wps = READING_WPS[speed === 'click' ? 'slow' : speed]
  return Math.round(1200 + (words / wps) * 1000)
}

/** How long the window should take to show a cue at the given speed, in ms. */
export function cueMs(cue: StageCueInput, speed: StageSpeed): number {
  return cue.kind === 'say' ? readingMs(cue.text, speed) : cueDuration(cue) * SPEED_FACTOR[speed]
}

/** True when the window holds this cue until the player presses Continue. */
export function waitsForClick(cue: StageCueInput, speed: StageSpeed): boolean {
  return speed === 'click' && cue.kind === 'say'
}

/** Pause between two steps at normal speed. */
export const STEP_GAP_MS = 600

/** What the window is asked to show for one step. It answers with stage:done and the cue id. */
/** One token walking (a move cue, or one of the walkers of a moves cue). */
export interface MoveCue {
  tokenId: string
  /** Every square the player sees it on, in order (where it starts, its waypoints and where it ends). */
  path: string[]
  /** With fog: the stretches the player sees (it fades out and in between them). */
  runs?: string[][]
  /** The token, when it isn't on screen yet (it comes into view). */
  token?: TokenView
  /** Fade in at the start of the first stretch / fade out at the end of the last. */
  enter?: boolean
  leave?: boolean
  /** In a group walk: ms (at normal speed) it waits before setting off, so the group goes single file. */
  wait?: number
  /** Hurled or dragged there by a blow, not walking: it slides fast, facing as it was, and lands in dust. */
  thrown?: boolean
}

/**
 * The next step starts before this one is over: "fade" while a part of a spell fades (its next part follows), "blow"
 * as the blow lands (the damage number, the creature thrown back).
 */
export type Join = 'fade' | 'blow'

/** One more part of a signature move. */
export interface MoreFx {
  fx: ResolvedEffect
  start: number
  sound?: SoundPlay
  hitSound?: SoundPlay
}

/** How a creature gets to another floor. */
export type FloorHow = 'stairs' | 'climb' | 'fly' | 'fall'
/** One creature going to another floor. showFrom/showTo: what the player sees of each end. */
export interface FloorMove {
  tokenId: string
  from: string
  fromFloor: number
  to: string
  toFloor: number
  showFrom: boolean
  showTo: boolean
  /** The token, when it isn't on screen yet. */
  token?: TokenView
}

export type StageCue = {
  id: string
  speed: StageSpeed
  /** The floor it happens on, for a cue that isn't about a token (left out: the token's floor, or the ground floor). */
  floor?: number
} & (
  | ({ kind: 'move' } & MoveCue)
  /** Several tokens walk at the same time (the GM's move_together); done when the last has arrived. */
  | { kind: 'moves'; moves: MoveCue[] }
  | { kind: 'hp'; tokenId: string; change: number; label?: string; join?: Join }
  | { kind: 'condition'; tokenId: string; added: string[]; removed: string[] }
  | { kind: 'reveal'; tokenId: string }
  | { kind: 'hide'; tokenId: string; cell: string; size: string; color: string; name: string }
  | { kind: 'path'; pathId: string }
  | { kind: 'turn'; name: string | null; round: number }
  /** `voice`: the narrator reads this aloud (narration only, with the narrator on; quotes and OOC cut). */
  | { kind: 'say'; text: string; speaker?: string; voice?: string }
  /** Something changed on a sheet: highlight these keys ("hp", "resources:<id>", "value:<key>"...) and show the text. */
  | { kind: 'sheet'; sheetId: string; keys: string[]; text: string }
  /** An aura or zone appeared, moved, changed or ended (the new state follows). */
  | { kind: 'aura'; ms: number }
  /** A spell or attack animation. */
  /** `acts`: the creatures it moves (a lunge, a flinch, a sidestep), only those the player can see. */
  | { kind: 'effect'; fx: ResolvedEffect; /** The floor it comes from, when it isn't the one it lands on. */ fromFloor?: number; sound?: SoundPlay; hitSound?: SoundPlay; acts?: TokenAct[]; join?: Join; /** A signature move: its blow (fx) starts after this many ms, with its other parts round it (when each starts, ms). */ wait?: number; also?: MoreFx[] }
  /** One-shot sounds; the step lasts `ms` at normal speed (the sound may ring on after). */
  | { kind: 'sound'; sounds: SoundPlay[]; ms: number }
  /** Ambience or music changed (the new sound follows in the state). */
  | { kind: 'audio'; text: string }
  /** The table switched to the battlemap, a scene card or a region map. */
  | { kind: 'view'; view: ViewRef; text: string }
  /** The party marker travels along a route on a region map (miles). */
  | { kind: 'travel'; mapId: string; path: [number, number][]; ms: number }
  /** A door opened or closed (the new map follows in the state). */
  | { kind: 'door'; cell: string; /** Not for a trapdoor. */ side?: 'n' | 'e' | 's' | 'w'; open: boolean; /** Its sound (an sfx name). */ sound: string; /** The GM unlocked it first: the lock turns before it opens. */ unlocked?: boolean }
  /** Part of the fog was revealed or hidden. */
  | { kind: 'fog' }
  /** Loot appeared (a sack on the battlemap, the Loot box on a card) or an item was identified. */
  | { kind: 'loot'; pileId: string; text: string }
  /**
   * A creature teleports: it vanishes where it stood and appears at `to`, with no sliding between.
   * showFrom/showTo: what the player sees of each end (fog). carry: creatures that come along.
   */
  | {
      kind: 'teleport'
      tokenId: string
      from: string
      to: string
      style: TeleportStyle
      /** The floor it arrives on (it may leave from another). */
      toFloor?: number
      showFrom: boolean
      showTo: boolean
      /** The token, when it isn't on screen yet (it appears in sight). */
      token?: TokenView
      carry?: { tokenId: string; from: string; to: string; token?: TokenView }[]
    }
  /** Creatures go to another floor of the map: up or down stairs, flying through a gap, or falling. */
  | { kind: 'floor'; how: FloorHow; moves: FloorMove[] }
  /** The GM turns the map to a floor. */
  | { kind: 'show_floor'; floor: number }
  /** A spell creation acts: a hand punches, shoves, grasps, crushes, raises its palm. `at`: squares (centre point). */
  | { kind: 'creation'; tokenId: string; action: CreationAction; at?: { x: number; y: number }; miss?: boolean }
)

export type StageCueInput = StageCue extends infer C ? (C extends StageCue ? Omit<C, 'id' | 'speed'> : never) : never

export interface StageState {
  /** True while the GM's steps are playing (the player's tokens are locked). */
  busy: boolean
  paused: boolean
  skipping: boolean
  speed: StageSpeed
  /** The step on screen now, as a log line. */
  current: string | null
  /** Steps of the running sequence: done so far and total (0 when a single tool is playing). */
  done: number
  total: number
  /** A GM step that plays on the battlemap is waiting for the player to come back to the Table tab. */
  held: boolean
}

export type StageControl = { type: 'pause' } | { type: 'resume' } | { type: 'skip' } | { type: 'speed'; speed: StageSpeed }

/** A line in the table log (logs/table-log.jsonl, and the session log journal tab). */
export interface LogLine {
  seq: number
  time: string
  who: 'gm' | 'player' | 'app'
  kind: 'move' | 'roll' | 'hp' | 'condition' | 'reveal' | 'hide' | 'path' | 'turn' | 'say' | 'initiative' | 'note' | 'sheet' | 'door' | 'effect' | 'fog' | 'token' | 'sound' | 'music' | 'view' | 'travel' | 'shop' | 'handout'
  text: string
}

/** Squares walked along a path (waypoints joined by straight lines), counting a diagonal square as one. */
function squaresWalked(path: string[]): number {
  let n = 0
  for (let i = 1; i < path.length; i++) {
    try {
      const a = parseCell(path[i - 1])
      const b = parseCell(path[i])
      n += Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row))
    } catch {
      n += 1
    }
  }
  return n
}

/** How long a token takes to walk its path at normal speed: the map walks 5 squares a second. */
function moveMs(m: MoveCue): number {
  if (m.thrown) return throwMs(squaresWalked(m.path))
  const legs = Math.max(1, m.path.length - 1) * 220
  const walk = squaresWalked(m.path) * 200
  return 300 + (m.wait ?? 0) + Math.max(legs, walk) + (m.runs ? m.runs.length * 500 : 0)
}

/** How long the window should take to show a cue at normal speed, in ms (also used for time limits). */
export function cueDuration(cue: StageCueInput): number {
  switch (cue.kind) {
    case 'move':
      return moveMs(cue)
    case 'moves':
      return Math.max(300, ...cue.moves.map(moveMs))
    case 'hp':
      return cue.join ? 140 : 900
    case 'condition':
      return 700
    case 'reveal':
    case 'hide':
      return 600
    case 'path':
      return 500
    case 'turn':
      return 500
    case 'say':
      return readingMs(cue.text, 'normal')
    case 'sheet':
      return 1100
    case 'effect':
      if (cue.join === 'blow') return (cue.wait ?? 0) + Math.min(effectDuration(cue.fx), Math.round(impactMs(cue.fx)) + 60)
      return Math.max((cue.wait ?? 0) + effectDuration(cue.fx) - (cue.join ? tailMs(cue.fx) : 0), ...(cue.also ?? []).map((x) => x.start + effectDuration(x.fx)))
    case 'aura':
      return cue.ms
    case 'door':
      return 500
    case 'fog':
      return 700
    case 'sound':
      return cue.ms
    case 'audio':
      return 700
    case 'view':
      return 900
    case 'travel':
      return cue.ms
    case 'loot':
      return 1400
    case 'teleport':
      return TELEPORT_MS[cue.style] + (cue.carry?.length ? 200 : 0)
    case 'show_floor':
      return 600
    case 'floor':
      return cue.how === 'fall' ? 1300 : 1100
    case 'creation':
      return cue.action === 'appear' ? 900 : cue.action === 'crush' ? 1100 : cue.action === 'pop_image' ? 600 : 850
  }
}

export const STAGE_IDLE: StageState = { busy: false, paused: false, skipping: false, speed: 'normal', current: null, done: 0, total: 0, held: false }
