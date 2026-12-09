// Verificação do trecho do caminhão branco: um screenshot a cada 2 quadros (36→100).
// Uso: node scripts/check_white.mjs [--mobile]
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const mobile = process.argv.includes('--mobile')
const out = 'out/shots/white'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage(
  mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1920, height: 1080 } },
)
await page.goto('http://localhost:5173/?rec=1&drive=1')
await page.waitForFunction(() => window.__rec)
await page.evaluate(() => window.__rec.ready)
// quadro f ↔ vh: 0→34 em 0–60vh, 34→98 em 60–130vh (scenes/hero.ts)
const vhOf = (f) => (f <= 34 ? (f - 1) * (60 / 33) : 60 + ((f - 34) * 70) / 64)
for (let f = 36; f <= 100; f += 2) {
  await page.evaluate((v) => window.__rec.seekVh(v), vhOf(f))
  await page.waitForTimeout(60)
  const real = await page.evaluate(() => window.__rec.frame())
  await page.screenshot({ path: `${out}/${mobile ? 'm_' : ''}${String(f).padStart(3, '0')}.png` })
  console.log(f, real.toFixed(2))
}
await browser.close()
