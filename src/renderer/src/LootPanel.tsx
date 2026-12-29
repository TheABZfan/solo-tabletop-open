import { PouchIcon } from './Icons'
import { useEffect, useState, type DragEvent } from 'react'
import type { LootSpot } from '../../shared/ipc'
import { STASH_ID, coinCount, coinsText, type LootItemView, type LootPileView, type LootState } from '../../shared/loot'
import type { SheetsState } from '../../shared/sheet'
import { FloatingDialog } from './FloatingDialog'
import { audio } from './audio/engine'

/**
 * Loot on the table: a pile's box (on a scene card, in a sack's window, or the party stash page), and the
 * drag and drop that moves things between piles and sheets. The main process checks every move.
 */

export const LOOT_MIME = 'application/x-loot'

interface LootDrag {
  from: LootSpot
  itemId?: string
  coins?: true
  name: string
  qty: number
}

/** What is being dragged now (dataTransfer can't be read until the drop). */
let dragging: LootDrag | null = null

export function startLootDrag(e: DragEvent, d: LootDrag): void {
  dragging = d
  e.dataTransfer.setData(LOOT_MIME, JSON.stringify(d))
  e.dataTransfer.setData('text/plain', d.name)
  e.dataTransfer.effectAllowed = 'move'
}

export function endLootDrag(): void {
  dragging = null
}

const sameSpot = (a: LootSpot, b: LootSpot): boolean =>
  'pile' in a && 'pile' in b ? a.pile === b.pile : 'sheet' in a && 'sheet' in b ? a.sheet === b.sheet : false

// ---------------------------------------------------------------- "How many?"

type QtyAsk = { name: string; max: number; verb: string; resolve: (n: number | null) => void }
let showAsk: ((a: QtyAsk) => void) | null = null

/** Ask how many of a stack to move (resolves null on cancel). One item never asks. */
export function askQty(name: string, max: number, verb = 'Move'): Promise<number | null> {
  if (max <= 1) return Promise.resolve(max)
  return new Promise((resolve) => {
    if (!showAsk) resolve(max)
    else showAsk({ name, max, verb, resolve })
  })
}

/** Mounted once in the App: draws the "How many?" prompt. */
export function QtyPromptHost(): JSX.Element | null {
  const [ask, setAsk] = useState<QtyAsk | null>(null)
  const [n, setN] = useState(1)
  useEffect(() => {
    showAsk = (a) => {
      setN(a.max)
      setAsk((old) => {
        old?.resolve(null)
        return a
      })
    }
    return () => {
      showAsk = null
    }
  }, [])
  if (!ask) return null
  const finish = (v: number | null): void => {
    ask.resolve(v)
    setAsk(null)
  }
  return (
    <FloatingDialog title={`${ask.verb} ${ask.name}`} label="How many?" className="qty-dialog" testId="qty-dialog" onClose={() => finish(null)}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          finish(Math.max(1, Math.min(ask.max, n)))
        }}
      >
        <label className="buy-row">
          How many (of {ask.max}):
          <input type="number" autoFocus min={1} max={ask.max} value={n} onChange={(e) => setN(Math.floor(Number(e.target.value) || 1))} data-testid="qty-input" />
        </label>
        <div className="dialog-buttons">
          <button type="button" onClick={() => setN(1)}>
            One
          </button>
          <button type="button" onClick={() => setN(ask.max)}>
            All
          </button>
          <button type="button" onClick={() => finish(null)}>
            Cancel
          </button>
          <button type="submit" className="primary" data-testid="qty-ok">
            OK
          </button>
        </div>
      </form>
    </FloatingDialog>
  )
}

// ---------------------------------------------------------------- moving

async function report(p: Promise<{ ok: boolean; error?: string; text?: string }>, onToast: (m: string) => void, sound = true): Promise<boolean> {
  const r = await p
  if (!r.ok) onToast(r.error ?? 'That didn’t work.')
  else if (sound) audio.playNamed('coin', 0.5)
  return r.ok
}

/** Move one item (asking how many of a stack) or all the coins. */
export async function moveLoot(d: LootDrag, to: LootSpot, onToast: (m: string) => void): Promise<boolean> {
  if (sameSpot(d.from, to)) return false
  if (d.coins) return report(window.tabletop.loot.move({ from: d.from, to, coins: 'all' }), onToast)
  if (!d.itemId) return false
  const qty = await askQty(d.name, d.qty)
  if (!qty) return false
  return report(window.tabletop.loot.move({ from: d.from, to, items: [{ id: d.itemId, qty }] }), onToast)
}

/** Props for something loot can be dropped on (a sheet, the stash). */
export function useLootDrop(to: LootSpot | null, onToast: (m: string) => void): { over: boolean; props: Record<string, unknown> } {
  const [over, setOver] = useState(false)
  if (!to) return { over: false, props: {} }
  const accepts = (e: DragEvent): boolean => e.dataTransfer.types.includes(LOOT_MIME) && !!dragging && !sameSpot(dragging.from, to)
  return {
    over,
    props: {
      onDragOver: (e: DragEvent) => {
        if (!accepts(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        if (!over) setOver(true)
      },
      onDragLeave: () => setOver(false),
      onDrop: (e: DragEvent) => {
        setOver(false)
        let d: LootDrag | null = dragging
        try {
          d = JSON.parse(e.dataTransfer.getData(LOOT_MIME)) as LootDrag
        } catch {
          /* use the remembered drag */
        }
        dragging = null
        if (!d) return
        e.preventDefault()
        void moveLoot(d, to, onToast)
      }
    }
  }
}

// ---------------------------------------------------------------- a pile

/** A small open chest (scene card loot). */
export function ChestIcon(): JSX.Element {
  return (
    <svg className="chest-icon" viewBox="0 0 32 28" width="26" height="22" aria-hidden>
      <path d="M4 12 L8 3 H24 L28 12 Z" fill="#6b4220" stroke="#2a1a0c" strokeWidth="1.5" />
      <path d="M7 11 L10 5 H22 L25 11 Z" fill="#2a1a0c" />
      <circle cx="13" cy="10" r="2.2" fill="#e8c25a" />
      <circle cx="17.5" cy="9.5" r="2" fill="#f2d27a" />
      <circle cx="20" cy="11" r="1.8" fill="#d9ae4a" />
      <rect x="3" y="12" width="26" height="13" rx="1.5" fill="#8a5a2b" stroke="#2a1a0c" strokeWidth="1.5" />
      <rect x="3" y="15" width="26" height="2.2" fill="#b8913f" />
      <rect x="14" y="14" width="4" height="5" rx="0.8" fill="#d9ae4a" stroke="#6f5422" strokeWidth="0.8" />
    </svg>
  )
}

function DropChip(props: { label: string; to: LootSpot; onToast: (m: string) => void; testId: string }): JSX.Element {
  const drop = useLootDrop(props.to, props.onToast)
  return (
    <span className={`loot-drop-chip${drop.over ? ' over' : ''}`} {...drop.props} data-testid={props.testId}>
      {props.label}
    </span>
  )
}

function ItemRow(props: { it: LootItemView; pile: LootPileView; weights: boolean; onTake: () => void; onRules?: (n: string) => void; extra?: JSX.Element }): JSX.Element {
  const { it, pile } = props
  return (
    <tr
      className="loot-item"
      draggable
      onDragStart={(e) => startLootDrag(e, { from: { pile: pile.id }, itemId: it.id, name: it.name, qty: it.qty })}
      onDragEnd={endLootDrag}
      data-testid={`loot-item-${it.id}`}
      title="Drag onto a sheet or the stash"
    >
      <td className="grip" aria-hidden>
        ⠿
      </td>
      <td>
        {it.unidentified || !props.onRules ? <span className="loot-name">{it.name}</span> : <button className="linkish" onClick={() => props.onRules!(it.name)}>{it.name}</button>}
        {it.unidentified && <span className="badge-unid" title="Not identified yet">Unidentified</span>}
        {it.notes && <div className="muted small">{it.notes}</div>}
      </td>
      <td className="qty" data-testid={`loot-item-${it.id}-qty`}>
        ×{it.qty}
      </td>
      {props.weights && <td className="muted small">{it.weight ? `${Math.round(it.weight * it.qty * 10) / 10} lb` : ''}</td>}
      <td className="muted small">{it.value ?? ''}</td>
      <td className="loot-actions">
        {props.extra}
        <button className="small" onClick={props.onTake} data-testid={`loot-take-${it.id}`}>
          Take
        </button>
      </td>
    </tr>
  )
}

/** Coins: take them, split them evenly between chosen party members, or put them in the stash. */
function CoinsRow(props: { pile: LootPileView; loot: LootState; sheets: SheetsState; onToast: (m: string) => void }): JSX.Element | null {
  const { pile, loot, sheets } = props
  const [splitting, setSplitting] = useState(false)
  const party = sheets.sheets.filter((s) => s.kind === 'pc' || s.kind === 'companion')
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(party.map((s) => s.id)))
  const pc = sheets.sheets.find((s) => s.kind === 'pc' && s.editable)
  if (!coinCount(pile.coins)) return null
  const take = (to: LootSpot): void => void report(window.tabletop.loot.move({ from: { pile: pile.id }, to, coins: 'all' }), props.onToast)
  return (
    <div className="loot-coins" data-testid="loot-coins">
      <span
        className="loot-coin-text"
        draggable
        onDragStart={(e) => startLootDrag(e, { from: { pile: pile.id }, coins: true, name: 'the coins', qty: 1 })}
        onDragEnd={endLootDrag}
        title="Drag onto a sheet or the stash"
      >
        <span className="coin-icon" aria-hidden>
          ◉
        </span>{' '}
        {coinsText(pile.coins, loot.currency)}
      </span>
      <span className="loot-coin-buttons">
        {pc && (
          <button className="small" onClick={() => take({ sheet: pc.id })} data-testid="loot-coins-take">
            Take
          </button>
        )}
        {party.length > 1 && (
          <button className="small" onClick={() => setSplitting((v) => !v)} data-testid="loot-coins-split">
            Split evenly…
          </button>
        )}
        {pile.id !== STASH_ID && (
          <button className="small" onClick={() => take({ pile: STASH_ID })} data-testid="loot-coins-stash">
            To stash
          </button>
        )}
      </span>
      {splitting && (
        <div className="loot-split" data-testid="loot-split">
          {party.map((s) => (
            <label key={s.id} className="small">
              <input
                type="checkbox"
                checked={chosen.has(s.id)}
                onChange={(e) =>
                  setChosen((c) => {
                    const n = new Set(c)
                    if (e.target.checked) n.add(s.id)
                    else n.delete(s.id)
                    return n
                  })
                }
                data-testid={`split-${s.id}`}
              />{' '}
              {s.name}
            </label>
          ))}
          <button
            className="small primary"
            disabled={!chosen.size}
            onClick={() =>
              void report(window.tabletop.loot.split(pile.id, [...chosen]), props.onToast).then((ok) => {
                if (ok) setSplitting(false)
              })
            }
            data-testid="loot-split-go"
          >
            Split between {chosen.size}
          </button>
          <span className="muted small">Odd coins go to the stash.</span>
        </div>
      )}
    </div>
  )
}

/** One pile of loot: the items (drag them, or Take), the coins, and where they can go. */
export function LootBox(props: {
  pile: LootPileView
  loot: LootState
  sheets: SheetsState
  onToast: (m: string) => void
  onRules?: (name: string) => void
  /** The stash page shows its own controls instead of the drop bar. */
  stash?: boolean
}): JSX.Element {
  const { pile, loot, sheets, onToast } = props
  const pc = sheets.sheets.find((s) => s.kind === 'pc' && s.editable)
  const companions = sheets.sheets.filter((s) => s.kind === 'companion')
  const empty = !pile.items.length && !coinCount(pile.coins)
  const take = async (it: LootItemView): Promise<void> => {
    if (!pc) return onToast('You have no character sheet to put it on.')
    await moveLoot({ from: { pile: pile.id }, itemId: it.id, name: it.name, qty: it.qty }, { sheet: pc.id }, onToast)
  }
  const [editing, setEditing] = useState<string | null>(null)
  return (
    <div className={`loot-box${props.stash ? ' stash' : ''}`} data-testid={props.stash ? 'stash-box' : 'loot-box'} data-pile-id={pile.id}>
      {pile.note && <p className="muted small loot-note">{pile.note}</p>}
      {pile.items.length > 0 && (
        <table className="loot-items">
          <tbody>
            {pile.items.map((it) => (
              <ItemRow
                key={it.id}
                it={it}
                pile={pile}
                weights={loot.encumbrance}
                onRules={props.onRules}
                onTake={() => void take(it)}
                extra={
                  props.stash ? (
                    editing === it.id ? (
                      <input
                        type="number"
                        className="loot-qty-edit"
                        autoFocus
                        min={0}
                        defaultValue={it.qty}
                        onBlur={(e) => {
                          setEditing(null)
                          const q = Math.max(0, Math.floor(Number(e.target.value)))
                          if (q !== it.qty) void report(window.tabletop.loot.stash({ op: 'qty', id: it.id, qty: q }), onToast, false)
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                        data-testid={`stash-qty-${it.id}`}
                      />
                    ) : (
                      <>
                        <button className="small" title="Change how many" onClick={() => setEditing(it.id)} data-testid={`stash-edit-${it.id}`}>
                          ✎
                        </button>
                        <button
                          className="small"
                          title="Throw it away"
                          onClick={() => window.confirm(`Throw away ${it.name}?`) && void report(window.tabletop.loot.stash({ op: 'remove', id: it.id }), onToast, false)}
                          data-testid={`stash-remove-${it.id}`}
                        >
                          ×
                        </button>
                      </>
                    )
                  ) : undefined
                }
              />
            ))}
          </tbody>
        </table>
      )}
      <CoinsRow key={pile.id} pile={pile} loot={loot} sheets={sheets} onToast={onToast} />
      {empty && <div className="muted small">{props.stash ? 'The stash is empty. Drag things here from a sheet or a pile.' : 'Nothing left.'}</div>}
      {!empty && (
        <div className="loot-drop-bar">
          <span className="muted small">Drag to:</span>
          {pc && <DropChip label="Me" to={{ sheet: pc.id }} onToast={onToast} testId="drop-me" />}
          {companions.map((s) => (
            <DropChip key={s.id} label={s.name} to={{ sheet: s.id }} onToast={onToast} testId={`drop-${s.id}`} />
          ))}
          {!props.stash && <DropChip label="Party stash" to={{ pile: STASH_ID }} onToast={onToast} testId="drop-stash" />}
          {!props.stash && pc && (
            <button className="small primary loot-take-all" onClick={() => void report(window.tabletop.loot.takeAll(pile.id, { sheet: pc.id }), onToast)} data-testid="loot-take-all">
              Take all
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** A sack on the battlemap, opened: the same box in a small window. */
export function LootWindow(props: { pile: LootPileView; loot: LootState; sheets: SheetsState; onToast: (m: string) => void; onRules: (n: string) => void; onClose: () => void }): JSX.Element {
  return (
    <FloatingDialog title={<span><PouchIcon /> {props.pile.name}</span>} label={props.pile.name} className="loot-window" testId="loot-window" onClose={props.onClose}>
      <LootBox pile={props.pile} loot={props.loot} sheets={props.sheets} onToast={props.onToast} onRules={props.onRules} />
    </FloatingDialog>
  )
}

/** The party stash as a page on the Sheets tab. */
export function StashPage(props: { loot: LootState; sheets: SheetsState; onToast: (m: string) => void; onRules: (n: string) => void }): JSX.Element {
  const { loot } = props
  const [name, setName] = useState('')
  const [qty, setQty] = useState(1)
  const drop = useLootDrop({ pile: STASH_ID }, props.onToast)
  return (
    <div className={`sheet-page stash-page${drop.over ? ' drop-over' : ''}`} {...drop.props} data-testid="stash-page">
      <header className="sheet-head">
        <div className="sheet-title">
          <h1>Party stash</h1>
          <div className="muted">
            What the party carries together (a pack mule, the wagon, the inn room).
            {loot.encumbrance && loot.stash.weight > 0 ? ` ${loot.stash.weight} lb.` : ''}
          </div>
        </div>
      </header>
      <LootBox pile={loot.stash} loot={loot} sheets={props.sheets} onToast={props.onToast} onRules={props.onRules} stash />
      <form
        className="stash-add"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          void report(window.tabletop.loot.stash({ op: 'add', name: name.trim(), qty: Math.max(1, qty) }), props.onToast, false).then((ok) => {
            if (ok) {
              setName('')
              setQty(1)
            }
          })
        }}
      >
        <input placeholder="Add something to the stash…" value={name} onChange={(e) => setName(e.target.value)} data-testid="stash-add-name" />
        <input type="number" min={1} value={qty} onChange={(e) => setQty(Math.floor(Number(e.target.value) || 1))} className="loot-qty-edit" data-testid="stash-add-qty" />
        <button type="submit" disabled={!name.trim()} data-testid="stash-add">
          Add
        </button>
      </form>
    </div>
  )
}
