import { useState } from 'react'
import { fillFromView, type Section, type SheetView } from '../../../shared/sheet'
import { NumberEdit, Pips } from '../SheetParts'
import { AddForm } from './AddForm'
import { type Ctx, fl } from './context'

function resourceTitle(r: SheetView['resources'][number]): string {
  if (r.kind === 'slot') return `Level ${r.level} slots`
  if (r.kind === 'pact') return `Pact slots (level ${r.level})`
  return r.name
}

const RESET_WORD: Record<string, string> = { short: 'short rest', long: 'long rest', dawn: 'dawn', turn: 'start of turn', combat: 'start of combat', refocus: 'refocus', none: 'no reset' }
/** 2e words for the same resets. */
const PF2E_RESET_WORD: Record<string, string> = { ...RESET_WORD, short: '10 minutes', long: 'daily preparation', dawn: 'daily preparation' }

export function ResourceRow({ c, r, compact }: { c: Ctx; r: SheetView['resources'][number]; compact?: boolean }): JSX.Element {
  const ed = c.sheet.editable
  const pips = r.max <= 12
  return (
    <div className={`resource${fl(c, `resources:${r.id}`)}${r.current === 0 ? ' empty' : ''}`} data-testid={`resource-${r.id}`} data-current={r.current}>
      <span className="res-name" title={r.notes ? fillFromView(r.notes, c.sheet.calc) : undefined}>
        {resourceTitle(r)}
        {r.die ? <span className="muted small"> {r.die}</span> : null}
      </span>
      {pips ? (
        <Pips value={r.current} max={r.max} onSet={ed ? (n) => void c.act({ type: 'resource', id: r.id, current: n }) : undefined} label={r.name} />
      ) : (
        <span className="res-count">
          <NumberEdit value={r.current} disabled={!ed} min={0} onCommit={(n) => void c.act({ type: 'resource', id: r.id, current: n })} testId={`resource-${r.id}-current`} />
          <span className="muted">/ {r.max}</span>
        </span>
      )}
      {ed && (
        <span className="res-buttons">
          <button className="small" title="Use one" onClick={() => void c.act({ type: 'resource', id: r.id, delta: -1 })} data-testid={`resource-${r.id}-spend`}>
            −
          </button>
          <button className="small" title="Get one back" onClick={() => void c.act({ type: 'resource', id: r.id, delta: 1 })}>
            +
          </button>
          {!compact && (
            <button className="small" title="Back to full" onClick={() => void c.act({ type: 'resource', id: r.id, current: r.max })}>
              ↺
            </button>
          )}
        </span>
      )}
      {!compact && (
        <span className="res-meta muted small">
          {(c.sys.family === 'pf2e' ? PF2E_RESET_WORD : RESET_WORD)[r.reset] ?? r.reset}
          {ed && !r.auto && (
            <>
              {' · max '}
              <NumberEdit value={r.max} min={0} onCommit={(n) => void c.act({ type: 'resource', id: r.id, max: n })} />
            </>
          )}
        </span>
      )}
    </div>
  )
}

export function Resources({ c, s }: { c: Ctx; s: Section }): JSX.Element {
  const list = c.sheet.resources.filter((r) => !s.resourceKinds || s.resourceKinds.includes(r.kind))
  const [adding, setAdding] = useState(false)
  const kind = s.resourceKinds?.[0] ?? 'other'
  return (
    <div className="resources">
      {list.map((r) => (
        <ResourceRow key={r.id} c={c} r={r} />
      ))}
      {!list.length && <div className="muted small">None.</div>}
      {c.sheet.editable &&
        (adding ? (
          <AddForm
            fields={kind === 'slot' ? ['level', 'max'] : ['name', 'max', 'reset']}
            onCancel={() => setAdding(false)}
            onAdd={(v) => {
              const max = Number(v.max) || 1
              const item =
                kind === 'slot'
                  ? { name: `Level ${v.level} slots`, kind: 'slot', level: Number(v.level) || 1, current: max, max, reset: 'long' }
                  : { name: v.name, kind, current: max, max, reset: v.reset || 'long' }
              void c.act({ type: 'list', list: 'resources', op: 'add', item }).then((ok) => ok && setAdding(false))
            }}
          />
        ) : (
          <button className="link-btn" onClick={() => setAdding(true)}>
            + Add {kind === 'slot' ? 'spell slots' : 'a resource'}
          </button>
        ))}
    </div>
  )
}
