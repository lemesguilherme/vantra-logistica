import gsap from 'gsap'
import SplitText from 'gsap/SplitText'
import type { Ctx } from '../main'
import { at } from '../timeline'
import { F } from '../film'
import { scrambler, countUp } from '../fx'
import { setLines } from './hero'

// Cena 2 — a câmera sai do close (cena 1) e recua revelando o caminhão grafite já parado; o
// contêiner desce no reboque. O recuo abre o céu do estúdio para o título e os números, que só
// entram depois dele, sem encostar no guindaste.
export function yard({ tl, film, mobile }: Ctx) {
  const s = at('yard')
  const title = document.querySelector<HTMLElement>('.s2__title')!
  setLines(title, mobile)
  const split = SplitText.create(title, { type: 'lines', mask: 'lines', linesClass: 'split-line' })
  const fixed = { immediateRender: false }
  // Estado inicial explícito: os fromTo não renderizam antes de começar
  gsap.set(split.lines, { yPercent: 110 })
  gsap.set('.s2__eyebrow, .stat', { autoAlpha: 0 })

  tl.set('.s2', { visibility: 'visible' }, s.from)
  tl.to(film, { frame: F.studioEnd, duration: s.to - s.from - 4 }, s.from)
  const PULL = 48 // recuo da câmera, em vh
  tl.to(
    film.cam,
    mobile
      ? { zoom: 1.25, fx: 0.56, fy: 0.5, sx: 0.5, sy: 0.76, feather: 0.1, ease: 'power2.inOut', duration: PULL }
      : { zoom: 0.78, fx: 0.5, fy: 0.5, sx: 0.5, sy: 0.665, feather: 0.06, ease: 'power2.inOut', duration: PULL },
    s.from,
  )
  const T = s.from + PULL - 12 // texto entra no fim do recuo

  // Entrada
  tl.fromTo(split.lines, { yPercent: 110 }, { ...fixed, yPercent: 0, stagger: 5, duration: 22, ease: 'power3.out' }, T + 2)
  tl.fromTo('.s2__eyebrow', { autoAlpha: 0, y: 14 }, { ...fixed, autoAlpha: 1, y: 0, duration: 14, ease: 'power2.out' }, T)
  tl.fromTo('.stat', { autoAlpha: 0, y: 24 }, { ...fixed, autoAlpha: 1, y: 0, stagger: 5, duration: 18, ease: 'power2.out' }, T + 16)

  // Números: contagem ligada ao scroll; "24/7" embaralha (curto) e assenta legível
  document.querySelectorAll<HTMLElement>('.s2 [data-count-to]').forEach((el, i) => countUp(tl, el, T + 16 + i * 5))
  const sc = document.querySelector<HTMLElement>('.s2 [data-scramble]')!
  const set = scrambler(sc)
  const sp = { p: 0 }
  set(0)
  tl.fromTo(sp, { p: 0 }, { ...fixed, p: 1, duration: 12, onUpdate: () => set(sp.p) }, T + 22)

  // Saída
  tl.to(split.lines, { yPercent: -110, stagger: 4, duration: 18, ease: 'power2.in' }, s.to - 34)
  tl.to('.s2__eyebrow, .stat', { autoAlpha: 0, y: -20, stagger: 2, duration: 14, ease: 'power2.in' }, s.to - 32)
  tl.set('.s2', { visibility: 'hidden' }, s.to)
}
