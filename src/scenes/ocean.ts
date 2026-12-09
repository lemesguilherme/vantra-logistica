import gsap from 'gsap'
import type { Ctx } from '../main'
import { at } from '../timeline'
import { F } from '../film'
import { countUp } from '../fx'

// Cena 5 — o navio no oceano (revelado pelas portas da cena 4). Três cards brancos entram por
// máscara, um de cada lado do navio, com um parallax leve; a câmera faz um zoom lento.
export const OCEAN_END_FRAME = F.cloudsStart - 7 // primeiras nuvens começam a entrar

export function ocean({ tl, film, mobile }: Ctx) {
  const s = at('ocean')
  const fixed = { immediateRender: false }
  const cards = gsap.utils.toArray<HTMLElement>('.s5__card')
  gsap.set(cards, { autoAlpha: 0 })
  gsap.set('.s5__eyebrow', { autoAlpha: 0 })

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
    const n = c.querySelector<HTMLElement>('[data-count-to]')
    if (n) countUp(tl, n, t + 6, 24)
  })

  // saída
  tl.to(cards, { autoAlpha: 0, y: -40, stagger: 4, duration: 14, ease: 'power2.in' }, s.to - 26)
  tl.to('.s5__eyebrow', { autoAlpha: 0, duration: 10 }, s.to - 20)
  tl.set('.s5', { visibility: 'hidden' }, s.to + 2)
}
