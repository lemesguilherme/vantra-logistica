import gsap from 'gsap'
import type { Ctx } from '../main'
import { at } from '../timeline'
import { F } from '../film'
import { countUp } from '../fx'

// Cena 5 — o navio no oceano (revelado pelas portas da cena 4). Três cards de vidro escuro entram
// por máscara, um de cada lado do navio, com um parallax leve; uma linha fina liga cada card a um
// ponto do casco. A câmera faz um zoom lento.
export const OCEAN_END_FRAME = F.cloudsStart - 7 // primeiras nuvens começam a entrar

// O navio fica parado no centro do quadro durante a cena (a câmera da fonte o acompanha).
// Pontos do casco onde cada linha termina, em unidades do quadro (1280 × 720): bordo esquerdo,
// direito, esquerdo, na altura de cada card.
const HULL = [
  { x: 573, y: 250 },
  { x: 708, y: 380 },
  { x: 573, y: 520 },
]

export function ocean({ tl, film, mobile }: Ctx) {
  const s = at('ocean')
  const fixed = { immediateRender: false }
  const layer = document.querySelector<HTMLElement>('.s5')!
  const cards = gsap.utils.toArray<HTMLElement>('.s5__card')
  gsap.set(cards, { autoAlpha: 0 })
  gsap.set('.s5__eyebrow', { autoAlpha: 0 })

  // Linhas: saem da lateral do card voltada para o navio e "crescem" até o casco (draw 0→1).
  // Recalculadas a cada quadro: acompanham o parallax dos cards e o zoom da câmera.
  const links = [...layer.querySelectorAll<SVGGElement>('.s5__links g')].map((g) => ({
    g,
    line: g.querySelector('line')!,
    dot: g.querySelector('circle')!,
    draw: 0,
  }))
  const drawLinks = () => {
    if (mobile || layer.style.visibility !== 'visible') return
    const r = film.rect()
    links.forEach((l, i) => {
      const c = cards[i]
      const op = Number(gsap.getProperty(c, 'autoAlpha')) * Math.min(1, l.draw * 4)
      l.g.style.opacity = String(op)
      if (op <= 0) return
      const b = c.getBoundingClientRect()
      const hx = r.x + HULL[i].x * r.s
      const hy = r.y + HULL[i].y * r.s
      const left = b.left + b.width / 2 < hx // card à esquerda do navio
      const x0 = left ? b.right : b.left
      const y0 = b.top + Math.min(b.height * 0.5, 64)
      const x1 = x0 + (hx - x0) * l.draw
      const y1 = y0 + (hy - y0) * l.draw
      l.line.setAttribute('x1', String(x0))
      l.line.setAttribute('y1', String(y0))
      l.line.setAttribute('x2', String(x1))
      l.line.setAttribute('y2', String(y1))
      l.dot.setAttribute('cx', String(x1))
      l.dot.setAttribute('cy', String(y1))
      l.dot.style.opacity = String(Math.max(0, l.draw * 5 - 4)) // ponto só aparece ao chegar no casco
    })
  }
  if (!mobile) gsap.ticker.add(drawLinks)

  tl.set('.s5', { visibility: 'visible' }, s.from - 12)
  // o filme anda desde a abertura das portas
  tl.to(film, { frame: OCEAN_END_FRAME, duration: s.to - s.from + 30 }, s.from - 30)
  tl.to(film.cam, { zoom: 1.07, duration: s.to - s.from + 30, ease: 'sine.inOut' }, s.from - 30)

  tl.fromTo('.s5__eyebrow', { autoAlpha: 0, y: 14 }, { ...fixed, autoAlpha: 1, y: 0, duration: 12 }, s.from + 6)
  cards.forEach((c, i) => {
    const t = s.from + 12 + i * 16
    tl.fromTo(
      c,
      { autoAlpha: 1, clipPath: 'inset(100% 0% 0% 0% round 14px)', y: 70 },
      { ...fixed, autoAlpha: 1, clipPath: 'inset(0% 0% 0% 0% round 14px)', y: 0, duration: 24, ease: 'power3.out' },
      t,
    )
    // parallax: cada card sobe num ritmo diferente
    tl.fromTo(c, { yPercent: 0 }, { ...fixed, yPercent: mobile ? -8 : -(30 + i * 22), duration: s.to - t, ease: 'none' }, t)
    tl.fromTo(links[i], { draw: 0 }, { ...fixed, draw: 1, duration: 18, ease: 'power2.inOut' }, t + 12)
    const n = c.querySelector<HTMLElement>('[data-count-to]')
    if (n) countUp(tl, n, t + 6, 24)
  })

  // saída
  tl.to(cards, { autoAlpha: 0, y: -40, stagger: 4, duration: 14, ease: 'power2.in' }, s.to - 26)
  tl.to('.s5__eyebrow', { autoAlpha: 0, duration: 10 }, s.to - 20)
  tl.set('.s5', { visibility: 'hidden' }, s.to + 2)
}
