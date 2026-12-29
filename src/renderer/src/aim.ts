import type { SheetAction, SheetView } from '../../shared/sheet'
import { findSpellEntry, moveForAction, type SpellEntry } from '../../shared/spellBook'
import { weaponEffectFor } from '../../shared/effects'

/** Picking a target on the map for an attack or spell with an effect. The App provides the handler. */
type AimHandler = (label: string) => Promise<string | null>

let handler: AimHandler | null = null

export function setAimHandler(h: AimHandler | null): void {
  handler = h
}

/** Picking one of a few options (an element) before aiming. The App provides the handler. */
type ChoiceHandler = (label: string, options: readonly string[], prompt?: string) => Promise<string | null>

let chooser: ChoiceHandler | null = null

export function setChoiceHandler(h: ChoiceHandler | null): void {
  chooser = h
}

/** Ask the player to pick one option (prompt: what the banner asks, "pick the element" by default). Null when they skip, or when there is no map. */
export function requestChoice(label: string, options: readonly string[], prompt?: string): Promise<string | null> {
  return chooser ? chooser(label, options, prompt) : Promise.resolve(null)
}

/** Ask the player to click a target. Null when they skip, or when there is no map to aim on. */
export function requestAim(label: string): Promise<string | null> {
  return handler ? handler(label) : Promise.resolve(null)
}

/**
 * The attack or spell this sheet action uses, when it has an animation to play: its own effect,
 * or a spell the app knows. `attack`: it animates after the attack roll (hit or miss); `square`:
 * pick an empty square (a teleport).
 */
export function effectItemFor(
  sheet: SheetView,
  a: SheetAction
): { id: string; name: string; attack?: boolean; square?: boolean; self?: boolean; elements?: readonly string[] } | null {
  if (!sheet.editable) return null
  const what = a.type === 'roll' ? a.what : null
  if (what?.kind === 'attack') {
    const it = sheet.actions.find((x) => x.id === what.id)
    // A 2e move behind the attack (Elemental Blast): pick the element, and one or two actions.
    const move = it ? moveForAction(it.name) : null
    const choices = move ? moveChoices(move, it?.name) : undefined
    return it && (it.effect || weaponEffectFor(it) || move) ? { id: it.id, name: it.name, attack: true, ...(choices ? { elements: choices } : {}) } : null
  }
  if (what?.kind === 'spellAttack') {
    // Attack spells animate after the attack roll; other spells when cast.
    const it = sheet.spells.find((x) => x.id === what.id)
    const entry = it ? findSpellEntry(it.name) : null
    return it && (it.effect || entry) ? { id: it.id, name: it.name, attack: true, ...(entry?.elements ? { elements: entry.elements } : {}) } : null
  }
  if (a.type === 'cast') {
    const it = sheet.spells.find((x) => x.id === a.spell)
    if (!it) return null
    const entry = findSpellEntry(it.name)
    if (entry?.attack || it.attack) return null
    // Spells on yourself (Shield, Haste on you, Mirror Image) need no aim.
    const el = entry?.elements ? { elements: entry.elements } : {}
    if (entry?.aim === 'self') return { id: it.id, name: it.name, self: true, ...el }
    return it.effect || entry ? { id: it.id, name: it.name, square: !!entry?.teleport, ...el } : null
  }
  return null
}

/**
 * The picks for a move: its elements, and for a blast that can take two actions, each element with 2 actions too.
 * The sheet attack's own name narrows them: "Elemental Blast (Fire, ranged, 2 actions)" is fire with 2 actions only;
 * a water attack offers water, cold and acid but not fire.
 */
export function moveChoices(m: SpellEntry, actionName?: string): readonly string[] | undefined {
  if (!m.elements?.length) return undefined
  const n = (actionName ?? '').toLowerCase()
  let els: readonly string[] = m.elements
  if (/\bfire\b/.test(n) && els.includes('fire')) els = ['fire']
  else if (/\bwater\b/.test(n)) els = els.filter((e) => e !== 'fire')
  if (!m.gatherable) return els
  if (/\b2 actions?\b|two actions/.test(n)) return els.map((e) => `${e}, 2 actions`)
  return els.flatMap((e) => [e, `${e}, 2 actions`])
}
