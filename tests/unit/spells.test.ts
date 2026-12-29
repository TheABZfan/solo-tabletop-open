import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { runStep, checkStepFull, isMultiStep, runMultiStep, StepSchema, type Step } from '../../src/main/steps'
import { statusList } from '../../src/main/tableStatuses'
import type { Presenter } from '../../src/main/stage'
import type { StageCue } from '../../src/shared/stage'
import type { DiceThrow } from '../../src/shared/ipc'
import { findSpellEntry } from '../../src/shared/spellBook'
import { tempCampaign, SYSTEMS } from './helpers'

// Spells a party leans on, by the names a sheet may give them.
const PARTY_SPELLS = [
  'Prestidigitation', 'Shield', 'Expeditious Retreat', 'Magic Missile', 'Alarm', 'Burning Hands', 'Misty Step', 'Shatter', 'Mirror Image',
  'Haste', 'Protection from Energy', 'Dimension Door', 'Fire Bolt', 'Mage Hand', 'Message', 'Mage Armor', 'Feather Fall',
  'Detect Magic', 'Identify', 'Comprehend Languages', 'Find Familiar', 'Scorching Ray', 'Hold Person',
  'Levitate', 'Dispel Magic', 'Fireball', 'Counterspell', 'Sending', 'Wall of Fire', 'Arcane Eye', 'Scrying', 'Arcane Hand',
  'Chain Lightning', 'Tiny Hut', 'Glyph of Warding', 'Private Sanctum', 'Fly', 'Divine Smite', 'Bless', 'Healing Word',
  'Lesser Restoration', 'Prayer of Healing', 'Aid', 'Protection from Evil and Good', 'Command', 'Dimension Door (Cape of the Mountebank)'
]

describe('the spell book', () => {
  it('knows the spells a party leans on, by the names on their sheets', () => {
    const missing = PARTY_SPELLS.filter((n) => !findSpellEntry(n))
    expect(missing).toEqual([])
    expect(findSpellEntry('Arcane Hand')!.creation).toBe('arcane-hand')
    // The Summoner's cantrip under the name it had before.
    expect(findSpellEntry('Rift Shard')!.name).toBe('Rift Bolt')
    expect(findSpellEntry('Misty Step')!.teleport!.style).toBe('mist')
    expect(findSpellEntry('Dimension Door (Cape of the Mountebank)')!.teleport!.style).toBe('smoke')
  })
})

// ------------------------------------------------------------------ on the table

let cleanup: () => Promise<void>
let table: Table
let shown: StageCue[]

const play = async (step: Step): Promise<string> => {
  const s = StepSchema.parse(step)
  await checkStepFull(table, s)
  if (isMultiStep(s)) return table.stage.section(() => runMultiStep(table, s))
  return table.stage.single((id) => runStep(table, s, id))
}
const tok = (id: string) => table.scene!.tokens.find((t) => t.id === id)
const logTexts = () => table.log.recent(60).map((l) => l.text)

beforeEach(async () => {
  let dir: string
  ;({ dir, cleanup } = await tempCampaign())
  shown = []
  let t: Table | null = null
  const presenter: Presenter = {
    visible: () => true,
    show: (cue) => {
      shown.push(cue)
      setTimeout(() => t?.stage.ack(cue.id), 2)
    }
  }
  table = await Table.open(dir, { rng: seededRng(11), systemsDir: SYSTEMS, stage: { presenter, gapMs: 0 } })
  t = table
  table.on('throw', (x: DiceThrow) => x.cueId && setTimeout(() => table.stage.ack(x.cueId!), 2))
})

afterEach(async () => {
  await table.close()
  await cleanup()
})

describe('teleports', () => {
  it('a misty step puts the token on the square at once, with a teleport cue and no move', async () => {
    const r = await play({ type: 'cast_spell', spell: 'Misty Step', caster: 'Mira', at: 'K14' } as Step)
    expect(tok('mira')!.cell).toBe('K14')
    expect(r).toMatch(/Mira/)
    const tp = shown.find((c) => c.kind === 'teleport')
    expect(tp).toMatchObject({ kind: 'teleport', tokenId: 'mira', style: 'mist' })
    expect(shown.some((c) => c.kind === 'move')).toBe(false)
    expect(logTexts().some((l) => /mist/.test(l))).toBe(true)
  })

  it('refuses a taken square or one out of range', async () => {
    await expect(play({ type: 'teleport', token: 'Mira', to: 'J10', style: 'mist' } as Step)).rejects.toThrow()
    await expect(play({ type: 'teleport', token: 'Mira', to: 'X15', style: 'mist', feet: 30 } as Step)).rejects.toThrow(/ft|range|far/i)
  })

  it('Dimension Door takes a willing creature beside the caster along', async () => {
    await play({ type: 'cast_spell', spell: 'Dimension Door', caster: 'Mira', at: 'E12', with: 'Hero', spend: false } as Step)
    expect(tok('mira')!.cell).toBe('E12')
    const hero = tok('hero')!.cell
    expect(hero).not.toBe('J10')
    const tp = shown.find((c) => c.kind === 'teleport')! as Extract<StageCue, { kind: 'teleport' }>
    expect(tp.style).toBe('door')
    expect(tp.carry?.[0].tokenId).toBe('hero')
  })
})

describe('attack spells roll first', () => {
  it('a Fire Bolt that misses is rolled, then shown missing', async () => {
    await table.scenes.updateToken('bandit-1', (t) => ({ ...t, ac: 40 }))
    const r = await play({ type: 'cast_spell', spell: 'Fire Bolt', caster: 'Mira', target: 'Bandit', attack_bonus: 5 } as Step)
    expect(r).toMatch(/vs AC 40: (a miss|a natural 1, a miss|a critical hit)/)
    const kinds = shown.map((c) => c.kind)
    const fx = shown.find((c) => c.kind === 'effect')! as Extract<StageCue, { kind: 'effect' }>
    if (!/critical/.test(r)) expect(fx.fx.miss).toBe(true)
    // The roll's line comes before the animation's.
    const lines = logTexts()
    const iRoll = lines.findIndex((l) => /Mira: Fire Bolt at Bandit/.test(l))
    const iFx = lines.findIndex((l) => /fire bolt/i.test(l) && !/Mira: Fire Bolt at/.test(l))
    expect(iRoll).toBeGreaterThanOrEqual(0)
    expect(iFx).toBeGreaterThan(iRoll)
    expect(kinds).toContain('effect')
  })

  it('a hit is shown as a hit; an unknown AC is refused before anything plays', async () => {
    await table.scenes.updateToken('bandit-1', (t) => ({ ...t, ac: 0 }))
    const r = await play({ type: 'cast_spell', spell: 'Fire Bolt', caster: 'Mira', target: 'Bandit', attack_bonus: 5 } as Step)
    expect(r).toMatch(/a (hit|critical hit|natural 1)/)
    await expect(play({ type: 'cast_spell', spell: 'Fire Bolt', caster: 'Mira', target: 'Ogre', attack_bonus: 5 } as Step)).rejects.toThrow(/AC/)
  })
})

describe('lasting looks', () => {
  it('Haste shows on the token while it lasts', async () => {
    await play({ type: 'cast_spell', spell: 'Haste', caster: 'Mira', target: 'Hero', spend: false } as Step)
    const v = table.view().scene!.tokens.find((t) => t.id === 'hero')!
    expect(v.looks).toContain('haste')
    const st = statusList(table).find((s) => s.look === 'haste')!
    await play({ type: 'end_status', id: st.id } as Step)
    expect(table.view().scene!.tokens.find((t) => t.id === 'hero')!.looks ?? []).not.toContain('haste')
  })

  it('Mirror Image counts its duplicates down', async () => {
    await play({ type: 'cast_spell', spell: 'Mirror Image', caster: 'Mira', spend: false } as Step)
    expect(table.view().scene!.tokens.find((t) => t.id === 'mira')!.looks).toContain('mirror:3')
    await play({ type: 'spell_action', token: 'Mira', action: 'pop_image' } as Step)
    expect(table.view().scene!.tokens.find((t) => t.id === 'mira')!.looks).toContain('mirror:2')
  })
})

describe("Arcane Hand", () => {
  it('appears as a lasting token, punches after its roll, grasps, and fades when the spell ends', async () => {
    await play({ type: 'cast_spell', spell: "Arcane Hand", caster: 'Mira', at: 'H8', spend: false } as Step)
    const hand = table.scene!.tokens.find((t) => t.spell?.kind === 'arcane-hand')!
    expect(hand.name).toBe("Arcane Hand")
    expect(hand.ac).toBe(20)
    expect(shown.some((c) => c.kind === 'creation' && c.action === 'appear')).toBe(true)
    const st = statusList(table).find((s) => s.creation === hand.id)!
    expect(st.concentration).toBe(true)

    await table.scenes.updateToken('bandit-1', (t) => ({ ...t, ac: 40 }))
    const fist = await play({ type: 'spell_action', token: hand.id, action: 'fist', target: 'Bandit', attack_bonus: 5 } as Step)
    expect(fist).toMatch(/vs AC 40.*: a (hit \(roll|miss|critical|natural)/)
    expect(shown.some((c) => c.kind === 'creation' && c.action === 'fist')).toBe(true)

    const grasp = await play({ type: 'spell_action', token: hand.id, action: 'grasp', target: 'Bandit', saved: false } as Step)
    expect(grasp).toMatch(/Grappled|grasp/i)
    expect(tok('bandit-1')!.conditions).toContain('Grappled')
    expect(tok(hand.id)!.spell?.holding).toBe('bandit-1')

    await play({ type: 'end_status', id: st.id } as Step)
    expect(tok(hand.id)).toBeUndefined()
    expect(tok('bandit-1')!.conditions).not.toContain('Grappled')
  })
})

describe("The player's own attacks and spells", () => {
  it('an aimed attack waits for his roll, then shows the hit or the miss', async () => {
    const { playerSheetAction } = await import('../../src/main/sheetActions')
    await table.scenes.updateToken('bandit-1', (t) => ({ ...t, ac: 40 }))
    const r = await table.playerEffect('hero', 'longbow', 'bandit-1')
    expect(r).toBe('pending')
    expect(shown.some((c) => c.kind === 'effect')).toBe(false)
    const out = await playerSheetAction(table, 'hero', { type: 'roll', what: { kind: 'attack', id: 'longbow' } })
    expect(out.ok).toBe(true)
    const deadline = Date.now() + 9000
    while (!shown.some((c) => c.kind === 'effect') && Date.now() < deadline) await new Promise((res) => setTimeout(res, 50))
    const fx = shown.find((c) => c.kind === 'effect') as Extract<StageCue, { kind: 'effect' }>
    expect(fx).toBeTruthy()
    const nat20 = (table.view().rolls.at(-1)?.terms ?? []).some((t) => t.dice.some((d) => d.sides === 20 && d.kept && d.value === 20))
    if (!nat20) expect(fx.fx.miss).toBe(true)
    // let the playback finish writing its log lines before the temp campaign is removed
    while (table.stage.running && Date.now() < deadline) await new Promise((res) => setTimeout(res, 50))
    await new Promise((res) => setTimeout(res, 300))
  }, 15000)

  it('a spell on himself plays at once with its lasting look', async () => {
    await table.sheets.update('hero', (s) => ({ ...s, spells: [...s.spells, { ...s.spells[0], id: 'mirror-image', name: 'Mirror Image' }] }))
    await table.playerEffect('hero', 'mirror-image', 'self')
    expect(table.view().scene!.tokens.find((t) => t.id === 'hero')!.looks).toContain('mirror:3')
  })
})

describe('the parts of one spell', () => {
  it('follow each other without a pause; only the last leaves one', async () => {
    await play({ type: 'cast_spell', spell: 'Bless', caster: 'Mira', targets: ['Mira', 'Hero'], spend: false } as unknown as Step)
    const joins = shown.filter((c) => c.kind === 'effect').map((c) => (c as { join?: string }).join)
    expect(joins.length).toBeGreaterThan(1)
    expect(joins).toEqual(joins.map((_, i) => (i < joins.length - 1 ? 'fade' : undefined)))
  })
})
