import { useEffect, useState } from 'react'
import { MARK_COLORS, MARK_KINDS, MARK_LABELS, type MarkKind, type MarkView, type SavedMark } from '../../shared/mapMarks'
import type { TokenView } from '../../shared/scene'
import type { MarkDraftInfo, MarkOptions } from './markLayer'
import { loadSavedMarks, storeSavedMarks, toSaved } from './markLayer'
import './shapes.css'

/** How to draw each kind, shown under the picker. */
const HINTS: Record<MarkKind, string> = {
  circle: 'Click the centre, drag out the radius.',
  square: 'Drag from one corner to the other.',
  rect: 'Drag from one corner to the opposite one.',
  cone: 'Click where it starts, drag the way it points.',
  line: 'Click where it starts, drag the way it runs.',
  custom: 'Click each corner on the grid. Double-click, Enter or click the first corner to finish.'
}

const SIZE_LABEL: Partial<Record<MarkKind, string>> = { circle: 'Radius', square: 'Side', cone: 'Length', line: 'Length' }

function Feet({ label, value, onChange, testId }: { label: string; value: number | undefined; onChange: (ft: number) => void; testId?: string }): JSX.Element {
  const [text, setText] = useState(String(value ?? ''))
  useEffect(() => setText(String(value ?? '')), [value])
  const commit = (): void => {
    const n = Math.round(Number(text))
    if (Number.isFinite(n) && n >= 1 && n <= 1000) onChange(n)
    else setText(String(value ?? ''))
  }
  return (
    <label className="shape-feet">
      {label}
      <input
        type="number"
        min={5}
        step={5}
        value={text}
        data-testid={testId}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
      ft
    </label>
  )
}

function Swatches({ value, onPick }: { value: string | undefined; onPick: (c: string) => void }): JSX.Element {
  return (
    <div className="shape-swatches">
      {MARK_COLORS.map((c) => (
        <button
          key={c}
          className={`shape-swatch${(value ?? MARK_COLORS[0]).toLowerCase() === c ? ' active' : ''}`}
          style={{ background: c }}
          title={c}
          aria-label={`Colour ${c}`}
          onClick={() => onPick(c)}
        />
      ))}
    </div>
  )
}

/**
 * The Shapes tool's panel: what the next shape will be (kind, colour, name, size), the picked shape's details
 * (rename, recolour, resize, pin to a token, delete, save for later), the player's saved shapes, and clear all.
 */
export function ShapesPanel({
  opts,
  onOpts,
  marks,
  tokens,
  selected,
  draft,
  onError
}: {
  opts: MarkOptions
  onOpts: (o: Partial<MarkOptions>) => void
  marks: MarkView[]
  tokens: TokenView[]
  selected: string | null
  draft: MarkDraftInfo | null
  onError: (m: string) => void
}): JSX.Element {
  const [saved, setSaved] = useState<SavedMark[]>(() => loadSavedMarks())
  const [confirmClear, setConfirmClear] = useState(false)
  const sel = marks.find((m) => m.id === selected) ?? null
  const done = (r: { ok: boolean; error?: string }): void => {
    if (!r.ok && r.error) onError(r.error)
  }
  const update = (patch: Parameters<typeof window.tabletop.marks.update>[1]): void => {
    if (sel) void window.tabletop.marks.update(sel.id, patch).then(done)
  }
  const keep = (list: SavedMark[]): void => {
    setSaved(list)
    storeSavedMarks(list)
  }

  return (
    <div className="ruler-panel shapes-panel" data-testid="shapes-panel" onPointerDown={(e) => e.stopPropagation()}>
      {sel ? (
        <>
          <div className="shapes-head">
            <b>{sel.name || MARK_LABELS[sel.kind]}</b>
            <span className="muted small"> · {sel.by === 'gm' ? "the GM's shape" : 'your shape'}</span>
          </div>
          <label className="shape-name">
            Name
            <input
              key={sel.id}
              defaultValue={sel.name ?? ''}
              maxLength={40}
              placeholder="e.g. Fireball"
              data-testid="shape-name-selected"
              onBlur={(e) => e.target.value !== (sel.name ?? '') && update({ name: e.target.value })}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
          </label>
          <Swatches value={sel.color} onPick={(c) => update({ color: c })} />
          <div className="shape-sizes">
            {SIZE_LABEL[sel.kind] && <Feet label={SIZE_LABEL[sel.kind]!} value={sel.size} onChange={(ft) => update({ size: ft })} testId="shape-size-selected" />}
            {sel.kind === 'line' && <Feet label="Width" value={sel.width ?? 5} onChange={(ft) => update({ width: ft })} />}
            {sel.kind === 'rect' && (
              <>
                <Feet label="Width" value={sel.width ?? sel.size} onChange={(ft) => update({ width: ft })} />
                <Feet label="Height" value={sel.height ?? sel.size} onChange={(ft) => update({ height: ft })} />
              </>
            )}
          </div>
          <label className="shape-name">
            Follows
            <select value={sel.token ?? ''} data-testid="shape-follow" onChange={(e) => update({ token: e.target.value || null, x: sel.at.x, y: sel.at.y })}>
              <option value="">Nobody (stays put)</option>
              {tokens.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          {draft && <div className="small">Inside: {draft.inside.length ? draft.inside.join(', ') : 'nobody'}</div>}
          <div className="ruler-actions">
            <button data-testid="shape-delete" onClick={() => void window.tabletop.marks.remove(sel.id).then(done)} title="Delete">
              Delete
            </button>
            <button
              onClick={() => {
                const s = toSaved(sel)
                keep([s, ...saved.filter((x) => JSON.stringify(x) !== JSON.stringify(s))])
              }}
              title="Keep this shape in My shapes, to put down again in one click"
            >
              Save to my shapes
            </button>
          </div>
          <div className="muted small">Drag it to move. Drag the white knob to turn or size it. Esc to let go.</div>
        </>
      ) : (
        <>
          <div className="shape-kinds">
            {MARK_KINDS.map((k) => (
              <button key={k} className={opts.kind === k && !opts.stamp ? 'active' : ''} data-testid={`shape-kind-${k}`} onClick={() => onOpts({ kind: k, stamp: null })}>
                {MARK_LABELS[k]}
              </button>
            ))}
          </div>
          <Swatches value={opts.color} onPick={(c) => onOpts({ color: c })} />
          <div className="shape-sizes">
            <label className="shape-name">
              Name
              <input value={opts.name} maxLength={40} placeholder="optional" data-testid="shape-name" onChange={(e) => onOpts({ name: e.target.value })} />
            </label>
            {SIZE_LABEL[opts.kind] && <Feet label={SIZE_LABEL[opts.kind]!} value={opts.size} onChange={(ft) => onOpts({ size: ft })} testId="shape-size" />}
            {opts.kind === 'line' && <Feet label="Width" value={opts.width} onChange={(ft) => onOpts({ width: ft })} />}
            {opts.kind === 'rect' && (
              <>
                <Feet label="Width" value={opts.width} onChange={(ft) => onOpts({ width: ft })} />
                <Feet label="Height" value={opts.height} onChange={(ft) => onOpts({ height: ft })} />
              </>
            )}
          </div>
          <div className="muted small">
            {opts.stamp ? `Click the map to put down ${opts.stamp.name || MARK_LABELS[opts.stamp.kind]}. Esc to stop.` : HINTS[opts.kind]}
            {!opts.stamp && opts.kind !== 'custom' && ' A plain click uses the size above.'} Right-drag pans the map.
          </div>
          {draft && (
            <div className="small" data-testid="shape-draft">
              <b>{draft.text}</b> · Inside: {draft.inside.length ? draft.inside.join(', ') : 'nobody'}
            </div>
          )}
        </>
      )}
      {saved.length > 0 && (
        <div className="shape-saved">
          <span className="muted small">My shapes:</span>
          {saved.map((s, i) => (
            <span key={i} className={`shape-chip${opts.stamp === s ? ' active' : ''}`}>
              <button onClick={() => onOpts({ stamp: opts.stamp === s ? null : s, kind: s.kind })} title="Click, then click the map to put it down">
                {s.name || MARK_LABELS[s.kind]}
              </button>
              <button className="shape-chip-x" aria-label="Forget this shape" onClick={() => keep(saved.filter((_, j) => j !== i))}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      {marks.length > 0 && (
        <div className="ruler-actions">
          {confirmClear ? (
            <>
              <span className="small">Remove all {marks.length} shapes?</span>
              <button
                data-testid="shapes-clear-yes"
                onClick={() => {
                  setConfirmClear(false)
                  void window.tabletop.marks.clear().then(done)
                }}
              >
                Yes, clear
              </button>
              <button onClick={() => setConfirmClear(false)}>Keep them</button>
            </>
          ) : (
            <button data-testid="shapes-clear" onClick={() => setConfirmClear(true)}>
              Clear shapes ({marks.length})
            </button>
          )}
        </div>
      )}
    </div>
  )
}
