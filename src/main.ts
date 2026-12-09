import './style.css'
import gsap from 'gsap'
import ScrollTrigger from 'gsap/ScrollTrigger'
import SplitText from 'gsap/SplitText'
import MotionPathPlugin from 'gsap/MotionPathPlugin'
import Lenis from 'lenis'
import { Film } from './film'
import { SCENES, TOTAL } from './timeline'
import { hero, setLines } from './scenes/hero'
import { yard } from './scenes/yard'
import { services } from './scenes/services'
import { road, roadStatic } from './scenes/road'
import { ocean } from './scenes/ocean'
import { clouds } from './scenes/clouds'
import { setupQuote } from './quote'
import { setupRec } from './rec'
import { setupUI } from './ui'

gsap.registerPlugin(ScrollTrigger, SplitText, MotionPathPlugin)

const params = new URLSearchParams(location.search)
const REC = params.has('rec')
const mobile = window.matchMedia('(max-width: 760px)').matches
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

export type Ctx = {
  tl: gsap.core.Timeline
  film: Film
  mobile: boolean
  rec: boolean
}

document.documentElement.classList.toggle('is-rec', REC)
document.documentElement.classList.toggle('reduced', reduced && !REC)
document.documentElement.style.setProperty('--track-vh', String(TOTAL))
document.body.classList.add('is-loading')
history.scrollRestoration = 'manual'
window.scrollTo(0, 0)

const film = new Film(document.querySelector<HTMLCanvasElement>('.film')!, { mobile })
film.hq = REC
if (params.has('perf')) {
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

async function boot() {
  if (reduced && !REC) return bootReduced()
  await document.fonts.ready

  // Timeline mestre: 1 unidade = 1vh de scroll
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } })
  const ctx: Ctx = { tl, film, mobile, rec: REC }
  const intro = hero(ctx)
  yard(ctx)
  services(ctx)
  road(ctx)
  ocean(ctx)
  clouds(ctx)
  tl.set({}, {}, TOTAL) // garante a duração total exata

  const counterN = document.querySelector('[data-scene-n]')!
  const counterName = document.querySelector('[data-scene-name]')!
  let sceneIdx = -1
  const onUpdate = () => {
    const v = tl.time()
    const i = Math.max(0, SCENES.findIndex((s) => v >= s.from && v < s.to))
    if (i !== sceneIdx) {
      sceneIdx = i
      counterN.textContent = String(i + 1).padStart(2, '0')
      counterName.textContent = SCENES[i].name
    }
  }
  tl.eventCallback('onUpdate', onUpdate)

  const st = ScrollTrigger.create({
    trigger: '.track',
    start: 'top top',
    end: 'bottom bottom',
    animation: tl,
    scrub: REC ? true : 0.5,
  })

  let lenis: Lenis | undefined
  if (!REC && !reduced) {
    lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 0.9 })
    lenis.on('scroll', ScrollTrigger.update)
    gsap.ticker.add((t) => lenis!.raf(t * 1000))
    gsap.ticker.lagSmoothing(0)
    lenis.stop()
  }

  window.addEventListener('resize', () => {
    film.resize()
    ScrollTrigger.refresh()
  })

  setupUI({ lenis, st, rec: REC })
  setupQuote()

  if (REC) {
    const { all } = film.load(() => {}, 1)
    setupRec({ tl, st, intro, film, ready: all })
    document.body.classList.remove('is-loading')
    return
  }

  // Preloader: contador 000→100 enquanto os quadros carregam, depois a cortina
  const countEl = document.querySelector<HTMLElement>('[data-count]')!
  const bar = document.querySelector<HTMLElement>('.preloader__bar i')!
  const shown = { v: 0 }
  let target = 0
  const tick = () => {
    shown.v += (target - shown.v) * 0.12
    const n = Math.min(100, Math.round(shown.v * 100))
    countEl.textContent = String(n).padStart(3, '0')
    bar.style.transform = `scaleX(${shown.v})`
  }
  gsap.ticker.add(tick)
  const { ready } = film.load((p) => (target = p), mobile ? 0.35 : 0.3)
  await Promise.all([ready, new Promise((r) => setTimeout(r, 900))])
  target = 1
  await new Promise<void>((r) => gsap.to(shown, { v: 1, duration: 0.5, ease: 'power2.out', onComplete: r }))
  gsap.ticker.remove(tick)

  const out = gsap.timeline()
  out
    .to('.preloader__count span', { yPercent: -100, duration: 0.6, ease: 'power3.in' })
    .to('.preloader', { clipPath: 'inset(0 0 100% 0)', duration: 1.0, ease: 'expo.inOut' }, 0.35)
    .add(() => intro.play(), 0.75)
    .add(() => {
      document.querySelector('.preloader')?.remove()
      document.body.classList.remove('is-loading')
      lenis?.start()
    })
}

boot()
