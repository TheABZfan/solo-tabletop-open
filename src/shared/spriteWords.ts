/**
 * Reading a token's description (and its NPC card) for what a person sprite must show: what is in
 * their hands, what they wear, their head and hair, build, colours, man or woman. The words win over
 * any guess from the token's name ("Bandit", "Soldier"), so a "grey-coated soldier with a short axe"
 * carries a short axe and wears grey, and a "woman in an oilskin hood winding a heavy crossbow" is a
 * hooded woman with a crossbow, not a bowman.
 *
 * Also says, in plain words, what a sprite shows and where a sprite differs from its description, so
 * the GM sees at once when a picture doesn't fit.
 *
 * Pure functions only: the sprite rules, the token tools and the tests call them.
 */

import type { Opts } from './creatures/kit'
import { buildName, openBuild, womanly } from './creatures/bodies'
import { canOneHand } from './creatures/gear'
import { LEGION_ARMOUR } from './creatures/legion'
import { METAL_HELMS } from './creatures/plate'
import { NAMED_COLORS } from './tokenArt'

export interface LookReading {
  /** Person options the words fix (weapon, offhand, shield, armour, helm, hair, beard, build, cloak, apron, wrap, crest, feather). */
  options: Opts
  /** Colour slots the words fix (armour, cloak, hat, hair, skin, feather, plume). */
  colors: Record<string, string>
  sex?: 'man' | 'woman'
  /** Held things the words name, in the order named (for the GM's note). */
  held: string[]
  /** Things the words name that no sprite part can show (candlesticks, an eyepatch, a scar...). */
  notDrawn: string[]
}

type Rule = [RegExp, string]

/**
 * Held things: weapons, tools and everyday things, longest names first so "crossbow" is never a
 * "bow" and "short sword" never a "sword". Each is matched as whole words.
 */
const HELD: Rule[] = [
  // swords
  [/two-?handed sword|great ?swords?|zweihander|claymore|flamberge/, 'greatsword'],
  [/bastard ?swords?|hand-and-a-half sword/, 'bastard-sword'],
  [/gladius|gladii|(legionary|roman)'?s? swords?/, 'gladius'],
  [/spathas?/, 'spatha'],
  [/short ?swords?|arming swords?/, 'shortsword'],
  [/hangers?|cutlass(es)?|sabres?|sabers?|falchions?|scimitars?|backswords?/, 'scimitar'],
  [/rapiers?|smallswords?|small-swords?|estocs?/, 'rapier'],
  [/katanas?/, 'katana'],
  [/khopesh/, 'khopesh'],
  [/kukris?/, 'kukri'],
  [/main-gauche/, 'main-gauche'],
  [/long ?swords?|broad ?swords?|swords?/, 'longsword'],
  // knives
  [/pugios?/, 'pugio'],
  [/(gutting |skinning |fish |carving )?knife|knives|daggers?|dirks?|stilettos?|poniards?|seax/, 'dagger'],
  [/cleavers?/, 'cleaver'],
  // axes
  [/great ?axes?|two-?handed axe/, 'greataxe'],
  [/wood ?axes?|wood-axes?|felling axes?/, 'woodaxe'],
  [/hand ?axes?|hatchets?|short axes?|throwing axes?|tomahawks?/, 'handaxe'],
  [/dwarven war ?axe/, 'dwarven-waraxe'],
  [/battle ?axes?|battle-axes?|boarding axes?|bearded axes?|hooked axes?|axes?/, 'battleaxe'],
  // hammers, maces, clubs, flails
  [/war ?hammers?|war-hammers?/, 'warhammer'],
  [/mauls?|sledge(hammer)?s?|great ?hammers?/, 'maul'],
  [/morning ?stars?|morningstars?/, 'morningstar'],
  [/maces?/, 'mace'],
  [/grain flails?|threshing flails?/, 'thresher'],
  [/war ?flails?/, 'war-flail'],
  [/flails?/, 'flail'],
  [/clubs?|cudgels?|cosh(es)?|truncheons?|belaying pins?|shillelaghs?|bludgeons?|blackjacks?/, 'club'],
  [/hammers?/, 'hammer'],
  // polearms
  [/glaives?|billhooks?|poleaxes?|pollaxes?|bardiche|guisarmes?|voulges?/, 'glaive'],
  [/halberds?/, 'halberd'],
  [/ranseurs?/, 'ranseur'],
  [/partisans?|partizans?|partisane?s?|partisani/, 'partisan'],
  [/scythes?/, 'scythe'],
  [/sickles?/, 'sickle'],
  [/tridents?|fish-?spears?|harpoons?|leisters?/, 'trident'],
  [/pilum|pila/, 'pilum'],
  [/(eagle|legion(ary)?|cohort) standards?|gilded eagle on a pole|aquila|signum/, 'eagle-standard'],
  [/(war |battle |company )?banners?|battle standards?|vexill(um|a)|pennants?/, 'banner'],
  [/javelins?/, 'javelin'],
  [/spears?|pikes?|lances?|boar-spears?|partisans?/, 'spear'],
  [/boat-?hooks?|gaffs?|pike-?poles?/, 'boat-hook'],
  [/bale-?hooks?|cargo-?hooks?|hay-?hooks?|meat-?hooks?/, 'cargo-hook'],
  // staves and sticks
  [/vine[- ]?(staff|stick|rod|cane)|centurion's (staff|stick|rod|cane)|vitis/, 'vine-staff'],
  [/bo staff|bo-staff/, 'bo-staff'],
  [/quarter-?staffs?|quarter-?staves|staffs?|staves/, 'staff'],
  [/wands?/, 'wand'],
  [/(drill-?|walking )?canes?|walking sticks?|walking-sticks?|blackthorn sticks?/, 'walking-stick'],
  [/crooks?/, 'crook'],
  // missiles
  [/hand ?crossbows?/, 'hand-crossbow'],
  [/repeating crossbows?/, 'repeating-crossbow'],
  [/(heavy |light |cut-down )?(cross ?bows?|arbal[ae]sts?)/, 'crossbow'],
  [/long ?bows?|war ?bows?|yew bows?|great ?bows?/, 'longbow'],
  [/short ?bows?|horn-backed bows?|hunting bows?|bows?/, 'bow'],
  [/sling-?staff/, 'sling-staff'],
  [/slings?/, 'sling'],
  [/pistols?|pistoles?|flintlocks?/, 'pistol'],
  [/muskets?|arquebus(es)?|blunderbuss(es)?/, 'musket'],
  [/whips?|lash(es)?|scourges?/, 'whip'],
  [/(weighted |fishing |throwing )?nets?/, 'net'],
  [/war[- ]?horns?|cornu|battle horns?/, 'war-horn'],
  // lights
  [/pole-?lanterns?|lanterns? on a pole/, 'pole-lantern'],
  [/(shuttered |hooded |dark )?lanterns?|lamps?/, 'lantern'],
  [/torch(es)?/, 'torch'],
  [/candles?/, 'candle'],
  // tools and everyday things
  [/pitch ?forks?|hay ?forks?/, 'pitchfork'],
  [/shovels?|spades?/, 'shovel'],
  [/rakes?/, 'rake'],
  [/hoes?/, 'hoe'],
  [/brooms?|besoms?/, 'broom'],
  [/fishing rods?|fishing poles?/, 'fishing-rod'],
  [/ledgers?|books?|tomes?|grimoires?|almanacs?|daybooks?/, 'book'],
  [/baskets?|creels?/, 'basket'],
  [/sacks?|bundles?/, 'sack'],
  [/buckets?|pails?/, 'bucket'],
  [/barrels?|kegs?|casks?/, 'barrel'],
  [/crates?/, 'crate'],
  [/firewood|faggots? of wood|armfuls? of logs/, 'firewood'],
  [/trays?/, 'tray'],
  [/yokes?/, 'yoke'],
  [/tankards?|mugs?/, 'tankard'],
  [/jugs?|pitchers?|ewers?|flagons?/, 'jug'],
  [/ladles?/, 'ladle'],
  [/loa(f|ves)/, 'loaf'],
  [/hand-?bells?/, 'hand-bell'],
  [/posy|bouquet|flowers/, 'flowers'],
  [/hens?|chickens?/, 'hen'],
  [/purses?/, 'purse']
]

/** Held things that fit in one hand (a second one goes in the left). */
const ONE_HAND = new Set([
  'shortsword', 'scimitar', 'rapier', 'longsword', 'katana', 'khopesh', 'kukri', 'main-gauche', 'bastard-sword', 'dagger', 'cleaver',
  'handaxe', 'battleaxe', 'dwarven-waraxe', 'warhammer', 'morningstar', 'mace', 'flail', 'club', 'hammer', 'sickle', 'wand',
  'walking-stick', 'hand-crossbow', 'sling', 'pistol', 'whip', 'lantern', 'torch', 'candle', 'cargo-hook', 'tankard', 'jug',
  'ladle', 'loaf', 'hand-bell', 'flowers', 'purse', 'book', 'crook', 'pole-lantern', 'bucket', 'gladius', 'spatha', 'pugio', 'vine-staff', 'pilum'
])
/** One-handed things that go in the left hand (the offhand option accepts these). */
const LEFT_HAND = new Set([
  'dagger', 'shortsword', 'scimitar', 'rapier', 'handaxe', 'mace', 'club', 'sickle', 'wand', 'torch', 'lantern', 'longsword',
  'main-gauche', 'kukri', 'khopesh', 'katana', 'pistol', 'hand-crossbow', 'whip', 'candle', 'bucket', 'jug', 'tankard', 'loaf',
  'hand-bell', 'flowers', 'purse', 'cleaver', 'ladle', 'gladius', 'pugio'
])

/** Goods people are carrying about rather than tools of their trade (a weapon or tool named beside them wins). */
const GOODS = new Set(['barrel', 'crate', 'sack', 'basket', 'bucket', 'firewood', 'tray', 'jug', 'tankard', 'loaf', 'hen', 'flowers', 'purse', 'yoke', 'candle'])
/** Weapons (beat tools and goods). */
export const WEAPONS = new Set([
  'greatsword', 'bastard-sword', 'shortsword', 'scimitar', 'rapier', 'katana', 'khopesh', 'kukri', 'main-gauche', 'longsword', 'dagger',
  'greataxe', 'handaxe', 'dwarven-waraxe', 'battleaxe', 'warhammer', 'maul', 'morningstar', 'mace', 'war-flail', 'flail', 'club',
  'glaive', 'halberd', 'ranseur', 'partisan', 'trident', 'javelin', 'spear', 'bo-staff', 'staff', 'wand', 'hand-crossbow', 'repeating-crossbow',
  'crossbow', 'longbow', 'bow', 'sling-staff', 'sling', 'pistol', 'musket', 'whip', 'net', 'cargo-hook', 'boat-hook',
  'gladius', 'spatha', 'pugio', 'pilum'
])

/** Body coverings that are armour (anything else is clothes). */
export const ARMOUR = new Set(['plate', 'half-plate', 'breastplate', 'splint', 'scale', 'chain-shirt', 'o-yoroi', 'lamellar', 'brigandine', 'studded', 'mail', 'padded', 'leather', 'hide', ...LEGION_ARMOUR])

/** Whether the words arm or armour someone (then they are no townsperson in a felt hat). */
export function armedByWords(r: LookReading): boolean {
  return (!!r.options.armour && ARMOUR.has(String(r.options.armour))) || (!!r.options.weapon && WEAPONS.has(String(r.options.weapon)) && !['staff', 'net', 'cargo-hook', 'boat-hook'].includes(String(r.options.weapon))) || (!!r.options.shield && r.options.shield !== 'none')
}

/** Shields. */
const SHIELDS: Rule[] = [
  [/scut(um|a)|(legionary|roman)('s)? shields?|curved (rectangular |square |oblong )?shields?|(big |tall )?(rectangular|oblong) shields?/, 'scutum'],
  [/tower shields?|pavises?|great shields?/, 'tower'],
  [/kite shields?/, 'kite'],
  [/heater( shields?)?/, 'heater'],
  [/bucklers?/, 'buckler'],
  [/targes?/, 'targe'],
  [/oval shields?/, 'oval'],
  [/shields?/, 'round']
]

/** What covers the body, most particular first. */
const BODY: Rule[] = [
  [/lorica hamata/, 'mail'],
  [/lorica squamata/, 'scale'],
  // the kinds of each: a word before it, or what is worked on it after
  [/eagle(-winged)? (cuirass|breastplate|(lorica )?musculata)|(cuirass|musculata)( \w+){0,3} eagles?/, 'cuirass-eagle'],
  [/lion(-(headed|faced|masked))? (cuirass|breastplate|(lorica )?musculata)|(cuirass|musculata)( \w+){0,3} lions?/, 'cuirass-lion'],
  [/leather (muscled? )?cuirass|leather (lorica )?musculata|(lorica )?musculata (of|in) leather/, 'cuirass-leather'],
  [/(plain|steel|iron|field) (muscled? cuirass|(lorica )?musculata)/, 'cuirass-field'],
  [/lorica musculata/, 'muscle-cuirass'],
  [/(scaled?|scale-shouldered) (lorica|segmentata|segmented armou?r)|(lorica|segmentata|segmented armou?r) with scaled? (shoulders?|shoulder guards|sleeves)/, 'segmented-scaled'],
  [/leather (lorica( segmentata)?|segmentata|segmented armou?r|banded armou?r)|(lorica )?segmentata (of|in) leather/, 'segmented-leather'],
  [/(parade|ceremonial|gilded|gilt|brass-banded) (lorica( segmentata)?|segmentata|segmented armou?r|banded armou?r)/, 'segmented-parade'],
  [/(broad|wide|heavy)(-(plated|banded|hooped))? (lorica( segmentata)?|segmentata|segmented armou?r|banded armou?r)/, 'segmented-broad'],
  [/lorica( segmentata)?|segmented (armou?r|plates?|cuirass|steel)|banded (armou?r|mail|steel)|(legionary|roman)('s)? (armou?r|plate)/, 'segmented'],
  [/(muscled?|mou?lded|sculpted|bronze|gilded|gilt) (cuirass|breastplate)/, 'muscle-cuirass'],
  [/togas?/, 'toga'],
  [/half-? ?plate/, 'half-plate'],
  [/breastplates?|cuirass(es)?/, 'breastplate'],
  [/full plate|plate armou?r|plate harness|suit of plate|(in|old|good|his|her|own|captured|battered|rusty|polished|bright|black|blackened|gilt|fluted|dented) plate|plate and mail/, 'plate'],
  [/splint( mail| armou?r)?/, 'splint'],
  [/scale mail|scale armou?r|scale shirt|scale coat/, 'scale'],
  [/chain shirts?|mail shirts?|shirt of mail/, 'chain-shirt'],
  [/o-yoroi/, 'o-yoroi'],
  [/lamellar/, 'lamellar'],
  [/brigandines?|jacks? of plates/, 'brigandine'],
  [/studded leather/, 'studded'],
  [/chain ?mail|mail coats?|ring ?mail|hauberks?|byrnies?|mail/, 'mail'],
  [/gambesons?|padded (armou?r|jack|coat)|quilted (jack|coat|jacket)|aketons?/, 'padded'],
  [/leather armou?r|leathers|leather jerkin|leather jacks?|boiled leather|cuir-bouilli|jerkin|buff coat/, 'leather'],
  [/hide armou?r|in hides|in furs|furs and hides|bearskin|wolfskin/, 'hide'],
  [/winter coat|fur coat|sheepskin coat|fur-lined coat|goat-?hide coat|greatcoat/, 'winter-coat'],
  [/robes?|habits?|cassocks?|vestments?|cowls?|surplice/, 'robe'],
  [/sundress/, 'sundress'],
  [/dress(es)?|gowns?|skirts?|frocks?|kirtles?/, 'dress'],
  [/smocks?/, 'smock'],
  [/waistcoats?|vests?|bodices?/, 'vest'],
  [/(sea-?|frock |long |heavy |good |oilskin |tarred )?coats?|oilskins?|doublets?|overcoats?|jackets?|[a-z]+-coated/, 'coat'],
  [/shirt ?sleeves|shirts?|blouses?/, 'shirt'],
  [/tunics?|rags|homespun|clothes/, 'clothes']
]

/** Headwear. A hood counts only when it is up. */
const HEAD: Rule[] = [
  [/visors? down|closed helm|visored helm/, 'visor-down'],
  [/great ?helms?/, 'great'],
  [/bascinets?/, 'bascinet'],
  [/sallets?/, 'sallet'],
  [/barbutes?/, 'barbute'],
  [/kettle ?hats?/, 'kettle'],
  [/nasal helms?/, 'nasal'],
  [/(legionary|roman)('s)? helm(et)?s?|galeas?|cheek-?guarded helm(et)?s?/, 'legion-helm'],
  [/officer'?s helm(et)?s?/, 'officer-helm'],
  [/morions?/, 'morion'],
  [/burgonets?|lobster-?tail(ed)? helm(et)?s?/, 'burgonet'],
  [/(spectacled?|goggled) helm(et)?s?/, 'spectacle-helm'],
  [/(spired|spiked|pointed|conical) helm(et)?s?/, 'spired-helm'],
  [/(wolf|bear|lion|beast|boar)'?s?[- ]?(pelt|skin|head|hide) (hood|headdress|cowl|cap|over (his|her|their) (head|helm|helmet|brow))/, 'beast-pelt'],
  [/helms?|helmets?/, 'open'],
  [/steel caps?|skull ?caps?|iron caps?/, 'cap'],
  [/coifs?/, 'coif'],
  [/fur hoods?/, 'fur-hood'],
  [/fur hats?|fur caps?/, 'fur-hat'],
  [/(wool|woollen|woolen|knitted|knit) caps?|stocking caps?|watch caps?/, 'wool-cap'],
  [/flat caps?/, 'flat-cap'],
  [/linen caps?|coifed/, 'linen-cap'],
  [/straw hats?/, 'straw-hat'],
  [/sun ?hats?|wide-?brimmed hats?|broad-?brimmed hats?/, 'sun-hat'],
  [/bonnets?/, 'bonnet'],
  [/tricorns?|tricornes?|three-cornered hats?|cocked hats?/, 'tricorne'],
  [/cavalier hats?|(plumed|feathered) hats?|(pinned|swept|turned)-up hats?|musketeer'?s? hats?/, 'cavalier'],
  [/berets?/, 'beret'],
  [/turbans?|turbaned/, 'turban'],
  [/(pointed|pointy|conical|wizard'?s?|witch'?s?|starry) hats?/, 'wizard-hat'],
  [/bycockets?|(hunter'?s?|forester'?s?|archer'?s?|feathered|peaked) caps?/, 'hunter-cap'],
  [/bandann?as?|do-?rags?/, 'bandana'],
  [/laurels?( wreaths?| crowns?)?|laurel-crowned/, 'laurel'],
  [/circlets?|diadems?|tiaras?|coronets?/, 'circlet'],
  [/(gold|golden|silver|iron|bronze|jewell?ed|royal|spiked|gilded|gilt) crowns?(?! coins?)/, 'crown'],
  [/head ?scarf|head-scarf|kerchiefs?/, 'kerchief'],
  [/chaperons?/, 'chaperon'],
  [/hood up|hooded|hoods?|cowled/, 'hood'],
  [/(felt |slouch |battered |old |wide )?hats?/, 'hat'],
  [/caps?/, 'wool-cap']
]

const HAIR: Rule[] = [
  [/bald|shaved head|shaven head|shaved scalp|head shaved|hairless|shaven-headed|shaved-headed/, 'bald'],
  [/top-?knot/, 'topknot'],
  [/braids?|braided hair|plaits?|plaited hair|pigtails?/, 'braid'],
  [/buns?|hair (pinned|put) up/, 'bun'],
  [/close-?cropped|cropped|crew-?cut|shorn/, 'cropped'],
  [/shoulder-?length|to (his|her) shoulders/, 'shoulder'],
  [/curly|curls|ringlets/, 'curls'],
  [/long hair|long-haired|hair (down|loose)|mane of hair|flowing hair/, 'long'],
  [/short hair|short-haired/, 'short']
]

/** After these an adjective is about something else ("a fat purse", "stout boots", "a thin smile"). */
const NOT_BUILD = '(?![ -](?:purses?|pouch|wallet|books?|ledgers?|candles?|boots?|shoes|staff|stick|club|cudgel|oak|door|leather|cloth|coat|cloak|cord|rope|belt|hat|brim|brimmed|hood|scarf|lips?|smile|grin|mouth|nose|eyes|eyebrows|hair|beard|moustache|braids?|scars?|hands?|fingers|sword|blade|knife|axe|spear|bow|hammer|ring|key|chain|gold|silver|line|voice))'
const BUILD: Rule[] = [
  [new RegExp(`(?:huge|hulking|enormous|massive|towering|gigantic)${NOT_BUILD}|giant of a|ox of a|bear of a|mountain of a`), 'huge'],
  [new RegExp(`(?:obese|corpulent|rotund|fat|bloated|grossly overweight|overweight|great-bellied|huge-bellied|vast-bellied)${NOT_BUILD}|as wide as (?:he|she) is tall`), 'obese'],
  [new RegExp(`(?:stout|portly|plump|tubby|chubby|podgy|pudgy|paunchy|pot-bellied|round-bellied|big-bellied|heavy-set|heavyset|thickset|thick-set|stocky|squat|matronly|well-fed|well-padded|dumpy)${NOT_BUILD}|double chin|paunch|pot belly`), 'stout'],
  [new RegExp(`(?:big|broad|burly|muscular|muscled|well-muscled|brawny|beefy|strapping|athletic|powerful|powerfully built|well-built|strongly built|solidly built|broad-shouldered|wide-shouldered|square-shouldered|square-built|broad-backed|broad-chested|barrel-chested|deep-chested|thick-necked|bull-necked|thick-armed|strong-armed)${NOT_BUILD}|broad as a barrel`), 'built'],
  [new RegExp(`(?:lanky|thin|wiry|gaunt|slender|slight|slim|skinny|rangy|lean|willowy|bony|scrawny|spindly|reedy|gangly|gangling|emaciated|half-starved|starved|underfed|petite|rail-thin|stick-thin|waifish|haggard|slightly built)${NOT_BUILD}`), 'skinny']
]

/** Colour words for clothes, hair and skin. */
const COLOUR_WORDS: Record<string, string> = {
  ...NAMED_COLORS,
  scarlet: '#a8322b',
  maroon: '#5a1a1e',
  rust: '#8a4a22',
  ochre: '#b0843a',
  saffron: '#d8a030',
  buff: '#c8b088',
  dun: '#8a7a5a',
  drab: '#7a6e52',
  undyed: '#b8a888',
  homespun: '#a8987a',
  oatmeal: '#c8b898',
  cream: '#e0d4b4',
  ivory: '#e8e0cc',
  charcoal: '#34322e',
  sable: '#24201c',
  tarred: '#24201c',
  tar: '#24201c',
  sooty: '#2c2824',
  'salt-white': '#e8e4d8',
  silver: '#b8bcc2',
  ash: '#9a968c',
  'salt-paled': '#d6cfbd',
  faded: '#8a8474',
  dusty: '#8a7e66',
  sodden: '#5a5040',
  emerald: '#2a6a3a',
  forest: '#2e4a2a',
  sky: '#6a9ac8',
  indigo: '#2a2a5a',
  plum: '#5a2a4a',
  mustard: '#b8922a',
  russet: '#8a4a2a',
  walnut: '#5a3a22',
  dark: '#2a2622',
  pale: '#d8d0bc'
}
const COLOUR_RE = Object.keys(COLOUR_WORDS)
  .sort((a, b) => b.length - a.length)
  .map((k) => k.replace(/[-]/g, '[- ]?'))
  .join('|')

/** Garments by colour slot. */
const SLOT_OF: Rule[] = [
  [/coat|coated|robes?|habits?|cassocks?|dress|gowns?|smocks?|tunics?|jerkin|doublet|oilskins?|tabard|kirtle|clothes|vest|waistcoat|jacket|livery|uniform|leathers|sea-coat/, 'armour'],
  [/cloaks?|capes?|mantles?|hoods?|cowls?|shawls?/, 'cloak'],
  [/hats?|caps?|bonnets?|kerchiefs?|head ?scarf|berets?|turbans?|tricorn(e?s?)|bandann?as?|helms?|helmets?/, 'hat']
]

const HAIR_COLOUR: [RegExp, string][] = [
  [/\b(grey|gray|grizzled|iron|iron-grey|steel-grey|salt-and-pepper|pepper-and-salt)\b/, '#8a8680'],
  [/\b(white|snow-white|silver|silvered)\b/, '#dcd8d0'],
  [/\b(red|ginger|copper|carrot|auburn|rust)\b/, '#8a3e1e'],
  [/\b(blond|blonde|fair|flaxen|yellow|straw|golden|sandy|pale)\b/, '#c8a868'],
  [/\b(black|raven|jet|dark)\b/, '#181412'],
  [/\b(brown|chestnut|mousy|mousey|nut-brown)\b/, '#56381f']
]

const SKIN: [RegExp, string][] = [
  [/\b(black-skinned|dark-skinned|ebony|deep brown skin|dark brown skin)\b/, '#4a2e1e'],
  [/\b(brown-skinned|brown as a (walnut|nut|berry)|olive-skinned|bronzed|tanned|sun-browned|swarthy)\b/, '#9a6a44'],
  [/\b(ruddy|red-faced|wind-?burned|wind-?burnt|sunburnt|sunburned|weathered)\b/, '#d08a6a'],
  [/\b(pale(?![- ](hair|haired|blond|eyes?))|pallid|pasty|white-faced|ashen|milk-white)\b/, '#f0d8c4']
]

/** Things people mention that no person sprite part draws (reported to the GM, never guessed). */
const NOT_DRAWN: [RegExp, string][] = [
  [/eye-?patch|patch over (one|his|her) eye/, 'eyepatch'],
  [/scars?|scarred/, 'scars'],
  [/tattoo(s|ed)?|ink(ed)? marks/, 'tattoos'],
  [/candlesticks?/, 'candlesticks'],
  [/goggles/, 'goggles'],
  [/gorgets?/, 'gorget'],
  [/pipes?/, 'pipe'],
  [/bottles?|flasks?|wineskins?/, 'bottle'],
  [/satchels?|haversacks?|pouch(es)?/, 'satchel'],
  [/chests?|strongbox(es)?|coffers?/, 'chest'],
  [/litters?|stretchers?/, 'litter'],
  [/\bfans?\b/, 'fan'],
  [/spectacles|eyeglasses|monocles?/, 'spectacles'],
  [/limps?|crutch(es)?/, 'limp or crutch'],
  [/tabards?/, 'tabard'],
  [/sashe?s?/, 'sash'],
  [/amulets?|pendants?|holy symbols?|necklaces?|chains? of office/, 'amulet'],
  [/rings? in (his|her) (beard|ears?|nose)|earrings?|nose-?rings?/, 'rings'],
  [/masks?|masked/, 'mask'],
  [/veils?|veiled/, 'veil'],
  [/crowned|(wearing|wears) (a |the |his |her |their )crown/, 'crown'],
  [/bandages?|bandaged/, 'bandages'],
  [/shells?|bird skulls?|bones? tied/, 'charms'],
  [/ropes?|cables?|chains?/, 'rope or chain']
]

/** A whole-words matcher (word starts and ends, hyphens count as part of a word). */
const words = (re: RegExp): RegExp => new RegExp(`(?<![\\w-])(?:${re.source})(?![\\w])`, 'g')

interface Hit {
  at: number
  end: number
  id: string
  text: string
}

/** Every hit of a rule list in the text, longest-first so a shorter name never eats part of a longer one. */
function hits(text: string, rules: Rule[], taken: boolean[]): Hit[] {
  const out: Hit[] = []
  for (const [re, id] of rules) {
    const g = words(re)
    let m: RegExpExecArray | null
    while ((m = g.exec(text))) {
      const at = m.index
      const end = at + m[0].length
      if (!m[0].length) {
        g.lastIndex++
        continue
      }
      if (taken.slice(at, end).some(Boolean)) continue
      for (let i = at; i < end; i++) taken[i] = true
      out.push({ at, end, id, text: m[0] })
    }
  }
  return out.sort((a, b) => a.at - b.at)
}

const first = (text: string, rules: Rule[]): Hit | undefined => hits(text, rules, new Array(text.length).fill(false))[0]

/** Words that say the thing is NOT on them right now ("no shield", "hood thrown back", "without a helm"). */
function negated(text: string, h: Hit): boolean {
  const before = text.slice(Math.max(0, h.at - 14), h.at)
  const after = text.slice(h.end, h.end + 16)
  return /\b(no|without|not|lost|dropped|discarded|minus)\s+(a\s+|an\s+|his\s+|her\s+|the\s+)?$/.test(before) || /^\s*(thrown back|pushed back|down|off|back|lowered)\b/.test(after)
}

/**
 * Reads a description. Only what the words plainly say is set; everything else stays as the sprite
 * rules would have it.
 */
export function readLook(raw: string | undefined): LookReading {
  const out: LookReading = { options: {}, colors: {}, held: [], notDrawn: [] }
  if (!raw) return out
  const text = ` ${raw.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ')} `
  const taken = new Array(text.length).fill(false)

  // Phrases that use weapon words for something else
  for (const re of [/sword-?weight/, /(over|off|in|at|from) the bow|bow (of|to) the (boat|ship|barge|brig|skiff)/, /hooked nose/, /crossed swords? (badge|emblem|device)/, /(shield|sword|axe|hammer|spear)-?(shaped|like)/, /staff (of|officer|sergeant)/, /(club|mace|bow)-?(foot|legged|fingered)/, /bowed|bowing|bows (low|his|her)/, /(under|beneath|below|behind|follows?|serves?|served) (a|the|his|her|their|its) ([a-z'-]+ )?(banner|standard)s?/]) {
    const g = words(re)
    let m: RegExpExecArray | null
    while ((m = g.exec(text))) for (let i = m.index; i < m.index + m[0].length; i++) taken[i] = true
  }
  if (/leather apron|apron/.test(text)) out.options.apron = true

  // what is in their hands
  const held = hits(text, HELD, taken).filter((h) => !negated(text, h))
  const twoOf = held.length ? /\b(two|twin|pair of|a brace of|matched)\s+$/.test(text.slice(Math.max(0, held[0].at - 12), held[0].at)) : false
  // what is plainly in the hand comes first, then weapons, then tools, then goods they are moving about;
  // something stowed (in the belt, on the back) only after all of those
  const rank = (h: Hit): number => {
    const after = text.slice(h.end, h.end + 28)
    const before = text.slice(Math.max(0, h.at - 24), h.at)
    if (/^\s*(in (his|her|their|one|both|each) (hands?|fists?)|raised|levell?ed|braced|drawn|ready|at the ready|in hand)\b/.test(after) || /\b(holds?|holding|gripping|grips|clutching|clutches|brandishing|brandishes|wielding|wields|swinging|swings|winding|levelling|aiming|raises|raising)\s+(a\s+|an\s+|his\s+|her\s+|the\s+|its\s+)?([a-z-]+\s+){0,2}$/.test(before)) return 0
    const stowed = /^\s*(in (his|her|their) belt|through (his|her|their) belt|at (his|her|their) (hip|side|belt)|on (his|her|their) (back|belt|hip)|slung|across (his|her|their) back|over (his|her|their) (back|shoulder)|by (his|her|their) (boot|feet|side)|stuffed|tucked|sheathed|in a sheath|scabbarded)/.test(after)
    const kind = GOODS.has(h.id) ? 3 : WEAPONS.has(h.id) ? 1 : 2
    return kind + (stowed ? 3 : 0)
  }
  const ids = [...new Set([...held].sort((a, b) => rank(a) - rank(b) || a.at - b.at).map((h) => h.id))]
  if (/sword-?weight/.test(text) && !ids.length) ids.push('longsword')
  out.held = ids
  if (ids.length) {
    out.options.weapon = ids[0]
    const left = twoOf && LEFT_HAND.has(ids[0]) ? ids[0] : ids.slice(1).find((w) => LEFT_HAND.has(w))
    // "a greatsword in one hand", "one-handed maul": a two-handed weapon held in the right hand alone
    const oneHanded = canOneHand(ids[0]) && /\b(one-?handed|single-?handed|in one hand|in a single hand|with one hand|one-?handing)\b/.test(text)
    if (oneHanded) out.options.oneHanded = true
    if ((ONE_HAND.has(ids[0]) || oneHanded) && left) out.options.offhand = left
    else out.options.offhand = 'none'
  }
  const shield = hits(text, SHIELDS, taken).find((h) => !negated(text, h))
  if (shield) {
    out.options.shield = shield.id
    if (out.options.offhand && out.options.offhand !== 'none') out.options.offhand = 'none'
  } else if (ids.length) out.options.shield = 'none'

  // what they wear
  // armour worn under a coat still shows: metal or leather beats cloth
  const bodies = hits(text, BODY, taken)
  const body = bodies.find((b) => ARMOUR.has(b.id)) ?? bodies[0]
  if (body) out.options.armour = body.id
  if (/\brags\b|ragged|tattered/.test(text)) out.options.cloak = 'torn'
  const cloak = /(?<![\w-])(fur(-lined|-trimmed)? cloaks?|fur-collared|fur collar)/.exec(text) ? 'fur' : /(?<![\w-])(torn|ragged|tattered) (cloak|cape)/.test(text) ? 'torn' : /(?<![\w-])(cloaks?|capes?)(?![\w])/.test(text) ? 'plain' : undefined
  if (cloak) out.options.cloak = cloak
  const wrap = /(?<![\w-])(shawls?)/.test(text) ? 'shawl' : /(?<![\w-])(scarf|scarves|muffler)(?![\w])/.test(text) && !/head ?scarf/.test(text) ? 'scarf' : /(?<![\w-])(fur wrap|furs over (his|her) shoulders)/.test(text) ? 'fur-wrap' : /(?<![\w-])(blanket (round|over|about))/.test(text) ? 'blanket' : /(?<![\w-])(rain ?cape|short cape|mantle)(?![\w])/.test(text) ? 'mantle' : undefined
  if (wrap) out.options.wrap = wrap

  // head and hair
  const head = hits(text, HEAD, taken).find((h) => !negated(text, h))
  if (head) out.options.helm = head.id
  else if (/bare-?headed|hood (thrown|pushed) back/.test(text)) out.options.helm = 'none'
  const hair = first(text, HAIR)
  if (hair) {
    out.options.hair = hair.id
    if (hair.id === 'bald' && !head) out.options.helm = 'none'
  }
  if (/clean-?shaven|beardless|smooth-?cheeked|smooth-?faced/.test(text)) out.options.beard = 'none'
  else if (/(?<![\w-])(stubble|stubbled|short beard|trimmed beard|goatee|chin-?tuft|tuft on (his|her) chin|whiskers)(?![\w])/.test(text)) out.options.beard = 'short'
  else if (/(?<![\w-])(beards?|bearded)(?![\w])/.test(text)) out.options.beard = 'full'

  // build
  const build = hits(text, BUILD, taken)[0]
  if (build) out.options.build = build.id

  // bare skin instead of clothes
  if (!out.options.armour && /(?<![\w-])(bare-?chested|bare to the waist|shirtless|stripped to the waist|naked to the waist|bare torso)(?![\w-])/.test(text)) out.options.bare = 'chest'
  else if ((!out.options.armour || ['dress', 'sundress', 'clothes', 'shirt', 'vest'].includes(String(out.options.armour))) && /(?<![\w-])(sleeveless|bare-?armed|bare arms|bare-?shouldered|bare shoulders)(?![\w-])/.test(text)) out.options.bare = 'sleeveless'

  // man or woman: whichever the words say first
  const w = /(?<![\w-])(woman|women|lady|girl|female|wife|mother|daughter|sister|queen|priestess|she|her|hers|herself|matron|widow|crone|hag|maid|maiden|lass|goodwife|mistress|grandmother|granny|aunt|niece)(?![\w-])/.exec(text)
  const m = /(?<![\w-])(man|men|he|his|him|himself|boy|lad|youth|fellow|husband|father|son|brother|king|priest|sir|grandfather|uncle|nephew|gentleman|bloke)(?![\w-])/.exec(text)
  if (w && (!m || w.index < m.index)) out.sex = 'woman'
  else if (m) out.sex = 'man'
  if (out.sex === 'woman') out.options.beard = 'none'

  // colours: "a grey coat", "grey-coated", "in black", "a coat of red wool"
  const col = new RegExp(`(?<![\\w-])(${COLOUR_RE})(?:[- ](?:and[- ](?:${COLOUR_RE})[- ])?(?:[a-z]+[- ]){0,2}?)(${SLOT_OF.map(([re]) => re.source).join('|')})(?![\\w])`, 'g')
  let c: RegExpExecArray | null
  while ((c = col.exec(text))) {
    const colour = COLOUR_WORDS[c[1].replace(/ /g, '-')] ?? COLOUR_WORDS[c[1]]
    const slot = SLOT_OF.find(([re]) => words(re).test(c![2]))?.[1]
    // "a black-plumed helm" is about the plume
    if (/plume|crest|feather/.test(c[0])) continue
    if (colour && slot && !out.colors[slot]) out.colors[slot] = colour
  }
  const dressedIn = new RegExp(`(?<![\\w-])(?:in|all in|dressed in|wearing)\\s+(${COLOUR_RE})(?![\\w-])(?!\\s+(?:hair|eyes|skin|scales|feathers|fur))`).exec(text)
  if (dressedIn && !out.colors.armour) out.colors.armour = COLOUR_WORDS[dressedIn[1].replace(/ /g, '-')] ?? COLOUR_WORDS[dressedIn[1]]
  if (!out.colors.armour && /tarred/.test(text) && /(smock|coat|oilskin|sea-coat|jacket)/.test(text)) out.colors.armour = COLOUR_WORDS.tarred
  if (!out.colors.armour && /oilskin/.test(text)) out.colors.armour = '#7a6a34'
  if (out.colors.armour && out.options.helm === 'hood' && !out.colors.cloak && /oilskin hood/.test(text)) out.colors.cloak = out.colors.armour

  // hair and beard colour: "grey braid", "red-bearded", "hair gone the colour of iron filings"
  const hc = /(?<![\w-])([a-z-]+(?:[- ][a-z-]+)?)[- ](hair|haired|beard|bearded|braids?|plaits?|mane|stubble|stubbled|curls|locks|moustache|mustache|whiskers)(?![\w])/g
  let hm: RegExpExecArray | null
  while ((hm = hc.exec(text))) {
    const hit = HAIR_COLOUR.find(([re]) => re.test(hm![1]))
    if (hit) {
      out.colors.hair = hit[1]
      break
    }
  }
  if (!out.colors.hair) {
    const iron = /hair (gone |turned |the colou?r of )+([a-z -]{3,24})/.exec(text)
    const hit = iron && HAIR_COLOUR.find(([re]) => re.test(iron[2]))
    if (hit) out.colors.hair = hit[1]
  }
  if (!out.colors.hair && /(?<![\w-])(old|elderly|aged|ancient|grey-?haired|white-?haired|of (fifty|sixty|seventy|eighty)|about (fifty|sixty|seventy))(?![\w])/.test(text) && out.options.hair !== 'bald')
    out.colors.hair = '#a8a49c'

  for (const [re, hex] of SKIN)
    if (re.test(text)) {
      out.colors.skin = hex
      break
    }

  // a feather in the hat (or the hair), a crest or plume on a helm, and their colours
  const inHat = '(?:in|on|from|tucked in(?:to)?|stuck in(?:to)?|pinned to) (?:a |an |the |his |her |their |its )?(?:[a-z-]+ ){0,2}?(?:hats?|caps?|hoods?|helms?|helmets?|hair|turban|beret|bonnet|hatband|brim|band|bandana|crown|circlet|headband|braids?|brow)'
  const FEATHER = '((?:[a-z-]+[- ]){0,3}?)(feathers?|plumes?)'
  const fm = new RegExp(`(?<![\\w-])${FEATHER} ${inHat}(?![\\w-])`).exec(text) ?? new RegExp(`(?<![\\w-])(?:hats?|caps?|hood|turban|beret|bonnet|bandana|tricorne?|headband)(?:,? (?:with|bearing|sporting|and)) ${FEATHER}(?![\\w-])`).exec(text)
  const plumed = /(?<![\w-])(?:plumed|feathered) (?:hat|cap|bonnet|beret|turban|hood)/.test(text)
  const metalHelm = METAL_HELMS.includes(String(out.options.helm ?? '')) || out.options.helm === 'cap'
  if (fm && !(metalHelm && /plume/.test(fm[2]))) {
    const about = fm[1]
    const many = fm[2].endsWith('s')
    out.options.feather = /ostrich|curling|sweeping/.test(about) || /plume/.test(fm[2]) ? 'ostrich' : /peacock/.test(about) ? 'peacock' : /pheasant|long|tall/.test(about) ? 'long' : !many ? 'single' : /two|pair/.test(about) ? 'pair' : 'fan'
    const named = about.split(/[- ]/).filter((a) => COLOUR_WORDS[a]).pop()
    const colour = named ? COLOUR_WORDS[named] : /raven|crow/.test(about) ? '#24222a' : /peacock/.test(about) ? '#2a8a7a' : /goose/.test(about) ? '#e8e4d8' : /pheasant|eagle|hawk/.test(about) ? '#8a5a2a' : undefined
    if (colour) out.colors.feather = colour
  } else if (plumed) out.options.feather = 'ostrich'
  const CREST = '(?:horsehair |bristle |brush )?(crests?|crested|plumes?|plumed)'
  if (metalHelm || (!head && /(?<![\w-])(crested|plumed) helm/.test(text))) {
    const cm = new RegExp(`(?<![\\w-])(?:([a-z-]+)[- ])?(?:(transverse|crosswise|sideways|side-to-side)[- ])?${CREST}(?![\\w-])`).exec(text)
    if (cm && !fm) {
      out.options.crest = cm[2] || /(transverse|crosswise|sideways|side-to-side|side to side)/.test(text) ? 'crosswise' : /crest/.test(cm[3]) || /horsehair/.test(cm[0]) ? 'brush' : 'plume'
      const colour = COLOUR_WORDS[cm[1] ?? '']
      if (colour) out.colors.plume = colour
    }
  }

  for (const [re, what] of NOT_DRAWN) if (words(re).test(text) && !out.notDrawn.includes(what)) out.notDrawn.push(what)
  return out
}

/** Weapon ids read from a sheet's attack names ("Bale-hook", "Cutlass", "Heavy crossbow"), first one first. */
export function heldFromAttacks(names: string[]): string[] {
  const out: string[] = []
  for (const n of names) {
    const r = readLook(n)
    for (const id of r.held) if (!out.includes(id)) out.push(id)
  }
  return out
}

// ---------------------------------------------------------------- saying what a sprite shows

const SAY: Record<string, string> = {
  'half-plate': 'half plate', 'chain-shirt': 'mail shirt', 'winter-coat': 'winter coat', clothes: 'plain tunic', dress: 'dress',
  'visor-down': 'visored helm', 'visor-up': 'helm, visor up', open: 'helm', great: 'great helm', cap: 'steel cap', hat: 'felt hat',
  'straw-hat': 'straw hat', kerchief: 'headscarf', 'wool-cap': 'wool cap', 'flat-cap': 'flat cap', 'fur-hat': 'fur hat',
  'sun-hat': 'sun hat', 'linen-cap': 'linen cap', 'fur-hood': 'fur hood', 'walking-stick': 'cane', 'cargo-hook': 'bale-hook',
  'boat-hook': 'boat-hook', 'hunter-cap': 'hunter’s cap', 'wizard-hat': 'pointed hat', laurel: 'laurel wreath', cavalier: 'wide-brimmed hat',
  'legion-helm': 'legionary helmet', 'officer-helm': 'officer’s helmet', segmented: 'segmented armour', 'muscle-cuirass': 'muscle cuirass',
  'segmented-broad': 'broad-plated segmented armour', 'segmented-scaled': 'segmented armour with scale shoulders', 'segmented-leather': 'leather segmented armour', 'segmented-parade': 'parade segmented armour',
  'cuirass-field': 'plain muscle cuirass', 'cuirass-leather': 'leather cuirass', 'cuirass-eagle': 'eagle cuirass', 'cuirass-lion': 'lion cuirass', 'hand-crossbow': 'hand crossbow', 'pole-lantern': 'lantern on a pole'
}
const say = (v: unknown): string => SAY[String(v)] ?? String(v).replace(/-/g, ' ')

/** The nearest named colour to a hex, for the GM's note ("grey", "black"). */
function colourName(hex: string | undefined): string | undefined {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return undefined
  const rgb = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const [r, g, b] = rgb(hex)
  let best = ''
  let bd = Infinity
  for (const [k, v] of Object.entries(NAMED_COLORS)) {
    if (k === 'gray') continue
    const [r2, g2, b2] = rgb(v)
    const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2
    if (d < bd) {
      bd = d
      best = k
    }
  }
  return best
}

/** A person sprite in plain words: "woman, slim, grey coat, hood, crossbow". */
export function describePerson(options: Opts | undefined, colors: Record<string, string> | undefined, presetArmour?: string): string {
  const o = options ?? {}
  const bits: string[] = []
  const kind = o.ancestry && o.ancestry !== 'none' ? String(o.ancestry) : ''
  bits.push(o.beard && o.beard !== 'none' ? `bearded ${kind ? kind + ' ' : ''}man` : womanly(o) ? `${kind ? kind + ' ' : ''}woman` : kind || 'person')
  if (!openBuild(o.build)) bits.push(buildName(o.build))
  const armour = String(o.armour ?? 'mail')
  const ac = colourName(colors?.armour ?? presetArmour)
  if (o.bare === 'chest') bits.push('bare-chested')
  else bits.push(`${o.bare === 'sleeveless' ? 'sleeveless ' : ''}${ac && !['plate', 'mail', 'scale', 'half-plate', 'breastplate', 'splint', 'chain-shirt'].includes(armour) ? ac + ' ' : ''}${say(armour)}`)
  if (o.apron) bits.push('apron')
  const helm = String(o.helm ?? 'none')
  bits.push(helm === 'none' ? (o.hair === 'bald' ? 'bald' : `bare head (${say(o.hair ?? 'short')} hair)`) : say(helm))
  if (o.feather && o.feather !== 'none') bits.push(`${colourName(colors?.feather) ?? ''} feather${o.feather === 'single' || o.feather === 'ostrich' ? '' : 's'}`.trim())
  if (o.crest && o.crest !== 'none' && (METAL_HELMS.includes(helm) || helm === 'cap')) bits.push(o.crest === 'crosswise' ? 'crest side to side' : o.crest === 'brush' ? 'horsehair crest' : say(o.crest))
  const weapon = String(o.weapon ?? 'longsword')
  bits.push(weapon === 'none' ? 'empty hands' : say(weapon) + (o.oneHanded && canOneHand(weapon) ? ' in one hand' : ''))
  if (o.offhand && o.offhand !== 'none') bits.push(`${say(o.offhand)} in the left hand`)
  if (o.shield && o.shield !== 'none') bits.push(`${say(o.shield)} shield`)
  if (o.cloak && o.cloak !== 'none') bits.push(o.cloak === 'plain' ? 'cloak' : `${say(o.cloak)} cloak`)
  if (o.wrap && o.wrap !== 'none') bits.push(say(o.wrap))
  return bits.join(', ')
}

/** Weapons that look alike enough on a token not to call them a mismatch. */
const ALIKE: string[][] = [
  ['longsword', 'shortsword', 'scimitar', 'bastard-sword', 'rapier', 'katana', 'gladius', 'spatha'],
  ['dagger', 'pugio'],
  ['battleaxe', 'handaxe', 'dwarven-waraxe', 'woodaxe'],
  ['club', 'mace', 'morningstar', 'warhammer', 'hammer'],
  ['spear', 'trident', 'javelin', 'boat-hook', 'pilum'],
  ['banner', 'eagle-standard'],
  ['glaive', 'halberd', 'ranseur', 'partisan'],
  ['bow', 'longbow'],
  ['staff', 'bo-staff', 'walking-stick', 'crook', 'vine-staff'],
  ['lantern', 'pole-lantern', 'torch']
]
export const alike = (a: string, b: string): boolean => a === b || ALIKE.some((g) => g.includes(a) && g.includes(b))

const METAL = ['plate', 'half-plate', 'breastplate', 'mail', 'chain-shirt', 'scale', 'splint', 'brigandine', 'lamellar', 'o-yoroi', ...LEGION_ARMOUR]
const CLOTH = ['clothes', 'shirt', 'vest', 'smock', 'coat', 'winter-coat', 'robe', 'dress', 'sundress', 'padded', 'toga']

/**
 * Where a person sprite differs from what its description says, in plain words (empty: it fits).
 * Only plain contradictions count: a different kind of weapon, metal armour on someone the words put
 * in a coat, a hood the words leave off, a beard on a woman.
 */
export function lookMismatches(options: Opts | undefined, reading: LookReading): string[] {
  const o = options ?? {}
  const r = reading.options
  const out: string[] = []
  const weapon = String(o.weapon ?? 'longsword')
  if (r.weapon) {
    const carried = [weapon, String(o.offhand ?? 'none')]
    if (!carried.some((w) => alike(w, String(r.weapon)))) out.push(`the description says ${say(r.weapon)}, the sprite holds ${weapon === 'none' ? 'nothing' : say(weapon)}`)
  }
  if (r.shield && r.shield !== 'none' && (!o.shield || o.shield === 'none')) out.push('the description gives a shield, the sprite has none')
  if (r.armour) {
    const a = String(o.armour ?? 'mail')
    const want = String(r.armour)
    if ((METAL.includes(want) && CLOTH.includes(a)) || (CLOTH.includes(want) && METAL.includes(a)) || (['robe', 'dress', 'sundress'].includes(want) !== ['robe', 'dress', 'sundress'].includes(a) && CLOTH.includes(want) && CLOTH.includes(a) && want !== 'padded'))
      out.push(`the description says ${say(want)}, the sprite wears ${say(a)}`)
  }
  if (r.helm && r.helm !== 'none' && (!o.helm || o.helm === 'none')) out.push(`the description gives a ${say(r.helm)}, the sprite is bare-headed`)
  if (r.helm === 'none' && o.helm && !['none'].includes(String(o.helm)) && !/hat|cap|kerchief|bonnet|tricorne|cavalier|beret|bandana|laurel|circlet|crown/.test(String(o.helm))) out.push(`the description has a bare head, the sprite wears a ${say(o.helm)}`)
  if (r.hair === 'bald' && o.hair && o.hair !== 'bald' && (!o.helm || o.helm === 'none')) out.push('the description says bald, the sprite has hair')
  if (reading.sex === 'woman' && o.beard && o.beard !== 'none') out.push('the description says a woman, the sprite has a beard')
  if (reading.sex === 'woman' && o.figure === 'man') out.push('the description says a woman, the sprite has a man’s body')
  if (reading.sex === 'man' && womanly(o)) out.push('the description says a man, the sprite has a woman’s body')
  // only builds nobody would take for each other: a thin man drawn big, a fat one drawn thin or muscled
  if (r.build && !openBuild(o.build)) {
    const [says, is] = [String(r.build), buildName(o.build)]
    if ((says === 'skinny' && is !== 'average' && is !== 'skinny') || (says !== 'skinny' && is === 'skinny') || (says === 'obese' && is !== 'obese' && is !== 'stout') || (is === 'obese' && says !== 'obese' && says !== 'stout')) out.push(`the description says ${says}, the sprite is ${is}`)
  }
  return out
}
