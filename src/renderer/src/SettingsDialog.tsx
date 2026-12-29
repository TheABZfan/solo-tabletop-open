import { useEffect, useState } from 'react'
import type { DiagonalRule } from '../../shared/geometry'
import { STAGE_SPEEDS, type StageSpeed } from '../../shared/stage'
import type { EffectsLevel } from './MapView'
import { Dialog } from './SheetParts'
import { audio } from './audio/engine'
import { THEMES, THEME_IDS, themeSource, type ThemeId } from '../../shared/themes'
import { CONSOLE_MAX, CONSOLE_MIN, NARRATION_SIZES, ZOOMS, ownTheme, setPrefs, showTheme, themeCampaign, usePrefs, useTheme } from './prefs'

export const KEYS: [string, string][] = [
  ['1 to 9', 'Go to a tab (1 is the Table)'],
  ['Space', "Continue the GM's narration"],
  ['E', 'End my turn'],
  ['R (hold)', 'Ruler'],
  ['F', 'Fit the whole map'],
  ['T', 'The next theme'],
  ['C', 'Hide or show the GM console'],
  ['Esc', 'Cancel a path, a target or a pop-up'],
  ['?', 'Show these keys'],
  ['Shift + click on a roll', 'Advantage (a critical hit for damage)'],
  ['Ctrl + click on a roll', 'Disadvantage'],
  ['Right-click the map', 'Look closely, go there, ask the GM about it']
]

const PACE: Record<StageSpeed, string> = { slow: 'Slow', normal: 'Normal', fast: 'Fast', click: 'Click to continue' }

/** A row of choices, one lit. */
function Choice<T extends string | number>(props: { value: T; options: readonly (readonly [T, string])[]; onPick: (v: T) => void; testId: string }): JSX.Element {
  return (
    <span className="seg" role="group" data-testid={props.testId}>
      {props.options.map(([v, label]) => (
        <button key={v} className={v === props.value ? 'active' : ''} aria-pressed={v === props.value} onClick={() => props.onPick(v)}>
          {label}
        </button>
      ))}
    </span>
  )
}

/** A small picture of a theme: the frame, a page, the trim and the headings. */
function Swatch({ id }: { id: ThemeId }): JSX.Element {
  const [frame, page, trim, ink] = THEMES[id].swatch
  return (
    <span className="theme-swatch" style={{ background: page }} aria-hidden="true">
      <i className="bar" style={{ background: frame, borderColor: trim }} />
      <i className="words" style={{ color: ink }}>
        <b />
        <b />
        <b />
      </i>
      <i className="side" style={{ background: frame, borderColor: trim }} />
    </span>
  )
}

function LookPage(): JSX.Element {
  const p = usePrefs()
  const now = useTheme()
  const from = themeSource(p, themeCampaign(), new Date())
  return (
    <>
      <h3>Theme</h3>
      <div className="theme-tiles" role="group" aria-label="Theme" data-testid="set-theme">
        {THEME_IDS.map((id) => (
          <button key={id} className={id === now.id ? 'active' : ''} aria-pressed={id === now.id} onClick={() => showTheme(id)} title={THEMES[id].about} data-testid={`theme-${id}`}>
            <Swatch id={id} />
            {THEMES[id].name}
          </button>
        ))}
      </div>
      <p className="small set-hint">
        {from === 'evening' ? 'It is after sunset, so this changes the evening theme. ' : ''}
        {now.about} Maps, tokens, pictures and letters look the same in every theme.
      </p>
      <div className="set-row">
        <span>
          Use a theme for
          <small>One campaign can have a theme of its own</small>
        </span>
        <Choice
          value={p.campaignThemes[themeCampaign()] ? 'one' : 'all'}
          options={[
            ['all', 'Every campaign'],
            ['one', 'Only this one']
          ]}
          onPick={(v) => ownTheme(v === 'one')}
          testId="set-theme-for"
        />
      </div>
      <div className="set-row">
        <span>
          Letters
          <small>Plain letters are easier to read when small</small>
        </span>
        <Choice
          value={p.plainLetters ? 'plain' : 'storybook'}
          options={[
            ['storybook', 'Storybook'],
            ['plain', 'Plain']
          ]}
          onPick={(v) => setPrefs({ plainLetters: v === 'plain' })}
          testId="set-letters"
        />
      </div>
      <div className="set-row">
        <span>
          Dark pages after sunset
          <small>Changes to this theme in the evening, and back in the morning</small>
        </span>
        <select value={p.evening ?? 'off'} onChange={(e) => setPrefs({ evening: e.target.value === 'off' ? null : (e.target.value as ThemeId) })} aria-label="Theme after sunset" data-testid="set-evening">
          <option value="off">Off</option>
          {THEME_IDS.filter((id) => THEMES[id].darkPages || id === p.evening).map((id) => (
            <option key={id} value={id}>
              {THEMES[id].name}
            </option>
          ))}
        </select>
      </div>
    </>
  )
}

/** What the GM calls the player. */
function PlayerName(): JSX.Element {
  const [name, setName] = useState('')
  useEffect(() => void window.tabletop.settings.get().then((s) => setName(s.playerName)), [])
  return (
    <div className="set-row">
      <span>
        Your name
        <small>What the GM calls you. It is used from the next time you open a campaign</small>
      </span>
      <input value={name} maxLength={40} placeholder="Player" onChange={(e) => setName(e.target.value)} onBlur={() => void window.tabletop.settings.setPlayerName(name).then((s) => setName(s.playerName))} aria-label="Your name" data-testid="set-player-name" />
    </div>
  )
}

const PAGES = [
  ['look', 'Look'],
  ['text', 'Text size'],
  ['table', 'The table'],
  ['alerts', 'Sounds and alerts'],
  ['keys', 'Keys']
] as const
export type SettingsPage = (typeof PAGES)[number][0]

/** The player's settings for this PC. Everything takes effect at once. */
export function SettingsDialog(props: {
  page: SettingsPage
  onPage: (p: SettingsPage) => void
  onClose: () => void
  speed: StageSpeed
  onSpeed: (s: StageSpeed) => void
  effects: EffectsLevel
  onEffects: (e: EffectsLevel) => void
  animate: boolean
  onAnimate: (on: boolean) => void
  diagonals: DiagonalRule
  /** Open the dice workshop. */
  onDice: () => void
}): JSX.Element {
  const p = usePrefs()
  return (
    <Dialog title="Settings" onClose={props.onClose} testId="settings-dialog" wide>
      <div className="settings">
        <nav className="settings-nav" role="tablist" aria-label="Settings">
          {PAGES.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={id === props.page} className={id === props.page ? 'active' : ''} onClick={() => props.onPage(id)} data-testid={`settings-${id}`}>
              {label}
            </button>
          ))}
        </nav>
        {props.page === 'look' && (
          <section>
            <LookPage />
          </section>
        )}
        {props.page === 'text' && (
          <section>
            <h3>Text size</h3>
            <div className="set-row">
              <span>Everything</span>
              <Choice value={p.zoom} options={ZOOMS} onPick={(zoom) => setPrefs({ zoom })} testId="set-zoom" />
            </div>
            <div className="set-row">
              <span>Narration</span>
              <Choice value={p.narration} options={NARRATION_SIZES} onPick={(narration) => setPrefs({ narration })} testId="set-narration" />
            </div>
            <div className="set-row">
              <span>GM console</span>
              <span className="set-step">
                <button onClick={() => setPrefs({ console: p.console - 1 })} disabled={p.console <= CONSOLE_MIN} aria-label="Smaller" data-testid="console-smaller">
                  −
                </button>
                <b data-testid="console-size">{p.console}</b>
                <button onClick={() => setPrefs({ console: p.console + 1 })} disabled={p.console >= CONSOLE_MAX} aria-label="Bigger" data-testid="console-bigger">
                  +
                </button>
              </span>
            </div>
          </section>
        )}
        {props.page === 'table' && (
          <section>
            <h3>The table</h3>
            <PlayerName />
            <div className="set-row">
              <span>GM pace</span>
              <Choice value={props.speed} options={STAGE_SPEEDS.map((s) => [s, PACE[s]] as const)} onPick={props.onSpeed} testId="set-pace" />
            </div>
            <div className="set-row">
              <span>Effects</span>
              <Choice
                value={props.effects}
                options={[
                  ['full', 'Full'],
                  ['gentle', 'Gentle'],
                  ['off', 'Off']
                ]}
                onPick={props.onEffects}
                testId="set-effects"
              />
            </div>
            <div className="set-row">
              <span>Diagonal steps</span>
              <Choice
                value={props.diagonals}
                options={[
                  ['5', '5 ft each'],
                  ['5-10-5', '5, 10, 5']
                ]}
                onPick={(d) => void window.tabletop.table.setDiagonals(d)}
                testId="set-diagonals"
              />
            </div>
            <label className="set-check">
              <input type="checkbox" checked={props.animate} onChange={(e) => props.onAnimate(e.target.checked)} /> 3D dice tumble across the table
            </label>
            <div className="set-row">
              <span>
                Your dice
                <small>Colours, materials, patterns and sounds</small>
              </span>
              <button onClick={props.onDice} data-testid="set-dice">
                Dice workshop
              </button>
            </div>
            <label className="set-check">
              <input type="checkbox" checked={p.raised} onChange={(e) => setPrefs({ raised: e.target.checked })} data-testid="set-raised" /> Raised walls, roofs, light and weather on battlemaps (off: the flat map)
            </label>
            <label className="set-check">
              <input type="checkbox" checked={p.moving} onChange={(e) => setPrefs({ moving: e.target.checked })} data-testid="set-moving" /> Pictures of places move (rain, snow, fires, lamps)
            </label>
          </section>
        )}
        {props.page === 'alerts' && (
          <section>
            <h3>When the GM has finished and it's my turn</h3>
            <p className="muted small">Only when I'm looking at something else. Never while the app is in front.</p>
            <label className="set-check">
              <input
                type="checkbox"
                checked={p.chime}
                onChange={(e) => {
                  setPrefs({ chime: e.target.checked })
                  if (e.target.checked) audio.playNamed('heal-chime', 0.6)
                }}
                data-testid="set-chime"
              />{' '}
              Play a chime
            </label>
            <label className="set-check">
              <input type="checkbox" checked={p.flash} onChange={(e) => setPrefs({ flash: e.target.checked })} data-testid="set-flash" /> Flash the app on the taskbar
            </label>
            <p className="small set-hint">Volumes, music and the narrator are under the sound button at the top of the window.</p>
          </section>
        )}
        {props.page === 'keys' && (
          <section>
            <h3>Keys</h3>
            <p className="muted small">They work anywhere except while typing.</p>
            <dl className="keys" data-testid="keys-list">
              {KEYS.map(([k, what]) => (
                <div key={k}>
                  <dt>
                    <kbd>{k}</kbd>
                  </dt>
                  <dd>{what}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>
    </Dialog>
  )
}
