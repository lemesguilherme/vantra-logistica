import gsap from 'gsap'
import ScrollTrigger from 'gsap/ScrollTrigger'
import type Lenis from 'lenis'
import { at } from './timeline'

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

  // Links que pulam para uma cena do filme
  document.querySelectorAll<HTMLAnchorElement>('[data-jump]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const key = a.dataset.jump as Parameters<typeof at>[0]
      const s = at(key)
      if (!s || !st) return // sem filme (movimento reduzido): a âncora normal resolve
      e.preventDefault()
      const y = st.start + (s.from + 20) * (window.innerHeight / 100)
      lenis ? lenis.scrollTo(y, { duration: 2.2 }) : window.scrollTo({ top: y, behavior: 'smooth' })
    })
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
  document.addEventListener('pointerover', (e) => {
    const t = (e.target as HTMLElement).closest('a, button, input, select, textarea')
    cursor.classList.toggle('is-hover', !!t)
  })
}
