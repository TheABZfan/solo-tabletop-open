import type { BoonSign } from './effects'
import type { SpellEntry, SpellLook, SpellPart } from './spellBook'

/** Colours and building blocks for the spell lists (spellLibrary.ts, greatSpells.ts). */

export type Pal = readonly [string, string]
export const FIRE: Pal = ['#ff6a1a', '#ffd24a']
export const HELL: Pal = ['#4fdc3a', '#d8ff9a']
export const FROST: Pal = ['#8fd8ff', '#f0fdff']
export const LIGHTNING: Pal = ['#9fd4ff', '#ffffff']
export const THUNDER: Pal = ['#b9c6ff', '#ffffff']
export const ACID: Pal = ['#9bd13a', '#e5ff8a']
export const POISON: Pal = ['#7bbf3a', '#d6f59a']
export const NECRO: Pal = ['#3f7a3a', '#b8f0a0']
export const RADIANT: Pal = ['#ffe27a', '#fffbe8']
export const HEAL: Pal = ['#7ee0a1', '#e8fff0']
export const ARCANE: Pal = ['#a46cff', '#f0e2ff']
export const FORCE: Pal = ['#b8a8ff', '#f4f0ff']
export const PSYCHIC: Pal = ['#c27dff', '#f3dcff']
export const CHARM: Pal = ['#ff6ab0', '#ffd8ec']
export const CURSE: Pal = ['#8a3ad0', '#e8c8ff']
export const SHADOW: Pal = ['#4a2a6a', '#b89ae8']
export const DARK: Pal = ['#0c0814', '#3a2458']
export const NATURE: Pal = ['#5a9a2a', '#c8f07a']
export const EARTH: Pal = ['#8a7a5a', '#e0d0b0']
export const WATER: Pal = ['#2f7fc0', '#bfe8ff']
export const WIND: Pal = ['#cfe6ff', '#ffffff']
export const ILLUSION: Pal = ['#9fb8ff', '#f0f4ff']
export const MOON: Pal = ['#bcd8ff', '#ffffff']
export const BLOOD: Pal = ['#d8262c', '#ffb0a8']
export const SAND: Pal = ['#c8b48a', '#f4ead2']
export const GOLD: Pal = ['#f2c94c', '#fff3c0']
export const SPELLFIRE: Pal = ['#ffc94a', '#ffffff']
export const STEEL: Pal = ['#c9d2dc', '#ffffff']
/** Conjured weapons: darker steel, so a rain of them doesn't wash the map white. */
export const BLADES: Pal = ['#6f7b88', '#d6dee6']
export const FEY: Pal = ['#d08aff', '#ffe8ff']
export const FIEND: Pal = ['#d8261c', '#ffb060']
export const DIVINE: Pal = ['#ffe9a8', '#ffffff']
export const MIST: Pal = ['#b8c2cc', '#eef2f5']
export const SLEEPY: Pal = ['#b89aff', '#fff0c8']

export type Opts = Omit<SpellPart, 'recipe' | 'color' | 'color2'>
/** A great-spell set piece (recipe arcane). */
export const arc = (form: NonNullable<SpellPart['form']>, c: Pal, o: Opts = {}): SpellPart => ({ recipe: 'arcane', form, color: c[0], color2: c[1], ...o })
/** Another recipe in the spell's colours. */
export const fx = (recipe: NonNullable<SpellPart['recipe']>, c: Pal, o: Opts = {}): SpellPart => ({ recipe, color: c[0], color2: c[1], ...o })
/** A sign of light that sinks into a creature (boonFx.ts): the small spells that change something about it. */
export const boon = (sign: BoonSign, c: Pal, o: Opts = {}): SpellPart => arc('boon', c, { variant: sign, particles: 'motes', sound: 'magic-cast', ...o })
/** A glowing seed of the spell flying to the target. */
export const seed = (c: Pal, o: Opts = {}): SpellPart => fx('projectile', c, { head: 'none', size: 0.8, trail: true, glow: 1.4, particles: 'motes', particleCount: 26, impact: false, sound: 'magic-cast', ...o })
/** The set piece when the save fails, and the same one shaken off (miss) when it succeeds. */
export const onSave = (form: NonNullable<SpellPart['form']>, c: Pal, o: Opts = {}): SpellPart[] => [
  { ...arc(form, c, o), when: 'failed' },
  { ...arc(form, c, { ...o, miss: true, sound: 'sword-miss' }), when: 'saved' }
]
/** A big glyph flaring on the caster first (the casting itself). */
export const cast = (c: Pal, o: Opts = {}): SpellPart => fx('glyph', c, { at: 'caster', radius: 5, particles: 'runes', particleCount: 30, glow: 1.4, duration: 800, sound: 'magic-cast', ...o })

export const slug = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export type Extra = Omit<Partial<SpellEntry>, 'name' | 'level' | 'aim' | 'parts'>
export const S = (name: string, level: number, aim: SpellEntry['aim'], parts: SpellPart[], o: Extra = {}): SpellEntry => ({ id: slug(name), name, level, aim, parts, ...o })
export const look = (l: SpellLook): SpellLook => l
