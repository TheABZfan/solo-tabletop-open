import type { PopoutAsk, PopoutMessage, PopoutNav, PopoutView, PopoutsState } from './popouts'
import type { MapSnapshotAnswer, MapSnapshotRequest } from './look'
import type { LibraryView } from './sfxLibrary'
import type { RecordedSet } from './recordedMusic'
import type { LevelUpPreview, LevelUpReply, LevelUpRequest, LevelUpView, Pick as LevelUpPick } from './levelUp'
import type { EidolonSetupView, EidolonView } from './eidolon'
import type { EidolonRecord } from './eidolonRules'
import type { SheetClass } from './sheet'
import type { GmSessionView } from './gmSession'
import type { SceneView } from './scene'
import type { PlayerMarkInput } from './mapMarks'
import type { CombatView } from './combat'
import type { DiagonalRule } from './geometry'
import type { DiceBox, DiceSave, DiceView, DieContext } from './diceLook'
import type { DieKind } from './polyhedra'
import type { RolledTerm } from './dice'
import type { LogLine, StageControl, StageCue, StageState } from './stage'
import type { JournalTab, NotesResult, NotesState, NpcNoteEdit } from './notes'
import type { SheetAction, SheetResult, SheetsState } from './sheet'
import type { RulesHit, RulesLookup, SpellInfo } from './rules'
import type { SavedLoadout } from './loadouts'
import type { ArtRecipe } from './tokenArt'
import type { AudioView } from './audio'
import type { BriefStatus, CampaignsResult, CampaignsView, NewCampaignRequest } from './campaigns'
import type { RulesBrowseQuery, RulesBrowseResult, RulesInfo } from './rulesFacets'
import type { LoreHit, LoreRead, WorldView } from './world'
import type { LootState } from './loot'
import type { AgentId, AgentRole, AgentsView } from './agents'
import type { Likelihood, TableInfo, TableView } from './randomTables'
import type { Coin, RegionMapView, SceneCardView, TimeOfDay, ViewRef } from './places'

/** A logged roll, as kept in logs/dice.jsonl. */
export interface RollRecord {
  id: string
  time: string
  who: 'player' | 'gm'
  formula: string
  reason?: string
  terms: RolledTerm[]
  total: number
  breakdown: string
  secret: boolean
  /** A random table's or the oracle's answer for this roll (added once it is known). */
  result?: string
  tag?: 'table' | 'oracle'
}

/** One run of the physics: which dice moved, and their recorded poses (30 fps). */
export interface DiceThrowSegment {
  /** Indexes into the throw's dice list. */
  dice: number[]
  /** Each frame: x, y, z, qx, qy, qz, qw for each moving die, in order. */
  frames: number[][]
  /** Every knock heard, in order: when (s), which die, how fast it struck (cm/s), and the other die (-1: the table or a wall). */
  knocks: DiceKnock[]
}
export type DiceKnock = [at: number, die: number, speed: number, other: number]

/** Everything the window needs to replay a throw. */
export interface DiceThrow {
  /** The roll log entries this throw decides. */
  rollIds: string[]
  who: 'player' | 'gm'
  /** Each die, with what may change its look: the damage it rolls, the companion or the kind of creature rolling (only what the player can see), an NPC's own dice. */
  dice: DieContext[]
  /** Face value each die settled on (the physics' answer). */
  values: number[]
  segments: DiceThrowSegment[]
  fps: number
  tray: { width: number; depth: number }
  /** Set when a GM step is waiting for these dice to land (the window answers stage:done). */
  cueId?: string
}

/** A ruler or path the GM drew for the player. */
export interface GmPath {
  id: string
  points: string[]
  label?: string
  color?: string
  legs: number[]
  total: number
}

/** State the main process pushes to the renderer. Never contains hidden tokens or GM secrets. */
export interface TableState {
  campaignName: string
  campaignDir: string
  scene: SceneView | null
  sceneError: string | null
  mcpConnected: boolean
  combat: CombatView
  rolls: RollRecord[]
  paths: GmPath[]
  /** house: the house rules that are on (key to choice), for what the window itself shows. */
  rules: { diagonals: DiagonalRule; house?: Record<string, string> }
  stage: StageState
  /** The latest table log lines, oldest first. */
  log: LogLine[]
  /** Pictures for the tokens on screen, by id. */
  art: Record<string, ArtRecipe>
  /** What should be playing on the ambience and music channels. */
  audio: AudioView
  /** Scene cards and region maps: what's on show, and the unlocked maps. */
  places: PlacesState
  /** The player's oracle question waiting for the GM to judge the odds (null: none). */
  oracleWait?: string | null
  /** The roll the GM is asking the player for (null: none). */
  rollAsk?: import('./rollAsk').RollAskView | null
  /** The session zero form: waiting (open), put away (later), done; null in a campaign that never had one. */
  sessionZero?: import('./sessionZero').SessionZeroState | null
  /** How the campaign's AGENTS.md compares with the app's current GM brief. */
  brief: BriefStatus['state']
  /** Loot piles in reach, the party stash, and whether carrying weight is tracked. */
  loot: LootState
}

export interface PlacesState {
  view: ViewRef & { name?: string }
  card: SceneCardView | null
  region: RegionMapView | null
  maps: RegionMapView[]
  calendar: { day: number; time?: TimeOfDay }
  currency: Coin[]
}

export interface AppSettingsView {
  audioDir: string | null
  audioFiles: number
  /** The player's sound effects library: where it is, how many sounds were found, and whether it is on. */
  library: { folder: string; sounds: number; on: boolean } | null
  /** The player's music list shows the app's original music beside the recorded music. */
  originalMusic: boolean
  rulesDir: string | null
  /** What the GM calls the player; empty when they haven't said. */
  playerName: string
}

export interface ConsoleInfo {
  running: boolean
  error: string | null
}

/** Where loot is or goes: a pile (or the stash, id party-stash) or a sheet. */
export type LootSpot = { pile: string } | { sheet: string }

type ProseReply = ActionResult & { view: import('./freshProse').ProseView }
export interface ProseApi {
  view(): Promise<import('./freshProse').ProseView>
  onChange(cb: (v: import('./freshProse').ProseView) => void): () => void
  /** Mark a phrase as tired (max: how many uses in the GM's last 50 lines are fine; 0 or none = any use). */
  add(phrase: string, max?: number): Promise<ProseReply>
  remove(phrase: string): Promise<ProseReply>
  setMax(phrase: string, max: number): Promise<ProseReply>
  accept(phrase: string): Promise<ProseReply>
  dismiss(phrase: string): Promise<ProseReply>
  /** Look through the log for repeats now. */
  scan(): Promise<ProseReply>
}

export interface ActionResult {
  ok: boolean
  error?: string
}

/** How the player's walk went when foes on the way may strike. */
export interface MoveAnswer {
  /** Not moved yet: these may strike as they leave their reach. They say what they do. */
  provokes?: string[]
  /** They stand where they strike; the GM plays it and finishes the walk. */
  stopped?: { name: string; by: string; to: string }
}

export type InitiativeAction =
  | { type: 'next' }
  /** 2e: set the actions left (0–4) and/or the reaction on an entry. */
  | { type: 'actions'; id: string; actions?: number; reaction?: boolean }

export interface TabletopApi {
  /** Tabs popped out of the main window into windows of their own (other monitors). */
  popouts: {
    get(): Promise<PopoutsState>
    onChange(cb: (s: PopoutsState) => void): () => void
    /** Pop a tab out: drag true when a dragged tab was let go (it opens there, if that is outside the main window). */
    open(view: PopoutView, drag?: boolean): Promise<ActionResult>
    dock(view: PopoutView): Promise<ActionResult>
    dockAll(): Promise<ActionResult>
    /** Show a tab (and a sheet, card or page in it) wherever that tab is, bringing its window forward. */
    navigate(nav: PopoutNav): void
    onNavigate(cb: (nav: PopoutNav) => void): () => void
    focusMain(): void
    /** The main window's tab bar (CSS pixels): dragging a pop-out onto it docks it. */
    strip(r: { x: number; y: number; width: number; height: number } | null): void
    /** From a pop-out: aim an attack on the main window's map, or pick an option; null when skipped. */
    ask(a: PopoutAsk): Promise<string | null>
    /** In the main window: a pop-out's question, answered with answer(). */
    onAsk(cb: (req: { id: string; ask: PopoutAsk }) => void): () => void
    answer(id: string, value: string | null): void
    /** From the main window to a pop-out (a sheet change to highlight). */
    relay(view: PopoutView, msg: PopoutMessage): void
    onMessage(cb: (m: PopoutMessage) => void): () => void
  }
  getState(): Promise<TableState>
  onState(cb: (s: TableState) => void): () => void
  console: {
    start(cols: number, rows: number): Promise<ConsoleInfo>
    restart(cols: number, rows: number): Promise<ConsoleInfo>
    write(data: string): void
    resize(cols: number, rows: number): void
    onData(cb: (data: string) => void): () => void
    onExit(cb: (info: ConsoleInfo) => void): () => void
    /** The console (re)started, by the window or by the app (New session). */
    onStarted(cb: (info: ConsoleInfo) => void): () => void
  }
  /** The Player console: a second claude that plays the characters set to "AI player". */
  player: {
    start(cols: number, rows: number): Promise<ConsoleInfo>
    restart(cols: number, rows: number): Promise<ConsoleInfo>
    stop(): Promise<unknown>
    write(data: string): void
    resize(cols: number, rows: number): void
    onData(cb: (data: string) => void): () => void
    onExit(cb: (info: ConsoleInfo) => void): () => void
    onStarted(cb: (info: ConsoleInfo) => void): () => void
  }
  /** Who plays each character, and the Step relay between the GM and the Player. */
  aiPlayer: {
    get(): Promise<import('./aiPlayer').AiPlayerView | null>
    set(sheet: string, change: { who?: import('./aiPlayer').WhoPlays; note?: string }): Promise<{ ok: boolean; error?: string }>
    step(): Promise<unknown>
    cancel(): Promise<unknown>
    /** Auto: the AI player answers by itself whenever the GM has finished. Off at every start. */
    auto(on: boolean): Promise<unknown>
    /** What the AI player has written down: a notebook per character it plays, and its own. */
    notebooks(): Promise<{ key: string; name: string; text: string }[]>
    /** The player edits one of those notebooks (the whole text). */
    setNotebook(key: string, text: string): Promise<{ ok: boolean; error?: string }>
    /** How each AI-played character feels about people, one "Who: feeling" per line. */
    bonds(): Promise<{ key: string; name: string; text: string }[]>
    /** The player edits one character's bonds (the whole text). */
    setBonds(key: string, text: string): Promise<{ ok: boolean; error?: string }>
    /** A private word to the GM that the AI player never sees, nor the GM's answer to it. */
    whisper(text: string): Promise<{ ok: boolean; error?: string }>
    onState(cb: (v: import('./aiPlayer').AiPlayerView | null) => void): () => void
  }
  /** Updates without a full restart: "Update ready", Restart now, install on close, live swaps. */
  updates: {
    get(): Promise<import('./updates').UpdateView | null>
    restartNow(): Promise<{ ok: boolean; error?: string }>
    /** Install the version used before this one and open the campaign again. */
    goBack(): Promise<{ ok: boolean; error?: string }>
    /** Off: the waiting update is not installed when the app closes this time. */
    installOnClose(on: boolean): Promise<import('./updates').UpdateView | null>
    onState(cb: (v: import('./updates').UpdateView) => void): () => void
  }
  /** The GM's conversation: New session (hand-over) and the memory gauge. */
  gm: {
    get(): Promise<GmSessionView>
    newSession(): Promise<GmSessionView>
    cancelHandover(): Promise<GmSessionView>
    restartAnyway(): Promise<GmSessionView>
    onState(cb: (v: GmSessionView) => void): () => void
  }
  table: {
    /** Move one of the player's tokens. `path` lists the waypoints after the start, ending at the destination. */
    /** `past`: what they say about foes who may strike on the way ("go": risk it, "safe": they Disengaged). */
    moveToken(id: string, path: string[], past?: 'go' | 'safe'): Promise<ActionResult & MoveAnswer & { gm?: 'sent' | 'waiting' | 'off' | null }>
    roll(formula: string, reason?: string): Promise<ActionResult & { roll?: RollRecord }>
    initiative(action: InitiativeAction): Promise<ActionResult>
    /** End my turn: the turn passes and the GM is told. gm: typed to it now, waiting for it to be free, or its console is off. */
    endTurn(): Promise<ActionResult & { gm?: 'sent' | 'waiting' | 'off' | null }>
    /** House rules: lower the initiative of one of the player's to this number (free just after the roll, else for the turn), or keep it (null). */
    lowerInitiative(id: string, to: number | null): Promise<ActionResult & { gm?: 'sent' | 'waiting' | 'off' | null }>
    /** The player's movement this turn: a Dash (as far again), no Dash after all, or count from full again. */
    turnMove(what: 'dash' | 'undash' | 'reset'): Promise<ActionResult>
    /** Messages from the table waiting for the GM to be free: forget them, or type them now. */
    waiting(what: 'drop' | 'send'): void
    /** The player's own words to the GM from the map ("I look closely at the bar (D8)."). */
    tell(text: string): Promise<'sent' | 'waiting' | 'off'>
    setDiagonals(rule: DiagonalRule): Promise<ActionResult>
    /** The recorded track that started with this key has come to its end. */
    musicEnded(key: string): void
    /** The player picks the music from the Sound panel (a track like "combat-3" or "music:combat/fangs", a saved recipe, "file:<path>", or null to stop). */
    playMusic(ref: string | null): Promise<ActionResult>
    /** Next (1) or previous (-1) track in this list: in its order, or shuffled when Shuffle is on. */
    stepMusic(list: string[], dir: 1 | -1): Promise<ActionResult>
    /** The Loop and Shuffle buttons. */
    musicMode(loop: boolean, shuffle: boolean): Promise<ActionResult>
    /** "Keep my pick": while on, the GM's music changes are skipped. */
    holdMusic(on: boolean): Promise<ActionResult>
    /** Music besides the built-in sets: the campaign's saved music recipes and the files in the player's audio folder. */
    ownMusic(): Promise<{ ref: string; label: string; group: 'saved' | 'file' }[]>
    /** Open or close a door or window next to one of the player's tokens ("C4@1" for one on floor 1); without a side, the trapdoor on that square. open: how the door is now (it opened or closed). */
    door(cell: string, side?: 'n' | 'e' | 's' | 'w'): Promise<ActionResult & { open?: boolean }>
    /** Take linked stairs next to one of the player's tokens (the party nearby comes along). "C4@1": on floor 1. */
    stairs(cell: string): Promise<ActionResult>
    /** Take the roofs off the houses on the battlemap or put them back: all of them, or the house over one square. */
    roof(on: boolean, cell?: string): Promise<ActionResult>
    /** Play the effect of an attack or spell on the player's sheet, aimed at a token id or a square. */
    effect(sheetId: string, item: string, target: string, element?: string): Promise<ActionResult>
    /** The player's attack hit (or missed): class features they can add to it (Sneak Attack, a maneuver, Stunning Strike). */
    onRiders(cb: (offer: RiderOffer) => void): () => void
    /** One of the player's attack rolls landed: did it hit, and is there damage to roll? */
    onAttack(cb: (o: AttackOutcome) => void): () => void
    /** Change the picture of one of the player's tokens: a simple recipe, a picture already on the map, or null for the plain disc. */
    tokenArt(tokenId: string, choice: { recipe?: unknown; art?: string | null }): Promise<ActionResult>
    /** Raise (+feet) or lower (-feet) one of the player's tokens, or "land" it on the ground it stands on. */
    tokenElevation(tokenId: string, change: number | 'land'): Promise<ActionResult>
    /** Choose the token look of their character or a companion (kept on the sheet). */
    sheetLook(sheetId: string, choice: { recipe?: unknown; art?: string | null }): Promise<ActionResult>
    /** Take a weapon in hand, save a loadout (their own, or a correction), or take one off the row. */
    loadout(sheetId: string, choice: { hold: string } | { save: SavedLoadout } | { remove: string }): Promise<ActionResult>
    /** End a status their own character made (they drop Bless). */
    endStatus(id: string): Promise<ActionResult>
  }
  /** Shapes on the battlemap (cones, circles, rectangles, lines, custom outlines): markers the player puts down. */
  marks: {
    /** Put a shape down (x/y in squares from A1's corner, where it is now). Returns its id. */
    add(input: PlayerMarkInput): Promise<ActionResult & { id?: string }>
    /** Move, turn, resize, rename, recolour, or pin it to a token (token: null unpins it). */
    update(id: string, patch: Partial<Omit<PlayerMarkInput, 'kind'>>): Promise<ActionResult>
    remove(id: string): Promise<ActionResult>
    /** Remove every shape from this map. */
    clear(): Promise<ActionResult>
  }
  /** Random tables (public ones only) and the yes/no oracle. */
  randomTables: {
    list(): Promise<TableInfo[]>
    show(ref: string): Promise<TableView | null>
    /** Roll on a public table; text is the result. */
    roll(ref: string): Promise<ActionResult & { text?: string }>
    /** Ask the oracle; likelihood "gm" lets the GM judge the odds. */
    ask(question: string, likelihood: Likelihood | 'gm'): Promise<ActionResult & { text?: string }>
  }
  /** The GM's roll card: roll it, spend a reroll, suggest another skill, put it away. gm: whether the answer reached the GM. */
  rollAsk(id: string, a: import('./rollAsk').RollAskAction): Promise<ActionResult & { gm?: 'sent' | 'waiting' | 'off' | null }>
  /** Pictures in the campaign's images/ folder, and the portraits on sheets. */
  images: {
    get(): Promise<import('./images').ImagesState>
    onChange(cb: (s: import('./images').ImagesState) => void): () => void
    /** Put a picture in the folder (the window has shrunk a big one already). */
    add(name: string, bytes: Uint8Array): Promise<import('./images').AddImageResult>
    /** Move a picture to the Recycle Bin; sheets that showed it lose their portrait. */
    remove(path: string): Promise<ActionResult>
    openFolder(): void
    /** The portrait on their character's or a companion's sheet (null: none). */
    portrait(sheetId: string, path: string | null): Promise<ActionResult>
  }
  /** Letters and papers. */
  handouts: {
    get(): Promise<import('./handouts').HandoutsState>
    onChange(cb: (s: import('./handouts').HandoutsState) => void): () => void
    act(id: string, a: import('./handouts').HandoutAction): Promise<ActionResult & { gm?: 'sent' | 'waiting' | 'off' | null }>
  }
  places: {
    /** Buy from the shop on the scene card on show. */
    buy(cardId: string, ware: string, count: number): Promise<ActionResult & { text?: string }>
    /** What this shop gives for each thing on the player's sheet (each: null means ask the shopkeeper). */
    offers(cardId: string): Promise<import('./places').SellOffer[]>
    sell(cardId: string, item: string, count: number): Promise<ActionResult & { text?: string }>
    /** The scenes the player has been to, latest first. */
    album(): Promise<import('./album').AlbumPage[]>
    onAlbum(cb: (pages: import('./album').AlbumPage[]) => void): () => void
    /** Add or remove one of the player's notes pinned on a map. */
    pin(mapId: string, edit: { action: 'add'; x: number; y: number; text: string } | { action: 'delete'; index: number; was?: string }): Promise<ActionResult>
    /** What the player saw at a place on a map; null when it isn't their to see. */
    page(mapId: string, placeId: string): Promise<import('./places').PlacePage | null>
    /** Add or remove one of their notes about a place. */
    note(mapId: string, placeId: string, edit: import('./places').PlaceNoteEdit): Promise<ActionResult>
    /** Send the GM a route the player planned (points in miles). */
    route(mapId: string, points: { x: number; y: number }[]): Promise<ActionResult & { text?: string }>
    /** Map ids the GM just unlocked. */
    onUnlocked(cb: (ids: string[]) => void): () => void
  }
  art: {
    /** The main process asks the window to draw a picture (for the GM's preview). */
    onRender(cb: (req: { id: string; art: ArtRecipe }) => void): () => void
    /** The same for an SVG (scene card and map previews); answered with rendered(). */
    onSvg(cb: (req: { id: string; svg: string; width: number; height: number }) => void): () => void
    /** The same for a letter or paper. */
    onPaper(cb: (req: { id: string; paper: import('./handouts').HandoutView; pages?: number[] }) => void): () => void
    /** Stills of a signature move, for the GM who made it. */
    onFilm(cb: (req: import('./look').MoveFilmRequest) => void): () => void
    rendered(id: string, png: string | null): void
    /** The main process asks for a picture of a battlemap (the GM's look tool); answered with snapshotDone(). */
    onSnapshot(cb: (req: MapSnapshotRequest) => void): () => void
    snapshotDone(id: string, answer: MapSnapshotAnswer): void
  }
  onDiceThrow(cb: (t: DiceThrow) => void): () => void
  stage: {
    onCue(cb: (c: StageCue) => void): () => void
    done(id: string): void
    control(c: StageControl): void
    /** The player is on another tab than the Table (true) or back on it (false): the GM's map steps wait while they are away. */
    away(away: boolean): void
  }
  notes: {
    get(): Promise<NotesState>
    onChange(cb: (n: NotesState) => void): () => void
    /** One journal tab whose text changed (a session-log line, an edit): swap it in by id. */
    onTab(cb: (t: JournalTab) => void): () => void
    /** Card ids the GM just revealed. */
    onReveal(cb: (ids: string[]) => void): () => void
    saveTab(id: string, body: string, baseVersion: string | null): Promise<NotesResult>
    toggleTask(id: string, line: number, checked: boolean, baseVersion: string): Promise<NotesResult>
    newTab(title: string): Promise<NotesResult & { id?: string }>
    /** Add, change or delete one of the short notes on an NPC card. */
    npcNote(id: string, edit: NpcNoteEdit): Promise<NotesResult>
  }
  sheets: {
    get(): Promise<SheetsState>
    onChange(cb: (s: SheetsState) => void): () => void
    act(sheetId: string, action: SheetAction): Promise<SheetResult>
    restPreview(sheetId: string, rest: string): Promise<SheetResult>
  }
  loot: {
    /** Move items and/or coins (the player's drag and drop). */
    move(req: { from: LootSpot; to: LootSpot; items?: { id: string; qty?: number }[]; coins?: Record<string, number> | 'all' }): Promise<ActionResult & { text?: string }>
    takeAll(pileId: string, to: LootSpot): Promise<ActionResult & { text?: string }>
    split(pileId: string, sheetIds: string[]): Promise<ActionResult & { text?: string }>
    ask(sheetId: string, itemId: string): Promise<ActionResult & { text?: string }>
    study(itemId: string, how: 'rest' | 'identify'): Promise<ActionResult & { text?: string }>
    stash(edit: { op: 'add'; name: string; qty: number; weight?: number } | { op: 'qty'; id: string; qty: number } | { op: 'remove'; id: string }): Promise<ActionResult & { text?: string }>
  }
  /** The session zero form of a new campaign (campaign.json "sessionZero"). */
  sessionZero: {
    get(): Promise<import('./sessionZero').SessionZeroView | null>
    keep(answers: import('./sessionZero').Answers, closed: boolean): Promise<ActionResult>
    change(answers: import('./sessionZero').Answers): Promise<ActionResult>
    /** talk: skip the form, the GM asks in the chat. gm: whether it started, was told, will be told once free, or isn't running. */
    send(answers: import('./sessionZero').Answers, talk: boolean): Promise<ActionResult & { gm: 'started' | 'told' | 'waiting' | 'off' | null }>
  }
  /** Per-campaign switches (campaign.json "options"). */
  houseRules: {
    get(): Promise<import('./houseRules').HouseRulesView>
    act(action: import('./houseRules').HouseRuleAction): Promise<ActionResult & { view?: import('./houseRules').HouseRulesView }>
  }
  options: {
    get(): Promise<Record<string, boolean>>
    set(key: string, on: boolean): Promise<ActionResult>
  }
  /** Which coding agent runs the GM and the AI player (campaign.json "agents"). */
  agents: {
    get(): Promise<AgentsView>
    set(role: AgentRole, agent: AgentId): Promise<ActionResult & { view?: AgentsView }>
  }
  /** Company colours (companies.json): one look per company, a symbol per squad. */
  companies: {
    get(): Promise<import('./companies').CompaniesFile>
    save(file: import('./companies').CompaniesFile): Promise<ActionResult>
  }
  /** The narrator voice (src/main/narrator.ts). */
  narrator: import('./narrator').NarratorApi
  /** Fresh prose: the player's tired list and the scan's suggestions (src/main/freshProse.ts). */
  prose: ProseApi
  levelUp: {
    view(sheetId: string, req: { classId?: string; picks?: Record<string, LevelUpPick>; classes?: SheetClass[] }): Promise<LevelUpReply<LevelUpView>>
    /** Throw the HP die with the physics dice (once per level). */
    roll(sheetId: string, classId: string): Promise<LevelUpReply<number>>
    preview(sheetId: string, req: LevelUpRequest): Promise<LevelUpReply<LevelUpPreview>>
    apply(sheetId: string, req: LevelUpRequest): Promise<LevelUpReply<{ lines: string[]; kept: string[]; hpGain: number }>>
    /** The Summoner's Eidolon before and after this level (null: there is none, or nothing changes). */
    eidolon(sheetId: string, req: LevelUpRequest): Promise<LevelUpReply<EidolonView | null>>
  }
  /** An Eidolon's sheet: changing its aspects and gear, and setting one up for a Summoner. */
  eidolon: {
    view(sheetId: string, draft?: EidolonRecord): Promise<LevelUpReply<EidolonView>>
    /** done: the aspects are settled until the next Long Rest. */
    set(sheetId: string, draft: EidolonRecord, done?: boolean): Promise<LevelUpReply<{ lines: string[] }>>
    setupView(masterId: string, draft?: EidolonRecord): Promise<LevelUpReply<EidolonSetupView>>
    setup(masterId: string, req: { sheet?: string; name?: string; record: EidolonRecord }): Promise<LevelUpReply<{ sheetId: string; lines: string[] }>>
  }
  /** 2e's wizard: level up, or build a level 1 character on a sheet with no build yet. */
  pf2eLevelUp: {
    view(sheetId: string, picks: import('./pf2eBuild').Picks, mode?: 'build' | 'level'): Promise<LevelUpReply<import('./pf2eBuild').Pf2eWizardView>>
    preview(sheetId: string, picks: import('./pf2eBuild').Picks, mode: 'build' | 'level'): Promise<LevelUpReply<{ lines: string[]; hpGain: number }>>
    apply(sheetId: string, picks: import('./pf2eBuild').Picks, mode: 'build' | 'level'): Promise<LevelUpReply<{ lines: string[]; hpGain: number }>>
  }
  rules: {
    available(): Promise<boolean>
    /** The open campaign's library: its game family and browse groups (null: no library). */
    info(): Promise<RulesInfo | null>
    lookup(name: string, kind?: string): Promise<RulesLookup | null>
    search(query: string, kind?: string): Promise<RulesHit[]>
    spell(name: string): Promise<SpellInfo | null>
    browse(q: RulesBrowseQuery): Promise<RulesBrowseResult | null>
    entry(id: number): Promise<RulesLookup | null>
  }
  /** The Lore tab: the linked world's public lore. */
  world: {
    view(): Promise<WorldView>
    search(query: string): Promise<LoreHit[]>
    read(ref: string): Promise<LoreRead | null>
  }
  audio: {
    /** A sound couldn't play (bad file...): the GM hears about it. */
    problem(message: string): void
    /** The main process asks how long some of the player's files are. */
    onProbe(cb: (req: { id: string; files: { path: string; url: string }[] }) => void): () => void
    probed(id: string, seconds: Record<string, number>): void
    /** The recorded-instrument music (null: not on this PC, so the original music is all there is). */
    recordedMusic(): Promise<RecordedSet[] | null>
    /** The player's sound effects library: each name's files (null: off or not found). */
    library(): Promise<LibraryView | null>
    onLibrary(cb: (view: LibraryView | null) => void): () => void
  }
  dice: {
    get(): Promise<DiceView>
    /** Keep what changed; answers with everything as it now is. */
    save(change: DiceSave): Promise<DiceView>
    /** The other campaigns that have dice of their own, to copy them from. */
    others(): Promise<{ name: string; box: DiceBox }[]>
    /** Throw dice for the look of it: nothing is rolled at the table. */
    toss(kinds: DieKind[]): Promise<{ values: number[]; segments: DiceThrowSegment[]; fps: number } | null>
  }
  settings: {
    get(): Promise<AppSettingsView>
    chooseAudioFolder(): Promise<AppSettingsView>
    openAudioFolder(): void
    useSoundLibrary(on: boolean): Promise<AppSettingsView>
    showOriginalMusic(on: boolean): Promise<AppSettingsView>
    setPlayerName(name: string): Promise<AppSettingsView>
  }
  campaigns: {
    view(): Promise<CampaignsView>
    open(dir: string): Promise<CampaignsResult>
    openOther(): Promise<CampaignsResult>
    create(req: NewCampaignRequest): Promise<CampaignsResult>
    chooseParent(): Promise<string | null>
    importFolder(): Promise<CampaignsResult>
    restore(file?: string): Promise<CampaignsResult>
    refreshBrief(): Promise<CampaignsResult>
    /** Set the open campaign in a world (null: none). */
    linkWorld(name: string | null): Promise<CampaignsResult>
    openWorldsFolder(): void
    /** Move a campaign that is not open to the Recycle Bin (the dialog asks three times first). */
    delete(dir: string): Promise<CampaignsResult>
  }
  /** A campaign that couldn't be opened, damaged settings, and saves that failed. */
  safety: {
    get(): Promise<import('./safety').SafetyView>
    onChange(cb: (v: import('./safety').SafetyView) => void): () => void
    /** Open one of the campaign's autosaves or backups as a new copy. */
    recover(file: string): Promise<CampaignsResult>
    retry(): Promise<CampaignsResult>
    dismiss(id: 'trouble' | import('./safety').WarningId): void
  }
  backup: {
    now(): Promise<CampaignsResult>
    chooseFolder(): Promise<CampaignsResult>
    openFolder(): void
  }
  autosave: {
    set(v: { enabled?: boolean; minutes?: number }): Promise<CampaignsResult>
    now(): Promise<CampaignsResult>
    openFolder(): void
  }
  /** The optional Downtime module (an empty view while it is off). */
  downtime: {
    get(): Promise<import('./downtime').DowntimeView>
    onChange(cb: (v: import('./downtime').DowntimeView) => void): () => void
    act(action: import('./downtime').DowntimeAction): Promise<ActionResult & { message?: string }>
  }
  calendar: {
    get(): Promise<import('./calendar').CalendarView>
    onChange(cb: (v: import('./calendar').CalendarView) => void): () => void
    act(action: import('./calendar').CalendarAction): Promise<ActionResult & { message?: string }>
  }
  openExternal(url: string): void
  /** Everything in the window bigger or smaller (1 = normal). */
  zoom(factor: number): void
  /** The GM has finished: true when the player is looking at something else (then the taskbar button flashes, if asked). */
  attention(flash: boolean): Promise<boolean>
}

/** One of the player's attack rolls, once the dice have landed. "unknown": the GM says if it hits. */
export interface AttackOutcome {
  sheetId: string
  kind: 'attack' | 'spell'
  item: string
  name: string
  /** Who or what it was aimed at, when they aimed it on the map. */
  target?: { ref: string; name: string }
  total: number
  /** The d20 itself and the bonus on top. */
  nat: number | null
  outcome: 'hit' | 'crit' | 'miss' | 'unknown'
  /** Its damage dice, when it has any. */
  damage?: string
}

/** After the player's attack lands (or misses): the class features they can add, by name, and the creature it was at. */
export interface RiderOffer {
  sheetId: string
  target: string
  outcome: 'hit' | 'miss'
  options: string[]
}
