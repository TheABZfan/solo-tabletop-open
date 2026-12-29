import MarkdownIt from 'markdown-it'
import type { StateCore, StateInline } from 'markdown-it'
import { isSafeAssetPath } from '../../shared/notes'

/**
 * Markdown for journal pages and NPC cards. Raw HTML in the source is shown as text, never
 * run. Images load only from the campaign folder (never gm-secrets/, never the web). Web
 * links don't navigate: the page asks first, then opens them in the browser.
 */

export const ASSET_URL = 'tabletop-asset://campaign/'

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

export function assetUrl(rel: string): string | null {
  const clean = rel.trim().replace(/\\/g, '/')
  if (!isSafeAssetPath(clean)) return null
  return ASSET_URL + clean.split('/').map(encodeURIComponent).join('/')
}

function wikilinks(md: MarkdownIt): void {
  md.inline.ruler.before('link', 'wikilink', (state: StateInline, silent: boolean) => {
    const src = state.src
    const start = state.pos
    if (src.charCodeAt(start) !== 0x5b || src.charCodeAt(start + 1) !== 0x5b) return false
    const end = src.indexOf(']]', start + 2)
    if (end < 0) return false
    const inner = src.slice(start + 2, end)
    if (!inner.trim() || inner.length > 80 || /[\n[\]]/.test(inner)) return false
    if (!silent) {
      const [target, label] = inner.split('|')
      const t = state.push('wikilink', '', 0)
      t.meta = { target: target.trim(), label: (label ?? target).trim() }
    }
    state.pos = end + 2
    return true
  })
  md.renderer.rules.wikilink = (tokens, idx) => {
    const { target, label } = tokens[idx].meta as { target: string; label: string }
    return `<a href="#" class="wikilink" data-wikilink="${esc(target)}">${esc(label)}</a>`
  }
}

function tasks(md: MarkdownIt): void {
  md.core.ruler.after('inline', 'tasks', (state: StateCore) => {
    const toks = state.tokens
    for (let i = 2; i < toks.length; i++) {
      const t = toks[i]
      if (t.type !== 'inline' || toks[i - 1].type !== 'paragraph_open' || toks[i - 2].type !== 'list_item_open') continue
      const first = t.children?.[0]
      const m = first && first.type === 'text' ? /^\[([ xX])\]\s+/.exec(first.content) : null
      if (!m || !first) continue
      const line = toks[i - 2].map?.[0]
      if (line === undefined) continue
      first.content = first.content.slice(m[0].length)
      const box = new state.Token('task_box', '', 0)
      box.meta = { checked: m[1] !== ' ', line }
      t.children!.unshift(box)
      toks[i - 2].attrJoin('class', 'task-item')
    }
  })
  md.renderer.rules.task_box = (tokens, idx) => {
    const { checked, line } = tokens[idx].meta as { checked: boolean; line: number }
    return `<input type="checkbox" class="task" data-line="${line}"${checked ? ' checked' : ''} aria-label="Done"> `
  }
}

function makeMd(): MarkdownIt {
  const md = new MarkdownIt({ html: false, linkify: true, typographer: true, breaks: false })
  md.use(wikilinks)
  md.use(tasks)
  const defaultLink = md.renderer.rules.link_open ?? ((t, i, o, _e, self) => self.renderToken(t, i, o))
  md.renderer.rules.link_open = (tokens, idx, opts, env, self) => {
    const t = tokens[idx]
    const href = t.attrGet('href') ?? ''
    t.attrSet('href', '#')
    if (/^https?:\/\//i.test(href)) {
      t.attrSet('data-external', href)
      t.attrSet('title', href)
      t.attrJoin('class', 'external')
    } else {
      // A link to another page or card by name or file name.
      t.attrSet('data-wikilink', decodeURIComponent(href.replace(/\.md$/i, '').replace(/^.*[\\/]/, '')))
      t.attrJoin('class', 'wikilink')
    }
    return defaultLink(tokens, idx, opts, env, self)
  }
  md.renderer.rules.image = (tokens, idx) => {
    const t = tokens[idx]
    const src = t.attrGet('src') ?? ''
    const alt = t.content || 'image'
    const url = assetUrl(src)
    if (!url) return `<span class="img-blocked" title="Only pictures from the campaign folder are shown">[${esc(alt)}]</span>`
    return `<img src="${esc(url)}" alt="${esc(alt)}" loading="lazy">`
  }
  return md
}

const md = makeMd()

export function renderMarkdown(src: string): string {
  return md.render(src)
}

