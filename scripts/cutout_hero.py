# Recorta a parte de cima do guindaste do quadro 1 (lança, garra/spreader e o contêiner suspenso)
# para uma camada DOM POR CIMA do título do hero: a palavra parece estar atrás do guindaste.
# Roda depois do build_frames.py (npm run assets). Grava a posição em src/generated.json.
#
# Recorta direto dos quadros publicados (public/frames/0001.webp e public/frames-m/0001.webp): a
# camada usa exatamente os pixels que o canvas mostra, nas duas resoluções que o desktop desenha
# (a de 1280 px entra primeiro e a de 1920 depois). O celular não usa o recorte (lá o título e o
# guindaste não se cruzam).
#
# Fundo do estúdio: "achatado" para #EFEDE8, mas ainda com resíduo de vinheta (até ~11 níveis).
# Chroma key com limiar fixo deixaria halo claro, então o recorte é um matting com fundo conhecido:
#   1. fundo local B: o quadro com o objeto apagado (inpaint) e borrado;
#   2. núcleo: pixels claramente diferentes do fundo (cinza da lança, garra, quinas do contêiner).
#      O miolo branco do contêiner é quase da cor do fundo e o contorno dele não fecha; como o
#      contêiner é uma caixa (silhueta convexa), cada linha da faixa dele é preenchida entre o
#      primeiro e o último pixel de núcleo. Os vãos entre as peças da garra continuam vazados;
#   3. borda (faixa de 2 px fora do núcleo): cor do objeto F = a do pixel de núcleo mais próximo;
#      alfa = projeção (I − B)·(F − B) / |F − B|², e a cor gravada é F: sem fundo misturado na
#      borda, logo sem halo.
import json

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

GEN = "src/generated.json"
BG = np.array([0xEF, 0xED, 0xE8], np.float32)
# Região de interesse em unidades lógicas (quadro 1280 × 720): do contêiner suspenso para cima,
# à direita da cabine. Abaixo disso nada chega perto do título.
ROI = (430, 0, 1060, 372)  # x0, y0, x1, y1
# Faixa do contêiner suspenso (da quina de cima da porta até o fundo), em unidades lógicas
BOX = (545, 193, 955, 337)
RIGHT_FROM = 232  # abaixo da ponta do spreader (y lógico): o limite direito vira a quina vertical
CORE_DIST = 34  # distância de cor ao fundo local que já é objeto com certeza
RING_CONTRAST = 40  # contraste objeto × fundo a partir do qual o anel do núcleo vira borda suave


def cut(src: str, out: str):
    im = Image.open(src).convert("RGB")
    I = np.asarray(im).astype(np.float32)
    H, W, _ = I.shape
    k = W / 1280
    x0, y0, x1, y1 = (round(v * k) for v in ROI)
    roi = np.zeros((H, W), bool)
    roi[y0:y1, x0:x1] = True

    # 1) fundo local: apaga tudo que não parece fundo e reconstrói por inpaint + blur
    d0 = np.abs(I - BG).max(-1)
    rough = cv2.dilate((d0 > 14).astype(np.uint8), np.ones((9, 9), np.uint8))
    B = cv2.inpaint(I.astype(np.uint8), rough, 7, cv2.INPAINT_TELEA).astype(np.float32)
    B = cv2.GaussianBlur(B, (0, 0), 6 * k)

    dist = np.linalg.norm(I - B, axis=-1)
    core = (dist > CORE_DIST) & roi
    core = ndi.binary_opening(core, iterations=1)
    # miolo do contêiner: cada linha da faixa, do primeiro ao último pixel de núcleo. A quina da
    # direita é clara (não entra no núcleo) e vertical: abaixo da ponta do spreader, o limite
    # direito é o fim do fundo escuro do contêiner, medido nas últimas linhas da faixa.
    bx0, by0, bx1, by1 = (round(v * k) for v in BOX)
    bottom = np.flatnonzero(core[by1 - round(14 * k) : by1, bx0:bx1].any(0))
    xr = bx0 + bottom[-1]
    y_right = round(RIGHT_FROM * k)
    for y in range(by0, by1):
        xs = np.flatnonzero(core[y, bx0:bx1])
        if xs.size >= 2:
            right = xr if y >= y_right else bx0 + xs[-1]
            core[y, bx0 + xs[0] : right + 1] = True
    # só a peça grande conectada (lança + garra + contêiner); descarta respingos
    lab, n = ndi.label(core)
    if n > 1:
        sizes = ndi.sum(np.ones_like(lab), lab, index=np.arange(1, n + 1))
        core = lab == 1 + int(np.argmax(sizes))

    # 3) borda: a faixa de 2 px fora do núcleo E o anel mais externo do próprio núcleo (o limiar
    #    deixa entrar no núcleo pixels que já são meio fundo; com alfa 1 e a cor misturada eles
    #    formariam um fio claro). Cor do objeto F = a do pixel interior mais próximo; alfa por
    #    projeção. No anel do núcleo, só onde o objeto contrasta com o fundo (lança, garra): nas
    #    bordas do contêiner branco F ≈ B e a projeção seria instável.
    inner = ndi.binary_erosion(core, iterations=max(1, round(k)))
    band = ndi.binary_dilation(core, iterations=max(2, round(2 * k))) & ~inner & roi
    _, (iy, ix) = ndi.distance_transform_edt(~inner, return_indices=True)
    F = I[iy, ix]
    FB = F - B
    a = np.clip(((I - B) * FB).sum(-1) / np.maximum((FB * FB).sum(-1), 1), 0, 1)
    contrast = np.linalg.norm(FB, axis=-1)
    soft = band & (~core | (contrast >= RING_CONTRAST))
    alpha = np.where(soft, a, np.where(core, 1.0, 0.0))
    color = np.where(soft[..., None], F, I)

    rgba = np.dstack([color, alpha * 255]).clip(0, 255).astype(np.uint8)
    pic = Image.fromarray(rgba, "RGBA")
    # origem alinhada a 8 px da fonte: o Chrome reduz imagens com mipmaps (blocos de 2×2, 4×4…);
    # com a mesma grade do quadro inteiro, o recorte reduzido sai idêntico ao canvas
    ax0, ay0, ax1, ay1 = pic.getchannel("A").getbbox()
    bbox = (ax0 // 8 * 8, ay0 // 8 * 8, -(-ax1 // 8) * 8, -(-ay1 // 8) * 8)
    pic = pic.crop(bbox)
    # Os pixels opacos precisam ser os mesmos do quadro: duas compressões com perdas diferentes dos
    # mesmos pixels erram de forma diferente nas bordas (até ~60 níveis nas nervuras). WebP sem
    # perdas (exato) e AVIF em qualidade 100 (no máximo ~5 níveis; o Pillow não grava AVIF sem
    # perdas de verdade).
    pic.save(out + ".webp", lossless=True, quality=100, method=6, exact=True)
    pic.save(out + ".avif", quality=100, speed=4)
    bx0, by0, bx1, by1 = bbox
    # ponta da lança: o pixel opaco mais alto (o título é ancorado nele, ver scenes/hero.ts)
    ys, xs = np.nonzero(np.asarray(pic.getchannel("A")) > 128)
    top = ys.min()
    tip = {"x": round((bx0 + xs[ys == top].mean()) / k, 2), "y": round((by0 + top) / k, 2)}
    sizes = {e: round(__import__("os").path.getsize(out + e) / 1024) for e in (".webp", ".avif")}
    print(f"{out}: {pic.width}x{pic.height}  webp {sizes['.webp']} KB  avif {sizes['.avif']} KB")
    return {"x": round(bx0 / k, 3), "y": round(by0 / k, 3), "w": round((bx1 - bx0) / k, 3), "h": round((by1 - by0) / k, 3), "tip": tip}


hd = cut("public/frames/0001.webp", "public/img/hero-guindaste")
md = cut("public/frames-m/0001.webp", "public/img/hero-guindaste-1280")
gen = json.load(open(GEN))
gen["heroCrane"] = {"1920": hd, "1280": md}
json.dump(gen, open(GEN, "w"), indent=2)
print("ok", gen["heroCrane"])
