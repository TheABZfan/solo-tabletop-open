/**
 * More token symbols (Phase "company colours", 2026-12-08): soldiers' kit, beasts, heraldry and
 * everyday things. All simple original shapes on the 100 × 100 token grid, like the first set in
 * tokenArt.ts. A part is filled unless it says stroke; `rule: 'nonzero'` lets overlapping pieces
 * merge instead of cutting holes.
 */

export type EmblemPart = { d: string; mode?: 'fill' | 'stroke'; width?: number; rule?: 'nonzero' | 'evenodd' }

const f = (n: number): string => (Math.round(n * 10) / 10).toString()

function circle(cx: number, cy: number, r: number, reverse = false): string {
  const s = reverse ? 1 : 0
  return `M${cx - r} ${cy} a${r} ${r} 0 1 ${s} ${2 * r} 0 a${r} ${r} 0 1 ${s} ${-2 * r} 0 Z`
}

function star(cx: number, cy: number, r1: number, r2: number, n: number): string {
  const pts: string[] = []
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1
    const a = -Math.PI / 2 + (i * Math.PI) / n
    pts.push(`${f(cx + Math.cos(a) * r)} ${f(cy + Math.sin(a) * r)}`)
  }
  return `M${pts.join(' L')} Z`
}

/** Rotate a list of points about the centre. */
function rot(pts: [number, number][], deg: number, cx = 50, cy = 50): [number, number][] {
  const a = (deg * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c])
}
const line = (pts: [number, number][]): string => `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join(' L')}`

function snowflake(): string {
  let d = ''
  for (const deg of [0, 60, 120]) {
    d += ' ' + line(rot([[50, 14], [50, 86]], deg))
    for (const end of [0, 180]) {
      d += ' ' + line(rot([[41, 22], [50, 31], [59, 22]], deg + end))
    }
  }
  return d.trim()
}

function wheel(): string {
  let d = ''
  for (let i = 0; i < 8; i++) d += ' ' + line(rot([[50, 44], [50, 22]], i * 45))
  return d.trim()
}

function rose(): string {
  let d = ''
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5
    d += circle(50 + Math.cos(a) * 20, 50 + Math.sin(a) * 20, 12) + ' '
  }
  // The heart of the rose, a little apart from the petals.
  return d + circle(50, 50, 6)
}

export const EMBLEMS: Record<string, EmblemPart[]> = {
  // ---- soldiers and companies
  horn: [
    {
      d: 'M14 31 L16 38 L18 44 L21 49 L23 54 L26 58 L30 62 L33 65 L38 67 L42 69 L48 70 L53 69 L59 69 L65 67 L72 64 L79 61 L91 62 L68 31 L65 43 L61 48 L57 51 L53 54 L50 56 L47 58 L43 59 L40 59 L37 58 L34 57 L31 54 L28 51 L25 47 L22 42 L20 36 L18 29 Z M12 26 H20 V32 H12 Z'
    },
    { d: 'M22 36 C30 16 66 18 76 38', mode: 'stroke', width: 2.6 }
  ],
  crossbow: [
    { d: 'M20 46 Q50 22 80 46', mode: 'stroke', width: 6 },
    { d: 'M20 46 L50 58 L80 46', mode: 'stroke', width: 2.2 },
    { d: 'M46 34 H54 V86 H46 Z' },
    { d: 'M50 12 L56 24 H44 Z M48.5 24 H51.5 V40 H48.5 Z', rule: 'nonzero' }
  ],
  spears: [
    { d: 'M26 86 L70 30 M74 86 L30 30', mode: 'stroke', width: 5 },
    { d: 'M76 22 L80 14 L72 18 L64 32 L70 36 Z M24 22 L20 14 L28 18 L36 32 L30 36 Z' }
  ],
  'shield-wall': [
    {
      d: 'M14 30 H36 V66 C36 74 25 80 25 80 C25 80 14 74 14 66 Z M39 26 H61 V66 C61 74 50 82 50 82 C50 82 39 74 39 66 Z M64 30 H86 V66 C86 74 75 80 75 80 C75 80 64 74 64 66 Z'
    }
  ],
  horse: [
    {
      d: 'M40 88 C42 76 44 66 42 58 L28 64 C20 67 13 62 15 54 L32 30 L40 20 L41 8 L48 17 L53 9 L55 20 C70 26 80 42 80 60 C80 70 78 80 76 88 Z ' + circle(41, 33, 3) + ' ' + circle(20, 57, 1.8)
    },
    { d: 'M56 22 C64 30 70 40 72 52', mode: 'stroke', width: 2.5 }
  ],
  tower: [{ d: 'M30 86 V40 H24 V22 H33 V30 H41 V22 H59 V30 H67 V22 H76 V40 H70 V86 Z M43 86 V72 a7 7 0 0 1 14 0 V86 Z M46 46 H54 V58 H46 Z' }],
  swords: [
    { d: 'M32 70 L78 16 M68 70 L22 16', mode: 'stroke', width: 6 },
    { d: 'M22 60 L40 76 M78 60 L60 76', mode: 'stroke', width: 5 },
    { d: 'M31 71 L21 83 M69 71 L79 83', mode: 'stroke', width: 6 },
    { d: circle(19, 86, 4.5) + ' ' + circle(81, 86, 4.5), rule: 'nonzero' }
  ],
  banner: [
    { d: 'M30 16 V88', mode: 'stroke', width: 5 },
    { d: 'M33 18 H80 L69 34 L80 50 H33 Z ' + circle(30, 12, 4), rule: 'nonzero' }
  ],
  anvil: [{ d: 'M16 32 H70 C80 32 86 28 88 24 C88 40 80 46 70 46 H62 V58 H70 V66 H30 V58 H38 V46 C26 46 18 40 16 32 Z M24 72 H76 V82 H24 Z' }],
  trident: [
    { d: 'M50 26 V88', mode: 'stroke', width: 5 },
    { d: 'M30 20 V34 C30 46 70 46 70 34 V20', mode: 'stroke', width: 5 },
    { d: 'M30 10 L36 22 H24 Z M50 8 L56 22 H44 Z M70 10 L76 22 H64 Z' }
  ],
  // ---- beasts
  wolf: [{ d: 'M12 54 C12 50 14 48 18 48 L36 42 L44 30 L48 10 L57 27 L64 29 C76 37 82 54 82 70 L80 88 H56 L52 73 C44 71 36 67 30 64 L18 62 C14 61 12 58 12 54 Z ' + circle(47, 42, 3) }],
  raven: [{ d: 'M12 42 L30 38 C36 26 52 26 58 36 L86 60 L72 60 L80 72 L64 66 L58 80 L53 66 C40 64 34 54 34 48 L22 46 Z ' + circle(42, 37, 3) }],
  boar: [
    { d: 'M14 56 C14 42 30 34 46 34 L54 26 L60 34 C74 34 86 44 86 56 V72 H78 L76 64 H70 V76 H62 V64 H40 V76 H32 V64 C24 64 14 64 14 56 Z ' + circle(28, 48, 2.6) },
    { d: 'M20 60 C14 56 14 50 20 48', mode: 'stroke', width: 3 }
  ],
  stag: [
    { d: 'M41 48 H59 L57 70 L50 84 L43 70 Z ' + circle(46, 58, 2.2) + ' ' + circle(54, 58, 2.2) },
    { d: 'M44 48 C34 38 30 28 32 12 M33 32 L20 28 M32 22 L22 14 M56 48 C66 38 70 28 68 12 M67 32 L80 28 M68 22 L78 14', mode: 'stroke', width: 3.5 }
  ],
  // ---- the land and the sea
  tree: [{ d: `${circle(50, 34, 18)} ${circle(33, 44, 14)} ${circle(67, 44, 14)} ${circle(50, 52, 14)} M45 56 H55 L58 86 H42 Z`, rule: 'nonzero' }],
  mountain: [{ d: 'M8 82 L36 34 L48 52 L62 26 L92 82 Z' }],
  anchor: [
    { d: 'M50 26 V82 M36 38 H64', mode: 'stroke', width: 5 },
    { d: 'M22 62 C26 84 74 84 78 62', mode: 'stroke', width: 5 },
    { d: circle(50, 19, 7) + ' ' + circle(50, 19, 3, true) + ' M16 66 L22 56 L28 66 Z M72 66 L78 56 L84 66 Z', rule: 'nonzero' }
  ],
  ship: [
    { d: 'M50 12 V62', mode: 'stroke', width: 3.5 },
    { d: 'M14 62 H86 L74 82 H26 Z M53 16 L78 56 H53 Z M47 22 L26 56 H47 Z', rule: 'nonzero' }
  ],
  snowflake: [{ d: snowflake(), mode: 'stroke', width: 4.5 }],
  lightning: [{ d: 'M60 10 L28 54 H46 L36 90 L74 42 H55 L66 10 Z' }],
  // ---- things
  hand: [
    {
      d: 'M36 88 V58 L24 46 C20 41 27 35 32 39 L38 46 V22 C38 16 46 16 46 22 V44 V16 C46 10 54 10 54 16 V44 V18 C54 12 62 12 62 18 V46 V28 C62 22 70 22 70 28 V62 C70 74 64 80 64 88 Z'
    }
  ],
  book: [{ d: 'M47 30 C40 23 27 22 14 26 V76 C27 72 40 72 47 78 Z M53 30 C60 23 73 22 86 26 V76 C73 72 60 72 53 78 Z' }],
  scroll: [
    {
      d: 'M28 28 H72 V72 H28 Z M36 38 H64 V43 H36 Z M36 48 H64 V53 H36 Z M36 58 H56 V63 H36 Z'
    },
    { d: 'M24 18 H76 a6 6 0 0 1 0 12 H24 a6 6 0 0 1 0 -12 Z M24 70 H76 a6 6 0 0 1 0 12 H24 a6 6 0 0 1 0 -12 Z', rule: 'nonzero' }
  ],
  coin: [{ d: `${circle(50, 50, 32)} ${circle(50, 50, 26)} ${star(50, 50, 18, 8, 6)}` }],
  rose: [{ d: rose(), rule: 'nonzero' }],
  hourglass: [{ d: 'M26 14 H74 V22 H67 C67 40 55 44 55 50 C55 56 67 60 67 78 H74 V86 H26 V78 H33 C33 60 45 56 45 50 C45 44 33 40 33 22 H26 Z' }],
  candle: [{ d: 'M50 12 C57 22 59 30 50 38 C41 30 43 22 50 12 Z M42 42 H58 V80 H42 Z M28 80 H72 V88 H28 Z', rule: 'nonzero' }],
  bell: [{ d: `M28 72 C28 50 32 28 50 26 C68 28 72 50 72 72 L78 78 H22 Z ${circle(50, 84, 5)} ${circle(50, 20, 5)}`, rule: 'nonzero' }],
  scales: [
    { d: 'M20 30 H80 M50 20 V84 M34 84 H66', mode: 'stroke', width: 4.5 },
    { d: 'M20 30 L10 58 M20 30 L30 58 M80 30 L70 58 M80 30 L90 58', mode: 'stroke', width: 1.8 },
    { d: 'M8 58 C8 70 32 70 32 58 Z M68 58 C68 70 92 70 92 58 Z' }
  ],
  wheel: [
    { d: `${circle(50, 50, 34)} ${circle(50, 50, 27)} ${circle(50, 50, 8)}` },
    { d: wheel(), mode: 'stroke', width: 4 }
  ],
  quill: [
    { d: 'M80 12 C52 16 30 40 28 72 C46 66 68 46 80 12 Z' },
    { d: 'M76 18 L18 88', mode: 'stroke', width: 3 }
  ]
}

/** Rank marks under the symbol, like the stripes and stars on a coat's sleeve. */
export const RANKS = ['none', 'bar', 'two-bars', 'chevron', 'two-chevrons', 'star', 'two-stars'] as const
export type Rank = (typeof RANKS)[number]

export const RANK_LABELS: Record<Rank, string> = {
  none: '(none)',
  bar: 'One bar (corporal)',
  'two-bars': 'Two bars',
  chevron: 'Chevron (sergeant)',
  'two-chevrons': 'Two chevrons',
  star: 'One star',
  'two-stars': 'Two stars (lieutenant)'
}

/** SVG for a rank mark centred at (50, y), filled with `ink`. */
export function rankSvg(rank: Rank, y: number, ink: string): string {
  const p = (d: string): string => `<path d="${d}" fill="${ink}" stroke="#120d08" stroke-width="0.8" stroke-linejoin="round"/>`
  switch (rank) {
    case 'none':
      return ''
    case 'bar':
      return p(`M39 ${y - 2.5} H61 V${y + 2.5} H39 Z`)
    case 'two-bars':
      return p(`M39 ${y - 5.5} H61 V${y - 1} H39 Z M39 ${y + 1} H61 V${y + 5.5} H39 Z`)
    case 'chevron':
      return p(`M38 ${y - 4} L50 ${y + 3} L62 ${y - 4} V${y + 1} L50 ${y + 8} L38 ${y + 1} Z`)
    case 'two-chevrons':
      return p(`M38 ${y - 7} L50 ${y} L62 ${y - 7} V${y - 3} L50 ${y + 4} L38 ${y - 3} Z M38 ${y} L50 ${y + 7} L62 ${y} V${y + 4} L50 ${y + 11} L38 ${y + 4} Z`)
    case 'star':
      return p(star(50, y, 6.5, 2.7, 5))
    case 'two-stars':
      return p(`${star(43, y, 6, 2.5, 5)} ${star(57, y, 6, 2.5, 5)}`)
  }
}
