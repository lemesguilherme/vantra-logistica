// Verifica o roteiro do ?rec=1: a 30 fps, sempre que o scroll estiver lento (< 25 vh/s),
// todo título embaralhável visível precisa estar com o texto final (nunca "RESOLUÇÃO #G7E73" parado).
import { chromium } from 'playwright'

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
await page.goto('http://localhost:5173/?rec=1&drive=1')
await page.waitForFunction(() => window.__rec)
await page.evaluate(() => window.__rec.ready)
const res = await page.evaluate(async () => {
  const r = window.__rec
  const bad = []
  let slow = 0
  for (let t = 0; t <= r.duration; t += 1 / 30) {
    r.seek(t)
    const vel = Math.abs(r.vhAt(t + 0.05) - r.vhAt(t - 0.05)) / 0.1
    if (vel >= 25) continue
    slow++
    document.querySelectorAll('[data-final]').forEach((el) => {
      const cs = getComputedStyle(el)
      const box = el.getBoundingClientRect()
      const onScreen = box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth
      let vis = onScreen && cs.visibility !== 'hidden' && +cs.opacity > 0.05
      for (let p = el.parentElement; vis && p; p = p.parentElement) {
        const ps = getComputedStyle(p)
        if (+ps.opacity < 0.05 || ps.visibility === 'hidden') vis = false
      }
      if (vis && el.textContent !== el.dataset.final) bad.push(`${t.toFixed(2)}s: "${el.textContent}"`)
    })
  }
  return { slow, bad }
})
console.log(`quadros lentos verificados: ${res.slow}; problemas: ${res.bad.length}`)
res.bad.slice(0, 20).forEach((b) => console.log('  ', b))
await browser.close()
process.exit(res.bad.length ? 1 : 0)
