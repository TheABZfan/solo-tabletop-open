import { limitLines } from '../shared/sessionZero'
import path from 'node:path'
import { ConsoleService } from './consoleService'
import { consoleEnv } from './launchConfig'
import { CODEX_PLAYER_PROFILE, codexArgs, hookCommand, writeCodexProfile } from './agents'
import { rememberAgent } from './agentChoice'
import { PLAYER_PRETOOL_PATH, PLAYER_STOP_PATH } from './mcpServer'
import type { AgentId } from '../shared/agents'
import { readText } from './fileStore'
import type { RunningMcpServer } from './mcpServer'
import type { Table } from './table'
import { PlayerRelay, changeSetup, composePlayerBrief, partyFor, playerDir, preparePlayerFolder, readSetup, stopInput } from './aiPlayer'
import { aiMembers, type AiPlayerView, type PartyMember, type WhoPlays } from '../shared/aiPlayer'
import type { ConsoleInfo } from '../shared/ipc'
import { readHidden, rememberHidden, type HiddenFilter } from './playerHidden'
import { checkSheets, describeChecked, newFindings } from './sheetCheckService'
import { PlayerBriefing } from './relationsBrief'

export interface AiPlayerDeps {
  userData(): string
  systemsDir(): string
  table(): Table | null
  campaignDir(): string
  /** The open campaign's game system, by name ("5e (2024 rules)"). */
  systemName(): string
  /** Every folder the Player must never read: the campaigns, the worlds, the rules library and copies of campaigns. */
  fenced(): (string | null | undefined)[]
  mcp(): RunningMcpServer | null
  gmConsole: ConsoleService
  claudeBinary(): string | undefined
  /** Where Codex is, when the player set it. */
  codexBinary?(): string | undefined
  /** Which agent plays in the open campaign (Claude Code when left out). */
  agent?(): AgentId
  /** The script Codex's hooks run, and the exe that runs it as Node. */
  hookScript?(): string | null
  /** Where the Codex profile goes (tests use their own folder; default the player's Codex folder). */
  codexHome?(): string
  /** The installed Claude Code's version (null: unknown). */
  agentVersion?(): Promise<[number, number, number] | null>
  /** Send to the main window. */
  send(channel: string, payload: unknown): void
  /** Console arguments for tests (the stand-in claude). */
  testArgs?(): string[] | null
  typeDelayMs?: number
}

/**
 * The AI player as the app runs it: the Player console (a second claude, in its own folder, with its own
 * address and token on the table server), the "Who plays" choices, and the Step relay between the consoles.
 */
export class AiPlayerService {
  readonly console: ConsoleService
  readonly relay: PlayerRelay
  private cwd = ''
  private settingsFile = ''
  /** The agent the Player console is (or was last) started on. */
  private startedOn: AgentId = 'claude'
  /** The instructions the running Player console started with. */
  private startedBrief: string | null = null
  /** Sheet check findings the running Player console has been told about. */
  private reported = new Set<string>()
  /** Who is here and where the characters stand: what the running Player console has been told. */
  readonly briefing = new PlayerBriefing()

  constructor(private deps: AiPlayerDeps) {
    this.console = new ConsoleService(() => {
      const mcp = deps.mcp()!
      const test = deps.testArgs?.() ?? null
      // The Player's environment carries the player address and token, never the GM's.
      const env = consoleEnv(process.env, mcp.playerUrl, mcp.playerToken)
      if (this.startedOn === 'codex' && !test) {
        return { cwd: this.cwd, env, agent: 'codex', args: codexArgs({ profile: CODEX_PLAYER_PROFILE, player: true }), binary: deps.codexBinary?.() }
      }
      return { cwd: this.cwd, env, args: test ?? ['--settings', this.settingsFile], binary: deps.claudeBinary() }
    }, 'Player console')
    this.relay = new PlayerRelay({
      gmRunning: () => deps.gmConsole.state.running,
      playerRunning: () => this.console.state.running,
      gmWrite: (d) => deps.gmConsole.write(d),
      playerWrite: (d) => this.console.write(d),
      party: () => this.party(),
      logSince: (seq) => (deps.table()?.log.recent() ?? []).filter((l) => l.seq > seq),
      logSeq: () => {
        const lines = deps.table()?.log.recent(1) ?? []
        return lines.length ? lines[lines.length - 1].seq : 0
      },
      log: (text) => void deps.table()?.logLine('app', 'note', text).catch(() => undefined),
      hide: (lines) => {
        const t = deps.table()
        if (t) void rememberHidden(t.dir, lines).catch((err) => console.error('[ai player] could not remember hidden lines', err))
      },
      typeDelayMs: deps.typeDelayMs,
      tableBusy: () => deps.table()?.stage.running ?? false,
      autoDelayMs: deps.typeDelayMs !== undefined ? deps.typeDelayMs : undefined,
      sheetCheck: () => this.sheetCheck(),
      standing: (text) => this.standing(text),
      answerCheck: (answer) => this.answerCheck(answer)
    })
    this.console.on('data', (d: string) => deps.send('player:data', d))
    this.console.on('exit', (info: ConsoleInfo) => {
      deps.send('player:exit', info)
      void this.push()
    })
    this.console.on('started', (info: ConsoleInfo) => {
      this.reported.clear()
      this.briefing.reset()
      this.relay.reset('player')
      deps.send('player:started', info)
    })
    deps.gmConsole.on('started', () => this.relay.reset('gm'))
    this.relay.on('change', () => void this.push())
  }

  /** What the Player's tools must leave out of the log and the session logs: lines that answered the player's whispers. */
  hidden(t: Table): Promise<HiddenFilter> {
    return readHidden(t.dir, (seq) => this.relay.hidesNow(seq))
  }

  /**
   * The sheet check before each hand-over: everything at the first one after the Player starts, then only
   * what is newly wrong (after a level-up, a rest, a change by anyone). Null when there is nothing new.
   */
  async sheetCheck(): Promise<string | null> {
    const t = this.deps.table()
    if (!t) return null
    const mine = aiMembers(await this.party())
    const fresh = newFindings(await checkSheets(t, mine.map((m) => m.sheet)), this.reported)
    return fresh.length ? describeChecked(fresh) : null
  }

  /** The record and the bonds for a hand-over that shows this text. */
  async standing(text: string): Promise<string | null> {
    const t = this.deps.table()
    if (!t) return null
    const mine = aiMembers(await this.party()).map((m) => ({ sheet: m.sheet, name: m.name }))
    return this.briefing.forStep(t, { mine, text, hidden: await this.hidden(t) })
  }

  /** The tone check on an answer before it goes to the GM. */
  async answerCheck(answer: string): Promise<string | null> {
    const t = this.deps.table()
    if (!t) return null
    const mine = aiMembers(await this.party()).map((m) => ({ sheet: m.sheet, name: m.name }))
    return this.briefing.checkAnswer(t, { mine, answer, hidden: await this.hidden(t) })
  }

  async party(): Promise<PartyMember[]> {
    const t = this.deps.table()
    return t ? partyFor(t, await readSetup(t.dir)) : []
  }

  private async brief(party: PartyMember[]): Promise<string> {
    const template = await readText(path.join(this.deps.systemsDir(), 'shared', 'player', 'brief.md'))
    const t = this.deps.table()
    return composePlayerBrief(template, { system: this.deps.systemName(), campaign: t?.campaign.current?.name ?? path.basename(this.deps.campaignDir()), party, limits: limitLines(t?.campaign.current?.sessionZero) })
  }

  async view(): Promise<AiPlayerView> {
    const party = await this.party()
    const active = aiMembers(party).length > 0
    let stale = false
    if (this.console.state.running && this.startedBrief !== null) stale = (await this.brief(party).catch(() => this.startedBrief)) !== this.startedBrief
    return { party, active, console: this.console.state, relay: this.relay.view(), stale }
  }

  async push(): Promise<void> {
    this.deps.send('aiPlayer:state', await this.view().catch(() => null))
  }

  async change(c: { sheet: string; who?: WhoPlays; note?: string }): Promise<AiPlayerView> {
    const t = this.deps.table()
    if (t) await changeSetup(t, c)
    const v = await this.view()
    this.deps.send('aiPlayer:state', v)
    return v
  }

  /** Start the Player console (writing its folder first), or restart it with fresh instructions. */
  async start(cols: number, rows: number, restart = false): Promise<ConsoleInfo> {
    const mcp = this.deps.mcp()
    const campaign = this.deps.campaignDir()
    if (!mcp || !campaign) return { running: false, error: 'No campaign is open.' }
    if (this.console.state.running && !restart) return this.console.state
    const party = await this.party()
    if (!aiMembers(party).length) return { running: false, error: 'No character is set to the AI player yet. Open "Who plays" and give it one.' }
    this.cwd = playerDir(this.deps.userData(), campaign)
    const brief = await this.brief(party)
    this.settingsFile = await preparePlayerFolder({ dir: this.cwd, brief, stopUrl: mcp.playerStopUrl, fenced: this.deps.fenced(), agentVersion: (await this.deps.agentVersion?.()) ?? null })
    this.startedOn = this.deps.agent?.() ?? 'claude'
    const script = this.deps.hookScript?.() ?? null
    if (this.startedOn === 'codex' && script) {
      // Codex's side: a profile with the player's address, the Stop hook and the fence check (table tools only).
      await writeCodexProfile(
        {
          name: CODEX_PLAYER_PROFILE,
          mcpUrl: mcp.playerUrl,
          stop: hookCommand(process.execPath, script, PLAYER_STOP_PATH, false),
          preTool: hookCommand(process.execPath, script, PLAYER_PRETOOL_PATH, true),
          player: true
        },
        this.deps.codexHome?.()
      )
    }
    const t = this.deps.table()
    if (t) await rememberAgent(t, 'player', this.startedOn).catch(() => undefined)
    this.startedBrief = brief
    const info = restart ? await this.console.restart(cols, rows) : await this.console.start(cols, rows)
    void this.push()
    return info
  }

  stop(): void {
    this.console.stop()
    this.startedBrief = null
    this.relay.reset('player')
    this.deps.send('player:exit', { running: false, error: null })
  }

  /** Claude Code's Stop hook from either console. */
  onStop(who: 'gm' | 'player', body: string): void {
    if (who === 'gm') this.relay.gmStopped(stopInput(body))
    else this.relay.playerStopped(stopInput(body))
  }

  dispose(): void {
    this.console.stop()
    this.relay.dispose()
  }
}
