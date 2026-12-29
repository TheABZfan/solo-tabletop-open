/**
 * Common folk: ready-made person recipes for the people who fill a town or a road (farmers,
 * townsfolk, merchants, innkeepers, smiths, servants...), as men and women of the common kin, in
 * everyday clothes colours. The GM starts from one (make_creature_sprite folk) and changes what it
 * likes; the automatic sprites use them for tokens named that way ("Farmer 2", "Dwarf Smith").
 */

import type { Opts } from './creatures/kit'
import { ANCESTRIES, ANCESTRY_IDS, ancestryPalette, isAncestryHead } from './creatures/ancestries'
import { ANYONE, kinBuilds } from './creatures/bodies'
import { PEOPLE_PRESETS, everydayColours } from './creatures/people'
import { dark, mix } from './creatures/kit'
import { NAMED_COLORS } from './tokenArt'

export const FOLK_RACES = ['human', 'elf', 'half-elf', 'dwarf', 'halfling', 'gnome', 'half-orc', 'tiefling', 'dragonborn'] as const
export type FolkRace = (typeof FOLK_RACES)[number]
export const FOLK_SEXES = ['man', 'woman'] as const
export type FolkSex = (typeof FOLK_SEXES)[number]
/** Everyday clothes colours (person presets). */
export const FOLK_CLOTHES = ['linen', 'russet', 'woad', 'madder', 'weld', 'moss', 'sable', 'finery', 'oat', 'cream', 'grey', 'charcoal', 'brown', 'rust', 'ochre', 'forest', 'teal', 'sky', 'navy', 'plum', 'rose', 'saffron'] as const
export const FOLK_SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const
export type FolkSeason = (typeof FOLK_SEASONS)[number]

interface Race {
  options: Opts
  skins: string[]
  hairs: string[]
  /** Women's hair, when it differs. */
  womanHair?: string[]
}

const RACES: Record<FolkRace, Race> = {
  human: { options: {}, skins: ['#e8c0a0', '#d8a888', '#c08a64', '#8a5a3a', '#5e3a24', '#f0cdb0'], hairs: ['#2a1e14', '#56381f', '#8a5a2a', '#141010', '#a8a090', '#c8a060', '#7a3e22'] },
  elf: { options: { ears: 'pointed' }, skins: ['#f0d4bc', '#e0b898', '#c89a7a', '#a87a5a'], hairs: ['#e8d8a0', '#2a1e14', '#8a4a22', '#d8d0c8', '#4a2a18'] },
  'half-elf': { options: { ears: 'pointed' }, skins: ['#e8c0a0', '#d0a080', '#b07a5a'], hairs: ['#56381f', '#c8a060', '#2a1e14', '#8a4a22'] },
  dwarf: { options: { beard: 'full' }, skins: ['#d8a080', '#c08a64', '#a8704a', '#e0b090'], hairs: ['#8a3a1e', '#3a2414', '#a8a090', '#5a3a22', '#141010'] },
  halfling: { options: { hair: 'curls' }, skins: ['#e8c0a0', '#d8a888', '#b8805a'], hairs: ['#56381f', '#8a5a2a', '#2a1e14', '#a86a30'] },
  gnome: { options: { ears: 'pointed', hair: 'curls' }, skins: ['#e8c0a0', '#d0a080', '#b8805a'], hairs: ['#e8e4d8', '#c8602a', '#5a3a22', '#4a7a3a'] },
  'half-orc': { options: { tusks: true }, skins: ['#7e8c6c', '#8a9a72', '#6a7a5a', '#9a9a7a'], hairs: ['#1c1a16', '#3a2a1a', '#141010'] },
  tiefling: { options: { horns: 'curled', ears: 'pointed' }, skins: ['#9a3a3a', '#7a3a5a', '#b05a4a', '#5a3a6a', '#c88a7a'], hairs: ['#1a1010', '#2a1a2a', '#4a1a2a', '#141016'] },
  dragonborn: { options: { head: 'dragon', hair: 'bald' }, skins: ['#8a3a2a', '#3a6a4a', '#2a4a7a', '#a88a3a', '#6a6a72', '#2a2a2e'], hairs: ['#2a1a14'] }
}

interface Look {
  /** What the look is, shown to the GM. */
  label: string
  clothes: string[]
  man: Opts
  woman: Opts
  /** Things they might be carrying instead (picked by the token's number or name). */
  items?: { man?: string[]; woman?: string[] }
  /** Works indoors (no cloak or winter hat), keeps the look's own head, cloak or colours. */
  indoor?: boolean
  keepHead?: boolean
  keepCloak?: boolean
  ownColours?: boolean
}

/** Everyday folk. Clothes colours are picked from the list by the token's number (or the first). */
export const FOLK_LOOKS: Record<string, Look> = {
  farmer: { label: 'farmer (man: straw hat, pitchfork, hoe, rake, scythe...; woman: headscarf, basket, yoke, hen...)', clothes: ['linen', 'russet', 'moss', 'weld'], man: { armour: 'clothes', helm: 'straw-hat', weapon: 'pitchfork', cloak: 'none' }, woman: { armour: 'dress', helm: 'kerchief', weapon: 'basket', cloak: 'none' }, items: { man: ['pitchfork', 'hoe', 'rake', 'scythe', 'shovel', 'thresher', 'sack'], woman: ['basket', 'yoke', 'bucket', 'hen', 'rake', 'basket'] } },
  labourer: { label: 'labourer or porter (a sack, barrel, crate or firewood)', clothes: ['linen', 'russet', 'sable'], man: { armour: 'clothes', weapon: 'sack', cloak: 'none', build: 'built', hair: 'cropped' }, woman: { armour: 'dress', apron: true, weapon: 'sack', cloak: 'none', hair: 'braid' }, items: { man: ['sack', 'barrel', 'crate', 'firewood', 'shovel'], woman: ['sack', 'crate', 'bucket', 'basket'] } },
  townsfolk: { label: 'townsperson (everyday clothes for the season, maybe a basket, jug, loaf or stick)', clothes: ['woad', 'madder', 'moss', 'russet', 'weld'], man: { armour: 'clothes', helm: 'hat', weapon: 'none', cloak: 'plain' }, woman: { armour: 'dress', hair: 'bun', weapon: 'none', cloak: 'plain' }, items: { man: ['none', 'walking-stick', 'jug', 'none', 'loaf', 'sack', 'purse', 'letter', 'none', 'bucket'], woman: ['none', 'basket', 'jug', 'flowers', 'none', 'loaf', 'bucket', 'hen', 'basket', 'purse'] } },
  merchant: { label: 'merchant (good coat or gown, a ledger, purse or letter)', clothes: ['finery', 'woad', 'madder'], man: { armour: 'coat', helm: 'hat', weapon: 'book', cloak: 'plain' }, woman: { armour: 'dress', hair: 'bun', weapon: 'book', cloak: 'plain' }, items: { man: ['book', 'purse', 'letter'], woman: ['book', 'purse', 'letter'] }, ownColours: true },
  innkeeper: { label: 'innkeeper or cook (apron, a tray, tankard, jug or ladle)', clothes: ['linen', 'russet', 'madder'], man: { armour: 'clothes', apron: true, weapon: 'none', cloak: 'none', build: 'stout' }, woman: { armour: 'dress', apron: true, hair: 'bun', weapon: 'none', cloak: 'none' }, items: { man: ['tankard', 'tray', 'jug', 'ladle', 'barrel', 'none'], woman: ['tray', 'jug', 'ladle', 'tankard', 'loaf', 'none'] }, indoor: true },
  smith: { label: 'smith (leather apron, hammer)', clothes: ['sable', 'russet'], man: { armour: 'clothes', apron: true, weapon: 'warhammer', cloak: 'none', build: 'built', hair: 'cropped' }, woman: { armour: 'clothes', apron: true, weapon: 'warhammer', cloak: 'none', build: 'built', hair: 'braid' }, items: { man: ['warhammer', 'hammer'], woman: ['warhammer', 'hammer'] }, indoor: true, keepHead: true, ownColours: true },
  servant: { label: 'servant or maid (apron, broom, bucket, tray or candle)', clothes: ['sable', 'linen', 'woad'], man: { armour: 'clothes', weapon: 'broom', cloak: 'none' }, woman: { armour: 'dress', apron: true, helm: 'kerchief', weapon: 'broom', cloak: 'none' }, items: { man: ['broom', 'tray', 'candle', 'bucket'], woman: ['broom', 'bucket', 'tray', 'candle'] }, indoor: true },
  fisher: { label: 'fisher (straw hat, a basket of the catch, a rod or a net)', clothes: ['woad', 'linen', 'moss'], man: { armour: 'clothes', helm: 'straw-hat', weapon: 'basket', cloak: 'none' }, woman: { armour: 'dress', helm: 'kerchief', weapon: 'basket', cloak: 'none' }, items: { man: ['fishing-rod', 'net', 'basket'], woman: ['basket', 'net', 'bucket'] } },
  scholar: { label: 'scholar, scribe or clerk (robe, book)', clothes: ['sable', 'woad', 'moss'], man: { armour: 'robe', weapon: 'book', cloak: 'none' }, woman: { armour: 'robe', hair: 'bun', weapon: 'book', cloak: 'none' }, items: { man: ['book', 'letter', 'candle'], woman: ['book', 'letter', 'candle'] }, ownColours: true },
  lamplighter: { label: 'night walker or lamplighter (a lantern, or a lantern on a pole)', clothes: ['sable', 'russet'], man: { armour: 'coat', helm: 'hat', weapon: 'lantern', cloak: 'plain' }, woman: { armour: 'dress', helm: 'kerchief', weapon: 'lantern', cloak: 'plain' }, items: { man: ['pole-lantern', 'lantern'], woman: ['lantern', 'pole-lantern'] }, keepHead: true, ownColours: true },
  beggar: { label: 'beggar (rags, torn cloak)', clothes: ['linen', 'sable'], man: { armour: 'clothes', weapon: 'none', cloak: 'torn', hair: 'shoulder', build: 'skinny' }, woman: { armour: 'dress', helm: 'kerchief', weapon: 'none', cloak: 'torn', build: 'skinny' }, items: { man: ['none', 'walking-stick'], woman: ['none', 'walking-stick'] }, keepCloak: true },
  noble: { label: 'noble (fine coat or gown, cloak)', clothes: ['finery', 'madder', 'woad', 'sable'], man: { armour: 'coat', weapon: 'shortsword', cloak: 'plain' }, woman: { armour: 'dress', hair: 'long', weapon: 'none', cloak: 'plain' }, keepHead: true, ownColours: true },
  shepherd: { label: 'shepherd or herder (a crook)', clothes: ['oat', 'brown', 'moss', 'linen'], man: { armour: 'smock', weapon: 'crook', cloak: 'hooded' }, woman: { armour: 'dress', helm: 'kerchief', weapon: 'crook', cloak: 'hooded' } },
  woodcutter: { label: 'woodcutter or forester (an axe or firewood)', clothes: ['forest', 'brown', 'russet', 'moss'], man: { armour: 'clothes', weapon: 'woodaxe', cloak: 'none', build: 'built' }, woman: { armour: 'clothes', weapon: 'woodaxe', cloak: 'none', hair: 'braid' }, items: { man: ['woodaxe', 'firewood'], woman: ['woodaxe', 'firewood'] } },
  crier: { label: 'town crier or herald (a hand bell, a notice)', clothes: ['madder', 'woad', 'saffron'], man: { armour: 'coat', helm: 'chaperon', weapon: 'hand-bell', cloak: 'short' }, woman: { armour: 'dress', helm: 'bonnet', weapon: 'hand-bell', cloak: 'short' }, items: { man: ['hand-bell', 'letter'], woman: ['hand-bell', 'letter'] }, keepHead: true },
  butcher: { label: 'butcher (apron, cleaver)', clothes: ['cream', 'linen', 'madder'], man: { armour: 'shirt', apron: true, weapon: 'cleaver', cloak: 'none', build: 'stout', hair: 'cropped' }, woman: { armour: 'dress', apron: true, weapon: 'cleaver', cloak: 'none', helm: 'linen-cap' }, indoor: true }
}
export const FOLK_LOOK_IDS = Object.keys(FOLK_LOOKS)

/** Words in a token's name or card that pick a look. */
/** A regex that matches only whole words (a hyphen counts as a break: "shed-watchman" is a watchman, "watching" is not). */
export const wholeWords = (re: RegExp): RegExp => new RegExp(`(?<![a-z])(?:${re.source})(?![a-z])`)

export const FOLK_WORDS: [RegExp, string][] = (
  [
    [/shepherds?|shepherdess(es)?|herders?|herdsm[ae]n|goatherds?|swineherds?|drovers?/, 'shepherd'],
    [/woodcutters?|woodsm[ae]n|foresters?|lumberjacks?|charcoal ?burners?/, 'woodcutter'],
    [/town ?criers?|criers?|heralds?/, 'crier'],
    [/butchers?|slaughterm[ae]n/, 'butcher'],
    [/farmers?|farm ?hands?|farm(wo)?m[ae]n|peasants?|milkmaids?|gardeners?|field ?hands?|rakers?|reapers?|ploughm[ae]n/, 'farmer'],
    [/labou?rers?|porters?|dock ?hands?|dockworkers?|dockers?|stevedores?|miners?|carters?|teamsters?|bargem[ae]n|bargees?|lightermen|lighterman/, 'labourer'],
    [/merchants?|traders?|shopkeepers?|shopkeep|peddlers?|pedlars?|chandlers?|vendors?|clothiers?|tailors?|drapers?|factors?/, 'merchant'],
    [/innkeepers?|innkeep|tavern ?keepers?|barkeeps?|barkeepers?|bartenders?|barmaids?|serving ?(girl|lad|wench|m[ae]n|wom[ae]n)s?|cooks?|bakers?|brewers?|alewives|alewife|cellarers?|potboys?|landlady|landlord/, 'innkeeper'],
    [/smiths?|blacksmiths?|farriers?|armou?rers?|tinkers?|coopers?|carpenters?|masons?|wheelwrights?/, 'smith'],
    [/servants?|maids?|maidservants?|butlers?|footm[ae]n|pages?|stewards?|cleaners?|stable ?hands?|stable ?boys?|grooms?/, 'servant'],
    [/fishers?|fisherm[ae]n|fishwives|fishwife|fishmongers?|boatm[ae]n|ferrym[ae]n|mudlarks?/, 'fisher'],
    [/scholars?|scribes?|clerks?|sages?|tutors?|librarians?|notar(y|ies)|archivists?/, 'scholar'],
    [/lamplighters?|watchm[ae]n|nightwalkers?|night ?watchm[ae]n/, 'lamplighter'],
    [/beggars?|vagrants?|urchins?|paupers?/, 'beggar'],
    [/nobles?|noblem[ae]n|noblewom[ae]n|lords?|lad(y|ies)|barons?|baroness(es)?|counts?|countess(es)?|dukes?|duchess(es)?|envoys?|courtiers?|gentry/, 'noble'],
    [/commoners?|villagers?|townsfolk|townspeople|townsperson|towns(wo)?m[ae]n|citizens?|locals?|passers?-?by|passer-?by|onlookers?|crowds?|pilgrims?|travell?ers?/, 'townsfolk']
  ] as [RegExp, string][]
).map(([re, look]) => [wholeWords(re), look] as [RegExp, string])

/** Kin words in a token's name or card (for commoners). */
export const FOLK_RACE_WORDS: [RegExp, FolkRace][] = [
  [/half-?elf/, 'half-elf'],
  [/half-?orc/, 'half-orc'],
  [/\belf|elven/, 'elf'],
  [/dwar(f|ves|ven)/, 'dwarf'],
  [/halfling/, 'halfling'],
  [/gnome/, 'gnome'],
  [/tiefling/, 'tiefling'],
  [/dragonborn/, 'dragonborn']
]

export const WOMAN_RE = /\b(woman|women|lady|girl|female|wife|mother|daughter|sister|queen|priestess|she|her|maid|milkmaid|barmaid|fishwife|alewife|duchess|countess|baroness|widow|matron|goodwife|mistress)\b/

export interface FolkPick {
  look?: string
  race?: string
  sex?: string
  /** The clothes colour: a person preset (linen, russet, woad...) or any colour, "#rrggbb" or a colour name. */
  clothes?: string
  /** A second colour for the cloak, hat and wrap: a preset name or any colour. */
  accent?: string
  /** Dress for the season: spring, summer, autumn or winter (else mild-weather clothes). */
  season?: string
  /** A beast-headed or other unusual ancestry (tengu, catfolk, kobold...): its head, tail and colours over the look. */
  ancestry?: string
  /** Rank-and-file number: picks clothes, skin and hair (and, for a crowd, man or woman). */
  n?: number
  /** For one with no number (a named townsperson): a number from the name, so each name dresses its own way. */
  seed?: number
}

const HEX = /^#[0-9a-fA-F]{6}$/
/** A colour the GM gave: a person preset's main colour, a "#rrggbb" or a colour name. */
function colourOf(c: string | undefined): string | undefined {
  if (!c) return undefined
  if (PEOPLE_PRESETS[c]) return PEOPLE_PRESETS[c].armour
  if (HEX.test(c)) return c.toLowerCase()
  return NAMED_COLORS[c.toLowerCase()]
}

/** Says what is wrong with a pick, else null. */
export function checkFolk(p: FolkPick): string | null {
  if (p.look && !FOLK_LOOKS[p.look]) return `No folk look "${p.look}". Looks: ${FOLK_LOOK_IDS.join(', ')}.`
  if (p.race && !(FOLK_RACES as readonly string[]).includes(p.race)) return `No kin "${p.race}". Kin: ${FOLK_RACES.join(', ')}.`
  if (p.sex && !(FOLK_SEXES as readonly string[]).includes(p.sex)) return `sex is "man" or "woman".`
  if (p.ancestry && !ANCESTRIES[p.ancestry]) return `No ancestry "${p.ancestry}". Ancestries: ${ANCESTRY_IDS.join(', ')}.`
  if (p.season && !(FOLK_SEASONS as readonly string[]).includes(p.season)) return `season is ${FOLK_SEASONS.join(', ')}.`
  for (const [k, v] of [['clothes', p.clothes], ['accent', p.accent]] as const)
    if (v && !colourOf(v)) return `No ${k} colour "${v}". Use "#rrggbb", a colour name (${Object.keys(NAMED_COLORS).join(', ')}) or a clothes colour (${FOLK_CLOTHES.join(', ')}).`
  return null
}

// ---------------------------------------------------------------- dressing for the season

interface Wear {
  man: string[]
  woman: string[]
  hat: { man: string[]; woman: string[] }
  cloak: string[]
  wrap: { man: string[]; woman: string[] }
  /** Clothes colours that suit the season. */
  colours: string[]
  /** Something seasonal they might carry instead (every few people). */
  items: string[]
}

const WEAR: Record<FolkSeason, Wear> = {
  winter: {
    man: ['winter-coat', 'clothes', 'winter-coat', 'vest'],
    woman: ['dress', 'winter-coat', 'dress'],
    hat: { man: ['fur-hat', 'wool-cap', 'fur-hood', 'hood', 'chaperon', 'wool-cap'], woman: ['fur-hood', 'wool-cap', 'hood', 'kerchief', 'fur-hat'] },
    cloak: ['fur', 'hooded', 'plain', 'fur', 'none'],
    wrap: { man: ['scarf', 'none', 'scarf', 'blanket', 'fur-wrap'], woman: ['shawl', 'scarf', 'fur-wrap', 'blanket', 'shawl'] },
    colours: ['charcoal', 'brown', 'russet', 'forest', 'navy', 'madder', 'grey', 'plum', 'rust', 'sable'],
    items: ['firewood', 'pole-lantern', 'jug', 'loaf']
  },
  autumn: {
    man: ['vest', 'clothes', 'smock', 'coat', 'vest'],
    woman: ['dress', 'dress', 'dress'],
    hat: { man: ['wool-cap', 'chaperon', 'flat-cap', 'hat', 'none', 'hood'], woman: ['kerchief', 'linen-cap', 'bonnet', 'none', 'hood'] },
    cloak: ['hooded', 'plain', 'short', 'none', 'none'],
    wrap: { man: ['scarf', 'none', 'none', 'mantle'], woman: ['shawl', 'none', 'mantle', 'scarf'] },
    colours: ['russet', 'rust', 'ochre', 'brown', 'madder', 'forest', 'moss', 'plum', 'oat'],
    items: ['basket', 'crate', 'rake', 'loaf']
  },
  spring: {
    man: ['vest', 'smock', 'clothes', 'shirt'],
    woman: ['dress', 'sundress', 'dress'],
    hat: { man: ['flat-cap', 'none', 'hat', 'wool-cap', 'none'], woman: ['bonnet', 'kerchief', 'none', 'linen-cap'] },
    cloak: ['none', 'short', 'none', 'hooded'],
    wrap: { man: ['none', 'none', 'mantle'], woman: ['none', 'shawl', 'mantle'] },
    colours: ['moss', 'sky', 'rose', 'weld', 'linen', 'teal', 'cream', 'woad', 'saffron'],
    items: ['flowers', 'basket', 'hoe', 'hen']
  },
  summer: {
    man: ['shirt', 'shirt', 'vest', 'smock'],
    woman: ['sundress', 'sundress', 'dress'],
    hat: { man: ['sun-hat', 'straw-hat', 'none', 'flat-cap', 'none'], woman: ['sun-hat', 'bonnet', 'kerchief', 'none', 'sun-hat'] },
    cloak: ['none'],
    wrap: { man: ['none'], woman: ['none', 'none', 'shawl'] },
    colours: ['linen', 'oat', 'cream', 'sky', 'weld', 'rose', 'woad', 'saffron', 'moss'],
    items: ['flowers', 'bucket', 'jug', 'basket']
  }
}

/** Shirts and blouses: undyed shades of linen. */
const SHIRTS = ['#e4d8bc', '#efe9dc', '#d8ccb0', '#e8dcc8']
/** Clothes that a season may swap for its own. */
const EVERYDAY_BODY = ['clothes', 'dress']
const EVERYDAY_HEAD = [undefined, 'none', 'hat', 'kerchief', 'straw-hat', 'hood']

/** A season named in words ("snowbound", "wrapped in furs", "high summer", "harvest"). */
export function seasonOfWords(words: string): FolkSeason | undefined {
  const w = words.toLowerCase()
  // (a calendar's own season names count too: Deepwinter, Highsummer, Leafturn, Harvestide)
  if (/winter|snow|frost|yule|\bice\b|\bicy\b|freezing|\bfurs\b/.test(w)) return 'winter'
  if (/summer|sweltering|heatwave/.test(w)) return 'summer'
  if (/autumn|\bfall\b|leaf-?fall|harvest/.test(w)) return 'autumn'
  if (/spring|\bthaw|sowing|blossom|seedtime/.test(w)) return 'spring'
  return undefined
}

/** Titles and first names that say a named townsperson is a woman (when nothing else does). */
const WOMAN_TITLE = /^(goody|goodwife|dame|madam|madame|mistress|miss|mrs|ma|aunt|auntie|granny|gran|nan|nana|old mother|mother|widow|sister|lady)\b/
const MAN_TITLE = /^(goodman|master|mister|mr|sir|father|brother|uncle|grandpa|gramps|pa|old man|lord)\b/
const WOMAN_NAMES = new Set(['mary', 'margaret', 'meg', 'maggie', 'elizabeth', 'beth', 'bess', 'ellen', 'ruth', 'agnes', 'alice', 'joan', 'jane', 'mabel', 'maud', 'edith', 'ida', 'helen', 'kate', 'nell', 'sue', 'rose', 'lily', 'grace', 'ivy', 'mildred', 'gwen', 'gwyn', 'bridget', 'molly', 'polly', 'peg', 'sal', 'sally', 'hilde', 'gertrude', 'ingrid', 'astrid', 'sigrid', 'ruth', 'esther', 'judith', 'miriam', 'eve', 'ann', 'anne', 'catherine', 'kathryn', 'isabel', 'isobel', 'mae', 'elspeth', 'marjorie', 'winifred', 'winnie', 'dorothy', 'dot', 'phoebe', 'beatrice', 'bea', 'cecily', 'constance', 'emma', 'em', 'harriet', 'hester', 'janet', 'joy', 'lucy', 'madeline', 'marion', 'mercy', 'nan', 'netta', 'nora', 'olive', 'pearl', 'prue', 'rowan', 'tilly', 'violet', 'wren', 'yvonne'])
const MAN_A = new Set(['joshua', 'luca', 'ezra', 'nikola', 'sasha', 'misha', 'kuba', 'dima', 'vova', 'garrota', 'jonah', 'elias', 'tobiah', 'zacharia'])

/** Whether a name sounds like a woman's: a title, a known name, or an -a ending (Martha, Basia, Greta). */
export function likelyWoman(name: string): boolean | undefined {
  const n = name.trim().toLowerCase().replace(/^old\s+/, '')
  if (WOMAN_TITLE.test(n)) return true
  if (MAN_TITLE.test(n)) return false
  const first = n.split(/[\s,]+/)[0]?.replace(/[^a-z'-]/g, '') ?? ''
  if (!first) return undefined
  if (WOMAN_NAMES.has(first)) return true
  if (MAN_A.has(first)) return false
  if (first.length > 2 && /(a|ah|ette|elle|ine|issa|wyn|ild|ilde|rid|gard|een)$/.test(first)) return true
  return undefined
}

/** A stable number from a name, so a named townsperson always dresses the same way (and differently from the next). */
export function nameSeed(name: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < name.length; i++) {
    h ^= name.toLowerCase().charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return ((h >>> 0) % 9973) + 1
}

/** A person recipe for one of the common folk. */
export function folkRecipe(p: FolkPick): { template: 'person'; preset: string; options: Opts; colors: Record<string, string> } {
  const lookId = p.look && FOLK_LOOKS[p.look] ? p.look : 'townsfolk'
  const look = FOLK_LOOKS[lookId]
  const race = RACES[(p.race as FolkRace) ?? 'human'] ?? RACES.human
  // the variation number: the rank number, else the name's own number, else 1
  const v = p.n ?? p.seed ?? 1
  const i = Math.max(0, v - 1)
  // each choice (salt) draws its own number from the variation, so hats, clothes and colours don't move together
  const pick = <T,>(list: readonly T[], salt: number): T => {
    let h = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
    h ^= h >>> 13
    return list[(h >>> 0) % list.length]
  }
  const sex: FolkSex = p.sex === 'woman' || p.sex === 'man' ? p.sex : v % 2 === 0 ? 'woman' : 'man'
  const options: Opts = { ...look[sex], ...race.options }
  // a look's hair beats a kin's (a dwarf woman wears a bun, not curls); women have no beard
  if (look[sex].hair) options.hair = look[sex].hair
  if (sex === 'woman') {
    options.beard = 'none'
    if (!look.woman.hair && race.options.hair !== 'bald') options.hair = ['long', 'braid', 'bun', 'shoulder'][i % 4]
    options.figure = 'woman'
  } else if (race.options.beard === undefined && options.beard === undefined) options.beard = ['none', 'short', 'none', 'full'][i % 4]

  // a job's own build (a smith, a beggar), else one of the kin's; a plain pick is the kin's usual one
  const builds = kinBuilds(p.race ?? 'human')
  if (!options.build) options.build = p.n === undefined && p.seed === undefined ? (builds?.[0] ?? 'average') : pick(builds ?? ANYONE, 12)

  // something to carry: the look's own tools, now and then something for the season
  const season = (FOLK_SEASONS as readonly string[]).includes(p.season ?? '') ? (p.season as FolkSeason) : undefined
  // no season known: mild weather, half spring, half autumn
  const wear = WEAR[season ?? (i % 2 ? 'autumn' : 'spring')]
  const items = look.items?.[sex]
  if (items && (p.n !== undefined || p.seed !== undefined)) options.weapon = pick(items, 1)
  if (lookId === 'townsfolk' && i % 5 === 3 && season) options.weapon = pick(wear.items, 2)

  // dress for the season: everyday clothes, hats, cloaks and wraps change; a job's kit stays.
  // (A plain pick with no number, name or season keeps the look as it is.)
  const varied = !!season || p.n !== undefined || p.seed !== undefined
  const body = String(look[sex].armour)
  if (!varied) {
    // as the look is
  } else if (EVERYDAY_BODY.includes(body) && !look.indoor) options.armour = pick(wear[sex], 3)
  else if (EVERYDAY_BODY.includes(body) && look.indoor && season === 'summer' && sex === 'man') options.armour = 'shirt'
  else if (season === 'winter' && body === 'coat' && !look.ownColours) options.armour = 'winter-coat'
  if (options.armour === 'winter-coat' && sex === 'woman' && i % 2) options.armour = 'dress'
  const head = look[sex].helm as string | undefined
  const keepStraw = head === 'straw-hat' && (season === 'summer' || season === 'spring' || !season)
  if (varied && !look.keepHead && !look.indoor && EVERYDAY_HEAD.includes(head) && !keepStraw) {
    const hat = pick(wear.hat[sex], 4)
    if (hat === 'none') {
      delete options.helm
      if (sex === 'woman' && options.hair === 'bun' && i % 3 === 1) options.hair = 'braid'
    } else options.helm = hat
  }
  if (!varied) {
    // the look's own cloak
  } else if (!look.keepCloak && !look.indoor) {
    const cloak = pick(wear.cloak, 5)
    // a winter coat or a fur wrap needs no cloak over it now and then
    options.cloak = options.armour === 'winter-coat' && cloak === 'plain' ? 'none' : cloak
  } else if (look.keepCloak && season === 'winter') options.wrap = 'blanket'
  if (varied && (!look.indoor || sex === 'woman')) {
    const wrap = pick(wear.wrap[sex], 6)
    if (wrap !== 'none' && !(look.indoor && wrap !== 'shawl')) options.wrap = wrap
  }
  if (options.cloak === 'fur' && options.wrap === 'fur-wrap') options.wrap = 'scarf'

  // colours: the look's own (a noble's finery, a smith's black), else the season's
  const palette = look.ownColours || !(p.n !== undefined || p.seed !== undefined || season) ? look.clothes : [...look.clothes.slice(0, 2), ...wear.colours]
  const clothes = p.clothes ?? pick(palette, 7)
  const accentName = p.accent ?? pick(wear.colours, 8)
  let preset = PEOPLE_PRESETS[clothes] ? clothes : 'linen'
  let colors: Record<string, string> = { skin: race.skins[i % race.skins.length], hair: race.hairs[(i * 3) % race.hairs.length] }
  const main = colourOf(clothes)
  if (!PEOPLE_PRESETS[clothes] && main) {
    const own = everydayColours([main, colourOf(p.accent) ?? dark(main, 0.35)])
    colors = { ...own, ...colors }
    preset = 'linen'
  }
  const accent = colourOf(accentName) ?? PEOPLE_PRESETS[preset].cloak
  // the cloak, hat and wrap in a second colour (not the clothes' own), the shirt an undyed linen
  if (p.accent || p.n !== undefined || p.seed !== undefined || season) {
    const second = accent === (main ?? '') ? PEOPLE_PRESETS[preset].cloak : accent
    colors.cloak = second
    colors.cloakTrim = mix(second, '#0b0806', 0.3)
    // straw stays straw and linen white: only the ribbon takes the colour
    colors[['straw-hat', 'sun-hat', 'linen-cap'].includes(String(options.helm)) ? 'hatBand' : 'hat'] = second
    colors.wrap = pick([second, mix(second, '#e4d8bc', 0.45), colourOf(pick(wear.colours, 9)) ?? second], 10)
    colors.shirt = pick(SHIRTS, 11)
  }
  const anc = p.ancestry ? ANCESTRIES[p.ancestry] : undefined
  if (anc) {
    options.ancestry = p.ancestry!
    if (anc.build) options.build = anc.build
    if (anc.head && isAncestryHead(anc.head)) options.beard = 'none'
    if (anc.lower) options.cloak = 'none'
    colors = { ...colors, ...ancestryPalette(p.ancestry!, p.n) }
  }
  return { template: 'person', preset, options, colors }
}

/** A short list for the GM. */
export function describeFolk(): string {
  return (
    `Folk looks (folk.look): ${FOLK_LOOK_IDS.map((id) => `${id}: ${FOLK_LOOKS[id].label}`).join('; ')}.\n` +
    `Kin (folk.race): ${FOLK_RACES.join(', ')}. Ancestry (folk.ancestry, beast-headed and other folk): ${ANCESTRY_IDS.join(', ')}. sex: man or woman. ` +
    `Season (folk.season): ${FOLK_SEASONS.join(', ')} (winter coats, fur hats, scarves and shawls; summer shirtsleeves, sundresses and sun hats...). ` +
    `Clothes colour (folk.clothes) and a second colour for cloak, hat and wrap (folk.accent): any "#rrggbb", a colour name, or ${FOLK_CLOTHES.join(', ')}. ` +
    `Automatic sprites dress townsfolk for the season on the campaign calendar, and give each named townsperson their own clothes.`
  )
}
