"""Letras do jogo como pixels (v1, 07/12/2026).

Desde o app desktop 18.x, um Svg sem isInteractive não pode embutir fonte. As
letras viram desenho: cada caractere de cada fonte e tamanho usados é
rasterizado sem suavização (limiar de 50%, na grade da fonte) e guardado como
bits. O mod (hooks/fontes.ts, textoEmPixels) monta os retângulos na hora.

Formato de uma letra no arte.ts: "avanço,x0,y0,largura,altura,bits" — x0 e y0
relativos à linha de base (y0 negativo = acima dela), bits em base64, linha a
linha, 1 = pixel aceso. Espaço e letra vazia: só "avanço".

Uso:
  python letras_pixel.py --prova   imagem de prova em previa_faixa/letras/
  python letras_pixel.py --sonda   pedaços de SVG para a prova no app (use x path)
"""
from __future__ import annotations

import base64
import io
import json
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

RAIZ = Path(__file__).resolve().parent
A = RAIZ / "assets"
MOD = RAIZ / "mod" / "cronicas-de-lua"

# fonte de cada estilo: Silkscreen (k), Pixelify Sans 500 (p), Fusion Pixel 12 (f, por idioma)
SILK = A / "fontes" / "silkscreen" / "Silkscreen-Regular.ttf"
PIXELIFY = A / "fontes" / "PixelifySans[wght].ttf"
FUSION = {"zh-CN": "zh_hans", "ja": "ja", "ko": "ko"}
# tamanhos em uso (cena.ts e livro.ts): Silkscreen 8/12/16/24; Pixelify 10 (cena, Livro),
# 12 (2ª linha da lua nova), 14 (balões), 15 (frase da lua nova); Fusion sempre 12
# Desde 07/12/2026 os textos longos também usam a Silkscreen (a Pixelify, sem grade exata,
# entortava letras e números ao virar pixel): os estilos p* saíram do mapa.
ESTILOS_LATINOS = {"k8": (SILK, 8), "k12": (SILK, 12), "k16": (SILK, 16), "k24": (SILK, 24)}

# o que o código monta além dos textos dos idiomas ("V 1.1.7", "x/10", números de dano, "+XP")
EXTRAS = "".join(chr(c) for c in range(0x20, 0x7F)) + "·–—…°×"


def _fonte_ttf(caminho: Path, tamanho: int) -> ImageFont.FreeTypeFont:
    from fontTools.ttLib import TTFont

    f = TTFont(caminho)
    if caminho == PIXELIFY:
        from fontTools.varLib import instancer
        f = instancer.instantiateVariableFont(f, {"wght": 500})
    f.flavor = None
    b = io.BytesIO()
    f.save(b)
    b.seek(0)
    return ImageFont.truetype(b, tamanho)


def _fusion(idioma: str) -> Path:
    return A / "fontes" / "fusion-pixel" / f"fusion-pixel-12px-proportional-{FUSION[idioma]}.otf.woff2"



def rasterizar(fonte: ImageFont.FreeTypeFont, ch: str) -> tuple[int, int, int, list[list[int]]]:
    """(avanço, x0, y0, linhas de bits) de uma letra, sem suavizar, pela linha de base."""
    avanco = round(fonte.getlength(ch))
    tam = fonte.size * 3
    im = Image.new("L", (tam * 2, tam * 2), 0)
    d = ImageDraw.Draw(im)
    ox, oy = tam // 2, tam
    d.text((ox, oy), ch, font=fonte, fill=255, anchor="ls")
    caixa = im.point(lambda v: 255 if v >= 128 else 0).getbbox()
    if caixa is None:
        return avanco, 0, 0, []
    x0, y0, x1, y1 = caixa
    px = im.load()
    linhas = [[1 if px[x, y] >= 128 else 0 for x in range(x0, x1)] for y in range(y0, y1)]
    return avanco, x0 - ox, y0 - oy, linhas


def codificar(avanco: int, x0: int, y0: int, linhas: list[list[int]]) -> str:
    if not linhas:
        return str(avanco)
    w, h = len(linhas[0]), len(linhas)
    bits = [b for l in linhas for b in l]
    bits += [0] * (-len(bits) % 8)
    by = bytes(int("".join(map(str, bits[i:i + 8])), 2) for i in range(0, len(bits), 8))
    return f"{avanco},{x0},{y0},{w},{h},{base64.b64encode(by).decode().rstrip('=')}"


# ---------------------------------------------------------------- quais letras

def _achatar(obj, prefixo=""):
    for k, v in obj.items():
        if k.startswith("_"):
            continue
        if isinstance(v, dict):
            yield from _achatar(v, f"{prefixo}{k}.")
        else:
            yield f"{prefixo}{k}", v


def textos(idioma: str) -> dict[str, str]:
    return dict(_achatar(json.loads((MOD / "idiomas" / f"{idioma}.json").read_text(encoding="utf-8"))))


def letras_do(idioma: str) -> set[str]:
    s = "".join(re.sub(r"\{[a-z_]+\}", "", v) for v in textos(idioma).values())
    return set(s) - {"\n", "\t"}


def idiomas() -> list[str]:
    return sorted(p.stem for p in (MOD / "idiomas").glob("*.json"))


# ---------------------------------------------------------------- mapa para o arte.ts

def mapa() -> dict[str, dict[str, str]]:
    """{estilo: {letra: código}}: k*/p* com as letras latinas de todos os idiomas; f12_<idioma> no CJK."""
    latinas = set(EXTRAS)
    for i in idiomas():
        if i not in FUSION:
            latinas |= letras_do(i)
    # nomes de chefões e de erros com acento aparecem em qualquer idioma
    latinas |= set("áàâãéêíóôõúüçÁÀÂÃÉÊÍÓÔÕÚÇ")
    out: dict[str, dict[str, str]] = {}
    for estilo, (arq, tam) in ESTILOS_LATINOS.items():
        f = _fonte_ttf(arq, tam)
        out[estilo] = {ch: codificar(*rasterizar(f, ch)) for ch in sorted(latinas)}
    for idioma in FUSION:
        if not (MOD / "idiomas" / f"{idioma}.json").exists():
            continue
        f = _fonte_ttf(_fusion(idioma), 12)
        letras = sorted(letras_do(idioma) | set(EXTRAS) | latinas)
        out[f"f12_{idioma}"] = {ch: codificar(*rasterizar(f, ch)) for ch in letras}
    return out


# ---------------------------------------------------------------- prova e sonda

def _retangulos(linhas: list[list[int]]) -> list[tuple[int, int, int, int]]:
    """Corridas por linha, unidas na vertical quando iguais (x, y, w, h)."""
    abertos: dict[tuple[int, int], list[int]] = {}
    out = []
    for y, l in enumerate(linhas + [[]]):
        corr = set()
        x = 0
        while x < len(l):
            if l[x]:
                x1 = x
                while x1 < len(l) and l[x1]:
                    x1 += 1
                corr.add((x, x1 - x))
                x = x1
            else:
                x += 1
        for k in list(abertos):
            if k in corr:
                abertos[k][3] += 1
            else:
                out.append(tuple(abertos.pop(k)))
        for k in corr - set(abertos):
            abertos[k] = [k[0], y, k[1], 1]
    return out


def caminho(linhas, x0, y0) -> str:
    return "".join(f"M{x0 + x} {y0 + y}h{w}v{h}h{-w}z" for x, y, w, h in _retangulos(linhas))


def sonda():
    f = _fonte_ttf(SILK, 12)
    estilo = 'fill="#fff6d8" stroke="#1d1433" stroke-width="2" paint-order="stroke" stroke-linejoin="miter"'
    # A: uma letra por <path id> nas defs + <use>
    defs, usos, x = {}, [], 0
    for ch in "USE A":
        av, x0, y0, l = rasterizar(f, ch)
        if l:
            defs[ch] = f'<path id="sA{ord(ch)}" d="{caminho(l, x0, y0)}"/>'
            usos.append(f'<use href="#sA{ord(ch)}" x="{x}"/>')
        x += av
    a = f'<defs>{"".join(defs.values())}</defs><g transform="translate(150 40)" {estilo}><rect x="-4" y="-14" width="{x + 8}" height="18" fill="#2a2050" stroke="none"/>{"".join(usos)}</g>'
    # B: um <path> só com o texto inteiro já posicionado
    d, x = "", 0
    for ch in "PATH B":
        av, x0, y0, l = rasterizar(f, ch)
        if l:
            d += caminho(l, x0 + x, y0)
        x += av
    b = f'<g transform="translate(150 62)"><rect x="-4" y="-14" width="{x + 8}" height="18" fill="#2a2050"/><path {estilo} d="{d}"/></g>'
    print(json.dumps(a + b))


def prova():
    """Frase mais longa de cada idioma: fonte de verdade (em cima) x formas (embaixo), 3x."""
    destino = RAIZ / "previa_faixa" / "letras"
    destino.mkdir(parents=True, exist_ok=True)
    m = mapa()
    blocos = []
    for i in idiomas():
        t = textos(i)
        cjk = i in FUSION
        curtos = [v for k, v in t.items() if re.match(r"^barras\.[a-z]+\.(nome|curto)$|^chefoes\.", k)]
        longos = [v for k, v in t.items() if k.startswith("barras.") or k.startswith("botoes.")]
        # a mais longa pela largura de verdade (no CJK, a letra larga conta o dobro)
        larg = lambda v: sum(2 if ord(c) >= 0x2E80 else 1 for c in v)
        curta = max(curtos, key=larg).upper() if not cjk else max(curtos, key=larg)
        longa = max((re.sub(r"\{[a-z_]+\}", "0", v) for v in longos), key=len).split("\n")[0][:70]
        pares = ([("k12", curta), ("k8", "V 1.1.7 · 3/10"), ("k12", longa)] if not cjk
                 else [(f"f12_{i}", curta), (f"f12_{i}", "V 1.1.7 · 3/10"), (f"f12_{i}", longa)])
        for estilo, s in pares:
            arq, tam = (ESTILOS_LATINOS[estilo] if not estilo.startswith("f12") else (_fusion(i), 12))
            fonte = _fonte_ttf(arq, tam)
            w = round(fonte.getlength(s)) + 8
            real = Image.new("RGB", (w, tam * 2), "#2a2050")
            ImageDraw.Draw(real).text((4, tam * 1.5), s, font=fonte, fill="#fff6d8", anchor="ls")
            formas = Image.new("RGB", (w, tam * 2), "#2a2050")
            px = formas.load()
            x = 4
            for ch in s:
                cod = m[estilo].get(ch)
                if cod is None:
                    cod = codificar(*rasterizar(fonte, ch))
                av, x0, y0, l = _decodificar(cod)
                for yy, linha in enumerate(l):
                    for xx, b in enumerate(linha):
                        X, Y = x + x0 + xx, int(tam * 1.5) + y0 + yy
                        if b and 0 <= X < w and 0 <= Y < tam * 2:
                            px[X, Y] = (255, 246, 216)
                x += av
            blocos.append((f"{i} {estilo}", real, formas))
    esc = 3
    larg = max(max(r.width, f.width) for _, r, f in blocos) * esc + 120 * 1
    alt = sum((r.height + f.height) * esc + 10 for _, r, f in blocos)
    tela = Image.new("RGB", (larg, alt), "#120c24")
    d = ImageDraw.Draw(tela)
    y = 0
    for nome, r, f in blocos:
        d.text((4, y + 4), nome, fill="#9be7ff")
        d.text((4, y + r.height * esc + 4), "formas", fill="#f2c14e")
        tela.paste(r.resize((r.width * esc, r.height * esc), Image.NEAREST), (110, y))
        tela.paste(f.resize((f.width * esc, f.height * esc), Image.NEAREST), (110, y + r.height * esc))
        y += (r.height + f.height) * esc + 10
    saida = destino / "prova_letras.png"
    tela.save(saida)
    print(saida)


def _decodificar(cod: str):
    p = cod.split(",")
    av = int(p[0])
    if len(p) == 1:
        return av, 0, 0, []
    x0, y0, w, h = map(int, p[1:5])
    by = base64.b64decode(p[5] + "=" * (-len(p[5]) % 4))
    bits = [(byte >> (7 - k)) & 1 for byte in by for k in range(8)]
    return av, x0, y0, [bits[r * w:(r + 1) * w] for r in range(h)]


if __name__ == "__main__":
    if "--sonda" in sys.argv:
        sonda()
    elif "--prova" in sys.argv:
        prova()
    else:
        m = mapa()
        for k, v in m.items():
            print(k, len(v), "letras", sum(len(c) for c in v.values()) // 1000, "mil caracteres")
