import { windupMs, type ResolvedEffect } from './effects'
import type { DrawnMotion } from './signatureMoves'

/**
 * When, inside an effect, the blow lands: what the sound, the target's flinch and the damage number go with.
 * Everything here is ms at normal speed from the start of the cue.
 */

/** How far into its own time (0 to 1) each drawn form strikes: the moment its picture shakes or flashes. */
export const FORM_IMPACT: Record<string, number> = {
  // kinetic
  jet: 0.42, lash: 0.51, tide: 0.69, wall: 0.33, surge: 0.36, splash: 0.3, hurricane: 0.45, infuse: 0.63, blade: 0.32, maul: 0.51, arrow: 0.63, bullet: 0.58, spear: 0.64, extract: 0.62,
  // martial
  dash: 0.37, trip: 0.45, shove: 0.3, grapple: 0.41, fury: 0.18, swipe: 0.13, block: 0.32, rage: 0.25, glare: 0.46, sneak: 0.41, luck: 0.41, cleave: 0.34, defy: 0.58, pin: 0.21, twist: 0.3,
  // bardic
  rally: 0.46, counter: 0.72, hurl: 0.62, command: 0.56, fear: 0.53, invective: 0.18, quip: 0.36,
  // class features
  onslaught: 0.36, flurry: 0.07, ripple: 0.25, catch: 0.31, crit: 0, brutal: 0.31, knockout: 0.2, disarm: 0.21, brand: 0.31, psi: 0.16, grow: 0.46, chaos: 0, roots: 0.45, wings: 0.45, totem: 0.3, wail: 0.55,
  // great spells
  summon: 0.65, portal: 0.39, vines: 0.7, tentacles: 0.65, barrier: 0.56, sphere: 0.35, charm: 0.62, curse: 0.36, drain: 0.49, revive: 0.57, orbit: 0.69, cloud: 0.06, swarm: 0.6, quake: 0.13, whirl: 0.1, wave: 0.38, weapon: 0.7, transform: 0.63, smite: 0.51, prism: 0.12, word: 0.5, cage: 0.34, clock: 0.45, gravity: 0.15, dust: 0.2, toll: 0.34, whip: 0.4,
  // class features with a picture of their own
  turning: 0.24, aegis: 0.72, menace: 0.44, unbowed: 0.52, reckless: 0.24, hands: 0.38, meta: 0.8,
  dawn: 0.6, dusk: 0.72, outpour: 0.86, fate: 0.62, double: 0.2, beast: 0.74, stars: 0.62, wrath: 0.34, tether: 0.36
}
/** drawn: when each motion strikes. */
export const DRAWN_IMPACT: Record<DrawnMotion, number> = { fly: 0.72, rush: 0.5, drop: 0.42, rise: 0.4, sweep: 0.45, close: 0.42, bloom: 0.35, ripple: 0.35, stamp: 0.3, circle: 0.5, reach: 0.42 }
/** hit: by the kind of blow, plain and critical. */
export const HIT_IMPACT: Record<string, [number, number]> = { slashing: [0.2, 0.17], piercing: [0.23, 0.24], bludgeoning: [0.3, 0.3] }

const travelMs = (e: ResolvedEffect): number => (e.travel ? Math.round(250 + Math.min(30, Math.hypot(e.to.x - e.from.x, e.to.y - e.from.y)) * 45) : 0)

/** When the spell leaves its caster: after the light has gathered. */
export const releaseMs = (e: ResolvedEffect): number => windupMs(e) + (e.recipe === 'beam' && e.charge ? e.duration * 0.42 : 0)

/** When the blow lands. */
export function impactMs(e: ResolvedEffect): number {
  const at = (k: number): number => windupMs(e) + e.duration * k
  switch (e.recipe) {
    case 'projectile':
      return at(1)
    case 'beam':
      return e.charge ? at(0.42 + 0.58 * 0.06) : at(0.15)
    case 'cone':
      return at(0.25)
    case 'pillar':
      return at(0.3)
    case 'burst':
      return windupMs(e) + travelMs(e)
    case 'chain':
      return windupMs(e) + 160
    case 'storm':
      // The first strike has fallen.
      return at(0.04) + (e.points?.length ? 520 : 260)
    case 'glyph':
      return at(e.rift ? 0.8 : 0.35)
    case 'strike':
      return at(0.4)
    case 'bind':
      return at(e.chains ? 0.65 : 0.5)
    case 'hit':
      return at((HIT_IMPACT[e.damage ?? 'slashing'] ?? HIT_IMPACT.slashing)[e.crit ? 1 : 0])
    case 'drawn':
      return at(DRAWN_IMPACT[e.drawn?.motion ?? 'bloom'])
    case 'kinetic':
    case 'martial':
    case 'bardic':
    case 'feature':
    case 'arcane':
      return at(FORM_IMPACT[e.form ?? ''] ?? 0)
    default:
      return windupMs(e)
  }
}

/** Sounds of something being struck or going off: they belong to the moment it lands. */
const BLOWS = new Set([
  'explosion', 'fireball', 'meteor-swarm', 'thunder', 'thunder-far', 'lightning', 'frost', 'ice-barrage', 'ice-freeze', 'ice-wall', 'rock-throw', 'rock-wall', 'spell-impact', 'wave-attack', 'poison-hiss',
  'sword-hit', 'sword-parry', 'sword-miss', 'arrow-hit', 'arrow-blocked', 'punch', 'bite', 'force-hit', 'shield-block', 'critical', 'hammer', 'pop', 'coin', 'door-locked'
])
/** Sounds of magic being gathered: they start with the light on the caster. */
const GATHERS = new Set(['magic-cast', 'heal-chime', 'force-swell', 'songbird'])

/** When a spell's own sound should start, by what it is the sound of. */
export function soundMs(e: ResolvedEffect, ref: string): number {
  if (GATHERS.has(ref)) return 0
  // A shot's sound is its launch (the landing has a sound of its own), unless it is plainly the sound of the hit.
  if (e.recipe === 'projectile' && !/hit$|^punch$|^pop$|^explosion$/.test(ref)) return releaseMs(e)
  return BLOWS.has(ref) ? impactMs(e) : releaseMs(e)
}

/** When the second sound plays: a shot landing, a charged ray firing, a leap setting off. */
export const hitSoundMs = (e: ResolvedEffect): number => (e.recipe === 'beam' || e.recipe === 'drawn' ? impactMs(e) : windupMs(e) + e.duration)
