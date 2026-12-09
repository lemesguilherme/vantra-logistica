import './fonts.css'
import './style.css'
import gsap from 'gsap'
import ScrollTrigger from 'gsap/ScrollTrigger'
import SplitText from 'gsap/SplitText'
import MotionPathPlugin from 'gsap/MotionPathPlugin'
import Lenis from 'lenis'
import { Film } from './film'
import { SCENES, TOTAL } from './timeline'
import { hero, heroCrane, heroCraneStatic, anchorHeroTitle, heroCraneGeo, heroRest, setLines } from './scenes/hero'
import { yard } from './scenes/yard'
import { services } from './scenes/services'
import { road, roadStatic } from './scenes/road'
import { ocean } from './scenes/ocean'
import { clouds } from './scenes/clouds'
import { setupQuote } from './quote'
import { setupRec } from './rec'
import { setupUI } from './ui'
import { setupTouchLanding, GLIDE_LERP } from './touch'

gsap.registerPlugin(ScrollTrigger, SplitText, MotionPathPlugin)

const params = new URLSearchParams(location.search)
const REC = params.has('rec')
const mobile = window.matchMedia('(max-width: 760px)').matches
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const coarse = window.matchMedia('(pointer: coarse)').matches
// No toque, cada cena ocupa 1,5× mais scroll que no desktop: uma passada de dedo normal não
// atravessa uma cena inteira. A timeline continua em unidades de "vh de desktop" (0–1000); só a
// pista fica mais longa e o ScrollTrigger estica o mapeamento. (O modo gravação fica em 1×.)
const SCROLL_MUL = coarse && !REC ? 1.5 : 1

export type Ctx = {
  tl: gsap.core.Timeline
  film: Film
  mobile: boolean
  rec: boolean
}

document.documentElement.classList.toggle('is-rec', REC)
document.documentElement.classList.toggle('reduced', reduced && !REC)
document.documentElement.style.setProperty('--track-vh', String(TOTAL * SCROLL_MUL))
document.body.classList.add('is-loading')
history.scrollRestoration = 'manual'
window.scrollTo(0, 0)

const film = new Film(document.querySelector<HTMLCanvasElement>('.film')!, { mobile })
film.hq = REC
if (params.has('perf')) {
  ;(window as any).__film = film
  // tempo de desenho do canvas por quadro (lido por scripts/perf.mjs)
  const renderTimes: number[] = []
  ;(window as any).__renderTimes = renderTimes
  gsap.ticker.add(() => {
    const t = performance.now()
    film.render()
    if (renderTimes.length < 5000) renderTimes.push(performance.now() - t)
  })
} else gsap.ticker.add(() => film.render())

// prefers-reduced-motion: sem filme nem scroll suave; cada cena vira uma seção estática com o
// keyframe dela de fundo e o texto no estado final, que só aparece com um fade ao entrar na tela.
async function bootReduced() {
  await document.fonts.ready
  document.querySelectorAll<HTMLElement>('[data-d]').forEach((el) => setLines(el, mobile))
  if (!mobile) {
    const crane = heroCraneStatic()
    anchorHeroTitle(crane)
    window.addEventListener('resize', () => anchorHeroTitle(crane))
  }
  roadStatic(mobile)
  setupUI({ rec: false })
  setupQuote()
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => e.isIntersecting && e.target.classList.add('is-in')),
    { threshold: 0.2 },
  )
  document.querySelectorAll('.layer').forEach((l) => io.observe(l))
  document.querySelector('.preloader')?.remove()
  document.body.classList.remove('is-loading')
}

// Imagens que só aparecem nas cenas 3 e 4 (recortes dos caminhões): fora do caminho crítico,
// carregam depois que a cortina abre
function loadDeferred() {
  document.querySelectorAll<HTMLImageElement | SVGImageElement>('[data-src]').forEach((el) => {
    const url = el.dataset.src!
    if (el instanceof HTMLImageElement) el.src = url
    else el.setAttribute('href', url)
    el.removeAttribute('data-src')
  })
}

async function boot() {
  if (reduced && !REC) return bootReduced()
  // Os quadros começam a baixar já, em paralelo com as fontes (antes ficavam esperando por elas)
  let target = 0
  const loading = film.load((p) => (target = p), { firstFull: 20 })
  await document.fonts.ready

  // Timeline mestre: 1 unidade = 1vh de scroll
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } })
  const ctx: Ctx = { tl, film, mobile, rec: REC }
  const intro = hero(ctx)
  const craneGeo = mobile ? null : heroCraneGeo(film, { ...film.cam, ...heroRest(false) })
  if (craneGeo) {
    anchorHeroTitle(craneGeo)
    heroCrane(film)
  }
  yard(ctx)
  services(ctx)
  road(ctx)
  ocean(ctx)
  clouds(ctx)
  tl.set({}, {}, TOTAL) // garante a duração total exata

  const chapters = [...document.querySelectorAll<HTMLButtonElement>('[data-chapter]')]
  let sceneIdx = -1
  const onUpdate = () => {
    // Rolou antes de a entrada do hero terminar: a entrada (por tempo) ainda animaria as linhas do
    // título de volta para o lugar, por cima do que o scroll já escondeu. Ela pula para o fim e a
    // timeline do scroll é reaplicada na posição atual.
    if (intro.progress() < 1 && tl.time() > 1) {
      intro.progress(1)
      const t = tl.time()
      tl.time(0, true)
      tl.time(t)
    }
    const v = tl.time()
    const i = Math.max(0, SCENES.findIndex((s) => v >= s.from && v < s.to))
    if (i !== sceneIdx) {
      sceneIdx = i
      chapters.forEach((b, k) => (k === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')))
    }
  }
  tl.eventCallback('onUpdate', onUpdate)
  if (params.has('perf')) (window as any).__tl = tl

  const st = ScrollTrigger.create({
    trigger: '.track',
    start: 'top top',
    end: 'bottom bottom',
    animation: tl,
    // atraso curto: um salto de scroll vira um deslize do filme, não um salto de imagem
    scrub: REC ? true : coarse ? 0.4 : 0.5,
  })

  let lenis: Lenis | undefined
  if (!REC && !reduced) {
    // toque: o Lenis assume (syncTouch) e o pouso é decidido em touch.ts; a inércia própria dele
    // (|velocidade por quadro|^expoente) é sobrescrita lá, o expoente baixo só a mantém curta
    lenis = new Lenis({
      lerp: 0.09,
      wheelMultiplier: 0.9,
      syncTouch: coarse,
      syncTouchLerp: GLIDE_LERP,
      touchInertiaExponent: 1.4,
    })
    lenis.on('scroll', ScrollTrigger.update)
    gsap.ticker.add((t) => lenis!.raf(t * 1000))
    gsap.ticker.lagSmoothing(0)
    lenis.stop()
    if (coarse) setupTouchLanding(lenis, st)
  }
  if (params.has('perf')) (window as any).__lenis = lenis

  window.addEventListener('resize', () => {
    film.resize()
    if (craneGeo) anchorHeroTitle(craneGeo)
    ScrollTrigger.refresh()
  })

  setupUI({ lenis, st, rec: REC })
  setupQuote()

  if (REC) {
    loadDeferred()
    setupRec({ tl, st, intro, film, ready: loading.all })
    document.body.classList.remove('is-loading')
    return
  }

  // Preloader: contador 000→100 enquanto os quadros carregam, depois a cortina
  const countEl = document.querySelector<HTMLElement>('[data-count]')!
  const bar = document.querySelector<HTMLElement>('.preloader__bar i')!
  const shown = { v: 0 }
  const tick = () => {
    shown.v += (target - shown.v) * 0.12
    const n = Math.min(100, Math.round(shown.v * 100))
    countEl.textContent = String(n).padStart(3, '0')
    bar.style.transform = `scaleX(${shown.v})`
  }
  gsap.ticker.add(tick)
  // Libera com os ~20 primeiros quadros (o hero) + prévias leves do filme todo; o resto chega em
  // segundo plano, por proximidade do scroll (ver Film.load)
  await Promise.all([loading.ready, new Promise((r) => setTimeout(r, 500))])
  target = 1
  await new Promise<void>((r) => gsap.to(shown, { v: 1, duration: 0.2, ease: 'power2.out', onComplete: r }))
  gsap.ticker.remove(tick)

  const out = gsap.timeline()
  out
    .to('.preloader__count span', { yPercent: -100, duration: 0.45, ease: 'power3.in' })
    .add(() => {
      document.documentElement.dataset.revealed = '1' // cortina começa a abrir
      film.blankFrames = 0 // só conta o que alguém pode ver
    }, 0.15)
    .to('.preloader', { clipPath: 'inset(0 0 100% 0)', duration: 0.9, ease: 'expo.inOut' }, 0.15)
    .add(() => {
      intro.play()
      lenis?.start()
      loadDeferred()
    }, 0.5)
    .add(() => {
      document.querySelector('.preloader')?.remove()
      document.body.classList.remove('is-loading')
    })
}

boot()
