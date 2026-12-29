import { EventEmitter } from 'node:events'
import { randomBytes } from 'node:crypto'
import {
  SPEED_FACTOR,
  STEP_GAP_MS,
  cueMs,
  waitsForClick,
  type Join,
  type LogLine,
  type StageControl,
  type StageCue,
  type StageCueInput,
  type StageSpeed,
  type StageState
} from '../shared/stage'

/** Where cues are shown. The window answers each one with ack(id) once it has finished showing it. */
export interface Presenter {
  /** False when nothing can be shown (no window, minimised): steps then don't wait. */
  visible(): boolean
  show(cue: StageCue): void
}

export interface StageOptions {
  presenter?: Presenter
  /** Pause between steps at normal speed (tests use 0). */
  gapMs?: number
  /** How long to wait for the window before giving up on a cue, as a multiple of the cue's duration. */
  timeoutFactor?: number
  /** Extra time allowed for a dice throw to land. */
  diceTimeoutMs?: number
}

/** How a step waits for the player while they are away from the Table tab. */
export interface StepOptions {
  /**
   * The step may show something on the battlemap (the default, as most GM steps do): while the player is on another tab
   * it waits, before it happens, until they are back. False for steps that show on any tab (narration, sounds, dice,
   * sheet changes, loot).
   */
  map?: boolean
  /** The next step belongs to this one (the parts of one spell, the damage of a blow): it starts early, with no pause. */
  join?: Join
}

export interface SectionOptions {
  /** Every step in the section plays on any tab (the player's own actions, downtime, random tables): none waits for them. */
  anyTab?: boolean
}

export interface StepOutcome<R> {
  result: R
  /** What the window should show. */
  cue?: StageCueInput
  /** The step sent its own cue (a dice throw tagged with the step's cue id): wait for its ack. */
  awaitsAck?: boolean
  /** A line for the table log. */
  log?: { kind: LogLine['kind']; text: string }
  /** Write the log line only once the window has shown the step (dice: after they land). */
  logAfterAck?: boolean
  /** What the "GM's turn" bar shows while the step plays (default: the log line). */
  banner?: string
  /** Nothing visible happened (hidden token, secret roll): no log line, no cue, no pause. */
  secret?: boolean
  /**
   * More steps that follow from this one (a concentration save after damage, the start of the
   * next creature's turn). They play after this step has been shown; their text is added to the result.
   */
  after?: () => Promise<string | undefined>
}

/**
 * The one queue every GM table action plays through. Sections (a whole play_sequence, or a
 * single tool call) run strictly one after another. Inside a section each step waits until
 * the window reports it has finished showing the step, then a short pause, then the next.
 * The player controls the pace: speed, pause and resume, and skip (finish everything at once).
 * Events: 'change' (state for the window changed).
 */
export class Stage extends EventEmitter {
  private chain: Promise<unknown> = Promise.resolve()
  private depth = 0
  private shownInSection = false
  private acks = new Map<string, () => void>()
  private wakers = new Set<() => void>()
  private backWakers = new Set<() => void>()
  /** The player is on another tab than the Table: steps on the battlemap wait until they are back. */
  private away = false
  /** A step is waiting for them now. */
  private holding = false
  /** Sections whose steps never wait for them (see SectionOptions.anyTab). */
  private anyTab = 0
  private presenter: Presenter | null
  private gapMs: number
  private timeoutFactor: number
  private diceTimeoutMs: number
  speed: StageSpeed = 'normal'
  paused = false
  skipping = false
  current: string | null = null
  done = 0
  total = 0

  constructor(
    private log: (kind: LogLine['kind'], text: string) => Promise<void>,
    opts: StageOptions = {}
  ) {
    super()
    this.presenter = opts.presenter ?? null
    this.gapMs = opts.gapMs ?? STEP_GAP_MS
    this.timeoutFactor = opts.timeoutFactor ?? 4
    this.diceTimeoutMs = opts.diceTimeoutMs ?? 25000
  }

  setPresenter(p: Presenter | null): void {
    this.presenter = p
  }

  /** True while the player can see the GM's steps playing (their tokens are locked then). */
  get busy(): boolean {
    return this.depth > 0 && (this.shownInSection || this.holding)
  }

  /** The player left the Table tab (true) or came back (false). */
  setAway(away: boolean): void {
    if (this.away === away) return
    this.away = away
    if (!away) this.wakeBack()
  }

  get isAway(): boolean {
    return this.away
  }

  /** A step is waiting for the player to come back to the Table tab. */
  get held(): boolean {
    return this.holding
  }

  get running(): boolean {
    return this.depth > 0
  }

  state(): StageState {
    return {
      busy: this.busy,
      paused: this.paused,
      skipping: this.skipping,
      speed: this.speed,
      current: this.busy ? this.current : null,
      done: this.done,
      total: this.total,
      held: this.holding
    }
  }

  private changed(): void {
    this.emit('change')
  }

  private wakeBack(): void {
    for (const w of [...this.backWakers]) w()
    this.backWakers.clear()
  }

  private wakeAll(): void {
    for (const w of [...this.wakers]) w()
    this.wakers.clear()
  }

  control(c: StageControl): void {
    switch (c.type) {
      case 'pause':
        if (this.running) this.paused = true
        break
      case 'resume':
        this.paused = false
        this.wakeAll()
        break
      case 'skip':
        if (!this.running) break
        this.skipping = true
        this.paused = false
        for (const a of [...this.acks.values()]) a()
        this.wakeAll()
        this.wakeBack()
        break
      case 'speed':
        if (c.speed in SPEED_FACTOR) this.speed = c.speed
        break
    }
    this.changed()
  }

  /** The window finished showing a cue. */
  ack(id: string): void {
    this.acks.get(id)?.()
  }

  /**
   * Run a section: nothing else plays until it is done. `total` is the number of steps,
   * shown as progress for sequences (0 for a single tool call).
   */
  section<T>(fn: () => Promise<T>, total = 0, opts: SectionOptions = {}): Promise<T> {
    const run = async (): Promise<T> => {
      this.depth++
      if (opts.anyTab) this.anyTab++
      this.done = 0
      this.total = total
      try {
        return await fn()
      } finally {
        if (opts.anyTab) this.anyTab--
        this.depth--
        if (this.depth === 0) {
          const wasBusy = this.shownInSection
          this.shownInSection = false
          this.skipping = false
          this.paused = false
          this.current = null
          this.done = 0
          this.total = 0
          if (wasBusy) this.changed()
        }
      }
    }
    const p = this.chain.then(run, run)
    this.chain = p.catch(() => undefined)
    return p
  }

  /** A single step in its own section. */
  single<R>(apply: (cueId: string) => Promise<StepOutcome<R>>, opts: StepOptions & SectionOptions = {}): Promise<R> {
    return this.section(() => this.step(apply, opts), 0, opts)
  }

  private visible(): boolean {
    try {
      return !!this.presenter?.visible()
    } catch {
      return false
    }
  }

  /** Waits while paused; resolves at once when skipping. */
  private async untilResumed(): Promise<void> {
    while (this.paused && !this.skipping) {
      await new Promise<void>((resolve) => this.wakers.add(resolve))
    }
  }

  /**
   * Waits while the player is away from the Table tab (no timeout: the GM's tool call just waits); Skip ends it. The
   * window is told (state.held) so the Table tab can glow.
   */
  private async untilBack(): Promise<void> {
    if (!this.away || this.skipping) return
    this.holding = true
    this.changed()
    try {
      while (this.away && !this.skipping) {
        await new Promise<void>((resolve) => this.backWakers.add(resolve))
      }
    } finally {
      this.holding = false
      this.changed()
    }
  }

  private sleep(ms: number): Promise<void> {
    if (ms <= 0 || this.skipping) return Promise.resolve()
    return new Promise<void>((resolve) => {
      const done = (): void => {
        clearTimeout(t)
        this.wakers.delete(done)
        resolve()
      }
      const t = setTimeout(done, ms)
      this.wakers.add(done)
    })
  }

  private waitAck(id: string, ms: number): Promise<void> {
    if (this.skipping) return Promise.resolve()
    return new Promise<void>((resolve) => {
      const done = (): void => {
        clearTimeout(t)
        this.acks.delete(id)
        resolve()
      }
      const t = setTimeout(done, ms)
      this.acks.set(id, done)
    })
  }

  /** Play one step inside the current section. */
  async step<R>(apply: (cueId: string) => Promise<StepOutcome<R>>, opts: StepOptions = {}): Promise<R> {
    const waitsForPlayer = opts.map !== false && this.anyTab === 0
    for (;;) {
      await this.untilResumed()
      if (waitsForPlayer) await this.untilBack()
      // Paused while it waited for them: wait for Resume too.
      if (!this.paused || this.skipping) break
    }
    const id = randomBytes(6).toString('hex')
    const out = await apply(id)
    this.done++
    const finish = async (r: R): Promise<R> => {
      if (!out.after) return r
      const more = await out.after()
      return (more && typeof r === 'string' ? `${r} ${more}` : r) as R
    }
    if (out.secret) return finish(out.result)
    if (!this.shownInSection) this.shownInSection = true
    const factor = SPEED_FACTOR[this.speed]
    const show = !this.skipping && this.visible()
    let wait: Promise<void> = Promise.resolve()
    if (show && out.cue) {
      // Send the cue straight away, before the window gets the new state.
      const joins = opts.join && (out.cue.kind === 'effect' || out.cue.kind === 'hp') ? { join: opts.join } : {}
      const cue = { ...out.cue, ...joins, id, speed: this.speed } as StageCue
      // A narration line on "click" waits for the player as long as it takes (Skip still ends it).
      // A spoken line also waits for its voice (the first line may wait for the model to load).
      const voiced = out.cue.kind === 'say' && out.cue.voice ? 120000 : 0
      const limit = waitsForClick(out.cue, this.speed) ? 6 * 60 * 60 * 1000 : cueMs(out.cue, this.speed) * this.timeoutFactor + 2000 + voiced
      wait = this.waitAck(id, limit)
      try {
        this.presenter!.show(cue)
      } catch {
        this.ack(id)
      }
    } else if (show && out.awaitsAck) {
      wait = this.waitAck(id, this.diceTimeoutMs)
    }
    this.current = out.banner ?? out.log?.text ?? this.current
    if (out.log && !out.logAfterAck) await this.log(out.log.kind, out.log.text)
    this.changed()
    await wait
    if (out.log && out.logAfterAck) {
      this.current = out.log.text
      await this.log(out.log.kind, out.log.text)
      this.changed()
    }
    if (show && !opts.join && !this.skipping && this.visible()) await this.sleep(this.gapMs * factor)
    return finish(out.result)
  }
}
