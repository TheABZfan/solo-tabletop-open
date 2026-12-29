import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import http from 'node:http'
import path from 'node:path'
import { readFile } from 'node:fs/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { startMcpServer, type RunningMcpServer } from '../../src/main/mcpServer'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { SYSTEMS, tempCampaign, waitFor } from './helpers'
import { playerRecords, registerPlayerTools, textPart } from '../../src/main/mcpPlayerTools'
import { readHidden, rememberHidden, stripHiddenBullets, type HiddenFilter } from '../../src/main/playerHidden'
import { WorldLibrary } from '../../src/main/world'
import { addEntry, calendarFor } from '../../src/main/calendar'
import os from 'node:os'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { NOTEBOOK_MAX, OWN_NOTEBOOK, RECAP_AFTER_WHISPER, readNotebook, PlayerRelay, changeSetup, draftLength, composePlayerBrief, partyFor, playerDir, playerSettings, preparePlayerFolder, readSetup, stopInput, typed } from '../../src/main/aiPlayer'
import { launchSettings } from '../../src/main/launchConfig'
import { AUTO_LIMIT, FROM_PLAYER_MARK, WHISPER_MARK, isWhisper, FROM_TABLE_MARK, cleanSetup, composeForGm, composeForPlayer, partyOf, type PartyMember } from '../../src/shared/aiPlayer'

describe('who plays', () => {
  const sheets = [
    { id: 'hero', name: 'Hero', kind: 'pc' },
    { id: 'Mira', name: 'Mira', kind: 'companion' },
    { id: 'ghoul', name: 'Ghoul', kind: 'npc' },
    { id: 'spy', name: 'Spy', kind: 'companion', shown: false }
  ]

  it('defaults to the player for his character and the GM for companions, and leaves out NPCs and hidden sheets; keeps only known choices and trims notes', () => {
    // defaults to the player for his character and the GM for companions, and leaves out NPCs and hidden sheets
    {
      const party = partyOf(cleanSetup(null), sheets)
      expect(party.map((m) => [m.sheet, m.who])).toEqual([
        ['hero', 'player'],
        ['Mira', 'gm']
      ])
    }

    // keeps only known choices and trims notes
    {
      const s = cleanSetup({ who: { MIRA: 'ai', hero: 'robot' }, notes: { mira: '  Dry and wary.  ', hero: '   ' } })
      expect(s.who).toEqual({ mira: 'ai' })
      expect(s.notes).toEqual({ mira: 'Dry and wary.' })
      expect(partyOf(s, sheets).find((m) => m.sheet === 'Mira')).toMatchObject({ who: 'ai', note: 'Dry and wary.' })
    }
  })
})

describe('what the consoles are handed', () => {
  it("the Player gets the table log, the GM's words and whom it plays (and 3 more)", () => {
    // the Player gets the table log, the GM's words and whom it plays
    {
      const text = composeForPlayer({ characters: ['Mira', 'Nolan'], gmWords: 'The door creaks open.\n\n\n\nWhat do you do?', log: [{ text: 'Mira moves A1 → A3.' }], playerPlays: ['Hero'] })
      expect(text.startsWith(FROM_TABLE_MARK)).toBe(true)
      expect(text).toContain('You play Mira and Nolan.')
      expect(text).toContain('- Mira moves A1 → A3.')
      expect(text).toContain('The door creaks open.\n\nWhat do you do?')
      expect(text).toContain('Hero is played by the player')
      expect(text).toContain('each in their own voice')
      expect(text).toContain('They do not share a mind')
      // One character has nobody to share a mind with.
      expect(composeForPlayer({ characters: ['Mira'], gmWords: 'Hello.', log: [], playerPlays: [] })).not.toContain('share a mind')
    }

    // says so when nothing new was shown, and drops the oldest log lines when there are too many
    {
      expect(composeForPlayer({ characters: ['Mira'], gmWords: null, log: [], playerPlays: [] })).toContain('Nothing new has been shown')
      const log = Array.from({ length: 400 }, (_, i) => ({ text: `Line ${i} ${'x'.repeat(40)}` }))
      const text = composeForPlayer({ characters: ['Mira'], gmWords: null, log, playerPlays: [] })
      expect(text).toContain('Line 399')
      expect(text).not.toContain('Line 0 ')
      expect(text).toMatch(/older lines left out/)
    }

    // the GM gets the answer marked as the AI player's, without control characters
    {
      const text = composeForGm({ characters: ['Mira'], playerWords: 'Mira nods.\u001b[31m "Fine."' })
      expect(text.startsWith(`${FROM_PLAYER_MARK}, speaking for Mira))`)).toBe(true)
      expect(text).not.toContain('\u001b')
    }

    // reads the Stop hook input
    expect(stopInput(JSON.stringify({ last_assistant_message: 'Done.', session_id: 'abc' }))).toEqual({ message: 'Done.', sessionId: 'abc' })
    expect(stopInput('not json')).toEqual({ message: null, sessionId: '' })
    expect(stopInput(JSON.stringify({ last_assistant_message: '   ' })).message).toBeNull()
  })
})

describe('the Player console\'s folder', () => {
  const party: PartyMember[] = [
    { sheet: 'hero', name: 'Hero', kind: 'pc', who: 'player', note: '' },
    { sheet: 'mira', name: 'Mira', kind: 'companion', who: 'ai', note: 'Dry, wary, counts the exits.' },
    { sheet: 'nolan', name: 'Nolan', kind: 'companion', who: 'ai', note: '' }
  ]

  it('writes each AI character with its note into the instructions, and names the others as not its own (and 3 more)', async () => {
    // writes each AI character with its note into the instructions, and names the others as not its own
    {
      const template = await readFile(path.join(SYSTEMS, 'shared', 'player', 'brief.md'), 'utf8')
      const brief = composePlayerBrief(template, { system: '5e (2024 rules)', campaign: 'Test', party })
      expect(brief).toContain('### Mira\n\nDry, wary, counts the exits.')
      expect(brief).toContain('### Nolan')
      expect(brief).toContain('Hero (played by The player)')
      expect(brief).toContain('Keeping them different people')
      expect(brief).toContain('## No shared minds')
      expect(brief).toContain('## Your sheets are yours to keep right')
      expect(brief).toContain('## Your notebooks')
      expect(brief).toContain('edit_sheet')
      expect(brief).toContain('how does this person know this?')
      expect(brief).not.toMatch(/\{\{/)
    }

    // is outside the campaign, and its settings allow only the table tools and deny the shell, edits, the web and the campaign folders
    {
      const { dir, cleanup } = await tempCampaign()
      try {
        const userData = path.join(path.dirname(dir), 'userdata')
        const pd = playerDir(userData, dir)
        expect(path.relative(dir, pd).startsWith('..')).toBe(true)
        const file = await preparePlayerFolder({ dir: pd, brief: 'BRIEF', stopUrl: 'http://127.0.0.1:5/player/hooks/stop', fenced: [dir, path.dirname(dir), null] })
        expect(await readFile(path.join(pd, 'AGENTS.md'), 'utf8')).toBe('BRIEF')
        const mcpJson = await readFile(path.join(pd, '.mcp.json'), 'utf8')
        expect(mcpJson).toContain('${TABLETOP_MCP_URL}')
        const s = JSON.parse(await readFile(file, 'utf8')) as { permissions: { allow: string[]; deny: string[] }; hooks: { Stop: unknown[] } }
        expect(s.permissions.allow).toEqual(['mcp__tabletop__*'])
        for (const d of ['Bash', 'Edit', 'Write', 'WebFetch', 'WebSearch']) expect(s.permissions.deny).toContain(d)
        expect(s.permissions.deny.filter((d) => d.startsWith('Read(')).length).toBe(2)
        expect(JSON.stringify(s.hooks.Stop)).toContain('/player/hooks/stop')
        // No token is ever written to disk.
        expect(JSON.stringify(s)).not.toMatch(/[0-9a-f]{64}/)
      } finally {
        await cleanup()
      }
    }

    // the GM console reports finished replies only when a stop address is given
    {
      const without = launchSettings('http://127.0.0.1:5/hooks/prompt') as { hooks: Record<string, unknown> }
      expect(without.hooks.Stop).toBeUndefined()
      const withStop = launchSettings('http://127.0.0.1:5/hooks/prompt', null, null, null, null, 'http://127.0.0.1:5/hooks/stop') as { hooks: Record<string, unknown> }
      expect(JSON.stringify(withStop.hooks.Stop)).toContain('http://127.0.0.1:5/hooks/stop')
    }

    // playerSettings fences each folder once
    {
      const s = playerSettings('http://x/stop', ['/a/b', '/a/b', undefined]) as { permissions: { deny: string[] } }
      expect(s.permissions.deny.filter((d) => d.startsWith('Read(')).length).toBe(1)
    }
  })
})

describe('the Step relay', () => {
  function make(over: Partial<{ playerRunning: boolean; gmRunning: boolean; party: PartyMember[]; tableBusy: () => boolean }> = {}) {
    const gm: string[] = []
    const player: string[] = []
    const logged: string[] = []
    const party: PartyMember[] = over.party ?? [
      { sheet: 'hero', name: 'Hero', kind: 'pc', who: 'player', note: '' },
      { sheet: 'mira', name: 'Mira', kind: 'companion', who: 'ai', note: '' }
    ]
    const log = [
      { seq: 1, text: 'Old line.' },
      { seq: 2, text: 'The GM narrates the cellar.' }
    ]
    const relay = new PlayerRelay({
      gmRunning: () => over.gmRunning ?? true,
      playerRunning: () => over.playerRunning ?? true,
      gmWrite: (d) => gm.push(d),
      playerWrite: (d) => player.push(d),
      party: async () => party,
      logSince: (seq) => log.filter((l) => l.seq > seq),
      logSeq: () => log[log.length - 1].seq,
      log: (t) => logged.push(t),
      typeDelayMs: 5,
      tableBusy: over.tableBusy,
      autoDelayMs: 5,
      autoPollMs: 5
    })
    return { relay, gm, player, logged, log }
  }

  it('table messages wait for the GM to finish and for the player to stop typing (and 2 more)', async () => {
    // table messages wait for the GM to finish and for the player to stop typing
    {
      const { relay, gm } = make()
      // Free: typed straight away, as his own words.
      expect(relay.tableSend("I end Hero's turn.", { known: true })).toBe('sent')
      await waitFor(() => gm.includes('\r'))
      expect(gm).toEqual([typed("I end Hero's turn."), '\r'])
      await relay.gmPrompt("I end Hero's turn.", 's1')
      expect(relay.view()).toMatchObject({ thinking: true, waiting: null })
      // Busy: held until the GM has finished.
      gm.length = 0
      expect(relay.tableSend('I rolled 15.')).toBe('waiting')
      relay.gmStopped({ message: 'Go on.', sessionId: 's1' })
      await waitFor(() => gm.length === 2)
      await relay.gmPrompt('I rolled 15.', 's1')
      relay.gmStopped({ message: 'It holds.', sessionId: 's1' })
      // Half a line in the console: never typed over. He sends his own words, and what the GM already knows is dropped.
      gm.length = 0
      relay.playerTyped('I look aro')
      expect(relay.tableSend("I end Hero's turn.", { known: true })).toBe('waiting')
      expect(relay.view().waiting).toEqual({ count: 1, for: 'typing' })
      await new Promise((r) => setTimeout(r, 20))
      expect(gm).toEqual([])
      relay.playerTyped('und\r')
      await relay.gmPrompt('I look around', 's1')
      expect(relay.view().waiting).toBeNull()
      // Esc stops the GM without a Stop hook: the thinking sign goes, and table messages go through again.
      relay.playerTyped('\x1b')
      expect(relay.view().thinking).toBe(false)
      expect(relay.tableSend('Hello?')).toBe('sent')
      relay.dispose()
    }

    // counts what is left unsent in the console
    {
      const type = (...keys: string[]): number => keys.reduce(draftLength, 0)
      expect(type('abc', '\x7f', '\x7f', '\x7f')).toBe(0)
      expect(type('abc', '\x1b[D')).toBe(3)
      expect(type('\x1b[200~two\rlines\x1b[201~')).toBeGreaterThan(0)
      expect(type('abc', '\r')).toBe(0)
      expect(type('\x1b[A')).toBe(1)
    }

    // a whisper reaches the GM only: neither it nor the GM answer is handed to the Player
    {
      const { relay, gm, player } = make()
      expect(isWhisper('((secret)) The innkeeper is a spy.')).toBe(true)
      expect(isWhisper('  ((Whisper from the player)) x')).toBe(true)
      expect(isWhisper('I keep this secret.')).toBe(false)
      expect(relay.whisper('   ')).toMatchObject({ ok: false })

      relay.gmStopped({ message: 'A rat watches you. What do you do?', sessionId: 's1' })
      expect(relay.whisper('The rat is a wererat.')).toEqual({ ok: true })
      expect(gm[0]).toBe(typed(`${WHISPER_MARK} The rat is a wererat.`))
      await waitFor(() => gm.length === 2)
      const note = await relay.gmPrompt(gm[0].slice(6, -6), 's1')
      expect(note).toContain('WHISPER')
      expect(note).toContain('never sees it')
      // Typed straight into the console with ((secret)) works the same.
      const note2 = await relay.gmPrompt('((secret)) And the innkeeper knows.', 's1')
      expect(note2).toContain('WHISPER')
      relay.gmStopped({ message: 'Noted: the rat is a wererat.', sessionId: 's1' })
      relay.gmStopped({ message: 'Noted: the innkeeper knows.', sessionId: 's1' })
      expect(relay.view()).toMatchObject({ phase: 'idle', gmBusy: false, exchanges: 0 })

      await relay.step()
      const handed = player[0]
      expect(handed).toContain('A rat watches you.')
      expect(handed).not.toMatch(/wererat|innkeeper|Whisper|secret/i)
      expect(handed).not.toContain('said to the GM')
    }
  })

  it('what the table shows while the GM answers a whisper is kept from the Player (and 2 more)', async () => {
    // what the table shows while the GM answers a whisper is kept from the Player
    {
      const { relay, player, log } = make()
      relay.gmStopped({ message: 'A rat watches you.', sessionId: 's1' })
      await relay.gmPrompt('((secret)) The rat is a wererat.', 's1')
      log.push({ seq: 3, text: 'The GM narrates: the rat eyes flash red.' })
      relay.gmStopped({ message: 'Noted.', sessionId: 's1' })
      log.push({ seq: 4, text: 'The rat squeaks.' })
      await relay.step()
      expect(player[0]).toContain('The rat squeaks.')
      expect(player[0]).not.toContain('eyes flash red')
      expect(player[0]).not.toContain('Noted.')
    }

    // a whisper slipped into a running reply: that reply is withheld and the GM is asked again for the players
    {
      const { relay, gm, player, log } = make()
      relay.gmStopped({ message: 'A rat watches you.', sessionId: 's1' })
      await relay.step()
      relay.playerStopped({ message: 'Mira shoos the rat.', sessionId: 'p1' })
      await relay.gmPrompt(gm[0].slice(6, -6), 's1')
      // The player whispers while the GM is still answering, and Claude Code folds it into that reply (one Stop for both).
      await relay.gmPrompt('((secret)) The rat is a wererat; it bites.', 's1')
      log.push({ seq: 3, text: 'The rat bites Mira, and its eyes flash red.' })
      relay.gmStopped({ message: 'The rat bites Mira. (The player: noted, it is a wererat.)', sessionId: 's1' })
      expect(relay.view().phase).toBe('gm')
      await waitFor(() => gm.some((d) => d.includes(RECAP_AFTER_WHISPER)))
      await relay.gmPrompt(RECAP_AFTER_WHISPER, 's1')
      log.push({ seq: 4, text: 'The rat bites Mira.' })
      relay.gmStopped({ message: 'The rat sinks its teeth into Mira. What now?', sessionId: 's1' })
      expect(relay.view()).toMatchObject({ phase: 'idle', exchanges: 1 })
      await relay.step()
      const handed = player[player.length - 1]
      expect(handed).toContain('The rat sinks its teeth into Mira.')
      expect(handed).not.toMatch(/wererat|eyes flash red|noted/i)
    }

    // a whisper queued behind a running reply: both replies stay secret-safe
    {
      const { relay, gm, player } = make()
      await relay.gmPrompt('I open the door.', 's1')
      // The whisper's prompt is reported before the running reply's Stop, but it gets its own Stop afterwards.
      await relay.gmPrompt('((secret)) Behind the door is the spy.', 's1')
      relay.gmStopped({ message: 'The door creaks open.', sessionId: 's1' })
      await waitFor(() => gm.some((d) => d.includes(RECAP_AFTER_WHISPER)))
      relay.gmStopped({ message: 'Noted: the spy waits behind the door.', sessionId: 's1' })
      await relay.gmPrompt(RECAP_AFTER_WHISPER, 's1')
      relay.gmStopped({ message: 'The door stands open on a dark room.', sessionId: 's1' })
      await relay.step()
      const handed = player[player.length - 1]
      expect(handed).toContain('The door stands open on a dark room.')
      expect(handed).not.toMatch(/spy|creaks/i)
    }
  })

  it('one Step is one exchange: GM words to the Player, its answer to the GM, then idle again (and 1 more)', async () => {
    // one Step is one exchange: GM words to the Player, its answer to the GM, then idle again
    {
      const { relay, gm, player, logged, log } = make()
      relay.gmStopped({ message: 'A rat watches you. What do you do?', sessionId: 's1' })
      await relay.step()
      expect(relay.view().phase).toBe('player')
      expect(player[0]).toBe(typed(player[0].slice(6, -6)))
      expect(player[0]).toContain('A rat watches you.')
      expect(player[0]).toContain('The GM narrates the cellar.')
      await waitFor(() => player.length === 2)
      expect(player[1]).toBe('\r')
      // A second press while waiting changes nothing.
      await relay.step()
      expect(player.length).toBe(2)

      relay.playerStopped({ message: 'Mira draws her bow. "Shoo."', sessionId: 'p1' })
      expect(relay.view().phase).toBe('gm')
      expect(gm[0]).toContain(`${FROM_PLAYER_MARK}, speaking for Mira))`)
      expect(gm[0]).toContain('Mira draws her bow.')
      await waitFor(() => gm.length === 2)
      expect(logged).toEqual(['The AI player answered for Mira.'])

      // The GM is told who is speaking: in full the first time in a conversation, briefly after that.
      const first = await relay.gmPrompt(gm[0], 's1')
      expect(first).toContain('a second Claude that sits at the table as a player')
      expect(first).toContain('the AI player plays Mira; the player plays Hero')
      expect(relay.view().gmBusy).toBe(true)
      const again = await relay.gmPrompt(gm[0], 's1')
      expect(again!.length).toBeLessThan(first!.length)
      expect(await relay.gmPrompt('I open the door.', 's1')).toBeNull()
      // The app's own messages and slash commands are not the player's words.
      await relay.gmPrompt('((New session. Follow your start-up routine.))', 's1')
      await relay.gmPrompt('/compact', 's1')

      relay.gmStopped({ message: 'The rat flees.', sessionId: 's1' })
      expect(relay.view()).toMatchObject({ phase: 'idle', gmBusy: false, exchanges: 1 })

      // The next hand-over carries only what is new.
      log.push({ seq: 3, text: 'The rat runs off.' })
      await relay.step()
      const next = player[player.length - 1]
      expect(next).toContain('The rat runs off.')
      expect(next).toContain('The rat flees.')
      expect(next).not.toContain('The GM narrates the cellar.')
      // What the player typed to the GM in between reaches the Player once, so its characters can answer him.
      expect(next).toContain('The player (who plays Hero) said to the GM')
      expect(next).toContain('- I open the door.')
      expect(next).not.toContain('start-up routine')
      expect(next).not.toContain('/compact')
      expect(next.indexOf('I open the door.')).toBeLessThan(next.indexOf('The GM says:'))
      relay.playerStopped({ message: 'Mira follows.', sessionId: 'p1' })
      relay.gmStopped({ message: 'The door opens.', sessionId: 's1' })
      await relay.step()
      expect(player[player.length - 1]).not.toContain('I open the door.')
      relay.dispose()
    }

    // does not start without an AI character or a running Player, and says why
    {
      const none = make({ party: [{ sheet: 'hero', name: 'Hero', kind: 'pc', who: 'player', note: '' }] })
      expect((await none.relay.step()).note).toMatch(/Who plays/)
      expect(none.player).toEqual([])
      const stopped = make({ playerRunning: false })
      expect((await stopped.relay.step()).note).toMatch(/not running/)
      expect(stopped.player).toEqual([])
    }
  })

  it('an empty answer, a stopped GM and Stop waiting all return to idle without typing into the GM console (and 1 more)', async () => {
    // an empty answer, a stopped GM and Stop waiting all return to idle without typing into the GM console
    {
      const a = make()
      await a.relay.step()
      a.relay.playerStopped({ message: null, sessionId: 'p' })
      expect(a.relay.view().phase).toBe('idle')
      expect(a.gm).toEqual([])
      const b = make({ gmRunning: false })
      await b.relay.step()
      b.relay.playerStopped({ message: 'Hello.', sessionId: 'p' })
      expect(b.relay.view().phase).toBe('idle')
      expect(b.gm).toEqual([])
      const c = make()
      await c.relay.step()
      expect(c.relay.cancel().phase).toBe('idle')
      // A late answer after Stop waiting is not passed on.
      c.relay.playerStopped({ message: 'Late.', sessionId: 'p' })
      expect(c.gm).toEqual([])
      a.relay.dispose()
      b.relay.dispose()
      c.relay.dispose()
    }

    // Auto: the AI player goes by itself each time the GM finishes, once the table has stopped playing
    {
      let playing = true
      const { relay, gm, player } = make({ tableBusy: () => playing })
      expect(relay.view().auto).toBe(false)
      relay.gmStopped({ message: 'A rat watches you.', sessionId: 's1' })
      await new Promise((r) => setTimeout(r, 40))
      expect(player.length).toBe(0) // off: nothing moves without Step
      relay.setAuto(true)
      expect(relay.view().auto).toBe(true)
      await new Promise((r) => setTimeout(r, 40))
      expect(player.length).toBe(0) // the narration is still playing
      playing = false
      await waitFor(() => relay.view().phase === 'player')
      expect(player[0]).toContain('A rat watches you.')
      relay.playerStopped({ message: 'Mira nocks an arrow.', sessionId: 'p1' })
      expect(gm[0]).toContain('Mira nocks an arrow.')
      await relay.gmPrompt(gm[0], 's1')
      relay.gmStopped({ message: 'The rat bolts.', sessionId: 's1' })
      // No Step pressed: the next exchange starts by itself.
      await waitFor(() => relay.view().phase === 'player')
      expect(player.some((d) => d.includes('The rat bolts.'))).toBe(true)
      // Switching it off stops the next one.
      relay.playerStopped({ message: 'Mira lowers the bow.', sessionId: 'p1' })
      relay.setAuto(false)
      const sent = player.length
      relay.gmStopped({ message: 'Quiet again.', sessionId: 's1' })
      await new Promise((r) => setTimeout(r, 40))
      expect(player.length).toBe(sent)
      expect(relay.view()).toMatchObject({ phase: 'idle', auto: false })
      relay.dispose()
    }
  })

  it('Auto never types over the player: it waits while he types, lets his message go first, and waits for him when the Player says so (and 1 more)', async () => {
    // Auto never types over the player: it waits while he types, lets his message go first, and waits for him when the Player says so
    {
      const { relay, gm, player } = make()
      relay.setAuto(true)
      await waitFor(() => relay.view().phase === 'player')
      // The player starts typing to the GM while the Player thinks: its answer is kept back.
      relay.playerTyped('I ')
      relay.playerStopped({ message: 'Mira waits by the door.', sessionId: 'p1' })
      expect(gm.length).toBe(0)
      expect(relay.view().note).toMatch(/waiting until you and the GM have finished/)
      relay.playerTyped('\r')
      await relay.gmPrompt('I open the door.', 's1')
      await new Promise((r) => setTimeout(r, 30))
      expect(gm.length).toBe(0) // the GM is answering the player
      relay.gmStopped({ message: 'The door creaks open.', sessionId: 's1' })
      await waitFor(() => gm.length >= 1)
      expect(gm[0]).toContain('Mira waits by the door.')
      expect(relay.view().phase).toBe('gm')
      await relay.gmPrompt(gm[0], 's1')
      relay.gmStopped({ message: 'Hero, the guard asks your name.', sessionId: 's1' })
      await waitFor(() => relay.view().phase === 'player')
      // The moment is the player's: nothing goes to the GM, and Auto stays on for afterwards.
      const before = gm.length
      relay.playerStopped({ message: '((Wait for the player)) The guard asked Hero his name.', sessionId: 'p1' })
      expect(gm.length).toBe(before)
      expect(relay.view()).toMatchObject({ phase: 'idle', auto: true, note: 'The AI player is waiting for you: The guard asked Hero his name.' })
      await relay.gmPrompt('"Hero of Millbrook."', 's1')
      relay.gmStopped({ message: 'The guard nods.', sessionId: 's1' })
      await waitFor(() => relay.view().phase === 'player')
      // Stop waiting switches Auto off as well.
      relay.cancel()
      expect(relay.view()).toMatchObject({ phase: 'idle', auto: false })
      relay.dispose()
    }

    // Auto pauses after a long run without the player, and switches off when a step cannot start
    {
      const { relay, gm } = make()
      relay.setAuto(true)
      for (let i = 0; i < AUTO_LIMIT; i++) {
        await waitFor(() => relay.view().phase === 'player')
        relay.playerStopped({ message: `Mira acts ${i}.`, sessionId: 'p1' })
        await relay.gmPrompt(gm.filter((d) => d.includes(FROM_PLAYER_MARK)).pop()!.slice(6, -6), 's1')
        relay.gmStopped({ message: `Reply ${i}.`, sessionId: 's1' })
      }
      await waitFor(() => relay.view().auto === false)
      expect(relay.view().note).toMatch(/Auto paused after 25 exchanges in a row/)
      expect(relay.view().phase).toBe('idle')
      relay.dispose()

      const off = make({ playerRunning: false })
      off.relay.setAuto(true)
      await waitFor(() => off.relay.view().auto === false)
      expect(off.relay.view().note).toMatch(/Player console is not running/)
      off.relay.dispose()
    }
  })
})

describe('the Player\'s side of the table server', () => {
  let dir: string
  let cleanup: () => Promise<void>
  let table: Table
  let mcp: RunningMcpServer
  let stops: [string, string][]
  const clients: Client[] = []

  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    table = await Table.open(dir, { rng: seededRng(7), systemsDir: SYSTEMS })
    stops = []
    mcp = await startMcpServer({
      table: () => table,
      registerPlayer: (server) => registerPlayerTools(server, { table: () => table, party: async (t) => partyFor(t, await readSetup(t.dir)) }),
      onStop: (who, body) => stops.push([who, body])
    })
  })

  afterEach(async () => {
    for (const c of clients.splice(0)) await c.close()
    await mcp.close()
    await table.close()
    await cleanup()
  })

  async function connect(url: string, token: string): Promise<Client> {
    const c = new Client({ name: 'test', version: '0' })
    await c.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }))
    clients.push(c)
    return c
  }
  async function call(c: Client, name: string, args: Record<string, unknown> = {}): Promise<{ text: string; isError: boolean }> {
    const r = await c.callTool({ name, arguments: args })
    const content = r.content as { type: string; text?: string }[]
    return { text: content.filter((x) => x.type === 'text').map((x) => x.text).join('\n'), isError: !!r.isError }
  }
  function post(p: string, token: string, body = '{}'): Promise<number> {
    return new Promise((resolve, reject) => {
      const req = http.request({ host: '127.0.0.1', port: mcp.port, path: p, method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` } }, (res) => {
        res.resume()
        res.on('end', () => resolve(res.statusCode ?? 0))
      })
      req.on('error', reject)
      req.end(body)
    })
  }

  it('the Player has its own token and only the player tools', async () => {
    // has its own token: neither side can use the other's address
    expect(mcp.playerToken).not.toBe(mcp.token)
    expect(await post('/player/mcp', mcp.token)).toBe(401)
    expect(await post('/mcp', mcp.playerToken)).toBe(401)
    expect(await post('/player/hooks/stop', mcp.token)).toBe(401)
    expect(await post('/hooks/stop', mcp.playerToken)).toBe(401)
    expect(await post('/player/anything', mcp.playerToken)).toBe(404)

    // offers only the player tools
    {
      const c = await connect(mcp.playerUrl, mcp.playerToken)
      const names = (await c.listTools()).tools.map((t) => t.name).sort()
      expect(names).toEqual(['bond', 'buy', 'check_sheets', 'edit_sheet', 'look', 'move', 'my_characters', 'notebook', 'record', 'records', 'roll', 'story'])
    }

    // says so when no character is the AI player's
    {
      const c = await connect(mcp.playerUrl, mcp.playerToken)
      const r = await call(c, 'look')
      expect(r.isError).toBe(true)
      expect(r.text).toMatch(/No character is set to the AI player/)
    }
  })

  it('passes each console\'s Stop hook on, marked with who it came from', async () => {
    expect(await post('/hooks/stop', mcp.token, '{"last_assistant_message":"gm"}')).toBe(200)
    expect(await post('/player/hooks/stop', mcp.playerToken, '{"last_assistant_message":"pl"}')).toBe(200)
    expect(stops.map(([w]) => w)).toEqual(['gm', 'player'])
    expect(stopInput(stops[1][1]).message).toBe('pl')
  })

  it('shows its own sheet without the GM\'s notes, sees only what the party sees, and moves and rolls only for its own characters', async () => {
    const gm = await connect(mcp.url, mcp.token)
    await call(gm, 'update_sheet', { sheet: 'mira', set: { gmNotes: 'SECRETLY A SPY', tactics: 'KEEPS TO RANGE' } })
    await call(gm, 'create_scene', { id: 'cellar', name: 'Cellar', cols: 10, rows: 10, set: true })
    await call(gm, 'add_token', { name: 'Hero', cell: 'A1', owner: 'player', sheet: 'hero' })
    await call(gm, 'add_token', { name: 'Mira', cell: 'B1', sheet: 'mira' })
    await call(gm, 'add_token', { name: 'Goblin', cell: 'F5', hp: { current: 7, max: 7 } })
    await call(gm, 'add_token', { name: 'Lurker', cell: 'H8', hidden: true })
    await changeSetup(table, { sheet: 'mira', who: 'ai', note: 'Dry and wary.' })
    expect((await readSetup(dir)).notes.mira).toBe('Dry and wary.')

    const c = await connect(mcp.playerUrl, mcp.playerToken)
    const mine = await call(c, 'my_characters')
    expect(mine.text).toContain('Mira')
    expect(mine.text).not.toContain('Hero')
    const sheet = await call(c, 'my_characters', { character: 'Mira' })
    expect(sheet.text).toContain('Full sheet')
    expect(sheet.text).not.toContain('SECRETLY A SPY')
    expect(sheet.text).not.toContain('KEEPS TO RANGE')
    expect((await call(c, 'my_characters', { character: 'Hero' })).isError).toBe(true)

    const look = await call(c, 'look')
    expect(look.text).toContain('Mira (id')
    expect(look.text).toContain('YOURS')
    expect(look.text).toContain("The player's character")
    expect(look.text).toContain('Goblin')
    expect(look.text).not.toContain('Lurker')
    // An enemy's exact HP is the GM's to know.
    expect(look.text).not.toMatch(/Goblin[^\n]*HP 7/)

    const moved = await call(c, 'move', { character: 'Mira', path: ['B3'] })
    expect(moved.isError).toBe(false)
    expect(table.scene!.tokens.find((t) => t.name === 'Mira')!.cell).toBe('B3')
    const events = table.events.undelivered().map((e) => e.text).join('\n')
    expect(events).toContain('Mira (AI player) moved Mira')
    expect((await call(c, 'move', { character: 'Hero', path: ['A3'] })).isError).toBe(true)
    expect(table.scene!.tokens.find((t) => t.name === 'Hero')!.cell).toBe('A1')

    const roll = await call(c, 'roll', { formula: '1d20+3', reason: 'Stealth' })
    expect(roll.text).toMatch(/Mira rolled 1d20\+3 for Stealth/)
    expect(table.events.undelivered().map((e) => e.text).join('\n')).toContain('Mira (AI player) rolled 1d20+3 for Mira, Stealth')

    const story = await call(c, 'story', { last: 5 })
    expect(story.text).toContain('Mira (AI player) rolls')

    // It keeps its own sheet: spending, items and hit points, each told to the GM under the character's name.
    const spent = await call(c, 'edit_sheet', { character: 'Mira', action: { type: 'resource', id: 'arrows', delta: -2 } })
    expect(spent.isError).toBe(false)
    expect(spent.text).toContain('Arrows 18/20')
    expect(table.sheets.require('mira').resources.find((r) => r.id === 'arrows')!.current).toBe(18)
    await call(c, 'edit_sheet', { action: { type: 'list', list: 'inventory', op: 'add', item: { name: 'Silver key', qty: 1 } } })
    expect(table.sheets.require('mira').inventory.some((i) => i.name === 'Silver key')).toBe(true)
    await call(c, 'edit_sheet', { action: { type: 'hp', change: -3 } })
    expect(table.sheets.require('mira').hp.current).toBe(13)
    const told = table.events.undelivered().map((e) => e.text).join('\n')
    expect(told).toContain('Mira (AI player)')
    expect(told).toMatch(/Arrows/)
    // Not another's sheet, not the GM's notes, not the player's Undo, and nothing it cannot name.
    expect((await call(c, 'edit_sheet', { character: 'Hero', action: { type: 'hp', change: -1 } })).isError).toBe(true)
    expect(table.sheets.require('hero').hp.current).toBe(table.sheets.require('hero').hp.max)
    expect((await call(c, 'edit_sheet', { action: { type: 'set', key: 'gmNotes', value: 'x' } })).isError).toBe(true)
    expect((await call(c, 'edit_sheet', { action: { type: 'undo' } })).isError).toBe(true)
    expect((await call(c, 'edit_sheet', { action: { type: 'nonsense' } })).isError).toBe(true)
    expect(table.sheets.require('mira').gmNotes).toBe('SECRETLY A SPY')
  })

  it('sees a shop\'s wares and buys onto its own character\'s sheet with that character\'s coin', async () => {
    const gm = await connect(mcp.url, mcp.token)
    await changeSetup(table, { sheet: 'mira', who: 'ai', note: '' })
    await table.sheets.update('mira', (s) => ({ ...s, values: { ...s.values, gp: 10 } }))
    const heroGp = table.sheets.require('hero').values.gp
    const made = await call(gm, 'write_scene_card', {
      id: 'stall',
      name: 'Market stall',
      shop: {
        name: "Bela's stall",
        wares: [
          { name: 'Rope', price: '1 gp', stock: 3 },
          { name: 'Fine cloak', price: '50 gp' },
          { name: 'Stolen map', price: '5 gp', hidden: true }
        ]
      }
    })
    expect(made.isError).toBe(false)
    const c = await connect(mcp.playerUrl, mcp.playerToken)
    expect((await call(c, 'buy', { ware: 'rope' })).isError).toBe(true) // the shop is not on show yet
    await call(gm, 'show_view', { view: 'card', id: 'stall' })
    const seen = await call(c, 'look')
    expect(seen.text).toContain("Bela's stall")
    expect(seen.text).toContain('- Rope (id rope): 1 gp, 3 left')
    expect(seen.text).toContain('Fine cloak')
    expect(seen.text).not.toContain('Stolen map')

    const bought = await call(c, 'buy', { character: 'Mira', ware: 'Rope', count: 2 })
    expect(bought.isError).toBe(false)
    expect(bought.text).toBe('Bought 2 × Rope for 2 gp. Mira has 8 gp left.')
    expect(table.sheets.require('mira').values.gp).toBe(8)
    expect(table.sheets.require('mira').inventory.find((i) => i.name === 'Rope')?.qty).toBe(2)
    expect(table.cards.get('stall')!.shop!.wares[0].stock).toBe(1)
    expect(table.sheets.require('hero').values.gp).toBe(heroGp)
    expect(table.events.undelivered().map((e) => e.text).join('\n')).toContain("Mira (AI player) buys 2 × Rope for 2 gp at Bela's stall")
    // Not beyond its purse or the stock, not hidden wares, and never for a character that is not its own.
    expect((await call(c, 'buy', { ware: 'fine-cloak' })).text).toMatch(/Not enough coin/)
    expect((await call(c, 'buy', { ware: 'rope', count: 2 })).text).toMatch(/Only 1 left/)
    expect((await call(c, 'buy', { ware: 'stolen-map' })).isError).toBe(true)
    expect((await call(c, 'buy', { character: 'Hero', ware: 'rope' })).isError).toBe(true)
    expect(table.sheets.require('hero').values.gp).toBe(heroGp)
  })

  it('keeps a notebook for each of its characters and one of its own, which outlast the console', async () => {
    await changeSetup(table, { sheet: 'mira', who: 'ai', note: '' })
    const c = await connect(mcp.playerUrl, mcp.playerToken)
    expect((await call(c, 'notebook', { action: 'read' })).text).toContain('(nothing written yet)')
    const added = await call(c, 'notebook', { action: 'add', whose: 'Mira', text: 'The ferryman lied about\nthe toll. I owe Hero a drink.' })
    expect(added.isError).toBe(false)
    await call(c, 'notebook', { action: 'add', whose: 'me', text: 'The player likes short answers.' })
    expect(await readNotebook(dir, 'mira')).toMatch(/^- Day \d+: The ferryman lied about the toll\. I owe Hero a drink\.$/)
    expect(await readNotebook(dir, OWN_NOTEBOOK)).toContain('The player likes short answers.')
    const all = await call(c, 'notebook', { action: 'read' })
    expect(all.text).toContain("## Mira's notebook")
    expect(all.text).toContain('The ferryman lied')
    expect(all.text).toContain('## Your own notebook')
    // Tidying replaces the whole notebook; one that is too long is refused and nothing is lost.
    await call(c, 'notebook', { action: 'rewrite', whose: 'Mira', text: 'Trusts Hero. Wary of ferrymen.' })
    expect(await readNotebook(dir, 'mira')).toBe('Trusts Hero. Wary of ferrymen.')
    expect((await call(c, 'notebook', { action: 'rewrite', whose: 'Mira', text: 'x'.repeat(NOTEBOOK_MAX + 1) })).isError).toBe(true)
    expect(await readNotebook(dir, 'mira')).toBe('Trusts Hero. Wary of ferrymen.')
    // Never a notebook for a character that is not its own.
    expect((await call(c, 'notebook', { action: 'add', whose: 'Hero', text: 'x' })).isError).toBe(true)
    expect(await readNotebook(dir, 'hero')).toBe('')
  })

  it("keeps its own characters' bonds and adds only its own characters' deeds to the record", async () => {
    await changeSetup(table, { sheet: 'mira', who: 'ai', note: '' })
    const c = await connect(mcp.playerUrl, mcp.playerToken)
    expect((await call(c, 'bond', { action: 'set', character: 'Mira', about: 'Tobin', text: 'Waters the ale; I keep my coin close.' })).text).toContain("Mira's bond toward Tobin")
    expect((await call(c, 'bond', { action: 'set', character: 'Hero', about: 'Tobin', text: 'x' })).isError).toBe(true)
    expect((await call(c, 'bond', { action: 'list' })).text).toContain('- Tobin: Waters the ale')
    expect((await call(c, 'record', { action: 'add', kind: 'robbed', text: 'Mira lifted his purse.', whom: ['Tobin'], by: ['Mira'] })).isError).toBe(false)
    expect((await call(c, 'record', { action: 'add', kind: 'robbed', text: 'Hero lifted his purse.', whom: ['Tobin'], by: ['Hero'] })).isError).toBe(true)
    expect((await call(c, 'record', { action: 'list', about: 'Tobin' })).text).toContain('Mira lifted his purse.')
  })

  it('the GM can read who plays whom and write a character note, but not change who plays', async () => {
    const gm = await connect(mcp.url, mcp.token)
    const list = await call(gm, 'player_note')
    expect(list.text).toContain('Hero (sheet hero): played by The player. No note yet.')
    expect(list.text).toContain('Mira (sheet mira): played by GM')
    const saved = await call(gm, 'player_note', { character: 'Mira', note: 'Dry and wary; counts the exits.' })
    expect(saved.text).toContain('Saved the note for Mira.')
    expect(saved.text).toContain('once the player hands Mira to the AI player')
    const setup = await readSetup(dir)
    expect(setup.notes.mira).toBe('Dry and wary; counts the exits.')
    expect(setup.who).toEqual({})
    await changeSetup(table, { sheet: 'mira', who: 'ai' })
    expect((await call(gm, 'player_note', { character: 'mira' })).text).toContain('played by AI player. Note: Dry and wary')
    expect((await call(gm, 'player_note', { character: 'Mira', note: '' })).text).toContain('Cleared the note for Mira.')
    expect((await readSetup(dir)).notes.mira).toBeUndefined()
    expect((await readSetup(dir)).who.mira).toBe('ai')
    expect((await call(gm, 'player_note', { character: 'Nobody', note: 'x' })).isError).toBe(true)
    // The Player has no such tool.
    const c = await connect(mcp.playerUrl, mcp.playerToken)
    expect((await c.listTools()).tools.map((t) => t.name)).not.toContain('player_note')
  })
})


describe("the Player's records (journal, log, calendar, lore)", () => {
  let dir: string
  let cleanup: () => Promise<void>
  let table: Table
  let root: string
  let world: WorldLibrary | null

  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    table = await Table.open(dir, { rng: seededRng(7), systemsDir: SYSTEMS })
    root = await mkdtemp(path.join(os.tmpdir(), 'tabletop-records-'))
    const w = path.join(root, 'Worlds', 'Testland')
    await mkdir(path.join(w, 'GM only'), { recursive: true })
    await writeFile(path.join(w, 'Testland - Places.md'), '# Testland - Places\n\n## Harrowgate\n\nA walled market town on the spice road.\n\n## The Drowned Lantern\n\nA tavern by the docks.\n')
    await writeFile(path.join(w, 'GM only', 'Plots.md'), '# Plots\n\n## Harrowgate cult\n\nThe mayor of Harrowgate SECRETLY SERVES THE CULT.\n')
    world = await WorldLibrary.open(path.join(root, 'Worlds'), 'Testland')
  })
  afterEach(async () => {
    await table.close()
    await cleanup()
    await rm(root, { recursive: true, force: true })
  })
  const NONE: HiddenFilter = { seq: () => false, text: () => false }
  const read = async (a: Parameters<typeof playerRecords>[1], hidden = NONE) => {
    const r = await playerRecords(table, a, world, hidden)
    return { text: r.content.map((c) => ('text' in c ? c.text : '')).join('\n'), isError: !!r.isError }
  }

  it('lists, reads and searches the journal, and long pages come in parts', async () => {
    await table.notes.writeTab({ id: 'quests', title: 'Quests', group: 'Quests', content: '- Find the caravan master in Harrowgate\n- Pay back Pell' })
    expect((await read({ what: 'journal' })).text).toMatch(/quests: "Quests"/)
    expect((await read({ what: 'journal', id: 'Quests' })).text).toContain('Pay back Pell')
    expect((await read({ what: 'journal', search: 'caravan harrowgate' })).text).toContain('[quests] - Find the caravan master')
    expect((await read({ what: 'journal', id: 'nope' })).isError).toBe(true)
    const long = Array.from({ length: 3000 }, (_, i) => `line ${i}`).join('\n')
    const p1 = textPart(long, 1)
    const p2 = textPart(long, 2)
    expect(p1.parts).toBeGreaterThan(1)
    expect(p1.text.length).toBeLessThanOrEqual(12000)
    expect(p1.text + '\n' + p2.text).toBe(long.slice(0, p1.text.length + 1 + p2.text.length))
  })

  it("never shows the log lines or session log bullets that answered the player's whisper", async () => {
    await table.logLine('gm', 'note', 'The rat squeaks.')
    await table.logLine('gm', 'say', 'The rat eyes flash red.')
    const secret = table.log.recent(1)[0]
    await table.logLine('gm', 'note', 'The door creaks.')
    await rememberHidden(dir, [{ seq: secret.seq, text: secret.text }])
    const hidden = await readHidden(dir)
    const log = await read({ what: 'log' }, hidden)
    expect(log.text).toContain('The rat squeaks.')
    expect(log.text).toContain('The door creaks.')
    expect(log.text).not.toContain('flash red')
    const tab = table.notes.tabs().find((x) => x.sessionLog)!
    expect(tab.body).toContain('flash red')
    const page = await read({ what: 'journal', id: tab.id }, hidden)
    expect(page.text).toContain('The door creaks.')
    expect(page.text).not.toContain('flash red')
    expect((await read({ what: 'journal', search: 'red' }, hidden)).text).not.toContain('flash red')
    expect(stripHiddenBullets('- **10:00** *Run!*\n- **10:01** ok', { seq: () => false, text: (t) => t === 'Run!' })).toBe('- **10:01** ok')
    // A whisper still being answered: its lines are kept back before they are written down.
    const live = await readHidden(dir, (n) => n > secret.seq)
    expect((await read({ what: 'log' }, live)).text).not.toContain('The door creaks.')
  })

  it("shows the calendar as the player's tab does, without the GM's secret entries", async () => {
    const cal = await calendarFor(table)
    const day = table.campaign.current?.day ?? 1
    await addEntry(table, cal, { title: 'Pay the smith', day: day + 2 } as Parameters<typeof addEntry>[2], 'gm')
    await addEntry(table, cal, { title: 'AMBUSH AT THE FORD', day: day + 3 } as Parameters<typeof addEntry>[2], 'gm', { hidden: true })
    const r = await read({ what: 'calendar' })
    expect(r.text).toContain('Today is')
    expect(r.text).toContain('Pay the smith')
    expect(r.text).not.toMatch(/AMBUSH|SECRET/)
    expect((await read({ what: 'calendar', from: day, to: day + 10 })).text).not.toContain('AMBUSH')
  })

  it('reads and searches the public lore of the campaign\'s own world only', async () => {
    const list = await read({ what: 'lore' })
    expect(list.text).toContain('Testland - Places')
    expect(list.text).not.toContain('Plots')
    const hits = await read({ what: 'lore', search: 'Harrowgate' })
    expect(hits.text).toContain('Harrowgate')
    expect(hits.text).not.toContain('SECRETLY')
    expect((await read({ what: 'lore', id: 'Harrowgate' })).text).toContain('walled market town')
    expect((await read({ what: 'lore', id: 'Harrowgate cult' })).text).not.toContain('SECRETLY')
    world = null
    expect((await read({ what: 'lore' })).text).toMatch(/isn't set in one of the player's worlds/)
  })
})
