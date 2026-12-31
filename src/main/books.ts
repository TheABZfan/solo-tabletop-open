import type { z } from 'zod'
import { MarkSchema, allWords, MOST_MARKS, MOST_PAGES, pageKey, withEmpty, type Book, type BookCover, type BookMark, type BookNote, type BookPage, type LooseShape } from '../shared/book'
import type { HandoutAction } from '../shared/handouts'
import { inMood, type Pen } from '../shared/handwriting'
import { TableError } from './jsonStore'
import { showHandout } from './handouts'
import type { Writing } from './hands'
import { slugId } from './places'
import type { Table } from './table'

// Books: the GM's write_book. Kept with the letters and papers, and shown, kept and lost like them (handouts.ts).

type NoteInput = Omit<BookNote, 'pen'> & Writing
type PageInput = Omit<BookPage, 'pen' | 'notes'> & Writing & { notes?: NoteInput[] }
type LooseInput = z.infer<z.ZodObject<typeof LooseShape>> & Writing
export type BookInput = Partial<Omit<Book, 'cover' | 'mine' | 'pages' | 'pen' | 'inside' | 'loose'>> &
  Writing & { id?: string; name?: string; look?: string; show?: boolean; cover?: BookCover; pages?: PageInput[]; take_out?: number[]; inside?: NoteInput[]; loose?: LooseInput }

export interface BookWritten {
  id: string
  name: string
  created: boolean
  shown: boolean
  say: string[]
  /** Places in the book of the pages just written, for the GM's picture. */
  wrote: number[]
}

/** Pages without a number come first, as given; the others by number. New ones take the place of those with the same number. */
export function mergePages(old: BookPage[], given: BookPage[], out: readonly number[] = []): BookPage[] {
  const numbers = given.flatMap((p) => (p.number ? [p.number] : []))
  const twice = numbers.find((n, i) => numbers.indexOf(n) !== i)
  if (twice) throw new TableError(`Page ${twice} is there twice.`)
  const front = given.some((p) => !p.number) ? given.filter((p) => !p.number) : old.filter((p) => !p.number)
  const rest = [...old.filter((p) => p.number && !numbers.includes(p.number) && !out.includes(p.number)), ...given.filter((p) => p.number)]
  return [...front, ...rest.sort((a, b) => a.number! - b.number!)]
}

/** Make a book, or change one: what isn't given stays, and pages given are added to those there (or replace the same number). */
export async function writeBook(t: Table, a: BookInput): Promise<BookWritten> {
  const old = a.id ? t.handouts.get(a.id) : undefined
  if (a.id && !old) t.handouts.checkId(a.id)
  if (old && !old.book) throw new TableError(`"${old.name}" is a paper, not a book: change it with write_handout.`)
  const was = old?.book
  const name = a.name ?? old?.name
  if (!name || (!was && !a.pages?.length)) throw new TableError(a.id && !old ? `There is no book "${a.id}" yet: a new one needs name and pages.` : 'A new book needs name and pages.')

  const say: string[] = []
  const hand = async (w: Writing): Promise<{ pen?: Pen }> => {
    if (!w.writer && !w.mood && !w.pen) return {}
    const r = await t.hands.write({ writer: w.writer, imitates: w.imitates, mood: w.mood, pen: w.pen })
    say.push(...r.say)
    return r.pen ? { pen: r.pen } : {}
  }
  const noted = async (list: NoteInput[]): Promise<BookNote[]> => {
    const done: BookNote[] = []
    for (const { writer, imitates, mood, pen, ...n } of list) done.push({ ...n, ...(await hand({ writer, imitates, mood, pen })) })
    return done
  }

  const own = await hand(a)
  const pen = a.print ? undefined : (own.pen ?? was?.pen)
  const print = a.print ?? (own.pen ? undefined : was?.print) ?? (pen ? undefined : 'fine')
  const pages: BookPage[] = []
  for (const { writer, imitates, mood, pen: said, notes, ...p } of a.pages ?? []) {
    // A mood alone is the book's own writer on another day.
    const own = !writer && !said && mood && !print && pen ? { pen: inMood(pen, mood) } : await hand({ writer, imitates, mood, pen: said })
    pages.push({ ...p, ...own, ...(notes ? { notes: await noted(notes) } : {}) })
  }
  const all = mergePages(was?.pages ?? [], pages, a.take_out)
  if (!all.length) throw new TableError('A book needs at least one page.')
  if (all.length > MOST_PAGES) throw new TableError(`A book holds at most ${MOST_PAGES} written pages, and this makes ${all.length}. Write only those that matter: a jump in page numbers is pages they leaf past.`)
  const book: Book = {
    cover: { ...was?.cover, ...a.cover },
    pages: all,
    ...(print ? { print } : {}),
    ...(pen ? { pen } : {})
  }
  const { empty = was?.empty, age = was?.age, length = was?.length, lining = was?.lining, gilt_edges = was?.gilt_edges } = a
  Object.assign(book, { mine: was?.mine, empty, age, length, lining, gilt_edges, open_at: a.open_at, inside: a.inside ? await noted(a.inside) : was?.inside, loose: was?.loose })
  if (a.loose) {
    const { writer, imitates, mood, pen: said, ...l } = a.loose
    book.loose = { ...l, ...(await hand({ writer, imitates, mood, pen: said })) }
  }

  let id = a.id ?? slugId(name)
  if (!a.id) for (let n = 2; t.handouts.get(id); n++) id = `${slugId(name).slice(0, 60)}-${n}`
  const text = allWords(book)
  await t.handouts.save(id, { ...old, name, kind: 'book', look: a.look ?? old?.look, text: text || name, book, schemaVersion: 1, day: old?.day ?? t.campaign.current?.day ?? 1 })
  // Drawings are for the GM to look at first, as on papers.
  const drawn = !!a.cover?.emblem || !!a.cover?.back_emblem || pages.some((p) => p.drawings?.length)
  const shown = a.show ?? !drawn
  if (shown) await showHandout(t, id)
  return { id, name, created: !old, shown, say: [...new Set(say)], wrote: all.flatMap((p, i) => (pages.includes(p) ? [i] : [])) }
}

/** The GM has it fall open at a page when it is shown. */
export async function openBookAt(t: Table, ref: string, page: number): Promise<void> {
  const { id, item } = t.handouts.find(ref)
  if (!item.book) throw new TableError(`"${item.name}" is not a book.`)
  if (!item.book.pages.some((p) => p.number === page)) throw new TableError(`Page ${page} of "${item.name}" is not written yet: write_book {id: "${id}", pages: [{number: ${page}, ...}]}.`)
  await t.handouts.update(id, (h) => ({ ...h, book: { ...h.book!, open_at: page } }))
}

/** The player writes or sketches in a book they have, in their character's own hand, or rubs out the last thing they put on the page. */
export async function markBook(t: Table, id: string, a: Extract<HandoutAction, { type: 'write' | 'rub' }>): Promise<{ say?: string }> {
  const h = t.handouts.get(id)
  if (!h?.book) throw new TableError('That is not a book.')
  if (!h.kept || h.gone) throw new TableError('You can only write in a book you have.')
  const full = withEmpty(h.book)
  if (!full.pages.some((_, i) => pageKey(full, i) === a.page)) throw new TableError('That page is not in the book.')
  const where = a.page.startsWith('front') ? 'at the front' : `on page ${a.page}`
  const change = (f: (mine: BookMark[]) => BookMark[]): Promise<unknown> =>
    t.handouts.update(id, (x) => {
      const book = { ...x.book!, mine: f(x.book!.mine ?? []) }
      return { ...x, book, text: allWords(book) || x.name }
    })
  if (a.type === 'rub') {
    await change((mine) => mine.filter((_, i) => i !== mine.findLastIndex((m) => m.page === a.page)))
    t.emit('handouts')
    return {}
  }
  const { page, text, at, lines, tell } = a
  const mark = MarkSchema.safeParse({ page, ...(text?.trim() ? { text: text.trim(), at, pen: (await t.hands.write({ writer: t.playerName })).pen } : { lines }) })
  if (!mark.success || (!mark.data.text && !mark.data.lines?.length)) throw new TableError('There is nothing to write.')
  if ((h.book.mine?.length ?? 0) >= MOST_MARKS) throw new TableError('This book is full.')
  await change((mine) => [...mine, mark.data])
  t.emit('handouts')
  const did = mark.data.text ? `"${mark.data.text}"` : ''
  if (tell) return { say: did ? `I write ${where} of "${h.name}": ${did}` : `I sketch something ${where} of "${h.name}" (look paper ${id} shows it).` }
  if (did) await t.events.append('handout', `${t.playerName} writes ${where} of "${h.name}" (${id}): ${did}`)
  return {}
}
