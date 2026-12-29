import { type Colors } from './kit'

/** Dragon colours: body, wing membrane, horns and claws, eyes, back spines. */
export const DRAGON_PRESETS: Record<string, Colors> = {
  red: { body: '#9e2a1e', wing: '#6e1a14', horn: '#e8d3a8', eye: '#ffcf3a', spine: '#3a0d08' },
  blue: { body: '#2c5e9e', wing: '#1c3a66', horn: '#dfe6ee', eye: '#bfe8ff', spine: '#0f2140' },
  green: { body: '#3d7a3a', wing: '#28502a', horn: '#cfc79a', eye: '#e8f06a', spine: '#173018' },
  black: { body: '#2a2626', wing: '#161313', horn: '#b9ad94', eye: '#b6e05a', spine: '#0a0808' },
  white: { body: '#dfe8ee', wing: '#aebfcc', horn: '#7f8b96', eye: '#5ab8ff', spine: '#8aa0b2' },
  gold: { body: '#c9962e', wing: '#9c6e1e', horn: '#fff1c4', eye: '#ff8a1e', spine: '#6e4a10' },
  silver: { body: '#a9b2bb', wing: '#7d8792', horn: '#f2f4f6', eye: '#4a90e0', spine: '#4e5660' },
  bronze: { body: '#94622c', wing: '#6a4220', horn: '#e0c48a', eye: '#3ad0c0', spine: '#3a220e' },
  copper: { body: '#b8643a', wing: '#7e3e24', horn: '#4f9a86', eye: '#ffe07a', spine: '#4a2412' },
  brass: { body: '#b89a4a', wing: '#8a6a2e', horn: '#e8d8a8', eye: '#e8503a', spine: '#5a4418' },
  amethyst: { body: '#7a4ab0', wing: '#4e2a7a', horn: '#e6d4ff', eye: '#ffffff', spine: '#2e1650' },
  sapphire: { body: '#1f4fb0', wing: '#14306e', horn: '#cfe0ff', eye: '#7ff0ff', spine: '#0c1c44' },
  emerald: { body: '#1f8a5a', wing: '#145a3a', horn: '#d8f0d8', eye: '#ffe066', spine: '#0a3020' },
  topaz: { body: '#d88a1e', wing: '#9a5a12', horn: '#fff0c8', eye: '#ffffff', spine: '#5a3008' },
  crystal: { body: '#cfe6f0', wing: '#9ac4d8', horn: '#ffffff', eye: '#ff7ae0', spine: '#7aa8c0' },
  shadow: { body: '#2a2440', wing: '#120f22', horn: '#6a6290', eye: '#c02aff', spine: '#08060f' },
  bone: { body: '#cbbf9e', wing: '#4a4438', horn: '#efe6cf', eye: '#5aff8a', spine: '#6e6450' }
}

export const DRAGON_SLOTS = {
  body: 'Scales',
  wing: 'Wing membrane',
  horn: 'Horns and claws',
  eye: 'Eyes',
  spine: 'Back spines and tail tip'
}

/** Dragons named for what they are rather than their colour, and the scales that suit them. */
const BY_NATURE: [RegExp, string][] = [
  [/(diabolic|flame|fire|lava|magma) (dragon|drake)/, 'red'],
  [/(cinder|house) (dragon|drake)/, 'copper'],
  [/(empyreal|fortune|sun) (dragon|drake)/, 'gold'],
  [/(horned|river|jungle|forest|swamp) (dragon|drake)/, 'green'],
  [/(mirage|desert|sand) (dragon|drake)/, 'brass'],
  [/(omen|phase) (dragon|drake)/, 'amethyst'],
  [/(resurrection|frost|ice|snow) (dragon|drake)/, 'white'],
  [/(adamantine|cloud) (dragon|drake)/, 'silver'],
  [/(conspirator|despair|zombie|umbral) (dragon|drake)/, 'shadow'],
  [/coral (dragon|drake)/, 'sapphire'],
  [/rune (dragon|drake)/, 'topaz'],
  [/whisper (dragon|drake)/, 'emerald'],
  [/(storm|sea|sky) (dragon|drake)/, 'blue']
]

/** Pick the preset from a monster's name ("Adult Red Dragon" → red, "Dracolich" → bone). */
export function dragonPresetFor(name: string): string | undefined {
  const n = name.toLowerCase()
  if (/dracolich|bone|skeletal|requiem/.test(n)) return 'bone'
  const other = BY_NATURE.find(([re]) => re.test(n))
  if (other) return other[1]
  if (/shadow dragon/.test(n)) return 'shadow'
  for (const k of Object.keys(DRAGON_PRESETS)) if (new RegExp(`\\b${k}\\b`).test(n)) return k
  return undefined
}

export const WYVERN_PRESETS: Record<string, Colors> = {
  forest: { body: '#5a6a34', wing: '#3e4a26', horn: '#e0d6b0', eye: '#ffd23a', spine: '#2a3216' },
  ash: { body: '#5e5a56', wing: '#3a3634', horn: '#d8d0c0', eye: '#ff6a2a', spine: '#242120' },
  dune: { body: '#a8834a', wing: '#7a5a2e', horn: '#f0e0b8', eye: '#3ac0a0', spine: '#4a3418' },
  blood: { body: '#7a1e22', wing: '#4a1014', horn: '#e8d8b8', eye: '#ffe14a', spine: '#2a0608' },
  frost: { body: '#a8c4d8', wing: '#6e90aa', horn: '#ffffff', eye: '#2a6ab0', spine: '#4a6880' }
}

