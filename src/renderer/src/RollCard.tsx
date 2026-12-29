import { useEffect, useState, type MouseEvent as ReactMouseEvent } from 'react'
import type { RollAskAction, RollAskView, RollMode } from '../../shared/rollAsk'

/** "1d20+4" → "+4"; "2d20kh1+4" → "+4" */
const bonusOf = (formula: string): string => /([+-]\d+)$/.exec(formula.replace(/\s/g, ''))?.[1]?.replace('-', '−') ?? '+0'
const modeWords: Record<RollMode, string> = { normal: '', advantage: ' with advantage', disadvantage: ' with disadvantage' }

/** The GM asks for a roll: what for, the bonus from the sheet, and the dice. It never says how hard it is. */
export function RollCard(props: { ask: RollAskView; settling: boolean; onError: (m: string) => void }): JSX.Element {
  const { ask } = props
  const [busy, setBusy] = useState(false)
  const [suggest, setSuggest] = useState(false)
  const one = ask.choices.length === 1 ? ask.choices[0] : null
  useEffect(() => {
    setBusy(false)
    setSuggest(false)
  }, [ask.id, !!ask.held])
  const act = (a: RollAskAction): void => {
    if (busy) return
    setBusy(true)
    void window.tabletop.rollAsk(ask.id, a).then((r) => {
      setBusy(false)
      if (!r.ok) props.onError(r.error ?? 'That did not work.')
      else if (r.gm === 'off') props.onError("The GM console isn't running. The GM will see your roll with your next message.")
    })
  }
  const roll = (name: string, e: ReactMouseEvent): void => act({ type: 'roll', name, ...(e.shiftKey ? { mode: 'advantage' } : e.ctrlKey ? { mode: 'disadvantage' } : {}) })
  if (ask.held)
    return (
      <div className="roll-card" role="dialog" aria-label="Your roll" data-testid="roll-card" data-held="true">
        <div className="roll-card-head">
          <span className="roll-bonus">{props.settling ? '…' : ask.held.total}</span>
          <div>
            <h4>{ask.held.name}</h4>
            <p>{props.settling ? 'The dice are rolling.' : ask.held.breakdown}</p>
          </div>
        </div>
        <div className="popup-buttons">
          <button className="primary" disabled={busy || props.settling} onClick={() => act({ type: 'keep' })} data-testid="roll-keep">
            Go with it
          </button>
          {ask.reroll && (
            <button disabled={busy || props.settling} onClick={() => act({ type: 'reroll' })} title="Rolls the d20 again; the new roll counts, better or worse" data-testid="roll-again">
              Roll again ({ask.reroll === 'Hero Point' ? 'spend a Hero Point' : 'spend Inspiration'})
            </button>
          )}
        </div>
      </div>
    )
  return (
    <div className="roll-card" role="dialog" aria-label="The GM asks for a roll" data-testid="roll-card">
      <div className="roll-card-head">
        <span className="roll-bonus">{one ? bonusOf(one.formula) : 'd20'}</span>
        <div>
          <h4>The GM asks for a roll{one ? `: ${one.name}` : ''}</h4>
          <p data-testid="roll-why">{ask.why}</p>
        </div>
      </div>
      <div className="popup-buttons">
        {ask.choices.map((c) => (
          <button key={c.name} className="primary" disabled={busy} onClick={(e) => roll(c.name, e)} title="Shift-click: advantage. Ctrl-click: disadvantage" data-testid="roll-it">
            Roll {one ? `d20 ${bonusOf(c.formula).replace(/^([+−])/, '$1 ')}` : `${c.name} ${bonusOf(c.formula)}`}
            {modeWords[ask.mode]}
          </button>
        ))}
        {ask.others.length > 0 && (
          <button disabled={busy} onClick={() => setSuggest((s) => !s)} aria-expanded={suggest} data-testid="roll-suggest">
            Suggest another skill…
          </button>
        )}
        <button disabled={busy} onClick={() => act({ type: 'later' })} title="Puts the card away: tell the GM what you do instead" data-testid="roll-later">
          Not now
        </button>
      </div>
      {suggest && (
        <div className="roll-others">
          <p className="muted">The GM decides if it fits.</p>
          {ask.others.map((n) => (
            <button key={n} className="chip" disabled={busy} onClick={() => act({ type: 'suggest', name: n })}>
              {n}
            </button>
          ))}
        </div>
      )}
      {ask.reroll && !suggest && <p className="muted hint">You have {ask.reroll === 'Hero Point' ? 'a Hero Point' : 'Inspiration'}: you see the roll first, then choose whether to roll again.</p>}
    </div>
  )
}
