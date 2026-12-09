# Atlas de prévias (public/frames-p/atlas.webp): 1 a cada 8 quadros, em grade, numa imagem só.
# O preloader libera o site com os primeiros quadros + este atlas; os quadros completos chegam depois,
# por proximidade do scroll, e substituem as prévias. Se alguém rolar rápido para um trecho que ainda
# não chegou, vê a prévia suave por um instante, nunca um quadro vazio. Uma imagem só (em vez de 65)
# porque, numa conexão real, o custo é a latência de cada requisição, não os bytes.
# Derivado de public/frames-m/: não depende dos vídeos-fonte. Roda no fim de `npm run assets`.
import glob
import json
import math
import os

from PIL import Image

SRC = "public/frames-m"
OUT = "public/frames-p"
GEN = "src/generated.json"
STRIDE = 8
W, H = 400, 225
COLS = 8

os.makedirs(OUT, exist_ok=True)
for f in glob.glob(os.path.join(OUT, "*.webp")):
    os.remove(f)

count = json.load(open(GEN))["frames"]["count"]
idx = list(range(1, count + 1, STRIDE))
rows = math.ceil(len(idx) / COLS)
atlas = Image.new("RGB", (COLS * W, rows * H), (0xEF, 0xED, 0xE8))
for k, i in enumerate(idx):
    im = Image.open(os.path.join(SRC, f"{i:04d}.webp")).convert("RGB").resize((W, H), Image.LANCZOS)
    atlas.paste(im, ((k % COLS) * W, (k // COLS) * H))
path = os.path.join(OUT, "atlas.webp")
atlas.save(path, quality=55, method=6)

gen = json.load(open(GEN))
gen["previews"] = {"stride": STRIDE, "w": W, "h": H, "cols": COLS, "file": "/frames-p/atlas.webp"}
json.dump(gen, open(GEN, "w"), indent=2)
print(f"{len(idx)} prévias num atlas {atlas.width}x{atlas.height}, {os.path.getsize(path) / 1024:.0f} KB")
