import { describe, expect, it } from 'vitest'
import { DiceError, applyAdvantage, parseFormula, percentile, physicalDice, scoreFormula } from '../../src/shared/dice'

describe('dice notation', () => {
  it('parses the usual forms (and 5 more)', () => {
    // parses the usual forms
    expect(parseFormula('d20').text).toBe('1d20')
    expect(parseFormula(' 2D6 + 3 ').text).toBe('2d6+3')
    expect(parseFormula('4d6dl1').text).toBe('4d6dl1')
    expect(parseFormula('2d20kh1+5').text).toBe('2d20kh1+5')
    expect(parseFormula('2d20k').text).toBe('2d20kh1')
    expect(parseFormula('2d20kl1').text).toBe('2d20kl1')
    expect(parseFormula('d%').text).toBe('1d%')
    expect(parseFormula('d100').text).toBe('1d%')
    expect(parseFormula('1d8+1d6+2').text).toBe('1d8+1d6+2')
    expect(parseFormula('1d20-1').text).toBe('1d20-1')

    // lists the physical dice, with d% as two d10s
    expect(physicalDice(parseFormula('2d6+1d20'))).toEqual([{ kind: 'd6' }, { kind: 'd6' }, { kind: 'd20' }])
    expect(physicalDice(parseFormula('d%'))).toEqual([{ kind: 'd10', variant: 'tens' }, { kind: 'd10' }])

    // rejects bad input with helpful messages
    expect(() => parseFormula('')).toThrow(DiceError)
    expect(() => parseFormula('banana')).toThrow(/can't read/)
    expect(() => parseFormula('2d7')).toThrow(/no d7.*d4, d6, d8, d10, d12, d20/)
    expect(() => parseFormula('5')).toThrow(/no dice/)
    expect(() => parseFormula('3d6kh4')).toThrow(/keep 4 of 3/)
    expect(() => parseFormula('2d6dl2')).toThrow(/drop 2 of 2/)
    expect(() => parseFormula('99d6')).toThrow(/at most 60/)
    expect(() => parseFormula('1d20++2')).toThrow(DiceError)
    expect(() => parseFormula('0d6')).toThrow(/no dice/)

    // scores keep and drop rules
    {
      const adv = scoreFormula(parseFormula('2d20kh1+5'), [4, 17])
      expect(adv.total).toBe(22)
      expect(adv.breakdown).toBe('2d20kh1 [(4), 17] + 5 = 22')
      expect(scoreFormula(parseFormula('2d20kl1'), [4, 17]).total).toBe(4)
      expect(scoreFormula(parseFormula('4d6dl1'), [3, 1, 6, 5]).total).toBe(14)
      expect(scoreFormula(parseFormula('4d6dh1'), [3, 1, 6, 5]).total).toBe(9)
      expect(scoreFormula(parseFormula('1d8+1d6+2'), [8, 1]).total).toBe(11)
      expect(scoreFormula(parseFormula('1d4-3'), [1]).total).toBe(-2)
    }

    // reads percentile dice
    expect(percentile(10, 10)).toBe(100) // 00 and 0
    expect(percentile(10, 7)).toBe(7) // 00 and 7
    expect(percentile(4, 10)).toBe(40) // 40 and 0
    expect(percentile(4, 2)).toBe(42)
    expect(scoreFormula(parseFormula('d%'), [9, 9]).total).toBe(99)

    // applies advantage and disadvantage to the first d20
    expect(applyAdvantage('1d20+5', 'advantage')).toBe('2d20kh1+5')
    expect(applyAdvantage('d20', 'disadvantage')).toBe('2d20kl1')
    expect(applyAdvantage('2d6', 'advantage')).toBe('2d6')
    expect(applyAdvantage('1d20+5', 'none')).toBe('1d20+5')
  })
})
