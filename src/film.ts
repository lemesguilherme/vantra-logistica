// Sequência de quadros num <canvas> fixo, ligada ao scroll (técnica dos sites da Apple).
// O quadro é desenhado dentro de uma "câmera" animável (zoom, ponto focal, bordas esfumadas),
// e o quadro fracionário mistura os dois vizinhos já carregados para o scrub ficar liso.
import gen from './generated.json'

export const FRAME_W = 1280 // unidades lógicas do quadro (os arquivos têm 1920 no desktop e 1280 no celular)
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

const pad = (i: number) => String(i).padStart(4, '0')
const src = (i: number, mobile: boolean) => `/${mobile ? 'frames-m' : 'frames'}/${pad(i)}.webp`
const P = gen.previews // atlas de prévias: 1 a cada `stride` quadros, numa grade `cols` × n
const PREVIEW_STRIDE: number = P.stride
type Rect = { x: number; y: number; w: number; h: number }

const Tier = { None: 0, Preview: 1, Mid: 2, Full: 3 } as const
type Tier = (typeof Tier)[keyof typeof Tier]

export class Film {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  imgs: (HTMLImageElement | undefined)[] = []
  rects: (Rect | undefined)[] = [] // recorte dentro do atlas (só nas prévias)
  tier: Tier[] = [] // melhor versão já decodificada de cada quadro
  blankFrames = 0 // quadros desenhados sem nenhuma imagem disponível (medido por scripts/preload_time.mjs)
  frame = 1
  prevFrame = 1
  hq = false // modo gravação: mistura sempre com o vizinho (o custo não importa)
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

  /**
   * Carga em duas fases.
   * 1) "pronto": os `firstFull` primeiros quadros (o hero) + o atlas de prévias (uma imagem só com
   *    1 a cada 8 quadros do filme inteiro, 400 px). São ~21 requisições: numa conexão real o que
   *    pesa é a latência de cada uma, não os bytes. O canvas já tem algo para desenhar em qualquer
   *    posição do scroll. No desktop o hero entra na versão de 1280 px (frames-m/): ele é
   *    desenhado afastado e não precisa da de 1920, que chega depois, com prioridade menor.
   * 2) em segundo plano: os quadros completos restantes, sempre o mais próximo da posição atual
   *    primeiro (com preferência para a frente, que é para onde o scroll costuma ir). Cada quadro
   *    completo substitui a prévia daquele trecho.
   * `all` resolve quando todos os quadros completos chegaram (o modo gravação espera por ele).
   */
  load(onProgress: (p: number) => void, opts: { firstFull: number }): { ready: Promise<void>; all: Promise<void> } {
    const mobile = this.step === 2
    const fullSet: number[] = []
    for (let i = 1; i <= FRAME_COUNT; i += this.step) fullSet.push(i)
    type Task = { i: number; tier: Tier } | { atlas: true }
    const readyQueue: Task[] = [{ atlas: true }]
    const heroTier = mobile ? Tier.Full : Tier.Mid
    for (const i of fullSet) if (i <= opts.firstFull) readyQueue.push({ i, tier: heroTier })
    const pendingFull = new Set(mobile ? fullSet.filter((i) => i > opts.firstFull) : fullSet)

    const need = readyQueue.length
    let readyDone = 0
    let fullLeft = fullSet.length
    let resolveReady!: () => void
    let resolveAll!: () => void
    const ready = new Promise<void>((r) => (resolveReady = r))
    const all = new Promise<void>((r) => (resolveAll = r))

    // próximo quadro completo: o mais perto da posição atual (para trás "custa" o dobro)
    const pickNearest = () => {
      const f = this.frame
      let best = -1
      let bestScore = Infinity
      for (const i of pendingFull) {
        const d = i - f
        // quem já tem a versão de 1280 px só sobe para 1080p depois dos vizinhos que não têm nada
        const score = (d >= 0 ? d : -d * 2) + ((this.tier[i] ?? 0) >= Tier.Mid ? 40 : 0)
        if (score < bestScore) (bestScore = score), (best = i)
      }
      if (best > 0) pendingFull.delete(best)
      return best
    }

    const set = (i: number, img: HTMLImageElement, tier: Tier, rect?: Rect) => {
      // nunca troca uma versão melhor por uma pior que chegou depois
      if ((this.tier[i] ?? Tier.None) >= tier) return
      this.imgs[i] = img
      this.rects[i] = rect
      this.tier[i] = tier
      if (Math.abs(i - this.frame) < PREVIEW_STRIDE * 2) this.dirty = true
    }

    const next = () => {
      let task: Task | undefined = readyQueue.shift()
      const isReadyTask = !!task
      if (!task) {
        const i = pickNearest()
        if (i < 0) return
        task = { i, tier: Tier.Full }
      }
      const t = task
      const img = new Image()
      img.decoding = 'async'
      img.src = 'atlas' in t ? P.file : t.tier === Tier.Full ? src(t.i, mobile) : src(t.i, true)
      const finish = () => {
        if (img.naturalWidth > 0) {
          if ('atlas' in t) {
            for (let i = 1, k = 0; i <= FRAME_COUNT; i += PREVIEW_STRIDE, k++) {
              set(i, img, Tier.Preview, { x: (k % P.cols) * P.w, y: Math.floor(k / P.cols) * P.h, w: P.w, h: P.h })
            }
          } else set(t.i, img, t.tier)
        }
        if (isReadyTask) {
          readyDone++
          onProgress(readyDone / need)
          if (readyDone === need) resolveReady()
        }
        if (!('atlas' in t) && t.tier === Tier.Full && --fullLeft === 0) resolveAll()
        next()
      }
      img.decode().then(finish, finish)
    }
    for (let k = 0; k < 10; k++) next() // 10 em paralelo (HTTP/2)
    return { ready, all }
  }

  private draw(i: number, r: { x: number; y: number; w: number; h: number }) {
    const img = this.imgs[i]!
    const c = this.rects[i]
    if (c) this.ctx.drawImage(img, c.x, c.y, c.w, c.h, r.x, r.y, r.w, r.h)
    else this.ctx.drawImage(img, r.x, r.y, r.w, r.h)
  }

  /** Quadro carregado mais próximo (qualquer qualidade) numa direção; -1 se não houver. */
  private nearest(f: number, dir: -1 | 1): number {
    for (let i = dir < 0 ? Math.floor(f) : Math.ceil(f); i >= 1 && i <= FRAME_COUNT; i += dir) {
      if (this.tier[i]) return i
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
    const a = lo > 0 ? lo : hi
    if (a < 0) {
      this.blankFrames++
      return
    }
    const b = lo > 0 && hi > 0 && hi !== lo ? hi : -1
    const t = b > 0 ? (this.frame - lo) / (hi - lo) : 0

    ctx.imageSmoothingQuality = 'high'
    ctx.globalAlpha = 1
    this.draw(a, r)
    // Mistura com o quadro vizinho só com scroll lento: com scroll rápido o movimento já esconde o
    // salto entre quadros, e a segunda drawImage da tela inteira custaria o dobro.
    const speed = Math.abs(this.frame - this.prevFrame)
    this.prevFrame = this.frame
    if (b > 0 && t > 0.04 && (this.hq || speed < 0.35)) {
      ctx.globalAlpha = t
      this.draw(b, r)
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
