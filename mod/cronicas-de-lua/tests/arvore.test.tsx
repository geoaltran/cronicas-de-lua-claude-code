import { expect, mock, test } from 'claude-code/testing'

// Prova no app (25/11/2026): o desktop recusa a faixa inteira (cena + balões do
// hover) acima de ~262 mil caracteres (256 KiB?) e fica no desenho anterior.
// Relojoeiro e Ignis passavam (264–267 mil) quando cada balão levava duas fontes.
const T0 = 1_800_000_000_000
const TETO_ARVORE = 240_000

test('a faixa inteira (cena e balões) fica abaixo do teto do app, com os chefões mais pesados (120 colunas, a mais larga)', async ($, on) => {
  const clock = mock.clock(on, { now: T0 })
  mock.store(on, { idioma: 'pt-BR', jogo: { xp: 137, paginas: 2, lutas: 5 }, ajustes: {} })
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000, tokens: 70000, percent: 35 }, rateLimits: [{ kind: 'five_hour', percentUsed: 28 }] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'cronicas' } }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const cmd = (args: string) => $.command.run({ command: 'cronicas', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } })
  for (const cols of [120]) {
    const ui = await $.ui.mount({ plugin: 'cronicas-de-lua', component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 20, bodyColumns: cols, scroll: { offset: 0, bodyRows: 20 }, view: {} } } as const)
    for (const nome of ['relojoeiro', 'ignis']) {
      await cmd(`chefao ${nome}`)
      await clock.advance(1500)
      const arvore = JSON.stringify(await ui.drawn())
      expect(arvore.length).toBeLessThan(TETO_ARVORE)
      // app 18.x (02/12/2026): Svg em modo imagem com fonte embutida vira só o alt
      expect(arvore.includes('@font-face')).toBe(false)
    }
    await ui.unmount()
  }
})

test('com as poses h2 a faixa troca a heroína e continua abaixo do teto', async ($, on) => {
  const clock = mock.clock(on, { now: T0 })
  mock.store(on, { idioma: 'pt-BR', jogo: { xp: 137, paginas: 2, lutas: 5 }, ajustes: {}, h2: true })
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000, tokens: 70000, percent: 35 }, rateLimits: [{ kind: 'five_hour', percentUsed: 28 }] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'cronicas' } }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const cmd = (args: string) => $.command.run({ command: 'cronicas', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } })
  for (const cols of [120]) {
    const ui = await $.ui.mount({ plugin: 'cronicas-de-lua', component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 20, bodyColumns: cols, scroll: { offset: 0, bodyRows: 20 }, view: {} } } as const)
    for (const nome of ['relojoeiro', 'ignis']) {
      await cmd(`chefao ${nome}`)
      await clock.advance(1500)
      const arvore = JSON.stringify(await ui.drawn())
      expect(arvore.length).toBeLessThan(TETO_ARVORE)
      expect(arvore.includes('h2_')).toBe(true)
      expect(arvore.includes('id=\\"lua_parada')).toBe(false)
    }
    await ui.unmount()
  }
})

// Letras em pixel (07/12/2026): os textos da faixa e dos balões viraram formas.
// Com os chefões mais pesados e nos idiomas de letra mais larga (de) e CJK, a
// árvore fica abaixo do teto e cada Svg abaixo do teto codificado do desktop.
test('letras em formas: Relojoeiro e Ignis em pt-BR, de e CJK cabem (árvore < 240 mil, cada Svg < 124 mil codificado)', { timeoutMs: 20_000 }, async ($, on) => {
  const clock = mock.clock(on, { now: T0 })
  mock.store(on, { idioma: 'pt-BR', jogo: { xp: 137, paginas: 2, lutas: 5 }, ajustes: {} })
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000, tokens: 70000, percent: 35 }, rateLimits: [{ kind: 'five_hour', percentUsed: 28 }] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'cronicas' } }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const cmd = (args: string) => $.command.run({ command: 'cronicas', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } })
  const ui = await $.ui.mount({ plugin: 'cronicas-de-lua', component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 20, bodyColumns: 120, scroll: { offset: 0, bodyRows: 20 }, view: {} } } as const)
  for (const idioma of ['pt-BR', 'de', 'zh-CN', 'ja', 'ko']) {
    await cmd(`language ${idioma}`)
    for (const nome of ['relojoeiro', 'ignis']) {
      await cmd(`chefao ${nome}`)
      await clock.advance(1500)
      const svgs = (await ui.findAll({ type: 'Svg' })).map(s => String((s as { props?: { source?: string } }).props?.source ?? ''))
      const arvore = JSON.stringify(await ui.drawn())
      expect(arvore.length).toBeLessThan(TETO_ARVORE)
      expect(Math.max(...svgs.map(s => encodeURIComponent(s).length))).toBeLessThan(124_000)
      expect(svgs.some(s => s.includes('<text class="t'))).toBe(false)
    }
  }
  await ui.unmount()
})
