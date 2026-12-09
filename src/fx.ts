import type gsap from 'gsap'
// Embaralhar + separação RGB, dirigidos por progresso (0→1) em vez de tempo, para o modo
// gravação ser determinístico. Em p=1 o texto é exatamente o original, parado e sem sombra.
const GLYPHS = 'ABCDEFGHJKLMNOPQRSTUVWXYZ0123456789/#+'

const hash = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453
  return x - Math.floor(x)
}

export function scrambler(el: HTMLElement) {
  const final = el.textContent ?? ''
  el.dataset.final = final // usado pela verificação do modo gravação
  let last = -1
  return (p: number) => {
    p = Math.max(0, Math.min(1, p))
    // quantiza para as letras trocarem em "passos" (≈ 24 por revelação), sem tremer a cada pixel
    const q = Math.round(p * 24) / 24
    if (q === last) return
    last = q
    if (q >= 1) {
      el.textContent = final
      el.style.textShadow = 'none'
      el.style.opacity = '1'
      return
    }
    let out = ''
    const step = Math.round(q * 24)
    for (let i = 0; i < final.length; i++) {
      const ch = final[i]
      const revealAt = (i / final.length) * 0.75 // da esquerda para a direita
      if (ch === ' ' || ch === '\n' || q >= revealAt + 0.25) out += ch
      else if (q < revealAt) out += hash(i + 1) > 0.55 ? GLYPHS[Math.floor(hash(i * 7 + step) * GLYPHS.length)] : ' '
      else out += GLYPHS[Math.floor(hash(i * 13 + step * 3) * GLYPHS.length)]
    }
    el.textContent = out
    const d = (1 - q) * 6
    el.style.textShadow = `${d}px 0 rgba(255,40,90,.75), ${-d}px 0 rgba(40,200,255,.75)`
    el.style.opacity = String(Math.min(1, q * 3))
  }
}

// Contagem ligada ao scroll (vírgula decimal e ponto de milhar, em pt-BR)
export function countUp(tl: gsap.core.Timeline, el: HTMLElement, at: number, duration = 26) {
  const to = Number(el.dataset.countTo)
  const dec = Number(el.dataset.decimals ?? 0)
  const fmt = (v: number) =>
    v.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: 'thousands' in el.dataset })
  const o = { v: 0 }
  el.textContent = fmt(0)
  tl.fromTo(o, { v: 0 }, { immediateRender: false, v: to, duration, ease: 'power2.out', onUpdate: () => (el.textContent = fmt(o.v)) }, at)
}
