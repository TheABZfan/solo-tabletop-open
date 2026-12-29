/**
 * A rider on a horse: the rider's own drawing (any template, usually a person) sits in the saddle of
 * an animal-template horse of the chosen coat and markings, with legs down its flanks, reins, and
 * optional barding in the rider's colours. Seen from above, facing north like every sprite.
 */

import { ANIMAL_PRESETS, drawAnimal, horseFrame } from './animals'
import { drawLying } from './pose'
import { OUT, both, dark, f, light, line, path, type Colors, type Drawn, type Opts } from './kit'

export interface MountRecipe {
  kind?: 'horse' | 'pony' | 'warhorse'
  coat?: string
  markings?: string
  barding?: 'none' | 'caparison' | 'plate'
}

/** How big the rider is against the horse's 200 box (a horse fills two squares, a pony one). */
export const riderScale = (m: MountRecipe): number => (m.kind === 'pony' ? 0.74 : 0.56)

/** The horse, saddled and in its coat. */
const steed = (m: MountRecipe): { hc: Colors; ho: Opts } => {
  const coat = m.coat ?? (m.markings === 'piebald' ? 'black' : m.kind === 'warhorse' ? 'black' : 'bay')
  return { hc: { ...(ANIMAL_PRESETS[coat] ?? ANIMAL_PRESETS.bay), eye: '#2a1c12' }, ho: { kind: 'horse', saddle: true, markings: m.markings ?? 'none' } }
}

/** A rider who has fallen: on the ground beside the horse, which lies there too when they are dead. */
export function fallenMounted(rider: Drawn, m: MountRecipe, pose: 'dead' | 'down'): Drawn {
  const { hc, ho } = steed(m)
  const horse = pose === 'dead' ? drawLying(() => drawAnimal(hc, ho, 0)) : drawAnimal(hc, ho, 0)
  const k = riderScale(m) * 1.05
  const at = (g: string): string => `<g transform="translate(${pose === 'dead' ? 44 : 156} 116) rotate(${pose === 'dead' ? -24 : 20}) scale(${f(k * 100) / 100}) translate(-100 -100)">${g}</g>`
  return {
    defs: horse.defs + rider.defs,
    under: rider.under ? at(rider.under) : undefined,
    body: `<g transform="translate(${pose === 'dead' ? 18 : -34} 0)">${horse.body}</g>` + at(rider.body)
  }
}

export function drawMounted(rider: Drawn, rc: Colors, m: MountRecipe, phase: number): Drawn {
  const { hc, ho } = steed(m)
  const horse = drawAnimal(hc, ho, phase)
  const H = horseFrame()
  const cloth = rc.cloak ?? '#6a2a22'
  const trim = rc.trim ?? rc.metal ?? '#c8a040'
  const metal = rc.metal ?? '#9aa0a8'
  const over: string[] = []
  // Barding over the horse's body (the head and legs still show).
  if (m.barding === 'caparison') {
    over.push(`<ellipse cx="100" cy="${f(H.cy + 2)}" rx="${f(H.wid * 1.16)}" ry="${f(H.ry * 0.96)}" fill="${cloth}" stroke="${OUT}" stroke-width="1.2"/>`)
    over.push(`<ellipse cx="100" cy="${f(H.cy + 2)}" rx="${f(H.wid * 1.16 - 2.5)}" ry="${f(H.ry * 0.96 - 2.5)}" fill="none" stroke="${trim}" stroke-width="2"/>`)
    over.push(line(`M100 ${f(H.top + 6)} L100 ${f(H.bot - 4)}`, dark(cloth, 0.25), 1.2, 'opacity="0.6"'))
  } else if (m.barding === 'plate') {
    over.push(`<ellipse cx="100" cy="${f(H.cy + 1)}" rx="${f(H.wid * 1.08)}" ry="${f(H.ry * 0.94)}" fill="${metal}" stroke="${OUT}" stroke-width="1.2"/>`)
    for (let i = 1; i < 6; i++) {
      const y = H.top + 4 + i * ((H.bot - H.top - 8) / 6)
      const w = H.wid * 1.08 * Math.sqrt(Math.max(0, 1 - ((y - H.cy - 1) / (H.ry * 0.94)) ** 2))
      over.push(line(`M${f(100 - w + 1)} ${f(y)} Q100 ${f(y + 4)} ${f(100 + w - 1)} ${f(y)}`, dark(metal, 0.35), 1.1))
    }
    over.push(line(`M100 ${f(H.top + 4)} L100 ${f(H.bot - 4)}`, light(metal, 0.4), 1.4, 'opacity="0.7"'))
    // the chanfron on the horse's face
    over.push(path(`M${f(100 - H.headR * 0.5)} ${f(H.headY + H.headR * 0.5)} L${f(100 - H.headR * 0.4)} ${f(H.headY - H.headR * 1.3)} L${f(100 + H.headR * 0.4)} ${f(H.headY - H.headR * 1.3)} L${f(100 + H.headR * 0.5)} ${f(H.headY + H.headR * 0.5)} Z`, metal, OUT, 0.9))
  }
  // Reins from the bit to the rider's hands.
  const seat = H.cy - 4
  over.push(both(line(`M${f(100 - H.headR * 0.55)} ${f(H.headY - H.headR * 0.9)} Q${f(100 - H.headR * 0.9)} ${f(H.top + 4)} ${f(100 - 9)} ${f(seat - 14)}`, '#2a1a10', 1.2)))
  // The rider's legs down the flanks, boots in the stirrups.
  const leg = (side: number): string => {
    const x0 = 100 + side * H.wid * 0.45
    const x1 = 100 + side * (H.wid + 4)
    return (
      path(`M${f(x0)} ${f(seat - 4)} Q${f(x1)} ${f(seat - 2)} ${f(x1)} ${f(seat + 12)} L${f(x1 - side * 6)} ${f(seat + 12)} Q${f(x0 + side * 4)} ${f(seat + 2)} ${f(x0 - side * 2)} ${f(seat + 4)} Z`, rc.armour ?? '#5a4a3a', OUT, 0.9) +
      `<ellipse cx="${f(x1 - side * 3)}" cy="${f(seat + 14)}" rx="4" ry="5.5" fill="#241812" stroke="${OUT}" stroke-width="0.7"/>`
    )
  }
  const k = riderScale(m)
  const sit = `<g transform="translate(100 ${f(seat)}) scale(${k}) translate(-100 -100)">${rider.body}</g>`
  return {
    defs: horse.defs + rider.defs,
    under: rider.under ? `<g transform="translate(100 ${f(seat)}) scale(${k}) translate(-100 -100)">${rider.under}</g>` : undefined,
    body: horse.body + over.join('') + leg(-1) + leg(1) + sit
  }
}
