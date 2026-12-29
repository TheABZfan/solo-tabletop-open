/**
 * A small front matter reader and writer for journal pages and NPC cards.
 * It understands the subset of YAML these files need: `key: value` lines with strings,
 * numbers, booleans, inline lists (`[a, b]`) and block lists (`- item`).
 */

export type FmValue = string | number | boolean | string[] | null
export type FrontMatter = Record<string, FmValue>

export interface ParsedDoc {
  meta: FrontMatter
  body: string
  /** True if the file had a front matter block. */
  hasMeta: boolean
}

function unquote(s: string): string {
  const t = s.trim()
  if (t.length >= 2 && ((t[0] === '"' && t.endsWith('"')) || (t[0] === "'" && t.endsWith("'")))) {
    const inner = t.slice(1, -1)
    return t[0] === '"' ? inner.replace(/\\"/g, '"').replace(/\\\\/g, '\\') : inner.replace(/''/g, "'")
  }
  return t
}

function splitList(s: string): string[] {
  const out: string[] = []
  let cur = ''
  let q: string | null = null
  for (const ch of s) {
    if (q) {
      if (ch === q) q = null
      cur += ch
    } else if (ch === '"' || ch === "'") {
      q = ch
      cur += ch
    } else if (ch === ',') {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  if (cur.trim()) out.push(cur)
  return out.map(unquote).filter((x) => x.length > 0)
}

function scalar(raw: string): FmValue {
  const t = raw.trim()
  if (t === '') return null
  if (t.startsWith('[') && t.endsWith(']')) return splitList(t.slice(1, -1))
  if (/^(true|yes)$/i.test(t)) return true
  if (/^(false|no)$/i.test(t)) return false
  if (/^(null|~)$/i.test(t)) return null
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t)
  // Strip a trailing comment on unquoted values.
  if (!/^["']/.test(t)) return t.replace(/\s+#.*$/, '')
  return unquote(t)
}

export function parseFrontMatter(text: string): ParsedDoc {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const m = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(src)
  if (!m) return { meta: {}, body: src, hasMeta: false }
  const meta: FrontMatter = {}
  let listKey: string | null = null
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    const item = /^\s+-\s*(.*)$/.exec(line) ?? (listKey ? /^-\s*(.*)$/.exec(line) : null)
    if (item && listKey) {
      const arr = Array.isArray(meta[listKey]) ? (meta[listKey] as string[]) : []
      arr.push(unquote(item[1]))
      meta[listKey] = arr
      continue
    }
    const kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line)
    if (!kv) continue
    const key = kv[1]
    if (kv[2].trim() === '') {
      listKey = key
      meta[key] = null
    } else {
      listKey = null
      meta[key] = scalar(kv[2])
    }
  }
  return { meta, body: src.slice(m[0].length), hasMeta: true }
}

function quoteIfNeeded(s: string): string {
  if (s === '' || /^[\s\-?:,[\]{}#&*!|>'"%@`]|:\s|\s#|\s$|^(true|false|yes|no|null|~|-?\d+(\.\d+)?)$/i.test(s)) {
    return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
  }
  return s
}

export function serializeFrontMatter(meta: FrontMatter, body: string): string {
  const lines: string[] = []
  for (const [k, v] of Object.entries(meta)) {
    if (v === undefined || v === null) continue
    if (Array.isArray(v)) lines.push(`${k}: [${v.map((x) => quoteIfNeeded(String(x).replace(/,/g, ' '))).join(', ')}]`)
    else if (typeof v === 'string') lines.push(`${k}: ${quoteIfNeeded(v.replace(/\r?\n/g, ' '))}`)
    else lines.push(`${k}: ${String(v)}`)
  }
  const b = body.replace(/^\r?\n+/, '')
  if (!lines.length) return b
  return `---\n${lines.join('\n')}\n---\n\n${b}`
}

export function fmString(v: FmValue | undefined): string | undefined {
  if (v === null || v === undefined) return undefined
  if (Array.isArray(v)) return v.join(', ')
  return String(v)
}

export function fmNumber(v: FmValue | undefined): number | undefined {
  if (typeof v === 'number') return v
  if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim())) return Number(v)
  return undefined
}

export function fmBool(v: FmValue | undefined): boolean | undefined {
  if (typeof v === 'boolean') return v
  if (typeof v === 'string') {
    if (/^(true|yes)$/i.test(v)) return true
    if (/^(false|no)$/i.test(v)) return false
  }
  return undefined
}

export function fmList(v: FmValue | undefined): string[] {
  if (Array.isArray(v)) return v
  if (typeof v === 'string') return splitList(v)
  return []
}
