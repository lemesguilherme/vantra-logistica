import gsap from 'gsap'
import type { Ctx } from '../main'
import { at, UI_B_DARK, UI_B_LIGHT } from '../timeline'
import { STUDIO_BG } from '../film'
import gen from '../generated.json'

// Cena 4 — vista de cima. O painel azul-marinho que cobriu a tela na cena 3 "encolhe" e vira a
// própria estrada (o traço do path vai de ~4000 para 110 de largura); o papel aparece em volta,
// formando painéis de cantos arredondados. O caminhão percorre a estrada pelas 5 etapas, sai pelo
// trecho final, vertical e no centro, e a tela se parte nesse eixo: as duas metades abrem como
// portas e revelam o oceano (cena 5) no canvas por baixo.

const NAVY = '#0A0F1F'
const COBALT = '#1F3FD1'
const GRAY = '#B9BDC2'

type Layout = {
  vb: [number, number]
  road: string
  width: number
  cover: number // largura de traço que ainda cobre a tela toda (2 × maior distância de um canto à estrada)
  truckW: number // largura do caminhão (unidades do viewBox); ~40% da estrada
  head: { x: number; y: number; size: number; lines: string[] }
  // etapas: fração do path, lado da legenda (1 = direita do sentido, -1 = esquerda) e distância
  ms: { t: number; side: 1 | -1; label: string }[]
}

const STEPS = ['Coleta', 'Pátio', 'Estrada', 'Porto', 'Entrega']

const DESKTOP: Layout = {
  vb: [1600, 900],
  road:
    'M 1340 1040 L 1340 770 Q 1340 660 1230 660 L 370 660 Q 260 660 260 550 L 260 390 Q 260 280 370 280 L 690 280 Q 800 280 800 170 L 800 -160',
  width: 110,
  cover: 1700,
  truckW: 44,
  head: { x: 340, y: 430, size: 68, lines: ['Nenhuma etapa', 'no escuro.'] },
  ms: [
    { t: 0.1, side: -1, label: STEPS[0] },
    { t: 0.3, side: 1, label: STEPS[1] },
    { t: 0.5, side: -1, label: STEPS[2] },
    { t: 0.73, side: -1, label: STEPS[3] },
    { t: 0.9, side: 1, label: STEPS[4] },
  ],
}

const MOBILE: Layout = {
  vb: [740, 1600],
  road:
    'M 560 1760 L 560 1250 Q 560 1160 470 1160 L 270 1160 Q 180 1160 180 1070 L 180 770 Q 180 680 270 680 L 280 680 Q 370 680 370 590 L 370 -180',
  width: 90,
  cover: 1000,
  truckW: 36,
  head: { x: 40, y: 1290, size: 40, lines: ['Nenhuma', 'etapa no', 'escuro.'] },
  ms: [
    { t: 0.08, side: -1, label: STEPS[0] },
    { t: 0.3, side: 1, label: STEPS[1] },
    { t: 0.5, side: 1, label: STEPS[2] },
    { t: 0.66, side: 1, label: STEPS[3] },
    { t: 0.84, side: -1, label: STEPS[4] },
  ],
}

const svgNS = 'http://www.w3.org/2000/svg'

function doorSVG(L: Layout, id: string) {
  const [w, h] = L.vb
  const { x, y, size, lines } = L.head
  const lh = size * 0.98
  const text = lines
    .map((ln, i) => `<tspan x="${x}" y="${y + i * lh}">${ln.toUpperCase()}</tspan>`)
    .join('')
  return `
  <svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="fill-${id}" gradientUnits="userSpaceOnUse" x1="${x}" x2="${x + size * 12.6}" y1="0" y2="0">
        <stop class="s4__stop" offset="0" stop-color="${COBALT}"/>
        <stop class="s4__stop" offset="0" stop-color="${GRAY}"/>
      </linearGradient>
    </defs>
    <rect width="${w}" height="${h}" fill="${STUDIO_BG}"/>
    <path class="s4__road" d="${L.road}" fill="none" stroke="${NAVY}" stroke-width="${L.cover}" stroke-linejoin="round"/>
    <path class="s4__lane" d="${L.road}" fill="none" stroke="rgba(239,237,232,.28)" stroke-width="2" stroke-dasharray="18 22"/>
    <text class="s4__head" font-size="${size}" fill="url(#fill-${id})">${text}</text>
    <g class="s4__ms"></g>
  </svg>`
}

// Etapas: ponto na borda da estrada + legenda no painel ao lado
function milestones(L: Layout, guide: SVGPathElement, mobile: boolean) {
  const len = guide.getTotalLength()
  return L.ms
    .map((m, i) => {
      const p = guide.getPointAtLength(m.t * len)
      const q = guide.getPointAtLength(Math.min(len, m.t * len + 1))
      const dx = q.x - p.x
      const dy = q.y - p.y
      const n = Math.hypot(dx, dy) || 1
      // normal à direita do sentido de marcha
      const nx = -dy / n
      const ny = dx / n
      const edge = L.width / 2 + 16
      const cx = p.x + nx * edge * m.side
      const cy = p.y + ny * edge * m.side
      const tx = p.x + nx * (edge + 22) * m.side
      const ty = p.y + ny * (edge + 22) * m.side
      const anchor = Math.abs(nx) > 0.5 ? (nx * m.side > 0 ? 'start' : 'end') : 'middle'
      const fs = mobile ? 22 : 20
      const yOff = Math.abs(nx) > 0.5 ? fs * 0.35 : ny * m.side > 0 ? fs * 1.3 : -fs * 0.7
      return `<g class="s4__step" data-step="${i}">
        <circle cx="${cx}" cy="${cy}" r="7" fill="${STUDIO_BG}" stroke="${NAVY}" stroke-width="2"/>
        <text x="${tx}" y="${ty + yOff}" text-anchor="${anchor}" font-size="${fs}">
          <tspan class="s4__step-n">${String(i + 1).padStart(2, '0')}</tspan> ${m.label.toUpperCase()}
        </text>
      </g>`
    })
    .join('')
}

// prefers-reduced-motion: a estrada já pronta (sem caminhão andando nem portas)
export function roadStatic(mobile: boolean) {
  const L = mobile ? MOBILE : DESKTOP
  const door = document.querySelector<HTMLElement>('.s4__door--l')!
  door.innerHTML = doorSVG(L, 'static')
  const path = door.querySelector<SVGPathElement>('.s4__road')!
  path.setAttribute('stroke-width', String(L.width))
  door.querySelector('.s4__ms')!.innerHTML = milestones(L, path, mobile)
  door.querySelectorAll('.s4__stop').forEach((st) => st.setAttribute('offset', '1'))
  door.querySelectorAll<SVGCircleElement>('.s4__step circle').forEach((c) => {
    c.setAttribute('fill', COBALT)
    c.setAttribute('stroke', COBALT)
  })
}

export function road({ tl, mobile }: Ctx) {
  const s = at('road')
  const L = mobile ? MOBILE : DESKTOP
  const layer = document.querySelector<HTMLElement>('.s4')!
  const doors = [...layer.querySelectorAll<HTMLElement>('.s4__door')]
  doors.forEach((d, i) => (d.innerHTML = doorSVG(L, String(i))))

  // Sobreposição: só o caminhão (e o path-guia), na mesma projeção das portas.
  // Caminhão = duas fotos (cabine e carreta, recortadas por scripts/cutout_topdown.py), cada uma
  // alinhada à corda entre dois pontos da estrada: nas curvas a carreta "dobra" atrás da cabine,
  // como um semirreboque de verdade. A sombra fica no grupo (não gira com o caminhão).
  const TD = gen.topdown
  const k = L.truckW / TD.w
  const cabH = TD.cab.h * k
  const trH = TD.trailer.h * k
  const over = document.createElementNS(svgNS, 'svg')
  over.setAttribute('class', 's4__over')
  over.setAttribute('viewBox', `0 0 ${L.vb[0]} ${L.vb[1]}`)
  over.setAttribute('preserveAspectRatio', 'xMidYMid slice')
  over.innerHTML = `
    <defs>
      <filter id="truck-shadow" x="-50%" y="-50%" width="200%" height="200%">
        <feDropShadow dx="${L.truckW * 0.16}" dy="${L.truckW * 0.24}" stdDeviation="${L.truckW * 0.13}" flood-color="#000" flood-opacity=".55"/>
      </filter>
    </defs>
    <path class="s4__guide" d="${L.road}" fill="none" stroke="none"/>
    <g class="s4__truck" filter="url(#truck-shadow)">
      <image class="s4__trailer" data-src="/img/caminhao-cima-carreta.png" x="${-L.truckW / 2}" y="${-trH / 2}" width="${L.truckW}" height="${trH}"/>
      <image class="s4__cab" data-src="/img/caminhao-cima-cabine.png" x="${-L.truckW / 2}" y="${-cabH / 2}" width="${L.truckW}" height="${cabH}"/>
    </g>`
  layer.appendChild(over)
  const guide = over.querySelector<SVGPathElement>('.s4__guide')!
  const truck = over.querySelector<SVGGElement>('.s4__truck')!
  const cabEl = over.querySelector<SVGImageElement>('.s4__cab')!
  const trEl = over.querySelector<SVGImageElement>('.s4__trailer')!

  // Etapas: ponto na borda da estrada + legenda no painel ao lado
  const len = guide.getTotalLength()
  const msMarkup = milestones(L, guide, mobile)
  layer.querySelectorAll('.s4__ms').forEach((g) => (g.innerHTML = msMarkup))

  const roads = layer.querySelectorAll('.s4__road')
  const lanes = layer.querySelectorAll('.s4__lane')
  const stops = layer.querySelectorAll<SVGStopElement>('.s4__stop')
  const fixed = { immediateRender: false }
  gsap.set(lanes, { opacity: 0 })
  gsap.set('.s4__head, .s4__step', { opacity: 0 })
  gsap.set(truck, { opacity: 0 })

  // 1) O painel azul-marinho vira estrada (cobre tudo → traço da estrada)
  // começa assim que o painel da cena 3 fica cheio e o caminhão sai (~456vh): sem trecho só azul
  const START = s.from - 14
  tl.set(layer, { visibility: 'visible' }, START - 1)
  // opacity (não visibility): filhos da cena 3 têm visibility própria e "vazariam"
  tl.set('.s3', { opacity: 0 }, START)
  // os links do menu cruzariam a estrada final (centro); somem durante a cena, antes de a UI
  // ficar escura (escuros sobre o azul-marinho que ainda cobre o topo não teriam contraste)
  tl.to('.hud__nav', { autoAlpha: 0, duration: 8 }, START - 6)
  tl.to('.hud__nav', { autoAlpha: 1, duration: 10 }, s.to - 4)
  // parte da menor largura que ainda cobre tudo: o papel aparece já no primeiro instante
  tl.fromTo(roads, { attr: { 'stroke-width': L.cover } }, { ...fixed, attr: { 'stroke-width': L.width }, duration: 34, ease: 'power2.out' }, START)
  tl.to(document.documentElement, { '--ui': '#0e1116', duration: 8 }, START + 4)
  tl.set(document.documentElement, UI_B_LIGHT, START + 8)
  tl.to(lanes, { opacity: 1, duration: 10 }, s.from + 30)

  // 2) Título aparece cinza e se preenche de cobalto com o scroll
  tl.to('.s4__head', { opacity: 1, duration: 10 }, s.from + 26)
  tl.fromTo(stops, { attr: { offset: 0 } }, { ...fixed, attr: { offset: 1 }, duration: 100, ease: 'none' }, s.from + 36)

  // 3) Caminhão percorre a estrada; cada etapa acende quando ele passa
  const RUN_FROM = s.from + 30
  const RUN = 118
  // d = distância da frente da cabine ao início da estrada; vai até a carreta inteira sair pelo topo
  const KING = cabH * 0.72 // engate (quinta roda) fica sob a parte de trás da cabine
  const TRAVEL = len + KING + trH
  const at_ = (d: number) => guide.getPointAtLength(Math.max(0, Math.min(len, d)))
  const place = (el: SVGImageElement, front: number, back: number, h: number) => {
    const a = at_(front)
    const b = at_(back)
    const ang = (Math.atan2(a.y - b.y, a.x - b.x) * 180) / Math.PI + 90 // foto aponta para cima
    // centro da peça: ponto médio da corda, recuado para a peça ficar inteira atrás da frente
    const n = Math.hypot(a.x - b.x, a.y - b.y) || 1
    const cx = a.x - ((a.x - b.x) / n) * (h / 2)
    const cy = a.y - ((a.y - b.y) / n) * (h / 2)
    el.setAttribute('transform', `translate(${cx} ${cy}) rotate(${ang})`)
  }
  const run = { d: 0 }
  const drawTruck = () => {
    const d = run.d
    place(cabEl, d, d - KING, cabH)
    place(trEl, d - KING + trH * 0.02, d - KING - trH, trH)
  }
  drawTruck()
  tl.to(truck, { opacity: 1, duration: 2 }, RUN_FROM)
  tl.fromTo(run, { d: 0 }, { ...fixed, d: TRAVEL, duration: RUN, ease: 'power1.inOut', onUpdate: drawTruck }, RUN_FROM)
  const ease = gsap.parseEase('power1.inOut')
  // tempo em que a frente da cabine atinge a fração t da estrada
  const timeAt = (t: number) => {
    let lo = 0
    let hi = 1
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2
      ease(mid) * TRAVEL < t * len ? (lo = mid) : (hi = mid)
    }
    return RUN_FROM + lo * RUN
  }
  L.ms.forEach((m, i) => {
    const t0 = timeAt(m.t) - 10
    const sel = `.s4__step[data-step="${i}"]`
    tl.to(sel, { opacity: 1, duration: 8 }, t0)
    tl.to(`${sel} circle`, { attr: { fill: COBALT, stroke: COBALT }, duration: 4 }, t0 + 10)
  })

  // 4) Portas: a tela se parte no eixo da estrada final e abre revelando o oceano
  const OPEN = s.to - 30
  tl.to(doors[0], { xPercent: -52, duration: 30, ease: 'power3.inOut' }, OPEN)
  tl.to(doors[1], { xPercent: 52, duration: 30, ease: 'power3.inOut' }, OPEN)
  // oceano: UI clara, com um véu escuro no topo para a espuma branca não engolir o menu
  tl.to(
    document.documentElement,
    {
      '--ui': STUDIO_BG,
      '--scrim': 'rgba(4,10,28,0.62)',
      '--pill': 'rgba(8,14,34,0.42)',
      '--pill-line': 'rgba(255,255,255,0.14)',
      duration: 8,
    },
    OPEN + 8,
  )
  tl.set(document.documentElement, { '--pill-blur': 'blur(12px)' }, OPEN + 8)
  tl.set(document.documentElement, UI_B_DARK, OPEN + 12)
  tl.set(layer, { visibility: 'hidden' }, s.to)
}
