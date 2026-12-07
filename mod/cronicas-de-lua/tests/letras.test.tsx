// v1, 07/12/2026: letras em pixel (textoEmPixels) e o tamanho da faixa com elas.
import { expect, mock, test } from 'claude-code/testing'
import { larguraPx, quebrarPorLargura, medidaPx, textoEmPixels, estiloDoMapa } from '../hooks/fontes'
import { usarIdioma } from '../hooks/t'

const T0 = 1_800_000_000_000
const TETO_ARVORE = 240_000
const TETO_SVG = 124_000
const IDIOMAS = ['en', 'pt-BR', 'es', 'fr', 'de', 'zh-CN', 'ja', 'ko']

test('textoEmPixels: um path só, sem <text>, posicionado pela âncora', () => {
  usarIdioma('pt-BR')
  const s = textoEmPixels('LUZ 41 MIN', { x: 10, y: 20 })
  expect(s.startsWith('<path class="t" d="M10 20')).toBe(true)
  expect(s.includes('<text')).toBe(false)
  const w = larguraPx('LUZ 41 MIN')
  expect(w).toBeGreaterThan(60)
  expect(textoEmPixels('LUZ 41 MIN', { x: 100, y: 20, ancora: 'end' }).startsWith(`<path class="t" d="M${100 - w} 20`)).toBe(true)
  expect(textoEmPixels('   ', { x: 0, y: 0 })).toBe('')
  // forma 'use': uma forma por letra nas defs (sem repetir) e um <use> por letra
  const defs: string[] = []
  const u = textoEmPixels('AAB', { x: 0, y: 9, forma: 'use', defs })
  expect(defs.length).toBe(2)
  expect(u.split('<use').length - 1).toBe(3)
  expect(estiloDoMapa('longa', 14)).toBe('k12')
  expect(estiloDoMapa('curta', 8)).toBe('k8')
})

test('CJK: Fusion 12, letras largas de 12 px e quebra de linha pelos avanços', () => {
  usarIdioma('ja')
  expect(estiloDoMapa('curta', 16)).toBe('f12_ja')
  const s = 'クロニクルのアップデートが出ました。'
  expect(textoEmPixels(s, { x: 0, y: 12, familia: 'longa' }).startsWith('<path')).toBe(true)
  const linhas = quebrarPorLargura(s, 100, medidaPx('longa'))
  expect(linhas.length).toBeGreaterThan(1)
  for (const l of linhas) expect(larguraPx(l, 'longa')).toBeLessThanOrEqual(100)
  usarIdioma('pt-BR')
})

// ---------------------------------------------------------------- medida na faixa de verdade

const desesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')

/** Troca cada <text class="t…"> de um Svg pelo textoEmPixels equivalente (o que a parte B fará). */
function trocarTextos(svg: string, forma: 'path' | 'use'): string {
  const defs: string[] = []
  const novo = svg.replace(/<text class="([^"]*)" x="([^"]*)" y="([^"]*)"(?: style="([^"]*)")?>([^<]*)<\/text>/g, (_, classe: string, x: string, y: string, style: string | undefined, conteudo: string) => {
    const cls = classe.split(' ')
    const longa = cls.includes('l')
    const tam = Number(/font-size:(\d+)px/.exec(style ?? '')?.[1] ?? (cls.includes('b8') ? 8 : longa ? 10 : 12))
    const resto = (style ?? '').replace(/font-[a-z-]+:[^;]*;?/g, '').replace(/opacity:[^;]*;?/g, '')
    return textoEmPixels(desesc(conteudo), {
      x: Number(x), y: Number(y), familia: longa ? 'longa' : 'curta', tamanho: tam,
      ancora: cls.includes('m') ? 'middle' : cls.includes('e') ? 'end' : 'start',
      classe: cls.filter(c => c === 't' || c === 'n').join(' ') || 't',
      ...(resto === '' ? {} : { style: resto }),
      forma, defs,
    })
  })
  return forma === 'use' && defs.length > 0 ? novo.replace('<defs>', `<defs>${defs.join('')}`) : novo
}

function trocarNaArvore(no: unknown, forma: 'path' | 'use', svgs: string[]): unknown {
  if (Array.isArray(no)) return no.map(n => trocarNaArvore(n, forma, svgs))
  if (no !== null && typeof no === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(no)) {
      if (k === 'source' && typeof v === 'string' && v.startsWith('<svg')) {
        const t = trocarTextos(v, forma)
        svgs.push(t)
        out[k] = t
      } else {
        out[k] = trocarNaArvore(v, forma, svgs)
      }
    }
    return out
  }
  return no
}

test('faixa cheia nos 8 idiomas com as letras em formas: árvore < 240 mil e cada Svg < 124 mil codificado', { timeoutMs: 20_000 }, async ($, on) => {
  const clock = mock.clock(on, { now: T0 })
  mock.store(on, { idioma: 'pt-BR', jogo: { xp: 137, paginas: 2, lutas: 5 }, ajustes: {} })
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000, tokens: 70000, percent: 35 }, rateLimits: [{ kind: 'five_hour', percentUsed: 28 }] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'cronicas' } }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const cmd = (args: string) => $.command.run({ command: 'cronicas', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } })
  const ui = await $.ui.mount({ plugin: 'cronicas-de-lua', component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 20, bodyColumns: 120, scroll: { offset: 0, bodyRows: 20 }, view: {} } } as const)
  const linhas: string[] = []
  for (const idioma of IDIOMAS) {
    await cmd(`language ${idioma}`)
    for (const nome of ['relojoeiro', 'ignis']) {
      await cmd(`chefao ${nome}`)
      await clock.advance(1500)
      const desenho = await ui.drawn()
      const hoje = JSON.stringify(desenho)
      const textos = (hoje.match(/<text /g) ?? []).length
      const medidas: string[] = []
      for (const forma of ['path', 'use'] as const) {
        const svgs: string[] = []
        const arvore = JSON.stringify(trocarNaArvore(desenho, forma, svgs))
        const maior = Math.max(...svgs.map(s => encodeURIComponent(s).length))
        expect(arvore.includes('<text class="t')).toBe(false)
        if (forma === 'path') {
          expect(arvore.length).toBeLessThan(TETO_ARVORE)
          expect(maior).toBeLessThan(TETO_SVG)
        }
        medidas.push(`${forma} árvore ${(arvore.length / 1000).toFixed(1)} mil, maior Svg ${(maior / 1000).toFixed(1)} mil`)
      }
      linhas.push(`${idioma.padEnd(5)} ${nome.padEnd(10)} hoje ${(hoje.length / 1000).toFixed(1)} mil (${textos} <text>) · ${medidas.join(' · ')}`)
    }
  }
  await ui.unmount()
  ;(globalThis as unknown as { console: { log(s: string): void } }).console.log('\n' + linhas.join('\n'))
})
