import type { SceneView } from './scene'
import type { SignatureMove } from './signatureMoves'
import type { ArtRecipe } from './tokenArt'

// The GM's look at a battlemap: what the main process asks the window to draw.

/** A box of squares, 0-based columns and rows, both ends included. */
export interface SquareBox {
  c1: number
  r1: number
  c2: number
  r2: number
}

export interface MapSnapshotRequest {
  id: string
  /** The scene to draw. The live battlemap is used when it shows this scene. */
  sceneId: string
  /** The scene itself, for one that is not on the table (drawn on its own, tokens as plain discs). */
  scene?: SceneView
  /** Draw the player's fog (true) or leave it off (the GM's view). */
  fog: boolean
  /** The floor to draw, for a map with several (default the ground floor), with what shows through its gaps. */
  floor?: number
  /** Only these squares, bigger; the whole map when left out. */
  area?: SquareBox
  /** Longest side of the picture in pixels. */
  maxPx?: number
}

/** Stills of a signature move the GM made. */
export interface MoveFilmRequest {
  id: string
  move: SignatureMove
  /** The sprite that does it, how many squares wide it stands, and what it turns into as the blow lands. */
  art?: ArtRecipe
  squares: number
  becomes?: ArtRecipe
  then?: 'appears' | 'vanishes'
  miss?: boolean
}

/** The picture the window sends back: a data: URL (PNG or JPEG), or why there is none. */
export type MapSnapshotAnswer = { ok: true; url: string; live: boolean } | { ok: false; reason: string }

/** Parse a square range like "C4:H9" (or one square "C4") into a box; null if it is not one. */
export function parseSquareBox(text: string, cols: number, rows: number): SquareBox | null {
  const m = /^\s*([A-Za-z]{1,3})(\d{1,3})\s*(?:[:\-–]\s*([A-Za-z]{1,3})(\d{1,3}))?\s*$/.exec(text)
  if (!m) return null
  const col = (s: string): number => {
    let n = 0
    for (const ch of s.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64)
    return n - 1
  }
  const a = { c: col(m[1]), r: Number(m[2]) - 1 }
  const b = m[3] ? { c: col(m[3]), r: Number(m[4]) - 1 } : a
  const box = { c1: Math.min(a.c, b.c), r1: Math.min(a.r, b.r), c2: Math.max(a.c, b.c), r2: Math.max(a.r, b.r) }
  if (box.c1 < 0 || box.r1 < 0 || box.c1 >= cols || box.r1 >= rows) return null
  return { ...box, c2: Math.min(box.c2, cols - 1), r2: Math.min(box.r2, rows - 1) }
}
