import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Colaborador } from '../visual/modelo'
import { ColaboradorBusca } from './ColaboradorBusca'

afterEach(cleanup)

const gente: Colaborador[] = [
  { matricula: '52210', matriculaCemig: 'C900', nome: 'Carlos Lima', supervisor: '—' },
  { matricula: '49301', nome: 'Álvaro Reis', supervisor: '—' },
  { matricula: '31000', matriculaCemig: 'C111', nome: 'Bruna Paz', supervisor: '—' },
]
const escolhida = vi.fn()
function Casca({ inicial = '' }: { inicial?: string }) {
  const [v, setV] = useState(inicial)
  return <ColaboradorBusca colaboradores={gente} value={v} onChange={(x) => (escolhida(x), setV(x))} />
}
const campo = () => screen.getByRole('combobox', { name: 'Matrícula de quem está retirando' }) as HTMLInputElement
const nomes = () => screen.queryAllByRole('option').map((o) => o.querySelector('.nome')!.textContent)

describe('ColaboradorBusca', () => {
  it('clicar abre todos de A a Z, com a matrícula CEMIG antes do nome; focar sozinho não abre', () => {
    render(<Casca />)
    fireEvent.focus(campo())
    expect(nomes()).toEqual([])
    fireEvent.click(campo())
    expect(nomes()).toEqual(['Álvaro Reis', 'Bruna Paz', 'Carlos Lima'])
    expect([...screen.getAllByRole('option')[2].children].map((e) => e.textContent)).toEqual(['C900', 'Carlos Lima', '52210'])
    expect(screen.getAllByRole('option')[0].children[0].textContent).toBe('—')
  })

  it('digitar filtra por nome sem acento ou por matrícula, e escolher fecha a lista', () => {
    render(<Casca />)
    fireEvent.change(campo(), { target: { value: 'al' } })
    expect(nomes()).toEqual(['Álvaro Reis'])
    fireEvent.change(campo(), { target: { value: 'c111' } })
    expect(nomes()).toEqual(['Bruna Paz'])
    fireEvent.click(screen.getByRole('option', { name: /Bruna/ }))
    expect(campo().value).toBe('31000')
    expect(nomes()).toEqual([])
  })

  it('reabrir mostra todos e Enter mantém quem já estava escolhido', () => {
    render(<Casca inicial="52210" />)
    fireEvent.click(campo())
    expect(nomes()).toHaveLength(3)
    escolhida.mockClear()
    fireEvent.keyDown(campo(), { key: 'Enter' })
    expect(escolhida).toHaveBeenCalledWith('52210')
  })

  it('Esc e clique fora fecham a lista', () => {
    render(<Casca />)
    fireEvent.click(campo())
    fireEvent.keyDown(campo(), { key: 'Escape' })
    expect(nomes()).toEqual([])
    fireEvent.click(campo())
    fireEvent.click(document.body)
    expect(nomes()).toEqual([])
  })
})
