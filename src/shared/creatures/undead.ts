/** The names and colours of the bodiless undead and the nagas (drawn in robed.ts and elementKin.ts), and the will-o'-wisp. */

import { dark, f, glow, wave, type Colors, type Drawn, type Opts } from './kit'

// ------------------------------------------------------------------ spirits

export type SpiritKind = 'ghost' | 'wraith' | 'specter' | 'banshee' | 'shadow'
export const SPIRIT_KINDS: readonly SpiritKind[] = ['ghost', 'wraith', 'specter', 'banshee', 'shadow']

export const SPIRIT_SLOTS = { shroud: 'Shroud and body', hair: 'Hair', hand: 'Hands and face', chain: 'Chains and crown', eye: 'Eyes', glow: 'Glow and wail' }

export const SPIRIT_PRESETS: Record<string, Colors> = {
  ghost: { shroud: '#c8e4f0', hair: '#e8f4fa', hand: '#d8eef8', chain: '#8a9aa2', eye: '#9ae8ff', glow: '#9ae0ff' },
  wraith: { shroud: '#1e1a22', hair: '#0e0c10', hand: '#3a3440', chain: '#8a7a5a', eye: '#ff3a2a', glow: '#5a1a2a' },
  specter: { shroud: '#7a9a8a', hair: '#a8c8b8', hand: '#b8d8c8', chain: '#6a7a70', eye: '#e8fff0', glow: '#8affc0' },
  banshee: { shroud: '#c8e0d0', hair: '#e8f0e0', hand: '#e0f0e8', chain: '#8a9a8a', eye: '#ffffff', glow: '#b0ffd8' },
  shadow: { shroud: '#0a0810', hair: '#0a0810', hand: '#14101a', chain: '#2a2430', eye: '#c8c0ff', glow: '#2a1a3a' },
  grave: { shroud: '#8a8a7a', hair: '#b8b8a8', hand: '#c8c8b0', chain: '#5a5a4a', eye: '#ffd23a', glow: '#c8c890' }
}

export const SPIRIT_DEFAULT_PRESET: Record<SpiritKind, string> = { ghost: 'ghost', wraith: 'wraith', specter: 'specter', banshee: 'banshee', shadow: 'shadow' }

// ------------------------------------------------------------------ flameskull

export const FLAMESKULL_SLOTS = { bone: 'Bone', fire: 'Flames', core: 'Hottest flame and eyes' }

export const FLAMESKULL_PRESETS: Record<string, Colors> = {
  green: { bone: '#e4dcc4', fire: '#3ae05a', core: '#e0ffd0' },
  hellfire: { bone: '#d8c8b0', fire: '#ff5a12', core: '#fff0a0' },
  blue: { bone: '#d8dce4', fire: '#3a8aff', core: '#e8f4ff' },
  violet: { bone: '#c8c0b8', fire: '#a04aff', core: '#f0d8ff' }
}

// ------------------------------------------------------------------ will-o'-wisp

export function drawWisp(c: Colors, o: Opts, phase: number): Drawn {
  const id = 'wi'
  const defs = glow(`${id}g`, c.glow, c.core) + glow(`${id}c`, c.core, '#ffffff')
  const pulse = 1 + 0.12 * wave(phase)
  const dx = 6 * wave(phase, 0.1)
  const dy = 4 * wave(phase * 2, 0.3)
  const u = `<circle cx="${f(100 + dx)}" cy="${f(100 + dy)}" r="${f(82 * pulse)}" fill="url(#${id}g)" opacity="0.5"/>`
  const s: string[] = []
  // a fading trail of motes behind it
  if (o.trail !== false) for (let i = 1; i <= 6; i++) s.push(`<circle cx="${f(100 - dx * 0.5 + 4 * wave(phase, i * 0.15))}" cy="${f(100 + dy + 14 + i * 10)}" r="${f(7 - i)}" fill="${c.glow}" opacity="${f(0.7 - i * 0.1)}"/>`)
  s.push(`<circle cx="${f(100 + dx)}" cy="${f(100 + dy)}" r="${f(40 * pulse)}" fill="url(#${id}g)"/>`)
  s.push(`<circle cx="${f(100 + dx)}" cy="${f(100 + dy)}" r="${f(18 * pulse)}" fill="url(#${id}c)"/>`)
  // the faintest face in the light (wicked ones only)
  if (o.face) s.push(`<g opacity="${f(0.35 + 0.25 * wave(phase, 0.6))}"><circle cx="${f(94 + dx)}" cy="${f(94 + dy)}" r="2" fill="${dark(c.glow, 0.6)}"/><circle cx="${f(106 + dx)}" cy="${f(94 + dy)}" r="2" fill="${dark(c.glow, 0.6)}"/><path d="M${f(93 + dx)} ${f(104 + dy)} Q${f(100 + dx)} ${f(110 + dy)} ${f(107 + dx)} ${f(104 + dy)}" fill="none" stroke="${dark(c.glow, 0.6)}" stroke-width="1.4"/></g>`)
  return { defs, body: s.join(''), under: u, shadow: '' }
}

export const WISP_SLOTS = { glow: 'Light', core: 'Heart of the light' }

export const WISP_PRESETS: Record<string, Colors> = {
  pale: { glow: '#9ad8ff', core: '#f0faff' },
  marsh: { glow: '#9aff6a', core: '#f0ffe0' },
  amber: { glow: '#ffb83a', core: '#fff4d0' },
  violet: { glow: '#b07aff', core: '#f4e8ff' }
}

// ------------------------------------------------------------------ naga

export const NAGA_SLOTS = { scale: 'Scales (or bone)', pattern: 'Pattern and hood', face: 'Face', hair: 'Hair', eye: 'Eyes', glow: 'Glow and crown' }

export const NAGA_PRESETS: Record<string, Colors> = {
  guardian: { scale: '#c8a040', pattern: '#3a8a6a', face: '#d8b888', hair: '#2a1e14', eye: '#ffffff', glow: '#ffe890' },
  spirit: { scale: '#2a2a3a', pattern: '#8a2a4a', face: '#9a8aa0', hair: '#0e0c14', eye: '#ff3a5a', glow: '#8a3aff' },
  bone: { scale: '#d8ceb4', pattern: '#8a8270', face: '#e4dcc4', hair: '#3a3428', eye: '#7aff5a', glow: '#5a8a3a' },
  water: { scale: '#3a8aa8', pattern: '#e8f0f4', face: '#a8d8e0', hair: '#1a3a4a', eye: '#ffffff', glow: '#9ae0ff' }
}

