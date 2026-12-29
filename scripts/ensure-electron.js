// Electron's own postinstall can silently skip downloading its binary (seen on Windows in a
// folder whose path contains "&"). Download it here if it is missing.
const { existsSync } = require('node:fs')
const { spawnSync } = require('node:child_process')
const path = require('node:path')

const dir = path.dirname(require.resolve('electron/package.json'))
if (!existsSync(path.join(dir, 'path.txt')) || !existsSync(path.join(dir, 'dist'))) {
  console.log('Downloading the Electron binary…')
  const r = spawnSync(process.execPath, [path.join(dir, 'install.js')], { stdio: 'inherit', cwd: dir })
  process.exit(r.status ?? 1)
}
