import { BLEEDS } from '../shared/bleed'
import { floorCell, parseFloorCell } from '../shared/floors'
import { squareRef } from './floorRefs'
import { FloorLevel } from './tableFloors'
import { z } from 'zod'
import { encounterCheck } from './encounters'
import { foePlacedReport } from './partyReport'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { TokenSchema, applyHpChange, hpMode, type Token } from '../shared/scene'
import type { StepOutcome } from './stage'
import { TOKEN_SIZES } from '../shared/geometry'
import type { Table } from './table'
import { TableError } from './jsonStore'
import { applyHp } from '../shared/sheetOps'
import { monsterToken } from './mcpArtFogTools'
import { SIDES } from '../shared/tokenArt'
import { DEFENCES_HOW, DEFENCES_MAX } from '../shared/defences'
import { readDefences } from './defences'
import { playOne, text, type Guard, type ToolDeps } from './mcpToolKit'
import { sheetLook } from './tableSheets'
import { handsInWords, inHands, readInHand } from './tableHands'
import { companyNote } from './mcpCompanyTools'
import { autoRecipe, groupName } from '../shared/spriteRules'
import { describePerson, lookMismatches, readLook } from '../shared/spriteWords'
import { BARDINGS, HORSE_COATS, HORSE_MARKINGS, MOUNT_KINDS, checkMount, mountedSize } from '../shared/mounts'
import { facingToward, sizeSquares, type TokenSize } from '../shared/geometry'
import { parseCell } from '../shared/grid'
import { suggestVehicle } from '../shared/creatures/vehicles'
import { animalSize } from '../shared/creatures/animalNames'
import { boatSize, suggestBoat } from '../shared/creatures/boats'

const Cell = z.string().min(2).describe('A square in A1 notation, e.g. "C4"')
const SizeEnum = z.enum(TOKEN_SIZES as [string, ...string[]])
const VisionInput = z
  .object({
    darkvision: z.number().min(0).max(1000).optional().describe('Feet'),
    blind: z.boolean().optional(),
    party: z.boolean().optional().describe("Counts toward the player's sight (default: player tokens and companions)")
  })
  .describe('Sight in fog scenes')
const LightInput = z
  .object({
    bright: z.number().min(0).max(1000).describe('Bright radius in feet (torch 20)'),
    dim: z.number().min(0).max(1000).optional().describe('Extra dim ring in feet (torch 20)'),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional()
  })
  .describe('A light the token carries')
const MountInput = z
  .object({
    kind: z.enum(MOUNT_KINDS).optional().describe('horse (Large, default), pony (Medium) or warhorse (Large, saddled for war)'),
    coat: z.string().max(30).optional().describe(`Horse colour: ${HORSE_COATS.join(', ')}`),
    markings: z.string().max(30).optional().describe(`Pattern: ${HORSE_MARKINGS.join(', ')}`),
    barding: z.enum(BARDINGS).optional().describe('caparison (cloth in the rider\'s colours) or plate (armoured horse)')
  })
  .describe('Ride a horse: the token\'s own sprite sits on it')
const FaceInput = z
  .string()
  .max(80)
  .describe('Turn it: a direction (north, ne, east, se, south, sw, west, nw), degrees clockwise from north, a token or a square to face, or "auto" (face the nearest foe)')

const DIRS: Record<string, number> = { n: 0, north: 0, ne: 45, northeast: 45, e: 90, east: 90, se: 135, southeast: 135, s: 180, south: 180, sw: 225, southwest: 225, w: 270, west: 270, nw: 315, northwest: 315 }

/** Where a token should face: undefined means "auto" (the nearest foe). */
function faceOf(t: Table, tok: Token, face: string): number | undefined {
  const f = face.trim().toLowerCase().replace(/[\s-]/g, '')
  if (f === 'auto') return undefined
  if (f in DIRS) return DIRS[f]
  if (/^\d{1,3}(\.\d+)?$/.test(f)) return Math.round(Number(f)) % 360
  const centre = (cell: string, size: string): { x: number; y: number } => {
    const c = parseCell(cell)
    const n = sizeSquares(size as TokenSize)
    return { x: c.col + n / 2, y: c.row + n / 2 }
  }
  const me = centre(tok.cell, tok.size)
  const other = t.scene?.tokens.find((x) => x.id.toLowerCase() === face.trim().toLowerCase() || x.name.toLowerCase() === face.trim().toLowerCase())
  let to: { x: number; y: number }
  if (other) to = centre(other.cell, other.size)
  else {
    try {
      to = centre(face.trim().toUpperCase(), 'medium')
    } catch {
      throw new TableError(`Can't face "${face}": give a direction (north, ne, east...), degrees, a token or a square.`)
    }
  }
  return facingToward(me, to)
}

/** Put a mount on a token (or take it off): the size follows. */
function applyMount(n: Token, m: z.infer<typeof MountInput> | 'none'): void {
  if (m === 'none') {
    if (n.mount && n.sizeOnFoot) n.size = n.sizeOnFoot
    n.mount = undefined
    n.sizeOnFoot = undefined
    return
  }
  const bad = checkMount(m)
  if (bad) throw new TableError(bad)
  const kind = m.kind ?? n.mount?.kind ?? 'horse'
  const next = { ...(n.mount ?? {}), ...m, kind }
  if (!n.mount) n.sizeOnFoot = n.size
  n.mount = next
  n.size = mountedSize(n.sizeOnFoot ?? n.size, kind)
}

const HpInput = z.object({ current: z.number().int(), max: z.number().int().positive(), temp: z.number().int().min(0).optional() })

/**
 * For add_token and update_token: the sprite the token will wear, in plain words, and where it
 * differs from the token's description, so a picture that doesn't fit is seen at once.
 */
export function spriteNote(t: Table, tok: Token): string {
  const f = t.spriteFacts(tok.id)
  if (!f || f.sheetLook || f.keepPicture || (f.kind && /^(object|marker|item|trap|hazard|vehicle|boat)$/i.test(f.kind))) return ''
  const words = [f.description, f.npcLook].filter(Boolean).join(' ') || undefined
  const said = readLook(words)
  const notDrawn = said.notDrawn.length ? ` Not drawn (no sprite part for it): ${said.notDrawn.join(', ')}.` : ''
  // the GM's own sprite (on this token, or made for its name): check it against the words
  const own = tok.art ? t.art.get(tok.art)?.art : undefined
  const gm = own && own.kind !== 'svg' ? { id: tok.art as string, art: own } : t.art.forName(tok.name)
  if (gm && gm.art.kind !== 'svg') {
    const art = gm.art as { kind: string; template?: string; options?: Record<string, unknown>; colors?: Record<string, string> }
    if (art.kind !== 'creature' || art.template !== 'person') return ` It wears your sprite "${gm.id}".`
    const off = words ? lookMismatches(art.options as never, said) : []
    const shows = ` It wears your sprite "${gm.id}": ${describePerson(art.options as never, art.colors)}.`
    return off.length
      ? `${shows} DOESN'T MATCH ITS DESCRIPTION: ${off.join('; ')}. Fix the sprite (make_creature_sprite, id "${gm.id}") or the description.${notDrawn}`
      : `${shows}${notDrawn}`
  }
  const r = autoRecipe({ name: tok.name, type: f.kind, ancestry: f.ancestry, season: f.season, attacks: f.attacks, look: words })
  if (r.template === 'person') {
    const off = words ? lookMismatches(r.options, said) : []
    const fix = ` If it should look different, change the description (the sprite follows it) or make one with make_creature_sprite (for_names: ["${groupName(tok.name)}"]).`
    return ` It wears an automatic sprite (${r.reason}): ${describePerson(r.options, r.colors)}.${off.length ? ` Still differs from the description: ${off.join('; ')}.` : ''}${notDrawn}${off.length || !words ? fix : ''}`
  }
  const what = r.template === 'animal' ? `an animal (${String(r.options?.kind)})` : r.template === 'custom' ? 'a built creature' : r.template
  return ` It wears an automatic sprite: ${what}, ${r.reason}. If that doesn't suit it, make one with make_creature_sprite (for_names: ["${groupName(tok.name)}"]).`
}

function slug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'token'
  )
}

/** What the player sees when update_token changes HP or conditions. */
function tokenChangeOutcome(t: Table, before: Token, after: Token): StepOutcome<Token> {
  if (!t.canSee(after)) return { result: after, secret: true }
  const bits: string[] = []
  let cue: StepOutcome<Token>['cue']
  const added = after.conditions.filter((c) => !before.conditions.includes(c))
  const removed = before.conditions.filter((c) => !after.conditions.includes(c))
  if (added.length || removed.length) {
    const parts = [added.length ? `is now ${added.join(', ')}` : '', removed.length ? `is no longer ${removed.join(', ')}` : ''].filter(Boolean)
    bits.push(`${after.name} ${parts.join(' and ')}.`)
    cue = { kind: 'condition', tokenId: after.id, added, removed }
  }
  const change = (after.hp?.current ?? 0) - (before.hp?.current ?? 0)
  if (before.hp && after.hp && change !== 0) {
    const shown = hpMode(after, t.linkedSheet(after)?.kind === 'companion') === 'bar' ? ` (${after.hp.current}/${after.hp.max} HP)` : ''
    bits.unshift(change < 0 ? `${after.name} takes ${-change} damage${shown}.` : `${after.name} regains ${change} HP${shown}.`)
    cue = { kind: 'hp', tokenId: after.id, change }
  }
  if (!bits.length) return { result: after, secret: true }
  return { result: after, log: { kind: cue?.kind === 'hp' ? 'hp' : 'condition', text: bits.join(' ') }, cue }
}

const Defences = z
  .string()
  .max(DEFENCES_MAX)
  .describe(`What it resists and so on (secret), for the damage the app settles: ${DEFENCES_HOW}. A library monster brings its own`)

const Bleeds = z.enum(BLEEDS).describe('What a critical hit spills and what lies under it when dead. The app picks it from the picture and kind (a construct never bleeds blood); set it only when that is wrong')

/** Tokens on the map: add, change, remove, move, hide, and paths/rulers. */
export function registerTokenTools(server: McpServer, guard: Guard, deps: ToolDeps): void {
  server.registerTool(
    'add_token',
    {
      title: 'Add token',
      description:
        'Put a token on the current map. owner "player" lets the player drag it; "gm" tokens only you can move. ' +
        'Large is 2×2 squares, Huge 3×3, Gargantuan 4×4; cell is the top-left square. The player sees an HP bar on their own tokens ' +
        'and companions (tokens linked to a companion sheet); on other GM tokens they see only injury marks (hurt, bloodied, ' +
        'badly hurt, down) worked out from the HP you give. show_hp: "bar", "bloodied" (injury marks only) or "none" (nothing). ' +
        'Give every creature a short description: the player sees it when they click the token. ' +
        'Every token wears a top-down sprite on a base that matches its size, picked by the app from its name, kind (creature type), ' +
        'description and NPC card (bandits, guards, cultists, orcs, wolves, skeletons...); you never need to make one. Rank-and-file ' +
        'get numbers in their names ("Bandit 1", "Bandit 2"): they share a sprite with small differences and show their number. ' +
        'Give side (the rim colour) and kind; an object or marker token takes kind "object" and keeps a plain disc.',
      inputSchema: {
        name: z.string().min(1),
        cell: Cell,
        floor: FloorLevel.optional().describe('Which floor of the map, when it has several (default 0, the ground floor)'),
        id: z.string().optional().describe('Defaults to a slug of the name'),
        owner: z.enum(['player', 'gm']).optional().describe('Default gm'),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
        size: SizeEnum.optional(),
        hp: HpInput.optional(),
        show_hp: z.enum(['none', 'bar', 'bloodied']).optional(),
        description: z.string().max(400).optional().describe('What the player sees when they click the token: one or two short sentences of what it looks like'),
        conditions: z.array(z.string()).optional(),
        hidden: z.boolean().optional(),
        notes: z.string().optional(),
        npc: z.string().optional().describe('NPC card id; clicking the token opens the card once it is revealed'),
        sheet: z.string().optional().describe('Sheet id; the token then shows that sheet\'s HP and conditions'),
        art: z.string().optional().describe('Token picture id (make_svg_token / make_pixel_token). A token linked to a pc or companion sheet whose look the player chose always wears that look'),
        monster: z
          .string()
          .max(120)
          .optional()
          .describe('A monster from the rules library: sets its size and kind (unless given); a big named monster gets its own sprite file'),
        side: z.enum(SIDES).optional().describe('Whose side: the rim of its base (default party for player tokens and companions, else from its NPC card, else enemy)'),
        kind: z.string().max(30).optional().describe('Creature type: humanoid, beast, undead, fiend, elemental... ("object" for a marker or thing: no sprite)'),
        bleeds: Bleeds.optional(),
        plain: z.boolean().optional().describe('No longer used: every creature wears a sprite'),
        mount: MountInput.optional(),
        face: FaceInput.optional(),
        vision: VisionInput.optional(),
        light: LightInput.optional(),
        ac: z.number().int().min(0).max(40).optional().describe('Its Armor Class (secret): attacks and spells are rolled against it'),
        defences: Defences.optional(),
        elevation: z.number().min(-1000).max(1000).optional().describe('Feet above (+) or below (-) the ground it stands on: flying 30, burrowed -10 (a pit is a floor area with negative elevation instead). Raised or sunken map areas add their own. The map shows it as a ▲/▼ tag on the token, with a shadow under flyers'),
        story: z.string().max(300).optional().describe('A planned story foe, not from draw_encounter: why it is here (skips the encounter check)')
      }
    },
    guard(async (t, a) => {
      const scene = t.scene
      if (!scene) throw new TableError('No scene is loaded.')
      let id = a.id ?? slug(a.name)
      if (!a.id) {
        let n = 2
        const base = id
        while (scene.tokens.some((x) => x.id.toLowerCase() === id)) id = `${base}-${n++}`
      }
      let monsterNote = ''
      let art = a.art
      let size = a.size
      let kind = a.kind
      let defences = a.defences !== undefined ? readDefences(a.defences) : undefined
      if (a.monster) {
        const m = await monsterToken(t, deps.rules?.(), a.monster, a.side ?? 'enemy')
        art = art ?? m.artId
        size = size ?? m.size
        kind = kind ?? m.type
        if (!a.sheet) defences ??= m.defences
        monsterNote = m.artId
          ? ` Creature sprite (${m.sprite}) "${m.artId}"${m.made ? ' made' : ''} for ${m.listed}${m.type ? ` (${m.size ?? ''} ${m.type})` : ''}.${m.made ? ' Recolour or adjust it with make_creature_sprite (same id).' : ''}`
          : ` ${m.listed}${m.type ? ` (${m.size ?? ''} ${m.type})` : ''}.`
        if (m.defences && defences === m.defences) monsterNote += ` Its defences, from the library: ${m.defences}.`
      }
      // A cart, wagon or carriage: a vehicle, sized to what it is (a team needs room).
      const veh = !a.monster ? suggestVehicle(a.name) : null
      const boat = !a.monster && !veh ? suggestBoat(a.name) : null
      if (veh) {
        kind = kind ?? 'vehicle'
        const vk = String(veh.options?.kind)
        size = size ?? (vk === 'siege-tower' ? 'gargantuan' : vk === 'handcart' ? 'medium' : vk === 'cart' ? 'large' : 'huge')
      } else if (boat) {
        // A boat: it carries whoever is aboard, and keeps to water.
        kind = kind ?? 'boat'
        size = size ?? boatSize(String(boat.options?.kind))
      } else if (!size && !a.monster && !a.sheet) {
        // a hen isn't as big as a cow
        const r = autoRecipe({ name: a.name, type: kind, look: a.description })
        if (r.template === 'animal') size = animalSize(a.name, r)
      }
      if (art && !t.art.get(art)) throw new TableError(`There is no token picture "${art}". Make it with make_svg_token or make_pixel_token.`)
      // A character whose look the player chose on the sheet always wears it.
      const linkedSheet = a.sheet ? t.sheets.require(a.sheet) : undefined
      const look = linkedSheet ? sheetLook(t, linkedSheet) : undefined
      let lookNote = ''
      if (look && linkedSheet) {
        lookNote = art && art !== look ? ` It wears the look ${t.playerName} chose for ${linkedSheet.name} ("${look}"), not "${art}".` : ` It wears the look ${t.playerName} chose for ${linkedSheet.name}.`
        art = look
      }
      const tok = TokenSchema.parse({
        art,
        vision: a.vision,
        light: a.light,
        elevation: a.elevation,
        ac: a.ac,
        defences,
        id,
        name: a.name,
        owner: a.owner ?? 'gm',
        ...(({ cell, floor }) => ({ cell, floor: floor || undefined }))(squareRef(scene, a.floor !== undefined ? `${parseFloorCell(a.cell)?.cell ?? a.cell}@${a.floor}` : a.cell)),
        color: a.color ?? (a.owner === 'player' ? '#d4a017' : '#b04a3c'),
        size: size ?? 'medium',
        hp: a.hp,
        showHp: a.show_hp,
        description: a.description,
        conditions: a.conditions ?? [],
        hidden: a.hidden ?? false,
        notes: a.notes,
        npc: a.npc,
        sheet: a.sheet,
        side: a.side,
        kind,
        bleeds: a.bleeds
      })
      if (a.mount) applyMount(tok, a.mount)
      if (a.face) tok.facing = faceOf(t, tok, a.face)
      if (tok.sheet) t.sheets.require(tok.sheet)
      const r = await t.stage.single(async () => ({ result: await t.scenes.addToken(tok), secret: true }))
      const seen = !r.hidden && t.fogOn && !t.canSee(r) ? ' It is out of the player\'s sight for now.' : ''
      const drawNote = await encounterCheck(t, deps.rules?.(), { name: a.name, monster: a.monster, side: a.side, owner: a.owner, sheet: a.sheet, npc: a.npc, story: a.story })
      const partyNote = await foePlacedReport(t, a)
      const ready = !a.sheet && !r.art && !t.art.forName(r.name) && (await t.art.prepared(r.name)).length ? ` A finished sprite of ${r.name} exists: prepared_look brings it in.` : ''
      return text(`Added ${r.name} (id ${r.id}) at ${floorCell(r.cell, r.floor)}${r.hidden ? ', hidden from the player' : ''}.${seen}${monsterNote}${lookNote}${spriteNote(t, r)}${companyNote(t, r.name)}${drawNote}${partyNote}${ready}`)
    })
  )

  server.registerTool(
    'update_token',
    {
      title: 'Update token',
      description:
        'Change a token: name, colour, size, owner, HP (set hp, or hp_change like -7 for damage or +5 for healing), ' +
        'what HP the player sees (show_hp), the description the player sees when they click it, conditions (set, add or remove), notes, linked NPC card (npc) and sheet (sheet). ' +
        'A token linked to a sheet takes its HP and conditions from the sheet, so HP and condition changes here go to the sheet. ' +
        'face turns its sprite (it also turns by itself when it moves or attacks). mount puts it on a horse (its own sprite rides; ' +
        'the token becomes Large), mount "none" gets it off.',
      inputSchema: {
        token: z.string().min(1).describe('Token name or id'),
        name: z.string().optional(),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
        size: SizeEnum.optional(),
        owner: z.enum(['player', 'gm']).optional(),
        hp: HpInput.optional(),
        hp_change: z.number().int().optional(),
        show_hp: z.enum(['none', 'bar', 'bloodied']).optional(),
        description: z.string().max(400).optional().describe('What the player sees when they click the token ("" to clear)'),
        conditions: z.array(z.string()).optional(),
        add_conditions: z.array(z.string()).optional(),
        remove_conditions: z.array(z.string()).optional(),
        notes: z.string().optional(),
        npc: z.string().optional().describe('NPC card id to link ("" to unlink); clicking the token opens the card once revealed'),
        sheet: z.string().optional().describe('Sheet id to link ("" to unlink)'),
        art: z.string().optional().describe('Token picture id ("" for its automatic sprite). Not for tokens linked to a sheet whose look the player chose: they keep it'),
        side: z.enum(SIDES).optional().describe('Whose side: the rim of its base (an enemy who surrenders and joins: ally)'),
        kind: z.string().max(30).optional().describe('Creature type (humanoid, beast, undead...; "object" for a marker); "" to clear'),
        bleeds: Bleeds.or(z.literal('auto')).optional(),
        vision: VisionInput.optional(),
        light: LightInput.nullable().optional().describe('A carried light, or null to put it out'),
        ac: z.number().int().min(0).max(40).optional().describe('Its Armor Class (secret): attacks and spells are rolled against it'),
        defences: Defences.optional(),
        elevation: z.number().min(-1000).max(1000).optional().describe('Feet above (+) or below (-) the ground it stands on: flying 30, burrowing -10; 0 to land. Shown on the map as a ▲/▼ tag. Set it whenever a creature takes off, lands, burrows or surfaces'),
        mount: z.union([MountInput, z.literal('none')]).optional().describe('Ride a horse (coat, markings, barding), or "none" to dismount'),
        face: FaceInput.optional(),
        in_hand: z.string().max(80).optional().describe('What they take in hand without attacking ("Shortbow", "none" to put it away). Attacks switch by themselves')
      }
    },
    guard(async (t, a) => {
      const touchesHp = a.hp !== undefined || a.hp_change !== undefined
      const touchesCond = !!(a.conditions || a.add_conditions || a.remove_conditions)
      const editConditions = (list: string[]): string[] => {
        let out = a.conditions ? [...a.conditions] : [...list]
        if (a.add_conditions) out = [...new Set([...out, ...a.add_conditions])]
        if (a.remove_conditions) {
          const rm = a.remove_conditions.map((c) => c.toLowerCase())
          out = out.filter((c) => !rm.includes(c.toLowerCase()))
        }
        return out
      }
      const defences = a.defences !== undefined ? readDefences(a.defences) : undefined
      let lookNote = ''
      const r = await t.stage.single(async () => {
        const before0 = t.scenes.findToken(a.token)
        const hand = a.in_hand ? readInHand(t, before0, a.in_hand) : undefined
        const before: Token = { ...before0, ...t.tokenState(before0) } as Token
        const tok = await t.scenes.updateToken(a.token, (tok) => {
          const n: Token = { ...tok }
          if (a.name) n.name = a.name
          if (a.color) n.color = a.color
          if (a.size) n.size = a.size
          if (a.owner) n.owner = a.owner
          if (a.sheet !== undefined) n.sheet = a.sheet || undefined
          if (n.sheet) t.sheets.require(n.sheet)
          if (!n.sheet) {
            if (a.hp) n.hp = a.hp
            if (a.hp_change !== undefined) {
              if (!n.hp) throw new TableError(`${tok.name} has no HP yet. Set hp first, e.g. {"current": 7, "max": 7}, or link a sheet.`)
              n.hp = applyHpChange(n.hp, a.hp_change)
            }
            if (touchesCond) n.conditions = editConditions(n.conditions)
          }
          if (a.npc !== undefined) n.npc = a.npc || undefined
          if (a.art !== undefined) {
            if (a.art && !t.art.get(a.art)) throw new TableError(`There is no token picture "${a.art}". Make it with make_svg_token or make_pixel_token.`)
            n.art = a.art || undefined
          }
          // A character whose look the player chose on the sheet always wears it.
          const ls = n.sheet ? t.sheets.find(n.sheet) : undefined
          const look = ls ? sheetLook(t, ls) : undefined
          if (look && ls) {
            if (a.art !== undefined && a.art !== look) lookNote = ` It keeps the look ${t.playerName} chose for ${ls.name} ("${look}"); only they change it, from the sheet.`
            n.art = look
          }
          // New words or a new picture say afresh what is in hand.
          if (a.description !== undefined || a.art !== undefined) n.inHand = undefined
          if (hand && !hand.sheet) n.inHand = hand.key
          if (a.side) n.side = a.side
          if (a.kind !== undefined) n.kind = a.kind || undefined
          if (a.bleeds) n.bleeds = a.bleeds === 'auto' ? undefined : a.bleeds
          if (a.vision) n.vision = { ...n.vision, ...a.vision }
          if (a.elevation !== undefined) n.elevation = a.elevation || undefined
          if (a.ac !== undefined) n.ac = a.ac
          if (defences && !n.sheet) n.defences = defences
          if (a.light !== undefined) n.light = a.light ? { ...a.light, dim: a.light.dim ?? 0 } : undefined
          if (a.show_hp) n.showHp = a.show_hp
          if (a.notes !== undefined) n.notes = a.notes
          if (a.description !== undefined) n.description = a.description || undefined
          if (a.mount) applyMount(n, a.mount)
          if (a.face) n.facing = faceOf(t, n, a.face)
          return n
        })
        if (hand?.sheet) await t.sheets.update(hand.sheet, (s) => ({ ...s, loadout: hand.key }))
        const linked = t.linkedSheet(tok)
        if (linked && defences) await t.sheets.update(linked.id, (s) => ({ ...s, defences }))
        if (linked && (touchesHp || touchesCond)) {
          await t.sheets.update(linked.id, (s) => {
            let next = s
            if (a.hp) next = { ...next, hp: { current: a.hp.current, max: a.hp.max, temp: a.hp.temp ?? next.hp.temp } }
            if (a.hp_change !== undefined) next = applyHp(next, a.hp_change, t.sheets.system).sheet
            if (touchesCond) next = { ...next, conditions: editConditions(next.conditions) }
            return next
          })
        }
        const after: Token = { ...tok, ...t.tokenState(tok) } as Token
        return tokenChangeOutcome(t, before, after)
      })
      const hp = r.hp ? ` HP ${r.hp.current}/${r.hp.max}.` : ''
      const cond = r.conditions.length ? ` Conditions: ${r.conditions.join(', ')}.` : ''
      const looks = a.description !== undefined || a.art !== undefined || a.kind !== undefined ? spriteNote(t, r) : ''
      return text(`Updated ${r.name}.${hp}${cond}${r.sheet ? ` Linked to sheet ${r.sheet}.` : ''}${lookNote}${looks}${a.in_hand ? ` In hand now: ${inHands(t, t.scenes.findToken(r.id))}. The sprite shows: ${handsInWords(t, t.scenes.findToken(r.id))}.` : ''}`)
    })
  )

  server.registerTool(
    'remove_token',
    { title: 'Remove token', description: 'Take a token off the map.', inputSchema: { token: z.string().min(1) } },
    guard(async (t, a) => {
      const r = await t.stage.single(async () => ({ result: await t.scenes.removeToken(a.token), secret: true }))
      return text(`Removed ${r.name}.`)
    })
  )

  server.registerTool(
    'move_token',
    {
      title: 'Move token',
      description:
        'Move a token on the battlemap to a grid square. Squares use A1 references: column letter then row number, ' +
        'e.g. C4 (A1 is the top-left square). For big tokens, give the top-left square. Optional via: waypoints to ' +
        'walk through. Reports the distance. Walls, solid areas and closed doors stop it: the app walks it round them ' +
        '(single file in corridors, never through a foe or onto anyone), or refuses and says why. through_walls: true only ' +
        'for a creature that truly passes walls or climbs over one. The token can be given by its name or id, case-insensitive. ' +
        'The token walks on screen and the tool returns once it has arrived.',
      inputSchema: {
        token: z.string().min(1).describe('Token name or id, e.g. "Test Token" or "test-token"'),
        to: z.string().min(2).describe('Destination square, e.g. "C4"'),
        via: z.array(Cell).optional().describe('Squares to pass through on the way, in order'),
        through_walls: z.boolean().optional().describe('Only for a creature that truly passes walls (incorporeal, Etherealness) or climbs over one')
      }
    },
    guard(async (t, a) => text(await playOne(t, { type: 'move', token: a.token, to: a.to, via: a.via, through_walls: a.through_walls })))
  )

  server.registerTool(
    'move_tokens',
    {
      title: 'Move tokens together',
      description:
        'Move several tokens at the same time: they all set off at once and walk side by side, and the tool returns ' +
        'once the last has arrived (a squad advancing, a group falling back, mounts and riders, a cart and its escort). ' +
        'Each move is {token, to, via?} like move_token; the first listed leads and the others follow single file where the way narrows; 2 to 12 tokens, each once. The table log gets one line naming ' +
        'every move in the order given. Only for things that really happen at the same moment: in combat each ' +
        "creature's turn still plays on its own, step by step. In play_sequence: move_together {moves}.",
      inputSchema: {
        moves: z
          .array(
            z.object({
              token: z.string().min(1).describe('Token name or id'),
              to: z.string().min(2).describe('Destination square, e.g. "C4"'),
              via: z.array(Cell).optional().describe('Squares to pass through on the way, in order'),
              through_walls: z.boolean().optional().describe('Only for a creature that truly passes walls (incorporeal, Etherealness) or climbs over one')
            })
          )
          .min(2)
          .max(12)
      }
    },
    guard(async (t, a) => text(await playOne(t, { type: 'move_together', moves: a.moves })))
  )

  server.registerTool(
    'set_token_hidden',
    {
      title: 'Hide or reveal token',
      description: 'Hide a token from the player (it is not drawn at all for them) or reveal it.',
      inputSchema: { token: z.string().min(1), hidden: z.boolean() }
    },
    guard(async (t, a) => text(await playOne(t, { type: a.hidden ? 'hide' : 'reveal', token: a.token })))
  )

  server.registerTool(
    'show_path',
    {
      title: 'Show path',
      description:
        'Draw a ruler or path on the map for the player, with the distance of each leg and the total, e.g. where an enemy ' +
        'is heading or how far a spell reaches. Pass clear: true (and no points) to remove the paths you drew.',
      inputSchema: {
        points: z.array(Cell).optional().describe('Squares along the path, at least two'),
        label: z.string().max(60).optional(),
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
        clear: z.boolean().optional()
      }
    },
    guard(async (t, a) => {
      if (a.clear && !a.points?.length) {
        t.clearPaths()
        return text('Cleared the paths.')
      }
      if (!a.points || a.points.length < 2) throw new TableError('A path needs at least two squares.')
      return text(await playOne(t, { type: 'path', points: a.points, label: a.label, color: a.color, clear: a.clear }))
    })
  )
}
