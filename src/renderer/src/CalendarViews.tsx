import { useEffect, useMemo, useState } from 'react'
import { useKept } from './keep'
import {
  ENTRY_KINDS,
  ENTRY_KIND_LABELS,
  entriesInRange,
  pageFor,
  stepPage,
  worldDate,
  yearLength,
  type CalendarAction,
  type CalendarEntry,
  type CalendarPage,
  type CalendarView,
  type DueItem,
  type EntryInput,
  type EntryKind,
  type WorldCalendar
} from '../../shared/calendar'
import type { DowntimeView } from '../../shared/downtime'
import { DowntimeProjects } from './DowntimeViews'
import { Dialog } from './SheetParts'
import './downtime.css'
import './calendar.css'

const KIND_ICON: Record<EntryKind, string> = {
  deadline: '⌛',
  payment: '⚖',
  arrival: '⚑',
  work: '⚒',
  recruits: '♞',
  letter: '✉',
  event: '✦',
  reminder: '❦'
}

async function run(action: CalendarAction, onToast: (m: string) => void): Promise<boolean> {
  const r = await window.tabletop.calendar.act(action)
  if (!r.ok) onToast(r.error ?? 'That did not work.')
  else if (r.message) onToast(r.message)
  return r.ok
}

/** The calendar view from the main process (every campaign has one). */
export function useCalendar(): CalendarView | null {
  const [v, setV] = useState<CalendarView | null>(null)
  useEffect(() => {
    void window.tabletop.calendar.get().then(setV)
    return window.tabletop.calendar.onChange(setV)
  }, [])
  return v
}

const SOURCE_TEXT = (v: CalendarView): string =>
  v.source === 'world' ? `the calendar of ${v.world ?? 'the world'}` : v.source === 'campaign' ? "this campaign's own calendar" : 'a plain calendar (the world has none)'

/** The number shown in a grid cell: day of the month, or of the season. */
function cellNumber(day: number, c: WorldCalendar): string {
  const d = worldDate(day, c)
  return String(d.month?.day ?? d.season?.day ?? d.dayOfYear)
}

/** "in 3 days", "today", "2 days ago". */
function relative(day: number, today: number): string {
  const n = day - today
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  return n > 0 ? `in ${n} days` : `${-n} days ago`
}

// ---------------------------------------------------------------- the grid

function Grid(props: { v: CalendarView; page: CalendarPage; onDay: (day: number) => void }): JSX.Element {
  const { v, page } = props
  const c = v.calendar
  const lead = worldDate(page.first, c).weekday
  const cells: (number | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: page.last - page.first + 1 }, (_, i) => page.first + i)]
  while (cells.length % c.weekdays.length) cells.push(null)
  const onPage = useMemo(() => entriesInRange(v.entries, page.first, page.last, c), [v.entries, page.first, page.last, c])
  return (
    <div className="cal-grid" style={{ gridTemplateColumns: `repeat(${c.weekdays.length}, minmax(0, 1fr))` }} data-testid="calendar-grid">
      {c.weekdays.map((w) => (
        <div key={w} className="cal-wd">
          {w}
        </div>
      ))}
      {cells.map((day, i) => {
        if (day === null) return <div key={`b${i}`} className="cal-cell blank" />
        const d = worldDate(day, c)
        const here = onPage.filter((x) => x.day === day)
        return (
          <button
            key={day}
            className={`cal-cell ${day === v.today ? 'today' : ''} ${day < v.today ? 'past' : ''} ${d.feasts.length ? 'feast' : ''}`}
            onClick={() => props.onDay(day)}
            title={`${d.label} (day ${day})${d.feasts.length ? `\n${d.feasts.join(', ')}` : ''}${here.map((x) => `\n• ${x.entry.title}`).join('')}`}
            data-testid={`calendar-cell-${day}`}
          >
            <span className="cal-n">{cellNumber(day, c)}</span>
            {d.feasts.length > 0 && <span className="cal-feast">{d.feasts[0]}</span>}
            <span className="cal-chips">
              {here.slice(0, 3).map((x) => (
                <span key={`${x.entry.id}-${x.day}`} className={`cal-chip ${x.entry.by} ${x.done ? 'done' : ''} ${x.entry.kind}`}>
                  {KIND_ICON[x.entry.kind]} {x.entry.title}
                </span>
              ))}
              {here.length > 3 && <span className="cal-more">+{here.length - 3} more</span>}
            </span>
          </button>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------- the lists beside the grid

function DueRow(props: { item: DueItem | { entry: CalendarEntry; day: null }; v: CalendarView; onOpen: (e: CalendarEntry) => void; onToast: (m: string) => void }): JSX.Element {
  const { entry: e, day } = props.item
  const c = props.v.calendar
  return (
    <li className={`cal-row ${e.by}`} data-testid={`calendar-entry-${e.id}`}>
      <button
        className="cal-tick"
        title={e.repeat ? 'Done for this time' : 'Done'}
        aria-label={`Tick ${e.title} done`}
        onClick={() => void run({ type: 'close', id: e.id, status: 'done', ...(day !== null ? { day } : {}) }, props.onToast)}
      >
        ✓
      </button>
      <button className="cal-row-body link" onClick={() => props.onOpen(e)}>
        <span className="cal-row-title">
          {KIND_ICON[e.kind]} {e.title}
        </span>
        <span className="cal-row-when muted small">
          {day !== null ? `${e.due === 'by' ? 'by ' : ''}${e.about ? 'about ' : ''}${worldDate(day, c).short} · ${relative(day, props.v.today)}` : 'no date yet'}
          {e.by === 'player' ? ' · yours' : ' · GM'}
          {e.repeat ? ' · repeats' : ''}
        </span>
      </button>
    </li>
  )
}

function DueLists(props: { v: CalendarView; onOpen: (e: CalendarEntry) => void; onToast: (m: string) => void }): JSX.Element {
  const { v } = props
  const block = (title: string, items: DueItem[], cls: string, empty?: string): JSX.Element | null =>
    items.length || empty ? (
      <section className={`cal-list ${cls}`}>
        <h3>{title}</h3>
        {items.length ? (
          <ul>
            {items.map((i) => (
              <DueRow key={`${i.entry.id}-${i.day}`} item={i} v={v} onOpen={props.onOpen} onToast={props.onToast} />
            ))}
          </ul>
        ) : (
          <p className="muted small">{empty}</p>
        )}
      </section>
    ) : null
  return (
    <aside className="cal-side" data-testid="calendar-due">
      {block('Overdue', v.due.overdue, 'overdue')}
      {block('Today', v.due.today, 'today', 'Nothing due today.')}
      {block('Coming fortnight', v.due.soon, 'soon', 'Nothing in the next two weeks.')}
      {v.due.undated.length > 0 && (
        <section className="cal-list undated">
          <h3>No date yet</h3>
          <ul>
            {v.due.undated.map((e) => (
              <DueRow key={e.id} item={{ entry: e, day: null }} v={v} onOpen={props.onOpen} onToast={props.onToast} />
            ))}
          </ul>
        </section>
      )}
      {v.problems.length > 0 && (
        <div className="dt-warning" role="alert">
          {v.problems.join(' ')}
        </div>
      )}
    </aside>
  )
}

// ---------------------------------------------------------------- adding and changing an entry

function EntryDialog(props: { v: CalendarView; entry?: CalendarEntry; day?: number; onClose: () => void; onToast: (m: string) => void }): JSX.Element {
  const { v, entry } = props
  const c = v.calendar
  const mine = !entry || entry.by === 'player'
  const [title, setTitle] = useState(entry?.title ?? '')
  const [details, setDetails] = useState(entry?.details ?? '')
  const [dated, setDated] = useState(entry ? entry.day !== undefined : true)
  const [offset, setOffset] = useState(String((entry?.day ?? props.day ?? v.today) - v.today))
  const [due, setDue] = useState<'on' | 'by'>(entry?.due ?? 'on')
  const [kind, setKind] = useState<EntryKind>(entry?.kind ?? 'reminder')
  const [repeat, setRepeat] = useState(entry?.repeat ? `${entry.repeat.n}:${entry.repeat.every}` : '')
  const [about, setAbout] = useState(String(entry?.about ?? ''))
  const n = Math.round(Number(offset))
  const day = Number.isFinite(n) ? v.today + n : v.today
  const dayOk = Number.isFinite(n) && day >= 1
  const input = (): EntryInput => ({
    title: title.trim(),
    ...(details.trim() || entry?.details ? { details: details.trim() } : {}),
    ...(dated && dayOk ? { day } : {}),
    due,
    kind,
    ...(about ? { about: Math.max(0, Math.round(Number(about)) || 0) } : entry?.about ? { about: 0 } : {}),
    ...(repeat ? { repeat: { every: repeat.split(':')[1] as never, n: Number(repeat.split(':')[0]) } } : entry?.repeat ? { repeat: null } : {})
  })
  const save = (): void => {
    const action: CalendarAction = entry ? { type: 'edit', id: entry.id, entry: input() } : { type: 'add', entry: input() }
    void run(action, props.onToast).then((ok) => ok && props.onClose())
  }
  if (entry && !mine) {
    // The GM's entry: read it, tick it.
    return (
      <Dialog title={entry.title} onClose={props.onClose} testId="calendar-entry-dialog">
        <div className="dt-form">
          <p>
            <b>{ENTRY_KIND_LABELS[entry.kind]}</b> · {entry.day !== undefined ? `${entry.due === 'by' ? 'by ' : ''}${worldDate(entry.day, c).label}` : 'no date yet'} · the GM's entry
          </p>
          {entry.details && <p>{entry.details}</p>}
          {entry.status !== 'open' && (
            <p className="muted">
              {entry.status}
              {entry.outcome ? `: ${entry.outcome}` : ''}
            </p>
          )}
          <div className="dialog-buttons">
            {entry.status === 'open' ? (
              <button className="primary" onClick={() => void run({ type: 'close', id: entry.id, status: 'done' }, props.onToast).then((ok) => ok && props.onClose())}>
                Tick it done
              </button>
            ) : (
              <button onClick={() => void run({ type: 'reopen', id: entry.id }, props.onToast).then((ok) => ok && props.onClose())}>Reopen</button>
            )}
          </div>
        </div>
      </Dialog>
    )
  }
  return (
    <Dialog title={entry ? 'Your calendar entry' : 'Add to the calendar'} onClose={props.onClose} testId="calendar-entry-dialog">
      <form
        className="dt-form cal-form"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <label>
          What
          <input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder="Pick up the new sword from the smithy" data-testid="entry-title" />
        </label>
        <label>
          Notes <span className="muted small">(optional)</span>
          <textarea value={details} maxLength={2000} rows={2} onChange={(e) => setDetails(e.target.value)} data-testid="entry-details" />
        </label>
        <div className="cal-form-row">
          <label>
            Kind
            <select value={kind} onChange={(e) => setKind(e.target.value as EntryKind)} data-testid="entry-kind">
              {ENTRY_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_ICON[k]} {ENTRY_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="cal-check">
            <input type="checkbox" checked={dated} onChange={(e) => setDated(e.target.checked)} data-testid="entry-dated" /> Has a date
          </label>
        </div>
        {dated && (
          <div className="cal-form-row">
            <label>
              Due
              <select value={due} onChange={(e) => setDue(e.target.value as 'on' | 'by')} data-testid="entry-due">
                <option value="on">on</option>
                <option value="by">by (a deadline)</option>
              </select>
            </label>
            <label>
              Days from today
              <input value={offset} onChange={(e) => setOffset(e.target.value)} inputMode="numeric" data-testid="entry-offset" />
            </label>
            <label>
              Give or take <span className="muted small">(days)</span>
              <input value={about} onChange={(e) => setAbout(e.target.value)} inputMode="numeric" placeholder="exact" data-testid="entry-about" />
            </label>
          </div>
        )}
        {dated && <p className="cal-when">{dayOk ? `${worldDate(day, c).label} · ${relative(day, v.today)}` : 'That is before the campaign began.'}</p>}
        <label>
          Repeats
          <select value={repeat} onChange={(e) => setRepeat(e.target.value)} data-testid="entry-repeat">
            <option value="">no</option>
            <option value="1:weeks">every week</option>
            <option value="2:weeks">every two weeks</option>
            <option value="1:months">every month</option>
            <option value="1:seasons">every season</option>
            <option value="1:years">every year</option>
          </select>
        </label>
        <div className="dialog-buttons">
          {entry && (
            <button type="button" className="danger" onClick={() => void run({ type: 'remove', id: entry.id }, props.onToast).then((ok) => ok && props.onClose())}>
              Remove
            </button>
          )}
          {entry?.status === 'open' && (
            <button type="button" onClick={() => void run({ type: 'close', id: entry.id, status: 'done' }, props.onToast).then((ok) => ok && props.onClose())}>
              Tick it done
            </button>
          )}
          <button type="submit" className="primary" disabled={!title.trim() || (dated && !dayOk)} data-testid="entry-save">
            {entry ? 'Save' : 'Add'}
          </button>
        </div>
        <p className="muted small">The GM is told about what you add and checks the calendar every in-game day.</p>
      </form>
    </Dialog>
  )
}

/** A day clicked on the grid: what is on it, and adding to it. */
function DayDialog(props: { v: CalendarView; day: number; onOpen: (e: CalendarEntry) => void; onAdd: () => void; onClose: () => void }): JSX.Element {
  const { v, day } = props
  const d = worldDate(day, v.calendar)
  const here = entriesInRange(v.entries, day, day, v.calendar)
  return (
    <Dialog title={`${d.label}`} onClose={props.onClose} testId="calendar-day-dialog">
      <div className="dt-form">
        <p className="muted small">
          Day {day} · {relative(day, v.today)}
          {d.season ? ` · ${d.season.name.toLowerCase()}` : ''}
        </p>
        {d.feasts.length > 0 && <p className="cal-when">{d.feasts.join(', ')}</p>}
        {here.length ? (
          <ul className="cal-day-list">
            {here.map((x) => (
              <li key={x.entry.id} className={x.done ? 'done' : ''}>
                <button className="link" onClick={() => props.onOpen(x.entry)}>
                  {KIND_ICON[x.entry.kind]} {x.entry.title}
                </button>{' '}
                <span className="muted small">{x.entry.by === 'player' ? 'yours' : 'GM'}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Nothing on this day.</p>
        )}
        <div className="dialog-buttons">
          <button className="primary" onClick={props.onAdd} data-testid="day-add">
            Add something on this day…
          </button>
        </div>
      </div>
    </Dialog>
  )
}

// ---------------------------------------------------------------- the calendar's own settings

function SettingsDialog(props: { v: CalendarView; onClose: () => void; onToast: (m: string) => void }): JSX.Element {
  const { v } = props
  const c = v.calendar
  const now = v.date
  const [months, setMonths] = useState((c.months ?? []).map((m) => `${m.name} ${m.days}${m.intercalary ? ' extra' : ''}`).join('\n'))
  const [yearDays, setYearDays] = useState(String(c.yearDays ?? yearLength(c)))
  const [weekdays, setWeekdays] = useState(c.weekdays.join(', '))
  const [seasons, setSeasons] = useState(c.seasons.map((s) => `${s.name} ${s.start}`).join('\n'))
  const [era, setEra] = useState(c.era ?? '')
  const [year, setYear] = useState(String(now.year))
  const [doy, setDoy] = useState(String(now.dayOfYear))
  const [weekday, setWeekday] = useState(String(now.weekday))
  const [error, setError] = useState<string | null>(null)
  const lines = (s: string): string[] =>
    s
      .split('\n')
      .map((x) => x.trim())
      .filter(Boolean)
  const build = (): WorldCalendar | string => {
    const ms = lines(months).map((l) => {
      const m = /^(.+?)\s+(\d+)(\s+extra)?$/i.exec(l)
      return m ? { name: m[1], days: Number(m[2]), ...(m[3] ? { intercalary: true } : {}) } : null
    })
    if (ms.some((m) => !m)) return 'Write each month as its name and its number of days, like "Leafturn 30" ("Spare Days 5 extra" for days outside any month).'
    const wd = weekdays
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)
    if (!wd.length) return 'Give the weekdays, separated by commas.'
    const ss = lines(seasons).map((l) => {
      const m = /^(.+?)\s+(\d+)$/.exec(l)
      return m ? { name: m[1], start: Number(m[2]) } : null
    })
    if (ss.some((s) => !s)) return 'Write each season as its name and the day of the year it starts, like "Spring 92".'
    const cal: WorldCalendar = {
      schemaVersion: 1,
      name: 'Campaign calendar',
      ...(ms.length ? { months: ms as NonNullable<WorldCalendar['months']> } : { yearDays: Math.max(1, Math.round(Number(yearDays)) || 365) }),
      weekdays: wd,
      seasons: ss as WorldCalendar['seasons'],
      feasts: c.feasts.filter((f) => !f.month || ms.some((m) => m!.name.toLowerCase() === f.month!.toLowerCase())),
      ...(era.trim() ? { era: era.trim() } : {}),
      anchor: { day: v.today, year: Math.round(Number(year)) || 1, dayOfYear: Math.max(1, Math.round(Number(doy)) || 1), weekday: Math.max(0, Math.min(wd.length - 1, Number(weekday) || 0)) },
      ...(c.notes ? { notes: c.notes } : {})
    }
    return cal
  }
  const preview = build()
  const previewText = typeof preview === 'string' ? preview : (() => {
    try {
      return `Today would read: ${worldDate(v.today, preview).label}`
    } catch {
      return 'Check the numbers.'
    }
  })()
  const weekdayNames = weekdays
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
  return (
    <Dialog title="Calendar settings" onClose={props.onClose} testId="calendar-settings" wide>
      <form
        className="dt-form cal-form"
        onSubmit={(e) => {
          e.preventDefault()
          const cal = build()
          if (typeof cal === 'string') return setError(cal)
          void run({ type: 'settings', calendar: cal }, props.onToast).then((ok) => ok && props.onClose())
        }}
      >
        <p>
          This campaign uses {SOURCE_TEXT(v)}
          {c.name ? ` (${c.name})` : ''}. Change it here to give this campaign its own calendar; the world&apos;s file is left alone.
        </p>
        <div className="cal-form-row">
          <label className="grow">
            Months, one a line <span className="muted small">(empty for a year without months)</span>
            <textarea value={months} rows={7} onChange={(e) => setMonths(e.target.value)} data-testid="settings-months" />
          </label>
          <label className="grow">
            Seasons, one a line <span className="muted small">(name, day of the year it starts)</span>
            <textarea value={seasons} rows={7} onChange={(e) => setSeasons(e.target.value)} data-testid="settings-seasons" />
          </label>
        </div>
        {!lines(months).length && (
          <label>
            Days in a year
            <input value={yearDays} onChange={(e) => setYearDays(e.target.value)} inputMode="numeric" />
          </label>
        )}
        <label>
          Weekdays <span className="muted small">(separated by commas)</span>
          <input value={weekdays} onChange={(e) => setWeekdays(e.target.value)} data-testid="settings-weekdays" />
        </label>
        <div className="cal-form-row">
          <label>
            Years are called
            <input value={era} maxLength={30} onChange={(e) => setEra(e.target.value)} placeholder="AC" />
          </label>
          <label>
            Today is in year
            <input value={year} onChange={(e) => setYear(e.target.value)} inputMode="numeric" data-testid="settings-year" />
          </label>
          <label>
            Day of that year
            <input value={doy} onChange={(e) => setDoy(e.target.value)} inputMode="numeric" data-testid="settings-doy" />
          </label>
          <label>
            Weekday
            <select value={weekday} onChange={(e) => setWeekday(e.target.value)}>
              {weekdayNames.map((w, i) => (
                <option key={`${w}-${i}`} value={i}>
                  {w}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="cal-when">{error ?? previewText}</p>
        <div className="dialog-buttons">
          {v.source === 'campaign' && (
            <button type="button" onClick={() => void run({ type: 'settings', calendar: null }, props.onToast).then((ok) => ok && props.onClose())}>
              Use the world&apos;s calendar
            </button>
          )}
          <button type="submit" className="primary" disabled={typeof preview === 'string'} data-testid="settings-save">
            Save for this campaign
          </button>
        </div>
      </form>
    </Dialog>
  )
}

// ---------------------------------------------------------------- the tab

type Open = null | { kind: 'day'; day: number } | { kind: 'entry'; entry?: CalendarEntry; day?: number } | { kind: 'settings' }

export function CalendarTab(props: { v: CalendarView; downtime: DowntimeView | null; onToast: (m: string) => void }): JSX.Element {
  const { v } = props
  const c = v.calendar
  const [page, setPage] = useKept<CalendarPage>('calendar:page', () => pageFor(v.today, c))
  const [open, setOpen] = useState<Open>(null)
  // A new calendar (or a new campaign): back to today's page.
  useEffect(() => setPage(pageFor(v.today, c)), [c]) // eslint-disable-line react-hooks/exhaustive-deps
  const d = v.date
  const latest = (e: CalendarEntry): CalendarEntry => v.entries.find((x) => x.id === e.id) ?? e
  return (
    <div className="notes-view dt-view cal-view" data-testid="calendar-view">
      <header className="almanac cal-head">
        <div className="almanac-date">
          <div className="almanac-day" data-testid="calendar-today">
            {d.weekdayName}
          </div>
          <div className="cal-date">{d.short}</div>
          <div className="almanac-sub">
            <span data-testid="calendar-daynum">Day {v.today}</span>
            {v.time ? ` · ${v.time}` : ''}
            {d.season && d.month ? ` · ${d.season.name.toLowerCase()}` : ''}
            {d.feasts.length ? ` · ${d.feasts.join(', ')}` : ''}
          </div>
        </div>
        <div className="cal-nav">
          <button className="icon" aria-label="Earlier" onClick={() => setPage(stepPage(page, -1, c))} data-testid="calendar-prev">
            ‹
          </button>
          <span className="cal-page-title" data-testid="calendar-page">
            {page.title}
          </span>
          <button className="icon" aria-label="Later" onClick={() => setPage(stepPage(page, 1, c))} data-testid="calendar-next">
            ›
          </button>
          <button onClick={() => setPage(pageFor(v.today, c))} disabled={v.today >= page.first && v.today <= page.last}>
            Today
          </button>
        </div>
        <div className="almanac-actions">
          <button className="primary" onClick={() => setOpen({ kind: 'entry' })} data-testid="calendar-add">
            Add to the calendar…
          </button>
          <button className="link cal-settings" onClick={() => setOpen({ kind: 'settings' })} data-testid="calendar-settings-open" title={`Uses ${SOURCE_TEXT(v)}`}>
            Calendar settings
          </button>
        </div>
      </header>
      <div className="cal-body">
        <section className="cal-main">
          <Grid v={v} page={page} onDay={(day) => setOpen({ kind: 'day', day })} />
          {props.downtime?.switches.downtime && <DowntimeProjects v={props.downtime} onToast={props.onToast} />}
        </section>
        <DueLists v={v} onOpen={(entry) => setOpen({ kind: 'entry', entry })} onToast={props.onToast} />
      </div>
      {open?.kind === 'day' && (
        <DayDialog
          v={v}
          day={open.day}
          onOpen={(entry) => setOpen({ kind: 'entry', entry })}
          onAdd={() => setOpen({ kind: 'entry', day: open.day })}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === 'entry' && <EntryDialog v={v} entry={open.entry ? latest(open.entry) : undefined} day={open.day} onClose={() => setOpen(null)} onToast={props.onToast} />}
      {open?.kind === 'settings' && <SettingsDialog v={v} onClose={() => setOpen(null)} onToast={props.onToast} />}
    </div>
  )
}
