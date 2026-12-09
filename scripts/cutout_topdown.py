# Recorta o caminhão visto de cima (assets/keyframes/05_caminhao_visto_de_cima.png, cabine para cima)
# em duas peças, cabine e carreta, para articular nas curvas da estrada (cena 4).
# O branco do contêiner é quase igual ao fundo off-white e a imagem traz uma sombra embutida à
# direita; por isso o recorte usa a simetria do caminhão: para cada linha, a borda esquerda real
# (diferença para o fundo) espelhada no eixo define a borda direita, e a sombra fica de fora.
# Roda em `npm run assets`. Grava as medidas em src/generated.json.
import json

import numpy as np
from PIL import Image, ImageFilter

SRC = "assets/keyframes/05_caminhao_visto_de_cima.png"
GEN = "src/generated.json"

im = Image.open(SRC).convert("RGB")
a = np.asarray(im).astype(np.int32)
H, W, _ = a.shape
bg = np.median(a[:, : W // 4].reshape(-1, 3), axis=0)
diff = np.abs(a - bg).sum(-1)
lum = (a[..., 0] * 299 + a[..., 1] * 587 + a[..., 2] * 114) // 1000

# Linhas e colunas do caminhão (a sombra é suave: diff baixo)
strong = diff > 40
rows = np.where(strong.any(1))[0]
cols = np.where(strong.any(0))[0]
top = int(rows.min())
# base: para-choque traseiro (última linha com faixa escura larga); abaixo dele é sombra no chão
dark_rows = np.where(((lum < 90) & (diff > 40)).sum(1) > 20)[0]
bottom = int(dark_rows.max()) + 2
# eixo: meio do contêiner (borda esquerda mediana nas linhas do contêiner + borda direita do reboque
# medida só onde não há sombra, i.e. o contêiner tem a mesma largura dos dois lados)
mid_rows = range(top + int((bottom - top) * 0.4), top + int((bottom - top) * 0.8))
lefts = [np.where(diff[y] > 24)[0].min() for y in mid_rows]
left_c = int(np.median(lefts))
# borda direita do contêiner: queda de brilho branco→sombra (o branco do teto é > 236)
rights = []
for y in mid_rows:
    xs = np.where((lum[y, left_c:] > 236))[0]
    if len(xs):
        rights.append(left_c + xs.max())
cx = (left_c + int(np.median(rights))) / 2
print(f"fundo {bg.tolist()}  topo {top}  base {bottom}  eixo x={cx:.1f}")

mask = np.zeros((H, W), bool)
for y in range(top, bottom + 1):
    xs = np.where(diff[y] > 24)[0]
    xs = xs[xs < cx]
    if not len(xs):
        continue
    l = xs.min()
    r = int(round(2 * cx - l))
    mask[y, l : r + 1] = True
    # na cabine (topo), só pixels que diferem do fundo: espelhos têm vão de fundo até a cabine
# limpa o vão entre espelho e cabine (fundo puro dentro do vão)
cab_end = top + int((bottom - top) * 0.29)
mask[top:cab_end] &= diff[top:cab_end] > 24
mask[bottom + 1 :] = False
# abertura morfológica: tira pontinhos soltos de fundo nos cantos
mi = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
mask = np.asarray(mi) > 127

m = Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(0.6))
rgba = im.copy()
rgba.putalpha(m)

# Ponto de corte cabine | carreta: a faixa escura do engate entre os dois
# (linha com mais pixels escuros perto do fim da cabine)
dark = (lum < 60) & mask
y_range = range(top + int((bottom - top) * 0.2), top + int((bottom - top) * 0.35))
hitch = max(y_range, key=lambda y: dark[y].sum())
# carreta começa na borda do contêiner (primeira linha clara larga depois do engate)
cont_top = next(y for y in range(hitch, bottom) if (lum[y, int(cx) - 40 : int(cx) + 40] > 200).mean() > 0.9)
x0 = int(np.floor(cx - (cx - mask.any(0).argmax()))) - 2
x1 = int(np.ceil(2 * cx - x0)) + 1
cab = rgba.crop((x0, top - 2, x1, cont_top))
trailer = rgba.crop((x0, cont_top, x1, bottom + 2))
cab.save("public/img/caminhao-cima-cabine.png", optimize=True)
trailer.save("public/img/caminhao-cima-carreta.png", optimize=True)

gen = json.load(open(GEN))
gen["topdown"] = {
    "w": x1 - x0,
    "cab": {"h": cab.height},
    "trailer": {"h": trailer.height},
    "containerW": round(2 * (cx - left_c), 1),
}
json.dump(gen, open(GEN, "w"), indent=2)
print("cabine", cab.size, "carreta", trailer.size, "engate y", hitch, "contêiner y", cont_top)
