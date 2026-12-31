import * as THREE from 'three'
import { ageOf, bookLeaves, bookThickness, type Book, type BookLeaf, type Piece } from '../../shared/book'
import { CH, coverColor, coverHtml, CW, liningHtml, looseHtml, METALS, PH, PW, TONES } from '../../shared/bookHtml'
import { isPiece, leafSide, picture } from './bookPicture'

/** The book itself: boards, spine, two stacks of paper, and leaves that bend as they turn. 100 page pixels are one unit. */
const [W, H, BW, BH] = [PW / 100, PH / 100, CW / 100, CH / 100]
const [NS, NY] = [36, 14]
const BOARD = 0.1
const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x))
const mix = (a: number, b: number, t: number): number => a + (b - a) * t
const ease = (t: number): number => t * t * (3 - 2 * t)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
export type BookSound = 'turn' | 'riffle' | 'open' | 'close' | 'clasp'

interface Leaf extends BookLeaf { p: number; v: number; to: number; held: boolean; wait: number; corner: number; quick: boolean }
class LeafMesh {
  geo = [new THREE.BufferGeometry(), new THREE.BufferGeometry()]
  pos = new THREE.BufferAttribute(new Float32Array((NS + 1) * (NY + 1) * 3), 3)
  mats: THREE.MeshStandardMaterial[]
  group = new THREE.Group()
  constructor() {
    const idx: number[] = []
    for (let j = 0; j < NY; j++) for (let i = 0; i < NS; i++) {
      const a = j * (NS + 1) + i
      idx.push(a, a + 1, a + NS + 1, a + 1, a + NS + 2, a + NS + 1)
    }
    this.mats = [THREE.FrontSide, THREE.BackSide].map((side) => new THREE.MeshStandardMaterial({ side, roughness: 0.94, alphaTest: 0.5 }))
    this.geo.forEach((g, k) => {
      const uv = new Float32Array((NS + 1) * (NY + 1) * 2)
      for (let j = 0; j <= NY; j++) for (let i = 0; i <= NS; i++) uv.set([k ? 1 - i / NS : i / NS, j / NY], (j * (NS + 1) + i) * 2)
      g.setAttribute('position', this.pos)
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
      g.setIndex(idx)
      const m = new THREE.Mesh(g, this.mats[k])
      m.castShadow = m.receiveShadow = true
      m.frustumCulled = false
      this.group.add(m)
    })
  }
  wear(front: THREE.Texture | null, back: THREE.Texture | null, blank: string): void {
    ;[front, back].forEach((t, k) => {
      const m = this.mats[k]
      if (m.map !== t) { m.map = t; m.needsUpdate = true }
      m.color.set(t ? '#ffffff' : blank)
    })
  }
  done(): void {
    this.pos.needsUpdate = true
    this.geo[0].computeVertexNormals()
    this.geo[1].setAttribute('normal', this.geo[0].getAttribute('normal'))
  }
}

export interface Told {
  state: 'closed' | 'open' | 'back'
  /** The written pages in sight (places in the book), and what is printed on them. */
  pages: number[]
  note: string
  looseOut: boolean
}

export class BookScene {
  r: THREE.WebGLRenderer
  scene = new THREE.Scene()
  cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100)
  root = new THREE.Group()
  book!: Book
  name = ''
  private thick = 0.3
  /** Where it opens: leaves on the left. */
  private start = 0
  leaves: Leaf[] = []
  tex = new Map<string, THREE.Texture | 'busy'>()
  was = new Map<string, THREE.Texture>()
  gen = 0
  meshes: LeafMesh[] = []
  /** 0 closed, 1 open, 2 closed on its back. */
  open = 0
  openTo = 0
  boards: THREE.Group[] = []
  boardMats: THREE.MeshStandardMaterial[][] = []
  spine!: THREE.Mesh
  blocks: THREE.Mesh[] = []
  edge!: THREE.MeshStandardMaterial
  ribbon!: THREE.Mesh
  metal = new THREE.MeshStandardMaterial({ metalness: 0.9, roughness: 0.66 })
  clasp = new THREE.Group()
  light = new THREE.SpotLight('#fff8ee', 2.25, 60, 0.75, 0.75, 0)
  /** Asked to come closer; a narrow window always is. */
  closer = false
  private narrow = false
  get near(): boolean {
    return this.closer || this.narrow
  }
  side = 1
  pan = [0, 0]
  look = { x: 0, y: 0, z: 0, d: 24, tilt: 0.55 }
  letter!: THREE.Mesh
  letterP = 0
  letterTo = 0
  hot = -1
  drag: { leaf: number; x0: number; moved: boolean; side: number } | null = null
  wake = 0
  /** The pointer, from -1 to 1: the light leans after it, so that gilt glints. */
  private lean = 0
  private leanTo = 0
  private frame = 0
  private gone = false
  private seen: ResizeObserver
  /** Something new to draw, though nothing moves. */
  private fresh = true
  onTell: (t: Told) => void = () => {}
  onSound: (s: BookSound) => void = () => {}
  private last = 0

  constructor(public el: HTMLElement) {
    this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    this.r.setPixelRatio(Math.min(2, devicePixelRatio))
    this.r.shadowMap.enabled = true
    this.r.shadowMap.type = THREE.PCFShadowMap
    this.r.toneMapping = THREE.NoToneMapping
    el.append(this.r.domElement)
    this.scene.environment = this.room()
    this.scene.environmentIntensity = 0.55
    this.light.position.set(-7, 7.5, 13)
    this.light.castShadow = true
    this.light.shadow.mapSize.set(2048, 2048)
    this.light.shadow.radius = 5
    this.light.shadow.bias = -0.0015
    this.light.shadow.normalBias = 0.05
    Object.assign(this.light.shadow.camera, { near: 5, far: 34 })
    this.scene.add(this.light, this.light.target, new THREE.HemisphereLight('#fff6ea', '#5a4636', 1.25), this.root)
    // Nothing under the book but its shadow.
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.36 }))
    ground.receiveShadow = true
    this.scene.add(ground)
    for (let i = 0; i < 2; i++) {
      const g = new THREE.BufferGeometry()
      const m = new THREE.Mesh(g)
      m.receiveShadow = m.castShadow = true
      m.frustumCulled = false
      this.blocks.push(m)
      this.root.add(m)
    }
    for (let i = 0; i < 9; i++) {
      const m = new LeafMesh()
      this.meshes.push(m)
      this.root.add(m.group)
    }
    this.root.add(this.clasp)
    this.letter = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 5.04, 10, 10), new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide }))
    this.letter.castShadow = this.letter.receiveShadow = true
    this.root.add(this.letter)
    this.seen = new ResizeObserver(() => this.size())
    this.seen.observe(el)
    this.size()
    this.mouse()
  }

  /** Draw again, and go on for as long as something moves. */
  poke(): void {
    this.fresh = true
    if (this.frame || this.gone) return
    this.last = performance.now()
    const loop = (t: number): void => {
      this.frame = 0
      const moving = this.step(Math.min(0.04, Math.max(0.001, (t - this.last) / 1000)))
      this.last = t
      this.fresh = false
      this.r.render(this.scene, this.cam)
      if ((moving || this.fresh) && !this.gone) this.frame = requestAnimationFrame(loop)
    }
    this.frame = requestAnimationFrame(loop)
  }

  dispose(): void {
    this.gone = true
    this.gen++
    cancelAnimationFrame(this.frame)
    this.seen.disconnect()
    for (const m of [this.tex, this.was]) for (const t of m.values()) if (t !== 'busy') t.dispose()
    this.free(this.scene)
    this.scene.environment?.dispose()
    this.r.dispose()
    this.r.forceContextLoss()
    this.r.domElement.remove()
  }
  private free(o: THREE.Object3D): void {
    o.traverse((m) => {
      if (!(m instanceof THREE.Mesh)) return
      m.geometry.dispose()
      for (const q of [m.material].flat() as THREE.MeshStandardMaterial[]) {
        for (const t of [q.map, q.bumpMap, q.metalnessMap]) t?.dispose()
        if (q !== this.metal) q.dispose()
      }
    })
  }

  /** A dim room with one warm window of light, for the gilt to shine in. */
  private room(): THREE.Texture {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 128
    const g = c.getContext('2d')!
    g.fillStyle = '#54402e'
    g.fillRect(0, 0, 256, 128)
    for (const [x, y, s, col] of [[60, 34, 46, '#ffe2b0'], [190, 26, 34, '#d6a468'], [128, 8, 60, '#b08a60']] as [number, number, number, string][]) {
      const q = g.createRadialGradient(x, y, 2, x, y, s)
      q.addColorStop(0, col)
      q.addColorStop(1, 'rgba(84,64,46,0)')
      g.fillStyle = q
      g.fillRect(0, 0, 256, 128)
    }
    const t = new THREE.CanvasTexture(c)
    t.mapping = THREE.EquirectangularReflectionMapping
    t.colorSpace = THREE.SRGBColorSpace
    const p = new THREE.PMREMGenerator(this.r)
    const out = p.fromEquirectangular(t).texture
    t.dispose()
    p.dispose()
    return out
  }

  private texture(c: HTMLCanvasElement, data = false): THREE.Texture {
    const t = new THREE.CanvasTexture(c)
    if (!data) t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = this.r.capabilities.getMaxAnisotropy()
    return t
  }

  size(): void {
    const { clientWidth: w, clientHeight: h } = this.el
    if (!w || !h) return
    this.r.setSize(w, h)
    this.cam.aspect = w / h
    this.cam.updateProjectionMatrix()
    const was = this.narrow
    this.narrow = w < 700
    if (was !== this.narrow && this.book) this.tell()
    this.poke()
  }

  // ---- what it is made of

  /** at: the page it opens at (its place in the book). keep: pages were added to the book in their hands. */
  setBook(b: Book, name: string, pieces: Piece[], at = 0, keep = false): void {
    const here = this.inSight()[0] ?? at
    const [spread, side] = [this.leaves.length, this.side]
    this.gen++
    // While the new pages are drawn, the ones there were stay in sight, unless leaves came between.
    for (const [k, t] of this.was) if (t !== undefined) { t.dispose(); this.was.delete(k) }
    this.book = b
    this.name = name
    this.leaves = bookLeaves(b, pieces).map((l) => ({ ...l, p: 0, v: 0, to: 0, held: false, wait: 0, corner: -1, quick: false }))
    for (const [k, t] of this.tex) if (t !== 'busy') { if (keep && spread === this.leaves.length) this.was.set(k, t); else t.dispose() }
    this.tex.clear()
    this.drag = null
    this.thick = bookThickness(b, this.leaves.length)
    const p = this.placeOf(at)
    this.start = p.lie
    this.side = p.side
    if (keep && this.openTo) {
      const lie = this.openTo === 2 ? this.leaves.length : this.placeOf(here).lie
      this.leaves.forEach((l, i) => (l.p = l.to = i < lie ? 1 : 0))
      this.side = side
    } else {
      this.open = this.openTo = 0
      this.letterP = this.letterTo = 0
    }
    this.dress()
    this.fetch()
    this.tell()
  }

  /** How many leaves lie on the left when this page is in sight, and on which side it is. */
  private placeOf(page: number): { lie: number; side: number } {
    const on = (s: BookLeaf['front']): boolean => isPiece(s) && s.page === page
    const i = this.leaves.findIndex((l) => on(l.front) || on(l.back))
    return i < 0 ? { lie: 0, side: 1 } : on(this.leaves[i].front) ? { lie: i, side: 1 } : { lie: i + 1, side: -1 }
  }
  private sight(): BookLeaf['front'][] {
    const at = this.count()
    const [left, right] = [this.leaves[at - 1]?.back, this.leaves[at]?.front]
    return (this.near ? [this.side < 0 ? left : right] : [left, right]).filter((s) => s !== undefined)
  }
  inSight(): number[] {
    return this.openTo === 1 ? [...new Set(this.sight().filter(isPiece).map((s) => s.page))] : []
  }

  private dress(): void {
    const b = this.book
    const gen = this.gen
    const still = (): boolean => gen === this.gen
    for (const g of [...this.boards, this.spine].filter(Boolean)) { this.root.remove(g); this.free(g) }
    this.free(this.clasp)
    this.boards = []
    const shape = (r: number): THREE.Shape => {
      const s = new THREE.Shape()
      s.moveTo(0, -BH / 2).lineTo(BW - r, -BH / 2).quadraticCurveTo(BW, -BH / 2, BW, -BH / 2 + r).lineTo(BW, BH / 2 - r).quadraticCurveTo(BW, BH / 2, BW - r, BH / 2).lineTo(0, BH / 2).closePath()
      return s
    }
    const col = coverColor(b)
    const metal = b.cover.metal ?? 'gold'
    const age = ageOf(b)
    this.metal.color.set(METALS[metal] || '#4a4038')
    for (const which of ['front', 'back'] as const) {
      const g = new THREE.Group()
      const out = new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 })
      const inn = new THREE.MeshStandardMaterial({ color: '#8a6a44', roughness: 0.92 })
      const rim = new THREE.MeshStandardMaterial({ color: col, roughness: 0.75 })
      const ex = new THREE.Mesh(new THREE.ExtrudeGeometry(shape(0.13), { depth: 0.002, bevelSize: 0.035, bevelThickness: BOARD / 2 - 0.001, bevelSegments: 5 }), rim)
      ex.position.z = BOARD / 2 - 0.001
      // Without its edge at the hinge: seen end-on under the pages, a thin wall like that shows through them.
      const eg = ex.geometry
      const at = eg.getAttribute('position')
      const kept: number[] = []
      for (let i = 0; i < at.count; i += 3) if ([0, 1, 2].some((q) => at.getX(i + q) > 0.001)) kept.push(i, i + 1, i + 2)
      eg.setIndex(kept)
      eg.clearGroups()
      const face = (z: number, m: THREE.Material, flip: boolean): THREE.Mesh => {
        const geo = new THREE.ShapeGeometry(shape(0.13), 8)
        const [p, uv] = [geo.getAttribute('position'), geo.getAttribute('uv')]
        for (let i = 0; i < p.count; i++) uv.setXY(i, flip ? 1 - p.getX(i) / BW : p.getX(i) / BW, p.getY(i) / BH + 0.5)
        m.side = z > 0.05 ? THREE.FrontSide : THREE.BackSide
        const q = new THREE.Mesh(geo, m)
        q.position.z = z
        q.receiveShadow = true
        return q
      }
      ex.castShadow = ex.receiveShadow = true
      // Local x runs out from the hinge, z out of the inside; the back board is the front one in a mirror.
      g.add(ex, face(BOARD + 0.004, out, false), face(-0.004, inn, true))
      if (b.cover.corners && metal !== 'none') {
        for (const s of [-1, 1]) {
          const t = new THREE.Shape()
          t.moveTo(0, 0).lineTo(-0.95, 0).quadraticCurveTo(-0.62, 0.18 * -s, -0.55, 0.42 * -s).quadraticCurveTo(-0.42, 0.58 * -s, -0.18, 0.62 * -s).quadraticCurveTo(-0.04, 0.7 * -s, 0, 0.95 * -s).closePath()
          const m = new THREE.Mesh(new THREE.ExtrudeGeometry(t, { depth: BOARD + 0.03, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 }), this.metal)
          m.position.set(BW + 0.02, s * (BH / 2 + 0.02), -0.012)
          m.castShadow = true
          const stud = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), this.metal)
          stud.position.set(BW - 0.24, s * (BH / 2 - 0.24), BOARD + 0.03)
          g.add(m, stud)
        }
      }
      this.boards.push(g)
      this.root.add(g)
      const put = (m: THREE.MeshStandardMaterial, layers: Partial<Record<'map' | 'shine' | 'bumpMap', Promise<HTMLCanvasElement | null>>>): void => {
        for (const [k, p] of Object.entries(layers))
          void p.then((c) => {
            if (gen !== this.gen || !c) return
            const t = this.texture(c, k !== 'map')
            if (k === 'shine') { m.metalnessMap = m.roughnessMap = t; m.metalness = m.roughness = 1 } else m[k as 'map'] = t
            if (k === 'map') m.color.set('#ffffff')
            if (k === 'bumpMap') m.bumpScale = 1
            m.needsUpdate = true
            this.poke()
          })
      }
      put(out, { map: picture(coverHtml(b, this.name, which, 'color'), CW, CH, 2, still), shine: picture(coverHtml(b, this.name, which, 'shine'), CW, CH, 1.4, still), bumpMap: picture(coverHtml(b, this.name, which, 'relief'), CW, CH, 1.4, still) })
      put(inn, { map: picture(liningHtml(b, which === 'front'), CW, CH, 1.5, still) })
    }
    const sm = new THREE.MeshStandardMaterial({ color: col, roughness: 0.75, side: THREE.BackSide })
    this.spine = new THREE.Mesh(new THREE.BufferGeometry(), sm)
    const inside = new THREE.Mesh(this.spine.geometry, new THREE.MeshStandardMaterial({ color: b.lining === 'black' ? '#1d1a1e' : '#a98d5e', roughness: 0.95, side: THREE.FrontSide }))
    inside.frustumCulled = false
    inside.receiveShadow = true
    this.spine.add(inside)
    this.spine.castShadow = this.spine.receiveShadow = true
    this.spine.frustumCulled = false
    this.root.add(this.spine)
    void picture(coverHtml(b, this.name, 'spine', 'color'), 120, CH, 2, still).then((c) => {
      if (gen !== this.gen || !c) return
      sm.map = this.texture(c)
      sm.color.set('#ffffff')
      sm.needsUpdate = true
      this.poke()
    })
    // The edges of the pages: hundreds of thin lines.
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 128
    const g = c.getContext('2d')!
    g.fillStyle = b.gilt_edges ? '#c99a43' : TONES[age]
    g.fillRect(0, 0, 256, 128)
    for (let y = 0; y < 128; y += 2) {
      g.fillStyle = `rgba(60,34,10,${0.1 + Math.random() * 0.34})`
      g.fillRect(0, y + Math.random(), 256, 0.7 + Math.random() * 0.6)
    }
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(70,40,14,${Math.random() * 0.12})`; g.fillRect(Math.random() * 256, 0, 2 + Math.random() * 12, 128) }
    const t = this.texture(c)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    this.edge = new THREE.MeshStandardMaterial({ map: t, roughness: b.gilt_edges ? 0.45 : 0.95, metalness: b.gilt_edges ? 0.55 : 0, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.32 })
    const sheet = new THREE.MeshStandardMaterial({ color: TONES[age], roughness: 0.95, side: THREE.DoubleSide })
    for (const m of this.blocks) { for (const q of [m.material].flat()) q.dispose(); m.material = [this.edge, sheet] }
    this.clasp.clear()
    if (b.cover.clasp) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.62, 0.06), new THREE.MeshStandardMaterial({ color: '#1c181d', roughness: 0.7 }))
      strap.position.x = -0.3
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.1, 6).rotateX(Math.PI / 2), this.metal)
      plate.position.set(-0.55, 0, 0.05)
      const down = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 1), this.metal)
      down.name = 'down'
      down.position.x = 0.06
      const key = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 12).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#0a0808' }))
      key.position.set(-0.55, 0, 0.105)
      this.clasp.add(strap, plate, down, key)
      for (const m of this.clasp.children) m.castShadow = true
    }
    if (b.loose) void picture(looseHtml(b), PW, PH, 1.8, still).then((c2) => {
      if (gen !== this.gen || !c2) return
      const m = this.letter.material as THREE.MeshStandardMaterial
      m.map?.dispose()
      m.map = m.emissiveMap = this.texture(c2)
      m.emissive.set('#ffffff')
      m.needsUpdate = true
      this.poke()
    })
  }

  /** The pictures of the pages near the open one, the open ones first. */
  private fetch(): void {
    const at = this.count()
    const want: string[] = []
    for (const d of [0, -1, 1, 2, -2, 3, 4, 5, 6, 7]) {
      const l = this.leaves[at + d]
      if (l) want.push(...(d < 0 ? [`b${at + d}`, `f${at + d}`] : [`f${at + d}`, `b${at + d}`]))
    }
    const gen = this.gen
    for (const k of want) {
      if (this.tex.has(k)) continue
      this.tex.set(k, 'busy')
      const i = Number(k.slice(1))
      const l = this.leaves[i]
      const front = k[0] === 'f'
      void picture(leafSide(this.book, this.leaves, i, front), PW, PH, l.filler ? 1 : Math.min(2.6, 1.7 * Math.min(2, devicePixelRatio) + 0.3), () => gen === this.gen && Math.abs(i - this.count()) < 14).then((c) => {
        if (gen !== this.gen) return
        // They leafed on before its turn came: it is asked for again when they are back.
        if (!c) return void this.tex.delete(k)
        this.tex.set(k, this.texture(c))
        this.was.get(k)?.dispose()
        this.was.delete(k)
        this.poke()
      })
    }
    // Far behind or ahead: a thick book would fill the graphics memory.
    for (const [k, t] of this.tex) if (t !== 'busy' && Math.abs(Number(k.slice(1)) - at) > 24) { t.dispose(); this.tex.delete(k) }
  }
  private pic(k: string): THREE.Texture | null {
    const t = this.tex.get(k)
    return t && t !== 'busy' ? t : (this.was.get(k) ?? null)
  }
  ready(): boolean {
    return !!this.pic('f0') && this.boards.every((b) => !!((b.children[1] as THREE.Mesh).material as THREE.MeshStandardMaterial).map)
  }

  // ---- what the reader does

  /** How many leaves lie (or will lie) on the left. */
  count(): number {
    return this.leaves.filter((l) => l.to === 1).length
  }
  /** Fillers can't be stopped at. */
  next(corner = -1): void {
    if (this.letterTo) return void (this.letterTo = 0)
    if (this.openTo === 0) return this.setOpen(1)
    if (this.openTo === 2) return
    if (this.near && this.side < 0 && this.count() < this.leaves.length) return void ((this.side = 1), this.tell())
    let i = this.count()
    if (i >= this.leaves.length) return this.setOpen(2)
    const from = i
    if (this.leaves[i].filler) while (this.leaves[i]?.filler) i++
    else i++
    // One page at a time: an empty back of a page is passed over.
    this.side = isPiece(this.leaves[i - 1].back) || !isPiece(this.leaves[i]?.front ?? 'blank') ? -1 : 1
    this.turnTo(i, corner, from)
  }
  prev(corner = -1): void {
    if (this.letterTo) return void (this.letterTo = 0)
    if (this.openTo === 2) return this.setOpen(1)
    if (this.openTo === 0) return
    if (this.near && this.side > 0 && isPiece(this.leaves[this.count() - 1]?.back ?? 'blank')) return void ((this.side = -1), this.tell())
    let i = this.count()
    if (!i) return this.setOpen(0)
    if (this.leaves[i - 1].filler) while (this.leaves[i - 1]?.filler) i--
    else i--
    this.side = 1
    this.turnTo(i, corner, this.count())
  }
  /** Turn so that this many leaves lie on the left; more than one goes by like a riffle. */
  turnTo(n: number, corner = -1, from = this.count()): void {
    if (this.openTo !== 1) this.setOpen(1)
    const many = Math.abs(n - from)
    const quick = many > 1
    let k = 0
    let heard = 0
    // However many pages: the last one falls within a second and a half.
    const apart = Math.min(0.085, 1.4 / many)
    const go = (l: Leaf, to: number): void => {
      l.to = to
      l.quick = quick
      l.corner = corner
      l.wait = quick ? k * apart : 0
      if (!k || k * apart - heard >= 0.16) { heard = k * apart; setTimeout(() => !this.gone && this.onSound(quick ? 'riffle' : 'turn'), heard * 1000) }
      k++
    }
    if (n > from) for (let i = from; i < n; i++) go(this.leaves[i], 1)
    else for (let i = from - 1; i >= n; i--) go(this.leaves[i], 0)
    this.letterTo = 0
    this.fetch()
    this.tell()
  }
  setOpen(o: number): void {
    if (o === this.openTo) return
    const lie = o === 2 ? this.leaves.length : 0
    if (o !== 1 && this.count() !== lie) this.turnTo(lie)
    const was = this.openTo
    if (o !== 1) this.letterTo = 0
    if (this.openTo === 0) { this.onSound(this.book.cover.clasp ? 'clasp' : 'open') }
    else if (o !== 1) setTimeout(() => this.onSound('close'), calm ? 0 : 640)
    else this.onSound('open')
    this.openTo = o
    if (o === 1 && was) this.side = -1
    // It opens where they left off.
    if (o === 1 && !was && this.start) this.turnTo(this.start)
    this.start = 0
    this.tell()
  }
  /** Turn to a page (its place in the book). */
  page(i: number): void {
    const { lie, side } = this.placeOf(i)
    this.start = lie
    this.side = side
    if (this.openTo !== 1) this.setOpen(1)
    if (this.count() !== lie) this.turnTo(lie)
    this.tell()
  }
  tell(): void {
    this.poke()
    const pages = this.inSight()
    const names = pages.flatMap((i) => this.book.pages[i].number ?? [])
    this.onTell({ pages, state: this.openTo === 0 ? 'closed' : this.openTo === 2 ? 'back' : 'open', note: names.length ? `${names.length > 1 ? 'Pages' : 'Page'} ${names.join(' and ')}` : '', looseOut: this.letterTo === 1 })
  }
  /** The loose paper: on which side of the open pages it lies, or 0. */
  private looseSide(): number {
    const { loose, pages } = this.book
    if (!loose) return 0
    const { lie, side } = this.placeOf(Math.max(0, loose.page ? pages.findIndex((p) => p.number === loose.page) : 0))
    return this.count() === lie ? side : 0
  }
  private letterHere(): boolean {
    return this.openTo === 1 && this.looseSide() !== 0
  }

  private spot(e: PointerEvent | MouseEvent, z = 0.4): THREE.Vector3 {
    const b = this.r.domElement.getBoundingClientRect()
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), this.cam)
    const p = new THREE.Vector3()
    ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -z), p)
    return p.sub(new THREE.Vector3(this.root.position.x, 0, 0))
  }
  private hits(e: PointerEvent, o: THREE.Object3D): boolean {
    const b = this.r.domElement.getBoundingClientRect()
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), this.cam)
    return ray.intersectObject(o, true).length > 0
  }
  private mouse(): void {
    const c = this.r.domElement
    c.style.touchAction = 'none'
    c.addEventListener('pointerdown', (e) => {
      if (this.letterTo) { this.letterTo = 0; return this.tell() }
      if (this.letterHere() && this.letter.visible && this.hits(e, this.letter)) { this.letterTo = 1; this.onSound('riffle'); return this.tell() }
      const p = this.spot(e)
      if (Math.abs(p.y) > BH / 2 + 0.3 || Math.abs(p.x) > W + 0.6) return
      if (this.openTo !== 1) return this.openTo ? this.prev() : this.next()
      if (this.open < 0.98) return
      const at = this.count()
      const i = p.x > 0 ? at : at - 1
      const l = this.leaves[i]
      const jump = !l || l.filler
      if (jump || this.near) return p.x > 0 ? this.go(1, p.y) : this.go(-1, p.y)
      if (this.leaves.some((x) => x !== l && Math.abs(x.p - x.to) > 0.05)) return p.x > 0 ? this.next(Math.sign(p.y)) : this.prev(Math.sign(p.y))
      l.held = true
      l.corner = p.y > 1 ? 1 : p.y < -1 ? -1 : 0
      this.drag = { leaf: i, x0: p.x, moved: false, side: p.x > 0 ? 1 : -1 }
      c.setPointerCapture(e.pointerId)
      this.fetch()
    })
    c.addEventListener('pointermove', (e) => {
      this.leanTo = (e.offsetX / c.clientWidth) * 2 - 1
      this.poke()
      const p = this.spot(e)
      if (this.near && !this.drag) this.pan = [clamp((e.offsetY / c.clientHeight) * 2 - 1, -1, 1), 0]
      const d = this.drag
      if (!d) {
        const over = this.openTo !== 1 || (Math.abs(p.x) < W + 0.3 && Math.abs(p.y) < H / 2 + 0.2)
        c.style.cursor = over ? 'pointer' : ''
        this.hot = this.openTo === 1 && Math.abs(p.y) < H / 2 && Math.abs(p.x) > W * 0.8 && Math.abs(p.x) < W + 0.3 ? (p.x > 0 ? this.count() : this.count() - 1) : -1
        const l = this.leaves[this.hot]
        if (l && Math.abs(l.p - l.to) < 0.05) l.corner = p.y > 0 ? 1 : -1
        return
      }
      const l = this.leaves[d.leaf]
      if (Math.abs(p.x - d.x0) > 0.12) d.moved = true
      if (d.moved) l.v = clamp(Math.acos(clamp(p.x / W, -1, 1) * 0.995) / Math.PI, 0.02, 0.98)
      c.style.cursor = 'grabbing'
    })
    const up = (): void => {
      const d = this.drag
      if (!d) return
      this.drag = null
      const l = this.leaves[d.leaf]
      l.held = false
      const was = l.to
      l.to = d.moved ? (Math.abs(l.p - was) > 0.3 ? 1 - was : was) : 1 - was
      l.v = 0
      l.quick = false
      if (l.to !== was) this.onSound('turn')
      this.letterTo = 0
      this.fetch()
      this.tell()
    }
    c.addEventListener('pointerup', up)
    c.addEventListener('pointercancel', up)
    c.addEventListener('pointerleave', () => { this.hot = -1; this.leanTo = 0; this.poke() })
  }
  private go(way: number, y: number): void {
    const corner = y > 0 ? 1 : -1
    if (this.near && (way > 0 ? this.side > 0 : this.side < 0)) return way > 0 ? this.next(corner) : this.prev(corner)
    if (this.near) return void ((this.side = way), this.tell())
    way > 0 ? this.next(corner) : this.prev(corner)
  }

  // ---- every frame

  /** True while something still moves. */
  step(dt: number): boolean {
    if (!this.book) return false
    let moving = false
    const k = calm ? 1 : 1 - Math.exp(-dt * 4.6)
    // A board only closes on pages that all lie on one side.
    const flat = this.leaves.every((l) => (this.openTo === 0 ? l.p < 0.03 : l.p > 0.97))
    const dop = this.openTo === 1 || flat || this.open < 0.9 || this.open > 1.1 ? this.openTo - this.open : 0
    if (this.open !== this.openTo) moving = true
    this.open = Math.abs(this.openTo - this.open) < 0.002 ? this.openTo : this.open + clamp(dop * k * 1.1, -dt * 1.9, dt * 1.9)
    this.leaves.forEach((l, i) => {
      if (l.held || l.wait > 0 || l.p !== l.to) moving = true
      if (l.held) return void (l.p += (l.v - l.p) * Math.min(1, dt * 16) * (this.drag?.moved ? 1 : 0))
      if (l.wait > 0) return void (l.wait -= dt)
      const goal = this.hot === i && !this.drag && Math.abs(l.p - l.to) < 0.06 ? Math.abs(l.to - 0.032) : l.to
      if (calm) return void (l.p = goal)
      const stiff = l.quick ? 95 : 34
      l.v += ((goal - l.p) * stiff - l.v * (l.quick ? 17 : 10.4)) * dt
      l.p = clamp(l.p + l.v * dt)
      if (l.p !== goal) moving = true
      if (Math.abs(goal - l.p) < 0.0015 && Math.abs(l.v) < 0.02) { l.p = goal; l.v = 0 }
    })
    const lean = (this.leanTo - this.lean) * (calm ? 1 : 1 - Math.exp(-dt * 5))
    this.lean += lean
    this.light.position.x = -7 + this.lean * 2.5
    if (Math.abs(lean) > 0.0005 || Math.abs(this.letterTo - this.letterP) > 0.003) moving = true
    this.shape()
    return this.camera(dt) || moving
  }

  private shape(): void {
    const T = this.thick
    const a = ease(clamp(1 - this.open))
    const c = ease(clamp(this.open - 1))
    const flat = 1 - a - c
    const all = this.leaves.reduce((n, l) => n + l.weight, 0)
    const gone = this.leaves.reduce((n, l) => n + l.weight * ease(l.p), 0) / all
    // Never quite nothing on a side, or the paper would lie inside the board.
    const TL = T * gone
    const TR = T * (1 - gone)
    const R = 0.42 + T * 0.35
    const slope = (th: number, s: number): number => Math.atan((th / R) * Math.exp(-s / R) + 0.05 * Math.cos((s / W) * Math.PI) * Math.min(1, th * 5)) * flat
    const ds = W / NS
    const curve = (th: number): [number[], number[]] => {
      const [x, z] = [[0], [BOARD + (a + c) * th]]
      for (let i = 1; i <= NS; i++) {
        const g = slope(th, (i - 0.5) * ds)
        x.push(x[i - 1] + Math.cos(g) * ds)
        z.push(z[i - 1] + Math.sin(g) * ds)
      }
      return [x, z]
    }
    const [right, left] = [curve(TR), curve(TL)]
    this.root.position.x = (-BW / 2) * a + (BW / 2) * c
    this.block(this.blocks[0], right, 1, TR)
    this.block(this.blocks[1], left, -1, TL)

    // Boards and spine.
    const half = (T * 0.5 + 0.06) * flat
    const [fb, bb] = this.boards
    const rise = 0.012
    fb.position.set(-half, 0, BOARD + a * (T + rise))
    fb.rotation.y = -Math.PI * (1 - a)
    bb.scale.x = -1
    bb.position.set(half, 0, BOARD + c * (T + rise))
    bb.rotation.y = Math.PI * (1 - c)
    this.spineShape(half, a, c, T)
    const cl = this.clasp
    cl.visible = this.book.cover.clasp === true && this.open < 0.5
    cl.position.set(BW + 0.04 + this.open * 3.2, 0, T + 2 * BOARD + 0.045)
    cl.rotation.y = Math.min(1.5, this.open * 9)
    const down = cl.getObjectByName('down')
    if (down) { down.scale.z = T + 2 * BOARD; down.position.z = -(T + 2 * BOARD) / 2 }

    // The leaves: what lies on top at each side, and those in the air.
    let lo = 0
    while (lo < this.leaves.length && this.leaves[lo].p === 1) lo++
    let hi = this.leaves.length
    while (hi > 0 && this.leaves[hi - 1].p === 0) hi--
    if (hi < lo) hi = lo
    // No stack where no page has come to rest yet.
    if (hi === this.leaves.length) this.blocks[0].visible = false
    if (!lo) this.blocks[1].visible = false
    const show: number[] = []
    if (lo > 0) show.push(lo - 1)
    for (let i = lo; i < hi && show.length < 8; i++) show.push(i)
    if (hi < this.leaves.length) show.push(hi)
    const blank = TONES[ageOf(this.book)]
    this.meshes.forEach((m, j) => {
      const i = show[j]
      m.group.visible = i !== undefined
      if (i === undefined) return
      const l = this.leaves[i]
      // A page at rest only takes shadows: it would throw thin lines of them on itself in the fold.
      for (const q of m.group.children) q.castShadow = l.p > 0.001 && l.p < 0.999
      m.wear(this.pic(`f${i}`), this.pic(`b${i}`), blank)
      this.bend(m, l, slope, TR, TL, a, c, 0.006 + (l.p > 0.5 ? i - lo + 1 : hi - i) * 0.0045)
    })
    this.lay(left, right)
  }

  private bend(m: LeafMesh, l: Leaf, slope: (th: number, s: number) => number, TR: number, TL: number, a: number, c: number, up: number): void {
    const ds = W / NS
    const air = Math.sin(Math.PI * l.p)
    // Pulled by its edge going up, held back by the air coming down.
    const lead = 0.36 * air * Math.cos(Math.PI * l.p * 0.92)
    const twist = 0.2 * air * Math.cos(Math.PI * l.p * 0.8) * l.corner
    const z0 = BOARD + a * TR + c * TL + up + air * 0.02
    const pos = m.pos.array as Float32Array
    for (let j = 0; j <= NY; j++) {
      const y = (j / NY - 0.5) * H
      let [x, z] = [0, z0]
      for (let i = 0; i <= NS; i++) {
        const o = (j * (NS + 1) + i) * 3
        pos[o] = x
        pos[o + 1] = y
        pos[o + 2] = z
        const s = (i + 0.5) * ds
        const u = s / W
        const e = clamp(l.p + lead * (u - 0.42) + twist * (y / H) * u * u * 1.6)
        const g = mix(slope(TR, s), Math.PI - slope(TL, s), e)
        x += Math.cos(g) * ds
        z += Math.sin(g) * ds
      }
    }
    m.done()
  }

  private block(m: THREE.Mesh, [x, z]: [number[], number[]], s: number, th: number): void {
    m.visible = th > 0.004
    if (!m.visible) return
    const v: number[] = []
    const uv: number[] = []
    const quad = (p: number[][], t: number[][]): void => { for (const i of [0, 1, 2, 0, 2, 3]) { v.push(...p[i]); uv.push(...t[i]) } }
    const h = H / 2 - 0.012
    const D = 5
    for (let i = 0; i < NS; i++) quad([[s * x[i], -h, z[i]], [s * x[i + 1], -h, z[i + 1]], [s * x[i + 1], h, z[i + 1]], [s * x[i], h, z[i]]], [[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01]])
    const top = v.length / 3
    for (let i = 0; i < NS; i++) {
      const [x0, x1, z0, z1] = [s * x[i], s * x[i + 1], z[i], z[i + 1]]
      for (const y of [-h, h]) quad([[x0, y, BOARD], [x1, y, BOARD], [x1, y, z1], [x0, y, z0]], [[x0 / 3, 0], [x1 / 3, 0], [x1 / 3, (z1 - BOARD) * D], [x0 / 3, (z0 - BOARD) * D]])
    }
    const [xe, ze] = [s * (x[NS] - 0.01), z[NS]]
    quad([[xe, -h, BOARD], [xe, h, BOARD], [xe, h, ze], [xe, -h, ze]], [[0, 0], [2.3, 0], [2.3, (ze - BOARD) * D], [0, (ze - BOARD) * D]])
    const g = m.geometry
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.clearGroups()
    g.addGroup(0, top, 1)
    g.addGroup(top, v.length / 3 - top, 0)
    g.computeVertexNormals()
  }

  private spineShape(half: number, a: number, c: number, T: number): void {
    const top = T + 2 * BOARD
    const A = [half, c * top]
    const B = [-half, a * top]
    const out = c > a ? 1 : -1
    const v: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    const n = 14
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const b = Math.sin(Math.PI * t) ** 0.7 * 0.26 * Math.max(a, c) * Math.min(1, top)
      const x = mix(A[0], B[0], t) + out * b
      const z = Math.max(0.012, mix(A[1], B[1], t))
      v.push(x, -BH / 2, z, x, BH / 2, z)
      uv.push(1 - t, 0, 1 - t, 1)
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    }
    const g = this.spine.geometry
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
  }

  /** The loose letter between two pages, or held up to be read. */
  private lay(left: [number[], number[]], right: [number[], number[]]): void {
    const m = this.letter
    const here = this.letterHere() && this.leaves.every((l) => Math.abs(l.p - l.to) < 0.1 || l.held)
    m.visible = !!this.book.loose && this.open > 0.97 && this.open < 1.03 && (here || this.letterP > 0.01)
    this.letterP += (this.letterTo - this.letterP) * (calm ? 1 : 0.11)
    if (!m.visible) return
    const s = this.looseSide() || 1
    const [x, z] = s < 0 ? left : right
    const t = this.letterP
    const top = Math.max(...z)
    const d = this.look.d
    m.position.set(mix(s * x[Math.floor(NS * 0.62)], this.look.x - this.root.position.x, t), mix(-1.1, this.look.y - d * 0.035, t), mix(top + 0.06, d * 0.42, t))
    m.rotation.set(t * this.look.tilt, 0, mix(0.2, 0, t))
    // Held up it leans away from the light, but they are reading it.
    ;(m.material as THREE.MeshStandardMaterial).emissiveIntensity = t * 0.3
    const size = mix(0.78, 0.85 * (d / 15.5), t)
    m.scale.set(size, size, 1)
  }

  private camera(dt: number): boolean {
    const shut = this.open < 0.5 || this.open > 1.5
    const f = Math.tan((this.cam.fov * Math.PI) / 360)
    const fit = (w: number, h: number): number => Math.max(h / 2 / f, w / 2 / f / this.cam.aspect)
    const near = this.near && !shut
    const want = shut
      ? { x: 0, y: -0.1, z: 0.4, d: fit(8.4, 8.9), tilt: 0.74 }
      : near
        ? { x: (this.side * W) / 2, y: this.closer ? -this.pan[0] * 1.9 : 0, z: 0.4, d: this.closer ? fit(W - 0.3, 3.9) : fit(W + 0.25, H + 0.4), tilt: 0.03 }
        : { x: 0, y: -0.05, z: 0.3, d: fit(2 * W + 1.1, H + 0.75), tilt: 0.13 }
    const k = calm || this.wake++ < 2 ? 1 : 1 - Math.exp(-dt * 3.4)
    let moving = false
    for (const q of ['x', 'y', 'z', 'd', 'tilt'] as const) {
      const by = (want[q] - this.look[q]) * k
      this.look[q] += by
      if (Math.abs(by) > 0.0004) moving = true
    }
    const { x, y, z, d, tilt } = this.look
    this.cam.position.set(x, y - Math.sin(tilt) * d, z + Math.cos(tilt) * d)
    this.cam.up.set(0, 1, 0)
    this.cam.lookAt(x, y, z)
    return moving
  }
}
