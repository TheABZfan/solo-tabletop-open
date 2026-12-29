import { useEffect, useState } from 'react'
import type { CampaignSummary } from '../../shared/campaigns'
import { HOUSE_RULES, HOUSE_RULE_GROUPS, OWN_RULE_MAX, type HouseRule, type HouseRuleAction, type HouseRuleGroup, type HouseRulesView, type OwnRule } from '../../shared/houseRules'

/** The Campaigns window's House rules tab: the switches, the player's own rules, and copying them from another campaign. */
export function HouseRulesTab(props: { name: string; others: CampaignSummary[] }): JSX.Element | null {
  const [v, setV] = useState<HouseRulesView | null>(null)
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null)
  const [text, setText] = useState('')
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const [copying, setCopying] = useState(false)
  const [from, setFrom] = useState('')
  useEffect(() => {
    void window.tabletop.houseRules.get().then(setV)
  }, [])
  if (!v) return null

  const act = async (a: HouseRuleAction, done?: string): Promise<boolean> => {
    const r = await window.tabletop.houseRules.act(a)
    if (r.view) setV(r.view)
    setNote(r.ok ? (done ? { text: done } : null) : { text: r.error ?? 'That didn’t work.', error: true })
    return r.ok
  }
  const add = (): void => {
    if (text.trim()) void act({ type: 'own-add', text }).then((ok) => ok && setText(''))
  }

  const row = (r: HouseRule): JSX.Element => {
    const on = v.rules[r.key]
    return (
      <div className="house-rule" key={r.key} data-testid={`house-${r.key}`}>
        <input type="checkbox" id={`house-${r.key}`} checked={!!on} onChange={(e) => void act({ type: 'set', key: r.key, choice: e.target.checked ? (r.choices?.[0].key ?? 'on') : null })} />
        <div>
          <label htmlFor={`house-${r.key}`}>
            <b>{r.label}</b>
          </label>
          {r.choices && (
            <span className="seg" role="group" aria-label={r.label}>
              {r.choices.map((c) => (
                <button key={c.key} className={on === c.key ? 'active' : ''} aria-pressed={on === c.key} onClick={() => void act({ type: 'set', key: r.key, choice: c.key })} data-testid={`house-${r.key}-${c.key}`}>
                  {c.label}
                </button>
              ))}
            </span>
          )}
          <div className="muted small">{r.help}</div>
        </div>
      </div>
    )
  }
  const group = (g: HouseRuleGroup): JSX.Element | null => {
    const list = HOUSE_RULES.filter((r) => r.group === g && v.offered.includes(r.key))
    return list.length ? (
      <section key={g}>
        <h3>{HOUSE_RULE_GROUPS.find((x) => x.key === g)?.label}</h3>
        {list.map(row)}
      </section>
    ) : null
  }
  const own = (o: OwnRule): JSX.Element =>
    editing?.id === o.id ? (
      <form
        className="house-own-edit"
        key={o.id}
        onSubmit={(e) => {
          e.preventDefault()
          void act({ type: 'own-edit', id: o.id, text: editing.text }).then((ok) => ok && setEditing(null))
        }}
      >
        <textarea autoFocus rows={3} maxLength={OWN_RULE_MAX} value={editing.text} onChange={(e) => setEditing({ id: o.id, text: e.target.value })} data-testid="house-own-text" />
        <button className="primary" type="submit" data-testid="house-own-save">
          Save
        </button>
        <button type="button" onClick={() => setEditing(null)}>
          Cancel
        </button>
      </form>
    ) : (
      <div className="house-rule own" key={o.id} data-testid="house-own">
        <input type="checkbox" id={`own-${o.id}`} checked={o.on} onChange={(e) => void act({ type: 'own-on', id: o.id, on: e.target.checked })} />
        <label htmlFor={`own-${o.id}`}>{o.text}</label>
        <span>
          <button className="link-btn" onClick={() => setEditing({ id: o.id, text: o.text })} data-testid="house-own-edit">
            Change
          </button>
          <button className="link-btn" onClick={() => void act({ type: 'own-remove', id: o.id })} data-testid="house-own-remove">
            Remove
          </button>
        </span>
      </div>
    )

  return (
    <div className="house-rules" data-testid="house-rules">
      <div className="house-bar">
        <span>
          House rules for <b>{props.name}</b>. The GM, the enemies and the companions follow them too, from your next message.
        </span>
        {props.others.length > 0 && !copying && (
          <button onClick={() => setCopying(true)} data-testid="house-copy">
            Copy from another campaign…
          </button>
        )}
      </div>
      {copying && (
        <div className="house-copy">
          <select value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Copy from" data-testid="house-copy-from">
            <option value="">Choose a campaign…</option>
            {props.others.map((c) => (
              <option key={c.dir} value={c.dir}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            className="primary"
            disabled={!from}
            onClick={() => {
              const name = props.others.find((c) => c.dir === from)?.name
              void act({ type: 'copy', dir: from }, `Copied from ${name}.`).then((ok) => ok && setCopying(false))
            }}
            data-testid="house-copy-go"
          >
            Copy
          </button>
          <button onClick={() => setCopying(false)}>Cancel</button>
          <span className="muted small">The switches here are replaced by that campaign&apos;s. Its own rules are added to yours.</span>
        </div>
      )}
      {note && (
        <p className={`campaign-message${note.error ? ' error' : ''}`} role="status">
          {note.text}
        </p>
      )}
      <div className="house-cols">
        <div>
          {group('fight')}
          {group('wounds')}
        </div>
        <div>
          {group('rolls')}
          {group('characters')}
          <section>
            <h3>Your own rules</h3>
            {v.own.map(own)}
            <form
              className="house-add"
              onSubmit={(e) => {
                e.preventDefault()
                add()
              }}
            >
              <input type="text" value={text} maxLength={OWN_RULE_MAX} placeholder="Write a rule in your own words…" aria-label="A rule of your own" onChange={(e) => setText(e.target.value)} data-testid="house-add-text" />
              <button type="submit" disabled={!text.trim()} data-testid="house-add">
                Add
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  )
}
