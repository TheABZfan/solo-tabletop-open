/**
 * Lasting looks: a quiet sign on a token for as long as a spell lasts (Haste's golden streaks,
 * Bless's motes, the chains of Hold Person). A status carries the look; the window draws it on
 * every creature the status is on, and it goes when the status ends.
 *
 * A look id can carry a count after a colon: "mirror:3" is three images left.
 */

export const LOOKS = [
  'shield',
  'absorb',
  'retreat',
  'mirror',
  'haste',
  'protected',
  'mage-armor',
  'feather',
  'detect',
  'levitate',
  'fly',
  'held',
  'boom',
  'sliver',
  'bless',
  'dueled',
  'aid',
  'warded',
  'commanded',
  'scrying',
  'glow',
  'frost-blade',
  'see-invisible',
  'unseen',
  'earthbound',
  'fire-shield',
  'death-ward',
  'staggered',
  'burning',
  'kinetic-aura',
  'sea-balm',
  'frightened',
  'grabbed',
  'prone',
  'raging',
  'infused',
  'off-guard',
  'inspired',
  'laughing',
  'soothed',
  'distracted',
  'stance',
  'slowed',
  'hidden',
  'pinned',
  'charmed',
  'cursed',
  'restrained',
  'sleeping',
  'blinded',
  'poisoned',
  'empowered',
  'shrouded',
  'stoneskin',
  'barkskin',
  'enlarged',
  'reduced',
  'blurred',
  'marked',
  'challenged',
  'gaseous',
  'ensnared',
  'stunned',
  'unconscious',
  'wings',
  'aura',
  'haunted',
  'astral',
  'wildshape'
] as const
export type LookId = (typeof LOOKS)[number]

/** Colours each look uses (main, second). */
export const LOOK_COLORS: Record<LookId, [string, string]> = {
  shield: ['#8fc4ff', '#e8f4ff'],
  absorb: ['#ffb347', '#fff2c4'],
  retreat: ['#cfe8ff', '#ffffff'],
  mirror: ['#b9d4ff', '#ffffff'],
  haste: ['#ffd24a', '#fff6c8'],
  protected: ['#ff9a4a', '#ffe0b0'],
  'mage-armor': ['#a46cff', '#efe2ff'],
  feather: ['#f2efe6', '#ffffff'],
  detect: ['#b48cff', '#f0e2ff'],
  levitate: ['#a8e0ff', '#ffffff'],
  fly: ['#cfe6ff', '#ffffff'],
  held: ['#f2c94c', '#fff3c0'],
  boom: ['#b9c6ff', '#ffffff'],
  sliver: ['#c27dff', '#f3dcff'],
  bless: ['#ffe27a', '#fffbe8'],
  dueled: ['#e0453a', '#ffc0a8'],
  aid: ['#ffe9a8', '#ffffff'],
  warded: ['#f6f0d8', '#ffffff'],
  commanded: ['#e8b23a', '#fff0c0'],
  scrying: ['#7fe0ff', '#e8fbff'],
  glow: ['#ffb54a', '#fff1c9'],
  'frost-blade': ['#4fb4ff', '#e8f8ff'],
  'see-invisible': ['#d8d0ff', '#ffffff'],
  unseen: ['#c9d8ff', '#ffffff'],
  earthbound: ['#8fd3ff', '#eefaff'],
  'fire-shield': ['#ff6a1a', '#ffd24a'],
  'death-ward': ['#ffe9a8', '#ffffff'],
  staggered: ['#c27dff', '#f3dcff'],
  burning: ['#ff5a14', '#ffd24a'],
  'kinetic-aura': ['#2f8fd8', '#d8f3ff'],
  'sea-balm': ['#3fb6c8', '#d8fff4'],
  frightened: ['#d8261c', '#ff9a80'],
  grabbed: ['#9a8c74', '#e8dcc0'],
  prone: ['#5e5444', '#9a8c74'],
  raging: ['#d8261c', '#ff8a50'],
  infused: ['#2f8fd8', '#d8f3ff'],
  'off-guard': ['#c9b27a', '#fff4d0'],
  inspired: ['#f2c94c', '#fff3c0'],
  laughing: ['#ff8ac8', '#fff0a0'],
  soothed: ['#8fb8ff', '#e8f0ff'],
  distracted: ['#f2c94c', '#ffffff'],
  stance: ['#d8c49a', '#fff4d0'],
  slowed: ['#6f86b8', '#d8e4ff'],
  hidden: ['#2a2438', '#8a80a8'],
  pinned: ['#8a6a3a', '#e8d8b0'],
  charmed: ['#ff6ab0', '#ffd8ec'],
  cursed: ['#8a3ad0', '#e8c8ff'],
  restrained: ['#4f7a2a', '#a8d65a'],
  sleeping: ['#b89aff', '#fff0c8'],
  blinded: ['#2a2438', '#8a80a8'],
  poisoned: ['#7bbf3a', '#d6f59a'],
  empowered: ['#ffe27a', '#ffffff'],
  shrouded: ['#9fd8ff', '#f2fbff'],
  stoneskin: ['#8a8478', '#e0dad0'],
  barkskin: ['#6a4a2a', '#b89a6a'],
  enlarged: ['#ff9a4a', '#ffe0b0'],
  reduced: ['#8fd8ff', '#e8f8ff'],
  blurred: ['#b9d4ff', '#ffffff'],
  marked: ['#e0453a', '#ffc0a8'],
  challenged: ['#c48aff', '#f0e0ff'],
  gaseous: ['#c8d2dc', '#ffffff'],
  ensnared: ['#7a5a9a', '#e8d0ff'],
  wildshape: ['#5fae3a', '#d8f5b0'],
  stunned: ['#f2e27a', '#ffffff'],
  unconscious: ['#2a2438', '#b8b0d8'],
  wings: ['#fff3c0', '#ffffff'],
  aura: ['#ffb347', '#fff2c4'],
  haunted: ['#bfe6ff', '#ffffff'],
  astral: ['#7fb8ff', '#e8f4ff']
}

/** What a look is called for the player (tooltip and log). */
export const LOOK_LABELS: Record<LookId, string> = {
  shield: 'a shield of force',
  absorb: 'an elemental ward',
  retreat: 'quickened steps',
  mirror: 'mirror images',
  haste: 'hastened',
  protected: 'warded against energy',
  'mage-armor': 'armour of force',
  feather: 'drifting like a feather',
  detect: 'eyes aglow with magic sight',
  levitate: 'floating',
  fly: 'flying',
  held: 'bound in golden chains',
  boom: 'humming with thunder',
  sliver: 'a splinter in the mind',
  bless: 'blessed',
  dueled: 'bound to a duel',
  aid: 'heartened',
  warded: 'warded from evil',
  commanded: 'under a command',
  scrying: 'scrying',
  glow: 'glowing',
  'frost-blade': 'Rimebrand lit, a cold blue light',
  'see-invisible': 'sees the invisible',
  unseen: 'invisible',
  earthbound: 'bound in ethereal chains',
  'fire-shield': 'wreathed in a shield of flame',
  'death-ward': 'warded against death',
  staggered: 'staggered, reeling',
  burning: 'on fire',
  'kinetic-aura': 'wreathed in a swirling kinetic aura',
  'sea-balm': 'a cool sheen of seawater',
  frightened: 'frightened',
  grabbed: 'held fast',
  prone: 'knocked prone',
  raging: 'raging',
  infused: 'a weapon of water in hand',
  'off-guard': 'off guard',
  inspired: 'inspired by a song',
  laughing: 'helpless with laughter',
  soothed: 'soothed, a calm mind',
  distracted: 'distracted',
  stance: 'in a stance',
  slowed: 'slowed, every move dragging',
  hidden: 'hidden in a bigger creature\'s shadow',
  pinned: 'pinned in place by an arrow',
  charmed: 'charmed',
  cursed: 'cursed',
  restrained: 'restrained',
  sleeping: 'asleep',
  blinded: 'blinded',
  poisoned: 'poisoned',
  empowered: 'a weapon blazing with magic',
  shrouded: 'wreathed in spirits',
  stoneskin: 'skin hard as stone',
  barkskin: 'skin like bark',
  enlarged: 'enlarged',
  reduced: 'reduced',
  blurred: 'blurred',
  marked: 'marked',
  challenged: 'challenged, its eyes dragged to the challenger',
  gaseous: 'a drifting mist',
  ensnared: 'held fast by magic',
  wildshape: 'in beast form (Wild Shape)',
  stunned: 'stunned',
  unconscious: 'knocked out',
  wings: 'spectral wings spread',
  aura: 'wreathed in power',
  haunted: 'beset by ghostly warriors',
  astral: 'spectral arms of the astral self'
}

/**
 * aura:N: what swirls round the creature (the count picks it). 1 flames, 2 lightning, 3 frost, 4 leaves, 5 holy
 * motes, 6 shadow, 7 runes, 8 wind, 9 stone, 10 psychic glimmer, 11 a glinting blade, 12 spores, 13 stars,
 * 14 heat haze, 15 water, 16 cogs.
 */
export const AURA_MOTIFS = ['', 'flames', 'lightning', 'frost', 'leaves', 'holy', 'shadow', 'runes', 'wind', 'stone', 'psychic', 'blade', 'spores', 'stars', 'heat', 'water', 'cogs'] as const

/**
 * raging:N: a barbarian path's own Rage while it lasts (the count picks it, from 1). `id` is the variant of the
 * `wrath` animation that starts it; color goes on the status, color2 is the paler half of it.
 */
export const RAGE_LOOKS = [
  { id: 'frenzy', color: '#d8161c', color2: '#ff9a6a' }
] as const
export type RagePath = (typeof RAGE_LOOKS)[number]['id']

/**
 * enlarged:N: drawn N squares across (2 Large, 3 Huge, 4 Gargantuan); the token's picture swells to it.
 */
export function enlargedScale(looks: readonly string[] | undefined, squares: number): number {
  let best = 1
  for (const ref of looks ?? []) {
    const p = parseLook(ref)
    // wildshape:N: the beast's own size (0 Tiny, 1 Small/Medium, 2 Large, 3 Huge), the token takes it.
    if (p?.id === 'wildshape') return (p.count === 0 ? 0.5 : Math.max(1, Math.min(4, p.count ?? 1))) / Math.max(0.5, squares)
    if (p?.id !== 'enlarged') continue
    const n = Math.max(1, Math.min(4, p.count ?? 2))
    best = Math.max(best, n / Math.max(0.5, squares))
  }
  return best
}

export interface ParsedLook {
  id: LookId
  /** "mirror:3": how many are left. */
  count?: number
  /** Element colour for wards that take one (absorb, protected). */
  color?: string
  /** "challenged:@stone": the token it comes from, which the look points to (the table adds it). */
  by?: string
}

/**
 * "mirror:3" → { id: 'mirror', count: 3 }; "protected:#ff5a14" → { id, color }; both may come together
 * ("infused:1:#ff6a1a": a blade of fire). Unknown looks → null.
 */
export function parseLook(ref: string): ParsedLook | null {
  const [id, ...extras] = ref.split(':')
  if (!(LOOKS as readonly string[]).includes(id)) return null
  const out: ParsedLook = { id: id as LookId }
  for (const extra of extras) {
    if (extra.startsWith('@')) out.by = extra.slice(1)
    else if (/^\d+$/.test(extra)) out.count = Number(extra)
    else if (/^#[0-9a-fA-F]{6}$/.test(extra)) out.color = extra
  }
  return out
}

export function isLook(ref: string): boolean {
  return parseLook(ref) !== null
}
