// Auditoria de resolução: em cada cena (ponto de repouso + 2 pontos de transição) e em cada perfil
// de tela, calcula a AMPLIAÇÃO EFETIVA = pixels físicos da tela ÷ pixels da imagem-fonte mostrados.
// No canvas, o detalhe é limitado pelo menor entre a fonte e o buffer do canvas (limite de DPR):
//   ampliação = DPR ÷ min(px da fonte por px CSS, DPR do canvas)
// Nas imagens DOM: DPR × largura mostrada (px CSS) ÷ largura natural do arquivo.
// > 1,25× = problema, > 1,6× = ruim. Usa o modo gravação (posição determinística) com todos os
// quadros completos carregados, ou seja, o estado estável (sem prévias).
// Uso: node scripts/audit_res.mjs [--json=out/audit.json]
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'

const PROFILES = [
  { key: 'iPhone 390×844 @3', viewport: { width: 390, height: 844 }, dpr: 3, mobile: true },
  { key: 'Android 412×915 @2,6', viewport: { width: 412, height: 915 }, dpr: 2.625, mobile: true },
  { key: 'MacBook 1440×900 @2', viewport: { width: 1440, height: 900 }, dpr: 2, mobile: false },
  { key: 'Desktop 1920×1080 @1', viewport: { width: 1920, height: 1080 }, dpr: 1, mobile: false },
]

// SCENES lidas do próprio timeline.ts (fica em sincronia)
const tsrc = readFileSync('src/timeline.ts', 'utf8')
const SCENES = [...tsrc.matchAll(/key: '(\w+)', name: '([^']+)', from: (\d+), to: (\d+), rest: (\d+)/g)].map((m) => ({
  key: m[1],
  name: m[2],
  from: +m[3],
  to: +m[4],
  rest: +m[5],
}))
const POINTS = []
for (const s of SCENES) {
  const a = s.rest > s.from ? Math.round((s.from + s.rest) / 2) : Math.round(s.from + (s.to - s.from) * 0.3)
  const b = Math.round((s.rest + s.to) / 2)
  POINTS.push({ scene: s.name, vh: a, kind: 'trans.' }, { scene: s.name, vh: s.rest, kind: 'repouso' }, { scene: s.name, vh: b, kind: 'trans.' })
}
POINTS.sort((x, y) => x.vh - y.vh)

const server = await createServer({ server: { port: 5199, strictPort: true }, logLevel: 'warn' })
await server.listen()
const browser = await chromium.launch()
const rows = []
for (const p of PROFILES) {
  const page = await browser.newPage({ viewport: p.viewport, deviceScaleFactor: p.dpr, isMobile: p.mobile, hasTouch: p.mobile })
  page.on('pageerror', (e) => console.error('pageerror', e.message))
  await page.goto('http://localhost:5199/?rec=1&drive=1&perf=1')
  await page.waitForFunction(() => window.__rec && window.__film)
  await page.evaluate(() => window.__rec.ready)
  for (const pt of POINTS) {
    await page.evaluate((v) => window.__rec.seekVh(v), pt.vh)
    await page.waitForTimeout(60)
    const r = await page.evaluate(() => {
      const f = window.__film
      const dpr = devicePixelRatio
      const amp = (srcPerCss) => dpr / Math.min(srcPerCss, f.dpr)
      const out = { canvas: null, dom: [] }
      // canvas: visível?
      const op = parseFloat(getComputedStyle(document.querySelector('.film')).opacity)
      const panel = document.querySelector('.s3__panel')
      const s3op = parseFloat(getComputedStyle(document.querySelector('.s3')).opacity)
      const panelTop = panel && s3op > 0.05 && getComputedStyle(panel).visibility === 'visible' ? panel.getBoundingClientRect().top : Infinity
      const s4 = document.querySelector('.s4')
      const door = document.querySelector('.s4__door--l')
      const doorsShut = s4 && getComputedStyle(s4).visibility === 'visible' && door && door.getBoundingClientRect().right > innerWidth * 0.3
      let hidden = op < 0.05 ? 'canvas transparente' : panelTop <= 1 ? 'coberto pelo painel' : doorsShut ? 'coberto pela estrada' : ''
      const d = f.detail()
      if (d) {
        const rc = f.rect()
        // janela visível do quadro (unidades lógicas 1280×720) ∩ área do arquivo (crop)
        const x0 = Math.max(0, (0 - rc.x) / rc.s, d.crop.x)
        const x1 = Math.min(1280, (innerWidth - rc.x) / rc.s, d.crop.x + d.crop.w)
        const y0 = Math.max(0, (0 - rc.y) / rc.s, d.crop.y)
        const y1 = Math.min(720, (innerHeight - rc.y) / rc.s, d.crop.y + d.crop.h)
        const srcPerCss = d.srcPerLogical / rc.s
        out.canvas = {
          frame: Math.round(f.frame),
          file: d.file,
          a: amp(srcPerCss),
          cap: f.dpr,
          win: `${Math.round((x1 - x0) * 1.5)}×${Math.round((y1 - y0) * 1.5)}`, // em px da fonte 1080p
          hidden,
          share: Math.max(0, ((Math.min(innerWidth, rc.x + rc.w) - Math.max(0, rc.x)) * (Math.min(innerHeight, rc.y + rc.h) - Math.max(0, rc.y))) / (innerWidth * innerHeight)),
        }
      }
      const truck = document.querySelector('.s3__truck')
      if (truck && truck.complete && truck.naturalWidth && getComputedStyle(truck).visibility === 'visible' && getComputedStyle(document.querySelector('.s3')).opacity > 0.05) {
        const w = truck.getBoundingClientRect().width
        out.dom.push({ el: 'caminhão recortado', a: (dpr * w) / truck.naturalWidth, nat: truck.naturalWidth, shown: w })
      }
      if (s4 && getComputedStyle(s4).visibility === 'visible') {
        const tr = document.querySelector('.s4__truck')
        for (const [sel, name] of [['.s4__cab', 'cabine (vista de cima)'], ['.s4__trailer', 'carreta (vista de cima)']]) {
          const el = document.querySelector(sel)
          if (!tr || parseFloat(getComputedStyle(tr).opacity) < 0.05) continue
          const m = el.getScreenCTM()
          const shown = parseFloat(el.getAttribute('width')) * Math.hypot(m.a, m.b)
          const nat = sel === '.s4__cab' ? 153 : 153
          out.dom.push({ el: name, a: (dpr * shown) / nat, nat, shown })
        }
      }
      return out
    })
    rows.push({ profile: p.key, ...pt, ...r })
  }
  await page.close()
}
await browser.close()
await server.close()

const tag = (a) => (a > 1.6 ? ' ✖' : a > 1.25 ? ' ▲' : '')
const fmt = (a) => a.toFixed(2).replace('.', ',') + '×' + tag(a)
console.log('\nCANVAS — ampliação efetiva (▲ > 1,25× · ✖ > 1,6×). Janela = recorte visível em px da fonte 1080p.\n')
console.log('| cena | vh | ponto | ' + PROFILES.map((p) => p.key).join(' | ') + ' |')
console.log('|---|---|---|' + PROFILES.map(() => '---').join('|') + '|')
for (const pt of POINTS) {
  const cells = PROFILES.map((p) => {
    const r = rows.find((x) => x.profile === p.key && x.vh === pt.vh)
    if (!r?.canvas) return '–'
    if (r.canvas.hidden) return `(${r.canvas.hidden})`
    return `${fmt(r.canvas.a)} · ${r.canvas.file} · ${r.canvas.win}`
  })
  console.log(`| ${pt.scene} | ${pt.vh} | ${pt.kind} | ${cells.join(' | ')} |`)
}
console.log('\nIMAGENS DOM — ampliação efetiva (pior ponto de cada elemento)\n')
console.log('| elemento | ' + PROFILES.map((p) => p.key).join(' | ') + ' |')
console.log('|---|' + PROFILES.map(() => '---').join('|') + '|')
const els = [...new Set(rows.flatMap((r) => r.dom.map((d) => d.el)))]
for (const el of els) {
  const cells = PROFILES.map((p) => {
    const ds = rows.filter((r) => r.profile === p.key).flatMap((r) => r.dom.filter((d) => d.el === el))
    if (!ds.length) return '–'
    const worst = ds.reduce((a, b) => (b.a > a.a ? b : a))
    return `${fmt(worst.a)} (${worst.nat}px → ${Math.round(worst.shown)} css)`
  })
  console.log(`| ${el} | ${cells.join(' | ')} |`)
}
const json = (process.argv.find((a) => a.startsWith('--json=')) ?? '').slice(7)
if (json) {
  mkdirSync('out', { recursive: true })
  writeFileSync(json, JSON.stringify(rows, null, 1))
}
