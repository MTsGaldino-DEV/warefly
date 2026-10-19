import { describe, expect, it } from 'vitest'
import { detectarMapaReserva, encontrarCabecalhoReserva, lerData, lerReservas } from './reservasPlanilha'

describe('planilha de reservas do SAP', () => {
  it('acha as colunas pelos nomes do relatório do SAP', () => {
    const mapa = detectarMapaReserva(['Reserva', 'Item', 'Material', 'Texto breve material', 'Qtd.necessária', 'Qtd.retirada', 'UMR', 'Data necessidade', 'Centro'])
    expect(mapa).toEqual({ reserva: 0, codigo_sap: 2, descricao: 3, qtd_autorizada: 4, qtd_retirada: 5, unidade: 6, data: 7, centro: 8 })
  })
  it('o cabeçalho pode estar abaixo de linhas de título', () => {
    expect(encontrarCabecalhoReserva([['Relatório de reservas'], [], ['Reserva', 'Material', 'Quantidade']])).toBe(2)
    expect(encontrarCabecalhoReserva([['Material', 'Descrição']])).toBe(-1)
  })
  it('datas do SAP, brasileiras, ISO e do Excel', () => {
    expect(lerData('05.09.2026')).toBe('2026-09-05')
    expect(lerData('5/9/2026')).toBe('2026-09-05')
    expect(lerData('2026-09-05')).toBe('2026-09-05')
    expect(lerData(46270)).toBe('2026-09-05')
    expect(lerData('ontem')).toBeNull()
    expect(lerData(null)).toBeNull()
  })
  it('lê as linhas no formato da importação, com número de reserva sem ".0"', () => {
    const r = lerReservas([
      ['Reserva', 'Material', 'Texto breve material', 'Qtd.necessária', 'Qtd.retirada', 'UMR', 'Data necessidade'],
      [4500123, 10030117, 'Fita isolante', 100, 40, 'pc', '01.09.2026'],
      [null, null, null, null, null, null, null],
      ['4500123', '10044870', 'Conector', '1.250,5', '', 'm', ''],
    ])
    expect(r.erros).toEqual([])
    expect(r.linhas).toEqual([
      { linha: 2, reserva: '4500123', codigo_sap: '10030117', descricao: 'Fita isolante', unidade: 'PC', qtd_autorizada: 100, qtd_retirada: 40, data: '2026-09-01', centro: null },
      { linha: 4, reserva: '4500123', codigo_sap: '10044870', descricao: 'Conector', unidade: 'M', qtd_autorizada: 1250.5, qtd_retirada: null, data: null, centro: null },
    ])
  })
  it('número inválido bloqueia a planilha toda e diz a linha', () => {
    const r = lerReservas([
      ['Reserva', 'Material', 'Quantidade'],
      ['1', '2', 'dez'],
    ])
    expect(r.linhas).toEqual([])
    expect(r.erros).toEqual(['Linha 2: quantidade autorizada inválida.'])
  })
  it('sem cabeçalho diz quais colunas faltam', () => {
    expect(lerReservas([['A', 'B']]).erros[0]).toMatch(/Reserva, Material, Qtd. necessária/)
  })
})
