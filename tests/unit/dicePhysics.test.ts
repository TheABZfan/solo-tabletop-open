import { describe, expect, it } from 'vitest'
import { DIE_KINDS, polyhedron, readDie, restingOn, rotate, type DieKind, type Quat } from '../../src/shared/polyhedra'
import { cryptoRng, isSettledFlat, qmul, seededRng, simulate, symmetries, throwDice } from '../../src/main/dicePhysics'
import { Table } from '../../src/main/table'
import { tempCampaign } from './helpers'

describe('dice shapes', () => {
  it('have the right number of faces, numbered 1..N once each (and 3 more)', () => {
    // have the right number of faces, numbered 1..N once each
    for (const k of DIE_KINDS) {
      const p = polyhedron(k)
      const values = k === 'd4' ? p.vertexValues : p.faceValues
      expect([...values].sort((a, b) => a - b)).toEqual(Array.from({ length: p.sides }, (_, i) => i + 1))
    }

    // number opposite faces to add up to sides + 1
    for (const k of ['d6', 'd8', 'd10', 'd12', 'd20'] as DieKind[]) {
      const p = polyhedron(k)
      p.normals.forEach((n, i) => {
        const j = p.normals.findIndex((m) => m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < -0.999)
        expect(p.faceValues[i] + p.faceValues[j]).toBe(p.sides + 1)
      })
    }

    // read the number on top for every face
    for (const k of DIE_KINDS) {
      const p = polyhedron(k)
      p.faces.forEach((_, down) => {
        const q = restingOn(k, down)
        const r = readDie(k, q)
        expect(r.flatness).toBeGreaterThan(0.9999)
        expect(r.downFace).toBe(down)
        if (k === 'd4') {
          // The vertex pointing up carries the result.
          const top = [0, 1, 2, 3].reduce((best, v) => (rotate(p.vertices[v], q)[1] > rotate(p.vertices[best], q)[1] ? v : best), 0)
          expect(r.value).toBe(p.vertexValues[top])
        } else {
          const top = p.normals.findIndex((n) => rotate(n, q)[1] > 0.9999)
          expect(r.value).toBe(p.faceValues[top])
        }
      })
    }

    // a die placed flat on a face stays there and reads that face in the physics
    for (const k of DIE_KINDS) {
      const p = polyhedron(k)
      for (const down of [0, p.faces.length - 1]) {
        const q = restingOn(k, down)
        const expected = readDie(k, q).value
        const sim = simulate([{ kind: k, start: { p: [0, p.faceDistance[down] + 0.3, 0], q }, startVelocity: [0, 0, 0], startSpin: [0, 0, 0] }], seededRng(1))
        expect(sim.settled).toBe(true)
        expect(readDie(k, sim.finals[0].q).value).toBe(expected)
        expect(isSettledFlat(k, sim.finals[0])).toBe(true)
      }
    }
  })
})

describe('cocked dice', () => {
  it('a tilted die does not count; dice that land cocked are thrown again until every die lies flat', () => {
    // a tilted die does not count
    {
      const q = restingOn('d6', 0)
      const tilt: Quat = [Math.sin(0.15), 0, 0, Math.cos(0.15)] // ~17° about x
      const mul = (a: Quat, b: Quat): Quat => [
        a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
        a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
        a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
        a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
      ]
      const rest = polyhedron('d6').faceDistance[0]
      expect(isSettledFlat('d6', { p: [0, rest, 0], q })).toBe(true)
      expect(isSettledFlat('d6', { p: [0, rest, 0], q: mul(tilt, q) })).toBe(false)
      // Flat, but lying on top of another die.
      expect(isSettledFlat('d6', { p: [0, rest + 2.5, 0], q })).toBe(false)
    }

    // dice that land cocked are thrown again until every die lies flat
    {
      let rethrown = 0
      for (let s = 0; s < 40; s++) {
        const r = throwDice(['d6', 'd6', 'd6', 'd6', 'd6', 'd6', 'd6', 'd6'], seededRng(s))
        for (const d of r.dice) {
          expect(isSettledFlat('d6', d.pose)).toBe(true)
          if (d.throws > 1) rethrown++
        }
        // Every segment after the first only moves dice that were cocked before.
        for (const seg of r.segments.slice(1)) expect(seg.dice.length).toBeLessThan(8)
      }
      // With eight dice in a pile, some land cocked now and then.
      expect(rethrown).toBeGreaterThan(0)
    }
  })
})

describe('settling', () => {
  // The many-throw checks (few cocked dice, nothing left jittering) are in tests/deep (npm run test:deep).
  it('a die resting flat is never thrown again', () => {
    for (let s = 0; s < 30; s++) {
      const r = throwDice(['d20', 'd6', 'd8', 'd10', 'd12', 'd4'], seededRng(s))
      r.segments.slice(1).forEach((seg, i) => {
        // Only dice that were cocked after the previous segment are in the next one.
        const prev = r.segments[i]
        for (const d of seg.dice) expect(prev.dice).toContain(d)
      })
    }
  })
})

describe('randomness', () => {
  it('the real random source gives values in [0, 1) and drives real throws', () => {
    for (let i = 0; i < 1000; i++) {
      const x = cryptoRng()
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThan(1)
    }
    const r = throwDice(['d20', 'd6'])
    expect(r.dice.map((d) => d.value).every((v) => v >= 1 && v <= 20)).toBe(true)
  })
})

describe('fairness', () => {
  it('each die turns its numbers by a symmetry of its shape, and every number is equally likely from any landing (and 1 more)', () => {
    // each die turns its numbers by a symmetry of its shape, and every number is equally likely from any landing
    {
      const order: Record<DieKind, number> = { d4: 12, d6: 24, d8: 24, d10: 10, d12: 60, d20: 60 }
      for (const k of DIE_KINDS) {
        const g = symmetries(k)
        expect(g).toHaveLength(order[k])
        const p = polyhedron(k)
        // Whichever face the die physically lands on, the symmetries spread the reading evenly over every number.
        p.faces.forEach((_, down) => {
          const q = restingOn(k, down)
          const counts = new Map<number, number>()
          for (const s of g) {
            const r = readDie(k, qmul(q, s))
            expect(r.flatness).toBeGreaterThan(0.9999)
            counts.set(r.value, (counts.get(r.value) ?? 0) + 1)
          }
          expect(counts.size).toBe(p.sides)
          expect(new Set(counts.values()).size).toBe(1)
        })
      }
    }

    // the window is sent the turned dice, so it shows the number that was read
    {
      const r = throwDice(['d20', 'd6', 'd10'], seededRng(7))
      const last = new Map<number, number[]>()
      for (const seg of r.segments) {
        const f = seg.frames[seg.frames.length - 1]
        seg.dice.forEach((dieIdx, k) => last.set(dieIdx, f.slice(k * 7, k * 7 + 7)))
      }
      r.dice.forEach((d, i) => {
        const f = last.get(i)!
        const kind = (['d20', 'd6', 'd10'] as DieKind[])[i]
        expect(readDie(kind, [f[3], f[4], f[5], f[6]]).value).toBe(d.value)
      })
    }
  })

  // The thousands of real throws that check the same thing by counting faces are in tests/deep (npm run test:deep).
})

describe('dice off the main thread', () => {
  it("a table given a thrower (the app's worker) throws its dice there, and the faces it reports decide the roll (and 1 more)", async () => {
    // a table given a thrower (the app's worker) throws its dice there, and the faces it reports decide the roll
    {
      const { dir, cleanup } = await tempCampaign()
      const calls: DieKind[][] = []
      let faces: number[] = []
      const t = await Table.open(dir, {
        thrower: async (kinds) => {
          calls.push(kinds)
          const o = throwDice(kinds, seededRng(11))
          faces = o.dice.map((d) => d.value)
          return o
        }
      })
      try {
        const [r] = await t.roll([{ formula: '2d6+1' }], 'player')
        expect(calls).toEqual([['d6', 'd6']])
        expect(r.total).toBe(faces[0] + faces[1] + 1)
      } finally {
        await t.close()
        await cleanup()
      }
    }

    // with a test generator the dice are thrown here (no worker)
    {
      const { dir, cleanup } = await tempCampaign()
      let called = false
      const t = await Table.open(dir, { rng: seededRng(2), thrower: async () => ((called = true), throwDice(['d6'])) })
      try {
        await t.roll([{ formula: '1d20' }], 'player')
        expect(called).toBe(false)
      } finally {
        await t.close()
        await cleanup()
      }
    }
  })
})
