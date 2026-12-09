// Captura de página inteira com prefers-reduced-motion: reduce
import { chromium } from 'playwright'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
page.on('pageerror', (e) => console.error('pageerror', e.message))
await page.goto('http://localhost:5173/')
await page.waitForTimeout(800)
// rola até o fim para o IntersectionObserver revelar todas as seções
const h = await page.evaluate(() => document.body.scrollHeight)
for (let y = 0; y < h; y += 500) {
  await page.evaluate((v) => window.scrollTo(0, v), y)
  await page.waitForTimeout(60)
}
await page.waitForTimeout(900)
await page.screenshot({ path: 'out/shots/reduced_full.png', fullPage: true })
await browser.close()
