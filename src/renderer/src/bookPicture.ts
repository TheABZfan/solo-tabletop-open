import { bookHands, bookLeaves, pageKey, withEmpty, type Book, type BookLeaf, type Piece, type Side } from '../../shared/book'
import { CH, coverHtml, CW, liningHtml, looseHtml, PH, PW, ROOM, sideHtml, titleFont, wordsHtml } from '../../shared/bookHtml'
import type { HandoutView } from '../../shared/handouts'
import { penFont } from '../../shared/handwriting'
import css from './paper.css?inline'

/** Books: how the words fall on the pages, and the pages as pictures, for the 3D book (bookScene.ts) and for the GM. */

const files = import.meta.glob<string>(['./fonts/hands/*.woff2', './fonts/titles/*.woff2', './fonts/homemade-apple.woff2', './fonts/im-fell-english.woff2', './fonts/cinzel-700.woff2', './fonts/cormorant-sc-700.woff2'], { query: '?inline', import: 'default' })
const FILES: Record<string, string> = {
  'Old print': 'im-fell-english',
  'Hand homemade-apple': 'homemade-apple',
  Cinzel: 'cinzel-700',
  'Cormorant SC': 'cormorant-sc-700',
  ...Object.fromEntries(['Cinzel Decorative', 'EB Garamond', 'Almendra', 'UnifrakturCook', 'Pirata One', 'Metamorphous'].map((n) => [n, `titles/${n.toLowerCase().replace(/ /g, '-')}`]))
}
/** The fonts a piece of HTML names, as data: a picture can't fetch anything. */
async function faces(html: string): Promise<string> {
  const names = [...new Set([...html.matchAll(/'([A-Z][\w -]+)'/g)].map((m) => m[1]))]
  const all = names.map(async (name) => {
    const load = files[`./fonts/${FILES[name] ?? `hands/${name.replace(/^Hand /, '')}`}.woff2`]
    return load ? `@font-face{font-family:'${name}';src:url(${await load()}) format('woff2');font-weight:100 900}` : ''
  })
  return (await Promise.all(all)).join('')
}

const BARE = 'position:relative;max-width:none;min-height:0;padding:0;margin:0;overflow:hidden;'

let lane: Promise<unknown>[] = []
/** HTML as a canvas, a few at a time so that the window never stops. Null: no longer wanted when its turn came. */
export async function picture(html: string, w: number, h: number, scale: number, wanted: () => boolean = () => true): Promise<HTMLCanvasElement | null> {
  while (lane.length >= 3) await Promise.race(lane)
  if (!wanted()) return null
  const job = (async () => {
    const box = document.createElement('div')
    box.className = 'paper'
    box.style.cssText = `${BARE}width:${w}px;height:${h}px`
    // eslint-disable-next-line no-control-regex
    box.innerHTML = html.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}"><style>${await faces(html)}${css}</style><foreignObject width="${w}" height="${h}">${new XMLSerializer().serializeToString(box)}</foreignObject></svg>`
    const img = new Image()
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
    await img.decode()
    // Data fonts inside a picture can come a moment after the picture itself.
    await new Promise((r) => setTimeout(r, 90))
    const c = document.createElement('canvas')
    c.width = Math.round(w * scale)
    c.height = Math.round(h * scale)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c
  })().catch(() => null)
  lane.push(job)
  void job.finally(() => (lane = lane.filter((x) => x !== job)))
  return job
}

/** Where a text may be cut: between words, never inside struck or underlined ones. */
function cuts(text: string): number[] {
  const at = [...text.matchAll(/\s+/g)].map((m) => m.index)
  const marked = [...text.matchAll(/(~~|__|##|\^)(?=[^\s~_#^])([^\n]*?[^\s~_#^])\1/g)].map((m) => [m.index, m.index + m[0].length])
  return [...at.filter((i) => !marked.some(([a, b]) => i > a && i < b)), text.length]
}

/** The words laid on pages: one that is a little too full is written smaller, a long one runs on over the next. */
export async function layBook(b: Book): Promise<Piece[]> {
  const fonts = new Set([titleFont(b), 'EB Garamond', 'Old print', 'UnifrakturCook', ...bookHands(b).map(penFont)])
  await Promise.all([...fonts].map((f) => document.fonts.load(`20px '${f}'`).catch(() => [])))
  const box = document.createElement('div')
  box.className = 'paper'
  box.style.cssText = `${BARE}position:fixed;left:-3000px;top:0;width:${ROOM.wide}px;overflow:visible`
  document.body.append(box)
  const fits = (p: Piece): boolean => {
    box.innerHTML = `<div style="display:flow-root">${wordsHtml(b, p, `p${pageKey(b, p.page)}`)}</div>`
    return box.firstElementChild!.getBoundingClientRect().height <= ROOM.high - 4
  }
  try {
    return b.pages.flatMap((page, i) => {
      const whole: Piece = { page: i, text: page.text ?? '' }
      if (fits(whole)) return [whole]
      if (fits({ ...whole, small: true })) return [{ ...whole, small: true }]
      const pieces: Piece[] = []
      let rest = whole.text
      while (rest.trim() && pieces.length < 12) {
        const p: Piece = { page: i, text: rest, ...(pieces.length ? { more: true } : {}) }
        const at = cuts(rest)
        let [lo, hi] = [-1, at.length - 1]
        while (lo < hi) {
          const mid = Math.ceil((lo + hi) / 2)
          if (fits({ ...p, text: rest.slice(0, at[mid]) })) lo = mid
          else hi = mid - 1
        }
        // A drawing that fills the page keeps it to itself.
        const cut = lo < 0 ? (pieces.length ? at[0] : 0) : at[lo]
        pieces.push({ ...p, text: rest.slice(0, cut) })
        rest = rest.slice(cut).replace(/^\s+/, '')
      }
      return pieces.length ? pieces : [whole]
    })
  } finally {
    box.remove()
  }
}

export const isPiece = (s: Side): s is Piece => typeof s !== 'string'
/** The HTML of one side of a leaf. */
export const leafSide = (b: Book, leaves: BookLeaf[], i: number, front: boolean): string => {
  const l = leaves[i]
  return sideHtml(b, front ? l.front : l.back, !front, front ? l.back : l.front, `leaf ${i}${front ? 'f' : 'b'}`)
}

const [ACROSS, MOST, SMALL, GAP, LABEL] = [4, 12, 0.76, 12, 22]
/** The covers and these pages (places in the book; all when not given) as one picture, for the GM. */
export async function bookPng(paper: HandoutView, only?: number[]): Promise<string | null> {
  const b = withEmpty(paper.book!)
  const wanted = only && new Set(only.map((i) => pageKey(paper.book!, i)))
  const leaves = bookLeaves(b, await layBook(b))
  const all: { name: string; html: string; cover?: boolean }[] = [
    { name: 'front cover', html: coverHtml(b, paper.name, 'front', 'color'), cover: true },
    { name: 'back cover', html: coverHtml(b, paper.name, 'back', 'color'), cover: true },
    ...(b.inside?.length ? [{ name: 'inside the front cover', html: liningHtml(b, true), cover: true }] : []),
    ...(b.loose ? [{ name: 'the loose paper', html: looseHtml(b) }] : [])
  ]
  leaves.forEach((l, i) => {
    for (const front of [true, false]) {
      const s = front ? l.front : l.back
      if (!isPiece(s) || (wanted ? !wanted.has(pageKey(b, s.page)) : !b.pages[s.page].text && !b.pages[s.page].drawings && !b.mine?.some((m) => m.page === pageKey(b, s.page)))) continue
      const p = b.pages[s.page]
      all.push({ name: `${p.number ? `page ${p.number}` : `at the front, ${s.page + 1}`}${s.more ? ', runs on' : ''}`, html: leafSide(b, leaves, i, front) })
    }
  })
  const shown = all.slice(0, MOST)
  const [w, h] = [CW * SMALL, CH * SMALL + LABEL]
  const c = document.createElement('canvas')
  c.width = Math.ceil(Math.min(ACROSS, shown.length) * (w + GAP) + GAP)
  c.height = Math.ceil(Math.ceil(shown.length / ACROSS) * (h + GAP) + GAP)
  const g = c.getContext('2d')!
  g.fillStyle = '#2a1c12'
  g.fillRect(0, 0, c.width, c.height)
  g.font = '15px sans-serif'
  const drawn = await Promise.all(shown.map((p) => picture(p.html, p.cover ? CW : PW, p.cover ? CH : PH, SMALL)))
  drawn.forEach((d, i) => {
    const [x, y] = [GAP + (i % ACROSS) * (w + GAP), GAP + Math.floor(i / ACROSS) * (h + GAP)]
    if (d) g.drawImage(d, x, y + LABEL)
    g.fillStyle = '#f0dfba'
    const left = all.length - shown.length
    g.fillText(i === MOST - 1 && left ? `${shown[i].name}. ${left} more: look {what: "paper", page}` : shown[i].name, x, y + 15)
  })
  // Leather and paper grain as a PNG would be several megabytes.
  return c.toDataURL('image/jpeg', 0.86)
}
