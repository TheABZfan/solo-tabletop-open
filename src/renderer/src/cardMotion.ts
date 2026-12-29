import type { Motion } from '../../shared/cardArt'
import { CARD_H, CARD_W, mix, shade } from '../../shared/cardDraw'
import { FOOT, TONGUES, fireLayers } from '../../shared/cardFire'

/**
 * What moves over the picture of a place: rain, snow, mist, flames, smoke and the flicker of lamps, on a see-through
 * canvas. The picture under it is drawn once and never again. Where everything is follows from the time alone.
 */

type Moved = Motion['moves'][number]
type Flame = Extract<Moved, { kind: 'flame' | 'coals' }>
type Blaze = Extract<Moved, { kind: 'blaze' }>
type Smoke = Extract<Moved, { kind: 'smoke' }>
type Bolt = Extract<Moved, { kind: 'bolt' }>
type Brush = CanvasRenderingContext2D

const FRAME = 1000 / 30
/** An even spread of numbers 0..1: always the same one for the same n. */
const spread = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}
const wrap = (v: number, by: number): number => ((v % by) + by) % by
/** A slow, uneven wavering, about -1..1. */
const waver = (t: number, n: number): number => (Math.sin(t * 7.3 + n * 5.1) + Math.sin(t * 11.9 + n * 2.7) + Math.sin(t * 17.7 + n * 9.3) * 0.7) / 2.7

function sheet(w: number, h: number): [HTMLCanvasElement, Brush] {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.ceil(w))
  c.height = Math.max(1, Math.ceil(h))
  return [c, c.getContext('2d')!]
}
const discs = new Map<string, HTMLCanvasElement>()
/** A round spot of a colour that fades outwards; `solid` is how much of it is full. */
function disc(col: string, solid: number): HTMLCanvasElement {
  const key = `${col} ${solid}`
  let c = discs.get(key)
  if (!c) {
    const [made, g] = sheet(128, 128)
    const fill = g.createRadialGradient(64, 64, 64 * solid, 64, 64, 64)
    fill.addColorStop(0, col)
    fill.addColorStop(1, `${col}00`)
    g.fillStyle = fill
    g.fillRect(0, 0, 128, 128)
    discs.set(key, (c = made))
    if (discs.size > 40) discs.delete(discs.keys().next().value!)
  }
  return c
}

function rain(g: Brush, t: number, { horizon, strength, slant }: Motion): void {
  // Far, middling and near: the near drops are longer, faster and fewer.
  for (const [n, long, speed, wide, alpha, salt] of [[210, 11, 620, 0.9, 0.24, 0], [130, 18, 900, 1.2, 0.3, 1000], [46, 30, 1250, 1.7, 0.3, 2000]] as const) {
    g.beginPath()
    for (let i = 0; i < n * strength; i++) {
      const y = wrap(spread(i + salt) * (CARD_H + 60) + t * speed * (0.9 + spread(i + salt + 0.5) * 0.2), CARD_H + 60) - 40
      const x = wrap(spread(i * 1.7 + salt + 7) * (CARD_W + 120) + y * slant, CARD_W + 120) - 60
      g.moveTo(x, y)
      g.lineTo(x + long * slant, y + long)
    }
    g.lineWidth = wide
    g.strokeStyle = `rgba(206,216,232,${alpha})`
    g.stroke()
  }
  // Drops breaking on the ground, bigger the nearer they are.
  const top = horizon + (CARD_H - horizon) * 0.42
  g.lineWidth = 1
  for (let i = 0; i < 44 * strength; i++) {
    const at = t / 0.45 + spread(i)
    const [n, p] = [Math.floor(at), at % 1]
    const near = spread(i * 3.1 + n * 17.3)
    const [x, y] = [spread(i * 5.3 + n * 7.7) * CARD_W, top + near * (CARD_H - top)]
    const r = (2 + near * 6) * (0.3 + p)
    g.strokeStyle = `rgba(214,224,238,${(0.34 * (1 - p)).toFixed(3)})`
    g.beginPath()
    g.ellipse(x, y, r, r * 0.34, 0, 0, Math.PI * 2)
    g.stroke()
  }
}

function snow(g: Brush, t: number): void {
  for (const [n, r, speed, alpha, salt] of [[170, 1.1, 24, 0.55, 0], [110, 1.8, 38, 0.7, 1000], [36, 2.5, 60, 0.75, 2000]] as const) {
    g.beginPath()
    for (let i = 0; i < n; i++) {
      const y = wrap(spread(i + salt) * (CARD_H + 20) + t * speed * (0.8 + spread(i + salt + 0.5) * 0.4), CARD_H + 20) - 10
      const x = wrap(spread(i * 1.7 + salt + 7) * (CARD_W + 40) + Math.sin(t * (0.5 + spread(i) * 0.6) + i) * 11 + t * speed * 0.18, CARD_W + 40) - 20
      const size = r * (0.75 + spread(i * 2.3 + salt) * 0.5)
      g.moveTo(x + size, y)
      g.arc(x, y, size, 0, Math.PI * 2)
    }
    g.fillStyle = `rgba(255,255,255,${alpha})`
    g.fill()
  }
}

/** Leaves and dust that the wind drives past. */
function gusts(g: Brush, t: number, m: Motion): void {
  for (let i = 0; i < 15; i++) {
    const near = spread(i * 3.7)
    const y = m.horizon - 30 + near * (CARD_H - m.horizon) + Math.sin(t * (1.6 + spread(i)) + i * 2) * (8 + near * 16)
    const x = wrap(spread(i * 1.3) * (CARD_W + 200) + t * (110 + near * 190) * (0.8 + 0.2 * Math.sin(t * 0.7 + i)), CARD_W + 200) - 100
    const size = 1.6 + near * 3.2
    g.fillStyle = ['#8a6a34', '#a8843e', '#6e7a3a'][i % 3]
    g.globalAlpha = 0.75
    g.beginPath()
    g.ellipse(x, y, size, size * (0.15 + 0.4 * Math.abs(Math.sin(t * 5 + i * 3))), t * 3 + i, 0, Math.PI * 2)
    g.fill()
  }
  g.globalAlpha = 1
}

/** Flakes of soot drifting down. */
function ash(g: Brush, t: number): void {
  g.fillStyle = 'rgba(60,52,48,0.6)'
  g.beginPath()
  for (let i = 0; i < 46; i++) {
    const y = wrap(spread(i) * (CARD_H + 20) + t * (12 + spread(i + 0.5) * 12), CARD_H + 20) - 10
    const x = wrap(spread(i * 1.7 + 7) * (CARD_W + 40) + Math.sin(t * 0.5 + i) * 14 + t * 7, CARD_W + 40) - 20
    const size = 0.8 + spread(i * 2.3) * 1.3
    g.moveTo(x + size, y)
    g.ellipse(x, y, size, size * 0.6, i, 0, Math.PI * 2)
  }
  g.fill()
}

/** Lightning now and then, never twice in quick succession: one stroke that fades, and its light in the cloud. */
function bolt(g: Brush, m: Bolt, t: number): void {
  const every = 11
  const n = Math.floor(t / every)
  const at = t - n * every - 2 - spread(n * 3.3) * 7
  if (at < 0 || at > 0.9) return
  const glow = disc('#c8d6ff', 0)
  g.globalAlpha = 0.5 * (1 - at / 0.9)
  g.drawImage(glow, m.x - 170, m.y0 - 60, 340, 190)
  // Some light up only the cloud.
  if (at < 0.45 && spread(n * 7.9) < 0.7) {
    const path = new Path2D(m.d)
    g.lineJoin = g.lineCap = 'round'
    for (const [w, col, o] of [[7, '#9ab0f0', 0.3], [2, '#ffffff', 1]] as const) {
      g.globalAlpha = o * (1 - at / 0.45)
      g.lineWidth = w
      g.strokeStyle = col
      g.stroke(path)
    }
  }
  g.globalAlpha = 1
}

function mist(g: Brush, t: number, m: Motion): void {
  const bank = disc(m.mist, 0)
  for (let i = 0; i < 7; i++) {
    const [w, h] = [CARD_W * (0.5 + spread(i) * 0.4), 90 + spread(i + 3) * 110]
    const x = wrap(spread(i * 2.9) * (CARD_W + w) + t * (5 + spread(i + 9) * 9), CARD_W + w) - w
    g.globalAlpha = 0.26 + Math.sin(t * 0.25 + i * 2) * 0.1
    g.drawImage(bank, x, m.horizon - h * 0.75 + spread(i + 5) * 60, w, h)
  }
  g.globalAlpha = 1
}

/** One lick of fire from its foot to a point that sways. */
function lick(g: Brush, x: number, y: number, w: number, h: number, sway: number, foot = 0): void {
  g.moveTo(x - w / 2, y)
  g.bezierCurveTo(x - w * 0.78, y - h * 0.38, x - w * 0.02 - sway * 0.8, y - h * 0.6, x + sway, y - h)
  g.bezierCurveTo(x + w * 0.12 + sway * 1.3, y - h * 0.66, x + w * 0.8, y - h * 0.36, x + w / 2, y)
  if (foot) g.quadraticCurveTo(x + w * 0.1, y + w * foot, x - w / 2, y)
  g.closePath()
}

function flame(g: Brush, m: Flame, t: number, n: number): void {
  const { x, y, w, h } = m
  if (m.kind === 'flame') {
    // In a fireplace seen at a slant its foot runs along with the hearth.
    g.save()
    if (m.tilt) g.transform(1, m.tilt, 0, 1, 0, -m.tilt * x)
    // An ordinary fire, or one of another colour.
    const own = m.col
    const layers = [
      [own ?? '#ff8c2e', 1, 1.12],
      [own ? mix(own, '#ffffff', 0.3) : '#ffb347', 0.72, 0.82],
      [own ? mix(own, '#ffffff', 0.68) : '#ffe79a', 0.4, 0.5]
    ] as const
    for (const [i, [col, wide, tall]] of layers.entries()) {
      g.beginPath()
      // A tall lick in the middle and a lower one to each side, each to its own time.
      for (const [u, part] of [[-0.24, 0.62], [0.25, 0.7], [0, 1]] as const) {
        const beat = n * 3 + u * 11 + i * 0.35
        lick(g, x + u * w * wide, y, w * wide * (u ? 0.52 : 0.74), h * tall * part * (1 + waver(t, beat) * 0.17), w * 0.16 * waver(t * 0.8, beat + 4))
      }
      if (!i) {
        g.strokeStyle = own ? shade(own, 0.45) : '#8a3a10'
        g.lineWidth = Math.min(2, w * 0.05)
        g.stroke()
      }
      g.fillStyle = col
      g.fill()
    }
    g.restore()
  }
  // Sparks fly up, fade and go out.
  const [count, reach] = m.kind === 'coals' ? [6, 1.6] : [w > 14 ? 5 : 0, 2.3]
  for (let i = 0; i < count; i++) {
    const at = t / (1.3 + spread(i + n) * 1.2) + spread(i * 3 + n)
    const [life, p] = [Math.floor(at), at % 1]
    if (spread(life * 7.1 + i + n) < 0.35) continue
    g.globalAlpha = 1 - p
    const spark = m.kind === 'flame' ? m.col : undefined
    g.fillStyle = spark ? mix(spark, '#ffffff', p < 0.5 ? 0.6 : 0.2) : p < 0.5 ? '#ffd98a' : '#ff9a3c'
    const r = Math.max(0.8, Math.min(2.2, w * 0.022))
    g.beginPath()
    g.arc(x + (spread(life * 2.3 + i) - 0.5) * w * 0.7 + Math.sin(at * 9 + i) * w * 0.12, y - h * (0.3 + p * reach), r, 0, Math.PI * 2)
    g.fill()
  }
  g.globalAlpha = 1
}

/** A house or a heap on fire: all its flames as one, each to its own time, and sparks that fly high. */
function blaze(g: Brush, m: Blaze, t: number, n: number): void {
  for (const [i, [col, wide, tall]] of fireLayers(m.col).entries()) {
    g.beginPath()
    for (const [q, [x, y, w, h]] of m.licks.entries())
      for (const [u, part, high] of TONGUES) {
        const beat = n * 3 + q * 7.3 + u * 11 + i * 0.35
        lick(g, x + u * w * wide, y, w * wide * part, h * tall * high * (1 + waver(t * 0.8, beat) * 0.24), w * 0.2 * waver(t * 0.7, beat + 4), FOOT)
      }
    if (!i) {
      g.strokeStyle = m.col ? shade(m.col, 0.45) : '#8a2f10'
      g.lineWidth = 0.9
      g.stroke()
    }
    g.fillStyle = col
    g.fill()
  }
  const count = Math.min(14, m.licks.length * 2)
  for (let i = 0; i < count; i++) {
    const at = t / (1.5 + spread(i + n) * 1.6) + spread(i * 3 + n)
    const [life, p] = [Math.floor(at), at % 1]
    const [x, y, w, h] = m.licks[Math.floor(spread(life * 5.3 + i) * m.licks.length)]
    if (h < 9) continue
    g.globalAlpha = 1 - p
    g.fillStyle = m.col ? mix(m.col, '#ffffff', 0.5) : p < 0.5 ? '#ffd98a' : '#ff9a3c'
    g.beginPath()
    g.arc(x + (spread(life * 2.3 + i) - 0.5) * w + Math.sin(at * 9 + i) * w * 0.2, y - h * (0.4 + p * 1.25), Math.max(0.8, Math.min(1.9, w * 0.06)), 0, Math.PI * 2)
    g.fill()
  }
  g.globalAlpha = 1
}

function smoke(g: Brush, m: Smoke, t: number, n: number): void {
  const last = m.puffs.length - 1
  if (last < 1) return
  const puff = disc(m.col, 0.35)
  const count = last + 2
  for (let i = 0; i < count; i++) {
    const p = wrap(i / count + t / (last * 1.15) + n * 0.37, 1)
    const k = Math.min(last - 1, Math.floor(p * last))
    const u = p * last - k
    const [a, b] = [m.puffs[k], m.puffs[k + 1]]
    const r = (a[2] + (b[2] - a[2]) * u) * 1.18
    const x = a[0] + (b[0] - a[0]) * u + Math.sin(t * 0.6 + i * 1.9) * r * 0.16
    g.globalAlpha = Math.min(1, p * 9, (1 - p) * 5) * (0.6 - p * 0.36)
    g.drawImage(puff, x - r, a[1] + (b[1] - a[1]) * u - r, r * 2, r * 2)
  }
  g.globalAlpha = 1
}

/** One moment of the picture. `covers` are the things standing in front of each fire or smoke, once they are ready. */
export function paintMotion(g: Brush, m: Motion, covers: (CanvasImageSource | null | undefined)[], t: number, scale = 1): void {
  for (const [i, l] of m.lights.entries()) {
    // Fires and open lamps waver; lit windows only breathe a little.
    const lift = l.flame ? 0.5 + waver(t * 0.75, i) * 0.5 : 0.5 + Math.sin(t * 0.9 + i * 2.4) * 0.35
    const r = l.r * (l.flame ? 0.78 + lift * 0.1 : 0.7)
    g.globalAlpha = Math.max(0, l.s * lift * (l.flame ? 0.24 : 0.1))
    g.drawImage(disc(l.color, 0), l.x - r, l.y - r, r * 2, r * 2)
  }
  g.globalAlpha = 1
  for (const [i, it] of m.moves.entries()) {
    const cover = covers[i]
    if (it.cover && cover === undefined) continue
    const draw = (b: Brush): void => (it.kind === 'smoke' ? smoke(b, it, t, i) : it.kind === 'bolt' ? bolt(b, it, t) : it.kind === 'blaze' ? blaze(b, it, t, i) : flame(b, it, t, i))
    if (!cover) {
      draw(g)
      continue
    }
    // Drawn by itself, less what stands before it.
    const [x, y, w, h] = it.box
    const [own, b] = sheetFor(it, w * scale, h * scale)
    b.setTransform(1, 0, 0, 1, 0, 0)
    b.clearRect(0, 0, own.width, own.height)
    b.setTransform(scale, 0, 0, scale, -x * scale, -y * scale)
    draw(b)
    b.globalCompositeOperation = 'destination-out'
    b.drawImage(cover, x, y, w, h)
    b.globalCompositeOperation = 'source-over'
    g.drawImage(own, 0, 0, w * scale, h * scale, x, y, w, h)
  }
  if (!m.weather) return
  // Inside the picture's frame.
  g.save()
  g.beginPath()
  g.rect(5, 5, CARD_W - 10, CARD_H - 10)
  g.clip()
  if (m.weather === 'rain') rain(g, t, m)
  else if (m.weather === 'snow') snow(g, t)
  else if (m.weather === 'wind') gusts(g, t, m)
  else if (m.weather === 'ash') ash(g, t)
  else mist(g, t, m)
  g.restore()
}
const sheets = new WeakMap<Moved, [HTMLCanvasElement, Brush]>()
function sheetFor(m: Moved, w: number, h: number): [HTMLCanvasElement, Brush] {
  let s = sheets.get(m)
  if (!s || s[0].width !== Math.ceil(w) || s[0].height !== Math.ceil(h)) sheets.set(m, (s = sheet(w, h)))
  return s
}

/** What stands in front of each moving thing, as a picture. */
export function loadCover(svg: string, w: number, h: number): Promise<CanvasImageSource | null> {
  return new Promise((done) => {
    const img = new Image()
    img.onload = () => {
      const [c, g] = sheet(w * 2, h * 2)
      g.drawImage(img, 0, 0, c.width, c.height)
      done(c)
    }
    img.onerror = () => done(null)
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  })
}

/** Move the picture for as long as it can be seen. Returns how to stop. */
export function playMotion(canvas: HTMLCanvasElement, m: Motion): () => void {
  const g = canvas.getContext('2d')
  if (!g) return () => undefined
  const covers: (CanvasImageSource | null | undefined)[] = m.moves.map((x) => (x.cover ? undefined : null))
  let ended = false
  m.moves.forEach((x, i) => x.cover && void loadCover(x.cover, x.box[2], x.box[3]).then((c) => (covers[i] = c)))
  let frame = 0
  let clock = 0
  let before = 0
  let scale = 0
  const tick = (now: number): void => {
    frame = requestAnimationFrame(tick)
    const gone = now - before
    if (gone < FRAME - 2) return
    before = now
    // After a pause it goes on from where it was.
    clock += Math.min(gone, 100) / 1000
    const want = Math.min(2, Math.max(0.5, (canvas.clientWidth * window.devicePixelRatio) / CARD_W))
    if (Math.abs(want - scale) > 0.02) {
      scale = want
      canvas.width = Math.round(CARD_W * scale)
      canvas.height = Math.round(CARD_H * scale)
    }
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, canvas.width, canvas.height)
    g.setTransform(scale, 0, 0, scale, 0, 0)
    paintMotion(g, m, covers, clock, scale)
  }
  const run = (on: boolean): void => {
    canvas.dataset.playing = String(on)
    if (on === frame > 0 || (on && ended)) return
    if (!on) {
      cancelAnimationFrame(frame)
      frame = 0
    } else {
      before = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }
  // Scrolled away, behind another tab or in a minimised window: nothing is drawn. (A hidden window gets no frames.)
  const seen = new IntersectionObserver((e) => run(e[e.length - 1].isIntersecting))
  seen.observe(canvas)
  return () => {
    seen.disconnect()
    run(false)
    ended = true
  }
}
