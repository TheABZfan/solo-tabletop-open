import { type Colors } from './kit'

// ------------------------------------------------------------------ tentacled psion

export const PSION_PRESETS: Record<string, Colors> = {
  mauve: { skin: '#a87a9e', robe: '#3a2a4e', eye: '#f0f0f8', psi: '#b06aff' },
  slate: { skin: '#7e9a96', robe: '#2a3a3a', eye: '#ffffff', psi: '#3ae0c0' },
  pale: { skin: '#c8c0d4', robe: '#5a1e2a', eye: '#ff4a4a', psi: '#ff6a8a' },
  void: { skin: '#5a4a7a', robe: '#14101e', eye: '#e8e0ff', psi: '#6a4aff' },
  bog: { skin: '#7a8a5a', robe: '#3a2e1e', eye: '#ffe03a', psi: '#c8ff3a' }
}

// ------------------------------------------------------------------ mummy

export const MUMMY_PRESETS: Record<string, Colors> = {
  linen: { wraps: '#d8ccaa', cloth: '#2a4a8a', gold: '#d8a83a', eye: '#3ad0ff' },
  grave: { wraps: '#9a9a82', cloth: '#3a4a3a', gold: '#8a8a6a', eye: '#7aff5a' },
  gilded: { wraps: '#e0cfa0', cloth: '#1e3a7a', gold: '#f0c040', eye: '#ffe080' },
  bog: { wraps: '#6a5a3e', cloth: '#2a2418', gold: '#9a7a3a', eye: '#ff8a2a' },
  ash: { wraps: '#5e5a56', cloth: '#7a1e1e', gold: '#b8a070', eye: '#ff3a3a' }
}

// ------------------------------------------------------------------ lich

export const LICH_PRESETS: Record<string, Colors> = {
  necrotic: { robe: '#2e2a3a', bone: '#d8ccb0', magic: '#5aff8a', crown: '#c8a83a', staff: '#3a2e22' },
  frost: { robe: '#1e2e4a', bone: '#e4e8ec', magic: '#5ad0ff', crown: '#d8e0e8', staff: '#4a5a6a' },
  blood: { robe: '#3a1014', bone: '#e0d0b8', magic: '#ff3a4a', crown: '#b8862a', staff: '#1e0e0a' },
  void: { robe: '#140e24', bone: '#c8c0d8', magic: '#a04aff', crown: '#8a7ab0', staff: '#1a1428' },
  gilded: { robe: '#4a3a1e', bone: '#efe2c4', magic: '#ffd24a', crown: '#f0c84a', staff: '#6a4a1e' }
}

// ------------------------------------------------------------------ death knight

export const DEATH_KNIGHT_PRESETS: Record<string, Colors> = {
  ember: { armour: '#2a2628', trim: '#8a6a3a', cape: '#4a0e10', blade: '#9aa0a8', fire: '#ff6a1a' },
  frost: { armour: '#3a4a5a', trim: '#a8c0d4', cape: '#1a2a44', blade: '#d8eaf8', fire: '#5ad8ff' },
  bone: { armour: '#bcb29a', trim: '#5a5040', cape: '#2a2620', blade: '#e8e0cc', fire: '#7aff5a' },
  crimson: { armour: '#5a1418', trim: '#d8a83a', cape: '#1a0a0a', blade: '#b8b0a8', fire: '#ff2a2a' },
  void: { armour: '#1a1622', trim: '#6a5a9a', cape: '#0e0a16', blade: '#8a80b0', fire: '#b04aff' }
}

// ------------------------------------------------------------------ balor (a towering fire demon)

export const BALOR_PRESETS: Record<string, Colors> = {
  fire: { skin: '#7a1e14', wing: '#3a0e0a', horn: '#2a201a', fire: '#ff5a12', core: '#ffe07a', blade: '#e8f0ff' },
  hellfire: { skin: '#2a2e4a', wing: '#14182a', horn: '#c8c8d8', fire: '#3a8aff', core: '#e8f4ff', blade: '#ffffff' },
  shadow: { skin: '#2a2424', wing: '#0e0a0a', horn: '#8a7a6a', fire: '#8a2aff', core: '#f0d8ff', blade: '#d8c8ff' },
  infernal: { skin: '#a8321e', wing: '#5a1410', horn: '#e8d8b8', fire: '#ff8a1a', core: '#fff4b0', blade: '#fff0c8' },
  plague: { skin: '#4a5a2a', wing: '#1e2a10', horn: '#d0c8a0', fire: '#9aff3a', core: '#f0ffc8', blade: '#e8ffd8' }
}

// ------------------------------------------------------------------ tarrasque (a colossal armoured reptile)

export const TARRASQUE_PRESETS: Record<string, Colors> = {
  classic: { skin: '#5a5a3a', shell: '#6e5a3a', horn: '#e8dcc0', eye: '#ffd23a' },
  obsidian: { skin: '#2a2628', shell: '#1a1618', horn: '#b8a890', eye: '#ff3a1a' },
  ancient: { skin: '#7a766a', shell: '#5e5a50', horn: '#f0ece0', eye: '#3ad8ff' },
  volcanic: { skin: '#4a2a1e', shell: '#2a1a14', horn: '#ff8a3a', eye: '#ffe07a' },
  verdant: { skin: '#3a5a2e', shell: '#2e4a2a', horn: '#d8e0b0', eye: '#ff6a2a' }
}

