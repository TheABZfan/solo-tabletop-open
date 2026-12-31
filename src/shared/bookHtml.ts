import { ageOf, marksOn, pageKey, STAIN_SIZES, TITLE_FONTS, wearLevel, type Book, type BookMark, type BookNote, type Piece, type Side, type Stain } from './book'
import { escapeHtml, inkFilter, penCss, penFont, writeLines, type Pen } from './handwriting'
import { paragraphs } from './paperHtml'
import { drawStrokes, seeded, wander, type Drawing } from './penStrokes'

/**
 * A book's pages, covers and linings as HTML: src/renderer/src/bookPicture.ts turns each into a picture, for the leaves of the 3D book
 * (bookScene.ts) and for the GM. Every word the GM wrote is escaped here. The rules for the writing are in paper.css.
 */

/** A page and a board, in pixels; a hundred are one unit of the drawn book. */
export const [PW, PH, CW, CH] = [500, 700, 512, 722]
/** Where the words of a page may stand, down from the top. */
const [TOP, HIGH] = [54, 594]
/** White to brown. */
export const TONES = ['#faf7ee', '#f5ecd6', '#eddfba', '#e4cd93', '#d3b278', '#ba9159']
const n = (x: number): string => x.toFixed(1)

/** An uneven round shape. */
function blob(seed: string, x: number, y: number, a: number, rough: number, squash = 1): string {
  const w = wander(seed)
  const pts = Array.from({ length: 48 }, (_, i) => {
    const g = (i / 48) * Math.PI * 2
    // Joined where it began: the last quarter leans back to the first value.
    const t = i / 48
    const k = 1 + rough * (w(t * 9) * (1 - t) + w(t * 9 + 40) * t * 0.6 + w(0) * t * 0.4)
    return `${n(x + Math.cos(g) * a * k)} ${n(y + Math.sin(g) * a * k * squash)}`
  })
  return `M${pts.join('L')}Z`
}

const SIZE: Record<(typeof STAIN_SIZES)[number], number> = { small: 0.45, medium: 1, large: 1.9 }

/** One stain; `through`: seen from the back of the leaf. */
export function stain(s: Stain, id: string, through = false): string {
  const r = seeded(id)
  const [px, py] = s.at ?? [15 + r() * 70, 12 + r() * 76]
  const x = (through ? 100 - px : px) * 5
  const y = py * 7
  const k = SIZE[s.size ?? 'medium']
  const f = `filter="url(#rough)"`
  const g = (op: number, inner: string): string => `<g opacity="${(through ? op * 0.38 : op).toFixed(2)}">${inner}</g>`
  const drops = (c: string, many: number, far: number, big: number): string =>
    Array.from({ length: many }, () => {
      const a = r() * 6.283
      const d = far * (0.5 + r() * 0.8)
      return `<ellipse cx="${n(x + Math.cos(a) * d)}" cy="${n(y + Math.sin(a) * d)}" rx="${n(big * (0.2 + r() * r()))}" ry="${n(big * (0.2 + r() * r()))}" fill="${c}"/>`
    }).join('')
  switch (s.kind) {
    case 'water': {
      const rings = [1, 0.86, 0.7].map((m, i) => `<path d="${blob(id + i, x, y, 95 * k * m, 0.3)}" fill="#a67c3e" fill-opacity=".09" stroke="#7a5120" stroke-opacity="${[0.55, 0.25, 0.16][i]}" stroke-width="${[2.4, 1.6, 1.2][i]}"/>`)
      return g(1, `<g ${f}>${rings.join('')}<path d="${blob(id + 0, x, y, 91 * k, 0.3)}" fill="none" stroke="#8a5f28" stroke-opacity=".14" stroke-width="9"/></g>`)
    }
    case 'wine':
      return g(1, `<g ${f}><path d="${blob(id, x, y, 62 * k, 0.34)}" fill="#7d2036" fill-opacity=".3" stroke="#5e1226" stroke-opacity=".6" stroke-width="2.6"/><path d="${blob(id + 'b', x + 8 * k, y + 5 * k, 40 * k, 0.4)}" fill="#6d1830" fill-opacity=".16"/>${drops('#6d1830', 7, 84 * k, 7 * k)}</g>`)
    case 'cup': {
      const a = 34 + 20 * k
      const gap = r() * 360
      return g(1, `<g ${f} fill="none" stroke="#6f4214"><circle cx="${n(x)}" cy="${n(y)}" r="${n(a)}" stroke-width="4.5" stroke-opacity=".42" stroke-dasharray="${n(a * 5.1)} ${n(a * 0.5)} ${n(a * 0.4)} ${n(a * 0.3)}" transform="rotate(${n(gap)} ${n(x)} ${n(y)})"/><circle cx="${n(x + 1)}" cy="${n(y + 1)}" r="${n(a - 4)}" stroke-width="8" stroke-opacity=".12"/><circle cx="${n(x)}" cy="${n(y)}" r="${n(a + 2.4)}" stroke-width="1.2" stroke-opacity=".5"/></g>`)
    }
    case 'ink':
      return g(0.93, `<g ${f}><path d="${blob(id, x, y, 34 * k, 0.55)}" fill="#17161c"/>${drops('#17161c', 9, 52 * k, 9 * k)}</g><path d="${blob(id, x, y, 40 * k, 0.5)}" fill="#2a2a44" fill-opacity=".2"/>`)
    case 'grease':
      return g(1, `<g filter="url(#soft)"><path d="${blob(id, x, y, 42 * k, 0.25)}" fill="#8a6420" fill-opacity=".26"/><path d="${blob(id + 'b', x + 50 * k, y - 24 * k, 17 * k, 0.25)}" fill="#8a6420" fill-opacity=".22"/></g>`)
    case 'wax': {
      const body = `${blob(id, x, y, 25 * k, 0.28)}${blob(id + 2, x + 34 * k, y + 15 * k, 9 * k, 0.2)}${blob(id + 3, x - 30 * k, y + 20 * k, 6 * k, 0.2)}`
      return through ? g(0.6, `<path d="${body}" fill="#8a6420" fill-opacity=".5" filter="url(#soft)"/>`) : `<g filter="url(#wax)"><path d="${body}" fill="#e9dcb4"/></g>`
    }
    case 'mould':
      return g(1, `<g ${f}>${Array.from({ length: Math.round(46 * k) }, () => { const a = r() * 6.28; const d = 100 * k * Math.sqrt(r()) * r() ** 0.3; const b = 1 + r() * r() * 9; return `<circle cx="${n(x + Math.cos(a) * d)}" cy="${n(y + Math.sin(a) * d)}" r="${n(b)}" fill="${r() < 0.6 ? '#4e5a3a' : '#5a4630'}" fill-opacity="${(0.12 + r() * 0.34).toFixed(2)}"/>` }).join('')}</g><path d="${blob(id, x, y, 74 * k, 0.4)}" fill="#59663e" fill-opacity=".12" filter="url(#soft)"/>`)
    case 'blood':
      return g(0.86, `<g ${f} fill="#6a120c"><path d="${blob(id, x, y, 30 * k, 0.42)}" stroke="#430805" stroke-opacity=".7" stroke-width="2"/>${drops('#6a120c', 13, 62 * k, 8.5 * k)}</g>`)
    case 'soot':
      return g(1, `<g filter="url(#soft)"><path d="${blob(id, x, y, 92 * k, 0.3)}" fill="#1d140c" fill-opacity=".34"/><path d="${blob(id + 1, x, y, 52 * k, 0.35)}" fill="#120b06" fill-opacity=".6"/></g>`)
    case 'mud':
      return g(0.8, `<g ${f}><path d="${blob(id, x, y, 32 * k, 0.45, 0.7)}" fill="#59401f"/>${drops('#59401f', 16, 66 * k, 8 * k)}</g>`)
  }
}

const DEFS = (seed: number): string =>
  `<filter id="rough" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="3" seed="${seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="13"/></filter>` +
  `<filter id="soft" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="9"/></filter>` +
  `<filter id="wax" x="-30%" y="-30%" width="160%" height="170%"><feGaussianBlur in="SourceAlpha" stdDeviation="3.4" result="b"/><feSpecularLighting in="b" surfaceScale="5" specularConstant=".7" specularExponent="18" lighting-color="#fff" result="s"><feDistantLight azimuth="235" elevation="48"/></feSpecularLighting><feDiffuseLighting in="b" surfaceScale="4" lighting-color="#fff8e4" result="d"><feDistantLight azimuth="235" elevation="55"/></feDiffuseLighting><feComposite in="d" in2="SourceGraphic" operator="arithmetic" k1="1.15" result="dd"/><feComposite in="s" in2="SourceAlpha" operator="in" result="ss"/><feDropShadow in="SourceGraphic" dx="1.5" dy="2.5" stdDeviation="2" flood-color="#3a2408" flood-opacity=".55" result="sh"/><feMerge><feMergeNode in="sh"/><feMergeNode in="dd"/><feMergeNode in="ss"/></feMerge></filter>`

/** The bare leaf: colour by age, fibres, darker edges, brown specks. left: a left-hand page (its gutter is on the right). */
function leaf(age: number, seed: number, left: boolean, on: string, torn = false, plain = false): string {
  const r = seeded(`leaf ${seed}`)
  const specks = Array.from({ length: Math.round(age * age * 3) }, () => `<circle cx="${n(r() * PW)}" cy="${n(r() * PH)}" r="${n(0.6 + r() * r() * 3.4)}" fill="#7a4c18" fill-opacity="${(0.08 + r() * 0.22).toFixed(2)}"/>`).join('')
  const jag = (from: number): string => Array.from({ length: 26 }, (_, i) => `${n((PW * i) / 25)} ${n(from + (left ? 1 : -1) * (i - 12) * 2.6 + (r() - 0.5) * 17)}`).join('L')
  const shape = torn ? `M0 0H${PW}V600L${jag(585).split('L').reverse().join('L')}L0 600Z` : `M0 0H${PW}V${PH}H0Z`
  const dark = (0.05 + age * 0.075).toFixed(2)
  return (
    `<svg style="position:absolute;inset:0" width="${PW}" height="${PH}" viewBox="0 0 ${PW} ${PH}"><defs>${DEFS(seed)}<clipPath id="cut"><path d="${shape}"/></clipPath>` +
    `<filter id="fib" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".011 .05" numOctaves="5" seed="${seed}" result="g"/><feDiffuseLighting in="g" surfaceScale="${(0.25 + age * 0.1).toFixed(2)}" lighting-color="#fff" result="l"><feDistantLight azimuth="60" elevation="62"/></feDiffuseLighting><feComposite in="l" in2="SourceGraphic" operator="arithmetic" k1="1.13"/></filter>` +
    `<filter id="cloud" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".006" numOctaves="3" seed="${seed + 7}"/><feColorMatrix values="0 0 0 0 .45 0 0 0 0 .27 0 0 0 0 .07 0 0 0 1.5 -.62"/></filter>` +
    `<radialGradient id="edge" cx="${left ? 0.62 : 0.38}" cy=".5" r=".78"><stop offset=".62" stop-color="#7a4a12" stop-opacity="0"/><stop offset="1" stop-color="#6a3a08" stop-opacity="${dark}"/></radialGradient>` +
    `<linearGradient id="gut" x1="${left ? 1 : 0}" x2="${left ? 0 : 1}" y2="0"><stop stop-color="#3a2408" stop-opacity=".42"/><stop offset=".05" stop-color="#3a2408" stop-opacity=".16"/><stop offset=".15" stop-color="#3a2408" stop-opacity="0"/></linearGradient></defs>` +
    `<g clip-path="url(#cut)"><rect width="100%" height="100%" fill="${TONES[age]}" filter="url(#fib)"/><rect width="100%" height="100%" filter="url(#cloud)" opacity="${(age * 0.11).toFixed(2)}"/><rect width="100%" height="100%" fill="url(#edge)"/><g filter="url(#rough)">${specks}</g>${on}${plain ? '' : '<rect width="100%" height="100%" fill="url(#gut)"/>'}` +
    (torn ? `<path d="${shape}" fill="none" stroke="#fffaf0" stroke-opacity=".75" stroke-width="5" filter="url(#rough)"/>` : '') + `</g></svg>`
  )
}

const drawing = (d: Drawing, seed: string, color: string, font: string, wide = d.width ?? 84): string =>
  `<svg style="display:block;margin:6px auto;overflow:visible;word-spacing:0;letter-spacing:0;-webkit-text-stroke:0;fill:${color};font-family:${font}" width="${wide}%" viewBox="0 0 100 ${d.high}">${drawStrokes(d, seed, escapeHtml)}</svg>`

/** Somebody's writing across a page: a note nobody's pen was given for is in a plain clerk's hand. */
const STRANGER: Pen = { style: 'clerk', shake: 0.2 }
const noteHtml = (nt: BookNote, id: string, i: number): string => {
  const pen = nt.pen ?? STRANGER
  const [x, y] = nt.at ?? [14, 82 - i * 12]
  return `<div style="position:absolute;left:${x}%;top:${y}%;width:${nt.width ?? 66}%;transform:rotate(${nt.turn ?? -1.5}deg);${penCss(pen)}"><svg width="0" height="0" style="position:absolute"><defs>${inkFilter(`n${i}`, pen, 40 + i)}</defs></svg><p style="margin:0;filter:url(#n${i})">${writeLines(nt.text.split('\n'), pen, `${id} n${i}`)}</p></div>`
}

/** A smooth line through points in hundredths of the page, as a path on it. */
export function sketchPath(l: readonly number[]): string {
  const p = Array.from({ length: Math.floor(l.length / 2) }, (_, i) => [(l[i * 2] * PW) / 100, (l[i * 2 + 1] * PH) / 100])
  const mid = p.slice(1, -1).map(([x, y], i) => `Q${n(x)} ${n(y)} ${n((x + p[i + 2][0]) / 2)} ${n((y + p[i + 2][1]) / 2)}`)
  return `M${n(p[0][0])} ${n(p[0][1])}${mid.join('')}L${n(p[p.length - 1][0])} ${n(p[p.length - 1][1])}`
}
export const MARK_INK = '#2c2018'
const markHtml = (m: BookMark, k: number): string =>
  (m.text ? noteHtml({ text: m.text, at: m.at ?? [14, 10], width: 94 - (m.at?.[0] ?? 14), turn: 0, pen: m.pen }, `mine ${m.page} ${m.text}`, 100 + k) : '') +
  (m.lines ? `<svg style="position:absolute;inset:0" width="${PW}" height="${PH}" fill="none" stroke="${MARK_INK}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".9">${m.lines.map((l) => `<path d="${sketchPath(l)}"/>`).join('')}</svg>` : '')

/** The font of titles on the cover and over the chapters. */
export const titleFont = (b: Book): string => {
  const f = b.cover.font ?? (b.pen ? 'handwritten' : 'roman')
  return f === 'handwritten' ? penFont((b.pen ?? STRANGER).style) : TITLE_FONTS[f]
}
export const printFont = (b: Book): string => (b.print === 'old' ? 'Old print' : 'EB Garamond')

const penOn = (b: Book, page: number): Pen | null => b.pages[page].pen ?? (b.print ? null : (b.pen ?? null))

/** The words and drawings of a page, laid out. Its height decides whether they fit (bookPicture.ts). */
export function wordsHtml(b: Book, piece: Piece, id: string): string {
  const p = b.pages[piece.page]
  const pen = penOn(b, piece.page)
  const ink = pen ? '#2c1d0f' : '#231a12'
  const title = `'${titleFont(b)}','Old print',serif;letter-spacing:0;word-spacing:0;-webkit-text-stroke:0`
  const wet = pen ? 'filter:url(#ink);' : ''
  const line = (t: string, key: string, css = ''): string => `<p style="margin:0 0 .62em;${wet}${css}">${writeLines(t.split('\n'), pen, `${id} ${key}`)}</p>`
  const body = paragraphs(piece.text).map((t, k) => {
    const css = !pen && !p.centered ? `text-align:justify;${k || piece.more ? 'text-indent:1.3em;' : ''}` : ''
    // Not on a word that is struck, or a line that begins with a quotation mark.
    if (k || piece.more || !p.big_letter || !/^\p{L}/u.test(t)) return line(t, String(k), css)
    const cap = `<span style="float:left;font:700 66px/48px 'UnifrakturCook';color:#8c1f14;padding:4px 9px 0 0;letter-spacing:0;-webkit-text-stroke:0">${escapeHtml(t[0])}</span>`
    return `<p style="margin:0 0 .62em;${wet}${css}">${cap}${writeLines(t.slice(1).split('\n'), pen, `${id} ${k}`)}</p>`
  })
  const heads = piece.more
    ? ''
    : (p.title ? `<div style="margin:0 0 30px;text-align:center;font:400 45px/1.12 ${title}">${escapeHtml(p.title)}</div>` : '') +
      (p.heading ? `<div style="margin:0 0 14px;text-align:center;font:400 31px/1.15 ${title}">${escapeHtml(p.heading)}</div>` : '') +
      (p.drawings ?? []).map((d, k) => drawing(d, `${id} d${k}`, ink, pen ? `'${penFont(pen.style)}',serif` : `'${printFont(b)}',serif`)).join('')
  const sign = p.sign && piece.text.trimEnd() === (p.text ?? '').trimEnd().slice(-piece.text.trimEnd().length) ? line(p.sign, 'sign', 'text-align:right;margin-top:1em;') : ''
  const small = piece.small ? 'zoom:.87;' : ''
  return `<div style="${small}color:${ink};${pen ? penCss(pen) : `font:20.5px/1.42 '${printFont(b)}',serif`};${p.centered ? 'text-align:center' : ''}">${heads}${body.join('')}${sign}</div>`
}

/** Room for the words of a page: across, and down. */
export const ROOM = { wide: PW - 110, high: HIGH }

/** What the shapes on a page grow from: the same when other pages are written later. */
const seedOf = (b: Book, s: Side): string => (typeof s === 'string' ? '' : `p${pageKey(b, s.page)}`)
const stainsOn = (b: Book, s: Side): Stain[] => (typeof s === 'string' || s.more ? [] : (b.pages[s.page].stains ?? []))

/** One side of a leaf. left: it lies on the left; other: what is on its back, for what soaked through. */
export function sideHtml(b: Book, side: Side, left: boolean, other: Side, key: string): string {
  const id = `${seedOf(b, side)}${typeof side === 'string' || side.more ? key : ''}`
  const seed = 11 + Math.floor(seeded(key)() * 700)
  const age = ageOf(b)
  if (side === 'unread') {
    const r = seeded(`unread ${key}`)
    const lines = Array.from({ length: 21 }, (_, i) => (r() < 0.1 ? '' : `<rect x="${left ? 48 : 62}" y="${72 + i * 27}" width="${n(r() < 0.16 ? 120 + r() * 200 : 384)}" height="7" rx="3" fill="#2a1c10" fill-opacity=".26" filter="url(#rough)"/>`))
    return leaf(age, seed, left, lines.join(''))
  }
  // Both sides of a leaf give a stain the same shape.
  const spots = (s: Side, through: boolean): string =>
    stainsOn(b, s)
      .filter((x) => !through || x.soaks)
      .map((x, k) => stain(x, `stain ${seedOf(b, s)} ${k}`, through))
      .join('')
  const paper = (torn: boolean): string => leaf(age, seed, left, spots(side, false) + spots(other, true), torn)
  const page = typeof side === 'string' ? null : b.pages[side.page]
  const torn = !!page?.torn || (typeof other !== 'string' && !!b.pages[other.page].torn)
  if (side === 'blank' || !page) return paper(torn)
  const pen = penOn(b, side.page)
  // Words set in the middle also stand in the middle of the page.
  const middle = page.centered && !side.more && !page.drawings?.length ? `display:flex;flex-direction:column;justify-content:safe center;height:${HIGH}px;padding-bottom:50px;` : ''
  return (
    paper(torn) +
    `<svg width="0" height="0" style="position:absolute"><defs>${inkFilter('ink', pen, seed)}</defs></svg>` +
    `<div style="position:absolute;top:${TOP}px;left:${left ? 48 : 62}px;width:${ROOM.wide}px;${middle}">${wordsHtml(b, side, id)}</div>` +
    (page.number && !side.more && !torn ? `<div style="position:absolute;bottom:20px;left:0;right:0;text-align:center;color:#2a1c10;opacity:.75;font:16px '${printFont(b)}',serif">${page.number}</div>` : '') +
    (side.more ? '' : (page.notes ?? []).map((t, k) => noteHtml(t, id, k)).join('')) +
    (side.more ? '' : marksOn(b, side.page).map((m, k) => markHtml(m, k)).join(''))
  )
}

export function liningHtml(b: Book, left: boolean): string {
  const base = b.lining === 'black' ? '#1d1a1e' : '#cbb084'
  const veins = b.lining === 'marbled'
    ? `<filter id="mar" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="turbulence" baseFrequency=".012 .02" numOctaves="3" seed="9"/><feColorMatrix values="2.2 0 0 0 0 2.2 0 0 0 0 2.2 0 0 0 0 0 0 0 0 1"/><feComponentTransfer><feFuncR type="table" tableValues=".86 .48 .55 .16 .20 .74 .84 .44"/><feFuncG type="table" tableValues=".77 .14 .17 .20 .25 .56 .74 .13"/><feFuncB type="table" tableValues=".58 .11 .13 .28 .32 .30 .52 .11"/><feFuncA type="linear" slope="0" intercept="1"/></feComponentTransfer><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0"/></filter><rect width="100%" height="100%" filter="url(#mar)"/>`
    : `<filter id="fb" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".02 .05" numOctaves="4" seed="4" result="g"/><feDiffuseLighting in="g" surfaceScale="1.6" lighting-color="#fff" result="l"><feDistantLight azimuth="60" elevation="60"/></feDiffuseLighting><feComposite in="l" in2="SourceGraphic" operator="arithmetic" k1="1.15"/></filter><rect width="100%" height="100%" fill="${base}" filter="url(#fb)"/>`
  // On a pattern or black, writing needs a label under it.
  const plate = left && b.lining && b.lining !== 'plain' ? (b.inside ?? []).map((t, i) => { const [x, y, w] = [(t.at?.[0] ?? 14) * 5.12, (t.at?.[1] ?? 82 - i * 12) * 7.22, (t.width ?? 66) * 5.12]; const h = 44 + Math.ceil(t.text.length / (w / 12)) * 36; return `<rect x="${n(x - 18)}" y="${n(y - 14)}" width="${n(w + 36)}" height="${h}" fill="#f3ead2" stroke="#6b4a20" stroke-width="1.5"/><rect x="${n(x - 12)}" y="${n(y - 8)}" width="${n(w + 24)}" height="${h - 12}" fill="none" stroke="#6b4a20" stroke-opacity=".6"/>` }).join('') : ''
  return `<svg style="position:absolute;inset:0" width="${CW}" height="${CH}">${veins}<rect x="0" y="0" width="100%" height="100%" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="16"/>${plate}</svg>` + (left ? (b.inside ?? []).map((t, k) => noteHtml(t, 'inside', k)).join('') : '')
}

const LOOK: Record<string, { color: string; grain: string; amp: number; light: string }> = {
  calf: { color: '#7b4a26', grain: '.09', amp: 1.9, light: '#b98a58' },
  'red-leather': { color: '#7a1f1b', grain: '.22', amp: 1.5, light: '#b56a4e' },
  'black-leather': { color: '#26222a', grain: '.17', amp: 2.3, light: '#6a5c56' },
  'green-cloth': { color: '#2d4a37', grain: 'cloth', amp: 1.2, light: '#8d9a78' },
  'blue-cloth': { color: '#27405f', grain: 'cloth', amp: 1.2, light: '#8a97a4' },
  vellum: { color: '#dcc794', grain: '.014 .03', amp: 1.5, light: '#f2e6c4' },
  wood: { color: '#6b4524', grain: '.004 .12', amp: 2.2, light: '#a57c4c' },
  scales: { color: '#24473f', grain: 'scales', amp: 1.6, light: '#6f9a84' }
}
export const METALS = { gold: '#e2b659', silver: '#cfd3d8', copper: '#c97f4e', none: '' }
export const coverColor = (b: Book): string => LOOK[b.cover.kind ?? 'calf'].color

/** What one layer of a cover shows: its colours, where it shines (green rough, blue metal), or how high it stands. */
export function coverHtml(b: Book, name: string, side: 'front' | 'back' | 'spine', layer: 'color' | 'shine' | 'relief'): string {
  const c = b.cover
  const kind = c.kind ?? 'calf'
  const level = wearLevel(c)
  const frameKind = c.frame ?? 'lines'
  const font = titleFont(b)
  const title = c.title ?? name
  const L = LOOK[kind]
  const [w, h] = side === 'spine' ? [120, CH] : [CW, CH]
  const metal = METALS[c.metal ?? 'gold']
  const pale = kind === 'vellum'
  const mark = layer === 'color' ? metal || (pale ? '#4a2f16' : '#1c0c04') : layer === 'shine' ? (metal ? '#0048ff' : '#00b800') : metal ? '#5c5c5c' : '#2c2c2c'
  const blind = layer === 'color' ? (pale ? '#8a6a3a' : '#000') : layer === 'shine' ? '#00a000' : '#2a2a2a'
  const lines = metal ? mark : blind
  const lop = layer === 'color' && !metal ? 0.42 : 1
  const cloth = L.grain === 'cloth'
  const scales = L.grain === 'scales'
  const patt = cloth
    ? `<pattern id="pt" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="#8a8a8a"/><rect width="2.5" height="2.5" fill="#c4c4c4"/><rect x="2.5" y="2.5" width="2.5" height="2.5" fill="#5c5c5c"/></pattern>`
    : `<pattern id="pt" width="34" height="30" patternUnits="userSpaceOnUse"><rect width="34" height="30" fill="#6a6a6a"/>${[[17, 0], [0, 15], [34, 15], [17, 30]].map(([x, y]) => `<path d="M${x - 17} ${y - 6}Q${x - 16} ${y + 9} ${x} ${y + 15}Q${x + 16} ${y + 9} ${x + 17} ${y - 6}Z" fill="#a6a6a6" stroke="#2a2a2a" stroke-width="2"/>`).join('')}</pattern>`
  const grainRect =
    cloth || scales
      ? layer === 'color'
        ? `<rect width="100%" height="100%" fill="${L.color}"/><rect width="100%" height="100%" fill="url(#pt)" style="mix-blend-mode:${scales ? 'overlay' : 'soft-light'}" opacity=".8"/>`
        : `<rect width="100%" height="100%" fill="url(#pt)"/>`
      : layer === 'color'
        ? `<rect width="100%" height="100%" fill="${L.color}" filter="url(#lit)"/>`
        : `<rect width="100%" height="100%" filter="url(#hgt)"/>`
  const base = layer === 'shine' ? `<rect width="100%" height="100%" fill="#00${kind.includes('leather') || scales ? '88' : 'd0'}00"/>` : grainRect
  const wear =
    layer !== 'color'
      ? ''
      : `<filter id="blot" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".009" numOctaves="4" seed="17"/><feColorMatrix values="0 0 0 0 .03 0 0 0 0 .015 0 0 0 0 0 0 0 0 2.4 -1.1"/></filter><rect width="100%" height="100%" filter="url(#blot)" opacity="${(0.25 + level * 0.16).toFixed(2)}"/>` +
        `<filter id="scuff" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur in="SourceGraphic" stdDeviation="7" result="b"/><feTurbulence type="fractalNoise" baseFrequency=".07 .1" numOctaves="4" seed="8" result="t"/><feColorMatrix in="t" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 5 -2.3" result="m"/><feComposite in="b" in2="m" operator="in"/></filter>` +
        `<g filter="url(#scuff)" opacity="${Math.min(1, level * 0.3).toFixed(2)}"><rect x="0" y="0" width="${w}" height="${h}" fill="none" stroke="${L.light}" stroke-width="${10 + level * 7}"/>${side === 'spine' ? '' : `<circle cx="${w}" cy="0" r="${20 + level * 11}" fill="${L.light}"/><circle cx="${w}" cy="${h}" r="${20 + level * 13}" fill="${L.light}"/>`}</g>` +
        (level > 1 ? `<g fill="none" stroke="${L.light}" stroke-opacity=".3">${(() => { const r = seeded(`scratch ${name} ${side}`); return Array.from({ length: level * 4 }, () => { const [x, y, a, l] = [r() * w, r() * h, r() * 6.28, 20 + r() * 90]; return `<path d="M${n(x)} ${n(y)}q${n((Math.cos(a) * l) / 2 + r() * 9)} ${n((Math.sin(a) * l) / 2)} ${n(Math.cos(a) * l)} ${n(Math.sin(a) * l)}" stroke-width="${n(0.5 + r())}"/>` }).join('') })()}</g>` : '')
  // The hinge: a groove pressed along the spine side.
  const hx = side === 'back' ? w - 26 : 26
  const groove = side === 'spine' ? '' : `<rect x="${hx - 4}" width="8" height="100%" fill="#000" fill-opacity="${layer === 'relief' ? 0.8 : layer === 'color' ? 0.28 : 0}"/>`
  const orn = (x: number, y: number, t: number): string => `<g transform="translate(${x} ${y}) rotate(${t})" fill="none" stroke="${lines}" stroke-width="2.4"><path d="M0 58V0H58M10 48Q12 12 48 10M10 48q12-2 14-14q12-2 14-14q9-1 10-10"/><circle cx="17" cy="17" r="3.4" fill="${lines}"/></g>`
  const [x0, x1] = side === 'back' ? [24, w - 52] : [52, w - 24]
  const box = (d: number, sw: number): string => `<rect x="${x0 + d}" y="${24 + d}" width="${x1 - x0 - 2 * d}" height="${h - 48 - 2 * d}" fill="none" stroke="${lines}" stroke-width="${sw}"/>`
  const frame =
    side === 'spine' || frameKind === 'none'
      ? ''
      : frameKind === 'lines'
        ? box(0, 3) + box(8, 1.4)
        : frameKind === 'corners'
          ? box(0, 2.6) + orn(x0 + 9, 33, 0) + orn(x1 - 9, 33, 90) + orn(x1 - 9, h - 33, 180) + orn(x0 + 9, h - 33, 270)
          : box(0, 4) + box(12, 1.6) + `<path d="M${(x0 + x1) / 2} ${h / 2 - 172}L${x1 - 24} ${h / 2 + 24}L${(x0 + x1) / 2} ${h / 2 + 220}L${x0 + 24} ${h / 2 + 24}Z" fill="none" stroke="${lines}" stroke-width="2"/>`
  const gaps = level && (metal || layer !== 'color') ? `mask="url(#rub)"` : ''
  const rub = `<mask id="rub" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#fff"/><rect width="100%" height="100%" filter="url(#holes)"/></mask><filter id="holes" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".2 .16" numOctaves="3" seed="3"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 9 ${(-7.7 + level * 0.75).toFixed(2)}"/></filter>`
  const defs =
    `<defs>${rub}${patt}<filter id="lit" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="${/^\.[0-9]+$/.test(L.grain) ? 'turbulence' : 'fractalNoise'}" baseFrequency="${cloth || scales ? '.2' : L.grain}" numOctaves="4" seed="6" result="g"/><feDiffuseLighting in="g" surfaceScale="${L.amp}" lighting-color="#fff" result="l"><feDistantLight azimuth="235" elevation="58"/></feDiffuseLighting><feComposite in="l" in2="SourceGraphic" operator="arithmetic" k1="1.18"/></filter>` +
    `<filter id="hgt" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="${/^\.[0-9]+$/.test(L.grain) ? 'turbulence' : 'fractalNoise'}" baseFrequency="${cloth || scales ? '.2' : L.grain}" numOctaves="3" seed="6"/><feColorMatrix values="0 0 0 .8 .25 0 0 0 .8 .25 0 0 0 .8 .25 0 0 0 0 1"/></filter></defs>`
  const words = (inner: string, css: string): string => `<div style="position:absolute;color:${mark};${css}">${inner}</div>`
  const lit = layer === 'color' && !metal && !pale ? 'text-shadow:0 1px 0 rgba(255,220,170,.28);' : ''
  // A long word decides how large the title can be; line breaks are the GM's, or fall by themselves.
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length), 1)
  const size = Math.round(Math.min(74, 560 / longest, Math.sqrt((c.emblem ? 52000 : 95000) / Math.max(title.length, 6))))
  const t = title.split('\n').map(escapeHtml).join('<br/>')
  let text = ''
  if (side === 'front') {
    const em = c.emblem ? drawing(c.emblem, 'emblem', mark, 'serif', 100) : ''
    text = `<div style="position:absolute;left:${x0 + 30}px;width:${x1 - x0 - 60}px;top:74px;bottom:64px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center;color:${mark};${lit}">` +
      `<div style="font:700 ${size}px/1.08 '${font}',serif">${t}</div>${em ? `<div style="width:${c.under ? 210 : 240}px">${em}</div>` : ''}<div style="font:400 24px/1.2 '${font}',serif">${escapeHtml(c.under ?? '')}&#160;</div></div>`
  } else if (side === 'back')
    text = words((c.back_emblem ? `<div style="width:210px;margin:0 auto">${drawing(c.back_emblem, 'back', mark, 'serif', 100)}</div>` : '') + (c.back_text ? `<p style="font:400 21px/1.3 '${font}',serif;margin:24px 0 0">${escapeHtml(c.back_text)}</p>` : ''), `left:${x0 + 40}px;width:${x1 - x0 - 80}px;top:235px;text-align:center`)
  else text = words(escapeHtml(title.replace(/\n/g, ' ')), `left:60px;top:${CH / 2}px;white-space:nowrap;transform:translate(-50%,-50%) rotate(90deg);font:700 ${Math.min(36, Math.round(1050 / Math.max(title.length, 8)))}px/1 '${font}',serif`)
  return (
    `<svg style="position:absolute;inset:0" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs}${base}${wear}${groove}<g ${gaps} opacity="${lop}">${frame}</g></svg>` +
    `<svg width="0" height="0" style="position:absolute"><defs><filter id="gl" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".2 .16" numOctaves="3" seed="3" result="t"/><feColorMatrix in="t" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -9 ${(8.7 - level * 0.75).toFixed(2)}" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in"/></filter></defs></svg>` +
    `<div style="position:absolute;inset:0;${level ? 'filter:url(#gl);' : ''}opacity:${layer === 'color' && !metal ? 0.86 : 1}">${text}</div>`
  )
}

/** The paper lying between the pages. */
export function looseHtml(b: Book): string {
  const t = b.loose!
  const pen = t.pen ?? STRANGER
  const put = (words: string, i: string, css = ''): string => `<p style="margin:0 0 .8em;filter:url(#ink);${css}">${writeLines(words.split('\n'), pen, `loose ${i}`)}</p>`
  return (
    leaf(1, 5, false, '<rect y="33%" width="100%" height="2" fill="#5a3a12" fill-opacity=".35"/><rect y="66%" width="100%" height="2" fill="#5a3a12" fill-opacity=".35"/>', false, true) +
    `<svg width="0" height="0" style="position:absolute"><defs>${inkFilter('ink', pen, 8)}</defs></svg><div style="position:absolute;inset:0;padding:64px 52px;${penCss(pen)}">${paragraphs(t.text).map((p, i) => put(p, String(i))).join('')}${t.sign ? put(t.sign, 'sign', 'text-align:right') : ''}</div>`
  )
}
