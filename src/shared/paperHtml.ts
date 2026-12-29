import { escapeHtml, grain, inkColor, inkFilter, INKS, lettersMove, penCss, penFont, writeLines, type HandStyle, type Ink, type Pen } from './handwriting'
import { handOf, wearOf, type HandoutView, type PaperStock } from './handouts'
import { drawStrokes, seeded, type Drawing } from './penStrokes'

/**
 * A letter or paper as HTML: the sheet itself (its fibres, torn edge, folds and stains), the writing, the drawings and
 * what somebody added later. The window shows it, and draws it to a picture for the GM. Every word the GM wrote is escaped here.
 */

export const paragraphs = (text: string): string[] => text.replace(/\r/g, '').split(/\n\s*\n/).filter((p) => p.trim())

/** A paper nobody's pen was given for looks as it did before pens existed. */
const FIRST_PEN: Pen = { style: 'clerk', shake: 0.2 }

export function penOf(h: HandoutView): Pen | null {
  return handOf(h) === 'handwriting' ? (h.pen ?? FIRST_PEN) : null
}

/** The styles a paper needs, so its fonts can be loaded before it is drawn to a picture. */
export function stylesOn(h: HandoutView): HandStyle[] {
  const main = penOf(h)
  return [...new Set([...(main ? [main.style] : []), ...(h.notes ?? []).map((n) => n.pen?.style ?? FIRST_PEN.style)])]
}

const STOCK: Record<PaperStock, { tone: string; fibre: string; rough: number }> = {
  rag: { tone: '#f1e4c3', fibre: '.012 .035', rough: 11 },
  parchment: { tone: '#ead29a', fibre: '.006 .035', rough: 12 },
  cheap: { tone: '#d9c39a', fibre: '.03 .035', rough: 17 },
  fine: { tone: '#f8f2e2', fibre: '.008 .035', rough: 5 }
}

function sheet(h: HandoutView, id: string, seed: number): string {
  const s = STOCK[h.stock ?? (h.kind === 'note' || h.kind === 'poster' ? 'cheap' : h.kind === 'contract' ? 'parchment' : 'rag')]
  const wear = wearOf(h)
  const has = (w: (typeof wear)[number]): boolean => wear.includes(w)
  const r = seeded(`sheet ${id}`)
  const rough = `filter="url(#${id}-r)"`
  const on: string[] = []
  if (has('folded') || has('creased'))
    for (const y of [33, 66]) on.push(`<rect y="${y}%" width="100%" height="1.6" fill="#5a3a12" opacity=".4"/><rect y="${y}%" width="100%" height="16" fill="url(#${id}-f)"/>`)
  if (has('creased'))
    for (let i = 0; i < 4; i++) on.push(`<line ${rough} x1="${Math.floor(r() * 100)}%" y1="${Math.floor(r() * 100)}%" x2="${Math.floor(r() * 100)}%" y2="${Math.floor(r() * 100)}%" stroke="#5a3a12" stroke-width="1.6" opacity=".28"/>`)
  if (has('stained')) {
    const [x, y] = [68 + r() * 18, r() < 0.5 ? 12 + r() * 8 : 80 + r() * 8]
    on.push(`<g ${rough} fill="none" stroke="#7a4a18"><circle cx="${x}%" cy="${y}%" r="62" stroke-width="5" opacity=".34"/><circle cx="${x}%" cy="${y}%" r="57" stroke-width="10" opacity=".1"/></g>`)
  }
  if (has('damp')) on.push(`<ellipse ${rough} cx="8%" cy="97%" rx="190" ry="110" fill="#8a5a22" opacity=".2" stroke="#6a3f12" stroke-width="5"/>`)
  if (has('bloody'))
    on.push(`<g ${rough} fill="#6d0f0b"><ellipse cx="89%" cy="90%" rx="66" ry="44" opacity=".72"/><circle cx="72%" cy="95%" r="11" opacity=".75"/><circle cx="70%" cy="84%" r="5" opacity=".8"/><circle cx="94%" cy="74%" r="7" opacity=".7"/></g>`)
  if (has('burnt')) on.push(`<g ${rough}><circle cx="100%" cy="100%" r="135" fill="#5b3312" opacity=".5"/><circle cx="100%" cy="100%" r="92" fill="#2a1408" opacity=".85"/><circle cx="0" cy="0" r="52" fill="#5b3312" opacity=".6"/></g>`)
  // A torn sheet has lost its bottom edge.
  const edge = has('torn') ? Array.from({ length: 24 }, (_, i) => `${(99 - (i * 98) / 23).toFixed(1)}% calc(100% - ${(6 + r() * 26).toFixed(0)}px)`).join(',') : '99% 99%,1% 99%'
  return (
    `<svg class="sheet" width="100%" height="100%" aria-hidden="true"><defs>` +
    `<filter id="${id}-s" x="-4%" y="-4%" width="108%" height="108%"><feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="4" seed="${seed + 2}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${s.rough}" result="sh"/>` +
    `<feTurbulence type="fractalNoise" baseFrequency="${s.fibre}" numOctaves="5" seed="${seed + 20}" result="g"/><feDiffuseLighting in="g" surfaceScale="1.7" lighting-color="#fff" result="l"><feDistantLight azimuth="60" elevation="62"/></feDiffuseLighting>` +
    `<feComposite in="l" in2="sh" operator="arithmetic" k1="1.12" k2="0" k3="0" k4="0" result="lit"/><feComposite in="lit" in2="sh" operator="in"/></filter>` +
    `<filter id="${id}-r" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="3" seed="${seed + 5}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="22"/></filter>` +
    `<linearGradient id="${id}-f" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<radialGradient id="${id}-e" r=".75"><stop offset=".6" stop-color="#7a4c14" stop-opacity="0"/><stop offset="1" stop-color="#6a3c0c" stop-opacity=".42"/></radialGradient></defs>` +
    `<g filter="url(#${id}-s)"><g style="clip-path:polygon(1% 1%,99% 1%,${edge}) view-box"><rect width="100%" height="100%" fill="${s.tone}"/><rect width="100%" height="100%" fill="url(#${id}-e)"/>${on.join('')}</g></g></svg>`
  )
}

function drawing(d: Drawing, h: HandoutView, id: string, i: number): string {
  const pen = penOf(h)
  const spot = d.where ?? 'bottom'
  const ink = d.ink && d.ink in INKS ? (d.ink as Ink) : pen?.ink
  const color = inkColor({ ink: ink ?? (pen ? 'brown' : 'black') })
  const width = d.width ?? (spot === 'left' || spot === 'right' ? 48 : 84)
  const place = spot === 'over' ? `left:${d.at?.[0] ?? 8}%;top:${d.at?.[1] ?? 8}%;` : ''
  const words = d.strokes.filter((s) => s.say).map((s) => s.say)
  const font = pen ? `'${penFont(pen.style)}','Letter hand',Georgia,serif` : `'Old print',Georgia,serif`
  return (
    `<svg class="drawn at-${spot}" data-testid="paper-drawing" role="img" aria-label="${escapeHtml(words.length ? `A drawing: ${words.join(', ')}` : 'A drawing')}" viewBox="0 0 100 ${d.high}" style="${place}width:${width}%;fill:${color};font-family:${font}">` +
    `<defs><filter id="${id}-d${i}" x="-5%" y="-5%" width="110%" height="110%">${grain('SourceGraphic', ink === 'pencil' || ink === 'charcoal' ? 2.2 : 1.4, i + 3)}</filter></defs>` +
    `<g filter="url(#${id}-d${i})">${drawStrokes(d, `${h.id} ${i}`, escapeHtml)}</g></svg>`
  )
}

/** Everything inside the paper's own box. `name` keeps the ids of two papers on one screen apart. */
export function paperHtml(h: HandoutView, name = 'paper'): string {
  const id = `${name}-${h.id}`.replace(/[^a-z0-9-]/gi, '')
  const seed = Math.floor(seeded(h.id)() * 900) + 1
  const pen = penOf(h)
  const plainPrint = handOf(h) === 'plain'
  const move = lettersMove(h.text)
  const lean = seeded(`${h.id} lean`)
  const block = (cls: string, words: string, p: Pen | null, key: string, filter: string): string => {
    const turn = p ? ((lean() - 0.5) * (p.shake ?? 0.3) * 1.4 - (p.climb ?? 0)).toFixed(2) : null
    const style = [filter && `filter:url(#${filter})`, turn && `transform:rotate(${turn}deg)`].filter(Boolean).join(';')
    return `<p class="${cls}" style="${style}">${writeLines(words.split('\n'), p, key, move)}</p>`
  }
  const ink = plainPrint ? '' : `${id}-i`
  const drawn = (spot: Drawing['where']): string => (h.drawings ?? []).map((d, i) => ((d.where ?? 'bottom') === spot ? drawing(d, h, id, i) : '')).join('')
  const notes = (spot: 'top' | 'side' | 'bottom'): string =>
    (h.notes ?? [])
      .map((n, i) => {
        if ((n.where ?? 'bottom') !== spot) return ''
        const p = n.pen ?? FIRST_PEN
        return `<div class="added at-${spot}" data-testid="paper-note" style="${penCss(p)}">${paragraphs(n.text).map((t, k) => block('', t, p, `${h.id} note ${i} ${k}`, `${id}-n${i}`)).join('')}</div>`
      })
      .join('')
  const filters = (ink ? inkFilter(ink, pen, seed) : '') + (h.notes ?? []).map((n, i) => inkFilter(`${id}-n${i}`, n.pen ?? FIRST_PEN, seed + 77 + i)).join('')
  const seal = h.seal ? `<span class="seal ${h.seal.color ?? 'red'}" aria-hidden="true">${escapeHtml(h.seal.mark ?? '')}</span>` : ''
  return (
    sheet(h, id, seed) +
    `<svg class="defs" width="0" height="0" aria-hidden="true"><defs>${filters}</defs></svg>` +
    `<div class="written"${pen ? ` style="${penCss(pen)}"` : ''}>` +
    (h.heading ? block('head', h.heading, pen, `${h.id} head`, ink) : '') +
    notes('top') +
    drawn('top') +
    notes('side') +
    drawn('left') +
    drawn('right') +
    paragraphs(h.text).map((p, i) => block('', p, pen, `${h.id} ${i}`, ink)).join('') +
    // A signature is a habit: the same person's looks the same on every paper.
    (h.sign ? block('sign', h.sign, pen, `sign ${pen?.style} ${h.sign}`, ink) : '') +
    drawn('bottom') +
    seal +
    notes('bottom') +
    `</div>` +
    drawn('over')
  )
}

export const paperClass = (h: HandoutView, plain = false): string => `paper kind-${h.kind} hand-${plain ? 'plain' : handOf(h)}${plain ? ' plainly' : ''}${h.notes?.some((n) => n.where === 'side') && !plain ? ' has-side' : ''}`
