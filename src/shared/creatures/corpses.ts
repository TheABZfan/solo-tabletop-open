/**
 * The walking dead seen from above: a shambling zombie (one arm reaching, clothes in rags, wounds open) and a
 * hunched ghoul (long clawed arms, a gaunt spine, a lolling tongue). All original.
 */

import { backOf, centred, hangs, headOn, legsOf } from './upright'
import { OUT, both, dark, eye, f, light, line, mirror, path, radial, taper, wave, type Colors, type Drawn, type Opts } from './kit'
import { tube, type Station } from './furKit'
import { blot, soft, vol } from './volume'

const S = (p: [number, number, number][]): Station[] => p

/** A hand of crooked fingers at x, y (claws on a ghoul). */
function hand(x: number, y: number, skin: string, claw: number): string {
  return `<ellipse cx="${f(x)}" cy="${f(y)}" rx="7" ry="6.6" fill="${skin}" stroke="${OUT}" stroke-width="1.1"/>` + [-0.85, -0.3, 0.25, 0.8].map((a, i) => path(taper([[x + a * 6, y - 4], [x + a * 9, y - 9], [x + a * 10, y - 13], [x + a * 8, y - 17 - (i % 2) * 2]], 4, claw ? 2.6 : 2.2), skin, OUT, 0.8) + (claw ? path(taper([[x + a * 8, y - 16 - (i % 2) * 2], [x + a * 8, y - 19], [x + a * 7, y - 22], [x + a * 5, y - 17 - claw]], 2.8, 0.5), '#e0d6bc', OUT, 0.5) : '')).join('')
}

function zombie(c: Colors, o: Opts, ph: number): Drawn {
  const sw = 3 * wave(ph)
  const lurch = 3 * wave(ph, 0.25)
  // rags trailing behind
  const tails = path(`M70 112 L64 ${f(142 + sw)} L74 134 L78 ${f(152 + sw)} L88 138 L95 ${f(155 - sw)} L104 138 L114 ${f(150 + sw)} L120 134 L133 ${f(140 - sw)} L130 110 Z`, dark(c.cloth, 0.2), OUT, 1.3) + line('M80 120 L78 142 M100 122 L97 146 M118 120 L120 138', dark(c.cloth, 0.6), 1.4, 'opacity="0.7"')
  // the left arm reaches ahead, bare to the elbow; the right hangs bent, its bone showing
  const left = path(taper([[70, 98], [50, 92], [46, 74], [52, 52 + lurch]], 18, 11), c.skin, OUT, 1.3) + path(taper([[72, 100], [58, 98], [50, 88], [47, 78]], 22, 16), 'url(#zc)', OUT, 1.3) + path('M41 80 L38 71 L45 75 L49 68 L52 76 L56 74 L54 84 Z', c.cloth, OUT, 0.9) + hand(53, 48 + lurch, c.skin, 0)
  const right = path(taper([[128, 98], [150, 98], [156, 86], [146, 70 - lurch]], 18, 10), c.skin, OUT, 1.3) + path(taper([[128, 100], [142, 100], [149, 98], [153, 92]], 22, 17), 'url(#zc)', OUT, 1.3) + line(`M153 84 L149 ${f(75 - lurch)}`, '#efe6cf', 4.4) + line(`M157 86 L153 ${f(74 - lurch)}`, c.gore, 2) + hand(145, 66 - lurch, c.skin, 0)
  const torso = path(tube(S([[100, 78, 24], [100, 86, 35], [100, 98, 37], [100, 110, 32], [100, 122, 24], [100, 128, 12]])), 'url(#zc)', OUT, 1.6) + blot('z', 'l', 84, 92, 18, 14) + blot('z', 'd', 122, 106, 16, 18)
  // a great tear down the back: ribs and spine
  const wound = path('M108 88 L122 92 L126 104 L118 118 L106 116 L110 104 L104 98 Z', c.gore, OUT, 1.1) + line('M108 95 Q116 94 122 98 M110 102 Q117 101 123 105 M110 109 Q116 108 120 112', '#efe6cf', 2.6) + line('M72 94 L82 108 M78 90 L86 100', dark(c.cloth, 0.6), 1.5) + path('M80 112 l10 -2 l2 8 l-9 2 Z', light(c.cloth, 0.2), dark(c.cloth, 0.6), 0.9)
  // the head lolls to one side: patchy hair, a bitten scalp, a slack jaw
  const head = `<g transform="rotate(${f(-16 + lurch)} 100 88)">` + path(tube(S([[100, 60, 9], [100, 65, 14], [100, 74, 17], [100, 84, 17], [100, 92, 12], [100, 97, 5]])), 'url(#zs)', OUT, 1.4) + path('M84 82 L88 75 L91 81 L95 76 L97 84 L93 90 L99 95 L91 95 Q85 90 84 82 Z', c.hair, OUT, 0.9) + path('M116 80 L111 74 L109 82 L112 88 L107 95 Q114 92 116 80 Z', c.hair, OUT, 0.9) + path('M99 75 Q107 72 108.6 79 Q107 86 101 85 Q96 81 99 75 Z', c.gore, OUT, 0.8) + line('M101 78 L106 81', '#efe6cf', 1.8) + eye(92.6, 64, 2.6, 2.2, c.eye, true) + eye(107.4, 64, 2, 1.7, c.eye, true) + path('M94 59.4 Q100 53.6 106 59.4 Q100 62.6 94 59.4 Z', '#2a0e0c', OUT, 0.9) + line('M97 58.4 l0 1.8 M101 57.6 l0 1.8', '#e8dfc4', 1.3) + '</g>'
  return centred({ defs: vol('zc', c.cloth, 60, 140) + radial('zs', c.skin, { lift: 0.3 }) + soft('z'), body: hangs(tails) + left + right + backOf(torso + wound, 0.7) + headOn(head, { mid: 78, drop: 14, r: 17 }), shadow: hangs(tails) + left + right + backOf(torso, 0.7) + headOn(head, { mid: 78, drop: 14, r: 17 }) })
}

function ghoul(c: Colors, _o: Opts, ph: number): Drawn {
  const sw = 4 * wave(ph)
  const crouch = both(path(taper([[88, 122], [66, 124], [62, 138], [78, 148]], 16, 8), 'url(#zg)', OUT, 1.2) + `<ellipse cx="80" cy="149" rx="7.4" ry="5.4" fill="${dark(c.skin, 0.15)}" stroke="${OUT}" stroke-width="1"/>`)
  const arm = (s: number): string => path(taper([[74, 90], [44, 94], [32, 70], [46, 48 + s]], 15, 8), 'url(#zg)', OUT, 1.3) + `<circle cx="41" cy="77" r="5" fill="${light(c.skin, 0.15)}" stroke="${OUT}" stroke-width="0.8"/>` + hand(47, 43 + s, c.skin, 9)
  const back = path(tube(S([[100, 74, 17], [100, 82, 28], [100, 94, 29], [100, 108, 20], [100, 120, 15], [100, 132, 16], [100, 140, 7]])), 'url(#zg)', OUT, 1.6) + blot('z', 'l', 88, 88, 12, 12)
  let bones = ''
  for (let i = 0; i < 6; i++) bones += both(line(`M97 ${84 + i * 6} Q${86 - (i < 3 ? 6 : 0)} ${84 + i * 6} ${78 + i * 1.6} ${92 + i * 6}`, dark(c.skin, 0.42), 1.6, 'opacity="0.65"'))
  for (let i = 0; i < 10; i++) bones += `<ellipse cx="100" cy="${80 + i * 5.7}" rx="3" ry="2.3" fill="${light(c.skin, 0.3)}" stroke="${dark(c.skin, 0.55)}" stroke-width="0.7"/>`
  const rag = path('M82 122 Q100 130 118 122 L121 140 L112 134 L106 146 L99 136 L91 147 L88 134 L79 140 Z', c.cloth, OUT, 1.1)
  const tongue = path(taper([[100, 50], [104 + sw * 0.6, 42], [98 + sw, 36], [105 + sw * 1.4, 26]], 5, 2), '#a83a3e', OUT, 0.8)
  const head = both(path('M86 68 L74 58 L88 60 Z', dark(c.skin, 0.12), OUT, 1)) + tongue + path(tube(S([[100, 47, 7], [100, 52, 11], [100, 60, 15.4], [100, 70, 16], [100, 79, 11], [100, 84, 4]])), 'url(#zh)', OUT, 1.4) + line('M92 66 Q88 76 92 86 M100 66 L100 88 M108 66 Q112 76 108 85', c.hair, 2.2, 'opacity="0.85"') + both(`<ellipse cx="92" cy="58" rx="4.4" ry="3.4" fill="#180c0a"/>` + eye(92, 57.6, 1.9, 1.7, c.eye, true)) + [94, 97, 100, 103, 106].map((x) => path(`M${x - 1.4} 48.6 L${x} 44 L${x + 1.4} 48.6 Z`, '#efe6cf', OUT, 0.4)).join('')
  return centred({ defs: vol('zg', c.skin, 66, 134) + radial('zh', c.skin, { lift: 0.32 }) + soft('z'), body: legsOf(crouch) + arm(sw) + mirror(arm(-sw)) + backOf(back + bones + rag) + headOn(head, { r: 16 }), shadow: legsOf(crouch) + arm(sw) + mirror(arm(-sw)) + backOf(back) + headOn(head, { r: 16 }) })
}

export const CORPSE_KINDS = ['zombie', 'ghoul'] as const
export const CORPSE_SLOTS = { skin: 'Dead skin', cloth: 'Rags', hair: 'Hair', gore: 'Wounds', eye: 'Eyes' }
export const CORPSE_PRESETS: Record<string, Colors> = {
  zombie: { skin: '#8fa07c', cloth: '#5c5044', hair: '#3a3026', gore: '#6e1c1a', eye: '#f0e8a0' },
  ghoul: { skin: '#9a9a86', cloth: '#4a3a34', hair: '#2a2622', gore: '#6e1c1a', eye: '#ff5a2a' },
  drowned: { skin: '#7a9a9c', cloth: '#34484a', hair: '#2e4236', gore: '#3a2a3a', eye: '#c8f0f0' },
  frozen: { skin: '#a8c4d4', cloth: '#56646e', hair: '#d8e4ea', gore: '#5a2a3a', eye: '#8ae0ff' },
  burnt: { skin: '#4a3a34', cloth: '#262020', hair: '#1a1614', gore: '#d8541e', eye: '#ffb02a' },
  plague: { skin: '#a8a45a', cloth: '#5a4a3a', hair: '#4a4226', gore: '#5a6a1e', eye: '#e8ff5a' }
}
export const corpsePreset = (o: Opts): string => String(o.kind)

export function drawCorpse(c: Colors, o: Opts, phase: number): Drawn {
  return o.kind === 'ghoul' ? ghoul(c, o, phase) : zombie(c, o, phase)
}
