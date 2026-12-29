import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { BUILDING_KINDS, MAP_STYLES, SIZES, THEMES, themeWorks } from '../shared/mapgen'
import { CONDITIONS, LANDS, SEASONS } from '../shared/mapgen/moods'
import { STONE_NAMES } from '../shared/mapStuff'
import { schematicSvg } from '../shared/mapgen/schematic'
import { mapFromCard } from '../shared/mapgen/fromCard'
import { SceneSchema } from '../shared/scene'
import { FloorChangeShape, FloorLevel } from './tableFloors'
import type { Step } from './steps'
import type { Table } from './table'
import { TableError } from './jsonStore'
import { cardArtNow } from './places'
import { playOne, text, type Content, type Guard, type ToolDeps } from './mcpToolKit'

/** The map generator and moving between levels. */
export function registerMapGenTools(server: McpServer, guard: Guard, deps: Pick<ToolDeps, 'renderSvg'>): void {
  server.registerTool(
    'generate_map',
    {
      title: 'Generate a battlemap',
      description:
        'Make a ready battlemap in one call: walls, doors (some locked, some secret), furniture, lights and fog already set up, ' +
        'so line of sight works at once. from_card makes the place on a scene card (its kind, its main things on the same sides, ' +
        'its hour and snow); otherwise pick a style. floors: 2-4 gives a building its upper floors on the same map (a gallery over the ' +
        'main room), 2 a ship her hold, so one fight can spread over them. levels: 2-4 makes separate linked maps (ids <id>-1, ' +
        '<id>-2...) joined by stairs the player can take themselves. Returns your room key (also saved to gm-secrets/maps/<id>.md; the player ' +
        'never sees it), good squares for the party, and a plan picture with room numbers. Place tokens afterwards with add_token; ' +
        'change anything with update_map, set_door or fog tools. The same seed and options give the same map.',
      inputSchema: {
        id: z.string().regex(/^[A-Za-z0-9_-]{1,60}$/).describe('Scene id (file name), e.g. "goblin-warren"'),
        name: z.string().min(1).max(80).optional().describe("Default: the card's name"),
        from_card: z.string().max(64).optional().describe('Scene card id: a fight breaks out there. Anything else you pass wins over the card'),
        style: z.enum(MAP_STYLES).optional().describe('courtyard = castle yard, ship = at sea (large: two alongside), mountain = a ledge road over a drop, gate = a town gate and its walls'),
        size: z.enum(Object.keys(SIZES) as [keyof typeof SIZES, ...(keyof typeof SIZES)[]]).optional().describe('small 20×15, medium 30×22 (default), large 44×32'),
        cols: z.number().int().min(12).max(80).optional(),
        rows: z.number().int().min(10).max(60).optional(),
        rooms: z.number().int().min(1).max(40).optional().describe('Roughly how many rooms or chambers'),
        building: z.enum(BUILDING_KINDS).optional().describe('For style building: what kind (default inn)'),
        theme: z.enum(THEMES).optional().describe('ice, lava, overgrown, sandstone, or another plane: feywild, shadowfell, hell'),
        season: z.enum(SEASONS).optional().describe('Trees and ground outdoors'),
        condition: z.enum(CONDITIONS).optional().describe('What has happened to the place'),
        region: z.enum(LANDS).optional().describe('How they build and what grows there'),
        stone: z.enum(STONE_NAMES).optional().describe('What a dungeon, cave or stone building is made of (default: dungeons, crypts and caves pick one)'),
        entrance: z.enum(['n', 'e', 's', 'w']).optional().describe('Map edge the way in is on (default: random)'),
        locked: z.enum(['none', 'some', 'many']).optional().describe('Locked doors (default some)'),
        open_doors: z.boolean().optional().describe('Start doors open'),
        secret_doors: z.enum(['none', 'few', 'some']).optional().describe('Secret doors and hidden rooms (default few)'),
        lights: z.enum(['none', 'few', 'many']).optional().describe('Torches, braziers, candles (default few)'),
        dressing: z.enum(['none', 'light', 'full']).optional().describe('Furniture and clutter (default full)'),
        time: z.enum(['day', 'dusk', 'night']).optional().describe('Light outdoors (and at night indoors): day bright, dusk dim, night dark'),
        snow: z.boolean().optional().describe('Snow on the ground outdoors'),
        floors: z.number().int().min(1).max(4).optional().describe('Floors on this one map: style building (ground floor and up) or ship (2: deck and hold)'),
        levels: z.number().int().min(1).max(4).optional(),
        level_styles: z.array(z.enum(MAP_STYLES)).max(4).optional().describe('Style per level, e.g. ["building", "dungeon"] for an inn with a cellar'),
        seed: z.union([z.string().max(60), z.number().int()]).optional(),
        switch_to: z.boolean().optional().describe('Show it now (default true)'),
        overwrite: z.boolean().optional()
      }
    },
    guard(async (t, a) => {
      const { from_card, ...own } = a
      const card = from_card ? t.cards.get(from_card.toLowerCase()) : null
      if (from_card && !card) throw new TableError(`There is no scene card "${from_card}".`)
      const like = card ? mapFromCard(card, cardArtNow(t, card), from_card!.toLowerCase()) : null
      const style = own.style ?? like?.style
      const name = own.name ?? card?.name
      if (!style) throw new TableError('Pick a style, or from_card with the id of the scene card the fight is at.')
      if (!name) throw new TableError('Give the map a name.')
      // A style of your own choosing keeps the card's hour and furniture, not its building.
      const given = Object.fromEntries(Object.entries(own).filter(([, v]) => v !== undefined))
      const g = await t.generateMap({ ...(like ?? {}), ...given, id: a.id, name, style }, { overwrite: a.overwrite, switchTo: a.switch_to })
      const content: Content[] = []
      const first = g.levels[0]
      content.push({
        type: 'text',
        text:
          `${card ? `Like the card "${card.name}" (${style === 'building' ? (own.building ?? like?.building ?? 'building') : style}), seen from the same side (its front is the map's south). ` : ''}Made ${g.levels.length > 1 ? `${g.levels.length} linked levels: ${g.levels.map((l) => `"${l.scene.id}"`).join(', ')}` : `scene "${first.scene.id}"`}` +
          ` (${first.scene.grid.cols} × ${first.scene.grid.rows}, seed ${g.seed})${a.switch_to === false ? '' : `; the table shows "${first.scene.name}"`}. ` +
          `${own.theme && !themeWorks(style, own.theme) ? `The theme ${own.theme} changes nothing on a ${style} map. ` : ''}Fog is on (${first.scene.fog?.light} light). No tokens yet: put the party on the party squares with add_token or move_token. ` +
          `Key saved to gm-secrets/maps/${a.id}.md.\n\n${g.key}`
      })
      // A plan of each level or floor (the first three) with room numbers.
      const plans = g.levels.flatMap((l) => [
        { scene: l.scene, rooms: l.rooms },
        ...(l.floors ?? []).map((f) => ({ scene: { ...l.scene, map: l.scene.floors!.find((x) => x.level === f.level)!.map, floors: undefined }, rooms: f.rooms }))
      ])
      for (const l of plans.slice(0, 3)) {
        const scene = SceneSchema.parse(l.scene)
        const px = Math.max(14, Math.min(26, Math.floor(1100 / scene.grid.cols)))
        const svg = schematicSvg(scene, l.rooms, px)
        const png = deps.renderSvg ? await deps.renderSvg(svg, scene.grid.cols * px + 18, scene.grid.rows * px + 18).catch(() => null) : null
        if (png?.length) content.push({ type: 'image', data: png.toString('base64'), mimeType: 'image/png' })
      }
      if (!content.some((c) => c.type === 'image')) content.push({ type: 'text', text: '(No plan picture: the app window is not visible. look_at_table shows the map once you switch to it.)' })
      return { content }
    })
  )

  const play = async (t: Table, step: Step): Promise<ReturnType<typeof text>> => text(await playOne(t, step))
  server.registerTool(
    'change_floor',
    {
      title: 'Move tokens to another floor of this map',
      description:
        'Move creatures to another floor of the same battlemap (a map with floors: gallery, cellar, roof): by stairs, climbing, flying through ' +
        'a gap or falling. Plays on the map; the fight and its initiative go on. A fall tells you how many feet: you settle the damage. ' +
        'Same as the change_floor step. The player takes stairs themselves. For another scene use change_level.',
      inputSchema: FloorChangeShape
    },
    guard(async (t, a) => play(t, { type: 'change_floor', ...a }))
  )

  server.registerTool(
    'show_floor',
    {
      title: 'Turn the map to a floor',
      description: 'Turn the map the player sees to a floor (0: the ground floor). They can turn it themselves, and it follows the turns and the action by itself, so use it only to point something out.',
      inputSchema: { floor: FloorLevel }
    },
    guard(async (t, a) => play(t, { type: 'show_floor', floor: a.floor }))
  )

  server.registerTool(
    'change_level',
    {
      title: 'Move tokens to another level',
      description:
        'Move tokens from the current scene to another scene (a level above or below, or any other map) and show it. ' +
        'Default tokens: the party (player tokens and companions). Default square: the stairs there that lead back here. ' +
        'The player can also take linked stairs themselves when out of combat.',
      inputSchema: {
        scene: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
        tokens: z.array(z.string().min(1)).max(30).optional().describe('Token ids or names (default: the party)'),
        cell: z.string().optional().describe('Square to arrive at (they spread out round it)')
      }
    },
    guard(async (t, a) => {
      const scene = t.scene
      if (!scene) throw new TableError('No scene is loaded.')
      const refs =
        a.tokens ??
        scene.tokens.filter((x) => x.owner === 'player' || t.linkedSheet(x)?.kind === 'companion').map((x) => x.id)
      if (!refs.length) throw new TableError('No tokens to move: name them in tokens.')
      const r = await t.moveToScene(refs, a.scene, a.cell)
      await t.logLine('gm', 'view', `${r.moved.map((m) => m.name).join(', ')} ${r.moved.length > 1 ? 'arrive' : 'arrives'} at ${r.scene.name}.`)
      return text(`Moved to "${r.scene.name}": ${r.moved.map((m) => `${m.name} ${m.cell}`).join(', ')}. The table shows it now.`)
    })
  )
}
