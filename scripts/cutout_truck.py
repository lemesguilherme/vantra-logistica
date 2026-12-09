# Recorta o caminhão com contêiner do último quadro da cena 1 (fundo de estúdio achatado).
# Roda depois do build_frames.py (npm run assets). Grava a posição em src/generated.json.
# A pilha de contêineres fica atrás do reboque, então chroma key sozinho não basta:
# polígono da silhueta + limpeza dos pixels saturados (pilha vermelha/azul vazando)
# e do piso claro abaixo das rodas. O vão sob o reboque fica transparente, como num caminhão real.
import json
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC = "scripts/.truck_src.png"  # gerado pelo build_frames.py
REF = "assets/keyframes/02_conteiner_no_caminhao.png"
OUT = "public/img/caminhao.png"
GEN = "src/generated.json"

im = Image.open(SRC).convert("RGB")
a = np.asarray(im).astype(np.int32)  # int16 estoura em r * 299
H, W, _ = a.shape
# As coordenadas abaixo foram medidas no quadro de 1280x720; k escala para a resolução real
k = W / 1280
K = lambda *v: tuple(round(x * k) for x in v)  # noqa: E731
r, g, b = a[..., 0], a[..., 1], a[..., 2]
sat = a.max(-1) - a.min(-1)
lum = (r * 299 + g * 587 + b * 114) // 1000

poly = Image.new("L", (W, H), 0)
d = ImageDraw.Draw(poly)
d.rectangle(K(699, 493, 1086, 600), fill=255)  # contêiner
d.polygon([K(*p) for p in [(1085, 497), (1113, 496), (1140, 503), (1168, 508), (1182, 516),
                           (1188, 528), (1198, 538), (1198, 546), (1193, 548), (1196, 565),
                           (1199, 600), (1085, 600)]], fill=255)  # cabine
poly = np.asarray(poly) > 0

yy, xx = np.mgrid[0:H, 0:W]
yy = yy / k  # trabalha em coordenadas de 1280x720
xx = xx / k
# Faixa do chassi/rodas (600–639): pneus, aros e chassi neutros; fora o piso claro
band = (yy >= 600) & (yy <= 639) & (xx >= 699) & (xx <= 1200)
# Abaixo de y=631 só ficam os pneus (discos); o resto é piso e sombra de contato
tires = np.zeros((H, W), bool)
for cx in (748, 798, 848, 1018, 1150):
    tires |= (xx - cx) ** 2 + (yy - 620) ** 2 <= 22 ** 2
floor = (yy >= 631) & ~(tires & (lum < 110))
mask = poly | (band & ~floor)

# Pilha de contêineres atrás do reboque: tudo que é saturado some (só no reboque)
trailer = xx < 1084
mask &= ~(trailer & (sat >= 26))
# Fundo claro que sobra na frente e no teto da cabine (faixas sem vidro)
cab_edges = (xx > 1086) & (yy < 600) & ((xx > 1186) | (yy < 516))
mask &= ~(cab_edges & (lum > 196) & (sat < 16))
# na quina da frente a lataria é grafite (escura): qualquer cinza claro ali é fundo
mask &= ~((xx > 1189) & (yy > 516) & (yy < 590) & (lum > 150))
# Fundo do estúdio que encosta na borda superior do contêiner
mask &= ~((yy < 497) & ((sat >= 18) | (lum > 214)))

m = Image.fromarray((mask * 255).astype(np.uint8))
m = m.filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(0.5 * k))
rgba = im.copy()
rgba.putalpha(m)
bbox = m.getbbox()
rgba.crop(bbox).save(OUT, optimize=True)

# Conferência: o polígono foi desenhado sobre o keyframe 02. Se o caminhão da cena 1 nova
# parar em outro lugar, a correlação cai e o polígono precisa ser revisto.
ref = np.asarray(Image.open(REF).convert("L").resize((W, H))).astype(np.float32)
cur = np.asarray(im.convert("L")).astype(np.float32)
x0, y0, x1, y1 = bbox
ra, ca = ref[y0:y1, x0:x1].ravel(), cur[y0:y1, x0:x1].ravel()
corr = float(np.corrcoef(ra, ca)[0, 1])
print(f"bbox {bbox}  correlacao com o keyframe 02: {corr:.4f}")

gen = json.load(open(GEN))
# Posição no quadro (1280x720) para alinhar a camada DOM com o canvas
gen["truck"] = {
    "x": round(x0 / k, 2), "y": round(y0 / k, 2), "w": round((x1 - x0) / k, 2), "h": round((y1 - y0) / k, 2),
    "corr": round(corr, 4),
}
json.dump(gen, open(GEN, "w"), indent=2)
if corr < 0.97:
    print("ATENCAO: o caminhao nao bate com o keyframe 02; revisar o poligono.")
    sys.exit(1)
