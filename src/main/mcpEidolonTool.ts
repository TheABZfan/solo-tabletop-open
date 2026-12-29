import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Table } from './table'
import type { ToolResult } from './mcpTools'
import { TableError } from './jsonStore'
import { setEidolon, setupEidolon, unlockEidolon, viewEidolon } from './eidolonService'
import type { ClassLibrary } from '../shared/levelUp'
import { EIDOLON_SIZES, type EidolonRecord, type TakenAspect } from '../shared/eidolonRules'
import type { EidolonView } from '../shared/eidolon'
import { loadClasses } from './levelUpService'

// The GM's way to an Eidolon: the same record and the same rules as the player's Aspects tab.

type Guard = <A>(fn: (t: Table, a: A) => Promise<ToolResult>) => (a: A) => Promise<ToolResult>
const text = (t: string): ToolResult => ({ content: [{ type: 'text', text: t }] })

export const AspectPick = z.union([
  z.string().min(1).max(80),
  z.object({ aspect: z.string().min(1).max(80), rank: z.number().int().min(1).max(10).optional(), choices: z.array(z.string().max(120)).max(10).optional() })
])
export type AspectPickT = z.infer<typeof AspectPick>

/** Aspects by id or name, as the sheet keeps them. */
export function aspectPicks(lib: ClassLibrary, classId: string, picks: AspectPickT[]): TakenAspect[] {
  const all = lib.get(classId)?.eidolon?.aspects ?? []
  const norm = (s: string): string => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-')
  return picks.map((p) => {
    const { aspect, rank, choices } = typeof p === 'string' ? { aspect: p, rank: undefined, choices: undefined } : p
    const a = all.find((x) => x.id === norm(aspect) || norm(x.name) === norm(aspect))
    if (!a) throw new TableError(`There is no aspect "${aspect}". Call eidolon with do "view" for the list.`)
    // Skills and saves are kept by their short names.
    const pick = (c: string): string => (a.choose?.kind === 'skill' || a.choose?.kind === 'proficient-skill' ? c.trim().toLowerCase().replace(/\s+/g, '_') : a.choose?.kind === 'save' ? c.trim().toLowerCase().slice(0, 3) : (a.choose?.from?.find((f) => f.toLowerCase() === c.trim().toLowerCase()) ?? c.trim()))
    return { id: a.id, rank: rank ?? 1, ...(choices?.length ? { choices: choices.map(pick) } : {}) }
  })
}

function describe(v: EidolonView): string {
  const p = v.points
  const taken = v.aspects.filter((a) => a.rank)
  const open = v.aspects.filter((a) => !a.bar)
  const show = (a: EidolonView['aspects'][number]): string => `${a.name} (${a.points}${a.utility ? ' utility' : ''}${a.choose ? `, choose ${a.choose.label}` : ''})`
  return [
    `${v.name || 'New Eidolon'}: ${v.forms.find((f) => f.id === v.form)?.name ?? v.form}, Summoner level ${v.level}${v.masterName ? ` (${v.masterName})` : ''}${v.bond ? `, ${v.bond}` : ''}. Aspects ${v.unlocked ? 'can be changed now' : 'are settled until a Long Rest'}.`,
    v.stats.map((s) => `${s.label} ${s.after}`).join('; '),
    `Points: regular ${p.regular.used} of ${p.regular.have}, utility ${p.utility.used} of ${p.utility.have}.`,
    `Has: ${taken.map((a) => `${a.name}${a.rank > 1 ? ` ×${a.rank}` : ''}${a.choices.length ? ` (${a.choices.join(', ')})` : ''}`).join('; ') || 'no aspects'}`,
    `Can take now: ${open.map(show).join('; ') || 'nothing (no points left)'}`,
    ...(v.problems.length ? [`Doesn't fit the rules: ${v.problems.join(' ')}`] : [])
  ].join('\n')
}

interface Args {
  do: 'view' | 'set' | 'unlock' | 'lock' | 'setup'
  sheet?: string
  master?: string
  summoner?: { level: number; cha: number; bond?: string }
  class?: string
  name?: string
  form?: string
  skill?: string
  aspects?: AspectPickT[]
  weapon?: string | null
  shield?: boolean
  size?: (typeof EIDOLON_SIZES)[number]
  attack_name?: string
  bonus?: { regular?: number; utility?: number }
  force?: boolean
}

export function registerEidolonTool(server: McpServer, guard: Guard): void {
  server.registerTool(
    'eidolon',
    {
      title: 'Eidolon',
      description:
        "A Summoner's Eidolon: its sheet follows its Summoner's level, Charisma and bond, its form and its aspects. view: numbers, points and aspects it can take. " +
        "set: aspects (the whole list), weapon, shield, size; force goes past the rules (a gift, a house rule). unlock / lock: let the player change its aspects (a Long Rest does it by itself). " +
        'setup: make its sheet, or turn a hand-written one (sheet) into one: master (Summoner sheet), or summoner {level, cha, bond} without one, form, aspects. See gm_guide eidolons.',
      inputSchema: {
        do: z.enum(['view', 'set', 'unlock', 'lock', 'setup']),
        sheet: z.string().max(80).optional().describe("The Eidolon's sheet"),
        master: z.string().max(80).optional(),
        summoner: z.object({ level: z.number().int().min(1).max(20), cha: z.number().int().min(1).max(30), bond: z.string().max(64).optional() }).optional(),
        class: z.string().max(64).optional().describe('Default summoner'),
        name: z.string().max(80).optional(),
        form: z.string().max(64).optional(),
        skill: z.string().max(40).optional(),
        aspects: z.array(AspectPick).max(100).optional(),
        weapon: z.string().max(80).nullable().optional(),
        shield: z.boolean().optional(),
        size: z.enum(EIDOLON_SIZES).optional(),
        attack_name: z.string().max(80).optional(),
        bonus: z.object({ regular: z.number().int().min(0).max(50).optional(), utility: z.number().int().min(0).max(50).optional() }).optional().describe('Extra points you give it'),
        force: z.boolean().optional()
      }
    },
    guard(async (t, a: Args) => {
      const lib = await loadClasses(t)
      const form = a.form?.trim().toLowerCase()
      const skill = a.skill?.trim().toLowerCase().replace(/\s+/g, '_')
      const more = (classId: string): Partial<EidolonRecord> => ({
        ...(a.aspects ? { aspects: aspectPicks(lib, classId, a.aspects) } : {}),
        ...(a.weapon !== undefined ? { weapon: a.weapon ?? undefined } : {}),
        ...(a.shield !== undefined ? { shield: a.shield } : {}),
        ...(a.size ? { size: a.size } : {}),
        ...(a.attack_name ? { attackName: a.attack_name } : {})
      })
      const fixed: Partial<EidolonRecord> = { ...(form ? { form } : {}), ...(skill ? { skill } : {}), ...(a.bonus ? { bonus: { regular: a.bonus.regular ?? 0, utility: a.bonus.utility ?? 0 } } : {}) }
      if (a.do === 'setup') {
        if (!form) throw new TableError('Give the form (bestial, serpentine, winged, aberrant, humanoid, or one of the campaign\'s own).')
        const classId = a.class ?? 'summoner'
        const r = await setupEidolon(t, { master: a.master, sheet: a.sheet, name: a.name, record: { classId, ...(a.summoner ? { summoner: a.summoner } : {}), ...fixed, ...more(classId) } }, { who: 'gm', force: a.force })
        return text(`Eidolon sheet ready (id ${r.sheetId}).\n${describe(await viewEidolon(t, r.sheetId, undefined, 'gm'))}`)
      }
      if (!a.sheet) throw new TableError("Say which Eidolon (sheet).")
      const s = t.sheets.require(a.sheet)
      if (a.do === 'unlock' || a.do === 'lock') {
        await unlockEidolon(t, s.id, a.do === 'unlock')
        return text(`${s.name}'s aspects ${a.do === 'unlock' ? 'can be changed now' : 'are settled'}.`)
      }
      if (a.do === 'set') {
        if (!s.eidolon) throw new TableError(`${s.name} is not set up as an Eidolon: use do "setup" with sheet.`)
        const r = await setEidolon(t, s.id, { ...s.eidolon, ...more(s.eidolon.classId) }, { who: 'gm', force: a.force, free: { ...fixed, ...(a.summoner ? { summoner: a.summoner } : {}) } })
        return text(`${r.lines.length ? r.lines.join('; ') : 'Nothing changed'}.\n${describe(await viewEidolon(t, s.id, undefined, 'gm'))}`)
      }
      return text(describe(await viewEidolon(t, s.id, undefined, 'gm')))
    })
  )
}
