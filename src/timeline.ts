// Intervalos de scroll de cada cena, em vh (a timeline mestre usa 1 unidade = 1vh de scroll).
export const SCENES = [
  { key: 'hero', name: 'Pátio', from: 0, to: 130 },
  { key: 'yard', name: 'Carga', from: 130, to: 300 },
  { key: 'services', name: 'Serviços', from: 300, to: 470 },
  { key: 'road', name: 'Rede', from: 470, to: 650 },
  { key: 'ocean', name: 'Oceano', from: 650, to: 800 },
  { key: 'clouds', name: 'Céu', from: 800, to: 1000 },
] as const

export const TOTAL = 1000

export const at = (key: (typeof SCENES)[number]['key']) => SCENES.find((s) => s.key === key)!
