import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SeletorMaterial } from './SeletorMaterial'

afterEach(cleanup)

const opcoes = [
  { codigo: '200', material: 'Elo fusível 10K', unidade: 'PC' },
  { codigo: '100', material: 'Abraçadeira nylon', unidade: 'CT', detalhe: '11 CT' },
  { codigo: '300', material: 'Cabo de alumínio', unidade: 'M' },
]
const nomes = () => screen.queryAllByRole('option').map((o) => o.children[0].textContent)
const campo = () => screen.getByRole('combobox', { name: 'Material' })

describe('SeletorMaterial', () => {
  it('clicar abre a lista de A a Z e digitar filtra sem ligar para acento', () => {
    render(<SeletorMaterial rotulo="Material" opcoes={opcoes} onEscolher={() => {}} />)
    expect(nomes()).toEqual([])
    fireEvent.click(campo())
    expect(nomes()).toEqual(['Abraçadeira nylon', 'Cabo de alumínio', 'Elo fusível 10K'])
    expect(screen.getAllByRole('option')[0].textContent).toContain('11 CT')
    fireEvent.change(campo(), { target: { value: 'fusivel 200' } })
    expect(nomes()).toEqual(['Elo fusível 10K'])
    fireEvent.change(campo(), { target: { value: 'zzz' } })
    expect(screen.getByText('Nenhum material encontrado.')).toBeTruthy()
  })

  it('Enter escolhe o destacado pelas setas, limpa o campo e fecha', () => {
    const escolher = vi.fn()
    render(<SeletorMaterial rotulo="Material" opcoes={opcoes} onEscolher={escolher} />)
    fireEvent.change(campo(), { target: { value: 'a' } })
    fireEvent.keyDown(campo(), { key: 'ArrowDown' })
    fireEvent.keyDown(campo(), { key: 'Enter' })
    expect(escolher).toHaveBeenCalledWith('300')
    expect((campo() as HTMLInputElement).value).toBe('')
    expect(nomes()).toEqual([])
  })
})
