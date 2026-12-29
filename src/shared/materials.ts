import type { ResolvedEffect } from './effects'

/**
 * What an effect is made of. A spell says it with its `particles` and its colours, so every spell in the library gets
 * the right material without naming one: embers burn, frost is ice, drops are water or acid, smoke is shadow when it is
 * dark or purple and otherwise a cloud of fumes, motes are holy light when warm or green and raw force when blue or
 * purple, feathers are wind. null: nothing to show (an arrow).
 */
export const MATERIALS = ['fire', 'frost', 'lightning', 'water', 'holy', 'shadow', 'cloud', 'force', 'wind'] as const
export type LivingMaterial = (typeof MATERIALS)[number]

/** Hue (0 to 360), saturation and lightness (0 to 1) of "#rrggbb". */
export function hsl(color: string): { h: number; s: number; l: number } {
  const n = parseInt(color.replace('#', ''), 16) || 0
  const r = ((n >> 16) & 255) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  const l = (max + min) / 2
  if (!d) return { h: 0, s: 0, l }
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: h * 60, s: d / (1 - Math.abs(2 * l - 1)), l }
}

export function livingMaterial(fx: Pick<ResolvedEffect, 'particles' | 'color'>): LivingMaterial | null {
  const { h, s, l } = hsl(fx.color)
  const violet = s > 0.25 && h >= 200 && h < 300
  switch (fx.particles) {
    case 'embers': return 'fire'
    case 'frost': return 'frost'
    case 'sparks': return 'lightning'
    case 'drops': return 'water'
    case 'smoke': return l < 0.12 || (violet && l < 0.6) ? 'shadow' : 'cloud'
    case 'motes': return violet ? 'force' : 'holy'
    case 'leaves': return 'holy'
    case 'runes': return 'force'
    case 'feathers': return 'wind'
    default: return null
  }
}
