import { useEffect, useRef, useState } from 'react'
import type { CampaignsView } from '../../shared/campaigns'
import { CAMPAIGN_OPTIONS } from '../../shared/campaigns'
import { HOUSE_RULES } from '../../shared/houseRules'
import {
  LATER_STEPS,
  LIMITS,
  MIX,
  MIX_START,
  STEPS,
  TEXT_MAX,
  answerLines,
  asksWhere,
  choicesFor,
  limitChoices,
  moveMix,
  questionsFor,
  type Answers,
  type Limit,
  type Question,
  type SessionZeroView,
  type Step
} from '../../shared/sessionZero'
import { Dialog } from './SheetParts'
import { CampaignOptions } from './CampaignsDialog'
import { HouseRulesTab } from './HouseRulesTab'
import './sessionZero.css'

const LIMIT_WORDS: Record<Limit, string> = { fine: 'Fine', off: 'Off screen', never: 'Never' }
/** How long after the last change a half-filled form is saved. */
const KEEP_MS = 800

/** The house rules and options that are on, in words, for the check page. */
async function rulesOn(): Promise<string> {
  const [h, o] = await Promise.all([window.tabletop.houseRules.get(), window.tabletop.options.get()])
  return [
    ...HOUSE_RULES.filter((r) => h.rules[r.key]).map((r) => {
      const c = r.choices?.find((x) => x.key === h.rules[r.key])
      return c ? `${r.label} (${c.label})` : r.label
    }),
    ...h.own.filter((r) => r.on).map((r) => `“${r.text}”`),
    ...CAMPAIGN_OPTIONS.filter((x) => o[x.key]).map((x) => x.label)
  ].join(', ')
}

/**
 * The session zero form. A new campaign opens with it; sent, the GM starts with the answers. `later`: the answers that
 * hold for the whole campaign, opened again from the Campaigns window to change them.
 */
export function SessionZeroDialog(props: { later: boolean; onClose: (message?: string) => void }): JSX.Element | null {
  const { later } = props
  const [v, setV] = useState<SessionZeroView | null>(null)
  const [a, setA] = useState<Answers>({ pick: {}, text: {} })
  const [at, setAt] = useState<Step>('you')
  const [seen, setSeen] = useState<Set<Step>>(new Set())
  const [campaigns, setCampaigns] = useState<CampaignsView | null>(null)
  const [rules, setRules] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const page = useRef<HTMLDivElement>(null)
  const unsaved = useRef<{ timer: ReturnType<typeof setTimeout>; answers: Answers } | null>(null)

  useEffect(() => {
    void window.tabletop.sessionZero.get().then((x) => {
      if (!x) return props.onClose()
      setV(x)
      setA(x.answers)
    })
    if (!later) void window.tabletop.campaigns.view().then(setCampaigns)
    // Taken off the screen some other way (another campaign opens): nothing more is saved from here.
    return () => {
      if (unsaved.current) clearTimeout(unsaved.current.timer)
    }
  }, [])

  const steps = later ? STEPS.filter((s) => LATER_STEPS.includes(s.key)) : STEPS
  const index = steps.findIndex((s) => s.key === at)

  const drop = (): void => {
    if (unsaved.current) clearTimeout(unsaved.current.timer)
    unsaved.current = null
  }
  const change = (next: Answers): void => {
    setA(next)
    if (later) return
    drop()
    unsaved.current = {
      answers: next,
      timer: setTimeout(() => {
        unsaved.current = null
        void window.tabletop.sessionZero.keep(next, false)
      }, KEEP_MS)
    }
  }
  const go = (to: Step): void => {
    setSeen((s) => new Set(s).add(at))
    setAt(to)
    setError(null)
    // Looking at the limits settles them: whatever is left alone is as the page says.
    if (to === 'limits' && !a.limits) change({ ...a, limits: Object.fromEntries(LIMITS.map((l) => [l.key, l.start])) })
    if (to === 'check') void rulesOn().then(setRules)
    page.current?.scrollTo(0, 0)
  }
  const close = (): void => {
    if (busy) return
    drop()
    if (!later) void window.tabletop.sessionZero.keep(a, true)
    props.onClose()
  }
  const finish = (talk: boolean): void => {
    if (busy) return
    drop()
    setBusy(true)
    setError(null)
    const done = later ? window.tabletop.sessionZero.change(a).then((r) => ({ ...r, gm: null })) : window.tabletop.sessionZero.send(a, talk)
    void done
      .then((r) => {
        if (!r.ok) return setError(r.error ?? 'That didn’t work.')
        props.onClose(
          later
            ? 'Saved. The GM is told what changed with your next message.'
            : r.gm === 'off'
              ? 'Your answers are saved, but the GM console isn’t running. Start it, then tell the GM to read session-zero.md.'
              : r.gm === 'waiting'
                ? 'The GM gets this as soon as it is free.'
                : 'The GM is getting ready. Session zero goes on in the GM console.'
        )
      })
      .catch(() => setError('That didn’t work. Try again.'))
      .finally(() => setBusy(false))
  }

  if (!v) return null
  const { family, linked } = v
  const questions = questionsFor(family)

  const pick = (q: Question, key: string): void => {
    const was = a.pick[q.key] ?? []
    const now = q.many ? (was.includes(key) ? was.filter((k) => k !== key) : [...was, key]) : was.includes(key) ? [] : [key]
    const { [q.key]: _gone, ...rest } = a.pick
    change({ ...a, pick: now.length ? { ...rest, [q.key]: now } : rest })
  }
  const own = (q: Question): JSX.Element => {
    const field = {
      value: a.text[q.key] ?? '',
      maxLength: TEXT_MAX,
      placeholder: q.placeholder ?? 'Or in your own words…',
      'aria-label': `${q.ask} In your own words`,
      onChange: (e: { target: { value: string } }) => change({ ...a, text: { ...a.text, [q.key]: e.target.value } }),
      'data-testid': `sz-text-${q.key}`
    }
    return q.long ? <textarea rows={3} {...field} /> : <input type="text" {...field} />
  }
  const ask = (key: string, opts: { skip?: string[]; noText?: boolean } = {}): JSX.Element | null => {
    const q = questions.find((x) => x.key === key)
    if (!q) return null
    const title = key === 'xp' ? `How well do you know ${v.system}?` : q.ask
    return (
      <section key={key} role="group" aria-label={title}>
        <h3>
          {title} {q.many && <small>Pick as many as you like.</small>}
        </h3>
        <div className={q.key === 'tone' ? 'sz-chips' : 'sz-cards'}>
          {choicesFor(q, family)
            .filter((c) => !opts.skip?.includes(c.key))
            .map((c) => {
              const on = !!a.pick[key]?.includes(c.key)
              return (
                <button key={c.key} className={on ? 'on' : ''} aria-pressed={on} onClick={() => pick(q, c.key)} data-testid={`sz-${key}-${c.key}`}>
                  <b>{c.label}</b>
                  {c.help && <span>{c.help}</span>}
                </button>
              )
            })}
        </div>
        {!opts.noText && own(q)}
      </section>
    )
  }
  const worldPicker = (
    <div className="sz-chips" role="group" aria-label="Your worlds">
      {v.worlds.map((w) => (
        <button key={w} className={a.world === w ? 'on' : ''} aria-pressed={a.world === w} onClick={() => change({ ...a, world: w })} data-testid="sz-world">
          <b>{w}</b>
        </button>
      ))}
    </div>
  )

  const worldPage = (): JSX.Element => {
    const ok = a.pick.worldok?.[0]
    const noWorlds = v.worlds.length ? [] : ['have']
    return linked ? (
      <>
        <h2>You’ll be playing in {linked}</h2>
        <p>You chose this world when you made the campaign. The GM reads its lore before you start.</p>
        {ask('worldok', { noText: true, skip: v.worlds.some((w) => w !== linked) ? [] : ['other'] })}
        {ok === 'other' && worldPicker}
        {ok === 'none' && ask('world', { skip: ['have'] })}
        {asksWhere(a, linked) && ask('where')}
      </>
    ) : (
      <>
        <h2>The world</h2>
        <p>No world was chosen for this campaign.</p>
        {ask('world', { skip: noWorlds })}
        {a.pick.world?.[0] === 'have' && worldPicker}
        {asksWhere(a, null) && ask('where')}
      </>
    )
  }

  const mix = a.mix ?? MIX_START
  const mixPage = (
    <>
      <h2>The mix</h2>
      <p>Drag to say what you want most of. The four always share 100%, so raising one lowers the others.</p>
      <div className="sz-mixbar" aria-hidden="true">
        {MIX.map((m, i) => (
          <span key={m} className={`m${i}`} style={{ width: `${mix[i]}%` }}>
            {mix[i] > 13 && m}
          </span>
        ))}
      </div>
      <div className="sz-mix">
        {MIX.map((m, i) => (
          <label key={m}>
            <span>{m}</span>
            <input type="range" min={0} max={100} value={mix[i]} onChange={(e) => change({ ...a, mix: moveMix(mix, i, Number(e.target.value)) })} data-testid={`sz-mix-${i}`} />
            <b>{mix[i]}%</b>
          </label>
        ))}
      </div>
      {ask('fights')}
      {ask('danger')}
    </>
  )

  const limitsPage = (
    <>
      <h2>Limits</h2>
      <p>
        Mark anything you don’t want. <b>Off screen</b> means it can exist in the world but is never shown. <b>Never</b> means it isn’t in the game at all.
        Whatever you leave on Fine is allowed.
      </p>
      <div className="sz-limits">
        {LIMITS.map((l) => (
          <div key={l.key} className="sz-limit" role="group" aria-label={l.label} data-testid={`sz-limit-${l.key}`}>
            <span>{l.label}</span>
            <span className="seg">
              {limitChoices(l.start).map((x) => {
                const on = (a.limits?.[l.key] ?? l.start) === x
                return (
                  <button key={x} className={on ? 'active' : ''} aria-pressed={on} onClick={() => change({ ...a, limits: { ...a.limits, [l.key]: x } })}>
                    {LIMIT_WORDS[x]}
                  </button>
                )
              })}
            </span>
          </div>
        ))}
      </div>
      <h3>Anything else?</h3>
      <textarea
        rows={2}
        maxLength={TEXT_MAX}
        value={a.limitsText ?? ''}
        placeholder="Anything not on the list, or a note about one that is…"
        aria-label="Other limits"
        onChange={(e) => change({ ...a, limitsText: e.target.value })}
        data-testid="sz-limits-text"
      />
    </>
  )

  const lines = answerLines(a, family, linked)
  const checkPage = (
    <>
      <h2>Check and send</h2>
      <p>This goes to the GM, who picks up from here in the chat.</p>
      <div className="sz-sum" data-testid="sz-summary">
        {[...lines.filter((l) => l.step !== 'limits'), { label: 'House rules', value: rules || 'None', step: 'rules' as Step }, ...lines.filter((l) => l.step === 'limits')].map((l) => (
          <div key={l.label}>
            <b>{l.label}</b>
            <span className={l.value ? '' : 'unanswered'}>{l.value || 'The GM will ask in the chat'}</span>
            <button className="link-btn" onClick={() => go(l.step)} aria-label={`Change ${l.label}`}>
              Change
            </button>
          </div>
        ))}
      </div>
    </>
  )

  const pages: Record<Step, () => JSX.Element> = {
    you: () => (
      <>
        <h2>You at the table</h2>
        <p>
          {later
            ? 'What you chose at session zero. The GM keeps to it for the whole campaign, and is told what you change.'
            : 'A few questions so the GM knows who it is running for. Skip any you like: the GM asks about those in the chat.'}
        </p>
        {v.remembered && <p className="sz-note">Your experience, rules help and limits are filled in from last time. Check they still fit.</p>}
        {ask('xp')}
        {ask('help')}
        {ask('pace')}
      </>
    ),
    world: worldPage,
    tone: () => (
      <>
        <h2>Tone</h2>
        {ask('tone')}
      </>
    ),
    mix: () => mixPage,
    story: () => (
      <>
        <h2>The story</h2>
        {ask('length')}
        {ask('shape')}
        {!later && ask('company')}
      </>
    ),
    character: () => (
      <>
        <h2>Your character</h2>
        {ask('idea')}
        {ask('guide')}
        {ask('level')}
      </>
    ),
    rules: () => (
      <>
        <h2>House rules</h2>
        <p>All off unless you tick them. They are saved as you go, and you can change them later in the Campaigns window.</p>
        {ask('variants')}
        {family === 'pf2e' && <h3>House rules</h3>}
        {campaigns && <HouseRulesTab name={v.campaign} others={campaigns.campaigns.filter((c) => c.dir !== campaigns.current && !c.damaged)} />}
        {family !== 'pf2e' && <CampaignOptions title="Extra parts of the game" />}
      </>
    ),
    limits: () => limitsPage,
    check: () => checkPage
  }

  const answered = (s: Step): boolean =>
    s === 'rules' ? seen.has('rules') : lines.some((l) => l.step === s && l.value)
  return (
    <Dialog title={later ? `Session zero answers: ${v.campaign}` : `Session zero: ${v.campaign}`} onClose={close} testId="session-zero" wide>
      <div className="sz">
        <nav className="sz-rail" aria-label="Pages">
          {steps.map((s) => (
            <button key={s.key} className={s.key === at ? 'active' : ''} aria-current={s.key === at ? 'step' : undefined} onClick={() => go(s.key)} data-testid={`sz-step-${s.key}`}>
              <i aria-hidden="true">{s.key !== 'check' && answered(s.key) ? '✓' : '·'}</i>
              {s.label}
            </button>
          ))}
        </nav>
        <div className="sz-page" ref={page}>
          {pages[at]()}
        </div>
        <div className="sz-foot">
          {!later && (
            <button disabled={busy} onClick={() => finish(true)} data-testid="sz-talk">
              Skip the form, just talk
            </button>
          )}
          <span className={`sz-grow${error ? ' error' : ''}`} role={error ? 'alert' : undefined}>
            {error ?? (later ? '' : 'Your answers are kept if you close this.')}
          </span>
          {index > 0 && (
            <button onClick={() => go(steps[index - 1].key)} data-testid="sz-back">
              Back
            </button>
          )}
          {later ? (
            <>
              {index < steps.length - 1 && (
                <button onClick={() => go(steps[index + 1].key)} data-testid="sz-next">
                  Next
                </button>
              )}
              <button className="primary" disabled={busy} onClick={() => finish(false)} data-testid="sz-save">
                Save changes
              </button>
            </>
          ) : at === 'check' ? (
            <button className="primary" disabled={busy} onClick={() => finish(false)} data-testid="sz-send">
              {busy ? 'Sending…' : 'Send to the GM'}
            </button>
          ) : (
            <button className="primary" onClick={() => go(steps[index + 1].key)} data-testid="sz-next">
              Next
            </button>
          )}
        </div>
      </div>
    </Dialog>
  )
}
