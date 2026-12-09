// Verificação do som ambiente sem ouvir: renderiza o grafo de src/sound.ts num OfflineAudioContext,
// passando pelas 6 cenas (6 s cada), mede pico, RMS e saltos entre amostras (estalos) e grava
// out/som_ambiente.wav para conferir de ouvido. Precisa do `npm run dev` rodando.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'

const browser = await chromium.launch()
const page = await browser.newPage()
await page.goto('http://localhost:5173/?rec=1&drive=1')
const res = await page.evaluate(async () => {
  const { build, mix, MIXES, MASTER } = await import('/src/sound.ts')
  const SR = 44100, PER = 6, N = MIXES.length
  const ac = new OfflineAudioContext(2, SR * PER * N, SR)
  const g = build(ac)
  g.master.gain.setTargetAtTime(MASTER, 0, 0.8)
  MIXES.forEach((m, i) => mix(g, m, i * PER, i ? 1.6 : 0.01))
  const buf = await ac.startRendering()
  const L = buf.getChannelData(0), R = buf.getChannelData(1)
  const scenes = []
  for (let i = 0; i < N; i++) {
    let pk = 0, sq = 0, jump = 0
    const a = (i * PER + 2) * SR, b = (i + 1) * PER * SR // ignora os 2 s de rampa
    for (let k = a; k < b; k++) {
      const v = L[k]
      pk = Math.max(pk, Math.abs(v), Math.abs(R[k]))
      sq += v * v
      if (k > a) jump = Math.max(jump, Math.abs(v - L[k - 1]))
    }
    scenes.push({ peak: pk, rmsDb: 10 * Math.log10(sq / (b - a)), jump })
  }
  let jumpAll = 0
  for (let k = 1; k < L.length; k++) jumpAll = Math.max(jumpAll, Math.abs(L[k] - L[k - 1]))
  // WAV 16-bit estéreo
  const n = L.length, out = new DataView(new ArrayBuffer(44 + n * 4))
  const w = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)))
  w(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); out.setUint32(16, 16, true)
  out.setUint16(20, 1, true); out.setUint16(22, 2, true); out.setUint32(24, SR, true); out.setUint32(28, SR * 4, true)
  out.setUint16(32, 4, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * 4, true)
  for (let k = 0; k < n; k++) {
    out.setInt16(44 + k * 4, Math.max(-1, Math.min(1, L[k])) * 32767, true)
    out.setInt16(46 + k * 4, Math.max(-1, Math.min(1, R[k])) * 32767, true)
  }
  let bin = ''; const u8 = new Uint8Array(out.buffer)
  for (let k = 0; k < u8.length; k += 0x8000) bin += String.fromCharCode(...u8.subarray(k, k + 0x8000))
  return { scenes, jumpAll, wav: btoa(bin) }
})
await browser.close()
const names = ['Pátio', 'Carga', 'Serviços', 'Rede', 'Oceano', 'Céu']
res.scenes.forEach((s, i) => console.log(`${names[i].padEnd(9)} pico ${s.peak.toFixed(3)}  RMS ${s.rmsDb.toFixed(1)} dBFS  maior salto ${s.jump.toFixed(4)}`))
console.log('maior salto entre amostras no arquivo todo:', res.jumpAll.toFixed(4), res.jumpAll < 0.1 ? '(sem estalos)' : '(VERIFICAR: possível estalo)')
mkdirSync('out', { recursive: true })
writeFileSync('out/som_ambiente.wav', Buffer.from(res.wav, 'base64'))
console.log('out/som_ambiente.wav')
