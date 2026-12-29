import type { HandoutView } from '../../shared/handouts'
import { HAND_STYLES } from '../../shared/handwriting'
import { paperClass, paperHtml, stylesOn } from '../../shared/paperHtml'
import css from './paper.css?inline'

/** The fonts as data, since a picture can't fetch anything. Loaded only when the GM looks at a paper. */
const files = import.meta.glob<string>(['./fonts/hands/*.woff2', './fonts/homemade-apple.woff2', './fonts/im-fell-english.woff2'], { query: '?inline', import: 'default' })

async function face(family: string, file: string): Promise<string> {
  const load = files[`./fonts/hands/${file}.woff2`] ?? files[`./fonts/${file}.woff2`]
  return load ? `@font-face{font-family:'${family}';src:url(${await load()}) format('woff2')}` : ''
}

const WIDTH = 640

/** A letter or paper as a PNG, for the GM to look at. */
export async function paperPng(paper: HandoutView): Promise<string | null> {
  const fonts = (await Promise.all([face('Old print', 'im-fell-english'), face('Letter hand', 'homemade-apple'), ...stylesOn(paper).map((s) => face(`Hand ${HAND_STYLES[s].font}`, HAND_STYLES[s].font))])).join('')
  const box = document.createElement('div')
  box.className = paperClass(paper)
  box.style.cssText = `position:fixed;left:-3000px;top:0;width:${WIDTH}px`
  box.innerHTML = paperHtml(paper, 'look')
  document.body.append(box)
  try {
    // The fonts this paper uses decide how high it is.
    await document.fonts.load("20px 'Old print'")
    await Promise.all(stylesOn(paper).map((s) => document.fonts.load(`20px 'Hand ${HAND_STYLES[s].font}'`)))
    const height = Math.min(4000, Math.ceil(box.getBoundingClientRect().height))
    box.style.cssText = `width:${WIDTH}px`
    const body = new XMLSerializer().serializeToString(box)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH + 40}" height="${height + 40}"><style>${fonts}${css}</style><foreignObject x="20" y="20" width="${WIDTH}" height="${height + 20}">${body}</foreignObject></svg>`
    // A data address, not a blob: a canvas may not be read back after drawing HTML from a blob.
    const img = new Image()
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
    await img.decode()
    // Data fonts inside a picture can come a moment after the picture itself.
    await new Promise((r) => setTimeout(r, 150))
    const c = document.createElement('canvas')
    c.width = WIDTH + 40
    c.height = height + 40
    const g = c.getContext('2d')!
    g.fillStyle = '#2a1c12'
    g.fillRect(0, 0, c.width, c.height)
    g.drawImage(img, 0, 0)
    return c.toDataURL('image/png')
  } finally {
    box.remove()
  }
}
