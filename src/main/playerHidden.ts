import path from 'node:path'
import { appendJsonl, readJsonl } from './eventLog'

// Table log lines written while the GM was answering one of the player's whispers. The Step relay already keeps them out
// of what it hands the Player; this file remembers them for good, so the Player's tools (the log, the session logs
// in the journal) leave them out too, after the relay has moved on and after the app restarts.

export interface HiddenLine {
  seq: number
  text: string
}

export function hiddenFile(campaignDir: string): string {
  return path.join(campaignDir, 'logs', 'player-hidden.jsonl')
}

export async function rememberHidden(campaignDir: string, lines: HiddenLine[]): Promise<void> {
  for (const l of lines) await appendJsonl(hiddenFile(campaignDir), { seq: l.seq, text: l.text })
}

/** Says whether a table log line (by seq) or a session log bullet (by its text) must stay out of the Player's sight. */
export interface HiddenFilter {
  seq(n: number): boolean
  text(t: string): boolean
}

const norm = (t: string): string => t.replace(/\s+/g, ' ').trim().toLowerCase()

export async function readHidden(campaignDir: string, liveSeq: (n: number) => boolean = () => false, liveLines: HiddenLine[] = []): Promise<HiddenFilter> {
  const all = [...(await readJsonl<HiddenLine>(hiddenFile(campaignDir)).catch(() => [] as HiddenLine[])), ...liveLines]
  const seqs = new Set(all.map((l) => Number(l.seq)))
  const texts = new Set(all.map((l) => norm(String(l.text ?? ''))).filter(Boolean))
  return { seq: (n) => seqs.has(n) || liveSeq(n), text: (t) => texts.has(norm(t)) }
}

/** A session log journal page without the bullets the table log hid from the Player ("- **14:02** text", or *text* for speech). */
export function stripHiddenBullets(body: string, hidden: HiddenFilter): string {
  return body
    .split('\n')
    .filter((line) => {
      const m = /^- \*\*[^*]+\*\* (.*)$/.exec(line)
      if (!m) return true
      const said = /^\*(.*)\*$/.exec(m[1])
      return !hidden.text(said ? said[1] : m[1])
    })
    .join('\n')
}
