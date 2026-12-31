import { clockOf } from '../shared/places'
import type { Family } from '../shared/gameSystems'
import { EventEmitter } from 'node:events'
import path from 'node:path'
import { auraViews, checkAuraConcentration } from './tableAuras'
import { CampaignSchema, sceneView, type Scene, type SceneInput, type Token } from '../shared/scene'
import { CombatSchema, EMPTY_COMBAT, combatView, type Combat, type InitiativeEntry } from '../shared/combat'
import { EMPTY_STATUSES, StatusFileSchema } from '../shared/statuses'
import { checkStatusConcentration, playerEndStatus, statusChips } from './tableStatuses'
import type { DiagonalRule } from '../shared/geometry'
import type { GmPath, InitiativeAction, MoveAnswer, RollRecord, TableState } from '../shared/ipc'
import { JsonStore, TableError } from './jsonStore'
import { SceneStore } from './sceneStore'
import { exists } from './fileStore'
import { EventLog } from './eventLog'
import { cryptoRng, type Rng, type Thrower } from './dicePhysics'
import { Stage, type StageOptions } from './stage'
import { TableLog } from './tableLog'
import { Notes, type NoteEvent, type NotesChange } from './notes'
import type { LogLine } from '../shared/stage'
import { loadClasses } from './levelUpService'
import { Sheets, loadSystemSheet, type SheetChange } from './sheets'
import { isShown, type Sheet, type SheetResult } from '../shared/sheet'
import type { UndoEntry } from './sheetActions'
import { FogStore, type Area, type FogMark, type SightNow } from './fog'
import { ArtStore } from './tokenArtStore'
import { RIDER_RE, applyMounts, type Mount } from '../shared/mounts'
import { beastOfStatus } from '../shared/wildShape'
import { moonOn, worldDate, type WorldCalendar } from '../shared/calendar'
import { seasonOfWords } from '../shared/folk'
import { applyAutoSprites, applyBleeds, autoSprite, applyFacing, sideOfFacts, type TokenFactsIn } from '../shared/spriteRules'
import { applyLitSprites, type ArtRecipe } from '../shared/tokenArt'
import { AudioDesk } from './audio'
import type { SoundLibrary } from './soundLibrary'
import type { RecordedMusic } from './recordedMusic'
import { cardStore, handoutStore, mapStore, visitStore, type CardStore, type HandoutStore, type MapStore, type VisitStore } from './placesStore'
import type { RollAsk } from './rollAsk'
import { fillAlbum } from './album'
import { Images } from './images'
import { rollAskView } from './rollAsk'
import { placesView } from './places'
import { createScene, listScenes, sceneStore, scenePath } from './tableScenes'
import { TableSight } from './tableSight'
import { doorSquares, findDoor, playerDoor, setDoor, type DoorPatch, type Side } from './tableDoors'
import type { Way } from '../shared/openings'
import { generateScenes, moveToScene, playerStairs } from './tableLevels'
import type { GenerateOptions, Generated } from '../shared/mapgen'
import { DiceLooks } from './diceLooks'
import { Hands } from './hands'
import { TableDice, type RollRequest } from './tableDice'
import { houseRulesView } from './houseRules'
import { initiativeEnd, initiativeNext, initiativeSet, initiativeStart, playerInitiative, refillResources, turnStarted } from './tableCombat'
import { SheetUndo, describeSheets, linkedSheet, linkedState, sheetLook, tokenState } from './tableSheets'
import { applyCompanyLookToSheets, applyCompanyLooks, companiesStore, type CompanyStore } from './companies'
import { applyHands, dropLost, loadoutRow, playerLoadout, type LoadoutChoice } from './tableHands'
import { GmPaths } from './tablePaths'
import { playerRoof } from './tableMapLook'
import type { MagicItem } from '../shared/magicItems'
import { playerEffect, playerElevation, playerMove, playerSheetLook, playerTokenArt, type MoveAs, type PastFoes } from './tablePlayer'
import { describeTable } from './tableDescribe'
import { turnMoveView, type TurnMove } from './tableTurn'
import { markViews } from './tableMarks'
import { mapImageFile } from './assets'
import { lootStore, lootView, type LootStore } from './tableLoot'
import { campaignOption } from './campaignOptions'
import { carrying } from '../shared/loot'
import { TableLibrary, tableFolders } from './randomTables'

export { SCENE_ID_RE, scenePath } from './tableScenes'
export type { RollRequest } from './tableDice'

export interface TableOptions {
  rng?: Rng
  /** Throw the dice off the main thread (the app's worker). Left out (tests, or with rng): thrown here. */
  thrower?: Thrower
  playerName?: string
  stage?: StageOptions
  /** Folder with the game systems (systems/<id>/sheet.schema.json). */
  systemsDir?: string
  /** The player's own audio folder (null: none chosen). */
  audioDir?: () => string | null
  /** The player's sound effects library (null: none found). */
  soundLibrary?: () => SoundLibrary | null
  /** The recorded-instrument music (null: not on this PC). */
  recordedMusic?: () => RecordedMusic | null
  /** The folder of the world this campaign is set in (null: none). */
  worldRoot?: () => string | null
  /** The folder with every campaign (for sprites another campaign made ahead). */
  campaignsDir?: () => string | null
  /** Item weights from the rules library (for loot the GM gives no weight). */
  itemWeights?: () => Promise<Map<string, number> | null>
  itemPrices?: () => Promise<Map<string, number> | null>
  /** Every magic item in the rules library, for magic item draws (null: no library). */
  magicItems?: () => Promise<MagicItem[] | null>
}

const sideOfAttitude = (a: string | undefined): 'ally' | 'enemy' | 'neutral' | undefined => (a === 'friendly' ? 'ally' : a === 'hostile' ? 'enemy' : a === 'neutral' ? 'neutral' : undefined)

/**
 * Everything on the table for one open campaign: the current scene, combat, dice and
 * the player's event log. No Electron here, so it can be tested directly.
 * Events: 'change' (state changed), 'throw' (a public dice throw to animate).
 *
 * The work is done in the table*.ts helper modules (scenes, sight and fog, doors, dice,
 * combat, sheets and undo, GM paths, the player's own actions, the GM's description); this class
 * holds the stores and keeps the public methods in one place.
 */
export class Table extends EventEmitter {
  readonly campaign: JsonStore<typeof CampaignSchema>
  readonly combat: JsonStore<typeof CombatSchema>
  /** Lasting spells and conditions (statuses.json). */
  readonly statuses: JsonStore<typeof StatusFileSchema>
  /** Statuses being ended because their caster's sheet stopped concentrating (so it happens once). */
  readonly statusEnding = new Set<string>()
  readonly events: EventLog
  readonly stage: Stage
  readonly log: TableLog
  /** The last look for zones whose caster stopped concentrating; closing waits for it. */
  private auraCheck: Promise<void> = Promise.resolve()
  readonly notes: Notes
  readonly sheets: Sheets
  readonly art: ArtStore
  /** Company colours (companies.json): one look for a company's tokens, a symbol per squad. */
  readonly companies: CompanyStore
  readonly audio: AudioDesk
  readonly cards: CardStore
  /** Random tables: the campaign's own, the world's and the app's. */
  readonly randomTables: TableLibrary
  /** The player's oracle question waiting for the GM to judge the odds. */
  oracleWait: string | null = null
  /** How far the creature whose turn it is has walked (forgotten when the turn passes). */
  turnMove: TurnMove | null = null
  readonly maps: MapStore
  /** Letters and papers the player's character can hold. */
  readonly handouts: HandoutStore
  /** Scenes they have been to (the album on the Maps tab). */
  readonly visits: VisitStore
  /** Pictures the player puts in the campaign's images/ folder. */
  readonly images: Images
  /** The papers on their screen, in the order they came: a new one never pushes out one they haven't dealt with. */
  handoutPile: string[] = []
  /** The roll the GM has asked the player for. */
  rollAsk: RollAsk | null = null
  readonly loot: LootStore
  scenes: SceneStore
  fog: FogStore
  private readonly sight: TableSight
  private readonly undo = new SheetUndo()
  private readonly paths = new GmPaths()
  private readonly dice: TableDice
  /** The campaign's own dice looks, and the NPCs'. */
  readonly diceLooks: DiceLooks
  /** Who writes how (the GM's secret). */
  readonly hands: Hands
  private systemsDir?: string
  readonly playerName: string
  /** The folder of the campaign's world, if it has one. */
  readonly worldRoot: () => string | null
  /** Item weights from the rules library, if there is one. */
  readonly itemWeights: () => Promise<Map<string, number> | null>
  /** What things cost new, each, in copper, from the rules library's equipment lists. */
  readonly itemPrices: () => Promise<Map<string, number> | null>
  /** Every magic item in the rules library, if there is one. */
  readonly magicItems: () => Promise<MagicItem[] | null>

  private constructor(
    readonly dir: string,
    opts: TableOptions
  ) {
    super()
    this.sight = new TableSight(this)
    this.dice = new TableDice(opts.rng ?? cryptoRng, opts.rng ? undefined : opts.thrower)
    this.diceLooks = new DiceLooks(dir)
    this.hands = new Hands(dir)
    this.playerName = opts.playerName ?? 'The player'
    this.worldRoot = opts.worldRoot ?? (() => null)
    this.itemWeights = opts.itemWeights ?? (() => Promise.resolve(null))
    this.itemPrices = opts.itemPrices ?? (() => Promise.resolve(null))
    this.magicItems = opts.magicItems ?? (() => Promise.resolve(null))
    this.campaign = new JsonStore(path.join(dir, 'campaign.json'), CampaignSchema)
    this.combat = new JsonStore(path.join(dir, 'combat.json'), CombatSchema, {
      whenMissing: () => structuredClone(EMPTY_COMBAT)
    })
    this.statuses = new JsonStore(path.join(dir, 'statuses.json'), StatusFileSchema, {
      whenMissing: () => structuredClone(EMPTY_STATUSES)
    })
    this.events = new EventLog(dir)
    this.notes = new Notes(dir, this.playerName)
    this.log = new TableLog(dir, (line) => this.notes.appendSessionLine(line))
    this.stage = new Stage((kind, text) => this.logLine('gm', kind, text), opts.stage)
    this.stage.on('change', () => this.emit('change'))
    // Passes on which tab changed when only one tab's text did (the window then gets just that tab).
    this.notes.on('change', (c?: NotesChange) => this.emit('notes', c))
    // A revealed card can be linked from a token: the map needs the new view too.
    this.notes.npcs.on('change', () => this.emit('change'))
    this.scenes = new SceneStore(path.join(dir, 'scenes', 'none.json'))
    this.fog = new FogStore(path.join(dir, 'scenes', 'none.fog.json'))
    this.sheets = new Sheets(path.join(dir, 'sheets'), null)
    this.sheets.afterChange = (before, after) => dropLost(this, before, after)
    // Linked tokens show the sheet's HP and conditions, so the map changes too.
    this.sheets.on('change', () => {
      // A caster who stops concentrating drops their aura.
      this.auraCheck = this.auraCheck.then(() => checkAuraConcentration(this)).catch((err) => console.error('auras', err))
      checkStatusConcentration(this)
      this.emit('sheets')
      this.emit('change')
    })
    this.systemsDir = opts.systemsDir
    this.audio = new AudioDesk(dir, opts.audioDir ?? (() => null), opts.soundLibrary ?? (() => null), opts.recordedMusic)
    this.cards = cardStore(dir)
    this.maps = mapStore(dir)
    this.handouts = handoutStore(dir)
    this.visits = visitStore(dir)
    this.images = new Images(dir, this.events, this.playerName)
    this.images.on('change', () => this.emit('images'))
    this.loot = lootStore(dir)
    this.loot.on('change', () => this.emit('change'))
    this.cards.on('change', () => this.emit('change'))
    this.notes.today = () => this.campaign.current?.day ?? 1
    this.maps.on('change', () => this.emit('change'))
    this.handouts.on('change', () => this.emit('handouts'))
    this.visits.on('change', () => this.emit('album'))
    this.art = new ArtStore(path.join(dir, 'tokens'), path.join(dir, 'gm-secrets', 'looks'), 'tokens', opts.campaignsDir)
    this.randomTables = new TableLibrary(() =>
      tableFolders({ campaignDir: dir, systemsDir: this.systemsDir, system: this.campaign.current?.system, worldRoot: this.worldRoot() })
    )
    this.art.on('change', () => this.emit('change'))
    this.companies = companiesStore(dir)
    this.companies.on('change', () => {
      this.emit('sheets')
      this.emit('change')
    })
  }

  /** A region map picture must be a picture in the campaign folder, or (world:…) in the world's folder, and not secret. */
  async checkMapImage(ref: string): Promise<void> {
    if (/^world:/i.test(ref) && !this.worldRoot()) throw new TableError("This campaign isn't linked to a world, so world: pictures can't be used.")
    if (!mapImageFile(this.dir, this.worldRoot(), ref))
      throw new TableError(`"${ref}" is not a picture the map can use: a .png, .jpg or .webp in the campaign folder, or "world:<file>" in the world folder (not in gm-secrets or GM only).`)
  }

  /** Add a line to the table log (and the session log). */
  async logLine(who: LogLine['who'], kind: LogLine['kind'], text: string): Promise<void> {
    await this.log.append(who, kind, text)
    this.emit('change')
  }

  /** Something the player did that the GM should hear about. */
  async noteEvent(e: NoteEvent | undefined): Promise<void> {
    if (e) await this.events.append(e.type, e.text)
  }

  static async open(dir: string, opts: TableOptions = {}): Promise<Table> {
    const t = new Table(dir, opts)
    await t.campaign.load()
    if (!t.campaign.current) throw new TableError(t.campaign.lastError ?? 'campaign.json could not be read.')
    await t.combat.load()
    await t.statuses.load()
    await t.events.load()
    await t.log.load()
    await t.notes.load()
    if (t.systemsDir) {
      const { system, problem } = await loadSystemSheet(path.join(t.systemsDir, t.campaign.current.system, 'sheet.schema.json'))
      t.sheets.setSystem(system, problem)
    }
    await t.sheets.load()
    // Eidolons follow the class files: a new version of the rules reaches the ones already in play.
    if (t.sheets.system?.layouts.eidolon && t.sheets.list().some((s) => s.eidolon || (s.kind === 'pc' && s.classes?.length))) {
      await loadClasses(t)
      await t.sheets.followRules()
    }
    await t.art.load()
    await t.companies.load()
    await t.audio.load()
    await t.cards.load()
    await t.maps.load()
    await t.handouts.load()
    await t.visits.load()
    await t.loot.load()
    await t.dice.load(dir)
    await t.diceLooks.load()
    await t.hands.store.load()
    t.scenes = await t.openScene(t.campaign.current.currentScene)
    t.fog = await t.openFog(t.scenes)
    await t.explore()
    t.campaign.on('change', () => void t.followCampaign())
    t.combat.on('change', () => t.emit('change'))
    t.statuses.on('change', () => t.emit('change'))
    return t
  }

  /** Start watching files (the app does this; tests may skip it). */
  async watch(): Promise<void> {
    await this.campaign.watch()
    await this.combat.watch()
    await this.statuses.watch()
    await this.scenes.watch()
    await this.fog.watch()
    await this.notes.watch()
    await this.sheets.watch()
    await this.art.watch()
    await this.companies.watch()
    await this.cards.watch()
    await this.maps.watch()
    await this.handouts.watch()
    await this.visits.watch()
    await fillAlbum(this).catch((err) => console.error('[album]', err))
    await this.loot.watch()
    await this.images.watch()
  }

  async close(): Promise<void> {
    await this.auraCheck
    await this.log.settled()
    await this.campaign.close()
    await this.combat.close()
    await this.statuses.close()
    await this.scenes.close()
    await this.fog.close()
    await this.notes.close()
    await this.sheets.close()
    await this.art.close()
    await this.companies.close()
    await this.cards.close()
    await this.maps.close()
    await this.handouts.close()
    await this.visits.close()
    await this.loot.close()
    await this.images.close()
    this.stage.control({ type: 'skip' })
    this.stage.setPresenter(null)
    this.removeAllListeners()
  }

  private async openScene(id: string): Promise<SceneStore> {
    const store = new SceneStore(scenePath(this.dir, id))
    await store.load()
    store.on('change', () => {
      this.emit('change')
      void this.explore()
    })
    return store
  }

  private async openFog(scenes: SceneStore): Promise<FogStore> {
    const fog = new FogStore(scenes.file.replace(/.json$/i, '.fog.json'))
    await fog.load()
    fog.on('change', () => this.emit('change'))
    return fog
  }

  /** campaign.json was edited by someone else: switch scenes if it names another one. */
  private async followCampaign(): Promise<void> {
    const want = this.campaign.current?.currentScene
    if (want && this.scenes.file !== scenePath(this.dir, want)) await this.switchTo(want, true)
    this.emit('change')
  }

  private async switchTo(id: string, watching: boolean): Promise<void> {
    const old = this.scenes
    const oldFog = this.fog
    this.scenes = await this.openScene(id)
    this.fog = await this.openFog(this.scenes)
    await old.close()
    old.removeAllListeners()
    await oldFog.close()
    oldFog.removeAllListeners()
    if (watching) {
      await this.scenes.watch()
      await this.fog.watch()
    }
    await this.explore()
    this.paths.list = []
    this.emit('change')
  }

  get rule(): DiagonalRule {
    return this.campaign.current?.rules.diagonals ?? '5'
  }

  get scene(): Scene | null {
    return this.scenes.current
  }

  /** State for the window. Hidden tokens, hidden initiative entries and GM notes are left out. */
  view(): Omit<TableState, 'mcpConnected' | 'campaignDir' | 'brief'> {
    const scene = this.scenes.current ? sceneView(
            this.scenes.current,
            this.notes.revealed(),
            (id) => this.linkedState(id),
            new Set(this.sheets.list().filter(isShown).map((s) => s.id.toLowerCase())),
            this.sight.viewOptions()
          ) : null
    if (scene) {
      // The map stands in the campaign's hour and weather, unless the GM gave it its own.
      const now = clockOf(this.campaign.current)
      scene.look = { ...(now.time ? { time: now.time } : {}), ...(now.weather ? { weather: now.weather } : {}), ...scene.look }
    }
    if (scene && this.scenes.current?.auras?.length) {
      const auras = auraViews(this, this.sightNow())
      if (auras.length) scene.auras = auras
    }
    // Shapes on the map (cones, circles, custom outlines), with who the player can see inside.
    if (scene && this.scenes.current?.marks?.length) {
      const marks = markViews(this, this.sightNow())
      if (marks.length) scene.marks = marks
    }
    // Lasting spell looks (Haste, Shield, Mirror Image...) on the tokens they are on.
    const beasts = new Map<string, string>()
    if (scene) {
      const looks = new Map<string, string[]>()
      for (const st of this.statuses.current?.statuses ?? []) {
        if (!st.look || st.hidden) continue
        for (const tg of st.targets) {
          const tokId = tg.token ?? (tg.sheet ? this.scene?.tokens.find((x) => x.sheet?.toLowerCase() === tg.sheet!.toLowerCase())?.id : undefined)
          if (!tokId) continue
          // The fallen mind no challenge.
          const fallen = st.look.startsWith('challenged') && this.scene?.tokens.find((x) => x.id === tokId)
          if (fallen && this.tokenState(fallen).hp?.current === 0) continue
          const beast = st.look.startsWith('wildshape') ? beastOfStatus(st.name) : undefined
          if (beast) beasts.set(tokId, beast)
          const list = looks.get(tokId) ?? []
          // A challenge points to whoever gave it, as long as the player sees them.
          const by = st.look.startsWith('challenged') ? st.caster?.token : undefined
          const look = by && scene.tokens.some((x) => x.id === by) ? `${st.look}:@${by}` : st.look
          if (!list.includes(look)) list.push(look)
          looks.set(tokId, list)
        }
      }
      if (looks.size) scene.tokens = scene.tokens.map((tk) => (looks.has(tk.id) ? { ...tk, looks: looks.get(tk.id)! } : tk))
    }
    // Pictures only for the tokens the player can see.
    const art: Record<string, ArtRecipe> = {}
    for (const t of scene?.tokens ?? []) {
      const a = t.art ? this.art.get(t.art) : undefined
      if (a) art[a.id] = a.art
    }
    // Every token wears a sprite (spriteRules.ts), then company colours go on top.
    if (scene) applyAutoSprites(scene, art, (id) => this.spriteFacts(id), (name) => this.art.forName(name))
    // The weapon in hand (loadouts.ts).
    if (scene) applyHands(this, scene, art)
    // Wild Shape: the druid wears the beast's sprite while the form lasts.
    if (scene && beasts.size) scene.tokens = scene.tokens.map((tk) => {
      const beast = beasts.get(tk.id)
      if (!beast) return tk
      const f = this.spriteFacts(tk.id)
      const sprite = autoSprite({ name: beast, kind: 'beast', owner: f?.owner ?? 'gm', side: f?.side ?? (f?.owner === 'player' || f?.companion ? 'party' : undefined) })
      const key = `wildshape-${beast.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${sprite.side}`
      art[key] = sprite
      return { ...tk, art: key }
    })
    // Tokens that haven't turned yet face the nearest foe.
    if (scene) applyFacing(scene, (id) => sideOfFacts(this.spriteFacts(id)))
    if (scene) applyCompanyLooks(this.companies.current, scene, art)
    if (scene) applyBleeds(scene, art, (id) => (beasts.has(id) ? undefined : this.spriteFacts(id)))
    // Riders sit on their horses.
    if (scene) applyMounts(scene, art, (id) => this.mountOf(id))
    if (scene) applyLitSprites(scene, art)
    const places = placesView(this)
    return {
      art,
      campaignName: this.campaign.current?.name ?? '',
      scene,
      sceneError: this.scenes.lastError ?? this.combat.lastError ?? this.campaign.lastError,
      combat: (() => {
        const c = this.combat.current ?? EMPTY_COMBAT
        const v = combatView(c)
        if (!v.active) return v
        const chips = statusChips(this, c.entries)
        const move = turnMoveView(this)
        return { ...v, ...(move ? { move } : {}), entries: v.entries.map((e) => (chips[e.id] ? { ...e, statuses: chips[e.id] } : e)) }
      })(),
      rolls: this.dice.recent.filter((r) => !r.secret),
      paths: this.paths.list,
      rules: { diagonals: this.rule, house: houseRulesView(this).rules },
      stage: this.stage.state(),
      log: this.log.recent(200),
      audio: this.audio.view(),
      places,
      loot: lootView(this),
      oracleWait: this.oracleWait,
      rollAsk: rollAskView(this)
    }
  }

  /** File problems the GM should hear about. */
  problems(): string[] {
    return [this.scenes.lastError, this.fog.lastError, this.combat.lastError, this.statuses.lastError, this.campaign.lastError, ...this.sheets.problems(), ...this.art.problems(), this.companies.lastError, this.audio.problem, ...this.cards.problems(), ...this.maps.problems(), ...this.handouts.problems(), ...this.visits.problems(), ...this.loot.problems(), this.diceLooks.campaign.lastError, this.diceLooks.npcs.lastError, this.hands.store.lastError].filter((x): x is string => !!x)
  }

  // ---------------------------------------------------------------- sheets (tableSheets.ts)

  /** The sheet a token is linked to, if any. */
  linkedSheet(t: Token): Sheet | undefined {
    return linkedSheet(this, t)
  }

  /** HP and conditions a linked token shows (from its sheet). */
  /** What the sprite rules need to know about a token. */
  /** A token's horse: its own mount, or a plain horse for a token named as a rider ("Blacks Rider 2"). */
  mountOf(id: string): Mount | undefined {
    const t = this.scenes.current?.tokens.find((x) => x.id === id)
    if (!t) return undefined
    return t.mount ?? (RIDER_RE.test(t.name) ? { kind: 'horse' } : undefined)
  }

  private wearCalendar: (() => WorldCalendar) | null = null

  /** The campaign calendar townsfolk dress by and the moon goes by (set once the calendar is read). */
  setWearCalendar(cal: () => WorldCalendar): void {
    this.wearCalendar = cal
    this.emit('change')
  }

  /** How the moon stands tonight by the campaign's calendar (0 new, 0.5 full), once the calendar is read. */
  moon(): number | undefined {
    return this.wearCalendar ? moonOn(this.campaign.current?.day ?? 1, this.wearCalendar()) : undefined
  }

  /** The season townsfolk dress for: spring, summer, autumn or winter, from the calendar's season name (else none). */
  wearSeason(): string | undefined {
    if (!this.wearCalendar) return undefined
    try {
      const name = worldDate(this.campaign.current?.day ?? 1, this.wearCalendar()).season?.name
      return name ? seasonOfWords(name) : undefined
    } catch {
      return undefined
    }
  }

  spriteFacts(id: string): TokenFactsIn | undefined {
    const t = this.scenes.current?.tokens.find((x) => x.id === id)
    if (!t) return undefined
    const l = t.sheet ? this.linkedState(t.sheet) : undefined
    const card = t.npc ? this.notes.cachedCard(t.npc) : undefined
    return {
      name: t.name,
      owner: t.owner,
      side: t.side ?? sideOfAttitude(card?.attitude),
      kind: t.kind,
      bleeds: t.bleeds,
      keepPicture: t.keepPicture,
      description: t.description,
      sheetLook: !!l?.look,
      companion: l?.kind === 'companion',
      npcLook: card ? [...card.tags, card.body.slice(0, 240)].join(' ') : undefined,
      ancestry: sheetAncestry(t.sheet ? this.sheets.find(t.sheet) : undefined),
      attacks: sheetAttacks(t.sheet ? this.sheets.find(t.sheet) : undefined),
      season: this.wearSeason()
    }
  }

  linkedState(sheetId: string): { hp: { current: number; max: number; temp?: number }; conditions: string[]; kind: string; look?: string } | undefined {
    return linkedState(this, sheetId)
  }

  /** A token's HP and conditions, from its sheet when it has one. */
  tokenState(t: Token): { hp?: { current: number; max: number; temp?: number }; conditions: string[] } {
    return tokenState(this, t)
  }

  /** What the player's last sheet change was, for the Undo button. */
  undoLabel(): string | null {
    return this.undo.label()
  }

  /** Which rules the table follows (from the system's sheet schema): dnd5e or pf2e. */
  family(): Family {
    return this.sheets.system?.family ?? 'dnd5e'
  }

  /** A new systems folder (an update swapped in while the app runs): the sheet layout is read again from it. */
  async setSystemsDir(dir: string): Promise<void> {
    this.systemsDir = dir
    const sys = this.campaign.current?.system
    if (sys) {
      const { system, problem } = await loadSystemSheet(path.join(dir, sys, 'sheet.schema.json'))
      this.sheets.setSystem(system, problem)
      this.emit('sheets')
    }
  }

  /** The open campaign's game-system folder (systems/<id>), or null when it isn't known. */
  systemDir(): string | null {
    const sys = this.campaign.current?.system
    return this.systemsDir && sys ? path.join(this.systemsDir, sys) : null
  }

  /** Folders of class files, later ones winning: the system's own, the world's, the campaign's. */
  classFolders(): { scope: 'system' | 'world' | 'campaign'; dir: string }[] {
    const out: { scope: 'system' | 'world' | 'campaign'; dir: string }[] = []
    const sys = this.campaign.current?.system
    if (this.systemsDir && sys) out.push({ scope: 'system', dir: path.join(this.systemsDir, sys, 'classes') })
    const w = this.worldRoot()
    if (w) out.push({ scope: 'world', dir: path.join(w, 'classes') })
    out.push({ scope: 'campaign', dir: path.join(this.dir, 'classes') })
    return out
  }

  sheetsView(): ReturnType<Sheets['view']> {
    const v = this.sheets.view(this.undoLabel())
    // The token picture chosen for each character, for the preview on its sheet.
    for (const sv of v.sheets) {
      const s = this.sheets.find(sv.id)
      const look = s ? sheetLook(this, s) : undefined
      const a = look ? this.art.get(look) : undefined
      if (a) sv.tokenArt = a.art
      const row = s ? loadoutRow(this, s) : undefined
      if (row) {
        sv.loadouts = row.loadouts
        if (a) sv.tokenArt = row.now
      }
      // Wearing a sprite: offer the disc look kept from before, so the player can switch back.
      const disc = a?.art.kind === 'creature' ? this.art.get(`look-${sv.id.toLowerCase().replace(/[^a-z0-9_-]/g, '-')}`.slice(0, 64)) : undefined
      if (disc?.art.kind === 'svg') sv.discLook = disc.art
    }
    applyCompanyLookToSheets(this.companies.current, v.sheets)
    // Carried weight against capacity, when the campaign tracks it.
    if (campaignOption(this, 'encumbrance')) {
      for (const sv of v.sheets) {
        const s = this.sheets.find(sv.id)
        const c = s ? carrying(s, this.sheets.system) : null
        if (c) sv.carrying = c
      }
    }
    return v
  }

  /** Remember one of the player's loot moves for Undo (it may touch several sheets and piles). */
  pushUndo(entry: UndoEntry): void {
    this.undo.push(this, entry)
  }

  /**
   * After one of the player's sheet changes: remember it for Undo, tell the GM, and (for things that
   * happen at the table, like spending or HP) write a line in the table log.
   */
  sheetDone(ch: SheetChange, eventText: string, undoLabel: string, logText: string | null, restore?: UndoEntry['restore'], more?: UndoEntry['more']): Promise<void> {
    return this.undo.done(this, ch, eventText, undoLabel, logText, restore, more)
  }

  undoSheet(): Promise<SheetResult> {
    return this.undo.undo(this)
  }

  /** Short list of sheets for the GM's table description. */
  describeSheets(): string[] {
    return describeSheets(this)
  }

  // ---------------------------------------------------------------- scenes (tableScenes.ts)

  listScenes(): Promise<{ id: string; name: string; current: boolean }[]> {
    return listScenes(this)
  }

  async setScene(id: string): Promise<void> {
    const file = scenePath(this.dir, id)
    if (!(await exists(file))) {
      const ids = (await this.listScenes()).map((s) => s.id).join(', ')
      throw new TableError(`There is no scene "${id}". Scenes: ${ids || 'none'}.`)
    }
    if (file !== this.scenes.file) await this.switchTo(id, true)
    await this.campaign.update((c) => ({ next: { ...c, currentScene: id }, result: null }))
  }

  createScene(scene: SceneInput, opts: { overwrite?: boolean; switchTo?: boolean } = {}): Promise<Scene> {
    return createScene(this, scene, opts)
  }

  /** A scene store for another scene, or the current one. Close it if it isn't the current one. */
  sceneStore(id?: string): Promise<{ store: SceneStore; temporary: boolean }> {
    return sceneStore(this, id)
  }

  // ---------------------------------------------------------------- fog and sight (tableSight.ts)

  /** Fog settings of the current scene, or null when fog is off. */
  get fogOn(): TableSight['fogOn'] {
    return this.sight.fogOn
  }

  /** Does this token give the party sight? Player tokens do; companions too unless the scene says only the player's. */
  isViewer(t: Token): boolean {
    return this.sight.isViewer(t)
  }

  /** What the party sees now (null when fog is off). Cached until something that matters changes. */
  sightNow(positions?: Map<string, string>): SightNow | null {
    return this.sight.sightNow(positions)
  }

  /** Can the player see this token? (Hidden tokens never; with fog, only when one of its squares is in sight.) */
  canSee(t: Token, now: SightNow | null = this.sightNow()): boolean {
    return this.sight.canSee(t, now)
  }

  /** Would the player see this token standing on that square? */
  canSeeAt(t: Token, cell: string, now: SightNow | null = this.sightNow()): boolean {
    return this.canSee({ ...t, cell }, now)
  }

  /**
   * Mark what the party sees as explored (and saved). `walks` are token paths just walked:
   * every square on the way counts, not only where they stopped.
   */
  explore(walks: { tokenId: string; path: string[] }[] = []): Promise<void> {
    return this.sight.explore(walks)
  }

  /** reveal_area / hide_area: mark squares. Returns how many squares changed. */
  paintFog(area: Area, mark: FogMark, level = 0): Promise<number> {
    return this.sight.paintFog(area, mark, level)
  }

  setFog(patch: { enabled?: boolean; light?: 'bright' | 'dim' | 'dark'; sight?: 'party' | 'player'; reset?: boolean }): Promise<string> {
    return this.sight.setFog(patch)
  }

  /** Does the player know this floor of the map is there? */
  knowsFloor(level: number): boolean {
    return this.sight.knowsFloor(level)
  }

  describeFog(): string {
    return this.sight.describeFog()
  }

  // ---------------------------------------------------------------- doors (tableDoors.ts)

  /** The door or window on this edge (either square next to it may be named), or the trapdoor on this square. */
  findDoor(cell: string, side?: Side): ReturnType<typeof findDoor> {
    return findDoor(this, cell, side)
  }

  /** The two squares either side of a door. */
  doorSquares(door: Way): { col: number; row: number }[] {
    return doorSquares(door)
  }

  setDoor(cell: string, side: Side | undefined, patch: DoorPatch): ReturnType<typeof setDoor> {
    return setDoor(this, cell, side, patch)
  }

  /** The player opens or closes a door next to one of their tokens. A locked door stays shut. */
  playerDoor(cell: string, side?: Side): Promise<{ open: boolean }> {
    return playerDoor(this, cell, side)
  }

  // ---------------------------------------------------------------- generated maps and levels (tableLevels.ts)

  /** Make a battlemap (or linked levels) with the map generator. */
  generateMap(opts: GenerateOptions, o: { overwrite?: boolean; switchTo?: boolean } = {}): Promise<Generated> {
    return generateScenes(this, opts, o)
  }

  /** Move tokens to another scene (a level above or below) and show it. */
  moveToScene(tokens: string[], scene: string, cell?: string): Promise<{ moved: { name: string; cell: string }[]; scene: Scene }> {
    return moveToScene(this, tokens, scene, cell)
  }

  /** The player takes linked stairs next to their token; the party nearby comes along. */
  /** The player takes roofs off the houses on the map, or puts them back. */
  playerRoof(on: boolean, cell?: string): Promise<void> {
    return playerRoof(this, on, cell)
  }

  playerStairs(cell: string, floor = 0): Promise<{ scene: string; floor?: number }> {
    return playerStairs(this, cell, floor)
  }

  // ---------------------------------------------------------------- the player's moves, effects and token look (tablePlayer.ts)

  /**
   * the player used an attack or spell that has an effect, aimed at a square or a token they can see.
   * The effect plays (in order with anything else on the stage), then their roll goes ahead as usual.
   */
  playerEffect(sheetId: string, item: string, target: string, element?: string): Promise<string> {
    return playerEffect(this, sheetId, item, target, element)
  }

  /** The player dresses one of their own tokens: a new simple picture, or one already on the map they can see. */
  playerTokenArt(tokenId: string, choice: { recipe?: unknown; art?: string | null }): Promise<void> {
    return playerTokenArt(this, tokenId, choice)
  }

  /** The player chooses the token look of their character or a companion, on its sheet; every linked token shows it. */
  playerSheetLook(sheetId: string, choice: { recipe?: unknown; art?: string | null }): Promise<void> {
    return playerSheetLook(this, sheetId, choice)
  }

  /** The player takes a weapon in hand, or changes the pictures of one (see loadouts.ts). */
  playerLoadout(sheetId: string, choice: LoadoutChoice): Promise<void> {
    return playerLoadout(this, sheetId, choice)
  }

  /** The player raises or lowers one of their own tokens (feet, or "land"). */
  playerElevation(tokenId: string, change: number | 'land'): Promise<void> {
    return playerElevation(this, tokenId, change)
  }

  /** The player moves one of their own tokens. The rule is enforced here, not in the window. */
  playerMove(tokenId: string, steps: string[], as?: MoveAs, past?: PastFoes): Promise<MoveAnswer> {
    return playerMove(this, tokenId, steps, as, past)
  }

  async gmMove(ref: string, to: string, via: string[] = []) {
    return this.scenes.moveToken(ref, [...via, to], { rule: this.rule })
  }

  // ---------------------------------------------------------------- dice (tableDice.ts)

  /**
   * Roll one or more formulas in a single physical throw. Public throws are animated in
   * the window; secret ones are logged to gm-secrets/ and never sent to the window.
   */
  /** On-screen length of the latest public dice throw, in ms. */
  get lastThrowMs(): number {
    return this.dice.lastThrowMs
  }

  roll(requests: RollRequest[], who: 'player' | 'gm', secret = false, opts: { cueId?: string; as?: string } = {}): Promise<RollRecord[]> {
    return this.dice.roll(this, requests, who, secret, opts)
  }

  /** Add a table or oracle result to a roll in the roll list. */
  annotateRoll(id: string, patch: Pick<RollRecord, 'result' | 'tag'>): void {
    if (this.dice.annotate(id, patch)) this.emit('change')
  }

  /** The player's oracle question waiting for the GM (null: none). */
  setOracleWait(q: string | null): void {
    this.oracleWait = q
    this.emit('change')
  }

  // ---------------------------------------------------------------- initiative (tableCombat.ts)

  initiativeStart(
    entries: { name?: string; token?: string; init?: number; bonus?: number; hidden?: boolean }[],
    keepExisting = false
  ): Promise<Combat> {
    return initiativeStart(this, entries, keepExisting)
  }

  /** Notes about resources that came back at the start of a turn or combat, for the GM's next tool result. */
  refillNotes: string[] = []

  /** Bring "start of turn" or "start of combat" resources back to full for these entries' sheets. */
  refillResources(entries: InitiativeEntry[], reset: 'turn' | 'combat', log = true): Promise<{ all: string[]; visible: string[] }> {
    return refillResources(this, entries, reset, log)
  }

  /** The turn changed: the new current creature gets its "start of turn" uses back. */
  turnStarted(c: Combat, log = true): Promise<{ all: string[]; visible: string[] }> {
    return turnStarted(this, c, log)
  }

  initiativeSet(ref: string, patch: { init?: number; hidden?: boolean; remove?: boolean; name?: string; actions?: number; reaction?: boolean }): Promise<Combat> {
    return initiativeSet(this, ref, patch)
  }

  /** Next turn. The step that calls this writes the refill lines itself (log false). */
  initiativeNext(log = true): Promise<Combat & { refilled: { all: string[]; visible: string[] } }> {
    return initiativeNext(this, log)
  }

  initiativeEnd(): Promise<Combat> {
    return initiativeEnd(this)
  }

  /** The player's edits to the tracker. They can only touch entries they can see. */
  playerInitiative(a: InitiativeAction): Promise<void> {
    return playerInitiative(this, a)
  }

  // ---------------------------------------------------------------- the player's music picker

  /** The player ends a status their own creature made. */
  playerEndStatus(id: string): Promise<void> {
    return playerEndStatus(this, id)
  }

  /** The player picks a piece of music (or null to stop it) in the Sound panel. The GM hears about it. */
  async playerMusic(ref: string | null): Promise<void> {
    const r = await this.audio.set('music', ref, 1, false, 'player')
    this.emit('change')
    if (!r.changed) return
    const what = r.now ? `"${r.now.label}" (${r.now.ref})` : null
    await this.events.append(
      'other',
      what
        ? `${this.playerName} chose the music: ${what}.${this.audio.musicHeld ? ' "Keep my pick" is on, so your music changes are skipped.' : ' Leave it while this scene lasts; when the story moves on, the music is yours to change again.'}`
        : `${this.playerName} stopped the music. Start it again only when a new scene really asks for it.`
    )
  }

  /** A recorded track came to its end in the window: the next one of its set. No log line or note to the GM: nothing about the scene changed. */
  async musicEnded(key: string): Promise<void> {
    if (await this.audio.musicEnded(key)) this.emit('change')
  }

  /** The player's Next and Previous buttons, in the list they are looking at. */
  async playerStepMusic(list: string[], dir: 1 | -1): Promise<void> {
    const next = this.audio.stepMusic(list, dir)
    if (next) await this.playerMusic(next)
  }

  /** The player's Loop and Shuffle buttons. Their own business: no note to the GM. */
  async playerMusicMode(mode: { loop?: boolean; shuffle?: boolean }): Promise<void> {
    await this.audio.musicMode(mode)
    this.emit('change')
  }

  /** The player's "Keep my pick" box: while on, the GM's music changes are skipped. */
  async playerHoldMusic(on: boolean): Promise<void> {
    if (this.audio.musicHeld === on) return
    await this.audio.holdMusic(on)
    this.emit('change')
    await this.events.append(
      'other',
      on
        ? `${this.playerName} is choosing the music ("Keep my pick" is on): play_music and music cues are skipped until it is turned off.`
        : `${this.playerName} turned "Keep my pick" off: you choose the music again.`
    )
  }

  // ---------------------------------------------------------------- misc

  async setDiagonals(rule: DiagonalRule): Promise<void> {
    await this.campaign.update((c) => ({ next: { ...c, rules: { ...c.rules, diagonals: rule } }, result: null }))
    this.emit('change')
  }

  showPath(points: string[], opts: { label?: string; color?: string } = {}): GmPath {
    return this.paths.show(this, points, opts)
  }

  clearPaths(): void {
    this.paths.list = []
    this.emit('change')
  }

  /** A text description of the table for the GM (includes hidden things, flagged). */
  describe(): string {
    return describeTable(this, this.dice.recent, this.paths.list)
  }
}

/** The ancestry, heritage or species a sheet names (for the automatic sprites). */
/** The names of a sheet's weapon attacks (what the sprite should carry when the words name nothing). */
function sheetAttacks(s: Sheet | undefined): string[] | undefined {
  const names = (s?.actions ?? []).filter((a) => !a.kind || /melee|ranged|attack|weapon/i.test(a.kind)).map((a) => a.name)
  return names.length ? names : undefined
}

function sheetAncestry(s: Sheet | undefined): string | undefined {
  if (!s) return undefined
  const words = ['ancestry', 'heritage', 'species', 'race'].map((k) => s.values[k]).filter((v) => typeof v === 'string' && v.trim())
  return words.length ? words.join(' ') : undefined
}
