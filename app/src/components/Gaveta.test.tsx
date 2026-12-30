import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Gaveta } from './Gaveta'

afterEach(cleanup)

function abrir() {
  const fechar = vi.fn()
  render(
    <Gaveta titulo="Novo material" onFechar={fechar}>
      <select aria-label="Unidade">
        <option>PC</option>
      </select>
    </Gaveta>,
  )
  return fechar
}

describe('Gaveta', () => {
  it('é um diálogo nomeado, com o foco dentro', () => {
    abrir()
    const dialogo = screen.getByRole('dialog', { name: 'Novo material' })
    expect(document.activeElement).toBe(dialogo)
  })

  it('fecha no botão e no Esc', () => {
    const fechar = abrir()
    fireEvent.click(screen.getByRole('button', { name: 'Fechar painel' }))
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(fechar).toHaveBeenCalledTimes(2)
  })

  it('Esc com a lista suspensa aberta não fecha o painel', () => {
    const fechar = abrir()
    fireEvent.keyDown(screen.getByRole('option', { name: 'PC' }), { key: 'Escape' })
    expect(fechar).not.toHaveBeenCalled()
  })
})
