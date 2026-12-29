import path from 'node:path'
import { Worker } from 'node:worker_threads'
import { throwDice, type ThrowOutcome, type Thrower } from './dicePhysics'
import type { DieKind } from '../shared/polyhedra'

/**
 * Dice throws in a worker thread, so a big roll (up to 12 rethrows of cannon-es physics) never stalls the main
 * process (the window's updates, the GM's console, the table server). If the worker can't start or dies, the throw
 * runs here instead, exactly as before.
 */
export function workerThrower(): Thrower {
  let worker: Worker | null = null
  let nextId = 1
  const waiting = new Map<number, { kinds: DieKind[]; resolve: (o: ThrowOutcome) => void; reject: (e: Error) => void }>()
  const here = (kinds: DieKind[]): ThrowOutcome => throwDice(kinds)
  const fail = (): void => {
    worker = null
    // Whatever was in flight is thrown here instead.
    for (const [id, w] of [...waiting]) {
      waiting.delete(id)
      try {
        w.resolve(here(w.kinds))
      } catch (err) {
        w.reject(err as Error)
      }
    }
  }
  const start = (): Worker => {
    // Built next to the main bundle (see electron.vite.config.ts).
    const w = new Worker(path.join(__dirname, 'diceWorker.js'))
    w.on('message', (m: { id: number; outcome?: ThrowOutcome; error?: string }) => {
      const p = waiting.get(m.id)
      if (!p) return
      waiting.delete(m.id)
      if (m.outcome) p.resolve(m.outcome)
      else p.reject(new Error(m.error ?? 'The dice could not be thrown.'))
    })
    w.on('error', (err) => {
      console.error('dice worker:', err)
      if (worker === w) fail()
    })
    w.on('exit', () => {
      if (worker === w) fail()
    })
    // The app can quit while it idles.
    w.unref()
    return w
  }
  return (kinds) => {
    try {
      worker ??= start()
    } catch (err) {
      console.error('dice worker could not start:', err)
      return Promise.resolve().then(() => here(kinds))
    }
    const w = worker
    return new Promise<ThrowOutcome>((resolve, reject) => {
      const id = nextId++
      waiting.set(id, { kinds, resolve, reject })
      w.postMessage({ id, kinds })
    })
  }
}
