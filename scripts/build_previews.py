# Prévias leves (public/frames-p/) de 1 a cada 8 quadros, derivadas de public/frames-m/.
# O preloader libera o site com os primeiros quadros em qualidade cheia + estas prévias; os quadros
# completos chegam depois, por proximidade do scroll, e substituem as prévias. Se alguém rolar rápido
# para um trecho que ainda não chegou, vê a prévia suave por um instante, nunca um quadro vazio.
# Não depende dos vídeos-fonte. Roda no fim de `npm run assets` (ou sozinho).
import glob
import json
import os

from PIL import Image

SRC = "public/frames-m"
OUT = "public/frames-p"
GEN = "src/generated.json"
STRIDE = 8
WIDTH = 480

os.makedirs(OUT, exist_ok=True)
for f in glob.glob(os.path.join(OUT, "*.webp")):
    os.remove(f)

count = json.load(open(GEN))["frames"]["count"]
total = 0
for i in range(1, count + 1, STRIDE):
    im = Image.open(os.path.join(SRC, f"{i:04d}.webp")).convert("RGB")
    im = im.resize((WIDTH, round(WIDTH * im.height / im.width)), Image.LANCZOS)
    path = os.path.join(OUT, f"{i:04d}.webp")
    im.save(path, quality=50, method=6)
    total += os.path.getsize(path)

gen = json.load(open(GEN))
gen["previews"] = {"stride": STRIDE, "width": WIDTH}
json.dump(gen, open(GEN, "w"), indent=2)
print(f"{len(range(1, count + 1, STRIDE))} prévias, {total / 1024:.0f} KB no total")
