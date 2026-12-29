import { CanvasSource, Texture } from 'pixi.js'
import { buildSvg, colorOf, creatureArtSvg, pixelFrames, SIDE_COLORS, type ArtRecipe, type PixelArt, type Side } from '../../shared/tokenArt'
import { stain, type FallenPose } from '../../shared/creatures/fallen'
import type { Bleed } from '../../shared/bleed'
import { CREATURE_FPS, CREATURE_FRAMES, CREATURE_SPREAD } from '../../shared/creatureArt'

/** Token pictures drawn from their recipes, cached by recipe. Pixel art is drawn square by square, kept crisp. */

export interface ArtTextures {
  frames: Texture[]
  fps: number
  /** Pixel art without a ring fills its whole space. */
  fill: boolean
  /** A creature sprite: stands on a base; the picture is this much bigger than its squares. shadow: turns with the figure but always falls the same way. badge: the base's badge (it doesn't turn). */
  creature?: { spread: number; shadow?: Texture; badge?: Texture }
}

const cache = new Map<string, Promise<ArtTextures | null>>()

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('picture failed to draw'))
    img.src = src
  })
}

export async function svgCanvas(svg: string, size: number): Promise<HTMLCanvasElement> {
  const img = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`)
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  c.getContext('2d')!.drawImage(img, 0, 0, size, size)
  return c
}

/** One frame of pixel art on a canvas, with its outline and ring. */
export function pixelCanvas(a: PixelArt, frame: number, scale = 8): HTMLCanvasElement {
  const f = pixelFrames(a)[frame] ?? pixelFrames(a)[0]
  const h = f.length
  const w = f[0].length
  const ring = a.side !== 'none' && !a.base
  const pad = ring ? Math.ceil(Math.max(w, h) * 0.14) : 1
  const W = Math.max(w, h) + pad * 2
  const c = document.createElement('canvas')
  c.width = W * scale
  c.height = W * scale
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  const ox = pad + Math.floor((Math.max(w, h) - w) / 2)
  const oy = pad + Math.floor((Math.max(w, h) - h) / 2)
  if (ring) {
    ctx.beginPath()
    ctx.arc((W * scale) / 2, (W * scale) / 2, (W * scale) / 2 - scale * 0.6, 0, Math.PI * 2)
    ctx.fillStyle = colorOf(a.background, '#1b140d')
    ctx.fill()
    ctx.lineWidth = Math.max(2, scale * 0.9)
    ctx.strokeStyle = SIDE_COLORS[a.side as Side]
    ctx.stroke()
  } else if (a.background) {
    ctx.fillStyle = colorOf(a.background, '#000000')
    ctx.fillRect(ox * scale, oy * scale, w * scale, h * scale)
  }
  const solid = (x: number, y: number): boolean => {
    const ch = f[y]?.[x]
    return !!ch && ch !== '.' && ch !== ' '
  }
  if (a.outline) {
    ctx.fillStyle = '#120d08'
    for (let y = -1; y <= h; y++)
      for (let x = -1; x <= w; x++)
        if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) ctx.fillRect((x + ox) * scale, (y + oy) * scale, scale, scale)
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!solid(x, y)) continue
      ctx.fillStyle = colorOf(a.palette[f[y][x]], '#ff00ff')
      ctx.fillRect((x + ox) * scale, (y + oy) * scale, scale, scale)
    }
  return c
}

/** A drawing that stays sharp when the map is zoomed out (with smaller copies for the graphics card to pick from). */
export const smooth = (c: HTMLCanvasElement): Texture => new Texture({ source: new CanvasSource({ resource: c, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear' }) })

/** Pixel art lying on its side, over a stain when dead. */
async function fallenPixel(a: PixelArt, pose: FallenPose, bleed: Bleed): Promise<ArtTextures> {
  const size = 256
  const floor = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 200 200">${pose === 'dead' ? stain(bleed) : ''}</svg>`
  const c = await svgCanvas(floor, size)
  const ctx = c.getContext('2d')!
  const pic = pixelCanvas({ ...a, side: 'none' }, 0)
  ctx.imageSmoothingEnabled = false
  ctx.translate(size / 2, size / 2)
  ctx.rotate(Math.PI / 2)
  if (pose === 'dead') ctx.filter = 'saturate(0.6) brightness(0.85)'
  ctx.drawImage(pic, -size * 0.42, -size * 0.42, size * 0.84, size * 0.84)
  return { frames: [smooth(c)], fps: 0, fill: true, creature: { spread: CREATURE_SPREAD } }
}

async function draw(art: ArtRecipe, squares: number, fallen?: FallenPose, bleed?: Bleed): Promise<ArtTextures> {
  if (fallen && art.kind === 'pixel') return fallenPixel(art, fallen, bleed ?? { kind: 'blood' })
  if (art.kind === 'creature') {
    // Every frame of the idle loop, sized to how big it stands on the map (crisp when zoomed in).
    const px = Math.min(640, Math.max(256, Math.round(squares * 160)))
    if (fallen) {
      // On the ground nothing moves: one picture.
      const [pic, under] = await Promise.all((['figure', 'shadow'] as const).map((only) => svgCanvas(creatureArtSvg(art, { px: only === 'shadow' ? px / 2 : px, only, fallen, bleed }), only === 'shadow' ? px / 2 : px)))
      return { frames: [smooth(pic)], fps: 0, fill: true, creature: { spread: CREATURE_SPREAD, shadow: smooth(under) } }
    }
    // Frame 0 first so the token shows at once; the rest of the loop fills in quietly afterwards
    // (the map plays whatever frames are ready).
    const frames: Texture[] = [smooth(await svgCanvas(creatureArtSvg(art, { phase: 0, px, only: 'figure' }), px))]
    void (async () => {
      for (let i = 1; i < CREATURE_FRAMES; i++) {
        await new Promise((r) => setTimeout(r, 0))
        try {
          frames.push(smooth(await svgCanvas(creatureArtSvg(art, { phase: i / CREATURE_FRAMES, px, only: 'figure' }), px)))
        } catch (err) {
          console.warn('token picture frame', err)
          return
        }
      }
    })()
    // One soft shadow does for the whole loop, at half size.
    const shadow = smooth(await svgCanvas(creatureArtSvg(art, { only: 'shadow', px: px / 2 }), px / 2))
    const badge = art.badge ? smooth(await svgCanvas(creatureArtSvg(art, { only: 'badge', px }), px)) : undefined
    return { frames, fps: CREATURE_FPS, fill: true, creature: { spread: CREATURE_SPREAD, shadow, ...(badge ? { badge } : {}) } }
  }
  if (art.kind === 'svg') {
    const c = await svgCanvas(buildSvg(art), 256)
    return { frames: [Texture.from(c)], fps: 0, fill: false }
  }
  const frames = pixelFrames(art).map((_, i) => {
    const t = Texture.from(pixelCanvas(art, i))
    t.source.scaleMode = 'nearest'
    return t
  })
  if (art.base) return { frames, fps: art.fps, fill: true, creature: { spread: 0.96 } }
  return { frames, fps: art.fps, fill: art.side === 'none' }
}

/** The textures of a token's picture; `fallen`: lying on the ground (creature sprites and pixel art), with what it bleeds under it. */
export function artTextures(art: ArtRecipe, squares = 1, fallen?: FallenPose, bleed?: Bleed): Promise<ArtTextures | null> {
  const key = `${fallen ?? ''}${fallen === 'dead' && bleed ? `${bleed.kind}${bleed.color ?? ''}:` : ''}${art.kind === 'creature' ? `${squares}:` : ''}${JSON.stringify(art)}`
  let p = cache.get(key)
  if (!p) {
    p = draw(art, squares, fallen, bleed).catch((err) => {
      console.warn('token picture', err)
      return null
    })
    cache.set(key, p)
    if (cache.size > 300) cache.delete(cache.keys().next().value as string)
  }
  return p
}

/** A PNG preview for the GM (first frame). */
export async function artPng(art: ArtRecipe, opts: { strip?: boolean } = {}): Promise<string | null> {
  try {
    if (art.kind === 'creature') return (await svgCanvas(creatureArtSvg(art, { base: true, px: 320 }), 320)).toDataURL('image/png')
    const c = art.kind === 'svg' ? await svgCanvas(buildSvg(art), 256) : pixelCanvas(art, 0, Math.max(4, Math.round(256 / pixelFrames(art)[0][0].length)))
    if (opts.strip && art.kind === 'pixel' && pixelFrames(art).length > 1) {
      // Show every frame side by side.
      const frames = pixelFrames(art).map((_, i) => pixelCanvas(art, i, Math.max(4, Math.round(256 / pixelFrames(art)[0][0].length))))
      const strip = document.createElement('canvas')
      strip.width = frames.reduce((n, f) => n + f.width + 8, -8)
      strip.height = frames[0].height
      const ctx = strip.getContext('2d')!
      let x = 0
      for (const f of frames) {
        ctx.drawImage(f, x, 0)
        x += f.width + 8
      }
      return strip.toDataURL('image/png')
    }
    return c.toDataURL('image/png')
  } catch {
    return null
  }
}
