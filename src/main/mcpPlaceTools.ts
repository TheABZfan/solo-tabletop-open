import { z } from 'zod'
import { dueAfterDayChange } from './calendar'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Table } from './table'
import { checkStepFull, runStep, stepOnMap, type Step } from './steps'
import type { ToolResult, Content } from './mcpTools'
import { CARD_AIR, CARD_DAMAGE, CARD_CROWDS, CARD_FLAVOURS, CARD_LAYOUTS, CARD_PARTS, CARD_WEALTH, CARD_WEATHER, CARD_WORKS, FEATURE_KINDS, MARKS, PACES, TIMES, WEATHER, mapView, wareId, type RegionMap } from '../shared/places'
import { landmarkHint } from '../shared/cardLandmark'
import { cardSvg, checkCardArt, movedInCard, CARD_H, CARD_W } from '../shared/cardArt'
import { mapLayers, mapSvg } from '../shared/mapArt'
import { missingFromPicture } from '../shared/cardWords'
import { CardInputShape, MapInputShape, cardArtNow, revealMap, worldOf, writeCard, writeMap } from './places'
import { MarkPlaceShape, markPlace } from './mapPlaces'
import { noteMagicItems } from './magicItemDraw'

type Guard = <A>(fn: (t: Table, a: A) => Promise<ToolResult>) => (a: A) => Promise<ToolResult>

export interface PlaceDeps {
  /** PNG of an SVG, drawn by the window (null if it can't). */
  renderSvg?: (svg: string, width: number, height: number) => Promise<Buffer | null>
  /** A map picture, shrunk, as a data: URL (null if it can't be read). */
  mapPicture?: (ref: string) => Promise<string | null>
}

const text = (t: string): ToolResult => ({ content: [{ type: 'text', text: t }] })

async function playOne(t: Table, step: Step): Promise<string> {
  await checkStepFull(t, step)
  return t.stage.single((id) => runStep(t, step, id), { map: stepOnMap(step) })
}

async function withPreview(deps: PlaceDeps, svg: string, w: number, h: number, r: ToolResult): Promise<ToolResult> {
  const png = deps.renderSvg ? await deps.renderSvg(svg, w, h).catch(() => null) : null
  if (png?.length) r.content.push({ type: 'image', data: png.toString('base64'), mimeType: 'image/png' } as Content)
  else r.content.push({ type: 'text', text: '(No preview: the app window is not visible.)' })
  return r
}

const CARD_HELP =
  'A scene card is a parchment page shown instead of the battlemap for shops, taverns, streets, temples and camps: name, ' +
  'subtitle, mood (two or three sentences), a picture, the NPCs present (NPC card ids; only revealed cards show), things to ' +
  'look at, the ambience and music that come in when it is shown, and optionally a shop. ' +
  `Picture (art), all in words: layout (${CARD_LAYOUTS.join(', ')}; it sets the camera: a street seen down the road, a room ` +
  'from its doorway, or open land), time (' + TIMES.join(', ') + `), weather (${CARD_WEATHER.join(', ')}), air (${CARD_AIR.join(', ')}: stars, haze and lamplight on the sky; it fits the place by itself), crowd (${CARD_CROWDS.join(', ')}; ` +
  `individual people are never drawn, put them in npcs), wealth (${CARD_WEALTH.join(', ')}) and flavour (${CARD_FLAVOURS.join(', ')}): ` +
  `they pick its walls, furniture, lamps and what hangs about, damage (${CARD_DAMAGE.join(', ')}: what fire, war or time did to the whole place; a part can have its own), works (${CARD_WORKS.join(', ')}: builders at work on the place, or on one building of it), in rooms size (tiny, small, medium, large, huge, or feet: "40 x 80 ft") and roof (hole, half, gone), palette {sky, ground, wall, wood}, ` +
  `and parts: {part (${CARD_PARTS.join(', ')}), side (left, centre, right), depth (front, middle, back), color, color2, style, ` +
  'count, text, lit, at, damage}. No positions or sizes: every part has its real size and the app finds it a free spot. at ties it to another ' +
  'part: "on cart", "beside building", "behind tent", "in front of hearth", "across road", "around campfire"; use it whenever the words say so. ' +
  'arrange (row, ring, scattered) with count; ground patches (style, side, depth, edge sharp or soft), single stones, plants, frosted or snowy ' +
  'trees and shadows (away, toward, none) are in the guide. Wall things (door, ' +
  'window, arch, hallway, sign, banner, awning, shelf; indoors hearth and rack) go on a wall: in a room left/right are the side ' +
  'walls and centre the back wall; in a street left/right are the houses and centre the far end. A kind of part you add ' +
  "replaces the layout's parts of that kind (except buildings and trees). In open land a knoll is a hill (things at its " +
  'depth stand on it) and a wall is a fort: the towers, first building (gatehouse), door/arch, banners and ditch at its ' +
  'spot join it. A road leads on into the background by itself; its style says where (left, right, winding, straight, fork, crossroads, over the hill, up the hill, round the hill, mountain pass). Animals are a herd (style sheep, goats, cattle, horses, pigs, deer; count), soft shapes like crowds. Read gm_guide scene-cards before drawing. ' +
  'Shop: {name?, note?, wares: [{name, price ("1 gp", "5 sp", "2 gp 5 sp"), stock? (leave out for plenty), bundle? (units per ' +
  'purchase, e.g. 20 arrows), description?, weight? (lb per purchase), rules? (library entry), ammo? (a resource on the ' +
  'sheet to add to, e.g. "Arrows"), hidden?, id?}], buys? {rate (share of the price new, usually 0.5), wants? (inventory headings or words; leave out for anything), note?}}. Set buys on any shop that would buy from them: the app then prices what they sell, and sends the odd ones (magic, no known price) to you as a question; without buys, every sale is a question. Use real prices from the rules. The player buys straight onto their sheet ' +
  '(coins, inventory or ammo, stock) and you hear about it. gmNotes stay hidden. Fields you give replace the card\'s; the ' +
  'rest are kept (shop: null removes the shop); art is replaced whole. All art must be original. Returns a preview and ' +
  'picture notes: fix every one and look at the preview before you show the card. A place keeps its look: its houses, walls and ' +
  "arrangement never change by themselves, and the picture follows the campaign's clock and weather (pass_time, travel), so never " +
  'rewrite a card because night fell or it began to rain. hold: true keeps the time and weather you give.'

const MAP_HELP =
  'A hand-drawn region or city map for travel, in miles (no grid). width and height in miles; x and y are miles from the ' +
  `top-left. features: [{kind (${FEATURE_KINDS.join(', ')}), points: [[x, y], ...], name?, text? (label), width? (rivers, ` +
  'streets: miles), size? (label), hidden?}]. Areas need 3+ points (land is drawn over the sea; if there is any land, the ' +
  'rest is sea), lines (river, road, track, wall, street) 2+, a label 1 point and text. City maps (kind city) use wall, ' +
  `district, street, block and park. places: [{id, name, x, y, mark (${MARKS.join(', ')}), note?, card? (scene card id), ` +
  'scene? (battlemap id), hidden?}]. party {x, y} is the party marker (travel moves it). revealed: true unlocks it in ' +
  "the player's Maps tab. Hidden places and features are not sent to the window until you reveal them (reveal_map). " +
  'town: grow a whole town or city from a few words (streets, houses, walls, fields, all drawn for you), e.g. "walled river ' +
  'town, castle in the north, temple, market" or {about, districts: [names], streets: [names], riverName, sites: [{what, name, side}], ...}; ' +
  'width and height may be left out. Its gates and great buildings come back as places; put a shop or an inn at a house with ' +
  'places: [{id, name, mark, near: "market-square"}] instead of x and y. Use it for every town or city map (gm_guide region-maps). ' +
  'image: draw the map on a picture instead ("world:<file>" from the world folder, or a picture in the campaign folder); ' +
  'width and height must keep the picture\'s shape (width/height = picture width/height), places on it with drawn: true ' +
  'get only a click spot (their name is on the picture), lore: a read_lore id for the place. ' +
  "Fields you give replace the map's; the rest are kept. places replaces the whole list: to add or change one, use mark_place. Returns a preview."

/** The whole map as the GM knows it, hidden things included. */
async function mapPreview(deps: PlaceDeps, id: string, m: RegionMap): Promise<[string, number, number]> {
  const full = mapView(id, { ...m, features: m.features.map((f) => ({ ...f, hidden: false })), places: m.places.map((p) => ({ ...p, hidden: false })) })
  const l = mapLayers(full)
  const picture = m.image && deps.mapPicture ? await deps.mapPicture(m.image).catch(() => null) : null
  return [mapSvg(full, picture), l.width, Math.round(l.height)]
}

export function registerPlaceTools(server: McpServer, guard: Guard, deps: PlaceDeps): void {
  server.registerTool(
    'write_scene_card',
    { title: 'Write a scene card', description: CARD_HELP, inputSchema: CardInputShape },
    guard(async (t, a) => {
      const r = await writeCard(t, a)
      const shop = r.card.shop ? ` Shop: ${r.card.shop.wares.map((w, i) => `${w.name} ${w.price}${w.stock !== undefined && w.stock !== null ? ` (${w.stock} left)` : ''}${w.hidden ? ' [hidden]' : ''} [id ${wareId(w, i)}]`).join(', ')}.` : ''
      const art = cardArtNow(t, r.card)
      const warnings = checkCardArt(art, r.id)
      const missing = missingFromPicture(r.card, r.id)
      const famous = landmarkHint(worldOf(t), { ...r.card, art })
      if (famous) warnings.unshift(famous)
      const words = missing.length ? `\nThe words name ${missing.join(', ')}, not in the picture. Add what should be in view; leave it if it is out of sight.` : ''
      const checks = warnings.length
        ? `\nPicture notes (fix these with write_scene_card, then look at the preview again):\n${warnings.map((w) => `- ${w}`).join('\n')}`
        : '\nPicture notes: none. Still look at the preview: is everything from the mood and things in it, and does it read at a glance?'
      const reminder = a.shop ? await noteMagicItems(t, await t.magicItems().catch(() => null), a.shop.wares.map((w) => w.name), 'shop') : ''
      const res = text(`${r.created ? 'Made' : 'Updated'} scene card "${r.card.name}" (id ${r.id}).${shop}${reminder} Show it with show_view card ${r.id}.${checks}${movedInCard(art, r.id)}${words}`)
      return withPreview(deps, cardSvg(art, r.id), CARD_W, CARD_H, res)
    })
  )

  server.registerTool(
    'write_map',
    { title: 'Write a region or city map', description: MAP_HELP, inputSchema: MapInputShape },
    guard(async (t, a) => {
      const r = await writeMap(t, a)
      const hidden = r.map.places.filter((p) => p.hidden).map((p) => p.id)
      const res = text(
        `${r.created ? 'Made' : 'Updated'} map "${r.map.name}" (id ${r.id}, ${r.map.width}×${r.map.height} miles, ${r.map.features.length} features, ${r.map.places.length} places${hidden.length ? `; hidden: ${hidden.join(', ')}` : ''}). ` +
          `${r.map.town ? `Places: ${r.map.places.map((p) => `${p.id} (${p.name})`).join(', ')}. ` : ''}${r.map.revealed ? 'It is in the Maps tab.' : 'Not unlocked yet (reveal_map).'} Show it with show_view region ${r.id}. The preview shows everything, hidden things included.`
      )
      if (r.dropped.length) res.content.push({ type: 'text', text: `No longer on the map, because places replaces the whole list: ${r.dropped.join(', ')}. If that was not meant, put them back; to add or change one place use mark_place.` } as Content)
      return withPreview(deps, ...(await mapPreview(deps, r.id, r.map)), res)
    })
  )

  server.registerTool(
    'mark_place',
    {
      title: 'Mark one place on a map',
      description:
        "Add, change, move or remove one marker on a region or city map; every other place stays as it is. The player clicks it and a page opens: what they know " +
        '(about: a few short paragraphs in plain words; note: one line), the scene picture and the people they met once they have been there (card: a scene card id), ' +
        `their own notes, and the lore (lore: a read_lore id). mark: ${MARKS.join(', ')}. A new place needs a name and a spot: x and y in miles from the top-left, or near ` +
        '(a place) with direction and miles ("near": "fort-valentia", "direction": "east", "miles": 90); on a grown town near alone finds a house. ' +
        'For a place already there give its id or name and only what changes (null clears note, about, card, scene or lore; name with id renames). ' +
        'hidden: true keeps it from the player until reveal_map. Everything else you write here is theirs to read at once: no secrets. ' +
        'Mark places when the party finds or hears of them, and add to about as they learn more. Returns a preview.',
      inputSchema: MarkPlaceShape
    },
    guard(async (t, a) => {
      const r = await markPlace(t, a)
      return withPreview(deps, ...(await mapPreview(deps, r.id, r.map)), text(r.text))
    })
  )

  server.registerTool(
    'show_view',
    {
      title: 'Show the battlemap, a scene card or a map',
      description:
        'Switch what the table shows (as a step, with a short fade): "battlemap" for fights and tight exploration (id: a scene ' +
        'to switch to), "card" for a scene card (shops, taverns, streets), "region" for a region or city map (travel). The ' +
        "view's own ambience and music crossfade in unless keep_sound. Battlemap steps (moves, effects, initiative) bring the " +
        'battlemap back by themselves. Inside a turn use a view step.',
      inputSchema: {
        view: z.enum(['battlemap', 'card', 'region']),
        id: z.string().max(64).optional(),
        keep_sound: z.boolean().optional()
      }
    },
    guard(async (t, a) => text(await playOne(t, { type: 'view', ...a })))
  )

  server.registerTool(
    'travel',
    {
      title: 'Travel on a region map',
      description:
        'Move the party marker along a route (it walks there on the map, step by step) and write the travel log: day, from, ' +
        `to, miles (worked out along the route), pace (${PACES.join(', ')}: 18, 24 or 30 miles a day), days, weather ` +
        `(${WEATHER.join(', ')}), note. The campaign's day count moves on. Give via for the places or points along the road. ` +
        'Leave out "to" to log a day without moving (camping, resting, waiting out a storm). Shows the map if it is not on show. ' +
        'Inside a turn use a travel step.',
      inputSchema: {
        map: z.string().max(64).optional(),
        to: z.union([z.string().max(64), z.tuple([z.number(), z.number()])]).optional(),
        via: z.array(z.union([z.string().max(64), z.tuple([z.number(), z.number()])])).max(30).optional(),
        pace: z.enum(PACES).optional(),
        days: z.number().min(0).max(365).optional(),
        weather: z.enum(WEATHER).optional(),
        time: z.enum(TIMES).optional(),
        note: z.string().max(300).optional()
      }
    },
    guard(async (t, a) => {
      const fromDay = t.campaign.current?.day ?? 1
      const out = await playOne(t, { type: 'travel', ...a })
      // Days passed on the road: say what is now due on the calendar.
      const due = await dueAfterDayChange(t, fromDay)
      return text(due ? `${out}\n\n${due}` : out)
    })
  )

  server.registerTool(
    'reveal_map',
    {
      title: 'Unlock a map, or reveal places on it',
      description:
        "Unlock a region or city map for the player's Maps tab (they can open it any time; it gets a badge), or lock it again " +
        '(revealed: false). show / hide: place ids or names, or named features (a road, a forest), to reveal or hide on it.',
      inputSchema: {
        map: z.string().min(1).max(64),
        revealed: z.boolean().optional(),
        show: z.array(z.string().max(64)).max(50).optional(),
        hide: z.array(z.string().max(64)).max(50).optional()
      }
    },
    guard(async (t, a) => text(await revealMap(t, a.map, a)))
  )
}
