import type { LookId } from './looks'
import type { SpellEntry, SpellLook, SpellPart } from './spellBook'
import { fx, arc, NATURE, type Opts, type Pal, SLEEPY, slug, WATER } from './spellParts'

/** Building blocks for the 2e spell lists (pf2eFocusSpells.ts, pf2eSpells.ts). */

/** What one degree of a save leaves: "conditions, by commas; a note; rounds". An empty string leaves nothing. */
type Left = string
export interface More {
  /** The save; `basic` when the text says basic (a success still hurts). */
  sv?: 'Fortitude' | 'Reflex' | 'Will'
  basic?: boolean
  /** What a success, a failure and a critical failure leave. */
  deg?: [Left, Left, Left]
  /** The look a status wears; with deg it goes on by degree, without it on whoever was reached. */
  look?: LookId
  color?: string
  /** Its name (default: the spell's), how long it lasts in rounds, and what it does. */
  st?: string
  rounds?: number
  fx?: string
  cond?: string[]
  /** The status goes on the caster. */
  self?: boolean
  onHit?: boolean
  attack?: boolean
  /** A ready-made zone (auras.ts) with 2e's own name, note and size in feet; follow: it goes with the caster. */
  aura?: [preset: string, name?: string, note?: string, size?: number]
  follow?: boolean
  al?: string[]
  gm?: string
  push?: SpellEntry['push']
  teleport?: SpellEntry['teleport']
  again?: SpellPart[]
}

export const TIME: Pal = ['#d8b04a', '#fff3c0']
export const LUCK: Pal = ['#f2c94c', '#fff3c0']
export const SONG: Pal = ['#f2c94c', '#fff3c0']
export const STAR: Pal = ['#cfd8ff', '#ffffff']
export const FLESH: Pal = ['#c86a6a', '#ffd8d0']
export const STONE: Pal = ['#8a8478', '#e0dad0']
export const QI: Pal = ['#5ad0e0', '#eaffff']
export const VOID: Pal = ['#3a2a52', '#b89ae8']
export const GRAVITY: Pal = ['#8a7ad0', '#e8e0ff']
export const PRIMAL: Pal = ['#ff8a4a', '#bfe8ff']
export const LEAF: Pal = NATURE
export const SEA: Pal = WATER
export const DREAM: Pal = SLEEPY

export const me = { at: 'caster' } as const
export const spot = { at: 'point' } as const

type Bits = Opts['particles']
export const bolt = (c: Pal, particles: Bits, sound: string, o: Opts = {}): SpellPart => fx('projectile', c, { head: 'orb', size: 0.9, trail: true, glow: 1.4, particles, particleCount: 36, sound: 'magic-cast', hitSound: sound, ...o })
export const ray = (c: Pal, particles: Bits, sound: string, o: Opts = {}): SpellPart => fx('beam', c, { width: 2, wobble: 0.2, glow: 1.6, particles, particleCount: 50, duration: 800, sound, ...o })
export const line = (c: Pal, length: number, particles: Bits, sound: string, o: Opts = {}): SpellPart => fx('beam', c, { width: 5, length, wobble: 0.2, glow: 1.6, particles, particleCount: 160, shake: 0.4, power: 'big', duration: 1200, sound, ...o })
export const blast = (c: Pal, radius: number, particles: Bits, sound: string, o: Opts = {}): SpellPart =>
  fx('burst', c, { at: 'point', radius, glow: 1.6, particles, particleCount: Math.min(300, 60 + radius * 6), shake: radius >= 15 ? 0.5 : 0.15, duration: radius >= 15 ? 1400 : 900, sound, ...(radius >= 20 ? { power: 'big' as const } : {}), ...o })
export const ringOut = (c: Pal, radius: number, particles: Bits, sound: string, o: Opts = {}): SpellPart => fx('nova', c, { at: 'caster', radius, ring: true, glow: 1.5, particles, particleCount: Math.min(260, 50 + radius * 4), duration: 1100, sound, ...o })
export const spray = (c: Pal, length: number, particles: Bits, sound: string, o: Opts = {}): SpellPart => fx('cone', c, { length, glow: 1.4, particles, particleCount: 150, duration: 1200, sound, ...o })
export const pillar = (c: Pal, o: Opts = {}): SpellPart => fx('pillar', c, { radius: 3, glow: 1.6, particles: 'motes', particleCount: 60, duration: 1000, sound: 'heal-chime', ...o })
export const ward = (c: Pal, o: Opts = {}): SpellPart => fx('ward', c, { shape: 'bubble', glow: 1.3, particles: 'motes', particleCount: 30, duration: 1000, sound: 'heal-chime', ...o })
export const song = (form: NonNullable<SpellPart['form']>, c: Pal, o: Opts = {}): SpellPart => fx('bardic', c, { form, sound: 'songbird', ...o })
export const trick = (form: NonNullable<SpellPart['form']>, c: Pal, o: Opts = {}): SpellPart => fx('feature', c, { form, ...o })
export const move = (form: NonNullable<SpellPart['form']>, c: Pal, o: Opts = {}): SpellPart => fx('martial', c, { form, ...o })

const DEGREES = ['success', 'failure', 'critical failure'] as const
function degreesOf(deg: [Left, Left, Left]): NonNullable<SpellLook['degrees']> {
  const out: NonNullable<SpellLook['degrees']> = {}
  for (const [i, d] of deg.entries()) {
    if (!d) continue
    const [conds, effect, rounds] = d.split(';').map((x) => x.trim())
    out[DEGREES[i]] = { ...(conds ? { conditions: conds.split(',').map((x) => x.trim()) } : {}), ...(effect ? { effect } : {}), ...(rounds ? { rounds: Number(rounds) } : {}) }
  }
  return out
}

/** One entry. Aim: s the caster, c a creature, p a square. */
export function p(name: string, level: number, aim: 's' | 'c' | 'p', parts: SpellPart[], m: More = {}): SpellEntry {
  const perTarget = !!m.sv && aim === 'c'
  const look: SpellLook | undefined = m.look && {
    look: m.look,
    name: m.st ?? name,
    ...(m.color ? { color: m.color } : {}),
    ...(m.self ? { self: true } : {}),
    ...(m.onHit ? { onHit: true } : {}),
    ...(m.rounds ? { rounds: m.rounds } : {}),
    ...(m.fx ? { effect: m.fx } : {}),
    ...(m.cond ? { conditions: m.cond } : {}),
    ...(m.deg ? { degrees: degreesOf(m.deg) } : {})
  }
  return {
    id: `pf-${slug(name)}`,
    name,
    system: 'pf2e',
    level,
    aim: aim === 's' ? 'self' : aim === 'c' ? 'creature' : 'point',
    parts,
    ...(m.al ? { aliases: m.al } : {}),
    ...(m.sv ? { pfSave: m.sv } : {}),
    ...(perTarget ? { saveFirst: true, unaffectedOn: m.basic || m.deg?.[0] ? ('critical success' as const) : ('success' as const) } : {}),
    ...(m.attack ? { attack: 'spell' as const } : {}),
    ...(look ? { look } : {}),
    // The ready-made zones carry 5e's rules in their note: 2e's go in instead.
    ...(m.aura ? { aura: { preset: m.aura[0], on: m.follow ? ('caster' as const) : ('point' as const), name: m.aura[1] ?? name, note: m.aura[2] ?? '', ...(m.aura[3] ? { size: m.aura[3] } : {}) } } : {}),
    ...(m.push ? { push: m.push } : {}),
    ...(m.teleport ? { teleport: m.teleport } : {}),
    ...(m.again ? { again: m.again } : {}),
    ...(m.gm ? { gm: m.gm } : {})
  }
}

/** Calling a creature to the square. */
export const summon = (name: string, level: number, c: Pal, particles: Bits, sound = 'magic-cast', o: Opts = {}): SpellEntry =>
  p(name, level, 'p', [arc('summon', c, { at: 'point', radius: 5, particles, sound, ...(level >= 5 ? { radius: 10, power: 'big' } : {}), ...o })], { gm: 'Then place the summoned creature on the square.' })

/** Turning into something: a battle form. */
export const form = (name: string, level: number, c: Pal, particles: Bits, what: string, sound = 'growl', o: Opts = {}): SpellEntry =>
  p(name, level, 's', [arc('transform', c, { at: 'caster', particles, size: level >= 4 ? 1.5 : 1.2, sound, ...(level >= 5 ? { power: 'big' } : {}), ...(level >= 8 ? { power: 'epic' } : {}), ...o })], {
    look: 'empowered',
    color: c[0],
    self: true,
    rounds: 10,
    fx: `in battle form: ${what}`,
    gm: 'Swap its token art for the form afterwards if it lasts.'
  })

/** What a 5e spell shows on a failure always plays here: the app marks the ones who shook it off by the degree. */
function borrow(parts: SpellPart[], perTarget: boolean): SpellPart[] {
  const plain = ({ when: _when, ...rest }: SpellPart): SpellPart => rest
  const shown = parts.filter((x) => x.when !== 'saved')
  const out = shown.filter((x) => perTarget || x.when !== 'failed')
  return (out.length ? out : shown).map((x) => (x.when === 'failed' ? plain(x) : x))
}

export type Like = (name: string, level: number, of: string, m?: More) => SpellEntry

/** The same spell under 5e's name `of`: its animation, zone and later uses, with 2e's rules on it. */
export const likeFrom =
  (dnd: (name: string) => SpellEntry | undefined): Like =>
  (name, level, of, m = {}) => {
    const e = dnd(of)
    if (!e) throw new Error(`2e's ${name}: no 5e spell ${of}`)
    const own = p(name, level, e.aim === 'self' ? 's' : e.aim === 'creature' ? 'c' : 'p', borrow(e.parts, !!m.sv && e.aim === 'creature'), m)
    const L = e.look
    // Only a look every target gets: what a save leaves is 2e's own.
    const keepLook = L && !own.look && !L.onFail && !L.status && !m.sv
    return {
      ...own,
      ...(e.again ? { again: borrow(e.again, true) } : {}),
      ...(e.rays ? { rays: e.rays } : {}),
      ...(e.teleport && !own.teleport ? { teleport: e.teleport } : {}),
      ...(e.aura && !own.aura ? { aura: { preset: e.aura.preset, on: e.aura.on, name, note: '' } } : {}),
      ...(keepLook ? { look: { look: L.look, name, ...(L.color ? { color: L.color } : {}), ...(L.self ? { self: true } : {}), ...(L.count ? { count: L.count } : {}) } } : {})
    }
  }
