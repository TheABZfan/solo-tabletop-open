import { useEffect, useState } from 'react'
import type { CombatView } from '../../shared/combat'

type Entry = CombatView['entries'][number]

/** Those who act after this one, those of one kind on one number together ("Drowned 1 to 4"). */
export function laterThan(entries: Entry[], me: Entry): { init: number; label: string }[] {
  const out: { init: number; names: string[] }[] = []
  for (const e of entries.slice(entries.indexOf(me) + 1)) {
    const last = out[out.length - 1]
    if (last && last.init === e.init) last.names.push(e.name)
    else out.push({ init: e.init, names: [e.name] })
  }
  return out.map(({ init, names }) => {
    const parts = names.map((n) => /^(.*\S)\s+#?(\d+)$/.exec(n))
    const kind = parts[0]?.[1]
    if (names.length > 2 && kind && parts.every((p) => p?.[1] === kind)) {
      const n = parts.map((p) => Number(p![2])).sort((a, b) => a - b)
      if (n[n.length - 1] - n[0] === n.length - 1) return { init, label: `${kind} ${n[0]} to ${n[n.length - 1]}` }
    }
    return { init, label: names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', ') }
  })
}

/**
 * Lowering initiative (house rules). Just after the roll it is free ("free"); on the player's own turn it costs the turn
 * ("turn"). The player picks whom to go after.
 */
export function InitiativeCard(props: { entries: Entry[]; me: Entry; how: 'free' | 'turn'; onClose?: () => void; onError: (m: string) => void }): JSX.Element {
  const { me, how } = props
  const [busy, setBusy] = useState(false)
  useEffect(() => setBusy(false), [me.id])
  useEffect(() => {
    if (!props.onClose) return
    const close = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') props.onClose?.()
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  })
  const go = (to: number | null): void => {
    if (busy) return
    setBusy(true)
    void window.tabletop.table.lowerInitiative(me.id, to).then((r) => {
      setBusy(false)
      if (!r.ok) return props.onError(r.error ?? 'That did not work.')
      if (r.gm === 'off') props.onError("The GM console isn't running. The GM will see this with your next message.")
      props.onClose?.()
    })
  }
  const later = laterThan(props.entries, me)
  return (
    <div className="roll-card initiative-card" role="dialog" aria-label="Your initiative" data-testid="initiative-card" data-how={how}>
      <h4>{how === 'free' ? `Initiative: ${me.name} has ${me.init}` : 'Lower your initiative'}</h4>
      <p>
        {how === 'free'
          ? 'Keep it, or act later for the whole fight. This is free now.'
          : 'This takes your whole turn, though you keep your reaction. You act at the new place from the next round.'}
      </p>
      <div className="initiative-lines">
        <div className="initiative-line mine">
          <b>{me.init}</b>
          <b>{me.name}</b>
          <button className="primary" disabled={busy} onClick={() => (how === 'free' ? go(null) : props.onClose?.())} data-testid="initiative-keep">
            Keep {me.init}
          </button>
        </div>
        {later.map((x, i) => (
          <div className="initiative-line" key={x.init}>
            <b>{x.init}</b>
            <span>{x.label}</span>
            <button disabled={busy} onClick={() => go(x.init - 1)} title={`Act on ${x.init - 1}`} data-testid={`initiative-after-${x.init}`}>
              {i === later.length - 1 ? 'Go last' : `Go after ${x.label}`}
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
