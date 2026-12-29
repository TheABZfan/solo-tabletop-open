import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { DiceThrowSegment } from '../../shared/ipc'
import { polyhedron, type DieKind } from '../../shared/polyhedra'
import { forgetSheets, type Die3D } from './diceMesh'
import { DICE_LETTERS } from '../../shared/diceLook'

// What the dice on the table and in the workshop have in common: the light, the lettering and the replay of a throw.

/** The same light everywhere, so that dice look on the table as they did in the workshop. Returns what to undo. */
export function lightDice(renderer: THREE.WebGLRenderer, scene: THREE.Scene, shadow = 1024, bright = 1): () => void {
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  const maker = new THREE.PMREMGenerator(renderer)
  const room = maker.fromScene(new RoomEnvironment(), 0.03)
  maker.dispose()
  scene.environment = room.texture
  scene.environmentIntensity = 0.5 * bright
  const sun = new THREE.DirectionalLight('#fff1d8', 1.5 * bright)
  sun.position.set(-14, 34, 16)
  if (shadow) {
    sun.castShadow = true
    sun.shadow.mapSize.set(shadow, shadow)
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 24, bottom: -24, near: 1, far: 100 })
  }
  scene.add(sun, new THREE.AmbientLight('#ffe8cc', 0.35))
  return () => {
    room.dispose()
    sun.dispose()
  }
}

let letters: Promise<void> | null = null
/** The typefaces must be there before a number is painted. */
export const lettersReady = (): Promise<void> => (letters ??= Promise.allSettled(Object.values(DICE_LETTERS).map(([, family, weight]) => document.fonts.load(`${weight} 20px ${family}`))).then(forgetSheets))

/** When each part of a throw starts, and when the last one ends, in seconds. */
export function timesOf(segments: DiceThrowSegment[], fps: number): { starts: number[]; end: number } {
  const starts: number[] = []
  let end = 0
  for (const s of segments) {
    starts.push(end)
    end += (s.frames.length - 1) / fps
  }
  return { starts, end }
}

const qa = new THREE.Quaternion()
const qb = new THREE.Quaternion()
/** Put every die where it was `t` seconds into the throw. */
export function poseDice(dice: Die3D[], segments: DiceThrowSegment[], starts: number[], t: number, fps: number): void {
  segments.forEach((s, si) => {
    if (t < starts[si]) return
    const f = Math.min(s.frames.length - 1, (t - starts[si]) * fps)
    const a = s.frames[Math.floor(f)]
    const b = s.frames[Math.min(s.frames.length - 1, Math.floor(f) + 1)]
    const k = f % 1
    s.dice.forEach((die, slot) => {
      const o = slot * 7
      const g = dice[die].group
      g.visible = true
      g.position.set(a[o] + (b[o] - a[o]) * k, a[o + 1] + (b[o + 1] - a[o + 1]) * k, a[o + 2] + (b[o + 2] - a[o + 2]) * k)
      g.quaternion.copy(qa.set(a[o + 3], a[o + 4], a[o + 5], a[o + 6]).slerp(qb.set(b[o + 3], b[o + 4], b[o + 5], b[o + 6]), k))
    })
  })
}

/** Look down on the whole tray (44 x 28 cm and a margin), a little from the front. */
export function overTray(camera: THREE.PerspectiveCamera, width = 50, depth = 34): void {
  const t = Math.tan((camera.fov * Math.PI) / 360)
  const d = Math.max(width / (2 * t * camera.aspect), depth / (2 * t))
  camera.position.set(0, d * 0.96, d * 0.28)
  camera.lookAt(0, 0, 0)
}

/** The turn that brings a die's highest number to the front, upright. */
export function facing(kind: DieKind): THREE.Quaternion {
  const p = polyhedron(kind)
  const front = new THREE.Vector3(0, 0, 1)
  if (p.readMode === 'vertex') return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...p.normals[0]).normalize(), front).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.2))
  const fi = p.faceValues.indexOf(p.sides)
  const f = p.faces[fi]
  const v = f.map((i) => new THREE.Vector3(...p.vertices[i]))
  const c = v.reduce((s, x) => s.add(x), new THREE.Vector3()).divideScalar(v.length)
  const top = kind === 'd6' ? v[0].clone().add(v[1]).divideScalar(2) : kind === 'd10' ? v[f.findIndex((i) => i < 2)].clone() : v[0].clone()
  const up = top.sub(c).normalize()
  const n = new THREE.Vector3(...p.normals[fi])
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(up.clone().cross(n), up, n)).invert()
}
