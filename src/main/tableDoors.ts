import type { Scene } from '../shared/scene'
import { doorEdge, openingEdges, openingSquares } from '../shared/sight'
import { parseCell } from '../shared/grid'
import { floorCell, floorOf, levelsOf, parseFloorCell } from '../shared/floors'
import { canMove, isOpen, isOpening, isTrapdoor, kindOf, nameOf, type Way } from '../shared/openings'
import { squareRef } from './floorRefs'
import { TableError } from './jsonStore'
import { tokenSquares } from './fog'
import { footprint } from './tableLevels'
import type { Table } from './table'

// Doors, windows and trapdoors on the Table: finding one by its edge (or its square), the GM setting one, and the player opening one.

export type Side = 'n' | 'e' | 's' | 'w'

const SIDE_NAMES = { n: 'north', e: 'east', s: 'south', w: 'west' }

/** The door or window on this edge (either square next to it may be named, all along a wide one), or without a side the trapdoor on this square. */
export function findDoor(t: Table, ref: string, side?: Side): { index: number; door: Way; floor: number } {
  const scene = t.scene
  if (!scene) throw new TableError('No scene is loaded.')
  const q = squareRef(scene, ref)
  // "C4@1" says the floor; a plain "C4" is the ground floor's door, or the only floor's that has one there.
  const levels = parseFloorCell(ref)?.floor !== undefined ? [q.floor] : [0, ...levelsOf(scene).filter((l) => l !== 0)]
  for (const floor of levels) {
    const hit = side ? doorOn(mapOf(scene, floor), q.cell, side) : trapdoorOn(mapOf(scene, floor), q.cell)
    if (hit) return { ...hit, floor }
  }
  throw new TableError(side ? `There is no door on the ${SIDE_NAMES[side]} side of ${ref}.` : `There is no trapdoor on ${ref}. For a door or a window, say which side of the square it is on.`)
}

/** A floor's own map recipe, as it is stored. */
const mapOf = (scene: Scene, floor: number): Scene['map'] => (floor === 0 ? scene.map : (scene.floors?.find((f) => f.level === floor)?.map ?? []))

function doorOn(map: Scene['map'], cell: string, side: Side): { index: number; door: Way } | null {
  const want = doorEdge(cell, side)
  for (const [index, sh] of map.entries()) {
    if (!isOpening(sh)) continue
    try {
      if (openingEdges(sh).some((e) => e.a.x === want.a.x && e.a.y === want.a.y && e.b.x === want.b.x && e.b.y === want.b.y)) return { index, door: sh }
    } catch {
      // A bad square is reported elsewhere.
    }
  }
  return null
}

function trapdoorOn(map: Scene['map'], cell: string): { index: number; door: Way } | null {
  const c = parseCell(cell)
  for (const [index, sh] of map.entries()) if (isTrapdoor(sh) && footprint(sh).some((q) => q.col === c.col && q.row === c.row)) return { index, door: sh }
  return null
}

/** The squares either side of a door or window, or the ones a trapdoor covers. */
export const doorSquares = (door: Way): { col: number; row: number }[] => (isOpening(door) ? openingSquares(door) : footprint(door))

/** "the iron door at C4 (east side)". */
export const whereIs = (door: Way, floor: number): string => `the ${nameOf(door)} at ${floorCell(door.cell, floor)}${isOpening(door) ? ` (${SIDE_NAMES[door.side]} side)` : ''}`

const isSecret = (door: Way): boolean => door.type === 'door' && !!door.secret

export interface DoorPatch {
  open?: boolean
  locked?: boolean
  reveal?: boolean
  broken?: boolean
}

export async function setDoor(t: Table, cell: string, side: Side | undefined, patch: DoorPatch): Promise<{ door: Way; floor: number; changed: boolean; revealed: boolean }> {
  const { index, door, floor } = t.findDoor(cell, side)
  const why = kindOf(door).fixed ? 'never opens' : 'is broken and stands open'
  if (patch.open !== undefined && patch.broken === undefined && patch.open !== isOpen(door) && !canMove(door))
    throw new TableError(`${whereIs(door, floor).replace(/^t/, 'T')} ${why}. ${kindOf(door).fixed ? 'broken: true smashes it out of the wall, if someone does that.' : 'broken: false mends it.'}`)
  if (patch.broken && door.type === 'window' && door.style === 'slit') throw new TableError('An arrow slit is a gap in solid wall: there is nothing in it to break.')
  const next: Way = {
    ...door,
    ...(patch.open !== undefined ? { open: patch.open } : {}),
    ...(patch.locked !== undefined ? { locked: patch.locked } : {}),
    ...(patch.broken !== undefined ? { broken: patch.broken || undefined } : {})
  }
  // A secret door is found when the GM reveals it, or when it opens.
  const secret = isSecret(door)
  const revealed = secret && (patch.reveal === true || isOpen(next))
  if (next.type === 'door') {
    if (revealed) delete next.secret
    if (patch.reveal === false && !secret) next.secret = true
  }
  const changed = !!next.open !== !!door.open || next.locked !== door.locked || !!next.broken !== !!door.broken || isSecret(next) !== secret
  const put = (map: Scene['map']): Scene['map'] => map.map((m, i) => (i === index ? next : m))
  if (changed) await t.scenes.setMap((s) => (floor === 0 ? { map: put(s.map) } : { floors: s.floors?.map((f) => (f.level === floor ? { ...f, map: put(f.map) } : f)) }))
  return { door: next, floor, changed, revealed }
}

/** The player opens or closes a door, window or trapdoor next to one of their tokens. A locked one stays shut. */
export async function playerDoor(t: Table, cell: string, side?: Side): Promise<{ open: boolean }> {
  if (t.stage.busy) throw new TableError("The GM's turn is playing. Wait until it's done (or press Skip).")
  const { door, floor } = t.findDoor(cell, side)
  // An unfound secret door is wall as far as the player knows.
  if (isSecret(door)) throw new TableError(`There is no door on the ${SIDE_NAMES[side!]} side of ${cell}.`)
  const name = nameOf(door)
  if (!canMove(door)) throw new TableError(door.broken ? `The ${name} is broken.` : `The ${name} doesn't open.`)
  const scene = t.scene!
  const near = t.doorSquares(door)
  const mine = scene.tokens.filter((x) => x.owner === 'player' && !x.hidden && floorOf(x) === floor)
  const reach = mine.find((x) => tokenSquares(x).some((sq) => near.some((d) => Math.max(Math.abs(d.col - sq.col), Math.abs(d.row - sq.row)) <= 1)))
  const where = whereIs(door, floor)
  if (!reach) throw new TableError(`Move your token next to the ${name} first.`)
  if (door.locked && !door.open) {
    await t.events.append('door', `${t.playerName} tried to open ${where} with ${reach.name}: it's locked.`)
    await t.logLine('player', 'door', `${reach.name} tries ${where}: locked.`)
    throw new TableError("It's locked.")
  }
  const open = !door.open
  await t.setDoor(`${door.cell}@${floor}`, side && isOpening(door) ? door.side : undefined, { open })
  await t.events.append('door', `${t.playerName} ${open ? 'opened' : 'closed'} ${where} (${reach.name}).`)
  await t.logLine('player', 'door', `${reach.name} ${open ? 'opens' : 'closes'} ${where}.`)
  return { open }
}
