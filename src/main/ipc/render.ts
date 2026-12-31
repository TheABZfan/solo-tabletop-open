import { ipcMain } from 'electron'
import type { ArtRecipe } from '../../shared/tokenArt'
import type { HandoutView } from '../../shared/handouts'
import { audioUrl } from '../audio'
import type { IpcContext } from './context'
import type { MapSnapshotAnswer, MapSnapshotRequest, MoveFilmRequest } from '../../shared/look'

// Work the window does for the main process: drawing token pictures and SVGs to PNGs for the
// GM's previews, and measuring the player's audio files. Requests go out on one channel and the
// answers come back on another, matched by id.

/** Pictures the window is drawing for the GM's preview. */
const artRequests = new Map<string, (png: Buffer | null) => void>()
/** Lengths of the player's audio files, measured by the window. */
const probeRequests = new Map<string, (d: Record<string, number>) => void>()
/** Battlemap pictures the window is drawing for the GM's look tool. */
const snapRequests = new Map<string, (a: MapSnapshotAnswer) => void>()
let artSeq = 0

export interface WindowRenderers {
  renderArt(art: ArtRecipe): Promise<Buffer | null>
  probeDurations(paths: string[]): Promise<Record<string, number>>
  /** Draw an SVG to a PNG in the window (scene card and map previews for the GM). */
  renderSvg(svg: string, width: number, height: number): Promise<Buffer | null>
  /** Draw a letter or paper to a PNG in the window. */
  renderPaper(paper: HandoutView, pages?: number[]): Promise<Buffer | null>
  /** Stills of a signature move the GM made, on one sheet. */
  filmMove(req: Omit<MoveFilmRequest, 'id'>): Promise<Buffer | null>
  /** A picture of a battlemap for the GM (look tool), or why there is none. */
  snapshotMap(req: Omit<MapSnapshotRequest, 'id'>): Promise<MapSnapshotAnswer>
}

/** The window can draw pictures for the GM even while it is minimised or behind other windows (off screen). */
const canDraw = (ctx: IpcContext): boolean => {
  const win = ctx.win()
  return !!win && !win.isDestroyed() && ctx.rendererReady()
}

export function windowRenderers(ctx: IpcContext): WindowRenderers {
  return {
    renderArt(art) {
      const win = ctx.win()
      if (!win || !canDraw(ctx)) return Promise.resolve(null)
      const id = `a${++artSeq}`
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          artRequests.delete(id)
          resolve(null)
        }, 4000)
        artRequests.set(id, (png) => {
          clearTimeout(timer)
          resolve(png)
        })
        win.webContents.send('art:render', { id, art })
      })
    },
    probeDurations(paths) {
      const win = ctx.win()
      if (!win || !ctx.rendererReady() || !paths.length) return Promise.resolve({})
      const id = `p${++artSeq}`
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          probeRequests.delete(id)
          resolve({})
        }, 6000)
        probeRequests.set(id, (d) => {
          clearTimeout(timer)
          resolve(d)
        })
        win.webContents.send('audio:probe', { id, files: paths.map((p) => ({ path: p, url: audioUrl(p) })) })
      })
    },
    renderSvg(svg, width, height) {
      const win = ctx.win()
      if (!win || !canDraw(ctx)) return Promise.resolve(null)
      const id = `s${++artSeq}`
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          artRequests.delete(id)
          resolve(null)
        }, 6000)
        artRequests.set(id, (png) => {
          clearTimeout(timer)
          resolve(png)
        })
        win.webContents.send('svg:render', { id, svg, width, height })
      })
    },
    renderPaper(paper, pages) {
      const win = ctx.win()
      if (!win || !canDraw(ctx)) return Promise.resolve(null)
      const id = `h${++artSeq}`
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          artRequests.delete(id)
          resolve(null)
        }, paper.book ? 30_000 : 8000)
        artRequests.set(id, (png) => {
          clearTimeout(timer)
          resolve(png)
        })
        win.webContents.send('paper:render', { id, paper, pages })
      })
    },
    filmMove(req) {
      const win = ctx.win()
      if (!win || !canDraw(ctx)) return Promise.resolve(null)
      const id = `f${++artSeq}`
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          artRequests.delete(id)
          resolve(null)
        }, 20000)
        artRequests.set(id, (png) => {
          clearTimeout(timer)
          resolve(png)
        })
        win.webContents.send('move:film', { ...req, id })
      })
    },
    snapshotMap(req) {
      const win = ctx.win()
      if (!win || !canDraw(ctx)) return Promise.resolve({ ok: false, reason: 'The app window is not open.' })
      const id = `m${++artSeq}`
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          snapRequests.delete(id)
          resolve({ ok: false, reason: 'The window did not answer in time.' })
        }, 8000)
        snapRequests.set(id, (a) => {
          clearTimeout(timer)
          resolve(a)
        })
        win.webContents.send('map:snapshot', { ...req, id })
      })
    }
  }
}

/** The window's answers to the requests above. */
export function registerRenderIpc(): void {
  ipcMain.on('audio:probed', (_e, id: unknown, d: unknown) => {
    if (typeof id !== 'string' || !d || typeof d !== 'object') return
    const done = probeRequests.get(id)
    if (!done) return
    probeRequests.delete(id)
    const out: Record<string, number> = {}
    for (const [k, v] of Object.entries(d as Record<string, unknown>)) if (typeof v === 'number' && Number.isFinite(v)) out[k] = v
    done(out)
  })
  ipcMain.on('map:snapshotted', (_e, id: unknown, a: unknown) => {
    if (typeof id !== 'string') return
    const done = snapRequests.get(id)
    if (!done) return
    snapRequests.delete(id)
    const r = a as { ok?: unknown; url?: unknown; live?: unknown; reason?: unknown } | null
    if (r && r.ok === true && typeof r.url === 'string' && /^data:image\/(png|jpeg);base64,/.test(r.url) && r.url.length < 12_000_000) {
      done({ ok: true, url: r.url, live: r.live === true })
    } else done({ ok: false, reason: r && typeof r.reason === 'string' ? r.reason.slice(0, 300) : 'The window could not draw it.' })
  })
  ipcMain.on('art:rendered', (_e, id: unknown, png: unknown) => {
    if (typeof id !== 'string') return
    const done = artRequests.get(id)
    if (!done) return
    artRequests.delete(id)
    done(typeof png === 'string' && /^data:image\/(png|jpeg);base64,/.test(png) && png.length < 6_000_000 ? Buffer.from(png.slice(png.indexOf(',') + 1), 'base64') : null)
  })
}
