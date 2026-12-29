import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Table } from './table'
import { RulesError, type RulesLibrary } from './rules'
import { FEAT_CATEGORIES, PF2E_GROUPS, RULES_GROUPS, TRADITIONS, crText, type RulesRow } from '../shared/rulesFacets'
import type { StepOutcome } from './stage'
import { TableError } from './jsonStore'

import type { ToolResult } from './mcpTools'
type Guard = <A>(fn: (t: Table, a: A) => Promise<ToolResult>) => (a: A) => Promise<ToolResult>

const text = (t: string): ToolResult => ({ content: [{ type: 'text', text: t }] })

export function registerNpcNotesTool(server: McpServer, guard: Guard): void {
  server.registerTool(
    'npc_notes',
    {
      title: 'NPC notes',
      description:
        'The short notes on an NPC card (its Notes tab), which you and the player both add, change and delete: one line each, ' +
        'for things worth remembering about that person ("Owes Dellan a favour", "Lied about the caravan"). action "list" shows ' +
        'them numbered from 1 with who wrote each; "add" needs text; "edit" and "delete" need number. The player sees notes on ' +
        'revealed cards, so keep secrets in gm-secrets/.',
      inputSchema: {
        npc: z.string().min(1).describe('Card id or name'),
        action: z.enum(['list', 'add', 'edit', 'delete']),
        text: z.string().max(300).optional(),
        number: z.number().int().min(1).optional().describe('Which note (from list), 1 = first')
      }
    },
    guard(async (t, a: { npc: string; action: 'list' | 'add' | 'edit' | 'delete'; text?: string; number?: number }) => {
      const card = t.notes.findCard(a.npc)
      if (!card) throw new TableError(`There is no NPC card "${a.npc}".`)
      const list = (c: typeof card): string =>
        c.notes.length ? c.notes.map((n, i) => `${i + 1}. [${n.by === 'gm' ? 'GM' : t.playerName}] ${n.text}`).join('\n') : 'No notes yet.'
      if (a.action === 'list') return text(`Notes on ${card.name}'s card${card.revealed ? '' : ' (card hidden from the player)'}:\n${list(card)}`)
      const index = (a.number ?? 0) - 1
      const was = card.notes[index]?.text
      if (a.action !== 'add' && (index < 0 || !was)) return { content: [{ type: 'text', text: `There is no note ${a.number ?? '?'}. Notes:\n${list(card)}` }], isError: true }
      const edit =
        a.action === 'add'
          ? { action: 'add' as const, text: a.text ?? '' }
          : a.action === 'edit'
            ? { action: 'edit' as const, index, text: a.text ?? '', was }
            : { action: 'delete' as const, index, was }
      const r = await t.stage.single(async (): Promise<StepOutcome<{ name: string; text: string; revealed: boolean; list: string }>> => {
        const r = await t.notes.editNpcNotes(card.id, 'gm', edit)
        const result = { name: r.card.name, text: r.text, revealed: r.card.revealed, list: list(r.card) }
        if (!r.card.revealed) return { result, secret: true }
        return { result, log: { kind: 'note', text: `GM ${r.text} on ${r.card.name}'s card.` } }
      }, { map: false })
      return text(`On ${r.name}'s card you ${r.text}. Notes now:\n${r.list}`)
    })
  )
}

const PF2E_LOOKUP =
  "Search the player's 2e library (the open rules text of Player Core 1 and 2, GM Core, Monster Core 1 and 2 and War of " +
  'Immortals, and any books the player added) for a spell, feat, creature, item, condition or rule. ' +
  'Returns the best matches with summaries; the top match also comes with its full text when there is one. kind narrows it: ' +
  'spell, focus-spell, ritual, feat, creature, hazard, item, equipment, class, archetype, ancestry, heritage, background, deity, ' +
  'condition, rule, skill. read: a text/... path from a result, to read that file. There is no setting lore in it.'

export function registerRulesTool(server: McpServer, rules: () => RulesLibrary | null): void {
  const pf2e = rules()?.family === 'pf2e'
  server.registerTool(
    'lookup_rules',
    {
      title: 'Look up rules',
      description: pf2e
        ? PF2E_LOOKUP
        : "Search the player's rules library (5e 2024 SRD full text plus summaries of their books) for a spell, monster, magic item, " +
          'feat, condition or rule. Returns the best matches with summaries; the top match also comes with its full SRD text when ' +
          'there is one. kind narrows it: spell, monster, magic-item, feat, subclass, class, rule, condition, table, equipment. ' +
          'read: an srd/... path from a result, to read that file.',
      inputSchema: {
        query: z.string().max(120).optional(),
        kind: z.string().max(30).optional(),
        read: z.string().max(300).optional().describe(pf2e ? 'A text/... path to read in full' : 'An srd/... path to read in full')
      }
    },
    async (a: { query?: string; kind?: string; read?: string }): Promise<ToolResult> => {
      const lib = rules()
      if (!lib) return { content: [{ type: 'text', text: 'No rules library was found (Documents\\Solo Tabletop\\Rules).' }], isError: true }
      if (a.read) {
        const body = await lib.readSrd(a.read)
        return body ? text(body) : { content: [{ type: 'text', text: `Can't read "${a.read}". Give a ${lib.family === 'pf2e' ? 'text' : 'srd'}/... path from a search result.` }], isError: true }
      }
      if (!a.query) return { content: [{ type: 'text', text: 'Give a query (or read).' }], isError: true }
      const hits = await lib.find(a.query, { kind: a.kind, limit: 8 })
      if (!hits.length) return text('No matches.')
      const lines = hits.map((e) => {
        const where = e.path ? `full text: ${e.path}` : `${e.book} p.${e.pdfPages ?? e.pdfPage ?? '?'}${e.srd ? ` (SRD text: ${e.srd})` : ''}`
        return `- ${e.name} [${e.kind}, ${e.book}] ${where}\n    ${e.summary ?? ''}`
      })
      const top = hits[0]
      const file = top.path ?? top.srd
      const full = file ? await lib.readSrd(file) : null
      const credit = lib.family === 'pf2e' ? `${top.book}, Paizo game rules text` : 'SRD 5.2, CC-BY-4.0'
      return text(`${lines.join('\n')}${full ? `\n\n--- ${top.name} (${credit}) ---\n${full}` : ''}`)
    }
  )
}

const GROUP_IDS = RULES_GROUPS.map((g) => g.id) as [string, ...string[]]
const SORTS = ['name', 'book', 'level', 'school', 'cr', 'size', 'type', 'rarity', 'category', 'kind', 'class'] as const

/** One line per entry for the GM: name, the facts that matter for its kind, where to read it. */
export function browseLine(r: RulesRow): string {
  const facts: string[] = []
  if (r.traits || r.traditions || r.actions || r.legacy) {
    // 2e row
    if (r.level !== undefined) facts.push(`${r.kind === 'creature' || r.kind === 'hazard' ? 'level' : r.kind.includes('spell') || r.kind === 'ritual' ? 'rank' : 'level'} ${r.level}`)
    if (r.rarity && r.rarity !== 'Common') facts.push(r.rarity)
    if (r.actions) facts.push(r.actions)
    if (r.traditions?.length) facts.push(r.traditions.join('/'))
    if (r.featCategory) facts.push(`${r.parentClass ?? r.featCategory} feat`)
    if (r.traits?.length) facts.push(r.traits.slice(0, 6).join(' '))
    if (r.legacy) facts.push('LEGACY')
    return `- ${r.name} [${r.kind}, ${r.book}${facts.length ? `; ${facts.join(', ')}` : ''}] ${r.where}`
  }
  if (r.level !== undefined) facts.push(r.level === 0 ? 'cantrip' : `level ${r.level}`)
  if (r.school) facts.push(r.school)
  if (r.classes?.length) facts.push(r.classes.join('/'))
  if (r.cr !== undefined) facts.push(`CR ${crText(r.cr)}`)
  if (r.size) facts.push(r.size)
  if (r.type) facts.push(r.type)
  if (r.category) facts.push(r.category)
  if (r.rarity) facts.push(r.rarity)
  if (r.attunement) facts.push('attunement')
  if (r.featCategory) facts.push(`${r.featCategory} feat`)
  if (r.parentClass) facts.push(r.parentClass)
  return `- ${r.name} [${r.kind}, ${r.book}${facts.length ? `; ${facts.join(', ')}` : ''}] ${r.where}`
}

export function registerRulesBrowseTools(server: McpServer, rules: () => RulesLibrary | null): void {
  if (rules()?.family === 'pf2e') {
    registerPf2eBrowse(server, rules)
    registerRulesPageTool(server, rules)
    return
  }
  server.registerTool(
    'browse_rules',
    {
      title: 'Browse the rules library',
      description:
        "List entries of one kind from the player's rules library with filters and sort, for building encounters, treasure and " +
        'character options. group: spells, monsters, items, feats, subclasses, classes, origins, conditions, equipment, tables, ' +
        'rules or all. Filters: book (SRD, or the code of a book the player added), level (spells, 0 = cantrip), school, ' +
        'class (spell lists and subclasses), cr_min/cr_max (monsters, 0.25 = 1/4), size, type (Undead, Beast...), rarity ' +
        '(Common, Uncommon, Rare, Very rare, Legendary, Artifact), category (Wondrous item, Weapon, Armor, Potion...), attunement, ' +
        'feat_category (Origin, General, Fighting Style, Epic Boon); query narrows by words. Then use lookup_rules (or its read) for ' +
        'the full entry. A book entry that repeats an SRD one is listed once.',
      inputSchema: {
        group: z.enum(GROUP_IDS).default('all'),
        query: z.string().max(120).optional(),
        book: z.string().max(6).optional(),
        level: z.number().int().min(0).max(9).optional(),
        school: z.string().max(20).optional(),
        class: z.string().max(20).optional(),
        cr_min: z.number().min(0).max(30).optional(),
        cr_max: z.number().min(0).max(30).optional(),
        size: z.string().max(12).optional(),
        type: z.string().max(20).optional(),
        rarity: z.string().max(20).optional(),
        category: z.string().max(20).optional(),
        attunement: z.boolean().optional(),
        feat_category: z.string().max(20).optional(),
        sort: z.enum(SORTS).optional(),
        desc: z.boolean().optional(),
        limit: z.number().int().min(1).max(60).default(30),
        offset: z.number().int().min(0).default(0)
      }
    },
    async (a): Promise<ToolResult> => {
      const lib = rules()
      if (!lib) return { content: [{ type: 'text', text: 'No rules library was found (Documents\\Solo Tabletop\\Rules).' }], isError: true }
      const title = (s: string | undefined): string | undefined => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : undefined)
      const r = await lib.browse({
        group: a.group,
        query: a.query,
        book: a.book?.toUpperCase(),
        level: a.level,
        school: title(a.school),
        className: title(a.class),
        crMin: a.cr_min,
        crMax: a.cr_max,
        size: title(a.size),
        type: title(a.type),
        rarity: a.rarity ? (/^very/i.test(a.rarity) ? 'Very rare' : title(a.rarity)) : undefined,
        category: a.category ? (/^wondrous/i.test(a.category) ? 'Wondrous item' : title(a.category)) : undefined,
        attunement: a.attunement,
        featCategory: a.feat_category ? FEAT_CATEGORIES.find((c) => c.toLowerCase() === a.feat_category!.toLowerCase()) ?? a.feat_category : undefined,
        sort: a.sort ?? (a.group === 'monsters' ? 'cr' : a.group === 'spells' ? 'level' : undefined),
        desc: a.desc,
        offset: a.offset,
        limit: a.limit
      })
      if (!r.total) return text('Nothing matches those filters.')
      const more = r.total > a.offset + r.rows.length ? `\n(${r.total - a.offset - r.rows.length} more: use offset ${a.offset + r.rows.length})` : ''
      return text(`${r.total} entries${a.offset ? `, from ${a.offset + 1}` : ''}:\n${r.rows.map(browseLine).join('\n')}${more}`)
    }
  )
  registerRulesPageTool(server, rules)
}

/** rules_page: a page of one of the player's own books, through the library's own reader. */
function registerRulesPageTool(server: McpServer, rules: () => RulesLibrary | null): void {
  server.registerTool(
    'rules_page',
    {
      title: 'Read a page of a rules book',
      description:
        rules()?.family === 'pf2e'
          ? "The plain text of one or two pages of a 2e book the player added to their own library, for wording the library text " +
            'and the index summary lack. The free rules that come with the app have no pages: read them with lookup_rules. pages: "212" or "212-213", as lookup_rules ' +
            'gives them. Use it rarely; search with lookup_rules first.'
          : "The plain text of one or two pages of a book the player added to their own library, for exact wording that the SRD " +
            'text and the index summary lack. The free rules that come with the app have no pages: read them with lookup_rules. pages: "212" or "212-213" (PDF page numbers, as lookup_rules gives them). Use it rarely; ' +
            'search with lookup_rules first.',
      inputSchema: {
        book: z.string().min(2).max(6),
        pages: z.string().min(1).max(13)
      }
    },
    async (a: { book: string; pages: string }): Promise<ToolResult> => {
      const lib = rules()
      if (!lib) return { content: [{ type: 'text', text: 'No rules library was found (Documents\\Solo Tabletop\\Rules).' }], isError: true }
      try {
        return text(await lib.page(a.book, a.pages))
      } catch (err) {
        if (err instanceof RulesError) return { content: [{ type: 'text', text: err.message }], isError: true }
        throw err
      }
    }
  )
}

export function registerBackupTool(server: McpServer, backup: (() => Promise<string>) | undefined): void {
  server.registerTool(
    'backup_now',
    {
      title: 'Back up the campaign',
      description:
        "Save a timestamped zip of the whole campaign folder (gm-secrets included) into the backup folder the player chose, e.g. " +
        'before a big rewrite of the files or at the end of a session. Changes nothing in the campaign. If no backup folder has ' +
        'been chosen it says so.',
      inputSchema: {}
    },
    async (): Promise<ToolResult> => {
      if (!backup) return { content: [{ type: 'text', text: 'Backups are not available here.' }], isError: true }
      try {
        return text(await backup())
      } catch (err) {
        return { content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }], isError: true }
      }
    }
  )
}

/** finish_handover: the GM has written its hand-over; the app restarts the console with a fresh conversation. */
export function registerHandoverTool(server: McpServer, finish?: (summary: string | null, force?: boolean) => string | Promise<string>): void {
  server.registerTool(
    'finish_handover',
    {
      title: 'Finish the hand-over',
      description:
        'Call this last, after writing the hand-over (the session digest, the "Story so far" journal tab, gm-secrets/handover.md and backup_now), ' +
        'when the player pressed New session or asked you to hand over. The app then restarts the GM console with a fresh ' +
        'conversation that catches up from those files. Optional summary: one or two sentences for the next GM (private).',
      inputSchema: {
        summary: z.string().max(1500).optional(),
        force: z.boolean().optional().describe('Hand over even though no session digest was written (only when nothing worth one happened)')
      }
    },
    async ({ summary, force }: { summary?: string; force?: boolean }): Promise<ToolResult> => {
      if (!finish) return { content: [{ type: 'text', text: 'New sessions are not available here.' }], isError: true }
      return text(await finish(summary?.trim() || null, force === true))
    }
  )
}

const PF2E_GROUP_IDS = PF2E_GROUPS.map((g) => g.id) as [string, ...string[]]
const PF2E_SORTS = ['name', 'book', 'level', 'rarity', 'category', 'kind'] as const

/** browse_rules for a 2e campaign: levels, traits, traditions and rarity instead of CR, school and attunement. */
function registerPf2eBrowse(server: McpServer, rules: () => RulesLibrary | null): void {
  server.registerTool(
    'browse_rules',
    {
      title: 'Browse the rules library',
      description:
        "List entries of one kind from the player's 2e library with filters and sort, for building encounters, treasure " +
        'and character options. group: spells (incl. focus spells, rituals), monsters (creatures, hazards), items, feats, classes ' +
        '(and archetypes), origins (ancestries, heritages, backgrounds), deities, conditions, rules or all. Filters: book (PC, PC2, ' +
        'GMC, MC, MC2, WOI, or a book the player added), level (exact: spell rank, feat or item level, creature level; -1 allowed), ' +
        'level_min/level_max, trait (e.g. fire, undead, dragon, healing), tradition (arcane, divine, occult, primal), rarity ' +
        '(common, uncommon, rare, unique), feat_type (ancestry, class, skill, general, archetype, mythic), class (class feats of one ' +
        'class), legacy (true to include ' +
        'Core Rulebook entries; off, the Remaster books are used). query narrows by words. Then lookup_rules (read) for the full entry.',
      inputSchema: {
        group: z.enum(PF2E_GROUP_IDS).default('all'),
        query: z.string().max(120).optional(),
        book: z.string().max(6).optional(),
        level: z.number().int().min(-1).max(25).optional(),
        level_min: z.number().int().min(-1).max(25).optional(),
        level_max: z.number().int().min(-1).max(25).optional(),
        trait: z.string().max(30).optional(),
        tradition: z.string().max(10).optional(),
        rarity: z.string().max(12).optional(),
        feat_type: z.string().max(12).optional(),
        class: z.string().max(20).optional().describe('Class feats of one class, e.g. "fighter"'),
        legacy: z.boolean().optional(),
        sort: z.enum(PF2E_SORTS).optional(),
        desc: z.boolean().optional(),
        limit: z.number().int().min(1).max(60).default(30),
        offset: z.number().int().min(0).default(0)
      }
    },
    async (a): Promise<ToolResult> => {
      const lib = rules()
      if (!lib) return { content: [{ type: 'text', text: 'No rules library was found (Documents\\Solo Tabletop\\Rules\\pf2e).' }], isError: true }
      const title = (s: string | undefined): string | undefined => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : undefined)
      const r = await lib.browse({
        group: a.group,
        query: a.query,
        book: a.book?.toUpperCase(),
        level: a.level,
        levelMin: a.level_min,
        levelMax: a.level_max,
        trait: a.trait,
        tradition: TRADITIONS.find((t) => t.toLowerCase() === a.tradition?.toLowerCase()),
        rarity: title(a.rarity),
        featCategory: title(a.feat_type),
        className: title(a.class),
        legacy: a.legacy,
        sort: a.sort ?? (a.group === 'monsters' || a.group === 'spells' || a.group === 'items' ? 'level' : undefined),
        desc: a.desc,
        offset: a.offset,
        limit: a.limit
      })
      if (!r.total) return text('Nothing matches those filters.')
      const more = r.total > a.offset + r.rows.length ? `\n(${r.total - a.offset - r.rows.length} more: use offset ${a.offset + r.rows.length})` : ''
      return text(`${r.total} entries${a.offset ? `, from ${a.offset + 1}` : ''}:\n${r.rows.map(browseLine).join('\n')}${more}`)
    }
  )
}
