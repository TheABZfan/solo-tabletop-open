import { useState } from 'react'
import { TypedReset } from './editors'
import { NumberEdit } from '../SheetParts'
import { type Ctx, fl } from './context'

export function HpBlock({ c, compact }: { c: Ctx; compact?: boolean }): JSX.Element {
  const [amount, setAmount] = useState('')
  const { hp } = c.sheet
  const ed = c.sheet.editable
  const pct = hp.max ? Math.max(0, Math.min(100, (hp.current / hp.max) * 100)) : 0
  const apply = (sign: number): void => {
    const n = Math.abs(Math.round(Number(amount)))
    if (!n) return
    void c.act({ type: 'hp', change: sign * n }).then((ok) => ok && setAmount(''))
  }
  return (
    <div className={`hp-block${compact ? ' compact' : ''}${fl(c, 'hp')}`} data-testid="sheet-hp">
      <div className="hp-numbers">
        <span className="hp-label">HP</span>
        <NumberEdit value={hp.current} disabled={!ed} min={0} onCommit={(n) => void c.act({ type: 'set', key: 'hp.current', value: n })} testId="hp-current" className="hp-current" />
        <span className="muted">/</span>
        <NumberEdit value={hp.max} disabled={!ed} min={0} onCommit={(n) => void c.act({ type: 'set', key: 'hp.max', value: n })} testId="hp-max" />
        {c.sheet.eidolon?.typed?.['hp.max'] !== undefined && <TypedReset c={c} k="hp.max" />}
        <span className="hp-temp" title="Temporary HP">
          <span className="muted small">temp</span>
          <NumberEdit value={hp.temp} disabled={!ed} min={0} onCommit={(n) => void c.act({ type: 'set', key: 'hp.temp', value: n })} testId="hp-temp" />
        </span>
      </div>
      <div className="hp-bar">
        <div className={`hp-fill${pct <= 50 ? ' low' : ''}`} style={{ width: `${pct}%` }} />
      </div>
      {ed && (
        <form
          className="hp-change"
          onSubmit={(e) => {
            e.preventDefault()
            apply(-1)
          }}
        >
          <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="numeric" placeholder="Amount" aria-label="HP amount" data-testid="hp-amount" />
          <button type="submit" className="small" data-testid="hp-damage">
            Damage
          </button>
          <button type="button" className="small" onClick={() => apply(1)} data-testid="hp-heal">
            Heal
          </button>
        </form>
      )}
    </div>
  )
}
