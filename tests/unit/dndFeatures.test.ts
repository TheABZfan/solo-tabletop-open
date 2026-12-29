import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { checkStepFull, isMultiStep, runMultiStep, runStep, StepSchema, type Step } from '../../src/main/steps'
import { statusList } from '../../src/main/tableStatuses'
import type { Presenter } from '../../src/main/stage'
import type { StageCue } from '../../src/shared/stage'
import type { DiceThrow } from '../../src/shared/ipc'
import { DND_FEATURES, ownFeature } from '../../src/shared/dndFeatures'
import { findSpellEntry, SPELLS } from '../../src/shared/spellBook'
import { enlargedScale, parseLook } from '../../src/shared/looks'
import { AURA_PRESETS } from '../../src/shared/auras'
import { EffectParamsSchema, PRESETS, formMs } from '../../src/shared/effects'
import { tempCampaign, SYSTEMS } from './helpers'

describe('class features: the entries', () => {
  it('every part is a valid animation, every look, preset and aura exists, and ids are unique (and 2 more)', () => {
    // every part is a valid animation, every look, preset and aura exists, and ids are unique
    {
      const bad: string[] = []
      const ids = new Set<string>()
      for (const e of DND_FEATURES) {
        if (ids.has(e.id)) bad.push(`${e.id}: duplicate id`)
        ids.add(e.id)
        if (SPELLS.some((s) => s.id === e.id)) bad.push(`${e.id}: a spell has this id`)
        if (!e.feature?.class) bad.push(`${e.id}: no class`)
        if (!e.parts.length && !e.teleport) bad.push(`${e.id}: nothing to show`)
        for (const p of [...e.parts, ...(e.again ?? [])]) {
          const { preset, from: _f, at: _a, each: _e, when: _w, sound: _s, hitSound: _h, travel: _t, label: _l, ...fx } = p
          if (preset && !PRESETS[preset]) bad.push(`${e.id}: preset ${preset}`)
          const r = EffectParamsSchema.strict().safeParse(fx)
          if (!r.success) bad.push(`${e.id}: ${r.error.issues.map((i) => i.path.join('.') + ' ' + i.message).join(', ')}`)
          if (!preset && !p.recipe) bad.push(`${e.id}: a part with no recipe`)
        }
        if (e.look && !parseLook(e.look.look)) bad.push(`${e.id}: look ${e.look.look}`)
        if (e.aura && !AURA_PRESETS[e.aura.preset]) bad.push(`${e.id}: aura ${e.aura.preset}`)
        if (e.look?.onFail && !e.save) bad.push(`${e.id}: onFail look with no save`)
        if (e.push?.on === 'failed' && !e.save) bad.push(`${e.id}: push on a failed save with no save`)
      }
      expect(bad).toEqual([])
    }

    // finds features by their names and aliases; a spell of the same name wins
    {
      expect(findSpellEntry('Action Surge')!.id).toBe('action-surge')
      expect(findSpellEntry('Rage', 'dnd5e')!.id).toBe('dnd-rage')
      expect(findSpellEntry('Rage', 'pf2e')!.system).toBe('pf2e')
      expect(findSpellEntry('Cunning Strike: Poison')!.id).toBe('cunning-strike-poison')
      expect(findSpellEntry('Sneak Attack', 'dnd5e')!.id).toBe('dnd-sneak-attack')
      // Slow is a spell first; the weapon mastery goes by "Slow Mastery".
      expect(findSpellEntry('Slow')!.feature).toBeUndefined()
      expect(findSpellEntry('Slow Mastery')!.id).toBe('mastery-slow')
      const classes = new Set(DND_FEATURES.map((e) => e.feature!.class))
      for (const c of ['Barbarian', 'Fighter', 'Monk', 'Rogue']) expect(classes.has(c), c).toBe(true)
    }

    // an enlarged look grows the token to that many squares
    expect(enlargedScale(['enlarged:2'], 1)).toBe(2)
    expect(enlargedScale(['enlarged:3'], 2)).toBe(1.5)
    expect(enlargedScale(['haste'], 1)).toBe(1)
    expect(formMs('onslaught')).toBeGreaterThan(1000)
  })
})

// ------------------------------------------------------------------ on the table

let cleanup: () => Promise<void>
let table: Table
let shown: StageCue[]

const play = async (step: Record<string, unknown>): Promise<string> => {
  const s = StepSchema.parse({ type: 'cast_spell', ...step }) as Step
  await checkStepFull(table, s)
  if (isMultiStep(s)) return table.stage.section(() => runMultiStep(table, s))
  return table.stage.single((id) => runStep(table, s, id))
}
const tok = (id: string) => table.scene!.tokens.find((t) => t.id === id)!
const looksOf = (id: string) => table.view().scene!.tokens.find((t) => t.id === id)!.looks ?? []
const effects = () => shown.filter((c): c is Extract<StageCue, { kind: 'effect' }> => c.kind === 'effect').map((c) => c.fx)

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

describe('class features on the table', () => {
  it('Rage: "uses", the red roar, and the raging look until it ends', async () => {
    const r = await play({ spell: 'Rage', caster: 'Mira' })
    expect(r).toMatch(/^Mira uses Rage\./)
    expect(effects()[0].recipe).toBe('martial')
    expect(looksOf('mira')).toContain('raging')

    // another class's sheet leaves it as it is
    const rage = findSpellEntry('Rage', 'dnd5e')!
    expect(ownFeature(rage, [{ id: 'sorcerer', name: 'Sorcerer', level: 3 }])).toBe(rage)
  })

  it('Bond Dice tie the Summoner to whom they heal, as big as it is; healing the Summoner, the cord stays round them', async () => {
    tok('bandit-1').size = 'large'
    await play({ spell: 'Bond Dice', caster: 'Mira', target: 'bandit-1' })
    await play({ spell: 'Bond Dice', caster: 'Mira', target: 'Mira' })
    const [eidolon, own] = effects()
    expect(eidolon).toMatchObject({ form: 'tether', radius: 1 })
    expect(eidolon.to).not.toEqual(eidolon.from)
    expect(own).toMatchObject({ form: 'tether', radius: 0.5 })
    expect(own.to).toEqual(own.from)
  })

  it('Stunning Strike: a failed Con save leaves the creature stunned', async () => {
    await play({ spell: 'Stunning Strike', caster: 'Mira', target: 'bandit-1', save_dc: 40, save_bonus: 0 })
    expect(looksOf('bandit-1')).toContain('stunned')
    expect(statusList(table).some((s) => s.name === 'Stunning Strike' && (s.conditions ?? []).includes('Stunned'))).toBe(true)
  })

  it('a saved Stunning Strike leaves nothing', async () => {
    await play({ spell: 'Stunning Strike', caster: 'Mira', target: 'bandit-1', save_dc: 1, save_bonus: 5 })
    expect(looksOf('bandit-1')).not.toContain('stunned')
  })

})

describe('class features on the table: Cleric, Paladin, Ranger, Druid', () => {
  it('Turn Undead: a failed Wis save leaves the creature turned (Frightened)', async () => {
    const r = await play({ spell: 'Turn Undead', caster: 'Mira', targets: ['bandit-1'], save_dc: 40, save_bonus: 0 })
    expect(r).toMatch(/^Mira uses Turn Undead\./)
    expect(looksOf('bandit-1').some((l) => l.startsWith('frightened'))).toBe(true)
  })

  it('Turn Undead rolls every save before its light, which catches only those who failed', async () => {
    await play({ spell: 'Turn Undead', caster: 'Mira', targets: ['bandit-1', 'bandit-2'], saved: [false, true] })
    expect(effects().map((e) => e.form)).toEqual(['turning'])
    expect(effects()[0].points).toHaveLength(1)
  })

  it('Aura of Protection reaches the first friend named as well as the rest', async () => {
    await play({ spell: 'Aura of Protection', caster: 'Mira', targets: ['bandit-1', 'bandit-2'] })
    expect(effects()[0].points).toHaveLength(2)
  })

  it('Wild Shape: the druid wears the beast, at its size, and a new form replaces the old', async () => {
    await play({ spell: 'Wild Shape', caster: 'Mira', beast: 'Brown Bear' })
    expect(statusList(table).map((s) => s.name)).toContain('Wild Shape (Brown Bear)')
    expect(looksOf('mira')).toContain('wildshape:2')
    const v = table.view()
    const art = v.art[v.scene!.tokens.find((t) => t.id === 'mira')!.art!]
    expect(art.kind).toBe('creature')
    expect((art as { template: string }).template).toBe('animal')
    expect(enlargedScale(['wildshape:2'], 1)).toBe(2)
    expect(enlargedScale(['wildshape:0'], 1)).toBe(0.5)
    await play({ spell: 'Wild Shape', caster: 'Mira', beast: 'Cat' })
    const names = statusList(table).map((s) => s.name)
    expect(names).toContain('Wild Shape (Cat)')
    expect(names).not.toContain('Wild Shape (Brown Bear)')
    expect(looksOf('mira')).toContain('wildshape:0')
  })

  it("a paladin's auras stay on after the activation, with no end, and move with the token", async () => {
    await play({ spell: 'Aura of Protection', caster: 'Mira' })
    await play({ spell: 'Aura of Courage', caster: 'Mira' })
    const at = () => (table.view().scene!.auras ?? []).filter((a) => a.token === 'mira').map((a) => `${a.name}@${a.x},${a.y}`)
    const before = at()
    expect(before.length).toBe(2)
    expect(table.scenes.current!.auras!.filter((a) => a.token === 'mira').map((a) => (a as unknown as { rounds?: number; endsRound?: number }).rounds ?? (a as unknown as { endsRound?: number }).endsRound)).toEqual([undefined, undefined])
    await table.stage.single((id) => runStep(table, StepSchema.parse({ type: 'move', token: 'mira', to: 'K11' }) as Step, id))
    const after = at()
    expect(after.length).toBe(2)
    expect(after).not.toEqual(before)
  })
})

describe('class features on the table: Wizard, Sorcerer, Warlock, Bard', () => {
  it('Metamagic flourishes on the sorcerer; Dragon Wings leave wings', async () => {
    await play({ spell: 'Quickened Spell', caster: 'Mira' })
    expect(effects()[0].form).toBe('meta')
    await play({ spell: 'Dragon Wings', caster: 'Mira' })
    expect(looksOf('mira').some((l) => l.startsWith('wings'))).toBe(true)
  })
})

describe('class features: the Summoner and the companion sprites', () => {
  it('Brass Hound, the cannons, the Flame Spirit and eidolons wear their own sprites by name', async () => {
    const { autoRecipe } = await import('../../src/shared/spriteRules')
    const kind = (name: string) => {
      const r = autoRecipe({ name })
      return `${r.template}:${String(r.options?.kind ?? '')}`
    }
    expect(kind('Brass Hound')).toBe('artifice:brass-hound')
    expect(kind('Little Cannon (Flame)')).toBe('artifice:flame-cannon')
    expect(kind('Bolt Cannon')).toBe('artifice:bolt-cannon')
    expect(kind('Ward Cannon')).toBe('artifice:protector')
    expect(kind('Flame Spirit')).toBe('artifice:flame-spirit')
    expect(kind('Vesper the Eidolon')).toBe('artifice:spirit')
    const { creatureSvg } = await import('../../src/shared/creatureArt')
    for (const k of ['brass-hound', 'flame-cannon', 'bolt-cannon', 'protector', 'flame-spirit', 'spirit']) expect(creatureSvg({ template: 'artifice', options: { kind: k } }, { base: true })).toMatch(/^<svg/)
  })

})

describe("The player's sheet features", () => {
  it('a feature plays its own entry; a set of choices offers its options (only those the text names)', async () => {
    const { featurePlays, ridersFor, masteryOf } = await import('../../src/shared/featureOptions')
    expect(featurePlays({ name: 'Action Surge' }).map((e) => e.id)).toEqual(['action-surge'])
    expect(featurePlays({ name: 'Cunning Strike' }).map((e) => e.id)).toEqual(['cunning-strike-poison', 'cunning-strike-trip', 'cunning-strike-withdraw'])
    expect(featurePlays({ name: 'Savage Attacker' })).toEqual([])
    expect(masteryOf({ notes: 'Finesse, Light. Mastery: Vex (on a hit...)' })!.id).toBe('mastery-vex')
    const feats = [{ name: 'Sneak Attack' }, { name: 'Cunning Strike' }, { name: 'Weapon Mastery' }, { name: 'Steady Aim' }, { name: 'Evasion' }]
    const onHit = ridersFor(feats, { notes: 'Mastery: Vex' }, 'hit').map((e) => e.name)
    expect(onHit[0]).toBe('Sneak Attack')
    expect(onHit).toEqual(expect.arrayContaining(['Vex Mastery', 'Poison', 'Trip', 'Withdraw']))
    expect(onHit).not.toContain('Steady Aim')
    expect(ridersFor(feats, { notes: 'Mastery: Graze' }, 'miss').map((e) => e.name)).toEqual(['Graze Mastery'])
  })

  it('The player plays a feature from the sheet, and the hit offers what rides on it', async () => {
    const { playerSheetAction } = await import('../../src/main/sheetActions')
    await table.sheets.update('hero', (s) => ({ ...s, features: [...s.features, { id: 'action-surge', name: 'Action Surge' }, { id: 'sneak-attack', name: 'Sneak Attack' }] }))
    await table.playerEffect('hero', 'Action Surge', 'self')
    expect(effects().some((f) => f.recipe === 'feature' && f.form === 'onslaught')).toBe(true)
    await expect(table.playerEffect('hero', 'Rage', 'self')).rejects.toThrow(/no effect/)
    // A hit with the scimitar (AC 0): what rides on a hit is offered.
    const offers: { options: string[]; target: string; outcome: string }[] = []
    table.on('riders', (o) => offers.push(o))
    await table.scenes.updateToken('bandit-1', (t) => ({ ...t, ac: 0 }))
    expect(await table.playerEffect('hero', 'scimitar', 'bandit-1')).toBe('pending')
    await playerSheetAction(table, 'hero', { type: 'roll', what: { kind: 'attack', id: 'scimitar' } })
    const deadline = Date.now() + 9000
    while (!offers.length && Date.now() < deadline) await new Promise((res) => setTimeout(res, 50))
    const nat1 = (table.view().rolls.at(-1)?.terms ?? []).some((t) => t.dice.some((d) => d.sides === 20 && d.kept && d.value === 1))
    expect(offers[0].outcome).toBe(nat1 ? 'miss' : 'hit')
    if (!nat1) expect(offers[0].options).toEqual(expect.arrayContaining(['Sneak Attack']))
    expect(offers[0].target).toBe('bandit-1')
    while (table.stage.running && Date.now() < deadline) await new Promise((res) => setTimeout(res, 50))
    await new Promise((res) => setTimeout(res, 300))
  }, 15000)
})
