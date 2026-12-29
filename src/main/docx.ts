import { promises as fs } from 'node:fs'
import { readZipEntry, ZipError } from './zip'

/**
 * Word (.docx) and PDF files as Markdown text, for the world lore index. Never runs anything from the file:
 * a .docx is read as a zip of XML, a PDF through pdf.js's text layer.
 */

export class ConvertError extends Error {}

const MAX_FILE = 40 * 1024 * 1024

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
function unxml(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''
    }
    return ENTITIES[e.toLowerCase()] ?? m
  })
}

const attr = (xml: string, name: string): string | null => {
  const m = new RegExp(`${name}="([^"]*)"`).exec(xml)
  return m ? m[1] : null
}

/** Paragraph style id → heading level, from word/styles.xml ("heading 1"…, "Title"). */
function headingStyles(stylesXml: string): Map<string, number> {
  const out = new Map<string, number>()
  for (const m of stylesXml.matchAll(/<w:style\b([^>]*)>([\s\S]*?)<\/w:style>/g)) {
    const id = attr(m[1], 'w:styleId')
    const name = /<w:name w:val="([^"]*)"/.exec(m[2])?.[1]?.toLowerCase() ?? ''
    if (!id) continue
    const h = /^heading\s*([1-6])$/.exec(name)
    if (h) out.set(id, Number(h[1]))
    else if (name === 'title') out.set(id, 1)
    else {
      const lvl = /<w:outlineLvl w:val="(\d)"/.exec(m[2])
      if (lvl && Number(lvl[1]) < 6) out.set(id, Number(lvl[1]) + 1)
    }
  }
  return out
}

const on = (rPr: string, tag: string): boolean => {
  const m = new RegExp(`<w:${tag}(\\s[^>]*)?/>`).exec(rPr)
  if (!m) return false
  const v = m[1] ? attr(m[1], 'w:val') : null
  return v === null || !/^(0|false|off|none)$/i.test(v)
}

interface Run {
  text: string
  b: boolean
  i: boolean
}

function runsOf(pXml: string): Run[] {
  const runs: Run[] = []
  for (const m of pXml.matchAll(/<w:r\b[^>]*>([\s\S]*?)<\/w:r>/g)) {
    const body = m[1]
    const rPr = /<w:rPr>([\s\S]*?)<\/w:rPr>/.exec(body)?.[1] ?? ''
    let text = ''
    for (const t of body.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:t(?:\s[^>]*)?\/>|<w:(tab|br|cr)\b[^>]*\/>|<w:noBreakHyphen\/>/g)) {
      if (t[1] !== undefined) text += unxml(t[1])
      else if (t[2] === 'tab') text += '\t'
      else if (t[2] === 'br' || t[2] === 'cr') text += '\n'
      else if (t[0].startsWith('<w:noBreakHyphen')) text += '-'
    }
    if (text) runs.push({ text, b: on(rPr, 'b'), i: on(rPr, 'i') })
  }
  return runs
}

/** Markdown for a list of runs: bold and italic marks around the words (not the spaces). */
function inline(runs: Run[]): string {
  const merged: Run[] = []
  for (const r of runs) {
    const last = merged[merged.length - 1]
    if (last && last.b === r.b && last.i === r.i) last.text += r.text
    else merged.push({ ...r })
  }
  // "**Legatus**<tab or two spaces>Commander…": a bold term set apart from its text reads as "Legatus — Commander…".
  if (merged.length > 1 && merged[0].b && !merged[1].b && (/(\t| {2,})$/.test(merged[0].text) || /^\t/.test(merged[1].text))) {
    merged[0].text = merged[0].text.replace(/[\t ]+$/, '')
    merged[1].text = ` — ${merged[1].text.replace(/^[\t ]+/, '')}`
  }
  let out = ''
  merged.forEach((r) => {
    let t = r.text.replace(/\n/g, ' \n')
    t = t.replace(/\t+/g, ' ')
    const mark = r.b && r.i ? '***' : r.b ? '**' : r.i ? '*' : ''
    if (!mark || !t.trim()) {
      out += t
      return
    }
    const lead = /^\s*/.exec(t)![0]
    const trail = /\s*$/.exec(t)![0]
    out += `${lead}${mark}${t.trim()}${mark}${trail}`
  })
  return out.replace(/[  ]+\n/g, '\n').replace(/ {2,}/g, ' ').trim()
}

function cellText(tcXml: string): string {
  const parts: string[] = []
  for (const p of tcXml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)) {
    const t = inline(runsOf(p[1]))
    if (t) parts.push(t)
  }
  return parts.join(' ').replace(/\|/g, '\\|').replace(/\n/g, ' ')
}

function table(tblXml: string): string {
  const rows: string[][] = []
  for (const tr of tblXml.matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g)) {
    const cells = [...tr[1].matchAll(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g)].map((c) => cellText(c[1]))
    if (cells.length) rows.push(cells)
  }
  if (!rows.length) return ''
  const n = Math.max(...rows.map((r) => r.length))
  const pad = (r: string[]): string => `| ${[...r, ...Array(n - r.length).fill('')].join(' | ')} |`
  return [pad(rows[0]), `|${' --- |'.repeat(n)}`, ...rows.slice(1).map(pad)].join('\n')
}

/** The Markdown text of a Word document's XML (word/document.xml), given its styles. */
export function docxXmlToMarkdown(documentXml: string, stylesXml = ''): string {
  const heads = headingStyles(stylesXml)
  const body = /<w:body>([\s\S]*)<\/w:body>/.exec(documentXml)?.[1] ?? documentXml
  const blocks: { text: string; list: boolean }[] = []
  for (const m of body.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:p\b[^>]*\/>|<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)) {
    const x = m[0]
    if (x.startsWith('<w:tbl')) {
      const t = table(x)
      if (t) blocks.push({ text: t, list: false })
      continue
    }
    const pPr = /<w:pPr>([\s\S]*?)<\/w:pPr>/.exec(x)?.[1] ?? ''
    const style = /<w:pStyle w:val="([^"]*)"/.exec(pPr)?.[1]
    const outline = /<w:outlineLvl w:val="(\d)"/.exec(pPr)?.[1]
    const level = (style && heads.get(style)) ?? (outline !== undefined && Number(outline) < 6 ? Number(outline) + 1 : 0)
    const runs = runsOf(x)
    if (level) {
      const t = runs
        .map((r) => r.text)
        .join('')
        .replace(/\s+/g, ' ')
        .trim()
      if (t) blocks.push({ text: `${'#'.repeat(level)} ${t}`, list: false })
      continue
    }
    const t = inline(runs)
    if (!t) continue
    const list = /<w:numPr>/.test(pPr) || (style ? /^list/i.test(style) : false)
    blocks.push({ text: list ? `- ${t.replace(/\n/g, ' ')}` : t, list })
  }
  let out = ''
  blocks.forEach((b, i) => {
    if (i) out += b.list && blocks[i - 1].list ? '\n' : '\n\n'
    out += b.text
  })
  return out.trim() + '\n'
}

export async function docxToMarkdown(file: string): Promise<string> {
  const st = await fs.stat(file)
  if (st.size > MAX_FILE) throw new ConvertError('The file is bigger than 40 MB.')
  const buf = await fs.readFile(file)
  try {
    const doc = await readZipEntry(buf, 'word/document.xml')
    if (!doc) throw new ConvertError('This is not a Word document (no word/document.xml).')
    const styles = await readZipEntry(buf, 'word/styles.xml')
    return docxXmlToMarkdown(doc.toString('utf8'), styles?.toString('utf8') ?? '')
  } catch (err) {
    if (err instanceof ZipError) throw new ConvertError(`This Word file can't be read: ${err.message}`)
    throw err
  }
}

// ---------------------------------------------------------------- PDF

type PdfJs = {
  getDocument(o: { data: Uint8Array; isEvalSupported?: boolean; useSystemFonts?: boolean; disableFontFace?: boolean; verbosity?: number }): {
    promise: Promise<{ numPages: number; getPage(n: number): Promise<{ getTextContent(): Promise<{ items: { str?: string; hasEOL?: boolean; transform?: number[] }[] }> }>; destroy(): Promise<void> }>
  }
}

let pdfjs: Promise<PdfJs> | null = null
function loadPdfJs(): Promise<PdfJs> {
  // pdf.js is an ES module; the main process is CommonJS, so it is loaded when first needed.
  pdfjs ??= (new Function('m', 'return import(m)') as (m: string) => Promise<PdfJs>)('pdfjs-dist/legacy/build/pdf.mjs')
  return pdfjs
}

/** The text layer of a PDF, one "## Page N" heading per page unless the text has its own all-caps headings. */
export async function pdfToMarkdown(file: string, maxPages = 2000): Promise<string> {
  const st = await fs.stat(file)
  if (st.size > MAX_FILE * 4) throw new ConvertError('The PDF is bigger than 160 MB.')
  const lib = await loadPdfJs()
  const data = new Uint8Array(await fs.readFile(file))
  let doc
  try {
    doc = await lib.getDocument({ data, isEvalSupported: false, useSystemFonts: false, disableFontFace: true, verbosity: 0 }).promise
  } catch (err) {
    throw new ConvertError(`This PDF can't be read: ${err instanceof Error ? err.message : String(err)}`)
  }
  const pages: string[] = []
  try {
    const n = Math.min(doc.numPages, maxPages)
    for (let i = 1; i <= n; i++) {
      const page = await doc.getPage(i)
      const tc = await page.getTextContent()
      let text = ''
      let lastY: number | null = null
      for (const it of tc.items) {
        const y = it.transform?.[5] ?? null
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 2 && !text.endsWith('\n')) text += '\n'
        text += it.str ?? ''
        if (it.hasEOL) text += '\n'
        lastY = y
      }
      pages.push(text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim())
    }
  } finally {
    await doc.destroy().catch(() => undefined)
  }
  return pages.map((p, i) => `<!-- page ${i + 1} -->\n${p}`).join('\n\n') + '\n'
}
