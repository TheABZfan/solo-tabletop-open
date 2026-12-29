import { describe, expect, it } from 'vitest'
import { cardPicture, cardSvg, checkCardArt, movedInCard, placeScene } from '../../src/shared/cardArt'
import { boxOf, cardFaults, roadLine } from '../../src/shared/cardSpace'
import { BUILDS } from '../../src/shared/cardBuilds'
import { TURNING, turnOf } from '../../src/shared/cardTurn'
import type { Ctx } from '../../src/shared/cardDraw'
import { cropOf, fieldDraws, longRows } from '../../src/shared/cardField'
import { lookFromWords } from '../../src/shared/cardLook'
import { planted } from '../../src/shared/cardTrees'
import { planStreet } from '../../src/shared/cardStreet'
import type { Item } from '../../src/shared/cardTypes'
import { CARD_CROWDS, CARD_DEPTHS, CARD_LAYOUTS, CARD_PARTS, CARD_SIDES, INDOOR_LAYOUTS, type CardArt, type CardPart } from '../../src/shared/places'
import { Rng } from '../../src/shared/mapgen/rng'

const OPEN = placeScene({ layout: 'blank' }, 't').set
const at = (art: CardArt, n: number, id = 't'): Item | undefined => placeScene(art, id).items.find((i) => i.own === n)
const notes = (art: CardArt): string => checkCardArt(art, 't').join(' ')

describe('scene card pictures: a real spot for everything', () => {
  it('whatever the GM asks for, nothing stands in a wall, water or something else, and little is hidden', () => {
    const r = new Rng(7)
    const count: Record<string, number> = {}
    let things = 0
    for (const layout of CARD_LAYOUTS)
      for (let k = 0; k < 12; k++) {
        const parts = Array.from({ length: 4 + r.int(0, 6) }, () => ({ part: r.pick([...CARD_PARTS]), side: r.pick([...CARD_SIDES]), depth: r.pick([...CARD_DEPTHS]), count: r.int(1, 3) }))
        const s = placeScene({ layout, crowd: r.pick([...CARD_CROWDS]), parts }, `c${k}`)
        things += s.items.length
        for (const f of cardFaults(s.set, s.items, s.site)) count[f.kind] = (count[f.kind] ?? 0) + 1
      }
    // Some of these heaps leave no sensible spot at all.
    const sense = ['no room', 'in the lane', 'at a door', 'in the open', 'apart']
    expect(sense.reduce((n, k) => n + (count[k] ?? 0), 0) / things).toBeLessThan(0.01)
    expect(Object.keys(count).filter((k) => !sense.includes(k) && k !== 'hidden' && k !== 'in the way')).toEqual([])
    // Before a door only when a small room is full.
    expect(count['in the way'] ?? 0).toBeLessThan(6)
    expect((count.hidden ?? 0) / things).toBeLessThan(0.02)
  }, 40_000)

  it('leaves outdoor things out of a room, and says so (and 5 more)', () => {
    // leaves outdoor things out of a room, and says so
    {
      const art: CardArt = { layout: 'house-inside', parts: [{ part: 'tree', side: 'left', depth: 'back' }, { part: 'desk', side: 'right', depth: 'middle' }] }
      expect(at(art, 0)).toBeUndefined()
      expect(at(art, 1)).toBeDefined()
      expect(notes(art)).toMatch(/tree belongs outdoors/)
    }

    // says where a thing stands when it is not where it was asked for
    {
      const art: CardArt = { layout: 'docks', parts: [{ part: 'barrel', side: 'left', depth: 'middle', count: 2 }] }
      expect(movedInCard(art, 't')).toMatch(/barrel \(left middle\) stands (centre|right)/)
      expect(movedInCard({ layout: 'blank', parts: [{ part: 'barrel', side: 'left', depth: 'front' }] }, 't')).toBe('')
    }

    // puts a thing on, beside, behind or in front of the one it is tied to
    {
      const art: CardArt = {
        layout: 'fields',
        parts: [
          { part: 'cart', side: 'right', depth: 'front' },
          { part: 'sacks', at: 'on cart' },
          { part: 'building', side: 'left', depth: 'middle' },
          { part: 'barrel', at: 'beside the house' },
          { part: 'tree', at: 'behind building' },
          { part: 'well', at: 'in front of building' }
        ]
      }
      const s = placeScene(art, 't')
      const [cart, sacks, house, barrel, tree, well] = [0, 1, 2, 3, 4, 5].map((n) => s.items.find((i) => i.own === n)!)
      expect(sacks.host).toBe(cart)
      expect(sacks.e).toBeGreaterThan(0.8)
      const box = boxOf(s.set, house)
      expect(barrel.X < box.x0 || barrel.X > box.x1).toBe(true)
      expect(Math.min(Math.abs(barrel.X - box.x0), Math.abs(barrel.X - box.x1))).toBeLessThan(3)
      expect(tree.z).toBeGreaterThan(box.z1)
      expect(well.z).toBeLessThan(box.z0)
    }

    // loads a cart between its far and near side, one thing beside the other, and puts goods on a stall
    for (const part of ['cart', 'stall'] as const) {
      const art = (load: CardArt['parts']): CardArt => ({ layout: 'blank', shadows: 'none', parts: [{ part, side: 'centre', depth: 'front' }, ...load!] })
      const full = art([{ part: 'barrel', at: `on ${part}`, count: 2 }])
      const s = placeScene(full, 't')
      const [host, a, b] = s.items.filter((i) => i.own >= 0)
      expect([a.host, b.host], part).toEqual([host, host])
      expect(Math.hypot(a.X - b.X, a.z - b.z), part).toBeGreaterThan(0.8)
      const box = boxOf(s.set, host)
      for (const i of [a, b]) expect(i.X - 0.4 > box.x0 && i.X + 0.4 < box.x1 && i.z > box.z0 && i.z < box.z1, part).toBe(true)
      // The load goes in the middle of the drawing: what comes after it is the near side, then the same as before.
      const [bare, loaded] = [cardSvg(art([]), 't'), cardSvg(full, 't')]
      let same = 0
      while (bare[bare.length - 1 - same] === loaded[loaded.length - 1 - same]) same++
      const after = bare.slice(bare.length - same, bare.indexOf('</svg>'))
      const near = /<(path|ellipse|polygon)[^>]*>/g
      expect((after.match(near) ?? []).length, part).toBeGreaterThanOrEqual(6)
      expect(checkCardArt(full, 't'), part).toEqual([])
    }

    // streets keep their doorways clear and their windows off their doors, whatever is asked for
    for (const layout of ['street', 'courtyard', 'gate', 'docks'] as const)
      for (let k = 0; k < 12; k++) {
        const s = placeScene({ layout, parts: [{ part: 'crate', side: 'right', depth: 'front', count: 2 }, { part: 'window', side: 'right', depth: 'front' }, { part: 'cart', side: 'right', depth: 'middle' }] }, `d${k}`)
        expect(cardFaults(s.set, s.items, s.site), `${layout} ${k}`).toEqual([])
        const cart = s.items.find((i) => i.own === 2)!
        // Its shafts are clear of the houses.
        expect(boxOf(s.set, cart).x1).toBeLessThan(s.set.half)
        for (const h of planStreet(s.set, s.items).sides) {
          if (h.door === undefined || !h.window) continue
          const open = h.window.shutters ? 0.44 : 0
          expect(h.window.at + 0.95 + open <= h.door - 0.14 || h.window.at - open >= h.door + 1.24, `${layout} ${k}`).toBe(true)
        }
      }

    // blocks a door when the GM says so
    {
      const s = placeScene({ layout: 'street', parts: [{ part: 'door', side: 'right', depth: 'front' }, { part: 'crate', at: 'in front of door' }] }, 't')
      const [door, crate] = [0, 1].map((n) => s.items.find((i) => i.own === n)!)
      expect(crate.z + 0.85 > door.span[0] && crate.z < door.span[1] && crate.X > s.set.half - 3).toBe(true)
      expect(cardFaults(s.set, s.items, s.site)).toEqual([])
    }

    // draws the number of sacks asked for, and puts no more on a barrel than it can hold
    {
      const sacks = (art: CardArt): [Item, number][] => placeScene(art, 't').items.filter((i) => i.p.part === 'sacks').map((i) => [i, i.pile ?? 3])
      const on = (count?: number): CardArt => ({ layout: 'street', parts: [{ part: 'barrel', side: 'centre', depth: 'front' }, { part: 'sacks', at: 'on barrel', ...(count ? { count } : {}) }] })
      expect(sacks({ parts: [{ part: 'sacks', side: 'left', depth: 'front', count: 4 }] }).map(([, n]) => n)).toEqual([3, 1])
      for (const n of [undefined, 1]) expect(sacks(on(n)).map(([i, m]) => [i.host?.p.part, m])).toEqual([['barrel', 1]])
      expect(sacks(on(3)).map(([i, m]) => [i.host, m])).toEqual([[undefined, 3]])
    }

    // says so when a tie is unclear, or its other part is not in the picture
    expect(notes({ layout: 'fields', parts: [{ part: 'barrel', at: 'somewhere near' }] })).toMatch(/not clear/)
    expect(movedInCard({ layout: 'fields', parts: [{ part: 'barrel', at: 'on altar' }] }, 't')).toMatch(/no altar in the picture/)

    // keeps trees at the back on their side, whatever stands in front of them, in place of the layout's own
    for (const layout of ['forest-clearing', 'pass', 'blank'] as const)
      for (let k = 0; k < 6; k++) {
        const tree = (side: 'left' | 'right', depth: 'front' | 'back', count: number) => ({ part: 'tree' as const, side, depth, style: depth === 'front' ? 'bare' : 'round', count })
        const s = placeScene({ layout, parts: [...(layout === 'pass' ? [] : [tree('left', 'front', 2), tree('right', 'front', 2)]), tree('left', 'back', 1), tree('right', 'back', 1)] }, `w${k}`)
        expect(s.moved, layout).toEqual([])
        expect(s.items.filter((i) => i.p.part === 'tree' && i.own < 0 && i.side !== 'centre'), layout).toEqual([])
      }

    // stands stones in a ring, scattered, across the road or round a fire: exactly as many as asked for
    {
      const art: CardArt = {
        layout: 'blank',
        parts: [
          { part: 'road' },
          { part: 'stone', at: 'across road', depth: 'front', count: 3, style: 'loaf' },
          { part: 'stone', arrange: 'ring', count: 8, side: 'right', depth: 'back' },
          { part: 'campfire', side: 'left', depth: 'middle' },
          { part: 'stone', at: 'around campfire', count: 7, style: 'loaf' },
          { part: 'mushrooms', count: 5, side: 'right', depth: 'front' }
        ]
      }
      const s = placeScene(art, 't')
      expect(s.notes).toEqual([])
      const of = (n: number): Item[] => s.items.filter((i) => i.own === n)
      expect([1, 2, 4, 5].map((n) => of(n).length)).toEqual([3, 8, 7, 5])
      const road = roadLine(s.set, s.items, s.site)!
      for (const i of of(1)) expect(Math.abs(i.X - road.at(i.z))).toBeLessThan(road.half)
      const across = of(1).map((i) => i.X)
      expect(Math.max(...across) - Math.min(...across)).toBeGreaterThan(road.half)
      const fire = of(3)[0]
      const angles = of(4).map((i) => Math.atan2(i.z - fire.z, i.X - fire.X)).sort((a, b) => a - b)
      expect(Math.max(...angles.map((a, i) => (i ? a - angles[i - 1] : a + 2 * Math.PI - angles[angles.length - 1])))).toBeLessThan(1.6)
      expect(movedInCard({ layout: 'blank', parts: [{ part: 'stone', at: 'across road' }] }, 't')).toMatch(/no road/)
    }

    // stands a candle on a table or chest, or on an iron stand of its own
    {
      const on = at({ layout: 'blank', parts: [{ part: 'candle' }, { part: 'table', side: 'right', depth: 'front' }] }, 0)!
      expect(on.host?.p.part).toBe('table')
      expect(at({ layout: 'blank', parts: [{ part: 'candle' }] }, 0)!.stand).toBe(true)
    }

    // needs a house for a door in open land, and stands a wall by the water behind it
    {
      expect(notes({ layout: 'blank', parts: [{ part: 'door', side: 'left', depth: 'middle' }] })).toMatch(/no building for the door/)
      const s = placeScene({ layout: 'blank', parts: [{ part: 'wall', side: 'centre', depth: 'middle' }, { part: 'water', depth: 'back' }, { part: 'boat', side: 'left' }] }, 't')
      expect(s.items.find((i) => i.p.part === 'boat')!.z).toBeLessThan(s.site.fort!.z)
    }
  })

  it('turns everything as it stands there, or as the GM says, and draws it from any side', () => {
    const parts = Object.keys(BUILDS) as CardPart['part'][]
    const turn = (art: CardArt, n: number, id = 't'): number => {
      const s = placeScene(art, id)
      return turnOf(s.set, s.items.find((i) => i.own === n)!)
    }
    // every thing that is built has a way to turn, and can be drawn from all sides and knocked over
    expect(parts.filter((k) => !TURNING[k] && k !== 'bridge')).toEqual([])
    for (const facing of ['us', 'left', 'right', 'away', 'half left', 'back right', 'overturned'])
      for (let i = 0; i < parts.length; i += 6)
        expect(cardPicture({ layout: 'blank', time: 'dusk', weather: i % 12 ? 'clear' : 'snow', parts: parts.slice(i, i + 6).map((part) => ({ part, facing })) }, `f${i}`).faults, `${facing} ${parts.slice(i, i + 6)}`).toEqual([])
    // the GM's words: a cart's shafts are its front, a chair's front is where one sits
    expect(Math.cos(turn({ parts: [{ part: 'cart', facing: 'left' }] }, 0))).toBeLessThan(-0.9)
    expect(Math.sin(turn({ parts: [{ part: 'chair', facing: 'right' }] }, 0))).toBeGreaterThan(0.9)
    expect(boxOf(placeScene({}, 't').set, at({ parts: [{ part: 'pillar', style: 'fallen' }] }, 0)!).h).toBeLessThan(1.2)
    // the same card stays the same, and different cards differ
    const cart: CardArt = { layout: 'fields', parts: [{ part: 'cart', side: 'left', depth: 'front' }] }
    expect(turn(cart, 0, 'a')).toBe(turn(cart, 0, 'a'))
    expect(new Set('abcdefgh'.split('').map((id) => Math.round(turn(cart, 0, id) * 5))).size).toBeGreaterThan(4)
    // backs to the wall, stalls to the street, a chair to its table, tents to the fire
    for (const side of ['left', 'right'] as const)
      for (const art of [{ layout: 'tavern-inside', parts: [{ part: 'counter', side, depth: 'middle' }] }, { layout: 'street', parts: [{ part: 'stall', side, depth: 'middle' }] }] as CardArt[])
        expect(Math.sin(turn(art, 0)) * -Math.sign(at(art, 0)!.X)).toBeGreaterThan(0.95)
    for (const [part, to] of [['chair', 'table'], ['tent', 'campfire']] as const) {
      const s = placeScene({ layout: 'blank', parts: [{ part: to, side: 'centre', depth: 'middle' }, { part, at: `around ${to}`, count: 3 }] }, 't')
      const it = s.items.filter((i) => i.own === 1)
      const [h] = s.items.filter((i) => i.own === 0)
      expect(it).toHaveLength(3)
      for (const i of it) {
        const [t, b] = [turnOf(s.set, i), boxOf(s.set, i)]
        const [dx, dz] = [h.X - (b.x0 + b.x1) / 2, h.z - (b.z0 + b.z1) / 2]
        expect((Math.sin(t) * dx - Math.cos(t) * dz) / Math.hypot(dx, dz), part).toBeGreaterThan(0.6)
      }
    }
  })
  it('leads every road on into the background, clear of what stands there', () => {
    const road = (parts: CardPart[], style?: string, id = 't', layout: CardArt['layout'] = 'blank') => {
      const s = placeScene({ layout, parts: [{ part: 'road', side: 'centre', style }, ...parts] }, id)
      return { ...s, way: s.items.find((i) => i.p.part === 'road')!.way! }
    }
    const edge = (z: number): number => (500 / 420) * z
    // on any land it runs to the horizon, out at a side, or over a hill: never to a stop in the grass
    const shapes = new Set<string>()
    for (const parts of [[], [{ part: 'hills' }], [{ part: 'mountains' }]] as CardPart[][])
      for (const layout of ['blank', 'forest-clearing', 'pass', 'fields'] as const)
        for (const id of ['a', 'b', 'c', 'd', 'e']) {
          const { way, items, set } = road(parts, undefined, id, layout)
          for (const { pts } of way.ways) {
            const [X, z] = pts[pts.length - 1]
            expect(z > 90 || Math.abs(X) > edge(z), `${layout} ${id} ${X} ${z}`).toBe(true)
            // in small steps, and clear of houses and trees
            for (let i = 1; i < pts.length; i++) expect(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])).toBeLessThan(8)
            for (const i of items.filter((q) => q.p.part === 'building' || q.p.part === 'tree')) {
              const b = boxOf(set, i)
              expect(pts.some(([x, zz]) => x > b.x0 && x < b.x1 && zz > b.z0 && zz < b.z1), `${layout} ${id} ${i.p.part}`).toBe(false)
            }
          }
          shapes.add(way.kind!)
        }
    expect(shapes.size).toBeGreaterThan(8)
    // the GM can say where it goes
    const end = (style: string): number => road([], style).way.ways[0].pts.slice(-1)[0][0]
    expect(end('left')).toBeLessThan(-40)
    expect(end('right')).toBeGreaterThan(40)
    expect(road([], 'fork').way.ways).toHaveLength(2)
    expect(road([], 'crossroads').way.ways).toHaveLength(2)
    expect(road([], 'up the hill').way.swells.length).toBeGreaterThan(0)
    // it turns before a lake or a wall, and goes in at a gate
    for (const p of [{ part: 'water', style: 'lake', depth: 'back' }, { part: 'wall', depth: 'middle' }] as CardPart[]) expect(Math.max(...road([p]).way.ways[0].pts.map(([, z]) => z)), p.part).toBeLessThan(p.part === 'water' ? 19 : 26)
    const gate = road([{ part: 'wall', depth: 'middle' }, { part: 'door', depth: 'middle' }])
    expect(gate.way.ways[0].pts.slice(-1)[0]).toEqual([gate.site.fort!.X, gate.site.fort!.z])
    for (const weather of ['clear', 'snow'] as const) for (const style of ['over the hill', 'fork', 'winding']) expect(cardPicture({ layout: 'blank', weather, parts: [{ part: 'road', side: 'centre', style }] }, 't').faults).toEqual([])
  })
  it('shows bridges, rivers, houses and fences from more than one side, with nothing in the water or behind the bridge', () => {
    const views = { left: 'side', 'half left': 'slant', us: 'road' } as const
    for (const style of ['stone', 'timber', 'rope'])
      for (const [facing, view] of Object.entries(views))
        for (const depth of CARD_DEPTHS) {
          const art: CardArt = { layout: 'blank', parts: [{ part: 'bridge', style, facing, depth }, { part: 'cart', at: 'on bridge' }, { part: 'boat', side: 'right', depth: 'front' }, { part: 'tent', side: 'left' }, { part: 'fence', side: 'right', facing: 'left' }] }
          const s = placeScene(art, 't')
          const what = `${style} ${facing} ${depth}`
          expect(cardFaults(s.set, s.items, s.site).filter((f) => f.kind !== 'hidden' || /bridge/.test(f.text)).map((f) => f.text), what).toEqual([])
          // it always has a river and a road of its own, and they cross under and over it
          const part = (k: string): Item => s.items.find((i) => i.p.part === k)!
          const br = part('bridge')
          for (const way of [part('water').body?.course, part('road').course]) expect(Math.min(...way!.pts.map(([X, z]) => Math.hypot(X - br.X, z - br.z))), what).toBeLessThan(0.5)
          const slope = Math.abs(Math.sin(br.turn!))
          expect(slope < 0.35 ? 'side' : slope < 0.85 ? 'slant' : 'road', what).toBe(view)
          // a boat floats on the river, a cart stands on the bridge
          const [bt, cart] = [part('boat'), part('cart')]
          expect(Math.min(...part('water').body!.course!.pts.map(([X, z]) => Math.hypot(X - bt.X, z - bt.z))), what).toBeLessThan(part('water').body!.course!.half)
          expect(cart.host, what).toBe(br)
          expect(cardPicture(art, 't').faults, what).toEqual([])
        }
    // houses, churches and fences stand at many angles in open land, and square in a street
    for (const [part, style] of [['building'], ['building', 'church'], ['tower'], ['fence'], ['crops']] as ['building', string?][]) {
      const turns = 'abcdefgh'.split('').map((id) => {
        const s = placeScene({ layout: 'blank', parts: [{ part, style, side: 'left' }] }, id)
        return Math.round(turnOf(s.set, s.items.find((i) => i.own === 0)!) * 20)
      })
      expect(new Set(turns).size, style ?? part).toBeGreaterThan(3)
    }
    const row = placeScene({ layout: 'street' }, 't')
    expect(row.items.filter((i) => i.p.part === 'building').every((i) => turnOf(row.set, i) === 0)).toBe(true)
  })

  it('puts hallways in walls and at the top of stairs, wherever the stairs are', () => {
    const own = (art: CardArt, k = 't') => placeScene(art, k)
    // on the wall asked for, never over a door, a window or a fireplace, in every kind of room
    for (const layout of INDOOR_LAYOUTS as CardArt['layout'][])
      for (const side of CARD_SIDES) for (const style of ['', 'left', 'right', 'split', 'cross', 'doors', 'dark door', 'stairs', 'window gate']) {
        const art: CardArt = { layout, parts: [{ part: 'hallway', side, depth: 'middle', style }, { part: 'stairs', side: side === 'left' ? 'right' : 'left', depth: 'back' }] }
        const { set, items, site } = own(art, style)
        expect(items.find((i) => i.own === 0)?.on, `${layout} ${side}`).toBe(side === 'centre' ? 'back' : side)
        expect(cardFaults(set, items, site).filter((f) => f.kind === 'on the wall' || f.kind === 'in something'), `${layout} ${side}`).toEqual([])
        expect(cardSvg(art, style)).not.toMatch(/NaN|undefined/)
      }

    // at the top of stairs: over their landing, with room to stand; the stairs come by themselves when there are none
    for (const layout of INDOOR_LAYOUTS as CardArt['layout'][])
      for (const depth of CARD_DEPTHS) for (const part of ['hallway', 'door', 'arch'] as const) {
        const { set, items } = own({ layout, parts: [{ part: 'stairs', side: 'left', depth }, { part, at: 'at the top of the stairs' }] })
        const [st, top] = [items.find((i) => i.p.part === 'stairs')!, items.find((i) => i.own === 1)!]
        expect(top.up).toBe(st.flight!.rise)
        expect(set.ceil - top.up!).toBeGreaterThan(2.3)
        expect(top.on).toBe(st.flight!.back ? 'back' : 'left')
        expect(own({ layout, parts: [{ part, at: 'above stairs' }] }).items.some((i) => i.flight)).toBe(true)
      }
    // stairs lead somewhere by themselves, unless told not to; outdoors a hallway is an arch
    expect(own({ layout: 'tavern-inside', parts: [{ part: 'stairs', side: 'right', depth: 'back' }] }).items.filter((i) => i.p.part === 'hallway' && i.up)).toHaveLength(1)
    expect(own({ layout: 'tavern-inside', parts: [{ part: 'stairs', side: 'right', depth: 'back', style: 'plain' }] }).items.some((i) => i.p.part === 'hallway')).toBe(false)
    expect(own({ layout: 'street', parts: [{ part: 'hallway', side: 'left', depth: 'middle' }] }).items.find((i) => i.own === 0)?.p.part).toBe('arch')
  })

  it('builds a guard house onto the gate, beside it or on top, and never in the way through', () => {
    const guard = (more: Partial<CardPart> = {}): CardPart => ({ part: 'guard-house', side: 'centre', depth: 'middle', ...more })
    const own = (art: CardArt, id = 'g'): ReturnType<typeof placeScene> => placeScene({ seed: 5, ...art }, id)

    // in a street: against the gate, clear of the arch and the houses, wherever it was asked for
    for (const style of [undefined, 'turret', 'sentry box']) for (const side of CARD_SIDES) for (const depth of ['middle', 'back'] as const) for (const facing of [undefined, 'right']) {
      const { set, items, site } = own({ layout: 'gate', parts: [guard({ side, depth, style, facing }), guard({ style })] })
      const both = items.filter((i) => i.own >= 0)
      expect(both).toHaveLength(2)
      expect(Math.sign(both[0].X)).toBe(-Math.sign(both[1].X))
      for (const g of both) {
        const b = boxOf(set, g)
        expect(Math.min(Math.abs(b.x0), Math.abs(b.x1))).toBeGreaterThan(1.6)
        expect(b.z1).toBeGreaterThan(set.deep - 1.4)
        expect(Math.max(Math.abs(b.x0), Math.abs(b.x1))).toBeLessThan(set.half)
      }
      expect(cardFaults(set, items, site).filter((f) => f.kind !== 'hidden')).toEqual([])
    }
    // on top, by its `at` or its style; one by the road near us stays there
    for (const more of [{ at: 'on gatehouse' }, { at: 'on top of the gate' }, { style: 'stone room on top' }]) expect(own({ layout: 'gate', parts: [guard(more)] }).set.gate?.top).toMatchObject(more)
    expect(at({ layout: 'gate', seed: 5, parts: [guard({ side: 'left', depth: 'front' })] }, 0)?.built).toBeUndefined()
    expect(notes({ layout: 'gate', seed: 5, parts: [guard()] })).toBe('')

    // a gatehouse closes a yard, is the gate of a fort, and stands by itself in the open, seen from any side
    const gate: CardPart = { part: 'gatehouse', side: 'centre', depth: 'middle' }
    expect(own({ layout: 'courtyard', parts: [gate] }).set.end).toBe('gate')
    const { fort } = own({ layout: 'fields', parts: [{ ...gate, part: 'wall' }, gate, guard(), guard({ style: 'turret' }), guard({ at: 'on gatehouse' })] }).site
    expect(fort).toMatchObject({ gatehouse: true, top: { at: 'on gatehouse' } })
    expect(fort!.guards!.map((g) => g.kind).sort()).toEqual(['room', 'turret'])
    for (const facing of ['us', 'half left', 'right', 'away']) {
      const art: CardArt = { layout: 'fields', seed: 5, parts: [{ ...gate, facing }, guard({ at: 'beside gatehouse' }), guard({ at: 'on gatehouse' })] }
      expect(at(art, 0)).toMatchObject({ top: { part: 'guard-house' }, guards: [{ kind: 'room' }] })
      expect(cardSvg(art, 'g')).not.toMatch(/NaN|undefined/)
    }
  })

  it('puts things where they make sense: room to sit, a clear way, goods by the wall, piles together', () => {
    const wrong = (art: CardArt, id: string): string[] => {
      const s = placeScene(art, id)
      return cardFaults(s.set, s.items, s.site).filter((f) => f.kind !== 'hidden').map((f) => `${f.it.p.part} ${f.text}`)
    }
    for (const layout of ['street', 'market', 'courtyard', 'docks', 'tavern-inside', 'house-inside'] as const)
      for (let k = 0; k < 8; k++) {
        const parts: CardPart[] = [{ part: 'bench', side: 'right', depth: 'front' }, { part: 'barrel', side: 'right', depth: 'middle', count: 3, arrange: 'row' }, { part: 'crate', side: 'right', depth: 'front', count: 2 }]
        // A small room has not the wall for all of that.
        if (layout.endsWith('inside')) parts.splice(1, 1)
        expect(wrong({ layout, parts }, `s${k}`), `${layout} ${k}`).toEqual([])
      }

    // a row at one side runs along the houses, one at the centre goes across, and what is asked for on purpose stays
    const row = (side: 'right' | 'centre'): Item[] => placeScene({ layout: 'street', parts: [{ part: 'barrel', side, depth: 'middle', count: 3, arrange: 'row' }] }, 't').items.filter((i) => i.own === 0)
    const wide = (l: Item[]): number => Math.max(...l.map((i) => i.X)) - Math.min(...l.map((i) => i.X))
    expect(wide(row('right'))).toBeLessThan(0.6)
    expect(wide(row('centre'))).toBeGreaterThan(1.5)
    expect(at({ layout: 'street', parts: [{ part: 'crate', side: 'centre', depth: 'middle' }] }, 0)!.X).toBeCloseTo(0, 0)
  })

  it('draws vines before the wall behind them, bare or in leaf, and steps in a hill', () => {
    // the earth lies under everything; every plant is as far off as it stands
    const { set, items } = placeScene({ layout: 'blank', parts: [{ part: 'crops', style: 'vines', side: 'centre', depth: 'front' }] }, 't')
    const field = items.find((i) => i.own === 0)!
    const [earth, ...plants] = fieldDraws({} as Ctx, field, set).map((d) => d.key)
    expect(earth).toBeGreaterThan(500)
    expect(plants.length).toBeGreaterThan(40)
    expect(Math.min(...plants)).toBeGreaterThan(field.z - 3.1)
    expect(Math.max(...plants)).toBeLessThan(field.z + 4.1)

    expect(cropOf('bare vines')).toMatchObject({ kind: 'vines', bare: true, one: false })
    expect(cropOf('bare vines, one green')).toMatchObject({ kind: 'vines', bare: true, one: true })
    expect([cropOf('vines').bare, cropOf().kind, cropOf('green').kind, cropOf('fallow').kind]).toEqual([false, 'wheat', 'green', 'fallow'])
    const hill = (style?: string): number => cardPicture({ layout: 'blank', parts: [{ part: 'knoll', side: 'centre', depth: 'middle', ...(style ? { style } : {}) }] }, 't').svg.length
    expect(hill('terraced')).toBeGreaterThan(hill() * 1.2)
  })

  it('lays out the country: rows with room for things, and what grows there from the name', () => {
    const country = ['vineyard', 'orchard', 'hop-garden', 'flower-fields', 'farmyard', 'pasture', 'water-mill', 'village-green'] as const
    for (const layout of country)
      for (let k = 0; k < 5; k++) {
        const s = placeScene({ layout }, `n${k}`)
        expect(cardFaults(s.set, s.items, s.site).map((f) => `${f.it.p.part} ${f.text}`), `${layout} ${k}`).toEqual([])
        expect(s.notes, `${layout} ${k}`).toEqual([])
      }

    // the name says the crop, the fruit and the season; nobody picks what isn't ripe
    const styles = (layout: CardArt['layout'], name: string, part: string): string[] => [...new Set(placeScene(lookFromWords({ layout }, name), 't').items.filter((i) => i.p.part === part).map((i) => i.p.style ?? ''))]
    expect(styles('orchard', 'The Cherry Orchard in Blossom', 'tree').every((x) => /cherry blossom/.test(x))).toBe(true)
    expect(styles('orchard', 'The Cherry Orchard in Blossom', 'ladder')).toEqual([])
    expect(styles('vineyard', 'Autumn Vineyard', 'crops').every((x) => /vines autumn/.test(x))).toBe(true)
    expect(styles('flower-fields', 'The Lavender Fields', 'crops')).toEqual(['lavender'])
    // a crop without a place restyles the layout's own fields
    const dyed = placeScene({ layout: 'vineyard', parts: [{ part: 'crops', style: 'hops' }] }, 't').items.filter((i) => i.p.part === 'crops')
    expect(new Set(dyed.map((i) => cropOf(i.p.style).kind))).toEqual(new Set(['hops']))

    // an orchard leaves the road and what stands in it free, and rows run away from us
    const trees = (parts: CardPart[]): Item[] => placeScene({ layout: 'blank', parts }, 't').items.filter((i) => i.planted && !i.gone)
    const all = trees([{ part: 'orchard', style: 'olive' }])
    expect(all.length).toBeGreaterThan(12)
    expect(trees([{ part: 'orchard', style: 'olive' }, { part: 'barn', side: 'left', depth: 'middle' }]).length).toBeLessThan(all.length)
    const long = longRows({} as Ctx, placeScene({ layout: 'blank', parts: [{ part: 'crops', side: 'left', style: 'vines', arrange: 'row' }] }, 't').items[0], OPEN, (X) => X < -4).map((d) => d.key)
    expect(Math.min(...long)).toBeLessThan(6)
    expect(planted({ part: 'tree', style: 'olive autumn' })).toMatchObject({ kind: 'olive', season: 'fruit' })
    expect(planted({ part: 'tree', style: 'pine' })).toBeNull()
  })
})
