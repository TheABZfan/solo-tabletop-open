import { z } from 'zod'
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { Table } from './table'
import { checkStepFull, runStep, stepOnMap, type Step } from './steps'
import { CueSchema } from './audio'
import { AMBIENCE, BUILT_IN_NAMES, INSTRUMENTS, MODES, MUSIC_SETS, MUSIC_TITLES, ROLES, SFX } from '../shared/audio'
import type { ToolResult } from './mcpTools'
import { LIBRARY, LIBRARY_GROUPS } from '../shared/sfxLibrary'

const LIBRARY_LOOPS = Object.entries(LIBRARY)
  .filter(([, e]) => e.kind === 'ambience' && e.fallback)
  .map(([n]) => n)

type Guard = <A>(fn: (t: Table, a: A) => Promise<ToolResult>) => (a: A) => Promise<ToolResult>

export interface AudioDeps {
  /** Lengths of files in the player's audio folder, measured by the window. */
  probeDurations?: (paths: string[]) => Promise<Record<string, number>>
}

const text = (t: string): ToolResult => ({ content: [{ type: 'text', text: t }] })

async function playOne(t: Table, step: Step): Promise<string> {
  await checkStepFull(t, step)
  return t.stage.single((id) => runStep(t, step, id), { map: stepOnMap(step) })
}

const REF_HELP =
  'A built-in name, a sound from the player\'s sound effects library (see list_audio_files; where a library sound has a built-in\'s name, the library one plays, ' +
  'and "synth:<name>" plays the built-in), a recipe you saved with save_sound, or "file:<path>" for one of the player\'s own files.'

const RECIPE_HELP =
  'Recipes (JSON): ' +
  'sfx {kind:"sfx", layers:[...], gain?, reverb? 0-1, pitch? semitones}. Layers: ' +
  'noise {color: white|pink|brown, filter?: {type: lowpass|highpass|bandpass|notch, freq, q?, to? (sweep)}, attack?, decay}; ' +
  'tone {wave: sine|triangle|sawtooth|square, freq (Hz or "C4"), to? (slide), attack?, hold?, decay, filter?, vibrato?: {rate, depth}}; ' +
  'pluck {note, decay?}; metal {freq, decay, harmonicity?, modulation?}; thump {freq, to?, decay}; chord {notes, wave?, attack?, decay, arp? (s between notes)}. ' +
  'Every layer: gain?, delay?, repeat?: {count, every}, pan?, jitter? (random semitones). ' +
  'ambience {kind:"ambience", layers:[...], gain?, reverb?}. Layers: bed {color, filter?, gain?, swell?: {rate, depth, random?}} (wind, rain, murmur); ' +
  'drone {notes, wave?, filter?, gain?, swell?}; scatter {sound (a sound effect name or sfx recipe), every: [min, max] seconds, gain?, pitch?: [lo, hi], spread? 0-1}. ' +
  `music {kind:"music", tempo, beats? (per bar), key ("D", "F#"), mode (${MODES.join(', ')}), progression: scale degrees e.g. [1,6,4,5], barsPerChord?, ` +
  `sections? ("AABA"), swing?, seed?, parts:[{role (${ROLES.join(', ')}), instrument (${INSTRUMENTS.join(', ')}), octave?, rhythm? ` +
  '(per bar: x play, - hold, . rest, | next bar; drum, taiko and tambourine: x low, o high, t tick), gain?, density? 0-1, from? (bar it enters), only? (sections it plays in, e.g. "B"), pan?, arp? up|down|updown|random|pedal}], reverb?}. ' +
  'Melodies are generated from the mode and chords, so every piece is original: never try to recreate an existing song or soundtrack.'

export function registerAudioTools(server: McpServer, guard: Guard, deps: AudioDeps): void {
  server.registerTool(
    'play_sound',
    {
      title: 'Play a sound effect',
      description:
        `Play a one-shot sound for the player, as a step (it lands after the step before). ${REF_HELP} ` +
        `Built-in effects: ${BUILT_IN_NAMES.sfx.join(', ')}. Give at (a token or square) to place it on the map: it pans and gets ` +
        'quieter with distance from the player. Give label for something heard but not seen ("a deep roar from beyond the door"): ' +
        'it goes in the log as "You hear: …". Effects from play_effect already have sounds. Inside a turn use a sound step.',
      inputSchema: {
        sound: z.string().min(1).max(400),
        at: z.string().max(80).optional(),
        volume: z.number().min(0).max(1).optional(),
        label: z.string().max(160).optional()
      }
    },
    guard(async (t, a) => text(await playOne(t, { type: 'sound', ...a })))
  )

  server.registerTool(
    'set_ambience',
    {
      title: 'Set the ambience',
      description:
        `Crossfade the background sound (about 3 seconds). ${REF_HELP} Built in: ${BUILT_IN_NAMES.ambience.join(', ')}. ` +
        `With the player's library: recorded loops ${LIBRARY_LOOPS.join(', ')} (forest-day, forest-night, rain, storm, sea-shore and cave-drips are then recorded too). ` +
        'sound null (or "none") fades to silence. It keeps playing (and comes back after a restart) until you change it.',
      inputSchema: { sound: z.string().max(400).nullable(), volume: z.number().min(0).max(1).optional() }
    },
    guard(async (t, a) => text(await playOne(t, { type: 'ambience', sound: a.sound === 'none' ? null : a.sound, volume: a.volume })))
  )

  server.registerTool(
    'play_music',
    {
      title: 'Play music',
      description:
        'Crossfade to a piece of music (about 4 seconds). Music comes in sets of about twenty tracks played by real instruments: ' +
        `${MUSIC_SETS.map((m) => `${m.name} (${m.name === 'combat' ? 'hard, dangerous fights' : m.use})`).join('; ')}; skirmish (small or light fights); court (palaces, balls, nobles, grand feasts); metal (power metal with electric guitars, only for the most exciting boss fights and last stands). ` +
        'Give a set name and the app picks one of its tracks that has not played lately (if a track from that set is already ' +
        'playing it keeps playing), and goes on to another of the set when it ends. Add a few words and it picks by the tracks\' tags for pace, mood, place, foe ' +
        'and instrument: "combat: desperate, sea", "town: slow, night, sad", "boss: dragon", "rest: cello"; "any: desert, chase" looks in every set. ' +
        'A title ("Hold the Line") plays that track (list_audio_files lists them). "file:<path>" plays one of the player\'s own files. ' +
        'sound null (or "none") fades it out.',
      inputSchema: { sound: z.string().max(400).nullable(), volume: z.number().min(0).max(1).optional() }
    },
    guard(async (t, a) => text(await playOne(t, { type: 'music', sound: a.sound === 'none' ? null : a.sound, volume: a.volume })))
  )

  server.registerTool(
    'stop_audio',
    {
      title: 'Stop sound',
      description: 'Fade out the ambience, the music, or both (default both).',
      inputSchema: { channel: z.enum(['all', 'ambience', 'music']).optional() }
    },
    guard(async (t, a) => text(await playOne(t, { type: 'stop_audio', channel: a.channel })))
  )

  server.registerTool(
    'save_sound',
    {
      title: 'Save a sound recipe',
      description: `Save your own ambience or sound effect (or, on a PC without the recorded music, a piece of music) as audio/recipes/<name>.json, then use it by name. ${RECIPE_HELP}`,
      inputSchema: {
        name: z.string().min(1).max(60),
        label: z.string().max(60).optional().describe('How it is named for the player'),
        recipe: z.record(z.string(), z.unknown()).describe('The recipe (see the description)'),
        play: z.boolean().optional().describe('Play it now to try it')
      }
    },
    guard(async (t, a) => {
      const r = await t.audio.saveRecipe(a.name, a.recipe, a.label)
      let played = ''
      if (a.play) {
        const step: Step = r.kind === 'sfx' ? { type: 'sound', sound: r.name } : r.kind === 'music' ? { type: 'music', sound: r.name } : { type: 'ambience', sound: r.name }
        played = ` ${await playOne(t, step)}`
      }
      return text(`${r.created ? 'Saved' : 'Updated'} ${r.kind} "${r.name}".${played}`)
    })
  )

  server.registerTool(
    'save_cue_list',
    {
      title: 'Save a cue list',
      description:
        'Prepare sound cues for a scene ahead of time (audio/cues/<name>.json), then fire them by name with fire_cue. ' +
        `Each cue: name, ambience? (a sound or null for silence), music? (or null), sounds? (one-shots), stop? (all|ambience|music), volume?, note? (for you). ${REF_HELP} ` +
        'Every sound is checked before saving.',
      inputSchema: { name: z.string().min(1).max(60), cues: z.array(CueSchema).min(1).max(60) }
    },
    guard(async (t, a) => {
      const r = await t.audio.saveCueList(a)
      return text(`${r.created ? 'Saved' : 'Updated'} cue list "${r.name}" with ${a.cues.length} cue${a.cues.length === 1 ? '' : 's'}: ${a.cues.map((c) => c.name).join(', ')}.`)
    })
  )

  server.registerTool(
    'fire_cue',
    {
      title: 'Fire a sound cue',
      description: 'Play a prepared cue from a cue list (as a step). Inside a turn use a cue step.',
      inputSchema: { list: z.string().min(1).max(60), cue: z.string().min(1).max(60) }
    },
    guard(async (t, a) => text(await playOne(t, { type: 'cue', list: a.list, cue: a.cue })))
  )

  server.registerTool(
    'list_audio_files',
    {
      title: 'List sounds',
      description:
        "List what you can play: the built-in recipes, recipes you saved, your cue lists, and the files in the player's audio folder " +
        '(path, folder tags and length). Use a file as "file:<path>". query filters files (path and tags) and music (title, tags and instruments, which it then shows).',
      inputSchema: { query: z.string().max(80).optional(), files_only: z.boolean().optional() }
    },
    guard(async (t, a) => {
      const lines: string[] = []
      if (!a.files_only) {
        const desc = (names: string[]) => names.join(', ')
        lines.push(`Built-in ambience: ${desc(Object.keys(AMBIENCE))}.`)
        const rec = t.audio.recorded
        if (rec) {
          lines.push('Music (a set name picks a track not heard lately; add words to pick by its tags, e.g. "combat: desperate, sea"):')
          for (const s of rec.sets) {
            const hits = a.query ? s.tracks.filter((x) => `${x.label} ${x.about} ${(rec.tags.get(x.ref) ?? []).join(' ')}`.toLowerCase().includes(a.query!.toLowerCase())) : null
            if (hits) lines.push(...hits.map((x) => `- ${s.name}: "${x.label}" (${(rec.tags.get(x.ref) ?? []).join(', ')}; ${x.about}).`))
            else lines.push(`- ${s.name} (${s.use}): ${s.tracks.map((x) => x.label).join(', ')}.`)
          }
        } else lines.push('Built-in music (a set name picks a track you have not heard lately):')
        for (const m of rec ? [] : MUSIC_SETS) lines.push(`- ${m.name} (${m.use}): ${m.tracks.map((t) => `${t} "${MUSIC_TITLES[t]}"`).join(', ')}.`)
        lines.push(`Built-in sound effects: ${desc(Object.keys(SFX))}.`)
        const lib = t.audio.soundLibrary
        if (lib) {
          lines.push(
            "The player's sound effects library (recorded sounds; prefer these, they replace built-ins of the same name; a random take plays each time; " +
              'attacks, spells, doors, chests, torches and footsteps already play them by themselves):'
          )
          const byGroup = new Map<string, string[]>()
          for (const n of lib.names()) {
            if (n.entry.group === 'footsteps' || n.entry.group === 'menu') continue
            const g = LIBRARY_GROUPS[n.entry.group]
            byGroup.set(g, [...(byGroup.get(g) ?? []), `${n.name}${n.variants > 1 ? ` (${n.variants})` : ''}`])
          }
          for (const [g, names] of byGroup) lines.push(`- ${g}: ${names.join(', ')}.`)
          lines.push('- Footsteps (one step each; tokens that move make them by themselves): step-<dirt|stone|wood|water>-<walk|run>, step-…-mail-…, jump-<surface>, land-<surface>; hooves hoof-<dirt|stone|water>-<trot|gallop>.')
        } else lines.push("The player's sound effects library: not found or switched off (library names play their built-in stand-ins).")
        const saved = await t.audio.savedNames()
        lines.push(`Your recipes: ${saved.map((s) => `${s.name} (${s.kind})`).join(', ') || 'none yet'}.`)
        const lists = await t.audio.cueListNames()
        for (const n of lists) {
          try {
            const l = await t.audio.cueList(n)
            lines.push(`Cue list ${n}: ${l.cues.map((c) => c.name).join(', ')}.`)
          } catch (err) {
            lines.push(`Cue list ${n}: ${(err as Error).message}`)
          }
        }
        if (!lists.length) lines.push('Cue lists: none yet.')
      }
      const folder = t.audio.folder
      let files = await t.audio.files()
      if (a.query) {
        const q = a.query.toLowerCase()
        files = files.filter((f) => f.path.toLowerCase().includes(q) || f.tags.some((x) => x.includes(q)))
      }
      const unknown = files.filter((f) => f.seconds === undefined).slice(0, 200).map((f) => f.path)
      if (unknown.length && deps.probeDurations) {
        t.audio.rememberDurations(await deps.probeDurations(unknown).catch(() => ({})))
        files = files.map((f) => ({ ...f, seconds: t.audio.knownDuration(f.path) }))
      }
      const len = (s?: number): string => (s === undefined ? '' : s >= 60 ? `, ${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : `, ${s.toFixed(1)} s`)
      lines.push(folder ? `The player's audio folder (${folder}): ${files.length} file${files.length === 1 ? '' : 's'}${a.query ? ` matching "${a.query}"` : ''}.` : 'The player has no audio folder set.')
      for (const f of files.slice(0, 300)) lines.push(`- file:${f.path}${f.tags.length ? ` [${f.tags.join(', ')}]` : ''}${len(f.seconds)}`)
      if (files.length > 300) lines.push(`…and ${files.length - 300} more; narrow it with query.`)
      return text(lines.join('\n'))
    })
  )
}
