import { z } from 'zod'
import {
  AURA_LOOKS,
  AURA_PRESETS,
  AURA_SHAPES,
  AuraSchema,
  LOOK_COLORS,
  auraGeometry,
  auraIdFrom,
  auraSquares,
  facingToward,
  pointInAura,
  tokenInAura,
  tokenWhollyInAura,
  type Aura,
  type AuraGeometry,
  type AuraView
} from '../shared/auras'
import { floorCell, floorField, floorOf, floorOfArea, onFloor } from '../shared/floors'
import { isSquare, squareRef } from './floorRefs'
import { formatCell, parseCell } from '../shared/grid'
import { wallReach } from '../shared/blast'
import { footprint, type TokenSize } from '../shared/geometry'
import type { Combat } from '../shared/combat'
import type { Scene, Token } from '../shared/scene'
import { TableError } from './jsonStore'
import { squareSeen, tokenCentre, type SightNow } from './fog'
import type { Table } from './table'
import type { StepOutcome } from './stage'

// Auras and zones for the Table: adding, moving, ending, timing, concentration, and who is inside.

const Ref = z.string().min(1).max(80)

/** What the GM gives add_aura (and the aura step). */
export const AuraAddShape = {
  preset: z.string().max(60).optional().describe(`A ready-made aura: ${Object.keys(AURA_PRESETS).join(', ')}. Any field below overrides it`),
  name: z.string().max(60).optional().describe('Shown on the map, e.g. "Spirit Guardians"'),
  id: z.string().max(64).optional().describe('Default: made from the name'),
  on: Ref.optional().describe('Follow this token (name or id): it moves with the token'),
  at: Ref.optional().describe('Or sit centred on this square, e.g. "F7" (or on a token\'s square, staying put)'),
  shape: z.enum(AURA_SHAPES).optional().describe('circle (default), square, cone or line'),
  size: z.number().min(1).max(1000).optional().describe('Feet. circle: radius (from the token\'s edge when on a token); square: side; cone/line: length'),
  width: z.number().min(1).max(200).optional().describe('line: width in feet (default 5)'),
  toward: Ref.optional().describe('cone/line: the square or token it points at'),
  facing: z.number().min(-360).max(720).optional().describe('cone/line: or a direction in degrees (0 east, 90 south, 180 west, 270 north)'),
  look: z.enum(AURA_LOOKS).optional().describe(`How it looks: ${AURA_LOOKS.join(', ')}`),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  color2: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  strength: z.number().min(0.2).max(1).optional().describe('0.2 faint to 1 strong (default 0.7)'),
  caster: Ref.optional().describe('Who made it (token). Default: the token it follows'),
  concentration: z.boolean().optional().describe('Ends by itself when the caster stops concentrating (caster needs a linked sheet)'),
  rounds: z.number().int().min(0).max(100000).optional().describe('Duration in rounds (1 minute = 10). Counts down at the start of the caster\'s turn'),
  auto_end: z.boolean().optional().describe('End by itself when the rounds run out (default: remind you instead)'),
  hidden: z.boolean().optional().describe('Only you know it is there (a trap, an unseen zone)'),
  light_bright: z.number().min(0).max(1000).optional().describe('It gives bright light this far (feet)'),
  light_dim: z.number().min(0).max(1000).optional().describe('...and dim light this much further'),
  obscures: z.boolean().optional().describe('Heavily obscured (Darkness, Fog Cloud): the player can\'t see creatures inside unless their own token is in it'),
  tag: z.boolean().optional().describe('Show the name tag on the map (default true)'),
  note: z.string().max(400).optional().describe('Your notes: what it does, save, damage (never shown to the player)')
}
export const AuraAddSchema = z.object(AuraAddShape)
export type AuraAdd = z.infer<typeof AuraAddSchema>

export const AuraMoveShape = {
  id: Ref.describe('The aura id or name'),
  to: Ref.optional().describe('A square to move it to, or a token to attach it to'),
  follow: z.boolean().optional().describe('With to = a token: attach it so it follows that token (default: just move it there)'),
  toward: Ref.optional().describe('cone/line: point it at this square or token'),
  facing: z.number().min(-360).max(720).optional().describe('cone/line: or a direction in degrees')
}
export const AuraMoveSchema = z.object(AuraMoveShape)
export type AuraMove = z.infer<typeof AuraMoveSchema>

export const AuraUpdateShape = {
  id: Ref.describe('The aura id or name'),
  name: z.string().max(60).optional(),
  size: z.number().min(1).max(1000).optional(),
  width: z.number().min(1).max(200).optional(),
  look: z.enum(AURA_LOOKS).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  color2: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  strength: z.number().min(0.2).max(1).optional(),
  rounds: z.number().int().min(0).max(100000).nullable().optional().describe('null: no duration'),
  auto_end: z.boolean().optional(),
  concentration: z.boolean().optional(),
  hidden: z.boolean().optional(),
  obscures: z.boolean().optional(),
  tag: z.boolean().optional(),
  light_bright: z.number().min(0).max(1000).optional(),
  light_dim: z.number().min(0).max(1000).optional(),
  note: z.string().max(400).optional()
}
export const AuraUpdateSchema = z.object(AuraUpdateShape)
export type AuraUpdate = z.infer<typeof AuraUpdateSchema>

const CELL_RE = /^[A-Za-z]{1,3}[0-9]{1,3}$/

export function sceneAuras(scene: Scene | null): Aura[] {
  return scene?.auras ?? []
}

function findToken(scene: Scene, ref: string): Token | undefined {
  const k = ref.trim().toLowerCase()
  return scene.tokens.find((t) => t.id.toLowerCase() === k) ?? scene.tokens.find((t) => t.name.toLowerCase() === k)
}

/** Find an aura by id or name. */
export function findAura(scene: Scene | null, ref: string): Aura {
  const list = sceneAuras(scene)
  const k = ref.trim().toLowerCase()
  const a = list.find((x) => x.id.toLowerCase() === k) ?? list.find((x) => x.name.toLowerCase() === k)
  if (!a) throw new TableError(`There is no aura "${ref}". Auras here: ${list.map((x) => `${x.name} (id ${x.id})`).join(', ') || 'none'}.`)
  return a
}

/** A square ("F7") or a token's square, as a cell string and a point. */
function placeOf(scene: Scene, ref: string, from = 0): { cell: string; floor: number; point: { x: number; y: number }; token?: Token } {
  const tok = findToken(scene, ref)
  if (tok) return { cell: tok.cell, floor: floorOf(tok), point: tokenCentre(tok), token: tok }
  if (!isSquare(ref)) throw new TableError(`"${ref}" is neither a square nor a token on this map.`)
  return squareRef(scene, ref, from)
}

/** Where an aura is now (null when the token it follows is gone). `positions` moves tokens for the calculation. */
export function auraPlace(scene: Scene, a: Aura, positions?: Map<string, string>): { geo: AuraGeometry; follows?: Token } | null {
  const feet = scene.grid.feet || 5
  if (a.token) {
    const tok = scene.tokens.find((t) => t.id === a.token)
    if (!tok) return null
    const cell = positions?.get(tok.id) ?? tok.cell
    return { geo: auraGeometry(a, tokenCentre({ cell, size: tok.size }), tok.size as TokenSize, feet), follows: tok }
  }
  if (!a.cell) return null
  try {
    const c = parseCell(a.cell)
    return { geo: auraGeometry(a, { x: c.col + 0.5, y: c.row + 0.5 }, null, feet) }
  } catch {
    return null
  }
}

/** Who is inside each aura (not counting the token it follows, nor anyone a wall shields from where it starts). */
export function insideNow(scene: Scene, positions?: Map<string, string>): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>()
  for (const a of sceneAuras(scene)) {
    const p = auraPlace(scene, a, positions)
    const set = new Set<string>()
    const level = floorOfArea(scene, a)
    const near = p ? scene.tokens.filter((t) => t.id !== a.token && floorOf(t) === level && tokenInAura(p.geo, { cell: positions?.get(t.id) ?? t.cell, size: t.size })) : []
    // The walls are worked out only when somebody is close enough to be inside.
    const reach = p && near.length ? wallReach([{ x: p.geo.x, y: p.geo.y }], p.geo.reach + p.geo.start + p.geo.width + 1, onFloor(scene, level)) : undefined
    for (const t of near) {
      const cells = footprint(parseCell(positions?.get(t.id) ?? t.cell), t.size as TokenSize)
      if (!reach || cells.some((c) => pointInAura(p!.geo, c.col + 0.5, c.row + 0.5) && reach.reaches(c))) set.add(t.id)
    }
    out.set(a.id, set)
  }
  return out
}

const nameOf = (scene: Scene, id: string | undefined): string | undefined => (id ? scene.tokens.find((t) => t.id === id)?.name : undefined)

function auraTitle(scene: Scene, a: Aura): string {
  const owner = nameOf(scene, a.caster ?? a.token)
  return `${a.name}${owner ? ` (${owner}'s)` : ''}`
}

/** Lines for the GM: who entered or left which aura between two snapshots. */
export function insideChanges(scene: Scene, before: Map<string, Set<string>>, after: Map<string, Set<string>>): string[] {
  const lines: string[] = []
  for (const a of sceneAuras(scene)) {
    const b = before.get(a.id) ?? new Set<string>()
    const n = after.get(a.id) ?? new Set<string>()
    const came = [...n].filter((x) => !b.has(x)).map((x) => nameOf(scene, x) ?? x)
    const went = [...b].filter((x) => !n.has(x)).map((x) => nameOf(scene, x) ?? x)
    if (came.length) lines.push(`Now inside ${auraTitle(scene, a)}: ${came.join(', ')}.`)
    if (went.length) lines.push(`No longer inside ${auraTitle(scene, a)}: ${went.join(', ')}.`)
  }
  return lines
}

/** Lines for the GM about every aura: where, who is inside, time left. */
export function describeAuras(t: Table): string {
  const scene = t.scene
  if (!scene) return 'No scene is loaded.'
  const list = sceneAuras(scene)
  if (!list.length) return 'No auras or zones on this map.'
  const inside = insideNow(scene)
  return list
    .map((a) => {
      const p = auraPlace(scene, a)
      const where = a.token ? `follows ${nameOf(scene, a.token) ?? `a token that is gone (${a.token})`}` : `at ${floorCell(a.cell!, a.floor)}`
      const who = [...(inside.get(a.id) ?? [])].map((x) => nameOf(scene, x) ?? x)
      const bits = [
        `${a.name} (id ${a.id}): ${a.shape} ${a.size} ft, ${a.look}, ${where}`,
        a.caster && a.caster !== a.token ? `caster ${nameOf(scene, a.caster) ?? a.caster}` : '',
        a.concentration ? 'concentration' : '',
        a.rounds !== undefined ? `${a.rounds} round${a.rounds === 1 ? '' : 's'} left${a.autoEnd ? ' (ends by itself)' : ''}` : '',
        a.hidden ? 'hidden from the player' : '',
        a.obscures ? 'heavily obscured' : '',
        a.light ? `light ${a.light.bright}/${a.light.dim} ft` : '',
        p ? `inside: ${who.join(', ') || 'nobody'}` : 'not on the map',
        a.note ? `note: ${a.note}` : ''
      ].filter(Boolean)
      return bits.join('; ') + '.'
    })
    .join('\n')
}

/** The auras the window may see. */
export function auraViews(t: Table, now: SightNow | null): AuraView[] {
  const scene = t.scene
  if (!scene) return []
  const feet = scene.grid.feet || 5
  const out: AuraView[] = []
  for (const a of sceneAuras(scene)) {
    if (a.hidden) continue
    const p = auraPlace(scene, a)
    if (!p) continue
    if (p.follows && !t.canSee(p.follows, now)) continue
    if (!p.follows && now && !auraSquares(p.geo, scene.grid).some((c) => squareSeen(now, scene.grid, c, floorOf(a)))) continue
    const level = floorOfArea(scene, a)
    if (level && !t.knowsFloor(level)) continue
    const [c1, c2] = LOOK_COLORS[a.look] ?? LOOK_COLORS.glow
    const caster = a.caster ? scene.tokens.find((x) => x.id === a.caster) : p.follows
    const v: AuraView = {
      id: a.id,
      name: a.name,
      x: p.geo.x,
      y: p.geo.y,
      shape: p.geo.shape,
      reach: p.geo.reach,
      width: p.geo.width,
      facing: p.geo.facing,
      start: p.geo.start,
      look: a.look,
      color: a.color ?? c1,
      color2: a.color2 ?? c2,
      strength: a.strength ?? 0.7,
      obscures: !!a.obscures,
      tag: a.tag ?? true
    }
    if (a.token) v.token = a.token
    if (level) v.floor = level
    if (caster && t.canSee(caster, now)) v.caster = caster.name
    if (a.rounds !== undefined) v.rounds = a.rounds
    if (a.concentration) v.concentration = true
    if (a.light) v.light = { bright: a.light.bright / feet, dim: (a.light.bright + a.light.dim) / feet }
    out.push(v)
  }
  return out
}

/** A creature wholly inside an obscuring aura that no player token shares is hidden from the player. */
export function obscuredFromPlayer(t: Table, tok: Token): boolean {
  const scene = t.scene
  if (!scene || tok.owner === 'player') return false
  for (const a of sceneAuras(scene)) {
    if (!a.obscures) continue
    const p = auraPlace(scene, a)
    const level = floorOfArea(scene, a)
    if (!p || floorOf(tok) !== level || !tokenWhollyInAura(p.geo, tok)) continue
    const shared = scene.tokens.some((x) => x.owner === 'player' && !x.hidden && floorOf(x) === level && tokenInAura(p.geo, x))
    if (!shared) return true
  }
  return false
}

async function writeAuras(t: Table, fn: (list: Aura[], scene: Scene) => Aura[]): Promise<Scene> {
  return t.scenes.setMap((s) => ({ auras: fn([...(s.auras ?? [])], s) }))
}

/** Build an aura from what the GM gave (and a preset). */
export function buildAura(scene: Scene, a: AuraAdd): Aura {
  const preset = a.preset ? AURA_PRESETS[a.preset.trim().toLowerCase()] : undefined
  if (a.preset && !preset) throw new TableError(`There is no aura preset "${a.preset}". Presets: ${Object.keys(AURA_PRESETS).join(', ')}.`)
  if (!a.on && !a.at) throw new TableError('Say where it goes: on (a token it follows) or at (a square).')
  if (a.on && a.at) throw new TableError('Give on (follow a token) or at (a square), not both.')
  const name = a.name ?? preset?.name
  if (!name) throw new TableError('Give the aura a name (or use a preset).')
  const taken = new Set(sceneAuras(scene).map((x) => x.id.toLowerCase()))
  const id = (a.id ?? auraIdFrom(name, taken)).toLowerCase()
  if (taken.has(id)) throw new TableError(`An aura with id "${id}" is already on this map. End it first, or pick another id.`)
  let token: string | undefined
  let cell: string | undefined
  let floor = 0
  let centre: { x: number; y: number }
  if (a.on) {
    const tok = findToken(scene, a.on)
    if (!tok) throw new TableError(`There is no token "${a.on}" on this map.`)
    token = tok.id
    floor = floorOf(tok)
    centre = tokenCentre(tok)
  } else {
    const p = placeOf(scene, a.at!, floorOf(a.caster ? findToken(scene, a.caster) : undefined))
    floor = p.floor
    cell = p.token ? formatCell({ col: Math.floor(p.point.x), row: Math.floor(p.point.y) }) : p.cell
    centre = p.point
  }
  const casterTok = a.caster ? findToken(scene, a.caster) : token ? scene.tokens.find((x) => x.id === token) : undefined
  if (a.caster && !casterTok) throw new TableError(`There is no token "${a.caster}" on this map.`)
  let facing = a.facing ?? preset?.facing
  if (a.toward) facing = facingToward(centre, placeOf(scene, a.toward, floor).point)
  const light =
    a.light_bright !== undefined || a.light_dim !== undefined ? { bright: a.light_bright ?? 0, dim: a.light_dim ?? 0 } : preset?.light
  const merged = {
    id,
    name,
    token,
    cell,
    floor: cell && floor ? floor : undefined,
    shape: a.shape ?? preset?.shape ?? 'circle',
    size: a.size ?? preset?.size,
    width: a.width ?? preset?.width,
    facing,
    look: a.look ?? preset?.look ?? 'glow',
    color: a.color ?? preset?.color,
    color2: a.color2 ?? preset?.color2,
    strength: a.strength ?? preset?.strength,
    caster: casterTok?.id,
    concentration: a.concentration ?? preset?.concentration,
    rounds: a.rounds ?? preset?.rounds,
    autoEnd: a.auto_end ?? preset?.autoEnd,
    hidden: a.hidden,
    light,
    obscures: a.obscures ?? preset?.obscures,
    tag: a.tag ?? preset?.tag,
    note: a.note ?? preset?.note
  }
  if (merged.size === undefined) throw new TableError('Give a size in feet (radius for a circle, side for a square, length for a cone or line).')
  const clean = Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== undefined))
  const r = AuraSchema.safeParse(clean)
  if (!r.success) throw new TableError(r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '))
  return r.data
}

/** Concentration: remember which spell the caster was concentrating on. */
function withConcentration(t: Table, scene: Scene, a: Aura): { aura: Aura; warn: string } {
  if (!a.concentration) return { aura: a, warn: '' }
  const caster = a.caster ? scene.tokens.find((x) => x.id === a.caster) : undefined
  const sheet = caster ? t.linkedSheet(caster) : undefined
  if (!sheet) return { aura: a, warn: ' Concentration can\'t be followed (the caster has no linked sheet): end it yourself when it drops.' }
  if (!sheet.concentration) return { aura: a, warn: ` ${sheet.name} isn't concentrating on anything yet: cast the spell from the sheet (spend with spell) so the aura ends when concentration drops.` }
  return { aura: { ...a, concentrationOn: sheet.concentration }, warn: '' }
}

const auraCueMs = 700

/** add_aura as a stage step. */
export async function addAuraStep(t: Table, a: AuraAdd, opts: { managed?: boolean } = {}): Promise<StepOutcome<string>> {
  const scene0 = t.scene
  if (!scene0) throw new TableError('No scene is loaded.')
  let built = buildAura(scene0, a)
  // A status looks after its aura's time and concentration.
  if (opts.managed) built = { ...built, rounds: undefined, autoEnd: undefined, concentration: undefined }
  const { aura, warn } = withConcentration(t, scene0, built)
  const before = insideNow(scene0)
  const scene = await writeAuras(t, (list) => [...list, aura])
  const after = insideNow(scene)
  const who = [...(after.get(aura.id) ?? [])].map((x) => nameOf(scene, x) ?? x)
  const where = aura.token ? `on ${nameOf(scene, aura.token)}` : `at ${aura.cell}`
  const changes = insideChanges(scene, new Map([...before].filter(([k]) => k !== aura.id)), new Map([...after].filter(([k]) => k !== aura.id)))
  const gm = `Added ${aura.name} (id ${aura.id}, ${aura.shape} ${aura.size} ft) ${where}. Inside: ${who.join(', ') || 'nobody'}.${warn}${changes.length ? ` ${changes.join(' ')}` : ''}`
  if (aura.hidden) return { result: `${gm} Hidden from the player.`, secret: true }
  const follows = aura.token ? scene.tokens.find((x) => x.id === aura.token) : undefined
  if (follows && !t.canSee(follows)) return { result: `${gm} The player can't see it.`, secret: true }
  const owner = nameOf(scene, aura.caster ?? aura.token)
  const text = aura.token ? `${aura.name} surrounds ${nameOf(scene, aura.token)}.` : `${owner ? `${owner}'s ` : ''}${aura.name} appears at ${aura.cell}.`
  return { result: gm, log: { kind: 'effect', text }, cue: { kind: 'aura', ms: auraCueMs } }
}

/** move_aura as a stage step. */
export async function moveAuraStep(t: Table, m: AuraMove): Promise<StepOutcome<string>> {
  const scene0 = t.scene
  if (!scene0) throw new TableError('No scene is loaded.')
  const a = findAura(scene0, m.id)
  if (!m.to && !m.toward && m.facing === undefined) throw new TableError('Say where: to (a square or token), toward or facing.')
  const before = insideNow(scene0)
  let next: Aura = { ...a }
  if (m.to) {
    const p = placeOf(scene0, m.to, floorOfArea(scene0, a))
    if (p.token && m.follow) next = { ...next, token: p.token.id, cell: undefined, floor: undefined }
    else next = { ...next, token: undefined, ...floorField(p.floor), cell: p.token ? formatCell({ col: Math.floor(p.point.x), row: Math.floor(p.point.y) }) : p.cell }
  }
  const place = auraPlace(scene0, next)
  if (m.toward && place) next.facing = facingToward(place.geo, placeOf(scene0, m.toward).point)
  else if (m.facing !== undefined) next.facing = m.facing
  const clean = AuraSchema.parse(Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)))
  const scene = await writeAuras(t, (list) => list.map((x) => (x.id === a.id ? clean : x)))
  const after = insideNow(scene)
  const changes = insideChanges(scene, before, after)
  const where = clean.token ? `onto ${nameOf(scene, clean.token)} (it follows them now)` : `to ${clean.cell}`
  const gm = `Moved ${a.name} ${m.to ? where : 'round'}${m.toward || m.facing !== undefined ? `, facing ${clean.facing}°` : ''}.${changes.length ? ` ${changes.join(' ')}` : ''}`
  if (a.hidden) return { result: gm, secret: true }
  return { result: gm, log: { kind: 'effect', text: `${a.name} moves${clean.cell ? ` to ${clean.cell}` : ''}.` }, cue: { kind: 'aura', ms: 900 } }
}

/** update_aura (no animation beyond the change itself). */
export async function updateAuraStep(t: Table, u: AuraUpdate): Promise<StepOutcome<string>> {
  const scene0 = t.scene
  if (!scene0) throw new TableError('No scene is loaded.')
  const a = findAura(scene0, u.id)
  const patch: Partial<Aura> = {}
  const keys = ['name', 'size', 'width', 'look', 'color', 'color2', 'strength', 'hidden', 'obscures', 'tag', 'note', 'concentration'] as const
  for (const k of keys) if (u[k] !== undefined) (patch as Record<string, unknown>)[k] = u[k]
  if (u.rounds !== undefined) patch.rounds = u.rounds === null ? undefined : u.rounds
  if (u.auto_end !== undefined) patch.autoEnd = u.auto_end
  if (u.light_bright !== undefined || u.light_dim !== undefined) {
    const b = u.light_bright ?? a.light?.bright ?? 0
    const d = u.light_dim ?? a.light?.dim ?? 0
    patch.light = b || d ? { bright: b, dim: d } : undefined
  }
  let next: Aura = { ...a, ...patch }
  if (u.concentration && !a.concentration) next = withConcentration(t, scene0, next).aura
  const clean = AuraSchema.parse(Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined)))
  const before = insideNow(scene0)
  const scene = await writeAuras(t, (list) => list.map((x) => (x.id === a.id ? clean : x)))
  const changes = insideChanges(scene, before, insideNow(scene))
  const gm = `Updated ${clean.name}.${changes.length ? ` ${changes.join(' ')}` : ''}`
  if (clean.hidden && a.hidden) return { result: gm, secret: true }
  return { result: gm, cue: { kind: 'aura', ms: 400 } }
}

/** end_aura as a stage step. */
export async function endAuraStep(t: Table, ref: string, why = ''): Promise<StepOutcome<string>> {
  const scene0 = t.scene
  if (!scene0) throw new TableError('No scene is loaded.')
  const a = findAura(scene0, ref)
  await writeAuras(t, (list) => list.filter((x) => x.id !== a.id))
  const gm = `Ended ${a.name}.${why}`
  if (a.hidden) return { result: gm, secret: true }
  return { result: gm, log: { kind: 'effect', text: `${a.name} fades.` }, cue: { kind: 'aura', ms: auraCueMs } }
}

/**
 * The turn changed: count down durations and tell the GM who starts their turn inside an aura.
 * Durations count at the start of the caster's turn (or each new round when there is no caster).
 */
export async function aurasOnTurn(t: Table, c: Combat): Promise<{ all: string[]; visible: string[] }> {
  const scene = t.scene
  const all: string[] = []
  const visible: string[] = []
  if (!scene || !sceneAuras(scene).length) return { all, visible }
  const now = c.entries[c.turn]
  const newRound = c.turn === 0
  const ended: Aura[] = []
  const expired: Aura[] = []
  const nextList: Aura[] = []
  for (const a of sceneAuras(scene)) {
    let rounds = a.rounds
    const tick = a.caster ? now?.tokenId === a.caster : newRound
    if (rounds !== undefined && tick && rounds > 0) {
      rounds -= 1
      if (rounds === 0) (a.autoEnd ? ended : expired).push(a)
    }
    if (rounds === 0 && a.autoEnd) continue
    nextList.push(rounds === a.rounds ? a : { ...a, rounds })
  }
  if (nextList.length !== sceneAuras(scene).length || nextList.some((x, i) => x !== sceneAuras(scene)[i])) {
    await writeAuras(t, () => nextList)
  }
  for (const a of ended) {
    all.push(`${a.name} has run its course and ended.`)
    if (!a.hidden) {
      visible.push(`${a.name} fades.`)
      await t.logLine('app', 'effect', `${a.name} fades.`)
    }
  }
  for (const a of expired) all.push(`${a.name} has no rounds left: end it with end_aura if it is over.`)
  const s = t.scene!
  const tok = now?.tokenId ? s.tokens.find((x) => x.id === now.tokenId) : undefined
  if (tok) {
    const inside = insideNow(s)
    const hits = sceneAuras(s).filter((a) => inside.get(a.id)?.has(tok.id))
    if (hits.length) all.push(`${tok.name} starts its turn inside ${hits.map((a) => `${auraTitle(s, a)}${a.note ? ` [${a.note}]` : ''}`).join(', ')}.`)
  }
  return { all, visible }
}

/** Concentration auras end when their caster's sheet stops concentrating on the spell. */
export async function checkAuraConcentration(t: Table): Promise<void> {
  const scene = t.scene
  if (!scene) return
  const drop: { a: Aura; who: string }[] = []
  for (const a of sceneAuras(scene)) {
    if (!a.concentration || !a.caster) continue
    const caster = scene.tokens.find((x) => x.id === a.caster)
    const sheet = caster ? t.linkedSheet(caster) : undefined
    if (!sheet) continue
    const conc = sheet.concentration ?? null
    if (!a.concentrationOn) continue
    if (!conc || conc.toLowerCase() !== a.concentrationOn.toLowerCase()) drop.push({ a, who: sheet.name })
  }
  if (!drop.length) return
  const ids = new Set(drop.map((d) => d.a.id))
  await writeAuras(t, (list) => list.filter((x) => !ids.has(x.id)))
  for (const { a, who } of drop) {
    await t.events.append('effect', `${a.name} ended: ${who} is no longer concentrating on ${a.concentrationOn}.`)
    if (!a.hidden) await t.logLine('app', 'effect', `${a.name} fades as ${who}'s concentration breaks.`)
  }
}
