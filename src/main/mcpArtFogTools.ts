import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Table } from './table'
import type { RulesLibrary } from './rules'
import { TableError } from './jsonStore'
import { checkStepFull, runStep, stepOnMap, type Step } from './steps'
import { EffectPlayShape } from './effectsRun'
import { AreaSchema } from './fog'
import {
  GLYPH_NAMES,
  NAMED_COLORS,
  PATTERNS,
  SIDES,
  TOKEN_SHAPES,
  BORDER_STYLES,
  CreatureArtSchema,
  PixelArtSchema,
  SvgArtSchema,
  monsterArt,
  monsterKind,
  type ArtRecipe
} from '../shared/tokenArt'
import { PRESETS } from '../shared/effects'
import { libraryDefences } from '../shared/defences'
import { CREATURES, matchCreature } from '../shared/creatureArt'
import { RANKS } from '../shared/emblems'
import type { ToolResult, Content } from './mcpTools'

type Guard = <A>(fn: (t: Table, a: A) => Promise<ToolResult>) => (a: A) => Promise<ToolResult>

export interface ArtFogDeps {
  rules?: () => RulesLibrary | null
  /** PNG of a token picture, drawn by the window (null if it can't). */
  renderArt?: (art: ArtRecipe) => Promise<Buffer | null>
}

const text = (t: string): ToolResult => ({ content: [{ type: 'text', text: t }] })

export function slug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 50) || 'token'
  )
}

async function playOne(t: Table, step: Step): Promise<string> {
  await checkStepFull(t, step)
  return t.stage.single((id) => runStep(t, step, id), { map: stepOnMap(step) })
}

/** Find a monster in the rules library: its name as listed, size and creature type. */
export async function findMonster(rules: RulesLibrary | null | undefined, name: string): Promise<{ name: string; size?: string; type?: string; book: string; defences?: string } | null> {
  if (!rules) return null
  const hits = await rules.find(name, { kind: 'monster', limit: 8 })
  const n = name.trim().toLowerCase()
  const pick = hits.find((h) => h.name.toLowerCase() === n && h.book === 'SRD') ?? hits.find((h) => h.name.toLowerCase() === n) ?? hits[0]
  if (!pick) return null
  const k = monsterKind(pick.summary ?? '')
  // The book entry of the same name holds its numbers, resistances among them.
  const defences = hits.filter((h) => h.name === pick.name).map((h) => libraryDefences(h.summary ?? '')).find(Boolean)
  return { name: pick.name, book: pick.book, ...k, ...(defences ? { defences } : {}) }
}

export async function withPreview(deps: ArtFogDeps, art: ArtRecipe, r: ToolResult): Promise<ToolResult> {
  const png = deps.renderArt ? await deps.renderArt(art).catch(() => null) : null
  if (png?.length) r.content.push({ type: 'image', data: png.toString('base64'), mimeType: 'image/png' } as Content)
  else r.content.push({ type: 'text', text: '(No preview: the app window is not visible. The picture is also saved as an .svg next to the recipe.)' })
  return r
}

/**
 * Make (or reuse) the picture for a library monster. A monster a creature sprite suits (dragons,
 * giants, the eye tyrant...) gets that sprite, unless plain asks for the simple disc.
 */
export async function monsterToken(
  t: Table,
  rules: RulesLibrary | null | undefined,
  name: string,
  side: (typeof SIDES)[number] = 'enemy',
  plain = false
): Promise<{ artId?: string; size?: string; type?: string; listed: string; made: boolean; sprite?: string; defences?: string }> {
  const m = await findMonster(rules, name)
  const listed = m?.name ?? name
  // Only the big named monsters get a saved sprite here; everything else wears its automatic sprite (spriteRules).
  const match = plain ? null : [matchCreature(listed), matchCreature(name)].find((x) => x && x.template !== 'animal') ?? null
  if (match) {
    const artId = `sprite-${slug(listed)}${side === 'enemy' ? '' : `-${side}`}`
    const size = m?.size ?? CREATURES[match.template].size
    if (t.art.get(artId)) return { artId, size, type: m?.type, listed, made: false, sprite: match.template, defences: m?.defences }
    const recipe = CreatureArtSchema.parse({ kind: 'creature', template: match.template, preset: match.preset, options: match.options, side })
    await t.art.save(artId, recipe, { name: listed, monster: listed })
    return { artId, size, type: m?.type, listed, made: true, sprite: match.template, defences: m?.defences }
  }
  return { size: m?.size, type: m?.type, listed, made: false, defences: m?.defences }
}

export function registerArtAndFogTools(server: McpServer, guard: Guard, deps: ArtFogDeps): void {
  const putOn = async (t: Table, token: string | undefined, artId: string): Promise<string> => {
    if (!token) return ''
    const tok = await t.stage.single(async () => ({ result: await t.scenes.updateToken(token, (x) => ({ ...x, art: artId })), secret: true }))
    return ` ${tok.name} now uses it.`
  }

  server.registerTool(
    'make_svg_token',
    {
      title: 'Make a simple token picture',
      description:
        'Make a token picture from a recipe (the app draws it; never write SVG yourself): a shape, colours, an optional ' +
        'pattern, a symbol and/or initials, and a border coloured by side (party gold, ally green, neutral grey, enemy red). ' +
        `Shapes: ${TOKEN_SHAPES.join(', ')}. Patterns: ${PATTERNS.join(', ')}. Symbols: ${GLYPH_NAMES.join(', ')}. ` +
        `Rims: ${BORDER_STYLES.join(', ')}. Rank marks: ${RANKS.join(', ')}. A badge is a second small symbol at the top right. ` +
        `Colours: "#rrggbb" or ${Object.keys(NAMED_COLORS).join(', ')}. ` +
        'Or give monster: a name from the rules library (e.g. "Goblin Warrior", "Ogre") and the picture is made from its ' +
        'creature type (symbol and colours) with its initials; anything else you give overrides that. Give token to put the ' +
        'picture on a token now (link more tokens with update_token art). Designs must be your own: never copy a ' +
        'character or creature from a game, film or book. Returns a preview image.',
      inputSchema: {
        id: z.string().max(64).optional().describe('Picture id (tokens/<id>.json). Default from the name or monster'),
        name: z.string().max(80).optional(),
        monster: z.string().max(120).optional().describe('Make it for this monster from the rules library'),
        shape: z.enum(TOKEN_SHAPES).optional(),
        color: z.string().optional(),
        accent: z.string().optional(),
        pattern: z.enum(PATTERNS).optional(),
        glyph: z.string().optional(),
        initials: z.string().max(3).optional(),
        glyph_color: z.string().optional(),
        side: z.enum(SIDES).optional(),
        border_color: z.string().optional(),
        border_style: z.enum(BORDER_STYLES).optional().describe('Rim: single (default), double or studded'),
        rank: z.enum(RANKS).optional().describe('A rank mark under the symbol'),
        badge: z.string().optional().describe('A second small symbol in a disc at the top right'),
        token: z.string().optional().describe('Token name or id to put it on')
      }
    },
    guard(async (t, a: Record<string, string | undefined>) => {
      let base: Record<string, unknown> = { kind: 'svg' }
      let meta: { name?: string; monster?: string } = { name: a.name }
      let note = ''
      if (a.monster) {
        const m = await findMonster(deps.rules?.(), a.monster)
        const listed = m?.name ?? a.monster
        base = { ...monsterArt(listed, m?.type, (a.side as (typeof SIDES)[number]) ?? 'enemy') }
        meta = { name: a.name ?? listed, monster: listed }
        note = m ? ` Made for ${listed} (${m.book}${m.type ? `, ${m.size ?? ''} ${m.type}` : ''}).` : ` "${a.monster}" isn't in the rules library, so it got a plain design.`
      }
      const given = {
        shape: a.shape,
        color: a.color,
        accent: a.accent,
        pattern: a.pattern,
        glyph: a.glyph,
        initials: a.initials,
        glyphColor: a.glyph_color,
        side: a.side,
        borderColor: a.border_color,
        borderStyle: a.border_style,
        rank: a.rank,
        badge: a.badge
      }
      const recipe = SvgArtSchema.safeParse({ ...base, ...Object.fromEntries(Object.entries(given).filter(([, v]) => v !== undefined)) })
      if (!recipe.success) throw new TableError(recipe.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '))
      const id = (a.id ?? (a.monster ? `monster-${slug(meta.monster ?? a.monster)}` : slug(a.name ?? a.initials ?? a.glyph ?? 'token'))).toLowerCase()
      const saved = await t.art.save(id, recipe.data, meta)
      const on = await putOn(t, a.token, saved.id)
      return withPreview(deps, saved.art, text(`Saved token picture "${saved.id}" (tokens/${saved.id}.json and .svg).${note}${on}`))
    })
  )

  server.registerTool(
    'make_pixel_token',
    {
      title: 'Make a pixel-art token picture',
      description:
        'Make pixel art for a set-piece enemy or a special character: a palette of up to 16 colours, each named by one ' +
        'character (any letter or digit; "." is always see-through), and a grid of rows of those characters, 8 to 64 wide ' +
        '(32 × 32 is a good size). All rows must be the same length. frames (up to 4 grids of the same size) give a slow idle ' +
        'loop (a flickering eye, breathing), at fps frames a second. outline adds a dark edge around the figure. side adds a ' +
        'coloured ring (party, ally, neutral, enemy); "none" (default) lets the art fill its squares. base: true stands it on ' +
        'a square base rimmed in the side colour, like a creature sprite (best for big monsters). A bad grid is refused ' +
        'with the row and column. Your own designs only: never copy existing characters. Returns a preview image.',
      inputSchema: {
        id: z.string().max(64).describe('Picture id (tokens/<id>.json)'),
        name: z.string().max(80).optional(),
        palette: z.record(z.string(), z.string()).describe('e.g. {"k": "#1a1714", "g": "#4d6a32", "y": "#e8c84a"}'),
        grid: z.array(z.string()).optional(),
        frames: z.array(z.array(z.string())).max(4).optional(),
        fps: z.number().optional(),
        outline: z.boolean().optional(),
        side: z.enum([...SIDES, 'none'] as [string, ...string[]]).optional(),
        background: z.string().optional(),
        secret: z.boolean().optional().describe('For someone the player hasn’t met yet: kept in gm-secrets/looks, unseen until it is on the table'),
        base: z.boolean().optional().describe('Stand on a square base showing its squares (side colours the rim)'),
        token: z.string().optional().describe('Token name or id to put it on')
      }
    },
    guard(async (t, a: { id: string; name?: string; palette: Record<string, string>; grid?: string[]; frames?: string[][]; fps?: number; outline?: boolean; side?: string; background?: string; base?: boolean; secret?: boolean; token?: string }) => {
      if (Object.keys(a.palette).length > 16) throw new TableError('Use at most 16 palette colours.')
      const recipe = PixelArtSchema.safeParse({ kind: 'pixel', palette: a.palette, grid: a.grid, frames: a.frames, fps: a.fps, outline: a.outline, side: a.side, background: a.background, ...(a.base ? { base: true } : {}) })
      if (!recipe.success) throw new TableError(recipe.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '))
      const saved = await t.art.save(a.id.toLowerCase(), recipe.data, { name: a.name, secret: a.secret })
      const on = await putOn(t, a.token, saved.id)
      const f = recipe.data.frames ?? [recipe.data.grid!]
      return withPreview(deps, saved.art, text(`Saved pixel picture "${saved.id}" (${f[0][0].length} × ${f[0].length}${f.length > 1 ? `, ${f.length} frames` : ''}).${on}`))
    })
  )

  server.registerTool(
    'play_effect',
    {
      title: 'Play a spell or attack effect',
      description:
        'Animate a spell or attack on the map, as a step (it waits its turn, is shown, then logged). Pick a preset ' +
        `(${Object.keys(PRESETS).join(', ')}) and fill in from/to (tokens or squares), or build one from a recipe: ` +
        'projectile {from, to; count, arc, head, trail}, beam {from, to; width ft, length ft, wobble} (also for lines), ' +
        'cone {from, toward; length ft}, burst {at; radius ft, ring, rise, travel (a mote flies from "from" first)}. ' +
        'Shared knobs: color, color2, size, duration (ms), particles (none, sparks, embers, frost, smoke, motes, drops, ' +
        'leaves), particleCount, easing, glow, shake. Any knob overrides the preset. For a cone, line or burst the result lists ' +
        'the tokens inside (a square counts when its centre is inside); show_area shades the squares. Nothing is rolled or ' +
        'applied: use play_sequence (an effect step, then rolls and hp) for the rest of the turn. Save your own presets as ' +
        'effects/<name>.json (the same fields plus schemaVersion 1, name, label).',
      inputSchema: EffectPlayShape
    },
    guard(async (t, a: Record<string, unknown>) => text(await playOne(t, { type: 'effect', ...a } as Step)))
  )

  const areaHelp = 'Area: cells (list of squares), rect {from, to}, circle {center, radius in squares}, polygon (grid corners), or all: true.'

  server.registerTool(
    'reveal_area',
    {
      title: 'Reveal part of the map',
      description:
        'With fog of war on: mark squares as explored (the player sees the map there, dimmed, but no creatures) or, with ' +
        'mode "visible", as always in sight (creatures there are seen too, e.g. a lit hall seen from a balcony). ' +
        areaHelp,
      inputSchema: { mode: z.enum(['explored', 'visible']).optional(), ...AreaSchema.shape }
    },
    guard(async (t, a: Record<string, unknown>) => text(await playOne(t, { type: 'fog', action: 'reveal', ...a } as Step)))
  )

  server.registerTool(
    'hide_area',
    {
      title: 'Hide part of the map',
      description:
        'With fog of war on: forget explored squares (mode "forget", default: black again until seen) or keep them dark ' +
        'even when in sight (mode "dark", e.g. magical darkness; reveal_area clears it). ' +
        areaHelp,
      inputSchema: { mode: z.enum(['forget', 'dark']).optional(), ...AreaSchema.shape }
    },
    guard(async (t, a: Record<string, unknown>) => text(await playOne(t, { type: 'fog', action: 'hide', ...a } as Step)))
  )

  server.registerTool(
    'set_fog',
    {
      title: 'Fog of war settings',
      description:
        'Turn fog of war and line of sight on or off for the current scene, and set its light: bright (sight goes until a ' +
        'wall), dim (the same, drawn dusky) or dark (only squares lit by light shapes or carried lights, and darkvision). ' +
        'sight "party" (default): the player sees what their tokens and their companions see; "player": only their own tokens. ' +
        'reset: forget everything explored. Walls (wall lines, wall rectangles and polygons) and closed doors block sight. ' +
        'With no arguments it reports the fog state.',
      inputSchema: {
        enabled: z.boolean().optional(),
        light: z.enum(['bright', 'dim', 'dark']).optional(),
        sight: z.enum(['party', 'player']).optional(),
        reset: z.boolean().optional()
      }
    },
    guard(async (t, a: { enabled?: boolean; light?: 'bright' | 'dim' | 'dark'; sight?: 'party' | 'player'; reset?: boolean }) => {
      if (a.enabled === undefined && !a.light && !a.sight && !a.reset) return text(t.describeFog())
      const r = await t.stage.single(async () => ({ result: await t.setFog(a), secret: true }))
      return text(r)
    })
  )

  server.registerTool(
    'set_door',
    {
      title: 'Open, close, lock or break a door, window or trapdoor',
      description:
        'Open or close a door or a window (default: toggle), lock or unlock it, break it, or reveal a secret door. Give the square it is on and its side ' +
        '(n, e, s, w); the square on the other side works too, and any square along a wide one. For a trapdoor give only its square. Plays as a step. ' +
        'Barred, stained glass and slit windows never open, only break. The player can open and close what is ' +
        'next to their token themselves, unless it is locked. A secret door (secret: true in the map) looks like wall to the player ' +
        'until you reveal it (reveal: true, e.g. after a good Perception or Investigation check) or open it.',
      inputSchema: {
        cell: z.string().min(2),
        side: z.enum(['n', 'e', 's', 'w']).optional().describe('Leave out for a trapdoor'),
        open: z.boolean().optional(),
        locked: z.boolean().optional(),
        broken: z.boolean().optional().describe('true: smashed (glass broken, door kicked in, bars torn out); false: mended'),
        reveal: z.boolean().optional().describe('true: the player finds this secret door')
      }
    },
    guard(async (t, a: { cell: string; side?: 'n' | 'e' | 's' | 'w'; open?: boolean; locked?: boolean; broken?: boolean; reveal?: boolean }) =>
      text(await playOne(t, { type: 'door', ...a }))
    )
  )

  server.registerTool(
    'prepared_look',
    {
      title: 'Bring in a finished sprite',
      description:
        'Some people of the worlds have a finished sprite of their own, made for one campaign and free for all of them. Ask with the ' +
        "person's full name before you make a look for someone important from the world's lore. If there is one it is copied into this campaign's " +
        'gm-secrets/looks (with its other versions, if any), and tokens of that name wear it by themselves. Never tell the player about it beforehand.',
      inputSchema: { name: z.string().min(1).max(80).describe('Full name, e.g. "Zebulon"') }
    },
    guard(async (t, a: { name: string }) => {
      const here = t.art.forName(a.name)
      if (here) return text(`This campaign already has a sprite for ${a.name}: "${here.id}". Tokens of that name wear it by themselves.`)
      const found = await t.art.prepared(a.name)
      if (!found.length) return text(`There is no finished sprite for ${a.name}. Describe them on the token or card, or make one with make_creature_sprite.`)
      await t.art.borrow(found)
      const more = found.slice(1).map((f) => f.id)
      return text(
        `${a.name}'s sprite "${found[0].id}" is in this campaign now: tokens of that name wear it by themselves.` +
          (more.length ? ` Other versions, put on with update_token art: ${more.join(', ')}. Look at one before you use it.` : '')
      )
    })
  )

  server.registerTool(
    'list_token_art',
    {
      title: 'List token pictures',
      description: 'List the token pictures made so far (tokens/*.json), with what kind each is and which tokens use it.',
      inputSchema: {}
    },
    guard(async (t) => {
      const arts = t.art.list()
      if (!arts.length) return text('No token pictures yet. Make one with make_svg_token or make_pixel_token.')
      const users = (id: string): string[] => (t.scene?.tokens ?? []).filter((x) => x.art === id).map((x) => x.name)
      return text(
        arts
          .map((a) => {
            const u = users(a.id)
            const kind = a.art.kind === 'svg' ? `simple (${a.art.shape}${a.art.glyph ? `, ${a.art.glyph}` : ''}${a.art.initials ? `, "${a.art.initials}"` : ''})` : a.art.kind === 'creature' ? `creature sprite (${a.art.template}${a.art.preset ? `, ${a.art.preset}` : ''})` : `pixel ${(a.art.frames ?? [a.art.grid!])[0][0].length}×${(a.art.frames ?? [a.art.grid!])[0].length}`
            return `- ${a.id}${a.name ? ` "${a.name}"` : ''}: ${kind}${a.monster ? `, for ${a.monster}` : ''}${u.length ? `; used by ${u.join(', ')}` : ''}`
          })
          .join('\n')
      )
    })
  )
}
