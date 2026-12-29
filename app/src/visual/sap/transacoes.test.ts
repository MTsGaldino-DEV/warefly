import { describe, expect, it } from 'vitest'
import type { Poderes } from '../DadosArmazem'
import { menuDoCargo } from '../menu'
import { ADMIN, EQUIPE, OPERADOR_BASE } from './dadosDeTeste'
import { transacoesDoCargo } from './transacoes'

const codigos = (p: Poderes) => transacoesDoCargo(p).map((t) => t.codigo)

describe('transações', () => {
  it('mostra a cada cargo o mesmo que o menu de hoje', () => {
    expect(codigos(ADMIN)).toEqual(['ZWF01', 'ZWF02', 'ZWF03', 'ZWF04', 'ZWF05', 'ZWF06', 'ZWF07'])
    expect(codigos(OPERADOR_BASE)).toEqual(['ZWF01', 'ZWF02', 'ZWF03', 'ZWF06'])
    expect(codigos(EQUIPE)).toEqual(['ZWF01'])
    expect(menuDoCargo(OPERADOR_BASE).map((m) => m.tipo)).toEqual(['solicitacoes', 'despachos', 'estoque', 'equipes'])
  })

})
