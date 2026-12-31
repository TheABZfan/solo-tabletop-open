import { z } from 'zod'
import { BookSchema } from './book'
import { PenSchema, readWords } from './handwriting'
import { DrawingSchema } from './penStrokes'

/**
 * Letters and papers: things the player's character can hold and read (a letter, a wanted poster, a contract). The GM
 * writes the words; the app draws the paper. One JSON file each in the campaign's handouts/ folder. Everything in
 * the file is what the character can see on the paper: the GM's secrets about it belong in gm-secrets/.
 */

export const HANDOUT_KINDS = ['letter', 'note', 'poster', 'contract', 'page'] as const
export type HandoutKind = (typeof HANDOUT_KINDS)[number] | 'book'
export const HANDOUT_HANDS = ['handwriting', 'print', 'plain'] as const
export const HANDOUT_WEAR = ['clean', 'creased', 'stained', 'burnt', 'bloody', 'folded', 'torn', 'damp'] as const
export type HandoutWear = (typeof HANDOUT_WEAR)[number]
export const PAPER_STOCK = ['rag', 'parchment', 'cheap', 'fine'] as const
export type PaperStock = (typeof PAPER_STOCK)[number]
export const NOTE_SPOTS = ['top', 'side', 'bottom'] as const
export const SEAL_COLORS = ['red', 'black', 'green', 'blue', 'gold', 'white'] as const

export const HandoutSchema = z.object({
  schemaVersion: z.literal(1),
  name: z.string().min(1).max(80),
  kind: z.enum([...HANDOUT_KINDS, 'book']),
  /** The words on the paper. A blank line starts a new paragraph; ~~struck~~, __underlined__, ^put in above^, ##blotted out##. */
  text: z.string().min(1).max(400_000),
  /** Kind "book": its covers and pages. text is then all its words together, kept by the app. */
  book: BookSchema.optional(),
  heading: z.string().max(120).optional(),
  sign: z.string().max(120).optional(),
  hand: z.enum(HANDOUT_HANDS).optional(),
  /** How the one who wrote it writes. Whose hand it is, is the GM's to know (gm-secrets/hands.json). */
  pen: PenSchema.optional(),
  stock: z.enum(PAPER_STOCK).optional(),
  wear: z.union([z.enum(HANDOUT_WEAR), z.array(z.enum(HANDOUT_WEAR)).max(4)]).optional(),
  drawings: z.array(DrawingSchema).max(6).optional(),
  /** What somebody wrote on it later, in their own hand. */
  notes: z.array(z.object({ text: z.string().min(1).max(400), pen: PenSchema.optional(), where: z.enum(NOTE_SPOTS).optional() })).max(5).optional(),
  seal: z.object({ color: z.enum(SEAL_COLORS).optional(), mark: z.string().max(2).optional() }).optional(),
  /** One line about the thing itself: "Creased, damp, and sealed with a plain M." */
  look: z.string().max(200).optional(),
  /** The campaign day it first reached the table. */
  day: z.number().int().min(1).optional(),
  /** The player kept it: it is in their Journal under Letters and papers. */
  kept: z.boolean().optional(),
  /** It has been on their screen: one they didn't keep can still be read again in the Journal. */
  seen: z.boolean().optional(),
  /** Why they no longer has it ("burned", "handed to the magistrate"). The Journal still shows what it said. */
  gone: z.string().max(120).optional()
})
export type Handout = z.infer<typeof HandoutSchema>
export type HandoutView = Omit<Handout, 'schemaVersion'> & { id: string }

export interface HandoutsState {
  /** On the table now, first come first: each waits until the player keeps it or puts it down. */
  open: HandoutView[]
  /** Kept ones, newest first. */
  kept: HandoutView[]
  /** Those they have read and put down, newest first. */
  read: HandoutView[]
}

export const NO_HANDOUTS: HandoutsState = { open: [], kept: [], read: [] }

export type HandoutAction = { type: 'keep' } | { type: 'leave' } | { type: 'show'; to: string } | { type: 'rub'; page: string } | { type: 'write'; page: string; text?: string; at?: [number, number]; lines?: number[][]; tell?: boolean }

/** The lettering a paper gets when the GM doesn't say. */
export function handOf(h: Pick<Handout, 'hand' | 'kind'>): (typeof HANDOUT_HANDS)[number] {
  return h.hand ?? (h.kind === 'letter' || h.kind === 'note' ? 'handwriting' : 'print')
}

export const wearOf = (h: Pick<Handout, 'wear'>): readonly HandoutWear[] => (h.wear === undefined ? [] : Array.isArray(h.wear) ? h.wear : [h.wear])

/** What is on the paper besides its text, in words: later notes and what the drawings say. For the AI player, the plain view and the search. */
export function drawnWords(h: Pick<Handout, 'notes' | 'drawings'>): string {
  const notes = (h.notes ?? []).map((n) => `Written on it later: ${readWords(n.text)}`)
  const drawings = (h.drawings ?? []).map((d) => {
    const said = d.strokes.flatMap((s) => (s.say ? [s.say] : []))
    return said.length ? `There is a drawing on it, marked: ${said.join(', ')}.` : 'There is a drawing on it.'
  })
  return [...notes, ...drawings].join('\n\n')
}
