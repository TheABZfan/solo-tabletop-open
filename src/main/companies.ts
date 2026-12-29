import path from 'node:path'
import { JsonStore, TableError } from './jsonStore'
import {
  CompaniesFileSchema,
  CompanySchema,
  EMPTY_COMPANIES,
  checkCompanies,
  companyArtKey,
  companyLook,
  findMember,
  slugId,
  type CompaniesFile,
  type Member
} from '../shared/companies'
import type { ArtRecipe } from '../shared/tokenArt'
import type { SceneView } from '../shared/scene'
import type { SheetView } from '../shared/sheet'
import type { Rank } from '../shared/emblems'

// Company colours on the Table: the file, the looks it puts on tokens and sheets, and changes to it.

export type CompanyStore = JsonStore<typeof CompaniesFileSchema>

export function companiesStore(dir: string): CompanyStore {
  return new JsonStore(path.join(dir, 'companies.json'), CompaniesFileSchema, { validate: checkCompanies, whenMissing: () => EMPTY_COMPANIES })
}

/**
 * Dress the tokens the player sees: a token whose name is on a company list wears the company's look and
 * its squad's symbol (members who keep their own symbol keep the one they already wear). A member
 * wearing a sprite keeps it, on a base in the company's colours.
 */
export function applyCompanyLooks(f: CompaniesFile | null, scene: SceneView, art: Record<string, ArtRecipe>): void {
  if (!f?.companies.length) return
  scene.tokens = scene.tokens.map((tk) => {
    const m = findMember(f, tk.name)
    if (!m) return tk
    const own = tk.art ? art[tk.art] : undefined
    // A sprite: one picture per sprite and squad (rank-and-file share it).
    const key = own?.kind === 'creature' ? `${companyArtKey(m)}~${tk.art}` : companyArtKey(m)
    art[key] = companyLook(m, own)
    return { ...tk, art: key }
  })
}

/** The same look on the preview of a sheet whose character is on a company list. */
export function applyCompanyLookToSheets(f: CompaniesFile | null, sheets: SheetView[]): void {
  if (!f?.companies.length) return
  for (const sv of sheets) {
    const m = findMember(f, sv.name)
    if (m) sv.tokenArt = companyLook(m, sv.tokenArt)
  }
}

// ---------------------------------------------------------------- changes (the GM's tool and the player's window)

function pickCompany(f: CompaniesFile, company?: string): CompaniesFile['companies'][number] {
  if (!f.companies.length) throw new TableError('No company is set up yet. The player sets one up under Company colours.')
  if (!company) {
    if (f.companies.length === 1) return f.companies[0]
    throw new TableError(`Say which company: ${f.companies.map((c) => c.id).join(', ')}.`)
  }
  const k = company.toLowerCase()
  const c = f.companies.find((x) => x.id === k || x.name.toLowerCase() === k)
  if (!c) throw new TableError(`There is no company "${company}". Companies: ${f.companies.map((x) => `${x.id} (${x.name})`).join(', ')}.`)
  return c
}

function pickSquad(c: CompaniesFile['companies'][number], squad: string): CompaniesFile['companies'][number]['squads'][number] {
  const k = squad.toLowerCase()
  const s = c.squads.find((x) => x.id === k || x.name.toLowerCase() === k)
  if (!s) throw new TableError(`${c.name} has no squad "${squad}". Squads: ${c.squads.map((x) => `${x.id} (${x.name})`).join(', ')}.`)
  return s
}

const clone = (f: CompaniesFile): CompaniesFile => JSON.parse(JSON.stringify(f)) as CompaniesFile

/** A new squad on the company's template: same look, its own symbol (not one another squad uses). */
export function addSquad(f: CompaniesFile, a: { company?: string; name: string; glyph: string; members?: Member[]; troops?: string[] }): { next: CompaniesFile; result: string } {
  const next = clone(f)
  const c = pickCompany(next, a.company)
  const id = slugId(a.name)
  if (c.squads.some((s) => s.id === id)) throw new TableError(`${c.name} already has a squad "${a.name}". Use add_member to add people to it.`)
  const taken = c.squads.find((s) => s.glyph === a.glyph)
  if (taken) throw new TableError(`${taken.name} already uses the symbol "${a.glyph}". Pick another that fits the new squad.`)
  c.squads.push({ id, name: a.name, glyph: a.glyph, members: a.members ?? [], ...(a.troops?.length ? { troops: a.troops } : {}) })
  return { next, result: `Added ${a.name} (squad ${id}) to ${c.name}, symbol ${a.glyph}${a.members?.length ? `, with ${a.members.map((m) => m.name).join(', ')}` : ''}.` }
}

/** Put someone on a squad's list (moving them if they were on another), or change their rank. */
export function addMember(
  f: CompaniesFile,
  a: { company?: string; squad: string; name: string; rank?: Rank; aliases?: string[]; keepSymbol?: boolean }
): { next: CompaniesFile; result: string } {
  const next = clone(f)
  const c = pickCompany(next, a.company)
  const s = pickSquad(c, a.squad)
  let moved = ''
  let old: Member | undefined
  for (const co of next.companies)
    for (const sq of co.squads) {
      const i = sq.members.findIndex((m) => m.name.toLowerCase() === a.name.toLowerCase())
      if (i >= 0) {
        old = sq.members[i]
        sq.members.splice(i, 1)
        if (sq !== s) moved = ` (moved from ${sq.name})`
      }
    }
  const m: Member = { ...(old ?? {}), name: a.name }
  if (a.rank !== undefined) {
    if (a.rank === 'none') delete m.rank
    else m.rank = a.rank
  }
  if (a.aliases) m.aliases = a.aliases
  if (a.keepSymbol !== undefined) m.keepSymbol = a.keepSymbol
  s.members.push(m)
  return { next, result: `${a.name} is on ${s.name}'s list${moved}${m.rank ? `, rank mark ${m.rank}` : ''}. Every token named "${a.name}" now wears the colours of ${c.name}.` }
}

export function removeMember(f: CompaniesFile, name: string): { next: CompaniesFile; result: string } {
  const next = clone(f)
  for (const c of next.companies)
    for (const s of c.squads) {
      const i = s.members.findIndex((m) => m.name.toLowerCase() === name.toLowerCase())
      if (i >= 0) {
        s.members.splice(i, 1)
        return { next, result: `${name} is off ${s.name}'s list; their tokens go back to their own pictures.` }
      }
    }
  throw new TableError(`"${name}" isn't on any company list.`)
}

export function setSquad(f: CompaniesFile, a: { company?: string; squad: string; name?: string; glyph?: string; troops?: string[] }): { next: CompaniesFile; result: string } {
  const next = clone(f)
  const c = pickCompany(next, a.company)
  const s = pickSquad(c, a.squad)
  if (a.glyph && a.glyph !== s.glyph) {
    const taken = c.squads.find((x) => x !== s && x.glyph === a.glyph)
    if (taken) throw new TableError(`${taken.name} already uses the symbol "${a.glyph}".`)
    s.glyph = a.glyph
  }
  if (a.name) s.name = a.name
  if (a.troops) {
    if (a.troops.length) s.troops = a.troops
    else delete s.troops
  }
  return { next, result: `${s.name} (squad ${s.id}): symbol ${s.glyph}${s.troops?.length ? `; rank-and-file: every token named ${s.troops.map((n) => `"${n}"`).join(' or ')} (any number)` : ''}.` }
}

/** The company's clothes on people sprites (its rank-and-file and named members who don't keep their own look). */
export function setLivery(f: CompaniesFile, a: { company?: string; livery: Record<string, string> }): { next: CompaniesFile; result: string } {
  const next = clone(f)
  const c = pickCompany(next, a.company)
  const parsed = CompanySchema.shape.livery.safeParse(a.livery)
  if (!parsed.success) throw new TableError(`Livery: give colours ("#rrggbb") for armour, metal, trim, cloak, cloakTrim, fur. ${parsed.error.issues.map((i) => i.message).join('; ')}`)
  if (parsed.data && Object.keys(parsed.data).length) c.livery = parsed.data
  else delete c.livery
  return { next, result: c.livery ? `${c.name}'s people wear ${Object.entries(c.livery).map(([k, v]) => `${k} ${v}`).join(', ')}.` : `${c.name} has no livery now.` }
}
