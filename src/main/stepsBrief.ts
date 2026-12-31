import { z } from 'zod'
import { StepSchema } from './steps'

// The GM reads every tool's description on every turn, and play_sequence repeats the fields of a dozen other tools.
// So the GM is shown a short version of the steps (every step and field name, few explanations), while what it sends
// is still checked against the full StepSchema. gm_guide "step-<type>" gives the full explanation of one step, made
// from the same schema so the two can't drift apart.

type Json = { [key: string]: unknown }

/** Steps that take the same fields as a tool of their own, where each field is explained. */
const OWN_TOOL: Record<string, string> = {
  effect: 'play_effect',
  aura: 'add_aura',
  move_aura: 'move_aura',
  status: 'add_status',
  cast_spell: 'cast_spell',
  teleport: 'teleport',
  change_floor: 'change_floor',
  show_floor: 'show_floor',
  spell_action: 'spell_action',
  loot: 'place_loot',
  identify: 'identify_item',
  travel: 'travel',
  view: 'show_view',
  sound: 'play_sound',
  ambience: 'set_ambience',
  music: 'play_music',
  cue: 'fire_cue',
  random_table: 'roll_table',
  oracle: 'ask_oracle'
}

/** What is worth saying about those steps (and two long ones) all the same: the fields that decide whether a turn plays right. */
const HINTS: Record<string, Record<string, string>> = {
  effect: {
    preset: 'Built in (gm_guide step-effect lists them), or your own',
    from: 'Caster: token or square',
    to: 'Target; where a cone points',
    at: 'burst: the centre',
    miss: 'From the attack roll',
    crit: 'Only on a critical hit',
    form: 'Comes with the preset'
  },
  aura: {
    preset: 'gm_guide step-aura lists them; the fields below override it',
    on: 'Follow this token',
    at: 'Or stay on this square',
    size: 'Feet: radius, side of a square, or length',
    toward: 'cone/line: where it points',
    rounds: '1 minute = 10',
    concentration: 'Ends with concentration',
    hidden: 'Only you know it is there',
    note: 'Yours: save and damage'
  },
  status: {
    preset: 'gm_guide step-status lists them; the fields below override it',
    caster: 'Its turn clocks the rounds; it concentrates',
    targets: 'Tokens or sheets; {target, save_bonus} without a sheet',
    con_save: "The caster's Constitution save bonus when it has no sheet",
    rounds: '1 minute = 10',
    save: 'The repeating save; dc is needed, also with a preset',
    aura: 'An aura that goes with it: the fields of an aura step',
    look: 'A lasting look on the targets; presets have one'
  },
  cast_spell: {
    target: 'The creature (or a square for area spells)',
    targets: 'Several; one entry per dart or ray',
    at: 'Where an area spell, a creation or a teleport goes',
    toward: 'Cones and lines: where it points',
    hit: 'Only when you already rolled; else the app rolls the attack first',
    ac: "When the target's token and sheet don't have one",
    save_dc: 'Spells with a save: the app rolls the saves',
    saved: 'When the save was already rolled (one per target)',
    degree: '2e saves already rolled',
    damage: '"8d6 fire": the app rolls it, halves it on a save, minds criticals and resistances, takes off the HP',
    on_save: 'Default half',
    dc: '2e skill actions: the DC they are rolled against',
    beast: 'Wild Shape: the beast form',
    again: 'A later use, not a new casting'
  },
  attack: {
    weapon: "On the attacker's sheet; without one its name, attack_bonus and damage",
    damage: '"2d6+4 slashing + 1d6 fire"',
    mode: 'Leave out: worked out from conditions, sight and range',
    to_hit: '"+1d4" (Bless). Not cover, flanking or the multiple attack penalty',
    extra_damage: '"2d8 radiant" (smite)',
    defences: 'When the app asks: "resist fire 5; immune poison" or "none"',
    gets_past: '["silver"], ["magical"] or []',
    no_reaction: "Don't stop on a hit for reactions",
    hit: 'After a stop: how it ends'
  },
  damage: {
    what: '"Fire Breath"',
    damage: 'One roll for all: "8d6 fire", or already rolled: "28 fire"',
    save: '"dex", "Reflex"',
    save_dc: 'The app rolls the saves',
    saved: "One per target; null: the app rolls. The player's own first, from them",
    on_save: 'Default half'
  },
  move_together: { moves: 'Tokens that walk at the same time (a group moving as one); each takes the fields of a move step' },
  change_floor: { floor: 'Not needed for a fall', cell: 'Where they arrive' },
  teleport: { feet: 'Range: a farther square is refused' },
  spell_action: { token: "The spell's creation, or the caster for pop_image", save_dc: 'shove, grasp: the app rolls the save' },
  loot: { hidden: 'Only you know it is there' }
}

/** Limits the GM doesn't need to read: the full check gives a clear message when one is broken. */
const LIMITS = new Set(['pattern', 'additionalProperties', 'minLength', 'maxLength', 'minItems', 'maxItems', 'minimum', 'maximum', '$schema'])

/** Lists of names that only a home-made effect needs; the preset brings them along. */
const LONG_LISTS = 40

function short(node: unknown, words: boolean): unknown {
  if (Array.isArray(node)) return node.map((x) => short(x, words))
  if (!node || typeof node !== 'object') return node
  const out: Json = {}
  for (const [k, v] of Object.entries(node)) {
    if (LIMITS.has(k) || (k === 'description' && !words)) continue
    if (k === 'enum' && Array.isArray(v) && v.length > LONG_LISTS) continue
    out[k] = k === 'properties' ? Object.fromEntries(Object.entries(v as Json).map(([name, f]) => [name, short(f, words)])) : short(v, words)
  }
  return out
}

function variants(): { type: string; json: Json }[] {
  const full = z.toJSONSchema(StepSchema, { io: 'input', target: 'draft-7' }) as Json
  return ((full.oneOf ?? full.anyOf) as Json[]).map((json) => ({ type: ((json.properties as Json).type as { const: string }).const, json }))
}

function briefStep(type: string, json: Json): Json {
  const tool = OWN_TOOL[type]
  const hints = HINTS[type]
  const out = short(json, !tool && !hints) as Json
  if (!tool && !hints) return out
  const props = out.properties as Record<string, Json>
  for (const [field, words] of Object.entries(hints ?? {})) props[field] = { ...props[field], description: words }
  // The whole aura again inside a status: one line says it.
  if (type === 'status') props.aura = { type: 'object', description: HINTS.status.aura }
  return { description: tool ? `As ${tool}` : json.description, ...out }
}

let brief: Json | null = null

/** The steps list for play_sequence: checked in full, shown to the GM in short. */
export function stepsInput(): z.ZodType<z.infer<typeof StepSchema>[]> {
  const steps = z.array(StepSchema).min(1).max(40)
  brief ??= { type: 'array', maxItems: 40, items: { anyOf: variants().map((v) => briefStep(v.type, v.json)) } }
  // zod's own hook for a schema that describes itself. The link to the array without limits has to go with it.
  steps._zod.parent = undefined
  steps._zod.toJSONSchema = () => structuredClone(brief)
  return steps
}

function fieldType(f: Json): string {
  if (f.const !== undefined) return JSON.stringify(f.const)
  if (Array.isArray(f.enum)) return f.enum.join(' | ')
  if (Array.isArray(f.anyOf)) return (f.anyOf as Json[]).map(fieldType).join(' or ')
  if (f.type === 'array') return `list of ${fieldType(f.items as Json)}`
  const range = f.minimum !== undefined && f.maximum !== undefined && Math.abs(f.maximum as number) < 1e9 ? ` ${f.minimum} to ${f.maximum}` : ''
  return `${f.type ?? 'any'}${range}`
}

function fieldLines(json: Json, indent = ''): string[] {
  const required = new Set((json.required as string[] | undefined) ?? [])
  return Object.entries(json.properties as Record<string, Json>).flatMap(([name, f]) => {
    if (name === 'type' && f.const !== undefined) return []
    const line = `${indent}- ${name}${required.has(name) ? ' (needed)' : ''}: ${fieldType(f)}${f.description ? `. ${f.description}` : ''}`
    if (name === 'aura') return [`${line}. Its fields: gm_guide step-aura`]
    const inner = f.type === 'object' ? f : ((f.items as Json | undefined)?.type === 'object' ? (f.items as Json) : null)
    return inner?.properties ? [line, ...fieldLines(inner, `${indent}  `)] : [line]
  })
}

/** gm_guide "step-<type>": every field of one step, explained. Null when there is no such step. */
export function stepGuide(topic: string): string | null {
  const type = /^step-([a-z_-]+)$/.exec(topic)?.[1].replace(/-/g, '_')
  const v = type ? variants().find((x) => x.type === type) : undefined
  if (!v) return null
  const tool = OWN_TOOL[v.type]
  return [`# The ${v.type} step of play_sequence`, ...(tool ? [`The ${tool} tool takes the same fields.`] : []), '', ...fieldLines(v.json)].join('\n')
}
