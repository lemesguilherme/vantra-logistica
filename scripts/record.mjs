// npm run record → out/reel_16x9.mp4 e out/reel_9x16.mp4
// 1. sobe o build de produção (vite preview, pela API do Vite)
// 2. abre o site em 1920×1080 com ?rec=1&drive=1 e avança a timeline quadro a quadro (30 fps),
//    salvando PNGs em out/rec_frames/ (o roteiro do scroll está em src/rec.ts)
// 3. desenha o mockup do notebook em HTML e salva como PNG com a tela transparente
// 4. ffmpeg: 16:9 limpo e 9:16 (1080×1920) com o notebook, fundo desfocado do próprio vídeo e
//    faixa livre em cima (~22% da altura) para o texto do Instagram
// Flags: --keep (mantém os PNGs), --from=N (retoma a captura a partir do quadro N),
//        --encode (só codifica, reaproveitando os PNGs e o mockup já salvos)
import { preview } from 'vite'
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const FPS = 30
const W = 1920
const H = 1080
const OUT = 'out'
const FRAMES = join(OUT, 'rec_frames')
const args = process.argv.slice(2)
const keep = args.includes('--keep')
const from = Number((args.find((a) => a.startsWith('--from=')) ?? '--from=0').slice(7))
const encodeOnly = args.includes('--encode')

// Layout do 9:16 (px de 1080×1920)
const V = { w: 1080, h: 1920, band: Math.round(1920 * 0.22) }
const SCREEN = { w: 972, h: 547 } // 90% da largura, 16:9
SCREEN.x = (V.w - SCREEN.w) / 2
SCREEN.y = 660 // abaixo da faixa livre (422px), notebook levemente acima do centro do resto

try {
  execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' })
} catch {
  console.error('ffmpeg não encontrado. No Windows: winget install ffmpeg (e abra um terminal novo).')
  process.exit(1)
}

mkdirSync(FRAMES, { recursive: true })
if (!encodeOnly) await capture()

async function capture() {
const server = await preview({ preview: { port: 4321, strictPort: true }, logLevel: 'warn' })
const url = 'http://localhost:4321'
const browser = await chromium.launch()

try {
  // ── 1) Captura quadro a quadro ──
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
  page.on('pageerror', (e) => console.error('pageerror', e.message))
  await page.goto(`${url}/?rec=1&drive=1`)
  await page.waitForFunction(() => window.__rec)
  await page.evaluate(() => window.__rec.ready)
  await page.evaluate(() => document.fonts.ready)
  const duration = await page.evaluate(() => window.__rec.duration)
  const total = Math.ceil(duration * FPS) + 1
  console.log(`capturando ${total} quadros (${duration}s a ${FPS} fps)…`)
  const t0 = Date.now()
  for (let i = from; i < total; i++) {
    await page.evaluate((t) => {
      window.__rec.seek(t)
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    }, i / FPS)
    await page.screenshot({ path: join(FRAMES, `${String(i).padStart(5, '0')}.png`) })
    if (i % 60 === 0) console.log(`  ${i}/${total}  (${((Date.now() - t0) / 1000).toFixed(0)}s)`)
  }

  // ── 2) Mockup do notebook (tela transparente) ──
  const mock = await browser.newPage({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: 1 })
  const B = { side: 16, top: 18, chin: 24 } // bordas da tampa
  const lid = { x: SCREEN.x - B.side, y: SCREEN.y - B.top, w: SCREEN.w + 2 * B.side, h: SCREEN.h + B.top + B.chin }
  const base = { x: lid.x - 26, y: lid.y + lid.h, w: lid.w + 52, h: 20 }
  await mock.setContent(`<!doctype html><html><head><style>
    html,body{margin:0;width:${V.w}px;height:${V.h}px;background:transparent}
    .lid{position:absolute;left:${lid.x}px;top:${lid.y}px;width:${lid.w}px;height:${lid.h}px;box-sizing:border-box;
      border-style:solid;border-width:${B.top}px ${B.side}px ${B.chin}px;border-color:#0b0c0f;border-radius:24px;
      box-shadow:0 0 0 1.5px #3b3f47, 0 0 0 3px #15171b, inset 0 0 0 1px #000}
    .cam{position:absolute;left:${lid.x + lid.w / 2 - 4}px;top:${lid.y + 6}px;width:8px;height:8px;border-radius:50%;
      background:radial-gradient(circle at 35% 35%,#2d3a52,#07090c 70%)}
    .glare{position:absolute;left:${SCREEN.x}px;top:${SCREEN.y}px;width:${SCREEN.w}px;height:${SCREEN.h}px;border-radius:6px;
      background:linear-gradient(115deg,rgba(255,255,255,.07) 0%,rgba(255,255,255,0) 38%)}
    .base{position:absolute;left:${base.x}px;top:${base.y}px;width:${base.w}px;height:${base.h}px;
      border-radius:2px 2px 18px 18px;background:linear-gradient(#4a4e57 0%,#2a2d33 35%,#121418 100%);
      box-shadow:inset 0 1px 0 rgba(255,255,255,.25)}
    .notch{position:absolute;left:${base.x + base.w / 2 - 70}px;top:${base.y}px;width:140px;height:7px;
      border-radius:0 0 8px 8px;background:#1a1c21}
    .shadow{position:absolute;left:${base.x + 30}px;top:${base.y + base.h - 6}px;width:${base.w - 60}px;height:40px;
      border-radius:50%;background:rgba(0,0,0,.6);filter:blur(18px)}
  </style></head><body>
    <div class="shadow"></div><div class="base"></div><div class="notch"></div>
    <div class="lid"></div><div class="glare"></div><div class="cam"></div>
  </body></html>`)
  const mockPng = join(OUT, 'mockup_notebook.png')
  await mock.screenshot({ path: mockPng, omitBackground: true })
  writeFileSync(join(OUT, 'mockup_layout.json'), JSON.stringify({ V, SCREEN }, null, 2))
} finally {
  await browser.close()
  await new Promise((r) => server.httpServer.close(r))
}
}

// ── 3) Vídeos ──
const ff = (a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: 'inherit' })
const x264 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-movflags', '+faststart']

console.log('codificando out/reel_16x9.mp4…')
ff(['-framerate', String(FPS), '-i', join(FRAMES, '%05d.png'), ...x264, join(OUT, 'reel_16x9.mp4')])

console.log('codificando out/reel_9x16.mp4…')
const filter = [
  // fundo: o próprio vídeo em cover, bem desfocado e escurecido
  `[0:v]scale=-2:${V.h},crop=${V.w}:${V.h},gblur=sigma=46,eq=brightness=-0.2:saturation=1.15[bg]`,
  // faixa de cima um pouco mais escura, para o texto do Instagram respirar
  `[bg]drawbox=x=0:y=0:w=${V.w}:h=${V.band}:color=black@0.18:t=fill[bg2]`,
  `[0:v]scale=${SCREEN.w}:${SCREEN.h}:flags=lanczos[scr]`,
  `[bg2][scr]overlay=${SCREEN.x}:${SCREEN.y}[v1]`,
  // o mockup entra como imagem única (sem -loop): o overlay repete o último quadro até o vídeo acabar
  // (com -loop 1 + -shortest dentro de filter_complex o ffmpeg não para nunca)
  `[v1][1:v]overlay=0:0:format=auto:eof_action=repeat,format=yuv420p[v]`,
].join(';')
ff(['-i', join(OUT, 'reel_16x9.mp4'), '-i', join(OUT, 'mockup_notebook.png'), '-filter_complex', filter, '-map', '[v]', ...x264, join(OUT, 'reel_9x16.mp4')])

if (!keep && existsSync(FRAMES)) rmSync(FRAMES, { recursive: true, force: true })
console.log('pronto: out/reel_16x9.mp4 e out/reel_9x16.mp4')
