import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, it } from 'vitest'
import { RulesLibrary } from '../../src/main/rules'
import { dndFoes, pfFoes, rng, runFight, type Foe } from './fightSim'

const N = Number(process.env.FIGHTS ?? 6)
const FROM = Number(process.env.FIGHT_SEED ?? 1)
const OUT = process.env.FIGHT_OUT
const LIB = { 'dnd5e-2024': process.env.FIGHT_DND, 'pf2e-remaster': process.env.FIGHT_PF }

for (const system of ['dnd5e-2024', 'pf2e-remaster'] as const) {
  it(`whole fights: ${system}`, { timeout: 3_000_000 }, async () => {
    const lib = LIB[system]
    const rules = lib ? await RulesLibrary.open(lib, system === 'pf2e-remaster' ? 'pf2e' : 'dnd5e') : null
    const all: Foe[] = !rules ? [] : system === 'pf2e-remaster' ? await pfFoes(path.join(lib!, 'index', 'entries.jsonl')) : await dndFoes(path.join(lib!, 'index', 'entries.jsonl'))
    const pool: Foe[] = all.length ? all : [
      { name: 'Wolf', ac: 12, hp: 11, size: 'medium', defences: 'none', attacks: [{ name: 'Bite', bonus: 4, damage: '1d6+2 piercing' }] },
      { name: 'Ogre', ac: 11, hp: 68, size: 'large', attacks: [{ name: 'Greatclub', bonus: 6, damage: '2d8+4 bludgeoning' }, { name: 'Javelin', bonus: 6, damage: '2d6+4 piercing', ranged: true }] },
      { name: 'Wight', ac: 14, hp: 82, size: 'medium', defences: 'resist necrotic; immune poison', attacks: [{ name: 'Necrotic Sword', bonus: 4, damage: '1d8+2 slashing + 1d8 necrotic' }] }
    ]
    const errors = new Map<string, number>()
    const holds = new Map<string, number>()
    const bad: string[] = []
    let steps = 0
    let ms = 0
    for (let seed = FROM; seed < FROM + N; seed++) {
      const R = rng(seed * 31)
      const foes = Array.from({ length: 1 + Math.floor(R() * 4) }, () => pool[Math.floor(R() * pool.length)])
      const r = await runFight({ seed, system, rules, foes })
      steps += r.steps
      ms += r.ms
      for (const f of r.faults) bad.push(`seed ${seed}: ${f}`)
      for (const [k, n] of r.errors) errors.set(k, (errors.get(k) ?? 0) + n)
      for (const [k, n] of r.holds) holds.set(k, (holds.get(k) ?? 0) + n)
      if (OUT) {
        await mkdir(OUT, { recursive: true })
        await writeFile(path.join(OUT, `${system}-${seed}.txt`), `foes: ${foes.map((f) => f.name).join(', ')}\nslowest: ${r.slowest.ms} ms ${r.slowest.what}\n${r.lines.join('\n')}`)
      }
    }
    const list = (m: Map<string, number>): string => [...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} x ${k}`).join('\n')
    if (OUT) await writeFile(path.join(OUT, `summary-${system}-${FROM}.txt`), `${N} fights, ${steps} calls, ${ms} ms\n\nFAULTS\n${bad.join('\n')}\n\nERRORS\n${list(errors)}\n\nHOLDS\n${list(holds)}`)
    expect(bad).toEqual([])
  })
}
