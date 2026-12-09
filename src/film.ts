// Sequência de quadros num <canvas> fixo, ligada ao scroll (técnica dos sites da Apple).
// O quadro é desenhado dentro de uma "câmera" animável (zoom, ponto focal, bordas esfumadas),
// e o quadro fracionário mistura os dois vizinhos já carregados para o scrub ficar liso.
import gen from './generated.json'

export const FRAME_W = 1280
export const FRAME_H = 720
// Mapa da sequência (1-based), produzido por `npm run assets` (scripts/build_frames.py):
//   1…studioEnd           estúdio: guindaste tira o contêiner e carrega o caminhão
//   …pushEnd              estúdio: câmera começa a se aproximar
//   oceanStart…           oceano: navio visto de cima (a transição instável da fonte fica de fora)
//   cloudsStart…end       subida pelas nuvens
export const F = gen.frames
export const TRUCK = gen.truck
export const FRAME_COUNT = F.count

export const STUDIO_BG = '#EFEDE8'

export type Camera = {
  zoom: number // 1 = base (cover no desktop)
  cover: number // 0 = quadro na largura da tela (celular), 1 = cover
  fx: number // ponto do quadro (0–1) …
  fy: number
  sx: number // … que fica neste ponto da tela (0–1)
  sy: number
  feather: number // borda esfumada, fração do lado menor do quadro
  bg: string // cor de fundo atrás do quadro
}

// '#EFEDE8' → 'rgba(239,237,232,a)'
const hexA = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

const src = (i: number, mobile: boolean) => `/${mobile ? 'frames-m' : 'frames'}/${String(i).padStart(4, '0')}.webp`

export class Film {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  imgs: (HTMLImageElement | undefined)[] = []
  loaded: boolean[] = []
  frame = 1
  prevFrame = 1
  hq = false // modo gravação: mistura sempre e suavização máxima (o custo não importa)
  zoomMul = 1 // multiplicador separado, para a intro não brigar com a timeline do scroll
  cam: Camera = { zoom: 1, cover: 1, fx: 0.5, fy: 0.5, sx: 0.5, sy: 0.5, feather: 0, bg: STUDIO_BG }
  dpr = 1
  w = 0
  h = 0
  dirty = true
  step: number
  private last = ''

  constructor(canvas: HTMLCanvasElement, opts: { mobile: boolean }) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true })!
    // No celular carregamos um quadro sim, outro não (12 fps efetivos, metade do peso)
    this.step = opts.mobile ? 2 : 1
    this.resize()
  }

  resize() {
    const max = this.step === 2 ? 1.5 : 2
    this.dpr = Math.min(window.devicePixelRatio || 1, max)
    this.w = window.innerWidth
    this.h = window.innerHeight
    this.canvas.width = Math.round(this.w * this.dpr)
    this.canvas.height = Math.round(this.h * this.dpr)
    this.canvas.style.width = this.w + 'px'
    this.canvas.style.height = this.h + 'px'
    this.dirty = true
  }

  /** Ordem inteligente: a cada 8, depois 4, 2 e 1. Resolve quando `readyAt` (0–1) estiver carregado. */
  load(onProgress: (p: number) => void, readyAt = 0.5): { ready: Promise<void>; all: Promise<void> } {
    const order: number[] = []
    const seen = new Set<number>()
    for (const stride of [8, 4, 2, 1]) {
      if (stride < this.step) continue
      for (let i = 1; i <= FRAME_COUNT; i += stride) if (!seen.has(i)) (seen.add(i), order.push(i))
    }
    const total = order.length
    const need = Math.ceil(total * readyAt)
    let done = 0
    let resolveReady!: () => void
    let resolveAll!: () => void
    const ready = new Promise<void>((r) => (resolveReady = r))
    const all = new Promise<void>((r) => (resolveAll = r))
    let cursor = 0
    const next = () => {
      if (cursor >= total) return
      const i = order[cursor++]
      const img = new Image()
      img.decoding = 'async'
      img.src = src(i, this.step === 2)
      const finish = () => {
        this.imgs[i] = img
        this.loaded[i] = true
        done++
        onProgress(Math.min(1, done / need))
        if (done === need) resolveReady()
        if (done === total) resolveAll()
        if (Math.abs(i - this.frame) < 10) this.dirty = true
        next()
      }
      img.decode().then(finish, finish)
    }
    for (let k = 0; k < 6; k++) next() // 6 em paralelo
    return { ready, all }
  }

  private nearest(f: number, dir: -1 | 1): number {
    let i = dir < 0 ? Math.floor(f) : Math.ceil(f)
    for (let k = 0; k < 64; k++, i += dir) {
      if (i < 1 || i > FRAME_COUNT) break
      if (this.loaded[i]) return i
    }
    return -1
  }

  /** Retângulo do quadro na tela (px CSS). Usado também para alinhar camadas DOM ao filme. */
  rect(cam: Camera = this.cam) {
    const wf = this.w / FRAME_W
    const cov = Math.max(this.w / FRAME_W, this.h / FRAME_H)
    const s = (wf + (cov - wf) * cam.cover) * cam.zoom * this.zoomMul
    const w = FRAME_W * s
    const h = FRAME_H * s
    return { x: cam.sx * this.w - cam.fx * w, y: cam.sy * this.h - cam.fy * h, w, h, s }
  }

  render() {
    const c = this.cam
    const key = `${this.frame.toFixed(3)}|${this.zoomMul}|${c.zoom}|${c.cover}|${c.fx}|${c.fy}|${c.sx}|${c.sy}|${c.feather}|${c.bg}`
    if (!this.dirty && key === this.last) return
    this.last = key
    this.dirty = false

    const { ctx, dpr } = this
    const r = this.rect()
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = c.bg
    ctx.fillRect(0, 0, this.w, this.h)

    const lo = this.nearest(this.frame, -1)
    const hi = this.nearest(this.frame, 1)
    const a = lo > 0 ? this.imgs[lo] : hi > 0 ? this.imgs[hi] : undefined
    if (!a) return
    const b = lo > 0 && hi > 0 && hi !== lo ? this.imgs[hi] : undefined
    const t = b ? (this.frame - lo) / (hi - lo) : 0

    ctx.imageSmoothingQuality = this.hq ? 'high' : 'medium'
    ctx.globalAlpha = 1
    ctx.drawImage(a, r.x, r.y, r.w, r.h)
    // Mistura com o quadro vizinho só com scroll lento: com scroll rápido o movimento já esconde o
    // salto entre quadros, e a segunda drawImage da tela inteira custaria o dobro.
    const speed = Math.abs(this.frame - this.prevFrame)
    this.prevFrame = this.frame
    if (b && t > 0.04 && (this.hq || speed < 0.35)) {
      ctx.globalAlpha = t
      ctx.drawImage(b, r.x, r.y, r.w, r.h)
      ctx.globalAlpha = 1
    }

    if (c.feather > 0) {
      // Bordas esfumadas: como o fundo é liso, basta pintar 4 degradês da cor do fundo (opaca →
      // transparente) por cima das bordas do quadro. Nos cantos as duas faixas se multiplicam,
      // o mesmo resultado de uma máscara, sem buffer fora da tela.
      const f = Math.min(r.w, r.h) * c.feather
      const solid = c.bg
      const clear = hexA(c.bg, 0)
      const band = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
        const g = ctx.createLinearGradient(x0, y0, x1, y1)
        g.addColorStop(0, solid)
        g.addColorStop(1, clear)
        ctx.fillStyle = g
        ctx.fillRect(rx, ry, rw, rh)
      }
      band(r.x, 0, r.x + f, 0, r.x, r.y, f, r.h)
      band(r.x + r.w, 0, r.x + r.w - f, 0, r.x + r.w - f, r.y, f, r.h)
      band(0, r.y, 0, r.y + f, r.x, r.y, r.w, f)
      band(0, r.y + r.h, 0, r.y + r.h - f, r.x, r.y + r.h - f, r.w, f)
    }
  }
}
