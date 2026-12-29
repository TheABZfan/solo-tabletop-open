/**
 * Which animal a name or a description means ("Speckled Hen 2", "Biscuit": "a scruffy black dog"): its kind, coat and
 * options, the coats a herd or flock is mixed from, and how big it stands. The drawings are in animals.ts.
 */

import type { Opts } from './kit'
import { ANIMAL_DEFAULT_PRESET, animalDefaults, type AnimalKind } from './animals'

export interface AnimalLook {
  preset?: string
  options?: Opts
}

type Rule = [RegExp, AnimalKind, string?, Opts?]

/** Whole words only (plurals allowed): not the bear in Bugbear, the wolf in Wolfgang or the lion in Lionel. The first that fits wins. */
const RULES: Rule[] = [
  [/(?:stag|rhinoceros|bull) beetle/, 'beetle'],
  [/hell ?hound|shadow mastiff/, 'dog', 'black', { glow: true }],
  [/winter wolf|winter wolves/, 'wolf', 'white'],
  [/warg|worg/, 'wolf', 'black', { dire: true }],
  [/wolf|wolves|jackal|coyote|hyena|hyaenodon/, 'wolf'],
  [/sheep ?dog|shepherd'?s dog|herding dog|collie|cattle dog/, 'sheepdog'],
  [/terrier|lap ?dog|ratter|corgi|spaniel|pug|small dog|little dog|pupp(?:y|ies)|pup/, 'terrier'],
  [/mastiff|(?:blood|wolf|deer|fox|grey)?hound|(?:guard|war|hunting|street|stray|sled|farm|watch)? ?dog|mongrel|mutt|cur|bitch/, 'dog'],
  [/(?:giant )?panda(?: bear)?/, 'panda'],
  [/polar bear/, 'bear', 'white'],
  [/black bear/, 'bear', 'black'],
  [/bear/, 'bear'],
  [/hedgehog|porcupine/, 'hedgehog'],
  [/wild boar|boar|wild (?:pig|hog)|warthog|daeodon/, 'boar'],
  [/pig|piglet|hog|sow|swine/, 'pig'],
  [/tiger/, 'cat', 'tawny', { markings: 'stripes' }],
  [/leopard|jaguar|cheetah/, 'cat', 'tawny', { markings: 'spots' }],
  [/panther/, 'cat', 'black'],
  [/sea ?lion|walrus(?:es)?|harbou?r seal|seal pup|seal/, 'seal'],
  [/lioness(?:es)?/, 'cat', 'tawny'],
  [/lion/, 'cat', 'tawny', { mane: true }],
  [/(?:wild|great|hunting|mountain|jungle|big) ?cat|lynx(?:es)?|bobcat|cougar|puma|smilodon|sabre|saber/, 'cat'],
  [/calico(?: cat)?/, 'house-cat', 'calico', { markings: 'patches' }],
  [/(?:house|ship'?s|barn|alley|stray|tabby)? ?cat|kitten|kitty|tomcat|mouser|tabby|tabbies/, 'house-cat'],
  [/moose/, 'deer', 'brown', { horns: 'antlers' }],
  [/elk|stag|reindeer|caribou/, 'deer', undefined, { horns: 'antlers' }],
  [/fawn/, 'deer', undefined, { markings: 'dots' }],
  [/doe|roe ?deer|hind/, 'deer'],
  [/deer/, 'deer', undefined, { horns: 'antlers' }],
  [/antelope|gazelle|chamois|ibex(?:es)?/, 'goat', 'sandy'],
  [/goat|billy ?goat|nanny ?goat/, 'goat'],
  [/ram|bighorn(?: sheep)?/, 'sheep', undefined, { horns: 'curled' }],
  [/sheep|ewe|wether|lamb/, 'sheep'],
  [/aurochs(?:es)?|bison|buffalo(?:es)?|yak/, 'cow', 'brown', { horns: 'horns' }],
  [/calf|calves/, 'cow', undefined, { horns: 'none' }],
  [/cow|bull|ox|oxen|cattle|heifer|bullock|steer/, 'cow'],
  [/warhorse|destrier/, 'horse', 'bay', { saddle: true }],
  [/nightmare/, 'horse', 'black', { glow: true }],
  [/unicorn/, 'horse', 'white', { horns: 'unicorn' }],
  [/pegas(?:us|i)/, 'horse', 'white', { wings: true }],
  [/mule|hinn(?:y|ies)/, 'donkey', 'mule'],
  [/donkey|jackass(?:es)?|burro/, 'donkey'],
  [/camel|dromedar(?:y|ies)|llama|alpaca/, 'camel'],
  [/zebra/, 'horse', 'zebra', { markings: 'stripes' }],
  [/riding horse|horse|pon(?:y|ies)|mare|stallion|gelding|foal|palfrey|courser/, 'horse'],
  [/giraffe|okapi/, 'giraffe'],
  [/kangaroo|wallab(?:y|ies)/, 'kangaroo'],
  [/lemur/, 'lemur'],
  [/sloth/, 'sloth'],
  [/anteater|ant ?eater|aardvark/, 'anteater'],
  [/armadillo|pangolin/, 'armadillo'],
  [/mole/, 'mole'],
  [/meerkat/, 'weasel', 'sandy'],
  [/raccoon|racoon/, 'raccoon'],
  [/skunk|polecat/, 'skunk'],
  [/beaver|marmot|groundhog|capybara|muskrat/, 'beaver'],
  [/badger|wolverine/, 'badger'],
  [/weasel|stoat|ferret|otter|mink|marten|mongoose/, 'weasel'],
  [/frog|toad/, 'frog'],
  [/squirrel|chipmunk/, 'squirrel'],
  [/rabbit|bunn(?:y|ies)|hare/, 'rabbit'],
  [/rat|mouse|mice|opossum|shrew|vole|dormouse|dormice/, 'rat'],
  [/bat/, 'bat'],
  [/fox(?:es)?|vixen/, 'fox'],
  // ---- birds on the ground, then those on the wing
  [/duckling/, 'duck', 'speckled'],
  [/duck|mallard/, 'duck'],
  [/goose|geese|gander|gosling/, 'goose'],
  [/swan|cygnet/, 'swan'],
  [/rooster|cockerel|gamecock|fighting cock/, 'rooster'],
  [/hen|chicken|pullet|partridge|pheasant|quail|grouse|peahen|guinea ?fowl/, 'hen'],
  [/chick/, 'songbird', 'farm-white'],
  [/turkey/, 'turkey'],
  [/peacock|peafowl/, 'peacock'],
  [/dove/, 'pigeon', 'farm-white'],
  [/pigeon/, 'pigeon'],
  [/sea ?gull|gull/, 'pigeon', 'gull'],
  [/robin/, 'songbird', 'robin'],
  [/sparrow|songbird|finch(?:es)?|wren|starling|thrush(?:es)?|lark|nightingale|canar(?:y|ies)/, 'songbird'],
  [/emu|cassowar(?:y|ies)|rhea/, 'ostrich', 'emu'],
  [/axe ?beak/, 'ostrich', 'axe-beak'],
  [/ostrich(?:es)?/, 'ostrich'],
  [/stork/, 'heron', 'stork'],
  [/flamingo(?:es)?/, 'heron', 'flamingo'],
  [/crane/, 'heron', 'crane'],
  [/egret/, 'heron', 'stork'],
  [/heron|ibis(?:es)?/, 'heron'],
  [/pelican/, 'pelican'],
  [/penguin|puffin/, 'penguin'],
  [/cockatoo/, 'parrot', 'cockatoo'],
  [/parakeet|budgerigar|green parrot/, 'parrot', 'green-parrot'],
  [/parrot|macaw/, 'parrot'],
  [/raven|crow|jackdaw|magpie/, 'bird', 'black'],
  [/vulture/, 'bird', 'sable'],
  [/owl/, 'bird', 'tawny'],
  [/hawk|eagle|falcon|kestrel|buzzard|blood ?hawk|roc|shrike|bird/, 'bird'],
  [/cobra|desert (?:snake|viper)|rattle ?snake|rattler/, 'snake', 'tawny'],
  [/constrictor|python|anaconda/, 'snake', 'brown'],
  [/(?:sea|icicle) (?:snake|serpent)/, 'snake', 'grey'],
  [/snake|serpent|viper|adder/, 'snake'],
  [/newt|axolotl/, 'crocodile', 'newt'],
  [/butterfl(?:y|ies)/, 'butterfly'],
  [/moth/, 'moth'],
  [/firefl(?:y|ies)|glow-?worm|fire beetle/, 'firefly'],
  [/locust|grasshopper|cricket|katydid/, 'locust'],
  [/sting ?ray|manta(?: ?ray)?|(?:eagle|electric|giant|sea) ray/, 'ray'],
  [/star ?fish|sea star/, 'starfish'],
  [/(?:giant )?clam|(?:giant )?oyster/, 'clam'],
  [/gecko|monitor lizard|chameleon/, 'crocodile', 'dun'],
  [/crocodile|alligator|lizard|gator|megalania|deinosuchus|iguana|komodo dragon/, 'crocodile'],
  [/beetle|insect|tick/, 'beetle']
]
const whole = (re: RegExp): RegExp => new RegExp(`(?<![\\w'’-])(?:${re.source})(?:e?s)?(?![\\w-])`)
const WHOLE = RULES.map(([re, ...rest]) => [whole(re), ...rest] as Rule)

/** Animals that are surnames too ("Marta Fox", "Goodwife Lamb"): only with nothing but describing words beside them. */
const SURNAMES = /^(?:fox|lamb|swan|hind|hare|sow|cur|pug|pup|steer|doe|mare|gull|seal|chick|crane|heron|stork|mole|parrot)(?:e?s)?$/
/** Animals that are people's names ("Robin", "Wren"): only for a creature known to be a beast, or with a colour ("White Dove"). */
const FIRST_NAMES = /^(?:robin|wren|finch|lark|sparrow|starling|dove|kitty|martin|cricket|rhea)(?:e?s)?$/

const COLOUR = 'black|white|grey|gray|brown|red|ginger|orange|golden|yellow|tan|tawny|sandy|cream|fawn|chestnut|bay|dun|palomino|roan|buckskin|dappled?|spotted|speckled|patched|patchy|pied|piebald|pinto|skewbald|brindled?|striped|tabby|mottled|silver|snowy|dark|pale|russet'
const COLOURED = new RegExp(`\\b(?:${COLOUR})\\b`)
const PLAIN = new RegExp(
  `^(?:a|an|the|one|some|and|${COLOUR}|wild|feral|stray|tame|pet|old|young|baby|little|small|big|large|huge|giant|dire|fat|plump|skinny|thin|scrawny|scruffy|shaggy|woolly|fluffy|lame|sick|wounded|injured|hurt|dead|dying|rabid|mad|angry|hungry|frightened|scared|nervous|sleeping|sleepy|farm|farmyard|barn|barnyard|domestic|forest|wood|woodland|mountain|snow|arctic|winter|river|marsh|sea|pack|draft|draught|plough|riding|hunting|racing|dairy|milk|prize|flock|herd|of|undead|zombie|skeletal|skeleton|spectral|ghostly|fiendish|celestial|lost|escaped|friendly|great)$`
)

/** What the animal is, and where its word stands; null when the words name none (or a person who shares the word). */
function find(text: string, beast: boolean): { rule: Rule; word: string; at: number } | null {
  for (const rule of WHOLE) {
    const m = rule[0].exec(text)
    if (!m) continue
    const word = m[0].trim()
    if (!beast && FIRST_NAMES.test(word) && !(COLOURED.test(text) && text.split(/[^a-z]+/).every((w) => !w || w === word || PLAIN.test(w)))) continue
    if (!beast && SURNAMES.test(word) && !(text.slice(0, m.index) + text.slice(m.index + m[0].length)).split(/[^a-z]+/).every((w) => !w || PLAIN.test(w))) continue
    return { rule, word, at: m.index + m[0].length }
  }
  return null
}

/** Coats by the first colour word that suits the kind; fowl have palettes of their own. */
const FOWL_COATS: Partial<Record<AnimalKind, [RegExp, string][]>> = {
  duck: [[/white|snowy|cream/, 'farm-white'], [/brown|speckled|mottled|tan/, 'speckled'], [/black|dark/, 'black-hen']],
  goose: [[/white|snowy/, 'farm-white'], [/grey|gray|brown|wild/, 'greylag']],
  swan: [[/black/, 'black-hen']],
  hen: [[/white|snowy|cream/, 'farm-white'], [/black|dark/, 'black-hen'], [/brown|speckled|mottled|tan|golden|yellow/, 'speckled'], [/red|russet|ginger/, 'red-hen']],
  rooster: [[/white/, 'farm-white'], [/black|dark/, 'black-hen']],
  pigeon: [[/white|snowy/, 'farm-white']],
  ostrich: [], heron: [[/white/, 'stork'], [/pink/, 'flamingo']], pelican: [], penguin: [],
  parrot: [[/green/, 'green-parrot'], [/white/, 'cockatoo']],
  butterfly: [[/blue|purple/, 'blue-butterfly'], [/white|yellow/, 'white-butterfly']],
  moth: [[/white|pale/, 'white-butterfly']],
  firefly: [], locust: [], ray: [], starfish: [], clam: [],
  songbird: [[/yellow|white/, 'farm-white'], [/black/, 'black-hen']]
}
const FUR: [RegExp, string][] = [
  [/chestnut/, 'chestnut'], [/\bbay\b/, 'bay'], [/palomino|golden/, 'palomino'], [/buckskin/, 'buckskin'], [/roan/, 'roan'], [/\bdun\b/, 'dun'],
  [/ginger|orange/, 'ginger'], [/white|snowy/, 'white'], [/black/, 'black'], [/silver|gr[ae]y/, 'grey'], [/tawny|sandy|\btan\b|yellow|cream/, 'sandy'], [/brown/, 'brown'], [/\bred\b|russet/, 'ginger']
]
const FARM_FUR: Partial<Record<AnimalKind, [RegExp, string][]>> = {
  sheep: [[/black|brown|dark/, 'dark-fleece'], [/white|snowy/, 'white-fleece']],
  cow: [[/black and white|white and black/, 'holstein'], [/fawn|cream|tan|golden/, 'fawn'], [/\bred\b/, 'red-cow']],
  horse: [[/\bred\b/, 'chestnut']],
  fox: [[/\bred\b/, 'red'], [/arctic|snow/, 'white']],
  squirrel: [[/\bred\b/, 'red']],
  deer: [[/\bred\b/, 'russet']],
  'house-cat': [[/striped|tabby/, 'tabby']],
  goat: [[/white|snowy/, 'white-fleece']],
  sheepdog: [[/black and white/, 'collie']]
}

function coat(kind: AnimalKind, words: string): AnimalLook {
  const fowl = FOWL_COATS[kind]
  const preset = [...(fowl ?? [...(FARM_FUR[kind] ?? []), ...(NO_FUR.has(kind) ? [] : FUR)])].find(([re]) => re.test(words))?.[1]
  const o: Opts = {}
  if (fowl) {
    if (/speckled|spotted|mottled/.test(words)) o.markings = 'spots'
  } else if (kind === 'horse') {
    const m = /dappled?/.test(words) ? 'dapple' : /piebald/.test(words) ? 'piebald' : /pinto|skewbald|patched|pied/.test(words) ? 'pinto' : /spotted/.test(words) ? 'appaloosa' : undefined
    if (m) o.markings = m
  } else if (['cow', 'pig', 'goat', 'dog', 'terrier', 'house-cat'].includes(kind)) {
    if (/spotted|patch|pied|piebald|black and white|brown and white|white and (black|brown)/.test(words)) o.markings = 'patches'
    else if (kind === 'house-cat' && (/striped|tabby|brindle/.test(words) || preset === 'ginger')) o.markings = 'stripes'
  }
  return { ...(preset ? { preset } : {}), options: o }
}
/** Hides that colour words don't recolour. */
const NO_FUR = new Set<AnimalKind>(['raccoon', 'skunk', 'hedgehog', 'badger', 'turkey', 'peacock', 'crocodile', 'beetle', 'bird', 'giraffe', 'panda', 'lemur', 'anteater'])

/**
 * Which animal (and preset/options) a beast's name suggests. beast: it is known to be one, so a name that people bear
 * too ("Robin", "Fox") is the animal.
 */
export function suggestAnimal(name: string, beast = false): AnimalLook | null {
  const n = name.toLowerCase()
  const hit = find(n, beast)
  if (!hit) return null
  const [, kind, preset, options] = hit.rule
  const own = preset ? { options: {} } : coat(kind, n)
  const look: Opts = { kind, ...(options ?? {}), ...own.options }
  if (/\bdire\b/.test(n)) look.dire = true
  if (/\bpack (?:mule|horse|pony|donkey|ox|camel|animal)/.test(n)) look.pack = true
  const bones = /\bskelet(?:on|al)\b/.test(n)
  return { preset: bones ? 'white' : preset ?? own.preset ?? ANIMAL_DEFAULT_PRESET[kind], options: look }
}

/**
 * The animal that a description is of, when it opens by saying so ("a scruffy black dog with one ear"). A person with
 * an animal ("a farmer with a dog", "a fox-faced man") is none.
 */
export function describedAnimal(look: string | undefined): AnimalLook | null {
  const lead = /^\W*((?:a|an|the|this|his|her|their|player's)\s[^,.;:(]*)/i.exec(look ?? '')?.[1]?.toLowerCase()
  if (!lead) return null
  const hit = find(lead, true)
  if (!hit) return null
  const before = lead.slice(0, hit.at)
  if (before.split(/\s+/).length > 7 || /\b(?:with|who|in|of|on|by|like|as|at|and an?|man|men|woman|women|boy|girl|lad|lass|child|person|elf|dwarf|human|halfling|gnome|orc|\w+er|\w+herd)\b/.test(before.replace(/\bof (?:a|an|the)\b/, 'of'))) return null
  // the animal's word must end the phrase: not "a wolf pelt", "a bear of a man", "a goat herder"
  if (!/^\s*(?:$|with|that|which|named|called|wearing|from|on|asleep|sleeping|curled|sitting|lying|standing|missing|and)/.test(lead.slice(hit.at))) return null
  return suggestAnimal(before, true)
}

/** Every name a template of ordinary animals suits (after the big monsters). */
export const ANIMAL_MATCH = { test: (name: string): boolean => find(name.toLowerCase(), false) !== null }

/** The coats a herd or flock is mixed from: the first is the usual one. */
const HERD: Partial<Record<AnimalKind, [string, string?][]>> = {
  cow: [['red-cow'], ['holstein', 'patches'], ['fawn'], ['black'], ['red-cow', 'patches'], ['dun']],
  sheep: [['fleece'], ['white-fleece'], ['fleece'], ['dark-fleece'], ['white-fleece'], ['fleece']],
  goat: [['white-fleece'], ['brown'], ['black'], ['white-fleece', 'patches'], ['sandy'], ['grey']],
  pig: [['pink'], ['pink', 'patches'], ['pink'], ['sandy', 'patches'], ['black'], ['pink']],
  donkey: [['donkey'], ['brown'], ['donkey'], ['grey'], ['mule'], ['dun']],
  dog: [['brown'], ['black'], ['tawny'], ['white-fleece', 'patches'], ['grey'], ['chestnut']],
  sheepdog: [['collie'], ['red-cow'], ['collie'], ['grey'], ['sandy'], ['black']],
  terrier: [['sandy'], ['white-fleece', 'patches'], ['black'], ['ginger'], ['white-fleece'], ['grey']],
  'house-cat': [['tabby', 'stripes'], ['ginger', 'stripes'], ['black'], ['calico', 'patches'], ['grey'], ['white']],
  horse: [['bay'], ['chestnut', 'blaze'], ['black'], ['dun'], ['grey', 'dapple'], ['palomino', 'socks']],
  rabbit: [['hare'], ['grey'], ['white'], ['hare'], ['black'], ['sandy']],
  duck: [['mallard'], ['speckled'], ['mallard'], ['speckled'], ['farm-white'], ['speckled']],
  goose: [['farm-white'], ['greylag'], ['farm-white'], ['farm-white'], ['greylag'], ['farm-white']],
  hen: [['red-hen'], ['farm-white', 'spots'], ['black-hen'], ['speckled', 'spots'], ['red-hen'], ['farm-white']],
  rooster: [['cockerel'], ['black-hen'], ['farm-white']],
  pigeon: [['pigeon'], ['pigeon', 'stripes'], ['farm-white'], ['pigeon']],
  parrot: [['macaw'], ['green-parrot'], ['cockatoo']],
  butterfly: [['monarch'], ['blue-butterfly'], ['white-butterfly']],
  songbird: [['sparrow'], ['robin'], ['sparrow'], ['speckled']]
}

/** The nth of a herd in its own coat (always the same one), unless its words (name, description) say which it wears. */
export function herdCoat(a: AnimalLook, n: number | undefined, words = ''): AnimalLook {
  const kind = String(a.options?.kind) as AnimalKind
  const herd = HERD[kind]
  const { kind: _, ...rest } = a.options ?? {}
  if (!n || !herd || COLOURED.test(words.toLowerCase()) || a.preset !== ANIMAL_DEFAULT_PRESET[kind] || Object.keys(rest).some((k) => k === 'markings' || k === 'glow')) return a
  const [preset, markings] = herd[(n - 1) % herd.length]
  return { preset, options: { ...a.options, ...(markings ? { markings } : animalDefaults({ kind }).markings ? { markings: 'none' } : {}) } }
}

type Size = 'tiny' | 'small' | 'medium' | 'large' | 'huge'
const SIZE: Partial<Record<AnimalKind, Size>> = {
  'house-cat': 'tiny', rat: 'tiny', bat: 'tiny', weasel: 'tiny', frog: 'tiny', rabbit: 'tiny', squirrel: 'tiny', raccoon: 'tiny', skunk: 'tiny', hedgehog: 'tiny',
  duck: 'tiny', hen: 'tiny', rooster: 'tiny', pigeon: 'tiny', songbird: 'tiny', bird: 'tiny', badger: 'tiny',
  goose: 'small', swan: 'small', turkey: 'small', peacock: 'small', terrier: 'small', fox: 'small', beaver: 'small', lemur: 'tiny', armadillo: 'tiny', mole: 'tiny', sloth: 'small', heron: 'small', pelican: 'small', penguin: 'small', parrot: 'tiny',
  butterfly: 'tiny', moth: 'tiny', firefly: 'tiny', locust: 'tiny', starfish: 'tiny', clam: 'small', giraffe: 'huge', ostrich: 'large', cow: 'large', horse: 'large', camel: 'large'
}

/** How big an ordinary animal stands, when the GM gives no size; undefined for one the name calls giant, dire or a monster. */
export function animalSize(name: string, look: AnimalLook): Size | undefined {
  const n = name.toLowerCase()
  if (look.options?.glow || /\b(?:giant|dire|huge|great|swarm|flock|herd|roc|axe ?beak)\b/.test(n)) return undefined
  if (/\b(?:calf|calves|foals?|pon(?:y|ies)|llamas?|alpacas?)\b/.test(n)) return 'medium'
  if (/\b(?:lambs?|piglets?|kids?|pups?|pupp(?:y|ies)|fawns?|cygnets?)\b/.test(n)) return 'small'
  if (/\b(?:newts?|axolotls?|meerkats?)\b/.test(n)) return 'tiny'
  if (/\bemus?\b/.test(n)) return 'medium'
  if (/\b(?:goslings?)\b/.test(n)) return 'tiny'
  if (/\b(?:elks?|moose)\b/.test(n)) return 'large'
  return SIZE[String(look.options?.kind) as AnimalKind]
}
