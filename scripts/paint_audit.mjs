// Quem faz repaint durante o scroll? Trace do Chrome (eventos Paint) no celular emulado (390×844 @3,
// toque), rolando o filme inteiro em ~20 s em velocidade constante. Agrupa por cena e por elemento:
// "pinturas por quadro" perto de 1 = repinta a cada quadro naquela cena (o que só o canvas e
// transformações compostas deveriam fazer, e transformações nem pintam).
// Uso: npm run build && node scripts/paint_audit.mjs
import { preview } from 'vite'
import { chromium } from 'playwright'

const server = await preview({ preview: { port: 4326, strictPort: true }, logLevel: 'warn' })
const browser = await chromium.launch({ channel: 'chromium', args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
const cdp = await ctx.newCDPSession(page)
await page.goto('http://localhost:4326/?perf')
await page.waitForFunction(() => !document.querySelector('.preloader'), null, { timeout: 90000 })
await page.waitForTimeout(3000)

const events = []
cdp.on('Tracing.dataCollected', (e) => events.push(...e.value))
const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r))
await cdp.send('Tracing.start', {
  traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline'] },
  transferMode: 'ReportEvents',
})
const framesPerScene = await page.evaluate(
  () =>
    new Promise((res) => {
      const count = {}
      const L = window.__lenis
      const max = document.documentElement.scrollHeight - innerHeight
      const T = 20000
      const t0 = performance.now()
      let scene = -1
      const S = [0, 130, 300, 470, 650, 800, 1000]
      const loop = () => {
        const p = Math.min(1, (performance.now() - t0) / T)
        L.scrollTo(p * max * 0.93, { immediate: true, force: true })
        const v = window.__tl.time()
        let i = 0
        while (i < 5 && v >= S[i + 1]) i++
        if (i !== scene) console.timeStamp(`cena:${(scene = i)}`)
        count[i] = (count[i] ?? 0) + 1
        if (p < 1) requestAnimationFrame(loop)
        else res(count)
      }
      requestAnimationFrame(loop)
    }),
)
await cdp.send('Tracing.end')
await done

// linha do tempo das cenas e dos quadros
const marks = events.filter((e) => e.name === 'TimeStamp' && String(e.args?.data?.message).startsWith('cena:'))
  .map((e) => ({ ts: e.ts, i: +e.args.data.message.slice(5) }))
const sceneAt = (ts) => {
  let i = -1
  for (const m of marks) if (m.ts <= ts) i = m.i
  return i
}
const paints = events.filter((e) => e.name === 'Paint')
const nodeIds = [...new Set(paints.map((e) => e.args?.data?.nodeId).filter(Boolean))]
const desc = {}
await cdp.send('DOM.getDocument', { depth: -1 })
for (const id of nodeIds) {
  try {
    const { object } = await cdp.send('DOM.resolveNode', { backendNodeId: id })
    const { result } = await cdp.send('Runtime.callFunctionOn', {
      objectId: object.objectId,
      functionDeclaration:
        'function(){const e=this.nodeType===1?this:this.parentElement;if(!e)return "#document";return e.tagName.toLowerCase()+(e.className&&typeof e.className==="string"?"."+e.className.trim().split(/\\s+/).join("."):"")}',
      returnByValue: true,
    })
    desc[id] = result.value
  } catch {
    desc[id] = `#${id}`
  }
}
const NAMES = ['Pátio', 'Carga', 'Serviços', 'Rede', 'Oceano', 'Céu']
console.log(`celular 390×844 @3 · ${Object.values(framesPerScene).reduce((a, b) => a + b, 0)} quadros (rAF) · ${paints.length} pinturas`)
for (let i = 0; i < 6; i++) {
  const ps = paints.filter((e) => sceneAt(e.ts) === i)
  const by = {}
  for (const e of ps) {
    const k = desc[e.args?.data?.nodeId] ?? '(sem nó)'
    by[k] ??= { n: 0, ms: 0 }
    by[k].n++
    by[k].ms += (e.dur ?? 0) / 1000
  }
  const nf = framesPerScene[i] ?? 1
  const total = ps.reduce((a, e) => a + (e.dur ?? 0) / 1000, 0)
  const top = Object.entries(by).sort((a, b) => b[1].n - a[1].n).slice(0, 6)
  console.log(`  ${NAMES[i]} (${nf} quadros, pintura ${(total / nf).toFixed(2)} ms/quadro): ${top.map(([k, v]) => `${k} ${(v.n / nf).toFixed(2)}/q ${(v.ms / v.n).toFixed(2)} ms`).join(' · ') || 'nenhuma pintura'}`)
}
await browser.close()
await new Promise((res) => server.httpServer.close(res))
