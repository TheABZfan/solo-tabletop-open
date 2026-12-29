import { describe, expect, it } from 'vitest'
import { cleanThemes, isAfterSunset, pickTheme, THEME_IDS, themeSource, THEMES } from '../../src/shared/themes'
import { themeCss } from '../../scripts/themeCss'

describe('themes', () => {
  it('recolours fixed colours for every theme, keeps the rules, and leaves meanings and marked rules alone', () => {
    const css = themeCss(`.panel { background: #2a1e13; color: #ecdfc4 }
.hp.ok { background: #4f8a3a }
.notes-view .x { background: var(--oxblood) }
/* Same in every theme. */
.seal { background: #7d2a1a }
.xterm { color: #eadfc8 }`)
    // The usual theme is exactly what was written.
    expect(css).toMatch(/:root\{[^}]*:#2a1e13;/)
    expect(css).toMatch(/\.panel \{ background: var\(--t-\w{8}\); color: var\(--t-\w{8}\) \}/)
    for (const id of THEME_IDS.filter((t) => t !== 'brass')) expect(css).toMatch(new RegExp(`:root\\[data-theme='${id}'\\]\\{--t-\\w{8}:oklch`))
    expect(css).toContain('.hp.ok { background: #4f8a3a }')
    expect(css).toContain('.seal { background: #7d2a1a }')
    expect(css).toContain('.xterm { color: #eadfc8 }')
    expect(css).toContain('background: var(--oxblood-fill)')
  })

  it('knows evening from day, and a change of theme goes to where the one on screen comes from', () => {
    const at = (month: number, hour: number): Date => new Date(2026, month, 21, hour, 0)
    expect([at(11, 20), at(11, 6), at(5, 23)].map(isAfterSunset)).toEqual([true, true, true])
    expect([at(11, 12), at(5, 12), at(5, 17)].map(isAfterSunset)).toEqual([false, false, false])

    const p = cleanThemes({ theme: 'frost', campaignThemes: { a: 'crypt', b: 'nonsense' }, evening: 'candle' })
    expect(p.campaignThemes).toEqual({ a: 'crypt' })
    expect(cleanThemes({ theme: 'nonsense', evening: 3 })).toMatchObject({ theme: 'brass', evening: null, plainLetters: false })
    const noon = at(5, 12)
    expect([themeSource(p, 'a', noon), themeSource(p, 'b', noon), themeSource(p, 'a', at(5, 23))]).toEqual(['campaign', 'all', 'evening'])
    expect(pickTheme(p, 'a', 'day', noon)).toEqual({ campaignThemes: { a: 'day' } })
    expect(pickTheme(p, 'b', 'day', noon)).toEqual({ theme: 'day' })
    expect(pickTheme(p, 'b', 'astral', at(5, 23))).toEqual({ evening: 'astral' })
    expect(Object.values(THEMES).every((t) => t.swatch.length === 4)).toBe(true)
  })
})
