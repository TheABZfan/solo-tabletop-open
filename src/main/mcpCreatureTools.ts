import { ANCESTRY_IDS, ancestryOf } from '../shared/creatures/ancestries'
import { FOLK_CLOTHES, FOLK_LOOK_IDS, FOLK_RACES, FOLK_SEASONS, FOLK_SEXES, checkFolk, describeFolk, folkRecipe } from '../shared/folk'
import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Table } from './table'
import { TableError } from './jsonStore'
import { CreatureArtSchema, GLYPH_NAMES, NAMED_COLORS, SIDES } from '../shared/tokenArt'
import { BASE_SHAPES, CREATURES, CREATURE_IDS, matchCreature, type CreatureTemplate } from '../shared/creatureArt'
import { findMonster, slug, withPreview, type ArtFogDeps } from './mcpArtFogTools'
import type { ToolResult } from './mcpTools'
import { describePerson, lookMismatches, readLook } from '../shared/spriteWords'
import { groupKey } from '../shared/spriteRules'

type Guard = <A>(fn: (t: Table, a: A) => Promise<ToolResult>) => (a: A) => Promise<ToolResult>

const text = (t: string): ToolResult => ({ content: [{ type: 'text', text: t }] })

function describeOption(k: string, d: CreatureTemplate['options'][string]): string {
  const kind = typeof d.default === 'boolean' ? 'true/false' : typeof d.default === 'number' ? `${d.min}–${d.max}` : (d.values ?? []).join(' | ')
  return `${k} (${kind}; default ${String(d.default)}): ${d.help}`
}

function describeTemplate(t: CreatureTemplate, full: boolean): string {
  const head = `- ${t.id}: ${t.name} (usually ${t.size}). ${t.blurb}`
  if (!full) return `${head} Presets: ${Object.keys(t.presets).join(', ')}.`
  return [
    head,
    `  Presets: ${Object.keys(t.presets).join(', ')} (default ${t.defaultPreset}).`,
    `  Colours: ${Object.entries(t.slots)
      .map(([k, v]) => `${k} = ${v}`)
      .join('; ')}.`,
    `  Options: ${Object.entries(t.options)
      .map(([k, d]) => describeOption(k, d))
      .join('; ')}.`
  ].join('\n')
}

/** Creature sprites: top-down monsters that fill their squares and stand on a square base. */
export function registerCreatureTools(server: McpServer, guard: Guard, deps: ArtFogDeps): void {
  server.registerTool(
    'creature_sprites',
    {
      title: 'List the creature sprites',
      description:
        'The creature sprites you can put on big monsters (and the creature builder for your own): each template with its ' +
        'colour presets, colour slots and options. Give template for the full details of one.',
      inputSchema: { template: z.enum(CREATURE_IDS as [string, ...string[]]).optional() }
    },
    guard(async (_t, a: { template?: string }) => {
      if (a.template) return text(describeTemplate(CREATURES[a.template], true) + (a.template === 'person' ? `\n${describeFolk()}` : ''))
      return text(
        'Creature sprites (make_creature_sprite):\n' +
          CREATURE_IDS.map((id) => describeTemplate(CREATURES[id], false)).join('\n') +
          `\n${describeFolk()}` +
          '\nAsk with template for its colours and options.'
      )
    })
  )

  server.registerTool(
    'make_creature_sprite',
    {
      title: 'Make a creature sprite',
      description:
        'Every token already wears an automatic sprite picked by the app; use this to give a creature (or a whole group: ' +
        'for_names) a better or different one. A proper top-down sprite: drawn by the app, it fills the token\'s squares, stands ' +
        'on a square base rimmed in its side\'s colour (so the player sees exactly which squares it holds), breathes and stirs ' +
        'while idle and turns to face the way it moves. Pick a template (creature_sprites lists them: dragon, wyvern, ' +
        'eye-tyrant, frost-burrower, yeti, owlbear, giant-spider, hydra, great-worm, gelatinous-cube, troll, giant, ' +
        'tentacle-horror, tentacled-psion, mummy, lich, death-knight, balor, tarrasque, angel, couatl, demon, devil, imp, ' +
        'elemental, genie, salamander, xorn, spirit, flameskull, wisp, naga, animal) or give monster (a name; the ' +
        'template, preset and options are picked from it, e.g. "Adult Blue Dragon", "Mummy Lord", "Fire Giant"). ' +
        'Then recolour: preset, and/or colors {slot: "#rrggbb" or a colour name} to set single parts. options set ' +
        'the shape (horns, heads, weapon...). template "custom" is the creature builder for your own monsters: ' +
        'options body (round, long, serpent, upright, insect, blob), head (reptile, beast, bird, insect, skull, eye, ' +
        'hooded, none), legs 0–8, arms (none, claws, weapon, staff), wings (none, bat, feathered, insect), tail (none, ' +
        'long, spiked, stinger, club, tentacle, fan), horns (none, swept, ram, antlers, single, crown), eyes 0–8, ' +
        'tentacles 0–10, spikes, pattern (plain, scales, spots, stripes, plates, fur, feathers, cracks), glow. ' +
        'template "animal" is for ordinary beasts, wild, farm and pets (a wrong kind lists them all): options kind (wolf, dog, house-cat, cow, sheep, hen, duck...), ' +
        'markings, mane, horns, saddle, pack, dire, glow. ' +
        'for_names (e.g. ["Imperial Pikeman"]) makes every token of that name (any number) wear this sprite instead of its automatic one. ' +
        'template "person" is for the player’s character, companions and NPCs (or an iron construct), standing on a round ' +
        'base: options body (person, construct, empty: a suit of armour walking by itself), figure (man, woman), build (skinny, average, built, stout, obese, or huge for a giant of a person; clothes and armour fit whichever it is), bare (none, chest, sleeveless), armour (plate, scale, mail, ' +
        'brigandine, leather, studded, hide, padded, coat, robe, clothes, dress, breastplate, half-plate, splint, chain-shirt, lamellar, o-yoroi, lattice, leaf, coral, Roman and worn without a cloak unless you give one: segmented, segmented-broad, segmented-scaled, segmented-leather, segmented-parade, muscle-cuirass, cuirass-field, cuirass-leather, cuirass-eagle, cuirass-lion; toga), scale (dragon-hide on plate), helm (visor-down, visor-up, open, great, ' +
        'bascinet, sallet, barbute, kettle, nasal, coif (mail hood; cap/kettle/nasal/open over mail add one), cap, morion, burgonet, spectacle-helm, spired-helm, legion-helm, officer-helm, hood, hat, straw-hat, tricorne, cavalier, hunter-cap, beret, turban, wizard-hat, bandana, crown, circlet, laurel, beast-pelt, kerchief, none; colour slot hat colours any of them, helmets too, hatBand its band), feather in any of them or in the hair (none, single, pair, ostrich, fan, long, peacock; colour slot feather), hair (short, cropped, curls, shoulder, long, braid, topknot, bald), beard (none, short, full), ' +
        'tusks, ears (round, pointed), weapon (greatsword, longsword, shortsword, rapier, scimitar, dagger, handaxe, ' +
        'battleaxe, greataxe, warhammer, maul, morningstar, mace, flail, club, sickle, glaive, halberd, spear, trident, ' +
        'staff, wand, bow, longbow, crossbow, torch, none, and everyday things; also bastard-sword, katana, falcata, nine-ring-sword, khopesh, sawtooth-saber, kukri, dogslicer, orc-necksplitter, war-razor, main-gauche, katar, tekko-kagi, sai, kama, temple-sword, gnome-hooked-hammer, dwarven-waraxe, nunchaku, whip, starknife, sling, pistol, hand-crossbow, javelin, elven-curve-blade, horsechopper, ranseur, partisan (a broad blade with flaring side wings), scythe, war-flail, bo-staff, spiked-chain, meteor-hammer, bladed-scarf, sling-staff, musket, repeating-crossbow, and Roman gladius, spatha, pugio, pilum, vine-staff, eagle-standard, banner, war-horn), offhand (a second weapon or a torch in ' +
        'the left hand), shield (none, heater, kite, round, targe, buckler, tower, oval, scutum, floating), shieldSize (small, ' +
        'normal, large), shieldFace (auto, steel, wood, leather, painted, halved, quartered, diagonal, chevron, band, ' +
        'cross, saltire, bordure, checky, winged: painted in the shield colour slot and trim), shieldOn (arm, back; a two-handed ' +
        'weapon slings it on the back unless oneHanded), oneHanded (true: a two-handed weapon, not a bow, held in the right hand alone so a shield or offhand fits), back (auto, none, quiver, pack, bedroll, scabbard, marching-pack), crest on a helm (none, plume, ' +
        'ridge, horns, wings, brush, crosswise), pauldrons (auto, layered, round, spiked, none), surcoat (true: cloth tabard over the armour in the shield colour), lit (a glowing weapon), cloak (plain, fur, ' +
        'torn, none), mark and shieldMark (none, hand, sun, horn, star, kettle, or any company symbol). base_shape (square or disc), base_color and badge (a symbol in a small disc at the base’s lower right) ' +
        'dress the base. sheet (a pc or companion sheet) makes it that character’s token look: it wins over any ' +
        'other picture on every map, and saving again with the same id (default look-<sheet id>-sprite) changes it ' +
        'everywhere when the clothes change in the story (the weapon in hand follows the sheet by itself). Company colours are put on by the app; a person sprite’s weapon ' +
        'lights by itself while the frost-blade look is on. ' +
        'Saving with the same id changes every token wearing it (e.g. lower a hydra\'s heads as they are cut off). The ' +
        'token\'s own size decides how many squares it covers: set it with update_token size. Give token to put it on a ' +
        'token now. Designs are the app\'s own; never copy official art. Returns a preview image.',
      inputSchema: {
        id: z.string().max(64).optional().describe('Picture id (tokens/<id>.json). Default from the name, monster or template'),
        name: z.string().max(80).optional(),
        template: z.enum(CREATURE_IDS as [string, ...string[]]).optional(),
        monster: z.string().max(120).optional().describe('Pick the template, preset and options from a monster name'),
        preset: z.string().max(40).optional(),
        colors: z.record(z.string(), z.string()).optional().describe(`Colour slots to change: "#rrggbb" or ${Object.keys(NAMED_COLORS).join(', ')}`),
        options: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
        side: z.enum(SIDES).optional().describe('Rim of the base: party gold, ally green, neutral grey, enemy red (default)'),
        border_color: z.string().optional().describe('A rim colour of its own instead of the side colour'),
        base_shape: z.enum(BASE_SHAPES).optional().describe('square (monsters’ default) or disc (people’s default)'),
        base_color: z.string().optional().describe('Fill of the base ("#rrggbb" or a colour name)'),
        badge: z.string().optional().describe(`A symbol in a small disc at the base's lower right: ${GLYPH_NAMES.join(', ')}; "none" takes it off`),
        sheet: z.string().optional().describe('A pc or companion sheet (id or name): the sprite becomes that character’s token look'),
        token: z.string().optional().describe('Token name or id to put it on'),
        for_names: z.array(z.string().min(1).max(60)).max(20).optional().describe('Token names (without numbers) that wear this sprite wherever they appear, e.g. ["Bandit", "Bandit Archer"]; [] to stop'),
        parts: z.array(z.record(z.string(), z.unknown())).max(60).optional().describe('Shapes you draw yourself, over or under the template (template "drawn": the whole creature); [] takes them off. Read gm_guide boss-visuals first'),
        secret: z.boolean().optional().describe('For someone the player hasn’t met yet: kept in gm-secrets/looks, unseen until it is on the table'),
        folk: z
          .object({
            look: z.string().optional().describe(`A commoner to start from: ${FOLK_LOOK_IDS.join(', ')}`),
            race: z.string().optional().describe(`Kin: ${FOLK_RACES.join(', ')}`),
            ancestry: z.string().optional().describe(`Beast-headed or other unusual folk (head, tail, wings, colours): ${ANCESTRY_IDS.join(', ')}`),
            sex: z.enum(FOLK_SEXES).optional(),
            clothes: z.string().optional().describe(`Clothes colour: any "#rrggbb", a colour name, or ${FOLK_CLOTHES.join(', ')}`),
            accent: z.string().optional().describe('A second colour for the cloak, hat and wrap (any "#rrggbb", a colour name or a clothes colour)'),
            season: z.enum(FOLK_SEASONS).optional().describe('Dress for the season (default: the season on the campaign calendar)')
          })
          .optional()
          .describe('Start a person from a commoner look (template person); options, colors and preset given here change it further')
      }
    },
    guard(
      async (
        t,
        a: {
          id?: string
          name?: string
          template?: string
          monster?: string
          preset?: string
          colors?: Record<string, string>
          options?: Record<string, string | number | boolean>
          side?: (typeof SIDES)[number]
          border_color?: string
          base_shape?: (typeof BASE_SHAPES)[number]
          base_color?: string
          badge?: string
          sheet?: string
          token?: string
          for_names?: string[]
          parts?: Record<string, unknown>[]
          secret?: boolean
          folk?: { look?: string; race?: string; ancestry?: string; sex?: (typeof FOLK_SEXES)[number]; clothes?: string; accent?: string; season?: (typeof FOLK_SEASONS)[number] }
        }
      ) => {
        let template = a.template
        let preset = a.preset
        let options = a.options
        let colors = a.colors
        if (a.folk) {
          const bad = checkFolk(a.folk)
          if (bad) throw new TableError(bad)
          if (template && template !== 'person') throw new TableError('folk makes a person: leave template out or use "person".')
          const fr = folkRecipe({ ...a.folk, season: a.folk.season ?? t.wearSeason() })
          template = 'person'
          preset = preset ?? fr.preset
          options = { ...fr.options, ...(options ?? {}) }
          colors = { ...fr.colors, ...(colors ?? {}) }
        }
        let note = ''
        let listed: string | undefined
        if (a.monster) {
          const m = await findMonster(deps.rules?.(), a.monster)
          listed = m?.name ?? a.monster
          const match = matchCreature(listed) ?? matchCreature(a.monster)
          const anc = match ? undefined : ancestryOf(`${listed} ${a.monster}`)
          if (!template && anc) {
            const fr = folkRecipe({ ancestry: anc })
            template = 'person'
            preset = preset ?? 'leather'
            options = { ancestry: anc, ...(fr.options.build ? { build: fr.options.build } : {}), ...(options ?? {}) }
            colors = { ...fr.colors, ...(colors ?? {}) }
          }
          if (!template) {
            if (!match) throw new TableError(`No creature sprite suits "${a.monster}". Pick a template (creature_sprites lists them) or build one with template "custom".`)
            template = match.template
          }
          if (match && match.template === template) {
            preset = preset ?? match.preset
            options = { ...(match.options ?? {}), ...(options ?? {}) }
          }
          if (m?.size) note += ` ${listed} is ${m.size}.`
        }
        const sheet = a.sheet ? t.sheets.find(a.sheet) : undefined
        if (a.sheet && !sheet) throw new TableError(`There is no sheet "${a.sheet}".`)
        if (sheet && sheet.kind !== 'pc' && sheet.kind !== 'companion') throw new TableError(`${sheet.name} is an NPC sheet: only the player’s character and companions have a token look. Put it on the token instead (token).`)
        const sheetId = sheet ? `look-${sheet.id.toLowerCase().replace(/[^a-z0-9_-]/g, '-')}-sprite`.slice(0, 64) : undefined
        const existingId = (a.id ?? sheetId)?.toLowerCase()
        const existing = existingId ? t.art.get(existingId) : undefined
        if (!template && existing?.art.kind === 'creature') template = existing.art.template
        if (!template) throw new TableError('Give template (creature_sprites lists them) or monster.')
        // Saving over a sprite keeps what wasn't given (recolour one part, change one option).
        const prev = existing?.art.kind === 'creature' && existing.art.template === template ? existing.art : undefined
        const recipe = CreatureArtSchema.safeParse({
          kind: 'creature',
          template,
          preset: preset ?? prev?.preset,
          colors: colors || prev?.colors ? { ...(prev?.colors ?? {}), ...(colors ?? {}) } : undefined,
          options: options || prev?.options ? { ...(prev?.options ?? {}), ...(options ?? {}) } : undefined,
          side: a.side ?? prev?.side ?? (sheet ? 'party' : undefined),
          borderColor: a.border_color ?? prev?.borderColor,
          baseShape: a.base_shape ?? prev?.baseShape,
          baseColor: a.base_color ?? prev?.baseColor,
          badge: a.badge === 'none' ? undefined : (a.badge ?? prev?.badge),
          badgeColor: prev?.badgeColor,
          parts: a.parts ? (a.parts.length ? a.parts : undefined) : prev?.parts
        })
        if (!recipe.success) throw new TableError(recipe.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '))
        const id = (a.id ?? sheetId ?? `sprite-${slug(a.name ?? listed ?? template)}`).toLowerCase()
        const forNames = a.for_names ?? existing?.forNames
        const saved = await t.art.save(id, recipe.data, { name: a.name ?? listed ?? existing?.name ?? (sheet ? `${sheet.name} (sprite)` : undefined), monster: listed ?? existing?.monster, forNames, secret: a.secret })
        let on = forNames?.length ? ` Every token named ${forNames.map((n) => `"${n}"`).join(' or ')} (any number) wears it.` : ''
        if (sheet) {
          // The sheet's look wins over token pictures on every map; the old look file stays, so the player can switch back.
          const before = sheet.tokenLook
          // A sprite saved with other weapons says afresh what is in hand.
          const rearmed = ['weapon', 'offhand', 'shield'].some((k) => a.options?.[k] !== undefined)
          if (before !== saved.id || (rearmed && sheet.loadout)) await t.sheets.update(sheet.id, (x) => ({ ...x, tokenLook: saved.id, ...(rearmed ? { loadout: undefined } : {}) }))
          for (const tok of t.scene?.tokens ?? []) {
            if (tok.sheet?.toLowerCase() === sheet.id.toLowerCase() && tok.art !== saved.id) await t.scenes.updateToken(tok.id, (x) => ({ ...x, art: saved.id }))
          }
          on += ` ${sheet.name}'s token look is now this sprite on every map${before && before !== saved.id ? ` (the old look "${before}" is kept; the player can switch back from the sheet's Token look)` : ''}.`
        }
        if (a.token) {
          const tok = await t.stage.single(async () => ({ result: await t.scenes.updateToken(a.token!, (x) => ({ ...x, art: saved.id })), secret: true }))
          const tpl = CREATURES[template]
          on += ` ${tok.name} now wears it.${tok.size === 'medium' && tpl.size !== 'medium' ? ` (${tok.name} is Medium, one square: a ${tpl.name.toLowerCase()} is usually ${tpl.size}; set update_token size if it should cover more.)` : ''}`
        }
        const used = t.scene?.tokens.filter((x) => x.art === saved.id).map((x) => x.name) ?? []
        const usedNote = existing && used.length && !a.token ? ` Updated on ${used.join(', ')}.` : ''
        // check the sprite against the descriptions of the tokens on this map that wear it
        let fitNote = ''
        if (template === 'person') {
          const names = new Set((forNames ?? []).map((x) => groupKey(x)))
          const wearing = (t.scene?.tokens ?? []).filter((x) => x.art === saved.id || x.id === a.token || names.has(groupKey(x.name)))
          const off: string[] = []
          for (const tok of wearing) {
            const f = t.spriteFacts(tok.id)
            const words = [f?.description, f?.npcLook].filter(Boolean).join(' ')
            if (!words) continue
            const said = readLook(words)
            const m = lookMismatches(recipe.data.options as never, said)
            if (m.length) off.push(`${tok.name}: ${m.join('; ')}`)
          }
          fitNote = ` It shows: ${describePerson(recipe.data.options as never, recipe.data.colors)}.` + (off.length ? ` DOESN'T MATCH: ${off.join(' | ')}. Change the sprite or the description so they agree.` : '')
        }
        return withPreview(deps, saved.art, text(`Saved ${t.art.isAhead(saved.id) ? 'secret ' : ''}creature sprite "${saved.id}" (${CREATURES[template].name}${recipe.data.preset ? `, ${recipe.data.preset}` : ''}).${note}${on}${usedNote}${fitNote}`))
      }
    )
  )
}
