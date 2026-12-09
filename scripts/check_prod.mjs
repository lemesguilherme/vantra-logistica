// Teste da URL publicada: carrega em modo normal, rola o filme inteiro e reporta erros de console,
// respostas 4xx/5xx, quadros carregados e o cache dos quadros.
// Uso: node scripts/check_prod.mjs <url> [--mobile]
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const url = process.argv[2]
const mobile = process.argv.includes('--mobile')
mkdirSync('out/shots', { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage(
  mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1920, height: 1080 } },
)
const errors = []
const bad = []
let frames = 0
let cache = ''
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', (e) => errors.push(e.message))
page.on('response', (r) => {
  if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`)
  if (/\/frames(-m)?\/\d+\.webp$/.test(r.url())) {
    frames++
    cache ||= r.headers()['cache-control'] ?? '(sem)'
  }
})
const t0 = Date.now()
await page.goto(url, { waitUntil: 'domcontentloaded' })
await page.waitForFunction(() => !document.body.classList.contains('is-loading'), null, { timeout: 90000 })
const ready = ((Date.now() - t0) / 1000).toFixed(1)
const tag = mobile ? 'prod_m' : 'prod'
await page.waitForTimeout(1500)
await page.screenshot({ path: `out/shots/${tag}_hero.png` })
const h = await page.evaluate(() => document.documentElement.scrollHeight)
for (let y = 0; y < h; y += 300) {
  await page.evaluate((v) => window.scrollTo(0, v), y)
  await page.waitForTimeout(40)
}
await page.waitForTimeout(1500)
await page.evaluate(() => window.scrollTo(0, document.querySelector('.track').offsetHeight * 0.55))
await page.waitForTimeout(2500)
await page.screenshot({ path: `out/shots/${tag}_meio.png` })
console.log(`${mobile ? 'celular' : 'desktop'}: preloader liberou em ${ready}s · quadros baixados: ${frames}`)
console.log(`  cache dos quadros: ${cache}`)
console.log(`  respostas 4xx/5xx: ${bad.length}${bad.length ? '\n   ' + bad.slice(0, 8).join('\n   ') : ''}`)
console.log(`  erros de console: ${errors.length}${errors.length ? '\n   ' + errors.slice(0, 8).join('\n   ') : ''}`)
await browser.close()
