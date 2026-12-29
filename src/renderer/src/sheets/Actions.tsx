import { useState } from 'react'
import { RollButton, signed } from '../SheetParts'
import { Loadouts } from './Loadouts'
import { AddForm } from './AddForm'
import { type Ctx, fl } from './context'
import { fillFromView } from '../../../shared/sheet'

export function Actions({ c }: { c: Ctx }): JSX.Element {
  const [adding, setAdding] = useState(false)
  return (
    <div className="actions-list">
      <Loadouts c={c} />
      {c.sheet.actions.map((a) => {
        const ammo = a.ammo ? c.sheet.resources.find((r) => r.id === a.ammo || r.name.toLowerCase() === a.ammo!.toLowerCase()) : undefined
        return (
          <div key={a.id} className={`action-row${fl(c, `actions:${a.id}`)}`} data-testid={`action-${a.id}`}>
            <span className="action-name">{a.name}</span>
            {a.attack !== undefined && a.attack !== '' && (
              <RollButton sheet={c.sheet} what={{ kind: 'attack', id: a.id }} label={`${signed(c.sheet.attackBonus[a.id])} to hit`} act={c.act} testId={`attack-${a.id}`} />
            )}
            {a.damage && (
              <RollButton
                sheet={c.sheet}
                what={{ kind: 'damage', id: a.id }}
                label={`${a.damage.replace(/\{[^}]*\}/g, (m) => m)}`.replace(/\{([^}]*)\}/g, (_m, k: string) => String(c.sheet.calc[k.trim()] ?? k)).replace(/\+-/g, '-') + (a.damageType ? ` ${a.damageType}` : '')}
                act={c.act}
                damage
                testId={`damage-${a.id}`}
              />
            )}
            {a.range && <span className="muted small">{a.range}</span>}
            {ammo && (
              <span className={`muted small${ammo.current === 0 ? ' warn-text' : ''}`} data-testid={`ammo-${a.id}`}>
                {ammo.name}: {ammo.current}/{ammo.max}
              </span>
            )}
            {a.notes && <span className="muted small action-notes">{fillFromView(a.notes, c.sheet.calc)}</span>}
            {c.sheet.editable && !a.auto && (
              <button className="icon tiny remove" title="Remove" onClick={() => window.confirm(`Remove ${a.name}?`) && void c.act({ type: 'list', list: 'actions', op: 'remove', id: a.id })}>
                ×
              </button>
            )}
          </div>
        )
      })}
      {!c.sheet.actions.length && <div className="muted small">No attacks yet.</div>}
      {c.sheet.editable &&
        (adding ? (
          <AddForm
            fields={['name', 'attack', 'damage', 'damageType']}
            onCancel={() => setAdding(false)}
            onAdd={(v) => {
              const item: Record<string, unknown> = { name: v.name }
              if (v.attack?.trim()) item.attack = /^-?\d+$/.test(v.attack.trim()) ? Number(v.attack.trim()) : v.attack.trim()
              if (v.damage?.trim()) item.damage = v.damage.trim()
              if (v.damageType?.trim()) item.damageType = v.damageType.trim()
              void c.act({ type: 'list', list: 'actions', op: 'add', item }).then((ok) => ok && setAdding(false))
            }}
          />
        ) : (
          <button className="link-btn" onClick={() => setAdding(true)}>
            + Add an attack
          </button>
        ))}
    </div>
  )
}
