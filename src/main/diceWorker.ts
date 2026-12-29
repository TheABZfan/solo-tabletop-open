import { parentPort } from 'node:worker_threads'
import { throwDice } from './dicePhysics'
import type { DieKind } from '../shared/polyhedra'

// The dice physics in its own thread (see diceThreads.ts): the same cannon-es simulation and the same crypto
// randomness as in the main process, so the physics still decides every value.
parentPort?.on('message', (m: { id: number; kinds: DieKind[] }) => {
  try {
    parentPort!.postMessage({ id: m.id, outcome: throwDice(m.kinds) })
  } catch (err) {
    parentPort!.postMessage({ id: m.id, error: String((err as Error)?.message ?? err) })
  }
})
