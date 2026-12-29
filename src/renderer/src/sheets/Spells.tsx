import { useMemo, useState } from 'react'
import type { Spell } from '../../../shared/sheet'
import { castOptions } from '../../../shared/sheetOps'
import { Dialog, RollButton, signed } from '../SheetParts'
import { AddForm } from './AddForm'
import { type Ctx, fl } from './context'

export function CastDialog({ c, spell, onClose, onCast }: { c: Ctx; spell: Spell; onClose: () => void; onCast?: () => void }): JSX.Element {
  const options = castOptions(c.sheet, spell)
  const drop = spell.concentration && c.sheet.concentration && c.sheet.concentration.toLowerCase() !== spell.name.toLowerCase() ? c.sheet.concentration : null
  return (
    <Dialog title={`Cast ${spell.name}`} onClose={onClose} testId="cast-dialog">
      {drop && <p className="warn-text">You are concentrating on {drop}. Casting this ends it.</p>}
      <div className="cast-options">
        {options.map((o) => (
          <button
            key={String(o.id)}
            className={o.left === 0 ? 'empty' : ''}
            onClick={() => void c.act({ type: 'cast', spell: spell.id, using: o.id, dropConcentration: !!drop }).then((ok) => {
              if (!ok) return
              onClose()
              onCast?.()
            })}
            data-testid={`cast-${o.id ?? 'none'}`}
          >
            {o.label}
            {Number.isFinite(o.left) ? <span className="muted small"> ({o.left} left)</span> : null}
          </button>
        ))}
      </div>
      <p className="muted small">Nothing is blocked: you can cast with an empty slot, and it just stays at 0.</p>
    </Dialog>
  )
}

export function Spells({ c }: { c: Ctx }): JSX.Element {
  const [casting, setCasting] = useState<Spell | null>(null)
  const [adding, setAdding] = useState(false)
  const [hits, setHits] = useState<string[]>([])
  const byLevel = useMemo(() => {
    const m = new Map<number, Spell[]>()
    for (const sp of c.sheet.spells) m.set(sp.level, [...(m.get(sp.level) ?? []), sp])
    return [...m.entries()].sort((a, b) => a[0] - b[0])
  }, [c.sheet.spells])
  return (
    <div className="spells">
      {byLevel.map(([lv, list]) => (
        <div key={lv} className="spell-level">
          <div className="spell-level-name">{lv === 0 ? 'Cantrips' : `Level ${lv}`}</div>
          {list.map((sp) => (
            <div key={sp.id} className={`spell-row${sp.prepared ? '' : ' unprepared'}${fl(c, `spells:${sp.id}`)}`} data-testid={`spell-${sp.id}`}>
              {sp.level > 0 && (
                <input
                  type="checkbox"
                  title="Prepared"
                  checked={sp.prepared}
                  disabled={!c.sheet.editable}
                  onChange={(e) => void c.act({ type: 'list', list: 'spells', op: 'update', id: sp.id, item: { prepared: e.target.checked } })}
                />
              )}
              <button className="rules-link" onClick={() => c.onRules(sp.name, 'spell')} title="Read the rules text">
                {sp.name}
              </button>
              {sp.concentration && <span className="tag" title="Concentration">C</span>}
              {sp.ritual && <span className="tag" title="Ritual">R</span>}
              <span className="muted small">{[sp.castingTime, sp.range, sp.duration].filter(Boolean).join(' · ')}</span>
              <span className="spacer" />
              {c.sheet.editable && (
                <button className="small" onClick={() => setCasting(sp)} data-testid={`cast-${sp.id}`}>
                  Cast
                </button>
              )}
              {sp.attack && <RollButton sheet={c.sheet} what={{ kind: 'spellAttack', id: sp.id }} label={`${signed(c.sheet.calc[c.sys.spellAttack ?? ''])} attack`} act={c.act} className="small" />}
              {sp.damage && <RollButton sheet={c.sheet} what={{ kind: 'spellDamage', id: sp.id }} label={sp.damage.replace(/\{([^}]*)\}/g, (_m, k: string) => String(c.sheet.calc[k.trim()] ?? k))} act={c.act} damage className="small" />}
              {sp.save && <span className="muted small">{sp.save} save DC {c.sheet.calc[c.sys.spellDc ?? ''] ?? '?'}</span>}
              {c.sheet.editable && (
                <button className="icon tiny remove" title="Remove" onClick={() => window.confirm(`Remove ${sp.name}?`) && void c.act({ type: 'list', list: 'spells', op: 'remove', id: sp.id })}>
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      ))}
      {!c.sheet.spells.length && <div className="muted small">No spells.</div>}
      {c.sheet.editable &&
        (adding ? (
          <AddForm
            fields={['name', 'level']}
            datalist={{ id: 'spell-names', options: hits }}
            onName={(n) => {
              if (n.trim().length < 3) return
              void window.tabletop.rules.search(n, 'spell').then((r) => setHits([...new Set(r.map((h) => h.name))]))
            }}
            onCancel={() => setAdding(false)}
            onAdd={async (v) => {
              const info = await window.tabletop.rules.spell(v.name.trim())
              const item: Record<string, unknown> = info
                ? { ...info, book: undefined, level: v.level?.trim() ? Number(v.level) : info.level }
                : { name: v.name.trim(), level: Number(v.level) || 0 }
              delete item.book
              for (const k of Object.keys(item)) if (item[k] === undefined) delete item[k]
              void c.act({ type: 'list', list: 'spells', op: 'add', item }).then((ok) => ok && setAdding(false))
            }}
          />
        ) : (
          <button className="link-btn" onClick={() => setAdding(true)} data-testid="add-spell">
            + Add a spell
          </button>
        ))}
      {casting && <CastDialog c={c} spell={casting} onClose={() => setCasting(null)} />}
    </div>
  )
}
