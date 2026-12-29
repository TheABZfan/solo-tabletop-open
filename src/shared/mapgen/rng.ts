/** A small seeded random source (mulberry32), so the same seed always gives the same map. */
export class Rng {
  private a: number
  constructor(seed: number) {
    this.a = seed >>> 0
  }
  next(): number {
    this.a = (this.a + 0x6d2b79f5) >>> 0
    let t = this.a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  /** Whole number from lo to hi, both included. */
  int(lo: number, hi: number): number {
    return lo + Math.floor(this.next() * (hi - lo + 1))
  }
  range(lo: number, hi: number): number {
    return lo + this.next() * (hi - lo)
  }
  chance(p: number): boolean {
    return this.next() < p
  }
  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.next() * list.length)]
  }
  shuffle<T>(list: T[]): T[] {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1))
      ;[list[i], list[j]] = [list[j], list[i]]
    }
    return list
  }
  /** A fresh source for a sub-part, so changing one part doesn't reshuffle the others. */
  fork(salt: number): Rng {
    return new Rng((Math.imul(this.a ^ salt, 2654435761) + salt) >>> 0)
  }
}

/** A seed from text or a number (text seeds let the GM say "seed: crypt-of-ash"). */
export function seedOf(seed: string | number | undefined): number {
  if (typeof seed === 'number' && Number.isFinite(seed)) return Math.abs(Math.floor(seed)) >>> 0
  if (typeof seed === 'string' && seed.trim()) {
    if (/^\d+$/.test(seed.trim())) return Number(seed.trim()) >>> 0
    let h = 2166136261
    for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
    return h >>> 0
  }
  return Math.floor(Math.random() * 2 ** 31)
}
