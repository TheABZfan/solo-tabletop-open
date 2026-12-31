import { playerSheetAction } from '../../src/main/sheetActions'
import { afterEach, describe, expect, it } from 'vitest'
import { mkdtemp, mkdir, readFile, rm, writeFile, cp } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { composeBrief, createCampaign, loadSystems, systemRulesDir } from '../../src/main/campaign'
import { RulesLibrary } from '../../src/main/rules'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { gateByFamily } from '../../src/main/mcpTools'
import { combatView } from '../../src/shared/combat'
import { registerPf2eTools } from '../../src/main/mcpPf2eTools'
import { browseLine } from '../../src/main/mcpExtraTools'
import { SheetSchema, SystemSheetSchema, makeCalc, type Sheet } from '../../src/shared/sheet'
import { rest } from '../../src/shared/sheetOps'
import { actionsAtTurnStart, degreeOfSuccess, endOfTurnTick, toolAllowed } from '../../src/shared/gameSystems'
import { adjustCreature, creatureSheet, parseCreature } from '../../src/shared/pf2eCreature'
import { pf2eFacetsOf, pf2eLevel } from '../../src/shared/rulesFacets'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { SYSTEMS } from './helpers'

const PF2E = path.join(SYSTEMS, 'pf2e-remaster')
let tmp: string | null = null
afterEach(async () => {
  if (tmp) await rm(tmp, { recursive: true, force: true })
  tmp = null
})

async function readJson(p: string): Promise<Record<string, unknown>> {
  return JSON.parse(await readFile(p, 'utf8')) as Record<string, unknown>
}

/** A made-up creature in the library's text format (not from any book). */
const MUD_IMP = `# Mud Imp

**Creature 2**  
Traits: small, fiend, earth  
Source: XX p. 9-9 · Monsters / Imp

Perception +8; darkvision

Languages Common

Skills Acrobatics +7, Stealth +9, Swamp Lore +6

Str +1, Dex +4, Con +2, Int –1, Wis +2, Cha +0

Items crude spear

AC 18; Fort +8, Ref +11, Will +6

HP 28; Weaknesses water 3

Slither Away [reaction] Trigger A creature hits the mud imp with a melee Strike;

Effect The imp Steps.

Speed 20 feet, burrow 10 feet

Melee [one-action] claw +10 (agile, finesse), Damage 1d6+3 slashing plus 1 persistent acid

Ranged [one-action] mud ball +10 (range 30 feet), Damage 1d4+2 bludgeoning

Divine Innate Spells DC 18; 1st grease (at will)

Muck Spray [two-actions] The imp spits mud in a 15-foot cone. Each creature there attempts a DC 18 Reflex save or is clumsy 1 for 1 round.

THE MUD IMPS OF THE BOGLAND
`

async function makePf2eLibrary(root: string): Promise<string> {
  const lib = path.join(root, 'Rules', 'pf2e')
  await mkdir(path.join(lib, 'index'), { recursive: true })
  await mkdir(path.join(lib, 'text', 'XX', 'creature'), { recursive: true })
  await mkdir(path.join(lib, 'tools'), { recursive: true })
  await writeFile(path.join(lib, 'GM-INSTRUCTIONS.md'), '# 2e library\n\n- Remaster first.\n')
  const rows = [
    { name: 'Mud Imp', kind: 'creature', book: 'XX', locator: 'page', pdfPage: 9, pdfPages: '9-9', level: '2', rarity: 'common', traits: ['small', 'fiend', 'earth'], path: 'text/XX/creature/mud-imp.md', summary: 'A small fiend.' },
    { name: 'Old Imp', kind: 'creature', book: 'OLD', locator: 'page', pdfPage: 1, level: '2', rarity: 'common', traits: ['fiend'], legacy: true, summary: 'Legacy imp.' },
    { name: 'Spark', kind: 'spell', book: 'XX', locator: 'page', pdfPage: 3, level: '1', rarity: 'common', traits: ['fire', 'cantrip'], traditions: ['arcane', 'primal'], actions: '[two-actions]', summary: 'A spark.' },
    { name: 'Quick Hands', kind: 'feat', book: 'XX', locator: 'page', pdfPage: 4, level: '1', rarity: 'common', featType: ['general', 'skill'], summary: 'A skill feat.' },
    { name: 'Sure Shot', kind: 'feat', book: 'XX', locator: 'page', pdfPage: 5, level: '4', rarity: 'uncommon', featType: ['ranger'], summary: 'A ranger feat.' },
    { name: 'Rat', kind: 'creature', book: 'XX', locator: 'page', pdfPage: 6, level: '–1', rarity: 'common', traits: ['tiny', 'animal'], summary: 'A rat.' }
  ]
  await writeFile(path.join(lib, 'index', 'entries.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n')
  await writeFile(path.join(lib, 'text', 'XX', 'creature', 'mud-imp.md'), MUD_IMP)
  await writeFile(path.join(lib, 'tools', 'books.json'), JSON.stringify({ XX: { title: 'Test book' }, MC2: { title: 'Monster Core 2' } }))
  await writeFile(path.join(lib, 'tools', 'rules.js'), "console.log('PAGE ' + process.argv.slice(2).join(' '))\n")
  return lib
}

describe('2e rules core', () => {
  it('degrees of success, with natural 20 and 1 stepping one degree (and 3 more)', () => {
    // degrees of success, with natural 20 and 1 stepping one degree
    expect(degreeOfSuccess(30, 20)).toBe('critical success')
    expect(degreeOfSuccess(20, 20)).toBe('success')
    expect(degreeOfSuccess(19, 20)).toBe('failure')
    expect(degreeOfSuccess(10, 20)).toBe('critical failure')
    expect(degreeOfSuccess(19, 20, 20)).toBe('success')
    expect(degreeOfSuccess(25, 20, 1)).toBe('failure')

    // turn start: three actions, slowed and stunned take some, quickened adds one
    {
      expect(actionsAtTurnStart([]).actions).toBe(3)
      expect(actionsAtTurnStart(['Slowed 1']).actions).toBe(2)
      expect(actionsAtTurnStart(['Quickened']).actions).toBe(4)
      const st = actionsAtTurnStart(['Stunned 2'])
      expect(st.actions).toBe(1)
      expect(st.conditions).not.toContain('Stunned 2')
    }

    // end of turn: frightened drops by one and persistent damage is reminded
    {
      const r = endOfTurnTick(['Frightened 2', 'Persistent Damage'], { Frightened: -1 })
      expect(r.conditions).toContain('Frightened 1')
      expect(r.reminders.join(' ')).toMatch(/flat check/i)
      expect(endOfTurnTick(['Frightened 1'], { Frightened: -1 }).conditions).toEqual([])
    }

    // 5e-only tools are left out of 2e campaigns, and only there
    {
      expect(toolAllowed('pf2e', 'draw_encounter')).toBe(true)
      expect(toolAllowed('pf2e', 'draw_magic_items')).toBe(false)
      expect(toolAllowed('pf2e', 'level_up')).toBe(false)
      expect(toolAllowed('pf2e', 'roll_dice')).toBe(true)
      expect(toolAllowed('dnd5e', 'draw_encounter')).toBe(true)
      const names: string[] = []
      const fake = { registerTool: (n: string) => names.push(n), other: 1 } as unknown as McpServer
      const gated = gateByFamily(fake, 'pf2e')
      gated.registerTool('draw_magic_items' as never, {} as never, (() => undefined) as never)
      gated.registerTool('roll_dice' as never, {} as never, (() => undefined) as never)
      expect(names).toEqual(['roll_dice'])
      expect(gateByFamily(fake, 'dnd5e')).toBe(fake)
    }
  })
})

describe('the 2e game system', () => {
  it('loads with its family, library folder and layered brief', async () => {
    const sys = (await loadSystems(SYSTEMS)).find((s) => s.id === 'pf2e-remaster')!
    expect(sys.family).toBe('pf2e')
    expect(sys.rulesFolder).toBe('pf2e')
    expect(systemRulesDir(sys, '/r')).toBe(path.join('/r', 'pf2e'))
    tmp = await mkdtemp(path.join(os.tmpdir(), 'pf2e-'))
    const lib = await makePf2eLibrary(tmp)
    const brief = await composeBrief(sys, path.dirname(lib))
    expect(brief).toMatch(/^<!-- solo-tabletop:gm-brief begin system=pf2e-remaster version=\d+/)
    expect(brief).not.toContain('{{')
    expect(brief).toContain(path.resolve(lib))
    expect(brief).toContain('Remaster first.')
    expect(brief).toContain('### Three actions and degrees of success')
    expect(brief).toContain('### Pacing')
  })

  it('its sheet layout parses and the starter sheets work out right', async () => {
    const sys = SystemSheetSchema.parse(await readJson(path.join(PF2E, 'sheet.schema.json')))
    expect(sys.family).toBe('pf2e')
    for (const id of ['hero', 'mira', 'bandit-captain']) SheetSchema.parse(await readJson(path.join(PF2E, 'template', 'sheets', `${id}.json`)))
    SheetSchema.parse(await readJson(path.join(PF2E, 'template-blank', 'sheets', 'pc.json')))
    const hero = SheetSchema.parse(await readJson(path.join(PF2E, 'template', 'sheets', 'hero.json')))
    const c = makeCalc(hero, sys)
    expect(c.num('ac')).toBe(18)
    expect(c.num('perception')).toBe(7)
    expect(c.num('fort')).toBe(7)
    expect(c.num('ref')).toBe(9)
    expect(c.num('will')).toBe(5)
    expect(c.num('class_dc')).toBe(17)
    expect(c.num('skill_stealth')).toBe(7)
    expect(c.num('skill_arcana')).toBe(0)
    expect(c.num('dex') + c.num('martial')).toBe(7)
    expect(c.problems).toEqual([])
    const mira = SheetSchema.parse(await readJson(path.join(PF2E, 'template', 'sheets', 'mira.json')))
    const m = makeCalc(mira, sys)
    expect(m.num('spell_dc')).toBe(17)
    expect(m.num('will')).toBe(9)
  })

  it('rests: refocus gives one Focus Point, a night heals Con × level, daily preparation refills slots', async () => {
    const sys = SystemSheetSchema.parse(await readJson(path.join(PF2E, 'sheet.schema.json')))
    let mira = SheetSchema.parse(await readJson(path.join(PF2E, 'template', 'sheets', 'mira.json'))) as unknown as Sheet
    mira = { ...mira, hp: { ...mira.hp, current: 5 }, conditions: ['Drained 2', 'Fatigued'], resources: mira.resources.map((r) => ({ ...r, current: 0 })) }
    const night = rest(mira, sys, 'night')
    expect(night.sheet.hp.current).toBe(6)
    expect(night.sheet.conditions).toEqual(['Drained 1'])
    const focus = rest(night.sheet, sys, 'refocus')
    expect(focus.sheet.resources.find((r) => r.kind === 'focus')!.current).toBe(1)
    expect(focus.sheet.resources.find((r) => r.id === 'slots-1')!.current).toBe(0)
    const daily = rest(focus.sheet, sys, 'daily')
    expect(daily.sheet.resources.find((r) => r.id === 'slots-1')!.current).toBe(2)
    expect(daily.text).toMatch(/Rank 1 spell slots/)
  })

  it('a new 2e campaign uses 5-10-5 diagonals and the 2e brief', async () => {
    tmp = await mkdtemp(path.join(os.tmpdir(), 'pf2e-'))
    const systems = await loadSystems(SYSTEMS)
    for (const templateId of ['starter', 'blank']) {
      const dir = path.join(tmp, templateId)
      await createCampaign(systems, { systemId: 'pf2e-remaster', templateId, dir, name: 'Test', rulesDir: null })
      const c = await readJson(path.join(dir, 'campaign.json'))
      expect(c.system).toBe('pf2e-remaster')
      expect((c.rules as { diagonals: string }).diagonals).toBe('5-10-5')
      expect(await readFile(path.join(dir, 'AGENTS.md'), 'utf8')).toMatch(/system=pf2e-remaster/)
    }
  })

  it('on the table: actions and reaction come back at turn start, frightened drops at turn end', async () => {
    tmp = await mkdtemp(path.join(os.tmpdir(), 'pf2e-'))
    const dir = path.join(tmp, 'camp')
    await cp(path.join(PF2E, 'template'), dir, { recursive: true })
    const table = await Table.open(dir, { rng: seededRng(3), systemsDir: SYSTEMS, stage: { presenter: { visible: () => true, show: (cue) => setTimeout(() => table.stage.ack(cue.id), 1) }, gapMs: 0 } })
    try {
      expect(table.family()).toBe('pf2e')
      await table.sheets.update('mira', (s) => ({ ...s, conditions: ['Slowed 1', 'Frightened 2'] }))
      await table.initiativeStart([
        { token: 'mira', init: 20 },
        { token: 'hero', init: 10 }
      ])
      let view = combatView(table.combat.current!)
      const mira = view.entries.find((e) => e.name === 'Mira')!
      expect(mira.actions).toBe(2)
      expect(mira.reaction).toBe(true)
      await table.playerInitiative({ type: 'actions', id: mira.id, actions: 1, reaction: false })
      view = combatView(table.combat.current!)
      expect(view.entries.find((e) => e.name === 'Mira')).toMatchObject({ actions: 1, reaction: false })
      await table.playerInitiative({ type: 'next' })
      expect(table.sheets.find('mira')!.conditions).toContain('Frightened 1')
      const hero = combatView(table.combat.current!).entries.find((e) => e.name === 'Hero')!
      expect(hero.actions).toBe(3)
      // The player's own + and - on a condition with a number.
      for (const [on, value, now] of [[true, 1, ['Sickened 1']], [true, 2, ['Sickened 2']], [false, 0, []]] as const) {
        await playerSheetAction(table, 'hero', { type: 'condition', name: 'Sickened', on, value })
        expect(table.sheets.find('hero')!.conditions).toEqual(now)
      }
    } finally {
      await table.close()
    }
  })
})

describe('the 2e rules library', () => {
  it('reads levels, traits, traditions and feat types, and hides legacy entries unless asked', async () => {
    expect(pf2eLevel('8+')).toBe(8)
    expect(pf2eLevel('–1')).toBe(-1)
    expect(pf2eFacetsOf({ kind: 'feat', featType: ['ranger'] })).toMatchObject({ featCategory: 'Class', parentClass: 'Ranger' })
    tmp = await mkdtemp(path.join(os.tmpdir(), 'pf2e-'))
    const lib = (await RulesLibrary.open(await makePf2eLibrary(tmp), 'pf2e'))!
    expect(lib.info().groups.map((g) => g.id)).toContain('deities')
    const imps = await lib.browse({ group: 'monsters', trait: 'fiend' })
    expect(imps.rows.map((r) => r.name)).toEqual(['Mud Imp'])
    expect((await lib.browse({ group: 'monsters', trait: 'fiend', legacy: true })).total).toBe(2)
    expect((await lib.browse({ group: 'monsters', book: 'OLD' })).total).toBe(1)
    expect((await lib.browse({ group: 'monsters', levelMax: 0 })).rows.map((r) => r.name)).toEqual(['Rat'])
    expect((await lib.browse({ group: 'spells', tradition: 'Primal' })).rows[0]).toMatchObject({ name: 'Spark', level: 1, actions: '[two-actions]' })
    expect((await lib.browse({ group: 'feats', featCategory: 'Skill' })).rows.map((r) => r.name)).toEqual(['Quick Hands'])
    expect((await lib.browse({ group: 'feats', className: 'Ranger' })).rows.map((r) => r.name)).toEqual(['Sure Shot'])
    expect(browseLine(imps.rows[0])).toMatch(/level 2/)
    expect(await lib.readSrd('text/XX/creature/mud-imp.md')).toContain('Mud Imp')
    expect(await lib.readSrd('text/../index/entries.jsonl')).toBeNull()
    expect((await lib.entry(imps.rows[0].id))!.text).toContain('Muck Spray')
    await expect(lib.page('MC2', '10')).resolves.toMatch(/PAGE page MC2 10/)
  })

  it('a creature becomes an NPC sheet, weak or elite too', () => {
    const c = parseCreature(MUD_IMP)!
    expect(c).toMatchObject({ name: 'Mud Imp', level: 2, ac: 18, fort: 8, ref: 11, will: 6, hp: 28, perception: 8, speed: '20 feet, burrow 10 feet', items: 'crude spear' })
    expect(c.attributes.int).toBe(-1)
    expect(c.strikes[0]).toMatchObject({ kind: 'melee', name: 'claw', bonus: 10, damage: '1d6+3', damageType: 'slashing', traits: 'agile, finesse' })
    expect(c.abilities.map((a) => a.name)).toEqual(['Slither Away', 'Muck Spray'])
    expect(c.abilities[0].text).toMatch(/Effect The imp Steps/)
    expect(c.spells[0]).toMatch(/^Divine Innate Spells DC 18/)
    const sheet = SheetSchema.parse({ schemaVersion: 1, ...creatureSheet(c, { id: 'imp', book: 'XX', page: 'p. 9' }) })
    expect(sheet.overrides).toMatchObject({ ac: 18, fort: 8, perception: 8, skill_stealth: 9 })
    expect(sheet.values.prof_stealth).toBe(1)
    expect(sheet.notes).toMatch(/Swamp Lore \+6/)
    expect(JSON.stringify(sheet)).not.toContain('BOGLAND')
    const elite = adjustCreature(c, 'elite')
    expect(elite).toMatchObject({ name: 'Elite Mud Imp', level: 3, ac: 20, hp: 43 })
    expect(elite.strikes[0].damage).toBe('1d6+5')
    expect(adjustCreature(c, 'weak')).toMatchObject({ level: 1, ac: 16, hp: 13 })
  })

  it('npc_from_library and the 2e level-up tools are 2e-only', async () => {
    const names: string[] = []
    const fake = { registerTool: (n: string) => names.push(n) } as unknown as McpServer
    registerPf2eTools(fake, (() => undefined) as never, () => null)
    expect(names).toEqual([])
    tmp = await mkdtemp(path.join(os.tmpdir(), 'pf2e-'))
    const lib = await RulesLibrary.open(await makePf2eLibrary(tmp), 'pf2e')
    registerPf2eTools(fake, ((fn: unknown) => fn) as never, () => lib)
    expect(names).toEqual(['npc_from_library', 'pf2e_class', 'pf2e_build_character', 'pf2e_level_up'])
  })
})
