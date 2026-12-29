/** A treant seen from above: root feet, great branch arms, a face in the bark, a crown of leaves. Original. */

import { OUT, both, dark, f, light, line, path, radial, shaggy, taper, taperPts, wave, type Colors, type Drawn, type Opts, type Pt } from './kit'
import { rng } from './furKit'

export const TREANT_SLOTS = { bark: 'Bark', leaf: 'Leaves (fungus on a dead tree)', bloom: 'Blossom, berries or cones' }
export const TREANT_PRESETS: Record<string, Colors> = {
  oak: { bark: '#6a4c30', leaf: '#4a7a34', bloom: '#e8dcc0' },
  pine: { bark: '#5e4030', leaf: '#2a5a42', bloom: '#7a4a2a' },
  autumn: { bark: '#6a4a30', leaf: '#c8702a', bloom: '#8a2a1a' },
  blossom: { bark: '#7a5a48', leaf: '#6a9a4a', bloom: '#f0a8c0' },
  holly: { bark: '#5e5040', leaf: '#28583a', bloom: '#c8282a' },
  winter: { bark: '#6a6058', leaf: '#dfe8ec', bloom: '#b8d4e4' },
  dead: { bark: '#5a5248', leaf: '#b89a6a', bloom: '#8a3a2a' }
}

export function drawTreant(c: Colors, o: Opts, ph: number): Drawn {
  const id = 'tr'
  const sw = 2.5 * wave(ph)
  const br = (p: Pt[], a: number, b: number): string => path(taperPts(p, a, b), c.bark, OUT, 1.2)
  const arm = path(taper([[74, 96], [48, 96], [36, 78], [42, 52 + sw]], 24, 13), `url(#${id}g)`, OUT, 1.5) + line(`M66 92 Q46 90 40 72 M66 100 Q42 100 36 74`, dark(c.bark, 0.5), 1.2, 'opacity="0.6"') + ([[-14, -20], [-6, -27], [4, -27], [12, -18]] as Pt[]).map(([x, y]) => br([[42 + x * 0.25, 54 + sw], [42 + x * 0.7, 54 + sw + y * 0.55], [42 + x, 54 + sw + y]], 6.6, 1.6)).join('')
  let roots = ''
  for (const [x, y] of [[66, 158], [82, 168], [100, 172], [118, 168], [134, 158]] as Pt[]) roots += br([[100 + (x - 100) * 0.4, 122], [100 + (x - 100) * 0.8, 142], [x + sw, y]], 15, 2)
  const trunk = path('M66 98 Q66 72 100 70 Q134 72 134 98 Q132 128 100 134 Q68 128 66 98 Z', `url(#${id}g)`, OUT, 1.7) + line('M78 88 Q74 106 84 124 M90 78 Q88 104 94 130 M112 78 Q114 104 107 130 M124 90 Q126 106 117 124', dark(c.bark, 0.5), 1.6, 'opacity="0.6"')
  const r = rng(12)
  const pine = o.preset === 'pine'
  const bare = o.leaves === false || o.preset === 'dead'
  let leaf = ''
  const clump = (x: number, y: number, R: number, col: string): string => path(shaggy(x, y, R, R, pine ? 9 : 11, pine ? 0.42 : 0.2, x), col, OUT, 1.2) + path(shaggy(x - R * 0.24, y - R * 0.26, R * 0.58, R * 0.58, 9, pine ? 0.45 : 0.22, y), light(col, 0.24), 'none', 0, 'opacity="0.8"')
  const crown: number[][] = [[60, 104, 14], [140, 104, 14], [70, 118, 15], [130, 118, 15], [84, 128, 15], [117, 128, 15], [100, 131, 14], [64, 92, 12], [136, 92, 12]]
  if (bare) {
    // a dead tree: bare branches fanning back off the shoulders, a few fungus shelves
    for (const [x, y] of crown) {
      const e: Pt = [100 + (x - 100) * 1.35, 104 + (y - 104) * 1.5 + 6]
      leaf += br([[100 + (x - 100) * 0.55, 100 + (y - 100) * 0.4], [x, y], e], 8, 1.4) + br([[x, y], [x + (x < 100 ? -9 : 9), y - 5 + sw * 0.4]], 3.6, 1)
    }
    leaf += [[78, 96], [126, 108], [88, 116]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="5.4" ry="3.2" fill="${c.leaf}" stroke="${OUT}" stroke-width="0.9"/>`).join('')
  } else {
    // needles stand up in points, leaves in round clumps
    for (const [x, y, R] of crown) leaf += clump(x + sw * 0.5 * (r() - 0.5), y, R, r() > 0.5 ? c.leaf : dark(c.leaf, 0.18))
    leaf += clump(38, 86, 10, c.leaf) + clump(162, 86, 10, dark(c.leaf, 0.15))
    if (o.blossom === true || o.preset === 'blossom' || o.preset === 'holly') for (const [x, y, R] of crown) for (let i = 0; i < 5; i++) leaf += `<circle cx="${f(x + (r() - 0.5) * R * 1.7)}" cy="${f(y + (r() - 0.5) * R * 1.7)}" r="${f(1.5 + r() * 1.1)}" fill="${i % 2 ? c.bloom : light(c.bloom, 0.4)}" stroke="${dark(c.bloom, 0.5)}" stroke-width="0.4"/>`
  }
  const face = path('M82 78 Q84 60 100 56 Q116 60 118 78 Q110 88 100 88 Q90 88 82 78 Z', `url(#${id}h)`, OUT, 1.5) + both(path('M87 72 Q92 66 97 72 Q92 75 87 72 Z', '#15100c', OUT, 0.7) + `<circle cx="92" cy="71" r="2" fill="#ffd64a"/>` + line('M84 70 Q90 62 98 68', dark(c.bark, 0.45), 2.4)) + br([[88, 64], [80, 54], [76, 42]], 5, 1.4) + br([[112, 64], [121, 55], [123, 42]], 5, 1.4) + br([[80, 54], [73, 52]], 3, 1) + path('M97 58 L100 48 L103 58 Z', dark(c.bark, 0.15), OUT, 0.9)
  return { defs: radial(`${id}g`, c.bark, { lift: 0.25 }) + radial(`${id}h`, light(c.bark, 0.12), { lift: 0.25 }), body: roots + both(arm) + trunk + leaf + face, shadow: roots + both(arm) + trunk + leaf + face }
}
