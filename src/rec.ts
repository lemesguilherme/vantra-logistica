import gsap from 'gsap'
import ScrollTrigger from 'gsap/ScrollTrigger'
import type { Film } from './film'

// Modo gravação (?rec=1): scroll determinístico em função do tempo.
// Cada ponto é [segundo, posição em vh]; dois pontos com o mesmo vh = pausa.
// Entre pontos: sine.inOut, para cada headline "pousar" e a câmera sair de novo com suavidade.
// Regra: todo texto que embaralha (scramble) assenta ANTES de um ponto onde o scroll desacelera,
// para o Reel nunca mostrar um título no meio do embaralhamento parado.
export const REC_POINTS: [number, number][] = [
  [0, 0], // intro do hero (linhas entrando, ~1,3s)
  [2.6, 0], // hero segura ~1,3s depois que a intro assenta
  [5.6, 215], // close do guindaste → recuo; "Do pátio à estrada" + números (24/7 assenta em 200)
  [6.4, 222], // quase pausa
  [8.6, 392], // serviços: caminhão na borda do painel (títulos assentam em 384)
  [9.2, 398],
  [12.0, 612], // painel vira estrada; caminhão percorre as etapas
  [13.0, 652], // portas abrem para o oceano
  [14.2, 722], // cards (24/7 · 38 · 1.200)
  [14.7, 728],
  [16.5, 885], // subida pelas nuvens, avião; "Resposta em 15 minutos" assenta em 864
  [17.0, 890],
  [18.3, 975], // fechamento entra (linhas + RGB assentam em ~956)
  [19.5, 975], // fechamento segura 1,2s
  [20.3, 1000], // painel da cotação aparece na base
]
export const INTRO_DUR = 1.4
export const REC_DURATION = REC_POINTS[REC_POINTS.length - 1][0]

const ease = gsap.parseEase('sine.inOut')

export function vhAt(t: number) {
  const p = REC_POINTS
  if (t <= p[0][0]) return p[0][1]
  for (let i = 1; i < p.length; i++) {
    if (t <= p[i][0]) {
      const [t0, v0] = p[i - 1]
      const [t1, v1] = p[i]
      return v0 + (v1 - v0) * ease((t - t0) / (t1 - t0))
    }
  }
  return p[p.length - 1][1]
}

type Opts = {
  tl: gsap.core.Timeline
  st: ScrollTrigger
  intro: gsap.core.Timeline
  film: Film
  ready: Promise<void>
}

export function setupRec({ st, intro, film, ready }: Opts) {
  const seek = (t: number) => {
    intro.progress(Math.min(1, t / INTRO_DUR))
    const y = st.start + vhAt(t) * (window.innerHeight / 100)
    window.scrollTo(0, y)
    ScrollTrigger.update()
    film.dirty = true
    film.render()
  }
  // Para screenshots: posição direta em vh, com a intro já concluída
  const seekVh = (vh: number) => {
    intro.progress(1)
    window.scrollTo(0, st.start + vh * (window.innerHeight / 100))
    ScrollTrigger.update()
    film.dirty = true
    film.render()
  }
  const api = { ready, duration: REC_DURATION, seek, seekVh, vhAt, done: false, frame: () => film.frame }
  ;(window as any).__rec = api
  seek(0)

  // Sem ?drive (Playwright), roda sozinho em tempo real assim que todos os quadros carregarem
  if (new URLSearchParams(location.search).has('drive')) return
  ready.then(() => {
    const t0 = performance.now() + 400
    const loop = () => {
      const t = (performance.now() - t0) / 1000
      seek(Math.max(0, t))
      if (t < REC_DURATION + 0.5) requestAnimationFrame(loop)
      else api.done = true
    }
    requestAnimationFrame(loop)
  })
}
