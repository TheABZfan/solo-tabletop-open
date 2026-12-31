import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { z } from 'zod'
import { registerTableTools } from '../../src/main/mcpTools'
import type { RulesLibrary } from '../../src/main/rules'
import { playerSheetAction } from '../../src/main/sheetActions'
import { Table } from '../../src/main/table'
import { changeHouseRules } from '../../src/main/houseRules'
import { playerEffect, playerMove } from '../../src/main/tablePlayer'
import { playerInitiative, playerLowerInitiative } from '../../src/main/tableCombat'
import { statusList } from '../../src/main/tableStatuses'
import { sightLine, tokenSpot } from '../../src/main/tableCover'
import { party } from '../../src/main/tableDamage'
import { offeredRules } from '../../src/shared/houseRules'
import { parseCell, formatCell } from '../../src/shared/grid'
import type { Token } from '../../src/shared/scene'

// Whole fights played by a scripted GM and a scripted the player, through the real tools, on generated maps. After every
// step the table is checked against what must always hold. Nothing here is a rules opinion; read the transcript for that.

export const SYSTEMS = path.resolve(__dirname, '../../systems')

/** A small seeded generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let x = Math.imul(a ^ (a >>> 15), 1 | a)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

export interface Foe {
  name: string
  ac?: number
  hp: number
  size: string
  defences?: string
  attacks: { name: string; bonus: number; damage: string; reach?: number; ranged?: boolean }[]
  /** 2e: made from the library with npc_from_library. */
  library?: string
}

export interface Report {
  seed: number
  system: string
  rounds: number
  lines: string[]
  /** What must never happen. */
  faults: string[]
  /** Tool errors by their text, with names and numbers left out. */
  errors: Map<string, number>
  /** Questions the app stopped with. */
  holds: Map<string, number>
  steps: number
  slowest: { ms: number; what: string }
  ms: number
}

type Args = Record<string, unknown>
type Handler = (a: Args) => Promise<{ content: { type: string; text?: string }[]; isError?: boolean }>

/** The GM's tools without a server: arguments are held to their schemas, as the real ones are. */
function toolsOf(table: () => Table, rules: RulesLibrary | null): (name: string, a?: Args) => Promise<{ text: string; isError: boolean }> {
  const tools = new Map<string, { shape: z.ZodRawShape; fn: Handler }>()
  const server = { registerTool: (name: string, meta: { inputSchema?: z.ZodRawShape }, fn: Handler) => void tools.set(name, { shape: meta.inputSchema ?? {}, fn }) }
  registerTableTools(server as never, { table, rules: () => rules })
  return async (name, a = {}) => {
    const tool = tools.get(name)
    if (!tool) throw new Error(`no tool ${name}`)
    const args = z.object(tool.shape).safeParse(a)
    if (!args.success) return { text: `SCHEMA ${name}: ${args.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`, isError: true }
    const r = await tool.fn(args.data as Args)
    return { text: r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'), isError: !!r.isError }
  }
}

const sheetFile = (o: object): string => JSON.stringify({ schemaVersion: 1, ...o }, null, 2)
const slots = (n: number[]): object[] => n.map((max, i) => ({ id: `slots-${i + 1}`, name: `Level ${i + 1} slots`, kind: 'slot', level: i + 1, current: max, max, reset: 'long' }))

/** Two more companions: a caster and a priest, with something in every corner of the rules. */
const DND_PARTY = [
  {
    id: 'zella', name: 'Zella', kind: 'companion', subtitle: 'Level 6 Wizard', values: { level: 6, str: 8, dex: 14, con: 14, int: 18, wis: 12, cha: 10, ac: 13, speed: '30 ft.', spell_ability: 'int', con_save_prof: 1, int_save_prof: 1 },
    hp: { current: 38, max: 38, temp: 0 }, resources: slots([4, 3, 3]),
    actions: [{ id: 'dagger', name: 'Dagger', kind: 'melee', attack: 5, damage: '1d4+2', damageType: 'piercing', range: '5 ft.', notes: 'Finesse, Light, Thrown (20/60 ft.)' }],
    spells: [
      { id: 'fire-bolt', name: 'Fire Bolt', level: 0, attack: true, damage: '2d10', range: '120 feet' },
      { id: 'shocking-grasp', name: 'Shocking Grasp', level: 0, attack: true, damage: '2d8', range: 'Touch' },
      { id: 'magic-missile', name: 'Magic Missile', level: 1, damage: '1d4+1', range: '120 feet' },
      { id: 'scorching-ray', name: 'Scorching Ray', level: 2, attack: true, damage: '2d6', range: '120 feet' },
      { id: 'hold-person', name: 'Hold Person', level: 2, save: 'Wis', concentration: true, range: '60 feet' },
      { id: 'fireball', name: 'Fireball', level: 3, save: 'Dex', damage: '8d6', range: '150 feet' },
      { id: 'thunderwave', name: 'Thunderwave', level: 1, save: 'Con', damage: '2d8', range: 'Self' },
      { id: 'misty-step', name: 'Misty Step', level: 2, range: 'Self' },
      { id: 'web', name: 'Web', level: 2, save: 'Dex', concentration: true, range: '60 feet' }
    ],
    features: [{ id: 'shield-spell', name: 'Shield', kind: 'reaction', text: 'When hit by an attack, +5 AC until the start of your next turn, including against the triggering attack.' }], inventory: [], notes: '', gmNotes: ''
  },
  {
    id: 'brom', name: 'Brom', kind: 'companion', subtitle: 'Level 6 Cleric', values: { level: 6, str: 16, dex: 10, con: 14, int: 10, wis: 18, cha: 12, ac: 18, speed: '30 ft.', spell_ability: 'wis', wis_save_prof: 1, cha_save_prof: 1 },
    hp: { current: 45, max: 45, temp: 5 }, resources: slots([4, 3, 3]), defences: 'none',
    actions: [
      { id: 'mace', name: 'Mace', kind: 'melee', attack: 6, damage: '1d6+3', damageType: 'bludgeoning', extraDamage: '1d8 radiant', range: '5 ft.' },
      { id: 'glaive', name: 'Glaive', kind: 'melee', attack: 6, damage: '1d10+3', damageType: 'slashing', range: '10 ft.', notes: 'Heavy, Reach, Two-Handed. Silvered.' }
    ],
    spells: [
      { id: 'guiding-bolt', name: 'Guiding Bolt', level: 1, attack: true, damage: '4d6', range: '120 feet' },
      { id: 'sacred-flame', name: 'Sacred Flame', level: 0, save: 'Dex', damage: '2d8', range: '60 feet' },
      { id: 'bless', name: 'Bless', level: 1, concentration: true, range: '30 feet' },
      { id: 'cure-wounds', name: 'Cure Wounds', level: 1, damage: '2d8+4', range: 'Touch' },
      { id: 'spirit-guardians', name: 'Spirit Guardians', level: 3, save: 'Wis', concentration: true, damage: '3d8', range: 'Self' }
    ], features: [], inventory: [], notes: '', gmNotes: ''
  }
]
const PF_VALUES = { level: 5, perception_rank: 2, fort_rank: 2, ref_rank: 2, will_rank: 2, armor_rank: 1, unarmored_rank: 1, light_rank: 1, medium_rank: 1, heavy_rank: 1, unarmed_rank: 2, simple_rank: 2, martial_rank: 2, class_dc_rank: 1, armor_item: 4, dex_cap: 2, prof_athletics: 2, prof_intimidation: 2, speed: '25 feet' }
const PF_PARTY = [
  {
    id: 'zella', name: 'Zella', kind: 'companion', subtitle: 'Level 5 Wizard', values: { ...PF_VALUES, str: 0, dex: 3, con: 2, int: 4, wis: 1, cha: 2, key_attribute: 'int', spell_attribute: 'int', spell_rank: 1 }, overrides: { ac: 20 },
    hp: { current: 48, max: 48, temp: 0 }, resources: slots([3, 3, 2]),
    actions: [{ id: 'dagger', name: 'Dagger', kind: 'melee', attack: 12, damage: '1d4', damageType: 'piercing', range: 'reach 5 feet', notes: 'Agile, finesse, thrown 10 ft, versatile S' }],
    spells: [
      { id: 'electric-arc', name: 'Electric Arc', level: 0, save: 'Reflex', damage: '4d4', range: '30 feet' },
      { id: 'ignition', name: 'Ignition', level: 0, attack: true, damage: '4d4', range: '30 feet' },
      { id: 'fear', name: 'Fear', level: 1, save: 'Will', range: '30 feet' },
      { id: 'fireball', name: 'Fireball', level: 3, save: 'Reflex', damage: '6d6', range: '500 feet' },
      { id: 'force-barrage', name: 'Force Barrage', level: 1, damage: '1d4+1', range: '120 feet' }
    ], features: [], inventory: [], notes: '', gmNotes: ''
  },
  {
    id: 'brom', name: 'Brom', kind: 'companion', subtitle: 'Level 5 Fighter', values: { ...PF_VALUES, str: 4, dex: 1, con: 3, int: 0, wis: 1, cha: 0, key_attribute: 'str' }, overrides: { ac: 23 },
    hp: { current: 78, max: 78, temp: 0 }, resources: [], defences: 'resist fire 3',
    actions: [
      { id: 'longsword', name: 'Longsword', kind: 'melee', attack: 16, damage: '2d8+4', damageType: 'slashing', range: 'reach 5 feet', notes: 'Versatile P. Magical.' },
      { id: 'pick', name: 'Pick', kind: 'melee', attack: 15, damage: '2d6+4', damageType: 'piercing', extraDamage: '1d6 fire + 1d4 persistent bleed', range: 'reach 5 feet', notes: 'Fatal d10' },
      { id: 'javelin', name: 'Javelin', kind: 'ranged', attack: 12, damage: '1d6+4', damageType: 'piercing', range: 'thrown 30 feet' }
    ], spells: [],
    features: [{ id: 'shield-block', name: 'Shield Block', kind: 'reaction', text: 'Trigger: you have your shield raised and would take physical damage. The shield reduces the damage by its Hardness 5.' }], inventory: [], notes: '', gmNotes: ''
  }
]

const DND_COND = ['Prone', 'Poisoned', 'Blinded', 'Restrained', 'Paralyzed', 'Stunned', 'Frightened', 'Invisible', 'Grappled', 'Unconscious']
const PF_COND = ['Frightened 2', 'Sickened 1', 'Prone', 'Off-Guard', 'Clumsy 1', 'Enfeebled 2', 'Slowed 1', 'Stunned 2', 'Grabbed', 'Persistent Fire 1d6']

/** An error or a question with names, squares and numbers taken out, so that the same kind counts as one. */
const shapeOf = (s: string): string =>
  s
    .replace(/"[^"]*"/g, '"…"')
    .replace(/\b[A-Z]{1,2}\d{1,2}(@\d)?\b/g, '□')
    .replace(/\b[A-Z][\w'’-]*(?: (?:of|the|\d+|[A-Z][\w'’-]*))*\b/g, 'N')
    .replace(/[-+]?\d+/g, '#')
    .slice(0, 170)

export interface FightOptions {
  seed: number
  system: 'dnd5e-2024' | 'pf2e-remaster'
  rules: RulesLibrary | null
  foes: Foe[]
  rounds?: number
}

export async function runFight(o: FightOptions): Promise<Report> {
  const R = rng(o.seed * 7919 + (o.system === 'pf2e-remaster' ? 13 : 0))
  const int = (n: number): number => Math.floor(R() * n)
  const one = <T>(xs: readonly T[]): T => xs[int(xs.length)]
  const chance = (p: number): boolean => R() < p
  const pf = o.system === 'pf2e-remaster'
  const t0 = Date.now()
  const rep: Report = { seed: o.seed, system: o.system, rounds: 0, lines: [], faults: [], errors: new Map(), holds: new Map(), steps: 0, slowest: { ms: 0, what: '' }, ms: 0 }
  const say = (s: string): void => void rep.lines.push(s)
  const fault = (s: string): void => {
    if (!rep.faults.includes(s)) rep.faults.push(s)
    say(`!!! ${s}`)
  }

  const root = await mkdtemp(path.join(os.tmpdir(), 'fight-'))
  const dir = path.join(root, 'camp')
  await cp(path.join(SYSTEMS, o.system, 'template'), dir, { recursive: true })
  for (const s of pf ? PF_PARTY : DND_PARTY) await writeFile(path.join(dir, 'sheets', `${s.id}.json`), sheetFile(s))
  const table = await Table.open(dir, {
    systemsDir: SYSTEMS,
    stage: { gapMs: 0 },
    // No physics: what the dice show is drawn from the seed.
    thrower: async (kinds) => ({ dice: kinds.map((k) => ({ kind: k, value: 1 + int(Number(k.slice(1))) })), segments: [] }) as never
  })
  const realError = console.error
  console.error = (...a: unknown[]) => fault(`console.error: ${a.map((x) => (x instanceof Error ? x.stack?.split('\n').slice(0, 4).join(' | ') : String(x))).join(' ')}`)
  const call0 = toolsOf(() => table, o.rules)

  const state = (tok: Token): { hp?: { current: number; max: number; temp?: number }; conditions: string[] } => table.tokenState(tok) as never
  const tokens = (): Token[] => table.scene?.tokens ?? []
  const tok = (id: string): Token => tokens().find((x) => x.id === id)!
  const up = (x: Token): boolean => (state(x).hp?.current ?? 1) > 0

  /** What must hold after every call. */
  let lastRound = 1
  function check(what: string): void {
    for (const x of tokens()) {
      const s = state(x)
      if (s.hp && (!Number.isInteger(s.hp.current) || s.hp.current < 0 || s.hp.current > s.hp.max || (s.hp.temp ?? 0) < 0)) fault(`HP of ${x.name} is ${JSON.stringify(s.hp)} after ${what}`)
      const low = s.conditions.map((c) => c.toLowerCase().replace(/ \d+$/, ''))
      if (new Set(low).size !== low.length) fault(`${x.name} has a condition twice: ${s.conditions.join(', ')} after ${what}`)
    }
    // Two creatures on one square.
    const at = new Map<string, string>()
    for (const x of tokens()) {
      if (x.kind === 'object') continue
      const c = parseCell(x.cell)
      const n = x.size === 'large' ? 2 : x.size === 'huge' ? 3 : x.size === 'gargantuan' ? 4 : 1
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const k = `${c.col + i},${c.row + j},${x.floor ?? 0}`
        if (at.has(k) && x.size !== 'tiny') fault(`${x.name} and ${at.get(k)} stand on the same square ${formatCell({ col: c.col + i, row: c.row + j })} after ${what.split(' ')[0]}`)
        if (x.size !== 'tiny') at.set(k, x.name)
      }
    }
    const c = table.combat.current
    if (c?.active) {
      if (c.turn >= c.entries.length && c.entries.length) fault(`turn ${c.turn} of ${c.entries.length} after ${what}`)
      if (c.round < lastRound) fault(`round went back from ${lastRound} to ${c.round} after ${what}`)
      lastRound = c.round
    }
    // Statuses: no conditions from nowhere, nothing at less than nothing.
    for (const s of statusList(table)) {
      if ((s.rounds ?? 0) < 0) fault(`${s.name} has ${s.rounds} rounds left`)
      if (s.concentration && s.caster && statusList(table).filter((x) => x.concentration && x.caster?.token === s.caster!.token).length > 1) fault(`${s.caster.name} concentrates on two things after ${what}`)
    }
    for (const sh of table.sheets.list()) {
      if (sh.concentration && sh.hp.current === 0) fault(`${sh.name} concentrates on ${sh.concentration} at 0 HP after ${what}`)
      for (const r of sh.resources) if (r.current < 0 || r.current > r.max) fault(`${sh.name}'s ${r.name} is ${r.current}/${r.max}`)
    }
    // What the player's window gets: nobody hidden, no AC, no resistances, no GM numbers.
    const view = table.view()
    const seen = JSON.stringify({ ...view, art: undefined })
    for (const x of tokens()) if (x.hidden && (seen.includes(`"${x.id}"`) || (seen.includes(`"${x.name}"`) && !tokens().some((y) => !y.hidden && y.name === x.name)))) fault(`The player's window knows of hidden ${x.name} after ${what}`)
    if (/"defences"|"ac":|gmNotes/.test(seen.replace(/"values":\{[^}]*\}|"overrides":\{[^}]*\}/g, ''))) {
      const m = /.{60}("defences"|"ac":|gmNotes).{60}/.exec(seen)
      fault(`a secret field in the player's window: ${m?.[0]}`)
    }
    for (const l of view.log) if (/\bAC \d|resists|immune to|weak to|vulnerable to/i.test(l.text)) fault(`the log tells the player: ${l.text}`)
    for (const l of view.log) if (/NaN|undefined|\[object/.test(l.text)) fault(`broken words in the log: ${l.text}`)
  }

  async function call(name: string, a: Args): Promise<{ text: string; isError: boolean }> {
    const at = Date.now()
    const what = `${name} ${JSON.stringify(a)}`
    rep.steps++
    let r: { text: string; isError: boolean }
    try {
      r = await call0(name, a)
    } catch (err) {
      fault(`${name} threw: ${(err as Error).stack?.split('\n').slice(0, 4).join(' | ')} for ${JSON.stringify(a).slice(0, 300)}`)
      return { text: '', isError: true }
    }
    const ms = Date.now() - at
    if (ms > rep.slowest.ms) rep.slowest = { ms, what: what.slice(0, 160) }
    say(`> ${what}\n${r.isError ? 'ERROR ' : ''}${r.text}`)
    if (/NaN|undefined|\[object/.test(r.text)) fault(`broken words: ${/.{0,60}(NaN|undefined|\[object).{0,60}/.exec(r.text)?.[0]}`)
    if (r.isError) {
      const k = shapeOf(r.text.replace(/^(\d+\..*\n)+/, ''))
      rep.errors.set(k, (rep.errors.get(k) ?? 0) + 1)
    }
    check(what.slice(0, 200))
    return r
  }

  const foes: { id: string; foe: Foe }[] = []
  /** The steps the app wrote out for a blow on the way, with numbers for those without a sheet; then what comes after the player's answer. */
  function opportunity(words: string): Args[] | null {
    const lists = [...words.matchAll(/[Pp]lay (\[\{.*?\}\])(?= instead|, then|\. )/g)].flatMap((m) => JSON.parse(m[1]) as Args[])
    const after = /After his answer: (\{.*?\})\. ?(?=Nearly|Add|There|[A-Z])/.exec(words)
    if (after) lists.push(JSON.parse(after[1]) as Args)
    return lists.length ? lists.map((s) => {
      const foe = s.type === 'attack' && !s.weapon ? foes.find((f) => f.id === s.attacker)?.foe : undefined
      const a = foe?.attacks[0]
      return s.type !== 'attack' ? s : { ...s, ...(a ? { weapon: a.name, attack_bonus: a.bonus, damage: a.damage } : {}) }
    }) : null
  }

  /** Send steps, answering what the app asks, as the GM is told to. */
  async function play(steps: Args[], depth = 0): Promise<string> {
    const r = await call('play_sequence', { steps })
    const m = /^Step (\d+) \((\w+)\)(?: waits for you)?:? ?(.*)$/ms.exec(r.text.split('\n').filter((l) => /^Step \d+ \(/.test(l)).join('\n'))
    if (!m || depth > 6 || !/needs you first|waits for you/.test(r.text)) return r.text
    const i = Number(m[1]) - 1
    const words = r.text.slice(r.text.indexOf(m[0]))
    const k = shapeOf(words.replace(/^Step \d+ \(\w+\)[^:]*:/, ''))
    rep.holds.set(k, (rep.holds.get(k) ?? 0) + 1)
    const st: Args = { ...steps[i] }
    if (/can't act|its speed is 0/.test(words)) return r.text
    if (/is down already/.test(words)) return play(steps.slice(i + 1).length ? steps.slice(i + 1) : [{ type: 'say', text: 'It moves on.' }], depth + 1)
    for (const q of words.matchAll(/What is (.+?)'s AC\?/g)) await call('update_token', { token: q[1], ac: 12 + int(6) })
    if (/What does .+? resist/.test(words)) st.defences = one(pf ? ['none', 'resist fire 5', 'weak cold 5; immune poison', 'resist physical 5 (except silver)', 'immune critical hits, precision'] : ['none', 'resist fire', 'immune poison; vulnerable cold', 'resist bludgeoning, piercing and slashing from nonmagical attacks'])
    if (/gets_past/.test(words)) st.gets_past = one([[], ['silver'], ['magical']])
    if (/a reaction could help/.test(words)) {
      const turned = chance(0.3)
      if (st.type === 'attack') {
        st.hit = !turned
        if (!turned && /crit: true/.test(words)) st.crit = true
      } else {
        const list = /targets: (\[[^\]]*\])/.exec(words)
        st.spend = false
        if (list) {
          st.targets = JSON.parse(list[1])
          delete st.target
          st.hit = (st.targets as string[]).map((_x, n) => (n ? null : !turned))
        } else {
          st.hit = !turned
          if (!turned && /crit: true/.test(words)) st.crit = true
        }
      }
      const to = /send it again with target "([^"]+)"/.exec(words)
      if (to) st.target = to[1]
    }
    if (/its Speed is 0 for the rest of this turn, so it stays/.test(words)) return play(steps.slice(i + 1), depth + 1)
    if (/may strike|leaves a foe's reach|a reaction for it|gives a foe its chance/.test(words)) {
      const go = opportunity(words)
      // A Disengage is no way past everybody: those are let go by name.
      const by = /A Disengage does not stop this/.test(words) ? tokens().filter((x) => x.id !== st.token).map((x) => x.id).slice(0, 12) : ['all']
      if (!go || chance(0.2)) return play([{ ...st, safe_from: by }, ...steps.slice(i + 1)], depth + 1)
      return play([...go, ...steps.slice(i + 1)], depth + 1)
    }
    if (/ask him for a/.test(words)) {
      const names = [...(st.target ? [st.target] : []), ...((st.targets as string[]) ?? [])] as string[]
      const his = names.map((n) => (tok(n)?.owner === 'player' ? chance(0.5) : null))
      if (pf) st.degree = his.map((x) => (x === null ? null : x ? 'success' : 'failure'))
      else st.saved = his
    }
    if (/Give save_dc/.test(words)) st.save_dc = 14
    return play([st, ...steps.slice(i + 1)], depth + 1)
  }

  const player = async (what: string, fn: () => Promise<unknown>): Promise<void> => {
    say(`PLAYER ${what}`)
    try {
      const r = await fn()
      if (r && typeof r === 'object' && 'ok' in r && !(r as { ok: boolean }).ok) say(`  refused: ${String((r as { error?: string }).error)}`)
    } catch (err) {
      if (!['TableError', 'CellError', 'SheetError'].includes((err as Error).constructor.name)) fault(`The player's ${what} threw ${(err as Error).stack?.split('\n').slice(0, 4).join(' | ')}`)
      else say(`  refused: ${(err as Error).message}`)
    }
    // His rolls animate and land behind the dice.
    await new Promise((r) => setTimeout(r, 270))
    for (let n = 0; n < 200 && table.stage.running; n++) await new Promise((r) => setTimeout(r, 5))
    const heard = table.events.undelivered().map((e) => e.text)
    await table.events.takeForGm(50000)
    for (const h of heard) say(`  GM hears: ${h}`)
    check(`The player's ${what}`)
    // The GM does what it is asked for his damage.
    for (const h of heard) {
      if (/may strike \(/.test(h)) await play(opportunity(h) ?? [])
      const step = /\{[^{}]*type: "damage"[^{}]*\}/.exec(h)
      if (step) say(`  (GM is asked for: ${step[0]})`)
    }
  }

  try {
    for (const r of offeredRules(table.family())) if (chance(0.3)) await changeHouseRules(table, { type: 'set', key: r.key, choice: r.choices ? one(r.choices).key : 'on' })
    say(`House rules: ${JSON.stringify(table.campaign.current?.houseRules?.rules ?? {})}`)
    const style = one(['dungeon', 'cave', 'building', 'forest', 'ruins', 'street', 'tavern', 'courtyard', 'camp'])
    let made = await call('generate_map', { id: 'arena', name: 'Arena', style, size: chance(0.6) ? 'small' : 'medium', seed: o.seed, open_doors: chance(0.6), time: one(['day', 'dusk', 'night']) })
    if (made.isError) made = await call('generate_map', { id: 'arena', name: 'Arena', style: 'dungeon', size: 'small', seed: o.seed, open_doors: true })
    rep.errors.clear()
    if (chance(0.5)) await call('set_fog', { enabled: false })
    const g = table.scene!.grid
    const spots = [...made.text.matchAll(/\b([A-Z]{1,2}\d{1,2})\b/g)].map((m) => m[1])
    /** Somewhere free near a square: tries until the app takes it. */
    const place = async (a: Args, near: string): Promise<string | null> => {
      const c = parseCell(near)
      for (let n = 0; n < 40; n++) {
        const d = 1 + Math.floor(n / 6)
        const cell = formatCell({ col: Math.max(0, Math.min(g.cols - 4, c.col + int(2 * d + 1) - d)), row: Math.max(0, Math.min(g.rows - 4, c.row + int(2 * d + 1) - d)) })
        const box = (cc: string, size = 'medium'): [number, number, number] => [parseCell(cc).col, parseCell(cc).row, size === 'large' ? 2 : size === 'huge' ? 3 : size === 'gargantuan' ? 4 : 1]
        const [x, y, k] = box(cell, a.size as string)
        if (tokens().some((t) => { const [p, q, m] = box(t.cell, t.size); return x < p + m && p < x + k && y < q + m && q < y + k })) continue
        const r = await call0('add_token', { ...a, cell })
        if (r.isError) continue
        say(`> add_token ${JSON.stringify({ ...a, cell })}\n${r.text.slice(0, 200)}`)
        return /\(id ([^)]+)\)/.exec(r.text)?.[1] ?? null
      }
      return null
    }
    const start = spots[0] ?? 'E5'
    for (const s of ['hero', 'mira', 'zella', 'brom']) await place({ name: table.sheets.find(s)!.name, id: s, sheet: s, owner: s === 'hero' ? 'player' : 'gm', side: 'party' }, start)
    for (const s of ['hero', 'mira', 'zella']) if (chance(0.8)) await table.sheets.update(s, (x) => ({ ...x, defences: 'none' }))
    // Most fights have feats in them that change who may strike on somebody's way.
    const FEATS = pf ? ['Reactive Strike', 'Reactive Strike', 'Stand Still', 'Tactical Reflexes', 'Mobility', 'Guarded Movement'] : ['Polearm Master', 'Sentinel', 'Hold the Line', 'Vigilant Defender', 'Speedy', 'War Caster', 'Fancy Footwork', 'Flyby']
    const gift = async (id: string): Promise<void> => {
      if (o.seed % 3) await table.sheets.update(id, (x) => ({ ...x, features: [...x.features, ...[one(FEATS), one(FEATS)].filter((n, i, l) => l.indexOf(n) === i).map((name, i) => ({ id: `gift-${i}`, name, text: '' }))] }))
    }
    for (const s of ['hero', 'mira', 'zella', 'brom']) await gift(s)
    for (const f of o.foes) {
      let sheet: string | undefined
      if (f.library) {
        const r = await call('npc_from_library', { creature: f.library, story: 'test' })
        sheet = r.isError ? undefined : table.sheets.list().find((s) => s.kind === 'npc' && s.name.toLowerCase() === f.library!.toLowerCase())?.id
        if (!sheet) continue
      }
      // One foe with a sheet of its own, so that the feats are met on both sides.
      else if (o.seed % 3 && f === o.foes[0] && table.sheets.find('bandit-captain')) await gift((sheet = 'bandit-captain'))
      const id = await place({ name: f.name, side: 'enemy', kind: 'monster', size: f.size, hidden: chance(0.12), ...(sheet ? { sheet } : { hp: { current: f.hp, max: f.hp }, ...(chance(0.85) && f.ac ? { ac: f.ac } : {}), ...(f.defences && chance(0.8) ? { defences: f.defences } : {}) }), story: 'test' }, chance(0.7) ? start : (one(spots) ?? start))
      if (id) foes.push({ id, foe: f })
    }
    if (!foes.length) return rep
    await call('initiative_start', { entries: ['hero', 'mira', 'zella', 'brom', ...foes.map((f) => f.id)].filter((id) => tok(id)).map((id) => ({ token: id, bonus: int(5) })) })
    const c0 = table.combat.current!
    for (const id of c0.offer ?? []) await player('answers the initiative card', () => playerLowerInitiative(table, id, null))

    const foeSide = (x: Token): Token[] => tokens().filter((y) => y.id !== x.id && party(table, y) !== party(table, x))
    const nearestTo = (x: Token, list: Token[]): Token | undefined => [...list].sort((a, b) => sightLine(table, tokenSpot(x), tokenSpot(a)).feet - sightLine(table, tokenSpot(x), tokenSpot(b)).feet)[0]
    /** A square beside somebody. */
    const beside = (x: Token): string => {
      const c = parseCell(x.cell)
      return formatCell({ col: Math.max(0, Math.min(g.cols - 1, c.col + int(3) - 1)), row: Math.max(0, Math.min(g.rows - 1, c.row + int(3) - 1)) })
    }

    const max = o.rounds ?? 5
    for (let turns = 0; turns < 80; turns++) {
      const c = table.combat.current
      if (!c?.active || c.round > max) break
      rep.rounds = c.round
      const e = c.entries[c.turn]
      const me = tokens().find((x) => x.id === e.tokenId)
      const alive = (s: 'party' | 'enemy'): boolean => tokens().some((x) => party(table, x) === s && up(x))
      if (!alive('enemy') || !alive('party')) break
      say(`\n=== round ${c.round}, ${e.name}${me ? ` (${state(me).hp?.current ?? '?'}/${state(me).hp?.max ?? '?'} HP; ${state(me).conditions.join(', ')})` : ''}`)
      if (!me || !up(me)) {
        // The GM takes the dead out, or just goes on.
        if (me && me.id !== 'hero' && chance(0.5)) await call('initiative_set', { entry: e.id, remove: true })
        else await call('play_sequence', { steps: [{ type: 'next_turn' }] })
        continue
      }
      const targets = foeSide(me).filter((x) => up(x) || chance(0.1))
      const target = chance(0.7) ? nearestTo(me, targets) : targets.length ? one(targets) : undefined
      if (!target) {
        await call('play_sequence', { steps: [{ type: 'next_turn' }] })
        continue
      }
      if (me.id === 'hero') {
        const act = one(['Longbow', 'Shortsword', 'Shortsword'])
        const item = table.sheets.find('hero')!.actions.find((a) => a.name === act) ?? table.sheets.find('hero')!.actions[0]
        if (chance(0.6)) await player(`moves beside ${target.name}`, () => playerMove(table, 'hero', [beside(target)], undefined, one(['go', 'go', 'safe'])))
        let went = ''
        await player(`aims ${item.name} at ${target.name}`, async () => (went = await playerEffect(table, 'hero', item.id, target.id)))
        if (went === 'pending') {
          await player('rolls the attack', () => playerSheetAction(table, 'hero', { type: 'roll', what: { kind: 'attack', id: item.id }, mode: one(['normal', 'normal', 'advantage', 'disadvantage']) }))
          await player('rolls the damage', () => playerSheetAction(table, 'hero', { type: 'roll', what: { kind: 'damage', id: item.id }, crit: chance(0.1) }))
        }
        if (chance(0.2)) await player('casts Cure Wounds', () => playerSheetAction(table, 'hero', { type: 'cast', spell: 'cure-wounds', using: 'slots-1' }))
        const saves = table.sheets.statusSaves.get('hero')
        if (saves?.length) await player('rolls the save he owes', () => playerSheetAction(table, 'hero', { type: 'statusSave' }))
        if (table.sheets.concentrationChecks.has('hero')) await player('rolls concentration', () => playerSheetAction(table, 'hero', { type: 'roll', what: { kind: 'concentration' } }))
        await player('presses Next turn', () => playerInitiative(table, { type: 'next' }))
        continue
      }
      const steps: Args[] = []
      if (chance(0.7)) {
        const r = await play([{ type: 'move', token: me.id, to: beside(target) }])
        void r
      }
      const foe = foes.find((f) => f.id === me.id)?.foe
      const many = targets.filter((x) => up(x)).slice(0, 1 + int(4)).map((x) => x.id)
      const sheet = table.linkedSheet(me)
      const strike = (): Args => {
        if (foe && !foe.library) {
          const a = one(foe.attacks)
          return { type: 'attack', attacker: me.id, target: target.id, weapon: a.name, attack_bonus: a.bonus, damage: a.damage, ...(a.ranged ? { ranged: true } : {}) }
        }
        const list = (sheet?.actions ?? []).filter((a) => a.attack !== undefined && a.attack !== '')
        if (!list.length) return { type: 'damage', what: 'Slam', damage: '1d6 bludgeoning', targets: [target.id], by: me.id }
        return { type: 'attack', attacker: me.id, target: target.id, weapon: one(list).name, ...(chance(0.15) ? { to_hit: '+1d4' } : {}), ...(chance(0.15) ? { extra_damage: '2d6' } : {}) }
      }
      const spell = (): Args => {
        const cast = { type: 'cast_spell', caster: me.id }
        const area = (name: string, damage: string): Args => ({ ...cast, spell: name, at: target.cell, targets: many.includes(target.id) ? many : [target.id, ...many], damage, save_dc: pf ? 21 : 15, save_bonus: 2 })
        if (pf) {
          return one<Args>([
            { ...cast, spell: 'Electric Arc', targets: many.slice(0, 2), damage: '4d4 electricity', save_dc: 21 },
            { ...cast, spell: 'Ignition', target: target.id, damage: '4d4 fire' },
            { ...cast, spell: 'Fear', target: target.id, save_dc: 21 },
            area('Fireball', '6d6 fire'),
            { ...cast, spell: 'Force Barrage', targets: many, damage: '1d4+1 force' }
          ])
        }
        return me.id === 'brom'
          ? one<Args>([
              { ...cast, spell: 'Guiding Bolt', target: target.id, damage: '4d6 radiant' },
              { ...cast, spell: 'Sacred Flame', target: target.id, damage: '2d8 radiant', save_dc: 15, save_bonus: 1, on_save: 'none' },
              { ...cast, spell: 'Bless', targets: ['hero', 'mira', 'zella'] },
              { ...cast, spell: 'Spirit Guardians' }
            ])
          : one<Args>([
              { ...cast, spell: 'Fire Bolt', target: target.id, damage: '2d10 fire' },
              { ...cast, spell: 'Shocking Grasp', target: target.id, damage: '2d8 lightning' },
              { ...cast, spell: 'Magic Missile', targets: [many[0] ?? target.id, target.id, target.id], damage: '1d4+1 force' },
              { ...cast, spell: 'Scorching Ray', targets: [target.id, many[0] ?? target.id, target.id], damage: '2d6 fire' },
              { ...cast, spell: 'Hold Person', target: target.id, save_dc: 15, save_bonus: 1 },
              area('Fireball', '8d6 fire'),
              { ...cast, spell: 'Thunderwave', toward: target.id, targets: [target.id], damage: '2d8 thunder', save_dc: 15, save_bonus: 2 }
            ])
      }
      const n = 1 + int(pf ? 3 : 2)
      for (let i = 0; i < n; i++) {
        steps.push(
          sheet?.spells.length && !foe && chance(0.75) ? spell()
          : chance(0.1) ? { type: 'condition', token: target.id, add: [one(pf ? PF_COND : DND_COND)], ...(chance(0.6) ? { until: one(['start_of_caster_turn', 'end_of_caster_turn', 'start_of_target_turn', 'end_of_target_turn']), source: me.id } : {}) }
          : chance(0.1) ? { type: 'condition', token: target.id, add: [one(pf ? PF_COND : DND_COND)], rounds: 1 + int(3), source: me.id, save: { ability: one(['con', 'wis', 'str']), dc: 13, when: one(['start', 'end']) }, save_bonus: 1 }
          : chance(0.08) ? { type: 'damage', what: 'Fire Breath', damage: one(['6d6 fire', '21 cold', '3d8 poison + 2d6 slashing']), targets: many.length ? many : [target.id], by: me.id, save: pf ? 'Reflex' : 'dex', save_dc: pf ? 20 : 14, save_bonus: 3 }
          : chance(0.08) ? { type: 'hp', token: one(tokens().filter((x) => party(table, x) === party(table, me) && state(x).hp)).id, change: 1 + int(12) }
          : strike()
        )
      }
      for (const s of steps) await play([s])
      if (chance(0.06)) {
        // Reinforcements come in the middle of it.
        const f = one([...o.foes.filter((x) => !x.library), { name: 'Raider', hp: 30, ac: pf ? 19 : 14, size: 'medium', attacks: [{ name: 'Axe', bonus: pf ? 12 : 5, damage: '1d8+3 slashing' }] } as Foe])
        if (!f.library) {
          const id = await place({ name: `${f.name} (new)`, side: 'enemy', kind: 'monster', size: f.size, hp: { current: f.hp, max: f.hp }, ac: f.ac ?? 13, defences: f.defences ?? 'none', story: 'test' }, target.cell)
          if (id) {
            foes.push({ id, foe: f })
            const was = table.combat.current!
            const now = was.entries[was.turn]?.id
            await call('initiative_start', { entries: [{ token: id, bonus: 2 }], keep_existing: true })
            if (table.combat.current!.entries[table.combat.current!.turn]?.id !== now) fault(`reinforcements took ${was.entries[was.turn]?.name}'s turn away`)
          }
        }
      }
      // Whoever fell: its turn is over; now and then the turn's creature is taken out by hand.
      if (tokens().includes(tok(me.id)) || true) await play([{ type: 'next_turn' }])
      for (const [who] of table.sheets.statusSaves) if (who === 'hero' && table.sheets.statusSaves.get('hero')?.length && chance(0.7)) await player('rolls the save he owes', () => playerSheetAction(table, 'hero', { type: 'statusSave' }))
    }
    // The end: what the fight put on goes with it.
    await call('initiative_end', {})
    for (const s of statusList(table)) if (s.rounds !== undefined && s.rounds <= 10) fault(`${s.name} is still running after the fight (${s.rounds} rounds)`)
  } catch (err) {
    fault(`the fight broke: ${(err as Error).stack?.split('\n').slice(0, 6).join(' | ')}`)
  } finally {
    console.error = realError
    await table.close()
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
    rep.ms = Date.now() - t0
  }
  return rep
}

/** 5e creatures of the library as foes: their printed attacks, AC, HP and defences. */
export async function dndFoes(index: string): Promise<Foe[]> {
  const out: Foe[] = []
  for (const line of (await readFile(index, 'utf8')).split('\n')) {
    if (!line.includes('"monster"')) continue
    const e = JSON.parse(line) as { name: string; kind: string; book: string; summary: string }
    if (e.kind !== 'monster' || e.book !== 'MM') continue
    const cr = /CR ([\d/]+)/.exec(e.summary)?.[1]
    if (!cr || (Number(cr) || 0) > 9) continue
    const attacks = [...e.summary.matchAll(/([A-Z][\w' ]+?) \+(\d+)( reach (\d+))?[^:·]*: (\d+d\d+(?:\+\d+)? [a-z]+(?: \+ \d+d\d+(?:\+\d+)? [a-z]+)*)/g)].map((m) => ({ name: m[1].trim(), bonus: Number(m[2]), damage: m[5], ...(m[4] ? { reach: Number(m[4]) } : {}), ...(/bow|javelin|sling|ray/i.test(m[1]) ? { ranged: true } : {}) }))
    if (!attacks.length) continue
    const res = e.summary.split(' · ').filter((b) => /^(Res|Imm|Vuln)\b/.test(b)).join('; ')
    out.push({ name: e.name, ac: Number(/AC (\d+)/.exec(e.summary)?.[1]) || undefined, hp: Number(/HP (\d+)/.exec(e.summary)?.[1]) || 20, size: (/(Tiny|Small|Medium|Large|Huge|Gargantuan)/.exec(e.summary)?.[1] ?? 'Medium').toLowerCase(), defences: res || 'none', attacks })
  }
  return out
}

/** 2e creatures of the library, by name. */
export async function pfFoes(index: string): Promise<Foe[]> {
  const out: Foe[] = []
  for (const line of (await readFile(index, 'utf8')).split('\n')) {
    if (!line.includes('"creature"')) continue
    const e = JSON.parse(line) as { name: string; kind: string; book: string; summary: string; path?: string; level?: number }
    if (e.kind !== 'creature' || !e.path || !['MC', 'MC2'].includes(e.book)) continue
    const lv = Number(/(?:Creature|level|Lv\.?|L)\s*(-?\d+)/i.exec(e.summary)?.[1] ?? 3)
    if (lv > 7) continue
    out.push({ name: e.name, hp: 0, size: (/(Tiny|Small|Medium|Large|Huge|Gargantuan)/i.exec(e.summary)?.[1] ?? 'Medium').toLowerCase(), attacks: [], library: e.name })
  }
  return out
}
