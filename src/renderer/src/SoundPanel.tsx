import { useEffect, useRef, useState } from 'react'
import { musicSetOf, type AudioView } from '../../shared/audio'
import { recordedSetOf } from '../../shared/recordedMusic'
import type { AppSettingsView } from '../../shared/ipc'
import { audio, type Volumes } from './audio/engine'
import { NextIcon, SoundIcon } from './Icons'
import { MusicPicker, skipMusic } from './MusicPicker'
import { NarratorSettings } from './NarratorControls'

/** The speaker button in the top bar: volumes, mute, what's playing, the music picker, and the player's audio folder. */
export function SoundPanel({ now }: { now: AudioView }): JSX.Element {
  const [open, setOpen] = useState(false)
  const [v, setV] = useState<Volumes>(audio.settings)
  const [settings, setSettings] = useState<AppSettingsView | null>(null)
  const box = useRef<HTMLDivElement>(null)

  const change = (patch: Partial<Volumes>): void => {
    const next = { ...v, ...patch }
    setV(next)
    audio.setVolumes(next)
  }

  useEffect(() => {
    if (!open) return
    void window.tabletop.settings.get().then(setSettings)
    const close = (e: MouseEvent): void => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', key)
    }
  }, [open])

  const slider = (key: 'master' | 'ambience' | 'music' | 'effects' | 'menu' | 'dice', label: string): JSX.Element => (
    <label className="sound-row">
      <span>{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(v[key] * 100)}
        onChange={(e) => change({ [key]: Number(e.target.value) / 100 })}
        data-testid={`volume-${key}`}
      />
      <span className="num">{Math.round(v[key] * 100)}</span>
    </label>
  )

  return (
    <div className="sound-panel" ref={box}>
      <button
        className={`sound-button ${v.muted ? 'muted' : ''}`}
        onClick={() => setOpen((o) => !o)}
        title={v.muted ? 'Sound is muted' : 'Sound'}
        aria-label="Sound"
        data-testid="sound-button"
      >
        <SoundIcon off={v.muted} />
        <span className="sound-now">{now.music?.label ?? now.ambience?.label ?? ''}</span>
      </button>
      {now.music && (recordedSetOf(now.music.ref) ?? musicSetOf(now.music.ref)) && (
        <button className="skip-button" onClick={() => void skipMusic(now, 1)} title="Next track" aria-label="Next track" data-testid="music-skip">
          <NextIcon />
        </button>
      )}
      <button className={`mute-button ${v.muted ? 'on' : ''}`} onClick={() => change({ muted: !v.muted })} data-testid="mute" title="Mute everything">
        {v.muted ? 'Unmute' : 'Mute'}
      </button>
      {open && (
        <div className="sound-pop parchment" role="dialog" aria-label="Sound" data-testid="sound-pop">
          <h3>Sound</h3>
          {slider('master', 'Master')}
          {slider('ambience', 'Ambience')}
          {slider('music', 'Music')}
          {slider('effects', 'Effects')}
          {slider('dice', 'Dice')}
          {slider('menu', 'Menu sounds')}
          <label className="sound-check">
            <input type="checkbox" checked={v.footsteps} onChange={(e) => change({ footsteps: e.target.checked })} data-testid="footstep-sound" /> Footsteps when tokens move
          </label>
          <div className="sound-playing" data-testid="sound-playing">
            <div>
              <b>Ambience:</b> {now.ambience?.label ?? 'none'}
            </div>
            <div>
              <b>Music:</b> {now.music?.label ?? 'none'}
            </div>
          </div>
          <MusicPicker now={now} />
          <NarratorSettings />
          <h4>Sound effects library</h4>
          <div className="sound-folder" data-testid="sound-library">
            {!settings ? (
              '…'
            ) : settings.library ? (
              <>
                {settings.library.folder}
                <span className="muted"> ({settings.library.sounds} sounds)</span>
              </>
            ) : (
              <span className="muted">No sound effects pack found in your Solo Tabletop folder.</span>
            )}
          </div>
          {settings?.library && (
            <label className="sound-check">
              <input
                type="checkbox"
                checked={settings.library.on}
                onChange={(e) => void window.tabletop.settings.useSoundLibrary(e.target.checked).then(setSettings)}
                data-testid="sound-library-on"
              />{' '}
              Use it (off: the app's own sounds)
            </label>
          )}
          <h4>Your audio folder</h4>
          <div className="sound-folder" data-testid="audio-folder">
            {settings?.audioDir ?? '…'}
            {settings && (
              <span className="muted">
                {' '}
                ({settings.audioFiles} file{settings.audioFiles === 1 ? '' : 's'})
              </span>
            )}
          </div>
          <div className="sound-folder-buttons">
            <button onClick={() => void window.tabletop.settings.chooseAudioFolder().then(setSettings)}>Choose…</button>
            <button onClick={() => window.tabletop.settings.openAudioFolder()}>Open folder</button>
          </div>
          <p className="muted small">Put music and sound files here (mp3, ogg, wav, flac, m4a). Sub-folders become tags the GM can search.</p>
        </div>
      )}
    </div>
  )
}
