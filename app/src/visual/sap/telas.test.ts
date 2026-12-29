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

describe('ZWF03 despachos', () => {
  it('começa na retirada, com as mesmas ações do painel de saída', () => {
    const t = montarTela('ZWF03', null, ctxDeTeste())
    expect(t.opcao).toBe('local')
    expect(t.linhas[0].celulas).toMatchObject({ numero: 'SAI-000001', equipe: 'GV-01', retirado: 'Pessoa Teste', local: '211 Geral', guia: 'Falta' })
    expect(t.linhas[0].guia).toMatchObject({ tipo: 'retirada' })
    expect(rotulos(t)).toEqual(['Nova retirada', 'Histórico de retiradas'])
    const b = montarTela('ZWF03', 'bases', ctxDeTeste())
    expect(b.linhas[0].celulas).toMatchObject({ numero: 'REM-000001', status: 'Em trânsito' })
    expect(rotulos(b)).toEqual(['Novo despacho para base'])
    expect(rotulos(montarTela('ZWF03', 'bases', ctxDeTeste({ poderes: OPERADOR_BASE })))).toEqual([])
  })
})

describe('ZWF04 separação', () => {
  it('mostra por solicitação e por material', () => {
    const s = montarTela('ZWF04', null, ctxDeTeste())
    expect(s.linhas.map((l) => [l.id, l.celulas.situacao])).toEqual([['s2', 'Separar'], ['s1', 'Aguardando aprovação']])
    const m = montarTela('ZWF04', 'material', ctxDeTeste())
    expect(m.linhas[0].celulas).toMatchObject({ codigo: '100234', total: 4, bases: 'ITN 4' })
    expect(m.linhas[0].exibir).toBeUndefined()
  })
})
