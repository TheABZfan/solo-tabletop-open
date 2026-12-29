import { z } from 'zod'
import path from 'node:path'
import { promises as fs } from 'node:fs'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { FILLS, ROOFS, RecipeShape, TokenSchema, type Floor, type Scene, type Token } from '../shared/scene'
import { DOOR_STYLES, WINDOW_STYLES } from '../shared/openings'
import { TIMES, WEATHER } from '../shared/places'
import { changeLook, lookWords } from './tableMapLook'
import { TERRAIN_NAMES } from '../shared/terrain'
import { floorName, floorOf } from '../shared/floors'
import { BRIDGE_STYLES, layBridges } from '../shared/bridges'
import { settledWords, settleMap, type SettledMap } from '../shared/mapSettle'
import { looseStairs } from './tableLevels'
import { floorList, noFloor } from './floorRefs'
import { FloorLevel } from './tableFloors'
import { TableError } from './jsonStore'
import { text, type Guard, type ToolDeps } from './mcpToolKit'
import { battlemapPreview } from './mcpLookTools'

const RECIPE_HELP =
  'Shapes are drawn in order (later on top). Types: rect {from, to} (squares, inclusive); circle {center, radius in squares}; ' +
  'polygon {points} and line {points, width?} use grid corners ("C4" = top-left corner of square C4; use one past the last ' +
  'square for the far edges); door {cell, side: n|e|s|w, open?, locked?, style?, span?}; label {cell, text, size?, color?}; ' +
  `Door styles: ${DOOR_STYLES.join(', ')}. window {cell, side facing out, style?: ${WINDOW_STYLES.join('|')}, open?, locked?, span?}. span: squares wide, counted east or south. ` +
  `bridge {from, to, style: ${BRIDGE_STYLES.join('|')}, width?, fill?, rails?, broken?}: from and to are its end squares; it finds the banks and adds its rails, so never draw a bridge as a rect. ` +
  'light {cell, bright ft, dim ft (extra ring beyond bright), color?} for torches and braziers (they matter in dark fog scenes). ' +
  'Lines are walls unless given another kind; walls (lines, wall rects and polygons) and closed doors block sight when fog is on. ' +
  'Leave a gap in a wall line where a door or window goes, or run the wall through it: an open one clears its own edge. ' +
  `Every shape takes kind (floor, wall, water, difficult, hazard, prop, void), fill (${FILLS.join(', ')} or "#rrggbb", or a name with its own colour: "rock#8a4a34", "brick#8a8f98"), opacity. Wall lines, bridges and stone or wooden objects take fill too. ` +
  `For any ground that isn't ordinary floor give terrain (${TERRAIN_NAMES.join(', ')}) and for water, mud and pits depth in feet: ` +
  'the player sees the name and depth when they point at it, and never sees note. Leave them out for something they have not found. ' +
  'Heights (for line of sight between creatures): walls, doors and objects take height in feet (defaults: wall 15, timber 12, ' +
  'palisade 10, hedge 6, fence 4, railing 3, rough rock and cliffs and wall rects floor to ceiling; 5 ft or less can be seen over but still stops walking); floor areas take elevation in feet for ' +
  'raised ground (a tower top 25, a wall-walk 10, a roof, a cliff top): creatures on it see over lower walls.'

/** The table at a glance and the scenes (battlemaps): describe, look, list, create, change and switch. */
export function registerSceneTools(server: McpServer, guard: Guard, deps: ToolDeps): void {
  // ------------------------------------------------------------ state
  server.registerTool(
    'get_table_state',
    {
      title: 'Get table state',
      description:
        'Describe the table: current scene, every token (hidden ones flagged) with square, size, HP and conditions, ' +
        'the initiative order, recent rolls, and any file problems.',
      inputSchema: {}
    },
    guard(async (t) => text(t.describe()))
  )

  server.registerTool(
    'look_at_table',
    {
      title: 'Look at the table',
      description:
        'See what the player sees: a text description of the table plus a screenshot of the map pane (whatever tab they are on). ' +
        'The screenshot is also saved as last-look.png in the campaign folder. To check a picture you made, use look.',
      inputSchema: {}
    },
    guard(async (t) => {
      const r = text(t.describe())
      const shot = deps.screen ? await deps.screen() : { png: deps.capture ? await deps.capture() : null, note: '' }
      const png = shot.png
      if (shot.note) r.content.push({ type: 'text', text: shot.note })
      if (png && png.length) {
        await fs.writeFile(path.join(t.dir, 'last-look.png'), png)
        r.content.push({ type: 'image', data: png.toString('base64'), mimeType: 'image/png' })
        r.content.push({ type: 'text', text: 'Screenshot saved to last-look.png in the campaign folder.' })
      } else {
        if (!shot.note) r.content.push({ type: 'text', text: 'No screenshot: the app window is not visible right now.' })
      }
      return r
    })
  )

  // ------------------------------------------------------------ scenes
  server.registerTool(
    'list_scenes',
    { title: 'List scenes', description: 'List the scenes (maps) in this campaign.', inputSchema: {} },
    guard(async (t) => {
      const scenes = await t.listScenes()
      return text(scenes.map((s) => `${s.current ? '* ' : '- '}${s.id}: ${s.name}`).join('\n') || 'No scenes.')
    })
  )

  server.registerTool(
    'create_scene',
    {
      title: 'Create scene',
      description:
        'Create a new scene (a battlemap) from a recipe of simple shapes, with optional tokens, and switch the table to it. ' +
        RECIPE_HELP,
      inputSchema: {
        id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/).describe('File name, e.g. "tavern"'),
        name: z.string().min(1),
        cols: z.number().int().min(1).max(200),
        rows: z.number().int().min(1).max(200),
        feet: z.number().positive().optional().describe('Feet per square, default 5'),
        background: z.string().optional().describe('Fill behind everything'),
        map: z.array(RecipeShape).optional(),
        tokens: z.array(TokenSchema).optional(),
        switch_to: z.boolean().optional().describe('Show it now (default true)'),
        overwrite: z.boolean().optional()
      }
    },
    guard(async (t, a) => {
      const laid = layBridges(a.map ?? [], { grid: a, background: a.background })
      const settled = settleMap(laid.map, { cols: a.cols, rows: a.rows }, { avoid: a.tokens?.map((x) => x.cell) })
      const s = await t.createScene(
        {
          schemaVersion: 1,
          id: a.id,
          name: a.name,
          grid: { cols: a.cols, rows: a.rows, feet: a.feet ?? 5 },
          background: a.background,
          map: settled.map,
          tokens: (a.tokens ?? []) as Token[]
        },
        { overwrite: a.overwrite, switchTo: a.switch_to }
      )
      const r = text(
        `Created scene "${s.name}" (${s.grid.cols} × ${s.grid.rows}) with ${s.map.length} shapes and ${s.tokens.length} tokens` +
          (a.switch_to === false ? '.' : ', and switched the table to it.') +
          laid.words +
          settledWords(settled) +
          looseStairs(s)
      )
      r.content.push(...(await battlemapPreview(t, deps, s.id)))
      return r
    })
  )

  server.registerTool(
    'update_map',
    {
      title: 'Update map',
      description:
        'Change a scene\'s map recipe: replace it (map), add shapes (add), remove shapes by number (remove, 1-based), ' +
        'or change the name, size or background. Defaults to the current scene. floor: work on another floor of the same map (1 above the ' +
        'ground floor, -1 the cellar); a level the map does not have yet is added, and needs floor_name. On an upper floor whatever you do ' +
        'not draw, and every kind "void" area, is open: the floor below shows and can be fallen to. gm_guide maps explains floors. ' +
        RECIPE_HELP,
      inputSchema: {
        scene: z.string().optional(),
        map: z.array(RecipeShape).optional().describe('Replace all shapes'),
        add: z.array(RecipeShape).optional().describe('Shapes to append'),
        remove: z.array(z.number().int().min(1)).optional().describe('Shape numbers to remove (1 = first)'),
        floor: FloorLevel.optional().describe('Which floor (default 0, the ground floor)'),
        floor_name: z.string().min(1).max(40).optional().describe('What its button says: "Gallery", "Cellar", "Roof"'),
        floor_height: z.number().min(-1000).max(1000).optional().describe('Feet above the ground floor (default 10 a level; negative below)'),
        floor_light: z.enum(['bright', 'dim', 'dark']).optional().describe("Its light in fog, when it differs from the scene's"),
        floor_hidden: z.boolean().optional().describe('The player does not know this floor exists until they get there or you show_floor it'),
        remove_floor: z.boolean().optional().describe('Take this floor away (move its tokens first)'),
        name: z.string().optional(),
        cols: z.number().int().min(1).max(200).optional(),
        rows: z.number().int().min(1).max(200).optional(),
        background: z.string().optional()
      }
    },
    guard(async (t, a) => {
      const { store, temporary } = await t.sceneStore(a.scene)
      let changed: Scene
      const level = a.floor ?? 0
      let settled: SettledMap | null = null
      let bridges = ''
      try {
        const s = await store.setMap((s) => {
          const floor = s.floors?.find((f) => f.level === level)
          if (a.remove_floor) {
            if (!floor) throw new TableError(level ? noFloor(s, level) : 'The ground floor is the map itself: it stays.')
            const there = s.tokens.filter((x) => floorOf(x) === level)
            if (there.length) throw new TableError(`${there.map((x) => x.name).join(', ')} ${there.length > 1 ? 'are' : 'is'} still on ${floor.name}. Move them with change_floor first.`)
            const left = s.floors!.filter((f) => f !== floor)
            return { floors: left.length ? left : undefined }
          }
          if (level && !floor && !a.floor_name) throw new TableError(`${noFloor(s, level)} To add it, give floor_name.`)
          const old = level ? (floor?.map ?? []) : s.map
          const under = { grid: { cols: a.cols ?? s.grid.cols, rows: a.rows ?? s.grid.rows }, background: a.background ?? (level ? floor?.background : s.background), upper: level > 0 }
          const whole = a.map && layBridges(a.map, under)
          let map = whole?.map ?? old
          if (a.remove?.length) {
            const bad = a.remove.filter((n) => n > map.length)
            if (bad.length) throw new TableError(`There is no shape #${bad[0]}; the map has ${map.length} shapes.`)
            map = map.filter((_, i) => !a.remove!.includes(i + 1))
          }
          const added = a.add && layBridges(a.add, under, map)
          if (added) map = [...map, ...added.map]
          bridges = (whole?.words ?? '') + (added?.words ?? '')
          // What is new finds a free square; what was there before stays as it is.
          const before = new Set(old.map((x) => JSON.stringify(x)))
          settled = settleMap(map, { cols: a.cols ?? s.grid.cols, rows: a.rows ?? s.grid.rows }, {
            upper: level > 0,
            only: (i) => !before.has(JSON.stringify(map[i])),
            avoid: s.tokens.filter((x) => floorOf(x) === level).map((x) => x.cell)
          })
          map = settled.map
          if (level) {
            const next: Floor = {
              ...(floor ?? { level, name: a.floor_name! }),
              map,
              ...(a.floor_name ? { name: a.floor_name } : {}),
              ...(a.floor_height !== undefined ? { height: a.floor_height } : {}),
              ...(a.floor_light ? { light: a.floor_light } : {}),
              ...(a.floor_hidden !== undefined ? { hidden: a.floor_hidden || undefined } : {}),
              ...(a.background ? { background: a.background } : {})
            }
            const others = (s.floors ?? []).filter((f) => f.level !== level)
            return { floors: [...others, next].sort((x, y) => x.level - y.level), ...(a.name ? { name: a.name } : {}) }
          }
          return {
            map,
            ...(a.floor_name ? { ground: a.floor_name } : {}),
            ...(a.name ? { name: a.name } : {}),
            ...(a.background ? { background: a.background } : {}),
            grid: { ...s.grid, cols: a.cols ?? s.grid.cols, rows: a.rows ?? s.grid.rows }
          }
        })
        changed = s
      } finally {
        if (temporary) await store.close()
      }
      const shapes = level ? changed.floors?.find((f) => f.level === level)?.map.length : changed.map.length
      const r = text(
        a.remove_floor
          ? `Floor ${level} is gone. Floors now: ${floorList(changed)}.`
          : `Scene "${changed.name}"${changed.floors?.length ? `, floor ${level} (${floorName(changed, level)}),` : ''} now has ${shapes} shapes.${changed.floors?.length ? ` Floors: ${floorList(changed)}.` : ''}${looseStairs(changed)}${bridges}${settled ? settledWords(settled) : ''}`
      )
      r.content.push(...(await battlemapPreview(t, deps, changed.id, a.remove_floor ? 0 : level)))
      return r
    })
  )

  server.registerTool(
    'map_look',
    {
      title: 'How a battlemap is drawn',
      description:
        'Roofs, light and weather on a battlemap: only its look, never what anyone can see or do. Maps already have raised walls, roofs on houses ' +
        "(lifting while the party is inside) and the campaign's hour and weather; use this to change that. flat: true draws the plain flat map " +
        'when the raised one does not suit a place. No change: tells how it looks now. gm_guide maps explains it.',
      inputSchema: {
        scene: z.string().optional(),
        roofs: z.enum(['on', 'off']).optional().describe('Every roof on this map'),
        roof_off: z.array(z.string().max(12)).max(40).optional().describe('Take the roof off these houses: any square inside each'),
        roof_on: z.array(z.string().max(12)).max(40).optional(),
        roof_kind: z.enum(ROOFS).optional(),
        flat: z.boolean().optional(),
        sky: z.enum(['open', 'covered', 'auto']).optional().describe('Open to sun and rain, or underground, when the app guessed wrong'),
        time: z.enum([...TIMES, 'auto']).optional().describe("auto: the campaign's own"),
        weather: z.enum([...WEATHER, 'auto']).optional()
      }
    },
    guard(async (t, a) => {
      const { scene, ...change } = a
      const { store, temporary } = await t.sceneStore(scene)
      try {
        const asked = Object.values(change).some((v) => v !== undefined)
        return text(lookWords(asked ? await changeLook(store, change) : store.current!))
      } finally {
        if (temporary) await store.close()
      }
    })
  )

  server.registerTool(
    'set_scene',
    {
      title: 'Set scene',
      description: 'Switch the table to another scene.',
      inputSchema: { id: z.string().min(1) }
    },
    guard(async (t, a) => {
      await t.setScene(a.id)
      return text(`The table now shows "${t.scene?.name ?? a.id}".`)
    })
  )
}
