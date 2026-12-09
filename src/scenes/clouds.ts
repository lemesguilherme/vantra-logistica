import gsap from 'gsap'
import SplitText from 'gsap/SplitText'
import type { Ctx } from '../main'
import { at } from '../timeline'
import { F } from '../film'
import { scrambler } from '../fx'
import { setLines } from './hero'

// Cena 6 — a câmera sobe acima do navio até o mar de nuvens lavanda. Um avião (silhueta SVG,
// com a sombra projetada nas nuvens) cruza pela direita enquanto "Resposta em 15 minutos" ocupa a
// esquerda; depois o fechamento gigante, centralizado, segura até o fim do filme.
export function clouds({ tl, film, mobile }: Ctx) {
  const s = at('clouds')
  const fixed = { immediateRender: false }
  const root = document.documentElement
  const plane = document.querySelector<SVGSVGElement>('.s6__plane')!
  const fastTitle = document.querySelector<HTMLElement>('.s6__fast-title')!
  const endTitle = document.querySelector<HTMLElement>('.s6__end-title')!
  setLines(endTitle, mobile)
  const split = SplitText.create(endTitle, { type: 'lines', mask: 'lines', linesClass: 'split-line' })

  gsap.set('.s6__eyebrow, .s6__fast-sub, .s6__cta', { autoAlpha: 0 })
  gsap.set(split.lines, { yPercent: 110 })
  gsap.set(plane, { autoAlpha: 0 })

  tl.set('.s6', { visibility: 'visible' }, s.from)

  // Subida: rápida pelas nuvens, depois quase parada no mar de nuvens
  tl.to(film, { frame: F.cloudsStart + 60, duration: 56, ease: 'power1.in' }, s.from)
  tl.to(film, { frame: F.end, duration: 130, ease: 'power1.out' }, s.from + 56)
  tl.to(film.cam, { zoom: 1, duration: 56, ease: 'power1.inOut' }, s.from)
  // nuvens claras: o menu vira escuro (troca seca, no ponto em que os dois tons empatam) e o véu
  // do topo vira claro
  tl.set(root, { '--ui': '#0e1116' }, s.from + 25)
  tl.to(
    root,
    { '--scrim': 'rgba(239,237,232,0.55)', '--pill': 'rgba(8,14,34,0)', '--pill-line': 'rgba(255,255,255,0)', duration: 6 },
    s.from + 22,
  )
  tl.set(root, { '--pill-blur': 'none' }, s.from + 28)
  tl.to(root, { '--ui-b': '#0e1116', '--ui-b-bg': 'rgba(239,237,232,0.8)', duration: 10 }, s.from + 44)

  // "Resposta em 15 minutos" (embaralha curto e assenta)
  const set = scrambler(fastTitle)
  const sp = { p: 0 }
  set(0)
  tl.fromTo('.s6__eyebrow', { autoAlpha: 0, y: 14 }, { ...fixed, autoAlpha: 1, y: 0, duration: 10 }, s.from + 50)
  tl.fromTo(sp, { p: 0 }, { ...fixed, p: 1, duration: 12, onUpdate: () => set(sp.p) }, s.from + 52)
  tl.fromTo('.s6__fast-sub', { autoAlpha: 0, y: 14 }, { ...fixed, autoAlpha: 1, y: 0, duration: 12 }, s.from + 60)
  tl.to('.s6__fast', { autoAlpha: 0, y: -30, duration: 12, ease: 'power2.in' }, s.from + 100)

  // Avião: cruza a metade direita, de baixo para cima, subindo (fica menor)
  const vw = () => window.innerWidth
  const vh = () => window.innerHeight
  const pw = () => plane.getBoundingClientRect().width || 300
  const from = { x: () => vw() * (mobile ? 0.3 : 0.5), y: () => vh() * 1.1 }
  const to = { x: () => vw() * (mobile ? 1.1 : 1.04), y: () => -vh() * 0.25 - pw() }
  const angle = () => (Math.atan2(to.x() - from.x(), from.y() - to.y()) * 180) / Math.PI
  tl.fromTo(
    plane,
    { x: from.x, y: from.y, rotation: angle, scale: 1, autoAlpha: 1 },
    { ...fixed, x: to.x, y: to.y, rotation: angle, scale: 0.8, autoAlpha: 1, duration: 92, ease: 'none' },
    s.from + 22,
  )
  tl.set(plane, { autoAlpha: 0 }, s.from + 115)

  // Fechamento
  const T = s.from + 112
  tl.fromTo(split.lines, { yPercent: 110 }, { ...fixed, yPercent: 0, stagger: 6, duration: 26, ease: 'power3.out' }, T)
  // separação RGB curta que assenta limpa (≤ ~0,4s no Reel)
  tl.fromTo(
    endTitle,
    { textShadow: '7px 0 rgba(255,40,90,.6), -7px 0 rgba(40,200,255,.6)' },
    { ...fixed, textShadow: '0px 0 rgba(255,40,90,0), 0px 0 rgba(40,200,255,0)', duration: 30, ease: 'power2.out' },
    T + 4,
  )
  tl.fromTo('.s6__cta', { autoAlpha: 0, y: 20 }, { ...fixed, autoAlpha: 1, y: 0, duration: 14, ease: 'power2.out' }, T + 30)
}
