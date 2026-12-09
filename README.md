# VANTRA Logística

Site institucional cinematográfico para uma transportadora fictícia: a página inteira é um filme guiado pelo scroll, do pátio de contêineres ao porto e acima das nuvens, com transições por máscara e painéis em vez de cortes secos.

**Demo:** [vantra-logistica.vercel.app](https://vantra-logistica.vercel.app)

![Demonstração: serviços, estrada, oceano e nuvens](docs/demo.gif)

| Hero | Estrada (cena 4) | Fechamento |
| --- | --- | --- |
| ![Hero](docs/hero.webp) | ![Estrada vista de cima](docs/estrada.webp) | ![Fechamento acima das nuvens](docs/fechamento.webp) |

## Destaques técnicos

- **Sequência de quadros num `<canvas>` ligada ao scroll** (a técnica dos sites de produto da Apple). São 509 quadros a 24 fps, extraídos das três cenas-fonte em 1080p: no desktop, WebP de 1920 px (qualidade 82); no celular, 1280 px, e nas cenas em cover (oceano e nuvens) com o aparelho em pé, só a faixa central de 720 × 1080 da fonte em resolução cheia (`public/frames-mp`), desenhada na mesma área do quadro de onde foi recortada. Desenho do quadro mais próximo já carregado, com suavização de imagem em qualidade alta, mistura com o quadro vizinho no scroll lento e DPR limitado a 2 (celular incluso). O quadro é desenhado dentro de uma "câmera" animável (zoom, ponto focal, bordas esfumadas), o que permite aproximar e recuar sem trocar de vídeo.
- **Profundidade no hero (desktop).** A parte de cima do guindaste, recortada do próprio quadro 1 (`scripts/cutout_hero.py`, matting com fundo conhecido, sem halo), é desenhada num segundo canvas por cima do título, com a mesma `drawImage` do filme e só dentro das linhas do título: idêntico ao canvas pixel a pixel. Existe só enquanto o filme mostra exatamente o quadro 1. O bloco de texto do hero é ancorado na ponta da lança: a âncora compara a máscara alfa do recorte com os glifos da última linha e escolhe o deslocamento com a maior cobertura do "I" de "BRASIL." sem tocar em nenhuma outra letra (1 px de folga). Acima de ~2300 px de largura o bloco também anda para a direita até a ponta cair no "I"; sem posição possível, o título fica acima da ponta.
- **Carregamento em duas fases.** O preloader libera com os 20 primeiros quadros (o hero) + um atlas de prévias: uma imagem só, com 1 a cada 8 quadros do filme inteiro em 400 px. São ~21 requisições e ~1 MB, porque numa conexão real o que pesa é a latência de cada requisição, não os bytes. O resto chega em segundo plano, no sentido do scroll e com antecedência proporcional à velocidade (1 a cada 4 quadros primeiro, depois o resto), e substitui a prévia daquele trecho; o desenho prefere um quadro completo a até 6 de distância à prévia. Quem rola rápido logo de cara vê a prévia suave por um instante, nunca um quadro vazio. As fontes são servidas pelo próprio site e as imagens das cenas 3 e 4 só carregam depois que a cortina abre.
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
- **Navegação por capítulos.** Uma trilha discreta com os 6 capítulos (Pátio, Carga, Serviços, Rede, Oceano, Céu) mostra o atual (`aria-current`) e pula para o ponto em que cada cena já assentou, com `lenis.scrollTo` e duração proporcional à distância. Funciona por teclado; no celular mostra só o capítulo atual. Os links do menu e do rodapé usam o mesmo salto, e tudo que leva à cotação (aba lateral, "Pedir cotação", "Contato") também, focando o primeiro campo ao chegar.
- **Scroll no toque** (`src/touch.ts`). No celular cada cena ocupa 1,5× mais scroll que no desktop. O Lenis acompanha o dedo 1:1 (`syncTouch`) e, ao soltar, o deslize é proporcional à velocidade do dedo em px/s (igual em telas de 60 e 120 Hz), com teto de uma tela e freio previsível. Se o deslize termina perto de um ponto de repouso à frente, o filme pousa nele; nunca puxa para trás e qualquer toque cancela. O filme segue o scroll com 0,4 s de atraso. Sem `backdrop-filter` no toque.
- **Formulário de cotação** (demonstração, nada é enviado). Rota com exemplo, lista de portos (`datalist`) e botão que inverte origem e destino; tipo de carga em chips (rádios nativos num `radiogroup`, setas do teclado); erros embaixo de cada campo com `aria-invalid` e `aria-describedby`, validados ao sair do campo e no envio; "Enviando…" e um card de sucesso com nome e rota (só `textContent`).
- **Botões.** Um sistema só: primário e secundário, em 2 tamanhos, com hover, `:active` e anel de foco iguais em todo o site (a cor do anel acompanha o fundo), alvos de 44 × 44 px no mínimo e a mesma seta nos três "Pedir cotação". O cursor personalizado some sobre o formulário.
- **Contraste do menu medido na timeline inteira** (cor computada do texto contra o fundo real atrás dele, a cada 10 vh). Onde o fundo é irregular entram um véu no topo e uma cápsula de vidro atrás dos links, ligados pela própria timeline; a troca de cor do menu é seca no ponto de cruzamento, sem passar por cinza.
- **Performance:** quadros separados para o celular (1280 px, um sim outro não). As bordas esfumadas viraram 4 degradês pintados por cima do quadro, em vez de um buffer fora da tela com máscara, e a mistura de quadros só acontece no scroll lento.

### Primeira visita (`node scripts/preload_time.mjs`)

Build de produção, rede emulada de 10 Mbps, cache vazio. "Antes": faixa de 2 execuções com 40 ms de latência; "depois": mediana de 3 execuções, já com os quadros de 1920 px no desktop.

| | Antes (40 ms) | Depois (40 ms) | Depois (200 ms por requisição) |
| --- | --- | --- | --- |
| Desktop: cortina começa a abrir | — | 1,9 s | 2,6 s |
| Desktop: preloader removido | 11–16 s | 2,8 s | 3,5 s |
| Celular: cortina começa a abrir | — | 1,7 s | 2,0 s |
| Celular: preloader removido | 16–55 s | 2,6 s | 2,8 s |

A troca dos quadros de desktop para 1920 px dobrou o peso total do filme (31 → 65 MB; o trecho do oceano sozinho tem 39 MB, porque a espuma e as ondas são detalhe real e o WebP não comprime bem), mas não mexeu no caminho crítico: o preloader continua dependendo só do hero em 1280 px e do atlas, e o resto chega por proximidade do scroll. No celular são 14 MB no total.

Rolando rápido pelo filme logo depois, nenhum quadro foi desenhado sem imagem. Antes, o preloader esperava 30% de todos os quadros em qualidade cheia (35% no celular), e as fontes vinham de um servidor de terceiros, em série com os quadros.

### Fluidez (`node scripts/perf.mjs`)

Scroll contínuo por todo o filme (~1100 vh em ~14 s), build de produção, intervalo entre quadros medido com `requestAnimationFrame`.

| Cenário | Antes | Depois | p95 depois |
| --- | --- | --- | --- |
| Desktop 1920×1080, renderização por software | 47,9 fps | 59,8 fps | 16,8 ms |
| Desktop 1920×1080, GPU integrada (Intel UHD) | — | 60,0 fps | 16,9 ms |
| Celular 390×844, CPU 4× mais lenta, software | 32,3 fps | 46,9 fps | 50,0 ms |
| Celular 390×844, CPU 4× mais lenta, GPU integrada | — | 58,4 fps | 16,8 ms |

**Quadros de 1920 px no desktop.** Comparação intercalada na mesma sessão (a máquina estava mais carregada que na tabela acima, por isso os números absolutos são menores), versão com quadros de 1280 px contra a atual:

| Cenário | 1280 px | 1920 px | p95 com 1920 px |
| --- | --- | --- | --- |
| Desktop, GPU integrada (Intel UHD) | 60,0 fps | 58,0 fps | 17,1 ms |
| Desktop, renderização por software | 50–52 fps | 40–41 fps | 50,0 ms |
| Celular, CPU 4× mais lenta, GPU integrada | 52–54 fps | 50 fps | 49,9 ms |
| Celular, CPU 4× mais lenta, software | 35–36 fps | 33–42 fps | 66–100 ms |

Com GPU, o custo dos quadros maiores é marginal. A queda aparece só na renderização por software, em que decodificar e escalar 1920 px fica todo com a CPU. O celular não mudou (os quadros dele continuam em 1280 px; a variação está dentro do ruído entre execuções).

A renderização por software (SwiftShader) é o pior caso possível e não representa um aparelho real. Faltam medições em celulares físicos.

### Celular: nitidez e toque (`audit_res.mjs` e `touch_perf.mjs`)

Ampliação efetiva = pixels físicos da tela ÷ pixels da fonte mostrados (considerando cover, zoom da câmera e o limite de DPR do canvas). No oceano e nas nuvens, a tela do iPhone tem 2532 px de altura e a fonte, 1080: esse é o piso possível com o vídeo 1080p.

| iPhone 390×844 @3 | Antes | Depois |
|---|---|---|
| Estúdio (pátio, carga) | 2,00× | 1,50× (limite do DPR 2) |
| Oceano | 3,68× | 2,45× |
| Nuvens | 3,52× | 2,34× |

Toque real pelo CDP (`Input.dispatchTouchEvent`), 390×844 @3, CPU 4× mais lenta, GPU, 4G emulado (9 Mbps):

| | Antes | Depois |
|---|---|---|
| Passada rápida: quanto o filme anda | 325 vh | 83 vh |
| Capítulos atravessados por passada rápida | até 2 | no máximo 1 |
| Passadas rápidas: fps / p95 | 42,7 / 50 ms | 54,3 / 33 ms |
| Passadas lentas: fps / p95 | 57,1 / 33 ms | 60 / 17 ms |

As prévias de 400 px só aparecem na primeira descida até o oceano, entre 5 e 8 s depois da cortina, enquanto o 4G ainda baixa os quadros dessas cenas; depois, nenhuma.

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

Os quadros processados já estão em `public/frames` (desktop), `public/frames-m` (celular) e `public/frames-mp` (celular em pé, oceano e nuvens), então o site roda sem nenhum passo extra.

### Regenerar os quadros

```bash
npm run assets
```

Lê as cenas-fonte em `assets/video/` e as imagens em `assets/keyframes/`, e gera `public/frames`, `public/frames-m`, `public/frames-mp`, o atlas de prévias em `public/frames-p`, os recortes em `public/img` e `src/generated.json`. **Os vídeos e imagens-fonte não estão versionados**: sem eles, esse comando não roda, mas também não é necessário para usar o site.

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
node scripts/check_prod.mjs <url> [--mobile]        # site publicado: console, 4xx/5xx e cache; falha se algo de /frames*, /img ou /fonts vier sem immutable
node scripts/audit_res.mjs                          # ampliação efetiva por cena e por tela (celular, MacBook, 1080p)
node scripts/ship_crop.mjs <rótulo>                 # crops a 100% do navio e do guindaste no iPhone
node scripts/touch_perf.mjs                         # toque real (CDP), CPU 4×, 4G: fps, capítulos por passada, prévias
node scripts/paint_audit.mjs                        # trace do Chrome: quem repinta durante o scroll
node scripts/check_chapters.mjs [--mobile]          # contraste AA da trilha de capítulos a cada 10 vh do filme
```

## Estrutura

```
src/
  main.ts          boot, preloader, Lenis, ScrollTrigger, modo de movimento reduzido
  film.ts          sequência de quadros no canvas (carga, câmera, mistura, bordas)
  timeline.ts      intervalos de scroll de cada cena e o ponto de repouso de cada capítulo
  scenes/          hero, yard, services, road, ocean, clouds
  rec.ts           roteiro determinístico do modo de gravação
  fx.ts            embaralhar/RGB e contagem ligados ao progresso
  ui.ts, quote.ts  HUD, trilha de capítulos, cursor, botões magnéticos, formulário
  touch.ts         deslize e pouso nos pontos de repouso no toque
  style.css
scripts/
  build_frames.py, build_frames_portrait.py, cutout_*.py, build_previews.py   pipeline de assets (cutout_hero.py: guindaste na frente do título)
  record.mjs, shots.mjs, check_*.mjs, perf.mjs, preload_time.mjs   gravação e verificações
public/
  frames/, frames-m/, frames-mp/, frames-p/   quadros (desktop, celular, celular em pé, atlas de prévias)
  fonts/, img/
docs/              imagens deste README
```

## Decisões e desafios

- **Vinheta no fundo do estúdio.** O quadro tinha cantos mais escuros que a página e aparecia como uma caixa. Ajustei uma superfície polinomial à iluminação, só nos pixels de fundo, e dividi o quadro por ela; o fundo chega a `#EFEDE8` e o canvas some na página.
- **Transição instável na sequência-fonte.** Entre o estúdio e o oceano havia um trecho com quadros inconsistentes. Ele saiu da sequência, e a emenda acontece atrás do painel azul-marinho que cobre a tela.
- **Curvas fechadas na estrada.** Um caminhão rígido com o comprimento real cortava as curvas para fora da pista. Separei cabine e carreta, cada uma alinhada à corda do path, e o conjunto articula como um semirreboque.
- **Primeira visita lenta.** O preloader esperava 30% dos quadros em qualidade cheia, e as fontes de terceiros atrasavam o início do download. A primeira versão da correção, com 65 prévias soltas, ia bem no teste local e mal em produção: lá o tempo por requisição chegava a ~400 ms, e 85 arquivos com 6 em paralelo davam ~14 rodadas. As prévias viraram um atlas único, o conjunto inicial caiu para ~21 requisições e o resto passou a ser carregado por proximidade do scroll: de 11–16 s para ~2,6 s a 10 Mbps no desktop.
- **Fontes em 1080p com 2 quadros a menos.** As versões 1080p das cenas 2 e 3 têm 190 quadros contra 192 das de 720p. Alinhando quadro a quadro (diferença média de pixels em miniatura), os índices batem 1:1 e faltam só os 2 últimos de cada vídeo; os cortes da transição instável continuam valendo.
- **Estouro de inteiro no recorte.** O brilho era calculado em `int16` (`r * 299` passa de 32767) e pixels claros do fundo pareciam escuros, deixando uma lasca no recorte em 1080p. Passei a usar `int32`.

## Licença

Código sob licença MIT (veja `LICENSE`). Os assets visuais (quadros, imagens e recortes em `public/` e `docs/`) não estão licenciados para reuso.

---

VANTRA é uma marca fictícia; números e conteúdos são ilustrativos.
