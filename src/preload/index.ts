import type { AlbumPage } from '../shared/album'
import type { HandoutsState } from '../shared/handouts'
import type { ImagesState } from '../shared/images'
import type { LibraryView } from '../shared/sfxLibrary'
import { contextBridge, ipcRenderer, webFrame, type IpcRendererEvent } from 'electron'
import type { AttackOutcome, ConsoleInfo, DiceThrow, RiderOffer, TableState, TabletopApi } from '../shared/ipc'
import type { StageCue } from '../shared/stage'
import type { JournalTab, NotesState } from '../shared/notes'
import type { SheetsState } from '../shared/sheet'
import type { GmSessionView } from '../shared/gmSession'

function subscribe<T>(channel: string, cb: (v: T) => void): () => void {
  const listener = (_e: IpcRendererEvent, v: T): void => cb(v)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: TabletopApi = {
  getState: () => ipcRenderer.invoke('table:getState'),
  onState: (cb) => subscribe<TableState>('table:state', cb),
  console: {
    start: (cols, rows) => ipcRenderer.invoke('console:start', cols, rows),
    restart: (cols, rows) => ipcRenderer.invoke('console:restart', cols, rows),
    write: (data) => ipcRenderer.send('console:write', data),
    resize: (cols, rows) => ipcRenderer.send('console:resize', cols, rows),
    onData: (cb) => subscribe<string>('console:data', cb),
    onExit: (cb) => subscribe<ConsoleInfo>('console:exit', cb),
    onStarted: (cb) => subscribe<ConsoleInfo>('console:started', cb)
  },
  player: {
    start: (cols, rows) => ipcRenderer.invoke('player:start', cols, rows),
    restart: (cols, rows) => ipcRenderer.invoke('player:restart', cols, rows),
    stop: () => ipcRenderer.invoke('player:stop'),
    write: (data) => ipcRenderer.send('player:write', data),
    resize: (cols, rows) => ipcRenderer.send('player:resize', cols, rows),
    onData: (cb) => subscribe<string>('player:data', cb),
    onExit: (cb) => subscribe<ConsoleInfo>('player:exit', cb),
    onStarted: (cb) => subscribe<ConsoleInfo>('player:started', cb)
  },
  updates: {
    get: () => ipcRenderer.invoke('update:get'),
    restartNow: () => ipcRenderer.invoke('update:restartNow'),
    goBack: () => ipcRenderer.invoke('update:goBack'),
    installOnClose: (on) => ipcRenderer.invoke('update:installOnClose', on),
    onState: (cb) => subscribe('update:state', cb)
  },
  aiPlayer: {
    get: () => ipcRenderer.invoke('aiPlayer:get'),
    set: (sheet, change) => ipcRenderer.invoke('aiPlayer:set', sheet, change),
    step: () => ipcRenderer.invoke('aiPlayer:step'),
    cancel: () => ipcRenderer.invoke('aiPlayer:cancel'),
    auto: (on) => ipcRenderer.invoke('aiPlayer:auto', on),
    notebooks: () => ipcRenderer.invoke('aiPlayer:notebooks'),
    setNotebook: (key, text) => ipcRenderer.invoke('aiPlayer:setNotebook', key, text),
    bonds: () => ipcRenderer.invoke('aiPlayer:bonds'),
    setBonds: (key, text) => ipcRenderer.invoke('aiPlayer:setBonds', key, text),
    whisper: (text) => ipcRenderer.invoke('aiPlayer:whisper', text),
    onState: (cb) => subscribe('aiPlayer:state', cb)
  },
  gm: {
    get: () => ipcRenderer.invoke('gm:get'),
    newSession: () => ipcRenderer.invoke('gm:newSession'),
    cancelHandover: () => ipcRenderer.invoke('gm:cancelHandover'),
    restartAnyway: () => ipcRenderer.invoke('gm:restartAnyway'),
    onState: (cb) => subscribe<GmSessionView>('gm:state', cb)
  },
  table: {
    moveToken: (id, path, past) => ipcRenderer.invoke('table:moveToken', id, path, past),
    roll: (formula, reason) => ipcRenderer.invoke('table:roll', formula, reason),
    initiative: (action) => ipcRenderer.invoke('table:initiative', action),
    endTurn: () => ipcRenderer.invoke('table:endTurn'),
    lowerInitiative: (id, to) => ipcRenderer.invoke('table:lowerInitiative', id, to),
    turnMove: (what) => ipcRenderer.invoke('table:turnMove', what),
    waiting: (what) => ipcRenderer.send('table:waiting', what),
    tell: (text) => ipcRenderer.invoke('ask:tell', text),
    setDiagonals: (rule) => ipcRenderer.invoke('table:setDiagonals', rule),
    playMusic: (ref) => ipcRenderer.invoke('table:playMusic', ref),
    stepMusic: (list, dir) => ipcRenderer.invoke('table:stepMusic', list, dir),
    musicMode: (loop, shuffle) => ipcRenderer.invoke('table:musicMode', loop, shuffle),
    musicEnded: (key) => ipcRenderer.send('table:musicEnded', key),
    holdMusic: (on) => ipcRenderer.invoke('table:holdMusic', on),
    ownMusic: () => ipcRenderer.invoke('table:ownMusic'),
    roof: (on, cell) => ipcRenderer.invoke('table:roof', on, cell),
    door: (cell, side) => ipcRenderer.invoke('table:door', cell, side),
    stairs: (cell) => ipcRenderer.invoke('table:stairs', cell),
    effect: (sheetId, item, target, element) => ipcRenderer.invoke('table:effect', sheetId, item, target, element),
    onRiders: (cb) => subscribe<RiderOffer>('table:riders', cb),
    onAttack: (cb) => subscribe<AttackOutcome>('table:attack', cb),
    tokenArt: (tokenId, choice) => ipcRenderer.invoke('table:tokenArt', tokenId, choice),
    tokenElevation: (tokenId, change) => ipcRenderer.invoke('table:tokenElevation', tokenId, change),
    loadout: (sheetId, choice) => ipcRenderer.invoke('table:loadout', sheetId, choice),
    sheetLook: (sheetId, choice) => ipcRenderer.invoke('table:sheetLook', sheetId, choice),
    endStatus: (id) => ipcRenderer.invoke('table:endStatus', id)
  },
  marks: {
    add: (input) => ipcRenderer.invoke('marks:add', input),
    update: (id, patch) => ipcRenderer.invoke('marks:update', id, patch),
    remove: (id) => ipcRenderer.invoke('marks:remove', id),
    clear: () => ipcRenderer.invoke('marks:clear')
  },
  randomTables: {
    list: () => ipcRenderer.invoke('tables:list'),
    show: (ref) => ipcRenderer.invoke('tables:show', ref),
    roll: (ref) => ipcRenderer.invoke('tables:roll', ref),
    ask: (question, likelihood) => ipcRenderer.invoke('oracle:ask', question, likelihood)
  },
  rollAsk: (id, a) => ipcRenderer.invoke('ask:roll', id, a),
  images: {
    get: () => ipcRenderer.invoke('images:get'),
    onChange: (cb) => subscribe<ImagesState>('images:state', cb),
    add: (name, bytes) => ipcRenderer.invoke('images:add', name, bytes),
    remove: (path) => ipcRenderer.invoke('images:remove', path),
    openFolder: () => ipcRenderer.send('images:openFolder'),
    portrait: (sheetId, path) => ipcRenderer.invoke('images:portrait', sheetId, path)
  },
  handouts: {
    get: () => ipcRenderer.invoke('handouts:get'),
    onChange: (cb) => subscribe<HandoutsState>('handouts:state', cb),
    act: (id, a) => ipcRenderer.invoke('handouts:act', id, a)
  },
  places: {
    offers: (cardId) => ipcRenderer.invoke('places:offers', cardId),
    sell: (cardId, item, count) => ipcRenderer.invoke('places:sell', cardId, item, count),
    album: () => ipcRenderer.invoke('places:album'),
    onAlbum: (cb) => subscribe<AlbumPage[]>('album:state', cb),
    buy: (cardId, ware, count) => ipcRenderer.invoke('places:buy', cardId, ware, count),
    pin: (mapId, edit) => ipcRenderer.invoke('places:pin', mapId, edit),
    page: (mapId, placeId) => ipcRenderer.invoke('places:page', mapId, placeId),
    note: (mapId, placeId, edit) => ipcRenderer.invoke('places:note', mapId, placeId, edit),
    route: (mapId, points) => ipcRenderer.invoke('places:route', mapId, points),
    onUnlocked: (cb) => subscribe<string[]>('maps:unlocked', cb)
  },
  loot: {
    move: (req) => ipcRenderer.invoke('loot:move', req),
    takeAll: (pileId, to) => ipcRenderer.invoke('loot:takeAll', pileId, to),
    split: (pileId, sheetIds) => ipcRenderer.invoke('loot:split', pileId, sheetIds),
    ask: (sheetId, itemId) => ipcRenderer.invoke('loot:ask', sheetId, itemId),
    study: (itemId, how) => ipcRenderer.invoke('loot:study', itemId, how),
    stash: (edit) => ipcRenderer.invoke('loot:stash', edit)
  },
  sessionZero: {
    get: () => ipcRenderer.invoke('sessionZero:get'),
    keep: (answers, closed) => ipcRenderer.invoke('sessionZero:keep', answers, closed),
    change: (answers) => ipcRenderer.invoke('sessionZero:change', answers),
    send: (answers, talk) => ipcRenderer.invoke('sessionZero:send', answers, talk)
  },
  houseRules: {
    get: () => ipcRenderer.invoke('houseRules:get'),
    act: (action) => ipcRenderer.invoke('houseRules:act', action)
  },
  options: {
    get: () => ipcRenderer.invoke('options:get'),
    set: (key, on) => ipcRenderer.invoke('options:set', key, on)
  },
  agents: {
    get: () => ipcRenderer.invoke('agents:get'),
    set: (role, agent) => ipcRenderer.invoke('agents:set', role, agent)
  },
  companies: {
    get: () => ipcRenderer.invoke('companies:get'),
    save: (file) => ipcRenderer.invoke('companies:save', file)
  },
  narrator: {
    status: () => ipcRenderer.invoke('narrator:status'),
    onStatus: (cb) => subscribe<import('../shared/narrator').NarratorStatus>('narrator:status', cb),
    setOn: (on) => ipcRenderer.invoke('narrator:set', on),
    prefs: (p) => ipcRenderer.send('narrator:prefs', p),
    sentence: (text, speed) => ipcRenderer.invoke('narrator:sentence', text, speed),
    testLog: () => ipcRenderer.invoke('narrator:testLog'),
    pronunciations: () => ipcRenderer.invoke('narrator:pronunciations'),
    setPronunciation: (p, world) => ipcRenderer.invoke('narrator:setPronunciation', p, world === true),
    deletePronunciation: (word, world) => ipcRenderer.invoke('narrator:deletePronunciation', word, world === true),
    voiceFor: (text, trying) => ipcRenderer.invoke('narrator:voiceFor', text, trying ?? null),
    lineSound: (text, word, nth, as) => ipcRenderer.invoke('narrator:lineSound', text, word, nth, as),
    lookalikes: (text) => ipcRenderer.invoke('narrator:lookalikes', text),
    explain: (req) => ipcRenderer.invoke('narrator:explain', req)
  },
  prose: {
    view: () => ipcRenderer.invoke('prose:view'),
    onChange: (cb) => subscribe<import('../shared/freshProse').ProseView>('prose:changed', cb),
    add: (phrase, max) => ipcRenderer.invoke('prose:add', phrase, max ?? null),
    remove: (phrase) => ipcRenderer.invoke('prose:remove', phrase),
    setMax: (phrase, max) => ipcRenderer.invoke('prose:setMax', phrase, max),
    accept: (phrase) => ipcRenderer.invoke('prose:accept', phrase),
    dismiss: (phrase) => ipcRenderer.invoke('prose:dismiss', phrase),
    scan: () => ipcRenderer.invoke('prose:scan')
  },
  art: {
    onSvg: (cb) => subscribe<{ id: string; svg: string; width: number; height: number }>('svg:render', cb),
    onRender: (cb) => subscribe<{ id: string; art: import('../shared/tokenArt').ArtRecipe }>('art:render', cb),
    onPaper: (cb) => subscribe<{ id: string; paper: import('../shared/handouts').HandoutView; pages?: number[] }>('paper:render', cb),
    onFilm: (cb) => subscribe<import('../shared/look').MoveFilmRequest>('move:film', cb),
    rendered: (id, png) => ipcRenderer.send('art:rendered', id, png),
    onSnapshot: (cb) => subscribe<import('../shared/look').MapSnapshotRequest>('map:snapshot', cb),
    snapshotDone: (id, answer) => ipcRenderer.send('map:snapshotted', id, answer)
  },
  onDiceThrow: (cb) => subscribe<DiceThrow>('dice:throw', cb),
  stage: {
    onCue: (cb) => {
      const off = subscribe<StageCue>('stage:cue', cb)
      ipcRenderer.send('stage:ready')
      return off
    },
    done: (id) => ipcRenderer.send('stage:done', id),
    control: (c) => ipcRenderer.send('stage:control', c),
    away: (away) => ipcRenderer.send('stage:away', !!away)
  },
  notes: {
    get: () => ipcRenderer.invoke('notes:get'),
    onChange: (cb) => subscribe<NotesState>('notes:state', cb),
    onTab: (cb) => subscribe<JournalTab>('notes:tab', cb),
    onReveal: (cb) => subscribe<string[]>('notes:reveal', cb),
    saveTab: (id, body, base) => ipcRenderer.invoke('notes:saveTab', id, body, base),
    toggleTask: (id, line, checked, base) => ipcRenderer.invoke('notes:toggleTask', id, line, checked, base),
    newTab: (title) => ipcRenderer.invoke('notes:newTab', title),
    npcNote: (id, edit) => ipcRenderer.invoke('notes:npcNote', id, edit)
  },
  sheets: {
    get: () => ipcRenderer.invoke('sheets:get'),
    onChange: (cb) => subscribe<SheetsState>('sheets:state', cb),
    act: (id, action) => ipcRenderer.invoke('sheets:act', id, action),
    restPreview: (id, rest) => ipcRenderer.invoke('sheets:restPreview', id, rest)
  },
  levelUp: {
    view: (id, req) => ipcRenderer.invoke('levelup:view', id, req),
    roll: (id, classId) => ipcRenderer.invoke('levelup:roll', id, classId),
    preview: (id, req) => ipcRenderer.invoke('levelup:preview', id, req),
    apply: (id, req) => ipcRenderer.invoke('levelup:apply', id, req),
    eidolon: (id, req) => ipcRenderer.invoke('levelup:eidolon', id, req)
  },
  eidolon: {
    view: (id, draft) => ipcRenderer.invoke('eidolon:view', id, draft ?? null),
    set: (id, draft, done) => ipcRenderer.invoke('eidolon:set', id, draft, done ?? false),
    setupView: (id, draft) => ipcRenderer.invoke('eidolon:setupView', id, draft ?? null),
    setup: (id, req) => ipcRenderer.invoke('eidolon:setup', id, req)
  },
  pf2eLevelUp: {
    view: (id, picks, mode) => ipcRenderer.invoke('pf2e:view', id, picks, mode ?? null),
    preview: (id, picks, mode) => ipcRenderer.invoke('pf2e:preview', id, picks, mode),
    apply: (id, picks, mode) => ipcRenderer.invoke('pf2e:apply', id, picks, mode)
  },
  rules: {
    available: () => ipcRenderer.invoke('rules:available'),
    info: () => ipcRenderer.invoke('rules:info'),
    lookup: (name, kind) => ipcRenderer.invoke('rules:lookup', name, kind ?? null),
    search: (q, kind) => ipcRenderer.invoke('rules:search', q, kind ?? null),
    spell: (name) => ipcRenderer.invoke('rules:spell', name),
    browse: (q) => ipcRenderer.invoke('rules:browse', q),
    entry: (id) => ipcRenderer.invoke('rules:entry', id)
  },
  world: {
    view: () => ipcRenderer.invoke('world:view'),
    search: (q) => ipcRenderer.invoke('world:search', q),
    read: (ref) => ipcRenderer.invoke('world:read', ref)
  },
  audio: {
    problem: (m) => ipcRenderer.send('audio:problem', String(m).slice(0, 400)),
    onProbe: (cb) => subscribe<{ id: string; files: { path: string; url: string }[] }>('audio:probe', cb),
    probed: (id, seconds) => ipcRenderer.send('audio:probed', id, seconds),
    recordedMusic: () => ipcRenderer.invoke('audio:recordedMusic'),
    library: () => ipcRenderer.invoke('audio:library'),
    onLibrary: (cb) => subscribe<LibraryView | null>('audio:library', cb)
  },
  dice: {
    get: () => ipcRenderer.invoke('dice:get'),
    save: (change) => ipcRenderer.invoke('dice:save', change),
    others: () => ipcRenderer.invoke('dice:others'),
    toss: (kinds) => ipcRenderer.invoke('dice:toss', kinds)
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    chooseAudioFolder: () => ipcRenderer.invoke('settings:chooseAudioFolder'),
    openAudioFolder: () => ipcRenderer.send('settings:openAudioFolder'),
    useSoundLibrary: (on) => ipcRenderer.invoke('settings:useSoundLibrary', on),
    showOriginalMusic: (on) => ipcRenderer.invoke('settings:showOriginalMusic', on),
    setPlayerName: (name) => ipcRenderer.invoke('settings:setPlayerName', name)
  },
  campaigns: {
    view: () => ipcRenderer.invoke('campaigns:view'),
    open: (dir) => ipcRenderer.invoke('campaigns:open', dir),
    openOther: () => ipcRenderer.invoke('campaigns:openOther'),
    create: (req) => ipcRenderer.invoke('campaigns:create', req),
    chooseParent: () => ipcRenderer.invoke('campaigns:chooseParent'),
    importFolder: () => ipcRenderer.invoke('campaigns:import'),
    restore: (file) => ipcRenderer.invoke('campaigns:restore', file ?? null),
    refreshBrief: () => ipcRenderer.invoke('campaigns:refreshBrief'),
    linkWorld: (name) => ipcRenderer.invoke('campaigns:linkWorld', name),
    openWorldsFolder: () => ipcRenderer.send('campaigns:openWorldsFolder'),
    delete: (dir) => ipcRenderer.invoke('campaigns:delete', dir)
  },
  safety: {
    get: () => ipcRenderer.invoke('safety:get'),
    onChange: (cb) => subscribe<import('../shared/safety').SafetyView>('safety:state', cb),
    recover: (file) => ipcRenderer.invoke('safety:recover', file),
    retry: () => ipcRenderer.invoke('safety:retry'),
    dismiss: (id) => ipcRenderer.send('safety:dismiss', id)
  },
  backup: {
    now: () => ipcRenderer.invoke('backup:now'),
    chooseFolder: () => ipcRenderer.invoke('backup:chooseFolder'),
    openFolder: () => ipcRenderer.send('backup:openFolder')
  },
  autosave: {
    set: (v) => ipcRenderer.invoke('autosave:set', v),
    now: () => ipcRenderer.invoke('autosave:now'),
    openFolder: () => ipcRenderer.send('autosave:openFolder')
  },
  downtime: {
    get: () => ipcRenderer.invoke('downtime:get'),
    onChange: (cb) => subscribe<import('../shared/downtime').DowntimeView>('downtime:state', cb),
    act: (action) => ipcRenderer.invoke('downtime:act', action)
  },
  calendar: {
    get: () => ipcRenderer.invoke('calendar:get'),
    onChange: (cb) => subscribe<import('../shared/calendar').CalendarView>('calendar:state', cb),
    act: (action) => ipcRenderer.invoke('calendar:act', action)
  },
  popouts: {
    get: () => ipcRenderer.invoke('popouts:get'),
    onChange: (cb) => subscribe<import('../shared/popouts').PopoutsState>('popouts:state', cb),
    open: (view, drag) => ipcRenderer.invoke('popouts:open', view, !!drag),
    dock: (view) => ipcRenderer.invoke('popouts:dock', view),
    dockAll: () => ipcRenderer.invoke('popouts:dockAll'),
    navigate: (nav) => ipcRenderer.send('popouts:navigate', nav),
    onNavigate: (cb) => subscribe<import('../shared/popouts').PopoutNav>('popouts:navigate', cb),
    focusMain: () => ipcRenderer.send('popouts:focusMain'),
    strip: (r) => ipcRenderer.send('popouts:strip', r),
    ask: (a) => ipcRenderer.invoke('popouts:ask', a),
    onAsk: (cb) => subscribe<{ id: string; ask: import('../shared/popouts').PopoutAsk }>('popouts:ask', cb),
    answer: (id, value) => ipcRenderer.send('popouts:answer', id, value),
    relay: (view, msg) => ipcRenderer.send('popouts:relay', view, msg),
    onMessage: (cb) => subscribe<import('../shared/popouts').PopoutMessage>('popouts:message', cb)
  },
  zoom: (factor) => webFrame.setZoomFactor(Math.min(2, Math.max(0.5, Number(factor) || 1))),
  attention: (flash) => ipcRenderer.invoke('app:attention', flash),
  openExternal: (url) => ipcRenderer.send('app:openExternal', url)
}

contextBridge.exposeInMainWorld('tabletop', api)
