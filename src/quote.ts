// Formulário de cotação: validação simples e mensagem de sucesso (sem backend).
export function setupQuote() {
  const form = document.querySelector<HTMLFormElement>('.quote__form')
  if (!form) return
  const err = form.querySelector<HTMLElement>('.quote__error')!
  const ok = form.querySelector<HTMLElement>('.quote__ok')!
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    let valid = true
    form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select').forEach((f) => {
      const good = f.checkValidity() && f.value.trim() !== ''
      f.closest('.field')?.classList.toggle('is-invalid', !good)
      if (!good) valid = false
    })
    err.hidden = valid
    if (!valid) return
    ok.hidden = false
    ok.animate(
      [
        { clipPath: 'inset(100% 0 0 0 round 16px)', opacity: 1 },
        { clipPath: 'inset(0 0 0 0 round 16px)', opacity: 1 },
      ],
      { duration: 700, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    )
    form.reset()
  })
  form.addEventListener('input', (e) => (e.target as HTMLElement).closest('.field')?.classList.remove('is-invalid'))
}
