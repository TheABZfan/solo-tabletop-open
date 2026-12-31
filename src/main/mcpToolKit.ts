import { CellError } from '../shared/grid'
import { DiceError } from '../shared/dice'
import type { Table } from './table'
import { TableError } from './jsonStore'
import { checkStepFull, runStep, stepOnMap, type Step } from './steps'
import { SheetError } from '../shared/sheetOps'
import { CalcError } from '../shared/calc'
import type { RulesLibrary } from './rules'
import type { WorldLibrary } from './world'
import type { ArtRecipe } from '../shared/tokenArt'
import type { HandoutView } from '../shared/handouts'
import type { MapSnapshotAnswer, MapSnapshotRequest, MoveFilmRequest } from '../shared/look'

// Shared parts of the MCP table tools: results, error handling and playing one step.

export interface ToolDeps {
  table: () => Table | null
  /** PNG of what the player sees on the map, or null if the window can't be captured. */
  capture?: () => Promise<Buffer | null>
  /** Screenshot of what the player's screen shows, with a note on what that is (another tab, a card, minimised...). */
  screen?: () => Promise<{ png: Buffer | null; note: string }>
  /** A battlemap drawn off screen by the window (the live map, or a scene that is not on the table). */
  snapshotMap?: (req: Omit<MapSnapshotRequest, 'id'>) => Promise<MapSnapshotAnswer>
  /** The player's rules library, if there is one. */
  rules?: () => RulesLibrary | null
  /** The world the open campaign is set in, if any. */
  world?: () => WorldLibrary | null
  /** A region map's picture, shrunk, as a data: URL for previews (null if it can't be read). */
  mapPicture?: (ref: string) => Promise<string | null>
  /** One of the player's PNG or JPG pictures, shrunk for the GM (null if it can't be read). */
  shrinkPicture?: (file: string) => Promise<{ data: Buffer; mimeType: string } | null>
  /** PNG of a token picture, drawn by the window. */
  renderArt?: (art: ArtRecipe) => Promise<Buffer | null>
  /** Lengths of the player's audio files, measured by the window. */
  probeDurations?: (paths: string[]) => Promise<Record<string, number>>
  /** PNG of an SVG (scene card and map previews), drawn by the window. */
  renderSvg?: (svg: string, width: number, height: number) => Promise<Buffer | null>
  /** PNG of a letter or paper, drawn by the window; of a book, its covers and these of its pages. */
  renderPaper?: (paper: HandoutView, pages?: number[]) => Promise<Buffer | null>
  /** Stills of a signature move, drawn by the window. */
  filmMove?: (req: Omit<MoveFilmRequest, 'id'>) => Promise<Buffer | null>
  /** Back the campaign up into the player's backup folder; returns what happened, throws when it can't. */
  backup?: () => Promise<string>
  /** The GM finished its hand-over (New session): returns the answer for the GM. */
  finishHandover?: (summary: string | null, force?: boolean) => string | Promise<string>
  /** Checks lines of narration before the player sees them: null to show them, or what the GM must check first. */
  speechCheck?: (table: Table, lines: { text: string; speaker?: string }[]) => Promise<string | null>
  /** After lines were shown: a note on overused phrases for the GM to vary from then on, or null. Never holds a line. */
  proseNudge?: (table: Table, lines: string[]) => Promise<string | null>
  /** The player's Campaigns folder (other campaigns' revealed names, for name_check). */
  campaignsDir?: () => string | null
  /** A character's AI player note changed (the window's "Who plays" panel is told). */
  aiPlayerChanged?: () => void
}

export function expected(err: unknown): boolean {
  return err instanceof TableError || err instanceof DiceError || err instanceof CellError || err instanceof SheetError || err instanceof CalcError
}

export type Content = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }
export type ToolResult = { content: Content[]; isError?: boolean }

export function text(t: string): ToolResult {
  return { content: [{ type: 'text', text: t }] }
}
export function fail(message: string): ToolResult {
  return { content: [{ type: 'text', text: message }], isError: true }
}

export type Guard = <A>(fn: (t: Table, a: A) => Promise<ToolResult>) => (a: A) => Promise<ToolResult>

/** Wrap a handler: expected errors become helpful tool errors, and file problems are always mentioned. */
export function guard<A>(deps: ToolDeps, fn: (table: Table, args: A) => Promise<ToolResult>) {
  return async (args: A): Promise<ToolResult> => {
    const table = deps.table()
    if (!table) return fail('No campaign is open in the app.')
    let r: ToolResult
    try {
      r = await fn(table, args)
    } catch (err) {
      if (expected(err)) r = fail((err as Error).message)
      else throw err
    }
    const problems = table.problems()
    if (problems.length) r.content.push({ type: 'text', text: problems.map((p) => `WARNING: ${p}`).join('\n') })
    return r
  }
}

/** Play one step through the stage queue and return the text for the GM. */
export async function playOne(t: Table, step: Step): Promise<string> {
  await checkStepFull(t, step)
  return t.stage.single((id) => runStep(t, step, id), { map: stepOnMap(step) })
}
