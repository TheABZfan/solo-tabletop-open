import { useEffect, useRef, useState } from 'react'
import type { TableState } from '../../shared/ipc'
import { INJURY_LABELS, type TokenView } from '../../shared/scene'
import type { StatusChip } from '../../shared/statuses'
import { ArtThumb } from './TokenLook'

/** How wide the list of what is on someone is. */
const LIST_WIDTH = 250

const label = (c: StatusChip): string => (c.concentration || !c.conditions.length ? c.name : c.conditions.join(', '))

/** A token's face: its sprite, or its first letters on its colour. */
export function TokenFace(props: { token?: TokenView; name: string; art: TableState['art'] }): JSX.Element {
  const recipe = props.token?.art ? props.art[props.token.art] : undefined
  if (recipe) return <ArtThumb art={recipe} />
  const letters = props.name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  return (
    <span className="face-letters" style={{ background: props.token?.color ?? '#4a3520' }}>
      {letters}
    </span>
  )
}

/** Hit points as a bar for those whose numbers the player may know; words for the rest ("Bloodied"). */
function Health({ token }: { token?: TokenView }): JSX.Element | null {
  if (!token) return null
  if (token.hp) {
    const f = token.hp.max ? Math.max(0, Math.min(1, token.hp.current / token.hp.max)) : 0
    return (
      <span className="face-hp" title={`${token.hp.current} of ${token.hp.max} hit points`}>
        <i className={f > 0.5 ? '' : f > 0.25 ? 'half' : 'low'} style={{ width: `${f * 100}%` }} />
      </span>
    )
  }
  return <span className={`face-hurt ${token.injury ?? ''}`}>{token.injury ? INJURY_LABELS[token.injury] : 'Unhurt'}</span>
}

type CombatEntryView = TableState['combat']['entries'][number]

/**
 * 2e: three action pips and a reaction for a creature in the fight. Click a lit pip to spend actions down to
 * it, a spent one to get them back; click the reaction to mark it used or ready. The app refills them at turn start.
 */
function ActionPips(props: { entry: CombatEntryView; current: boolean; act: (a: Parameters<typeof window.tabletop.table.initiative>[0]) => Promise<void> }): JSX.Element {
  const { entry: e, act } = props
  const left = e.actions ?? 0
  const total = Math.max(3, left)
  return (
    <span className={`action-pips${props.current ? ' current' : ''}`} data-testid="action-pips" data-actions={left} data-reaction={e.reaction !== false}>
      {Array.from({ length: total }, (_, i) => {
        const lit = i < left
        return (
          <button
            key={i}
            className={`pip${lit ? ' lit' : ''}`}
            title={lit ? `Spend action ${i + 1}` : 'Get this action back'}
            aria-label={`${e.name}: action ${i + 1} ${lit ? 'left' : 'spent'}`}
            onClick={() => void act({ type: 'actions', id: e.id, actions: lit ? i : i + 1 })}
            data-testid="action-pip"
          >
            ◆
          </button>
        )
      })}
      <button
        className={`pip reaction${e.reaction === false ? '' : ' lit'}`}
        title={e.reaction === false ? 'Reaction used: click when it comes back' : 'Reaction ready: click when it is used'}
        aria-label={`${e.name}: reaction ${e.reaction === false ? 'used' : 'ready'}`}
        onClick={() => void act({ type: 'actions', id: e.id, reaction: e.reaction === false })}
        data-testid="reaction-pip"
      >
        ⟲
      </button>
    </span>
  )
}

/** What is on a creature in the fight: spells and conditions with time left, and what it concentrates on (◈). */
function StatusChips({ chips, others, onError }: { chips: StatusChip[]; others: string[]; onError: (m: string) => void }): JSX.Element {
  const end = async (id: string): Promise<void> => {
    const r = await window.tabletop.table.endStatus(id)
    if (!r.ok && r.error) onError(r.error)
  }
  return (
    <div className="init-chips" data-testid="status-chips">
      {chips.map((c) => (
        <span
          key={`${c.id}${c.concentration ? ':c' : ''}`}
          className={`status-chip ${c.concentration ? 'conc' : c.conditions.length ? 'cond' : 'spell'}`}
          title={c.tip}
          data-testid="status-chip"
          data-status-id={c.id}
        >
          {c.concentration && <span className="status-conc">◈</span>}
          <span className="status-name">{c.concentration ? c.name : c.conditions.length ? c.conditions.join(', ') : c.name}</span>
          {!c.concentration && c.conditions.length > 0 && c.conditions.join(', ') !== c.name && <span className="status-from">{c.name}</span>}
          {c.rounds !== undefined && <span className="status-rounds">{c.rounds} rd{c.rounds === 1 ? '' : 's'}</span>}
          {c.mine && (
            <button className="status-end" title={`End ${c.name}`} aria-label={`End ${c.name}`} onClick={() => void end(c.id)} data-testid="status-end">
              ×
            </button>
          )}
        </span>
      ))}
      {others.map((x) => (
        <span key={x} className="status-chip cond" data-testid="status-chip">
          {x}
        </span>
      ))}
    </div>
  )
}

/**
 * Everyone in the fight along the top of the map, in turn order, with the one whose turn it is lit up. A click on what is
 * on someone lists it all, and there the player ends their own spells. In 2e each has its actions and reaction underneath.
 */
export function TurnStrip(props: { state: TableState; onPick: (tokenId: string) => void; onError: (m: string) => void }): JSX.Element | null {
  const { combat, scene, art } = props.state
  const strip = useRef<HTMLDivElement>(null)
  const row = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState<{ id: string; left: number } | null>(null)
  // The one whose turn it is stays in view in a long fight.
  useEffect(() => {
    const el = row.current
    const now = el?.querySelector<HTMLElement>('.now')?.parentElement
    if (el && now) el.scrollTo({ left: now.offsetLeft - (el.clientWidth - now.offsetWidth) / 2, behavior: 'smooth' })
  }, [combat.currentId])
  // The list closes with a click anywhere else, or Esc.
  useEffect(() => {
    if (!open) return
    const close = (e: Event): void => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as Element).closest?.('.strip-statuses, .face-status')) setOpen(null)
    }
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', close)
    }
  }, [open])
  if (!combat.active || !combat.entries.length) return null
  const act = async (a: Parameters<typeof window.tabletop.table.initiative>[0]): Promise<void> => {
    const r = await window.tabletop.table.initiative(a)
    if (!r.ok && r.error) props.onError(r.error)
  }
  const hasPips = (e: CombatEntryView): boolean => e.actions !== undefined || e.reaction !== undefined
  const tokenOf = (e: CombatEntryView): TokenView | undefined => (e.tokenId ? scene?.tokens.find((t) => t.id === e.tokenId) : undefined)
  /** Conditions on the token that no running spell or effect accounts for. */
  const othersOn = (e: CombatEntryView): string[] =>
    (tokenOf(e)?.conditions ?? []).filter((x) => !(e.statuses ?? []).some((c) => c.conditions.some((y) => y.toLowerCase() === x.toLowerCase())))
  const toggle = (id: string, el: HTMLElement): void => {
    const box = strip.current?.getBoundingClientRect()
    const left = box ? Math.max(0, Math.min(el.getBoundingClientRect().left - box.left, box.width - LIST_WIDTH)) : 0
    setOpen((o) => (o?.id === id ? null : { id, left }))
  }
  const listed = open ? combat.entries.find((e) => e.id === open.id) : undefined
  const showList = listed && ((listed.statuses?.length ?? 0) > 0 || othersOn(listed).length > 0)
  return (
    <div className={`turn-strip ${combat.entries.some(hasPips) ? 'with-pips' : ''} ${showList ? 'open' : ''}`} ref={strip} data-testid="turn-strip" role="list" aria-label="Turn order">
      <div className="strip-round">
        Round<b>{combat.round}</b>
      </div>
      <div className="strip-faces" ref={row} onScroll={() => setOpen(null)}>
        {combat.entries.map((e) => {
          const token = tokenOf(e)
          const now = e.id === combat.currentId
          const chips = e.statuses ?? []
          const others = othersOn(e)
          const marks = [...chips.map((c) => ({ text: label(c), cond: c.conditions.length > 0 })), ...others.map((x) => ({ text: x, cond: true }))]
          const tip = [...chips.map((c) => c.tip), ...others].join('\n')
          return (
            <div key={e.id} role="listitem" className="strip-slot">
              <button
                className={`strip-face ${now ? 'now' : ''} ${token?.injury === 'down' || token?.hp?.current === 0 ? 'down' : ''}`}
                onClick={() => token && props.onPick(token.id)}
                title={[`${e.name}, initiative ${e.init}`, tip].filter(Boolean).join('\n')}
                data-testid="strip-face"
                data-current={now}
              >
                <TokenFace token={token} name={e.name} art={art} />
                <span className="face-name">{e.name}</span>
                <Health token={token} />
              </button>
              {marks.length > 0 && (
                <button
                  className={`face-status ${marks[0].cond ? 'cond' : ''}`}
                  title={`${tip}\nClick for the list`}
                  aria-label={`What is on ${e.name}`}
                  aria-expanded={!!showList && open?.id === e.id}
                  onClick={(ev) => toggle(e.id, ev.currentTarget)}
                  data-testid="face-status"
                >
                  {marks[0].text}
                  {marks.length > 1 ? ` +${marks.length - 1}` : ''}
                </button>
              )}
              {hasPips(e) && <ActionPips entry={e} current={now} act={act} />}
            </div>
          )
        })}
      </div>
      {showList && open && (
        <div className="strip-statuses" style={{ left: open.left, width: LIST_WIDTH }} role="dialog" aria-label={`What is on ${listed.name}`} data-testid="strip-statuses">
          <b>{listed.name}</b>
          <StatusChips chips={listed.statuses ?? []} others={othersOn(listed)} onError={props.onError} />
        </div>
      )}
    </div>
  )
}
