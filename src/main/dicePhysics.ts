import * as CANNON from 'cannon-es'
import { randomInt } from 'node:crypto'
import { FLAT_DOT, polyhedron, readDie, rotate, type DieKind, type Quat, type V3 } from '../shared/polyhedra'
import type { DiceKnock, DiceThrowSegment } from '../shared/ipc'

/**
 * 3D physics dice. Each die is thrown with a random position, orientation, spin and force,
 * the simulation runs until everything comes to rest, and the result is the face on top.
 * Dice that end up cocked (tilted, leaning, stacked) are picked up and thrown again.
 *
 * Fairness: a large-sample check (2026-11-30, 720,000 throws) found the physics engine favours some faces very
 * slightly (a d6 rolled 1 about 17.0% and 6 about 16.4% of the time), from tiny numerical asymmetries in the
 * collision code. So each throw also turns the numbers on each die by a random symmetry of its shape. The die's
 * shape and the whole throw stay exactly the same, only which number is painted on which side changes, so every
 * number is exactly as likely as any other whatever the engine's quirks, and the physics still decides the roll.
 */

export type Rng = () => number

/** Uniform [0, 1) from the OS's cryptographic random source. */
export const cryptoRng: Rng = () => randomInt(0, 2 ** 47) / 2 ** 47

/** The tray, in cm. Walls are infinite planes, so dice can't escape. */
export const TRAY = { width: 44, depth: 28 }
const MAX_SECONDS = 10
const MAX_THROWS = 12

/**
 * How the dice feel (tuned 2026-12-11 by measuring thousands of headless throws, see tests/unit/dicePhysics.test.ts).
 * Heavier-feeling dice: they bounce less, grip the felt more and are thrown a little softer, towards the middle
 * of the tray rather than into the far wall. The tray walls are smooth so a die can't hang on them, and a die only
 * counts as at rest once it has properly stopped: a die still tipping over gets time to fall flat, and a die that
 * only shivers against a wall or another die is not left jittering for seconds.
 * Exported so the tests can measure alternatives; the app never changes it.
 */
export const DICE_TUNING = {
  /** Physics steps per second (finer steps = steadier contacts, less jitter). */
  stepsPerSecond: 240,
  solverIterations: 30,
  /** Die on the felt: grippy, a dull bounce. */
  tableFriction: 0.45,
  tableRestitution: 0.3,
  /** Die on a tray wall: smooth, so a die slides down rather than leaning on it. */
  wallFriction: 0.1,
  wallRestitution: 0.4,
  /** Die on die. */
  dieFriction: 0.25,
  dieRestitution: 0.3,
  linearDamping: 0.1,
  angularDamping: 0.15,
  /** Throw speed across the tray (cm/s): min + random range. */
  throwSpeed: 40,
  throwSpeedRange: 50,
  /** How strongly each die is aimed back towards the middle of the tray (cm/s per cm off-centre). */
  aimToMiddle: 2.5,
  sideSpread: 30,
  /** A die is at rest once it has stayed within this distance (cm) and angle of where it was... */
  restDistance: 0.05,
  restAngleDeg: 1.15,
  /** ...for this long if it lies flat (s), */
  restSecondsFlat: 0.25,
  /** ...or this long if it is tilted, to give a die that is tipping over time to fall. */
  restSecondsTilted: 0.6,
  /** A die that only shivers on the spot (stays within creepDistance cm and creepAngleDeg) is at rest after this long. */
  creepSeconds: 1.0,
  creepDistance: 0.4,
  creepAngleDeg: 5
}

export interface Pose {
  p: V3
  q: Quat
}

export interface DieOutcome {
  value: number
  pose: Pose
  /** How many times this die was thrown (1 = no rethrow). */
  throws: number
}

export interface ThrowOutcome {
  dice: DieOutcome[]
  segments: DiceThrowSegment[]
}

/** Throws dice somewhere else (a worker thread) with the same physics and the OS's crypto randomness. */
export type Thrower = (kinds: DieKind[]) => Promise<ThrowOutcome>

let shapes: Map<DieKind, CANNON.ConvexPolyhedron> | null = null
function shapeFor(kind: DieKind): CANNON.ConvexPolyhedron {
  shapes ??= new Map()
  let s = shapes.get(kind)
  if (!s) {
    const p = polyhedron(kind)
    s = new CANNON.ConvexPolyhedron({
      vertices: p.vertices.map((v) => new CANNON.Vec3(v[0], v[1], v[2])),
      faces: p.faces
    })
    shapes.set(kind, s)
  }
  return s
}

function randomQuat(rng: Rng): Quat {
  // Shoemake's method: uniform over all rotations.
  const u1 = rng()
  const u2 = rng()
  const u3 = rng()
  const a = Math.sqrt(1 - u1)
  const b = Math.sqrt(u1)
  return [a * Math.sin(2 * Math.PI * u2), a * Math.cos(2 * Math.PI * u2), b * Math.sin(2 * Math.PI * u3), b * Math.cos(2 * Math.PI * u3)]
}

function makeWorld(): { world: CANNON.World; dieMat: CANNON.Material } {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -982, 0), allowSleep: true })
  world.broadphase = new CANNON.NaiveBroadphase()
  const T = DICE_TUNING
  ;(world.solver as CANNON.GSSolver).iterations = T.solverIterations
  const dieMat = new CANNON.Material('die')
  const tableMat = new CANNON.Material('table')
  const wallMat = new CANNON.Material('wall')
  world.addContactMaterial(new CANNON.ContactMaterial(dieMat, tableMat, { friction: T.tableFriction, restitution: T.tableRestitution }))
  world.addContactMaterial(new CANNON.ContactMaterial(dieMat, wallMat, { friction: T.wallFriction, restitution: T.wallRestitution }))
  world.addContactMaterial(new CANNON.ContactMaterial(dieMat, dieMat, { friction: T.dieFriction, restitution: T.dieRestitution }))
  const planes: [V3, number, CANNON.Vec3][] = [
    // [axis, angle, position] — a cannon plane faces +z before rotation. The first is the table, the rest walls.
    [[1, 0, 0], -Math.PI / 2, new CANNON.Vec3(0, 0, 0)],
    [[0, 1, 0], Math.PI / 2, new CANNON.Vec3(-TRAY.width / 2, 0, 0)],
    [[0, 1, 0], -Math.PI / 2, new CANNON.Vec3(TRAY.width / 2, 0, 0)],
    [[0, 1, 0], 0, new CANNON.Vec3(0, 0, -TRAY.depth / 2)],
    [[0, 1, 0], Math.PI, new CANNON.Vec3(0, 0, TRAY.depth / 2)]
  ]
  planes.forEach(([axis, angle, pos], i) => {
    const b = new CANNON.Body({ mass: 0, material: i === 0 ? tableMat : wallMat, shape: new CANNON.Plane() })
    b.quaternion.setFromAxisAngle(new CANNON.Vec3(...axis), angle)
    b.position.copy(pos)
    world.addBody(b)
  })
  return { world, dieMat }
}

const qdot = (a: CANNON.Quaternion, b: CANNON.Quaternion): number => a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w

function poseOf(b: CANNON.Body): Pose {
  return {
    p: [b.position.x, b.position.y, b.position.z],
    q: [b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w]
  }
}

/** A die counts only if it lies flat on the table, not leaning on a wall or on another die. */
export function isSettledFlat(kind: DieKind, pose: Pose): boolean {
  const r = readDie(kind, pose.q)
  if (r.flatness < FLAT_DOT) return false
  const restHeight = polyhedron(kind).faceDistance[r.downFace]
  return pose.p[1] < restHeight + 0.2
}

interface SimDie {
  kind: DieKind
  /** Fixed pose: a die already lying on the table, which the others can bump into but not move. */
  fixed?: Pose
  /** Start pose for tests; otherwise a random throw. */
  start?: Pose
  startVelocity?: V3
  startSpin?: V3
}

/** Softer touches than this (cm/s) make no sound. */
const HEARD = 5

/** One simulation run. Returns the frames, the knocks (dice by their place in `dice`) and the final pose of every moving die. */
export function simulate(dice: SimDie[], rng: Rng): { frames: number[][]; knocks: DiceKnock[]; finals: Pose[]; settled: boolean } {
  const T = DICE_TUNING
  const { world, dieMat } = makeWorld()
  const moving: CANNON.Body[] = []
  const movingKinds: DieKind[] = []
  const knocks: DiceKnock[] = []
  const bodies: CANNON.Body[] = []
  let now = 0
  let slot = 0
  for (const [n, d] of dice.entries()) {
    const body = new CANNON.Body({
      mass: d.fixed ? 0 : 1,
      material: dieMat,
      shape: shapeFor(d.kind),
      linearDamping: T.linearDamping,
      angularDamping: T.angularDamping,
      // Rest is decided below, by how far each die has really moved, so cannon never puts a die to sleep itself.
      // (Its own check froze dice that were still slowly tipping over, leaving them cocked.) A resting die still
      // wakes up if another die knocks into it.
      allowSleep: true,
      // Only a die moving faster than this (cm/s) wakes a resting die it touches, so a shivering neighbour does not.
      sleepSpeedLimit: 3,
      sleepTimeLimit: Infinity
    })
    if (d.fixed) {
      body.position.set(...d.fixed.p)
      body.quaternion.set(...d.fixed.q)
    } else {
      const s = slot++
      if (d.start) {
        body.position.set(...d.start.p)
        body.quaternion.set(...d.start.q)
      } else {
        // Start in a loose cluster near the left wall, above the table.
        const col = s % 3
        const row = Math.floor(s / 3) % 6
        const layer = Math.floor(s / 18)
        body.position.set(
          -TRAY.width / 2 + 4 + col * 4.2 + rng() * 1.5,
          8 + layer * 4.5 + rng() * 4,
          -TRAY.depth / 2 + 4 + row * 4.2 + rng() * 1.5
        )
        body.quaternion.set(...randomQuat(rng))
      }
      // Thrown across the tray, each die aimed back towards the middle so few end up against a wall.
      const v = d.startVelocity ?? [
        T.throwSpeed + rng() * T.throwSpeedRange,
        5 + rng() * 20,
        -body.position.z * T.aimToMiddle + (rng() - 0.5) * T.sideSpread
      ]
      const w = d.startSpin ?? [(rng() - 0.5) * 60, (rng() - 0.5) * 60, (rng() - 0.5) * 60]
      body.velocity.set(...v)
      body.angularVelocity.set(...w)
      moving.push(body)
      movingKinds.push(d.kind)
    }
    world.addBody(body)
    bodies.push(body)
    // Only listens: nothing here touches the throw. Two moving dice both hear their knock, so the first one tells it.
    if (!d.fixed) {
      body.addEventListener('collide', (e: { body: CANNON.Body; contact: CANNON.ContactEquation }) => {
        const other = bodies.indexOf(e.body)
        if (other >= 0 && other < n && !dice[other].fixed) return
        const speed = Math.abs(e.contact.getImpactVelocityAlongNormal())
        if (speed < HEARD) return
        // Two corners landing together are one knock, as hard as the harder of them.
        const same = knocks.findLast((k) => k[1] === n && k[3] === other)
        if (same && now - same[0] < 0.018) same[2] = Math.max(same[2], Math.round(speed))
        else knocks.push([Math.round(now * 1000) / 1000, n, Math.round(speed), other])
      })
    }
  }
  const frames: number[][] = []
  const record = (): void => {
    const f: number[] = []
    for (const b of moving) {
      f.push(b.position.x, b.position.y, b.position.z, b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w)
    }
    frames.push(f.map((x) => Math.round(x * 10000) / 10000))
  }
  record()
  const step = 1 / T.stepsPerSecond
  const recordEvery = Math.max(1, Math.round(T.stepsPerSecond / 30)) // 30 frames per second
  const maxSteps = Math.round(MAX_SECONDS * T.stepsPerSecond)
  // cos(half angle) for comparing quaternions.
  const restDot = Math.cos((T.restAngleDeg * Math.PI) / 360)
  const creepDot = Math.cos((T.creepAngleDeg * Math.PI) / 360)
  const restSteps = (s: number): number => Math.round(s * T.stepsPerSecond)
  const quiet = moving.map(() => 0)
  const anchors = moving.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone() }))
  const creep = moving.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone(), steps: 0 }))
  const putToRest = (k: number): void => {
    moving[k].sleep()
    quiet[k] = 0
    creep[k].steps = 0
  }
  let settled = false
  for (let i = 1; i <= maxSteps; i++) {
    now = i * step
    world.step(step)
    // Rest is measured by position, not velocity: contact jitter keeps velocities noisy on a resting die.
    moving.forEach((b, k) => {
      if (b.sleepState === CANNON.Body.SLEEPING) return
      const flat = readDie(movingKinds[k], [b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w]).flatness >= FLAT_DOT
      // Still: hasn't left a tiny box for a moment (longer if tilted, so a die tipping over can finish falling).
      const a = anchors[k]
      if (b.position.distanceTo(a.p) > T.restDistance || Math.abs(qdot(b.quaternion, a.q)) < restDot) {
        a.p.copy(b.position)
        a.q.copy(b.quaternion)
        quiet[k] = 0
      } else if (++quiet[k] >= restSteps(flat ? T.restSecondsFlat : T.restSecondsTilted)) {
        putToRest(k)
        return
      }
      // Shivering: a die propped against a wall or another die that only jitters on the spot. It has stopped
      // for any player's eye, so it rests where it is (and is thrown again if that is cocked).
      const c = creep[k]
      if (b.position.distanceTo(c.p) > T.creepDistance || Math.abs(qdot(b.quaternion, c.q)) < creepDot) {
        c.p.copy(b.position)
        c.q.copy(b.quaternion)
        c.steps = 0
      } else if (++c.steps >= restSteps(T.creepSeconds)) {
        putToRest(k)
      }
    })
    if (i % recordEvery === 0) record()
    if (moving.every((b) => b.sleepState === CANNON.Body.SLEEPING)) {
      settled = true
      break
    }
  }
  record()
  return { frames, knocks, finals: moving.map(poseOf), settled }
}

/** q ⊗ r (apply r first, then q). Quaternions as [x, y, z, w]. */
export function qmul(q: Quat, r: Quat): Quat {
  const [ax, ay, az, aw] = q
  const [bx, by, bz, bw] = r
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz
  ]
}

function matToQuat(m: number[][]): Quat {
  const t = m[0][0] + m[1][1] + m[2][2]
  let q: Quat
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2
    q = [(m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s, s / 4]
  } else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) {
    const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2
    q = [s / 4, (m[0][1] + m[1][0]) / s, (m[0][2] + m[2][0]) / s, (m[2][1] - m[1][2]) / s]
  } else if (m[1][1] > m[2][2]) {
    const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2
    q = [(m[0][1] + m[1][0]) / s, s / 4, (m[1][2] + m[2][1]) / s, (m[0][2] - m[2][0]) / s]
  } else {
    const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2
    q = [(m[0][2] + m[2][0]) / s, (m[1][2] + m[2][1]) / s, s / 4, (m[1][0] - m[0][1]) / s]
  }
  const n = Math.hypot(...q)
  return q.map((x) => x / n) as Quat
}

const symCache = new Map<DieKind, Quat[]>()

/**
 * Every rotation that maps the die's shape onto itself (its rotation group: 12 for a d4, 24 for a d6 or d8, 10 for
 * a d10, 60 for a d12 or d20). Found by sending one pair of face normals onto every pair at the same angle.
 */
export function symmetries(kind: DieKind): Quat[] {
  const hit = symCache.get(kind)
  if (hit) return hit
  const p = polyhedron(kind)
  const N = p.normals
  const d = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const x = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const frame = (a: V3, b: V3): V3[] => {
    const c = d(a, b)
    const u: V3 = [b[0] - c * a[0], b[1] - c * a[1], b[2] - c * a[2]]
    const l = Math.hypot(...u)
    const v: V3 = [u[0] / l, u[1] / l, u[2] / l]
    return [a, v, x(a, v)]
  }
  const b0 = N.findIndex((n, i) => i > 0 && Math.abs(d(n, N[0])) < 0.999)
  const angle = d(N[0], N[b0])
  const F0 = frame(N[0], N[b0])
  const out: Quat[] = []
  const scale = Math.max(...p.vertices.map((v) => Math.hypot(...v)))
  for (let i = 0; i < N.length; i++)
    for (let j = 0; j < N.length; j++) {
      if (i === j || Math.abs(d(N[i], N[j]) - angle) > 1e-6) continue
      const F1 = frame(N[i], N[j])
      // M = F1ᵀ·F0 as columns: M·F0[k] = F1[k].
      const m = [0, 1, 2].map((r) => [0, 1, 2].map((c) => F1[0][r] * F0[0][c] + F1[1][r] * F0[1][c] + F1[2][r] * F0[2][c]))
      const q = matToQuat(m)
      const ok = p.vertices.every((v) => {
        const w = rotate(v, q)
        return p.vertices.some((u) => Math.hypot(u[0] - w[0], u[1] - w[1], u[2] - w[2]) < 1e-6 * scale)
      })
      if (ok && !out.some((o) => Math.abs(o[0] * q[0] + o[1] * q[1] + o[2] * q[2] + o[3] * q[3]) > 1 - 1e-9)) out.push(q)
    }
  symCache.set(kind, out)
  return out
}

/** A random symmetry of the die, chosen uniformly. */
function randomSymmetry(kind: DieKind, rng: Rng): Quat {
  const g = symmetries(kind)
  return g[Math.min(g.length - 1, Math.floor(rng() * g.length))]
}

/**
 * Throw a set of dice. Cocked dice are rethrown (the others stay where they lie)
 * until every die lies flat. The physics alone decides each value.
 */
export function throwDice(kinds: DieKind[], rng: Rng = cryptoRng): ThrowOutcome {
  const out: (DieOutcome | null)[] = kinds.map(() => null)
  const throwsPerDie = kinds.map(() => 0)
  const segments: DiceThrowSegment[] = []
  let pending = kinds.map((_, i) => i)
  // Which way round the numbers sit on each die for this throw (see the note at the top).
  const turn = kinds.map((k) => randomSymmetry(k, rng))
  for (let attempt = 0; attempt < MAX_THROWS && pending.length; attempt++) {
    const lying = kinds.map((_, i) => i).filter((i) => out[i])
    const sim = simulate([...pending.map((i) => ({ kind: kinds[i] })), ...lying.map((i) => ({ kind: kinds[i], fixed: out[i]!.pose }))], rng)
    const order = [...pending, ...lying]
    // The window draws each die turned the same way, so it shows the numbers the result is read from.
    const frames = sim.frames.map((f) => {
      const g = f.slice()
      pending.forEach((dieIdx, k) => {
        const o = k * 7 + 3
        const q = qmul([f[o], f[o + 1], f[o + 2], f[o + 3]], turn[dieIdx])
        for (let c = 0; c < 4; c++) g[o + c] = Math.round(q[c] * 10000) / 10000
      })
      return g
    })
    segments.push({ dice: pending.slice(), frames, knocks: sim.knocks.map(([at, die, speed, other]) => [at, order[die], speed, other < 0 ? -1 : order[other]]) })
    const still: number[] = []
    pending.forEach((dieIdx, k) => {
      throwsPerDie[dieIdx]++
      const pose: Pose = { p: sim.finals[k].p, q: qmul(sim.finals[k].q, turn[dieIdx]) }
      const lastChance = attempt === MAX_THROWS - 1
      // A die lying flat counts even if another die was still shivering when the clock ran out.
      if (isSettledFlat(kinds[dieIdx], pose)) {
        out[dieIdx] = { value: readDie(kinds[dieIdx], pose.q).value, pose, throws: throwsPerDie[dieIdx] }
      } else if (lastChance) {
        // Practically never happens; take the face nearest the table rather than loop forever.
        out[dieIdx] = { value: readDie(kinds[dieIdx], pose.q).value, pose, throws: throwsPerDie[dieIdx] }
      } else {
        still.push(dieIdx)
      }
    })
    pending = still
  }
  return { dice: out as DieOutcome[], segments }
}

/** Deterministic generator for tests (mulberry32). */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
