import { Container, Graphics, Rectangle, Sprite, type Renderer } from 'pixi.js'
import { SpellFx, type FxClock } from './spellFx'
import { readyPictures } from './drawnFx'
import { artTextures } from './tokenTextures'
import { CELL, MARGIN } from './mapDraw'
import { impactMs } from '../../shared/effectTiming'
import { resolveEffect } from '../../shared/effects'
import { CREATURE_SPREAD } from '../../shared/creatureArt'
import { CreatureArtSchema, type ArtRecipe } from '../../shared/tokenArt'
import { MANY, blowOf, moveMs, otherParts, readyPart } from '../../shared/signatureMoves'
import type { MoveFilmRequest } from '../../shared/look'

/**
 * A signature move as a sheet of nine stills, for the GM who drew it: the real effects, run by hand off screen on a bare
 * floor, from its creature on the left to two people on the right. Nothing of it reaches the player's screen.
 */

const COLS = 13
const ROWS = 7.5
const SHOTS = 9
const ACROSS = 3
const WIDE = 460
const STEP = 1000 / 30

const TARGET = CreatureArtSchema.parse({ kind: 'creature', template: 'person', preset: 'steel', side: 'party' })

export async function filmMove(renderer: Renderer, req: MoveFilmRequest): Promise<string | null> {
  const { move } = req
  const half = req.squares / 2
  const caster = { x: Math.max(3.4, 1.2 + half), y: ROWS / 2 }
  const target = { x: 9.8, y: ROWS / 2 }
  const second = { x: 9.8, y: ROWS / 2 + 1.5 }
  const blow = blowOf(move)
  const p = move.parts[blow]
  const ready = readyPart(move, p)
  const fx = resolveEffect({ ...ready, ...(req.miss ? { miss: true } : {}) }, caster, p.at === 'caster' ? caster : req.miss ? { x: target.x + 0.9, y: target.y - 0.6 } : target)
  if (ready.travel) fx.travel = true
  if (MANY.has(fx.recipe) && p.at !== 'caster') fx.points = [second]
  const start = p.start ?? 0
  const parts = [{ fx, start }, ...otherParts(move, { caster, target: fx.miss ? fx.to : target, points: [second], caught: move.harm === false ? [] : [target, second], miss: !!req.miss })]
  const total = moveMs(parts)
  const land = start + impactMs(fx)
  const times = Array.from({ length: SHOTS - 1 }, (_, i) => ((i + 0.5) / (SHOTS - 1)) * total)
  // One of them is the moment it strikes.
  const shots = [...times, Math.min(total - STEP, land + 70)].sort((a, b) => a - b)

  await readyPictures(parts.map((x) => x.fx), true)
  const stage = new Container()
  const ground = new Graphics()
  ground.rect(0, 0, COLS * CELL + MARGIN * 2, Math.ceil(ROWS) * CELL + MARGIN * 2).fill(0x4a463f)
  for (let c = 0; c <= COLS; c++) ground.moveTo(MARGIN + c * CELL, 0).lineTo(MARGIN + c * CELL, (ROWS + 2) * CELL)
  for (let r = 0; r <= ROWS + 1; r++) ground.moveTo(0, MARGIN + (r - 0.25) * CELL).lineTo((COLS + 2) * CELL, MARGIN + (r - 0.25) * CELL)
  ground.stroke({ color: 0x2f2c27, width: 1.5 })
  const [floor, tokens, air] = [new Container(), new Container(), new Container()]
  stage.addChild(ground, floor, tokens, air)
  const stand = async (art: ArtRecipe, at: { x: number; y: number }, squares: number, turn: number): Promise<Sprite> => {
    const t = await artTextures(art, squares)
    const s = new Sprite(t?.frames[0])
    s.anchor.set(0.5)
    if (t) s.scale.set((squares * CELL * (t.creature?.spread ?? CREATURE_SPREAD)) / t.frames[0].width)
    s.position.set(MARGIN + at.x * CELL, MARGIN + at.y * CELL)
    s.rotation = turn
    tokens.addChild(s)
    return s
  }
  const boss = await stand(req.art ?? TARGET, caster, req.squares, Math.PI / 2)
  const after = req.becomes ? await stand(req.becomes, caster, req.squares, Math.PI / 2) : null
  await stand(TARGET, target, 1, -Math.PI / 2)
  await stand(TARGET, second, 1, -Math.PI / 2)

  let now = 0
  let ids = 0
  const waiting = new Map<number, () => void>()
  const clock: FxClock = {
    now: () => now,
    next: (f) => {
      waiting.set(++ids, f)
      return ids
    },
    cancel: (id) => void waiting.delete(id)
  }
  const play = new SpellFx(floor, air, () => undefined, undefined, undefined, clock)
  const tall = Math.round((WIDE * ROWS) / COLS)
  const sheet = document.createElement('canvas')
  sheet.width = ACROSS * WIDE + (ACROSS - 1) * 6
  sheet.height = (SHOTS / ACROSS) * tall + (SHOTS / ACROSS - 1) * 6
  const ctx = sheet.getContext('2d')!
  const frame = new Rectangle(MARGIN, MARGIN, COLS * CELL, ROWS * CELL)
  try {
    void play.playAll(parts)
    // The pictures are ready, so it sets off as soon as the promises have run.
    await new Promise((r) => setTimeout(r, 0))
    let shot = 0
    while (shot < shots.length && now < total + 500) {
      now += STEP
      const due = [...waiting.values()]
      waiting.clear()
      for (const f of due) f()
      play.tick(STEP)
      // Parts that have just waited their moment out begin.
      await Promise.resolve()
      while (shot < shots.length && now >= shots[shot]) {
        const done = now >= land
        boss.visible = req.then === 'appears' ? done : !(done && (req.then === 'vanishes' || after))
        if (after) after.visible = done
        const pic = renderer.extract.canvas({ target: stage, frame, resolution: WIDE / frame.width, clearColor: 0x4a463f }) as HTMLCanvasElement
        const [x, y] = [(shot % ACROSS) * (WIDE + 6), Math.floor(shot / ACROSS) * (tall + 6)]
        ctx.drawImage(pic, x, y, WIDE, tall)
        ctx.font = '600 17px sans-serif'
        ctx.fillStyle = '#000000aa'
        ctx.fillRect(x, y, 78, 25)
        ctx.fillStyle = '#ffffff'
        ctx.fillText(`${(now / 1000).toFixed(2)} s`, x + 9, y + 18)
        shot++
      }
    }
  } finally {
    play.stopAll()
    stage.destroy({ children: true })
  }
  return sheet.toDataURL('image/png')
}
