import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Table } from './table'
import { TableError } from './jsonStore'
import { addMember, addSquad, removeMember, setLivery, setSquad } from './companies'
import { companyArt, describeCompanies, findMember, type CompaniesFile } from '../shared/companies'
import { RANKS } from '../shared/emblems'
import { GLYPH_NAMES, type ArtRecipe } from '../shared/tokenArt'
import { text, type Content, type ToolResult } from './mcpToolKit'

type Guard = <A>(fn: (t: Table, a: A) => Promise<ToolResult>) => (a: A) => Promise<ToolResult>

type Args = {
  action: 'list' | 'add_squad' | 'add_member' | 'remove_member' | 'set_squad' | 'set_livery'
  company?: string
  squad?: string
  name?: string
  glyph?: string
  rank?: (typeof RANKS)[number]
  aliases?: string[]
  keep_symbol?: boolean
  members?: { name: string; rank?: (typeof RANKS)[number]; aliases?: string[] }[]
  troops?: string[]
  livery?: Record<string, string>
}

/** Company colours: the GM keeps the squad lists up to date and makes new squads on the company's template. */
export function registerCompanyTools(server: McpServer, guard: Guard, renderArt?: (art: ArtRecipe) => Promise<Buffer | null>): void {
  server.registerTool(
    'company_colours',
    {
      title: 'Company colours: squads and their token symbols',
      description:
        "A company's tokens all share one look (the player sets it under Company colours) and each squad has its own symbol. Any " +
        'token whose name is on a squad list wears it on every map by itself, whatever art you give it; a token named "X (as Y)" ' +
        'is in disguise and does not. Actions: list (who is in which squad, with ranks); add_member (squad, name, optional rank, ' +
        'aliases for other names you put on tokens; also moves someone between squads or changes their rank; rank "none" clears it); ' +
        'remove_member (name); add_squad (name, glyph, optional members): a NEW squad always goes on the same template, with a ' +
        'symbol that fits what the squad is and that no other squad of the company uses; set_squad (squad, new glyph or name). ' +
        'troops (add_squad, set_squad): rank-and-file token names, e.g. ["Blacks Spearman"]: every "Blacks Spearman 1, 2, 3..." ' +
        'is in the squad without listing each. set_livery (livery: armour, metal, trim, cloak, cloakTrim, fur as "#rrggbb"): the ' +
        "company's clothes on people sprites, worn by its rank-and-file and members who don't keep their own look. " +
        `Ranks: ${RANKS.join(', ')}. Symbols: ${GLYPH_NAMES.join(', ')}. add_squad and set_squad return a preview.`,
      inputSchema: {
        action: z.enum(['list', 'add_squad', 'add_member', 'remove_member', 'set_squad', 'set_livery']),
        company: z.string().max(60).optional().describe('Company id or name (only needed when there is more than one)'),
        squad: z.string().max(60).optional().describe('Squad id or name (add_member, set_squad)'),
        name: z.string().max(60).optional().describe('Member name (add_member, remove_member) or squad name (add_squad, set_squad renames)'),
        glyph: z.string().max(30).optional().describe('Squad symbol (add_squad, set_squad)'),
        rank: z.enum(RANKS).optional(),
        aliases: z.array(z.string().max(60)).max(8).optional(),
        keep_symbol: z.boolean().optional().describe("Keep the symbol of the look the player chose for this character (companions, their PC); only the colours change"),
        members: z.array(z.object({ name: z.string().max(60), rank: z.enum(RANKS).optional(), aliases: z.array(z.string().max(60)).max(8).optional() })).max(30).optional(),
        troops: z.array(z.string().min(1).max(60)).max(20).optional().describe('Rank-and-file token names for the squad ([] to clear)'),
        livery: z.record(z.string(), z.string()).optional().describe('set_livery: colours of the company clothes ({} to clear)')
      }
    },
    guard(async (t, a: Args) => {
      const need = (v: string | undefined, what: string): string => {
        if (!v) throw new TableError(`Give ${what}.`)
        return v
      }
      if (a.action === 'list') return text(describeCompanies(t.companies.current ?? { schemaVersion: 1, companies: [] }))
      const result = await t.companies.update((f: CompaniesFile) => {
        switch (a.action) {
          case 'add_squad':
            return addSquad(f, {
              company: a.company,
              name: need(a.name, 'name (the squad name)'),
              glyph: need(a.glyph, 'glyph'),
              members: (a.members ?? []).map((m) => ({ name: m.name, ...(m.rank && m.rank !== 'none' ? { rank: m.rank } : {}), ...(m.aliases?.length ? { aliases: m.aliases } : {}) })),
              troops: a.troops
            })
          case 'add_member':
            return addMember(f, { company: a.company, squad: need(a.squad, 'squad'), name: need(a.name, 'name'), rank: a.rank, aliases: a.aliases, keepSymbol: a.keep_symbol })
          case 'remove_member':
            return removeMember(f, need(a.name, 'name'))
          case 'set_squad':
            return setSquad(f, { company: a.company, squad: need(a.squad, 'squad'), name: a.name, glyph: a.glyph, troops: a.troops })
          case 'set_livery':
            return setLivery(f, { company: a.company, livery: a.livery ?? {} })
          default:
            throw new TableError('Unknown action.')
        }
      })
      await t.logLine('gm', 'token', result)
      const r = text(result)
      // A preview of the squad's token, for a new squad or a new symbol.
      if ((a.action === 'add_squad' || a.action === 'set_squad') && renderArt) {
        const f = t.companies.current
        const wanted = [a.name, a.squad].filter((x): x is string => !!x).map((x) => x.toLowerCase())
        const sq = f?.companies.flatMap((c) => c.squads.map((s) => ({ c, s }))).find(({ s }) => wanted.includes(s.name.toLowerCase()) || wanted.includes(s.id))
        if (sq) {
          const art = companyArt({ company: sq.c, squad: sq.s, member: sq.s.members[0] ?? { name: sq.s.name } })
          const png = await renderArt(art).catch(() => null)
          if (png?.length) r.content.push({ type: 'image', data: png.toString('base64'), mimeType: 'image/png' } as Content)
        }
      }
      return r
    })
  )
}

/** For add_token and the table description: the company look a token name would wear. */
export function companyNote(t: Table, name: string): string {
  const m = findMember(t.companies.current, name)
  return m ? ` It wears the colours of ${m.company.name} (${m.squad.name}).` : ''
}
