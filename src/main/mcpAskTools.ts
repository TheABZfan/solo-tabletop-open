import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { drawnWords, HANDOUT_HANDS, HANDOUT_KINDS, HANDOUT_WEAR, NOTE_SPOTS, PAPER_STOCK, SEAL_COLORS } from '../shared/handouts'
import { HAND_STYLES, MOODS, PenChoiceSchema } from '../shared/handwriting'
import { CoverShape, LININGS, LooseShape, NoteShape, PageShape, PAPER_AGES } from '../shared/book'
import { openBookAt, writeBook, type BookInput } from './books'
import { DrawingSchema } from '../shared/penStrokes'
import { paperPicture } from './mcpLookTools'
import { loseHandout, showHandout, whereShown, writeHandout, type HandoutInput } from './handouts'
import { fail, text, type Guard, type ToolDeps } from './mcpToolKit'
import { PLACE_ID_RE } from '../shared/places'
import { askRoll, clearRollAsk } from './rollAsk'
import { partyFor, readSetup } from './aiPlayer'

// What the GM puts in the player's hands: a roll to make, a letter to read.

const ACTIONS = ['list', 'read', 'show', 'lose', 'hands', 'forget_hand'] as const

/** Who holds the pen. */
const WRITING = {
  writer: z.string().min(1).max(80).optional().describe('Who really wrote it, by name (or "the child from the mill"). The player never sees this'),
  imitates: z.string().min(1).max(80).optional().describe("A forgery: whose handwriting the writer copies. It comes out close, with small tells"),
  mood: z.enum(MOODS).optional(),
  pen: PenChoiceSchema.optional().describe("How a new writer writes (the app picks if you don't). Who writes in which style: gm_guide papers")
}

export function registerAskTools(server: McpServer, guard: Guard, deps: ToolDeps): void {
  server.registerTool(
    'ask_roll',
    {
      title: 'Ask the player for a roll',
      description:
        "Put a roll card on the player's screen for their character: the app works out the bonus from their sheet and rolls the dice, and the result comes back as their next message. " +
        'Use it every time you want a skill, ability check, save or initiative from them, as the last thing in your turn: say in the story what is at stake, call this, then stop and wait. ' +
        "Settle beforehand what each result gives and keep it to yourself: the card shows your why and nothing about how hard it is, so never write a DC, a target number or what they would find. " +
        'Several names in check let them choose. They may suggest another skill instead: judge it and ask again. Attacks, damage and concentration have buttons of their own. cancel: true takes the card down.',
      inputSchema: {
        check: z.union([z.string().min(2).max(60), z.array(z.string().min(2).max(60)).min(1).max(4)]).optional().describe('The name on their sheet: "Perception", "Dexterity save", "Strength check", or up to 4 to choose from'),
        why: z.string().min(3).max(160).optional().describe('What they are trying to do or find out, in one plain line: "Is somebody watching from the dark window?"'),
        mode: z.enum(['normal', 'advantage', 'disadvantage']).optional(),
        cancel: z.boolean().optional()
      }
    },
    guard(async (t, a: { check?: string | string[]; why?: string; mode?: 'normal' | 'advantage' | 'disadvantage'; cancel?: boolean }) => {
      if (a.cancel) return text(clearRollAsk(t) ? 'The roll card is off their screen.' : 'There was no roll card up.')
      if (!a.check || !a.why) return fail('Give check (what to roll) and why (one plain line the player reads).')
      if (/\bDC\s*\d|\b(target|difficulty)\b[^.]*\d/i.test(a.why)) return fail('The why line is shown to the player: leave the DC out of it.')
      // The AI player has no card to click: it rolls with its own dice when asked in words.
      const pc = partyFor(t, await readSetup(t.dir)).find((m) => t.sheets.find(m.sheet)?.kind === 'pc')
      if (pc?.who === 'ai') return fail(`The AI player plays ${pc.name}: ask for the roll in words at the end of your reply, and it rolls its own dice.`)
      const ask = askRoll(t, { check: Array.isArray(a.check) ? a.check : [a.check], why: a.why, mode: a.mode })
      return text(`The card is on the player's screen: ${ask.names.join(' or ')}. End your turn here; their roll is their next message.`)
    })
  )
  server.registerTool(
    'write_handout',
    {
      title: 'Put a letter or paper in their hands',
      description:
        "Something the player's character holds and reads: a letter, note, wanted poster, contract or torn page. The app draws the paper and shows it over the table; they can keep it (it stays in their Journal under Letters and papers) or show it to someone. " +
        'Use it whenever the words themselves matter, instead of reading them out in narration. Write only what is on the paper, in the voice of whoever wrote it, short enough to read in a minute (under about 150 words). ' +
        'Nothing in it is hidden from them: what you know about it (who really wrote it, that it is forged) goes in gm-secrets. writer is that person: the app keeps their handwriting secretly, so every paper of theirs is in the same hand and the player can come to know it. A paper that carries on an old thread must match what was said before. ' +
        'It can carry drawings (a map, a diagram, a crude animal) and notes others added: read gm_guide papers before your first drawing. ' +
        'Give id to change one that exists; what you leave out stays. show: false prepares it for later (then handout {action: "show"}); one with drawings waits like that by itself, so you can check the picture first.',
      inputSchema: {
        id: z.string().regex(PLACE_ID_RE).optional(),
        name: z.string().min(1).max(80).optional().describe('What they would call it: "A letter under the door"'),
        kind: z.enum(HANDOUT_KINDS).optional(),
        text: z.string().min(1).max(8000).optional().describe('The words. A blank line starts a new paragraph. ~~struck out~~ __underlined__ ^squeezed in above^ ##blotted out##, where the writer would; a slip or two makes a letter real'),
        heading: z.string().max(120).optional().describe('Big letters at the top (posters, contracts)'),
        sign: z.string().max(120).optional().describe('The name or mark at the bottom'),
        hand: z.enum(HANDOUT_HANDS).optional().describe('handwriting (letters, notes), print (posters, books), plain (easy to read; long papers)'),
        ...WRITING,
        stock: z.enum(PAPER_STOCK).optional().describe('What it is written on'),
        wear: z.union([z.enum(HANDOUT_WEAR), z.array(z.enum(HANDOUT_WEAR)).max(4)]).optional(),
        drawings: z.array(DrawingSchema).max(6).optional().describe('Strokes on a sheet 100 wide: gm_guide papers'),
        notes: z.array(z.object({ text: z.string().min(1).max(400), where: z.enum(NOTE_SPOTS).optional(), writer: z.string().min(1).max(80).optional(), mood: z.enum(MOODS).optional(), pen: PenChoiceSchema.optional() })).max(5).optional().describe('What others wrote on it later'),
        seal: z.object({ color: z.enum(SEAL_COLORS).optional(), mark: z.string().max(2).optional().describe('One or two letters pressed in the wax') }).optional(),
        look: z.string().max(200).optional().describe('One line about the thing itself: "Creased, damp, and sealed with a plain M."'),
        show: z.boolean().optional()
      }
    },
    guard(async (t, a: HandoutInput) => {
      const r = await writeHandout(t, a)
      const out = text(`${r.created ? 'Written' : 'Changed'}: handouts/${r.id}.json. ${r.shown ? `It is ${whereShown(t, r.id)}; let them read before you go on.` : `Not shown yet: handout {action: "show", id: "${r.id}"}.`}${r.say.length ? `\n${r.say.join('\n')}` : ''}`)
      if (a.drawings?.length) out.content.push({ type: 'text', text: 'Check the drawing: would they see what it is meant to be?' }, await paperPicture(t, r.id, deps))
      return out
    })
  )
  server.registerTool(
    'write_book',
    {
      title: 'Put a book in their hands',
      description:
        'A book the player opens and leafs through on screen: covers you design, turning pages, print or handwriting, drawings, stains, notes in other hands, a loose letter. For a diary, ledger, spellbook, bestiary or log they can really read. Read gm_guide books before the first one. ' +
        'Write only the pages that matter (three to eight, under about 90 words each): a jump in number is pages they leaf past. When they look something up later, give id and the new pages: they join the others, and one with the same number replaces it. ' +
        'All of it is theirs to read; your secrets about it go in gm-secrets. With new drawings it waits for you to check the picture, then handout {action: "show"}.',
      inputSchema: {
        id: z.string().regex(PLACE_ID_RE).optional().describe('To change or add to a book: what you leave out stays'),
        name: z.string().min(1).max(80).optional().describe('What they would call it'),
        cover: z.object(CoverShape).strict().optional(),
        age: z.enum(PAPER_AGES).optional(),
        print: z.enum(['fine', 'old']).optional().describe('A printed book. Written by hand: give writer instead'),
        ...WRITING,
        length: z.number().int().min(1).max(2000).optional().describe('Pages in all, written or not: how thick it is'),
        empty: z.boolean().optional().describe('The pages you don\'t write are clean, for the player to write in: a journal or logbook of their own'),
        lining: z.enum(LININGS).optional(),
        gilt_edges: z.boolean().optional(),
        inside: z.array(z.object({ ...NoteShape, ...WRITING }).strict()).max(3).optional().describe('Written inside the front cover'),
        pages: z.array(z.object({ ...PageShape, ...WRITING, notes: z.array(z.object({ ...NoteShape, ...WRITING }).strict()).max(5).optional() }).strict()).min(1).max(24).optional(),
        take_out: z.array(z.number().int()).max(40).optional().describe('Numbers of pages to remove'),
        loose: z.object({ ...LooseShape, ...WRITING }).strict().optional().describe('A paper lying between its pages'),
        open_at: z.number().int().min(1).max(2000).optional().describe('It falls open at this page'),
        look: z.string().max(200).optional().describe('One line about the thing itself'),
        show: z.boolean().optional()
      }
    },
    guard(async (t, a: BookInput) => {
      const r = await writeBook(t, a)
      const out = text(`${r.created ? 'Written' : 'Changed'}: handouts/${r.id}.json. ${r.shown ? `It is ${whereShown(t, r.id)}; let them read before you go on.` : `Not shown yet: handout {action: "show", id: "${r.id}"}.`}${r.say.length ? `\n${r.say.join('\n')}` : ''}`)
      out.content.push({ type: 'text', text: 'The covers and the pages you wrote, as they see them. Check the drawings, and that notes and stains hide no words they need:' }, await paperPicture(t, r.id, deps, r.wrote))
      return out
    })
  )
  server.registerTool(
    'handout',
    {
      title: 'Letters, papers and books',
      description:
        'The papers and books written so far. list: all of them, and which they kept. read: the words of one (before you write anything that answers it). show: put one in front of them again. ' +
        'lose: they no longer has it (burned, handed over, stolen), with why; their Journal keeps what it said. hands: whose handwriting you have used. forget_hand: start one over (id: the person).',
      inputSchema: {
        action: z.enum(ACTIONS),
        id: z.string().max(80).optional(),
        page: z.number().int().min(1).max(2000).optional().describe('show, for a book: the page it falls open at'),
        why: z.string().max(120).optional().describe('lose: a few words they will see: "handed to the magistrate"')
      }
    },
    guard(async (t, a: { action: (typeof ACTIONS)[number]; id?: string; page?: number; why?: string }) => {
      if (a.action === 'list') {
        const all = t.handouts.entries()
        if (!all.length) return text('No letters or papers yet (write_handout makes one).')
        return text(all.map(([id, h]) => `- ${id}: "${h.name}" (${h.kind}, day ${h.day ?? '?'}; ${h.gone ? `gone: ${h.gone}` : h.kept ? 'they have it' : t.handoutPile.includes(id) ? 'on their screen now' : h.seen ? 'read, not kept' : 'not shown yet, or not kept'})`).join('\n'))
      }
      if (a.action === 'hands') return text(t.hands.list().map((h) => `- ${h.name}: ${h.style} (${HAND_STYLES[h.style].who})`).join('\n') || 'Nobody has a handwriting yet (writer in write_handout gives them one).')
      if (a.action === 'forget_hand') return a.id ? text((await t.hands.forget(a.id)) ? `${a.id} gets a new handwriting with the next paper. Papers already written stay as they are.` : `${a.id} had no handwriting on file.`) : fail('Give id: the person.')
      if (!a.id) return fail('Give the id of the paper (action list shows them).')
      if (a.action === 'read') {
        const { id, item: h } = t.handouts.find(a.id)
        return text([`${h.name} (${id}, ${h.kind})`, h.look, h.heading, h.text, h.sign && `Signed: ${h.sign}`, drawnWords(h)].filter(Boolean).join('\n\n'))
      }
      if (a.action === 'show') {
        if (a.page) await openBookAt(t, a.id, a.page)
        const { name } = await showHandout(t, a.id)
        return text(`"${name}" is ${whereShown(t, t.handouts.find(a.id).id)}.`)
      }
      if (!a.why) return fail('Say why in a few words they will see.')
      return text(`"${(await loseHandout(t, a.id, a.why)).name}" is no longer theirs: ${a.why}.`)
    })
  )
}
