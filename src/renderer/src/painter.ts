import type { Container } from 'pixi.js'
import type { LivingMaterial } from '../../shared/materials'
import type { FloorName, Shape } from './materialShaders'

/** What the effect drawings can ask for: living materials, light and little pictures. `Paint` (materials.ts) does it. */

type P = { x: number; y: number }

export type BitName = 'soft' | 'disc' | 'spark' | 'puff' | 'shard' | 'leaf' | 'feather' | 'drop' | 'ring' | 'rune0' | 'rune1' | 'rune2' | 'rune3' | 'rune4'

export interface BodyLook {
  /** How far through its life, 0 to 1. */
  k: number
  /** Seconds since it began (what makes it move). */
  t: number
  c1: number
  c2: number
  alpha?: number
  /** Keeps two of the same apart; steady from frame to frame. */
  seed?: number
  /** Floors: how hot, or how much of the circle is drawn. */
  x?: number
}

/** Layers a painter draws on: under the creatures, over them, and high above (what walls don't cut). */
export interface PaintLayers {
  floor: Container
  air: Container
  sky: Container
}

export interface Painter {
  /** A shape made of a material, `rx` by `ry` from its middle to its edges, turned by `rot`. */
  body(layer: keyof PaintLayers, shape: Shape, m: LivingMaterial, at: P, rx: number, ry: number, rot: number, o: BodyLook): void
  /** A stream of a material along a path (its tail first), `width` across. */
  stream(layer: keyof PaintLayers, m: LivingMaterial, path: P[], width: number, o: BodyLook): void
  /** A mark or a circle on the floor; `cone`: only the slice of it that a cone aimed that way covers. */
  ground(name: FloorName, at: P, r: number, o: BodyLook, cone?: number): void
  /** A little picture: a spark, a leaf, a puff. `light` adds to what is behind it. */
  bit(layer: keyof PaintLayers, name: BitName, at: P, w: number, h: number, rot: number, color: number, alpha: number, light?: boolean): void
  /** Soft light round a point, on the floor or in the air. */
  glow(layer: keyof PaintLayers, at: P, r: number, color: number, alpha: number): void
  /** A disc of light with a soft edge. */
  disc(layer: keyof PaintLayers, at: P, r: number, color: number, alpha: number): void
}
