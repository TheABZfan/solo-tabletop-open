import { z } from 'zod'
import { checkSheets, describeChecked } from './sheetCheckService'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Table } from './table'
import type { RulesLibrary } from './rules'
import type { ToolResult } from './mcpTools'
import { TableError } from './jsonStore'
import { quietChange } from './mcpSheetTools'
import { loadClasses, lookupsFor, writeClassFile } from './levelUpService'
import { eidolonsOf, levelledEidolon, writeEidolonLevel } from './eidolonService'
import { AspectPick, aspectPicks, registerEidolonTool, type AspectPickT } from './mcpEidolonTool'
import { ABILITIES, ABILITY_NAMES, SheetClassSchema, classesSummary, skillName, type ClassFile } from '../shared/classes'
import { LevelUpError, applyLevelUp, levelUpOptions, levelUpSummary, type LevelUpOptions, type LevelUpResult, type Pick } from '../shared/levelUp'

type Guard = <A>(fn: (t: Table, a: A) => Promise<ToolResult>) => (a: A) => Promise<ToolResult>
const text = (t: string): ToolResult => ({ content: [{ type: 'text', text: t }] })

/** A class file in a few lines, then the file itself when asked for. */
function describeClass(c: ClassFile, subs: ClassFile[], full: boolean): string {
  const lines = [`${c.name} (${c.kind}${c.parent ? ` of ${c.parent}` : ''}, id ${c.id}, ${c.source})`]
  if (c.summary) lines.push(c.summary)
  if (c.hitDie) lines.push(`Hit die ${c.hitDie}; primary ${(c.primary ?? []).map((a) => ABILITY_NAMES[a]).join(c.primaryMode === 'any' ? ' or ' : ' and ') || '-'}; subclass at level ${c.subclassLevel ?? 3}`)
  if (c.spellcasting) lines.push(`Spellcasting: ${c.spellcasting.progression} caster, ${c.spellcasting.ability.toUpperCase()}, ${c.spellcasting.list ?? c.name} list`)
  if (c.kind === 'class') lines.push(`Subclasses: ${subs.map((s) => `${s.name} (${s.id}, ${s.source})`).join(', ') || 'none'}`)
  const lv = Object.entries(c.levels ?? {}).sort((a, b) => Number(a[0]) - Number(b[0]))
  if (lv.length) lines.push(...lv.map(([l, fs]) => `L${l}: ${fs.map((f) => f.name + (f.choices?.length ? ` [choice: ${f.choices.map((x) => x.kind).join(', ')}]` : '')).join('; ')}`))
  if (c.notes) lines.push(`Notes: ${c.notes}`)
  if (full) lines.push('', '```json', JSON.stringify(c, null, 1), '```')
  return lines.join('\n')
}

/** What a level brings and the picks it needs, for the GM. */
function describeOptions(o: LevelUpOptions): string {
  const lines: string[] = []
  lines.push(`${o.sheetName}: ${classesSummary(o.classes)}${o.guessed ? ' (guessed from the subtitle: pass "classes" to confirm or correct)' : ''}.`)
  if (!o.classId) {
    lines.push(`Classes: ${o.classChoices.map((c) => `${c.name} (${c.id}${c.current ? `, level ${c.level}` : ''}${c.ok ? '' : `, ${c.why}`})`).join('; ')}`)
    return lines.join('\n')
  }
  lines.push(`Next: ${o.className} ${o.newClassLevel} (character level ${o.newTotalLevel})${o.multiclass ? ', multiclassing' : ''}. HP: roll ${o.hitDie} or take ${o.fixedHp}, plus Con ${o.conMod}${o.hpBonus ? ` and ${o.hpBonus} house rule` : ''}.`)
  if (o.features?.length) lines.push(`Features: ${o.features.map((f) => `${f.name}${f.have ? ' (already on the sheet)' : ''}`).join('; ')}`)
  if (o.choices?.length) {
    lines.push('Picks needed (pass as picks: { "<key>": … }):')
    for (const c of o.choices) {
      let what = ''
      switch (c.kind) {
        case 'subclass':
          what = `["<subclass id>"] from ${(c.subclasses ?? []).map((s) => s.id).join(', ')}`
          break
        case 'asi':
          what = '{ "asi": { "str": 2 } } or { "asi": { "dex": 1, "con": 1 } } or { "feat": "<name>", "ability": "<abbr or null>" }'
          break
        case 'feat':
          what = `{ "feat": "<${c.featCategory ?? 'any'} feat>", "ability": "<abbr or null>" }`
          break
        case 'skill':
        case 'expertise':
          what = `[${c.count ?? 1} of: ${(c.skills ?? []).map(skillName).join(', ')}]`
          break
        case 'option':
          what = `[${c.count ?? 1} name(s)${c.options?.length ? ` from: ${c.options.map((x) => x.name).join(', ')}` : c.from?.length ? ` from: ${c.from.join(', ')}` : c.tag ? ` (${c.tag} options; see browse_rules)` : ''}]`
          break
        case 'spell':
        case 'cantrip':
          what = `[${c.count ?? 1} ${c.kind === 'cantrip' ? 'cantrip' : `spell(s) up to level ${c.maxSpellLevel}`} from the ${c.list} list]`
          break
        default:
          what = `[${c.count ?? 1} short text(s)]`
      }
      lines.push(`- "${c.key}" ${c.feature}: ${c.label}${c.optional ? ' (optional)' : ''} → ${what}`)
    }
  }
  if (o.notes?.length) lines.push(`Notes: ${o.notes.join(' ')}`)
  return lines.join('\n')
}

const PickSchema = z.union([
  z.array(z.string().max(120)).max(30),
  z.object({ asi: z.partialRecord(z.enum(ABILITIES), z.number().int().min(0).max(2)) }),
  z.object({ feat: z.string().max(120), ability: z.enum(ABILITIES).nullable().optional() })
])

export function registerClassTools(server: McpServer, guard: Guard, rules: () => RulesLibrary | null): void {
  registerEidolonTool(server, guard)
  server.registerTool(
    'get_class',
    {
      title: 'Get class',
      description:
        'Read a class or subclass file (what each level brings, choices, counters, spell slots), or list every class and ' +
        'subclass the campaign can use. Class files come from the system (SRD and summaries of the player\'s books), the ' +
        "world's classes/ folder and the campaign's classes/ folder (later ones win). full=true adds the JSON (to copy and edit with write_class).",
      inputSchema: { class: z.string().max(80).optional().describe('Class or subclass id or name'), full: z.boolean().optional() }
    },
    guard(async (t, a: { class?: string; full?: boolean }) => {
      const lib = await loadClasses(t)
      if (!a.class) {
        const classes = lib.all.filter((c) => c.kind === 'class')
        const lines = classes.map((c) => `- ${c.name} (${c.id}, ${c.source}): ${lib.subclassesOf(c.id).map((s) => s.name).join(', ') || 'no subclasses'}`)
        const orphans = lib.all.filter((c) => c.kind === 'subclass' && !lib.get(c.parent ?? ''))
        if (orphans.length) lines.push(`Subclasses without a class file: ${orphans.map((s) => `${s.name} (${s.parent})`).join(', ')}`)
        if (lib.problems.length) lines.push(`Problems: ${lib.problems.join('; ')}`)
        return text(lines.join('\n'))
      }
      const c = lib.get(a.class) ?? lib.find(a.class)
      if (!c) return text(`There is no class file for "${a.class}". Call get_class without a class for the list.`)
      return text(describeClass(c, lib.subclassesOf(c.id), !!a.full))
    })
  )

  server.registerTool(
    'level_up',
    {
      title: 'Level up',
      description:
        "Level up a sheet by one level in a class, the same way the player's Level up button does: HP, hit dice, " +
        'features, counters, spell slots, proficiency, and the picks (subclass, ASI or feat, skills, options, spells). ' +
        'Use it for companions and NPCs; the player levels their own PC with the button (you get an event). ' +
        'Without picks (or with dry_run) it only shows what the level brings and the pick keys it needs. ' +
        "The sheet's house rules (tweaks: slotTable, hpPerLevel, keep, abilityMax) are respected; counters and slots are never lowered.",
      inputSchema: {
        sheet: z.string().max(80),
        class: z.string().max(80).optional().describe('Class id or name to gain the level in (leave out to list the choices)'),
        hp: z.union([z.literal('fixed'), z.number().int().min(1).max(20)]).optional().describe('"fixed" (default) or the number rolled on the hit die (roll it with roll_dice)'),
        picks: z.record(z.string().max(200), PickSchema).optional(),
        classes: z.array(SheetClassSchema).max(13).optional().describe("The sheet's classes as they are now, to confirm a guess for an old sheet"),
        eidolon: z.array(AspectPick).max(100).optional().describe("A Summoner's Eidolon: all its aspects after this level (see the eidolon tool); left out, it only grows"),
        dry_run: z.boolean().optional()
      }
    },
    guard(async (t, a: { sheet: string; class?: string; hp?: 'fixed' | number; picks?: Record<string, Pick>; classes?: z.infer<typeof SheetClassSchema>[]; eidolon?: AspectPickT[]; dry_run?: boolean }) => {
      const sys = t.sheets.system
      if (!sys) return text('This campaign has no sheet layout.')
      const s = t.sheets.find(a.sheet)
      if (!s) return text(`There is no sheet "${a.sheet}".`)
      const lib = await loadClasses(t)
      try {
        const o = levelUpOptions(s, sys, lib, { classId: a.class, picks: a.picks, classes: a.classes })
        if (!a.class || !a.picks || a.dry_run) return text(describeOptions(o))
        const req = { classId: a.class, hp: a.hp === undefined || a.hp === 'fixed' ? ({ mode: 'fixed' } as const) : ({ mode: 'roll', roll: a.hp } as const), picks: a.picks, classes: a.classes }
        const look = await lookupsFor(rules(), o, a.picks)
        let r: LevelUpResult | null = null
        const mine = eidolonsOf(t, s.id)[0]?.eidolon
        const eid = levelledEidolon(t, lib, s, applyLevelUp(s, sys, lib, req, look).sheet, mine && a.eidolon ? { ...mine, aspects: aspectPicks(lib, mine.classId, a.eidolon) } : undefined, { strict: true })
        const done = await quietChange(t, s.id, (cur) => {
          r = applyLevelUp(cur, sys, lib, req, look)
          return r.sheet
        })
        const res = r as unknown as LevelUpResult
        if (eid) await writeEidolonLevel(t, eid)
        const bond = eid ? `\n${eid.lines.join('; ')}.` : ''
        const [checked] = await checkSheets(t, [s.id])
        const after = checked?.findings.length ? `\n\nSheet check after the level-up (fix these now, or tell the player what they need to fix):\n${describeChecked([checked])}` : ''
        return text(`${levelUpSummary(s.name, res, done.sheet.classes ?? [])}\nHP +${res.hpGain}.${bond}${after}`)
      } catch (err) {
        if (err instanceof LevelUpError || err instanceof TableError) return text(`Not done: ${err.message}`)
        throw err
      }
    })
  )

  server.registerTool(
    'check_sheet',
    {
      title: 'Check sheet',
      description:
        'Hold a sheet up against the rules the app knows and report what is wrong, with the fix for each: class entry and level, saves, hit dice, ' +
        'class counters (maximum, reset, uses back on a Short Rest), spell slots, cantrip and prepared counts, spells above the highest slot, ' +
        'features earned and features from a level not reached yet, cantrip damage dice, Proficiency Bonus counters, numbers typed into text ' +
        'that are out of date, numbers typed over worked-out ones, and entries with no rules text. It changes nothing. ' +
        'Without a sheet it checks every player character and companion. Run it after building or levelling a sheet.',
      inputSchema: { sheet: z.string().max(80).optional() }
    },
    guard(async (t, a: { sheet?: string }) => {
      if (!t.sheets.system) return text('This campaign has no sheet layout.')
      const refs = a.sheet ? [a.sheet] : t.sheets.list().filter((x) => x.kind !== 'npc').map((x) => x.id)
      if (a.sheet && !t.sheets.find(a.sheet)) return text(`There is no sheet "${a.sheet}".`)
      return text(describeChecked(await checkSheets(t, refs)))
    })
  )

  server.registerTool(
    'write_class',
    {
      title: 'Write class',
      description:
        "Write a homebrew class or subclass file (or fix one) so the Level up wizard can use it. Same format as get_class's " +
        'full JSON: schemaVersion 1, id, name, kind "class" or "subclass" (with parent), source, hitDie, primary, saves, skills, ' +
        'training, multiclass, subclassLevel, spellcasting {ability, progression full|half|half-up|third|pact|none, list}, ' +
        'columns (per-level tables), resources (counters: name, reset, max as 20 numbers, a column name or a formula with {class_level}), ' +
        'levels {"1": [{name, text, page, choices:[{kind, label, count, from, tag, featCategory}]}], …}, options, notes. ' +
        'For a campaign\'s own Eidolon aspects or forms: kind "eidolon", parent "summoner" (see gm_guide eidolons). ' +
        'scope "campaign" (default) or "world" (every campaign in the world). Summarise book text in your own words; never copy it.',
      inputSchema: { scope: z.enum(['campaign', 'world']).optional(), file: z.record(z.string(), z.unknown()) }
    },
    guard(async (t, a: { scope?: 'campaign' | 'world'; file: Record<string, unknown> }) => {
      try {
        const r = await writeClassFile(t, a.scope ?? 'campaign', a.file)
        return text(`Wrote ${r.file}: ${r.cls.name} (${r.cls.kind}).${r.problems.length ? ` Problems: ${r.problems.join('; ')}` : ''}`)
      } catch (err) {
        if (err instanceof TableError) return text(`Not written: ${err.message}`)
        throw err
      }
    })
  )
}
