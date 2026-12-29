import path from 'node:path'
import { z } from 'zod'
import { forged, HAND_STYLES, inMood, penFor, PenSchema, type HandStyle, type Mood, type Pen, type PenChoice } from '../shared/handwriting'
import { JsonStore } from './jsonStore'

// Whose handwriting is whose. It is the GM's secret (gm-secrets/hands.json): an unsigned letter shows a hand the player may know, and
// nothing in the paper's own file says whose it is.

const handsFile = z.object({ hands: z.record(z.string(), z.object({ name: z.string(), pen: PenSchema })) })

export interface Writing {
  writer?: string
  /** Whose hand the writer copies. */
  imitates?: string
  mood?: Mood
  pen?: PenChoice
}

export class Hands {
  readonly store: JsonStore<typeof handsFile>

  constructor(dir: string) {
    this.store = new JsonStore(path.join(dir, 'gm-secrets', 'hands.json'), handsFile, { whenMissing: () => ({ hands: {} }) })
  }

  /** This person's handwriting: the one on file, or a new one that nobody else has while there are styles left. */
  async of(name: string, said?: PenChoice): Promise<{ pen: Pen; isNew: boolean }> {
    const key = name.trim().toLowerCase()
    const known = this.store.current?.hands[key]
    if (known) return { pen: known.pen, isNew: false }
    return this.store.update<{ pen: Pen; isNew: boolean }>((cur) => {
      const had = Object.hasOwn(cur.hands, key) ? cur.hands[key] : undefined
      if (had) return { next: cur, result: { pen: had.pen, isNew: false } }
      const pen = penFor(name, said, Object.values(cur.hands).map((h) => h.pen.style))
      return { next: { hands: { ...cur.hands, [key]: { name: name.trim(), pen } } }, result: { pen, isNew: true } }
    })
  }

  /** The pen for one piece of writing, and what the GM should hear about it. */
  async write(w: Writing): Promise<{ pen?: Pen; say: string[] }> {
    if (!w.writer) return { ...(w.pen || w.mood ? { pen: inMood(penFor('nobody', { style: 'clerk', ...w.pen }), w.mood) } : {}), say: ['No writer given, so this handwriting is not remembered.'] }
    const own = await this.of(w.writer, w.pen)
    const tell = (name: string, h: { pen: Pen; isNew: boolean }): string => `${name} writes in the "${h.pen.style}" style (${HAND_STYLES[h.pen.style].who})${h.isNew ? ', remembered from now on' : ', as before'}.`
    const say = [tell(w.writer, own)]
    if (w.pen && !own.isNew) say.push(`The pen you gave was not used, only its ink: ${w.writer}'s handwriting is already known (handout hands lists them, forget_hand starts one over).`)
    let pen = own.pen
    if (w.imitates && w.imitates.trim().toLowerCase() !== w.writer.trim().toLowerCase()) {
      const real = await this.of(w.imitates)
      say.push(tell(w.imitates, real), `This one is a copy of ${w.imitates}'s hand by ${w.writer}: close, but the lines shiver and it leans and measures a little differently.`)
      pen = forged(real.pen, own.pen)
    }
    return { pen: inMood({ ...pen, ...(w.pen?.ink ? { ink: w.pen.ink } : {}) }, w.mood), say }
  }

  list(): { name: string; style: HandStyle }[] {
    return Object.values(this.store.current?.hands ?? {}).map((h) => ({ name: h.name, style: h.pen.style }))
  }

  forget(name: string): Promise<boolean> {
    const key = name.trim().toLowerCase()
    return this.store.update((cur) => {
      const { [key]: gone, ...hands } = cur.hands
      return { next: { hands }, result: !!gone }
    })
  }
}
