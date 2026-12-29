import { Markdown } from '../Markdown'
import { TextEdit } from '../SheetParts'
import type { Ctx } from './context'

export function NotesSection({ c }: { c: Ctx }): JSX.Element {
  if (!c.sheet.editable) return c.sheet.notes ? <Markdown source={c.sheet.notes} /> : <div className="muted small">No notes.</div>
  return (
    <TextEdit
      value={c.sheet.notes}
      multiline
      className="sheet-notes"
      placeholder="Anything you want to keep on your sheet. The GM can read it."
      onCommit={(v) => void c.act({ type: 'set', key: 'notes', value: v })}
      testId="sheet-notes"
    />
  )
}
