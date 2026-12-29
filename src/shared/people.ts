import type { NpcCard } from './notes'
import type { RegionMapView, SceneCardView } from './places'

/** What the People page needs to know about where the party is. */
export interface WhereAbouts {
  card: Pick<SceneCardView, 'name' | 'subtitle'> | null
  maps: Pick<RegionMapView, 'name' | 'kind' | 'places' | 'party' | 'width' | 'height'>[]
}

export interface PeopleGroup {
  name: string
  cards: NpcCard[]
  here?: boolean
}

export const WITH_YOU = 'Travelling with you'
const NOWHERE = 'Somewhere else'
const norm = (s: string): string => s.trim().toLowerCase()
const has = (text: string, name: string): boolean => new RegExp(`(^|[^\\p{L}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'iu').test(text)

/**
 * The place a card's location line belongs under. "The Drowned Lantern, Millbrook" goes under Millbrook when that is a
 * place on one of the player's maps, or when others live there too; else the line stands as written.
 */
export function placeOf(location: string | undefined, known: string[], others: string[]): string | null {
  const loc = location?.trim()
  if (!loc) return null
  // The longest name wins: "Greyhaven Docks" before "Greyhaven".
  const named = known.filter((k) => has(loc, k)).sort((a, b) => b.length - a.length)[0]
  if (named) return named
  const last = loc.split(',').pop()!.trim()
  if (last !== loc && others.filter((o) => norm(o.split(',').pop()!) === norm(last)).length > 1) return last
  return loc
}

/** The place the party is at: named on the scene card, or the marker's spot on a map. */
function whereNow(names: string[], w: WhereAbouts | null): string | undefined {
  if (!w) return undefined
  const line = w.card ? `${w.card.name} ${w.card.subtitle ?? ''}` : ''
  const said = names.find((n) => line && has(line, n))
  if (said) return said
  for (const m of w.maps) {
    if (!m.party) continue
    const near = m.places
      .map((p) => ({ name: p.name, d: Math.hypot(p.x - m.party!.x, p.y - m.party!.y) }))
      .sort((a, b) => a.d - b.d)[0]
    const found = near && near.d <= Math.max(m.width, m.height) * 0.02 ? names.find((n) => norm(n) === norm(near.name)) : undefined
    if (found) return found
  }
  return undefined
}

/** People under headings: the companions first, then where the party is, then the rest by name; unknown last. */
export function groupPeople(cards: NpcCard[], o: { by: 'place' | 'attitude' | 'faction' | 'none'; companions: string[]; places: WhereAbouts | null; everyone: NpcCard[] }): PeopleGroup[] {
  if (!cards.length) return []
  if (o.by === 'none') return [{ name: '', cards }]
  const groups = new Map<string, PeopleGroup>()
  const add = (name: string, c: NpcCard): void => {
    const key = norm(name)
    const g = groups.get(key) ?? { name, cards: [] }
    g.cards.push(c)
    groups.set(key, g)
  }
  const known = (o.places?.maps ?? []).flatMap((m) => [...m.places.map((p) => p.name), ...(m.kind === 'city' ? [m.name] : [])])
  const lines = o.everyone.map((c) => c.location ?? '').filter(Boolean)
  const last = o.by === 'place' ? NOWHERE : o.by === 'faction' ? 'On their own' : 'Neutral'
  const word = { friendly: 'Friendly', neutral: 'Neutral', hostile: 'Hostile' }
  for (const c of cards) {
    if (o.by === 'place' && o.companions.includes(c.id)) add(WITH_YOU, c)
    else add((o.by === 'place' ? placeOf(c.location, known, lines) : o.by === 'faction' ? c.faction?.trim() : word[c.attitude ?? 'neutral']) || last, c)
  }
  const out = [...groups.values()]
  const here = o.by === 'place' ? whereNow(out.map((g) => g.name).filter((n) => n !== WITH_YOU && n !== NOWHERE), o.places) : undefined
  for (const g of out) if (here && g.name === here) g.here = true
  const rank = (g: PeopleGroup): number => (g.name === WITH_YOU ? 0 : g.here ? 1 : g.name === last ? 3 : 2)
  return out.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
}
