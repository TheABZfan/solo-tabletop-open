import { promises as fs } from 'node:fs'
import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Table } from './table'
import { fail, text, type Content, type Guard, type ToolDeps, type ToolResult } from './mcpToolKit'
import { mapView } from '../shared/places'
import { cardSvg, checkCardArt, movedInCard, CARD_H, CARD_W } from '../shared/cardArt'
import { mapLayers, mapSvg } from '../shared/mapArt'
import { sceneView, type Scene, type SceneView, type Shape } from '../shared/scene'
import { parseSquareBox } from '../shared/look'
import { cardArtNow, currentView } from './places'
import { FloorLevel } from './tableFloors'
import { noFloor } from './floorRefs'
import { floorCell, floorName, hasFloor } from '../shared/floors'
import type { ArtRecipe } from '../shared/tokenArt'
import { handoutView } from './handouts'
import { imageKind } from '../shared/images'

// The GM's eyes: look again at anything it drew (scene cards, region maps, battlemaps, token pictures) or at
// the player's screen, so it can spot what is wrong and fix it. Pictures are drawn by the window off screen.

const WHATS = ['card', 'map', 'battlemap', 'token', 'image', 'paper', 'screen'] as const

const LOOK_HELP =
  'Look at a picture you made, as it is drawn in the app, to check it and fix it. what: ' +
  '"card" a scene card picture (id: card id or name; default the card on the table now), with its picture notes; ' +
  '"map" a region or city map (id; default the one on the table; view "player" shows only what the player can see, "gm" ' +
  'everything, hidden places too); "battlemap" a battlemap (id: scene id, default the current scene; view "gm" (default) ' +
  "leaves the fog off, \"player\" shows the player's fog; area: squares to zoom in on, e.g. \"C4:H12\"). The current scene is " +
  "the live map with every sprite and light, drawn off screen (the player's view does not move); another scene is drawn on its " +
  'own, tokens as plain discs. Hidden tokens are never drawn (they are listed). "token" a token picture (id: a picture id ' +
  'from tokens/, or a token on the current scene by name or id: the sprite it really wears). "image" a picture from the player\'s Images folder (id: its name; no id lists them). "paper" a letter, paper or book (id: its id or name). "screen" a screenshot of ' +
  "what the player's screen shows now (like look_at_table). Look after you build something and whenever the player says a picture " +
  'looks wrong: look, fix, look again. Each picture costs some memory, so look to check or fix, not every turn.'

type LookArgs = { what: (typeof WHATS)[number]; id?: string; view?: 'player' | 'gm'; area?: string; floor?: number; page?: number }

const image = (data: Buffer, mimeType = 'image/png'): Content => ({ type: 'image', data: data.toString('base64'), mimeType })
const fromDataUrl = (url: string): Content => {
  const m = /^data:(image\/(?:png|jpeg));base64,(.*)$/s.exec(url)
  return m ? { type: 'image', data: m[2], mimeType: m[1] } : { type: 'text', text: '(The picture came back broken.)' }
}
const NO_WINDOW = '(No picture: the app window is closed or still starting. Try again in a moment.)'

export function registerLookTools(server: McpServer, guard: Guard, deps: ToolDeps): void {
  server.registerTool(
    'look',
    {
      title: 'Look at a picture',
      description: LOOK_HELP,
      inputSchema: {
        what: z.enum(WHATS),
        id: z.string().max(80).optional(),
        view: z.enum(['player', 'gm']).optional(),
        area: z.string().max(20).optional().describe('battlemap only: squares to zoom in on, e.g. "C4:H12"'),
        page: z.number().int().min(1).max(2000).optional().describe('paper only, for a book: the page to start from'),
        floor: FloorLevel.optional().describe('battlemap only: which floor of a map with several (default 0, the ground floor)')
      }
    },
    guard(async (t, a: LookArgs) => {
      switch (a.what) {
        case 'card':
          return lookCard(t, a, deps)
        case 'map':
          return lookMap(t, a, deps)
        case 'battlemap':
          return lookBattlemap(t, a, deps)
        case 'token':
          return lookToken(t, a, deps)
        case 'image':
          return lookImage(t, a, deps)
        case 'paper':
          return lookPaper(t, a, deps)
        case 'screen':
          return lookScreen(deps)
      }
    })
  )
}

function findCard(t: Table, id: string | undefined): { id: string; name: string; card: NonNullable<ReturnType<Table['cards']['get']>> } | null {
  const ref = id ?? (() => {
    const v = currentView(t)
    return v.kind === 'card' ? v.id : undefined
  })()
  if (!ref) return null
  const k = ref.trim().toLowerCase()
  const hit = t.cards.entries().find(([cid, c]) => cid.toLowerCase() === k || c.name.toLowerCase() === k)
  return hit ? { id: hit[0], name: hit[1].name, card: hit[1] } : null
}

async function lookCard(t: Table, a: LookArgs, deps: ToolDeps): Promise<ToolResult> {
  const c = findCard(t, a.id)
  if (!c) {
    const all = t.cards.entries().map(([id, x]) => `${id} (${x.name})`)
    return fail(`${a.id ? `There is no scene card "${a.id}".` : 'No scene card is on the table; give an id.'} Cards: ${all.join(', ') || 'none'}.`)
  }
  const art = cardArtNow(t, c.card)
  const warnings = checkCardArt(art, c.id)
  const v = currentView(t)
  const shown = v.kind === 'card' && v.id.toLowerCase() === c.id.toLowerCase()
  const r = text(
    `Scene card "${c.name}" (id ${c.id})${shown ? ', on the table now' : ''}. This is the picture as the player sees it on the card.` +
      (warnings.length ? `\nPicture notes:\n${warnings.map((w) => `- ${w}`).join('\n')}` : '\nPicture notes: none.') +
      movedInCard(art, c.id) +
      '\nFix it with write_scene_card (art is replaced whole), then look again.'
  )
  const png = deps.renderSvg ? await deps.renderSvg(cardSvg(art, c.id), CARD_W, CARD_H).catch(() => null) : null
  r.content.push(png?.length ? image(png) : { type: 'text', text: NO_WINDOW })
  return r
}

async function lookMap(t: Table, a: LookArgs, deps: ToolDeps): Promise<ToolResult> {
  const v = currentView(t)
  const ref = a.id ?? (v.kind === 'region' ? v.id : undefined)
  const hit = ref ? t.maps.entries().find(([id, m]) => id.toLowerCase() === ref.toLowerCase() || m.name.toLowerCase() === ref.toLowerCase()) : undefined
  if (!hit) {
    const all = t.maps.entries().map(([id, m]) => `${id} (${m.name})`)
    return fail(`${ref ? `There is no map "${ref}".` : 'No region map is on the table; give an id.'} Maps: ${all.join(', ') || 'none'}.`)
  }
  const [id, m] = hit
  const gm = a.view === 'gm'
  const full = gm ? { ...m, features: m.features.map((f) => ({ ...f, hidden: false })), places: m.places.map((p) => ({ ...p, hidden: false })) } : m
  const view = mapView(id, full)
  const hidden = m.places.filter((p) => p.hidden).length + m.features.filter((f) => f.hidden).length
  const r = text(
    `Map "${m.name}" (id ${id})${gm ? ', everything shown (hidden things too)' : ", as the player sees it"}` +
      `${hidden ? `; ${hidden} hidden place(s)/feature(s)${gm ? '' : ' left out'}` : ''}. ${m.revealed ? 'Unlocked in their Maps tab.' : 'Not unlocked yet.'} Fix it with write_map.`
  )
  const l = mapLayers(view)
  const picture = m.image && deps.mapPicture ? await deps.mapPicture(m.image).catch(() => null) : null
  const png = deps.renderSvg ? await deps.renderSvg(mapSvg(view, picture), l.width, Math.round(l.height)).catch(() => null) : null
  r.content.push(png?.length ? image(png) : { type: 'text', text: NO_WINDOW })
  return r
}

/** A scene for a picture drawn on its own: like the player's view but secret doors drawn as doors and every visible token. */
function gmSceneView(s: Scene, gm: boolean): SceneView {
  if (!gm) return sceneView(s)
  const v = sceneView(s, undefined, undefined, undefined, { knowsFloor: () => true })
  const bare = (map: Shape[]): Shape[] =>
    map.map((sh) => {
      const { note: _note, ...rest } = sh as Shape & { locked?: boolean; note?: string }
      delete rest.locked
      return rest as Shape
    })
  return { ...v, map: bare(s.map), ...(v.floors ? { floors: v.floors.map((f) => ({ ...f, map: bare(s.floors!.find((x) => x.level === f.level)!.map) })) } : {}) }
}

/** saved: draw the scene as it is saved, not the live map, which can be a moment behind a change just made. */
async function lookBattlemap(t: Table, a: LookArgs, deps: ToolDeps, saved = false): Promise<ToolResult> {
  const current = t.scene
  const wanted = a.id ?? current?.id
  if (!wanted) return fail('No scene is on the table; give a scene id (list_scenes).')
  const { store, temporary } = await t.sceneStore(wanted)
  let scene: Scene | null
  try {
    scene = store.current
  } finally {
    if (temporary) await store.close()
  }
  if (!scene) return fail(`Scene "${wanted}" could not be read.`)
  const live = !saved && !!current && current.id.toLowerCase() === scene.id.toLowerCase()
  const gm = a.view !== 'player'
  const box = a.area ? parseSquareBox(a.area, scene.grid.cols, scene.grid.rows) : undefined
  if (a.area && !box) return fail(`"${a.area}" is not a square range on this ${scene.grid.cols} × ${scene.grid.rows} map (e.g. "C4:H12").`)
  const floor = a.floor ?? 0
  if (!hasFloor(scene, floor)) return fail(noFloor(scene, floor))
  if (!deps.snapshotMap) return text(`${NO_WINDOW}`)
  const ask = { sceneId: scene.id, ...(floor ? { floor } : {}), ...(box ? { area: box } : {}) }
  let ans = await deps.snapshotMap({ ...ask, fog: !gm, ...(live ? {} : { scene: gmSceneView(scene, gm) }) })
  // The live map can lag a moment behind a scene switch: draw the scene on its own instead.
  if (!ans.ok && live) ans = await deps.snapshotMap({ ...ask, fog: false, scene: gmSceneView(scene, gm) })
  const hidden = scene.tokens.filter((x) => x.hidden)
  const tokens = scene.tokens.filter((x) => !x.hidden).map((x) => `${x.name} ${floorCell(x.cell, x.floor)}`)
  const lines = [
    `Battlemap "${scene.name}" (id ${scene.id}, ${scene.grid.cols} × ${scene.grid.rows})${scene.floors?.length ? `, floor ${floor} (${floorName(scene, floor)})` : ''}` +
      `${box ? `, squares ${a.area!.toUpperCase()}` : ''}. ` +
      (ans.ok && ans.live
        ? `The live map${gm ? ' with the fog off (the player sees less)' : " with the player's fog"}; secret doors look like wall here.`
        : `Drawn on its own${live ? '' : ' (not on the table)'}: tokens are plain discs${gm ? ', secret doors drawn as doors' : ''}, no fog.`),
    tokens.length ? `Tokens: ${tokens.join(', ')}.` : 'No tokens.',
    ...(hidden.length ? [`Hidden (not drawn): ${hidden.map((x) => `${x.name} ${floorCell(x.cell, x.floor)}`).join(', ')}.`] : []),
    'Fix with update_map, set_door, move_token or the fog tools, then look again.'
  ]
  const r = text(lines.join('\n'))
  r.content.push(ans.ok ? fromDataUrl(ans.url) : { type: 'text', text: `(No picture: ${ans.reason})` })
  return r
}

async function lookToken(t: Table, a: LookArgs, deps: ToolDeps): Promise<ToolResult> {
  if (!a.id) return fail('Give id: a picture id (tokens/<id>.json) or a token on the current scene.')
  // A token on the current scene first: the sprite it really wears (automatic sprites, company colours, mounts).
  const k = a.id.trim().toLowerCase()
  const tok = t.scene?.tokens.find((x) => x.id.toLowerCase() === k || x.name.toLowerCase() === k)
  let recipe: ArtRecipe | undefined
  let label: string
  if (tok) {
    const view = t.view()
    const tv = view.scene?.tokens.find((x) => x.id === tok.id)
    recipe = (tv?.art ? view.art[tv.art] : undefined) ?? (tok.art ? t.art.get(tok.art)?.art : undefined)
    label = `${tok.name} (${tok.cell})${tv?.art ? `, wearing "${tv.art.split('~')[0]}"` : ''}${tok.hidden ? ', hidden from the player' : ''}`
    if (!recipe) return text(`${label} has no picture: it is drawn as a plain disc with its initials.`)
  } else {
    recipe = t.art.get(a.id)?.art
    label = `Token picture "${a.id}"`
    if (!recipe) return fail(`There is no token "${a.id}" on the current scene and no token picture with that id (list_token_art).`)
  }
  const r = text(`${label}. Fix it with make_svg_token, make_creature_sprite or update_token, then look again.`)
  const png = deps.renderArt ? await deps.renderArt(recipe).catch(() => null) : null
  r.content.push(png?.length ? image(png) : { type: 'text', text: NO_WINDOW })
  return r
}

/** The biggest WebP or GIF sent as it is (the model takes about 5 MB once encoded). */
const RAW_IMAGE_MAX = 3_500_000

async function lookImage(t: Table, a: LookArgs, deps: ToolDeps): Promise<ToolResult> {
  await t.images.refresh()
  const names = t.images.view().images.map((i) => i.path.slice('images/'.length))
  const all = names.length ? `${names.slice(0, 60).join(', ')}${names.length > 60 ? ` and ${names.length - 60} more` : ''}` : 'none yet'
  if (!a.id) return text(`Pictures in the player's Images folder (newest first): ${all}.`)
  const rel = t.images.find(a.id)
  const file = rel ? t.images.file(rel) : null
  if (!rel || !file) return fail(`There is no picture "${a.id}" in the Images folder. Pictures: ${all}.`)
  const worn = t.sheets.list().filter((s) => s.portrait === rel).map((s) => s.name)
  const r = text(`"${rel}", from the player's Images folder.${worn.length ? ` It is the portrait of ${worn.join(' and ')}.` : ''}`)
  const raw = await fs.readFile(file).catch(() => null)
  const kind = raw && imageKind(raw)
  const small = kind === 'png' || kind === 'jpg' ? await deps.shrinkPicture?.(file).catch(() => null) : null
  if (small) r.content.push(image(small.data, small.mimeType))
  else if (raw && kind && raw.length <= RAW_IMAGE_MAX) r.content.push(image(raw, kind === 'jpg' ? 'image/jpeg' : `image/${kind}`))
  else r.content.push({ type: 'text', text: kind ? '(No picture: the file is too big to look at.)' : "(No picture: the file can't be read as one.)" })
  return r
}

async function lookPaper(t: Table, a: LookArgs, deps: ToolDeps): Promise<ToolResult> {
  const ref = a.id ?? t.handoutPile[0]
  if (!ref) return fail('Give the id of the paper (handout {action: "list"} shows them).')
  const { id, item } = t.handouts.find(ref)
  const r = text(`"${item.name}" (${id})${t.handoutPile.includes(id) ? ', on their screen now' : ''}. ${item.book ? 'Fix it with write_book and this id: a page you give replaces the one with that number.' : 'Fix it with write_handout and this id: what you leave out stays as it is, drawings and notes are replaced whole.'}`)
  const { page } = a
  r.content.push(await paperPicture(t, id, deps, page ? item.book?.pages.flatMap((p, i) => ((p.number ?? 0) >= page ? [i] : [])) : undefined))
  return r
}

/** The paper as the player sees it; of a book the covers and these of its pages. */
export async function paperPicture(t: Table, id: string, deps: ToolDeps, pages?: number[]): Promise<Content> {
  const png = await deps.renderPaper?.(handoutView(id, t.handouts.find(id).item), pages).catch(() => null)
  // Books come as JPEG.
  return png?.length ? image(png, png[0] === 0xff ? 'image/jpeg' : 'image/png') : { type: 'text', text: NO_WINDOW }
}

async function lookScreen(deps: ToolDeps): Promise<ToolResult> {
  if (deps.screen) {
    const s = await deps.screen()
    const r = text(s.note)
    if (s.png?.length) r.content.push(image(s.png))
    return r
  }
  const png = deps.capture ? await deps.capture() : null
  return png?.length ? { content: [image(png)] } : text('No screenshot: the app window is not visible right now.')
}

/** A small picture of a battlemap (fog off) to go with the tools that build one; nothing when it can't be drawn. */
export async function battlemapPreview(t: Table, deps: ToolDeps, sceneId: string, floor = 0): Promise<Content[]> {
  if (!deps.snapshotMap) return []
  const r = await lookBattlemap(t, { what: 'battlemap', id: sceneId, view: 'gm', floor }, { ...deps, snapshotMap: (req) => deps.snapshotMap!({ ...req, maxPx: 1000 }) }, true).catch(() => null)
  const pic = r?.content.find((c) => c.type === 'image')
  return pic ? [{ type: 'text', text: 'Here is the map as it is now (fog off, tokens as plain discs). What is wrong in it, the player will see too: fix that before you show it or go on. look battlemap with an area zooms in.' }, pic] : []
}
