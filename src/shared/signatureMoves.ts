import { z } from 'zod'
import { checkParts, DrawnPartsSchema, type DrawnPart } from './drawnShape'
import { EffectParamsSchema, PRESETS, RECIPES, effectDuration, resolveEffect, type AnyRecipe, type EffectParams, type EffectSpec, type ResolvedEffect } from './effects'
import { colorOf, isColour } from './tokenArt'

/**
 * Signature moves: animations the GM makes itself, for a creature that matters. A move is up to ten parts, each with its
 * own moment to start: any of the app's effects, retuned, or a picture the GM drew (drawnShape.ts) that flies, falls,
 * rises, sweeps... One part is the blow: its area catches creatures, a miss or a critical shows on it and the
 * damage lands with it. Played by name like a preset, wherever a preset can be named.
 */

export const DRAWN_MOTIONS = ['fly', 'rush', 'drop', 'rise', 'sweep', 'close', 'bloom', 'ripple', 'stamp', 'circle', 'reach'] as const
export type DrawnMotion = (typeof DRAWN_MOTIONS)[number]

export const MovePartSchema = EffectParamsSchema.extend({
  recipe: z.enum([...RECIPES, 'drawn']).optional(),
  preset: z.string().max(60).optional().describe('A built-in preset to start from'),
  start: z.number().int().min(0).max(6000).optional().describe('ms after the move begins (default 0)'),
  from: z.enum(['caster', 'target']).optional().describe('Where it comes from (default the caster)'),
  at: z.enum(['caster', 'target', 'each']).optional().describe('Where it goes or plays: the caster, the target (default), or each creature the blow caught'),
  when: z.enum(['hit', 'miss']).optional().describe('Only when the blow lands, or only when it misses'),
  picture: z.string().max(40).optional().describe('drawn: which of the pictures'),
  motion: z.enum(DRAWN_MOTIONS).optional().describe('drawn: how the picture moves (default bloom)'),
  squares: z.number().min(0.3).max(14).optional().describe('drawn: how many squares wide the picture’s box is (default 2, or as wide as its radius)'),
  turn: z.number().min(-360).max(360).optional().describe('drawn: degrees it is turned by'),
  aim: z.boolean().optional().describe('drawn: point its top at the target (fly, rush, sweep, close and reach always do)'),
  spin: z.number().min(-10).max(10).optional().describe('drawn: whole turns it makes on the way'),
  ghost: z.boolean().optional().describe('drawn: see-through and shining'),
  travel: z.boolean().optional(),
  sound: z.string().max(400).optional(),
  hit_sound: z.string().max(400).optional().describe('Sound as it lands')
})
export type MovePart = z.infer<typeof MovePartSchema>

export const MOVE_ID_RE = /^[a-z0-9][a-z0-9_-]{0,59}$/

/** effects/<id>.json, or gm-secrets/moves/<id>.json for one the player hasn't seen. */
export const MoveSchema = z.object({
  schemaVersion: z.literal(1),
  /** What the log calls it, once it plays. */
  label: z.string().min(1).max(60),
  pictures: z.record(z.string().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/), DrawnPartsSchema).optional(),
  parts: z.array(MovePartSchema).min(1).max(10),
  /** Which part is the blow (1 is the first). Default: the last one that goes to the target. */
  blow: z.number().int().min(1).max(10).optional(),
  /** false: nobody is struck by it (an entrance, a change of shape, a death). */
  harm: z.boolean().optional()
})
export type SignatureMove = z.infer<typeof MoveSchema>

export type ReadyPart = EffectSpec & { travel?: boolean }
/** A drawn part, ready for the map. */
export interface DrawnPicture {
  parts: DrawnPart[]
  motion: DrawnMotion
  squares: number
  turn: number
  aim: boolean
  spin: number
  ghost: boolean
}

/** Which part is the blow (0 is the first). */
export function blowOf(m: SignatureMove): number {
  if (m.blow) return Math.min(m.blow, m.parts.length) - 1
  const aimed = m.parts.map((p, i) => ({ p, i })).filter(({ p }) => (p.at ?? 'target') === 'target' && p.from !== 'target' && p.when !== 'miss')
  return aimed.length ? aimed[aimed.length - 1].i : m.parts.length - 1
}

/** What is wrong with a move that the schema can't say, or null. */
export function checkMove(m: SignatureMove): string | null {
  for (const [id, parts] of Object.entries(m.pictures ?? {})) {
    const bad = checkParts(parts, isColour)
    if (bad) return `picture "${id}", ${bad}`
  }
  for (const [i, p] of m.parts.entries()) {
    const n = `part ${i + 1}`
    if (p.preset && !PRESETS[p.preset]) return `${n}: there is no built-in preset "${p.preset}". Presets: ${Object.keys(PRESETS).join(', ')}.`
    const recipe = p.picture ? 'drawn' : (p.recipe ?? PRESETS[p.preset ?? '']?.recipe)
    if (!recipe) return `${n}: give a preset, a recipe or a picture.`
    if (recipe === 'drawn' && !p.picture) return `${n}: a drawn part needs picture, the name of one of the pictures.`
    if (p.picture && !m.pictures?.[p.picture]) return `${n}: there is no picture "${p.picture}". Pictures: ${Object.keys(m.pictures ?? {}).join(', ') || 'none'}.`
    if (['kinetic', 'martial', 'bardic', 'feature', 'arcane'].includes(recipe) && !(p.form ?? PRESETS[p.preset ?? '']?.form)) return `${n}: ${recipe} needs form.`
    if (['projectile', 'beam', 'cone', 'chain', 'strike'].includes(recipe) && p.at === 'caster' && p.from !== 'target') return `${n}: a ${recipe} goes from one place to another; at "caster" needs from "target".`
    if (recipe === 'drawn' && ['fly', 'rush', 'reach'].includes(p.motion ?? '') && p.at === 'caster' && p.from !== 'target') return `${n}: ${p.motion} goes from one place to another; at "caster" needs from "target".`
  }
  const blow = m.parts[blowOf(m)]
  if (blow.at === 'each' || blow.when === 'miss') return 'The blow can\'t be a part that plays on each creature it caught, or only on a miss: name another one with blow.'
  for (const [id, parts] of Object.entries(m.pictures ?? {})) if (!m.parts.some((p) => p.picture === id)) return `Picture "${id}" (${parts.length} shapes) isn't used by any part.`
  if (blow.from === 'target') return 'The blow can\'t start from the target: name another part with blow.'
  return null
}

const HEAVY: DrawnMotion[] = ['drop', 'close', 'sweep', 'rush']

/** One part's numbers, filled in. */
export function readyPart(m: SignatureMove, p: MovePart): ReadyPart {
  const { preset, start: _s, from: _f, at: _a, when: _w, picture, motion: how, squares, turn, aim, spin, ghost, sound: _o, hit_sound: _h, recipe, ...knobs } = p
  const base = preset ? PRESETS[preset] : undefined
  const params = { ...(base ?? {}), ...Object.fromEntries(Object.entries(knobs).filter(([, v]) => v !== undefined)) } as EffectParams & { travel?: boolean }
  if (!picture) return { ...params, recipe: (recipe ?? base!.recipe) as AnyRecipe }
  const motion = how ?? 'bloom'
  return {
    ...params,
    recipe: 'drawn',
    particles: params.particles ?? 'none',
    shake: params.shake ?? (HEAVY.includes(motion) ? 0.3 : 0),
    drawn: {
      parts: m.pictures![picture].map((x) => ({ ...x, fill: x.fill && x.fill !== 'none' ? colorOf(x.fill, '#7f7f7f') : x.fill, edge: x.edge && x.edge !== 'none' ? colorOf(x.edge, '#140d08') : x.edge })),
      motion,
      squares: squares ?? (params.radius ? Math.min(14, (params.radius / 5) * 2) : 2),
      turn: turn ?? 0,
      aim: aim ?? ['fly', 'rush', 'sweep', 'close', 'reach'].includes(motion),
      spin: spin ?? 0,
      ghost: ghost ?? false
    }
  }
}

/** One effect of a move, and when it starts (ms at normal speed). `part`: which one of the move's parts. */
export interface TimedEffect {
  fx: ResolvedEffect
  start: number
  part: number
}

type P = { x: number; y: number }
/** Recipes that take several targets at once. */
export const MANY = new Set<AnyRecipe>(['chain', 'storm', 'strike', 'bardic', 'feature', 'arcane'])

export interface MoveSpots {
  caster: P
  target: P
  /** More creatures it was aimed at. */
  points?: P[]
  /** Every creature the blow caught. */
  caught: P[]
  miss: boolean
  feet?: number
}

/** Every part of a move but its blow, laid out between the caster and the target. */
export function otherParts(m: SignatureMove, o: MoveSpots): TimedEffect[] {
  const blow = blowOf(m)
  return m.parts.flatMap((p, part) => {
    if (part === blow || (p.when && (p.when === 'miss') !== o.miss) || (p.at === 'each' && o.miss)) return []
    const r = readyPart(m, p)
    return (p.at === 'each' ? o.caught : [p.at === 'caster' ? o.caster : o.target]).map((to) => {
      const fx = resolveEffect({ ...r, ...(o.miss && p.at !== 'caster' ? { miss: true } : {}) }, p.from === 'target' ? o.target : o.caster, to, o.feet)
      if (r.travel) fx.travel = true
      if (MANY.has(fx.recipe) && o.points?.length && (p.at ?? 'target') === 'target') fx.points = o.points
      return { fx, start: p.start ?? 0, part }
    })
  })
}

/** How long a whole move takes (ms at normal speed). */
export const moveMs = (parts: { fx: ResolvedEffect; start: number }[]): number => Math.max(...parts.map((x) => x.start + effectDuration(x.fx)))
