import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Armazem } from './Armazem'
import { filaDoCargo } from './modelo'
import { ctxDeTeste } from './sap/dadosDeTeste'

const { recarregar, leitura } = vi.hoisted(() => ({
  recarregar: vi.fn(async () => null),
  leitura: { erro: null as string | null, carregando: false },
}))
vi.mock('./DadosArmazem', () => ({
  DadosArmazemProvider: ({ children }: { children: ReactNode }) => children,
  useDados: () => ({ ...ctxDeTeste(), grupos: [], ...leitura, recarregar }),
}))
vi.mock('./Mapa', () => ({ Mapa: () => null }))
vi.mock('./Paineis', () => ({ CartoesGraficos: () => null, CartoesSupervisor: () => null, Gaveta: ({ conteudo }: { conteudo: { tipo: string } | null }) => (conteudo ? <input aria-label="campo da gaveta" /> : null), Icone: () => null, Indicadores: () => null, PainelSaida: () => null, PopoverDespacho: () => null }))
vi.mock('./Detalhes', () => ({
  JanelaDetalhe: ({ conteudo }: { conteudo: { tipo: string } | null }) => (conteudo ? <input aria-label="campo da janela" data-tipo={conteudo.tipo} /> : null),
}))
vi.mock('./Guia', () => ({ GuiaImpressao: () => null }))
vi.mock('../auth/SessaoContext', () => ({ useSessao: () => ({ perfil: { nome: 'Teste' }, rotuloPerfil: 'Administrador', sair: vi.fn(), ehAdmin: true, ehGestora: false }) }))
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
  Object.assign(leitura, { erro: null, carregando: false })
})

const abrir = () =>
  render(
    <MemoryRouter>
      <Armazem />
    </MemoryRouter>,
  )
const campo = () => screen.getByLabelText('campo da janela') as HTMLInputElement

describe('Início com as duas visões', () => {
  it('alterna sem perder o que foi digitado na janela e salva a escolha', () => {
    abrir()
    fireEvent.click(screen.getByRole('button', { name: 'SAP' }))
    expect(localStorage.getItem('warefly:visao')).toBe('sap')
    fireEvent.doubleClick(screen.getByRole('row', { name: /100981/ }))
    fireEvent.change(campo(), { target: { value: '12' } })
    fireEvent.click(screen.getByRole('button', { name: 'Todos os locais' }))
    expect(campo().dataset.tipo).toBe('local')
    fireEvent.click(screen.getByRole('button', { name: 'Panorâmica' }))
    expect(campo().value).toBe('12')
    expect(localStorage.getItem('warefly:visao')).toBe('panoramica')
  })

  it('trocar de visão mantém a gaveta da reserva e o motivo digitado', () => {
    localStorage.setItem('warefly:visao', 'sap')
    abrir()
    fireEvent.click(screen.getByRole('button', { name: 'Reservas' }))
    fireEvent.doubleClick(screen.getByRole('row', { name: /900001/ }))
    const motivo = () => screen.getByLabelText('campo da gaveta') as HTMLInputElement
    fireEvent.change(motivo(), { target: { value: 'saiu do GDIS' } })
    fireEvent.click(screen.getByRole('button', { name: 'Panorâmica' }))
    expect(motivo().value).toBe('saiu do GDIS')
  })

  it('o sino conta cada solicitação da fila como uma notificação e abre a aba Solicitações', () => {
    abrir()
    const { solicitacoes, poderes } = ctxDeTeste()
    const total = filaDoCargo(solicitacoes, poderes).length
    expect(total).toBeGreaterThan(0)
    const sino = screen.getByRole('button', { name: new RegExp(`^Notificações: ${total} `) })
    expect(sino.textContent).toBe(String(total))
    fireEvent.click(sino)
    expect(screen.getByRole('button', { name: 'Solicitações' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByLabelText('campo da gaveta')).not.toBeNull()
  })

  it('o menu do topo mostra em Solicitações quantas estão pendentes', () => {
    abrir()
    const { solicitacoes, poderes } = ctxDeTeste()
    const total = filaDoCargo(solicitacoes, poderes).length
    const item = screen.getByRole('button', { name: 'Solicitações' })
    expect(item.textContent).toBe(`Solicitações${total}`)
    expect(item.title).toBe(`${total} solicitações pendentes`)
    expect(screen.getByRole('button', { name: 'Despachos' }).textContent).toBe('Despachos')
  })

  it('na SAP, o sino abre a transação de solicitações', () => {
    localStorage.setItem('warefly:visao', 'sap')
    abrir()
    fireEvent.click(screen.getByRole('button', { name: /^Notificações/ }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Solicitações de material')
    expect(screen.queryByRole('navigation', { name: 'Menu' })).toBeNull()
  })
})

describe('Início sem dados na tela', () => {
  const tentar = () => screen.queryByRole('button', { name: 'Tentar de novo' })

  it('enquanto carrega, só avisa', () => {
    leitura.carregando = true
    abrir()
    expect(screen.getByText('Carregando o almoxarifado…')).not.toBeNull()
    expect(tentar()).toBeNull()
  })

  it('se a primeira carga falhar, mostra o motivo e deixa tentar de novo', () => {
    leitura.erro = 'O servidor está demorando para responder.'
    abrir()
    expect(screen.getByRole('alert').textContent).toMatch(/O servidor está demorando para responder\./)
    fireEvent.click(tentar()!)
    expect(recarregar).toHaveBeenCalledOnce()
  })

  it('carga concluída sem nenhuma base não fica em "Carregando"', () => {
    abrir()
    expect(screen.queryByText('Carregando o almoxarifado…')).toBeNull()
    expect(screen.getByText(/Nenhuma base apareceu/)).not.toBeNull()
    expect(tentar()).not.toBeNull()
  })
})
