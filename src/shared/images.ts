/**
 * The campaign's images/ folder: any picture the player puts there, from the Images window or with Windows itself. The GM is
 * told of new ones and can look at them, and a character sheet's portrait is one of them.
 */

export const IMAGES_DIR = 'images'
/** The biggest file the window may add (it shrinks big pictures first, so only moving GIFs come near it). */
export const IMAGE_MAX_BYTES = 20 * 1024 * 1024
/** Bigger pictures than this (longest side in pixels, or bytes) are added as a smaller copy: every autosave holds the folder. */
export const IMAGE_SHRINK_SIDE = 2400
export const IMAGE_SHRINK_BYTES = 4 * 1024 * 1024

const IMAGE_FILE_RE = /\.(png|jpe?g|webp|gif)$/i

export interface ImageView {
  /** Its path in the campaign folder, e.g. "images/Mira.jpg". */
  path: string
  /** What it is called: the file name without its ending. */
  name: string
  /** When it was put in the folder (ms). */
  added: number
  /** The GM has not been told of it yet (it hears with the player's next message). */
  isNew?: true
}

export interface ImagesState {
  images: ImageView[]
}

export type AddImageResult = { ok: true; path: string } | { ok: false; error: string }

export const isImageFile = (file: string): boolean => IMAGE_FILE_RE.test(file)

export const imageName = (file: string): string => file.replace(/^.*\//, '').replace(IMAGE_FILE_RE, '')

/** What a picture file really is, from its first bytes: the ending it should have, or null if it isn't one we take. */
export function imageKind(b: Uint8Array): 'png' | 'jpg' | 'webp' | 'gif' | null {
  const at = (i: number, s: string): boolean => [...s].every((c, n) => b[i + n] === c.charCodeAt(0))
  if (b[0] === 0x89 && at(1, 'PNG')) return 'png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
  if (at(0, 'RIFF') && at(8, 'WEBP')) return 'webp'
  if (at(0, 'GIF8')) return 'gif'
  return null
}
