import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { TableError } from './jsonStore'
import { ATTITUDES, NPC_STATUSES } from '../shared/notes'
import { text, type Guard } from './mcpToolKit'
import { campaignCast, checkName, formatCast, formatNameCheck, otherCampaignsCast } from './otherCampaigns'

/** The journal tabs and NPC cards. */
export function registerJournalTools(server: McpServer, guard: Guard, campaignsDir: () => string | null = () => null): void {
  server.registerTool(
    'list_journal',
    {
      title: 'List journal tabs',
      description:
        'List the journal tabs the player sees (journal/*.md): id, title, group, order, pinned. Pass id to read one tab. ' +
        'The player can edit tabs too; those edits reach you in the event list.',
      inputSchema: { id: z.string().optional().describe('Tab id or title to read') }
    },
    guard(async (t, a) => {
      if (a.id) {
        const tab = t.notes.findTab(a.id)
        if (!tab) throw new TableError(`There is no journal tab "${a.id}". Tabs: ${t.notes.tabs().map((x) => x.id).join(', ') || 'none'}.`)
        return text(`# ${tab.title} (id ${tab.id}, group ${tab.group}, order ${tab.order}${tab.pinned ? ', pinned' : ''})\n\n${tab.body}`)
      }
      const tabs = t.notes.tabs()
      if (!tabs.length) return text('The journal is empty. Create a tab with write_journal_tab.')
      return text(
        tabs
          .map(
            (x) =>
              `- ${x.id}: "${x.title}" (group ${x.group}, order ${x.order}${x.pinned ? ', pinned' : ''}${
                x.sessionLog ? ', session log written by the app' : ''
              }, ${x.body.split('\n').length} lines)`
          )
          .join('\n')
      )
    })
  )

  server.registerTool(
    'write_journal_tab',
    {
      title: 'Write journal tab',
      description:
        'Create or change a journal tab the player can read (journal/<id>.md, Markdown). mode "replace" (default) replaces ' +
        'the text, "append" adds to the end, "section" replaces the text under one heading (or adds that section). ' +
        'Markdown: headings, lists, tables, quotes, checkboxes "- [ ] Find the caravan", images from the campaign ' +
        'folder ![](images/map.png), and [[Name]] links to an NPC card or another tab. Never put secrets here; ' +
        'use gm-secrets/ for those.',
      inputSchema: {
        id: z.string().optional().describe('Tab id (file name). Defaults to a slug of the title'),
        title: z.string().max(80).optional(),
        group: z.string().max(40).optional().describe('e.g. Quests, Places, People, Rules'),
        order: z.number().optional().describe('Lower comes first within the group'),
        pinned: z.boolean().optional(),
        mode: z.enum(['replace', 'append', 'section']).optional(),
        heading: z.string().max(80).optional().describe('For mode "section", e.g. "## Leads"'),
        content: z.string().max(200000).optional()
      }
    },
    guard(async (t, a) => {
      const { tab, created } = await t.notes.writeTab(a)
      return text(`${created ? 'Created' : 'Updated'} journal tab "${tab.title}" (id ${tab.id}, group ${tab.group}).`)
    })
  )

  server.registerTool(
    'organise_tabs',
    {
      title: 'Organise journal tabs',
      description: 'Set the group, order, title or pinned flag of several journal tabs at once.',
      inputSchema: {
        tabs: z
          .array(
            z.object({
              id: z.string().min(1),
              group: z.string().max(40).optional(),
              order: z.number().optional(),
              title: z.string().max(80).optional(),
              pinned: z.boolean().optional()
            })
          )
          .min(1)
          .max(200)
      }
    },
    guard(async (t, a) => {
      const done = await t.notes.organise(a.tabs)
      return text(`Organised ${done.length} tab${done.length === 1 ? '' : 's'}.`)
    })
  )

  // ------------------------------------------------------------ NPCs
  server.registerTool(
    'write_npc_card',
    {
      title: 'Write NPC card',
      description:
        'Create or update an NPC card (npcs/<id>.md). New cards are hidden from the player until you reveal them ' +
        '(revealed: true here, or reveal_npc), so you can prepare NPCs ahead. Everything on a revealed card is visible ' +
        'to the player, so keep secrets in gm-secrets/. body is Markdown; mode "replace" (default), "append" or "section" ' +
        '(with heading). Keep a "## Fixed facts" section at the top of every important card: short canon lines (family, ' +
        'origins, losses, rank, kit, what has NOT happened yet, key words they said). The app hands those lines to you whenever ' +
        'the person comes up. ' +
        "Short notes about the NPC (yours and the player's) live in the card's Notes tab; change them " +
        'with npc_notes. They are kept when you replace the body. ' +
        'portrait: an image path in the campaign folder, or leave it out for initials. Link a token to the card with ' +
        'update_token npc: "<id>".',
      inputSchema: {
        id: z.string().optional().describe('Card id (file name). Defaults to a slug of the name'),
        name: z.string().max(80).optional(),
        portrait: z.string().max(300).optional(),
        tags: z.array(z.string().max(30)).max(20).optional(),
        aliases: z
          .array(z.string().max(60))
          .max(12)
          .optional()
          .describe('Other names this person is called by ("Hedda Brask", "the Crab"), so the app can hand you their Fixed facts when they come up'),
        faction: z.string().max(60).optional(),
        location: z.string().max(80).optional(),
        attitude: z.enum(ATTITUDES).optional(),
        status: z.enum(NPC_STATUSES).optional(),
        revealed: z.boolean().optional(),
        body: z.string().max(100000).optional(),
        mode: z.enum(['replace', 'append', 'section']).optional(),
        heading: z.string().max(80).optional()
      }
    },
    guard(async (t, a) => {
      const { card, created } = await t.notes.writeCard(a)
      const said = `${created ? 'Created' : 'Updated'} the card for ${card.name} (id ${card.id}). It is ${
        card.revealed ? 'visible to the player' : 'hidden from the player until you reveal it'
      }.`
      if (!created) return text(said)
      // A new person: warn when the name echoes someone from another campaign (or a stock name).
      const r = checkName(card.name, await otherCampaignsCast(campaignsDir(), t.dir))
      if (!r.taken.length && !r.close.length && !r.stock.length) return text(said)
      return text(`${said}\n\n${formatNameCheck(card.name, { ...r, here: [] })}\nIf this person is important or will recur, rename them now (before the player meets them).`)
    })
  )

  server.registerTool(
    'name_check',
    {
      title: 'Check a name is fresh',
      description:
        'Before you name anyone important or recurring (a companion, patron, rival, villain, a named ally), check the name: ' +
        "says whether the player has already met someone with that name, or one nearly like it, in another of their campaigns or in " +
        'this one, and whether it is a stock fantasy name AI GMs overuse. Pick another name if it is taken or too close. ' +
        "With no name: lists the people the player has met in their other campaigns, one line each (name, campaign, role), so you " +
        "can steer clear of their names and the shape of their stories. Only what the player has seen is listed, never secrets. " +
        'Minor and throwaway characters need no check.',
      inputSchema: {
        name: z.string().min(2).max(80).optional().describe('The name you want to use, e.g. "Hedda Brask"')
      }
    },
    guard(async (t, a: { name?: string }) => {
      const others = await otherCampaignsCast(campaignsDir(), t.dir)
      if (!a.name) return text(formatCast(others))
      return text(formatNameCheck(a.name, checkName(a.name, others, await campaignCast(t.dir))))
    })
  )

  server.registerTool(
    'reveal_npc',
    {
      title: 'Reveal or hide NPC card',
      description: 'Show an NPC card to the player (it appears in the NPCs tab with a highlight), or hide it again.',
      inputSchema: { id: z.string().min(1).describe('Card id or name'), revealed: z.boolean().optional().describe('Default true') }
    },
    guard(async (t, a) => {
      const c = await t.notes.revealCard(a.id, a.revealed ?? true)
      return text(`${c.name}'s card is now ${c.revealed ? 'visible to' : 'hidden from'} the player.`)
    })
  )
}
