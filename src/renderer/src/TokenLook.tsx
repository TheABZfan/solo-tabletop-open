import { useEffect, useMemo, useState } from 'react'
import { PATTERNS, SIDE_COLORS, TOKEN_SHAPES, type ArtRecipe, type SvgArt } from '../../shared/tokenArt'
import type { TokenView } from '../../shared/scene'
import type { ActionResult } from '../../shared/ipc'
import { artPng } from './tokenTextures'
import { Dialog } from './SheetParts'
import { ColourField, RIM_PRESETS, RankSelect, RimStyleSelect, SymbolChooser, svgUrl } from './LookParts'
import { CompanyDialog } from './CompanyDialog'

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

/** Pictures already drawn, by recipe, so a page full of people opens at once the second time. */
const drawn = new Map<string, Promise<string | null>>()

/** A small preview of any picture (pixel art and sprites are drawn to a PNG first); `fallback` shows if it can't be drawn. */
export function ArtThumb({ art, fallback }: { art: ArtRecipe; fallback?: JSX.Element }): JSX.Element {
  const [src, setSrc] = useState<string | null | undefined>(art.kind === 'svg' ? svgUrl(art) : undefined)
  const key = JSON.stringify(art)
  useEffect(() => {
    if (art.kind === 'svg') return setSrc(svgUrl(art))
    let live = true
    if (drawn.size > 400) drawn.clear()
    if (!drawn.has(key)) drawn.set(key, artPng(art))
    void drawn.get(key)!.then((url) => live && setSrc(url))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  if (src) return <img src={src} alt="" width={56} height={56} style={{ imageRendering: art.kind === 'pixel' ? 'pixelated' : 'auto' }} />
  return src === null && fallback ? fallback : <span className="muted small">…</span>
}

type LookChoice = { recipe?: unknown; art?: string | null }

/** The player dresses their own token (from the map). */
export function TokenLook(props: { token: TokenView; art: Record<string, ArtRecipe>; onClose: () => void; onError: (m: string) => void }): JSX.Element {
  return (
    <LookDialog
      name={props.token.name}
      currentId={props.token.art}
      current={props.token.art ? props.art[props.token.art] : undefined}
      art={props.art}
      onSave={(choice) => window.tabletop.table.tokenArt(props.token.id, choice)}
      onClose={props.onClose}
      onError={props.onError}
    />
  )
}

/**
 * The token look picker: shape, colours, symbol or initials, or a picture already on the map.
 * Used for the player's token on the map and for their character's and companions' sheets.
 */
export function LookDialog(props: {
  name: string
  currentId?: string
  current?: ArtRecipe
  /** The disc look to start from while the current look is a sprite (the one kept from before). */
  disc?: SvgArt
  art: Record<string, ArtRecipe>
  onSave: (choice: LookChoice) => Promise<ActionResult>
  onClose: () => void
  onError: (m: string) => void
}): JSX.Element {
  const current = props.current
  const [a, setA] = useState<SvgArt>(() =>
    current?.kind === 'svg'
      ? { ...current, side: 'party' }
      : props.disc
        ? { ...props.disc, side: 'party' }
        : { kind: 'svg', shape: 'circle', color: '#2f5f9e', accent: '#d9a93a', pattern: 'ring', glyph: 'bow', initials: initialsOf(props.name), side: 'party' }
  )
  const set = (patch: Partial<SvgArt>): void => setA((x) => ({ ...x, ...patch }))
  const [companies, setCompanies] = useState(false)
  const gallery = useMemo(() => Object.entries(props.art).filter(([id]) => id !== props.currentId && !id.includes('~')), [props.art, props.currentId])
  const save = async (choice: LookChoice): Promise<void> => {
    const r = await props.onSave(choice)
    if (!r.ok) props.onError(r.error ?? 'That did not work.')
    else props.onClose()
  }
  return (
    <Dialog title={`${props.name}'s look`} onClose={props.onClose} testId="token-look" wide>
        {current && current.kind !== 'svg' && (
          <div className="token-look-now" data-testid="token-look-now">
            <ArtThumb art={current} />
            <span className="muted small">
              {current.kind === 'creature' ? 'Wearing a sprite the GM drew. ' : 'Wearing a picture. '}
              {props.disc ? 'The disc below is the look from before: "Use this look" switches back to it.' : 'Make a disc look below to switch back.'}
            </span>
          </div>
        )}
        <div className="token-look-body">
          <img className="token-look-preview" src={svgUrl(a)} alt="Preview" width={120} height={120} data-testid="token-look-preview" />
          <div className="token-look-fields">
            <label>
              Shape
              <select value={a.shape} onChange={(e) => set({ shape: e.target.value as SvgArt['shape'] })} data-testid="look-shape">
                {TOKEN_SHAPES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Colour
              <input type="color" value={/^#/.test(a.color) ? a.color : '#2f5f9e'} onChange={(e) => set({ color: e.target.value })} data-testid="look-color" />
            </label>
            <label>
              Pattern
              <select value={a.pattern} onChange={(e) => set({ pattern: e.target.value as SvgArt['pattern'] })}>
                {PATTERNS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Pattern colour
              <input type="color" value={a.accent && /^#/.test(a.accent) ? a.accent : '#d9a93a'} onChange={(e) => set({ accent: e.target.value })} />
            </label>
            <label>
              Rim colour
              <ColourField value={a.borderColor ?? SIDE_COLORS.party} onChange={(v) => set({ borderColor: v })} presets={RIM_PRESETS} testId="look-rim" />
            </label>
            <label>
              Rim
              <RimStyleSelect value={a.borderStyle} onChange={(v) => set({ borderStyle: v })} testId="look-rim-style" />
            </label>
            <label>
              Symbol colour
              <span className="colour-field">
                <input type="color" value={a.glyphColor && /^#/.test(a.glyphColor) ? a.glyphColor : '#f6efe0'} onChange={(e) => set({ glyphColor: e.target.value })} data-testid="look-glyph-color" />
                {a.glyphColor && (
                  <button type="button" className="link-button small" onClick={() => set({ glyphColor: undefined })}>
                    automatic
                  </button>
                )}
              </span>
            </label>
            <label>
              Initials
              <input value={a.initials ?? ''} maxLength={3} onChange={(e) => set({ initials: e.target.value.replace(/[^\p{L}\p{N}]/gu, '') || undefined })} data-testid="look-initials" />
            </label>
            <label>
              Rank mark
              <RankSelect value={a.rank} onChange={(v) => set({ rank: v === 'none' ? undefined : v })} testId="look-rank" />
            </label>
            <div className="look-wide">
              <SymbolChooser label="Symbol" value={a.glyph} allowNone onPick={(g) => set({ glyph: g })} testId="look-glyph" />
            </div>
            <div className="look-wide">
              <SymbolChooser label="Corner badge" value={a.badge} allowNone onPick={(g) => set({ badge: g })} testId="look-badge" />
            </div>
          </div>
        </div>
        {gallery.length > 0 && (
          <>
            <div className="muted small">Or use a picture from the map:</div>
            <div className="token-gallery">
              {gallery.map(([id, art]) => (
                <button key={id} className="gallery-pick" title={id} onClick={() => void save({ art: id })}>
                  <ArtThumb art={art} />
                </button>
              ))}
            </div>
          </>
        )}
        <div className="dialog-actions">
          <button className="primary" onClick={() => void save({ recipe: a })} data-testid="look-save">
            Use this look
          </button>
          {props.currentId && <button onClick={() => void save({ art: null })}>Plain disc</button>}
          <button onClick={() => setCompanies(true)} title="One look for a whole company, a symbol for each squad" data-testid="open-companies">
            Company colours…
          </button>
          <button onClick={props.onClose}>Cancel</button>
        </div>
        {companies && <CompanyDialog onClose={() => setCompanies(false)} onError={props.onError} />}
    </Dialog>
  )
}
