// Writes licences/third-party.txt: the licence of every package that goes into the app.
//   node scripts/third-party.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8')).packages
const own = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
// Bundled into the window although they are listed as development packages.
const bundled = ['react', 'react-dom', 'scheduler', 'loose-envify', 'js-tokens', 'pixi.js', 'three', 'tone', 'standardized-audio-context', 'markdown-it', 'linkify-it', 'mdurl', 'uc.micro', 'entities', '@xterm/xterm', '@xterm/addon-fit', '@xterm/addon-web-links', 'electron']
const byText = new Map()
for (const [at, p] of Object.entries(lock)) {
  const name = at.split('node_modules/').pop()
  if (!at || at.startsWith('packages/')) continue
  if ((p.dev || p.devOptional) && !bundled.includes(name)) continue
  const dir = path.join(root, at)
  if (!fs.existsSync(dir)) continue
  const file = fs.readdirSync(dir).find((f) => /^(licen[cs]e|copying)/i.test(f) && fs.statSync(path.join(dir, f)).isFile())
  const text = file ? fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n').trim() : `(${p.license ?? 'no licence named'}; the package has no licence file)`
  if (!byText.has(text)) byText.set(text, [])
  byText.get(text).push(`${name} ${p.version} (${p.license ?? 'see below'})`)
}
const parts = [...byText].map(([text, names]) => `${names.sort().join('\n')}\n\n${text}`).sort()
fs.writeFileSync(path.join(root, 'licences', 'third-party.txt'), `The packages in ${own.productName}, with their licences.\n\n${parts.join(`\n\n${'-'.repeat(80)}\n\n`)}\n`)
console.log(`${[...byText.values()].flat().length} packages`)
