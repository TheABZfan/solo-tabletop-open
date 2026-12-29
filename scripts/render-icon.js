// Draws build/icon.svg into build/icon.png (256 px) and build/icon.ico (16-256 px) with Electron.
// Sizes up to 32 px come from build/icon-small.svg, which has fewer and thicker lines.
// Run: node_modules/electron/dist/electron.exe scripts/render-icon.js
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const dir = path.join(__dirname, '..', 'build')
const large = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8')
const small = fs.readFileSync(path.join(dir, 'icon-small.svg'), 'utf8')
const SIZES = [16, 24, 32, 48, 64, 128, 256]

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 300, height: 300, webPreferences: { offscreen: true } })
  await win.loadURL('data:text/html,<html><body style="margin:0;background:transparent"></body></html>')
  const pngs = {}
  for (const s of SIZES) {
    const dataUrl = await win.webContents.executeJavaScript(`new Promise((res) => {
      const img = new Image()
      img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = ${s}; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, ${s}, ${s}); res(c.toDataURL('image/png')) }
      img.src = 'data:image/svg+xml;base64,' + ${JSON.stringify(Buffer.from(s <= 32 ? small : large).toString('base64'))}
    })`)
    pngs[s] = Buffer.from(dataUrl.split(',')[1], 'base64')
  }
  fs.writeFileSync(path.join(dir, 'icon.png'), pngs[256])
  // ICO with PNG-compressed images.
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(SIZES.length, 4)
  const entries = []
  let offset = 6 + 16 * SIZES.length
  for (const s of SIZES) {
    const e = Buffer.alloc(16)
    e.writeUInt8(s === 256 ? 0 : s, 0)
    e.writeUInt8(s === 256 ? 0 : s, 1)
    e.writeUInt8(0, 2)
    e.writeUInt8(0, 3)
    e.writeUInt16LE(1, 4)
    e.writeUInt16LE(32, 6)
    e.writeUInt32LE(pngs[s].length, 8)
    e.writeUInt32LE(offset, 12)
    offset += pngs[s].length
    entries.push(e)
  }
  fs.writeFileSync(path.join(dir, 'icon.ico'), Buffer.concat([header, ...entries, ...SIZES.map((s) => pngs[s])]))
  console.log('icon.png and icon.ico written')
  app.quit()
})
