import { describe, expect, it } from 'vitest'
import type { ResolvedEffect } from '../../src/shared/effects'
import { livingMaterial } from '../../src/shared/materials'
import { forked } from '../../src/renderer/src/bolts'

const of = (particles: ResolvedEffect['particles'], color: string) => livingMaterial({ particles, color })

describe('what a spell is made of', () => {
  it('smoke is shadow when dark or violet, fumes when green or grey (and 2 more)', () => {
    // smoke is shadow when dark or violet, fumes when green or grey
    expect(of('smoke', '#5a2a8a')).toBe('shadow')
    expect(of('smoke', '#0c0814')).toBe('shadow')
    expect(of('smoke', '#7bbf3a')).toBe('cloud')
    expect(of('smoke', '#b8c2cc')).toBe('cloud')

    // motes are holy light when gold or green, force when blue or violet
    expect(of('motes', '#ffe27a')).toBe('holy')
    expect(of('motes', '#7ee0a1')).toBe('holy')
    expect(of('motes', '#9fb8ff')).toBe('force')
    expect(of('motes', '#a46cff')).toBe('force')

    // an arrow has no material
    expect(of('none', '#d8c49a')).toBeNull()
  })
})

describe('a bolt of lightning', () => {
  it('keeps its path for the same strike, and joins its two ends', () => {
    const a = { x: 0, y: 0 }
    const b = { x: 300, y: 40 }
    const path = forked(a, b, 0.13, 5)
    expect(forked(a, b, 0.13, 5)).toEqual(path)
    expect(forked(a, b, 0.13, 6)).not.toEqual(path)
    expect(path[0]).toEqual(a)
    expect(path[path.length - 1]).toEqual(b)
  })
})
