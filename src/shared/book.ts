import { z } from 'zod'
import { PenSchema, readWords, type HandStyle, type Pen } from './handwriting'
import { DrawingSchema } from './penStrokes'

/**
 * A book: covers and pages, kept as one of the papers (handouts/<id>.json, kind "book"). The GM writes only the pages that matter; the
 * rest of a thick book is there to be leafed past, and more can be written later when the player looks something up.
 * Everything in it can be read by the player, like any paper.
 */

export const COVER_KINDS = ['calf', 'red-leather', 'black-leather', 'green-cloth', 'blue-cloth', 'vellum', 'wood', 'scales'] as const
export const COVER_METALS = ['gold', 'silver', 'copper', 'none'] as const
export const COVER_FRAMES = ['none', 'lines', 'corners', 'diamond'] as const
export const COVER_WEAR = ['new', 'used', 'worn', 'battered'] as const
/** From white, through yellow, to brown. */
export const PAPER_AGES = ['white', 'ivory', 'cream', 'yellow', 'tan', 'brown'] as const
export const LININGS = ['plain', 'marbled', 'black'] as const
export const STAIN_KINDS = ['water', 'wine', 'cup', 'ink', 'grease', 'wax', 'mould', 'blood', 'soot', 'mud'] as const
export const STAIN_SIZES = ['small', 'medium', 'large'] as const

/** Lettering for titles: what the GM calls it, and its font. "handwritten" is the writer's own hand. */
export const TITLE_FONTS = {
  roman: 'Cinzel',
  ornate: 'Cinzel Decorative',
  'small-capitals': 'Cormorant SC',
  printed: 'Old print',
  fine: 'EB Garamond',
  storybook: 'Almendra',
  blackletter: 'UnifrakturCook',
  'rough-blackletter': 'Pirata One',
  arcane: 'Metamorphous',
  carved: 'Hand uncial-antiqua',
  scribe: 'Hand fondamento',
  noble: 'Hand pinyon-script'
} as const
export type TitleFont = keyof typeof TITLE_FONTS | 'handwritten'
export const TITLE_FONT_NAMES: [TitleFont, ...TitleFont[]] = ['handwritten', ...(Object.keys(TITLE_FONTS) as (keyof typeof TITLE_FONTS)[])]
export const PRINTS = { fine: 'EB Garamond', old: 'Old print' } as const

const Hundredth = z.number().min(-5).max(100)
export const StainSchema = z
  .object({
    kind: z.enum(STAIN_KINDS),
    size: z.enum(STAIN_SIZES).optional(),
    /** Its middle, in hundredths of the page across and down. */
    at: z.tuple([Hundredth, Hundredth]).optional(),
    /** It went through to the other side of the leaf. */
    soaks: z.boolean().optional()
  })
  .strict()
export type Stain = z.infer<typeof StainSchema>

/** Something written on a page by hand, anywhere on it. The GM's tool takes a writer instead of a pen. */
export const NoteShape = {
  text: z.string().min(1).max(400),
  at: z.tuple([Hundredth, Hundredth]).optional(),
  /** Hundredths of the page. */
  width: z.number().min(12).max(96).optional(),
  turn: z.number().min(-30).max(30).optional()
}
const NoteSchema = z.object({ ...NoteShape, pen: PenSchema.optional() })
export type BookNote = z.infer<typeof NoteSchema>

export const PageShape = {
  /** The number printed on it. A jump in numbers is pages nobody has read. None: the title page and the like, at the front. */
  number: z.number().int().min(1).max(2000).optional(),
  /** What "Look up" calls it. */
  find: z.string().max(60).optional(),
  title: z.string().max(120).optional(),
  heading: z.string().max(120).optional(),
  text: z.string().max(2400).optional(),
  sign: z.string().max(120).optional(),
  /** A large red first letter. */
  big_letter: z.boolean().optional(),
  centered: z.boolean().optional(),
  drawings: z.array(DrawingSchema).max(4).optional(),
  stains: z.array(StainSchema).max(6).optional(),
  /** The bottom of the leaf is torn off. */
  torn: z.boolean().optional()
}
const PageSchema = z.object({ ...PageShape, pen: PenSchema.optional(), notes: z.array(NoteSchema).max(5).optional() })
export type BookPage = z.infer<typeof PageSchema>

const CoverDrawing = DrawingSchema.omit({ where: true, at: true })
export const CoverShape = {
  kind: z.enum(COVER_KINDS).optional(),
  title: z.string().max(90).optional(),
  /** The author, or a second line. */
  under: z.string().max(80).optional(),
  font: z.enum(TITLE_FONT_NAMES).optional(),
  metal: z.enum(COVER_METALS).optional(),
  frame: z.enum(COVER_FRAMES).optional(),
  emblem: CoverDrawing.optional(),
  corners: z.boolean().optional(),
  clasp: z.boolean().optional(),
  wear: z.enum(COVER_WEAR).optional(),
  back_text: z.string().max(160).optional(),
  back_emblem: CoverDrawing.optional()
}
export const CoverSchema = z.object(CoverShape)
export type BookCover = z.infer<typeof CoverSchema>

export const LooseShape = {
  /** The number of the page it lies on; none: the first page. */
  page: z.number().int().min(1).max(2000).optional(),
  text: z.string().min(1).max(900),
  sign: z.string().max(120).optional()
}
export const MOST_PAGES = 80

/** What the player themselves wrote or drew in a book they have. Apart from the pages, so that nothing the GM changes wipes it out. */
export const MarkSchema = z.object({
  /** pageKey of the page it is on. */
  page: z.string().max(12),
  text: z.string().min(1).max(600).optional(),
  at: z.tuple([Hundredth, Hundredth]).optional(),
  pen: PenSchema.optional(),
  /** Lines of a sketch: x, y, x, y... in hundredths of the page. */
  lines: z.array(z.array(z.number().min(-5).max(105)).min(4).max(800)).max(150).optional()
})
export type BookMark = z.infer<typeof MarkSchema>
export const MOST_MARKS = 500

export const BookSchema = z.object({
  cover: CoverSchema,
  age: z.enum(PAPER_AGES).optional(),
  /** Printed in this type; written by hand when there is a pen instead. */
  print: z.enum(['fine', 'old']).optional(),
  pen: PenSchema.optional(),
  /** How many pages it has in all, written or not. */
  length: z.number().int().min(1).max(2000).optional(),
  lining: z.enum(LININGS).optional(),
  gilt_edges: z.boolean().optional(),
  /** Written inside the front cover. */
  inside: z.array(NoteSchema).max(3).optional(),
  loose: z.object({ ...LooseShape, pen: PenSchema.optional() }).optional(),
  /** It falls open at this page. */
  open_at: z.number().int().min(1).max(2000).optional(),
  /** The pages nobody wrote on are empty, for the player to fill: a journal, not a book they leaf through. */
  empty: z.boolean().optional(),
  mine: z.array(MarkSchema).max(MOST_MARKS).optional(),
  pages: z.array(PageSchema).min(1).max(MOST_PAGES)
})
export type Book = z.infer<typeof BookSchema>

/** What a page is called through every change of the book: its number, or its place among those at the front. */
export const pageKey = (b: Book, i: number): string => (b.pages[i]?.number ? String(b.pages[i].number) : `front ${i}`)
export const marksOn = (b: Book, i: number): BookMark[] => (b.mine ?? []).filter((m) => m.page === pageKey(b, i))

/** An empty book with the pages they can turn to: those written on, and the next four clean ones. */
export function withEmpty(b: Book): Book {
  if (!b.empty) return b
  const used = new Set(b.pages.flatMap((p) => p.number ?? []))
  const last = Math.max(0, ...used, ...(b.mine ?? []).map((m) => Number(m.page) || 0))
  const pages = [...b.pages]
  for (let n = 1; n <= Math.min(last + 4, b.length ?? 200); n++) if (!used.has(n)) pages.push({ number: n })
  return { ...b, pages: pages.sort((x, y) => (x.number ?? 0) - (y.number ?? 0)) }
}

export const ageOf = (b: Pick<Book, 'age'>): number => PAPER_AGES.indexOf(b.age ?? 'ivory')
export const wearLevel = (c: BookCover): number => COVER_WEAR.indexOf(c.wear ?? 'used')

/** The styles of handwriting in a book, for its fonts. */
export function bookHands(b: Book): HandStyle[] {
  const pens: (Pen | undefined)[] = [b.pen, b.loose?.pen, ...(b.inside ?? []).map((n) => n.pen), ...b.pages.flatMap((p) => [p.pen, ...(p.notes ?? []).map((n) => n.pen)])]
  return [...new Set(pens.flatMap((p) => (p ? [p.style] : [])))]
}

const pageWords = (p: BookPage, mine: BookMark[]): string => {
  const said = (p.drawings ?? []).flatMap((d) => d.strokes.flatMap((s) => (s.say ? [s.say] : [])))
  return [
    p.title,
    p.heading,
    p.text && readWords(p.text),
    p.sign,
    p.drawings?.length ? `There is a drawing${said.length ? `, marked: ${said.join(', ')}` : ''}.` : '',
    ...(p.notes ?? []).map((n) => `Written in it later: ${readWords(n.text)}`),
    ...mine.map((m) => (m.text ? `Added by the reader: ${m.text}` : ''))
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** Every page with something on it, in easy words: for the plain view, the search and the AI player. */
export const bookText = (b: Book): { number?: number; words: string }[] =>
  [
    ...(b.inside?.length ? [{ words: b.inside.map((n) => `Written inside the cover: ${readWords(n.text)}`).join('\n\n') }] : []),
    ...withEmpty(b).pages.map((p, i, all) => ({ ...(p.number ? { number: p.number } : {}), words: pageWords(p, marksOn({ ...b, pages: all }, i)) })),
    ...(b.loose ? [{ words: `A loose paper lies in it: ${readWords(b.loose.text)}${b.loose.sign ? `\n\n${b.loose.sign}` : ''}` }] : [])
  ].filter((p) => p.words)

/** The same in one piece, as it is kept with the other papers. */
export const allWords = (b: Book): string =>
  bookText(b)
    .map((p) => (p.number ? `[page ${p.number}]\n${p.words}` : p.words))
    .join('\n\n')

/** A page as it lies in the book: long ones run on over several. */
export interface Piece {
  page: number
  text: string
  /** Not the first piece: only text. */
  more?: boolean
  /** The letters are a little smaller, so that it all fits. */
  small?: boolean
}
export type Side = Piece | 'blank' | 'unread'
export interface BookLeaf {
  front: Side
  back: Side
  /** Leafed past, never stopped at. */
  filler: boolean
  /** How many leaves it stands for. */
  weight: number
}

/** Leaves of unread pages between two places: enough to see them go by. */
const passing = (pages: number): BookLeaf[] => {
  const real = Math.floor(pages / 2)
  const shown = Math.min(5, real)
  return Array.from({ length: shown }, () => ({ front: 'unread', back: 'unread', filler: true, weight: real / shown }))
}

/** The pages on their leaves: odd numbers to the right, as in every book. */
export function bookLeaves(b: Book, pieces: Piece[] = b.pages.map((p, page) => ({ page, text: p.text ?? '' }))): BookLeaf[] {
  const leaves: BookLeaf[] = []
  let front: Side | null = null
  const put = (s: Side): void => {
    if (front === null) front = s
    else {
      leaves.push({ front, back: s, filler: false, weight: 1 })
      front = null
    }
  }
  let last = 0
  for (const piece of pieces) {
    const no = piece.more ? undefined : b.pages[piece.page].number
    if (no) {
      let gap = no - last - 1
      const wantsRight = no % 2 === 1
      if (gap > 0) {
        if (front !== null) {
          put('unread')
          gap--
        }
        if (!wantsRight) gap--
        leaves.push(...passing(gap))
        if (!wantsRight) put('unread')
      } else if (wantsRight === (front !== null)) put('blank')
      last = no
    }
    put(piece)
  }
  const rest = (b.length ?? 0) - last
  if (front !== null) put(rest > 0 && last ? 'unread' : 'blank')
  if (last) leaves.push(...passing(rest - 1))
  return leaves
}

/** How thick the pages lie, in the units of the drawn book (a page is 5 wide). */
export const bookThickness = (b: Book, leaves: number): number => Math.min(1.35, 0.2 + Math.sqrt(Math.max(b.length ?? 0, ...b.pages.map((p) => p.number ?? 0), leaves * 2)) * 0.042)
