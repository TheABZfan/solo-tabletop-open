/**
 * The big plain beasts seen from above: apes and baboons, elephants, mammoths, rhinoceroses, hippopotamuses.
 * All original.
 */

import { OUT, both, dark, f, light, line, path, radial, taper, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { furPoints, furStrokes, tube, type Station } from './furKit'
import { walking } from './gait'
import { blot, soft, vol } from './volume'

const S = (p: [number, number, number][]): Station[] => p

function ape(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'ap'
  const baboon = o.kind === 'baboon'
  const sw = 3 * wave(ph)
  const bodySt = S([[100, 66, 22], [100, 76, 40], [100, 88, 44], [100, 102, 37], [100, 118, 31], [100, 134, 27], [100, 146, 14]])
  // on its knuckles: long forearms down beside the head, fists on the ground, the hind feet flat under the hips
  const arm = (dy: number): string => path(taper([[72, 96], [60, 92], [57, 78], [67, 64 + dy]], 32, 19), `url(#${id}g)`, OUT, 1.5) + furStrokes(furPoints(S([[63, 88, 10], [60, 78, 10], [65, 70, 7]]), 20, 2), 7, dark(c.fur, 0.5), 1.2, 0.6) + `<ellipse cx="68" cy="${f(59 + dy)}" rx="9.6" ry="7.4" fill="${c.skin}" stroke="${OUT}" stroke-width="1.2"/>` + [61.4, 65.8, 70.2, 74.6].map((x, i) => `<ellipse cx="${x}" cy="${f(53.6 + dy + (i === 0 || i === 3 ? 1 : 0))}" rx="2.7" ry="2.9" fill="${light(c.skin, 0.14)}" stroke="${OUT}" stroke-width="0.8"/>`).join('')
  const arms = arm(sw * 0.5 - 4) + `<g transform="translate(200 0) scale(-1 1)">${arm(4 - sw * 0.5)}</g>`
  const legs = walking(null, { root: [76, 134], foot: [70, 147], w: [26, 15] }, { fill: `url(#${id}h)`, skin: c.fur, claw: c.skin, toes: 5, nail: 0, fur: dark(c.fur, 0.5) }, ph)
  const body = path(tube(bodySt, { jag: 1.8, seed: 6, from: 0.1, to: 0.95 }), `url(#${id}g)`, OUT, 1.6)
  const silver = baboon ? '' : [1, 0.82, 0.62].map((k) => path(tube(S([[100, 118 - 24 * k, 6 * k], [100, 118 - 17 * k, 22 * k], [100, 116, 29 * k], [100, 118 + 12 * k, 22 * k], [100, 118 + 19 * k, 6 * k]]), { jag: 3, seed: 2 }), c.back, 'none', 0, 'opacity="0.3"')).join('')
  const marks = silver + blot(id, 'l', 80, 82, 24, 13) + blot(id, 'd', 126, 98, 18, 26) + furStrokes(furPoints(bodySt, 80, 5, { fan: 1 }), 8, dark(c.fur, 0.55), 1.2, 0.6) + furStrokes(furPoints(bodySt, 34, 9, { fan: 1 }).filter((p) => p.v < 0.1), 7, light(c.fur, 0.35), 1, 0.55)
  const head = `<ellipse cx="100" cy="62" rx="18" ry="19" fill="url(#${id}h)" stroke="${OUT}" stroke-width="1.5"/>` + line('M100 50 L100 78', dark(c.fur, 0.5), 3.5, 'opacity="0.6"') + path('M87 51 Q100 42 113 51 Q113 56 100 55 Q87 56 87 51 Z', c.skin, OUT, 1.1) + `<ellipse cx="100" cy="44" rx="9" ry="5.4" fill="${light(c.skin, 0.1)}" stroke="${OUT}" stroke-width="1"/>` + both(`<circle cx="96.8" cy="42.6" r="1.4" fill="#0e0a08"/>` + `<ellipse cx="82" cy="62" rx="3.4" ry="5" fill="${c.skin}" stroke="${OUT}" stroke-width="0.9"/>` + `<circle cx="93" cy="50.4" r="1.6" fill="#e8a83a"/>`)
  const ruffSt = S([[100, 48, 14], [100, 56, 25], [100, 68, 31], [100, 82, 24], [100, 92, 8]])
  const ruff = baboon ? path(tube(ruffSt, { jag: 3.6, seed: 9 }), c.back, OUT, 1.3) + furStrokes(furPoints(ruffSt, 46, 3, { fan: 1.2 }), 9, dark(c.back, 0.35), 1.2, 0.6) : ''
  const snout = baboon ? path(tube(S([[100, 30, 5], [100, 35, 7], [100, 44, 7.4], [100, 51, 5]])), c.skin, OUT, 1.1) + line('M100 33 L100 50', '#c8483a', 3) + both(line('M95.4 36 L95 48', '#7ab0d8', 1.6) + `<circle cx="97.6" cy="31.6" r="1" fill="#0e0a08"/>`) : ''
  const tail = baboon ? path(taper([[100, 142], [102, 158], [112 + sw, 166], [108 + sw, 182]], 7, 4), c.fur, OUT, 1) + `<ellipse cx="${f(108 + sw)}" cy="183" rx="4" ry="5.5" fill="${dark(c.fur, 0.35)}"/>` : ''
  const front = ruff + head + snout
  return { defs: vol(`${id}g`, c.fur, 54, 146) + radial(`${id}h`, c.fur, { lift: 0.35 }) + soft(id), body: tail + legs + arms + body + marks + front, shadow: tail + legs + arms + body + front }
}

function elephant(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'el'
  const woolly = o.kind === 'mammoth'
  const ear = (woolly ? 2 : 5) * wave(ph, 0.1)
  const bodySt = S([[100, 72, 22], [100, 84, 33], [100, 102, 39], [100, 122, 40], [100, 142, 36], [100, 158, 24], [100, 165, 8]])
  const leg = (y: number): string => `<ellipse cx="64" cy="${y}" rx="11.5" ry="13" fill="${dark(c.skin, 0.25)}" stroke="${OUT}" stroke-width="1.4"/>` + [58, 63, 68].map((x) => `<ellipse cx="${x}" cy="${y - 10.5}" rx="2.6" ry="2.1" fill="#d8cdb8" stroke="${OUT}" stroke-width="0.6"/>`).join('')
  const tail = path(taper([[100, 162], [102, 172], [103 + ear, 180], [102 + ear, 188]], 5, 2.4), c.skin, OUT, 1) + `<ellipse cx="${f(102 + ear)}" cy="190" rx="3" ry="5" fill="#2a2420"/>`
  const body = path(tube(bodySt, woolly ? { jag: 3.4, seed: 5, from: 0.05, to: 0.95 } : {}), `url(#${id}g)`, OUT, 1.7) + blot(id, 'l', 84, 104, 24, 26) + blot(id, 'd', 126, 120, 18, 36) + line('M100 86 Q101 120 100 158', dark(c.skin, 0.35), 2, 'opacity="0.5"')
  let wr = ''
  for (let i = 0; i < 9; i++) wr += `M${70 + (i % 3) * 3} ${92 + i * 7.4} q9 ${3 + (i % 2) * 2} 17 0 M${113 - (i % 2) * 3} ${95 + i * 7.2} q8 4 15 -1 `
  const wrinkles = woolly ? furStrokes(furPoints(bodySt, 120, 5, { fan: 1 }), 11, dark(c.skin, 0.5), 1.5, 0.6) + furStrokes(furPoints(bodySt, 40, 9, { fan: 1 }), 9, light(c.skin, 0.35), 1.1, 0.5) : line(wr, dark(c.skin, 0.35), 0.9, 'opacity="0.5"')
  const earSmall = path(`M82 62 Q${f(66 - ear)} 54 ${f(60 - ear)} 66 Q${f(60 - ear)} 80 80 80 Z`, `url(#${id}e)`, OUT, 1.4)
  const earP = woolly ? earSmall : path(`M84 58 Q${f(60 - ear)} 40 ${f(42 - ear)} 54 Q${f(30 - ear)} 72 ${f(44 - ear)} 92 Q${f(60 - ear * 0.5)} 98 82 82 Z`, `url(#${id}e)`, OUT, 1.5) + line(`M80 66 Q${f(62 - ear)} 58 ${f(48 - ear)} 64 M80 72 Q${f(62 - ear)} 74 ${f(48 - ear)} 80`, dark(c.skin, 0.35), 1, 'opacity="0.55"')
  const t: Pt[] = [[100, 40], [100, 28], [101 + ear * 0.5, 18], [103 + ear, 8]]
  const trunk = path(taper(t as never, 14, 7), `url(#${id}h)`, OUT, 1.3) + [35, 30, 25, 20, 15].map((y, i) => line(`M${f(94.5 + i * 0.7)} ${y} q${f(5.6 - i * 0.5)} -2 ${f(11 - i)} 0`, dark(c.skin, 0.4), 0.9, 'opacity="0.7"')).join('')
  const tusk = woolly
    ? path(taper([[86, 50], [58, 40], [60, 6], [92, 14]], 8.4, 2), '#f2ead4', OUT, 1.1)
    : path(taper([[88, 46], [83, 36], [84, 26], [90, 16]], 6.4, 1.4), '#f2ead4', OUT, 1)
  const head = path(tube(S([[100, 34, 8], [100, 41, 14], [100, 52, 20], [100, 64, 23], [100, 76, 20], [100, 84, 8]])), `url(#${id}h)`, OUT, 1.6) + blot(id, 'l', 92, 60, 12, 12) + line('M100 48 L100 76', dark(c.skin, 0.3), 1.8, 'opacity="0.5"') + both(`<ellipse cx="82.5" cy="51" rx="1.9" ry="2.3" fill="#120d08"/>`)
  const crown = woolly ? path(tube(S([[100, 50, 8], [100, 60, 15], [100, 72, 14], [100, 82, 6]]), { jag: 2.6, seed: 4 }), c.back, OUT, 1) + furStrokes(furPoints(S([[100, 54, 9], [100, 76, 11]]), 24, 6, { fan: 1.1 }), 7, dark(c.back, 0.4), 1.1, 0.6) : ''
  return { defs: vol(`${id}g`, c.skin, 58, 142) + radial(`${id}h`, c.skin, { lift: 0.32 }) + radial(`${id}e`, dark(c.skin, 0.1), { lift: 0.2 }) + soft(id), body: both(leg(82) + leg(150)) + tail + body + wrinkles + both(earP) + both(tusk) + trunk + head + crown, shadow: both(leg(82) + leg(150)) + tail + body + both(earP) + both(tusk) + trunk + head }
}

/** A rhinoceros (one horn or two, shaggy if woolly) or a hippopotamus. */
function heavy(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'hv'
  const hippo = o.kind === 'hippo'
  const sw = 3 * wave(ph, 0.2)
  const bodySt = S([[100, 66, 20], [100, 78, 32], [100, 96, 37], [100, 116, 38], [100, 136, 36], [100, 154, 25], [100, 163, 8]])
  const foot = (y: number, s: number): string => `<ellipse cx="65" cy="${f(y + s)}" rx="11" ry="12.5" fill="${dark(c.skin, 0.25)}" stroke="${OUT}" stroke-width="1.3"/>` + [59.5, 65, 70.5].map((x) => `<ellipse cx="${x}" cy="${f(y + s - 10)}" rx="2.7" ry="2.3" fill="#d8cdb8" stroke="${OUT}" stroke-width="0.6"/>`).join('')
  const legs = both(foot(78, sw) + foot(146, -sw))
  const tail = path(taper([[100, 158], [101 + sw, 168], [102 + sw, 174], [101 + sw, 180]], 5, 2.6), c.skin, OUT, 1) + `<ellipse cx="${f(101 + sw)}" cy="181" rx="2.6" ry="4" fill="${c.back}"/>`
  const body = path(tube(bodySt), `url(#${id}g)`, OUT, 1.7) + blot(id, 'l', 84, 100, 22, 28) + blot(id, 'd', 126, 114, 18, 36)
  const folds = hippo
    ? line('M70 84 Q100 94 130 84', dark(c.skin, 0.35), 1.6, 'opacity="0.5"')
    : line('M66 88 Q100 104 134 88 M63 128 Q100 116 137 128 M74 74 Q100 84 126 74', dark(c.skin, 0.45), 2.2, 'opacity="0.65"') + line('M67 90.6 Q100 106.6 133 90.6 M64 130.6 Q100 118.6 136 130.6', light(c.skin, 0.35), 1.1, 'opacity="0.6"')
  const headSt = hippo
    ? S([[100, 14, 11], [100, 20, 18.5], [100, 30, 19.5], [100, 40, 14.5], [100, 50, 17], [100, 60, 19.5], [100, 72, 15], [100, 80, 6]])
    : S([[100, 18, 7], [100, 24, 11.5], [100, 34, 12.5], [100, 46, 15.5], [100, 58, 18], [100, 70, 16], [100, 80, 6]])
  const ears = both(path(hippo ? 'M86 62 Q78 56 79 64 Q81 69 87 67 Z' : 'M87 62 Q76 52 75 62 Q77 71 88 69 Z', c.skin, OUT, 1))
  const head = path(tube(headSt), `url(#${id}h)`, OUT, 1.6) + blot(id, 'l', 93, 38, 10, 20) + ears
  const face = hippo
    ? both(`<ellipse cx="92" cy="17.6" rx="2.6" ry="2" fill="#120d08"/>` + `<circle cx="87" cy="50" r="4.4" fill="${light(c.skin, 0.12)}" stroke="${OUT}" stroke-width="0.9"/><circle cx="86.6" cy="49" r="2" fill="#120d08"/>` + path('M85.6 16 L83 8 L89 13.4 Z', '#f2ead4', OUT, 0.7))
    : both(`<ellipse cx="94" cy="20.6" rx="1.5" ry="1.9" fill="#120d08"/>` + `<circle cx="86.4" cy="43" r="1.9" fill="#120d08"/>`) +
      path('M92.6 32 Q94 16 100 3 Q106 16 107.4 32 Q100 37 92.6 32 Z', c.horn, OUT, 1.2) + line('M98.6 29 Q98.4 18 100 8', light(c.horn, 0.45), 1.4, 'opacity="0.7"') +
      path('M95.4 46 Q96.4 38 100 33 Q103.6 38 104.6 46 Q100 49 95.4 46 Z', dark(c.horn, 0.12), OUT, 1)
  const wool = o.woolly === true ? furStrokes(furPoints(bodySt, 130, 5, { fan: 1 }), 11, dark(c.back, 0.1), 1.6, 0.7) + furStrokes(furPoints(bodySt, 40, 8, { fan: 1 }), 9, light(c.skin, 0.4), 1.1, 0.5) : ''
  return { defs: vol(`${id}g`, c.skin, 60, 140) + radial(`${id}h`, c.skin, { lift: 0.32 }) + soft(id), body: legs + tail + body + folds + wool + head + face, shadow: legs + tail + body + head + face }
}

export const GREAT_BEAST_KINDS = ['ape', 'baboon', 'elephant', 'mammoth', 'rhino', 'hippo'] as const
export const GREAT_BEAST_SLOTS = { skin: 'Hide (an ape’s bare face and hands)', fur: 'Fur (apes)', back: 'Silver back, ruff, woolly crown', horn: 'Horn' }
export const GREAT_BEAST_PRESETS: Record<string, Colors> = {
  ape: { skin: '#5a4c46', fur: '#4a403a', back: '#a8a49c', horn: '#c8bca0' },
  baboon: { skin: '#6a5a52', fur: '#8a7450', back: '#b8a888', horn: '#c8bca0' },
  elephant: { skin: '#8a8580', fur: '#6a6560', back: '#5a5550', horn: '#c8bca0' },
  mammoth: { skin: '#7a5232', fur: '#7a5232', back: '#5a3a22', horn: '#c8bca0' },
  rhino: { skin: '#8a867a', fur: '#6a665a', back: '#5a4632', horn: '#b8ac90' },
  hippo: { skin: '#80707a', fur: '#6a5a62', back: '#4a3e44', horn: '#c8bca0' },
  white: { skin: '#d0ccc4', fur: '#dcd8d0', back: '#f4f2ec', horn: '#e8e0cc' },
  dusk: { skin: '#3e3a40', fur: '#2e2a30', back: '#5a4a6a', horn: '#8a8290' }
}
export const greatBeastPreset = (o: Opts): string => String(o.kind)

export function drawGreatBeast(c: Colors, o: Opts, phase: number): Drawn {
  if (o.kind === 'elephant' || o.kind === 'mammoth') return elephant(c, o, phase)
  if (o.kind === 'rhino' || o.kind === 'hippo') return heavy(c, o, phase)
  return ape(c, o, phase)
}
