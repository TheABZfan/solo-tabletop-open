import { describe, expect, it } from 'vitest'
import { cleanPopoutSettings, dockZone, inside, isPopoutView, onScreen, placeAt, stripOnScreen } from '../../src/shared/popouts'

const left = { x: 0, y: 0, width: 1920, height: 1040 }
const right = { x: 1920, y: 0, width: 2560, height: 1400 }

describe('pop-out tabs', () => {
  it('knows which tabs can pop out (never the Table) (and 4 more)', () => {
    // knows which tabs can pop out (never the Table)
    expect(isPopoutView('sheets')).toBe(true)
    expect(isPopoutView('rules')).toBe(true)
    expect(isPopoutView('map')).toBe(false)
    expect(isPopoutView('nonsense')).toBe(false)

    // cleans what was saved: unknown tabs, repeats and bad windows are dropped
    {
      const s = cleanPopoutSettings({
        open: ['sheets', 'sheets', 'map', 'npcs', 7],
        bounds: { sheets: { x: 2000, y: 40, width: 900, height: 800 }, npcs: { x: 1, y: 2, width: 50, height: 50 }, map: { x: 0, y: 0, width: 900, height: 800 } }
      })
      expect(s.open).toEqual(['sheets', 'npcs'])
      expect(s.bounds).toEqual({ sheets: { x: 2000, y: 40, width: 900, height: 800 } })
      expect(cleanPopoutSettings(null)).toEqual({ open: [], bounds: {} })
      expect(cleanPopoutSettings('junk')).toEqual({ open: [], bounds: {} })
    }

    // a window on a monitor that is gone is not on screen; one on the second monitor is
    expect(onScreen({ x: 2100, y: 50, width: 900, height: 800 }, [left, right])).toBe(true)
    // The second monitor was unplugged.
    expect(onScreen({ x: 2100, y: 50, width: 900, height: 800 }, [left])).toBe(false)
    // Title strip above the top of the screen: can't be grabbed.
    expect(onScreen({ x: 100, y: -200, width: 900, height: 800 }, [left])).toBe(false)
    // Only a sliver on screen.
    expect(onScreen({ x: 1880, y: 50, width: 900, height: 800 }, [left])).toBe(false)

    // a tab let go on the second monitor opens there, title under the pointer, kept on that screen
    {
      const r = placeAt({ x: 3000, y: 300 }, { width: 900, height: 800 }, [left, right])
      expect(r).toEqual({ x: 2550, y: 285, width: 900, height: 800 })
      // Near the bottom right corner: pulled back inside.
      const c = placeAt({ x: 4470, y: 1390 }, { width: 900, height: 800 }, [left, right])
      expect(c.x + c.width).toBeLessThanOrEqual(right.x + right.width)
      expect(c.y + c.height).toBeLessThanOrEqual(right.y + right.height)
      // Bigger than a small screen: shrunk to fit.
      const small = placeAt({ x: 100, y: 100 }, { width: 3000, height: 3000 }, [left])
      expect(small).toEqual({ x: 0, y: 0, width: 1920, height: 1040 })
    }

    // docks when let go on (or just around) the main window tab bar
    {
      const strip = stripOnScreen({ x: 0, y: 44, width: 900, height: 36 }, { x: 100, y: 30, width: 1600, height: 950 })
      expect(strip).toEqual({ x: 100, y: 74, width: 900, height: 36 })
      const zone = dockZone(strip)
      expect(inside({ x: 500, y: 90 }, zone)).toBe(true)
      expect(inside({ x: 500, y: 60 }, zone)).toBe(true)
      expect(inside({ x: 500, y: 300 }, zone)).toBe(false)
      expect(inside({ x: 1500, y: 90 }, zone)).toBe(false)
      // Zoomed page: CSS pixels are scaled.
      expect(stripOnScreen({ x: 10, y: 10, width: 100, height: 20 }, { x: 0, y: 0, width: 1, height: 1 }, 1.5)).toEqual({ x: 15, y: 15, width: 150, height: 30 })
    }
  })
})
