import { describe, expect, it } from 'vitest'
import { COLUNAS_TRACEONE, linhasTraceOne, nomeArquivoTraceOne, semMatricula } from './traceone'

describe('planilha do TraceOne', () => {
  const lista = [
    { materialSap: '99100013', serial: 'ARS254021125', matricula: 'e268779', data: '2026-10-21' },
    { materialSap: '99100012', serial: 'APK266303507', matricula: 'e268779', data: '2026-10-20' },
    { materialSap: '99100012', serial: 'APK266303495', matricula: '', data: '2026-10-20' },
  ]

  it('tem as 4 colunas combinadas, uma linha por serial, por data e serial', () => {
    expect(linhasTraceOne(lista)).toEqual([
      [...COLUNAS_TRACEONE],
      ['99100012', 'APK266303495', '', '20/10/2026'],
      ['99100012', 'APK266303507', 'e268779', '20/10/2026'],
      ['99100013', 'ARS254021125', 'e268779', '21/10/2026'],
    ])
  })

  it('aponta os seriais sem matrícula', () => {
    expect(semMatricula(lista).map((l) => l.serial)).toEqual(['APK266303495'])
  })

  it('nome do arquivo com o período', () => {
    expect(nomeArquivoTraceOne('2026-10-01', '2026-10-21')).toBe('traceone-medidores-2026-10-01-a-2026-10-21.xlsx')
  })
})
