/// <reference types="vite/client" />
import type { TabletopApi } from '../../shared/ipc'

declare global {
  interface Window {
    tabletop: TabletopApi
  }
}
export {}
