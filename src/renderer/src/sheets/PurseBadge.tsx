import type { Ctx } from './context'
import { fl } from './context'

/** Coin colours, by the usual keys; any other coin gets brass. */
const COIN_COLOURS: Record<string, string> = {
  cp: '#b5653a',
  sp: '#c4c8cc',
  ep: '#cfc58a',
  gp: '#dcaa2a',
  pp: '#e6ebf0'
}

/**
 * The character's coins at a glance, in the sheet header (the player, 2026-12-18), so a look at each
 * sheet shows everyone's money without opening Inventory. Read only here; clicking it opens the
 * tab that holds the coin fields, where they are edited as before. Works for every system that
 * lists `currency` in its sheet schema.
 */
export function PurseBadge(props: { c: Ctx; onOpen?: () => void }): JSX.Element | null {
  const { sheet, sys } = props.c
  const currency = sys.currency
  if (!currency?.length) return null
  const coins = [...currency]
    .sort((a, b) => b.value - a.value)
    .map((coin) => ({
      coin,
      n: Math.max(0, Math.floor(Number(sheet.values[coin.key] ?? 0) || 0))
    }))
  const held = coins.filter((x) => x.n > 0)
  // NPCs show it only when they carry something; the party always do.
  if (!held.length && sheet.kind === 'npc') return null
  const smallest = [...currency].sort((a, b) => a.value - b.value)[0]
  const gold = currency.find((x) => x.key === 'gp')
  const total = held.reduce((t, x) => t + x.n * x.coin.value, 0)
  const worth = gold ? `${+(total / gold.value).toFixed(2)} gp` : `${total} ${smallest.label ?? smallest.key}`
  const flash = currency.some((x) => fl(props.c, `value:${x.key}`)) ? ' flash' : ''
  const body = (
    <>
      <span className="purse-icon" aria-hidden="true" />
      {held.length ? (
        held.map(({ coin, n }) => (
          <span key={coin.key} className="purse-coin" data-testid={`purse-${coin.key}`}>
            <span className="purse-dot" style={{ background: COIN_COLOURS[coin.key] ?? 'var(--brass)' }} />
            <b>{n.toLocaleString()}</b> {coin.label ?? coin.key}
          </span>
        ))
      ) : (
        <span className="muted">No coins</span>
      )}
    </>
  )
  const title = `${sheet.name}'s coins${held.length ? `, worth ${worth} in all` : ''}.${props.onOpen ? ' Click to open Inventory and change them.' : ''}`
  return props.onOpen ? (
    <button className={`sheet-purse${flash}`} onClick={props.onOpen} title={title} data-testid="sheet-purse">
      {body}
    </button>
  ) : (
    <div className={`sheet-purse${flash}`} title={title} data-testid="sheet-purse">
      {body}
    </div>
  )
}
