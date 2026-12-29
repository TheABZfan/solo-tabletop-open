import { useEffect, useState } from 'react'
import type { RulesLookup } from '../../../shared/rules'
import { Markdown } from '../Markdown'
import { Dialog } from '../SheetParts'

export function RulesPopup({ name, kind, onClose, onLink }: { name: string; kind?: string; onClose: () => void; onLink: (n: string) => void }): JSX.Element {
  const [r, setR] = useState<RulesLookup | null | undefined>(undefined)
  useEffect(() => {
    setR(undefined)
    void window.tabletop.rules.lookup(name, kind).then(setR)
  }, [name, kind])
  return (
    <Dialog title={r?.name ?? name} onClose={onClose} testId="rules-popup" wide>
      {r === undefined && <div className="muted">Looking it up…</div>}
      {r === null && <div className="muted">Nothing about “{name}” in your rules library{' '}(or the library folder isn't there).</div>}
      {r && (
        <>
          <div className="muted small">
            {r.kind} · {r.book === 'SRD' ? 'SRD 5.2' : r.book}
            {r.page ? ` · ${r.page}` : ''}
          </div>
          {r.text ? <Markdown source={r.text.replace(/^# .*\n/, '')} onLink={onLink} /> : <p>{r.summary}</p>}
          {r.text && <p className="muted small attribution">From the System Reference Document 5.2 by Wizards of the Coast LLC, CC-BY-4.0.</p>}
        </>
      )}
    </Dialog>
  )
}
