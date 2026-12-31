import * as THREE from 'three'
import type { DiceLook } from '../../shared/diceLook'
import type { DiceThrowSegment } from '../../shared/ipc'
import type { DieKind } from '../../shared/polyhedra'
import { makeDie, type Die3D } from './diceMesh'
import { facing, lightDice, overTray, poseDice, timesOf } from './diceStage'

export interface StageDie {
  /** What a click on it chooses. */
  id: string
  kind: DieKind
  variant?: 'tens'
  look: DiceLook
}
type Shown = Die3D & { id: string; rest: THREE.Quaternion; home: THREE.Vector3 }

/** Where each of a full set floats, in a wide view and a tall one. */
const WIDE: Record<string, [number, number, number]> = { d8: [-5.4, 2.5, 0], d20: [0, 2.7, 1], d12: [5.4, 2.5, 0], d4: [-8, -2.6, 0], d6: [-2.8, -2.6, 0], d10: [2.8, -2.6, 0], d100: [8, -2.6, 0] }
const TALL: Record<string, [number, number, number]> = { d4: [-4.8, 4.7, 0], d6: [0, 4.7, 0], d8: [4.8, 4.7, 0], d20: [0, 0, 1], d12: [-4.8, -4.7, 0], d10: [0, -4.7, 0], d100: [4.8, -4.7, 0] }
const FLOOR = { felt: ['#24452f', '#0f2016'], wood: ['#6b4526', '#2c1a0d'], stone: ['#67635c', '#2b2926'] } as const

/** A picture painted on a canvas, for the backdrop and the table. */
function painted(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  paint(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** The 3D half of the workshop: the dice floating to be looked at, or a throw of them. */
export class WorkshopStage {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 1, 400)
  private readonly floor = new THREE.Mesh(new THREE.PlaneGeometry(130, 90), new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.25 }))
  private readonly undo: (() => void)[] = []
  private readonly spin = new THREE.Quaternion()
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches
  private wanted: StageDie[] = []
  private shown: Shown[] = []
  private layout = ''
  private play: { dice: Die3D[]; segments: DiceThrowSegment[]; starts: number[]; end: number; fps: number; from: number; onRest: (() => void) | null } | null = null
  private raf = 0
  onPick: (id: string | null) => void = () => undefined

  constructor(private readonly host: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    const canvas = this.renderer.domElement
    host.appendChild(canvas)
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    this.renderer.shadowMap.enabled = true
    this.undo.push(lightDice(this.renderer, this.scene, 2048))
    this.scene.background = painted(512, 512, (g) => {
      const r = g.createRadialGradient(256, 200, 20, 256, 256, 380)
      r.addColorStop(0, '#5a4029')
      r.addColorStop(0.55, '#2c1d11')
      r.addColorStop(1, '#120c07')
      g.fillStyle = r
      g.fillRect(0, 0, 512, 512)
    })
    this.floor.rotation.x = -Math.PI / 2
    this.floor.receiveShadow = true
    this.scene.add(this.floor)
    const ro = new ResizeObserver(() => this.fit())
    ro.observe(host)
    this.undo.push(() => ro.disconnect())
    this.fit()
    this.hands(canvas)
    const loop = (now: number): void => {
      this.raf = requestAnimationFrame(loop)
      this.frame(now / 1000)
    }
    this.raf = requestAnimationFrame(loop)
  }

  dispose(): void {
    cancelAnimationFrame(this.raf)
    this.undo.forEach((f) => f())
    this.clear(this.shown)
    if (this.play) this.clear(this.play.dice)
    ;(this.scene.background as THREE.Texture).dispose()
    this.floor.geometry.dispose()
    this.floor.material.map?.dispose()
    this.floor.material.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }

  private fit(): void {
    const w = this.host.clientWidth || 1
    const h = this.host.clientHeight || 1
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.arrange()
  }

  private clear(list: Die3D[]): void {
    for (const d of list) {
      this.scene.remove(d.group)
      d.look.dispose()
    }
  }

  layFloor(tray: keyof typeof FLOOR): void {
    const m = this.floor.material
    m.map?.dispose()
    m.map = painted(1040, 720, (g) => {
      const r = g.createRadialGradient(520, 360, 60, 520, 360, 560)
      r.addColorStop(0, FLOOR[tray][0])
      r.addColorStop(1, FLOOR[tray][1])
      g.fillStyle = r
      g.fillRect(0, 0, 1040, 720)
      for (let i = 0; i < 9000; i++) {
        g.fillStyle = i % 2 ? '#0000001c' : '#ffffff0c'
        const x = Math.random() * 1040
        const y = Math.random() * 720
        if (tray === 'wood') g.fillRect(x, y, 40 + Math.random() * 120, 1)
        else g.fillRect(x, y, tray === 'felt' ? 3 : 2, tray === 'felt' ? 1 : 2)
      }
      if (tray === 'wood') {
        g.fillStyle = '#0009'
        for (let y = 60; y < 720; y += 120) g.fillRect(0, y, 1040, 2)
      }
      if (tray === 'stone') {
        g.strokeStyle = '#0008'
        g.lineWidth = 3
        for (let y = 0; y < 720; y += 144) for (let x = (y / 144) % 2 ? -100 : 0; x < 1040; x += 208) g.strokeRect(x, y, 208, 144)
      }
    })
    m.needsUpdate = true
  }

  /** Show these dice: one, or a full set. */
  show(dice: StageDie[]): void {
    this.back()
    this.wanted = dice
    this.arrange()
  }

  private arrange(): void {
    const one = this.wanted.length === 1
    const places = this.camera.aspect > 1.15 ? WIDE : TALL
    const key = `${this.wanted.map((d) => d.id).join()}${places === WIDE}`
    if (key !== this.layout) {
      this.layout = key
      this.clear(this.shown)
      this.shown = this.wanted.map((d) => {
        const die = { ...makeDie(d.kind, d.variant, d.look), id: d.id, rest: facing(d.kind), home: new THREE.Vector3(...(one ? [0, 0, 0] : places[d.id])) }
        this.scene.add(die.group)
        return die
      })
    }
    this.shown.forEach((d, i) => d.look.set(this.wanted[i].look))
  }

  /** The lettering has arrived: paint the numbers again. */
  repaint(): void {
    this.layout = ''
    this.arrange()
  }

  throw(dice: Omit<StageDie, 'id'>[], t: { segments: DiceThrowSegment[]; fps: number }, onRest: () => void): void {
    this.back()
    const made = dice.map((d) => makeDie(d.kind, d.variant, d.look))
    for (const d of this.shown) d.group.visible = false
    for (const d of made) this.scene.add(d.group)
    this.renderer.compile(this.scene, this.camera)
    for (const d of made) d.group.visible = false
    this.play = { dice: made, segments: t.segments, fps: t.fps, ...timesOf(t.segments, t.fps), from: performance.now() / 1000, onRest }
  }

  /** From a throw to the dice floating again. True when there was one. */
  back(): boolean {
    if (!this.play) return false
    this.clear(this.play.dice)
    this.play = null
    return true
  }

  private frame(now: number): void {
    const cam = this.camera
    const tan = Math.tan((cam.fov * Math.PI) / 360)
    const p = this.play
    if (p) {
      overTray(cam, 52, 33)
      this.floor.position.y = 0
      const t = Math.max(0, now - p.from)
      poseDice(p.dice, p.segments, p.starts, t, p.fps)
      for (const d of p.dice) d.look.time(now, d.group)
      if (t > p.end) {
        p.onRest?.()
        p.onRest = null
      }
    } else {
      const one = this.shown.length === 1
      const d = one ? Math.max(6.2 / (2 * tan), 5.6 / (2 * tan * cam.aspect)) : cam.aspect <= 1.15 ? Math.max(25 / (2 * tan), 15.5 / (2 * tan * cam.aspect)) : Math.max(14 / (2 * tan), 26 / (2 * tan * cam.aspect))
      cam.position.set(0, one ? 0.5 : 1.5, d)
      cam.lookAt(0, one ? -0.15 : -0.5, 0)
      this.floor.position.y = -60
      const drift = this.still ? 0 : now
      const sway = new THREE.Quaternion()
      this.shown.forEach((s, i) => {
        s.group.visible = true
        s.group.position.copy(s.home)
        if (!this.still) s.group.position.y += Math.sin(drift * 0.9 + i) * 0.08
        sway.setFromEuler(new THREE.Euler(0.14 + Math.sin(drift * 0.5 + i * 1.3) * 0.16, Math.sin(drift * 0.42 + i) * 0.42, 0))
        s.group.quaternion.copy(this.spin).multiply(sway).multiply(s.rest)
        s.look.time(now, s.group)
      })
    }
    this.renderer.render(this.scene, cam)
  }

  /** Drag to turn the dice, click one to choose it. */
  private hands(canvas: HTMLCanvasElement): void {
    let drag: { x: number; y: number; far: number } | null = null
    canvas.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, y: e.clientY, far: 0 }
      canvas.setPointerCapture(e.pointerId)
    })
    canvas.addEventListener('pointermove', (e) => {
      if (!drag || this.play) return
      const dx = e.clientX - drag.x
      const dy = e.clientY - drag.y
      drag = { x: e.clientX, y: e.clientY, far: drag.far + Math.abs(dx) + Math.abs(dy) }
      this.spin.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(dy * 0.011, dx * 0.011, 0)))
    })
    canvas.addEventListener('pointerup', (e) => {
      const far = drag?.far ?? 99
      drag = null
      if (this.play || far > 6) return
      const r = canvas.getBoundingClientRect()
      const ray = new THREE.Raycaster()
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera)
      this.onPick(this.shown.find((s) => ray.intersectObject(s.group, true).length)?.id ?? null)
    })
  }
}

// ---------------------------------------------------------------- small pictures of a look

const taken = new Map<string, string>()
let studio: { render: (l: DiceLook) => string; close: () => void } | null = null

/** A d20 in this look, as a small picture. */
export function pictureOfLook(l: DiceLook): string {
  const key = JSON.stringify(l)
  const had = taken.get(key)
  if (had) return had
  studio ??= openStudio()
  const url = studio.render(l)
  taken.set(key, url)
  return url
}
export function closeStudio(): void {
  studio?.close()
  studio = null
}
export const forgetPictures = (): void => taken.clear()

function openStudio(): NonNullable<typeof studio> {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setSize(132, 132)
  const scene = new THREE.Scene()
  const unlight = lightDice(renderer, scene, 0)
  const camera = new THREE.PerspectiveCamera(24, 1, 1, 50)
  camera.position.set(0, 0, 9.6)
  let die: Die3D | null = null
  return {
    render: (l) => {
      if (!die) {
        die = makeDie('d20', undefined, l)
        die.group.quaternion.setFromEuler(new THREE.Euler(0.18, -0.25, 0)).multiply(facing('d20'))
        scene.add(die.group)
      }
      die.look.set(l)
      die.look.time(1.2, die.group)
      renderer.render(scene, camera)
      return renderer.domElement.toDataURL()
    },
    close: () => {
      die?.look.dispose()
      unlight()
      renderer.dispose()
      renderer.forceContextLoss()
    }
  }
}
