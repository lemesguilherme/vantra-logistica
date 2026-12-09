import gsap from 'gsap'
import ScrollTrigger from 'gsap/ScrollTrigger'
import type Lenis from 'lenis'
import { at, TOTAL, type SceneKey } from './timeline'

type Opts = { lenis?: Lenis; st?: ScrollTrigger; rec: boolean }

export function setupUI({ lenis, st, rec }: Opts) {
  const fine = window.matchMedia('(pointer: fine)').matches

  // Depois do filme (cotação/rodapé): header com fundo e cor clara
  ScrollTrigger.create({
    trigger: '.quote',
    start: 'top 70px',
    // só entrar/voltar: no fim da página o gatilho "sairia" e o header perderia o fundo
    onEnter: () => document.documentElement.classList.add('past-film'),
    onLeaveBack: () => document.documentElement.classList.remove('past-film'),
  })

  // Pula para o ponto de repouso de uma cena. A duração cresce com a distância (atravessar o
  // filme inteiro não pode ser um borrão de 1s nem levar 5s), com aceleração e frenagem suaves.
  const jumpTo = (key: SceneKey) => {
    if (!st) return
    const vh = window.innerHeight / 100
    // a pista pode ser mais longa que a timeline (toque: 1,5×)
    const y = st.start + (at(key).rest / TOTAL) * (st.end - st.start)
    const dist = Math.abs(y - window.scrollY) / vh
    const duration = Math.min(3.2, 1.1 + dist / 380)
    const easing = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2)
    lenis ? lenis.scrollTo(y, { duration, easing }) : window.scrollTo({ top: y, behavior: 'smooth' })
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
  document.querySelectorAll<HTMLAnchorElement>('a[href="#cotacao"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const el = document.querySelector('#cotacao')
      if (!el || !lenis) return
      e.preventDefault()
      lenis.scrollTo(el as HTMLElement, { duration: 2.4 })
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
