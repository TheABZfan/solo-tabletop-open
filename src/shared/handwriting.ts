import { z } from 'zod'
import { seeded, wander } from './penStrokes'

/**
 * How people write by hand. A pen is one person's way of writing: a style of letters and their own size, slant, unsteadiness, ink
 * and pressure. The letters come from a font, but no two are alike on the paper: words wander off the line, letters
 * lean, the quill runs dry, and a filter (`inkFilter`) bends every letter a little differently.
 */

interface Style {
  font: string
  size: number
  /** Letters touch each other: only whole words may move. */
  joined: boolean
  line: number
  /** Who writes like this, for the GM. */
  who: string
}
const S = (font: string, size: number, joined: boolean, line: number, who: string): Style => ({ font, size, joined, line, who })

export const HAND_STYLES = {
  clerk: S('homemade-apple', 19, true, 2.05, 'practised and round; clerks, shopkeepers'),
  schooled: S('cedarville-cursive', 24, true, 1.55, 'neat joined letters as taught at school'),
  quick: S('nothing-you-could-do', 22, false, 1.75, 'light and fast; travellers, reporters'),
  scrawl: S('reenie-beanie', 31, false, 1.12, 'a rough scrawl; smugglers, drunks'),
  loose: S('zeyada', 32, false, 1.12, 'loose and airy; artists, the young'),
  child: S('gaegu', 29, false, 1.35, 'a child, or somebody new to letters'),
  careful: S('schoolbell', 25, false, 1.5, 'round separate letters; a teacher, an honest farmer'),
  plain: S('architects-daughter', 21, false, 1.65, 'upright and clear; builders, engineers'),
  slanted: S('la-belle-aurore', 26, true, 1.45, 'slanted and educated; scholars, doctors'),
  elegant: S('pinyon-script', 33, true, 1.25, 'fine copperplate; the nobility'),
  courtly: S('petit-formal-script', 19, true, 1.9, 'formal and even; courts, invitations'),
  antique: S('meddon', 18, true, 2.3, 'old-fashioned flourishes; the very old, old deeds'),
  spidery: S('ruthie', 35, true, 1.1, 'thin and spidery; recluses, the frail'),
  fine: S('dawning-of-a-new-day', 29, true, 1.3, 'small and delicate; private letters'),
  soldier: S('covered-by-your-grace', 28, false, 1.25, 'blunt and firm; soldiers, sailors'),
  capitals: S('rock-salt', 18, false, 2.25, 'rough capitals; threats, brutes'),
  narrow: S('sue-ellen-francisco', 30, false, 1.2, 'tall and squeezed; misers, bookkeepers'),
  bold: S('beth-ellen', 20, true, 1.8, 'heavy and sure of itself; captains, merchants'),
  brisk: S('marck-script', 26, true, 1.35, 'brisk and businesslike; officers, lawyers'),
  monk: S('fondamento', 23, false, 1.45, "a scribe's book hand; monks, wizards"),
  runic: S('uncial-antiqua', 21, false, 1.55, 'old carved-looking letters; dwarves, druids'),
  cramped: S('kristi', 35, false, 1.02, 'tall, cramped and nervous; plotters')
} as const satisfies Record<string, Style>
export type HandStyle = keyof typeof HAND_STYLES
export const HAND_NAMES = Object.keys(HAND_STYLES) as [HandStyle, ...HandStyle[]]

export const INKS = { brown: '#33210f', black: '#1d1b1a', blue: '#1d2a55', red: '#7c1d14', green: '#23472c', purple: '#47265a', faded: '#6d5434', pencil: '#4a4745', charcoal: '#26221f', blood: '#6b120d' } as const
export type Ink = keyof typeof INKS
export const INK_NAMES = Object.keys(INKS) as [Ink, ...Ink[]]

export const MOODS = ['calm', 'careful', 'hurried', 'unsteady', 'trembling'] as const
export type Mood = (typeof MOODS)[number]

/** What the GM may say about somebody's handwriting. */
export const PenChoiceSchema = z.object({
  style: z.enum(HAND_NAMES).optional(),
  ink: z.enum(INK_NAMES).optional(),
  size: z.number().min(0.75).max(1.4).optional(),
  slant: z.number().min(-14).max(14).optional(),
  shake: z.number().min(0).max(1).optional()
})
export type PenChoice = z.infer<typeof PenChoiceSchema>

export const PenSchema = PenChoiceSchema.extend({
  style: z.enum(HAND_NAMES),
  /** Heavier strokes, in pixels. */
  press: z.number().min(0).max(1).optional(),
  /** Letters further apart, in pixels. */
  wide: z.number().min(-1).max(3).optional(),
  /** Lines that climb (or sink), in degrees. */
  climb: z.number().min(-2).max(2).optional(),
  /** How fast the ink runs out. */
  dry: z.number().min(0).max(3).optional(),
  /** A shiver in every stroke: old age, fear, or slow copying. */
  tremble: z.boolean().optional()
})
export type Pen = z.infer<typeof PenSchema>

const round = (n: number): number => Math.round(n * 100) / 100
const within = (n: number, lo: number, hi: number): number => round(Math.min(hi, Math.max(lo, n)))
const nameKey = (name: string): string => name.trim().toLowerCase()

/** Somebody's handwriting: what the GM said of it, and the rest from their name. `taken`: styles others already write in. */
export function penFor(name: string, said: PenChoice = {}, taken: readonly HandStyle[] = []): Pen {
  const r = seeded(`pen ${nameKey(name)}`)
  // Never by chance a child, a book hand or threatening capitals: those say something about the writer.
  const usual = HAND_NAMES.filter((s) => !['child', 'capitals', 'monk', 'runic', 'antique'].includes(s))
  const free = usual.filter((s) => !taken.includes(s))
  const from = free.length ? free : usual
  const style = said.style ?? from[Math.floor(r() * from.length)]
  const own = { size: 0.92 + r() * 0.2, slant: (r() - 0.4) * 9, shake: 0.15 + r() * 0.35, press: r() < 0.4 ? r() * 0.45 : 0, wide: r() * 0.9 - 0.2, climb: (r() - 0.45) * 1.3, dry: 1 + r() }
  return {
    style,
    ink: said.ink ?? 'brown',
    size: round(said.size ?? own.size),
    slant: round(said.slant ?? own.slant),
    shake: round(said.shake ?? (style === 'elegant' || style === 'courtly' || style === 'monk' ? own.shake * 0.35 : style === 'child' ? 0.85 : own.shake)),
    press: round(own.press),
    // Joined letters come apart when they are spread.
    wide: HAND_STYLES[style].joined ? 0 : round(own.wide),
    climb: round(own.climb),
    dry: round(own.dry)
  }
}

/** The same person's writing on a bad day. */
export function inMood(pen: Pen, mood: Mood | undefined): Pen {
  const shake = pen.shake ?? 0.3
  if (mood === 'careful') return { ...pen, shake: round(shake * 0.4), climb: 0 }
  if (mood === 'hurried') return { ...pen, shake: within(shake + 0.3, 0, 1), slant: within((pen.slant ?? 0) + 3, -14, 14), dry: 2.3 }
  if (mood === 'unsteady') return { ...pen, shake: 1, climb: within((pen.climb ?? 0) * 2 - 0.8, -2, 2) }
  if (mood === 'trembling') return { ...pen, shake: within(shake + 0.15, 0, 1), tremble: true }
  return pen
}

/** Somebody copying another's hand: the same letters, but drawn slowly, and with a little of the copier's own habits left in. */
export function forged(of: Pen, by: Pen): Pen {
  const lean = (by.slant ?? 0) >= (of.slant ?? 0) ? 1 : -1
  return {
    ...of,
    slant: within((of.slant ?? 0) + lean * 6, -14, 14),
    size: within((of.size ?? 1) * ((by.size ?? 1) >= (of.size ?? 1) ? 1.06 : 0.94), 0.75, 1.4),
    shake: round((of.shake ?? 0.3) * 0.5),
    climb: 0,
    press: by.press,
    tremble: true
  }
}

export const inkColor = (pen: Pick<Pen, 'ink'>): string => INKS[pen.ink ?? 'brown']
export const penFont = (s: HandStyle): string => `Hand ${HAND_STYLES[s].font}`

export function penCss(pen: Pen): string {
  const s = HAND_STYLES[pen.style]
  const size = s.size * (pen.size ?? 1)
  return `font-family:'${penFont(pen.style)}','Letter hand',Georgia,serif;font-size:${round(size)}px;line-height:${s.line};color:${inkColor(pen)};letter-spacing:${pen.wide ?? 0}px;word-spacing:${s.joined || pen.style === 'capitals' || pen.style === 'runic' ? 0.2 : 0}em;-webkit-text-stroke:${pen.press ?? 0}px currentColor`
}

/** Grain of a quill or pencil: gaps in the ink. */
export const grain = (from: string, dry: number, seed: number): string =>
  `<feTurbulence type="fractalNoise" baseFrequency=".5" numOctaves="2" seed="${seed}" result="c"/><feColorMatrix in="c" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${-round(dry)} ${round(1.25 + dry * 0.42)}" result="g"/><feComposite in="${from}" in2="g" operator="in"/>`

const bend = (from: string, freq: string, octaves: number, scale: number, seed: number, as: string): string =>
  `<feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="${octaves}" seed="${seed}" result="n${as}"/><feDisplacementMap in="${from}" in2="n${as}" scale="${round(scale)}" xChannelSelector="R" yChannelSelector="G" result="${as}"/>`

/** The filter that makes every letter its own. Without a pen: worn printer's type. */
export function inkFilter(id: string, pen: Pen | null, seed: number): string {
  const k = pen?.shake ?? 0.3
  // Small joined letters are lost sooner than large separate ones.
  const much = pen && HAND_STYLES[pen.style].joined ? 0.72 : 1
  const box = `<filter id="${id}" x="-4%" y="-12%" width="108%" height="124%" color-interpolation-filters="sRGB">`
  if (!pen) return `${box}${bend('SourceGraphic', '.12', 1, 1.3, seed, 'e')}${grain('e', 1.1, seed + 3)}</filter>`
  return `${box}${bend('SourceGraphic', '.022 .03', 2, (4 + k * 9) * much, seed, 'd')}${bend('d', pen.tremble ? '.14' : '.09', 1, (1.2 + k * 1.6) * much + (pen.tremble ? 1.1 : 0), seed + 9, 'e')}${grain('e', pen.ink === 'pencil' || pen.ink === 'charcoal' ? 2.4 : (pen.dry ?? 1.6), seed + 3)}</filter>`
}

// ---------------------------------------------------------------- words

/** What was done to words on the paper: ~~struck out~~, __underlined__, ^squeezed in above^, ##blotted out##. */
export type Mark = 'struck' | 'under' | 'added' | 'blotted'
const MARKS: [string, Mark][] = [
  ['~~', 'struck'],
  ['__', 'under'],
  ['##', 'blotted'],
  ['^', 'added']
]
const MARKED = /(~~|__|##|\^)(?=[^\s~_#^])([^\n]*?[^\s~_#^])\1/g

/** One line of text in pieces, each with its mark. A row of dashes or underscores is left alone. */
export function markedParts(line: string): { text: string; mark?: Mark }[] {
  const out: { text: string; mark?: Mark }[] = []
  let at = 0
  for (const m of line.matchAll(MARKED)) {
    if (m.index > at) out.push({ text: line.slice(at, m.index) })
    out.push({ text: m[2], mark: MARKS.find(([s]) => s === m[1])![1] })
    at = m.index + m[0].length
  }
  if (at < line.length) out.push({ text: line.slice(at) })
  return out
}

/** The words as somebody would read them out: nothing struck or blotted, for the AI player and the search. */
export const readWords = (text: string): string =>
  text.replace(/[^\n]+/g, (line) =>
    markedParts(line)
      .map((p) => (p.mark === 'struck' ? `(crossed out: ${p.text})` : p.mark === 'blotted' ? '(blotted out)' : p.text))
      .join('')
  )

export const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Above this many letters only whole words lean: a long paper would be thousands of pieces. */
const EVERY_LETTER = 2500

const n1 = (n: number): string => n.toFixed(1)

/** One paragraph (its lines) as HTML. Without a pen it is print: the marks are drawn, the letters stand straight. */
export function writeLines(lines: string[], pen: Pen | null, seed: string, letters = true): string {
  const r = seeded(seed)
  const drift = wander(`${seed} drift`)
  const big = wander(`${seed} big`)
  const k = pen?.shake ?? 0
  const joined = !pen || HAND_STYLES[pen.style].joined
  let i = 0
  let ink = 1 - r() * 0.3
  const word = (w: string): string => {
    if (!pen) return `<span class="w">${escapeHtml(w)}</span>`
    i++
    // The quill is dipped again when the line gets too pale.
    ink -= 0.035 + r() * 0.03
    if (ink < 0.45) ink = 1
    const inner =
      joined || !letters
        ? escapeHtml(w)
        : [...w].map((c) => `<b style="transform:translateY(${n1((r() - 0.5) * k * 5)}px) rotate(${n1((r() - 0.5) * k * 14)}deg) scale(${(1 + (r() - 0.5) * k * 0.35).toFixed(2)})">${escapeHtml(c)}</b>`).join('')
    const strong = pen.ink === 'pencil' ? 0.74 : 0.62 + 0.38 * ink
    return `<span class="w" style="opacity:${strong.toFixed(2)};transform:translateY(${n1(drift(i * 0.3) * (1.2 + k * 6))}px) rotate(${n1((r() - 0.5) * (1 + k * 5))}deg) skewX(${n1(-(pen.slant ?? 0))}deg) scale(${(1 + big(i * 0.3) * (0.03 + k * 0.12)).toFixed(3)})">${inner}</span>`
  }
  const run = (s: string): string =>
    s
      .split(/(\s+)/)
      .map((w) => (!w ? '' : /^\s+$/.test(w) ? ' ' : word(w)))
      .join('')
  const over = (cls: string, box: string, d: string): string => `<svg class="${cls}" viewBox="${box}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`
  const strike = (): string =>
    Array.from({ length: 1 + Math.floor(r() * 2) }, () => {
      const y = 13 + r() * 7
      return `M0 ${n1(y)}C30 ${n1(y - 3 + r() * 7)} 65 ${n1(y - 5 + r() * 7)} 100 ${n1(y - 3 + r() * 5)}`
    }).join('')
  const scribble = (): string =>
    `M0 22${Array.from({ length: 16 }, (_, q) => `Q${n1(q * 6.2 + 2)} ${n1(q % 2 ? 2 + r() * 8 : 30 + r() * 8)} ${n1(q * 6.2 + 6.2)} ${n1(16 + r() * 10)}`).join('')}M2 15Q50 ${n1(10 + r() * 18)} 99 24M0 27Q50 ${n1(14 + r() * 14)} 100 16`
  const part = (p: { text: string; mark?: Mark }): string => {
    if (!p.mark) return run(p.text)
    if (p.mark === 'added') return `<span class="put-in"><svg viewBox="0 0 12 14" aria-hidden="true"><path d="M1 13L6 2L11 13"/></svg><span>${run(p.text)}</span></span>`
    // Each word is marked by itself, so a long piece can still break over two lines.
    return p.text
      .split(/\s+/)
      .map((w) => {
        const line = p.mark === 'under' ? over('m-under', '0 0 100 10', `M0 ${n1(4 + r() * 3)}Q50 ${n1(1 + r() * 7)} 100 ${n1(3 + r() * 4)}`) : p.mark === 'struck' ? over('m-struck', '0 0 100 40', strike()) : over('m-blot', '0 0 100 40', scribble())
        return `<span class="mk">${word(w)}${line}</span>`
      })
      .join(' ')
  }
  return lines.map((l) => markedParts(l).map(part).join('')).join('<br/>')
}

export const lettersMove = (text: string): boolean => text.length <= EVERY_LETTER
