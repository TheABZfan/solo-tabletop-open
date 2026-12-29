import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import { themesPlugin } from './scripts/themeCss'

/**
 * What this build is, for updates without a full restart. TABLETOP_BUILD_ID names one (and stands in the Updates
 * folder); any other build gets one from the commit and the time.
 */
function buildInfo(): { id: string; commit: string | null; builtAt: string } {
  let commit: string | null = null
  try {
    commit = execSync('git rev-parse --short=12 HEAD', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || null
  } catch {
    commit = null
  }
  const builtAt = process.env.TABLETOP_BUILT_AT ?? new Date().toISOString()
  const id = process.env.TABLETOP_BUILD_ID ?? `${commit ?? 'local'}-${builtAt.replace(/[^0-9]/g, '').slice(0, 14)}`
  return { id, commit: process.env.TABLETOP_BUILD_COMMIT ?? commit, builtAt }
}

export default defineConfig({
  main: {
    define: { __APP_BUILD__: JSON.stringify(buildInfo()) },
    build: {
      rollupOptions: {
        // The dice physics worker is its own entry (out/main/diceWorker.js). Not `?nodeWorker`: its import path breaks
        // on the "&" in a folder name.
        input: { index: resolve(__dirname, 'src/main/index.ts'), diceWorker: resolve(__dirname, 'src/main/diceWorker.ts') },
        // The narrator voice's engine loads native ONNX Runtime and its model at run time: keep it out of the bundle.
        external: ['node-pty', 'kokoro-js', '@huggingface/transformers', 'onnxruntime-node', 'sharp', 'phonemizer']
      }
    }
  },
  preload: {
    build: {
      rollupOptions: {
        input: { index: resolve(__dirname, 'src/preload/index.ts') },
        output: { format: 'cjs' }
      }
    }
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    build: {
      rollupOptions: { input: { index: resolve(__dirname, 'src/renderer/index.html') } }
    },
    plugins: [themesPlugin(), react()]
  }
})
