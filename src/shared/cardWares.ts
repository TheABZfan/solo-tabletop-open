import { CLOTHS, esc, f, light, mix, raw, shade, type Pt } from './cardDraw'
import { type Kit } from './cardKit'

/**
 * What a city sells and the signs it hangs out (2026-12-23). One ware is about a hand and a half wide and stands on
 * (0, 0) of its kit, so stalls, shop windows, baskets, barrows and benches all draw from the same goods. A trade's sign
 * is a picture about a metre across round the middle of its kit.
 */

// ---------------------------------------------------------------- wares

const WARES: [name: string, words: RegExp][] = [
  ['fish', /fish|eel|oyster|crab|sea/],
  ['bread', /bread|bak(?:er|ing|e)|loa(?:f|ves)|pie|cake|pastr/],
  ['vegetables', /veg|cabbage|carrot|turnip|onion|green\s?grocer/],
  ['apples', /apples/],
  ['pears', /pears|quinces/],
  ['cherries', /cherries/],
  ['plums', /plums|mulberries/],
  ['grapes', /grape/],
  ['oranges', /oranges|peaches|apricots|persimmons/],
  ['lemons', /lemons/],
  ['pomegranates', /pomegranates/],
  ['olives', /olives/],
  ['nuts', /nuts|almonds|dates/],
  ['fruit', /fruit|apple|orange|pear|berr|grape/],
  ['meat', /meat|butcher|ham|sausage|game\b/],
  ['cheese', /cheese|dairy|butter/],
  ['potions', /potion|alchem|bottle|elixir|perfume|oil|wine|magic|arcane/],
  ['cloth', /cloth|silk|fabric|wool|tailor|weav|linen|laundry|rug/],
  ['pottery', /pot(?:s|ter|tery)?\b|jug|crock|glass/],
  ['books', /book|map|print/],
  ['scrolls', /scroll|paper|scribe/],
  ['weapons', /weapon|sword|blade|knife|knives|arm(?:s|our)/],
  ['tools', /tool|iron|smith|nail/],
  ['flowers', /flower|florist/],
  ['herbs', /herb|tea|apothec/],
  ['spices', /spice|salt|dye|powder/],
  ['jewellery', /jewel|gem|ring|gold|silver|trinket/],
  ['furs', /fur|pelt|leather|hide/],
  ['masks', /mask|festival|carnival/],
  ['lamps', /lamp|lantern/],
  ['candles', /candle|wax/],
  ['boots', /boot|shoe|cobbler/],
  ['hats', /hat|cap\b/],
  ['toys', /toy|doll/],
  ['food', /food|stew|feast|meal/]
]
const NAMES = WARES.map(([n]) => n)

/** Which goods the GM's words mean, or null for a mixture. */
export const wareOf = (style?: string): string | null => {
  const s = (style ?? '').toLowerCase()
  return NAMES.find((n) => n === s) ?? WARES.find(([, re]) => re.test(s))?.[0] ?? null
}
/** Fruit of one sort: how big, and its colours. */
const FRUIT: Record<string, [r: number, cols: string[]]> = {
  apples: [0.075, ['#c8402c', '#d8583a', '#b8b040']],
  pears: [0.075, ['#b8b83a', '#c8c050', '#a8a83a']],
  cherries: [0.055, ['#a01c2c', '#b83040', '#841626']],
  plums: [0.065, ['#5a3a78', '#6e4a88', '#4a2e62']],
  grapes: [0.055, ['#54244f', '#6e3868', '#7e4a78']],
  oranges: [0.075, ['#f08a24', '#e89a3c', '#e07a1c']],
  lemons: [0.07, ['#f0d03a', '#e4c02c', '#f4dc62']],
  pomegranates: [0.08, ['#a8303c', '#8a2438', '#b84a48']],
  olives: [0.045, ['#4a4a3a', '#6a7048', '#3a3438']],
  nuts: [0.05, ['#a07a4c', '#b48e5e', '#8a6640']]
}
const MIXED = ['fruit', 'bread', 'pottery', 'cloth', 'vegetables', 'cheese']

const pick = <T>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length]

/** The i-th ware of a kind, about 0.3 m wide, standing on (0, 0). */
export function ware(q: Kit, kind: string | null, i: number): void {
  const pile = (r: number, cols: readonly string[], thin = 0.5): void => {
    for (const [n, [u, v]] of ([[-r, r], [r, r], [0, r * 2.5]] as Pt[]).entries()) q.oval(u, v, r, r, pick(cols, n + i), thin)
  }
  const one = FRUIT[kind ?? '']
  if (one) return pile(...one)
  switch (kind ?? pick(MIXED, i)) {
    case 'fruit':
      return pile(0.075, pick([['#c8402c', '#d8583a'], ['#e0932c', '#e8a83c'], ['#a8b83a', '#c0c44a'], ['#7a3468', '#8a4478']], i))
    case 'vegetables':
      if (i % 3 === 0) {
        q.oval(0, 0.12, 0.13, 0.12, '#7aa24a', 0.5)
        q.ln([[-0.06, 0.06], [-0.02, 0.2]], '#a8c878', 0.015)
        q.ln([[0.06, 0.06], [0.02, 0.2]], '#5a8238', 0.015)
      } else if (i % 3 === 1)
        for (const u of [-0.09, 0, 0.09]) {
          q.ln([[u, 0.17], [u + 0.03, 0.27]], '#5a8a3a', 0.03)
          q.shape([[u - 0.045, 0.18], [u + 0.045, 0.18], [u, 0]], '#e08030', 0.4)
        }
      else
        for (const u of [-0.08, 0.08]) {
          q.ln([[u, 0.14], [u, 0.25]], '#5a8a3a', 0.03)
          q.oval(u, 0.08, 0.08, 0.075, '#e6dcd0', 0.5)
          q.oval(u, 0.12, 0.055, 0.03, '#a05a88', 0.2)
        }
      return
    case 'bread':
      if (i % 3 === 2) {
        for (const [u, v] of [[-0.07, 0.07], [0.08, 0.07], [0, 0.17]] as Pt[]) q.oval(u, v, 0.09, 0.065, '#c88a42', 0.5)
        return
      }
      q.oval(0, 0.09, 0.17, 0.095, pick(['#c08238', '#d09a52', '#a86a2c'], i), 0.6)
      for (const u of [-0.08, 0, 0.08]) q.ln([[u - 0.02, 0.07], [u + 0.025, 0.15]], '#ecd09a', 0.014)
      return
    case 'fish': {
      const col = pick(['#8ea4b0', '#a8b4b4', '#6e8a9c', '#c08a78'], i)
      for (const [n, v] of [0.05, 0.14].entries()) {
        const s = n ? -1 : 1
        q.shape([[s * 0.1, v], [s * 0.2, v + 0.05], [s * 0.2, v - 0.05]], shade(col, 0.8), 0.4)
        q.oval(-s * 0.02, v, 0.15, 0.045, col, 0.5)
        q.oval(-s * 0.12, v + 0.012, 0.01, 0.01, '#1a1a1a', 0.2)
      }
      return
    }
    case 'meat':
      if (i % 2) {
        for (const u of [-0.09, 0, 0.09]) q.oval(u, 0.05, 0.055, 0.04, '#a84a3a', 0.5)
        for (const u of [-0.05, 0.05]) q.oval(u, 0.12, 0.055, 0.04, '#b8584a', 0.5)
        return
      }
      q.beam([0.08, 0.1], [0.2, 0.17], 0.035, '#efe6d2', 0.4)
      q.oval(-0.02, 0.1, 0.14, 0.1, '#c4705a', 0.6)
      q.oval(-0.05, 0.1, 0.06, 0.05, '#e8b8a0', 0.3)
      return
    case 'cheese':
      q.rect(-0.15, 0.15, 0, 0.12, pick(['#e4b84a', '#eacb74', '#d88a3a'], i), 0.6)
      q.oval(0, 0.12, 0.15, 0.04, '#f2d888', 0.5)
      if (i % 2) q.shape([[0, 0.12], [0.15, 0.13], [0.12, 0.02], [0.02, 0]], '#fbeebc', 0.4)
      return
    case 'cloth':
      for (let n = 0; n < 3; n++) q.rect(-0.16, 0.16, n * 0.075, n * 0.075 + 0.07, pick([...CLOTHS, '#e0d4b8', '#4a8a8a'], i * 3 + n), 0.5)
      return
    case 'pottery': {
      const col = pick(['#b8683c', '#d8c8a4', '#5a7a96', '#8a4a30'], i)
      if (i % 2) q.ln([[0.09, 0.23], [0.17, 0.2], [0.1, 0.1]], shade(col, 0.7), 0.025)
      q.shape([[-0.06, 0], [0.06, 0], [0.12, 0.1], [0.1, 0.19], [0.05, 0.24], [0.07, 0.3], [-0.07, 0.3], [-0.05, 0.24], [-0.1, 0.19], [-0.12, 0.1]], col, 0.6)
      q.ln([[-0.11, 0.13], [0.11, 0.13]], mix(col, '#ffffff', 0.45), 0.02)
      return
    }
    case 'potions': {
      const col = pick(['#4aa86a', '#b84a8a', '#4a86c8', '#d8a03a', '#8a5ac0'], i)
      const flask = (u: number, r: number, c2: string): void => {
        q.rect(u - r * 0.35, u + r * 0.35, r * 1.5, r * 2.9, '#dfe8e4', 0.4)
        q.rect(u - r * 0.45, u + r * 0.45, r * 2.8, r * 3.4, '#8a6238', 0.4)
        q.oval(u, r, r, r, c2, 0.5)
        q.oval(u - r * 0.35, r * 1.3, r * 0.2, r * 0.26, mix(c2, '#ffffff', 0.7), 0)
      }
      flask(-0.06, 0.085, col)
      flask(0.1, 0.06, pick(['#c8503a', '#5ab8a8', '#e8d050'], i))
      return
    }
    case 'books':
      if (i % 3 === 1) {
        for (let n = 0; n < 3; n++) q.rect(-0.14 + n * 0.015, 0.14 - n * 0.02, n * 0.06, n * 0.06 + 0.055, pick(['#7a2a2a', '#2a4a6a', '#3a5a3a', '#8a6a2a'], i + n), 0.5)
        return
      }
      for (let n = 0; n < 4; n++) q.rect(-0.15 + n * 0.075, -0.082 + n * 0.075, 0, 0.23 + ((n * 7 + i) % 3) * 0.03, pick(['#7a2a2a', '#2a4a6a', '#3a5a3a', '#8a6a2a', '#5a3a6a'], i + n * 2), 0.5)
      return
    case 'scrolls':
      for (const [u, v] of [[-0.1, 0.045], [0, 0.045], [0.1, 0.045], [-0.05, 0.125], [0.05, 0.125]] as Pt[]) {
        q.oval(u, v, 0.045, 0.045, '#ead9b0', 0.5)
        q.oval(u, v, 0.016, 0.016, '#a88a58', 0.2)
      }
      return
    case 'weapons':
      if (i % 3 === 2) {
        q.oval(0, 0.2, 0.17, 0.2, pick(CLOTHS, i), 0.7)
        q.oval(0, 0.2, 0.05, 0.055, '#c8b060', 0.4)
        return
      }
      for (const [n, u] of [-0.07, 0.07].entries()) {
        q.shape([[u - 0.025, 0.1], [u + 0.025, 0.1], [u + 0.022, 0.46], [u, 0.52], [u - 0.022, 0.46]], '#c4ccd2', 0.5)
        q.rect(u - 0.06, u + 0.06, 0.08, 0.11, '#b08a3a', 0.4)
        q.rect(u - 0.015, u + 0.015, 0, 0.08, n ? '#5a2a20' : '#3a2a4a', 0.4)
      }
      return
    case 'tools':
      if (i % 2) {
        q.beam([0, 0], [0, 0.24], 0.03, '#8a5a30', 0.4)
        q.rect(-0.09, 0.07, 0.2, 0.29, '#7a828a', 0.5)
      } else q.ln([[-0.08, 0.2], [-0.1, 0.09], [-0.04, 0.02], [0.04, 0.02], [0.1, 0.09], [0.08, 0.2]], '#6a7078', 0.045)
      return
    case 'flowers': {
      const col = pick(['#d8485a', '#f0c840', '#8a5ac0', '#f0f0e8', '#e88ab0'], i)
      q.shape([[-0.07, 0], [0.07, 0], [0.1, 0.12], [-0.1, 0.12]], '#a8603a', 0.5)
      q.oval(0, 0.18, 0.13, 0.08, '#4e7a3a', 0.3)
      for (const [u, v] of [[-0.1, 0.2], [0, 0.27], [0.1, 0.21], [-0.04, 0.18], [0.06, 0.16]] as Pt[]) q.oval(u, v, 0.038, 0.036, col, 0.3)
      return
    }
    case 'herbs':
      for (const [n, u] of [-0.08, 0.07].entries()) {
        for (const a of [-0.07, -0.03, 0.02, 0.07]) q.ln([[u, 0.07], [u + a, 0.25]], pick(['#5a8a44', '#7a9a5a', '#8a8ab8'], i + n), 0.03)
        q.rect(u - 0.025, u + 0.025, 0.05, 0.09, '#c8a868', 0.3)
        q.ln([[u, 0.06], [u, 0]], '#6a7a44', 0.03)
      }
      return
    case 'spices': {
      const col = pick(['#d8842a', '#b83a22', '#e0c040', '#7a5a3a', '#8a9a4a', '#4a5aa8'], i)
      q.shape([[-0.13, 0.08], [0.13, 0.08], [0, 0.26]], col, 0.5)
      q.shape([[-0.15, 0.1], [0.15, 0.1], [0.1, 0], [-0.1, 0]], '#8a5a36', 0.5)
      return
    }
    case 'jewellery': {
      q.shape([[-0.15, 0], [0.15, 0], [0.12, 0.09], [-0.12, 0.09]], pick(['#5a2440', '#24344e', '#2e4a3a'], i), 0.5)
      if (i % 2) {
        q.oval(0, 0.16, 0.07, 0.07, 'none', 1)
        q.ln([[-0.06, 0.13], [0, 0.08], [0.06, 0.13]], '#e0b84a', 0.02)
        q.oval(0, 0.09, 0.03, 0.03, '#58c0d8', 0.4)
      } else for (const [n, u] of [-0.07, 0.01, 0.08].entries()) q.oval(u, 0.11, 0.032, 0.03, pick(['#e8504a', '#e8c048', '#50b878', '#5a88e0'], i + n), 0.4)
      return
    }
    case 'furs':
      for (let n = 0; n < 2; n++) q.shape([[-0.17, n * 0.09], [0.17, n * 0.09], [0.15, n * 0.09 + 0.12], [0.04, n * 0.09 + 0.1], [-0.05, n * 0.09 + 0.13], [-0.16, n * 0.09 + 0.1]], pick(['#7a5234', '#a8845a', '#5a4634', '#c8b89a'], i + n), 0.5)
      return
    case 'masks': {
      const col = pick(['#e8dcc0', '#b83a3a', '#3a5a8a', '#d0a23c'], i)
      q.ln([[0.08, 0.24], [0.15, 0.42]], pick(['#4aa86a', '#c85aa0', '#e0a03a'], i), 0.045)
      q.oval(0, 0.16, 0.12, 0.15, col, 0.6)
      for (const u of [-0.05, 0.05]) q.oval(u, 0.2, 0.027, 0.016, '#1e1410', 0.2)
      q.ln([[-0.04, 0.1], [0, 0.085], [0.04, 0.1]], '#4a1e1a', 0.014)
      return
    }
    case 'lamps':
      lamp(q, true)
      return
    case 'candles':
      for (const [u, h] of [[-0.09, 0.2], [0, 0.28], [0.09, 0.16]] as Pt[]) q.rect(u - 0.03, u + 0.03, 0, h, '#f0e2bc', 0.4)
      return
    case 'boots':
      q.shape([[-0.08, 0], [0.13, 0], [0.13, 0.06], [0.02, 0.1], [0.01, 0.27], [-0.09, 0.27]], pick(['#6a4226', '#3a2a22', '#8a5a34'], i), 0.6)
      return
    case 'hats':
      q.oval(0, 0.04, 0.18, 0.045, pick(['#3a4a5a', '#7a2a2a', '#5a4a2a', '#2e4a34'], i), 0.6)
      q.shape([[-0.1, 0.05], [0.1, 0.05], [0.07, 0.2], [-0.07, 0.2]], pick(['#3a4a5a', '#7a2a2a', '#5a4a2a', '#2e4a34'], i), 0.6)
      q.ln([[-0.09, 0.08], [0.09, 0.08]], '#d8b04a', 0.02)
      return
    case 'toys':
      if (i % 2) {
        q.oval(0, 0.21, 0.05, 0.055, '#e8c8a0', 0.4)
        q.shape([[-0.1, 0], [0.1, 0], [0.03, 0.17], [-0.03, 0.17]], pick(CLOTHS, i), 0.5)
      } else {
        q.rect(-0.12, 0.08, 0.06, 0.14, '#c89050', 0.5)
        q.shape([[0.04, 0.1], [0.1, 0.24], [0.16, 0.2], [0.09, 0.08]], '#c89050', 0.5)
        for (const u of [-0.09, 0.05]) q.oval(u, 0.04, 0.045, 0.045, '#b83a2a', 0.4)
      }
      return
    case 'food':
      if (i % 3 === 0) return mug(q)
      if (i % 3 === 1) {
        q.shape([[-0.12, 0.09], [0.12, 0.09], [0.07, 0], [-0.07, 0]], '#8a5a36', 0.5)
        q.oval(0, 0.09, 0.12, 0.03, '#b8703a', 0.4)
        return
      }
      return ware(q, 'bread', 0)
  }
}

export function mug(q: Kit): void {
  q.ln([[0.05, 0.12], [0.1, 0.1], [0.05, 0.04]], '#6a4426', 0.02)
  q.rect(-0.05, 0.05, 0, 0.15, '#a87038', 0.5)
  q.oval(0, 0.15, 0.055, 0.025, '#f4ead0', 0.4)
}

export function lamp(q: Kit, lit: boolean): void {
  q.rect(-0.07, 0.07, 0.03, 0.2, lit ? '#ffd98a' : '#8a8a78', 0.5)
  q.rect(-0.09, 0.09, 0, 0.035, '#3a3028', 0.4)
  q.shape([[-0.1, 0.2], [0.1, 0.2], [0, 0.3]], '#3a3028', 0.5)
  if (lit) light(q.c, ...q.m(0, 0.12), 1.3 * q.k, 0.55)
}


// ---------------------------------------------------------------- trade signs

const TRADES: [name: string, words: RegExp][] = [
  ['tankard', /tankard|ale|beer|inn\b|tavern|mug|pub/],
  ['wine', /wine|grape|goblet|cup\b/],
  ['bread', /bread|bak(?:er|e)|loaf|pretzel/],
  ['anvil', /anvil|smith(?!.*(?:gold|silver))/],
  ['armour', /armou?r|helm/],
  ['sword', /sword|weapon|blade/],
  ['shield', /shield|guard|watch|barrack/],
  ['bow', /\bbow|fletch|arrow/],
  ['horseshoe', /horse|stable|farrier/],
  ['boot', /boot|shoe|cobbler/],
  ['scissors', /scissor|tailor|shear|barber/],
  ['needle', /needle|thread|spool|weaver|cloth/],
  ['hat', /hat|milliner/],
  ['fish', /fish/],
  ['meat', /meat|butcher|cleaver|pig\b/],
  ['cheese', /cheese/],
  ['potion', /potion|alchem|flask|magic/],
  ['mortar', /mortar|apothec|herb|healer/],
  ['candle', /candle|chandler/],
  ['book', /book|library/],
  ['quill', /quill|scribe|scroll|letter/],
  ['bed', /bed|lodg|rooms/],
  ['key', /key|lock/],
  ['hammer', /hammer|carpent|saw|build|tool/],
  ['barrel', /barrel|cooper/],
  ['gem', /gem|jewel|diamond/],
  ['coins', /coin|bank|money|pawn/],
  ['scales', /scale|merchant|trade|law/],
  ['lute', /lute|music|bard/],
  ['mask', /mask|theat/],
  ['jug', /jug|pot(?:ter|s)?\b/],
  ['wheel', /wheel|cart|wagon/],
  ['anchor', /anchor|ship|harbou?r/],
  ['eye', /eye|fortune|seer/],
  ['moon', /moon|night/],
  ['star', /star/],
  ['sun', /sun/],
  ['tree', /tree|oak/],
  ['dragon', /dragon|wyrm/],
  ['stag', /stag|deer|hart|antler/],
  ['crown', /crown|king|queen|royal/],
  ['rose', /rose|flower/],
  ['skull', /skull|death/],
  ['pipe', /pipe|smoke|tobacco/],
  ['paw', /paw|cat\b|dog\b|bear|wolf|fox|beast/]
]
const TRADE_NAMES = TRADES.map(([n]) => n)
/** Which picture a sign bears, from the GM's words; null when there is none. */
export const tradeOf = (style?: string): string | null => {
  const s = (style ?? '').toLowerCase()
  if (!s) return null
  return TRADE_NAMES.find((n) => n === s || `${n}s` === s) ?? TRADES.find(([, re]) => re.test(s))?.[0] ?? null
}

/** The picture itself, about 0.9 across round (0, 0). */
function tradePicture(q: Kit, name: string, gold: string): void {
  const steel = '#cfd6da'
  const wood = '#8a5a30'
  const g = gold
  const arc = (u: number, v: number, r: number, a: number, b: number, n = 9): Pt[] =>
    Array.from({ length: n }, (_, i): Pt => {
      const t = a + ((b - a) * i) / (n - 1)
      return [u + Math.cos(t) * r, v + Math.sin(t) * r]
    })
  const PI = Math.PI
  switch (name) {
    case 'tankard':
      q.ln([[0.2, 0.18], [0.38, 0.12], [0.36, -0.16], [0.2, -0.2]], g, 0.07)
      q.shape([[-0.26, -0.36], [0.24, -0.36], [0.2, 0.24], [-0.22, 0.24]], g)
      for (const v of [-0.22, 0.08]) q.ln([[-0.23, v], [0.21, v]], shade(g, 0.6), 0.035)
      for (const [u, v, r] of [[-0.17, 0.28, 0.1], [0, 0.33, 0.12], [0.16, 0.27, 0.1]] as const) q.oval(u, v, r, r * 0.85, '#fbf4e0', 0.5)
      return
    case 'wine':
      q.beam([0, -0.05], [0, -0.32], 0.06, g, 0.5)
      q.rect(-0.18, 0.18, -0.4, -0.32, g, 0.6)
      q.shape([[-0.24, 0.38], [0.24, 0.38], [0.2, 0.08], [0.07, -0.06], [-0.07, -0.06], [-0.2, 0.08]], g)
      q.oval(0, 0.36, 0.22, 0.05, '#8a1e34', 0.5)
      return
    case 'bread':
      q.ln([[-0.3, -0.28], ...arc(0, 0.06, 0.28, -0.4, PI + 0.4, 13).reverse(), [0.3, -0.28], [-0.12, 0.12]], g, 0.11)
      q.ln([[-0.3, -0.28], [0.12, 0.12]], g, 0.11)
      return
    case 'anvil':
      q.shape([[-0.4, 0.22], [0.36, 0.22], [0.36, 0.08], [0.12, 0], [0.12, -0.14], [0.26, -0.3], [-0.24, -0.3], [-0.1, -0.14], [-0.1, 0], [-0.24, 0.06]], steel)
      return
    case 'armour':
      q.shape([[-0.24, -0.34], [-0.28, 0.06], [-0.2, 0.3], [0, 0.4], [0.2, 0.3], [0.28, 0.06], [0.24, -0.34], [0.06, -0.3], [0.05, -0.02], [-0.05, -0.02], [-0.06, -0.3]], steel)
      q.ln([[-0.23, 0.06], [0.23, 0.06]], '#2a2420', 0.05)
      q.ln([[0, 0.4], [0.1, 0.5], [0.24, 0.44]], '#b83a2a', 0.09)
      return
    case 'sword':
      for (const s of [-1, 1]) {
        const w = q.sub(0, 0, 1, s * 0.72)
        w.shape([[-0.045, -0.18], [0.045, -0.18], [0.04, 0.4], [0, 0.48], [-0.04, 0.4]], steel, 0.6)
        w.rect(-0.14, 0.14, -0.23, -0.17, g, 0.5)
        w.rect(-0.03, 0.03, -0.42, -0.23, g, 0.5)
      }
      return
    case 'shield':
      q.shape([[-0.32, 0.36], [0.32, 0.36], [0.3, -0.04], [0.16, -0.28], [0, -0.42], [-0.16, -0.28], [-0.3, -0.04]], '#a83a2c')
      q.rect(-0.05, 0.05, -0.34, 0.34, g, 0.5)
      q.rect(-0.29, 0.29, 0.04, 0.14, g, 0.5)
      return
    case 'bow':
      q.ln(arc(-0.3, 0, 0.46, -1.15, 1.15), wood, 0.06)
      q.ln([[-0.11, -0.42], [-0.11, 0.42]], '#efe6d2', 0.018)
      q.ln([[-0.36, 0], [0.38, 0]], g, 0.03)
      q.shape([[0.34, 0.08], [0.48, 0], [0.34, -0.08]], steel, 0.5)
      return
    case 'horseshoe':
      q.ln(arc(0, 0.06, 0.27, -0.9, PI + 0.9, 15), '#2c2014', 0.2)
      q.ln(arc(0, 0.06, 0.27, -0.9, PI + 0.9, 15), steel, 0.15)
      for (const p of arc(0, 0.06, 0.27, -0.6, PI + 0.6, 6)) q.oval(p[0], p[1], 0.018, 0.018, '#3a3430', 0.1)
      return
    case 'boot':
      q.shape([[-0.2, 0.4], [0.08, 0.4], [0.1, 0], [0.34, -0.14], [0.38, -0.34], [-0.2, -0.34]], '#9a5e30')
      q.rect(-0.22, 0.1, 0.3, 0.42, g, 0.6)
      q.ln([[-0.2, -0.3], [0.37, -0.3]], '#3a2416', 0.05)
      return
    case 'scissors':
      for (const s of [-1, 1]) {
        q.beam([s * -0.16, -0.12], [s * 0.13, 0.42], 0.075, steel, 0.6)
        q.oval(s * -0.19, -0.26, 0.11, 0.13, 'none', 2)
        q.ln(arc(s * -0.19, -0.26, 0.11, 0, PI * 2, 12), g, 0.045)
      }
      q.oval(0, 0.16, 0.035, 0.035, g, 0.4)
      return
    case 'needle':
      q.rect(-0.2, 0.2, 0.24, 0.32, wood, 0.6)
      q.rect(-0.2, 0.2, -0.32, -0.24, wood, 0.6)
      q.rect(-0.14, 0.14, -0.24, 0.24, '#b83a4a', 0.6)
      for (const v of [-0.14, -0.04, 0.06, 0.16]) q.ln([[-0.13, v - 0.02], [0.13, v + 0.03]], '#7a2230', 0.02)
      q.ln([[-0.38, -0.36], [0.4, 0.4]], steel, 0.04)
      return
    case 'hat':
      q.shape([[-0.18, -0.08], [0.18, -0.08], [0.14, 0.26], [0, 0.3], [-0.14, 0.26]], g)
      q.oval(0, -0.1, 0.4, 0.09, g)
      q.ln([[-0.18, 0], [0.18, 0]], '#6a2a24', 0.07)
      q.ln([[0.14, 0.02], [0.26, 0.24], [0.4, 0.34]], '#e8e2d4', 0.07)
      return
    case 'fish':
      q.shape([[0.18, 0], [0.42, 0.2], [0.36, 0], [0.42, -0.2]], shade(steel, 0.86))
      q.shape([[-0.42, 0], [-0.24, 0.17], [0, 0.2], [0.24, 0.05], [0.24, -0.05], [0, -0.2], [-0.24, -0.17]], steel)
      q.oval(-0.28, 0.04, 0.03, 0.03, '#201a16', 0.2)
      q.ln([[-0.17, 0.14], [-0.13, 0], [-0.17, -0.14]], shade(steel, 0.6), 0.025)
      return
    case 'meat':
      q.beam([0.16, 0.14], [0.38, 0.36], 0.09, '#f2e8d4', 0.6)
      q.oval(0.4, 0.33, 0.05, 0.05, '#f2e8d4', 0.6)
      q.oval(-0.06, -0.06, 0.3, 0.25, '#c0604a')
      q.oval(-0.12, -0.06, 0.13, 0.1, '#eab49c', 0.4)
      return
    case 'cheese':
      q.shape([[-0.4, -0.22], [0.38, -0.22], [0.38, 0.06], [-0.4, 0.06]], '#ecc254')
      q.shape([[-0.4, 0.06], [0.38, 0.06], [0.16, 0.3]], '#f6dc8c')
      for (const [u, v, r] of [[-0.2, -0.08, 0.06], [0.06, -0.13, 0.045], [0.24, -0.02, 0.055]] as const) q.oval(u, v, r, r, '#b88a2c', 0.4)
      return
    case 'potion':
      q.rect(-0.08, 0.08, 0.08, 0.3, '#e4ece6', 0.6)
      q.rect(-0.11, 0.11, 0.28, 0.4, wood, 0.6)
      q.oval(0, -0.12, 0.27, 0.26, '#e4ece6')
      q.shape([[-0.26, -0.1], [0.26, -0.1], [0.2, -0.29], [0, -0.38], [-0.2, -0.29]], '#4ab87a', 0.4)
      for (const [u, v] of [[-0.08, -0.02], [0.08, 0.02], [0, -0.2]] as Pt[]) q.oval(u, v, 0.03, 0.03, '#c0f0d0', 0.2)
      return
    case 'mortar':
      q.beam([0.02, 0.04], [0.26, 0.42], 0.08, '#e8dcc0', 0.6)
      q.shape([[-0.32, 0.1], [0.32, 0.1], [0.2, -0.24], [0.26, -0.36], [-0.26, -0.36], [-0.2, -0.24]], g)
      q.ln([[-0.2, 0.12], [-0.28, 0.3]], '#6aa04a', 0.06)
      q.ln([[-0.12, 0.12], [-0.12, 0.34]], '#6aa04a', 0.06)
      return
    case 'candle':
      q.rect(-0.08, 0.08, -0.22, 0.16, '#f4e8c8')
      q.shape([[-0.26, -0.2], [0.26, -0.2], [0.18, -0.34], [-0.18, -0.34]], g)
      q.shape([[-0.08, 0.2], [0, 0.44], [0.08, 0.2], [0, 0.15]], '#ffb040', 0.5)
      return
    case 'book':
      q.shape([[0, -0.22], [-0.4, -0.16], [-0.4, 0.24], [0, 0.17]], '#f0e6ca')
      q.shape([[0, -0.22], [0.4, -0.16], [0.4, 0.24], [0, 0.17]], '#e4d8b8')
      q.ln([[-0.42, -0.21], [0, -0.28], [0.42, -0.21]], '#7a2a2a', 0.06)
      for (const v of [0.1, 0, -0.1]) for (const s of [-1, 1]) q.ln([[s * 0.32, v + 0.04], [s * 0.08, v]], '#8a7a5a', 0.022)
      return
    case 'quill':
      q.shape([[-0.24, -0.38], [-0.02, -0.38], [0.02, -0.16], [-0.06, -0.1], [-0.2, -0.1], [-0.28, -0.16]], '#2e3a52')
      q.shape([[-0.12, -0.12], [0.02, 0.18], [0.2, 0.42], [0.36, 0.42], [0.28, 0.16], [0.08, -0.02]], '#f2ecdc', 0.6)
      q.ln([[-0.12, -0.14], [0.3, 0.38]], '#8a7a5a', 0.022)
      return
    case 'bed':
      q.rect(-0.42, -0.35, -0.3, 0.3, wood)
      q.rect(0.35, 0.42, -0.3, 0.14, wood)
      q.rect(-0.35, 0.35, -0.16, 0, g)
      q.oval(-0.24, 0.06, 0.1, 0.07, '#f4ecd8', 0.6)
      q.shape([[-0.14, 0], [-0.1, 0.12], [0.35, 0.08], [0.35, -0.02]], '#3a5a8a', 0.6)
      q.shape(moonShape(0.2, 0.34, 0.11), '#f4e8b0', 0.4)
      return
    case 'key':
      q.ln(arc(0, 0.24, 0.13, 0, PI * 2, 14), '#2c2014', 0.12)
      q.ln(arc(0, 0.24, 0.13, 0, PI * 2, 14), g, 0.075)
      q.rect(-0.04, 0.04, -0.4, 0.12, g, 0.6)
      q.rect(0.04, 0.2, -0.38, -0.3, g, 0.6)
      q.rect(0.04, 0.16, -0.24, -0.17, g, 0.6)
      return
    case 'hammer': {
      const h = q.sub(0, 0, 1, -0.6)
      h.beam([0, -0.42], [0, 0.2], 0.08, wood, 0.6)
      h.shape([[-0.24, 0.16], [0.2, 0.16], [0.24, 0.36], [-0.16, 0.36], [-0.3, 0.28]], steel)
      return
    }
    case 'barrel':
      q.shape([[-0.2, -0.38], [0.2, -0.38], [0.29, 0], [0.2, 0.38], [-0.2, 0.38], [-0.29, 0]], '#a86c34')
      for (const v of [-0.26, 0, 0.26]) q.ln([[-0.25, v], [0.25, v]], '#4a4a4c', 0.05)
      return
    case 'gem':
      q.shape([[-0.36, 0.1], [-0.2, 0.3], [0.2, 0.3], [0.36, 0.1], [0, -0.38]], '#58c4dc')
      q.shape([[-0.14, 0.1], [0.14, 0.1], [0, -0.36]], '#a8e8f2', 0.5)
      q.ln([[-0.36, 0.1], [0.36, 0.1]], '#2a6a80', 0.022)
      return
    case 'coins':
      for (const [u, v] of [[0, 0.2], [-0.2, -0.14], [0.2, -0.14]] as Pt[]) {
        q.oval(u, v, 0.18, 0.18, g)
        q.oval(u, v, 0.1, 0.1, mix(g, '#ffffff', 0.35), 0.4)
      }
      return
    case 'scales':
      q.beam([0, -0.36], [0, 0.36], 0.05, g, 0.6)
      q.beam([-0.36, 0.26], [0.36, 0.26], 0.045, g, 0.6)
      q.rect(-0.16, 0.16, -0.4, -0.33, g, 0.6)
      for (const s of [-1, 1]) {
        q.ln([[s * 0.34, 0.26], [s * 0.46, -0.06]], g, 0.014)
        q.ln([[s * 0.34, 0.26], [s * 0.22, -0.06]], g, 0.014)
        q.shape([[s * 0.34 - 0.13, -0.06], [s * 0.34 + 0.13, -0.06], [s * 0.34 + 0.06, -0.16], [s * 0.34 - 0.06, -0.16]], g, 0.6)
      }
      return
    case 'lute': {
      const l = q.sub(0, 0, 1, -0.62)
      l.rect(-0.04, 0.04, 0, 0.4, '#5a3420', 0.6)
      l.rect(-0.08, 0.08, 0.38, 0.48, '#5a3420', 0.6)
      l.shape([[-0.06, 0.12], [0.06, 0.12], [0.2, -0.06], [0.22, -0.26], [0.08, -0.4], [-0.08, -0.4], [-0.22, -0.26], [-0.2, -0.06]], '#cf8c3e')
      l.oval(0, -0.14, 0.07, 0.07, '#3a2010', 0.5)
      l.ln([[0, -0.34], [0, 0.4]], '#f4ead0', 0.02)
      return
    }
    case 'mask':
      for (const [s, col, smile] of [[-1, '#f2e8d0', 1], [1, '#d8a84a', -1]] as const) {
        const m = q.sub(s * 0.18, s * -0.05, 1, s * -0.12)
        m.shape([[-0.18, 0.24], [0.18, 0.24], [0.17, -0.08], [0, -0.3], [-0.17, -0.08]], col)
        for (const u of [-0.08, 0.08]) m.oval(u, 0.1, 0.04, 0.025, '#241a14', 0.2)
        m.ln([[-0.09, -0.08 + smile * 0.03], [0, -0.08 - smile * 0.05], [0.09, -0.08 + smile * 0.03]], '#6a2420', 0.035)
      }
      return
    case 'jug':
      return ware(q.sub(0, -0.38, 2.6), 'pottery', 1)
    case 'wheel':
      for (let i = 0; i < 4; i++) q.ln([[Math.cos((i * PI) / 4) * 0.34, Math.sin((i * PI) / 4) * 0.34], [-Math.cos((i * PI) / 4) * 0.34, -Math.sin((i * PI) / 4) * 0.34]], g, 0.05)
      q.ln(arc(0, 0, 0.35, 0, PI * 2, 20), '#2c2014', 0.12)
      q.ln(arc(0, 0, 0.35, 0, PI * 2, 20), g, 0.075)
      q.oval(0, 0, 0.08, 0.08, g, 0.6)
      return
    case 'anchor':
      anchor(q, steel)
      return
    case 'eye':
      q.shape([[-0.42, 0], [-0.18, 0.2], [0.18, 0.2], [0.42, 0], [0.18, -0.2], [-0.18, -0.2]], '#f2ead6')
      q.oval(0, 0, 0.16, 0.17, '#4a7ab0', 0.6)
      q.oval(0, 0, 0.07, 0.08, '#161214', 0.3)
      for (const u of [-0.24, 0, 0.24]) q.ln([[u, 0.26 - Math.abs(u) * 0.3], [u * 1.3, 0.4 - Math.abs(u) * 0.3]], g, 0.035)
      return
    case 'moon':
      q.shape(moonShape(0, 0, 0.38), '#f2e6b4')
      return
    case 'star':
      q.shape(Array.from({ length: 10 }, (_, i): Pt => [Math.sin((i * PI) / 5) * (i % 2 ? 0.17 : 0.42), Math.cos((i * PI) / 5) * (i % 2 ? 0.17 : 0.42)]), g)
      return
    case 'sun':
      q.shape(Array.from({ length: 24 }, (_, i): Pt => [Math.sin((i * PI) / 12) * (i % 2 ? 0.26 : 0.43), Math.cos((i * PI) / 12) * (i % 2 ? 0.26 : 0.43)]), g)
      q.oval(0, 0, 0.21, 0.21, mix(g, '#ffffff', 0.3), 0.6)
      return
    case 'tree':
      q.rect(-0.06, 0.06, -0.4, -0.02, wood, 0.6)
      for (const [u, v, r] of [[-0.18, 0.06, 0.2], [0.18, 0.06, 0.2], [0, 0.24, 0.22]] as const) q.oval(u, v, r, r * 0.9, '#5c9a4a', 0.6)
      return
    case 'dragon':
      q.shape([[-0.06, -0.06], [-0.3, 0.42], [-0.02, 0.26], [0.14, 0.4], [0.16, 0.04]], '#8a2a22')
      q.ln([[0.42, -0.36], [0.22, -0.36], [0.06, -0.18], [0.12, 0], [-0.04, 0.1], [-0.2, 0.04], [-0.3, 0.1]], '#2c2014', 0.2)
      q.ln([[0.42, -0.36], [0.22, -0.36], [0.06, -0.18], [0.12, 0], [-0.04, 0.1], [-0.2, 0.04], [-0.3, 0.1]], '#b83a2a', 0.15)
      q.shape([[-0.24, 0.2], [-0.32, 0.2], [-0.46, 0.06], [-0.3, 0]], '#b83a2a', 0.7)
      q.oval(-0.31, 0.12, 0.02, 0.02, '#ffe08a', 0.2)
      return
    case 'stag':
      for (const s of [-1, 1]) {
        q.ln([[s * 0.06, 0.06], [s * 0.26, 0.2], [s * 0.3, 0.42]], '#efe2c4', 0.05)
        q.ln([[s * 0.2, 0.16], [s * 0.12, 0.36]], '#efe2c4', 0.04)
        q.ln([[s * 0.28, 0.26], [s * 0.42, 0.34]], '#efe2c4', 0.035)
        q.oval(s * 0.17, 0, 0.09, 0.04, '#9a6234', 0.5)
      }
      q.shape([[-0.13, 0.08], [0.13, 0.08], [0.07, -0.3], [0, -0.38], [-0.07, -0.3]], '#a86c3a')
      for (const s of [-1, 1]) q.oval(s * 0.07, -0.04, 0.02, 0.025, '#1e1410', 0.2)
      q.oval(0, -0.32, 0.045, 0.035, '#2a1c14', 0.2)
      return
    case 'crown':
      q.shape([[-0.34, -0.24], [0.34, -0.24], [0.4, 0.2], [0.17, 0], [0, 0.32], [-0.17, 0], [-0.4, 0.2]], g)
      for (const [u, col] of [[-0.18, '#c83a3a'], [0, '#3a7ac8'], [0.18, '#3aa85a']] as const) q.oval(u, -0.14, 0.045, 0.045, col, 0.4)
      return
    case 'rose':
      q.ln([[0, 0], [0.03, -0.42]], '#4e8a3e', 0.05)
      q.oval(0.12, -0.22, 0.1, 0.05, '#4e8a3e', 0.5)
      q.oval(0, 0.14, 0.24, 0.22, '#c8304a')
      q.oval(0.02, 0.16, 0.15, 0.13, '#dc5468', 0.5)
      q.oval(0, 0.17, 0.06, 0.055, '#a8223a', 0.4)
      return
    case 'skull':
      q.rect(-0.14, 0.14, -0.34, -0.1, '#e6dec8')
      q.oval(0, 0.08, 0.28, 0.27, '#efe8d4')
      for (const s of [-1, 1]) q.oval(s * 0.11, 0.05, 0.075, 0.08, '#1e1612', 0.2)
      q.shape([[-0.03, -0.08], [0.03, -0.08], [0, 0]], '#1e1612', 0.2)
      for (const u of [-0.07, 0, 0.07]) q.ln([[u, -0.2], [u, -0.33]], '#4a4034', 0.02)
      return
    case 'pipe':
      q.ln([[0.4, 0.26], [0.1, -0.06], [-0.14, -0.18]], '#2c2014', 0.11)
      q.ln([[0.4, 0.26], [0.1, -0.06], [-0.14, -0.18]], '#8a4e28', 0.07)
      q.shape([[-0.34, 0.1], [-0.08, 0.1], [-0.1, -0.24], [-0.28, -0.26]], '#8a4e28')
      q.ln([[-0.2, 0.16], [-0.12, 0.28], [-0.24, 0.4]], '#e4e0d8', 0.05)
      return
    case 'paw':
      q.oval(0, -0.12, 0.2, 0.17, g)
      for (const [u, v] of [[-0.25, 0.1], [-0.09, 0.25], [0.09, 0.25], [0.25, 0.1]] as Pt[]) q.oval(u, v, 0.08, 0.1, g, 0.7)
  }
}

export function moonShape(u: number, v: number, r: number): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i <= 12; i++) out.push([u + Math.cos(0.7 + (i / 12) * 4.9) * r, v + Math.sin(0.7 + (i / 12) * 4.9) * r])
  for (let i = 0; i <= 8; i++) out.push([u + r * 0.42 + Math.cos(5.1 - (i / 8) * 3.9) * r * 0.72, v + Math.sin(5.1 - (i / 8) * 3.9) * r * 0.72])
  return out
}

export function anchor(q: Kit, col: string): void {
  const hook: Pt[] = Array.from({ length: 9 }, (_, i): Pt => [Math.cos(Math.PI * (1.08 + (i / 8) * 0.84)) * 0.34, -0.06 + Math.sin(Math.PI * (1.08 + (i / 8) * 0.84)) * 0.32])
  for (const [c2, w] of [['#2c2014', 0.045], [col, 0]] as const) {
    q.ln([[0, 0.28], [0, -0.36]], c2, 0.07 + w)
    q.ln([[-0.2, 0.18], [0.2, 0.18]], c2, 0.06 + w)
    q.ln(hook, c2, 0.075 + w)
  }
  for (const s of [-1, 1]) q.shape([[s * 0.42, -0.16], [s * 0.36, 0.06], [s * 0.24, -0.12]], col, 0.5)
  q.ln(Array.from({ length: 10 }, (_, i): Pt => [Math.cos((i / 9) * Math.PI * 2) * 0.075, 0.35 + Math.sin((i / 9) * Math.PI * 2) * 0.075]), col, 0.04)
}

/**
 * A painted board with a trade's picture, hanging from (0, 0.95) down to (0, 0): a plank, a shield, a round or an arched
 * board, whichever this one happens to be. Any words go on a small board under it.
 */
export function hangingSign(q: Kit, name: string, o: { board?: string; gold?: string; text?: string; chains?: boolean }): void {
  const { c } = q
  const roll = c.r()
  const board = o.board ?? pick(['#5a2a22', '#24402e', '#26364e', '#4a3420', '#efe2c0', '#3a2a40'], Math.floor(c.r() * 6))
  const rim = pick(['#c89a3c', '#8a5a30', '#3a3230'], Math.floor(c.r() * 3))
  const gold = o.gold ?? '#e0b448'
  if (o.chains) for (const u of [-0.28, 0.28]) q.ln([[u, 0.8], [u, 1.06]], '#2a2622', 0.022)
  const outline = (w: number): Pt[] => {
    if (roll < 0.3) return Array.from({ length: 18 }, (_, i): Pt => [Math.cos((i * Math.PI) / 9) * w, 0.46 + Math.sin((i * Math.PI) / 9) * w])
    if (roll < 0.55) return [[-w, 0.46 + w], [w, 0.46 + w], [w, 0.4], [w * 0.55, 0.46 - w * 0.75], [0, 0.46 - w * 1.05], [-w * 0.55, 0.46 - w * 0.75], [-w, 0.4]]
    if (roll < 0.8) return [[-w, 0.46 - w], [w, 0.46 - w], [w, 0.46 + w * 0.5], [w * 0.6, 0.46 + w * 0.95], [0, 0.46 + w * 1.05], [-w * 0.6, 0.46 + w * 0.95], [-w, 0.46 + w * 0.5]]
    return [[-w, 0.46 - w * 0.9], [w, 0.46 - w * 0.9], [w, 0.46 + w * 0.9], [-w, 0.46 + w * 0.9]]
  }
  q.shape(outline(0.5), rim, 1)
  q.shape(outline(0.435), board, 0.5)
  tradePicture(q.sub(0, roll >= 0.3 && roll < 0.55 ? 0.5 : 0.46, 0.8), name, gold)
  q.snow(-0.34, 0.34, 0.92, 0.08)
  if (!o.text) return
  const text = o.text.slice(0, 24)
  const w = Math.max(0.5, 0.075 * text.length + 0.12)
  for (const u of [-0.25, 0.25]) q.ln([[u, 0.06], [u, -0.12]], '#2a2622', 0.022)
  q.rect(-w, w, -0.42, -0.1, mix(board, '#6a4a2c', 0.4), 0.9)
  const [x, y] = q.m(0, -0.33)
  const s = Math.min(0.24, (w * 2 * 0.92) / (text.length * 0.5)) * q.k
  raw(c, `<text x="${f(x)}" y="${f(y)}" font-family="Georgia, serif" font-style="italic" font-size="${f(s)}" text-anchor="middle" fill="${q.t('#f4e6c2')}">${esc(text)}</text>`)
}

/** An iron arm out from a wall at (from, v) to (to, v), with a scroll under it. */
export function ironArm(q: Kit, from: number, to: number, v: number): void {
  const s = Math.sign(to - from)
  const len = Math.abs(to - from)
  const iron = '#231e1c'
  q.ln([[from, v], [to, v]], iron, 0.055)
  q.ln([[from, v - 0.42], [from + s * len * 0.3, v - 0.34], [from + s * len * 0.52, v]], iron, 0.03)
  q.ln([[to, v], [to + s * 0.08, v + 0.05], [to + s * 0.05, v + 0.13], [to - s * 0.03, v + 0.09]], iron, 0.03)
}
