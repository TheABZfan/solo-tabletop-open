import * as THREE from 'three'
import { DICE_LETTERS, MOVING, PATTERN_IDS, numeral, type DiceLook, type DiceMaterial } from '../../shared/diceLook'
import { Liquid, LIQUID_HEAD } from './diceLiquid'
import { polyhedron, type DieKind, type V3 } from '../../shared/polyhedra'

/**
 * Draws a die in any look. The shape has rounded edges but its flat sides are exactly the physics' ones. The pattern is
 * worked out in the shader from where a point is inside the die, so it runs through edges without a seam and a new colour
 * shows at once; only the numbers and borders are painted, on one sheet for the whole die.
 */

const COLS = 5
const ROWS = 4
const CELL = 256

const geoCache = new Map<DieKind, THREE.BufferGeometry>()
/** How a side's sheet cell is laid over it: the corners in the cell, 0 to 1, y down. */
const cells = new Map<DieKind, [number, number][][]>()

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a)
  return [a[0] / l, a[1] / l, a[2] / l]
}

export function dieGeometry(kind: DieKind): THREE.BufferGeometry {
  const hit = geoCache.get(kind)
  if (hit) return hit
  const p = polyhedron(kind)
  const round = kind === 'd4' ? 0.17 : kind === 'd6' ? 0.16 : 0.1
  const pos: number[] = []
  const nor: number[] = []
  const sheet: number[] = []
  const side: number[] = []
  type Pt = { v: V3; n: V3; s: [number, number]; f: [number, number] }
  const tri = (a: Pt, b: Pt, c: Pt): void => {
    const out = dot(cross(sub(b.v, a.v), sub(c.v, a.v)), add(add(a.v, b.v), c.v)) > 0
    for (const q of out ? [a, b, c] : [a, c, b]) {
      pos.push(...q.v)
      nor.push(...q.n)
      sheet.push(...q.s)
      side.push(...q.f)
    }
  }
  const layout: [number, number][][] = []
  // Each side's corners, pulled in from its edges.
  const inner = p.faces.map((face, fi) => {
    const n = p.normals[fi]
    const pts = face.map((i) => p.vertices[i])
    const c = pts.reduce<V3>((s, v) => add(s, v, 1 / pts.length), [0, 0, 0])
    // Which way is up for the number: at a corner, at the middle of a d6's edge, and at a d10's point.
    const top = kind === 'd10' ? pts[face.findIndex((i) => i < 2)] : pts[0]
    const up0 = norm(sub(kind === 'd6' ? add(pts[0], pts[1]).map((x) => x / 2) as V3 : top, c))
    const right = norm(cross(up0, n))
    const flat = pts.map((v) => [dot(sub(v, c), right), dot(sub(v, c), up0)])
    const ext = Math.max(...flat.map(([a, b]) => Math.max(Math.abs(a), Math.abs(b)))) * 1.02
    const at = (v: V3): [number, number] => [0.5 + (dot(sub(v, c), right) / ext) * 0.5, 0.5 + (dot(sub(v, c), up0) / ext) * 0.5]
    layout.push(pts.map(at).map(([x, y]) => [x, 1 - y]))
    const toSheet = ([x, y]: [number, number]): [number, number] => [((fi % COLS) + x) / COLS, 1 - (Math.floor(fi / COLS) + 1 - y) / ROWS]
    return pts.map((v, k): Pt => {
      const a = norm(sub(v, pts[(k + pts.length - 1) % pts.length]))
      const b = norm(sub(pts[(k + 1) % pts.length], v))
      const q = add(v, sub(b, a), round / Math.hypot(...cross(a, b)))
      return { v: q, n, s: toSheet(at(q)), f: at(q) }
    })
  })
  cells.set(kind, layout)
  // Rounded parts carry no paint: their place on the sheet is a cell's empty corner.
  const bare = (q: Pt): Pt => ({ ...q, s: [0.002, 0.998] })
  inner.forEach((f) => {
    for (let k = 1; k < f.length - 1; k++) tri(f[0], f[k], f[k + 1])
  })
  const point = (fi: number, vi: number): Pt => bare(inner[fi][p.faces[fi].indexOf(vi)])
  p.faces.forEach((face, fi) =>
    face.forEach((i, k) => {
      const j = face[(k + 1) % face.length]
      const g = p.faces.findIndex((h, gi) => gi > fi && h.includes(i) && h.includes(j))
      if (g < 0) return
      tri(point(fi, i), point(g, i), point(g, j))
      tri(point(fi, i), point(g, j), point(fi, j))
    })
  )
  p.vertices.forEach((v, vi) => {
    const around = p.faces.map((f, i) => (f.includes(vi) ? i : -1)).filter((i) => i >= 0)
    const axis = norm(v)
    const u = norm(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
    const w = cross(axis, u)
    const ring = around.map((fi) => point(fi, vi)).sort((a, b) => Math.atan2(dot(a.v, w), dot(a.v, u)) - Math.atan2(dot(b.v, w), dot(b.v, u)))
    for (let k = 1; k < ring.length - 1; k++) tri(ring[0], ring[k], ring[k + 1])
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setAttribute('aSheet', new THREE.Float32BufferAttribute(sheet, 2))
  geo.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 2))
  geoCache.set(kind, geo)
  return geo
}

const PIPS: Record<number, [number, number][]> = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]
}

const sheets = new Map<string, THREE.CanvasTexture>()

/** The painted sheet: red is the numbers, blue the edge round them, green the border. */
function numberSheet(kind: DieKind, variant: 'tens' | undefined, l: DiceLook): THREE.CanvasTexture {
  const noTop = !l.core && l.picture && l.pictureOn === 'top' && l.pattern !== 'picture'
  const key = [kind, variant, l.letters, l.numerals, l.border, noTop].join()
  const hit = sheets.get(key)
  if (hit) return hit
  dieGeometry(kind)
  const p = polyhedron(kind)
  const c = document.createElement('canvas')
  c.width = CELL * COLS
  c.height = CELL * ROWS
  const g = c.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, c.width, c.height)
  g.globalCompositeOperation = 'lighter'
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  g.lineJoin = 'round'
  const [, family, weight] = DICE_LETTERS[l.letters]
  const write = (s: string, x: number, y: number, px: number, turn = 0): void => {
    g.save()
    g.translate(x, y)
    g.rotate(turn)
    g.font = `${weight} ${px}px ${family}`
    const m = g.measureText(s)
    const y0 = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
    g.strokeStyle = '#00f'
    g.fillStyle = '#00f'
    g.lineWidth = px * 0.17
    g.strokeText(s, 0, y0)
    g.fillStyle = '#f00'
    g.fillText(s, 0, y0)
    if (l.letters === 'fell') {
      // A thin old face: a little heavier, so it reads from across the table.
      g.strokeStyle = '#f00'
      g.lineWidth = px * 0.035
      g.strokeText(s, 0, y0)
    }
    // A line under 6 and 9, which are each other upside down.
    if ((s === '6' || s === '9') && kind !== 'd4' && kind !== 'd6') g.fillRect(-px * 0.24, y0 + px * 0.13, px * 0.48, px * 0.08)
    g.restore()
  }
  cells.get(kind)!.forEach((corners, fi) => {
    const pts = corners.map(([x, y]): [number, number] => [x * CELL, y * CELL])
    const mid = pts.reduce(([a, b], [x, y]) => [a + x / pts.length, b + y / pts.length], [0, 0])
    g.save()
    g.translate((fi % COLS) * CELL, Math.floor(fi / COLS) * CELL)
    g.beginPath()
    g.rect(0, 0, CELL, CELL)
    g.clip()
    const inset = (k: number): [number, number][] => pts.map(([x, y]) => [mid[0] + (x - mid[0]) * k, mid[1] + (y - mid[1]) * k])
    const ring = (k: number, w: number): void => {
      g.beginPath()
      inset(k).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.closePath()
      g.strokeStyle = '#0f0'
      g.lineWidth = w
      g.stroke()
    }
    g.fillStyle = '#0f0'
    if (l.border === 'line') ring(0.8, 5)
    if (l.border === 'double') ring(0.82, 4), ring(0.74, 3)
    if (l.border === 'studs') for (const [x, y] of inset(0.74)) g.beginPath(), g.arc(x, y, 9, 0, 7), g.fill()
    if (l.border === 'corners') {
      ring(0.82, 3)
      for (const [x, y] of inset(0.76)) {
        const a = Math.atan2(mid[1] - y, mid[0] - x)
        for (const [t, len] of [[-0.5, 20], [0.5, 20]]) {
          g.save()
          g.translate(x, y)
          g.rotate(a + t)
          g.beginPath()
          g.moveTo(-6, 0)
          g.quadraticCurveTo(len * 0.5, -6, len, 0)
          g.quadraticCurveTo(len * 0.5, 6, -6, 0)
          g.fill()
          g.restore()
        }
      }
    }
    if (p.readMode === 'vertex') {
      p.faces[fi].forEach((vi, k) => {
        const [x, y] = inset(0.47)[k]
        write(numeral(p.vertexValues[vi], l.numerals), x, y, CELL * 0.2, Math.atan2(y - mid[1], x - mid[0]) + Math.PI / 2)
      })
    } else {
      const v = p.faceValues[fi]
      if (noTop && v === p.sides) {
        // their own picture stands here
      } else if (l.numerals === 'pips' && kind === 'd6') {
        for (const [dx, dy] of PIPS[v])
          for (const [col, r] of [['#00f', 24], ['#f00', 19]] as const) {
            g.fillStyle = col
            g.beginPath()
            g.arc(mid[0] + dx * 54, mid[1] + dy * 54, r, 0, 7)
            g.fill()
          }
      } else {
        const s = variant === 'tens' ? (v % 10 === 0 ? '00' : l.numerals === 'roman' ? numeral((v % 10) * 10, 'roman') : String((v % 10) * 10)) : numeral(v, l.numerals)
        const size = { d4: 0.2, d6: 0.52, d8: 0.38, d10: 0.31, d12: 0.44, d20: 0.35 }[kind]
        const wide = s.length > 4 ? 0.5 : s.length > 2 ? 0.66 : s.length > 1 ? 0.9 : 1
        write(s, mid[0], mid[1] - (kind === 'd10' ? CELL * 0.03 : 0), CELL * size * wide * (l.letters === 'fell' ? 1.18 : 1))
      }
    }
    g.restore()
  })
  const tex = new THREE.CanvasTexture(c)
  tex.anisotropy = 8
  sheets.set(key, tex)
  return tex
}

/** The typefaces may arrive after the first die was painted. */
export function forgetSheets(): void {
  sheets.forEach((t) => t.dispose())
  sheets.clear()
}

interface Finish {
  rough: number
  metal: number
  /** 1 is solid. */
  solid: number
  coat: number
  sheen?: number
  env: number
}
const FINISH: Record<DiceMaterial, Finish> = {
  plastic: { rough: 0.32, metal: 0, solid: 1, coat: 0.5, env: 0.7 },
  resin: { rough: 0.12, metal: 0, solid: 0.86, coat: 1, env: 0.9 },
  glass: { rough: 0.04, metal: 0, solid: 0.5, coat: 1, env: 1.4 },
  gem: { rough: 0.03, metal: 0.25, solid: 0.78, coat: 1, env: 1.7 },
  metal: { rough: 0.22, metal: 1, solid: 1, coat: 0, env: 1.25 },
  worn: { rough: 0.5, metal: 0.9, solid: 1, coat: 0, env: 1.1 },
  wood: { rough: 0.62, metal: 0, solid: 1, coat: 0.15, env: 0.5 },
  stone: { rough: 0.7, metal: 0, solid: 1, coat: 0.08, env: 0.5 },
  bone: { rough: 0.48, metal: 0, solid: 1, coat: 0.2, env: 0.6 },
  pearl: { rough: 0.2, metal: 0.1, solid: 1, coat: 1, sheen: 1, env: 0.95 }
}

const LIQUID_SHELL: Finish = { rough: 0.2, metal: 0, solid: 0.5, coat: 0.7, env: 0.55 }

const HEAD = /* glsl */ `
uniform sampler2D uSheet, uPic;
uniform vec3 uBody, uSecond, uAccent, uInk, uLine;
uniform float uScale, uStrength, uInkGlow, uGlow, uTime, uSolid, uOutline, uPicMode, uPearl, uWorn, uFade, uDark;
uniform int uPattern;
varying vec3 vIn; varying vec2 vSheet; varying vec2 vSide;
vec3 dWet; float dGlow; float dInk; float dRough; float dMetal;
float h1(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
vec3 h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ return vn(p)*.53+vn(p*2.1+7.)*.27+vn(p*4.3+3.)*.14+vn(p*8.7)*.06; }
vec3 cell(vec3 p){ vec3 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.;
  for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){ vec3 g=vec3(x,y,z); float d=length(g+h3(i+g)*.9-f); if(d<a){b=a;a=d;id=h1(i+g+5.);} else if(d<b)b=d; }
  return vec3(a,b-a,id); }
/* x: towards the second colour, y: towards the accent, z: light */
vec3 pat(vec3 p, vec2 s, float t){
  float n;
  if(uPattern==1){ n=p.y*1.1+fbm(p*1.6)*.7-.3; return vec3(smoothstep(-.05,.05,n),smoothstep(.42,.5,n)-smoothstep(.55,.63,n),0.); }
  if(uPattern==2){ n=1.-abs(sin(p.x*2.6+p.y*1.7+fbm(p*1.7)*8.)); float v=pow(n,5.); return vec3(v,pow(1.-abs(sin(p.z*2.+p.y+fbm(p*1.3+9.)*7.)),26.),v*.4); }
  if(uPattern==3){ vec3 q=p+vec3(fbm(p*1.2),fbm(p*1.2+4.),fbm(p*1.2+8.))*1.8; n=fbm(q*1.5); return vec3(smoothstep(.36,.62,n),smoothstep(.62,.78,fbm(q*2.1+3.))*.8,0.); }
  if(uPattern==4){ vec3 c=cell(p*5.); return vec3(step(.45,c.z)*smoothstep(.34,.28,c.x),step(.88,c.z)*smoothstep(.36,.3,c.x),0.); }
  if(uPattern==5){ vec3 c=cell(p*11.); n=fbm(p*1.6); float k=pow(max(0.,sin(c.z*40.+dot(normalize(vViewPosition),vec3(9.,7.,5.))*2.)),6.); return vec3(smoothstep(.35,.65,n),k*smoothstep(.42,.3,c.x),k*.3); }
  if(uPattern==6){ vec3 q=p+fbm(p*1.3)*1.5; n=smoothstep(.42,.75,fbm(q*1.4)); vec3 c=cell(p*7.); float st=step(.72,c.z)*smoothstep(.17,.05,c.x)*(.65+.35*sin(t*2.+c.z*90.)); return vec3(n,st,st+n*.35); }
  if(uPattern==7){ vec3 c=cell(p*1.9+fbm(p*3.)*.45); n=smoothstep(.13,.02,c.y); return vec3(n,smoothstep(.045,.0,c.y),n*(.75+.25*sin(t*1.4+p.x*2.+p.y*3.))); }
  if(uPattern==8){ vec2 q=s*4.6+vec2(.1,0.); float top=floor(q.y*2.)+2.; for(int i=0;i<4;i++){ float r=top-float(i); vec2 c=vec2(floor(q.x+mod(r,2.)*.5)+.5-mod(r,2.)*.5,r*.5); float d=length(q-c); if(d<.6){ float k=c.y+.1-q.y; return vec3(clamp(.95-k*1.7,0.,1.)*smoothstep(.6,.5,d),smoothstep(.5,.56,d)*smoothstep(.6,.57,d)*.8,0.); } } return vec3(0.); }
  if(uPattern==9){ n=sin((p.x+p.y*.8+(vn(p*2.)-.5)*.7)*7.); return vec3(smoothstep(.1,.35,n),0.,0.); }
  if(uPattern==10){ vec2 q=s*7.; vec2 r=vec2(1.,1.7320508); vec2 a=mod(q,r)-r*.5,b=mod(q-r*.5,r)-r*.5; vec2 g=dot(a,a)<dot(b,b)?a:b; g=abs(g); float d=max(g.x,dot(g,vec2(.5,.8660254))); n=smoothstep(.4,.45,d); return vec3(n,smoothstep(.36,.4,d)*(1.-n)*.6,n); }
  if(uPattern==11){ vec3 q=p*vec3(1.,.22,1.); float r=length(q.xz+vec2(.9,.5))*7.+fbm(q*2.5)*2.4; n=fract(r); float f=vn(vec3(p.x*22.,p.y*1.6,p.z*22.)); return vec3(smoothstep(.15,.95,n)*.75+f*.25,step(.985,f)*.0,0.); }
  if(uPattern==12){ vec3 q=vec3(p.x*1.9,p.y*1.15-t*.75,p.z*1.9); n=fbm(q+fbm(q*1.4)*1.1)-p.y*.2-.03; return vec3(smoothstep(.36,.54,n),smoothstep(.53,.68,n)*.85,smoothstep(.42,.7,n)*.6); }
  if(uPattern==13){ vec3 c=cell(p*2.2+fbm(p*2.)*.3),d=cell(p*5.5); n=smoothstep(.16,.0,c.y); return vec3(n*.8+smoothstep(.1,.0,d.y)*.4+fbm(p*2.)*.25,smoothstep(.05,.0,c.y),n*.5); }
  if(uPattern==14){ vec3 q=p*1.15+vec3(0.,floor(t*7.)*.37,0.); n=abs(fbm(q*1.5)-.5); float fl=.55+.45*step(.35,h1(vec3(floor(t*9.),1.,2.))); float b=smoothstep(.014,.003,n),halo=smoothstep(.075,.0,n); return vec3((halo*.6+.12)*fl,b*fl,(b+halo*.25)*fl); }
  if(uPattern==15){ n=sin((fbm(p*1.25)*9.+p.y*1.4)*5.2); return vec3(smoothstep(-.25,.35,n),smoothstep(.9,1.,n)*.5,0.); }
  if(uPattern==16){ float e=p.y+.12+(vn(vec3(p.x*3.2,1.,p.z*3.2))-.5)*2.4; n=smoothstep(.0,.06,e); return vec3(n,n*smoothstep(.2,.08,e)*.8,n*.8); }
  if(uPattern==17){ vec2 q=s-.5; float a=atan(q.y,q.x); n=smoothstep(-.12,.12,sin(a*12.)); return vec3(n*.85,smoothstep(.2,.05,length(q))*.7,n*.6); }
  if(uPattern==18){ n=sin(p.y*7.5+sin(p.x*2.6+t*.8)*1.1+sin(p.z*2.1-t*.5)); return vec3(smoothstep(-.1,.45,n),smoothstep(.9,1.,n),smoothstep(.7,1.,n)); }
  if(uPattern==19){ vec2 q=(s-.5)*mat2(.7071,-.7071,.7071,.7071)*6.; n=mod(floor(q.x)+floor(q.y),2.); vec2 e=abs(fract(q)-.5); return vec3(n,smoothstep(.45,.48,max(e.x,e.y))*.7,0.); }
  return vec3(0.);
}
#ifdef WET
${LIQUID_HEAD}#endif
`

export interface DieMaterial {
  mats: THREE.MeshPhysicalMaterial[]
  set(look: DiceLook): void
  /** The clock, and the die itself: a liquid inside follows how it moves. */
  time(seconds: number, die: THREE.Object3D): void
  fade(a: number): void
  dispose(): void
}

const loader = new THREE.TextureLoader()
const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1)
blank.needsUpdate = true
const pictures = new Map<string, { t: THREE.Texture; ready: Promise<void> }>()
function pictureOf(url: string): THREE.Texture {
  const had = pictures.get(url)
  let t = had?.t
  if (!t) {
    // Painting makes a new picture with every stroke: let the oldest go.
    const [oldest] = pictures.size > 40 ? pictures : []
    if (oldest) {
      oldest[1].t.dispose()
      pictures.delete(oldest[0])
    }
    let done = (): void => undefined
    const ready = new Promise<void>((res) => (done = res))
    t = loader.load(url, () => done(), undefined, () => done())
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = 8
    pictures.set(url, { t, ready })
  }
  return t
}

/** Once a look's own picture can be drawn (at once when it has none). */
export async function pictureReady(l: DiceLook): Promise<void> {
  if (!l.picture) return
  pictureOf(l.picture)
  await pictures.get(l.picture)?.ready
}

/** One die's material. A see-through die has two: its far sides, then its near ones. */
export function dieMaterial(kind: DieKind, variant: 'tens' | undefined, first: DiceLook): DieMaterial {
  const u = {
    uSheet: { value: blank as THREE.Texture }, uPic: { value: blank as THREE.Texture },
    uBody: { value: new THREE.Color() }, uSecond: { value: new THREE.Color() }, uAccent: { value: new THREE.Color() }, uInk: { value: new THREE.Color() }, uLine: { value: new THREE.Color() },
    uScale: { value: 1 }, uStrength: { value: 1 }, uInkGlow: { value: 0 }, uGlow: { value: 0 }, uTime: { value: 0 }, uSolid: { value: 1 }, uOutline: { value: 0 },
    uPicMode: { value: 0 }, uPearl: { value: 0 }, uWorn: { value: 0 }, uFade: { value: 1 }, uPattern: { value: 0 }
  }
  const shape = polyhedron(kind)
  const liquid = new Liquid(Math.min(...shape.normals.map((n, i) => dot(n, shape.vertices[shape.faces[i][0]]) / Math.hypot(...n))))
  let moves = true
  const make = (back: boolean): THREE.MeshPhysicalMaterial => {
    const m = new THREE.MeshPhysicalMaterial({ side: back ? THREE.BackSide : THREE.FrontSide, transparent: true, clearcoatRoughness: 0.12 })
    m.depthWrite = !back
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u, liquid.u, { uDark: { value: back ? 0.55 : 1 } })
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aSheet; attribute vec2 aSide; varying vec3 vIn; varying vec2 vSheet; varying vec2 vSide; varying vec3 vWorld;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvIn=position/1.9; vWorld=(modelMatrix*vec4(position,1.)).xyz; vSheet=aSheet; vSide=aSide;')
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', `${HEAD}\nvoid main() {`)
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          vec4 sh=texture2D(uSheet,vSheet);
          vec3 k=pat(vIn*uScale,(vSide-.5)*uScale+.5,uTime)*vec3(uStrength);
          vec3 col=mix(mix(uBody,uSecond,clamp(k.x,0.,1.)),uAccent,clamp(k.y,0.,1.));
          float solid=mix(uSolid,1.,max(clamp(k.x*.45+k.y,0.,1.)*.6,0.));
          if(uPicMode>.5){ vec2 q=uPicMode<1.5?vSide*uScale*2.:(vSide-.5)*uScale*1.35+.5; vec4 pic=texture2D(uPic,q); float on=pic.a*uStrength;
            if(uPicMode>1.5) on*=step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);
            if(uPicMode>2.5) on*=step(abs(floor(vSheet.x*5.)+floor((1.-vSheet.y)*4.)*5.-uTopFace),.5);
            on*=step(.003,vSheet.x); col=mix(col,pic.rgb,on); solid=mix(solid,1.,on); }
          if(uWorn>0.){ float w=fbm(vIn*4.); col*=.72+w*.55; }
          if(uPearl>0.){ float f=dot(normalize(vViewPosition),normalize(vNormal)); col=mix(col,col*(.75+.5*cos(6.283*(f*1.4+vIn.y*.4+vec3(0.,.33,.67)))),.45*uPearl); }
          dWet=vec3(0.);
          #ifdef WET
          vec4 wet=vec4(0.);
          { col=uBody; solid=uShell; k=vec3(0.);
            if(uDark>.9){ vec3 sight=normalize(vWorld-cameraPosition), out1=inverseTransformDirection(normalize(vNormal),viewMatrix);
              wet=liquidIn((vWorld-uMid)/uCore,refract(sight,out1,.8));
              /* The liquid is dimmer (or lighter) round the numbers, so that they read from across the table. */
              wet.rgb=mix(wet.rgb,uLine*wet.a,smoothstep(.02,.4,texture2D(uSheet,vSheet,2.5).b)*.7*uOutline); solid=mix(solid,1.,wet.a); col*=1.-wet.a; } }
          #endif
          col=mix(col,uAccent,sh.g);
          dInk=sh.r; float edge=sh.b*(1.-sh.r)*uOutline;
          #ifdef WET
          edge=min(1.,edge*2.2);
          #endif
          col=mix(mix(col,uLine,edge),uInk,dInk);
          diffuseColor.rgb=col*uDark;
          float paint=max(max(dInk,edge),sh.g); float cover=mix(solid,1.,paint); diffuseColor.a=cover*uFade;
          
          #ifdef WET
          dWet=wet.rgb*(1.-paint)/max(cover,.05);
          #endif

          dGlow=clamp(k.z,0.,1.5)*(1.-max(dInk,edge));
          dRough=k.x; dMetal=max(dInk,edge);`
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.55,dMetal*.8); if(uPattern==15) roughnessFactor+=dRough*.22; if(uWorn>0.) roughnessFactor+=(fbm(vIn*6.)-.5)*.5; roughnessFactor=clamp(roughnessFactor,.03,1.);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-dMetal*.85; if(uPattern==5) metalnessFactor=max(metalnessFactor,.35);')
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `#include <normal_fragment_maps>
          { vec2 ax=dFdx(vSheet),ay=dFdy(vSheet); float ok=step(max(length(ax),length(ay)),.02);
            float h0=max(sh.r,sh.g*.6),hx=texture2D(uSheet,vSheet+ax).r,hy=texture2D(uSheet,vSheet+ay).r; hx=max(hx,texture2D(uSheet,vSheet+ax).g*.6); hy=max(hy,texture2D(uSheet,vSheet+ay).g*.6);
            vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal),r2=cross(normal,sx); float det=dot(sx,r1);
            vec3 gr=sign(det)*((h0-hx)*r1+(h0-hy)*r2)*.045*ok; normal=normalize(abs(det)*normal-gr); }`
        )
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=mix(uSecond,uAccent,clamp(k.y+.15,0.,1.))*dGlow*uGlow*1.5+uInk*dInk*uInkGlow*1.3+dWet;')
        .replace('uniform int uPattern;', 'uniform int uPattern; uniform float uTopFace;')
      s.uniforms.uTopFace = { value: polyhedron(kind).faceValues.indexOf(polyhedron(kind).sides) }
    }
    m.customProgramCacheKey = () => 'die'
    return m
  }
  const mats = [make(true), make(false)]
  const set = (l: DiceLook): void => {
    const f = l.core ? LIQUID_SHELL : FINISH[l.material]
    liquid.set(l)
    u.uSheet.value = numberSheet(kind, variant, l)
    u.uBody.value.set(l.body)
    u.uSecond.value.set(l.second)
    u.uAccent.value.set(l.accent)
    u.uInk.value.set(l.ink)
    u.uLine.value.set(l.outline || '#000')
    u.uOutline.value = l.outline ? 1 : 0
    u.uScale.value = l.scale
    u.uStrength.value = l.strength
    u.uInkGlow.value = l.inkGlow
    u.uGlow.value = l.glow
    u.uSolid.value = f.solid
    u.uPattern.value = PATTERN_IDS.indexOf(l.pattern)
    u.uPearl.value = f.sheen ?? 0
    u.uWorn.value = !l.core && l.material === 'worn' ? 1 : 0
    const pic = !l.core && l.picture && (l.pattern === 'picture' || l.pictureOn === 'top')
    u.uPic.value = pic ? pictureOf(l.picture!) : blank
    u.uPicMode.value = !pic ? 0 : l.pattern === 'picture' ? (l.pictureOn === 'sides' ? 2 : 1) : 3
    moves = l.moves && MOVING.includes(l.pattern)
    mats[0].visible = f.solid < 1
    for (const m of mats) {
      if (!!m.defines?.WET !== !!l.core) {
        const { WET: _, ...rest } = m.defines ?? {}
        m.defines = l.core ? { ...rest, WET: 1 } : rest
        m.needsUpdate = true
      }
      m.roughness = f.rough
      m.metalness = f.metal
      m.clearcoat = f.coat
      m.envMapIntensity = f.env
    }
  }
  set(first)
  return {
    mats,
    set,
    time: (t, die) => {
      u.uTime.value = moves ? t : 0.7
      liquid.step(die, t)
    },
    fade: (a) => void (u.uFade.value = a),
    dispose: () => mats.forEach((m) => m.dispose())
  }
}

export interface Die3D {
  kind: DieKind
  variant?: 'tens'
  group: THREE.Group
  look: DieMaterial
}

export function makeDie(kind: DieKind, variant: 'tens' | undefined, l: DiceLook): Die3D {
  const look = dieMaterial(kind, variant, l)
  const group = new THREE.Group()
  look.mats.forEach((m, i) => {
    const mesh = new THREE.Mesh(dieGeometry(kind), m)
    mesh.renderOrder = i
    mesh.castShadow = i === 1
    group.add(mesh)
  })
  return { kind, variant, group, look }
}
