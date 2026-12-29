/**
 * Class companions seen from above, facing north: an artificer's Brass Hound (a four-legged brass and
 * steel guardian hound), the little cannons (flame cannon, bolt cannon, protector) on their little
 * legs, a druid's Flame Spirit (a living flame), and a summoned spirit (a horned guardian of
 * light, for eidolons, phantasmal creatures and guardian spirits). All drawing original.
 */

import { OUT, both, dark, f, glow, light, line, path, radial, shaggy, taper, wave, type Colors, type Drawn, type Opts } from './kit'
import { bruteArms } from './brute'

export const ARTIFICE_KINDS = ['brass-hound', 'flame-cannon', 'bolt-cannon', 'protector', 'flame-spirit', 'spirit'] as const

export const ARTIFICE_SLOTS = { body: 'Body (metal, flame or spirit)', trim: 'Trim and joints', core: 'Glowing core', dark: 'Shadows and vents' }

export const ARTIFICE_PRESETS: Record<string, Colors> = {
  brass: { body: '#b08a4a', trim: '#e8c878', core: '#6ad0ff', dark: '#3a2e20' },
  steel: { body: '#8a929e', trim: '#d0d8e2', core: '#ffb347', dark: '#2a2e34' },
  arcane: { body: '#5a4a7a', trim: '#c8b0ff', core: '#a46cff', dark: '#221a30' },
  wildfire: { body: '#ff6a1a', trim: '#ffd24a', core: '#fff3c0', dark: '#7a1e08' },
  spirit: { body: '#a8e6ff', trim: '#ffffff', core: '#e8f8ff', dark: '#3a5a7a' },
  eidolon: { body: '#c48aff', trim: '#f0e0ff', core: '#ffffff', dark: '#3a2a5a' }
}

export const ARTIFICE_OPTIONS = {
  kind: { values: ARTIFICE_KINDS, default: 'brass-hound', help: 'Brass Hound, a cannon (flame cannon, bolt cannon, protector), the Flame Spirit, or a summoned spirit' }
} as const

/** Brass Hound: a low four-legged guardian hound in riveted plates, a glowing core in its chest. */
function defender(c: Colors, ph: number): Drawn {
  const id = 'ad'
  const defs = radial(`${id}b`, c.body, { cx: '40%', cy: '30%', lift: 0.25, drop: 0.5 }) + glow(`${id}g`, c.core)
  const step = 4 * wave(ph)
  const pulse = 0.5 + 0.5 * wave(ph, 0.2)
  const s: string[] = []
  // legs: four jointed struts with flat feet
  const leg = (x: number, y: number, dx: number, dy: number): string =>
    path(`M${x - 4} ${y} L${f(x + dx - 3)} ${f(y + dy)} L${f(x + dx + 3)} ${f(y + dy)} L${x + 4} ${y} Z`, `url(#${id}b)`, OUT, 1) +
    `<circle cx="${x}" cy="${y}" r="5" fill="${c.trim}" stroke="${OUT}" stroke-width="0.9"/>` +
    `<ellipse cx="${f(x + dx)}" cy="${f(y + dy)}" rx="6" ry="4" fill="${dark(c.body, 0.3)}" stroke="${OUT}" stroke-width="0.9"/>`
  s.push(leg(74, 82, -16, -14 + step), leg(126, 82, 16, -14 - step), leg(76, 128, -16, 14 - step), leg(124, 128, 16, 14 + step))
  // the body: a rounded plated barrel with a ridge
  s.push(path('M76 72 Q100 60 124 72 Q134 104 124 136 Q100 148 76 136 Q66 104 76 72 Z', `url(#${id}b)`, OUT, 1.6))
  for (const y of [86, 102, 118]) s.push(line(`M74 ${y} Q100 ${y + 6} 126 ${y}`, dark(c.body, 0.5), 1.3))
  s.push(line('M100 70 L100 140', light(c.body, 0.3), 1.6))
  for (const [x, y] of [[80, 80], [120, 80], [80, 128], [120, 128]] as const) s.push(`<circle cx="${x}" cy="${y}" r="1.6" fill="${c.trim}"/>`)
  // the core showing through a grille on the back
  s.push(`<circle cx="100" cy="104" r="9" fill="${dark(c.dark, 0.2)}" stroke="${OUT}" stroke-width="1"/>`)
  s.push(`<circle cx="100" cy="104" r="6.5" fill="${c.core}" opacity="${f(0.6 + 0.4 * pulse)}"/>`)
  s.push(line('M93 104 H107 M100 97 V111', dark(c.dark, 0.1), 1.2))
  // the head: a blunt muzzle forward, two glowing eyes, ear-fins
  s.push(both(path('M86 58 L80 44 L92 52 Z', c.trim, OUT, 0.9)))
  s.push(path('M86 52 Q100 42 114 52 L112 68 Q100 74 88 68 Z', `url(#${id}b)`, OUT, 1.3))
  s.push(path('M91 48 Q92 30 100 28 Q108 30 109 48 L106 54 Q100 51 94 54 Z', dark(c.body, 0.15), OUT, 1.1))
  s.push(line('M95 36 H105 M94 42 H106', c.trim, 1))
  s.push(both(`<circle cx="93" cy="55" r="2.2" fill="${c.core}" opacity="${f(0.7 + 0.3 * pulse)}"/>`))
  // a short tail-strut
  s.push(path('M97 140 L95 156 L105 156 L103 140 Z', c.trim, OUT, 0.9))
  const under = `<ellipse cx="100" cy="104" rx="30" ry="30" fill="url(#${id}g)" opacity="${f(0.15 + 0.15 * pulse)}"/>`
  return { defs, body: s.join(''), under }
}

/** An Little Cannon: a squat barrel on three little legs; the muzzle shows its kind. */
function cannon(c: Colors, kind: string, ph: number): Drawn {
  const id = 'ac'
  const defs = radial(`${id}b`, c.body, { cx: '40%', cy: '30%', lift: 0.25, drop: 0.5 }) + glow(`${id}g`, c.core)
  const pulse = 0.5 + 0.5 * wave(ph, 0.1)
  const s: string[] = []
  // three splayed legs
  for (const a of [-2.5, -0.64, 1.6]) {
    const x = 100 + Math.cos(a) * 34
    const y = 112 + Math.sin(a) * 30
    s.push(line(`M100 112 L${f(x)} ${f(y)}`, OUT, 6) + line(`M100 112 L${f(x)} ${f(y)}`, c.trim, 3.6))
    s.push(`<circle cx="${f(x)}" cy="${f(y)}" r="4" fill="${dark(c.body, 0.2)}" stroke="${OUT}" stroke-width="0.8"/>`)
  }
  // the housing
  s.push(`<circle cx="100" cy="112" r="20" fill="url(#${id}b)" stroke="${OUT}" stroke-width="1.5"/>`)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    s.push(`<circle cx="${f(100 + Math.cos(a) * 16)}" cy="${f(112 + Math.sin(a) * 16)}" r="1.4" fill="${c.trim}"/>`)
  }
  if (kind === 'protector') {
    // a squat dome with a shining ward-lens on top, rings pulsing out
    s.push(`<circle cx="100" cy="108" r="14" fill="${light(c.body, 0.15)}" stroke="${OUT}" stroke-width="1.2"/>`)
    s.push(`<circle cx="100" cy="106" r="8" fill="${c.core}" opacity="${f(0.6 + 0.4 * pulse)}" stroke="${OUT}" stroke-width="0.8"/>`)
    s.push(`<circle cx="100" cy="106" r="${f(16 + 8 * pulse)}" fill="none" stroke="${c.core}" stroke-width="1.4" opacity="${f(0.6 * (1 - pulse))}"/>`)
  } else if (kind === 'bolt-cannon') {
    // a crossbow frame forward, a glowing force bolt laid in it
    s.push(path('M96 112 L96 54 L104 54 L104 112 Z', `url(#${id}b)`, OUT, 1.2))
    s.push(path('M66 78 Q100 62 134 78 L132 84 Q100 70 68 84 Z', c.trim, OUT, 1))
    s.push(line('M68 82 L100 96 L132 82', light(c.core, 0.3), 1, 'opacity="0.8"'))
    s.push(path('M100 44 L95 56 L100 100 L105 56 Z', c.core, OUT, 0.8, `opacity="${f(0.7 + 0.3 * pulse)}"`))
  } else {
    // flame cannon: a flared barrel, pilot flame flickering at the muzzle
    s.push(path('M92 112 L90 62 Q100 54 110 62 L108 112 Z', `url(#${id}b)`, OUT, 1.3))
    s.push(path('M86 62 Q100 48 114 62 L110 68 Q100 60 90 68 Z', c.trim, OUT, 1))
    for (const y of [76, 90]) s.push(line(`M91 ${y} H109`, dark(c.body, 0.5), 1.4))
    const fl = 0.6 + 0.4 * wave(ph, 0.37)
    s.push(path(shaggy(100, 50, 7 * fl, 9 * fl, 6, 0.4, 3), c.core, OUT, 0.6, `opacity="${f(0.8)}"`))
    s.push(`<ellipse cx="100" cy="51" rx="${f(3 * fl)}" ry="${f(4 * fl)}" fill="${light(c.core, 0.6)}"/>`)
  }
  const under = `<ellipse cx="100" cy="100" rx="40" ry="40" fill="url(#${id}g)" opacity="${f(0.12 + 0.12 * pulse)}"/>`
  return { defs, body: s.join(''), under }
}

/** The Flame Spirit: a living flame with ember eyes, tongues of fire licking out round it. */
function wildfire(c: Colors, ph: number): Drawn {
  const id = 'aw'
  const defs = glow(`${id}g`, c.body, c.core) + `<radialGradient id="${id}f"><stop offset="0" stop-color="${c.core}"/><stop offset="0.45" stop-color="${c.trim}"/><stop offset="1" stop-color="${c.body}"/></radialGradient>`
  const s: string[] = []
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + wave(ph, i * 0.11) * 0.2
    const len = 40 + 10 * wave(ph, i * 0.23)
    const x = 100 + Math.cos(a) * len
    const y = 100 + Math.sin(a) * len
    const b0 = [100 + Math.cos(a - 0.35) * 22, 100 + Math.sin(a - 0.35) * 22]
    const b1 = [100 + Math.cos(a + 0.35) * 22, 100 + Math.sin(a + 0.35) * 22]
    s.push(path(`M${f(b0[0])} ${f(b0[1])} Q${f(x - Math.sin(a) * 8)} ${f(y + Math.cos(a) * 8)} ${f(x)} ${f(y)} Q${f(x + Math.sin(a) * 6)} ${f(y - Math.cos(a) * 6)} ${f(b1[0])} ${f(b1[1])} Z`, i % 2 ? c.body : c.trim, dark(c.body, 0.4), 0.8))
  }
  s.push(path(shaggy(100, 100, 30, 30, 10, 0.25, ph * 6), `url(#${id}f)`, dark(c.body, 0.45), 1.2))
  s.push(path(shaggy(100, 98, 16, 16, 7, 0.3, ph * 9 + 2), light(c.core, 0.3), 'none', 0))
  s.push(both(`<ellipse cx="92" cy="92" rx="3.6" ry="2.4" fill="${c.dark}"/><circle cx="92.6" cy="91.6" r="1.1" fill="${c.core}"/>`))
  const under = `<circle cx="100" cy="100" r="62" fill="url(#${id}g)" opacity="${f(0.45 + 0.15 * wave(ph))}"/>`
  return { defs, body: s.join(''), under }
}

/**
 * A summoned spirit: a guardian of light in the shape of a warrior. Horned helm with no face, wide plates over the
 * shoulders, long clawed arms, a bright heart between the shoulder blades, and streamers where legs would be.
 */
function spirit(c: Colors, ph: number): Drawn {
  const id = 'as'
  const pulse = 0.5 + 0.5 * wave(ph, 0.2)
  const defs = glow(`${id}g`, c.body, c.core) + glow(`${id}h`, c.core) + radial(`${id}b`, c.body, { cx: '42%', cy: '34%', lift: 0.4, drop: 0.36 }) + radial(`${id}p`, c.trim, { cx: '38%', cy: '30%', lift: 0.3, drop: 0.34 })
  let trail = ''
  for (const k of [-2, 2, -1, 1, 0]) {
    const q = 7 * wave(ph, k * 0.19)
    const L = 74 - Math.abs(k) * 13
    trail += path(taper([[100 + k * 8, 104], [100 + k * 13 + q * 0.4, 104 + L * 0.4], [100 + k * 12 - q, 104 + L * 0.72], [100 + k * 17 + q, 104 + L]], 17 - Math.abs(k) * 2, 1.2), k % 2 ? dark(c.body, 0.16) : c.body, dark(c.body, 0.62), 1.2, 'opacity="0.82"') + line(`M${f(100 + k * 8)} 118 Q${f(100 + k * 13 + q * 0.3)} ${f(104 + L * 0.5)} ${f(100 + k * 13.6 - q * 0.2)} ${f(104 + L * 0.74)}`, c.core, 1.6, 'opacity="0.7"')
  }
  // veils of light like folded wings, streaming back from the shoulders
  const veil = both([0, 1, 2, 3].map((i) => path(taper([[80, 92 + i * 3], [58 - i * 1, 92 + i * 9], [42 + i * 4, 106 + i * 12], [34 + i * 9 + 3 * wave(ph, i * 0.15), 126 + i * 13]], 15 - i, 1.4), i % 2 ? c.body : light(c.body, 0.3), dark(c.body, 0.6), 1.1, 'opacity="0.72"')).join(''))
  const nails = light(c.core, 0.2)
  const arms = bruteArms({ fill: `url(#${id}b)`, skin: c.body, claw: nails, sh: [68, 88], elbow: [45, 78], hand: [55, 50], w: [22, 16, 12], nails: 15, ahead: 7, on: (e, h) => path(`M${f(e[0] - 9)} ${f(e[1] - 1)} L${f(h[0] - 9)} ${f(h[1] + 10)} L${f(h[0] + 1)} ${f(h[1] + 6)} L${f(h[0] + 7)} ${f(h[1] + 14)} L${f(e[0] + 8)} ${f(e[1] - 4)} Z`, `url(#${id}p)`, OUT, 1.2) + line(`M${f(e[0] - 1)} ${f(e[1] - 6)} L${f(h[0])} ${f(h[1] + 11)}`, c.dark, 1.2, 'opacity="0.6"') }, ph)
  const back = path('M100 74 Q124 74 134 86 Q132 104 116 114 Q108 122 100 128 Q92 122 84 114 Q68 104 66 86 Q76 74 100 74 Z', `url(#${id}b)`, OUT, 1.7) + line('M100 86 V124 M92 100 Q84 106 82 112 M108 100 Q116 106 118 112', c.dark, 1.5, 'opacity="0.5"')
  const heart = `<circle cx="100" cy="109" r="${f(15 + 3 * pulse)}" fill="url(#${id}h)" opacity="0.9"/>` + path('M100 100 L106 109 L100 119 L94 109 Z', c.core, OUT, 1.2) + path('M100 102.6 L103 109 L100 109 Z', '#fff', 'none', 0)
  // three lapped plates on each shoulder, edged with light
  const plates = both([2, 1, 0].map((i) => path(`M${88 - i * 7} ${80 + i * 1.6} Q${72 - i * 8} ${70 + i * 3} ${57 - i * 5} ${83 + i * 4} Q${60 - i * 4} ${100 + i * 2} ${78 - i * 7} ${102 + i} Q${88 - i * 7} 94 ${88 - i * 7} ${80 + i * 1.6} Z`, i % 2 ? `url(#${id}b)` : `url(#${id}p)`, OUT, 1.4)).join('') + line('M62 85 Q72 76 84 82', '#fff', 1.6, 'opacity="0.75"') + `<circle cx="72" cy="90" r="2.6" fill="${c.core}" stroke="${OUT}" stroke-width="0.9"/>`)
  const horn = both(path(taper([[90, 76], [78, 68], [72, 78], [74, 100]], 9, 1), `url(#${id}p)`, OUT, 1.3) + line('M86 72.6 L83 77 M80 71.6 L78.6 77 M76 75 L78 80 M74 82 L77.4 85', c.dark, 1, 'opacity="0.6"'))
  const helm = `<ellipse cx="102" cy="88" rx="18" ry="16" fill="#0b0806" opacity="0.34"/>` + horn + path('M100 54 Q110 60 115 72 Q117 86 108 95 Q100 101 92 95 Q83 86 85 72 Q90 60 100 54 Z', `url(#${id}p)`, OUT, 1.6) + path('M86.6 70 Q92 63 98.4 66 L97.4 71 Q91 70 87 75 Z M113.4 70 Q108 63 101.6 66 L102.6 71 Q109 70 113 75 Z', c.dark, OUT, 0.9) + both(line('M88.6 71 Q92 67.4 96.6 68.4', c.core, 2) + `<ellipse cx="92.4" cy="68.6" rx="6" ry="4" fill="${c.core}" opacity="${f(0.25 + 0.25 * pulse)}"/>`) + path('M100 57 Q103.6 74 100 97 Q96.4 74 100 57 Z', c.body, OUT, 1) + line('M89 80 Q88 88 93 92 M111 80 Q112 88 107 92', c.dark, 1.2, 'opacity="0.5"')
  let sparks = ''
  for (let i = 0; i < 9; i++) { const t = (ph + i / 9) % 1; sparks += `<circle cx="${f(100 + Math.cos(i * 2.4) * (36 + 34 * t))}" cy="${f(100 + Math.sin(i * 2.4) * (36 + 34 * t))}" r="${f(2.4 - 1.8 * t)}" fill="${c.trim}" opacity="${f(0.9 * (1 - t))}"/>` }
  const under = `<circle cx="100" cy="98" r="74" fill="url(#${id}g)" opacity="${f(0.45 + 0.15 * wave(ph))}"/>` + sparks
  return { defs, body: trail + veil + arms + back + heart + plates + helm, under, shadow: trail + veil + arms + back + helm }
}

export function drawArtifice(c: Colors, o: Opts, phase: number): Drawn {
  const kind = String(o.kind ?? 'brass-hound')
  const d = kind === 'flame-spirit' ? wildfire(c, phase) : kind === 'spirit' ? spirit(c, phase) : kind === 'brass-hound' ? defender(c, phase) : cannon(c, kind, phase)
  // Drawn small for clarity, then grown to fill the base.
  const k = kind === 'brass-hound' ? 1.3 : kind === 'flame-spirit' ? 1.25 : kind === 'spirit' ? 1.04 : 1.5
  const g = (svg: string): string => `<g transform="translate(100 104) scale(${k}) translate(-100 -104)">${svg}</g>`
  return { defs: d.defs, body: g(d.body), ...(d.under ? { under: g(d.under) } : {}), ...(d.shadow ? { shadow: g(d.shadow) } : {}) }
}

/** Which kind (and preset) suits a token's name: "Brass Hound", "Little Cannon (Flame)", "Flame Spirit". */
export function suggestArtifice(name: string): { preset: string; options: Opts } {
  const n = name.toLowerCase()
  if (/wildfire|(flame|fire) spirit/.test(n)) return { preset: 'wildfire', options: { kind: 'flame-spirit' } }
  if (/eidolon/.test(n)) return { preset: 'eidolon', options: { kind: 'spirit' } }
  if (/spirit|phantasm|guardian spirit/.test(n)) return { preset: 'spirit', options: { kind: 'spirit' } }
  if (/ballista|force|\bbolt\b/.test(n)) return { preset: 'arcane', options: { kind: 'bolt-cannon' } }
  if (/protector|\bward\b/.test(n)) return { preset: 'brass', options: { kind: 'protector' } }
  if (/cannon|flame cannon/.test(n)) return { preset: 'steel', options: { kind: 'flame-cannon' } }
  return { preset: 'brass', options: { kind: 'brass-hound' } }
}
