import { ipcMain } from 'electron'
import type { RulesBrowseQuery } from '../../shared/rulesFacets'
import { str, type IpcContext } from './context'

const QUERY_STRINGS = ['group', 'query', 'book', 'school', 'className', 'size', 'type', 'rarity', 'category', 'featCategory', 'trait', 'tradition', 'sort'] as const
const QUERY_NUMBERS = ['level', 'crMin', 'crMax', 'levelMin', 'levelMax', 'offset', 'limit'] as const

function cleanBrowseQuery(q: unknown): RulesBrowseQuery | null {
  if (!q || typeof q !== 'object') return null
  const src = q as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const k of QUERY_STRINGS) {
    const v = src[k]
    if (v === undefined || v === null || v === '') continue
    if (!str(v, 120)) return null
    out[k] = v
  }
  for (const k of QUERY_NUMBERS) {
    const v = src[k]
    if (v === undefined || v === null) continue
    if (typeof v !== 'number' || !Number.isFinite(v)) return null
    out[k] = v
  }
  for (const k of ['attunement', 'repeats', 'desc', 'legacy'] as const) {
    const v = src[k]
    if (v === undefined || v === null) continue
    if (typeof v !== 'boolean') return null
    out[k] = v
  }
  return out as RulesBrowseQuery
}

/** The rules library: lookups from sheets, search, spells, and the Rules tab's browsing. */
export function registerRulesIpc(ctx: IpcContext): void {
  ipcMain.handle('rules:lookup', async (_e, name: unknown, kind: unknown) => {
    const rules = ctx.rules()
    if (!rules || !str(name, 120) || !(kind === undefined || kind === null || str(kind, 30))) return null
    return rules.lookup(name, (kind as string | null) ?? undefined)
  })
  ipcMain.handle('rules:search', async (_e, q: unknown, kind: unknown) => {
    const rules = ctx.rules()
    if (!rules || !str(q, 120) || !(kind === undefined || kind === null || str(kind, 30))) return []
    const hits = await rules.find(q, { kind: (kind as string | null) ?? undefined, limit: 12 })
    return hits.map((h) => ({ name: h.name, kind: h.kind, book: h.book, summary: h.summary ?? '' }))
  })
  ipcMain.handle('rules:spell', async (_e, name: unknown) => {
    const rules = ctx.rules()
    if (!rules || !str(name, 120)) return null
    return rules.spellInfo(name)
  })
  ipcMain.handle('rules:available', () => !!ctx.rules())
  ipcMain.handle('rules:info', () => ctx.rules()?.info() ?? null)
  ipcMain.handle('rules:browse', async (_e, q: unknown) => {
    const query = cleanBrowseQuery(q)
    const rules = ctx.rules()
    if (!rules || !query) return null
    return rules.browse(query)
  })
  ipcMain.handle('rules:entry', async (_e, id: unknown) => {
    const rules = ctx.rules()
    if (!rules || !Number.isInteger(id)) return null
    return rules.entry(id as number)
  })
}
