import { isOpen, isOpening, isTrapdoor, kindOf, letsThrough, nameOf, type Way } from './openings'
import { bridgeOf, BRIDGES } from './bridges'
import { fillName, stuffOf } from './mapStuff'
import type { Shape } from './scene'
import { corner, objectBlocks, objectBox, openingEdges, segDistance, seenOver, type Pt, type Seg } from './sight'
import { areaHas } from './movement'
import { objectDef } from './mapObjects'
import { TERRAIN } from './terrain'

/** What the player reads when they point at the battlemap: what this is, and what it means for them. */
export interface MapName {
  title: string
  says?: string
}

const FILL_WORDS: Record<string, string> = {
  stone: 'Stone floor',
  flagstone: 'Flagstones',
  wood: 'Wooden floor',
  planks: 'Wooden floor',
  dirt: 'Bare earth',
  earth: 'Bare earth',
  grass: 'Grass',
  sand: 'Sand',
  water: 'Water',
  lava: 'Lava',
  snow: 'Snow',
  rock: 'Rock',
  cobble: 'Cobbles',
  brick: 'Brick floor',
  ice: 'Ice',
  moss: 'Moss',
  leaves: 'Fallen leaves',
  mud: 'Mud',
  gravel: 'Gravel',
  road: 'Road',
  marsh: 'Marsh'
}
/** Only looks the player can already tell from a plain wall get their own word, so a secret door never stands out. */
const fillWords = (fill: string | undefined): string | undefined => stuffOf(fill)?.name ?? FILL_WORDS[fillName(fill)]
const LINE_WORDS: Record<string, string> = { 'iron-fence': 'Iron railings', chain: 'Chain', canvas: 'Canvas wall', fence: 'Fence', palisade: 'Palisade', hedge: 'Hedge', cliff: 'Cliff', rope: 'Rope', railing: 'Railing' }

const OVER = 'you can see over it, but not walk through'
const words = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, ' ')
const feet = (n: number): string => `${Math.round(n * 10) / 10} ft`

function lineAt(sh: Extract<Shape, { type: 'line' }>, at: Pt): boolean {
  const reach = Math.max(0.16, (sh.width ?? 0.2) / 2)
  const pts = sh.points.map(corner)
  return pts.some((p, i) => i > 0 && segDistance(at, { a: pts[i - 1], b: p }) <= reach)
}

/** "Open window: you can climb through", "Portcullis: you can see and shoot through it". */
function wayName(o: Way): MapName {
  const name = nameOf(o)
  const state = o.broken ? 'broken ' : kindOf(o).fixed ? '' : isOpen(o) ? 'open ' : 'closed '
  const title = `${state}${name}`
  const l = letsThrough(o)
  const says =
    o.says ??
    (isOpen(o)
      ? o.type === 'window'
        ? 'you can climb through, for a little more movement'
        : undefined
      : l.walk
        ? 'you can walk through it, but not see through it'
        : l.shoot
          ? 'you can see and shoot through it'
          : l.see
            ? 'you can see through it'
            : l.light
              ? 'lets in light, but you cannot see through it'
              : undefined)
  return { title: title[0].toUpperCase() + title.slice(1), ...(says ? { says } : {}) }
}

function wallName(sh: Shape, name: string): MapName {
  if (sh.type === 'line' && sh.style === 'iron-fence') return { title: `${name}${sh.height !== undefined ? `, ${feet(sh.height)}` : ''}`, says: 'you can see and shoot through them, but not walk through' }
  if (seenOver(sh)) return { title: `${name === 'Wall' ? 'Low wall' : name}${sh.height !== undefined ? `, ${feet(sh.height)}` : ''}`, says: OVER }
  return { title: name, says: 'blocks your sight and your way' }
}

/** Is this point on an object's footprint? */
function onObject(sh: Extract<Shape, { type: 'object' }>, at: Pt): boolean {
  const b = objectBox(sh)
  const dx = at.x - b.cx
  const dy = at.y - b.cy
  const x = dx * Math.cos(-b.rot) - dy * Math.sin(-b.rot)
  const y = dx * Math.sin(-b.rot) + dy * Math.cos(-b.rot)
  return Math.abs(x) <= b.w / 2 && Math.abs(y) <= b.h / 2
}

function areaName(sh: Extract<Shape, { type: 'rect' | 'circle' | 'polygon' }>): MapName | null {
  const kind = sh.kind ?? 'floor'
  if (kind === 'wall') return wallName(sh, 'Wall')
  if (kind === 'void') return { title: 'Open drop', says: 'nothing to stand on' }
  const up = sh.elevation ? `${Math.abs(sh.elevation)} ft ${sh.elevation > 0 ? 'up' : 'down'}` : ''
  const bridge = bridgeOf(sh)
  if (bridge) return { title: [BRIDGES[bridge.style].name, up].filter(Boolean).join(', '), ...(sh.says ? { says: sh.says } : bridge.broken ? { says: 'broken: it ends over the gap' } : {}) }
  if (sh.terrain) {
    const t = TERRAIN[sh.terrain]
    const title = [t.name, sh.depth !== undefined ? `${feet(sh.depth)} deep` : '', up].filter(Boolean).join(', ')
    return { title, says: sh.says ?? t.says }
  }
  const name = fillWords(sh.fill)
  if (!name && !up && !sh.says) return null
  return { title: [name ?? 'Ground', up].filter(Boolean).join(', '), ...(sh.says ? { says: sh.says } : {}) }
}

/**
 * What is at this point of the map (in squares), as the player may know it: the map must be the one from sceneView, with
 * the ground named and the GM's notes gone. Null when there is nothing worth saying.
 */
export function nameAt(scene: { map: Shape[]; background?: string }, x: number, y: number): MapName | null {
  const at = { x, y }
  const each = <T>(fn: (sh: Shape) => T | null): T | null => {
    // Later shapes are drawn on top.
    for (let i = scene.map.length - 1; i >= 0; i--) {
      try {
        const hit = fn(scene.map[i])
        if (hit) return hit
      } catch {
        // a bad shape has no name
      }
    }
    return null
  }
  const near = (e: Seg): boolean => segDistance(at, e) <= 0.2
  const door = each((sh) => (isOpening(sh) && openingEdges(sh).some(near) ? wayName(sh) : null))
  if (door) return door
  const wall = each((sh) => {
    if (sh.type !== 'line' || (sh.kind ?? 'wall') !== 'wall' || !lineAt(sh, at)) return null
    const n = wallName(sh, LINE_WORDS[sh.style ?? ''] ?? 'Wall')
    return sh.says ? { ...n, says: `${sh.says}; ${n.says}` } : n
  })
  if (wall) return wall
  const thing = each((sh) => {
    if (sh.type !== 'object' || !onObject(sh, at)) return null
    if (isTrapdoor(sh)) return { ...wayName(sh), ...(sh.label ? { says: sh.label } : {}) }
    const says = sh.says ?? (objectBlocks(sh) ? (seenOver(sh) ? OVER : 'blocks your sight') : objectDef(sh.what).difficult ? 'slow going' : undefined)
    return { title: sh.label ?? words(sh.what), ...(says ? { says } : {}) }
  })
  if (thing) return thing
  const ground = each((sh) => ((sh.type === 'rect' || sh.type === 'circle' || sh.type === 'polygon') && areaHas(sh, x, y) ? { name: areaName(sh) } : null))
  if (ground) return ground.name
  const back = fillWords(scene.background)
  return back ? { title: back } : null
}

