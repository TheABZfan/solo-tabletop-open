import { existsSync, promises as fs } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { z } from 'zod'
import { atomicWriteText, exists, readText } from './fileStore'
import { GM_FILE, keepOldInstructions, moveToAgentsMd, readGmFile, stamp } from './gmFile'

export { stamp }
import { walkFolder } from './zip'
import type { BriefStatus, CampaignSummary, SystemSummary } from '../shared/campaigns'
import { MODULES, activeModules, type ModuleName } from '../shared/downtime'
import { houseRulesText } from '../shared/houseRules'
import { sessionZeroText } from '../shared/sessionZero'

export { scenePath } from './table'

/** Campaign templates, new campaigns, importing, and the GM's composed instructions, AGENTS.md (Phase 7). */

export class CampaignError extends Error {}

const TemplateSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  name: z.string().min(1).max(80),
  description: z.string().max(600).default(''),
  dir: z.string().regex(/^[A-Za-z0-9_-]{1,60}$/),
  notes: z
    .string()
    .regex(/^[A-Za-z0-9_.-]{1,60}\.md$/)
    .optional()
})

const SystemSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  name: z.string().min(1).max(80),
  version: z.string().max(20).default('0'),
  gmBrief: z
    .string()
    .regex(/^[A-Za-z0-9_.-]{1,60}\.md$/)
    .optional(),
  briefVersion: z.number().int().min(1).default(1),
  /** Which family of rules it belongs to; decides the rules library's reading, tools offered and turn rules. */
  family: z.enum(['dnd5e', 'pf2e']).default('dnd5e'),
  /** This system's rules library: a folder inside the Rules folder (Rules\\pf2e). Missing: the Rules folder itself. */
  rulesFolder: z
    .string()
    .regex(/^[a-z0-9-]{1,40}$/)
    .optional(),
  /** Campaign notes for a new campaign set in one of the player's worlds ({{WORLD}}, {{WORLD_DIR}} filled in). */
  worldNotes: z
    .string()
    .regex(/^[A-Za-z0-9_.-]{1,60}\.md$/)
    .optional(),
  templates: z.array(TemplateSchema).default([])
})
export type GameSystem = z.infer<typeof SystemSchema> & { dir: string }
export type CampaignTemplate = z.infer<typeof TemplateSchema>

/** Every game system folder (systems/<id>/system.json). Broken ones are left out. */
export async function loadSystems(systemsDir: string): Promise<GameSystem[]> {
  const out: GameSystem[] = []
  let names: string[] = []
  try {
    names = await fs.readdir(systemsDir)
  } catch {
    return out
  }
  // The app-wide layer (systems/shared) has its own version; a change there makes every system's brief newer.
  const shared = await sharedVersion(systemsDir)
  for (const n of names.sort()) {
    if (n === SHARED_DIR) continue
    const dir = path.join(systemsDir, n)
    try {
      const parsed = SystemSchema.parse(JSON.parse(await readText(path.join(dir, 'system.json'))))
      if (parsed.id !== n) continue
      out.push({ ...parsed, briefVersion: parsed.briefVersion + shared, dir })
    } catch {
      // not a system folder
    }
  }
  return out
}

/** The folder beside the systems that holds the app-wide GM instructions (brief sections and guide topics). */
export const SHARED_DIR = 'shared'

async function sharedVersion(systemsDir: string): Promise<number> {
  try {
    const v = (JSON.parse(await readText(path.join(systemsDir, SHARED_DIR, 'shared.json'))) as { version?: unknown }).version
    return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0
  } catch {
    return 0
  }
}

const SHARED_RE = /\{\{shared:([a-z0-9-]{1,60})\}\}\n?/g

/**
 * Fill in the app-wide sections a system brief asks for ({{shared:<name>}} on a line of its own) from
 * systems/shared/brief/<name>.md, so every system's brief carries the same table, pacing and session zero text.
 */
export async function expandShared(system: GameSystem, text: string): Promise<string> {
  const names = [...new Set([...text.matchAll(SHARED_RE)].map((m) => m[1]))]
  const parts = new Map<string, string>()
  for (const n of names) {
    try {
      parts.set(n, (await readText(path.join(system.dir, '..', SHARED_DIR, 'brief', `${n}.md`))).replace(/\r\n/g, '\n'))
    } catch {
      throw new CampaignError(`The ${system.name} GM brief asks for the shared section "${n}", which the app doesn't have.`)
    }
  }
  return text.replace(SHARED_RE, (_m, n: string) => parts.get(n) ?? '')
}

/** The free rules that come with the app (rules/ next to systems/): used where the player's own library has none. */
let bundledRules: string | null = null
export function setBundledRules(dir: string | null): void {
  bundledRules = dir
}
const hasIndex = (dir: string): boolean => existsSync(path.join(dir, 'index', 'entries.jsonl'))

/** What the player wants to be called (Settings, The table): in the GM's instructions, or nothing when it isn't set. */
let playerName: string | null = null
export function setPlayerName(name: string | null | undefined): void {
  playerName = name?.trim() || null
}

/** The rules library folder a system uses, inside the Rules folder (or the app's own, when that one lacks it). */
export function systemRulesDir(system: { rulesFolder?: string }, rulesDir: string | null | undefined): string | null {
  const inside = (root: string): string => (system.rulesFolder ? path.join(root, system.rulesFolder) : root)
  const own = rulesDir ? inside(rulesDir) : null
  if (bundledRules && !(own && hasIndex(own)) && hasIndex(inside(bundledRules))) return inside(bundledRules)
  return own
}

export function systemSummaries(systems: GameSystem[]): SystemSummary[] {
  return systems.map((s) => ({ id: s.id, name: s.name, templates: s.templates.map((t) => ({ id: t.id, name: t.name, description: t.description })) }))
}

// ---------- The GM's instructions (AGENTS.md) ----------

const BEGIN_RE = /<!-- solo-tabletop:gm-brief begin system=(\S+) version=(\d+)[^>]*-->/
const END = '<!-- solo-tabletop:gm-brief end -->'
export const CAMPAIGN_NOTES = '## Campaign notes'

/** The player's own notes about their rules library (Rules\GM-INSTRUCTIONS.md), without its title line. */
export async function readRulesNotes(rulesDir: string | null | undefined): Promise<string | null> {
  if (!rulesDir) return null
  try {
    let text = (await readText(path.join(rulesDir, 'GM-INSTRUCTIONS.md'))).replace(/\r\n/g, '\n').trim()
    text = text.replace(/^# .*\n+/, '')
    if (!text.trim()) return null
    return text.length > 20000 ? `${text.slice(0, 20000)}\n\n…(cut short)` : text
  } catch {
    return null
  }
}

const MODULES_RE = /<!-- solo-tabletop:gm-brief begin [^>]*?\bmodules=([a-z,]+)/

/** campaign.json "options" as written (missing: none). Read raw, so it works whatever the schema keeps. */
export async function readCampaignOptions(dir: string): Promise<Record<string, unknown>> {
  try {
    const c = JSON.parse(await readText(path.join(dir, 'campaign.json'))) as { options?: unknown }
    return c.options && typeof c.options === 'object' && !Array.isArray(c.options) ? (c.options as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** campaign.json "houseRules" as written (missing: null). Read raw, like the options. */
export async function readHouseRules(dir: string): Promise<unknown> {
  try {
    return (JSON.parse(await readText(path.join(dir, 'campaign.json'))) as { houseRules?: unknown }).houseRules ?? null
  } catch {
    return null
  }
}

/** campaign.json "sessionZero" as written (missing: null). Read raw, like the options. */
export async function readSessionZero(dir: string): Promise<unknown> {
  try {
    return (JSON.parse(await readText(path.join(dir, 'campaign.json'))) as { sessionZero?: unknown }).sessionZero ?? null
  } catch {
    return null
  }
}

const TABLE_RE = /<!-- solo-tabletop:gm-brief begin [^>]*?\btable=([0-9a-f]+)/
const HOUSE_RE = /<!-- solo-tabletop:gm-brief begin [^>]*?\bhouse=([0-9a-f]+)/
const houseHash = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 10)

/** The optional modules' GM texts (systems/<id>/modules/<name>.md) for the modules that are on. */
async function moduleTexts(system: GameSystem, modules: ModuleName[]): Promise<{ name: ModuleName; text: string }[]> {
  const out: { name: ModuleName; text: string }[] = []
  for (const m of MODULES.filter((x) => modules.includes(x))) {
    try {
      out.push({ name: m, text: (await readText(path.join(system.dir, 'modules', `${m}.md`))).replace(/\r\n/g, '\n').trim() })
    } catch {
      // This system has no text for the module.
    }
  }
  return out
}

/** The modules recorded in the instructions' begin marker. */
export function briefModules(text: string): string[] {
  const m = MODULES_RE.exec(text)
  return m ? m[1].split(',').filter(Boolean) : []
}

/**
 * The app-made part of the GM's instructions: the system's GM brief plus the library notes, between markers. The optional
 * modules that are on (Downtime) add their own sections and are named in the begin marker; with none
 * on, the text is exactly the core brief. So it is with the house rules the player switched on and with what they chose at session
 * zero: a section of their own, and a mark in the begin marker that changes with them.
 */
export async function composeBrief(system: GameSystem, baseRulesDir: string | null | undefined, worldsDir?: string | null, modules: ModuleName[] = [], houseRules: unknown = null, sessionZero: unknown = null): Promise<string> {
  const rulesDir = systemRulesDir(system, baseRulesDir)
  if (!system.gmBrief) throw new CampaignError(`The ${system.name} system has no GM brief.`)
  const brief = (await expandShared(system, (await readText(path.join(system.dir, system.gmBrief))).replace(/\r\n/g, '\n'))).trim()
  const rulesPath = rulesDir ? path.resolve(rulesDir) : '(no rules library was found; the rules tools will say so)'
  const notes = await readRulesNotes(rulesDir)
  const mods = await moduleTexts(system, modules)
  const house = houseRulesText(houseRules, system.family)
  const chosen = sessionZeroText(sessionZero, system.family)
  const parts = [
    `<!-- solo-tabletop:gm-brief begin system=${system.id} version=${system.briefVersion}${mods.length ? ` modules=${mods.map((m) => m.name).join(',')}` : ''}${house ? ` house=${houseHash(house)}` : ''}${chosen ? ` table=${houseHash(chosen)}` : ''} · Made by Solo Tabletop. "Update GM instructions" in the app rewrites everything down to the end marker; keep your own notes under "Campaign notes". -->`,
    '',
    brief
      .split('{{PLAYER}}')
      .join(playerName ? `, ${playerName} (call them that out of character; these instructions say "the player")` : '')
      .split('{{RULES_DIR}}')
      .join(rulesPath)
      .split('{{WORLDS_DIR}}')
      .join(worldsDir ? path.resolve(worldsDir) : 'the Worlds folder'),
    ''
  ]
  if (notes) {
    parts.push(
      '### Rules library notes',
      '',
      `The player's own notes about the library, from \`${path.join(rulesPath, 'GM-INSTRUCTIONS.md')}\`. Where they say to run`,
      '`rules.js` in a shell, use `lookup_rules`, `browse_rules` and `rules_page` instead: they do the same without a prompt.',
      '',
      notes,
      ''
    )
  }
  for (const m of mods) parts.push(m.text.split('{{RULES_DIR}}').join(rulesPath), '')
  if (house) parts.push(house, '')
  if (chosen) parts.push(chosen, '')
  parts.push(END)
  return parts.join('\n')
}

export function composeClaudeMd(brief: string, campaignNotes: string): string {
  const notes = campaignNotes.trim()
  return `${brief}\n\n${CAMPAIGN_NOTES}\n\n${notes ? `${notes}\n` : ''}`
}

/** Split existing GM instructions into its app-made part and the rest. */
export function splitClaudeMd(text: string): { system: string; version: number; rest: string } | null {
  const m = BEGIN_RE.exec(text)
  const end = text.indexOf(END)
  if (!m || end < 0 || end < m.index) return null
  return { system: m[1], version: Number(m[2]), rest: text.slice(end + END.length).replace(/^\s+/, '') }
}

export async function briefStatus(dir: string, systems: GameSystem[]): Promise<BriefStatus> {
  let text: string
  try {
    text = await readGmFile(dir)
  } catch {
    return { state: 'missing' }
  }
  const sys = await campaignSystem(dir, systems).catch(() => null)
  const split = splitClaudeMd(text)
  if (!split) return { state: 'old', latest: sys?.briefVersion }
  if (!sys) return { state: 'current', version: split.version }
  if (split.version < sys.briefVersion) return { state: 'outdated', version: split.version, latest: sys.briefVersion }
  // The optional modules switched on must match the ones whose texts are in the file.
  const want = (await moduleTexts(sys, activeModules(await readCampaignOptions(dir)))).map((m) => m.name)
  const have = briefModules(text)
  if (want.join(',') !== have.join(',')) return { state: 'modules', version: split.version, want, have }
  // So must the house rules.
  const house = houseRulesText(await readHouseRules(dir), sys.family)
  if ((house ? houseHash(house) : undefined) !== HOUSE_RE.exec(text)?.[1]) return { state: 'modules', version: split.version, want: [...want, 'house rules'], have }
  const chosen = sessionZeroText(await readSessionZero(dir), sys.family)
  if ((chosen ? houseHash(chosen) : undefined) !== TABLE_RE.exec(text)?.[1]) return { state: 'modules', version: split.version, want: [...want, 'session zero answers'], have }
  return { state: 'current', version: split.version }
}

/** The game system a campaign folder uses (campaign.json "system"). */
export async function campaignSystemOf(dir: string, systems: GameSystem[]): Promise<GameSystem> {
  return campaignSystem(dir, systems)
}

async function campaignSystem(dir: string, systems: GameSystem[]): Promise<GameSystem> {
  const c = JSON.parse(await readText(path.join(dir, 'campaign.json'))) as { system?: string }
  const sys = systems.find((s) => s.id === c.system)
  if (!sys) throw new CampaignError(`This campaign uses the game system "${c.system}", which the app doesn't have.`)
  return sys
}

/**
 * Rewrite the app-made part of a campaign's AGENTS.md from the system's current brief. The old file is saved in
 * gm-secrets/old-instructions/ first; the campaign notes are kept. A campaign still on CLAUDE.md is moved first.
 */
export async function refreshGmInstructions(
  dir: string,
  systems: GameSystem[],
  rulesDir: string | null | undefined,
  now = new Date(),
  worldsDir?: string | null
): Promise<{ savedAs: string | null }> {
  const sys = await campaignSystem(dir, systems)
  await moveToAgentsMd(dir, now)
  const file = path.join(dir, GM_FILE)
  let old: string | null = null
  try {
    old = await readText(file)
  } catch {
    old = null
  }
  const savedAs = old !== null ? await keepOldInstructions(dir, GM_FILE, old, now) : null
  const brief = await composeBrief(sys, rulesDir, worldsDir, activeModules(await readCampaignOptions(dir)), await readHouseRules(dir), await readSessionZero(dir))
  const split = old !== null ? splitClaudeMd(old) : null
  let text: string
  if (split) {
    const rest = split.rest.startsWith(CAMPAIGN_NOTES) ? split.rest : `${CAMPAIGN_NOTES}\n\n${split.rest}`
    text = `${brief}\n\n${rest.trimEnd()}\n`
  } else if (old !== null && old.trim()) {
    text = composeClaudeMd(
      brief,
      `This campaign was started with an older version of the app. Its earlier GM instructions are saved in
\`${savedAs}\`. The tool descriptions there are out of date (use this file for those), but read it once for anything
about this campaign's story, places and plans, and copy what matters here.`
    )
  } else {
    text = composeClaudeMd(brief, '')
  }
  await atomicWriteText(file, text)
  return { savedAs }
}

// ---------- Folders ----------

/** A folder name from a campaign name: Windows-safe, never empty. */
export function safeFolderName(name: string): string {
  const s = name
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
    .slice(0, 80)
    .trim()
  const reserved = /^(con|prn|aux|nul|com\d|lpt\d)$/i
  return !s || reserved.test(s) ? 'Campaign' : s
}

/** parent/name, or parent/name 2, name 3… if that is taken. */
export async function uniqueFolder(parent: string, name: string): Promise<string> {
  const base = safeFolderName(name)
  for (let i = 1; i < 1000; i++) {
    const dir = path.join(parent, i === 1 ? base : `${base} ${i}`)
    if (!(await exists(dir))) return dir
  }
  throw new CampaignError('Could not find a free folder name.')
}

const inside = (parent: string, child: string): boolean => {
  const rel = path.relative(path.resolve(parent), path.resolve(child))
  return !rel || (!rel.startsWith('..') && !path.isAbsolute(rel))
}

/** Copy a folder without following links. */
export async function copyFolder(from: string, to: string, opts: { skip?: (rel: string) => boolean } = {}): Promise<{ files: number; skipped: string[] }> {
  if (inside(from, to)) throw new CampaignError("A folder can't be copied into itself.")
  const walk = await walkFolder(from, opts)
  await fs.mkdir(to, { recursive: true })
  let files = 0
  for (const f of walk.files) {
    const out = path.join(to, ...f.name.replace(/\/$/, '').split('/'))
    if (!f.source) {
      await fs.mkdir(out, { recursive: true })
      continue
    }
    await fs.mkdir(path.dirname(out), { recursive: true })
    await fs.copyFile(f.source, out, fs.constants.COPYFILE_EXCL)
    files++
  }
  return { files, skipped: walk.skipped }
}

async function isEmptyOrMissing(dir: string): Promise<boolean> {
  try {
    return (await fs.readdir(dir)).length === 0
  } catch {
    return true
  }
}

async function editJson(file: string, fn: (d: Record<string, unknown>) => void): Promise<void> {
  const d = JSON.parse(await readText(file)) as Record<string, unknown>
  fn(d)
  await atomicWriteText(file, JSON.stringify(d, null, 2) + '\n')
}

/** Give the player's character (every pc sheet) a name, and the tokens linked to it. */
async function nameCharacter(dir: string, name: string): Promise<void> {
  const sheetsDir = path.join(dir, 'sheets')
  const pcs: string[] = []
  for (const f of await fs.readdir(sheetsDir).catch(() => [] as string[])) {
    if (!f.endsWith('.json')) continue
    const file = path.join(sheetsDir, f)
    const d = JSON.parse(await readText(file)) as { kind?: string; id?: string }
    if (d.kind !== 'pc' || !d.id) continue
    pcs.push(d.id)
    await editJson(file, (s) => (s.name = name))
  }
  if (!pcs.length) return
  const scenesDir = path.join(dir, 'scenes')
  for (const f of await fs.readdir(scenesDir).catch(() => [] as string[])) {
    if (!f.endsWith('.json') || f.endsWith('.fog.json')) continue
    await editJson(path.join(scenesDir, f), (s) => {
      const tokens = Array.isArray(s.tokens) ? (s.tokens as { sheet?: string; name?: string }[]) : []
      for (const t of tokens) if (t.sheet && pcs.includes(t.sheet)) t.name = name
    })
  }
}

export interface NewCampaign {
  systemId: string
  templateId: string
  /** The campaign folder (must not exist, or be empty). */
  dir: string
  name: string
  characterName?: string
  rulesDir?: string | null
  /** Campaign notes in place of the template's own. */
  notes?: string
  /** campaign.json "template" in place of the template id. */
  templateLabel?: string
  /** The player's Worlds folder (for the GM instructions). */
  worldsDir?: string | null
  /** Set the campaign in one of the player's worlds (a folder name in worldsDir). */
  world?: string | null
}

/** The campaign notes a template starts with: its own, or the ones for a campaign set in a world. */
async function startingNotes(sys: GameSystem, tpl: CampaignTemplate, world: string | null, worldRoot: string | null): Promise<string> {
  const own = tpl.notes ? await readText(path.join(sys.dir, tpl.notes)).catch(() => '') : ''
  if (!world || !worldRoot || !sys.worldNotes || tpl.id === 'starter') return own
  return (await readText(path.join(sys.dir, sys.worldNotes)).catch(() => own)).split('{{WORLD}}').join(world).split('{{WORLD_DIR}}').join(worldRoot)
}

/**
 * A campaign nobody has played yet moves to another of the player's worlds (or to none): the old world's untouched maps go, the
 * new one's come, and the campaign notes it started with are swapped (notes somebody has changed stay). campaign.json is the
 * caller's to change.
 */
export async function moveNewCampaign(dir: string, systems: GameSystem[], worldsDir: string, from: string | null, to: string | null): Promise<void> {
  const root = to ? await worldFolder(worldsDir, to) : null
  const oldRoot = from ? await worldFolder(worldsDir, from).catch(() => null) : null
  if (oldRoot) {
    for (const m of await worldMaps(oldRoot)) {
      const file = path.join(dir, 'maps', `${m.id}.json`)
      if ((await readText(file).catch(() => null)) === m.text) await fs.rm(file, { force: true })
    }
  }
  if (root) await installWorldMaps(dir, root)
  const sys = await campaignSystem(dir, systems)
  const made = (JSON.parse(await readText(path.join(dir, 'campaign.json'))) as { template?: string }).template
  const tpl = sys.templates.find((t) => t.id === made)
  if (!tpl) return
  const plain = (s: string): string => s.replace(/\r\n/g, '\n').trim()
  const file = path.join(dir, GM_FILE)
  const now = await readText(file).catch(() => null)
  const split = now === null ? null : splitClaudeMd(now)
  if (now === null || !split || plain(split.rest) !== plain(`${CAMPAIGN_NOTES}\n\n${await startingNotes(sys, tpl, from, oldRoot)}`)) return
  await atomicWriteText(file, composeClaudeMd(now.slice(0, now.indexOf(END) + END.length), await startingNotes(sys, tpl, to, root)))
}

/** Make a campaign from a system template. */
export async function createCampaign(systems: GameSystem[], o: NewCampaign): Promise<void> {
  const sys = systems.find((s) => s.id === o.systemId)
  if (!sys) throw new CampaignError(`There is no game system "${o.systemId}".`)
  const tpl = sys.templates.find((t) => t.id === o.templateId)
  if (!tpl) throw new CampaignError(`${sys.name} has no template "${o.templateId}".`)
  const name = o.name.trim().slice(0, 80)
  if (!name) throw new CampaignError('Give the campaign a name.')
  if (!(await isEmptyOrMissing(o.dir))) throw new CampaignError(`The folder "${o.dir}" is not empty.`)
  await copyFolder(path.join(sys.dir, tpl.dir), o.dir)
  const worldRoot = o.world ? await worldFolder(o.worldsDir, o.world) : null
  await editJson(path.join(o.dir, 'campaign.json'), (c) => {
    c.name = name
    c.system = sys.id
    c.template = o.templateLabel ?? tpl.id
    if (o.world) c.world = o.world
    // The session zero form waits in a campaign with nothing in it yet; the starter and imports have a story already.
    if (tpl.id !== 'starter' && !o.notes) c.sessionZero = { state: 'open', answers: {} }
  })
  if (o.characterName?.trim()) await nameCharacter(o.dir, o.characterName.trim().slice(0, 60))
  const notes = o.notes ?? (await startingNotes(sys, tpl, o.world ?? null, worldRoot))
  await atomicWriteText(path.join(o.dir, GM_FILE), composeClaudeMd(await composeBrief(sys, o.rulesDir, o.worldsDir, activeModules(await readCampaignOptions(o.dir)), await readHouseRules(o.dir)), notes))
  if (worldRoot) await installWorldMaps(o.dir, worldRoot)
}

// ---------- Worlds ----------

/** A world's folder (<worldsDir>/<name>); throws if it isn't there. */
export async function worldFolder(worldsDir: string | null | undefined, name: string): Promise<string> {
  if (!worldsDir) throw new CampaignError('No Worlds folder is set.')
  if (!name.trim() || /[\\/]|^\.\.?$/.test(name)) throw new CampaignError('Bad world name.')
  const dir = path.join(worldsDir, name)
  try {
    if ((await fs.stat(dir)).isDirectory()) return path.resolve(dir)
  } catch {
    // below
  }
  throw new CampaignError(`There is no world "${name}" in ${worldsDir}.`)
}

/**
 * Copy a world's ready-made maps (*.map.json anywhere in its folder) into the campaign's maps/, unless the campaign
 * already has a map with that id (the campaign's copy holds its own travel log and pins). Pictures named relative to
 * the map file become "world:<path in the world folder>". Returns the ids copied.
 */
export async function installWorldMaps(campaignDir: string, worldRoot: string): Promise<string[]> {
  const out: string[] = []
  for (const m of await worldMaps(worldRoot)) {
    const target = path.join(campaignDir, 'maps', `${m.id}.json`)
    if (await exists(target)) continue
    await fs.mkdir(path.dirname(target), { recursive: true })
    await atomicWriteText(target, m.text)
    out.push(m.id)
  }
  return out
}

/** A world's ready-made maps as a campaign gets them. Broken ones are left out. */
async function worldMaps(worldRoot: string): Promise<{ id: string; text: string }[]> {
  const { RegionMapSchema, checkMap } = await import('../shared/places')
  const { walkFolder } = await import('./zip')
  const walk = await walkFolder(worldRoot, { skip: (rel) => rel.startsWith('.') })
  const out: { id: string; text: string }[] = []
  for (const f of walk.files) {
    if (!f.source || !f.name.toLowerCase().endsWith('.map.json')) continue
    const id = path.basename(f.name).slice(0, -'.map.json'.length).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64)
    if (!id || out.some((m) => m.id === id)) continue
    let map
    try {
      const raw = JSON.parse(await readText(f.source)) as Record<string, unknown>
      if (typeof raw.image === 'string' && !/^world:/i.test(raw.image)) {
        const rel = path.posix.normalize(path.posix.join(path.posix.dirname(f.name), raw.image.replace(/\\/g, '/')))
        if (rel.startsWith('..')) delete raw.image
        else raw.image = `world:${rel}`
      }
      map = RegionMapSchema.parse({ schemaVersion: 1, revealed: true, ...raw })
      checkMap(map)
    } catch {
      continue
    }
    out.push({ id, text: JSON.stringify(map, null, 2) + '\n' })
  }
  return out
}

/** Set (or clear) the world a campaign is set in, and bring in the world's maps. */
export async function linkWorld(campaignDir: string, worldsDir: string | null | undefined, world: string | null): Promise<{ maps: string[] }> {
  const root = world ? await worldFolder(worldsDir, world) : null
  await editJson(path.join(campaignDir, 'campaign.json'), (c) => {
    if (world) c.world = world
    else delete c.world
  })
  return { maps: root ? await installWorldMaps(campaignDir, root) : [] }
}

/** The world a campaign is set in (campaign.json "world"), or null. */
export async function readCampaignWorld(dir: string): Promise<string | null> {
  try {
    const c = JSON.parse(await readText(path.join(dir, 'campaign.json'))) as { world?: unknown }
    return typeof c.world === 'string' && c.world.trim() ? c.world : null
  } catch {
    return null
  }
}

/** First launch, or an empty folder opened: make the starter campaign there. */
export async function ensureCampaign(
  dir: string,
  systems: GameSystem[],
  rulesDir: string | null | undefined,
  name = 'Test Campaign',
  worldsDir?: string | null
): Promise<void> {
  if (await exists(path.join(dir, 'campaign.json'))) return
  const sys = systems[0]
  if (!sys) throw new CampaignError('The app has no game systems.')
  await createCampaign(systems, { systemId: sys.id, templateId: sys.templates[0]?.id ?? '', dir, name, rulesDir, worldsDir })
}

export async function isCampaign(dir: string): Promise<boolean> {
  return exists(path.join(dir, 'campaign.json'))
}

/** Copy a Solo Tabletop campaign folder into the campaigns folder. Returns the new folder. */
export async function importCampaignFolder(from: string, campaignsDir: string): Promise<string> {
  if (!(await isCampaign(from))) throw new CampaignError('That folder is not a Solo Tabletop campaign.')
  if (inside(from, campaignsDir)) throw new CampaignError('That folder holds your Campaigns folder, so it cannot be copied into it.')
  const to = await uniqueFolder(campaignsDir, path.basename(path.resolve(from)))
  await copyFolder(from, to, { skip: (rel) => rel === '.mcp.json' })
  return to
}

const OLD_GM_FILE = /^(CLAUDE(\.local)?|AGENTS)\.md$/i

/**
 * Turn any other folder (a campaign the player ran before the app, notes, a world bible) into a new Blank campaign, with
 * the old files under imported/ and the old instructions (CLAUDE.md or AGENTS.md) in the campaign notes.
 */
export async function importPlainFolder(
  from: string,
  campaignsDir: string,
  systems: GameSystem[],
  rulesDir: string | null | undefined,
  now = new Date(),
  worldsDir?: string | null
): Promise<string> {
  const src = path.resolve(from)
  if (inside(src, campaignsDir)) throw new CampaignError('That folder holds your Campaigns folder, so it cannot be imported into it.')
  const sys = systems.find((s) => s.templates.some((t) => t.id === 'blank')) ?? systems[0]
  if (!sys) throw new CampaignError('The app has no game systems.')
  const name = path.basename(src)
  const to = await uniqueFolder(campaignsDir, name)
  // Check size and links before making anything.
  await walkFolder(src)
  let oldBrief = ''
  try {
    oldBrief = (await readGmFile(src)).trim()
  } catch {
    oldBrief = ''
  }
  const oldName = (await exists(path.join(src, 'CLAUDE.md'))) ? 'CLAUDE' : 'AGENTS'
  const quoted = oldBrief.length > 30000 ? `${oldBrief.slice(0, 30000)}\n\n…(cut short; the whole file is \`imported/${oldName} (old).md\`)` : oldBrief
  const notes = [
    `This campaign was imported on ${now.toISOString().slice(0, 10)} from \`${src}\`. The player played or planned it before it moved into`,
    'the app. Everything from that folder is in `imported/` (any `CLAUDE.md` or `AGENTS.md` there was renamed, e.g. `CLAUDE (old).md`).',
    '',
    'Before the first scene:',
    '',
    '1. Read `imported/`' + (oldBrief ? ', starting with the old instructions below.' : '.'),
    "2. Turn what matters into the app's files: journal pages (quests, places, people, a \"Story so far\" page), NPC cards",
    "   (revealed only for people the player has met), the player's character sheet (`sheets/pc.json`, id `pc`), and a scene card,",
    '   region map or battlemap for where the story stands. Keep secrets and plans in `gm-secrets/`.',
    '3. Tell the player what you set up, then carry on the story.',
    ...(oldBrief ? ['', `### The old ${oldName}.md`, '', quoted] : [])
  ].join('\n')
  await createCampaign(systems, { systemId: sys.id, templateId: sys.templates.find((t) => t.id === 'blank')?.id ?? sys.templates[0].id, dir: to, name, rulesDir, worldsDir, notes, templateLabel: 'import' })
  try {
    await copyFolder(src, path.join(to, 'imported'))
    await renameOldGmFiles(path.join(to, 'imported'))
  } catch (err) {
    await fs.rm(to, { recursive: true, force: true })
    throw err
  }
  return to
}

/** An agent would load a CLAUDE.md or AGENTS.md inside imported/ as instructions; rename them so only ours count. */
async function renameOldGmFiles(dir: string): Promise<void> {
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name)
    if (e.isDirectory()) await renameOldGmFiles(full)
    else if (e.isFile() && OLD_GM_FILE.test(e.name)) {
      const base = e.name.replace(/\.md$/i, '')
      let target = path.join(dir, `${base} (old).md`)
      for (let i = 2; await exists(target); i++) target = path.join(dir, `${base} (old ${i}).md`)
      await fs.rename(full, target)
    }
  }
}

/** Campaign folders inside the campaigns folder, most recently played first. */
export async function listCampaigns(campaignsDir: string): Promise<CampaignSummary[]> {
  const out: CampaignSummary[] = []
  let entries: import('node:fs').Dirent[] = []
  try {
    entries = await fs.readdir(campaignsDir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const e of entries) {
    if (!e.isDirectory()) continue
    const dir = path.join(campaignsDir, e.name)
    const file = await fs.stat(path.join(dir, 'campaign.json')).catch(() => null)
    if (!file) continue // not a campaign
    try {
      const c = JSON.parse(await readText(path.join(dir, 'campaign.json'))) as { name?: string; system?: string }
      let played = file.mtimeMs
      for (const f of ['logs/table-log.jsonl', 'logs/events.jsonl']) {
        const t = await fs
          .stat(path.join(dir, f))
          .then((s) => s.mtimeMs)
          .catch(() => 0)
        played = Math.max(played, t)
      }
      out.push({ dir, folder: e.name, name: typeof c.name === 'string' ? c.name : e.name, system: typeof c.system === 'string' ? c.system : '?', lastPlayed: played })
    } catch {
      out.push({ dir, folder: e.name, name: e.name, system: '?', lastPlayed: file.mtimeMs, damaged: true })
    }
  }
  return out.sort((a, b) => b.lastPlayed - a.lastPlayed)
}
