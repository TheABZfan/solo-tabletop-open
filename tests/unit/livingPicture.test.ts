import { describe, expect, it } from 'vitest'
import { cardSvg, movingCard } from '../../src/shared/cardArt'
import type { CardArt } from '../../src/shared/places'

const camp: CardArt = { layout: 'camp', time: 'night', weather: 'snow', parts: [{ part: 'campfire', x: 50, y: 78 }, { part: 'tent', x: 50, y: 92 }] }

describe('a picture that moves', () => {
  it('leaves out what will move and says where it is; the still picture has it all (and 3 more)', () => {
    // leaves out what will move and says where it is; the still picture has it all
    {
      const still = cardSvg(camp, 'camp')
      const { svg, motion } = movingCard(camp, 'camp')
      expect(motion!.weather).toBe('snow')
      expect(motion!.moves.map((m) => m.kind)).toEqual(['flame', 'smoke'])
      expect(motion!.lights.some((l) => l.flame)).toBe(true)
      expect(still).toContain('#ffa040')
      expect(svg).not.toContain('#ffa040')
      expect(svg.length).toBeLessThan(still.length)
      // What stays is the same picture.
      expect(svg.slice(0, 5000)).toBe(still.slice(0, 5000))
    }

    // knows what stands in front of a fire, and nothing that stands behind it
    {
      const [flame] = movingCard(camp, 'camp').motion!.moves
      expect(flame.cover).toContain(`viewBox="${flame.box.join(' ')}"`)
      const open = movingCard({ layout: 'house-inside', time: 'night', parts: [{ part: 'hearth', x: 14, y: 78 }] }, 'home').motion!.moves
      expect(open).toHaveLength(1)
      // the fire lies along its hearth: up to the right on the left wall, down on the right one, level at the back
      const tilt = (side: 'left' | 'centre' | 'right'): number => { const [m] = movingCard({ layout: 'house-inside', seed: 3, parts: [{ part: 'hearth', side, depth: 'middle' }] }, 'home').motion!.moves; return m.kind === 'flame' ? (m.tilt ?? 0) : NaN }
      expect(tilt('left')).toBeLessThan(-0.2)
      expect(tilt('right')).toBeGreaterThan(0.2)
      expect(Math.abs(tilt('centre'))).toBeLessThan(0.02)
      for (const m of [flame, ...open]) {
        const [x, y, w, h] = m.box
        expect(x >= 0 && y >= 0 && x + w <= 1000 && y + h <= 400).toBe(true)
      }
    }

    // the weather stays outside, and a place where nothing moves has nothing to play
    {
      expect(movingCard({ layout: 'cellar', time: 'night', weather: 'rain' }, 'c').motion?.weather ?? null).toBeNull()
      const plain: CardArt = { layout: 'shore', time: 'day', weather: 'clear' }
      expect(movingCard(plain, 's')).toEqual({ svg: cardSvg(plain, 's'), motion: null })
    }

    // a storm has lightning that strikes by itself, and wind and smoke have something in the air
    {
      const storm = movingCard({ layout: 'fields', time: 'day', weather: 'storm' }, 's').motion!
      expect(storm.moves.map((m) => m.kind)).toContain('bolt')
      expect(storm.strength).toBeGreaterThan(movingCard({ layout: 'fields', time: 'day', weather: 'light rain' }, 's').motion!.strength)
      expect(movingCard({ layout: 'fields', time: 'day', weather: 'wind' }, 's').motion!.weather).toBe('wind')
      expect(movingCard({ layout: 'fields', time: 'day', air: 'smoky' }, 's').motion!.weather).toBe('ash')
    }

    // smoke rises from the top of the chimney
    {
      const { motion } = movingCard({ layout: 'fields', time: 'day', parts: [{ part: 'building', x: 30, y: 66, style: 'turned' }, { part: 'smoke', x: 30, y: 40 }] }, 'v')
      const smoke = motion!.moves.find((m) => m.kind === 'smoke')!
      expect(smoke.kind === 'smoke' && smoke.puffs[0][1]).toBeLessThan(200)
    }
  })
})
