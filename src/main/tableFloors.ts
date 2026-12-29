import { z } from 'zod'
import { sizeSquares, type TokenSize } from '../shared/geometry'
import { floorCell, floorField, floorHeight, floorName, floorOf, hasFloor, landing, nextFloor, onFloor, overGap } from '../shared/floors'
import { formatCell, parseCell } from '../shared/grid'
import { sceneView, type Scene, type Shape, type Token } from '../shared/scene'
import type { FloorHow, FloorMove } from '../shared/stage'
import { noFloor } from './floorRefs'
import { TableError } from './jsonStore'
import type { StepOutcome } from './stage'
import type { Table } from './table'
import { insideChanges, insideNow } from './tableAuras'
import { footprint, freeSquaresNear, type ObjectSh } from './tableLevels'

// Creatures going from one floor of a map to another: by stairs, climbing, flying through a gap, or falling.

export interface FloorChange {
  tokens: string[]
  /** Where to; a fall works it out itself. */
  floor?: number
  /** The square to arrive on or next to. Default: where the stairs come out, or straight above or below. */
  cell?: string
  how?: FloorHow
}

export const FloorLevel = z.number().int().min(-20).max(40)
/** What the GM gives change_floor (tool and step). */
export const FloorChangeShape = {
  tokens: z.array(z.string().min(1)).min(1).max(30).describe('Who goes: token names or ids'),
  floor: FloorLevel.optional().describe('The floor they go to (0: the ground floor, 1 the one above, -1 the cellar). Not needed for a fall: it ends on the first floor with ground under it'),
  cell: z.string().max(8).optional().describe('Square to arrive at (default: where the stairs come out, or straight above or below)'),
  how: z.enum(['stairs', 'climb', 'fly', 'fall']).optional().describe('stairs (default), climb (a ladder, a rope, over the railing), fly (through a gap, or magic), fall')
}

const WORDS: Record<FloorHow, [one: string, many: string]> = {
  stairs: ['takes the stairs to', 'take the stairs to'],
  climb: ['climbs to', 'climb to'],
  fly: ['flies to', 'fly to'],
  fall: ['falls to', 'fall to']
}

/** Where stairs, a ladder or a trapdoor come out on another floor of this map. */
export const stairsCell = (st: ObjectSh): string => (st.to && 'floor' in st.to ? (st.to.cell ?? st.cell) : st.cell).toUpperCase()

/** The stairs from one floor to another nearest to a square. */
function stairsBetween(scene: Scene, from: number, to: number, near: string): ObjectSh | undefined {
  const c = parseCell(near)
  const away = (s: ObjectSh): number => {
    const q = parseCell(s.cell)
    return Math.hypot(q.col - c.col, q.row - c.row)
  }
  return onFloor(scene, from)
    .map.filter((s: Shape): s is ObjectSh => s.type === 'object' && !!s.to && 'floor' in s.to && s.to.floor === to)
    .sort((a, b) => away(a) - away(b))[0]
}

interface Landing {
  tok: Token
  cell: string
  floor: number
  feet: number
}

/** Where everyone ends up. Changes nothing. */
export function planFloorChange(t: Table, a: FloorChange): Landing[] {
  const scene = t.scene
  if (!scene) throw new TableError('No scene is loaded.')
  if (!scene.floors?.length) throw new TableError('This map has only one floor. Add one with update_map (floor, floor_name), or use change_level to go to another scene.')
  if (!a.tokens.length) throw new TableError('Say who goes (tokens).')
  if (a.floor !== undefined && !hasFloor(scene, a.floor)) throw new TableError(noFloor(scene, a.floor))
  const toks = a.tokens.map((r) => t.scenes.findToken(r))
  const how = a.how ?? 'stairs'
  const movers = new Set(toks.map((x) => x.id))
  const taken: Token[] = []
  return toks.map((tok) => {
    const here = floorOf(tok)
    let floor = a.floor
    if (how === 'fall') floor ??= landing(scene, here, tok).level
    if (floor === undefined) throw new TableError('Say which floor (floor).')
    if (floor === here) throw new TableError(how === 'fall' ? `There is ground under ${tok.name} at ${tok.cell}: nowhere to fall. Give floor if it falls some other way.` : `${tok.name} is already on ${floorName(scene, here)}.`)
    const there = onFloor(scene, floor)
    const stairs = how === 'stairs' && !a.cell ? stairsBetween(scene, here, floor, tok.cell) : undefined
    const start = a.cell?.trim().toUpperCase() ?? (stairs ? stairsCell(stairs) : tok.cell)
    try {
      parseCell(start, scene.grid)
    } catch (err) {
      throw new TableError((err as Error).message)
    }
    const beside = there.map.find((s): s is ObjectSh => s.type === 'object' && !!s.to && s.cell.toUpperCase() === start)
    const room = { ...there, tokens: [...there.tokens.filter((x) => !movers.has(x.id)), ...taken] }
    const airborne = (tok.elevation ?? 0) > 0 || how === 'fly'
    const n = sizeSquares(tok.size as TokenSize)
    const spot =
      freeSquaresNear(room, start, 1, new Set(beside ? footprint(beside).map(formatCell) : []), { n, flying: airborne })[0] ??
      freeSquaresNear(room, start, 1, undefined, { n, flying: airborne })[0]
    if (!spot) throw new TableError(`There is no free ground near ${start} on ${floorName(scene, floor)} for ${tok.name}.`)
    taken.push({ ...tok, cell: spot, floor })
    return { tok, cell: spot, floor, feet: Math.abs(floorHeight(scene, here) - floorHeight(scene, floor)) }
  })
}

/** Creatures change floor, as a stage step. */
export async function changeFloorStep(t: Table, a: FloorChange & { elevation?: number }): Promise<StepOutcome<string>> {
  const plan = planFloorChange(t, a)
  const how = a.how ?? 'stairs'
  const scene0 = t.scene!
  const before = insideNow(scene0)
  const seenBefore = new Map(plan.map((p) => [p.tok.id, t.canSee(p.tok)]))
  const to = new Map(plan.map((p) => [p.tok.id, p]))
  const mine = new Set(plan.filter((p) => p.tok.owner === 'player').map((p) => p.floor))
  const scene = await t.scenes.setMap((s) => ({
    tokens: s.tokens.map((x) => {
      const p = to.get(x.id)
      if (!p) return x
      // In the air over a gap it hovers just above this floor; on solid ground it stands.
      const hover = overGap(s, p.floor, { cell: p.cell, size: x.size }) ? Math.max(5, x.elevation ?? 0) : undefined
      return { ...x, cell: p.cell, ...floorField(p.floor), elevation: a.elevation || hover }
    }),
    // A floor nobody had told them about is found once they stand on it.
    floors: s.floors?.map((f) => (f.hidden && mine.has(f.level) ? { ...f, hidden: undefined } : f))
  }))
  const viewers = plan.filter((p) => t.isViewer(p.tok)).map((p) => ({ tokenId: p.tok.id, path: [p.cell] }))
  if (viewers.length) await t.explore(viewers)
  const auraLines = insideChanges(scene, before, insideNow(scene))
  const now = t.sightNow()
  const moves: FloorMove[] = []
  const gm: string[] = []
  const names: { name: string; floor: number }[] = []
  for (const p of plan) {
    const after = scene.tokens.find((x) => x.id === p.tok.id)!
    const showFrom = !!seenBefore.get(p.tok.id)
    const showTo = t.canSee(after, now)
    gm.push(`${p.tok.name} is now on ${floorName(scene, p.floor)} at ${floorCell(p.cell, p.floor)} (from ${floorCell(p.tok.cell, p.tok.floor)}).`)
    if (how === 'fall') gm.push(`It fell ${p.feet} ft: settle the damage and whether it lands prone.`)
    if (!showFrom && !showTo) continue
    names.push({ name: p.tok.name, floor: p.floor })
    const view = showTo && !showFrom ? sceneView({ ...scene, tokens: [after] }, t.notes.revealed(), (id) => t.linkedState(id)).tokens[0] : undefined
    moves.push({ tokenId: p.tok.id, from: p.tok.cell, fromFloor: floorOf(p.tok), to: p.cell, toFloor: p.floor, showFrom, showTo, ...(view ? { token: view } : {}) })
  }
  const result = [...gm, ...auraLines].join(' ')
  if (!moves.length) return { result: `${result} (out of the player's sight)`, secret: true }
  const list = names.map((x) => x.name)
  const who = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]
  const where = t.knowsFloor(names[0].floor) ? floorName(scene, names[0].floor) : 'another floor'
  const feet = how === 'fall' ? ` (${plan[0].feet} ft)` : ''
  return { result, log: { kind: 'move', text: `${who} ${WORDS[how][list.length > 1 ? 1 : 0]} ${where}${feet}.` }, cue: { kind: 'floor', how, moves } }
}

/** Something pushed over an edge falls. Returns the words for the GM (empty when it stands on something, or flies). */
export async function fallIfOver(t: Table, id: string): Promise<string> {
  const tok = t.scene?.tokens.find((x) => x.id === id)
  if (!tok || !t.scene!.floors?.length || (tok.elevation ?? 0) > 0 || tok.spell || !overGap(t.scene!, floorOf(tok), tok)) return ''
  return ` ${await t.stage.step(() => changeFloorStep(t, { tokens: [id], how: 'fall' }))}`
}

/**
 * Where a flyer is after rising or sinking to `feet` over its floor: through a gap it passes to the floor above or
 * below; under a ceiling it can't go on.
 */
export function flightFloor(scene: Scene, tok: Token, feet: number): { floor: number; elevation: number } {
  let floor = floorOf(tok)
  let up = feet
  for (;;) {
    const above = nextFloor(scene, floor, 1)
    const below = nextFloor(scene, floor, -1)
    if (above !== undefined && up >= floorHeight(scene, above) - floorHeight(scene, floor)) {
      if (!overGap(scene, above, tok)) throw new TableError(`The ceiling is in the way: ${floorName(scene, above)} is right above.`)
      up -= floorHeight(scene, above) - floorHeight(scene, floor)
      floor = above
      // Level with the floor's edge is still in the air.
      if (up < 1) return { floor, elevation: 1 }
    } else if (below !== undefined && up <= 0 && overGap(scene, floor, tok)) {
      up += floorHeight(scene, floor) - floorHeight(scene, below)
      floor = below
    } else return { floor, elevation: up }
  }
}

/** Turn the player's view to a floor (and let them know it is there). */
export async function showFloorStep(t: Table, floor: number): Promise<StepOutcome<string>> {
  const scene = t.scene
  if (!scene) throw new TableError('No scene is loaded.')
  if (!hasFloor(scene, floor)) throw new TableError(noFloor(scene, floor))
  if (scene.floors?.some((f) => f.level === floor && f.hidden))
    await t.scenes.setMap((s) => ({ floors: s.floors?.map((f) => (f.level === floor ? { ...f, hidden: undefined } : f)) }))
  const name = floorName(scene, floor)
  if (!t.knowsFloor(floor)) return { result: `The player has not seen any of ${name} yet (fog). Use reveal_area with floor: ${floor} to show some of it first.`, secret: true }
  return { result: `The player now looks at ${name}.`, log: { kind: 'view', text: `The table shows ${name}.` }, cue: { kind: 'show_floor', floor } }
}
