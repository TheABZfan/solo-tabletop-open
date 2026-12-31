import type { DiceSound, DiceTray } from '../../../shared/diceLook'
import type { DieKind } from '../../../shared/polyhedra'
import type { DiceThrowSegment } from '../../../shared/ipc'

/**
 * The clack of the dice: a recording (scripts/dice-sounds) for every knock the physics had, at the moment it happens on
 * screen. What a die is made of rings; what it falls on thuds under it, except where two dice meet.
 */

/** Each file is this many takes, this many seconds apart. */
const TAKES = 8
export const DICE_SLOT = 0.6

/** Bigger dice sound lower. */
export const DICE_WEIGHT: Record<DieKind, number> = { d4: 0.82, d6: 0.95, d8: 0.95, d10: 1, d12: 1.1, d20: 1.18 }
type Take = Exclude<DiceSound, 'silent'> | `on-${DiceTray}` | 'slosh'
export const DICE_TAKES: Take[] = ['plastic', 'metal', 'wood', 'glass', 'stone', 'bone', 'on-felt', 'on-wood', 'on-stone', 'slosh']

/** How much of the die itself is heard on each table, and how loud the table is. */
const TRAY: Record<DiceTray, { die: number; table: number; bright: number }> = {
  felt: { die: 0.42, table: 0.75, bright: 0.45 },
  wood: { die: 0.75, table: 0.85, bright: 1 },
  stone: { die: 1, table: 0.6, bright: 1.3 }
}

export type DiceBank = Partial<Record<Take, AudioBuffer>>

export async function loadDiceBank(ctx: BaseAudioContext, urlOf: (name: Take) => string): Promise<DiceBank> {
  const got = await Promise.allSettled(DICE_TAKES.map(async (n) => [n, await ctx.decodeAudioData(await (await fetch(urlOf(n))).arrayBuffer())] as const))
  return Object.fromEntries(got.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])))
}

export interface Clack {
  sound: DiceSound
  /** Speed it struck at, cm/s: 5 is a touch, 150 a hard throw. */
  speed: number
  tray: DiceTray
  /** It struck another die, not the table. */
  onDie?: boolean
  /** 0.8 (a d4) to 1.2 (a d20): bigger dice sound lower. */
  size?: number
  /** -1 left to 1 right. */
  pan?: number
  gain?: number
}

let last = 0
/** Never the same take twice running. */
const take = (): number => (last = (last + 1 + Math.floor(Math.random() * (TAKES - 1))) % TAKES)

export function clack(ctx: BaseAudioContext, out: AudioNode, bank: DiceBank, at: number, c: Clack): void {
  if (c.sound === 'silent') return
  const tray = TRAY[c.tray]
  const force = Math.min(1, c.speed / 130)
  const loud = force ** 1.15 * (c.gain ?? 1)
  const pan = ctx.createStereoPanner()
  pan.pan.value = c.pan ?? 0
  pan.connect(out)
  const play = (name: Take, gain: number, bright: number, rate: number): void => {
    const buffer = bank[name]
    if (!buffer || gain < 0.004) return
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.playbackRate.value = rate * (0.95 + Math.random() * 0.1)
    // A soft knock is a dull one.
    const low = ctx.createBiquadFilter()
    low.type = 'lowpass'
    low.Q.value = 0.4
    low.frequency.value = Math.min(18000, (2200 + 15800 * force ** 0.6) * bright)
    const g = ctx.createGain()
    g.gain.value = gain * (0.85 + Math.random() * 0.3)
    src.connect(low).connect(g).connect(pan)
    src.start(at, take() * DICE_SLOT, DICE_SLOT - 0.05)
  }
  const rate = 1 / (c.size ?? 1)
  play(c.sound, loud * (c.onDie ? 0.8 : tray.die), c.onDie ? 1.2 : tray.bright, rate)
  if (!c.onDie) play(`on-${c.tray}`, loud * tray.table, 1.5, rate ** 0.5)
}

/** The liquid in a die, stirred: soft, and duller when it is only just moving. */
export function slosh(ctx: BaseAudioContext, out: AudioNode, bank: DiceBank, at: number, gain: number, size = 1, x = 0): void {
  if (!bank.slosh || gain < 0.02) return
  const src = ctx.createBufferSource()
  src.buffer = bank.slosh
  src.playbackRate.value = (0.9 + Math.random() * 0.25) / size
  const low = ctx.createBiquadFilter()
  low.type = 'lowpass'
  low.frequency.value = 1500 + 5500 * Math.min(1, gain)
  const g = ctx.createGain()
  g.gain.value = gain * 0.3
  const pan = ctx.createStereoPanner()
  pan.pan.value = x
  src.connect(low).connect(g).connect(pan).connect(out)
  src.start(at, take() * DICE_SLOT, DICE_SLOT - 0.05)
}

/** All the knocks of one throw, starting at `t0` on the sound clock. `speed` is how fast the throw is shown. */
export function playThrow(ctx: BaseAudioContext, out: AudioNode, bank: DiceBank, t0: number, segments: DiceThrowSegment[], dice: { sound: DiceSound; size: number; wet?: number }[], tray: DiceTray, opts: { fps?: number; speed?: number } = {}): void {
  const fps = opts.fps ?? 30
  // Many dice are louder than few, but not by as many times.
  const gain = 0.72 * Math.min(1, (6 / Math.max(1, dice.length)) ** 0.4)
  let start = 0
  const stirred = dice.map(() => -9)
  /** A knock stirs the liquid, but not again while it is still being heard. */
  const stir = (die: number, when: number, force: number, x: number): void => {
    const { wet = 0, size } = dice[die]
    if (!wet || when - stirred[die] < 0.3) return
    stirred[die] = when
    slosh(ctx, out, bank, when + 0.03, wet * force * gain, size, x)
  }
  for (const s of segments) {
    for (const [at, die, speed, other] of s.knocks) {
      const f = s.frames[Math.min(s.frames.length - 1, Math.round(at * fps))]
      const x = f[Math.max(0, s.dice.indexOf(die)) * 7] / 22
      const when = t0 + (start + at) / (opts.speed ?? 1)
      // Knocks from before the recordings were ready.
      if (when < ctx.currentTime) continue
      const more = { speed, tray, gain, pan: Math.max(-0.6, Math.min(0.6, x * 0.6)), onDie: other >= 0 }
      clack(ctx, out, bank, when, { ...dice[die], ...more })
      if (other >= 0) clack(ctx, out, bank, when + 0.001, { ...dice[other], ...more, gain: gain * 0.7 })
      if (speed > 25) for (const d of [die, other]) if (d >= 0) stir(d, when, Math.min(1, speed / 110), more.pan)
    }
    start += (s.frames.length - 1) / fps
    // It comes to rest a moment after the die.
    const rest = t0 + start / (opts.speed ?? 1)
    if (rest > ctx.currentTime) for (const d of s.dice) stir(d, rest, 0.35, 0)
  }
}

/** A little of the room round the table. */
export function smallRoom(ctx: BaseAudioContext, out: AudioNode): AudioNode {
  const dry = ctx.createGain()
  const len = Math.floor(ctx.sampleRate * 0.32)
  const ir = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch)
    let soft = 0
    for (let i = 0; i < len; i++) {
      soft += ((Math.random() * 2 - 1) - soft) * 0.35
      d[i] = i < ctx.sampleRate * 0.006 ? 0 : soft * Math.exp(-i / (ctx.sampleRate * 0.06))
    }
  }
  const room = ctx.createConvolver()
  room.buffer = ir
  const wet = ctx.createGain()
  wet.gain.value = 0.16
  dry.connect(out)
  dry.connect(room).connect(wet).connect(out)
  return dry
}
