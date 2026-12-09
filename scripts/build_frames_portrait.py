# Quadros em retrato para o celular nas cenas em cover (oceano e nuvens): public/frames-mp/NNNN.webp.
# No celular em pé, o cover dessas cenas corta o quadro 16:9 na vertical e só mostra uma faixa
# central de ~500 × 1080 px da fonte. Em vez de mandar o quadro inteiro reduzido para 1280 (que joga
# fora 1/3 da resolução justamente da parte visível), mandamos só uma janela de 720 × 1080 na
# resolução cheia da fonte 1080p, centrada no navio (ele fica no centro do quadro o trecho todo).
# 720 px cobrem telas até 0,667 de proporção (largura/altura) com o zoom 1 da câmera; em telas mais
# largas o site volta para os quadros inteiros (frames-m). Só os quadros que o celular baixa (um sim,
# outro não: os de número ímpar). Lê os vídeos de novo, com o mesmo corte de scripts/build_frames.py,
# e confere o mapa em src/generated.json.  Uso: python -X utf8 scripts/build_frames_portrait.py
import glob
import json
import os
import shutil
import subprocess
import tempfile

from PIL import Image

OUT = "public/frames-mp"
GEN = "src/generated.json"
CROP_W = 720  # px da fonte 1080p
SRC_W = 1920
X0 = (SRC_W - CROP_W) // 2  # 600
QUALITY = 80
# mesmo corte de build_frames.py (cena 2: oceano limpo a partir do 100; cena 3 a partir do 1)
C2_OCEAN_FROM = 100
V2 = "assets/video/cena2_caminhao_oceano_navio_1080p.mp4"
V3 = "assets/video/cena3_navio_nuvens_1080p.mp4"

F = json.load(open(GEN))["frames"]
tmp = tempfile.mkdtemp()
subprocess.run([
    "ffmpeg", "-v", "error", "-y", "-i", V2, "-i", V3,
    "-filter_complex",
    f"[0]select='gte(n\\,{C2_OCEAN_FROM})',setpts=N,crop={CROP_W}:1080:{X0}:0[b];"
    f"[1]select='gte(n\\,1)',setpts=N,crop={CROP_W}:1080:{X0}:0[c];[b][c]concat=n=2:v=1:a=0",
    "-fps_mode", "passthrough", os.path.join(tmp, "%04d.png"),
], check=True)
files = sorted(glob.glob(os.path.join(tmp, "*.png")))
expected = F["end"] - F["oceanStart"] + 1
assert len(files) == expected, f"esperava {expected} quadros (oceanStart…end), saiu {len(files)}"

shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT)
total = 0
n = 0
for k, p in enumerate(files):
    i = F["oceanStart"] + k
    if (i - 1) % 2:  # o celular só carrega 1, 3, 5…
        continue
    out = os.path.join(OUT, f"{i:04d}.webp")
    Image.open(p).convert("RGB").save(out, quality=QUALITY, method=4)
    total += os.path.getsize(out)
    n += 1
shutil.rmtree(tmp, ignore_errors=True)

gen = json.load(open(GEN))
gen["portrait"] = {"dir": "/frames-mp", "from": F["oceanStart"], "x": X0 / SRC_W * 1280, "w": CROP_W / SRC_W * 1280}
json.dump(gen, open(GEN, "w"), indent=2)
print(f"{n} quadros {CROP_W}x1080 em {OUT}, {total / 1e6:.1f} MB ({total / n / 1024:.0f} KB/quadro)")
