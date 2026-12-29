/**
 * Vehicles: handcarts, carts, wagons, covered wagons and carriages seen from above, front to the
 * north, with an optional team (one, two or four horses, mules or oxen, from the animal template)
 * and a driver. Cargo shows in open beds. Every drawing here is original.
 */

import { ANIMAL_PRESETS, drawAnimal } from './animals'
import { drawPerson, PEOPLE_PRESETS } from './people'
import { OUT, dark, f, light, line, path, radial, shaggy, wave } from './kit'
import type { Colors, Drawn, Opts } from './kit'

export const VEHICLE_KINDS = ['handcart', 'cart', 'wagon', 'covered-wagon', 'carriage', 'chariot', 'sleigh', 'siege-tower'] as const

export const VEHICLE_SLOTS: Record<string, string> = {
  wood: 'Planks and frame',
  frame: 'Rails, shafts and the darker frame',
  metal: 'Tyres, bands and fittings',
  canvas: 'Canvas cover (covered wagon)',
  paint: 'Paint (a carriage’s body)',
  trim: 'Trim, lining and roof edge (a carriage)',
  roof: 'A carriage’s roof'
}

export const VEHICLE_PRESETS: Record<string, Colors> = {
  oak: { wood: '#8a6238', frame: '#5a3e22', metal: '#5a5c60', canvas: '#ddd2b4', paint: '#6a4a2a', trim: '#b8945a', roof: '#4a3420' },
  weathered: { wood: '#8a8270', frame: '#5a5448', metal: '#4a4642', canvas: '#c8bea4', paint: '#6a6252', trim: '#8a826a', roof: '#4a4438' },
  red: { wood: '#8a6238', frame: '#5a3e22', metal: '#4a4a4e', canvas: '#e0d4b4', paint: '#8a2a22', trim: '#d8b048', roof: '#4a1a16' },
  blue: { wood: '#8a6238', frame: '#4a3a2a', metal: '#4a4a4e', canvas: '#d8d4c4', paint: '#2a4a7a', trim: '#e0c870', roof: '#1e2a44' },
  green: { wood: '#7a5a34', frame: '#4a3a22', metal: '#4a4a4e', canvas: '#d4d0b0', paint: '#2e5a3a', trim: '#d8b858', roof: '#1e3424' },
  /** A noble's coach: black lacquer and gilt. */
  noble: { wood: '#4a3424', frame: '#2a1e16', metal: '#c8a040', canvas: '#e8e0cc', paint: '#1c1a1c', trim: '#d8b040', roof: '#141214' }
}

export const VEHICLE_OPTIONS = {
  kind: { values: VEHICLE_KINDS, default: 'wagon', help: 'handcart (two wheels, pushed by hand), cart (two wheels, shafts), wagon (four wheels, open bed), covered-wagon (canvas top), carriage (closed coach), chariot (two wheels, open behind), sleigh (runners, for snow), siege-tower (a great wheeled tower, pushed)' },
  team: { values: ['none', 'one', 'two', 'four'], default: 'none', help: 'Animals in harness in front (four: two pairs; set the token bigger, Huge or Gargantuan)' },
  animal: { values: ['horse', 'mule', 'ox'], default: 'horse', help: 'What pulls it' },
  coat: { values: Object.keys(ANIMAL_PRESETS), default: 'bay', help: 'The team’s coat (animal presets: bay, chestnut, black, grey, white, dun, palomino, buckskin, roan, brown...)' },
  cargo: { values: ['none', 'barrels', 'sacks', 'crates', 'hay', 'mixed'], default: 'none', help: 'What shows in an open bed (cart, wagon, handcart)' },
  driver: { default: false, help: 'A driver on the box or front of the bed' },
  lanterns: { default: false, help: 'Lit lanterns at the front corners (a carriage at night)' }
} as const

/** Hay, barrels, sacks and crates filling a bed from y0 to y1 (x centred, half-width w). */
function cargoOf(kind: string, w: number, y0: number, y1: number): string {
  const out: string[] = []
  const rows = Math.max(1, Math.floor((y1 - y0) / 22))
  const cols = Math.max(1, Math.floor((w * 2) / 22))
  const cell = (r: number, c: number): [number, number] => [100 - w + (c + 0.5) * ((w * 2) / cols), y0 + (r + 0.5) * ((y1 - y0) / rows)]
  if (kind === 'hay') {
    out.push(path(shaggy(100, (y0 + y1) / 2, w * 1.02, (y1 - y0) / 2 + 2, 22, 0.12, 4), '#d8b85a', OUT, 1))
    for (let i = 0; i < 14; i++) out.push(line(`M${f(100 - w * 0.8 + ((i * 37) % (w * 1.6)))} ${f(y0 + 4 + ((i * 23) % (y1 - y0 - 8)))} l${i % 2 ? 5 : -5} 3`, '#a88a3a', 0.9, 'opacity="0.8"'))
    return out.join('')
  }
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const [x, y] = cell(r, c)
      const pick = kind === 'mixed' ? ['barrels', 'sacks', 'crates'][(r * 2 + c) % 3] : kind
      if (pick === 'barrels') out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="9" fill="#8a5a30" stroke="${OUT}" stroke-width="1"/><circle cx="${f(x)}" cy="${f(y)}" r="6.5" fill="none" stroke="#4a4642" stroke-width="1.4"/><circle cx="${f(x)}" cy="${f(y)}" r="2" fill="#5a3a1e"/>`)
      else if (pick === 'sacks') out.push(path(shaggy(x, y, 9, 8, 10, 0.1, r * 3 + c), '#c8b08a', OUT, 0.9) + line(`M${f(x - 3)} ${f(y - 6)} L${f(x)} ${f(y - 3)} L${f(x + 3)} ${f(y - 6)}`, '#8a7450', 0.8))
      else if (pick === 'crates') out.push(`<rect x="${f(x - 9)}" y="${f(y - 9)}" width="18" height="18" fill="#a88454" stroke="${OUT}" stroke-width="1"/>` + line(`M${f(x - 9)} ${f(y - 9)} L${f(x + 9)} ${f(y + 9)} M${f(x + 9)} ${f(y - 9)} L${f(x - 9)} ${f(y + 9)}`, '#6a5030', 1))
    }
  return out.join('')
}

/** The same on both sides of the midline. */
const both2 = (x: string): string => x + `<g transform="translate(200 0) scale(-1 1)">${x}</g>`

/** A wheel seen from above: a narrow dark slab with a bright iron tyre edge. */
const wheel = (x: number, y: number, len: number, c: Colors): string =>
  `<rect x="${f(x - 3.5)}" y="${f(y - len / 2)}" width="7" height="${f(len)}" rx="2.5" fill="${dark(c.frame, 0.25)}" stroke="${OUT}" stroke-width="1"/>` + line(`M${f(x)} ${f(y - len / 2 + 2)} L${f(x)} ${f(y + len / 2 - 2)}`, light(c.metal, 0.25), 1.2)

export function drawVehicle(c: Colors, o: Opts, phase: number): Drawn {
  const id = 'vh'
  const kind = String(o.kind ?? 'wagon')
  const team = kind === 'handcart' || kind === 'siege-tower' ? 'none' : String(o.team ?? 'none')
  const nAnimals = team === 'one' ? 1 : team === 'two' ? 2 : team === 'four' ? 4 : 0
  const defs = radial(`${id}p`, c.paint, { cx: '45%', cy: '35%', r: '80%', lift: 0.25 }) + radial(`${id}c`, c.canvas, { cx: '50%', cy: '30%', r: '80%', lift: 0.2, drop: 0.2 }) + radial(`${id}r`, c.roof, { cx: '45%', cy: '35%', r: '80%', lift: 0.2 })
  const s: string[] = []
  const u: string[] = []
  // where the vehicle sits: behind its team
  const top = nAnimals === 0 ? (kind === 'handcart' || kind === 'chariot' ? 56 : 28) : nAnimals === 4 ? 128 : 96
  const bot = kind === 'chariot' ? top + (nAnimals === 4 ? 54 : 70) : 194
  const w = kind === 'handcart' ? 24 : kind === 'cart' ? 30 : kind === 'carriage' ? 30 : kind === 'sleigh' ? 27 : kind === 'siege-tower' ? 66 : 34
  const len = bot - top
  const cy = (top + bot) / 2

  // ---- the team, in harness at the front
  if (nAnimals) {
    const animal = String(o.animal ?? 'horse')
    // bay is a horse's coat: an ox or mule given none wears its own
    const said = String(o.coat ?? 'bay')
    const coat = said !== 'bay' || animal === 'horse' ? said : animal === 'ox' ? 'red-cow' : 'mule'
    const ac: Colors = { ...(ANIMAL_PRESETS[coat] ?? ANIMAL_PRESETS.bay), eye: '#2a1c12' }
    const ao: Opts = animal === 'ox' ? { kind: 'cow', horns: 'horns' } : { kind: animal === 'mule' ? 'donkey' : 'horse' }
    const k = nAnimals === 4 ? 0.36 : 0.46
    const rows = nAnimals === 4 ? [48, 104] : [52]
    const xs = nAnimals === 1 ? [100] : [100 - 20 * (k / 0.46), 100 + 20 * (k / 0.46)]
    const one = (x: number, y: number, off: number): string => `<g transform="translate(${f(x - 100 * k)} ${f(y - 100 * k)}) scale(${f(k)})">${drawAnimal(ac, ao, (phase + off) % 1).body}</g>`
    // traces back to the vehicle
    for (const ry of rows)
      for (const x of xs) s.push(line(`M${f(x - 6)} ${f(ry + 4)} L${f(100 - w * 0.6)} ${f(top + 2)} M${f(x + 6)} ${f(ry + 4)} L${f(100 + w * 0.6)} ${f(top + 2)}`, '#2a1a10', 1.2))
    let defsA = ''
    for (const ry of rows)
      xs.forEach((x, i) => {
        const a = drawAnimal(ac, ao, phase)
        defsA = a.defs
        s.push(one(x, ry, i * 0.37 + ry * 0.01))
      })
    // the pole (pairs) or the shafts (one)
    if (nAnimals === 1) s.push(line(`M${f(100 - w * 0.75)} ${f(top + 4)} L${f(100 - 12)} ${f(rows[0] - 10)} M${f(100 + w * 0.75)} ${f(top + 4)} L${f(100 + 12)} ${f(rows[0] - 10)}`, c.frame, 3.2))
    else s.push(line(`M100 ${f(top + 4)} L100 ${f(rows[0] - 4)}`, c.frame, 3.6))
    // harness collars over the animals' shoulders
    for (const ry of rows) for (const x of xs) s.push(`<ellipse cx="${f(x)}" cy="${f(ry - 4)}" rx="${f(11 * k / 0.46)}" ry="${f(4 * k / 0.46)}" fill="none" stroke="#3a2414" stroke-width="2.2"/>`)
    return finish(defs + defsA)
  }
  return finish(defs)

  function finish(allDefs: string): Drawn {
    // ---- wheels (under the body)
    const wl = kind === 'carriage' ? 26 : 22
    const axles = kind === 'handcart' || kind === 'cart' ? [cy + len * 0.08] : kind === 'chariot' ? [cy + len * 0.2] : kind === 'sleigh' ? [] : kind === 'siege-tower' ? [top + len * 0.14, top + len * 0.38, bot - len * 0.36, bot - len * 0.12] : [top + len * 0.2, bot - len * 0.18]
    for (const ay of axles) for (const side of [-1, 1]) s.push(wheel(100 + side * (w + 4), ay, kind === 'handcart' ? 18 : wl, c))
    // handles or bare shafts with nothing in harness
    if (kind === 'handcart') s.push(line(`M${f(100 - w * 0.7)} ${f(top + 2)} L${f(100 - w * 0.7)} ${f(top - 34)} M${f(100 + w * 0.7)} ${f(top + 2)} L${f(100 + w * 0.7)} ${f(top - 34)} M${f(100 - w * 0.7)} ${f(top - 32)} L${f(100 + w * 0.7)} ${f(top - 32)}`, c.frame, 3))
    else if (!nAnimals && kind === 'cart') s.push(line(`M${f(100 - w * 0.75)} ${f(top + 2)} L${f(100 - 12)} ${f(top - 24)} M${f(100 + w * 0.75)} ${f(top + 2)} L${f(100 + 12)} ${f(top - 24)}`, c.frame, 3.2))
    else if (!nAnimals && kind !== 'siege-tower' && kind !== 'sleigh') s.push(line(`M100 ${f(top + 2)} L100 ${f(top - 22)} M94 ${f(top - 20)} L106 ${f(top - 20)}`, c.frame, 3.4))

    if (kind === 'chariot') {
      // a light car: a curved breastwork in front and at the sides, open at the back to step up
      const wall = `M${f(100 - w)} ${f(bot - 4)} L${f(100 - w)} ${f(top + 26)} Q${f(100 - w)} ${f(top)} 100 ${f(top)} Q${f(100 + w)} ${f(top)} ${f(100 + w)} ${f(top + 26)} L${f(100 + w)} ${f(bot - 4)}`
      s.push(path(`${wall} Z`, c.wood, OUT, 1.6))
      for (let y = top + 16; y < bot - 6; y += 8) s.push(line(`M${f(100 - w + 5)} ${f(y)} L${f(100 + w - 5)} ${f(y)}`, dark(c.wood, 0.3), 0.8, 'opacity="0.7"'))
      s.push(line(wall, OUT, 9.5) + line(wall, c.paint, 7) + line(wall, c.trim, 1.6))
      s.push(`<circle cx="100" cy="${f(top + 1)}" r="5" fill="${c.trim}" stroke="${OUT}" stroke-width="1"/>` + both2(`<circle cx="${f(100 - w)}" cy="${f(bot - 4)}" r="3.6" fill="${c.trim}" stroke="${OUT}" stroke-width="0.9"/>`))
    } else if (kind === 'sleigh') {
      // runners curling up at the front, a painted body, a bench with furs
      const run = `M${f(100 - w - 7)} ${f(bot)} L${f(100 - w - 7)} ${f(top + 14)} Q${f(100 - w - 7)} ${f(top - 8)} ${f(100 - w + 8)} ${f(top - 4)}`
      s.push(both2(line(run, OUT, 6) + line(run, c.metal, 3.4)))
      for (const y of [top + len * 0.3, bot - len * 0.2]) s.push(line(`M${f(100 - w - 7)} ${f(y)} L${f(100 + w + 7)} ${f(y)}`, OUT, 5) + line(`M${f(100 - w - 7)} ${f(y)} L${f(100 + w + 7)} ${f(y)}`, c.frame, 3))
      s.push(path(`M${f(100 - w + 4)} ${f(bot)} Q${f(100 - w - 4)} ${f(cy)} ${f(100 - w)} ${f(top + 18)} Q${f(100 - w + 4)} ${f(top)} 100 ${f(top - 2)} Q${f(100 + w - 4)} ${f(top)} ${f(100 + w)} ${f(top + 18)} Q${f(100 + w + 4)} ${f(cy)} ${f(100 + w - 4)} ${f(bot)} Z`, `url(#${id}p)`, OUT, 1.6))
      s.push(path(`M${f(100 - w + 9)} ${f(bot - 7)} L${f(100 - w + 6)} ${f(top + 22)} Q100 ${f(top + 6)} ${f(100 + w - 6)} ${f(top + 22)} L${f(100 + w - 9)} ${f(bot - 7)} Z`, dark(c.wood, 0.1), c.trim, 2))
      s.push(path(shaggy(100, bot - len * 0.3, w - 9, len * 0.13, 26, 0.12, 5), '#8a6a4a', OUT, 1) + path(shaggy(100, bot - len * 0.32, w - 15, len * 0.08, 18, 0.14, 7), '#c8ac84', 'none', 0))
      const cargo = String(o.cargo ?? 'none')
      if (cargo !== 'none') s.push(cargoOf(cargo, w - 9, top + 26, bot - len * 0.46))
    } else if (kind === 'siege-tower') {
      // the top of a great timber tower: hides over the frame, the fighting deck, its drawbridge at the front
      s.push(`<rect x="${f(100 - w)}" y="${f(top)}" width="${f(w * 2)}" height="${f(len)}" rx="4" fill="${c.wood}" stroke="${OUT}" stroke-width="2"/>`)
      for (let x = 100 - w + 10; x < 100 + w - 4; x += 10) s.push(line(`M${f(x)} ${f(top + 4)} L${f(x)} ${f(bot - 4)}`, dark(c.wood, 0.3), 1, 'opacity="0.7"'))
      s.push(`<rect x="${f(100 - w)}" y="${f(top)}" width="${f(w * 2)}" height="${f(len)}" rx="4" fill="none" stroke="${OUT}" stroke-width="11"/><rect x="${f(100 - w)}" y="${f(top)}" width="${f(w * 2)}" height="${f(len)}" rx="4" fill="none" stroke="${c.frame}" stroke-width="8"/>`)
      // merlons along three sides
      for (let i = 0; i < 6; i++) {
        const y = top + 12 + (i * (len - 24)) / 5
        s.push(both2(`<rect x="${f(100 - w - 7)}" y="${f(y - 7)}" width="13" height="14" rx="1.5" fill="${light(c.wood, 0.12)}" stroke="${OUT}" stroke-width="1.1"/>`))
        if (i > 0 && i < 5) s.push(`<rect x="${f(100 - w + (i * w * 2) / 5 - 7)}" y="${f(bot - 7)}" width="14" height="13" rx="1.5" fill="${light(c.wood, 0.12)}" stroke="${OUT}" stroke-width="1.1"/>`)
      }
      // the bridge, drawn up on its chains
      s.push(`<rect x="${f(100 - w * 0.62)}" y="${f(top - 20)}" width="${f(w * 1.24)}" height="26" rx="2" fill="${light(c.wood, 0.08)}" stroke="${OUT}" stroke-width="1.6"/>` + line([-0.4, -0.2, 0, 0.2, 0.4].map((k) => `M${f(100 + k * w)} ${f(top - 18)} l0 22`).join(''), dark(c.wood, 0.35), 1.1) + line(`M${f(100 - w * 0.6)} ${f(top - 13)} l${f(w * 1.2)} 0 M${f(100 - w * 0.6)} ${f(top)} l${f(w * 1.2)} 0`, c.metal, 2.6))
      s.push(both2(line(`M${f(100 - w * 0.56)} ${f(top - 16)} L${f(100 - w * 0.8)} ${f(top + 26)}`, c.metal, 2, 'stroke-dasharray="3 2"')))
      // the ladder's hatch
      s.push(`<rect x="84" y="${f(bot - 62)}" width="32" height="32" fill="#1a120c" stroke="${c.frame}" stroke-width="3"/>` + line(`M91 ${f(bot - 60)} l0 28 M109 ${f(bot - 60)} l0 28` + [5, 12, 19, 26].map((k) => `M91 ${f(bot - 60 + k)} l18 0`).join(''), light(c.wood, 0.15), 2.4))
    } else if (kind === 'carriage') {
      // a closed coach: painted body, roof with a gilt edge and luggage rail, the driver's box in front
      s.push(`<rect x="${f(100 - w - 2)}" y="${f(top + 14)}" width="${f(w * 2 + 4)}" height="${f(len - 16)}" rx="7" fill="url(#${id}p)" stroke="${OUT}" stroke-width="1.6"/>`)
      s.push(`<rect x="${f(100 - w + 3)}" y="${f(top + 20)}" width="${f(w * 2 - 6)}" height="${f(len - 28)}" rx="5" fill="url(#${id}r)" stroke="${c.trim}" stroke-width="2"/>`)
      s.push(line(`M${f(100 - w + 9)} ${f(top + 30)} L${f(100 + w - 9)} ${f(top + 30)} M${f(100 - w + 9)} ${f(bot - 20)} L${f(100 + w - 9)} ${f(bot - 20)}`, light(c.roof, 0.25), 1.2, 'opacity="0.7"'))
      // doors on the sides
      for (const side of [-1, 1]) s.push(`<rect x="${f(100 + side * (w + 1) - 2)}" y="${f(cy - 10)}" width="4" height="20" fill="${c.trim}" stroke="${OUT}" stroke-width="0.6"/>`)
      // the box (bench) at the front with a footboard
      s.push(`<rect x="${f(100 - w + 2)}" y="${f(top)}" width="${f(w * 2 - 4)}" height="16" rx="3" fill="${c.wood}" stroke="${OUT}" stroke-width="1.2"/>`)
      s.push(line(`M${f(100 - w + 4)} ${f(top + 4)} L${f(100 + w - 4)} ${f(top + 4)}`, c.frame, 1.4))
      if (o.lanterns === true)
        for (const side of [-1, 1]) {
          const lx = 100 + side * (w + 1)
          u.push(`<circle cx="${f(lx)}" cy="${f(top + 10)}" r="${f(16 + 2 * wave(phase, side * 0.2))}" fill="#ffd36a" opacity="0.2"/>`)
          s.push(`<rect x="${f(lx - 3.5)}" y="${f(top + 6)}" width="7" height="8" fill="#ffd36a" stroke="${OUT}" stroke-width="0.8"/>`)
        }
    } else if (kind === 'covered-wagon') {
      s.push(`<rect x="${f(100 - w)}" y="${f(top)}" width="${f(w * 2)}" height="${f(len)}" rx="4" fill="${c.wood}" stroke="${OUT}" stroke-width="1.4"/>`)
      // the canvas over its hoops, gathered at the front opening
      s.push(path(`M${f(100 - w - 3)} ${f(top + 18)} Q100 ${f(top + 8)} ${f(100 + w + 3)} ${f(top + 18)} L${f(100 + w + 3)} ${f(bot - 6)} Q100 ${f(bot)} ${f(100 - w - 3)} ${f(bot - 6)} Z`, `url(#${id}c)`, OUT, 1.4))
      const hoops = 5
      for (let i = 1; i < hoops; i++) {
        const y = top + 18 + (i * (len - 24)) / hoops
        s.push(line(`M${f(100 - w - 2)} ${f(y)} Q100 ${f(y - 5)} ${f(100 + w + 2)} ${f(y)}`, dark(c.canvas, 0.25), 1.2, 'opacity="0.75"'))
      }
      s.push(line(`M100 ${f(top + 14)} L100 ${f(bot - 4)}`, light(c.canvas, 0.3), 1.4, 'opacity="0.6"'))
      s.push(path(`M${f(100 - w + 4)} ${f(top + 18)} Q100 ${f(top + 10)} ${f(100 + w - 4)} ${f(top + 18)} Q100 ${f(top + 26)} ${f(100 - w + 4)} ${f(top + 18)} Z`, '#1e1610', 'none', 0, 'opacity="0.85"'))
      s.push(`<rect x="${f(100 - w + 2)}" y="${f(top)}" width="${f(w * 2 - 4)}" height="12" rx="2" fill="${c.wood}" stroke="${OUT}" stroke-width="1"/>`)
    } else {
      // an open bed: planks, rails, and what it carries
      const bedTop = top + (o.driver === true ? 14 : 0)
      s.push(`<rect x="${f(100 - w)}" y="${f(top)}" width="${f(w * 2)}" height="${f(len)}" rx="3" fill="${c.wood}" stroke="${OUT}" stroke-width="1.4"/>`)
      for (let y = top + 8; y < bot - 3; y += 9) s.push(line(`M${f(100 - w + 3)} ${f(y)} L${f(100 + w - 3)} ${f(y)}`, dark(c.wood, 0.3), 0.8, 'opacity="0.7"'))
      s.push(`<rect x="${f(100 - w)}" y="${f(top)}" width="${f(w * 2)}" height="${f(len)}" rx="3" fill="none" stroke="${c.frame}" stroke-width="4"/>`)
      const cargo = String(o.cargo ?? 'none')
      if (cargo !== 'none') s.push(cargoOf(cargo, w - 5, bedTop + 4, bot - 5))
      if (o.driver === true) s.push(`<rect x="${f(100 - w + 3)}" y="${f(top + 2)}" width="${f(w * 2 - 6)}" height="11" rx="2" fill="${dark(c.wood, 0.1)}" stroke="${OUT}" stroke-width="0.9"/>`)
    }
    // the driver, sitting at the front, facing forward
    if (o.driver === true && kind !== 'handcart' && kind !== 'siege-tower') {
      const dc: Colors = { ...PEOPLE_PRESETS.russet }
      const d = drawPerson(dc, { armour: 'clothes', helm: 'hat', weapon: 'none', cloak: 'plain', hair: 'short', beard: 'short' }, phase)
      allDefs += d.defs
      s.push(`<g transform="translate(100 ${f(top + (kind === 'chariot' ? 34 : kind === 'sleigh' ? 24 : 6))}) scale(0.42) translate(-100 -100)">${d.body}</g>`)
    }
    return { defs: allDefs, body: s.join(''), under: u.join('') }
  }
}

/** A vehicle by name: "Covered Wagon", "Hay Cart", "Coach", "Merchant's Wagon 2". */
export function suggestVehicle(name: string): { preset?: string; options?: Opts } | null {
  const n = name.toLowerCase()
  const kind = /chariot/.test(n)
    ? 'chariot'
    : /sleigh|\bsledge?\b|troika/.test(n)
    ? 'sleigh'
    : /siege tower|belfry/.test(n)
    ? 'siege-tower'
    : /carriage|coach|stagecoach|landau|brougham/.test(n)
    ? 'carriage'
    : /covered wagon|caravan|prairie/.test(n)
      ? 'covered-wagon'
      : /handcart|hand cart|barrow|pushcart/.test(n)
        ? 'handcart'
        : /\bcart\b|dogcart|oxcart|tumbril/.test(n)
          ? 'cart'
          : /wagon|waggon|wain|dray/.test(n)
            ? 'wagon'
            : null
  if (!kind) return null
  const options: Opts = { kind }
  if (/hay/.test(n)) options.cargo = 'hay'
  else if (/merchant|trade|supply|goods|freight/.test(n)) options.cargo = 'mixed'
  else if (/beer|ale|wine|brew/.test(n)) options.cargo = 'barrels'
  else if (/grain|flour|mill/.test(n)) options.cargo = 'sacks'
  if (/\box/.test(n)) options.animal = 'ox'
  if (/mule/.test(n)) options.animal = 'mule'
  if (kind === 'chariot') options.team = 'two'
  if (kind === 'sleigh') options.team = /dog/.test(n) ? 'none' : 'one'
  return { preset: kind === 'chariot' ? 'red' : kind === 'sleigh' && !/noble|royal/.test(n) ? 'green' : /noble|royal|lord|lady|duke|black coach/.test(n) ? 'noble' : 'oak', options }
}

export const VEHICLE_MATCH = /\b(carriage|coach|stagecoach|covered wagon|caravan|handcart|hand cart|barrow|pushcart|cart|oxcart|dogcart|tumbril|wagon|waggon|wain|dray|chariot|sleigh|sledge|siege tower)s?\b/i
