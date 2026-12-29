import { isOpening } from '../shared/openings'
import type { FogView, Shape, Token, sceneView } from '../shared/scene'
import { floorName, floorOf, hasFloor, levelsOf, onFloor } from '../shared/floors'
import { floorsSight } from './floorSight'
import { TableError } from './jsonStore'
import { obscuredFromPlayer } from './tableAuras'
import {
  areaSquares,
  countMarks,
  exploreRows,
  fogRows,
  fogSettings,
  paintRows,
  partySight,
  sceneLights,
  squareSeen,
  tokenSquares,
  withRows,
  type Area,
  type FogMark,
  type SightNow
} from './fog'
import type { Table } from './table'

/** Marked squares as rows of "1" and "0", for the window. */
const bitRows = (bits: Uint8Array, cols: number): string[] => {
  const out: string[] = []
  for (let i = 0; i < bits.length; i += cols) out.push(bits.subarray(i, i + cols).join(''))
  return out
}

/** Fog of war and sight for the Table: who sees what, explored squares, reveal/hide and fog settings. */
export class TableSight {
  private cache: { key: string; now: SightNow } | null = null
  private exploring: Promise<void> = Promise.resolve()

  constructor(private readonly t: Table) {}

  /** Fog settings of the current scene, or null when fog is off. */
  get fogOn(): ReturnType<typeof fogSettings> {
    return fogSettings(this.t.scene)
  }

  /** Does this token give the party sight? Player tokens do; companions too unless the scene says only the player's. */
  isViewer(t: Token): boolean {
    if (t.hidden || t.vision?.blind) return false
    if (t.owner === 'player') return true
    if (this.t.fogOn?.sight === 'player') return false
    if (t.vision?.party !== undefined) return t.vision.party
    return this.t.linkedSheet(t)?.kind === 'companion'
  }

  fogRowsNow(level = 0): string[] {
    const s = this.t.scene
    return s ? fogRows(this.t.fog.current, s.grid, level) : []
  }

  /** Does the player know this floor of the map is there? One they have seen some of, or has someone on. */
  knowsFloor(level: number): boolean {
    const scene = this.t.scene
    if (!scene || level === 0) return true
    if (scene.tokens.some((t) => floorOf(t) === level && !t.hidden && t.owner === 'player')) return true
    if (scene.floors?.find((f) => f.level === level)?.hidden) return false
    if (!this.t.fogOn) return true
    return this.fogRowsNow(level).some((r) => /[xL]/.test(r)) || !!this.t.sightNow()?.floors?.get(level)?.visible.includes(1)
  }

  /** What the party sees now (null when fog is off). Cached until something that matters changes. */
  sightNow(positions?: Map<string, string>): SightNow | null {
    const scene = this.t.scene
    const settings = this.t.fogOn
    if (!scene || !settings) return null
    const viewerFn = (t: Token): boolean => this.t.isViewer(t)
    const work = (): SightNow =>
      scene.floors?.length ? floorsSight(scene, settings, (l) => this.fogRowsNow(l), viewerFn, positions) : partySight(scene, settings, this.fogRowsNow(), viewerFn, positions)
    if (positions?.size) return work()
    const matters = (m: Shape): boolean => m.kind === 'wall' || m.type === 'line' || isOpening(m) || m.type === 'light' || m.type === 'object'
    const key = JSON.stringify([
      scene.id,
      scene.grid,
      settings,
      scene.floors?.length ? [scene.map, scene.floors] : scene.map.filter(matters),
      scene.tokens.map((t) => [t.id, t.cell, t.size, t.hidden, t.vision, t.light, t.owner, t.floor, t.elevation, viewerFn(t)]),
      (scene.auras ?? []).filter((a) => a.light).map((a) => [a.id, a.token, a.cell, a.light, a.hidden, a.floor]),
      this.t.fog.current
    ])
    if (this.cache?.key === key) return this.cache.now
    const now = work()
    this.cache = { key, now }
    return now
  }

  /** Can the player see this token? (Hidden tokens never; with fog, only when one of its squares is in sight.) */
  canSee(t: Token, now: SightNow | null): boolean {
    if (t.hidden) return false
    if (t.owner === 'player') return true
    if (floorOf(t) && !now && !this.knowsFloor(floorOf(t))) return false
    // Heavily obscured (Darkness, Fog Cloud) with none of the party inside.
    if (obscuredFromPlayer(this.t, t)) return false
    if (!now || this.t.isViewer(t)) return true
    const grid = this.t.scene!.grid
    return tokenSquares(t).some((c) => squareSeen(now, grid, c, floorOf(t)))
  }

  /** The fog part of the window's scene view. */
  viewOptions(): Parameters<typeof sceneView>[4] {
    const scene = this.t.scene
    const now = this.t.sightNow()
    if (!scene) return {}
    // Without fog only obscuring auras (Darkness, Fog Cloud) hide anyone.
    const knowsFloor = (level: number): boolean => this.knowsFloor(level)
    if (!now) return { canSee: (t) => this.t.canSee(t, null), knowsFloor }
    const fogOf = (level: number): FogView => {
      const one = onFloor(scene, level)
      const on = now.floors?.get(level) ?? now
      const other = sceneLights(one)
        .filter((l) => l.tokenId && !this.t.canSee(one.tokens.find((t) => t.id === l.tokenId)!, now))
        .map(({ tokenId: _t, ...l }) => l)
      return { light: one.fog?.light ?? this.t.fogOn!.light, cells: on.rows, otherLights: other, ...(on.through ? { through: bitRows(on.through, scene.grid.cols) } : {}) }
    }
    return { canSee: (t) => this.t.canSee(t, now), isViewer: (t) => this.t.isViewer(t), fog: fogOf(0), floorFog: fogOf, knowsFloor }
  }

  /**
   * Mark what the party sees as explored (and saved). `walks` are token paths just walked:
   * every square on the way counts, not only where they stopped.
   */
  explore(walks: { tokenId: string; path: string[] }[] = []): Promise<void> {
    const run = async (): Promise<void> => {
      const scene = this.t.scene
      const settings = this.t.fogOn
      if (!scene || !settings) return
      const seen: SightNow[] = []
      const now = this.t.sightNow()
      if (now) seen.push(now)
      for (const w of walks) {
        const tok = scene.tokens.find((t) => t.id === w.tokenId)
        if (!tok || !this.t.isViewer(tok)) continue
        for (const cell of w.path.slice(0, -1)) {
          const s = this.t.sightNow(new Map([[w.tokenId, cell]]))
          if (s) seen.push(s)
        }
      }
      const next = levelsOf(scene)
        .map((level) => ({ level, rows: exploreRows(this.fogRowsNow(level), seen.map((s) => (s.floors?.get(level) ?? s).visible), scene.grid) }))
        .filter((x): x is { level: number; rows: string[] } => !!x.rows)
      if (!next.length) return
      await this.t.fog.update((f) => ({ next: next.reduce((g, x) => withRows(g, x.level, x.rows), f), result: null }))
    }
    const p = this.exploring.then(run, run)
    this.exploring = p.catch((err) => console.error('fog', err))
    return p
  }

  /** reveal_area / hide_area: mark squares. Returns how many squares changed. */
  async paintFog(area: Area, mark: FogMark, level = 0): Promise<number> {
    const scene = this.t.scene
    if (!scene) throw new TableError('No scene is loaded.')
    if (!hasFloor(scene, level)) throw new TableError(`This map has no floor ${level}. Its floors: ${levelsOf(scene).join(', ')}.`)
    let squares
    try {
      squares = areaSquares(area, scene.grid)
    } catch (err) {
      throw new TableError((err as Error).message)
    }
    if (!squares.length) throw new TableError('That area has no squares on this map.')
    const rows = this.fogRowsNow(level)
    // Revealing as "explored" never downgrades a square that is always in sight.
    const next = paintRows(rows, squares, mark, mark === 'x' ? (old) => old === 'L' : undefined)
    const changed = next.reduce((n, r, i) => n + [...r].filter((ch, j) => ch !== rows[i][j]).length, 0)
    if (changed) await this.t.fog.update((f) => ({ next: withRows(f, level, next), result: null }))
    await this.t.explore()
    return changed
  }

  async setFog(patch: { enabled?: boolean; light?: 'bright' | 'dim' | 'dark'; sight?: 'party' | 'player'; reset?: boolean }): Promise<string> {
    if (!this.t.scene) throw new TableError('No scene is loaded.')
    await this.t.scenes.setMap((s) => {
      const cur = s.fog ?? { enabled: false, light: 'bright' as const, sight: 'party' as const }
      return { fog: { ...cur, ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}), ...(patch.light ? { light: patch.light } : {}), ...(patch.sight ? { sight: patch.sight } : {}) } }
    })
    if (patch.reset) await this.t.fog.update(() => ({ next: { schemaVersion: 1, cells: [] }, result: null }))
    this.cache = null
    await this.t.explore()
    return this.t.describeFog()
  }

  describeFog(): string {
    const s = this.t.scene
    if (!s) return 'No scene is loaded.'
    const f = this.t.fogOn
    if (!f) return `Fog of war is off in "${s.name}": the player sees the whole map and every token that isn't hidden.`
    const now = this.t.sightNow()
    const count = (level: number): string => {
      const m = countMarks(this.fogRowsNow(level))
      const inSight = now ? (now.floors?.get(level) ?? now).visible.reduce((a, b) => a + b, 0) : 0
      return `In sight now: ${inSight} of ${m.total} squares; explored: ${m.explored + m.lit}; always in sight: ${m.lit}; kept dark: ${m.dark}.`
    }
    const viewers = s.tokens.filter((t) => this.t.isViewer(t)).map((t) => t.name)
    return (
      `Fog of war is on in "${s.name}" (light: ${f.light}; sight from ${f.sight === 'party' ? 'the party' : "the player's tokens"}: ${viewers.join(', ') || 'nobody'}). ` +
      (s.floors?.length ? levelsOf(s).map((l) => `${floorName(s, l)} (${l}): ${count(l)}`).join(' ') : count(0))
    )
  }
}
