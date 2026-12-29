import type { AlbumPage } from '../shared/album'
import type { Table } from './table'
import { cardViewFor } from './places'

// The album: every scene card the player has been shown, as it looked then (visited/<card>.json). A card the GM has
// prepared but not shown never gets in, and changes made to a card since are not given away.

/** The player is looking at this card now: count the visit (unless it was already up) and keep what they see. */
export async function noteVisit(t: Table, cardId: string, again = false): Promise<void> {
  const v = cardViewFor(t, cardId)
  if (!v) return
  const day = t.campaign.current?.day ?? 1
  const old = t.visits.get(cardId)
  await t.visits.save(cardId, {
    schemaVersion: 1,
    name: v.name,
    visits: (old?.visits ?? 0) + (again && old ? 0 : 1),
    first: old?.first ?? day,
    last: day,
    ...(v.subtitle ? { subtitle: v.subtitle } : {}),
    ...(v.mood ? { mood: v.mood } : {}),
    art: v.art,
    things: v.things,
    people: v.npcs.map((n) => n.name)
  })
}

export function albumPages(t: Table): AlbumPage[] {
  const maps = t.maps.entries().filter(([, m]) => m.revealed)
  return t.visits
    .entries()
    .map(([id, v]) => {
      const { schemaVersion: _v, ...rest } = v
      // The town or region it is on: a map the player has with this card pinned to a place they can see.
      const on = maps.find(([, m]) => m.places.some((p) => !p.hidden && p.card?.toLowerCase() === id))?.[1].name
      return { id, ...rest, ...(on ? { on } : {}) }
    })
    .sort((a, b) => (b.last ?? 0) - (a.last ?? 0) || a.name.localeCompare(b.name))
}

/**
 * A campaign from before the album: the session logs say which scenes were shown ("The scene: The Drowned Lantern.").
 * Only the name and the picture are kept for those, since the card may have been written on since.
 */
export async function fillAlbum(t: Table): Promise<void> {
  if (t.visits.ids().length) return
  const seen = new Map<string, number>()
  for (const tab of t.notes.tabs())
    if (tab.sessionLog) for (const m of tab.body.matchAll(/^- \*\*\d\d:\d\d\*\* The scene: (.+)\.$/gm)) seen.set(m[1].toLowerCase(), (seen.get(m[1].toLowerCase()) ?? 0) + 1)
  if (!seen.size) return
  for (const [id, c] of t.cards.entries()) {
    const visits = seen.get(c.name.toLowerCase())
    if (visits) await t.visits.save(id, { schemaVersion: 1, name: c.name, visits, ...(c.subtitle ? { subtitle: c.subtitle } : {}), art: c.art ?? { layout: 'blank' }, things: [], people: [] })
  }
}

