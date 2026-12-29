/**
 * Kit for people sprites: weapons, shields (shapes, sizes, painted faces and marks), gear worn on the
 * back (quivers, packs, bedrolls, a sheathed blade, a slung shield) and helm crests. Drawn top-down,
 * facing north, in the person's 200 × 200 box, like the rest of people.ts. All shapes are original.
 */

import { EMBLEMS } from '../emblems'
import { OUT, both, dark, f, light, line, mix, path, rot, spikes, taper, wave } from './kit'
import type { Colors, Pt } from './kit'
import { ARSENAL_OFFHAND, ARSENAL_ONE_HANDED, ARSENAL_WEAPONS, arsenalOf } from './arsenal'
import { CHATTELS, CHATTEL_OFFHAND, CHATTEL_ONE_HANDED, chattelOf } from './chattels'
import { brushCrest } from './headgear'
import { LEGION_OFFHAND, LEGION_ONE_HANDED, LEGION_SHAFTS, LEGION_WEAPONS, SCUTUM, legionWeapon, marchingPack, scutumBoss, wingedFace } from './legion'

export const PEOPLE_WEAPONS = [
  'greatsword', 'rimebrand', 'longsword', 'shortsword', 'rapier', 'scimitar', 'dagger',
  'handaxe', 'battleaxe', 'greataxe', 'warhammer', 'maul', 'morningstar', 'mace', 'flail', 'club', 'sickle',
  'glaive', 'halberd', 'spear', 'trident', 'staff', 'wand', 'bow', 'longbow', 'crossbow',
  'torch', 'pitchfork', 'basket', 'sack', 'lantern', 'broom', 'book',
  ...ARSENAL_WEAPONS,
  ...LEGION_WEAPONS,
  ...CHATTELS,
  'none'
] as const

/** Weapons that fit in one hand (and so can go in the left hand too, as an off-hand weapon). */
export const ONE_HANDED = ['longsword', 'shortsword', 'rapier', 'scimitar', 'dagger', 'handaxe', 'battleaxe', 'warhammer', 'morningstar', 'mace', 'flail', 'club', 'sickle', 'wand', 'torch', 'lantern', ...ARSENAL_ONE_HANDED, ...LEGION_ONE_HANDED, ...CHATTEL_ONE_HANDED] as const
export const OFFHAND = ['none', 'dagger', 'shortsword', 'scimitar', 'rapier', 'handaxe', 'mace', 'club', 'sickle', 'wand', 'torch', 'lantern', 'longsword', ...ARSENAL_OFFHAND, ...LEGION_OFFHAND, ...CHATTEL_OFFHAND] as const

/** What leaves no hand for a shield on the arm (the shield is slung on the back instead). */
export function twoHanded(weapon: string): boolean {
  // a spear, a trident or a standard goes in one hand when there is a shield on the other arm
  return !(ONE_HANDED as readonly string[]).includes(weapon) && !['none', 'book', 'spear', 'trident', 'javelin', ...LEGION_SHAFTS].includes(weapon)
}

/** Two-handed things that can still be held in one hand (the oneHanded option); a bow always needs both. */
export function canOneHand(weapon: string): boolean {
  return twoHanded(weapon) && !['bow', 'longbow'].includes(weapon)
}

/**
 * A two-handed hold moved into the right hand alone: the weapon shifts so its upper grip sits in the right
 * fist, carried forward like a one-handed weapon, and the left hand is free (for a shield or a second weapon).
 */
export function inOneHand(two: Hold, leftBusy: boolean): Hold {
  const R: Pt = leftBusy ? [128, 74] : [128, 76]
  const L: Pt = leftBusy ? [74, 72] : [76, 96]
  const dx = R[0] - two.hands[1][0]
  const dy = R[1] - two.hands[1][1]
  return {
    ...two,
    w: `<g transform="translate(${f(dx)} ${f(dy)})">${two.w}</g>`,
    hands: [L, R],
    pivot: R,
    turn: 6,
    glowAt: two.glowAt ? [[two.glowAt[0][0] + dx, two.glowAt[0][1] + dy], two.glowAt[1], two.glowAt[2]] : undefined
  }
}

export const SHIELDS = ['none', 'heater', 'kite', 'round', 'targe', 'buckler', 'tower', 'oval', 'scutum', 'floating'] as const
export const SHIELD_SIZES = ['small', 'normal', 'large'] as const
export const SHIELD_FACES = ['auto', 'steel', 'wood', 'leather', 'painted', 'halved', 'quartered', 'diagonal', 'chevron', 'band', 'cross', 'saltire', 'bordure', 'checky', 'winged'] as const
export const BACK_GEAR = ['auto', 'none', 'quiver', 'pack', 'bedroll', 'scabbard', 'marching-pack'] as const
export const CRESTS = ['none', 'plume', 'ridge', 'horns', 'wings', 'brush', 'crosswise'] as const
export const PAULDRONS = ['auto', 'layered', 'round', 'spiked', 'none'] as const
/** Marks for cloaks and shields: the old five, then every company symbol. */
export const MARKS = ['none', 'hand', 'sun', 'horn', 'star', 'kettle', ...Object.keys(EMBLEMS).filter((k) => !['hand', 'horn'].includes(k))] as const

/** Small marks in a colour, centred on cx, cy, about r across (old person marks, then company symbols). */
export function markSvg(kind: string, cx: number, cy: number, r: number, fill: string): string {
  const k = r / 10
  const T = (d: string): string => `<g transform="translate(${f(cx)} ${f(cy)}) scale(${f(k)})">${d}</g>`
  if (kind === 'hand')
    return T(`<path d="M-5 8 Q-7 0 -6 -3 L-6 -8 Q-4.5 -9.5 -3.5 -8 L-3 -2 L-2.6 -10 Q-1 -11.5 0.4 -10 L0.6 -2.5 L1.4 -9 Q3 -10.4 4.2 -8.6 L3.8 -1.6 L5.6 -6 Q7.4 -6.6 7.6 -4.6 L5.6 3 Q4.6 8 0 9 Z" fill="${fill}" stroke="${OUT}" stroke-width="0.7"/>`)
  if (kind === 'sun') {
    let rays = ''
    for (let i = 0; i < 12; i++) rays += `<path d="M0 -10 L1.6 -6 L-1.6 -6 Z" fill="${fill}" transform="rotate(${i * 30})"/>`
    return T(`${rays}<circle r="5.4" fill="${fill}" stroke="${OUT}" stroke-width="0.7"/>`)
  }
  if (kind === 'horn') return T(`<path d="M-8 6 Q-9 -4 2 -8 Q8 -10 9 -6 Q2 -5 -1 0 Q-3 4 -3 7 Z" fill="${fill}" stroke="${OUT}" stroke-width="0.7"/>`)
  if (kind === 'star') {
    let p = ''
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const rr = i % 2 ? 4.4 : 10
      p += `${i ? 'L' : 'M'}${f(Math.cos(a) * rr)} ${f(Math.sin(a) * rr)} `
    }
    return T(`<path d="${p}Z" fill="${fill}" stroke="${OUT}" stroke-width="0.7"/>`)
  }
  if (kind === 'kettle') return T(`<path d="M-7 7 Q-9 -2 -4 -4 L4 -4 Q9 -2 7 7 Z M-2 -4 Q0 -8 2 -4 M7 0 L11 -4" fill="${fill}" stroke="${OUT}" stroke-width="0.8"/>`)
  const parts = EMBLEMS[kind]
  if (!parts) return ''
  // a company symbol (drawn on a 100 box): an outline first, then the colour
  let under = ''
  let over = ''
  for (const p of parts) {
    const rule = `fill-rule="${p.rule ?? 'evenodd'}"`
    if (p.mode === 'stroke') {
      under += `<path d="${p.d}" fill="none" stroke="${OUT}" stroke-width="${(p.width ?? 4) + 3}" stroke-linecap="round" stroke-linejoin="round"/>`
      over += `<path d="${p.d}" fill="none" stroke="${fill}" stroke-width="${p.width ?? 4}" stroke-linecap="round" stroke-linejoin="round"/>`
    } else {
      under += `<path d="${p.d}" fill="${OUT}" stroke="${OUT}" stroke-width="3" stroke-linejoin="round" ${rule}/>`
      over += `<path d="${p.d}" fill="${fill}" ${rule}/>`
    }
  }
  return `<g transform="translate(${f(cx)} ${f(cy)}) scale(${f((r * 1.15) / 50)}) translate(-50 -50)">${under}${over}</g>`
}

export type Hold = { w: string; hands: [Pt, Pt]; pivot: Pt; turn: number; glowAt?: [Pt, number, number]; over?: boolean }

const WOOD = '#8a6236'

/**
 * The weapon and where the two hands go (left, right). Drawn facing north. leftBusy: the left hand
 * holds a shield or an off-hand weapon, so a one-handed weapon is carried a little more forward.
 */
/** The drawing helpers every weapon shares (blades, guards, grips, hafts, axe bits), for gear.ts and arsenal.ts. */
export function weaponKit(c: Colors, id: string, lit: boolean, phase: number, leftBusy: boolean) {
  const steel = `url(#${id}b)`
  const guard = dark(c.metal, 0.1)
  const R: Pt = leftBusy ? [128, 74] : [128, 76]
  const L: Pt = leftBusy ? [74, 72] : [76, 96]
  const sparkle = (x0: number, y0: number, y1: number): string => {
    if (!lit) return ''
    let s = line(`M${x0} ${y0 + 4} L${x0} ${y1 - 2}`, '#ffffff', 1.4, `opacity="${f(0.55 + 0.25 * wave(phase, 0.4))}"`)
    for (let i = 0; i < 5; i++) {
      const y = y0 + 6 + ((y1 - y0 - 10) * i) / 4 + 3 * wave(phase, i * 0.2)
      const x = i % 2 ? x0 + 8 : x0 - 8
      s += path(`M${x} ${f(y)} l${i % 2 ? 3 : -3} -2 l${i % 2 ? -1 : 1} 3 Z`, light(c.glow, 0.6), 'none', 0, `opacity="${f(0.5 + 0.4 * wave(phase, i * 0.3))}"`)
    }
    return s
  }
  /** A wrapped grip from y0 to y1. */
  const grip = (x: number, y0: number, y1: number, w = 3.5): string => {
    let wraps = ''
    for (let y = y0 + 2.5; y < y1 - 1; y += 3) wraps += `M${f(x - w)} ${f(y + 1.2)} L${f(x + w)} ${f(y - 0.6)} `
    return path(`M${x - w} ${y0} H${x + w} V${y1} H${x - w} Z`, c.grip, OUT, 0.8) + line(wraps, dark(c.grip, 0.45), 0.7)
  }
  /** A wooden haft from one point to another, with a light grain line. */
  const haft = (x0: number, y0: number, x1: number, y1: number, w = 3.4, color = c.grip): string =>
    path(taper([[x0, y0], [x0 + (x1 - x0) / 3, y0 + (y1 - y0) / 3], [x0 + ((x1 - x0) * 2) / 3, y0 + ((y1 - y0) * 2) / 3], [x1, y1]], w, w), color, OUT, 0.9) +
    line(`M${f(x0 - w * 0.2)} ${f(y0 - 3)} L${f(x1 - w * 0.2)} ${f(y1 + 3)}`, light(color, 0.25), 0.7, 'opacity="0.6"')
  /** A straight blade: point at top, flat at base; a fuller down the middle and a bright edge. */
  const blade = (x: number, top: number, base: number, w: number, fuller = true): string => {
    const h = w / 2
    return (
      path(`M${x} ${top} L${x + h} ${top + w * 1.3} L${x + h * 0.92} ${base} L${x - h * 0.92} ${base} L${x - h} ${top + w * 1.3} Z`, steel, OUT, 1.1) +
      (fuller ? line(`M${x} ${f(top + w * 1.8)} L${x} ${base - 1.5}`, dark(c.blade, 0.3), Math.max(0.8, w * 0.18), 'opacity="0.7"') : '') +
      line(`M${f(x - h * 0.7)} ${f(top + w * 1.3)} L${f(x - h * 0.7)} ${base - 1}`, light(c.blade, 0.6), 0.6, 'opacity="0.8"')
    )
  }
  /** A crossguard with knobbed ends, curving a little forward. */
  const cross = (x: number, y: number, half: number, curve = 2.5): string =>
    path(`M${x - half} ${y - curve} Q${x} ${y + 1.5} ${x + half} ${y - curve} L${x + half} ${y + 2.4 - curve} Q${x} ${y + 4.5} ${x - half} ${y + 2.4 - curve} Z`, guard, OUT, 0.9) +
    `<circle cx="${x - half}" cy="${f(y - curve + 1.2)}" r="2" fill="${guard}" stroke="${OUT}" stroke-width="0.7"/><circle cx="${x + half}" cy="${f(y - curve + 1.2)}" r="2" fill="${guard}" stroke="${OUT}" stroke-width="0.7"/>`
  const pommel = (x: number, y: number, r = 3.2): string =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${guard}" stroke="${OUT}" stroke-width="0.8"/><circle cx="${f(x - r * 0.35)}" cy="${f(y - r * 0.35)}" r="${f(r * 0.35)}" fill="#ffffff" opacity="0.35"/>`
  const oneHand = (w: string, glowAt?: [Pt, number, number]): Hold => ({ w, hands: [L, R], pivot: R, turn: 6, ...(glowAt ? { glowAt } : {}) })
  /** An axe bit on the right of a haft at x, its top at y: a bearded blade with a bright edge. */
  const axeBit = (x: number, y: number, s: number, back = false): string => {
    let d = path(`M${x + 1} ${y} L${f(x + 9 * s)} ${f(y - 3 * s)} Q${f(x + 22 * s)} ${f(y + 6 * s)} ${f(x + 18 * s)} ${f(y + 22 * s)} Q${f(x + 12 * s)} ${f(y + 14 * s)} ${x + 1} ${f(y + 13 * s)} Z`, c.blade, OUT, 1.1)
    d += line(`M${f(x + 10 * s)} ${f(y - 1.8 * s)} Q${f(x + 20.5 * s)} ${f(y + 6.5 * s)} ${f(x + 17.4 * s)} ${f(y + 19.5 * s)}`, light(c.blade, 0.6), 1, 'opacity="0.85"')
    d += line(`M${x + 2} ${f(y + 3 * s)} L${f(x + 8 * s)} ${f(y + 2 * s)}`, dark(c.blade, 0.3), 0.7, 'opacity="0.7"')
    if (back) d += path(`M${x - 1} ${f(y + 2 * s)} L${f(x - 9 * s)} ${f(y + 5 * s)} L${x - 1} ${f(y + 8 * s)} Z`, c.blade, OUT, 0.8)
    return d
  }
  return { steel, guard, R, L, sparkle, grip, haft, blade, cross, pommel, oneHand, axeBit }
}
export type WeaponKit = ReturnType<typeof weaponKit>

export function weaponOf(kind: string, c: Colors, id: string, lit: boolean, phase: number, leftBusy: boolean): Hold | null {
  const K = weaponKit(c, id, lit, phase, leftBusy)
  const { steel, guard, R, L, sparkle, grip, haft, blade, cross, pommel, oneHand, axeBit } = K
  function trident(): Hold {
      const s =
        haft(100, 126, 100, 18, 3.2) +
        path('M86 12 Q100 22 114 12 L114 16 Q100 26 86 16 Z', c.blade, OUT, 0.9) +
        path('M86 14 L84 -2 L88.5 4 L88 14 Z M114 14 L116 -2 L111.5 4 L112 14 Z', c.blade, OUT, 0.9) +
        path('M98 18 L98 -2 L100 -10 L102 -2 L102 18 Z', c.blade, OUT, 0.9) +
        line('M99 0 L99 16', light(c.blade, 0.5), 0.6) +
        sparkle(100, -8, 16)
      return { w: s, hands: [[100, 90], [100, 64]], pivot: [100, 88], turn: 26, glowAt: [[100, 4], 18, 14] }
    }
  switch (kind) {
    case 'greatsword':
      // a long, slim blade held two-handed across the body, the point well out to the front right
      return {
        w:
          blade(100, -8, 57, 8.4) +
          path('M96.6 50 H103.4 V57 H96.6 Z', dark(c.grip, 0.1), OUT, 0.6) +
          cross(100, 58, 15, 2.6) +
          grip(100, 62, 84, 2.7) +
          pommel(100, 87.5, 3.8) +
          sparkle(100, -6, 56),
        hands: [[100, 80], [100, 67]],
        pivot: [100, 84],
        turn: 24,
        glowAt: [[100, 24], 14, 40]
      }
    case 'rimebrand': {
      // Corin's greatsword: Norren steel with a cold blue cast and frost tracery down the fuller, a guard of
      // two swept frost claws, a ridged claw-horn grip, a white dragon's fang for a pommel, Ingvild's mark
      const ice = `url(#${id}ft)`
      let w =
        path('M100 -10 L104.6 1 L104.2 57 L95.8 57 L95.4 1 Z', ice, OUT, 1.1) +
        line('M100 4 L100 54', '#6a9ab8', 1.4, 'opacity="0.7"') +
        line('M96.6 2 L96.9 56', '#ffffff', 0.6, 'opacity="0.85"')
      // frost tracery: little branching crystals along the fuller
      let fr = ''
      for (let i = 0; i < 7; i++) {
        const y = 8 + i * 6.6
        fr += `M100 ${f(y)} l-2.4 -2.4 M100 ${f(y)} l2.4 -2.4 M100 ${f(y + 2)} l-1.4 -1.4 M100 ${f(y + 2)} l1.4 -1.4 `
      }
      w += line(fr, lit ? '#ffffff' : '#bfe4f6', 0.55, `opacity="${lit ? f(0.7 + 0.25 * wave(phase, 0.2)) : '0.75'}"`)
      // Ingvild's mark by the guard: an upright line crossed near the top
      w += line('M100 47 L100 54 M98 49 L102 49', '#2a3a48', 0.8)
      // the guard: two claws swept forward, ice-tipped
      w +=
        path('M100 56 Q90 57 85 52 Q83 48 86 46 Q88 51 100 53 Q112 51 114 46 Q117 48 115 52 Q110 57 100 56 Z', '#c8d4dc', OUT, 0.9) +
        path('M86 46 L84 41 L88.5 45 Z M114 46 L116 41 L111.5 45 Z', '#e8f6ff', OUT, 0.6) +
        path('M96 56 H104 V60 H96 Z', '#8a9aa6', OUT, 0.7) +
        `<circle cx="100" cy="58" r="1.6" fill="#6ac8ff" stroke="${OUT}" stroke-width="0.4"/>`
      // the claw-horn grip: dark, ridged
      let rid = ''
      for (let y = 62.5; y < 83; y += 2.6) rid += `M97.2 ${f(y)} Q100 ${f(y + 1.2)} 102.8 ${f(y)} `
      w += path('M97 60 H103 L102.6 84 H97.4 Z', '#4a4440', OUT, 0.8) + line(rid, '#8a8070', 0.7)
      // the fang pommel, curving back
      w += path('M97.2 84 Q96 90 99 96 Q101.5 99 102 96 Q100.5 91 102.8 84 Z', '#f2ecdc', OUT, 0.9) + line('M98.6 86 Q98.2 91 100.4 95', '#ffffff', 0.6, 'opacity="0.8"')
      if (lit) {
        // rime along both edges and snow motes drifting off the blade
        let rime = ''
        for (let i = 0; i < 9; i++) {
          const y = 4 + i * 5.8
          const dx = 4.6 + 1.2 * wave(phase, i * 0.13)
          rime += `M${f(100 - dx)} ${f(y)} l-2.2 1.6 l2.2 0.8 M${f(100 + dx)} ${f(y + 2.4)} l2.2 1.6 l-2.2 0.8 `
        }
        w += line(rime, '#eefaff', 0.8, 'opacity="0.9"')
        for (let i = 0; i < 6; i++) {
          const t = (phase + i / 6) % 1
          const x = 100 + (i % 2 ? 1 : -1) * (6 + 10 * t)
          const y = 50 - i * 8 - 6 * t
          w += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(1.3 * (1 - t) + 0.4)}" fill="#ffffff" opacity="${f(0.9 * (1 - t))}"/>`
        }
      }
      return { w, hands: [[100, 80], [100, 67]], pivot: [100, 84], turn: 24, glowAt: [[100, 22], 15, 42] }
    }
    case 'longsword':
    case 'shortsword': {
      const top = kind === 'longsword' ? 20 : 38
      const w = kind === 'longsword' ? 7.5 : 8.5
      return oneHand(blade(128, top, 67, w) + cross(128, 68, kind === 'longsword' ? 11 : 8, 2) + grip(128, 72, 83, 2.6) + pommel(128, 86) + sparkle(128, top, 67), [[128, (top + 68) / 2], 12, (68 - top) / 1.6])
    }
    case 'rapier': {
      // a long thin blade, a ring guard round the hand and a swept knuckle bow
      const s =
        path('M128 6 L129.8 12 L129.6 66 L126.4 66 L126.2 12 Z', steel, OUT, 0.9) +
        line('M127.4 14 L127.4 64', light(c.blade, 0.6), 0.5) +
        line('M117 68 L139 68', guard, 2.6) +
        line('M117 68 L139 68', OUT, 0.5, 'opacity="0.6"') +
        `<ellipse cx="128" cy="70" rx="7" ry="4" fill="none" stroke="${guard}" stroke-width="2"/>` +
        line('M118 68 Q114 78 125 86', guard, 1.8) +
        grip(128, 71, 82, 2.2) +
        pommel(128, 85, 2.8) +
        sparkle(128, 8, 66)
      return oneHand(s, [[128, 36], 8, 34])
    }
    case 'scimitar': {
      // a curved single-edged blade sweeping out to the right
      const s =
        path('M125.5 66 Q124 46 132 30 Q135.5 23 139 21 Q140 31 135.5 42 Q131.5 54 131.5 66 Z', steel, OUT, 1.1) +
        line('M131.6 62 Q133 48 136.5 38 Q138.8 30 138.8 23', light(c.blade, 0.6), 0.9) +
        line('M127.8 62 Q127 48 132 36', dark(c.blade, 0.3), 0.8, 'opacity="0.7"') +
        path('M120 66 H136 Q138 68 136 70 H120 Q118 68 120 66 Z', guard, OUT, 0.8) +
        grip(128, 70, 81, 2.5) +
        path('M124.5 81 Q128 87 133 83 L131.5 81 Z', guard, OUT, 0.7) +
        sparkle(131, 24, 64)
      return oneHand(s, [[132, 40], 12, 30])
    }
    case 'dagger':
      return oneHand(blade(128, 46, 67, 6.5) + cross(128, 68, 7, 1.5) + grip(128, 71, 79, 2.2) + pommel(128, 81, 2.4) + sparkle(128, 46, 67))
    case 'handaxe':
      return oneHand(haft(128, 88, 128, 40, 4) + path('M125.5 40 H130.5 V54 H125.5 Z', c.metal, OUT, 0.7) + axeBit(130, 41, 0.75))
    case 'battleaxe':
      return oneHand(haft(128, 90, 128, 28, 4.4) + path('M125.2 28 H130.8 V46 H125.2 Z', c.metal, OUT, 0.8) + axeBit(131, 29, 1.05, true) + sparkle(138, 26, 50))
    case 'greataxe': {
      // a double-bitted head on a long haft, langets down the haft, a leather grip
      let s = haft(100, 120, 100, 2, 3.8)
      s += path('M97.6 18 H102.4 V34 H97.6 Z', c.metal, OUT, 0.6)
      s += path('M97.2 66 H102.8 V86 H97.2 Z', dark(c.grip, 0.2), OUT, 0.6) + line('M97.2 70 L102.8 68 M97.2 75 L102.8 73 M97.2 80 L102.8 78', dark(c.grip, 0.5), 0.6)
      s += path('M97.6 117 H102.4 V122 H97.6 Z', c.metal, OUT, 0.5)
      s += `<g transform="translate(102 4)">${axeBit(0, 0, 1.05)}</g>`
      s += `<g transform="translate(98 4) scale(-1 1)">${axeBit(0, 0, 1.05)}</g>`
      s += path('M97.8 1 L100 -6 L102.2 1 Z', c.blade, OUT, 0.6)
      return { w: s + sparkle(100, 2, 28), hands: [[100, 84], [100, 68]], pivot: [100, 86], turn: 24, glowAt: [[100, 14], 26, 16] }
    }
    case 'warhammer': {
      const s =
        haft(128, 88, 128, 36, 4.4) +
        path('M125 36 H131 V48 H125 Z', c.metal, OUT, 0.7) +
        path('M116 23 H137 Q139 30 137 38 H116 Q114 30 116 23 Z', c.blade, OUT, 1.1) +
        path('M137 25 H142 V36 H137 Z', dark(c.blade, 0.1), OUT, 0.8) +
        line('M138.5 27 V34 M140.5 27 V34', dark(c.blade, 0.4), 0.6) +
        path('M116 25 L107 30.5 L116 36 Z', c.blade, OUT, 0.9) +
        line('M118 26 H135', light(c.blade, 0.45), 1) +
        path('M126 23 L128 15 L130 23 Z', c.blade, OUT, 0.7) +
        sparkle(128, 18, 40)
      return oneHand(s, [[128, 30], 18, 16])
    }
    case 'maul': {
      // a great two-handed hammer: a banded block on a long haft
      const s =
        haft(100, 120, 100, 14, 4) +
        path('M97.4 14 H102.6 V30 H97.4 Z', c.metal, OUT, 0.6) +
        path('M86 -2 Q84.5 6 86 14 H114 Q115.5 6 114 -2 Z', c.blade, OUT, 1.1) +
        path('M86 -2 H89 V14 H86 Z M111 -2 H114 V14 H111 Z', dark(c.blade, 0.2), 'none', 0) +
        line('M92 -2 V14 M108 -2 V14', dark(c.blade, 0.35), 1.1) +
        line('M87.5 0.5 H112.5', light(c.blade, 0.45), 1) +
        path('M97.2 66 H102.8 V86 H97.2 Z', dark(c.grip, 0.2), OUT, 0.6) +
        path('M97.6 117 H102.4 V122 H97.6 Z', c.metal, OUT, 0.5) +
        sparkle(100, -2, 16)
      return { w: s, hands: [[100, 84], [100, 68]], pivot: [100, 86], turn: 24, glowAt: [[100, 6], 20, 12] }
    }
    case 'morningstar':
    case 'mace': {
      let s = haft(128, 88, 128, 40, 4.2) + path('M125 72 H131 V86 H125 Z', dark(c.grip, 0.2), OUT, 0.6)
      if (kind === 'morningstar') {
        s += spikes([[128, 17], [141, 30], [128, 43], [115, 30], [137.5, 20.5], [137.5, 39.5], [118.5, 39.5], [118.5, 20.5]] as Pt[], () => 3.4, c.blade)
        s += `<circle cx="128" cy="30" r="10" fill="${c.blade}" stroke="${OUT}" stroke-width="1.1"/><circle cx="124.5" cy="26.5" r="3.2" fill="#ffffff" opacity="0.3"/>`
        for (const [x, y] of [[128, 24], [133, 31], [123, 32], [129, 36]] as Pt[]) s += `<circle cx="${x}" cy="${y}" r="1.1" fill="${dark(c.blade, 0.4)}"/>`
      } else {
        // a flanged mace: eight flanges round a round head
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4
          const x = 128 + Math.cos(a) * 11
          const y = 30 + Math.sin(a) * 11
          s += path(`M${f(128 + Math.cos(a - 0.22) * 5)} ${f(30 + Math.sin(a - 0.22) * 5)} L${f(x)} ${f(y)} L${f(128 + Math.cos(a + 0.22) * 5)} ${f(30 + Math.sin(a + 0.22) * 5)} Z`, i % 2 ? dark(c.blade, 0.12) : c.blade, OUT, 0.8)
        }
        s += `<circle cx="128" cy="30" r="5.4" fill="${light(c.blade, 0.15)}" stroke="${OUT}" stroke-width="0.9"/><circle cx="126.6" cy="28.6" r="1.6" fill="#ffffff" opacity="0.4"/>`
      }
      if (lit) s += `<circle cx="128" cy="30" r="${f(14 + 2 * wave(phase))}" fill="${c.glow}" opacity="0.35"/>`
      return oneHand(s, [[128, 30], 18, 18])
    }
    case 'flail': {
      // a short handle, a chain and a spiked ball that swings
      const sw = 3 * wave(phase, 0.1)
      const bx = 136 + sw
      const by = 28
      let s = haft(128, 88, 128, 54, 4.2) + path('M125 52 H131 V58 H125 Z', c.metal, OUT, 0.7)
      for (let i = 1; i <= 5; i++) {
        const t = i / 6
        const x = 128 + (bx - 128) * t + 2 * Math.sin(t * Math.PI)
        const y = 52 + (by - 52) * t
        s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="1.6" ry="2.3" fill="none" stroke="${c.metal}" stroke-width="1.1"/>`
      }
      s += spikes([[bx, by - 11], [bx + 10.5, by], [bx, by + 11], [bx - 10.5, by], [bx + 7.4, by - 7.4], [bx + 7.4, by + 7.4], [bx - 7.4, by + 7.4], [bx - 7.4, by - 7.4]] as Pt[], () => 2.8, c.blade)
      s += `<circle cx="${f(bx)}" cy="${by}" r="7.5" fill="${c.blade}" stroke="${OUT}" stroke-width="1"/><circle cx="${f(bx - 2.5)}" cy="${by - 2.5}" r="2.2" fill="#ffffff" opacity="0.3"/>`
      return oneHand(s, [[bx, by], 14, 14])
    }
    case 'club': {
      const s =
        path(taper([[128, 88], [128, 70], [128, 50], [128, 26]], 4.2, 12), WOOD, OUT, 1) +
        line('M126 80 L125.5 34', light(WOOD, 0.3), 0.8, 'opacity="0.6"') +
        `<ellipse cx="124.5" cy="40" rx="1.6" ry="2.2" fill="${dark(WOOD, 0.35)}"/><ellipse cx="131" cy="33" rx="1.4" ry="2" fill="${dark(WOOD, 0.35)}"/><ellipse cx="129.5" cy="50" rx="1.2" ry="1.7" fill="${dark(WOOD, 0.35)}"/>` +
        path('M125.5 74 H130.5 V86 H125.5 Z', dark(c.grip, 0.15), OUT, 0.6)
      return oneHand(s)
    }
    case 'sickle': {
      const s =
        haft(128, 88, 128, 68, 4) +
        path('M126 68 Q121 46 134 36 Q143 31 148 38 Q140 36 134 42 Q128 50 131 68 Z', steel, OUT, 1) +
        line('M127.6 64 Q124 48 134 39 Q141 34 146 37', light(c.blade, 0.55), 0.7)
      return oneHand(s)
    }
    case 'glaive':
    case 'halberd': {
      // long haft held in both hands, the head well out in front
      let s = haft(100, 126, 100, 18, 3.3) + path('M97.4 18 H102.6 V30 H97.4 Z', c.metal, OUT, 0.6) + path('M97.6 122 H102.4 V128 H97.6 Z', c.metal, OUT, 0.5)
      if (kind === 'glaive')
        s += path('M97 20 Q93 6 101 -6 Q108 -2 108 8 Q106 16 103 22 Z', steel, OUT, 1.1) + line('M101 -4 Q107 0 106.5 9 Q105 15 103 19', light(c.blade, 0.55), 0.9) + path('M97 14 L92 12 L97 18 Z', c.blade, OUT, 0.7)
      else
        s +=
          path('M100 -8 L103.5 6 L96.5 6 Z', steel, OUT, 1) +
          path('M103 6 Q118 4 123 14 Q124 22 120 28 Q114 22 103 24 Z', c.blade, OUT, 1.1) +
          line('M118 6.5 Q123.5 14 121 25', light(c.blade, 0.55), 1) +
          path('M97 10 L86 16 L97 20 Z', c.blade, OUT, 0.9)
      return { w: s + sparkle(101, -4, 22), hands: [[100, 90], [100, 64]], pivot: [100, 88], turn: 26, glowAt: [[101, 8], 12, 18] }
    }
    case 'spear':
    case 'trident':
      if (leftBusy) {
        // one-handed, overhand in the right hand, beside the shield (low enough that the point stays in the picture)
        const two = weaponOf(kind, c, id, lit, phase, false)!
        return { ...two, w: `<g transform="translate(28 10)">${two.w}</g>`, hands: [L, R], pivot: R, turn: 4, glowAt: two.glowAt ? [[two.glowAt[0][0] + 28, two.glowAt[0][1] + 10], two.glowAt[1], two.glowAt[2]] : undefined }
      }
      if (kind === 'trident') return trident()
      return {
        w:
          haft(100, 126, 100, 14, 3) +
          path('M97.8 122 H102.2 V128 H97.8 Z', c.metal, OUT, 0.5) +
          path('M100 -8 Q107 4 103.5 14 L96.5 14 Q93 4 100 -8 Z', steel, OUT, 1) +
          line('M100 -4 L100 12', dark(c.blade, 0.3), 0.9) +
          line('M98 -2 Q96 5 98 12', light(c.blade, 0.55), 0.6) +
          path('M97 14 H103 V20 H97 Z', c.metal, OUT, 0.7) +
          line('M97 22 H103 M97 24 H103', dark(c.grip, 0.5), 0.7) +
          sparkle(100, -6, 14),
        hands: [[100, 90], [100, 64]],
        pivot: [100, 88],
        turn: 26,
        glowAt: [[100, 4], 10, 14]
      }
    case 'staff': {
      // held upright in the right hand, iron-shod, a bright stone at the top when lit
      const s =
        path(taper([[132, 116], [131, 80], [130, 50], [129, 22]], 5, 5), c.grip, OUT, 1) +
        line('M131 108 L131 72', light(c.grip, 0.25), 1, 'opacity="0.6"') +
        line('M127 42 L132 45 M127 46 L132 49', dark(c.grip, 0.5), 0.8) +
        path('M126 18 Q129 12 132 18 L132.4 26 H125.6 Z', c.metal, OUT, 0.8) +
        `<circle cx="129" cy="19" r="${lit ? f(5 + wave(phase)) : 3.6}" fill="${lit ? light(c.glow, 0.4) : c.metal}" stroke="${OUT}" stroke-width="0.8"/>`
      return { w: s, hands: [L, [130, 78]], pivot: [130, 78], turn: 0, glowAt: lit ? [[129, 19], 14, 14] : undefined }
    }
    case 'wand': {
      const s =
        path(taper([[128, 80], [128, 70], [128, 62], [128, 50]], 3.4, 2), dark(c.grip, 0.1), OUT, 0.8) +
        line('M127.4 76 L127.6 54', light(c.grip, 0.35), 0.6) +
        path('M125.8 72 H130.2 V75 H125.8 Z', c.trim, OUT, 0.5) +
        `<circle cx="128" cy="49" r="${lit ? f(3 + wave(phase) * 0.8) : 2}" fill="${lit ? light(c.glow, 0.5) : c.trim}" stroke="${OUT}" stroke-width="0.6"/>`
      return { ...oneHand(s), glowAt: [[128, 49], 9, 9] }
    }
    case 'torch': {
      const fl = wave(phase)
      const s =
        path(taper([[128, 86], [128, 72], [128, 60], [128, 50]], 4, 5.4), WOOD, OUT, 0.9) +
        path('M124.8 46 H131.2 V54 H124.8 Z', '#6a5a40', OUT, 0.7) +
        line('M125 48.5 L131 47.5 M125 51.5 L131 50.5', '#4a3a28', 0.6) +
        path(`M122.5 46 Q${f(122 + fl)} 36 ${f(128 + 2 * fl)} ${f(26 - fl)} Q${f(134 + fl)} 36 133.5 46 Z`, '#ff8a2a', 'none', 0, 'opacity="0.95"') +
        path(`M125 46 Q${f(125 + fl * 0.6)} 39 ${f(128 + fl)} ${f(32 - fl * 0.5)} Q${f(131 + fl * 0.6)} 39 131 46 Z`, '#ffd36a', 'none', 0) +
        `<ellipse cx="128" cy="44" rx="2" ry="2.6" fill="#fff4c8"/>`
      return { ...oneHand(s), glowAt: [[128, 40], 30, 30] }
    }
    case 'crossbow': {
      // held up and forward, stock along the line of sight, the prod across the front, a stirrup
      const s =
        path('M96 40 H104 L105 86 Q100 90 95 86 Z', c.grip, OUT, 1) +
        line('M100 44 L100 82', light(c.grip, 0.25), 0.9, 'opacity="0.6"') +
        path('M95.5 58 H104.5 V62 H95.5 Z', c.metal, OUT, 0.6) +
        path(taper([[75, 51], [86, 40], [114, 40], [125, 51]], 4, 4), c.metal, OUT, 1) +
        line('M77 50 L100 60 L123 50', '#e8e0cc', 0.8) +
        path('M95 34 Q100 28 105 34 L104 40 H96 Z', 'none', c.metal, 1.6) +
        path('M98.6 36 L101.4 36 L101.4 58 L98.6 58 Z', c.grip, OUT, 0.5) +
        path('M100 28 L102.4 36 L97.6 36 Z', c.blade, OUT, 0.6) +
        path('M98 56 L100 60 L102 56 Z', c.trim, OUT, 0.4)
      return { w: s, hands: [[96, 76], [104, 62]], pivot: [100, 74], turn: 0, over: true }
    }
    case 'bow':
    case 'longbow': {
      // the bow held out in front at arm's length, drawn: string back to the right hand, arrow nocked
      const span = kind === 'longbow' ? 38 : 28
      const sag = kind === 'longbow' ? 14 : 12
      const lx = 100 - span
      const rx = 100 + span
      const ty = 38 + sag
      const limb = (sx: number): string => path(taper([[100, 38], [100 + sx * span * 0.45, 37.5], [100 + sx * span * 0.85, 40 + sag * 0.4], [100 + sx * span, ty]], 4.6, 2), c.grip, OUT, 0.9)
      const s =
        limb(-1) + limb(1) +
        path(`M${f(lx - 0.5)} ${f(ty)} q-2.6 2.6 -1 5 M${f(rx + 0.5)} ${f(ty)} q2.6 2.6 1 5`, 'none', c.grip, 1.8) +
        line(`M${f(lx)} ${f(ty)} L100 70 L${f(rx)} ${f(ty)}`, '#e8e0cc', 0.8) +
        path('M96 34.5 H104 V41.5 H96 Z', dark(c.grip, 0.25), OUT, 0.6) +
        path('M99.2 24 L100.8 24 L100.8 70 L99.2 70 Z', '#c8a878', OUT, 0.4) +
        path('M100 17 L102.6 26 L97.4 26 Z', c.blade, OUT, 0.6) +
        path('M98 64 L100 69 L102 64 L102 70 L100 72 L98 70 Z', c.trim, OUT, 0.4)
      return { w: s, hands: [[100, 40], [100, 72]], pivot: [100, 70], turn: 0, over: true }
    }
    case 'pitchfork': {
      const s = haft(100, 122, 100, 22, 3) + path('M88 22 H112 V27 H88 Z', c.metal, OUT, 0.8) + line('M90 24 L90 4 M100 24 L100 2 M110 24 L110 4', c.metal, 2.2)
      return { w: s, hands: [[100, 90], [100, 64]], pivot: [100, 88], turn: 22 }
    }
    case 'basket': {
      const s =
        `<ellipse cx="100" cy="60" rx="20" ry="13" fill="#a8844a" stroke="${OUT}" stroke-width="1.1"/>` +
        `<ellipse cx="100" cy="60" rx="15" ry="9" fill="#5a4024" stroke="${OUT}" stroke-width="0.7"/>` +
        line('M83 56 Q100 50 117 56 M82 63 Q100 70 118 63', '#7a5a30', 1, 'opacity="0.8"') +
        `<circle cx="94" cy="58" r="3.4" fill="#c8402a" stroke="${OUT}" stroke-width="0.5"/><circle cx="102" cy="61" r="3.4" fill="#d8a030" stroke="${OUT}" stroke-width="0.5"/><circle cx="107" cy="57" r="3" fill="#6a9a3a" stroke="${OUT}" stroke-width="0.5"/>`
      return { w: s, hands: [[82, 64], [118, 64]], pivot: [100, 64], turn: 0 }
    }
    case 'sack': {
      const s = path('M112 78 Q132 66 146 82 Q150 100 136 110 Q118 112 112 96 Z', '#b8a07a', OUT, 1.1) + line('M118 84 Q130 80 140 88', '#8a7450', 1, 'opacity="0.8"') + path('M110 80 L114 76 L118 82 Z', '#8a7450', OUT, 0.6)
      return { w: s, hands: [[80, 98], [124, 84]], pivot: [124, 84], turn: 0 }
    }
    case 'lantern': {
      const s =
        line('M128 74 L128 64', c.metal, 1.2) +
        path('M121 52 H135 L133 64 H123 Z', c.metal, OUT, 1) +
        `<rect x="123.5" y="54" width="9" height="8" fill="#ffd36a" opacity="${f(0.75 + 0.15 * wave(phase))}"/>` +
        path('M122 50 L128 46 L134 50 Z', dark(c.metal, 0.2), OUT, 0.7)
      return { ...oneHand(s), glowAt: [[128, 58], 26, 26] }
    }
    case 'broom': {
      const s = haft(128, 96, 128, 40, 3) + path('M120 40 Q128 18 136 40 Q128 44 120 40 Z', '#b89a5a', OUT, 1) + line('M123 38 L125 24 M128 40 L128 22 M133 38 L131 24', '#8a6a3a', 0.8)
      return oneHand(s)
    }
    case 'book': {
      const s = path('M84 52 Q100 48 100 52 L100 72 Q100 68 84 72 Z', '#efe4c8', OUT, 0.9) + path('M116 52 Q100 48 100 52 L100 72 Q100 68 116 72 Z', '#e4d8b8', OUT, 0.9) + path('M82 50 L100 54 L118 50 L118 74 L100 76 L82 74 Z', 'none', dark(c.trim, 0.1), 1.6) + line('M87 57 H96 M87 61 H96 M87 65 H95 M104 57 H113 M104 61 H113', '#6a5a4a', 0.6)
      return { w: s, hands: [[84, 70], [116, 70]], pivot: [100, 70], turn: 0 }
    }
    default:
      return arsenalOf(kind, c, id, lit, phase, K) ?? legionWeapon(kind, c, id, lit, phase, leftBusy, K) ?? chattelOf(kind, c, phase, K)
  }
}

// ---------------------------------------------------------------- shields

/** Outlines, centred on 0,0, at normal size (about 40 to 50 across). */
const OUTLINE: Record<string, string> = {
  heater: 'M-20 -18 Q0 -22 20 -18 L19.5 -2 Q17 15 0 25 Q-17 15 -19.5 -2 Z',
  kite: 'M-16 -24 Q0 -31 16 -24 Q18.5 -8 13 8 Q7 22 0 35 Q-7 22 -13 8 Q-18.5 -8 -16 -24 Z',
  round: 'M-25 0 A25 25 0 1 0 25 0 A25 25 0 1 0 -25 0 Z',
  targe: 'M-21 0 A21 21 0 1 0 21 0 A21 21 0 1 0 -21 0 Z',
  buckler: 'M-11.5 0 A11.5 11.5 0 1 0 11.5 0 A11.5 11.5 0 1 0 -11.5 0 Z',
  tower: 'M-21 -31 Q0 -35 21 -31 Q23 0 21 31 Q0 35 -21 31 Q-23 0 -21 -31 Z',
  oval: 'M-17 0 A17 28 0 1 0 17 0 A17 28 0 1 0 -17 0 Z',
  scutum: SCUTUM
}
/** How far each outline reaches (for marks and patterns). */
const REACH: Record<string, [number, number]> = { heater: [20, 25], kite: [17, 35], round: [25, 25], targe: [21, 21], buckler: [11.5, 11.5], tower: [22, 34], oval: [17, 28], scutum: [21, 32] }

function defaultFace(shape: string): string {
  if (shape === 'round') return 'wood'
  if (shape === 'targe') return 'leather'
  if (shape === 'buckler') return 'steel'
  if (shape === 'scutum') return 'winged'
  return 'painted'
}

/** A shield's face, centred on 0,0 (no placement). */
function shieldFace(shape: string, face0: string, markKind: string, c: Colors, id: string, phase: number): string {
  const d = OUTLINE[shape] ?? OUTLINE.heater
  const [rx, ry] = REACH[shape] ?? REACH.heater
  const face = face0 === 'auto' ? defaultFace(shape) : face0
  const field = c.shield ?? c.cloak
  const tinct = c.trim
  const clip = `${id}shc`
  const X = rx + 4
  const Y = ry + 4
  let g = ''
  // the shield's edge seen below its face (thickness)
  g += path(d, dark(face === 'wood' ? WOOD : c.metal, 0.45), OUT, 1.2, 'transform="translate(1.2 3)"')
  g += `<clipPath id="${clip}"><path d="${d}"/></clipPath>`
  let inner = ''
  const rect = (x: number, y: number, w: number, h: number, fill: string): string => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="${fill}"/>`
  if (face === 'steel') inner = rect(-X, -Y, X * 2, Y * 2, `url(#${id}m)`) + `<circle r="${f(Math.min(rx, ry) * 0.62)}" fill="none" stroke="${dark(c.metal, 0.25)}" stroke-width="1"/>`
  else if (face === 'wood') {
    inner = rect(-X, -Y, X * 2, Y * 2, WOOD)
    const n = Math.max(3, Math.round(rx / 6))
    for (let i = 0; i <= n * 2; i++) {
      const x = -rx + (i * rx) / n
      inner += rect(x, -Y, rx / n, Y * 2, i % 2 ? mix(WOOD, '#5a3e22', 0.35) : mix(WOOD, '#a07848', 0.3))
      inner += line(`M${f(x)} ${-Y} L${f(x)} ${Y}`, dark(WOOD, 0.5), 0.8)
      inner += line(`M${f(x + rx / n / 2 + 1)} ${-Y} Q${f(x + rx / n / 2 - 1)} 0 ${f(x + rx / n / 2 + 1)} ${Y}`, dark(WOOD, 0.25), 0.4, 'opacity="0.7"')
    }
  } else if (face === 'leather') {
    const hide = mix(c.grip, '#8a5a32', 0.4)
    inner = rect(-X, -Y, X * 2, Y * 2, hide)
    for (const [rr, n] of [[rx * 0.82, 14], [rx * 0.55, 9]] as [number, number][])
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        inner += `<circle cx="${f(Math.cos(a) * rr)}" cy="${f(Math.sin(a) * rr)}" r="1.3" fill="${c.trim}" stroke="${OUT}" stroke-width="0.4"/>`
      }
    inner += line(`M${-rx} 0 L${rx} 0 M0 ${-ry} L0 ${ry}`, dark(hide, 0.3), 0.8, 'opacity="0.5"')
  } else {
    inner = rect(-X, -Y, X * 2, Y * 2, field)
    const t = tinct
    if (face === 'halved') inner += rect(0, -Y, X, Y * 2, t)
    else if (face === 'quartered') inner += rect(0, -Y, X, Y, t) + rect(-X, 0, X, Y, t)
    else if (face === 'diagonal') inner += line(`M${-X} ${-Y} L${X} ${Y}`, t, rx * 0.36, 'stroke-linecap="butt"')
    else if (face === 'chevron') inner += path(`M${-X} ${f(ry * 0.5)} L0 ${f(-ry * 0.3)} L${X} ${f(ry * 0.5)} L${X} ${f(ry * 0.5 + 10)} L0 ${f(-ry * 0.3 + 10)} L${-X} ${f(ry * 0.5 + 10)} Z`, t, 'none', 0)
    else if (face === 'band') inner += rect(-X, -ry * 0.18, X * 2, ry * 0.36, t)
    else if (face === 'cross') inner += rect(-rx * 0.16, -Y, rx * 0.32, Y * 2, t) + rect(-X, -ry * 0.24, X * 2, rx * 0.32, t)
    else if (face === 'saltire') inner += line(`M${-X} ${-Y} L${X} ${Y} M${X} ${-Y} L${-X} ${Y}`, t, rx * 0.32, 'stroke-linecap="butt"')
    else if (face === 'checky') {
      const s = Math.max(6, rx / 3)
      for (let i = -Math.ceil(X / s); i < Math.ceil(X / s); i++) for (let j = -Math.ceil(Y / s); j < Math.ceil(Y / s); j++) if ((i + j) % 2 === 0) inner += rect(i * s, j * s, s, s, t)
    } else if (face === 'winged') inner += wingedFace(rx, ry, t)
    else if (face === 'bordure') inner += path(d, 'none', t, Math.max(4, rx * 0.36))
  }
  // a scutum curves back at its sides
  if (shape === 'scutum') inner += `<rect x="${-X}" y="${-Y}" width="${f(X * 2)}" height="${f(Y * 2)}" fill="url(#${id}sq)"/>`
  // light from the upper left over the whole face
  inner += rect(-X, -Y, X * 2, Y * 2, `url(#${id}sl)`)
  g += `<g clip-path="url(#${clip})">${inner}</g>`
  // rim
  const rimmed = face === 'wood' || face === 'steel' || shape === 'buckler' || shape === 'round'
  g += path(d, 'none', rimmed ? light(c.metal, 0.05) : dark(c.metal, 0.05), rimmed ? 2.6 : 1.8)
  g += path(d, 'none', OUT, 0.9)
  if (face === 'wood') {
    // rim nails
    const n = shape === 'round' ? 12 : 8
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.2
      g += `<circle cx="${f(Math.cos(a) * (rx - 1.3))}" cy="${f(Math.sin(a) * (ry - 1.3))}" r="0.8" fill="${light(c.metal, 0.4)}"/>`
    }
  }
  if (shape === 'scutum') g += scutumBoss(c, id, markKind !== 'none')
  // the boss, unless a mark takes the middle
  const round = shape === 'round' || shape === 'targe' || shape === 'buckler' || shape === 'oval'
  if (markKind !== 'none' && shape !== 'buckler') {
    const mr = Math.min(rx, ry * 0.8) * (shape === 'round' || shape === 'targe' ? 0.6 : 0.74)
    const my = shape === 'heater' ? -2 : shape === 'kite' ? -6 : 0
    const plainFace = face === 'painted' || face === 'bordure' || face === 'winged' || face === 'wood' || face === 'leather' || face === 'steel'
    g += markSvg(markKind, 0, my, mr, plainFace ? tinct : '#f0e6cc')
  } else if (round) {
    const br = shape === 'buckler' ? 4.4 : shape === 'oval' ? 6 : 7.2
    g += `<circle r="${br + 1.4}" fill="${dark(c.metal, 0.3)}" opacity="0.5"/>`
    g += `<circle r="${br}" fill="url(#${id}m)" stroke="${OUT}" stroke-width="1"/>`
    g += `<circle cx="${f(-br * 0.35)}" cy="${f(-br * 0.35)}" r="${f(br * 0.35)}" fill="#ffffff" opacity="0.45"/>`
    if (shape === 'targe') g += path('M-1.6 -1.6 L0 -7 L1.6 -1.6 Z', light(c.metal, 0.2), OUT, 0.6)
  }
  void phase
  return g
}

/** Gradients a shield needs (add once to the defs). */
export function shieldDefs(id: string): string {
  return `<linearGradient id="${id}ft" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9cc0d8"/><stop offset="0.45" stop-color="#eef8ff"/><stop offset="0.55" stop-color="#d4ecf8"/><stop offset="1" stop-color="#7aa4c0"/></linearGradient><radialGradient id="${id}fl"><stop offset="0" stop-color="#ffd36a" stop-opacity="0.55"/><stop offset="0.5" stop-color="#ff9a3a" stop-opacity="0.2"/><stop offset="1" stop-color="#ff7a2a" stop-opacity="0"/></radialGradient><linearGradient id="${id}sq"><stop offset="0" stop-color="#000000" stop-opacity="0.42"/><stop offset="0.3" stop-color="#000000" stop-opacity="0"/><stop offset="0.42" stop-color="#ffffff" stop-opacity="0.2"/><stop offset="0.6" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.5"/></linearGradient><radialGradient id="${id}sl" cx="30%" cy="25%" r="85%"><stop offset="0" stop-color="#ffffff" stop-opacity="0.28"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.38"/></radialGradient>`
}

/** A shield held on the left arm at the front left, tilted so its face shows. */
export function heldShield(shape: string, size: string, face: string, markKind: string, c: Colors, id: string, at: Pt, tilt: number, phase: number): string {
  const k = size === 'small' ? 0.78 : size === 'large' ? 1.38 : 1.1
  const [rx, ry] = REACH[shape] ?? REACH.heater
  // the bigger the shield, the further out in front of the body it sits
  const square = shape === 'tower' || shape === 'scutum'
  const tall = square || shape === 'kite' || shape === 'oval'
  const cx = at[0] - 6 - rx * 0.12 * k
  const cy = at[1] - 6 - ry * 0.12 * k + (square ? 12 : tall ? 4 : 0)
  const g = shieldFace(shape, face, markKind, c, id, phase)
  return `<g transform="translate(${f(cx)} ${f(cy)}) rotate(${f((square ? -10 : -20) + tilt)}) scale(${f(k)} ${f(k * 0.78)})">${g}</g>`
}

/** A shield slung across the back, face up. */
export function backShield(shape: string, size: string, face: string, markKind: string, c: Colors, id: string, phase: number): string {
  const k = (size === 'small' ? 0.8 : size === 'large' ? 1.15 : 1) * (shape === 'tower' || shape === 'scutum' || shape === 'kite' ? 0.78 : 0.86)
  const g = shieldFace(shape, face, markKind, c, id, phase)
  const strap = line('M84 104 L116 132', dark(c.grip, 0.1), 3.2) + line('M84 104 L116 132', OUT, 0.6, 'opacity="0.5"')
  return strap + `<g transform="translate(100 ${shape === 'tower' || shape === 'scutum' || shape === 'kite' ? 124 : 120}) rotate(180) scale(${f(k)})">${g}</g>`
}

/** An animated shield hovering at the left front, bobbing, with a faint glow (under, body). */
export function floatingShield(markKind: string, c: Colors, id: string, phase: number): { under: string; body: string } {
  const bob = 2.5 * wave(phase, 0.1)
  const g = shieldFace('heater', 'steel', markKind, c, id, phase)
  return {
    under: `<circle cx="56" cy="${f(62 + bob)}" r="20" fill="${c.glow}" opacity="0.2"/>`,
    body: `<g transform="translate(56 ${f(62 + bob)}) rotate(${f(-14 + 3 * wave(phase, 0.3))}) scale(0.72 0.62)">${g}</g>`
  }
}

// ---------------------------------------------------------------- on the back

/** Gear worn on the back, drawn over the shoulders and under the head. */
export function backGear(kind: string, weapon: string, c: Colors, phase: number): string {
  const leather = mix(c.grip, '#6a4a2a', 0.3)
  if (kind === 'quiver') {
    const bolts = weapon.includes('crossbow')
    // a strap over the left shoulder, the quiver across the right shoulder blade
    let s = line('M82 96 Q96 110 110 124', dark(leather, 0.2), 2.6) + line('M82 96 Q96 110 110 124', OUT, 0.5, 'opacity="0.5"')
    s += path(taper([[100, 128], [106, 120], [112, 112], [117, 104]], 10, 11), leather, OUT, 1.1)
    s += line('M101.5 124.5 L115 106.5', light(leather, 0.25), 0.8, 'opacity="0.6"')
    s += line('M103 122.5 L109 126 M108.5 116 L114.5 119.5', dark(leather, 0.4), 1)
    // fletchings standing up out of the mouth
    const fl = [c.trim, '#e8e0cc', light(c.cloak, 0.3), c.trim, '#e8e0cc']
    const n = bolts ? 6 : 5
    for (let i = 0; i < n; i++) {
      const x = 113.5 + (i % 3) * 3 + (i > 2 ? 1.5 : 0)
      const y = 101.5 + Math.floor(i / 3) * 3.4 - (i % 3) * 1
      const sw = 0.4 * wave(phase, i * 0.17)
      s += bolts
        ? `<circle cx="${f(x)}" cy="${f(y)}" r="1.5" fill="${dark(c.grip, 0.1)}" stroke="${OUT}" stroke-width="0.5"/>`
        : path(`M${f(x + sw)} ${f(y - 3.4)} L${f(x + 1.7)} ${f(y + 1.6)} L${f(x - 1.7)} ${f(y + 1.6)} Z`, fl[i % fl.length], OUT, 0.5)
    }
    return s
  }
  if (kind === 'pack' || kind === 'bedroll') {
    let s = ''
    const roll = mix(c.cloak, '#7a6a50', 0.5)
    if (kind === 'pack') {
      s += line('M84 100 Q86 110 88 114 M116 100 Q114 110 112 114', dark(leather, 0.2), 2.4)
      s += path('M84 110 Q84 106 88 106 H112 Q116 106 116 110 V126 Q116 131 111 131 H89 Q84 131 84 126 Z', leather, OUT, 1.1)
      s += path('M85 112 Q100 108 115 112 V119 Q100 122 85 119 Z', dark(leather, 0.2), OUT, 0.8)
      s += path('M94 117 H97 V121 H94 Z M103 117 H106 V121 H103 Z', c.metal, OUT, 0.5)
      s += line('M87 125 H113', dark(leather, 0.35), 0.7, 'opacity="0.7"')
    }
    // a rolled blanket across the shoulders (on top of a pack)
    const y = kind === 'pack' ? 105 : 112
    s += path(`M80 ${y - 4.5} Q100 ${y - 6.5} 120 ${y - 4.5} Q123.5 ${y} 120 ${y + 4.5} Q100 ${y + 6.5} 80 ${y + 4.5} Q76.5 ${y} 80 ${y - 4.5} Z`, roll, OUT, 1)
    s += `<ellipse cx="79.8" cy="${y}" rx="2.4" ry="4.4" fill="${dark(roll, 0.15)}" stroke="${OUT}" stroke-width="0.6"/><ellipse cx="120.2" cy="${y}" rx="2.4" ry="4.4" fill="${dark(roll, 0.15)}" stroke="${OUT}" stroke-width="0.6"/>`
    s += line(`M80.2 ${y - 1.2} Q79 ${y} 80.2 ${y + 1.2}`, light(roll, 0.3), 0.6) + line(`M119.8 ${y - 1.2} Q121 ${y} 119.8 ${y + 1.2}`, light(roll, 0.3), 0.6)
    s += line(`M88 ${y - 5.5} V${y + 5.5} M112 ${y - 5.5} V${y + 5.5}`, dark(leather, 0.2), 1.8)
    s += line(`M84 ${y - 2.6} Q100 ${y - 4.2} 116 ${y - 2.6}`, light(roll, 0.25), 0.8, 'opacity="0.6"')
    return s
  }
  if (kind === 'marching-pack') return marchingPack(c)
  if (kind === 'scabbard') {
    // a blade sheathed across the back: hilt over the left shoulder, tip down at the right hip
    const steel = dark(c.metal, 0.1)
    let s = path(taper([[84, 102], [96, 114], [110, 126], [122, 136]], 7, 5), dark(leather, 0.15), OUT, 1)
    s += line('M85.5 101.5 L121 133.5', light(leather, 0.2), 0.7, 'opacity="0.6"')
    s += path('M118.5 130 L124.5 136 L122 139 L116 133 Z', c.metal, OUT, 0.7)
    s += path('M86.3 99.4 L82 104 L84 106 L88.3 101.4 Z', c.metal, OUT, 0.6)
    s += line('M79 96 L91 108', steel, 3.2) + line('M79 96 L91 108', OUT, 0.5, 'opacity="0.6"')
    s += path(taper([[85, 102], [82, 99], [79, 96], [76, 93]], 3.6, 3.6), c.grip, OUT, 0.7)
    s += `<circle cx="75" cy="92" r="2.8" fill="${steel}" stroke="${OUT}" stroke-width="0.7"/>`
    return s
  }
  return ''
}

// ---------------------------------------------------------------- helm crests

/** Something on top of a helm: a plume, a ridge, horns, little wings, or a stiff brush of horsehair. hy: the head's middle. */
export function crestOf(kind: string, c: Colors, hy: number, phase: number): string {
  const plume = c.plume ?? c.cloakTrim
  if (kind === 'plume') {
    // a full plume of feathers from the helm's crown, sweeping back and spilling over a little
    const sw = 2 * wave(phase, 0.2)
    let s = ''
    for (let i = 0; i < 5; i++) {
      const side = (i - 2) * 2
      const len = 24 - Math.abs(i - 2) * 3.5
      const tip: Pt = [100 + side * 2.2 + sw * (1 + i * 0.2), hy - 6 + len]
      s += path(taper([[100 + side * 0.4, hy - 8], [100 + side * 0.9, hy + 2], [100 + side * 1.7 + sw * 0.5, hy + len * 0.6], tip], 6.5, 1.5), i % 2 ? dark(plume, 0.12) : plume, OUT, 0.8)
      s += line(`M${f(100 + side * 0.5)} ${hy - 6} Q${f(100 + side * 1.1)} ${f(hy + len * 0.35)} ${f(tip[0])} ${f(tip[1] - 1)}`, light(plume, 0.35), 0.6, 'opacity="0.75"')
    }
    s += path(`M96.5 ${hy - 13} H103.5 V${hy - 7} H96.5 Z`, c.trim, OUT, 0.6)
    return s
  }
  if (kind === 'brush' || kind === 'crosswise') return brushCrest(kind === 'crosswise', c, hy, phase)
  if (kind === 'ridge')
    return path(`M98 ${hy - 15} Q100 ${hy - 17} 102 ${hy - 15} L102 ${hy + 14} Q100 ${hy + 16} 98 ${hy + 14} Z`, light(c.metal, 0.2), OUT, 1) + line(`M99.4 ${hy - 13} L99.4 ${hy + 12}`, '#ffffff', 0.6, 'opacity="0.5"')
  if (kind === 'horns') {
    const hc = '#e4d8bc'
    return both(path(taper([[89, hy - 2], [82, hy - 6], [74, hy - 4], [70, hy + 4]], 5.5, 1.2), hc, OUT, 0.9) + line(`M84 ${hy - 5} L83 ${hy - 1} M79 ${hy - 5} L78.5 ${hy - 1}`, dark(hc, 0.35), 0.6))
  }
  if (kind === 'wings') {
    const w = light(c.metal, 0.15)
    return both(
      path(`M88 ${hy - 4} Q78 ${hy - 8} 74 ${hy + 2} Q76 ${hy + 4} 78 ${hy + 3} Q78 ${hy + 7} 81 ${hy + 7} Q82 ${hy + 10} 86 ${hy + 8} Z`, w, OUT, 0.9) +
        line(`M86 ${hy - 2} L77 ${hy + 1.5} M86.5 ${hy + 1} L80 ${hy + 5.5}`, dark(c.metal, 0.3), 0.6)
    )
  }
  return ''
}

void rot
