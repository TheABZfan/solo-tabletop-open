import { useEffect, useRef, useState } from 'react'
import type { AttackOutcome, TableState } from '../../shared/ipc'
import type { Action, Feature, SheetAction, SheetsState, SheetView, Spell, SystemSheet } from '../../shared/sheet'
import { castOptions } from '../../shared/sheetOps'
import { featurePlays } from '../../shared/featureOptions'
import { ROLL_TIP, rollMode, signed, useSheetAct } from './SheetParts'
import { InitiativeCard } from './InitiativeCard'
import { CastDialog } from './sheets/Spells'
import { playFeature } from './sheets/Features'
import type { Ctx } from './sheets/context'

type Play = { key: string; name: string; note: string } & ({ kind: 'attack'; it: Action } | { kind: 'spell'; it: Spell } | { kind: 'feature'; it: Feature })

const lower = (s: string): string => s.toLowerCase()
const resourceOf = (sheet: SheetView, ref?: string): SheetView['resources'][number] | undefined =>
  ref ? sheet.resources.find((r) => r.id === ref || lower(r.name) === lower(ref)) : undefined

/** "1d8+{dex_mod}" with the sheet's numbers in. */
const worked = (sheet: SheetView, dice: string): string => dice.replace(/\{([^}]*)\}/g, (_m, k: string) => String(sheet.calc[k.trim()] ?? k)).replace(/\+-/g, '-')

/** Everything on the sheet the player can use in a fight, attacks first. */
export function playsOf(sheet: SheetView, sys: SystemSheet): Play[] {
  const out: Play[] = []
  for (const it of sheet.actions) {
    const hasRoll = it.attack !== undefined && it.attack !== ''
    if (!hasRoll && !it.damage) continue
    const ammo = resourceOf(sheet, it.ammo)
    out.push({
      key: `a:${it.id}`,
      kind: 'attack',
      it,
      name: it.name,
      note: [hasRoll ? `${signed(sheet.attackBonus[it.id])} to hit` : worked(sheet, it.damage ?? ''), ammo ? `${ammo.current} ${lower(ammo.name)}` : ''].filter(Boolean).join(' · ')
    })
  }
  for (const it of sheet.spells) {
    if (!it.prepared) continue
    const left = castOptions(sheet, it).filter((o) => Number.isFinite(o.left))
    const free = left.find((o) => o.id === 'free')
    const slots = left.filter((o) => o.id !== 'free').reduce((n, o) => n + o.left, 0)
    const note =
      it.level === 0
        ? it.attack
          ? `${signed(sheet.calc[sys.spellAttack ?? ''])} to hit`
          : 'cantrip'
        : [free ? `${free.left} free` : '', left.length > (free ? 1 : 0) ? `${slots} slot${slots === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ') || `level ${it.level}`
    out.push({ key: `s:${it.id}`, kind: 'spell', it, name: it.name, note })
  }
  if (sys.family === 'dnd5e')
    for (const it of sheet.features) {
      if (!featurePlays(it).some((e) => !e.attack)) continue
      const uses = resourceOf(sheet, it.uses)
      out.push({ key: `f:${it.id}`, kind: 'feature', it, name: it.name, note: uses ? `${uses.current} of ${uses.max} left` : 'feature' })
    }
  return out
}

const PIN_KEY = (sheetId: string): string => `action-bar:${sheetId}`
function readPins(sheetId: string): string[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(PIN_KEY(sheetId)) ?? 'null') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null
  } catch {
    return null
  }
}

/** What stands on the bar before the player has chosen: their first attacks, and their first few prepared spells. */
function usual(plays: Play[]): string[] {
  const attacks = plays.filter((p) => p.kind === 'attack').slice(0, 3)
  const spells = plays.filter((p) => p.kind === 'spell')
  const main = [...spells.filter((p) => (p.it as Spell).level > 0), ...spells.filter((p) => (p.it as Spell).level === 0)].slice(0, 6 - attacks.length)
  return [...attacks, ...main].map((p) => p.key)
}

/** The bar under the map in a fight: whose turn it is, how far they can still go, their attacks and spells, and End my turn. */
export function ActionBar(props: {
  state: TableState
  sheets: SheetsState
  /** It is the turn of a character the player plays. */
  myTurn: boolean
  onEndTurn: () => void
  onNextTurn: () => void
  onError: (m: string) => void
  onRules: (n: string, k?: string) => void
}): JSX.Element | null {
  const { state, myTurn } = props
  const sheet = props.sheets.sheets.find((s) => s.kind === 'pc' && s.editable)
  const sys = props.sheets.system
  const act = useSheetAct(sheet ?? ({ id: '' } as SheetView), props.onError)
  const [more, setMore] = useState(false)
  const [lowering, setLowering] = useState<string | null>(null)
  const [casting, setCasting] = useState<Spell | null>(null)
  const [pins, setPins] = useState<string[] | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => setPins(sheet ? readPins(sheet.id) : null), [sheet?.id])
  // More closes with a click anywhere else, or Esc.
  useEffect(() => {
    if (!more) return
    const close = (e: Event): void => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setMore(false)
    }
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', close)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', close)
    }
  }, [more])
  const { combat } = state
  if (!combat.active) return null
  const now = combat.entries.find((e) => e.id === combat.currentId)
  const canLower = !!now && myTurn && !!state.rules.house?.initiativeLater && !combat.offer?.length && combat.entries.indexOf(now) < combat.entries.length - 1
  const c: Ctx | null = sheet && sys ? { sheet, sys, act, flash: new Set(), onRules: props.onRules, onError: props.onError } : null
  const plays = sheet && sys ? playsOf(sheet, sys) : []
  const chosen = pins ?? usual(plays)
  const onBar = chosen.map((k) => plays.find((p) => p.key === k)).filter((p): p is Play => !!p)

  const use = (p: Play, e: { shiftKey: boolean; ctrlKey: boolean }): void => {
    setMore(false)
    if (!c) return
    if (p.kind === 'feature') return void playFeature(c, p.it)
    if (p.kind === 'attack') {
      const attack = p.it.attack !== undefined && p.it.attack !== ''
      return void act(attack ? { type: 'roll', what: { kind: 'attack', id: p.it.id }, mode: rollMode(e) } : { type: 'roll', what: { kind: 'damage', id: p.it.id }, crit: e.shiftKey })
    }
    const sp = p.it
    if (sp.level === 0) return void act(sp.attack ? { type: 'roll', what: { kind: 'spellAttack', id: sp.id }, mode: rollMode(e) } : { type: 'cast', spell: sp.id, using: null })
    setCasting(sp)
  }
  const pin = (key: string): void => {
    if (!sheet) return
    const next = chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key]
    localStorage.setItem(PIN_KEY(sheet.id), JSON.stringify(next))
    setPins(next)
  }

  const button = (p: Play): JSX.Element => (
    <button key={p.key} className="act-btn" onClick={(e) => use(p, e)} title={p.kind === 'attack' ? ROLL_TIP : undefined} data-testid={`bar-${p.it.id}`}>
      {p.name}
      <small>{p.note}</small>
    </button>
  )
  const group = (title: string, list: Play[]): JSX.Element | null =>
    list.length ? (
      <div className="act-group">
        <h5>{title}</h5>
        <div className="act-row">{list.map(button)}</div>
      </div>
    ) : null
  const moreGroup = (title: string, list: Play[]): JSX.Element | null =>
    list.length ? (
      <section key={title}>
        <h5>{title}</h5>
        {list.map((p) => (
          <div className="more-row" key={p.key}>
            <button className={`more-pin ${chosen.includes(p.key) ? 'on' : ''}`} onClick={() => pin(p.key)} aria-pressed={chosen.includes(p.key)} title={chosen.includes(p.key) ? 'Take it off the bar' : 'Keep it on the bar'} data-testid={`pin-${p.it.id}`}>
              {chosen.includes(p.key) ? '★' : '☆'}
            </button>
            <button className="more-use" onClick={(e) => use(p, e)} data-testid={`more-${p.it.id}`}>
              <span>{p.name}</span>
              <small>{p.note}</small>
            </button>
          </div>
        ))}
      </section>
    ) : null

  const spells = plays.filter((p) => p.kind === 'spell')
  const levels = [...new Set(spells.map((p) => (p.it as Spell).level))].sort((a, b) => a - b)
  const move = myTurn ? combat.move : undefined
  const turnMove = (what: 'dash' | 'undash' | 'reset'): void => {
    void window.tabletop.table.turnMove(what).then((r) => {
      if (!r.ok && r.error) props.onError(r.error)
    })
  }

  return (
    <div className="action-bar" ref={box} data-testid="action-bar" data-my-turn={myTurn}>
      <div className="act-you">
        <span className={myTurn ? 'mine' : ''}>{myTurn ? (now && sheet && lower(now.name) !== lower(sheet.name) ? `${now.name}'s turn` : 'Your turn') : now ? `${now.name}'s turn` : 'Someone unseen'}</span>
        {move && (
          <small data-testid="move-left">
            {move.stride ? `${move.speed} ft a Stride` : `${move.left} of ${move.speed} ft left`}
            {!move.stride && move.speed > 0 && (
              <>
                {' '}
                <button className="link-btn" onClick={() => turnMove(move.dash ? 'undash' : 'dash')} title={move.dash ? 'Take the Dash back' : 'Dash: as far again (this uses your action, or whatever lets you Dash)'} data-testid="move-dash">
                  {move.dash ? 'No Dash' : 'Dash'}
                </button>
                {move.left < move.speed && (
                  <button className="link-btn" onClick={() => turnMove('reset')} title="Count from full again (after a slip of the mouse)" data-testid="move-reset">
                    ↺
                  </button>
                )}
              </>
            )}
          </small>
        )}
      </div>
      {group('Attacks', onBar.filter((p) => p.kind === 'attack'))}
      {group('Spells and features', onBar.filter((p) => p.kind !== 'attack'))}
      {plays.length > 0 && (
        <button className="act-btn act-more" onClick={() => setMore((m) => !m)} aria-expanded={more} data-testid="bar-more">
          More ▴
          <small>everything else</small>
        </button>
      )}
      <span className="spacer" />
      {canLower && (
        <button className="act-next" onClick={() => setLowering((x) => (x ? null : now.id))} title="House rule: give up this turn to act later in the order from the next round" data-testid="lower-initiative">
          Lower initiative
        </button>
      )}
      {canLower && lowering === now.id && <InitiativeCard entries={combat.entries} me={now} how="turn" onClose={() => setLowering(null)} onError={props.onError} />}
      {myTurn ? (
        <button className="primary act-end" onClick={props.onEndTurn} title="Your turn is over: the next one starts and the GM carries on (E)" data-testid="end-turn">
          End my turn ▸
        </button>
      ) : (
        <button className="act-next" onClick={props.onNextTurn} title="Move the turn order on by hand (the GM is not told until you write)" data-testid="bar-next">
          Next turn
        </button>
      )}
      {more && c && (
        <div className="more-panel" role="dialog" aria-label="Everything you can do" data-testid="more-panel">
          <p className="muted small">Click to use. The star keeps it on the bar.</p>
          <div className="more-cols">
            {moreGroup('Attacks', plays.filter((p) => p.kind === 'attack'))}
            {levels.map((l) => moreGroup(l === 0 ? 'Cantrips' : `Level ${l}`, spells.filter((p) => (p.it as Spell).level === l)))}
            {moreGroup('Features', plays.filter((p) => p.kind === 'feature'))}
          </div>
        </div>
      )}
      {casting && c && (
        <CastDialog c={c} spell={casting} onClose={() => setCasting(null)} onCast={() => casting.attack && void act({ type: 'roll', what: { kind: 'spellAttack', id: casting.id } })} />
      )}
    </div>
  )
}

const OUTCOME: Record<AttackOutcome['outcome'], string> = { hit: 'Hit!', crit: 'Critical hit!', miss: 'Miss.', unknown: 'The GM says if it hits.' }
/** How long a miss stays up. */
const MISS_MS = 4000

/** After one of the player's attack rolls: did it hit, and the damage dice right there. */
export function AttackPopup(props: { sheets: SheetsState; onError: (m: string) => void }): JSX.Element | null {
  const [o, setO] = useState<AttackOutcome | null>(null)
  useEffect(() => window.tabletop.table.onAttack(setO), [])
  useEffect(() => {
    if (!o || (o.outcome !== 'miss' && o.damage)) return
    const t = setTimeout(() => setO(null), MISS_MS)
    return () => clearTimeout(t)
  }, [o])
  if (!o) return null
  const roll = (crit: boolean): void => {
    setO(null)
    const a: SheetAction = { type: 'roll', what: { kind: o.kind === 'attack' ? 'damage' : 'spellDamage', id: o.item }, ...(crit ? { crit } : {}) }
    void window.tabletop.sheets.act(o.sheetId, a).then((r) => {
      if (!r.ok) props.onError(r.error ?? 'That did not work.')
    })
  }
  const bonus = o.nat !== null ? o.total - o.nat : null
  return (
    <div className={`attack-popup ${o.outcome}`} role="status" data-testid="attack-popup" data-outcome={o.outcome}>
      <h4>
        {o.name}
        {o.target ? ` at ${o.target.name}` : ''}
      </h4>
      <p>
        <b className="total">{o.total}</b> to hit {bonus !== null && bonus !== 0 && <span className="muted">({o.nat} {bonus < 0 ? '−' : '+'} {Math.abs(bonus)})</span>} <b className="verdict">{OUTCOME[o.outcome]}</b>
      </p>
      <div className="popup-buttons">
        {o.outcome !== 'miss' && o.damage && (
          <button className="primary" onClick={(e) => roll(o.outcome === 'crit' || e.shiftKey)} title="Shift-click: critical hit" data-testid="popup-damage">
            Roll damage {o.outcome === 'crit' ? '(critical)' : o.damage}
          </button>
        )}
        <button onClick={() => setO(null)} data-testid="popup-close">
          {o.outcome !== 'miss' && o.damage ? 'Not now' : 'Close'}
        </button>
      </div>
    </div>
  )
}
