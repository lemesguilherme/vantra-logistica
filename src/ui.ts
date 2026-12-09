import gsap from 'gsap'
import ScrollTrigger from 'gsap/ScrollTrigger'
import type Lenis from 'lenis'
import { at, TOTAL, type SceneKey } from './timeline'
import { firstQuoteField } from './quote'

type Opts = { lenis?: Lenis; st?: ScrollTrigger; rec: boolean }

export function setupUI({ lenis, st, rec }: Opts) {
  const fine = window.matchMedia('(pointer: fine)').matches

  // Depois do filme (cotação/rodapé): header com fundo e cor clara (.past-film). Enquanto a
  // cotação ocupa a tela (formulário ou card de sucesso), o "Pedir cotação" do header some
  // (.at-quote): ele levaria para onde a pessoa já está. Ele volta quando a cotação já não ocupa
  // a metade de cima da tela (o rodapé é mais baixo que a tela: o fim da cotação nunca chegaria
  // ao header).
  const root = document.documentElement
  const quoteEl = document.querySelector<HTMLElement>('.quote')!
  ScrollTrigger.create({
    trigger: quoteEl,
    start: 'top 70px',
    end: 'bottom center',
    onEnter: () => root.classList.add('past-film', 'at-quote'),
    onEnterBack: () => root.classList.add('at-quote'),
    // passou da cotação para o rodapé: o CTA volta, mas o header segue com fundo
    onLeave: () => root.classList.remove('at-quote'),
    onLeaveBack: () => root.classList.remove('past-film', 'at-quote'),
  })
  // formulário ↔ card de sucesso muda a altura da cotação: recalcula as posições dos gatilhos
  let quoteH = quoteEl.offsetHeight
  new ResizeObserver(() => {
    if (quoteEl.offsetHeight === quoteH) return
    quoteH = quoteEl.offsetHeight
    ScrollTrigger.refresh()
  }).observe(quoteEl)

  // Scroll suave até y. A duração cresce com a distância (atravessar o filme inteiro não pode ser
  // um borrão de 1s nem levar 5s), com aceleração e frenagem suaves.
  const easing = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2)
  const glideTo = (y: number, onComplete?: () => void) => {
    const dist = Math.abs(y - window.scrollY) / (window.innerHeight / 100)
    const duration = Math.min(3.2, 1.1 + dist / 380)
    if (lenis) lenis.scrollTo(y, { duration, easing, onComplete })
    else {
      window.scrollTo({ top: y, behavior: 'smooth' })
      if (onComplete) setTimeout(onComplete, duration * 1000)
    }
  }
  // Pula para o ponto de repouso de uma cena (a pista pode ser mais longa que a timeline: toque 1,5×)
  const jumpTo = (key: SceneKey) => {
    if (!st) return
    glideTo(st.start + (at(key).rest / TOTAL) * (st.end - st.start))
  }

  // Links que pulam para uma cena do filme (menu e rodapé)
  document.querySelectorAll<HTMLAnchorElement>('[data-jump]').forEach((a) => {
    a.addEventListener('click', (e) => {
      if (!st) return // sem filme (movimento reduzido): a âncora normal resolve
      e.preventDefault()
      jumpTo(a.dataset.jump as SceneKey)
    })
  })
  // Trilha de capítulos
  document.querySelectorAll<HTMLButtonElement>('[data-chapter]').forEach((b) => {
    b.addEventListener('click', () => jumpTo(b.dataset.chapter as SceneKey))
  })
  // Tudo que leva à cotação (aba lateral, "Pedir cotação", "Contato"): mesmo scroll dos capítulos e,
  // ao chegar, foco no primeiro campo (ou no card de sucesso, se a cotação já foi enviada). Se o
  // campo já está na tela, só foca.
  const quote = document.querySelector<HTMLElement>('#cotacao')
  document.querySelectorAll<HTMLAnchorElement>('a[href="#cotacao"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const field = firstQuoteField()
      const target = field && !field.form?.hidden ? field : document.querySelector<HTMLElement>('.quote__done')
      if (!quote || !target) return
      e.preventDefault()
      const focus = () => target.focus({ preventScroll: true })
      const r = target.getBoundingClientRect()
      if (!lenis) return target.focus() // movimento reduzido: o foco já leva até lá, sem animação
      if (r.top >= 0 && r.bottom <= window.innerHeight) return focus()
      glideTo(quote.getBoundingClientRect().top + window.scrollY, focus)
    })
  })

  if (!fine || rec) return

  // Botões magnéticos
  document.querySelectorAll<HTMLElement>('.magnetic').forEach((el) => {
    const inner = el.querySelector('span') ?? el
    const xTo = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'expo.out' })
    const yTo = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'expo.out' })
    const ixTo = gsap.quickTo(inner, 'x', { duration: 0.6, ease: 'expo.out' })
    const iyTo = gsap.quickTo(inner, 'y', { duration: 0.6, ease: 'expo.out' })
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect()
      const dx = e.clientX - (r.left + r.width / 2)
      const dy = e.clientY - (r.top + r.height / 2)
      xTo(dx * 0.28), yTo(dy * 0.4), ixTo(dx * 0.12), iyTo(dy * 0.16)
    })
    el.addEventListener('pointerleave', () => (xTo(0), yTo(0), ixTo(0), iyTo(0)))
  })

  // Cursor customizado sutil
  const cursor = document.querySelector<HTMLElement>('.cursor')!
  document.documentElement.classList.add('has-cursor')
  const cx = gsap.quickTo(cursor, 'x', { duration: 0.35, ease: 'power3.out' })
  const cy = gsap.quickTo(cursor, 'y', { duration: 0.35, ease: 'power3.out' })
  window.addEventListener('pointermove', (e) => {
    cursor.style.opacity = '1'
    cx(e.clientX)
    cy(e.clientY)
  })
  document.addEventListener('pointerleave', () => (cursor.style.opacity = '0'))
  // Sobre campos e controles do formulário o círculo some e fica o cursor nativo (texto nos
  // campos, mãozinha nos chips): o círculo cobriria o que se digita e o ponto de clique.
  const FORM = 'input, select, textarea, label, .field, .quote__form button'
  document.addEventListener('pointerover', (e) => {
    const el = e.target as HTMLElement
    const form = !!el.closest(FORM)
    cursor.classList.toggle('is-off', form)
    cursor.classList.toggle('is-hover', !form && !!el.closest('a, button'))
  })
}
