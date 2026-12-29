import { type Colors } from './kit'

// ------------------------------------------------------------------ eye tyrant (a floating orb of eyes)

export const EYE_TYRANT_PRESETS: Record<string, Colors> = {
  flesh: { body: '#7a4a5e', hide: '#5a3044', sclera: '#f2e6c4', iris: '#3ac08a', mouth: '#2a0e14' },
  deep: { body: '#3e5a4a', hide: '#26382e', sclera: '#f0ecd0', iris: '#e8402a', mouth: '#120a08' },
  stone: { body: '#6e6a62', hide: '#4a4640', sclera: '#e8e2cc', iris: '#e0b030', mouth: '#1a1410' },
  crimson: { body: '#8e2a2a', hide: '#5e1616', sclera: '#f6e8c8', iris: '#2a2a2a', mouth: '#200606' },
  void: { body: '#2e2446', hide: '#1a142c', sclera: '#d8d0f0', iris: '#b040ff', mouth: '#06040c' },
  bone: { body: '#c8bea2', hide: '#8e866e', sclera: '#1a1814', iris: '#5aff8a', mouth: '#0e0c08' }
}

// ------------------------------------------------------------------ frost burrower (a long, many-legged ice worm with a furnace back)

export const BURROWER_PRESETS: Record<string, Colors> = {
  frost: { shell: '#c9dbe6', plate: '#8fb0c6', heat: '#ff6a1e', core: '#ffe07a', leg: '#5e7a8e' },
  ember: { shell: '#5a3a2e', plate: '#3a241c', heat: '#ff4a12', core: '#ffd04a', leg: '#2a1a12' },
  abyss: { shell: '#3a3450', plate: '#241e36', heat: '#a040ff', core: '#f0c8ff', leg: '#181428' },
  sand: { shell: '#c8aa76', plate: '#9a7e4e', heat: '#ff8a2a', core: '#fff0a0', leg: '#6a5232' },
  glacier: { shell: '#e8f4fa', plate: '#a8d0e8', heat: '#3ad0ff', core: '#e8ffff', leg: '#7a9ab0' }
}

// ------------------------------------------------------------------ yeti (a big shaggy mountain ape)

export const YETI_PRESETS: Record<string, Colors> = {
  snow: { fur: '#e6e4dc', shade: '#7f90a6', skin: '#5e6f86', claw: '#2a2622', horn: '#d8d0b8', eye: '#9fe4ff' },
  grey: { fur: '#9a9892', shade: '#55534e', skin: '#3e3c3a', claw: '#1a1816', horn: '#cfc6ae', eye: '#ffd24a' },
  brown: { fur: '#7a5a3e', shade: '#4a3424', skin: '#3a2a20', claw: '#1a120c', horn: '#d8c8a0', eye: '#ffb03a' },
  glacier: { fur: '#d4ecf6', shade: '#6aa0c4', skin: '#3e6a8e', claw: '#1e2e3e', horn: '#ffffff', eye: '#3ad8ff' },
  black: { fur: '#2e2c2e', shade: '#0e0c0e', skin: '#1e1c1e', claw: '#d8d0c0', horn: '#bdb39a', eye: '#ff3a2a' }
}

// ------------------------------------------------------------------ owlbear (a bear with an owl's face and feathers)

export const OWLBEAR_PRESETS: Record<string, Colors> = {
  brown: { fur: '#6e4a2e', feather: '#8a6a44', face: '#d8c49a', beak: '#e0c060', claw: '#2a2218', eye: '#ffb81a' },
  snowy: { fur: '#d8d4c8', feather: '#ecebe4', face: '#ffffff', beak: '#3a3a3a', claw: '#3a3430', eye: '#ffd21a' },
  grey: { fur: '#5e5c58', feather: '#86837c', face: '#c8c2b4', beak: '#d8c070', claw: '#1a1816', eye: '#ff8a1a' },
  black: { fur: '#2a2624', feather: '#3e3834', face: '#8a7a66', beak: '#c8a040', claw: '#d8d0c0', eye: '#ff3a1a' },
  autumn: { fur: '#8a3e1e', feather: '#c0782e', face: '#f0d8a8', beak: '#4a3a24', claw: '#2a1a0e', eye: '#ffe03a' }
}

// ------------------------------------------------------------------ giant spider

export const SPIDER_PRESETS: Record<string, Colors> = {
  black: { body: '#2a2426', mark: '#c0281e', fang: '#d8c8a8', eye: '#ff3a2a' },
  brown: { body: '#5e4430', mark: '#d8b878', fang: '#efe0c0', eye: '#1a1410' },
  phase: { body: '#2e4a7a', mark: '#a8e0ff', fang: '#e8f0ff', eye: '#7af0ff' },
  ice: { body: '#c8dce8', mark: '#4a7aa0', fang: '#ffffff', eye: '#1a3a6a' },
  venom: { body: '#2e4a1e', mark: '#d8e83a', fang: '#e8f0c8', eye: '#ffe03a' },
  bone: { body: '#d8ccb0', mark: '#4a3a2a', fang: '#2a2018', eye: '#aa1a1a' }
}

// ------------------------------------------------------------------ hydra

export const HYDRA_PRESETS: Record<string, Colors> = {
  green: { body: '#3e6a3a', frill: '#a83a2a', eye: '#ffe03a', claw: '#d8d0b0' },
  swamp: { body: '#5a5a34', frill: '#7a8a3a', eye: '#ff8a1a', claw: '#cfc6a0' },
  red: { body: '#8a2a1e', frill: '#e8a03a', eye: '#ffffff', claw: '#e8d8b8' },
  black: { body: '#2a2a2e', frill: '#6a2a8a', eye: '#3aff8a', claw: '#b8ae96' },
  sea: { body: '#2a5a6e', frill: '#3ab0a0', eye: '#ffe03a', claw: '#e0e8e8' }
}

// ------------------------------------------------------------------ great worm (a vast burrowing worm)

export const WORM_PRESETS: Record<string, Colors> = {
  purple: { body: '#5e3a7a', plate: '#2e1a40', mouth: '#7a1a2a', teeth: '#efe6cf' },
  sand: { body: '#b8955e', plate: '#6e5434', mouth: '#5a1e14', teeth: '#fff4dc' },
  stone: { body: '#6e6a62', plate: '#3a3834', mouth: '#2a1410', teeth: '#e8e0cc' },
  frost: { body: '#a8c8dc', plate: '#5e86a4', mouth: '#2a3a5a', teeth: '#ffffff' },
  flesh: { body: '#b06a6a', plate: '#6a2e2e', mouth: '#3a0808', teeth: '#f8ecd8' }
}

// ------------------------------------------------------------------ gelatinous cube

export const CUBE_PRESETS: Record<string, Colors> = {
  green: { jelly: '#5ec46a' },
  clear: { jelly: '#a8d8d0' },
  blue: { jelly: '#4a8ae0' },
  amber: { jelly: '#e0a02a' },
  black: { jelly: '#2a2a34' },
  crimson: { jelly: '#c83a4a' }
}

// ------------------------------------------------------------------ troll

export const TROLL_PRESETS: Record<string, Colors> = {
  green: { skin: '#5a7a3e', wart: '#3e5a2a', hair: '#2a2a1e', claw: '#d8ccb0', cloth: '#6a5a3e', eye: '#ffd23a' },
  rock: { skin: '#7a766c', wart: '#5a5650', hair: '#3a3834', claw: '#e0d8c8', cloth: '#4a3e30', eye: '#ff8a2a' },
  ice: { skin: '#9ab8cc', wart: '#6e90aa', hair: '#e8f0f4', claw: '#ffffff', cloth: '#5a6a7a', eye: '#3ae0ff' },
  rot: { skin: '#4a5a3a', wart: '#7a6a2a', hair: '#1a1a14', claw: '#b8a888', cloth: '#3a2e22', eye: '#c8ff3a' },
  sea: { skin: '#3a6a6a', wart: '#2a4a4e', hair: '#4a7a3a', claw: '#e0e8d8', cloth: '#2a3a3a', eye: '#ffe03a' }
}

// ------------------------------------------------------------------ giant

export const GIANT_PRESETS: Record<string, Colors> = {
  hill: { skin: '#b88a64', clothes: '#6e5434', hair: '#4a3420', weapon: '#7a5a34' },
  stone: { skin: '#8e8a80', clothes: '#5e5a52', hair: '#3a3834', weapon: '#6e6a62' },
  frost: { skin: '#b8d0e0', clothes: '#6e7e8e', hair: '#e8eef4', weapon: '#a8b8c8' },
  fire: { skin: '#3a2e2a', clothes: '#7a2a1a', hair: '#e8641e', weapon: '#3a3a3e' },
  cloud: { skin: '#e0d4e8', clothes: '#7e8ec0', hair: '#f4f4f8', weapon: '#c8ccd8' },
  storm: { skin: '#7a9aa8', clothes: '#2a4a6a', hair: '#d8e4ec', weapon: '#b8c4d0' },
  ogre: { skin: '#8a8a5a', clothes: '#5a4632', hair: '#2a2418', weapon: '#6a4a2a' },
  empyrean: { skin: '#e0b878', clothes: '#f0ead8', hair: '#ffd86a', weapon: '#f0c040' },
  marsh: { skin: '#6a7a5a', clothes: '#4a4a34', hair: '#2a3a24', weapon: '#6a5a3a' },
  shadow: { skin: '#5a5662', clothes: '#2a2632', hair: '#18161e', weapon: '#6a6a78' },
  rune: { skin: '#a85a3a', clothes: '#3a3a44', hair: '#e8d8b0', weapon: '#c8a04a' },
  desert: { skin: '#c08a4a', clothes: '#d8c090', hair: '#2a1c14', weapon: '#b8a070' },
  ash: { skin: '#8a8a8c', clothes: '#4a4040', hair: '#5a5656', weapon: '#5a5a60' },
  tomb: { skin: '#c8c4b0', clothes: '#4a4452', hair: '#e8e4d8', weapon: '#8a8a92' },
  sea: { skin: '#5a8a94', clothes: '#2e5a62', hair: '#3a6a4a', weapon: '#a8b8b0' },
  'blue-oni': { skin: '#3a5aa0', clothes: '#8a2a2a', hair: '#141018', weapon: '#3a3a42' },
  'red-oni': { skin: '#b03a2a', clothes: '#3a2a4a', hair: '#141018', weapon: '#3a3a42' },
  bone: { skin: '#d8ccac', clothes: '#5a4e3e', hair: '#3a3228', weapon: '#7a7468' }
}

// ------------------------------------------------------------------ tentacle horror (kraken-like)

export const TENTACLE_PRESETS: Record<string, Colors> = {
  deep: { body: '#2a4a6e', sucker: '#c8d8e8', spots: '#1a2e46', eye: '#ffe03a' },
  abyssal: { body: '#7a1e2a', sucker: '#f0c8c8', spots: '#4a0e16', eye: '#3aff8a' },
  bone: { body: '#d8ccb4', sucker: '#8a6a5a', spots: '#a8987c', eye: '#1a1a1a' },
  ink: { body: '#1e1a24', sucker: '#6a5a8a', spots: '#3a2e4a', eye: '#ff3a3a' },
  coral: { body: '#d0603e', sucker: '#fff0d8', spots: '#8a2e1e', eye: '#2a6aff' }
}

