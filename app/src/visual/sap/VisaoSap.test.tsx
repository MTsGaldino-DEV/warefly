import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ctxDeTeste } from './dadosDeTeste'
import type { CodigoTransacao } from './transacoes'
import { VisaoSap } from './VisaoSap'

const { recarregar } = vi.hoisted(() => ({ recarregar: vi.fn(async () => null) }))
vi.mock('../DadosArmazem', () => ({ useDados: () => ({ ...ctxDeTeste(), erro: null, carregando: false, recarregar }) }))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const onExibir = vi.fn()
const onGuia = vi.fn()
function Casca({ inicial = 'ZWF01', bloqueado = false }: { inicial?: CodigoTransacao; bloqueado?: boolean }) {
  const [t, setT] = useState<CodigoTransacao>(inicial)
  return <VisaoSap transacao={t} onTransacao={setT} onExibir={onExibir} onGuia={onGuia} bloqueado={bloqueado} rotuloPerfil="Administrador" />
}
const comando = (texto: string) => {
  const campo = screen.getByLabelText('Transação')
  fireEvent.change(campo, { target: { value: texto } })
  fireEvent.submit(campo.closest('form')!)
}
const linha = (re: RegExp) => screen.getByRole('row', { name: re })
const imprimir = () => screen.getByRole('button', { name: 'Imprimir' }) as HTMLButtonElement
const busca = () => screen.getByLabelText('Buscar') as HTMLInputElement
const titulo = () => screen.getByRole('heading', { level: 1 }).textContent
const status = () => screen.getByRole('status').textContent

describe('VisaoSap', () => {
  it('troca de transação pelo comando e avisa o código errado', () => {
    render(<Casca />)
    comando('/nzwf03')
    expect(titulo()).toBe('Despachos')
    expect(status()).toContain('Transação ZWF03 aberta.')
    comando('zwf99')
    expect(status()).toContain('Transação ZWF99 não existe.')
    expect(titulo()).toBe('Despachos')
  })

  it('outra transação começa sem a busca anterior', () => {
    render(<Casca />)
    fireEvent.change(busca(), { target: { value: 'cabo' } })
    fireEvent.click(screen.getByRole('button', { name: 'ZWF02 Solicitações' }))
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

  it('F8 recarrega', () => {
    render(<Casca />)
    fireEvent.keyDown(window, { key: 'F8' })
    expect(recarregar).toHaveBeenCalledOnce()
  })
})
