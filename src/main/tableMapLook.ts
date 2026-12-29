import { floorName, levelsOf, onFloor } from '../shared/floors'
import { buildingAt, buildingsOn, turnRoof, underSky } from '../shared/roofs'
import type { MapLook, Scene } from '../shared/scene'
import type { SceneStore } from './sceneStore'
import { TableError } from './jsonStore'
import type { Table } from './table'

/** How the window draws a battlemap (scene.look): roofs, the plain flat map, its own hour and weather. */

const houseOf = (s: Scene, cell: string): boolean => {
  try {
    return !!buildingAt(onFloor(s, Number(cell.split('@')[1] ?? 0) || 0), cell)
  } catch {
    return false
  }
}

function turned(s: Scene, look: MapLook | undefined, on: boolean, cell?: string): MapLook {
  if (cell && !houseOf(s, cell)) throw new TableError(`There is no house with a roof at ${cell}.`)
  return turnRoof(s, look, on, cell)
}

/** The player takes a roof off or puts it back: every roof, or the house over one square. */
export async function playerRoof(t: Table, on: boolean, cell?: string): Promise<void> {
  if (!t.scene) throw new TableError('No battlemap is on the table.')
  await t.scenes.setMap((s) => ({ look: turned(s, s.look, on, cell) }))
}

export interface MapLookChange {
  flat?: boolean
  roofs?: 'on' | 'off'
  roof_on?: string[]
  roof_off?: string[]
  roof_kind?: MapLook['roof']
  sky?: 'open' | 'covered' | 'auto'
  time?: MapLook['time'] | 'auto'
  weather?: MapLook['weather'] | 'auto'
}

/** The GM changes how a map is drawn. */
export function changeLook(store: SceneStore, c: MapLookChange): Promise<Scene> {
  return store.setMap((s) => {
    let look: MapLook = { ...s.look }
    if (c.roofs) look = turned(s, look, c.roofs === 'on')
    for (const cell of c.roof_off ?? []) look = turned(s, look, false, cell)
    for (const cell of c.roof_on ?? []) look = turned(s, look, true, cell)
    if (c.flat !== undefined) look.flat = c.flat || undefined
    if (c.roof_kind) look.roof = c.roof_kind
    if (c.sky) look.sky = c.sky === 'auto' ? undefined : c.sky === 'open'
    if (c.time) look.time = c.time === 'auto' ? undefined : c.time
    if (c.weather) look.weather = c.weather === 'auto' ? undefined : c.weather
    return { look: Object.values(look).some((v) => v !== undefined) ? look : undefined }
  })
}

/** What the map looks like now, for the GM. */
export function lookWords(s: Scene): string {
  const l = s.look ?? {}
  if (l.flat) return `"${s.name}" is drawn as the plain flat map: no raised walls, roofs, light or weather.`
  const sky = underSky(onFloor(s, 0), l.sky)
  const houses = sky ? levelsOf(s).filter((n) => n >= 0).flatMap((n) => buildingsOn(onFloor(s, n)).map((b) => ({ n, b }))) : []
  const off = (n: number, id: string): boolean => l.roofs === 'off' || !!l.open?.some((c) => { try { return buildingAt(onFloor(s, n), c)?.id === id } catch { return false } })
  const roofs = houses.map(({ n, b }) => `${b.id}${s.floors?.length ? `@${n} (${floorName(s, n)})` : ''} ${off(n, b.id) ? 'off' : 'on'}`)
  return (
    `"${s.name}": raised walls, ${sky ? `under the open sky, hour ${l.time ?? "the campaign's"}, weather ${l.weather ?? "the campaign's"}` : 'under a roof of rock or stone (no hour, no weather)'}. ` +
    (roofs.length ? `Roofs: ${roofs.join(', ')}. A roof lifts by itself while the party is under it.` : 'No houses with roofs.')
  )
}
