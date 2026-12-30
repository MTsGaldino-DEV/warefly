import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DadosArmazemProvider, LIMITE_ESPERA_MS, useDados } from './DadosArmazem'

/** Leituras em ordem de chegada; cada teste decide quando (e se) o banco responde. */
const { banco, sessao } = vi.hoisted(() => ({
  banco: { leituras: [] as { responder: () => void }[] },
  sessao: { almoxarifados: [{ id: 'a211', codigo: '211' }], atribuicoes: [], perfil: { id: 'u1', ativo: true }, ehAdmin: true, ehGestora: false },
}))
vi.mock('../auth/SessaoContext', () => ({ useSessao: () => sessao }))
vi.mock('../lib/supabase', () => {
  const linhas: Record<string, unknown[]> = { grupos: [{ id: 'g1', nome: 'Grupo 1', tipo_equipe: 'moto', ativo: true, supervisor_id: null, operador_base_id: null, grupo_locais: [] }] }
  const consulta = (tabela: string) => {
    // Só a consulta de grupos espera o teste; as outras respondem na hora.
    const resposta = { data: linhas[tabela] ?? [], error: null }
    const espera = tabela === 'grupos' ? new Promise((ok) => banco.leituras.push({ responder: () => ok(resposta) })) : Promise.resolve(resposta)
    const encadeado: object = new Proxy({}, { get: (_, nome) => (nome === 'then' ? espera.then.bind(espera) : () => encadeado) })
    return encadeado
  }
  return { supabase: { from: consulta, rpc: consulta }, carregarTodos: async () => [] }
})

let ctx: ReturnType<typeof useDados>
function Tela() {
  ctx = useDados()
  return <p role="status">{ctx.carregando ? 'carregando' : (ctx.erro ?? `${ctx.gruposEquipe.length} grupo`)}</p>
}
const status = () => screen.getByRole('status').textContent
const passar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  vi.useFakeTimers()
  banco.leituras.length = 0
  render(
    <DadosArmazemProvider>
      <Tela />
    </DadosArmazemProvider>,
  )
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('limite de espera do Início', () => {
  it('avisa quando o banco não responde dentro do limite', async () => {
    await passar(LIMITE_ESPERA_MS - 1)
    expect(status()).toBe('carregando')
    await passar(1)
    expect(status()).toMatch(/demorando para responder/)
  })

  it('não avisa quando a resposta chega a tempo', async () => {
    banco.leituras[0].responder()
    await passar(LIMITE_ESPERA_MS * 2)
    expect(status()).toBe('1 grupo')
  })

  it('a resposta atrasada ainda preenche a tela', async () => {
    await passar(LIMITE_ESPERA_MS)
    banco.leituras[0].responder()
    await passar(0)
    expect(status()).toBe('1 grupo')
  })

  it('tentar de novo lê outra vez, com um limite novo', async () => {
    await passar(LIMITE_ESPERA_MS)
    act(() => void ctx.recarregar())
    await passar(LIMITE_ESPERA_MS - 1)
    expect(status()).toBe('carregando')
    banco.leituras[1].responder()
    await passar(LIMITE_ESPERA_MS)
    expect(status()).toBe('1 grupo')
  })

  it('o limite de uma leitura ultrapassada não atrapalha a mais nova', async () => {
    await passar(LIMITE_ESPERA_MS - 1000)
    act(() => void ctx.recarregar())
    await passar(1000)
    expect(status()).toBe('carregando')
  })

  it('quem gravou continua esperando a releitura: o formulário não volta como se não tivesse gravado', async () => {
    const terminou = vi.fn()
    act(() => void ctx.recarregar().then(terminou))
    await passar(LIMITE_ESPERA_MS)
    expect(status()).toMatch(/demorando para responder/)
    expect(terminou).not.toHaveBeenCalled()
    banco.leituras[1].responder()
    await passar(0)
    expect(terminou).toHaveBeenCalledWith(expect.objectContaining({ erro: null }))
  })
})
