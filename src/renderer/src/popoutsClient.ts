import { useEffect, useState } from 'react'
import { isPopoutView, type PopoutView, type PopoutsState } from '../../shared/popouts'

/** The tab this window shows on its own, when it is a pop-out (index.html?popout=sheets). */
export function popoutOf(search: string): PopoutView | null {
  const v = new URLSearchParams(search).get('popout')
  return isPopoutView(v) ? v : null
}

/** Which tabs are popped out right now, and whether one is being dragged over the main window's tab bar. */
export function usePopouts(): PopoutsState {
  const [s, setS] = useState<PopoutsState>({ open: [], hover: null })
  useEffect(() => {
    void window.tabletop.popouts.get().then(setS)
    return window.tabletop.popouts.onChange(setS)
  }, [])
  return s
}
