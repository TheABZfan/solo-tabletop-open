import path from 'node:path'
import { promises as fs } from 'node:fs'
import { atomicWriteText, exists, readText } from './fileStore'
import { TableError } from './jsonStore'

// The GM's private notes in gm-secrets/, written through the app instead of Claude Code's file tools.
// Claude Code prints what its Write and Edit tools put in a file (and asks permission showing all of it), right
// there in the console the player is looking at. A table tool's call folds into one "Called tabletop" line, so secrets
// written this way never pass in front of them. The console settings deny the file tools on gm-secrets/ to match.
// Reading goes the same way (secret_read): a shell command prints the note in the console, and Claude Code takes some
// that only read (sed from one heading to the next) for edits and refuses them under that same rule.

export const SECRETS_DIR = 'gm-secrets'
/** Kinds of file the GM keeps notes in. */
const NOTE_EXT = new Set(['.md', '.txt', '.json'])
/** Biggest note the tools will write, in characters. */
export const MAX_NOTE = 300_000

/** Most of a note one reading gives back, in characters (Claude Code cuts a tool's answer at 25,000 tokens). */
export const MAX_READ = 50_000

/** Files the app keeps itself: the GM changes them through their own tools, never by hand. */
function appKept(rel: string): string | null {
  const lower = rel.toLowerCase()
  if (lower === 'powers.json') return 'gm-secrets/powers.json is kept by the app: change it with write_power, queue_news and the other living-world tools.'
  if (lower === 'dice.json') return 'gm-secrets/dice.json is kept by the app: change it with npc_dice.'
  if (lower === 'hands.json') return 'gm-secrets/hands.json is kept by the app: write_handout (writer) adds to it, and handout {action: "forget_hand"} takes one out.'
  if (lower.endsWith('.jsonl')) return `gm-secrets/${rel} is a log the app keeps (secret rolls and table results); it can't be written by hand.`
  if (lower.startsWith('old-instructions/')) return 'gm-secrets/old-instructions/ holds saved copies of old GM instructions; leave them as they are.'
  return null
}

/**
 * The note's path inside gm-secrets/ ("handover.md", "bosses/the-ram.md"), checked: no way out of the folder,
 * only note files, nothing the app keeps itself (those may be read). A leading "gm-secrets/" is fine and dropped.
 */
export function secretPath(campaignDir: string, file: string, reading = false): { abs: string; rel: string } {
  let rel = file.trim().split('\\').join('/')
  rel = rel.replace(/^\.\//, '').replace(/^gm-secrets\//i, '')
  if (!rel) throw new TableError('Give the note a file name inside gm-secrets/, e.g. "handover.md" or "bosses/the-ram.md".')
  if (rel.startsWith('/') || /^[a-z]:/i.test(rel) || rel.split('/').some((p) => p === '..' || p === '.' || p === ''))
    throw new TableError(`"${file}" isn't a path inside gm-secrets/. Use a plain relative name such as "plans/the-east-war.md".`)
  const ext = path.extname(rel).toLowerCase()
  if (!NOTE_EXT.has(ext) && !(reading && ext === '.jsonl')) throw new TableError(`gm-secrets notes are .md, .txt or .json files; "${file}" isn't one.`)
  const kept = reading ? null : appKept(rel)
  if (kept) throw new TableError(kept)
  const root = path.resolve(campaignDir, SECRETS_DIR)
  const abs = path.resolve(root, ...rel.split('/'))
  const back = path.relative(root, abs)
  if (!back || back.startsWith('..') || path.isAbsolute(back)) throw new TableError(`"${file}" isn't a path inside gm-secrets/.`)
  return { abs, rel }
}

const count = (n: number): string => `${n.toLocaleString('en-GB')} character${n === 1 ? '' : 's'}`

function checkJson(rel: string, text: string): void {
  if (!rel.toLowerCase().endsWith('.json')) return
  try {
    JSON.parse(text)
  } catch (err) {
    throw new TableError(`gm-secrets/${rel} would no longer be valid JSON (${(err as Error).message}); nothing was saved.`)
  }
}

/** How deep a heading is: 1-6 for "#" lines, 7 for a line that opens in bold, 0 for ordinary text. */
function headingLevel(line: string): number {
  const m = /^\s{0,3}(#{1,6})\s/.exec(line)
  return m ? m[1].length : /^\s{0,3}\*\*[^*]/.test(line) ? 7 : 0
}

/** Every note in gm-secrets/, by its path inside it, with its length in lines (no saved instructions, no pictures). */
async function listSecrets(campaignDir: string): Promise<string> {
  const root = path.resolve(campaignDir, SECRETS_DIR)
  const names = await fs.readdir(root, { recursive: true }).catch(() => [] as string[])
  const out: string[] = []
  for (const rel of names.map((n) => n.split('\\').join('/')).sort()) {
    if (!NOTE_EXT.has(path.extname(rel).toLowerCase()) || /^(old-instructions|looks|moves)\//i.test(rel)) continue
    out.push(`- ${rel} (${(await readText(path.join(root, rel))).split('\n').length} lines)`)
  }
  return out.length ? `Notes in gm-secrets/:\n${out.join('\n')}` : 'There are no notes in gm-secrets/ yet.'
}

/** A note, or the part of it under one heading or between two lines. Without a file: the list of notes. */
export async function readSecret(
  campaignDir: string,
  a: { file?: string; section?: string; from_line?: number; to_line?: number }
): Promise<string> {
  if (!a.file) return listSecrets(campaignDir)
  const { abs, rel } = secretPath(campaignDir, a.file, true)
  if (!(await exists(abs))) throw new TableError(`There is no gm-secrets/${rel}. secret_read without a file lists the notes.`)
  const lines = (await readText(abs)).replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n')
  let start = 0
  let end = lines.length
  if (a.section) {
    const want = a.section.replace(/^[#\s]+/, '').trim().toLowerCase()
    const heads = lines.map((l, i) => ({ i, level: headingLevel(l), text: l })).filter((h) => h.level > 0)
    const hit = heads.find((h) => h.text.toLowerCase().includes(want))
    if (!hit) {
      const list = heads.filter((h) => h.level < 7).map((h) => `${h.i + 1}: ${h.text.trim()}`)
      // An ordinary answer, not an error: the console shows errors in red, and the headings are secrets too.
      return `No heading in gm-secrets/${rel} has "${a.section}". ${list.length ? `Its headings, by line:\n${list.join('\n')}` : `It has no headings; it is ${lines.length} lines long.`}`
    }
    start = hit.i
    end = heads.find((h) => h.i > hit.i && h.level <= hit.level)?.i ?? lines.length
  }
  if (a.from_line) start = Math.max(start, a.from_line - 1)
  if (a.to_line) end = Math.min(end, a.to_line)
  if (start >= end) throw new TableError(`There is nothing there: gm-secrets/${rel} has ${lines.length} lines.`)
  let stop = start
  for (let size = 0; stop < end && (size += lines[stop].length + 1) <= MAX_READ; ) stop++
  // One line longer than a whole reading: its beginning, rather than nothing.
  const body = stop > start ? lines.slice(start, stop).join('\n') : `${lines[start].slice(0, MAX_READ)} [this line is cut]`
  stop = Math.max(stop, start + 1)
  const more = stop < end ? `\n\n[Not all of it: go on with from_line ${stop + 1}${a.section ? `, to_line ${end}, without section` : ''}.]` : ''
  return `gm-secrets/${rel}, lines ${start + 1}-${stop} of ${lines.length} (GM ONLY)\n\n${body}${more}`
}

/** Write a whole note, or add to the end of one. The answer never repeats the note. */
export async function writeSecret(
  campaignDir: string,
  a: { file: string; text: string; mode?: 'replace' | 'append' | 'create' }
): Promise<string> {
  const { abs, rel } = secretPath(campaignDir, a.file)
  const mode = a.mode ?? 'replace'
  const had = await exists(abs)
  if (mode === 'create' && had) throw new TableError(`gm-secrets/${rel} already exists; nothing was saved. Use mode "append" or "replace", or another name.`)
  let text = a.text
  if (mode === 'append' && had) {
    const old = await readText(abs)
    const sep = old === '' || old.endsWith('\n\n') ? '' : old.endsWith('\n') ? '\n' : '\n\n'
    text = old + sep + a.text
  }
  if (!text.endsWith('\n')) text += '\n'
  if (text.length > MAX_NOTE) throw new TableError(`gm-secrets/${rel} would be ${count(text.length)}, over the ${count(MAX_NOTE)} limit; split it into several notes.`)
  checkJson(rel, text)
  await atomicWriteText(abs, text)
  const what = mode === 'append' && had ? `Added ${count(a.text.length)} to` : had ? 'Rewrote' : 'Created'
  return `${what} gm-secrets/${rel} (now ${count(text.length)}). Nothing was shown to the player.`
}

/** Replace one exact piece of a note (or every copy of it). The answer never repeats the note. */
export async function editSecret(
  campaignDir: string,
  a: { file: string; old_text: string; new_text: string; replace_all?: boolean }
): Promise<string> {
  const { abs, rel } = secretPath(campaignDir, a.file)
  if (!(await exists(abs))) throw new TableError(`There is no gm-secrets/${rel}. secret_write creates a note.`)
  if (!a.old_text) throw new TableError('old_text is empty: say which exact text to replace.')
  const old = await readText(abs)
  // Notes saved on Windows may have CRLF line ends; match the text either way.
  const crlf = old.includes('\r\n')
  const find = crlf ? a.old_text.replace(/\r?\n/g, '\r\n') : a.old_text
  const put = crlf ? a.new_text.replace(/\r?\n/g, '\r\n') : a.new_text
  const hits = old.split(find).length - 1
  if (hits === 0) throw new TableError(`That text isn't in gm-secrets/${rel} (it must match exactly, spaces and line breaks too). Read the file and try again; nothing was changed.`)
  if (hits > 1 && !a.replace_all)
    throw new TableError(`That text is in gm-secrets/${rel} ${hits} times. Give more of the surrounding text so it is unique, or pass replace_all; nothing was changed.`)
  const text = a.replace_all ? old.split(find).join(put) : old.replace(find, () => put)
  if (text.length > MAX_NOTE) throw new TableError(`gm-secrets/${rel} would be ${count(text.length)}, over the ${count(MAX_NOTE)} limit; nothing was changed.`)
  checkJson(rel, text)
  await atomicWriteText(abs, text)
  return `Changed ${hits > 1 ? `${hits} places` : 'one place'} in gm-secrets/${rel}. Nothing was shown to the player.`
}

/** Delete a note the GM no longer needs. */
export async function deleteSecret(campaignDir: string, file: string): Promise<string> {
  const { abs, rel } = secretPath(campaignDir, file)
  if (!(await exists(abs))) throw new TableError(`There is no gm-secrets/${rel}.`)
  await fs.rm(abs)
  return `Deleted gm-secrets/${rel}.`
}
