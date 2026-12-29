import { musicSetOf } from '../shared/audio'
import { recordedSetOf } from '../shared/recordedMusic'
import type { CardLayout, SceneCard, TimeOfDay, Weather } from '../shared/places'
import { TableError } from './jsonStore'
import type { Table } from './table'

/**
 * Music that changes by itself when the story does: a new place, a journey, a night's rest, a fight starting or ending.
 * The GM's own choice for the moment wins, and nothing here touches the music while "Keep my pick" is on or after the
 * player stopped it.
 */

const FIGHT_SETS = ['skirmish', 'combat', 'boss', 'metal']
/** Moods that a fight settles: they don't come back when it is over. */
const SPENT = [...FIGHT_SETS, 'tension', 'victory']

/** The music for each kind of place: a set, and words for its tracks' tags. */
const PLACE_MUSIC: Partial<Record<CardLayout, string>> = {
  street: 'town',
  market: 'town',
  'tavern-inside': 'tavern',
  'shop-inside': 'town: shopkeeper, shopping',
  'temple-inside': 'sacred',
  hall: 'court',
  docks: 'town: docks',
  'forest-clearing': 'exploration: forest',
  camp: 'rest: campfire',
  'cave-mouth': 'dungeon: cave',
  gate: 'town',
  courtyard: 'town',
  'house-inside': 'town: quiet',
  cellar: 'mystery',
  'cave-inside': 'dungeon: cave',
  bridge: 'travel',
  pass: 'travel: mountains',
  shore: 'exploration',
  marsh: 'exploration',
  fields: 'travel: country',
  deck: 'travel: ship',
  graveyard: 'mystery: ghost',
  vineyard: 'travel: country',
  orchard: 'travel: country',
  'hop-garden': 'travel: country',
  'flower-fields': 'travel: country',
  farmyard: 'town: village',
  pasture: 'travel: country',
  'water-mill': 'town: village',
  'village-green': 'town: village',
  landmark: 'town: city'
}

const WEATHER_WORDS: Partial<Record<Weather, string>> = { storm: 'storm', snow: 'snow', heat: 'heat', wind: 'wind', blizzard: 'snow', sandstorm: 'wind', 'heavy rain': 'rain', 'light rain': 'rain' }

const withWords = (ref: string, ...words: (string | false | undefined)[]): string => {
  const more = words.filter(Boolean).join(', ')
  return more ? `${ref}${ref.includes(':') ? ', ' : ': '}${more}` : ref
}

/** What a scene card without music of its own sounds like, or null when its picture doesn't say. */
export function cardMusic(card: Pick<SceneCard, 'art'>, time?: TimeOfDay): string | null {
  const art = card.art
  if (!art?.layout) return null
  if (art.damage === 'burning') return 'tension'
  if (art.damage === 'burnt' || art.damage === 'destroyed') return 'sorrow: ruins, aftermath'
  if (art.ruined || art.damage === 'ruined' || art.damage === 'burnt-long-ago') return 'exploration: ruins'
  const base = PLACE_MUSIC[art.layout]
  if (!base) return null
  if (art.layout === 'hall' && (art.wealth === 'poor' || art.wealth === 'plain')) return 'town'
  const night = (art.hold ? art.time : (time ?? art.time)) === 'night'
  // The town's quiet tracks are tagged for the evening, not the night.
  return withWords(base, night && (base.startsWith('town') ? 'evening, quiet' : 'night'), art.flavour === 'shady' && 'shady')
}

export const travelMusic = (moving: boolean, weather?: Weather): string => (moving ? withWords('travel', weather && WEATHER_WORDS[weather]) : 'rest: campfire')

/** The set a piece of music belongs to: "boss: dragon", "music:boss/x", "boss-3" and a track's title are all boss. */
function setOf(table: Table, ref: string | null | undefined): string | null {
  if (!ref) return null
  const r = ref.trim().toLowerCase()
  const known = recordedSetOf(r) ?? musicSetOf(r) ?? recordedSetOf(table.audio.recorded?.track(r)?.ref)
  if (known) return known
  return /^([a-z]+)\s*(?::|$)/.exec(r)?.[1] ?? null
}

const isFight = (table: Table, ref: string | null | undefined): boolean => FIGHT_SETS.includes(setOf(table, ref) ?? '')

const inFight = (table: Table): boolean => !!table.combat.current?.active

/**
 * The story moved to a new moment: change to its music, unless the GM has chosen music since the player's last message, a
 * fight is on, or music of that set is playing already. Says what changed, for the GM ('' when nothing did).
 */
export async function musicForMoment(table: Table, ref: string): Promise<string> {
  if (table.audio.gmChose || inFight(table)) return ''
  const now = await table.audio.follow(ref, setOf(table, ref))
  return now ? `music "${now.label}" (the app's choice; if the mood here is another, change it with play_music)` : ''
}

/** Initiative was rolled. `asked` is the GM's own choice (null: leave the music as it is). */
export async function musicForFight(table: Table, asked?: string | null): Promise<string> {
  const audio = table.audio
  const cur = audio.view().music
  if (asked === null) return ''
  if (asked === undefined && isFight(table, cur?.ref)) return ''
  if (cur && !isFight(table, cur.ref)) {
    const set = setOf(table, cur.ref)
    audio.beforeFight = cur.ref.startsWith('file:') ? cur.ref : set
  }
  if (asked !== undefined) return chosen(table, asked)
  const own = table.scene?.music
  const now = await audio.follow(own && isFight(table, own) ? own : 'combat', own && isFight(table, own) ? setOf(table, own) : 'combat')
  if (!now) return ''
  return `Music: "${now.label}" (${setOf(table, now.ref) ?? 'combat'}). For an easy fight change it to play_music "skirmish", for a boss to "boss".`
}

/** The fight is over. */
export async function musicAfterFight(table: Table, asked?: string | null): Promise<string> {
  const audio = table.audio
  const before = audio.beforeFight
  audio.beforeFight = null
  if (asked !== undefined) return chosen(table, asked)
  // Something else is playing already: the GM or the player saw to it.
  if (!isFight(table, audio.view().music?.ref)) return ''
  const calm = [table.scene?.music, before].find((r): r is string => !!r && !SPENT.includes(setOf(table, r) ?? ''))
  const now = await audio.follow(calm ?? 'exploration', setOf(table, calm ?? 'exploration'))
  return now ? `Music: "${now.label}", now the fight is over. If the moment is a triumph or a loss, change it to play_music "victory" or "sorrow".` : ''
}

/** Music the GM named together with the fight's start or end. */
async function chosen(table: Table, ref: string | null): Promise<string> {
  try {
    const r = await table.audio.set('music', ref)
    table.audio.gmChose = true
    if (r.held) return `Music not changed: ${table.playerName} is choosing the music.`
    return r.now ? `Music: "${r.now.label}".` : 'The music fades.'
  } catch (err) {
    if (!(err instanceof TableError)) throw err
    return `Music not changed: ${err.message}`
  }
}

/** After this many of the player's messages with the same music, the GM is asked whether it still fits. */
const STALE_AFTER = 5

/** With each message from the player: now and then, a question to the GM about music that has not changed for a while. */
export function musicForPrompt(table: Table): string | null {
  const audio = table.audio
  const n = audio.newPrompt()
  if (audio.musicHeld || audio.playerStopped || n % STALE_AFTER !== 0) return null
  const cur = audio.view().music
  if (!cur) return `Music: none has played for ${n} messages. Unless the silence is meant, start some that fits this moment with play_music.`
  const set = setOf(table, cur.ref)
  const what = `"${cur.label}"${set ? ` (${set})` : ''}`
  return inFight(table)
    ? `Music: ${what} has carried the fight for ${n} messages. If the fight has turned (a new phase, a last stand, the enemy breaking), change it with play_music as you answer.`
    : `Music: still ${what} after ${n} messages. If the place, the mood or the danger has changed since, change it with play_music as you answer; if it still fits, leave it. Don't mention this.`
}
