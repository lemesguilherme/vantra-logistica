// Crop a 100% (pixels físicos) do navio no celular 390×844 @3, no repouso do oceano e numa
// transição, para comparar nitidez antes/depois. Também um crop do close do guindaste (estúdio).
// Uso: node scripts/ship_crop.mjs <rótulo>   → out/crops/<rótulo>_<vh>.png
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const label = process.argv[2] ?? 'shot'
const SHOTS = [
  { vh: 728, x: 0.5, y: 0.5 }, // oceano, repouso: navio no centro
  { vh: 689, x: 0.5, y: 0.45 }, // oceano, entrada
  { vh: 65, x: 0.5, y: 0.6 }, // pátio: close do guindaste
]
const W = 600
const H = 600
mkdirSync('out/crops', { recursive: true })
const server = await createServer({ server: { port: 5198, strictPort: true }, logLevel: 'warn' })
await server.listen()
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
await page.goto('http://localhost:5198/?rec=1&drive=1&perf=1')
await page.waitForFunction(() => window.__rec)
await page.evaluate(() => window.__rec.ready)
// esconde a UI por cima do filme para o crop mostrar só a imagem
await page.addStyleTag({ content: '.layer, .hud, .chapters, .sidetab, .scrollcue, .s5 { visibility: hidden !important; }' })
for (const s of SHOTS) {
  await page.evaluate((v) => window.__rec.seekVh(v), s.vh)
  await page.waitForTimeout(150)
  // clip em px CSS; a captura sai em px físicos (DPR 3) = 100%
  const cw = W / 3
  const ch = H / 3
  const file = `out/crops/${label}_${String(s.vh).padStart(4, '0')}.png`
  await page.screenshot({ path: file, clip: { x: 390 * s.x - cw / 2, y: 844 * s.y - ch / 2, width: cw, height: ch } })
  console.log(file)
}
await browser.close()
await server.close()
