/**
 * Everyday things common folk carry: lanterns on poles, farm tools, buckets and a milkmaid's yoke,
 * barrels, crates, firewood, jugs, tankards, loaves, a town crier's bell, a fishing rod, a posy of
 * flowers, a live hen... Drawn top-down, facing north, in the person's 200 × 200 box, with the same
 * hold points as gear.ts (right hand at about 128,76; both hands out in front for things carried in
 * the arms). Every system can use them. All shapes are original.
 */

import { OUT, dark, f, light, line, mix, path, taper, wave } from './kit'
import type { Colors, Pt } from './kit'
import type { Hold, WeaponKit } from './gear'

/** In one hand (the right; the ones in CHATTEL_OFFHAND can go in the left too). */
export const CHATTEL_ONE_HANDED = [
  'pole-lantern', 'candle', 'walking-stick', 'crook', 'bucket', 'jug', 'tankard', 'loaf', 'hand-bell', 'fishing-rod',
  'flowers', 'cleaver', 'ladle', 'purse', 'letter', 'hammer', 'cargo-hook'
] as const
/** In both hands or the arms (a shield goes on the back). */
export const CHATTEL_TWO_HANDED = ['hen', 'hoe', 'rake', 'shovel', 'thresher', 'woodaxe', 'barrel', 'crate', 'firewood', 'yoke', 'tray', 'net', 'boat-hook'] as const
export const CHATTELS = [...CHATTEL_ONE_HANDED, ...CHATTEL_TWO_HANDED] as const
/** Good in the left hand as well. */
export const CHATTEL_OFFHAND = ['candle', 'bucket', 'jug', 'tankard', 'loaf', 'hand-bell', 'flowers', 'purse', 'letter', 'cleaver', 'ladle'] as const
/** Things that shine (a pool of warm light round them). */
export const LIGHT_ITEMS = ['lantern', 'pole-lantern', 'candle'] as const

const WOOD = '#8a6236'
const PALE = '#b48a58'
const IRON = '#5a5c60'
const CLAY = '#b0643a'
const WATER = '#4a7a9a'

const ell = (cx: number, cy: number, rx: number, ry: number, fill: string, w = 1, extra = ''): string =>
  `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}" stroke="${OUT}" stroke-width="${w}" ${extra}/>`
const dot = (cx: number, cy: number, r: number, fill: string, w = 0.5): string => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${fill}" stroke="${OUT}" stroke-width="${w}"/>`

/** A round wooden vessel seen from above: staves, iron hoops, what is inside. */
function tub(cx: number, cy: number, r: number, inside: string, hoops = 2): string {
  let s = dot(cx, cy, r, WOOD, 1.1)
  for (let i = 0; i < hoops; i++) s += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r - 0.8 - i * 1.6)}" fill="none" stroke="${IRON}" stroke-width="1"/>`
  s += dot(cx, cy, r - hoops * 1.6 - 0.6, inside, 0.6)
  return s
}

/** A pole-arm farm tool: a long haft out in front, held in both hands, the head at the top. */
const tool = (K: WeaponKit, head: string, top = 22): Hold => ({ w: K.haft(100, 124, 100, top, 3, WOOD) + head, hands: [[100, 92], [100, 64]], pivot: [100, 88], turn: 22 })

export function chattelOf(kind: string, c: Colors, phase: number, K: WeaponKit): Hold | null {
  const { R, L, oneHand, haft } = K
  /** Hanging from the right hand at the side (a bucket, a purse). */
  const atSide = (w: string): Hold => ({ w, hands: [L, [148, 112]], pivot: [148, 112], turn: 0 })
  /** Held in both arms in front of the chest. */
  const inArms = (w: string, y = 66, spread = 18): Hold => ({ w, hands: [[100 - spread, y + 4], [100 + spread, y + 4]], pivot: [100, y + 4], turn: 0 })
  const sw = wave(phase, 0.1)
  switch (kind) {
    case 'pole-lantern': {
      // a tall pole held upright, a hook at the top reaching forward, the lantern hanging from it
      const lx = 141 + sw * 0.8
      const s =
        path(taper([[132, 118], [131.5, 84], [131, 50], [130, 20]], 3.6, 3.2), WOOD, OUT, 0.9) +
        line('M133 110 L132 30', light(WOOD, 0.3), 0.7, 'opacity="0.6"') +
        path('M128.4 20 Q130 12 138 12 L142 13 L141.5 16 L138 15.5 Q132.5 16 132 21 Z', IRON, OUT, 0.7) +
        line(`M141 15.5 L${f(lx)} 20`, IRON, 1) +
        path(`M${f(lx - 6)} 21 H${f(lx + 6)} L${f(lx + 5)} 33 H${f(lx - 5)} Z`, IRON, OUT, 0.9) +
        `<rect x="${f(lx - 4)}" y="23" width="8" height="8" fill="#ffd36a" opacity="${f(0.8 + 0.15 * wave(phase))}"/>` +
        line(`M${f(lx)} 23 V31`, IRON, 0.8) +
        path(`M${f(lx - 7)} 21 L${f(lx)} 17 L${f(lx + 7)} 21 Z`, dark(IRON, 0.2), OUT, 0.7)
      return { w: s, hands: [L, [131, 80]], pivot: [131, 80], turn: 0, glowAt: [[lx, 27], 30, 30] }
    }
    case 'candle': {
      // a candle in a dish with a ring handle
      const fl = wave(phase)
      const s =
        ell(128, 62, 9, 8, '#b8a070', 1) + `<circle cx="138" cy="66" r="3" fill="none" stroke="#b8a070" stroke-width="1.6"/>` +
        dot(128, 62, 3.6, '#efe6cc', 0.7) +
        path(`M126 60 Q${f(127 + fl * 0.6)} 54 ${f(128 + fl)} ${f(50 - fl * 0.5)} Q${f(129 + fl * 0.6)} 54 130 60 Z`, '#ffd36a', 'none', 0)
      return { ...oneHand(s), glowAt: [[128, 58], 18, 18] }
    }
    case 'walking-stick': {
      // a knobbly stick, its head bent over under the hand
      const s =
        path(taper([[129, 76], [132, 64], [135, 52], [138, 38]], 3.6, 3), PALE, OUT, 0.9) +
        `<circle cx="128.5" cy="77" r="4.2" fill="${dark(PALE, 0.15)}" stroke="${OUT}" stroke-width="0.8"/>` +
        line('M132.4 62 l2 -1 M135.2 50 l-2 -1.4', dark(PALE, 0.4), 0.8)
      return { w: s, hands: [L, [129, 76]], pivot: [129, 76], turn: 0 }
    }
    case 'crook': {
      // a shepherd's crook held upright, the hook curling forward at the top
      const s =
        path(taper([[132, 118], [131.5, 84], [131, 50], [130, 26]], 3.4, 3), PALE, OUT, 0.9) +
        line('M133 110 L132 34', light(PALE, 0.3), 0.7, 'opacity="0.6"') +
        path('M128.4 27 Q127 12 138 11 Q148 12 147 22 Q146 27 142 27 L142 24 Q144 23 143.6 20.5 Q143 15 137.5 15.5 Q131.5 16.5 132 27 Z', PALE, OUT, 0.9)
      return { w: s, hands: [L, [131, 80]], pivot: [131, 80], turn: 0 }
    }
    case 'bucket': {
      // a wooden bucket of water hanging from the right hand, the bail handle up to the fist
      const wv = 0.6 * wave(phase, 0.3)
      const s =
        tub(154, 122, 10, WATER) +
        `<ellipse cx="${f(152 + wv)}" cy="120" rx="3.2" ry="1.6" fill="#ffffff" opacity="0.3"/>` +
        line('M144.5 122 Q146 112 154 112 Q161 112 163.5 122', IRON, 1.3)
      return atSide(s)
    }
    case 'jug': {
      // a clay jug: the round body, a narrow neck, a loop handle in the fist
      const s =
        dot(130, 58, 10, CLAY, 1.1) + `<circle cx="127" cy="55" r="4" fill="#ffffff" opacity="0.18"/>` +
        dot(130, 58, 4.4, dark(CLAY, 0.2), 0.8) + dot(130, 58, 2.6, '#2a1a10', 0.4) +
        path('M135 52 Q141 50 141 44 L131 47 Z', CLAY, OUT, 0.7) +
        path('M127 66 Q126 74 128 76 L131 76 Q129 72 131 67 Z', CLAY, OUT, 0.7)
      return oneHand(s)
    }
    case 'tankard': {
      const s =
        dot(130, 64, 7.4, '#8a8e94', 1) + `<circle cx="130" cy="64" r="5.8" fill="#e8dcb0" stroke="${OUT}" stroke-width="0.5"/>` +
        `<circle cx="128" cy="62" r="1.6" fill="#ffffff" opacity="0.7"/><circle cx="131.5" cy="65.5" r="1.2" fill="#ffffff" opacity="0.6"/>` +
        path('M122.5 63 Q118 64 119 70 L122 69 Q121 66 123 66 Z', '#6a6e74', OUT, 0.6)
      return oneHand(s)
    }
    case 'loaf': {
      const s =
        ell(130, 62, 7.5, 12, '#c88a40', 1.1, 'transform="rotate(14 130 62)"') +
        line('M125 56 L133 54 M125 61 L134 59 M126 66 L134 64', '#8a5420', 1.1) +
        `<ellipse cx="127.5" cy="58" rx="2.4" ry="4" fill="#ffe0a0" opacity="0.35" transform="rotate(14 127.5 58)"/>`
      return oneHand(s)
    }
    case 'hand-bell': {
      // a town crier's bell held up, the wooden handle in the fist
      const s =
        path('M126 72 H130 V62 H126 Z', WOOD, OUT, 0.7) +
        dot(128, 52, 10, '#c8a048', 1.1) + `<circle cx="128" cy="52" r="7.2" fill="none" stroke="${dark('#c8a048', 0.35)}" stroke-width="0.9"/>` +
        dot(128, 52, 2.6, dark('#c8a048', 0.3), 0.6) + `<ellipse cx="124.5" cy="48.5" rx="3" ry="1.8" fill="#ffffff" opacity="0.35"/>`
      return oneHand(s)
    }
    case 'fishing-rod': {
      // a long rod out to the front right, the line hanging from the tip with a float
      const s =
        path(taper([[128, 80], [134, 54], [142, 26], [150, 2]], 3, 1.2), PALE, OUT, 0.8) +
        path('M126.4 70 H131 V80 H126.4 Z', dark(WOOD, 0.2), OUT, 0.5) +
        line(`M150 2 Q${f(156 + sw)} 10 ${f(154 + sw)} 20`, '#e8e0cc', 0.6) +
        dot(154 + sw, 21, 2, '#c8402a', 0.5)
      return { w: s, hands: [L, [128, 76]], pivot: [128, 76], turn: 4 }
    }
    case 'flowers': {
      // a posy: stems in the fist, blooms on top
      let s = line('M128 74 L127 62 M128 74 L131 61 M128 74 L124 63', '#4a7a3a', 1.2)
      const blooms: [number, number, string][] = [[126, 56, '#d84a6a'], [132, 55, '#e8d060'], [123, 60, '#f0f0f0'], [129, 59, '#8a6ad8'], [134, 60, '#e88a3a']]
      for (const [x, y, col] of blooms) s += dot(x, y, 3.2, col, 0.5) + `<circle cx="${x}" cy="${y}" r="1" fill="#f8e080"/>`
      s += path('M121 59 Q119 55 122 54 Q123 57 121 59 Z M135 63 Q138 61 139 63 Q137 64.5 135 63 Z', '#5a9a3a', OUT, 0.4)
      return oneHand(s)
    }
    case 'cleaver': {
      const s =
        path('M126.6 76 H130 V64 H126.6 Z', WOOD, OUT, 0.7) +
        path('M124 64 H138 Q140 52 136 44 L124 44 Z', K.steel, OUT, 1) +
        line('M136.5 45 Q139.5 53 137.6 63', light(c.blade, 0.6), 0.8) + `<circle cx="127.5" cy="48" r="1.6" fill="${OUT}"/>`
      return oneHand(s)
    }
    case 'ladle': {
      const s = haft(128, 80, 128, 54, 2, WOOD) + dot(128, 48, 6.5, WOOD, 1) + dot(128, 48, 4.6, '#8a6a3a', 0.4) + `<circle cx="126.5" cy="46.5" r="1.4" fill="#ffffff" opacity="0.3"/>`
      return oneHand(s)
    }
    case 'purse': {
      // a coin purse swinging from the right hand by its drawstring
      const s =
        line('M148 112 L151 116', '#8a6a3a', 1) +
        path('M147 116 Q156 113 159 119 Q161 127 153 129 Q146 128 146 121 Z', '#7a4a2a', OUT, 1) +
        line('M148.5 117.5 Q153 115.5 157.5 118', '#c8a060', 0.8) + `<circle cx="157" cy="124" r="1.2" fill="#e8c860" opacity="0.8"/>`
      return atSide(s)
    }
    case 'letter': {
      // a sealed letter or a rolled notice
      const s =
        path('M121 52 L139 50 L140 66 L122 68 Z', '#efe4c8', OUT, 0.9) +
        line('M124 56 L136 54.6 M124 59.6 L136 58.2 M124 63 L132 62', '#8a7a5a', 0.6) +
        dot(131, 66, 2.6, '#a82a22', 0.5)
      return oneHand(s)
    }
    case 'cargo-hook': {
      // a docker's bale hook: a wooden cross-grip in the fist, a curved iron hook out past the knuckles
      const s =
        path('M121 78 H137 L136.5 82 H121.5 Z', WOOD, OUT, 0.8) +
        path('M128 78 L128.6 60 Q129 50 136 48 Q142 47.5 142.5 54 L139 55 Q138.6 51.4 135.8 52 Q132.4 53 132.2 60 L131.6 78 Z', IRON, OUT, 0.8) +
        line('M130.4 76 L130.8 60', light(IRON, 0.4), 0.6)
      return { w: s, hands: [L, [129, 80]], pivot: [129, 80], turn: 0 }
    }
    case 'hammer': {
      // a carpenter's claw hammer
      const s = haft(128, 82, 128, 50, 2.6, WOOD) + path('M120 46 H134 L134 52 H122 Z', IRON, OUT, 0.9) + path('M134 46 Q140 44 142 48 L138 49 Q136 50 134 52 Z', IRON, OUT, 0.7) + line('M121 47.5 H133', light(IRON, 0.4), 0.6)
      return oneHand(s)
    }
    case 'hen': {
      // a live hen carried in both arms: tail feathers, wings, a red comb, its head up
      const flap = 0.8 * wave(phase, 0.2)
      const s =
        path('M92 76 Q100 88 108 76 Q104 82 100 80 Q96 82 92 76 Z', '#6a4024', OUT, 0.8) +
        ell(100, 62, 11, 14, '#c8783a', 1.1) +
        path(`M${f(89 - flap)} 60 Q91 50 97 52 Q93 62 90 70 Z`, '#a85a2a', OUT, 0.7) +
        path(`M${f(111 + flap)} 60 Q109 50 103 52 Q107 62 110 70 Z`, '#a85a2a', OUT, 0.7) +
        dot(100, 46, 5.4, '#c8783a', 0.9) + path('M98 42 Q100 37 102 42 Z', '#c8302a', OUT, 0.5) + path('M98.6 41.5 L100 37.8 L101.4 41.5 Z', '#e8b030', 'none', 0) + path('M98.8 40.5 L100 36 L101.2 40.5 Z', '#e8b030', OUT, 0.4)
      return inArms(s, 62, 14)
    }
    // ------------------------------------------------------------ two hands, or both arms
    case 'hoe':
      return tool(K, path('M89 20 H111 L110 27 H90 Z', IRON, OUT, 0.9) + line('M90 26 H110', light(IRON, 0.4), 0.7) + path('M98 20 H102 V24 H98 Z', dark(IRON, 0.2), OUT, 0.5))
    case 'rake': {
      let teeth = ''
      for (let i = 0; i < 9; i++) teeth += `M${88 + i * 3} 26 L${88 + i * 3} 17 `
      return tool(K, path('M85 24 H115 V28 H85 Z', WOOD, OUT, 0.8) + line(teeth, PALE, 1.6) + line(teeth, OUT, 0.3, 'opacity="0.4"'))
    }
    case 'boat-hook':
      // a long pole with an iron spike at the tip and a hook curling back to one side
      return tool(K, path('M98.4 26 L98.6 8 L100 0 L101.4 8 L101.6 26 Z', IRON, OUT, 0.8) + path('M101.4 16 Q110 15 110 8 Q110 4 106.5 4.5 L106.6 7.4 Q107.4 7.6 107.2 9 Q106.6 12.6 101.4 12.6 Z', IRON, OUT, 0.7) + line('M99.6 24 L99.8 8', light(IRON, 0.4), 0.6), 26)
    case 'shovel':
      return tool(K, path('M91 22 H109 L108 6 Q100 -2 92 6 Z', IRON, OUT, 1) + line('M100 3 L100 20', dark(IRON, 0.3), 0.8) + line('M93 8 Q100 1 107 8', light(IRON, 0.4), 0.7) + path('M96 22 H104 L103 28 H97 Z', dark(IRON, 0.2), OUT, 0.6), 26)
    case 'thresher': {
      // a grain flail: a long handle, a leather link, a short swinging beater
      const bx = 106 + 3 * sw
      return {
        w: haft(100, 124, 100, 30, 3, WOOD) + line(`M100 30 Q${f(102 + sw)} 25 ${f(bx)} 22`, '#5a3a1e', 1.6) + path(taper([[bx, 22], [bx + 2, 12], [bx + 3, 2], [bx + 4, -8]], 4.2, 4.2), PALE, OUT, 0.9),
        hands: [[100, 92], [100, 64]],
        pivot: [100, 88],
        turn: 22
      }
    }
    case 'woodaxe':
      return tool(K, K.axeBit(101.5, 14, 0.85) + path('M97.5 12 H102.5 V28 H97.5 Z', IRON, OUT, 0.6), 12)
    case 'barrel': {
      // a small cask carried in both arms, lid up, hoops
      const s = tub(100, 62, 17, mix(WOOD, '#c8a070', 0.35), 3) + line('M90 62 H110', dark(WOOD, 0.4), 0.8) + dot(100, 62, 2, dark(WOOD, 0.5), 0.5)
      return inArms(s, 62, 17)
    }
    case 'crate': {
      // a slatted crate of produce
      let s = path('M82 46 H118 V80 H82 Z', PALE, OUT, 1.1) + path('M85 49 H115 V77 H85 Z', dark(PALE, 0.45), OUT, 0.6)
      const veg: [number, number, string][] = [[90, 55, '#c8402a'], [98, 54, '#d8a030'], [106, 56, '#6a9a3a'], [112, 53, '#c8402a'], [91, 64, '#6a9a3a'], [99, 63, '#c8402a'], [107, 65, '#e0c060'], [111, 71, '#d8a030'], [90, 72, '#c8402a'], [99, 72, '#6a9a3a']]
      for (const [x, y, col] of veg) s += dot(x, y, 3.6, col, 0.5)
      s += line('M82 63 H118', PALE, 2) + line('M82 63 H118', OUT, 0.3, 'opacity="0.5"')
      return inArms(s, 64, 19)
    }
    case 'firewood': {
      // a bundle of split logs in the arms, tied
      let s = ''
      for (let i = 0; i < 5; i++) {
        const y = 52 + i * 5.5
        s += path(`M80 ${y} H120 Q122 ${y + 2.5} 120 ${y + 5} H80 Q78 ${y + 2.5} 80 ${y} Z`, i % 2 ? WOOD : mix(WOOD, '#a07a4a', 0.5), OUT, 0.8)
        s += ell(80, y + 2.5, 2, 2.4, '#d8b07a', 0.5)
      }
      s += line('M92 51 V80 M108 51 V80', '#6a5030', 1.6)
      return inArms(s, 64, 20)
    }
    case 'yoke': {
      // a milkmaid's yoke across the shoulders, a bucket hanging at each end
      const sl = 1.2 * wave(phase, 0.25)
      const s =
        path('M44 100 Q100 92 156 100 L156 104 Q100 96 44 104 Z', PALE, OUT, 1) +
        line('M48 102 L48 106 M152 102 L152 106', IRON, 1.1) +
        tub(46 + sl, 112, 10, WATER) + tub(154 - sl, 112, 10, WATER)
      return { w: s, hands: [[66, 98], [134, 98]], pivot: [100, 98], turn: 0, over: true }
    }
    case 'tray': {
      // a serving tray with tankards and a jug
      const s =
        path('M80 50 H120 Q124 50 124 54 V72 Q124 76 120 76 H80 Q76 76 76 72 V54 Q76 50 80 50 Z', '#8a6236', OUT, 1.1) +
        path('M79 53 H121 V73 H79 Z', light('#8a6236', 0.12), 'none', 0) +
        dot(88, 60, 5, '#8a8e94', 0.8) + dot(88, 60, 3.8, '#e8dcb0', 0.4) +
        dot(100, 66, 5, '#8a8e94', 0.8) + dot(100, 66, 3.8, '#6a2a1a', 0.4) +
        dot(112, 59, 6, CLAY, 0.8) + dot(112, 59, 2.4, '#2a1a10', 0.4)
      return inArms(s, 64, 21)
    }
    case 'net': {
      // a fishing net bundled in the arms, floats along its edge
      let s = path('M78 54 Q100 44 122 54 Q126 68 118 78 Q100 84 82 78 Q74 68 78 54 Z', '#a8987a', OUT, 1)
      let mesh = ''
      for (let i = 0; i < 6; i++) mesh += `M${80 + i * 8} 52 L${74 + i * 8 + 12} 80 M${80 + i * 8 + 4} 52 L${80 + i * 8 - 8} 80 `
      s += `<g opacity="0.6">${line(mesh, '#6a5a40', 0.6)}</g>`
      for (const [x, y] of [[82, 56], [96, 50], [110, 51], [121, 60], [118, 74]] as Pt[]) s += dot(x, y, 2.2, '#c8a048', 0.5)
      return inArms(s, 64, 20)
    }
    default:
      void R
      return null
  }
}
