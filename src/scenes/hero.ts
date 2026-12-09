import gsap from 'gsap'
import SplitText from 'gsap/SplitText'
import type { Ctx } from '../main'
import type { Camera, Film } from '../film'
import { at } from '../timeline'
import gen from '../generated.json'

// Cena 1 — o quadro começa "afastado" (menor, no canto inferior direito, bordas esfumadas no
// #EFEDE8) para o título gigante respirar; com o scroll a câmera mergulha num close do guindaste.
//
// O close também esconde uma inconsistência da sequência original: nos quadros 38–76 entra um caminhão branco
// (outro modelo) que só vira o de cabine grafite no 77, e ainda anda até ~98. Nos quadros 66–76
// a cabine branca passa na frente da pilha (x ≈ 890 de 1280, y > 474). O close (1,46× → 1,5×,
// quadros da cena 1 em 1080p) mostra só a janela x ≈ 0–860 do quadro; a câmera só recua com o
// grafite já parado (~98). Conferir com `node scripts/check_white.mjs` (e `--mobile`).
export const WHITE_TRUCK = { first: 38, last: 76, parked: 98 }

// Janela do close: zoom relativo ao cover (desktop) ou à largura (celular), mesmo enquadramento
const close = (mobile: boolean) =>
  mobile
    ? { zoom: 1.46, cover: 0, fx: 0.3355, fy: 0.42, sx: 0.5, sy: 0.6, feather: 0 }
    : { zoom: 1.46, cover: 1, fx: 0.3355, fy: 0.42, sx: 0.5, sy: 0.5, feather: 0 }
// Câmera de repouso do hero (o quadro afastado, no canto inferior direito)
export const heroRest = (mobile: boolean) =>
  mobile
    ? { zoom: 1.12, cover: 0, fx: 0.5, fy: 0.5, sx: 0.5, sy: 0.73, feather: 0.16 }
    : { zoom: 0.6, cover: 1, fx: 0.5, fy: 0.5, sx: 0.665, sy: 0.7, feather: 0.08 }
export function heroCamera({ film, mobile }: Ctx) {
  Object.assign(film.cam, heroRest(mobile))
}

// Profundidade no hero (só desktop): a parte de cima do guindaste (lança, garra e contêiner
// suspenso), recortada do próprio quadro 1 por scripts/cutout_hero.py, num segundo <canvas> por
// cima do título. Em telas baixas (1280×720, 1366×768) a lança passa na frente de "BRASIL." em vez
// de esbarrar nele.
// - Pixel a pixel: o recorte é desenhado com a mesma drawImage do filme (mesma escala, origem,
//   DPR e filtro), não como <img> (que o compositor reamostraria com outro filtro). E só dentro das
//   caixas das linhas do título: fora delas o canvas já mostra o mesmo guindaste, e um pixel de
//   borda (meio objeto, meio fundo) desenhado de novo por cima de si mesmo escureceria o contorno.
// - Só existe enquanto o canvas mostra exatamente o quadro 1 (sem fração nem mistura): o scroll
//   começou a trocar quadros, ela some no mesmo tick do desenho do filme (este ticker roda depois
//   do film.render). Há uma versão para cada resolução que o filme pode estar desenhando.
// - No celular o título e o guindaste não se cruzam: sem recorte (nem download).
const CRANE = gen.heroCrane
type CraneBox = { x: number; y: number; w: number; h: number }

// uma instância por arquivo: a camada da frente e a âncora do título usam a mesma imagem
const craneImages: Record<string, HTMLImageElement> = {}
function craneImage(file: string) {
  if (craneImages[file]) return craneImages[file]
  // <picture> fora do DOM só para escolher AVIF/WebP; a imagem vai para o canvas
  const pic = document.createElement('picture')
  pic.innerHTML = `<source type="image/avif" srcset="/img/${file}.avif"><img src="/img/${file}.webp" alt="">`
  const img = pic.querySelector('img')!
  img.decode().catch(() => {})
  return (craneImages[file] = img)
}

export function heroCrane(film: Film) {
  const versions: Record<string, { img: HTMLImageElement; box: CraneBox }> = {
    frames: { img: craneImage('hero-guindaste'), box: CRANE['1920'] },
    'frames-m': { img: craneImage('hero-guindaste-1280'), box: CRANE['1280'] },
  }
  const canvas = document.createElement('canvas')
  canvas.className = 's1__crane'
  canvas.setAttribute('aria-hidden', 'true')
  document.querySelector('.s1')!.appendChild(canvas)
  const ctx = canvas.getContext('2d')!
  // máscaras das linhas do título (SplitText): caixas fixas; as letras deslizam dentro delas
  const masks = [...document.querySelectorAll<HTMLElement>('.s1__title .split-line-mask')]
  let drawnKey = ''
  gsap.ticker.add(() => {
    const d = film.drawn
    const v = d.frame === 1 && d.exact ? versions[d.file] : undefined
    const ready = !!v && v.img.complete && v.img.naturalWidth > 0
    if (!ready) {
      if (drawnKey) {
        // some e solta a memória do canvas (tela inteira em DPR 2 ≈ 20 MB); volta a alocar ao reaparecer
        canvas.style.visibility = 'hidden'
        canvas.width = canvas.height = 0
        drawnKey = ''
      }
      return
    }
    const r = film.rect()
    const lines = masks.map((m) => m.getBoundingClientRect())
    const key = `${d.file}|${r.x}|${r.y}|${r.s}|${film.dpr}|${film.w}|${film.h}|${lines.map((l) => `${l.x},${l.y},${l.width},${l.height}`).join(';')}`
    if (key === drawnKey) return
    drawnKey = key
    const W = Math.round(film.w * film.dpr)
    const H = Math.round(film.h * film.dpr)
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W
      canvas.height = H
      canvas.style.width = film.w + 'px'
      canvas.style.height = film.h + 'px'
    }
    const b = v!.box
    ctx.setTransform(film.dpr, 0, 0, film.dpr, 0, 0)
    ctx.clearRect(0, 0, film.w, film.h)
    ctx.save()
    ctx.beginPath()
    for (const l of lines) ctx.rect(l.x - 2, l.y - 2, l.width + 4, l.height + 4)
    ctx.clip()
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(v!.img, r.x + b.x * r.s, r.y + b.y * r.s, b.w * r.s, b.h * r.s)
    ctx.restore()
    canvas.style.visibility = 'visible'
  })
}

// Âncora do título na ponta da lança (desktop). A ponta deve entrar no "I" de "BRASIL." sem
// encostar em nenhuma outra letra da última linha (o "S" à esquerda fica a poucos px da lança, o
// "L" e o ponto final ficam à direita, e um contato tangente parece esbarrão). Uma fração fixa do
// corpo da fonte não serve: a proporção entre título e guindaste muda com a tela.
// Medição por pixel: a máscara alfa do próprio recorte, na posição em que ele aparece na tela, e os
// glifos de cada caractere da última linha (Range por caractere para a posição, fillText para a
// forma). O bloco de texto do hero (eyebrow, título e frase) desce ou sobe (--hero-dy) até a maior
// cobertura do "I" com zero pixel nas outras letras (com GAP px de folga). Se a ponta não cai
// sobre o "I" (telas acima de ~2300 px, onde o título para de crescer e o guindaste não), o bloco
// também anda para a direita (--hero-dx), até MAX_DX e sem a linha sair da tela; sem posição
// possível, o título fica acima da ponta, sem tocar em letra nenhuma.
const MAX_SHIFT = 0.1 // da altura da tela
const MAX_DX = 0.12 // da largura da tela
const GAP = 1 // px
const CLEAR = 0.1 // sem "I" alcançável: a ponta fica esse tanto × corpo da fonte abaixo da base
const scratch = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!

type Pt = { x: number; y: number }
type Rect = { x: number; y: number; w: number; h: number }
/** O recorte da camada da frente: imagem, caixa no quadro (com a ponta) e retângulo na tela. */
export type CraneGeo = { img: HTMLImageElement; box: CraneBox & { tip: Pt }; rect: () => Rect; after?: () => void }
type Glyph = { ch: string; left: number; right: number; px: Int32Array; top: number; bottom: number } // px: pares x,y na tela

function alphaMask(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, min: number) {
  scratch.canvas.width = w
  scratch.canvas.height = h
  scratch.clearRect(0, 0, w, h)
  draw(scratch)
  const d = scratch.getImageData(0, 0, w, h).data
  const m = new Uint8Array(w * h)
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > min ? 1 : 0
  return m
}

const waiting = new WeakSet<HTMLImageElement>()

export function anchorHeroTitle(geo: CraneGeo) {
  const root = document.documentElement
  const title = document.querySelector<HTMLElement>('.s1__title')!
  const set = (dx: number, dy: number) => {
    root.style.setProperty('--hero-dx', `${dx.toFixed(2)}px`)
    root.style.setProperty('--hero-dy', `${dy.toFixed(2)}px`)
    geo.after?.()
  }
  const { img } = geo
  if (!img.complete || !img.naturalWidth) {
    // sem a máscara ainda: recalcula quando o recorte chegar (bem antes do fim do preloader)
    if (!waiting.has(img)) {
      waiting.add(img)
      img.decode().then(() => anchorHeroTitle(geo), () => {}).finally(() => waiting.delete(img))
    }
    return
  }
  // mede sem os deslocamentos atuais: com o --hero-dx de outra largura de tela a última linha
  // poderia quebrar em duas
  const prev = [root.style.getPropertyValue('--hero-dx'), root.style.getPropertyValue('--hero-dy')]
  root.style.setProperty('--hero-dx', '0px')
  root.style.setProperty('--hero-dy', '0px')
  const restore = () => (root.style.setProperty('--hero-dx', prev[0]), root.style.setProperty('--hero-dy', prev[1]))

  // letras da última linha: a última linha do SplitText ou, sem SplitText (movimento reduzido), a
  // linha mais baixa do próprio texto
  const masks = title.querySelectorAll<HTMLElement>('.split-line-mask')
  const lines = title.querySelectorAll<HTMLElement>('.split-line')
  const scope = lines.length ? lines[lines.length - 1] : title
  const chars: { ch: string; r: DOMRect }[] = []
  const walk = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const s = n.textContent ?? ''
    for (let i = 0; i < s.length; i++) {
      if (!s[i].trim()) continue
      range.setStart(n, i)
      range.setEnd(n, i + 1)
      chars.push({ ch: s[i], r: range.getBoundingClientRect() })
    }
  }
  const bottom = Math.max(...chars.map((c) => Math.round(c.r.top)))
  const last = chars.filter((c) => Math.round(c.r.top) === bottom)
  if (!last.length) return restore()

  const cs = getComputedStyle(title)
  const size = parseFloat(cs.fontSize)
  const lh = parseFloat(cs.lineHeight)
  const upper = cs.textTransform === 'uppercase'
  const font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`
  const stretch = parseFloat(cs.fontStretch) >= 125 ? 'expanded' : 'normal'
  scratch.font = font
  const m = scratch.measureText('L')
  const A = m.fontBoundingBoxAscent
  const D = m.fontBoundingBoxDescent
  // linha de base da última linha (as letras podem estar transladadas pela intro: a vertical vem da
  // máscara da linha, a horizontal das letras)
  const base = masks.length
    ? masks[masks.length - 1].getBoundingClientRect().top + (lh - (A + D)) / 2 + A
    : last[0].r.top + A // sem SplitText a caixa do caractere é a área de conteúdo da fonte
  const pad = Math.ceil(size * 0.1)
  const glyphs: Glyph[] = last.map(({ ch, r }) => {
    const c = upper ? ch.toUpperCase() : ch
    const w = Math.ceil(r.width + 2 * pad)
    const h = Math.ceil(A + D + 2 * pad)
    const left = r.left
    const mk = alphaMask(w, h, (g) => {
      g.font = font
      g.fontStretch = stretch
      g.fillStyle = '#000'
      g.fillText(c, pad, pad + A)
    }, 102)
    const px: number[] = []
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mk[y * w + x]) px.push(left - pad + x, base - A - pad + y)
    const top = base - A - pad
    return { ch: c, left, right: left + r.width, px: Int32Array.from(px.map(Math.round)), top, bottom: top + h }
  })
  const I = glyphs.filter((g) => g.ch === 'I').at(-1)
  if (!I) return restore()

  // máscara do guindaste (e a mesma dilatada em GAP px, para as letras proibidas)
  const R = geo.rect()
  const ox = Math.floor(R.x) - GAP
  const oy = Math.floor(R.y) - GAP
  const W = Math.ceil(R.x + R.w) - ox + GAP + 1
  const H = Math.ceil(R.y + R.h) - oy + GAP + 1
  const crane = alphaMask(W, H, (g) => g.drawImage(img, R.x - ox, R.y - oy, R.w, R.h), 25)
  const near = new Uint8Array(W * H)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!crane[y * W + x]) continue
      for (let j = Math.max(0, y - GAP); j <= Math.min(H - 1, y + GAP); j++)
        for (let i = Math.max(0, x - GAP); i <= Math.min(W - 1, x + GAP); i++) near[j * W + i] = 1
    }
  const hits = (g: Glyph, mask: Uint8Array, dx: number, dy: number, stop: boolean) => {
    if (g.right + dx + pad < ox || g.left + dx - pad > ox + W || g.bottom + dy < oy || g.top + dy > oy + H) return 0
    let n = 0
    for (let k = 0; k < g.px.length; k += 2) {
      const x = g.px[k] + dx - ox
      const y = g.px[k + 1] + dy - oy
      if (x < 0 || y < 0 || x >= W || y >= H || !mask[y * W + x]) continue
      n++
      if (stop) return n
    }
    return n
  }
  const others = glyphs.filter((g) => g !== I)
  const total = I.px.length / 2
  // cobertura do "I" no deslocamento (dx, dy), ou -1 se encosta em outra letra
  const score = (dx: number, dy: number) => {
    for (const g of others) if (hits(g, near, dx, dy, true)) return -1
    return hits(I, crane, dx, dy, false) / total
  }

  const tip = { x: R.x + ((geo.box.tip.x - geo.box.x) / geo.box.w) * R.w, y: R.y + ((geo.box.tip.y - geo.box.y) / geo.box.h) * R.h }
  const maxDy = Math.round(MAX_SHIFT * window.innerHeight)
  let dxs = [0]
  if (tip.x < I.left || tip.x > I.right) {
    // a ponta fora do "I": candidatos que levam o "I" para baixo dela, sem a linha sair da tela
    const room = window.innerWidth - parseFloat(getComputedStyle(title.parentElement!).paddingRight) - (Math.max(...glyphs.map((g) => g.right)))
    const lim = Math.min(window.innerWidth * MAX_DX, room)
    const c = tip.x - (I.left + I.right) / 2
    const w = (I.right - I.left) / 2
    dxs = []
    for (let dx = Math.round(c - w); dx <= c + w; dx += 3) if (Math.abs(dx) <= lim) dxs.push(dx)
    if (!dxs.length) dxs = [0]
  }
  // descer o texto só aproxima as letras do guindaste (a lança está toda abaixo da ponta): de baixo
  // para cima, a primeira posição sem contato proibido é a borda, e o máximo do "I" fica logo nela
  let best = { cov: 0, dx: 0, dy: 0 }
  for (const dx of dxs) {
    let dy = maxDy
    while (dy >= -maxDy && score(dx, dy) < 0) dy--
    for (const end = dy - 12; dy >= Math.max(-maxDy, end); dy--) {
      const cov = score(dx, dy)
      if (cov > best.cov + 1e-6 || (cov > 0 && Math.abs(cov - best.cov) < 1e-6 && Math.abs(dx) < Math.abs(best.dx))) best = { cov, dx, dy }
    }
  }
  if (best.cov > 0) return set(best.dx, best.dy)
  // nenhuma posição alcança o "I" sem tocar outra letra: título acima da ponta
  let dy = Math.max(-maxDy, Math.min(maxDy, Math.round(tip.y - CLEAR * size - base)))
  while (dy > -maxDy && score(0, dy) < 0) dy--
  set(0, dy)
}

/** O recorte de 1280 px na tela, com a câmera no repouso do hero (e sem o zoom da intro). */
export function heroCraneGeo(film: Film, rest: Camera): CraneGeo {
  const box = CRANE['1280']
  return {
    img: craneImage('hero-guindaste-1280'),
    box,
    rect: () => {
      const zm = film.zoomMul
      film.zoomMul = 1
      const r = film.rect(rest)
      film.zoomMul = zm
      return { x: r.x + box.x * r.s, y: r.y + box.y * r.s, w: box.w * r.s, h: box.h * r.s }
    },
  }
}

// Movimento reduzido: o hero é o quadro 1 como fundo estático da seção (ver .reduced .s1 no CSS);
// o recorte vai por cima do título com a mesma geometria do background (frações do quadro).
export function heroCraneStatic() {
  const b = CRANE['1920']
  const pic = document.createElement('picture')
  pic.className = 's1__crane s1__crane--static'
  pic.setAttribute('aria-hidden', 'true')
  pic.innerHTML = '<source type="image/avif" srcset="/img/hero-guindaste.avif"><img src="/img/hero-guindaste.webp" alt="">'
  document.querySelector('.s1')!.appendChild(pic)
  pic.style.setProperty('--fx', String(b.x / 1280))
  pic.style.setProperty('--fy', String(b.y / 720))
  pic.style.setProperty('--fw', String(b.w / 1280))
  // geometria do recorte para a âncora do título, a partir da caixa do próprio <picture>. Depois
  // da âncora, o recorte é limitado à caixa do título (fora dela o fundo já mostra o guindaste)
  const geo: CraneGeo = {
    img: pic.querySelector('img')!,
    box: b,
    rect: () => {
      const r = pic.getBoundingClientRect()
      return { x: r.left, y: r.top, w: r.width, h: r.height }
    },
    after: () => {
      const p = pic.getBoundingClientRect()
      const t = document.querySelector('.s1__title')!.getBoundingClientRect()
      const v = (n: number) => `${Math.max(0, n).toFixed(1)}px`
      pic.style.clipPath = `inset(${v(t.top - p.top - 2)} ${v(p.right - t.right - 2)} ${v(p.bottom - t.bottom - 2)} ${v(t.left - p.left - 2)})`
    },
  }
  return geo
}

// Quebras de linha por breakpoint (o SplitText trata qualquer <br> como quebra forçada)
export function setLines(el: HTMLElement, mobile: boolean) {
  const txt = (mobile ? el.dataset.m : el.dataset.d) ?? el.textContent ?? ''
  el.innerHTML = txt.split('|').join('<br>')
}

export function hero(ctx: Ctx) {
  const { tl, film, mobile } = ctx
  const s = at('hero')
  const title = document.querySelector<HTMLElement>('.s1__title')!
  setLines(title, mobile)
  const split = SplitText.create(title, { type: 'lines', mask: 'lines', linesClass: 'split-line' })

  heroCamera(ctx)
  // Quadros: o trecho escondido (34→98) passa rápido, em close
  tl.to(film, { frame: 34, duration: 60 }, 0)
  tl.to(film, { frame: WHITE_TRUCK.parked, duration: 70 }, 60)
  // Câmera: mergulho até o close (o primeiro caminhão branco só aparece no quadro 38, aos ~66vh)
  tl.to(film.cam, { ...close(mobile), ease: 'power2.inOut', duration: 52 }, 8)
  // Segura o close com um dolly lento para a esquerda (a janela só se afasta da borda direita)
  tl.to(film.cam, { zoom: 1.5, fx: 0.335, fy: 0.41, ease: 'none', duration: 70 }, 60)

  // Saída do título: linhas sobem por trás da máscara
  // (fromTo com valores fixos: a intro por tempo anima as mesmas linhas e não pode "contaminar" o início)
  const fixed = { immediateRender: false }
  tl.fromTo(split.lines, { yPercent: 0 }, { ...fixed, yPercent: -110, stagger: 5, duration: 28, ease: 'power2.in' }, 8)
  tl.fromTo(
    '.s1__eyebrow, .s1__sub',
    { autoAlpha: 1, y: 0 },
    { ...fixed, autoAlpha: 0, y: -24, duration: 20, ease: 'power2.in' },
    6,
  )

  // Entrada (por tempo, depois da cortina) — o modo gravação controla a mesma timeline
  const intro = gsap.timeline({ paused: true })
  intro
    .from(split.lines, { yPercent: 110, duration: 1.1, stagger: 0.09, ease: 'expo.out' }, 0)
    .from('.s1__eyebrow', { autoAlpha: 0, y: 14, duration: 0.8, ease: 'expo.out' }, 0.15)
    .from('.s1__sub', { autoAlpha: 0, y: 14, duration: 0.8, ease: 'expo.out' }, 0.35)
    .from('.hud, .sidetab, .scrollcue, .chapters', { autoAlpha: 0, duration: 0.8, stagger: 0.06 }, 0.3)
    .from(film, { zoomMul: 0.92, duration: 1.6, ease: 'expo.out' }, 0)
  return intro
}
