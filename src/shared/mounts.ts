/**
 * Riders: any token can ride a horse. Its own sprite (a person, a company look, the look the player chose)
 * is drawn sitting on a horse of the chosen coat, markings and barding, on the mount's bigger base.
 */

import { ANIMAL_PRESETS, ANIMAL_OPTIONS } from './creatures/animals'
import { partsOf } from './creatures/ancestries'
import type { Token } from './scene'
import type { ArtRecipe, CreatureArt } from './tokenArt'

export type Mount = NonNullable<Token['mount']>
export const MOUNT_KINDS = ['horse', 'pony', 'warhorse'] as const
export const BARDINGS = ['none', 'caparison', 'plate'] as const

/** Horse coats (presets of the animal template). */
export const HORSE_COATS = ['bay', 'chestnut', 'black', 'grey', 'white', 'dun', 'palomino', 'buckskin', 'roan', 'brown'] as const
/** Horse markings. */
export const HORSE_MARKINGS = ['none', 'blaze', 'socks', 'pinto', 'piebald', 'dapple', 'appaloosa'] as const

/** Names that ride by themselves (a token named "Blacks Rider 2" sits on a horse). */
export const RIDER_RE = /\b(rider|riders|horseman|horsemen|horsewoman|cavalry|cavalier|lancer|lancers|outrider|hussar|dragoon|mounted)\b/i

/** Says what is wrong with a mount, else null. */
export function checkMount(m: Partial<Mount>): string | null {
  if (m.coat && !ANIMAL_PRESETS[m.coat]) return `No horse coat "${m.coat}". Coats: ${HORSE_COATS.join(', ')}.`
  const marks = ANIMAL_OPTIONS.markings.values as readonly string[]
  if (m.markings && !marks.includes(m.markings)) return `No markings "${m.markings}". Horse markings: ${HORSE_MARKINGS.join(', ')}.`
  return null
}

/** Whether a sprite can sit on a horse: not a centaur (it is half horse already), an anadi or an animal. */
export function canRide(r: CreatureArt): boolean {
  if (r.template === 'animal' || r.template === 'vehicle' || r.template === 'boat') return false
  if (r.template !== 'person') return true
  const lower = partsOf(r.options ?? {}).lower
  return lower !== 'horse' && lower !== 'spider'
}

const ORDER = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan']

/** The token's size while riding: a horse is Large, a pony Medium (a bigger rider keeps its size). */
export function mountedSize(size: string, kind: Mount['kind']): string {
  const want = kind === 'pony' ? 'medium' : 'large'
  return ORDER.indexOf(size) >= ORDER.indexOf(want) ? size : want
}

function hash(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36)
}

/**
 * Riders on the map: a token with a mount (or named as a rider) wears its own sprite sitting on the
 * horse, under a key of its own, and shows at the mount's size. Pictures that are not sprites (a disc
 * look) stay as they are.
 */
export function applyMounts<T extends { id: string; art?: string; size: string }>(
  scene: { tokens: T[] },
  art: Record<string, ArtRecipe>,
  mountOf: (id: string) => Mount | undefined
): void {
  scene.tokens = scene.tokens.map((tk) => {
    const m = mountOf(tk.id)
    const own = tk.art ? art[tk.art] : undefined
    if (!m || !own || own.kind !== 'creature' || !canRide(own)) return tk
    const recipe: CreatureArt = { ...own, mount: { kind: m.kind, ...(m.coat ? { coat: m.coat } : {}), ...(m.markings ? { markings: m.markings } : {}), ...(m.barding ? { barding: m.barding } : {}) } }
    const key = `${tk.art}~ride-${hash(JSON.stringify(recipe.mount))}`
    art[key] = recipe
    return { ...tk, art: key, size: mountedSize(tk.size, m.kind) }
  })
}
