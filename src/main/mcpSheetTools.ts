import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Table } from './table'
import { TableError } from './jsonStore'
import { LISTS, SheetSchema, isShown, makeCalc, signed, slugId, type ListName, type Sheet } from '../shared/sheet'
import { SheetError, describePatches, highlightKeys, listOp, setKey } from '../shared/sheetOps'
import { checkStep, runStep, stepOnMap, type Step } from './steps'
import type { StepOutcome } from './stage'

import type { ToolResult } from './mcpTools'
type Guard = <A>(fn: (t: Table, a: A) => Promise<ToolResult>) => (a: A) => Promise<ToolResult>

const text = (t: string): ToolResult => ({ content: [{ type: 'text', text: t }] })

/** A sheet as the GM reads it: the key numbers in words, then the whole file. */
export function describeSheet(t: Table, s: Sheet): string {
  const sys = t.sheets.system
  const lines: string[] = []
  lines.push(`${s.name} (sheet ${s.id}, ${s.kind}, ${isShown(s) ? 'visible to the player' : 'HIDDEN from the player'}${s.kind === 'pc' ? ', the player edits it' : ''})`)
  if (s.subtitle) lines.push(s.subtitle)
  lines.push(`HP ${s.hp.current}/${s.hp.max}${s.hp.temp ? ` (+${s.hp.temp} temp)` : ''}${s.conditions.length ? `; conditions: ${s.conditions.join(', ')}` : ''}${s.concentration ? `; concentrating on ${s.concentration}` : ''}`)
  if (sys) {
    const c = makeCalc(s, sys)
    const pick = (k: string): string | null => (sys.fields[k] || sys.computed[k] ? `${sys.fields[k]?.short ?? sys.computed[k]?.label ?? sys.fields[k]?.label ?? k} ${sys.fields[k]?.type === 'text' ? c.text(k) : c.num(k)}` : null)
    const pf2e = sys.family === 'pf2e'
    const top = (pf2e ? ['ac', 'perception', 'fort', 'ref', 'will', 'class_dc', 'speed', 'spell_dc', 'spell_attack', 'hero_points'] : ['ac', 'initiative', 'speed', 'prof', 'passive_perception', 'spell_dc', 'spell_attack'])
      .map(pick)
      .filter(Boolean)
    lines.push(top.join('; '))
    // 2e attributes are modifiers already; 5e shows the score, its modifier and the save.
    const abil = ['str', 'dex', 'con', 'int', 'wis', 'cha']
      .filter((k) => sys.fields[k])
      .map((k) => (pf2e ? `${k.toUpperCase()} ${signed(c.num(k))}` : `${k.toUpperCase()} ${c.num(k)} (${signed(c.num(`${k}_mod`))}, save ${signed(c.num(`${k}_save`))})`))
    if (abil.length) lines.push(abil.join(', '))
    const skills = Object.keys(sys.computed)
      .filter((k) => k.startsWith('skill_') && (c.num(`prof_${k.slice(6)}`) || c.overridden(k)))
      .map((k) => `${sys.computed[k].label} ${signed(c.num(k))}`)
    if (skills.length) lines.push(`Skills: ${skills.join(', ')}`)
    if (c.problems.length) lines.push(`Formula problems: ${c.problems.join('; ')}`)
  }
  if (s.resources.length) lines.push(`Resources: ${s.resources.map((r) => `${r.name} ${r.current}/${r.max} (${r.reset}${r.kind !== 'other' ? `, ${r.kind}` : ''}, id ${r.id})`).join('; ')}`)
  if (s.actions.length) lines.push(`Attacks: ${s.actions.map((a) => a.name).join(', ')}`)
  if (s.spells.length) lines.push(`Spells: ${s.spells.map((x) => `${x.name} (${x.level || 'cantrip'})`).join(', ')}`)
  lines.push('', 'Full sheet (sheets/' + s.id + '.json):', '```json', JSON.stringify(s, null, 1), '```')
  return lines.join('\n')
}

const ListItems = z.array(z.record(z.string(), z.unknown())).max(100)
const Lists = z.object(Object.fromEntries(LISTS.map((l) => [l, ListItems.optional()])) as Record<ListName, z.ZodOptional<typeof ListItems>>)

/** Play a quiet sheet change through the stage (a highlight and a log line when the player can see it). */
export async function quietChange(t: Table, ref: string, fn: (s: Sheet) => Sheet): Promise<{ lines: string[]; sheet: Sheet }> {
  return t.stage.single(async (): Promise<StepOutcome<{ lines: string[]; sheet: Sheet }>> => {
    const ch = await t.sheets.update(ref, fn)
    const sys = t.sheets.system
    const visible = describePatches(ch.patches, sys)
    const all = describePatches(ch.patches, sys, { includeGmNotes: true })
    const result = { lines: all, sheet: ch.after }
    if (!visible.length || !(isShown(ch.after) || isShown(ch.before))) return { result, secret: true }
    const line = `GM updated ${ch.after.name}'s sheet: ${visible.join('; ')}.`
    return { result, log: { kind: 'sheet', text: line }, cue: { kind: 'sheet', sheetId: ch.after.id, keys: highlightKeys(ch.patches), text: line } }
  }, { map: false })
}

export function registerSheetTools(server: McpServer, guard: Guard): void {
  server.registerTool(
    'get_sheet',
    {
      title: 'Get sheet',
      description:
        'Read a character or creature sheet (sheets/<id>.json) in full, with its worked-out numbers, or list all sheets when no ' +
        'sheet is given. The player edits their own PC sheet; their changes reach you in the event list.',
      inputSchema: { sheet: z.string().optional().describe('Sheet id or name') }
    },
    guard(async (t, a: { sheet?: string }) => {
      if (!t.sheets.system) return text('This campaign has no sheet layout (systems/<id>/sheet.schema.json is missing).')
      if (!a.sheet) {
        const all = t.describeSheets()
        return text(all.length ? `Sheets:\n${all.join('\n')}` : 'No sheets yet. Create one with update_sheet create.')
      }
      return text(describeSheet(t, t.sheets.require(a.sheet)))
    })
  )

  server.registerTool(
    'update_sheet',
    {
      title: 'Update sheet',
      description:
        'Create or change a sheet. create: a whole new sheet {id?, name, kind (pc | companion | npc), hp {current, max}, ' +
        'values {str: 14, level: 3, prof_stealth: 1, ...}, resources, actions, spells, features, inventory, notes, gmNotes, shown}. ' +
        'Or change an existing one: set {"values.str": 15, "hp.max": 30, "overrides.skill_stealth": 7, "conditions": [...], ' +
        '"concentration": null, "notes": "...", "gmNotes": "...", "tactics": "how it fights, shown on its kit card" (null clears), "defences": "resist fire 5; immune poison" or "none", "shown": true, "tweaks": {levelling house rules, see level_up}, "classes": [{id, name, level, subclass}]}; add {inventory: [{name, qty, category?}], spells: [...]} (item category: weapons, armour, ammunition, consumables, magic, tools, gear, clothing, valuables, documents or misc; left out, the app guesses from the name); ' +
        'update {resources: [{id or name, current: 2}]} (matched by id, then name); remove {inventory: ["Rope"]}. ' +
        'Resources: {name, current, max, reset: short|long|dawn|turn (start of its turn)|combat (start of a combat)|none, kind: slot|pact|ammo|charge|hitdie|feature|other, level (slots), die (hit dice)}. ' +
        'Actions: {name, attack: "dex_mod + prof" or 4, damage: "1d8+{dex_mod}", damageType, extraDamage: "1d6 fire" (always on top), ammo: resource id}. ' +
        'Spells: {name, level, concentration, ritual, uses: resource id for free casts, attack, save, damage, damageType}. ' +
        'kind pc is the player\'s own (they edit it); companion sheets they can read but not change (their own Eidolon they run too); npc sheets are hidden until shown. ' +
        'gmNotes are never shown to them. To spend or rest, use spend_resource and rest instead, so they see it.',
      inputSchema: {
        sheet: z.string().optional().describe('Sheet id or name to change (leave out with create)'),
        create: z.record(z.string(), z.unknown()).optional(),
        overwrite: z.boolean().optional(),
        set: z.record(z.string(), z.unknown()).optional(),
        add: Lists.optional(),
        update: Lists.optional(),
        remove: z.object(Object.fromEntries(LISTS.map((l) => [l, z.array(z.string()).max(100).optional()])) as Record<ListName, z.ZodOptional<z.ZodArray<z.ZodString>>>).optional()
      }
    },
    guard(async (t, a: { sheet?: string; create?: Record<string, unknown>; overwrite?: boolean; set?: Record<string, unknown>; add?: Partial<Record<ListName, Record<string, unknown>[]>>; update?: Partial<Record<ListName, Record<string, unknown>[]>>; remove?: Partial<Record<ListName, string[]>> }) => {
      if (!t.sheets.system) throw new TableError('This campaign has no sheet layout.')
      const sys = t.sheets.system
      if (a.create) {
        const name = String(a.create.name ?? '')
        const id = String(a.create.id ?? slugId(name))
        const input = { schemaVersion: 1, ...a.create, id, hp: a.create.hp ?? { current: 1, max: 1 } }
        const parsed = SheetSchema.safeParse(input)
        if (!parsed.success) throw new TableError(`That sheet has problems: ${parsed.error.issues.slice(0, 6).map((i) => `${i.path.join('.') || 'sheet'}: ${i.message}`).join('; ')}`)
        const s = await t.stage.single(async () => {
          const s = await t.sheets.create(parsed.data, a.overwrite)
          if (!isShown(s)) return { result: s, secret: true }
          const line = `${s.name}'s sheet is now in the Sheets tab.`
          return { result: s, log: { kind: 'sheet', text: line }, cue: { kind: 'sheet', sheetId: s.id, keys: [], text: line } }
        }, { map: false })
        return text(`Created ${s.name}'s sheet (id ${s.id}, ${s.kind}, ${isShown(s) ? 'visible to the player' : 'hidden from the player'}).`)
      }
      if (!a.sheet) throw new TableError('Say which sheet to change, or give create.')
      const r = await quietChange(t, a.sheet, (s0) => {
        let s = s0
        for (const [k, v] of Object.entries(a.set ?? {})) {
          if (k === 'gmNotes') {
            if (typeof v !== 'string') throw new SheetError('gmNotes: give text.')
            s = { ...s, gmNotes: v }
          } else s = setKey(s, sys, k, v)
        }
        for (const l of LISTS) {
          for (const item of a.add?.[l] ?? []) s = listOp(s, l, 'add', undefined, item)
          for (const item of a.update?.[l] ?? []) {
            const ref = String(item.id ?? item.name ?? '')
            const { id: _i, ...rest } = item
            s = listOp(s, l, 'update', ref, item.id ? rest : item)
          }
          for (const ref of a.remove?.[l] ?? []) s = listOp(s, l, 'remove', ref)
        }
        return s
      })
      return text(r.lines.length ? `Updated ${r.sheet.name}'s sheet: ${r.lines.join('; ')}.` : `Nothing changed on ${r.sheet.name}'s sheet.`)
    })
  )

  const play = (t: Table, step: Step): Promise<string> => {
    checkStep(t, step)
    return t.stage.single((id) => runStep(t, step, id), { map: stepOnMap(step) })
  }

  server.registerTool(
    'spend_resource',
    {
      title: 'Spend resource',
      description:
        'Spend (or give back, with a negative amount) something on a sheet, shown to the player as a step: a spell slot ' +
        '(slot_level), ammunition or charges or uses (resource), or cast a spell from the sheet (spell: spends a free use or ' +
        'the lowest free slot, or what using says, and starts concentration if it needs it). Nothing is ever refused for ' +
        'running out; it just stays at 0.',
      inputSchema: {
        sheet: z.string().min(1),
        resource: z.string().optional(),
        slot_level: z.number().int().min(1).max(9).optional(),
        spell: z.string().optional(),
        using: z.string().optional().describe('With spell: "free", "none", or a slot resource id'),
        amount: z.number().int().min(-100).max(100).optional()
      }
    },
    guard(async (t, a: { sheet: string; resource?: string; slot_level?: number; spell?: string; using?: string; amount?: number }) =>
      text(await play(t, { type: 'spend', ...a }))
    )
  )

  server.registerTool(
    'rest',
    {
      title: 'Rest',
      description:
        'A short rest, long rest or new day ("dawn") for one or more sheets, played for the player one sheet at a time. ' +
        'Resources come back as their reset rule says; a long rest also restores HP, hit dice and lowers exhaustion. ' +
        'For a short rest, hit_dice says how many hit dice each sheet spends ({"mira": 1}); they are rolled with the dice. ' +
        'The player rests their own PC with their rest buttons; you hear about it and can then rest the companions. An Eidolon rests with its Summoner.',
      inputSchema: {
        sheets: z.array(z.string()).min(1).max(12),
        rest: z.string().min(1).describe('short, long or dawn'),
        hit_dice: z.record(z.string(), z.number().int().min(0).max(40)).optional()
      }
    },
    guard(async (t, a: { sheets: string[]; rest: string; hit_dice?: Record<string, number> }) => {
      const steps: Step[] = a.sheets.map((ref) => {
        const s = t.sheets.require(ref)
        const n = a.hit_dice?.[ref] ?? a.hit_dice?.[s.id] ?? a.hit_dice?.[s.name]
        return { type: 'rest', sheet: s.id, rest: a.rest, ...(n ? { hit_dice: n } : {}) }
      })
      steps.forEach((st) => checkStep(t, st))
      const lines: string[] = []
      await t.stage.section(async () => {
        for (const st of steps) lines.push(await t.stage.step((id) => runStep(t, st, id), { map: stepOnMap(st) }))
      }, steps.length)
      return text(lines.join('\n'))
    })
  )

  server.registerTool(
    'show_sheet',
    {
      title: 'Show or hide sheet',
      description: 'Show a sheet to the player (it appears in their Sheets tab, read-only unless it is their PC) or hide it again.',
      inputSchema: { sheet: z.string().min(1), shown: z.boolean().optional().describe('Default true') }
    },
    guard(async (t, a: { sheet: string; shown?: boolean }) => {
      const want = a.shown ?? true
      const r = await quietChange(t, a.sheet, (s) => ({ ...s, shown: want }))
      return text(`${r.sheet.name}'s sheet is now ${isShown(r.sheet) ? 'visible to' : 'hidden from'} the player.`)
    })
  )
}
