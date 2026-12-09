import gsap from 'gsap'
import SplitText from 'gsap/SplitText'
import type { Ctx } from '../main'
import { at } from '../timeline'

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
export function heroCamera({ film, mobile }: Ctx) {
  Object.assign(
    film.cam,
    mobile
      ? { zoom: 1.12, cover: 0, fx: 0.5, fy: 0.5, sx: 0.5, sy: 0.73, feather: 0.16 }
      : { zoom: 0.6, cover: 1, fx: 0.5, fy: 0.5, sx: 0.665, sy: 0.7, feather: 0.08 },
  )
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
