// Intervalos de scroll de cada cena, em vh (a timeline mestre usa 1 unidade = 1vh de scroll).
// `rest`: onde a cena já assentou (texto montado, contagens no fim); é para onde os links e a
// trilha de capítulos levam.
export const SCENES = [
  { key: 'hero', name: 'Pátio', from: 0, to: 130, rest: 0 },
  { key: 'yard', name: 'Carga', from: 130, to: 300, rest: 225 },
  { key: 'services', name: 'Serviços', from: 300, to: 470, rest: 390 },
  { key: 'road', name: 'Rede', from: 470, to: 650, rest: 505 },
  { key: 'ocean', name: 'Oceano', from: 650, to: 800, rest: 728 },
  { key: 'clouds', name: 'Céu', from: 800, to: 1000, rest: 868 },
] as const

export const TOTAL = 1000

// Trilha de capítulos (e indicador de scroll): dois estados de cor, trocados a seco pela timeline
// (tl.set) no ponto em que o fundo atrás dela muda. Com tween, texto e pílula passavam juntos pelos
// mesmos cinzas no meio da troca (contraste ~1:1). A pílula é quase sólida: nenhum quadro do filme
// (contêiner vermelho, espuma, nuvens) aparece o bastante através dela para derrubar o AA.
export const UI_B_LIGHT = { '--ui-b': '#0e1116', '--ui-b-bg': 'rgba(239,237,232,0.94)' }
export const UI_B_DARK = { '--ui-b': '#EFEDE8', '--ui-b-bg': 'rgba(8,14,34,0.9)' }

export type SceneKey = (typeof SCENES)[number]['key']
export const at = (key: SceneKey) => SCENES.find((s) => s.key === key)!
