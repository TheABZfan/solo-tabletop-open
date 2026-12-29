import { useEffect, useMemo, useRef, useState } from 'react'
import { useKept } from './keep'
import type { RulesLookup } from '../../shared/rules'
import {
  CLASS_NAMES,
  CREATURE_TYPE_NAMES,
  FEAT_CATEGORIES,
  ITEM_CATEGORIES,
  RARITIES,
  PF2E_CLASSES,
  PF2E_FEAT_TYPES,
  PF2E_RARITIES,
  RULES_GROUPS,
  SCHOOLS,
  TRADITIONS,
  SIZES,
  crText,
  type RulesBrowseQuery,
  type RulesBrowseResult,
  type RulesInfo,
  type RulesRow
} from '../../shared/rulesFacets'
import { Markdown } from './Markdown'

type Sort = NonNullable<RulesBrowseQuery['sort']>
interface Column {
  key: Sort | 'summary' | 'where' | 'traits' | 'traditions'
  label: string
  cell: (r: RulesRow) => string
}

const name: Column = { key: 'name', label: 'Name', cell: (r) => r.name }
const book: Column = { key: 'book', label: 'Book', cell: (r) => r.book }
const summary: Column = { key: 'summary', label: 'Summary', cell: (r) => r.summary }

const COLUMNS: Record<string, Column[]> = {
  spells: [
    name,
    { key: 'level', label: 'Level', cell: (r) => (r.level === undefined ? '' : r.level === 0 ? 'Cantrip' : String(r.level)) },
    { key: 'school', label: 'School', cell: (r) => r.school ?? '' },
    { key: 'class', label: 'Classes', cell: (r) => r.classes?.join(', ') ?? '' },
    book,
    summary
  ],
  monsters: [
    name,
    { key: 'cr', label: 'CR', cell: (r) => crText(r.cr) },
    { key: 'size', label: 'Size', cell: (r) => r.size ?? '' },
    { key: 'type', label: 'Type', cell: (r) => r.type ?? '' },
    book,
    summary
  ],
  items: [
    name,
    { key: 'category', label: 'Kind', cell: (r) => r.category ?? '' },
    { key: 'rarity', label: 'Rarity', cell: (r) => (r.rarity ?? '') + (r.attunement ? ' (attune)' : '') },
    book,
    summary
  ],
  feats: [name, { key: 'category', label: 'Category', cell: (r) => r.featCategory ?? '' }, book, summary],
  subclasses: [name, { key: 'class', label: 'Class', cell: (r) => r.parentClass ?? '' }, book, summary],
  default: [name, { key: 'kind', label: 'Kind', cell: (r) => r.kind.replace(/-/g, ' ') }, book, summary]
}

const pfLevel: Column = { key: 'level', label: 'Level', cell: (r) => (r.level === undefined ? '' : String(r.level)) }
const pfRarity: Column = { key: 'rarity', label: 'Rarity', cell: (r) => r.rarity ?? '' }
const pfTraits: Column = { key: 'traits', label: 'Traits', cell: (r) => r.traits?.join(', ') ?? '' }
const pfSummary = summary

/** 2e columns: level (spell rank), rarity and traits matter most. */
const PF2E_COLUMNS: Record<string, Column[]> = {
  spells: [name, { ...pfLevel, label: 'Rank' }, { key: 'traditions', label: 'Traditions', cell: (r) => r.traditions?.join(', ') ?? '' }, pfTraits, book, pfSummary],
  monsters: [name, pfLevel, pfRarity, pfTraits, book, pfSummary],
  items: [name, pfLevel, pfRarity, pfTraits, book, pfSummary],
  feats: [name, pfLevel, { key: 'category', label: 'Type', cell: (r) => (r.parentClass ? `${r.parentClass}` : r.featCategory ?? '') }, pfTraits, book, pfSummary],
  default: [name, { key: 'kind', label: 'Kind', cell: (r) => r.kind.replace(/-/g, ' ') }, pfLevel, book, pfSummary]
}

const PF2E_LEVELS = Array.from({ length: 27 }, (_, i) => String(i - 1))
/** The books whose open rules text comes with the app. */
const ORC_BOOKS = new Set(['PC', 'PC2', 'GMC', 'MC', 'MC2', 'WOI'])

const PAGE = 200

/** The Rules tab: search and browse the player's rules library, filter and sort, open an entry. */
export function RulesView(props: { onLink: (name: string) => void }): JSX.Element {
  const [group, setGroup] = useKept('rules:group', 'spells')
  const [query, setQuery] = useKept('rules:query', '')
  const [q, setQ] = useState(query)
  const [filters, setFilters] = useKept<RulesBrowseQuery>('rules:filters', {})
  const [sort, setSort] = useKept<{ key?: Sort; desc: boolean }>('rules:sort', { desc: false })
  const [repeats, setRepeats] = useKept('rules:repeats', false)
  const [limit, setLimit] = useKept('rules:limit', PAGE)
  const [result, setResult] = useState<RulesBrowseResult | null | undefined>(undefined)
  const [open, setOpen] = useKept<{ row: RulesRow; entry: RulesLookup | null | undefined } | null>('rules:open', null)
  const [info, setInfo] = useState<RulesInfo | null>(null)
  const seq = useRef(0)
  const pf2e = info?.family === 'pf2e'

  // Which library the open campaign uses (5e or 2e): its groups and filters.
  useEffect(() => {
    void window.tabletop.rules.info().then((i) => {
      setInfo(i)
      if (i && !i.groups.some((g) => g.id === group)) setGroup('all')
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Search as you type, a moment after the last key.
  useEffect(() => {
    const t = setTimeout(() => setQ(query), 200)
    return () => clearTimeout(t)
  }, [query])

  useEffect(() => {
    const n = ++seq.current
    void window.tabletop.rules.browse({ ...filters, group, query: q || undefined, repeats, sort: sort.key, desc: sort.desc, limit }).then((r) => {
      if (n === seq.current) setResult(r)
    })
  }, [group, q, filters, sort, repeats, limit])

  const columns = pf2e ? (PF2E_COLUMNS[group] ?? PF2E_COLUMNS.default) : (COLUMNS[group] ?? COLUMNS.default)
  const groups = info?.groups ?? RULES_GROUPS
  const setFilter = (patch: RulesBrowseQuery): void => {
    setFilters((f) => {
      const next = { ...f, ...patch }
      for (const k of Object.keys(next) as (keyof RulesBrowseQuery)[]) if (next[k] === undefined || next[k] === '') delete next[k]
      return next
    })
    setLimit(PAGE)
  }
  const pick = (label: string, key: keyof RulesBrowseQuery, options: string[], testId?: string): JSX.Element => (
    <label className="rules-filter">
      {label}
      <select value={(filters[key] as string | undefined) ?? ''} onChange={(e) => setFilter({ [key]: e.target.value || undefined })} data-testid={testId}>
        <option value="">Any</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  )
  const crOptions = useMemo(() => ['0', '1/8', '1/4', '1/2', ...Array.from({ length: 30 }, (_, i) => String(i + 1))], [])
  const crNum = (s: string): number | undefined => (s === '' ? undefined : s.includes('/') ? 1 / Number(s.split('/')[1]) : Number(s))

  const openRow = (row: RulesRow): void => {
    setOpen({ row, entry: undefined })
    void window.tabletop.rules.entry(row.id).then((entry) => setOpen((o) => (o && o.row.id === row.id ? { row, entry } : o)))
  }

  if (result === null) {
    return (
      <div className="notes-view rules-view" data-testid="rules-view">
        <h1>Rules</h1>
        <p className="muted">The rules library wasn't found (Documents\Solo Tabletop\Rules), so there is nothing to browse.</p>
      </div>
    )
  }

  return (
    <div className="notes-view rules-view" data-testid="rules-view">
      <div className="rules-bar">
        <input
          type="search"
          className="rules-search"
          placeholder={pf2e ? 'Search spells, creatures, feats, items, rules…' : 'Search spells, monsters, items, rules…'}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setLimit(PAGE)
          }}
          data-testid="rules-search"
        />
        <select
          value={group}
          onChange={(e) => {
            setGroup(e.target.value)
            setFilters((f) => (f.book ? { book: f.book } : {}))
            setSort({ desc: false })
            setLimit(PAGE)
          }}
          aria-label="Kind"
          data-testid="rules-group"
        >
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </select>
        {pick('Book', 'book', result?.books ?? [], 'rules-book')}
        {pf2e ? (
          <label className="rules-filter check" title="Core Rulebook entries; the Remaster books replace them">
            <input type="checkbox" checked={!!filters.legacy} onChange={(e) => setFilter({ legacy: e.target.checked || undefined })} data-testid="rules-legacy" /> Show legacy
          </label>
        ) : (
          <label className="rules-filter check">
            <input type="checkbox" checked={repeats} onChange={(e) => setRepeats(e.target.checked)} /> Show repeats
          </label>
        )}
      </div>
      <div className="rules-bar filters">
        {pf2e && (
          <>
            {(group === 'monsters' || group === 'items' || group === 'feats' || group === 'spells') && (
              <>
                <label className="rules-filter">
                  {group === 'spells' ? 'Rank' : 'Level'} from
                  <select value={filters.levelMin ?? ''} onChange={(e) => setFilter({ levelMin: e.target.value === '' ? undefined : Number(e.target.value) })} data-testid="rules-level-min">
                    <option value="">Any</option>
                    {PF2E_LEVELS.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                </label>
                <label className="rules-filter">
                  to
                  <select value={filters.levelMax ?? ''} onChange={(e) => setFilter({ levelMax: e.target.value === '' ? undefined : Number(e.target.value) })} data-testid="rules-level-max">
                    <option value="">Any</option>
                    {PF2E_LEVELS.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            {group === 'spells' && pick('Tradition', 'tradition', TRADITIONS, 'rules-tradition')}
            {group === 'feats' && pick('Type', 'featCategory', PF2E_FEAT_TYPES, 'rules-feat-type')}
            {group === 'feats' && pick('Class', 'className', PF2E_CLASSES, 'rules-class')}
            {(group === 'monsters' || group === 'items' || group === 'feats' || group === 'spells' || group === 'origins') && pick('Rarity', 'rarity', PF2E_RARITIES, 'rules-rarity')}
            <label className="rules-filter">
              Trait
              <input
                type="search"
                className="rules-trait"
                placeholder="fire, undead…"
                value={filters.trait ?? ''}
                onChange={(e) => setFilter({ trait: e.target.value.trim() || undefined })}
                data-testid="rules-trait"
              />
            </label>
          </>
        )}
        {!pf2e && group === 'spells' && (
          <>
            <label className="rules-filter">
              Level
              <select value={filters.level ?? ''} onChange={(e) => setFilter({ level: e.target.value === '' ? undefined : Number(e.target.value) })} data-testid="rules-level">
                <option value="">Any</option>
                {Array.from({ length: 10 }, (_, i) => (
                  <option key={i} value={i}>
                    {i === 0 ? 'Cantrip' : i}
                  </option>
                ))}
              </select>
            </label>
            {pick('School', 'school', SCHOOLS)}
            {pick('Class', 'className', CLASS_NAMES, 'rules-class')}
          </>
        )}
        {!pf2e && group === 'monsters' && (
          <>
            <label className="rules-filter">
              CR from
              <select value={filters.crMin === undefined ? '' : crText(filters.crMin)} onChange={(e) => setFilter({ crMin: crNum(e.target.value) })} data-testid="rules-cr-min">
                <option value="">Any</option>
                {crOptions.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            <label className="rules-filter">
              to
              <select value={filters.crMax === undefined ? '' : crText(filters.crMax)} onChange={(e) => setFilter({ crMax: crNum(e.target.value) })} data-testid="rules-cr-max">
                <option value="">Any</option>
                {crOptions.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
            {pick('Size', 'size', SIZES)}
            {pick('Type', 'type', CREATURE_TYPE_NAMES, 'rules-type')}
          </>
        )}
        {!pf2e && group === 'items' && (
          <>
            {pick('Rarity', 'rarity', RARITIES, 'rules-rarity')}
            {pick('Kind', 'category', ITEM_CATEGORIES)}
            <label className="rules-filter">
              Attunement
              <select value={filters.attunement === undefined ? '' : filters.attunement ? 'yes' : 'no'} onChange={(e) => setFilter({ attunement: e.target.value === '' ? undefined : e.target.value === 'yes' })}>
                <option value="">Any</option>
                <option value="yes">Needs attunement</option>
                <option value="no">No attunement</option>
              </select>
            </label>
          </>
        )}
        {!pf2e && group === 'feats' && pick('Category', 'featCategory', FEAT_CATEGORIES)}
        {!pf2e && group === 'subclasses' && pick('Class', 'className', CLASS_NAMES)}
        <span className="muted small rules-count" data-testid="rules-count">
          {result === undefined ? 'Looking…' : `${result.total} ${result.total === 1 ? 'entry' : 'entries'}`}
        </span>
      </div>
      <div className="rules-table-wrap">
        <table className="rules-table" data-testid="rules-table">
          <thead>
            <tr>
              {columns.map((c) => {
                const sortable = c.key !== 'summary' && c.key !== 'where' && c.key !== 'traits' && c.key !== 'traditions'
                const active = sort.key === c.key || (!sort.key && c.key === 'name' && !q)
                return (
                  <th
                    key={c.key}
                    className={`${sortable ? 'sortable' : ''} ${active ? 'sorted' : ''}`}
                    onClick={() => {
                      if (!sortable) return
                      const key = c.key as Sort
                      setSort((s) => (s.key === key || (!s.key && key === 'name') ? { key, desc: !s.desc } : { key, desc: false }))
                    }}
                    data-testid={`rules-col-${c.key}`}
                  >
                    {c.label}
                    {active && sortable ? (sort.desc ? ' ▾' : ' ▴') : ''}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {result?.rows.map((r) => (
              <tr key={r.id} onClick={() => openRow(r)} className={open?.row.id === r.id ? 'open' : ''} data-testid="rules-row">
                {columns.map((c) => (
                  <td key={c.key} className={c.key}>
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {result && result.total > result.rows.length && (
          <button className="rules-more" onClick={() => setLimit((l) => l + PAGE)} data-testid="rules-more">
            Show more ({result.total - result.rows.length} left)
          </button>
        )}
        {result && !result.total && <p className="muted">Nothing matches.</p>}
      </div>
      {open && (
        <aside className="rules-entry" data-testid="rules-entry">
          <div className="rules-entry-head">
            <h2>{open.entry?.name ?? open.row.name}</h2>
            <button className="icon" onClick={() => setOpen(null)} aria-label="Close">
              ×
            </button>
          </div>
          <div className="muted small">
            {open.row.kind.replace(/-/g, ' ')} · {open.row.book === 'SRD' ? 'SRD 5.2' : open.row.book}
            {open.row.legacy ? ' · legacy rules' : ''}
            {open.entry?.page ? ` · ${open.entry.page}` : ''}
          </div>
          {open.entry === undefined && <p className="muted">Reading…</p>}
          {open.entry === null && <p className="muted">That entry couldn't be read.</p>}
          {open.entry && (
            <>
              {open.entry.text ? <Markdown source={open.entry.text.replace(/^# .*\n/, '')} onLink={props.onLink} /> : <p>{open.entry.summary}</p>}
              {open.entry.text && pf2e ? (
                <p className="muted small attribution">
                  {ORC_BOOKS.has(open.row.book) ? <>Game rules text from {open.row.book}, under the ORC License. Credits are in the library&apos;s README.</> : <>From your own copy of {open.row.book}.</>}
                </p>
              ) : open.entry.srd ? (
                <p className="muted small attribution">From the System Reference Document 5.2 by Wizards of the Coast LLC, CC-BY-4.0.</p>
              ) : (
                <p className="muted small">A summary from the index of your own book. For the full wording, open the book at the page above.</p>
              )}
            </>
          )}
        </aside>
      )}
    </div>
  )
}
