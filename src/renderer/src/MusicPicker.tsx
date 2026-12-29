import { LoopIcon, NextIcon, ShuffleIcon } from './Icons'
import { useEffect, useMemo, useState } from 'react'
import { MUSIC_SETS, musicSetOf, musicTracksOf, type AudioView } from '../../shared/audio'
import { recordedSetOf, type RecordedSet } from '../../shared/recordedMusic'

type Own = { ref: string; label: string; group: 'saved' | 'file' }
type Track = { ref: string; label: string; about?: string }

const SAVED = '__saved'
const FILES = '__files'
/** The app's original music, listed apart from the recorded sets of the same names. */
const OLD = 'original:'

const setLabel = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1)

/** Which list a playing track belongs to: a recorded set, an original one, the campaign's saved music, or the player's files. */
function groupOf(ref: string | undefined, own: Own[]): string | null {
  if (!ref) return null
  const recorded = recordedSetOf(ref)
  if (recorded) return recorded
  const set = musicSetOf(ref)
  if (set) return OLD + set
  if (ref.startsWith('file:')) return FILES
  return own.some((o) => o.ref === ref) ? SAVED : null
}

function tracksIn(group: string, own: Own[], recorded: RecordedSet[]): Track[] {
  if (group.startsWith(OLD)) return musicTracksOf(group.slice(OLD.length))
  if (group === SAVED) return own.filter((o) => o.group === 'saved')
  if (group === FILES) return own.filter((o) => o.group === 'file')
  return recorded.find((s) => s.name === group)?.tracks ?? []
}

/** Next or previous track in the set that's playing now (used by the top-bar skip button too). */
export async function skipMusic(now: AudioView, dir: 1 | -1, own: Own[] = []): Promise<void> {
  const group = groupOf(now.music?.ref, own)
  if (!group) return
  const tracks = tracksIn(group, own, (await window.tabletop.audio.recordedMusic()) ?? [])
  await window.tabletop.table.stepMusic(
    tracks.map((t) => t.ref),
    dir
  )
}

/** The player's own music picker in the Sound panel: choose a set, click a track, step through, stop, keep my pick. */
export function MusicPicker({ now }: { now: AudioView }): JSX.Element {
  const [own, setOwn] = useState<Own[]>([])
  const playingGroup = groupOf(now.music?.ref, own)
  // null: not on this PC, so the original music is the list.
  const [recorded, setRecorded] = useState<RecordedSet[] | null>(null)
  const [showOld, setShowOld] = useState(false)
  const [group, setGroup] = useState<string>(playingGroup ?? `${OLD}${MUSIC_SETS[0]?.name ?? 'tavern'}`)
  const [error, setError] = useState<string | null>(null)
  // Show the tick at once; the saved value catches up through the table update.
  const [held, setHeld] = useState(!!now.musicHeld)
  useEffect(() => setHeld(!!now.musicHeld), [now.musicHeld])

  useEffect(() => {
    void window.tabletop.table.ownMusic().then(setOwn)
    void window.tabletop.settings.get().then((s) => setShowOld(s.originalMusic))
    void window.tabletop.audio.recordedMusic().then((sets) => {
      setRecorded(sets)
      if (sets?.length && !playingGroup) setGroup(sets[0].name)
    })
  }, [])
  // Follow the music when the GM (or the player) moves it to another set.
  useEffect(() => {
    if (playingGroup) setGroup(playingGroup)
  }, [playingGroup])

  const tracks = useMemo(() => tracksIn(group, own, recorded ?? []), [group, own, recorded])
  const current = now.music?.ref ?? null

  const choose = async (ref: string | null): Promise<void> => {
    const r = await window.tabletop.table.playMusic(ref)
    setError(r.ok ? null : (r.error ?? 'That music could not be played.'))
  }
  const step = async (dir: 1 | -1): Promise<void> => {
    const r = await window.tabletop.table.stepMusic(
      tracks.map((t) => t.ref),
      dir
    )
    setError(r.ok ? null : (r.error ?? 'That music could not be played.'))
  }
  // The original music and the player's own files have no end to go on from: they always loop.
  const endless = !!current && !recordedSetOf(current)
  const loop = !!now.musicLoop
  const shuffle = !now.musicInOrder
  const hasSaved = own.some((o) => o.group === 'saved')
  const hasFiles = own.some((o) => o.group === 'file')
  const old = !recorded || showOld || group.startsWith(OLD)
  const use = (group.startsWith(OLD) ? MUSIC_SETS.find((s) => OLD + s.name === group) : recorded?.find((s) => s.name === group))?.use

  return (
    <div className="music-picker" data-testid="music-picker">
      <h4>Music</h4>
      <div className="music-head">
        <select value={group} onChange={(e) => setGroup(e.target.value)} data-testid="music-set" aria-label="Music set">
          {recorded && (
            <optgroup label="Real instruments">
              {recorded.map((s) => (
                <option key={s.name} value={s.name}>
                  {setLabel(s.name)}
                </option>
              ))}
            </optgroup>
          )}
          {old && (
            <optgroup label={recorded ? 'Original music' : 'Built in'}>
              {MUSIC_SETS.map((s) => (
                <option key={s.name} value={OLD + s.name}>
                  {setLabel(s.name)}
                  {recorded ? ' (original)' : ''}
                </option>
              ))}
            </optgroup>
          )}
          {(hasSaved || hasFiles) && (
            <optgroup label="Yours">
              {hasSaved && <option value={SAVED}>Saved in this campaign</option>}
              {hasFiles && <option value={FILES}>Your audio folder</option>}
            </optgroup>
          )}
        </select>
        <div className="music-transport">
          <button onClick={() => void step(-1)} title="Previous track" aria-label="Previous track" data-testid="music-prev" disabled={!tracks.length}>
            ⏮
          </button>
          <button onClick={() => void choose(null)} title="Fade the music out" aria-label="Stop music" data-testid="music-stop" disabled={!current}>
            ⏹
          </button>
          <button onClick={() => void step(1)} title="Next track" aria-label="Next track" data-testid="music-next" disabled={!tracks.length}>
            <NextIcon />
          </button>
        </div>
      </div>
      <div className="music-modes">
        <button
          className={loop || endless ? 'on' : ''}
          aria-pressed={loop || endless}
          disabled={endless}
          onClick={() => void window.tabletop.table.musicMode(!loop, shuffle)}
          title={endless ? 'This track always loops' : loop ? 'Loop is on: this track plays again when it ends' : 'Play this track again when it ends'}
          data-testid="music-loop"
        >
          <LoopIcon /> Loop
        </button>
        <button
          className={shuffle ? 'on' : ''}
          aria-pressed={shuffle}
          onClick={() => void window.tabletop.table.musicMode(loop, !shuffle)}
          title={shuffle ? 'Shuffle is on: the next track is a random one from this set' : 'Shuffle is off: tracks play in the order of the list'}
          data-testid="music-shuffle"
        >
          <ShuffleIcon /> Shuffle
        </button>
      </div>
      {use && <div className="music-use">For {use}</div>}
      <ol className="music-tracks" data-testid="music-tracks">
        {tracks.map((t) => (
          <li key={t.ref}>
            <button
              className={t.ref === current ? 'on' : ''}
              onClick={() => void choose(t.ref)}
              title={t.about ?? t.ref}
              data-testid="music-track"
              data-ref={t.ref}
              aria-current={t.ref === current ? 'true' : undefined}
            >
              <span className="music-note">{t.ref === current ? '♪' : ''}</span>
              {t.label}
            </button>
          </li>
        ))}
        {!tracks.length && <li className="muted small">Nothing here yet.</li>}
      </ol>
      {error && (
        <p className="music-error small" data-testid="music-error">
          {error}
        </p>
      )}
      {recorded && (
        <label className="sound-check" title="Adds the app's first music to the list above. The GM only plays the new music.">
          <input
            type="checkbox"
            checked={showOld}
            onChange={(e) => {
              const on = e.target.checked
              setShowOld(on)
              if (!on && group.startsWith(OLD) && playingGroup !== group) setGroup(recorded[0].name)
              void window.tabletop.settings.showOriginalMusic(on)
            }}
            data-testid="music-original"
          />{' '}
          Show the original music too
        </label>
      )}
      <label className="sound-check" title="While this is ticked, the GM leaves the music to you">
        <input
          type="checkbox"
          checked={held}
          onChange={(e) => {
            setHeld(e.target.checked)
            void window.tabletop.table.holdMusic(e.target.checked)
          }}
          data-testid="music-hold"
        />{' '}
        Keep my pick (the GM won't change the music)
      </label>
    </div>
  )
}
