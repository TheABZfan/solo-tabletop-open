import { z } from 'zod'
import {
  MARK_KINDS,
  MARK_LIMIT,
  MarkSchema,
  describeMark,
  markGeometry,
  markIdFrom,
  markPlace,
  tokenCentre,
  tokenInMark,
  type Mark,
  type MarkView,
  type PlayerMarkInput,
  type Pt2
} from '../shared/mapMarks'
import { floorOf, floorOfArea, hasFloor } from '../shared/floors'
import { formatCell } from '../shared/grid'
import { isSquare, squareRef } from './floorRefs'
import type { Scene, Token } from '../shared/scene'
import { TableError } from './jsonStore'
import type { SightNow } from './fog'
import type { Table } from './table'
import type { StepOutcome } from './stage'

// Shapes on the battlemap (cones, circles, rectangles, lines, custom outlines): the player puts them down from the
// map's Shapes tool, the GM with place_shape. Markers only: they never block anything and never roll anything.

export function sceneMarks(scene: Scene | null): Mark[] {
  return scene?.marks ?? []
}

function findToken(scene: Scene, ref: string): Token | undefined {
  const k = ref.trim().toLowerCase()
  return scene.tokens.find((t) => t.id.toLowerCase() === k) ?? scene.tokens.find((t) => t.name.toLowerCase() === k)
}

/** Find a shape by id or name. */
export function findMark(scene: Scene | null, ref: string): Mark {
  const list = sceneMarks(scene)
  const k = ref.trim().toLowerCase()
  const m = list.find((x) => x.id.toLowerCase() === k) ?? list.find((x) => (x.name ?? '').toLowerCase() === k)
  if (!m) throw new TableError(`There is no shape "${ref}" on this map. Shapes here: ${list.map((x) => `${x.name ?? x.kind} (id ${x.id})`).join(', ') || 'none'}.`)
  return m
}

/** Tokens inside a shape: names, with hidden ones flagged for the GM. */
function insideNames(scene: Scene, m: Mark, keep: (t: Token) => boolean, flagHidden = false): string[] {
  const at = markPlace(m, scene.tokens)
  if (!at) return []
  const g = markGeometry(m, at, scene.grid.feet)
  const level = floorOfArea(scene, m)
  return scene.tokens.filter((t) => t.id !== m.token && floorOf(t) === level && keep(t) && tokenInMark(g, t)).map((t) => (flagHidden && t.hidden ? `${t.name} (hidden)` : t.name))
}

/** The shapes for the window: where they are now and who the player can see inside. */
export function markViews(t: Table, now: SightNow | null): MarkView[] {
  const scene = t.scene
  if (!scene) return []
  const out: MarkView[] = []
  for (const m of sceneMarks(scene)) {
    const at = markPlace(m, scene.tokens)
    if (!at) continue
    const follows = m.token ? scene.tokens.find((x) => x.id === m.token) : undefined
    // A shape pinned to a creature the player can't see would give it away: leave it out until they see it.
    if (follows && (follows.hidden || !t.canSee(follows, now))) continue
    const v: MarkView = { ...m, at, inside: insideNames(scene, m, (x) => !x.hidden && t.canSee(x, now)) }
    const level = floorOfArea(scene, m)
    if (level && !t.knowsFloor(level)) continue
    if (level) v.floor = level
    if (follows) v.follows = follows.name
    out.push(v)
  }
  return out
}

/** One line per shape, for the GM (who is inside, hidden creatures flagged). */
export function describeMarks(scene: Scene | null, playerName = 'The player'): string[] {
  const list = sceneMarks(scene)
  if (!scene || !list.length) return []
  const lines = ['Shapes on the map (markers only; remove_shape to clear):']
  for (const m of list) {
    const at = markPlace(m, scene.tokens)
    const follows = m.token ? scene.tokens.find((x) => x.id === m.token)?.name : undefined
    const inside = insideNames(scene, m, () => true, true)
    lines.push(`- ${m.id}: ${describeMark(m, at, follows)}; put down by ${m.by === 'gm' ? 'you' : playerName}; inside: ${inside.length ? inside.join(', ') : 'nobody'}.`)
  }
  return lines
}

async function writeMarks(t: Table, fn: (list: Mark[], scene: Scene) => Mark[]): Promise<Scene> {
  return t.scenes.setMap((s) => {
    const next = fn([...(s.marks ?? [])], s)
    return { marks: next.length ? next : undefined }
  })
}

function parseMark(v: unknown): Mark {
  const clean = Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined))
  const r = MarkSchema.safeParse(clean)
  if (!r.success) throw new TableError(`That shape isn't right: ${r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`)
  return r.data
}

/** Keep a shape's position on (or just around) the map. */
function checkOnMap(scene: Scene, p: Pt2): void {
  const { cols, rows } = scene.grid
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < -2 || p.y < -2 || p.x > cols + 2 || p.y > rows + 2) throw new TableError('Put the shape on the map.')
}

// ------------------------------------------------------------------ the player's side (from the window)

export type { PlayerMarkInput }

const PlayerMarkInputSchema = z.object({
  kind: z.enum(MARK_KINDS),
  name: z.string().max(40).optional(),
  x: z.number(),
  y: z.number(),
  size: z.number().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  facing: z.number().optional(),
  points: z.array(z.object({ x: z.number(), y: z.number() })).max(64).optional(),
  color: z.string().optional(),
  floor: z.number().int().optional(),
  token: z.string().max(80).nullable().optional()
})
export const PlayerMarkPatchSchema = PlayerMarkInputSchema.partial().omit({ kind: true })
export type PlayerMarkPatch = z.infer<typeof PlayerMarkPatchSchema>

/** A token the player may pin a shape to: one they can see. */
function followable(t: Table, id: string): Token {
  const tok = t.scene?.tokens.find((x) => x.id === id)
  if (!tok || tok.hidden || !t.canSee(tok)) throw new TableError('That token is not on the map.')
  return tok
}

/** Who the player can see inside, as a sentence for the GM. */
function insideLine(scene: Scene, m: Mark): string {
  const inside = insideNames(scene, m, () => true, true)
  return inside.length ? ` Inside: ${inside.join(', ')}.` : ' Nobody is inside.'
}

/** The player puts a shape down. Returns its id. */
export async function playerAddMark(t: Table, input: PlayerMarkInput): Promise<string> {
  const scene0 = t.scene
  if (!scene0) throw new TableError('No battlemap is loaded.')
  const r = PlayerMarkInputSchema.safeParse(input)
  if (!r.success) throw new TableError('Bad shape request.')
  const a = r.data
  if (sceneMarks(scene0).length >= MARK_LIMIT) throw new TableError(`A map holds up to ${MARK_LIMIT} shapes. Remove some first.`)
  checkOnMap(scene0, a)
  if (a.floor && !hasFloor(scene0, a.floor)) throw new TableError('That floor is not on the map.')
  let x = a.x
  let y = a.y
  let token: string | undefined
  if (a.token) {
    const tok = followable(t, a.token)
    const c = tokenCentre(tok)
    x -= c.x
    y -= c.y
    token = tok.id
  }
  const taken = new Set(sceneMarks(scene0).map((m) => m.id.toLowerCase()))
  const id = markIdFrom(a.name || a.kind, taken)
  const mark = parseMark({ ...a, id, x, y, token, floor: token ? undefined : a.floor || undefined, by: 'player' })
  const scene = await writeMarks(t, (list) => [...list, mark])
  const follows = token ? scene.tokens.find((k) => k.id === token)?.name : undefined
  await t.events.append('map', `${t.playerName} put a shape on the battlemap: ${describeMark(mark, markPlace(mark, scene.tokens), follows)}.${insideLine(scene, mark)}`)
  return id
}

/** The player moves, turns, resizes, renames, recolours or pins a shape. */
export async function playerUpdateMark(t: Table, id: string, patch: PlayerMarkPatch): Promise<void> {
  const scene0 = t.scene
  if (!scene0) throw new TableError('No battlemap is loaded.')
  const r = PlayerMarkPatchSchema.safeParse(patch)
  if (!r.success) throw new TableError('Bad shape request.')
  const p = r.data
  const m = sceneMarks(scene0).find((x) => x.id === id)
  if (!m) throw new TableError('That shape is no longer on the map.')
  // Where it is now, in absolute squares; a new position or token comes from the patch.
  const now = markPlace(m, scene0.tokens) ?? { x: m.x, y: m.y }
  const abs = { x: p.x ?? now.x, y: p.y ?? now.y }
  checkOnMap(scene0, abs)
  let token = m.token
  if (p.token !== undefined) token = p.token ? followable(t, p.token).id : undefined
  const anchor = token ? scene0.tokens.find((k) => k.id === token) : undefined
  const c = anchor ? tokenCentre(anchor) : { x: 0, y: 0 }
  const next = parseMark({
    ...m,
    ...(p.name !== undefined ? { name: p.name.trim() || undefined } : {}),
    ...(p.size !== undefined ? { size: p.size } : {}),
    ...(p.width !== undefined ? { width: p.width } : {}),
    ...(p.height !== undefined ? { height: p.height } : {}),
    ...(p.facing !== undefined ? { facing: p.facing } : {}),
    ...(p.points !== undefined ? { points: p.points } : {}),
    ...(p.color !== undefined ? { color: p.color } : {}),
    x: abs.x - c.x,
    y: abs.y - c.y,
    token,
    // Let go of a token, it stays on the floor it was on.
    floor: token ? undefined : floorOfArea(scene0, m) || undefined
  })
  const scene = await writeMarks(t, (list) => list.map((x) => (x.id === id ? next : x)))
  // The GM hears about changes to where it is or what it covers, not a new colour or name.
  const moved = ['x', 'y', 'size', 'width', 'height', 'facing', 'points', 'token'].some((k) => JSON.stringify(m[k as keyof Mark]) !== JSON.stringify(next[k as keyof Mark]))
  if (moved) {
    const follows = next.token ? scene.tokens.find((k) => k.id === next.token)?.name : undefined
    await t.events.append('map', `${t.playerName} moved a shape: now ${describeMark(next, markPlace(next, scene.tokens), follows)}.${insideLine(scene, next)}`)
  }
}

/** The player removes a shape (their or the GM's: they are only markers). */
export async function playerRemoveMark(t: Table, id: string): Promise<void> {
  const scene = t.scene
  const m = sceneMarks(scene).find((x) => x.id === id)
  if (!scene || !m) throw new TableError('That shape is no longer on the map.')
  await writeMarks(t, (list) => list.filter((x) => x.id !== id))
  await t.events.append('map', `${t.playerName} removed the shape ${m.name ? `"${m.name}"` : m.id} from the battlemap.`)
}

/** The player clears every shape from the map. */
export async function playerClearMarks(t: Table): Promise<void> {
  const n = sceneMarks(t.scene).length
  if (!n) return
  await writeMarks(t, () => [])
  await t.events.append('map', `${t.playerName} cleared ${n === 1 ? 'the shape' : `all ${n} shapes`} from the battlemap.`)
}

// ------------------------------------------------------------------ the GM's side (tools)

const Ref = z.string().min(1).max(80)

export const MarkPlaceShape = {
  kind: z.enum(MARK_KINDS).describe('circle (size = radius), square (size = side), rect (width × height), cone (size = length), line (size = length, width), custom (outline)'),
  at: Ref.describe('Where: a square ("F7": its centre) or a token (its centre). cone/line start here; the rest are centred here'),
  corner: z.boolean().optional().describe('Use the top-left corner of the "at" square instead of its centre (a sphere\'s point of origin on a grid corner)'),
  follow: z.boolean().optional().describe('With at = a token: the shape moves with that token'),
  size: z.number().min(1).max(1000).optional().describe('Feet: circle radius, square side, cone/line length'),
  width: z.number().min(1).max(1000).optional().describe('Feet: rect width, line width (default 5)'),
  height: z.number().min(1).max(1000).optional().describe('Feet: rect height'),
  toward: Ref.optional().describe('cone/line: the square or token it points at'),
  facing: z.number().min(-720).max(720).optional().describe('Or a direction in degrees (0 east, 90 south, 180 west, 270 north); turns squares, rects and custom shapes too'),
  outline: z.array(Ref).min(3).max(64).optional().describe('custom: the squares its corners sit in, in order, e.g. ["C3","H3","H8","C8"] (their centres are joined)'),
  name: z.string().max(40).optional().describe('Shown on the map, e.g. "Breath weapon"'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().describe('Default a brass yellow')
}
export const MarkPlaceSchema = z.object(MarkPlaceShape)
export type MarkPlace = z.infer<typeof MarkPlaceSchema>

/** A square or token as a point (square centre, or its top-left corner). */
function pointOf(scene: Scene, ref: string, corner = false, from = 0): { point: Pt2; floor: number; token?: Token } {
  const tok = findToken(scene, ref)
  if (tok) return { point: tokenCentre(tok), floor: floorOf(tok), token: tok }
  if (!isSquare(ref)) throw new TableError(`"${ref}" is neither a square nor a token on this map.`)
  const q = squareRef(scene, ref, from)
  return { point: corner ? { x: q.at.col, y: q.at.row } : q.point, floor: q.floor }
}

/** Build the GM's shape. */
export function buildGmMark(scene: Scene, a: MarkPlace): Mark {
  const start = pointOf(scene, a.at, a.corner)
  if (a.follow && !start.token) throw new TableError('follow needs at to be a token.')
  let facing = a.facing
  if (a.toward) {
    const to = pointOf(scene, a.toward).point
    facing = Math.round((Math.atan2(to.y - start.point.y, to.x - start.point.x) * 180) / Math.PI)
  }
  let points: Pt2[] | undefined
  if (a.kind === 'custom') {
    if (!a.outline) throw new TableError('A custom shape needs an outline: at least three squares.')
    points = a.outline.map((r) => {
      const p = pointOf(scene, r).point
      return { x: p.x - start.point.x, y: p.y - start.point.y }
    })
  }
  const taken = new Set(sceneMarks(scene).map((m) => m.id.toLowerCase()))
  const base = a.follow && start.token ? tokenCentre(start.token) : { x: 0, y: 0 }
  return parseMark({
    id: markIdFrom(a.name || a.kind, taken),
    kind: a.kind,
    name: a.name,
    x: start.point.x - base.x,
    y: start.point.y - base.y,
    size: a.size,
    width: a.width,
    height: a.height,
    facing,
    points,
    color: a.color,
    token: a.follow ? start.token?.id : undefined,
    floor: a.follow ? undefined : start.floor || undefined,
    by: 'gm'
  })
}

/** place_shape as a stage step. */
export async function placeMarkStep(t: Table, a: MarkPlace): Promise<StepOutcome<string>> {
  const scene0 = t.scene
  if (!scene0) throw new TableError('No scene is loaded.')
  if (sceneMarks(scene0).length >= MARK_LIMIT) throw new TableError(`A map holds up to ${MARK_LIMIT} shapes. Remove some first.`)
  const mark = buildGmMark(scene0, a)
  const scene = await writeMarks(t, (list) => [...list, mark])
  const follows = mark.token ? scene.tokens.find((k) => k.id === mark.token)?.name : undefined
  const text = describeMark(mark, markPlace(mark, scene.tokens), follows)
  const inside = insideNames(scene, mark, () => true, true)
  return {
    result: `Placed shape ${mark.id}: ${text}. Inside: ${inside.length ? inside.join(', ') : 'nobody'}.`,
    log: { kind: 'effect', text: `The GM marks ${mark.name ? `"${mark.name}"` : `a ${text.split(' from ')[0].split(' centred')[0]}`} on the map.` }
  }
}

/** remove_shape as a stage step: one shape, or "all" (optionally only the GM's or only the player's). */
export async function removeMarkStep(t: Table, ref: string, only?: 'gm' | 'player'): Promise<StepOutcome<string>> {
  const scene = t.scene
  if (!scene) throw new TableError('No scene is loaded.')
  if (ref.trim().toLowerCase() === 'all') {
    const gone = sceneMarks(scene).filter((m) => !only || m.by === only)
    if (!gone.length) return { result: 'There were no shapes to remove.' }
    const ids = new Set(gone.map((m) => m.id))
    await writeMarks(t, (list) => list.filter((m) => !ids.has(m.id)))
    return { result: `Removed ${gone.length} shape(s).`, log: { kind: 'effect', text: 'The GM clears shapes from the map.' } }
  }
  const m = findMark(scene, ref)
  await writeMarks(t, (list) => list.filter((x) => x.id !== m.id))
  return { result: `Removed shape ${m.id}.`, log: { kind: 'effect', text: `The GM removes ${m.name ? `"${m.name}"` : 'a shape'} from the map.` } }
}

/** For tests and the GM: the square a shape's point sits in. */
export function markCell(m: Mark, scene: Scene): string | null {
  const at = markPlace(m, scene.tokens)
  return at ? formatCell({ col: Math.max(0, Math.floor(at.x)), row: Math.max(0, Math.floor(at.y)) }) : null
}
