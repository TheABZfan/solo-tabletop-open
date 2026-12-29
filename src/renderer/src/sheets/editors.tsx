import { RANK_LETTERS, RANK_NAMES } from '../../../shared/gameSystems'
import { useState } from 'react'
import { fillFromView, type LayoutItem, type SystemSheet } from '../../../shared/sheet'
import { NumberEdit, Pips, RollButton, TextEdit, signed } from '../SheetParts'
import { type Ctx, fl } from './context'

/** A worked-out number: shown (and rolled when it has a roll), typed over with the pencil, and reset. */
export function CalcValue({ c, k, roll, part, testId }: { c: Ctx; k: string; roll?: string; part?: 'main' | 'sub' | 'third'; testId?: string }): JSX.Element {
  const [edit, setEdit] = useState(false)
  const v = c.sheet.calc[k]
  const over = c.sheet.overridden.includes(k)
  const isComputed = !!c.sys.computed[k]
  const shown = isComputed || c.sys.fields[k]?.type === 'number' ? signedIfMod(k, v, c.sys) : String(v)
  return (
    <span className={`calc${over ? ' overridden' : ''}${fl(c, `value:${k}`)}`} data-key={k}>
      {edit ? (
        <NumberEdit
          value={v}
          onCommit={(n) => {
            setEdit(false)
            void c.act({ type: 'override', key: k, value: n })
          }}
        />
      ) : roll ? (
        <RollButton sheet={c.sheet} what={{ kind: 'item', key: k, part: part ?? 'main' }} label={shown} act={c.act} testId={testId} />
      ) : (
        <span className="calc-value" data-testid={testId}>
          {shown}
        </span>
      )}
      {over && <span className="over-dot" title="Typed by hand. Reset brings back the worked-out number." />}
      {c.sheet.editable && isComputed && !edit && (
        <span className="calc-tools">
          <button className="icon tiny" title="Type your own number" onClick={() => setEdit(true)}>
            ✎
          </button>
          {over && (
            <button className="icon tiny" title="Back to the worked-out number" onClick={() => void c.act({ type: 'override', key: k, value: null })}>
              ↺
            </button>
          )}
        </span>
      )}
    </span>
  )
}

function signedIfMod(k: string, v: number, sys: SystemSheet): string {
  if (!sys.computed[k]) return String(v)
  return /(_mod|_save|^skill_|^initiative$|^prof$|_attack$)/.test(k) ? signed(v) : String(v)
}

/** Any field: number, text, choice, yes/no, proficiency, pips. */
export function FieldEditor({ c, it }: { c: Ctx; it: LayoutItem }): JSX.Element {
  const box = <PlainField c={c} it={it} />
  return c.sheet.eidolon?.typed?.[it.key] === undefined ? (
    box
  ) : (
    <span className="calc overridden">
      {box}
      <TypedReset c={c} k={`values.${it.key}`} />
    </span>
  )
}

/** A number of an Eidolon typed over the one its rules give: the way back. */
export function TypedReset({ c, k }: { c: Ctx; k: string }): JSX.Element | null {
  if (!c.sheet.editable) return null
  return (
    <button className="icon tiny" title="Typed by hand. Back to the number its rules give" onClick={() => void c.act({ type: 'set', key: k, value: null })} data-testid={`typed-reset-${k}`}>
      ↺
    </button>
  )
}

function PlainField({ c, it }: { c: Ctx; it: LayoutItem }): JSX.Element {
  const def = c.sys.fields[it.key]
  if (!def) return <CalcValue c={c} k={it.key} roll={it.roll} testId={`sheet-value-${it.key}`} />
  const raw = c.sheet.values[it.key] ?? def.default
  const set = (value: number | string | boolean | null): void => void c.act({ type: 'set', key: `values.${it.key}`, value })
  const ro = !c.sheet.editable
  switch (def.type) {
    case 'number':
      return <NumberEdit value={Number(raw ?? 0)} onCommit={set} disabled={ro} testId={`sheet-value-${it.key}`} />
    case 'text':
      if (String(raw ?? '').includes('{')) {
        // Numbers in braces follow the sheet: shown worked out, edited as written.
        const shown = fillFromView(String(raw), c.sheet.calc)
        return ro ? (
          <span data-testid={`sheet-value-${it.key}`}>{shown}</span>
        ) : (
          <span className="field-live">
            <TextEdit value={String(raw ?? '')} onCommit={set} testId={`sheet-value-${it.key}`} />
            <span className="muted small">{shown}</span>
          </span>
        )
      }
      return <TextEdit value={String(raw ?? '')} onCommit={set} disabled={ro} testId={`sheet-value-${it.key}`} />
    case 'bool':
      return <input type="checkbox" checked={!!raw} disabled={ro} onChange={(e) => set(e.target.checked)} data-testid={`sheet-value-${it.key}`} />
    case 'choice':
      return (
        <select value={String(raw ?? '')} disabled={ro} onChange={(e) => set(e.target.value)} data-testid={`sheet-value-${it.key}`}>
          {(def.options ?? []).map((o) => (
            <option key={o} value={o}>
              {c.sys.fields[o]?.label ?? o}
            </option>
          ))}
        </select>
      )
    case 'pips':
      return <Pips value={Number(raw ?? 0)} max={def.max ?? 3} onSet={ro ? undefined : set} label={def.label} testId={`sheet-value-${it.key}`} />
    case 'prof':
    case 'rank':
      return <ProfToggle c={c} k={it.key} />
    case 'counter': {
      const n = Math.max(0, Number(raw ?? 0) || 0)
      return (
        <span className="counter" data-testid={`sheet-value-${it.key}`} data-value={n}>
          {!ro && (
            <button className="small" title="Use one" disabled={n === 0} onClick={() => set(n - 1)} data-testid={`counter-${it.key}-less`}>
              −
            </button>
          )}
          <NumberEdit value={n} disabled={ro} min={0} onCommit={set} />
          {!ro && (
            <button className="small" title="Gain one" onClick={() => set(n + 1)} data-testid={`counter-${it.key}-more`}>
              +
            </button>
          )}
        </span>
      )
    }
  }
}

const PROF_NEXT: Record<number, number> = { 0: 1, 1: 2, 2: 0, 0.5: 1 }

const PROF_TITLE: Record<number, string> = { 0: 'Not proficient', 0.5: 'Half proficient', 1: 'Proficient', 2: 'Expertise' }

export function ProfToggle({ c, k }: { c: Ctx; k: string }): JSX.Element {
  const v = Number(c.sheet.values[k] ?? c.sys.fields[k]?.default ?? 0)
  if (c.sys.fields[k]?.type === 'rank') return <RankToggle c={c} k={k} v={v} />
  return (
    <button
      className={`prof p${String(v).replace('.', '_')}${fl(c, `value:${k}`)}`}
      disabled={!c.sheet.editable}
      title={`${PROF_TITLE[v] ?? v}${c.sheet.editable ? ' (click to change)' : ''}`}
      onClick={() => void c.act({ type: 'set', key: `values.${k}`, value: PROF_NEXT[v] ?? 0 })}
      data-testid={`prof-${k}`}
    />
  )
}

/** PF2e proficiency rank: a letter badge (U, T, E, M, L); a click steps it up, a right-click steps it down. */
function RankToggle({ c, k, v }: { c: Ctx; k: string; v: number }): JSX.Element {
  const r = Math.max(0, Math.min(4, Math.round(v)))
  const set = (n: number): void => void c.act({ type: 'set', key: `values.${k}`, value: (n + 5) % 5 })
  return (
    <button
      className={`rank r${r}${fl(c, `value:${k}`)}`}
      disabled={!c.sheet.editable}
      title={`${RANK_NAMES[r]}${c.sheet.editable ? ' (click: up a rank, right-click: down)' : ''}`}
      onClick={() => set(r + 1)}
      onContextMenu={(e) => {
        e.preventDefault()
        if (c.sheet.editable) set(r - 1)
      }}
      data-testid={`rank-${k}`}
      data-value={r}
    >
      {RANK_LETTERS[r]}
    </button>
  )
}
