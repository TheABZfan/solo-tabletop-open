import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { answerRollAsk, askRoll, rerolled, rollAskNote, rollAskView } from '../../src/main/rollAsk'
import { handoutsView, loseHandout, playerHandout, whereShown, writeHandout } from '../../src/main/handouts'
import { inMood, markedParts, readWords } from '../../src/shared/handwriting'
import { paperHtml } from '../../src/shared/paperHtml'
import { playerSell, sellOffers } from '../../src/main/selling'
import { albumPages } from '../../src/main/album'
import { runViewStep, writeCard } from '../../src/main/places'
import { notesForWindow } from '../../src/main/npcFaces'
import { groupPeople, WITH_YOU } from '../../src/shared/people'
import { pricesFromRules } from '../../src/shared/loot'
import { howFar, squareName } from '../../src/shared/squareName'
import type { NpcCard } from '../../src/shared/notes'
import { SYSTEMS, tempCampaign } from './helpers'
import { bookLeaves, withEmpty } from '../../src/shared/book'
import { coverHtml, sideHtml } from '../../src/shared/bookHtml'
import { markBook, openBookAt, writeBook } from '../../src/main/books'

describe('what the GM puts in his hands, and what he sells and looks back at', () => {
  let cleanup: () => Promise<void>
  let table: Table
  const hero = () => table.sheets.find('hero')!

  beforeEach(async () => {
    const c = await tempCampaign()
    cleanup = c.cleanup
    const prices = pricesFromRules(
      ['| Name | Weight | Cost |', '|---|---|---|', '| Shortsword | 2 lb. | 10 GP |', '', '| Type | Amount | Storage | Weight | Cost |', '|---|---|---|---|---|', '| Arrows | 20 | Quiver | 1 lb. | 1 GP |', '', '#### Acid (25 GP)', 'Varies: |'].join('\n')
    )
    table = await Table.open(c.dir, { rng: seededRng(5), systemsDir: SYSTEMS, itemPrices: () => Promise.resolve(prices) })
    expect(Object.fromEntries(prices)).toEqual({ shortsword: 1000, arrows: 5, acid: 2500 })
  })
  afterEach(async () => {
    await table.close()
    await cleanup()
  })

  it('a roll card: with Inspiration he sees the result first, and a reroll spends it and answers the GM', async () => {
    askRoll(table, { check: ['perception'], why: 'Is somebody watching?' })
    const v = rollAskView(table)!
    expect(v.choices).toEqual([{ name: 'Perception', formula: expect.stringMatching(/^1d20/) }])
    expect(v.others).not.toContain('Dexterity save')
    expect(rollAskNote(table)).toContain('not rolled')
    const had = Number(hero().values.heroic_inspiration)
    expect(had).toBeGreaterThan(0)
    expect(await answerRollAsk(table, v.id, { type: 'roll', name: 'Perception' })).toEqual({})
    const held = rollAskView(table)!.held!
    const r = await answerRollAsk(table, v.id, { type: 'reroll' })
    expect(r.say).toMatch(/^Perception: \d+/)
    expect(Number(hero().values.heroic_inspiration)).toBe(had - 1)
    expect(table.rollAsk).toBeNull()
    expect(table.events.undelivered().map((e) => e.text).join('\n')).toContain(`it was ${held.total}`)
    expect(() => askRoll(table, { check: ['Longbow'], why: 'Shoot' })).toThrow(/not a skill/)
    expect([rerolled('normal', [4], 9), rerolled('advantage', [4, 11], 9), rerolled('disadvantage', [4, 11], 9)]).toEqual([9, 11, 9])
  })

  it('a letter: only what he keeps is in the Journal, and a lost one keeps its words', async () => {
    const { id } = await writeHandout(table, { name: 'A note', kind: 'note', text: 'Come alone.' })
    expect(handoutsView(table)).toMatchObject({ open: [{ id, text: 'Come alone.' }], kept: [], read: [] })
    // One prepared for later is not his to open.
    const later = await writeHandout(table, { name: 'A note', kind: 'note', text: 'Not yet.', show: false })
    expect(later.id).toBe(`${id}-2`)
    await expect(playerHandout(table, later.id, { type: 'keep' })).rejects.toThrow()
    await playerHandout(table, id, { type: 'keep' })
    await loseHandout(table, id, 'burned')
    expect(JSON.stringify(handoutsView(table))).not.toContain('Not yet')
    expect(handoutsView(table)).toMatchObject({ open: [], kept: [{ id, gone: 'burned', text: 'Come alone.' }] })
    await expect(playerHandout(table, id, { type: 'show', to: 'Mira' })).rejects.toThrow(/no longer have it/)

    // Two at once: the second doesn't push out the first, and one he puts down can be read again.
    const one = await writeHandout(table, { name: 'First', kind: 'note', text: 'One.' })
    const two = await writeHandout(table, { name: 'Second', kind: 'note', text: 'Two.' })
    expect(whereShown(table, two.id)).toContain('"First"')
    expect(handoutsView(table).open.map((h) => h.id)).toEqual([one.id, two.id])
    await playerHandout(table, two.id, { type: 'leave' })
    expect(handoutsView(table)).toMatchObject({ open: [{ id: one.id }], read: [{ id: two.id, text: 'Two.' }] })
  })

  it('handwriting: remembered per person in secret, copied by a forger, and drawn on', async () => {
    const write = (a: object) => writeHandout(table, { name: 'A letter', kind: 'letter', text: 'Meet me ~~there~~ at the <mill>.', ...a })
    const penOn = (id: string) => table.handouts.get(id)!.pen!
    const first = await write({ writer: 'Edric Hale', pen: { style: 'schooled', slant: 4 } })
    const again = await write({ writer: 'edric hale', mood: 'hurried', pen: { style: 'monk' } })
    expect(penOn(first.id)).toMatchObject({ style: 'schooled', slant: 4 })
    expect(penOn(again.id)).toMatchObject({ style: 'schooled', slant: 7 })
    expect(again.say.join(' ')).toContain('was not used')
    // Somebody new gets a style of their own; a copy looks like Edric's, with tells.
    const other = await write({ writer: 'Mira' })
    expect(penOn(other.id).style).not.toBe('schooled')
    const copy = await write({ writer: 'Mira', imitates: 'Edric Hale' })
    expect(penOn(copy.id)).toMatchObject({ style: 'schooled', tremble: true })
    expect(penOn(copy.id).slant).not.toBe(4)
    // Nothing the player's window gets says whose hand it is.
    await playerHandout(table, copy.id, { type: 'keep' })
    expect(JSON.stringify(handoutsView(table))).not.toMatch(/Edric|Mira|imitat|forg/i)

    // Changing one keeps what isn't mentioned; a new drawing waits for the GM to look at it.
    const drawn = await writeHandout(table, { id: first.id, drawings: [{ high: 40, strokes: [{ round: [50, 20, 10] }, { say: 'a <pond>', at: [50, 36] }] }], notes: [{ text: 'He lies.', writer: 'Mira' }] })
    expect(drawn).toMatchObject({ created: false, shown: false })
    const h = { id: first.id, ...table.handouts.get(first.id)! }
    expect(h).toMatchObject({ text: 'Meet me ~~there~~ at the <mill>.', pen: { style: 'schooled' }, notes: [{ pen: { style: penOn(other.id).style } }] })
    const html = paperHtml(h)
    expect(html).toBe(paperHtml(h))
    expect(html).toContain('&lt;pond&gt;')
    expect(html).not.toMatch(/<mill|<pond|~~|NaN|undefined/)
    expect(readWords(h.text)).toBe('Meet me (crossed out: there) at the <mill>.')
    // A line to sign on is no underlining.
    expect(markedParts('Signed ______ on __this__ day')).toEqual([{ text: 'Signed ______ on ' }, { text: 'this', mark: 'under' }, { text: ' day' }])
    await expect(writeHandout(table, { id: 'not-yet', text: 'x' })).rejects.toThrow(/name, kind and text/)
  })

  it('a book: covers and pages laid on leaves, looked up later, and written in by the player', async () => {
    const { id, wrote } = await writeBook(table, {
      name: 'The <log>',
      writer: 'Osric',
      length: 300,
      cover: { title: 'Log', back_text: 'Return <me>' },
      pages: [{ text: 'A log.' }, { number: 1, text: 'Calm.', stains: [{ kind: 'wine', soaks: true }] }, { number: 88, mood: 'hurried', text: 'A ~~<light>~~ lamp.', notes: [{ text: 'He lied.', writer: 'Bram' }] }]
    })
    const book = () => table.handouts.get(id)!.book!
    expect(wrote).toEqual([0, 1, 2])
    expect(book().pages[2].pen).toEqual(inMood(book().pen!, 'hurried'))
    // Page 1 lies right and 88 left, with some leaves nobody reads between them and after them.
    const leaves = bookLeaves(book())
    const at = (page: number, side: 'front' | 'back') => leaves.findIndex((l) => typeof l[side] !== 'string' && l[side].page === page)
    expect([at(0, 'front'), at(1, 'front'), at(2, 'back')].every((i) => i >= 0)).toBe(true)
    expect(leaves.slice(at(1, 'front') + 1, at(2, 'back')).filter((l) => l.filler)).toHaveLength(5)
    const html = leaves.map((l, i) => sideHtml(book(), l.front, false, l.back, `${i}f`) + sideHtml(book(), l.back, true, l.front, `${i}b`)).join('') + coverHtml(book(), 'The <log>', 'back', 'color')
    expect(html).toContain('&lt;me&gt;')
    expect(html).not.toMatch(/<light|<me>|<log|NaN|undefined/)

    // He looks something up: the page joins the others, one with the same number takes its place.
    await writeBook(table, { id, pages: [{ number: 40, text: 'Storm.' }, { number: 1, text: 'Calm sea.' }] })
    expect(book().pages.map((p) => [p.number, p.text])).toEqual([[undefined, 'A log.'], [1, 'Calm sea.'], [40, 'Storm.'], [88, 'A ~~<light>~~ lamp.']])
    await openBookAt(table, id, 40)
    await expect(openBookAt(table, id, 41)).rejects.toThrow(/not written yet/)
    await expect(writeHandout(table, { id, text: 'x' })).rejects.toThrow(/write_book/)

    // Only in a book he has; the GM's changes leave his words alone.
    await expect(markBook(table, id, { type: 'write', page: '40', text: 'Mine.' })).rejects.toThrow(/a book you have/)
    await playerHandout(table, id, { type: 'keep' })
    expect(await markBook(table, id, { type: 'write', page: '40', text: 'Mine.', at: [10, 20], tell: true })).toEqual({ say: 'I write on page 40 of "The <log>": "Mine."' })
    await markBook(table, id, { type: 'write', page: '40', lines: [[1, 1, 9, 9]] })
    await expect(markBook(table, id, { type: 'write', page: '41', text: 'x' })).rejects.toThrow(/not in the book/)
    await markBook(table, id, { type: 'rub', page: '40' })
    await writeBook(table, { id, pages: [{ number: 40, text: 'Storm again.' }] })
    expect(table.handouts.get(id)!.text).toMatch(/Storm again\.\n\nAdded by the reader: Mine\./)
    expect(book().mine).toHaveLength(1)

    // A journal to fill always has clean pages to turn to.
    const own = await writeBook(table, { name: 'Journal', empty: true, length: 6, pages: [{ number: 1 }] })
    await playerHandout(table, own.id, { type: 'keep' })
    await markBook(table, own.id, { type: 'write', page: '3', text: 'Rain.' })
    expect(withEmpty(table.handouts.get(own.id)!.book!).pages.map((p) => p.number)).toEqual([1, 2, 3, 4, 5, 6])
  })

  it("selling: the shop's rate on known prices, the rest is a question, and Undo gives it back", async () => {
    const shop = { wares: [{ name: 'Rope', price: '1 gp' }], buys: { rate: 0.5, wants: ['weapons'] } }
    const { id } = await writeCard(table, { name: 'The Smithy', shop })
    await expect(sellOffers(table, id)).rejects.toThrow(/not on the table/)
    await runViewStep(table, { type: 'view', view: 'card', id })
    const offers = await sellOffers(table, id)
    const sword = offers.find((o) => o.name === 'Shortsword')!
    expect(sword).toMatchObject({ each: 500, cost: 1000 })
    expect(offers.find((o) => o.name === 'Longbow')).toMatchObject({ each: null })
    expect(offers.find((o) => o.name === "Explorer's Pack")).toMatchObject({ each: null, refused: true })
    const gp = Number(hero().values.gp ?? 0)
    await playerSell(table, id, sword.id, 1)
    expect(Number(hero().values.gp)).toBe(gp + 5)
    expect(hero().inventory.some((i) => i.id === sword.id)).toBe(false)
    await table.undoSheet()
    expect(hero().inventory.some((i) => i.id === sword.id)).toBe(true)
    await writeCard(table, { id, shop: { wares: shop.wares } })
    expect((await sellOffers(table, id)).every((o) => o.each === null && !o.refused)).toBe(true)
  })

  it('the album keeps places as he saw them, and never one the GM has only prepared', async () => {
    const a = await writeCard(table, { name: 'The Mill', mood: 'Quiet.', things: ['A white door'] })
    await writeCard(table, { name: 'The Ambush', mood: 'Too late.' })
    await runViewStep(table, { type: 'view', view: 'card', id: a.id })
    await writeCard(table, { id: a.id, things: ['A broken door'] })
    await runViewStep(table, { type: 'view', view: 'battlemap' })
    await writeCard(table, { id: a.id, mood: 'Burned down while he was away.' })
    expect(albumPages(table)).toMatchObject([{ id: a.id, visits: 1, mood: 'Quiet.', things: ['A broken door'] }])
  })

  it('people: a day met when first shown, a face, and headings by place', async () => {
    await table.notes.writeCard({ name: 'Old Teg', location: 'The mill, Old Ford', body: 'An old miller.' })
    expect(notesForWindow(table).npcs.some((c) => c.name === 'Old Teg')).toBe(false)
    const teg = await table.notes.revealCard('old-teg', true)
    expect(teg.met).toBe(1)
    expect(notesForWindow(table).faces!['old-teg']).toBeTruthy()

    const card = (id: string, location?: string, attitude?: NpcCard['attitude']): NpcCard => ({ ...teg, id, name: id, location, attitude })
    const all = [card('a', 'The mill, Old Ford'), card('b', 'Old Ford'), card('c', 'The Hall, Millbrook'), card('d'), card('e', 'Millbrook'), card('f', 'Greyhaven Docks')]
    const places = { card: { name: 'The Bridge', subtitle: 'Old Ford' }, maps: [] }
    expect(groupPeople(all, { by: 'place', companions: ['e'], places, everyone: all }).map((g) => [g.name, g.cards.map((c) => c.id).join(''), !!g.here])).toEqual([
      [WITH_YOU, 'e', false],
      ['Old Ford', 'ab', true],
      ['Greyhaven Docks', 'f', false],
      ['Millbrook', 'c', false],
      ['Somewhere else', 'd', false]
    ])
  })

  it('a square he points at gets a name he would use, and nothing under the fog', () => {
    const v = table.view().scene!
    const bar = v.map.find((s) => s.type === 'label' && /bar/i.test(s.text)) as { cell: string; text: string }
    expect(squareName(v, bar.cell)).toBe(bar.text)
    const cells = Array.from({ length: v.grid.rows }, () => '.'.repeat(v.grid.cols))
    expect(squareName({ ...v, tokens: [], fog: { cells } as never }, bar.cell)).toBeNull()
    expect(howFar(v, { cell: 'B2' }, 'E4')).toBe('3 squares away (15 ft)')
  })
})
