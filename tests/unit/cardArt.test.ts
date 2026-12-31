import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { cardPicture, cardSvg, checkCardArt, crowds, movingCard, oldRoom, placeScene, sideDepth } from '../../src/shared/cardArt'
import { landmarkHint } from '../../src/shared/cardLandmark'
import { LANDMARKS } from '../../src/shared/landmarks'
import { CITY } from '../../src/shared/cardCity'
import { eastern, greatOf } from '../../src/shared/cardEast'
import { readDamage } from '../../src/shared/cardDamage'
import { canBuild, readWorks } from '../../src/shared/cardWorks'
import { rng } from '../../src/shared/cardDraw'
import { skyFor } from '../../src/shared/cardSky'
import { planStreet } from '../../src/shared/cardStreet'
import { lookFromWords } from '../../src/shared/cardLook'
import { missingFromPicture } from '../../src/shared/cardWords'
import { mapFromCard } from '../../src/shared/mapgen/fromCard'
import { CARD_AIR, CARD_DAMAGE, CARD_HOUSES, CARD_LAYOUTS, CARD_PARTS, CARD_WEATHER, CARD_WORKS, CardArtSchema, SceneCardSchema, TIMES, artNow, type CardAir, type CardArt, type CardPart } from '../../src/shared/places'
import { TEMPLATE } from './helpers'

const item = (art: CardArt, n: number) => placeScene(art, 't').items.find((i) => i.own === n)!

describe('scene card pictures: placing by words', () => {
  it('takes side and depth words, and reads old x and y as a side and a depth (and 5 more)', () => {
    // takes side and depth words, and reads old x and y as a side and a depth
    expect(sideDepth({ part: 'barrel', side: 'left', depth: 'back' }, 'street')).toEqual({ side: 'left', depth: 'back' })
    expect(sideDepth({ part: 'barrel', x: 10, y: 96 }, 'street', 70)).toEqual({ side: 'left', depth: 'front' })
    expect(sideDepth({ part: 'barrel', x: 50, y: 74 }, 'street', 70)).toEqual({ side: 'centre', depth: 'back' })
    expect(sideDepth({ part: 'barrel', x: 90, y: 85 }, 'street', 70)).toEqual({ side: 'right', depth: 'middle' })
    // Old interiors: a window above the floor line was on the back wall.
    expect(sideDepth({ part: 'window', x: 50, y: 44 }, 'room', 78)).toEqual({ side: 'centre', depth: 'back' })

    // puts things further back further away, and the left on the left
    {
      const art: CardArt = { layout: 'blank', parts: [{ part: 'barrel', side: 'left', depth: 'front' }, { part: 'barrel', side: 'right', depth: 'back' }] }
      const a = item(art, 0)
      const b = item(art, 1)
      expect(a.z).toBeLessThan(b.z)
      expect(a.X).toBeLessThan(0)
      expect(b.X).toBeGreaterThan(0)
    }

    // hangs wall things on the right wall: side walls in a room, the far end of a street
    {
      const room = placeScene({ layout: 'tavern-inside', parts: [{ part: 'window', side: 'left', depth: 'middle' }, { part: 'shelf', side: 'centre', depth: 'back' }] }, 't').items
      expect(room.find((i) => i.own === 0)!.on).toBe('left')
      expect(room.find((i) => i.own === 1)!.on).toBe('back')
      const street = placeScene({ layout: 'street', parts: [{ part: 'sign', side: 'right', depth: 'front', text: 'Inn' }] }, 't').items
      expect(street.find((i) => i.own === 0)!.on).toBe('right')
    }

    // spreads things that share a spot instead of stacking them
    {
      const items = placeScene({ layout: 'blank', parts: [{ part: 'barrel', side: 'centre', depth: 'middle', count: 3 }] }, 't').items.filter((i) => i.own === 0)
      expect(items).toHaveLength(3)
      const xs = items.map((i) => i.X).sort((a, b) => a - b)
      expect(xs[1] - xs[0]).toBeGreaterThan(0.5)
      expect(xs[2] - xs[1]).toBeGreaterThan(0.5)
    }

    // replaces the layout's parts of a kind the GM draws, but adds buildings and trees
    {
      const own = placeScene({ layout: 'shop-inside', parts: [{ part: 'shelf', side: 'right', depth: 'back' }] }, 't').items.filter((i) => i.p.part === 'shelf')
      expect(own.every((i) => i.own === 0)).toBe(true)
      const trees = placeScene({ layout: 'forest-clearing', parts: [{ part: 'tree', side: 'centre', depth: 'back' }] }, 't').items.filter((i) => i.p.part === 'tree')
      expect(trees.some((i) => i.own < 0)).toBe(true)
      expect(trees.some((i) => i.own === 0)).toBe(true)
    }

    // builds a fort on a knoll: things at its spot join the fort, things at its depth stand on the hill
    {
      const art: CardArt = {
        layout: 'blank',
        parts: [
          { part: 'knoll', side: 'centre', depth: 'middle' },
          { part: 'wall', side: 'centre', depth: 'middle' },
          { part: 'tower', side: 'centre', depth: 'middle', count: 4 },
          { part: 'building', side: 'centre', depth: 'middle' },
          { part: 'building', side: 'centre', depth: 'middle' },
          { part: 'banner', side: 'centre', depth: 'middle', color: '#18181c' },
          { part: 'banner', side: 'centre', depth: 'middle', color: '#18181c' },
          { part: 'kiln', side: 'left', depth: 'middle' },
          { part: 'barrel', side: 'right', depth: 'front' }
        ]
      }
      const { site, items } = placeScene(art, 't')
      expect(site.fort).toMatchObject({ ring: true, towers: 4, gatehouse: true, inner: [{}], banners: [{ col: '#18181c' }] })
      expect(site.fort!.e).toBeCloseTo(site.knoll!.H)
      expect(items.filter((i) => i.own <= 5 && i.own >= 0).every((i) => i.fort)).toBe(true)
      const kiln = items.find((i) => i.p.part === 'kiln')!
      expect(kiln.X).toBeLessThan(site.knoll!.X)
      expect(kiln.e).toBeGreaterThan(1)
      expect(items.find((i) => i.p.part === 'barrel')!.e ?? 0).toBe(0)
      // Without a knoll a wall in the open is one long curtain, and towers at its depth stand along it.
      const town = placeScene({ layout: 'blank', parts: [{ part: 'wall', side: 'centre', depth: 'back' }, { part: 'tower', side: 'left', depth: 'back' }, { part: 'arch', side: 'centre', depth: 'back' }] }, 't').site
      expect(town.fort).toMatchObject({ ring: false, gate: true, gatehouse: false })
      expect(town.fort!.towerAt[0]).toBeLessThan(0)
    }
  })
})

describe('scene card pictures: old cards', () => {
  it('draws an old room (no layout, a wall, a floor and furniture) as a room, and leaves outdoor walls alone (and 1 more)', () => {
    // draws an old room (no layout, a wall, a floor and furniture) as a room, and leaves outdoor walls alone
    {
      const room = oldRoom({ parts: [{ part: 'wall', x: 50, y: 74, color: '#6b5a48' }, { part: 'floor', y: 74, color: '#4a3a2c' }, { part: 'hearth', x: 80, y: 75 }, { part: 'table', x: 46, y: 94 }, { part: 'clouds' }] })
      expect(room.layout).toBe('tavern-inside')
      expect(room.palette).toMatchObject({ wall: '#6b5a48', ground: '#4a3a2c' })
      expect(room.parts!.map((p) => p.part)).toEqual(['hearth', 'table'])
      expect(oldRoom({ parts: [{ part: 'wall' }, { part: 'floor' }, { part: 'pillar' }, { part: 'bench' }] }).layout).toBe('hall')
      const gate = { parts: [{ part: 'wall' as const }, { part: 'floor' as const }, { part: 'road' as const }, { part: 'table' as const }] }
      expect(oldRoom(gate)).toBe(gate)
    }

    // floats boats on open water and moors dock boats on the water side
    {
      const open = placeScene({ layout: 'blank', parts: [{ part: 'water', depth: 'middle' }, { part: 'boat', side: 'right', depth: 'front' }] }, 't').items
      const boat = open.find((i) => i.p.part === 'boat')!
      expect(boat.z).toBeGreaterThan(11)
      expect(boat.z).toBeLessThan(16.5)
      const dock = placeScene({ layout: 'docks', parts: [{ part: 'boat', side: 'right', depth: 'front' }] }, 't').items.find((i) => i.p.part === 'boat')!
      expect(dock.X).toBeLessThan(-5)
    }
  })
})

describe('scene card pictures: notes for the GM', () => {
  it('says individual people are not drawn, and puts them nowhere; warns about a crowded spot and buildings indoors; has nothing to say about a plain layout', () => {
    // says individual people are not drawn, and puts them nowhere
    {
      const art: CardArt = { layout: 'street', parts: [{ part: 'figure', x: 40, y: 92, count: 2 }] }
      expect(checkCardArt(art, 't').join(' ')).toMatch(/Individual people are not drawn/)
      expect(placeScene(art, 't').items.some((i) => i.p.part === 'figure')).toBe(false)
    }

    // warns about a crowded spot and buildings indoors
    {
      const parts = Array.from({ length: 8 }, () => ({ part: 'barrel' as const, side: 'left' as const, depth: 'front' as const }))
      expect(checkCardArt({ layout: 'blank', parts }, 't').join(' ')).toMatch(/crowded/)
      expect(checkCardArt({ layout: 'hall', parts: [{ part: 'building' }] }, 't').join(' ')).toMatch(/not drawn inside a room/)
    }

    // has nothing to say about a plain layout
    for (const layout of CARD_LAYOUTS) expect(checkCardArt({ layout }, layout), layout).toEqual([])
  })
})

describe('scene card pictures: drawing', () => {
  it('draws every layout at every time and in every weather, with a crowd', () => {
    // Each layout meets every hour and every weather, not every pair of them; the skies have a test of their own.
    for (const [l, layout] of CARD_LAYOUTS.entries())
      for (const [w, weather] of CARD_WEATHER.entries()) {
        const time = TIMES[(l + w) % TIMES.length]
        const svg = cardSvg({ layout, time, weather, crowd: 'busy' }, `${layout}-${time}`)
        expect(svg, `${layout} ${time} ${weather}`).toMatch(/^<svg[\s\S]*<\/svg>$/)
        expect(svg).not.toContain('NaN')
        expect(svg.length).toBeGreaterThan(5000)
      }
  }, 40_000)

  it('draws a sky for every hour, weather and kind of air', () => {
    const sky = (art: CardArt, id = 'sky'): string => cardSvg({ layout: 'blank', ...art }, id)
    for (const time of TIMES)
      for (const weather of CARD_WEATHER)
        for (const air of CARD_AIR) {
          const { svg, faults } = cardPicture({ layout: 'blank', time, weather, air, day: 4 }, 'sky')
          expect(faults, `${time} ${weather} ${air}`).toEqual([])
          expect(svg, `${time} ${weather} ${air}`).not.toContain('NaN')
        }
    // The cleaner the air, the more stars.
    const stars = (air: CardAir): number => (sky({ time: 'night', air, day: 26, parts: [{ part: 'clouds', style: 'none' }] }).match(/h0M/g) ?? []).length
    const counts = (['wild', 'country', 'town', 'city', 'smoky'] as const).map(stars)
    expect(counts).toEqual([...counts].sort((a, b) => b - a))
    expect(counts[0]).toBeGreaterThan(counts[3] * 10)
    // A new moon gives no light and is not there; a full one throws shadows.
    const skyOver = (art: CardArt, seed = 7): ReturnType<typeof skyFor> => { const { set, items } = placeScene(art, 't'); return skyFor(art, set, items, seed) }
    const at = (day: number): ReturnType<typeof skyFor> => skyOver({ time: 'night', day })
    expect(at(26).lamp).toBeNull()
    expect(at(11).lamp).not.toBeNull()
    // Places share a day's kind of sky, and the days differ.
    const kind = (day: number, seed: number): string => { const s = skyOver({ time: 'day', day }, seed); return `${s.clouds} ${s.top}` }
    expect(kind(3, 1)).toBe(kind(3, 2))
    expect(new Set(Array.from({ length: 20 }, (_, d) => kind(d + 1, 1))).size).toBeGreaterThan(5)
    // The air fits the place unless the GM says otherwise.
    const air = (art: CardArt): string => skyOver(art).air
    expect([air({ layout: 'market' }), air({ layout: 'pass' }), air({ layout: 'fields' }), air({ layout: 'market', air: 'wild' })]).toEqual(['city', 'wild', 'country', 'wild'])
  }, 40_000)

  it('draws every part in every layout without breaking (and 3 more)', () => {
    // draws every part in every layout without breaking
    for (const layout of CARD_LAYOUTS) {
      const parts = CARD_PARTS.map((part, i) => ({ part, side: (['left', 'centre', 'right'] as const)[i % 3], depth: (['front', 'middle', 'back'] as const)[i % 3], text: 'Sign <b>&' }))
      const svg = cardSvg({ layout, time: 'night', parts }, layout)
      expect(svg, layout).not.toContain('NaN')
      expect(svg, layout).not.toContain('<b>')
    }
    // Older cards place things by x and y.
    const old = cardSvg({ layout: 'blank', parts: CARD_PARTS.map((part, i) => ({ part, x: (i * 7) % 100, y: 80, text: 'Sign <b>&' })) }, 'x')
    expect(old).not.toMatch(/NaN|undefined/)
    expect(old).toContain('Sign &lt;b&gt;&amp;')

    // draws ground of every kind in its own colour, a bare tree in the trunk colour given, and shadows as told
    {
      for (const style of ['frost', 'snow', 'grass', 'mud', 'leaves', 'sand'])
        for (const [layout, edge] of [['blank', 'sharp'], ['street', 'soft'], ['cave-inside', undefined]] as const) {
          const svg = cardSvg({ layout, parts: [{ part: 'ground', style, side: 'left', edge }, { part: 'ground', style, color: '#12fe34', depth: 'front', edge }, { part: 'road' }] }, 'g')
          expect(svg, `${style} ${layout}`).not.toMatch(/NaN|undefined/)
          if (layout === 'blank') expect(svg, style).toContain('fill="#12fe34"')
        }
      const near = (style: string): string => cardSvg({ layout: 'blank', shadows: 'none', parts: [{ part: 'tree', style, side: 'left', depth: 'front', color: '#ff00ff' }] }, 'b')
      expect(new Set(['bare', 'frosted bare', 'snowy bare', 'round', 'frosted round', 'snowy round', 'pine', 'frosted pine', 'snowy pine'].map(near)).size).toBe(9)
      expect(near('bare')).toMatch(/fill="#(f|e)[0-9a-f]0[0-9a-f](f|e)[0-9a-f]"/)
      const cast = (shadows?: 'away' | 'toward' | 'none', weather: 'clear' | 'overcast' = 'clear'): string => /<g fill="[^"]*" opacity="[^"]*" filter="url\(#soft.*?<\/g>/.exec(cardSvg({ layout: 'blank', time: 'dusk', weather, shadows, parts: [{ part: 'signpost' }] }, 's'))?.[0] ?? ''
      expect(cast()).toBe(cast('away'))
      expect(cast()).not.toBe('')
      expect(cast('toward')).not.toBe(cast())
      expect([cast('none'), cast(undefined, 'overcast')]).toEqual(['', ''])
    }

    // is the same picture every time for the same card
    {
      const art: CardArt = { layout: 'market', time: 'dusk', crowd: 'busy' }
      expect(cardSvg(art, 'm')).toBe(cardSvg(art, 'm'))
    }

    // darkens night but leaves lit pools round lamps
    {
      const night = cardSvg({ layout: 'street', time: 'night' }, 's')
      expect(night).toMatch(/mask="url\(#lit/)
      expect(night).toMatch(/<mask id="lit[^"]*"><rect[^>]*\/><circle/)
      expect(cardSvg({ layout: 'street', time: 'day' }, 's')).not.toMatch(/mask="url\(#lit/)
    }

    // draws the demo cards and accepts the new words in the schema
    for (const f of ['drowned-lantern', 'hollins-outfitters', 'lantern-row']) {
      const c = JSON.parse(readFileSync(path.join(TEMPLATE, 'cards', `${f}.json`), 'utf8'))
      expect(cardSvg(CardArtSchema.parse(c.art), f)).not.toContain('NaN')
    }
    expect(CardArtSchema.parse({ layout: 'camp', weather: 'snow', crowd: 'thin', parts: [{ part: 'tent', side: 'left', depth: 'back' }] }).parts![0].side).toBe('left')
  }, 40_000)
})

describe('scene card pictures: the size of a room', () => {
  const ROOM_LAYOUTS = ['tavern-inside', 'shop-inside', 'temple-inside', 'hall', 'house-inside', 'cellar', 'cave-inside'] as const
  it('draws every room at every size and under every roof, and leaves a room with no size as it was', () => {
    for (const layout of ROOM_LAYOUTS) {
      const deep = ['tiny', 'small', undefined, 'large', 'huge', '8 x 8 ft', '10 x 100 ft', '300 x 300 x 90 ft'].map((size, i) => {
        const art: CardArt = { layout, size, time: i % 2 ? 'night' : 'day', roof: ([undefined, 'hole', 'half', 'gone'] as const)[i % 4], damage: i === 3 ? 'damaged' : undefined, crowd: 'thin', parts: [{ part: 'chest', side: 'left' }] }
        const { svg, faults } = cardPicture(art, layout)
        expect(faults, `${layout} ${size}`).toEqual([])
        expect(svg, `${layout} ${size}`).not.toMatch(/NaN|undefined/)
        expect(placeScene(art, layout).items.some((q) => q.p.part === 'chest' && q.own === 0), `${layout} ${size}`).toBe(true)
        return placeScene(art, layout).set.deep
      })
      expect(deep.slice(0, 5), layout).toEqual([...deep.slice(0, 5)].sort((a, b) => a - b))
      expect(cardSvg({ layout, size: 'medium' }, 'm'), layout).toBe(cardSvg({ layout }, 'm'))
    }
    // A street has no such size.
    expect(cardSvg({ layout: 'street', size: 'huge' }, 's')).toBe(cardSvg({ layout: 'street' }, 's'))
  }, 60_000)

  it('reads a size in feet or from the name, and asks for one the words speak of', () => {
    expect(placeScene({ layout: 'hall', size: '40 x 80 x 30 ft' }, 's').set).toMatchObject({ half: 6.096, ceil: 9.144, size: 'medium' })
    for (const size of ['Large', '40x80', '40 by 80 feet']) expect(CardArtSchema.safeParse({ layout: 'hall', size }).success, size).toBe(true)
    for (const size of ['enormous', '40', 'forty feet']) expect(CardArtSchema.safeParse({ layout: 'hall', size }).success, size).toBe(false)
    const named = (name: string, layout: CardArt['layout'] = 'hall'): string | undefined => lookFromWords({ layout }, name).size
    expect([named('The big hall'), named('A vast old cavern', 'cave-inside'), named('Cramped cell', 'cellar'), named('Town Hall'), named('The Great Stag', 'tavern-inside'), named('The big hall', 'street')]).toEqual(['large', 'huge', 'tiny', undefined, undefined, undefined])
    expect(lookFromWords({ layout: 'hall', size: 'small' }, 'The big hall').size).toBe('small')
    const says = (mood: string, art: CardArt): string => missingFromPicture({ name: 'Foundry', mood, art }, 's').join()
    expect(says('A vast stone hall with half its roof gone.', { layout: 'hall' })).toMatch(/size.*huge.*roof/)
    expect(says('A vast stone hall with half its roof gone.', { layout: 'hall', size: 'huge', roof: 'half' })).toBe('')
  })

  it('keeps the fires the GM asks for in a damaged place, and none in a burnt one', () => {
    const coals = (damage: CardArt['damage'], lit?: boolean): number => movingCard({ layout: 'hall', damage, parts: (['front', 'middle', 'back'] as const).map((depth) => ({ part: 'forge', side: 'left', depth, lit })) }, 'f').motion?.moves.filter((m) => m.kind === 'coals').length ?? 0
    expect([coals(undefined), coals('damaged'), coals('damaged', false), coals('burnt')]).toEqual([3, 3, 0, 0])
  })
})

describe('scene card pictures: more places', () => {
  it('puts a bridge over the river and breaks a ruined place down', () => {
    const scene = placeScene({ layout: 'bridge' }, 't')
    const river = scene.items.find((i) => i.p.part === 'water') as unknown as { body: { z0: number; z1: number } }
    const bridge = scene.items.find((i) => i.p.part === 'bridge')!
    expect(bridge.z).toBeGreaterThan(river.body.z0)
    expect(bridge.z).toBeLessThan(river.body.z1)
    const ruins = placeScene({ layout: 'forest-clearing', ruined: true, parts: [{ part: 'wall', side: 'centre', depth: 'back' }, { part: 'building', side: 'left' }] }, 't')
    expect(ruins.site.fort?.ruined).toBe(true)
    expect(ruins.items.find((i) => i.p.part === 'building')?.ruined).toBe(true)
    expect(cardSvg({ layout: 'street', ruined: true }, 't')).toContain('<svg')
  })
})

describe('scene card pictures: everyday things and herds', () => {
  it('puts a bed along a side wall and draws every beast of a herd', () => {
    const bed = item({ layout: 'tavern-inside', parts: [{ part: 'bed', side: 'left', depth: 'middle' }] }, 0)
    expect(bed.X).toBeLessThan(-5)
    const art: CardArt = { layout: 'fields', parts: [{ part: 'herd', side: 'centre', depth: 'middle', style: 'cattle', count: 5 }] }
    const field = placeScene(art, 't')
    expect(crowds(art, field.set, field.items, field.site, rng(1)).beasts).toHaveLength(5)
    expect(cardSvg({ layout: 'shop-inside', weather: 'rain' }, 't')).not.toContain('#c8d2e0')
  })
})

describe('scene card pictures: places of their own', () => {
  const things = (art: CardArt, id: string): string => JSON.stringify(placeScene(art, id).items.map((i) => [i.p.part, i.side, i.depth, i.p.style]))

  it('builds the houses of each region its own way, and a church where its spire can be seen', () => {
    // no word about the houses means the timbered ones, as every older card was drawn
    const street = (houses?: CardArt['houses']): string => cardSvg({ layout: 'street', ...(houses ? { houses } : {}) }, 'same')
    expect(street('timber')).toBe(street())
    expect(new Set(CARD_HOUSES.map((h) => street(h))).size).toBe(CARD_HOUSES.length)

    // every way of building draws in every place that has houses, whole or ruined, and one house can differ
    const styles = ['turned', 'gable', 'stone', 'church', 'abbey']
    let n = 0
    for (const houses of CARD_HOUSES)
      for (const layout of ['street', 'market', 'gate', 'docks', 'courtyard', 'fields'] as const)
        for (const ruined of [false, true]) {
          const parts: CardArt['parts'] = [{ part: 'building', side: 'right', depth: 'middle', style: styles[n % 5] }, { part: 'building', side: 'centre', depth: 'back', style: styles[(n++ + 3) % 5] }]
          const { svg, faults } = cardPicture({ layout, houses, ruined, time: 'dusk', weather: 'snow', parts }, 'h')
          expect(faults, `${houses} ${layout}`).toEqual([])
          expect(svg).not.toMatch(/NaN|undefined|Infinity/)
        }

    // windows the GM asks for on the far house are among its own, never on top of them or over its door
    for (const houses of CARD_HOUSES)
      for (const layout of ['street', 'courtyard'] as const)
        for (const count of [1, 3, 5]) {
          const { set, items } = placeScene({ layout, houses, parts: [{ part: 'window', side: 'centre', depth: 'back', count, lit: true }] }, `w${count}`)
          for (const h of planStreet(set, items).end) {
            const at = (h.windows ?? []).map((w) => w.u)
            for (const [i, u] of at.entries()) expect(u - (at[i - 1] ?? -Infinity), `${houses} ${layout} ${count}`).toBeGreaterThan(1.3)
            if (h.door) for (const u of at) expect(Math.abs(u - (h.x0 + h.x1) / 2)).toBeGreaterThan(1.05)
          }
        }

    // a church asked for close by stands far enough off
    for (const style of ['church', 'abbey']) {
      const { items } = placeScene({ layout: 'blank', parts: [{ part: 'building', side: 'left', depth: 'front', style }] }, 'c')
      const it = items.find((i) => i.p.style === style)!
      expect(it.gone).toBeFalsy()
      expect(it.z).toBeGreaterThanOrEqual(21)
    }
  })

  it('builds the lands of the east: great buildings and marvels from every side, gateways, things and rooms', () => {
    const draws = (art: CardArt, what: string): void => {
      const { svg, faults } = cardPicture(art, 'east')
      expect(faults, what).toEqual([])
      expect(svg, what).not.toMatch(/NaN|undefined|Infinity/)
    }
    const ways = ['us', 'half left', 'left', 'away', 'half right']
    const greats = {
      chinese: ['dragon temple', 'lantern tower', 'pagoda', 'palace', 'teahouse', 'temple'],
      japanese: ['spirit tree', 'turtle shrine', 'castle', 'pagoda', 'bathhouse', 'shrine', 'temple'],
      indian: ['lotus palace', 'elephant temple', 'serpent temple', 'stupa', 'gopuram', 'mausoleum', 'palace', 'temple']
    }
    const harms = [undefined, 'burning', 'ruined', 'destroyed'] as const
    let n = 0
    for (const [land, names] of Object.entries(greats))
      for (const name of names) {
        for (const style of [`${land} ${name}`, `floating ${land} ${name}`]) {
          const art: CardArt = { layout: 'blank', time: n % 2 ? 'day' : 'night', weather: n % 3 ? 'clear' : 'snow', parts: [{ part: 'building', side: 'centre', style, facing: ways[n % 5], damage: harms[n % 4] }] }
          expect(greatOf(placeScene(art, 'east').items.find((i) => i.own === 0 && !i.gone)?.p.style)?.name, style).toBe(name)
          draws(art, style)
          n++
        }
        // where such houses are built its own word is enough
        expect(eastern({ part: 'building', style: name }, land as CardArt['houses']).style).toBe(`${land} ${name}`)
      }

    // everything else of such a land, whole or broken, indoors and out
    const things = ['lantern', 'stall', 'well', 'shrine', 'bell', 'pavilion', 'guardian', 'gateway', 'incense'] as const
    for (const houses of ['chinese', 'japanese', 'indian'] as const) {
      for (const [i, facing] of ways.entries())
        draws({ layout: 'blank', houses, time: 'dusk', damage: harms[i % 4], parts: [...things.map((part, j) => ({ part, side: (['left', 'centre', 'right'] as const)[(i + j) % 3], depth: j % 2 ? ('middle' as const) : ('front' as const), facing })), { part: 'gatehouse', facing }] }, `${houses} things ${facing}`)
      for (const layout of ['house-inside', 'hall', 'temple-inside', 'cellar'] as const) draws({ layout, houses, parts: [{ part: 'door', side: 'centre' }, { part: 'window', side: 'left' }, { part: 'lantern' }, { part: 'pillar', count: 2 }] }, `${houses} ${layout}`)
      draws({ layout: 'blank', houses, parts: [{ part: 'wall', style: 'ring', depth: 'middle' }, { part: 'gatehouse', depth: 'middle' }, { part: 'bridge' }] }, `${houses} fort`)
    }
    for (const style of ['maple', 'ginkgo', 'wisteria', 'bamboo', 'banyan', 'snowy bamboo']) draws({ layout: 'blank', parts: [{ part: 'tree', style }] }, style)

    // a stall with fine china is not a Chinese one, and nothing changes where no land is named
    expect(eastern({ part: 'stall', style: 'fine china' }).style).toBe('fine china')
    expect(eastern({ part: 'well' })).toEqual({ part: 'well' })
  })

  it('keeps a place the same at every hour and in every weather (and 5 more)', () => {
    // keeps a place the same at every hour and in every weather
    {
      const houses = (art: CardArt): string => {
        const { set, items } = placeScene(art, 'lantern-row')
        return JSON.stringify(planStreet(set, items))
      }
      const first = houses({ layout: 'street', time: 'day', weather: 'clear' })
      for (const time of TIMES) for (const weather of CARD_WEATHER) expect(houses({ layout: 'street', time, weather }), `${time} ${weather}`).toBe(first)
    }

    // gives different taverns different arrangements
    {
      const seen = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => things({ layout: 'tavern-inside' }, `tavern-${id}`)))
      expect(seen.size).toBeGreaterThan(3)
    }

    // reads the sort of place from its name, and what the GM says wins
    expect(lookFromWords({ layout: 'tavern-inside' }, "The Drowned Eel, a sailors' dive")).toMatchObject({ wealth: 'poor', flavour: 'harbour' })
    expect(lookFromWords({ layout: 'tavern-inside', wealth: 'rich' }, "a sailors' dive").wealth).toBe('rich')

    // follows the clock and the weather, unless held or written this very hour
    {
      const card = SceneCardSchema.parse({ schemaVersion: 1, name: 'Green', art: { layout: 'street', time: 'day', weather: 'clear' }, drawnAt: { day: 1, time: 'day' } })
      expect(artNow(card, { day: 1, time: 'day' })).toMatchObject({ time: 'day', weather: 'clear' })
      expect(artNow(card, { day: 2, time: 'night', weather: 'snow' })).toMatchObject({ time: 'night', weather: 'snow' })
      // a finer word for the same weather stays
      expect(artNow({ ...card, art: { ...card.art, weather: 'rain' } }, { day: 2, weather: 'light rain' }).weather).toBe('rain')
      expect(artNow({ ...card, art: { ...card.art, hold: true } }, { day: 2, time: 'night', weather: 'snow' })).toMatchObject({ time: 'day', weather: 'clear' })
    }

    // leaves out a part that cannot be drawn, names it, and draws the rest
    {
      const broken = { part: 'barrel', side: 'left', depth: 'front', get color(): string { throw new Error('no such colour') } } as unknown as NonNullable<CardArt['parts']>[number]
      const { svg, faults } = cardPicture({ layout: 'market', parts: [broken] }, 'x')
      expect(faults.join()).toMatch(/barrel \(left front\) could not be drawn/)
      expect(svg.length).toBeGreaterThan(5000)
    }

    // names what the words promise and the picture lacks, and stays quiet otherwise
    {
      const card = (mood: string, art: CardArt) => ({ name: 'The Square', mood, art })
      expect(missingFromPicture(card('An old well stands by the gallows.', { layout: 'blank' }), 's')).toEqual(['a well', 'a gallows'])
      expect(missingFromPicture(card('An old well stands here.', { layout: 'blank', parts: [{ part: 'well' }] }), 's')).toEqual([])
      expect(missingFromPicture(card('The road is well kept. There is no fountain.', { layout: 'blank' }), 's')).toEqual([])
    }
  })
})

describe('scene card pictures: a town', () => {
  it('draws every style of every town thing, and sets some out by itself', () => {
    // No two styles look the same, and none is drawn as another.
    for (const [part, q] of Object.entries(CITY)) {
      const looks = q.styles.map(([style]) => cardSvg({ layout: 'blank', parts: [{ part: part as CardPart['part'], style, side: 'left', depth: 'front' }] }, 'c'))
      for (const svg of looks) expect(svg, part).not.toMatch(/NaN|undefined/)
      expect(new Set(looks).size, part).toBe(q.styles.length)
    }
    // Fire burns in the colour asked for.
    const fire = (style: string): string => cardSvg({ layout: 'blank', time: 'night', parts: [{ part: 'brazier', style, side: 'left', depth: 'front' }] }, 'f')
    expect(fire('blue tripod')).toContain('#3f8ef0')
    expect(fire('tripod')).not.toContain('#3f8ef0')

    // A bare street gets a few things; one the GM has filled, or a ruined one, none.
    const town = (art: CardArt): string[] => placeScene(art, 't').items.filter((i) => i.own < 0 && (CITY[i.p.part] || i.p.part === 'sign')).map((i) => i.p.part)
    expect(town({ layout: 'street' }).length).toBeGreaterThan(1)
    expect(town({ layout: 'gate' })).toContain('guard-house')
    expect(town({ layout: 'street', ruined: true }).filter((part) => part !== 'rubble' && part !== 'wreckage')).toEqual([])
    expect(town({ layout: 'street', parts: Array.from({ length: 8 }, () => ({ part: 'bench' as const })) })).toEqual([])

    // What it is on the map of the place.
    const map = mapFromCard({ name: 'The Square' }, { layout: 'market', parts: [{ part: 'brazier', side: 'left', depth: 'front' }] }, 'm')
    expect(map.features?.some((f) => f.what === 'brazier')).toBe(true)
  })
})

describe('scene card pictures: fire, war and ruin', () => {
  it('draws every place and every thing in every state, and leaves whole ones alone', () => {
    // Every layout and every part, each in two states: no faults, nothing missing in the drawing, none too heavy.
    const cards: CardArt[] = [0, 3].flatMap((from) => [
      ...CARD_LAYOUTS.map((layout, i): CardArt => ({ layout, damage: CARD_DAMAGE[(i + from) % 6], time: 'dusk' })),
      ...Array.from({ length: Math.ceil(CARD_PARTS.length / 7) }, (_, i): CardArt => ({
        layout: from ? 'hall' : 'blank',
        parts: CARD_PARTS.slice(i * 7, i * 7 + 7).map((part, n) => ({ part, damage: CARD_DAMAGE[(n + i + from) % 6], side: (['left', 'centre', 'right'] as const)[n % 3], depth: n < 3 ? 'front' : 'middle' }))
      }))
    ])
    for (const art of cards) {
      const { svg, faults } = cardPicture(art, 'd')
      const what = `${art.layout} ${art.damage ?? art.parts?.map((p) => `${p.part} ${p.damage}`).join()}`
      expect(faults, what).toEqual([])
      expect(/NaN|undefined/.test(svg), what).toBe(false)
      expect(svg.length, what).toBeLessThan(2_100_000)
    }

    // Each state looks its own, for a house, a cart and a bridge alike; the word may stand in the style.
    for (const part of ['building', 'cart', 'bridge', 'crops', 'wall'] as const) {
      const looks = [undefined, ...CARD_DAMAGE].map((damage) => cardSvg({ layout: 'blank', parts: [{ part, side: 'left', depth: 'front', damage }] }, 'd'))
      expect(new Set(looks).size, part).toBe(looks.length)
    }
    expect(readDamage({ part: 'cart', style: 'burnt long ago hay' })).toMatchObject({ damage: 'burnt-long-ago', style: 'hay' })
    expect(readDamage({ part: 'cart', style: 'hay' })).toEqual({ part: 'cart', style: 'hay' })

    // One house on fire leaves the rest of the street whole; a burnt town keeps no crowd of its own.
    const street = placeScene({ layout: 'street', parts: [{ part: 'building', side: 'left', depth: 'middle', damage: 'burning' }] }, 's')
    const plan = planStreet(street.set, street.items)
    expect(plan.sides.filter((h) => h.harm).length).toBe(1)
    expect(placeScene({ layout: 'market', damage: 'burnt' }, 's').items.some((i) => i.own < 0 && i.p.part === 'crowd')).toBe(false)

    // Words of fire ask for it when the picture shows none.
    const blaze = (art: CardArt): string => missingFromPicture({ name: 'The Mill', mood: 'The whole village is on fire.', art }, 's').join()
    expect(blaze({ layout: 'street' })).toMatch(/damage/)
    expect(blaze({ layout: 'street', damage: 'burning' })).toBe('')
  })
})

describe('scene card pictures: building and mending', () => {
  it('draws every place and every kind of building at every stage', () => {
    const land = (style: string): CardPart => ({ part: 'building', style })
    const kinds: CardPart[] = [...CARD_PARTS.filter(canBuild).map((part) => ({ part })), ...[...CARD_HOUSES, 'church', 'abbey', ...CARD_HOUSES.slice(5).flatMap((k) => (['temple', 'palace', 'pagoda', 'shrine'] as const).map((n) => `${k} ${n}`))].map(land), { part: 'materials' }, { part: 'materials', style: 'timber' }]
    const cards: CardArt[] = [
      ...CARD_LAYOUTS.flatMap((layout, i) => [0, 3].map((from): CardArt => ({ layout, works: CARD_WORKS[(i + from) % 6], houses: CARD_HOUSES[i % 8] }))),
      ...kinds.flatMap((p, i) => [0, 2, 4].map((from): CardArt => ({ layout: 'blank', parts: [{ ...p, side: 'centre', depth: 'middle', works: CARD_WORKS[(i + from) % 6] }] }))),
      { layout: 'street', works: 'repairs', damage: 'burnt' }
    ]
    for (const art of cards) {
      const { svg, faults } = cardPicture(art, 'w')
      const what = JSON.stringify(art)
      expect(faults, what).toEqual([])
      expect(svg, what).not.toMatch(/NaN|undefined|Infinity/)
      expect(svg.length, what).toBeLessThan(2_600_000)
      const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])
      expect(ids.length, what).toBe(new Set(ids).size)
    }

    // Each stage looks its own.
    for (const part of ['building', 'tower', 'barn', 'bridge', 'wall'] as const) {
      const looks = [undefined, ...CARD_WORKS].map((works) => cardSvg({ layout: 'blank', parts: [{ part, side: 'left', depth: 'middle', works }] }, 'w'))
      expect(new Set(looks).size, part).toBe(looks.length)
    }
    // The words may stand in the style; a table is never under construction.
    expect(readWorks({ part: 'building', style: 'half-built brick' })).toEqual({ part: 'building', works: 'half-built', style: 'brick' })
    expect(readWorks({ part: 'building', style: 'unfinished, overgrown' })).toMatchObject({ works: 'abandoned' })
    expect(readWorks({ part: 'table', style: 'half-built' })).toEqual({ part: 'table', style: 'half-built' })

    // One building leaves the rest of the street alone; what is rebuilt after a fire stands beside what still lies burnt.
    const plan = (art: CardArt): ReturnType<typeof planStreet>['sides'] => {
      const { set, items } = placeScene(art, 's')
      return planStreet(set, items).sides
    }
    expect(plan({ layout: 'street', parts: [{ part: 'building', side: 'left', depth: 'middle', works: 'roofing' }] }).filter((h) => h.work).length).toBe(1)
    const both = ['a', 'b', 'c'].flatMap((_, seed) => plan({ layout: 'street', works: 'repairs', damage: 'burnt', seed }))
    expect(both.some((h) => h.work) && both.some((h) => h.harm)).toBe(true)
    expect(both.some((h) => h.work && h.harm)).toBe(false)

    const ask = (art: CardArt): string => missingFromPicture({ name: 'New Row', mood: 'Half the street is still under construction.', art }, 's').join()
    expect(ask({ layout: 'street' })).toMatch(/works/)
    expect(ask({ layout: 'street', works: 'half-built' })).toBe('')
  })
})

describe('scene card pictures: famous places', () => {
  it('draws open country for a place nobody has drawn', () => {
    expect(cardPicture({ layout: 'landmark', place: 'atlantis' }).faults).toEqual([])
  })
})
