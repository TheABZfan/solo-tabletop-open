import { Container, Graphics, Text } from 'pixi.js'
import type { SceneView, TokenView } from '../../shared/scene'
import {
  MARK_COLORS,
  markGeometry,
  markSizeText,
  markSquares,
  snapFeet,
  snapHalf,
  tokenInMark,
  type Mark,
  type MarkKind,
  type MarkView,
  type PlayerMarkInput,
  type Pt2,
  type SavedMark
} from '../../shared/mapMarks'
import { CELL, MARGIN } from './mapDraw'

/**
 * Shapes on the battlemap (cones, circles, squares, rectangles, lines, custom outlines). Every shape on the map
 * is drawn here, and while the Shapes tool is on, the player puts new ones down by dragging, picks one to move it,
 * drags its handle to turn or size it, and sees who is inside. The main process keeps them and tells the GM.
 */

const hex = (c: string | undefined): number => parseInt((c ?? MARK_COLORS[0]).replace('#', ''), 16) || 0xf2c94c
const FONT = 'Palatino Linotype, Book Antiqua, Georgia, serif'
/** Pixels from a handle that still count as grabbing it. */
const GRAB = 14

/** What the Shapes panel has picked for the next shape. */
export interface MarkOptions {
  kind: MarkKind
  color: string
  name: string
  /** Feet: radius, side or length (used for a plain click, and as the starting size). */
  size: number
  /** Feet: line width, rectangle width. */
  width: number
  /** Feet: rectangle height. */
  height: number
  /** A saved shape to stamp down with the next click (null: draw a new one). */
  stamp: SavedMark | null
}

/** What the panel shows about the shape being drawn or changed. */
export interface MarkDraftInfo {
  /** "15 ft cone", "custom shape: 4 corners". */
  text: string
  inside: string[]
}

export interface MarkCallbacks {
  add(input: PlayerMarkInput): void
  update(id: string, patch: Partial<Omit<PlayerMarkInput, 'kind'>>): void
  select(id: string | null): void
  draft(info: MarkDraftInfo | null): void
  /** A saved shape was stamped down (the stamp is used up). */
  stamped?(): void
}

type Edit =
  | { type: 'place'; kind: MarkKind; from: Pt2; to: Pt2; moved: boolean }
  | { type: 'move'; id: string; grab: Pt2; start: Pt2; delta: Pt2; moved: boolean }
  | { type: 'handle'; id: string; mark: Mark }

/** Squares (from A1's corner) to pixels and back. */
const px = (p: Pt2): Pt2 => ({ x: MARGIN + p.x * CELL, y: MARGIN + p.y * CELL })
const sq = (p: Pt2): Pt2 => ({ x: (p.x - MARGIN) / CELL, y: (p.y - MARGIN) / CELL })
const deg = (a: number): number => Math.round((a * 180) / Math.PI)

export class MarkLayer {
  /** The shapes, drawn between the grid and the tokens. */
  readonly view = new Container()
  /** Handles, the shape being drawn and size labels: over everything while the tool is on. */
  readonly over = new Container()
  private g = new Graphics()
  private labels = new Container()
  private hg = new Graphics()
  private hlabels = new Container()
  private marks: MarkView[] = []
  private scene: SceneView | null = null
  private active = false
  private selected: string | null = null
  private edit: Edit | null = null
  /** Corners of a custom outline being drawn (squares). */
  private outline: Pt2[] = []
  private hover: Pt2 | null = null
  private lastClick = 0
  private lastClickAt: Pt2 = { x: -99, y: -99 }
  private key = ''
  opts: MarkOptions = { kind: 'cone', color: MARK_COLORS[0], name: '', size: 15, width: 5, height: 10, stamp: null }

  /** `tokenAt` gives a token sprite's live position (pixels), so shapes pinned to a walking token follow it. */
  constructor(
    private tokenAt: (id: string) => Pt2 | null,
    private cb: MarkCallbacks
  ) {
    this.view.addChild(this.g, this.labels)
    this.over.addChild(this.hg, this.hlabels)
    this.view.label = 'marks'
  }

  private get feet(): number {
    return this.scene?.grid.feet || 5
  }

  /** New scene state from the main process. */
  update(scene: SceneView | null): void {
    const sceneChanged = this.scene?.id !== scene?.id
    this.scene = scene
    this.marks = scene?.marks ?? []
    if (sceneChanged) {
      this.cancel()
      this.setSelected(null)
    } else if (this.selected && !this.marks.some((m) => m.id === this.selected)) this.setSelected(null)
    // A change the main process confirmed ends a move or a handle drag that waited for it.
    this.key = ''
    this.draw()
  }

  /** The Shapes tool was picked (or put away). */
  setActive(on: boolean): void {
    if (on === this.active) return
    this.active = on
    if (!on) {
      this.cancel()
      this.setSelected(null)
    }
    this.key = ''
    this.draw()
  }

  get isActive(): boolean {
    return this.active
  }

  get selectedId(): string | null {
    return this.selected
  }

  selectedMark(): MarkView | null {
    return this.marks.find((m) => m.id === this.selected) ?? null
  }

  setSelected(id: string | null): void {
    if (id === this.selected) return
    this.selected = id
    this.cb.select(id)
    this.key = ''
    this.draw()
    this.emitDraft()
  }

  /** The panel changed what the next shape will be: the preview follows. */
  setOptions(o: Partial<MarkOptions>): void {
    const kindChanged = o.kind !== undefined && o.kind !== this.opts.kind
    this.opts = { ...this.opts, ...o }
    if (kindChanged) this.outline = []
    this.key = ''
    this.draw()
  }

  /** Where a shape is drawn right now (squares): pinned ones ride on their token's sprite. */
  private placeOf(m: MarkView): Pt2 {
    if (m.token) {
      const p = this.tokenAt(m.token)
      if (p) {
        const c = sq(p)
        return { x: c.x + m.x, y: c.y + m.y }
      }
    }
    return m.at
  }

  /** Called every frame: redraw only when something moved. */
  animate(): void {
    if (!this.marks.some((m) => m.token)) return
    const k = this.marks.map((m) => (m.token ? JSON.stringify(this.placeOf(m)) : '')).join('|')
    if (k !== this.key) this.draw()
  }

  // ------------------------------------------------------------------ input (squares are world pixels here)

  private snap(p: Pt2, corners = false): Pt2 {
    const s = sq(p)
    return corners ? { x: Math.round(s.x), y: Math.round(s.y) } : { x: snapHalf(s.x), y: snapHalf(s.y) }
  }

  /** The shape under a point (topmost first). */
  private markAt(p: Pt2): MarkView | null {
    const s = sq(p)
    for (const m of [...this.marks].reverse()) {
      const g = markGeometry(m, this.placeOf(m), this.feet)
      if ('circle' in g ? Math.hypot(s.x - g.circle.x, s.y - g.circle.y) <= g.circle.r : polyHit(g.poly, s)) return m
    }
    return null
  }

  /** The selected shape's handle (pixels): the tip of a cone or line, the edge of a circle, a turning knob for the rest. */
  private handleOf(m: MarkView): Pt2 | null {
    const at = this.placeOf(m)
    const f = ((m.facing ?? 0) * Math.PI) / 180
    const u = { x: Math.cos(f), y: Math.sin(f) }
    const k = this.feet
    switch (m.kind) {
      case 'circle':
        return px({ x: at.x + (m.size ?? 20) / k, y: at.y })
      case 'cone':
      case 'line': {
        const l = (m.size ?? (m.kind === 'cone' ? 15 : 30)) / k
        return px({ x: at.x + u.x * l, y: at.y + u.y * l })
      }
      default: {
        const g = markGeometry(m, at, k)
        if ('circle' in g) return null
        const reach = Math.max(...g.poly.map((p) => Math.hypot(p.x - at.x, p.y - at.y))) + 0.6
        return px({ x: at.x + u.x * reach, y: at.y + u.y * reach })
      }
    }
  }

  /** Pointer down on the map (world pixels). True when the Shapes tool used it. */
  down(p: Pt2, button: number): boolean {
    if (!this.active || !this.scene) return false
    if (button === 2) {
      // Right-click a shape to pick it (its colour, name and size are in the panel).
      const m = this.markAt(p)
      if (m) {
        this.setSelected(m.id)
        return true
      }
      return false
    }
    if (button !== 0) return false
    const now = performance.now()
    // A double-click is two quick clicks on the same spot (quick clicks on different corners are just corners).
    const dbl = now - this.lastClick < 350 && Math.hypot(p.x - this.lastClickAt.x, p.y - this.lastClickAt.y) < 8
    this.lastClick = now
    this.lastClickAt = p
    // The selected shape's handle.
    const sel = this.selectedMark()
    if (sel) {
      const h = this.handleOf(sel)
      if (h && Math.hypot(p.x - h.x, p.y - h.y) <= GRAB) {
        this.edit = { type: 'handle', id: sel.id, mark: { ...sel, ...this.absolute(sel) } }
        return true
      }
    }
    // A custom outline being drawn: each click adds a corner; a double-click or a click on the first corner finishes it.
    if (this.opts.kind === 'custom' && !this.opts.stamp && this.outline.length) {
      const c = this.snap(p, true)
      const first = this.outline[0]
      if ((dbl || (c.x === first.x && c.y === first.y)) && this.outline.length >= 3) this.finishOutline()
      else if (!this.outline.some((q) => q.x === c.x && q.y === c.y)) this.outline.push(c)
      this.draw()
      this.emitDraft()
      return true
    }
    const hit = this.markAt(p)
    if (hit) {
      this.setSelected(hit.id)
      const at = this.placeOf(hit)
      this.edit = { type: 'move', id: hit.id, grab: sq(p), start: at, delta: { x: 0, y: 0 }, moved: false }
      return true
    }
    this.setSelected(null)
    if (this.opts.stamp) {
      this.stampAt(this.snap(p))
      return true
    }
    if (this.opts.kind === 'custom') {
      this.outline = [this.snap(p, true)]
      this.draw()
      this.emitDraft()
      return true
    }
    const corners = this.opts.kind === 'square' || this.opts.kind === 'rect'
    const from = this.snap(p, corners)
    this.edit = { type: 'place', kind: this.opts.kind, from, to: from, moved: false }
    this.draw()
    this.emitDraft()
    return true
  }

  /** Pointer moved. True when the Shapes tool is using the drag. */
  move(p: Pt2): boolean {
    if (!this.active) return false
    const e = this.edit
    this.hover = sq(p)
    if (!e) {
      if (this.opts.kind === 'custom' && this.outline.length) this.draw()
      else if (this.opts.stamp) this.draw()
      return false
    }
    if (e.type === 'place') {
      const corners = e.kind === 'square' || e.kind === 'rect'
      const to = corners ? this.snap(p, true) : sq(p)
      if (Math.hypot(to.x - e.from.x, to.y - e.from.y) > 0.3) e.moved = true
      e.to = to
    } else if (e.type === 'move') {
      const s = sq(p)
      e.delta = { x: snapHalf(s.x - e.grab.x), y: snapHalf(s.y - e.grab.y) }
      if (e.delta.x || e.delta.y) e.moved = true
    } else {
      const m = e.mark
      const at = { x: m.x, y: m.y }
      const s = sq(p)
      const dx = s.x - at.x
      const dy = s.y - at.y
      const ang = deg(Math.atan2(dy, dx))
      if (m.kind === 'circle') e.mark = { ...m, size: snapFeet(Math.hypot(dx, dy) * this.feet, this.feet) }
      else if (m.kind === 'cone' || m.kind === 'line') e.mark = { ...m, facing: ang, size: snapFeet(Math.hypot(dx, dy) * this.feet, this.feet) }
      else e.mark = { ...m, facing: Math.round(ang / 15) * 15 }
    }
    this.draw()
    this.emitDraft()
    return true
  }

  /** Pointer up. True when the Shapes tool used it. */
  up(): boolean {
    const e = this.edit
    if (!this.active || !e) return false
    this.edit = null
    if (e.type === 'place') {
      const input = this.placed(e)
      if (input) this.cb.add(input)
    } else if (e.type === 'move') {
      const m = this.marks.find((x) => x.id === e.id)
      if (m && e.moved) {
        // Optimistic: draw it where it was dropped until the main process says so.
        const to = { x: e.start.x + e.delta.x, y: e.start.y + e.delta.y }
        this.cb.update(m.id, { x: to.x, y: to.y })
        this.marks = this.marks.map((x) => (x.id === m.id ? { ...x, at: to, ...(x.token ? { x: x.x + e.delta.x, y: x.y + e.delta.y } : { x: to.x, y: to.y }) } : x))
      }
    } else {
      const m = e.mark
      this.cb.update(e.id, { size: m.size, facing: m.facing })
      this.marks = this.marks.map((x) => (x.id === e.id ? { ...x, size: m.size, facing: m.facing } : x))
    }
    this.key = ''
    this.draw()
    this.emitDraft()
    return true
  }

  /** Esc: drop what is being drawn or dragged, then the selection. True when there was something to drop. */
  cancel(): boolean {
    if (this.edit || this.outline.length) {
      this.edit = null
      this.outline = []
      this.key = ''
      this.draw()
      this.emitDraft()
      return true
    }
    if (this.selected) {
      this.setSelected(null)
      return true
    }
    return false
  }

  /** Backspace while drawing a custom outline: take back the last corner. */
  undoCorner(): boolean {
    if (!this.outline.length) return false
    this.outline.pop()
    this.draw()
    this.emitDraft()
    return true
  }

  /** Enter: finish a custom outline. */
  finishOutline(): boolean {
    if (this.outline.length < 3) return false
    const [a, ...rest] = this.outline
    this.cb.add({ kind: 'custom', x: a.x, y: a.y, points: [{ x: 0, y: 0 }, ...rest.map((q) => ({ x: q.x - a.x, y: q.y - a.y }))], color: this.opts.color, ...this.named() })
    this.outline = []
    this.draw()
    this.emitDraft()
    return true
  }

  get drawingOutline(): boolean {
    return this.outline.length > 0
  }

  /** A shape's position and pin as absolute squares (what the window sends back). */
  private absolute(m: MarkView): { x: number; y: number } {
    return this.placeOf(m)
  }

  private named(): { name?: string } {
    const n = this.opts.name.trim()
    return n ? { name: n.slice(0, 40) } : {}
  }

  private stampAt(at: Pt2): void {
    const s = this.opts.stamp!
    this.cb.add({ ...s, ...(s.name || !this.opts.name.trim() ? {} : this.named()), x: at.x, y: at.y })
    this.opts = { ...this.opts, stamp: null }
    this.cb.stamped?.()
  }

  /** The shape a placing drag makes (a plain click uses the panel's sizes). */
  private placed(e: Extract<Edit, { type: 'place' }>): PlayerMarkInput | null {
    const k = this.feet
    const base = { color: this.opts.color, ...this.named() }
    const dx = e.to.x - e.from.x
    const dy = e.to.y - e.from.y
    const dist = Math.hypot(dx, dy)
    switch (e.kind) {
      case 'circle':
        return { kind: 'circle', x: e.from.x, y: e.from.y, size: e.moved ? snapFeet(dist * k, k) : this.opts.size, ...base }
      case 'cone':
      case 'line': {
        const size = e.moved ? snapFeet(dist * k, k) : this.opts.size
        const facing = e.moved ? deg(Math.atan2(dy, dx)) : 0
        return { kind: e.kind, x: e.from.x, y: e.from.y, size, facing, ...(e.kind === 'line' ? { width: this.opts.width } : {}), ...base }
      }
      case 'square': {
        if (!e.moved) {
          const h = this.opts.size / k / 2
          return { kind: 'square', x: e.from.x + h, y: e.from.y + h, size: this.opts.size, ...base }
        }
        const side = Math.max(1, Math.max(Math.abs(dx), Math.abs(dy)))
        return { kind: 'square', x: e.from.x + (Math.sign(dx) || 1) * (side / 2), y: e.from.y + (Math.sign(dy) || 1) * (side / 2), size: side * k, ...base }
      }
      case 'rect': {
        if (!e.moved || !dx || !dy) {
          const w = this.opts.width / k
          const h = this.opts.height / k
          return { kind: 'rect', x: e.from.x + w / 2, y: e.from.y + h / 2, width: this.opts.width, height: this.opts.height, ...base }
        }
        return { kind: 'rect', x: e.from.x + dx / 2, y: e.from.y + dy / 2, width: Math.abs(dx) * k, height: Math.abs(dy) * k, ...base }
      }
      default:
        return null
    }
  }

  /** The shape being drawn or changed, as a Mark (for drawing and for "who's inside"). */
  private draftMark(): Mark | null {
    const e = this.edit
    if (e?.type === 'place') {
      const input = this.placed(e)
      return input ? ({ id: '~draft', by: 'player', ...input } as Mark) : null
    }
    if (e?.type === 'handle') return { ...e.mark, token: undefined }
    if (e?.type === 'move') {
      const m = this.marks.find((x) => x.id === e.id)
      return m ? { ...m, token: undefined, x: e.start.x + e.delta.x, y: e.start.y + e.delta.y } : null
    }
    if (this.outline.length) {
      const pts = [...this.outline]
      if (this.hover) {
        const h = { x: Math.round(this.hover.x), y: Math.round(this.hover.y) }
        if (!pts.some((q) => q.x === h.x && q.y === h.y)) pts.push(h)
      }
      if (pts.length < 3) return null
      const a = pts[0]
      return { id: '~draft', kind: 'custom', by: 'player', x: a.x, y: a.y, points: pts.map((q) => ({ x: q.x - a.x, y: q.y - a.y })), color: this.opts.color }
    }
    if (this.opts.stamp && this.hover && this.active) {
      const at = { x: snapHalf(this.hover.x), y: snapHalf(this.hover.y) }
      return { id: '~draft', by: 'player', ...this.opts.stamp, x: at.x, y: at.y } as Mark
    }
    return null
  }

  /** Who the player can see inside a shape (the scene only holds tokens they can see). */
  private insideOf(m: Mark, at: Pt2): string[] {
    const g = markGeometry(m, at, this.feet)
    return (this.scene?.tokens ?? []).filter((t: TokenView) => t.id !== m.token && tokenInMark(g, t)).map((t) => t.name)
  }

  private emitDraft(): void {
    const d = this.draftMark()
    if (d) {
      const text = d.kind === 'custom' && this.outline.length ? `custom shape: ${this.outline.length} corner${this.outline.length === 1 ? '' : 's'}` : markSizeText(d)
      this.cb.draft({ text, inside: this.insideOf(d, { x: d.x, y: d.y }) })
      return
    }
    const sel = this.selectedMark()
    if (sel) this.cb.draft({ text: markSizeText(sel), inside: this.insideOf(sel, this.placeOf(sel)) })
    else this.cb.draft(null)
  }

  // ------------------------------------------------------------------ drawing

  private draw(): void {
    const editing = this.edit && this.edit.type !== 'place' ? this.edit.id : null
    const key = JSON.stringify([this.marks, this.selected, this.active, editing, this.marks.map((m) => (m.token ? this.placeOf(m) : null))])
    if (key !== this.key) {
      this.key = key
      this.g.clear()
      this.labels.removeChildren().forEach((c) => c.destroy())
      for (const m of this.marks) {
        if (m.id === editing) continue
        this.drawMark(this.g, this.labels, m, this.placeOf(m), m.id === this.selected)
      }
    }
    // The shape being drawn, the handle, and the outline's corners.
    this.hg.clear()
    this.hlabels.removeChildren().forEach((c) => c.destroy())
    if (!this.active) return
    const d = this.draftMark()
    if (d) this.drawMark(this.hg, this.hlabels, d, { x: d.x, y: d.y }, true, true)
    for (const [i, q] of this.outline.entries()) {
      const p = px(q)
      this.hg.circle(p.x, p.y, i === 0 ? 7 : 5).fill({ color: hex(this.opts.color), alpha: 0.95 }).stroke({ color: 0x101215, width: 2 })
    }
    const sel = this.selectedMark()
    if (sel && !this.edit) {
      const h = this.handleOf(sel)
      if (h) this.hg.circle(h.x, h.y, 8).fill({ color: 0xffffff, alpha: 0.95 }).stroke({ color: hex(sel.color), width: 3 })
    }
  }

  private drawMark(g: Graphics, labels: Container, m: Mark, at: Pt2, strong: boolean, draft = false): void {
    if (!this.scene) return
    const color = hex(m.color)
    const geo = markGeometry(m, at, this.feet)
    // The squares it covers, faintly, so the grid count is plain to see.
    if (strong) {
      for (const c of markSquares(geo, this.scene.grid)) g.rect(MARGIN + c.col * CELL + 2, MARGIN + c.row * CELL + 2, CELL - 4, CELL - 4).fill({ color, alpha: 0.16 })
    }
    if ('circle' in geo) {
      const c = px(geo.circle)
      g.circle(c.x, c.y, geo.circle.r * CELL).fill({ color, alpha: strong ? 0.18 : 0.12 }).stroke({ color, width: strong ? 4 : 3, alpha: 0.9 })
      g.circle(c.x, c.y, 4).fill({ color, alpha: 0.95 })
    } else {
      const pts = geo.poly.map(px)
      g.poly(pts.flatMap((p) => [p.x, p.y]), true).fill({ color, alpha: strong ? 0.18 : 0.12 }).stroke({ color, width: strong ? 4 : 3, alpha: 0.9, join: 'round' })
      if (m.kind === 'cone' || m.kind === 'line') {
        const o = px(at)
        g.circle(o.x, o.y, 5).fill({ color, alpha: 0.95 })
      }
    }
    // Its name and size, near its middle.
    const b = 'circle' in geo ? { x: geo.circle.x, y: geo.circle.y } : centroid(geo.poly)
    const words = [m.name, draft || strong ? markSizeText(m) : null].filter(Boolean).join(' · ')
    if (!words) return
    const t = new Text({ text: words, style: { fill: 0x101215, fontSize: 14, fontWeight: '700', fontFamily: FONT } })
    t.anchor.set(0.5)
    const p = px(b)
    const bg = new Graphics().roundRect(p.x - t.width / 2 - 6, p.y - t.height / 2 - 2, t.width + 12, t.height + 4, 6).fill({ color, alpha: 0.9 })
    t.position.set(p.x, p.y)
    labels.addChild(bg, t)
  }
}

function centroid(pts: Pt2[]): Pt2 {
  const n = pts.length || 1
  return { x: pts.reduce((s, p) => s + p.x, 0) / n, y: pts.reduce((s, p) => s + p.y, 0) / n }
}

function polyHit(pts: Pt2[], p: Pt2): boolean {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]
    const b = pts[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** Saved shapes ("my shapes") live on this PC, for every campaign. */
const SAVED_KEY = 'solo-tabletop.savedShapes'

export function loadSavedMarks(): SavedMark[] {
  try {
    const v = JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]') as unknown
    return Array.isArray(v) ? (v.filter((x) => x && typeof x === 'object' && typeof (x as SavedMark).kind === 'string') as SavedMark[]).slice(0, 30) : []
  } catch {
    return []
  }
}

export function storeSavedMarks(list: SavedMark[]): void {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(list.slice(0, 30)))
  } catch {
    // storage full or unavailable: the list just isn't kept
  }
}

/** A placed shape as a saved one (everything but where it is). */
export function toSaved(m: Mark): SavedMark {
  const { kind, name, size, width, height, facing, points, color } = m
  return Object.fromEntries(Object.entries({ kind, name, size, width, height, facing, points, color }).filter(([, v]) => v !== undefined)) as SavedMark
}
