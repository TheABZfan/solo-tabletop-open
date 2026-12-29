// Runs a dev tool with Node directly, instead of through node_modules/.bin shims.
// Why: on Windows, npm runs scripts through cmd.exe, and the .cmd shims break when the
// project path contains "&" (as in "Solo Tabletop"). Calling node with the tool's JS entry avoids cmd.
const { spawnSync } = require('node:child_process')
const path = require('node:path')

const TOOLS = {
  tsc: ['typescript', 'bin/tsc'],
  vitest: ['vitest', 'vitest.mjs'],
  'electron-vite': ['electron-vite', 'bin/electron-vite.js'],
  playwright: ['@playwright/test', 'cli.js'],
  'electron-builder': ['electron-builder', 'cli.js']
}

const [tool, ...args] = process.argv.slice(2)
const entry = TOOLS[tool]
if (!entry) {
  console.error(`run.js: unknown tool "${tool}". Known: ${Object.keys(TOOLS).join(', ')}`)
  process.exit(2)
}
const pkgDir = path.dirname(require.resolve(`${entry[0]}/package.json`))
const r = spawnSync(process.execPath, [path.join(pkgDir, entry[1]), ...args], { stdio: 'inherit', shell: false })
process.exit(r.status ?? 1)
