// Screenshots em posições de scroll (vh da timeline mestre).
// Uso: node scripts/shots.mjs <nome> <vh,vh,...> [--mobile] [--url=http://localhost:5173]
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const args = process.argv.slice(2)
const name = args[0] ?? 'shot'
const list = (args[1] ?? '0').split(',').map(Number)
const mobile = args.includes('--mobile')
const url = (args.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173').slice(6)
const out = 'out/shots'
mkdirSync(out, { recursive: true })

const browser = await chromium.launch()
const page = await browser.newPage(
  mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1920, height: 1080 } },
)
page.on('pageerror', (e) => console.error('pageerror', e.message))
page.on('console', (m) => m.type() === 'error' && console.error('console', m.text()))
await page.goto(`${url}/?rec=1&drive=1`)
await page.waitForFunction(() => window.__rec)
await page.evaluate(() => window.__rec.ready)
for (const vh of list) {
  await page.evaluate((v) => window.__rec.seekVh(v), vh)
  await page.waitForTimeout(120)
  const file = `${out}/${name}${mobile ? '_m' : ''}_${String(vh).padStart(4, '0')}.png`
  await page.screenshot({ path: file })
  console.log(file)
}
await browser.close()
