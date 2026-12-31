import { useCallback, useEffect, useRef, useState } from 'react'
import type { RollRecord, TableState } from '../../shared/ipc'
import type { NotesState } from '../../shared/notes'
import { hitSoundMs, soundMs } from '../../shared/effectTiming'
import { SPEED_FACTOR, STAGE_SPEEDS, cueDuration, readingMs, type StageCue, type StageSpeed } from '../../shared/stage'
import { MapPane, type MapPaneHandle } from './MapPane'
import { NewSessionDialog, useGmSession } from './GmBar'
import { ConsolePane, type ConsolePaneHandle } from './ConsolePane'
import { AiPlayerBar, PlayerPane, WhoPlaysDialog, useAiPlayer } from './PlayerPane'
import { Splitter } from './Splitter'
import { DiceOverlay } from './DiceOverlay'
import { DiceTray, RollLog, usePanelsOnScreen } from './TablePanels'
import { getPlace, isFloating, PANEL_IDS, resetPanels, useAnyFloating } from './panelLayout'
import { OraclePanel } from './OraclePanel'
import { ToolPanels } from './ToolPanels'
import { MoreMenu } from './MoreMenu'
import { ConsoleIcon } from './Icons'
import { DiceWorkshop } from './DiceWorkshop'
import { loadDice } from './diceStore'
import { nextTheme, setThemeCampaign } from './prefs'
import { NarrationPanel, type Narration } from './StageBar'
import { ViewBoundary } from './ViewBoundary'
import { TokenPeek } from './TokenPeek'
import { LootWindow, QtyPromptHost } from './LootPanel'
import { QuickSheet } from './sheets/QuickSheet'
import { CompanionBars } from './sheets/CompanionBars'
import { RulesPopup } from './sheets/RulesPopup'
import type { SheetsState } from '../../shared/sheet'
import { requestAim, requestChoice, setAimHandler, setChoiceHandler } from './aim'
import { artPng } from './tokenTextures'
import { audio, playedLog, renderCheck } from './audio/engine'
import { narratorPlayer, speakLine } from './audio/narrator'
import { listenForMenuClicks } from './audio/menuSounds'
import { lineDone } from '../../shared/narrator'
import { NarratorMute, PronunciationFixHost } from './NarratorControls'
import { TiredSelectionHost } from './TiredPhrases'
import { ExplainHost } from './ExplainPopup'
import { ActionBar, AttackPopup } from './ActionBar'
import { TurnStrip } from './TurnStrip'
import { HandoutOverlay } from './Handouts'
import { InitiativeCard } from './InitiativeCard'
import { RollCard } from './RollCard'
import { SquareMenu } from './SquareMenu'
import { GmSign, useFinishedSignal } from './GmSign'
import { SettingsDialog, type SettingsPage } from './SettingsDialog'
import { KeepScroll, forgetKept } from './keep'
import { isPlayersEntry } from '../../shared/combat'
import type { ExplainOpen } from '../../shared/explain'
import { SoundPanel } from './SoundPanel'
import { ImagesDialog } from './Images'
import { CampaignsDialog, type CampaignsTab } from './CampaignsDialog'
import { SessionZeroDialog } from './SessionZero'
import type { EffectsLevel } from './MapView'
import { RegionMapPanel, SceneCardPage, type RegionMapHandle } from './PlacesViews'
import type { SoundRecipe } from '../../shared/audio'
import { useDowntime } from './DowntimeViews'
import { useCalendar } from './CalendarViews'
import { TabContent } from './TabContent'
import { usePopouts } from './popoutsClient'
import { UpdateBadge } from './UpdateBadge'
import { VersionMenu } from './VersionMenu'
import { POPOUT_LABELS, isPopoutView, type PopoutNav, type PopoutView } from '../../shared/popouts'

/** How long the Back up button stays greyed out (and the success pop-up shows) after a backup. */
const BACKUP_COOLDOWN_MS = 3500

/** Draw an SVG to a PNG data URL (previews of scene cards and maps for the GM). */
async function svgPng(svg: string, width: number, height: number): Promise<string | null> {
  try {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    const img = new Image()
    await new Promise<void>((res, rej) => {
      img.onload = () => res()
      img.onerror = () => rej(new Error('bad svg'))
      img.src = url
    })
    const scale = Math.min(1, 1200 / width)
    const c = document.createElement('canvas')
    c.width = Math.round(width * scale)
    c.height = Math.round(height * scale)
    const g = c.getContext('2d')!
    g.fillStyle = '#ead8b0'
    g.fillRect(0, 0, c.width, c.height)
    g.drawImage(img, 0, 0, c.width, c.height)
    URL.revokeObjectURL(url)
    return c.toDataURL('image/png')
  } catch {
    return null
  }
}

// For the end-to-end tests: what played, and an offline check of a recipe.
;(window as unknown as { tabletopAudio: unknown }).tabletopAudio = {
  played: () => [...playedLog],
  check: (r: SoundRecipe, s: number) => renderCheck(r, s),
  master: () => audio.masterGain(),
  channel: (c: 'ambience' | 'music' | 'effects') => audio.channelGain(c)
}

const SPLIT_KEY = 'layout.consoleWidth'
const HIDDEN_KEY = 'layout.consoleHidden'
const ANIMATE_KEY = 'dice.animate'
const SPEED_KEY = 'stage.speed'
/** Narration lines kept on screen (older ones scroll away). */
const NARRATION_KEEP = 12
/** A narration line this long after the GM's last turn ended belongs to a new turn. */
const NEW_TURN_AFTER_MS = 15000
const EFFECTS_KEY = 'effects.animate'

type View = 'map' | 'maps' | 'sheets' | 'journal' | 'npcs' | 'log' | 'lore' | 'rules' | 'calendar'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function write(key: string, v: string): void {
  try {
    localStorage.setItem(key, v)
  } catch {
    // storage unavailable; the setting just won't be remembered
  }
}

function readSplit(): number {
  const v = Number(read(SPLIT_KEY))
  return v > 200 ? v : 640
}

function readSpeed(): StageSpeed {
  const v = read(SPEED_KEY)
  return STAGE_SPEEDS.includes(v as StageSpeed) ? (v as StageSpeed) : 'normal'
}

export function App(): JSX.Element {
  const [state, setState] = useState<TableState | null>(null)
  usePanelsOnScreen()
  const anyMoved = useAnyFloating(PANEL_IDS)
  const [notes, setNotes] = useState<NotesState>({ journal: [], npcs: [], problems: [] })
  const [consoleWidth, setConsoleWidth] = useState(readSplit)
  const [animate, setAnimate] = useState(() => read(ANIMATE_KEY) !== 'off')
  const [speed, setSpeed] = useState<StageSpeed>(readSpeed)
  const [effects, setEffects] = useState<EffectsLevel>(() => {
    const v = read(EFFECTS_KEY)
    return v === 'off' ? 'off' : v === 'gentle' ? 'gentle' : 'full'
  })
  /** The player is picking a target on the map for this attack or spell. */
  const [aiming, setAiming] = useState<string | null>(null)
  const [choosing, setChoosing] = useState<{ label: string; options: readonly string[]; prompt?: string; done: (v: string | null) => void } | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [view, setView] = useState<View>('map')
  /** Tabs popped out into windows of their own (other monitors): their pages show there, not here. */
  const popped = usePopouts()
  const poppedRef = useRef(popped.open)
  poppedRef.current = popped.open
  const isOut = useCallback((v: View) => v !== 'map' && poppedRef.current.includes(v as PopoutView), [])
  const tabsRef = useRef<HTMLElement>(null)
  const [campaigns, setCampaigns] = useState<CampaignsTab | null>(null)
  /** The session zero form: opens by itself with a new campaign; `later` is for changing the answers afterwards. */
  const [sessionZero, setSessionZero] = useState<{ dir: string; later: boolean } | null>(null)
  const zero = state?.sessionZero
  const zeroWaits = zero === 'open' || zero === 'later'
  useEffect(() => {
    if (state && zero === 'open') setSessionZero({ dir: state.campaignDir, later: false })
  }, [state?.campaignDir, zero])
  const [backingUp, setBackingUp] = useState(false)
  const [journalId, setJournalId] = useState<string | null>(null)
  const [npcId, setNpcId] = useState<string | null>(null)
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  /** The GM's recent narration (newest last), the turn it belongs to, and the line waiting for Continue. */
  const [narration, setNarration] = useState<Narration[]>([])
  const [narrTurn, setNarrTurn] = useState(0)
  const [narrHidden, setNarrHidden] = useState(false)
  const [awaiting, setAwaiting] = useState<string | null>(null)
  const awaitingRef = useRef<{ id: string; done: () => void } | null>(null)
  /** When the GM's last turn ended (null while one is playing): a line after a quiet spell starts a new turn. */
  const idleSince = useRef<number | null>(0)
  const turnRef = useRef(0)
  const [sheets, setSheets] = useState<SheetsState>({ sheets: [], system: null, problems: [], undo: null })
  const [sheetId, setSheetId] = useState<string | null>(null)
  /** Keys on a sheet the GM just changed, highlighted for a moment. */
  const [flash, setFlash] = useState<{ sheetId: string; keys: Set<string> } | null>(null)
  const [sheetNote, setSheetNote] = useState<{ id: string; text: string } | null>(null)
  const [rulesFor, setRulesFor] = useState<{ name: string; kind?: string } | null>(null)
  const [loreOpen, setLoreOpen] = useState<{ ref: string; n: number } | null>(null)
  /** The small card shown by a token that was clicked. */
  /** The token the player clicked on the map, and where (canvas pixels). */
  const [lootOpen, setLootOpen] = useState<string | null>(null)
  const [peek, setPeek] = useState<{ tokenId: string; x: number; y: number } | null>(null)
  /** Rolls whose dice are still tumbling: their results appear when the dice land. */
  const [pending, setPending] = useState<Set<string>>(new Set())
  const consoleRef = useRef<ConsolePaneHandle>(null)
  /** The optional Downtime module: shown on the Calendar tab only when the campaign has it on. */
  const downtime = useDowntime()
  /** The calendar (every campaign): the world's date and what is due. */
  const calendar = useCalendar()
  const gm = useGmSession()
  const [newSession, setNewSession] = useState(false)
  // The AI player: which console is on show, and the "Who plays" dialog.
  const aiPlayer = useAiPlayer(state?.campaignDir ?? '')
  const [consoleTab, setConsoleTab] = useState<'gm' | 'player'>('gm')
  const [whoPlays, setWhoPlays] = useState(false)
  const [settings, setSettings] = useState(false)
  const [workshop, setWorkshop] = useState(false)
  const [settingsPage, setSettingsPage] = useState<SettingsPage>('look')
  const [images, setImages] = useState(false)
  // Another campaign: what was open on each tab belonged to the last one.
  const keptFor = useRef('')
  const dir = state?.campaignDir ?? ''
  if (dir && keptFor.current !== dir) {
    if (keptFor.current) forgetKept()
    keptFor.current = dir
  }
  // The GM console can be put away; the GM goes on behind it, and a sign says when it waits for the player.
  const [consoleHidden, setConsoleHidden] = useState(() => read(HIDDEN_KEY) === 'yes')
  const hideConsole = (hide: boolean): void => {
    setConsoleHidden(hide)
    write(HIDDEN_KEY, hide ? 'yes' : 'no')
  }
  const [gmAsks, setGmAsks] = useState(false)
  useEffect(() => {
    if (!consoleHidden) return setGmAsks(false)
    const t = setInterval(() => setGmAsks(!!consoleRef.current?.asking()), 1500)
    return () => clearInterval(t)
  }, [consoleHidden])
  const gmWaits = consoleHidden && !!state?.mcpConnected && !aiPlayer.relay.thinking && !state.stage.busy && !aiPlayer.active
  useEffect(() => setThemeCampaign(state?.campaignDir ?? ''), [state?.campaignDir])
  useEffect(() => void loadDice(), [state?.campaignDir])
  useFinishedSignal(aiPlayer.relay.thinking || !!state?.stage.busy, !!state?.mcpConnected)
  const mapRef = useRef<MapPaneHandle>(null)
  const regionRef = useRef<RegionMapHandle>(null)
  const [freshMaps, setFreshMaps] = useState<Set<string>>(new Set())
  /** A short fade when the GM switches between battlemap, scene card and map. */
  const [fade, setFade] = useState(0)
  const animateRef = useRef(animate)
  animateRef.current = animate
  const notesRef = useRef(notes)
  notesRef.current = notes
  const stateRef = useRef(state)
  stateRef.current = state

  useEffect(() => {
    void window.tabletop.getState().then(setState)
    void window.tabletop.notes.get().then(setNotes)
    void window.tabletop.sheets.get().then(setSheets)
    const offSheets = window.tabletop.sheets.onChange(setSheets)
    const offState = window.tabletop.onState(setState)
    const offNotes = window.tabletop.notes.onChange(setNotes)
    // One tab's text changed (usually a new session-log line): swap just that tab in.
    const offTab = window.tabletop.notes.onTab((tab) => {
      // A tab this window hasn't got yet: fetch everything once.
      if (!notesRef.current.journal.some((t) => t.id === tab.id)) return void window.tabletop.notes.get().then(setNotes)
      setNotes((n) => ({ ...n, journal: n.journal.map((t) => (t.id === tab.id ? tab : t)) }))
    })
    const offReveal = window.tabletop.notes.onReveal((ids) => {
      setFresh((f) => new Set([...f, ...ids]))
      setTimeout(() => setFresh((f) => new Set([...f].filter((x) => !ids.includes(x)))), 8000)
    })
    audio.onProblem = (m) => window.tabletop.audio.problem(m)
    audio.onMusicEnded = (key) => window.tabletop.table.musicEnded(key)
    void audio.start()
    // The player's sound effects library (null when it's off or not found).
    void window.tabletop.audio.library().then((v) => audio.setLibrary(v))
    const offLibrary = window.tabletop.audio.onLibrary((v) => audio.setLibrary(v))
    const offMenu = listenForMenuClicks()
    const offProbe = window.tabletop.audio.onProbe((req) => {
      const out: Record<string, number> = {}
      let left = req.files.length
      const finish = (): void => {
        if (--left <= 0) window.tabletop.audio.probed(req.id, out)
      }
      if (!left) window.tabletop.audio.probed(req.id, out)
      for (const f of req.files) {
        const el = new Audio()
        el.preload = 'metadata'
        el.addEventListener('loadedmetadata', () => {
          if (Number.isFinite(el.duration)) out[f.path] = Math.round(el.duration * 10) / 10
          finish()
        })
        el.addEventListener('error', finish)
        el.src = f.url
      }
    })
    const offThrow = window.tabletop.onDiceThrow((t) => {
      if (!animateRef.current) return
      setPending((p) => new Set([...p, ...t.rollIds]))
    })
    window.tabletop.stage.control({ type: 'speed', speed: readSpeed() })
    // The GM's token pictures are previewed by drawing them here.
    const offArt = window.tabletop.art.onRender((req) => {
      void artPng(req.art, { strip: true }).then((png) => window.tabletop.art.rendered(req.id, png))
    })
    const offSvg = window.tabletop.art.onSvg((req) => {
      void svgPng(req.svg, req.width, req.height).then((png) => window.tabletop.art.rendered(req.id, png))
    })
    const offPaper = window.tabletop.art.onPaper((req) => {
      void (req.paper.book ? import('./bookPicture').then((m) => m.bookPng(req.paper, req.pages)) : import('./paperPicture').then((m) => m.paperPng(req.paper))).catch(() => null).then((png) => window.tabletop.art.rendered(req.id, png))
    })
    const offFilm = window.tabletop.art.onFilm((req) => {
      void (mapRef.current?.film(req) ?? Promise.resolve(null)).catch(() => null).then((png) => window.tabletop.art.rendered(req.id, png))
    })
    // The GM looks at a battlemap: drawn off screen from the live map (or a scene that is not on the table).
    const offSnap = window.tabletop.art.onSnapshot((req) => {
      const map = mapRef.current
      if (!map) return window.tabletop.art.snapshotDone(req.id, { ok: false, reason: 'The battlemap is not ready.' })
      void map
        .snapshot(req)
        .catch((err: unknown) => ({ ok: false as const, reason: `Could not draw it: ${(err as Error).message}` }))
        .then((a) => window.tabletop.art.snapshotDone(req.id, a))
    })
    const offUnlocked = window.tabletop.places.onUnlocked((ids) => {
      setFreshMaps((f) => new Set([...f, ...ids]))
    })
    // Every GM step the window is asked to show. Each one answers "done" once it has finished.
    const offCue = window.tabletop.stage.onCue((cue: StageCue) => {
      const done = (): void => window.tabletop.stage.done(cue.id)
      const factor = SPEED_FACTOR[cue.speed] ?? 1
      if (cue.kind === 'sound') {
        cue.sounds.forEach((s) => audio.play(s))
        setTimeout(done, cue.ms * factor)
        return
      }
      // Steps on the battlemap (and view changes) wait in the main process while the player is on another tab, so they
      // normally arrive while the Table is showing. One that arrives elsewhere is their own action (a spell cast from
      // their sheet): bring the table forward as before.
      if (cue.kind === 'view') {
        setView('map')
        setFade((n) => n + 1)
        setTimeout(done, cueDuration(cue) * factor)
        return
      }
      if (cue.kind === 'travel') {
        setView('map')
        const ms = cue.ms * factor
        setTimeout(() => {
          const run = regionRef.current?.travel(cue.path, ms * 0.9) ?? Promise.resolve()
          void run.then(done, done)
        }, 60)
        return
      }
      if (cue.kind === 'audio') {
        // The new ambience or music arrives with the state and crossfades in.
        setTimeout(done, cueDuration(cue) * factor)
        return
      }
      if (cue.kind === 'effect') {
        // Each sound goes with what it is the sound of: magic gathering, a shot leaving, or the blow landing.
        for (const { sound, hitSound, fx, start } of [{ ...cue, start: cue.wait ?? 0 }, ...(cue.also ?? [])]) {
          if (sound) setTimeout(() => audio.play(sound), (start + soundMs(fx, sound.ref)) * factor)
          if (hitSound) setTimeout(() => audio.play(hitSound), (start + hitSoundMs(fx)) * factor)
        }
      }
      // Thrown back by a blow: the thud as it lands.
      if (cue.kind === 'move' && cue.thrown) setTimeout(() => audio.playNamed('punch', 0.45), cueDuration(cue) * factor * 0.6)
      if (cue.kind === 'door') {
        const { sound } = cue
        if (cue.unlocked && audio.hasLibrary('unlock')) {
          audio.playNamed('unlock', 0.7)
          setTimeout(() => audio.playNamed(sound, 0.7), 450 * factor)
        } else audio.playNamed(sound, 0.7)
      }
      if (cue.kind === 'teleport' && (cue.showFrom || cue.showTo)) {
        audio.playNamed({ ghost: 'ghost-step', door: 'rift', smoke: 'smoke-puff', mist: 'mist-step', flash: 'thunder', shadow: 'rift', leap: 'punch', roots: 'creak', jet: 'fire-whoosh', fox: 'ghost-step' }[cue.style], cue.style === 'flash' ? 0.35 : 0.7)
      }
      if (cue.kind === 'creation') {
        const name = { appear: 'force-swell', fist: cue.miss ? 'sword-miss' : 'force-hit', shove: 'force-hit', grasp: cue.miss ? 'sword-miss' : 'punch', crush: 'force-hit', interpose: 'shield-block', release: 'magic-cast', pop_image: 'magic-cast' }[cue.action]
        const delay = cue.action === 'fist' || cue.action === 'shove' || cue.action === 'grasp' ? 0.45 * cueDuration(cue) * factor : 0
        setTimeout(() => audio.playNamed(name, 0.7), delay)
      }
      if (cue.kind === 'say') {
        if (idleSince.current !== null && Date.now() - idleSince.current > NEW_TURN_AFTER_MS) turnRef.current++
        idleSince.current = null
        const turn = turnRef.current
        setNarrTurn(turn)
        setNarration((ls) => [...ls, { id: cue.id, text: cue.text, speaker: cue.speaker, voice: cue.voice, turn }].slice(-NARRATION_KEEP))
        setNarrHidden(false)
        // The narrator reads narration aloud (the main process only sends `voice` for narration with the narrator on).
        const speech = cue.voice ? narratorPlayer.speak(cue.voice) : null
        if (cue.speed === 'click') {
          awaitingRef.current?.done()
          awaitingRef.current = { id: cue.id, done }
          setAwaiting(cue.id)
        } else {
          // The line stays for its reading time or until the voice finishes, whichever is longer.
          void lineDone(readingMs(cue.text, cue.speed), speech?.finished).then(done, done)
        }
        return
      }
      if (cue.kind === 'loot') {
        // Treasure is put down: say so (the pile shows on the card or as a sack on the map).
        const ms = cueDuration(cue) * (SPEED_FACTOR[cue.speed] ?? 1)
        // A chest (strongbox, coffer...) creaks open; anything else is the chink of coin.
        if (/\b(chest|strongbox|coffer|trunk|casket|lockbox)\b/i.test(cue.text) && audio.hasLibrary('chest-open')) audio.playNamed('chest-open', 0.7)
        else audio.playNamed('coin', 0.6)
        setSheetNote({ id: cue.id, text: cue.text })
        setTimeout(() => {
          setSheetNote((n) => (n?.id === cue.id ? null : n))
          done()
        }, ms)
        return
      }
      if (cue.kind === 'sheet') {
        // A sheet change: highlight it where it shows, and say what happened. The view doesn't change.
        const ms = cueDuration(cue) * (SPEED_FACTOR[cue.speed] ?? 1)
        setFlash({ sheetId: cue.sheetId, keys: new Set(cue.keys) })
        setSheetNote({ id: cue.id, text: cue.text })
        // Sheets popped out onto another monitor: highlight it there too.
        if (poppedRef.current.includes('sheets')) window.tabletop.popouts.relay('sheets', { type: 'flash', sheetId: cue.sheetId, keys: [...cue.keys], text: cue.text, ms })
        setTimeout(() => {
          setFlash((f) => (f?.sheetId === cue.sheetId ? null : f))
          setSheetNote((n) => (n?.id === cue.id ? null : n))
          done()
        }, ms)
        return
      }
      // Combat and GM moves play on the map (see above: normally the player is already on the Table tab).
      setView('map')
      const run = mapRef.current?.playCue(cue) ?? Promise.resolve()
      run.then(done, done)
    })
    return () => {
      offSvg()
      offPaper()
      offFilm()
      offSnap()
      offUnlocked()
      offProbe()
      offArt()
      offState()
      offNotes()
      offTab()
      offReveal()
      offThrow()
      offLibrary()
      offMenu()
      offCue()
      offSheets()
    }
  }, [])

  // Attacks and spells with an effect: show the map and let the player click the target.
  useEffect(() => {
    setAimHandler(async (label) => {
      const scene = stateRef.current?.scene
      if (!scene || !scene.tokens.some((t) => t.owner === 'player')) return null
      // Away from the battlemap (a scene card or a map), attacks just roll.
      if ((stateRef.current?.places.view.kind ?? 'battlemap') !== 'battlemap') return null
      setView('map')
      setAiming(label)
      try {
        return (await mapRef.current?.aim()) ?? null
      } finally {
        setAiming(null)
      }
    })
    // A spell that takes an element (Chromatic Orb): pick it in the same banner, before aiming.
    setChoiceHandler((label, options, prompt) => {
      const scene = stateRef.current?.scene
      if (!scene || !scene.tokens.some((t) => t.owner === 'player')) return Promise.resolve(null)
      if ((stateRef.current?.places.view.kind ?? 'battlemap') !== 'battlemap') return Promise.resolve(null)
      setView('map')
      return new Promise((resolve) =>
        setChoosing({
          label,
          options,
          ...(prompt ? { prompt } : {}),
          done: (v) => {
            setChoosing(null)
            resolve(v)
          }
        })
      )
    })
    return () => {
      setAimHandler(null)
      setChoiceHandler(null)
    }
  }, [])
  // The player's attack landed (or missed): the class features they can add to it, picked one by one in the banner
  // (Sneak Attack, then a Cunning Strike...). Each plays on the creature they hit.
  useEffect(
    () =>
      window.tabletop.table.onRiders(async (offer) => {
        let left = [...offer.options]
        while (left.length) {
          const pick = await requestChoice(offer.outcome === 'hit' ? 'On the hit' : 'On the miss', left, 'add a class feature')
          if (!pick) break
          const r = await window.tabletop.table.effect(offer.sheetId, pick, offer.target)
          if (!r.ok) {
            if (r.error) setToast(r.error)
            break
          }
          left = left.filter((x) => x !== pick)
        }
      }),
    []
  )
  useEffect(() => {
    write(EFFECTS_KEY, effects)
  }, [effects])
  // Ambience and music follow what the main process says should be playing.
  useEffect(() => {
    if (state) audio.sync(state.audio)
  }, [state?.audio.ambience?.key, state?.audio.music?.key]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Show a tab (and a sheet, card or page in it) here, or in its own window when it is popped out. */
  const go = useCallback(
    (nav: PopoutNav) => {
      if (nav.view !== 'map' && isOut(nav.view)) return window.tabletop.popouts.navigate(nav)
      if (nav.id) {
        if (nav.view === 'sheets') setSheetId(nav.id)
        else if (nav.view === 'npcs') setNpcId(nav.id)
        else if (nav.view === 'journal') setJournalId(nav.id)
        else if (nav.view === 'lore') setLoreOpen((o) => ({ ref: nav.id!, n: (o?.n ?? 0) + 1 }))
      }
      if (nav.view === 'npcs') setPeek(null)
      setView(nav.view)
    },
    [isOut]
  )
  const openSheet = useCallback((id: string) => go({ view: 'sheets', id }), [go])
  const openRules = useCallback((name: string, kind?: string) => setRulesFor({ name, kind }), [])
  const openLore = useCallback((ref: string) => go({ view: 'lore', id: ref }), [go])

  useEffect(() => {
    write(SPLIT_KEY, String(consoleWidth))
  }, [consoleWidth])
  useEffect(() => {
    write(ANIMATE_KEY, animate ? 'on' : 'off')
  }, [animate])

  /** The player pressed Continue: the line waiting for them is done. */
  const continueNarration = useCallback(() => {
    const a = awaitingRef.current
    awaitingRef.current = null
    setAwaiting(null)
    a?.done()
  }, [])

  const changeSpeed = useCallback(
    (s: StageSpeed) => {
      setSpeed(s)
      write(SPEED_KEY, s)
      window.tabletop.stage.control({ type: 'speed', speed: s })
      // Switching pace cuts the narrator off.
      narratorPlayer.stop()
      if (s !== 'click') continueNarration()
    },
    [continueNarration]
  )

  // Over a page the narration is a small tag until the player opens it, and folds again when they go back to the Table.
  const [narrOpen, setNarrOpen] = useState(false)
  useEffect(() => {
    if (view === 'map') setNarrOpen(false)
  }, [view])
  const narrTag = view !== 'map' && !narrOpen

  // Space or Enter continues, unless the player is typing somewhere (the console, a sheet field...).
  useEffect(() => {
    if (!awaiting) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== ' ' && e.key !== 'Enter') return
      const t = e.target as HTMLElement | null
      if (t?.closest('input, textarea, select, button, [contenteditable="true"], .xterm')) return
      e.preventDefault()
      // Folded to its tag: they see the words first.
      if (narrTag && !isFloating(getPlace('narration'))) setNarrOpen(true)
      else continueNarration()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [awaiting, continueNarration, narrTag])

  useEffect(() => {
    if (state?.stage.speed && state.stage.speed !== speed) setSpeed(state.stage.speed)
  }, [state?.stage.speed]) // eslint-disable-line react-hooks/exhaustive-deps

  // Narration stays up after the GM's turn (the player hides it). When a turn ends or is skipped, nothing waits any more.
  const wasBusy = useRef(false)
  useEffect(() => {
    const busy = !!state?.stage.busy
    if (wasBusy.current && !busy) {
      idleSince.current = Date.now()
      if (awaitingRef.current) continueNarration()
      // The GM's turn ended: the narrator stops too.
      narratorPlayer.stop()
    }
    wasBusy.current = busy
  }, [state?.stage.busy, continueNarration])
  useEffect(() => {
    if (state?.stage.skipping) narratorPlayer.stop()
    if (state?.stage.skipping && awaitingRef.current) continueNarration()
  }, [state?.stage.skipping, continueNarration])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])

  // After a backup works: a "Backup successful" pop-up, and the button stays greyed out for a few seconds so a double click can't make two.
  const [backupDone, setBackupDone] = useState<string | null>(null)
  useEffect(() => {
    if (backupDone === null) return
    const t = setTimeout(() => setBackupDone(null), BACKUP_COOLDOWN_MS)
    return () => clearTimeout(t)
  }, [backupDone])

  // The result of the latest roll, shown once its dice have landed (on every tab but the map, which has the roll log).
  const [rollShown, setRollShown] = useState<RollRecord | null>(null)
  const seenRoll = useRef<string | null>(null)
  useEffect(() => {
    if (!state) return
    const last = state.rolls[state.rolls.length - 1]
    // The rolls already in the log when the window opens are not new.
    if (seenRoll.current === null) {
      seenRoll.current = last?.id ?? ''
      return
    }
    if (!last || last.id === seenRoll.current || pending.has(last.id)) return
    seenRoll.current = last.id
    setRollShown(last)
  }, [state, pending])
  useEffect(() => {
    if (!rollShown) return
    const t = setTimeout(() => setRollShown(null), 4000)
    return () => clearTimeout(t)
  }, [rollShown])

  const onSettled = useCallback((ids: string[]) => {
    setPending((p) => {
      const n = new Set(p)
      ids.forEach((i) => n.delete(i))
      return n
    })
  }, [])

  const openNpc = useCallback((id: string) => {
    const card = notesRef.current.npcs.find((c) => c.id.toLowerCase() === id.toLowerCase())
    if (!card) return
    setPeek(null)
    go({ view: 'npcs', id: card.id })
  }, [go])

  /** A click on a token: a short window by it (name, injuries, description, card). */
  /** The square the player right-clicked. */
  const [spot, setSpot] = useState<{ cell: string; tokenId: string | null; at: { x: number; y: number }; roof?: 'on' | 'off' } | null>(null)
  const closeSpot = useCallback(() => setSpot(null), [])
  const peekToken = useCallback((tokenId: string, at: { x: number; y: number }) => setPeek({ tokenId, x: at.x, y: at.y }), [])
  const closePeek = useCallback(() => setPeek(null), [])

  useEffect(() => {
    if (!peek) return
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setPeek(null)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [peek])
  useEffect(() => {
    if (view !== 'map') setPeek(null)
  }, [view])
  // The GM's battlemap steps wait while the player is on another tab, and play when they come back.
  useEffect(() => {
    window.tabletop.stage.away(view !== 'map')
  }, [view])

  // The tab on show was popped out into its own window: the main window goes back to the Table.
  useEffect(() => {
    if (view !== 'map' && popped.open.includes(view as PopoutView)) setView('map')
  }, [view, popped.open])
  // A page asked for from a pop-out (a link to a card, a sheet...) whose tab is here.
  useEffect(() => window.tabletop.popouts.onNavigate(go), [go])
  // A popped-out sheet aims an attack or spell: the player picks the target on this window's map.
  useEffect(
    () =>
      window.tabletop.popouts.onAsk(({ id, ask }) => {
        const answer = ask.kind === 'aim' ? requestAim(ask.label) : requestChoice(ask.label, ask.options, ask.prompt)
        void answer.then(
          (v) => window.tabletop.popouts.answer(id, v),
          () => window.tabletop.popouts.answer(id, null)
        )
      }),
    []
  )
  // Where the tab bar is, so a pop-out dragged back onto it docks.
  useEffect(() => {
    const el = tabsRef.current
    if (!el) return
    const report = (): void => {
      const r = el.getBoundingClientRect()
      window.tabletop.popouts.strip({ x: r.x, y: r.y, width: r.width, height: r.height })
    }
    report()
    const ro = new ResizeObserver(report)
    ro.observe(el)
    window.addEventListener('resize', report)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', report)
    }
  }, [])

  /** [[Name]] links: an NPC card first, then a journal page. */
  const followLink = useCallback((target: string) => {
    const key = target.trim().toLowerCase()
    const n = notesRef.current
    const card = n.npcs.find((c) => c.id.toLowerCase() === key || c.name.toLowerCase() === key)
    if (card) return go({ view: 'npcs', id: card.id })
    const tab = n.journal.find((t) => t.id.toLowerCase() === key || t.title.toLowerCase() === key)
    if (tab) return go({ view: 'journal', id: tab.id })
    setToast(`There is no page or card called "${target}" yet.`)
  }, [go])

  /** "Open ▸" in the double-click explanation: the card, sheet, lore page, journal page or rules entry. */
  const openExplained = useCallback(
    (o: ExplainOpen) => {
      if (o.to === 'npc') openNpc(o.ref)
      else if (o.to === 'sheet') openSheet(o.ref)
      else if (o.to === 'lore') openLore(o.ref)
      else if (o.to === 'rules') openRules(o.ref, o.kind)
      else go({ view: 'journal', id: o.ref })
    },
    [openNpc, openSheet, openLore, openRules, go]
  )

  const freshCount = fresh.size
  const places = state?.places
  const tableKind = places?.view.kind ?? 'battlemap'
  /** The battlemap is on screen (not another tab, not covered by a scene card or region map): only then it animates. */
  const mapShowing = view === 'map' && !(tableKind === 'card' && places?.card) && !(tableKind === 'region' && places?.region)
  /** A GM step is waiting for the player to come back to the Table tab. */
  const turnWaiting = !!state?.stage.held && view !== 'map'
  const combat = state?.combat
  const current = combat?.active ? combat.entries.find((e) => e.id === combat.currentId) : undefined
  /** A creature the player plays is up, and the GM's steps are not playing over it. */
  const myTurn = !!current && !state?.stage.busy && isPlayersEntry(current, state?.scene?.tokens ?? [], aiPlayer.party)
  // House rule: initiative was just rolled, and this one of the player's may still drop for free.
  const offered = combat?.active ? combat.entries.find((e) => e.id === combat.offer?.[0]) : undefined
  const fighting = !!combat?.active && mapShowing
  // The strip and the bar take room from the map: fit it again as a fight starts or ends.
  useEffect(() => {
    if (mapShowing) requestAnimationFrame(() => mapRef.current?.fit(true))
  }, [fighting, mapShowing])
  const initiative = (type: 'next'): void => {
    void window.tabletop.table.initiative({ type }).then((r) => {
      if (!r.ok && r.error) setToast(r.error)
    })
  }
  const ending = useRef(false)
  const endTurn = (): void => {
    // A double click (or a held key) must not end the next one's turn too.
    if (ending.current) return
    ending.current = true
    void window.tabletop.table
      .endTurn()
      .then((r) => {
        if (!r.ok) setToast(r.error ?? 'Your turn did not end.')
        else if (r.gm === 'off') setToast("Your turn has ended, but the GM console isn't running, so the GM hasn't been told.")
      })
      .finally(() => (ending.current = false))
  }
  const tabs: { id: View; label: string; badge?: number; title?: string }[] = [
    { id: 'map', label: 'Table' },
    { id: 'maps', label: 'Maps', badge: freshMaps.size || undefined },
    { id: 'sheets', label: 'Sheets' },
    { id: 'journal', label: 'Journal' },
    { id: 'npcs', label: 'NPCs', badge: freshCount || undefined },
    { id: 'log', label: 'Log' },
    { id: 'calendar', label: 'Calendar', ...(calendar?.open ? { title: calendar.date.label } : {}) },
    { id: 'lore', label: 'Lore' },
    { id: 'rules', label: 'Rules' }
  ]
  // Keys that work anywhere but in a text box, the console or an open window.
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined)
  keys.current = (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return
    if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"], .xterm')) return
    if (document.querySelector('.dialog-back')) return
    const tab = /^[1-9]$/.test(e.key) ? tabs[Number(e.key) - 1] : undefined
    if (tab) go({ view: tab.id })
    else if (e.key === '?') {
      setSettingsPage('keys')
      setSettings(true)
    }
    else if (e.key === 't' || e.key === 'T') setToast(`Theme: ${nextTheme().name}`)
    else if (e.key === 'c' || e.key === 'C') hideConsole(!consoleHidden)
    else if ((e.key === 'e' || e.key === 'E') && myTurn && fighting) endTurn()
    else if ((e.key === 'f' || e.key === 'F') && mapShowing) mapRef.current?.fit()
  }
  useEffect(() => {
    const down = (e: KeyboardEvent): void => keys.current(e)
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])
  // How tall the narration stands at the bottom, so pages end above it.
  const dock = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = dock.current?.querySelector<HTMLElement>('.narration:not(.floating)')
    const set = (): void => area.current?.style.setProperty('--dock-h', box?.isConnected ? `${box.offsetHeight + 24}px` : '0px')
    set()
    if (!box) return
    const ro = new ResizeObserver(set)
    ro.observe(box)
    return () => ro.disconnect()
  }, [narration.length > 0, narrHidden, narrTag, anyMoved, view])

  const backUp = async (): Promise<void> => {
    setBackingUp(true)
    try {
      const r = await window.tabletop.backup.now()
      if (r.ok) setBackupDone(r.message ?? 'Backed up.')
      else if (!r.cancelled) setToast(`Backup failed: ${r.error}`)
    } finally {
      setBackingUp(false)
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <VersionMenu />
        <span className="campaign" title={state?.campaignDir}>
          {state?.campaignName ?? 'Loading…'}
        </span>
        <span
          className={`status ${state?.mcpConnected ? 'on' : 'off'}`}
          data-testid="gm-status"
          title={state?.mcpConnected ? 'The GM is connected to the table' : 'Waiting for the GM to connect'}
        >
          <span className="dot" /> {state?.mcpConnected ? 'GM connected' : 'GM not connected'}
        </span>
        <span className="spacer" />
        <SoundPanel now={state?.audio ?? { ambience: null, music: null }} />
        <NarratorMute campaignDir={state?.campaignDir} />
        <PronunciationFixHost />
        <TiredSelectionHost />
        <ExplainHost onOpen={openExplained} />
        <UpdateBadge />
        {state && state.brief !== 'current' && (
          <button className="brief-warning" onClick={() => setCampaigns('this')} title="Update this campaign's GM instructions" data-testid="brief-warning">
            GM instructions out of date
          </button>
        )}
        {popped.open.length > 0 && (
          <button
            onClick={() => void window.tabletop.popouts.dockAll()}
            title="Put every popped-out tab back in this window"
            data-testid="dock-all"
          >
            Dock all windows
          </button>
        )}
        <button onClick={() => setSettings(true)} title="Themes, text sizes, pace, sounds when it's your turn, and the keys (?)" data-testid="settings-button">
          Settings
        </button>
        <button onClick={() => setCampaigns('list')} data-testid="campaigns-button">
          Campaigns
        </button>
        <MoreMenu>
          <button role="menuitem" onClick={() => setImages(true)} title="Your pictures for this campaign. The GM can see them, and they can be portraits on sheets" data-testid="images-button">
            Images
          </button>
          <button role="menuitem" onClick={() => void backUp()} disabled={backingUp || backupDone !== null} title="Save a timestamped copy of this campaign in your backup folder" data-testid="backup-button">
            {backingUp ? 'Backing up…' : backupDone !== null ? 'Backed up ✓' : 'Back up'}
          </button>
          <button
            role="menuitem"
            onClick={() => setNewSession(true)}
            disabled={gm.handover.phase !== 'idle'}
            title="The GM writes a hand-over, then the console restarts with a fresh conversation that catches up"
            data-testid="new-session-button"
          >
            New session
          </button>
          <button role="menuitem" onClick={() => consoleRef.current?.restart()} data-testid="restart-console">
            Restart GM console
          </button>
        </MoreMenu>
        {backupDone !== null && (
          <div className="backup-popup" role="status" data-testid="backup-success">
            <b>Backup successful</b>
            <span>{backupDone}</span>
          </div>
        )}
        {(gmAsks || gmWaits) && (
          <button className="gm-waits" onClick={() => hideConsole(false)} title="Click to open the console" data-testid="gm-waits">
            {gmAsks ? 'The GM is asking you something' : 'The GM is waiting for you'}
          </button>
        )}
        <button className="console-toggle" onClick={() => hideConsole(!consoleHidden)} aria-pressed={consoleHidden} title={consoleHidden ? 'Show the GM console (C)' : 'Hide the GM console and give the table its room (C)'} data-testid="console-toggle">
          <ConsoleIcon /> {consoleHidden ? 'Show console' : 'Hide console'}
        </button>
      </header>
      <main className={`panes${consoleHidden ? ' console-hidden' : ''}`} style={{ gridTemplateColumns: consoleHidden ? '1fr' : `1fr 6px ${consoleWidth}px` }}>
        <section className="pane map-pane">
          <nav ref={tabsRef} className={`view-tabs${popped.hover ? ' dock-target' : ''}`} role="tablist">
            {tabs.map((t) => {
              const out = t.id !== 'map' && popped.open.includes(t.id as PopoutView)
              const canPop = t.id !== 'map' && isPopoutView(t.id)
              return (
              <button
                key={t.id}
                role="tab"
                aria-selected={view === t.id}
                className={`${view === t.id ? 'active' : ''}${t.id === 'map' && turnWaiting ? ' turn-waiting' : ''}${out ? ' popped' : ''}`}
                title={
                  t.id === 'map' && turnWaiting
                    ? "The GM's turn is waiting for you: come back to the Table to watch it"
                    : out
                      ? `${t.label} is in its own window: click to bring it to the front`
                      : canPop
                        ? `${t.title ? `${t.title}. ` : ''}Drag this tab out of the window to give it a window of its own`
                        : t.title
                }
                draggable={canPop && !out}
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', `tabletop-tab:${t.id}`)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                // Let go outside the main window: the tab opens there in a window of its own.
                onDragEnd={() => {
                  if (canPop && !out) void window.tabletop.popouts.open(t.id as PopoutView, true)
                }}
                onClick={() => {
                  if (out) return window.tabletop.popouts.navigate({ view: t.id as PopoutView })
                  setView(t.id)
                  if (t.id === 'maps') setFreshMaps(new Set())
                }}
                data-testid={`view-${t.id}`}
                data-popped={out || undefined}
              >
                {t.label}
                {t.id === 'map' && turnWaiting ? (
                  <span className="turn-waiting-label" data-testid="turn-waiting">
                    turn waiting
                  </span>
                ) : null}
                {t.badge ? <span className="badge">{t.badge}</span> : null}
                {out ? (
                  <span className="popped-mark" aria-label="in its own window">
                    ↗ out
                  </span>
                ) : canPop ? (
                  <span
                    className="pop-out"
                    role="button"
                    title={`Open ${t.label} in a window of its own (you can move it to another monitor)`}
                    data-testid={`popout-${t.id}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      if (t.id === 'maps') setFreshMaps(new Set())
                      void window.tabletop.popouts.open(t.id as PopoutView)
                    }}
                  >
                    ⇱
                  </span>
                ) : null}
              </button>
              )
            })}
            {popped.hover && (
              <span className="dock-here" data-testid="dock-here">
                Let go to put {POPOUT_LABELS[popped.hover]} back here
              </span>
            )}
          </nav>
          <div className={`stage-area${fighting ? ' fighting' : ''}${view !== 'map' ? ' on-page' : ''}`} ref={area}>
            {state?.sceneError && (
              <div className="banner warn" role="alert" data-testid="scene-error">
                {state.sceneError}
              </div>
            )}
            <MapPane ref={mapRef} state={state} visible={mapShowing} onError={setToast} onOpenNpc={openNpc} onTokenClick={peekToken} onSackClick={(id) => setLootOpen(id)} onMapTouched={closePeek} effects={effects} myTurn={myTurn} onSquareMenu={(cell, tokenId, at, roof) => setSpot({ cell, tokenId, at, roof })} />
            {mapShowing && spot && state && <SquareMenu key={`${spot.cell}:${spot.at.x}`} state={state} {...spot} onClose={closeSpot} onError={setToast} />}
            {fighting && state && <TurnStrip state={state} onPick={(id) => mapRef.current?.centreOn(id)} onError={setToast} />}
            {fighting && state && (
              <ActionBar state={state} sheets={sheets} myTurn={myTurn} onEndTurn={endTurn} onNextTurn={() => initiative('next')} onError={setToast} onRules={openRules} />
            )}
            {mapShowing && <AttackPopup sheets={sheets} onError={setToast} />}
            {view === 'map' && <GmSign relay={aiPlayer.relay} playing={!!state?.stage.busy} />}
            {view === 'map' && tableKind === 'card' && places?.card && (
              <div className={`table-view fade-${fade % 2}`} key={`card-${places.card.id}`}>
                <SceneCardPage
                  card={places.card}
                  places={places}
                  sheets={sheets}
                  onOpenNpc={openNpc}
                  onRules={(n) => openRules(n)}
                  onToast={setToast}
                  loot={state?.loot}
                  faces={notes.faces ?? {}}
                  nowPlaying={[state?.audio.ambience?.label, state?.audio.music?.label].filter(Boolean).join(' · ')}
                />
              </div>
            )}
            {view === 'map' && tableKind === 'region' && places?.region && (
              <div className={`table-view fade-${fade % 2}`} key={`region-${places.region.id}`}>
                <div className="notes-view region-view">
                  <RegionMapPanel ref={regionRef} map={places.region} onToast={setToast} onLore={openLore} onOpenNpc={openNpc} faces={notes.faces ?? {}} />
                </div>
              </div>
            )}
            {view === 'map' && places && (
              <div className="table-label" data-testid="table-label" data-kind={tableKind}>
                {tableKind === 'card' ? 'Scene' : tableKind === 'region' ? 'Map' : 'Battlemap'}
                {places.view.name ? ` · ${places.view.name}` : tableKind === 'battlemap' && state?.scene ? ` · ${state.scene.name}` : ''}
                <span className="table-day">
                  {' '}
                  · Day {places.calendar.day}
                  {places.calendar.time ? `, ${places.calendar.time}` : ''}
                </span>
              </div>
            )}
            {choosing && view === 'map' && (
              <div className="aim-banner" role="status" data-testid="choice-banner">
                <b>{choosing.label}</b>: {choosing.prompt ?? 'pick the element'}
                {choosing.options.map((o) => (
                  <button key={o} className={`element-btn element-${o.toLowerCase().replace(/[^a-z]+/g, '-')}`} onClick={() => choosing.done(o)} data-testid={`choice-${o.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>
                    {o[0].toUpperCase() + o.slice(1)}
                  </button>
                ))}
                <button onClick={() => choosing.done(null)} data-testid="choice-skip">
                  Skip
                </button>
              </div>
            )}
            {aiming && view === 'map' && (
              <div className="aim-banner" role="status" data-testid="aim-banner">
                Click the target for <b>{aiming}</b>
                <button onClick={() => mapRef.current?.cancelAim()} data-testid="aim-skip">
                  Skip the effect
                </button>
              </div>
            )}
            {view === 'map' && (
              <div className="side-panels">
                <QuickSheet state={sheets} flash={flash} onOpen={openSheet} onError={setToast} onRules={openRules} />
                <CompanionBars state={sheets} onOpen={openSheet} onToast={setToast} />
                <ToolPanels
                  rolls={state?.rolls ?? []}
                  pending={pending}
                  bodies={{
                    dice: <DiceTray onWorkshop={() => setWorkshop(true)} animate={animate} onAnimate={setAnimate} onError={setToast} />,
                    oracle: <OraclePanel rolls={state?.rolls ?? []} pending={pending} waiting={state?.oracleWait ?? null} campaign={state?.campaignDir ?? ''} onError={setToast} />,
                    rolls: <RollLog rolls={state?.rolls ?? []} pending={pending} />
                  }}
                />
                {anyMoved && (
                  <button className="panels-reset" onClick={resetPanels} title="Put every panel and the narration back in its usual place and size (locks stay)" data-testid="panels-reset">
                    Reset panels
                  </button>
                )}
              </div>
            )}
            {view !== 'map' && isPopoutView(view) && (
              <ViewBoundary key={view} onBack={() => setView('map')}>
                <KeepScroll name={`${view}:${view === 'journal' ? journalId ?? '' : view === 'npcs' ? npcId ?? '' : view === 'sheets' ? sheetId ?? '' : ''}`}>
                <TabContent
                  view={view}
                  state={state}
                  notes={notes}
                  sheets={sheets}
                  downtime={downtime}
                  calendar={calendar}
                  journalId={journalId}
                  onJournal={setJournalId}
                  npcId={npcId}
                  onNpc={setNpcId}
                  sheetId={sheetId}
                  onSheet={setSheetId}
                  fresh={fresh}
                  freshMaps={freshMaps}
                  loreOpen={loreOpen}
                  flash={flash}
                  onLink={followLink}
                  onLore={openLore}
                  onRules={openRules}
                  onToast={setToast}
                />
                </KeepScroll>
              </ViewBoundary>
            )}
            {view === 'map' && peek && (() => {
              const token = state?.scene?.tokens.find((t) => t.id === peek.tokenId)
              if (!token) return null
              const card = token.npc ? notes.npcs.find((c) => c.id.toLowerCase() === token.npc!.toLowerCase()) : undefined
              return (
                <TokenPeek
                  token={token}
                  card={card}
                  face={token.art ? state?.art[token.art] : undefined}
                  at={peek}
                  onOpenCard={() => card && openNpc(card.id)}
                  onOpenSheet={() => {
                    setPeek(null)
                    if (token.sheet) openSheet(token.sheet)
                  }}
                  onClose={closePeek}
                  onElevation={
                    token.owner === 'player'
                      ? (change) =>
                          void window.tabletop.table.tokenElevation(token.id, change).then((r) => {
                            if (!r.ok) setToast(r.error ?? 'Could not change the height.')
                          })
                      : undefined
                  }
                />
              )
            })()}
            {view === 'map' && lootOpen && state?.loot && (() => {
              const pile = state.loot.piles.find((p) => p.id === lootOpen)
              if (!pile) return null
              return <LootWindow pile={pile} loot={state.loot} sheets={sheets} onToast={setToast} onRules={(n) => openRules(n)} onClose={() => setLootOpen(null)} />
            })()}
            <QtyPromptHost />
            <DiceOverlay animate={animate} onSettled={onSettled} />
            {/* Bottom of every tab: roll results, sheet changes and the GM's narration, stacked so they never overlap. */}
            <div className={`bottom-dock${narrTag ? ' tagged' : ''}`} ref={dock}>
              {rollShown && view !== 'map' && (
                <div className="roll-result" role="status" key={rollShown.id} data-testid="roll-result">
                  {rollShown.reason && <span className="reason">{rollShown.reason}</span>}
                  <span className="breakdown">{rollShown.breakdown.replace(/\s*=\s*-?\d+$/, '')}</span>
                  <span className="total">{rollShown.total}</span>
                </div>
              )}
              {sheetNote && (
                <div className="sheet-note" role="status" key={sheetNote.id} data-testid="sheet-note">
                  {sheetNote.text}
                </div>
              )}
              <NarrationPanel
                lines={narration}
                turn={narrTurn}
                awaiting={awaiting}
                hidden={narrHidden}
                stage={state?.stage}
                speed={speed}
                onSpeed={changeSpeed}
                tag={narrTag}
                onContinue={continueNarration}
                onHide={() => (view === 'map' ? setNarrHidden(true) : setNarrOpen(false))}
                onShow={() => {
                  setNarrHidden(false)
                  setNarrOpen(true)
                }}
                onReplay={(n) => void speakLine(n.text)}
              />
            </div>
            {offered && state && !state.stage.busy && pending.size === 0 && <InitiativeCard entries={state.combat.entries} me={offered} how="free" onError={setToast} />}
            {state?.rollAsk && !state.stage.busy && <RollCard ask={state.rollAsk} settling={pending.size > 0} onError={setToast} />}
            <HandoutOverlay state={state} sheets={sheets} onError={setToast} />
            {rulesFor && (
              <RulesPopup name={rulesFor.name} kind={rulesFor.kind} onClose={() => setRulesFor(null)} onLink={(n) => setRulesFor({ name: n })} />
            )}
            {campaigns && (
              <CampaignsDialog
                tab={campaigns}
                onTab={setCampaigns}
                onClose={(m) => {
                  setCampaigns(null)
                  if (m) setToast(m)
                }}
                onRestartConsole={() => consoleRef.current?.restart()}
                onSessionZero={() => {
                  setCampaigns(null)
                  if (state) setSessionZero({ dir: state.campaignDir, later: !zeroWaits })
                }}
              />
            )}
            {sessionZero && !campaigns && sessionZero.dir === state?.campaignDir && (
              <SessionZeroDialog
                key={sessionZero.dir}
                later={sessionZero.later}
                onClose={(m) => {
                  setSessionZero(null)
                  if (m) setToast(m)
                }}
              />
            )}
            {settings && (
              <SettingsDialog
                page={settingsPage}
                onPage={setSettingsPage}
                onClose={() => setSettings(false)}
                speed={speed}
                onSpeed={changeSpeed}
                effects={effects}
                onEffects={setEffects}
                animate={animate}
                onAnimate={setAnimate}
                diagonals={state?.rules.diagonals ?? '5'}
                onDice={() => {
                  setSettings(false)
                  setWorkshop(true)
                }}
              />
            )}
            {workshop && <DiceWorkshop key={state?.campaignDir} campaign={state?.campaignName ?? ''} sheets={sheets.sheets} onClose={() => setWorkshop(false)} />}
            {images && <ImagesDialog key={state?.campaignDir} campaign={state?.campaignName ?? ''} sheets={sheets.sheets} onClose={() => setImages(false)} />}
            {newSession && <NewSessionDialog onClose={() => setNewSession(false)} />}
            {whoPlays && <WhoPlaysDialog view={aiPlayer} onClose={() => setWhoPlays(false)} />}
            {toast && (
              <div className="toast" role="status" data-testid="toast">
                {toast}
              </div>
            )}
          </div>
        </section>
        <Splitter width={consoleWidth} onChange={setConsoleWidth} />
        <section className="pane console-pane">
          <div className="console-dock">
            <AiPlayerBar view={aiPlayer} tab={consoleTab} onTab={setConsoleTab} onWhoPlays={() => setWhoPlays(true)} />
            {zeroWaits && !sessionZero && (
              <div className="sz-waiting" data-testid="sz-waiting">
                <span>Session zero isn’t finished yet.</span>
                <button className="primary" onClick={() => state && setSessionZero({ dir: state.campaignDir, later: false })}>
                  Finish session zero
                </button>
              </div>
            )}
            <div className="console-stack">
              <div className={`console-layer${consoleTab === 'gm' ? '' : ' back'}`}>
                <ConsolePane ref={consoleRef} campaignDir={state?.campaignDir ?? ''} />
              </div>
              <div className={`console-layer${consoleTab === 'player' ? '' : ' back'}`}>
                <PlayerPane view={aiPlayer} visible={consoleTab === 'player'} onWhoPlays={() => setWhoPlays(true)} />
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
