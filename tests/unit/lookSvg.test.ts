import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { cardSvg } from '../../src/shared/cardArt'
import { CARD_LAYOUTS, CARD_PARTS, TIMES, RegionMapSchema, mapView } from '../../src/shared/places'
import { mapSvg } from '../../src/shared/mapArt'
import { TEMPLATE } from './helpers'
import { generateMap, MAP_STYLES } from '../../src/shared/mapgen'
import { schematicSvg } from '../../src/shared/mapgen/schematic'
import { SceneSchema } from '../../src/shared/scene'

// The GM's previews draw these SVGs as pictures on their own, which is strict XML: a tag with the same attribute
// twice draws nothing at all (the card page forgives it, so the player never saw the problem).

function duplicates(svg: string): string[] {
  const bad: string[] = []
  for (const tag of svg.matchAll(/<([a-zA-Z]+)((?:\s+[a-zA-Z:-]+="[^"]*")*)\s*\/?>/g)) {
    const names = [...tag[2].matchAll(/([a-zA-Z:-]+)="/g)].map((m) => m[1])
    const twice = names.filter((n, i) => names.indexOf(n) !== i)
    if (twice.length) bad.push(`<${tag[1]}> ${twice.join(', ')}`)
  }
  return bad
}

const STYLES = ['gable', 'flat', 'cone', 'dome', 'battlement', 'round', 'pine', 'bare', 'bottles', 'books', 'goods', 'weapons', 'spears', 'shields', 'nets', 'rail', 'palisade', 'stone', 'robed', 'armoured', 'wall', 'full', undefined]

describe('preview SVGs are valid pictures on their own', () => {
  it('every card layout at every time of day (and 2 more)', () => {
    // every card layout at every time of day
    for (const layout of CARD_LAYOUTS) for (const time of TIMES) expect(duplicates(cardSvg({ layout, time } as never, `${layout}-${time}`)), `${layout} ${time}`).toEqual([])

    // the demo cards and the demo region map
    {
      for (const f of ['drowned-lantern', 'hollins-outfitters', 'lantern-row']) {
        const c = JSON.parse(readFileSync(path.join(TEMPLATE, 'cards', `${f}.json`), 'utf8'))
        expect(duplicates(cardSvg(c.art ?? { layout: 'blank' }, f)), f).toEqual([])
      }
      const m = RegionMapSchema.parse(JSON.parse(readFileSync(path.join(TEMPLATE, 'maps', 'millbrook.json'), 'utf8')))
      expect(duplicates(mapSvg(mapView('millbrook', m)))).toEqual([])
    }

    // the plan pictures generate_map sends back
    for (const style of MAP_STYLES) {
      const g = generateMap({ style, id: 't', name: 'T', seed: 'look' })
      for (const l of g.levels) expect(duplicates(schematicSvg(SceneSchema.parse(l.scene), l.rooms, 20)), style).toEqual([])
    }
  }, 60_000)

  it.each([false, true])('every card part in every style, lit and flipped: %s', (lit) => {
    // All the styles of one part share a picture, a few in each spot (a spot with too many leaves some out).
    const sides = ['left', 'centre', 'right'] as const
    const depths = ['front', 'middle', 'back'] as const
    for (const part of CARD_PARTS) {
      const styled = STYLES.map((style, i) => ({ part, side: sides[i % 3], depth: depths[Math.floor(i / 3) % 3], text: 'Inn', lit, flip: lit, ...(style ? { style } : {}) }))
      const svg = cardSvg({ layout: 'blank', parts: [{ part: 'building', side: 'centre', depth: 'middle' }, ...styled] } as never, 'x')
      expect(duplicates(svg), `${part} ${lit ? 'lit' : ''}`).toEqual([])
    }
  }, 60_000)
})
