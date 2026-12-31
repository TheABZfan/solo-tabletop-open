import { VoiceIcon, WornIcon } from './Icons'
import { useEffect, useRef, useState } from 'react'
import { NARRATOR_SPEED_MAX, NARRATOR_SPEED_MIN } from '../../shared/narrator'
import {
  pronunciationSample,
  wordToFix,
  wordTokens,
  type LexiconEntry,
  type Pronunciation,
  type PronunciationsView
} from '../../shared/pronunciations'
import { heteronymReadings, occurrenceAt, type LookalikeChoice } from '../../shared/heteronyms'
import { narratorPlayer, speakLine, useNarratorPrefs, useNarratorStatus } from './audio/narrator'
import { openExplanation } from './ExplainPopup'
import { markTired } from './TiredPhrases'
import './narrator.css'

const TEST_LINE = 'The lanterns gutter in the cold wind. Somewhere beyond the hill, a bell tolls three times, and then the road falls silent.'

/** Top bar: one click mutes or unmutes the narrator (shown when the narrator is on for this campaign). */
export function NarratorMute({ campaignDir }: { campaignDir?: string }): JSX.Element | null {
  const status = useNarratorStatus(campaignDir)
  const prefs = useNarratorPrefs()
  if (!status?.on) return null
  return (
    <button
      className={`narrator-mute ${prefs.muted ? 'on' : ''}`}
      onClick={() => narratorPlayer.setPrefs({ muted: !prefs.muted })}
      title={prefs.muted ? 'The narrator is muted: click to hear narration again' : 'Mute the narrator (music and sounds keep playing)'}
      aria-pressed={prefs.muted}
      data-testid="narrator-mute"
    >
      <VoiceIcon off={prefs.muted} /> {prefs.muted ? 'Narrator off' : 'Narrator'}
    </button>
  )
}

function stateText(s: ReturnType<typeof useNarratorStatus>): string {
  if (!s) return ''
  switch (s.state) {
    case 'downloading':
      return `Downloading the voice (first time only, about 330 MB)… ${s.progress ?? 0}%`
    case 'loading':
      return 'Getting the voice ready…'
    case 'ready':
      return 'Ready.'
    case 'error':
      return `The voice couldn't start: ${s.error ?? 'unknown problem'}`
    default:
      return s.on ? 'The voice loads with the first line.' : ''
  }
}

/** The Narrator section of the Sound panel: on/off for this campaign, volume, speed and a test. */
export function NarratorSettings({ campaignDir }: { campaignDir?: string }): JSX.Element {
  const status = useNarratorStatus(campaignDir)
  const prefs = useNarratorPrefs()
  const [problem, setProblem] = useState<string | null>(null)
  const [testing, setTesting] = useState(false)
  const toggle = async (on: boolean): Promise<void> => {
    setProblem(null)
    const r = await window.tabletop.narrator.setOn(on)
    if (!r.ok) setProblem(r.error ?? 'Could not change it.')
    if (!on) narratorPlayer.stop()
  }
  const test = (): void => {
    setTesting(true)
    const s = narratorPlayer.speak(TEST_LINE)
    void s.finished.then(() => setTesting(false))
  }
  return (
    <div className="narrator-settings" data-testid="narrator-settings">
      <h4>Narrator voice</h4>
      <label className="sound-check">
        <input type="checkbox" checked={!!status?.on} onChange={(e) => void toggle(e.target.checked)} data-testid="narrator-on" /> Read narration aloud in this
        campaign
      </label>
      <p className="muted small">
        One narrator reads the GM&apos;s narration and everyone&apos;s lines (not out-of-character notes, dice or descriptions). Runs on this
        computer.
      </p>
      {status?.on && (
        <>
          <label className="sound-row">
            <span>Volume</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(prefs.volume * 100)}
              onChange={(e) => narratorPlayer.setPrefs({ volume: Number(e.target.value) / 100 })}
              data-testid="narrator-volume"
            />
            <span className="num">{Math.round(prefs.volume * 100)}</span>
          </label>
          <label className="sound-row">
            <span>Speed</span>
            <input
              type="range"
              min={NARRATOR_SPEED_MIN * 100}
              max={NARRATOR_SPEED_MAX * 100}
              step={5}
              value={Math.round(prefs.speed * 100)}
              onChange={(e) => narratorPlayer.setPrefs({ speed: Number(e.target.value) / 100 })}
              data-testid="narrator-speed"
            />
            <span className="num">{prefs.speed.toFixed(2)}×</span>
          </label>
          <div className="narrator-buttons">
            <button onClick={testing ? () => narratorPlayer.stop() : test} data-testid="narrator-test">
              {testing ? 'Stop' : 'Test voice'}
            </button>
            {prefs.muted && <span className="muted small">Muted from the top bar.</span>}
          </div>
          <p className="muted small" data-testid="narrator-state">
            {stateText(status)}
          </p>
        </>
      )}
      {/* Shown with the narrator off too: the player can get names ready before they switch it on. */}
      <Pronunciations />
      {problem && <p className="narrator-problem">{problem}</p>}
    </div>
  )
}

const EMPTY: Pronunciation = { word: '', say: '' }

/** Names the narrator should say differently: word, "say it like", hear it, change or delete, add. */
function Pronunciations(): JSX.Element {
  const [view, setView] = useState<PronunciationsView>({ entries: [], hasWorld: false })
  const [edit, setEdit] = useState<(Pronunciation & { world: boolean; was?: string }) | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  useEffect(() => {
    void window.tabletop.narrator.pronunciations().then(setView)
  }, [])
  const hear = (p: Pronunciation): void => void narratorPlayer.speak(pronunciationSample(p))
  const save = async (): Promise<void> => {
    if (!edit) return
    setProblem(null)
    const p: Pronunciation = { word: edit.word.trim(), say: edit.say.trim(), ...(edit.ipa?.trim() ? { ipa: edit.ipa.trim() } : {}) }
    // Renaming the word: the old entry goes.
    if (edit.was && edit.was.toLowerCase() !== p.word.toLowerCase()) await window.tabletop.narrator.deletePronunciation(edit.was, edit.world)
    const r = await window.tabletop.narrator.setPronunciation(p, edit.world)
    setView(r.view)
    if (r.ok) setEdit(null)
    else setProblem(r.error ?? 'Could not save it.')
  }
  const remove = async (e: LexiconEntry): Promise<void> => {
    const r = await window.tabletop.narrator.deletePronunciation(e.word, e.from === 'world')
    setView(r.view)
    if (!r.ok) setProblem(r.error ?? 'Could not delete it.')
  }
  return (
    <div className="pron" data-testid="pronunciations">
      <h4>Pronunciations</h4>
      <p className="muted small">How the narrator says names it gets wrong. Only the voice changes, never the text.</p>
      {view.entries.length > 0 && (
        <ul className="pron-list">
          {view.entries.map((e) => (
            <li key={`${e.from}:${e.word}`} data-testid="pron-entry">
              <span className="pron-word">{e.word}</span>
              <span className="pron-say">
                “{e.say}”{e.ipa && <span className="muted"> /{e.ipa}/</span>}
                {e.from === 'world' && <span className="pron-tag">world</span>}
              </span>
              <button title={`Hear “${e.word}”`} aria-label={`Hear ${e.word}`} onClick={() => hear(e)} data-testid="pron-hear">
                ▶
              </button>
              <button title="Change" aria-label={`Change ${e.word}`} onClick={() => setEdit({ ...e, world: e.from === 'world', was: e.word })}>
                ✎
              </button>
              <button title="Delete" aria-label={`Delete ${e.word}`} onClick={() => void remove(e)} data-testid="pron-delete">
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      {edit ? (
        <div className="pron-edit" data-testid="pron-edit">
          <label>
            <span>Word</span>
            <input value={edit.word} onChange={(e) => setEdit({ ...edit, word: e.target.value })} placeholder="Frieda" data-testid="pron-word" />
          </label>
          <label>
            <span>Say it like</span>
            <input value={edit.say} onChange={(e) => setEdit({ ...edit, say: e.target.value })} placeholder="Freeda" data-testid="pron-say" />
          </label>
          <label title="Optional exact sounds in IPA, used instead of the respelling (e.g. xɹˈɒk for a throaty Hrok)">
            <span>IPA (optional)</span>
            <input value={edit.ipa ?? ''} onChange={(e) => setEdit({ ...edit, ipa: e.target.value })} placeholder="" data-testid="pron-ipa" />
          </label>
          {view.hasWorld && (
            <label className="sound-check">
              <input type="checkbox" checked={edit.world} onChange={(e) => setEdit({ ...edit, world: e.target.checked })} /> For the whole world
            </label>
          )}
          <div className="narrator-buttons">
            <button onClick={() => edit.word.trim() && edit.say.trim() && hear(edit)} disabled={!edit.word.trim() || !edit.say.trim()}>
              ▶ Hear it
            </button>
            <button onClick={() => void save()} disabled={!edit.word.trim() || !edit.say.trim()} data-testid="pron-save">
              Save
            </button>
            <button onClick={() => setEdit(null)}>Cancel</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setEdit({ ...EMPTY, world: false })} data-testid="pron-add">
          + Add a name
        </button>
      )}
      {problem && <p className="narrator-problem">{problem}</p>}
    </div>
  )
}

// ---------------------------------------------------------------- fixing a word from the narration panel

interface FixTarget {
  word: string
  /** The line the word was clicked in (▶ reads it with the new spelling). */
  line: string
  /** Where the clicked word starts in the line (a look-alike word's sound is picked for that one time). */
  at: number
  x: number
  y: number
}

let showFix: ((t: FixTarget) => void) | null = null
let hideFix: (() => void) | null = null

/** Open the "how to say it" popover for a word the player clicked in a narration line. */
export function openPronunciationFix(clicked: string, line: string, x: number, y: number, at = 0): void {
  const word = wordToFix(clicked)
  if (word) showFix?.({ word, line, at, x, y })
}

/**
 * How long a single click waits before it counts (a second click inside it makes a double-click). Windows'
 * own double-click time is 500 ms by default; a slower second click still works, it just closes the
 * pronunciation box again before the explanation opens.
 */
export const DOUBLE_CLICK_MS = 320

let pendingFix: ReturnType<typeof setTimeout> | null = null

/**
 * A narration line's text with every word clickable: one click fixes how the narrator says it,
 * a double-click explains it (who, where, what) in a window of its own.
 */
export function NarrationWords({ text }: { text: string }): JSX.Element {
  let at = 0
  return (
    <>
      {wordTokens(text).map((t, i) => {
        const start = at
        at += t.s.length
        return t.word ? (
          <span
            key={i}
            className={heteronymReadings(wordToFix(t.s)) ? 'narr-word narr-lookalike' : 'narr-word'}
            title={
              heteronymReadings(wordToFix(t.s))
                ? 'A word with two sounds. Click: see which one the narrator uses here, or pick the other · Double-click: what is this?'
                : 'Click: how the narrator says it · Double-click: what is this?'
            }
            onMouseDown={(e) => {
              // No word-selection highlight on a double-click.
              if (e.detail > 1) e.preventDefault()
            }}
            onClick={(e) => {
              if (pendingFix) clearTimeout(pendingFix)
              pendingFix = null
              if (e.detail > 1) return
              // Words picked by dragging are for the tired list, not for the pronunciation box.
              if (!(window.getSelection()?.isCollapsed ?? true)) return
              const { clientX, clientY } = e
              pendingFix = setTimeout(() => {
                pendingFix = null
                openPronunciationFix(t.s, text, clientX, clientY, start)
              }, DOUBLE_CLICK_MS)
            }}
            onDoubleClick={(e) => {
              if (pendingFix) clearTimeout(pendingFix)
              pendingFix = null
              hideFix?.()
              window.getSelection()?.removeAllRanges()
              openExplanation({ word: t.s, line: text, at: start, x: e.clientX, y: e.clientY })
            }}
            data-testid="narration-word"
          >
            {t.s}
          </span>
        ) : (
          <span key={i}>{t.s}</span>
        )
      })}
    </>
  )
}

/** The popover itself (mounted once in the window). */
export function PronunciationFixHost(): JSX.Element | null {
  const [target, setTarget] = useState<FixTarget | null>(null)
  const [word, setWord] = useState('')
  const [say, setSay] = useState('')
  const [ipa, setIpa] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const [from, setFrom] = useState<LexiconEntry | null>(null)
  /** A look-alike word: how the narrator says it in this line now (undefined while asking). */
  const [now, setNow] = useState<LookalikeChoice | null | undefined>(undefined)
  const [done, setDone] = useState<string | null>(null)
  const status = useNarratorStatus(undefined)
  const prefs = useNarratorPrefs()
  const box = useRef<HTMLDivElement>(null)
  const sayInput = useRef<HTMLInputElement>(null)

  const lookNow = async (t: FixTarget): Promise<LookalikeChoice | null> => {
    const nth = occurrenceAt(t.line, t.word, t.at)
    const all = await window.tabletop.narrator.lookalikes(t.line)
    const mine = all.find((c) => c.word === t.word.toLowerCase() && c.nth === nth) ?? null
    setNow(mine)
    return mine
  }

  useEffect(() => {
    showFix = (t) => {
      setTarget(t)
      setWord(t.word)
      setSay('')
      setIpa('')
      setNote(null)
      setFrom(null)
      setNow(undefined)
      setDone(null)
      if (heteronymReadings(t.word)) void lookNow(t)
      // Prefill from the list (the campaign's entry, or the world's).
      void window.tabletop.narrator.pronunciations().then((v) => {
        const hit = v.entries.find((e) => e.word.toLowerCase() === t.word.toLowerCase())
        if (hit) {
          setFrom(hit)
          setSay(hit.say)
          setIpa(hit.ipa ?? '')
        }
      })
      setTimeout(() => sayInput.current?.focus(), 30)
    }
    hideFix = () => setTarget(null)
    return () => {
      showFix = null
      hideFix = null
    }
  }, [])

  useEffect(() => {
    if (!target) return
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setTarget(null)
    }
    const away = (e: MouseEvent): void => {
      if (box.current && !box.current.contains(e.target as Node)) setTarget(null)
    }
    window.addEventListener('keydown', key)
    window.addEventListener('mousedown', away)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('mousedown', away)
    }
  }, [target])

  if (!target) return null
  const entry = (): Pronunciation => ({ word: word.trim(), say: say.trim(), ...(ipa.trim() ? { ipa: ipa.trim() } : {}) })
  const ready = !!word.trim() && !!say.trim()
  const canHear = (): boolean => {
    if (!status?.downloaded) {
      setNote('The voice isn’t on this computer yet: switch the narrator on in the Sound panel to download it.')
      return false
    }
    if (prefs.muted) {
      setNote('The narrator is muted (top bar).')
      return false
    }
    setNote(null)
    return true
  }
  const hear = (): void => {
    if (canHear()) void speakLine(target.line, ready ? entry() : undefined)
  }
  // A look-alike word (lead: "led" or "leed"): pick its sound for this line only, and hear the line again.
  const readings = heteronymReadings(target.word)
  const pickSound = async (as: string): Promise<void> => {
    const nth = occurrenceAt(target.line, target.word, target.at)
    const r = await window.tabletop.narrator.lineSound(target.line, target.word, nth, as)
    if (!r.ok) {
      setNote(r.error ?? 'Could not change it.')
      return
    }
    const c = await lookNow(target)
    const said = c?.reading?.say ?? as
    if (canHear()) {
      setDone(`✓ Done. This line now says “${said}”. Playing it…`)
      void speakLine(target.line).then(() => setDone(`✓ This line now says “${said}”.`))
    } else setDone(`✓ Done. This line now says “${said}”.`)
  }
  const nowLine = (c: LookalikeChoice | null | undefined): string => {
    if (c === undefined) return 'Checking how the narrator says it here…'
    if (!c || c.from === 'list') return 'Your pronunciation list says how to say this word (below), in every line.'
    const sound = c.reading ? `“${c.reading.say}” (${c.reading.means})` : c.respelled ? `“${c.respelled}”` : null
    if (!sound) return 'The sentence doesn’t say which one is meant, so the voice says it its own way. Pick one to be sure:'
    const why = c.from === 'you' ? 'you picked it' : c.from === 'gm' ? 'the GM marked it' : 'worked out from the sentence'
    return `The narrator says ${sound} here: ${why}.`
  }
  const save = async (): Promise<void> => {
    const r = await window.tabletop.narrator.setPronunciation(entry())
    if (r.ok) setTarget(null)
    else setNote(r.error ?? 'Could not save it.')
  }
  const left = Math.max(8, Math.min(target.x - 20, window.innerWidth - 330))
  const tall = readings ? 400 : 260
  const top = target.y + tall > window.innerHeight ? Math.max(8, target.y - tall) : target.y + 14
  return (
    <div ref={box} className="pron-fix parchment" style={{ left, top }} role="dialog" aria-label="How the narrator says this" data-testid="pron-fix">
      <h4>How should the narrator say it?</h4>
      {readings && (
        <div className="pron-fix-lookalike" data-testid="pron-fix-lookalike">
          <p className="small" data-testid="pron-fix-now">{nowLine(now)}</p>
          <div className="narrator-buttons">
            {readings.map((r) => {
              const chosen = now?.reading?.say === r.say
              return (
                <button
                  key={r.say}
                  className={chosen ? 'pron-sound chosen' : 'pron-sound'}
                  aria-pressed={chosen}
                  onClick={() => void pickSound(r.say)}
                  title={chosen ? `The narrator says “${r.say}” here. Click to hear it again` : `Say it as “${r.say}” in this line, and hear it`}
                  data-testid="pron-fix-sound"
                >
                  {chosen ? '✓' : '▶'} “{r.say}” <span className="muted small">({r.means})</span>
                </button>
              )
            })}
          </div>
          {done && (
            <p className="pron-fix-done small" role="status" data-testid="pron-fix-done">
              {done}
            </p>
          )}
          <p className="muted small">Only this line changes. To spell it one way in every line, use the boxes below.</p>
        </div>
      )}
      <label>
        <span>Word</span>
        <input value={word} onChange={(e) => setWord(e.target.value)} data-testid="pron-fix-word" />
      </label>
      <label>
        <span>Say it like</span>
        <input
          ref={sayInput}
          value={say}
          onChange={(e) => setSay(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && ready) void save()
          }}
          placeholder={word}
          data-testid="pron-fix-say"
        />
      </label>
      <details className="pron-fix-ipa" open={!!ipa}>
        <summary>Exact sounds (IPA)</summary>
        <input value={ipa} onChange={(e) => setIpa(e.target.value)} placeholder="e.g. xɹˈɒk" data-testid="pron-fix-ipa" />
      </details>
      {from?.from === 'world' && <p className="muted small">The world says “{from.say}”; saving here changes it for this campaign only.</p>}
      <div className="narrator-buttons">
        <button onClick={hear} title="Hear the line with this spelling" data-testid="pron-fix-hear">
          ▶ Hear it
        </button>
        <button onClick={() => void save()} disabled={!ready} data-testid="pron-fix-save">
          Save
        </button>
        <button onClick={() => setTarget(null)}>Cancel</button>
      </div>
      <button
        className="pron-fix-tired"
        onClick={() => void markTired(target.word).then(setNote)}
        title="The GM uses this word too much: put it on the tired list"
        data-testid="pron-fix-tired"
      >
        <WornIcon /> Overused? Add to the tired list
      </button>
      {note && <p className="muted small">{note}</p>}
    </div>
  )
}
