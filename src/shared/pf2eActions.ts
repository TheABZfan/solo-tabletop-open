import type { SpellEntry, SpellPart } from './spellBook'
import { bolt, FLESH, LEAF, LUCK, me, type More, move, p, pillar, PRIMAL, QI, song, SONG, spot, spray, trick, ward } from './pf2eSpellKit'
import { ACID, ARCANE, arc, BLOOD, boon, CURSE, DARK, DIVINE, fx, FIEND, FIRE, GOLD, HEAL, LIGHTNING, POISON, PSYCHIC, RADIANT, STEEL, THUNDER } from './spellParts'

/**
 * 2e: the common class actions and feats, and the skill actions a fight uses, that pf2eMoves.ts (the player's own
 * characters' moves) doesn't have. They play through cast_spell: the attack or check is rolled first.
 */

interface Act extends More {
  /** A Strike, or a skill check against the target's DC. */
  strike?: boolean
  skill?: string
  rays?: number
  dash?: boolean
  verb?: string
  crit?: string[]
  /** Until when its status lasts. */
  until?: NonNullable<SpellEntry['look']>['until']
}

const W: SpellPart = { preset: 'weapon' }
const onHit = (x: SpellPart): SpellPart => ({ ...x, when: 'hit' })
const DASH: [string, string] = ['#9a8c74', '#e8dcc0']

function act(name: string, level: number, aim: 's' | 'c' | 'p', parts: SpellPart[], m: Act = {}): SpellEntry {
  const e = p(name, level, aim, parts, m)
  return {
    ...e,
    id: e.id.replace(/^pf-/, 'pf-act-'),
    verb: m.verb ?? 'uses',
    ...(m.strike ? { attack: 'weapon' as const } : {}),
    ...(m.skill ? { attack: 'skill' as const, skill: m.skill } : {}),
    ...(m.rays ? { rays: m.rays } : {}),
    ...(m.dash ? { dash: true } : {}),
    ...(e.look && (m.crit || m.until) ? { look: { ...e.look, ...(m.crit ? { critConditions: m.crit } : {}), ...(m.until ? { until: m.until } : {}) } } : {})
  }
}
const stance = (name: string, level: number, parts: SpellPart[], effect: string, color?: string): SpellEntry =>
  act(name, level, 's', parts, { verb: 'takes up', look: 'stance', self: true, ...(color ? { color } : {}), fx: `Stance: ${effect}`, gm: `A stance: end_status "${name}" when it ends (another stance, or the encounter).` })

export const PF2E_ACTIONS: SpellEntry[] = [
  // ------------------------------------------------------------ anyone
  act('Aid', 0, 'c', [boon('hand', GOLD)], { look: 'inspired', st: 'Aided', rounds: 1, fx: '+1 or more to the check it was helped with' }),
  act('Take Cover', 0, 's', [move('dodge', STEEL, me)], { look: 'warded', st: 'In cover', self: true, rounds: 1, fx: '+2 AC (greater cover +4), until it moves or attacks' }),
  act('Disarm', 0, 'c', [trick('disarm', STEEL, { sound: 'sword-hit' })], { skill: 'Athletics', look: 'staggered', onHit: true, st: 'Weakened grasp', rounds: 1, fx: '-2 to its attacks with that item (critical success: it is dropped)' }),
  act('Reposition', 0, 'c', [move('grapple', STEEL)], { skill: 'Athletics', gm: 'Athletics against its Fortitude DC. Then move it up to 5 ft (10 on a critical success).' }),
  act('Tumble Through', 0, 'c', [move('dodge', STEEL, { ...me, sound: 'sword-miss' })], { skill: 'Acrobatics', gm: 'Acrobatics against its Reflex DC; then move the tumbler through its square.' }),
  act('Escape', 0, 's', [move('fury', STEEL, { ...me, sound: 'chain' })], { gm: 'Roll it first; end_status what held it.' }),
  act('Administer First Aid', 0, 'c', [move('medicine', HEAL)], { look: 'soothed', st: 'Stable', fx: 'no longer dying (or bleeding)', gm: 'After a successful Medicine check.' }),
  act('Recall Knowledge', 0, 'c', [arc('scry', GOLD, { radius: 3, particles: 'runes', sound: 'magic-cast', duration: 1200 })]),

  // ------------------------------------------------------------ fighter
  act('Double Slice', 1, 'c', [W], { strike: true, rays: 2, gm: 'targets: the foe twice (one entry for each weapon); give weapon for the first. Add the damage together for resistances.' }),
  act('Exacting Strike', 1, 'c', [move('reactive', STEEL, { ...me, sound: 'clink' }), W], { strike: true }),
  act('Point-Blank Stance', 1, 's', [move('stance', STEEL, me)], { verb: 'takes up', al: ['Point Blank Stance'], look: 'stance', self: true, fx: 'Stance: no volley penalty; +2 damage close by' }),
  act('Combat Grab', 2, 'c', [W, onHit(move('grapple', STEEL))], { strike: true, look: 'grabbed', onHit: true, st: 'Grabbed', cond: ['Grabbed'], until: 'end_of_caster_turn', rounds: 1 }),
  act('Double Shot', 4, 'c', [W], { strike: true, rays: 2, gm: 'targets: the two foes.' }),
  act('Knockdown', 4, 'c', [W, onHit(move('trip', STEEL))], { strike: true, look: 'prone', onHit: true, st: 'Prone', cond: ['Prone'] }),
  act('Whirlwind Strike', 14, 's', [trick('onslaught', STEEL, { ...me, sound: 'sword-hit' })], { gm: 'targets: everyone in reach, each its own Strike (roll them; the picture is one sweep).' }),

  // ------------------------------------------------------------ barbarian
  act('Raging Intimidation', 1, 'c', [move('glare', FIEND, { sound: 'roar' })], { skill: 'Intimidation', look: 'frightened', onHit: true, st: 'Frightened', cond: ['Frightened 1'], crit: ['Frightened 2'] }),
  act('Swipe (barbarian)', 4, 'c', [move('swipe', STEEL)], { strike: true, gm: 'targets: the two foes next to each other.' }),
  act('Thrash', 8, 'c', [move('grapple', BLOOD, { shake: 0.5, sound: 'punch' })], { sv: 'Fortitude', basic: true }),
  act("Dragon's Rage Breath", 6, 'p', [{ preset: 'dragon-fire', length: 30, sound: 'roar' }], { sv: 'Reflex', basic: true }),
  act("Giant's Stature", 6, 's', [arc('transform', FLESH, { ...me, size: 1.8, particles: 'smoke', sound: 'roar' })], { look: 'enlarged', self: true, fx: 'Large: 5 ft more reach, clumsy 1, while it rages' }),
  act('Furious Finish', 1, 'c', [W, onHit(trick('brutal', FIEND, { shake: 0.6, power: 'big' }))], { strike: true, gm: 'Then the rage ends: end_status, and it is fatigued.' }),

  // ------------------------------------------------------------ champion
  act("Champion's Reaction", 1, 'c', [ward(DIVINE, { shape: 'sigil', sound: 'shield-block' })], { al: ['Retributive Strike', 'Glimpse of Redemption', 'Liberating Step'], look: 'warded', color: '#ffe27a', rounds: 1, fx: 'resisted 2 + level of the damage just dealt', gm: 'target: the ally protected. Then the Strike, the Step or the choice given to the foe.' }),
  act('Smite', 6, 'c', [arc('smite', DIVINE, { particles: 'motes', sound: 'sword-hit' })], { al: ['Smite Evil'], look: 'marked', color: '#ffe27a', rounds: 1, fx: "the champion's Strikes deal 3 more spirit damage to it" }),
  act('Blade of Justice', 6, 'c', [W, onHit(arc('smite', DIVINE, { particles: 'motes', sound: 'heal-chime' }))], { strike: true }),
  act('Divine Grace', 2, 's', [ward(DIVINE, me)]),
  act('Shield Warden', 6, 'c', [ward(STEEL, { shape: 'plates', particles: 'sparks', sound: 'shield-block', duration: 700 })]),

  // ------------------------------------------------------------ cleric and druid
  act('Panic the Dead', 2, 'c', [song('fear', DIVINE, { sound: 'heal-chime' })], { look: 'frightened', st: 'Panicked', rounds: 1, cond: ['Frightened 1'] }),
  act('Channel Smite', 4, 'c', [W, onHit(arc('smite', HEAL, { particles: 'motes', sound: 'heal-chime' }))], { strike: true, gm: "Spends the Heal or Harm; its damage goes in with the hit." }),
  act('Command Undead', 4, 'c', [arc('charm', DARK, { twin: true, particles: 'smoke', sound: 'death' })], { sv: 'Will', look: 'commanded', deg: [';-1 to attacks on the cleric;1', ";the cleric's minion;10", ";the cleric's minion;600"] }),
  act('Call of the Wild', 1, 's', [arc('summon', LEAF, { ...me, radius: 5, particles: 'leaves', sound: 'growl' })]),

  // ------------------------------------------------------------ ranger
  act('Hunt Prey', 1, 'c', [trick('aim', LEAF, { sound: 'magic-cast' })], { look: 'marked', color: '#7fd06a', st: 'Hunted prey', fx: "the ranger's prey: +2 to Seek and Track it, and the hunter's edge applies" }),
  act('Hunted Shot', 1, 'c', [W], { strike: true, rays: 2, gm: 'targets: the prey twice (one entry for each shot).' }),
  act('Twin Takedown', 1, 'c', [W], { strike: true, rays: 2, gm: 'targets: the prey twice (one entry for each weapon).' }),
  act("Hunter's Aim", 2, 'c', [trick('aim', GOLD, { ...me, sound: 'clink' }), W], { strike: true }),
  act('Skirmish Strike', 6, 'c', [move('dash', DASH, { ...me, sound: 'mist-step' }), W], { strike: true, gm: 'The Step first: move it.' }),
  act('Command an Animal', 0, 'c', [song('command', LEAF, { sound: 'growl' })]),

  // ------------------------------------------------------------ rogue, investigator, swashbuckler
  act('Twin Feint', 1, 'c', [W], { strike: true, rays: 2, gm: 'targets: the foe twice; it is off-guard to the second.' }),
  act("You're an Embarrassment", 1, 'c', [song('quip', ['#ff8ac8', '#fff0a0'])], { look: 'distracted', rounds: 1, gm: 'After the Demoralize or Bon Mot that fits.' }),
  act('Dread Striker', 4, 'c', [song('fear', DARK, { sound: 'growl' })], { look: 'off-guard', st: 'Off-Guard (dread striker)', cond: ['Off-Guard'], rounds: 1 }),
  act('Gang Up', 6, 'c', [move('distract', STEEL)], { look: 'off-guard', st: 'Off-Guard (gang up)', cond: ['Off-Guard'], rounds: 1 }),
  act('Opportune Backstab', 8, 'c', [move('reactive', STEEL, { ...me, sound: 'clink' }), W, onHit(move('sneak', GOLD))], { strike: true }),
  act('Debilitating Strike', 9, 'c', [trick('blind', BLOOD, { sound: 'claw' })], { look: 'slowed', color: '#e06a5a', st: 'Debilitated', rounds: 1, fx: '-10 ft Speed, or enfeebled 1', gm: 'After the hit that dealt sneak attack damage.' }),
  act('Devise a Stratagem', 1, 'c', [arc('scry', GOLD, { radius: 3, particles: 'runes', sound: 'magic-cast', duration: 1300 })], { look: 'marked', color: '#f2c94c', st: 'Stratagem', rounds: 1, fx: "the investigator's Strike on it uses the d20 already rolled" }),
  act('Pursue a Lead', 1, 'c', [arc('scry', PSYCHIC, { radius: 3, particles: 'motes', sound: 'magic-cast' })]),
  act('Confident Finisher', 1, 'c', [W, onHit(trick('crit', GOLD, { sound: 'sword-hit' }))], { al: ['Finisher'], strike: true, gm: 'Ends its panache.' }),
  act('Bleeding Finisher', 6, 'c', [W, onHit(trick('crit', BLOOD, { sound: 'claw' }))], { strike: true, look: 'cursed', color: '#d8262c', onHit: true, st: 'Bleeding', fx: 'persistent bleed equal to the precise strike' }),
  act('Panache', 1, 's', [move('stance', GOLD, { ...me, sound: 'clink' })], { verb: 'gains', al: ['Gain Panache'], look: 'inspired', self: true, rounds: 10, fx: '+5 ft Speed, precise strike damage, finishers' }),
  act('Opportune Riposte', 3, 'c', [move('reactive', GOLD, { ...me, sound: 'clink' }), W], { strike: true }),
  act('Dueling Parry', 2, 's', [move('block', STEEL, { ...me, sound: 'sword-hit' })], { al: ['Twin Parry', 'Parry'], look: 'warded', self: true, rounds: 1, fx: '+2 AC (Twin Parry +1 or +2)' }),
  act('Poison Weapon', 4, 's', [trick('poison', POISON, { ...me, sound: 'potion' })], { look: 'empowered', color: '#7bbf3a', self: true, fx: 'its next hit poisons' }),

  // ------------------------------------------------------------ monk
  act('Flurry of Blows', 1, 'c', [trick('flurry', QI, { sound: 'punch' })], { strike: true, gm: 'Two unarmed Strikes, one picture: hit is whether either landed.' }),
  act('Stunning Blows', 2, 'c', [trick('ripple', QI, { sound: 'punch', shake: 0.3 })], { al: ['Stunning Fist'], sv: 'Fortitude', look: 'stunned', deg: ['', 'Stunned 1', 'Stunned 3'], gm: 'After a Flurry that dealt damage.' }),
  act('Flying Kick', 4, 'c', [trick('gust', QI, { ...me, sound: 'mist-step' }), W], { strike: true, gm: 'The leap first: move it.' }),
  stance('Crane Stance', 1, [move('stance', QI, me)], '+1 AC; only crane wing Strikes', '#cfe6ff'),
  stance('Dragon Stance', 1, [move('stance', FIRE, me)], 'dragon tail Strikes, 1d10', '#d8661c'),
  stance('Mountain Stance', 1, [move('stance', ['#8a8478', '#e0dad0'], { ...me, sound: 'hammer' })], '+4 AC, falling stone Strikes; -5 ft Speed', '#8a8478'),
  stance('Tiger Stance', 1, [move('stance', GOLD, { ...me, sound: 'growl' })], 'tiger claw Strikes; Steps 10 ft', '#e0943a'),
  stance('Wolf Stance', 1, [move('stance', STEEL, { ...me, sound: 'growl' })], 'wolf jaw Strikes that trip', '#c9d2dc'),
  stance('Stumbling Stance', 1, [move('stance', LUCK, me)], 'stumbling swing Strikes; +1 to Feint', '#c9b27a'),
  stance('Gorilla Stance', 1, [move('stance', LEAF, { ...me, sound: 'growl' })], 'gorilla slam Strikes; +2 to Climb', '#8a5a2a'),

  // ------------------------------------------------------------ alchemist
  act('Throw a Bomb', 1, 'c', [bolt(FIRE, 'embers', 'explosion', { arc: 1.2, size: 0.8, impact: false }), { ...onHit(fx('burst', FIRE, { radius: 5, glow: 1.6, particles: 'embers', particleCount: 70, shake: 0.3, duration: 800, sound: 'explosion' })) }], { al: ["Alchemist's Fire", 'Bomb'], strike: true, gm: 'weapon: the bomb. Splash hurts everyone beside it, also on a miss. Others: "Acid Flask", "Bottled Lightning", "Frost Vial".' }),
  act('Acid Flask', 1, 'c', [bolt(ACID, 'drops', 'poison-hiss', { arc: 1.2, size: 0.8 })], { strike: true, look: 'cursed', color: '#9bd13a', onHit: true, st: 'Persistent acid' }),
  act('Bottled Lightning', 1, 'c', [bolt(LIGHTNING, 'sparks', 'lightning', { arc: 1.2, size: 0.8, glow: 2 })], { strike: true, look: 'off-guard', onHit: true, st: 'Off-Guard (bottled lightning)', cond: ['Off-Guard'], rounds: 1 }),
  act('Frost Vial', 1, 'c', [bolt(['#8fd8ff', '#f0fdff'], 'frost', 'frost', { arc: 1.2, size: 0.8 })], { strike: true, look: 'slowed', onHit: true, st: 'Frost vial', rounds: 1, fx: '-5 ft Speed (more with better vials)' }),
  act('Quick Alchemy', 1, 's', [arc('cloud', POISON, { ...me, radius: 2, particles: 'smoke', sound: 'potion', duration: 1000 })]),
  act('Drink a Mutagen', 1, 's', [arc('transform', FLESH, { ...me, particles: 'smoke', sound: 'potion' })], { al: ['Mutagen'], verb: 'takes', look: 'empowered', color: '#c86a6a', self: true, rounds: 10 }),

  // ------------------------------------------------------------ casters and the rest
  act('Spellshape', 1, 's', [boon('quill', ARCANE, { ...me, particles: 'runes' })], { al: ['Reach Spell', 'Widen Spell'], gm: 'Before the spell it changes.' }),
  act('Cast a Hex', 1, 'c', [arc('curse', CURSE, { particles: 'runes', sound: 'rift' })], { al: ['Hex'], gm: "For a hex with no entry of its own; named ones (Evil Eye, Needle of Vengeance) have theirs." }),
  act('Breath Weapon', 1, 'p', [spray(FIRE, 15, 'embers', 'roar')], { sv: 'Reflex', basic: true }),
  act('Fortune Reroll', 1, 's', [move('luck', LUCK, { ...me, sound: 'coin' })], { al: ['Hero Point', "Cat's Luck"] }),
]
