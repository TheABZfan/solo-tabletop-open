import { useEffect, useMemo, useState } from 'react'
import type { RollRecord } from '../../shared/ipc'
import { LIKELIHOODS, LIKELIHOOD_LABEL, LINK, type Likelihood, type TableInfo, type TableView } from '../../shared/randomTables'
import { FloatingDialog } from './FloatingDialog'

const range = (lo: number, hi: number): string => (lo === hi ? String(lo) : `${lo}–${hi}`)
/** A result as read on the page: linked tables by name, without their brackets. */
const plain = (text: string): string => text.replace(LINK, '$1')

/** A table whose odds change with the season: a roll column for each, today's season marked. */
function SeasonRows({ seasons }: { seasons: NonNullable<TableView['seasons']> }): JSX.Element {
  const mark = (i: number): string => (seasons.names[i] === seasons.now ? ' now' : '')
  return (
    <table className="random-table seasons" data-testid="table-seasons">
      <thead>
        <tr>
          {seasons.names.map((n, i) => (
            <th key={n} className={`rt-roll${mark(i)}`}>
              {n}
            </th>
          ))}
          <th />
        </tr>
      </thead>
      <tbody>
        {seasons.rows.map((r) => (
          <tr key={r.text}>
            {r.rolls.map((x, i) => (
              <td key={seasons.names[i]} className={`rt-roll${mark(i)}`}>
                {x ? range(x.lo, x.hi) : '—'}
              </td>
            ))}
            <td>{plain(r.text)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/**
 * The yes/no oracle and the public random tables. The player asks a question, picks the odds (or lets the GM judge them),
 * and a d100 answers; or they read and roll on a table themselves. The answers land in the roll list too.
 */
export function OraclePanel(props: {
  rolls: RollRecord[]
  pending: Set<string>
  waiting: string | null
  campaign: string
  onError: (m: string) => void
}): JSX.Element {
  const [question, setQuestion] = useState('')
  const [odds, setOdds] = useState<Likelihood | 'gm'>('even')
  const [busy, setBusy] = useState(false)
  const [tables, setTables] = useState<TableInfo[]>([])
  const [pick, setPick] = useState('')
  const [reading, setReading] = useState<TableView | null>(null)

  useEffect(() => {
    let live = true
    void window.tabletop.randomTables.list().then((l) => {
      if (live) setTables(l)
    })
    return () => {
      live = false
    }
  }, [props.campaign])

  const groups = useMemo(() => {
    const m = new Map<string, TableInfo[]>()
    for (const t of tables) {
      const k = `${t.source === 'app' ? 'General' : t.source === 'world' ? 'World' : 'Campaign'}: ${t.group}`
      m.set(k, [...(m.get(k) ?? []), t])
    }
    return [...m.entries()]
  }, [tables])

  // The table a pick refers to: "source:id" (the same id can be in two places).
  const chosen = pick || (tables[0] ? `${tables[0].source}:${tables[0].id}` : '')

  const last = [...props.rolls].reverse().find((r) => r.tag === 'oracle' && r.who === 'player' && !props.pending.has(r.id))

  const ask = async (): Promise<void> => {
    if (!question.trim() || busy) return
    setBusy(true)
    const r = await window.tabletop.randomTables.ask(question.trim(), odds)
    setBusy(false)
    if (!r.ok) props.onError(r.error ?? 'The oracle could not answer.')
    else setQuestion('')
  }

  const roll = async (): Promise<void> => {
    if (!chosen || busy) return
    setBusy(true)
    const r = await window.tabletop.randomTables.roll(chosen)
    setBusy(false)
    if (!r.ok) props.onError(r.error ?? 'That table could not be rolled.')
  }

  const read = async (): Promise<void> => {
    if (!chosen) return
    const v = await window.tabletop.randomTables.show(chosen)
    if (v) setReading(v)
    else props.onError('That table is gone.')
  }

  return (
    <>
      <form
        className="oracle-form"
        onSubmit={(e) => {
          e.preventDefault()
          void ask()
        }}
      >
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask a yes/no question…"
          aria-label="Question for the oracle"
          maxLength={200}
          data-testid="oracle-question"
        />
        <div className="oracle-row">
          <select value={odds} onChange={(e) => setOdds(e.target.value as Likelihood | 'gm')} aria-label="How likely" data-testid="oracle-odds">
            {LIKELIHOODS.map((l) => (
              <option key={l} value={l}>
                {LIKELIHOOD_LABEL[l]}
              </option>
            ))}
            <option value="gm">Let the GM judge</option>
          </select>
          <button type="submit" disabled={busy || !question.trim()} data-testid="oracle-ask">
            Ask
          </button>
        </div>
      </form>
      {props.waiting && (
        <div className="oracle-wait muted small" data-testid="oracle-wait">
          The GM is judging the odds: “{props.waiting}”
        </div>
      )}
      {last && (
        <div className="oracle-answer" data-testid="oracle-answer" title={last.reason}>
          <span className="oracle-q">{last.reason?.replace(/^Oracle:\s*/, '')}</span>
          <span className="oracle-a">{last.result}</span>
        </div>
      )}
      {tables.length > 0 && (
        <div className="oracle-tables">
          <select value={chosen} onChange={(e) => setPick(e.target.value)} aria-label="Random table" data-testid="table-pick">
            {groups.map(([g, ts]) => (
              <optgroup key={g} label={g}>
                {ts.map((t) => (
                  <option key={`${t.source}:${t.id}`} value={`${t.source}:${t.id}`}>
                    {t.title}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <div className="oracle-row">
            <button onClick={() => void read()} data-testid="table-read">
              Read
            </button>
            <button onClick={() => void roll()} disabled={busy} data-testid="table-roll">
              Roll
            </button>
          </div>
        </div>
      )}
      {reading && (
        <FloatingDialog title={reading.title} label={reading.title} className={`table-dialog${reading.seasons ? ' wide' : ''}`} testId="table-dialog" onClose={() => setReading(null)}>
          <div className="table-dialog-body">
            <div className="muted small">
              {reading.group} · {reading.die.replace('%', '100')}
            </div>
            {reading.note && <p className="table-note">{reading.note}</p>}
            {reading.seasons ? (
              <SeasonRows seasons={reading.seasons} />
            ) : (
              <table className="random-table">
                <tbody>
                  {reading.rows.map((r) => (
                    <tr key={r.lo}>
                      <td className="rt-roll">{range(r.lo, r.hi)}</td>
                      <td>{plain(r.text)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div className="dialog-buttons">
            <button
              onClick={() => {
                void roll()
                setReading(null)
              }}
              data-testid="table-dialog-roll"
            >
              Roll on it
            </button>
            <button onClick={() => setReading(null)}>Close</button>
          </div>
        </FloatingDialog>
      )}
    </>
  )
}
