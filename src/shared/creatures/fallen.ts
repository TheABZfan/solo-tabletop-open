/**
 * What a creature leaves on the ground. Every sprite has a fallen picture made from its own drawing: people and
 * two-legged monsters sprawl with their gear dropped beside them, four-legged animals lie on their side (they lay
 * themselves down, see pose.ts), and any other shape slumps. What has no body to lie down ends its own way: a slime
 * runs out into a puddle, a ghost thins to a wisp, a fire burns down to embers, stone falls to rubble.
 */

import { OUT, dark, f, light, line, path, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { rng, smooth } from './furKit'
import { drawLying } from './pose'
import { BLEED_LOOKS, bleedOf, bleedShades, type Bleed } from '../bleed'

export type FallenPose = 'dead' | 'down'
type Ending = 'lie' | 'slump' | 'puddle' | 'wisp' | 'embers' | 'rubble' | 'gust' | 'water' | 'wreck'

/** Templates whose drawings lay themselves down. */
const LIES = new Set(['person', 'giant', 'troll', 'yeti', 'mummy', 'balor', 'demon', 'devil', 'imp', 'mercenary-fiend', 'tentacled-psion', 'lich', 'death-knight', 'angel', 'animal'])

/** Animals with no side to lie on. */
const NO_SIDE = new Set(['bat', 'bird', 'snake', 'crocodile', 'beetle', 'frog'])

/** How this creature ends up on the ground; one that is only unconscious keeps its body. */
export function endingOf(template: string, o: Opts, pose: FallenPose = 'dead'): Ending {
  const kind = String(o.kind ?? '')
  const beastBody = template === 'person' && (['centaur', 'anadi'].includes(String(o.ancestry)) || ['horse', 'spider'].includes(String(o.lower)))
  const lie: Ending = LIES.has(template) && !beastBody && !(template === 'animal' && NO_SIDE.has(kind)) ? 'lie' : 'slump'
  if (template === 'vehicle' || template === 'boat') return 'wreck'
  if (template === 'drawn') return pose === 'down' ? 'slump' : ((o.ending as Ending | undefined) ?? 'slump')
  if (pose === 'down') return lie
  if (template === 'ooze' || template === 'gelatinous-cube') return 'puddle'
  if (template === 'spirit' || template === 'wisp') return 'wisp'
  if (template === 'flameskull') return 'embers'
  if (template === 'elemental') return kind === 'water' ? 'water' : kind === 'air' ? 'gust' : kind === 'earth' ? 'rubble' : 'embers'
  if (template === 'xorn' || (template === 'construct' && ['stone', 'clay', 'gargoyle', 'sphere', 'cube'].includes(kind))) return 'rubble'
  return lie
}

/** An uneven round blot. */
function blob(cx: number, cy: number, rx: number, ry: number, seed: number, wild = 0.2): string {
  const pts: Pt[] = []
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2
    const k = 1 + wild * (Math.sin(a * 2 + seed) * 0.45 + Math.sin(a * 3 + seed * 2.3) * 0.5 + Math.sin(a * 5 + seed * 3.1) * 0.42)
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k])
  }
  return smooth(pts)
}

function pool(col: string, k = 1): string {
  const drops = [[166, 58, 5], [44, 156, 4.4], [172, 148, 3], [38, 62, 3.4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}" opacity="0.8"/>`).join('')
  return `<path d="${blob(104, 104, 54 * k, 48 * k, 3, 0.26)}" fill="${col}" opacity="0.8"/><path d="${blob(118, 116, 38 * k, 32 * k, 5)}" fill="${light(col, 0.08)}" opacity="0.6"/>${drops}`
}

/** Chips and splinters lying about the body, thickest close to it. */
function litter(b: Bleed): string {
  const [a, lit, low, pale] = bleedShades(b)
  const r = rng(23)
  let s = `<path d="${blob(102, 106, 60, 50, 4, 0.3)}" fill="${a}" opacity="0.2"/>`
  for (let i = 0; i < 26; i++) {
    const turn = i * 2.39996 + r() * 0.6
    const d = 48 + 38 * Math.sqrt(r())
    const q = 3 + r() * 4
    const at = `transform="translate(${f(100 + Math.cos(turn) * d)} ${f(102 + Math.sin(turn) * d * 0.94)}) rotate(${f(r() * 360)}) scale(${f(q / 4)})"`
    const shape = b.kind === 'wood' || b.kind === 'bone' ? 'M-8 -1.4 L5 -2.2 L9 0 L4 1.8 L-7 2 Z' : b.kind === 'frost' ? 'M-6 0 L0 -2.6 L8 0 L0 2.6 Z' : 'M-4 -2.6 L1 -4 L4.6 -0.6 L2.4 3.4 L-3.2 3 Z'
    s += path(shape, [lit, a, low, pale][i % 4], OUT, 1.2, at)
  }
  return s
}

/** What is left on the floor round the dead: a pool, a litter of chips, a little dust, or nothing. */
export function stain(b: Bleed, k = 1): string {
  const { form, shine } = BLEED_LOOKS[b.kind]
  const col = bleedShades(b)[0]
  if (form === 'bits') return litter(b)
  if (b.kind === 'dust') return `<path d="${blob(102, 106, 62 * k, 52 * k, 3, 0.28)}" fill="${col}" opacity="0.45"/><path d="${blob(108, 112, 42 * k, 34 * k, 5, 0.3)}" fill="${light(col, 0.2)}" opacity="0.4"/>`
  if (form !== 'wet') return ''
  // What isn't blood catches the light, so black oil doesn't look like a shadow.
  return pool(col, k) + (b.kind === 'blood' || b.kind === 'old-blood' ? '' : line(`M${f(100 - 44 * k)} ${f(104 - 14 * k)} Q${f(100 - 36 * k)} ${f(104 - 36 * k)} ${f(100 - 12 * k)} ${f(104 - 41 * k)} M${f(100 + 24 * k)} ${f(104 + 38 * k)} Q${f(100 + 42 * k)} ${f(104 + 28 * k)} ${f(100 + 48 * k)} ${f(104 + 8 * k)}`, shine, 2.8, 'opacity="0.7" stroke-linecap="round"'))
}

/** Slime or water run out flat: a wide pool, thicker at its middle, with bubbles and stray drops. */
function puddle(col: string, core: string, water: boolean): Drawn {
  const r = rng(water ? 21 : 9)
  const at = (far: number): Pt => { const a = r() * Math.PI * 2; const d = far * Math.sqrt(r()); return [100 + Math.cos(a) * d, 104 + Math.sin(a) * d * 0.85] }
  let s = path(blob(100, 104, 74, 62, water ? 7 : 2, 0.3), col, dark(col, 0.55), 1.6, `opacity="${water ? 0.62 : 0.86}"`)
  s += `<path d="${blob(96, 100, 54, 43, 4, 0.24)}" fill="${light(col, 0.16)}" opacity="0.55"/><path d="${blob(104, 108, 28, 21, 6, 0.25)}" fill="${water ? light(col, 0.4) : dark(col, 0.25)}" opacity="0.55"/>`
  for (let i = 0; i < (water ? 7 : 14); i++) {
    const [x, y] = at(52)
    const q = 2 + r() * 4.4
    s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(q)}" fill="${light(col, 0.3)}" fill-opacity="0.5" stroke="${dark(col, 0.4)}" stroke-width="0.9"/><circle cx="${f(x - q * 0.3)}" cy="${f(y - q * 0.35)}" r="${f(q * 0.3)}" fill="#fff" opacity="0.7"/>`
  }
  s += line('M44 86 Q62 58 96 54 M128 58 Q146 66 154 82', '#ffffff', 3, 'opacity="0.35"')
  if (!water) s += `<path d="${blob(112, 98, 9, 7, 3)}" fill="${core}" opacity="0.55" stroke="${dark(col, 0.5)}" stroke-width="1"/>`
  for (const [x, y, q] of [[22, 74, 5], [178, 126, 6], [160, 40, 4], [52, 176, 5], [30, 140, 3]] as const) s += `<circle cx="${x}" cy="${y}" r="${q}" fill="${col}" stroke="${dark(col, 0.5)}" stroke-width="1" opacity="0.85"/>`
  return { defs: '', body: '', under: s }
}

/** The last of a ghost: thin curls of its light drifting up from a scrap of shroud. */
function wisp(col: string, glow: string): Drawn {
  const curl = (x: number, y: number, k: number, flip: number, o: number): string =>
    [9, 4.5, 1.6].map((w, i) => line(`M${x} ${y} q${-16 * flip * k} ${-18 * k} ${4 * flip * k} ${-32 * k} q${18 * flip * k} ${-12 * k} ${2 * flip * k} ${-28 * k} q${-10 * flip * k} ${-8 * k} ${3 * flip * k} ${-14 * k}`, i === 2 ? '#ffffff' : i ? glow : col, w * k, `opacity="${f(o * (0.35 + i * 0.25) * 10) / 10}" stroke-linecap="round"`)).join('')
  return {
    defs: `<radialGradient id="flw"><stop offset="0" stop-color="${glow}" stop-opacity="0.55"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>`,
    body: '',
    under:
      `<circle cx="100" cy="106" r="66" fill="url(#flw)"/><path d="${blob(100, 126, 44, 22, 8, 0.4)}" fill="${col}" opacity="0.4"/><path d="${blob(96, 124, 26, 12, 3, 0.4)}" fill="${dark(col, 0.35)}" opacity="0.4"/>` +
      curl(84, 128, 1, 1, 0.9) + curl(112, 122, 1.15, -1, 0.9) + curl(98, 134, 0.7, -1, 0.7) + curl(132, 132, 0.6, 1, 0.6) + curl(66, 124, 0.55, -1, 0.6)
  }
}

/** A burnt-out fire: ash, charred lumps, embers still glowing and one last flame. */
function embers(fire: string, core: string, skull?: string): Drawn {
  const r = rng(17)
  let s = `<path d="${blob(100, 106, 66, 54, 4, 0.28)}" fill="#1a1512" opacity="0.72"/><path d="${blob(100, 106, 46, 36, 7, 0.26)}" fill="#4a443e" opacity="0.8"/><circle cx="100" cy="106" r="52" fill="url(#fle)"/>`
  let b = ''
  for (let i = 0; i < 26; i++) {
    const a = i * 2.39996 + r() * 0.5
    const d = 14 + 42 * Math.sqrt((i + 0.5) / 26)
    const x = 100 + Math.cos(a) * d
    const y = 106 + Math.sin(a) * d * 0.8
    const q = 3 + r() * 6
    if (i % 2) b += path(blob(x, y, q * 1.2, q, i, 0.35), i % 4 === 1 ? '#2a221d' : '#3a302a', OUT, 0.9) + line(`M${f(x - q * 0.6)} ${f(y)} l${f(q * 0.7)} ${f(-q * 0.3)} l${f(q * 0.5)} ${f(q * 0.5)}`, fire, 1.5)
    else s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(1.2 + r() * 2)}" fill="${i % 4 ? core : fire}"/>`
  }
  if (skull) b += path('M80 92 Q78 70 100 68 Q122 70 120 92 Q119 104 112 106 L110 114 L90 114 L88 106 Q81 104 80 92 Z', skull, OUT, 1.6) + `<ellipse cx="91" cy="93" rx="6" ry="7" fill="${OUT}"/><ellipse cx="109" cy="93" rx="6" ry="7" fill="${OUT}"/>` + line('M104 69 L99 80 L106 86 M95 108 L95 114 M100 108 L100 114 M105 108 L105 114', OUT, 1.3)
  else b += path('M92 108 Q84 92 97 78 Q97 88 104 82 Q115 96 108 108 Q100 114 92 108 Z', fire, 'none', 0, 'opacity="0.95"') + path('M96 107 Q93 98 100 90 Q107 99 104 107 Q100 110 96 107 Z', core, 'none', 0)
  return { defs: `<radialGradient id="fle"><stop offset="0" stop-color="${fire}" stop-opacity="0.6"/><stop offset="1" stop-color="${fire}" stop-opacity="0"/></radialGradient>`, body: b, under: s }
}

/** Stone that has lost whatever moved it: a heap of broken blocks and chips. */
function rubble(col: string, trim: string): Drawn {
  const r = rng(31)
  const stones: { x: number; y: number; q: number }[] = []
  for (let i = 0; i < 30; i++) {
    const a = i * 2.39996
    const d = 62 * Math.sqrt((i + 0.5) / 30)
    stones.push({ x: 100 + Math.cos(a) * d, y: 104 + Math.sin(a) * d * 0.82, q: (20 - d * 0.22) * (0.7 + r() * 0.5) })
  }
  let s = ''
  for (const { x, y, q } of stones.reverse()) {
    const n = 5 + Math.floor(r() * 2)
    const turn = r() * 6
    const pts = Array.from({ length: n }, (_, i): Pt => [x + Math.cos(turn + (i / n) * Math.PI * 2) * q * (0.8 + r() * 0.35), y + Math.sin(turn + (i / n) * Math.PI * 2) * q * (0.75 + r() * 0.3)])
    const tone = r()
    const base = tone > 0.86 ? trim : tone > 0.45 ? col : dark(col, 0.18)
    s += path(`M${pts.map((p) => `${f(p[0])} ${f(p[1])}`).join(' L')} Z`, base, OUT, 1.3)
    // a lit facet toward the upper left
    s += path(`M${pts.map((p) => `${f(x - q * 0.16 + (p[0] - x) * 0.55)} ${f(y - q * 0.18 + (p[1] - y) * 0.55)}`).join(' L')} Z`, light(base, 0.28), 'none', 0, 'opacity="0.75"')
  }
  return { defs: '', body: s, under: `<path d="${blob(100, 108, 78, 62, 5, 0.18)}" fill="${dark(col, 0.45)}" opacity="0.45"/>` }
}

/** Still air: a few fading swirls of dust and what the wind was carrying. */
function gust(col: string, bits: string): Drawn {
  const ring = (k: number, turn: number, o: number): string => `<path d="M${100 - 60 * k} 106 A${60 * k} ${44 * k} 0 1 1 ${100 + 20 * k} ${106 + 41 * k}" fill="none" stroke="${col}" stroke-width="${f(7 * k)}" stroke-linecap="round" opacity="${o}" transform="rotate(${turn} 100 106)"/>`
  const r = rng(5)
  let s = `<path d="${blob(100, 106, 62, 46, 6, 0.3)}" fill="${light(col, 0.2)}" opacity="0.28"/>` + ring(1, 20, 0.4) + ring(0.7, 150, 0.5) + ring(0.42, 260, 0.55)
  let b = ''
  for (let i = 0; i < 14; i++) {
    const a = r() * 6.3
    const d = 20 + r() * 46
    b += path('M-5 0 Q0 -4 6 0 Q0 4 -5 0 Z', i % 3 ? bits : light(bits, 0.3), OUT, 0.7, `transform="translate(${f(100 + Math.cos(a) * d)} ${f(106 + Math.sin(a) * d * 0.8)}) rotate(${f(r() * 360)}) scale(${f(0.7 + r() * 0.7)})"`)
  }
  return { defs: '', body: b, under: s }
}

/** Splintered boards round something broken. */
function boards(wood: string): string {
  return [[34, 60, 24], [168, 74, -38], [160, 158, 62], [40, 160, -20], [104, 182, 8]]
    .map(([x, y, a], i) => path('M-17 -3.6 L12 -4 L17 -1.4 L13 0.4 L18 3.4 L-15 4 L-12 0.6 Z', i % 2 ? dark(wood, 0.2) : wood, OUT, 1.1, `transform="translate(${x} ${y}) rotate(${a})"`))
    .join('')
}

/** Bends and flattens a drawing unevenly, so a body whose shape can't lie down still looks as if it dropped. */
const SLUMP =
  `<filter id="cs-slump" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.011" numOctaves="1" seed="8"/><feDisplacementMap in="SourceGraphic" scale="58" xChannelSelector="R" yChannelSelector="G"/></filter>`
/** Life gone out of the colours. */
const PALE = `<filter id="cs-pale" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0.62 0.22 0.06 0 -0.03  0.13 0.71 0.06 0 -0.03  0.13 0.22 0.55 0 -0.02  0 0 0 1 0"/></filter>`

const wrapped = (inner: string, attrs: string): string => (inner ? `<g ${attrs}>${inner}</g>` : '')

/** A creature on the ground. `draw` draws it standing, at rest; `bleed` is what it bleeds, when more than its picture is known. */
export function fallenOf(template: string, c: Colors, o: Opts, pose: FallenPose, draw: () => Drawn, bleed?: Bleed): Drawn {
  const end = endingOf(template, o, pose)
  const slot = (...names: string[]): string => names.map((n) => c[n]).find(Boolean) ?? Object.values(c)[0] ?? '#6a6a6a'
  if (end === 'puddle') return puddle(slot('slime', 'jelly'), slot('core'), false)
  if (end === 'water') return puddle(slot('main'), slot('light'), true)
  if (end === 'wisp') return wisp(slot('shroud', 'glow'), slot('glow', 'core'))
  if (end === 'embers') return template === 'flameskull' ? embers(slot('fire'), slot('core'), slot('bone')) : embers(slot('main'), slot('light', 'core'))
  if (end === 'rubble') return rubble(slot('hide', 'body', 'main'), slot('gem', 'trim', 'light'))
  if (end === 'gust') return gust(slot('main'), slot('dark'))
  const d = drawLying(draw)
  const tint = pose === 'dead' ? 'filter="url(#cs-pale)"' : ''
  // A broken cart has its boards about it.
  const under = pose === 'dead' && end !== 'wreck' ? stain(bleed ?? bleedOf({ template, options: o, colors: c }), end === 'lie' ? 1 : 1.2) : ''
  if (end === 'lie') return { defs: PALE + d.defs, body: tint ? wrapped(d.body, tint) : d.body, under }
  if (end === 'wreck') return { defs: PALE + d.defs, body: wrapped(d.body, `${tint} transform="rotate(7 100 100) scale(0.98 1)"`) + boards(slot('body', 'wood', 'hull')), under }
  // Glows go out with the life; the body sags to one side.
  return { defs: SLUMP + PALE + d.defs, body: wrapped(wrapped(d.body, 'filter="url(#cs-slump)"'), `${tint} transform="translate(100 100) rotate(11) scale(1.03 0.95) translate(-100 -100)"`), under }
}
