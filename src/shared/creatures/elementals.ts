/**
 * The names and colours of the elementals, genies, salamander and xorn, and two of the drawings: the whirlwind and the
 * hulk of boulders. The others are in elementKin.ts and robed.ts. All original.
 */

import { OUT, TAU, dark, emberEye, f, glow, light, line, path, poly, radial, rot, taperPts, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { drawFire, drawWater } from './elementKin'

export type ElementKind = 'fire' | 'water' | 'air' | 'earth'
export const ELEMENT_KINDS: readonly ElementKind[] = ['fire', 'water', 'air', 'earth']

export function drawElemental(c: Colors, o: Opts, phase: number): Drawn {
  const kind = String(o.kind ?? 'fire') as ElementKind
  if (kind === 'fire') return drawFire(c, o, phase)
  if (kind === 'water') return drawWater(c, o, phase)
  const id = 'el'
  const defs = radial(`${id}m`, c.main, { cx: '45%', cy: '38%', r: '70%' }) + glow(`${id}g`, c.glow, c.core)
  const u: string[] = []
  u.push(`<circle cx="100" cy="100" r="${f(80 + 4 * wave(phase))}" fill="url(#${id}g)" opacity="${f(kind === 'earth' ? 0.25 : 0.5 + 0.12 * wave(phase, 0.2))}"/>`)
  const body = kind === 'air' ? air(c, o, phase, id) : earth(c, o, phase, id)
  return { defs, body, under: u.join('') }
}

/** A whirlwind: spiral arms of wind turning round an eye, dust and leaves caught in it. */
function air(c: Colors, o: Opts, phase: number, id: string): string {
  const s: string[] = []
  const spin = -phase * TAU * 0.5
  for (let k = 0; k < 5; k++) {
    const pts: Pt[] = []
    for (let i = 0; i <= 24; i++) {
      const t = i / 24
      const a = spin + (k / 5) * TAU + t * 3.4
      const r = 10 + t * 74
      pts.push([100 + Math.cos(a) * r, 100 + Math.sin(a) * r * 0.92])
    }
    s.push(path(taperPts(pts, 18, 2), k % 2 ? c.main : c.light, OUT, 0.7, 'opacity="0.72"'))
  }
  // dust and leaves whirling round
  if (o.debris !== false) {
    for (let i = 0; i < 14; i++) {
      const a = spin * 1.4 + i * 2.1
      const r = 26 + ((i * 37) % 50)
      const x = 100 + Math.cos(a) * r
      const y = 100 + Math.sin(a) * r * 0.92
      s.push(rot(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${i % 3 ? 2 : 3.4}" ry="${i % 3 ? 1.4 : 1.8}" fill="${c.dark}" stroke="${OUT}" stroke-width="0.4"/>`, (a * 180) / Math.PI, x, y))
    }
  }
  s.push(`<circle cx="100" cy="100" r="16" fill="url(#${id}m)" stroke="${OUT}" stroke-width="1" opacity="0.9"/>`)
  s.push(`<circle cx="100" cy="100" r="7" fill="${c.core}" opacity="0.9"/>`)
  s.push(emberEye(94, 90, 1.6, c.eye) + emberEye(106, 90, 1.6, c.eye))
  return s.join('')
}

/** A hulk of boulders: a cracked stone back, two great fists ahead, crystals, eyes deep in a crevice. */
function earth(c: Colors, o: Opts, phase: number, id: string): string {
  const s: string[] = []
  const rock = (cx: number, cy: number, r: number, seed: number, fill: string): string => {
    const pts: Pt[] = []
    const n = 7
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + seed
      const k = 0.78 + 0.22 * Math.abs(Math.sin(seed * 3 + i * 1.7))
      pts.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k])
    }
    const inner = pts.map(([x, y]) => [cx + (x - cx) * 0.62 - r * 0.06, cy + (y - cy) * 0.62 - r * 0.08] as Pt)
    // facets between the edge and the flat top: lit from the upper left
    const sides = pts.map((q, i) => {
      const e = pts[(i + 1) % n]
      const lit = -((q[0] + e[0]) / 2 - cx + ((q[1] + e[1]) / 2 - cy)) / (r * 1.3)
      return path(poly([q, e, inner[(i + 1) % n], inner[i]]), lit > 0 ? '#fff4dc' : '#0b0806', 'none', 0, `opacity="${f(Math.min(0.5, Math.abs(lit) * 0.4))}"`)
    })
    const edge = r > 12 ? line('M' + inner.map((q) => `${f(q[0])} ${f(q[1])}`).join(' L') + ' Z', dark(c.main, 0.5), 0.9, 'opacity="0.5"') + line(`M${f(cx - r * 0.3)} ${f(cy + r * 0.12)} l${f(r * 0.2)} ${f(r * 0.1)} l${f(-r * 0.04)} ${f(r * 0.2)} M${f(cx + r * 0.2)} ${f(cy - r * 0.3)} l${f(-r * 0.1)} ${f(r * 0.18)}`, dark(c.main, 0.55), 1.1, 'opacity="0.7"') : ''
    return path(poly(pts), fill, 'none', 0) + sides.join('') + edge + path(poly(pts), 'none', OUT, 1.5)
  }
  const stomp = 3 * wave(phase)
  // rubble behind
  for (const [x, y, r, k] of [[70, 152, 10, 1], [132, 150, 12, 2], [100, 166, 9, 3]] as number[][]) s.push(rock(x, y, r, k, dark(c.main, 0.18)))
  // arms of piled stones and the great fists
  for (const side of [-1, 1]) {
    const fy = 52 + side * stomp
    s.push(rock(100 + side * 44, 96, 16, 4 + side, `url(#${id}m)`))
    s.push(rock(100 + side * 50, 76, 15, 5 + side, `url(#${id}m)`))
    s.push(rock(100 + side * 48, fy, 21, 6 + side, `url(#${id}m)`))
    s.push(line(`M${f(100 + side * 42)} ${f(fy - 6)} L${f(100 + side * 58)} ${f(fy - 4)} M${f(100 + side * 44)} ${f(fy + 4)} L${f(100 + side * 58)} ${f(fy + 6)}`, dark(c.main, 0.45), 1.2))
  }
  // the body: a big slab with smaller stones over it
  s.push(rock(100, 108, 50, 0.3, `url(#${id}m)`))
  s.push(rock(86, 96, 18, 1.1, light(c.main, 0.08)))
  s.push(rock(116, 116, 20, 2.3, dark(c.main, 0.08)))
  s.push(line('M74 112 L92 118 L98 134 M118 88 L110 104 L124 106', dark(c.main, 0.5), 1.4))
  // crystals growing out of its back
  if (o.crystals !== false) {
    for (const [x, y, a] of [[78, 126, -20], [124, 130, 25], [104, 140, 0]] as number[][]) s.push(rot(path(`M${x - 5} ${y + 6} L${x - 3} ${y - 10} L${x} ${y - 16} L${x + 3} ${y - 10} L${x + 5} ${y + 6} Z`, c.light, OUT, 0.8) + line(`M${x} ${y - 14} L${x} ${y + 4}`, light(c.light, 0.5), 0.8), a, x, y))
  }
  // the head: a lump at the front with eyes glowing out of a crevice
  s.push(rock(100, 70, 16, 0.7, `url(#${id}m)`))
  s.push(path('M88 66 Q100 60 112 66 Q100 64 88 66 Z', '#0b0806', OUT, 0.6))
  s.push(emberEye(93, 65, 1.6, c.eye) + emberEye(107, 65, 1.6, c.eye))
  return s.join('')
}

export const ELEMENTAL_SLOTS = { main: 'Body', light: 'Bright parts (foam, flames, crystals)', dark: 'Dark parts (embers, debris)', core: 'Heart', glow: 'Glow', eye: 'Eyes' }

export const ELEMENTAL_PRESETS: Record<string, Colors> = {
  fire: { main: '#f0641a', light: '#ffb83a', dark: '#c0300e', core: '#fff4c0', glow: '#ff7a1a', eye: '#ffffff' },
  magma: { main: '#5a2418', light: '#ff7a1a', dark: '#2a120c', core: '#ffd23a', glow: '#ff4a12', eye: '#fff0a0' },
  'blue-fire': { main: '#3a7aff', light: '#9ad0ff', dark: '#1a3aa8', core: '#f0f8ff', glow: '#3a8aff', eye: '#ffffff' },
  water: { main: '#2a7ab8', light: '#bfe8ff', dark: '#1a4a7a', core: '#ffffff', glow: '#5ab8f0', eye: '#e8fbff' },
  ice: { main: '#8ac8e8', light: '#eef8ff', dark: '#4a8ab0', core: '#ffffff', glow: '#bfe8ff', eye: '#3ad0ff' },
  swamp: { main: '#4a6a4a', light: '#9ab88a', dark: '#2a3a2a', core: '#d8f0c8', glow: '#7a9a6a', eye: '#ffd23a' },
  air: { main: '#c8d8e8', light: '#f4f8ff', dark: '#7a6a52', core: '#ffffff', glow: '#d8e8f8', eye: '#3ad0ff' },
  smoke: { main: '#5a5a62', light: '#9a9aa2', dark: '#2a2a2e', core: '#d8d8e0', glow: '#7a7a82', eye: '#ff6a2a' },
  storm: { main: '#4a5a7a', light: '#a8c0e8', dark: '#2a3448', core: '#fffce0', glow: '#8aa8ff', eye: '#fff0a0' },
  earth: { main: '#7a6a52', light: '#a8e0d0', dark: '#4a3e30', core: '#ffd23a', glow: '#8a7a5a', eye: '#ffd23a' },
  stone: { main: '#8a8a88', light: '#d8c8ff', dark: '#4a4a48', core: '#ffffff', glow: '#9a9a98', eye: '#3ad0ff' },
  mud: { main: '#5a4430', light: '#8a7458', dark: '#3a2a1e', core: '#c8a878', glow: '#6a5038', eye: '#ffd23a' }
}

export const ELEMENTAL_DEFAULT_PRESET: Record<ElementKind, string> = { fire: 'fire', water: 'water', air: 'air', earth: 'earth' }

// ------------------------------------------------------------------ genie

export type GenieKind = 'djinni' | 'efreeti' | 'dao' | 'marid'
export const GENIE_KINDS: readonly GenieKind[] = ['djinni', 'efreeti', 'dao', 'marid']

export const GENIE_SLOTS = { skin: 'Skin', cloth: 'Turban and sash', accent: 'Jewels', whirl: 'Whirl of its element', blade: 'Scimitar', hair: 'Topknot', horn: 'Horns (efreeti)', eye: 'Eyes' }

export const GENIE_PRESETS: Record<string, Colors> = {
  djinni: { skin: '#5a8ac8', cloth: '#e8e0c8', accent: '#e8c040', whirl: '#d8e8f4', blade: '#e8f0ff', hair: '#1a1a2a', horn: '#2a2a3a', eye: '#ffffff' },
  efreeti: { skin: '#b0321e', cloth: '#2a1a1a', accent: '#ffb83a', whirl: '#ff6a1a', blade: '#f0e0c8', hair: '#1a0a08', horn: '#1a1410', eye: '#ffe07a' },
  dao: { skin: '#8a6a3a', cloth: '#4a3a2a', accent: '#e8c040', whirl: '#8a7458', blade: '#d8d0c0', hair: '#2a1e14', horn: '#2a2018', eye: '#ffd23a' },
  marid: { skin: '#2a8a8a', cloth: '#e8f0f4', accent: '#f0d8a0', whirl: '#3ab0d8', blade: '#e8fbff', hair: '#0a2a3a', horn: '#1a3a3a', eye: '#ffffff' }
}

export const GENIE_DEFAULT_PRESET: Record<GenieKind, string> = { djinni: 'djinni', efreeti: 'efreeti', dao: 'dao', marid: 'marid' }

// ------------------------------------------------------------------ salamander

export const SALAMANDER_SLOTS = { skin: 'Scales', belly: 'Belly and claws', fire: 'Flames', core: 'Hottest flame and eyes', metal: 'Spear' }

export const SALAMANDER_PRESETS: Record<string, Colors> = {
  fire: { skin: '#b8401a', belly: '#f0a040', fire: '#ff6a12', core: '#ffe890', metal: '#d8c8a8' },
  ember: { skin: '#4a2418', belly: '#c85a1a', fire: '#ff4a12', core: '#ffd23a', metal: '#a89a88' },
  white: { skin: '#e8d8b0', belly: '#ffffff', fire: '#ffd86a', core: '#ffffff', metal: '#f0e8d8' },
  blue: { skin: '#2a4a8a', belly: '#5a8ad8', fire: '#3a8aff', core: '#e8f4ff', metal: '#c8d8f0' }
}

// ------------------------------------------------------------------ xorn

export const XORN_SLOTS = { hide: 'Stony hide', claw: 'Claws', teeth: 'Teeth', eye: 'Eyes', gem: 'Gems in its mouth' }

export const XORN_PRESETS: Record<string, Colors> = {
  granite: { hide: '#8a7a6a', claw: '#2a2420', teeth: '#e8e0c8', eye: '#ffd23a', gem: '#3ae0a0' },
  slate: { hide: '#5a6068', claw: '#1a1c20', teeth: '#e0e0e0', eye: '#ff8a2a', gem: '#e83a5a' },
  sandstone: { hide: '#b8885a', claw: '#3a2418', teeth: '#f0e8d0', eye: '#ffffff', gem: '#3a8aff' },
  obsidian: { hide: '#2e2a30', claw: '#c8c0d0', teeth: '#d8d0e0', eye: '#b04aff', gem: '#ffd23a' }
}
