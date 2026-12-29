/**
 * A winged lion seen from above (the lammasu and shedu type, and the plain winged lion of heraldry):
 * a lion's body, great feathered wings, and either a lion's maned head or a crowned and bearded man's
 * head at the front. All original.
 */

import { drawAnimal } from './animals'
import { featherWing } from './celestials'
import { OUT, both, dark, emberEye, f, light, line, path, wave, type Colors, type Drawn, type Opts } from './kit'

export function drawWingedLion(c: Colors, o: Opts, phase: number): Drawn {
  const man = o.head === 'man'
  const coat: Colors = { body: c.coat, back: c.mane, belly: light(c.coat, 0.3), mark: dark(c.coat, 0.4), claw: '#2a2420', eye: c.eye, nose: '#2a1e18' }
  const lion = drawAnimal(coat, { kind: 'cat', mane: !man, headless: man }, phase)
  const k = 0.06 * wave(phase, 0.1)
  const wings = both(featherWing({ sh: [92, 86], ang: Math.PI + 0.3 + k, len: 44, fill: c.wing, shade: dark(c.wing, 0.14), edge: light(c.wing, 0.3) }))
  let head = ''
  if (man) {
    // a man's head at the front: a long square-cut beard falling forward, a tall crown, braided hair behind
    const y = HEAD_Y
    head += path(`M88 ${y + 14} Q86 ${y + 26} 100 ${y + 30} Q114 ${y + 26} 112 ${y + 14} Z`, c.mane, OUT, 1)
    head += `<circle cx="100" cy="${y}" r="12" fill="${c.skin}" stroke="${OUT}" stroke-width="1.2"/>`
    head += path(`M90 ${y - 6} L88 ${y - 26} L112 ${y - 26} L110 ${y - 6} Q100 ${y - 12} 90 ${y - 6} Z`, c.mane, OUT, 1)
    for (let i = 0; i < 5; i++) head += line(`M${92 + i * 4} ${y - 8} L${92 + i * 4} ${y - 24}`, dark(c.mane, 0.4), 0.8)
    head += path(`M88 ${y - 4} Q100 ${y - 10} 112 ${y - 4} L110 ${y + 2} Q100 ${y - 2} 90 ${y + 2} Z`, c.crown, OUT, 0.9)
    head += emberEye(95, y - 1, 1, c.eye) + emberEye(105, y - 1, 1, c.eye)
  }
  return { defs: lion.defs, body: lion.body + wings + head, shadow: (lion.shadow ?? lion.body) + wings, under: lion.under }
}

/** Where the man's head sits on a headless lion (in the 200 box). */
const HEAD_Y = 58

export const WINGED_LION_SLOTS = { coat: 'Coat', mane: 'Mane, beard and hair', wing: 'Wings', skin: 'Face', crown: 'Crown', eye: 'Eyes' }

export const WINGED_LION_PRESETS: Record<string, Colors> = {
  gold: { coat: '#c89a4a', mane: '#6a3a1a', wing: '#f0e0b0', skin: '#c89a6a', crown: '#f0c040', eye: '#3a2a14' },
  white: { coat: '#e8e0d0', mane: '#c8b890', wing: '#ffffff', skin: '#e0c8a8', crown: '#d8b048', eye: '#3a6ac8' },
  bronze: { coat: '#8a5a2a', mane: '#2a1a10', wing: '#d8a85a', skin: '#a87a4a', crown: '#e8c040', eye: '#1a1410' },
  stone: { coat: '#a8a49a', mane: '#6a665e', wing: '#c8c4ba', skin: '#b8b4aa', crown: '#8a867e', eye: '#ffd23a' }
}
