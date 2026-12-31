import { audio } from './audio/engine'
import { stepSound } from '../../shared/sfxLibrary'
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import type { StageCue } from '../../shared/stage'
import type { TableState } from '../../shared/ipc'
import { formatCell, parseCell } from '../../shared/grid'
import { sizeSquares, type TokenSize } from '../../shared/geometry'
import { reachWithin } from '../../shared/movement'
import type { MapSnapshotAnswer, MapSnapshotRequest, MoveFilmRequest } from '../../shared/look'
import { MapView, type EffectsLevel, type RulerState, type Tool } from './MapView'
import { TokenLook } from './TokenLook'
import { ShapesPanel } from './ShapesPanel'
import { floorCell, floorName, hasFloor, floorOf, levelsOf, nextFloor, onFloor, parseFloorCell } from '../../shared/floors'
import type { MapName } from '../../shared/mapNames'
import { buildingsOn, houseShows, underSky } from '../../shared/roofs'
import { canMove, isOpen, isOpening, isTrapdoor, nameOf, openingSound, type Way } from '../../shared/openings'
import type { SceneView } from '../../shared/scene'
import { usePrefs } from './prefs'
import type { MarkDraftInfo, MarkOptions } from './markLayer'


/** The player's choice whether the map turns to the floor of the turn (kept on this computer). */
const FOLLOW_KEY = 'map-follows-turns'

/** The player opens or closes a door, a window or (without a side) a trapdoor: with its sound (a rattle when it's locked). */
function doorClick(scene: SceneView | null | undefined, ref: string, side: 'n' | 'e' | 's' | 'w' | undefined, onError: (m: string) => void): void {
  const at = parseFloorCell(ref)
  const map = scene && at ? onFloor(scene, at.floor ?? 0).map : []
  const way = map.find((s): s is Way => (side ? isOpening(s) && s.side === side : isTrapdoor(s)) && (s as Way).cell === at?.cell)
  const cell = ref
  void window.tabletop.table.door(cell, side).then((r) => {
    if (r.ok) audio.playNamed(way ? openingSound(way, r.open === false ? 'shut' : 'open') : r.open === false ? 'door-close' : 'door-open', 0.7)
    else if (r.error) {
      if (/lock/i.test(r.error)) audio.playNamed('door-locked', 0.8)
      onError(r.error)
    }
  })
}

const GM_OFF = "The GM console isn't running. The GM will see that a foe may strike with your next message."
const listOf = (names: string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

/** What covers the edges of the map: the toolbar and turn strip above, the action bar below, the side panels at the right, the floor buttons at the left. */
function mapInsets(host: HTMLElement | null): { top: number; right: number; bottom: number; left: number } {
  const area = host?.closest('.stage-area')
  if (!host || !area) return { top: 0, right: 0, bottom: 0, left: 0 }
  const box = host.getBoundingClientRect()
  const rect = (sel: string): DOMRect | null => area.querySelector(sel)?.getBoundingClientRect() ?? null
  const top = Math.max(rect('.map-toolbar')?.bottom ?? box.top, rect('.turn-strip')?.bottom ?? box.top) - box.top
  const bar = rect('.action-bar')
  const floors = rect('.map-floors')
  // Only panels still in their column count; ones the player has dragged elsewhere are their business.
  const docked = [...area.querySelectorAll<HTMLElement>('.side-panels > .panel[data-floating="false"]')].map((p) => p.getBoundingClientRect().left)
  return {
    top: Math.max(0, top) + 4,
    bottom: (bar ? box.bottom - bar.top : 0) + 4,
    left: floors ? Math.max(0, floors.right - box.left) + 4 : 0,
    right: docked.length ? Math.max(0, box.right - Math.min(...docked)) + 4 : 0
  }
}

export interface MapPaneHandle {
  playCue(cue: StageCue): Promise<void>
  /** Ask the player to click a target: a token id or a square, or null if they skip. */
  aim(): Promise<string | null>
  cancelAim(): void
  /** Bring a token to the middle of the map. */
  centreOn(tokenId: string): void
  /** Show the whole map (only if the player hasn't panned or zoomed, with `gentle`). */
  fit(gentle?: boolean): void
  /** A picture of a battlemap for the GM's look tool. */
  snapshot(req: MapSnapshotRequest): Promise<MapSnapshotAnswer>
  /** Stills of a signature move, for the GM who made it. */
  film(req: MoveFilmRequest): Promise<string | null>
}

export const MapPane = forwardRef<
  MapPaneHandle,
  {
    state: TableState | null
    /** The battlemap is on screen: it stops animating (and drawing) while hidden behind another tab or a card. */
    visible: boolean
    onError: (m: string) => void
    onOpenNpc: (id: string, at?: { x: number; y: number }) => void
    /** Someone else's token was clicked: show what the player knows about it. */
    onTokenClick: (tokenId: string, at: { x: number; y: number }) => void
    onSackClick?: (pileId: string, at: { x: number; y: number }) => void
    onMapTouched: () => void
    effects: EffectsLevel
    /** It is the player's turn in a fight: the squares they can still walk to are shown. */
    myTurn: boolean
    /** A square was right-clicked. */
    onSquareMenu?: (cell: string, tokenId: string | null, at: { x: number; y: number }, roof?: 'on' | 'off') => void
  }
>(function MapPane({ state, visible, onError, onOpenNpc, onTokenClick, onSackClick, onMapTouched, effects, myTurn, onSquareMenu }, ref): JSX.Element {
  const [look, setLook] = useState<string | null>(null)
  /** What the pointer rests on: the ground, a wall, a piece of furniture. */
  const [pointed, setPointed] = useState<{ name: MapName; x: number; y: number } | null>(null)
  /** Stairs the player clicked: asked before the party goes. */
  const [stairs, setStairs] = useState<{ cell: string; label: string; trapdoor?: boolean } | null>(null)
  /** Their walk would let these strike: they say what they do before anything moves. */
  const [passing, setPassing] = useState<{ id: string; steps: string[]; foes: string[] } | null>(null)
  const pass = (how: 'go' | 'safe'): void => {
    if (!passing) return
    setPassing(null)
    view.current?.clearRuler()
    void window.tabletop.table.moveToken(passing.id, passing.steps, how).then((r) => {
      if (!r.ok && r.error) onError(r.error)
      if (r.stopped && r.gm === 'off') onError(GM_OFF)
    })
  }
  const takeStairs = (cell: string): void => {
    setStairs(null)
    void window.tabletop.table.stairs(cell).then((r) => {
      if (!r.ok && r.error) onError(r.error)
    })
  }
  /** The floor they look at, on a map with several. */
  const [level, setLevel] = useState(0)
  const [follow, setFollow] = useState(() => localStorage.getItem(FOLLOW_KEY) !== 'off')
  useEffect(() => {
    localStorage.setItem(FOLLOW_KEY, follow ? 'on' : 'off')
    view.current?.setFollow(follow)
  }, [follow])
  const host = useRef<HTMLDivElement>(null)
  /** The tools stand beside the turn order, which starts where they end. */
  const tools = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = tools.current
    const area = el?.closest<HTMLElement>('.stage-area')
    if (!el || !area) return
    const ro = new ResizeObserver(() => area.style.setProperty('--tools-w', `${el.offsetWidth}px`))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const view = useRef<MapView | null>(null)
  const ready = useRef<Promise<void> | null>(null)
  const [tool, setToolState] = useState<Tool>('select')
  const [selected, setSelected] = useState<string | null>(null)
  const [ruler, setRuler] = useState<RulerState>({ points: [], legs: [], total: 0 })
  const stickyTool = useRef<Tool>('select')
  // The Shapes tool: what the next shape is, the picked shape, and what is being drawn.
  const [markOpts, setMarkOpts] = useState<MarkOptions>({ kind: 'cone', color: '#f2c94c', name: '', size: 15, width: 5, height: 10, stamp: null })
  const [markSel, setMarkSel] = useState<string | null>(null)
  const [markDraft, setMarkDraft] = useState<MarkDraftInfo | null>(null)
  const changeMarkOpts = useCallback((o: Partial<MarkOptions>) => {
    setMarkOpts((was) => ({ ...was, ...o }))
    view.current?.marks.setOptions(o)
  }, [])
  const changeMarkOptsRef = useRef(changeMarkOpts)
  const errorRef = useRef(onError)
  errorRef.current = onError
  const sceneRef = useRef(state?.scene)
  sceneRef.current = state?.scene
  const tokenClickRef = useRef(onTokenClick)
  tokenClickRef.current = onTokenClick
  const touchedRef = useRef(onMapTouched)
  const sackRef = useRef(onSackClick)
  sackRef.current = onSackClick
  touchedRef.current = onMapTouched
  const menuRef = useRef(onSquareMenu)
  menuRef.current = onSquareMenu

  useImperativeHandle(ref, () => ({
    playCue: async (cue) => {
      await ready.current
      await view.current?.playCue(cue)
    },
    aim: async () => {
      await ready.current
      return view.current?.startAim() ?? null
    },
    cancelAim: () => view.current?.cancelAim(),
    centreOn: (id) => view.current?.centreOn(id),
    fit: (gentle) => (gentle ? view.current?.refit() : view.current?.fitToView()),
    film: async (req) => view.current?.film(req) ?? null,
    snapshot: async (req) => {
      await ready.current
      // A scene the GM just made or switched to reaches the window a moment later.
      for (let i = 0; i < 20 && !req.scene && view.current && view.current.sceneId?.toLowerCase() !== req.sceneId.toLowerCase(); i++) {
        await new Promise((r) => setTimeout(r, 100))
      }
      return view.current?.snapshot(req) ?? { ok: false, reason: 'The battlemap is not ready.' }
    }
  }))

  // The question is about this moment: it goes when the turn, the map or the GM moves on.
  useEffect(() => setPassing(null), [state?.combat.currentId, state?.scene?.id, state?.stage.busy])

  useEffect(() => {
    void ready.current?.then(() => view.current?.setEffects(effects))
  }, [effects])

  const { raised } = usePrefs()
  useEffect(() => {
    void ready.current?.then(() => view.current?.setRaised(raised))
  }, [raised])

  const visibleRef = useRef(visible)
  visibleRef.current = visible
  useEffect(() => {
    void ready.current?.then(() => view.current?.setActive(visible))
  }, [visible])

  const setTool = useCallback((t: Tool) => {
    setToolState(t)
    view.current?.setTool(t)
  }, [])

  useEffect(() => {
    const v = new MapView({
      onMove: async (id, steps) => {
        const r = await window.tabletop.table.moveToken(id, steps)
        if (!r.ok && r.error) errorRef.current(r.error)
        if (r.provokes) setPassing({ id, steps, foes: r.provokes })
        if (r.stopped) {
          view.current?.clearRuler()
          if (r.gm === 'off') errorRef.current(GM_OFF)
        }
        return r.ok && !r.provokes && !r.stopped
      },
      onPoint: (name, at) => setPointed(name && { name, x: at.x, y: at.y }),
      onSelect: setSelected,
      onRuler: setRuler,
      onError: (m) => errorRef.current(m),
      onTokenClick: (id, at) => tokenClickRef.current(id, at),
      onMapTouched: () => touchedRef.current(),
      onSackClick: (id, at) => sackRef.current?.(id, at),
      onDoor: (cell, side) => doorClick(sceneRef.current, cell, side, (m) => errorRef.current(m)),
      onStairs: (cell, label, trapdoor) => setStairs({ cell, label, trapdoor }),
      onFloor: setLevel,
      onSquareMenu: (cell, tokenId, at, roof) => menuRef.current?.(cell, tokenId, at, roof),
      insets: () => mapInsets(host.current),
      onStep: (token, surface, pan, running) => {
        if (token.steps === 'none') return
        const name = stepSound(surface, { mounted: token.steps === 'hooves', mail: token.steps === 'mail', running })
        audio.playStep(name, token.owner === 'player' ? 0.7 : 0.55, pan)
      },
      onLit: () => {
        audio.playLibrary('torch-light', 0.6)
      },
      marks: {
        add: (input) =>
          void window.tabletop.marks.add(input).then((r) => {
            if (!r.ok && r.error) errorRef.current(r.error)
            // A name belongs to one shape: clear it for the next, unless the player is stamping a saved shape.
            else if (input.name && !view.current?.marks.opts.stamp) changeMarkOptsRef.current({ name: '' })
          }),
        update: (id, patch) =>
          void window.tabletop.marks.update(id, patch).then((r) => {
            if (!r.ok && r.error) errorRef.current(r.error)
          }),
        select: setMarkSel,
        draft: setMarkDraft,
        stamped: () => setMarkOpts((was) => ({ ...was, stamp: null }))
      }
    })
    view.current = v
    v.setFollow(localStorage.getItem(FOLLOW_KEY) !== 'off')
    ready.current = v.init(host.current!).then(() => v.setActive(visibleRef.current))
    return () => {
      v.destroy()
      view.current = null
    }
  }, [])

  useEffect(() => {
    if (!state) return
    void ready.current?.then(() => {
      view.current?.setLocked(state.stage.busy)
      view.current?.update(state.scene, state.combat, state.paths, state.rules.diagonals, state.art)
      const sceneId = state.scene?.id
      view.current?.setSacks(
        (state.loot?.piles ?? []).flatMap((p) => (p.place && 'scene' in p.place && p.place.scene.toLowerCase() === sceneId?.toLowerCase() ? [{ id: p.id, ...(parseFloorCell(p.place.cell) ?? { cell: p.place.cell }), name: p.name }] : []))
      )
    })
  }, [state])

  const scene = state?.scene ?? null
  // The floor buttons take room at the left when a map gets its first other floor: fit again round them.
  const storeys = !!scene?.floors
  useEffect(() => {
    void ready.current?.then(() => view.current?.refit())
  }, [storeys])
  // Houses on this map that they know of: their roofs can come off.
  const houses = useMemo(() => {
    const sc = state?.scene
    if (!sc || !raised || sc.look?.flat || level < 0 || !hasFloor(sc, level) || !underSky(onFloor(sc, 0), sc.look?.sky)) return false
    const floor = onFloor(sc, level)
    return buildingsOn(floor).some((b) => houseShows(floor, b))
  }, [state?.scene, raised, level])
  const roofsOn = scene?.look?.roofs !== 'off'
  // The squares they can still walk to this turn (only ones they have seen: fog hides the rest).
  const move = myTurn ? state?.combat.move : undefined
  const range = useMemo(() => {
    const sc = state?.scene
    const tok = move && sc?.tokens.find((t) => t.id === move.tokenId)
    if (!sc || !tok || !move.left) return { cells: [] as string[], size: 1 }
    // The squares lie on their token's own floor.
    const floor = onFloor(sc, floorOf(tok))
    if (floorOf(tok) !== level) return { cells: [] as string[], size: 1 }
    const seen = floor.fog?.cells
    const cells = [...reachWithin(floor, tok, move.left, { rule: state!.rules.diagonals }).keys()].filter((k) => {
      if (!seen) return true
      const c = parseCell(k)
      return (seen[c.row]?.[c.col] ?? '.') !== '.'
    })
    return { cells, size: sizeSquares(tok.size as TokenSize) }
  }, [state?.scene, move?.tokenId, move?.left, state?.rules.diagonals, level])
  useEffect(() => {
    void ready.current?.then(() => view.current?.moveRange.set(range.cells, range.size))
  }, [range])

  // Keyboard: hold R for the ruler, Backspace removes a waypoint, Esc cancels.
  useEffect(() => {
    const typing = (e: KeyboardEvent): boolean => {
      const t = e.target as HTMLElement | null
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
    }
    const down = (e: KeyboardEvent): void => {
      if (typing(e)) return
      if ((e.key === 'r' || e.key === 'R') && !e.repeat && !e.ctrlKey && !e.altKey) {
        stickyTool.current = tool
        setTool('ruler')
      } else if ((e.key === 'PageUp' || e.key === 'PageDown') && scene?.floors && visibleRef.current) {
        const to = nextFloor(scene, level, e.key === 'PageUp' ? 1 : -1)
        if (to !== undefined) view.current?.setLevel(to)
        e.preventDefault()
      } else if (e.key === 'Escape') {
        if (tool === 'shapes' && markOpts.stamp && !view.current?.marks.drawingOutline) changeMarkOpts({ stamp: null })
        else view.current?.cancel()
      } else if (e.key === 'Backspace') {
        if (tool !== 'shapes' || !view.current?.marks.undoCorner()) view.current?.undoWaypoint()
        e.preventDefault()
      } else if (e.key === 'Enter' && tool === 'shapes') {
        view.current?.marks.finishOutline()
      } else if (e.key === 'Delete' && tool === 'shapes' && markSel) {
        void window.tabletop.marks.remove(markSel).then((r) => {
          if (!r.ok && r.error) errorRef.current(r.error)
        })
      }
    }
    const up = (e: KeyboardEvent): void => {
      if ((e.key === 'r' || e.key === 'R') && stickyTool.current !== 'ruler') setTool(stickyTool.current)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [tool, setTool, markOpts.stamp, markSel, changeMarkOpts, scene, level])

  const selectedToken = scene?.tokens.find((t) => t.id === selected) ?? null
  const onEveryFloor = scene ? levelsOf(scene).flatMap((l) => onFloor(scene, l).map.map((shape) => ({ shape, level: l }))) : []
  const canWalk = !!selectedToken && ruler.points.length >= 2

  return (
    <div className="map">
      <div className="map-canvas" ref={host} data-testid="map-canvas" />
      {pointed && (
        <div className="map-name" data-testid="map-name" style={{ left: pointed.x + 16, top: pointed.y + 18 }}>
          <strong>{pointed.name.title}</strong>
          {pointed.name.says && <span> {pointed.name.says}</span>}
        </div>
      )}
      <div className="map-toolbar" ref={tools}>
        <button
          className={tool === 'select' ? 'active' : ''}
          onClick={() => {
            stickyTool.current = 'select'
            setTool('select')
          }}
          title="Move your tokens, pan the map"
        >
          Move
        </button>
        <button
          className={tool === 'ruler' ? 'active' : ''}
          data-testid="ruler-button"
          onClick={() => {
            stickyTool.current = 'ruler'
            setTool('ruler')
          }}
          title="Measure and plan a path. Click to add waypoints. Hold R for a quick ruler."
        >
          Ruler
        </button>
        <button
          className={tool === 'shapes' ? 'active' : ''}
          data-testid="shapes-button"
          onClick={() => {
            const next = tool === 'shapes' ? 'select' : 'shapes'
            stickyTool.current = next
            setTool(next)
          }}
          title="Put shapes on the map: cones, circles, squares, rectangles, lines and your own outlines"
        >
          Shapes
        </button>
        <button onClick={() => view.current?.fitToView()} title="Fit the whole map in view">
          Fit map
        </button>
        {houses && (
          <button
            className={roofsOn ? 'active' : ''}
            aria-pressed={roofsOn}
            data-testid="roofs-button"
            onClick={() =>
              void window.tabletop.table.roof(!roofsOn).then((r) => {
                if (!r.ok && r.error) onError(r.error)
              })
            }
            title={`${roofsOn ? 'Take the roofs off all the houses' : 'Put the roofs back on'}. For one house: right-click it. A roof lifts by itself while your party is inside.`}
          >
            Roofs
          </button>
        )}
        {selectedToken && selectedToken.owner === 'player' && (
          <button onClick={() => setLook(selectedToken.id)} data-testid="token-look-button" title={`Change how ${selectedToken.name}'s token looks`}>
            Token look
          </button>
        )}
        {scene?.fog && <span className="fog-chip" title="Fog of war: you see what your party can see">Fog</span>}
      </div>
      {scene?.floors && (
        <div className="map-floors" data-testid="map-floors" role="group" aria-label="Floors of this map">
          {[...levelsOf(scene)].reverse().map((l) => {
            const n = scene.tokens.filter((t) => floorOf(t) === l).length
            return (
              <button
                key={l}
                className={l === level ? 'active' : ''}
                aria-pressed={l === level}
                data-testid={`floor-${l}`}
                onClick={() => view.current?.setLevel(l)}
                title={`${l === level ? 'You are looking at' : 'Look at'} ${floorName(scene, l)}${n ? `: ${n} ${n === 1 ? 'token' : 'tokens'} you can see` : ''} (Page Up, Page Down)`}
              >
                <span>{floorName(scene, l)}</span>
                {n > 0 && <span className="count">{n}</span>}
              </button>
            )
          })}
          <label title="The map turns to the floor where a turn or an attack is happening. Off: it stays on the floor you picked.">
            <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} data-testid="floor-follow" />
            Follow turns
          </label>
        </div>
      )}
      {tool === 'shapes' && (
        <ShapesPanel
          opts={markOpts}
          onOpts={changeMarkOpts}
          marks={(scene && onFloor(scene, level).marks) ?? []}
          tokens={(scene && onFloor(scene, level).tokens) ?? []}
          selected={markSel}
          draft={markDraft}
          onError={onError}
        />
      )}
      {tool !== 'shapes' && ruler.points.length > 0 && (
        <div className="ruler-panel" data-testid="ruler-panel">
          <div className="ruler-total" data-testid="ruler-total">
            {ruler.total} ft
            <span className="muted"> · {ruler.points.length - 1} leg{ruler.points.length === 2 ? '' : 's'}</span>
          </div>
          <div className="ruler-legs">
            {ruler.points.join(' → ')}
            {ruler.legs.length > 1 && <span className="muted"> ({ruler.legs.join(' + ')} ft)</span>}
          </div>
          <div className="ruler-actions">
            {selectedToken && (
              <button
                disabled={!canWalk}
                data-testid="move-along-path"
                onClick={() => void view.current?.moveAlongPath()}
                title={`Walk ${selectedToken.name} along this path`}
              >
                Move {selectedToken.name} along path
              </button>
            )}
            <button onClick={() => view.current?.undoWaypoint()} title="Backspace">
              Undo point
            </button>
            <button onClick={() => view.current?.clearRuler()} title="Esc">
              Clear
            </button>
          </div>
          {!selectedToken && <div className="muted small">Tip: click your token first to plan a move from it.</div>}
        </div>
      )}
      {look && scene?.tokens.find((t) => t.id === look) && (
        <TokenLook token={scene.tokens.find((t) => t.id === look)!} art={state?.art ?? {}} onClose={() => setLook(null)} onError={onError} />
      )}
      {/* Text list of tokens for screen readers (and for the automated tests). */}
      <ul className="sr-only" data-testid="token-list" aria-label="Tokens on the map">
        {scene?.tokens.map((t) => (
          <li key={t.id} data-token-id={t.id} data-cell={formatCell(parseCell(t.cell))} data-floor={floorOf(t)} data-owner={t.owner} data-selected={t.id === selected} data-npc={t.npc ?? ''} data-hp={t.hp ? `${t.hp.current}/${t.hp.max}` : ''} data-conditions={t.conditions.join(',')} data-art={t.art ?? ''} data-injury={t.injury ?? ''}>
            {t.name} at {formatCell(parseCell(t.cell))}
            {scene.floors && `, ${floorName(scene, floorOf(t))}`}
            {t.npc && (
              <button onClick={() => onOpenNpc(t.npc!)} data-testid={`open-card-${t.id}`}>
                Open {t.name}&apos;s card
              </button>
            )}
          </li>
        ))}
      </ul>
      <ul className="sr-only" data-testid="shape-list" aria-label="Shapes on the map">
        {scene?.marks?.map((m) => (
          <li key={m.id} data-shape-id={m.id} data-kind={m.kind} data-inside={m.inside.join(',')}>
            {m.name ?? m.kind}
          </li>
        ))}
      </ul>
      <div className="sr-only" data-testid="move-range" data-cells={range.cells.join(',')} />
      {scene?.fog && (
        <div className="sr-only" data-testid="fog-state" data-light={scene.fog.light} data-explored={scene.fog.cells.join('/')} />
      )}
      {passing && (
        <div className="stairs-ask passing-ask" role="alertdialog" aria-label="Opportunity attack" data-testid="passing-ask">
          <span>
            That way leaves the reach of {listOf(passing.foes)}: {passing.foes.length > 1 ? 'they' : 'it'} may strike.
          </span>
          <button onClick={() => pass('go')} data-testid="passing-go">
            Go anyway
          </button>
          <button onClick={() => pass('safe')} data-testid="passing-safe" title="No opportunity attacks for the rest of this turn">
            I Disengaged
          </button>
          <button onClick={() => setPassing(null)} data-testid="passing-stay">
            Stay
          </button>
        </div>
      )}
      {stairs && (
        <div className="stairs-ask" data-testid="stairs-ask">
          <span>{stairs.label}?</span>
          <button onClick={() => takeStairs(stairs.cell)} data-testid="stairs-go">
            Go
          </button>
          {stairs.trapdoor && (
            <button
              onClick={() => {
                setStairs(null)
                doorClick(scene, stairs.cell, undefined, onError)
              }}
              data-testid="stairs-close"
            >
              Close it
            </button>
          )}
          <button onClick={() => setStairs(null)}>Stay</button>
        </div>
      )}
      <ul className="sr-only" data-testid="stairs-list">
        {onEveryFloor.flatMap(({ shape: m, level: l }, i) =>
          m.type === 'object' && m.to
            ? [
                <li key={i}>
                  <button onClick={() => setStairs({ cell: floorCell(m.cell, l), label: m.label ?? 'Take the stairs' })} data-testid={`stairs-${floorCell(m.cell, l)}`}>
                    {m.label ?? 'Stairs'} at {floorCell(m.cell, l)}
                  </button>
                </li>
              ]
            : []
        )}
      </ul>
      <ul className="sr-only" data-testid="door-list">
        {onEveryFloor.flatMap(({ shape: m, level: l }, i) =>
          (isOpening(m) || isTrapdoor(m)) && canMove(m)
            ? [
                <li key={i} data-cell={m.cell} data-side={isOpening(m) ? m.side : ''} data-open={isOpen(m) ? 'true' : 'false'}>
                  <button onClick={() => doorClick(scene, floorCell(m.cell, l), isOpening(m) ? m.side : undefined, onError)} data-testid={`${m.type === 'object' ? 'trapdoor' : m.type}-${floorCell(m.cell, l)}${isOpening(m) ? `-${m.side}` : ''}`}>
                    {nameOf(m)[0].toUpperCase() + nameOf(m).slice(1)} at {floorCell(m.cell, l)}
                    {isOpening(m) && ` (${m.side})`}, {isOpen(m) ? 'open' : 'closed'}
                  </button>
                </li>
              ]
            : []
        )}
      </ul>
      <ul className="sr-only" data-testid="sack-list" aria-label="Loot on the map">
        {(state?.loot?.piles ?? []).flatMap((p) =>
          p.place && 'scene' in p.place && p.place.scene.toLowerCase() === scene?.id.toLowerCase()
            ? [
                <li key={p.id} data-pile-id={p.id} data-cell={p.place.cell}>
                  <button onClick={() => onSackClick?.(p.id, { x: 0, y: 0 })} data-testid={`sack-${p.id}`}>
                    {p.name} at {p.place.cell}
                  </button>
                </li>
              ]
            : []
        )}
      </ul>
    </div>
  )
})
