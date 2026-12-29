import { encounterCheck } from './encounters'
import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { RulesLibrary } from './rules'
import type { Guard, ToolResult } from './mcpToolKit'
import { TableError } from './jsonStore'
import { SheetSchema, isShown, slugId } from '../shared/sheet'
import { adjustCreature, creatureSheet, parseCreature } from '../shared/pf2eCreature'
import { describeClass, loadPf2eData, pf2eGmApply, pf2eMode, pf2eView } from './pf2eLevelUpService'
import type { Slot } from '../shared/pf2eBuild'

const text = (t: string): ToolResult => ({ content: [{ type: 'text', text: t }] })

const PicksSchema = z.record(z.string().max(60), z.union([z.string().max(200), z.array(z.string().max(200)).max(20)]))

/** A wizard page as text for the GM: each question, its key, and the choices. */
function slotsText(slots: Slot[]): string {
  return slots
    .map((s) => {
      const head = `- ${s.key}${s.count && s.count > 1 ? ` (pick ${s.count})` : ''}${s.optional ? ' (optional)' : ''}: ${s.label}${s.help ? ` — ${s.help}` : ''}`
      if (!s.options?.length) return s.kind === 'text' ? `${head} [free text]` : s.feat || s.kind === 'spells' ? `${head} [nothing in the library fits; name one]` : head
      const shown = s.options.slice(0, s.feat || s.kind === 'spells' ? 60 : 40).map((o) => (o.value === o.label ? o.value : `${o.value} = ${o.label}`))
      const more = s.options.length - shown.length
      return `${head}\n    ${shown.join('; ')}${more > 0 ? ` …and ${more} more (any that fits is fine)` : ''}`
    })
    .join('\n')
}

/**
 * 2e-only GM tools. Registered only when the open campaign's rules library is the 2e one, so a 5e
 * campaign's tool list is unchanged.
 */
export function registerPf2eTools(server: McpServer, guard: Guard, rules: () => RulesLibrary | null): void {
  if (rules()?.family !== 'pf2e') return
  server.registerTool(
    'npc_from_library',
    {
      title: 'NPC sheet from a library creature',
      description:
        "Make a hidden NPC sheet from a creature in the player's 2e library (Monster Core 1 and 2 and the other " +
        'books): AC, saves, Perception, HP, attribute modifiers, skills, speed, senses, Strikes (with their traits and extra ' +
        'damage) and its abilities and spells as features. Printed numbers go in overrides. adjust: "weak" or "elite" applies ' +
        "GM Core's adjustment. Then link a token with update_token sheet. Check the sheet against lookup_rules (read) for " +
        'anything unusual (several HP pools, shapes, auras).',
      inputSchema: {
        creature: z.string().min(2).max(120).describe('Creature name, e.g. "Ghoul Stalker"'),
        book: z.string().max(6).optional().describe('Only from this book (MC, MC2, ...)'),
        id: z.string().max(64).optional().describe('Sheet id (default from the name)'),
        name: z.string().max(80).optional().describe('Its name at the table, e.g. "Grub the ogre"'),
        adjust: z.enum(['weak', 'elite']).optional(),
        overwrite: z.boolean().optional(),
        story: z.string().max(300).optional().describe('A planned story foe or a friendly creature, not from draw_encounter: why it is here')
      }
    },
    guard(async (t, a: { creature: string; book?: string; id?: string; name?: string; adjust?: 'weak' | 'elite'; overwrite?: boolean; story?: string }) => {
      const lib = rules()
      if (!lib) throw new TableError('No 2e rules library was found (Documents\\Solo Tabletop\\Rules\\pf2e).')
      if (!t.sheets.system) throw new TableError('This campaign has no sheet layout.')
      const hits = (await lib.find(a.creature, { kind: 'creature', limit: 20 })).filter((e) => e.path && (!a.book || e.book === a.book.toUpperCase()))
      const want = a.creature.trim().toLowerCase()
      const hit = hits.find((e) => e.name.toLowerCase() === want) ?? hits[0]
      if (!hit?.path) {
        const near = hits.slice(0, 5).map((e) => `${e.name} (${e.book})`).join(', ')
        throw new TableError(`No creature "${a.creature}" in the library${near ? `. Close: ${near}` : ''}. Try browse_rules group "monsters".`)
      }
      const md = await lib.readSrd(hit.path)
      let c = md ? parseCreature(md) : null
      if (!c || c.hp <= 1 || !c.fort) {
        throw new TableError(`The library's text for ${hit.name} (${hit.path}) doesn't hold a complete stat block. Read it with lookup_rules and build the sheet with update_sheet create.`)
      }
      if (a.adjust) c = adjustCreature(c, a.adjust)
      const name = a.name ?? c.name
      const id = a.id ?? slugId(name)
      const page = hit.pdfPages ?? hit.pdfPage
      const input = { schemaVersion: 1, ...creatureSheet(c, { id, name, book: hit.book, page: page ? `p. ${page}` : undefined }) }
      const parsed = SheetSchema.safeParse(input)
      if (!parsed.success) throw new TableError(`That sheet has problems: ${parsed.error.issues.slice(0, 4).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`)
      const s = await t.stage.single(async () => {
        const s = await t.sheets.create(parsed.data, a.overwrite)
        return { result: s, secret: !isShown(s) }
      }, { map: false })
      const strikes = c.strikes.map((x) => `${x.name} +${x.bonus} (${x.damage}${x.damageType ? ` ${x.damageType}` : ''})`).join(', ')
      return text(
        `Created hidden NPC sheet "${s.name}" (id ${s.id}) from ${hit.name}, ${hit.book}: creature ${c.level}, AC ${c.ac}, ` +
          `Fort +${c.fort}, Ref +${c.ref}, Will +${c.will}, Perception +${c.perception}, HP ${c.hp}. Strikes: ${strikes || 'none found'}. ` +
          `${c.abilities.length} abilities and ${c.spells.length} spell lists as features. Link a token with update_token sheet "${s.id}".` +
          (await encounterCheck(t, lib, { name: hit.name, monster: hit.name, story: a.story }))
      )
    })
  )

  server.registerTool(
    'pf2e_class',
    {
      title: '2e class file',
      description:
        "A 2e class as the level-up wizard knows it: HP, key attribute, its level 1 choice (muse, gate, racket...), and level by level " +
        'the features and proficiency changes. Without a class: the list of classes, ancestries and how many backgrounds there are.',
      inputSchema: { class: z.string().max(80).optional() }
    },
    guard(async (t, a: { class?: string }) => {
      const { data, problems } = await loadPf2eData(t)
      if (!a.class) {
        return text(
          `Classes: ${data.classes.map((c) => `${c.name}${c.preRemaster ? ' (pre-Remaster)' : ''}`).join(', ')}.\nAncestries: ${data.ancestries.map((x) => x.name).join(', ')}; versatile heritages: ${data.versatile.map((v) => v.name).join(', ')}.\n${data.backgrounds.length} backgrounds.${problems.length ? `\nProblems: ${problems.join('; ')}` : ''}`
        )
      }
      const want = a.class.toLowerCase().trim()
      const cls = data.classes.find((c) => c.id === want || c.name.toLowerCase() === want)
      if (!cls) throw new TableError(`No class "${a.class}". Classes: ${data.classes.map((c) => c.name).join(', ')}.`)
      return text(describeClass(cls))
    })
  )
  const wizard = (mode: 'build' | 'level') =>
    guard(async (t, a: { sheet: string; picks?: Record<string, string | string[]>; apply?: boolean }) => {
      const s = t.sheets.find(a.sheet)
      if (!s) throw new TableError(`There is no sheet "${a.sheet}". Make one first with update_sheet create (kind pc for the player's character).`)
      const picks = a.picks ?? {}
      if (mode === 'level') {
        const { data } = await loadPf2eData(t)
        if (pf2eMode(s, data) === 'build') throw new TableError(`${s.name} has no 2e build yet: use pf2e_build_character first.`)
      }
      if (!a.apply) {
        const v = await pf2eView(t, rules(), a.sheet, picks, mode)
        const slots = (mode === 'build' ? v.build?.slots : v.plan?.slots) ?? []
        const head =
          mode === 'build'
            ? `Building a level 1 character on ${s.name}. Attributes so far: ${Object.entries(v.build!.attributes).map(([k, n]) => `${k} ${n >= 0 ? '+' : ''}${n}`).join(', ')}; HP ${v.build!.hp}.`
            : `${s.name} to level ${v.plan!.level} (${v.plan!.className}): +${v.plan!.hpGain} HP. ${v.plan!.ranks.length ? `Ranks: ${v.plan!.ranks.join(', ')}. ` : ''}New features: ${v.plan!.features.map((f) => f.name).join(', ') || 'none'}.${v.plan!.notes.length ? ` ${v.plan!.notes.join(' ')}` : ''}`
        return text(`${head}\nQuestions (answer with picks; some appear only after earlier ones are answered, so call again):\n${slotsText(slots)}\nWhen everything is answered, call again with apply: true.`)
      }
      const r = await pf2eGmApply(t, rules(), a.sheet, picks, mode)
      return text(`${r.name}: ${r.lines.join('; ')}. Tell the player what changed.`)
    })
  server.registerTool(
    'pf2e_build_character',
    {
      title: 'Build a level 1 2e character',
      description:
        "Build a level 1 character on a sheet with the player (session zero), the same way the sheet's character builder does: ancestry, heritage, " +
        'background, class and its choice, attribute boosts, skills, feats, spells, armor. Call without apply to see the questions and choices so far ' +
        '(answer with picks: { ancestry: "human", class: "fighter", ... }); later questions appear as earlier ones are answered. ' +
        "With apply: true it writes the sheet (replacing its numbers, features, actions and spells; the inventory stays). The player can also do this " +
        'from the Level up button on a sheet that has no build yet.',
      inputSchema: { sheet: z.string().min(1).max(80), picks: PicksSchema.optional(), apply: z.boolean().optional() }
    },
    wizard('build')
  )
  server.registerTool(
    'pf2e_level_up',
    {
      title: 'Level up a 2e character',
      description:
        "Take the next level on a 2e sheet built with the wizard (companions, or the player's character when asked): HP, proficiency " +
        "changes, new features, and the level's picks (feats, skill increase, boosts, gate's threshold, spells). Call without apply to see the " +
        'questions, then with picks and apply: true. Feats outside the lists are allowed for you (check they fit). The player levels their own ' +
        'character with the Level up button.',
      inputSchema: { sheet: z.string().min(1).max(80), picks: PicksSchema.optional(), apply: z.boolean().optional() }
    },
    wizard('level')
  )
}
