import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdir, readFile, symlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseFrontMatter, serializeFrontMatter } from '../../src/shared/frontMatter'
import { cardSummary, replaceSection, setTask, summariseEdit, taskLines, isSafeAssetPath, type JournalTab } from '../../src/shared/notes'
import { Table } from '../../src/main/table'
import { assetFile } from '../../src/main/assets'
import { renderMarkdown } from '../../src/renderer/src/markdownRender'
import { tempCampaign, waitFor } from './helpers'

describe('front matter', () => {
  it('reads strings, numbers, booleans and lists, and writes them back; treats a file without front matter as all body', () => {
    // reads strings, numbers, booleans and lists, and writes them back
    {
      const d = parseFrontMatter('---\ntitle: "Quests: main"\norder: 3\npinned: yes\ntags: [a, "b c"]\nmore:\n  - x\n  - y\n---\n\nBody\n')
      expect(d.meta).toEqual({ title: 'Quests: main', order: 3, pinned: true, tags: ['a', 'b c'], more: ['x', 'y'] })
      expect(d.body).toBe('\nBody\n')
      const again = parseFrontMatter(serializeFrontMatter(d.meta, d.body))
      expect(again.meta).toEqual(d.meta)
      expect(again.body.trim()).toBe('Body')
    }

    // treats a file without front matter as all body
    expect(parseFrontMatter('# Hi\n')).toEqual({ meta: {}, body: '# Hi\n', hasMeta: false })
  })
})

describe('markdown helpers', () => {
  const body = 'Intro\n\n## Leads\n- [ ] Ask Tobin\n- [x] Find the cart\n\n## Other\ntext\n'
  it('finds and ticks checkboxes by line; replaces one section, or adds it; summarises a card for the pop-up on the map; describes edits for the GM', () => {
    // finds and ticks checkboxes by line
    expect(taskLines(body)).toEqual([
      { line: 3, checked: false, text: 'Ask Tobin' },
      { line: 4, checked: true, text: 'Find the cart' }
    ])
    expect(setTask(body, 3, true).body).toContain('- [x] Ask Tobin')
    expect(() => setTask(body, 0, true)).toThrow()

    // replaces one section, or adds it
    {
      const r = replaceSection(body, '## Leads', '- [ ] New lead')
      expect(r).toContain('## Leads\n\n- [ ] New lead\n\n## Other')
      expect(r).not.toContain('Ask Tobin')
      expect(replaceSection(body, 'Rumours', 'Ghosts')).toMatch(/## Rumours\n\nGhosts\n$/)
    }

    // summarises a card for the pop-up on the map
    {
      const card = '## About\n\nA *half-elf* scout who knows [[Tobin]] and [the docks](x.md).\n\n- Bow\n\n## Player notes\n\nMine'
      expect(cardSummary(card)).toBe('A half-elf scout who knows Tobin and the docks.')
      expect(cardSummary('- only a list')).toBe('')
      expect(cardSummary('word '.repeat(100), 40).length).toBeLessThanOrEqual(40)
    }

    // describes edits for the GM
    expect(summariseEdit(body, setTask(body, 3, true).body)).toBe('ticked "Ask Tobin"')
    expect(summariseEdit(body, body + 'Two\nThree\n')).toBe('added 2 lines')
    expect(summariseEdit(body, body + 'Met a fisherman.\n')).toBe('added "Met a fisherman."')
  })
})

describe('markdown safety', () => {
  it('shows raw HTML as text and never runs scripts (and 3 more)', () => {
    // shows raw HTML as text and never runs scripts
    {
      const html = renderMarkdown('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[x](javascript:alert(1))')
      expect(html).not.toMatch(/<script|<img|href="javascript/i)
      expect(html).toContain('&lt;script&gt;')
    }

    // loads images only from the campaign folder
    {
      const html = renderMarkdown('![a](images/map.png) ![b](https://evil.example/x.png) ![c](gm-secrets/plan.png) ![d](../x.png)')
      expect(html).toContain('src="tabletop-asset://campaign/images/map.png"')
      expect(html).not.toContain('evil.example')
      expect((html.match(/<img/g) ?? []).length).toBe(1)
    }

    // turns web links into ask-first links and [[Name]] into card links, and draws checkboxes
    {
      const html = renderMarkdown('[site](https://example.com) and [[Mira]]\n\n- [ ] Task')
      expect(html).toContain('data-external="https://example.com"')
      expect(html).toContain('href="#"')
      expect(html).toContain('data-wikilink="Mira"')
      expect(html).toContain('<input type="checkbox" class="task" data-line="2"')
    }

    // refuses gm-secrets, .. and non-images
    expect(isSafeAssetPath('art/mira.png')).toBe(true)
    for (const bad of ['gm-secrets/a.png', 'GM-Secrets/a.png', '../a.png', 'a/../../b.png', '/etc/a.png', 'C:/a.png', 'notes.md', 'file:///a.png']) {
      expect(isSafeAssetPath(bad)).toBe(false)
    }
  })
})

let dir: string
let cleanup: () => Promise<void>
let table: Table

beforeEach(async () => {
  ;({ dir, cleanup } = await tempCampaign())
  table = await Table.open(dir)
})
afterEach(async () => {
  await table.close()
  await cleanup()
})

describe('asset address', () => {
  it('serves campaign images and nothing else', async () => {
    await mkdir(path.join(dir, 'art'), { recursive: true })
    await writeFile(path.join(dir, 'art', 'mira.png'), 'x')
    await writeFile(path.join(dir, 'gm-secrets', 'plan.png'), 'x')
    expect(assetFile(dir, 'tabletop-asset://campaign/art/mira.png')).toMatch(/mira\.png$/)
    expect(assetFile(dir, 'tabletop-asset://campaign/gm-secrets/plan.png')).toBeNull()
    expect(assetFile(dir, 'tabletop-asset://campaign/art/%2E%2E/gm-secrets/plan.png')).toBeNull()
    expect(assetFile(dir, 'tabletop-asset://campaign/art%2F..%2Fgm-secrets%2Fplan.png')).toBeNull()
    expect(assetFile(dir, 'tabletop-asset://other/art/mira.png')).toBeNull()
    expect(assetFile(dir, 'tabletop-asset://campaign/art/missing.png')).toBeNull()
  })

  it('refuses a link that leads into gm-secrets', async () => {
    await writeFile(path.join(dir, 'gm-secrets', 'plan.png'), 'x')
    try {
      await symlink(path.join(dir, 'gm-secrets'), path.join(dir, 'pics'), 'junction')
    } catch {
      return // no permission to make links here
    }
    expect(assetFile(dir, 'tabletop-asset://campaign/pics/plan.png')).toBeNull()
  })
})

describe('journal', () => {
  it('reads tabs with groups, order and pins from the template', () => {
    const tabs = table.notes.tabs()
    expect(tabs[0]).toMatchObject({ id: 'quests', title: 'Quests', group: 'Quests', pinned: true })
    expect(tabs.map((t) => t.id)).toEqual(expect.arrayContaining(['drowned-lantern', 'table-guide']))
  })

  it('the GM writes tabs: replace, append and section', async () => {
    await table.notes.writeTab({ title: 'Rumours', group: 'Notes', content: 'One' })
    await table.notes.writeTab({ id: 'rumours', mode: 'append', content: 'Two' })
    await table.notes.writeTab({ id: 'rumours', mode: 'section', heading: '## Docks', content: 'Smugglers' })
    const text = await readFile(path.join(dir, 'journal', 'rumours.md'), 'utf8')
    expect(text).toMatch(/^---\ntitle: Rumours\ngroup: Notes\n---\n\nOne\nTwo\n\n## Docks\n\nSmugglers\n$/)
    await table.notes.organise([{ id: 'rumours', group: 'Places', order: 2 }])
    expect(table.notes.findTab('Rumours')).toMatchObject({ group: 'Places', order: 2 })
  })

  it("The player's edits are saved, summarised for the GM, and checked for conflicts", async () => {
    const tab = table.notes.findTab('quests')!
    const r = await table.notes.playerSaveTab('quests', tab.body + '\nMet Dellan at the docks.\n', tab.version)
    expect(r.result.ok).toBe(true)
    expect(r.event?.text).toBe('The player edited "Quests": added "Met Dellan at the docks.".')
    // Saving on top of an old version is refused with the newer text.
    const stale = await table.notes.playerSaveTab('quests', 'mine', tab.version)
    expect(stale.result).toMatchObject({ ok: false, conflict: { body: expect.stringContaining('Dellan') } })
    // "Keep mine" saves without the check.
    expect((await table.notes.playerSaveTab('quests', 'mine', null)).result.ok).toBe(true)
  })

  it('The player ticks a checkbox and the GM hears about it', async () => {
    const tab = table.notes.findTab('quests')!
    const line = taskLines(tab.body).find((t) => t.text === 'Find the missing caravan')!.line
    const r = await table.notes.playerToggleTask('quests', line, true, tab.version)
    expect(r.result.ok).toBe(true)
    expect(r.event?.text).toBe('The player ticked "Find the missing caravan" in "Quests".')
    expect(await readFile(path.join(dir, 'journal', 'quests.md'), 'utf8')).toContain('- [x] Find the missing caravan')
    await table.noteEvent(r.event)
    expect(await table.events.takeForGm()).toContain('The player ticked "Find the missing caravan"')
  })

  it('picks up pages the GM writes with file tools', async () => {
    await table.watch()
    await writeFile(path.join(dir, 'journal', 'loot.md'), '# Loot\n- 12 gp\n')
    await waitFor(() => !!table.notes.findTab('loot'))
    expect(table.notes.findTab('loot')).toMatchObject({ title: 'Loot', group: 'Notes' })
  })
})

const localDate = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

describe('small updates to the window', () => {
  /** What the table told the window about the journal: 'full' or the id of the one tab that changed. */
  function watchNotes(): string[] {
    const seen: string[] = []
    table.on('notes', (c?: { tab?: JournalTab }) => seen.push(c?.tab ? c.tab.id : 'full'))
    return seen
  }

  it('a session-log line sends only that tab (with its new text and version), not every tab and card', async () => {
    const time = new Date().toISOString()
    await table.notes.appendSessionLine({ seq: 1, time, who: 'gm', kind: 'note', text: 'The first line.' })
    const seen = watchNotes()
    const changes: { tab?: JournalTab }[] = []
    table.on('notes', (c?: { tab?: JournalTab }) => c && changes.push(c))
    await table.notes.appendSessionLine({ seq: 2, time, who: 'gm', kind: 'note', text: 'The bandit lunges.' })
    const id = table.notes.sessionLogId(localDate(new Date(time)))
    expect(seen).toEqual([id])
    const tab = changes[0].tab!
    expect(tab.body).toContain('The bandit lunges.')
    // The version the Journal tab checks for conflicts is the new one.
    expect(tab.version).toBe(table.notes.findTab(id)!.version)
    expect(tab).toEqual(table.notes.findTab(id))
  })

  it('a new tab, a renamed or moved tab and any card change send everything', async () => {
    const seen = watchNotes()
    await table.notes.writeTab({ title: 'Rumours', content: 'One' })
    await table.notes.writeTab({ id: 'rumours', mode: 'append', content: 'Two' })
    await table.notes.writeTab({ id: 'rumours', title: 'Gossip' })
    await table.notes.organise([{ id: 'rumours', order: 3 }])
    await table.notes.revealCard('Captain Vessa Rook', true)
    expect(seen).toEqual(['full', 'rumours', 'full', 'full', 'full'])
  })

  it("The player's own save of a page is a small update too", async () => {
    const seen = watchNotes()
    const tab = table.notes.findTab('quests')!
    await table.notes.playerSaveTab('quests', `${tab.body}
A note.
`, tab.version)
    expect(seen).toEqual(['quests'])
  })

  it('revealed cards are worked out again only when a card changes', async () => {
    expect([...table.notes.revealed()].sort()).toEqual(['hollin', 'mira', 'tobin'])
    const parse = vi.spyOn(table.notes, 'cards')
    for (let i = 0; i < 5; i++) table.view()
    expect(parse).not.toHaveBeenCalled()
    // A copy each time: changing it changes nothing.
    table.notes.revealed().add('bandit-captain')
    expect(table.notes.revealed().has('bandit-captain')).toBe(false)
    await table.notes.revealCard('bandit-captain', true)
    expect(table.notes.revealed().has('bandit-captain')).toBe(true)
    await table.notes.revealCard('bandit-captain', false)
    expect(table.notes.revealed().has('bandit-captain')).toBe(false)
    parse.mockRestore()
  })
})

describe('NPC cards', () => {
  it('hidden cards never reach the window, and tokens link only to revealed cards', () => {
    const view = table.notes.view()
    expect(view.npcs.map((c) => c.id).sort()).toEqual(['hollin', 'mira', 'tobin'])
    expect(JSON.stringify(view)).not.toContain('Vessa')
    const scene = table.view().scene!
    expect(scene.tokens.find((t) => t.id === 'mira')?.npc).toBe('mira')
    expect(JSON.stringify(table.view())).not.toContain('bandit-captain')
  })

  it('the GM reveals a card and it appears', async () => {
    const seen: string[][] = []
    table.notes.on('reveal', (ids: string[]) => seen.push(ids))
    await table.notes.revealCard('Captain Vessa Rook', true)
    expect(table.notes.view().npcs.map((c) => c.id)).toContain('bandit-captain')
    expect(seen).toEqual([['bandit-captain']])
  })

  it('write_npc_card keeps the player\'s notes when the GM replaces the body', async () => {
    const r = await table.notes.playerNpcNote('mira', { action: 'add', text: 'Likes apples.' })
    expect(r.event?.text).toContain('Likes apples.')
    await table.notes.writeCard({ id: 'mira', body: 'A new description.', attitude: 'neutral' })
    const card = table.notes.findCard('mira')!
    expect(card.body).toContain('A new description.')
    expect(card.notes).toContainEqual({ by: 'player', text: 'Likes apples.' })
    expect(card.attitude).toBe('neutral')
  })

  it('new cards start hidden; the player cannot write notes on hidden cards', async () => {
    const { card } = await table.notes.writeCard({ name: 'Dellan Marsh', tags: ['merchant'] })
    expect(card).toMatchObject({ id: 'dellan-marsh', revealed: false })
    expect((await table.notes.playerNpcNote('dellan-marsh', { action: 'add', text: 'hi' })).result.ok).toBe(false)
  })
})
