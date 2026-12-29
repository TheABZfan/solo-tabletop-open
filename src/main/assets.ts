import path from 'node:path'
import { realpathSync } from 'node:fs'
import { isSafeAssetPath } from '../shared/notes'
import { isSecretPath } from '../shared/world'

/**
 * Images in journal pages and NPC cards are loaded as tabletop-asset://campaign/<path in the campaign folder>;
 * pictures from the campaign's world (map pictures) as tabletop-asset://world/<path in the world folder>.
 */
export const ASSET_SCHEME = 'tabletop-asset'

function outside(root: string, p: string, gmSecrets: boolean): boolean {
  const rel = path.relative(root, p)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return true
  if (gmSecrets && rel.split(/[\\/]/)[0].toLowerCase() === 'gm-secrets') return true
  return false
}

/**
 * A picture file inside root, or null if it must not be served: anything outside root (including through .. or
 * links), anything secret (the campaign's gm-secrets/, a world's "GM only" files), anything that isn't an image.
 */
export function pictureIn(root: string, rel: string, kind: 'campaign' | 'world'): string | null {
  if (!root || !isSafeAssetPath(rel)) return null
  if (kind === 'world' && isSecretPath(rel)) return null
  const base = path.resolve(root)
  const file = path.resolve(base, rel)
  if (outside(base, file, kind === 'campaign')) return null
  try {
    const real = realpathSync(file)
    if (outside(realpathSync(base), real, kind === 'campaign')) return null
    if (kind === 'world' && isSecretPath(path.relative(realpathSync(base), real))) return null
    return real
  } catch {
    return null
  }
}

/** The file an asset URL points at, or null if it must not be served. */
export function assetFile(campaignDir: string, url: string, worldRoot?: string | null): string | null {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return null
  }
  if (u.protocol !== `${ASSET_SCHEME}:` || u.search || u.username || u.password) return null
  const root = u.hostname === 'campaign' ? campaignDir : u.hostname === 'world' ? worldRoot : null
  if (!root) return null
  let rel: string
  try {
    rel = decodeURIComponent(u.pathname.replace(/^\/+/, ''))
  } catch {
    return null
  }
  return pictureIn(root, rel, u.hostname === 'world' ? 'world' : 'campaign')
}

/** A region map's picture ("world:<file>" or a campaign file) as a file on disk, or null. */
export function mapImageFile(campaignDir: string, worldRoot: string | null | undefined, ref: string): string | null {
  const m = /^world:(.+)$/i.exec(ref.trim())
  if (m) return worldRoot ? pictureIn(worldRoot, m[1].replace(/\\/g, '/'), 'world') : null
  return pictureIn(campaignDir, ref.trim().replace(/\\/g, '/'), 'campaign')
}
