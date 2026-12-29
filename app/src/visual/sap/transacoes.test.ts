import { describe, expect, it } from 'vitest'
import type { Poderes } from '../DadosArmazem'
import { menuDoCargo } from '../menu'
import { ADMIN, EQUIPE, OPERADOR_BASE } from './dadosDeTeste'
import { resolverComando, transacoesDoCargo } from './transacoes'

const codigos = (p: Poderes) => transacoesDoCargo(p).map((t) => t.codigo)

describe('transações', () => {
  it('mostra a cada cargo o mesmo que o menu de hoje', () => {
    expect(codigos(ADMIN)).toEqual(['ZWF01', 'ZWF02', 'ZWF03', 'ZWF04', 'ZWF05', 'ZWF06', 'ZWF07'])
    expect(codigos(OPERADOR_BASE)).toEqual(['ZWF01', 'ZWF02', 'ZWF03', 'ZWF06'])
    expect(codigos(EQUIPE)).toEqual(['ZWF01'])
    expect(menuDoCargo(OPERADOR_BASE).map((m) => m.tipo)).toEqual(['solicitacoes', 'despachos', 'estoque', 'equipes'])
  })

  it('resolve o comando com ou sem /n, sem ligar para caixa e espaços', () => {
    for (const texto of ['ZWF03', ' zwf03 ', '/nzwf03', '/N ZWF03']) {
      expect(resolverComando(texto, ADMIN)).toMatchObject({ ok: true, transacao: { codigo: 'ZWF03' } })
    }
  })

  it('explica por que não abriu', () => {
    expect(resolverComando('zwf99', ADMIN)).toEqual({ ok: false, aviso: 'Transação ZWF99 não existe.' })
    expect(resolverComando('ZWF07', EQUIPE)).toEqual({ ok: false, aviso: 'Sem acesso à transação ZWF07.' })
  })
})
