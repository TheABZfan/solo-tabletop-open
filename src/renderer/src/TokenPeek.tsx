import { useLayoutEffect, useRef, useState } from 'react'
import type { ArtRecipe } from '../../shared/tokenArt'
import { cardSummary, type NpcCard } from '../../shared/notes'
import { INJURY_LABELS, elevationLabel, type TokenView } from '../../shared/scene'
import { Portrait } from './NotesViews'

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

/**
 * A small window by a token the player clicked: its name, how hurt it looks, its conditions, the GM's
 * short description, and its NPC card (once revealed) or sheet (when shown to them).
 */
export function TokenPeek(props: {
  token: TokenView
  card?: NpcCard
  /** The sprite the token wears. */
  face?: ArtRecipe
  at: { x: number; y: number }
  onOpenCard: () => void
  onOpenSheet: () => void
  onClose: () => void
  /** Raise or lower one of the player's own tokens (feet, or "land"). Left out: no buttons. */
  onElevation?: (change: number | 'land') => void
}): JSX.Element {
  const { token, card } = props
  const box = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: props.at.x, top: props.at.y + 22 })
  const summary = card ? cardSummary(card.body) : ''
  const notes = card ? card.notes.slice(-2) : []

  // Keep it inside the map area: below the token if there's room, otherwise above it.
  useLayoutEffect(() => {
    const el = box.current
    const area = el?.parentElement
    if (!el || !area) return
    const w = el.offsetWidth
    const h = el.offsetHeight
    const W = area.clientWidth
    const H = area.clientHeight
    let left = props.at.x - w / 2
    left = Math.max(8, Math.min(W - w - 8, left))
    let top = props.at.y + 22
    if (top + h > H - 8) top = Math.max(8, props.at.y - h - 70)
    setPos({ left, top })
  }, [props.at.x, props.at.y, token.id, card?.id])

  const hp = token.hp
  const frac = hp ? Math.max(0, Math.min(1, hp.current / hp.max)) : 0
  const nothing = !token.description && !summary && !hp && !token.injury && !token.conditions.length && !card && !token.sheet

  return (
    <div
      className="npc-peek token-peek"
      ref={box}
      style={pos}
      role="dialog"
      aria-label={token.name}
      data-testid="token-peek"
      data-token-id={token.id}
      data-card-id={card?.id ?? ''}
    >
      <button className="peek-close" onClick={props.onClose} aria-label="Close" title="Close (Esc)">
        ×
      </button>
      <div className="peek-head">
        {card?.portrait || props.face ? (
          <Portrait card={card ?? token} size={56} face={props.face} />
        ) : (
          <div className="portrait initials token-initials" style={{ width: 48, height: 48, fontSize: 18, background: token.color }}>
            {initials(token.name)}
          </div>
        )}
        <div>
          <div className="peek-name">{token.name}</div>
          <div className="npc-meta">
            {token.companion && <span className="status-tag companion-tag">Companion</span>}
            {token.injury && (
              <span className={`injury-tag ${token.injury}`} data-testid="peek-injury">
                {INJURY_LABELS[token.injury]}
              </span>
            )}
            {!token.injury && (hp || token.bloodied === false) && <span className="injury-tag unhurt">Unhurt</span>}
            {card?.attitude && <span className={`att ${card.attitude}`}>{card.attitude}</span>}
          </div>
        </div>
      </div>
      {hp && (
        <div className="peek-hp" data-testid="peek-hp" title="Hit points">
          <div className="peek-hp-bar">
            <div className={`peek-hp-fill ${frac > 0.5 ? 'ok' : frac > 0.25 ? 'low' : 'crit'}`} style={{ width: `${frac * 100}%` }} />
          </div>
          <span className="peek-hp-num">
            {hp.current}/{hp.max}
            {hp.temp ? ` +${hp.temp}` : ''} HP
          </span>
        </div>
      )}
      {(token.elevation || (props.onElevation && token.owner === 'player')) && (
        <div className="peek-elevation" data-testid="peek-elevation">
          <span className={`elev-tag ${(token.elevation ?? 0) > 0 ? 'up' : (token.elevation ?? 0) < 0 ? 'down' : 'level'}`} title="Height above or below ground level">
            {(token.elevation ?? 0) > 0 ? '▲ ' : (token.elevation ?? 0) < 0 ? '▼ ' : ''}
            {elevationLabel(token.elevation ?? 0)}
          </span>
          {props.onElevation && token.owner === 'player' && (
            <span className="elev-buttons">
              <button onClick={() => props.onElevation!(5)} title="Up 5 ft (flying, climbing)" data-testid="elev-up">
                ▲ 5 ft
              </button>
              <button onClick={() => props.onElevation!(-5)} title="Down 5 ft" data-testid="elev-down">
                ▼ 5 ft
              </button>
              {token.aloft || (token.elevation ?? 0) < 0 ? (
                <button onClick={() => props.onElevation!('land')} title="Back onto the ground it stands on" data-testid="elev-land">
                  Land
                </button>
              ) : null}
            </span>
          )}
        </div>
      )}
      {token.conditions.length > 0 && (
        <div className="peek-conditions">
          {token.conditions.map((c) => (
            <span key={c} className="cond-chip">
              {c}
            </span>
          ))}
        </div>
      )}
      {token.description && (
        <p className="peek-summary peek-description" data-testid="peek-description">
          {token.description}
        </p>
      )}
      {summary && summary !== token.description && <p className="peek-summary">{summary}</p>}
      {notes.length > 0 && (
        <ul className="peek-notes">
          {notes.map((n, i) => (
            <li key={i}>
              <span className="muted">{n.by === 'gm' ? 'GM' : 'You'}: </span>
              {n.text.length > 120 ? `${n.text.slice(0, 119)}…` : n.text}
            </li>
          ))}
        </ul>
      )}
      {nothing && <p className="peek-summary muted">You know nothing more about them yet.</p>}
      {(card || token.sheet) && (
        <div className="peek-buttons">
          {card && (
            <button className="primary peek-open" onClick={props.onOpenCard} data-testid="npc-peek-open">
              Open full card
            </button>
          )}
          {token.sheet && (
            <button className="peek-open" onClick={props.onOpenSheet} data-testid="peek-open-sheet">
              Open sheet
            </button>
          )}
        </div>
      )}
    </div>
  )
}
