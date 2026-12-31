import { CARD_H, CARD_W, K, P, f, flat, frontQuad, line, mix, poly, raw, shade, sideQuad, tint, type Ctx, type Pt } from './cardDraw'
import { CARD_SIZES, type CardPart, type CardSize } from './places'
import type { Setting } from './cardTypes'

/**
 * How big a room is. A room without a size is drawn as its layout has always been. A small one is seen from outside its
 * door, with the cut walls round it; a big one from further back and higher up, with bays, high windows and trusses that
 * grow smaller toward the far end: things keep their real size, so it is they that show how big the room is.
 */

/** Half as wide, from its near end to its far wall, how high; the eye's height and horizon; where it begins. */
const ROOMS: Record<Exclude<CardSize, 'medium'>, { half: number; long: number; ceil: number; F: number; CH: number; HZ: number; open: number; near: number; bay?: number }> = {
  tiny: { half: 1.5, long: 3, ceil: 2.35, F: 560, CH: 1.75, HZ: 122, open: 3.3, near: 3.6 },
  small: { half: 2.6, long: 4.6, ceil: 2.7, F: 500, CH: 1.75, HZ: 162, open: 3.1, near: 3.6 },
  large: { half: 9.5, long: 27, ceil: 10, F: 420, CH: 2.7, HZ: 246, open: 1.4, near: 7, bay: 4.6 },
  huge: { half: 16, long: 58, ceil: 19, F: 420, CH: 4.4, HZ: 262, open: 2, near: 11.5, bay: 7 }
}

const within = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))
const FOOT = 0.3048

/** A size as the GM gave it: its kind, and the metres when it was in feet. */
export function readSize(said: string | undefined): { size: CardSize; feet?: [wide: number, long: number, high?: number] } | null {
  const word = said?.trim().toLowerCase()
  if (!word) return null
  if ((CARD_SIZES as readonly string[]).includes(word)) return { size: word as CardSize }
  const [wide, long, high] = (word.match(/\d+/g) ?? []).map((n) => Number(n) * FOOT)
  if (!wide || !long) return null
  const ground = wide * long
  return { size: ground < 16 ? 'tiny' : ground < 46 ? 'small' : ground < 330 ? 'medium' : ground < 1000 ? 'large' : 'huge', feet: [wide, long, ...(high ? [high] : [])] as [number, number, number?] }
}

/** Give a room its size. */
export function sized(s: Setting, said: string | undefined): Setting {
  const is = s.kind === 'room' ? readSize(said) : null
  if (!is) return s
  const { size, feet } = is
  if (size === 'medium') return feet ? { ...s, size, half: within(feet[0] / 2, 1.8, 14), deep: 1.4 + within(feet[1], 6, 45), ceil: feet[2] ? within(feet[2], 2.3, 16) : s.ceil } : { ...s, size }
  const q = ROOMS[size]
  const small = size === 'tiny' || size === 'small'
  // A tavern or a cellar is never as high as a hall.
  const low = q.bay ? within(s.ceil / 6.4, 0.5, 1.05) : s.ceiling === 'barrel' ? 0.75 : 1
  // Nor is it as wide.
  const less = q.bay ? within(s.half / s.look.wide / 8.5, 0.6, 1) : 1
  const half = feet ? within(feet[0] / 2, 1.2, small ? 3.2 : 24) : q.half * less * (0.6 + 0.4 * s.look.wide)
  const long = feet ? within(feet[1], 2.4, small ? 9 : 90) : q.long * less * (0.6 + 0.4 * s.look.deep)
  const ceil = feet?.[2] ? within(feet[2], 2.1, small ? 5 : 40) : q.ceil * low
  return { ...s, size, cam: { ...s.cam, F: q.F, CH: q.CH, HZ: q.HZ }, half, deep: q.open + long, ceil, open: q.open, near: Math.min(q.near, q.open + long * 0.3 + 0.2), ...(q.bay ? { bay: q.bay } : {}) }
}

const ROOM_NOUN = '(?:halls?|rooms?|chambers?|cells?|caverns?|caves?|cellars?|vaults?|crypts?|taverns?|inns?|shops?|temples?|chapels?|warehouses?|foundry|smithy|kitchens?|library|bedrooms?|bedchambers?|study|office|attic|closet|cupboard|cabin)'
const SAYS: [CardSize, RegExp][] = (
  [
    ['tiny', 'tiny|cramped|poky'],
    ['small', 'small|little'],
    ['huge', 'vast|huge|immense|enormous|cavernous|colossal|gigantic'],
    ['large', 'great|big|grand|large|spacious']
  ] as const
).map(([size, words]) => [size, new RegExp(`\\b(?:${words})(?:,? (?!of\\b|in\\b|the\\b|on\\b)[\\w'-]+){0,2} ${ROOM_NOUN}\\b`, 'i')])
/** The size that words give a room: "The big hall", "a cramped little cell". */
export const sizeInWords = (words: string): CardSize | undefined => SAYS.find(([, re]) => re.test(words))?.[0]

/** The layout's own things for a room of this size: no pillars in a closet, more tables and lamps in a great hall. */
export function fitting(parts: CardPart[], size: CardSize | undefined): CardPart[] {
  if (size === 'tiny') return parts.filter((p) => ['door', 'window', 'lantern', 'candle', 'arch', 'hallway'].includes(p.part)).filter((p, i, all) => all.findIndex((q) => q.part === p.part) === i).map((p) => ({ ...p, count: undefined }))
  if (size === 'small') return parts.filter((p, i) => !['pillar', 'banner', 'throne', 'counter', 'statue', 'steps', 'pet'].includes(p.part) && !(p.part === 'table' && parts.findIndex((q) => q.part === 'table') < i)).map((p) => ({ ...p, count: undefined }))
  if (size !== 'large' && size !== 'huge') return parts
  const many = size === 'large' ? 2 : 3
  const more = new Set(['table', 'bench', 'lantern', 'barrel', 'crate', 'seating', 'candelabra', 'brazier'])
  return parts.filter((p) => p.part !== 'window').map((p) => (more.has(p.part) ? { ...p, count: Math.min(6, (p.count ?? 1) * many) } : p))
}

/** Two rows of pillars down a big room, a pair to a bay. */
export function colonnade(s: Setting): { X: number; z: number; thick: number }[] {
  const out: { X: number; z: number; thick: number }[] = []
  for (let z = s.deep - s.bay!; z > s.near! - 1; z -= s.bay!) for (const way of [-1, 1]) out.push({ X: way * s.half * 0.62, z, thick: s.size === 'huge' ? 2.1 : 1.35 })
  return out
}

/** The bays of a big room: piers up its side walls, windows high between them, and the back wall's own. */
export function drawBays(c: Ctx, s: Setting, wall: string, wood: string, hangsAt: (X: number, z: number) => boolean): void {
  if (!s.bay) return
  const [H, D, C, b] = [s.half, s.deep, s.ceil, s.bay]
  const dressed = s.wallStyle === 'stone' ? shade(wall, 1.12) : wood
  const night = c.time === 'night'
  const pane = night ? '#2c3a5c' : c.time === 'dusk' ? '#d89a70' : mix(c.sky.low, '#ffffff', 0.35)
  const [lo, hi, w] = [C * 0.56, C * 0.84, b * 0.17]
  const n = Math.floor((D - 2) / b)
  const cellar = s.ceiling === 'barrel'
  // Round heads in stone, square ones between timbers.
  const head = s.wallStyle === 'stone' ? 1 : 0
  for (let i = n; i >= 0; i--) {
    const z = D - b * (i + 0.5)
    for (const X of [-H, H]) {
      const k = X < 0 ? 0.84 : 0.9
      if (z - w > 1.6 && !cellar) {
        const arch = (e: number): Pt[] => [P(c, X, lo - e, z - w - e), P(c, X, hi, z - w - e), P(c, X, hi + w * 0.9 * head + e, z - w * 0.5), P(c, X, hi + w * 1.25 * head + e, z), P(c, X, hi + w * 0.9 * head + e, z + w * 0.5), P(c, X, hi, z + w + e), P(c, X, lo - e, z + w + e)]
        poly(c, arch(0.16), shade(tint(c, dressed, z), k), z)
        poly(c, arch(0), pane, z, { sw: 0.8 })
        line(c, [P(c, X, lo, z), P(c, X, hi + w * 1.2 * head, z)], z, { sw: 1 })
        line(c, [P(c, X, (lo + hi) / 2, z - w), P(c, X, (lo + hi) / 2, z + w)], z, { sw: 1 })
      }
    }
  }
  // The piers, far to near, each standing a little out of the wall.
  const [half, out] = [b * 0.075, b * 0.09]
  for (let i = 1; D - b * i > 1.5; i++) {
    const z = D - b * i
    for (const X of [-H, H]) {
      if (hangsAt(X, z)) continue
      const x = X - Math.sign(X) * out
      const col = tint(c, dressed, z)
      sideQuad(c, x, z - half, z + half, 0, C, shade(col, X < 0 ? 0.86 : 0.92))
      frontQuad(c, z - half, Math.min(x, X), Math.max(x, X), 0, C, shade(col, 0.74))
    }
  }
  // Its back wall has great windows of its own, above all that hangs there.
  if (!cellar) for (const u of [-0.56, 0, 0.56]) {
    const [m, r] = [u * H, w * 1.5]
    const arch = (e: number): Pt[] => [P(c, m - r - e, lo - e, D), P(c, m - r - e, hi, D), P(c, m - r * 0.5, hi + r * 0.8 * head + e, D), P(c, m, hi + r * 1.05 * head + e, D), P(c, m + r * 0.5, hi + r * 0.8 * head + e, D), P(c, m + r + e, hi, D), P(c, m + r + e, lo - e, D)]
    poly(c, arch(0.25), tint(c, dressed, D), D)
    poly(c, arch(0), pane, D, { sw: 0.7 })
    line(c, [P(c, m, lo, D), P(c, m, hi + r * head, D)], D, { sw: 0.8 })
  }
}

/** Great trusses over a big room, one to a bay. */
export function trusses(c: Ctx, s: Setting, wood: string): void {
  const [H, D, C, b] = [s.half, s.deep, s.ceil, s.bay!]
  for (let i = 0; D - b * i > 2; i++) {
    const z = D - b * i
    const col = tint(c, wood, z)
    const t = b * 0.075
    for (const way of [-1, 1]) poly(c, [P(c, way * H, C * 0.8, z), P(c, way * H, C * 0.8 - t * 2, z), P(c, way * H * 0.62, C - t, z), P(c, way * H * 0.72, C - t, z)], shade(col, 0.9), z, { sw: 1 })
    poly(c, [P(c, -H, C, z), P(c, H, C, z), P(c, H, C - t * 1.6, z), P(c, -H, C - t * 1.6, z)], col, z, { sw: 1.2 })
  }
}

/** The air of a big room: its far end lies in a haze, and light falls in slants from the high windows. */
export function roomAir(c: Ctx, s: Setting): void {
  if (!s.bay) return
  const day = c.time === 'day' || c.time === 'dawn'
  const [H, D, C, b] = [s.half, s.deep, s.ceil, s.bay]
  const col = day ? mix(c.sky.low, '#d8cdb8', 0.6) : '#2a2430'
  for (const [t, o] of [[1, 0.16], [0.75, 0.09], [0.55, 0.06]] as const) {
    const z = D * t
    const [a, e] = [P(c, -H, C, z), P(c, H, 0, z)]
    raw(c, `<rect x="${f(a[0])}" y="${f(a[1])}" width="${f(e[0] - a[0])}" height="${f(e[1] - a[1])}" fill="${col}" opacity="${s.size === 'huge' ? (o * 1.15).toFixed(2) : o}"/>`)
  }
  if (!day || s.ceiling === 'barrel') return
  const side = s.look.mirror ? -1 : 1
  for (let i = 0; D - b * (i + 0.5) > b; i++) {
    const z = D - b * (i + 0.5)
    const w = b * 0.17
    flat(c, [P(c, side * H, C * 0.88, z), P(c, side * H, C * 0.56, z), P(c, -side * H * 0.35, 0, z - w), P(c, side * H * 0.12, 0, z + w)], '#fff0c8', ' opacity="0.07"')
    flat(c, [P(c, -side * H * 0.35, 0.01, z - w * 1.6), P(c, side * H * 0.12, 0.01, z - w * 1.6), P(c, side * H * 0.16, 0.01, z + w * 1.4), P(c, -side * H * 0.31, 0.01, z + w * 1.4)], '#fff0c8', ' opacity="0.16"')
  }
}

/** A small room is seen through its near wall, which is cut away: dark all round, and the thickness of its walls. */
export function cutaway(c: Ctx, s: Setting, wall: string): void {
  if (!s.open || s.bay) return
  const [H, C, z] = [s.half, s.ceil, s.open]
  const top = s.ceiling === 'barrel' ? Array.from({ length: 13 }, (_, i): Pt => P(c, -Math.cos((i / 12) * Math.PI) * H, C + Math.sin((i / 12) * Math.PI) * 1.5, z)) : [P(c, -H, C, z), P(c, H, C, z)]
  const inner: Pt[] = [P(c, -H, 0, z), ...top, P(c, H, 0, z)]
  const t = 0.32 * K(c, z)
  const mid = CARD_W / 2
  const outer = inner.map(([x, y]): Pt => [x + Math.sign(x - mid) * t, y < c.cam.HZ ? y - t : y + t])
  const d = (q: Pt[]): string => `M${q.map((p) => p.map(f).join(',')).join(' L')} Z`
  raw(c, `<path fill-rule="evenodd" d="M-5,-5 H${CARD_W + 5} V${CARD_H + 5} H-5 Z ${d(outer)}" fill="#1b130e"/>`)
  // The stones of the wall that was cut away, faint in the dark.
  const r = c.r
  for (let y = 0, row = 0; y < CARD_H; y += 40, row++) for (let x = -40 - (row % 2) * 40; x < CARD_W; x += 80) if (x + 78 < outer[0][0] || x > outer[outer.length - 1][0]) raw(c, `<rect x="${x + 1}" y="${y + 1}" width="78" height="38" rx="3" fill="${mix(wall, '#1b130e', 0.76 + r() * 0.09)}"/>`)
  raw(c, `<path fill-rule="evenodd" d="${d(outer)} ${d(inner)}" fill="${mix(wall, '#2a1c12', 0.55)}" stroke="#2c2014" stroke-width="1.6"/>`)
}
