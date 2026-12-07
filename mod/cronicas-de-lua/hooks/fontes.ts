// As fontes embutidas nos desenhos (SVG) e a largura dos textos.
//
// Idiomas latinos: Silkscreen 12 px nas barras e títulos (caixa alta) e
// Pixelify Sans 10 px nos textos longos. Chinês, japonês e coreano (opção A,
// escolhida pelo usuário em 23/11/2026): a Fusion Pixel 12 px entra no lugar
// das duas, em três recortes por idioma (cena, balões, Livro; construir_mod.py),
// porque a cena mais pesada tem pouca folga. O CSS lista as famílias em
// sequência: a letra que falta num recorte cai no seguinte que estiver embutido.
import { FONTE, FONTE_LONGA, FONTES_CJK, LETRAS_PX } from './arte'
import { idioma } from './t'

/** Os recortes da Fusion Pixel do idioma atual, ou undefined fora do chinês, japonês e coreano. */
export const fusion = () => FONTES_CJK[idioma()]

/** Se o idioma atual escreve com letras CJK (largura e quebra de linha diferentes). */
export const ehCJK = () => fusion() !== undefined

/**
 * Desde o app desktop 18.x (02/12/2026), um Svg em modo imagem (sem isInteractive)
 * que embute fonte é recusado: o app mostra o `alt` no lugar do desenho (a faixa
 * inteira some). Enquanto as letras não viram desenho, nenhuma fonte é embutida e
 * o texto cai na fonte do sistema (as listas de famílias abaixo).
 */
const EMBUTIR_FONTES = false

const face = (familia: string, url: string, extra = '') =>
  EMBUTIR_FONTES ? `@font-face{font-family:'${familia}';src:url(${url}) format('woff2')${extra}}` : ''

/** A lista de famílias dos textos curtos (barras, títulos, nome do chefão). */
export const familiaCurta = () => (ehCJK() ? "'Fusion','Fusion Longa',ui-monospace,monospace" : "'Silkscreen',ui-monospace,monospace")

/**
 * Classes de texto da cena (.t curto com contorno, .l longo) com a fonte curta
 * embutida. `semCurta`: sem a Silkscreen (os balões só escrevem na Pixelify; a
 * árvore da faixa inteira tem teto no app e são 9 balões). No CJK a Fusion fica.
 */
export function cssTexto(semCurta = false): string {
  const f = fusion()
  return (
    // Silkscreen: grade de 8 px; 12 px = 1,5 px de tela por pixel da fonte. Fusion: 12 px = 1 para 1.
    (f === undefined ? (semCurta ? '' : face('Silkscreen', FONTE)) : face('Fusion', f.cena)) +
    `.t{font-family:${familiaCurta()};font-size:12px;fill:#fff6d8;stroke:#1d1433;stroke-width:2px;paint-order:stroke;text-rendering:optimizeSpeed}` +
    '.m{text-anchor:middle}.e{text-anchor:end}.n{fill:#e9d9ff}.b{font-size:12px}.b8{font-size:8px}' +
    // textos longos (balões, aviso de lua nova): Pixelify Sans, com minúsculas; ou a Fusion, sempre em 12 px
    (f === undefined
      ? ".l{font-family:'Pixelify Sans','Silkscreen',system-ui,sans-serif;font-weight:500;font-size:10px}"
      : ".l{font-family:'Fusion Longa','Fusion',sans-serif;font-weight:400;font-size:12px}")
  )
}

/** A fonte dos textos longos dos balões e da lua nova (só entra quando eles podem aparecer). */
export function cssFonteLonga(): string {
  const f = fusion()
  return f === undefined ? face('Pixelify Sans', FONTE_LONGA, ';font-weight:500') : face('Fusion Longa', f.baloes)
}

/** A fonte dos textos do Livro (títulos e textos longos). */
export function cssFonteLivro(): string {
  const f = fusion()
  return f === undefined ? cssFonteLonga() : face('Fusion Longa', f.livro)
}

/** Letra larga (CJK, kana, hangul, sinais de largura inteira): 12 px na Fusion. */
const larga = (c: number) => c >= 0x2e80 && !(c >= 0xff61 && c <= 0xffdc)

/** Sílaba ou letra do hangul (coreano). */
const hangul = (c: number) => (c >= 0xac00 && c <= 0xd7af) || (c >= 0x1100 && c <= 0x11ff) || (c >= 0x3130 && c <= 0x318f)

/** Largura de um texto pela regra de cada letra. */
function medir(s: string, latina: (ch: string) => number): number {
  let w = 0
  for (const ch of s) {
    w += larga(ch.codePointAt(0) ?? 0) ? 12 : latina(ch)
  }
  return Math.ceil(w)
}

/**
 * Largura de um texto curto a 12 px (barras, títulos): Silkscreen 9 px por letra
 * (0,75 em); Fusion 12 nas letras CJK, 8 nas maiúsculas latinas, 6 no resto (medido).
 */
export const larguraCurta = (s: string, pxLatina = 9) =>
  ehCJK() ? medir(s, ch => (ch >= 'A' && ch <= 'Z' ? 8 : 6)) : Math.ceil([...s].length * pxLatina)

/** Largura de um texto longo: Pixelify 10 px ~5,4 por letra (com folga); Fusion 12 px como acima. */
export const larguraLonga = (s: string, pxLatina = 5.4) =>
  ehCJK() ? medir(s, ch => (ch >= 'A' && ch <= 'Z' ? 8 : 6)) : Math.ceil([...s].length * pxLatina)

// ---------------------------------------------------------------- quebra de linha CJK

/** Pontuação que não pode começar linha (gruda na letra de antes). */
const FECHA = '、。，．！？：；）」』】〉》ー…・%!?,.:;)]'
/** Pontuação que não pode terminar linha (gruda na letra de depois). */
const ABRE = '（「『【〈《(['

/**
 * Os pedaços de um texto entre os quais a linha pode quebrar: palavras latinas
 * inteiras (com o espaço de antes no começo) e cada letra CJK sozinha, que em
 * chinês e japonês não tem espaço entre as palavras. A pontuação fica grudada.
 */
export function pedacos(s: string): string[] {
  const out: string[] = []
  let espaco = false
  for (const ch of s) {
    if (ch === ' ' || ch === '\n' || ch === '\t') {
      espaco = out.length > 0
      continue
    }
    const ult = out.length - 1
    const antes = ult >= 0 ? ([...out[ult] ?? ''].at(-1) ?? '') : ''
    const c = ch.codePointAt(0) ?? 0
    const a = antes.codePointAt(0) ?? 0
    // palavra: letras latinas seguidas, ou hangul seguido (o coreano quebra nos espaços, como o latim)
    const palavra = antes !== '' && ((!larga(c) && !larga(a)) || (hangul(c) && hangul(a)))
    if (ult >= 0 && !espaco && (FECHA.includes(ch) || ABRE.includes(antes) || palavra)) {
      out[ult] += ch
    } else {
      out.push((espaco ? ' ' : '') + ch)
    }
    espaco = false
  }
  return out
}

/** Quebra um texto em linhas de até `max` px, pela largura medida (chinês, japonês, coreano). */
export function quebrarPorLargura(s: string, max: number, medida: (s: string) => number = larguraLonga): string[] {
  const linhas: string[] = []
  let atual = ''
  for (const p of pedacos(s)) {
    if (atual === '') {
      atual = p.trimStart()
    } else if (medida(atual + p) <= max) {
      atual += p
    } else {
      linhas.push(atual)
      atual = p.trimStart()
    }
  }
  if (atual !== '') {
    linhas.push(atual)
  }
  return linhas
}

// ---------------------------------------------------------------- letras em pixel

/**
 * Letras desenhadas como formas (o app 18.x não aceita fonte embutida num Svg
 * sem isInteractive). O mapa LETRAS_PX (arte.ts, de letras_pixel.py) traz cada
 * letra de cada fonte e tamanho usados, rasterizada sem suavização: k = Silkscreen
 * (8, 12, 16, 24), p = Pixelify Sans 500 (10, 12, 14, 15), f12_<idioma> = Fusion
 * Pixel 12 (chinês, japonês e coreano, que usam sempre 12 px).
 *
 * Forma (provada no app em 07/12/2026, as duas aparecem): 'path' = um <path> só
 * por texto, já posicionado, com retângulos de 1 px unidos; o contorno escuro é
 * o stroke da classe .t com paint-order (pinta o contorno do texto inteiro e
 * depois o miolo, como o <text> fazia). 'use' = uma forma por letra nas defs e
 * um <use> por letra (menor quando as letras se repetem; precisa de defs).
 */
export type EstiloPx = {
  /** posição: x da âncora e y da linha de base, como no <text> */
  x: number
  y: number
  /** 'curta' (Silkscreen; barras, títulos) ou 'longa' (Pixelify; balões, Livro). Padrão: curta */
  familia?: 'curta' | 'longa'
  /** em px, como o font-size do <text>. Padrão: 12 (curta), 10 (longa); no CJK é sempre 12 */
  tamanho?: number
  ancora?: 'start' | 'middle' | 'end'
  /** classes CSS (padrão 't': miolo claro com contorno escuro); vale o .n, o fill no style... */
  classe?: string
  /** estilo extra, ex. 'fill:#ffe27a' */
  style?: string
  /** forma 'use': coletor das defs do Svg (sem ele, as defs vão junto do texto) */
  defs?: string[]
  forma?: 'path' | 'use'
}

type Letra = { av: number; r: readonly (readonly [number, number, number, number])[] }

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

function bitsDe(b64: string): number[] {
  const out: number[] = []
  let acc = 0
  let n = 0
  for (const c of b64) {
    acc = (acc << 6) | B64.indexOf(c)
    n += 6
    while (n >= 8) {
      n -= 8
      const byte = (acc >> n) & 0xff
      for (let k = 7; k >= 0; k--) out.push((byte >> k) & 1)
    }
  }
  return out
}

/** Corridas de pixels por linha, unidas na vertical quando iguais: [x, y, w, h]. */
function retangulos(bits: number[], w: number, h: number, x0: number, y0: number): [number, number, number, number][] {
  const out: [number, number, number, number][] = []
  let abertos = new Map<string, [number, number, number, number]>()
  for (let y = 0; y <= h; y++) {
    const agora = new Map<string, [number, number, number, number]>()
    let x = 0
    while (y < h && x < w) {
      if (bits[y * w + x] === 1) {
        let x1 = x
        while (x1 < w && bits[y * w + x1] === 1) x1++
        const k = `${x},${x1 - x}`
        const r = abertos.get(k)
        if (r !== undefined) {
          r[3]++
          abertos.delete(k)
          agora.set(k, r)
        } else {
          agora.set(k, [x0 + x, y0 + y, x1 - x, 1])
        }
        x = x1
      } else {
        x++
      }
    }
    for (const r of abertos.values()) out.push(r)
    abertos = agora
  }
  return out
}

const cacheLetras = new Map<string, Letra | null>()

function letra(estilo: string, ch: string): Letra | null {
  const chave = estilo + '\u0000' + ch
  const pronta = cacheLetras.get(chave)
  if (pronta !== undefined) return pronta
  const cod = LETRAS_PX[estilo]?.[ch]
  let l: Letra | null = null
  if (cod !== undefined) {
    const p = cod.split(',')
    const av = Number(p[0])
    if (p.length === 1) {
      l = { av, r: [] }
    } else {
      const [x0, y0, w, h] = p.slice(1, 5).map(Number) as [number, number, number, number]
      l = { av, r: retangulos(bitsDe(p[5] ?? ''), w, h, x0, y0) }
    }
  }
  cacheLetras.set(chave, l)
  return l
}

const TAMANHOS = { curta: [8, 12, 16, 24], longa: [10, 12, 14, 15] } as const

/** A chave do mapa para uma família e tamanho no idioma atual. */
export function estiloDoMapa(familia: 'curta' | 'longa' = 'curta', tamanho?: number): string {
  if (ehCJK()) return `f12_${idioma()}`
  const lista = TAMANHOS[familia]
  const alvo = tamanho ?? (familia === 'curta' ? 12 : 10)
  const t = lista.reduce((a, b) => (Math.abs(b - alvo) < Math.abs(a - alvo) ? b : a))
  return (familia === 'curta' ? 'k' : 'p') + t
}

/** A letra no estilo; se faltar, a de outro mapa de mesmo tamanho (CJK fora do idioma) ou um vão. */
function letraOuVao(estilo: string, ch: string, tam: number): Letra {
  const l = letra(estilo, ch)
  if (l !== null) return l
  for (const outro of ['f12_zh-CN', 'f12_ja', 'f12_ko']) {
    const o = letra(outro, ch)
    if (o !== null) return o
  }
  return { av: Math.round(tam / 2), r: [] }
}

/** Largura de um texto pelos avanços reais das letras desenhadas. */
export function larguraPx(s: string, familia: 'curta' | 'longa' = 'curta', tamanho?: number): number {
  const e = estiloDoMapa(familia, tamanho)
  let w = 0
  for (const ch of s) w += letraOuVao(e, ch, tamanho ?? 12).av
  return w
}

/** Medida para quebrarPorLargura (CJK e latim) pelas letras desenhadas. */
export const medidaPx = (familia: 'curta' | 'longa' = 'longa', tamanho?: number) => (s: string) => larguraPx(s, familia, tamanho)

/** dx dy com o menos servindo de separador (o espaço vira %20 no endereço do Svg). */
const par = (a: number, b: number) => `${a}${b < 0 ? '' : ' '}${b}`

/** O texto como formas em pixel (pedaço de SVG), no lugar de um <text>. */
export function textoEmPixels(s: string, estilo: EstiloPx): string {
  const familia = estilo.familia ?? 'curta'
  const e = estiloDoMapa(familia, estilo.tamanho)
  const tam = estilo.tamanho ?? 12
  const letras = [...s].map(ch => [ch, letraOuVao(e, ch, tam)] as const)
  const largura = letras.reduce((w, [, l]) => w + l.av, 0)
  const x = Math.round(estilo.x - (estilo.ancora === 'middle' ? largura / 2 : estilo.ancora === 'end' ? largura : 0))
  const y = Math.round(estilo.y)
  const attrs = ` class="${estilo.classe ?? 't'}"${estilo.style === undefined ? '' : ` style="${estilo.style}"`}`
  if (estilo.forma === 'use') {
    const defs: string[] = []
    let usos = ''
    let cx = 0
    for (const [ch, l] of letras) {
      if (l.r.length > 0) {
        const id = `L${e.replace(/[^a-zA-Z0-9]/g, '')}_${(ch.codePointAt(0) ?? 0).toString(36)}`
        let d = 'M0 0'
        let px = 0
        let py = 0
        for (const [rx, ry, rw, rh] of l.r) {
          d += `m${par(rx - px, ry - py)}h${rw}v${rh}h${-rw}z`
          px = rx
          py = ry
        }
        const def = `<path id="${id}" d="${d}"/>`
        const alvo = estilo.defs ?? defs
        if (!alvo.includes(def)) alvo.push(def)
        usos += `<use href="#${id}" x="${cx}"/>`
      }
      cx += l.av
    }
    const proprias = defs.length > 0 ? `<defs>${defs.join('')}</defs>` : ''
    return `${proprias}<g${attrs} transform="translate(${x} ${y})">${usos}</g>`
  }
  let d = `M${x} ${y}`
  let px = x
  let py = y
  let cx = x
  for (const [, l] of letras) {
    for (const [rx, ry, rw, rh] of l.r) {
      d += `m${par(cx + rx - px, y + ry - py)}h${rw}v${rh}h${-rw}z`
      px = cx + rx
      py = y + ry
    }
    cx += l.av
  }
  return d.length <= `M${x} ${y}`.length ? '' : `<path${attrs} d="${d}"/>`
}
