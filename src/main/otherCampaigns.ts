import fs from 'node:fs/promises'
import path from 'node:path'
import { fmBool, fmList, fmString, parseFrontMatter } from '../shared/frontMatter'

// Names and roles of the people the player has met in their OTHER campaigns, so a GM can avoid reusing them.
// Only what the player has already seen is read: revealed NPC cards and the PC and companion sheets. Nothing from
// gm-secrets/, hidden cards or session logs ever leaves its campaign, and the GM never gets file paths.

export interface CastEntry {
  name: string
  aliases: string[]
  /** The campaign's name (campaign.json), else its folder name. */
  campaign: string
  /** One short line: tags, faction and the first Fixed fact, as the player saw them. */
  role: string
  /** True for someone in the campaign being played (a name clash there is a different problem). */
  here?: boolean
}

/**
 * Names AI GMs reach for again and again. Fine for a passer-by, not for anyone who will stick around.
 * Lower case, single words.
 */
export const STOCK_NAMES = [
  'wren', 'elara', 'lyra', 'kael', 'thorne', 'aria', 'seraphina', 'rowan', 'finn', 'pip', 'vex', 'garrick', 'eldrin',
  'aldric', 'elric', 'kira', 'zara', 'talia', 'lira', 'brenna', 'cassian', 'dorian', 'isolde', 'sable', 'raven',
  'corwin', 'mira', 'elowen', 'thalia', 'kaelen', 'aelar', 'vesper', 'nyx', 'orin', 'jorah', 'brom', 'gareth', 'cedric',
  'evelyn', 'liora', 'sylas', 'tamsin', 'ember', 'ash', 'willow', 'briar', 'sage', 'lark', 'quill'
] as const

/** Words that don't make a name its own: titles, particles and kinship words. */
const FILLER = new Set([
  'the', 'of', 'and', 'von', 'van', 'de', 'del', 'da', 'di', 'la', 'le', 'du', 'ser', 'sir', 'lady', 'lord', 'dame',
  'mother', 'father', 'brother', 'sister', 'old', 'young', 'little', 'big', 'master', 'mistress', 'captain', 'sergeant',
  'corporal', 'private', 'king', 'queen', 'prince', 'princess', 'duke', 'count', 'baron', 'aunt', 'uncle', 'granny',
  'gran', 'mr', 'mrs', 'miss'
])

/** Lower case, accents gone, letters only, split into the words that carry the name. */
export function nameWords(name: string): string[] {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z\s'-]/g, ' ')
    .split(/[\s'-]+/)
    .filter((w) => w.length >= 3 && !FILLER.has(w))
}

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}

/** Two name words that would make the player think of each other: the same, or the same start and nearly the same. */
export function soundsAlike(a: string, b: string): 'same' | 'close' | null {
  if (a === b) return 'same'
  if (a.length < 4 || b.length < 4) return null
  if (a.slice(0, 2) !== b.slice(0, 2)) return null
  // "Wren" / "Wrena", "Basia" / "Basha": a couple of letters apart, starting alike.
  return editDistance(a, b) <= 2 && Math.abs(a.length - b.length) <= 2 ? 'close' : null
}

function firstFixedFact(body: string): string | null {
  const m = /^##\s*Fixed facts\s*$/im.exec(body)
  if (!m) return null
  for (const line of body.slice(m.index + m[0].length).split(/\r?\n/)) {
    if (/^##\s/.test(line)) break
    const b = /^\s*[-*]\s+(.*)$/.exec(line)
    if (b) return b[1].replace(/\*\*/g, '').trim()
  }
  return null
}

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s
}

async function readJson(file: string): Promise<Record<string, unknown> | null> {
  try {
    const v: unknown = JSON.parse(await fs.readFile(file, 'utf8'))
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

async function list(dir: string, ext: string): Promise<string[]> {
  try {
    return (await fs.readdir(dir, { withFileTypes: true })).filter((e) => e.isFile() && e.name.toLowerCase().endsWith(ext)).map((e) => path.join(dir, e.name))
  } catch {
    return []
  }
}

/** The people the player has met in one campaign (revealed cards, PC and companion sheets). */
export async function campaignCast(dir: string): Promise<CastEntry[]> {
  const meta = await readJson(path.join(dir, 'campaign.json'))
  if (!meta) return []
  const campaign = typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : path.basename(dir)
  const out: CastEntry[] = []
  const seen = new Set<string>()
  for (const file of await list(path.join(dir, 'npcs'), '.md')) {
    let doc
    try {
      doc = parseFrontMatter(await fs.readFile(file, 'utf8'))
    } catch {
      continue
    }
    if (!fmBool(doc.meta.revealed)) continue
    const name = fmString(doc.meta.name)?.trim()
    if (!name) continue
    const bits = [fmList(doc.meta.tags).join(', '), fmString(doc.meta.faction) ?? ''].filter(Boolean)
    const fact = firstFixedFact(doc.body)
    out.push({ name, aliases: fmList(doc.meta.aliases), campaign, role: clip([bits.join('; '), fact].filter(Boolean).join('. '), 160) })
    seen.add(name.toLowerCase())
  }
  for (const file of await list(path.join(dir, 'sheets'), '.json')) {
    const s = await readJson(file)
    if (!s || (s.kind !== 'pc' && s.kind !== 'companion')) continue
    const name = typeof s.name === 'string' ? s.name.trim() : ''
    if (!name || seen.has(name.toLowerCase())) continue
    const sub = typeof s.subtitle === 'string' ? s.subtitle : ''
    out.push({ name, aliases: [], campaign, role: clip([s.kind === 'pc' ? "The player's character" : 'companion', sub].filter(Boolean).join(', '), 160) })
    seen.add(name.toLowerCase())
  }
  return out
}

/** Everyone the player has met in their other campaigns (every campaign folder in campaignsDir except the open one). */
export async function otherCampaignsCast(campaignsDir: string | null | undefined, currentDir: string): Promise<CastEntry[]> {
  if (!campaignsDir) return []
  let dirs: string[] = []
  try {
    dirs = (await fs.readdir(campaignsDir, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => path.join(campaignsDir, e.name))
  } catch {
    return []
  }
  const cur = path.resolve(currentDir).toLowerCase()
  const out: CastEntry[] = []
  for (const d of dirs) if (path.resolve(d).toLowerCase() !== cur) out.push(...(await campaignCast(d)))
  return out
}

export interface NameCheck {
  /** Someone the player met elsewhere with a name word the same as this one. */
  taken: CastEntry[]
  /** Names that look or sound nearly the same. */
  close: CastEntry[]
  /** Someone in this campaign already called that. */
  here: CastEntry[]
  /** Words of the name that are stock fantasy names. */
  stock: string[]
}

export function checkName(name: string, others: CastEntry[], here: CastEntry[] = []): NameCheck {
  const words = nameWords(name)
  const hit = (e: CastEntry, kind: 'same' | 'close'): boolean =>
    [e.name, ...e.aliases].some((n) => nameWords(n).some((w) => words.some((x) => soundsAlike(x, w) === kind)))
  const taken = others.filter((e) => hit(e, 'same'))
  const close = others.filter((e) => !taken.includes(e) && hit(e, 'close'))
  return {
    taken,
    close,
    here: here.filter((e) => hit(e, 'same')),
    stock: words.filter((w) => (STOCK_NAMES as readonly string[]).includes(w))
  }
}

function line(e: CastEntry): string {
  return `- ${e.name}${e.aliases.length ? ` (also ${e.aliases.slice(0, 3).join(', ')})` : ''}, ${e.campaign}${e.role ? `: ${e.role}` : ''}`
}

/** The answer the GM reads. */
export function formatNameCheck(name: string, r: NameCheck): string {
  const parts: string[] = []
  if (r.taken.length)
    parts.push(`TAKEN: the player has already met someone with this name in another campaign. Pick another name for anyone important.\n${r.taken.slice(0, 8).map(line).join('\n')}`)
  if (r.close.length)
    parts.push(`TOO CLOSE: these names from the player's other campaigns look or sound nearly the same.\n${r.close.slice(0, 8).map(line).join('\n')}`)
  if (r.here.length) parts.push(`ALREADY USED in this campaign:\n${r.here.slice(0, 8).map((e) => `- ${e.name}${e.role ? `: ${e.role}` : ''}`).join('\n')}`)
  if (r.stock.length) parts.push(`STOCK NAME: ${r.stock.map((w) => w[0].toUpperCase() + w.slice(1)).join(', ')} is one AI GMs overuse. Fine for a passer-by; give anyone important something fresher.`)
  if (!parts.length) return `"${name}" is fresh: nobody the player has met in their other campaigns has a name like it, and it isn't a stock name.`
  return [`"${name}":`, ...parts, 'Minor and throwaway characters may keep a common name.'].join('\n\n')
}

/** The important people of the player's other campaigns, one line each, for steering clear of their names and shapes. */
export function formatCast(others: CastEntry[], limit = 150): string {
  if (!others.length) return 'The player has no other campaigns with people they have met, so there is nothing to avoid.'
  const byCampaign = new Map<string, CastEntry[]>()
  for (const e of others) byCampaign.set(e.campaign, [...(byCampaign.get(e.campaign) ?? []), e])
  const out: string[] = [
    "People the player has already met in their other campaigns. Don't reuse their names, and don't give anyone important here the same shape of story:"
  ]
  let n = 0
  for (const [c, list] of byCampaign) {
    out.push(`\n${c}:`)
    for (const e of list) {
      if (n++ >= limit) break
      out.push(line(e).replace(`, ${c}`, ''))
    }
  }
  if (others.length > limit) out.push(`\n(${others.length - limit} more not shown; call name_check with a name to test it against all of them.)`)
  return out.join('\n')
}
