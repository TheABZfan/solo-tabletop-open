import type { Section } from '../../../shared/sheet'
import { type Ctx, fl, labelOf } from './context'
import { CalcValue, FieldEditor, ProfToggle } from './editors'

export function Abilities({ c, s }: { c: Ctx; s: Section }): JSX.Element {
  return (
    <div className="abilities">
      {(s.items ?? []).map((it) => (
        <div key={it.key} className={`ability${fl(c, `value:${it.key}`)}`} data-testid={`ability-${it.key}`}>
          <div className="ab-name">{it.short ?? labelOf(it, c.sys)}</div>
          <div className="ab-score">
            <FieldEditor c={c} it={it} />
          </div>
          {it.sub && (
            <div className="ab-row">
              <span className="muted small">{it.subLabel ?? 'Mod'}</span> <CalcValue c={c} k={it.sub} roll={it.subRoll} part="sub" testId={`roll-${it.key}-check`} />
            </div>
          )}
          {it.third && (
            <div className="ab-row">
              {it.thirdProf && <ProfToggle c={c} k={it.thirdProf} />}
              <span className="muted small">{it.thirdLabel ?? 'Save'}</span> <CalcValue c={c} k={it.third} roll={it.thirdRoll} part="third" testId={`roll-${it.key}-save`} />
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
