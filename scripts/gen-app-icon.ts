// Icône de l'application (exe, installeur, raccourcis) : 1re frame de l'animation "idle" du pet,
// recadrée puis agrandie sans lissage → build/icon.png (256×256, electron-builder en tire le .ico).
// Relancer après avoir remplacé la spritesheet : npm run gen:icon
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PNG } from 'pngjs'

const root = resolve(import.meta.dirname, '..')
const manifest = JSON.parse(readFileSync(resolve(root, 'assets/pets/default/spritesheet.json'), 'utf8')) as {
  frameWidth: number
  frameHeight: number
  animations: { idle: { row: number } }
}
const sheet = PNG.sync.read(readFileSync(resolve(root, 'assets/pets/default/spritesheet.png')))

const SIZE = 256
const { frameWidth: fw, frameHeight: fh } = manifest
const sy0 = manifest.animations.idle.row * fh
const alphaAt = (x: number, y: number): number => sheet.data[((sy0 + y) * sheet.width + x) * 4 + 3]!

// Recadrage sur les pixels visibles de la frame, pour que le pet remplisse l'icône.
let x0 = fw, y0 = fh, x1 = -1, y1 = -1
for (let y = 0; y < fh; y++)
  for (let x = 0; x < fw; x++)
    if (alphaAt(x, y) > 0) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y)
    }
const w = x1 - x0 + 1
const h = y1 - y0 + 1
// Agrandissement entier (pixel art net), une petite marge, centré.
const k = Math.floor((SIZE - 16) / Math.max(w, h))
const ox = Math.floor((SIZE - w * k) / 2)
const oy = Math.floor((SIZE - h * k) / 2)

const out = new PNG({ width: SIZE, height: SIZE })
for (let y = 0; y < h * k; y++) {
  for (let x = 0; x < w * k; x++) {
    const s = ((sy0 + y0 + Math.floor(y / k)) * sheet.width + x0 + Math.floor(x / k)) * 4
    const d = ((oy + y) * SIZE + ox + x) * 4
    for (let c = 0; c < 4; c++) out.data[d + c] = sheet.data[s + c]!
  }
}
mkdirSync(resolve(root, 'build'), { recursive: true })
writeFileSync(resolve(root, 'build/icon.png'), PNG.sync.write(out))
console.log(`build/icon.png (${SIZE}×${SIZE}, pet ${w}×${h} ×${k})`)
