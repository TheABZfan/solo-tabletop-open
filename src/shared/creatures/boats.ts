/**
 * Boats seen from above, bow to the north: rafts, punts, skiffs, rowing boats, barges, sailing
 * boats and longships, with a boatman (a punter with their pole, a rower at the oars) if wanted, cargo
 * in open hulls, and a ripple of water round the hull. Every drawing here is original.
 */

import { drawPerson, PEOPLE_PRESETS } from './people'
import { OUT, dark, f, light, line, path, radial, shaggy, wave } from './kit'
import type { Colors, Drawn, Opts } from './kit'
import { AIRSHIP, BOAT_MATCH } from '../vehicleRides'

export const BOAT_KINDS = ['raft', 'punt', 'skiff', 'rowboat', 'barge', 'sailboat', 'longship', 'galleon', 'airship'] as const

export const BOAT_SLOTS: Record<string, string> = {
  wood: 'Hull planks and deck',
  frame: 'Gunwale, rails and thwarts (the darker wood)',
  metal: 'Fittings, oarlocks and the prow',
  canvas: 'Sail',
  paint: 'Hull paint and the sail’s stripes',
  trim: 'Shields along a longship’s side, trim',
  roof: 'Rope and lashings'
}

export const BOAT_PRESETS: Record<string, Colors> = {
  oak: { wood: '#8a6238', frame: '#5a3e22', metal: '#5a5c60', canvas: '#e2d6b6', paint: '#6a4a2a', trim: '#b8945a', roof: '#c8b080' },
  weathered: { wood: '#8a8270', frame: '#5a5448', metal: '#4a4642', canvas: '#cfc4a6', paint: '#6a6252', trim: '#8a826a', roof: '#a89a78' },
  tarred: { wood: '#3e3228', frame: '#241c16', metal: '#4a4a4e', canvas: '#d8ccac', paint: '#2a2420', trim: '#8a6a3a', roof: '#a8946a' },
  red: { wood: '#8a6238', frame: '#5a3e22', metal: '#4a4a4e', canvas: '#e6d8b8', paint: '#8a2a22', trim: '#d8b048', roof: '#c8b080' },
  blue: { wood: '#8a6238', frame: '#4a3a2a', metal: '#4a4a4e', canvas: '#e0dccc', paint: '#2a4a7a', trim: '#e0c870', roof: '#c8b080' },
  /** A raider's longship: dark hull, red and white sail, painted shields. */
  raider: { wood: '#5a4230', frame: '#2e2218', metal: '#8a8a8e', canvas: '#e8e0cc', paint: '#9a2a22', trim: '#c8a040', roof: '#b09a70' }
}

export const BOAT_OPTIONS = {
  kind: { values: BOAT_KINDS, default: 'rowboat', help: 'raft (lashed logs), punt (flat, square ends, poled), skiff (small, pointed), rowboat (rowing boat with oars), barge (wide, flat, cargo), sailboat (one mast), longship (long, oars both sides, square sail), galleon (a great ship: castles fore and aft, three masts), airship (a flying ship: wings, gasbags and propellers)' },
  boatman: { default: false, help: 'A boatman: a punter with their pole at the stern of a raft or punt, a rower at the oars, a helmsman at the tiller' },
  oars: { default: true, help: 'Oars out (rowboat, longship)' },
  sail: { values: ['none', 'furled', 'set'], default: 'set', help: 'The sail (sailboat, longship): set, furled on the yard, or none' },
  stripes: { default: false, help: 'A striped sail (paint over canvas)' },
  cargo: { values: ['none', 'barrels', 'sacks', 'crates', 'mixed'], default: 'none', help: 'What shows in an open hull (barge, punt, rowboat)' },
  prow: { values: ['plain', 'dragon'], default: 'plain', help: 'A carved dragon head on a longship’s prow' },
  wake: { default: true, help: 'Ripples round the hull' }
} as const

/** A pointed hull: bow at top, a rounded or square stern at bottom; w is the half beam. */
function hull(top: number, bot: number, w: number, stern: 'round' | 'square' | 'pointed'): string {
  const len = bot - top
  const shoulder = top + len * 0.38
  const bow = `M100 ${f(top)} C${f(100 + w * 0.55)} ${f(top + len * 0.06)} ${f(100 + w)} ${f(top + len * 0.2)} ${f(100 + w)} ${f(shoulder)}`
  const bowL = `L${f(100 - w)} ${f(shoulder)} C${f(100 - w)} ${f(top + len * 0.2)} ${f(100 - w * 0.55)} ${f(top + len * 0.06)} 100 ${f(top)} Z`
  if (stern === 'pointed') {
    const back = bot - len * 0.38
    return `${bow} L${f(100 + w)} ${f(back)} C${f(100 + w)} ${f(bot - len * 0.2)} ${f(100 + w * 0.55)} ${f(bot - len * 0.06)} 100 ${f(bot)} C${f(100 - w * 0.55)} ${f(bot - len * 0.06)} ${f(100 - w)} ${f(bot - len * 0.2)} ${f(100 - w)} ${f(back)} ${bowL}`
  }
  if (stern === 'square') return `${bow} L${f(100 + w * 0.92)} ${f(bot)} L${f(100 - w * 0.92)} ${f(bot)} ${bowL}`
  return `${bow} L${f(100 + w)} ${f(bot - 14)} Q${f(100 + w)} ${f(bot)} ${f(100 + w * 0.55)} ${f(bot)} L${f(100 - w * 0.55)} ${f(bot)} Q${f(100 - w)} ${f(bot)} ${f(100 - w)} ${f(bot - 14)} ${bowL}`
}

/** Barrels, sacks and crates in a hull, from y0 to y1, half-width w. */
function cargoIn(kind: string, w: number, y0: number, y1: number): string {
  const out: string[] = []
  const rows = Math.max(1, Math.floor((y1 - y0) / 22))
  const cols = Math.max(1, Math.floor((w * 2) / 22))
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = 100 - w + (c + 0.5) * ((w * 2) / cols)
      const y = y0 + (r + 0.5) * ((y1 - y0) / rows)
      const pick = kind === 'mixed' ? ['barrels', 'sacks', 'crates'][(r + c * 2) % 3] : kind
      if (pick === 'barrels') out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="9" fill="#8a5a30" stroke="${OUT}" stroke-width="1"/><circle cx="${f(x)}" cy="${f(y)}" r="6.5" fill="none" stroke="#4a4642" stroke-width="1.4"/><circle cx="${f(x)}" cy="${f(y)}" r="2" fill="#5a3a1e"/>`)
      else if (pick === 'sacks') out.push(path(shaggy(x, y, 9, 8, 10, 0.1, r * 3 + c), '#c8b08a', OUT, 0.9) + line(`M${f(x - 3)} ${f(y - 6)} L${f(x)} ${f(y - 3)} L${f(x + 3)} ${f(y - 6)}`, '#8a7450', 0.8))
      else if (pick === 'crates') out.push(`<rect x="${f(x - 9)}" y="${f(y - 9)}" width="18" height="18" fill="#a88454" stroke="${OUT}" stroke-width="1"/>` + line(`M${f(x - 9)} ${f(y - 9)} L${f(x + 9)} ${f(y + 9)} M${f(x + 9)} ${f(y - 9)} L${f(x - 9)} ${f(y + 9)}`, '#6a5030', 1))
    }
  return out.join('')
}

/** One oar from its oarlock at (x, y) on the side (-1 left, 1 right), sweeping with the stroke. */
function oar(x: number, y: number, side: number, len: number, sweep: number, c: Colors): string {
  const a = ((side < 0 ? 180 : 0) + side * (8 + sweep * 22)) * (Math.PI / 180)
  const ex = x + Math.cos(a) * len
  const ey = y + Math.sin(a) * len
  const bx = x + Math.cos(a) * len * 0.72
  const by = y + Math.sin(a) * len * 0.72
  return line(`M${f(x)} ${f(y)} L${f(ex)} ${f(ey)}`, dark(c.wood, 0.1), 2.2) + path(`M${f(bx)} ${f(by - 3)} L${f(ex)} ${f(ey - 2.4)} L${f(ex)} ${f(ey + 2.4)} L${f(bx)} ${f(by + 3)} Z`, light(c.wood, 0.1), OUT, 0.8)
}

/** A person from the people template, small, at (x, y), facing the bow (rot 0) or the stern (rot 180). */
function crew(x: number, y: number, k: number, phase: number, rotDeg = 0, opts: Opts = {}): { defs: string; body: string } {
  const d = drawPerson({ ...PEOPLE_PRESETS.russet }, { armour: 'clothes', helm: 'none', weapon: 'none', cloak: 'none', hair: 'short', beard: 'short', ...opts }, phase)
  return { defs: d.defs, body: `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(rotDeg)}) scale(${f(k)}) translate(-100 -100)">${d.body}</g>` }
}

export function drawBoat(c: Colors, o: Opts, phase: number): Drawn {
  const id = 'bt'
  const kind = String(o.kind ?? 'rowboat')
  let defs = radial(`${id}w`, c.wood, { cx: '45%', cy: '40%', r: '80%', lift: 0.15, drop: 0.15 }) + radial(`${id}s`, c.canvas, { cx: '50%', cy: '35%', r: '85%', lift: 0.25, drop: 0.12 })
  const s: string[] = []
  const u: string[] = []
  const swell = wave(phase)
  // Shape by kind: where the hull runs (top to bottom) and its half beam.
  const dims: Record<string, [number, number, number]> = {
    raft: [34, 168, 46],
    punt: [14, 186, 30],
    skiff: [16, 186, 26],
    rowboat: [12, 188, 34],
    barge: [10, 190, 50],
    sailboat: [6, 194, 36],
    longship: [4, 196, 30],
    galleon: [4, 196, 38],
    airship: [8, 188, 32]
  }
  const [top, bot, w] = dims[kind] ?? dims.rowboat
  const len = bot - top

  // ---- water round the hull (under the boat, no shadow)
  if (o.wake !== false && kind !== 'airship') {
    const rx = w + 10 + 2 * swell
    u.push(`<ellipse cx="100" cy="${f((top + bot) / 2)}" rx="${f(rx)}" ry="${f(len / 2 + 8)}" fill="#cfe6ee" opacity="0.18"/>`)
    for (let i = 0; i < 3; i++) {
      const k = (phase + i / 3) % 1
      const y = bot + 4 + k * 22
      const spread = w * (0.5 + k * 0.9)
      u.push(line(`M${f(100 - spread)} ${f(y)} Q100 ${f(y - 6)} ${f(100 + spread)} ${f(y)}`, '#e6f2f4', 1.4, `opacity="${f(0.45 * (1 - k))}"`))
    }
    u.push(line(`M${f(100 - w - 4)} ${f(top + len * 0.3)} Q${f(100 - w - 7 - swell)} ${f(top + len * 0.6)} ${f(100 - w - 3)} ${f(bot - 6)} M${f(100 + w + 4)} ${f(top + len * 0.3)} Q${f(100 + w + 7 + swell)} ${f(top + len * 0.6)} ${f(100 + w + 3)} ${f(bot - 6)}`, '#e6f2f4', 1.2, 'opacity="0.35"'))
  }

  const people: string[] = []
  const addCrew = (x: number, y: number, k: number, rotDeg = 0, opts: Opts = {}): void => {
    const p = crew(x, y, k, phase, rotDeg, opts)
    defs += p.defs
    people.push(p.body)
  }

  if (kind === 'raft') {
    // lashed logs, bound with rope across
    const logs = 6
    const lw = (w * 2) / logs
    for (let i = 0; i < logs; i++) {
      const x = 100 - w + i * lw
      const j = ((i * 7) % 5) - 2
      s.push(`<rect x="${f(x + 0.6)}" y="${f(top + j)}" width="${f(lw - 1.2)}" height="${f(len - j * 1.5)}" rx="${f(lw / 2)}" fill="url(#${id}w)" stroke="${OUT}" stroke-width="1.1"/>`)
      s.push(line(`M${f(x + lw * 0.5)} ${f(top + 8 + j)} L${f(x + lw * 0.5)} ${f(bot - 8)}`, dark(c.wood, 0.25), 0.8, 'opacity="0.6"'))
      s.push(`<ellipse cx="${f(x + lw / 2)}" cy="${f(top + j + 3)}" rx="${f(lw / 2 - 1.5)}" ry="2.4" fill="${light(c.wood, 0.25)}" stroke="${dark(c.wood, 0.3)}" stroke-width="0.6"/>`)
    }
    for (const y of [top + len * 0.2, top + len * 0.5, top + len * 0.8]) s.push(line(`M${f(100 - w - 1)} ${f(y)} L${f(100 + w + 1)} ${f(y)}`, c.roof, 2.6) + line(`M${f(100 - w - 1)} ${f(y + 1.6)} L${f(100 + w + 1)} ${f(y + 1.6)}`, dark(c.roof, 0.4), 0.7))
    if (String(o.cargo ?? 'none') !== 'none') s.push(cargoIn(String(o.cargo), w - 12, top + 20, top + len * 0.55))
    if (o.boatman === true) {
      addCrew(100 + w * 0.45, bot - 22, 0.4)
      people.push(line(`M${f(100 + w * 0.45 + 6)} ${f(bot - 30)} L${f(100 + w + 18)} ${f(bot + 18 + 6 * swell)}`, dark(c.wood, 0.2), 2.4))
    }
  } else if (kind === 'punt') {
    // a flat, square-ended punt with a platform at the stern
    s.push(`<rect x="${f(100 - w)}" y="${f(top)}" width="${f(w * 2)}" height="${f(len)}" rx="5" fill="url(#${id}w)" stroke="${OUT}" stroke-width="1.5"/>`)
    for (let x = 100 - w + 7; x < 100 + w - 3; x += 7) s.push(line(`M${f(x)} ${f(top + 4)} L${f(x)} ${f(bot - 4)}`, dark(c.wood, 0.3), 0.8, 'opacity="0.6"'))
    s.push(`<rect x="${f(100 - w)}" y="${f(top)}" width="${f(w * 2)}" height="${f(len)}" rx="5" fill="none" stroke="${c.frame}" stroke-width="4"/>`)
    s.push(`<rect x="${f(100 - w + 3)}" y="${f(bot - 30)}" width="${f(w * 2 - 6)}" height="26" fill="${light(c.wood, 0.12)}" stroke="${OUT}" stroke-width="0.9"/>`)
    for (const y of [top + len * 0.3, top + len * 0.55]) s.push(`<rect x="${f(100 - w + 3)}" y="${f(y)}" width="${f(w * 2 - 6)}" height="7" fill="${c.frame}" stroke="${OUT}" stroke-width="0.7"/>`)
    if (String(o.cargo ?? 'none') !== 'none') s.push(cargoIn(String(o.cargo), w - 6, top + 8, top + len * 0.28))
    if (o.boatman === true) {
      addCrew(100, bot - 17, 0.42)
      const lean = 6 * wave(phase, 0.25)
      people.push(line(`M${f(100 + 8)} ${f(bot - 26)} L${f(100 + w + 24 + lean)} ${f(bot + 22)}`, dark(c.wood, 0.2), 2.6))
    }
  } else if (kind === 'barge') {
    const blunt = `M${f(100 - w)} ${f(top + 20)} Q${f(100 - w)} ${f(top)} ${f(100 - w + 20)} ${f(top)} L${f(100 + w - 20)} ${f(top)} Q${f(100 + w)} ${f(top)} ${f(100 + w)} ${f(top + 20)} L${f(100 + w)} ${f(bot - 6)} Q${f(100 + w)} ${f(bot)} ${f(100 + w - 6)} ${f(bot)} L${f(100 - w + 6)} ${f(bot)} Q${f(100 - w)} ${f(bot)} ${f(100 - w)} ${f(bot - 6)} Z`
    s.push(path(blunt, `url(#${id}w)`, OUT, 1.6))
    s.push(`<rect x="${f(100 - w + 6)}" y="${f(top + 30)}" width="${f(w * 2 - 12)}" height="${f(len - 46)}" rx="3" fill="${dark(c.wood, 0.15)}" stroke="${c.frame}" stroke-width="3"/>`)
    for (let y = top + 38; y < bot - 18; y += 9) s.push(line(`M${f(100 - w + 9)} ${f(y)} L${f(100 + w - 9)} ${f(y)}`, dark(c.wood, 0.35), 0.8, 'opacity="0.6"'))
    s.push(path(blunt, 'none', c.frame, 4))
    const cargo = String(o.cargo ?? 'none')
    if (cargo !== 'none') s.push(cargoIn(cargo, w - 10, top + 36, bot - 22))
    // the tiller at the stern
    s.push(line(`M100 ${f(bot - 4)} L100 ${f(bot + 10)}`, c.frame, 4) + line(`M100 ${f(bot - 4)} L${f(100 - 14)} ${f(bot - 18)}`, dark(c.frame, 0.2), 2))
    if (o.boatman === true) addCrew(100 - 18, bot - 16, 0.4)
  } else if (kind === 'galleon' || kind === 'airship') {
    const air = kind === 'airship'
    const hp = hull(top, bot, w, 'square')
    if (air) {
      // a long gasbag slung out on each side, netted and stayed to the rail; propellers astern
      defs += `<linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${dark(c.canvas, 0.3)}"/><stop offset="0.35" stop-color="${light(c.canvas, 0.3)}"/><stop offset="1" stop-color="${dark(c.canvas, 0.4)}"/></linearGradient>`
      for (const side of [-1, 1]) {
        const x = 100 + side * (w + 27)
        for (const y of [62, 100, 138]) s.push(line(`M${f(100 + side * (w - 6))} ${y} L${f(x)} ${y}`, OUT, 5) + line(`M${f(100 + side * (w - 6))} ${y} L${f(x)} ${y}`, c.frame, 3))
        const spin = Math.cos(phase * Math.PI * 8 + side) * 15
        s.push(line(`M${f(x)} 164 L${f(x)} 183`, OUT, 5) + line(`M${f(x)} 164 L${f(x)} 183`, c.metal, 3) + path(`M${f(x - spin)} 180 Q${f(x)} 175 ${f(x + spin)} 180 L${f(x + spin)} 185 Q${f(x)} 190 ${f(x - spin)} 185 Z`, c.trim, OUT, 1) + `<ellipse cx="${f(x)}" cy="182.5" rx="16" ry="4" fill="${light(c.trim, 0.4)}" opacity="0.22"/>`)
        s.push(path(`M${f(x)} 24 C${f(x + 20)} 34 ${f(x + 21)} 76 ${f(x + 20)} 104 C${f(x + 18)} 140 ${f(x + 10)} 162 ${f(x)} 172 C${f(x - 10)} 162 ${f(x - 18)} 140 ${f(x - 20)} 104 C${f(x - 21)} 76 ${f(x - 20)} 34 ${f(x)} 24 Z`, `url(#${id}g)`, OUT, 1.6))
        for (const [y, r] of [[46, 15.5], [72, 20], [100, 20.5], [126, 18], [150, 12]]) s.push(line(`M${f(x - r)} ${y} Q${f(x)} ${y - 7} ${f(x + r)} ${y}`, c.paint, y === 100 ? 5 : 2.4, 'opacity="0.85"'))
        s.push(line(`M${f(x)} 26 L${f(x)} 170`, dark(c.canvas, 0.35), 1, 'opacity="0.6"'))
      }
    }
    s.push(path(hp, `url(#${id}w)`, OUT, 1.7))
    defs += `<clipPath id="${id}d"><path d="${hull(top + 5, bot - 4, w - 4, 'square')}"/></clipPath>`
    const planks: string[] = []
    for (let x = 100 - w; x <= 100 + w; x += 6) planks.push(line(`M${f(x)} ${f(top)} L${f(x)} ${f(bot)}`, dark(c.wood, 0.32), 0.8, 'opacity="0.6"'))
    // the castles, a step up fore and aft, each with its rail
    const aft = bot - len * 0.26
    const foreY = top + len * 0.24
    planks.push(`<rect x="50" y="${f(aft)}" width="100" height="60" fill="${light(c.wood, 0.14)}"/><rect x="50" y="${f(top - 4)}" width="100" height="${f(foreY - top + 4)}" fill="${light(c.wood, 0.14)}"/>`)
    for (let x = 100 - w + 3; x <= 100 + w; x += 6) planks.push(line(`M${f(x)} ${f(aft)} L${f(x)} ${f(bot)} M${f(x)} ${f(top)} L${f(x)} ${f(foreY)}`, dark(c.wood, 0.25), 0.8, 'opacity="0.55"'))
    for (const y of [aft, foreY]) planks.push(line(`M50 ${f(y)} L150 ${f(y)}`, OUT, 5) + line(`M50 ${f(y)} L150 ${f(y)}`, c.frame, 3.4) + line(Array.from({ length: 12 }, (_, i) => `M${54 + i * 8} ${f(y - 1.5)} l0 3`).join(''), c.trim, 1.4))
    // the cargo hatch amidships, under its grating
    planks.push(`<rect x="88" y="${f(top + len * 0.5)}" width="24" height="24" fill="#1e1610" stroke="${c.frame}" stroke-width="2.4"/>` + line([92, 96, 100, 104, 108].map((x) => `M${x} ${f(top + len * 0.5 + 1)} l0 22`).join('') + [5, 10, 15, 20].map((k) => `M89 ${f(top + len * 0.5 + k)} l22 0`).join(''), c.wood, 1.3))
    // stairs from the waist up to the after deck
    for (const side of [-1, 1]) planks.push(line([0, 3, 6, 9].map((k) => `M${f(100 + side * (w - 7) - 5)} ${f(aft - 2 - k)} l10 0`).join(''), light(c.wood, 0.35 - 0.05), 2))
    s.push(`<g clip-path="url(#${id}d)">${planks.join('')}</g>`)
    s.push(path(hp, 'none', c.paint, 5, 'opacity="0.9"') + path(hp, 'none', c.frame, 2.4) + path(hull(top + 4, bot - 3, w - 4, 'square'), 'none', c.trim, 1))
    // the bowsprit, the stern windows and lanterns
    s.push(line(`M100 ${f(top + 16)} L100 ${f(top - 2)}`, OUT, 5) + line(`M100 ${f(top + 16)} L100 ${f(top - 2)}`, c.frame, 3))
    for (const side of [-1, 0, 1]) s.push(`<circle cx="${f(100 + side * (w - 8))}" cy="${f(bot - 1)}" r="3.4" fill="#ffd36a" stroke="${OUT}" stroke-width="1"/>`)
    // guns run out through the waist
    if (!air) for (const side of [-1, 1]) for (let i = 0; i < 5; i++) s.push(`<rect x="${f(100 + side * (w + 1) - 4)}" y="${f(top + len * (0.36 + i * 0.075) - 1.8)}" width="8" height="3.6" rx="1.2" fill="#2a2a2e" stroke="${OUT}" stroke-width="0.7"/>`)
    // the wheel on the after deck
    s.push(line(`M91 ${f(aft + 12)} L109 ${f(aft + 12)}`, OUT, 5) + line(`M91 ${f(aft + 12)} L109 ${f(aft + 12)}`, c.trim, 3))
    if (String(o.cargo ?? 'none') !== 'none') s.push(cargoIn(String(o.cargo), w - 10, foreY + 5, foreY + 28))
    if (o.boatman === true) addCrew(100, aft + 26, 0.3)
    const sail = String(o.sail ?? 'set')
    const masts: [number, number][] = air ? [[top + len * 0.4, 0.9]] : [[top + len * 0.2, 0.86], [top + len * 0.45, 1.14], [top + len * 0.8, 0.8]]
    if (!air || o.sail === 'set' || o.sail === 'furled') {
      for (const [my, k] of masts) {
        const span = w * 2.5 * k
        const belly = 17 * k + 1.6 * swell
        if (sail === 'set' && !air) {
          const sp = `M${f(100 - span / 2)} ${f(my)} Q100 ${f(my - belly * 1.7)} ${f(100 + span / 2)} ${f(my)} Q100 ${f(my - belly * 0.5)} ${f(100 - span / 2)} ${f(my)} Z`
          s.push(path(sp, `url(#${id}s)`, OUT, 1.2))
          if (o.stripes === true) s.push(line(`M${f(100 - span * 0.3)} ${f(my - belly * 0.62)} Q100 ${f(my - belly * 1.2)} ${f(100 + span * 0.3)} ${f(my - belly * 0.62)}`, c.paint, 4, 'opacity="0.85"'))
        } else if (sail !== 'none') s.push(line(`M${f(100 - span / 2)} ${f(my - 2)} L${f(100 + span / 2)} ${f(my - 2)}`, OUT, 7) + line(`M${f(100 - span / 2 + 2)} ${f(my - 2)} L${f(100 + span / 2 - 2)} ${f(my - 2)}`, c.canvas, 5))
        s.push(line(`M${f(100 - span / 2 - 3)} ${f(my + 1)} L${f(100 + span / 2 + 3)} ${f(my + 1)}`, dark(c.frame, 0.1), 2.6) + `<circle cx="100" cy="${f(my + 1.5)}" r="${f(4.4 * k)}" fill="${dark(c.frame, 0.1)}" stroke="${OUT}" stroke-width="1"/><circle cx="99.4" cy="${f(my + 0.9)}" r="${f(2 * k)}" fill="${light(c.frame, 0.35)}"/>`)
      }
    }
  } else {
    // pointed hulls: skiff, rowboat, sailboat, longship
    const stern = kind === 'longship' ? 'pointed' : kind === 'skiff' ? 'square' : 'round'
    const hp = hull(top, bot, w, stern)
    const longship = kind === 'longship'
    s.push(path(hp, `url(#${id}w)`, OUT, 1.6))
    // strakes along the hull
    for (const k of [0.55, 0.78]) s.push(path(hull(top + 6, bot - 6, w * k, stern), 'none', dark(c.wood, 0.25), 0.8, 'opacity="0.7"'))
    // painted sheer strake (sailboat, longship)
    if (kind === 'sailboat' || longship) s.push(path(hp, 'none', c.paint, 4.5, 'opacity="0.85"'))
    s.push(path(hp, 'none', c.frame, 2.4))
    // thwarts (benches)
    const benches = longship ? 8 : kind === 'rowboat' ? 3 : 2
    const b0 = top + len * (longship ? 0.2 : 0.32)
    const b1 = bot - len * (longship ? 0.2 : 0.2)
    const benchYs: number[] = []
    for (let i = 0; i < benches; i++) {
      const y = b0 + (i * (b1 - b0)) / (benches - 1)
      benchYs.push(y)
      const half = w * (longship ? 0.86 : 0.9) * Math.min(1, 0.55 + (Math.min(y - top, bot - y) / len) * 1.6)
      s.push(`<rect x="${f(100 - half)}" y="${f(y - 3)}" width="${f(half * 2)}" height="6" fill="${c.frame}" stroke="${OUT}" stroke-width="0.7"/>`)
    }
    const cargo = String(o.cargo ?? 'none')
    if (cargo !== 'none' && !longship) s.push(cargoIn(cargo, w - 12, b0 + 8, b1 - 8))
    // oars
    const rowing = o.oars !== false && (kind === 'rowboat' || longship)
    if (rowing) {
      const sweep = wave(phase)
      const pairs = longship ? benchYs.slice(0, -1).map((y, i) => (y + benchYs[i + 1]) / 2) : [benchYs[1] ?? benchYs[0]]
      for (const y of pairs) for (const side of [-1, 1]) s.push(oar(100 + side * (w - 1), y, side, longship ? 44 : 40, sweep, c))
      if (longship) for (const y of pairs) for (const side of [-1, 1]) s.push(`<circle cx="${f(100 + side * (w - 2))}" cy="${f(y)}" r="1.8" fill="${c.metal}"/>`)
    }
    // shields along a longship's sides
    if (longship)
      for (let i = 0; i < 9; i++) {
        const y = top + len * 0.24 + (i * len * 0.52) / 8
        for (const side of [-1, 1]) {
          const x = 100 + side * (w + 1)
          s.push(`<circle cx="${f(x)}" cy="${f(y)}" r="6" fill="${i % 2 ? c.trim : c.paint}" stroke="${OUT}" stroke-width="0.9"/><circle cx="${f(x)}" cy="${f(y)}" r="1.8" fill="${c.metal}"/>`)
        }
      }
    // the prow
    if (longship && o.prow === 'dragon') {
      s.push(path(`M100 ${f(top + 2)} C${f(108)} ${f(top - 4)} ${f(110)} ${f(top + 12)} 102 ${f(top + 16)} C${f(96)} ${f(top + 12)} ${f(92)} ${f(top + 4)} 100 ${f(top + 2)} Z`, c.metal, OUT, 1))
      s.push(`<circle cx="104" cy="${f(top + 7)}" r="1.4" fill="#e04a2a"/>`)
    } else s.push(line(`M100 ${f(top + 1)} L100 ${f(top + 14)}`, c.metal, 2.6))
    // a tiller or steering oar at the stern
    if (kind !== 'skiff') s.push(line(`M${f(longship ? 100 + w * 0.5 : 100)} ${f(bot - 10)} L${f(longship ? 100 + w * 0.9 : 100)} ${f(bot + 12)}`, dark(c.frame, 0.1), 3))
    // crew: rower facing the stern on the middle bench, or a helmsman at the tiller
    if (o.boatman === true) {
      if (rowing && !longship) addCrew(100, (benchYs[1] ?? benchYs[0]) + 9, 0.42, 180)
      else addCrew(100 + (longship ? w * 0.3 : 0), bot - 18, 0.4)
    }
    // the mast and sail
    const sail = String(o.sail ?? 'set')
    if ((kind === 'sailboat' || longship) && sail !== 'none') {
      const my = top + len * (longship ? 0.48 : 0.36)
      const span = longship ? w * 3.3 : w * 2.5
      const belly = (longship ? 34 : 40) + 3 * swell
      if (sail === 'set') {
        const sp = `M${f(100 - span / 2)} ${f(my)} Q100 ${f(my - belly)} ${f(100 + span / 2)} ${f(my)} Q100 ${f(my - belly * 0.45)} ${f(100 - span / 2)} ${f(my)} Z`
        s.push(path(sp, `url(#${id}s)`, OUT, 1.3))
        if (o.stripes === true || longship) {
          const clip = `${id}clip`
          defs += `<clipPath id="${clip}"><path d="${sp}"/></clipPath>`
          const bands: string[] = []
          for (let x = 100 - span / 2; x < 100 + span / 2; x += 16) bands.push(`<rect x="${f(x)}" y="${f(my - belly)}" width="8" height="${f(belly + 2)}" fill="${c.paint}" opacity="0.85"/>`)
          s.push(`<g clip-path="url(#${clip})">${bands.join('')}</g>`)
        }
        s.push(line(`M${f(100 - span / 2 - 3)} ${f(my + 1)} L${f(100 + span / 2 + 3)} ${f(my + 1)}`, dark(c.frame, 0.1), 3))
        // sheets (ropes) back to the hull
        s.push(line(`M${f(100 - span / 2)} ${f(my)} L${f(100 - w * 0.8)} ${f(my + len * 0.22)} M${f(100 + span / 2)} ${f(my)} L${f(100 + w * 0.8)} ${f(my + len * 0.22)}`, c.roof, 0.9))
      } else {
        // furled on its yard
        s.push(line(`M${f(100 - span / 2)} ${f(my)} L${f(100 + span / 2)} ${f(my)}`, dark(c.frame, 0.1), 3.4))
        s.push(path(`M${f(100 - span / 2 + 4)} ${f(my - 3)} Q100 ${f(my - 7)} ${f(100 + span / 2 - 4)} ${f(my - 3)} L${f(100 + span / 2 - 4)} ${f(my + 3)} Q100 ${f(my + 5)} ${f(100 - span / 2 + 4)} ${f(my + 3)} Z`, c.canvas, OUT, 0.9))
        for (let x = 100 - span / 2 + 14; x < 100 + span / 2 - 8; x += 18) s.push(line(`M${f(x)} ${f(my - 5)} L${f(x)} ${f(my + 4)}`, c.roof, 1.1))
      }
      s.push(`<circle cx="100" cy="${f(my + 2)}" r="4.2" fill="${dark(c.frame, 0.2)}" stroke="${OUT}" stroke-width="0.9"/>`)
    }
  }
  return { defs, body: s.join('') + people.join(''), under: u.join('') }
}

/** A boat by name: "Punt", "Fishing Boat", "Longship 2", "River Barge", "Raider Longship". */
export function suggestBoat(name: string): { preset?: string; options?: Opts } | null {
  const n = name.toLowerCase().replace(/\s+\d+$/, '').trim()
  const air = AIRSHIP.test(n)
  if (!air && !BOAT_MATCH.test(n)) return null
  const kind = air
    ? 'airship'
    : /galleon|caravel|carrack|brig|frigate|schooner|warship|man.of.war|flagship/.test(n)
    ? 'galleon'
    : /raft/.test(n)
    ? 'raft'
    : /punt/.test(n)
      ? 'punt'
      : /skiff|dinghy|canoe|coracle/.test(n)
        ? 'skiff'
        : /barge|ferry|lighter|keelboat/.test(n)
          ? 'barge'
          : /longship|galley|knarr|drakkar|raider/.test(n)
            ? 'longship'
            : /sail|sloop|cog|ship/.test(n)
              ? 'sailboat'
              : 'rowboat'
  const options: Opts = { kind }
  if (/merchant|trade|supply|cargo|goods|freight/.test(n)) options.cargo = 'mixed'
  else if (/grain|flour|mill/.test(n)) options.cargo = 'sacks'
  else if (/wine|ale|beer|brew/.test(n)) options.cargo = 'barrels'
  if (kind === 'longship') options.prow = /dragon|raider|drakkar/.test(n) ? 'dragon' : 'plain'
  const preset = /raider|drakkar|reaver|pirate/.test(n) ? 'raider' : /old|weathered|wreck/.test(n) ? 'weathered' : /tar|black/.test(n) ? 'tarred' : 'oak'
  return { preset, options }
}

/** The usual token size for a boat of each kind. */
export function boatSize(kind: string): 'large' | 'huge' | 'gargantuan' {
  return kind === 'longship' || kind === 'sailboat' || kind === 'galleon' || kind === 'airship' ? 'gargantuan' : kind === 'barge' || kind === 'rowboat' ? 'huge' : 'large'
}
