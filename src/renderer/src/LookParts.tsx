import { useState } from 'react'
import { BORDER_STYLES, GLYPHS, GLYPH_NAMES, buildSvg, type SvgArt } from '../../shared/tokenArt'
import { RANKS, RANK_LABELS, type Rank } from '../../shared/emblems'
import './looks.css'

/** Pieces shared by the token look picker and the Company colours window. */

export const svgUrl = (a: SvgArt): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(buildSvg(a))}`

/** A symbol on its own, small, for the picture grid. */
function symbolUrl(name: string): string {
  const parts = GLYPHS[name] ?? []
  let body = ''
  for (const p of parts) {
    if (p.mode === 'stroke') body += `<path d="${p.d}" fill="none" stroke="#2c2014" stroke-width="${p.width ?? 5}" stroke-linecap="round" stroke-linejoin="round"/>`
    else body += `<path d="${p.d}" fill="#2c2014" fill-rule="${p.rule ?? 'evenodd'}"/>`
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`)}`
}

/** Symbols as pictures to click, not a list of names. */
export function SymbolGrid(props: { value?: string; onPick: (name: string | undefined) => void; allowNone?: boolean; taken?: Record<string, string>; testId?: string }): JSX.Element {
  return (
    <div className="symbol-grid" data-testid={props.testId}>
      {props.allowNone && (
        <button type="button" className={`symbol-pick ${!props.value ? 'on' : ''}`} title="No symbol" onClick={() => props.onPick(undefined)}>
          <span className="symbol-none">∅</span>
        </button>
      )}
      {GLYPH_NAMES.map((g) => (
        <button
          type="button"
          key={g}
          className={`symbol-pick ${props.value === g ? 'on' : ''} ${props.taken?.[g] ? 'taken' : ''}`}
          title={props.taken?.[g] ? `${g} (${props.taken[g]})` : g}
          data-glyph={g}
          onClick={() => props.onPick(g)}
        >
          <img src={symbolUrl(g)} alt={g} width={26} height={26} />
        </button>
      ))}
    </div>
  )
}

/** A symbol button that opens the grid underneath when clicked. */
export function SymbolChooser(props: { label: string; value?: string; onPick: (name: string | undefined) => void; allowNone?: boolean; taken?: Record<string, string>; testId?: string }): JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <div className="symbol-chooser">
      <button type="button" className="symbol-current" onClick={() => setOpen((o) => !o)} data-testid={props.testId}>
        {props.value ? <img src={symbolUrl(props.value)} alt="" width={22} height={22} /> : <span className="symbol-none">∅</span>}
        <span>
          {props.label}: {props.value ?? '(none)'}
        </span>
        <span className="muted">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <SymbolGrid
          value={props.value}
          allowNone={props.allowNone}
          taken={props.taken}
          onPick={(g) => {
            props.onPick(g)
            setOpen(false)
          }}
        />
      )}
    </div>
  )
}

export function RimStyleSelect(props: { value?: SvgArt['borderStyle']; onChange: (v: NonNullable<SvgArt['borderStyle']>) => void; testId?: string }): JSX.Element {
  return (
    <select value={props.value ?? 'single'} onChange={(e) => props.onChange(e.target.value as NonNullable<SvgArt['borderStyle']>)} data-testid={props.testId}>
      {BORDER_STYLES.map((s) => (
        <option key={s} value={s}>
          {s}
        </option>
      ))}
    </select>
  )
}

export function RankSelect(props: { value?: Rank; onChange: (v: Rank) => void; testId?: string }): JSX.Element {
  return (
    <select value={props.value ?? 'none'} onChange={(e) => props.onChange(e.target.value as Rank)} data-testid={props.testId}>
      {RANKS.map((r) => (
        <option key={r} value={r}>
          {RANK_LABELS[r]}
        </option>
      ))}
    </select>
  )
}

/** Rim colours with names, then any colour. */
export const RIM_PRESETS: [string, string][] = [
  ['Gold', '#d9a93a'],
  ['Silver', '#c0c4cc'],
  ['Iron', '#5e6268'],
  ['Copper', '#b87333'],
  ['Bone', '#e3d8bf'],
  ['Blood', '#8e1f1f']
]

export function ColourField(props: { value: string; onChange: (v: string) => void; presets?: [string, string][]; testId?: string }): JSX.Element {
  return (
    <span className="colour-field">
      <input type="color" value={/^#[0-9a-f]{6}$/i.test(props.value) ? props.value : '#d9a93a'} onChange={(e) => props.onChange(e.target.value)} data-testid={props.testId} />
      {props.presets?.map(([name, hex]) => (
        <button type="button" key={hex} className="colour-dot" title={name} style={{ background: hex }} onClick={() => props.onChange(hex)} />
      ))}
    </span>
  )
}
