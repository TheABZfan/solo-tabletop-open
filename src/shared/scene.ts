import { BLEEDS, type Bleed } from './bleed'
import { DayWeatherSchema, TIMES, ViewRefSchema, WEATHER } from './places'
import { z } from 'zod'
import { AuraSchema, type AuraView } from './auras'
import { MARK_LIMIT, MarkSchema, type MarkView } from './mapMarks'
import { TOKEN_SIZES } from './geometry'
import { TERRAIN_NAMES, nameGround } from './terrain'
import { LINE_STYLES, OBJECT_NAMES } from './mapObjects'
import { STUFF_NAMES, fillParts } from './mapStuff'
import { BRIDGE_STYLES } from './bridges'
import { CREATION_KINDS, type CreationKind } from './spellBook'
import { vehicleKind } from './vehicleRides'
import { standingHeight } from './cover'
import { CampaignAgentsSchema } from './agents'
import { HouseRulesSchema } from './houseRules'
import { SessionZeroFileSchema } from './sessionZero'
import { floorHeight, floorOf, onFloor } from './floors'
import { DOOR_STYLES, TRAPDOOR_STYLES, WINDOW_STYLES, spanOf } from './openings'

/** Built-in procedural fills. Any "#rrggbb" colour works too. */
export const FILLS = [
  'stone',
  'flagstone',
  'wood',
  'dirt',
  'grass',
  'sand',
  'water',
  'lava',
  'snow',
  'rock',
  'cobble',
  'brick',
  'planks',
  'earth',
  'ice',
  'moss',
  'leaves',
  'mud',
  'gravel',
  'road',
  'marsh',
  // Materials and colours: mapStuff.ts
  ...STUFF_NAMES
] as const
export const SHAPE_KINDS = ['floor', 'wall', 'water', 'difficult', 'hazard', 'prop', 'void'] as const

const Fill = z
  .string()
  .refine((s) => ((q) => (q.name ? (FILLS as readonly string[]).includes(q.name) : !!q.color))(fillParts(s)), {
    message: `Use one of ${FILLS.join(', ')}; a colour like "#7a5230"; or a fill in your own colour, like "rock#a4553a".`
  })

const CellRef = z.string().min(2).describe('A square, e.g. "C4"')
/** A grid corner ("C4" = top-left corner of C4) or a point in squares, [x, y], for points between corners. */
const PointRef = z.union([CellRef, z.tuple([z.number().min(0).max(201), z.number().min(0).max(201)])])
export type MapPoint = z.infer<typeof PointRef>

const ShapeBase = {
  kind: z.enum(SHAPE_KINDS).optional(),
  fill: Fill.optional(),
  opacity: z.number().min(0).max(1).optional(),
  /** Walls, closed doors and objects: how tall, in feet. Creatures higher up see over it. Default by style (see cover.ts). */
  height: z.number().min(0).max(1000).optional(),
  /** Floor areas: raised ground in feet (a tower top, a wall-walk, a roof, a cliff top). Creatures standing on it are that high. */
  elevation: z.number().min(-1000).max(1000).optional(),
  /** Floor areas: what the ground is (deep-water, mud, brambles...): drawn so it can be told apart, and named when the player points at it. */
  terrain: z.enum(TERRAIN_NAMES).optional(),
  /** How deep it is in feet (water, mud, a pit): from 5 ft people swim. The player sees it. */
  depth: z.number().min(0).max(1000).optional(),
  /** Words the player sees when they point at it ("the ford, fast and cold"). */
  says: z.string().max(120).optional(),
  /** Optional note for the GM; not shown. */
  note: z.string().optional()
}

export const RectShape = z.object({
  type: z.literal('rect'),
  /** Squares, inclusive: from A1 to F8 covers 6 × 8 squares. */
  from: CellRef,
  to: CellRef,
  ...ShapeBase
})
export const CircleShape = z.object({
  type: z.literal('circle'),
  /** Centre of this square. */
  center: CellRef,
  /** In squares. */
  radius: z.number().positive().max(100),
  ...ShapeBase
})
export const PolygonShape = z.object({
  type: z.literal('polygon'),
  /** Grid corners: "C4" is the top-left corner of square C4; or [x, y] in squares. */
  points: z.array(PointRef).min(3),
  /** This ground is a bridge, laid by the app (bridges.ts): how it is painted. */
  bridge: z.object({ style: z.enum(BRIDGE_STYLES), banks: z.tuple([z.number(), z.number()]), broken: z.enum(['start', 'end']).optional() }).optional(),
  ...ShapeBase
})
export const LineShape = z.object({
  type: z.literal('line'),
  /** Grid corners, like polygon points. A wall usually runs along square edges. */
  points: z.array(PointRef).min(2),
  /** Thickness in squares (default 0.2). */
  width: z.number().positive().max(5).optional(),
  /** How it is drawn (mapObjects.ts). */
  style: z.enum(LINE_STYLES).optional(),
  ...ShapeBase
})
export const DoorShape = z.object({
  type: z.literal('door'),
  /** The square the door is on, and which edge of it. */
  cell: CellRef,
  side: z.enum(['n', 'e', 's', 'w']),
  open: z.boolean().default(false),
  locked: z.boolean().optional(),
  /** What sort of door (see openings.ts). Default: wood. */
  style: z.enum(DOOR_STYLES).optional(),
  /** Squares wide, counted east (n, s) or south (e, w) from its square. Default by style. */
  span: z.number().int().min(1).max(6).optional(),
  /** Smashed in: it lies in the doorway and can't be shut again. */
  broken: z.boolean().optional(),
  /** A secret door: the player sees plain wall until the GM reveals it (opening it reveals it too). */
  secret: z.boolean().optional(),
  ...ShapeBase
})
/** A window in a wall. Its side faces out of the building. */
export const WindowShape = z.object({
  type: z.literal('window'),
  cell: CellRef,
  side: z.enum(['n', 'e', 's', 'w']),
  /** What sort of window (see openings.ts). Default: glass. */
  style: z.enum(WINDOW_STYLES).optional(),
  open: z.boolean().optional(),
  locked: z.boolean().optional(),
  span: z.number().int().min(1).max(6).optional(),
  /** Broken (the glass smashed, the bars out): everything passes, and it can't be shut again. */
  broken: z.boolean().optional(),
  /** The colour of its shutters. */
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  ...ShapeBase
})
export const LabelShape = z.object({
  type: z.literal('label'),
  cell: CellRef,
  text: z.string().min(1).max(80),
  size: z.number().min(6).max(72).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  ...ShapeBase
})

export const LightShape = z.object({
  type: z.literal('light'),
  /** The light is at the centre of this square (a torch on a wall, a brazier, a glowing pool). */
  cell: CellRef,
  /** Bright and dim radius in feet, e.g. a torch is 20 and 20 (dim light reaches 40 ft). */
  bright: z.number().min(0).max(1000).default(20),
  dim: z.number().min(0).max(1000).default(20),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  ...ShapeBase
})

export const ObjectShape = z.object({
  type: z.literal('object'),
  /** The top-left square of its footprint. */
  cell: CellRef,
  what: z.enum(OBJECT_NAMES),
  /** Footprint in squares (default depends on the object). */
  w: z.number().min(0.25).max(20).optional(),
  h: z.number().min(0.25).max(20).optional(),
  /** Turn it, in degrees clockwise (around the middle of its footprint). */
  rotate: z.number().min(-360).max(360).optional(),
  /** Tint (a rug, a tent, a stall's awning). */
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  /** Blocks sight (default depends on the object: pillars, statues, boulders, tree trunks, tents do). */
  blocks: z.boolean().optional(),
  /** Stairs, ladders and trapdoors: where they lead. */
  to: z
    .union([
      z.object({ scene: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/), cell: CellRef }).strict(),
      /** Another floor of this same map; the square defaults to the one straight above or below. */
      z.object({ floor: z.number().int().min(-20).max(40), cell: CellRef.optional() }).strict()
    ])
    .optional(),
  /** Trapdoors: what sort (default wood), and whether it stands open. */
  style: z.enum(TRAPDOOR_STYLES).optional(),
  open: z.boolean().optional(),
  locked: z.boolean().optional(),
  broken: z.boolean().optional(),
  /** Words the player sees for a link ("Down to the crypt"). */
  label: z.string().max(60).optional(),
  /** Leave it on this very square, in a doorway or a wall too (a barricade): see mapSettle.ts. */
  exact: z.boolean().optional(),
  ...ShapeBase
})

export const ShapeSchema = z.discriminatedUnion('type', [
  RectShape,
  CircleShape,
  PolygonShape,
  LineShape,
  DoorShape,
  WindowShape,
  LabelShape,
  LightShape,
  ObjectShape
])
export type Shape = z.infer<typeof ShapeSchema>

/** A bridge as the GM asks for it: the app finds the banks and turns it into ground and rails (bridges.ts), so no map keeps one of these. */
export const BridgeShape = z.object({
  type: z.literal('bridge'),
  /** Squares at its two ends ("C4"), or points [x, y] on its middle line. */
  from: PointRef,
  to: PointRef,
  width: z.number().min(0.5).max(12).optional(),
  style: z.enum(BRIDGE_STYLES).optional(),
  fill: Fill.optional(),
  rails: z.boolean().optional(),
  broken: z.boolean().optional(),
  gap: z.number().min(0.5).max(40).optional().describe('Squares missing when broken'),
  elevation: z.number().min(-1000).max(1000).optional(),
  says: z.string().max(120).optional(),
  note: z.string().optional()
})
/** What the GM may put in a recipe. */
export const RecipeShape = z.discriminatedUnion('type', [...ShapeSchema.options, BridgeShape])
export type RecipeShape = z.infer<typeof RecipeShape>

const LightCarried = z.object({
  bright: z.number().min(0).max(1000),
  dim: z.number().min(0).max(1000).default(0),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional()
})

export const FOG_LIGHT = ['bright', 'dim', 'dark'] as const

export const FogSettingsSchema = z.object({
  enabled: z.boolean().default(false),
  /** bright: sight goes until a wall. dim: the same, drawn dusky. dark: only lit squares and darkvision. */
  light: z.enum(FOG_LIGHT).default('bright'),
  /** Whose sight counts: the whole party (player tokens and companions) or only the player's own tokens. */
  sight: z.enum(['party', 'player']).default('party')
})
export type FogSettings = z.infer<typeof FogSettingsSchema>

export const HpSchema = z.object({
  current: z.number().int(),
  max: z.number().int().positive(),
  temp: z.number().int().min(0).optional()
})

export const TokenSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  owner: z.enum(['player', 'gm']),
  /** Grid reference such as "C4". For big tokens, the top-left square. */
  cell: z.string().min(2),
  /** The floor of the map it stands on (scene.floors); left out: the ground floor. */
  floor: z.number().int().min(-20).max(40).optional(),
  color: z.string().default('#d4a017'),
  hidden: z.boolean().default(false),
  size: z.enum(TOKEN_SIZES as [string, ...string[]]).default('medium'),
  hp: HpSchema.optional(),
  /** What the player sees of the HP: a bar (and injury marks), only the injury marks ("bloodied"), or
   * nothing. Default: bar for player tokens and companions, injury marks for other GM tokens. */
  showHp: z.enum(['none', 'bar', 'bloodied']).optional(),
  /** A short description the player sees when they click the token ("a hulking ogre in rusted chain"). */
  description: z.string().max(400).optional(),
  conditions: z.array(z.string().min(1).max(30)).default([]),
  /** GM notes. Never shown for GM tokens. */
  notes: z.string().optional(),
  /** Id of the NPC card for this token (npcs/<id>.md). Clicking the token opens it once revealed. */
  npc: z.string().max(80).optional(),
  /** Id of the sheet for this token (sheets/<id>.json). Its HP and conditions then come from the sheet. */
  sheet: z.string().max(64).optional(),
  /** Token picture (tokens/<id>.json, made with make_svg_token or make_pixel_token). */
  art: z.string().max(64).optional(),
  /** Sight in fog scenes: darkvision in feet, blind, and whether it counts toward what the player sees. */
  vision: z
    .object({
      darkvision: z.number().min(0).max(1000).optional(),
      blind: z.boolean().optional(),
      /** Counts toward the player's sight (default: player tokens and companions do). */
      party: z.boolean().optional()
    })
    .optional(),
  /** A light the token carries, bright and dim radius in feet (a torch: 20 and 20). */
  light: LightCarried.optional(),
  /** Feet above the ground it stands on (flying, clinging to a wall); added to a raised area's elevation. */
  elevation: z.number().min(-1000).max(1000).optional(),
  /** Armor Class, for attack animations that must know hit or miss. GM only: never shown to the player. */
  ac: z.number().int().min(0).max(40).optional(),
  /** Its resistances and so on, as on a sheet (defences.ts), for a creature without one. GM only. */
  defences: z.string().max(600).optional(),
  /** Whose side it is on: the rim of its sprite's base (default: party for the player's tokens and companions, else enemy). */
  side: z.enum(['party', 'ally', 'neutral', 'enemy']).optional(),
  /** Creature type from the rules library or the GM (humanoid, beast, undead...): helps pick its automatic sprite. */
  kind: z.string().max(30).optional(),
  /** What it bleeds, when the app's own pick (bleed.ts) doesn't suit it. */
  bleeds: z.enum(BLEEDS).optional(),
  /** Keep the token's own picture: no automatic sprite (the player chose it from Token look, or it is an object or marker). */
  keepPicture: z.boolean().optional(),
  /** The weapon in hand (loadouts.ts), once it has changed from the one its sprite is drawn with. Characters keep theirs on the sheet. */
  inHand: z.string().max(40).optional(),
  /** Which way it faces, in degrees clockwise from north (the top of the map). Set by moves, attacks and the GM. */
  facing: z.number().min(0).max(360).optional(),
  /** Riding a horse: its sprite is drawn on the horse (coat preset, markings, barding). */
  mount: z
    .object({
      kind: z.enum(['horse', 'pony', 'warhorse']).default('horse'),
      coat: z.string().max(30).optional(),
      markings: z.string().max(30).optional(),
      barding: z.enum(['none', 'caparison', 'plate']).optional()
    })
    .optional(),
  /** The vehicle (cart, wagon, carriage, boat) it rides on, by token id: set by the app from where it
   * stands (all its squares on the vehicle's squares); it moves with the vehicle. */
  aboard: z.string().max(80).optional(),
  /** Its size before it mounted (put back when it dismounts). */
  sizeOnFoot: z.enum(TOKEN_SIZES as [string, ...string[]]).optional(),
  /** A token a spell made (Arcane Hand, Mage Hand, Arcane Eye): drawn by the app, goes when the spell ends. */
  spell: z
    .object({
      kind: z.enum(CREATION_KINDS),
      /** The caster's token id. */
      caster: z.string().max(80).optional(),
      /** How it is held: open, fist, grasp, palm. */
      pose: z.string().max(20).optional(),
      /** A creature it holds (Grasping Hand), by token id. */
      holding: z.string().max(80).optional(),
      /** The status that keeps it here. */
      status: z.string().max(64).optional()
    })
    .optional()
})

/** One more floor of a battlemap, over or under the ground floor and square for square with it (see floors.ts). */
export const FloorSchema = z.object({
  /** 1, 2... above the ground floor, -1, -2... below it. */
  level: z.number().int().min(-20).max(40).refine((n) => n !== 0, { message: "Level 0 is the ground floor: that is the scene's own map." }),
  /** What the player reads on its button ("Gallery", "Cellar", "Roof"). */
  name: z.string().min(1).max(40),
  /** Feet above the ground floor (below it: negative). Default 10 ft a level. */
  height: z.number().min(-1000).max(1000).optional(),
  /** Fill behind everything. Left out on an upper floor, whatever isn't drawn is open air: the floor below shows. */
  background: Fill.optional(),
  /** Its map recipe. A "void" area is a hole you can see and fall through. */
  map: z.array(ShapeSchema).default([]),
  /** Its light in fog, when it differs from the scene's (a dark cellar under a sunny yard). */
  light: z.enum(FOG_LIGHT).optional(),
  /** The player doesn't know this floor exists (no button) until one of their tokens gets there or the GM shows it. */
  hidden: z.boolean().optional()
})
export type Floor = z.infer<typeof FloorSchema>

export const ROOFS = ['thatch', 'shingle', 'slate', 'tile', 'flat'] as const

/** How the window draws a battlemap: raised walls, roofs, hour and weather. It never changes what anyone can see or do. */
export const MapLookSchema = z.object({
  /** Draw it as the plain flat map: the GM's way out when the raised walls don't suit a map. */
  flat: z.boolean().optional(),
  /** All the roofs on (the default) or off. */
  roofs: z.enum(['on', 'off']).optional(),
  /** Houses whose roof is off: any square inside each ("C4", with its floor "C4@1" above the ground). */
  open: z.array(CellRef).max(60).optional(),
  roof: z.enum(ROOFS).optional(),
  /** Under the open sky or not, where the app would guess wrong. */
  sky: z.boolean().optional(),
  /** Its own hour and weather, whatever the campaign's clock says (an endless night). */
  time: z.enum(TIMES).optional(),
  weather: z.enum(WEATHER).optional()
})
export type MapLook = z.infer<typeof MapLookSchema>

export const SceneSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  name: z.string().min(1),
  grid: z.object({
    cols: z.number().int().min(1).max(200),
    rows: z.number().int().min(1).max(200),
    /** Feet per square. */
    feet: z.number().positive().default(5)
  }),
  /** Fill behind everything (default: plain dark). */
  background: Fill.optional(),
  /** Map recipe: shapes drawn in order, later ones on top. */
  map: z.array(ShapeSchema).default([]),
  /** The other floors of the same place; `map` is the ground floor (level 0). */
  floors: z.array(FloorSchema).max(20).optional(),
  /** What the ground floor's button says (default "Ground floor"). */
  ground: z.string().min(1).max(40).optional(),
  tokens: z.array(TokenSchema),
  /** Fog of war and line of sight (off unless enabled). */
  fog: FogSettingsSchema.optional(),
  /** Sound that comes in when the GM shows this scene (a sound name, "file:<path>", or null for silence). */
  ambience: z.string().max(400).nullable().optional(),
  music: z.string().max(400).nullable().optional(),
  /** Lasting spell areas: auras that follow tokens and zones on squares (see auras.ts). */
  auras: z.array(AuraSchema).max(60).optional(),
  /** Shapes put down on the map: cones, circles, rectangles, custom outlines (see mapMarks.ts). Markers only. */
  marks: z.array(MarkSchema).max(MARK_LIMIT).optional(),
  look: MapLookSchema.optional()
})

export type Token = z.infer<typeof TokenSchema>
export type Scene = z.infer<typeof SceneSchema>
export type SceneInput = z.input<typeof SceneSchema>

export const CampaignSchema = z.object({
  schemaVersion: z.literal(1),
  name: z.string().min(1),
  system: z.string().min(1),
  /** The template the campaign was made from (Phase 7). */
  template: z.string().max(64).optional(),
  /** The player's world this campaign is set in: a folder name in their Worlds folder. */
  world: z.string().min(1).max(120).optional(),
  currentScene: z.string().min(1),
  rules: z
    .object({
      /** "5": every diagonal is 5 ft (2024 rule). "5-10-5": every second diagonal costs 10 ft. */
      diagonals: z.enum(['5', '5-10-5']).default('5')
    })
    .default({ diagonals: '5' }),
  /** What the table shows: the battlemap, a scene card or a region map. */
  view: ViewRefSchema.optional(),
  /** The campaign's day count and time of day (travel moves them on). */
  day: z.number().int().min(1).optional(),
  time: z.enum(TIMES).optional(),
  /** Today's weather, once the GM or a journey has set it: scene cards show it. */
  weather: DayWeatherSchema.optional(),
  /** Optional rules switched on for this campaign (missing: off). Read through src/main/campaignOptions.ts. */
  options: z.record(z.string(), z.boolean()).optional(),
  /** House rules switched on, and the player's own (missing: none). Read through src/main/houseRules.ts. */
  houseRules: HouseRulesSchema.optional(),
  /** The session zero form and its answers (missing: a campaign that never had one). Read through src/main/sessionZero.ts. */
  sessionZero: SessionZeroFileSchema.optional().catch(undefined),
  /** Which coding agent runs the GM and the AI player (missing: Claude Code). Read through src/main/agentChoice.ts. */
  agents: CampaignAgentsSchema.optional()
})
export type Campaign = z.infer<typeof CampaignSchema>

/** What the window gets for a token: hidden tokens are left out entirely, and GM secrets stripped. */
export interface TokenView {
  id: string
  name: string
  owner: 'player' | 'gm'
  cell: string
  /** The floor it stands on (left out: the ground floor). */
  floor?: number
  color: string
  size: Token['size']
  conditions: string[]
  hp?: { current: number; max: number; temp?: number }
  bloodied?: boolean
  /** How hurt it looks (left out when unhurt or when the player may not know). */
  injury?: Injury
  /** What the player sees when they click it. */
  description?: string
  /** Linked to a companion's sheet. */
  companion?: boolean
  /** NPC card id, only when that card is revealed. */
  npc?: string
  /** Sheet id, only when that sheet is shown to the player. */
  sheet?: string
  /** Token picture id (its recipe is in TableState.art). */
  art?: string
  /** This token gives the party sight (fog scenes): darkvision in squares. */
  sight?: { darkvision: number }
  /** A light it carries, radii in squares. */
  light?: { bright: number; dim: number; color?: string }
  /** Lasting spell looks on it (looks.ts ids, e.g. "haste", "mirror:2"). */
  looks?: string[]
  /** Rank-and-file number ("Bandit 3"): a small number on its sprite's base. */
  rank?: number
  /** Which way its sprite faces, degrees clockwise from north. */
  facing?: number
  /** What comes out of it when it is struck hard or dies (bleed.ts). */
  bleeds?: Bleed
  /** Made by a spell: drawn as the spell's creation in this pose. */
  spell?: { kind: CreationKind; pose?: string }
  /** What its moves sound like: hooves (riding), mail (heavily armoured), none (no feet: a spell's creation). Left out: plain footsteps. */
  steps?: 'hooves' | 'mail' | 'none'
  /** A vehicle that carries tokens: land (cart, wagon, carriage) or boat. */
  vehicle?: 'land' | 'boat'
  /** The vehicle it rides on (token id): it moves with it. */
  aboard?: string
  /**
   * Feet above (+) or below (-) ground level: raised ground (a tower top) or sunken ground (a pit)
   * plus its own elevation (flying, burrowing). Left out at ground level.
   */
  elevation?: number
  /** Off the ground by its own doing (flying, levitating, climbing): its sprite floats over a shadow. */
  aloft?: boolean
}

/**
 * What the window gets about fog: the light level, one string per row with a letter per square
 * ("." never seen, "x" explored, "L" always in sight, "D" kept dark), and lights carried by
 * creatures the player can't see (their glow still shows). Positions and radii in squares.
 */
export interface FogView {
  light: 'bright' | 'dim' | 'dark'
  cells: string[]
  otherLights: { x: number; y: number; bright: number; dim: number; color?: string }[]
  /** Squares the party sees now from another floor, through a gap: one string per row, "1" for seen. */
  through?: string[]
}

/** Another floor of the map, as the player may see it. */
export interface FloorView {
  level: number
  name: string
  height: number
  background?: string
  map: Shape[]
  fog?: FogView
}

export interface SceneView {
  id: string
  name: string
  grid: Scene['grid']
  background?: string
  map: Shape[]
  tokens: TokenView[]
  fog?: FogView
  /** The other floors they know of; `map` and `fog` are the ground floor's. */
  floors?: FloorView[]
  /** The ground floor's name, when the GM gave it one. */
  ground?: string
  /** Auras and zones the player can see. */
  auras?: AuraView[]
  /** Shapes on the map (cones, circles, custom outlines). */
  marks?: MarkView[]
  /** How to draw it; the main process fills in the campaign's hour and weather. */
  look?: MapLook
}

/** Default: a bar for the player's tokens and companions, injury marks only for everyone else. */
export function hpMode(t: Token, companion = false): 'none' | 'bar' | 'bloodied' {
  return t.showHp ?? (t.owner === 'player' || companion ? 'bar' : 'bloodied')
}

export const INJURIES = ['hurt', 'bloodied', 'badly', 'down'] as const
export type Injury = (typeof INJURIES)[number]

/** How much of its health a token has visibly lost, 0 to 1: exact where the player sees the HP, else a step per injury stage (no more than the stage says). */
export function healthLost(v: { hp?: { current: number; max: number }; injury?: Injury }): number {
  if (v.hp) return 1 - Math.max(0, Math.min(1, v.hp.current / Math.max(1, v.hp.max)))
  return v.injury ? { hurt: 0.25, bloodied: 0.5, badly: 0.8, down: 1 }[v.injury] : 0
}

/** Words for each injury stage, as the player sees them. */
export const INJURY_LABELS: Record<Injury, string> = { hurt: 'Hurt', bloodied: 'Bloodied', badly: 'Badly hurt', down: 'Down' }

/** How hurt a creature looks: none at full HP, hurt, bloodied (half or less), badly hurt (a quarter or less), down (0). */
export function injuryStage(hp: { current: number; max: number }): Injury | undefined {
  if (hp.current <= 0) return 'down'
  if (hp.current >= hp.max) return undefined
  if (hp.current <= hp.max / 4) return 'badly'
  if (hp.current <= hp.max / 2) return 'bloodied'
  return 'hurt'
}

/**
 * Damage (negative) or healing (positive). Temporary HP soaks up damage first; HP stays
 * between 0 and the maximum.
 */
export function applyHpChange(hp: NonNullable<Token['hp']>, change: number): NonNullable<Token['hp']> {
  let { current, temp = 0 } = hp
  if (change < 0) {
    const soak = Math.min(temp, -change)
    temp -= soak
    current = Math.max(0, current + change + soak)
  } else {
    current = Math.min(hp.max, current + change)
  }
  return { ...hp, current, ...(hp.temp !== undefined || temp ? { temp } : {}) }
}

type LinkedState = { hp: { current: number; max: number; temp?: number }; conditions: string[]; kind?: string; look?: string }

export function tokenView(token: Token, linked?: LinkedState): TokenView {
  const t: Token = linked ? { ...token, hp: linked.hp, conditions: linked.conditions } : token
  const v: TokenView = {
    id: t.id,
    name: t.name,
    owner: t.owner,
    cell: t.cell,
    color: t.color,
    size: t.size,
    conditions: t.conditions
  }
  if (t.floor) v.floor = t.floor
  if (t.facing !== undefined) v.facing = t.facing
  const vk = vehicleKind(t)
  if (vk) v.vehicle = vk
  if (t.aboard) v.aboard = t.aboard
  // Riders aboard make no footsteps; a wagon's team clops; a boat is quiet.
  if (t.aboard || vk === 'boat') v.steps = 'none'
  else if (vk === 'land') v.steps = 'hooves'
  else if (t.mount) v.steps = 'hooves'
  else if (t.spell) v.steps = 'none'
  else if ((t.ac ?? 0) >= 16) v.steps = 'mail'
  const companion = linked?.kind === 'companion'
  if (companion) v.companion = true
  if (t.description) v.description = t.description
  const mode = hpMode(t, companion)
  if (t.hp && mode === 'bar') v.hp = { ...t.hp }
  if (t.hp && mode === 'bloodied') v.bloodied = t.hp.current <= t.hp.max / 2
  if (t.hp && mode !== 'none') {
    const injury = injuryStage(t.hp)
    if (injury) v.injury = injury
  }
  return v
}

/** The scene as the player may see it. GM-only notes on shapes are dropped too. */
export function sceneView(
  s: Scene,
  revealedNpcs: Set<string> = new Set(),
  linked: (sheetId: string) => LinkedState | undefined = () => undefined,
  shownSheets: Set<string> = new Set(),
  opts: SceneViewOptions = {}
): SceneView {
  const feet = s.grid.feet || 5
  const floors: FloorView[] = (s.floors ?? [])
    .filter((f) => (opts.knowsFloor ? opts.knowsFloor(f.level) : !f.hidden))
    .map((f) => {
      const fog = opts.floorFog?.(f.level)
      return {
        level: f.level,
        name: f.name,
        height: floorHeight(s, f.level),
        ...(f.background ? { background: f.background } : {}),
        map: mapForPlayer(f.map),
        ...(fog ? { fog } : {})
      }
    })
  return {
    id: s.id,
    name: s.name,
    grid: s.grid,
    background: s.background,
    map: mapForPlayer(s.map),
    ...(s.ground ? { ground: s.ground } : {}),
    ...(s.look ? { look: s.look } : {}),
    ...(floors.length ? { floors } : {}),
    tokens: s.tokens
      .filter((t) => !t.hidden && (opts.canSee ? opts.canSee(t) : true))
      .map((t) => {
        const l = t.sheet ? linked(t.sheet) : undefined
        const v = tokenView(t, l)
        if (t.npc && revealedNpcs.has(t.npc.toLowerCase())) v.npc = t.npc
        if (t.sheet && shownSheets.has(t.sheet.toLowerCase())) v.sheet = t.sheet
        // The look the player chose on the character's sheet wins over the token's own picture.
        const art = l?.look ?? t.art
        if (art) v.art = art
        if (opts.fog && opts.isViewer?.(t)) v.sight = { darkvision: (t.vision?.darkvision ?? 0) / feet }
        // dim is the outer radius (bright plus the extra dim ring).
        if (t.light) v.light = { bright: t.light.bright / feet, dim: (t.light.bright + t.light.dim) / feet, ...(t.light.color ? { color: t.light.color } : {}) }
        if (t.spell) v.spell = { kind: t.spell.kind, ...(t.spell.pose ? { pose: t.spell.pose } : {}) }
        Object.assign(v, elevationView(onFloor(s, floorOf(t)), t))
        return v
      }),
    ...(opts.fog ? { fog: opts.fog } : {})
  }
}

/** A map recipe without what only the GM may know. */
export function mapForPlayer(map: Shape[]): Shape[] {
  return nameGround(map).map((sh) => {
    // A secret door the player hasn't found is just wall to them.
    if (sh.type === 'door' && sh.secret) return secretAsWall(sh, map)
    const { note: _note, ...rest } = sh as Shape & { locked?: boolean }
    delete rest.locked
    return rest as Shape
  })
}

/** How high or low a token is on its floor, for the map's elevation tag (nothing at ground level). */
export function elevationView(s: { map: Shape[] }, t: Pick<Token, 'cell' | 'size' | 'elevation'>): Pick<TokenView, 'elevation' | 'aloft'> {
  let up = 0
  try {
    up = Math.round(standingHeight(s, t))
  } catch {
    up = Math.round(t.elevation ?? 0)
  }
  return { ...(up ? { elevation: up } : {}), ...((t.elevation ?? 0) > 0 ? { aloft: true } : {}) }
}

/** Short text for a height: "30 ft up", "10 ft down". */
export function elevationLabel(feet: number): string {
  return feet > 0 ? `${feet} ft up` : feet < 0 ? `${-feet} ft down` : 'on the ground'
}

/** The wall line a hidden secret door looks like. */
export function secretAsWall(d: Extract<Shape, { type: 'door' }>, map: Shape[] = []): Shape {
  const e = doorEdgePoints(d.cell, d.side, spanOf(d))
  const plain = { type: 'line', points: e ?? ['A1', 'A1'], kind: 'wall', width: 0.25 } as const
  if (!e) return { ...plain, points: [...plain.points] }
  // Built like the wall it hides in: that one runs through the door's edge, or up to one end of it.
  const wall = map.find((sh): sh is Extract<Shape, { type: 'line' }> => sh.type === 'line' && (sh.kind ?? 'wall') === 'wall' && runsAlong(sh.points, e))
  return { ...plain, points: e, ...(wall ? { width: wall.width ?? 0.2, ...(wall.style ? { style: wall.style } : {}), ...(wall.fill ? { fill: wall.fill } : {}), ...(wall.height !== undefined ? { height: wall.height } : {}) } : {}) }
}

/** Does a wall run along this edge of a square, or on in the same line from one of its ends? */
function runsAlong(points: MapPoint[], [a, b]: [[number, number], [number, number]]): boolean {
  const at = (p: MapPoint): [number, number] | null => (typeof p === 'string' ? (doorEdgePoints(p, 'n')?.[0] ?? null) : p)
  const k = a[0] === b[0] ? 0 : 1
  return points.slice(1).some((q, i) => {
    const [p, r] = [at(points[i]), at(q)]
    if (!p || !r || Math.abs(p[k] - a[k]) > 0.01 || Math.abs(r[k] - a[k]) > 0.01) return false
    const [lo, hi] = [Math.min(p[1 - k], r[1 - k]), Math.max(p[1 - k], r[1 - k])]
    return hi >= Math.min(a[1 - k], b[1 - k]) - 0.01 && lo <= Math.max(a[1 - k], b[1 - k]) + 0.01 && hi > lo
  })
}

/** The two ends of a door's edge, in squares (null for a bad cell). `span`: how many squares wide it is. */
export function doorEdgePoints(cell: string, side: 'n' | 'e' | 's' | 'w', span = 1): [[number, number], [number, number]] | null {
  const m = /^\s*([A-Za-z]{1,3})\s*([0-9]{1,4})\s*$/.exec(cell)
  if (!m) return null
  let col = 0
  for (const ch of m[1].toUpperCase()) col = col * 26 + (ch.charCodeAt(0) - 64)
  const x = col - 1
  const y = Number(m[2]) - 1
  const e: Record<string, [[number, number], [number, number]]> = {
    n: [[x, y], [x + span, y]],
    s: [[x, y + 1], [x + span, y + 1]],
    w: [[x, y], [x, y + span]],
    e: [[x + 1, y], [x + 1, y + span]]
  }
  return e[side]
}

export interface SceneViewOptions {
  /** Is this (not hidden) token in the player's sight? Default: yes. */
  canSee?: (t: Token) => boolean
  /** Does this token give the party sight? */
  isViewer?: (t: Token) => boolean
  fog?: FogView
  /** Does the player know this floor is there? Default: unless it is marked hidden. */
  knowsFloor?: (level: number) => boolean
  /** The fog of another floor. */
  floorFog?: (level: number) => FogView | undefined
}
