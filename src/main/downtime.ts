import { EventEmitter } from 'node:events'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { JsonStore } from './jsonStore'
import { readText } from './fileStore'
import type { Table } from './table'
import {
  CalendarSchema,
  EMPTY_CALENDAR,
  PresetsFileSchema,
  ProjectsFileSchema,
  moduleSwitches,
  type ModuleSwitches,
  type PresetsFile
} from '../shared/downtime'

/**
 * The optional Downtime module's files for one open campaign:
 *   downtime/calendar.json   names for seasons/months/weekdays, marked days
 *   downtime/projects.json   downtime projects
 * Loaded only when the module is switched on. Events: 'change'.
 */
export class Downtime extends EventEmitter {
  readonly projects: JsonStore<typeof ProjectsFileSchema>
  readonly calendar: JsonStore<typeof CalendarSchema>
  presets: PresetsFile | null = null
  private dataProblems: string[] = []
  private watching = false

  constructor(
    readonly dir: string,
    private systemDir: string | null
  ) {
    super()
    this.projects = new JsonStore(path.join(dir, 'downtime', 'projects.json'), ProjectsFileSchema, { whenMissing: () => ({ schemaVersion: 1, projects: [] }) })
    this.calendar = new JsonStore(path.join(dir, 'downtime', 'calendar.json'), CalendarSchema, { whenMissing: () => structuredClone(EMPTY_CALENDAR) })
    for (const s of [this.projects, this.calendar]) s.on('change', () => this.emit('change'))
  }

  async load(): Promise<void> {
    await this.projects.load(true)
    await this.calendar.load(true)
    this.dataProblems = []
    if (this.systemDir) {
      try {
        this.presets = PresetsFileSchema.parse(JSON.parse(await readText(path.join(this.systemDir, 'downtime.json'))))
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') this.dataProblems.push(`The game system's downtime.json has problems: ${(err as Error).message.slice(0, 300)}`)
      }
    }
    this.emit('change')
  }

  async watch(): Promise<void> {
    if (this.watching) return
    this.watching = true
    await fs.mkdir(path.join(this.dir, 'downtime'), { recursive: true })
    await this.projects.watch()
    await this.calendar.watch()
  }

  async close(): Promise<void> {
    this.watching = false
    await this.projects.close()
    await this.calendar.close()
    this.removeAllListeners()
  }

  problems(): string[] {
    return [
      ...this.dataProblems,
      ...[this.projects.lastError, this.calendar.lastError].filter((x): x is string => !!x)
    ]
  }
}

// ---------------------------------------------------------------- one store per open campaign

const stores = new WeakMap<Table, Promise<Downtime>>()

/** The campaign's game system folder (systems/<id>), if the table knows where systems are. */
function systemDirOf(table: Table): string | null {
  // The table keeps the systems folder privately (Phase 4); read it without widening Table's interface.
  const systemsDir = (table as unknown as { systemsDir?: string }).systemsDir
  const system = table.campaign.current?.system
  return systemsDir && system ? path.join(systemsDir, system) : null
}

/** The modules switched on for the open campaign (campaign.json "options"; missing means off). */
export function switchesOf(table: Table): ModuleSwitches {
  const options = (table.campaign.current as { options?: Record<string, unknown> } | null)?.options
  // Downtime is written for 5e; a 2e campaign never has them on.
  if (table.family() !== 'dnd5e') return moduleSwitches({})
  return moduleSwitches(options)
}

/** The Downtime files of a table, loaded on first use. */
export function downtimeFor(table: Table): Promise<Downtime> {
  let p = stores.get(table)
  if (!p) {
    p = (async () => {
      const d = new Downtime(table.dir, systemDirOf(table))
      await d.load()
      return d
    })()
    stores.set(table, p)
    p.catch(() => stores.delete(table))
  }
  return p
}

/** Forget a table's store (when the campaign closes). */
export async function closeDowntime(table: Table): Promise<void> {
  const p = stores.get(table)
  stores.delete(table)
  if (p) await (await p.catch(() => null))?.close()
}
