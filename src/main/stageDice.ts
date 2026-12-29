import type { Table } from './table'
import { naturalD20 } from './tableDice'

export interface StageRoll {
  total: number
  nat: number | null
  breakdown: string
}

/** Roll on the stage, all in one throw: the dice land before anything else plays. */
export async function stageRolls(t: Table, reqs: { formula: string; reason: string; damage?: string }[], secret: boolean): Promise<StageRoll[]> {
  let out: StageRoll[] = []
  await t.stage.step(async (cueId) => {
    const rolls = await t.roll(reqs, 'gm', secret, { cueId })
    out = rolls.map((r) => ({ total: r.total, nat: naturalD20(r), breakdown: r.breakdown }))
    const line = rolls.map((r, i) => `${reqs[i].reason}: ${r.breakdown}`).join('; ')
    if (rolls[0].secret) return { result: `Secret roll (${line})`, secret: true }
    return { result: line, log: { kind: 'roll', text: line }, awaitsAck: true, logAfterAck: true, banner: `${reqs[0].reason}: rolling ${rolls.map((r) => r.formula).join(', ')}…` }
  })
  return out
}

export const stageRoll = async (t: Table, formula: string, reason: string, secret: boolean, damage?: string): Promise<StageRoll> => (await stageRolls(t, [{ formula, reason, damage }], secret))[0]

/** "+3", "-1", "". */
export const plus = (n: number): string => (n ? (n > 0 ? `+${n}` : `${n}`) : '')
