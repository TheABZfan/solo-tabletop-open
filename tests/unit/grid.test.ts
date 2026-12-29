import { describe, expect, it } from 'vitest'
import { CellError, columnToIndex, formatCell, indexToColumn, parseCell } from '../../src/shared/grid'

describe('grid references', () => {
  it('parses simple references (and 4 more)', () => {
    // parses simple references
    expect(parseCell('A1')).toEqual({ col: 0, row: 0 })
    expect(parseCell('C4')).toEqual({ col: 2, row: 3 })
    expect(parseCell('c4')).toEqual({ col: 2, row: 3 })
    expect(parseCell(' C 4 ')).toEqual({ col: 2, row: 3 })

    // handles multi-letter columns
    expect(columnToIndex('Z')).toBe(25)
    expect(columnToIndex('AA')).toBe(26)
    expect(columnToIndex('AZ')).toBe(51)
    expect(columnToIndex('BA')).toBe(52)
    expect(parseCell('AA12')).toEqual({ col: 26, row: 11 })

    // round-trips columns and cells
    for (let i = 0; i < 1000; i++) expect(columnToIndex(indexToColumn(i))).toBe(i)
    expect(formatCell({ col: 2, row: 3 })).toBe('C4')
    expect(formatCell({ col: 27, row: 0 })).toBe('AB1')

    // rejects malformed references with helpful messages
    for (const bad of ['', '4C', 'C', '44', 'C-4', 'C4.5', 'ABCD1']) {
      expect(() => parseCell(bad)).toThrow(CellError)
    }
    expect(() => parseCell('C0')).toThrow(/start at 1/)

    // checks bounds against a grid
    {
      const grid = { cols: 20, rows: 15 }
      expect(parseCell('T15', grid)).toEqual({ col: 19, row: 14 })
      expect(() => parseCell('U1', grid)).toThrow(/off the map.*A1 to T15/)
      expect(() => parseCell('A16', grid)).toThrow(/off the map/)
    }
  })
})
