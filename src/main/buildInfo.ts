import type { BuildInfo } from '../shared/updates'

/** Filled in by electron.vite.config.ts at build time. */
declare const __APP_BUILD__: BuildInfo | undefined

export const BUILD: BuildInfo = typeof __APP_BUILD__ !== 'undefined' && __APP_BUILD__ ? __APP_BUILD__ : { id: 'dev', commit: null, builtAt: null }
