import gsap from 'gsap'
import SplitText from 'gsap/SplitText'
import type { Ctx } from '../main'
import { at } from '../timeline'
import { F, TRUCK, STUDIO_BG } from '../film'
import { scrambler } from '../fx'
import { setLines } from './hero'

// Cena 3 — troca invisível: no último quadro da cena 1 o caminhão recortado (camada DOM) cobre
// exatamente o do canvas. O canvas some (guindaste e pilha se dissolvem no #EFEDE8), sobra só o
// caminhão; o painel azul-marinho sobe e ele "anda" apoiado na borda. O painel cobre a tela
// inteira e, por baixo, o filme já pula para o oceano (a transição instável da fonte fica escondida atrás do painel).
export function services({ tl, film, mobile }: Ctx) {
  const s = at('services')
  const root = document.documentElement
  const layer = document.querySelector<HTMLElement>('.s3')!
  const truck = layer.querySelector<HTMLImageElement>('.s3__truck')!
  const panel = layer.querySelector<HTMLElement>('.s3__panel')!
  const list = layer.querySelector<HTMLElement>('.services')!
  const title = layer.querySelector<HTMLElement>('.s3__title')!
  setLines(title, mobile)
  const split = SplitText.create(title, { type: 'lines', mask: 'lines', linesClass: 'split-line' })
  const fixed = { immediateRender: false }
  gsap.set(split.lines, { yPercent: 110 })
  gsap.set('.s3__giant, .s3__eyebrow, .s3__copy, .service', { autoAlpha: 0 })

  truck.style.width = `${TRUCK.w}px` // PNG pode ser maior (1080p); a escala usa unidades de 1280
  const HOLD = mobile ? 0.56 : 0.55 // fração da tela que o painel cobre na pausa
  const st = { on: 0, p: 0, panel: 0, drive: 0 }

  const render = () => {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const top = vh * (1 - st.panel)
    panel.style.transform = `translate3d(0,${top}px,0)`
    if (!st.on) {
      truck.style.visibility = 'hidden'
      return
    }
    // A: alinhado ao caminhão do canvas (mesma câmera, mesmo quadro)
    const r = film.rect()
    const ax = r.x + TRUCK.x * r.s
    const ay = r.y + TRUCK.y * r.s
    const aw = TRUCK.w * r.s
    // B: centralizado, rodas exatamente na borda do painel em pausa
    const bw = mobile ? vw * 0.84 : Math.min(vw * 0.4, vh * 1.05)
    const bh = (bw * TRUCK.h) / TRUCK.w
    const bx = (vw - bw) / 2 - (mobile ? 0 : vw * 0.04)
    const by = vh * (1 - HOLD) - bh
    const p = gsap.parseEase('power2.inOut')(st.p)
    const w = aw + (bw - aw) * p
    const x = ax + (bx - ax) * p + st.drive * vw
    // leve "suspensão" enquanto roda (some quando parado)
    const bob = Math.sin(st.drive * 220) * 0.6 * Math.min(1, st.drive * 40)
    const y = ay + (by - ay) * p + bob
    truck.style.visibility = 'visible'
    truck.style.transform = `translate3d(${x}px,${y}px,0) scale(${w / TRUCK.w})`
  }
  gsap.ticker.add(render)

  // Troca canvas → camada DOM (o quadro já está no fim da cena 1)
  tl.set('.s3__panel', { visibility: 'visible' }, s.from - 4)
  tl.fromTo(st, { on: 0 }, { ...fixed, on: 1, duration: 0.01 }, s.from - 4)
  tl.to('.film', { opacity: 0, duration: 22, ease: 'power1.inOut' }, s.from + 2)

  // Texto gigante atrás do caminhão, em parallax
  tl.fromTo('.s3__giant', { autoAlpha: 0, xPercent: 6 }, { ...fixed, autoAlpha: 1, duration: 26, ease: 'power1.out' }, s.from + 2)
  tl.fromTo('.s3__giant', { xPercent: 6 }, { ...fixed, xPercent: mobile ? -62 : -36, duration: 168, ease: 'none' }, s.from + 2)

  // Painel sobe até a metade e o caminhão vai para a borda
  tl.to(st, { panel: HOLD, duration: 42, ease: 'power3.inOut' }, s.from + 24)
  tl.to(st, { p: 1, duration: 42, ease: 'none' }, s.from + 24)
  tl.to(root, { '--ui-b': STUDIO_BG, '--ui-b-bg': 'rgba(8,14,34,0.6)', duration: 6 }, s.from + 40)

  // Conteúdo do painel
  tl.fromTo(split.lines, { yPercent: 110 }, { ...fixed, yPercent: 0, stagger: 4, duration: 20, ease: 'power3.out' }, s.from + 44)
  tl.fromTo('.s3__eyebrow, .s3__copy', { autoAlpha: 0, y: 14 }, { ...fixed, autoAlpha: 1, y: 0, duration: 16, ease: 'power2.out' }, s.from + 46)
  tl.fromTo('.service', { autoAlpha: 0, y: 30 }, { ...fixed, autoAlpha: 1, y: 0, stagger: 4, duration: 18, ease: 'power2.out' }, s.from + 52)
  layer.querySelectorAll<HTMLElement>('.service h3').forEach((h, i) => {
    const set = scrambler(h)
    const o = { p: 0 }
    set(0)
    tl.fromTo(o, { p: 0 }, { ...fixed, p: 1, duration: 10, onUpdate: () => set(o.p) }, s.from + 54 + i * 5)
  })
  // Serviços deslizam na horizontal
  tl.fromTo(
    list,
    { x: 0 },
    {
      ...fixed,
      x: () => -Math.max(0, list.scrollWidth - (window.innerWidth - parseFloat(getComputedStyle(panel).paddingLeft) * 2)),
      duration: 92,
      ease: 'power1.inOut',
    },
    s.from + 56,
  )

  // O caminhão roda devagar, depois sai pela direita enquanto o painel toma a tela
  tl.to(st, { drive: 0.035, duration: 44, ease: 'none' }, s.from + 66)
  tl.to(st, { drive: 1.15, duration: 44, ease: 'power2.in' }, s.from + 110)
  tl.to(st, { panel: 1, duration: 44, ease: 'power3.inOut' }, s.from + 112)
  // troca seca no instante em que a borda do painel cruza o menu (um tween passaria por cinza)
  tl.set(root, { '--ui': STUDIO_BG }, s.from + 140.5)
  tl.to('.s3__head, .services', { autoAlpha: 0, y: -40, duration: 22, ease: 'power2.in' }, s.from + 110)

  // Debaixo do painel: o filme já pula para o oceano
  tl.set(film, { frame: F.oceanStart }, s.from + 158)
  tl.set(film.cam, { zoom: 1, cover: 1, fx: 0.5, fy: 0.5, sx: 0.5, sy: 0.5, feather: 0 }, s.from + 158)
  tl.set('.film', { opacity: 1 }, s.from + 158)
  tl.fromTo(st, { on: 1 }, { ...fixed, on: 0, duration: 0.01 }, s.from + 158)
}
