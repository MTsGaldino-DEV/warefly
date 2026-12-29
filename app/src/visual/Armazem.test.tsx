import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Armazem } from './Armazem'
import { ctxDeTeste } from './sap/dadosDeTeste'

vi.mock('./DadosArmazem', () => ({
  DadosArmazemProvider: ({ children }: { children: ReactNode }) => children,
  useDados: () => ({ ...ctxDeTeste(), grupos: [], erro: null, carregando: false, recarregar: vi.fn() }),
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
    fireEvent.click(screen.getByRole('button', { name: 'ZWF05 Reservas' }))
    fireEvent.doubleClick(screen.getByRole('row', { name: /900001/ }))
    const motivo = () => screen.getByLabelText('campo da gaveta') as HTMLInputElement
    fireEvent.change(motivo(), { target: { value: 'saiu do GDIS' } })
    fireEvent.click(screen.getByRole('button', { name: 'Panorâmica' }))
    expect(motivo().value).toBe('saiu do GDIS')
  })

  it('na SAP, o sino abre a transação de divergências', () => {
    localStorage.setItem('warefly:visao', 'sap')
    abrir()
    fireEvent.click(screen.getByRole('button', { name: /^Avisos/ }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Divergências abertas')
    expect(screen.queryByRole('navigation', { name: 'Menu' })).toBeNull()
  })
})
