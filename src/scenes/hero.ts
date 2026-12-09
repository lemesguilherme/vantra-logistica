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

function craneImage(file: string) {
  // <picture> fora do DOM só para escolher AVIF/WebP; a imagem vai para o canvas
  const pic = document.createElement('picture')
  pic.innerHTML = `<source type="image/avif" srcset="/img/${file}.avif"><img src="/img/${file}.webp" alt="">`
  const img = pic.querySelector('img')!
  img.decode().catch(() => {})
  return img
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

// Âncora do título na ponta da lança (desktop). A distância entre a base de "BRASIL." e a ponta
// muda com o tamanho da tela (encostava em 1280–1366 e abria um vão a partir de 1440), e um
// contato tangente parece esbarrão. O bloco de texto do hero (eyebrow, título e frase) desce ou
// sobe para a ponta entrar sempre OVERLAP × corpo da fonte na base da última linha: a mesma
// composição em qualquer desktop, cobrindo só um pedaço pequeno de uma letra.
const OVERLAP = 0.25
const MAX_SHIFT = 0.1 // da altura da tela
const measure = document.createElement('canvas').getContext('2d')!

export function anchorHeroTitle(tip: () => { x: number; y: number } | null) {
  const root = document.documentElement
  const title = document.querySelector<HTMLElement>('.s1__title')!
  // caixa da última linha: a máscara do SplitText (fixa, as letras deslizam dentro dela) ou, sem
  // SplitText (movimento reduzido), a última caixa de linha do próprio texto
  const masks = title.querySelectorAll<HTMLElement>('.split-line-mask')
  let last: DOMRect | undefined
  if (masks.length) last = masks[masks.length - 1].getBoundingClientRect()
  else {
    const range = document.createRange()
    range.selectNodeContents(title)
    const rects = [...range.getClientRects()].filter((r) => r.width > 0)
    last = rects.sort((a, b) => a.top - b.top || b.width - a.width).at(-1)
  }
  const t = tip()
  const current = parseFloat(getComputedStyle(root).getPropertyValue('--hero-dy')) || 0
  let dy = 0
  if (t && last) {
    const box = last
    const cs = getComputedStyle(title)
    const size = parseFloat(cs.fontSize)
    const lh = parseFloat(cs.lineHeight)
    measure.font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`
    const m = measure.measureText('L')
    const A = m.fontBoundingBoxAscent
    const D = m.fontBoundingBoxDescent
    // linha de base da última linha, sem o deslocamento já aplicado
    const baseline = box.top - current + (lh - (A + D)) / 2 + A
    if (t.x > box.left && t.x < box.right) {
      const max = MAX_SHIFT * window.innerHeight
      dy = Math.max(-max, Math.min(max, t.y + OVERLAP * size - baseline))
    }
  }
  root.style.setProperty('--hero-dy', `${dy.toFixed(2)}px`)
}

/** Ponta da lança na tela, com a câmera no repouso do hero (e sem o zoom da intro). */
export function heroTip(film: Film, rest: Camera) {
  const t = CRANE['1920'].tip
  return () => {
    const zm = film.zoomMul
    film.zoomMul = 1
    const r = film.rect(rest)
    film.zoomMul = zm
    return { x: r.x + t.x * r.s, y: r.y + t.y * r.s }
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
  // ponta da lança na tela (para a âncora do título), a partir da caixa do próprio recorte. Depois
  // da âncora, o recorte é limitado à caixa do título (fora dela o fundo já mostra o guindaste)
  return {
    tip: () => {
      const r = pic.getBoundingClientRect()
      const k = r.width / b.w
      return { x: r.left + (b.tip.x - b.x) * k, y: r.top + (b.tip.y - b.y) * k }
    },
    clip: () => {
      const p = pic.getBoundingClientRect()
      const t = document.querySelector('.s1__title')!.getBoundingClientRect()
      const v = (n: number) => `${Math.max(0, n).toFixed(1)}px`
      pic.style.clipPath = `inset(${v(t.top - p.top - 2)} ${v(p.right - t.right - 2)} ${v(p.bottom - t.bottom - 2)} ${v(t.left - p.left - 2)})`
    },
  }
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
