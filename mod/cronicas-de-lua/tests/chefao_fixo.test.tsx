// Chefão em cena: nenhuma ferramenta faz a Lua andar nem o cenário rolar (07/12/2026)
import { expect, mock, test } from 'claude-code/testing'
import { ANDAR, PARADA } from '../hooks/base'
import { posesDaLua } from '../hooks/luta'
import type { Luta } from '../hooks/luta'
import { fonteDaCena } from './cena'

const T0 = 1_800_000_000_000

/**
 * As velocidades de rolagem do desenho (duração de cada volta do `rolo`). O vento
 * das nuvens rola sempre; o caminho da Lua soma as camadas de parallax.
 */
function rolos(f: string): string[] {
  const ks = [...f.matchAll(/@keyframes (\w+)\{from\{transform:translateX\(0\)\}to\{transform:translateX\(-\d+px\)\}\}/g)].map(m => m[1])
  const durs = new Set<string>()
  for (const k of ks) {
    for (const m of f.matchAll(new RegExp(`animation:${k} (\\d+)ms`, 'g'))) {
      durs.add(m[1] ?? '')
    }
  }
  return [...durs].sort()
}
/** Rolagens que não são do vento (vazio = cenário parado). */
const alemDo = (vento: readonly string[], f: string) => rolos(f).filter(x => !vento.includes(x))

test('golpe no chefão (luta fixo): a pose de entrada é parada, não a caminhada', () => {
  const base: Luta = { n: 1, papel: 'leitura', monstro: 'vespera', t0: 0, ativas: 1, golpes: [] }
  expect(posesDaLua({ ...base, fixo: true })[0]?.qs).toBe(PARADA)
  expect(posesDaLua(base)[0]?.qs).toBe(ANDAR)
})

test('chefão em cena: ferramenta comum, com erro e o erro consertado não fazem a Lua andar nem o cenário rolar', { timeoutMs: 20_000 }, async ($, on) => {
  const clock = mock.clock(on, { now: T0 })
  let leituras = 0
  on('tool.call', { tool: 'Read' }, async () => {
    leituras += 1
    await clock.sleep(150)
    const erro = leituras === 2
    return { result: 'feito', text: erro ? 'falhou: arquivo não encontrado' : 'conteúdo do arquivo', ...(erro ? { isError: true as const } : {}) }
  })
  mock.store(on, { idioma: 'pt-BR', jogo: { xp: 137, paginas: 2, lutas: 5 }, ajustes: {} })
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200000, tokens: 70000, percent: 35 }, rateLimits: [{ kind: 'five_hour', percentUsed: 28 }] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'cronicas' } }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ plugin: 'cronicas-de-lua', component: 'AbovePrompt', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 20, bodyColumns: 120, scroll: { offset: 0, bodyRows: 20 }, view: {} } } as const)
  const cmd = async (args: string) => (await $.command.run({ command: 'cronicas', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } })) as { text?: string }

  await clock.advance(10000)
  // Lua parada, Ruínas (página 3): só o vento rola
  const vento = rolos(await fonteDaCena(ui))
  expect(vento.length).toBeGreaterThan(0)
  // o Claude trabalhando: a Lua anda e o cenário rola (prova de que as marcas valem)
  await $.turn.start({ text: 'oi', turnId: 't1' } as never)
  await clock.advance(1000)
  const andando = await fonteDaCena(ui)
  expect(andando).toContain('id="lua_andar"')
  expect(alemDo(vento, andando).length).toBeGreaterThan(0)

  // o Golem (mesmo bioma) entra: a Lua anda até ele chegar e para
  await cmd('chefao golem')
  await clock.advance(2000)
  const parada = await fonteDaCena(ui)
  expect({ etapa: 'chefão chegou', anda: parada.includes('id="lua_andar"'), rola: alemDo(vento, parada) }).toEqual({ etapa: 'chefão chegou', anda: false, rola: [] })
  expect((await cmd('walk 5')).text).toContain('Agora não')

  // três golpes: um comum, um com erro (contra-ataque) e o conserto (seria o elite)
  for (let k = 0; k < 3; k++) {
    const p = $.tool.call({ tool: 'Read', file_path: `/x${k}.ts` } as never)
    for (let t = 0; t < 2500; t += 70) {
      await clock.advance(70)
      const f = await fonteDaCena(ui)
      expect({ golpe: k, t, anda: f.includes('id="lua_andar"'), rola: alemDo(vento, f) }).toEqual({ golpe: k, t, anda: false, rola: [] })
    }
    await p
  }
  await ui.unmount()
})
