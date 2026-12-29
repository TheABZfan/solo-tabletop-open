/** The recorded-instrument music in the Music folder, as the window and the GM's tools see it. */
export interface RecordedTrack {
  /** "music:<set>/<file name>". */
  ref: string
  label: string
  /** Who plays: "fiddle, banjo, hand drums". */
  about: string
  seconds: number
}

export interface RecordedSet {
  name: string
  use: string
  tracks: RecordedTrack[]
}

export const RECORDED_PREFIX = 'music:'

/** The set of a "music:<set>/<track>" ref, or null for any other music. */
export function recordedSetOf(ref: string | null | undefined): string | null {
  return /^music:([^/]+)\/./.exec(ref ?? '')?.[1] ?? null
}
