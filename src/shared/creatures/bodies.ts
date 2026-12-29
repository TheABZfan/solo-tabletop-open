/**
 * Bodies for people sprites, seen from above: five builds for a man and five for a woman (and a giant
 * of a person), each a soft outline through a few points. Clothes and armour are drawn once, for one
 * body, and fitted to whichever of these wears them (see drawPerson).
 */

import type { Opts, Pt } from './kit'
import { smooth } from './furKit'

/** The builds the GM and the rules choose from. */
export const BUILDS = ['skinny', 'average', 'built', 'stout', 'obese', 'huge'] as const
/** Names sprites saved before the ten bodies still carry, and what they are drawn as now. */
const OLD_BUILDS: Record<string, string> = { slim: 'skinny', normal: 'average', broad: 'built' }
export const BUILD_VALUES = ['auto', ...BUILDS, ...Object.keys(OLD_BUILDS)]

/** Whether a build was left to the ancestry (the old default, "normal", counts). */
export const openBuild = (v: unknown): boolean => v === undefined || v === 'auto' || v === 'normal'
/** A build by its present name. */
export const buildName = (v: unknown): string => (openBuild(v) ? 'average' : (OLD_BUILDS[String(v)] ?? String(v)))

export interface Body {
  /** Half the width across the shoulders. */
  sw: number
  /** Front and back edge. */
  y0: number
  y1: number
  /** Half the width of the hips (or the belly), and how far back they are widest. */
  hw: number
  hy: number
  /** How thick the arms are. */
  arm: number
  /** Half the width of the waist, where it shows. */
  waist?: number
  bust?: number
  /** Widest at the belly, not the shoulders. */
  belly?: boolean
  /** How far muscle or softness shows on bare skin and thin cloth, 0 to 1. */
  muscle?: number
  soft?: number
}

const MEN: Record<string, Body> = {
  skinny: { sw: 26.5, y0: 89.4, y1: 111, hw: 17, hy: 105, arm: 9.4 },
  average: { sw: 33, y0: 87.3, y1: 116.5, hw: 23, hy: 110, arm: 12.4 },
  built: { sw: 40.5, y0: 85, y1: 117.5, hw: 23, hy: 110, arm: 16.5, muscle: 1 },
  stout: { sw: 35.5, y0: 85, y1: 122, hw: 30.5, hy: 109.5, arm: 14.6, soft: 0.5 },
  obese: { sw: 36.5, y0: 80.5, y1: 131, hw: 39.5, hy: 108.5, arm: 15.5, belly: true, soft: 1 },
  huge: { sw: 44, y0: 82.5, y1: 123.5, hw: 32, hy: 111, arm: 18.5, muscle: 1 }
}
const WOMEN: Record<string, Body> = {
  skinny: { sw: 23.5, y0: 89.6, y1: 113, hw: 18.5, hy: 108, arm: 8, waist: 14.5, bust: 1 },
  average: { sw: 28, y0: 87.6, y1: 119, hw: 25, hy: 112.5, arm: 10, waist: 19.5, bust: 2.2 },
  built: { sw: 33.5, y0: 86.4, y1: 119, hw: 25.5, hy: 112.5, arm: 13.2, waist: 21, bust: 1.8, muscle: 0.8 },
  stout: { sw: 29.5, y0: 85.8, y1: 124.5, hw: 29.5, hy: 111.5, arm: 12, waist: 24.4, bust: 3.2, soft: 0.5 },
  obese: { sw: 32, y0: 82, y1: 133, hw: 39.5, hy: 113, arm: 14.5, bust: 3, belly: true, soft: 1 },
  huge: { sw: 38, y0: 84.5, y1: 122, hw: 29, hy: 113, arm: 15.5, waist: 24.5, bust: 1.8, muscle: 0.9 }
}

/** Whether a person is drawn with a woman's body: as told, else by a gown. */
export function womanly(o: Opts): boolean {
  if (o.figure === 'woman' || o.figure === 'man') return o.figure === 'woman'
  return (o.armour === 'dress' || o.armour === 'sundress') && (!o.beard || o.beard === 'none')
}

/** The body a person's options ask for. */
export const bodyOf = (o: Opts): Body => (womanly(o) ? WOMEN : MEN)[buildName(o.build)] ?? MEN.average

/** The same body lying face down: all of its back shows, from the shoulders to the hips. */
export function laid(b: Body): Body {
  const y1 = Math.max(b.y1, b.y0 + 45)
  return { ...b, y1, hy: b.belly ? b.hy : y1 - 11 }
}

/** The outline of a body; `g` widens it for what is worn over it. */
export function bodyPath(b: Body, g = 1): string {
  const bust = (b.bust ?? 0) * 0.9
  const half: Pt[] = b.belly
    ? [[0.44 * b.sw, b.y0 + 1.3], [0.8 * b.sw, b.y0 + 6.2], [b.sw, b.y0 + 15], [b.hw, b.hy], [0.84 * b.hw, b.y1 - 10.5], [0.46 * b.hw, b.y1 - 2.4]]
    : b.waist && b.soft
      ? // full, but round: sloping shoulders, a soft waist, hips that curve in behind
        [[0.42 * b.sw, b.y0 - bust], [0.78 * b.sw, b.y0 + 3.4], [b.sw, b.y0 + 12], [b.waist + 2.4, b.y0 + 19.5], [b.hw, b.hy], [0.75 * b.hw, b.y1 - 6], [0.38 * b.hw, b.y1 - 1]]
      : [[0.42 * b.sw, b.y0 - bust], [0.8 * b.sw, b.y0 + 2.4], [b.sw, b.y0 + 11.5], [0.9 * b.sw, b.y0 + 18.5], ...(b.waist ? [[b.waist + 2.5, b.y0 + 20.5] as Pt] : []), [b.hw, b.hy], [0.62 * b.hw, b.y1 - 2.2]]
  const R = half.map(([x, y]): Pt => [100 + x * g, y])
  const L = half.map(([x, y]): Pt => [100 - x * g, y]).reverse()
  return smooth([[100, b.y0], ...R, [100, b.y1], ...L])
}

/**
 * The builds a kind of people comes in, for everyone whose description doesn't say. The rank number or
 * a number from the name picks one, so a crowd is a mix and each of them stays the same.
 */
const POOLS: [RegExp, string[]][] = [
  [/bugbear/, ['huge']],
  [/half-?orc|\borcs?\b|uruk|dromaar/, ['built', 'huge', 'built', 'stout', 'built', 'average']],
  [/dragonborn/, ['built', 'average', 'built', 'stout']],
  [/dwar(f|ves|ven)|duergar/, ['stout', 'built', 'stout', 'average', 'built', 'obese']],
  [/half-?elf|aiuvarin/, ['average', 'skinny', 'built', 'average', 'skinny', 'stout']],
  [/\bdrow\b|\belf|elven|eladrin/, ['skinny', 'average', 'skinny', 'built', 'average', 'skinny']],
  [/halfling/, ['average', 'stout', 'skinny', 'average', 'obese', 'stout']],
  [/gnome/, ['skinny', 'average', 'stout', 'skinny', 'average', 'skinny']],
  [/hobgoblin/, ['average', 'built', 'average', 'built', 'stout', 'average']],
  [/goblin|boggart/, ['skinny', 'skinny', 'average', 'skinny', 'stout', 'skinny']]
]
/** Those who fight for a living, and everyone else. */
const FIT = ['average', 'built', 'average', 'stout', 'skinny', 'average']
export const ANYONE = ['average', 'skinny', 'stout', 'average', 'average', 'built', 'obese', 'average', 'skinny', 'stout']

/** The kin's own builds, if they have any. */
export const kinBuilds = (words: string): string[] | undefined => POOLS.find(([re]) => re.test(words.toLowerCase()))?.[1]
/** One of the builds from a pool, by a number from 0. */
export const pickBuild = (i: number, pool: string[] | undefined, fighter: boolean): string => {
  const p = pool ?? (fighter ? FIT : ANYONE)
  return p[i % p.length]
}
