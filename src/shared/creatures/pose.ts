/**
 * Whether the figure being drawn is lying on the ground. The shared bodies (people, two-legged monsters, four-legged
 * beasts) read it and lay themselves down, with their own hide, clothes and gear, so each keeps its own look.
 * Drawing is done in one go, so the flag only holds while drawLying runs.
 */
let lying = false

export const isLying = (): boolean => lying

export function drawLying<T>(draw: () => T): T {
  const was = lying
  lying = true
  try {
    return draw()
  } finally {
    lying = was
  }
}
