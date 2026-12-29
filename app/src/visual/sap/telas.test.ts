import { describe, expect, it } from 'vitest'
import { ctxDeTeste, OPERADOR_211, OPERADOR_BASE, poderes } from './dadosDeTeste'
import { montarTela, type Tela } from './telas'

const rotulos = (t: Tela) => t.acoes.map((a) => a.rotulo)

describe('ZWF01 estoque', () => {
  it('mostra o pior nível primeiro, com mínimo, a caminho e situação', () => {
    const t = montarTela('ZWF01', null, ctxDeTeste())
    expect(t.opcao).toBe('211')
    expect(t.linhas.map((l) => l.id)).toEqual(['100981', '100234'])
    expect(t.linhas[0].tom).toBe('alerta')
    expect(montarTela('ZWF01', 'ITN', ctxDeTeste()).linhas[0].celulas).toMatchObject({ minimo: '—', caminho: 0 })
    expect(rotulos(t)).toEqual(['Contagem de inventário', 'Histórico de inventários', 'Todos os locais'])
  })

  it('não vaza local sem permissão', () => {
    const t = montarTela('ZWF01', '211', ctxDeTeste({ poderes: OPERADOR_BASE }))
    expect(t.opcao).toBe('ITN')
    expect(t.linhas.map((l) => l.id)).toEqual(['103310'])
    expect(rotulos(t)).toEqual(['Histórico de inventários'])
    const nenhum = montarTela('ZWF01', null, ctxDeTeste({ poderes: poderes() }))
    expect(nenhum.linhas).toEqual([])
    expect(nenhum.acoes).toEqual([])
    expect(nenhum.vazio).toContain('Nenhum estoque liberado')
  })
})

describe('ZWF02 solicitações', () => {
  it('segue a fila do cargo e só quem opera base cria', () => {
    const admin = montarTela('ZWF02', null, ctxDeTeste())
    expect(admin.linhas.map((l) => l.id)).toEqual(['s1', 's2'])
    expect(admin.linhas[0].exibir).toEqual({ janela: { tipo: 'analise', id: 's1' } })
    const op = montarTela('ZWF02', null, ctxDeTeste({ poderes: OPERADOR_211 }))
    expect(op.linhas.map((l) => l.id)).toEqual(['s2'])
    expect(rotulos(op)).toEqual(['Histórico de solicitações'])
  })
})
