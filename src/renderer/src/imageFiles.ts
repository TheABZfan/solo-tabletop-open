import { useEffect, useState } from 'react'
import { IMAGE_MAX_BYTES, IMAGE_SHRINK_BYTES, IMAGE_SHRINK_SIDE, imageKind, type AddImageResult, type ImagesState } from '../../shared/images'

/** The open campaign's Images folder, live. */
export function useImages(): ImagesState {
  const [state, setState] = useState<ImagesState>({ images: [] })
  useEffect(() => {
    void window.tabletop.images.get().then(setState)
    return window.tabletop.images.onChange(setState)
  }, [])
  return state
}

/**
 * The bytes to keep: the file as it is, or a smaller copy of a very big picture (every autosave holds the folder).
 * Kinds the app doesn't keep but the window can read (BMP, AVIF) are turned into WebP. A GIF stays as it is, so it moves.
 */
async function toKeep(file: File): Promise<Uint8Array | string> {
  const raw = new Uint8Array(await file.arrayBuffer())
  const kind = imageKind(raw)
  if (kind === 'gif') return raw.length > IMAGE_MAX_BYTES ? 'too big (over 20 MB)' : raw
  const bmp = await createImageBitmap(file).catch(() => null)
  if (!bmp) return 'not a picture the app can read'
  try {
    const k = Math.min(1, IMAGE_SHRINK_SIDE / Math.max(bmp.width, bmp.height))
    if (kind && k === 1 && raw.length <= IMAGE_SHRINK_BYTES) return raw
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(bmp.width * k))
    c.height = Math.max(1, Math.round(bmp.height * k))
    const g = c.getContext('2d')
    if (!g) return 'not a picture the app can read'
    g.imageSmoothingQuality = 'high'
    g.drawImage(bmp, 0, 0, c.width, c.height)
    const blob = await new Promise<Blob | null>((res) => (kind === 'jpg' ? c.toBlob(res, 'image/jpeg', 0.9) : c.toBlob(res, 'image/webp', 0.92)))
    return blob ? new Uint8Array(await blob.arrayBuffer()) : 'not a picture the app can read'
  } finally {
    bmp.close()
  }
}

/** Put files in the Images folder. Returns the paths that worked, and what to tell the player about the others. */
export async function addFiles(files: readonly File[], pasted = false): Promise<{ paths: string[]; problem: string | null }> {
  const paths: string[] = []
  const bad: string[] = []
  for (const f of files) {
    const bytes = await toKeep(f).catch(() => 'not a picture the app can read')
    const r: AddImageResult = typeof bytes === 'string' ? { ok: false, error: `"${f.name}" was not added: ${bytes}.` } : await window.tabletop.images.add(pasted && /^image\.\w+$/i.test(f.name) ? 'Pasted picture' : f.name, bytes)
    if (r.ok) paths.push(r.path)
    else bad.push(r.error)
  }
  return { paths, problem: bad.length ? bad.slice(0, 3).join(' ') + (bad.length > 3 ? ` And ${bad.length - 3} more.` : '') : null }
}
