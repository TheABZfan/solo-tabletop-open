import { Graphics, Sprite, type Texture } from 'pixi.js'
import { CELL } from './mapDraw'
import { dark } from '../../shared/creatures/kit'

type P = { x: number; y: number }

const FALL_MS = 480
const RISE_MS = 380

/**
 * How a creature's picture moves on its token: it steps when the token travels, turns into a swing, rocks back from a
 * blow, topples when it falls and gets up again. The token itself stays where it is for everything else on the map.
 */
export class Figure {
  /** Which way it faces (radians), before any swing or step. */
  facing: number
  /** How much it is walking, 0 to 1. */
  pace = 0
  private readonly scale: number
  private readonly shade: number
  private readonly shadeAt: P
  private last?: P
  private step = 0
  private feet?: Graphics[]
  private change?: { old: Sprite; age: number; ms: number; down: boolean; side: number }

  constructor(
    private pic: Sprite,
    private shadow: Sprite | undefined,
    private o: { walker: boolean; size: number; colors?: Record<string, string> }
  ) {
    this.facing = pic.rotation
    this.scale = pic.scale.x
    this.shade = shadow?.scale.x ?? 1
    this.shadeAt = { x: shadow?.x ?? 0, y: shadow?.y ?? 0 }
  }

  /** Topple from the picture it had into this one (or get up from it). speed 0: at once. */
  changeFrom(was: { texture: Texture; side: number; rotation: number }, down: boolean, speed: number): void {
    if (!speed || !this.pic.parent) return
    const old = new Sprite(was.texture)
    old.anchor.set(0.5)
    old.width = old.height = was.side
    old.rotation = was.rotation
    this.pic.parent.addChildAt(old, this.pic.parent.getChildIndex(this.pic) + 1)
    this.change = { old, age: 0, ms: down ? FALL_MS : RISE_MS, down, side: Math.sin(this.facing * 7) < 0 ? -1 : 1 }
    this.pic.alpha = 0
    if (this.shadow) this.shadow.alpha = 0
  }

  /** One frame. at: where the token is now. live: how strongly it may move (0: not at all). turn, size: its swing or flinch. */
  pose(dtMs: number, at: P, live: number, turn: number, size: number): void {
    if (this.pic.destroyed) return
    const gone = this.last ? Math.hypot(at.x - this.last.x, at.y - this.last.y) : 0
    this.last = { x: at.x, y: at.y }
    // A teleport or a new map is no step.
    const walked = live && gone < CELL * 0.7 ? gone : 0
    const want = Math.min(1, walked / Math.max(0.1, dtMs) / 0.12)
    this.pace += (want - this.pace) * (1 - Math.exp(-dtMs / 90))
    if (this.pace < 0.01) this.pace = 0
    // One step to about half a square, longer for the big.
    this.step += (walked / (CELL * 0.55 * Math.max(1, this.o.size * 0.8))) * Math.PI
    const swing = Math.sin(this.step) * this.pace * live
    let rot = this.facing + turn + swing * (this.o.walker ? 0.11 : 0.06)
    let k = size * (1 + 0.025 * Math.abs(Math.cos(this.step)) * this.pace * live)
    const side = swing * CELL * 0.022 * this.o.size
    let x = Math.cos(this.facing) * side
    let y = Math.sin(this.facing) * side
    const c = this.change
    if (c) {
      c.age += dtMs
      const u = Math.min(1, c.age / c.ms)
      const e = u * u
      // The old picture tips over and is gone by two thirds of the way; the new one lands with a small bounce.
      c.old.alpha = Math.max(0, 1 - Math.max(0, u - 0.25) / 0.4)
      c.old.rotation += (c.down ? 0.0034 * c.side : -0.0014 * c.side) * dtMs
      c.old.scale.set(c.old.scale.x * (c.down ? 1 - 0.0003 * dtMs : 1 + 0.0002 * dtMs))
      const v = Math.max(0, Math.min(1, (u - 0.25) / 0.4))
      this.pic.alpha = v
      if (this.shadow) this.shadow.alpha = v
      k *= c.down ? 1 + 0.16 * (1 - e) - 0.05 * Math.sin(Math.max(0, u - 0.6) * 2.5 * Math.PI) : 0.9 + 0.1 * u
      rot -= c.down ? 0.45 * c.side * (1 - e) : 0
      if (u >= 1) {
        c.old.destroy()
        this.change = undefined
      }
    }
    this.pic.rotation = rot
    this.pic.scale.set(this.scale * k)
    this.pic.position.set(x, y)
    if (this.shadow) {
      this.shadow.rotation = rot
      this.shadow.scale.set(this.shade * k)
      this.shadow.position.set(this.shadeAt.x + x, this.shadeAt.y + y)
    }
    if (this.o.walker) this.walk(live)
  }

  /** The boots of someone walking, showing ahead of and behind the body by turns. */
  private walk(live: number): void {
    if (!this.pace || !live) {
      for (const f of this.feet ?? []) f.visible = false
      return
    }
    if (!this.feet) {
      const parent = this.pic.parent
      if (!parent) return
      const boot = dark(this.o.colors?.grip ?? '#4a3420', 0.3)
      this.feet = [-1, 1].map(() => {
        const g = new Graphics().ellipse(0, 0, CELL * 0.062, CELL * 0.12).fill(boot).stroke({ color: 0x140d08, width: 1.2 })
        parent.addChildAt(g, parent.getChildIndex(this.shadow ?? this.pic))
        return g
      })
    }
    const w = this.pic.width / (CELL * 1.43)
    this.feet.forEach((foot, i) => {
      const s = i ? 1 : -1
      const across = s * CELL * 0.1 * w
      const along = -Math.sin(this.step) * s * CELL * 0.33 * this.pace * w
      foot.visible = true
      foot.scale.set(w)
      foot.rotation = this.facing
      foot.position.set(Math.cos(this.facing) * across + Math.sin(this.facing) * along, Math.sin(this.facing) * across - Math.cos(this.facing) * along)
    })
  }
}
