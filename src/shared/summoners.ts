import { aspectBar, eidolonPoints, type EidolonContext } from './eidolon'
import type { EidolonRecord } from './eidolonRules'
import { CR_XP, type Rng } from './encounters'

/**
 * Other Summoners of the world (house rule "otherSummoners"): rare people, each bound to an eidolon nobody else has.
 * The draw rolls the person, the pact and the eidolon; what a campaign has had stays in gm-secrets/summoners.json, so
 * no look comes twice and no form with the same bond until every pair has been met. No Node, no DOM.
 */

/** Sessions that must pass after a Summoner before the app brings another, and the chance per draw after that. */
export const SUMMONER_PACE: Record<string, { gap: number; chance: number }> = {
  rare: { gap: 8, chance: 1 / 8 },
  very: { gap: 16, chance: 1 / 12 }
}
/** Without session digests to count, this many days at the table stand in for the gap. */
export const GAP_DAYS = 60

export const SUMMONER_ROLES = ['traveller', 'patron', 'rival', 'foe'] as const
export type SummonerRole = (typeof SUMMONER_ROLES)[number]

export interface EidolonLook {
  id: string
  form: string
  text: string
  /** The words that make it what it is: an eidolon already in play with one of them rules this look out. */
  kin: string[]
  /** Aspects that suit it, best first; the app takes what its points and level allow. */
  aspects: string[]
}

const L = (form: string, id: string, text: string, kin: string, aspects: string): EidolonLook => ({ id, form, text, kin: kin.split(' '), aspects: aspects.split(' ') })

export const EIDOLON_LOOKS: EidolonLook[] = [
  L('bestial', 'tow-otter', 'an otter the size of a pony, always wet, with a towing collar worn smooth into its neck', 'otter', 'powerful-build amphibious sturdy sure-footed forceful-blows'),
  L('bestial', 'chimney-badger', 'a soot-black badger as big as a calf; warm to the touch, and embers show between its claws', 'badger', 'illumination sturdy natural-armour burrower rending-strikes'),
  L('bestial', 'plough-ox', 'an ox of packed earth and roots that sprouts whatever was last sown near it', 'ox bull', 'powerful-build sturdy anchored trampling-charge forceful-blows'),
  L('bestial', 'patchwork-hound', 'a big hound stitched together from old blankets, with two buttons that see perfectly well', 'dog hound', 'bloodhound keen-senses sturdy pack-hunter pounce'),
  L('bestial', 'glass-stag', 'a stag of cloudy green bottle glass that rings faintly when it walks', 'stag deer elk', 'swift sure-footed natural-armour ferocious-pursuit rending-strikes'),
  L('bestial', 'barrel-boar', 'a boar with a barrel for a body, iron hoops and all, that sloshes when it charges', 'boar pig', 'powerful-build natural-armour sturdy trampling-charge'),
  L('bestial', 'salt-goat', 'a shaggy goat crusted with salt, sweet-tempered, which will eat rope, boots and evidence', 'goat ram', 'sure-footed climber sturdy anchored forceful-blows'),
  L('bestial', 'moth-cat', 'a cat as long as a man is tall, furred like a moth, that leaves dust on everything it sleeps on', 'cat moth lynx', 'compact-form climber keen-senses pounce veil-of-shadows'),
  L('bestial', 'river-bear', 'a bear of smooth river stones that clicks and grinds when it turns its head', 'bear', 'powerful-build natural-armour sturdy defensive-stance forceful-blows'),
  L('bestial', 'thorn-hare', 'a hare the size of a wolf, its coat all bramble, with berries behind the ears in autumn', 'hare rabbit bramble', 'swift keen-senses predatory-instinct pounce rending-strikes'),
  L('bestial', 'bell-ram', 'a slate-grey horse with a cracked bell where its heart should be; it tolls before bad weather', 'horse mare bell', 'swift powerful-build sturdy vigilant-mind trampling-charge'),
  L('bestial', 'paper-wolf', 'a wolf folded from old letters; read closely, its flank is one long apology', 'wolf paper letters', 'bloodhound swift predatory-instinct pack-hunter blink-step'),
  L('serpentine', 'rope-eel', 'an eel as thick as a mast, made of tarred rope, that ties itself in knots when worried', 'eel rope', 'amphibious climber sturdy crushing-coils elastic-limbs'),
  L('serpentine', 'kiln-snake', 'a snake of cracked glazed tiles with kiln-light glowing in the cracks', 'snake tile kiln', 'illumination natural-armour sturdy shed-skin rending-strikes'),
  L('serpentine', 'river-ribbon', 'a long ribbon of standing water with minnows living in it', 'water minnows', 'amphibious amorphous-body quick-reflexes shed-skin crushing-coils'),
  L('serpentine', 'spine-worm', 'a chain of old white vertebrae with no skull, which writes in the dust when it wants something', 'bone vertebrae skeleton', 'sturdy climber alien-anatomy crushing-coils dread-aspect'),
  L('serpentine', 'willow-adder', 'a green willow branch that grew eyes; it buds in spring and sulks in winter', 'willow branch adder', 'compact-form climber keen-senses venomous crushing-coils'),
  L('serpentine', 'brass-centipede', 'a brass centipede as long as a cart, with a small oil can it carries for itself', 'centipede brass', 'climber natural-armour sure-footed additional-limbs venomous'),
  L('serpentine', 'scarf-weasel', 'a weasel that never seems to end, red as a wool scarf and usually worn as one', 'weasel ferret scarf', 'compact-form swift keen-senses quick-reflexes predatory-instinct'),
  L('serpentine', 'mine-newt', 'a blind white newt, twice a man\'s length, that hums to feel the walls', 'newt salamander', 'amphibious climber perfect-recall tremorsense crushing-coils'),
  L('serpentine', 'eel-lantern', 'a deep-sea thing, mostly mouth, with a lantern on a stalk that it is very proud of', 'lantern angler', 'illumination amphibious sturdy venomous dread-aspect'),
  L('serpentine', 'root-dragon', 'a small wingless dragon of ginger root, knobbly and bad-tempered, that smells wonderful', 'dragon ginger root', 'natural-armour climber sturdy burrower crushing-coils'),
  L('winged', 'mill-heron', 'a heron whose wings are windmill sails, creaking and slow until it dives', 'heron windmill', 'keen-senses eagle-eye sturdy diving-strike wind-buffet'),
  L('winged', 'kite-ray', 'a ray, broad as a bedsheet, painted like a child\'s kite, string and all', 'ray kite', 'swift amphibious quick-reflexes diving-strike wind-buffet'),
  L('winged', 'lamp-moth', 'a moth with stained-glass wings that throws colours on the ground at noon', 'moth glass', 'illumination keen-senses compact-form quick-reflexes wind-buffet'),
  L('winged', 'ash-crow', 'a crow the size of a goose made of ash; it falls apart when it laughs and has to gather itself', 'crow raven ash', 'mimicry keen-senses eagle-eye veil-of-shadows diving-strike'),
  L('winged', 'bat-umbrella', 'a bat like a great black umbrella, which it also is, in the rain', 'bat umbrella', 'keen-senses compact-form quick-reflexes blindsight diving-strike'),
  L('winged', 'hen-saint', 'an enormous speckled hen, calm as a saint, that has never once lost a fight', 'hen chicken', 'sturdy guardians-vigil unblinking-watch diving-strike forceful-blows'),
  L('winged', 'needle-wasp', 'a wasp with knitting needles for legs and a wool-striped body, forever mending things', 'wasp bee needles', 'empathic-bond natural-armour predatory-instinct venomous diving-strike'),
  L('winged', 'snow-owl', 'an owl that is only snowfall in the shape of an owl; it leaves a dusting on the shoulder', 'owl snow', 'keen-senses unblinking-watch eagle-eye diving-strike silent-sentinel'),
  L('winged', 'fish-gull', 'a flying carp with fins like silk banners that swims through air as if it were a slow river', 'carp fish', 'amphibious swift sturdy quick-reflexes wind-buffet'),
  L('winged', 'weathercock', 'an iron weathercock that came down off its roof; it still turns to face the wind', 'weathercock rooster iron', 'natural-armour cartographer sturdy diving-strike wind-buffet'),
  L('aberrant', 'coat-of-hands', 'a long empty coat with far too many sleeves, and a careful hand in every one', 'coat sleeves hands', 'grasping-limbs guiding-presence sturdy additional-limbs elastic-limbs'),
  L('aberrant', 'well-shape', 'a column of dark, like looking down a well; pebbles dropped in it come back days later', 'well dark', 'vigilant-mind alien-anatomy sturdy veil-of-shadows spatial-distortion'),
  L('aberrant', 'mushroom-choir', 'a walking cluster of pale mushrooms that hums in harmony and disagrees with itself', 'mushroom fungus', 'empathic-bond sturdy alien-anatomy thought-sense venomous'),
  L('aberrant', 'clock-spider', 'a crab-legged thing of clock parts whose ticking slows when somebody lies near it', 'clock crab spider', 'climber natural-armour quick-reflexes additional-limbs rending-strikes'),
  L('aberrant', 'soap-thing', 'a wobbling mass like soap film, full of colours, showing rooms that are somewhere else', 'soap bubble', 'mimicry vigilant-mind alien-anatomy thought-sense amorphous-body'),
  L('aberrant', 'candle-mass', 'a slumped heap of candle wax with a dozen wicks; it lights one more when it is frightened', 'candle wax', 'illumination sturdy anchored additional-limbs dread-aspect'),
  L('aberrant', 'net-of-eyes', 'a fishing net that walks on its corners, with a mild blue eye at every knot', 'net eyes', 'keen-senses grasping-limbs unblinking-watch elastic-limbs disturbing-visage'),
  L('aberrant', 'loom-beast', 'a loom that got up one night, weaving a grey cloth of whatever it saw that day', 'loom cloth', 'perfect-recall grasping-limbs sturdy additional-limbs elastic-limbs'),
  L('aberrant', 'barnacle-lump', 'a harbour stone thick with barnacles, which open and speak one word each', 'barnacle stone', 'amphibious natural-armour anchored sturdy thought-sense'),
  L('aberrant', 'jar-of-weather', 'a drifting knot of small weather, rain on one side and sun on the other', 'cloud storm weather', 'illumination vigilant-mind quick-reflexes amorphous-body thought-sense'),
  L('humanoid', 'straw-man', 'a scarecrow in a good hat, polite to everybody but birds', 'scarecrow straw', 'guardians-vigil sturdy unblinking-watch shield-bash rending-strikes'),
  L('humanoid', 'dough-woman', 'a broad woman of risen dough, floured to the elbows, who bakes a little when she is angry', 'dough bread', 'powerful-build natural-armour sturdy anchored forceful-blows'),
  L('humanoid', 'driftwood-boy', 'a boy of driftwood who has not aged in thirty years and collects spoons', 'driftwood wood', 'compact-form amphibious climber quick-reflexes predatory-instinct'),
  L('humanoid', 'puppet-duellist', 'a life-size puppet in a duellist\'s coat, its strings going up to nothing', 'puppet marionette', 'sure-footed quick-reflexes versatile-strikes shield-bash rending-strikes'),
  L('humanoid', 'veiled-bride', 'a tall veiled figure in grave-lace who dances very well and never lifts the veil', 'bride veil lace', 'vigilant-mind sturdy quick-reflexes veil-of-shadows dread-aspect'),
  L('humanoid', 'moss-giant', 'a stooped mossy fellow, eight feet tall, with a wren\'s nest in their beard that they will not disturb', 'moss giant', 'powerful-build sturdy natural-armour shield-bash forceful-blows'),
  L('humanoid', 'mirror-twin', 'the summoner\'s own double, left-handed, who smiles a moment too late', 'double twin mirror', 'mimicry vigilant-mind quick-reflexes predatory-instinct blink-step'),
  L('humanoid', 'copper-diver', 'a diver in a copper helmet with green sea behind the glass and no face', 'diver helmet copper', 'amphibious natural-armour sturdy anchored forceful-blows'),
  L('humanoid', 'fox-faced-aunt', 'a small old woman with a fox\'s face and a walking stick who is rude about the cooking', 'fox', 'bloodhound keen-senses swift predatory-instinct blink-step'),
  L('humanoid', 'shadow-porter', 'a porter made of shadow, always carrying a trunk nobody has seen inside', 'shadow trunk', 'powerful-build sturdy vigilant-mind veil-of-shadows blink-step')
]

export const EIDOLON_BONDS = ['bond-of-the-bulwark', 'bond-of-the-talon', 'bond-of-the-ward', 'bond-of-the-snare', 'bond-of-the-courser'] as const

/** Ordinary lives. Anybody can be bound; almost nobody is. */
const TRADES = [
  'keeps a ferry', 'bakes for three villages', 'digs wells', 'mends roofs', 'gathers herbs and sells them badly', 'runs a small inn with one good room', 'was a soldier and is now a gravedigger',
  'keeps bees', 'burns charcoal in the woods', 'works a river lock', 'teaches village children their letters', 'tunes and repairs instruments', 'carries post between hill farms', 'is a midwife',
  'fishes at night', 'cuts peat', 'is a travelling tooth-puller', 'breeds geese', 'keeps a lighthouse or a beacon', 'cooks for a mule train', 'quarries stone', 'plays in a small troupe', 'grows pears', 'hauls salvage',
  'makes ropes', 'is a retired thief with a respectable shop', 'nurses the dying', 'guides people over a pass', 'is somebody\'s spare heir', 'blows glass'
]
const FIGHTERS = [
  'hunts bounties, only the ones who hurt children', 'leads a small free company that would follow the eidolon anywhere', 'robs tax wagons', 'hires out as a bodyguard', 'enforces debts for a moneylender', 'fights in pits for a purse',
  'was a knight until the pact came out', 'steals relics to order', 'runs a smuggling route', 'hunts other summoners and believes it is a mercy', 'guards a place nobody has asked about in years', 'serves a lord who shows the eidolon off at dinner'
]
const TEMPERS = [
  'shy, and talks to the eidolon more than to people', 'cheerful to the point of being tiring', 'blunt and tired', 'proud, and quick to hear an insult', 'gentle and very stubborn', 'funny, mostly to hide the worry', 'formal, as if reading from a book',
  'nosy', 'patient with animals and nobody else', 'reckless, because the eidolon has always caught them so far', 'kind, and bad with money', 'suspicious of anyone who asks about the pact', 'lonely, and pretends not to be', 'a liar about small things and honest about big ones'
]
const AGES = ['about nineteen', 'in their twenties', 'in their thirties', 'in their forties', 'in their fifties', 'past sixty', 'very old']
const PACTS = [
  'it came the night a sibling drowned, and has never said whether that is why', 'it was a childhood friend nobody else could see, until one day everybody could', 'the pact was meant for somebody else, who ran', 'it was inherited, with the house and the debts',
  'they were dying in the snow and something lay down beside them', 'they answered a voice in an empty building, out of politeness', 'they asked for help with the harvest and meant it as a joke', 'it was a dare at a shrine', 'they traded a memory for it and cannot say which',
  'they woke up bound after a fever', 'they made it, piece by piece, for years, and then it opened its eyes', 'it says they were always bound and only noticed late', 'they stole the pact from a teacher', 'it followed them home from a battlefield'
]
const BETWEEN = [
  'they bicker like an old couple', 'the eidolon is the braver one', 'the eidolon is the clever one, and both know it', 'they hardly need words', 'the summoner is a little afraid of it', 'the eidolon wants something it has not said yet', 'they share every meal, though it cannot eat',
  'the summoner is ashamed of it and it knows', 'it treats the summoner like a slow child', 'they have not spoken since a quarrel, and still work together perfectly', 'it is jealous of friends', 'they finish each other\'s jokes'
]
const WANTS = [
  'to be left alone by people who want to see it', 'to find another summoner, just once, and ask questions', 'money for a very ordinary reason', 'to know what happens to the eidolon when they die', 'to pay back a favour that has grown too big', 'to end the pact without killing either of them',
  'to get home before a certain date', 'to prove a dead teacher wrong', 'to hide what the eidolon did', 'to protect a place that doesn\'t want them there', 'to be famous, a little', 'to win back somebody who left because of it'
]

export interface SummonerRecord {
  id: string
  at: string
  /** The session it was drawn in, when the campaign counts them. */
  session: number | null
  look: string
  form: string
  bond: string
  level: number
  role: SummonerRole
  /** The person and the pact, as rolled. */
  person: string
  aspects: string[]
  /** The names the GM gave them. */
  name?: string
  eidolon?: string
  /** Drawn because the story called for it. */
  why?: string
  /** The Summoner whose eidolon it shares on purpose. */
  sameAs?: string
  /** When the party met them; until then they wait for their moment. */
  met?: { at: string; session: number | null }
}

export interface SummonersFile {
  v: 1
  summoners: SummonerRecord[]
}
export const emptySummoners = (): SummonersFile => ({ v: 1, summoners: [] })

/** An eidolon already in play (a sheet): its form and bond, and everything written about it. */
export interface KnownEidolon {
  form: string
  bond?: string
  text: string
}

const one = <T>(xs: readonly T[], rng: Rng): T => xs[Math.min(xs.length - 1, Math.floor(rng() * xs.length))]
const pair = (form: string, bond: string | undefined): string => `${form}/${bond ?? ''}`

/** Rivals and foes live by the pact; the others have ordinary lives. */
const fights = (r: SummonerRole): boolean => r === 'rival' || r === 'foe'

/** A Summoner drawn for the same kind of part and not met yet. */
export const waiting = (f: SummonersFile, role: SummonerRole): SummonerRecord | undefined => f.summoners.find((s) => !s.met && fights(s.role) === fights(role))

/** Has enough time passed since the last Summoner (met, or drawn if never met) for the app to bring one? */
export function gapPassed(f: SummonersFile, pace: string, session: number | null, now: number): boolean {
  const { gap } = SUMMONER_PACE[pace] ?? SUMMONER_PACE.rare
  return f.summoners.every((s) => {
    const last = s.met ?? s
    if (session !== null && last.session !== null) return session - last.session >= gap
    return now - Date.parse(last.at) >= GAP_DAYS * 24 * 3600 * 1000
  })
}

export const comesNow = (f: SummonersFile, pace: string, session: number | null, now: number, rng: Rng): boolean =>
  gapPassed(f, pace, session, now) && rng() < (SUMMONER_PACE[pace] ?? SUMMONER_PACE.rare).chance

/** A look nobody has, with a bond that makes the form and bond a new pair while there are any left. */
export function drawEidolon(f: SummonersFile, known: KnownEidolon[], forms: readonly string[], bonds: readonly string[], rng: Rng): { look: EidolonLook; bond: string } | null {
  const used = new Set(f.summoners.map((s) => s.look))
  const inPlay = known.map((k) => k.text.toLowerCase())
  const taken = (l: EidolonLook): boolean => used.has(l.id) || inPlay.some((t) => l.kin.some((w) => new RegExp(`\\b${w}s?\\b`).test(t)))
  const pairs = new Set([...f.summoners.map((s) => pair(s.form, s.bond)), ...known.map((k) => pair(k.form, k.bond))])
  const count = (form: string): number => f.summoners.filter((s) => s.form === form).length + known.filter((k) => k.form === form).length
  const free = EIDOLON_LOOKS.filter((l) => forms.includes(l.form) && !taken(l))
  if (!free.length || !bonds.length) return null
  // The form met least so far comes first, so two in a row don't feel alike.
  const least = Math.min(...free.map((l) => count(l.form)))
  const look = one(free.filter((l) => count(l.form) === least), rng)
  const fresh = bonds.filter((b) => !pairs.has(pair(look.form, b)))
  return { look, bond: one(fresh.length ? fresh : bonds, rng) }
}

/** Ordinary people have small pacts; rivals and foes are a match for the party. */
export function summonerLevel(role: SummonerRole, partyLevel: number, rng: Rng): number {
  const l = fights(role) ? partyLevel + Math.floor(rng() * 3) - 1 : Math.min(partyLevel + 1, 1 + Math.floor(rng() * 5))
  return Math.min(20, Math.max(1, l))
}

export const summonerCha = (level: number): number => (level >= 12 ? 20 : level >= 8 ? 18 : level >= 4 ? 16 : 14)

export function drawPerson(role: SummonerRole, rng: Rng): string {
  const does = one(fights(role) ? FIGHTERS : TRADES, rng)
  return `${one(AGES, rng)}; ${does}; ${one(TEMPERS, rng)}. The pact: ${one(PACTS, rng)}. The two of them: ${one(BETWEEN, rng)}. Wants: ${one(WANTS, rng)}`
}

/** What a Summoner and their eidolon are worth together: about a creature of a little over half their level. */
export function pairWorth(level: number): { cr: string; xp: number } {
  const n = Math.round(level * 0.55 - 0.1)
  const cr = n < 1 ? '1/2' : String(n)
  return { cr, xp: CR_XP[cr] ?? 0 }
}

/** The look's aspects that its level and points allow, best first; one that can be taken again soaks up what is left. */
export function pickAspects(look: EidolonLook, rec: EidolonRecord, ctx: EidolonContext): EidolonRecord['aspects'] {
  const out: EidolonRecord = { ...rec, aspects: [] }
  const tryAdd = (id: string): void => {
    const a = ctx.rules.aspects.find((x) => x.id === id)
    if (!a || a.choose) return
    const had = out.aspects.find((x) => x.id === id)
    if (had ? had.rank >= (a.ranks ?? 1) : aspectBar(a, out, ctx) !== null) return
    const aspects = had ? out.aspects.map((x) => (x === had ? { ...x, rank: x.rank + 1 } : x)) : [...out.aspects, { id, rank: 1 }]
    const p = eidolonPoints({ ...out, aspects }, ctx)
    if (p.regular.used <= p.regular.have) out.aspects = aspects
  }
  for (const id of look.aspects) tryAdd(id)
  for (const id of [...look.aspects, 'sturdy', 'natural-armour']) tryAdd(id)
  return out.aspects
}
