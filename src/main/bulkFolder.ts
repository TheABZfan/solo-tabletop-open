import { existsSync } from 'node:fs'
import path from 'node:path'

/**
 * Updates, autosaves and the recorded music are large and change all the time, and programs such as OneDrive or Google
 * Drive upload everything in Documents. Whoever would rather keep them out of it makes a folder for them in
 * C:\Solo Tabletop Open (say C:\Solo Tabletop Open\Music); without one they are in Documents\Solo Tabletop.
 */
export const BULK_ROOT = 'C:\\Solo Tabletop Open'

export function bulkDir(name: 'Updates' | 'Autosaves' | 'Music', documents: string, root = BULK_ROOT): string {
  const own = path.join(root, name)
  return existsSync(own) ? own : path.join(documents, 'Solo Tabletop', name)
}
