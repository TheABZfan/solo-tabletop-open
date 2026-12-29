import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { Table } from '../../src/main/table'
import { seededRng } from '../../src/main/dicePhysics'
import { runStep, checkStepFull, StepSchema, type Step } from '../../src/main/steps'
import type { Presenter } from '../../src/main/stage'
import type { StageCue } from '../../src/shared/stage'
import type { DiceThrow } from '../../src/shared/ipc'
import { AMBIENCE, MUSIC, MUSIC_SETS, MUSIC_TITLES, musicSetOf, musicTracksOf, stepTrack, SFX, SoundRecipeSchema, placeSound, scaleMidi, noteMidi, sfxDuration, parseRhythm } from '../../src/shared/audio'
import { audioFileForUrl, audioUrl, listAudioFiles, resolveAudioPath } from '../../src/main/audio'
import { cardMusic, musicAfterFight, musicForFight, musicForPrompt } from '../../src/main/autoMusic'
import { writeCard } from '../../src/main/places'
import { RecordedMusic } from '../../src/main/recordedMusic'
import { SYSTEMS, tempCampaign } from './helpers'

describe('sound recipes', () => {
  it('every built-in recipe is valid, and each kind is where it belongs (and 4 more)', () => {
    // every built-in recipe is valid, and each kind is where it belongs
    for (const [name, r] of Object.entries(SFX)) {
      expect(SoundRecipeSchema.safeParse(r).success, name).toBe(true)
      expect(r.kind).toBe('sfx')
      expect(sfxDuration(r), name).toBeGreaterThan(0.01)
      expect(sfxDuration(r), name).toBeLessThan(12)
    }
    for (const [name, r] of Object.entries(AMBIENCE)) {
      expect(SoundRecipeSchema.safeParse(r).success, name).toBe(true)
      for (const l of r.layers) if (l.type === 'scatter' && typeof l.sound === 'string') expect(SFX[l.sound], `${name} uses ${l.sound}`).toBeDefined()
    }
    for (const [name, r] of Object.entries(MUSIC)) {
      expect(SoundRecipeSchema.safeParse(r).success, name).toBe(true)
      expect(r.parts.some((p) => p.role === 'melody' || p.role === 'arp' || p.role === 'pad'), name).toBe(true)
    }

    // has at least ten different, titled tracks for every music set
    {
      expect(MUSIC_SETS.map((m) => m.name)).toEqual(
        expect.arrayContaining(['tavern', 'town', 'travel', 'exploration', 'mystery', 'tension', 'combat', 'boss', 'victory', 'sorrow', 'rest', 'dungeon', 'sacred'])
      )
      const seen = new Set<string>()
      for (const set of MUSIC_SETS) {
        expect(set.tracks.length, set.name).toBeGreaterThanOrEqual(10)
        for (const t of set.tracks) {
          expect(MUSIC[t], t).toBeDefined()
          expect(MUSIC_TITLES[t], t).toBeTruthy()
          // No two tracks share a tune (key, mode, tempo, chords and seed together).
          const r = MUSIC[t]
          const sig = JSON.stringify([r.key, r.mode, r.tempo, r.progression, r.seed])
          expect(seen.has(sig), t).toBe(false)
          seen.add(sig)
        }
      }
      expect(new Set(Object.values(MUSIC_TITLES)).size).toBe(Object.keys(MUSIC_TITLES).length)
    }

    // has twenty tracks for tavern, town, combat and boss, the new ten with new instruments
    {
      const fresh = ['fiddle', 'whistle', 'accordion', 'dulcimer', 'brass', 'staccato', 'taiko', 'tambourine']
      for (const name of ['tavern', 'town', 'combat', 'boss']) {
        const set = MUSIC_SETS.find((m) => m.name === name)!
        expect(set.tracks.length, name).toBe(20)
        for (const t of set.tracks.slice(10)) {
          expect(SoundRecipeSchema.safeParse(MUSIC[t]).success, t).toBe(true)
          expect(MUSIC[t].parts.some((p) => fresh.includes(p.instrument)), t).toBe(true)
        }
      }
      // The older tracks keep their names.
      expect(MUSIC_TITLES['combat-1']).toBe('Steel Drawn')
      expect(MUSIC_TITLES['combat-10']).toBe('No Quarter')
    }

    // accepts the newer music options: exotic scales, pedal arpeggios and section-only parts
    {
      const r = {
        kind: 'music',
        tempo: 110,
        beats: 5,
        key: 'E',
        mode: 'hungarian-minor',
        progression: [1, 6],
        parts: [
          { role: 'arp', instrument: 'staccato', arp: 'pedal', rhythm: 'xxxxxxxxxx' },
          { role: 'pad', instrument: 'choir', only: 'B' },
          { role: 'drum', instrument: 'taiko', rhythm: 'x.x.o.t...' }
        ]
      }
      expect(SoundRecipeSchema.safeParse(r).success).toBe(true)
      expect(SoundRecipeSchema.safeParse({ ...r, mode: 'phrygian-dominant' }).success).toBe(true)
      expect(SoundRecipeSchema.safeParse({ ...r, parts: [{ role: 'pad', instrument: 'choir', only: 'E' }] }).success).toBe(false)
      expect(scaleMidi('E', 'phrygian-dominant', 4, 2)).toBe(scaleMidi('E', 'major', 4, 2))
      expect(scaleMidi('A', 'hungarian-minor', 4, 3) - scaleMidi('A', 'hungarian-minor', 4, 0)).toBe(6)
    }

    // names the field when a recipe is wrong
    {
      const bad = SoundRecipeSchema.safeParse({ kind: 'sfx', layers: [{ type: 'tone', freq: 'H9', decay: 1 }] })
      expect(bad.success).toBe(false)
      expect(JSON.stringify(bad.error!.issues)).toContain('Use a note like')
      expect(SoundRecipeSchema.safeParse({ kind: 'music', tempo: 90, key: 'D', mode: 'dorian', progression: [1, 4], parts: [{ role: 'drum', instrument: 'drum', rhythm: 'x.q.' }] }).success).toBe(false)
    }
  })

  it('notes, scales and rhythms; places sounds: left and right, quieter with distance', () => {
    // notes, scales and rhythms
    expect(noteMidi('C4')).toBe(60)
    expect(noteMidi('A4')).toBe(69)
    expect(noteMidi('Bb2')).toBe(46)
    expect(scaleMidi('D', 'dorian', 4, 0)).toBe(62)
    expect(scaleMidi('D', 'dorian', 4, 2)).toBe(65)
    expect(scaleMidi('D', 'dorian', 4, 7)).toBe(74)
    expect(scaleMidi('A', 'minor', 3, -1)).toBe(55)
    expect(parseRhythm('x..x | x-x.')).toEqual(['x..x', 'x-x.'])
    expect(parseRhythm(undefined, 4)).toEqual(['x---'])

    // places sounds: left and right, quieter with distance
    {
      expect(placeSound({ x: 5, y: 5 }, null)).toEqual({ pan: 0, gain: 1 })
      expect(placeSound({ x: 6, y: 5 }, { x: 5, y: 5 }).gain).toBe(1)
      const left = placeSound({ x: 0, y: 5 }, { x: 10, y: 5 })
      expect(left.pan).toBe(-1)
      expect(left.gain).toBeLessThan(0.5)
      expect(placeSound({ x: 100, y: 5 }, { x: 0, y: 5 }).gain).toBe(0.2)
    }
  })
})

describe("The player's audio folder", () => {
  let root: string
  let folder: string
  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'tabletop-audio-'))
    folder = path.join(root, 'Audio')
    await mkdir(path.join(folder, 'Music', 'Combat'), { recursive: true })
    await writeFile(path.join(folder, 'Music', 'Combat', 'drums.mp3'), 'x')
    await writeFile(path.join(folder, 'rain loop.ogg'), 'x')
    await writeFile(path.join(folder, 'notes.txt'), 'x')
    await writeFile(path.join(root, 'secret.mp3'), 'x')
  })
  afterEach(() => rm(root, { recursive: true, force: true }))

  it('lists audio files with folder tags', async () => {
    const files = await listAudioFiles(folder)
    expect(files.map((f) => f.path)).toEqual(['Music/Combat/drums.mp3', 'rain loop.ogg'])
    expect(files[0].tags).toEqual(['music', 'combat'])
  })

  it('only serves audio files inside the folder', async () => {
    expect(resolveAudioPath(folder, 'Music/Combat/drums.mp3')).toBeTruthy()
    expect(resolveAudioPath(folder, '../secret.mp3')).toBeNull()
    expect(resolveAudioPath(folder, 'notes.txt')).toBeNull()
    expect(resolveAudioPath(folder, 'C:/Windows/win.mp3')).toBeNull()
    expect(audioFileForUrl(folder, audioUrl('rain loop.ogg'))).toBeTruthy()
    expect(audioFileForUrl(folder, 'tabletop-audio://file/..%2Fsecret.mp3')).toBeNull()
    expect(audioFileForUrl(folder, 'tabletop-asset://campaign/rain%20loop.ogg')).toBeNull()
    expect(audioFileForUrl(null, audioUrl('rain loop.ogg'))).toBeNull()
    // A link (junction on Windows) out of the folder is refused.
    try {
      await symlink(root, path.join(folder, 'out'), 'junction')
      expect(resolveAudioPath(folder, 'out/secret.mp3')).toBeNull()
    } catch {
      // links not allowed here; nothing to check
    }
  })
})

// ------------------------------------------------------------------ the table's sound desk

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

describe('the sound desk', () => {
  let dir: string
  let cleanup: () => Promise<void>
  let table: Table
  let win: ReturnType<typeof fakeWindow>
  let folder: string

  const play = async (step: Step): Promise<string> => {
    const s = StepSchema.parse(step)
    await checkStepFull(table, s)
    return table.stage.single((id) => runStep(table, s, id))
  }
  const lines = (): string[] => table.view().log.map((l) => l.text)

  beforeEach(async () => {
    ;({ dir, cleanup } = await tempCampaign())
    folder = path.join(dir, '..', 'Audio')
    await mkdir(folder, { recursive: true })
    await writeFile(path.join(folder, 'battle.ogg'), 'x')
    win = fakeWindow()
    table = await Table.open(dir, { rng: seededRng(5), systemsDir: SYSTEMS, stage: { presenter: win.presenter, gapMs: 0 }, audioDir: () => folder })
    win.attach(table)
    table.on('throw', (t: DiceThrow) => t.cueId && setTimeout(() => table.stage.ack(t.cueId!), 2))
  })
  afterEach(async () => {
    await table.close()
    await cleanup()
  })

  it('ambience and music change as steps, are logged, and come back after a restart', async () => {
    expect(await play({ type: 'ambience', sound: 'tavern' })).toContain('"Tavern"')
    await play({ type: 'music', sound: 'file:battle.ogg', volume: 0.5 })
    const v = table.view().audio
    expect(v.ambience?.ref).toBe('tavern')
    expect(v.music && 'url' in v.music.source && v.music.source.url).toBe('tabletop-audio://file/battle.ogg')
    expect(lines()).toEqual(expect.arrayContaining(['Ambience: Tavern.', 'Music: Battle.']))
    expect(win.shown.filter((c) => c.kind === 'audio')).toHaveLength(2)
    // Same again: nothing happens, no log line.
    const n = lines().length
    expect(await play({ type: 'ambience', sound: 'tavern' })).toContain('already')
    expect(lines().length).toBe(n)
    await table.close()
    table = await Table.open(dir, { systemsDir: SYSTEMS, stage: { presenter: win.presenter, gapMs: 0 }, audioDir: () => folder })
    expect(table.view().audio.music?.ref).toBe('file:battle.ogg')
    expect(table.describe()).toContain('music "Battle"')
  })

  it("The player's music picker plays a track, tells the GM, and Keep my pick holds off the GM", async () => {
    await table.playerMusic('combat-3')
    expect(table.view().audio.music?.ref).toBe('combat-3')
    expect(table.events.history(5).at(-1)?.text).toMatch(/chose the music: ".+" \(combat-3\)/)
    // Not on the story log: it's a table setting.
    expect(lines().some((l) => l.includes(MUSIC_TITLES['combat-3']))).toBe(false)
    await table.playerHoldMusic(true)
    expect(table.view().audio.musicHeld).toBe(true)
    expect(table.describe()).toContain('Keep my pick')
    expect(await play({ type: 'music', sound: 'tavern' })).toContain('Music not changed')
    expect(await play({ type: 'stop_audio', channel: 'music' })).toContain('Music not changed')
    expect(table.view().audio.music?.ref).toBe('combat-3')
    // A bad name is still reported to the GM.
    await expect(play({ type: 'music', sound: 'no-such-tune' })).rejects.toThrow(/no sound/)
    // The player can still change it, and it all comes back after a restart.
    await table.playerMusic('rest-2')
    await table.close()
    table = await Table.open(dir, { systemsDir: SYSTEMS, stage: { presenter: win.presenter, gapMs: 0 }, audioDir: () => folder })
    expect(table.view().audio.music?.ref).toBe('rest-2')
    expect(table.view().audio.musicHeld).toBe(true)
    await table.playerHoldMusic(false)
    expect(table.events.history(1)[0].text).toMatch(/Keep my pick" off/)
    await play({ type: 'music', sound: 'tavern-4' })
    expect(table.view().audio.music?.ref).toBe('tavern-4')
    await table.playerMusic(null)
    expect(table.view().audio.music).toBeNull()
    expect(await table.audio.ownMusic()).toEqual([{ ref: 'file:battle.ogg', label: 'Battle', group: 'file' }])
  })

  it('stepping through a set wraps round at the ends', () => {
    const list = musicTracksOf('combat').map((t) => t.ref)
    expect(list).toHaveLength(20)
    expect(musicTracksOf('combat')[0].label).toBe(MUSIC_TITLES['combat-1'])
    expect(stepTrack(list, 'combat-3', 1)).toBe('combat-4')
    expect(stepTrack(list, 'combat-10', 1)).toBe('combat-11')
    expect(stepTrack(list, 'combat-1', -1)).toBe('combat-20')
    expect(stepTrack(list, 'combat-20', 1)).toBe('combat-1')
    expect(stepTrack(list, 'rest-2', 1)).toBe('combat-1')
    expect(stepTrack(list, null, -1)).toBe('combat-20')
    expect(stepTrack(musicTracksOf('tavern').map((t) => t.ref), 'tavern-jig', 1)).toBe('tavern-2')
    expect(stepTrack([], 'x', 1)).toBeNull()
  })

  it('a set name picks a fresh track, keeps one already playing, and old names still work', async () => {
    let n = 0
    table.audio.random = () => (n++ * 0.37) % 1
    const heard: string[] = []
    for (let i = 0; i < 5; i++) {
      await play({ type: 'music', sound: 'combat' })
      heard.push(table.view().audio.music!.ref)
      // Asking for the set again while one of its tracks plays changes nothing.
      expect(await play({ type: 'music', sound: 'combat' })).toContain('already')
      expect(table.view().audio.music!.ref).toBe(heard[i])
      await play({ type: 'music', sound: 'rest' })
    }
    expect(new Set(heard).size).toBe(5)
    for (const h of heard) expect(h).toMatch(/^combat-([1-9]|1[0-9]|20)$/)
    expect(lines()).toContain(`Music: ${MUSIC_TITLES[heard[0]]}.`)
    await play({ type: 'music', sound: 'tavern-jig' })
    expect(table.view().audio.music!.ref).toBe('tavern-1')
    await play({ type: 'music', sound: 'boss-7' })
    expect(table.view().audio.music!.label).toBe(MUSIC_TITLES['boss-7'])
    // "tavern" is an ambience too: each channel gets its own kind.
    await play({ type: 'ambience', sound: 'tavern' })
    expect(table.view().audio.ambience!.ref).toBe('tavern')
    await play({ type: 'music', sound: 'tavern' })
    expect(table.view().audio.music!.ref).toMatch(/^tavern-\d+$/)
  })

  it('the music follows the story by itself: places, travel, nights and fights, but never over a choice', async () => {
    const set = () => musicSetOf(table.view().audio.music?.ref ?? '')
    const says = () => musicForPrompt(table)
    for (const [id, layout] of [['inn', 'tavern-inside'], ['lane', 'street'], ['chapel', 'temple-inside'], ['odd', 'blank']] as const) await writeCard(table, { id, name: id, art: { layout } })
    const show = (id: string) => play({ type: 'view', view: 'card', id })

    expect(await show('inn')).toContain('play_music')
    expect(set()).toBe('tavern')
    await show('lane')
    expect(set()).toBe('town')
    // A picture that says nothing changes nothing.
    await show('odd')
    expect(set()).toBe('town')
    // The GM's choice for the moment holds for the places of that turn, and gives way after the player's next message.
    await play({ type: 'music', sound: 'sorrow' })
    await show('chapel')
    expect(set()).toBe('sorrow')
    says()
    await show('inn')
    expect(set()).toBe('tavern')

    // A fight brings its music, places don't break it, and what was there before comes back.
    expect(await musicForFight(table)).toContain('skirmish')
    await table.initiativeStart([{ name: 'Rat', init: 10 }])
    expect(set()).toBe('combat')
    says()
    await show('lane')
    expect(set()).toBe('combat')
    await table.initiativeEnd()
    await musicAfterFight(table)
    expect(set()).toBe('tavern')
    // The GM can name both, and music that is no fight music any more is left alone.
    await musicForFight(table, 'boss')
    expect(set()).toBe('boss')
    await musicAfterFight(table, 'victory')
    expect(set()).toBe('victory')
    expect(await musicAfterFight(table)).toBe('')

    // Unchanged for five messages: the GM is asked, once.
    expect([1, 2, 3, 4, 5, 6].map(() => says() !== null)).toEqual([false, false, false, false, true, false])

    // The player's own pick lasts for the scene; Keep my pick and turning it off last until he says.
    await table.playerMusic('rest-2')
    await show('chapel')
    expect(set()).toBe('sacred')
    await table.playerHoldMusic(true)
    await show('inn')
    expect(await musicForFight(table)).toBe('')
    expect(set()).toBe('sacred')
    await table.playerHoldMusic(false)
    await table.playerMusic(null)
    await show('lane')
    expect(table.view().audio.music).toBeNull()

    // Night and shady places reach the words for the tags; ruins and fires have their own mood.
    expect(cardMusic({ art: { layout: 'tavern-inside', flavour: 'shady' } }, 'night')).toBe('tavern: night, shady')
    expect(cardMusic({ art: { layout: 'street', damage: 'burning' } })).toBe('tension')
  })

  it('with the recorded music there, the GM plays only that, by set or by tags; the original music is left to the player', async () => {
    const music = path.join(dir, '..', 'Music')
    const track = (slug: string, title: string, tags: string[]) => ({ slug, title, about: 'fiddle, war drums', tags, seconds: 150 })
    const sets = [
      { name: 'combat', use: 'hard fights', tracks: [track('clash-at-sea', 'Clash at Sea', ['fast', 'ship battle', 'pirates']), track('red-morning', 'Red Morning', ['raid', 'orcs']), track('gone', 'Gone', []), ...['a', 'b', 'c'].map((n) => track(n, n.toUpperCase(), ['orcs']))] },
      { name: 'skirmish', use: 'small fights', tracks: [track('rats', 'Rats', ['vermin', 'sewer'])] }
    ]
    for (const s of sets) {
      await mkdir(path.join(music, s.name), { recursive: true })
      for (const t of s.tracks) if (t.slug !== 'gone') await writeFile(path.join(music, s.name, `${t.slug}.ogg`), 'x')
    }
    await writeFile(path.join(music, 'music.json'), JSON.stringify({ schemaVersion: 1, sets }))
    const now = () => table.view().audio.music!

    // Without it, a set only the recorded music has, or words after a set, still find the original music.
    await play({ type: 'music', sound: 'skirmish: vermin' })
    expect(now().ref).toMatch(/^combat-\d+$/)
    await play({ type: 'music', sound: 'metal: dragon' })
    expect(now().ref).toMatch(/^boss-\d+$/)
    await play({ type: 'music', sound: 'combat-3' })
    await table.close()

    const rec = (await RecordedMusic.open(music))!
    expect(rec.set('combat')!.tracks).toHaveLength(5) // a track whose file is missing is left out
    expect(rec.fileFor('combat/red-morning.ogg')).toBe(path.join(music, 'combat', 'red-morning.ogg'))
    expect(rec.fileFor('combat/../music.json')).toBeNull()
    expect(JSON.stringify(rec.sets)).not.toContain('pirates') // the tags are the GM's, not in the player's list
    table = await Table.open(dir, { systemsDir: SYSTEMS, stage: { presenter: win.presenter, gapMs: 0 }, audioDir: () => folder, recordedMusic: () => rec })
    win.attach(table)
    // The GM's old track comes back as a new one of its set, and so do old names later on.
    expect(now().ref).toMatch(/^music:combat\//)
    await play({ type: 'music', sound: 'rest-2' })
    expect(now().ref).toBe('rest-2') // no such recorded set here: better the old music than none
    // Tags, titles, a set of its own for small fights, and every set at once.
    for (const [ask, ref] of [['combat: a ship battle with pirates', 'combat/clash-at-sea'], ['Red Morning', 'combat/red-morning'], ['skirmish', 'skirmish/rats'], ['combat: ship pirate', 'combat/clash-at-sea'], ['any: sewers, vermin', 'skirmish/rats']]) {
      await play({ type: 'music', sound: ask })
      expect(now().ref, ask).toBe(`music:${ref}`)
      expect(await play({ type: 'music', sound: ask }), ask).toContain('already')
    }
    expect(now().source).toEqual({ url: 'tabletop-audio://music/skirmish/rats.ogg' })
    await expect(table.audio.saveRecipe('my-tune', MUSIC['combat-3'])).rejects.toThrow(/recorded sets/)

    // A track that ends goes on to another of its set, quietly; a late or repeated message does nothing.
    await play({ type: 'music', sound: 'combat' })
    const first = now()
    const log = lines().length
    await table.musicEnded(first.key)
    expect(now().ref).toMatch(/^music:combat\//)
    expect(now().ref).not.toBe(first.ref)
    const second = now()
    await table.musicEnded(first.key)
    expect(now()).toEqual(second)
    expect(lines()).toHaveLength(log)

    // The player can still pick an original track, and it survives a restart.
    await table.playerMusic('combat-3')
    expect(now().ref).toBe('combat-3')
    expect(await play({ type: 'music', sound: 'combat' })).toContain('already')
    await table.close()
    table = await Table.open(dir, { systemsDir: SYSTEMS, stage: { presenter: win.presenter, gapMs: 0 }, audioDir: () => folder, recordedMusic: () => rec })
    win.attach(table)
    expect(now().ref).toBe('combat-3')
    await table.playerMusic('music:combat/a')
    // Loop: the same track again, also after the GM changes the music.
    await table.playerMusicMode({ loop: true })
    const kept = now()
    await table.musicEnded(kept.key)
    expect(now().ref).toBe(kept.ref)
    expect(now().key).not.toBe(kept.key)
    // Shuffle off: the order of the list, at the end of a track and with the buttons. Both switches come back after a restart.
    await table.playerMusicMode({ loop: false, shuffle: false })
    await table.close()
    table = await Table.open(dir, { systemsDir: SYSTEMS, stage: { presenter: win.presenter, gapMs: 0 }, audioDir: () => folder, recordedMusic: () => rec })
    win.attach(table)
    expect(table.view().audio).toMatchObject({ musicInOrder: true })
    await table.musicEnded(now().key)
    expect(now().ref).toBe('music:combat/b')
    const list = rec.set('combat')!.tracks.map((t) => t.ref)
    await table.playerStepMusic(list, 1)
    expect(now().ref).toBe('music:combat/c')
    // Shuffle on: Next goes through the tracks not heard lately, Previous goes back to the ones just heard.
    await table.playerMusicMode({ shuffle: true })
    const heard = [now().ref]
    for (let i = 0; i < 3; i++) {
      await table.playerStepMusic(list, 1)
      heard.push(now().ref)
    }
    expect(new Set(heard).size).toBe(4)
    for (const was of heard.slice(0, 3).reverse()) {
      await table.playerStepMusic(list, -1)
      expect(now().ref).toBe(was)
    }
  })

  it('refuses the wrong kind of sound and unknown names', async () => {
    await expect(play({ type: 'ambience', sound: 'combat' })).rejects.toThrow(/music; use play_music/)
    await expect(play({ type: 'sound', sound: 'rain' })).rejects.toThrow(/ambience/)
    await expect(play({ type: 'music', sound: 'file:nope.mp3' })).rejects.toThrow(/no audio file/)
    await expect(play({ type: 'sound', sound: 'kazoo' })).rejects.toThrow(/There is no sound "kazoo"/)
  })

  it('a sound heard but not seen gets a "You hear" line; a placed sound pans', async () => {
    await play({ type: 'sound', sound: 'roar', label: 'a deep roar beyond the door' })
    expect(lines()).toContain('You hear: a deep roar beyond the door.')
    const hero = table.scene!.tokens.find((t) => t.owner === 'player')!
    const far = hero.cell.replace(/^[A-Z]+/, 'A')
    await play({ type: 'sound', sound: 'sword-hit', at: far })
    const cue = win.shown.filter((c) => c.kind === 'sound').pop()!
    expect(cue.kind === 'sound' && cue.sounds[0].pan).toBeLessThan(0)
  })

  it('effects carry their preset sounds, and an unseen effect makes none', async () => {
    await play({ type: 'effect', preset: 'arrow', from: 'Mira', to: 'Bandit' })
    const fx = win.shown.find((c) => c.kind === 'effect')!
    expect(fx.kind === 'effect' && fx.sound?.ref).toBe('bow')
    expect(fx.kind === 'effect' && fx.hitSound?.ref).toBe('arrow-hit')
    await play({ type: 'effect', preset: 'arrow', from: 'Mira', to: 'Bandit', sound: 'none', hit_sound: 'coin' })
    const fx2 = win.shown.filter((c) => c.kind === 'effect').pop()!
    expect(fx2.kind === 'effect' && fx2.sound).toBeUndefined()
    expect(fx2.kind === 'effect' && fx2.hitSound?.ref).toBe('coin')
  })

  it('saves recipes and cue lists, checks every sound, and fires cues as one step', async () => {
    await expect(table.audio.saveRecipe('tavern', SFX.bell)).rejects.toThrow(/built-in/)
    await expect(table.audio.saveRecipe('bad', { kind: 'sfx', layers: [] })).rejects.toThrow(/problems/)
    await table.audio.saveRecipe('gong', SFX.bell, 'Temple gong')
    expect((await table.audio.resolve('gong')).label).toBe('Temple gong')
    await expect(table.audio.saveCueList({ name: 'ambush', cues: [{ name: 'go', music: 'nope' }] })).rejects.toThrow(/Not saved/)
    await table.audio.saveCueList({ name: 'ambush', cues: [{ name: 'enter', ambience: 'cave-drips', music: 'tension' }, { name: 'go', music: 'combat', sounds: ['gong', 'roar'] }] })
    const saved = JSON.parse(await readFile(path.join(dir, 'audio', 'cues', 'ambush.json'), 'utf8'))
    expect(saved.cues).toHaveLength(2)
    await play({ type: 'cue', list: 'ambush', cue: 'enter' })
    expect(table.view().audio.ambience?.ref).toBe('cave-drips')
    const r = await play({ type: 'cue', list: 'ambush', cue: 'go' })
    expect(r).toContain('Played Temple gong')
    const cue = win.shown.filter((c) => c.kind === 'sound').pop()!
    expect(cue.kind === 'sound' && cue.sounds.map((s) => s.ref)).toEqual(['gong', 'roar'])
    expect(table.view().audio.music?.ref).toMatch(/^combat-\d+$/)
    await expect(play({ type: 'cue', list: 'ambush', cue: 'nope' })).rejects.toThrow(/Cues: enter, go/)
    await play({ type: 'stop_audio' })
    expect(table.view().audio).toEqual({ ambience: null, music: null })
    expect(lines()).toContain('The sound fades to silence.')
  })
})
