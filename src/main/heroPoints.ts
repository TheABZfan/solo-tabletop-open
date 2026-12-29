import type { Table } from './table'
import type { Sheet } from '../shared/sheet'

/**
 * Hero Point checks (2e). The GM kept forgetting to award Hero Points unless the player reminded it,
 * so the app asks: after a fight ends, when the scene changes outside a fight, and after about 45 minutes
 * of play with no check. The question comes back on every prompt until the GM answers with `hero_point`
 * (award one, or skip with a reason).
 */

export const HERO_POINT_MAX = 3
/** Play time with no check before the app asks anyway. */
export const HERO_CHECK_EVERY_MS = 45 * 60_000
/** A gap between the player's messages counts as play time up to this much (a break doesn't count). */
const MAX_GAP_MS = 10 * 60_000

export type HeroReason = 'fight' | 'scene' | 'time'

const REASON_TEXT: Record<HeroReason, string> = {
  fight: 'a fight just ended',
  scene: 'the scene changed',
  time: 'about 45 minutes of play have passed since the last check'
}

export class HeroChecks {
  private pending = new Set<HeroReason>()
  private playMs = 0
  private lastPrompt: number | null = null
  private wasInCombat: boolean | null = null
  private sceneKey: string | null = null

  /** Something happened that calls for a check (the GM's own tool, e.g. initiative_end). */
  mark(reason: HeroReason): void {
    this.pending.add(reason)
    // The prompt hook must not count the same fight's end again.
    if (reason === 'fight') this.wasInCombat = false
  }

  /**
   * The GM answered (award or skip): nothing pending, the play clock starts again, and what the table
   * shows now counts as seen (a fight that ended or a scene shown before the answer is covered by it).
   */
  checked(state?: { inCombat: boolean; sceneKey: string }): void {
    this.pending.clear()
    this.playMs = 0
    if (state) {
      this.wasInCombat = state.inCombat
      this.sceneKey = state.sceneKey
    }
  }

  reasons(): HeroReason[] {
    return [...this.pending]
  }

  /** Look at the table at a prompt: fights ending, scene changes and play time since the last check. */
  observe(state: { inCombat: boolean; sceneKey: string }, now: number): void {
    if (this.lastPrompt !== null) this.playMs += Math.max(0, Math.min(now - this.lastPrompt, MAX_GAP_MS))
    this.lastPrompt = now
    if (this.wasInCombat && !state.inCombat) this.pending.add('fight')
    // A new place outside a fight (a fight's own map switch is not a new scene).
    if (this.sceneKey !== null && this.sceneKey !== state.sceneKey && !state.inCombat) this.pending.add('scene')
    this.wasInCombat = state.inCombat
    this.sceneKey = state.sceneKey
    if (this.playMs >= HERO_CHECK_EVERY_MS) this.pending.add('time')
  }
}

const checks = new WeakMap<Table, HeroChecks>()

export function heroChecksFor(t: Table): HeroChecks {
  let c = checks.get(t)
  if (!c) {
    c = new HeroChecks()
    checks.set(t, c)
  }
  return c
}

/** Hero Points are a 2e rule. */
export function usesHeroPoints(t: Table): boolean {
  return t.family() === 'pf2e'
}

/** The player's character: the one PC sheet. */
export function playerSheet(t: Table): Sheet | undefined {
  return t.sheets.list().find((s) => s.kind === 'pc')
}

export function heroPointsOf(s: Sheet): number {
  const v = Number(s.values.hero_points ?? 1)
  return Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0
}

export function tableState(t: Table): { inCombat: boolean; sceneKey: string } {
  return { inCombat: !!t.combat.current?.active, sceneKey: sceneKeyOf(t) }
}

function sceneKeyOf(t: Table): string {
  const c = t.campaign.current
  return JSON.stringify([c?.currentScene ?? '', c?.view ?? null])
}

/** The question for the GM, naming why it is asked now. */
export function heroCheckText(t: Table, reasons: HeroReason[]): string {
  const pc = playerSheet(t)
  const name = pc?.name ?? "The player's character"
  const have = pc ? ` ${name} has ${heroPointsOf(pc)} of ${HERO_POINT_MAX}.` : ''
  const why = reasons.map((r) => REASON_TEXT[r]).join('; ')
  return (
    `HERO POINT CHECK (from the app; the player never sees this): ${why}.${have} Before you go on, call hero_point: ` +
    `action "award" with a short reason if ${name} earned one (a real fight or key scene they played out, or heroic or clever play), ` +
    'or action "skip" with a one-line reason if not. Never as a consolation for bad rolls. This question comes back until you answer it.'
  )
}

/** For the prompt hook: the check when one is due, else nothing. */
export function heroCheckForPrompt(t: Table, now = Date.now()): string | null {
  if (!usesHeroPoints(t) || !playerSheet(t)) return null
  const c = heroChecksFor(t)
  c.observe(tableState(t), now)
  const reasons = c.reasons()
  return reasons.length ? heroCheckText(t, reasons) : null
}

/** For a tool that just did something calling for a check (e.g. initiative_end): the question to add to its answer. */
export function heroCheckAfter(t: Table, reason: HeroReason): string {
  if (!usesHeroPoints(t) || !playerSheet(t)) return ''
  const c = heroChecksFor(t)
  c.mark(reason)
  return heroCheckText(t, c.reasons())
}
