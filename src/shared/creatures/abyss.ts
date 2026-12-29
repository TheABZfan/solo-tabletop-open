/** The names and colours of the further demons and the mercenary fiends (drawn in fiendKin.ts). */

import { type Colors } from './kit'

export type MoreDemonKind = 'nalfeshnee' | 'dretch' | 'succubus' | 'fly' | 'ape' | 'brute'
export const MORE_DEMON_KINDS: readonly MoreDemonKind[] = ['nalfeshnee', 'dretch', 'succubus', 'fly', 'ape', 'brute']

/** Colours for the extra demons. */
export const MORE_DEMON_PRESETS: Record<string, Colors> = {
  glutton: { skin: '#7a5a52', hide: '#c8b8a0', horn: '#e8dcc0', hair: '#2a1e18', blade: '#c8c0b8', metal: '#8a7040', glow: '#ff5a2a', face: '#9a7a6a', wing: '#c8d8e0' },
  dretch: { skin: '#9a8a6a', hide: '#6a7a3a', horn: '#2a2418', hair: '#2a2418', blade: '#c8c0b8', metal: '#6a5a40', glow: '#ffd23a', face: '#9a8a6a', wing: '#c8d8e0' },
  tempter: { skin: '#c86a6a', hide: '#4a1424', horn: '#1a1010', hair: '#1a0a10', blade: '#d8d0c8', metal: '#d8b048', glow: '#ff5aa8', face: '#c86a6a', wing: '#c8d8e0' },
  fly: { skin: '#3a4a3a', hide: '#7a8a5a', horn: '#1a1a14', hair: '#1a1a14', blade: '#c8c0b8', metal: '#5a5a40', glow: '#c83a2a', face: '#b89a8a', wing: '#c8d8e0' },
  ape: { skin: '#b8682a', hide: '#7a4018', horn: '#e8dcc0', hair: '#3a1e10', blade: '#c8c0b8', metal: '#8a7040', glow: '#ffd23a', face: '#6a4a3a', wing: '#c8d8e0' },
  brute: { skin: '#6a3a2a', hide: '#3a2018', horn: '#d8c8a8', hair: '#2a1410', blade: '#c8c0b8', metal: '#d8b048', glow: '#ff3a2a', face: '#6a3a2a', wing: '#c8d8e0' }
}

export const MORE_DEMON_DEFAULT_PRESET: Record<MoreDemonKind, string> = { nalfeshnee: 'glutton', dretch: 'dretch', succubus: 'tempter', fly: 'fly', ape: 'ape', brute: 'brute' }

// ------------------------------------------------------------------ mercenary fiends (yugoloth-types, our own designs)

export type MercKind = 'mantis' | 'winged' | 'jackal' | 'grey'
export const MERC_KINDS: readonly MercKind[] = ['mantis', 'winged', 'jackal', 'grey']

export const MERC_SLOTS = { skin: 'Skin or shell', robe: 'Robe', wing: 'Wings', horn: 'Horns and claws', metal: 'Weapon and trim', glow: 'Eyes and magic' }

export const MERC_PRESETS: Record<string, Colors> = {
  mantis: { skin: '#3a5a6a', robe: '#2a3a44', wing: '#2a3a44', horn: '#1a2228', metal: '#a8a8b0', glow: '#e8ff6a' },
  winged: { skin: '#3a6a4a', robe: '#2a3a2a', wing: '#1e3a28', horn: '#c8c0a0', metal: '#9a9aa2', glow: '#ff6a2a' },
  jackal: { skin: '#a8783a', robe: '#4a1a5a', wing: '#2a1a2a', horn: '#2a1e14', metal: '#e8c040', glow: '#b07aff' },
  grey: { skin: '#a8a8b0', robe: '#3a3a42', wing: '#2a2a30', horn: '#2a2a30', metal: '#ff6ab8', glow: '#3ae0ff' }
}

export const MERC_DEFAULT_PRESET: Record<MercKind, string> = { mantis: 'mantis', winged: 'winged', jackal: 'jackal', grey: 'grey' }
