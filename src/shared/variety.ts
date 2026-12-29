/**
 * Variety: what the party has fought, what the enemy's plan was, and what kind of jobs the world offered, so the GM
 * keeps meeting the whole bestiary, new tactics and new kinds of quests instead of the same few. Pure logic (no files):
 * src/main/variety.ts keeps the ledger in the campaign's encounters/history.json, next to the encounter draw's history.
 */
import type { Rng } from './encounters'

// ------------------------------------------------------------------------------------------ kinds of foe

export const FOE_KINDS = [
  'people',
  'beast',
  'monster',
  'undead',
  'fiend',
  'planar',
  'aberration',
  'fey',
  'dragon',
  'elemental',
  'construct',
  'plant',
  'ooze',
  'giant',
  'spirit'
] as const
export type FoeKind = (typeof FOE_KINDS)[number]

/** Plain words for each kind, for the GM's notes. */
export const KIND_WORDS: Record<FoeKind, string> = {
  people: 'people (humanoids)',
  beast: 'beasts and animals',
  monster: 'monsters',
  undead: 'undead',
  fiend: 'fiends',
  planar: 'celestials and other planar beings',
  aberration: 'aberrations',
  fey: 'fey',
  dragon: 'dragons and drakes',
  elemental: 'elementals',
  construct: 'constructs',
  plant: 'plants and fungi',
  ooze: 'oozes',
  giant: 'giants, ogres and trolls',
  spirit: 'spirits'
}

/** A creature type (5e type, 2e trait, or a token's kind word) as a broad kind of foe. */
export function kindOfType(type: string | undefined): FoeKind | null {
  const s = (type ?? '').toLowerCase().trim()
  if (!s) return null
  const table: [RegExp, FoeKind][] = [
    [/undead|skeleton|zombie|ghost|ghoul|vampire|wight|wraith|lich|mummy/, 'undead'],
    [/construct|golem|clockwork|automaton|animated/, 'construct'],
    [/fiend|demon|devil|daemon|qlippoth|div\b|sahkil|velstrac|asura/, 'fiend'],
    [/celestial|angel|archon|azata|agathion|monitor|aeon|psychopomp|protean|aesir|astral/, 'planar'],
    [/dragon|drake|wyvern|wyrm|linnorm/, 'dragon'],
    [/giant|ogre|troll|oni|titan|cyclops/, 'giant'],
    [/elemental|genie/, 'elemental'],
    [/aberration/, 'aberration'],
    [/\bfey\b|fey|sprite|nymph|hag/, 'fey'],
    [/ooze|slime|jelly|pudding/, 'ooze'],
    [/plant|fungus|leshy|myconid|shambling/, 'plant'],
    [/spirit|shadow|phantom/, 'spirit'],
    [/humanoid|people|person|human|folk/, 'people'],
    [/beast|animal|vermin|swarm/, 'beast'],
    [/monstrosity|monster|magical beast/, 'monster']
  ]
  return table.find(([re]) => re.test(s))?.[1] ?? null
}

/** The draw's type words (5e types and the 2e mapping) as kinds. Beast = animals, Monstrosity = monsters. */
export function kindOfDrawType(type: string): FoeKind {
  switch (type) {
    case 'Humanoid':
      return 'people'
    case 'Beast':
      return 'beast'
    case 'Monstrosity':
      return 'monster'
    case 'Celestial':
    case 'Monitor':
      return 'planar'
    default:
      return kindOfType(type) ?? 'monster'
  }
}

// ------------------------------------------------------------------------------------------ the ledger

export interface FightRecord {
  at: string
  kinds: FoeKind[]
  names: string[]
  /** The enemy plan the GM drew for it (from draw_encounter or enemy_plan), if any. */
  plan?: string
}

export interface PlanRecord {
  at: string
  id: string
  name: string
  /** Who it was drawn for ("ogre raiders"). */
  for?: string
  used?: boolean
}

export interface QuestRecord {
  at: string
  job: string
  opposition: string
  title: string
}

export interface QuestSeed {
  job: Job
  opposition: Opposition
  twist: string
  patron: string
  /** Library creatures that could be the opposition (the app picks them for the party's level). */
  foes?: string[]
}

export interface VarietyLedger {
  fights: FightRecord[]
  plans: PlanRecord[]
  quests: QuestRecord[]
  /** The last draw_quest answer, so the GM can choose one by number. */
  questDraft?: { at: string; seeds: { job: string; opposition: string; title: string }[] }
}

export const emptyLedger = (): VarietyLedger => ({ fights: [], plans: [], quests: [] })

/** How many recent fights the report looks at. */
export const LEDGER_WINDOW = 10

/** Share of recent fights against plain people above which the GM is told to vary. */
export const PEOPLE_LIMIT = 0.5

function counts<T extends string>(lists: T[][]): Map<T, number> {
  const m = new Map<T, number>()
  for (const l of lists) for (const k of new Set(l)) m.set(k, (m.get(k) ?? 0) + 1)
  return m
}

/** A fight is "people only" when every foe in it was a humanoid. */
const peopleOnly = (f: FightRecord): boolean => f.kinds.length > 0 && f.kinds.every((k) => k === 'people')

/**
 * The one-line nudge after a fight starts, or '' when the mix is fine. It speaks only when the last fights lean
 * on one kind: mostly plain people, or the same kind three fights running.
 */
export function varietyNudge(l: VarietyLedger): string {
  const recent = l.fights.slice(-LEDGER_WINDOW)
  if (recent.length < 3) return ''
  const people = recent.filter(peopleOnly).length
  const bits: string[] = []
  if (recent.length >= 4 && people / recent.length > PEOPLE_LIMIT)
    bits.push(
      `${people} of the last ${recent.length} fights were against people only. Make the next prepared fight something else ` +
        '(a beast, a monster, undead, a construct, a hazard), and give villains non-human help: draw_encounter purpose "guards" with serves.'
    )
  const last3 = recent.slice(-3)
  const same = FOE_KINDS.find((k) => k !== 'people' && last3.every((f) => f.kinds.length && f.kinds.every((x) => x === k)))
  if (same) bits.push(`The last three fights were all ${KIND_WORDS[same]}; vary the next one.`)
  const plans = recent.map((f) => f.plan).filter(Boolean)
  if (recent.length >= 4 && plans.length < recent.length / 2)
    bits.push('Most recent fights had no enemy plan: draw one with enemy_plan before the next prepared fight.')
  return bits.length ? `Variety: ${bits.join(' ')}` : ''
}

/** The full report for the variety tool: kinds fought, kinds never met lately, plans and quests. */
export function varietyReport(l: VarietyLedger): string {
  const recent = l.fights.slice(-LEDGER_WINDOW)
  const lines: string[] = []
  if (!recent.length) lines.push('No fights recorded yet (the app records each fight when initiative starts).')
  else {
    const c = counts(recent.map((f) => f.kinds))
    const mix = [...c.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${KIND_WORDS[k]} ${n}`)
    lines.push(`Last ${recent.length} fights: ${mix.join(', ')} (a fight with two kinds counts for both).`)
    lines.push(`People only: ${recent.filter(peopleOnly).length} of ${recent.length}. Aim for at most about half, and at least one fight in three against something that is not a person.`)
    const never = FOE_KINDS.filter((k) => !c.has(k) && k !== 'ooze' && k !== 'spirit')
    if (never.length) lines.push(`Not met in these fights: ${never.map((k) => KIND_WORDS[k]).join(', ')}.`)
    lines.push(`Fights in order (oldest first): ${recent.map((f) => `${f.names.slice(0, 3).join(' + ') || '?'}${f.plan ? ` [${f.plan}]` : ''}`).join('; ')}.`)
  }
  const plans = l.plans.slice(-6)
  if (plans.length) lines.push(`Recent enemy plans: ${plans.map((p) => p.name).join(', ')}. They cool down for ${PLAN_COOL_DOWN} draws.`)
  const quests = l.quests.slice(-6)
  if (quests.length) lines.push(`Recent jobs: ${quests.map((q) => `${q.title} (${JOBS.find((j) => j.id === q.job)?.name ?? q.job}, ${OPPOSITION.find((o) => o.id === q.opposition)?.name ?? q.opposition})`).join('; ')}.`)
  const nudge = varietyNudge(l)
  if (nudge) lines.push(nudge)
  return lines.join('\n')
}

// ------------------------------------------------------------------------------------------ enemy plans

export type Mind = 'clever' | 'cunning' | 'mindless'

export interface Tactic {
  id: string
  name: string
  /** What the enemy does, for the GM's fight notes. */
  text: string
  /** Which minds can carry it out. */
  minds: Mind[]
  /** Needs several foes. */
  group?: boolean
  /** Fits one big foe. */
  solo?: boolean
}

/**
 * The plans an enemy can bring. clever = thinks and prepares (people, fiends, dragons, giants...);
 * cunning = an animal's or monster's instincts; mindless = undead husks, constructs, oozes.
 */
export const TACTICS: Tactic[] = [
  { id: 'ambush', name: 'Ambush from cover', text: 'They strike first from hiding (brush, rafters, water, rubble), then fight from that cover. The player rolls to notice before it springs.', minds: ['clever', 'cunning'] },
  { id: 'hit-and-run', name: 'Hit and run', text: 'Strike, fall back out of reach, strike again. They never stand toe to toe while they can move.', minds: ['clever', 'cunning'], group: true },
  { id: 'high-ground', name: 'Fight from height', text: 'They hold a ledge, a roof, a tree line or the air, and make the party climb or shoot up at them.', minds: ['clever', 'cunning'] },
  { id: 'hazard-lure', name: 'Lure into a hazard', text: 'They draw the party onto bad ground they know: thin ice, a pit, a sinkhole, a collapsing floor, a trap of their own.', minds: ['clever'] },
  { id: 'grab-drag', name: 'Grab and drag', text: 'They seize one victim and haul them away (into water, a burrow, the dark, a pen); the others cover the retreat.', minds: ['cunning', 'clever'] },
  { id: 'hostage', name: 'Take a hostage', text: 'They seize someone the party cares about or a bystander, and bargain or threaten with them.', minds: ['clever'] },
  { id: 'shield-caster', name: 'Protect the caster', text: 'Front-liners hold a chokepoint so their spellcaster, leader or healer can work from behind them.', minds: ['clever'], group: true },
  { id: 'focus-weak', name: 'Swarm the weakest', text: 'Everything goes for the one who looks easiest: the lightly armoured, the wounded, the one who strayed.', minds: ['cunning', 'clever'], group: true },
  { id: 'split', name: 'Split the party', text: 'A wall, a door, a flood, a decoy or a second group cuts the party in two, then they fight each half.', minds: ['clever'] },
  { id: 'from-below', name: 'From below or above', text: 'They burrow, dive, drop from the ceiling or swoop in from the sky, and use the movement the party lacks.', minds: ['cunning', 'mindless'] },
  { id: 'regroup', name: 'Break and regroup', text: 'At the first real losses they fall back to a prepared second line (a chokepoint, a door, their leader) and fight on there.', minds: ['clever'], group: true },
  { id: 'darkness', name: 'Fight in the dark', text: 'They put out the lights, fight in fog or smoke, or wait in the dark they see in and the party does not.', minds: ['clever', 'cunning'] },
  { id: 'fire', name: 'Set it alight', text: 'Fire, smoke, burning oil or a collapsing building become part of the fight; the place changes round by round.', minds: ['clever'] },
  { id: 'surrender', name: 'Feigned surrender', text: 'They give up, beg or parley at the right moment, and turn on the party when it lowers its guard (or truly surrender if the party is wise).', minds: ['clever'] },
  { id: 'waves', name: 'In waves', text: 'Not all at once: a first group tests the party, the second arrives a round or two later from another side.', minds: ['clever', 'cunning', 'mindless'], group: true },
  { id: 'relentless', name: 'Relentless advance', text: 'They do not care about losses: they push straight through, over their own fallen, at whatever is nearest or loudest.', minds: ['mindless'] },
  { id: 'guard-thing', name: 'Guard the thing', text: 'They protect one spot (a door, an egg, a ritual, a chest) and will not be drawn away from it; the fight is about reaching it.', minds: ['clever', 'cunning', 'mindless'] },
  { id: 'circle', name: 'Circle and harry', text: 'They circle at the edge of reach, wearing the party down, closing only on anyone who falls or flees.', minds: ['cunning'], group: true },
  { id: 'territorial', name: 'Warning, then fury', text: 'It warns first (display, roar, hiss). It fights to drive the party off, not to kill, and stops if they back away.', minds: ['cunning'], solo: true },
  { id: 'starving', name: 'Desperate hunger', text: 'It is starving or wounded: reckless, takes risks, and grabs a meal (a mount, a pack animal, a fallen body) and flees with it.', minds: ['cunning'] },
  { id: 'bait', name: 'Bait and trap', text: 'Something that looks easy or valuable (a lone figure, a cry for help, an unguarded chest) draws the party in; the real threat waits.', minds: ['clever', 'cunning'] },
  { id: 'environment', name: 'Their ground', text: 'They fight where they are strong: water for swimmers, webs for spiders, narrow tunnels for small things, open ground for chargers.', minds: ['cunning', 'clever', 'mindless'] },
  { id: 'magic-first', name: 'Open with magic', text: 'The opening is their best spell or ability (a breath, a fear aura, a summoning, a wall), timed to catch the party bunched up.', minds: ['clever', 'cunning'], solo: true },
  { id: 'reinforce', name: 'Call for help', text: 'One of them runs or signals for help (a horn, a howl, a bell). Stop it, or more come in a few rounds.', minds: ['clever', 'cunning'], group: true },
  { id: 'mounts', name: 'Mounted or riding', text: 'They come on mounts, beasts or a vehicle: fast charges, trampling, then wheeling away; unhorse them and they fight differently.', minds: ['clever'], group: true },
  { id: 'stalk', name: 'Stalk the camp', text: 'They follow the party and strike at rest: the watch, the horses, a lone sentry. Fighting is in the dark and half-dressed.', minds: ['clever', 'cunning'] },
  { id: 'mindless-swarm', name: 'Overwhelm', text: 'Many weak bodies pile onto one target at a time, grabbing and pulling down, forcing the party to cut a way out.', minds: ['mindless', 'cunning'], group: true }
]

/** A drawn plan stays out of the draw for this many draws. */
export const PLAN_COOL_DOWN = 4

/** Which mind a creature type fights with. */
export function mindOf(kind: FoeKind, clever?: boolean): Mind {
  if (clever !== undefined) return clever ? 'clever' : 'cunning'
  if (kind === 'construct' || kind === 'ooze' || kind === 'undead') return 'mindless'
  if (kind === 'beast' || kind === 'monster' || kind === 'plant') return 'cunning'
  return 'clever'
}

function pick<T>(items: T[], weight: (t: T) => number, rng: Rng): T | null {
  let total = 0
  const ws = items.map((x) => {
    const w = Math.max(0, weight(x))
    total += w
    return w
  })
  if (total <= 0) return null
  let r = rng() * total
  for (let i = 0; i < items.length; i++) {
    r -= ws[i]
    if (r < 0) return items[i]
  }
  return items[items.length - 1]
}

/** Draw a plan (and a second choice) for this mind, away from the plans used lately. */
export function drawPlan(l: VarietyLedger, o: { mind: Mind; count?: number }, rng: Rng): [Tactic, Tactic | null] {
  const recent = new Set(l.plans.slice(-PLAN_COOL_DOWN).map((p) => p.id))
  const fits = (t: Tactic): boolean => t.minds.includes(o.mind) && !(t.group && (o.count ?? 2) < 2) && !(t.solo && (o.count ?? 1) > 3)
  const weight = (t: Tactic): number => (recent.has(t.id) ? 0 : 1) * (t.minds[0] === o.mind ? 1.3 : 1)
  let cands = TACTICS.filter(fits)
  if (!cands.some((t) => weight(t) > 0)) cands = TACTICS.filter((t) => t.minds.includes(o.mind))
  const first = pick(cands, (t) => weight(t) || 0.01, rng) ?? TACTICS[0]
  const second = pick(cands.filter((t) => t !== first), (t) => weight(t) || 0.01, rng)
  return [first, second]
}

export function recordPlan(l: VarietyLedger, t: Tactic, forWhat: string | undefined, at: string): void {
  l.plans.push({ at, id: t.id, name: t.name, for: forWhat?.slice(0, 120) })
  l.plans = l.plans.slice(-30)
}

export function planText(first: Tactic, second: Tactic | null, mind: Mind): string {
  return (
    `Enemy plan: ${first.name}. ${first.text}` +
    (second ? `\nIf that cannot work for these foes or this place: ${second.name}. ${second.text}` : '') +
    `\nWrite it in the fight's secret notes before the fight (with what they do when it goes wrong). It is how they ${mind === 'mindless' ? 'move' : 'think'}, not a script: ` +
    'play it fairly and never change it mid-fight to save them.'
  )
}

// ------------------------------------------------------------------------------------------ quests

export interface Job {
  id: string
  name: string
  text: string
}

export interface Opposition {
  id: string
  name: string
  /** Foe kinds the library suggestions come from (empty: no creature, the trouble is people or nature). */
  kinds: FoeKind[]
}

export const JOBS: Job[] = [
  { id: 'hunt', name: 'Hunt a beast', text: 'something is killing livestock, travellers or hunters; track it to its den' },
  { id: 'lair', name: 'Clear a lair', text: 'something has moved into a place people need (a mine, a ford, a watchtower, a well)' },
  { id: 'escort', name: 'Escort', text: 'get someone or something through dangerous country in one piece and on time' },
  { id: 'rescue', name: 'Rescue', text: 'someone was taken or is trapped; get them out alive' },
  { id: 'recover', name: 'Recover something', text: 'a lost, stolen or buried thing must be brought back' },
  { id: 'heist', name: 'Heist', text: 'take something from someone who guards it well, without starting a war' },
  { id: 'defend', name: 'Hold a place', text: 'a village, a farm, a caravan camp or a fort will be attacked; prepare and hold it' },
  { id: 'explore', name: 'Explore', text: 'go where nobody has been for years (a ruin, an island, a sealed level) and come back with what is there' },
  { id: 'deliver', name: 'Deliver', text: 'carry a message, a cure, a cargo or a prisoner somewhere others want it never to reach' },
  { id: 'race', name: 'Race a rival', text: 'someone else wants the same thing and has a head start' },
  { id: 'curse', name: 'Lift a curse', text: 'a blight, a haunting or a curse lies on a place or a person; find its root and end it' },
  { id: 'negotiate', name: 'Make a deal', text: 'broker peace, a trade or a truce between sides who would rather fight' },
  { id: 'investigate', name: 'Find out who', text: 'something happened and nobody knows (or admits) who did it or why' },
  { id: 'survive', name: 'Survive it', text: 'a storm, a flood, a fire, a siege or a plague; get people through it' },
  { id: 'seal', name: 'Close a breach', text: 'a rift, a broken seal or an opened tomb is letting something through; shut it' },
  { id: 'guard', name: 'Stand guard', text: 'watch over a person, a vault, a rite or a night when something is expected to come' },
  { id: 'scout', name: 'Scout ahead', text: 'map a route, count an army, find a way in, and get back before you are seen' },
  { id: 'tame', name: 'Capture alive', text: 'bring back a creature (or a person) alive and unharmed, which is much harder than killing it' },
  { id: 'cleanse', name: 'Cleanse a place', text: 'a shrine, a grove, a spring or a graveyard has been fouled; set it right' },
  { id: 'trial', name: 'Pass a trial', text: 'prove yourself to someone with power: a contest, a test, a dare, an old rite' }
]

export const OPPOSITION: Opposition[] = [
  { id: 'beast', name: 'a dangerous beast or a pack', kinds: ['beast', 'monster'] },
  { id: 'monster', name: 'a monster and its brood', kinds: ['monster', 'aberration', 'dragon'] },
  { id: 'undead', name: 'the restless dead', kinds: ['undead', 'spirit'] },
  { id: 'fey', name: 'fey and their bargains', kinds: ['fey', 'plant'] },
  { id: 'fiend', name: 'something summoned or bargained with', kinds: ['fiend'] },
  { id: 'aberration', name: 'something from below or beyond', kinds: ['aberration', 'ooze'] },
  { id: 'elemental', name: 'nature or elements gone wrong', kinds: ['elemental', 'plant'] },
  { id: 'construct', name: 'old guardians and machines', kinds: ['construct'] },
  { id: 'giant', name: 'giants, ogres or trolls', kinds: ['giant'] },
  { id: 'dragon', name: 'a dragon or its kin', kinds: ['dragon'] },
  { id: 'planar', name: 'a visitor from another plane', kinds: ['planar', 'elemental'] },
  { id: 'rival', name: 'a rival party or company', kinds: [] },
  { id: 'faction', name: 'a powerful faction, guild or noble house', kinds: [] },
  { id: 'criminals', name: 'criminals: bandits, smugglers or a gang', kinds: [] },
  { id: 'cult', name: 'a cult with a monstrous patron', kinds: ['fiend', 'aberration', 'undead'] },
  { id: 'hazard', name: 'the land itself: weather, terrain, a disaster', kinds: [] }
]

const PEOPLE_OPPOSITION = new Set(['rival', 'faction', 'criminals'])

export const TWISTS = [
  'the patron is lying about something important',
  'the "monster" is defending its young or its home',
  'someone the party trusts is involved on the other side',
  'the real threat is bigger than the job, and arrives halfway through',
  'a rival wants the same thing and is not evil, just in the way',
  'success makes a powerful enemy',
  'there is a deadline: a night, a tide, a festival, a funeral',
  'the place itself is the danger (collapsing, flooding, burning, cursed)',
  'what they find is not what they were sent for, and is worth more',
  'the victims do not want to be saved, or are not victims',
  'two sides both pay the party to do opposite things',
  'it can be solved without a fight, if they work out how',
  'an innocent will suffer whichever way it goes, unless they find a third way',
  'the trail leads somewhere the party has been before, changed',
  'weather or terrain cuts them off halfway',
  'the reward is not money: a favour, a secret, a door opened'
]

export const PATRONS = [
  'a frightened village elder',
  'a merchant house with a deadline',
  'a temple or a shrine keeper',
  'a noble with a private reason',
  'a scholar who wants it alive or intact',
  'a guild or a company',
  'a desperate parent or partner',
  'a local lord or magistrate',
  'an old friend of the party',
  'a stranger who pays too well',
  'a creature that cannot ask openly',
  'nobody: the party stumbles onto it'
]

/** Draw three quest seeds, keeping away from the jobs and opposition of the last few quests (and from people if fights lean on people). */
export function drawQuests(l: VarietyLedger, rng: Rng, n = 3): QuestSeed[] {
  const recentJobs = new Set(l.quests.slice(-4).map((q) => q.job))
  const recentOpp = new Set(l.quests.slice(-3).map((q) => q.opposition))
  const fights = l.fights.slice(-LEDGER_WINDOW)
  const peopleHeavy = fights.length >= 4 && fights.filter(peopleOnly).length / fights.length > PEOPLE_LIMIT
  const out: QuestSeed[] = []
  const usedJobs = new Set<string>()
  const usedOpp = new Set<string>()
  for (let i = 0; i < n; i++) {
    const job = pick(JOBS.filter((j) => !usedJobs.has(j.id)), (j) => (recentJobs.has(j.id) ? 0.1 : 1), rng) ?? JOBS[i]
    const opposition =
      pick(
        OPPOSITION.filter((o) => !usedOpp.has(o.id)),
        (o) => (recentOpp.has(o.id) ? 0.1 : 1) * (PEOPLE_OPPOSITION.has(o.id) ? (peopleHeavy ? 0.15 : 0.6) : 1) * (o.id === 'hazard' ? 0.5 : 1),
        rng
      ) ?? OPPOSITION[i]
    usedJobs.add(job.id)
    usedOpp.add(opposition.id)
    out.push({
      job,
      opposition,
      twist: TWISTS[Math.floor(rng() * TWISTS.length)],
      patron: PATRONS[Math.floor(rng() * PATRONS.length)]
    })
  }
  return out
}

export function questTitle(s: QuestSeed): string {
  return `${s.job.name} against ${s.opposition.name}`
}

export function questText(seeds: QuestSeed[]): string {
  return [
    'Three seeds for the next job or hook. Pick the one that fits the world, the living-world powers and what the player is chasing, make it your own (names, place, stakes), and record it with draw_quest choose: <number>. The player still decides what their character pursues: offer it through the world (a notice, a plea, a rumour, a body on the road), never force it.\n' +
      'Before anyone offers it, write in its secret notes: what the people there have seen and think it is; the sensible things they tried and why those failed; why it takes the party; the first guess, and what will prove it wrong or incomplete; two or three ways it could end. If someone living there would have worked it out in a week, hide it better or choose another problem.',
    ...seeds.map(
      (s, i) =>
        `${i + 1}. ${s.job.name}: ${s.job.text}. Opposition: ${s.opposition.name}${s.foes?.length ? ` (from the library at the party's level: ${s.foes.join(', ')})` : ''}. ` +
        `Asked by: ${s.patron}. Twist: ${s.twist}.`
    )
  ].join('\n')
}

/** Record the chosen seed. Returns the record, or null when there is no such seed. */
export function chooseQuest(l: VarietyLedger, n: number, at: string, title?: string): QuestRecord | null {
  const d = l.questDraft
  if (!d) return null
  const s = d.seeds[n - 1]
  if (!s) return null
  const rec: QuestRecord = { at, job: s.job, opposition: s.opposition, title: (title?.trim() || s.title).slice(0, 120) }
  l.quests.push(rec)
  l.quests = l.quests.slice(-30)
  l.questDraft = undefined
  return rec
}

// ------------------------------------------------------------------------------------------ fights

/** Record a fight (kinds and names of the foes). Attaches the latest unused plan drawn in the last 6 hours. */
export function recordFight(l: VarietyLedger, f: { kinds: FoeKind[]; names: string[] }, at: string): FightRecord {
  const now = Date.parse(at)
  const plan = [...l.plans].reverse().find((p) => !p.used && now - Date.parse(p.at) < 6 * 3600 * 1000)
  if (plan) plan.used = true
  const rec: FightRecord = { at, kinds: [...new Set(f.kinds)], names: f.names.slice(0, 8), plan: plan?.name }
  l.fights.push(rec)
  l.fights = l.fights.slice(-40)
  return rec
}
