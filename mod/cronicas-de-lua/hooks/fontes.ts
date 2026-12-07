// As letras dos desenhos (SVG) e a largura dos textos.
//
// Desde o app desktop 18.x (02/12/2026) um Svg em modo imagem não pode embutir
// fonte: as letras são desenhadas como formas (mapa LETRAS_PX do arte.ts, de
// letras_pixel.py; textoEmPixels abaixo). Idiomas latinos: Silkscreen em tudo
// (barras, títulos, balões, Livro; a Pixelify saiu em 07/12/2026). Chinês,
// japonês e coreano: a Fusion Pixel 12 px (opção A, 23/11/2026).
import { LETRAS_PX } from './arte'
import { idioma } from './t'

/** Se o idioma atual escreve com letras CJK (Fusion; largura e quebra de linha diferentes). */
export const ehCJK = () => LETRAS_PX[`f12_${idioma()}`] !== undefined

/**
 * O estilo das letras desenhadas: .t = miolo claro com contorno escuro (o stroke
 * pinta o contorno do texto inteiro e depois o miolo, com paint-order); .n = miolo
 * lilás dos textos longos.
 */
export function cssTexto(): string {
  return '.t{fill:#fff6d8;stroke:#1d1433;stroke-width:2px;paint-order:stroke}.n{fill:#e9d9ff}'
}

/** Letra larga (CJK, kana, hangul, sinais de largura inteira): 12 px na Fusion. */
const larga = (c: number) => c >= 0x2e80 && !(c >= 0xff61 && c <= 0xffdc)

/** Sílaba ou letra do hangul (coreano). */
const hangul = (c: number) => (c >= 0xac00 && c <= 0xd7af) || (c >= 0x1100 && c <= 0x11ff) || (c >= 0x3130 && c <= 0x318f)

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
export function quebrarPorLargura(s: string, max: number, medida: (s: string) => number = medidaPx('longa')): string[] {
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
 * (8, 12, 16, 24), f12_<idioma> = Fusion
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
  /** 'curta' (barras, títulos) ou 'longa' (balões, Livro; tamanhos em LONGA_EM_SILKSCREEN). Padrão: curta */
  familia?: 'curta' | 'longa'
  /** em px, como o font-size do <text>. Padrão: 12 (curta), 10 (longa, desenhada em Silkscreen 8); no CJK é sempre 12 */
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

const TAMANHOS = { curta: [8, 12, 16, 24] } as const

/** A chave do mapa para uma família e tamanho no idioma atual. */
export function estiloDoMapa(familia: 'curta' | 'longa' = 'curta', tamanho?: number): string {
  if (ehCJK()) return `f12_${idioma()}`
  const alvo = tamanho ?? (familia === 'curta' ? 12 : 10)
  if (familia === 'longa') return LONGA_EM_SILKSCREEN(alvo)
  const lista = TAMANHOS.curta
  const t = lista.reduce((a, b) => (Math.abs(b - alvo) < Math.abs(a - alvo) ? b : a))
  return `k${t}`
}

/**
 * Textos longos nos idiomas latinos (escolha do usuário, 07/12/2026): a Pixelify
 * não tem grade de pixel exata e, virando pixel, entortava letras e números (o 5
 * parecia S). Passam para a Silkscreen, a mesma das barras: Livro e balões da
 * cena (10 px) em 8; balões do hover (14) e 2ª linha da lua nova (12) em 12; a
 * frase grande da lua nova (15) em 16.
 */
const LONGA_EM_SILKSCREEN = (t: number) => (t <= 10 ? 'k8' : t >= 15 ? 'k16' : 'k12')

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

/**
 * Os textos desenhados enquanto a coleta está aberta (`coletarTextos`): vão para o
 * texto alternativo da cena, já que as letras agora são formas.
 */
let coleta: string[] | null = null

/** Roda `f` e devolve também os textos que ele desenhou (sem repetir, na ordem). */
export function coletarTextos<T>(f: () => T): { valor: T; textos: string[] } {
  const antes = coleta
  coleta = []
  try {
    const valor = f()
    return { valor, textos: [...new Set(coleta)] }
  } finally {
    coleta = antes
  }
}

/** Por estilo e texto: a largura e o desenho relativos a (0, 0); o mesmo texto volta a cada quadro. */
type Desenho = { largura: number; d: string; defs: string[]; usos: string }
const DESENHOS = new Map<string, Desenho>()

function desenhoDe(s: string, familia: 'curta' | 'longa', tamanho: number | undefined): Desenho {
  const chave = `${familia}|${tamanho ?? ''}|${s}`
  const pronto = DESENHOS.get(chave)
  if (pronto !== undefined) return pronto
  const e = estiloDoMapa(familia, tamanho)
  const tam = tamanho ?? 12
  const letras = [...s].map(ch => [ch, letraOuVao(e, ch, tam)] as const)
  // path: depois do M x y, tudo relativo (vale para qualquer posição)
  let d = ''
  let px = 0
  let py = 0
  let cx = 0
  // use: uma forma por letra nos defs, cada uso deslocado
  const defs: string[] = []
  let usos = ''
  for (const [ch, l] of letras) {
    if (l.r.length > 0) {
      const id = `L${e.replace(/[^a-zA-Z0-9]/g, '')}_${(ch.codePointAt(0) ?? 0).toString(36)}`
      let dl = 'M0 0'
      let lx = 0
      let ly = 0
      for (const [rx, ry, rw, rh] of l.r) {
        d += `m${par(cx + rx - px, ry - py)}h${rw}v${rh}h${-rw}z`
        px = cx + rx
        py = ry
        dl += `m${par(rx - lx, ry - ly)}h${rw}v${rh}h${-rw}z`
        lx = rx
        ly = ry
      }
      const def = `<path id="${id}" d="${dl}"/>`
      if (!defs.includes(def)) defs.push(def)
      usos += `<use href="#${id}" x="${cx}"/>`
    }
    cx += l.av
  }
  const novo = { largura: cx, d, defs, usos }
  if (DESENHOS.size > 2000) DESENHOS.clear()
  DESENHOS.set(chave, novo)
  return novo
}

/** O texto como formas em pixel (pedaço de SVG), no lugar de um <text>. */
export function textoEmPixels(s: string, estilo: EstiloPx): string {
  coleta?.push(s)
  const ds = desenhoDe(s, estilo.familia ?? 'curta', estilo.tamanho)
  const x = Math.round(estilo.x - (estilo.ancora === 'middle' ? ds.largura / 2 : estilo.ancora === 'end' ? ds.largura : 0))
  const y = Math.round(estilo.y)
  const attrs = ` class="${estilo.classe ?? 't'}"${estilo.style === undefined ? '' : ` style="${estilo.style}"`}`
  if (estilo.forma === 'use') {
    const defs: string[] = []
    const alvo = estilo.defs ?? defs
    for (const def of ds.defs) if (!alvo.includes(def)) alvo.push(def)
    const proprias = defs.length > 0 ? `<defs>${defs.join('')}</defs>` : ''
    return `${proprias}<g${attrs} transform="translate(${x} ${y})">${ds.usos}</g>`
  }
  return ds.d === '' ? '' : `<path${attrs} d="M${x} ${y}${ds.d}"/>`
}
