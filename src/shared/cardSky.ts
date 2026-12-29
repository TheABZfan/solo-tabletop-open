import { FIERY } from './cardDamage'
import { CARD_H, CARD_W, clamp, f, mix, raw, rng, shade, type Ctx, type Pt } from './cardDraw'
import { blob } from './cardRich'
import type { Item, Setting } from './cardTypes'
import { hashSeed, type CardAir, type CardArt, type CardWeather, type TimeOfDay } from './places'

/**
 * The skies over scene cards (2026-12-24). Three things make a sky: the hour, the weather, and how clean the air is (`air`:
 * a black starry night in the wilds, an orange glow over a city, brown smoke over a foundry). Which of its kinds it is comes
 * from the campaign's day, so two places on one day lie under the same kind of sky, and the next day brings another.
 */

/** What the rest of the picture needs to know of the weather: what lies on the ground, what falls, whether things throw shadows. */
export type Base = 'clear' | 'overcast' | 'rain' | 'fog' | 'snow'
const BASE: Record<CardWeather, Base> = { clear: 'clear', heat: 'clear', wind: 'clear', cloudy: 'overcast', overcast: 'overcast', 'light rain': 'rain', rain: 'rain', 'heavy rain': 'rain', storm: 'rain', fog: 'fog', snow: 'snow' }
export const baseOf = (w: CardWeather | undefined): Base => BASE[w ?? 'clear']

/** How hard it rains, and how far the wind drives the rain sideways (per pixel of fall). */
export const RAIN: Partial<Record<CardWeather, { n: number; slant: number }>> = { 'light rain': { n: 0.4, slant: 0.12 }, rain: { n: 1, slant: 0.22 }, 'heavy rain': { n: 1.9, slant: 0.2 }, storm: { n: 1.6, slant: 0.5 } }

const CLOUDS = ['none', 'heaps', 'towers', 'streaks', 'ripples', 'bands', 'broken', 'sheet', 'torn', 'shelf', 'pouches', 'low'] as const
type Clouds = (typeof CLOUDS)[number]

export interface Sky {
  time: TimeOfDay
  weather: CardWeather
  base: Base
  air: CardAir
  /** Overhead, high, middling and at the horizon. */
  top: string
  high: string
  mid: string
  low: string
  /** The sun's or the moon's colour. */
  sun: string
  clouds: Clouds
  /** How much is laid over the land, and in what colour. */
  dark: number
  darkCol: string
  /** Metres until things fade into the haze. */
  far: number
  /** Where the sun or the moon stands, when it can be seen or gives light. */
  lamp: { x: number; y: number } | null
  /** 0 is a new moon, 0.5 a full one. */
  phase: number
  seed: number
}

type Four = [top: string, high: string, mid: string, low: string]
const HUES: Record<TimeOfDay, Four[]> = {
  dawn: [
    ['#4a5688', '#8a7a9c', '#d6969a', '#f6cc98'],
    ['#5a7aa4', '#a0a4b8', '#e8b8a0', '#fbe0a8'],
    ['#6a7494', '#a09cb0', '#ceb0b4', '#f0d4c0'],
    ['#37487c', '#7a6690', '#d07a80', '#f8b47c']
  ],
  day: [
    ['#4f86bd', '#79a9d0', '#a9cbdf', '#e6e9dc'],
    ['#3a74b4', '#6a9fd0', '#a4cbe4', '#dfeaee'],
    ['#6f9cc2', '#93b8d0', '#bcd3dc', '#efe8d2'],
    ['#4a8fae', '#78b2c4', '#aed2d4', '#eeead0']
  ],
  dusk: [
    ['#33306a', '#6a4a7c', '#b4647a', '#f09a5c'],
    ['#2a3a68', '#5e5a86', '#c2745a', '#f8b458'],
    ['#3a2050', '#7c3058', '#c8483c', '#f48a40'],
    ['#2c3c70', '#5a5a92', '#9a78a0', '#e8b0a0']
  ],
  night: [
    ['#0a1028', '#141f46', '#24346a', '#3c5086'],
    ['#080c1c', '#101a34', '#1c2c50', '#34486c'],
    ['#0c0e2a', '#1c1a4a', '#302c68', '#4a4684'],
    ['#08141e', '#0e2434', '#18394c', '#2c5668']
  ]
}
const SUN: Record<TimeOfDay, string> = { dawn: '#ffe2b0', day: '#fff4d6', dusk: '#ffc27a', night: '#e8eeff' }

/** What the air does to each hour's colours: [colour, how much of it overhead, high, middling, low]. */
type Veil = [col: string, top: number, high: number, mid: number, low: number]
const AIR: Record<CardAir, Record<TimeOfDay, Veil>> = {
  wild: { dawn: ['#3c5490', 0.2, 0.1, 0, 0], day: ['#2c68b0', 0.3, 0.2, 0.08, 0], dusk: ['#242c64', 0.25, 0.12, 0, 0], night: ['#04060f', 0.45, 0.35, 0.25, 0.3] },
  country: { dawn: ['#c0a0a0', 0, 0, 0, 0], day: ['#c0a0a0', 0, 0, 0, 0], dusk: ['#c0a0a0', 0, 0, 0, 0], night: ['#04060f', 0, 0, 0, 0] },
  town: { dawn: ['#c8a890', 0, 0.05, 0.12, 0.2], day: ['#ccb88c', 0.04, 0.1, 0.22, 0.42], dusk: ['#b87a50', 0, 0.05, 0.12, 0.2], night: ['#946440', 0.05, 0.12, 0.28, 0.58] },
  city: { dawn: ['#b8906c', 0.12, 0.2, 0.32, 0.4], day: ['#b49a70', 0.24, 0.36, 0.54, 0.72], dusk: ['#b06840', 0.12, 0.2, 0.3, 0.35], night: ['#b06c34', 0.14, 0.24, 0.42, 0.72] },
  smoky: { dawn: ['#7c5236', 0.5, 0.52, 0.52, 0.45], day: ['#8c7250', 0.58, 0.62, 0.64, 0.6], dusk: ['#7a2e18', 0.5, 0.52, 0.5, 0.35], night: ['#6a2c14', 0.3, 0.42, 0.6, 0.82] },
  dusty: { dawn: ['#c89860', 0.42, 0.5, 0.55, 0.55], day: ['#d4b478', 0.5, 0.6, 0.72, 0.85], dusk: ['#c4743c', 0.4, 0.45, 0.5, 0.45], night: ['#4e4030', 0.3, 0.36, 0.45, 0.6] }
}

/** The cloud colours over each hour: overhead to the horizon, and how much of them. */
const GREY: Partial<Record<CardWeather, Record<TimeOfDay, [Four, number]>>> = (() => {
  const all = (dawn: Four, day: Four, dusk: Four, night: Four, n: number): Record<TimeOfDay, [Four, number]> => ({ dawn: [dawn, n], day: [day, n], dusk: [dusk, n], night: [night, n] })
  return {
    cloudy: all(['#7e7c90', '#a09aa6', '#c4aeb0', '#e8ccb4'], ['#7f98ae', '#a0b4c2', '#c0ccd0', '#e2e0d4'], ['#4a4868', '#6e5e78', '#a06c78', '#dc9468'], ['#10162a', '#182240', '#26345a', '#3e4e74'], 0.55),
    overcast: all(['#77747c', '#969098', '#b0a6a6', '#cabcb2'], ['#868d96', '#9ca2a8', '#b0b4b6', '#c8c8c2'], ['#4c4852', '#645c66', '#806e72', '#a48676'], ['#14171f', '#1e222c', '#2a2f3c', '#3a404e'], 0.85),
    'light rain': all(['#7c7c88', '#9a98a0', '#b8b0b0', '#dcccba'], ['#8296a4', '#9eacb4', '#b8c2c4', '#dcdcd0'], ['#484a5e', '#665e70', '#907078', '#cc9474'], ['#131824', '#1c2230', '#282f40', '#3c4456'], 0.8),
    rain: all(['#65666e', '#80808a', '#9a9698', '#b4aca6'], ['#6e7880', '#868f96', '#9ca4a8', '#b6bab8'], ['#3e3e4a', '#54505c', '#6e6468', '#8e7a72'], ['#10131a', '#181c26', '#222732', '#323844'], 0.9),
    'heavy rain': all(['#4c4e56', '#62646c', '#7c7c80', '#96928e'], ['#525c64', '#687278', '#7e878a', '#989e9c'], ['#2e2f3a', '#403e48', '#565056', '#706260'], ['#0b0d13', '#11141c', '#1a1e26', '#282c36'], 0.94),
    storm: all(['#30333e', '#454852', '#646468', '#b09a80'], ['#363f48', '#4a555c', '#66716f', '#b4b498'], ['#1e1e2c', '#302c3c', '#4e4048', '#a8684a'], ['#07080e', '#0c0f18', '#151a26', '#2a3244'], 0.95),
    fog: all(['#b0a8a8', '#c0b6b2', '#d0c2ba', '#e0cebe'], ['#b4babc', '#c2c6c6', '#ced0ce', '#d8d8d2'], ['#6c6470', '#84747a', '#9e8480', '#b89684'], ['#1c212c', '#262c38', '#323a48', '#404a5a'], 0.94),
    snow: all(['#8e8e9c', '#aaa8b0', '#c4bcc0', '#e2d4ca'], ['#9ca6b0', '#b4bcc2', '#cacfd2', '#e0e0dc'], ['#585870', '#746e80', '#94848c', '#bca294'], ['#1a2030', '#262e40', '#364054', '#4c586c'], 0.88),
    heat: all(['#7a90b0', '#b0a8a4', '#e8c088', '#ffe098'], ['#6e9cc0', '#a4bcc4', '#dcdcc4', '#fbeec4'], ['#54406c', '#a05c5c', '#e07a3c', '#ffb044'], ['#101432', '#222250', '#3c3462', '#605068'], 0.7)
  }
})()

/** The kinds of cloud each weather brings; more of a kind in the list, more often. */
const KINDS: Record<CardWeather, Record<TimeOfDay, Clouds[]>> = (() => {
  const all = (...k: Clouds[]): Record<TimeOfDay, Clouds[]> => ({ dawn: k, day: k, dusk: k, night: k })
  return {
    clear: { dawn: ['bands', 'bands', 'streaks', 'streaks', 'ripples', 'heaps', 'none'], day: ['heaps', 'heaps', 'heaps', 'streaks', 'streaks', 'ripples', 'towers', 'none'], dusk: ['bands', 'bands', 'streaks', 'heaps', 'heaps', 'ripples', 'towers', 'none'], night: ['none', 'none', 'streaks', 'bands', 'heaps'] },
    heat: all('none', 'streaks', 'towers'),
    wind: all('torn'),
    cloudy: { dawn: ['broken', 'ripples', 'bands'], day: ['broken', 'broken', 'ripples', 'towers'], dusk: ['broken', 'ripples', 'bands'], night: ['broken', 'broken', 'ripples'] },
    overcast: all('sheet', 'pouches', 'sheet'),
    'light rain': all('broken', 'low'),
    rain: all('low', 'sheet'),
    'heavy rain': all('low'),
    storm: all('shelf', 'pouches', 'shelf'),
    fog: all('none'),
    snow: all('sheet', 'low', 'pouches')
  }
})()

const ASKED: [RegExp, Clouds][] = [
  [/none|clear/, 'none'],
  [/tower|thunder|anvil/, 'towers'],
  [/streak|wisp|feather|mare/, 'streaks'],
  [/ripple|mackerel|fleece/, 'ripples'],
  [/band|long|layer/, 'bands'],
  [/torn|ragged|wind/, 'torn'],
  [/shelf|storm|wall/, 'shelf'],
  [/pouch|sack|bulg/, 'pouches'],
  [/sheet|grey|solid/, 'sheet'],
  [/low|scud/, 'low'],
  [/broken|patch/, 'broken'],
  [/heap|puff|fluff|round/, 'heaps']
]

/** How clean the air is here, when the GM does not say: by what sort of place it is. */
export function airOf(art: CardArt, set: Setting, items: Item[]): CardAir {
  if (art.air) return art.air
  // Smoke hangs over what burns or has just burnt.
  if (FIERY.has(set.damage)) return 'smoky'
  if (set.view) return set.view.air
  const flavour = art.flavour
  const homes = items.filter((i) => ['building', 'tower'].includes(i.p.part) && !i.fort).reduce((n, i) => n + (i.own >= 0 ? 1 : 0.5), 0)
  if (set.kind === 'street') return set.ruined ? 'country' : flavour === 'country' ? 'country' : flavour === 'city' || art.layout === 'market' ? 'city' : 'town'
  if (flavour === 'city') return 'city'
  if (art.layout && ['forest-clearing', 'pass', 'cave-mouth', 'marsh', 'shore', 'deck', 'camp'].includes(art.layout) && homes < 2) return 'wild'
  return homes >= 3 ? 'town' : 'country'
}

export function skyFor(art: CardArt, set: Setting, items: Item[], seed: number): Sky {
  const time = art.time ?? 'day'
  const weather = art.weather ?? 'clear'
  const base = baseOf(weather)
  const air = airOf(art, set, items)
  // The kind of sky is the day's; without a day it is the card's own.
  const r = rng(art.day !== undefined ? hashSeed(`sky ${art.day} ${time} ${weather}`) : seed ^ hashSeed(`${time} ${weather}`))
  const pick = <T,>(list: T[]): T => list[Math.floor(r() * list.length)]
  let four = [...pick(HUES[time])] as Four
  const own = art.palette?.sky
  if (own) {
    // An everyday sky colour (a blue, a grey) only tints the hour's own; a strange one (green, blood red) rules it.
    const [red, green, blue] = [1, 3, 5].map((i) => parseInt(own.slice(i, i + 2), 16))
    const most = Math.max(red, green, blue)
    const plain = blue === most || most - Math.min(red, green, blue) < most * 0.25
    const theirs: Four = [shade(own, 0.88), own, shade(own, 1.15), shade(own, 1.3)]
    four = four.map((c, i) => mix(c, theirs[i], plain ? 0.3 : 0.8)) as Four
  }
  const grey = GREY[weather]?.[time]
  if (grey) four = four.map((c, i) => mix(c, grey[0][i], grey[1])) as Four
  const veil = AIR[air][time]
  // Under cloud there is less of the air to see by day; by night the clouds take the glow of a city.
  const thin = base === 'clear' ? 1 : time === 'night' ? 0.85 : 0.6
  four = four.map((c, i) => mix(c, veil[0], (veil[i + 1] as number) * thin)) as Four
  const wish = items.find((i) => i.p.part === 'clouds')?.p.style
  const drawn = pick(KINDS[weather][time])
  const clouds = (wish && ASKED.find(([re]) => re.test(wish))?.[1]) || (drawn === 'none' && items.some((i) => i.p.part === 'clouds') ? 'heaps' : drawn)

  const lampItem = items.find((i) => i.p.part === (time === 'night' ? 'moon' : 'sun'))
  const phase = moonOf(lampItem?.p.part === 'moon' ? lampItem.p.style : undefined, art)
  const wander = r()
  const x0 = { dawn: 150 + wander * 130, day: 660 + wander * 190, dusk: 710 + wander * 130, night: 690 + wander * 190 }[time]
  const x = lampItem?.p.side ? { left: 180, centre: 500, right: 820 }[lampItem.p.side] : lampItem?.p.x !== undefined ? lampItem.p.x * 10 : x0
  const y = set.cam.HZ * (time === 'day' ? 0.24 + r() * 0.12 : time === 'night' ? 0.24 + r() * 0.2 : 0.66 + r() * 0.14)
  const dim = air === 'smoky' || air === 'dusty'
  // A new moon is not there at all; the sun and the moon show through broken cloud, thin fog and drizzle, not through more.
  const up = lampItem ? true : time === 'night' && Math.abs(phase - Math.round(phase)) < 0.035 ? false : base === 'clear'
  const sun = lampItem?.p.color ?? (dim && time !== 'night' ? (air === 'smoky' ? '#ff8a4a' : '#fff0c0') : dim ? '#e8b080' : SUN[time])
  const dark =
    time === 'night'
      ? { wild: 0.55, country: 0.5, town: 0.46, city: 0.4, smoky: 0.44, dusty: 0.48 }[air] + (base === 'clear' ? (up ? 0 : 0.05) : base === 'snow' ? -0.04 : 0.08)
      : { dawn: 0.12, day: 0, dusk: 0.3 }[time] + ({ clear: 0, heat: 0, wind: 0.02, cloudy: 0.04, overcast: 0.09, 'light rain': 0.06, rain: 0.11, 'heavy rain': 0.19, storm: 0.26, fog: 0.06, snow: 0.05 }[weather] ?? 0) + (dim ? 0.07 : 0)
  const shadeCol = { dawn: '#2a2040', day: '#14161c', dusk: '#1e1030', night: '#0a1232' }[time]
  const airCol = { wild: shadeCol, country: shadeCol, town: shadeCol, city: '#1c1420', smoky: '#241006', dusty: '#2a1c08' }[air]
  return {
    time, weather, base, air, sun, clouds, phase, seed,
    top: four[0], high: four[1], mid: four[2], low: four[3],
    dark, darkCol: mix(base === 'clear' ? shadeCol : mix(shadeCol, '#14161c', 0.7), airCol, 0.5),
    far: weather === 'fog' ? 14 : { wild: 62, country: 50, town: 44, city: 34, smoky: 24, dusty: 22 }[air] * (weather === 'heavy rain' ? 0.6 : weather === 'heat' ? 0.75 : base === 'snow' || base === 'rain' ? 0.88 : 1),
    lamp: up ? { x, y } : null
  }
}

/** 0 new, 0.25 waxing half, 0.5 full, 0.75 waning half. It goes by the campaign's calendar (`art.moon`), or without one comes round every 29.5 days; the GM can say how it stands. */
function moonOf(style: string | undefined, { day, moon }: CardArt): number {
  const say = (style ?? '').toLowerCase()
  if (/full|big|red|blood/.test(say)) return 0.5
  if (/gibbous/.test(say)) return 0.38
  if (/half|quarter/.test(say)) return 0.25
  if (/waning|old|crescent|new/.test(say)) return /waning|old/.test(say) ? 0.88 : 0.12
  if (moon !== undefined) return moon
  return day === undefined ? 0.12 : ((day + 3.5) % 29.53) / 29.53
}

// ---------------------------------------------------------------- drawing

/** How a cloud takes the light: its foot, its body and its bright side. */
interface Tone {
  under: string
  body: string
  lit: string
}
function toneOf(s: Sky, items: Item[]): Tone {
  const own = items.find((i) => i.p.part === 'clouds')?.p.color
  if (own) return { under: shade(own, 0.72), body: own, lit: shade(own, 1.3) }
  const thick = s.base !== 'clear' && s.weather !== 'cloudy' && s.weather !== 'light rain'
  let t: Tone
  if (s.time === 'day') t = s.weather === 'storm' ? { under: shade(s.mid, 0.78), body: shade(s.mid, 0.96), lit: shade(s.mid, 1.2) } : thick ? { under: shade(s.high, 0.76), body: shade(s.mid, 0.94), lit: shade(s.low, 1.06) } : { under: mix(s.high, '#8a96a8', 0.6), body: mix(s.low, '#f2f5f8', 0.7), lit: '#ffffff' }
  else if (s.time === 'dawn') t = thick ? { under: shade(s.high, 0.82), body: s.mid, lit: mix(s.low, '#ffffff', 0.2) } : { under: mix(s.top, s.high, 0.6), body: mix(s.mid, s.low, 0.4), lit: mix(s.low, '#fff4e0', 0.5) }
  else if (s.time === 'dusk') t = thick ? { under: shade(s.top, 0.9), body: s.high, lit: mix(s.mid, s.low, 0.4) } : { under: mix(s.top, s.high, 0.5), body: mix(s.high, s.mid, 0.6), lit: mix(mix(s.low, '#ffd9a0', 0.35), s.mid, 0.25) }
  else {
    // By night they are dark against the sky in the wilds, and take the glow of the lamps below over a city.
    const glow = { wild: 0, country: 0.08, town: 0.3, city: 0.65, smoky: 0.6, dusty: 0.15 }[s.air]
    const body = mix(mix(s.high, s.mid, 0.6), s.low, glow * 0.5)
    t = { under: mix(shade(s.top, 0.95), s.low, glow), body, lit: mix(body, s.lamp ? '#b4c0e4' : s.low, s.lamp ? 0.3 : 0.35) }
  }
  if (s.weather === 'light rain' && s.time === 'day') t = { under: shade(t.under, 0.84), body: mix(t.body, s.high, 0.45), lit: mix(t.lit, s.low, 0.5) }
  if (s.air === 'smoky' || s.air === 'dusty') t = { under: mix(t.under, s.high, 0.45), body: mix(t.body, s.mid, 0.5), lit: mix(t.lit, s.low, 0.45) }
  else if (s.air === 'city' && s.time !== 'night') t = { ...t, body: mix(t.body, s.mid, 0.25), lit: mix(t.lit, s.low, 0.25) }
  return t
}

/** Where on the card a height in the sky is: 0 at the horizon, 1 at the top. Clouds are small and low far off. */
const skyY = (c: Ctx, e: number): number => (c.cam.HZ + 6) * (1 - e)

/** Patches of soft noise in one colour over a band of sky, thicker or thinner: the grain of a cloud layer. */
function grain(c: Ctx, name: string, y0: number, y1: number, col: string, freq: [number, number], more: [slope: number, off: number], o: number, seed: number, turn = 0): string {
  const n = [1, 3, 5].map((i) => (parseInt(col.slice(i, i + 2), 16) / 255).toFixed(3))
  const id = `${name}${c.id}`
  const h = y1 - y0
  // Colours as they are written, not through the filter's own light.
  return (
    `<filter id="${id}" filterUnits="userSpaceOnUse" x="-300" y="${f(y0 - 60)}" width="${CARD_W + 600}" height="${f(h + 120)}" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="${freq.join(' ')}" numOctaves="4" seed="${seed % 200}"/><feColorMatrix values="0 0 0 0 ${n[0]}  0 0 0 0 ${n[1]}  0 0 0 0 ${n[2]}  ${more[0]} 0 0 0 ${more[1]}"/></filter>` +
    `<linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${y0 <= 0 ? 1 : 0}"/><stop offset="0.35" stop-color="#fff"/><stop offset="0.7" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<mask id="${id}m"><rect x="0" y="${f(y0)}" width="${CARD_W}" height="${f(h)}" fill="url(#${id}f)"/></mask>` +
    `<g mask="url(#${id}m)" opacity="${f(o)}"><rect x="-300" y="${f(y0 - 60)}" width="${CARD_W + 600}" height="${f(h + 120)}" filter="url(#${id})"${turn ? ` transform="rotate(${f(turn)} ${CARD_W / 2} ${f((y0 + y1) / 2)})"` : ''}/></g>`
  )
}

/** A heap of cloud with a flat foot: puffs piled up in a dome, lit from the side of the sun. `tall` 1 is as high as a third of its width. */
function heap(c: Ctx, t: Tone, x: number, y: number, w: number, tall: number, side: number, o: number): void {
  const h = w * 0.3 * tall
  const rows = Math.max(2, Math.round(1.6 + tall * 1.5))
  const puffs: [number, number, number][] = []
  for (let j = 0; j < rows; j++) {
    const v = j / rows
    const half = (w / 2) * (1 - v ** 1.5 * 0.85)
    const n = Math.max(2, Math.round((half * 2) / (w * 0.17)))
    for (let i = 0; i < n; i++) {
      const u = n === 1 ? 0 : (i / (n - 1)) * 2 - 1
      const r = w * (0.1 + c.r() * 0.05) * (1 - Math.abs(u) * 0.35) * (1 - v * 0.2)
      puffs.push([x + u * (half - r * 0.7) + (c.r() - 0.5) * w * 0.05, y - r * 0.55 - v * h * (1 - Math.abs(u) * 0.35) - c.r() * h * 0.1, r])
    }
  }
  const d = (list: typeof puffs, k: number, dx: number, dy: number): string => list.map(([a, b, r]) => blob(c, a + dx * r, b + dy * r, r * k, r * k * 0.88, 10)).join(' ')
  const foot = `M${f(x - w * 0.52)},${f(y)} Q${f(x - w * 0.46)},${f(y - w * 0.075)} ${f(x)},${f(y - w * 0.08)} Q${f(x + w * 0.46)},${f(y - w * 0.075)} ${f(x + w * 0.52)},${f(y)} Q${f(x)},${f(y + w * 0.028)} ${f(x - w * 0.52)},${f(y)} Z`
  // Filled in the middle, so that only its rim is puffs.
  const heart = (k: number, dy: number): string => `M${f(x - w * 0.36 * k)},${f(y - w * 0.05 - dy)} Q${f(x - w * 0.24 * k)},${f(y - h * 0.95 * k - dy)} ${f(x)},${f(y - h * 1.02 * k - dy)} Q${f(x + w * 0.24 * k)},${f(y - h * 0.95 * k - dy)} ${f(x + w * 0.36 * k)},${f(y - w * 0.05 - dy)} Z`
  const mid = mix(t.body, t.under, 0.5)
  // The upper ones and those toward the light are brightest.
  const bright = puffs.filter(([a, b]) => ((a - x) / w) * side * 0.9 + (y - b) / (h + w * 0.1) > 0.5)
  const some = puffs.filter(([a, b], i) => i % 3 === 0 && (y - b) / (h + w * 0.1) > 0.25)
  raw(
    c,
    `<g opacity="${f(o)}" filter="url(#rag${w > 150 ? '' : 's'}${c.id})"><path d="${foot} ${heart(1, 0)} ${d(puffs, 1, 0, 0)}" fill="${t.under}"/><path d="${heart(0.96, w * 0.02)} ${d(puffs, 0.95, 0.06 * side, -0.14)}" fill="${mid}"/><path d="${heart(0.88, w * 0.055)} ${d(puffs, 0.86, 0.12 * side, -0.34)}" fill="${t.body}"/>` +
      `<path d="${d(bright, 0.8, 0.16 * side, -0.42)}" fill="${mix(t.body, t.lit, 0.6)}"/><path d="${d(some, 0.62, -0.2 * side, 0.2)}" fill="${mid}" opacity="0.4"/><path d="${d(bright, 0.58, 0.28 * side, -0.56)}" fill="${t.lit}"/></g>`
  )
}

/** Heaps in rows, small and pale at the horizon, wide overhead. `cover` 1 leaves gaps, 2 hardly any. */
function heaps(c: Ctx, s: Sky, t: Tone, side: number, cover: number, tall: number): void {
  const rows = [0.13, 0.22, 0.34, 0.5, 0.72, 0.95]
  for (const [i, e] of rows.entries()) {
    const w = 60 + e * e * 330 + e * 60
    const n = Math.max(1, Math.round((CARD_W / w) * (0.3 + c.r() * 0.22) * cover))
    if (i > 3 && cover <= 1 && c.r() < 0.45) continue
    const haze = (1 - e) * 0.55
    const own: Tone = { under: mix(t.under, s.low, haze), body: mix(t.body, s.low, haze), lit: mix(t.lit, s.low, haze * 0.8) }
    const off = c.r()
    for (let j = 0; j < n; j++) heap(c, own, ((j + off + (c.r() - 0.5) * 0.7) / n) * (CARD_W + w) - w / 2, skyY(c, e) + (c.r() - 0.5) * 8 * (1 + e), w * (0.65 + c.r() * 0.7), tall * (0.7 + c.r() * 0.6), side, 0.94)
  }
}

/** Great towers of cloud, one or two of them, over a row of small ones. */
function towers(c: Ctx, s: Sky, t: Tone, side: number): void {
  const n = 1 + Math.floor(c.r() * 2)
  const haze = (k: number): Tone => ({ under: mix(t.under, s.low, k), body: mix(t.body, s.low, k), lit: mix(t.lit, s.low, k * 0.7) })
  for (let i = 0; i < 6; i++) heap(c, haze(0.5), c.r() * CARD_W, skyY(c, 0.12), 90 + c.r() * 70, 0.8, side, 0.9)
  const x0 = c.r() < 0.5 ? 0.2 : 0.65
  for (let i = 0; i < n; i++) {
    const x = CARD_W * (x0 + (i ? (x0 < 0.4 ? 0.5 : -0.45) : 0) + (c.r() - 0.5) * 0.12)
    const w = (i ? 190 : 270) * (0.9 + c.r() * 0.3)
    const top = skyY(c, 0.17)
    // The spreading top of the biggest, where the air stops it.
    if (!i && c.r() < 0.6) {
      const y = top - w * 0.5
      raw(c, `<path d="M${f(x - w * 0.95)},${f(y - 6)} Q${f(x - w * 0.3)},${f(y - 34)} ${f(x)},${f(y - 30)} Q${f(x + w * 0.7)},${f(y - 36)} ${f(x + w * 1.15)},${f(y - 12)} Q${f(x + w * 0.5)},${f(y + 8)} ${f(x + w * 0.2)},${f(y + 24)} L${f(x - w * 0.2)},${f(y + 24)} Q${f(x - w * 0.4)},${f(y + 4)} ${f(x - w * 0.95)},${f(y - 6)} Z" fill="${mix(haze(0.2).body, t.lit, 0.3)}" opacity="0.8" filter="url(#rag${c.id})"/>`)
    }
    heap(c, haze(0.2 + i * 0.1), x + w * 0.05, top - w * 0.24, w * 0.62, 2.1, side, 0.96)
    heap(c, haze(0.25 + i * 0.1), x, top, w, 1.5, side, 0.97)
  }
}

/** Ice clouds very high up: bundles of fine strokes, hooked at one end. */
function streaks(c: Ctx, s: Sky, t: Tone, wind: number): void {
  const out: string[][] = [[], [], []]
  for (let b = 0; b < 9; b++) {
    const e = 0.3 + c.r() * 0.7
    const [x, y, l] = [c.r() * (CARD_W + 200) - 100, skyY(c, e), (105 + c.r() * 190) * (0.4 + e * 0.7)]
    const lean = (0.1 + c.r() * 0.14) * (c.r() < 0.8 ? 1 : -0.4)
    for (let i = 0; i < 16; i++) {
      const [dx, dy, k] = [(c.r() - 0.5) * l * 0.5, (c.r() - 0.5) * l * 0.16, 0.5 + c.r() * 0.6]
      const [a, d] = [x + dx, y + dy]
      out[Math.floor(c.r() * 3)].push(`M${f(a)},${f(d)} q${f(wind * l * 0.4 * k)},${f(-l * lean * 0.2)} ${f(wind * l * 0.75 * k)},${f(-l * lean * k)} t${f(wind * l * 0.5 * k)},${f(-l * lean * 0.9 * k)}`)
    }
  }
  raw(c, grain(c, 'cir', 0, skyY(c, 0.18), mix(t.body, t.lit, 0.5), [0.0035, 0.024], [2.2, -1.02], 0.75, s.seed + 31, -7 * wind))
  raw(c, `<g fill="none" stroke-linecap="round" filter="url(#blur1${c.id})">${out.map((d, i) => `<path d="${d.join(' ')}" stroke="${i === 1 ? t.body : t.lit}" stroke-width="${[1.1, 2.4, 4.2][i]}" opacity="${[0.5, 0.32, 0.17][i]}"/>`).join('')}</g>`)
}

/** A fleece of small clouds in rows that run together toward the horizon. */
function ripples(c: Ctx, s: Sky, t: Tone, side: number): void {
  const [under, body, lit]: string[][] = [[], [], []]
  const vx = 200 + c.r() * 600
  const edge = 0.35 + c.r() * 0.5
  const lean = c.r() < 0.5 ? 1 : -1
  for (let i = 0; i < 17; i++) {
    const e = 0.12 + (i / 17) ** 1.5 * 0.94
    const y = skyY(c, e)
    const w = 10 + e * e * 72
    for (let x = -w - (i % 2) * w * 0.5; x < CARD_W + w; x += w * (1.02 + c.r() * 0.3)) {
      // It covers one part of the sky and thins out to the other.
      const u = (x - vx) / CARD_W + (e - 0.5) * 0.5 * lean
      if (c.r() < clamp(Math.abs(u) * 1.7 - edge * 0.62, 0.05, 1)) continue
      const [rx, ry] = [w * (0.3 + c.r() * 0.24), (2.2 + e * e * 12) * (0.7 + c.r() * 0.5)]
      const [px, py] = [x + (c.r() - 0.5) * w * 0.3, y + (c.r() - 0.5) * 7 * e + ((x - vx) / CARD_W) * 26 * lean * e]
      under.push(blob(c, px, py + ry * 0.3, rx, ry, 7))
      body.push(blob(c, px + rx * 0.08 * side, py - ry * 0.05, rx * 0.86, ry * 0.7, 7))
      if (c.r() < 0.6) lit.push(blob(c, px + rx * 0.2 * side, py - ry * 0.25, rx * 0.5, ry * 0.36, 6))
    }
  }
  raw(c, `<g filter="url(#rags${c.id})" opacity="0.86"><path d="${under.join(' ')}" fill="${mix(t.under, s.time === 'night' ? t.body : s.high, s.time === 'night' ? 0.6 : 0.35)}"/><path d="${body.join(' ')}" fill="${t.body}"/><path d="${lit.join(' ')}" fill="${s.time === 'day' ? t.lit : mix(t.lit, t.body, 0.55)}"/></g>`)
}

/** Long flat clouds one above the other, their lower edge lit when the sun is low. */
function bands(c: Ctx, s: Sky, t: Tone): void {
  const low = s.time === 'dawn' || s.time === 'dusk'
  const lampX = s.lamp?.x ?? 500
  for (let i = 0; i < 13; i++) {
    const e = 0.1 + (i / 13) ** 1.25 * 0.82
    const y = skyY(c, e) + (c.r() - 0.5) * 10
    const w = (170 + c.r() * 380) * (0.55 + e)
    const h = (5 + e * 24) * (0.7 + c.r() * 0.6)
    const x = c.r() * (CARD_W + 160) - 80
    const lens = (k: number, dy: number, dx = 0): string => {
      const pts: string[] = []
      const n = 7
      const at = (j: number, sg: number): Pt => [x + dx - (w / 2) * k + (w * k * j) / n, y + dy + sg * h * k * Math.sin((j / n) * Math.PI) * (0.6 + c.r() * 0.5)]
      for (let j = 0; j <= n; j++) pts.push(at(j, -0.55).map(f).join(','))
      for (let j = n; j >= 0; j--) pts.push(at(j, 0.5).map(f).join(','))
      return `M${pts[0]} L${pts.slice(1).join(' L')} Z`
    }
    const near = clamp(1 - Math.abs(x - lampX) / 620, 0, 1) * (1 - e * 0.6)
    const haze = (1 - e) * 0.3
    const edge = low ? mix(t.lit, s.sun, near * 0.6) : t.lit
    raw(c, `<g filter="url(#rag${c.id})" opacity="${f(0.6 + c.r() * 0.3)}"><path d="${lens(1, 0)}" fill="${mix(t.under, s.low, haze)}"/><path d="${lens(0.88, low ? h * 0.18 : -h * 0.18)}" fill="${mix(mix(t.body, t.under, 0.3), s.low, haze)}"/><path d="${lens(0.7, low ? h * 0.42 : -h * 0.36, 10)}" fill="${mix(edge, s.low, haze * 0.5)}" opacity="${f(low ? 0.35 + near * 0.6 : 0.6)}"/></g>`)
  }
}

/** A closed grey ceiling: long rolls, narrower toward the horizon, with a paler seam here and there. */
function sheet(c: Ctx, s: Sky, t: Tone, deep = 1): void {
  const rolls = 9
  for (let i = rolls; i >= 0; i--) {
    const e = 0.1 + (i / rolls) ** 1.4 * 0.98
    const y = skyY(c, e)
    const h = 8 + e * e * 74
    const pts: Pt[] = []
    const [p, q] = [c.r() * 6, 90 + c.r() * 140 + e * 160]
    for (let x = -30; x <= CARD_W + 30; x += 34) pts.push([x, y + Math.sin(x / q + p) * h * 0.26 + Math.sin(x / (q * 0.37) + p * 2) * h * 0.13 + (c.r() - 0.5) * h * 0.16])
    const lower = `${pts.map(([x, yy]) => `${f(x)},${f(yy)}`).join(' L')}`
    const back = [...pts].reverse().map(([x, yy]) => `${f(x)},${f(yy - h * 1.15)}`).join(' L')
    const col = mix(i % 2 ? t.body : mix(t.body, t.under, 0.35 * deep), s.low, (1 - e) * 0.5)
    raw(c, `<g filter="url(#ragb${c.id})" opacity="${f(0.55 + e * 0.2)}"><path d="M${lower} L${back} Z" fill="${col}"/><path d="M${lower}" fill="none" stroke="${mix(t.under, s.low, (1 - e) * 0.6)}" stroke-width="${f(3 + e * 15 * deep)}" opacity="0.6"/><path d="M${pts.map(([x, yy]) => `${f(x)},${f(yy + 3 + e * 10)}`).join(' L')}" fill="none" stroke="${mix(t.lit, s.low, 0.3)}" stroke-width="${f(1.5 + e * 5)}" opacity="0.4"/></g>`)
  }
  raw(c, grain(c, 'she', 0, skyY(c, 0.06), t.under, [0.004, 0.016], [2.4, -1.12], 0.55 * deep, s.seed + 7))
}

/** Clouds the wind has pulled to rags, all one way. */
function torn(c: Ctx, s: Sky, t: Tone, wind: number): void {
  raw(c, grain(c, 'tor', 0, skyY(c, 0.08), t.body, [0.0032, 0.017], [3.2, -1.5], 0.8, s.seed + 13, -5 * wind))
  for (let i = 0; i < 15; i++) {
    const e = 0.12 + c.r() * 0.86
    const [x, y, w] = [c.r() * (CARD_W + 200) - 100, skyY(c, e), (110 + c.r() * 200) * (0.4 + e)]
    const h = w * (0.08 + c.r() * 0.07)
    const wisp = (k: number, dy: number): string => {
      // Blunt where the wind meets it, thin where it trails off.
      const up: Pt[] = []
      const down: Pt[] = []
      for (let j = 0; j <= 8; j++) {
        const u = j / 8
        const fat = Math.sin(Math.min(1, u * 2.6) * Math.PI * 0.5) * (1 - u) ** 0.8 * h * k
        const mid = y + dy - u * w * 0.09
        const px = x - wind * (u - 0.3) * w * k
        up.push([px, mid - fat * (0.7 + c.r() * 0.6)])
        down.push([px, mid + fat * (0.3 + c.r() * 0.4)])
      }
      return `M${[...up, ...down.reverse()].map((p) => p.map(f).join(',')).join(' L')} Z`
    }
    const haze = (1 - e) * 0.45
    raw(c, `<g filter="url(#ragw${c.id})" opacity="${f(0.7 + c.r() * 0.25)}"><path d="${wisp(1, 0)}" fill="${mix(t.under, s.low, haze)}"/><path d="${wisp(0.86, -h * 0.2)}" fill="${mix(t.body, s.low, haze)}"/><path d="${wisp(0.6, -h * 0.36)}" fill="${mix(t.lit, s.low, haze)}"/></g>`)
  }
}

/** Rain or snow falling from a cloud far off. */
function curtains(c: Ctx, n: number, col: string, lean: number): void {
  for (let i = 0; i < n; i++) {
    const [x, w] = [c.r() * CARD_W, 90 + c.r() * 200]
    const [y0, y1] = [skyY(c, 0.32 + c.r() * 0.2), skyY(c, 0)]
    const dx = (y1 - y0) * lean
    raw(c, `<path d="M${f(x)},${f(y0)} L${f(x + w)},${f(y0)} L${f(x + w * 0.9 - dx)},${f(y1)} L${f(x + w * 0.1 - dx)},${f(y1)} Z" fill="${col}" opacity="${f(0.2 + c.r() * 0.22)}" filter="url(#blur6${c.id})"/>`)
  }
}

/** A front of dark cloud coming on: its long rolled edge, layer on layer, bright beneath and black above. */
function shelf(c: Ctx, s: Sky, t: Tone): void {
  raw(c, grain(c, 'shg', 0, skyY(c, 0.3), t.lit, [0.006, 0.014], [2.2, -1.1], 0.35, s.seed + 3))
  const tilt = (c.r() - 0.5) * 60
  const side = c.r() < 0.5 ? 1 : -1
  const bend = 26 + c.r() * 26
  const edgeAt = (x: number, e: number): number => skyY(c, e) + ((x - 500) / 500) * tilt + ((x / CARD_W - (side > 0 ? 0.1 : 0.9)) * 1.4) ** 2 * bend
  curtains(c, 4, mix(t.under, s.low, 0.35), 0.22)
  const layers: [e: number, h: number, col: string][] = [
    [0.86, 190, mix(t.under, '#000000', 0.12)],
    [0.62, 62, t.under],
    [0.5, 44, mix(t.under, t.body, 0.5)],
    [0.41, 32, mix(t.body, t.lit, 0.25)],
    [0.34, 20, mix(t.under, t.body, 0.25)]
  ]
  for (const [i, [e, h, col]] of layers.entries()) {
    const pts: Pt[] = []
    const q = 60 + c.r() * 60
    for (let x = -30; x <= CARD_W + 30; x += 22) pts.push([x, edgeAt(x, e) + Math.sin(x / q + i * 2) * h * 0.13 + (c.r() - 0.5) * h * 0.2])
    const top = [...pts].reverse().map(([x, y]) => `${f(x)},${f(y - h)}`).join(' L')
    const low = pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' L')
    raw(c, `<g filter="url(#rag${c.id})" opacity="0.92"><path d="M${low} L${top} Z" fill="${col}"/><path d="M${low}" fill="none" stroke="${mix(t.under, '#000000', 0.25)}" stroke-width="${f(3 + h * 0.08)}" opacity="0.45"/><path d="M${pts.map(([x, y]) => `${f(x)},${f(y - h * 0.62)}`).join(' L')}" fill="none" stroke="${t.lit}" stroke-width="${f(2 + h * 0.05)}" opacity="0.3"/></g>`)
  }
  raw(c, grain(c, 'shh', 0, skyY(c, 0.42), mix(t.under, '#000000', 0.3), [0.007, 0.02], [2.6, -1.2], 0.6, s.seed + 5, side * 3))
}

/** A ceiling that hangs down in rows of round sacks. */
function pouches(c: Ctx, s: Sky, t: Tone, side: number): void {
  sheet(c, s, t, 0.7)
  const [under, body, lit]: string[][] = [[], [], []]
  for (let i = 0; i < 9; i++) {
    const e = 0.98 - (i / 9) ** 0.8 * 0.72
    const w = 14 + e * e * 74
    for (let x = -w + (i % 2) * w * 0.5; x < CARD_W + w; x += w * (0.86 + c.r() * 0.22)) {
      if (c.r() < 0.16) continue
      const big = 0.7 + c.r() * 0.75
      const [rx, ry, y] = [w * 0.46 * big, w * 0.27 * big, skyY(c, e) + (c.r() - 0.5) * w * 0.24 + Math.sin(x / 170 + i) * 7]
      under.push(blob(c, x, y, rx, ry, 9))
      body.push(blob(c, x + rx * 0.14 * side, y - ry * 0.16, rx * 0.8, ry * 0.76, 9))
      lit.push(blob(c, x + rx * 0.32 * side, y + ry * 0.05, rx * 0.42, ry * 0.42, 8))
    }
  }
  const low = s.time === 'dusk' || s.time === 'dawn'
  raw(c, `<g filter="url(#${s.weather === 'storm' ? 'blur1' : 'ragb'}${c.id})" opacity="${s.weather === 'storm' ? 0.55 : 0.5}"><path d="${under.join(' ')}" fill="${t.under}"/><path d="${body.join(' ')}" fill="${mix(t.under, t.body, 0.7)}"/><path d="${lit.join(' ')}" fill="${low ? mix(t.lit, s.low, 0.5) : t.lit}" opacity="${low ? 0.6 : 0.35}"/></g>`)
}

/** Rain cloud: a dull ceiling with dark rags driving under it, and rain falling far off. */
function lowClouds(c: Ctx, s: Sky, t: Tone, wind: number): void {
  sheet(c, s, t, 0.55)
  const wet = s.base === 'rain'
  curtains(c, wet ? (s.weather === 'heavy rain' ? 7 : 4) : 3, wet ? mix(t.under, s.low, 0.3) : mix(t.lit, s.low, 0.5), wet ? 0.18 : 0.08)
  for (let i = 0; i < 12; i++) {
    const e = 0.2 + c.r() * 0.75
    const [x, y, w] = [c.r() * CARD_W, skyY(c, e), (170 + c.r() * 260) * (0.4 + e * 0.8)]
    const d = Array.from({ length: 6 }, (_, j) => blob(c, x + (j / 5 - 0.5) * w, y - Math.sin((j / 5) * Math.PI) * w * 0.05 * wind, w * (0.1 + c.r() * 0.07), w * (0.035 + c.r() * 0.035), 8)).join(' ')
    raw(c, `<path d="${d}" fill="${mix(t.under, s.low, (1 - e) * 0.4)}" opacity="${f(0.5 + c.r() * 0.35)}" filter="url(#ragb${c.id})"/>`)
  }
}

/** Many dots in one go, by size and brightness. */
function dots(list: [number, number][], col: string, size: number, o: number): string {
  return list.length ? `<path d="${list.map(([x, y]) => `M${f(x)},${f(y)}h0`).join('')}" stroke="${col}" stroke-width="${size}" stroke-linecap="round" opacity="${o}"/>` : ''
}

function stars(c: Ctx, s: Sky, items: Item[]): void {
  const asked = items.find((i) => i.p.part === 'stars')
  const say = (asked?.p.style ?? '').toLowerCase()
  const twilight = s.time !== 'night'
  if (!asked && (s.base !== 'clear' || (twilight && (s.air !== 'wild' || s.weather !== 'clear' || s.time === 'day')))) return
  const n = Math.max(asked ? 160 : 0, twilight ? 46 : { wild: 900, country: 420, town: 150, city: 34, smoky: 8, dusty: 60 }[s.air] * (s.lamp && Math.abs(s.phase - 0.5) < 0.15 ? 0.55 : 1))
  const H = c.cam.HZ
  // The haze near the ground swallows them: more of it, the dirtier the air.
  const clean = twilight ? 0.35 : { wild: 0.97, country: 0.88, town: 0.72, city: 0.5, smoky: 0.4, dusty: 0.6 }[s.air]
  const spot = (): [number, number] => [c.r() * CARD_W, c.r() ** 1.12 * H * clean]
  const far = (p: [number, number]): boolean => !s.lamp || Math.hypot(p[0] - s.lamp.x, p[1] - s.lamp.y) > 34 + c.r() * 40
  const some = (k: number): [number, number][] => Array.from({ length: Math.round(n * k) }, spot).filter(far)
  const milky = !twilight && (/milky|river|road/.test(say) || s.air === 'wild' || (s.air === 'country' && !s.lamp))
  let out = ''
  if (milky) {
    const [x0, x1] = c.r() < 0.5 ? [CARD_W * (0.05 + c.r() * 0.2), CARD_W * (0.6 + c.r() * 0.3)] : [CARD_W * (0.95 - c.r() * 0.2), CARD_W * (0.4 - c.r() * 0.3)]
    const len = Math.hypot(x1 - x0, H + 40)
    const [nx, ny] = [(H + 40) / len, (x1 - x0) / len]
    const along = (u: number, v: number): [number, number] => [x0 + (x1 - x0) * u + nx * v, H + 10 - (H + 40) * u + ny * v]
    // Dust and light in uneven patches, with a dark rift down the middle.
    const strip = (half: number, col: string, o: number): string => {
      const pts = [...Array.from({ length: 12 }, (_, i) => along(i / 11, half * (0.7 + c.r() * 0.6))), ...Array.from({ length: 12 }, (_, i) => along(1 - i / 11, -half * (0.7 + c.r() * 0.6)))]
      return `<path d="M${pts.map((p) => p.map(f).join(',')).join(' L')} Z" fill="${col}" opacity="${o}"/>`
    }
    const k = s.air === 'wild' ? 1 : 0.6
    out += `<g filter="url(#milk${c.id})">${strip(74, '#5868a8', 0.2 * k)}${strip(44, '#8a94cc', 0.24 * k)}${strip(20, '#d0c8dc', 0.26 * k)}</g><g filter="url(#rag${c.id})">${strip(6, s.top, 0.42 * k)}</g>`
    const near = (wide: number): [number, number] => along(c.r(), (c.r() + c.r() + c.r() - 1.5) * wide)
    out += dots(Array.from({ length: Math.round(620 * k) }, () => near(74)).filter((p) => p[1] > 0 && p[1] < H * 0.93), '#dfe4ff', 0.8, 0.6)
    out += dots(Array.from({ length: Math.round(150 * k) }, () => near(60)).filter((p) => p[1] > 0 && p[1] < H * 0.93), '#ffffff', 1.3, 0.75)
  }
  out += dots(some(0.55), '#c8d4ff', 0.9, 0.55) + dots(some(0.28), '#ffffff', 1.4, 0.75) + dots(some(0.09), '#ffe8c8', 1.7, 0.9) + dots(some(0.05), '#cfe0ff', 2.3, 0.95)
  // A few bright ones with a small cross of light.
  const big = some(Math.min(0.03, 9 / Math.max(1, n)))
  out += big.map(([x, y]) => `<path d="M${f(x - 5)},${f(y)} L${f(x)},${f(y - 0.8)} L${f(x + 5)},${f(y)} L${f(x)},${f(y + 0.8)} Z M${f(x)},${f(y - 5)} L${f(x + 0.8)},${f(y)} L${f(x)},${f(y + 5)} L${f(x - 0.8)},${f(y)} Z" fill="#fff" opacity="0.85"/>`).join('')
  raw(c, `<g fill="none">${out}</g>`)
  if (/fall|shoot|shower/.test(say) || (!asked && !twilight && s.air === 'wild' && c.r() < 0.16)) {
    for (let i = 0; i < (/shower/.test(say) ? 9 : 1); i++) {
      const [x, y, l] = [120 + c.r() * 700, 15 + c.r() * H * 0.4, 60 + c.r() * 70]
      raw(c, `<path d="M${f(x)},${f(y)} l${f(-l)},${f(-l * 0.42)} l${f(l * 1.0)},${f(l * 0.4)} Z" fill="#eef4ff" opacity="0.8"/><circle cx="${f(x)}" cy="${f(y)}" r="1.7" fill="#fff"/>`)
    }
  }
  if (/comet|omen/.test(say)) {
    const [x, y] = [asked?.p.side === 'left' ? 230 : asked?.p.side === 'right' ? 770 : 420, H * 0.4]
    const tail = (w: number, col: string, o: number): string => `<path d="M${f(x)},${f(y + 2)} Q${f(x + 80)},${f(y - 34 - w)} ${f(x + 210)},${f(y - 78 - w)} L${f(x + 224)},${f(y - 58 + w * 0.6)} Q${f(x + 90)},${f(y - 18)} ${f(x)},${f(y + 2)} Z" fill="${col}" opacity="${o}"/>`
    const col = asked?.p.color ?? '#cfe0ff'
    raw(c, `<g filter="url(#blur6${c.id})">${tail(16, col, 0.35)}${tail(2, col, 0.5)}</g><g filter="url(#blur1${c.id})">${tail(-9, '#ffffff', 0.55)}<circle cx="${x}" cy="${f(y)}" r="5.5" fill="#fff"/></g>`)
  }
  if (/aurora|north|curtain|light/.test(say)) aurora(c, asked?.p.color)
}

/** Curtains of light in the far north. */
function aurora(c: Ctx, own?: string): void {
  const H = c.cam.HZ
  for (const [i, col] of (own ? [own, shade(own, 1.2), own] : ['#3ad89a', '#6af0b0', '#8a6ae0']).entries()) {
    const [p, y0] = [c.r() * 6, H * (0.62 - i * 0.12)]
    const foot = (x: number): number => y0 + Math.sin(x / 130 + p) * 24 + Math.sin(x / 47 + p * 2) * 9
    let rays = ''
    for (let x = 60 * c.r(); x < CARD_W; x += 5 + c.r() * 6) {
      const h = (60 + 70 * Math.abs(Math.sin(x / 90 + p * 3))) * (0.6 + c.r() * 0.6)
      rays += `<path d="M${f(x)},${f(foot(x))} l${f(2 + i)},${f(-h)}" stroke="url(#aur${i}${c.id})" stroke-width="${f(5 + c.r() * 5)}" opacity="${f(0.25 + c.r() * 0.4)}"/>`
    }
    raw(c, `<linearGradient id="aur${i}${c.id}" gradientUnits="userSpaceOnUse" x1="0" y1="${f(y0 + 25)}" x2="0" y2="${f(y0 - 110)}"><stop offset="0" stop-color="${col}" stop-opacity="0.95"/><stop offset="0.35" stop-color="${col}" stop-opacity="0.5"/><stop offset="1" stop-color="${i === 2 ? col : '#8a5ad0'}" stop-opacity="0"/></linearGradient><g filter="url(#blur1${c.id})" style="mix-blend-mode:screen">${rays}</g>`)
  }
}

function moon(c: Ctx, s: Sky, items: Item[]): void {
  if (!s.lamp) return
  const { x, y } = s.lamp
  const it = items.find((i) => i.p.part === 'moon')
  const say = (it?.p.style ?? '').toLowerCase()
  const red = /red|blood/.test(say)
  const R = /big|huge/.test(say) ? 40 : 21
  const col = it?.p.color ?? (red ? '#c8543a' : s.air === 'smoky' ? '#e0a070' : s.air === 'city' ? '#f2e4c8' : '#eef2ff')
  // How much of the disc is lit, and which side of it.
  const lit = (1 - Math.cos(s.phase * 2 * Math.PI)) / 2
  const right = s.phase < 0.5
  const glow = 0.25 + lit * 0.5
  raw(c, `<circle cx="${f(x)}" cy="${f(y)}" r="${f(R * 5.2)}" fill="url(#halo${c.id})" opacity="${f(glow)}"/>`)
  // The dark part shows faintly against the stars.
  raw(c, `<circle cx="${f(x)}" cy="${f(y)}" r="${R}" fill="${mix(s.high, col, 0.13)}" opacity="${lit > 0.7 ? 1 : 0.45}"/>`)
  const w = Math.abs(1 - 2 * lit) * R
  // Its lit half, and the edge of the shadow as a flattened circle.
  const [sweep, inner] = right ? [1, lit > 0.5 ? 1 : 0] : [0, lit > 0.5 ? 0 : 1]
  const d = `M${f(x)},${f(y - R)} A${R},${R} 0 0 ${sweep} ${f(x)},${f(y + R)} A${f(Math.max(0.1, w))},${R} 0 0 ${inner} ${f(x)},${f(y - R)} Z`
  const seas: [number, number, number][] = [[-0.3, -0.32, 0.27], [0.12, -0.42, 0.17], [0.34, -0.12, 0.2], [-0.42, 0.12, 0.22], [0.08, 0.1, 0.13], [-0.12, 0.48, 0.12]]
  raw(c, `<clipPath id="moon${c.id}"><path d="${d}"/></clipPath><path d="${d}" fill="${col}"/><g clip-path="url(#moon${c.id})" fill="${mix(col, red ? '#5a1a14' : '#8a94b4', 0.5)}" opacity="0.5">${seas.map(([u, v, r]) => `<path d="${blob(c, x + u * R, y + v * R, r * R, r * R * 0.85, 8)}"/>`).join('')}</g>`)
  if (s.weather === 'clear' && s.clouds === 'streaks' && lit > 0.4) raw(c, `<circle cx="${f(x)}" cy="${f(y)}" r="${f(R * 3.6)}" fill="none" stroke="${col}" stroke-width="2.4" opacity="0.2" filter="url(#blur1${c.id})"/>`)
}

function sun(c: Ctx, s: Sky, items: Item[]): void {
  if (!s.lamp) return
  const { x, y } = s.lamp
  const it = items.find((i) => i.p.part === 'sun')
  const day = s.time === 'day'
  const R = s.weather === 'heat' ? 30 : day ? 23 : 32
  if (/eclipse|black/.test(it?.p.style ?? '')) {
    const ring = Array.from({ length: 26 }, (_, i) => {
      const [a, l] = [(i / 26) * 6.283 + c.r() * 0.15, 38 + c.r() * 44]
      return `M${f(x + Math.cos(a - 0.09) * 27)},${f(y + Math.sin(a - 0.09) * 27)} L${f(x + Math.cos(a) * l)},${f(y + Math.sin(a) * l)} L${f(x + Math.cos(a + 0.09) * 27)},${f(y + Math.sin(a + 0.09) * 27)} Z`
    }).join(' ')
    raw(c, `<circle cx="${f(x)}" cy="${f(y)}" r="150" fill="url(#halo${c.id})" opacity="0.7"/><path d="${ring}" fill="#fff6e0" opacity="0.6" filter="url(#blur1${c.id})"/><circle cx="${f(x)}" cy="${f(y)}" r="28.5" fill="#fff4d8"/><circle cx="${f(x)}" cy="${f(y)}" r="27" fill="#0c0c16"/>`)
    return
  }
  const dim = s.air === 'smoky' || s.air === 'dusty' || s.base === 'fog'
  raw(c, `<circle cx="${f(x)}" cy="${f(y)}" r="${dim ? 95 : day ? (s.weather === 'heat' ? 260 : 170) : 290}" fill="url(#halo${c.id})" opacity="${dim ? 0.4 : day ? 0.6 : 0.85}"/>`)
  if (s.weather === 'heat') raw(c, `<circle cx="${f(x)}" cy="${f(y)}" r="92" fill="url(#halo${c.id})" opacity="0.9"/>`)
  raw(c, `<circle cx="${f(x)}" cy="${f(y)}" r="${R}" fill="${s.sun}" opacity="${dim ? 0.85 : 0.97}"/>`)
  if (!dim) raw(c, `<circle cx="${f(x)}" cy="${f(y)}" r="${f(R * 0.72)}" fill="${mix(s.sun, '#ffffff', 0.6)}" opacity="0.7"/>`)
}

/** Shafts of light fanning out from the sun, past the clouds. */
function shafts(c: Ctx, s: Sky, o: number, from?: { x: number; y: number }): void {
  const at = from ?? s.lamp
  if (!at) return
  const down = s.time === 'day' || !!from
  const d: string[] = []
  for (let i = 0; i < 9; i++) {
    const a = down ? Math.PI * (0.2 + (i / 9) * 0.62 + c.r() * 0.03) : Math.PI * (1.08 + (i / 9) * 0.86 + c.r() * 0.04)
    const [w, l] = [0.018 + c.r() * 0.03, down ? 420 : 520]
    d.push(`M${f(at.x)},${f(at.y)} L${f(at.x + Math.cos(a - w) * l)},${f(at.y + Math.sin(a - w) * l)} L${f(at.x + Math.cos(a + w) * l)},${f(at.y + Math.sin(a + w) * l)} Z`)
  }
  raw(c, `<radialGradient id="ray${c.id}" gradientUnits="userSpaceOnUse" cx="${f(at.x)}" cy="${f(at.y)}" r="${down ? 330 : 470}"><stop offset="0" stop-color="${s.sun}" stop-opacity="0.7"/><stop offset="1" stop-color="${s.sun}" stop-opacity="0"/></radialGradient><path d="${d.join(' ')}" fill="url(#ray${c.id})" opacity="${f(o)}" filter="url(#blur6${c.id})" style="mix-blend-mode:screen"/>`)
}

/** Smoke of many chimneys or great fires beyond the horizon, all leaning one way and spreading into a layer. */
function plumes(c: Ctx, s: Sky, wind: number): void {
  const n = { wild: 0, country: 0, town: 2, city: 5, smoky: 5, dusty: 0 }[s.air]
  if (!n || s.base === 'rain' || s.base === 'fog') return
  const heavy = s.air === 'smoky'
  const night = s.time === 'night'
  const col = heavy ? mix(s.mid, '#1c1410', night ? 0.45 : 0.6) : mix(s.mid, night ? '#1c1a24' : '#6a6058', 0.35)
  const H = c.cam.HZ
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.2 + c.r() * 0.6) / n) * CARD_W
    const tall = H * (heavy ? 0.5 + c.r() * 0.35 : 0.2 + c.r() * 0.2)
    // It climbs, leans over with the wind, and thins out as it spreads.
    const count = heavy ? 36 : 18
    const puffs = Array.from({ length: count }, (_, j) => {
      const u = j / (count - 1)
      const r = (heavy ? 8 : 3) + u * (heavy ? 46 : 17)
      return blob(c, x + wind * u ** 1.7 * (heavy ? 300 : 190) + (c.r() - 0.5) * r * 1.3, H + 8 - u ** 0.7 * tall + (c.r() - 0.5) * r * 1.1, r * (0.9 + c.r() * 0.5), r * (0.6 + c.r() * 0.4), 8)
    })
    const third = Math.ceil(count / 3)
    for (let j = 0; j < 3; j++) raw(c, `<path d="${puffs.slice(Math.max(0, j * third - 2), (j + 1) * third).join(' ')}" fill="${mix(col, s.mid, j * 0.18)}" opacity="${f((heavy ? 0.5 : 0.28) - j * (heavy ? 0.12 : 0.07))}" filter="url(#ragb${c.id})"/>`)
    if (heavy) raw(c, `<ellipse cx="${f(x)}" cy="${f(H)}" rx="70" ry="42" fill="url(#ember${c.id})" opacity="${night ? 0.95 : s.time === 'day' ? 0.35 : 0.7}"/>`)
  }
  // The layer they feed.
  raw(c, `<linearGradient id="smog${c.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity="0"/><stop offset="0.6" stop-color="${col}" stop-opacity="${heavy ? 0.5 : s.air === 'city' ? 0.3 : 0.12}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient><rect x="0" y="${f(H * 0.35)}" width="${CARD_W}" height="${f(H * 0.6)}" fill="url(#smog${c.id})"/>`)
}

/** The light a town throws on the sky by night. */
function townGlow(c: Ctx, s: Sky): void {
  if (s.time !== 'night') return
  const o = { wild: 0, country: 0, town: 0.32, city: 0.62, smoky: 0.5, dusty: 0 }[s.air]
  if (!o) return
  const x = 330 + c.r() * 340
  raw(c, `<radialGradient id="town${c.id}"><stop offset="0" stop-color="#ffb060" stop-opacity="0.85"/><stop offset="0.5" stop-color="#d88040" stop-opacity="0.35"/><stop offset="1" stop-color="#b06030" stop-opacity="0"/></radialGradient><ellipse cx="${f(x)}" cy="${f(c.cam.HZ + 10)}" rx="${s.air === 'town' ? 430 : 640}" ry="${f(c.cam.HZ * (s.air === 'town' ? 0.5 : 0.86))}" fill="url(#town${c.id})" opacity="${o}"/>`)
}

/** Open water takes a good part of its colour from the sky. */
export function waterCol(c: Ctx): string {
  const s = c.sky
  return mix(s.base === 'snow' ? '#7a8ea0' : '#5a7a90', shade(mix(s.mid, s.low, 0.3), 0.74), { dawn: 0.6, day: 0.45, dusk: 0.7, night: 0.15 }[s.time])
}

/** The sun or the moon on open water: short glints below it, wider toward us. */
export function glints(c: Ctx, y0: number, y1: number): void {
  const s = c.sky
  if (!s.lamp || y1 < y0) return
  const strong = s.time === 'day' ? 0.5 : s.time === 'night' ? 0.25 + (1 - Math.cos(s.phase * 2 * Math.PI)) * 0.2 : 0.7
  for (let i = 0; i < 44; i++) {
    const t = (i + c.r()) / 44
    const w = (4 + t * 26) * (0.5 + c.r())
    const x = s.lamp.x + (c.r() - 0.5) * (20 + t * 70)
    const y = y0 + (y1 - y0) * t ** 1.3
    raw(c, `<path d="M${f(x - w / 2)},${f(y)} h${f(w)}" stroke="${s.sun}" stroke-width="${f(0.9 + t * 1.5)}" stroke-linecap="round" opacity="${f(strong * (0.4 + c.r() * 0.6))}"/>`)
  }
}

/** A few birds far off, going one way. */
function birds(c: Ctx, s: Sky, gulls: boolean): void {
  if (s.time === 'night' || !['clear', 'cloudy', 'overcast', 'wind'].includes(s.weather) || s.air === 'smoky') return
  if (c.r() > (gulls ? 0.8 : 0.42)) return
  const [x0, y0, n] = [150 + c.r() * 650, c.cam.HZ * (0.25 + c.r() * 0.35), gulls ? 4 + c.r() * 4 : 5 + c.r() * 6]
  const way = c.r() < 0.5 ? 1 : -1
  let d = ''
  for (let i = 0; i < n; i++) {
    // Gulls wheel about; others keep to a wedge.
    const [x, y] = gulls ? [x0 + (c.r() - 0.5) * 260, y0 + (c.r() - 0.5) * 70] : [x0 - way * Math.ceil(i / 2) * 13 + (c.r() - 0.5) * 4, y0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 5.5 + (c.r() - 0.5) * 3]
    const w = (gulls ? 6 : 4.5) + c.r() * 2
    const up = w * (0.25 + c.r() * 0.4)
    d += `M${f(x - w)},${f(y - up)} Q${f(x - w * 0.4)},${f(y - up * 1.2)} ${f(x)},${f(y)} Q${f(x + w * 0.4)},${f(y - up * 1.2)} ${f(x + w)},${f(y - up)} `
  }
  raw(c, `<path d="${d}" fill="none" stroke="${gulls && s.time === 'day' ? '#f4f6f8' : mix(s.top, '#1a1a24', 0.6)}" stroke-width="1.4" stroke-linecap="round" opacity="0.8"/>`)
}

function rainbow(c: Ctx, s: Sky, o: number): void {
  // Opposite the sun.
  const x = (s.lamp?.x ?? (s.time === 'dawn' ? 200 : 780)) > 500 ? 280 : 720
  const [y, R] = [c.cam.HZ + 60, 235]
  raw(c, `<g fill="none" stroke-width="5" opacity="${o}" filter="url(#blur1${c.id})">${['#d85a5a', '#e89a4a', '#ece070', '#7ac87a', '#5a9ad8', '#7a6ac0'].map((col, i) => `<circle cx="${x}" cy="${f(y)}" r="${R - i * 4.4}" stroke="${col}"/>`).join('')}</g>`)
}

/** A stroke of lightning from the cloud to behind the land: its line, jagged and branched. */
export function boltPath(r: () => number, x: number, y0: number, y1: number): string {
  const go = (x: number, y: number, to: number, lean: number, branch: boolean): string => {
    let d = `M${f(x)},${f(y)}`
    while (y < to) {
      const step = 9 + r() * 17
      x += (r() - 0.5) * 26 + lean * step
      y += step
      d += ` L${f(x)},${f(Math.min(y, to))}`
      if (branch && r() < 0.24 && y < to - 40) d += ` ${go(x, y, y + 28 + r() * 45, (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), false)} M${f(x)},${f(y)}`
    }
    return d
  }
  return go(x, y0, y1, 0, true)
}

const defs = (c: Ctx, s: Sky): string => {
  const rag = (name: string, freq: string, scale: number, soft: number): string =>
    `<filter id="${name}${c.id}" x="-20%" y="-40%" width="140%" height="180%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" seed="${s.seed % 97}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="${soft}"/></filter>`
  return (
    `<defs><linearGradient id="sky${c.id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${f(c.cam.HZ + 6)}"><stop offset="0" stop-color="${s.top}"/><stop offset="0.38" stop-color="${s.high}"/><stop offset="0.72" stop-color="${s.mid}"/><stop offset="1" stop-color="${s.low}"/></linearGradient>` +
    `<radialGradient id="ember${c.id}"><stop offset="0" stop-color="#ff9c38" stop-opacity="0.9"/><stop offset="1" stop-color="#e04a10" stop-opacity="0"/></radialGradient>` +
    rag('rag', '0.028 0.04', 16, 0.9) + rag('rags', '0.05 0.07', 7, 0.6) + rag('ragb', '0.014 0.03', 34, 4) + rag('ragw', '0.012 0.05', 26, 1.4) +
    `<filter id="milk${c.id}" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="4" seed="${s.seed % 89}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="70"/><feGaussianBlur stdDeviation="9"/></filter></defs>`
  )
}

/** The whole sky, down to the horizon. */
export function drawSky(c: Ctx, s: Sky, items: Item[], set: Setting): void {
  raw(c, defs(c, s) + `<rect x="0" y="0" width="${CARD_W}" height="${CARD_H}" fill="url(#sky${c.id})"/>`)
  const t = toneOf(s, items)
  const wind = c.r() < 0.5 ? 1 : -1
  const side = (s.lamp?.x ?? 800) > 500 ? 1 : -1
  townGlow(c, s)
  stars(c, s, items)
  // The sun of a day, and the moon, are far behind the clouds; so are the shafts of a low sun.
  if (s.time === 'night') moon(c, s, items)
  else {
    sun(c, s, items)
    if (s.base === 'clear' && s.time !== 'day' && s.air !== 'smoky' && s.air !== 'dusty' && ['bands', 'heaps', 'towers', 'torn'].includes(s.clouds)) shafts(c, s, 0.42)
  }
  const bow = s.weather === 'light rain' && s.time !== 'night' && (items.some((i) => i.p.part === 'sun') || c.r() < 0.4)
  if (bow) rainbow(c, s, 0.35)
  switch (s.clouds) {
    case 'heaps':
      heaps(c, s, t, side, s.time === 'night' ? 0.6 : 0.85 + c.r() * 0.35, 1)
      break
    case 'broken':
      raw(c, grain(c, 'bro', 0, skyY(c, 0.1), t.body, [0.004, 0.013], [2.4, -1.1], 0.7, s.seed + 17))
      heaps(c, s, { ...t, lit: mix(t.lit, t.body, 0.3) }, side, 2.1, 0.75)
      break
    case 'towers':
      towers(c, s, t, side)
      break
    case 'streaks':
      streaks(c, s, t, wind)
      break
    case 'ripples':
      ripples(c, s, t, side)
      break
    case 'bands':
      bands(c, s, t)
      break
    case 'sheet':
      sheet(c, s, t)
      break
    case 'torn':
      torn(c, s, t, wind)
      break
    case 'shelf':
      shelf(c, s, t)
      break
    case 'pouches':
      pouches(c, s, t, side)
      if (s.base === 'rain') curtains(c, 4, mix(t.under, s.low, 0.35), 0.22)
      break
    case 'low':
      lowClouds(c, s, t, wind)
      break
  }
  // It shines faintly before the clouds too.
  if (bow) rainbow(c, s, 0.2)
  // Light falling through a gap in a day's clouds.
  if (s.weather === 'cloudy' && s.time === 'day' && c.r() < 0.55) shafts(c, s, 0.4, { x: 250 + c.r() * 500, y: skyY(c, 0.8) })
  if (s.weather === 'fog') raw(c, grain(c, 'fog', c.cam.HZ * 0.2, c.cam.HZ + 30, mix(s.low, '#ffffff', s.time === 'night' ? 0.05 : 0.3), [0.003, 0.014], [2, -0.9], 0.7, s.seed + 23))
  if (s.air === 'dusty') raw(c, grain(c, 'dus', c.cam.HZ * 0.25, c.cam.HZ + 20, mix(s.low, s.mid, 0.4), [0.0025, 0.02], [2.6, -1.1], 0.75, s.seed + 29))
  plumes(c, s, wind)
  birds(c, s, set.docks || !!set.deck || items.some((i) => i.p.part === 'water' && /sea|lake/.test(i.p.style ?? '')))
  if (s.weather === 'storm') {
    const x = 130 + c.r() * 740
    const d = boltPath(c.r, x, skyY(c, 0.5), skyY(c, 0.02))
    if (c.moves) c.moves.push({ kind: 'bolt', d, x, y0: skyY(c, 0.5), y1: skyY(c, 0.02) })
    else raw(c, boltSvg(c, d, x))
  }
}
const boltSvg = (c: Ctx, d: string, x: number): string =>
  `<radialGradient id="flash${c.id}"><stop offset="0" stop-color="#e8f0ff" stop-opacity="0.75"/><stop offset="1" stop-color="#a8b8e8" stop-opacity="0"/></radialGradient><ellipse cx="${f(x)}" cy="${f(skyY(c, 0.45))}" rx="260" ry="100" fill="url(#flash${c.id})" style="mix-blend-mode:screen"/><g fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="${d}" stroke="#9ab0f0" stroke-width="7" opacity="0.4" filter="url(#blur6${c.id})"/><path d="${d}" stroke="#ffffff" stroke-width="2"/></g>`
