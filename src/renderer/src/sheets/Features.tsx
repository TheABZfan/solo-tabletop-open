import { COMMON_BEASTS } from '../../../shared/wildShape'
import { useState } from 'react'
import { fillFromView, type Section } from '../../../shared/sheet'
import { Markdown } from '../Markdown'
import { AddForm } from './AddForm'
import { ResourceRow } from './Resources'
import { type Ctx, fl } from './context'
import { featurePlays } from '../../../shared/featureOptions'
import { requestAim, requestChoice } from '../aim'

/**
 * the player plays a class feature on the map (Action Surge, Rage, Wild Shape): pick the option when it has several
 * (a maneuver, a Brutal Strike), the element when it takes one, then the target or square.
 */
export async function playFeature(c: Ctx, f: { name: string; text?: string }): Promise<void> {
  const plays = featurePlays(f).filter((e) => !e.attack)
  if (!plays.length) return
  const name = plays.length === 1 ? plays[0].name : await requestChoice(f.name, plays.map((e) => e.name), 'pick one')
  const e = plays.find((x) => x.name === name)
  if (!e) return
  // Wild Shape: which beast (the token wears its sprite).
  const beast = e.look?.look === 'wildshape' ? await requestChoice(e.name, [...COMMON_BEASTS], 'pick the beast') : undefined
  if (e.look?.look === 'wildshape' && !beast) return
  const element = beast ? `beast:${beast}` : e.elements ? await requestChoice(e.name, e.elements) : undefined
  if (e.elements && !element) return
  const target = e.aim === 'self' ? 'self' : await requestAim(e.teleport || e.aim === 'point' ? `${e.name}: pick the square` : e.name)
  if (!target) return
  const r = await window.tabletop.table.effect(c.sheet.id, e.name, target, element ?? undefined)
  if (!r.ok && r.error) c.onError(r.error)
}

export function Features({ c, s }: { c: Ctx; s: Section }): JSX.Element {
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<Set<string>>(new Set())
  const list = c.sheet.features.filter((f) => !s.featureKinds || s.featureKinds.includes(f.kind ?? ''))
  // The player's own 5e character (and their Eidolon): features with an animation get a ▶ to play it on the map.
  const playable = c.sheet.editable && c.sys.family === 'dnd5e'
  return (
    <div className="features">
      {list.map((f) => {
        const uses = f.uses ? c.sheet.resources.find((r) => r.id === f.uses || r.name.toLowerCase() === f.uses!.toLowerCase()) : undefined
        const isOpen = open.has(f.id) || c.sheet.layoutName !== 'character'
        return (
          <div key={f.id} className={`feature${fl(c, `features:${f.id}`)}`}>
            <div className="feature-head">
              <button className="feature-toggle" onClick={() => setOpen((o) => new Set(o.has(f.id) ? [...o].filter((x) => x !== f.id) : [...o, f.id]))}>
                {isOpen ? '▾' : '▸'}
              </button>
              <button className="rules-link" onClick={() => c.onRules(f.name)}>
                {f.name}
              </button>
              {playable && featurePlays(f).some((e) => !e.attack) && (
                <button className="icon tiny feature-play" title={`Play ${f.name} on the map`} onClick={() => void playFeature(c, f)} data-testid={`feature-play-${f.id}`}>
                  ▶
                </button>
              )}
              {f.source && <span className="muted small">{f.source}</span>}
              {f.kind && f.kind !== 'trait' && <span className="tag">{f.kind}</span>}
              {c.sheet.editable && !f.auto && (
                <button className="icon tiny remove" title="Remove" onClick={() => window.confirm(`Remove ${f.name}?`) && void c.act({ type: 'list', list: 'features', op: 'remove', id: f.id })}>
                  ×
                </button>
              )}
            </div>
            {uses && <ResourceRow c={c} r={uses} compact />}
            {isOpen && f.text && <Markdown source={fillFromView(f.text, c.sheet.calc)} className="feature-text" />}
          </div>
        )
      })}
      {!list.length && <div className="muted small">None.</div>}
      {c.sheet.editable &&
        (adding ? (
          <AddForm
            fields={['name', 'text']}
            onCancel={() => setAdding(false)}
            onAdd={(v) => void c.act({ type: 'list', list: 'features', op: 'add', item: { name: v.name.trim(), ...(v.text?.trim() ? { text: v.text.trim() } : {}) } }).then((ok) => ok && setAdding(false))}
          />
        ) : (
          <button className="link-btn" onClick={() => setAdding(true)}>
            + Add a feature
          </button>
        ))}
    </div>
  )
}
