/**
 * More weapons for people sprites, from 2e's armoury and its cousins: ancestry weapons (dwarven
 * waraxe, elven curve blade, gnome hooked hammer, orc necksplitter, halfling sling staff, goblin
 * dogslicer and horsechopper), martial-arts weapons (bo staff, nunchaku, kama, sai, tekko-kagi, temple
 * sword, bladed scarf, meteor hammer, spiked chain), swords from far shores (katana, falcata, khopesh,
 * nine-ring sword, sawtooth saber, kukri, katar), and powder and string (pistol, musket, hand and
 * repeating crossbows, sling). Every system can use them. Drawn top-down, facing north, in the person's
 * 200 × 200 box, with the same helpers and hold points as gear.ts. All shapes are original.
 */

import { OUT, dark, f, light, line, mix, path, spikes, taper, wave } from './kit'
import type { Colors, Pt } from './kit'
import type { Hold, WeaponKit } from './gear'

/** One-handed: in the right hand (and many can go in the left as an off-hand weapon). */
export const ARSENAL_ONE_HANDED = [
  'bastard-sword', 'katana', 'falcata', 'nine-ring-sword', 'khopesh', 'sawtooth-saber', 'kukri', 'dogslicer',
  'orc-necksplitter', 'war-razor', 'main-gauche', 'katar', 'tekko-kagi', 'sai', 'kama', 'temple-sword',
  'gnome-hooked-hammer', 'dwarven-waraxe', 'nunchaku', 'whip', 'starknife', 'sling', 'pistol', 'hand-crossbow'
] as const
/** Both hands (a shield goes on the back). The javelin is thrown from one hand, like a spear beside a shield. */
export const ARSENAL_TWO_HANDED = [
  'elven-curve-blade', 'horsechopper', 'ranseur', 'partisan', 'scythe', 'war-flail', 'bo-staff', 'spiked-chain', 'meteor-hammer',
  'bladed-scarf', 'sling-staff', 'musket', 'repeating-crossbow'
] as const
export const ARSENAL_WEAPONS = [...ARSENAL_ONE_HANDED, 'javelin', ...ARSENAL_TWO_HANDED] as const
/** Good in the left hand too. */
export const ARSENAL_OFFHAND = ['kama', 'sai', 'main-gauche', 'katar', 'tekko-kagi', 'nunchaku', 'kukri', 'war-razor', 'dogslicer', 'khopesh', 'sawtooth-saber', 'katana', 'starknife', 'pistol', 'hand-crossbow', 'whip'] as const

const WOOD = '#8a6236'
const BONE = '#e4d8bc'
const BRASS = '#c8a048'
const ring = (cx: number, cy: number, r: number, stroke: string, w = 1.1): string =>
  `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="none" stroke="${OUT}" stroke-width="${f(w + 0.8)}"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="none" stroke="${stroke}" stroke-width="${f(w)}"/>`
const dot = (cx: number, cy: number, r: number, fill: string): string => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${fill}" stroke="${OUT}" stroke-width="0.5"/>`
/** Points along a quadratic curve. */
const quad = (a: Pt, b: Pt, c: Pt, t: number): Pt => [(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * b[0] + t * t * c[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * b[1] + t * t * c[1]]

/** The weapon and its hold, or null for a kind this file doesn't know. */
export function arsenalOf(kind: string, c: Colors, id: string, lit: boolean, phase: number, K: WeaponKit): Hold | null {
  const { steel, guard, sparkle, grip, haft, blade, cross, pommel, oneHand, axeBit } = K
  const edge = (d: string, w = 0.8): string => line(d, light(c.blade, 0.6), w, 'opacity="0.85"')
  const twoHand = (w: string, glowAt?: [Pt, number, number]): Hold => ({ w, hands: [[100, 84], [100, 68]], pivot: [100, 86], turn: 24, ...(glowAt ? { glowAt } : {}) })
  const pole = (w: string, glowAt?: [Pt, number, number]): Hold => ({ w, hands: [[100, 90], [100, 64]], pivot: [100, 88], turn: 26, ...(glowAt ? { glowAt } : {}) })
  /** A long two-handed haft for polearms, with a butt cap. */
  const longHaft = (top: number): string => haft(100, 126, 100, top, 3.3) + path('M97.6 122 H102.4 V128 H97.6 Z', c.metal, OUT, 0.5)
  switch (kind) {
    // ------------------------------------------------------------ swords
    case 'bastard-sword':
      // a hand-and-a-half sword: longer than a longsword, a long grip with a ring halfway, a pear pommel
      return oneHand(
        blade(128, 12, 66, 8) +
          cross(128, 67, 12.5, 2.6) +
          grip(128, 71, 89, 2.7) +
          path('M125 79.2 H131 V81 H125 Z', guard, OUT, 0.5) +
          path('M124.8 91 Q128 88.5 131.2 91 Q131 95.5 128 96 Q125 95.5 124.8 91 Z', guard, OUT, 0.8) +
          sparkle(128, 12, 66),
        [[128, 40], 12, 34]
      )
    case 'katana': {
      // a slim blade with a gentle curve, a wavy temper line, a round guard and a long diamond-wrapped grip
      let s = path('M125.8 66 Q125 40 128.6 16 Q130.4 9 133 6 Q133.4 13 131.8 21 Q129.6 42 130.4 66 Z', steel, OUT, 1)
      s += line('M129.6 62 Q129 44 130.8 26 Q131.6 17 132.6 9', light(c.blade, 0.7), 0.9)
      let hamon = 'M128.6 62'
      for (let y = 58; y > 18; y -= 4) hamon += ` Q${f(129.8 + ((y / 4) % 2 ? 0.8 : -0.4) + (66 - y) * 0.04)} ${f(y + 2)} ${f(129.2 + (66 - y) * 0.05)} ${y}`
      s += line(hamon, '#ffffff', 0.6, 'opacity="0.55"')
      s += path('M125.2 62.5 H130.8 V66 H125.2 Z', BRASS, OUT, 0.5)
      s += `<ellipse cx="128" cy="67.4" rx="7" ry="2.8" fill="${dark(c.metal, 0.3)}" stroke="${OUT}" stroke-width="0.9"/><ellipse cx="126.4" cy="66.8" rx="2.6" ry="0.9" fill="#ffffff" opacity="0.25"/>`
      s += path('M125.4 69 H130.6 V91 H125.4 Z', '#ece4d0', OUT, 0.8)
      let wrap = ''
      for (let y = 70; y < 90; y += 3.4) wrap += `M125.4 ${f(y)} L130.6 ${f(y + 1.7)} L125.4 ${f(y + 3.4)} M130.6 ${f(y)} L125.4 ${f(y + 1.7)} L130.6 ${f(y + 3.4)} `
      s += line(wrap, '#1e1a1c', 1.3)
      s += path('M125.2 90.6 H130.8 Q131 93.6 128 94 Q125 93.6 125.2 90.6 Z', dark(c.metal, 0.3), OUT, 0.6)
      return oneHand(s + sparkle(130, 10, 64), [[130, 36], 9, 32])
    }
    case 'falcata': {
      // a forward-curving blade that swells towards the point, a hooked hilt closing over the knuckles, a bird-head pommel
      const s =
        path('M125.6 66 Q123.4 52 126.4 40 Q129 30 126 20 Q132 17 136.6 25 Q139 35 135 45 Q131.6 54 131 66 Z', steel, OUT, 1.1) +
        edge('M131.6 62 Q132.6 52 135.4 44 Q138 36 136 27') +
        line('M128 62 Q127 50 128.6 40', dark(c.blade, 0.3), 0.8, 'opacity="0.7"') +
        path('M121 66 H135 Q136.4 68 135 70 H121 Q119.6 68 121 66 Z', guard, OUT, 0.8) +
        grip(128, 70, 84, 2.6) +
        line('M134.8 69 Q139.5 77 133.5 86', guard, 2.2) +
        path('M124.8 83.6 Q126 89 131.4 88.6 Q133.8 86.8 133.4 84.6 Q130 86.4 128 84 Z', guard, OUT, 0.8) +
        dot(129.4, 86.2, 0.6, OUT) +
        sparkle(131, 22, 62)
      return oneHand(s, [[131, 42], 12, 26])
    }
    case 'nine-ring-sword': {
      // a broad single-edged blade, nine brass rings threaded through the spine, a ring pommel with a tassel
      let s = path('M123 66 L123 22 Q123 13 128.6 9 Q135 11 135.6 22 Q136.6 44 133.4 66 Z', steel, OUT, 1.1)
      s += edge('M134.2 62 Q135.6 44 134.6 22 Q134 14 129.6 10.6')
      s += line('M125.4 22 L125.4 63', dark(c.blade, 0.35), 0.9, 'opacity="0.6"')
      for (let i = 0; i < 9; i++) {
        const y = 22 + i * 4.6
        s += dot(124.6, y, 0.7, dark(c.blade, 0.5)) + ring(121.4, y + 0.6, 2.1, BRASS, 0.9)
      }
      s += `<ellipse cx="128" cy="67.6" rx="8" ry="2.6" fill="${guard}" stroke="${OUT}" stroke-width="0.8"/>`
      s += grip(128, 70, 84, 2.6) + ring(128, 87.4, 3, guard, 1.4)
      const sw = 2 * wave(phase, 0.2)
      s += path(`M128 90 Q${f(126 + sw)} 96 ${f(124 + sw * 1.5)} 102 L${f(127 + sw * 1.5)} 102.6 Q${f(128 + sw)} 96 129.4 90 Z`, c.cloak, OUT, 0.6)
      return oneHand(s + sparkle(130, 12, 64), [[129, 38], 12, 30])
    }
    case 'khopesh': {
      // a sickle-sword: a straight neck, then a deep crescent hooking out to the right
      const s =
        path('M126 66 L126 46 Q120 28 131 17 Q141 10 148.6 17.6 Q141 15.6 135 22.4 Q128.6 31 131.2 46 L131.2 66 Z', steel, OUT, 1.1) +
        edge('M126.8 44 Q122 29 131.6 19 Q139 12.6 146.6 16') +
        path('M122.6 66 H134.6 V69.6 H122.6 Z', guard, OUT, 0.7) +
        grip(128, 69.6, 84, 2.6) +
        path('M124.6 84 H131.4 L130.4 87.6 H125.6 Z', guard, OUT, 0.6) +
        sparkle(131, 20, 62)
      return oneHand(s, [[132, 32], 14, 22])
    }
    case 'sawtooth-saber': {
      // a curved saber with a row of hooked teeth along its back edge
      const a: Pt = [125.5, 66]
      const b: Pt = [123.4, 44]
      const e: Pt = [131, 28]
      let teeth = ''
      for (let i = 1; i <= 7; i++) {
        const [x, y] = quad(a, b, e, i / 8.2)
        teeth += `M${f(x + 0.4)} ${f(y + 2.2)} L${f(x - 3.4)} ${f(y - 1.6)} L${f(x + 0.4)} ${f(y - 0.6)} Z `
      }
      const s =
        path(teeth, c.blade, OUT, 0.7) +
        path('M125.5 66 Q123.4 44 131 28 Q134.6 21.6 138.6 19.6 Q139.4 29.6 135.4 41 Q131.6 53 131.6 66 Z', steel, OUT, 1.1) +
        edge('M131.6 62 Q132.6 49 136 39.6 Q138.4 31 138.4 22') +
        path('M120 66 H136 Q138 68 136 70 H120 Q118 68 120 66 Z', guard, OUT, 0.8) +
        grip(128, 70, 82, 2.5) +
        pommel(128, 84.6, 2.8) +
        sparkle(131, 24, 64)
      return oneHand(s, [[131, 40], 12, 30])
    }
    case 'kukri': {
      // a heavy blade bent forward at the middle, a notch by the bolster, a flared butt
      const s =
        path('M125.8 66 Q124 54 127 44 Q131 34 140.4 28.6 Q145 28.4 143 33.6 Q136.4 42.6 133.6 50 Q131.6 57 131.4 62 L129.4 63.4 L131.2 66 Z', steel, OUT, 1.1) +
        edge('M131 60 Q132.4 50 136.4 43 Q140 36.4 142.6 31.6') +
        path('M124.4 66 H131.6 V69.4 H124.4 Z', BRASS, OUT, 0.6) +
        grip(128, 69.4, 82, 2.7) +
        path('M124.4 82 H131.6 L133.6 86 H122.4 Z', BRASS, OUT, 0.7) +
        sparkle(132, 32, 62)
      return oneHand(s, [[134, 42], 10, 18])
    }
    case 'dogslicer': {
      // a goblin's short curved blade, crude, with holes drilled to lighten it, rag-wrapped grip
      const s =
        path('M125.6 66 Q124 54 128 46 Q132 40 137 38.6 Q138 46 134.6 52 Q132 58 131.4 66 Z', steel, OUT, 1.1) +
        dot(129.2, 54, 1.4, dark(c.blade, 0.6)) + dot(131.6, 47.4, 1.2, dark(c.blade, 0.6)) +
        edge('M131.8 62 Q132.6 56 134.8 51 Q137 46 137 41') +
        path('M123 65.6 L134 66.4 L133.4 69.6 L122.6 68.6 Z', dark(c.metal, 0.2), OUT, 0.7) +
        path('M125.2 69.4 H130.8 V82 H125.2 Z', mix(c.grip, '#8a7a5a', 0.4), OUT, 0.8) +
        line('M125.2 72 L130.8 70.6 M125.2 75.6 L130.8 73.4 M125.2 79 L130.8 77.4', dark(c.grip, 0.3), 0.8) +
        sparkle(131, 42, 64)
      return oneHand(s, [[131, 52], 9, 16])
    }
    case 'orc-necksplitter': {
      // a heavy chopping blade, broad and notched at the top, a back spike, a long grip
      const s =
        path('M125 66 L124 40 Q121.6 26 127.4 19 Q138 13.6 147 22 Q146.6 27 142 28 L141 31 Q137.6 33 135.4 38 Q133 48 132.4 66 Z', steel, OUT, 1.2) +
        path('M124.4 34 L117 30.6 L124 40 Z', c.blade, OUT, 0.8) +
        edge('M128 19.6 Q137.4 15.4 145.6 22.4', 1.1) +
        line('M128 26 L128 62', dark(c.blade, 0.35), 1, 'opacity="0.5"') +
        dot(130, 30, 1.1, dark(c.blade, 0.55)) +
        path('M121.6 66 H135.6 V70 H121.6 Z', dark(c.metal, 0.2), OUT, 0.8) +
        grip(128, 70, 88, 2.8) +
        path('M124.2 88 H131.8 L130 92 H126 Z', dark(c.metal, 0.2), OUT, 0.7) +
        sparkle(132, 20, 62)
      return oneHand(s, [[134, 30], 16, 20])
    }
    case 'war-razor': {
      // a broad square-tipped blade swung out from bone scales, a brass pin at the pivot
      const s =
        path('M125.4 70 Q126 60 126.6 48 Q127 40.6 133.6 40 L140.4 40.6 Q141.6 45 139 48 L135.4 49 Q133 58 131.6 70 Z', steel, OUT, 1.1) +
        edge('M138.8 41.6 L140 45') +
        line('M127.6 66 Q128 56 128.6 48', light(c.blade, 0.5), 0.6) +
        path('M125 70 H131.4 Q132 79 131 87 Q128 89 125.4 87 Q124.4 79 125 70 Z', BONE, OUT, 0.9) +
        line('M126.4 73 Q126 79 126.6 85', '#ffffff', 0.6, 'opacity="0.6"') +
        dot(128.2, 72, 1.2, BRASS) +
        dot(128.2, 84.6, 0.9, BRASS) +
        sparkle(133, 42, 66)
      return oneHand(s, [[132, 50], 10, 16])
    }
    case 'main-gauche':
      // a parrying dagger: long straight quillons, a triangular shell over the hand
      return oneHand(
        blade(128, 38, 66, 6.2) +
          path('M117 71 Q128 62 139 71 Q134 75 128 74.6 Q122 75 117 71 Z', guard, OUT, 0.9) +
          line('M120.6 70 Q128 64.6 135.4 70', light(c.metal, 0.4), 0.6) +
          line('M113 66.6 L143 66.6', guard, 2.4) + line('M113 66.6 L143 66.6', OUT, 0.5, 'opacity="0.5"') +
          dot(113, 66.6, 1.8, guard) + dot(143, 66.6, 1.8, guard) +
          grip(128, 74, 84, 2.3) +
          pommel(128, 86.6, 2.6) +
          sparkle(128, 40, 66),
        [[128, 52], 7, 16]
      )
    case 'katar': {
      // a punch dagger: the fist inside an H-frame, a long triangular blade straight out in front
      const s =
        path('M128 30 L133.6 62 L128 66 L122.4 62 Z', steel, OUT, 1.1) +
        line('M128 34 L128 62', dark(c.blade, 0.35), 1) +
        line('M126 38 L124 60', light(c.blade, 0.6), 0.6) +
        path('M120 62 H136 V66 H120 Z', guard, OUT, 0.8) +
        path('M119 64 H122.4 V88 H119 Z M133.6 64 H137 V88 H133.6 Z', guard, OUT, 0.8) +
        path('M122 74.6 H134 V77.4 H122 Z M122 79 H134 V81.8 H122 Z', dark(c.metal, 0.2), OUT, 0.6) +
        sparkle(128, 32, 62)
      return oneHand(s, [[128, 46], 7, 18])
    }
    case 'tekko-kagi': {
      // three long claws standing out past the knuckles, on a band strapped over the back of the hand
      let s = ''
      for (const dx of [-4, 0, 4]) s += path(taper([[128 + dx, 72], [128 + dx * 1.1, 60], [128 + dx * 1.2 + 1, 48], [128 + dx * 1.25 + 2.4, 40]], 2.4, 0.6), steel, OUT, 0.8)
      s += path('M121.6 68 H134.4 V74 H121.6 Z', dark(c.metal, 0.15), OUT, 0.8)
      s += line('M121.6 79.6 H134.4', dark(c.grip, 0.1), 2.4)
      s += sparkle(128, 42, 70)
      return oneHand(s, [[129, 54], 8, 16])
    }
    case 'sai': {
      // a blunt round prong with two side prongs curving up from the guard
      const s =
        path('M126.8 70 L126.8 32 Q128 28 129.2 32 L129.2 70 Z', steel, OUT, 0.9) +
        line('M127.4 34 L127.4 68', light(c.blade, 0.6), 0.6) +
        path('M127 70.4 Q134 71 137 66 Q138.6 60 136.6 54 L135.2 54.4 Q136.4 60 134.6 64.6 Q132 68 127 68 Z', c.blade, OUT, 0.8) +
        path('M129 70.4 Q122 71 119 66 Q117.4 60 119.4 54 L120.8 54.4 Q119.6 60 121.4 64.6 Q124 68 129 68 Z', c.blade, OUT, 0.8) +
        grip(128, 71, 83, 2.2) +
        pommel(128, 85, 2.4)
      return oneHand(s, [[128, 48], 7, 20])
    }
    case 'kama': {
      // a short wooden handle with a straight blade set across its top, edge facing in
      const s =
        haft(128, 88, 128, 44, 3.6, WOOD) +
        path('M124.6 44 H131.4 V50 H124.6 Z', c.metal, OUT, 0.7) +
        path('M127.4 42 Q118 38.6 105 41.6 Q107.4 44.6 116 46 L127.4 49 Z', steel, OUT, 1) +
        edge('M106.4 43 Q115.6 45 126.6 48') +
        sparkle(116, 38, 48)
      return oneHand(s, [[118, 44], 12, 8])
    }
    case 'temple-sword': {
      // a heavy blade that widens and hooks forward near the point, two notches by the guard, a ring pommel
      const s =
        path('M125.6 66 L125.6 55 Q123.2 53.4 125.6 51.4 L125.6 36 Q124.4 24 129.4 15 Q136.6 12.4 138 20 Q137.6 28 133.6 36 L131.4 44 L131.4 51.4 Q133.8 53.4 131.4 55 L131.4 66 Z', steel, OUT, 1.1) +
        edge('M137.2 20.6 Q136.6 28 132.8 35.6 L130.6 44') +
        line('M128.4 24 L128.4 50', dark(c.blade, 0.35), 0.9, 'opacity="0.6"') +
        cross(128.4, 67, 9, 1.2) +
        grip(128.4, 71, 83, 2.5) +
        ring(128.4, 86.4, 2.8, guard, 1.3) +
        sparkle(130, 16, 64)
      return oneHand(s, [[131, 32], 10, 26])
    }
    // ------------------------------------------------------------ axes and hammers
    case 'dwarven-waraxe': {
      // a broad, heavy bit with a back spike, runes on the cheek, iron bands down the haft
      let s = haft(128, 94, 128, 22, 4.8) + path('M125 22 H131 V44 H125 Z', c.metal, OUT, 0.8)
      s += line('M123.4 56 H132.6 M123.4 70 H132.6', c.metal, 2.4) + line('M123.4 56 H132.6 M123.4 70 H132.6', OUT, 0.4, 'opacity="0.6"')
      s += axeBit(131, 22, 1.35, true)
      s += line('M138 30 L141 36 L138 40 M143 32 L144 40 M141.4 30.6 L145.4 31.4', c.trim, 0.9)
      s += path('M124.4 94 H131.6 L130 99 H126 Z', c.metal, OUT, 0.7)
      return oneHand(s + sparkle(140, 20, 48), [[138, 34], 20, 20])
    }
    case 'gnome-hooked-hammer': {
      // a squat hammer head on the right, a long hook curling down on the left
      const s =
        haft(128, 90, 128, 30, 4.2) +
        path('M124.6 26 H131.4 V40 H124.6 Z', c.metal, OUT, 0.8) +
        path('M131 26 H141 Q143 32 141 38 H131 Z', c.blade, OUT, 1) +
        path('M141 27.6 H144.6 V36.4 H141 Z', dark(c.blade, 0.15), OUT, 0.7) +
        line('M132.4 28.4 H140', light(c.blade, 0.45), 0.9) +
        path('M125 28 Q113 26 109 34 Q107.6 41 111.6 44 Q112 38 115 34.6 Q119 31.6 125 34 Z', c.blade, OUT, 1) +
        edge('M124 29.4 Q114 28 110.4 35') +
        sparkle(128, 24, 42)
      return oneHand(s, [[127, 32], 18, 12])
    }
    // ------------------------------------------------------------ flexible and thrown
    case 'nunchaku': {
      // one stick in the fist, a short chain, the other stick swinging round in front
      const a = -0.9 + 0.5 * wave(phase, 0.05)
      const top: Pt = [128, 66]
      const j: Pt = [top[0] + Math.cos(a - 1.2) * 8, top[1] + Math.sin(a - 1.2) * 8]
      const end: Pt = [j[0] + Math.cos(a) * 20, j[1] + Math.sin(a) * 20]
      let s = path(taper([[128, 88], [128, 81], [128, 74], [128, 66]], 4.4, 4.4), dark(WOOD, 0.1), OUT, 0.9)
      s += line('M126.6 84 L126.6 70', light(WOOD, 0.3), 0.7, 'opacity="0.6"')
      for (let i = 1; i <= 3; i++) {
        const t = i / 4
        s += `<ellipse cx="${f(top[0] + (j[0] - top[0]) * t)}" cy="${f(top[1] + (j[1] - top[1]) * t)}" rx="1.3" ry="1.8" fill="none" stroke="${c.metal}" stroke-width="0.9"/>`
      }
      s += path(taper([j, [j[0] + (end[0] - j[0]) / 3, j[1] + (end[1] - j[1]) / 3], [j[0] + ((end[0] - j[0]) * 2) / 3, j[1] + ((end[1] - j[1]) * 2) / 3], end], 4.4, 4.4), dark(WOOD, 0.1), OUT, 0.9)
      return oneHand(s)
    }
    case 'whip': {
      // a braided handle and a long lash snaking out in front, swaying
      const w1 = 6 * wave(phase, 0.1)
      const w2 = 9 * wave(phase, 0.35)
      const lash: [Pt, Pt, Pt, Pt] = [[128, 70], [148 + w1, 46], [112 + w2, 40], [100 + w2 * 1.4, 22]]
      const s =
        path(taper(lash, 2.8, 0.7), dark(c.grip, 0.15), OUT, 0.7) +
        path(`M${f(lash[3][0] - 1)} ${f(lash[3][1])} l-2 -4 l3 1 Z`, light(c.grip, 0.3), OUT, 0.4) +
        path('M125.6 70 H130.4 V88 H125.6 Z', c.grip, OUT, 0.8) +
        line('M125.6 72 L130.4 74 M125.6 76 L130.4 78 M125.6 80 L130.4 82 M125.6 84 L130.4 86', dark(c.grip, 0.45), 0.7) +
        dot(128, 89, 2.4, c.metal)
      return oneHand(s)
    }
    case 'starknife': {
      // a four-pointed star of blades round a ring, held by the hub
      let s = ''
      for (let i = 0; i < 4; i++) {
        const long = i === 0 ? 20 : 13
        s += `<g transform="rotate(${i * 90} 128 64)">${path(`M128 ${64 - long} L131.4 ${64 - 4} L124.6 ${64 - 4} Z`, steel, OUT, 0.9)}${line(`M127 ${64 - long + 4} L126 60`, light(c.blade, 0.6), 0.5)}</g>`
      }
      s += ring(128, 64, 4.6, guard, 2.2)
      s += path('M126 66 H130 V80 H126 Z', c.grip, OUT, 0.7)
      return oneHand(s + sparkle(128, 44, 60), [[128, 56], 12, 14])
    }
    case 'sling': {
      // two cords from the fist and a stone in a leather cup, whirling round in front
      const a = phase * Math.PI * 2
      const p: Pt = [134 + Math.cos(a) * 14, 50 + Math.sin(a) * 9]
      const s =
        line(`M127 74 Q${f((127 + p[0]) / 2 - 3)} ${f((74 + p[1]) / 2)} ${f(p[0] - 2)} ${f(p[1])} M129 74 Q${f((129 + p[0]) / 2 + 3)} ${f((74 + p[1]) / 2)} ${f(p[0] + 2)} ${f(p[1])}`, '#d8c8a0', 0.8) +
        `<ellipse cx="${f(p[0])}" cy="${f(p[1])}" rx="4" ry="3" fill="${c.grip}" stroke="${OUT}" stroke-width="0.8"/>` +
        dot(p[0], p[1] - 0.6, 1.8, '#9a9488')
      return oneHand(s)
    }
    case 'javelin': {
      // a light throwing spear held overhand: a slim leaf point, a cord grip at the balance
      const s =
        haft(128, 112, 128, 22, 2.6) +
        path('M128 6 Q132 15 130 22 L126 22 Q124 15 128 6 Z', steel, OUT, 0.9) +
        line('M128 9 L128 20', dark(c.blade, 0.3), 0.7) +
        path('M126 22 H130 V26 H126 Z', c.metal, OUT, 0.5) +
        line('M126 70 L130 71.4 M126 73 L130 74.4 M126 76 L130 77.4 M126 79 L130 80.4', '#d8c8a0', 0.9) +
        sparkle(128, 8, 22)
      return { w: s, hands: [[76, 96], [128, 76]], pivot: [128, 76], turn: 4, glowAt: [[128, 14], 6, 10] }
    }
    // ------------------------------------------------------------ powder and string
    case 'pistol': {
      // a flintlock held out at arm's length: wooden stock, a long barrel, the lock and its cock on the side
      const s =
        path('M125.4 76 Q124.6 70 125.6 64 L125.6 40 H130.4 V64 Q132.4 70 131.6 76 Q133 84 131 90 Q128 92.6 125.6 90 Q124.2 84 125.4 76 Z', WOOD, OUT, 1) +
        path('M126 28 H130 V58 H126 Z', c.metal, OUT, 0.9) +
        line('M127 30 L127 56', light(c.metal, 0.5), 0.7) +
        path('M125.4 27 H130.6 V30 H125.4 Z', BRASS, OUT, 0.5) +
        path('M131 60 H135 V67 H131 Z', dark(c.metal, 0.15), OUT, 0.6) +
        path('M133 66 Q137.4 64 137 60 L135 60.6 Q135.2 63 133 64 Z', c.metal, OUT, 0.6) +
        path('M125 88 Q128 86 131.4 88 L131 91 Q128 93.4 125.6 91 Z', BRASS, OUT, 0.6)
      return { ...oneHand(s), glowAt: [[128, 26], 5, 5] }
    }
    case 'hand-crossbow': {
      // a small crossbow in one hand: short stock, a steel prod across the front, a bolt laid ready
      const s =
        path('M125 46 H131 L131.4 80 Q128 83 124.6 80 Z', c.grip, OUT, 0.9) +
        path(taper([[112, 52], [119, 45], [137, 45], [144, 52]], 2.8, 2.8), c.metal, OUT, 0.9) +
        line('M113 51.6 L128 60 L143 51.6', '#e8e0cc', 0.7) +
        path('M127.2 38 L128.8 38 L128.8 60 L127.2 60 Z', c.grip, OUT, 0.4) +
        path('M128 32 L129.8 38.6 L126.2 38.6 Z', c.blade, OUT, 0.5)
      return { ...oneHand(s), over: true }
    }
    case 'musket': {
      // a long gun rested on the right shoulder, pointing ahead: walnut stock, a long barrel with bands, the lock outside
      const s =
        path('M95.6 96 Q94.6 88 96.4 80 L97 44 H103 L103.6 80 Q105.4 88 104.4 96 Q100 99.4 95.6 96 Z', WOOD, OUT, 1.1) +
        line('M98 92 L98.6 48', light(WOOD, 0.3), 0.8, 'opacity="0.6"') +
        path('M98 6 H102 V50 H98 Z', c.metal, OUT, 0.9) +
        line('M99 8 L99 48', light(c.metal, 0.5), 0.7) +
        line('M96.8 18 H103.2 M96.8 32 H103.2', BRASS, 1.6) +
        path('M97.4 4 H102.6 V7 H97.4 Z', c.metal, OUT, 0.5) +
        path('M103 62 H108 V71 H103 Z', dark(c.metal, 0.15), OUT, 0.7) +
        path('M105.6 70 Q111 68 110.4 62.4 L108.2 63 Q108.6 66 105.6 67.6 Z', c.metal, OUT, 0.6) +
        path('M95.4 94 Q100 92 104.6 94 L104.4 97.4 Q100 100 95.6 97.4 Z', BRASS, OUT, 0.6)
      // drawn at x 100 and shifted so the butt sits in the right shoulder
      return { w: `<g transform="translate(24 2)">${s}</g>`, hands: [[122, 58], [128, 84]], pivot: [124, 92], turn: -3, over: true, glowAt: [[124, 6], 6, 6] }
    }
    case 'repeating-crossbow': {
      // a crossbow with a box magazine of bolts on top and a lever to work it
      const s =
        path('M96 40 H104 L105 86 Q100 90 95 86 Z', c.grip, OUT, 1) +
        path(taper([[77, 50], [87, 40], [113, 40], [123, 50]], 3.6, 3.6), c.metal, OUT, 1) +
        line('M79 49 L100 58 L121 49', '#e8e0cc', 0.8) +
        path('M94.6 42 H105.4 V62 H94.6 Z', dark(c.grip, 0.15), OUT, 0.9) +
        line('M96.4 46 H103.6 M96.4 50 H103.6 M96.4 54 H103.6 M96.4 58 H103.6', light(c.grip, 0.25), 0.7) +
        path('M98.6 30 L101.4 30 L101.4 42 L98.6 42 Z', c.grip, OUT, 0.5) +
        path('M100 24 L102.2 31 L97.8 31 Z', c.blade, OUT, 0.5) +
        path(`M105 56 Q116 ${f(60 + 2 * wave(phase))} 118 72 L115.6 72.6 Q114 63 105 60 Z`, c.metal, OUT, 0.7)
      return { w: s, hands: [[96, 76], [104, 62]], pivot: [100, 74], turn: 0, over: true }
    }
    // ------------------------------------------------------------ two-handed blades and polearms
    case 'elven-curve-blade':
      // a long, slender, gently curved blade, a leaf guard and a long grip, held two-handed
      return twoHand(
        path('M97.6 57 Q96.2 30 99.6 6 Q102 -6 107 -12 Q107.6 -2 105.4 10 Q102.4 32 102.4 57 Z', steel, OUT, 1.1) +
          edge('M101.4 54 Q101.4 30 104 10 Q105.4 0 106.4 -8', 0.9) +
          path('M100 56 Q90 58.4 86 55.6 Q92 54 100 54 Q108 54 114 55.6 Q110 58.4 100 56 Z', guard, OUT, 0.8) +
          path('M100 56 Q108.6 59 112 63 Q105 61.4 100 59.6 Q95 61.4 88 63 Q91.4 59 100 56 Z', light(guard, 0.15), OUT, 0.6) +
          grip(100, 60, 86, 2.5) +
          path('M100 86 Q103.4 90 100 96 Q96.6 90 100 86 Z', guard, OUT, 0.7) +
          sparkle(101, -6, 54),
        [[101, 22], 12, 40]
      )
    case 'horsechopper':
      // a long haft with a broad chopping blade and a hook on the back for pulling riders down
      return pole(
        longHaft(20) +
          path('M97.6 22 L97.6 -4 Q104 -8 110.4 0 Q114.4 10 110.4 24 L102.4 22 Z', steel, OUT, 1.1) +
          edge('M104.6 -5 Q112.6 2 111.4 20') +
          path('M97.6 14 Q88 13 84.6 4 Q91 9 97.6 8 Z', c.blade, OUT, 0.9) +
          path('M97.2 20 H102.8 V30 H97.2 Z', c.metal, OUT, 0.6) +
          sparkle(104, -2, 20),
        [[104, 8], 12, 16]
      )
    case 'ranseur':
      // a long central spike with two short swept prongs at its foot
      return pole(
        longHaft(24) +
          path('M100 -4 L103 16 L97 16 Z', steel, OUT, 1) +
          line('M100 0 L100 14', light(c.blade, 0.55), 0.6) +
          path('M97.4 16 Q88 16 84 6 Q85.6 4 87.6 6 Q90.4 12 97.4 12 Z M102.6 16 Q112 16 116 6 Q114.4 4 112.4 6 Q109.6 12 102.6 12 Z', c.blade, OUT, 0.9) +
          path('M97 16 H103 V28 H97 Z', c.metal, OUT, 0.7) +
          sparkle(100, -2, 26),
        [[100, 8], 14, 14]
      )
    case 'partisan': {
      // a partisan: a long, broad, double-edged blade with a raised midrib, and at its foot two flaring wings
      // that sweep up to points and down to hooks to catch blows; a collared socket
      // and riveted langets down the haft
      const s =
        longHaft(42) +
        '<g transform="translate(0 8)">' +
        // langets: steel strips riveted down the haft
        path('M97.2 34 H98.6 V54 H97.2 Z M101.4 34 H102.8 V54 H101.4 Z', c.metal, OUT, 0.5) +
        `<circle cx="98" cy="44" r="0.7" fill="${dark(c.metal, 0.4)}"/><circle cx="102" cy="50" r="0.7" fill="${dark(c.metal, 0.4)}"/>` +
        // the socket and its collars
        path('M96.6 24 H103.4 L102.8 34 H97.2 Z', c.metal, OUT, 0.8) +
        path('M96 26 H104 V28 H96 Z M96.4 31.4 H103.6 V33.2 H96.4 Z', dark(c.metal, 0.2), OUT, 0.5) +
        // the wings: up-swept points, a curl and a hook below
        path(
          'M100 12 Q92 12 86 6 Q84.6 7 85.6 9.4 Q83.4 10.6 84.4 13 Q86 13.4 86.6 15.2 Q84.2 17 86 20.6 Q90 18.6 93 21 L97 24 H103 L107 21 Q110 18.6 114 20.6 Q115.8 17 113.4 15.2 Q114 13.4 115.6 13 Q116.6 10.6 114.4 9.4 Q115.4 7 114 6 Q108 12 100 12 Z',
          steel, OUT, 1
        ) +
        edge('M86.4 7.2 Q92.4 12.6 99 13') +
        // the blade: long and broad, tapering to a sharp point, a raised midrib
        path('M100 -20 L104.8 -5 L104.2 13 L95.8 13 L95.2 -5 Z', steel, OUT, 1.1) +
        line('M100 -17 L100 12', dark(c.blade, 0.3), 1) +
        line('M100.8 -16 L101.2 12', light(c.blade, 0.6), 0.6, 'opacity="0.8"') +
        '</g>' +
        sparkle(100, -10, 30)
      return pole(s, [[100, 8], 18, 26])
    }
    case 'scythe': {
      // a long snath with two hand grips, the blade sweeping out to the left at the top
      const s =
        haft(100, 126, 100, 12, 3.2) +
        path('M96.6 54 H90 V58.6 H96.6 Z M103.4 82 H110 V86.6 H103.4 Z', WOOD, OUT, 0.7) +
        path('M101 10 Q80 2 54 18 Q76 10 100 18 Z', steel, OUT, 1.1) +
        edge('M98 12 Q78 7 58 17') +
        path('M97 9 H103.4 V16 H97 Z', c.metal, OUT, 0.6) +
        sparkle(80, 6, 16)
      return pole(s, [[78, 10], 26, 8])
    }
    case 'war-flail': {
      // a long two-handed haft, a short chain and a spiked iron bar swinging at its end
      const sw = 4 * wave(phase, 0.1)
      const bx = 104 + sw
      let s = longHaft(36) + path('M97.4 32 H102.6 V40 H97.4 Z', c.metal, OUT, 0.7)
      for (let i = 1; i <= 3; i++) s += `<ellipse cx="${f(100 + (bx - 100) * (i / 4))}" cy="${f(32 - i * 3.6)}" rx="1.6" ry="2.2" fill="none" stroke="${c.metal}" stroke-width="1.1"/>`
      const bar = `M${f(bx - 3.6)} 20 L${f(bx + 3.6)} 20 L${f(bx + 3.6)} -2 L${f(bx - 3.6)} -2 Z`
      const pts: Pt[] = []
      for (let i = 0; i < 4; i++) pts.push([bx - 3.6, 16 - i * 5.6], [bx + 3.6, 16 - i * 5.6])
      s += spikes(pts, () => 2.6, c.blade) + path(bar, c.blade, OUT, 1) + line(`M${f(bx - 1.6)} 18 L${f(bx - 1.6)} 0`, light(c.blade, 0.45), 1)
      return pole(s, [[bx, 9], 10, 14])
    }
    case 'bo-staff': {
      // a long staff held across the body in both hands, iron-capped, wrapped where the hands go
      const s =
        path(taper([[48, 64], [82, 62.6], [118, 62.6], [152, 64]], 4.8, 4.8), WOOD, OUT, 1) +
        line('M54 62 Q100 60 146 62', light(WOOD, 0.3), 0.8, 'opacity="0.6"') +
        path('M46 61.4 H51 V66.6 H46 Z M149 61.4 H154 V66.6 H149 Z', c.metal, OUT, 0.7) +
        line('M76 61 L79 65.4 M79 61 L82 65.4 M84 61 L87 65.4 M113 61 L116 65.4 M118 61 L121 65.4 M123 61 L126 65.4', dark(c.grip, 0.2), 1)
      return { w: s, hands: [[80, 64], [120, 64]], pivot: [100, 64], turn: 0 }
    }
    case 'spiked-chain': {
      // a length of spiked chain held between the hands, looping out in front, swinging
      const sw = 6 * wave(phase, 0.15)
      const ctl: Pt[] = [[82, 76], [72 + sw, 36], [128 + sw, 36], [118, 76]]
      let s = ''
      const n = 16
      for (let i = 0; i <= n; i++) {
        const t = i / n
        const mt = 1 - t
        const x = mt ** 3 * ctl[0][0] + 3 * mt * mt * t * ctl[1][0] + 3 * mt * t * t * ctl[2][0] + t ** 3 * ctl[3][0]
        const y = mt ** 3 * ctl[0][1] + 3 * mt * mt * t * ctl[1][1] + 3 * mt * t * t * ctl[2][1] + t ** 3 * ctl[3][1]
        if (i % 3 === 1 && i > 0 && i < n) s += path(`M${f(x - 1.4)} ${f(y)} L${f(x)} ${f(y - 5)} L${f(x + 1.4)} ${f(y)} Z M${f(x - 1.4)} ${f(y)} L${f(x)} ${f(y + 5)} L${f(x + 1.4)} ${f(y)} Z`, c.blade, OUT, 0.5)
        s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${i % 2 ? 1.4 : 2}" ry="${i % 2 ? 2 : 1.4}" fill="none" stroke="${c.metal}" stroke-width="1.2"/>`
      }
      s += path('M78 74 H86 V82 H78 Z M114 74 H122 V82 H114 Z', c.grip, OUT, 0.8)
      return { w: s, hands: [[82, 78], [118, 78]], pivot: [100, 76], turn: 0, glowAt: [[100, 44], 24, 10] }
    }
    case 'meteor-hammer': {
      // a long rope with an iron weight at each end: one whirled out in front, one hanging by the left hand
      const a = phase * Math.PI * 2
      const p: Pt = [100 + Math.cos(a) * 24, 36 + Math.sin(a) * 12]
      const s =
        line(`M118 72 Q${f((118 + p[0]) / 2 + 6)} ${f((72 + p[1]) / 2)} ${f(p[0])} ${f(p[1])}`, '#c8b48a', 1.2) +
        line('M84 76 Q96 84 118 72 M84 76 Q80 86 84 92', '#c8b48a', 1.2) +
        `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="5.6" fill="${steel}" stroke="${OUT}" stroke-width="1"/>` +
        dot(p[0] - 1.6, p[1] - 1.6, 1.4, '#ffffff') +
        `<circle cx="84" cy="95" r="4.6" fill="${c.blade}" stroke="${OUT}" stroke-width="0.9"/>`
      return { w: s, hands: [[84, 78], [118, 72]], pivot: [100, 74], turn: 0, glowAt: [[p[0], p[1]], 9, 9] }
    }
    case 'bladed-scarf': {
      // a long silk scarf held between the hands, billowing in a loop in front, small blades sewn along it
      const sw = 4 * wave(phase, 0.2)
      const ctl: [Pt, Pt, Pt, Pt] = [[80, 76], [62 + sw, 30], [138 - sw, 30], [120, 76]]
      let s = path(taper(ctl, 4.4, 4.4), c.cloak, OUT, 0.9) + line(`M80 74 C${f(64 + sw)} 32 ${f(136 - sw)} 32 120 74`, light(c.cloak, 0.3), 0.7, 'opacity="0.6"')
      // the tails hanging from each hand
      s += path(taper([[80, 78], [76, 88], [74 + sw, 98], [70 + sw, 108]], 4, 2), c.cloak, OUT, 0.8) + path(taper([[120, 78], [124, 88], [126 - sw, 98], [130 - sw, 108]], 4, 2), c.cloak, OUT, 0.8)
      for (let i = 1; i <= 7; i++) {
        const t = i / 8
        const mt = 1 - t
        const x = mt ** 3 * ctl[0][0] + 3 * mt * mt * t * ctl[1][0] + 3 * mt * t * t * ctl[2][0] + t ** 3 * ctl[3][0]
        const y = mt ** 3 * ctl[0][1] + 3 * mt * mt * t * ctl[1][1] + 3 * mt * t * t * ctl[2][1] + t ** 3 * ctl[3][1]
        s += path(`M${f(x)} ${f(y - 4.6)} L${f(x + 2)} ${f(y)} L${f(x)} ${f(y + 1.6)} L${f(x - 2)} ${f(y)} Z`, steel, OUT, 0.5)
      }
      return { w: s, hands: [[80, 76], [120, 76]], pivot: [100, 76], turn: 0, glowAt: [[100, 40], 24, 10] }
    }
    case 'sling-staff': {
      // a halfling sling staff: a short pole with a forked iron head and the sling's cup hanging from it
      const sw = 2 * wave(phase, 0.1)
      const s =
        haft(100, 120, 100, 6, 3.2) +
        path('M97 6 L94 -4 L96.4 -4 L99 3 L101 3 L103.6 -4 L106 -4 L103 6 Z', c.metal, OUT, 0.8) +
        line(`M95 -3 Q${f(96 + sw)} 6 ${f(100 + sw)} 10 M105 -3 Q${f(104 + sw)} 6 ${f(100 + sw)} 10`, '#d8c8a0', 0.8) +
        `<ellipse cx="${f(100 + sw)}" cy="11" rx="3.6" ry="2.6" fill="${c.grip}" stroke="${OUT}" stroke-width="0.7"/>` +
        dot(100 + sw, 10.6, 1.4, '#9a9488')
      return pole(s)
    }
    default:
      return null
  }
}
