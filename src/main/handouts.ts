import { handOf, type Handout, type HandoutAction, type HandoutsState, type HandoutView } from '../shared/handouts'
import { TableError } from './jsonStore'
import type { Writing } from './hands'
import { slugId } from './places'
import type { Table } from './table'

// Letters and papers: the GM puts one in the player's hands; what they keep goes in their Journal.

export const handoutView = (id: string, h: Handout): HandoutView => {
  const { schemaVersion: _v, ...rest } = h
  return { id, ...rest }
}

export function handoutsView(t: Table): HandoutsState {
  const open = t.handoutOpen ? t.handouts.get(t.handoutOpen) : undefined
  return {
    open: open ? handoutView(t.handoutOpen!, open) : null,
    kept: t.handouts
      .entries()
      .filter(([, h]) => h.kept)
      .sort((a, b) => (b[1].day ?? 0) - (a[1].day ?? 0) || a[1].name.localeCompare(b[1].name))
      .map(([id, h]) => handoutView(id, h))
  }
}

type Kept = 'schemaVersion' | 'kept' | 'day' | 'gone'
export type HandoutInput = Partial<Omit<Handout, Kept | 'pen' | 'notes'>> &
  Writing & { id?: string; show?: boolean; notes?: (Omit<NonNullable<Handout['notes']>[number], 'pen'> & Writing)[] }

/**
 * Write a paper, or change one that exists (what isn't given stays as it was), and put it in front of the player. One with a new drawing waits
 * until the GM has looked at it, unless told to show it.
 */
export async function writeHandout(t: Table, a: HandoutInput): Promise<{ id: string; created: boolean; shown: boolean; say: string[] }> {
  const { id: given, show = !a.drawings?.length, writer, imitates, mood, pen: said, notes: added, ...rest } = a
  const old = given ? t.handouts.get(given) : undefined
  if (given && !old) t.handouts.checkId(given)
  const words = { ...old, ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)) } as Partial<Handout>
  const { name, kind, text } = words
  if (!name || !kind || !text) throw new TableError(given && !old ? `There is no paper "${given}" yet: a new one needs name, kind and text.` : 'A new paper needs name, kind and text.')
  let id = given ?? slugId(name)
  // Two different papers may share a name ("A note"): the second gets a number, not the first one's place.
  if (!given) for (let n = 2; t.handouts.get(id); n++) id = `${slugId(name).slice(0, 60)}-${n}`

  const say: string[] = []
  let pen = old?.pen
  const byHand = handOf({ hand: words.hand, kind }) === 'handwriting'
  if (byHand && (writer || imitates || mood || said || !old)) {
    const w = await t.hands.write({ writer, imitates, mood, pen: said })
    pen = w.pen
    say.push(...w.say)
  }
  let notes = old?.notes
  if (added) {
    notes = []
    for (const { writer: by, imitates: of, mood: m, pen: p, ...n } of added) {
      const w = await t.hands.write({ writer: by, imitates: of, mood: m, pen: p })
      notes.push({ ...n, ...(w.pen ? { pen: w.pen } : {}) })
      say.push(...w.say)
    }
  }
  await t.handouts.save(id, { ...words, name, kind, text, pen, notes, schemaVersion: 1, day: old?.day ?? t.campaign.current?.day ?? 1 })
  if (show) await showHandout(t, id)
  return { id, created: !old, shown: show, say: [...new Set(say)] }
}

export async function showHandout(t: Table, ref: string): Promise<Handout> {
  const { id, item } = t.handouts.find(ref)
  t.handoutOpen = id
  await t.logLine('gm', 'handout', `${t.playerName} is handed ${item.name}.`)
  t.emit('handouts')
  return item
}

/** They no longer has it: their Journal says why, and keeps the words. */
export async function loseHandout(t: Table, ref: string, why: string): Promise<Handout> {
  const { id } = t.handouts.find(ref)
  if (t.handoutOpen === id) t.handoutOpen = null
  return t.handouts.update(id, (h) => ({ ...h, gone: why }))
}

/** The player keeps the paper on the table, puts it down, or shows it to someone. */
export async function playerHandout(t: Table, id: string, a: HandoutAction): Promise<{ say?: string }> {
  const h = t.handouts.get(id)
  if (!h || (!h.kept && t.handoutOpen !== id)) throw new TableError("That paper isn't on the table.")
  if (a.type === 'show') {
    if (h.gone) throw new TableError(`You no longer have it: ${h.gone}.`)
    return { say: `I show "${h.name}" to ${a.to}.` }
  }
  if (t.handoutOpen === id) t.handoutOpen = null
  if (a.type === 'keep') {
    if (!h.kept) {
      await t.handouts.update(id, (x) => ({ ...x, kept: true }))
      await t.events.append('handout', `${t.playerName} keeps "${h.name}" (paper ${id}). It is in their Journal under Letters and papers; their character has it on them.`)
      await t.logLine('player', 'handout', `${t.playerName} keeps ${h.name}.`)
    }
  } else if (!h.kept) await t.events.append('handout', `${t.playerName} has read "${h.name}" (paper ${id}) and puts it down without keeping it.`)
  t.emit('handouts')
  return {}
}
