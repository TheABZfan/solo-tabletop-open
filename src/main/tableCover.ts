import { COVER_TEXT, coverFrom, cuts, moreCover, sceneSlabs, sceneWalls, spaceWalls, standingHeight, type CoverLevel, type Slab, type Space, type Wall } from '../shared/cover'
import { legFeet, type TokenSize } from '../shared/geometry'
import { floorHeight, floorName, floorOf, floorOfArea, levelsOf, onFloor } from '../shared/floors'
import { isGlass, isOpen, type Way } from '../shared/openings'
import { parseCell } from '../shared/grid'
import type { Scene, Token } from '../shared/scene'
import { feetToSquares } from '../shared/sight'
import { footprint } from '../shared/geometry'
import { tokenInAura, tokenWhollyInAura } from '../shared/auras'
import { sensesPast } from './attackSkills'
import { coverSkillNote } from './coverSkills'
import { TableError } from './jsonStore'
import { tokenCentre } from './fog'
import { FloorLines } from './floorSight'
import { isSquare, squareRef } from './floorRefs'
import { auraPlace, sceneAuras } from './tableAuras'
import type { Table } from './table'

// Line of sight and cover between creatures, for the GM: what a creature can see and target.

export interface Spot extends Space {
  /** The token, or null for a bare square. */
  token: Token | null
  label: string
  /** The floor of the map (0: the ground floor). */
  floor: number
}

export interface SightLine {
  from: Spot
  to: Spot
  cover: CoverLevel
  /** Creatures that give the target half cover. */
  behind: string[]
  /** Feet between the nearest squares. */
  feet: number
  /** Why the attacker can't see the target although a line reaches it (darkness, fog cloud). */
  unseen?: string
  /** What that means for an attack in this game. */
  unseenHow?: string
  /** Total cover, but only from glass: it is seen through a shut window. */
  glass?: boolean
}

/** A token (name or id) or a square (a plain one is on floor `from`). */
export function spotOf(t: Table, ref: string, from = 0): Spot {
  const scene = t.scene
  if (!scene) throw new TableError('No scene is loaded.')
  const key = ref.trim()
  const tok = scene.tokens.find((x) => x.id.toLowerCase() === key.toLowerCase() || x.name.toLowerCase() === key.toLowerCase())
  if (tok) return tokenSpot(tok)
  if (isSquare(key)) {
    const q = squareRef(scene, key, from)
    return { cell: q.cell, size: 'medium', token: null, label: q.ref, floor: q.floor }
  }
  return tokenSpot(t.scenes.findToken(key))
}

export const tokenSpot = (tok: Token): Spot => ({ cell: tok.cell, size: tok.size, token: tok, label: tok.name, floor: floorOf(tok) })

/** What sight depends on in a scene, worked out once and shared by many checks. */
export interface SightContext {
  scene: Scene
  walls: Wall[]
  /** What stops the eye, when some of the windows are shut glass. */
  eyes?: Wall[]
  slabs: Slab[]
  /** The light on each floor. */
  light: (level: number) => 'bright' | 'dim' | 'dark'
  /** On a dark floor: does a light reach this point? */
  lit: (level: number, x: number, y: number) => boolean
}

export function sightContext(scene: Scene): SightContext {
  const light = (level: number): 'bright' | 'dim' | 'dark' => onFloor(scene, level).fog?.light ?? 'bright'
  let lines: FloorLines | null = null
  return {
    scene,
    walls: sceneWalls(scene),
    ...(levelsOf(scene).some((l) => onFloor(scene, l).map.some((s) => isGlass(s as Way) && !isOpen(s as Way))) ? { eyes: sceneWalls(scene, 'see') } : {}),
    slabs: sceneSlabs(scene),
    light,
    lit: (level, x, y) => (lines ??= new FloorLines(scene)).lit(level, { x, y })
  }
}

/** Feet between two creatures, however the walls stand. */
export function feetBetween(t: Table, a: Token, b: Token): number {
  const scene = t.scene!
  const z = (x: Token): number => floorHeight(scene, floorOf(x)) + standingHeight(onFloor(scene, floorOf(x)), { cell: x.cell, size: x.size, elevation: x.elevation })
  return nearestFeet(t, { cell: a.cell, size: a.size, z: z(a) }, { cell: b.cell, size: b.size, z: z(b) })
}

/** Is it within this reach? 2e: a reach of 10 feet also takes in the second square on the diagonal, though that measures 15. */
export function inReach(t: Table, a: Token, b: Token, reach: number): boolean {
  const feet = feetBetween(t, a, b)
  if (feet <= reach) return true
  if (t.family() !== 'pf2e' || reach !== 10 || feet > 15) return false
  return footprint(parseCell(a.cell), a.size as TokenSize).some((p) => footprint(parseCell(b.cell), b.size as TokenSize).some((q) => Math.abs(p.col - q.col) === 2 && Math.abs(p.row - q.row) === 2))
}

function nearestFeet(t: Table, a: Space, b: Space): number {
  const feet = t.scene?.grid.feet || 5
  // Up and down counts too: the longer of the two (with 5-10-5, half of the shorter on top).
  const up = Math.abs((a.z ?? 0) - (b.z ?? 0))
  let best = Infinity
  for (const p of footprint(parseCell(a.cell), a.size as TokenSize))
    for (const q of footprint(parseCell(b.cell), b.size as TokenSize)) best = Math.min(best, legFeet(p, q, t.rule, feet).feet)
  return Math.max(best, up) + (t.rule === '5-10-5' ? Math.floor(Math.min(best, up) / 2 / feet) * feet : 0)
}

/** In the dark: does light or the viewer's darkvision reach any part of the target? */
function seenInDark(ctx: SightContext, from: Spot, to: Spot): boolean {
  const feet = ctx.scene.grid.feet || 5
  const dv = feetToSquares(from.token?.vision?.darkvision ?? 0, feet)
  const eye = tokenCentre(from)
  const up = ((from.z ?? 0) - (to.z ?? 0)) / feet
  for (const q of footprint(parseCell(to.cell), to.size as TokenSize)) {
    for (const [dx, dy] of [
      [0.5, 0.5],
      [0.15, 0.15],
      [0.85, 0.15],
      [0.15, 0.85],
      [0.85, 0.85]
    ]) {
      const x = q.col + dx
      const y = q.row + dy
      if (dv > 0 && Math.hypot(x - eye.x, y - eye.y, up) <= dv + 0.5) return true
      if (ctx.lit(to.floor, x, y)) return true
    }
  }
  return false
}

/** Heavily obscuring auras (Darkness, Fog Cloud) between them. */
function obscured(ctx: SightContext, from: Spot, to: Spot): string | undefined {
  for (const a of sceneAuras(ctx.scene)) {
    if (!a.obscures) continue
    const p = auraPlace(ctx.scene, a)
    if (!p) continue
    const level = floorOfArea(ctx.scene, a)
    const fromIn = from.floor === level && tokenInAura(p.geo, from)
    if (to.floor === level && tokenWhollyInAura(p.geo, to) && !fromIn) return `it is inside ${a.name} (heavily obscured)`
    if (fromIn && !(to.floor === level && tokenInAura(p.geo, to))) return `${from.label} is inside ${a.name} and can't see out`
  }
  return undefined
}

/** Cover, distance and whether it can be seen, from one creature (or square) to another. */
/** Attacking what you can't see: 5e's disadvantage, 2e's flat check against a hidden creature. */
const unseenHow = (t: Table): string => (t.family() === 'pf2e' ? 'a DC 11 flat check, or the attack misses' : 'disadvantage')

export function sightLine(t: Table, from0: Spot, to0: Spot, ctx: SightContext = sightContext(t.scene!)): SightLine {
  // How high each stands: raised ground (a tower top) plus its own elevation (flying).
  const height = (level: number, x: Parameters<typeof standingHeight>[1]): number => floorHeight(ctx.scene, level) + standingHeight(onFloor(ctx.scene, level), x)
  const up = (sp: Spot): Spot => ({ ...sp, z: height(sp.floor, { cell: sp.cell, size: sp.size, elevation: sp.token?.elevation }) })
  const from = up(from0)
  const to = up(to0)
  let cover = coverFrom(ctx.walls, from, to, ctx.slabs)
  const behind: string[] = []
  if (cover === 'none' || cover === 'half') {
    // Other creatures in the way give half cover (never more).
    const others = ctx.scene.tokens.filter((x) => x.id !== from.token?.id && x.id !== to.token?.id && x.size !== 'tiny')
    if (others.length) {
      const segs = others.map((x) => ({ tok: x, segs: spaceWalls({ ...x, z: height(floorOf(x), x) }) }))
      const withThem = coverFrom([...ctx.walls, ...segs.flatMap((s) => s.segs)], from, to, ctx.slabs)
      if (withThem !== 'none' && cover === 'none') {
        cover = moreCover(cover, 'half')
        const a = tokenCentre(from)
        const b = tokenCentre(to)
        for (const s of segs) if (s.segs.some((g) => cuts(a, b, g))) behind.push(s.tok.name)
        if (!behind.length) behind.push('another creature')
      }
    }
  }
  const line: SightLine = { from, to, cover, behind, feet: nearestFeet(t, from, to) }
  if (cover === 'total' && ctx.eyes && coverFrom(ctx.eyes, from, to, ctx.slabs) !== 'total') line.glass = true
  if (cover !== 'total') {
    const fog = obscured(ctx, from, to)
    const why = fog
      ? sensesPast(t, from.token, line.feet, 'fog') ? undefined : fog
      : ctx.light(to.floor) === 'dark' && !seenInDark(ctx, from, to) && !sensesPast(t, from.token, line.feet, 'dark') ? 'it is in darkness, with no light on it and no darkvision reaching it' : undefined
    if (why) {
      line.unseen = why
      line.unseenHow = unseenHow(t)
    }
  }
  return line
}

export function lineText(l: SightLine): string {
  const cover = `${COVER_TEXT[l.cover]}${l.behind.length ? ` behind ${l.behind.join(', ')}` : ''}`
  const unseen = l.unseen ? `; can't see it: ${l.unseen} (attacks: ${l.unseenHow}; it must guess the square)` : ''
  const glass = l.glass ? '; seen through a shut glass window, which has to be opened or broken first' : ''
  return `${l.from.label} → ${l.to.label}: ${cover}, ${l.feet} ft${glass}${unseen}.`
}

/**
 * For an attack or a targeted effect: refuse when the target has total cover. Returns the line
 * (with cover and sight notes) otherwise.
 */
export function checkTarget(t: Table, fromRef: string, toRef: string, ignore = false): SightLine | null {
  if (!t.scene) return null
  const from = spotOf(t, fromRef)
  const to = spotOf(t, toRef, from.floor)
  if (from.token && to.token && from.token.id === to.token.id) return null
  const l = sightLine(t, from, to)
  if (l.cover === 'total' && !ignore) {
    throw new TableError(
      `${from.label} can't target ${to.label}: total cover. ${l.glass ? 'A shut glass window is in the way (open or break it with set_door), and ' : ''}${from.floor === to.floor ? (l.glass ? 'walls' : 'Walls') : l.glass ? 'walls or the floor between them' : 'Walls or the floor between them'} block every ${l.glass ? 'other ' : ''}line from ${from.label}'s space (${from.cell}) to ` +
        `${to.label}'s (${to.cell}). Move ${from.label} first, pick a target it can see (check_sight), or use an effect that ` +
        `reaches round cover. Only if a rule really lets it ignore total cover, pass ignore_cover: true.`
    )
  }
  return l
}

/** A short note for a roll or an effect: cover and sight, or nothing when the shot is clear. `past`: what ignores the cover. */
export function targetNote(l: SightLine | null, past: string | null = null, extra = ''): string {
  if (!l) return ''
  const bits: string[] = []
  if (l.cover !== 'none' && l.cover !== 'total') {
    const behind = l.behind.length ? ` behind ${l.behind.join(', ')}` : ''
    if (past) bits.push(`${l.to.label} has ${l.cover === 'half' ? 'half' : 'three-quarters'} cover${behind}, which doesn't count: ${past} ignores it`)
    else bits.push(`${l.to.label} has ${COVER_TEXT[l.cover]}${behind}${extra ? `; ${extra}` : ''}`)
  }
  if (l.cover === 'total') bits.push(`${l.to.label} has total cover (ignore_cover was given)`)
  if (l.unseen) bits.push(`${l.from.label} can't see ${l.to.label}: ${l.unseen}. Attacks: ${l.unseenHow}`)
  return bits.length ? ` [Sight: ${bits.join('; ')}.]` : ` [Sight: clear line, ${l.feet} ft.]`
}

/** What a creature can see and target from where it stands: for the start of its turn and check_sight. */
export function sightReport(t: Table, tok: Token, targets?: Token[]): string {
  const scene = t.scene
  if (!scene) return ''
  const ctx = sightContext(scene)
  const from = tokenSpot(tok)
  const others = (targets ?? scene.tokens).filter((x) => x.id !== tok.id)
  if (!others.length) return ''
  const clear: string[] = []
  const dark: string[] = []
  const blocked: string[] = []
  for (const o of others) {
    const l = sightLine(t, from, tokenSpot(o), ctx)
    const name = `${o.name}${o.hidden ? ' (hidden)' : ''}${floorOf(o) === from.floor ? '' : ` on ${floorName(scene, floorOf(o))}`}`
    if (l.cover === 'total') blocked.push(l.glass ? `${name} (seen through a shut window)` : name)
    else if (l.unseen) dark.push(`${name} (${l.cover === 'none' ? '' : `${l.cover} cover, `}${l.feet} ft: ${l.unseen})`)
    else clear.push(`${name} (${l.cover === 'none' ? 'clear' : `${l.cover} cover${l.behind.length ? ` behind ${l.behind.join(', ')}` : ''}`}, ${l.feet} ft)`)
  }
  const lines = [`Sight from ${tok.name} at ${tok.cell}:`]
  if (clear.length) lines.push(`- Can see and target: ${clear.join('; ')}.`)
  if (dark.length) lines.push(`- In line but can't see (attacks: ${unseenHow(t)}; it must guess the square): ${dark.join('; ')}.`)
  const skill = coverSkillNote(t, tok)
  if (skill) lines.push(`- ${skill}`)
  if (blocked.length) lines.push(`- Total cover, can't be seen or targeted: ${blocked.join(', ')}.`)
  return lines.join('\n')
}
