/**
 * More hats, helmets, crests and feathers for people sprites. Hats: tricorne, cavalier (wide brim, one
 * side pinned up), hunter's cap (long peak), beret, turban, pointed wizard's hat, spotted bandana,
 * crown, circlet, laurel wreath, and a beast's pelt worn over the head. Helmets: morion, burgonet,
 * spectacle helm, spired helm (the legion's are in legion.ts). Feathers go on anything on the head, or in
 * bare hair. Drawn top-down, facing north, in the person's 200 × 200 box. All shapes are original.
 */

import { OUT, both, dark, f, light, line, path, rgb, shaggy, taper, wave } from './kit'
import type { Colors, Pt } from './kit'

/** Cloth and other headwear (values of the helm option). */
export const MORE_HATS = ['tricorne', 'cavalier', 'hunter-cap', 'beret', 'turban', 'wizard-hat', 'bandana', 'crown', 'circlet', 'laurel', 'beast-pelt'] as const
/** Metal helmets drawn here. */
export const MORE_HELMS = ['morion', 'burgonet', 'spectacle-helm', 'spired-helm'] as const
export const FEATHERS = ['none', 'single', 'pair', 'ostrich', 'fan', 'long', 'peacock'] as const

const GOLD = '#d8b040'
const STRAW = '#d8bc6a'
const LINEN = '#ece4d2'
const LAUREL = '#5f8240'
const bright = (h: string): boolean => {
  const [r, g, b] = rgb(h)
  return 0.299 * r + 0.587 * g + 0.114 * b > 115
}

/** What each part of a hat is coloured: a hat keeps its natural colour (straw, linen, gold, steel) until it is given one. */
export interface HatColours extends Colors {
  hat: string
  /** The felt hat, headscarf and hood: the hat's own colour, else the cloak's. */
  felt: string
  straw: string
  linen: string
  gold: string
  leaf: string
  pelt: string
  mail: string
  /** The band, ribbon, lace or jewel. */
  band: string
  metal: string
}

/**
 * The colours for whatever is on the head. usual: the preset's own colours; a hat or hatBand that differs from
 * them was asked for, and then colours any hat, straw and steel alike.
 */
export function hatColours(c: Colors, helm: string, usual: Colors | undefined): HatColours {
  const asked = !!usual && !!c.hat && c.hat !== usual.hat
  const banded = !!usual && !!c.hatBand && c.hatBand !== usual.hatBand
  const own = (natural: string): string => (asked ? c.hat : natural)
  const band = banded ? c.hatBand : helm === 'straw-hat' ? '#8a3a22' : helm === 'crown' || helm === 'circlet' ? '#a8281e' : helm === 'sun-hat' && !asked ? (c.hat ?? c.cloak) : c.trim
  return { ...c, hat: c.hat ?? c.cloak, felt: own(c.cloak), straw: own(STRAW), linen: own(LINEN), gold: own(bright(c.trim) ? c.trim : GOLD), leaf: own(LAUREL), pelt: own(c.fur), mail: own(c.armour), band, metal: own(c.metal) }
}

const shine = (cx: number, cy: number, o = 0.16): string => `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="4" ry="2.4" fill="#ffffff" opacity="${o}" transform="rotate(-30 ${f(cx)} ${f(cy)})"/>`
const dot = (cx: number, cy: number, r: number, fill: string, w = 0.5): string => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${fill}" stroke="${OUT}" stroke-width="${w}"/>`
const at = (cx: number, cy: number, a: number, r: number): Pt => [cx + Math.cos(a) * r, cy + Math.sin(a) * r]

export function moreHat(helm: string, c: HatColours, hy: number, phase: number): string {
  const h = c.hat
  switch (helm) {
    case 'tricorne': {
      // three corners, the brim turned up all round and edged with lace, a point to the front
      const d = `M100 ${hy - 25} Q93 ${hy - 11} 86 ${hy - 1} Q81 ${hy + 6} 75 ${hy + 10} Q75 ${hy + 17} 83 ${hy + 17} Q100 ${hy + 13} 117 ${hy + 17} Q125 ${hy + 17} 125 ${hy + 10} Q119 ${hy + 6} 114 ${hy - 1} Q107 ${hy - 11} 100 ${hy - 25} Z`
      return (
        path(d, dark(h, 0.12), OUT, 1.2) +
        line(`M99 ${hy - 20} Q92 ${hy - 7} 85.6 ${hy + 2} Q82 ${hy + 7} 78 ${hy + 11} Q79 ${hy + 14.4} 84 ${hy + 14.4} Q100 ${hy + 10.6} 116 ${hy + 14.4} Q121 ${hy + 14.4} 122 ${hy + 11} Q118 ${hy + 7} 114.4 ${hy + 2} Q108 ${hy - 7} 101 ${hy - 20}`, c.band, 1.3) +
        `<ellipse cx="100" cy="${hy + 1}" rx="10.6" ry="10" fill="${h}" stroke="${OUT}" stroke-width="0.9"/>` +
        line(`M92 ${hy + 5} Q100 ${hy + 10} 108 ${hy + 5}`, dark(h, 0.35), 0.8, 'opacity="0.6"') +
        dot(87.4, hy + 5, 1.7, c.band) +
        shine(96.5, hy - 3)
      )
    }
    case 'cavalier': {
      // a wide felt brim, swept out on the right and pinned up against the crown on the left
      const w = 0.7 * wave(phase, 0.1)
      return (
        path(`M88 ${hy - 17} Q99 ${hy - 27} 114 ${f(hy - 22 + w)} Q129 ${hy - 13} 128 ${f(hy + 4 + w)} Q129 ${hy + 20} 111 ${f(hy + 27 - w)} Q93 ${hy + 30} 85 ${hy + 15} Q79 ${hy - 4} 88 ${hy - 17} Z`, dark(h, 0.1), OUT, 1.3) +
        line(`M92 ${hy - 18.4} Q101 ${hy - 24} 113 ${f(hy - 19.4 + w)} Q126 ${hy - 11} 125.2 ${f(hy + 4 + w)} Q126 ${hy + 18} 110 ${f(hy + 24.4 - w)}`, light(h, 0.22), 0.8, 'opacity="0.6"') +
        path(`M89 ${hy - 18} Q79 ${hy - 5} 84 ${hy + 13} Q86 ${hy + 19} 90 ${hy + 22} Q94 ${hy + 10} 92.4 ${hy} Q93 ${hy - 11} 89 ${hy - 18} Z`, light(h, 0.14), OUT, 0.9) +
        `<ellipse cx="101" cy="${hy}" rx="12" ry="12.6" fill="${h}" stroke="${OUT}" stroke-width="1"/><ellipse cx="101" cy="${hy}" rx="11.6" ry="12.2" fill="none" stroke="${c.band}" stroke-width="2"/>` +
        line(`M101 ${hy - 8} Q99 ${hy} 101 ${hy + 8}`, dark(h, 0.4), 1.6, 'opacity="0.55"') +
        dot(88, hy - 1, 2, c.band) +
        shine(97, hy - 5)
      )
    }
    case 'hunter-cap':
      // a forester's cap: a long peak over the brow, the brim turned up round the back
      return (
        path(`M100 ${hy - 30} Q106 ${hy - 17} 113 ${hy - 6} Q118 ${hy + 9} 109 ${hy + 15} Q100 ${hy + 19} 91 ${hy + 15} Q82 ${hy + 9} 87 ${hy - 6} Q94 ${hy - 17} 100 ${hy - 30} Z`, light(h, 0.16), OUT, 1.2) +
        line(`M100 ${hy - 27} L100 ${hy - 11}`, dark(h, 0.35), 1, 'opacity="0.7"') +
        path(`M100 ${hy - 13.4} Q111 ${hy - 11} 110.6 ${hy} Q110 ${hy + 11} 100 ${hy + 11.6} Q90 ${hy + 11} 89.4 ${hy} Q89 ${hy - 11} 100 ${hy - 13.4} Z`, dark(h, 0.12), OUT, 0.9) +
        path(`M100 ${hy - 11} Q103.4 ${hy - 2} 100 ${hy + 8.6} Q96.6 ${hy - 2} 100 ${hy - 11} Z`, dark(h, 0.42), 'none', 0, 'opacity="0.75"') +
        line(`M89 ${hy + 9} Q100 ${hy + 17.4} 111 ${hy + 9}`, c.band, 1.5) +
        shine(96, hy - 5)
      )
    case 'beret': {
      // a big soft beret, pleated into its band and pulled down over the right ear
      let pleats = ''
      for (let i = 0; i < 11; i++) {
        const a = -2.2 + i * 0.44
        const p0 = at(97, hy - 1, a, 6)
        const p1 = at(103.4, hy + 1.6, a, 14.5)
        pleats += `M${f(p0[0])} ${f(p0[1])} L${f(p1[0])} ${f(p1[1])} `
      }
      return (
        `<ellipse cx="97" cy="${hy - 1.5}" rx="12.6" ry="13" fill="${dark(c.band, 0.1)}" stroke="${OUT}" stroke-width="1"/>` +
        path(`M88 ${hy - 9} Q98 ${hy - 18} 111 ${hy - 13} Q123 ${hy - 6} 121 ${hy + 8} Q116 ${hy + 19} 102 ${hy + 17} Q88 ${hy + 13} 86.6 ${hy + 2} Q86 ${hy - 5} 88 ${hy - 9} Z`, h, OUT, 1.2) +
        line(pleats, dark(h, 0.35), 0.8, 'opacity="0.6"') +
        line(`M92 ${hy - 9} Q101 ${hy - 14} 110 ${hy - 10}`, light(h, 0.3), 1, 'opacity="0.55"') +
        dot(97, hy - 1, 1.6, c.band)
      )
    }
    case 'turban': {
      // cloth wound round and over, a jewel at the brow, the loose end behind
      const t = wave(phase, 0.2)
      const fold = (d: string, k: number): string => line(d, OUT, 0.6, 'opacity="0.7"') + (k ? line(d, light(h, 0.3), 0.6, 'opacity="0.5" transform="translate(0.6 1)"') : '')
      return (
        path(taper([[103, hy + 11], [107 + t * 0.5, hy + 18], [104 + t, hy + 25], [107 + t * 1.6, hy + 32]], 7, 5), dark(h, 0.16), OUT, 0.8) +
        path(shaggy(100, hy, 17.4, 17, 9, 0.05, 2), h, OUT, 1.2) +
        `<ellipse cx="100" cy="${hy + 1}" rx="10" ry="9.4" fill="${dark(h, 0.14)}" stroke="${OUT}" stroke-width="0.6"/>` +
        fold(`M84 ${hy - 6} Q100 ${hy - 1} 113 ${hy - 11}`, 1) + fold(`M83 ${hy + 2} Q99 ${hy + 5} 117 ${hy - 5}`, 1) + fold(`M85 ${hy + 9} Q101 ${hy + 11} 117 ${hy + 3}`, 1) + fold(`M91 ${hy + 14} Q104 ${hy + 15} 114 ${hy + 9}`, 0) + fold(`M90 ${hy - 13} Q102 ${hy - 6} 116 ${hy - 6}`, 0) +
        path(`M100 ${hy - 19} L103.6 ${hy - 14} L100 ${hy - 9} L96.4 ${hy - 14} Z`, c.band, OUT, 0.7) + `<circle cx="99" cy="${hy - 15}" r="0.9" fill="#ffffff" opacity="0.6"/>` +
        shine(93, hy - 8)
      )
    }
    case 'wizard-hat': {
      // a wide brim and a tall cone, its crumpled tip flopping back over the shoulder
      const t = 1.4 * wave(phase, 0.15)
      return (
        path(shaggy(100, hy, 25, 24.4, 12, 0.035, 5), dark(h, 0.14), OUT, 1.3) +
        `<circle cx="100" cy="${hy}" r="21.6" fill="none" stroke="${light(h, 0.2)}" stroke-width="0.8" opacity="0.4"/>` +
        path(`M87 ${hy - 1} Q87 ${hy - 13.4} 100 ${hy - 13.4} Q113.4 ${hy - 13} 113 ${hy} Q113 ${hy + 9} ${f(112 + t * 0.5)} ${hy + 17} Q${f(111 + t)} ${hy + 27} ${f(118 + t * 1.4)} ${hy + 35} Q${f(105 + t)} ${hy + 33} ${f(101 + t * 0.6)} ${hy + 22} Q91 ${hy + 13} 87 ${hy - 1} Z`, h, OUT, 1.2) +
        line(`M88 ${hy + 1} Q90 ${hy + 9} 101 ${hy + 10.6} Q109 ${hy + 9.6} 112.8 ${hy + 3}`, c.band, 2.6) +
        line(`M99 ${hy + 16} Q106 ${hy + 18} 111 ${hy + 15} M${f(103 + t)} ${hy + 23} Q108 ${hy + 24} ${f(111 + t)} ${hy + 22}`, dark(h, 0.4), 1, 'opacity="0.7"') +
        line(`M93 ${hy - 7} Q95 ${hy + 4} 104 ${hy + 16}`, light(h, 0.3), 1.2, 'opacity="0.4"')
      )
    }
    case 'bandana': {
      // spotted cloth tied tight, the knot and its two ends behind
      const t = wave(phase, 0.1)
      let spots = ''
      for (const [x, y] of [[-6, -6], [1, -9], [7, -5], [-9, 1], [-2, -1], [5, 2], [-5, 6], [2, 7], [10, 1]] as Pt[]) spots += `<circle cx="${100 + x}" cy="${hy + y}" r="1.1" fill="${c.band}"/>`
      return (
        path(taper([[99, hy + 13], [95, hy + 18], [93 + t, hy + 22], [90 + t * 1.5, hy + 28]], 3.4, 5), dark(h, 0.14), OUT, 0.7) +
        path(taper([[101, hy + 13], [104, hy + 18], [103 + t, hy + 23], [106 + t * 1.5, hy + 29]], 3.4, 5), h, OUT, 0.7) +
        path(`M86.6 ${hy - 3} Q88 ${hy - 13.6} 100 ${hy - 14} Q112 ${hy - 13.6} 113.4 ${hy - 3} Q114 ${hy + 9} 100 ${hy + 13.6} Q86 ${hy + 9} 86.6 ${hy - 3} Z`, h, OUT, 1.1) +
        spots +
        line(`M88 ${hy - 6} Q100 ${hy - 13} 112 ${hy - 6}`, dark(h, 0.35), 0.9, 'opacity="0.6"') +
        dot(100, hy + 13.4, 2.6, dark(h, 0.1), 0.7)
      )
    }
    case 'crown': {
      // a gold band with eight points, jewels between, the hair showing inside
      let pts = ''
      let jewels = ''
      for (let i = 0; i < 8; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 4
        const [l, m, r] = [at(100, hy, a - 0.36, 13.2), at(100, hy, a, i % 2 ? 17.6 : 19.8), at(100, hy, a + 0.36, 13.2)]
        pts += path(`M${f(l[0])} ${f(l[1])} L${f(m[0])} ${f(m[1])} L${f(r[0])} ${f(r[1])} Z`, light(c.gold, 0.12), OUT, 0.8) + (i % 2 ? '' : dot(m[0], m[1], 1.3, light(c.gold, 0.55)))
        const j = at(100, hy, a, 12.8)
        jewels += dot(j[0], j[1], 1.5, i % 2 ? light(c.gold, 0.5) : c.band)
      }
      return pts + `<circle cx="100" cy="${hy}" r="12.8" fill="none" stroke="${OUT}" stroke-width="6"/><circle cx="100" cy="${hy}" r="12.8" fill="none" stroke="${c.gold}" stroke-width="4.4"/><circle cx="99.6" cy="${hy - 0.5}" r="14" fill="none" stroke="${light(c.gold, 0.5)}" stroke-width="0.8" opacity="0.8"/>` + jewels
    }
    case 'circlet':
      // a slim band round the hair, a stone at the brow
      return `<circle cx="100" cy="${hy}" r="12.6" fill="none" stroke="${OUT}" stroke-width="3.8"/><circle cx="100" cy="${hy}" r="12.6" fill="none" stroke="${c.gold}" stroke-width="2.3"/><circle cx="99.7" cy="${hy - 0.4}" r="13" fill="none" stroke="${light(c.gold, 0.6)}" stroke-width="0.6"/>` + path(`M94 ${hy - 12} L100 ${hy - 18} L106 ${hy - 12} L100 ${hy - 9.6} Z`, c.gold, OUT, 0.7) + dot(100, hy - 13.4, 2.2, c.band) + `<circle cx="99.3" cy="${hy - 14}" r="0.7" fill="#ffffff" opacity="0.7"/>`
    case 'laurel': {
      // two sprays of leaves from a ribbon at the back, not quite meeting at the brow
      let s = ''
      for (let i = 0; i < 7; i++) {
        const a = Math.PI / 2 + 0.2 + i * 0.4
        const p = at(100, hy, a, 12.6)
        const deg = (a * 180) / Math.PI + 90
        const leaf = (turn: number, col: string): string => `<path d="M0 1 Q3.4 -3.6 0 -9.4 Q-3.4 -3.6 0 1 Z" fill="${col}" stroke="${OUT}" stroke-width="0.6" transform="translate(${f(p[0])} ${f(p[1])}) rotate(${f(deg + turn)})"/>`
        s += leaf(-34, dark(c.leaf, 0.12)) + leaf(26, c.leaf) + leaf(-4, light(c.leaf, 0.14))
      }
      return both(s) + line(`M99 ${hy + 13} Q95 ${hy + 19} 96 ${hy + 25} M101 ${hy + 13} Q105 ${hy + 19} 104 ${hy + 25}`, OUT, 3) + line(`M99 ${hy + 13} Q95 ${hy + 19} 96 ${hy + 25} M101 ${hy + 13} Q105 ${hy + 19} 104 ${hy + 25}`, c.band, 1.9) + dot(100, hy + 13, 2, c.band)
    }
    case 'beast-pelt': {
      // a wolf's or bear's mask drawn over the brow, the hide hanging down the back, the paws over the shoulders
      const fur = c.pelt
      const w = 1.2 * wave(phase, 0.2)
      const hide = `M86 ${hy + 2} Q78 ${hy + 10} 72 ${hy + 9} L70 ${hy + 16} L77 ${hy + 19} Q84 ${hy + 19} 86 ${hy + 24} L${f(84 + w)} ${hy + 33} L${f(90 + w)} ${hy + 35} L${f(93 + w)} ${hy + 42} L${f(98 + w)} ${hy + 40} L${f(101 + w)} ${hy + 46} L${f(104 + w)} ${hy + 40} L${f(109 + w)} ${hy + 42} L${f(111 + w)} ${hy + 35} L${f(116 + w)} ${hy + 33} L114 ${hy + 24} Q116 ${hy + 19} 123 ${hy + 19} L130 ${hy + 16} L128 ${hy + 9} Q122 ${hy + 10} 114 ${hy + 2} Z`
      let hairs = ''
      for (let i = 0; i < 12; i++) hairs += `M${f(90 + (i % 4) * 6.4)} ${hy + 14 + Math.floor(i / 4) * 7} l${i % 2 ? 1 : -1} 5 `
      const head = `M100 ${hy - 31} Q105 ${hy - 30} 106 ${hy - 22} Q108 ${hy - 16} 114 ${hy - 10} Q118 ${hy + 1} 113 ${hy + 9} Q100 ${hy + 16} 87 ${hy + 9} Q82 ${hy + 1} 86 ${hy - 10} Q92 ${hy - 16} 94 ${hy - 22} Q95 ${hy - 30} 100 ${hy - 31} Z`
      return (
        path(hide, dark(fur, 0.12), OUT, 1.2) +
        line(hairs, dark(fur, 0.45), 0.9, 'opacity="0.6"') +
        path(taper([[100, hy + 6], [100, hy + 16], [100, hy + 28], [100 + w, hy + 38]], 7, 3), dark(fur, 0.35), 'none', 0, 'opacity="0.5"') +
        both(path(`M88 ${hy - 6} L79 ${hy - 13} Q79 ${hy - 2} 86 ${hy + 3} Z`, fur, OUT, 1) + path(`M86.6 ${hy - 4.4} L81.6 ${hy - 9} Q82 ${hy - 3} 86 ${hy} Z`, dark(fur, 0.5), 'none', 0) + line(`M71 ${hy + 10.6} l-3 1 M70.6 ${hy + 13} l-3 0.6 M70.6 ${hy + 15.4} l-2.6 1.4`, '#e8dfc8', 1.2)) +
        path(head, fur, OUT, 1.2) +
        path(`M100 ${hy - 26} Q103.4 ${hy - 14} 102 ${hy + 9} L98 ${hy + 9} Q96.6 ${hy - 14} 100 ${hy - 26} Z`, dark(fur, 0.3), 'none', 0, 'opacity="0.5"') +
        path(`M97 ${hy - 30} Q100 ${hy - 33} 103 ${hy - 30} Q102 ${hy - 26.6} 100 ${hy - 26.4} Q98 ${hy - 26.6} 97 ${hy - 30} Z`, '#1a1210', OUT, 0.5) +
        both(line(`M90 ${hy - 10.4} L94.4 ${hy - 13}`, '#0b0806', 1.8) + line(`M88 ${hy + 2} l2 5 M91.4 ${hy - 1} l1.4 5`, light(fur, 0.35), 0.8, 'opacity="0.7"'))
      )
    }
  }
  return ''
}

/** Metal helmets. id: the prefix of the metal gradient (url(#<id>m)). */
export function moreHelm(kind: string, c: HatColours, id: string, hy: number, phase: number): string {
  const M = `url(#${id}m)`
  const m = c.metal
  const rivets = (n: number, r: number, from = 0): string => {
    let s = ''
    for (let i = 0; i < n; i++) {
      const p = at(100, hy, from + (i / n) * Math.PI * 2, r)
      s += dot(p[0], p[1], 0.75, c.trim, 0.3)
    }
    return s
  }
  if (kind === 'morion') {
    // a brim swept up to points before and behind, a high comb along the crown
    const brim = `M100 ${hy - 30} Q113 ${hy - 20} 119 ${hy} Q113 ${hy + 19} 100 ${hy + 28} Q87 ${hy + 19} 81 ${hy} Q87 ${hy - 20} 100 ${hy - 30} Z`
    return (
      path(brim, dark(m, 0.06), OUT, 1.3) +
      line(`M100 ${hy - 27} Q111.4 ${hy - 18} 116.8 ${hy} Q111.4 ${hy + 17} 100 ${hy + 25}`, dark(m, 0.35), 0.8, 'opacity="0.6"') + line(`M100 ${hy - 27} Q88.6 ${hy - 18} 83.2 ${hy} Q88.6 ${hy + 17} 100 ${hy + 25}`, light(m, 0.45), 1, 'opacity="0.8"') +
      `<ellipse cx="100" cy="${hy}" rx="13" ry="14.5" fill="${M}" stroke="${OUT}" stroke-width="1.1"/>` + rivets(10, 12.2, 0.3) +
      path(`M100 ${hy - 18} Q104.4 ${hy} 100 ${hy + 18} Q95.6 ${hy} 100 ${hy - 18} Z`, light(m, 0.22), OUT, 0.9) + line(`M99.4 ${hy - 14} Q98.4 ${hy} 99.4 ${hy + 14}`, '#ffffff', 0.7, 'opacity="0.55"') +
      shine(92.5, hy - 6, 0.3)
    )
  }
  if (kind === 'burgonet') {
    // a combed bowl with a peak over the eyes and a tail of overlapping lames down the neck
    let s = ''
    for (let i = 4; i >= 0; i--) {
      const w = 13.4 + i * 1.1
      const y = hy + 3 + i * 4.4
      s += path(`M${f(100 - w)} ${f(y)} Q100 ${f(y + 6)} ${f(100 + w)} ${f(y)} L${f(100 + w)} ${f(y + 4.4)} Q100 ${f(y + 12)} ${f(100 - w)} ${f(y + 4.4)} Z`, i % 2 ? dark(m, 0.08) : light(m, 0.06), OUT, 0.8) + dot(100 - w + 2.2, y + 3.4, 0.7, c.trim, 0.3) + dot(100 + w - 2.2, y + 3.4, 0.7, c.trim, 0.3)
    }
    s += path(`M86 ${hy - 6} Q89 ${hy - 21} 100 ${hy - 24} Q111 ${hy - 21} 114 ${hy - 6} Q100 ${hy - 13} 86 ${hy - 6} Z`, light(m, 0.08), OUT, 1)
    s += `<circle cx="100" cy="${hy}" r="14.4" fill="${M}" stroke="${OUT}" stroke-width="1.3"/>`
    s += both(path(`M86.4 ${hy - 3} Q83.4 ${hy + 1} 86 ${hy + 7} L89 ${hy + 5} Q87.6 ${hy + 1} 89 ${hy - 3} Z`, light(m, 0.1), OUT, 0.7) + dot(87.4, hy + 1, 0.9, c.trim, 0.3))
    s += path(`M100 ${hy - 15.5} Q103 ${hy} 100 ${hy + 15} Q97 ${hy} 100 ${hy - 15.5} Z`, light(m, 0.24), OUT, 0.8) + line(`M88.6 ${hy - 8.4} Q100 ${hy - 15.6} 111.4 ${hy - 8.4}`, c.trim, 1.1)
    return s + shine(93, hy - 5, 0.3)
  }
  if (kind === 'spectacle-helm') {
    // a banded bowl with a heavy ridge and rings round the eyes
    const ring = (x: number): string => `<ellipse cx="${x}" cy="${hy - 15.4}" rx="4.3" ry="3.7" fill="#0b0806" stroke="${OUT}" stroke-width="3.2"/><ellipse cx="${x}" cy="${hy - 15.4}" rx="4.3" ry="3.7" fill="none" stroke="${light(m, 0.14)}" stroke-width="1.9"/>`
    return (
      ring(94.8) + ring(105.2) + path(`M98.7 ${hy - 14} L100 ${hy - 23.5} L101.3 ${hy - 14} Z`, light(m, 0.2), OUT, 0.6) +
      `<circle cx="100" cy="${hy}" r="14.6" fill="${M}" stroke="${OUT}" stroke-width="1.4"/><circle cx="100" cy="${hy}" r="13.2" fill="none" stroke="${c.trim}" stroke-width="1.8"/>` +
      line(`M100 ${hy - 14} V${hy + 14} M86 ${hy} H114`, OUT, 3.4) + line(`M100 ${hy - 14} V${hy + 14} M86 ${hy} H114`, c.trim, 2.2) + rivets(8, 13.2, 0.39) +
      path(`M85.6 ${hy - 6} Q92 ${hy - 14.6} 100 ${hy - 12} Q108 ${hy - 14.6} 114.4 ${hy - 6} Q108 ${hy - 11} 100 ${hy - 8.4} Q92 ${hy - 11} 85.6 ${hy - 6} Z`, light(m, 0.25), OUT, 0.8) +
      dot(100, hy, 2.4, light(m, 0.3), 0.6) + shine(93.4, hy - 4.4, 0.25)
    )
  }
  if (kind === 'spired-helm') {
    // a tall fluted cone rising to a spike with a horsehair tassel, cloth wound round its foot
    let flutes = ''
    for (let i = 0; i < 12; i++) {
      const [p, q] = [at(100, hy, (i / 12) * Math.PI * 2, 3.4), at(100, hy, (i / 12) * Math.PI * 2 + 0.14, 12.6)]
      flutes += `M${f(p[0])} ${f(p[1])} L${f(q[0])} ${f(q[1])} `
    }
    const t = 1.6 * wave(phase, 0.1)
    let wrap = ''
    for (let i = 0; i < 9; i++) {
      const [p, q] = [at(100, hy, i * 0.7, 13.4), at(100, hy, i * 0.7 + 0.34, 17.4)]
      wrap += `M${f(p[0])} ${f(p[1])} L${f(q[0])} ${f(q[1])} `
    }
    const cloth = c.hatBand ?? c.trim
    return (
      `<circle cx="100" cy="${hy}" r="17" fill="${cloth}" stroke="${OUT}" stroke-width="1.2"/>` + line(wrap, dark(cloth, 0.45), 1, 'opacity="0.8"') +
      `<circle cx="100" cy="${hy}" r="13" fill="${M}" stroke="${OUT}" stroke-width="1"/>` + line(flutes, dark(m, 0.35), 0.8, 'opacity="0.7"') +
      `<circle cx="100" cy="${hy}" r="7" fill="${light(m, 0.16)}" stroke="${dark(m, 0.3)}" stroke-width="0.6"/>` +
      path(taper([[100, hy], [102 + t * 0.4, hy + 7], [100 + t, hy + 15], [103 + t * 1.5, hy + 25]], 3, 6), c.plume ?? c.cloakTrim, OUT, 0.8) + line(`M100 ${hy + 3} Q${f(101 + t)} ${hy + 13} ${f(102 + t * 1.4)} ${hy + 23}`, light(c.plume ?? c.cloakTrim, 0.35), 0.7, 'opacity="0.7"') +
      dot(100, hy, 3, light(m, 0.45), 0.8) + shine(93.6, hy - 5, 0.3)
    )
  }
  return ''
}

/** A stiff horsehair crest: front to back, or side to side (a centurion's). */
export function brushCrest(crosswise: boolean, c: Colors, hy: number, phase: number): string {
  const p = c.plume ?? c.cloakTrim
  const [y0, y1] = crosswise ? [hy - 25, hy + 25] : [hy - 21, hy + 31]
  const n = 13
  const left: string[] = []
  const right: string[] = []
  let hairs = ''
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const y = y0 + (y1 - y0) * t
    const w = 6.6 * Math.pow(Math.sin(Math.PI * (0.1 + 0.8 * t)), 0.45) + (i % 2 ? 0.9 : -0.3) + 0.35 * wave(phase, t)
    left.push(`${f(100 - w)} ${f(y)}`)
    right.unshift(`${f(100 + w)} ${f(y)}`)
    if (i && i < n) hairs += `M${f(100 - w + 0.8)} ${f(y + 1)} L98.6 ${f(y - 0.6)} M${f(100 + w - 0.8)} ${f(y + 1)} L101.4 ${f(y - 0.6)} `
  }
  const s =
    path(`M${left.join(' L')} L${right.join(' L')} Z`, p, OUT, 1) +
    line(hairs, dark(p, 0.4), 0.8, 'opacity="0.75"') +
    line(`M97 ${f(y0 + 5)} L97 ${f(y1 - 5)}`, light(p, 0.35), 1.2, 'opacity="0.55"') +
    path(`M98.7 ${f(y0 + 3)} H101.3 V${f(y1 - 3)} H98.7 Z`, dark(p, 0.45), 'none', 0, 'opacity="0.55"')
  return crosswise ? `<g transform="rotate(90 100 ${hy})">${s}</g>` : s
}

// ---------------------------------------------------------------- feathers

/** Where a feather is tucked into each hat (its quill's end) and how it leans, in degrees from straight back. */
const TUCK: Record<string, [number, number, number]> = {
  none: [88.5, -1, 24], hat: [88.6, -2, 22], 'straw-hat': [88.6, -2, 22], 'sun-hat': [89, -3, 18], cavalier: [89, -5, 12], 'wizard-hat': [87.4, -2, 26],
  tricorne: [87.4, 3, 20], 'hunter-cap': [89, -3, 14], beret: [90, -7, 30], turban: [95, -12, 34], 'flat-cap': [88, -4, 20], 'wool-cap': [87.6, -3, 22],
  'fur-hat': [87, -4, 24], 'fur-hood': [86, 0, 24], hood: [86, 0, 24], bonnet: [87, -5, 26], chaperon: [87, -5, 24], kerchief: [88, -4, 22], bandana: [88, -4, 24],
  'linen-cap': [88.4, -4, 24], crown: [87.6, 1, 26], circlet: [87.6, 0, 24], laurel: [86.6, 2, 28], 'beast-pelt': [86, 0, 30], kettle: [87.6, -3, 20], morion: [88, -2, 20],
  'spired-helm': [86, -5, 28], cap: [88, -3, 22], coif: [87, -2, 24]
}

/** One feather, quill at 0,0 and lying straight back (down the picture), bowed to the left. */
function plumelet(len: number, w: number, bow: number, col: string, kind: 'quill' | 'ostrich' | 'peacock' | 'long'): string {
  const spine = (t: number): Pt => [-bow * 4 * t * (1 - t) * 0.6 - bow * t * t * 0.4, len * t]
  const n = kind === 'ostrich' ? 14 : 10
  const L: Pt[] = []
  const R: Pt[] = []
  let barbs = ''
  for (let i = 0; i <= n; i++) {
    const t = 0.14 + (0.86 * i) / n
    const p = spine(t)
    const full = kind === 'long' ? 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 0.92)) * (1 - t * 0.45) : kind === 'peacock' ? 0.28 + 0.72 * Math.exp(-(((t - 0.8) / 0.2) ** 2)) : Math.pow(Math.sin(Math.PI * (0.06 + 0.9 * t)), 0.6)
    const ragged = i === 0 || i === n ? 0.25 : 1 + (kind === 'ostrich' ? (i % 2 ? 0.24 : -0.12) : i === 4 || i === 7 ? -0.34 : 0)
    const hw = (w / 2) * full * ragged
    L.push([p[0] - hw, p[1] + hw * 0.35])
    R.push([p[0] + hw * 0.86, p[1] + hw * 0.35])
    if (i > 0 && i < n) {
      const q = spine(t - 0.07)
      barbs += `M${f(q[0])} ${f(q[1])} L${f(p[0] - hw * 0.8)} ${f(p[1] + hw * 0.3)} M${f(q[0])} ${f(q[1])} L${f(p[0] + hw * 0.7)} ${f(p[1] + hw * 0.3)} `
    }
  }
  const tip = spine(1.03)
  const curve = kind === 'ostrich'
  const side = (pts: Pt[]): string => (curve ? pts.slice(1).map((p, i) => `Q${f((pts[i][0] + p[0]) / 2 + (p[0] - spine(0.14 + (0.86 * (i + 0.5)) / n)[0]) * 0.18)} ${f((pts[i][1] + p[1]) / 2 + 0.8)} ${f(p[0])} ${f(p[1])}`).join(' ') : 'L' + pts.slice(1).map((p) => `${f(p[0])} ${f(p[1])}`).join(' L'))
  const mid = spine(0.5)
  const end = spine(0.96)
  let s = path(`M0 ${f(len * 0.1)} L${f(L[0][0])} ${f(L[0][1])} ${side(L)} L${f(tip[0])} ${f(tip[1])} L${R.slice().reverse().map((p) => `${f(p[0])} ${f(p[1])}`).join(' L')} Z`, col, OUT, 0.9)
  s += line(barbs, dark(col, 0.32), 0.6, 'opacity="0.7"')
  if (kind === 'long') {
    let bars = ''
    for (let i = 2; i < n; i += 2) bars += `M${f(L[i][0] + 0.6)} ${f(L[i][1])} L${f(R[i][0] - 0.6)} ${f(R[i][1])} `
    s += line(bars, dark(col, 0.5), 1.3, 'opacity="0.75"')
  }
  if (kind === 'peacock') {
    const e = spine(0.8)
    s += `<ellipse cx="${f(e[0])}" cy="${f(e[1] + 1)}" rx="${f(w * 0.34)}" ry="${f(w * 0.42)}" fill="${light(col, 0.45)}" stroke="${OUT}" stroke-width="0.5"/><ellipse cx="${f(e[0])}" cy="${f(e[1] + 1.4)}" rx="${f(w * 0.23)}" ry="${f(w * 0.29)}" fill="${dark(col, 0.2)}"/><ellipse cx="${f(e[0])}" cy="${f(e[1] + 2)}" rx="${f(w * 0.12)}" ry="${f(w * 0.16)}" fill="${dark(col, 0.75)}"/>`
  }
  const shaft = `M0 0 Q${f(mid[0] * 1.1)} ${f(mid[1] * 0.9)} ${f(kind === 'peacock' ? spine(0.66)[0] : end[0])} ${f(kind === 'peacock' ? spine(0.66)[1] : end[1])}`
  return s + line(shaft, dark(col, 0.55), 1.5) + line(shaft, light(col, 0.6), 0.8)
}

/** A feather (or more) in whatever is on the head: tucked in on the left, sweeping back over the shoulder. */
export function featherOn(kind: string, helm: string, c: Colors, hy: number, phase: number): string {
  const [x, y, lean] = TUCK[helm] ?? [87, -4, 22]
  const col = c.feather ?? c.plume ?? c.cloakTrim
  const sw = 2.2 * wave(phase, 0.2)
  const put = (g: string, turn: number, dx = 0, dy = 0): string => `<g transform="translate(${f(x + dx)} ${f(hy + y + dy)}) rotate(${f(lean + turn + sw)})">${g}</g>`
  const pin = dot(x, hy + y, 1.7, c.trim, 0.6)
  if (kind === 'pair') return put(plumelet(33, 8, 5, dark(col, 0.14), 'quill'), 24) + put(plumelet(36, 8.4, 5, col, 'quill'), -4) + pin
  if (kind === 'ostrich') return put(plumelet(40, 14, 13, col, 'ostrich'), 0) + pin
  if (kind === 'fan') return put(plumelet(27, 8, 3, dark(col, 0.12), 'quill'), 52) + put(plumelet(27, 8, 2, dark(col, 0.12), 'quill'), -14, 0.6, 0.6) + put(plumelet(31, 8.6, 3, col, 'quill'), 18) + pin
  if (kind === 'long') return put(plumelet(52, 6.6, 9, dark(col, 0.12), 'long'), 12) + put(plumelet(58, 7, 10, col, 'long'), -2) + pin
  if (kind === 'peacock') return put(plumelet(38, 13, 6, dark(col, 0.12), 'peacock'), 20) + put(plumelet(42, 14, 6, col, 'peacock'), -8) + pin
  return put(plumelet(36, 9.4, 7, col, 'quill'), 0) + pin
}
