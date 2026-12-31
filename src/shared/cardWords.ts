import { readWorks } from './cardWorks'
import type { CardPart, SceneCard } from './places'
import { placeScene } from './cardArt'
import { ROOMS, lookFromWords } from './cardLook'
import { sizeInWords } from './cardSize'

/**
 * Does the picture show what the words say? A gentle check for the GM (2026-12-22): things the card's name, mood and
 * list name that the picture can draw but doesn't. Only a nudge: the words may mean something out of sight.
 */

type Part = CardPart['part']

/** What to look for, and the parts that count as showing it. */
const NAMED: [string, RegExp, Part[]][] = [
  ['a fountain', /\bfountains?\b/i, ['fountain']],
  // "Well" is mostly an adverb: only the kind with water in it.
  ['a well', /\b(?:(?:a|the|an?\s+old|stone|village|town|covered|dry)\s+well(?!\s*-|\s+\w+ed\b)|wellhead)\b/i, ['well']],
  ['a statue', /\bstatues?\b/i, ['statue', 'pillar', 'guardian']],
  ['a bridge', /\bbridges?\b/i, ['bridge']],
  ['a brazier', /\b(?:braziers?|fire ?bowls?|cressets?)\b/i, ['brazier', 'candelabra', 'campfire']],
  ['a guard house', /\b(?:guard ?houses?|sentry (?:box(?:es)?|posts?)|guard posts?)\b/i, ['guard-house', 'tower', 'building']],
  ['a pagoda', /\bpagodas?\b/i, ['building']],
  ['a pavilion', /\b(?:garden|tea|water|lake|stone|marble) pavilions?\b/i, ['pavilion', 'building']],
  ['a gateway', /\b(?:torii|paifang|torana|moon gate)s?\b/i, ['gateway', 'gatehouse', 'arch']],
  ['an incense burner', /\bincense burners?\b/i, ['incense', 'brazier']],
  ['a gatehouse', /\bgate ?houses?\b/i, ['gatehouse', 'building', 'tower', 'arch', 'wall']],
  ['a hanging sign', /\b(?:shop|inn|tavern|painted|hanging|swinging) signs?\b/i, ['sign', 'signpost']],
  ['a notice board', /\b(?:notice|message|bounty|job) ?boards?\b/i, ['notice-board']],
  ['chairs', /\b(?:arm)?chairs?\b/i, ['chair', 'seating', 'table', 'desk', 'throne']],
  ['a pillory', /\b(?:pillory|pillories|in the stocks)\b/i, ['pillory']],
  ['bunting', /\b(?:bunting|garlands?|strings? of (?:flags|lanterns))\b/i, ['bunting']],
  ['washing lines', /\b(?:washing lines?|clothes ?lines?|laundry)\b/i, ['washing-line']],
  ['a cauldron', /\bcauldrons?\b/i, ['cauldron']],
  ['a crane', /\b(?:cargo |dock |loading )cranes?\b/i, ['crane']],
  ['a carriage', /\b(?:carriages?|stagecoach|coach(?:es)?)\b/i, ['carriage']],
  ['a shrine', /\bshrines?\b/i, ['shrine', 'altar', 'statue']],
  ['a portal', /\b(?:portals?|magic gate)\b/i, ['portal', 'arch']],
  ['a windmill', /\bwindmills?\b/i, ['windmill']],
  ['a water mill', /\b(?:water ?mills?|mill ?wheels?)\b/i, ['watermill']],
  ['vines', /\b(?:vineyards?|grape ?vines?|rows of vines)\b/i, ['crops', 'pergola', 'knoll']],
  ['an orchard', /\b(?:orchards?|(?:olive|lemon|orange|almond|citrus) (?:groves?|trees?))\b/i, ['orchard', 'tree']],
  ['a barn', /\b(?:barns?|granar(?:y|ies)|cow ?sheds?)\b/i, ['barn', 'building']],
  ['a hen house', /\b(?:hen ?houses?|chicken ?coops?|hen ?coops?)\b/i, ['coop']],
  ['a pigsty', /\b(?:pig ?st(?:y|ies)|pig ?pens?)\b/i, ['pigsty', 'pen']],
  ['a sheep pen', /\b(?:sheep ?(?:pens?|folds?)|cattle ?pens?|paddocks?)\b/i, ['pen', 'fence', 'herd']],
  ['a wine press', /\b(?:(?:wine|cider|olive|grape) ?press(?:es)?|treading (?:tub|vat)s?)\b/i, ['wine-press', 'vat']],
  ['a scarecrow', /\bscarecrows?\b/i, ['scarecrow']],
  ['a plough', /\b(?:ploughs?|plows?)\b/i, ['plough']],
  ['a pergola', /\b(?:pergolas?|arbou?rs?|trellis(?:es)?)\b/i, ['pergola', 'crops']],
  ['a milestone', /\b(?:milestones?|wayside cross(?:es)?|cairns?)\b/i, ['milestone', 'stone', 'pillar']],
  ['hens or geese', /\b(?:hens?|chickens?|geese|ducks?)\b/i, ['pet', 'coop', 'herd']],
  ['a gallows', /\bgallows|\bgibbets?\b/i, ['gallows']],
  ['a forge', /\bforges?\b/i, ['forge']],
  ['an anvil', /\banvils?\b/i, ['anvil']],
  ['a throne', /\bthrones?\b/i, ['throne']],
  ['an altar', /\baltars?\b/i, ['altar']],
  ['a fireplace', /\b(?:hearths?|fireplaces?)\b/i, ['hearth', 'campfire', 'forge']],
  ['a campfire', /\b(?:campfires?|bonfires?|cookfires?)\b/i, ['campfire', 'hearth']],
  ['stairs', /\b(?:stairs|staircases?|stairway)\b/i, ['stairs', 'steps']],
  ['a hallway', /\b(?:hallways?|corridors?|passageways?)\b/i, ['hallway', 'arch', 'door']],
  ['a bed', /\b(?:beds?|cots?|bunks?)\b/i, ['bed']],
  ['a boat', /\b(?:boats?|ships?|barges?|skiffs?|cogs?)\b/i, ['boat']],
  ['a tent', /\b(?:tents?|pavilions?)\b/i, ['tent', 'pavilion']],
  ['a practice dummy', /\b(?:(?:practice|training|straw) (?:dummy|dummies|posts?)|archery (?:butts?|targets?))\b/i, ['dummy']],
  ['a cart', /\b(?:carts?|wagons?)\b/i, ['cart', 'carriage', 'barrow']],
  ['stalls', /\b(?:stalls?|market tables?)\b/i, ['stall']],
  ['barrels', /\b(?:barrels?|casks?|kegs?)\b/i, ['barrel', 'kegs']],
  ['a banner', /\b(?:banners?|pennants?)\b/i, ['banner']],
  ['water', /\b(?:river|stream|lake|pond|millrace|canal)\b/i, ['water', 'bridge', 'boat']],
  ['a cliff', /\bcliffs?\b/i, ['cliff', 'cave']],
  ['graves', /\b(?:graves?|headstones?|gravestones?|tombstones?)\b/i, ['grave']],
  ['a haystack', /\b(?:haystacks?|hayricks?)\b/i, ['haystack']],
  ['a signpost', /\b(?:signposts?|fingerposts?)\b/i, ['signpost']],
  ['a cage', /\bcages?\b/i, ['cage']],
  ['a desk', /\bdesks?\b/i, ['desk']],
  ['mushrooms', /\b(?:mushrooms?|toadstools?)\b/i, ['mushrooms']],
  ['ferns', /\b(?:ferns?|bracken)\b/i, ['ferns']],
  ['rubble', /\b(?:rubble|debris|fallen masonry)\b/i, ['rubble', 'broken-wall', 'wreckage']],
  ['charred beams', /\b(?:charred|blackened|burnt|burned|fallen) (?:beams?|timbers?|rafters?)\b/i, ['wreckage', 'rubble']],
  ['a crater', /\bcraters?\b/i, ['crater']],
  ['what a battle leaves', /\b(?:battlefield|broken (?:spears?|shields?|arrows?)|spent arrows)\b/i, ['battle-remains']],
  ['standing stones', /\b(?:stone circle|circle of stones|standing stones?|ring of stones)\b/i, ['stone', 'pillar']]
]

/** Words of a place, or a part of it, that fire or war has been to. */
const BLAZE = /\b(?:on fire|ablaze|in flames|(?:houses?|buildings?|roofs?|village|town|street|city) (?:is |are |still )?(?:burn(?:s|ing|t|ed)|smoulder(?:s|ing)|destroyed)|(?:burnt|burned)[- ](?:out|down)|charred (?:ruins?|shells?|houses?)|razed)\b/i

/** Words of builders at work on a place. */
const BUILDERS = /\b(?:under construction|scaffold(?:ing|ed)|half[- ](?:built|finished|roofed)|unfinished (?:houses?|buildings?|walls?|towers?|church|cathedral|bridge|roofs?)|building sites?|being (?:re)?built|(?:under|being) repair(?:s|ed)?|freshly (?:dug|laid) (?:foundations?|footings?))\b/i

/** Words of a room that is open above. */
const OPEN_ROOF = /\b(?:(?:half|part|most|much|all) (?:of )?(?:its|the) (?:roof|ceiling) (?:is |has |was )?(?:gone|missing|fallen|open|caved|collapsed)|(?:roof|ceiling) (?:is |has )?(?:gone|fallen in|caved in|collapsed)|roofless|open to the sky|hole in (?:the|its) (?:roof|ceiling))\b/i

/** Parts a layout draws by itself, beyond its placed things. */
const DRAWN: Partial<Record<string, Part[]>> = { docks: ['water', 'boat'], deck: ['water', 'boat'], 'cave-mouth': ['cliff'], 'cave-inside': ['cliff'], gate: ['banner', 'gatehouse'], shore: ['water'], marsh: ['water'] }

/** Named in the words, missing from the picture (at most four), or none. */
export function missingFromPicture(card: Pick<SceneCard, 'name' | 'subtitle' | 'mood' | 'things' | 'art'>, id: string): string[] {
  const art = card.art ?? { layout: 'blank' as const }
  const words = [card.subtitle, card.mood, ...(card.things ?? [])].filter(Boolean).join('. ')
  // A landmark is a whole picture by itself.
  if (!words || art.layout === 'landmark') return []
  // "No fire", "without a bed": said to be missing.
  const there = words.replace(/\b(?:no|without|missing|once had|nor)\s+(?:an?\s+|any\s+|the\s+)?(?:\w+\s+)?\w+/gi, ' ')
  const shown = new Set<Part>([...placeScene(art, id).items.map((i) => i.p.part), ...(DRAWN[art.layout ?? 'blank'] ?? [])])
  // A place that is wrecked as a whole has it all lying about.
  if (art.damage && art.damage !== 'damaged') for (const k of ['rubble', 'wreckage'] as const) shown.add(k)
  // Said to be on fire, or to have been.
  const fire = !art.damage && !(art.parts ?? []).some((p) => p.damage || p.part === 'fire' || BLAZE.test(p.style ?? '')) && BLAZE.test(there)
  const works = !art.works && !(art.parts ?? []).some((p) => readWorks(p).works || p.part === 'scaffold') && BUILDERS.test(there)
  const room = ROOMS.has(art.layout ?? '')
  const how = room && !lookFromWords(art, `${card.name} ${card.subtitle ?? ''}`).size && sizeInWords(there)
  const roof = room && !art.roof && !art.ruined && !['ruined', 'destroyed', 'burnt', 'burnt-long-ago'].includes(art.damage ?? '') && OPEN_ROOF.test(there)
  return [...(how ? [`how big the room is (give \`size\`: ${how}?)`] : []), ...(roof ? ['the open roof (give `roof`: hole, half or gone)'] : []), ...(fire ? ['the fire or the ruin (give `damage`)'] : []), ...(works ? ['the building work (give `works`: foundations, half-built, roofing, nearly-done, repairs or abandoned)'] : []), ...NAMED.filter(([, re, parts]) => re.test(there) && !parts.some((x) => shown.has(x)))
    .map(([name]) => name)]
    .slice(0, 4)
}

