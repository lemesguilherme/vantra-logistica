// Som ambiente opcional (desligado por padrão), gerado com Web Audio, sem nenhum arquivo:
// um ruído rosa passa por duas cadeias de filtro, "ar" (vento/brisa, passa-banda que respira devagar)
// e "grave" (rumor de porto/motor, passa-baixa). Cada cena só muda o volume e a cor dessas duas
// cadeias, sempre com rampas longas, então a troca de cena nunca é percebida como um corte.

type Mix = { air: number; airHz: number; low: number; lowHz: number; swell: number }

// uma mistura por cena (mesma ordem de SCENES)
export const MIXES: Mix[] = [
  { air: 0.1, airHz: 650, low: 0.16, lowHz: 110, swell: 0 }, // pátio: galpão, quase só o grave
  { air: 0.1, airHz: 700, low: 0.2, lowHz: 130, swell: 0 }, // carga
  { air: 0.07, airHz: 600, low: 0.12, lowHz: 100, swell: 0 }, // serviços: mais contido
  { air: 0.08, airHz: 750, low: 0.26, lowHz: 150, swell: 0 }, // rede: estrada, rumor mais presente
  { air: 0.2, airHz: 900, low: 0.14, lowHz: 120, swell: 0.6 }, // oceano: ondas (o "ar" sobe e desce)
  { air: 0.38, airHz: 1400, low: 0.05, lowHz: 90, swell: 0.25 }, // céu: vento alto, quase sem grave
]
export const MASTER = 0.8

export function setupSound(btn: HTMLButtonElement | null) {
  if (!btn || !('AudioContext' in window)) {
    btn?.remove()
    return { scene: (_i: number) => {} }
  }
  let ctx: AudioContext | undefined
  let nodes: Graph | undefined
  let on = false
  let scene = 0

  const apply = (ramp: number) => ctx && nodes && mix(nodes, MIXES[scene] ?? MIXES[0], ctx.currentTime, ramp)

  const setOn = async (v: boolean) => {
    on = v
    btn.setAttribute('aria-pressed', String(v))
    document.documentElement.classList.toggle('sound-on', v)
    if (v && !ctx) {
      ctx = new AudioContext()
      nodes = build(ctx)
      apply(0.01)
    }
    if (!ctx || !nodes) return
    if (v) await ctx.resume()
    const t = ctx.currentTime
    nodes.master.gain.cancelScheduledValues(t)
    nodes.master.gain.setTargetAtTime(v ? MASTER : 0, t, v ? 0.8 : 0.25)
    if (!v) setTimeout(() => !on && ctx?.suspend(), 1500)
  }

  btn.addEventListener('click', () => setOn(!on))
  // aba em segundo plano: silencia sem perder o estado do botão
  document.addEventListener('visibilitychange', () => {
    if (!ctx || !on) return
    document.hidden ? ctx.suspend() : ctx.resume()
  })

  return {
    scene(i: number) {
      scene = i
      apply(1.6) // ~5 s para assentar: troca de cena sem corte
    },
  }
}

type Graph = ReturnType<typeof build>

// Exportados para a verificação offline (scripts/check_sound.mjs renderiza num OfflineAudioContext)
export function mix(g: Graph, m: Mix, t: number, ramp: number) {
  g.airGain.gain.setTargetAtTime(m.air, t, ramp)
  g.airBand.frequency.setTargetAtTime(m.airHz, t, ramp)
  g.swellAmt.gain.setTargetAtTime(m.air * m.swell * 0.8, t, ramp)
  g.lowGain.gain.setTargetAtTime(m.low, t, ramp)
  g.lowPass.frequency.setTargetAtTime(m.lowHz, t, ramp)
}

export function build(ac: BaseAudioContext) {
  // 4 s de ruído rosa (Paul Kellet), em loop; estéreo levemente descorrelacionado
  const len = ac.sampleRate * 4
  const buf = ac.createBuffer(2, len, ac.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch)
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + w * 0.0555179
      b1 = 0.99332 * b1 + w * 0.0750759
      b2 = 0.969 * b2 + w * 0.153852
      b3 = 0.8665 * b3 + w * 0.3104856
      b4 = 0.55 * b4 + w * 0.5329522
      b5 = -0.7616 * b5 - w * 0.016898
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11
      b6 = w * 0.115926
    }
    // emenda do loop sem estalo: as pontas se cruzam em 50 ms
    const x = Math.round(ac.sampleRate * 0.05)
    for (let i = 0; i < x; i++) {
      const t = i / x
      d[len - x + i] = d[len - x + i] * (1 - t) + d[i] * t
    }
  }
  const src = ac.createBufferSource()
  src.buffer = buf
  src.loop = true
  src.loopStart = 0.05
  src.loopEnd = 4

  const master = ac.createGain()
  master.gain.value = 0
  master.connect(ac.destination)

  const airBand = ac.createBiquadFilter()
  airBand.type = 'bandpass'
  airBand.Q.value = 0.6
  const airGain = ac.createGain()
  airGain.gain.value = 0
  // "respiração" do vento: LFO lento na frequência do filtro
  const breath = ac.createOscillator()
  breath.frequency.value = 0.07
  const breathAmt = ac.createGain()
  breathAmt.gain.value = 180
  breath.connect(breathAmt).connect(airBand.frequency)
  // marulho: LFO no volume do "ar" (só no oceano e, de leve, no céu)
  const swell = ac.createOscillator()
  swell.frequency.value = 0.11
  const swellAmt = ac.createGain()
  swellAmt.gain.value = 0
  swell.connect(swellAmt).connect(airGain.gain)

  const lowPass = ac.createBiquadFilter()
  lowPass.type = 'lowpass'
  lowPass.Q.value = 0.5
  const lowGain = ac.createGain()
  lowGain.gain.value = 0

  src.connect(airBand).connect(airGain).connect(master)
  src.connect(lowPass).connect(lowGain).connect(master)
  src.start()
  breath.start()
  swell.start()
  return { master, airBand, airGain, swellAmt, lowPass, lowGain }
}
