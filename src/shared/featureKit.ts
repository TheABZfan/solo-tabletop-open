import type { BoonSign } from './effects'
import type { SpellEntry, SpellPart } from './spellBook'

/** The shared colours and helpers of the class-feature book (dndFeatures*.ts). */

export type C = [string, string]
export const RAGE: C = ['#d8261c', '#ffb0a0']
export const STEEL: C = ['#e8ecf2', '#ffffff']
export const BRASS: C = ['#d9a441', '#fff0c0']
export const GOLD: C = ['#ffd04a', '#fff8d8']
export const KI: C = ['#7fd6ff', '#f0fbff']
export const SHADOW: C = ['#3a2a5a', '#a58cff']
export const PSI: C = ['#a77bff', '#efe4ff']
export const HOLY: C = ['#ffe27a', '#fffbe8']
export const HEAL: C = ['#7ee0a1', '#e8fff0']
export const NATURE: C = ['#5fae3a', '#d8f5b0']
export const ROGUE: C = ['#e8dcb8', '#ffd86a']
export const VENOM: C = ['#7bbf3a', '#d6f59a']
export const NECRO: C = ['#6a2a7a', '#d0a0f0']
export const SPIRIT: C = ['#a8e6ff', '#ffffff']
export const FROST: C = ['#8fd8ff', '#f0fdff']
export const FIRE: C = ['#ff6a1a', '#ffd24a']
export const STORM: C = ['#8fc8ff', '#ffffff']
export const ARCANE: C = ['#a46cff', '#f0e2ff']
export const DUST: C = ['#9a8c74', '#e8dcc0']
export const STONE: C = ['#a08a6a', '#e8dcc0']
export const BLOOD: C = ['#8a0f1e', '#ff6060']
export const CHAOS: C = ['#ff5ab4', '#9af0ff']
export const SUN: C = ['#ffcf4a', '#fff6d0']
export const DRAGON: C = ['#e05a1a', '#ffd27a']

// Aura looks: aura:N picks what swirls in it (looks.ts AURA_MOTIFS).
export const MOTIF = { flames: 1, lightning: 2, frost: 3, leaves: 4, holy: 5, shadow: 6, runes: 7, wind: 8, stone: 9, psychic: 10, blade: 11, spores: 12, stars: 13, heat: 14, water: 15, cogs: 16 } as const

/** One part of a feature (a class feature form by default). */
export type Form = NonNullable<SpellPart['form']>
export const fx = (form: Form, c: C, label: string, more: Partial<SpellPart> = {}): SpellPart => ({ recipe: 'feature', form, color: c[0], color2: c[1], label, ...more })
export const mv = (form: Form, c: C, label: string, more: Partial<SpellPart> = {}): SpellPart => ({ recipe: 'martial', form, color: c[0], color2: c[1], label, ...more })
export const bd = (form: Form, c: C, label: string, more: Partial<SpellPart> = {}): SpellPart => ({ recipe: 'bardic', form, color: c[0], color2: c[1], label, ...more })
export const self = (p: SpellPart): SpellPart => ({ ...p, at: 'caster' })

export type Feat = Omit<SpellEntry, 'level' | 'verb' | 'feature'> & { level?: number; verb?: string }
export const group = (cls: string, subclass: string | undefined, list: Feat[]): SpellEntry[] =>
  list.map((f) => ({ ...f, level: f.level ?? 1, verb: f.verb ?? 'uses', feature: { class: cls, ...(subclass ? { subclass } : {}) } }))
export const MOON: C = ['#cfe0ff', '#ffffff']
export const SEA: C = ['#2f8fd8', '#d8f3ff']
export const STARS: C = ['#bcd0ff', '#ffffff']
export const SPORE: C = ['#8a9a4a', '#e0f0a0']
export const TWILIGHT: C = ['#8a6ad0', '#f0e0ff']
export const GRAVE: C = ['#5a5a70', '#d8d8f0']
export const FEY: C = ['#ff8ac8', '#f0f8ff']
export const RADIANT: C = ['#fff3b0', '#ffffff']

/** A ring of holy (or other) light rolling out from the user: Turn Undead, Divine Sense. */
export const wave = (c: C, radius: number, label: string, more: Partial<SpellPart> = {}): SpellPart => self({ recipe: 'nova', color: c[0], color2: c[1], radius, ring: true, glow: 1.6, particles: 'motes', particleCount: 90, shake: 0.3, duration: 1100, label, ...more })
/** A set piece (recipe arcane) in the feature's colours; the most used features have one of their own (signatureFx.ts). */
export const arc = (form: Form, c: C, label: string, more: Partial<SpellPart> = {}): SpellPart => ({ recipe: 'arcane', form, color: c[0], color2: c[1], label, particles: 'motes', ...more })
/** A sign of light that sinks into a creature (boonFx.ts): the features that change something about it without a bang. */
export const boon = (sign: BoonSign, c: C, label: string, more: Partial<SpellPart> = {}): SpellPart => arc('boon', c, label, { variant: sign, sound: 'magic-cast', ...more })
/** A rune circle that turns and flares on a creature or the user. */
export const sigil = (c: C, label: string, more: Partial<SpellPart> = {}): SpellPart => ({ recipe: 'glyph', color: c[0], color2: c[1], radius: 3, particles: 'motes', particleCount: 24, glow: 1.4, duration: 800, label, ...more })
/** A lit weapon arc across the creature hit (Divine Strike, Radiant Strikes, Primal Strike). */
export const blaze = (c: C, label: string, particles: SpellPart['particles'] = 'motes', more: Partial<SpellPart> = {}): SpellPart => ({ recipe: 'strike', color: c[0], color2: c[1], particles, particleCount: 40, glow: 1.6, shake: 0.3, label, sound: 'sword-hit', ...more })
/** A shell forming round a creature. */
export const shell = (c: C, shape: NonNullable<SpellPart['shape']>, label: string, more: Partial<SpellPart> = {}): SpellPart => ({ recipe: 'ward', shape, color: c[0], color2: c[1], glow: 1.3, particles: 'motes', particleCount: 24, duration: 800, label, ...more })
/** Healing light rising off a creature. */
export const mend = (c: C, label: string, more: Partial<SpellPart> = {}): SpellPart => ({ recipe: 'feature', form: 'ripple', variant: 'heal', color: c[0], color2: c[1], label, sound: 'heal-chime', ...more })
