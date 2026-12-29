import path from 'node:path'
import { exists, readText } from './fileStore'
import { JsonFolder, TableError, describeIssues } from './watchedFiles'
import {
  SheetSchema,
  SystemSheetSchema,
  followFormulas,
  isShown,
  sheetView,
  withIds,
  type Sheet,
  type SheetInput,
  type SheetsState,
  type SystemSheet
} from '../shared/sheet'
import { diffSheets, type Patch } from '../shared/sheetOps'
import { eidolonClassOf, eidolonContext, followEidolon } from '../shared/eidolon'
import type { ClassLibrary } from '../shared/levelUp'

export const SHEET_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/

const MAX_FILE = 2_000_000

/** Load a system's sheet schema (layout, formulas, rests). Returns the problem instead if it is broken. */
export async function loadSystemSheet(file: string): Promise<{ system: SystemSheet | null; problem: string | null }> {
  if (!(await exists(file))) return { system: null, problem: null }
  try {
    const json = JSON.parse(await readText(file))
    const r = SystemSheetSchema.safeParse(json)
    if (!r.success) return { system: null, problem: `${path.basename(file)}: ${describeIssues(r.error.issues, json)}` }
    return { system: r.data, problem: null }
  } catch (err) {
    return { system: null, problem: `${path.basename(file)} can't be read: ${(err as Error).message}` }
  }
}

export interface SheetChange {
  before: Sheet
  after: Sheet
  patches: Patch[]
}

/**
 * The sheets of one campaign (sheets/*.json). Problems are reported to the window and to the GM.
 * Events: 'change'.
 */
export class Sheets extends JsonFolder<Sheet> {
  /** Concentration saves waiting to be rolled, by sheet id. Not saved. */
  readonly concentrationChecks = new Map<string, number>()
  /** Repeating saves the player owes for their own character (from statuses), oldest first. */
  readonly statusSaves = new Map<string, { statusId: string; target: string; ability: string; dc: number; name: string; mode?: 'normal' | 'advantage' | 'disadvantage' }[]>()

  /** The class files, for Eidolons (set by loadClasses; null until something needs them). */
  classes: ClassLibrary | null = null

  /** What else follows from a change of a sheet (set by the table: a sold weapon leaves the hand). */
  afterChange: ((before: Sheet, after: Sheet) => Sheet) | null = null

  constructor(
    dir: string,
    public system: SystemSheet | null,
    private systemProblem: string | null = null
  ) {
    super(dir, 'sheets', MAX_FILE)
  }

  setSystem(system: SystemSheet | null, problem: string | null): void {
    this.system = system
    this.systemProblem = problem
  }

  pathFor(id: string): string {
    if (!this.items.has(id) && !SHEET_ID_RE.test(id)) throw new TableError(`"${id}" is not a valid sheet id. Use lower-case letters, digits, - and _.`)
    return this.fileFor(id)
  }

  protected parse(json: unknown, id: string): Sheet {
    const r = SheetSchema.safeParse(json)
    if (!r.success) throw new TableError(`sheets/${id}.json has problems: ${describeIssues(r.error.issues, json)}`)
    if (r.data.id !== id) throw new TableError(`sheets/${id}.json: its id is "${r.data.id}" but the file is called ${id}.json. Make them the same.`)
    return withIds(r.data)
  }

  list(): Sheet[] {
    const order = { pc: 0, companion: 1, npc: 2 }
    return [...this.items.values()].sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name))
  }

  find(ref: string): Sheet | undefined {
    const k = ref.trim().toLowerCase()
    const all = this.list()
    return all.find((s) => s.id.toLowerCase() === k) ?? all.find((s) => s.name.toLowerCase() === k)
  }

  require(ref: string): Sheet {
    const s = this.find(ref)
    if (!s) {
      const err = this.errors.get(ref.trim().toLowerCase())
      if (err) throw new TableError(err)
      throw new TableError(`There is no sheet "${ref}". Sheets: ${this.list().map((x) => `${x.name} (id ${x.id})`).join(', ') || 'none yet'}.`)
    }
    return s
  }

  override problems(): string[] {
    return [...(this.systemProblem ? [this.systemProblem] : []), ...super.problems()]
  }

  /** What the window may see: shown sheets only, without GM notes. */
  view(undo: string | null): SheetsState {
    const sys = this.system
    return {
      sheets: sys
        ? this.list()
            .filter(isShown)
            .map((s) => ({
              ...sheetView(s, sys, { concentrationCheck: this.concentrationChecks.get(s.id), statusSave: this.statusSaves.get(s.id)?.[0] }),
              ...(s.kind === 'pc' && this.wantsEidolon(s) ? { wantsEidolon: true } : {})
            }))
        : [],
      system: sys,
      problems: this.problems(),
      undo
    }
  }

  /** A Summoner whose Eidolon has no sheet of its own that follows it yet. */
  private wantsEidolon(s: Sheet): boolean {
    return !!this.classes && !!eidolonClassOf(s, this.classes) && ![...this.items.values()].some((e) => e.eidolon?.master === s.id)
  }

  /** Everything on a sheet that follows from the rest of it: counters with a formula, and an Eidolon's numbers. */
  private follow(s: Sheet, master = s.eidolon?.master ? this.items.get(s.eidolon.master) : undefined): Sheet {
    if (s.eidolon && this.system && this.classes) {
      const ctx = !s.eidolon.master || master ? eidolonContext(s.eidolon, master, this.system, this.classes) : null
      if (ctx) s = followEidolon(s, ctx)
    }
    return followFormulas(s, this.system)
  }

  /** A Summoner's sheet changed: its Eidolon's numbers follow. */
  private async followers(master?: Sheet): Promise<void> {
    for (const e of [...this.items.values()]) {
      if (!e.eidolon || (master && e.eidolon.master !== master.id)) continue
      if (master) await this.refresh(e.id)
      const now = this.items.get(e.id)
      if (!now || this.errors.has(e.id)) continue
      const next = this.follow(structuredClone(now))
      if (diffSheets(now, next).length) await this.store(e.id, next)
    }
  }

  /** The Eidolon rules changed (a new playtest, a campaign's own aspects): bring every Eidolon up to date. */
  followRules(): Promise<void> {
    return this.queue.run(() => this.followers())
  }

  /**
   * Change one sheet. Serialised, and the file is re-read first so a change the watcher
   * hasn't delivered yet is never overwritten. Only what `fn` changes is written.
   */
  update(ref: string, fn: (s: Sheet) => Sheet): Promise<SheetChange> {
    return this.queue.run(async () => {
      const id = this.require(ref).id
      await this.refresh(id)
      const err = this.errors.get(id)
      if (err) throw new TableError(`${err} Fix the file first.`)
      const before = this.items.get(id)!
      const next = fn(structuredClone(before))
      const parsed = this.parse(next, id)
      const checked = this.follow(this.afterChange?.(before, parsed) ?? parsed)
      const patches = diffSheets(before, checked)
      if (patches.length) {
        await this.store(id, checked)
        await this.followers(checked)
      }
      return { before, after: checked, patches }
    })
  }

  /** Create a sheet (or replace it with overwrite). */
  create(input: SheetInput, overwrite = false): Promise<Sheet> {
    return this.queue.run(async () => {
      const file = this.pathFor(input.id)
      if (!overwrite && (this.items.has(input.id) || (await exists(file)))) {
        throw new TableError(`There is already a sheet "${input.id}". Change it with update_sheet, or pass overwrite: true.`)
      }
      const checked = this.follow(this.parse({ ...input, schemaVersion: 1 }, input.id))
      await this.store(checked.id, checked)
      return checked
    })
  }
}
