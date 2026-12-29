import { afterEach, describe, expect, it, vi } from 'vitest'
import { CHAVE_VISAO, lerVisao } from './visao'

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('escolha da visão', () => {
  it('começa na panorâmica e lembra a escolha', () => {
    expect(lerVisao()).toBe('panoramica')
    localStorage.setItem(CHAVE_VISAO, 'sap')
    expect(lerVisao()).toBe('sap')
    localStorage.setItem(CHAVE_VISAO, 'outra')
    expect(lerVisao()).toBe('panoramica')
  })

  it('sem armazenamento no navegador continua na panorâmica', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado')
    })
    expect(lerVisao()).toBe('panoramica')
  })
})
