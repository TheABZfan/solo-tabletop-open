// Deep checks: thousands of real physics throws. Slow (about a minute), so they are not part of `npm test`.
// Run them with `npm run test:deep` when the dice physics changes, and before an install that touches the dice.
// The everyday suite (tests/unit/dicePhysics.test.ts) already proves fairness exactly, from the symmetries of each die.
import { describe, expect, it } from 'vitest'
import { DIE_KINDS, polyhedron, type DieKind } from '../../src/shared/polyhedra'
import { isSettledFlat, seededRng, simulate, throwDice, TRAY } from '../../src/main/dicePhysics'

describe('settling', () => {
  // Measured 2026-12-11: before the retune about 4% of dice landed cocked (1 roll in 10 had a reroll), many of them
  // leaning on a tray wall or frozen while still tipping over, and some shivered against a wall for seconds.
  const sets: DieKind[][] = [['d20'], ['d20', 'd20'], ['d6', 'd6', 'd6', 'd6'], ['d8', 'd10', 'd12', 'd4'], ['d20', 'd6', 'd8', 'd10', 'd12', 'd4']]

  it('most dice land flat first time, and few end up against a wall', () => {
    let dice = 0
    let cocked = 0
    let atWall = 0
    for (const set of sets) {
      const rng = seededRng(500 + set.length)
      for (let n = 0; n < 40; n++) {
        const sim = simulate(set.map((kind) => ({ kind })), rng)
        expect(sim.settled).toBe(true)
        sim.finals.forEach((p, i) => {
          dice++
          if (!isSettledFlat(set[i], p)) cocked++
          if (TRAY.width / 2 - Math.abs(p.p[0]) < 2.4 || TRAY.depth / 2 - Math.abs(p.p[2]) < 2.4) atWall++
        })
      }
    }
    expect(cocked / dice).toBeLessThan(0.03)
    expect(atWall / dice).toBeLessThan(0.1)
  })

  it('no throw is left jittering: every throw comes to rest within a few seconds', () => {
    for (const set of sets) {
      const rng = seededRng(900 + set.length)
      for (let n = 0; n < 30; n++) {
        const r = throwDice(set, rng)
        const seconds = r.segments.reduce((s, sg) => s + (sg.frames.length - 1) / 30, 0)
        expect(seconds).toBeLessThan(6)
        // Dice at rest are still: the last fifth of a second of each segment shows no visible movement.
        for (const sg of r.segments) {
          const a = sg.frames[Math.max(0, sg.frames.length - 7)]
          const b = sg.frames[sg.frames.length - 1]
          sg.dice.forEach((_, k) => {
            const o = k * 7
            expect(Math.hypot(b[o] - a[o], b[o + 1] - a[o + 1], b[o + 2] - a[o + 2])).toBeLessThan(0.15)
          })
        }
      }
    }
  })
})

describe('fairness by counting', () => {
  // Chi-square goodness of fit against a uniform distribution. Critical values at p = 0.001.
  const CRIT: Record<number, number> = { 3: 16.27, 5: 20.52, 7: 24.32, 9: 27.88, 11: 31.26, 19: 43.82 }
  for (const k of DIE_KINDS) {
    it(`${k}: every face comes up about equally often`, () => {
      const p = polyhedron(k)
      const n = p.sides * 300
      const counts = new Array(p.sides + 1).fill(0)
      const rng = seededRng(1000 + p.sides)
      for (let i = 0; i < n; i++) counts[throwDice([k], rng).dice[0].value]++
      const expected = n / p.sides
      const chi = counts.slice(1).reduce((s, c) => s + (c - expected) ** 2 / expected, 0)
      expect(chi, `counts ${counts.slice(1).join(', ')}`).toBeLessThan(CRIT[p.sides - 1])
    })
  }
})
