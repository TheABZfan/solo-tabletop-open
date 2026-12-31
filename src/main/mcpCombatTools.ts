import { floorCell, floorField } from '../shared/floors'
import type { RulesLibrary } from './rules'
import { fightStarted } from './variety'
import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { musicAfterFight, musicForFight } from './autoMusic'
import type { Table } from './table'
import { playOne, text, type Guard } from './mcpToolKit'
import { statusesAfterFight, statusesFor } from './tableStatuses'
import { TableError } from './jsonStore'
import { coverSkillNote } from './coverSkills'
import { lineText, sightContext, sightLine, sightReport, spotOf } from './tableCover'
import { kitForEntry, turnKitReport } from './tableKit'
import { fightGaps } from './tableAttack'
import { kitCard } from '../shared/kitCard'
import { heroCheckAfter } from './heroPoints'
import { fightRuleLabels } from '../shared/houseRules'
import { freshNote, leavesOnItsTurn } from './tableCombat'

/** Dice and initiative. */
export function registerCombatTools(server: McpServer, guard: Guard, rules: () => RulesLibrary | null = () => null): void {
  server.registerTool(
    'roll_dice',
    {
      title: 'Roll dice',
      description:
        'Throw physical 3D dice in the app. The physics decides the result. Notation: d20, 2d6+3, 4d6dl1, ' +
        '2d20kh1 (advantage), 2d20kl1 (disadvantage), d%, 1d8+1d6+2. Public rolls are shown to the player; ' +
        'secret rolls are logged in gm-secrets/dice.jsonl and never shown. Returns once the dice have landed.',
      inputSchema: {
        formula: z.string().min(1),
        reason: z.string().max(80).optional().describe('e.g. "Goblin attack"'),
        secret: z.boolean().optional().describe('Hide the roll from the player (default false)'),
        attacker: z.string().optional().describe('For an attack: the attacking token. With target, line of sight and cover are checked first'),
        target: z.string().optional().describe('For an attack: the target token. Total cover refuses the roll'),
        ignore_cover: z.boolean().optional().describe('Only when a rule really lets this attack ignore total cover'),
        dc: z.number().int().min(-10).max(99).optional().describe('DC or AC it is against: the result names success or failure (2e: critical success, success, failure or critical failure, natural 20/1 included)'),
        crit: z.enum(['party', 'enemy']).optional().describe('Damage of a critical hit: whose hit it is. Give the ordinary dice; the app works out the critical by the book or the house rule'),
        melee: z.boolean().optional().describe('With attacker and target: false for a ranged attack or spell, so the flanking house rule leaves it alone')
      }
    },
    guard(async (t, a) =>
      text(
        await playOne(t, {
          type: 'roll',
          formula: a.formula,
          reason: a.reason,
          secret: a.secret,
          attacker: a.attacker,
          target: a.target,
          ignore_cover: a.ignore_cover,
          dc: a.dc,
          crit: a.crit,
          melee: a.melee
        })
      )
    )
  )

  server.registerTool(
    'check_sight',
    {
      title: 'Check line of sight and cover',
      description:
        'What a creature can see and target from where it stands (or from a square), by the grid cover rule: walls and ' +
        'closed doors block, other creatures give half cover, and in a dark scene a target needs light on it or darkvision ' +
        'reaching it to be seen. Cover: half +2 AC and Dex saves, three-quarters +5, total = can\'t be targeted. Give ' +
        'targets to check only some tokens; leave them out for every token on the map. The start of each GM creature\'s ' +
        'turn already lists this.',
      inputSchema: {
        from: z.string().min(1).describe('Token name or id, or a square like "C4" ("C4@1": on floor 1)'),
        targets: z.array(z.string().min(1)).max(40).optional().describe('Tokens or squares to check (default: every token)'),
        as_if_at: z.string().optional().describe('Pretend the creature stands on this square (to plan a move)')
      }
    },
    guard(async (t, a) => {
      if (!t.scene) return text('No scene is loaded.')
      let from = spotOf(t, a.from)
      if (a.as_if_at) {
        const at = spotOf(t, a.as_if_at, from.floor)
        if (at.token) throw new TableError('as_if_at takes a square, like "C4".')
        from = { ...from, cell: at.cell, floor: at.floor, label: `${from.label} (at ${floorCell(at.cell, at.floor)})`, token: from.token ? { ...from.token, cell: at.cell, ...floorField(at.floor) } : null }
      }
      if (!a.targets?.length) {
        if (from.token) return text(sightReport(t, from.token).replace(/^Sight from [^:]*:/, `Sight from ${from.label}${a.as_if_at ? '' : ` at ${from.cell}`}:`))
        a.targets = t.scene.tokens.map((x) => x.id)
      }
      const ctx = sightContext(t.scene)
      return text([...a.targets.map((ref) => lineText(sightLine(t, from, spotOf(t, ref, from.floor), ctx))), coverSkillNote(t, from.token)].filter(Boolean).join('\n') || 'No tokens to check.')
    })
  )

  // ------------------------------------------------------------ initiative
  const describeCombat = (t: Table): string => {
    const c = t.combat.current
    if (!c?.active || !c.entries.length) return 'No combat is running.'
    // Resources that came back at the start of the combat or a turn since the last report.
    const back = t.refillNotes.splice(0)
    return [
      `Round ${c.round}. Initiative order:`,
      ...c.entries.map(
        (e, i) =>
          `${i === c.turn ? '> ' : '  '}${e.init} ${e.name}${e.hidden ? ' (hidden from the player)' : ''}${
            e.actions !== undefined || e.reaction !== undefined ? ` [${i === c.turn ? `${e.actions ?? 0} actions, ` : ''}reaction ${e.reaction === false ? 'used' : 'ready'}]` : ''
          }${statusesFor(t, e)}`
      ),
      ...back
    ].join('\n')
  }

  // The first creature's turn starts with initiative: what it sees and its whole kit, as at every later turn.
  const firstTurn = (t: Table): string => {
    const c = t.combat.current
    const now = c?.active ? c.entries[c.turn] : undefined
    if (!c || !now) return ''
    const tok = now.tokenId ? t.scene?.tokens.find((x) => x.id === now.tokenId) : undefined
    const sight = tok && tok.owner !== 'player' ? sightReport(t, tok) : ''
    const kit = turnKitReport(t, c)
    return [sight, kit].filter(Boolean).map((x) => `\n${x}`).join('')
  }

  /** The house rules that are on for fights, and the free drop before anyone acts. */
  const houseNote = (t: Table): string => {
    const on = fightRuleLabels(t.campaign.current?.houseRules, t.family())
    const fresh = freshNote(t)
    return `${on.length ? `\n\nHouse rules in this fight (details in your instructions): ${on.join('; ')}.` : ''}${fresh ? `\n\n${fresh}` : ''}`
  }

  server.registerTool(
    'kit',
    {
      title: 'Kit card',
      description:
        "A creature's whole kit from its sheet: HP, AC, conditions and statuses, every attack, the spells it can cast now " +
        '(slots left), features by action, bonus action, reaction and passive, resources with uses left, items it could use, ' +
        'and its tactics note. It comes by itself at the start of each turn of a creature you run; use this mid-turn, for a ' +
        'reaction on someone else\'s turn, or for any sheet. No argument: the creature whose turn it is.',
      inputSchema: { who: z.string().optional().describe('Initiative entry, token or sheet (id or name)') }
    },
    guard(async (t, a: { who?: string }) => {
      const c = t.combat.current
      const ref = a.who?.trim().toLowerCase()
      const entry = c?.active
        ? ref
          ? c.entries.find((e) => e.id.toLowerCase() === ref || e.name.toLowerCase() === ref || e.tokenId?.toLowerCase() === ref)
          : c.entries[c.turn]
        : undefined
      if (c && entry) {
        const card = kitForEntry(t, c, entry, { full: true })
        if (card) return text(card)
      }
      if (!a.who) throw new TableError('No combat is running: say whose kit (a sheet or token).')
      let tok: ReturnType<typeof t.scenes.findToken> | undefined
      try {
        tok = t.scenes.findToken(a.who)
      } catch {
        tok = undefined
      }
      const sheet = tok?.sheet ? t.sheets.find(tok.sheet) : t.sheets.find(a.who)
      if (!sheet) throw new TableError(`No sheet found for "${a.who}". Give a sheet id or name, or a token linked to a sheet.`)
      return text(kitCard(sheet, t.sheets.system))
    })
  )

  server.registerTool(
    'initiative_start',
    {
      title: 'Start initiative',
      description:
        'Start combat. Each entry needs a name or a token. Give init for a value already rolled, or bonus to have ' +
        'the app roll 1d20+bonus with the physics dice (hidden entries roll in secret). Hidden entries stay hidden ' +
        'from the player until revealed with initiative_set. Sorted highest first.',
      inputSchema: {
        entries: z
          .array(
            z.object({
              name: z.string().optional(),
              token: z.string().optional().describe('Token name or id on the current map'),
              init: z.number().optional(),
              bonus: z.number().int().optional(),
              hidden: z.boolean().optional()
            })
          )
          .min(1),
        keep_existing: z.boolean().optional(),
        music: z.string().min(1).max(400).nullable().optional().describe('The fight\'s music: "skirmish" (small or easy), "combat" (hard) or "boss", with a few words ("combat: wolves, snow"). Left out: the app plays the scene\'s own fight music, or combat. null keeps what is playing')
      }
    },
    guard(async (t, a) => {
      await t.initiativeStart(a.entries, a.keep_existing)
      const music = await musicForFight(t, a.music)
      if (music) t.emit('change')
      // The variety ledger records who the party is fighting; a short note when recent fights lean on one kind.
      const variety = await fightStarted(t, rules())
      return text(`${describeCombat(t)}${firstTurn(t)}${variety ? `\n\n${variety}` : ''}${houseNote(t)}${fightGaps(t)}${music ? `\n\n${music}` : ''}`)
    })
  )

  server.registerTool(
    'initiative_set',
    {
      title: 'Edit initiative',
      description:
        'Change one entry: init value, hidden flag, name, or remove it. If the name is not in the order and init is ' +
        'given, it is added. 2e: actions (left this turn) and reaction (false when used) keep the tracker pips right.',
      inputSchema: {
        entry: z.string().min(1).describe('Entry name, id, or token'),
        init: z.number().optional(),
        hidden: z.boolean().optional(),
        name: z.string().optional(),
        remove: z.boolean().optional(),
        actions: z.number().int().min(0).max(5).optional().describe('2e: actions this creature has left this turn (the tracker shows them)'),
        reaction: z.boolean().optional().describe('2e: false once it has used its reaction this round')
      }
    },
    guard(async (t, a) => {
      // Whoever leaves on its own turn hands it on first, so the next one's turn starts as it should.
      const leaves = a.remove ? leavesOnItsTurn(t, a.entry) : null
      const due = leaves ? await playOne(t, { type: 'next_turn' }) : ''
      await t.initiativeSet(leaves ?? a.entry, { init: a.init, hidden: a.hidden, remove: a.remove, name: a.name, actions: a.actions, reaction: a.reaction })
      return text(`${describeCombat(t)}${due ? `\nDue now: ${due}` : ''}`)
    })
  )

  server.registerTool(
    'initiative_next',
    {
      title: 'Next turn',
      description:
        'Advance to the next turn (wraps to a new round). The turn change plays step by step: the ending creature\'s ' +
        'end-of-turn saves and short effects, then the new turn (rounds count down, start-of-turn saves, reminders). ' +
        'The reply lists what happened ("Due now") and every creature\'s statuses.',
      inputSchema: { lower_to: z.number().optional().describe('House rule "Lower your initiative later": the creature whose turn it is gives up the whole turn and acts on this lower number from the next round') }
    },
    guard(async (t, a: { lower_to?: number }) => {
      const due = await playOne(t, { type: 'next_turn', lower_to: a.lower_to })
      return text(`${describeCombat(t)}\nDue now: ${due}`)
    })
  )

  server.registerTool(
    'initiative_end',
    {
      title: 'End combat',
      description: 'End combat and clear the initiative tracker. Statuses lasting a minute or less end with it; longer ones are listed.',
      inputSchema: { music: z.string().min(1).max(400).nullable().optional().describe('What plays now: "victory", "sorrow", "tension"... Left out: the fight music gives way to what played before it. null for silence') }
    },
    guard(async (t, a: { music?: string | null }) => {
      await t.initiativeEnd()
      const music = await musicAfterFight(t, a.music)
      if (music) t.emit('change')
      const lines = await t.stage.single(async () => ({ result: (await statusesAfterFight(t)).join(' '), secret: true }))
      const hero = heroCheckAfter(t, 'fight')
      return text(`Combat ended; the tracker is clear.${lines ? ` ${lines}` : ''}${music ? ` ${music}` : ''}${hero ? `\n\n${hero}` : ''}`)
    })
  )
}
