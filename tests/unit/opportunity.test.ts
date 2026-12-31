import { afterEach, expect, it } from 'vitest'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { playerAttackRolled, playerEffect } from '../../src/main/tablePlayer'
import { addStatus } from '../../src/main/tableStatuses'
import { checkStep, isMultiStep, runMultiStep, runStep, type Step } from '../../src/main/steps'
import type { Token } from '../../src/shared/scene'
import { SYSTEMS } from './helpers'

// Opportunity attacks: whoever walks past a foe is noticed, wherever the walk starts and ends.

let tmp: string
let table: Table
async function fight(system: string, order: string[], places: Record<string, Partial<Token>>): Promise<void> {
  tmp = await mkdtemp(path.join(os.tmpdir(), 'opportunity-'))
  const dir = path.join(tmp, 'camp')
  await cp(path.join(SYSTEMS, system, 'template'), dir, { recursive: true })
  table = await Table.open(dir, { rng: seededRng(11), systemsDir: SYSTEMS })
  for (const [id, x] of Object.entries(places)) await table.scenes.updateToken(id, (t) => ({ ...t, ...x }))
  for (const s of ['hero', 'mira']) await table.sheets.update(s, (x) => ({ ...x, features: [], defences: 'none', hp: { ...x.hp, current: 200, max: 200 } }))
  await table.initiativeStart(order.map((token, i) => ({ token, init: 20 - i })))
}
afterEach(async () => {
  await table.close()
  await rm(tmp, { recursive: true, force: true })
})

const one = async (s: Step): Promise<string> => {
  checkStep(table, s)
  return table.stage.section(async () => (isMultiStep(s) ? runMultiStep(table, s) : table.stage.step((id) => runStep(table, s, id))))
}
const held = (s: Step): Promise<string> => one(s).then((x) => { throw new Error(`went through: ${x}`) }, (e: Error) => (e.constructor.name === 'HeldError' ? e.message : Promise.reject(e)))
const move = (token: string, to: string, more: Partial<Extract<Step, { type: 'move' }>> = {}): Step => ({ type: 'move', token, to, ...more })
const cell = (id: string): string => table.scenes.findToken(id).cell
/** The steps the app wrote out for the GM. */
const script = (s: string): Step[] => JSON.parse(/\[\{"type".*?\}\](?= instead|, then|\. )/.exec(s)![0])
const bandit = { ac: 12, defences: 'none', hp: { current: 90, max: 90 } }
const events = (): string => table.events.undelivered().map((e) => e.text).join('\n')

it('5e: running past somebody waits for the blow, and the steps it names play it', async () => {
  await fight('dnd5e-2024', ['bandit-1', 'mira', 'hero'], { 'bandit-1': { cell: 'G9', ...bandit }, mira: { cell: 'K10' }, hero: { cell: 'C9' }, 'bandit-2': { cell: 'N3' } })
  // It starts and ends out of reach, and passes in between.
  const said = await held(move('bandit-1', 'O9'))
  expect(said).toMatch(/Mira at L9 \(opportunity attack, reach 5 ft\)/)
  expect(cell('bandit-1')).toBe('G9')
  const steps = script(said)
  expect(steps.map((s) => s.type)).toEqual(['move', 'attack', 'move'])
  for (const s of steps) await one(s)
  expect(cell('bandit-1')).toBe('O9')
  // Her reaction is spent, so the way back is free; after her own turn she has it again.
  expect(await one(move('bandit-1', 'G9'))).toMatch(/Moved/)
  await table.initiativeNext(false)
  await table.initiativeNext(false)
  await table.initiativeNext(false)
  expect(await held(move('bandit-1', 'O9'))).toMatch(/Mira/)
  // Only coming closer, or staying in reach, provokes nothing.
  await one(move('bandit-1', 'J9'))
  await one(move('bandit-1', 'L9'))
  await held(move('bandit-1', 'O9'))
  // Let go by name it stays let go for this turn.
  await one(move('bandit-1', 'O9', { safe_from: ['mira'] }))
  await one(move('bandit-1', 'G9'))
})

it('5e: nobody strikes who cannot, and a friend, a push or a Disengage is left alone', async () => {
  await fight('dnd5e-2024', ['bandit-1', 'mira', 'hero'], { 'bandit-1': { cell: 'G9', ...bandit }, mira: { cell: 'K10' }, hero: { cell: 'C9' }, 'bandit-2': { cell: 'K8' } })
  // The other bandit beside the way is no foe; Mira stunned has no reaction.
  await table.sheets.update('mira', (x) => ({ ...x, conditions: ['Stunned'] }))
  await one(move('bandit-1', 'O9'))
  await table.sheets.update('mira', (x) => ({ ...x, conditions: [] }))
  await one(move('bandit-1', 'G9', { safe_from: ['all'] }))
  // Disengaged: for the whole turn.
  await one(move('bandit-1', 'O9'))
  await table.initiativeNext(false)
  await held({ type: 'move_together', moves: [{ token: 'bandit-1', to: 'G9' }, { token: 'bandit-2', to: 'H8' }] })
  expect(cell('bandit-2')).toBe('K8')
  await addStatus(table, { name: 'Shocked', targets: ['mira'], effect: "It can't make opportunity attacks." })
  await one(move('bandit-1', 'G9'))
})

it("5e: the player's blow is his to take, and a reaction he used is gone", async () => {
  await fight('dnd5e-2024', ['bandit-1', 'hero'], { 'bandit-1': { cell: 'G9', ...bandit }, hero: { cell: 'K10' }, mira: { cell: 'C3' }, 'bandit-2': { cell: 'N3' } })
  await table.sheets.update('hero', (x) => ({ ...x, actions: x.actions.filter((a) => a.name === 'Shortsword') }))
  const said = await held(move('bandit-1', 'O9'))
  expect(said).toMatch(/tell The player that Bandit is slipping away from Hero, ask if they take the opportunity attack/)
  for (const s of script(said)) await one(s)
  expect(cell('bandit-1')).toBe('L9')
  const sword = table.sheets.find('hero')!.actions[0]
  await playerEffect(table, 'hero', sword.id, 'bandit-1')
  await playerAttackRolled(table, 'hero', { item: sword.id, total: 2, nat: 2 })
  await one(move('bandit-1', 'O9'))
  expect(cell('bandit-1')).toBe('O9')
})

it("5e: the player's own walk past a foe asks him first, then stops for the GM; unseen foes stay a secret", async () => {
  await fight('dnd5e-2024', ['hero', 'bandit-1', 'captain'], { hero: { cell: 'G9' }, 'bandit-1': { cell: 'K10', ...bandit }, captain: { cell: 'I8', hidden: true }, mira: { cell: 'C3' }, 'bandit-2': { cell: 'N3' } })
  expect(await table.playerMove('hero', ['O9'])).toEqual({ provokes: ['Bandit'] })
  expect(cell('hero')).toBe('G9')
  expect(await table.playerMove('hero', ['O9'], undefined, 'go')).toEqual({ stopped: { name: 'Hero', by: 'Bandit', to: 'O9' } })
  expect(cell('hero')).toBe('L9')
  const steps = script(events())
  expect(steps).toEqual([{ type: 'attack', attacker: 'bandit-1', target: 'hero' }, { type: 'move', token: 'hero', to: 'O9' }])
  expect(JSON.stringify(table.view().log)).not.toMatch(/Captain/)
  await one({ ...steps[0], weapon: 'Club', attack_bonus: 3, damage: '1d4 bludgeoning', no_reaction: true } as Step)
  await one(steps[1])
  expect(cell('hero')).toBe('O9')
  // The whole walk counts against his feet, whoever finished it.
  expect(table.view().combat.move!.left).toBe(0)
  await table.initiativeNext(false)
  await table.initiativeNext(false)
  await table.initiativeNext(false)
  expect(await table.playerMove('hero', ['G9'], undefined, 'safe')).toEqual({})
  expect(events()).toMatch(/says Hero Disengaged/)
})

it('2e: only a foe with the reaction for it, at the first square in its reach, and never at a Step', async () => {
  await fight('pf2e-remaster', ['hero', 'bandit-1', 'captain'], { hero: { cell: 'G9' }, captain: { cell: 'K10', hidden: false, floor: undefined }, 'bandit-1': { cell: 'C3' }, mira: { cell: 'C5' }, 'bandit-2': { cell: 'N3' } })
  await table.sheets.update('bandit-captain', (x) => ({ ...x, features: [] }))
  expect(await table.playerMove('hero', ['O9'])).toEqual({})
  await table.sheets.update('bandit-captain', (x) => ({ ...x, features: [{ id: 'rs', name: 'Reactive Strike [reaction]', kind: 'reaction', text: '' }] }))
  // He isn't asked: that would tell him who can.
  expect(await table.playerMove('hero', ['G9'])).toEqual({ stopped: { name: 'Hero', by: table.scenes.findToken('captain').name, to: 'G9' } })
  expect(cell('hero')).toBe('L9')
  expect(events()).toMatch(/Reactive Strike/)
  const [blow, rest] = script(events())
  await one({ ...blow, ac: 10, no_reaction: true } as Step)
  expect(table.combat.current!.entries.find((e) => e.tokenId === 'captain')!.reaction).toBe(false)
  await one(rest)
  expect(cell('hero')).toBe('G9')
  for (let i = 0; i < 3; i++) await table.initiativeNext(false)
  await table.scenes.updateToken('hero', (t) => ({ ...t, cell: 'L9' }))
  expect(await table.playerMove('hero', ['M9'])).toEqual({})
})

// ---------------------------------------------------------------- feats and features

type F = [name: string, text?: string]
const give = (sheet: string, features: F[], weapon?: { name: string; notes?: string }): Promise<unknown> =>
  table.sheets.update(sheet, (x) => ({
    ...x,
    features: features.map(([name, text], i) => ({ id: `f${i}`, name, text: text ?? '' })),
    ...(weapon ? { actions: [{ id: 'w', name: weapon.name, attack: '20', damage: '1d10+3', damageType: 'slashing', notes: weapon.notes ?? '' }] } : {})
  }) as typeof x)
const round = async (): Promise<void> => { for (let i = 0; i < table.combat.current!.entries.length; i++) await table.initiativeNext(false) }
const far = { hero: { cell: 'C3' }, 'bandit-2': { cell: 'N3' } }

it('Polearm Master: who comes into reach is struck, Disengaged or not, only with the right weapon', async () => {
  await fight('dnd5e-2024', ['bandit-1', 'mira', 'hero'], { 'bandit-1': { cell: 'E9', ...bandit }, mira: { cell: 'K9' }, ...far })
  await give('mira', [['Feats', 'Alert, Polearm Master']], { name: 'Glaive', notes: 'heavy, reach, two-handed' })
  const said = await held(move('bandit-1', 'J9'))
  expect(said).toMatch(/Mira at I9 \(Polearm Master, reach 10 ft\)/)
  // Disengage is no help, and the steps it names go through as they are.
  const again = await held(move('bandit-1', 'J9', { safe_from: ['all'] }))
  expect(again).toMatch(/A Disengage does not stop this/)
  const steps = script(again)
  expect(steps.map((s) => s.type)).toEqual(['move', 'attack', 'move'])
  for (const s of steps) await one(s)
  expect(cell('bandit-1')).toBe('J9')
  await round()
  // Ending on the edge of the reach: the walk ends there, with the blow last.
  await one(move('bandit-1', 'E9', { safe_from: ['mira'] }))
  await round()
  const edge = script(await held(move('bandit-1', 'I9')))
  expect(edge.map((s) => s.type)).toEqual(['move', 'attack'])
  for (const s of edge) await one(s)
  await round()
  await one(move('bandit-1', 'E9', { safe_from: ['mira'] }))
  await round()
  await give('mira', [['Polearm Master']], { name: 'Longsword' })
  await one(move('bandit-1', 'J9'))
})

it("Polearm Master for the player: he is asked; on his own walk a foe's never shows beforehand", async () => {
  await fight('dnd5e-2024', ['bandit-1', 'hero', 'captain'], { 'bandit-1': { cell: 'E9', ...bandit }, hero: { cell: 'K9' }, mira: { cell: 'C3' }, 'bandit-2': { cell: 'N3' }, captain: { cell: 'N14', hidden: false, floor: undefined, ac: 12 } })
  await give('hero', [['Polearm Master']], { name: 'Spear' })
  const said = await held(move('bandit-1', 'J9'))
  expect(said).toMatch(/tell The player that Bandit is coming into reach of Hero, ask if they take the Polearm Master attack, and end your turn\. They roll it themselves\./)
  for (const s of script(said)) await one(s)
  expect(cell('bandit-1')).toBe('J9')
  await table.initiativeNext(false)
  await give('bandit-captain', [['Polearm Master']], { name: 'Halberd', notes: 'heavy, reach' })
  await table.scenes.updateToken('captain', (x) => ({ ...x, cell: 'O9' }))
  await table.scenes.updateToken('bandit-1', (x) => ({ ...x, cell: 'C3' }))
  expect(await table.playerMove('hero', ['N9'])).toMatchObject({ stopped: { to: 'N9' } })
  expect(cell('hero')).toBe('M9')
  expect(events()).toMatch(/Polearm Master/)
})

it('Sentinel: a Disengage beside it is no way out, a hit stops the walk, and it answers a hit on somebody else', async () => {
  await fight('dnd5e-2024', ['bandit-1', 'mira', 'hero'], { 'bandit-1': { cell: 'J9', ...bandit }, mira: { cell: 'K9' }, ...far })
  await give('mira', [['Sentinel']], { name: 'Longsword' })
  const said = await held(move('bandit-1', 'E9', { safe_from: ['all'] }))
  expect(said).toMatch(/Sentinel: it Disengaged beside it/)
  const [blow, rest] = script(said)
  expect(await one({ ...blow, mode: 'advantage' } as Step)).toMatch(/Sentinel: Bandit's Speed is 0/)
  expect(await held(rest)).toMatch(/was hit by Mira \(Sentinel\).*stays at J9/)
  // Something else moves it.
  await one(rest)
  expect(cell('bandit-1')).toBe('E9')
  await round()
  // Disengaged far away from her, walking by is safe.
  await one(move('bandit-1', 'J9', { safe_from: ['all'] }))
  await one(move('bandit-1', 'E9'))
  await one(move('bandit-1', 'J9'))
  await round()
  await table.scenes.updateToken('hero', (x) => ({ ...x, cell: 'I9' }))
  expect(await one({ type: 'attack', attacker: 'bandit-1', target: 'hero', weapon: 'Club', attack_bonus: 40, damage: '1', no_reaction: true } as Step)).toMatch(/Sentinel: Mira may make an opportunity attack against Bandit for hitting Hero/)
})

it('5e: Hold the Line, Vigilant Defender, a hydra, and movers who are hard to catch', async () => {
  await fight('dnd5e-2024', ['bandit-1', 'mira', 'bandit-2', 'hero'], { 'bandit-1': { cell: 'J8', ...bandit }, mira: { cell: 'K9' }, hero: { cell: 'C3' }, 'bandit-2': { cell: 'J10', ...bandit } })
  await give('mira', [['Hold the Line'], ['Vigilant Defender']], { name: 'Longsword' })
  // Circling her without ever leaving.
  const said = await held(move('bandit-1', 'K8'))
  expect(said).toMatch(/Hold the Line/)
  await one(script(said)[0])
  await table.initiativeNext(false)
  await table.initiativeNext(false)
  // Another creature's turn, another reaction.
  await one((await held(move('bandit-2', 'E10')).then(script))[0])
  await round()
  // Its reactions are used one after the other, until its own turn.
  await give('mira', [['Reactive Heads']], { name: 'Bite' })
  await table.scenes.updateToken('bandit-2', (x) => ({ ...x, cell: 'J10' }))
  for (let i = 0; i < 5; i++) {
    await one((await held(move('bandit-2', 'E10')).then(script))[0])
    await table.scenes.updateToken('bandit-2', (x) => ({ ...x, cell: 'J10' }))
  }
  await one(move('bandit-2', 'E10'))
  await table.initiativeNext(false)

  // Hero's turn: a foe it has attacked can't answer (Fancy Footwork); a Speedy one is hard to hit.
  await table.scenes.updateToken('hero', (x) => ({ ...x, cell: 'F10' }))
  await give('hero', [['Fancy Footwork'], ['Speedy']], { name: 'Rapier' })
  expect(await table.playerMove('hero', ['J12'])).toEqual({ provokes: [table.scenes.findToken('bandit-2').name] })
  await playerEffect(table, 'hero', 'w', 'bandit-2')
  await playerAttackRolled(table, 'hero', { item: 'w', total: 3, nat: 2 })
  expect(await table.playerMove('hero', ['J12'])).toEqual({})
  await table.scenes.updateToken('hero', (x) => ({ ...x, cell: 'J7' }))
  await table.playerMove('hero', ['M4'], undefined, 'go')
  expect(events()).toMatch(/Hero has Speedy: opportunity attacks against it have Disadvantage/)
  expect(await one({ type: 'attack', attacker: 'bandit-1', target: 'hero', weapon: 'Club', attack_bonus: 3, damage: '1d4', no_reaction: true } as Step)).toMatch(/disadvantage/)
  // Zephyr Strike frees its caster and takes nothing from its own reaction.
  await table.scenes.updateToken('hero', (x) => ({ ...x, cell: 'F10' }))
  await round()
  await give('hero', [])
  await addStatus(table, { name: 'Zephyr Strike', caster: 'hero', targets: ['hero'], effect: 'no opportunity attacks; one attack with advantage' })
  expect(await table.playerMove('hero', ['F14'])).toEqual({})
  await table.scenes.updateToken('hero', (x) => ({ ...x, cell: 'F10' }))
  await table.initiativeNext(false)
  await table.initiativeNext(false)
  await table.initiativeNext(false)
  expect(await held(move('bandit-2', 'E14'))).toMatch(/Hero/)
})

it('2e: Mobility, Tiger Stance, Guarded Movement, Tactical Reflexes and Lunging Stance', async () => {
  await fight('pf2e-remaster', ['hero', 'captain', 'bandit-1'], { hero: { cell: 'J9', ac: 10 }, captain: { cell: 'K10', hidden: false, floor: undefined }, 'bandit-1': { cell: 'C3' }, mira: { cell: 'C5' }, 'bandit-2': { cell: 'N3' } })
  const rs: F = ['Reactive Strike [reaction]']
  await give('bandit-captain', [rs, ['Tactical Reflexes']], { name: 'Longsword' })
  await give('hero', [['Mobility']])
  // Half of 25 feet is two squares.
  expect(await table.playerMove('hero', ['J7'])).toEqual({})
  await table.scenes.updateToken('hero', (x) => ({ ...x, cell: 'J9' }))
  expect((await table.playerMove('hero', ['J5'])).stopped).toBeTruthy()
  await give('hero', [['Guarded Movement']])
  const hit = { type: 'attack', attacker: 'captain', target: 'hero', ac: 10, no_reaction: true } as Step
  expect(await one(hit)).toMatch(/Guarded Movement -4/)
  const reaction = (): boolean | undefined => table.combat.current!.entries.find((e) => e.tokenId === 'captain')!.reaction
  // The extra reaction goes first, then its own.
  expect(reaction()).toBe(true)
  await one(hit)
  expect(reaction()).toBe(false)
  await round()
  await addStatus(table, { name: 'Tiger Stance', targets: ['hero'] })
  expect(await table.playerMove('hero', ['J7'])).toEqual({})
  await addStatus(table, { name: 'Lunging Stance', targets: ['captain'] })
  await table.scenes.updateToken('hero', (x) => ({ ...x, cell: 'G8' }))
  expect((await table.playerMove('hero', ['L8'])).stopped).toBeTruthy()
  expect(cell('hero')).toBe('I8')
})
