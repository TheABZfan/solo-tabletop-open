/** The names and colours of the demons, devils, imps, quasits and mephits (drawn in fiendKin.ts). */

import { MORE_DEMON_DEFAULT_PRESET, MORE_DEMON_KINDS, MORE_DEMON_PRESETS, type MoreDemonKind } from './abyss'
import { type Colors } from './kit'

// ------------------------------------------------------------------ demons

export type DemonKind = 'marilith' | 'glabrezu' | 'vrock' | 'hezrou' | MoreDemonKind
export const DEMON_KINDS: readonly DemonKind[] = ['marilith', 'glabrezu', 'vrock', 'hezrou', ...MORE_DEMON_KINDS]

export const DEMON_SLOTS = { skin: 'Skin', hide: 'Scales, feathers or warts', horn: 'Horns, claws and beak', hair: 'Hair', blade: 'Blades', metal: 'Gold and armour', glow: 'Eyes and glow', face: 'Face (fly, ape)', wing: 'Glassy wings (fly)' }

export const DEMON_PRESETS: Record<string, Colors> = {
  abyssal: { skin: '#8a3a2a', hide: '#5a2a2a', horn: '#2a1e18', hair: '#1a1010', blade: '#d8d0c8', metal: '#b89040', glow: '#ff6a2a', face: '#8a3a2a', wing: '#c8d8e0' },
  serpent: { skin: '#5a8a5a', hide: '#2e5a3a', horn: '#1e2a1a', hair: '#140e0a', blade: '#e0e0e8', metal: '#c8a040', glow: '#ff3a3a', face: '#5a8a5a', wing: '#c8d8e0' },
  vulture: { skin: '#7a6a62', hide: '#3a302e', horn: '#c8b890', hair: '#2a2020', blade: '#c8c0b8', metal: '#8a7040', glow: '#ff4a2a', face: '#7a6a62', wing: '#c8d8e0' },
  toad: { skin: '#6a7a3a', hide: '#8a7a3a', horn: '#2a2418', hair: '#2a2418', blade: '#c8c0b8', metal: '#8a7a40', glow: '#ffd23a', face: '#6a7a3a', wing: '#c8d8e0' },
  void: { skin: '#3a2e4a', hide: '#1e1828', horn: '#c8b8e8', hair: '#0a0810', blade: '#d8c8ff', metal: '#8a7aa8', glow: '#b04aff', face: '#3a2e4a', wing: '#c8d8e0' },
  ...MORE_DEMON_PRESETS
}

/** The colours that suit each kind (when the GM picks no preset). */
export const DEMON_DEFAULT_PRESET: Record<DemonKind, string> = { marilith: 'serpent', glabrezu: 'abyssal', vrock: 'vulture', hezrou: 'toad', ...MORE_DEMON_DEFAULT_PRESET }

// ------------------------------------------------------------------ devils

export type DevilKind = 'horned' | 'barbed' | 'bone' | 'bearded' | 'chain' | 'ice' | 'spined' | 'legion' | 'courtier' | 'lemure' | 'pit'
export const DEVIL_KINDS: readonly DevilKind[] = ['horned', 'barbed', 'bone', 'bearded', 'chain', 'ice', 'spined', 'legion', 'courtier', 'lemure', 'pit']

export const DEVIL_SLOTS = { skin: 'Skin', hide: 'Carapace, tail or bone', wing: 'Wings', horn: 'Horns, claws and barbs', hair: 'Beard', metal: 'Weapon and chains', glow: 'Eyes and glow' }

export const DEVIL_PRESETS: Record<string, Colors> = {
  infernal: { skin: '#9a2a1e', hide: '#6a1a14', wing: '#4a120e', horn: '#e0d0b0', hair: '#2a1410', metal: '#8a8a92', glow: '#ffb03a' },
  barbed: { skin: '#b0482a', hide: '#7a2a1a', wing: '#4a1a10', horn: '#f0e0c0', hair: '#2a1410', metal: '#8a8a92', glow: '#ffe03a' },
  bone: { skin: '#c8bca0', hide: '#a89c80', wing: '#5a5044', horn: '#3a3028', hair: '#2a2420', metal: '#8a8070', glow: '#ff3a2a' },
  bearded: { skin: '#7a3a2a', hide: '#4a2418', wing: '#3a1810', horn: '#2a1e18', hair: '#3a1e14', metal: '#9a9aa2', glow: '#ff6a2a' },
  chain: { skin: '#a88a7a', hide: '#6a5a50', wing: '#3a302a', horn: '#3a302a', hair: '#2a2420', metal: '#6a6a72', glow: '#ff3a3a' },
  ice: { skin: '#a8c8e0', hide: '#5a8ab0', wing: '#3a5a7a', horn: '#e8f4ff', hair: '#2a3a4a', metal: '#d8eaff', glow: '#3ad0ff' },
  spined: { skin: '#8a4a2a', hide: '#5a2a18', wing: '#5a2418', horn: '#e8d8a8', hair: '#2a1410', metal: '#8a8a92', glow: '#ffd23a' },
  legion: { skin: '#5a3a34', hide: '#3a2420', wing: '#2a1a18', horn: '#8a7a6a', hair: '#1a1010', metal: '#4e4e5a', glow: '#ff3a2a' },
  courtier: { skin: '#b85a4a', hide: '#2a1424', wing: '#3a1424', horn: '#1a1010', hair: '#1a1010', metal: '#d8b048', glow: '#ff5a8a' },
  lemure: { skin: '#c07a72', hide: '#7a4a4a', wing: '#5a3030', horn: '#4a2a2a', hair: '#3a2020', metal: '#6a5a5a', glow: '#ffb03a' },
  pit: { skin: '#a8281a', hide: '#5a1410', wing: '#3a0e0a', horn: '#2a201a', hair: '#1a0e0a', metal: '#5a5a62', glow: '#ffd23a' }
}

export const DEVIL_DEFAULT_PRESET: Record<DevilKind, string> = { horned: 'infernal', barbed: 'barbed', bone: 'bone', bearded: 'bearded', chain: 'chain', ice: 'ice', spined: 'spined', legion: 'legion', courtier: 'courtier', lemure: 'lemure', pit: 'pit' }

// ------------------------------------------------------------------ little fiends and mephits

export type ImpKind = 'imp' | 'quasit' | 'mephit'
export const IMP_KINDS: readonly ImpKind[] = ['imp', 'quasit', 'mephit']

export const IMP_SLOTS = { skin: 'Skin', wing: 'Wings', horn: 'Horns and claws', eye: 'Eyes', glow: 'Element (mephits)' }

export const IMP_PRESETS: Record<string, Colors> = {
  imp: { skin: '#a8321e', wing: '#5a1410', horn: '#2a1a14', eye: '#ffd23a', glow: '#ff6a2a' },
  quasit: { skin: '#5a8a3a', wing: '#2a4a1a', horn: '#1e1a10', eye: '#ff3a3a', glow: '#9aff3a' },
  fire: { skin: '#d8501a', wing: '#8a2a0a', horn: '#2a1a10', eye: '#fff0a0', glow: '#ff8a1a' },
  ice: { skin: '#a8d8f0', wing: '#5a9ac0', horn: '#e8f8ff', eye: '#ffffff', glow: '#bfe8ff' },
  mud: { skin: '#6a5038', wing: '#4a3624', horn: '#2a1e14', eye: '#ffd23a', glow: '#7a5a38' },
  smoke: { skin: '#5a5a5e', wing: '#3a3a3e', horn: '#1e1e22', eye: '#ff6a2a', glow: '#9a9aa2' },
  steam: { skin: '#d8e0e8', wing: '#a8b8c8', horn: '#6a7a8a', eye: '#3ad0ff', glow: '#f0f4f8' },
  magma: { skin: '#3a2420', wing: '#2a1814', horn: '#ff8a1a', eye: '#fff0a0', glow: '#ff5a12' },
  dust: { skin: '#b8a078', wing: '#8a7458', horn: '#4a3a28', eye: '#ffffff', glow: '#d8c8a0' }
}

export const IMP_DEFAULT_PRESET: Record<ImpKind, string> = { imp: 'imp', quasit: 'quasit', mephit: 'fire' }
