/** Swarms seen from above: a crowd of little creatures milling about, all facing the enemy. All original. */

import { OUT, dark, f, light, wave, type Colors, type Drawn, type Opts } from './kit'
import { rng } from './furKit'

/** One little creature about 24 units long, facing north, centred on 0,0; k flaps or steps (-1..1). */
const LITTLE: Record<string, (c: Colors, k: number) => string> = {
  insects: (c, k) => `<path d="M-3 -2 L-9 ${f(-7 + k)} M-3 1 L-10 ${f(1 - k)} M-3 4 L-9 ${f(10 + k)} M3 -2 L9 ${f(-7 - k)} M3 1 L10 ${f(1 + k)} M3 4 L9 ${f(10 - k)} M-1.5 -8 L-5 -13 M1.5 -8 L5 -13" fill="none" stroke="${OUT}" stroke-width="1.5"/><ellipse cy="4" rx="5.4" ry="7.4" fill="${c.body}" stroke="${OUT}" stroke-width="1.1"/><path d="M0 -2 V11" stroke="${OUT}" stroke-width="0.8"/><ellipse cy="-5" rx="3.8" ry="3.8" fill="${c.mark}" stroke="${OUT}" stroke-width="1"/><ellipse cx="-2" cy="2" rx="1.2" ry="2.6" fill="#fff" opacity="0.45"/>`,
  wasps: (c, k) => `<ellipse cx="-8" cy="${f(1 + k)}" rx="7" ry="3" transform="rotate(24 -8 1)" fill="#e0ecf0" fill-opacity="0.75" stroke="${OUT}" stroke-width="0.6"/><ellipse cx="8" cy="${f(1 + k)}" rx="7" ry="3" transform="rotate(-24 8 1)" fill="#e0ecf0" fill-opacity="0.75" stroke="${OUT}" stroke-width="0.6"/><path d="M0 -1 Q6 5 0 14 Q-6 5 0 -1 Z" fill="${c.body}" stroke="${OUT}" stroke-width="1"/><path d="M-2.6 3 H2.6 M-3 6 H3 M-2 9 H2" stroke="${c.mark}" stroke-width="1.6"/><circle cy="-4" r="3.8" fill="${c.body}" stroke="${OUT}" stroke-width="1"/>`,
  rats: (c, k) => `<path d="M0 9 Q${f(4 * k)} 15 ${f(5 * k + 2)} 21" fill="none" stroke="#c89088" stroke-width="1.8" stroke-linecap="round"/><path d="M0 -13 Q4 -8 5.4 -1 Q7 7 3 11 Q0 13 -3 11 Q-7 7 -5.4 -1 Q-4 -8 0 -13 Z" fill="${c.body}" stroke="${OUT}" stroke-width="1.1"/><circle cx="-3.8" cy="-5" r="2.2" fill="#d89a90" stroke="${OUT}" stroke-width="0.7"/><circle cx="3.8" cy="-5" r="2.2" fill="#d89a90" stroke="${OUT}" stroke-width="0.7"/><circle cx="-1.8" cy="-8" r="0.8" fill="${c.eye}"/><circle cx="1.8" cy="-8" r="0.8" fill="${c.eye}"/><path d="M-2 0 Q-3 5 -1 9" fill="none" stroke="${light(c.body, 0.4)}" stroke-width="1.4" opacity="0.6"/>`,
  bats: (c, k) => { const w = `<path d="M0 -3 Q7 ${f(-10 - 2 * k)} 16 ${f(-6 + 3 * k)} Q13 -1 13.6 ${f(4 + 2 * k)} Q9 1 7.6 6 Q4 2 0 6 Z" fill="${c.mark}" stroke="${OUT}" stroke-width="1"/>`; return `${w}<g transform="scale(-1 1)">${w}</g><ellipse cy="0" rx="3.4" ry="6" fill="${c.body}" stroke="${OUT}" stroke-width="1"/><path d="M-3 -5 L-3.4 -10 L0 -7 L3.4 -10 L3 -5 Z" fill="${c.body}" stroke="${OUT}" stroke-width="0.8"/><circle cx="-1.3" cy="-5" r="0.7" fill="${c.eye}"/><circle cx="1.3" cy="-5" r="0.7" fill="${c.eye}"/>` },
  birds: (c, k) => { const w = `<path d="M1 -4 Q6 ${f(-8 - k)} 11 ${f(-7 + 2 * k)} L20 ${f(3 + 4 * k)} L15.4 ${f(1 + 3 * k)} L16 ${f(6 + 3 * k)} L11.6 ${f(2 + 2 * k)} L10.6 ${f(6 + k)} L7 3 L1 5 Z" fill="${c.mark}" stroke="${OUT}" stroke-width="0.9"/><path d="M2 -2 L11 ${f(-3 + 2 * k)}" stroke="#8a8698" stroke-width="1" opacity="0.7"/>`; return `<path d="M-1.6 7 L-5 17 L0 15 L5 17 L1.6 7 Z" fill="${c.mark}" stroke="${OUT}" stroke-width="0.9"/>${w}<g transform="scale(-1 1)">${w}</g><path d="M0 -9 Q3.6 -5 3.4 0 Q2.6 8 0 10 Q-2.6 8 -3.4 0 Q-3.6 -5 0 -9 Z" fill="${c.body}" stroke="${OUT}" stroke-width="0.9"/><path d="M-1.8 -8 L0 -15 L1.8 -8 Z" fill="#c8a04a" stroke="${OUT}" stroke-width="0.7"/><circle cx="-1.7" cy="-6.4" r="0.8" fill="${c.eye}"/><circle cx="1.7" cy="-6.4" r="0.8" fill="${c.eye}"/>` },
  snakes: (c, k) => { const d = `M0 -10 Q${f(7 + 2 * k)} -4 0 1 Q${f(-8 - 2 * k)} 6 0 11 Q${f(5 + 2 * k)} 14 2 18`; return `<path d="${d}" fill="none" stroke="${OUT}" stroke-width="5.4" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${c.body}" stroke-width="3.4" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${c.mark}" stroke-width="1.3" stroke-dasharray="2 2.6"/><path d="M0 -17 Q4 -13 2.6 -9 L-2.6 -9 Q-4 -13 0 -17 Z" fill="${c.body}" stroke="${OUT}" stroke-width="1"/><circle cx="-1.3" cy="-12.4" r="0.7" fill="${c.eye}"/><circle cx="1.3" cy="-12.4" r="0.7" fill="${c.eye}"/>` },
  spiders: (c, k) => `<path d="M-2 -2 Q-8 ${f(-10 + k)} -9 -13 M-3 0 Q-10 ${f(-4 - k)} -13 -4 M-3 1 Q-10 ${f(4 + k)} -13 7 M-2 2 Q-7 ${f(9 - k)} -8 14 M2 -2 Q8 ${f(-10 - k)} 9 -13 M3 0 Q10 ${f(-4 + k)} 13 -4 M3 1 Q10 ${f(4 - k)} 13 7 M2 2 Q7 ${f(9 + k)} 8 14" fill="none" stroke="${OUT}" stroke-width="1.7"/><ellipse cy="6" rx="5.6" ry="6.6" fill="${c.body}" stroke="${OUT}" stroke-width="1.1"/><path d="M-1.6 4 L1.6 4 L-1.6 8.4 L1.6 8.4 Z" fill="${c.mark}"/><circle cy="-3" r="3.8" fill="${light(c.body, 0.12)}" stroke="${OUT}" stroke-width="1"/><circle cx="-1.4" cy="-5" r="0.7" fill="${c.eye}"/><circle cx="1.4" cy="-5" r="0.7" fill="${c.eye}"/>`,
  fish: (c, k) => `<path d="M0 8 L${f(-4 + 2 * k)} 15 L${f(k * 2)} 13 L${f(4 + 2 * k)} 15 Z" fill="${c.mark}" stroke="${OUT}" stroke-width="0.9"/><path d="M-4 -1 L-9 5 L-3.6 4 Z M4 -1 L9 5 L3.6 4 Z" fill="${c.mark}" stroke="${OUT}" stroke-width="0.8"/><path d="M0 -12 Q6 -7 4.8 1 Q3 8 0 10 Q-3 8 -4.8 1 Q-6 -7 0 -12 Z" fill="${c.body}" stroke="${OUT}" stroke-width="1.1"/><path d="M-1.6 -6 Q-2.6 0 -1 6" fill="none" stroke="${light(c.body, 0.5)}" stroke-width="1.4" opacity="0.6"/><circle cx="-3.2" cy="-7" r="0.9" fill="${c.eye}"/><circle cx="3.2" cy="-7" r="0.9" fill="${c.eye}"/>`,
  crabs: (c, k) => `<path d="M-6 0 L-12 ${f(-2 + k)} M-6 2 L-12 ${f(4 - k)} M-5 4 L-10 ${f(9 + k)} M6 0 L12 ${f(-2 - k)} M6 2 L12 ${f(4 + k)} M5 4 L10 ${f(9 - k)} M-5 -3 L-8 -8 M5 -3 L8 -8" fill="none" stroke="${OUT}" stroke-width="2"/><path d="M-10 -8 Q-12 -14 -8 -15 L-8 -11.4 L-5.4 -13.6 Q-5 -8 -8 -7 Z M10 -8 Q12 -14 8 -15 L8 -11.4 L5.4 -13.6 Q5 -8 8 -7 Z" fill="${c.body}" stroke="${OUT}" stroke-width="0.9"/><ellipse cy="1" rx="8" ry="6" fill="${c.body}" stroke="${OUT}" stroke-width="1.2"/><ellipse cx="-2.6" cy="-1" rx="3" ry="1.6" fill="#fff" opacity="0.4"/>`,
  hands: (c, k) => `<path d="M-4 9 L-4.6 15 L4.6 15 L4 9 Z" fill="${dark(c.mark, 0.1)}" stroke="${OUT}" stroke-width="1"/><path d="M-4.6 -1 L-6 ${f(-10 + k)} L-3.4 ${f(-10 + k)} L-2 -2 L-2.4 ${f(-13 - k)} L0.4 ${f(-13 - k)} L0.6 -2 L2 ${f(-12 + k)} L4.4 ${f(-11.4 + k)} L3.6 -1 L8.6 ${f(-4 - k)} L10 -2 L5 5 Q5 10 0 10 Q-5 10 -5 4 Z" fill="${c.body}" stroke="${OUT}" stroke-width="1.1" stroke-linejoin="round"/><path d="M-2 1 L-2.6 6 M0.6 1 L0.6 7" stroke="${dark(c.body, 0.4)}" stroke-width="0.9"/>`
}

export const SWARM_KINDS = ['insects', 'wasps', 'rats', 'bats', 'birds', 'snakes', 'spiders', 'fish', 'crabs', 'hands'] as const
export const SWARM_SLOTS = { body: 'Bodies', mark: 'Wings, markings', eye: 'Eyes' }
export const SWARM_PRESETS: Record<string, Colors> = {
  insects: { body: '#4a3a24', mark: '#2a2016', eye: '#ffb02a' },
  wasps: { body: '#e0a82a', mark: '#1e1610', eye: '#1a1210' },
  rats: { body: '#6e665c', mark: '#4a443c', eye: '#ff5a3a' },
  bats: { body: '#4a3a44', mark: '#2e2430', eye: '#ffcf3a' },
  birds: { body: '#34323e', mark: '#4a4656', eye: '#ffcf3a' },
  snakes: { body: '#5a7a34', mark: '#2a3a1a', eye: '#ffe03a' },
  spiders: { body: '#2e2a30', mark: '#c8281e', eye: '#ff5a3a' },
  fish: { body: '#5a6a72', mark: '#c04a2a', eye: '#ff5a3a' },
  crabs: { body: '#c8552e', mark: '#a83e1e', eye: '#1a1210' },
  hands: { body: '#a8b094', mark: '#6a4a3a', eye: '#ffe03a' },
  pale: { body: '#d8d4c8', mark: '#a8a498', eye: '#d0302a' },
  fire: { body: '#e0601a', mark: '#ffc83a', eye: '#fff2a0' }
}
export const swarmPreset = (o: Opts): string => String(o.kind)

export function drawSwarm(c: Colors, o: Opts, phase: number): Drawn {
  const kind = String(o.kind ?? 'insects')
  const draw = LITTLE[kind] ?? LITTLE.insects
  const r = rng(kind.length * 3 + 2)
  // three rings, jittered, each creature milling on its own small loop
  const spots: [number, number][] = [[0, 0]]
  for (const [n, d] of [[6, 29], [11, 57]]) for (let i = 0; i < n; i++) spots.push([Math.cos(((i + r() * 0.5) / n) * Math.PI * 2) * (d + r() * 8), Math.sin(((i + r() * 0.5) / n) * Math.PI * 2) * (d + r() * 8)])
  let body = ''
  let dust = ''
  spots.sort((a, b) => b[1] - a[1]).forEach(([x, y], i) => {
    const off = r()
    const a = (r() - 0.5) * 80 + 14 * wave(phase, off)
    const X = 100 + x + 3 * wave(phase, off)
    const Y = 102 + y + 3 * wave(phase, off + 0.25)
    body += `<g transform="translate(${f(X)} ${f(Y)}) rotate(${f(a)}) scale(${f(1.12 + r() * 0.3)})">${draw(c, wave(phase * 2, off))}</g>`
    if (i % 2 === 0) dust += `<ellipse cx="${f(X)}" cy="${f(Y)}" rx="24" ry="20" fill="#1a140e" opacity="0.13"/>`
  })
  return { defs: '', under: dust, body }
}
