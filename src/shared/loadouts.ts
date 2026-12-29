/**
 * Loadouts: what a person holds, weapon by weapon, so that their sprite follows the weapon in hand. The app works
 * them out from the attacks and the inventory on a sheet; the player's own ones and their corrections are kept on the sheet
 * (`loadouts`), beside the one in hand (`loadout`). Only the hands and the back change: body, armour and colours are
 * always those of the character's own sprite, the "usual" look here. The weapon that sprite was drawn with keeps the
 * hands it was drawn with.
 *
 * "Equipped" on the sheet doesn't say what is in hand (people tick every weapon they carry), except for a shield.
 */

import { z } from 'zod'
import type { Opts } from './creatures/kit'
import { ARSENAL_WEAPONS } from './creatures/arsenal'
import { OFFHAND, PEOPLE_WEAPONS, SHIELDS, twoHanded } from './creatures/gear'
import { categoryOf } from './itemCategory'
import { WEAPONS, alike, readLook } from './spriteWords'

export const LoadoutSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(60),
  weapon: z.string().max(40),
  /** Left out: worked out as for any other weapon. */
  offhand: z.string().max(40).optional(),
  shield: z.string().max(40).optional(),
  oneHanded: z.boolean().optional(),
  /** One they made themselves: the loadout whose weapon it uses, so that its attacks count for this one too. */
  from: z.string().max(64).optional(),
  /** The player took it off the row. An attack with it still puts it in hand. */
  hidden: z.boolean().optional()
})
export type SavedLoadout = z.infer<typeof LoadoutSchema>

export interface Loadout extends SavedLoadout {
  /** The attacks on the sheet made with it. */
  actions: string[]
  /** The weapon the character's own sprite was drawn with. */
  usual?: true
  /** Saved on the sheet: their own, or a correction. */
  saved?: true
  /** The weapon has left the inventory (its attack is still on the sheet). */
  gone?: true
}

/** A loadout as the window sees it. */
export interface LoadoutView extends Pick<Loadout, 'id' | 'name' | 'weapon' | 'offhand' | 'shield' | 'oneHanded' | 'from'> {
  held?: true
  saved?: true
  hidden?: true
}

/** What the loadouts need of a sheet. */
export interface Armed {
  actions: { id: string; name: string; attack?: string | number; ammo?: string }[]
  inventory: { id: string; name: string; qty: number; equipped?: boolean; category?: string }[]
  /** Javelins are often counted here instead of in the pack. */
  resources?: { name: string; max: number }[]
  loadouts?: SavedLoadout[]
  loadout?: string
}

/** Weapons put away: always there. */
export const AWAY = 'weapons-away'

// ---------------------------------------------------------------- reading a weapon from its name

const DRAWN = new Set<string>(PEOPLE_WEAPONS)
const NOT_ARMS = new Set(['none', 'torch', 'pitchfork', 'basket', 'sack', 'lantern', 'broom', 'book'])
/** Drawings that are weapons first. */
const ARMS = [...new Set<string>([...WEAPONS, ...ARSENAL_WEAPONS, ...PEOPLE_WEAPONS.slice(0, PEOPLE_WEAPONS.indexOf('torch'))])].filter((w) => DRAWN.has(w) && !NOT_ARMS.has(w)).sort((a, b) => b.length - a.length)
/** The weapons a loadout can be drawn with, by name. */
export const WEAPON_DRAWINGS: readonly string[] = [...ARMS].sort()
const EXACT = new RegExp(`(?<![\\w-])(${ARMS.map((w) => w.replace(/-/g, '[- ]?')).join('|')})s?(?![\\w-])`)
const byWords = new Map(ARMS.map((w) => [w.replace(/-/g, ''), w]))
/** Weapons of the rules without a drawing of their own, by the nearest. */
const NEAREST: [RegExp, string][] = [
  [/\bgreat ?clubs?\b/, 'club'],
  [/\bwar ?picks?\b|\bpicks?\b/, 'battleaxe'],
  [/\bhammers?\b/, 'warhammer']
]
/** Drawings that are thrown when they are used at a distance. */
const THROWN = new Set(['javelin', 'pilum', 'spear', 'trident', 'dagger', 'pugio', 'handaxe', 'starknife', 'warhammer', 'club', 'net', 'sickle', 'main-gauche'])

const seen = new Map<string, string | undefined>()

function read(text: string): string | undefined {
  const exact = EXACT.exec(text)?.[1]
  if (exact) return byWords.get(exact.replace(/[- ]/g, ''))
  const near = NEAREST.find(([re]) => re.test(text))?.[1]
  return near ?? readLook(text).held.find((w) => ARMS.includes(w))
}

/**
 * The drawing for a weapon's name; undefined when it names none ("Claws", "Elemental Blast"). A name of its own
 * comes first (Rimebrand, kama), then what the brackets say ("Crow (+2 longsword)"), then the rest of the name.
 */
export function weaponIn(name: string): string | undefined {
  const key = name.toLowerCase()
  if (seen.has(key)) return seen.get(key)
  const main = key.replace(/\([^)]*\)/g, ' ').replace(/\*/g, ' ')
  const exact = EXACT.exec(main)?.[1]
  const out = (exact && byWords.get(exact.replace(/[- ]/g, ''))) || [...key.matchAll(/\(([^)]*)\)/g)].map((m) => read(m[1])).find(Boolean) || read(main)
  if (seen.size > 3000) seen.clear()
  seen.set(key, out)
  return out
}

/** Whether using this drawing at a distance means throwing it. */
export const isThrown = (weapon: string): boolean => THROWN.has(weapon)

/** The name without what stands in brackets: "Crow (+2 longsword, rare)" is Crow. */
export function shortName(name: string): string {
  const s = name.replace(/\([^)]*\)/g, ' ').replace(/\*/g, '').replace(/\s+/g, ' ').trim()
  return (s || name).slice(0, 60)
}

/** The name without its bonus either, to know the same weapon in an attack and in the pack. */
const core = (name: string): string => shortName(name).toLowerCase().replace(/,?\s*\+\d+/g, '').replace(/s$/, '').trim()

const slug = (s: string): string => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'weapon'

// ---------------------------------------------------------------- the loadouts of a sheet

/** Whether the pack holds this very weapon (by its name, or drawn the same). */
export const inPack = (s: Pick<Armed, 'inventory'>, l: Pick<Loadout, 'name' | 'weapon'>): boolean => s.inventory.some((i) => i.qty > 0 && (core(i.name) === core(l.name) || weaponIn(i.name) === l.weapon))

/** The shield on the arm now: the sprite's own or the one in the pack, as the Equipped ticks say. */
export function shieldNow(s: Pick<Armed, 'inventory'> | undefined, base: Opts): string {
  const own = String(base.shield ?? 'none')
  const shields = (s?.inventory ?? []).filter((i) => i.qty > 0 && /\b(shield|buckler|targe|pavise)\b/i.test(shortName(i.name)) && !/\bbrooch|\bring|\bspell/i.test(i.name))
  const up = shields.find((i) => i.equipped)
  if (up) return own !== 'none' ? own : String(readLook(up.name).options.shield ?? 'round')
  return shields.length && shields.every((i) => i.equipped === false) ? 'none' : own
}

/** Every loadout of a character: the app's, corrected by what is saved on the sheet, then their own. */
export function loadoutsOf(s: Armed, base: Opts): Loadout[] {
  const out: Loadout[] = []
  const ids = new Set<string>([AWAY])
  const add = (name: string, weapon: string, actions: string[], gone?: true): void => {
    let id = slug(core(name))
    for (let n = 2; ids.has(id); n++) id = `${slug(core(name))}-${n}`
    ids.add(id)
    out.push({ id, name: shortName(name), weapon, actions, ...(gone ? { gone } : {}) })
  }
  const pack = s.inventory
    .filter((i) => i.qty > 0 && ['weapons', 'magic', 'gear'].includes(categoryOf(i)))
    .map((i) => ({ core: core(i.name), name: i.name, weapon: weaponIn(i.name), equipped: i.equipped }))
    .filter((i): i is typeof i & { weapon: string } => !!i.weapon)
  const same = (i: (typeof pack)[number], c: string, weapon: string): boolean => i.weapon === weapon || alike(i.weapon, weapon) || i.core === c || i.core.includes(c) || c.includes(i.core)
  const counted = (s.resources ?? []).filter((r) => r.max > 0).map((r) => weaponIn(r.name))
  for (const a of s.actions) {
    if (a.attack === undefined || a.attack === '') continue
    const c = core(a.name)
    // "Slam with Answer": the weapon is known by the name it has in the pack.
    const weapon = weaponIn(a.name) ?? pack.find((i) => c.split(/\s+/).includes(i.core))?.weapon
    if (!weapon) continue
    const twin = out.find((l) => slug(core(l.name)) === slug(c))
    if (twin) twin.actions.push(a.id)
    else add(a.name, weapon, [a.id], pack.length && !a.ammo && !counted.includes(weapon) && !pack.some((i) => same(i, c, weapon)) ? true : undefined)
  }
  // Weapons in the pack that no attack on the sheet stands for.
  for (const i of pack) if (!out.some((l) => l.weapon === i.weapon || core(l.name) === i.core)) add(i.name, i.weapon, [])

  // The one the character's own sprite was drawn with: the same weapon, one much like it, or the only one there is.
  const drawn = String(base.weapon ?? 'longsword')
  const exact = out.filter((l) => l.weapon === drawn)
  const worn = exact.find((l) => pack.some((i) => i.equipped && i.core === core(l.name)))
  const usual = drawn === 'none' ? undefined : (worn ?? exact[0] ?? out.find((l) => alike(l.weapon, drawn)) ?? (out.length === 1 ? out[0] : undefined))
  if (usual) {
    usual.usual = true
    usual.weapon = drawn
  }
  out.push({ id: AWAY, name: 'Weapons away', weapon: 'none', actions: [], ...(drawn === 'none' ? { usual: true as const } : {}) })
  for (const v of s.loadouts ?? []) {
    if (!DRAWN.has(v.weapon)) continue
    const at = out.findIndex((l) => l.id === v.id)
    if (at >= 0) out[at] = { ...out[at], ...v, actions: out[at].actions, saved: true }
    else {
      const from = v.from ? out.find((l) => l.id === v.from) : undefined
      out.splice(out.length - 1, 0, { ...v, saved: true, actions: from?.actions ?? [], ...(from?.gone ? { gone: true as const } : {}) })
    }
  }
  return out
}

/** The loadout in hand: the one the sheet names, else the usual one (undefined: the sprite as it was drawn). */
export function heldLoadout(all: Loadout[], id: string | undefined): Loadout | undefined {
  return (id ? all.find((l) => l.id === id) : undefined) ?? all.find((l) => l.usual)
}

/** The loadout an attack is made with. The one in hand counts when it holds that weapon in either hand. */
export function loadoutFor(all: Loadout[], held: Loadout | undefined, attack: { id?: string; name: string }): Loadout | undefined {
  const uses = (l: Loadout): boolean => !!attack.id && l.actions.includes(attack.id)
  if (held && uses(held)) return held
  const weapon = weaponIn(attack.name)
  if (held && weapon && held.offhand === weapon) return held
  return all.find((l) => uses(l) && !l.from) ?? (weapon ? all.find((l) => l.weapon === weapon) : undefined)
}

/** The person options of a sprite with these hands. `bow`: they carry a bow or crossbow, so its quiver stays on the back. */
export function withHands(base: Opts, l: Pick<Loadout, 'weapon' | 'offhand' | 'shield' | 'oneHanded' | 'usual' | 'saved'> | undefined, shield: string, bow = false): Opts {
  if (!l || (l.usual && !l.saved)) return shield === String(base.shield ?? 'none') ? base : { ...base, shield }
  const offhand = l.offhand && (OFFHAND as readonly string[]).includes(l.offhand) ? l.offhand : 'none'
  const arm = l.shield && (SHIELDS as readonly string[]).includes(l.shield) ? l.shield : offhand !== 'none' && shield !== 'floating' ? 'none' : shield
  const shoots = /bow/.test(l.weapon)
  const back = base.back === undefined || base.back === 'auto' ? (bow && !shoots ? 'quiver' : 'auto') : shoots && base.back === 'none' ? 'auto' : base.back
  return {
    ...base,
    weapon: l.weapon,
    offhand,
    shield: arm,
    oneHanded: !!l.oneHanded && twoHanded(l.weapon),
    // The glow belongs to the weapon the sprite was drawn with.
    lit: l.weapon === base.weapon ? base.lit : false,
    back,
    ...(l.weapon === 'none' && arm !== 'none' && arm !== 'floating' ? { shieldOn: 'back' } : {})
  }
}

/** A sheet's character with a loadout in hand (the one the sheet names unless another is given). */
export function armedOptions(s: Armed, base: Opts, id = s.loadout): Opts {
  const all = loadoutsOf(s, base)
  return withHands(base, heldLoadout(all, id), shieldNow(s, base), all.some((l) => !l.gone && /bow/.test(l.weapon)))
}

/** Someone without a loadout of their own (an enemy, a passer-by) with this weapon drawn. */
export function drawnOptions(s: Pick<Armed, 'inventory'> | undefined, base: Opts, weapon: string | undefined): Opts {
  const usual = String(base.weapon ?? 'longsword')
  const same = !weapon || weapon === usual || alike(weapon, usual)
  return withHands(base, same ? undefined : { weapon }, shieldNow(s, base), /bow/.test(usual))
}

/** What the window shows of them. */
export function loadoutViews(all: Loadout[], held: Loadout | undefined): LoadoutView[] {
  return all
    .filter((l) => !l.gone || l === held)
    .map(({ id, name, weapon, offhand, shield, oneHanded, from, saved, hidden }) => ({ id, name, weapon, ...(offhand ? { offhand } : {}), ...(shield ? { shield } : {}), ...(oneHanded ? { oneHanded } : {}), ...(from ? { from } : {}), ...(saved ? { saved } : {}), ...(hidden ? { hidden } : {}), ...(id === held?.id ? { held: true as const } : {}) }))
}
