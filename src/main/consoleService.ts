import { EventEmitter } from 'node:events'
import * as pty from 'node-pty'
import type { IPty } from 'node-pty'
import type { ConsoleInfo } from '../shared/ipc'
import { toCommand } from './claudeBinary'
import { resolveAgent } from './agents'
import { AGENTS, type AgentId } from '../shared/agents'

export interface ConsoleLaunch {
  cwd: string
  env: Record<string, string>
  args: string[]
  /** Path to the CLI, if not on PATH. */
  binary?: string
  /** Which agent runs here (Claude Code when left out). */
  agent?: AgentId
}

export const INSTALL_URL = 'https://code.claude.com/docs/en/setup'

/** Runs an agent's CLI (claude or codex) in a pseudo-terminal (ConPTY on Windows). */
export class ConsoleService extends EventEmitter {
  private pty: IPty | null = null
  private info: ConsoleInfo = { running: false, error: null }
  private size = { cols: 100, rows: 30 }

  /** `launch` gets the first message for claude, if there is one (a positional prompt starts the session with it). */
  constructor(
    private launch: (initialPrompt?: string) => ConsoleLaunch,
    /** What the player knows this console as. */
    private label = 'GM console'
  ) {
    super()
  }

  get state(): ConsoleInfo {
    return this.info
  }

  async start(cols = this.size.cols, rows = this.size.rows, initialPrompt?: string): Promise<ConsoleInfo> {
    if (this.pty) return this.info
    this.size = { cols: Math.max(cols, 20), rows: Math.max(rows, 5) }
    const l = this.launch(initialPrompt)
    const agent = AGENTS[l.agent ?? 'claude']
    const bin = resolveAgent(agent.id, l.binary)
    if (!bin) {
      this.info = {
        running: false,
        error:
          agent.id === 'claude'
            ? 'The claude command was not found. Install Claude Code, log in once in a terminal, ' +
              `then press "Restart ${this.label}". Install guide: ${INSTALL_URL}`
            : `The ${agent.command} command was not found, and this campaign is set to run the ${this.label} on ${agent.label}. ` +
              `Install it and sign in once in a terminal, or switch the campaign back to Claude Code (Campaigns, This campaign), ` +
              `then press "Restart ${this.label}". Install guide: ${agent.installUrl}`
      }
      return this.info
    }
    const cmd = toCommand(bin, l.args)
    try {
      this.pty = pty.spawn(cmd.file, cmd.args, {
        name: 'xterm-256color',
        cols: Math.max(cols, 20),
        rows: Math.max(rows, 5),
        cwd: l.cwd,
        env: l.env,
        useConpty: true
      })
    } catch (err) {
      this.info = { running: false, error: `Could not start ${agent.command}: ${(err as Error).message}` }
      return this.info
    }
    const proc = this.pty
    proc.onData((d) => this.emit('data', d))
    proc.onExit(({ exitCode }) => {
      if (this.pty !== proc) return
      this.pty = null
      this.info = { running: false, error: `The ${this.label} stopped (exit code ${exitCode}). Press "Restart ${this.label}".` }
      this.emit('exit', this.info)
    })
    this.info = { running: true, error: null }
    // Sent before any output, so the window can clear the old conversation first.
    this.emit('started', this.info)
    return this.info
  }

  async restart(cols?: number, rows?: number, initialPrompt?: string): Promise<ConsoleInfo> {
    this.stop()
    return this.start(cols, rows, initialPrompt)
  }

  write(data: string): void {
    this.pty?.write(data)
  }

  resize(cols: number, rows: number): void {
    if (!this.pty || cols < 2 || rows < 2) return
    this.size = { cols, rows }
    try {
      this.pty.resize(cols, rows)
    } catch {
      // The process may have just exited.
    }
  }

  stop(): void {
    const p = this.pty
    this.pty = null
    this.info = { running: false, error: null }
    try {
      p?.kill()
    } catch {
      // already gone
    }
  }
}
