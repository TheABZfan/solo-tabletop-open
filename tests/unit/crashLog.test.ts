import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: {}, crashReporter: {} }))
const { ReloadGuard, formatBeat } = await import('../../src/main/crashLog')

describe('crash log', () => {
  it('reloads a dead window a few times, but not in a loop; writes a memory reading biggest first', () => {
    // reloads a dead window a few times, but not in a loop
    {
      const g = new ReloadGuard(3, 120_000)
      expect([g.allow(0), g.allow(1000), g.allow(2000), g.allow(3000)]).toEqual([true, true, true, false])
      // Two minutes after the first reload, one more is allowed again.
      expect(g.allow(121_000)).toBe(true)
    }

    // writes a memory reading biggest first
    {
      const line = formatBeat({ time: 't', mainMb: 120, heapMb: 60, totalMb: 900, byType: { GPU: 200, Tab: 550, Browser: 150 } })
      expect(line).toBe('t all 900 MB (main 120, heap 60; Tab 550, GPU 200, Browser 150)')
    }
  })
})
