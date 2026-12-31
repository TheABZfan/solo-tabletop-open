import * as THREE from 'three'
import { DICE_BORDERS, DICE_LETTERS, DICE_MATERIALS, DICE_PATTERNS, outlineFor, type DiceBorder, type DiceLetters, type DiceLook, type DiceMaterial, type DicePattern } from '../../shared/diceLook'

const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)]

/** "Surprise me": any material and pattern, in colours that go together and numbers that can be read. */
export function randomLook(): Partial<DiceLook> {
  const hue = Math.random()
  const step = pick([0.08, 0.33, 0.5, 0.58])
  const dark = Math.random() < 0.6
  const c = (h: number, s: number, l: number): string => `#${new THREE.Color().setHSL((h + 2) % 1, s, l).getHexString()}`
  const ink = dark ? c(hue + step, 0.6, 0.9) : c(hue, 0.7, 0.1)
  // One in six holds a liquid.
  const wet = Math.random() < 1 / 6
  const r = (): number => Math.random()
  return {
    core: wet ? { deep: c(hue, 0.7, 0.13), size: 0.94, fill: r() < 0.5 ? 1 : 0.55 + r() * 0.35, thick: r(), cloud: 0.2 + r() * 0.8, clear: 0.85, swirl: r(), flakes: r(), bubbles: r() < 0.4 ? r() : 0 } : undefined,
    material: wet ? 'resin' : pick(Object.keys(DICE_MATERIALS) as DiceMaterial[]),
    pattern: pick((Object.keys(DICE_PATTERNS) as DicePattern[]).filter((p) => p !== 'picture')),
    body: c(hue, 0.65, dark ? 0.2 : 0.62),
    second: c(hue + step, 0.7, dark ? 0.5 : 0.42),
    accent: c(hue + step * 2, 0.7, 0.8),
    ink,
    outline: outlineFor(ink),
    scale: 0.6 + Math.random() * 1.2,
    strength: 1,
    border: pick(Object.keys(DICE_BORDERS) as DiceBorder[]),
    letters: pick(Object.keys(DICE_LETTERS) as DiceLetters[]),
    glow: Math.random() < 0.4 ? 0.7 : 0,
    inkGlow: 0,
    sound: undefined
  }
}
