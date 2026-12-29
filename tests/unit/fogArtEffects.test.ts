import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { runStep, checkStep, strikesInto, StepSchema, type Step } from '../../src/main/steps'
import type { Presenter } from '../../src/main/stage'
import type { StageCue } from '../../src/shared/stage'
import type { DiceThrow } from '../../src/shared/ipc'
import { computeSight, sightBlockers, visibleSquares, pointVisible } from '../../src/shared/sight'
import { effectSquares, resolveEffect, PRESETS } from '../../src/shared/effects'
import { ArtError, GLYPH_NAMES, PATTERNS, TOKEN_SHAPES, buildSvg, checkArt, monsterKind, PixelArtSchema, SvgArtSchema } from '../../src/shared/tokenArt'
import type { Shape } from '../../src/shared/scene'
import { formatCell, parseCell } from '../../src/shared/grid'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { RulesLibrary } from '../../src/main/rules'
import { RULES_FIXTURE, SYSTEMS, tempCampaign } from './helpers'

// ------------------------------------------------------------------ sight (pure)

const grid = { cols: 10, rows: 6 }
/** Two rooms: A1–D6 and F1–J6, a wall along the corner line E (x = 4) with a door on D3's east side. */
const twoRooms = (open: boolean): Shape[] => [
  { type: 'line', points: ['E1', 'E7'], kind: 'wall' } as Shape,
  { type: 'door', cell: 'D3', side: 'e', open } as Shape
]
const seen = (map: Shape[], viewers: { x: number; y: number; darkvision?: number }[], light: 'bright' | 'dark' = 'bright', lights: { x: number; y: number; bright: number; dim: number }[] = []): Set<string> => {
  const s = computeSight({ grid, map }, light, viewers.map((v) => ({ darkvision: 0, ...v })), lights)
  const v = visibleSquares(s, grid)
  const out = new Set<string>()
  v.forEach((x, i) => x && out.add(formatCell({ col: i % grid.cols, row: Math.floor(i / grid.cols) })))
  return out
}

describe('line of sight', () => {
  it('walls and closed doors block sight; an open door lets it through (and 4 more)', () => {
    // walls and closed doors block sight; an open door lets it through
    {
      const closed = seen(twoRooms(false), [{ x: 1.5, y: 2.5 }])
      expect(closed.has('A1')).toBe(true)
      expect(closed.has('D6')).toBe(true)
      expect(closed.has('G3')).toBe(false)
      expect(closed.has('J6')).toBe(false)
      const open = seen(twoRooms(true), [{ x: 1.5, y: 2.5 }])
      expect(open.has('F3')).toBe(true)
      expect(open.has('J3')).toBe(true)
      // Round the corner of the doorway is still hidden.
      expect(open.has('F6')).toBe(false)
    }

    // cuts the doorway out of a wall that runs through it, only while the door is open
    {
      const segs = sightBlockers({ grid, map: twoRooms(true) })
      const cross = segs.some((s) => s.a.x === 4 && s.b.x === 4 && Math.min(s.a.y, s.b.y) <= 2 && Math.max(s.a.y, s.b.y) >= 3)
      expect(cross).toBe(false)
      const shut = sightBlockers({ grid, map: twoRooms(false) })
      expect(shut.some((s) => s.a.x === 4 && s.b.x === 4 && Math.min(s.a.y, s.b.y) <= 2 && Math.max(s.a.y, s.b.y) >= 3)).toBe(true)
    }

    // wall rectangles block on their edges
    {
      const map = [{ type: 'rect', from: 'B2', to: 'C3', kind: 'wall' } as Shape]
      const s = seen(map, [{ x: 0.5, y: 2.5 }])
      expect(s.has('A6')).toBe(true)
      expect(s.has('D2')).toBe(false)
      expect(s.has('E3')).toBe(false)
    }

    // in the dark, only lit squares and darkvision count
    {
      const torch = { x: 1.5, y: 2.5, bright: 4, dim: 8 }
      const dark = seen([], [{ x: 1.5, y: 2.5 }], 'dark')
      expect(dark.size).toBe(0)
      const lit = seen([], [{ x: 1.5, y: 2.5 }], 'dark', [torch])
      expect(lit.has('E3')).toBe(true)
      expect(lit.has('J6')).toBe(false)
      const dv = seen([], [{ x: 1.5, y: 2.5, darkvision: 2 }], 'dark')
      expect(dv.has('C3')).toBe(true)
      expect(dv.has('F3')).toBe(false)
      // A light behind a wall doesn't light this side.
      const s = computeSight({ grid, map: twoRooms(false) }, 'dark', [{ x: 1.5, y: 2.5, darkvision: 0 }], [{ x: 7.5, y: 2.5, bright: 10, dim: 10 }])
      expect(pointVisible(s, 2.5, 2.5)).toBe(false)
    }

    // joins the sight of several viewers
    {
      const s = seen(twoRooms(false), [
        { x: 1.5, y: 2.5 },
        { x: 7.5, y: 2.5 }
      ])
      expect(s.has('A1')).toBe(true)
      expect(s.has('J6')).toBe(true)
    }
  })
})

// ------------------------------------------------------------------ token art

describe('token art', () => {
  it('draws every shape, pattern and symbol as an SVG, with initials escaped (and 2 more)', () => {
    // draws every shape, pattern and symbol as an SVG, with initials escaped
    {
      for (const shape of TOKEN_SHAPES)
        for (const pattern of PATTERNS) {
          const svg = buildSvg(SvgArtSchema.parse({ kind: 'svg', shape, pattern, glyph: 'skull', initials: 'AB' }))
          expect(svg.startsWith('<svg')).toBe(true)
          expect(svg.endsWith('</svg>')).toBe(true)
        }
      for (const glyph of GLYPH_NAMES) expect(() => checkArt(SvgArtSchema.parse({ kind: 'svg', glyph }))).not.toThrow()
      const svg = buildSvg(SvgArtSchema.parse({ kind: 'svg', initials: 'A<b' }))
      expect(svg).not.toContain('<b')
      expect(() => checkArt(SvgArtSchema.parse({ kind: 'svg', initials: 'A<b' }))).toThrow(ArtError)
      expect(() => checkArt(SvgArtSchema.parse({ kind: 'svg', glyph: 'mickey' }))).toThrow(/no symbol/)
      expect(SvgArtSchema.safeParse({ kind: 'svg', color: 'javascript:alert(1)' }).success).toBe(false)
    }

    // checks pixel grids and names the row and column
    {
      const row = 'kkkkkkkk'
      const ok = PixelArtSchema.parse({ kind: 'pixel', palette: { k: '#000000' }, grid: Array(8).fill(row) })
      expect(() => checkArt(ok)).not.toThrow()
      const short = PixelArtSchema.parse({ kind: 'pixel', palette: { k: '#000000' }, grid: [...Array(7).fill(row), 'kkkk'] })
      expect(() => checkArt(short)).toThrow(/row 8 has 4 characters/)
      const bad = PixelArtSchema.parse({ kind: 'pixel', palette: { k: '#000000' }, grid: [row, 'kkkzkkkk', ...Array(6).fill(row)] })
      expect(() => checkArt(bad)).toThrow(/row 2, column 4: "z" is not in the palette/)
      const frames = PixelArtSchema.parse({ kind: 'pixel', palette: { k: '#000000' }, frames: [Array(8).fill(row), Array(9).fill(row)] })
      expect(() => checkArt(frames)).toThrow(/frame 2/)
      expect(PixelArtSchema.safeParse({ kind: 'pixel', palette: { k: '#000000' }, grid: Array(4).fill(row) }).success).toBe(false)
    }

    // reads size and creature type from library summaries
    expect(monsterKind('Medium Undead, Chaotic Evil; CR 1 (XP 200)')).toEqual({ size: 'medium', type: 'undead' })
    expect(monsterKind('CR 4 · Medium Elemental · AC 16')).toEqual({ size: 'medium', type: 'elemental' })
    expect(monsterKind('CR 8 · Medium or Small Humanoid · AC 14')).toEqual({ size: 'medium', type: 'humanoid' })
    expect(monsterKind('Gargantuan Dragon, Chaotic Evil')).toEqual({ size: 'gargantuan', type: 'dragon' })
    // 2e gives traits, not a type
    expect(monsterKind('Creature 9; large, amphibious, animal; Perception +16')).toEqual({ size: 'large', type: 'beast' })
    expect(monsterKind('Creature 5; medium, fiend, humanoid, unholy; Perception +13')).toEqual({ size: 'medium', type: 'fiend' })
    expect(monsterKind('Creature 3; large, beast; Perception +9')).toEqual({ size: 'large', type: 'monstrosity' })
  })

  it('the demo pictures are valid', async () => {
    const { dir, cleanup } = await tempCampaign()
    const t = await Table.open(dir, { systemsDir: SYSTEMS })
    try {
      expect(t.art.problems()).toEqual([])
      expect(t.art.get('ogre-brute')?.art.kind).toBe('pixel')
      expect(t.art.get('hero')?.art.kind).toBe('svg')
    } finally {
      await t.close()
      await cleanup()
    }
  })
})

// ------------------------------------------------------------------ effects (pure)

describe('effect areas', () => {
  it('a 15-ft cone covers the squares in front, widening, not the caster; a 10-ft burst and a 5-ft line; every preset resolves', () => {
    // a 15-ft cone covers the squares in front, widening, not the caster
    {
      const fx = resolveEffect({ recipe: 'cone', length: 15 }, { x: 2.5, y: 3.5 }, { x: 8.5, y: 3.5 })
      const sq = effectSquares(fx, { cols: 20, rows: 10 }).map(formatCell)
      expect(sq).toContain('D4')
      expect(sq).toContain('F4')
      expect(sq).toContain('F3')
      expect(sq).not.toContain('C4')
      expect(sq).not.toContain('G4')
      expect(sq).not.toContain('D2')
    }

    // a 10-ft burst and a 5-ft line
    {
      const b = resolveEffect({ recipe: 'burst', radius: 10 }, { x: 5.5, y: 5.5 }, { x: 5.5, y: 5.5 })
      const bs = effectSquares(b, { cols: 20, rows: 20 }).map(formatCell)
      expect(bs).toContain('F6')
      expect(bs).toContain('H6')
      expect(bs).not.toContain('I6')
      const l = resolveEffect({ recipe: 'beam', width: 5, length: 30 }, { x: 0.5, y: 0.5 }, { x: 10.5, y: 0.5 })
      const ls = effectSquares(l, { cols: 20, rows: 5 }).map(formatCell)
      expect(ls).toEqual(['B1', 'C1', 'D1', 'E1', 'F1', 'G1'])
    }

    // every preset resolves
    for (const [name, p] of Object.entries(PRESETS)) {
      const fx = resolveEffect(p, { x: 1, y: 1 }, { x: 5, y: 5 })
      expect(fx.duration, name).toBeGreaterThan(0)
    }
  })
})

// ------------------------------------------------------------------ the table: fog, doors, effects, art

function fakeWindow() {
  const shown: StageCue[] = []
  let table: Table | null = null
  const presenter: Presenter = {
    visible: () => true,
    show: (cue) => {
      shown.push(cue)
      setTimeout(() => table?.stage.ack(cue.id), 2)
    }
  }
  return { shown, presenter, attach: (t: Table) => (table = t) }
}

let dir: string
let cleanup: () => Promise<void>
let table: Table
let win: ReturnType<typeof fakeWindow>

const play = (step: Step): Promise<string> => {
  const s = StepSchema.parse(step)
  checkStep(table, s)
  return table.stage.single((id) => runStep(table, s, id))
}
const viewIds = (): string[] => table.view().scene!.tokens.map((t) => t.id)

beforeEach(async () => {
  ;({ dir, cleanup } = await tempCampaign())
  win = fakeWindow()
  table = await Table.open(dir, { rng: seededRng(5), systemsDir: SYSTEMS, stage: { presenter: win.presenter, gapMs: 0 } })
  win.attach(table)
  table.on('throw', (t: DiceThrow) => t.cueId && setTimeout(() => table.stage.ack(t.cueId!), 2))
})

afterEach(async () => {
  await table.close()
  await cleanup()
})

describe('fog of war on the table', () => {
  beforeEach(async () => {
    await table.setScene('under-cellar')
  })

  it('leaves out creatures the party cannot see, without hiding them', async () => {
    expect(table.fogOn?.light).toBe('dark')
    const ids = viewIds()
    expect(ids).toContain('hero')
    expect(ids).toContain('mira')
    expect(ids).not.toContain('smuggler-1')
    expect(ids).not.toContain('ghoul')
    const v = table.view().scene!
    expect(v.tokens.find((t) => t.id === 'hero')?.sight).toBeTruthy()
    expect(v.tokens.find((t) => t.id === 'mira')?.sight).toBeTruthy()
    expect(v.fog?.cells.length).toBe(18)
    // The smugglers' lantern glows even though they can't be seen.
    expect(v.fog?.otherLights.length).toBe(0)
    expect(table.describe()).toMatch(/Smuggler \(id smuggler-1\).*OUT of the player's sight/)
  })

  it('remembers explored squares, including the ones walked through', async () => {
    const rows0 = JSON.parse(await readFile(path.join(dir, 'scenes', 'under-cellar.fog.json'), 'utf8')).cells as string[]
    const mark = (rows: string[], ref: string): string => {
      const c = parseCell(ref)
      return rows[c.row][c.col]
    }
    expect(mark(rows0, 'C4')).toBe('x')
    expect(mark(rows0, 'Q5')).toBe('.')
    await table.playerMove('hero', ['G5'])
    await table.playerDoor('G5', 'e')
    await table.playerMove('hero', ['M5', 'P5'])
    await table.playerMove('hero', ['C4'])
    const rows = JSON.parse(await readFile(path.join(dir, 'scenes', 'under-cellar.fog.json'), 'utf8')).cells as string[]
    expect(mark(rows, 'K5')).toBe('x')
    expect(mark(rows, 'Q5')).toBe('x')
    expect(mark(rows, 'Q14')).toBe('.')
  })

  it('doors: only next to your token, and a locked one stays shut', async () => {
    await expect(table.playerDoor('G5', 'e')).rejects.toThrow(/next to the door/)
    await table.playerMove('hero', ['C6'])
    await expect(table.playerDoor('C7', 's')).rejects.toThrow("It's locked.")
    expect(table.events.undelivered().map((e) => e.text).join('\n')).toMatch(/tried to open the door at C7 .*locked/)
    await table.playerMove('hero', ['G5'])
    expect((await table.playerDoor('H5', 'w')).open).toBe(true)
    expect(table.scene!.map.find((m) => m.type === 'door' && m.cell === 'G5')).toMatchObject({ open: true })
    // The locked flag never reaches the window.
    expect(JSON.stringify(table.view().scene!.map)).not.toContain('locked')
  })

  it('windows, wide doors and trapdoors: opened by hand, never the barred ones; the GM breaks glass', async () => {
    await table.scenes.setMap((s) => ({
      map: [
        ...s.map,
        { type: 'window', cell: 'D5', side: 's', style: 'glass' },
        { type: 'window', cell: 'E5', side: 's', style: 'bars' },
        { type: 'door', cell: 'C2', side: 'e', style: 'double', open: false },
        { type: 'object', cell: 'D4', what: 'trapdoor', style: 'iron' }
      ]
    }))
    await table.playerMove('hero', ['C4'])
    expect((await table.playerDoor('D5', 's')).open).toBe(true)
    await expect(table.playerDoor('E5', 's')).rejects.toThrow(/barred window doesn't open/)
    // The second square of the double doors, from the other side.
    expect((await table.playerDoor('D3', 'w')).open).toBe(true)
    expect((await table.playerDoor('D4')).open).toBe(true)
    expect(table.scene!.map.filter((m) => 'open' in m && m.open && 'cell' in m && ['D5', 'C2', 'D4'].includes(m.cell)).length).toBe(3)
    expect(table.log.recent(5).map((l) => l.text).join('\n')).toMatch(/opens the double doors at C2[^]*opens the iron trapdoor at D4/)
    await play({ type: 'door', cell: 'D5', side: 's', open: false })
    expect(await play({ type: 'door', cell: 'D5', side: 's', broken: true })).toMatch(/Broke the glass window at D5/)
    expect(win.shown.at(-1)).toMatchObject({ kind: 'door', open: true, sound: 'glass-break' })
    await expect(table.playerDoor('D5', 's')).rejects.toThrow(/is broken/)
    await expect(play({ type: 'door', cell: 'E5', side: 's', open: true })).rejects.toThrow(/never opens/)
  })

  it("a monster walking into sight is shown only from where it's seen, and unseen steps are secret", async () => {
    // Open the way to the den and stand in the far corner of the storeroom.
    await table.playerMove('hero', ['G5'])
    await table.playerDoor('G5', 'e')
    await table.playerMove('hero', ['T3'])
    await table.setDoor('Q8', 's', { open: true })
    const lines0 = table.log.recent(500).length
    // Damage to a smuggler nobody can see: no log line, no cue.
    const shownBefore = win.shown.length
    const hidden = await play({ type: 'hp', token: 'smuggler-1', change: -3 })
    expect(hidden).toMatch(/out of the player's sight/)
    expect(win.shown.length).toBe(shownBefore)
    expect(table.log.recent(500).length).toBe(lines0)
    // The other one walks from the den up the passage into the storeroom.
    await table.setDoor('Q8', 's', { open: true })
    const r = await play({ type: 'move', token: 'smuggler-2', to: 'Q8', via: ['R13', 'Q11', 'Q10', 'Q9'] })
    expect(r).toMatch(/The player saw it on/)
    const cue = win.shown[win.shown.length - 1]
    expect(cue.kind).toBe('move')
    if (cue.kind !== 'move') return
    expect(cue.runs?.length).toBeGreaterThan(0)
    expect(cue.path).not.toContain('R13')
    expect(cue.path[cue.path.length - 1]).toBe('Q8')
    expect(cue.token?.name).toBe('Smuggler Lookout')
    expect(viewIds()).toContain('smuggler-2')
    expect(table.log.recent(5).map((l) => l.text).join('\n')).toMatch(/Smuggler Lookout comes into view/)
  })

  it('reveal_area and hide_area', async () => {
    const r = await play({ type: 'fog', action: 'reveal', mode: 'visible', rect: { from: 'P11', to: 'X17' } } as Step)
    expect(r).toMatch(/63 squares now always in sight/)
    expect(viewIds()).toContain('smuggler-1')
    await play({ type: 'fog', action: 'hide', mode: 'dark', rect: { from: 'P11', to: 'X17' } } as Step)
    expect(viewIds()).not.toContain('smuggler-1')
    await play({ type: 'fog', action: 'hide', rect: { from: 'P11', to: 'X17' } } as Step)
    const off = await table.setFog({ enabled: false })
    expect(off).toMatch(/off/)
    expect(viewIds()).toContain('smuggler-1')
  })
})

describe('effects on the table', () => {
  it('plays in order with the other steps and lists who is in the area', async () => {
    const out = await play({ type: 'effect', preset: 'cone-fire', from: 'bandit-1', toward: 'Hero' } as Step)
    expect(out).toMatch(/Played cone of flame \(cone\)/)
    const cue = win.shown[win.shown.length - 1]
    expect(cue.kind).toBe('effect')
    const burst = await play({ type: 'effect', preset: 'burst-fire', at: 'J10', radius: 10 } as Step)
    expect(burst).toMatch(/In the area: .*Hero \(J10\)/)
    expect(burst).toMatch(/Mira \(K10\)/)
    expect(table.log.recent(3).map((l) => l.text).join('\n')).toMatch(/fire burst bursts at J10, catching Hero, Mira/)
  })

  it('a hard blow spills what the struck creature is made of, as the GM or its type says', async () => {
    const bleeds = async (preset: string): Promise<unknown> => {
      await play({ type: 'effect', preset, from: 'Hero', to: 'bandit-1', crit: true } as Step)
      const cue = win.shown[win.shown.length - 1]
      return cue.kind === 'effect' ? cue.fx.bleeds : cue.kind
    }
    expect(await bleeds('slash')).toEqual({ kind: 'blood' })
    await table.scenes.updateToken('bandit-1', (t) => ({ ...t, kind: 'construct' }))
    expect(await bleeds('slash')).toEqual({ kind: 'oil' })
    await table.scenes.updateToken('bandit-1', (t) => ({ ...t, bleeds: 'none' }))
    expect(await bleeds('bite')).toEqual({ kind: 'none' })
    await table.scenes.updateToken('bandit-1', (t) => ({ ...t, kind: undefined, bleeds: undefined }))
  })

  it('uses saved presets and explains a bad one', async () => {
    await mkdir(path.join(dir, 'effects'), { recursive: true })
    await writeFile(path.join(dir, 'effects', 'green-flame.json'), JSON.stringify({ schemaVersion: 1, name: 'green-flame', label: 'green flame', recipe: 'projectile', color: '#33ff66' }))
    expect(await play({ type: 'effect', preset: 'green-flame', from: 'Hero', to: 'bandit-1' } as Step)).toMatch(/green flame/)
    await expect(play({ type: 'effect', preset: 'nope', from: 'Hero', to: 'bandit-1' } as Step)).rejects.toThrow(/no preset "nope"/)
    await expect(play({ type: 'effect', recipe: 'beam', from: 'Hero' } as Step)).rejects.toThrow(/needs from and to/)
  })

  it("The player's longbow aims at a target he can see (the arrow waits for his roll); he can't aim at hidden ones", async () => {
    const before = win.shown.length
    const r = await table.playerEffect('hero', 'longbow', 'bandit-1')
    expect(r).toBe('pending')
    expect(win.shown.length).toBe(before)
    expect(table.events.undelivered().map((e) => e.text).join('\n')).toContain('The player aims Longbow at Bandit (H6).')
    await expect(table.playerEffect('hero', 'longbow', 'captain')).rejects.toThrow(/can’t see/)
    await expect(table.playerEffect('mira', 'longbow', 'bandit-1')).rejects.toThrow(/isn't your sheet/)
  })
})

describe('token pictures on the table', () => {
  it('only pictures of tokens the player can see reach the window', async () => {
    const art = table.view().art
    expect(Object.keys(art)).toContain('hero')
    expect(Object.keys(art)).not.toContain('ogre-brute')
    expect(Object.keys(art)).not.toContain('bandit-captain')
  })

  it('The player can dress his own token but not anyone else’s', async () => {
    await table.playerTokenArt('hero', { recipe: { kind: 'svg', shape: 'hexagon', color: '#224488', glyph: 'star', side: 'party' } })
    expect(table.scene!.tokens.find((t) => t.id === 'hero')?.art).toBe('look-hero')
    expect(await readFile(path.join(dir, 'tokens', 'look-hero.svg'), 'utf8')).toContain('<svg')
    await expect(table.playerTokenArt('bandit-1', { art: 'hero' })).rejects.toThrow(/your own tokens/)
    await expect(table.playerTokenArt('hero', { art: 'ogre-brute' })).rejects.toThrow(/a token you can see/)
    await table.playerTokenArt('hero', { art: 'bandit' })
    expect(table.scene!.tokens.find((t) => t.id === 'hero')?.art).toBe('bandit')
    // His character's look is kept on his sheet, so it follows him onto other maps.
    expect(table.sheets.find('hero')?.tokenLook).toBe('bandit')
  })

  it('The player chooses a companion’s look on her sheet, and every token linked to it wears it', async () => {
    await table.playerSheetLook('mira', { recipe: { kind: 'svg', shape: 'shield', color: '#336633', glyph: 'bow', initials: 'MI', side: 'party' } })
    expect(table.sheets.find('mira')?.tokenLook).toBe('look-mira')
    expect(table.scene!.tokens.find((t) => t.id === 'mira')?.art).toBe('look-mira')
    expect(table.view().scene!.tokens.find((t) => t.id === 'mira')?.art).toBe('look-mira')
    expect(Object.keys(table.view().art)).toContain('look-mira')
    expect(table.sheetsView().sheets.find((s) => s.id === 'mira')?.tokenArt).toMatchObject({ kind: 'svg', shape: 'shield' })
    expect(table.events.undelivered().map((e) => e.text).join('\n')).toMatch(/The player changed Mira's \(companion\) token look/)
    // Whatever picture the token file names, the sheet's look wins; a new linked token wears it too.
    await table.scenes.updateToken('mira', (x) => ({ ...x, art: 'bandit' }))
    expect(table.view().scene!.tokens.find((t) => t.id === 'mira')?.art).toBe('look-mira')
    await table.scenes.addToken({ ...table.scene!.tokens.find((t) => t.id === 'mira')!, id: 'mira-2', cell: 'A1', art: undefined })
    expect(table.view().scene!.tokens.find((t) => t.id === 'mira-2')?.art).toBe('look-mira')
    // Back to the plain disc: the token's own picture shows again.
    await table.playerSheetLook('mira', { art: null })
    expect(table.sheets.find('mira')?.tokenLook).toBeUndefined()
  })

  it('The player can’t choose the look of a sheet that isn’t his character or a companion', async () => {
    await expect(table.playerSheetLook('bandit-captain', { art: 'hero' })).rejects.toThrow(/your own character and your companions/)
    await expect(table.playerSheetLook('nobody', { art: 'hero' })).rejects.toThrow(/your own character and your companions/)
    await expect(table.playerSheetLook('mira', { art: 'ogre-brute' })).rejects.toThrow(/a token you can see/)
  })
})

// ------------------------------------------------------------------ the new tools through a real client

describe('token art, effect and fog tools', () => {
  let mcp: RunningMcpServer
  let client: Client
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
  beforeEach(async () => {
    const rules = await RulesLibrary.open(RULES_FIXTURE)
    mcp = await startMcpServer({ table: () => table, rules: () => rules, renderArt: async () => PNG, onActivity: () => undefined, onPromptHook: async () => null })
    client = new Client({ name: 't', version: '0' })
    await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url), { requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } } }))
  })
  afterEach(async () => {
    await client.close()
    await mcp.close()
  })
  const call = async (name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean; images: number }> => {
    const r = await client.callTool({ name, arguments: args })
    const c = r.content as { type: string; text?: string }[]
    return { text: c.filter((x) => x.type === 'text').map((x) => x.text).join('\n'), isError: !!r.isError, images: c.filter((x) => x.type === 'image').length }
  }

  it('make_svg_token for a library monster, with a preview', async () => {
    const r = await call('make_svg_token', { monster: 'Ogre', token: 'ogre' })
    expect(r.isError).toBe(false)
    expect(r.text).toMatch(/Saved token picture "monster-ogre".*Made for Ogre \(SRD, large giant\).*Ogre now uses it/)
    expect(r.images).toBe(1)
    const f = JSON.parse(await readFile(path.join(dir, 'tokens', 'monster-ogre.json'), 'utf8'))
    expect(f.art.glyph).toBe('club')
  })

  it('make_pixel_token refuses a bad grid', async () => {
    const r = await call('make_pixel_token', { id: 'blob', palette: { a: '#ff0000' }, grid: ['aaaaaaaa', 'aaaaaaa', 'aaaaaaaa', 'aaaaaaaa', 'aaaaaaaa', 'aaaaaaaa', 'aaaaaaaa', 'aaaaaaaa'] })
    expect(r.isError).toBe(true)
    expect(r.text).toMatch(/row 2 has 7 characters/)
  })

  it('a boss gets a sprite and a signature move of its own, out of sight until they are on the table', async () => {
    const parts = [{ oval: [100, 100, 60], fill: 'main' }, { limb: { through: [[60, 100], [20, 60], [10, 20]], from: 14, to: 3 }, both: true, under: true, move: { kind: 'wave' } }]
    expect((await call('make_creature_sprite', { id: 'b1', template: 'drawn', secret: true })).text).toMatch(/draw/)
    expect((await call('make_creature_sprite', { id: 'b1', template: 'drawn', secret: true, parts: [{ oval: [1, 2, 3], blob: [[1, 1], [2, 2], [3, 1]] }] })).text).toMatch(/one shape/)
    const made = await call('make_creature_sprite', { id: 'b1', template: 'drawn', secret: true, parts })
    expect([made.isError, made.images]).toEqual([false, 1])
    // changed without saying so again, it stays where it is
    expect((await call('make_creature_sprite', { id: 'b1', options: { ending: 'embers' } })).isError).toBe(false)
    expect(table.art.isAhead('b1')).toBe(true)
    expect(table.art.list().some((a) => a.id === 'b1')).toBe(false)
    expect((await readdir(path.join(dir, 'tokens')).catch(() => [])).filter((f) => f.startsWith('b1'))).toEqual([])

    // the guide's own example is a move that works
    const move = JSON.parse(/```json\n([\s\S]+?)```/.exec(await readFile('systems/shared/guide/boss-visuals.md', 'utf8'))![1])
    const saved = await call('make_move', { id: 'b1-m1', move, sprite: 'b1' })
    expect(saved.text).toMatch(/gm-secrets\/moves\/b1-m1\.json.*strikes at/)
    expect((await call('make_move', {})).text).toMatch(/b1-m1: Thorn Jaws/)
    expect((await call('make_move', { id: 'x', move: { ...move, pictures: {} } })).text).toMatch(/no picture "root"/)
    const cue = async (step: object): Promise<Extract<(typeof win.shown)[number], { kind: 'effect' }>> => {
      await play({ type: 'effect', preset: 'b1-m1', ...step } as Step)
      return win.shown.filter((c) => c.kind === 'effect').at(-1) as never
    }
    const hit = await cue({ from: 'bandit-1', to: 'Hero' })
    expect([hit.fx.drawn?.motion, hit.wait, hit.also?.map((x) => x.fx.recipe), !!hit.sound]).toEqual(['close', 450, ['drawn', 'bind'], true])
    expect(hit.acts?.find((x) => x.act === 'hit')?.at).toBeGreaterThan(450)
    const miss = await cue({ from: 'bandit-1', to: 'Hero', miss: true })
    expect([miss.fx.miss, miss.also?.map((x) => x.fx.recipe)]).toEqual([true, ['drawn']])

    // an entrance: the creature is there as the blow lands, and wears another sprite in the same way
    const arrive = { label: 'It rises', harm: false, pictures: { ring: [{ oval: [100, 100, 60] }] }, parts: [{ picture: 'ring', at: 'caster', motion: 'rise' }] }
    expect((await call('make_move', { id: 'b1-in', move: arrive, then: 'appears' })).isError).toBe(false)
    const steps = [{ type: 'effect', preset: 'b1-in', from: 'bandit-1' }, { type: 'reveal', token: 'bandit-1' }, { type: 'look', token: 'bandit-1', art: 'b1' }] as Step[]
    expect([strikesInto(steps[0], steps[1]), strikesInto(steps[0], steps[2]), strikesInto({ ...steps[0], preset: 'mark' } as Step, steps[1])]).toEqual(['blow', 'blow', undefined])
    await table.scenes.updateToken('bandit-1', (t) => ({ ...t, hidden: true }))
    await play(steps[0])
    const log = table.log.recent(1)[0].text
    expect(log).toBe('It rises.')
    for (const s of steps.slice(1)) await play(s)
    expect(table.scenes.findToken('bandit-1')).toMatchObject({ hidden: false, art: 'b1' })
  })

  it('add_token and update_token keep the look the player chose on a companion’s sheet', async () => {
    await table.playerSheetLook('mira', { art: 'hero' })
    const r = await call('add_token', { name: 'Mira', id: 'mira-b', cell: 'B14', sheet: 'mira', art: 'bandit' })
    expect(r.isError).toBe(false)
    expect(r.text).toMatch(/wears the look The player chose for Mira \("hero"\), not "bandit"/)
    expect(table.scene!.tokens.find((t) => t.id === 'mira-b')?.art).toBe('hero')
    const u = await call('update_token', { token: 'mira-b', art: 'bandit' })
    expect(u.text).toMatch(/keeps the look The player chose for Mira/)
    expect(table.scene!.tokens.find((t) => t.id === 'mira-b')?.art).toBe('hero')
  })

  it('add_token with a monster sets its size and picture', async () => {
    const r = await call('add_token', { name: 'Ghoul', cell: 'B14', monster: 'Ghoul' })
    expect(r.isError).toBe(false)
    // A Medium monster saves no picture file: the map gives it its automatic sprite (a hunched ghoul on a disc).
    expect(r.text).toMatch(/automatic sprite/)
    expect(table.scene!.tokens.find((t) => t.id === 'ghoul')).toMatchObject({ size: 'medium', kind: 'undead' })
    expect(table.scene!.tokens.find((t) => t.id === 'ghoul')?.art).toBeUndefined()
    const gv = table.view()
    expect(gv.art[gv.scene!.tokens.find((t) => t.id === 'ghoul')!.art!]).toMatchObject({ kind: 'creature', template: 'corpse', baseShape: 'disc' })
    const o = await call('add_token', { name: 'Big Ogre', cell: 'T10', monster: 'Ogre' })
    expect(o.text).toMatch(/sprite-ogre/)
    expect(table.scene!.tokens.find((t) => t.id === 'big-ogre')?.art).toBe('sprite-ogre')
    expect(table.scene!.tokens.find((t) => t.id === 'big-ogre')?.size).toBe('large')
  })

  it('play_effect, set_fog, reveal_area and set_door', async () => {
    expect((await call('play_effect', { preset: 'arrow', from: 'Mira', to: 'bandit-1' })).text).toMatch(/Played arrow \(projectile\)/)
    expect((await call('set_fog', {})).text).toMatch(/off/)
    expect((await call('set_fog', { enabled: true, light: 'bright' })).text).toMatch(/Fog of war is on/)
    expect((await call('reveal_area', { all: true })).text).toMatch(/squares now explored/)
    expect((await call('set_door', { cell: 'O5', side: 'w', locked: false })).text).toMatch(/unlocked/)
    expect((await call('set_door', { cell: 'N5', side: 'e' })).text).toMatch(/Opened the door at O5/)
  })
})
