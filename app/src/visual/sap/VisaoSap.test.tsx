import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { filaDoCargo } from '../modelo'
import { ctxDeTeste } from './dadosDeTeste'
import type { CodigoTransacao } from './transacoes'
import { VisaoSap } from './VisaoSap'

const { recarregar, leitura } = vi.hoisted(() => ({
  recarregar: vi.fn(async () => null),
  leitura: { erro: null as string | null, carregando: false, semDados: false, semRetirada: false },
}))
vi.mock('../DadosArmazem', () => ({
  useDados: () => {
    const ctx = ctxDeTeste(leitura.semDados ? { estoques: {} } : {})
    const poderes = leitura.semRetirada ? { ...ctx.poderes, opera211: false, bases: [] } : ctx.poderes
    return { ...ctx, poderes, erro: leitura.erro, carregando: leitura.carregando, recarregar }
  },
}))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  Object.assign(leitura, { erro: null, carregando: false, semDados: false, semRetirada: false })
})

const onExibir = vi.fn()
const onGuia = vi.fn()
function Casca({ inicial = 'ZWF01', bloqueado = false }: { inicial?: CodigoTransacao; bloqueado?: boolean }) {
  const [t, setT] = useState<CodigoTransacao>(inicial)
  return <VisaoSap transacao={t} onTransacao={setT} onExibir={onExibir} onGuia={onGuia} bloqueado={bloqueado} rotuloPerfil="Administrador" />
}
const abrirMenu = (nome: string) => fireEvent.click(screen.getByRole('button', { name: nome }))
const linha = (re: RegExp) => screen.getByRole('row', { name: re })
const imprimir = () => screen.getByRole('button', { name: 'Imprimir' }) as HTMLButtonElement
const busca = () => screen.getByLabelText('Buscar') as HTMLInputElement
const titulo = () => screen.getByRole('heading', { level: 1 }).textContent
const status = () => screen.getByRole('status').textContent

describe('VisaoSap', () => {
  it('o menu troca de tela e não mostra códigos de transação', () => {
    render(<Casca />)
    abrirMenu('Despachos')
    expect(titulo()).toBe('Despachos')
    expect(document.body.textContent).not.toMatch(/ZWF/)
    expect(screen.queryByLabelText('Transação')).toBeNull()
  })

  it('o menu mostra em Solicitações quantas estão pendentes', () => {
    render(<Casca />)
    const { solicitacoes, poderes } = ctxDeTeste()
    const total = filaDoCargo(solicitacoes, poderes).length
    expect(total).toBeGreaterThan(0)
    const item = screen.getByRole('button', { name: 'Solicitações' })
    expect(item.textContent).toBe(`Solicitações${total}`)
    expect(item.title).toBe(`${total} solicitações pendentes`)
    expect(screen.getByRole('button', { name: 'Despachos' }).textContent).toBe('Despachos')
  })

  it('outra transação começa sem a busca anterior', () => {
    render(<Casca />)
    fireEvent.change(busca(), { target: { value: 'cabo' } })
    abrirMenu('Solicitações')
    expect(titulo()).toBe('Solicitações de material')
    expect(busca().value).toBe('')
  })

  it('F2 pede uma linha e depois exibe a marcada', () => {
    render(<Casca />)
    fireEvent.keyDown(window, { key: 'F2' })
    expect(status()).toContain('Marque uma linha primeiro.')
    fireEvent.click(linha(/100981/))
    fireEvent.keyDown(window, { key: 'F2' })
    expect(onExibir).toHaveBeenCalledWith({ janela: { tipo: 'local', codigo: '211' } })
  })

  it('com algo aberto, nada troca o que está aberto', () => {
    render(<Casca bloqueado />)
    fireEvent.click(linha(/100981/))
    fireEvent.keyDown(window, { key: 'F2' })
    fireEvent.keyDown(linha(/100981/), { key: 'Enter' })
    fireEvent.doubleClick(linha(/100981/))
    fireEvent.click(screen.getByRole('button', { name: 'Todos os locais' }))
    expect(onExibir).not.toHaveBeenCalled()
  })

  it('linha escondida pela busca não é exibida nem impressa', () => {
    render(<Casca inicial="ZWF03" />)
    fireEvent.click(linha(/SAI-000001/))
    expect(imprimir().disabled).toBe(false)
    fireEvent.change(busca(), { target: { value: 'zzz' } })
    expect(imprimir().disabled).toBe(true)
    fireEvent.keyDown(window, { key: 'F2' })
    expect(onExibir).not.toHaveBeenCalled()
  })

  it('seta para baixo marca a linha seguinte e Enter a exibe', () => {
    render(<Casca />)
    fireEvent.click(linha(/100981/))
    fireEvent.keyDown(linha(/100981/), { key: 'ArrowDown' })
    expect(linha(/100234/).getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(linha(/100234/), { key: 'Enter' })
    expect(onExibir).toHaveBeenCalledOnce()
  })

  it('F8 e Atualizar não releem com algo aberto, durante uma leitura ou com a tecla presa', () => {
    const { rerender } = render(<Casca bloqueado />)
    const tentar = () => {
      fireEvent.keyDown(window, { key: 'F8' })
      fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }))
    }
    tentar()
    leitura.carregando = true
    rerender(<Casca />)
    tentar()
    leitura.carregando = false
    rerender(<Casca />)
    fireEvent.keyDown(window, { key: 'F8', repeat: true })
    expect(recarregar).not.toHaveBeenCalled()
  })

  it('ao fechar o que abriu, o foco volta para a linha marcada', () => {
    const { rerender } = render(<Casca />)
    fireEvent.click(linha(/100981/))
    rerender(<Casca bloqueado />)
    ;(document.activeElement as HTMLElement).blur()
    rerender(<Casca />)
    expect(document.activeElement).toBe(linha(/100981/))
  })

  it('leitura que falhou não passa por almoxarifado vazio', () => {
    leitura.erro = 'sem rede'
    leitura.semDados = true
    render(<Casca />)
    expect(screen.queryByText(/Lance a contagem/)).toBeNull()
    expect(screen.getByText('Não foi possível carregar o almoxarifado.')).toBeTruthy()
  })

  it('Nova retirada fica na barra de ferramentas de todas as transações', () => {
    render(<Casca />)
    for (const nome of ['Estoque', 'Solicitações', 'Despachos', 'Separação', 'Reservas', 'Equipes', 'Divergências']) {
      abrirMenu(nome)
      fireEvent.click(screen.getByRole('button', { name: 'Nova retirada' }))
    }
    expect(onExibir).toHaveBeenCalledTimes(7)
    expect(onExibir).toHaveBeenLastCalledWith({ janela: { tipo: 'novaRetirada' } })
  })

  it('Nova retirada não troca o que está aberto e some para quem não retira', () => {
    const { rerender } = render(<Casca bloqueado />)
    fireEvent.click(screen.getByRole('button', { name: 'Nova retirada' }))
    expect(onExibir).not.toHaveBeenCalled()
    leitura.semRetirada = true
    rerender(<Casca />)
    expect(screen.queryByRole('button', { name: 'Nova retirada' })).toBeNull()
  })

  const abrirFiltro = (coluna: string) => fireEvent.click(screen.getByRole('button', { name: new RegExp('^Filtrar ' + coluna) }))
  const valor = (nome: string) => screen.getByRole('checkbox', { name: nome })
  const materiais = () => screen.queryAllByRole('row').slice(1).map((r) => r.querySelector('td')!.textContent)

  it('filtra pela coluna como no Excel, soma colunas e limpa tudo', () => {
    render(<Casca />)
    abrirFiltro('Material')
    fireEvent.click(valor('100981'))
    expect(materiais()).toEqual(['100981'])
    // A própria coluna continua oferecendo os outros valores.
    fireEvent.click(valor('100234'))
    expect(materiais()).toEqual(['100981', '100234'])
    fireEvent.click(valor('100234'))
    // Outra coluna só oferece o que sobrou.
    abrirFiltro('UN')
    expect(screen.queryByRole('checkbox', { name: 'M' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }))
    expect(materiais()).toEqual(['100981', '100234'])
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).toBeNull()
  })

  it('a caixa do filtro procura valores, fecha com Esc e não deixa o F2 passar', () => {
    render(<Casca />)
    fireEvent.click(linha(/100234/))
    abrirFiltro('Descrição')
    const procura = screen.getByLabelText('Procurar valor')
    fireEvent.change(procura, { target: { value: 'conector' } })
    expect(screen.getAllByRole('checkbox')).toHaveLength(1)
    fireEvent.keyDown(procura, { key: 'F2' })
    expect(onExibir).not.toHaveBeenCalled()
    fireEvent.keyDown(procura, { key: 'Escape' })
    expect(screen.queryByLabelText('Procurar valor')).toBeNull()
  })

  it('filtro de uma transação não passa para outra, e o Excel sai filtrado', () => {
    render(<Casca />)
    abrirFiltro('Material')
    fireEvent.click(valor('100981'))
    expect(screen.getByText('1 registro')).toBeTruthy()
    abrirMenu('Solicitações')
    abrirMenu('Estoque')
    expect(materiais()).toEqual(['100981', '100234'])
  })

  it('F8 recarrega', () => {
    render(<Casca />)
    fireEvent.keyDown(window, { key: 'F8' })
    expect(recarregar).toHaveBeenCalledOnce()
  })
})
