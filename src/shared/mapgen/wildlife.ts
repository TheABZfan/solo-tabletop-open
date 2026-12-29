/**
 * Small animals about a finished map: hens and cows where people farm, gulls over a harbour, fish in deep water, rats and
 * bats where no light falls. They only stand there; one that matters in a fight is a token.
 */
import type { ObjectName } from '../mapObjects'
import type { SceneInput } from '../scene'
import type { MapStyle } from './index'
import { Room } from './moods'
import type { Rng } from './rng'

/** What lives there: a kind, one for how many squares, where it stands. */
type Lives = [ObjectName, number, ('ground' | 'water' | 'house' | 'any')?]

const HERE: Partial<Record<MapStyle, Lives[]>> = {
  fields: [['cow', 330], ['sheep', 260], ['crows', 420], ['butterflies', 520]],
  village: [['hens', 300], ['sheep', 420], ['cow', 700], ['horse', 760]],
  hills: [['sheep', 170], ['butterflies', 480]],
  road: [['crows', 700], ['butterflies', 700]],
  camp: [['horse', 330]],
  forest: [['butterflies', 330]],
  jungle: [['butterflies', 260], ['fish', 420, 'water']],
  river: [['fish', 210, 'water'], ['butterflies', 520]],
  bridge: [['fish', 420, 'water']],
  swamp: [['fireflies', 260], ['fish', 520, 'water']],
  shore: [['gulls', 230], ['starfish', 330], ['fish', 480, 'water']],
  docks: [['gulls', 260, 'any'], ['fish', 420, 'water'], ['rats', 640]],
  ship: [['gulls', 560, 'any'], ['fish', 520, 'water']],
  seabed: [['fish', 110, 'any'], ['starfish', 170, 'any']],
  graveyard: [['crows', 260]],
  ruins: [['crows', 420], ['rats', 520]],
  market: [['hens', 520]],
  street: [['rats', 660]],
  courtyard: [['hens', 520], ['horse', 660]],
  cave: [['bats', 330]],
  underdark: [['bats', 480]],
  mine: [['rats', 420], ['bats', 520]],
  sewer: [['rats', 170]],
  dungeon: [['rats', 480]],
  crypt: [['rats', 420]]
}
/** Gone in the snow, and in the dark. */
const SUMMER = new Set<ObjectName>(['butterflies', 'fireflies', 'starfish'])
const BY_DAY = new Set<ObjectName>(['butterflies', 'gulls', 'hens'])

export function enliven(scene: SceneInput, style: MapStyle, o: { snow: boolean; night: boolean; keep: string[] }, rng: Rng): boolean {
  const lives = HERE[style]
  if (!lives) return false
  const n = scene.grid.cols * scene.grid.rows
  const room = new Room(scene, rng, o.keep)
  let any = false
  for (const [kind, per, where = 'ground'] of lives) {
    const what = o.night && kind === 'butterflies' ? 'fireflies' : kind
    if ((o.snow && SUMMER.has(what)) || (o.night && BY_DAY.has(what))) continue
    // A few less or more than the size of the place says, and sometimes none.
    const many = Math.floor(n / per + rng.range(0, 0.9))
    if (!many) continue
    const at = room.put(what, many, (i) => !room.beside.has(i) && (what === 'starfish' && style === 'shore' ? room.ground.get(i) === 'sand' : where === 'water' ? room.water.has(i) : where === 'any' ? true : !room.inside.has(i)), () => ({ rotate: rng.pick([0, 45, 90, 135, 180, 225, 270, 315]) }), where !== 'ground')
    any ||= at.length > 0
  }
  return any
}
