import { describe, expect, it } from 'vitest'
import { filtrar, filtrarColunas, ordenar, paraCsv, proximaOrdem, valoresDaColuna, type Coluna, type LinhaBase } from './grade'

const colunas: Coluna[] = [{ id: 'm', titulo: 'Material' }, { id: 's', titulo: 'Saldo', num: true }, { id: 'd', titulo: 'Data', data: true }]
const linhas: LinhaBase[] = [
  { id: 'a', celulas: { m: 'Cabo de alumínio', s: 4200, d: '01/12/2026 08:00' } },
  { id: 'b', celulas: { m: 'Alça', s: 38, d: '02/01/2026 08:00' } },
  { id: 'c', celulas: { m: 'Elo', s: '—', d: '' }, busca: '123456' },
]
const ids = (l: LinhaBase[]) => l.map((x) => x.id)

describe('grade', () => {
  it('filtro de coluna: só ficam os valores marcados; nada marcado é tudo', () => {
    expect(ids(filtrarColunas(linhas, {}))).toEqual(['a', 'b', 'c'])
    expect(ids(filtrarColunas(linhas, { m: [] }))).toEqual(['a', 'b', 'c'])
    expect(ids(filtrarColunas(linhas, { m: ['Alça', 'Elo'] }))).toEqual(['b', 'c'])
    expect(ids(filtrarColunas(linhas, { m: ['Alça', 'Elo'], s: ['38'] }))).toEqual(['b'])
    expect(ids(filtrarColunas(linhas, { s: ['4.200'] }))).toEqual(['a'])
  })

  it('lista os valores da coluna sem repetir, na ordem da própria coluna', () => {
    expect(valoresDaColuna([...linhas, linhas[0]], colunas[1])).toEqual(['38', '4.200', '—'])
    expect(valoresDaColuna(linhas, colunas[0])).toEqual(['Alça', 'Cabo de alumínio', 'Elo'])
  })

  it('busca sem ligar para acento, caixa, e acha pelo texto extra', () => {
    expect(ids(filtrar(linhas, 'ALUMINIO'))).toEqual(['a'])
    expect(ids(filtrar(linhas, '4.200'))).toEqual(['a'])
    expect(ids(filtrar(linhas, '123456'))).toEqual(['c'])
    expect(ids(filtrar(linhas, '  '))).toEqual(['a', 'b', 'c'])
  })

  it('ordena número, data e texto; sem número fica no fim nos dois sentidos', () => {
    expect(ids(ordenar(linhas, colunas, { coluna: 's', sentido: 1 }))).toEqual(['b', 'a', 'c'])
    expect(ids(ordenar(linhas, colunas, { coluna: 's', sentido: -1 }))).toEqual(['a', 'b', 'c'])
    expect(ids(ordenar(linhas.slice(0, 2), colunas, { coluna: 'd', sentido: 1 }))).toEqual(['b', 'a'])
    expect(ids(ordenar(linhas, colunas, { coluna: 'm', sentido: 1 }))).toEqual(['b', 'a', 'c'])
    expect(ids(ordenar(linhas, colunas, null))).toEqual(['a', 'b', 'c'])
  })

  it('o clique no cabeçalho alterna os três estados', () => {
    const um = proximaOrdem(null, 's')
    expect(um).toEqual({ coluna: 's', sentido: 1 })
    expect(proximaOrdem(um, 's')).toEqual({ coluna: 's', sentido: -1 })
    expect(proximaOrdem({ coluna: 's', sentido: -1 }, 's')).toBeNull()
    expect(proximaOrdem(um, 'm')).toEqual({ coluna: 'm', sentido: 1 })
  })

  it('gera CSV que o Excel abre sem executar fórmula', () => {
    const csv = paraCsv(colunas.slice(0, 2), [
      { id: 'x', celulas: { m: '=1+1', s: -5 } },
      { id: 'y', celulas: { m: 'Cabo; "16"', s: 1000 } },
    ])
    expect(csv).toBe("Material;Saldo\r\n'=1+1;-5\r\n\"Cabo; \"\"16\"\"\";1.000")
  })
})
