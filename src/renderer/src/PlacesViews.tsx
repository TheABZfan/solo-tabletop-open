import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { useKept } from './keep'
import type { PlacesState } from '../../shared/ipc'
import type { SheetsState } from '../../shared/sheet'
import { cardSvg } from '../../shared/cardArt'
import { mapLayers, partyPin } from '../../shared/mapArt'
import { placeBadges } from '../../shared/placeBadge'
import {
  CoinError,
  daysText,
  describePurse,
  formatCoins,
  pay,
  routeMiles,
  travelDays,
  type CardArt,
  type Coin,
  type MapPlaceView,
  type RegionMapView,
  type SceneCardView,
  type SellOffer,
  type WareView,
  mapImageUrl
} from '../../shared/places'
import { describePlace, type AlbumPage } from '../../shared/album'
import type { ArtRecipe } from '../../shared/tokenArt'
import { audio } from './audio/engine'
import { ChestIcon, LootBox } from './LootPanel'
import type { LootState } from '../../shared/loot'
import { FloatingDialog } from './FloatingDialog'
import { LivingPicture } from './LivingPicture'
import { NpcChip, PlaceWindow } from './PlaceWindow'

// ---------------------------------------------------------------- scene cards

interface BuyProps {
  card: SceneCardView
  ware: WareView
  sheets: SheetsState
  currency: Coin[]
  onClose: () => void
  onDone: (msg: string) => void
  onError: (msg: string) => void
}

function BuyDialog({ card, ware, sheets, currency, onClose, onDone, onError }: BuyProps): JSX.Element {
  const [n, setN] = useState(1)
  const [busy, setBusy] = useState(false)
  const pc = sheets.sheets.find((s) => s.kind === 'pc')
  const purse: Record<string, number> = {}
  for (const c of currency) purse[c.key] = Number(pc?.values[c.key] ?? 0) || 0
  const max = ware.stock ?? 99
  const cost = ware.cost * n
  let after: string
  let short = false
  try {
    after = describePurse(pay(purse, cost, currency), currency)
  } catch (err) {
    if (!(err instanceof CoinError)) throw err
    after = 'not enough'
    short = true
  }
  const buy = async (): Promise<void> => {
    setBusy(true)
    const r = await window.tabletop.places.buy(card.id, ware.id, n)
    setBusy(false)
    if (r.ok) {
      audio.playNamed('coin', 0.8)
      onDone(r.text ?? 'Bought.')
    } else onError(r.error ?? 'That didn’t work.')
  }
  return (
    <FloatingDialog title={`Buy ${ware.name}`} label={`Buy ${ware.name}`} className="buy-dialog" testId="buy-dialog" onClose={onClose}>
        {ware.description && <p className="muted small">{ware.description}</p>}
        <label className="buy-row">
          How many{ware.bundle > 1 ? ` (${ware.bundle} each)` : ''}:
          <input type="number" min={1} max={max} value={n} onChange={(e) => setN(Math.max(1, Math.min(max, Math.floor(Number(e.target.value) || 1))))} data-testid="buy-count" />
        </label>
        <div className="buy-sum">
          <div>
            Price: <b>{formatCoins(cost, currency)}</b>
          </div>
          <div>
            Your coins: {describePurse(purse, currency)} → <b className={short ? 'warn' : ''}>{after}</b>
          </div>
        </div>
        <div className="dialog-buttons">
          <button onClick={onClose}>Cancel</button>
          <button className="primary" disabled={busy || short || !pc} onClick={() => void buy()} data-testid="buy-confirm">
            Buy
          </button>
        </div>
    </FloatingDialog>
  )
}

/** What the shop gives for the player's own things. Odd ones are a question for the shopkeeper, which the GM answers. */
function SellList({ card, sheets, currency, onToast }: { card: SceneCardView; sheets: SheetsState; currency: Coin[]; onToast: (m: string) => void }): JSX.Element {
  const [offers, setOffers] = useState<SellOffer[] | null>(null)
  const [busy, setBusy] = useState(false)
  // Asked again whenever their sheet or the shop changes (a sale, an Undo, a new rate).
  useEffect(() => {
    let live = true
    void window.tabletop.places.offers(card.id).then((o) => live && setOffers(o))
    return () => {
      live = false
    }
  }, [card, sheets])
  const buys = card.shop?.buys
  const sell = (o: SellOffer, count: number): void => {
    setBusy(true)
    void window.tabletop.places.sell(card.id, o.id, count).then((r) => {
      setBusy(false)
      if (r.ok) audio.playNamed('coin', 0.8)
      onToast(r.ok ? (r.text ?? 'Sold.') : (r.error ?? 'That didn’t work.'))
    })
  }
  const ask = (o: SellOffer): void => {
    void window.tabletop.table.tell(`I ask what they would give me for my ${o.name}.`).then((r) => onToast(r === 'off' ? "The GM console isn't running, so the GM didn't hear that." : `You ask about the ${o.name}.`))
  }
  return (
    <>
      <p className="muted small">
        {buys?.note ?? (buys ? `Pays ${buys.rate === 0.5 ? 'half' : `${Math.round(buys.rate * 100)}%`} of the price new.` : 'No set prices here: ask, and haggle.')}
      </p>
      <table className="wares" data-testid="sell-list">
        <tbody>
          {(offers ?? []).map((o) => (
            <tr key={o.id} data-testid={`sell-${o.id}`}>
              <td>
                {o.name}
                {o.qty > 1 && <span className="muted"> ×{o.qty}</span>}
                {o.equipped && <span className="muted small"> (you are using it)</span>}
                {o.notes && <div className="muted small">{o.notes}</div>}
              </td>
              <td className="price">{o.each !== null && Math.floor(o.each) >= 1 ? formatCoins(Math.floor(o.each), currency) : ''}</td>
              <td className="stock">{o.refused ? "won't buy it" : o.cost ? `${formatCoins(o.cost, currency)} new` : ''}</td>
              <td className="sell-buttons">
                {o.refused ? null : o.each === null ? (
                  <button onClick={() => ask(o)} title="Ask the shopkeeper; the GM answers" data-testid={`ask-${o.id}`}>
                    Ask
                  </button>
                ) : (
                  <>
                    {o.each >= 1 && (
                      <button disabled={busy} onClick={() => sell(o, 1)} data-testid={`sell-one-${o.id}`}>
                        Sell{o.qty > 1 ? ' 1' : ''}
                      </button>
                    )}
                    {o.qty > 1 && o.each * o.qty >= 1 && (
                      <button disabled={busy} onClick={() => sell(o, o.qty)} title={formatCoins(Math.floor(o.each * o.qty), currency)}>
                        All {o.qty}
                      </button>
                    )}
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {offers?.length === 0 && <p className="muted">You have nothing to sell.</p>}
      <p className="muted small">Undo on your sheet takes a sale back.</p>
    </>
  )
}

export function SceneCardPage({
  card,
  places,
  sheets,
  onOpenNpc,
  onRules,
  onToast,
  nowPlaying,
  loot,
  faces
}: {
  card: SceneCardView
  places: PlacesState
  sheets: SheetsState
  onOpenNpc: (id: string) => void
  onRules: (name: string) => void
  onToast: (msg: string) => void
  nowPlaying: string
  loot?: LootState
  /** Sprites for the people here, by card id. */
  faces: Record<string, ArtRecipe>
}): JSX.Element {
  const piles = (loot?.piles ?? []).filter((p) => p.place && 'card' in p.place && p.place.card.toLowerCase() === card.id.toLowerCase())
  const [buying, setBuying] = useState<WareView | null>(null)
  const [selling, setSelling] = useState(false)
  useEffect(() => setSelling(false), [card.id])
  return (
    <div className="notes-view scene-card" data-testid="scene-card">
      <article className="scene-card-page">
        <header className="scene-card-head">
          <h1 data-testid="scene-card-name">{card.name}</h1>
          {card.subtitle && <div className="scene-card-sub">{card.subtitle}</div>}
        </header>
        <LivingPicture art={card.art} id={card.id} />
        {card.mood && <p className="scene-card-mood">{card.mood}</p>}
        <div className={`scene-card-cols${card.shop ? ' with-shop' : ''}`}>
          {card.npcs.length > 0 && (
            <section>
              <h2>Who’s here</h2>
              <div className="card-npcs">
                {card.npcs.map((n) => (
                  <NpcChip key={n.id} npc={n} face={faces[n.id]} onOpen={onOpenNpc} />
                ))}
              </div>
            </section>
          )}
          {card.things.length > 0 && (
            <section>
              <h2>Things here</h2>
              <ul className="card-things">
                {card.things.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </section>
          )}
          {card.shop && (
            <section className="card-shop" data-testid="card-shop">
              <h2>{card.shop.name ?? 'For sale'}</h2>
              <div className="shop-tabs" role="tablist">
                <button role="tab" aria-selected={!selling} className={selling ? '' : 'active'} onClick={() => setSelling(false)} data-testid="shop-buy">
                  Buy
                </button>
                <button role="tab" aria-selected={selling} className={selling ? 'active' : ''} onClick={() => setSelling(true)} data-testid="shop-sell">
                  Sell
                </button>
              </div>
              {selling ? (
                <SellList card={card} sheets={sheets} currency={places.currency} onToast={onToast} />
              ) : (
              <>
              {card.shop.note && <p className="muted small">{card.shop.note}</p>}
              <table className="wares">
                <tbody>
                  {card.shop.wares.map((w) => (
                    <tr key={w.id} data-testid={`ware-${w.id}`}>
                      <td>
                        {w.rules ? (
                          <button className="linkish" onClick={() => onRules(w.rules!)}>
                            {w.name}
                          </button>
                        ) : (
                          w.name
                        )}
                        {w.bundle > 1 && <span className="muted"> ({w.bundle})</span>}
                        {w.description && <div className="muted small">{w.description}</div>}
                      </td>
                      <td className="price">{w.price}</td>
                      <td className="stock">{w.stock === null ? '' : w.stock === 0 ? 'sold out' : `${w.stock} left`}</td>
                      <td>
                        <button disabled={w.stock === 0} onClick={() => setBuying(w)} data-testid={`buy-${w.id}`}>
                          Buy
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </>
              )}
            </section>
          )}
        </div>
        {nowPlaying && <div className="card-playing">♪ {nowPlaying}</div>}
        {loot &&
          piles.map((p) => (
            <section key={p.id} className="card-loot" data-testid="card-loot" data-pile-id={p.id}>
              <h2>
                <ChestIcon /> {p.name}
              </h2>
              <LootBox pile={p} loot={loot} sheets={sheets} onToast={onToast} onRules={onRules} />
            </section>
          ))}
      </article>
      {buying && (
        <BuyDialog
          card={card}
          ware={buying}
          sheets={sheets}
          currency={places.currency}
          onClose={() => setBuying(null)}
          onDone={(m) => {
            setBuying(null)
            onToast(m)
          }}
          onError={onToast}
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------- region maps

export interface RegionMapHandle {
  /** Walk the party marker along a route (miles). */
  travel(path: [number, number][], ms: number): Promise<void>
}

type Mode = 'look' | 'route' | 'pin'

const fmt = (n: number): string => (Math.round(n * 10) / 10).toString()

/** How near a place a click must be, in pixels on the screen. */
const CLICK_PX = 26
/** The place window's widest, with its margins (theme.css). */
const PLACE_WINDOW = 446

interface MapPanelProps {
  onToast: (m: string) => void
  onLore?: (ref: string) => void
  onOpenNpc: (id: string) => void
  /** Sprites for the people at a place, by card id. */
  faces: Record<string, ArtRecipe>
}

export const RegionMapPanel = forwardRef<RegionMapHandle, MapPanelProps & { map: RegionMapView; reference?: boolean }>(function RegionMapPanel(
  { map, onToast, reference, onLore, onOpenNpc, faces },
  ref
): JSX.Element {
  const layers = useMemo(() => mapLayers(map, map.image ? mapImageUrl(map.image) : undefined), [map.id, map.features, map.places, map.width, map.height, map.seed, map.name, map.kind, map.image, map.town]) // eslint-disable-line react-hooks/exhaustive-deps
  const svgRef = useRef<SVGSVGElement>(null)
  const [vb, setVb] = useKept(`map:${map.id}:${reference ? 'tab' : 'table'}`, { x: 0, y: 0, w: layers.width, h: layers.height })
  const [mode, setMode] = useState<Mode>('look')
  const [route, setRoute] = useState<{ x: number; y: number }[]>([])
  /** The route's last point is where they are going: more points go in before it. */
  const [routeTo, setRouteTo] = useState(false)
  const [pinAt, setPinAt] = useState<{ x: number; y: number } | null>(null)
  const [pinText, setPinText] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const [openPin, setOpenPin] = useState<number | null>(null)
  const [marker, setMarker] = useState<{ x: number; y: number } | null>(map.party)
  const [trail, setTrail] = useState<[number, number][] | null>(null)
  const [showLog, setShowLog] = useState(!reference)
  const animating = useRef(false)
  const drag = useRef<{ x: number; y: number; vb: typeof vb; moved: boolean } | null>(null)
  const unit = Math.max(layers.width, layers.height) / 1000
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  useEffect(() => {
    const svg = svgRef.current!
    const watch = new ResizeObserver(() => setSize({ w: svg.clientWidth, h: svg.clientHeight }))
    watch.observe(svg)
    return () => watch.disconnect()
  }, [])
  /** Drawing units to a pixel on the screen. */
  const perPx = size?.w && size.h ? Math.max(vb.w / size.w, vb.h / size.h) : unit
  const badges = useMemo(() => placeBadges(map, layers.scale, perPx, picked), [map, layers.scale, perPx, picked])

  useEffect(() => setVb({ x: 0, y: 0, w: layers.width, h: layers.height }), [map.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!animating.current) setMarker(map.party)
  }, [map.party?.x, map.party?.y]) // eslint-disable-line react-hooks/exhaustive-deps

  useImperativeHandle(ref, () => ({
    travel(path, ms) {
      if (path.length < 2) return Promise.resolve()
      animating.current = true
      const legs = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]))
      const total = legs.reduce((a, b) => a + b, 0) || 1
      const start = performance.now()
      setTrail([path[0]])
      return new Promise<void>((resolve) => {
        const tick = (): void => {
          const t = Math.min(1, (performance.now() - start) / ms)
          const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
          let d = e * total
          let i = 0
          while (i < legs.length - 1 && d > legs[i]) d -= legs[i++]
          const k = legs[i] ? Math.min(1, d / legs[i]) : 1
          const x = path[i][0] + (path[i + 1][0] - path[i][0]) * k
          const y = path[i][1] + (path[i + 1][1] - path[i][1]) * k
          setMarker({ x, y })
          setTrail([...path.slice(0, i + 1), [x, y]])
          if (t < 1) requestAnimationFrame(tick)
          else {
            animating.current = false
            setTimeout(() => setTrail(null), 2500)
            resolve()
          }
        }
        requestAnimationFrame(tick)
      })
    }
  }))

  const toMap = useCallback(
    (e: { clientX: number; clientY: number }): { x: number; y: number } => {
      const svg = svgRef.current!
      const r = svg.getBoundingClientRect()
      const s = Math.max(vb.w / r.width, vb.h / r.height)
      const ox = (r.width * s - vb.w) / 2
      const oy = (r.height * s - vb.h) / 2
      return { x: (vb.x + (e.clientX - r.left) * s - ox) / layers.scale, y: (vb.y + (e.clientY - r.top) * s - oy) / layers.scale }
    },
    [vb, layers.scale]
  )

  const onWheel = (e: React.WheelEvent): void => {
    const p = toMap(e)
    const k = e.deltaY > 0 ? 1.15 : 1 / 1.15
    const w = Math.min(layers.width * 1.5, Math.max(layers.width / 12, vb.w * k))
    const h = (w / vb.w) * vb.h
    const px = p.x * layers.scale
    const py = p.y * layers.scale
    setVb({ x: px - ((px - vb.x) * w) / vb.w, y: py - ((py - vb.y) * h) / vb.h, w, h })
  }
  const onDown = (e: React.MouseEvent): void => {
    drag.current = { x: e.clientX, y: e.clientY, vb, moved: false }
  }
  const onMove = (e: React.MouseEvent): void => {
    const d = drag.current
    if (!d) return
    const r = svgRef.current!.getBoundingClientRect()
    const s = Math.max(d.vb.w / r.width, d.vb.h / r.height)
    const dx = (e.clientX - d.x) * s
    const dy = (e.clientY - d.y) * s
    if (Math.abs(dx) + Math.abs(dy) > 3 * s) d.moved = true
    if (d.moved) setVb({ ...d.vb, x: d.vb.x - dx, y: d.vb.y - dy })
  }
  /** The marker they clicked on, else the nearest place within reach (a town's great buildings are easier to hit). */
  const placeAt = (e: React.MouseEvent, p: { x: number; y: number }): MapPlaceView | null => {
    const badge = (e.target as Element).closest('[data-place]')?.getAttribute('data-place')
    if (badge) return map.places.find((pl) => pl.id === badge) ?? null
    const reach = Math.max((CLICK_PX * perPx) / layers.scale, map.town ? map.width / 50 : 0)
    let best: MapPlaceView | null = null
    let least = reach
    for (const pl of map.places) {
      const d = Math.hypot(pl.x - p.x, pl.y - p.y)
      if (d < least) {
        least = d
        best = pl
      }
    }
    return best
  }
  /** Slide the map so the place stands beside its window (right in the Maps tab, left on the table). */
  const clearOfWindow = (p: MapPlaceView): void => {
    const r = svgRef.current!.getBoundingClientRect()
    const free = r.width - PLACE_WINDOW
    if (free < 120) return
    const px = r.width / 2 + (p.x * layers.scale - vb.x - vb.w / 2) / perPx
    const under = reference ? px > free - 60 : px < PLACE_WINDOW + 60
    if (under) setVb((v) => ({ ...v, x: v.x + (px - (reference ? free / 2 : PLACE_WINDOW + free / 2)) * perPx }))
  }
  const onUp = (e: React.MouseEvent): void => {
    const d = drag.current
    drag.current = null
    if (d?.moved) return
    const p = toMap(e)
    if (p.x < 0 || p.y < 0 || p.x > map.width || p.y > map.height) return
    if (mode === 'route') {
      // Snap to a place when close.
      const near = placeAt(e, p)
      const at = near ? { x: near.x, y: near.y } : p
      setRoute((r) => (routeTo ? [...r.slice(0, -1), at, r[r.length - 1]] : [...r, at]))
    } else if (mode === 'pin') {
      setPinAt(p)
      setPinText('')
    } else {
      const near = placeAt(e, p)
      setPicked(near?.id ?? null)
      setOpenPin(null)
      if (near) clearOfWindow(near)
    }
  }

  const startRoute = (route: { x: number; y: number }[], to: boolean): void => {
    setRoute(route)
    setRouteTo(to)
  }
  const miles = routeMiles(route)
  const sendRoute = async (): Promise<void> => {
    const r = await window.tabletop.places.route(map.id, route)
    if (r.ok) {
      onToast('Route sent to the GM.')
      startRoute([], false)
      setMode('look')
    } else onToast(r.error ?? 'That didn’t work.')
  }
  const savePin = async (): Promise<void> => {
    if (!pinAt || !pinText.trim()) return
    const r = await window.tabletop.places.pin(map.id, { action: 'add', x: pinAt.x, y: pinAt.y, text: pinText.trim() })
    if (r.ok) {
      setPinAt(null)
      setMode('look')
    } else onToast(r.error ?? 'That didn’t work.')
  }
  const place = picked ? map.places.find((p) => p.id === picked) : null
  const S = layers.scale
  const pts = (list: { x: number; y: number }[] | [number, number][]): string =>
    (list as ({ x: number; y: number } | [number, number])[]).map((p) => (Array.isArray(p) ? `${p[0] * S},${p[1] * S}` : `${p.x * S},${p.y * S}`)).join(' ')

  return (
    <div className={`region-map ${reference ? 'reference' : ''}`} data-testid="region-map" data-map={map.id}>
      <div className="region-tools">
        <button className={mode === 'look' ? 'on' : ''} onClick={() => setMode('look')}>
          Look
        </button>
        <button className={mode === 'route' ? 'on' : ''} onClick={() => setMode('route')} data-testid="map-route">
          Measure / plan a route
        </button>
        <button className={mode === 'pin' ? 'on' : ''} onClick={() => setMode('pin')} data-testid="map-pin">
          Pin a note
        </button>
        <button onClick={() => setVb({ x: 0, y: 0, w: layers.width, h: layers.height })}>Whole map</button>
        <span className="spacer" />
        <button className={showLog ? 'on' : ''} onClick={() => setShowLog((s) => !s)} data-testid="map-log-toggle">
          Travel log
        </button>
      </div>
      <svg
        ref={svgRef}
        className={`region-svg mode-${mode}`}
        viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        preserveAspectRatio="xMidYMid meet"
        onWheel={onWheel}
        onMouseDown={onDown}
        onMouseMove={onMove}
        onMouseUp={onUp}
        onMouseLeave={() => (drag.current = null)}
        data-testid="region-svg"
      >
        <defs dangerouslySetInnerHTML={{ __html: layers.defs }} />
        <g dangerouslySetInnerHTML={{ __html: layers.body }} />
        {trail && trail.length > 1 && <polyline points={pts(trail)} fill="none" stroke="#7d2a1a" strokeWidth={3 * perPx} strokeDasharray={`${6 * perPx} ${5 * perPx}`} />}
        <g dangerouslySetInnerHTML={{ __html: badges }} />
        {map.pins.map((p) => (
          <g
            key={p.index}
            className={`map-pin ${p.by}`}
            transform={`translate(${p.x * S},${p.y * S})`}
            onMouseUp={(e) => {
              e.stopPropagation()
              setOpenPin(openPin === p.index ? null : p.index)
            }}
            data-testid={`pin-${p.index}`}
          >
            <circle r={6 * perPx} fill={p.by === 'player' ? '#2f5d6c' : '#7d2a1a'} stroke="#3a2a18" strokeWidth={1.5 * perPx} />
            <title>{p.text}</title>
          </g>
        ))}
        {marker && <g dangerouslySetInnerHTML={{ __html: partyPin(map, marker, S, perPx) }} data-testid="party-marker" data-x={fmt(marker.x)} data-y={fmt(marker.y)} />}
        {route.length > 0 && (
          <g className="route">
            <polyline points={pts(route)} fill="none" stroke="#2f5d6c" strokeWidth={3 * perPx} strokeDasharray={`${8 * perPx} ${4 * perPx}`} />
            {route.map((p, i) => (
              <circle key={i} cx={p.x * S} cy={p.y * S} r={4 * perPx} fill="#2f5d6c" />
            ))}
          </g>
        )}
        {pinAt && <circle cx={pinAt.x * S} cy={pinAt.y * S} r={6 * perPx} fill="#2f5d6c" opacity={0.6} />}
      </svg>
      {mode === 'route' && (
        <div className="route-box" data-testid="route-box">
          {route.length < 2 ? (
            <span>{routeTo ? 'Now click where you set out from.' : 'Click places or spots on the map to plan a route.'}</span>
          ) : (
            <span data-testid="route-miles">
              {miles} miles: {daysText(travelDays(miles, 'normal'))} at a normal pace ({daysText(travelDays(miles, 'fast'))} fast, {daysText(travelDays(miles, 'slow'))} slow)
            </span>
          )}
          <button disabled={!route.length} onClick={() => (routeTo && route.length > 1 ? setRoute((r) => [...r.slice(0, -2), r[r.length - 1]]) : startRoute(route.slice(0, -1), false))}>
            Undo point
          </button>
          <button disabled={!route.length} onClick={() => startRoute([], false)}>
            Clear
          </button>
          <button className="primary" disabled={route.length < 2} onClick={() => void sendRoute()} data-testid="route-send">
            Tell the GM
          </button>
        </div>
      )}
      {pinAt && (
        <div className="route-box" data-testid="pin-box">
          <input autoFocus placeholder="Your note" value={pinText} maxLength={200} onChange={(e) => setPinText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void savePin()} data-testid="pin-text" />
          <button onClick={() => setPinAt(null)}>Cancel</button>
          <button className="primary" disabled={!pinText.trim()} onClick={() => void savePin()} data-testid="pin-save">
            Pin it
          </button>
        </div>
      )}
      {openPin !== null && map.pins.find((p) => p.index === openPin) && (
        <div className="place-pop" data-testid="pin-pop">
          {map.pins.find((p) => p.index === openPin)!.text}
          <div className="muted small">{map.pins.find((p) => p.index === openPin)!.by === 'player' ? 'Your note' : 'GM note'}</div>
          {map.pins.find((p) => p.index === openPin)!.by === 'player' && (
            <button
              onClick={() => {
                const p = map.pins.find((x) => x.index === openPin)!
                void window.tabletop.places.pin(map.id, { action: 'delete', index: p.index, was: p.text }).then((r) => !r.ok && onToast(r.error ?? 'That didn’t work.'))
                setOpenPin(null)
              }}
            >
              Remove
            </button>
          )}
        </div>
      )}
      {place && mode === 'look' && (
        <PlaceWindow
          key={place.id}
          map={map}
          place={place}
          faces={faces}
          onClose={() => setPicked(null)}
          onRoute={() => {
            const to = { x: place.x, y: place.y }
            const away = map.party && Math.hypot(map.party.x - to.x, map.party.y - to.y) > 0.01
            startRoute(away ? [{ x: map.party!.x, y: map.party!.y }, to] : [to], true)
            setMode('route')
          }}
          onLore={onLore}
          onOpenNpc={onOpenNpc}
          onToast={onToast}
        />
      )}
      {showLog && !(place && mode === 'look' && reference) && (
        <aside className="travel-log" data-testid="travel-log">
          <h3>Travel log</h3>
          {!map.log.length && <div className="muted small">No travel yet.</div>}
          <ol reversed>
            {[...map.log].reverse().map((l, i) => (
              <li key={i}>
                <b>Day {l.day}</b>
                {l.days > 1 ? `–${l.day + Math.ceil(l.days) - 1}` : ''}: {l.from === l.to ? l.from : `${l.from} → ${l.to}`}
                {l.miles > 0 && `, ${l.miles} mi`}
                {l.pace && l.miles > 0 ? ` (${l.pace})` : ''}
                {l.weather && <span className="weather"> · {l.weather}</span>}
                {l.note && <div className="muted small">{l.note}</div>}
              </li>
            ))}
          </ol>
        </aside>
      )}
    </div>
  )
})

// ---------------------------------------------------------------- the Maps tab

/** Every scene the player has been to, as it looked. Looking again changes nothing on the table and tells nobody. */
function Album({ tabs }: { tabs: JSX.Element }): JSX.Element {
  const [pages, setPages] = useState<AlbumPage[] | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    const off = window.tabletop.places.onAlbum(setPages)
    void window.tabletop.places.album().then((p) => live && setPages((cur) => cur ?? p))
    return () => {
      live = false
      off()
    }
  }, [])
  const open = pages?.find((p) => p.id === openId)
  if (open)
    return (
      <div className="notes-view album" data-testid="album-page">
        <button className="back" onClick={() => setOpenId(null)} data-testid="album-back">
          ‹ All places
        </button>
        <article className="scene-card-page">
          <header className="scene-card-head">
            <h1>{open.name}</h1>
            {open.subtitle && <div className="scene-card-sub">{open.subtitle}</div>}
          </header>
          <AlbumPicture page={open} />
          {open.mood && <p className="scene-card-mood">{open.mood}</p>}
          <p className="muted">
            {describePlace(open)}
            {open.people.length > 0 && ` · With ${open.people.join(', ')}`}
          </p>
          {open.things.length > 0 && (
            <ul className="card-things">
              {open.things.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          )}
        </article>
      </div>
    )
  return (
    <div className="notes-view album" data-testid="album">
      <div className="album-head">
        {tabs}
        <span className="muted">Every scene you have been to. Click one to look at it again; the table stays where it is.</span>
      </div>
      <div className="album-grid">
        {(pages ?? []).map((p) => (
          <button key={p.id} className="album-card" onClick={() => setOpenId(p.id)} data-testid="album-card" data-card-id={p.id}>
            <AlbumPicture page={p} />
            <b>{p.name}</b>
            <span className="muted small">{describePlace(p) || p.subtitle}</span>
          </button>
        ))}
      </div>
      {pages?.length === 0 && <div className="muted">Nowhere yet. The places the GM shows you as pictures are kept here.</div>}
    </div>
  )
}

function AlbumPicture({ page }: { page: AlbumPage }): JSX.Element {
  const svg = useMemo(() => cardSvg(page.art, page.id), [page.art, page.id])
  return <div className="scene-card-art" dangerouslySetInnerHTML={{ __html: svg }} />
}

export function MapsView({
  maps,
  fresh,
  ...panel
}: MapPanelProps & {
  maps: RegionMapView[]
  fresh: Set<string>
}): JSX.Element {
  const [openId, setOpenId] = useKept<string | null>('maps:open', maps[0]?.id ?? null)
  const [album, setAlbum] = useKept('maps:album', false)
  const open = maps.find((m) => m.id === openId) ?? maps[0] ?? null
  const tabs = (
    <div className="shop-tabs" role="tablist">
      <button role="tab" aria-selected={!album} className={album ? '' : 'active'} onClick={() => setAlbum(false)} data-testid="maps-tab">
        Maps
      </button>
      <button role="tab" aria-selected={album} className={album ? 'active' : ''} onClick={() => setAlbum(true)} data-testid="places-tab">
        Places
      </button>
    </div>
  )
  if (album) return <Album tabs={tabs} />
  return (
    <div className="notes-view maps-view" data-testid="maps-view">
      <aside className="notes-list">
        {tabs}
        <div className="notes-group-title">Maps you have</div>
        {maps.map((m) => (
          <button key={m.id} className={`maps-item ${open?.id === m.id ? 'active' : ''} ${fresh.has(m.id) ? 'fresh' : ''}`} onClick={() => setOpenId(m.id)} data-testid={`maps-item-${m.id}`}>
            {m.name}
            <span className="muted small"> {m.kind === 'city' ? 'city' : 'region'}</span>
          </button>
        ))}
        {!maps.length && <div className="muted small">No maps yet. When the GM gives you one, it appears here.</div>}
      </aside>
      <div className="maps-main">{open ? <RegionMapPanel key={open.id} map={open} {...panel} reference /> : <div className="muted">No map open.</div>}</div>
    </div>
  )
}
