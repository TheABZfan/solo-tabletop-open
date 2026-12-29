import { z } from 'zod'
import { CardArtSchema } from './places'

/** A scene card the player has seen, as it looked when they were last there. */
export const VisitSchema = z.object({
  schemaVersion: z.literal(1),
  name: z.string().min(1).max(80),
  visits: z.number().int().min(1),
  /** Campaign days; unknown for scenes seen before the album was kept. */
  first: z.number().int().min(1).optional(),
  last: z.number().int().min(1).optional(),
  subtitle: z.string().max(120).optional(),
  mood: z.string().max(1200).optional(),
  art: CardArtSchema,
  things: z.array(z.string()).default([]),
  people: z.array(z.string()).default([])
})
export type Visit = z.infer<typeof VisitSchema>

export interface AlbumPage extends Omit<Visit, 'schemaVersion'> {
  id: string
  /** The map it is on, when the player has that map. */
  on?: string
}

/** "Millbrook · 4 visits, last on day 12" */
export function describePlace(p: AlbumPage): string {
  const times = p.visits > 1 ? `${p.visits} visits${p.last ? `, last on day ${p.last}` : ''}` : p.last ? `Day ${p.last}` : ''
  return [p.on, times].filter(Boolean).join(' · ')
}
