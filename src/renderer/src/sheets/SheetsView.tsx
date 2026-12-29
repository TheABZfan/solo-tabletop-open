import type { SheetsState } from '../../../shared/sheet'
import { STASH_ID, type LootState } from '../../../shared/loot'
import { SheetPage } from './SheetPage'
import { StashPage, askQty, useLootDrop } from '../LootPanel'
import type { LootHooks } from './context'
import type { ArtRecipe } from '../../../shared/tokenArt'

/** The loot buttons on sheets: Give, Ask for it, Study it. */
export function lootHooks(state: SheetsState, loot: LootState | undefined, onToast: (m: string) => void): LootHooks | undefined {
  if (!loot) return undefined
  const pc = state.sheets.find((s) => s.kind === 'pc' && s.editable)
  const say = (r: { ok: boolean; error?: string; text?: string }): void => {
    if (!r.ok) onToast(r.error ?? 'That didn’t work.')
    else if (r.text) onToast(r.text)
  }
  return {
    encumbrance: loot.encumbrance,
    targets: [...state.sheets.filter((s) => s.kind === 'companion').map((s) => ({ id: s.id, name: s.name })), { id: STASH_ID, name: 'Party stash' }],
    give: (itemId, name, qty, to) => {
      if (!pc) return
      void askQty(name, qty, 'Give').then((n) => {
        if (!n) return
        void window.tabletop.loot
          .move({ from: { sheet: pc.id }, to: to === STASH_ID ? { pile: STASH_ID } : { sheet: to }, items: [{ id: itemId, qty: n }] })
          .then((r) => !r.ok && onToast(r.error ?? 'That didn’t work.'))
      })
    },
    ask: (sheetId, itemId) => void window.tabletop.loot.ask(sheetId, itemId).then(say),
    study: (itemId, how) => void window.tabletop.loot.study(itemId, how).then(say)
  }
}

function StashListItem(props: { active: boolean; loot: LootState; onOpen: () => void; onToast: (m: string) => void }): JSX.Element {
  const drop = useLootDrop({ pile: STASH_ID }, props.onToast)
  const n = props.loot.stash.items.reduce((s, i) => s + i.qty, 0)
  return (
    <button className={`sheet-list-item stash-item ${props.active ? 'active' : ''}${drop.over ? ' drop-over' : ''}`} onClick={props.onOpen} {...drop.props} data-testid="sheet-list-stash">
      <span className="sheet-list-name">Party stash</span>
      <span className="muted small">{n ? `${n} thing${n === 1 ? '' : 's'}` : 'Empty'}</span>
    </button>
  )
}

export function SheetsView(props: {
  state: SheetsState
  openId: string | null
  onOpen: (id: string) => void
  flash: { sheetId: string; keys: Set<string> } | null
  onError: (m: string) => void
  onRules: (name: string, kind?: string) => void
  loot?: LootState
  art?: Record<string, ArtRecipe>
}): JSX.Element {
  const { state, loot } = props
  const stashOpen = !!loot && props.openId === STASH_ID
  const sheet = stashOpen ? null : (state.sheets.find((s) => s.id === props.openId) ?? state.sheets[0] ?? null)
  const hooks = lootHooks(state, loot, props.onError)
  return (
    <div className="notes-view sheets-view" data-testid="sheets-view">
      <aside className="sheet-list">
        {state.sheets.map((s) => (
          <button key={s.id} className={`sheet-list-item ${s.id === sheet?.id ? 'active' : ''}`} onClick={() => props.onOpen(s.id)} data-testid="sheet-list-item" data-sheet-id={s.id}>
            <span className="sheet-list-name">{s.name}</span>
            <span className="muted small">
              {s.kind === 'pc' ? 'You' : s.kind === 'companion' ? 'Companion' : 'Other'} · {s.hp.current}/{s.hp.max} HP
            </span>
          </button>
        ))}
        {loot && <StashListItem active={stashOpen} loot={loot} onOpen={() => props.onOpen(STASH_ID)} onToast={props.onError} />}
        {!state.sheets.length && <div className="muted small">No sheets yet. The GM creates them, or ask the GM for one.</div>}
        {state.undo && (
          <button className="undo-btn" onClick={() => void window.tabletop.sheets.act(sheet?.id ?? '', { type: 'undo' }).then((r) => !r.ok && props.onError(r.error ?? 'Nothing to undo.'))} title={`Undo: ${state.undo}`} data-testid="sheet-undo">
            ↶ Undo: {state.undo}
          </button>
        )}
        {state.problems.map((p) => (
          <div key={p} className="banner warn small">
            {p}
          </div>
        ))}
      </aside>
      <div className="sheet-main">
        {stashOpen && loot ? (
          <StashPage loot={loot} sheets={state} onToast={props.onError} onRules={(n) => props.onRules(n)} />
        ) : sheet && state.system ? (
          <SheetPage
            key={sheet.id}
            sheet={sheet}
            sys={state.system}
            flash={props.flash?.sheetId === sheet.id ? props.flash.keys : new Set()}
            onError={props.onError}
            onRules={props.onRules}
            loot={hooks}
            art={props.art}
          />
        ) : (
          <div className="muted">{state.system ? 'No sheet open.' : 'This campaign has no sheet layout.'}</div>
        )}
      </div>
    </div>
  )
}
