import { expect, mock, test } from 'claude-code/testing'

// Faixa larga (08/12/2026): num monitor grande (2560x1440, janela maximizada) a
// cena parava em 958 px e sobrava vazio à direita. Agora ela vai até 2874 px:
// as camadas que rolam se repetem e o céu continua dos lados pela beirada.
const T0 = 1_800_000_000_000
const TETO_ARVORE = 240_000

test('faixa larga: a cena ocupa a faixa toda (até 2874 px) e continua abaixo do teto, nos chefões mais pesados', { timeoutMs: 20_000 }, async ($, on) => {
  const clock = mock.clock(on, { now: T0 })
  mock.store(on, { idioma: 'pt-BR', jogo: { xp: 137, paginas: 2, lutas: 5 }, ajustes: {} })
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000, tokens: 70000, percent: 35 }, rateLimits: [{ kind: 'five_hour', percentUsed: 28 }] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'cronicas' } }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const cmd = (args: string) => $.command.run({ command: 'cronicas', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } })
  // 200 colunas x 8,9 px = 1780 px; 400 colunas passam do teto e ficam em 2874
  for (const [cols, largura] of [[200, 1780], [400, 2874]] as const) {
    const ui = await $.ui.mount({ plugin: 'cronicas-de-lua', component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 20, bodyColumns: cols, scroll: { offset: 0, bodyRows: 20 }, view: {} } } as const)
    for (const nome of ['relojoeiro', 'ignis']) {
      await cmd(`chefao ${nome}`)
      await clock.advance(1500)
      const svgs = (await ui.findAll({ type: 'Svg' })).map(s => String((s as { props?: { source?: string } }).props?.source ?? ''))
      const cena = svgs.filter(s => s.includes(`viewBox="0 0 ${largura} `))
      expect(cena.length).toBeGreaterThan(0)
      const arvore = JSON.stringify(await ui.drawn())
      expect(arvore.length).toBeLessThan(TETO_ARVORE)
      expect(Math.max(...svgs.map(s => encodeURIComponent(s).length))).toBeLessThan(124_000)
    }
    await ui.unmount()
  }
})
