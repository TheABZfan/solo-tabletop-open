import { useState } from 'react'
import type { SheetView, SheetsState } from '../../../shared/sheet'
import { useSheetAct } from '../SheetParts'
import { ConditionsRow, ConcentrationCheck, StatusSaveCheck } from './Conditions'
import { HpBlock } from './HpBlock'
import { ResourceRow } from './Resources'
import { RestDialog } from './RestDialog'
import type { Ctx } from './context'
import { useLootDrop } from '../LootPanel'
import { CalcValue, FieldEditor } from './editors'
import { MovablePanel, useFold } from '../TablePanels'

/** The player's character in the map's side panel: HP, slots, ammo, conditions, rests. */
export function QuickSheet(props: { state: SheetsState; flash: { sheetId: string; keys: Set<string> } | null; onOpen: (id: string) => void; onError: (m: string) => void; onRules: (n: string, k?: string) => void }): JSX.Element | null {
  const sheet = props.state.sheets.find((s) => s.kind === 'pc' && s.editable)
  const sys = props.state.system
  const act = useSheetAct(sheet ?? ({ id: '' } as SheetView), props.onError)
  const [resting, setResting] = useState<string | null>(null)
  const drop = useLootDrop(sheet ? { sheet: sheet.id } : null, props.onError)
  const [folded, toggle] = useFold('sheet')
  if (!sheet || !sys) return null
  const c: Ctx = { sheet, sys, act, flash: props.flash?.sheetId === sheet.id ? props.flash.keys : new Set(), onRules: props.onRules, onError: props.onError }
  const quick = sheet.resources.filter((r) => r.kind !== 'hitdie')
  const layout = sys.layouts[sheet.layoutName]
  return (
    <MovablePanel
      id="sheet"
      name="your sheet"
      className={`quick-sheet${drop.over ? ' drop-over' : ''}`}
      folded={folded}
      testId="quick-sheet"
      data-sheet-id={sheet.id}
      {...drop.props}
      titleClass="quick-title"
      title={
        <>
          <button className="link-btn" onClick={() => props.onOpen(sheet.id)} title="Open the full sheet" data-testid="quick-open">
            {sheet.name}
          </button>
          <span className="quick-boxes">
            {layout?.header.filter((it, i) => i < 2 || sys.fields[it.key]?.type === 'counter').map((it) => (
              <span key={it.key} className="quick-box">
                <span className="muted">{it.label ?? it.key}</span>{' '}
                {sys.computed[it.key] ? (
                  <CalcValue c={c} k={it.key} roll={it.roll} testId={`quick-${it.key}`} />
                ) : sys.fields[it.key]?.type === 'counter' ? (
                  <FieldEditor c={c} it={it} />
                ) : (
                  String(sheet.calc[it.key] ?? sheet.values[it.key] ?? '')
                )}
              </span>
            ))}
          </span>
          <button
            className="fold-mark quick-fold"
            onClick={() => toggle()}
            aria-expanded={!folded}
            title={folded ? 'Show' : 'Fold away'}
            data-testid="fold-sheet"
          >
            {folded ? '+' : '−'}
          </button>
        </>
      }
    >
      <HpBlock c={c} compact />
      {sheet.carrying?.over && (
        <div className="carry-warn small" title={`Carrying ${sheet.carrying.carried} of ${sheet.carrying.capacity} lb`} data-testid="quick-over">
          Over capacity ({sheet.carrying.carried}/{sheet.carrying.capacity} lb): {sheet.carrying.overText}
        </div>
      )}
      <ConditionsRow c={c} />
      <ConcentrationCheck c={c} />
      <StatusSaveCheck c={c} />
      <div className="quick-resources">
        {quick.map((r) => (
          <ResourceRow key={r.id} c={c} r={r} compact />
        ))}
      </div>
      <div className="quick-actions">
        {Object.entries(sys.rests)
          .filter(([k]) => k !== 'dawn')
          .map(([k, r]) => (
            <button key={k} className="small" onClick={() => setResting(k)} data-testid={`quick-rest-${k}`}>
              {r.label}
            </button>
          ))}
        {props.state.undo && (
          <button className="small" title={`Undo: ${props.state.undo}`} onClick={() => void act({ type: 'undo' })} data-testid="quick-undo">
            ↶ Undo
          </button>
        )}
      </div>
      {resting && <RestDialog c={c} rest={resting} onClose={() => setResting(null)} />}
    </MovablePanel>
  )
}
