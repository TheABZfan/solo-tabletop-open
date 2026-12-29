import { z } from 'zod'
import { placeSound, type SoundPlay } from '../shared/audio'
import { parseCell } from '../shared/grid'
import type { Table } from './table'
import type { StepOutcome } from './stage'
import { TableError } from './jsonStore'
import { tokenCentre } from './fog'

const Ref = z.string().min(1).max(400)
const OptRef = z.union([Ref, z.null()])

export const AudioStepShapes = {
  sound: z.object({
    type: z.literal('sound'),
    sound: Ref.describe('A sound effect name, a saved recipe, or "file:<path>"'),
    at: z.string().max(80).optional().describe('A token or square it comes from (pans left/right, quieter far away)'),
    volume: z.number().min(0).max(1).optional(),
    label: z.string().max(160).optional().describe('What the player hears, for the log: "a deep roar from beyond the door"')
  }),
  ambience: z.object({
    type: z.literal('ambience'),
    sound: OptRef.describe('An ambience name, a saved recipe, "file:<path>", or null for silence'),
    volume: z.number().min(0).max(1).optional()
  }),
  music: z.object({
    type: z.literal('music'),
    sound: OptRef.describe('A piece of music, a saved recipe, "file:<path>", or null for silence'),
    volume: z.number().min(0).max(1).optional()
  }),
  stop_audio: z.object({ type: z.literal('stop_audio'), channel: z.enum(['all', 'ambience', 'music']).optional() }),
  cue: z.object({ type: z.literal('cue'), list: z.string().min(1).max(60), cue: z.string().min(1).max(60) })
}

export type AudioStep =
  | z.infer<(typeof AudioStepShapes)['sound']>
  | z.infer<(typeof AudioStepShapes)['ambience']>
  | z.infer<(typeof AudioStepShapes)['music']>
  | z.infer<(typeof AudioStepShapes)['stop_audio']>
  | z.infer<(typeof AudioStepShapes)['cue']>

export const AUDIO_STEP_TYPES = ['sound', 'ambience', 'music', 'stop_audio', 'cue'] as const

/** Where a token or square is, in squares (null if there is no map or no such thing). */
function pointOf(table: Table, ref: string): { x: number; y: number } | null {
  const scene = table.scene
  if (!scene) return null
  const key = ref.trim().toLowerCase()
  const tok = scene.tokens.find((t) => t.id.toLowerCase() === key || t.name.toLowerCase() === key)
  if (tok) return tokenCentre(tok)
  try {
    const c = parseCell(ref.trim().toUpperCase(), scene.grid)
    return { x: c.col + 0.5, y: c.row + 0.5 }
  } catch {
    throw new TableError(`"${ref}" is not a token or a square on this map.`)
  }
}

/** Where the player's ears are: their token's centre. */
export function earPoint(table: Table): { x: number; y: number } | null {
  const t = table.scene?.tokens.find((x) => x.owner === 'player')
  return t ? tokenCentre(t) : null
}

/** A one-shot coming from a place on the map. */
export async function placedSound(table: Table, ref: string, at: string | { x: number; y: number } | undefined, volume = 1): Promise<SoundPlay & { seconds: number }> {
  const from = typeof at === 'string' ? pointOf(table, at) : (at ?? null)
  const place = from ? placeSound(from, earPoint(table)) : { pan: 0, gain: 1 }
  return table.audio.oneShot(ref, Math.round(volume * place.gain * 100) / 100, place.pan || undefined)
}

/** Check an audio step before anything plays. */
export async function checkAudioStep(table: Table, step: AudioStep): Promise<void> {
  switch (step.type) {
    case 'sound':
      await table.audio.oneShot(step.sound)
      if (step.at) pointOf(table, step.at)
      break
    case 'ambience':
    case 'music':
      if (step.sound !== null) await table.audio.playing(step.sound, 1, step.type)
      break
    case 'cue':
      await table.audio.findCue(step.list, step.cue)
      break
    case 'stop_audio':
      break
  }
}

const HELD = (who: string, now: { label: string } | null): string =>
  `Music not changed: ${who} is choosing the music ("Keep my pick" is on; now ${now ? `"${now.label}"` : 'off'}). Leave the music alone.`

const CHANNEL_WORD = { ambience: 'The ambience', music: 'Music' } as const

async function setChannel(table: Table, channel: 'ambience' | 'music', ref: string | null, volume?: number): Promise<{ gm: string; log: string | null }> {
  const r = await table.audio.set(channel, ref, volume ?? 1)
  if (channel === 'music') table.audio.gmChose = true
  table.emit('change')
  if (r.held) return { gm: HELD(table.playerName, r.now), log: null }
  if (!r.changed) return { gm: `${CHANNEL_WORD[channel]} was already ${r.now ? `"${r.now.label}"` : 'off'}.`, log: null }
  if (!r.now) return { gm: `${CHANNEL_WORD[channel]} fades out.`, log: channel === 'music' ? 'The music fades.' : 'The background sound fades away.' }
  return {
    gm: `${CHANNEL_WORD[channel]} is now "${r.now.label}" (${r.now.ref}${r.now.volume !== 1 ? `, volume ${r.now.volume}` : ''}).`,
    log: channel === 'music' ? `Music: ${r.now.label}.` : `Ambience: ${r.now.label}.`
  }
}

export async function runAudioStep(table: Table, step: AudioStep): Promise<StepOutcome<string>> {
  switch (step.type) {
    case 'sound': {
      const s = await placedSound(table, step.sound, step.at, step.volume ?? 1)
      const where = step.at ? ` from ${step.at}${s.pan ? ` (pan ${s.pan}, level ${s.volume})` : ''}` : ''
      const gm = `Played ${s.label}${where}.`
      return {
        result: gm,
        ...(step.label ? { log: { kind: 'sound' as const, text: `You hear: ${step.label.replace(/\.$/, '')}.` } } : {}),
        banner: step.label ? `You hear: ${step.label}` : `♪ ${s.label}`,
        cue: { kind: 'sound', sounds: [stripSeconds(s)], ms: Math.min(1500, Math.max(300, s.seconds * 1000 * 0.6)) }
      }
    }
    case 'ambience':
    case 'music': {
      const r = await setChannel(table, step.type, step.sound, step.volume)
      if (!r.log) return { result: r.gm, secret: true }
      return { result: r.gm, log: { kind: 'music', text: r.log }, cue: { kind: 'audio', text: r.log } }
    }
    case 'stop_audio': {
      const which = step.channel ?? 'all'
      const parts: string[] = []
      let held: string | undefined
      for (const ch of ['ambience', 'music'] as const) {
        if (which !== 'all' && which !== ch) continue
        const r = await table.audio.set(ch, null)
        if (ch === 'music') table.audio.gmChose = true
        if (r.changed) parts.push(ch)
        if (r.held) held = HELD(table.playerName, r.now)
      }
      table.emit('change')
      if (!parts.length) return { result: held ?? 'Nothing was playing.', secret: true }
      const text = parts.length === 2 ? 'The sound fades to silence.' : parts[0] === 'music' ? 'The music fades.' : 'The background sound fades away.'
      return { result: `Stopped ${parts.join(' and ')}.${held ? ` ${held}` : ''}`, log: { kind: 'music', text }, cue: { kind: 'audio', text } }
    }
    case 'cue':
      return cueStep(table, step.list, step.cue)
  }
}

function stripSeconds(s: SoundPlay & { seconds: number }): SoundPlay {
  const { seconds: _s, ...rest } = s
  return rest
}

/** A prepared cue: ambience, music and sounds together, as one step. */
async function cueStep(table: Table, list: string, name: string): Promise<StepOutcome<string>> {
  const cue = await table.audio.findCue(list, name)
  const gm: string[] = []
  const log: string[] = []
  if (cue.stop) {
    for (const ch of ['ambience', 'music'] as const) {
      if (cue.stop !== 'all' && cue.stop !== ch) continue
      if ((await table.audio.set(ch, null)).changed) gm.push(`Stopped ${ch}.`)
      if (ch === 'music') table.audio.gmChose = true
    }
  }
  for (const ch of ['ambience', 'music'] as const) {
    const v = cue[ch]
    if (v === undefined) continue
    const r = await setChannel(table, ch, v, cue.volume)
    gm.push(r.gm)
    if (r.log) log.push(r.log)
  }
  const sounds: SoundPlay[] = []
  let longest = 0
  for (const ref of cue.sounds ?? []) {
    const s = await table.audio.oneShot(ref)
    sounds.push(stripSeconds(s))
    longest = Math.max(longest, s.seconds)
    gm.push(`Played ${s.label}.`)
  }
  table.emit('change')
  const result = `Cue "${cue.name}" from ${list}: ${gm.join(' ') || 'nothing changed.'}`
  if (!log.length && !sounds.length) return { result, secret: true }
  return {
    result,
    ...(log.length ? { log: { kind: 'music' as const, text: log.join(' ') } } : {}),
    banner: log.join(' ') || `♪ ${cue.name}`,
    cue: sounds.length ? { kind: 'sound', sounds, ms: Math.min(1500, Math.max(400, longest * 600)) } : { kind: 'audio', text: log.join(' ') }
  }
}

