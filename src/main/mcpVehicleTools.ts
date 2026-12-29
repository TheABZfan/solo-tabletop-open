import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Table } from './table'
import { TableError } from './jsonStore'
import { playOne, text, type Guard } from './mcpToolKit'
import type { Step } from './steps'
import { floorOf, onFloor } from '../shared/floors'
import { formatCell, parseCell, type Cell } from '../shared/grid'
import { sizeSquares, type TokenSize } from '../shared/geometry'
import { MoveGrid } from '../shared/movement'
import { isVehicle, ridersOf, roomAboard, seatsAboard, vehicleKind } from '../shared/vehicleRides'
import type { Scene, Token } from '../shared/scene'

// Vehicles that carry tokens: getting on and off. Moving the vehicle (move_token, move_tokens, or
// the player's drag when one of their tokens is aboard) carries everyone aboard.

const Ref = z.string().min(1).describe('Token name or id')

function vehicleOf(t: Table, ref: string): Token {
  const v = t.scenes.findToken(ref)
  if (!isVehicle(v)) {
    throw new TableError(
      `${v.name} isn't a vehicle. A cart, wagon, carriage or boat token has kind "vehicle" (or "boat"): add_token sets it from the name, or give kind with update_token.`
    )
  }
  return v
}

/** Moves as one step: a single move, or a group walking together. */
function stepFor(moves: { token: string; to: string }[]): Step {
  return moves.length === 1 ? { type: 'move', token: moves[0].token, to: moves[0].to } : { type: 'move_together', moves }
}

const overlaps = (a: Cell, an: number, b: Cell, bn: number): boolean => a.col < b.col + bn && b.col < a.col + an && a.row < b.row + bn && b.row < a.row + an

/** Free squares just off a vehicle for each token getting off, nearest to where it sits; dry land first off a boat. */
export function landingSpots(whole: Scene, vehicle: Token, leaving: Token[]): (string | null)[] {
  const scene = onFloor(whole, floorOf(vehicle))
  const g = new MoveGrid(scene)
  const v = parseCell(vehicle.cell)
  const vn = sizeSquares(vehicle.size as TokenSize)
  const gone = new Set(leaving.map((x) => x.id))
  const blockers = scene.tokens
    .filter((x) => !gone.has(x.id) && !isVehicle(x) && !x.spell && x.size !== 'tiny')
    .map((x) => ({ at: parseCell(x.cell), n: sizeSquares(x.size as TokenSize) }))
  const taken: { at: Cell; n: number }[] = []
  return leaving.map((tok) => {
    const n = sizeSquares(tok.size as TokenSize)
    const from = parseCell(tok.cell)
    const cand: { c: Cell; d: number }[] = []
    for (let r = v.row - n; r <= v.row + vn; r++)
      for (let c = v.col - n; c <= v.col + vn; c++) {
        const here = { col: c, row: r }
        if (overlaps(here, n, v, vn)) continue
        if (!g.fits(c, r, n, false)) continue
        if ([...blockers, ...taken].some((b) => overlaps(here, n, b.at, b.n))) continue
        let wet = false
        for (let dc = 0; dc < n; dc++) for (let dr = 0; dr < n; dr++) if (g.water[(r + dr) * g.cols + c + dc]) wet = true
        // Dry land first (stepping off a boat onto the bank); water only when there is no bank.
        cand.push({ c: here, d: Math.max(Math.abs(c - from.col), Math.abs(r - from.row)) + (wet ? 100 : 0) })
      }
    cand.sort((a, b) => a.d - b.d)
    const best = cand[0]
    if (!best || best.d >= 100) return null
    taken.push({ at: best.c, n })
    return formatCell(best.c)
  })
}

export function registerVehicleTools(server: McpServer, g: Guard): void {
  server.registerTool(
    'board_vehicle',
    {
      title: 'Get on a vehicle',
      description:
        'Put tokens aboard a vehicle (cart, wagon, carriage, punt, skiff, boat, barge, ship): each climbs on to a free place on the ' +
        "vehicle's squares (back first, the front last). Anyone aboard then moves with the vehicle: move the vehicle with move_token " +
        'or move_tokens and they ride along, keeping their places (they walk about on it with move_token, and step off with ' +
        'leave_vehicle or by moving off its squares). A token whose squares all lie on a vehicle is aboard it however it got there. ' +
        'Bring them next to it first. Room: a Large vehicle holds 4 Medium, Huge 9, Gargantuan 16; make it bigger with update_token size. ' +
        'When one of the player\'s tokens is aboard, the player can drag the vehicle themselves (they drive).',
      inputSchema: {
        vehicle: Ref.describe('The vehicle token (name or id)'),
        tokens: z.array(Ref).min(1).max(12).describe('Who gets on, in order')
      }
    },
    g(async (t: Table, a: { vehicle: string; tokens: string[] }) => {
      const scene = t.scene
      if (!scene) throw new TableError('No scene is loaded.')
      const v = vehicleOf(t, a.vehicle)
      const toks = a.tokens.map((r) => t.scenes.findToken(r))
      for (const x of toks) if (isVehicle(x)) throw new TableError(`${x.name} is a vehicle itself; it can't ride on ${v.name}.`)
      const already = toks.filter((x) => x.aboard === v.id)
      const getting = toks.filter((x) => x.aboard !== v.id)
      if (!getting.length) return text(`${already.map((x) => x.name).join(', ')} ${already.length === 1 ? 'is' : 'are'} already aboard ${v.name}.`)
      const seats = seatsAboard(v, ridersOf(scene.tokens, v.id), getting)
      const full = getting.filter((_, i) => !seats[i])
      if (full.length) {
        const now = ridersOf(scene.tokens, v.id)
        throw new TableError(
          `No room aboard ${v.name} (${v.size}: room for ${roomAboard(v)} Medium) for ${full.map((x) => x.name).join(', ')}.` +
            ` Aboard now: ${now.length ? now.map((x) => x.name).join(', ') : 'nobody'}. Make the vehicle bigger (update_token size) or leave someone behind.`
        )
      }
      const result = await playOne(t, stepFor(getting.map((x, i) => ({ token: x.id, to: seats[i]! }))))
      const after = t.scenes.current?.tokens ?? []
      const on = getting.filter((x) => after.find((y) => y.id === x.id)?.aboard === v.id)
      return text(`${result} Aboard ${v.name} now: ${ridersOf(after, v.id).map((x) => `${x.name} ${x.cell}`).join(', ') || 'nobody'}.${on.length < getting.length ? ' (Someone did not end on its squares, so is not aboard.)' : ''}`)
    })
  )

  server.registerTool(
    'leave_vehicle',
    {
      title: 'Get off a vehicle',
      description:
        'Tokens aboard a vehicle step off it: each to the nearest free square just off its side (dry land first when getting off a ' +
        'boat), or to the squares you give in to (one per token, in order). Leave out tokens to get everyone off. Once off, they no ' +
        'longer move with it.',
      inputSchema: {
        vehicle: Ref.describe('The vehicle token (name or id)'),
        tokens: z.array(Ref).max(12).optional().describe('Who gets off (default: everyone aboard)'),
        to: z.array(z.string().min(2)).max(12).optional().describe('Where each one goes, in the same order (default: next to the vehicle)')
      }
    },
    g(async (t: Table, a: { vehicle: string; tokens?: string[]; to?: string[] }) => {
      const scene = t.scene
      if (!scene) throw new TableError('No scene is loaded.')
      const v = vehicleOf(t, a.vehicle)
      const aboard = ridersOf(scene.tokens, v.id)
      const toks = a.tokens?.length ? a.tokens.map((r) => t.scenes.findToken(r)) : aboard
      if (!toks.length) return text(`Nobody is aboard ${v.name}.`)
      const off = toks.filter((x) => x.aboard !== v.id)
      if (off.length) throw new TableError(`${off.map((x) => x.name).join(', ')} ${off.length === 1 ? "isn't" : "aren't"} aboard ${v.name}. Aboard: ${aboard.map((x) => x.name).join(', ') || 'nobody'}.`)
      if (a.to && a.to.length !== toks.length) throw new TableError(`Give one square in to for each token getting off (${toks.length}), or leave to out.`)
      const spots = a.to?.map((c) => c.trim().toUpperCase()) ?? landingSpots(scene, v, toks)
      const stuck = toks.filter((_, i) => !spots[i])
      if (stuck.length) {
        throw new TableError(
          `No free ${vehicleKind(v) === 'boat' ? 'dry ' : ''}square next to ${v.name} for ${stuck.map((x) => x.name).join(', ')}.` +
            ` Bring it alongside${vehicleKind(v) === 'boat' ? ' the bank' : ''} first, or say where each goes with to.`
        )
      }
      const result = await playOne(t, stepFor(toks.map((x, i) => ({ token: x.id, to: spots[i]! }))))
      const left = ridersOf(t.scenes.current?.tokens ?? [], v.id)
      return text(`${result} Still aboard ${v.name}: ${left.map((x) => x.name).join(', ') || 'nobody'}.`)
    })
  )
}
