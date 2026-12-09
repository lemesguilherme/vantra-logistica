// Formulário de cotação (demonstração, sem backend).
// - Cada campo valida ao sair dele (se já foi mexido) e todos validam no envio. A mensagem fica
//   embaixo do campo, ligada por aria-describedby, com aria-invalid. Digitar nunca é bloqueado:
//   um campo com erro só revalida enquanto se digita, para o erro sumir assim que ficar certo.
// - Tipo de carga: rádios nativos estilizados como chips (setas do teclado e foco de graça).
// - Envio: "Enviando…" por ~900 ms e um card de sucesso no lugar do formulário. Os dados digitados
//   entram no card só por textContent.

type Field = HTMLInputElement

const MSG = {
  origem: 'Informe a cidade ou o porto de origem.',
  destino: 'Informe a cidade ou o porto de destino.',
  same: 'Destino igual à origem: confira a rota.',
  tipo: 'Escolha o tipo de carga.',
  nome: 'Diga como podemos te chamar.',
  email: 'Informe seu e-mail.',
  emailBad: 'Confira o e-mail: algo como voce@empresa.com.br.',
}

export function setupQuote() {
  const form = document.querySelector<HTMLFormElement>('.quote__form')
  if (!form) return
  const done = document.querySelector<HTMLElement>('.quote__done')!
  const submit = form.querySelector<HTMLButtonElement>('.quote__submit')!
  const label = submit.querySelector<HTMLElement>('.btn__label')!
  const el = (name: string) => form.elements.namedItem(name)
  const origem = el('origem') as Field
  const destino = el('destino') as Field
  const nome = el('nome') as Field
  const email = el('email') as Field
  const chips = form.querySelector<HTMLElement>('.chips')!
  const radios = [...chips.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
  const dirty = new Set<string>()

  const norm = (v: string) => v.trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{M}/gu, '')
  const rule: Record<string, () => string> = {
    origem: () => (origem.value.trim() ? '' : MSG.origem),
    destino: () =>
      !destino.value.trim() ? MSG.destino : origem.value.trim() && norm(origem.value) === norm(destino.value) ? MSG.same : '',
    tipo: () => (radios.some((r) => r.checked) ? '' : MSG.tipo),
    nome: () => (nome.value.trim() ? '' : MSG.nome),
    email: () => (!email.value.trim() ? MSG.email : email.validity.typeMismatch ? MSG.emailBad : ''),
  }
  const target = (name: string): HTMLElement => (name === 'tipo' ? chips : (el(name) as Field))

  const show = (name: string, msg: string) => {
    const t = target(name)
    const box = t.closest('.field')!
    const err = box.querySelector<HTMLElement>('.field__error')!
    box.classList.toggle('is-invalid', !!msg)
    if (msg) t.setAttribute('aria-invalid', 'true')
    else t.removeAttribute('aria-invalid')
    err.textContent = msg
    err.hidden = !msg
  }
  const check = (name: string) => {
    const msg = rule[name]()
    show(name, msg)
    return !msg
  }

  // sair do campo: valida se ele já foi mexido
  form.addEventListener('focusout', (e) => {
    const t = e.target as HTMLInputElement
    const name = t.name
    if (!(name in rule)) return
    // no grupo de chips, só ao sair do grupo inteiro (setas trocam de rádio sem sair)
    if (name === 'tipo' && chips.contains(e.relatedTarget as Node)) return
    if (dirty.has(name)) check(name)
  })
  form.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement
    if (!(t.name in rule)) return
    dirty.add(t.name)
    if (t.closest('.field')!.classList.contains('is-invalid')) check(t.name)
    if (t === origem && dirty.has('destino')) check('destino') // regra "destino ≠ origem"
  })
  // escolher um chip já resolve o erro do grupo
  chips.addEventListener('change', () => {
    dirty.add('tipo')
    check('tipo')
  })

  form.querySelector('.quote__swap')!.addEventListener('click', () => {
    ;[origem.value, destino.value] = [destino.value, origem.value]
    for (const n of ['origem', 'destino']) if (dirty.has(n) || target(n).hasAttribute('aria-invalid')) check(n)
  })

  form.addEventListener('submit', (e) => {
    e.preventDefault()
    if (form.classList.contains('is-busy')) return
    const names = Object.keys(rule)
    names.forEach((n) => dirty.add(n))
    const bad = names.filter((n) => !check(n))
    if (bad.length) {
      const first = bad[0] === 'tipo' ? radios.find((r) => r.checked) ?? radios[0] : (el(bad[0]) as Field)
      first.focus()
      return
    }
    form.classList.add('is-busy')
    submit.setAttribute('aria-disabled', 'true')
    label.textContent = 'Enviando…'
    setTimeout(() => {
      done.querySelector('[data-out="nome"]')!.textContent = nome.value.trim().split(/\s+/)[0]
      done.querySelector('[data-out="origem"]')!.textContent = origem.value.trim()
      done.querySelector('[data-out="destino"]')!.textContent = destino.value.trim()
      form.hidden = true
      done.hidden = false
      done.focus({ preventScroll: true })
      done.animate(
        [
          { opacity: 0, transform: 'translateY(16px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 600, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      )
    }, 900)
  })

  done.querySelector('.quote__again')!.addEventListener('click', () => {
    form.reset()
    dirty.clear()
    Object.keys(rule).forEach((n) => show(n, ''))
    form.classList.remove('is-busy')
    submit.removeAttribute('aria-disabled')
    label.textContent = 'Pedir cotação'
    done.hidden = true
    form.hidden = false
    origem.focus()
  })
}

/** Primeiro campo da cotação (a aba "Fale com um especialista" foca nele ao chegar). */
export const firstQuoteField = () => document.querySelector<HTMLInputElement>('#q-origem')
