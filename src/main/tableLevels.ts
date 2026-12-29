import path from 'node:path'
import { mkdir } from 'node:fs/promises'
import { formatCell, parseCell } from '../shared/grid'
import { floorCell, floorField, floorHeight, floorName, floorOf, hasFloor, levelsOf, onFloor } from '../shared/floors'
import { MoveGrid } from '../shared/movement'
import { tokenSquares } from './fog'
import { squareRef } from './floorRefs'
import { changeFloorStep, stairsCell } from './tableFloors'
import type { Scene, Shape, Token } from '../shared/scene'
import { objectBox, sightBlockers, type Seg } from '../shared/sight'
import { isOpen, isOpening, isTrapdoor, nameOf, type Way } from '../shared/openings'
import { playerDoor } from './tableDoors'
import { clockOf } from '../shared/places'
import { generateMap, type GenerateOptions, type Generated } from '../shared/mapgen'
import { atomicWriteText, exists } from './fileStore'
import { TableError } from './jsonStore'
import { scenePath } from './tableScenes'
import type { Table } from './table'

// Generated maps, moving the party between levels (stairs), and secret doors in the GM's description.

export type ObjectSh = Extract<Shape, { type: 'object' }>

/** Make the map(s), write the scene files and the GM's key, and (by default) show the first level. */
export async function generateScenes(
  t: Table,
  opts: GenerateOptions,
  o: { overwrite?: boolean; switchTo?: boolean } = {}
): Promise<Generated> {
  const g = generateMap(opts)
  // Made for another hour than the campaign's: the map keeps that hour.
  const now = clockOf(t.campaign.current).time
  if (opts.time && opts.time !== (now === 'dawn' ? 'dusk' : now)) for (const l of g.levels) l.scene.look = { ...l.scene.look, time: opts.time }
  if (!o.overwrite) {
    for (const l of g.levels)
      if (await exists(scenePath(t.dir, l.scene.id)))
        throw new TableError(`Scene "${l.scene.id}" already exists. Pick another id, or pass overwrite: true to replace it.`)
  }
  for (const l of g.levels) await t.createScene(l.scene, { overwrite: true, switchTo: false })
  const dir = path.join(t.dir, 'gm-secrets', 'maps')
  await mkdir(dir, { recursive: true })
  await atomicWriteText(path.join(dir, `${opts.id}.md`), g.key)
  if (o.switchTo !== false) await t.setScene(g.levels[0].scene.id)
  await t.logLine('gm', 'view', `A new map: ${g.levels[0].scene.name}.`).catch(() => undefined)
  return g
}

/** Is this token part of the party (the player's own tokens and companions)? */
function inParty(t: Table, tok: Token): boolean {
  return tok.owner === 'player' || t.linkedSheet(tok)?.kind === 'companion'
}

/** The squares of a stairs object's footprint. */
export function footprint(sh: ObjectSh): { col: number; row: number }[] {
  const b = objectBox(sh)
  const out = []
  for (let y = Math.floor(b.cy - b.h / 2 + 1e-6); y < Math.ceil(b.cy + b.h / 2 - 1e-6); y++)
    for (let x = Math.floor(b.cx - b.w / 2 + 1e-6); x < Math.ceil(b.cx + b.w / 2 - 1e-6); x++) out.push({ col: x, row: y })
  // Turned a quarter, the box above is the unturned one; use both to be safe.
  const quarter = Math.abs(Math.round((sh.rotate ?? 0) / 90)) % 2 === 1
  if (quarter) {
    out.length = 0
    for (let y = Math.floor(b.cy - b.w / 2 + 1e-6); y < Math.ceil(b.cy + b.w / 2 - 1e-6); y++)
      for (let x = Math.floor(b.cx - b.h / 2 + 1e-6); x < Math.ceil(b.cx + b.h / 2 - 1e-6); x++) out.push({ col: x, row: y })
  }
  return out
}

/** The stairs (ladder, trapdoor…) with a link at or covering this square. */
export function findStairs(scene: Scene, cell: string, floor = 0): ObjectSh {
  let c: { col: number; row: number }
  try {
    c = parseCell(cell.trim().toUpperCase())
  } catch (err) {
    throw new TableError((err as Error).message)
  }
  const hit = onFloor(scene, floor).map.find(
    (s): s is ObjectSh => s.type === 'object' && !!s.to && footprint(s).some((q) => q.col === c.col && q.row === c.row)
  )
  if (!hit) throw new TableError(`There are no stairs leading anywhere at ${cell}.`)
  return hit
}

function crosses(a: { x: number; y: number }, b: { x: number; y: number }, s: Seg): boolean {
  const d = (p: { x: number; y: number }, q: { x: number; y: number }, r: { x: number; y: number }): number => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)
  const d1 = d(s.a, s.b, a)
  const d2 = d(s.a, s.b, b)
  const d3 = d(a, b, s.a)
  const d4 = d(a, b, s.b)
  return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9))
}

/**
 * Free squares near a square of a one-floor scene (onFloor), walking round walls and closed doors, nearest first.
 * `fit`: how many squares wide the creature is, and whether it can hang over a drop.
 */
export function freeSquaresNear(scene: Scene, start: string, n: number, skip: Set<string> = new Set(), fit: { n: number; flying: boolean } = { n: 1, flying: false }): string[] {
  const { cols, rows } = scene.grid
  // As if every door stood open; nobody is put through a window.
  const open = scene.map.map((s): Shape => (s.type === 'door' ? { ...s, open: true } : s.type === 'window' ? { ...s, open: false, broken: undefined } : s))
  const segs = sightBlockers({ grid: scene.grid, map: open }, 'walk')
  const taken = new Set<string>()
  for (const tok of scene.tokens) for (const c of tokenSquares(tok)) taken.add(formatCell(c))
  const ground = new MoveGrid({ grid: scene.grid, map: open })
  const free = (c: { col: number; row: number }): boolean => {
    for (let dc = 0; dc < fit.n; dc++)
      for (let dr = 0; dr < fit.n; dr++) {
        const k = formatCell({ col: c.col + dc, row: c.row + dr })
        if (taken.has(k) || skip.has(k)) return false
      }
    return ground.fits(c.col, c.row, fit.n, fit.flying)
  }
  const s0 = parseCell(start)
  const seen = new Set<string>([formatCell(s0)])
  const q = [s0]
  const out: string[] = []
  for (let h = 0; h < q.length && out.length < n; h++) {
    const c = q[h]
    const k = formatCell(c)
    if (free(c)) out.push(k)
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1]
    ]) {
      const nx = c.col + dx
      const ny = c.row + dy
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue
      const nk = formatCell({ col: nx, row: ny })
      if (seen.has(nk)) continue
      const a = { x: c.col + 0.5, y: c.row + 0.5 }
      const b = { x: nx + 0.5, y: ny + 0.5 }
      if (segs.some((s) => crosses(a, b, s))) continue
      seen.add(nk)
      q.push({ col: nx, row: ny })
    }
  }
  return out
}

/**
 * Move tokens from the current scene to another scene, next to a square there, and show that scene.
 * Returns where each one went.
 */
export async function moveToScene(t: Table, tokenRefs: string[], sceneId: string, cell: string | undefined): Promise<{ moved: { name: string; cell: string }[]; scene: Scene }> {
  const here = t.scene
  if (!here) throw new TableError('No scene is loaded.')
  if (sceneId === here.id) throw new TableError('Those tokens are already on that scene.')
  const tokens = tokenRefs.map((r) => t.scenes.findToken(r))
  const { store, temporary } = await t.sceneStore(sceneId)
  try {
    const there = store.current
    if (!there) throw new TableError(`Scene "${sceneId}" can't be read.`)
    let target = cell
    if (!target) {
      // Default: the stairs there that lead back here.
      const back = there.map.find((s): s is ObjectSh => s.type === 'object' && !!s.to && 'scene' in s.to && s.to.scene === here.id)
      target = back ? back.cell : formatCell({ col: Math.floor(there.grid.cols / 2), row: Math.floor(there.grid.rows / 2) })
    }
    let floor = 0
    try {
      ;({ cell: target, floor } = squareRef(there, target))
    } catch (err) {
      throw new TableError(`${sceneId}: ${(err as Error).message}`)
    }
    // Not on the stairs themselves if there's room beside them.
    const stairs = there.map.find((s): s is ObjectSh => s.type === 'object' && !!s.to && s.cell === target.toUpperCase())
    const skip = new Set(stairs ? footprint(stairs).map(formatCell) : [])
    const ids = new Set(tokens.map((x) => x.id.toLowerCase()))
    const withoutMovers = onFloor({ ...there, tokens: there.tokens.filter((x) => !ids.has(x.id.toLowerCase())) }, floor)
    let spots = freeSquaresNear(withoutMovers, target, tokens.length, skip)
    if (spots.length < tokens.length) spots = freeSquaresNear(withoutMovers, target, tokens.length)
    if (spots.length < tokens.length) throw new TableError(`There isn't room for ${tokens.length} tokens near ${target} on ${sceneId}.`)
    const moved = tokens.map((tok, i) => ({ ...tok, cell: spots[i], ...floorField(floor) }))
    await store.setMap((s) => ({ tokens: [...s.tokens.filter((x) => !ids.has(x.id.toLowerCase())), ...moved] }))
    await t.scenes.setMap((s) => ({ tokens: s.tokens.filter((x) => !ids.has(x.id.toLowerCase())) }))
    const after = store.current!
    if (temporary) await store.close()
    await t.setScene(sceneId)
    return { moved: moved.map((m) => ({ name: m.name, cell: m.cell })), scene: after }
  } catch (err) {
    if (temporary) await store.close().catch(() => undefined)
    throw err
  }
}

/**
 * the player takes the stairs next to their token. To another floor of this map their token goes at any time, and out of a
 * fight the companions near them follow; to another map the party goes, and only out of a fight.
 */
export async function playerStairs(t: Table, cell: string, floor = 0): Promise<{ scene: string; floor?: number }> {
  if (t.stage.busy) throw new TableError("The GM's turn is playing. Wait until it's done (or press Skip).")
  const scene = t.scene
  if (!scene) throw new TableError('No scene is loaded.')
  const stairs = findStairs(scene, cell, floor)
  const feet = footprint(stairs)
  const near = (tok: Token, d: number): boolean => {
    const c = parseCell(tok.cell)
    return floorOf(tok) === floor && feet.some((f) => Math.max(Math.abs(f.col - c.col), Math.abs(f.row - c.row)) <= d)
  }
  const mine = scene.tokens.filter((x) => x.owner === 'player' && !x.hidden)
  // In a fight it is the one whose turn it is that goes, when two of their stand there.
  const turn = t.combat.current?.active ? t.combat.current.entries[t.combat.current.turn]?.tokenId : undefined
  const who = mine.find((x) => x.id === turn && near(x, 1)) ?? mine.find((x) => near(x, 1))
  if (!who) throw new TableError('Move your token next to the stairs first.')
  if (isTrapdoor(stairs) && !isOpen(stairs)) await playerDoor(t, `${stairs.cell}@${floor}`)
  const fighting = !!t.combat.current?.active
  const to = stairs.to!
  // The party comes along if close by (within 30 ft of the stairs).
  const party = scene.tokens.filter((x) => !x.hidden && inParty(t, x) && near(x, 6))
  const left = scene.tokens.filter((x) => !x.hidden && inParty(t, x) && !near(x, 6))
  if ('floor' in to) {
    if (!hasFloor(scene, to.floor)) throw new TableError("Those stairs don't lead anywhere yet. Ask the GM.")
    const go = fighting ? [who] : [who, ...party.filter((x) => x !== who)]
    const name = floorName(scene, to.floor)
    const how = stairs.what === 'ladder' ? 'climb' : 'stairs'
    await t.stage.single(() => changeFloorStep(t, { tokens: go.map((x) => x.id), floor: to.floor, cell: stairsCell(stairs), how }))
    const now = t.scene?.tokens ?? []
    const where = go.map((x) => `${x.name} ${floorCell(now.find((y) => y.id === x.id)?.cell ?? '', to.floor)}`).join(', ')
    await t.events.append('move', `${t.playerName} took the ${stairs.what.replace('-', ' ')} at ${floorCell(stairs.cell, floor)} to ${name} (floor ${to.floor}): ${where}.`)
    return { scene: scene.id, floor: to.floor }
  }
  if (fighting) throw new TableError("You're in a fight: ask the GM to move you to the other level.")
  const r = await moveToScene(t, party.map((x) => x.id), to.scene, to.cell)
  const where = stairs.label ?? `to ${r.scene.name}`
  const names = r.moved.map((m) => m.name).join(', ')
  await t.events.append(
    'move',
    `${t.playerName} took the ${stairs.what.replace('-', ' ')} at ${stairs.cell} (${where}): ${names} ${party.length > 1 ? 'are' : 'is'} now on "${r.scene.name}" (scene ${to.scene}) near ${to.cell}.` +
      (left.length ? ` Left behind (too far from the stairs): ${left.map((x) => x.name).join(', ')}.` : '')
  )
  await t.logLine('player', 'move', `${names} ${stairs.what === 'stairs-up' ? 'climb' : stairs.what === 'ladder' ? 'take the ladder' : 'go down'} to ${r.scene.name}.`)
  return { scene: to.scene }
}

/** Stairs to a floor that isn't there yet, in words for the GM (empty when there are none). */
export function looseStairs(scene: Scene): string {
  const loose = levelsOf(scene).flatMap((l) =>
    onFloor(scene, l).map.flatMap((s) => (s.type === 'object' && s.to && 'floor' in s.to && !hasFloor(scene, s.to.floor) ? [`${s.what} at ${floorCell(s.cell, l)} to floor ${s.to.floor}`] : []))
  )
  return loose.length ? ` Still to add with update_map, or these lead nowhere: ${loose.join(', ')}.` : ''
}

/** Lines for the GM's table description: its floors, secret doors not yet found, and stairs. */
export function describeMapExtras(scene: Scene): string[] {
  const lines: string[] = []
  const levels = levelsOf(scene)
  if (levels.length > 1)
    lines.push(
      `Floors of this map (a square on another floor is written "C4@1"): ${levels
        .map((l) => `${l} ${floorName(scene, l)} (${floorHeight(scene, l)} ft, ${onFloor(scene, l).tokens.length} tokens${scene.floors?.find((f) => f.level === l)?.hidden ? ', the player does not know of it' : ''})`)
        .join('; ')}.`
    )
  const all = levels.flatMap((l) => onFloor(scene, l).map.map((s) => ({ s, l })))
  const secret = all.filter((x): x is { s: Extract<Shape, { type: 'door' }>; l: number } => x.s.type === 'door' && !!x.s.secret)
  if (secret.length) lines.push(`Secret doors not yet found (the player sees wall): ${secret.map(({ s, l }) => `${floorCell(s.cell, l)} ${s.side}`).join(', ')}.`)
  const shut = all.filter((x): x is { s: Way; l: number } => (isOpening(x.s) || isTrapdoor(x.s)) && !!x.s.locked && !isOpen(x.s) && !(x.s.type === 'door' && x.s.secret))
  if (shut.length) lines.push(`Locked: ${shut.map(({ s, l }) => `${nameOf(s)} at ${floorCell(s.cell, l)}${isOpening(s) ? ` ${s.side}` : ''}`).join(', ')}.`)
  const links = all.filter((x): x is { s: ObjectSh; l: number } => x.s.type === 'object' && !!x.s.to)
  const goes = (s: ObjectSh): string => (s.to && 'floor' in s.to ? `floor ${s.to.floor} at ${stairsCell(s)}` : `${s.to!.scene} ${s.to!.cell}`)
  if (links.length) lines.push(`Stairs and ways between levels: ${links.map(({ s, l }) => `${s.what} at ${floorCell(s.cell, l)} → ${goes(s)}`).join('; ')}.`)
  return lines
}
