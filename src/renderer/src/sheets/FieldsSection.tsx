import type { Section } from '../../../shared/sheet'
import { type Ctx, fl, labelOf } from './context'
import { CalcValue, FieldEditor } from './editors'

export function Fields({ c, s }: { c: Ctx; s: Section }): JSX.Element {
  return (
    <div className="fields">
      {(s.items ?? []).map((it) => (
        <label key={it.key} className={`field${fl(c, `value:${it.key}`)}`}>
          <span className="field-label">{labelOf(it, c.sys)}</span>
          {c.sys.computed[it.key] ? <CalcValue c={c} k={it.key} roll={it.roll} testId={`sheet-value-${it.key}`} /> : <FieldEditor c={c} it={it} />}
        </label>
      ))}
    </div>
  )
}
