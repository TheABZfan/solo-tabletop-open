import { audio } from './engine'

/** Which menu sound a click on this element makes, or null for none. */
export function menuSoundFor(el: Element | null): string | null {
  if (!el) return null
  // The GM console and the battlemap have their own sounds (or none).
  if (el.closest('.xterm, canvas, [data-no-menu-sound]')) return null
  const hit = el.closest('button, [role="tab"], [role="menuitem"], summary, select, a[href], input[type="checkbox"], input[type="radio"]')
  if (!hit) return null
  if ((hit as HTMLButtonElement).disabled || hit.getAttribute('aria-disabled') === 'true') return null
  if (hit.getAttribute('role') === 'tab') return 'ui-tab'
  if (hit.tagName === 'SUMMARY') return 'ui-select'
  if (hit.tagName === 'INPUT' || hit.tagName === 'SELECT') return 'ui-select'
  return 'ui-click'
}

/** Clicks and ticks on buttons, tabs and toggles across the window (the player's Menu sounds slider sets the level). */
export function listenForMenuClicks(): () => void {
  const onClick = (e: MouseEvent): void => {
    if (e.button !== 0) return
    const name = menuSoundFor(e.target instanceof Element ? e.target : null)
    if (name) audio.playMenu(name)
  }
  document.addEventListener('click', onClick, true)
  return () => document.removeEventListener('click', onClick, true)
}
