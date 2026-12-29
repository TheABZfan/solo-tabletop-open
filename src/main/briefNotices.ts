/**
 * Telling a GM conversation that is already running that its instructions changed, so an update to the GM
 * instructions needs no console restart. Claude Code reads AGENTS.md when the conversation starts; a later rewrite is
 * passed on through the prompt hook as the changed lines only (or, for a big change, an ask to read the file again).
 */

const BEGIN_RE = /<!-- solo-tabletop:gm-brief begin [^>]*-->/
const END = '<!-- solo-tabletop:gm-brief end -->'
/** Bigger changes than this are not listed: the GM reads AGENTS.md again instead. */
export const NOTE_LIMIT = 6000

/** The app-made part of the GM's instructions, without its begin marker (which only carries the version). */
export function appMadePart(text: string): string | null {
  const t = text.replace(/\r\n/g, '\n')
  const m = BEGIN_RE.exec(t)
  const end = t.indexOf(END)
  if (!m || end < 0 || end < m.index) return null
  return t.slice(m.index + m[0].length, end).trim()
}

/**
 * The lines that changed from a to b: "- " gone, "+ " new, "  " unchanged context, "…" between far-apart changes.
 * Empty when nothing changed.
 */
export function lineDiff(a: string, b: string, context = 1): string {
  const A = a.split('\n')
  const B = b.split('\n')
  let start = 0
  while (start < A.length && start < B.length && A[start] === B[start]) start++
  let endA = A.length
  let endB = B.length
  while (endA > start && endB > start && A[endA - 1] === B[endB - 1]) {
    endA--
    endB--
  }
  const a1 = A.slice(start, endA)
  const b1 = B.slice(start, endB)
  if (!a1.length && !b1.length) return ''
  // Longest common subsequence of the differing middle.
  const n = a1.length
  const m = b1.length
  const lcs = new Uint32Array((n + 1) * (m + 1))
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i * (m + 1) + j] = a1[i] === b1[j] ? lcs[(i + 1) * (m + 1) + j + 1] + 1 : Math.max(lcs[(i + 1) * (m + 1) + j], lcs[i * (m + 1) + j + 1])
    }
  }
  type Op = { k: ' ' | '-' | '+'; line: string }
  const ops: Op[] = A.slice(0, start).map((line) => ({ k: ' ', line }))
  let i = 0
  let j = 0
  while (i < n || j < m) {
    if (i < n && j < m && a1[i] === b1[j]) {
      ops.push({ k: ' ', line: a1[i] })
      i++
      j++
    } else if (j < m && (i >= n || lcs[i * (m + 1) + j + 1] > lcs[(i + 1) * (m + 1) + j])) {
      ops.push({ k: '+', line: b1[j++] })
    } else {
      ops.push({ k: '-', line: a1[i++] })
    }
  }
  for (const line of A.slice(endA)) ops.push({ k: ' ', line })
  // Keep the changes and `context` unchanged lines around each.
  const keep = new Array<boolean>(ops.length).fill(false)
  ops.forEach((o, x) => {
    if (o.k === ' ') return
    for (let y = Math.max(0, x - context); y <= Math.min(ops.length - 1, x + context); y++) keep[y] = true
  })
  const out: string[] = []
  let gap = false
  ops.forEach((o, x) => {
    if (!keep[x]) {
      gap = true
      return
    }
    if (gap && out.length) out.push('…')
    gap = false
    out.push(`${o.k} ${o.line}`.trimEnd())
  })
  return out.join('\n')
}

/** What the GM is told after its instructions were rewritten under it (null when the app-made part is the same). */
export function briefChangeNote(oldText: string, newText: string, from?: number, to?: number): string | null {
  const a = appMadePart(oldText)
  const b = appMadePart(newText)
  if (b === null) return null
  const versions = from !== undefined && to !== undefined && from !== to ? ` (version ${from} to ${to})` : ''
  const reread =
    `APP NOTE: your GM instructions in AGENTS.md were updated while you were running${versions}. ` +
    'Read AGENTS.md again now, down to the end marker, before you answer, and follow the new version from here on. ' +
    'Your campaign notes under "Campaign notes" are unchanged.'
  if (a === null) return reread
  const diff = lineDiff(a, b)
  if (!diff) return null
  if (diff.length > NOTE_LIMIT) return reread
  return [
    `APP NOTE: your GM instructions in AGENTS.md were updated while you were running${versions}. ` +
      'These are the changed lines ("-" gone, "+" new, the rest unchanged context). Follow the new version from here on; ' +
      'there is no need to read the file again.',
    '```diff',
    diff,
    '```'
  ].join('\n')
}

/** Changes waiting for each running GM conversation (each is told once). */
export class BriefNotices {
  private notes: { gen: number; at: number; text: string }[] = []
  private gen = 0
  private sessions = new Map<string, number>()

  add(text: string, at = Date.now()): void {
    this.gen++
    this.notes.push({ gen: this.gen, at, text })
    if (this.notes.length > 20) this.notes.shift()
  }

  /**
   * The notes this conversation hasn't had. A conversation seen for the first time gets the changes made after its
   * console started (it read its instructions then); a later one gets nothing.
   */
  forPrompt(sessionId: string, consoleStartedAt: number | null): string | null {
    if (!sessionId) return null
    const seen = this.sessions.get(sessionId)
    this.sessions.set(sessionId, this.gen)
    if (this.sessions.size > 50) this.sessions.delete(this.sessions.keys().next().value as string)
    const due = seen === undefined ? this.notes.filter((n) => consoleStartedAt !== null && n.at > consoleStartedAt) : this.notes.filter((n) => n.gen > seen)
    return due.length ? due.map((n) => n.text).join('\n\n') : null
  }

  forget(sessionId: string): void {
    this.sessions.delete(sessionId)
  }
}
