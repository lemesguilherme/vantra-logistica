# Gera public/frames/NNNN.webp (desktop, 1920 de largura) e public/frames-m/NNNN.webp (celular, 1280)
# a 24 fps a partir das 3 cenas, já sem o trecho de transição instável entre estúdio e oceano,
# e "achata" o fundo do estúdio para #EFEDE8 exato: ajusta uma superfície polinomial
# à vinheta de cada quadro (só nos pixels de fundo) e divide, para o canvas sumir na página.
#
# Não há número fixo: conta os quadros de cada vídeo e grava o mapa em src/generated.json,
# que o site lê. Se a cena 1 for trocada (com outro número de quadros), basta rodar de novo:
#   npm run assets      (= este script + cutout_truck.py)
import glob
import json
import os
import shutil
import subprocess
import tempfile

import numpy as np
from PIL import Image

TARGET = np.array([0xEF, 0xED, 0xE8], np.float32)
OUT = "public/frames"
OUT_M = "public/frames-m"
GEN = "src/generated.json"
# As três cenas em 1080p, com caminhos explícitos (as versões 720p ficam só de reserva na pasta).
# As de 1080p têm 190 quadros (as de 720p, 192): os índices batem 1:1, faltam só os 2 últimos.
VIDEOS = {
    "cena1": "assets/video/cena1_guindaste_caminhao_1080p.mp4",
    "cena2": "assets/video/cena2_caminhao_oceano_navio_1080p.mp4",
    "cena3": "assets/video/cena3_navio_nuvens_1080p.mp4",
}
# Trechos da cena 2 (índices do vídeo, 0-based): a aproximação no estúdio e o oceano já limpo.
# Entre 41 e 99 a sequência original tem uma transição instável estúdio→oceano; ela não entra no site
# (conferido no 1080p: a diferença entre quadros vizinhos dispara de ~41 a ~85 e fica < 1 a partir do 100).
C2_PUSH = (1, 40)
C2_OCEAN = (100, None)  # até o fim
C3_CLOUDS_AT = 55  # quadro da cena 3 em que as nuvens tomam a tela


def count_frames(path: str) -> int:
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_frames",
         "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", path],
        capture_output=True, text=True, check=True)
    return int(r.stdout.strip().split(",")[0])


v = VIDEOS
n1, n2, n3 = (count_frames(v[k]) for k in ("cena1", "cena2", "cena3"))
ocean_to = n2 - 1 if C2_OCEAN[1] is None else C2_OCEAN[1]
print(f"cena1={n1} cena2={n2} cena3={n3} quadros")

tmp = tempfile.mkdtemp()
# Cena 1 num passe; cenas 2 e 3 (cortadas e emendadas) num segundo passe
os.makedirs(os.path.join(tmp, "a"))
os.makedirs(os.path.join(tmp, "b"))
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", v["cena1"], "-fps_mode", "passthrough",
                os.path.join(tmp, "a", "%04d.png")], check=True)
subprocess.run([
    "ffmpeg", "-v", "error", "-y", "-i", v["cena2"], "-i", v["cena3"],
    "-filter_complex",
    f"[0]select='between(n\\,{C2_PUSH[0]}\\,{C2_PUSH[1]})+between(n\\,{C2_OCEAN[0]}\\,{ocean_to})',setpts=N[b];"
    "[1]select='gte(n\\,1)',setpts=N[c];[b][c]concat=n=2:v=1:a=0",
    "-fps_mode", "passthrough", os.path.join(tmp, "b", "%04d.png"),
], check=True)

# Mapa 1-based da sequência final
studio_end = n1                                     # último quadro da cena 1 (caminhão carregado)
push_end = studio_end + (C2_PUSH[1] - C2_PUSH[0] + 1)
ocean_start = push_end + 1
c3_start = ocean_start + (ocean_to - C2_OCEAN[0] + 1)
clouds_start = c3_start + C3_CLOUDS_AT - 1
end = c3_start + (n3 - 1) - 1

_basis: dict = {}


def basis(H: int, W: int) -> np.ndarray:
    if (H, W) not in _basis:
        gy, gx = np.mgrid[0:H, 0:W].astype(np.float32)
        gx = gx / W - 0.5
        gy = gy / H - 0.5
        _basis[(H, W)] = np.stack([np.ones_like(gx), gx, gy, gx * gx, gy * gy, gx * gy,
                                   gx ** 3, gy ** 3, gx * gx * gy, gx * gy * gy, gx ** 4, gy ** 4], -1)
    return _basis[(H, W)]


def flatten(img: np.ndarray) -> np.ndarray:
    a = img.astype(np.float32)
    basis_full = basis(*a.shape[:2])
    lum = a @ np.array([0.299, 0.587, 0.114], np.float32)
    sat = a.max(-1) - a.min(-1)
    # fundo: claro, neutro e liso (sem borda de objeto por perto)
    gyy, gxx = np.gradient(lum)
    smooth = np.hypot(gxx, gyy) < 2.0
    bg = (lum > 165) & (sat < 22) & smooth
    step = 4 * max(1, round(a.shape[1] / 1280))
    m = bg[::step, ::step]
    B = basis_full[::step, ::step][m]
    out = np.empty_like(a)
    for c in range(3):
        y = a[::step, ::step, c][m]
        coef, *_ = np.linalg.lstsq(B, y, rcond=None)
        fit = basis_full @ coef
        gain = np.clip(TARGET[c] / np.maximum(fit, 1), 0.85, 1.4)
        out[..., c] = a[..., c] * gain
    return np.clip(out, 0, 255).astype(np.uint8)


for d in (OUT, OUT_M):
    os.makedirs(d, exist_ok=True)
    for f in glob.glob(os.path.join(d, "*.webp")):
        os.remove(f)
files = sorted(glob.glob(os.path.join(tmp, "a", "*.png"))) + sorted(glob.glob(os.path.join(tmp, "b", "*.png")))
assert len(files) == end, f"esperava {end} quadros, saiu {len(files)}"
for i, p in enumerate(files, 1):
    im = np.asarray(Image.open(p).convert("RGB"))
    if i <= push_end:
        im = flatten(im)
    if i == studio_end:
        # Base do recorte do caminhão: o próprio último quadro da cena 1 (sem perda),
        # para a camada DOM bater pixel a pixel com o canvas na troca.
        Image.fromarray(im).save("scripts/.truck_src.png")
    pic = Image.fromarray(im)
    assert pic.width == 1920, f"quadro {i} com {pic.width}px: esperava 1920"
    pic.save(os.path.join(OUT, f"{i:04d}.webp"), quality=82, method=4)
    if pic.width != 1280:
        pic = pic.resize((1280, round(1280 * pic.height / pic.width)), Image.LANCZOS)
    pic.save(os.path.join(OUT_M, f"{i:04d}.webp"), quality=74, method=4)
    if i % 100 == 0:
        print(i, "/", len(files))
shutil.rmtree(tmp, ignore_errors=True)

gen = json.load(open(GEN)) if os.path.exists(GEN) else {}
gen["frames"] = {
    "count": end, "studioEnd": studio_end, "pushEnd": push_end,
    "oceanStart": ocean_start, "cloudsStart": clouds_start, "end": end,
}
json.dump(gen, open(GEN, "w"), indent=2)
print("ok", gen["frames"])
