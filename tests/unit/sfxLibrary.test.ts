import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { runStep, checkStepFull, StepSchema, type Step } from '../../src/main/steps'
import type { Presenter } from '../../src/main/stage'
import type { StageCue } from '../../src/shared/stage'
import type { DiceThrow } from '../../src/shared/ipc'
import { SoundLibrary, findLibraryRoot, libraryUrl } from '../../src/main/soundLibrary'
import { LIBRARY, normaliseGain, stepSound, surfaceAt, surfaceOfFill } from '../../src/shared/sfxLibrary'
import { AMBIENCE, SFX } from '../../src/shared/audio'
import { sceneView, TokenSchema } from '../../src/shared/scene'
import { SYSTEMS, tempCampaign } from './helpers'

/** A fake pack: every file the catalogue names, as a tiny file, in "<pack>/OGG Files". */
async function fakePack(base: string, only?: (rel: string) => boolean): Promise<string> {
  const ogg = path.join(base, 'Fantasy SFX Pack By TomMusic', 'OGG Files')
  for (const e of Object.values(LIBRARY))
    for (const f of e.files) {
      if (only && !only(f)) continue
      await mkdir(path.dirname(path.join(ogg, f)), { recursive: true })
      await writeFile(path.join(ogg, f), 'x')
    }
  return ogg
}

describe('the sound effects catalogue', () => {
  it('names each file once per entry, with a group and a kind, and stand-ins that exist (and 3 more)', () => {
    // names each file once per entry, with a group and a kind, and stand-ins that exist
    for (const [name, e] of Object.entries(LIBRARY)) {
      expect(name).toMatch(/^[a-z0-9][a-z0-9-]*$/)
      expect(e.files.length, name).toBeGreaterThan(0)
      expect(new Set(e.files).size, name).toBe(e.files.length)
      for (const f of e.files) expect(f, name).toMatch(/^(SFX|BGS Loops)\/.+\.ogg$/)
      if (e.kind === 'ambience') expect(e.gain, name).toBeGreaterThan(0)
      // A stand-in must be a built-in of the same kind.
      if (e.fallback) expect(e.kind === 'sfx' ? SFX[e.fallback] : AMBIENCE[e.fallback], `${name} -> ${e.fallback}`).toBeDefined()
      // A library-only name needs a stand-in, except the menu, footsteps and horse sounds (silent without the library).
      if (!SFX[name] && !AMBIENCE[name] && !['menu', 'footsteps', 'horse', 'work'].includes(e.group)) expect(e.fallback, name).toBeDefined()
    }
    // Built-ins it takes over keep their kind.
    for (const n of ['sword-hit', 'bow', 'arrow-hit', 'door-open', 'door-close', 'frost', 'fire-whoosh']) expect(LIBRARY[n].kind).toBe('sfx')
    for (const n of ['forest-day', 'forest-night', 'rain', 'storm', 'sea-shore', 'cave-drips']) expect(LIBRARY[n].kind).toBe('ambience')

    // reads the ground under a square: floor and water areas over the background
    {
      const scene = {
        background: 'grass',
        shapes: [
          { type: 'rect', from: 'B2', to: 'D4', fill: 'planks' },
          { type: 'circle', center: 'C3', radius: 0.5, kind: 'water', fill: 'water' },
          { type: 'rect', from: 'F1', to: 'F9', kind: 'wall', fill: 'stone' },
          { type: 'polygon', points: ['H1', 'K1', 'K4'], fill: 'cobble' }
        ]
      }
      expect(surfaceAt(scene, 'A1')).toBe('dirt')
      expect(surfaceAt(scene, 'B2')).toBe('wood')
      expect(surfaceAt(scene, 'C3')).toBe('water')
      expect(surfaceAt(scene, 'F2')).toBe('dirt') // walls don't count
      expect(surfaceAt(scene, 'J2')).toBe('stone')
      expect(surfaceAt({}, 'A1')).toBe('stone')
      expect(surfaceOfFill('#123456')).toBeNull()
      expect(stepSound('wood', {})).toBe('step-wood-walk')
      expect(stepSound('stone', { mail: true, running: true })).toBe('step-stone-mail-run')
      expect(stepSound('wood', { mounted: true })).toBe('hoof-stone-trot')
      expect(stepSound('water', { mounted: true, running: true })).toBe('hoof-water-gallop')
      for (const s of ['dirt', 'stone', 'wood', 'water'] as const)
        for (const o of [{}, { mail: true }, { running: true }, { mounted: true }, { mounted: true, running: true }]) expect(LIBRARY[stepSound(s, o)], `${s} ${JSON.stringify(o)}`).toBeDefined()
    }

    // levels one-shots by measurement, never past -1 dBFS peaks
    // A quiet sword hit (loudest 100 ms -29 dB, peak -4.4) can only come up 3.4 dB.
    expect(normaliseGain(-29.3, -4.4, 'weapons')).toBeCloseTo(10 ** (3.4 / 20), 2)
    // A loud spell comes down to its level.
    expect(normaliseGain(-14, -2.6, 'spells')).toBeCloseTo(10 ** (-6 / 20), 2)
    // Footsteps sit lower than weapons.
    expect(normaliseGain(-34, -20, 'footsteps')).toBeLessThan(normaliseGain(-34, -20, 'weapons'))

    // tokens tell the window what their steps sound like, without giving away their AC
    {
      const base = { id: 'a', name: 'A', owner: 'gm', cell: 'B2' }
      const v = (extra: object) => sceneView({ id: 's', name: 's', grid: { cols: 5, rows: 5 }, map: [], tokens: [TokenSchema.parse({ ...base, ...extra })] } as never).tokens[0]
      expect(v({}).steps).toBeUndefined()
      expect(v({ mount: { kind: 'horse' } }).steps).toBe('hooves')
      expect(v({ ac: 18 }).steps).toBe('mail')
      expect((v({ ac: 18 }) as unknown as Record<string, unknown>).ac).toBeUndefined()
    }
  })
})

describe('finding the pack and serving its files', () => {
  let dir: string
  let cleanup: () => Promise<void>
  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
  })
  afterEach(async () => cleanup())

  it('finds the pack in the Solo Tabletop folder and only serves files inside it', async () => {
    const base = path.join(dir, '..', 'SoloRoot')
    await mkdir(path.join(base, 'Campaigns'), { recursive: true })
    await mkdir(path.join(base, 'Audio'), { recursive: true })
    expect(await findLibraryRoot(base)).toBeNull()
    const ogg = await fakePack(base)
    expect(await findLibraryRoot(base)).toBe(ogg)
    const lib = await SoundLibrary.open(ogg)
    expect(lib.size).toBe(Object.keys(LIBRARY).length)
    expect(lib.fileFor('SFX/Spells/Fireball 1.ogg')).toMatch(/Fireball 1\.ogg$/)
    expect(lib.fileFor('../../secret.ogg')).toBeNull()
    expect(lib.fileFor('SFX/Spells/notes.txt')).toBeNull()
    expect(libraryUrl('SFX/Spells/Fireball 1.ogg')).toBe('tabletop-audio://lib/SFX/Spells/Fireball%201.ogg')
    const view = lib.view()!
    expect(view['sword-hit'].urls).toHaveLength(3)
    expect(view['forest-night'].gain).toBeGreaterThan(1)
    lib.on = false
    expect(lib.view()).toBeNull()
    expect(lib.entry('sword-hit')).toBeNull()
  })

  it('keeps only the names whose files are there', async () => {
    const ogg = await fakePack(path.join(dir, '..', 'Part'), (f) => f.startsWith('SFX/Spells/'))
    const lib = await SoundLibrary.open(ogg)
    expect(lib.entry('fireball')).not.toBeNull()
    expect(lib.entry('sword-hit')).toBeNull()
  })
})

// ------------------------------------------------------------------ on the table

function fakeWindow() {
  const shown: StageCue[] = []
  let table: Table | null = null
  const presenter: Presenter = {
    visible: () => true,
    show: (cue) => {
      shown.push(cue)
      setTimeout(() => table?.stage.ack(cue.id), 2)
    }
  }
  return { shown, presenter, attach: (t: Table) => (table = t) }
}

describe('library sounds at the table', () => {
  let dir: string
  let cleanup: () => Promise<void>
  let table: Table
  let win: ReturnType<typeof fakeWindow>
  let lib: SoundLibrary

  const play = async (step: Step): Promise<string> => {
    const s = StepSchema.parse(step)
    await checkStepFull(table, s)
    return table.stage.single((id) => runStep(table, s, id))
  }

  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    lib = await SoundLibrary.open(await fakePack(path.join(dir, '..', 'Pack')))
    win = fakeWindow()
    table = await Table.open(dir, { rng: seededRng(5), systemsDir: SYSTEMS, stage: { presenter: win.presenter, gapMs: 0 }, soundLibrary: () => lib })
    win.attach(table)
    table.on('throw', (t: DiceThrow) => t.cueId && setTimeout(() => table.stage.ack(t.cueId!), 2))
  })
  afterEach(async () => {
    await table.close()
    await cleanup()
  })

  const lastSound = () => {
    const c = win.shown.filter((x) => x.kind === 'sound').pop()!
    return c.kind === 'sound' ? c.sounds[0] : null
  }

  it('plays library sounds by name, over built-ins of the same name; synth: plays the built-in', async () => {
    await play({ type: 'sound', sound: 'sword-hit' })
    let s = lastSound()!
    expect(s.ref).toBe('sword-hit')
    expect('url' in s.source && s.source.url).toMatch(/^tabletop-audio:\/\/lib\/SFX\/Attacks\/Sword%20Attacks%20Hits%20and%20Blocks\/Sword%20Impact%20Hit%20[123]\.ogg$/)
    expect('url' in s.source && s.source.group).toBe('weapons')
    await play({ type: 'sound', sound: 'synth:sword-hit' })
    s = lastSound()!
    expect('recipe' in s.source).toBe(true)
    await play({ type: 'sound', sound: 'portcullis', label: 'a portcullis grinds up' })
    expect(lastSound()!.label).toBe('Portcullis')
    // Loops are for set_ambience, not play_sound.
    await expect(play({ type: 'sound', sound: 'waterfall' })).rejects.toThrow(/set_ambience/)
  })

  it('ambience loops play from the library at their measured level, and come back after a restart', async () => {
    await play({ type: 'ambience', sound: 'forest-night-rain' })
    const a = table.view().audio.ambience!
    expect(a.label).toBe('Forest at night, rain')
    expect('url' in a.source && a.source.gain).toBeCloseTo(2.51)
    await play({ type: 'ambience', sound: 'cave-drips' })
    expect('url' in table.view().audio.ambience!.source).toBe(true)
    await table.close()
    table = await Table.open(dir, { systemsDir: SYSTEMS, stage: { presenter: win.presenter, gapMs: 0 }, soundLibrary: () => lib })
    expect(table.view().audio.ambience?.ref).toBe('cave-drips')
    expect('url' in table.view().audio.ambience!.source).toBe(true)
  })

  it('with the library off, names fall back to the built-ins', async () => {
    lib.on = false
    await play({ type: 'sound', sound: 'arrow-blocked' })
    expect('recipe' in lastSound()!.source).toBe(true)
    await play({ type: 'ambience', sound: 'forest-night-rain' })
    expect('recipe' in table.view().audio.ambience!.source).toBe(true)
    await expect(play({ type: 'sound', sound: 'horse-snort' })).rejects.toThrow(/switched off/)
  })

  it('attacks: a hit lands, a miss glances off or is parried', async () => {
    await play({ type: 'effect', preset: 'arrow', from: 'Mira', to: 'Bandit' })
    let fx = win.shown.filter((c) => c.kind === 'effect').pop()!
    expect(fx.kind === 'effect' && fx.hitSound?.ref).toBe('arrow-hit')
    await play({ type: 'effect', preset: 'arrow', from: 'Mira', to: 'Bandit', miss: true })
    fx = win.shown.filter((c) => c.kind === 'effect').pop()!
    expect(fx.kind === 'effect' && fx.hitSound?.ref).toBe('arrow-blocked')
    await play({ type: 'effect', preset: 'slash', from: 'Mira', to: 'Bandit', miss: true })
    fx = win.shown.filter((c) => c.kind === 'effect').pop()!
    expect(fx.kind === 'effect' && fx.sound?.ref).toBe('sword-parry')
    await play({ type: 'effect', preset: 'fireball', from: 'Mira', to: 'Bandit' })
    fx = win.shown.filter((c) => c.kind === 'effect').pop()!
    expect(fx.kind === 'effect' && fx.sound?.ref).toBe('fireball')
  })
})
