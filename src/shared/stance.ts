/**
 * How a token's figure is on the ground, from what the player can already see of it (its marks and conditions). Someone
 * unconscious lies on their base; the dead lie on the bare floor. At 0 HP the party and its allies are only down
 * until the GM says Dead; anyone else is dead unless a condition says they are unconscious.
 */
export type Stance = 'up' | 'prone' | 'down' | 'dead'

export interface StanceFacts {
  owner?: string
  companion?: boolean
  /** The side its picture shows. */
  side?: string
  conditions: string[]
  injury?: string
  hp?: { current: number }
  /** A spell's creation is never a body. */
  spell?: unknown
}

export function stanceOf(t: StanceFacts): Stance {
  if (t.spell) return 'up'
  const has = (re: RegExp): boolean => t.conditions.some((c) => re.test(c.trim()))
  if (has(/^(dead|slain|killed|destroyed)\b/i)) return 'dead'
  const out = has(/^(unconscious|dying|asleep|sleeping|knocked out|stable)\b/i)
  if (t.injury === 'down' || (t.hp && t.hp.current <= 0)) {
    const friend = t.owner === 'player' || t.companion || t.side === 'party' || t.side === 'ally'
    return out || friend ? 'down' : 'dead'
  }
  return out ? 'down' : has(/^prone\b/i) ? 'prone' : 'up'
}
