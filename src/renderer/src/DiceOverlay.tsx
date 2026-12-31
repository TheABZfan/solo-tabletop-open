import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { DiceThrow } from '../../shared/ipc'
import { readDie, type Quat } from '../../shared/polyhedra'
import { audio } from './audio/engine'
import { makeDie, type Die3D } from './diceMesh'
import { lightDice, lettersReady, overTray, poseDice, timesOf } from './diceStage'
import { lookOnTable } from './diceStore'

/**
 * Replays the physics throws from the main process in 3D over the map.
 * Nothing is decided here: the window only shows what the physics already did.
 */

const HOLD_MS = 1600
const FADE_MS = 500
/** Replay at real time, so the dice fall with their proper weight (the player, 2026-12-11). */
const SPEED = 1

interface Playing {
  t: DiceThrow
  dice: Die3D[]
  /** When it began and (once it has) when the last die lay still, on the window's clock in ms. */
  start: number
  rested: number | null
  starts: number[]
  end: number
  speed: number
  /** Liquid in the dice takes more drawing. */
  wet: boolean
}

export function DiceOverlay(props: {
  animate: boolean
  onSettled: (rollIds: string[]) => void
}): JSX.Element {
  const host = useRef<HTMLDivElement>(null)
  const settled = useRef(props.onSettled)
  settled.current = props.onSettled
  const animate = useRef(props.animate)
  animate.current = props.animate
  /** Results are in: show them, and tell a waiting GM step that the dice have landed. */
  const settle = (t: DiceThrow): void => {
    settled.current(t.rollIds)
    if (t.cueId) window.tabletop.stage.done(t.cueId)
  }

  const clatter = (t: DiceThrow, speed: number): void => audio.throwDice(t, t.dice.map((d) => ({ kind: d.kind, look: lookOnTable(t.who, d) })), speed)

  useEffect(() => {
    const el = host.current!
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      // No WebGL: results still show in the roll log.
      const off = window.tabletop.onDiceThrow((t) => {
        clatter(t, 2)
        settle(t)
      })
      return off
    }
    const sharp = window.devicePixelRatio || 1
    renderer.setPixelRatio(sharp)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    el.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(32, 1, 1, 500)
    // Not while the app is starting: a few seconds in, or with the first throw.
    let unlight: (() => void) | null = null
    const light = (): void => {
      unlight ??= lightDice(renderer, scene, 1024, 0.72)
      void lettersReady()
    }
    const later = setTimeout(light, 5000)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.35 }))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    scene.add(floor)

    const fit = (): void => {
      const w = el.clientWidth || 1
      const h = el.clientHeight || 1
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      overTray(camera)
      camera.updateProjectionMatrix()
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)

    const queue: DiceThrow[] = []
    let playing: Playing | null = null

    const startNext = (): void => {
      const t = queue.shift()
      if (!t) return
      light()
      const dice = t.dice.map((d) => {
        const die = makeDie(d.kind, d.variant, lookOnTable(t.who, d))
        scene.add(die.group)
        return die
      })
      // The first throw of a look takes a moment to prepare: do that before the clock starts, not in mid-air.
      renderer.compile(scene, camera)
      for (const d of dice) d.group.visible = false
      // Faster when more throws are waiting.
      const speed = SPEED * (queue.length ? 2 : 1)
      playing = { t, dice, start: performance.now(), rested: null, ...timesOf(t.segments, t.fps), speed, wet: t.dice.some((d) => lookOnTable(t.who, d).core) }
      clatter(t, speed)
      frames = 0
      el.dataset.state = 'rolling'
    }

    const finish = (p: Playing): void => {
      // Check the 3D view agrees with the physics' answer.
      const read: number[] = []
      p.t.dice.forEach((d, i) => {
        let q: Quat | null = null
        for (const s of p.t.segments) {
          const slot = s.dice.indexOf(i)
          if (slot >= 0) {
            const f = s.frames[s.frames.length - 1]
            q = [f[slot * 7 + 3], f[slot * 7 + 4], f[slot * 7 + 5], f[slot * 7 + 6]]
          }
        }
        read.push(q ? readDie(d.kind, q).value : NaN)
      })
      el.dataset.lastValues = read.join(',')
      el.dataset.expectedValues = p.t.values.join(',')
      settle(p.t)
    }

    const clear = (p: Playing): void => {
      for (const d of p.dice) {
        scene.remove(d.group)
        d.look.dispose()
      }
    }

    let frames = 0
    /** A very big throw on a slow PC: draw it a little coarser rather than let it stutter. */
    const keepUp = (p: Playing, now: number): void => {
      frames++
      if (frames < 20 || (p.dice.length < 12 && !p.wet)) return
      const ms = (now - p.start) / frames
      const ratio = renderer.getPixelRatio()
      if (ms > 28 && ratio > 0.8) {
        renderer.setPixelRatio(Math.max(0.75, ratio * 0.7))
        fit()
      }
      el.dataset.frameMs = ms.toFixed(1)
      frames = Number.NEGATIVE_INFINITY
    }

    let raf = 0
    const tick = (now: number): void => {
      raf = requestAnimationFrame(tick)
      if (!playing && queue.length) startNext()
      const p = playing
      if (!p) return
      const t = (Math.max(0, now - p.start) * p.speed) / 1000
      poseDice(p.dice, p.t.segments, p.starts, t, p.t.fps)
      for (const d of p.dice) d.look.time(now / 1000, d.group)
      keepUp(p, now)
      if (p.rested === null && t >= p.end) {
        p.rested = now
        finish(p)
      }
      if (p.rested !== null) {
        const gone = ((now - p.rested) * (queue.length ? 2 : 1) - HOLD_MS) / FADE_MS
        if (gone >= 1) {
          clear(p)
          playing = null
          el.dataset.state = 'idle'
          if (renderer.getPixelRatio() !== sharp) {
            renderer.setPixelRatio(sharp)
            fit()
          }
        } else if (gone > 0) for (const d of p.dice) d.look.fade(1 - gone)
      }
      renderer.render(scene, camera)
    }
    raf = requestAnimationFrame(tick)

    const off = window.tabletop.onDiceThrow((t) => {
      if (!animate.current) {
        el.dataset.lastValues = t.values.join(',')
        el.dataset.expectedValues = t.values.join(',')
        clatter(t, 2)
        settle(t)
        return
      }
      queue.push(t)
    })
    el.dataset.state = 'idle'

    return () => {
      off()
      cancelAnimationFrame(raf)
      ro.disconnect()
      clearTimeout(later)
      unlight?.()
      renderer.dispose()
      el.removeChild(renderer.domElement)
    }
  }, [])

  return <div className="dice-overlay" ref={host} data-testid="dice-overlay" />
}
