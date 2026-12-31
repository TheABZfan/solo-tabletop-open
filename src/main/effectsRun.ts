import { z } from 'zod'
import { BLEED_LOOKS, bleedShades } from '../shared/bleed'
import { EffectParamsSchema, FEATURE_FORMS, PRESETS, effectSquares, resolveEffect, type EffectParams, type EffectSpec, type ResolvedEffect } from '../shared/effects'
import { floorOf, onFloor } from '../shared/floors'
import { formatCell } from '../shared/grid'
import { isSquare, squareRef } from './floorRefs'
import { blastReach, clearTo } from '../shared/blast'
import { facingToward } from '../shared/geometry'
import { tokenActs, type Actor, type TokenAct } from '../shared/reactions'
import { sideOfFacts } from '../shared/spriteRules'
import type { Token } from '../shared/scene'
import { MANY, blowOf, otherParts, readyPart, type SignatureMove, type TimedEffect } from '../shared/signatureMoves'
import type { MoreFx } from '../shared/stage'
import { savedEffect } from './moveStore'
import { TableError } from './jsonStore'
import { squareSeen, tokenCentre, tokenSquares } from './fog'
import type { Table } from './table'
import type { StepOutcome } from './stage'
import { EFFECT_SOUNDS } from './audio'
import { placedSound } from './audioSteps'
import { coverSkillNote } from './coverSkills'
import { checkTarget, targetNote } from './tableCover'

const Ref = z.string().min(1).max(80)

/** What the GM gives play_effect (and the effect step). */
export const EffectPlayShape = {
  preset: z
    .string()
    .max(60)
    .optional()
    .describe(`A built-in preset (${Object.keys(PRESETS).join(', ')}), one you saved in effects/<name>.json, or a signature move (make_move)`),
  from: Ref.optional().describe('Caster: a token name or id, or a square like "C4" ("C4@1" for floor 1)'),
  to: Ref.optional().describe('Target token or square (projectile, beam; or where a cone points)'),
  at: Ref.optional().describe('burst: the centre, a token or square'),
  toward: Ref.optional().describe('cone: the token or square it points at (same as to)'),
  label: z.string().max(120).optional().describe('The log line; default is made from the names (only names the player can see)'),
  show_area: z.boolean().optional().describe('Shade the squares of a cone, line or burst for a moment'),
  travel: z.boolean().optional().describe('burst: a glowing mote flies from "from" to the centre first'),
  targets: z.array(Ref).max(12).optional().describe('chain: the next targets after "to", in order; storm: strike centres (e.g. four meteors)'),
  sound: z.string().max(400).optional().describe('Sound as it starts (a sound effect name or "file:<path>"); "none" for silence. Presets have one'),
  hit_sound: z.string().max(400).optional().describe('Sound when a projectile lands; "none" for silence'),
  ignore_cover: z
    .boolean()
    .optional()
    .describe('A projectile or chain from a creature at a creature behind total cover is refused, and walls stop an area (nothing spreads round corners); true only when a rule really lets it ignore cover'),
  ...EffectParamsSchema.shape
}
export const EffectPlaySchema = z.object(EffectPlayShape)
export type EffectPlay = z.infer<typeof EffectPlaySchema>

interface Spot {
  point: { x: number; y: number }
  token?: Token
  cell: string
  floor: number
}

const spotOfToken = (tok: Token): Spot => ({ point: tokenCentre(tok), token: tok, cell: tok.cell, floor: floorOf(tok) })

/** A token or a square; a plain square is on the floor of whoever acts. */
function spot(table: Table, ref: string, from = 0): Spot {
  const scene = table.scene
  if (!scene) throw new TableError('No scene is loaded.')
  const key = ref.trim()
  const tok = scene.tokens.find((t) => t.id.toLowerCase() === key.toLowerCase() || t.name.toLowerCase() === key.toLowerCase())
  if (tok) return spotOfToken(tok)
  if (isSquare(key)) return squareRef(scene, key, from)
  return spotOfToken(table.scenes.findToken(key))
}

/** A preset (built in, or saved: a retuned effect or a signature move) merged with the GM's tweaks. */
export async function effectParams(table: Table, play: EffectParams & { preset?: string }): Promise<EffectSpec & { label: string; travel?: boolean; move?: SignatureMove }> {
  const tweaks = Object.fromEntries(Object.entries(EffectParamsSchema.parse(play)).filter(([, v]) => v !== undefined)) as EffectParams
  const name = play.preset?.trim().toLowerCase()
  let base: (EffectParams & { label?: string; travel?: boolean }) | undefined = name ? PRESETS[name] : undefined
  if (name && !base) {
    const saved = await savedEffect(table.dir, name)
    if ('parts' in saved) {
      const { recipe: _r, ...rest } = tweaks
      return { ...readyPart(saved, saved.parts[blowOf(saved)]), ...rest, label: saved.label, move: saved }
    }
    base = { ...saved, label: saved.label ?? saved.name }
  }
  const merged = { ...(base ?? {}), ...tweaks }
  if (!merged.recipe) throw new TableError('Give a preset, or a recipe: projectile, beam, cone or burst.')
  return { ...merged, recipe: merged.recipe, label: base?.label ?? merged.recipe, ...(base?.travel ? { travel: true } : {}) }
}

/** Where a missed shot ends: past the target and a little to one side, kept on the map. */
export function missPoint(from: { x: number; y: number }, to: { x: number; y: number }, past: number, grid: { cols: number; rows: number }): { x: number; y: number } {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const d = Math.hypot(dx, dy) || 1
  const ux = dx / d
  const uy = dy / d
  const side = Math.random() < 0.5 ? -1 : 1
  const x = to.x + ux * past - uy * 0.7 * side
  const y = to.y + uy * past + ux * 0.7 * side
  return { x: Math.max(0.2, Math.min(grid.cols - 0.2, x)), y: Math.max(0.2, Math.min(grid.rows - 0.2, y)) }
}

export interface PlannedEffect {
  fx: ResolvedEffect
  /** The floor it lands on, and the one it comes from when that is another. */
  floor: number
  fromFloor?: number
  /** For the GM: what played and who is in the area. */
  gm: string
  /** For the table log (only what the player can see). */
  log: string
  /** Nothing of it is in the player's sight. */
  unseen: boolean
  /** The creatures it moves (lunge, flinch, sidestep): only those the player can see. */
  acts: TokenAct[]
  /** Whoever swings, shoots or casts turns to face where it goes. */
  turn?: { id: string; facing: number }
  /** A signature move: when its blow starts, and its other parts. */
  move?: SignatureMove
  wait?: number
  more?: TimedEffect[]
}

/** Presets that hurt nobody. */
const KIND_PRESETS = new Set(['healing-glow', 'mark'])

const actor = (t: Token): Actor => ({ id: t.id, point: tokenCentre(t), half: tokenSquares(t).length ** 0.5 / 2 })

export interface EffectOpts {
  fromToken?: Token
  what?: string
  /** Whether it is meant to hurt; unsaid, worked out from the preset and whose side the target is on. */
  harm?: boolean
}

/** Work out an effect: where it goes, what it covers, and how to describe it. */
export async function planEffect(table: Table, play: EffectPlay, opts: EffectOpts = {}): Promise<PlannedEffect> {
  const scene = table.scene
  if (!scene) throw new TableError('No scene is loaded.')
  const params = await effectParams(table, play)
  const r = params.recipe
  const travel = play.travel ?? params.travel
  const fromRef = play.from
  const toRef = play.to ?? play.toward ?? play.at
  const from: Spot | undefined = opts.fromToken ? spotOfToken(opts.fromToken) : fromRef ? spot(table, fromRef) : undefined
  const { move } = params
  const aimedAt: Spot | undefined = toRef ? spot(table, toRef, from?.floor) : undefined
  // A signature move whose blow goes off round its own creature.
  const onCaster = !!move && move.parts[blowOf(move)].at === 'caster'
  const to = onCaster ? (from ?? aimedAt) : aimedAt
  if (move && move.harm !== false && !from) throw new TableError(`"${play.preset}" needs from (the creature doing it)${onCaster ? '' : ' and to (its target)'}.`)
  if ((r === 'projectile' || r === 'beam') && (!from || !to)) throw new TableError(`A ${r} needs from and to.`)
  if (r === 'cone' && (!from || !to)) throw new TableError('A cone needs from and toward (a token or square it points at).')
  if ((r === 'burst' || r === 'pillar') && !to && !from) throw new TableError(`A ${r} needs at (a token or square).`)
  if (r === 'drawn' && !to && !from) throw new TableError(`"${play.preset}" needs from or at (a token or square).`)
  if (r === 'nova' && !from) throw new TableError('A nova needs from (the caster it blasts out of).')
  if (r === 'chain' && (!from || !to)) throw new TableError('A chain needs from and to (and targets for the next jumps).')
  if (r === 'strike' && (!from || !to)) throw new TableError('A strike needs from (who swings) and to (who is struck).')
  if (r === 'hit' && !to) throw new TableError('A hit needs to (who is struck) and from (who strikes, so the blow comes from their side).')
  if ((r === 'glyph' || r === 'ward' || r === 'bind') && !to && !from) throw new TableError(`A ${r} needs at (a token or square).`)
  if (r === 'storm' && !to && !play.targets?.length) throw new TableError('A storm needs at (the centre) or targets (strike centres).')
  const form = r === 'kinetic' || r === 'martial' || r === 'bardic' || r === 'feature' || r === 'arcane' ? (params.form ?? (r === 'kinetic' ? 'jet' : r === 'bardic' ? 'anthem' : r === 'feature' ? 'onslaught' : r === 'arcane' ? 'summon' : 'reactive')) : undefined
  const fk = form ? (r === 'arcane' ? 'area' : formKind(form)) : undefined
  if (fk === 'aimed' && (!from || !to)) throw new TableError(`A ${r} ${form} needs from (who does it) and to (the creature or square it goes at).`)
  if (fk === 'self' && !from && !to) throw new TableError(`A ${r} ${form} needs from (the creature it plays on).`)
  if (fk === 'area' && !to && !from) throw new TableError(`A ${r} ${form} needs at (the centre).`)
  const extra: Spot[] = (play.targets ?? []).map((ref) => spot(table, ref, from?.floor))
  // A missile, a ray or a chain needs a line to its first target: total cover refuses it (a line
  // spell with a length is an area, and stops at the wall by itself).
  const aimed = (r === 'projectile' || r === 'chain' || (r === 'drawn' && params.drawn?.motion === 'fly' && !params.radius) || (r === 'beam' && !params.length)) && from?.token && to?.token ? checkTarget(table, from.token.id, to.token.id, play.ignore_cover) : null
  const target = to ?? extra[0] ?? from!
  const self = fk === 'self' ? (from ?? to)! : undefined
  const origin = self ? self : fk === 'area' ? (from ?? target) : r === 'burst' ? (from && travel ? from : target) : r === 'nova' ? from! : r === 'pillar' || r === 'storm' || r === 'glyph' || r === 'ward' || r === 'bind' || r === 'hit' ? (from ?? target) : from!
  // A wall, a shield or a glint on one creature still faces the blow when given one.
  const facing = self && from && to && to.point !== from.point && (form === 'wall' || form === 'block' || form === 'reactive' || form === 'dodge' || form === 'infuse') ? to.point : undefined
  const fx = resolveEffect(params, origin.point, facing ?? (r === 'nova' || self ? origin.point : target.point), scene.grid.feet)
  if (r === 'burst' && travel && from) fx.travel = true
  if ((MANY.has(r) || form === 'swipe') && extra.length) fx.points = extra.map((s) => s.point)
  // What a hard blow spills is the creature's own (one the player can't see gives nothing away).
  const bite = play.preset?.trim().toLowerCase() === 'bite'
  if (to?.token && !fx.miss && ((r === 'hit' && fx.crit) || (r === 'martial' && ['cleave', 'twist', 'sneak'].includes(form ?? '')) || bite)) {
    const struck = to.token.id
    fx.bleeds = table.view().scene?.tokens.find((t) => t.id === struck)?.bleeds ?? { kind: 'none' }
    // Teeth draw red drops only from what has red blood.
    if (bite && !play.color && fx.bleeds.kind !== 'blood') {
      const [main, lit] = bleedShades(fx.bleeds)
      const { form: how } = BLEED_LOOKS[fx.bleeds.kind]
      if (how === 'nothing') Object.assign(fx, { color: '#d8d2c4', color2: '#ffffff', particles: 'none' })
      else Object.assign(fx, { color: main, color2: lit, particles: how === 'wet' ? 'drops' : how === 'bits' ? 'sparks' : 'smoke' })
    }
  }
  // A miss: the shot flies past (or the blade glances off) instead of landing on the target.
  const flies = form === 'jet' || form === 'lash' || form === 'blade' || form === 'maul' || form === 'arrow' || form === 'bullet' || form === 'spear'
  const missed = !!fx.miss && (r === 'projectile' || r === 'beam' || r === 'strike' || r === 'hit' || r === 'drawn' || !!form)
  if (missed && (!form || flies)) {
    fx.to = missPoint(fx.from, fx.to, r === 'strike' || r === 'hit' || form === 'lash' || form === 'blade' || form === 'maul' ? 0.55 : r === 'drawn' && fx.drawn?.motion !== 'fly' ? 0.8 : 1.6, scene.grid)
    // A ray with no set length streaks on past the target to where it ends up.
    if (r === 'beam' && !params.length) fx.length = Math.hypot(fx.to.x - fx.from.x, fx.to.y - fx.from.y)
    if (r === 'strike') delete fx.points
  }
  const n = from?.token ? Math.max(0.5, tokenSquares(from.token).length ** 0.5 / 2) : 0.5
  const open = r === 'projectile' ? [] : effectSquares(fx, scene.grid, n)
  // On a map with several floors an area covers the floor it lands on, and the walls of that floor stop it.
  const floor = r === 'nova' || self ? origin.floor : target.floor
  const ground = onFloor(scene, floor)
  // Walls stop an area effect (unless the rule lets it through): what is behind them is neither hit nor drawn over.
  // A ray with no length of its own ends at its target, and its line was checked above. (The player's own effects pass
  // ignore_cover because their line was checked when they aimed; their areas still stop at walls.)
  const blast = (play.ignore_cover && !opts.fromToken) || (r === 'beam' && !params.length) ? undefined : blastReach(fx, ground)
  const squares = blast ? open.filter(blast.reaches) : open
  if (blast) {
    fx.clip = blast.clip
    // A line spell ends at the wall it runs into.
    if (r === 'beam') fx.length *= clearTo(fx.from, fx.to, fx.length, ground)
  }
  const caster = from?.token
  const inArea = new Set(squares.map((c) => `${c.col},${c.row}`))
  const shielded = blast ? scene.tokens.filter((t) => t !== caster && floorOf(t) === floor && !tokenSquares(t).some((c) => inArea.has(`${c.col},${c.row}`)) && tokenSquares(t).some((c) => open.some((o) => o.col === c.col && o.row === c.row))) : []
  const hits = missed
    ? []
    : r === 'projectile'
      ? to?.token
        ? [to.token]
        : []
      : r === 'chain'
        ? [to, ...extra].map((s) => s?.token).filter((t, i, all): t is Token => !!t && all.indexOf(t) === i)
        : scene.tokens.filter((t) => t !== caster && (t === to?.token || floorOf(t) === floor) && tokenSquares(t).some((c) => inArea.has(`${c.col},${c.row}`)))
  const more = move ? movePieces(table, move, { fx, missed, caster: from ?? target, target: aimedAt ?? target, points: extra, hits, floor, open: !!play.ignore_cover && !opts.fromToken }) : []
  if (play.show_area && squares.length) fx.area = squares.map(formatCell)

  // What the player can see of it.
  const now = table.sightNow()
  const seenSquare = (c: { col: number; row: number }): boolean => !now || squareSeen(now, scene.grid, c, floor) || squareSeen(now, scene.grid, c, origin.floor)
  const line: { col: number; row: number }[] = []
  const d = Math.hypot(fx.to.x - fx.from.x, fx.to.y - fx.from.y)
  for (let k = 0; k <= Math.ceil(d * 2); k++) {
    const t = d ? k / Math.ceil(d * 2) : 0
    line.push({ col: Math.floor(fx.from.x + (fx.to.x - fx.from.x) * t), row: Math.floor(fx.from.y + (fx.to.y - fx.from.y) * t) })
  }
  const unseen = !!now && ![...line, ...squares].some(seenSquare)
  // A song or a set piece marks each creature it reaches: never one the player can't see, or the light gives it away.
  if ((r === 'bardic' || r === 'arcane') && fx.points) fx.points = extra.filter((s) => !s.token || table.canSee(s.token, now)).map((s) => s.point)
  const name = (s?: Spot): string | null => (s?.token ? (table.canSee(s.token, now) ? s.token.name : null) : null)
  const src = name(from)
  const dst = to?.token ? name(to) : to ? to.cell : null
  const what = params.label
  let log: string
  if (play.label) log = play.label
  else if (move) log = moveLog(src, what, dst, missed, move.harm !== false && !onCaster && !fx.wide)
  else if (form) log = formLog(form, src, what, dst, target.cell, missed, !!fx.crit, !!to?.token)
  else if (missed) log = `${src ? `${src}'s ${what}` : `A ${what} out of the dark`} ${r === 'strike' ? 'glances off' : 'misses'} ${dst ?? 'its mark'}.`
  else if (r === 'hit') log = `${src ? `${src}'s ${what}` : `A ${what}`} ${fx.crit ? 'lands a critical hit on' : 'hits'} ${dst ?? 'something unseen'}.`
  else if (r === 'strike') log = `${src ? `${src}'s ${what}` : `A ${what}`} strikes ${dst ?? 'something unseen'}.`
  else if (r === 'glyph' || r === 'ward' || r === 'bind') log = `${src ? `${src}'s ${what}` : `A ${what}`} ${r === 'bind' ? 'closes round' : 'shines on'} ${to?.token ? (dst ?? 'something unseen') : target.cell}.`
  else if (r === 'projectile' || r === 'beam') log = `${src ? `${src}'s ${what}` : `A ${what} out of the dark`} ${r === 'beam' ? 'lances' : 'flies'} toward ${dst ?? 'the shadows'}.`
  else if (r === 'cone') log = `${src ? `${src}'s ${what}` : `A ${what}`} sweeps toward ${dst ?? 'the shadows'}.`
  else if (r === 'chain') log = `${src ? `${src}'s ${what}` : `A ${what}`} leaps from target to target.`
  else if (r === 'nova') log = `${src ? `${src}'s ${what}` : `A ${what}`} blasts outward${src ? ` from ${src}` : ''}.`
  else if (r === 'storm') log = `${src ? `${src}'s ${what}` : `A ${what}`} rains down${to ? ` around ${to.token ? (dst ?? 'something unseen') : target.cell}` : ''}.`
  else if (r === 'pillar') log = `${src ? `${src}'s ${what}` : `A ${what}`} slams down ${to?.token ? `on ${dst ?? 'something unseen'}` : `at ${target.cell}`}.`
  else log = `${src && travel ? `${src}'s ` : ''}${what} ${r === 'burst' ? 'bursts' : 'plays'} ${to?.token ? `around ${dst ?? 'something unseen'}` : `at ${target.cell}`}.`
  const seenHits = hits.filter((t) => table.canSee(t, now))
  if (!play.label && !missed && (!move || ((onCaster || fx.wide) && move.harm !== false)) && (!form || fk === 'area' || form === 'tide' || form === 'swipe') && r !== 'projectile' && r !== 'strike' && r !== 'hit' && r !== 'glyph' && r !== 'ward' && r !== 'bind' && seenHits.length) log = log.replace(/\.$/, `, ${r === 'chain' ? 'striking' : 'catching'} ${seenHits.map((t) => t.name).join(', ')}.`)
  const at1 = (fk === 'area' && !from) || (fk === 'self') || r === 'burst' || r === 'pillar' || r === 'storm' || ((r === 'glyph' || r === 'ward' || r === 'bind' || r === 'hit') && !from)
  const where = at1 ? `at ${(self ?? target).cell}` : r === 'nova' ? `around ${from!.cell}` : `from ${from!.cell} to ${target.cell}`
  const hitText = hits.length
    ? ` ${r === 'projectile' || r === 'hit' || (fk === 'aimed' && form !== 'tide' && form !== 'swipe') ? 'Target' : 'In the area'}: ${hits.map((t) => `${t.name} (${t.cell}${table.canSee(t, now) ? '' : ', not seen by the player'})`).join(', ')}.`
    : r === 'projectile' || r === 'chain' || fk === 'self'
      ? ''
      : ' Nobody is in the area.'
  const shieldText = shielded.length ? ` Behind a wall and not reached: ${shielded.map((t) => `${t.name} (${t.cell})`).join(', ')}.` : ''
  const gm = `Played ${what} (${r}${form ? ` ${form}` : ''}${missed ? ', a miss' : fx.crit ? ', a critical hit' : ''}) ${where}.${missed ? '' : hitText}${shieldText}${unseen ? ' The player saw none of it.' : ''}${targetNote(aimed, null, coverSkillNote(table, aimed?.from.token))}`
  const aimAt = aimedAt?.point ?? extra[0]?.point
  const turn = caster && aimAt && Math.hypot(aimAt.x - from!.point.x, aimAt.y - from!.point.y) > 0.3 ? { id: caster.id, facing: facingToward(from!.point, aimAt) } : undefined
  // Who lunges, flinches or steps aside. Something sent at one friend, with no hit or miss about it, is a kindness.
  const sideOf = (t: Token): string | undefined => sideOfFacts(table.spriteFacts(t.id))
  const kind = KIND_PRESETS.has(play.preset?.trim().toLowerCase() ?? '') || (!!caster && !!to?.token && !missed && !fx.crit && r !== 'burst' && r !== 'cone' && r !== 'nova' && sideOf(caster) === sideOf(to.token))
  const moved = tokenActs(fx, { ...(caster ? { by: actor(caster) } : {}), ...(to?.token && to.token !== caster ? { target: actor(to.token) } : {}), hits: hits.map(actor), harm: opts.harm ?? (move ? move.harm !== false : !kind) })
  const wait = move?.parts[blowOf(move)].start ?? 0
  const acts = moved.filter((x) => scene.tokens.some((t) => t.id === x.id && table.canSee(t, now))).map((x) => (wait ? { ...x, at: x.at + wait } : x))
  return { fx, floor, ...(origin.floor !== floor ? { fromFloor: origin.floor } : {}), gm, log, unseen, acts, ...(turn ? { turn } : {}), ...(move ? { move, wait, more } : {}) }
}

/** A signature move's other parts: cut off by walls like any area, and none that would give away a creature the player can't see. */
function movePieces(
  table: Table,
  move: SignatureMove,
  o: { fx: ResolvedEffect; missed: boolean; caster: Spot; target: Spot; points: Spot[]; hits: Token[]; floor: number; open: boolean }
): TimedEffect[] {
  const scene = table.scene!
  const now = table.sightNow()
  // An entrance plays round a creature still hidden: there the square counts, not the creature.
  const seen = (s: Spot): boolean => (s.token && move.harm !== false ? table.canSee(s.token, now) : !now || squareSeen(now, scene.grid, { col: Math.floor(s.point.x), row: Math.floor(s.point.y) }, s.floor))
  const parts = otherParts(move, {
    caster: o.caster.point,
    target: o.missed ? o.fx.to : o.target.point,
    points: o.points.filter(seen).map((s) => s.point),
    caught: o.hits.filter((t) => table.canSee(t, now)).slice(0, 12).map(tokenCentre),
    miss: o.missed,
    feet: scene.grid.feet
  })
  return parts
    .filter((x) => {
      const p = move.parts[x.part]
      return p.at === 'caster' ? seen(o.caster) : p.at === 'each' || seen(o.target) || (p.from !== 'target' && seen(o.caster))
    })
    .map((x) => {
      const blast = o.open ? undefined : blastReach(x.fx, onFloor(scene, o.floor))
      return blast ? { ...x, fx: { ...x.fx, clip: blast.clip } } : x
    })
}

function moveLog(src: string | null, what: string, dst: string | null, missed: boolean, strikes: boolean): string {
  const who = src ? `${src}: ${what}` : what
  if (missed) return `${who}. It misses ${dst ?? 'its mark'}.`
  return strikes ? `${who}. It strikes ${dst ?? 'something unseen'}.` : `${who}.`
}

/** The effect as a stage step. */
export async function effectStep(table: Table, play: EffectPlay, opts: EffectOpts = {}): Promise<StepOutcome<string>> {
  const p = await planEffect(table, play, opts)
  if (p.turn) {
    const turn = p.turn
    await table.scenes.updateToken(turn.id, (t) => ({ ...t, facing: turn.facing })).catch(() => undefined)
  }
  if (p.unseen) return { result: p.gm, secret: true }
  const blow = p.move?.parts[blowOf(p.move)]
  const preset = EFFECT_SOUNDS[(blow ? blow.preset : play.preset?.trim().toLowerCase()) ?? ''] ?? {}
  const pick = (given: string | undefined, dflt: string | undefined): string | undefined => (given === 'none' ? undefined : (given ?? dflt))
  // A miss: a blade is parried (instead of the hit), a shot glances off (instead of landing).
  const missed = !!p.fx.miss
  const strikeMiss = missed && (p.fx.recipe === 'strike' || p.fx.recipe === 'beam' || p.fx.recipe === 'hit') && !!preset.miss
  const startRef = pick(play.sound ?? blow?.sound, strikeMiss ? preset.miss : preset.start)
  const hitRef = pick(play.hit_sound ?? (missed ? undefined : blow?.hit_sound), p.fx.recipe === 'projectile' ? (missed && preset.miss ? preset.miss : preset.hit) : undefined)
  const strip = (s: Awaited<ReturnType<typeof placedSound>>) => {
    const { seconds: _s, ...rest } = s
    return rest
  }
  const sound = startRef ? strip(await placedSound(table, startRef, p.fx.from)) : undefined
  const hitSound = hitRef ? strip(await placedSound(table, hitRef, p.fx.to)) : undefined
  // A signature move's other parts bring their own sounds (once, however many creatures a part plays on).
  const also: MoreFx[] = []
  for (const [i, x] of (p.more ?? []).entries()) {
    const part = p.move!.parts[x.part]
    const own = part.preset ? (EFFECT_SOUNDS[part.preset] ?? {}) : {}
    const first = p.more!.findIndex((y) => y.part === x.part) === i
    const a = first ? pick(part.sound, own.start) : undefined
    const b = first && !missed ? pick(part.hit_sound, x.fx.recipe === 'projectile' ? own.hit : undefined) : undefined
    also.push({ fx: x.fx, start: x.start, ...(a ? { sound: strip(await placedSound(table, a, x.fx.from)) } : {}), ...(b ? { hitSound: strip(await placedSound(table, b, x.fx.to)) } : {}) })
  }
  return { result: p.gm, log: { kind: 'effect', text: p.log }, cue: { kind: 'effect', fx: p.fx, ...(p.floor ? { floor: p.floor } : {}), ...(p.fromFloor !== undefined ? { fromFloor: p.fromFloor } : {}), ...(p.acts.length ? { acts: p.acts } : {}), ...(sound ? { sound } : {}), ...(hitSound ? { hitSound } : {}), ...(p.wait ? { wait: p.wait } : {}), ...(also.length ? { also } : {}) } }
}

/** kinetic and martial forms: aimed from a creature at a target, played on one creature, or over an area. */
export function formKind(form: string): 'aimed' | 'self' | 'area' {
  if (form === 'onslaught' || form === 'breath' || form === 'grow' || form === 'chaos' || form === 'wings' || form === 'totem') return 'self'
  if (form === 'spiral' || form === 'collapse' || form === 'wall' || form === 'fury' || form === 'reactive' || form === 'block' || form === 'hurricane' || form === 'infuse' || form === 'rage' || form === 'dodge' || form === 'luck' || form === 'stance' || form === 'anthem' || form === 'linger' || form === 'bless' || form === 'bullhorn') return 'self'
  if (form === 'snow' || form === 'rain' || form === 'splash' || form === 'figment') return 'area'
  if (form === 'balm' || form === 'demoralize') return 'aimed'
  return 'aimed'
}

/** The log line for a kinetic or martial form. */
function formLog(form: string, src: string | null, what: string, dst: string | null, cell: string, missed: boolean, crit: boolean, isToken: boolean): string {
  const who = src ? `${src}'s ${what}` : `A ${what}`
  const them = isToken ? (dst ?? 'something unseen') : cell
  if ((FEATURE_FORMS as readonly string[]).includes(form)) {
    // A 5e class feature: its own name carries the line.
    const self = formKind(form) === 'self' || !isToken || them === src
    if (missed) return `${who} misses ${dst ?? 'its mark'}.`
    if (self) return `${src ?? 'Someone'} uses ${what}.`
    if (form === 'gust') return `${src ?? 'Someone'} rushes on the wind${isToken && dst ? ` toward ${dst}` : ''}.`
    if (form === 'catch') return `${src ?? 'Someone'} catches the missile and hurls it back at ${them}.`
    return `${who}${crit ? ' critically' : ''} lands on ${them}.`
  }
  if (missed) {
    if (form === 'trip') return `${src ?? 'Someone'} tries to trip ${them}, who keeps their feet.`
    if (form === 'shove') return `${src ?? 'Someone'} tries to shove ${them}, who stands firm.`
    if (form === 'grapple') return `${src ?? 'Someone'} grabs for ${them} and misses the hold.`
    if (form === 'demoralize') return `${src ?? 'Someone'} roars at ${them}, who is not cowed.`
    if (form === 'glare') return `${src ?? 'Someone'} glares at ${them}, who meets the stare.`
    if (form === 'feint') return `${src ?? 'Someone'} feints at ${them}, who doesn't fall for it.`
    if (form === 'medicine') return `${src ?? 'Someone'} works on ${them}'s wounds, but the bandage slips.`
    if (form === 'hurl') return `${who} sails past ${dst ?? 'its mark'}.`
    if (form === 'goblin') return `${src ?? 'Someone'}'s goblin song falls flat.`
    if (form === 'quip') return `${src ?? 'Someone'}'s quip at ${them} falls flat.`
    if (form === 'extract') return `${them} holds on to its element against ${src ?? 'the kineticist'}.`
    if (form === 'daze' || form === 'command' || form === 'fear' || form === 'invective' || form === 'laugh') return `${them} shakes off ${src ? `${src}'s ` : 'the '}${what}.`
    return `${who} misses ${dst ?? 'its mark'}.`
  }
  const c = crit ? ' critically' : ''
  switch (form) {
    case 'jet': return `${who}${c} slams into ${them}.`
    case 'lash': return `${who}${c} crashes down on ${them}.`
    case 'tide': return `${who} rolls out toward ${them}.`
    case 'wall': return `${who} rises round ${src ?? them}.`
    case 'spiral': return `${who} spirals up round ${src ?? them}.`
    case 'collapse': return `${who} falls away round ${src ?? them}.`
    case 'balm': return `${who} washes over ${them}.`
    case 'surge': return `${who} shoves ${them}.`
    case 'splash': return `${who} splashes at ${them}.`
    case 'snow': return `${who} sweeps over ${them}.`
    case 'rain': return `${who} hammers down on ${them}.`
    case 'hurricane': return `${who} whirls round ${src ?? them}.`
    case 'reactive': return `${src ?? 'Someone'} seizes an opening.`
    case 'dash': return `${src ?? 'Someone'} charges at ${them}.`
    case 'trip': return `${src ?? 'Someone'}${c} trips ${them}.`
    case 'shove': return `${src ?? 'Someone'}${c} shoves ${them} back.`
    case 'grapple': return `${src ?? 'Someone'}${c} grabs hold of ${them}.`
    case 'demoralize': return `${src ?? 'Someone'} roars at ${them}.`
    case 'fury': return `${src ?? 'Someone'} refuses to fall.`
    case 'swipe': return `${who} sweeps through ${them}.`
    case 'block': return `${src ?? 'Someone'} takes the blow on their shield.`
    case 'infuse': return `${src ?? 'Someone'}'s water takes the shape of a weapon.`
    case 'blade': return `${who}${c} slashes ${them}.`
    case 'maul': return `${who}${c} smashes down on ${them}.`
    case 'arrow': return `${who}${c} strikes ${them}.`
    case 'bullet': return `${who}${c} cracks into ${them}.`
    case 'spear': return `${who}${c} spears ${them}.`
    case 'rage': return `${src ?? 'Someone'} flies into a rage.`
    case 'glare': return `${src ?? 'Someone'} glares at ${them}.`
    case 'sneak': return `${src ?? 'Someone'} finds a weak spot in ${them}.`
    case 'feint': return `${src ?? 'Someone'} feints, and ${them} is caught off guard.`
    case 'dodge': return `${src ?? 'Someone'} dodges nimbly aside.`
    case 'luck': return `Luck smiles on ${src ?? them}.`
    case 'medicine': return `${src ?? 'Someone'} patches up ${them}.`
    case 'stance': return `${src ?? 'Someone'} takes up a stance.`
    case 'extract': return `${who} is drawn out of ${them}.`
    case 'anthem': return `${src ?? 'Someone'} strikes up a courageous anthem.`
    case 'linger': return `${src ?? 'Someone'}'s song lingers.`
    case 'rally': return `${src ?? 'Someone'} urges ${them} forward.`
    case 'counter': return `${src ?? 'Someone'}'s song rings round ${them}.`
    case 'hurl': return `${who}${c} smashes into ${them}.`
    case 'daze': return `${who} leaves ${them} reeling.`
    case 'command': return `${who} rings out at ${them}.`
    case 'fear': return `${who} grips ${them}.`
    case 'invective': return `${who} sets ${them} burning.`
    case 'laugh': return `${them} is seized by a fit of laughter.`
    case 'soothe': return `${who} soothes ${them}.`
    case 'bless': return `A blessing spreads round ${src ?? them}.`
    case 'goblin': return `${who} grates on ${them}.`
    case 'quip': return `${who} stings ${them}.`
    case 'figment': return `An illusion flickers into being at ${them}.`
    case 'bullhorn': return `${src ?? 'Someone'}'s voice carries.`
    default: return `${who} plays at ${them}.`
  }
}
