import { z } from 'zod'
import { BORDER_STYLES, GLYPHS, PATTERNS, SvgArtSchema, TOKEN_SHAPES, type ArtRecipe, type CreatureArt, type SvgArt } from './tokenArt'
import { RANKS, type Rank } from './emblems'
import { groupKey } from './spriteRules'

/**
 * Company colours (companies.json in the campaign folder): a company's tokens all share one look,
 * and each squad has its own symbol. Any token whose name is on a squad's list wears it, whatever
 * picture the GM gave it (like a look the player chose on a sheet).
 */

const Id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,47}$/, 'Use lower-case letters, digits and dashes.')
const Color = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use "#rrggbb".')

export const CompanyLookSchema = z.object({
  shape: z.enum(TOKEN_SHAPES).default('circle'),
  color: Color.default('#141210'),
  accent: Color.optional(),
  pattern: z.enum(PATTERNS).default('plain'),
  borderColor: Color.default('#d9a93a'),
  borderStyle: z.enum(BORDER_STYLES).default('single'),
  glyphColor: Color.default('#e8c25a')
})
export type CompanyLook = z.infer<typeof CompanyLookSchema>

export const MemberSchema = z.object({
  name: z.string().min(1).max(60),
  /** Other names the GM may put on the token ("Maret" for "Maret Holt", "Sergeant Falk"). */
  aliases: z.array(z.string().min(1).max(60)).max(8).optional(),
  rank: z.enum(RANKS).optional(),
  /** Keep the symbol and initials of the look the player chose (companions and their character): only the colours change. */
  keepSymbol: z.boolean().optional()
})
export type Member = z.infer<typeof MemberSchema>

export const SquadSchema = z.object({
  id: Id,
  name: z.string().min(1).max(60),
  glyph: z.string().min(1).max(30),
  members: z.array(MemberSchema).max(60),
  /** Rank-and-file names: every token called this (any number: "Blacks Spearman 3") is in the squad. */
  troops: z.array(z.string().min(1).max(60)).max(20).optional()
})
export type Squad = z.infer<typeof SquadSchema>

export const CompanySchema = z.object({
  id: Id,
  name: z.string().min(1).max(60),
  look: CompanyLookSchema,
  /** The company's clothes on people sprites (armour, cloak, trim...): its rank-and-file wear them. */
  livery: z.partialRecord(z.enum(['armour', 'metal', 'trim', 'cloak', 'cloakTrim', 'fur']), Color).optional(),
  squads: z.array(SquadSchema).max(30)
})
export type Company = z.infer<typeof CompanySchema>

export const CompaniesFileSchema = z.object({
  schemaVersion: z.literal(1),
  companies: z.array(CompanySchema).max(10)
})
export type CompaniesFile = z.infer<typeof CompaniesFileSchema>

export const EMPTY_COMPANIES: CompaniesFile = { schemaVersion: 1, companies: [] }

/** Extra checks: symbols exist, ids are unique, nobody is on two lists. Throws with a helpful message. */
export function checkCompanies(f: CompaniesFile): void {
  const seen = new Map<string, string>()
  const ids = new Set<string>()
  for (const c of f.companies) {
    if (ids.has(c.id)) throw new Error(`Two companies have the id "${c.id}".`)
    ids.add(c.id)
    const squads = new Set<string>()
    for (const s of c.squads) {
      if (squads.has(s.id)) throw new Error(`${c.name} has two squads with the id "${s.id}".`)
      squads.add(s.id)
      if (!GLYPHS[s.glyph]) throw new Error(`${s.name}: there is no symbol "${s.glyph}".`)
      for (const m of s.members) {
        for (const n of [m.name, ...(m.aliases ?? [])]) {
          const k = nameKey(n)
          const where = `${s.name} (${c.name})`
          const other = seen.get(k)
          if (other && other !== where) throw new Error(`"${n}" is on two lists: ${other} and ${where}.`)
          seen.set(k, where)
        }
      }
    }
  }
}

const TITLES = /^(captain|lieutenant|lt\.?|sergeant|sgt\.?|corporal|cpl\.?|lance-corporal|private|magister|first sergeant)\s+/i

/** Names compare without case, extra spaces or a numbered copy ("Rolf (2)"). */
export function nameKey(name: string): string {
  return name
    .replace(/\s*\(\d+\)\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

export interface CompanyMatch {
  company: Company
  squad: Squad
  member: Member
}

/** Which company list a token's name is on, if any. A token in disguise ("Joos (as Otto)") isn't. */
export function findMember(f: CompaniesFile | null | undefined, tokenName: string): CompanyMatch | undefined {
  if (!f || !f.companies.length) return undefined
  if (/\(\s*as\s+/i.test(tokenName)) return undefined
  const key = nameKey(tokenName)
  const bare = key.replace(TITLES, '')
  for (const company of f.companies)
    for (const squad of company.squads)
      for (const member of squad.members) {
        const names = [member.name, ...(member.aliases ?? [])].map(nameKey)
        if (names.includes(key) || names.includes(bare)) return { company, squad, member }
      }
  // Rank-and-file: a token named after a squad's troops ("Blacks Spearman 3").
  const group = groupKey(tokenName)
  for (const company of f.companies)
    for (const squad of company.squads)
      if (squad.troops?.some((n) => groupKey(n) === group || groupKey(n) === group.replace(TITLES, ''))) return { company, squad, member: { name: tokenName } }
  return undefined
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w))
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

/** The picture a company member's token wears. `own` is the look the token or sheet already has (kept when keepSymbol). */
export function companyArt(m: CompanyMatch, own?: ArtRecipe): SvgArt {
  const { company, squad, member } = m
  const look = company.look
  const keep = member.keepSymbol
  const ownSvg = own?.kind === 'svg' ? own : undefined
  const glyph = keep ? (ownSvg ? ownSvg.glyph : squad.glyph) : squad.glyph
  const initials = keep ? (ownSvg ? ownSvg.initials : initialsOf(member.name)) : undefined
  return SvgArtSchema.parse({
    kind: 'svg',
    shape: look.shape,
    color: look.color,
    ...(look.accent ? { accent: look.accent } : {}),
    pattern: look.pattern,
    borderColor: look.borderColor,
    borderStyle: look.borderStyle,
    glyphColor: look.glyphColor,
    side: 'party',
    ...(glyph ? { glyph } : {}),
    ...(initials ? { initials } : {}),
    ...(member.rank && member.rank !== 'none' ? { rank: member.rank } : {})
  })
}

/**
 * A member who wears a sprite keeps it: it stands on the company's colours instead (a disc base in the
 * company colour, rimmed in the company rim) with a badge: their own symbol when they keep it (the
 * sprite's own badge, else the squad's), else the squad's. Rank marks are left off sprites.
 */
export function companySprite(m: CompanyMatch, own: CreatureArt): CreatureArt {
  const { company, squad, member } = m
  const badge = member.keepSymbol ? (own.badge ?? squad.glyph) : squad.glyph
  // Everyone but the characters the player dressed themselves wears the company's clothes.
  const livery = !member.keepSymbol && own.template === 'person' && company.livery ? { colors: { ...(own.colors ?? {}), ...company.livery } } : {}
  return { ...own, ...livery, side: 'party', baseShape: 'disc', baseColor: company.look.color, borderColor: company.look.borderColor, badge, badgeColor: company.look.glyphColor }
}

/** What a member's token wears: the company disc, or (for a sprite) the sprite on the company's colours. */
export function companyLook(m: CompanyMatch, own?: ArtRecipe): ArtRecipe {
  return own?.kind === 'creature' ? companySprite(m, own) : companyArt(m, own)
}

/** The key the window uses for a member's picture (not a file; made fresh from companies.json). */
export function companyArtKey(m: CompanyMatch): string {
  const slug = groupKey(m.member.name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `co-${m.company.id}-${m.squad.id}-${slug}`
}

/** A short list for the GM: who is in which squad, with ranks. */
export function describeCompanies(f: CompaniesFile): string {
  if (!f.companies.length) return 'No company colours are set up in this campaign.'
  return f.companies
    .map((c) => {
      const look = `${c.look.shape}, ${c.look.color} with a ${c.look.borderColor} ${c.look.borderStyle} rim, symbols in ${c.look.glyphColor}`
      const squads = c.squads
        .map((s) => {
          const ms = s.members
            .map((m) => `${m.name}${m.rank && m.rank !== 'none' ? ` [${m.rank}]` : ''}${m.keepSymbol ? ' (own symbol)' : ''}${m.aliases?.length ? ` (also "${m.aliases.join('", "')}")` : ''}`)
            .join(', ')
          const troops = s.troops?.length ? `; rank-and-file: ${s.troops.map((n) => `"${n} N"`).join(', ')}` : ''
          return `  - ${s.name} (squad ${s.id}, symbol ${s.glyph}): ${ms || '(nobody yet)'}${troops}`
        })
        .join('\n')
      const livery = c.livery ? `; livery ${Object.entries(c.livery).map(([k, v]) => `${k} ${v}`).join(', ')}` : ''
      return `- ${c.name} (company ${c.id}; ${look}${livery}):\n${squads}`
    })
    .join('\n')
}

export function slugId(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/['’]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'squad'
  )
}

export type { Rank }
