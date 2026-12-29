import { useEffect, useMemo, useState } from 'react'
import { cardSvg } from '../../shared/cardArt'
import type { MapPlaceView, PlacePage, RegionMapView, SceneCardView } from '../../shared/places'
import type { Attitude } from '../../shared/notes'
import type { ArtRecipe } from '../../shared/tokenArt'
import { Portrait } from './NotesViews'

export function NpcChip({ npc, face, onOpen }: { npc: SceneCardView['npcs'][number]; face?: ArtRecipe; onOpen: (id: string) => void }): JSX.Element {
  return (
    <button className={`card-npc ${npc.attitude ?? ''}`} onClick={() => onOpen(npc.id)} data-testid={`card-npc-${npc.id}`}>
      <Portrait card={{ name: npc.name, portrait: npc.portrait, attitude: npc.attitude as Attitude | undefined }} size={46} face={face} />
      <span className="card-npc-name">{npc.name}</span>
      {npc.attitude && <span className="card-npc-att">{npc.attitude}</span>}
    </button>
  )
}

/** What the player knows of a place on a map, opened by clicking it. */
export function PlaceWindow({
  map,
  place,
  faces,
  onClose,
  onRoute,
  onLore,
  onOpenNpc,
  onToast
}: {
  map: RegionMapView
  place: MapPlaceView
  faces: Record<string, ArtRecipe>
  onClose: () => void
  onRoute: () => void
  onLore?: (ref: string) => void
  onOpenNpc: (id: string) => void
  onToast: (m: string) => void
}): JSX.Element {
  const [page, setPage] = useState<PlacePage | null>(null)
  const [text, setText] = useState('')
  // The map is sent anew after every change on the table: look again only when they may have been somewhere.
  useEffect(() => {
    let live = true
    void window.tabletop.places.page(map.id, place.id).then((p) => live && setPage(p))
    return () => {
      live = false
    }
  }, [map.id, place.id, place.visited, place.card, map.log.length, map.party?.x, map.party?.y])
  const art = useMemo(() => (page?.scene ? cardSvg(page.scene.art, page.scene.id) : null), [page])

  const kind = place.mark ? place.mark[0].toUpperCase() + place.mark.slice(1) : null
  const been = !page ? null : page.here ? 'you are here now' : page.visited ? (page.last ? `you were last here on day ${page.last}` : 'you have been here') : 'you have not been here yet'
  const about = [place.note, ...(place.about?.split(/\n\s*\n/) ?? [])].map((s) => s?.trim()).filter(Boolean)
  const add = async (): Promise<void> => {
    const t = text.trim()
    if (!t) return
    const r = await window.tabletop.places.note(map.id, place.id, { action: 'add', text: t })
    if (r.ok) setText('')
    else onToast(r.error ?? 'That didn’t work.')
  }
  const remove = async (index: number, was: string): Promise<void> => {
    const r = await window.tabletop.places.note(map.id, place.id, { action: 'delete', index, was })
    if (!r.ok) onToast(r.error ?? 'That didn’t work.')
  }

  return (
    <section className="place-window" aria-label={place.name} data-testid="place-pop">
      <header>
        <div>
          <h1>{place.name}</h1>
          <span className="place-sub">{[kind, been].filter(Boolean).join(' · ')}</span>
        </div>
        <button onClick={onClose} aria-label="Close" data-testid="place-close">
          ×
        </button>
      </header>
      <div className="place-body">
        {art && <div className="scene-card-art" data-testid="place-art" dangerouslySetInnerHTML={{ __html: art }} />}
        {about.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
        {!!page?.people.length && (
          <>
            <h2>People you have met here</h2>
            <div className="card-npcs">
              {page.people.map((n) => (
                <NpcChip key={n.id} npc={n} face={faces[n.id]} onOpen={onOpenNpc} />
              ))}
            </div>
          </>
        )}
        <h2>Your notes</h2>
        {place.notes?.map((n, i) => (
          <div key={i} className="place-note" data-testid="place-note">
            <span>{n.text}</span>
            <button className="linkish" onClick={() => void remove(i, n.text)} aria-label="Remove this note">
              Remove
            </button>
          </div>
        ))}
        <div className="place-add">
          <input placeholder="Write a note about this place" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void add()} data-testid="place-note-text" />
          <button disabled={!text.trim()} onClick={() => void add()} data-testid="place-note-add">
            Add
          </button>
        </div>
      </div>
      <footer>
        <button className="primary" onClick={onRoute} data-testid="place-route">
          Plan a route here
        </button>
        {onLore && (
          <button onClick={() => onLore(place.lore ?? place.name)} data-testid="place-lore">
            Read about it
          </button>
        )}
      </footer>
    </section>
  )
}
