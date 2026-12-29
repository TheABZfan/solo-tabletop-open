/**
 * Ancestries: the beast-headed, plant, doll, metal and many-legged folk of 2e (and their
 * 5e cousins), drawn on the Person template so they wear the same armour, weapons and cloaks as
 * everyone else. Each ancestry is a set of parts: a head (beak, muzzle, snout, skull, leaves...),
 * ears, a tail, wings and a lower body (a horse's for a centaur, a spider's for an anadi), with its
 * own skin/fur/feather colours. The GM can also set any part by itself. Every drawing is original.
 */

import { ANIMAL_PRESETS, drawAnimal, horseFrame } from './animals'
import { OUT, both, dark, f, light, line, mix, path, radial, rot, scales, shaggy, taper, wave } from './kit'
import type { Colors, Drawn, Opts, Pt } from './kit'
import { furPoints, furStrokes, tube } from './furKit'
import { buildName, openBuild } from './bodies'

export const ANCESTRY_HEADS = ['bird', 'cat', 'fox', 'rat', 'hyena', 'dog', 'lizard', 'kobold', 'frog', 'bull', 'snake', 'monkey', 'spider', 'skull', 'leaf', 'flower', 'doll', 'automaton', 'conrasu', 'goloma', 'fleshwarp'] as const
export const ANCESTRY_TAILS = ['cat', 'fox', 'rat', 'lizard', 'kobold', 'bull', 'monkey', 'feathers', 'hyena', 'dog'] as const
export const ANCESTRY_WINGS = ['feathered', 'bat', 'insect'] as const
export const ANCESTRY_LOWERS = ['person', 'horse', 'spider'] as const

export interface AncestryDef {
  /** Shown to the GM. */
  label: string
  /** Words in a token's name, card or sheet that mean this ancestry. */
  match: RegExp
  head?: string
  ears?: string
  tail?: string
  tails?: number
  wings?: string
  lower?: string
  build?: string
  horns?: string
  /** Skin, fur, feathers, scales, bark or metal (picked by the rank number). */
  skins: string[]
  /** Hair, mane, crest, markings or leaves. */
  hairs: string[]
  /** A centaur's horse coat or an anadi's spider body. */
  coats?: string[]
  glow?: string
  /** What the auto sprites dress it in when no role says otherwise. */
  kit?: Opts
  preset?: string
}

const KIT: Opts = { armour: 'clothes', weapon: 'shortsword', cloak: 'plain' }

/** The ancestries. Order matters for matching (first match wins). */
export const ANCESTRIES: Record<string, AncestryDef> = {
  tengu: { label: 'tengu (crow-headed, beak, tail feathers)', match: /tengu|kenku|crow-?folk/, head: 'bird', tail: 'feathers', skins: ['#2a2a32', '#3a3436', '#2e3440', '#4a3e34'], hairs: ['#55586a', '#1a1a20', '#6a5a4a', '#3a4a5a'], kit: { armour: 'leather', weapon: 'longsword', cloak: 'plain' } },
  aarakocra: { label: 'aarakocra (bird folk with great wings)', match: /aarakocra|bird-?folk/, head: 'bird', tail: 'feathers', wings: 'feathered', skins: ['#8a5a2a', '#c8a060', '#6a4a3a', '#a83a2a'], hairs: ['#e8e0d0', '#3a2a1a', '#d8b040', '#2a2a2a'], kit: { armour: 'clothes', weapon: 'spear', cloak: 'none' } },
  catfolk: { label: 'catfolk / amurrun (cat head and tail)', match: /cat-?folk|amurrun|tabaxi/, head: 'cat', tail: 'cat', build: 'skinny', skins: ['#c8904a', '#8a7a6a', '#e0d0b0', '#4a4244', '#b8783a'], hairs: ['#6a4220', '#3a3434', '#a8865a', '#201c1e', '#7a3e1a'], kit: { armour: 'leather', weapon: 'rapier', cloak: 'plain' } },
  kitsune: { label: 'kitsune (fox head, one or more fox tails)', match: /kitsune|fox-?folk/, head: 'fox', tail: 'fox', tails: 1, build: 'skinny', skins: ['#c8642a', '#e8e0d4', '#a8522a', '#5a4a46'], hairs: ['#2a1a14', '#c8c0b4', '#3a2418', '#e8e0d4'], kit: { armour: 'robe', weapon: 'staff', cloak: 'none' } },
  ratfolk: { label: 'ratfolk / ysoki (rat head, big ears, bare tail)', match: /rat-?folk|ysoki/, head: 'rat', tail: 'rat', build: 'skinny', skins: ['#8a7a6a', '#6a5a50', '#b8aa9a', '#4a403a', '#a08a6a'], hairs: ['#4a3a2e', '#3a2e26', '#8a7a68', '#2a2420', '#6a5440'], kit: { armour: 'leather', weapon: 'shortsword', back: 'pack', cloak: 'plain' } },
  kholo: { label: 'kholo / gnoll (hyena head, mane, spots)', match: /kholo|\bgnolls?\b|hyena-?folk/, head: 'hyena', tail: 'hyena', build: 'built', skins: ['#b8a070', '#a08a5a', '#8a7a58', '#c8b080'], hairs: ['#3a2a1a', '#2a2018', '#4a3420', '#1e1812'], kit: { armour: 'hide', weapon: 'flail', cloak: 'none' } },
  shoony: { label: 'shoony (dog head, floppy ears)', match: /shoony/, head: 'dog', tail: 'dog', build: 'skinny', skins: ['#a87a4a', '#d8c8a8', '#5a4a3e', '#c89a5a'], hairs: ['#5a3a22', '#8a7a5a', '#2a2420', '#7a5030'], kit: KIT },
  kobold: { label: 'kobold (small scaly snout, horns, tail)', match: /kobold/, head: 'kobold', tail: 'kobold', build: 'skinny', skins: ['#8a3a2a', '#3a6a4a', '#2a4a7a', '#a88a3a', '#5a5a62'], hairs: ['#d8ccb0', '#c8b890', '#e0d4bc', '#b8a880'], kit: { armour: 'leather', weapon: 'spear', cloak: 'none' } },
  lizardfolk: { label: 'lizardfolk / iruxi (long snout, scaly tail)', match: /lizard-?folk|iruxi/, head: 'lizard', tail: 'lizard', build: 'built', skins: ['#4a6a3a', '#5a7a4a', '#3a5a5a', '#6a6a3a', '#7a5a3a'], hairs: ['#a83a2a', '#c8a040', '#3a6a8a', '#8a4a6a'], kit: { armour: 'hide', weapon: 'spear', shield: 'round', cloak: 'none' } },
  nagaji: { label: 'nagaji (snake head with a hood)', match: /nagaji|snake-?folk/, head: 'snake', skins: ['#3a6a3a', '#6a7a3a', '#2a4a5a', '#7a3a2a'], hairs: ['#d8c060', '#1a2a1a', '#c8402a', '#e0d8b0'], kit: { armour: 'scale', weapon: 'scimitar', cloak: 'plain' } },
  tripkee: { label: 'tripkee / grippli (frog head, big eyes)', match: /tripkee|grippli|frog-?folk/, head: 'frog', build: 'skinny', skins: ['#5a8a3a', '#3a7a6a', '#a8a03a', '#c86a2a', '#3a5a8a'], hairs: ['#2a3a1a', '#1a2a2a', '#5a4a1a', '#2a1a10', '#101828'], kit: { armour: 'clothes', weapon: 'dagger', cloak: 'none' } },
  vanara: { label: 'vanara (monkey face, curling tail)', match: /vanara|monkey-?folk/, head: 'monkey', tail: 'monkey', build: 'skinny', skins: ['#7a5a3a', '#a8865a', '#4a3a30', '#c8b8a0'], hairs: ['#e0c4a0', '#d8b898', '#c8a888', '#f0e0c8'], kit: { armour: 'clothes', weapon: 'staff', cloak: 'none' } },
  minotaur: { label: 'minotaur (bull head, great horns, tufted tail)', match: /minotaur/, head: 'bull', tail: 'bull', build: 'huge', skins: ['#5a3a24', '#3a2a1e', '#7a5a3a', '#2a2220', '#8a8078'], hairs: ['#2a1a10', '#1a1410', '#3a2a1a', '#0e0c0a', '#4a4440'], kit: { armour: 'hide', weapon: 'greataxe', cloak: 'none' } },
  centaur: { label: 'centaur (a person above a horse’s body)', match: /centaurs?\b/, lower: 'horse', build: 'built', skins: ['#d8a888', '#c08a64', '#8a5a3a', '#e8c0a0'], hairs: ['#3a2414', '#8a5a2a', '#141010', '#c8a060'], coats: ['#7a4a24', '#4a2e1a', '#a87a4a', '#2a2420', '#8a8680'], kit: { armour: 'leather', weapon: 'longbow', cloak: 'none' } },
  anadi: { label: 'anadi (spider folk: many eyes, eight legs)', match: /anadi/, head: 'spider', lower: 'spider', skins: ['#3a3038', '#4a3a2a', '#2a2a30', '#5a4a3a'], hairs: ['#c8a040', '#a83a2a', '#e0e0d8', '#4a8a5a'], coats: ['#2a2228', '#3a2a1e', '#1e1e24', '#4a3a2a'], kit: { armour: 'robe', weapon: 'staff', cloak: 'none' } },
  automaton: { label: 'automaton (metal body, glowing eyes)', match: /automaton/, head: 'automaton', skins: ['#8a8070', '#6a6e74', '#a08048', '#5a5448'], hairs: ['#3a3630', '#2a2c30', '#5a4020', '#2a2620'], glow: '#7ad8ff', kit: { armour: 'plate', weapon: 'longsword', cloak: 'none' } },
  poppet: { label: 'poppet (a stitched cloth doll, button eyes)', match: /poppet/, head: 'doll', build: 'skinny', skins: ['#d8c8a8', '#b89a7a', '#e0d0c0', '#c8a8a8'], hairs: ['#a83a2a', '#3a3a8a', '#e0c040', '#2a2a2a', '#5a8a3a'], kit: { armour: 'clothes', weapon: 'dagger', cloak: 'none' } },
  conrasu: { label: 'conrasu (a light inside a shell of bark)', match: /conrasu/, head: 'conrasu', skins: ['#6a4a2a', '#5a4a3a', '#7a5a3a', '#4a3a28'], hairs: ['#3a2a1a', '#2a2014', '#4a3a24', '#2e2418'], glow: '#ffe08a', kit: { armour: 'robe', weapon: 'staff', cloak: 'none' } },
  goloma: { label: 'goloma (many-eyed, small horns)', match: /goloma/, head: 'goloma', skins: ['#7a6a8a', '#8a7a6a', '#6a7a8a', '#9a8a7a'], hairs: ['#3a2a3a', '#4a3a2a', '#2a3a4a', '#5a4a3a'], kit: { armour: 'clothes', weapon: 'spear', cloak: 'plain' } },
  fleshwarp: { label: 'fleshwarp (lumpy, stitched, odd eyes)', match: /fleshwarp/, head: 'fleshwarp', build: 'built', skins: ['#8a6a7a', '#7a8a6a', '#9a7a6a', '#6a7a7a'], hairs: ['#3a2a2a', '#2a3a2a', '#4a3020', '#2a2a3a'], kit: { armour: 'leather', weapon: 'club', cloak: 'torn' } },
  leshy: { label: 'leshy (a gourd-head with a crown of leaves)', match: /leshy|leshies/, head: 'leaf', build: 'skinny', skins: ['#8a9a4a', '#7a6a3a', '#a8a050', '#6a8a4a'], hairs: ['#4a7a2a', '#a86a1a', '#3a5a1a', '#c84a2a'], kit: { armour: 'clothes', weapon: 'sickle', cloak: 'none' } },
  ghoran: { label: 'ghoran (a flower for a head)', match: /ghoran/, head: 'flower', build: 'skinny', skins: ['#6a8a4a', '#7a9a5a', '#5a7a3a', '#8a9a5a'], hairs: ['#e86a8a', '#e8c040', '#f0f0e8', '#a86ad8'], kit: { armour: 'robe', weapon: 'staff', cloak: 'none' } },
  sprite: { label: 'sprite (tiny fey with dragonfly wings)', match: /\bsprites?\b|pixies?\b/, wings: 'insect', ears: 'pointed', build: 'skinny', skins: ['#a8d0c0', '#e0c0e0', '#c0d8f0', '#e8d8a0'], hairs: ['#4a8ad8', '#d84a9a', '#5ac87a', '#e8a030'], glow: '#bff0ff', kit: { armour: 'clothes', weapon: 'dagger', cloak: 'none' } },
  strix: { label: 'strix (dark-skinned, black feathered wings)', match: /strix/, wings: 'feathered', ears: 'pointed', skins: ['#4a4a52', '#3a3a40', '#5a5258', '#2e2e34'], hairs: ['#141418', '#1e1a1e', '#2a2228', '#101014'], kit: { armour: 'leather', weapon: 'bow', cloak: 'none' } },
  azarketi: { label: 'azarketi (sea folk: fin ears, gills)', match: /azarketi|merfolk|sea-?folk/, ears: 'fin', skins: ['#7aa0a8', '#5a8a9a', '#8ab0a0', '#6a8aa8'], hairs: ['#1a3a4a', '#2a4a3a', '#d8d8c8', '#3a2a4a'], kit: { armour: 'clothes', weapon: 'trident', cloak: 'none' } },
  goblin: { label: 'goblin (big ears, sharp face)', match: /goblins?\b(?<!hob ?goblins?)/, ears: 'long', build: 'skinny', skins: ['#7a8a3a', '#6a7a4a', '#8a6a3a', '#5a7a5a'], hairs: ['#1a1410', '#2a1e14', '#3a2a1a', '#141010'], kit: { armour: 'leather', weapon: 'shortsword', cloak: 'torn' } },
  skeleton: { label: 'skeleton (a walking skull and bones)', match: /skeleton/, head: 'skull', build: 'skinny', skins: ['#e4dcc4', '#d8ccb0', '#ece4d0', '#c8bca0'], hairs: ['#2a2420', '#3a3028', '#1e1a16', '#4a3e30'], kit: { armour: 'clothes', weapon: 'shortsword', shield: 'round', cloak: 'torn' } },
  fetchling: { label: 'fetchling (shadow-grey skin, white hair)', match: /fetchling|kayal/, ears: 'pointed', build: 'skinny', skins: ['#8a8a90', '#6a6a72', '#9a9aa0', '#5a5a62'], hairs: ['#f0f0f4', '#d8d8e0', '#1a1a1e', '#e8e8ec'], kit: KIT },
  dhampir: { label: 'dhampir (pale, dark-haired)', match: /dhampir/, skins: ['#ece4e0', '#e0d4d0', '#d8ccd0', '#f0e8e4'], hairs: ['#141010', '#2a1a1a', '#3a1a24', '#e8e4e0'], kit: KIT },
  nephilim: { label: 'nephilim / aasimar (small horns or a glow)', match: /nephilim|aasimar/, horns: 'small', skins: ['#e8c8a8', '#c8a080', '#a87050', '#f0d8c0'], hairs: ['#e8d8a0', '#2a1e14', '#c8c0b8', '#8a3a22'], kit: KIT },
  dragonblood: { label: 'dragonblood (swept horns, scaled skin)', match: /dragonblood/, horns: 'swept', skins: ['#c89070', '#a87050', '#8a9a8a', '#c8a080'], hairs: ['#2a1a14', '#8a2a1a', '#1a2a3a', '#d8c060'], kit: KIT }
}
export const ANCESTRY_IDS = Object.keys(ANCESTRIES)

/** Which ancestry the words (a name, a card, a sheet) name, if any. */
export function ancestryOf(words: string): string | undefined {
  const w = words.toLowerCase()
  return ANCESTRY_IDS.find((id) => ANCESTRIES[id].match.test(w))
}

/** The coat colour every person preset has (a bay horse): an ancestry's own coat replaces it. */
export const STOCK_COAT = '#7a4a24'
/** A coat colour someone chose (or the ancestry's), not the stock one. */
const ownCoat = (c: Colors): string | undefined => (c.coat && c.coat !== STOCK_COAT ? c.coat : undefined)

/** The skin and hair colours stock presets give (an ancestry's own colours replace these). */
const STOCK_SKIN = new Set(['#d8a888', '#e2b49a', '#c89070', '#e0b090', '#e8e4d8'])
const STOCK_HAIR = new Set(['#5a3a22', '#56381f', '#2a1e14', '#8a4a2a', '#2a2a2a'])

/** The colours an ancestry draws with: its own skin/hair unless the GM chose some. */
export function ancestryColors(id: string, c: Colors): Colors {
  const a = ANCESTRIES[id]
  if (!a) return c
  const out = { ...c }
  if (STOCK_SKIN.has(c.skin)) out.skin = a.skins[0]
  if (STOCK_HAIR.has(c.hair)) out.hair = a.hairs[0]
  if ((!c.coat || c.coat === STOCK_COAT) && a.coats) out.coat = a.coats[0]
  if (a.glow && (!c.glow || GLOW_STOCK.has(c.glow))) out.glow = a.glow
  return out
}
const GLOW_STOCK = new Set(['#ffb54a', '#4fb4ff', '#9aff6a', '#b08aff', '#cfe8ff', '#ffd36a'])

/** Colours for the nth of a group of this ancestry (varied, but stable). */
export function ancestryPalette(id: string, n: number | undefined): Record<string, string> {
  const a = ANCESTRIES[id]
  if (!a) return {}
  const i = n ? (n - 1) % 6 : 0
  const out: Record<string, string> = { skin: a.skins[i % a.skins.length], hair: a.hairs[i % a.hairs.length] }
  if (a.coats) out.coat = a.coats[i % a.coats.length]
  if (a.glow) out.glow = a.glow
  return out
}

export interface Parts {
  ancestry: string
  head: string
  ears: string
  tail: string
  tails: number
  wings: string
  lower: string
  horns: string
  build: string
}

/** The parts a person is drawn with: the GM's own choices, else the ancestry's. */
export function partsOf(o: Opts): Parts {
  const id = String(o.ancestry ?? 'none')
  const a = ANCESTRIES[id]
  const pick = (v: unknown, def: string, fromA: string | undefined, fallback: string): string => {
    const s = v === undefined ? def : String(v)
    return s === def ? (fromA ?? fallback) : s
  }
  return {
    ancestry: a ? id : 'none',
    head: pick(o.head, 'human', a?.head, 'human'),
    ears: pick(o.ears, 'round', a?.ears, 'round'),
    tail: pick(o.tail, 'auto', a?.tail, 'none'),
    tails: Math.max(1, Math.min(9, Number(o.tails ?? a?.tails ?? 1) || 1)),
    wings: pick(o.wings, 'auto', a?.wings, 'none'),
    lower: pick(o.lower, 'auto', a?.lower, 'person'),
    horns: pick(o.horns, 'none', a?.horns, 'none'),
    build: openBuild(o.build) ? (a?.build ?? 'average') : buildName(o.build)
  }
}

/** Heads drawn here (not the human or dragon heads of people.ts). */
export const isAncestryHead = (h: string): boolean => (ANCESTRY_HEADS as readonly string[]).includes(h)

/** Pattern/gradient definitions the ancestry parts use. */
export function ancestryDefs(id: string, c: Colors): string {
  return (
    scales(`${id}as`, dark(c.skin, 0.4), 4.2, 3.6, 0.7) +
    radial(`${id}cv`, ownCoat(c) ?? dark(c.skin, 0.2), { cx: '45%', cy: '35%', r: '75%', drop: 0.4 }) +
    `<radialGradient id="${id}or"><stop offset="0" stop-color="#ffffff"/><stop offset="0.35" stop-color="${c.glow}"/><stop offset="1" stop-color="${c.glow}" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="${id}hn" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2ead6"/><stop offset="0.6" stop-color="#d8ccb0"/><stop offset="1" stop-color="#6a5e4a"/></linearGradient>`
  )
}

export interface HeadParts {
  /** Behind and the skull itself (under any helm or hat). */
  back: string
  /** Ears (left out under a helm, a hood or a headscarf). */
  ears: string
  /** Horns: always on top, through helms and hats. */
  horns: string
  /** What reaches forward past a helm or a hat: beak, muzzle, snout, eyes. */
  front: string
}

const S = (id: string): string => `url(#${id}s)`
const H = (id: string): string => `url(#${id}h)`

/** Two eyes at the front edge of the head. */
function eyes(x: number, y: number, col: string, r = 2.2, slit = false): string {
  return both(
    `<ellipse cx="${f(100 - x)}" cy="${f(y)}" rx="${f(r)}" ry="${f(r * 0.8)}" fill="${col}" stroke="${OUT}" stroke-width="0.6"/>` +
      (slit ? `<ellipse cx="${f(100 - x)}" cy="${f(y)}" rx="0.5" ry="${f(r * 0.7)}" fill="${OUT}"/>` : `<circle cx="${f(100 - x)}" cy="${f(y - 0.2)}" r="${f(r * 0.42)}" fill="${OUT}"/>`)
  )
}

/** Whiskers fanning from a muzzle. */
const whiskers = (y: number, x0: number, len: number): string => both(line(`M${f(100 - x0)} ${f(y)} l${f(-len)} ${f(-2.5)} M${f(100 - x0)} ${f(y + 1.2)} l${f(-len)} 1 M${f(100 - x0)} ${f(y + 2.4)} l${f(-len * 0.9)} 4`, '#f0ece0', 0.5, 'opacity="0.75"'))

/** A rounded muzzle reaching forward from the skull to tipY. */
function muzzle(base: number, tipY: number, w: number, fill: string, w2 = w * 0.6): string {
  const d = `M${f(100 - w)} ${f(base)} C${f(100 - w)} ${f(tipY + 6)} ${f(100 - w2)} ${f(tipY)} 100 ${f(tipY)} C${f(100 + w2)} ${f(tipY)} ${f(100 + w)} ${f(tipY + 6)} ${f(100 + w)} ${f(base)} Z`
  return path(d, fill, OUT, 1)
}

/** One ancestry head, centred on (100, hy), facing north. */
export function ancestryHead(kind: string, c: Colors, id: string, hy: number, phase: number): HeadParts {
  const sk = c.skin
  const hr = c.hair
  const nod = 0.8 * wave(phase, 0.25)
  let back = ''
  let ears = ''
  let horns = ''
  let front = ''
  const skull = (r: number, fill = S(id), extra = ''): string => `<circle cx="100" cy="${f(hy)}" r="${r}" fill="${fill}" stroke="${OUT}" stroke-width="1.3" ${extra}/>`
  const shine = (r: number): string => `<ellipse cx="${f(100 - r * 0.3)}" cy="${f(hy - r * 0.35)}" rx="${f(r * 0.32)}" ry="${f(r * 0.2)}" fill="#ffffff" opacity="0.16"/>`
  switch (kind) {
    case 'bird': {
      // crest feathers sweeping back, a feathered skull, a heavy dark beak
      for (const i of [-1, 1, 0]) back += path(taper([[100 + i * 4, hy + 2], [100 + i * 5, hy + 10], [100 + i * 6 + nod, hy + 16], [100 + i * 7 + nod, hy + 21 - Math.abs(i) * 3]], 9, 1.5), i ? dark(sk, 0.15) : light(sk, 0.08), OUT, 0.8)
      back += skull(13)
      let fe = ''
      for (let row = 0; row < 3; row++) for (let j = -2; j <= 2; j++) {
        const x = 100 + j * 4.6 + (row % 2 ? 2.3 : 0)
        const y = hy - 6 + row * 4.6
        if (Math.hypot(x - 100, y - hy) < 11.5) fe += `<path d="M${f(x - 2.4)} ${f(y)} q2.4 3 4.8 0" fill="none" stroke="${dark(sk, 0.5)}" stroke-width="0.8" opacity="0.8"/>`
      }
      back += fe + line(`M100 ${f(hy - 8)} L100 ${f(hy + 10)}`, hr, 1.6, 'opacity="0.7"') + shine(13)
      const beak = '#625b55'
      front += path(`M92 ${f(hy - 6)} Q92.5 ${f(hy - 17)} 100 ${f(hy - 30)} Q107.5 ${f(hy - 17)} 108 ${f(hy - 6)} Q100 ${f(hy - 2.5)} 92 ${f(hy - 6)} Z`, beak, OUT, 1.1)
      front += path(`M96.5 ${f(hy - 8)} Q97.5 ${f(hy - 18)} 100 ${f(hy - 27)} Q99 ${f(hy - 17)} 99.2 ${f(hy - 8)} Z`, light(beak, 0.45), 'none', 0, 'opacity="0.75"')
      front += line(`M100 ${f(hy - 6)} L100 ${f(hy - 29)}`, dark(beak, 0.5), 0.8, 'opacity="0.8"')
      front += both(`<ellipse cx="97.4" cy="${f(hy - 12)}" rx="0.7" ry="1.3" fill="#0a0808"/>`)
      front += both(path(`M${f(100 - 10.5)} ${f(hy - 6)} Q${f(100 - 9)} ${f(hy - 10)} ${f(100 - 5.5)} ${f(hy - 9)}`, 'none', dark(sk, 0.6), 1.4))
      front += eyes(8.6, hy - 5, '#e0b030', 1.9)
      break
    }
    case 'cat':
    case 'fox': {
      const fox = kind === 'fox'
      back += skull(fox ? 12.5 : 13.5)
      // tabby marks or a fox's dark crown
      back += line(`M100 ${f(hy - 7)} L100 ${f(hy + 9)} M95 ${f(hy - 5)} L95.5 ${f(hy + 6)} M105 ${f(hy - 5)} L104.5 ${f(hy + 6)}`, hr, 1.6, `opacity="${fox ? 0.35 : 0.65}"`)
      if (fox) back += both(path(`M${f(100 - 12)} ${f(hy - 1)} Q${f(100 - 16)} ${f(hy + 4)} ${f(100 - 11)} ${f(hy + 7)} Q${f(100 - 9)} ${f(hy + 2)} ${f(100 - 12)} ${f(hy - 1)} Z`, '#f2ece0', OUT, 0.6))
      back += shine(13)
      const tipY = fox ? hy - 22 : hy - 19
      const ear = (tx: number, ty: number): string =>
        path(`M${f(100 - 12.5)} ${f(hy - 1)} L${f(100 - tx)} ${f(ty)} L${f(100 - 4.5)} ${f(hy - 10)} Z`, sk, OUT, 1) +
        path(`M${f(100 - 11)} ${f(hy - 3)} L${f(100 - tx + 0.8)} ${f(ty + 3.5)} L${f(100 - 6.5)} ${f(hy - 9)} Z`, fox ? '#2a1e18' : '#d8968c', 'none', 0, 'opacity="0.85"')
      ears += both(ear(fox ? 13.5 : 13, tipY))
      if (fox) {
        front += muzzle(hy - 6, hy - 24, 5.6, `url(#${id}s)`)
        front += path(`M${f(100 - 4)} ${f(hy - 17)} Q100 ${f(hy - 25.5)} ${f(100 + 4)} ${f(hy - 17)} Q100 ${f(hy - 14)} ${f(100 - 4)} ${f(hy - 17)} Z`, '#f2ece0', 'none', 0, 'opacity="0.9"')
        front += `<ellipse cx="100" cy="${f(hy - 22.5)}" rx="2.3" ry="1.7" fill="#140e0c"/>`
        front += eyes(6.2, hy - 7.5, '#e8a020', 1.8, true)
      } else {
        front += `<ellipse cx="100" cy="${f(hy - 11)}" rx="7" ry="5" fill="${light(sk, 0.45)}" stroke="${OUT}" stroke-width="0.8"/>`
        front += `<path d="M97.8 ${f(hy - 14.5)} L102.2 ${f(hy - 14.5)} L100 ${f(hy - 12.2)} Z" fill="#d87a80" stroke="${OUT}" stroke-width="0.4"/>`
        front += whiskers(hy - 11, 5, 9)
        front += eyes(7, hy - 7.5, '#9ad040', 2.1, true)
      }
      break
    }
    case 'rat': {
      ears += both(`<circle cx="${f(100 - 11)}" cy="${f(hy - 1)}" r="6.6" fill="${sk}" stroke="${OUT}" stroke-width="1"/><circle cx="${f(100 - 11)}" cy="${f(hy - 1)}" r="4.4" fill="#d89a96" opacity="0.85"/>`)
      back += skull(12)
      back += line(`M100 ${f(hy - 6)} L100 ${f(hy + 8)}`, hr, 1.3, 'opacity="0.5"') + shine(12)
      front += path(taper([[100, hy - 6], [100, hy - 13], [100, hy - 20], [100, hy - 27]], 12, 3.6), light(sk, 0.15), OUT, 1)
      front += `<circle cx="100" cy="${f(hy - 27)}" r="2.2" fill="#d87a80" stroke="${OUT}" stroke-width="0.5"/>`
      front += whiskers(hy - 22, 2.5, 10)
      front += eyes(5.4, hy - 10, '#141010', 1.6)
      break
    }
    case 'hyena':
    case 'dog': {
      const dog = kind === 'dog'
      if (dog) ears += both(path(`M${f(100 - 8)} ${f(hy - 6)} Q${f(100 - 20)} ${f(hy - 4)} ${f(100 - 18)} ${f(hy + 9)} Q${f(100 - 13)} ${f(hy + 6)} ${f(100 - 9)} ${f(hy + 1)} Z`, hr, OUT, 1))
      else ears += both(`<ellipse cx="${f(100 - 11)}" cy="${f(hy - 5)}" rx="4.6" ry="6.4" fill="${dark(sk, 0.25)}" stroke="${OUT}" stroke-width="1" transform="rotate(-24 ${f(100 - 11)} ${f(hy - 5)})"/>`)
      back += skull(13)
      if (!dog) {
        back += path(taper([[100, hy - 7], [100 + nod, hy + 4], [100, hy + 14], [100 + nod, hy + 24]], 7, 3), hr, OUT, 0.7)
        for (const [dx, dy] of [[-7, -2], [6, -3], [-5, 5], [7, 4], [-9, 1]]) back += `<circle cx="${f(100 + dx)}" cy="${f(hy + dy)}" r="1.4" fill="${hr}" opacity="0.8"/>`
      }
      back += shine(13)
      front += muzzle(hy - 6, dog ? hy - 22 : hy - 24, dog ? 6.4 : 6, dog ? light(sk, 0.2) : mix(sk, '#1a1410', 0.55))
      front += `<ellipse cx="100" cy="${f(dog ? hy - 20 : hy - 22)}" rx="2.6" ry="1.9" fill="#100c0a"/>`
      front += eyes(7, hy - 7.5, '#c89030', 1.8)
      break
    }
    case 'lizard':
    case 'kobold': {
      const kob = kind === 'kobold'
      const r = kob ? 11.5 : 12.5
      if (!kob) back += Array.from({ length: 4 }, (_, i) => `<path d="M${f(97.5)} ${f(hy + 4 + i * 4)} L100 ${f(hy + 1 + i * 4)} L102.5 ${f(hy + 4 + i * 4)} Z" fill="${hr}" stroke="${OUT}" stroke-width="0.5"/>`).join('')
      back += `<ellipse cx="100" cy="${f(hy + 1)}" rx="${r}" ry="${r + 1}" fill="${S(id)}" stroke="${OUT}" stroke-width="1.3"/>`
      back += `<ellipse cx="100" cy="${f(hy + 1)}" rx="${r}" ry="${r + 1}" fill="url(#${id}as)"/>` + shine(r)
      const tip = kob ? hy - 22 : hy - 30
      const sn = `M${f(100 - (kob ? 6.5 : 8))} ${f(hy - 6)} C${f(100 - (kob ? 6.5 : 8))} ${f(tip + 8)} ${f(100 - 4.5)} ${f(tip)} 100 ${f(tip)} C${f(100 + 4.5)} ${f(tip)} ${f(100 + (kob ? 6.5 : 8))} ${f(tip + 8)} ${f(100 + (kob ? 6.5 : 8))} ${f(hy - 6)} Z`
      front += path(sn, S(id), OUT, 1.1) + path(sn, `url(#${id}as)`, 'none', 0)
      front += both(`<circle cx="98" cy="${f(tip + 2.5)}" r="0.8" fill="${OUT}"/>`)
      front += both(path(`M${f(100 - 9.5)} ${f(hy - 3)} Q${f(100 - 8)} ${f(hy - 8)} ${f(100 - 4.5)} ${f(hy - 8)}`, 'none', dark(sk, 0.5), 1.4))
      front += eyes(kob ? 7.2 : 8.6, hy - 4.5, kob ? '#e04a2a' : '#e0c030', 1.9, true)
      if (kob) horns += both(path(taper([[100 - 7, hy - 1], [100 - 11, hy + 1], [100 - 13, hy + 5], [100 - 12.5, hy + 10]], 3.6, 0.8), mix(hr, '#3a3028', 0.35), OUT, 0.6))
      break
    }
    case 'frog': {
      back += `<ellipse cx="100" cy="${f(hy - 1)}" rx="15" ry="12.5" fill="${S(id)}" stroke="${OUT}" stroke-width="1.3"/>`
      for (const [dx, dy, r] of [[-6, 4, 2], [5, 5, 1.6], [0, 9, 1.4], [-9, -1, 1.2], [9, 1, 1.3]]) back += `<circle cx="${f(100 + dx)}" cy="${f(hy + dy)}" r="${r}" fill="${hr}" opacity="0.75"/>`
      back += shine(13)
      front += line(`M${f(87)} ${f(hy - 6)} Q100 ${f(hy - 14.5)} ${f(113)} ${f(hy - 6)}`, dark(sk, 0.55), 1.2)
      front += both(`<circle cx="${f(100 - 8)}" cy="${f(hy - 7)}" r="4.8" fill="${S(id)}" stroke="${OUT}" stroke-width="1"/><circle cx="${f(100 - 8)}" cy="${f(hy - 7.6)}" r="3.2" fill="#e0b030"/><ellipse cx="${f(100 - 8)}" cy="${f(hy - 7.6)}" rx="2.2" ry="0.9" fill="${OUT}"/><circle cx="${f(100 - 9)}" cy="${f(hy - 8.8)}" r="0.7" fill="#ffffff" opacity="0.8"/>`)
      break
    }
    case 'bull': {
      ears += both(`<ellipse cx="${f(100 - 16)}" cy="${f(hy + 2)}" rx="5" ry="2.8" fill="${dark(sk, 0.15)}" stroke="${OUT}" stroke-width="0.9" transform="rotate(20 ${f(100 - 16)} ${f(hy + 2)})"/>`)
      back += `<ellipse cx="100" cy="${f(hy)}" rx="15" ry="14" fill="${S(id)}" stroke="${OUT}" stroke-width="1.4"/>`
      back += path(shaggy(100, hy - 2, 7, 6, 10, 0.25, 4), H(id), OUT, 0.7) + shine(14)
      front += path(`M${f(100 - 7.5)} ${f(hy - 8)} Q${f(100 - 8.5)} ${f(hy - 22)} 100 ${f(hy - 23)} Q${f(100 + 8.5)} ${f(hy - 22)} ${f(100 + 7.5)} ${f(hy - 8)} Z`, mix(sk, '#c8a8a0', 0.4), OUT, 1.1)
      front += both(`<ellipse cx="${f(100 - 3)}" cy="${f(hy - 19)}" rx="1.3" ry="2" fill="#1a1010"/>`)
      front += eyes(11, hy - 6.5, '#3a1a10', 1.8)
      horns += both(path(taper([[100 - 10, hy - 4], [100 - 22, hy - 6], [100 - 31, hy - 12], [100 - 30, hy - 25]], 7.5, 1.4), `url(#${id}hn)`, OUT, 0.9) + line(`M${f(100 - 16)} ${f(hy - 9)} l1 5 M${f(100 - 21)} ${f(hy - 10)} l1 5`, dark('#d8ccb0', 0.3), 0.7, 'opacity="0.7"'))
      break
    }
    case 'snake': {
      // the hood flares behind and beside the head
      back += path(`M100 ${f(hy - 8)} C${f(78)} ${f(hy - 8)} ${f(76)} ${f(hy + 20)} 100 ${f(hy + 25)} C${f(124)} ${f(hy + 20)} ${f(122)} ${f(hy - 8)} 100 ${f(hy - 8)} Z`, dark(sk, 0.15), OUT, 1.2)
      back += path(`M100 ${f(hy - 8)} C${f(78)} ${f(hy - 8)} ${f(76)} ${f(hy + 20)} 100 ${f(hy + 25)} C${f(124)} ${f(hy + 20)} ${f(122)} ${f(hy - 8)} 100 ${f(hy - 8)} Z`, `url(#${id}as)`, 'none', 0)
      back += both(`<ellipse cx="${f(100 - 10)}" cy="${f(hy + 11)}" rx="3.4" ry="4" fill="${hr}" stroke="${OUT}" stroke-width="0.5"/><circle cx="${f(100 - 10)}" cy="${f(hy + 11)}" r="1.5" fill="${OUT}"/>`)
      const sn = `M${f(100 - 9.5)} ${f(hy + 4)} C${f(100 - 11)} ${f(hy - 10)} ${f(100 - 6)} ${f(hy - 24)} 100 ${f(hy - 24)} C${f(100 + 6)} ${f(hy - 24)} ${f(100 + 11)} ${f(hy - 10)} ${f(100 + 9.5)} ${f(hy + 4)} Q100 ${f(hy + 8)} ${f(100 - 9.5)} ${f(hy + 4)} Z`
      back += path(sn, S(id), OUT, 1.2) + path(sn, `url(#${id}as)`, 'none', 0) + shine(11)
      const flick = wave(phase, 0.1) > 0.3
      if (flick) front += line(`M100 ${f(hy - 24)} L100 ${f(hy - 30)} l-2 -3 M100 ${f(hy - 30)} l2 -3`, '#c8303a', 1)
      front += both(`<circle cx="98.2" cy="${f(hy - 21)}" r="0.7" fill="${OUT}"/>`)
      front += eyes(7.5, hy - 10, '#e0c030', 1.8, true)
      break
    }
    case 'monkey': {
      ears += both(`<circle cx="${f(100 - 13.5)}" cy="${f(hy)}" r="4.3" fill="${light(hr, 0.1)}" stroke="${OUT}" stroke-width="0.9"/><circle cx="${f(100 - 13.5)}" cy="${f(hy)}" r="2.4" fill="${dark(hr, 0.2)}" opacity="0.6"/>`)
      back += skull(13) + path(shaggy(100, hy + 1, 12.5, 12.5, 14, 0.12, 2), S(id), 'none', 0) + shine(13)
      front += path(`M${f(100 - 8.5)} ${f(hy - 4)} Q${f(100 - 9)} ${f(hy - 15)} 100 ${f(hy - 16)} Q${f(100 + 9)} ${f(hy - 15)} ${f(100 + 8.5)} ${f(hy - 4)} Q100 ${f(hy - 6)} ${f(100 - 8.5)} ${f(hy - 4)} Z`, hr, OUT, 0.9)
      front += both(`<circle cx="98.4" cy="${f(hy - 14)}" r="0.7" fill="${OUT}"/>`)
      front += eyes(4.4, hy - 9.5, '#3a2010', 1.6)
      break
    }
    case 'spider': {
      back += skull(12) + path(shaggy(100, hy, 11.5, 11.5, 16, 0.14, 6), S(id), 'none', 0)
      back += line(`M100 ${f(hy - 4)} L100 ${f(hy + 9)} M95 ${f(hy + 2)} L105 ${f(hy + 2)}`, hr, 1.4, 'opacity="0.75"') + shine(12)
      front += both(path(taper([[100 - 3, hy - 10], [100 - 4.5, hy - 14], [100 - 3.5, hy - 18], [100 - 1.2, hy - 20]], 3.6, 0.8), dark(sk, 0.35), OUT, 0.6))
      const e = (x: number, y: number, r: number): string => `<circle cx="${f(100 - x)}" cy="${f(y)}" r="${r}" fill="#140c10" stroke="${OUT}" stroke-width="0.4"/><circle cx="${f(100 - x - r * 0.3)}" cy="${f(y - r * 0.3)}" r="${f(r * 0.35)}" fill="#ffffff" opacity="0.7"/>`
      front += both(e(3.2, hy - 9, 2.3) + e(7.6, hy - 7.5, 1.6) + e(9.6, hy - 3.5, 1.2) + e(6, hy - 3.6, 1))
      break
    }
    case 'skull': {
      back += skull(12.5) + shine(12.5)
      back += line(`M100 ${f(hy - 12)} L100 ${f(hy + 12)}`, dark(sk, 0.25), 0.7, 'opacity="0.6"')
      back += line(`M104 ${f(hy - 2)} l3 4 l-1 4`, dark(sk, 0.5), 0.7, 'opacity="0.8"')
      front += both(`<ellipse cx="${f(100 - 5)}" cy="${f(hy - 7.5)}" rx="3.3" ry="2.6" fill="#1a1410"/>`)
      front += `<path d="M98.6 ${f(hy - 11.5)} L101.4 ${f(hy - 11.5)} L100 ${f(hy - 9)} Z" fill="#1a1410"/>`
      let teeth = ''
      for (let i = -3; i <= 3; i++) teeth += `<rect x="${f(99.1 + i * 2.1)}" y="${f(hy - 15)}" width="1.8" height="2.6" rx="0.4" fill="${light(sk, 0.2)}" stroke="${OUT}" stroke-width="0.4"/>`
      front += teeth
      break
    }
    case 'leaf':
    case 'flower': {
      const flower = kind === 'flower'
      const n = flower ? 8 : 7
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (flower ? 0 : 0.35)
        const len = flower ? 12 : 13 + (i % 2) * 3
        const tip: Pt = [100 + Math.cos(a) * (11 + len), hy + Math.sin(a) * (11 + len)]
        const mid: Pt = [100 + Math.cos(a) * (11 + len * 0.5), hy + Math.sin(a) * (11 + len * 0.5)]
        const nx = -Math.sin(a) * (flower ? 6 : 4.5)
        const ny = Math.cos(a) * (flower ? 6 : 4.5)
        const b: Pt = [100 + Math.cos(a) * 8, hy + Math.sin(a) * 8]
        const leaf = `M${f(b[0])} ${f(b[1])} Q${f(mid[0] + nx)} ${f(mid[1] + ny)} ${f(tip[0])} ${f(tip[1])} Q${f(mid[0] - nx)} ${f(mid[1] - ny)} ${f(b[0])} ${f(b[1])} Z`
        back += rot(path(leaf, i % 2 ? H(id) : light(hr, 0.12), OUT, 0.8) + (flower ? '' : line(`M${f(b[0])} ${f(b[1])} L${f(tip[0])} ${f(tip[1])}`, dark(hr, 0.35), 0.6, 'opacity="0.7"')), 3 * wave(phase, i * 0.13), 100, hy)
      }
      back += skull(flower ? 10 : 12)
      if (flower) {
        let seeds = ''
        for (let i = 0; i < 14; i++) seeds += `<circle cx="${f(100 + Math.cos(i * 2.4) * Math.sqrt(i) * 2.2)}" cy="${f(hy + Math.sin(i * 2.4) * Math.sqrt(i) * 2.2)}" r="0.9" fill="${dark(sk, 0.4)}"/>`
        back += seeds
      } else {
        back += line(`M93 ${f(hy - 10)} Q91 ${f(hy)} 93 ${f(hy + 10)} M100 ${f(hy - 12)} L100 ${f(hy + 12)} M107 ${f(hy - 10)} Q109 ${f(hy)} 107 ${f(hy + 10)}`, dark(sk, 0.3), 0.8, 'opacity="0.7"')
        back += line(`M100 ${f(hy + 1)} q3 -4 1 -7`, dark(hr, 0.2), 1.6) + path(`M101 ${f(hy - 6)} q5 -3 7 1 q-5 2 -7 -1 Z`, light(hr, 0.2), OUT, 0.5)
      }
      back += shine(11)
      front += eyes(4.5, hy - (flower ? 7 : 8.5), '#1a1410', 1.3)
      break
    }
    case 'doll': {
      let yarn = ''
      for (let i = 0; i < 11; i++) {
        const a = Math.PI * (0.05 + (0.9 * i) / 10)
        yarn += `<circle cx="${f(100 + Math.cos(a) * 12.5)}" cy="${f(hy + Math.sin(a) * 12.5)}" r="3.4" fill="none" stroke="${hr}" stroke-width="2"/>`
      }
      back += skull(13) + yarn
      back += line(`M87.5 ${f(hy)} Q100 ${f(hy - 3)} 112.5 ${f(hy)}`, dark(sk, 0.45), 0.8, 'stroke-dasharray="1.6 1.4"')
      back += shine(13)
      const btn = (x: number): string => `<circle cx="${f(x)}" cy="${f(hy - 8)}" r="2.8" fill="#26222a" stroke="${OUT}" stroke-width="0.5"/><circle cx="${f(x - 0.8)}" cy="${f(hy - 8)}" r="0.45" fill="#c8c0b0"/><circle cx="${f(x + 0.8)}" cy="${f(hy - 8)}" r="0.45" fill="#c8c0b0"/>`
      front += btn(94.6) + btn(105.4)
      front += line(`M96 ${f(hy - 12.4)} L104 ${f(hy - 12.4)} M97 ${f(hy - 13.4)} l0 2 M100 ${f(hy - 13.4)} l0 2 M103 ${f(hy - 13.4)} l0 2`, '#4a2a2a', 0.6)
      break
    }
    case 'automaton': {
      back += skull(13, S(id))
      back += line(`M100 ${f(hy - 13)} L100 ${f(hy + 13)} M88 ${f(hy + 2)} Q100 ${f(hy - 1)} 112 ${f(hy + 2)}`, dark(sk, 0.45), 0.9)
      back += both(`<circle cx="${f(100 - 6)}" cy="${f(hy + 6)}" r="0.9" fill="${light(sk, 0.4)}" stroke="${OUT}" stroke-width="0.3"/><circle cx="${f(100 - 9)}" cy="${f(hy - 3)}" r="0.9" fill="${light(sk, 0.4)}" stroke="${OUT}" stroke-width="0.3"/>`)
      back += line(`M96 ${f(hy + 9)} L104 ${f(hy + 9)} M96.5 ${f(hy + 10.8)} L103.5 ${f(hy + 10.8)}`, dark(sk, 0.6), 0.9) + shine(13)
      const g = 0.75 + 0.2 * wave(phase, 0.4)
      front += `<path d="M${f(89.5)} ${f(hy - 6)} Q100 ${f(hy - 12.5)} ${f(110.5)} ${f(hy - 6)}" fill="none" stroke="${c.glow}" stroke-width="5" opacity="${f(g * 0.35)}" stroke-linecap="round"/>`
      front += `<path d="M${f(89.5)} ${f(hy - 6)} Q100 ${f(hy - 12.5)} ${f(110.5)} ${f(hy - 6)}" fill="none" stroke="${OUT}" stroke-width="3.2" stroke-linecap="round"/>`
      front += `<path d="M${f(90)} ${f(hy - 6.2)} Q100 ${f(hy - 12.4)} ${f(110)} ${f(hy - 6.2)}" fill="none" stroke="${light(c.glow, 0.4)}" stroke-width="1.7" opacity="${f(g)}" stroke-linecap="round"/>`
      break
    }
    case 'conrasu': {
      const g = 0.8 + 0.2 * wave(phase, 0.2)
      back += `<circle cx="100" cy="${f(hy)}" r="${f(15 * g)}" fill="url(#${id}or)" opacity="0.8"/>`
      back += `<circle cx="100" cy="${f(hy)}" r="6.5" fill="${light(c.glow, 0.5)}" stroke="${OUT}" stroke-width="0.6"/>`
      // five bark plates curving round the light, open at the front
      for (let i = 0; i < 5; i++) {
        const a0 = -Math.PI / 2 + 0.55 + i * 1.04
        const a1 = a0 + 0.86
        const p = (a: number, r: number): string => `${f(100 + Math.cos(a) * r)} ${f(hy + Math.sin(a) * r)}`
        back += path(`M${p(a0, 9)} A9 9 0 0 1 ${p(a1, 9)} L${p(a1, 15)} A15 15 0 0 0 ${p(a0, 15)} Z`, S(id), OUT, 1)
        back += line(`M${p(a0 + 0.2, 12)} A12 12 0 0 1 ${p(a1 - 0.2, 12)}`, dark(sk, 0.4), 0.7, 'opacity="0.7"')
      }
      break
    }
    case 'goloma': {
      back += both(path(taper([[100 - 7, hy + 6], [100 - 8, hy + 10], [100 - 8.5, hy + 14], [100 - 8, hy + 18]], 3.8, 0.8), `url(#${id}hn)`, OUT, 0.6))
      back += skull(13.5) + shine(13.5)
      const eye = (a: number, r: number, s: number): string => {
        const x = 100 + Math.cos(a) * r
        const y = hy + Math.sin(a) * r
        return `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(s)}" ry="${f(s * 0.75)}" fill="#f4ecd8" stroke="${OUT}" stroke-width="0.5"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.45)}" fill="#3a2a5a"/>`
      }
      for (let i = 0; i < 7; i++) front += eye(-Math.PI / 2 + (i - 3) * 0.42, 10, i === 3 ? 2.6 : 1.9)
      front += eye(-Math.PI / 2, 4.5, 1.6)
      break
    }
    case 'fleshwarp': {
      back += path(shaggy(100, hy, 13.5, 12.5, 9, 0.16, 7), S(id), OUT, 1.3)
      back += `<circle cx="107" cy="${f(hy + 5)}" r="4.6" fill="${dark(sk, 0.12)}" stroke="${OUT}" stroke-width="0.8"/>`
      back += line(`M91 ${f(hy + 4)} Q98 ${f(hy - 2)} 104 ${f(hy - 9)}`, '#3a1a1a', 0.9) + line(`M93 ${f(hy + 1.5)} l2 2.4 M96 ${f(hy - 1)} l2 2.4 M99 ${f(hy - 3.8)} l2 2.4 M102 ${f(hy - 6.6)} l2 2.4`, '#3a1a1a', 0.6) + shine(13)
      front += `<circle cx="94" cy="${f(hy - 7.5)}" r="3.1" fill="#e8d050" stroke="${OUT}" stroke-width="0.6"/><circle cx="94" cy="${f(hy - 7.5)}" r="1.4" fill="${OUT}"/>`
      front += `<circle cx="106.5" cy="${f(hy - 9.5)}" r="1.6" fill="#d8c8c0" stroke="${OUT}" stroke-width="0.5"/><circle cx="106.5" cy="${f(hy - 9.5)}" r="0.7" fill="${OUT}"/>`
      front += path(`M100 ${f(hy - 12)} Q102.5 ${f(hy - 16)} 101 ${f(hy - 19)} Q100.5 ${f(hy - 15)} 99 ${f(hy - 12.5)} Z`, '#ece2c8', OUT, 0.5)
      break
    }
  }
  return { back, ears, horns, front }
}

/** Ears on a human-like head: long goblin ears, or sea-folk fins. Pointed ears are drawn by people.ts. */
export function earsOf(kind: string, c: Colors, id: string, hy: number, phase: number): string {
  const flap = 1.2 * wave(phase, 0.3)
  if (kind === 'long') return both(path(`M${f(88)} ${f(hy - 4)} Q${f(76)} ${f(hy - 10 + flap)} ${f(62)} ${f(hy - 8 + flap)} Q${f(72)} ${f(hy + 4)} ${f(88)} ${f(hy + 6)} Z`, light(c.skin, 0.08), OUT, 1) + path(`M86 ${f(hy - 1)} Q76 ${f(hy - 6 + flap)} 67 ${f(hy - 6.5 + flap)} Q75 ${f(hy + 2)} 86 ${f(hy + 3)} Z`, '#c87a6a', 'none', 0, 'opacity="0.6"'))
  if (kind === 'fin') {
    let ribs = ''
    for (let i = 0; i < 4; i++) ribs += line(`M87.5 ${f(hy + i * 1.6 - 2)} L${f(76 - i)} ${f(hy - 5 + i * 4.5)}`, dark(c.hair, 0.2), 0.7, 'opacity="0.8"')
    return both(path(`M87.5 ${f(hy - 3)} Q78 ${f(hy - 9)} ${f(74)} ${f(hy - 6)} Q72 ${f(hy + 4)} ${f(76)} ${f(hy + 10)} Q82 ${f(hy + 7)} 87.5 ${f(hy + 4)} Z`, light(c.hair, 0.15), OUT, 0.8, 'opacity="0.92"') + ribs)
  }
  return ''
}

/** Tails, wings and a spider's legs: drawn first, under the cloak and body. X maps the body width. */
export function ancestryBehind(p: Parts, c: Colors, id: string, phase: number): string {
  const s: string[] = []
  // ---- a spider's eight legs and abdomen
  if (p.lower === 'spider') {
    const coat = `url(#${id}cv)`
    for (let i = 0; i < 4; i++) {
      const y0 = 104 + i * 9
      const ang = (-60 + i * 38) * (Math.PI / 180)
      const lift = 2 * wave(phase, i * 0.25)
      const knee: Pt = [100 - 34 - i * 2, y0 + Math.sin(ang) * 22 - 8 + lift]
      const foot: Pt = [100 - 62 - (i === 1 || i === 2 ? 6 : 0), y0 + Math.sin(ang) * 44 + lift]
      const leg = path(taper([[100 - 12, y0], [100 - 22, y0 - 4], [knee[0] + 6, knee[1] - 2], knee], 6, 4.6), coat, OUT, 0.9) + path(taper([knee, [knee[0] - 8, knee[1] + 2], [foot[0] + 6, foot[1] - 2], foot], 4.6, 1.6), coat, OUT, 0.9) + `<circle cx="${f(knee[0])}" cy="${f(knee[1])}" r="2.6" fill="${dark(ownCoat(c) ?? c.skin, 0.2)}" stroke="${OUT}" stroke-width="0.6"/>`
      s.push(both(leg))
    }
    s.push(`<ellipse cx="100" cy="152" rx="25" ry="30" fill="${coat}" stroke="${OUT}" stroke-width="1.5"/>`)
    s.push(path(`M100 132 L92 144 L100 156 L108 144 Z M100 160 L94 168 L100 176 L106 168 Z`, c.hair, OUT, 0.6, 'opacity="0.85"'))
    s.push(`<ellipse cx="93" cy="140" rx="5" ry="7" fill="#ffffff" opacity="0.12"/>`)
    s.push(path(shaggy(100, 152, 25, 30, 22, 0.05, 3), 'none', dark(ownCoat(c) ?? c.skin, 0.5), 0.6, 'opacity="0.5"'))
  }
  return s.join('') + ancestryTails(p, c, id, phase)
}

const WING_DROP = 16

/** Wings spread from the shoulder blades, drawn over the armour, cloak and back gear. */
export function ancestryWings(p: Parts, c: Colors, phase: number): string {
  const s: string[] = []
  if (p.wings === 'feathered' || p.wings === 'bat') {
    const flap = 4 * wave(phase, 0.1)
    const wc = ownCoat(c) ?? (p.wings === 'feathered' ? (p.head === 'bird' ? c.skin : c.hair) : dark(c.skin, 0.2))
    let w = ''
    if (p.wings === 'feathered') {
      // secondaries along the arm and primaries fanning from the wrist, under the coverts
      const feather = (root: Pt, ang: number, len: number, wd: number, shade: number): string => {
        const a = (ang * Math.PI) / 180
        const tip: Pt = [root[0] + Math.cos(a) * len, root[1] + Math.sin(a) * len]
        const m: Pt = [root[0] + Math.cos(a) * len * 0.5, root[1] + Math.sin(a) * len * 0.5]
        const nx = -Math.sin(a) * wd * 0.5
        const ny = Math.cos(a) * wd * 0.5
        const col = shade ? dark(wc, shade) : wc
        return path(`M${f(root[0] - nx * 0.6)} ${f(root[1] - ny * 0.6)} Q${f(m[0] - nx)} ${f(m[1] - ny)} ${f(tip[0])} ${f(tip[1])} Q${f(m[0] + nx)} ${f(m[1] + ny)} ${f(root[0] + nx * 0.6)} ${f(root[1] + ny * 0.6)} Z`, col, OUT, 0.7) + line(`M${f(root[0])} ${f(root[1])} L${f(m[0] + (tip[0] - m[0]) * 0.8)} ${f(m[1] + (tip[1] - m[1]) * 0.8)}`, light(col, 0.3), 0.6, 'opacity="0.6"')
      }
      for (let i = 0; i < 5; i++) w += feather([78 - i * 6.5, 100 - i * 1.6], 100 + i * 4, 20 + i, 8, i % 2 ? 0.12 : 0)
      for (let i = 0; i < 6; i++) w += feather([47 - i * 1.5, 95 + i * 0.6], 125 + i * 11, 30 - i * 1.2, 8, i % 2 ? 0 : 0.12)
      w += path(`M86 96 Q70 84 52 87 Q36 90 30 98 Q42 100 52 102 Q68 106 86 108 Z`, light(wc, 0.06), OUT, 1.2)
      w += path(`M84 99 Q68 91 52 93 Q44 94 40 98 Q54 100 84 104 Z`, dark(wc, 0.1), 'none', 0, 'opacity="0.6"')
      w += line('M86 97 Q70 86 52 88 Q38 91 31 98', light(wc, 0.3), 1.2, 'opacity="0.6"')
    } else {
      w += path('M86 98 L52 80 L28 88 Q36 96 34 104 Q44 102 48 112 Q58 106 64 116 Q72 108 86 112 Z', wc, OUT, 1.3)
      w += line('M86 100 L52 81 M52 81 L34 102 M52 81 L48 111 M52 81 L64 115', dark(wc, 0.4), 1.4)
    }
    s.push(both(rot(w, -flap, 86, 104)))
  } else if (p.wings === 'insect') {
    const flut = 1 + 0.08 * wave(phase * 3)
    const wing = (ang: number, len: number, wid: number): string => {
      const g = `<ellipse cx="${f(100 - 8 - len / 2)}" cy="104" rx="${f(len / 2)}" ry="${wid}" fill="${light(c.glow, 0.3)}" fill-opacity="0.38" stroke="${light(c.glow, 0.1)}" stroke-width="0.9"/>` + line(`M${f(100 - 8)} 104 L${f(100 - 8 - len)} 104 M${f(100 - 8 - len * 0.3)} 104 l-6 ${f(wid * 0.6)} M${f(100 - 8 - len * 0.55)} 104 l-6 ${f(-wid * 0.6)} M${f(100 - 8 - len * 0.75)} 104 l-5 ${f(wid * 0.5)}`, light(c.glow, 0.1), 0.5, 'opacity="0.7"')
      return rot(`<g transform="translate(92 104) scale(${f(flut)} 1) translate(-92 -104)">${g}</g>`, ang, 92, 104)
    }
    s.push(both(wing(-22, 50, 9) + wing(18, 44, 8)))
  }
  // rooted at the shoulder blades, well below the neck
  return s.length ? `<g transform="translate(0 ${WING_DROP})">${s.join('')}</g>` : ''
}

function ancestryTails(p: Parts, c: Colors, id: string, phase: number): string {
  const s: string[] = []
  const sway = 6 * wave(phase, 0.15)
  // ---- tails, from the small of the back
  const tb: Pt = [100, 120]
  const curve = (len: number, bend = 1): [Pt, Pt, Pt, Pt] => [tb, [100 + sway * 0.3, tb[1] + len * 0.35], [100 - 8 * bend + sway, tb[1] + len * 0.7], [100 + 5 * bend + sway * 1.4, tb[1] + len]]
  switch (p.tail) {
    case 'cat': {
      const t = curve(56)
      s.push(path(taper(t, 7.5, 4.6), `url(#${id}s)`, OUT, 1))
      s.push(path(taper(splitEnd(t, 0.72), 5, 4.4), c.hair, OUT, 0.8))
      break
    }
    case 'fox': {
      const n = p.tails
      for (let i = 0; i < n; i++) {
        const ang = n === 1 ? 0 : (i - (n - 1) / 2) * Math.min(18, 100 / n)
        const wd = n > 3 ? 10 : n > 1 ? 12 : 15
        const t = curve(n > 1 ? 44 : 48, n > 1 ? 0.4 : 1)
        const tipC = splitEnd(t, 0.7)
        const one = path(taper(t, wd * 0.55, wd), `url(#${id}s)`, OUT, 1) + path(taper([tipC[0], tipC[1], tipC[3], [tipC[3][0] + (tipC[3][0] - tipC[2][0]) * 0.5, tipC[3][1] + 7]], wd * 0.98, 1.5), '#f2ece0', OUT, 0.8)
        s.push(rot(one, ang + wave(phase, 0.2 + i * 0.1) * 3, 100, 120))
      }
      break
    }
    case 'rat':
      s.push(path(taper([tb, [100 + sway * 0.4, 146], [86 + sway, 166], [104 + sway * 1.6, 186]], 5.5, 1.2), '#d8a8a0', OUT, 0.8))
      s.push(line(`M100 128 l3 0 M99 136 l3 0 M96 146 l3 0`, dark('#d8a8a0', 0.3), 0.6, 'opacity="0.6"'))
      break
    case 'lizard':
    case 'kobold': {
      const big = p.tail === 'lizard'
      const t: [Pt, Pt, Pt, Pt] = [[100, 116], [100 + sway * 0.4, 142], [100 - 6 + sway, 162], [100 + 4 + sway * 1.5, big ? 186 : 178]]
      s.push(path(taper(t, big ? 20 : 12, 2), `url(#${id}s)`, OUT, 1.1) + path(taper(t, big ? 20 : 12, 2), `url(#${id}as)`, 'none', 0))
      if (big) for (let i = 1; i < 6; i++) {
        const q = i / 6
        const x = (1 - q) ** 3 * t[0][0] + 3 * (1 - q) ** 2 * q * t[1][0] + 3 * (1 - q) * q * q * t[2][0] + q ** 3 * t[3][0]
        const y = (1 - q) ** 3 * t[0][1] + 3 * (1 - q) ** 2 * q * t[1][1] + 3 * (1 - q) * q * q * t[2][1] + q ** 3 * t[3][1]
        s.push(`<path d="M${f(x - 2)} ${f(y)} L${f(x)} ${f(y - 3.5)} L${f(x + 2)} ${f(y)} Z" fill="${c.hair}" stroke="${OUT}" stroke-width="0.4"/>`)
      }
      break
    }
    case 'bull': {
      const t = curve(44)
      s.push(path(taper(t, 4, 2.4), dark(c.skin, 0.1), OUT, 0.8))
      s.push(path(shaggy(t[3][0], t[3][1] + 2, 4, 5.5, 9, 0.3, 2), c.hair, OUT, 0.7))
      break
    }
    case 'monkey': {
      const end: Pt = [108 + sway, 178]
      s.push(path(taper([tb, [100 + sway * 0.3, 148], [116 + sway, 160], end], 5.5, 3.6), `url(#${id}s)`, OUT, 0.9))
      s.push(`<path d="M${f(end[0])} ${f(end[1])} q6 4 2 9 q-5 3 -8 -2 q-1 -4 3 -4" fill="none" stroke="${OUT}" stroke-width="5.2" stroke-linecap="round"/><path d="M${f(end[0])} ${f(end[1])} q6 4 2 9 q-5 3 -8 -2 q-1 -4 3 -4" fill="none" stroke="${c.skin}" stroke-width="3.4" stroke-linecap="round"/>`)
      break
    }
    case 'feathers': {
      for (let i = -2; i <= 2; i++) {
        const a = (i * 13 + sway * 0.4) * (Math.PI / 180)
        const len = 40 - Math.abs(i) * 4
        const tip: Pt = [100 + Math.sin(a) * len, 122 + Math.cos(a) * len]
        const mid: Pt = [100 + Math.sin(a) * len * 0.55, 122 + Math.cos(a) * len * 0.55]
        const nx = Math.cos(a) * 4.5
        const ny = -Math.sin(a) * 4.5
        const fd = `M100 122 Q${f(mid[0] + nx)} ${f(mid[1] + ny)} ${f(tip[0])} ${f(tip[1])} Q${f(mid[0] - nx)} ${f(mid[1] - ny)} 100 122 Z`
        s.push(path(fd, i % 2 ? dark(c.skin, 0.1) : `url(#${id}s)`, OUT, 0.8) + line(`M100 122 L${f(tip[0])} ${f(tip[1])}`, c.hair, 0.8, 'opacity="0.8"'))
      }
      break
    }
    case 'hyena': {
      const t = curve(26)
      s.push(path(taper(t, 9, 6), c.hair, OUT, 0.9) + path(shaggy(t[3][0], t[3][1], 4.5, 5, 9, 0.25, 1), c.hair, OUT, 0.6))
      break
    }
    case 'dog': {
      s.push(path(taper([tb, [104 + sway, 132], [114 + sway, 136], [112 + sway, 128]], 7, 4), `url(#${id}s)`, OUT, 0.9))
      break
    }
  }
  return s.join('')
}

/** The end of a cubic curve from t0 to 1 (de Casteljau), as a curve of its own. */
function splitEnd(c: [Pt, Pt, Pt, Pt], t0: number): [Pt, Pt, Pt, Pt] {
  const L = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  const ab = L(c[0], c[1], t0)
  const bc = L(c[1], c[2], t0)
  const cd = L(c[2], c[3], t0)
  const abc = L(ab, bc, t0)
  const bcd = L(bc, cd, t0)
  return [L(abc, bcd, t0), bcd, cd, c[3]]
}

/** A person (scaled) standing up out of a headless horse's body: a centaur. */
export function centaurOf(person: Drawn, c: Colors, phase: number): Drawn {
  const coat = c.coat ?? '#7a4a24'
  const hc: Colors = { ...ANIMAL_PRESETS.bay, body: coat, back: dark(coat, 0.35), belly: light(coat, 0.3), mark: dark(coat, 0.5), eye: '#2a1c12' }
  hc.back = c.hair ?? hc.back
  const horse = drawAnimal(hc, { kind: 'horse', headless: true }, phase)
  const F = horseFrame()
  // The rider's half stands over the horse's chest, a little forward, so the forelegs and the long back show.
  const k = 0.74
  const at = F.top - 8
  const sit = (svg: string): string => `<g transform="translate(100 ${f(at)}) scale(${k}) translate(-100 -100)">${svg}</g>`
  // Where the waist rises out of the chest: a rounded fold of the coat, lit like the horse, with a ragged edge of hair.
  const wy = F.top + 4
  const fold: [number, number, number][] = [[100, wy - 12, 4], [100, wy - 7, F.wid * 0.62], [100, wy + 1, F.wid * 0.78], [100, wy + 8, F.wid * 0.66], [100, wy + 13, 6]]
  const defs = `<radialGradient id="cnf" cx="42%" cy="40%" r="62%"><stop offset="0" stop-color="${light(coat, 0.28)}"/><stop offset="0.6" stop-color="${coat}"/><stop offset="1" stop-color="${dark(coat, 0.4)}"/></radialGradient>`
  const join =
    path(tube(fold, { jag: 1.4, seed: 4, from: 0.3, to: 1 }), 'url(#cnf)', OUT, 1.1) +
    furStrokes(furPoints(fold, 22, 6, { fan: 1.2 }), 4, dark(coat, 0.4), 0.8, 0.55)
  return {
    defs: horse.defs + person.defs + defs,
    under: person.under ? sit(person.under) : undefined,
    body: horse.body + join + sit(person.body),
    shadow: (horse.shadow ?? horse.body) + sit(person.body)
  }
}
