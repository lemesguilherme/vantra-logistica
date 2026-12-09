# VANTRA Logística

Site institucional cinematográfico para uma transportadora fictícia: a página inteira é um filme guiado pelo scroll, do pátio de contêineres ao porto e acima das nuvens, com transições por máscara e painéis em vez de cortes secos.

**Demo:** [vantra-logistica.vercel.app](https://vantra-logistica.vercel.app)

![Demonstração: serviços, estrada, oceano e nuvens](docs/demo.gif)

| Hero | Estrada (cena 4) | Fechamento |
| --- | --- | --- |
| ![Hero](docs/hero.webp) | ![Estrada vista de cima](docs/estrada.webp) | ![Fechamento acima das nuvens](docs/fechamento.webp) |

## Destaques técnicos

- **Sequência de quadros num `<canvas>` ligada ao scroll** (a técnica dos sites de produto da Apple). São 513 quadros a 24 fps, desenho do quadro mais próximo já carregado, mistura com o quadro vizinho no scroll lento e DPR limitado a 2. O quadro é desenhado dentro de uma "câmera" animável (zoom, ponto focal, bordas esfumadas), o que permite aproximar e recuar sem trocar de vídeo.
- **Carregamento em duas fases.** O preloader libera com os 20 primeiros quadros (o hero) + um atlas de prévias: uma imagem só, com 1 a cada 8 quadros do filme inteiro em 400 px. São ~21 requisições e ~1 MB, porque numa conexão real o que pesa é a latência de cada requisição, não os bytes. O resto chega em segundo plano, sempre o quadro mais próximo da posição do scroll primeiro, e substitui a prévia daquele trecho. Quem rola rápido logo de cara vê a prévia suave por um instante, nunca um quadro vazio. As fontes são servidas pelo próprio site e as imagens das cenas 3 e 4 só carregam depois que a cortina abre.
- **Timeline mestre** com GSAP ScrollTrigger e Lenis (no ticker do GSAP). Cada cena é um módulo (`src/scenes/*.ts`) que registra suas animações num intervalo da timeline, em vh de scroll (`src/timeline.ts`).
- **Pipeline de assets em Python e ffmpeg** (`npm run assets`):
  - achatamento da vinheta do fundo do estúdio por ajuste polinomial (grau 4, só nos pixels de fundo), para o canvas se fundir com a cor da página (`#EFEDE8`) sem borda visível;
  - montagem da sequência a partir das cenas-fonte, removendo um trecho de transição instável;
  - mapa de quadros gerado em `src/generated.json` e lido pelo site, para trocar uma cena sem mexer em índices no código.
- **Recortes por máscara e polígono.** O caminhão da cena 3 sai do último quadro da cena 1 e cobre exatamente o do canvas na troca (camada DOM sobre o filme). O caminhão visto de cima usa simetria para descartar a sombra embutida.
- **Caminhão articulado** (cabine + carreta) seguindo a estrada em SVG. Cada peça se alinha à corda entre dois pontos do path, e a carreta "dobra" nas curvas como um semirreboque.
- **Transições por máscara e painéis:** o painel azul-marinho que cobre a tela vira a própria estrada, e a tela se parte como duas portas para revelar o oceano.
- **Modo de gravação determinístico** (`?rec=1`): o scroll vira uma função do tempo, com pausas nas headlines. O Playwright avança quadro a quadro a 30 fps e o ffmpeg exporta um vídeo 16:9 e um 9:16 (com mockup de notebook e fundo desfocado). Um script confere que nenhum título que embaralha fica no meio do efeito nas pausas.
- **`prefers-reduced-motion`:** sem filme nem scroll suave. Cada cena vira uma seção estática com o quadro-chave de fundo e o texto no estado final.
- **Performance:** quadros separados para o celular (1280 px, um sim outro não). As bordas esfumadas viraram 4 degradês pintados por cima do quadro, em vez de um buffer fora da tela com máscara, e a mistura de quadros só acontece no scroll lento.

### Primeira visita (`node scripts/preload_time.mjs`)

Build de produção, rede emulada de 10 Mbps, cache vazio. "Antes": faixa de 2 execuções com 40 ms de latência; "depois": mediana de 3 a 5 execuções.

| | Antes (40 ms) | Depois (40 ms) | Depois (200 ms por requisição) |
| --- | --- | --- | --- |
| Desktop: cortina começa a abrir | — | 1,7 s | 2,6 s |
| Desktop: preloader removido | 11–16 s | 2,6 s | 3,5 s |
| Celular: cortina começa a abrir | — | 1,7 s | 2,0 s |
| Celular: preloader removido | 16–55 s | 2,6 s | 2,8 s |

Rolando rápido pelo filme logo depois, nenhum quadro foi desenhado sem imagem. Antes, o preloader esperava 30% de todos os quadros em qualidade cheia (35% no celular), e as fontes vinham de um servidor de terceiros, em série com os quadros.

### Fluidez (`node scripts/perf.mjs`)

Scroll contínuo por todo o filme (~1100 vh em ~14 s), build de produção, intervalo entre quadros medido com `requestAnimationFrame`.

| Cenário | Antes | Depois | p95 depois |
| --- | --- | --- | --- |
| Desktop 1920×1080, renderização por software | 47,9 fps | 59,8 fps | 16,8 ms |
| Desktop 1920×1080, GPU integrada (Intel UHD) | — | 60,0 fps | 16,9 ms |
| Celular 390×844, CPU 4× mais lenta, software | 32,3 fps | 46,9 fps | 50,0 ms |
| Celular 390×844, CPU 4× mais lenta, GPU integrada | — | 58,4 fps | 16,8 ms |

A renderização por software (SwiftShader) é o pior caso possível e não representa um aparelho real. Faltam medições em celulares físicos.

## Stack

- Vite + TypeScript (vanilla, sem framework)
- GSAP 3 (ScrollTrigger, SplitText, MotionPathPlugin) e Lenis
- Canvas 2D, SVG e CSS
- Python 3 (NumPy, Pillow) e ffmpeg no pipeline de assets
- Playwright para screenshots, verificações e gravação

## Como rodar

Requisitos: Node 20+, e para o pipeline de assets e a gravação, Python 3.10+ (`pip install numpy pillow`) e ffmpeg no PATH (Windows: `winget install ffmpeg`).

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # gera dist/
npm run preview    # serve o build
```

Os quadros processados já estão em `public/frames` (desktop) e `public/frames-m` (celular), então o site roda sem nenhum passo extra.

### Regenerar os quadros

```bash
npm run assets
```

Lê as cenas-fonte em `assets/video/` e as imagens em `assets/keyframes/`, e gera `public/frames`, `public/frames-m`, o atlas de prévias em `public/frames-p`, os recortes em `public/img` e `src/generated.json`. **Os vídeos e imagens-fonte não estão versionados**: sem eles, esse comando não roda, mas também não é necessário para usar o site.

### Gravar o vídeo de divulgação

```bash
npx playwright install chromium   # uma vez
npm run record                    # out/reel_16x9.mp4 e out/reel_9x16.mp4
```

Com `?rec=1` na URL, o site roda o mesmo auto-scroll no navegador, em tempo real.

### Verificações (com `npm run dev` rodando)

```bash
node scripts/shots.mjs nome 0,140,300 [--mobile]   # screenshots em posições de scroll (vh)
node scripts/check_rec.mjs                          # títulos assentados nas pausas do vídeo
node scripts/check_white.mjs [--mobile]             # enquadramento do close da cena 1
node scripts/perf.mjs [--mobile] [--gpu]            # fluidez (usa o build de produção)
node scripts/preload_time.mjs [--mobile] [--net]    # primeira visita a 10 Mbps (usa o build de produção)
node scripts/check_prod.mjs <url> [--mobile]        # site publicado: console, 404 e cache dos quadros
```

## Estrutura

```
src/
  main.ts          boot, preloader, Lenis, ScrollTrigger, modo de movimento reduzido
  film.ts          sequência de quadros no canvas (carga, câmera, mistura, bordas)
  timeline.ts      intervalos de scroll de cada cena
  scenes/          hero, yard, services, road, ocean, clouds
  rec.ts           roteiro determinístico do modo de gravação
  fx.ts            embaralhar/RGB e contagem ligados ao progresso
  ui.ts, quote.ts  HUD, cursor, botões magnéticos, formulário
  style.css
scripts/
  build_frames.py, cutout_*.py, build_previews.py       pipeline de assets
  record.mjs, shots.mjs, check_*.mjs, perf.mjs, preload_time.mjs   gravação e verificações
public/
  frames/, frames-m/, frames-p/   quadros (desktop, celular, atlas de prévias)
  fonts/, img/
docs/              imagens deste README
```

## Decisões e desafios

- **Vinheta no fundo do estúdio.** O quadro tinha cantos mais escuros que a página e aparecia como uma caixa. Ajustei uma superfície polinomial à iluminação, só nos pixels de fundo, e dividi o quadro por ela; o fundo chega a `#EFEDE8` e o canvas some na página.
- **Transição instável na sequência-fonte.** Entre o estúdio e o oceano havia um trecho com quadros inconsistentes. Ele saiu da sequência, e a emenda acontece atrás do painel azul-marinho que cobre a tela.
- **Curvas fechadas na estrada.** Um caminhão rígido com o comprimento real cortava as curvas para fora da pista. Separei cabine e carreta, cada uma alinhada à corda do path, e o conjunto articula como um semirreboque.
- **Primeira visita lenta.** O preloader esperava 30% dos quadros em qualidade cheia, e as fontes de terceiros atrasavam o início do download. A primeira versão da correção, com 65 prévias soltas, ia bem no teste local e mal em produção: lá o tempo por requisição chegava a ~400 ms, e 85 arquivos com 6 em paralelo davam ~14 rodadas. As prévias viraram um atlas único, o conjunto inicial caiu para ~21 requisições e o resto passou a ser carregado por proximidade do scroll: de 11–16 s para ~2,6 s a 10 Mbps no desktop.
- **Estouro de inteiro no recorte.** O brilho era calculado em `int16` (`r * 299` passa de 32767) e pixels claros do fundo pareciam escuros, deixando uma lasca no recorte em 1080p. Passei a usar `int32`.

## Licença

Código sob licença MIT (veja `LICENSE`). Os assets visuais (quadros, imagens e recortes em `public/` e `docs/`) não estão licenciados para reuso.

---

VANTRA é uma marca fictícia; números e conteúdos são ilustrativos.
