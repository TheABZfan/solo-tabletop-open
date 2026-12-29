import { describe, expect, it } from 'vitest'
import { CREATURES, creatureSvg } from '../../src/shared/creatureArt'
import { endingOf } from '../../src/shared/creatures/fallen'
import { isLying } from '../../src/shared/creatures/pose'
import { stanceOf } from '../../src/shared/stance'
import { actEnd, actPose, type ActKind } from '../../src/shared/reactions'

describe('fallen tokens', () => {
  it('lies down by what the table shows (and 4 more)', () => {
    // lies down by what the table shows
    {
      const s = (o: Partial<Parameters<typeof stanceOf>[0]>): string => stanceOf({ conditions: [], ...o })
      expect(s({})).toBe('up')
      expect(s({ injury: 'badly' })).toBe('up')
      expect(s({ conditions: ['Prone'] })).toBe('prone')
      expect(s({ conditions: ['Prone', 'Unconscious'] })).toBe('down')
      // at 0 HP: enemies die, the party and its friends are only down until the GM says Dead
      expect(s({ injury: 'down', side: 'enemy' })).toBe('dead')
      expect(s({ injury: 'down', side: 'enemy', conditions: ['Unconscious'] })).toBe('down')
      for (const f of [{ owner: 'player' }, { companion: true }, { side: 'ally' }]) {
        expect(s({ injury: 'down', ...f })).toBe('down')
        expect(s({ injury: 'down', conditions: ['Dead'], ...f })).toBe('dead')
      }
      expect(s({ conditions: ['Dying 2'] })).toBe('down')
      expect(s({ conditions: ['Dead'], spell: {} })).toBe('up')
    }

    // has a picture of its own for every template, dead or only down
    for (const id of Object.keys(CREATURES)) {
      const up = creatureSvg({ template: id }, { only: 'figure' })
      const dead = creatureSvg({ template: id }, { only: 'figure', fallen: 'dead' })
      const down = creatureSvg({ template: id }, { only: 'figure', fallen: 'down' })
      expect(dead, id).not.toBe(up)
      expect(down, id).not.toBe(up)
      expect(dead, id).not.toBe(down)
      expect(dead, id).not.toMatch(/NaN|undefined/)
      expect(down, id).not.toMatch(/NaN|undefined/)
    }
    // drawing someone standing afterwards is as before
    expect(isLying()).toBe(false)

    // drops what it held without leaving a hand behind
    {
      const hands = (template: string, options: Record<string, string | boolean>): number =>
        (creatureSvg({ template, options }, { only: 'figure', fallen: 'dead' }).match(/<ellipse[^>]*fill="url\(#[\w-]*R\)"/g) ?? []).length
      for (const [template, armed, bare] of [
        ['giant', { weapon: 'club' }, { weapon: 'none' }],
        ['devil', { kind: 'horned', weapon: 'fork' }, { kind: 'horned', weapon: 'claws' }],
        ['mercenary-fiend', { kind: 'winged', weapon: true }, { kind: 'winged', weapon: false }],
        ['genie', { kind: 'efreeti', weapon: true }, { kind: 'efreeti', weapon: false }]
      ] as [string, Record<string, string | boolean>, Record<string, string | boolean>][]) {
        expect(hands(template, bare), template).toBeGreaterThanOrEqual(2)
        expect(hands(template, armed), template).toBe(hands(template, bare))
      }
    }

    // ends as what it was made of, and keeps its body while only unconscious
    expect(endingOf('ooze', { kind: 'ooze' })).toBe('puddle')
    expect(endingOf('spirit', { kind: 'ghost' })).toBe('wisp')
    expect(endingOf('elemental', { kind: 'fire' })).toBe('embers')
    expect(endingOf('elemental', { kind: 'fire' }, 'down')).toBe('slump')
    expect(endingOf('person', {})).toBe('lie')
    expect(endingOf('person', { ancestry: 'centaur' })).toBe('slump')

    // swings and flinches back to where it stood
    for (const act of ['lunge', 'cast', 'hit', 'crit', 'dodge'] as ActKind[]) {
      const a = { act, at: 400 }
      let moved = 0
      for (let t = 0; t < actEnd(a); t += 10) {
        const p = actPose(a, t)
        moved = Math.max(moved, Math.abs(p.turn) + Math.abs(p.size - 1))
      }
      expect(moved, act).toBeGreaterThan(0.05)
      expect(actPose(a, 0), act).toEqual({ turn: 0, size: 1 })
      expect(actPose(a, actEnd(a)), act).toEqual({ turn: 0, size: 1 })
    }
  })
})
