import { wreckSlope } from './cardDamage'
import { CARD_H, CARD_W, INK, K, P, box, clamp, f, flat, frontQuad, groundShadow, inkC, inkW, light, line, mix, poly, raw, shade, sideQuad, tint, type Ctx, type Pt } from './cardDraw'
import type { Decor, Hanging } from './cardLook'
import { WINDOW_W, type FarWindow, type HousePlan } from './cardStreet'
import type { CardWealth } from './places'

/**
 * The richer surfaces of scene card pictures (2026-12-22): trees with needles and leaves, timbered and stone houses,
 * cobbles, plaster, panelling, floor boards, things hung from beams and on walls, daylight through windows, wet
 * reflections and settled snow. Each drawer takes its random numbers from `c.r` in the same order whatever the time or
 * weather, so a place keeps its look when only the light or the sky changes.
 */

const path = (pts: Pt[]) => `M${pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' L')} Z`
export const sunSide = (c: Ctx): number => (c.time === 'dawn' ? -1 : 1)

export function richPine(c: Ctx, x: number, y: number, w: number, h: number, col: string, z: number, snow: boolean, trunk = '#4a3020', frost = false): void {
  const s = sunSide(c)
  const tiers = 9
  const r = c.r

  const dark = shade(col, 0.62)
  const lit = mix(col, c.time === 'night' ? '#8ea4d8' : '#e8e08a', c.time === 'night' ? 0.18 : 0.28)

  raw(
    c,
    `<path d="${path([
      [x - w * 0.045, y],
      [x + w * 0.045, y],
      [x + w * 0.02, y - h * 0.3],
      [x - w * 0.02, y - h * 0.3]
    ])}" fill="${tint(c, trunk, z)}" stroke="${inkC(c, z)}" stroke-width="${f(inkW(c, z) * 0.6)}"/>`
  )
  for (let t = 0; t < tiers; t++) {
    const u = t / tiers
    const yb = y - h * (0.1 + u * 0.8)
    const ww = (w / 2) * (1 - u * 0.93) * (0.92 + r() * 0.16)
    const th = h * (0.24 - u * 0.09)

    const n = 11
    const bot: Pt[] = []

    for (let i = 0; i <= n; i++) {
      const v = -1 + (2 * i) / n
      const sag = (1 - Math.abs(v)) * -th * 0.22
      bot.push([x + v * ww * (1 + (r() - 0.5) * 0.08), yb + sag + (i % 2 ? -th * 0.12 : th * (0.05 + r() * 0.08))])
    }
    const shape: Pt[] = [
      ...bot,
      [x + ww * 0.42, yb - th * 0.5],
      [x + ww * 0.12, yb - th * 0.95],
      [x, yb - th * 1.05],
      [x - ww * 0.12, yb - th * 0.95],
      [x - ww * 0.42, yb - th * 0.5]
    ]
    const cc = frost ? mix(shade(col, 0.82 + u * 0.25 + (r() - 0.5) * 0.08), '#dfeaf2', 0.4 + u * 0.12) : shade(col, 0.82 + u * 0.25 + (r() - 0.5) * 0.08)
    raw(c, `<path d="${path(shape)}" fill="${cc}" stroke="${inkC(c, z)}" stroke-width="${f(inkW(c, z) * 0.6)}" stroke-linejoin="round"/>`)
    const half = bot.filter(([px]) => (px - x) * s <= ww * 0.1)
    raw(c, `<path d="${path([...half, [x, yb - th]])}" fill="${dark}" opacity="0.45"/>`)
    for (let i = 0; i < 16; i++) {
      const v = (r() * 2 - 1) * 0.85
      const bx = x + v * ww
      const by = yb - (1 - Math.abs(v)) * th * (0.15 + r() * 0.6)

      const l = th * 0.2
      raw(
        c,
        `<path d="M${f(bx)},${f(by)} q${f(v * l * 0.9)},${f(l * 0.3)} ${f(v * l * 1.6)},${f(l)}" fill="none" stroke="${frost ? (i % 3 ? '#f6fafd' : shade(cc, 0.7)) : v * s > 0.1 ? mix(cc, lit, 0.6) : dark}" stroke-width="${f(clamp(th * 0.022, 0.6, 2))}" opacity="0.6"/>`
      )
    }
    // Rime along the hem of every tier.
    if (frost) raw(c, `<path d="M${bot.map(([px, py]) => `${f(px)},${f(py)}`).join(' L')}" fill="none" stroke="#ffffff" stroke-width="${f(clamp(th * 0.035, 0.7, 2.2))}" opacity="0.7" stroke-linejoin="round"/>`)
    if (snow) {
      const top: Pt[] = [
        [x - ww * 0.95, yb - th * 0.02],
        [x - ww * 0.42, yb - th * 0.52],
        [x, yb - th * 0.98],
        [x + ww * 0.42, yb - th * 0.52],
        [x + ww * 0.95, yb - th * 0.02],
        [x + ww * 0.5, yb - th * 0.2],
        [x + ww * 0.15, yb - th * 0.48],
        [x - ww * 0.2, yb - th * 0.42],
        [x - ww * 0.55, yb - th * 0.18]
      ]
      raw(c, `<path d="${path(top)}" fill="#f2f5fb" opacity="0.92"/>`)
    }
  }
}

/** A bunch of leaves, or a puff of cloud: a round shape with a scalloped edge. */
export function blob(c: Ctx, cx: number, cy: number, rx: number, ry: number, n: number): string {
  const pts: Pt[] = []
  const off = c.r() * 6.28

  for (let i = 0; i < n; i++) {
    const a = off + (i / n) * 6.283
    const d = 0.86 + c.r() * 0.2

    pts.push([cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d])
  }
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`
  for (let i = 1; i <= n; i++) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i % n]
    const mx = (x0 + x1) / 2
    const my = (y0 + y1) / 2
    const ox = mx - cx
    const oy = my - cy
    const l = Math.hypot(ox, oy) || 1
    const b = Math.hypot(x1 - x0, y1 - y0) * 0.42

    d += ` Q${f(mx + (ox / l) * b)},${f(my + (oy / l) * b)} ${f(x1)},${f(y1)}`
  }
  return d + ' Z'
}

export function richRound(c: Ctx, x: number, y: number, h: number, col: string, z: number, k: number, snow: boolean, bark = '#5a3c26', frost = false): void {
  const s = sunSide(c)
  const r = c.r
  const trunk = tint(c, bark, z)
  const rx = h * 0.36
  const ry = h * 0.28
  const cy = y - h * 0.68

  // trunk with roots, bark lines, limbs
  const tw = h * 0.045
  raw(
    c,
    `<path d="M${f(x - tw * 2.1)},${f(y + 1)} Q${f(x - tw)},${f(y - h * 0.05)} ${f(x - tw)},${f(y - h * 0.2)} L${f(x - tw * 0.7)},${f(cy + ry * 0.2)} L${f(x + tw * 0.7)},${f(cy + ry * 0.2)} L${f(x + tw)},${f(y - h * 0.2)} Q${f(x + tw)},${f(y - h * 0.05)} ${f(x + tw * 2.3)},${f(y + 1)} Q${f(x)},${f(y - h * 0.02)} ${f(x - tw * 2.1)},${f(y + 1)} Z" fill="${trunk}" stroke="${inkC(c, z)}" stroke-width="${f(inkW(c, z))}"/>`
  )
  raw(
    c,
    `<path d="M${f(x - s * tw * 0.1)},${f(y - h * 0.02)} L${f(x - s * tw * 0.2)},${f(cy + ry * 0.4)} L${f(x - s * tw * 0.75)},${f(cy + ry * 0.4)} L${f(x - s * tw)},${f(y - h * 0.03)} Z" fill="#000" opacity="0.28"/>`
  )
  for (let i = 0; i < 9; i++) {
    const u = (r() - 0.5) * 1.5 * tw
    const a = y - h * (0.04 + r() * 0.3)

    raw(c, `<path d="M${f(x + u)},${f(a)} q${f((r() - 0.5) * 4)},${f(-h * 0.03)} 0,${f(-h * 0.06)}" stroke="${inkC(c, z)}" stroke-width="0.8" fill="none" opacity="0.6"/>`)
  }
  for (const [dx, dy] of [
    [-0.6, 0.1],
    [0.62, 0.0],
    [-0.25, -0.3],
    [0.3, -0.35]
  ])
    raw(
      c,
      `<path d="M${f(x)},${f(cy + ry * 0.95)} Q${f(x + dx * rx * 0.3)},${f(cy + ry * 0.5)} ${f(x + dx * rx)},${f(cy + dy * ry)}" stroke="${trunk}" stroke-width="${f(tw * 0.8)}" fill="none"/>`
    )
  const bl: [number, number, number, string][] = []
  for (let i = 0; i < 22; i++) {
    const a = r() * 6.283
    const d = Math.sqrt(r()) * 0.78
    const bx = x + Math.cos(a) * rx * d
    const by = cy + Math.sin(a) * ry * d
    const br = rx * (0.26 + r() * 0.14)

    bl.push([bx, by, br, blob(c, bx, by, br, br * 0.8, 9)])
  }
  raw(c, `<g fill="${inkC(c, z)}" stroke="${inkC(c, z)}" stroke-width="${f(inkW(c, z) * 2)}" stroke-linejoin="round">${bl.map((b) => `<path d="${b[3]}"/>`).join('')}</g>`)
  if (frost) col = mix(col, '#dce7ee', 0.55)
  const hi = c.time === 'night' ? '#93a8dc' : frost ? '#ffffff' : '#f0e27a'
  bl.sort((a, b) => b[1] - b[0] * s * 0.4 - (a[1] - a[0] * s * 0.4))
  for (const [bx, by, br, d] of bl) {
    const t = clamp(0.5 + (((bx - x) * s) / rx) * 0.35 - ((by - cy) / ry) * 0.45, 0, 1)
    const base = mix(shade(col, frost ? 0.74 : 0.6), mix(col, hi, frost ? 0.55 : 0.3), t)
    raw(c, `<path d="${d}" fill="${base}"/>`)
    for (let i = 0; i < 9; i++) {
      const a = r() * 6.283
      const q = r() * 0.85
      const lx = bx + Math.cos(a) * br * q
      const ly = by + Math.sin(a) * br * 0.75 * q
      const l = br * 0.2
      const up = (lx - bx) * s - (ly - by) > 0

      raw(
        c,
        `<path d="M${f(lx - l)},${f(ly)} q${f(l * 0.6)},${f(-l * 0.9)} ${f(l * 1.6)},${f(-l * 0.1)}" fill="none" stroke="${up ? mix(base, hi, frost ? 0.85 : 0.4) : shade(base, 0.7)}" stroke-width="${f(Math.max(0.8, br * 0.05))}" opacity="0.8" stroke-linecap="round"/>`
      )
    }
    const cap = blob(c, bx, by - br * 0.35, br * 0.8, br * 0.32, 7)
    if (snow && by < cy) raw(c, `<path d="${cap}" fill="#f2f5fb" opacity="0.9"/>`)
  }
}

/**
 * A tree of the woods behind: the same trees as those in front, with their light side, their shade and a hint of needles or
 * leaves, but few enough strokes that a whole wood of them stays light. `col` is already as pale as the distance makes it.
 */
export function farTree(c: Ctx, kind: 'pine' | 'round', x: number, y: number, h: number, col: string, z: number, r: () => number): void {
  const s = sunSide(c)
  const night = c.time === 'night'
  const ink = mix(shade(col, 0.42), c.haze, 0.12)
  const sw = f(clamp(h * 0.006, 0.5, 1.1))
  const [dark, lit] = [shade(col, 0.74), mix(col, night ? '#8ea4d8' : '#eee69a', night ? 0.14 : 0.24)]
  const trunk = mix('#4a3626', c.haze, 0.42)
  const white = mix('#f4f7fc', c.haze, 0.12)
  const [body, shades, lights]: string[][] = [[], [], []]
  if (kind === 'pine') {
    const w = h * (0.4 + r() * 0.08)
    raw(c, `<path d="M${f(x - w * 0.045)},${f(y)} L${f(x + w * 0.045)},${f(y)} L${f(x + w * 0.02)},${f(y - h * 0.3)} L${f(x - w * 0.02)},${f(y - h * 0.3)} Z" fill="${trunk}" stroke="${ink}" stroke-width="${sw}"/>`)
    const tiers = 8
    for (let t = 0; t < tiers; t++) {
      const u = t / tiers
      const yb = y - h * (0.1 + u * 0.79)
      const ww = (w / 2) * (1 - u * 0.92) * (0.9 + r() * 0.2)
      const th = h * (0.25 - u * 0.1)
      const n = 10
      const hem: Pt[] = Array.from({ length: n + 1 }, (_, i): Pt => {
        const v = -1 + (2 * i) / n
        return [x + v * ww * (1 + (r() - 0.5) * 0.1), yb - (1 - Math.abs(v)) * th * 0.2 + (i % 2 ? -th * 0.1 : th * (0.04 + r() * 0.1))]
      })
      const top: Pt[] = [[x + ww * 0.42, yb - th * 0.5], [x + ww * 0.1, yb - th * 0.95], [x, yb - th * 1.05], [x - ww * 0.1, yb - th * 0.95], [x - ww * 0.42, yb - th * 0.5]]
      raw(c, `<path d="${path([...hem, ...top])}" fill="${shade(col, 0.86 + u * 0.2 + (r() - 0.5) * 0.06)}" stroke="${ink}" stroke-width="${sw}" stroke-linejoin="round"/>`)
      raw(c, `<path d="${path([...hem.filter(([px]) => (px - x) * s <= ww * 0.08), [x, yb - th]])}" fill="${dark}" opacity="0.5"/>`)
      for (let i = 0; i < 5; i++) {
        const v = (r() * 2 - 1) * 0.8
        const by = yb - (1 - Math.abs(v)) * th * (0.2 + r() * 0.5)
        ;(v * s > 0 ? lights : shades).push(`M${f(x + v * ww)},${f(by)} q${f(v * th * 0.18)},${f(th * 0.06)} ${f(v * th * 0.32)},${f(th * 0.2)}`)
      }
      if (c.snow) raw(c, `<path d="${path([[x - ww * 0.92, yb - th * 0.03], [x - ww * 0.42, yb - th * 0.52], [x, yb - th], [x + ww * 0.42, yb - th * 0.52], [x + ww * 0.92, yb - th * 0.03], [x + ww * 0.5, yb - th * 0.22], [x + ww * 0.14, yb - th * 0.5], [x - ww * 0.2, yb - th * 0.43], [x - ww * 0.55, yb - th * 0.2]])}" fill="${white}" opacity="0.88"/>`)
    }
  } else {
    // A crown of overlapping bunches of leaves with one outline round them all.
    const [rx, ry, cy] = [h * (0.3 + r() * 0.07), h * (0.25 + r() * 0.05), y - h * 0.66]
    const tw = h * 0.032
    raw(c, `<path d="M${f(x - tw * 1.8)},${f(y)} Q${f(x - tw)},${f(y - h * 0.05)} ${f(x - tw * 0.8)},${f(cy)} L${f(x + tw * 0.8)},${f(cy)} Q${f(x + tw)},${f(y - h * 0.05)} ${f(x + tw * 1.8)},${f(y)} Z" fill="${trunk}" stroke="${ink}" stroke-width="${sw}"/>`)
    const at = { ...c, r }
    const bunches = Array.from({ length: 11 }, (_, i) => {
      const a = i < 7 ? (i / 7) * 6.283 + r() * 0.5 : r() * 6.283
      const d = i < 7 ? 0.62 + r() * 0.14 : r() * 0.4
      const [bx, by, br] = [x + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, rx * (0.36 + r() * 0.12)]
      return { bx, by, br, d: blob(at, bx, by, br, br * 0.8, 7) }
    }).sort((a, b) => b.by - b.bx * s * 0.4 - (a.by - a.bx * s * 0.4))
    raw(c, `<path d="${bunches.map((b) => b.d).join(' ')}" fill="${ink}" stroke="${ink}" stroke-width="${f(Number(sw) * 2)}" stroke-linejoin="round"/>`)
    for (const { bx, by, br, d } of bunches) {
      const t = clamp(0.5 + (((bx - x) * s) / rx) * 0.4 - ((by - cy) / ry) * 0.45, 0, 1)
      body.push(`<path d="${d}" fill="${mix(shade(col, 0.76), lit, t)}"/>`)
      for (let i = 0; i < 4; i++) {
        const [lx, ly] = [bx + (r() - 0.5) * br * 1.2, by + (r() - 0.5) * br]
        const l = br * 0.2
        body.push(`<path d="M${f(lx - l)},${f(ly)} q${f(l * 0.6)},${f(-l * 0.9)} ${f(l * 1.6)},${f(-l * 0.1)}" fill="none" stroke="${t > 0.5 ? mix(lit, '#ffffff', 0.12) : dark}" stroke-width="${sw}" opacity="0.8" stroke-linecap="round"/>`)
      }
      if (c.snow && by < cy + ry * 0.1) body.push(`<path d="${blob(at, bx, by - br * 0.36, br * 0.8, br * 0.3, 6)}" fill="${white}" opacity="0.88"/>`)
    }
  }
  if (body.length) raw(c, body.join(''))
  if (shades.length) raw(c, `<path d="${shades.join(' ')}" fill="none" stroke="${shade(col, 0.6)}" stroke-width="${sw}" opacity="0.6"/>`)
  if (lights.length) raw(c, `<path d="${lights.join(' ')}" fill="none" stroke="${lit}" stroke-width="${sw}" opacity="0.8"/>`)
}

/** Ground: patches of light and dark, directional tree shadows, grass clumps and flowers toward us. */
export function richGround(c: Ctx, grass: string, weather: string, covered: (X: number, z: number) => boolean = () => false, patches: () => void = () => {}): void {
  const r = c.r
  for (let i = 0; i < 70; i++) {
    const z = 3.5 + r() * r() * 22
    const X = (r() - 0.5) * 2.4 * z
    const [x, y] = P(c, X, 0, z)
    const k = K(c, z)
    const w = (0.8 + r() * 2.2) * k

    raw(
      c,
      `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(w)}" ry="${f(w * 0.1)}" fill="${r() < 0.5 ? shade(grass, 0.8) : mix(grass, weather === 'snow' ? '#ffffff' : '#d8d070', 0.3)}" opacity="0.28"/>`
    )
  }
  patches()
  const n = 420
  const at = Array.from({ length: n }, () => 2.4 + r() * r() * 20).sort((a, b) => b - a)
  for (const z of at) {
    const X = (r() - 0.5) * 2.5 * z
    const [x, y] = P(c, X, 0, z)
    const k = K(c, z)
    const l = (0.12 + r() * 0.16) * k

    const dark = r() < 0.5
    const col = weather === 'snow' ? mix('#b8b090', c.haze, 0.3) : mix(dark ? shade(grass, 0.62) : mix(grass, '#e8e08a', 0.35), c.haze, clamp(z / 45, 0, 0.6))
    const thin = r() < 0.75
    const flower = r() < 0.05 ? ['#f2ead0', '#e8c84a', '#c88ab0'][Math.floor(r() * 3)] : ''
    if ((weather === 'snow' && thin) || covered(X, z)) continue
    raw(
      c,
      `<path d="M${f(x)},${f(y)} q${f(-l * 0.1)},${f(-l * 0.6)} ${f(-l * 0.45)},${f(-l)} M${f(x)},${f(y)} q${f(l * 0.02)},${f(-l * 0.7)} ${f(l * 0.08)},${f(-l * 1.25)} M${f(x)},${f(y)} q${f(l * 0.15)},${f(-l * 0.5)} ${f(l * 0.5)},${f(-l * 0.85)}" stroke="${col}" stroke-width="${f(clamp(0.022 * k, 0.6, 2.4))}" fill="none" stroke-linecap="round"/>`
    )
    if (weather !== 'snow' && flower) raw(c, `<circle cx="${f(x)}" cy="${f(y - l)}" r="${f(0.035 * k)}" fill="${flower}"/>`)
  }
}

// ------------------------------------------------ rooms
export function richWalls(
  c: Ctx,
  H: number,
  D: number,
  C: number,
  wall: string,
  kind: string,
  wood: string,
  opts: { panel?: boolean; timber?: boolean; patchy?: number },
  hangsAt: (X: number, z: number) => boolean,
  zn = 1.4
): void {
  const r = c.r

  const quadBack = (x0: number, x1: number, y0: number, y1: number, col: string, o: number) =>
    raw(c, `<path d="${path([P(c, x0, y0, D), P(c, x1, y0, D), P(c, x1, y1, D), P(c, x0, y1, D)])}" fill="${col}" opacity="${o.toFixed(3)}"/>`)
  const quadSide = (X: number, z0: number, z1: number, y0: number, y1: number, col: string, o: number) =>
    raw(c, `<path d="${path([P(c, X, y0, z0), P(c, X, y0, z1), P(c, X, y1, z1), P(c, X, y1, z0)])}" fill="${col}" opacity="${o.toFixed(3)}"/>`)
  if (kind === 'stone') {
    for (let y = 0, row = 0; y < C; y += 0.5, row++) {
      for (let x = -H + (row % 2) * -0.5; x < H; x += 1)
        quadBack(Math.max(-H, x + 0.03), Math.min(H, x + 0.97), y + 0.03, Math.min(C, y + 0.47), r() < 0.5 ? '#000' : '#fff', 0.03 + r() * 0.07)
      for (const X of [-H, H])
        for (let z = zn + (row % 2) * 0.5; z < D; z += 1)
          quadSide(X, z + 0.03, Math.min(D, z + 0.97), y + 0.03, Math.min(C, y + 0.47), r() < 0.5 ? '#000' : '#fff', 0.03 + r() * 0.07)
    }
  } else if (kind === 'planks') {
    for (let x = -H; x < H; x += 0.3) quadBack(x, x + 0.29, 0, C, r() < 0.55 ? '#000' : '#fff', r() * 0.12)
    for (const X of [-H, H]) for (let z = zn; z < D; z += 0.35) quadSide(X, z, Math.min(D, z + 0.34), 0, C, r() < 0.55 ? '#000' : '#fff', r() * 0.12)
  } else {
    // plaster: stains, a few bare patches showing laths or brick
    for (let i = 0; i < 30; i++) {
      const [x, y] = P(c, (r() - 0.5) * 2 * H, r() * C, D)
      const w = 18 + r() * 60

      raw(c, `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(w)}" ry="${f(w * 0.5)}" fill="${r() < 0.6 ? '#3a2410' : '#fff'}" opacity="0.05"/>`)
    }
    for (let i = 0; i < (opts.patchy ?? 2); i++) {
      const X = r() < 0.5 ? -H : H
      const z = 4 + r() * (D - 5.5)
      const y = 0.8 + r() * (C - 2.2)
      const pts: Pt[] = []

      for (let a = 0; a < 9; a++) pts.push(P(c, X, y + Math.sin((a / 9) * 6.28) * (0.3 + r() * 0.2), z + Math.cos((a / 9) * 6.28) * (0.45 + r() * 0.3)))
      if (hangsAt(X, z)) continue
      poly(c, pts, '#8a5a40', z, { sw: 0.8 })
      for (let q = -1; q < 2; q++) line(c, [P(c, X, y + q * 0.13, z - 0.35), P(c, X, y + q * 0.13, z + 0.35)], z, { sw: 0.8, ink: '#c8a080' })
    }
  }
  if (opts.panel) {
    const pc = shade(wood, 0.95)
    const py = 1.25
    frontQuad(c, D - 0.01, -H, H, 0, py, pc)
    for (const X of [-H, H]) sideQuad(c, X, zn, D, 0, py, shade(pc, 0.88))
    for (let x = -H + 0.12; x < H - 0.4; x += 0.95) frontQuad(c, D - 0.02, x, x + 0.75, 0.2, py - 0.2, shade(pc, 1.1), { sw: 0.7 })
    for (const X of [-H, H]) for (let z = 2; z < D - 0.8; z += 0.95) sideQuad(c, X, z, z + 0.75, 0.2, py - 0.2, shade(pc, 1.02), { sw: 0.7 })
    frontQuad(c, D - 0.03, -H, H, py, py + 0.1, shade(wood, 1.15), { sw: 0.8 })
    for (const X of [-H, H]) sideQuad(c, X, zn, D, py, py + 0.1, shade(wood, 1.05), { sw: 0.8 })
  }
  if (opts.timber) {
    const b = tint(c, wood, D)
    for (let x = -H; x <= H + 0.01; x += (2 * H) / 5) frontQuad(c, D - 0.04, clamp(x - 0.12, -H, H), clamp(x + 0.12, -H, H), 0, C, b, { sw: 0.9 })
    frontQuad(c, D - 0.05, -H, H, C * 0.62, C * 0.62 + 0.2, b, { sw: 0.9 })
    for (const X of [-H, H]) {
      for (let z = 3; z < D; z += 2.4) sideQuad(c, X, z, z + 0.24, 0, C, tint(c, wood, z), { sw: 1 })
      sideQuad(c, X, zn, D, C * 0.62, C * 0.62 + 0.2, tint(c, wood, 6), { sw: 1 })
    }
  }
  // soft shade in the corners and under the ceiling
  raw(c, `<path d="${path([P(c, -H, C, D), P(c, H, C, D), P(c, H, C * 0.6, D), P(c, -H, C * 0.6, D)])}" fill="url(#down${c.id})" opacity="0.7"/>`)
  for (const X of [-H, H]) raw(c, `<path d="${path([P(c, X, C, zn), P(c, X, C, D), P(c, X, C * 0.55, D), P(c, X, C * 0.55, zn)])}" fill="url(#down${c.id})" opacity="0.7"/>`)
}
/** Boards or slabs from xa to xb, each a slightly different tone; the ends of the boards show. */
export function richFloor(c: Ctx, xa: number, xb: number, near: number, far: number, planks: boolean): void {
  const r = c.r
  const patch = (x0: number, x1: number, z0: number, z1: number): void => {
    const o = r() * 0.16
    raw(c, `<path d="${path([P(c, x0, 0, z0), P(c, x1, 0, z0), P(c, x1, 0, z1), P(c, x0, 0, z1)])}" fill="${r() < 0.6 ? '#000' : '#ffd9a0'}" opacity="${o.toFixed(3)}"/>`)
  }
  if (!planks) {
    for (let x = xa; x < xb; x += 1) for (let z = near; z < far; z += 1) patch(x, Math.min(xb, x + 1), z, Math.min(far, z + 1))
    return
  }
  for (let x = xa; x < xb; x += 0.35) {
    let z = near - r() * 2
    while (z < far) {
      const len = 1.8 + r() * 2.4
      const a = Math.max(near, z)
      const b = Math.min(far, z + len)
      if (b > a) {
        patch(x, Math.min(xb, x + 0.35), a, b)
        line(c, [P(c, x, 0, b), P(c, Math.min(xb, x + 0.35), 0, b)], b, { sw: 0.8, ink: '#24150a' })
      }
      z += len
    }
  }
}

/** Daylight falling through a window onto the floor. */
export function shaft(c: Ctx, sign: number, H: number, za: number, zb: number, y0: number, y1: number, col = '#fff0c8'): void {
  const T = (z: number, y: number): [number, number] => [sign * H - sign * y * 1.55, z + (z - (za + zb) / 2) * 0.25 - y * 0.35 - 0.2]
  const fp = (z: number, y: number): Pt => {
    const [X, zz] = T(z, y)
    return P(c, X, 0, Math.max(1.6, zz))
  }
  const m = 0.05
  const zm = (za + zb) / 2
  const ym = (y0 + y1) / 2

  const panes: Pt[][] = []
  for (const [a, b] of [
    [za, zm - m],
    [zm + m, zb]
  ])
    for (const [u, v] of [
      [y0, ym - m],
      [ym + m, y1]
    ])
      panes.push([fp(a, u), fp(b, u), fp(b, v), fp(a, v)])
  raw(c, `<g style="mix-blend-mode:screen" filter="url(#blur1${c.id})">${panes.map((q) => `<path d="${path(q)}" fill="${col}" opacity="0.55"/>`).join('')}</g>`)
  const w = (z: number, y: number): Pt => P(c, sign * H, y, z)
  raw(
    c,
    `<g style="mix-blend-mode:screen" filter="url(#blur6${c.id})">${[
      [w(za, y1), w(zb, y1), fp(zb, y1), fp(za, y1)],
      [w(za, y0), w(zb, y0), fp(zb, y0), fp(za, y0)],
      [w(za, y0), w(za, y1), fp(za, y1), fp(za, y0)],
      [w(zb, y0), w(zb, y1), fp(zb, y1), fp(zb, y0)]
    ]
      .map((q) => `<path d="${path(q as Pt[])}" fill="${col}" opacity="0.12"/>`)
      .join('')}</g>`
  )
  const [lx, ly] = fp(zm, ym)
  light(c, lx, ly, 190, 0.6, '#fff0c8')
}

/** Daylight from a window in the back wall, lying on the floor toward us. */
export function shaftBack(c: Ctx, xa: number, xb: number, y0: number, y1: number, D: number, col = '#fff0c8'): void {
  const fp = (x: number, y: number): Pt => P(c, x + ((x - (xa + xb) / 2) * 0.3 + y * 0.25) * (sunSide(c) > 0 ? -1 : 1), 0, Math.max(1.8, D - y * 1.35))
  const xm = (xa + xb) / 2
  const ym = (y0 + y1) / 2
  const panes: Pt[][] = []
  for (const [a, b] of [
    [xa, xm - 0.05],
    [xm + 0.05, xb]
  ])
    for (const [u, v] of [
      [y0, ym - 0.05],
      [ym + 0.05, y1]
    ])
      panes.push([fp(a, u), fp(b, u), fp(b, v), fp(a, v)])
  raw(c, `<g style="mix-blend-mode:screen" filter="url(#blur1${c.id})">${panes.map((q) => `<path d="${path(q)}" fill="${col}" opacity="0.4"/>`).join('')}</g>`)
  const [lx, ly] = fp(xm, ym)
  light(c, lx, ly, 150, 0.45, '#fff0c8')
}

/**
 * Things hanging from the beams: hams, herbs, onions, copper pans. `lamps` says where each lamp hangs across the picture,
 * `shown` what can be seen on the walls: they hang where they hide neither.
 */
export function hanging(c: Ctx, H: number, C: number, z: number, what: Hanging[], lamps: number[], shown: { x0: number; x1: number; y0: number; y1: number }[]): void {
  const n = what.length
  const used: number[] = []
  what.forEach((w, i) => {
    let X = -H * 0.8 + (i + 0.5) * ((H * 1.6) / n) + (c.r() - 0.5) * 0.4
    const inWay = lamps.find((l) => Math.abs(P(c, X, C, z)[0] - l) < 0.6 * K(c, z))
    if (inWay !== undefined && w !== 'chandelier') X += P(c, X, C, z)[0] < inWay ? -1.1 : 1.1
    const k = K(c, z) * (w === 'chandelier' || w === 'net' ? 1 : 1.45)
    const [half, drop] = w === 'net' ? [0.75, 0.9] : w === 'chandelier' ? [0.8, 0.7] : [0.35, 1.35]
    const y0 = P(c, 0, Math.min(C - 0.33, c.cam.CH + ((c.cam.HZ - 60) * z) / c.cam.F), z)[1]
    const [hw, y1] = [half * K(c, z), y0 + drop * K(c, z)]
    const clear = (at: number): boolean => {
      const x = P(c, at, C, z)[0]
      const hidden = shown.reduce((sum, o) => sum + Math.max(0, Math.min(x + hw, o.x1) - Math.max(x - hw, o.x0)) * Math.max(0, Math.min(y1, o.y1) - Math.max(y0, o.y0)), 0)
      return hidden < 0.1 * 2 * hw * (y1 - y0) && !used.some((u) => Math.abs(u - at) < 1.3)
    }
    const spot = Array.from({ length: 41 }, (_, q) => X + ((q % 2 ? 1 : -1) * Math.ceil(q / 2) * H) / 14).find((at) => Math.abs(at) < H * 0.86 && clear(at))
    if (spot === undefined) return
    X = spot
    used.push(X)
    // Under a high roof it hangs down on a long cord, into view.
    const beam = P(c, X, C - 0.33, z)
    const [x, y] = P(c, X, Math.min(C - 0.33, c.cam.CH + ((c.cam.HZ - 60) * z) / c.cam.F), z)
    raw(c, `<path d="M${f(beam[0])},${f(beam[1])} L${f(x)},${f(y + 0.18 * k)}" stroke="${INK}" stroke-width="1"/>`)
    const t = y + 0.18 * k
    if (w === 'ham')
      raw(
        c,
        `<path d="M${f(x - 0.03 * k)},${f(t)} Q${f(x - 0.2 * k)},${f(t + 0.25 * k)} ${f(x - 0.1 * k)},${f(t + 0.42 * k)} Q${f(x + 0.12 * k)},${f(t + 0.5 * k)} ${f(x + 0.16 * k)},${f(t + 0.25 * k)} Z" fill="#9a4a34" stroke="${INK}" stroke-width="1.1"/>`
      )
    else if (w === 'herbs')
      for (let j = -3; j <= 3; j++)
        raw(
          c,
          `<path d="M${f(x)},${f(t)} q${f(j * 0.02 * k)},${f(0.15 * k)} ${f(j * 0.045 * k)},${f(0.34 * k)}" stroke="${j % 2 ? '#5a7038' : '#74844a'}" stroke-width="${f(0.05 * k)}" fill="none" stroke-linecap="round"/>`
        )
    else if (w === 'onions')
      for (let j = 0; j < 6; j++)
        raw(c, `<circle cx="${f(x + (j % 2 ? 0.05 : -0.05) * k)}" cy="${f(t + 0.07 * k * j)}" r="${f(0.06 * k)}" fill="#c89048" stroke="${INK}" stroke-width="0.7"/>`)
    else if (w === 'net') {
      raw(
        c,
        `<path d="M${f(x - 0.7 * k)},${f(t - 0.2 * k)} Q${f(x)},${f(t + 0.9 * k)} ${f(x + 0.7 * k)},${f(t - 0.2 * k)}" fill="#8a7a58" fill-opacity="0.25" stroke="#c8b88a" stroke-width="1.3"/>`
      )
      for (let j = -5; j <= 5; j++)
        raw(
          c,
          `<path d="M${f(x + j * 0.12 * k)},${f(t - 0.18 * k)} q${f(-j * 0.03 * k)},${f(0.35 * k)} ${f(-j * 0.05 * k)},${f((0.62 - Math.abs(j) * 0.1) * k)}" fill="none" stroke="#c8b88a" stroke-width="0.8"/>`
        )
    } else if (w === 'chandelier') {
      raw(
        c,
        `<path d="M${f(x)},${f(t)} L${f(x - 0.65 * k)},${f(t + 0.45 * k)} M${f(x)},${f(t)} L${f(x + 0.65 * k)},${f(t + 0.45 * k)}" stroke="${INK}" stroke-width="1.4"/><ellipse cx="${f(x)}" cy="${f(t + 0.48 * k)}" rx="${f(0.72 * k)}" ry="${f(0.14 * k)}" fill="none" stroke="#8a6238" stroke-width="${f(0.1 * k)}"/>`
      )
      for (let j = 0; j < 6; j++) {
        const a = (j / 6) * 6.28
        const qx = x + Math.cos(a) * 0.7 * k
        const qy = t + 0.46 * k + Math.sin(a) * 0.13 * k

        raw(
          c,
          `<rect x="${f(qx - 0.03 * k)}" y="${f(qy - 0.16 * k)}" width="${f(0.06 * k)}" height="${f(0.16 * k)}" fill="#f0e6cc"/><ellipse cx="${f(qx)}" cy="${f(qy - 0.21 * k)}" rx="${f(0.035 * k)}" ry="${f(0.07 * k)}" fill="#ffd870"/>`
        )
        if (j % 2) light(c, qx, qy - 0.2 * k, 3 * k, 0.5)
      }
      light(c, x, t + 0.4 * k, 6.5 * k, 0.9)
    } else raw(c, `<circle cx="${f(x)}" cy="${f(t + 0.17 * k)}" r="${f(0.15 * k)}" fill="#b8703a" stroke="${INK}" stroke-width="1.1"/>`)
  })
}

// ------------------------------------------------ streets

/** The end of a house in a row, seen where it stands taller than its neighbour. `roof` is the colour it has in this light. */
export function houseEnd(c: Ctx, e: { X: number; Xu: number; sign: number; z0: number; h: number; rise: number; wall: string; roof: string; zm?: number; beam?: string }): void {
  const { X, Xu, sign, z0, h, rise } = e
  const zm = e.zm ?? z0 + 2
  const sw = inkW(c, zm)
  const [eave, back, far] = [Xu - sign * 0.45, X + sign * 2.8, X + sign * 6]
  const foot = c.endBare ? 0 : 2
  poly(c, [P(c, Xu, foot, z0), P(c, Xu, h, z0), P(c, back, h + rise - 0.05, z0), P(c, far, h, z0), P(c, far, foot, z0)], shade(tint(c, e.wall, zm), 0.72), zm, { sw: sw * 0.8 })
  if (e.beam) for (const y of [3.1, h - 0.1]) line(c, [P(c, Xu, y, z0), P(c, far, y, z0)], zm, { sw: sw * 2, ink: shade(tint(c, e.beam, zm), 0.8) })
  poly(c, [P(c, eave, h - 0.3, z0 - 0.1), P(c, back, h + rise - 0.15, z0 - 0.1), P(c, far + sign * 0.45, h - 0.3, z0 - 0.1), P(c, far + sign * 0.45, h - 0.05, z0 - 0.1), P(c, back, h + rise + 0.15, z0 - 0.1), P(c, eave, h - 0.05, z0 - 0.1)], e.roof, zm, { sw: sw * 0.6 })
}

/** A stone step before a door that begins at `a`: a solid block, down to the street. */
export function doorstep(c: Ctx, X: number, sign: number, a: number, q: CardWealth): void {
  groundShadow(c, X - sign * 0.35, a + 0.55, 1.3, 0.16)
  box(c, Math.min(X, X - sign * 0.45), Math.max(X, X - sign * 0.45), 0, 0.17, a - 0.17, a + 1.27, shade(q === 'poor' ? '#6e675c' : '#a0988a', 1.12))
}

export function richHouse(
  c: Ctx,
  X: number,
  { sign, z0, z1, h, wall: wallIn, roof: roofIn, door, window }: HousePlan,
  q: CardWealth,
  snow: boolean,
  lamps: boolean,
  busy: [number, number][]
): void {
  const r = c.r
  const zm = (z0 + z1) / 2
  const sw = inkW(c, zm)
  const L = z1 - z0

  const stoneFront = q === 'rich' && r() < 0.6
  const lean = q === 'poor' ? (r() - 0.5) * 0.7 : 0
  const wall = tint(c, wallIn, zm)
  const beam = tint(c, q === 'poor' ? '#4e4234' : '#4a3020', zm)
  const stone = tint(c, q === 'poor' ? '#6e675c' : '#a0988a', zm)

  const roof = tint(c, snow ? mix(roofIn, '#f4f4f8', 0.75) : roofIn, zm)
  const jet = q === 'poor' ? 0.25 : stoneFront ? 0 : 0.45
  const Xu = X - sign * jet

  const F1 = 3.1
  const S = (XX: number, a: number, b: number, y0: number, y1: number, col: string, s = sw) =>
    poly(
      c,
      [P(c, XX - sign * lean * (y0 / h), y0, a), P(c, XX - sign * lean * (y0 / h), y0, b), P(c, XX - sign * lean * (y1 / h), y1, b), P(c, XX - sign * lean * (y1 / h), y1, a)],
      col,
      zm,
      { sw: s, wobble: 0.5 }
    )
  const fr = (y0: number, y1: number, o: number) =>
    raw(
      c,
      `<path d="${path([P(c, y0 > 3 ? Xu : X, y0, z0), P(c, y0 > 3 ? Xu : X, y0, z1), P(c, y0 > 3 ? Xu : X, y1, z1), P(c, y0 > 3 ? Xu : X, y1, z0)])}" fill="#000" opacity="${o}"/>`
    )
  // roof: overhanging eave with tile lines
  const eave = Xu - sign * 0.45
  const back = X + sign * 2.8
  // The slope shows only from above its plane; from the street we see the end of the house under it, where it stands
  // taller than its neighbour.
  const above = c.cam.CH > h - 0.15 - (2.95 / Math.abs(back - eave)) * Math.abs(eave)
  if (above) poly(c, [P(c, eave, h - 0.15, z0 - 0.1), P(c, back, h + 2.8, z0 - 0.1), P(c, back, h + 2.8, z1 + 0.1), P(c, eave, h - 0.15, z1 + 0.1)], roof, zm)
  houseEnd(c, { X, Xu, sign, z0, h, rise: 2.8, wall: wallIn, roof, zm, beam: stoneFront ? undefined : q === 'poor' ? '#4e4234' : '#4a3020' })
  S(X, z0, z1, 0, F1, stoneFront || q !== 'poor' ? stone : wall)
  // stone courses below
  if (q !== 'poor' || stoneFront)
    for (let y = 0, row = 0; y < F1; y += 0.42, row++)
      for (let z = z0 + (row % 2) * 0.35; z < z1 - 0.1; z += 0.7)
        if (r() < 0.75)
          raw(
            c,
            `<path d="${path([P(c, X, y + 0.03, z), P(c, X, y + 0.03, Math.min(z1, z + 0.66)), P(c, X, Math.min(F1, y + 0.39), Math.min(z1, z + 0.66)), P(c, X, Math.min(F1, y + 0.39), z)])}" fill="${r() < 0.5 ? '#000' : '#fff'}" opacity="${(0.05 + r() * 0.1).toFixed(2)}" stroke="${INK}" stroke-width="0.4" stroke-opacity="0.35"/>`
          )
  S(Xu, z0, z1, F1, h, stoneFront ? shade(stone, 1.06) : wall)
  if (jet) {
    flat(c, [P(c, X, F1, z0), P(c, Xu, F1, z0), P(c, Xu, F1, z1), P(c, X, F1, z1)], shade(beam, 0.6))
    raw(c, `<path d="${path([P(c, X, F1, z0), P(c, X, F1, z1), P(c, X, F1 - 0.75, z1), P(c, X, F1 - 0.75, z0)])}" fill="#000" opacity="0.3"/>`)
  }
  const floors = h > 9 ? [F1, 6.1] : [F1]
  const bays = Math.max(2, Math.round(L / 1.55))
  const bw = L / bays

  const free = (a: number, b: number) => !busy.some(([x, y]) => a < y + 0.2 && b > x - 0.2)
  const night = c.time === 'night' || c.time === 'dusk' || lamps
  if (!stoneFront) {
    for (let i = 0; i <= bays; i++) S(Xu - sign * 0.03, clamp(z0 + i * bw - 0.09, z0, z1), clamp(z0 + i * bw + 0.09, z0, z1), F1, h, beam, sw * 0.5)
    for (const y of [...floors, h - 0.25]) S(Xu - sign * 0.04, z0, z1, y, y + 0.22, beam, sw * 0.5)
    for (const y of floors)
      for (let i = 0; i < bays; i++)
        if (r() < 0.42) {
          const a = z0 + i * bw + 0.1
          const b = a + bw - 0.2
          const up = r() < 0.5

          line(c, [P(c, Xu - sign * 0.03, y + 0.2, up ? a : b), P(c, Xu - sign * 0.03, y + (r() < 0.4 ? 1 : 2.7), up ? b : a)], zm, { sw: sw * 1.8, ink: beam })
        }
  } else for (const y of floors) S(Xu - sign * 0.08, z0, z1, y, y + 0.16, shade(stone, 1.2), sw * 0.6)
  if (q === 'poor')
    for (let i = 0; i < 4; i++) {
      const z = z0 + r() * L * 0.8
      const y = 0.4 + r() * (h - 1.5)

      S(y > F1 ? Xu - sign * 0.05 : X - sign * 0.02, z, z + 0.5 + r() * 0.7, y, y + 0.35 + r() * 0.5, shade('#7a6448', 0.7 + r() * 0.5), sw * 0.6)
    }
  const shut = ['#5a6a4a', '#7a3a2a', '#3e5668', '#8a6a3a'][Math.floor(r() * 4)]
  // Left to right as we see it: on the left side of the street that is near to far.
  const at = (XX: number, u: number, y: number): Pt => P(c, XX - sign * 0.09, y, u)
  const hole = (XX: number, a: number, b: number, y0: number, y1: number, isDoor = false): void => {
    const [l, q2] = sign < 0 ? [a, b] : [b, a]
    c.wreck?.openings.push({ q: [at(XX, l, y0), at(XX, q2, y0), at(XX, q2, y1), at(XX, l, y1)], door: isDoor, z: (a + b) / 2 })
  }
  c.wreck?.faces.push({ at: (u, v) => at(v > F1 ? Xu : X, sign < 0 ? z0 + u : z1 - u, v), long: L, high: h, z: zm, stone: wallIn })
  const win = (XX: number, a: number, y0: number, y1: number, w: number, shutters = true) => {
    const roll = r()
    const on = night && roll < (q === 'poor' ? 0.3 : 0.6)

    S(XX - sign * 0.05, a - 0.07, a + w + 0.07, y0 - 0.07, y1 + 0.07, stoneFront ? shade(stone, 1.25) : beam, sw * 0.5)
    S(XX - sign * 0.06, a, a + w, y0, y1, tint(c, on ? '#ffcf6a' : night ? '#20283c' : '#566a80', zm), sw * 0.6)
    if (!on && !night)
      raw(
        c,
        `<path d="${path([P(c, XX - sign * 0.07, y1, a + w * 0.15), P(c, XX - sign * 0.07, y1, a + w * 0.5), P(c, XX - sign * 0.07, y0, a + w * 0.3), P(c, XX - sign * 0.07, y0, a)])}" fill="#dfeaf4" opacity="0.35"/>`
      )
    for (const u of [0.5]) line(c, [P(c, XX - sign * 0.07, y0, a + w * u), P(c, XX - sign * 0.07, y1, a + w * u)], zm, { sw: sw * 0.6 })
    for (const u of [0.33, 0.66]) line(c, [P(c, XX - sign * 0.07, y0 + (y1 - y0) * u, a), P(c, XX - sign * 0.07, y0 + (y1 - y0) * u, a + w)], zm, { sw: sw * 0.6 })
    if ((q !== 'poor' || r() < 0.4) && shutters) for (const zz of [a - w * 0.42, a + w + 0.05]) S(XX - sign * 0.08, zz, zz + w * 0.38, y0, y1, tint(c, shut, zm), sw * 0.5)
    if (q === 'rich' && r() < 0.6)
      for (let i = 0; i < 7; i++) {
        const [x, y] = P(c, XX - sign * 0.2, y0 - 0.02 + r() * 0.12, a + (i / 6) * w)
        if (!snow) raw(c, `<circle cx="${f(x)}" cy="${f(y)}" r="${f(0.1 * K(c, a))}" fill="${tint(c, ['#5a7a3a', '#c84a4a', '#6a8a42', '#e8c0c8'][i % 4], zm)}"/>`)
      }
    if (on) {
      const [x, y] = P(c, XX, (y0 + y1) / 2, a + w / 2)
      light(c, x, y, 1.9 * K(c, a + w / 2), 0.55)
    }
    hole(XX, a, a + w, y0, y1)
  }
  for (const y of floors)
    for (let i = 0; i < bays; i++)
      if (i % 2 === (bays > 3 ? 0 : 0) || q === 'rich') {
        const a = z0 + i * bw + bw * 0.3
        if (free(a - bw * 0.18, a + bw * 0.62)) win(Xu, a, y + 0.75, y + (q === 'poor' ? 1.6 : 2.2), bw * 0.42)
      }
  if (door !== undefined) {
    const dz = door
    S(X - sign * 0.04, dz - 0.14, dz + 1.24, 0, 2.3, stoneFront ? shade(stone, 1.2) : beam, sw * 0.6)
    const dc = tint(c, q === 'rich' ? ['#3e5668', '#7a2e26', '#4a5a34'][Math.floor(r() * 3)] : '#6a4428', zm)
    S(X - sign * 0.06, dz, dz + 1.1, 0, 2.15, dc, sw * 0.7)
    for (let i = 1; i < 4; i++) line(c, [P(c, X - sign * 0.07, 0, dz + i * 0.275), P(c, X - sign * 0.07, 2.15, dz + i * 0.275)], zm, { sw: sw * 0.4 })
    for (const y of [0.4, 1.7]) line(c, [P(c, X - sign * 0.07, y, dz + 0.05), P(c, X - sign * 0.07, y, dz + 0.8)], zm, { sw: sw * 1.2, ink: '#1e1a18' })
    hole(X, dz, dz + 1.1, 0, 2.15, true)
    doorstep(c, X, sign, dz, q)
  }
  if (window) win(X, window.at, 1.05, 2.2, WINDOW_W, window.shutters)
  // eave underside, gutter shadow, and shade up near the roof
  poly(c, [P(c, eave, h - 0.15, z0), P(c, Xu, h - 0.05, z0), P(c, Xu, h - 0.05, z1), P(c, eave, h - 0.15, z1)], shade(roof, 0.5), zm, { sw: sw * 0.6 })
  if (snow) line(c, [P(c, eave, h - 0.05, z0), P(c, eave, h - 0.05, z1)], zm, { sw: sw * 4, ink: '#f2f4fa' })
  fr(h - 1.1, h - 0.1, 0.16)
  // one side of the street in shade by day
  if ((c.time === 'day' || c.time === 'dawn') && sign === sunSide(c)) {
    fr(0, F1, 0.24)
    fr(F1 + 0.001, h, 0.18)
  }
}
export function richCobbles(c: Ctx, roadW: number, zEnd: number, ground: string, weather: string, q: CardWealth): void {
  const r = c.r
  if (q === 'poor') {
    for (let i = 0; i < 90; i++) {
      const z = 2 + r() * (zEnd - 4)
      const X = (r() - 0.5) * 2 * roadW
      const [x, y] = P(c, X, 0, z)
      const k = K(c, z)

      raw(c, `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f((0.5 + r() * 1.2) * k)}" ry="${f(0.08 * k)}" fill="${r() < 0.6 ? '#2a1c10' : '#c8b088'}" opacity="0.2"/>`)
    }
    return
  }
  let z = 2
  while (z < Math.min(zEnd, 17)) {
    const d = 0.3 + z * 0.012
    let x = -roadW + r() * 0.3
    while (x < roadW) {
      const w = 0.34 + r() * 0.22
      const g = 0.03
      const e = 0.07

      const gut = Math.abs(Math.abs(x) - 0.2) < 0.25 ? 0.82 : 1
      const v = r()
      const col = weather === 'snow' ? mix(ground, '#eef0f6', 0.55 + v * 0.4) : tint(c, shade(ground, (0.8 + v * 0.36) * gut), z + 4)
      raw(
        c,
        `<path d="${path([P(c, x + g + e, 0, z + g), P(c, x + w - g - e, 0, z + g), P(c, x + w - g, 0, z + g + e), P(c, x + w - g, 0, z + d - g - e), P(c, x + w - g - e, 0, z + d - g), P(c, x + g + e, 0, z + d - g), P(c, x + g, 0, z + d - g - e), P(c, x + g, 0, z + g + e)])}" fill="${col}"/>`
      )
      x += w
    }
    z += d
  }
}
/** Lamps and windows mirrored on wet stones. */
export function wet(c: Ctx, HZ: number): string {
  let s = ''
  for (const l of c.lights) {
    const y0 = Math.max(HZ + 30, CARD_H - 170 + (l.y > HZ ? 0 : 20))
    const w = clamp(l.r * 0.16, 3, 26)
    s += `<ellipse cx="${f(l.x)}" cy="${f(y0 + 70)}" rx="${f(w)}" ry="${f(66 * clamp(l.s + 0.3, 0.5, 1))}" fill="#ffc860" opacity="${(0.3 * l.s).toFixed(2)}"/>`
  }
  return s
}

/** Shallow puddles on a road, taking the colour of the sky. */
export function puddles(c: Ctx, half: number, col: string): void {
  for (let i = 0; i < 9; i++) {
    const z = 3 + c.r() * 14
    const [x, y] = P(c, (c.r() - 0.5) * 1.6 * half, 0, z)
    const k = K(c, z)
    raw(c, `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f((0.5 + c.r() * 0.5) * k)}" ry="${f(0.1 * k)}" fill="${col}" opacity="0.32"/>`)
  }
}

// ------------------------------------------------ on the walls

/** Where something can hang: a point on a wall, in metres along it (`u`) and up it (`y`), turned into the picture. */
export type OnWall = (u: number, y: number) => Pt

/** One thing on a bare stretch of wall, centred on u 0 with its middle at y 0, about 1.2 m across. */
export function wallDecor(c: Ctx, kind: Decor, at: OnWall, z: number): void {
  const r = c.r
  const sw = inkW(c, z) * 0.7
  const wood = tint(c, '#5a3820', z)
  const brass = tint(c, '#c8a040', z)
  const rect = (u0: number, u1: number, y0: number, y1: number, col: string, w = sw): void =>
    poly(c, [at(u0, y0), at(u1, y0), at(u1, y1), at(u0, y1)], col, z, { sw: w, wobble: 0.4 })
  const ring = (u: number, y: number, rad: number, col: string, w = sw): void =>
    poly(
      c,
      Array.from({ length: 16 }, (_, i) => at(u + Math.cos((i / 16) * 2 * Math.PI) * rad, y + Math.sin((i / 16) * 2 * Math.PI) * rad)),
      col,
      z,
      { sw: w, wobble: 0.3 }
    )
  switch (kind) {
    case 'antlers':
      poly(c, [at(-0.16, 0.12), at(0.16, 0.12), at(0.13, -0.18), at(0, -0.32), at(-0.13, -0.18)], wood, z, { sw })
      for (const s of [-1, 1]) {
        const horn = { sw: sw * 2.4, ink: tint(c, '#d8c8a4', z) }
        line(c, [at(s * 0.04, 0.05), at(s * 0.32, 0.22), at(s * 0.46, 0.55)], z, horn)
        line(c, [at(s * 0.2, 0.14), at(s * 0.2, 0.42)], z, horn)
        line(c, [at(s * 0.36, 0.3), at(s * 0.6, 0.38)], z, horn)
      }
      return
    case 'painting': {
      const sky = ['#a8bccc', '#d8b890', '#7a8aa4'][Math.floor(r() * 3)]
      rect(-0.62, 0.62, -0.42, 0.42, brass)
      rect(-0.53, 0.53, -0.33, 0.33, tint(c, sky, z), sw * 0.6)
      flat(c, [at(-0.53, -0.33), at(0.53, -0.33), at(0.53, -0.05), at(0.2, 0.08), at(-0.15, -0.08), at(-0.53, 0.04)], tint(c, '#5a7048', z))
      flat(c, [at(-0.3, -0.33), at(0.1, -0.33), at(0.02, -0.06), at(-0.04, -0.06)], tint(c, '#c8b080', z))
      return
    }
    case 'tapestry': {
      const col = tint(c, ['#6a2a2a', '#2f4a5e', '#3e5234', '#5a3a5a'][Math.floor(r() * 4)], z)
      line(c, [at(-0.6, 0.85), at(0.6, 0.85)], z, { sw: sw * 3, ink: wood })
      rect(-0.5, 0.5, -0.8, 0.83, col)
      for (const y of [-0.62, 0.62]) rect(-0.5, 0.5, y - 0.04, y + 0.04, brass, sw * 0.4)
      for (let i = 0; i < 3; i++) {
        const y = -0.36 + i * 0.36
        poly(c, [at(0, y + 0.15), at(0.22, y), at(0, y - 0.15), at(-0.22, y)], brass, z, { sw: sw * 0.5 })
      }
      for (let i = 0; i <= 8; i++) line(c, [at(-0.48 + i * 0.12, -0.8), at(-0.48 + i * 0.12, -0.92)], z, { sw: sw * 0.8, ink: brass })
      return
    }
    case 'shields': {
      const col = tint(c, ['#7a2a22', '#2a4a6a', '#4a5a34'][Math.floor(r() * 3)], z)
      for (const s of [-1, 1]) {
        line(c, [at(-s * 0.55, -0.45), at(s * 0.55, 0.5)], z, { sw: sw * 2.4, ink: tint(c, '#b8bcc2', z) })
        line(c, [at(-s * 0.5, -0.24), at(-s * 0.3, -0.42)], z, { sw: sw * 2, ink: brass })
      }
      ring(0, 0, 0.34, col)
      ring(0, 0, 0.1, brass, sw * 0.7)
      return
    }
    case 'chart':
      rect(-0.6, 0.6, -0.42, 0.42, tint(c, '#e2d2a4', z))
      line(c, [at(-0.5, 0.2), at(-0.2, 0.25), at(-0.05, 0.02), at(0.2, 0.08), at(0.3, -0.2), at(0.52, -0.26)], z, { sw: sw * 1.2, ink: tint(c, '#7a5a3a', z) })
      line(c, [at(-0.4, -0.25), at(-0.1, -0.12), at(0.12, -0.3)], z, { sw: sw * 0.8, ink: tint(c, '#9a4a34', z) })
      for (const [u, y] of [
        [-0.35, 0.1],
        [0.32, 0.24],
        [0.02, -0.18]
      ] as const)
        ring(u, y, 0.03, tint(c, '#a83a2a', z), sw * 0.4)
      return
    case 'wheel':
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 2 * Math.PI
        line(c, [at(0, 0), at(Math.cos(a) * 0.56, Math.sin(a) * 0.56)], z, { sw: sw * 2.2, ink: wood })
      }
      ring(0, 0, 0.4, 'none', sw * 3.4)
      ring(0, 0, 0.1, brass)
      return
    case 'sunburst':
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * 2 * Math.PI
        const len = i % 2 ? 0.42 : 0.58
        const side = 0.09
        poly(
          c,
          [
            at(Math.cos(a - side * 2) * 0.24, Math.sin(a - side * 2) * 0.24),
            at(Math.cos(a) * len, Math.sin(a) * len),
            at(Math.cos(a + side * 2) * 0.24, Math.sin(a + side * 2) * 0.24)
          ],
          brass,
          z,
          { sw: sw * 0.6 }
        )
      }
      ring(0, 0, 0.26, tint(c, '#e0bc58', z))
      return
    case 'horseshoe':
      line(c, [at(-0.12, -0.2), at(-0.16, 0.02), at(-0.08, 0.16), at(0.08, 0.16), at(0.16, 0.02), at(0.12, -0.2)], z, { sw: sw * 3.4, ink: tint(c, '#4a4a50', z) })
      return
    case 'pegs':
      rect(-0.75, 0.75, 0.3, 0.42, wood)
      for (const [u, len, col] of [
        [-0.55, 0.85, '#5a4a3a'],
        [-0.1, 0.35, '#7a6a4a'],
        [0.4, 0.95, '#4a5260']
      ] as const) {
        const cloth = tint(c, col, z)
        poly(c, [at(u - 0.07, 0.34), at(u + 0.07, 0.34), at(u + 0.2, 0.34 - len), at(u, 0.3 - len), at(u - 0.19, 0.36 - len)], cloth, z, { sw })
        line(c, [at(u + 0.03, 0.25), at(u + 0.07, 0.4 - len)], z, { sw: sw * 0.7, ink: shade(cloth, 0.6) })
      }
      return
    case 'books':
      for (const y of [-0.35, 0.15]) {
        rect(-0.65, 0.65, y - 0.06, y, wood)
        for (let u = -0.6; u < 0.5;) {
          const w = 0.07 + r() * 0.06
          rect(u, u + w, y, y + 0.26 + r() * 0.1, tint(c, ['#7a2a2a', '#2a4a6a', '#3a5a3a', '#8a7a4a', '#5a3a5a'][Math.floor(r() * 5)], z), sw * 0.6)
          u += w + (r() < 0.15 ? 0.12 : 0.01)
        }
      }
  }
}

// ------------------------------------------------ a house front facing us

/** Timber, windows with shutters and a framed door on a house that faces us; the random numbers never depend on the hour. */
export function dressFront(c: Ctx, z: number, x0: number, x1: number, h: number, q: CardWealth, opts: { lit: boolean; door: boolean; timber: boolean; ridge?: number; windows?: FarWindow[]; busy?: [number, number][] }): void {
  const r = c.r
  const sw = inkW(c, z)
  const w = x1 - x0
  const xm = (x0 + x1) / 2
  const beam = tint(c, q === 'poor' ? '#4e4234' : '#4a3020', z)
  const stone = tint(c, '#9a9284', z)
  const braces = [r() < 0.6, r() < 0.6]
  const shut = tint(c, ['#5a6a4a', '#7a3a2a', '#3e5668', '#8a6a3a'][Math.floor(r() * 4)], z)
  // A stone foot, with a few courses.
  frontQuad(c, z, x0, x1, 0, 0.8, stone, { sw: sw * 0.6 })
  for (let i = 0; i < Math.floor(w * 1.4); i++) {
    const a = x0 + r() * (w - 0.6)
    const y = r() < 0.5 ? 0.05 : 0.42
    raw(c, `<path d="${path([P(c, a, y, z), P(c, a + 0.55, y, z), P(c, a + 0.55, y + 0.33, z), P(c, a, y + 0.33, z)])}" fill="${r() < 0.5 ? '#000' : '#fff'}" opacity="0.12"/>`)
  }
  const floors = h > 8 ? [3.1, 6.1] : h > 5.4 ? [3.1] : []
  if (opts.timber) {
    const post = (x: number, y0: number, y1: number): void => frontQuad(c, z, clamp(x - 0.09, x0, x1), clamp(x + 0.09, x0, x1), y0, y1, beam, { sw: sw * 0.4 })
    const bays = Math.max(2, Math.round(w / 1.7))
    for (let i = 0; i <= bays; i++) post(x0 + (w * i) / bays, 0.8, h)
    for (const y of [...floors, h - 0.2]) frontQuad(c, z, x0, x1, y, y + 0.2, beam, { sw: sw * 0.4 })
    if (braces[0]) line(c, [P(c, x0 + 0.1, h - 1.8, z), P(c, x0 + w / bays, h - 0.1, z)], z, { sw: sw * 1.7, ink: beam })
    if (braces[1]) line(c, [P(c, x1 - 0.1, h - 1.8, z), P(c, x1 - w / bays, h - 0.1, z)], z, { sw: sw * 1.7, ink: beam })
    if (opts.ridge) {
      post(xm, h, h + (opts.ridge - h) * 0.9)
      frontQuad(c, z, x0 + w * 0.26, x1 - w * 0.26, h + (opts.ridge - h) * 0.45, h + (opts.ridge - h) * 0.45 + 0.18, beam, { sw: sw * 0.4 })
    }
  }
  const window = (cx: number, y0: number, ww: number, hh: number, mine?: FarWindow): void => {
    const chance = r() < (q === 'poor' ? 0.35 : 0.65)
    const on = mine?.asked ? (mine.lit ?? opts.lit) : chance && opts.lit
    const shutters = r() < (q === 'poor' ? 0.3 : 0.75)
    frontQuad(c, z, cx - ww / 2 - 0.08, cx + ww / 2 + 0.08, y0 - 0.08, y0 + hh + 0.08, beam, { sw: sw * 0.5 })
    frontQuad(c, z, cx - ww / 2, cx + ww / 2, y0, y0 + hh, tint(c, on ? '#ffcf6a' : c.time === 'night' ? '#20283c' : '#566a80', z), { sw: sw * 0.5 })
    line(c, [P(c, cx, y0, z), P(c, cx, y0 + hh, z)], z, { sw: sw * 0.5 })
    line(c, [P(c, cx - ww / 2, y0 + hh * 0.55, z), P(c, cx + ww / 2, y0 + hh * 0.55, z)], z, { sw: sw * 0.5 })
    if (shutters) for (const s of [-1, 1]) frontQuad(c, z, cx + s * (ww / 2 + 0.25) - 0.17, cx + s * (ww / 2 + 0.25) + 0.17, y0, y0 + hh, shut, { sw: sw * 0.4 })
    if (on) {
      const [lx, ly] = P(c, cx, y0 + hh / 2, z)
      light(c, lx, ly, 1.5 * K(c, z), 0.45)
    }
    c.wreck?.openings.push({ q: [P(c, cx - ww / 2, y0, z), P(c, cx + ww / 2, y0, z), P(c, cx + ww / 2, y0 + hh, z), P(c, cx - ww / 2, y0 + hh, z)], door: false, z })
  }
  const cols = Math.max(1, Math.floor(w / (w > 9 ? 2.8 : 2.1)))
  const clearOf = (u: number): boolean => !opts.busy?.some(([a, b]) => u - 0.55 < b && u + 0.55 > a)
  for (const y of floors) for (let i = 0; i < cols; i++) if (clearOf(x0 + ((i + 0.5) * w) / cols)) window(x0 + ((i + 0.5) * w) / cols, y + 0.75, 0.8, 1.15)
  if (opts.windows) for (const m of opts.windows) window(m.u, 1.15, 0.85, 1.05, m)
  else if (!floors.length) for (const s of [-1, 1]) window(xm + s * w * 0.3, 1.2, 0.75, 0.95)
  else if (opts.door && w > 4.5) for (const s of [-1, 1]) window(xm + s * w * 0.32, 1.15, 0.85, 1.05)
  if (opts.door) {
    frontQuad(c, z, xm - 0.7, xm + 0.7, 0, 2.3, beam, { sw: sw * 0.6 })
    frontQuad(c, z, xm - 0.55, xm + 0.55, 0, 2.15, tint(c, q === 'rich' ? '#3e5668' : '#6a4428', z), { sw: sw * 0.7 })
    for (const u of [-0.18, 0.18]) line(c, [P(c, xm + u, 0.05, z), P(c, xm + u, 2.1, z)], z, { sw: sw * 0.4 })
    frontQuad(c, z - 0.2, xm - 0.9, xm + 0.9, 0, 0.16, shade(stone, 1.1), { sw: sw * 0.5 })
    c.wreck?.openings.push({ q: [P(c, xm - 0.55, 0.16, z), P(c, xm + 0.55, 0.16, z), P(c, xm + 0.55, 2.15, z), P(c, xm - 0.55, 2.15, z)], door: true, z })
  }
  c.wreck?.faces.push({ at: (u, v) => P(c, x0 + u, v, z), long: w, high: h, z, stone: '#9a9284' })
}

/** One slope of a roof with its rows of tiles, by its corners (eave left, eave right, ridge right, ridge left): or what is left of it. */
export function roofSlope(c: Ctx, q: [Pt, Pt, Pt, Pt], col: string, z: number, opts: { wobble?: number } = {}): void {
  const whole = (): void => {
    poly(c, q, col, z, opts)
    roofRows(c, q, col, z, !!c.snow)
  }
  if (c.wreck) wreckSlope(c, c.wreck, q, col, z, whole)
  else whole()
}

/** Rows of tiles or bundles of thatch across a roof slope given by its four corners (eave left, eave right, ridge right, ridge left). */
export function roofRows(c: Ctx, q: [Pt, Pt, Pt, Pt], col: string, z: number, snow: boolean): void {
  const at = (u: number, v: number): Pt => {
    const a = [q[0][0] + (q[1][0] - q[0][0]) * u, q[0][1] + (q[1][1] - q[0][1]) * u]
    const b = [q[3][0] + (q[2][0] - q[3][0]) * u, q[3][1] + (q[2][1] - q[3][1]) * u]
    return [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v]
  }
  const rows = 7
  for (let i = 1; i < rows; i++) {
    const v = i / rows
    const marks = Array.from({ length: 6 }, (_, j) => at(clamp(j / 6 + c.r() * 0.12, 0, 1), v))
    const ends = marks.map((_, j) => at(clamp(j / 6 + 0.1 + c.r() * 0.08, 0, 1), v))
    marks.forEach((m, j) =>
      raw(
        c,
        `<path d="M${f(m[0])},${f(m[1])} L${f(ends[j][0])},${f(ends[j][1])}" stroke="${shade(col, snow ? 0.86 : 0.62)}" stroke-width="${f(Math.max(0.7, inkW(c, z) * 0.7))}" opacity="0.7" stroke-linecap="round"/>`
      )
    )
  }
}

/** Snow lying along the top of something: a soft white band between two points. */
export function snowCap(c: Ctx, a: Pt, b: Pt, thick: number): void {
  const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  raw(
    c,
    `<path d="M${f(a[0])},${f(a[1])} Q${f(a[0] + (mx - a[0]) * 0.4)},${f(a[1] - thick * 1.3)} ${f(mx)},${f(my - thick)} T${f(b[0])},${f(b[1])} Q${f(mx)},${f(my + thick * 0.35)} ${f(a[0])},${f(a[1])} Z" fill="#f2f5fb"/>`
  )
}
