import { useState } from 'react'

/** A tiny inline form for adding a list entry. */
export function AddForm(props: { fields: string[]; onAdd: (v: Record<string, string>) => void; onCancel: () => void; initial?: Record<string, string>; datalist?: { id: string; options: string[] }; onName?: (n: string) => void }): JSX.Element {
  const [v, setV] = useState<Record<string, string>>(props.initial ?? {})
  const labels: Record<string, string> = {
    name: 'Name',
    max: 'How many',
    reset: 'Comes back on',
    level: 'Level',
    attack: 'Attack bonus (e.g. 5 or dex_mod + prof)',
    damage: 'Damage (e.g. 1d8+{dex_mod})',
    damageType: 'Damage type',
    qty: 'Qty',
    text: 'What it does'
  }
  return (
    <form
      className="add-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (props.fields.includes('name') && !v.name?.trim()) return
        props.onAdd(v)
      }}
    >
      {props.fields.map((f) =>
        f === 'reset' ? (
          <select key={f} value={v.reset ?? 'long'} onChange={(e) => setV({ ...v, reset: e.target.value })} aria-label={labels[f]}>
            <option value="short">Short rest</option>
            <option value="long">Long rest</option>
            <option value="dawn">Dawn</option>
            <option value="turn">Start of turn</option>
            <option value="combat">Start of combat</option>
            <option value="none">Never</option>
          </select>
        ) : (
          <input
            key={f}
            placeholder={labels[f] ?? f}
            value={v[f] ?? ''}
            list={f === 'name' ? props.datalist?.id : undefined}
            onChange={(e) => {
              setV({ ...v, [f]: e.target.value })
              if (f === 'name') props.onName?.(e.target.value)
            }}
            autoFocus={f === props.fields[0]}
            data-testid={`add-${f}`}
          />
        )
      )}
      {props.datalist && (
        <datalist id={props.datalist.id}>
          {props.datalist.options.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      )}
      <button type="submit" className="primary small" data-testid="add-submit">
        Add
      </button>
      <button type="button" className="small" onClick={props.onCancel}>
        Cancel
      </button>
    </form>
  )
}
