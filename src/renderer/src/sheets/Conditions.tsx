import { RollButton } from '../SheetParts'
import { type Ctx, fl } from './context'
import { parseCondition } from '../../../shared/gameSystems'

/** A PF2e condition's value (Frightened 2) with − and + for the player's own sheet. */
function ConditionValue({ c, cond }: { c: Ctx; cond: string }): JSX.Element {
  const p = parseCondition(cond)
  const v = p.value ?? 1
  const set = (n: number): void => void c.act({ type: 'condition', name: p.name, on: n > 0, value: n })
  return (
    <span className="cond-value" data-testid={`cond-value-${p.name.toLowerCase()}`} data-value={v}>
      {c.sheet.editable && (
        <button className="icon tiny" aria-label={`Lower ${p.name}`} onClick={() => set(v - 1)}>
          −
        </button>
      )}
      <b>{v}</b>
      {c.sheet.editable && (
        <button className="icon tiny" aria-label={`Raise ${p.name}`} onClick={() => set(v + 1)}>
          +
        </button>
      )}
    </span>
  )
}

export function ConditionsRow({ c }: { c: Ctx }): JSX.Element {
  const ed = c.sheet.editable
  const has = (x: string): boolean => c.sheet.conditions.some((y) => parseCondition(y).name.toLowerCase() === x.toLowerCase())
  const free = c.sys.conditions.filter((x) => !has(x))
  const valued = (x: string): boolean => c.sys.valuedConditions.some((v) => v.toLowerCase() === parseCondition(x).name.toLowerCase())
  return (
    <div className={`conditions-row${fl(c, 'conditions')}${fl(c, 'concentration')}`} data-testid="sheet-conditions">
      {c.sheet.conditions.map((x) => (
        <span key={x} className="chip cond">
          <button className="rules-link" onClick={() => c.onRules(parseCondition(x).name, 'condition')}>
            {valued(x) ? parseCondition(x).name : x}
          </button>
          {valued(x) && <ConditionValue c={c} cond={x} />}
          {ed && (
            <button className="icon tiny" aria-label={`Remove ${x}`} onClick={() => void c.act({ type: 'condition', name: x, on: false })}>
              ×
            </button>
          )}
        </span>
      ))}
      {c.sheet.concentration && (
        <span className="chip conc" data-testid="concentration">
          Concentrating: {c.sheet.concentration}
          {ed && (
            <button className="icon tiny" aria-label="Stop concentrating" onClick={() => void c.act({ type: 'concentration', spell: null })}>
              ×
            </button>
          )}
        </span>
      )}
      {ed && (
        <select
          className="add-cond"
          value=""
          onChange={(e) => e.target.value && void c.act({ type: 'condition', name: e.target.value, on: true })}
          aria-label="Add a condition"
          data-testid="add-condition"
        >
          <option value="">+ Condition</option>
          {free.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
      )}
      {!ed && !c.sheet.conditions.length && !c.sheet.concentration && <span className="muted small">No conditions.</span>}
    </div>
  )
}

const ABILITY: Record<string, string> = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' }

/** A repeating save their character owes (Hold Person at the end of their turn): roll it from here. */
export function StatusSaveCheck({ c }: { c: Ctx }): JSX.Element | null {
  const s = c.sheet.statusSave
  if (!s || !c.sheet.editable) return null
  const mode = s.mode && s.mode !== 'normal' ? ` with ${s.mode}` : ''
  return (
    <div className="conc-check status-save" role="alert" data-testid="status-save">
      {ABILITY[s.ability] ?? s.ability} save DC {s.dc} to shake off {s.name}{mode}.
      <button className="primary small" onClick={() => void c.act({ type: 'statusSave' })} data-testid="status-save-roll">
        Roll it
      </button>
      <button className="small" onClick={() => void c.act({ type: 'dismissStatusSave' })}>
        Not now
      </button>
    </div>
  )
}

export function ConcentrationCheck({ c }: { c: Ctx }): JSX.Element | null {
  const dc = c.sheet.concentrationCheck
  if (!dc || !c.sheet.editable || !c.sys.concentration) return null
  return (
    <div className="conc-check" role="alert" data-testid="conc-check">
      You took damage while concentrating on {c.sheet.concentration}: {c.sys.concentration.label} DC {dc}.
      <RollButton sheet={c.sheet} what={{ kind: 'concentration' }} label="Roll it" act={c.act} className="primary small" testId="conc-roll" />
      <button className="small" onClick={() => void c.act({ type: 'dismissConcentration' })}>
        Not now
      </button>
    </div>
  )
}
