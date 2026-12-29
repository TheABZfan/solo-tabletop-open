import { useState } from 'react'
import { INVENTORY_CATEGORIES, categoryLabel, categoryOf, categoryShort, type InventoryCategory } from '../../../shared/itemCategory'
import { AddForm } from './AddForm'
import { ResourceRow } from './Resources'
import { type Ctx, fl } from './context'
import type { ItemView } from '../../../shared/sheet'
import { endLootDrag, startLootDrag } from '../LootPanel'

/** Give (on the player's own sheet), Ask for it (on a companion's), Study it (an unidentified item of theirs). */
function ItemLootMenu({ c, it }: { c: Ctx; it: ItemView }): JSX.Element | null {
  const [open, setOpen] = useState(false)
  const l = c.loot
  if (!l) return null
  if (c.sheet.kind === 'companion' && !c.sheet.editable)
    return (
      <button className="small" onClick={() => l.ask(c.sheet.id, it.id)} title={`Ask ${c.sheet.name} for it`} data-testid={`item-${it.id}-ask`}>
        Ask for it
      </button>
    )
  if (!c.sheet.editable) return null
  return (
    <span className="item-menu">
      {it.unidentified && (
        <>
          <button className="small" onClick={() => l.study(it.id, 'rest')} title="Spend a short rest handling it to learn what it is" data-testid={`item-${it.id}-study`}>
            Study it
          </button>
          <button className="small" onClick={() => l.study(it.id, 'identify')} title="Cast Identify on it" data-testid={`item-${it.id}-identify`}>
            Identify
          </button>
        </>
      )}
      {l.targets.length > 0 && (
        <button className="small" onClick={() => setOpen((v) => !v)} data-testid={`item-${it.id}-give`}>
          Give ▾
        </button>
      )}
      {open && (
        <span className="item-give-menu" data-testid={`item-${it.id}-give-menu`}>
          {l.targets.map((t) => (
            <button
              key={t.id}
              className="small"
              onClick={() => {
                setOpen(false)
                l.give(it.id, it.name, it.qty, t.id)
              }}
              data-testid={`give-to-${t.id}`}
            >
              {t.name}
            </button>
          ))}
        </span>
      )}
    </span>
  )
}

type SortMode = 'category' | 'name' | 'added'
const SORT_KEY = 'solo-tabletop.inventorySort'
const SORT_MODES: { id: SortMode; label: string }[] = [
  { id: 'category', label: 'By category' },
  { id: 'name', label: 'A to Z' },
  { id: 'added', label: 'As added' }
]

function savedSort(): SortMode {
  const v = localStorage.getItem(SORT_KEY)
  return v === 'name' || v === 'added' ? v : 'category'
}

export function Inventory({ c }: { c: Ctx }): JSX.Element {
  const [adding, setAdding] = useState(false)
  const [sort, setSortState] = useState<SortMode>(savedSort)
  const [only, setOnly] = useState<InventoryCategory | null>(null)
  const setSort = (m: SortMode): void => {
    setSortState(m)
    localStorage.setItem(SORT_KEY, m)
  }
  const weights = c.loot ? c.loot.encumbrance : true
  const carrying = c.sheet.carrying
  const attuned = c.sheet.inventory.filter((it) => it.attuned).length
  const ed = c.sheet.editable
  const upd = (id: string, item: Record<string, unknown>): void => void c.act({ type: 'list', list: 'inventory', op: 'update', id, item })
  const attackNames = c.sheet.actions.map((a) => a.name)
  const items = c.sheet.inventory.map((it, i) => ({ it, i, cat: categoryOf(it, attackNames) }))
  const counts = new Map<InventoryCategory, number>()
  for (const x of items) counts.set(x.cat, (counts.get(x.cat) ?? 0) + 1)
  const present = INVENTORY_CATEGORIES.filter((k) => counts.has(k.id))
  const filter = only && counts.has(only) ? only : null
  const order = (id: InventoryCategory): number => INVENTORY_CATEGORIES.findIndex((k) => k.id === id)
  const shown = items
    .filter((x) => !filter || x.cat === filter)
    .sort((a, b) => (sort === 'name' ? a.it.name.localeCompare(b.it.name) : sort === 'category' ? order(a.cat) - order(b.cat) || a.i - b.i : a.i - b.i))
  const cols = 7 + (weights ? 1 : 0)
  return (
    <div className="inventory">
      {items.length > 0 && (
        <div className="inv-toolbar" data-testid="inv-toolbar">
          <div className="inv-cats" role="group" aria-label="Show a category">
            <button className={`inv-cat-chip${filter ? '' : ' active'}`} onClick={() => setOnly(null)} data-testid="inv-cat-all">
              All <span className="muted">{items.length}</span>
            </button>
            {present.map((k) => (
              <button key={k.id} className={`inv-cat-chip${filter === k.id ? ' active' : ''}`} onClick={() => setOnly(filter === k.id ? null : k.id)} data-testid={`inv-cat-${k.id}`}>
                {k.label} <span className="muted">{counts.get(k.id)}</span>
              </button>
            ))}
          </div>
          <label className="small muted inv-sort">
            Sort{' '}
            <select value={sort} onChange={(e) => setSort(e.target.value as SortMode)} data-testid="inv-sort">
              {SORT_MODES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <table className="inv-table">
        <tbody>
          {shown.flatMap(({ it, cat }, n) => {
            const head =
              sort === 'category' && !filter && (n === 0 || shown[n - 1].cat !== cat) ? (
                <tr key={`head-${cat}`} className="inv-cat-head" data-testid={`inv-head-${cat}`}>
                  <td colSpan={cols}>
                    {categoryLabel(cat)} <span className="muted small">{counts.get(cat)}</span>
                  </td>
                </tr>
              ) : null
            const charges = it.charges ? c.sheet.resources.find((r) => r.id === it.charges) : undefined
            const row = (
              <tr
                key={it.id}
                className={`${fl(c, `inventory:${it.id}`)}${it.unidentified ? ' unidentified' : ''}`}
                data-testid={`item-${it.id}`}
                draggable={!!c.loot && ed}
                onDragStart={(e) => startLootDrag(e, { from: { sheet: c.sheet.id }, itemId: it.id, name: it.name, qty: it.qty })}
                onDragEnd={endLootDrag}
              >
                <td>
                  <input type="checkbox" title="Equipped" checked={!!it.equipped} disabled={!ed} onChange={(e) => upd(it.id, { equipped: e.target.checked })} />
                </td>
                <td>
                  {it.unidentified ? (
                    <span className="item-name">{it.name}</span>
                  ) : (
                    <button className="rules-link" onClick={() => c.onRules(it.name)}>
                      {it.name}
                    </button>
                  )}
                  {it.unidentified && (
                    <span className="badge-unid" title="Not identified yet: study it over a short rest, or cast Identify" data-testid={`item-${it.id}-unidentified`}>
                      Unidentified
                    </span>
                  )}
                  {it.notes && <div className="muted small">{it.notes}</div>}
                  {charges && <ResourceRow c={c} r={charges} compact />}
                </td>
                <td className="qty">
                  {ed && (
                    <button className="small" onClick={() => upd(it.id, { qty: Math.max(0, it.qty - 1) })} data-testid={`item-${it.id}-less`}>
                      −
                    </button>
                  )}
                  <span data-testid={`item-${it.id}-qty`}>×{it.qty}</span>
                  {ed && (
                    <button className="small" onClick={() => upd(it.id, { qty: it.qty + 1 })}>
                      +
                    </button>
                  )}
                </td>
                {weights && <td className="muted small">{it.weight ? `${Math.round(it.weight * it.qty * 10) / 10} lb` : ''}</td>}
                <td>
                  <label className="small muted" title="Attuned">
                    <input type="checkbox" checked={!!it.attuned} disabled={!ed} onChange={(e) => upd(it.id, { attuned: e.target.checked })} /> att.
                  </label>
                </td>
                <td className="item-loot">
                  <ItemLootMenu c={c} it={it} />
                </td>
                <td className="inv-cat-pick">
                  {ed ? (
                    <select
                      value={it.category ?? ''}
                      onChange={(e) => upd(it.id, { category: e.target.value || null })}
                      title={`Category: ${categoryLabel(cat)}`}
                      data-testid={`item-${it.id}-category`}
                    >
                      <option value="">{categoryShort(it.category ? categoryOf({ name: it.name }, attackNames) : cat)} (auto)</option>
                      {INVENTORY_CATEGORIES.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.short}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </td>
                <td>
                  {ed && (
                    <button className="icon tiny remove" title="Remove" onClick={() => window.confirm(`Remove ${it.name}?`) && void c.act({ type: 'list', list: 'inventory', op: 'remove', id: it.id })}>
                      ×
                    </button>
                  )}
                </td>
              </tr>
            )
            return head ? [head, row] : [row]
          })}
        </tbody>
      </table>
      {!c.sheet.inventory.length && <div className="muted small">Empty.</div>}
      {carrying && (
        <div className={`carry-bar${carrying.over ? ' over' : ''}`} data-testid="carry-bar" data-carried={carrying.carried} data-capacity={carrying.capacity}>
          <div className="carry-track">
            <div className="carry-fill" style={{ width: `${Math.min(100, (carrying.carried / Math.max(1, carrying.capacity)) * 100)}%` }} />
          </div>
          <span className="small">
            Carrying {carrying.carried} / {carrying.capacity} lb
          </span>
          {carrying.over && <div className="carry-warn small">{carrying.overText}</div>}
        </div>
      )}
      <div className="muted small">Attuned: {attuned}/3</div>
      {ed &&
        (adding ? (
          <AddForm
            fields={['name', 'qty']}
            onCancel={() => setAdding(false)}
            onAdd={(v) => void c.act({ type: 'list', list: 'inventory', op: 'add', item: { name: v.name.trim(), qty: Number(v.qty) || 1 } }).then((ok) => ok && setAdding(false))}
          />
        ) : (
          <button className="link-btn" onClick={() => setAdding(true)} data-testid="add-item">
            + Add an item
          </button>
        ))}
    </div>
  )
}
