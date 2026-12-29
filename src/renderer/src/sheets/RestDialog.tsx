import { useEffect, useState } from 'react'
import { Dialog } from '../SheetParts'
import type { Ctx } from './context'

export function RestDialog({ c, rest, onClose }: { c: Ctx; rest: string; onClose: () => void }): JSX.Element {
  const def = c.sys.rests[rest]
  const [lines, setLines] = useState<string[] | null>(null)
  const [dice, setDice] = useState<Record<string, number>>({})
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    void window.tabletop.sheets.restPreview(c.sheet.id, rest).then((r) => setLines(r.ok ? r.lines ?? [] : [r.error ?? '?']))
  }, [c.sheet.id, rest])
  const [recall, setRecall] = useState(true)
  const fallen = lines?.find((l) => l.includes('(Rushed Recall)'))
  const hitDice = c.sheet.resources.filter((r) => r.kind === 'hitdie')
  return (
    <Dialog title={`${def?.label ?? rest} for ${c.sheet.name}`} onClose={onClose} testId="rest-dialog">
      {def?.hitDice && (
        <div className="rest-dice">
          <p>Spend hit dice to heal. Each one is rolled with the dice{c.sys.hitDieBonus !== '0' ? ', and your Constitution modifier is added' : ''}.</p>
          {hitDice.map((r) => (
            <label key={r.id} className="field">
              <span className="field-label">
                {r.name} ({r.die}, {r.current} left)
              </span>
              <input
                type="number"
                min={0}
                max={r.current}
                value={dice[r.id] ?? 0}
                onChange={(e) => setDice({ ...dice, [r.id]: Math.max(0, Math.min(r.current, Number(e.target.value) || 0)) })}
                data-testid={`rest-dice-${r.id}`}
              />
            </label>
          ))}
          {!hitDice.length && <p className="muted small">This sheet has no hit dice.</p>}
        </div>
      )}
      <div className="rest-preview">
        <div className="muted small">This will happen:</div>
        {lines === null ? (
          <div className="muted">…</div>
        ) : lines.length ? (
          <ul>
            {lines.filter((l) => l !== fallen || recall).map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        ) : (
          <div className="muted small">{def?.hitDice ? 'Only the hit dice you spend.' : 'Nothing to restore.'}</div>
        )}
      </div>
      {fallen && (
        <label className="small">
          <input type="checkbox" checked={recall} onChange={(e) => setRecall(e.target.checked)} data-testid="rest-recall" /> Bring back your fallen Eidolon with half its hit points
        </label>
      )}
      <p className="muted small">Your companions rest when the GM says so. You can Undo this.</p>
      <div className="dialog-buttons">
        <button
          className="primary"
          disabled={busy}
          onClick={() => {
            setBusy(true)
            void c.act({ type: 'rest', rest, hitDice: dice, recall }).then((ok) => {
              setBusy(false)
              if (ok) onClose()
            })
          }}
          data-testid="rest-confirm"
        >
          Take the {def?.label.toLowerCase() ?? 'rest'}
        </button>
        <button onClick={onClose}>Cancel</button>
      </div>
    </Dialog>
  )
}
