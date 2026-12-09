// Contraste da trilha de capítulos ao longo do filme inteiro (WCAG AA: 4,5:1 para texto pequeno).
// A cada 10 vh (modo gravação, posição determinística): captura a trilha sem o texto (fundo real =
// pílula composta sobre o quadro) e, para cada botão visível, compõe a cor do texto (cor e
// opacidade computadas) sobre cada pixel de fundo atrás dele. Reporta o pior caso (percentil 5 dos
// pixels de fundo de cada botão) por posição.
// Uso: node scripts/check_chapters.mjs [--mobile] [--url=http://localhost:5173]   (com npm run dev)
import { chromium } from 'playwright'

const mobile = process.argv.includes('--mobile')
const url = (process.argv.find((a) => a.startsWith('--url=')) ?? '--url=http://localhost:5173').slice(6)
const b = await chromium.launch()
const p = await b.newPage(
  mobile
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1440, height: 900 } },
)
await p.goto(`${url}/?rec=1&drive=1`)
await p.waitForFunction(() => window.__rec)
await p.evaluate(() => window.__rec.ready)

const results = []
const hide = await p.addStyleTag({ content: '/* */' })
for (let vh = 0; vh <= 1000; vh += 10) {
  await p.evaluate((v) => window.__rec.seekVh(v), vh)
  // espera as transições CSS da trilha (nome do capítulo abrindo: 0,5 s) assentarem: o fade de
  // entrada passa por contraste baixo por definição e não é um estado de leitura
  await p.waitForTimeout(650)
  const info = await p.evaluate(() => {
    const nav = document.querySelector('.chapters')
    if (!nav || getComputedStyle(nav).visibility === 'hidden' || parseFloat(getComputedStyle(nav).opacity) < 0.05) return null
    const dpr = devicePixelRatio
    const parse = (c) => c.match(/[\d.]+/g).map(Number)
    return [...nav.querySelectorAll('button')]
      .filter((bt) => bt.offsetWidth > 0 && getComputedStyle(bt).display !== 'none' && bt.closest('li').offsetWidth > 0)
      .map((bt) => {
        const r = bt.getBoundingClientRect()
        const cs = getComputedStyle(bt)
        const [cr, cg, cb, ca = 1] = parse(cs.color)
        return { x: r.x * dpr, y: r.y * dpr, w: r.width * dpr, h: r.height * dpr, color: [cr, cg, cb], alpha: ca * parseFloat(cs.opacity) * parseFloat(getComputedStyle(bt.closest('.chapters')).opacity), current: bt.hasAttribute('aria-current') }
      })
  })
  if (!info || !info.length) continue
  await hide.evaluate((el) => (el.textContent = '.chapters button { color: transparent !important }'))
  const png = (await p.screenshot()).toString('base64')
  await hide.evaluate((el) => (el.textContent = '/* */'))
  // decodifica a captura no próprio navegador e calcula o contraste de cada pixel de fundo
  const worst = await p.evaluate(
    async ({ png, info }) => {
      const img = new Image()
      img.src = `data:image/png;base64,${png}`
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.width
      c.height = img.height
      const ctx = c.getContext('2d')
      ctx.drawImage(img, 0, 0)
      const lum = ([r, g, b]) => {
        const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
      }
      const ratio = (a, b) => {
        const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
        return (x + 0.05) / (y + 0.05)
      }
      let worst = Infinity
      for (const bt of info) {
        const d = ctx.getImageData(Math.floor(bt.x), Math.floor(bt.y), Math.max(1, Math.floor(bt.w)), Math.max(1, Math.floor(bt.h))).data
        const W = Math.max(1, Math.floor(bt.w))
        const H = Math.max(1, Math.floor(bt.h))
        const vals = []
        for (let y = Math.floor(H * 0.25); y < H * 0.75; y += 2)
          for (let x = 4; x < W - 4; x += 2) {
            const i = (y * W + x) * 4
            const bg = [d[i], d[i + 1], d[i + 2]]
            const fg = bg.map((v, k) => bt.color[k] * bt.alpha + v * (1 - bt.alpha))
            vals.push(ratio(fg, bg))
          }
        vals.sort((m, n) => m - n)
        if (vals.length) worst = Math.min(worst, vals[Math.floor(vals.length * 0.05)])
      }
      return worst
    },
    { png, info },
  )
  results.push({ vh, worst })
}
await b.close()
const fails = results.filter((r) => r.worst < 4.5)
const min = results.reduce((m, r) => (r.worst < m.worst ? r : m))
console.log(`${mobile ? 'celular 390×844' : 'desktop 1440×900'}: ${results.length} posições · pior contraste ${min.worst.toFixed(2)}:1 em ${min.vh} vh`)
console.log(`  abaixo de 4,5:1 em ${fails.length} posições${fails.length ? ': ' + fails.map((r) => `${r.vh} (${r.worst.toFixed(1)})`).join(' ') : ''}`)
process.exitCode = fails.length ? 1 : 0
