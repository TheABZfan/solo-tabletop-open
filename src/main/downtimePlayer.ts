import { TableError } from './jsonStore'
import type { Table } from './table'
import { switchesOf, type Downtime } from './downtime'
import { Batch, gpText, newProject, pcId } from './downtimeRun'
import type { DowntimeAction } from '../shared/downtime'

/**
 * The player's own actions on their downtime. They never move the calendar: "Spend downtime…" asks the
 * GM. They may start, pause, resume and cancel their own PC's projects and mark days. Everything reaches the GM as an event.
 */
export async function playerDowntime(table: Table, dt: Downtime, raw: unknown): Promise<string> {
  const sw = switchesOf(table)
  if (!sw.downtime) throw new TableError('Downtime is switched off for this campaign.')
  if (!raw || typeof raw !== 'object') throw new TableError('Bad request.')
  const a = raw as DowntimeAction
  const me = table.playerName
  const str = (v: unknown, max: number): string => {
    if (typeof v !== 'string' || v.length > max) throw new TableError('Bad request.')
    return v.trim()
  }
  const event = async (text: string): Promise<void> => {
    await table.events.append('other', text)
  }
  const pc = pcId(table)
  const b = new Batch(table, dt)
  switch (a.type) {
    case 'ask': {
      const days = Math.round(Number(a.days))
      if (!(days >= 1 && days <= 3650)) throw new TableError('Ask for between 1 and 3650 days.')
      const text = str(a.text ?? '', 500)
      await event(`${me} wants to spend ${days} day${days === 1 ? '' : 's'} on downtime${text ? `: ${text}` : ''}. (Pass the time with pass_time when it suits the story.)`)
      return `Asked the GM for ${days} day${days === 1 ? '' : 's'} of downtime.`
    }
    case 'start': {
      if (!pc) throw new TableError('There is no character sheet to work for.')
      const preset = str(a.preset, 64)
      const title = a.title !== undefined ? str(a.title, 120) : undefined
      const input = a.input !== undefined ? str(String(a.input), 60) : undefined
      const num = (v: unknown): number | undefined => (v === undefined || v === null || v === '' ? undefined : Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : undefined)
      const p = newProject(
        table,
        dt,
        b.projects.map((x) => x.id),
        {
          preset,
          ...(input ? { input } : {}),
          ...(title ? { title } : {}),
          who: pc,
          ...(num(a.days) !== undefined ? { days: num(a.days) } : {}),
          ...(num(a.cost) !== undefined ? { cost: num(a.cost) } : {}),
          ...(a.resultName ? { result: { name: str(a.resultName, 80) } as never } : {})
        },
        'player'
      )
      b.projects.push(p)
      b.touchProjects()
      b.log.push(`Downtime: ${me} starts "${p.title}" (${p.daysNeeded} day${p.daysNeeded === 1 ? '' : 's'}${p.cost ? `, ${gpText(p.cost)}` : ''}).`)
      await b.commit(undefined, { player: true })
      await event(`${me} started a downtime project: "${p.title}" (id ${p.id}, ${p.daysNeeded} days, ${gpText(p.cost)}${p.rules ? `, ${p.rules}` : ''}). Check the numbers; it moves on when you pass time.`)
      return `Started "${p.title}". It moves on when the GM passes time.`
    }
    case 'pause':
    case 'resume':
    case 'cancel': {
      const p = b.project(str(a.id, 64))
      if (!pc || p.who !== pc) throw new TableError("You can only change your own character's projects.")
      if (p.status === 'done' || p.status === 'cancelled' || p.status === 'failed') throw new TableError(`"${p.title}" is ${p.status}.`)
      if (a.type === 'pause') p.status = 'paused'
      else if (a.type === 'resume') {
        p.status = 'active'
        delete p.pausedReason
      } else p.status = 'cancelled'
      b.touchProjects()
      const verb = a.type === 'pause' ? 'puts aside' : a.type === 'resume' ? 'takes up again' : 'calls off'
      b.log.push(`Downtime: ${me} ${verb} "${p.title}".`)
      await b.commit(undefined, { player: true })
      await event(`${me} ${verb} the downtime project "${p.title}" (${p.daysDone}/${p.daysNeeded} days).`)
      return `"${p.title}": ${p.status}.`
    }
    case 'mark':
    case 'unmark': {
      const day = Math.round(Number(a.day))
      if (!(day >= 1 && day <= 1_000_000)) throw new TableError('Pick a day.')
      const text = str(a.text, 200)
      if (!text) throw new TableError('Write something for the day.')
      await dt.calendar.update((cal) => {
        if (a.type === 'mark') return { next: { ...cal, marks: [...cal.marks, { day, text, by: 'player' as const }].slice(-2000) }, result: null }
        const i = cal.marks.findIndex((m) => m.day === day && m.text === text && m.by === 'player')
        if (i < 0) throw new TableError('That note is not yours or is gone.')
        return { next: { ...cal, marks: cal.marks.filter((_, k) => k !== i) }, result: null }
      })
      await event(a.type === 'mark' ? `${me} marked day ${day} on the calendar: "${text}"` : `${me} removed their calendar note for day ${day}: "${text}"`)
      return a.type === 'mark' ? `Marked day ${day}.` : 'Removed.'
    }
    default:
      throw new TableError('Bad request.')
  }
}
