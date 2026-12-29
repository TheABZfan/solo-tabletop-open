import type { ResolvedEffect } from './effects'
import { impactMs, releaseMs } from './effectTiming'

/**
 * How creatures move with an effect: the attacker lunges (or kicks back as a shot leaves), whoever is struck is
 * knocked aside for a moment, whoever is missed steps out of the way. Only the picture moves: the token stays on
 * its square. Worked out by the main process (it knows who is who), played by the map.
 */
export type ActKind = 'lunge' | 'cast' | 'hit' | 'crit' | 'dodge'

export interface TokenAct {
  id: string
  act: ActKind
  /** ms from the start of the effect at normal speed: the blow lands, or the spell leaves. */
  at: number
  /** Which way it goes (a unit vector): toward the target for a lunge, away from the blow otherwise. */
  dx: number
  dy: number
  /** How far, as a share of the usual: big creatures move less for their size. */
  far: number
}

type P = { x: number; y: number }
export interface Actor {
  id: string
  /** Its centre, and half its side, in squares. */
  point: P
  half: number
}

/** Forms fought with the body or a weapon in hand: the one doing them lunges when the target is in reach. */
const BODILY = new Set(['blade', 'maul', 'trip', 'shove', 'grapple', 'swipe', 'sneak', 'cleave', 'twist', 'flurry', 'ripple', 'crit', 'brutal', 'knockout', 'disarm', 'smite'])
/** Other forms that strike what they reach. The rest (charms, wards, songs, summonings) move nobody. */
const STRIKING = new Set(['jet', 'lash', 'tide', 'surge', 'splash', 'hurricane', 'rain', 'arrow', 'bullet', 'spear', 'pin', 'hurl', 'psi', 'catch', 'tentacles', 'drain', 'swarm', 'quake', 'whirl', 'wave', 'weapon', 'vines', 'prism', 'word', 'gravity', 'dust', 'toll', 'whip'])
const BLOWS = new Set(['projectile', 'beam', 'cone', 'burst', 'nova', 'pillar', 'storm', 'chain', 'strike', 'hit', 'drawn'])

/** Swung at the target by hand: always a blow, whatever else is known about it. */
export const isBodily = (e: Pick<ResolvedEffect, 'recipe' | 'form' | 'drawn'>): boolean => e.recipe === 'hit' || e.recipe === 'strike' || e.drawn?.motion === 'sweep' || e.drawn?.motion === 'close' || e.drawn?.motion === 'reach' || BODILY.has(e.form ?? '')
/** Can this effect knock a creature about at all? */
export const strikes = (e: Pick<ResolvedEffect, 'recipe' | 'form' | 'twin' | 'drawn'>): boolean => (isBodily(e) || BLOWS.has(e.recipe) || STRIKING.has(e.form ?? '')) && !(e.form === 'drain' && e.twin)

/** Farther than this from edge to edge (squares), a blow is thrown or conjured, not swung. */
const REACH = 1.6

function away(from: P, at: P, fallback?: P): P {
  for (const o of [from, fallback]) {
    if (!o) continue
    const d = Math.hypot(at.x - o.x, at.y - o.y)
    if (d > 0.3) return { x: (at.x - o.x) / d, y: (at.y - o.y) / d }
  }
  return { x: 0, y: 1 }
}

const farOf = (a: Actor): number => 1 / Math.sqrt(Math.max(1, a.half * 2))

/** Who moves, how and when. `harm`: it is meant to hurt (a healing burst moves nobody). */
export function tokenActs(e: ResolvedEffect, o: { by?: Actor; target?: Actor; hits: Actor[]; harm: boolean }): TokenAct[] {
  if (!o.harm || !strikes(e)) return []
  const out: TokenAct[] = []
  const land = impactMs(e)
  const { by, target } = o
  const hits = o.hits.filter((h) => h.id !== by?.id)
  const aim = target && target.id !== by?.id ? target : hits[0]
  if (by && (aim || e.recipe !== 'burst')) {
    const to = aim?.point ?? e.to
    const v = away(by.point, to)
    const gap = Math.hypot(to.x - by.point.x, to.y - by.point.y) - by.half - (aim?.half ?? 0)
    if (isBodily(e) && aim && gap <= REACH) out.push({ id: by.id, act: 'lunge', at: land, dx: v.x, dy: v.y, far: farOf(by) })
    else if (Math.hypot(to.x - by.point.x, to.y - by.point.y) > 0.3) out.push({ id: by.id, act: 'cast', at: releaseMs(e), dx: -v.x, dy: -v.y, far: farOf(by) })
  }
  if (e.miss) {
    if (!aim) return out
    const v = away(by?.point ?? e.from, aim.point)
    // Which side it steps to: always the same for the same squares.
    const side = (Math.round(aim.point.x * 2) + Math.round(aim.point.y * 2)) % 2 ? 1 : -1
    return [...out, { id: aim.id, act: 'dodge', at: land, dx: -v.y * side, dy: v.x * side, far: farOf(aim) }]
  }
  const round = !!e.wide || e.recipe === 'burst' || e.recipe === 'storm' || e.recipe === 'pillar' || (e.recipe === 'arcane' && e.form !== 'prism' && e.form !== 'wave')
  const centre = round ? e.to : e.from
  hits.forEach((h, i) => {
    let at = land
    let v = away(centre, h.point, by?.point ?? e.from)
    const d = Math.hypot(h.point.x - centre.x, h.point.y - centre.y)
    if (e.recipe === 'chain') {
      // Bolt by bolt, each from the creature before.
      at = land + i * 260
      if (i) v = away(hits[i - 1].point, h.point, e.from)
    } else if (e.recipe === 'storm') at = land + (e.points?.length ? (i * 0.7 * e.duration) / hits.length : (i % 5) * 110)
    // A blast reaches the ones farther out a moment later.
    else if (e.recipe === 'burst' || e.recipe === 'nova' || e.recipe === 'cone' || round) at = land + Math.min(10, d) * 22
    // Magic Missile and the like: one blow for each dart.
    const times = e.recipe === 'projectile' ? Math.min(4, e.count) : 1
    for (let k = 0; k < times; k++) out.push({ id: h.id, act: e.crit ? 'crit' : 'hit', at: Math.round(at + k * 140), dx: v.x, dy: v.y, far: farOf(h) })
  })
  return out
}

/** When each move is over, ms after the blow lands at normal speed. */
const AFTER: Record<ActKind, number> = { lunge: 260, cast: 220, hit: 360, crit: 480, dodge: 380 }
export const actEnd = (a: Pick<TokenAct, 'act' | 'at'>): number => a.at + AFTER[a.act]

const easeOut = (k: number): number => 1 - (1 - k) ** 3
const easeIn = (k: number): number => k * k

/** How far along its line a creature is (squares, negative = drawn back), `t` ms from the start of the effect. */
export function actReach(a: Pick<TokenAct, 'act' | 'at' | 'far'>, t: number): number {
  const d = t - a.at
  if (d >= AFTER[a.act]) return 0
  switch (a.act) {
    case 'lunge': {
      // Drawn back, then thrown forward to arrive with the blow, then back into place.
      const lead = Math.min(280, Math.max(60, a.at))
      const k = (d + lead) / lead
      if (k <= 0) return 0
      if (k < 0.5) return -0.1 * a.far * easeOut(k / 0.5)
      if (k < 1) return a.far * (-0.1 + 0.42 * easeIn((k - 0.5) / 0.5))
      return 0.32 * a.far * (1 - easeOut(d / AFTER.lunge))
    }
    case 'cast':
      return d < 0 ? 0 : d < 50 ? 0.08 * a.far * (d / 50) : 0.08 * a.far * (1 - easeOut((d - 50) / (AFTER.cast - 50)))
    case 'dodge': {
      if (d < -140) return 0
      if (d < 0) return 0.38 * a.far * easeOut((d + 140) / 140)
      return d < 140 ? 0.38 * a.far : 0.38 * a.far * (1 - easeOut((d - 140) / (AFTER.dodge - 140)))
    }
    default: {
      if (d < 0) return 0
      const max = (a.act === 'crit' ? 0.34 : 0.19) * a.far
      if (d < 45) return max * (d / 45)
      const k = (d - 45) / (AFTER[a.act] - 45)
      // Rocks past its place once as it settles.
      return max * (1 - k) ** 2 * Math.cos(k * Math.PI * 1.5)
    }
  }
}

/** How a creature's figure turns (radians) and swells with its move, `t` ms from the start of the effect. */
export function actPose(a: Pick<TokenAct, 'act' | 'at'>, t: number): { turn: number; size: number } {
  const d = t - a.at
  const still = { turn: 0, size: 1 }
  if (d >= AFTER[a.act]) return still
  const back = d > 0 ? 1 - easeOut(d / AFTER[a.act]) : 1
  switch (a.act) {
    case 'lunge': {
      // The weapon side drawn back, then swung through the target as the blow lands.
      const lead = Math.min(280, Math.max(60, a.at))
      const k = (d + lead) / lead
      if (k <= 0) return still
      if (k < 0.55) return { turn: 0.42 * easeOut(k / 0.55), size: 1 }
      if (k < 1) return { turn: 0.42 - 0.92 * easeIn((k - 0.55) / 0.45), size: 1 + 0.05 * ((k - 0.55) / 0.45) }
      return { turn: -0.5 * back, size: 1 + 0.05 * back }
    }
    case 'cast':
      return d < -240 ? still : d < 0 ? { turn: 0, size: 1 + 0.07 * easeOut((d + 240) / 240) } : { turn: 0, size: 1 + 0.07 * back }
    case 'dodge':
      return d < -140 ? still : { turn: 0.32 * (d < 0 ? easeOut((d + 140) / 140) : back), size: 1 }
    default: {
      if (d < 0) return still
      const hard = a.act === 'crit' ? 1.8 : 1
      const k = d < 45 ? d / 45 : (1 - (d - 45) / (AFTER[a.act] - 45)) ** 2
      return { turn: 0.17 * hard * k * Math.cos((d / AFTER[a.act]) * Math.PI * 1.5), size: 1 - 0.07 * hard * k }
    }
  }
}

/** A creature hurled across the floor: how long it takes, over this many squares. */
export const throwMs = (squares: number): number => 240 + Math.min(12, squares) * 60
