// v1 · 07/12/2026
// Nenhum texto cortado nos balões do hover: cada linha, medida pelas letras em
// pixel que o balão desenha, cabe por dentro dele (a borda e o respiro de 10 px),
// nos 8 idiomas, nas 3 larguras da faixa (as etapas do arranjo dos botões), nas
// escalas 1, 2 e 3, e com a lua nova e a mochila cheia (os textos mudam).
// Nas barras, o nome desenhado e o maior valor cabem juntos na largura da barra.
import { expect, test } from 'claude-code/testing'
import { medidaBalaoSolto, montar } from '../hooks/cena'
import { usarIdioma } from '../hooks/t'
import { larguraPx } from './medida_px'

const T = 1_800_000_000_000
const IDIOMAS = ['pt-BR', 'en', 'es', 'fr', 'de', 'zh-CN', 'ja', 'ko']
const PAD = 10 // respiro de cada lado do balão solto (BT.pad em cena.ts)
const LETRA = 14 // letra dos balões soltos (a Fusion fica em 12 no CJK: larguraPx já escolhe)

const hud = (extra: { luzAt?: number; mochila?: number }) => ({
  luz: { at: extra.luzAt ?? T - 19 * 60000, ttlMs: 3600000 },
  mana: { cinco: 28, sete: 41 },
  mochila: extra.mochila ?? 35,
  jogo: { xp: 137, paginas: 2, lutas: 5 },
})

const ESTADOS = [
  { nome: 'comum', hud: hud({}) },
  { nome: 'lua nova', hud: hud({ luzAt: T - 2 * 3600000 }) },
  { nome: 'mochila cheia', hud: hud({ mochila: 93 }) },
]

for (const cod of IDIOMAS) {
  test(`balões do hover sem texto cortado (${cod})`, () => {
    usarIdioma(cod)
    const cortes: string[] = []
    for (const W of [508, 760, 958]) {
      for (const e of ESTADOS) {
        const vista = { agora: T, W, escala: 1, modo: 'compacto', caminho: { andando: false, desde: T, dist0: 500 }, hud: e.hud, botoes: true } as Parameters<typeof montar>[0]
        const { alvos } = montar(vista)
        expect(alvos.length).toBeGreaterThan(5)
        for (const a of alvos) {
          for (const escala of [1, 2, 3]) {
            const m = medidaBalaoSolto(a.titulo, a.explica, escala, W)
            for (const linha of [a.titulo, ...m.linhas]) {
              const real = larguraPx(linha, 'longa', LETRA)
              if (real > m.w - 2 * PAD) {
                cortes.push(`${e.nome} W${W} x${escala} ${a.id}: "${linha}" ${real} px > ${m.w - 2 * PAD} px`)
              }
            }
          }
        }
      }
    }
    expect(cortes.slice(0, 5)).toEqual([])
  })
}

/** De onde a onde vai, em x, um texto desenhado (path com M x y e retângulos relativos, ou grupo de use). */
function extensao(el: string): [number, number] | undefined {
  const g = /transform="translate\((-?\d+) -?\d+\)"/.exec(el)
  if (g !== null && el.includes('<use')) {
    // forma use (contagem do luar): começa na posição do grupo
    return [Number(g[1]), Number(g[1])]
  }
  const d = /d="M(-?\d+) -?\d+([^"]*)"/.exec(el)
  if (d === null) return undefined
  let x = Number(d[1])
  let min = Infinity
  let max = -Infinity
  for (const m of (d[2] ?? '').matchAll(/m(-?\d+) ?(-?\d+)h(\d+)/g)) {
    x += Number(m[1])
    min = Math.min(min, x)
    max = Math.max(max, x + Number(m[3]))
  }
  return min === Infinity ? undefined : [min, max]
}

test('barras: o nome (à esquerda) não encosta no valor (à direita), nos 8 idiomas, 3 larguras e 3 estados', () => {
  const cortes: string[] = []
  let medidas = 0
  for (const cod of IDIOMAS) {
    usarIdioma(cod)
    for (const W of [508, 760, 958]) {
      for (const e of ESTADOS) {
        const vista = { agora: T, W, escala: 1, modo: 'compacto', caminho: { andando: false, desde: T, dist0: 500 }, hud: e.hud, botoes: true } as Parameters<typeof montar>[0]
        const { svg } = montar(vista)
        for (let i = 0; i < 4; i++) {
          const ini = svg.indexOf(`class="br br${i}"`)
          if (ini < 0) continue
          const trecho = svg.slice(ini, svg.indexOf('<g transform="translate(0,10)">', ini))
          // cada texto desenhado: um path (forma comum) ou um grupo de use (contagem do luar)
          const els = [...trecho.matchAll(/<path class="t[^"]*"[^>]*\/>|<g class="t[^"]*"[^>]*transform="translate\(-?\d+ -?\d+\)">(?:<use[^>]*\/>)+<\/g>/g)].map(m => m[0])
          const ext = els.map(extensao).filter((x): x is [number, number] => x !== undefined)
          if (ext.length < 2) {
            cortes.push(`${cod} W${W} ${e.nome} barra ${i}: ${ext.length} texto(s) em formas`)
            continue
          }
          const [nome, ...valores] = ext
          for (const v of valores) {
            medidas++
            if (nome !== undefined && nome[1] + 2 > v[0]) cortes.push(`${cod} W${W} ${e.nome} barra ${i}: nome até ${nome[1]}, valor desde ${v[0]}`)
          }
        }
      }
    }
  }
  expect(cortes.slice(0, 5)).toEqual([])
  expect(medidas).toBeGreaterThan(8 * 3 * 3 * 3)
})
