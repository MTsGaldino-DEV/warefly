import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CONSULTA_ESTREITA, useTelaEstreita } from './telaEstreita'

let estreita = false
let ouvintes: (() => void)[] = []
beforeEach(() => {
  estreita = false
  ouvintes = []
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    get matches() {
      return consulta === CONSULTA_ESTREITA && estreita
    },
    addEventListener: (_: string, f: () => void) => ouvintes.push(f),
    removeEventListener: (_: string, f: () => void) => (ouvintes = ouvintes.filter((o) => o !== f)),
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const Tela = () => <p role="status">{useTelaEstreita() ? 'estreita' : 'larga'}</p>
const status = () => screen.getByRole('status').textContent

describe('useTelaEstreita', () => {
  it('acompanha a tela quando a pessoa gira o aparelho', () => {
    render(<Tela />)
    expect(status()).toBe('larga')
    estreita = true
    act(() => ouvintes.forEach((f) => f()))
    expect(status()).toBe('estreita')
  })

  it('para de ouvir ao sair da tela', () => {
    render(<Tela />).unmount()
    expect(ouvintes).toHaveLength(0)
  })

  it('sem matchMedia, conta como tela larga', () => {
    vi.stubGlobal('matchMedia', undefined)
    render(<Tela />)
    expect(status()).toBe('larga')
  })
})
