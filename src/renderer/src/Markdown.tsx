import { useMemo } from 'react'
import { renderMarkdown } from './markdownRender'

export { assetUrl, renderMarkdown } from './markdownRender'

export function Markdown(props: {
  source: string
  onToggleTask?: (line: number, checked: boolean, el: HTMLInputElement) => void
  onLink?: (target: string) => void
  className?: string
}): JSX.Element {
  const html = useMemo(() => renderMarkdown(props.source), [props.source])
  return (
    <div
      className={`md ${props.className ?? ''}`}
      data-testid="markdown"
      dangerouslySetInnerHTML={{ __html: html }}
      onClick={(e) => {
        const el = e.target as HTMLElement
        if (el instanceof HTMLInputElement && el.classList.contains('task')) {
          if (!props.onToggleTask) {
            e.preventDefault()
            return
          }
          props.onToggleTask(Number(el.dataset.line), el.checked, el)
          return
        }
        const a = el.closest('a') as HTMLAnchorElement | null
        if (!a) return
        e.preventDefault()
        const ext = a.dataset.external
        if (ext) {
          if (window.confirm(`Open this web page in your browser?\n\n${ext}`)) window.tabletop.openExternal(ext)
          return
        }
        if (a.dataset.wikilink) props.onLink?.(a.dataset.wikilink)
      }}
    />
  )
}
