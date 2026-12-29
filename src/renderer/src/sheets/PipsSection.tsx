import type { Section } from '../../../shared/sheet'
import { RollButton } from '../SheetParts'
import { type Ctx, fl, labelOf } from './context'
import { FieldEditor } from './editors'

export function PipsSection({ c, s }: { c: Ctx; s: Section }): JSX.Element {
  return (
    <div className="fields">
      {(s.items ?? []).map((it) => (
        <div key={it.key} className={`field${fl(c, `value:${it.key}`)}`}>
          <span className="field-label">{labelOf(it, c.sys)}</span>
          <FieldEditor c={c} it={it} />
          {it.roll && c.sheet.editable && (
            <RollButton sheet={c.sheet} what={{ kind: 'item', key: it.key }} label="Roll" act={c.act} className="small" testId={`roll-${it.key}`} />
          )}
        </div>
      ))}
    </div>
  )
}
