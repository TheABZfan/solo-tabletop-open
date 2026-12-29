import type { Section } from '../../../shared/sheet'
import { type Ctx, fl, labelOf } from './context'
import { CalcValue, ProfToggle } from './editors'

export function Skills({ c, s }: { c: Ctx; s: Section }): JSX.Element {
  const items = (s.items ?? []).filter((it) => !s.onlyProficient || Number(c.sheet.values[it.prof ?? ''] ?? 0) > 0 || c.sheet.overridden.includes(it.key))
  if (!items.length) return <div className="muted small">None.</div>
  return (
    <ul className="skills">
      {items.map((it) => (
        <li key={it.key} className={fl(c, `value:${it.key}`)}>
          {it.prof && <ProfToggle c={c} k={it.prof} />}
          <span className="skill-name">{labelOf(it, c.sys)}</span>
          {it.short && <span className="muted small">{it.short}</span>}
          <CalcValue c={c} k={it.key} roll={it.roll} testId={`roll-${it.key}`} />
        </li>
      ))}
    </ul>
  )
}
