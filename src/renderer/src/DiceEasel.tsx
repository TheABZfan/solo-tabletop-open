import { useEffect, useRef, useState } from 'react'
import type { DiceLook } from '../../shared/diceLook'

const N = 24
type Pen = 'body' | 'second' | 'accent' | 'ink'
const PENS: [Pen, string][] = [['body', 'Bare die'], ['second', 'Second colour'], ['accent', 'Accent'], ['ink', "The numbers' colour"]]

/** Something to start from: a small knot. */
const knot = (): (Pen | null)[] =>
  Array.from({ length: N * N }, (_, i) => {
    const a = Math.abs((i % N) - 11.5)
    const b = Math.abs(Math.floor(i / N) - 11.5)
    const d = a + b
    return d > 10 && d < 13 ? 'second' : (Math.max(a, b) < 3 && d < 5) || (Math.abs(a - b) < 1 && d > 15) ? 'accent' : null
  })

/** A picture from the player's PC on the dice, or a pattern they paint on a small grid. */
export function DiceEasel({ look, onEdit, onNote }: { look: DiceLook; onEdit: (p: Partial<DiceLook>, key?: string) => void; onNote: (m: string) => void }): JSX.Element {
  const [open, setOpen] = useState(false)
  const [pen, setPen] = useState<Pen>('second')
  const [mirror, setMirror] = useState(true)
  const cells = useRef(knot())
  const board = useRef<HTMLCanvasElement>(null)
  const where = look.pictureOn ?? 'tiled'

  const paint = (): void => {
    const g = board.current?.getContext('2d')
    cells.current.forEach((c, i) => {
      if (!g) return
      g.fillStyle = look[c ?? 'body']
      g.fillRect(i % N, Math.floor(i / N), 1, 1)
    })
  }
  useEffect(paint)

  const wear = (picture: string, key = ''): void => onEdit({ picture, pictureOn: where, ...(where === 'top' ? {} : { pattern: 'picture' as const }) }, key)
  const wearBoard = (): void => {
    const c = document.createElement('canvas')
    c.width = c.height = 384
    const g = c.getContext('2d')!
    g.imageSmoothingEnabled = false
    g.drawImage(board.current!, 0, 0, 384, 384)
    wear(c.toDataURL())
  }
  const choose = async (file: File | undefined): Promise<void> => {
    if (!file) return
    try {
      const b = await createImageBitmap(file)
      const c = document.createElement('canvas')
      c.width = c.height = 512
      const k = 512 / Math.max(b.width, b.height)
      c.getContext('2d')!.drawImage(b, 256 - (b.width * k) / 2, 256 - (b.height * k) / 2, b.width * k, b.height * k)
      wear(c.toDataURL('image/webp', 0.85))
      setOpen(false)
    } catch {
      onNote("That file couldn't be read as a picture.")
    }
  }
  const dab = (e: React.PointerEvent): void => {
    const r = board.current!.getBoundingClientRect()
    const x = Math.floor(((e.clientX - r.left) / r.width) * N)
    const y = Math.floor(((e.clientY - r.top) / r.height) * N)
    if (x < 0 || y < 0 || x >= N || y >= N) return
    const spots = mirror ? [[x, y], [N - 1 - x, y], [x, N - 1 - y], [N - 1 - x, N - 1 - y]] : [[x, y]]
    for (const [a, b] of spots) cells.current[b * N + a] = pen === 'body' ? null : pen
    paint()
  }

  return (
    <section>
      <h3>Your own picture or pattern</h3>
      <div className="dw-chips">
        <label className="dw-file">
          Choose a picture
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              void choose(e.target.files?.[0])
              e.target.value = ''
            }}
            data-testid="dice-picture"
          />
        </label>
        <button aria-expanded={open} onClick={() => setOpen(!open)} data-testid="dice-draw">
          Draw a pattern
        </button>
        {look.picture && <button onClick={() => onEdit({ picture: undefined, ...(look.pattern === 'picture' ? { pattern: 'plain' } : {}) })}>Remove</button>}
      </div>
      <label className="dw-row">
        <span>Where</span>
        <select
          value={where}
          onChange={(e) => {
            const pictureOn = e.target.value as typeof where
            onEdit({ pictureOn, ...(!look.picture ? {} : pictureOn !== 'top' ? { pattern: 'picture' } : look.pattern === 'picture' ? { pattern: 'plain' } : {}) })
          }}
        >
          <option value="tiled">Repeated all over</option>
          <option value="sides">Once on each side</option>
          <option value="top">In place of the highest number</option>
        </select>
      </label>
      {open && (
        <div className="dw-easel">
          <canvas
            ref={board}
            width={N}
            height={N}
            aria-label="Pattern to paint"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              dab(e)
            }}
            onPointerMove={(e) => e.buttons && dab(e)}
            onPointerUp={wearBoard}
            data-testid="dice-board"
          />
          <div className="dw-pens" role="group" aria-label="Paint with">
            {PENS.map(([p, n]) => (
              <button key={p} className={p === pen ? 'active' : ''} aria-pressed={p === pen} aria-label={n} title={n} style={{ background: look[p] }} onClick={() => setPen(p)} />
            ))}
          </div>
          <label className="dw-tick">
            <input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} /> Mirror every stroke four ways
          </label>
          <button
            onClick={() => {
              cells.current = cells.current.map(() => null)
              paint()
              wearBoard()
            }}
          >
            Clear
          </button>
        </div>
      )}
    </section>
  )
}
